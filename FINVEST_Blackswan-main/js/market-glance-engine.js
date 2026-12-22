/**
 * Black Swan Terminal - Market at a Glance Read-Only Analytics Engine
 * Computes consolidated multi-asset breadth, sentiment, volatility, spread of moves,
 * sector performance, event impact, and trading activity strictly from MarketState
 * without creating any duplicate pricing engine or fabricating history.
 */
(function (global) {
  'use strict';

  const { state, round2, getAllStocks, getAllCommodities, getAllProperties, getAllReits, getAllBonds, getAllForexPairs, getAllMoneyMarketInstruments, getAllMutualFunds, getAllEtfs, getAllCryptoCoins } = global.MarketState;

  const ASSET_CLASS_META = [
    { key: 'EQUITY', label: 'Equity', short: 'EQ', route: 'equity', color: '#7298BB' },
    { key: 'COMMODITY', label: 'Commodities', short: 'COMM', route: 'commodities', color: '#C59A5B' },
    { key: 'BOND', label: 'Bonds', short: 'BOND', route: 'bonds', color: '#8A86C0' },
    { key: 'FOREX', label: 'Forex', short: 'FX', route: 'forex', color: '#7BA69A' },
    { key: 'ETF', label: 'ETFs', short: 'ETF', route: 'etfs', color: '#6E9AB5' },
    { key: 'MUTUAL_FUND', label: 'Mutual Funds', short: 'MF', route: 'mutual-funds', color: '#72A88A' },
    { key: 'CRYPTO', label: 'Crypto', short: 'CRYP', route: 'crypto', color: '#C58A65' },
    { key: 'PROPERTY', label: 'Real Estate', short: 'RE', route: 'real-estate', color: '#8DA3B8' },
    { key: 'REIT', label: 'REITs', short: 'REIT', route: 'real-estate', color: '#B08BB8' },
    { key: 'MONEY_MARKET', label: 'Money Market', short: 'MM', route: 'money-market', color: '#9BA57C' }
  ];

  const TF_MS = {
    '1H': 60 * 60 * 1000,
    '3H': 3 * 60 * 60 * 1000,
    '6H': 6 * 60 * 60 * 1000,
    'FULL': Infinity
  };

  function safeNum(v, fallback = 0) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function extractClose(pt) {
    if (!pt) return null;
    if (Number.isFinite(pt.close)) return pt.close;
    if (Number.isFinite(pt.nav)) return pt.nav;
    if (Number.isFinite(pt.price)) return pt.price;
    if (Number.isFinite(pt.value)) return pt.value;
    return null;
  }

  function computeWindowAnalytics(historyArr, currentPrice, fullOpenPrice, fullPctChange, timeframe) {
    const tf = timeframe || 'FULL';
    const hist = Array.isArray(historyArr) ? historyArr : [];
    const prices = hist.map((p) => ({
      time: Number(p.time || Date.now()),
      val: extractClose(p)
    })).filter((p) => p.val !== null && p.val > 0);

    const validFull = Number.isFinite(currentPrice) && Number.isFinite(fullOpenPrice) && fullOpenPrice > 0;
    const basePct = validFull ? round2(((currentPrice - fullOpenPrice) / fullOpenPrice) * 100) : safeNum(fullPctChange, 0);
    const baseAbs = validFull ? round2(currentPrice - fullOpenPrice) : 0;

    let windowPts = prices;
    let hasSufficientPeriod = validFull;
    let periodPct = basePct;
    let periodAbs = baseAbs;

    if (tf !== 'FULL') {
      const winMs = TF_MS[tf] || Infinity;
      const latestTs = prices.length ? prices[prices.length - 1].time : Date.now();
      const cutoff = latestTs - winMs;
      const filtered = prices.filter((p) => p.time >= cutoff);
      windowPts = filtered;
      if (filtered.length >= 2) {
        const refVal = filtered[0].val;
        periodPct = refVal > 0 ? round2(((currentPrice - refVal) / refVal) * 100) : 0;
        periodAbs = round2(currentPrice - refVal);
        hasSufficientPeriod = true;
      } else {
        periodPct = null;
        periodAbs = null;
        hasSufficientPeriod = false;
      }
    }

    // Observed tick-to-tick std dev from available window points
    let obsVolatilityPct = null;
    if (windowPts.length >= 4) {
      const rets = [];
      for (let i = 1; i < windowPts.length; i++) {
        const p0 = windowPts[i - 1].val;
        const p1 = windowPts[i].val;
        if (p0 > 0) rets.push(((p1 - p0) / p0) * 100);
      }
      if (rets.length >= 3) {
        const mean = rets.reduce((s, r) => s + r, 0) / rets.length;
        const variance = rets.reduce((s, r) => s + Math.pow(r - mean, 2), 0) / (rets.length - 1);
        obsVolatilityPct = round2(Math.sqrt(variance));
      }
    }

    return {
      periodPct,
      periodAbs,
      hasSufficientPeriod,
      obsVolatilityPct,
      sparkValues: windowPts.slice(-24).map((p) => p.val)
    };
  }

  function computeTradingActivity(timeframe) {
    const allTxns = Array.isArray(state.transactions) ? state.transactions : [];
    const latestRef = state.lastTickAt || Date.now();
    const winMs = timeframe && timeframe !== 'FULL' ? (TF_MS[timeframe] || Infinity) : Infinity;

    const executed = allTxns.filter((t) => {
      const st = String(t.status || 'FILLED').toUpperCase();
      if (st === 'REJECTED' || st === 'CANCELLED' || st === 'PENDING' || st === 'FAILED') return false;
      if (winMs !== Infinity && t.timestamp) {
        if ((latestRef - Number(t.timestamp)) > winMs) return false;
      }
      return true;
    });

    const byTicker = {};
    const byAsset = {};
    let totalValue = 0;
    let totalQty = 0;
    let largestTrade = null;

    executed.forEach((t) => {
      const sym = String(t.ticker || t.symbol || t.fundId || '').toUpperCase();
      const asset = String(t.assetType || 'EQUITY').toUpperCase();
      const val = Math.abs(safeNum(t.orderValue !== undefined ? t.orderValue : t.totalAmount, 0));
      const qty = Math.abs(safeNum(t.quantity, 0));

      totalValue = round2(totalValue + val);
      totalQty = round2(totalQty + qty);

      if (!byTicker[sym]) {
        byTicker[sym] = { symbol: sym, name: t.name || sym, assetType: asset, tradeCount: 0, tradedQty: 0, tradedValue: 0 };
      }
      byTicker[sym].tradeCount += 1;
      byTicker[sym].tradedQty = round2(byTicker[sym].tradedQty + qty);
      byTicker[sym].tradedValue = round2(byTicker[sym].tradedValue + val);

      if (!byAsset[asset]) {
        byAsset[asset] = { assetType: asset, tradeCount: 0, tradedValue: 0, tradedQty: 0 };
      }
      byAsset[asset].tradeCount += 1;
      byAsset[asset].tradedValue = round2(byAsset[asset].tradedValue + val);
      byAsset[asset].tradedQty = round2(byAsset[asset].tradedQty + qty);

      if (!largestTrade || val > largestTrade.value) {
        largestTrade = { symbol: sym, id: t.id, side: t.side || t.type, value: val, time: t.time || '--' };
      }
    });

    const rankedByTicker = Object.values(byTicker).sort((a, b) => b.tradedValue - a.tradedValue || b.tradeCount - a.tradeCount);
    const rankedByAsset = Object.values(byAsset).sort((a, b) => b.tradedValue - a.tradedValue);

    return {
      totalTrades: executed.length,
      totalValue,
      totalQty,
      byTicker,
      byAsset,
      mostActiveInstrument: rankedByTicker[0] || null,
      mostActiveAssetClass: rankedByAsset[0] || null,
      largestTrade,
      executedTransactions: executed
    };
  }

  function getUnifiedUniverse(timeframe) {
    const tf = timeframe || 'FULL';
    const activity = computeTradingActivity(tf);
    const items = [];

    const pushItem = (rec) => {
      const txStats = activity.byTicker[rec.symbol] || activity.byTicker[rec.id] || { tradeCount: 0, tradedQty: 0, tradedValue: 0 };
      items.push({
        ...rec,
        participantTrades: txStats.tradeCount,
        participantQty: txStats.tradedQty,
        participantValue: txStats.tradedValue
      });
    };

    (getAllStocks ? getAllStocks() : []).forEach((s) => {
      const w = computeWindowAnalytics(s.history, s.currentPrice, s.openingPrice, s.pctChange, tf);
      pushItem({
        id: s.ticker,
        symbol: s.ticker,
        shortLabel: s.ticker,
        name: s.name,
        assetType: 'EQUITY',
        groupLabel: 'Equity',
        sector: s.sector,
        currentPrice: s.currentPrice,
        openingPrice: s.openingPrice,
        decimals: 2,
        pricePrefix: '₹',
        absChange: s.absChange,
        pctChange: s.pctChange,
        periodPct: w.periodPct,
        periodAbs: w.periodAbs,
        hasSufficientPeriod: w.hasSufficientPeriod,
        obsVolatilityPct: w.obsVolatilityPct,
        sparkValues: w.sparkValues,
        volume: safeNum(s.volume, 0),
        marketCap: safeNum(s.marketCap, 0),
        sectorSensitivity: safeNum(s.sectorSensitivity, 1),
        frozen: Boolean(s.frozen),
        statusLabel: s.frozen ? 'SUSPENDED' : state.marketStatus,
        openAction: `openStockDetail('${s.ticker}')`
      });
    });

    (getAllCommodities ? getAllCommodities() : []).forEach((c) => {
      const w = computeWindowAnalytics(c.history, c.currentPrice, c.openingPrice, c.pctChange, tf);
      pushItem({
        id: c.id || c.symbol,
        symbol: c.symbol,
        shortLabel: c.symbol,
        name: c.name,
        assetType: 'COMMODITY',
        groupLabel: 'Commodities',
        sector: c.category || 'Commodity',
        currentPrice: c.currentPrice,
        openingPrice: c.openingPrice,
        decimals: 2,
        pricePrefix: '₹',
        unitLower: c.unitLower || '',
        absChange: c.absChange,
        pctChange: c.pctChange,
        periodPct: w.periodPct,
        periodAbs: w.periodAbs,
        hasSufficientPeriod: w.hasSufficientPeriod,
        obsVolatilityPct: w.obsVolatilityPct,
        sparkValues: w.sparkValues,
        volume: safeNum(c.volume, 0),
        frozen: Boolean(c.frozen),
        statusLabel: c.frozen ? 'SUSPENDED' : state.marketStatus,
        openAction: `openCommodityDetail('${c.symbol}')`
      });
    });

    (getAllForexPairs ? getAllForexPairs() : []).forEach((fx) => {
      const w = computeWindowAnalytics(fx.history, fx.currentPrice, fx.openingPrice, fx.pctChange, tf);
      const pre = fx.quoteCurrency === 'INR' ? '₹' : fx.quoteCurrency === 'USD' ? '$' : '¥';
      pushItem({
        id: fx.id,
        symbol: fx.id,
        shortLabel: fx.id,
        name: fx.name || fx.id,
        assetType: 'FOREX',
        groupLabel: 'Forex',
        sector: fx.isCrossPair ? 'Cross Pair' : 'INR Pair',
        currentPrice: fx.currentPrice,
        openingPrice: fx.openingPrice,
        decimals: fx.decimals || 4,
        pricePrefix: pre,
        absChange: fx.absChange,
        pctChange: fx.pctChange,
        periodPct: w.periodPct,
        periodAbs: w.periodAbs,
        hasSufficientPeriod: w.hasSufficientPeriod,
        obsVolatilityPct: w.obsVolatilityPct,
        sparkValues: w.sparkValues,
        volume: safeNum(fx.volume, 0),
        frozen: Boolean(fx.frozen),
        statusLabel: fx.frozen ? 'SUSPENDED' : state.marketStatus,
        openAction: `openForexDetail('${fx.id}')`
      });
    });

    (getAllBonds ? getAllBonds() : []).forEach((b) => {
      const w = computeWindowAnalytics(b.history, b.currentPrice, b.openingPrice, b.pctChange, tf);
      pushItem({
        id: b.id,
        symbol: b.id,
        shortLabel: b.id,
        name: b.name,
        assetType: 'BOND',
        groupLabel: 'Bonds',
        sector: b.category || 'Debt',
        currentPrice: b.currentPrice,
        openingPrice: b.openingPrice,
        decimals: 2,
        pricePrefix: '₹',
        ytmPct: b.ytmPct,
        absChange: b.absChange,
        pctChange: b.pctChange,
        periodPct: w.periodPct,
        periodAbs: w.periodAbs,
        hasSufficientPeriod: w.hasSufficientPeriod,
        obsVolatilityPct: w.obsVolatilityPct,
        sparkValues: w.sparkValues,
        volume: safeNum(b.volume, 0),
        frozen: Boolean(b.frozen || b.matured),
        statusLabel: b.matured ? 'MATURED' : (b.frozen ? 'SUSPENDED' : state.marketStatus),
        openAction: `openBondDetail('${b.id}')`
      });
    });

    (getAllMoneyMarketInstruments ? getAllMoneyMarketInstruments() : []).forEach((mm) => {
      const openPx = mm.openingUnitPrice || mm.unitPurchasePrice || mm.currentPrice;
      const w = computeWindowAnalytics(mm.history, mm.currentPrice, openPx, mm.pctChange, tf);
      pushItem({
        id: mm.id,
        symbol: mm.id,
        shortLabel: mm.id,
        name: mm.name,
        assetType: 'MONEY_MARKET',
        groupLabel: 'Money Market',
        sector: mm.category || 'Money Market',
        currentPrice: mm.currentPrice,
        openingPrice: openPx,
        decimals: 2,
        pricePrefix: '₹',
        annualYieldPct: mm.annualYieldPct,
        yieldChangePct: mm.yieldChangePct,
        absChange: mm.absChange || round2(mm.currentPrice - openPx),
        pctChange: mm.pctChange || 0,
        periodPct: w.periodPct,
        periodAbs: w.periodAbs,
        hasSufficientPeriod: w.hasSufficientPeriod,
        obsVolatilityPct: w.obsVolatilityPct,
        sparkValues: w.sparkValues,
        volume: safeNum(mm.volume, 0),
        frozen: Boolean(mm.frozen),
        statusLabel: mm.frozen ? 'SUSPENDED' : state.marketStatus,
        openAction: `openMoneyMarketDetail('${mm.id}')`
      });
    });

    (getAllEtfs ? getAllEtfs() : []).forEach((e) => {
      const w = computeWindowAnalytics(e.history, e.currentPrice, e.openingPrice, e.pctChange, tf);
      pushItem({
        id: e.id,
        symbol: e.ticker,
        shortLabel: e.ticker,
        name: e.name,
        assetType: 'ETF',
        groupLabel: 'ETFs',
        sector: e.category || 'ETF',
        currentPrice: e.currentPrice,
        openingPrice: e.openingPrice,
        decimals: 2,
        pricePrefix: '₹',
        nav: e.nav,
        premiumDiscountPct: e.premiumDiscountPct,
        absChange: e.absChange,
        pctChange: e.pctChange,
        periodPct: w.periodPct,
        periodAbs: w.periodAbs,
        hasSufficientPeriod: w.hasSufficientPeriod,
        obsVolatilityPct: w.obsVolatilityPct,
        sparkValues: w.sparkValues,
        volume: safeNum(e.volume, 0),
        frozen: Boolean(e.frozen),
        statusLabel: e.frozen ? 'SUSPENDED' : state.marketStatus,
        openAction: `openEtfDetail('${e.id}')`
      });
    });

    (getAllMutualFunds ? getAllMutualFunds() : []).forEach((mf) => {
      const w = computeWindowAnalytics(mf.navHistory, mf.currentNav, mf.initialNav, mf.pctChange, tf);
      pushItem({
        id: mf.id,
        symbol: mf.id,
        shortLabel: mf.id.replace('MF-', ''),
        name: mf.name,
        assetType: 'MUTUAL_FUND',
        groupLabel: 'Mutual Funds',
        sector: mf.category || 'Fund',
        currentPrice: mf.currentNav,
        openingPrice: mf.initialNav,
        decimals: 4,
        pricePrefix: '₹',
        absChange: round2(mf.currentNav - mf.initialNav),
        pctChange: mf.pctChange,
        periodPct: w.periodPct,
        periodAbs: w.periodAbs,
        hasSufficientPeriod: w.hasSufficientPeriod,
        obsVolatilityPct: w.obsVolatilityPct,
        sparkValues: w.sparkValues,
        volume: safeNum(mf.volume, 0),
        frozen: Boolean(mf.frozen),
        statusLabel: mf.frozen ? 'SUSPENDED' : state.marketStatus,
        openAction: `openMutualFundDetail('${mf.id}')`
      });
    });

    (getAllProperties ? getAllProperties() : []).forEach((p) => {
      const w = computeWindowAnalytics(p.history, p.currentPrice, p.openingPrice, p.pctChange, tf);
      pushItem({
        id: p.id,
        symbol: p.id,
        shortLabel: p.id,
        name: p.name,
        assetType: 'PROPERTY',
        groupLabel: 'Real Estate',
        sector: p.city || p.category || 'Property',
        currentPrice: p.currentPrice,
        openingPrice: p.openingPrice,
        decimals: 2,
        pricePrefix: '₹',
        absChange: p.absChange,
        pctChange: p.pctChange,
        periodPct: w.periodPct,
        periodAbs: w.periodAbs,
        hasSufficientPeriod: w.hasSufficientPeriod,
        obsVolatilityPct: w.obsVolatilityPct,
        sparkValues: w.sparkValues,
        volume: safeNum(p.volume, 0),
        frozen: Boolean(p.frozen),
        statusLabel: p.frozen ? 'SUSPENDED' : state.marketStatus,
        openAction: `openPropertyDetail('${p.id}')`
      });
    });

    (getAllReits ? getAllReits() : []).forEach((r) => {
      const w = computeWindowAnalytics(r.history, r.currentPrice, r.openingPrice, r.pctChange, tf);
      pushItem({
        id: r.id,
        symbol: r.id,
        shortLabel: r.id,
        name: r.name,
        assetType: 'REIT',
        groupLabel: 'REITs',
        sector: r.reitCategory || 'REIT',
        currentPrice: r.currentPrice,
        openingPrice: r.openingPrice,
        decimals: 2,
        pricePrefix: '₹',
        absChange: r.absChange,
        pctChange: r.pctChange,
        periodPct: w.periodPct,
        periodAbs: w.periodAbs,
        hasSufficientPeriod: w.hasSufficientPeriod,
        obsVolatilityPct: w.obsVolatilityPct,
        sparkValues: w.sparkValues,
        volume: safeNum(r.volume, 0),
        frozen: Boolean(r.frozen),
        statusLabel: r.frozen ? 'SUSPENDED' : state.marketStatus,
        openAction: `openReitDetail('${r.id}')`
      });
    });

    (getAllCryptoCoins ? getAllCryptoCoins() : []).forEach((c) => {
      const w = computeWindowAnalytics(c.history, c.currentPrice, c.openingPrice, c.pctChange, tf);
      pushItem({
        id: c.symbol,
        symbol: c.symbol,
        shortLabel: c.symbol,
        name: c.name,
        assetType: 'CRYPTO',
        groupLabel: 'Crypto',
        sector: c.tier || 'Crypto',
        currentPrice: c.currentPrice,
        openingPrice: c.openingPrice,
        decimals: c.decimals || 2,
        qtyDecimals: c.qtyDecimals || 4,
        pricePrefix: '₹',
        absChange: c.absChange,
        pctChange: c.pctChange,
        periodPct: w.periodPct,
        periodAbs: w.periodAbs,
        hasSufficientPeriod: w.hasSufficientPeriod,
        obsVolatilityPct: w.obsVolatilityPct,
        sparkValues: w.sparkValues,
        volume: safeNum(c.volume, 0),
        frozen: Boolean(c.frozen),
        statusLabel: c.frozen ? 'SUSPENDED' : state.marketStatus,
        openAction: `openCryptoTerminal('${c.symbol}')`
      });
    });

    return { items, activity };
  }

  function computeSectorMetrics(timeframe) {
    const stocks = getAllStocks ? getAllStocks() : [];
    const sectors = global.MarketData.SECTORS || [];

    return sectors.map((sec) => {
      const list = stocks.filter((s) => s.sector === sec);
      const totalCap = list.reduce((sum, s) => sum + safeNum(s.marketCap, 0), 0);
      const weightedPct = totalCap > 0
        ? round2(list.reduce((sum, s) => sum + safeNum(s.pctChange, 0) * safeNum(s.marketCap, 0), 0) / totalCap)
        : 0;
      const eqWeightedPeriod = list.map((s) => computeWindowAnalytics(s.history, s.currentPrice, s.openingPrice, s.pctChange, timeframe).periodPct).filter((v) => v !== null);
      const periodPct = eqWeightedPeriod.length
        ? round2(eqWeightedPeriod.reduce((a, b) => a + b, 0) / eqWeightedPeriod.length)
        : weightedPct;

      const adv = list.filter((s) => s.pctChange > 0.005).length;
      const dec = list.filter((s) => s.pctChange < -0.005).length;

      // Synthetic cap-weighted historical series from existing constituent stock histories (no fake noise)
      const minLen = list.length ? Math.min(...list.map((s) => (s.history || []).length)) : 0;
      const spark = [];
      if (minLen >= 2 && totalCap > 0) {
        const take = Math.min(24, minLen);
        for (let k = 0; k < take; k++) {
          let val = 0;
          list.forEach((s) => {
            const h = s.history;
            const pt = h[h.length - take + k];
            const ratio = s.openingPrice > 0 ? (pt.close / s.openingPrice) : 1;
            val += ratio * (safeNum(s.marketCap, 0) / totalCap);
          });
          spark.push(round2(val * 100));
        }
      }

      return {
        sector: sec,
        count: list.length,
        advancing: adv,
        declining: dec,
        weightedReturnPct: timeframe === 'FULL' ? weightedPct : periodPct,
        method: timeframe === 'FULL' ? 'Market-Cap Weighted' : 'Equal-Weighted Window',
        sparkValues: spark
      };
    });
  }

  function computeBreadthStats(items, scope, timeframe) {
    const pool = scope === 'EQUITY'
      ? items.filter((i) => i.assetType === 'EQUITY')
      : items;
    const eligible = pool.filter((i) => i.hasSufficientPeriod && i.periodPct !== null);
    const total = eligible.length;
    const advancing = eligible.filter((i) => i.periodPct > 0.005).length;
    const declining = eligible.filter((i) => i.periodPct < -0.005).length;
    const unchanged = total - advancing - declining;
    const adRatio = declining > 0 ? round2(advancing / declining) : null;
    const pctAdv = total > 0 ? round2((advancing / total) * 100) : 0;
    const pctDec = total > 0 ? round2((declining / total) * 100) : 0;
    const avgPct = total > 0 ? round2(eligible.reduce((s, i) => s + i.periodPct, 0) / total) : 0;

    let direction = 'NEUTRAL';
    if (pctAdv >= 60 && avgPct > 0.1) direction = 'BULLISH';
    else if (pctDec >= 60 && avgPct < -0.1) direction = 'BEARISH';
    else if (advancing > 0 && declining > 0) direction = 'MIXED';

    return {
      scopeLabel: scope === 'EQUITY' ? 'Equities Only (20)' : `All Eligible (${total}/${pool.length})`,
      total,
      poolCount: pool.length,
      advancing,
      declining,
      unchanged,
      adRatio,
      pctAdv,
      pctDec,
      avgPct,
      direction
    };
  }

  function computeSpreadOfMoves(items) {
    const eligible = items.filter((i) => i.hasSufficientPeriod && i.periodPct !== null);
    const vals = eligible.map((i) => i.periodPct).sort((a, b) => a - b);
    const count = vals.length;
    if (count === 0) {
      return { count: 0, median: null, mean: null, min: null, max: null, bins: [] };
    }
    const mid = Math.floor(count / 2);
    const median = count % 2 === 1 ? vals[mid] : round2((vals[mid - 1] + vals[mid]) / 2);
    const mean = round2(vals.reduce((s, v) => s + v, 0) / count);

    const bins = [
      { label: '≤-3%', min: -Infinity, max: -3, count: 0, kind: 'neg' },
      { label: '-3..-1%', min: -3, max: -1, count: 0, kind: 'neg' },
      { label: '-1..0%', min: -1, max: -0.005, count: 0, kind: 'neg' },
      { label: 'Flat', min: -0.005, max: 0.005, count: 0, kind: 'flat' },
      { label: '0..+1%', min: 0.005, max: 1, count: 0, kind: 'pos' },
      { label: '+1..+3%', min: 1, max: 3, count: 0, kind: 'pos' },
      { label: '>+3%', min: 3, max: Infinity, count: 0, kind: 'pos' }
    ];

    vals.forEach((v) => {
      for (let i = 0; i < bins.length; i++) {
        const b = bins[i];
        if (i === 0 && v <= b.max) { b.count++; break; }
        if (i === bins.length - 1 && v > b.min) { b.count++; break; }
        if (b.kind === 'flat' && v >= b.min && v <= b.max) { b.count++; break; }
        if (v > b.min && v <= b.max) { b.count++; break; }
      }
    });

    return {
      count,
      median,
      mean,
      min: vals[0],
      max: vals[vals.length - 1],
      bins: bins.map((b) => ({ ...b, pct: round2((b.count / count) * 100) }))
    };
  }

  function computeAssetClassSummary(items, activity, timeframe) {
    return ASSET_CLASS_META.map((meta) => {
      const group = items.filter((i) => i.assetType === meta.key);
      const valid = group.filter((i) => i.hasSufficientPeriod && i.periodPct !== null);
      const avgPct = valid.length ? round2(valid.reduce((s, i) => s + i.periodPct, 0) / valid.length) : null;
      const adv = valid.filter((i) => i.periodPct > 0.005).length;
      const dec = valid.filter((i) => i.periodPct < -0.005).length;
      const txStats = activity.byAsset[meta.key] || { tradeCount: 0, tradedValue: 0, tradedQty: 0 };

      // Extra metric clarity for special asset classes
      let extraMetric = '';
      if (meta.key === 'BOND' && group.length) {
        const avgYtm = round2(group.reduce((s, b) => s + safeNum(b.ytmPct, 0), 0) / group.length);
        extraMetric = `Avg YTM ${avgYtm.toFixed(2)}%`;
      } else if (meta.key === 'MONEY_MARKET' && group.length) {
        const avgYld = round2(group.reduce((s, m) => s + safeNum(m.annualYieldPct, 0), 0) / group.length);
        extraMetric = `Avg Yield ${avgYld.toFixed(2)}%`;
      }

      // Representative sparkline from first constituent with sufficient history
      const refItem = group.find((g) => g.sparkValues && g.sparkValues.length >= 2);
      return {
        ...meta,
        totalCount: group.length,
        validCount: valid.length,
        avgPct,
        advancing: adv,
        declining: dec,
        participantTrades: txStats.tradeCount,
        participantValue: txStats.tradedValue,
        extraMetric,
        sparkValues: refItem ? refItem.sparkValues : [],
        methodLabel: 'Equal-weighted return (%)'
      };
    });
  }

  function computeVolatilityBreakdown(items) {
    const classes = ['EQUITY', 'CRYPTO', 'COMMODITY', 'FOREX', 'BOND'];
    const perClass = classes.map((key) => {
      const meta = ASSET_CLASS_META.find((m) => m.key === key) || { key, label: key };
      const group = items.filter((i) => i.assetType === key);
      const vols = group.map((i) => i.obsVolatilityPct).filter((v) => v !== null && Number.isFinite(v));
      const avgVol = vols.length ? round2(vols.reduce((s, v) => s + v, 0) / vols.length) : null;
      return {
        key,
        label: key === 'BOND' ? 'Bonds (Price σ)' : meta.label,
        avgVolPct: avgVol,
        sampleCount: vols.length
      };
    });

    const validClassVols = perClass.map((c) => c.avgVolPct).filter((v) => v !== null);
    const compositeVolPct = validClassVols.length
      ? round2(validClassVols.reduce((s, v) => s + v, 0) / validClassVols.length)
      : null;

    let classification = 'Insufficient';
    if (compositeVolPct !== null) {
      if (compositeVolPct >= 1.8) classification = 'High';
      else if (compositeVolPct >= 1.0) classification = 'Elevated';
      else if (compositeVolPct >= 0.45) classification = 'Moderate';
      else classification = 'Low';
    }

    return {
      perClass,
      compositeVolPct,
      classification,
      formula: 'Equal-weighted mean of per-instrument tick return σ across Equity, Crypto, Commodity, FX & Bond prices'
    };
  }

  function computeRiskSentiment(items, breadth, sectors, volatility) {
    const equities = items.filter((i) => i.assetType === 'EQUITY');
    const bonds = items.filter((i) => i.assetType === 'BOND');
    const commodities = items.filter((i) => i.assetType === 'COMMODITY');
    const crypto = items.filter((i) => i.assetType === 'CRYPTO');
    const gold = items.find((i) => i.symbol === 'GOLD');
    const usdinr = items.find((i) => i.symbol === 'USD/INR');

    const avgPctOf = (arr) => {
      const v = arr.map((x) => x.periodPct).filter((n) => n !== null);
      return v.length ? round2(v.reduce((s, n) => s + n, 0) / v.length) : null;
    };

    const eqAvg = avgPctOf(equities) || 0;
    const goldPct = gold && gold.periodPct !== null ? gold.periodPct : 0;
    const fxPct = usdinr && usdinr.periodPct !== null ? usdinr.periodPct : 0;
    const bondAvg = avgPctOf(bonds);
    const commAvg = avgPctOf(commodities);
    const cryptoAvg = avgPctOf(crypto);

    const bankingSec = sectors.find((s) => s.sector === 'Banking');
    const itSec = sectors.find((s) => s.sector === 'IT');
    const bankingVsIt = bankingSec && itSec ? round2(bankingSec.weightedReturnPct - itSec.weightedReturnPct) : 0;

    // Transparent 0–100 composite score
    const clamp01 = (v) => Math.max(0, Math.min(1, v));
    const breadthScore = (breadth.pctAdv / 100) * 40;
    const eqMomScore = clamp01((eqAvg + 3) / 6) * 30;
    const riskRotScore = clamp01(((eqAvg - goldPct) + 4) / 8) * 15;
    const eqVol = volatility.perClass.find((c) => c.key === 'EQUITY');
    const volVal = eqVol && eqVol.avgVolPct !== null ? eqVol.avgVolPct : 0.4;
    const volScore = clamp01(1 - (volVal / 2.5)) * 15;

    const score = Math.round(Math.max(0, Math.min(100, breadthScore + eqMomScore + riskRotScore + volScore)));

    let label = 'NEUTRAL';
    let color = '#858E98';
    if (score <= 20) { label = 'RISK-OFF'; color = '#C97878'; }
    else if (score <= 40) { label = 'CAUTIOUS'; color = '#C59A5B'; }
    else if (score <= 60) { label = 'NEUTRAL'; color = '#858E98'; }
    else if (score <= 80) { label = 'CONSTRUCTIVE'; color = '#7A9E8A'; }
    else { label = 'RISK-ON'; color = '#72A88A'; }

    const factors = [
      { label: 'Equities (20)', val: eqAvg, display: `${eqAvg >= 0 ? '+' : ''}${eqAvg.toFixed(2)}%`, kind: 'dir' },
      { label: 'Banking vs IT', val: bankingVsIt, display: `${bankingVsIt >= 0 ? '+' : ''}${bankingVsIt.toFixed(2)} pp`, kind: 'dir' },
      { label: 'Equity Volatility σ', val: -(volVal), display: eqVol && eqVol.avgVolPct !== null ? `${eqVol.avgVolPct.toFixed(2)}%` : 'N/A', kind: 'vol' },
      { label: 'Bond Prices', val: bondAvg || 0, display: bondAvg !== null ? `${bondAvg >= 0 ? '+' : ''}${bondAvg.toFixed(2)}%` : 'N/A', kind: 'dir' },
      { label: 'USD/INR Rate', val: -fxPct, display: usdinr && usdinr.periodPct !== null ? `${fxPct >= 0 ? '+' : ''}${fxPct.toFixed(2)}%` : 'N/A', kind: 'dir' },
      { label: 'Commodities (6)', val: commAvg || 0, display: commAvg !== null ? `${commAvg >= 0 ? '+' : ''}${commAvg.toFixed(2)}%` : 'N/A', kind: 'dir' },
      { label: 'Crypto Spot (10)', val: cryptoAvg || 0, display: cryptoAvg !== null ? `${cryptoAvg >= 0 ? '+' : ''}${cryptoAvg.toFixed(2)}%` : 'N/A', kind: 'dir' }
    ];

    return {
      score,
      label,
      color,
      factors,
      methodology: 'Composite = Breadth (40%) + Equity Momentum (30%) + Equity-vs-Gold Rotation (15%) + Low-Vol Stability (15%)'
    };
  }

  function computeBreadthHistory() {
    const stocks = getAllStocks ? getAllStocks() : [];
    const minLen = stocks.length ? Math.min(...stocks.map((s) => (s.history || []).length)) : 0;
    if (minLen < 2) return [];
    const count = Math.min(30, minLen);
    const out = [];
    for (let k = 0; k < count; k++) {
      let adv = 0;
      let dec = 0;
      let ts = Date.now();
      stocks.forEach((s) => {
        const pt = s.history[s.history.length - count + k];
        if (pt) ts = pt.time || ts;
        if (pt && s.openingPrice > 0) {
          const pct = ((pt.close - s.openingPrice) / s.openingPrice) * 100;
          if (pct > 0.005) adv++;
          else if (pct < -0.005) dec++;
        }
      });
      out.push({ time: ts, advancing: adv, declining: dec, pctAdv: round2((adv / stocks.length) * 100) });
    }
    return out;
  }

  function getEventImpactAnalysis(items) {
    // Strictly inspect participant-visible news & active event banner only
    const newsList = Array.isArray(state.news) ? state.news : [];
    return newsList.slice(0, 12).map((n) => {
      const affectedSyms = Array.isArray(n.affectedStocks) ? n.affectedStocks : [];
      const affectedSectors = Array.isArray(n.affectedSectors) ? n.affectedSectors : [];
      const matched = items.filter((it) => affectedSyms.includes(it.symbol) || affectedSectors.includes(it.sector));
      const validMatched = matched.filter((m) => m.hasSufficientPeriod && m.periodPct !== null);
      const observedAvgPct = validMatched.length
        ? round2(validMatched.reduce((s, m) => s + m.periodPct, 0) / validMatched.length)
        : null;

      return {
        id: n.id,
        headline: n.headline,
        category: n.category || 'MARKET EVENT',
        severity: n.severity || 'INFO',
        timestamp: n.timestamp,
        affectedStocks: affectedSyms.slice(0, 5),
        affectedSectors: affectedSectors.slice(0, 4),
        observedAvgPct,
        matchedCount: validMatched.length,
        attributionLabel: 'Observed market movement after event'
      };
    });
  }

  function getActivityTimeline(items, breadth) {
    const entries = [];
    const nifty = state.indices && state.indices.NIFTY50;
    const sensex = state.indices && state.indices.SENSEX;

    if (nifty && Math.abs(nifty.pctChange) >= 0.1) {
      entries.push({
        time: state.lastTickAt || Date.now(),
        symbol: 'NIFTY50',
        title: 'Simulation NIFTY 50 Index Move',
        pct: nifty.pctChange,
        detail: `Level ${nifty.currentValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
        action: `setMarketCategory('indices')`
      });
    }
    if (sensex && Math.abs(sensex.pctChange) >= 0.1) {
      entries.push({
        time: state.lastTickAt || Date.now(),
        symbol: 'SENSEX',
        title: 'Simulation SENSEX Index Move',
        pct: sensex.pctChange,
        detail: `Level ${sensex.currentValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`,
        action: `setMarketCategory('indices')`
      });
    }

    // Notable threshold movers (> 1.25% magnitude)
    items
      .filter((it) => it.hasSufficientPeriod && it.periodPct !== null && Math.abs(it.periodPct) >= 1.25)
      .sort((a, b) => Math.abs(b.periodPct) - Math.abs(a.periodPct))
      .slice(0, 6)
      .forEach((it) => {
        entries.push({
          time: state.lastTickAt || Date.now(),
          symbol: it.symbol,
          title: `${it.name} (${it.groupLabel})`,
          pct: it.periodPct,
          detail: `${it.pricePrefix}${Number(it.currentPrice).toLocaleString('en-IN', { minimumFractionDigits: it.decimals, maximumFractionDigits: it.decimals })}`,
          action: it.openAction
        });
      });

    // Latest public news triggers
    (state.news || []).slice(0, 4).forEach((n) => {
      entries.push({
        time: n.timestamp || Date.now(),
        symbol: n.category || 'EVENT',
        title: n.headline,
        pct: null,
        detail: n.severity || 'EVENT',
        action: `navigateTo('news')`
      });
    });

    if (breadth && breadth.total > 0) {
      entries.push({
        time: state.lastTickAt || Date.now(),
        symbol: 'BREADTH',
        title: `Market Breadth ${breadth.direction}`,
        pct: breadth.avgPct,
        detail: `${breadth.advancing} Adv / ${breadth.declining} Dec`,
        action: `setGlanceTab('breadth')`
      });
    }

    return entries.sort((a, b) => (b.time || 0) - (a.time || 0)).slice(0, 12);
  }

  function getSnapshot(timeframe, breadthScope) {
    const tf = timeframe || 'FULL';
    const scope = breadthScope || 'ALL';
    const { items, activity } = getUnifiedUniverse(tf);
    const sectors = computeSectorMetrics(tf);
    const breadth = computeBreadthStats(items, scope, tf);
    const equityBreadth = computeBreadthStats(items, 'EQUITY', tf);
    const assetClasses = computeAssetClassSummary(items, activity, tf);
    const spread = computeSpreadOfMoves(items);
    const volatility = computeVolatilityBreakdown(items);
    const sentiment = computeRiskSentiment(items, equityBreadth, sectors, volatility);
    const eventImpact = getEventImpactAnalysis(items);
    const timeline = getActivityTimeline(items, breadth);
    const breadthHistory = computeBreadthHistory();

    return {
      timeframe: tf,
      items,
      activity,
      sectors,
      breadth,
      equityBreadth,
      assetClasses,
      spread,
      volatility,
      sentiment,
      eventImpact,
      timeline,
      breadthHistory
    };
  }

  global.MarketGlanceEngine = {
    ASSET_CLASS_META,
    getUnifiedUniverse,
    computeSectorMetrics,
    computeBreadthStats,
    computeSpreadOfMoves,
    computeVolatilityBreakdown,
    computeRiskSentiment,
    getSnapshot
  };
})(typeof window !== 'undefined' ? window : globalThis);
