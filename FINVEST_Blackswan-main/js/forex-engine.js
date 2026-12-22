/**
 * Black Swan Terminal - Forex Simulation Pricing, Cross-Rate & Analytics Engine
 * Ensures strict cross-rate consistency (zero triangular arbitrage), economic-factor
 * correlated currency movement, Economic Calendar & News impact, and Currency Strength ranking.
 */
(function (global) {
  'use strict';

  const ForexData = global.ForexData;
  const { round2, clamp } = global.MarketUtils;
  const { state, createSeededRng, getForexPair, getAllForexPairs, notify } = global.MarketState;

  function roundFx(val, dec) {
    const f = Math.pow(10, dec || 4);
    return Math.round((Number(val) + Number.EPSILON) * f) / f;
  }

  function applyPairSnapshot(pair, newMidRate, volumeDelta, timestampMs, eventId) {
    const dec = pair.decimals || 4;
    const prevPrice = pair.currentPrice;
    const minRate = pair.id === 'JPY/INR' ? 0.05 : 0.05;
    const clampedRate = Math.max(minRate, roundFx(newMidRate, dec));
    const spreadMult = Number(state.forexSpreadMultiplier || 1.0);
    const halfSpr = clampedRate * (((pair.baseSpreadBps || 8) * spreadMult) / 20000);

    pair.currentPrice = clampedRate;
    pair.bidPrice = Math.max(0.0001, roundFx(clampedRate - halfSpr, dec));
    pair.askPrice = roundFx(clampedRate + halfSpr, dec);
    pair.spread = roundFx(pair.askPrice - pair.bidPrice, dec);
    pair.dayHigh = roundFx(Math.max(pair.dayHigh, clampedRate), dec);
    pair.dayLow = roundFx(Math.min(pair.dayLow, clampedRate), dec);
    pair.volume = Math.max(0, Math.round(pair.volume + (volumeDelta || 0)));
    pair.absChange = roundFx(clampedRate - pair.previousClose, dec);
    pair.pctChange = pair.previousClose > 0
      ? round2(((clampedRate - pair.previousClose) / pair.previousClose) * 100)
      : 0;
    pair.lastTickReturn = prevPrice > 0 ? (clampedRate - prevPrice) / prevPrice : 0;

    if (timestampMs !== false) {
      const wickPad = Math.abs(clampedRate - prevPrice) * 0.25 + clampedRate * 0.0004;
      pair.history.push({
        time: timestampMs || Date.now(),
        open: prevPrice,
        high: roundFx(Math.max(prevPrice, clampedRate) + wickPad * 0.5, dec),
        low: Math.max(0.0001, roundFx(Math.min(prevPrice, clampedRate) - wickPad * 0.5, dec)),
        close: clampedRate,
        volume: Math.max(250, Math.round(volumeDelta || 3500)),
        eventId: eventId || null
      });
      if (pair.history.length > 360) pair.history.shift();
    }
    return pair.lastTickReturn;
  }

  /**
   * Derive all 3 Cross Pairs strictly from the 4 INR anchor rates so triangular arbitrage is impossible:
   * EUR/USD = EUR/INR / USD/INR
   * GBP/USD = GBP/INR / USD/INR
   * USD/JPY = USD/INR / JPY/INR
   */
  function recalculateCrossRates(timestampMs, eventId, volDelta) {
    const usdInr = getForexPair('USD/INR');
    const eurInr = getForexPair('EUR/INR');
    const gbpInr = getForexPair('GBP/INR');
    const jpyInr = getForexPair('JPY/INR');
    if (!usdInr || !eurInr || !gbpInr || !jpyInr) return;

    const eurUsd = getForexPair('EUR/USD');
    const gbpUsd = getForexPair('GBP/USD');
    const usdJpy = getForexPair('USD/JPY');

    const v = typeof volDelta === 'number' ? volDelta : 2500;
    if (eurUsd) applyPairSnapshot(eurUsd, eurInr.currentPrice / usdInr.currentPrice, v, timestampMs, eventId);
    if (gbpUsd) applyPairSnapshot(gbpUsd, gbpInr.currentPrice / usdInr.currentPrice, v, timestampMs, eventId);
    if (usdJpy) applyPairSnapshot(usdJpy, usdInr.currentPrice / jpyInr.currentPrice, v, timestampMs, eventId);

    // Update Simulation FX Index vs INR (equal-weighted anchor basket)
    const anchors = [usdInr, eurInr, gbpInr, jpyInr];
    const ratioAvg = anchors.reduce((s, p) => s + (p.openingPrice > 0 ? p.currentPrice / p.openingPrice : 1), 0) / anchors.length;
    if (state.forexMarketIndex) {
      const idx = state.forexMarketIndex;
      const prev = idx.currentValue;
      idx.currentValue = Math.max(1, round2(idx.baseValue * ratioAvg));
      idx.absChange = round2(idx.currentValue - idx.baseValue);
      idx.pctChange = idx.baseValue > 0 ? round2(((idx.currentValue - idx.baseValue) / idx.baseValue) * 100) : 0;
      idx.direction = idx.currentValue > prev ? 'UP' : idx.currentValue < prev ? 'DOWN' : 'FLAT';
    }
  }

  /**
   * Apply correlated per-currency returns ({ USD, EUR, GBP, JPY, INR }) to INR anchor pairs
   * and strictly recompute derived cross pairs.
   */
  function applyCurrencyReturns(currencyReturns, options) {
    const opts = options || {};
    const ts = opts.timestamp !== undefined ? opts.timestamp : Date.now();
    const eventId = opts.eventId || null;
    const retInr = Number((currencyReturns && currencyReturns.INR) || 0);

    ['USD', 'EUR', 'GBP', 'JPY'].forEach((cur) => {
      const pair = getForexPair(`${cur}/INR`);
      if (!pair) return;
      const curRet = Number((currencyReturns && currencyReturns[cur]) || 0);
      const pairRet = clamp(curRet - retInr, opts.minMove || -0.25, opts.maxMove || 0.25);
      const newRate = pair.currentPrice * (1 + pairRet);
      const vol = opts.volume || Math.floor(2800 + Math.abs(pairRet) * 400000);
      applyPairSnapshot(pair, newRate, vol, ts, eventId);
    });

    recalculateCrossRates(ts, eventId, opts.volume || 2800);
    if (global.TradingEngine && global.MarketSimulation && global.MarketSimulation.isTradingAllowed()) {
      global.TradingEngine.processLimitOrders();
    }
    if (!opts.skipNotify) {
      notify('FOREX_RATES_UPDATED', { eventId });
    }
  }

  /**
   * Run one centralized Forex simulation tick using currency-specific economic factors:
   * Total Return = RateImpact + InflationImpact + EconDataImpact + GeopoliticalImpact + NewsImpact + BoundedRandom
   */
  function runForexTick(options) {
    const opts = options || {};
    const nowMs = opts.timestamp || Date.now();
    const rng = opts.seed !== undefined ? createSeededRng(opts.seed) : Math.random;
    const curFactors = state.currencyFactors || {};

    // Check scheduled Forex news for this tick (applied once)
    let triggeredFxNews = null;
    if (!opts.skipScheduledNews) {
      const candidate = (ForexData.FOREX_NEWS_TEMPLATES || []).find(
        (n) => n.triggerOnTick === state.tickCount && !(state.appliedFxNewsIds && state.appliedFxNewsIds[n.id])
      );
      if (candidate) {
        state.appliedFxNewsIds[candidate.id] = true;
        triggeredFxNews = {
          ...candidate,
          timestamp: nowMs,
          applied: true
        };
        state.forexNews.unshift(triggeredFxNews);
        if (state.news) {
          state.news.unshift({
            id: candidate.id,
            headline: candidate.headline,
            description: candidate.description,
            timestamp: nowMs,
            category: 'FOREX',
            severity: candidate.importance === 'HIGH' ? 'HIGH' : 'MEDIUM',
            affectedSectors: ['Forex'],
            affectedStocks: (candidate.affectedCurrencies || []).map((c) => c === 'USD' ? 'USD/INR' : `${c}/INR`).filter((id) => getForexPair(id)),
            displayImpact: candidate.impactMagnitude,
            applied: true
          });
        }
      }
    }

    // Generate global macro sentiment (safe-haven USD/JPY vs EM INR) once per tick
    const globalRiskShift = (rng() - 0.5) * 0.0018;
    const returns = {};

    (ForexData.CURRENCIES || []).forEach((c) => {
      const f = curFactors[c] || { ratePct: 5, inflationPct: 3, shiftBps: 0 };
      const rateImpact = ((f.shiftBps || 0) / 10000) * 0.15;
      const inflationImpact = c === 'INR' ? -(f.inflationPct - 4.8) * 0.0004 : -(f.inflationPct - 2.5) * 0.0003;
      const econImpact = (rng() - 0.5) * 0.0014;
      const safeHavenImpact = (c === 'USD' || c === 'JPY') ? globalRiskShift * 0.8 : (c === 'INR' ? -globalRiskShift : 0);
      const newsImpact = triggeredFxNews && triggeredFxNews.currencyImpacts && typeof triggeredFxNews.currencyImpacts[c] === 'number'
        ? triggeredFxNews.currencyImpacts[c]
        : 0;
      const boundedRandom = (rng() - 0.5) * 0.0022;

      const normalMove = clamp(rateImpact + inflationImpact + econImpact + safeHavenImpact + boundedRandom, -0.0045, 0.0045);
      returns[c] = normalMove + newsImpact;
    });

    applyCurrencyReturns(returns, {
      timestamp: nowMs,
      eventId: triggeredFxNews ? triggeredFxNews.id : null,
      skipNotify: true
    });

    return { returns, triggeredFxNews };
  }

  /**
   * Release a scheduled Economic Calendar event with Admin-supplied Actual value & currency impacts.
   */
  function releaseCalendarEvent(calId, params) {
    const ev = (state.economicCalendar || []).find((x) => x.id === calId);
    if (!ev) return null;
    const p = params || {};
    const nowMs = Date.now();

    if (p.actual !== undefined) ev.actual = String(p.actual);
    ev.status = 'RELEASED';
    if (p.reaction) ev.reaction = p.reaction;
    else if (ev.actual) ev.reaction = `Released actual ${ev.actual} vs forecast ${ev.forecast}`;

    const impacts = p.currencyImpacts || ev.defaultImpact || {};
    applyCurrencyReturns(impacts, {
      timestamp: nowMs,
      eventId: `CAL-${ev.id}`,
      skipNotify: true
    });

    if (state.forexNews) {
      state.forexNews.unshift({
        id: `NEWS-${ev.id}-${nowMs}`,
        headline: `${ev.event} Released: Actual ${ev.actual || 'Published'} (Forecast ${ev.forecast})`,
        description: ev.reaction,
        releaseTime: ev.scheduledTime,
        affectedCurrencies: [ev.currency],
        impactDirection: ev.currency,
        impactMagnitude: p.reaction || 'Live Market Repricing',
        importance: ev.importance,
        timestamp: nowMs,
        applied: true
      });
    }

    if (p.marketStatus && global.BlackSwanMarket) {
      global.BlackSwanMarket.setMarketStatus(p.marketStatus, p.statusReason || `${ev.event} release`);
    }

    notify('ECONOMIC_CALENDAR_RELEASED', ev);
    return ev;
  }

  /**
   * Compute live Currency Strength ranking across USD, EUR, GBP, JPY, INR
   * derived strictly from underlying INR anchor pairs relative to opening levels.
   */
  function getCurrencyStrengths() {
    const pctVsInr = { INR: 0 };
    ['USD', 'EUR', 'GBP', 'JPY'].forEach((cur) => {
      const p = getForexPair(`${cur}/INR`);
      pctVsInr[cur] = p && p.openingPrice > 0 ? ((p.currentPrice - p.openingPrice) / p.openingPrice) : 0;
    });

    const meanMove = (pctVsInr.USD + pctVsInr.EUR + pctVsInr.GBP + pctVsInr.JPY + pctVsInr.INR) / 5;

    const list = (ForexData.CURRENCIES || []).map((code) => {
      const meta = ForexData.CURRENCY_META[code] || {};
      const strengthPct = round2((pctVsInr[code] - meanMove) * 100);
      const vsInrPct = round2(pctVsInr[code] * 100);
      const inrRate = code === 'INR' ? 1 : (getForexPair(`${code}/INR`) ? getForexPair(`${code}/INR`).currentPrice : 1);
      return {
        code,
        name: meta.name || code,
        symbol: meta.symbol || '',
        flag: meta.flag || '',
        centralBank: meta.centralBank || '',
        policyRatePct: (state.currencyFactors && state.currencyFactors[code] && state.currencyFactors[code].ratePct) || meta.policyRatePct || 0,
        strengthPct,
        vsInrPct,
        inrRate,
        factors: meta.factors || []
      };
    }).sort((a, b) => b.strengthPct - a.strengthPct);

    return {
      ranked: list,
      strongest: list[0] || null,
      weakest: list[list.length - 1] || null
    };
  }

  function getCurrencyInrRate(currency) {
    const cur = String(currency || 'INR').toUpperCase();
    if (cur === 'INR') return 1;
    const p = getForexPair(`${cur}/INR`);
    return p ? p.currentPrice : 0;
  }

  function getForexPortfolioSummary() {
    const p = state.portfolio || {};
    const fxBal = p.fxBalances || {};
    let totalMarketValueInr = 0;
    let totalCostBasisInr = 0;

    const currencies = ['USD', 'EUR', 'GBP', 'JPY'].map((code) => {
      const rec = fxBal[code] || { balance: 0, costBasisInr: 0, avgAcquisitionRate: 0 };
      const bal = roundFx(rec.balance || 0, 4);
      const currentInrRate = getCurrencyInrRate(code);
      const marketValueInr = round2(bal * currentInrRate);
      const costBasisInr = round2(rec.costBasisInr || 0);
      const unrealizedPnL = round2(marketValueInr - costBasisInr);
      const unrealizedPnLPct = costBasisInr > 0 ? round2((unrealizedPnL / costBasisInr) * 100) : 0;
      const realizedPnL = round2((p.fxRealizedByCurrency && p.fxRealizedByCurrency[code]) || 0);

      totalMarketValueInr = round2(totalMarketValueInr + marketValueInr);
      totalCostBasisInr = round2(totalCostBasisInr + costBasisInr);

      return {
        currency: code,
        meta: (ForexData.CURRENCY_META && ForexData.CURRENCY_META[code]) || { code, name: code },
        balance: bal,
        avgAcquisitionRate: rec.avgAcquisitionRate || 0,
        costBasisInr,
        currentInrRate,
        marketValueInr,
        unrealizedPnL,
        unrealizedPnLPct,
        realizedPnL
      };
    });

    const totalUnrealizedPnL = round2(totalMarketValueInr - totalCostBasisInr);
    const totalRealizedPnL = round2(p.fxRealizedPnL || 0);

    return {
      currencies,
      activeCurrencies: currencies.filter((c) => c.balance > 0),
      totalMarketValueInr,
      totalCostBasisInr,
      totalUnrealizedPnL,
      totalRealizedPnL,
      totalPnL: round2(totalUnrealizedPnL + totalRealizedPnL)
    };
  }

  global.ForexEngine = {
    roundFx,
    applyPairSnapshot,
    recalculateCrossRates,
    applyCurrencyReturns,
    runForexTick,
    releaseCalendarEvent,
    getCurrencyStrengths,
    getCurrencyInrRate,
    getForexPortfolioSummary
  };
})(typeof window !== 'undefined' ? window : globalThis);

