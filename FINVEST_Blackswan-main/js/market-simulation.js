/**
 * Black Swan Terminal - Centralized Market Price Simulation Engine
 * Handles 2-minute market ticks, sector correlations, once-only news impacts,
 * and Simulation NIFTY 50 / SENSEX index calculations.
 */
(function (global) {
  'use strict';

  const { SIMULATION_CONFIG, SECTORS, COMMODITY_CATEGORIES, PRE_BLACK_SWAN_NEWS } = global.MarketData;
  const { round2, clamp } = global.MarketUtils;
  const {
    state,
    createSeededRng,
    getAllStocks,
    getAllCommodities,
    getAllProperties,
    getAllReits,
    getAllCryptoCoins,
    getCryptoCoin,
    getProperty,
    notify
  } = global.MarketState;

  let simTimer = null;
  let countdownTimer = null;

  function randomInRange(rngFn, min, max) {
    return min + rngFn() * (max - min);
  }

  function isTradingAllowed() {
    return state.marketStatus === 'OPEN' || state.marketStatus === 'EMERGENCY TRADING';
  }

  /**
   * Apply a single stock or commodity price transition and append a price-history candle.
   * Ensures price never becomes zero or negative and preserves all prior history.
   */
  function applyInstrumentPriceChange(inst, newPrice, volumeDelta, timestampMs, eventId) {
    const prevPrice = inst.currentPrice;
    const clampedPrice = Math.max(SIMULATION_CONFIG.minPrice, round2(newPrice));
    const ret = prevPrice > 0 ? (clampedPrice - prevPrice) / prevPrice : 0;
    const isCrypto = inst.assetType === 'CRYPTO';
    const roundCryptoVol = (v) => {
      const f = Math.pow(10, inst.qtyDecimals || 4);
      return Math.round((Number(v || 0) + Number.EPSILON) * f) / f;
    };

    inst.currentPrice = clampedPrice;
    inst.dayHigh = round2(Math.max(inst.dayHigh, clampedPrice));
    inst.dayLow = round2(Math.min(inst.dayLow, clampedPrice));
    if (isCrypto) {
      const cryptoVolAdd = Math.max(0, roundCryptoVol(volumeDelta || 0));
      inst.volume = roundCryptoVol((inst.volume || 0) + cryptoVolAdd);
      inst.peakPrice = round2(Math.max(inst.peakPrice || inst.openingPrice || clampedPrice, clampedPrice));
      inst.troughPrice = round2(Math.min(inst.troughPrice || inst.openingPrice || clampedPrice, clampedPrice));
      if (typeof inst.circulatingSupply === 'number') {
        inst.marketCap = round2(clampedPrice * inst.circulatingSupply);
      }
    } else {
      inst.volume = Math.max(0, Math.round(inst.volume + (volumeDelta || 0)));
      if (typeof inst.sharesCr === 'number') {
        inst.marketCap = round2(clampedPrice * inst.sharesCr);
      }
    }
    inst.absChange = round2(clampedPrice - inst.previousClose);
    inst.pctChange = inst.previousClose > 0
      ? round2(((clampedPrice - inst.previousClose) / inst.previousClose) * 100)
      : 0;
    inst.lastTickReturn = ret;

    const wickPad = isCrypto
      ? Math.abs(clampedPrice - prevPrice) * 0.22 + clampedPrice * ((inst.baseSpreadBps || 6) / 10000)
      : Math.abs(clampedPrice - prevPrice) * 0.25 + clampedPrice * 0.0006;
    inst.history.push({
      time: timestampMs || Date.now(),
      open: prevPrice,
      high: round2(Math.max(prevPrice, clampedPrice) + wickPad * 0.5),
      low: Math.max(SIMULATION_CONFIG.minPrice, round2(Math.min(prevPrice, clampedPrice) - wickPad * 0.5)),
      close: clampedPrice,
      volume: isCrypto ? Math.max(0, roundCryptoVol(volumeDelta || 0)) : Math.max(50, Math.round(volumeDelta || 250)),
      eventId: eventId || null
    });

    if (isCrypto && global.CryptoEngine) {
      global.CryptoEngine.syncCoinBook(inst.symbol);
    }

    return ret;
  }

  function applyStockPriceChange(stock, newPrice, volumeDelta, timestampMs, eventId) {
    return applyInstrumentPriceChange(stock, newPrice, volumeDelta, timestampMs, eventId);
  }

  /**
   * Recalculate Simulation NIFTY 50 and Simulation SENSEX from a map of stock returns.
   * Formula:
   *   Index Return = Sum(Stock Weight * Stock Return)
   *   New Index Value = Previous Index Value * (1 + Index Return)
   */
  function recalculateIndices(stockReturnsByTicker, timestampMs) {
    const stocks = getAllStocks();
    let niftyReturn = 0;
    let sensexReturn = 0;

    stocks.forEach((stock) => {
      const r = stockReturnsByTicker[stock.ticker] || 0;
      niftyReturn += stock.niftyWeight * r;
      sensexReturn += stock.sensexWeight * r;
    });

    const ts = timestampMs || Date.now();

    const nifty = state.indices.NIFTY50;
    const prevNifty = nifty.currentValue;
    nifty.currentValue = Math.max(1, round2(prevNifty * (1 + niftyReturn)));
    nifty.absChange = round2(nifty.currentValue - nifty.baseValue);
    nifty.pctChange = nifty.baseValue > 0
      ? round2(((nifty.currentValue - nifty.baseValue) / nifty.baseValue) * 100)
      : 0;
    nifty.direction = nifty.currentValue > prevNifty ? 'UP' : nifty.currentValue < prevNifty ? 'DOWN' : 'FLAT';
    nifty.history.push({ time: ts, value: nifty.currentValue });

    const sensex = state.indices.SENSEX;
    const prevSensex = sensex.currentValue;
    sensex.currentValue = Math.max(1, round2(prevSensex * (1 + sensexReturn)));
    sensex.absChange = round2(sensex.currentValue - sensex.baseValue);
    sensex.pctChange = sensex.baseValue > 0
      ? round2(((sensex.currentValue - sensex.baseValue) / sensex.baseValue) * 100)
      : 0;
    sensex.direction = sensex.currentValue > prevSensex ? 'UP' : sensex.currentValue < prevSensex ? 'DOWN' : 'FLAT';
    sensex.history.push({ time: ts, value: sensex.currentValue });

    const props = typeof getAllProperties === 'function' ? getAllProperties() : [];
    if (props.length && state.realEstateMarketIndex) {
      const ratioAvg = props.reduce((acc, p) => acc + (p.openingPrice > 0 ? p.currentPrice / p.openingPrice : 1), 0) / props.length;
      const reIdx = state.realEstateMarketIndex;
      const prevRe = reIdx.currentValue;
      reIdx.currentValue = Math.max(1, round2(reIdx.baseValue * ratioAvg));
      reIdx.absChange = round2(reIdx.currentValue - reIdx.baseValue);
      reIdx.pctChange = reIdx.baseValue > 0 ? round2(((reIdx.currentValue - reIdx.baseValue) / reIdx.baseValue) * 100) : 0;
      reIdx.direction = reIdx.currentValue > prevRe ? 'UP' : reIdx.currentValue < prevRe ? 'DOWN' : 'FLAT';
      reIdx.history.push({ time: ts, value: reIdx.currentValue });
      if (reIdx.history.length > 240) reIdx.history.shift();
    }
  }

  /**
   * Compute news impact for a given stock, commodity, property, or REIT from a news event object.
   */
  function getStockNewsImpact(newsItem, inst) {
    if (!newsItem) return 0;
    const sym = inst.ticker || inst.symbol || inst.id;
    const sec = inst.sector || inst.category;
    if (newsItem.stockImpacts && typeof newsItem.stockImpacts[sym] === 'number') {
      return newsItem.stockImpacts[sym];
    }
    if (inst.assetType === 'PROPERTY') {
      let impact = 0;
      if (newsItem.propertyCategoryImpacts && typeof newsItem.propertyCategoryImpacts[inst.category] === 'number') {
        impact += newsItem.propertyCategoryImpacts[inst.category];
      }
      if (newsItem.cityImpacts && typeof newsItem.cityImpacts[inst.city] === 'number') {
        impact += newsItem.cityImpacts[inst.city];
      }
      if (impact !== 0) return impact;
    }
    if (inst.assetType === 'REIT' && newsItem.reitImpacts && typeof newsItem.reitImpacts[sym] === 'number') {
      return newsItem.reitImpacts[sym];
    }
    if (inst.assetType === 'CRYPTO' && newsItem.cryptoImpacts && typeof newsItem.cryptoImpacts[sym] === 'number') {
      return newsItem.cryptoImpacts[sym];
    }
    if (newsItem.sectorImpacts && typeof newsItem.sectorImpacts[sec] === 'number') {
      return newsItem.sectorImpacts[sec];
    }
    if (typeof newsItem.defaultImpact === 'number' &&
        ((newsItem.affectedStocks && newsItem.affectedStocks.includes(sym)) ||
         (newsItem.affectedSectors && newsItem.affectedSectors.includes(sec)))) {
      return newsItem.defaultImpact;
    }
    return 0;
  }

  function refreshPropertyYields(prop) {
    if (!prop || !prop.currentPrice) return;
    const grossAnnual = (prop.monthlyRentPerSqFt || 0) * (prop.occupancyRate || 0) * 12;
    const netAnnual = Math.max(0, ((prop.monthlyRentPerSqFt || 0) * (prop.occupancyRate || 0) - (prop.maintenancePerSqFt || 0)) * 12);
    prop.grossYieldPct = round2((grossAnnual / prop.currentPrice) * 100);
    prop.netYieldPct = round2((netAnnual / prop.currentPrice) * 100);
  }

  function recalculateReitsFromProperties(timestampMs, rngFn, eventId, newsItem) {
    const reits = typeof getAllReits === 'function' ? getAllReits() : [];
    const ts = timestampMs || Date.now();
    const rng = typeof rngFn === 'function' ? rngFn : Math.random;
    reits.forEach((reit) => {
      let weightedRatio = 0;
      let totalW = 0;
      (reit.holdingsComposition || []).forEach((comp) => {
        const prop = typeof getProperty === 'function' ? getProperty(comp.propertyId) : null;
        if (prop && prop.openingPrice > 0) {
          weightedRatio += (comp.weightPct / 100) * (prop.currentPrice / prop.openingPrice);
          totalW += comp.weightPct / 100;
        }
      });
      const normRatio = totalW > 0 ? weightedRatio / totalW : 1;
      const newNav = Math.max(10, round2((reit.openingNav || 100) * normRatio));
      reit.nav = newNav;

      const adminNewsShift = newsItem ? getStockNewsImpact(newsItem, reit) * 100 : 0;
      const sentimentDelta = ((rng() - 0.49) * 0.45) + adminNewsShift;
      const nextPrem = clamp((reit.premiumDiscountPct || 0) + sentimentDelta, -3.5, 4.0);
      reit.premiumDiscountPct = round2(nextPrem);

      const newMarketPrice = Math.max(10, round2(newNav * (1 + reit.premiumDiscountPct / 100)));
      const volTick = Math.floor(240 + rng() * 480);
      applyInstrumentPriceChange(reit, newMarketPrice, volTick, ts, eventId || null);

      if (reit.openingNav > 0 && newMarketPrice > 0) {
        reit.distributionYieldAnnual = round2(((reit.distributionPerUnitPerPeriod || 0.85) * 8) / newMarketPrice * 10000) / 10000;
      }
      reit.navHistory.push({
        time: ts,
        nav: reit.nav,
        price: reit.currentPrice,
        premiumPct: reit.premiumDiscountPct
      });
      if (reit.navHistory.length > 180) reit.navHistory.shift();
    });
  }

  /**
   * Credit monthly/periodic net rental income for Properties and periodic cash distributions for REITs.
   * Guarded by periodId in state.creditedRentalPeriods so periods never double-credit.
   */
  function processRealEstateIncomePeriod(periodId, options) {
    const opts = options || {};
    const pid = String(periodId || `RE-PERIOD-${(state.realEstatePeriodCount || 0) + 1}`);
    if (state.creditedRentalPeriods[pid]) {
      return { skipped: true, reason: 'ALREADY_CREDITED', periodId: pid, totalCredited: 0 };
    }
    state.creditedRentalPeriods[pid] = true;
    state.realEstatePeriodCount = (state.realEstatePeriodCount || 0) + 1;
    const periodNumber = state.realEstatePeriodCount;
    const ts = opts.timestamp || Date.now();

    let totalRentalCredited = 0;
    let totalDistributionsCredited = 0;
    const holdings = (state.portfolio && state.portfolio.holdings) || {};

    Object.keys(holdings).forEach((ticker) => {
      const h = holdings[ticker];
      if (!h || h.quantity <= 0) return;

      const prop = typeof getProperty === 'function' ? getProperty(ticker) : null;
      if (prop) {
        const ownedSqFt = round2(h.quantity);
        const grossRent = round2(ownedSqFt * (prop.monthlyRentPerSqFt || 0) * (prop.occupancyRate || 0));
        const maintenance = round2(ownedSqFt * (prop.maintenancePerSqFt || 0));
        const netRent = round2(Math.max(0, grossRent - maintenance));
        if (netRent > 0) {
          state.portfolio.cash = round2(state.portfolio.cash + netRent);
          state.portfolio.cumulativeRentalIncome = round2((state.portfolio.cumulativeRentalIncome || 0) + netRent);
          state.portfolio.rentalIncomeByProperty[prop.id] = round2((state.portfolio.rentalIncomeByProperty[prop.id] || 0) + netRent);
          totalRentalCredited = round2(totalRentalCredited + netRent);

          state.rentalHistory.unshift({
            periodId: pid,
            periodNumber,
            timestamp: ts,
            propertyId: prop.id,
            propertyName: prop.name,
            ownedSqFt,
            monthlyRentPerSqFt: prop.monthlyRentPerSqFt,
            occupancyRate: prop.occupancyRate,
            grossRent,
            maintenance,
            netRent
          });
          if (state.rentalHistory.length > 200) state.rentalHistory.pop();

          state.transactions.unshift({
            id: `TXN-RENT-${pid}-${prop.id}`,
            timestamp: ts,
            type: 'PROPERTY_RENTAL_INCOME',
            ticker: prop.id,
            name: prop.name,
            assetType: 'PROPERTY',
            unit: prop.unit,
            quantity: ownedSqFt,
            price: round2((prop.monthlyRentPerSqFt || 0) * (prop.occupancyRate || 0)),
            grossAmount: grossRent,
            fee: maintenance,
            netCashChange: netRent,
            orderId: pid,
            cashAfter: state.portfolio.cash
          });
        }
        return;
      }

      const reit = state.reits && state.reits[ticker];
      if (reit) {
        const ownedUnits = round2(h.quantity);
        const distPerUnit = round2(reit.distributionPerUnitPerPeriod || 0.85);
        const netDist = round2(ownedUnits * distPerUnit);
        if (netDist > 0) {
          state.portfolio.cash = round2(state.portfolio.cash + netDist);
          state.portfolio.cumulativeDistributions = round2((state.portfolio.cumulativeDistributions || 0) + netDist);
          state.portfolio.distributionsByReit[reit.id] = round2((state.portfolio.distributionsByReit[reit.id] || 0) + netDist);
          totalDistributionsCredited = round2(totalDistributionsCredited + netDist);

          state.distributionHistory.unshift({
            periodId: pid,
            periodNumber,
            timestamp: ts,
            reitId: reit.id,
            reitName: reit.name,
            ownedUnits,
            distributionPerUnit: distPerUnit,
            netDistribution: netDist
          });
          if (state.distributionHistory.length > 200) state.distributionHistory.pop();

          state.transactions.unshift({
            id: `TXN-DIST-${pid}-${reit.id}`,
            timestamp: ts,
            type: 'REIT_DISTRIBUTION',
            ticker: reit.id,
            name: reit.name,
            assetType: 'REIT',
            unit: reit.unit,
            quantity: ownedUnits,
            price: distPerUnit,
            grossAmount: netDist,
            fee: 0,
            netCashChange: netDist,
            orderId: pid,
            cashAfter: state.portfolio.cash
          });
        }
      }
    });

    const totalCredited = round2(totalRentalCredited + totalDistributionsCredited);
    if (!opts.skipNotify) {
      notify('REAL_ESTATE_INCOME', {
        periodId: pid,
        periodNumber,
        totalRentalCredited,
        totalDistributionsCredited,
        totalCredited
      });
    }
    return {
      skipped: false,
      periodId: pid,
      periodNumber,
      totalRentalCredited,
      totalDistributionsCredited,
      totalCredited
    };
  }

  /**
   * Trigger a news event immediately and apply its price impact ONCE.
   * Subsequent calls with the same newsItem.id are safely ignored.
   */
  function triggerNewsEvent(newsItem, options) {
    if (!newsItem || !newsItem.id) return false;
    if (state.appliedNewsIds[newsItem.id]) {
      return false; // Already applied — never apply twice
    }

    const opts = options || {};
    const ts = opts.timestamp || Date.now();
    state.appliedNewsIds[newsItem.id] = true;

    const newsRecord = {
      id: newsItem.id,
      headline: newsItem.headline,
      description: newsItem.description,
      timestamp: ts,
      category: newsItem.category || 'MARKET NEWS',
      severity: newsItem.severity || 'MEDIUM',
      affectedSectors: newsItem.affectedSectors ? [...newsItem.affectedSectors] : [],
      affectedStocks: newsItem.affectedStocks ? [...newsItem.affectedStocks] : [],
      priceImpact: { ...(newsItem.sectorImpacts || {}), ...(newsItem.stockImpacts || {}) },
      displayImpact: newsItem.displayImpact || '',
      applied: true
    };
    state.news.unshift(newsRecord);

    if (opts.applyPriceImpact !== false) {
      const stockReturns = {};
      getAllStocks().forEach((stock) => {
        const impact = getStockNewsImpact(newsItem, stock);
        if (impact !== 0) {
          const newPrice = stock.currentPrice * (1 + impact);
          const volBoost = Math.floor(stock.baseVolume * 0.04 * (1 + Math.abs(impact) * 10));
          stockReturns[stock.ticker] = applyInstrumentPriceChange(stock, newPrice, volBoost, ts, newsItem.id);
        } else {
          stockReturns[stock.ticker] = 0;
        }
      });

      getAllCommodities().forEach((comm) => {
        const impact = getStockNewsImpact(newsItem, comm);
        if (impact !== 0) {
          const newPrice = comm.currentPrice * (1 + impact);
          const volBoost = Math.floor((comm.volume * 0.02 + 200) * (1 + Math.abs(impact) * 10));
          applyInstrumentPriceChange(comm, newPrice, volBoost, ts, newsItem.id);
        }
      });

      (typeof getAllProperties === 'function' ? getAllProperties() : []).forEach((prop) => {
        const impact = getStockNewsImpact(newsItem, prop);
        if (impact !== 0) {
          const newPrice = prop.currentPrice * (1 + impact);
          const volBoost = Math.floor((prop.volume * 0.015 + 120) * (1 + Math.abs(impact) * 10));
          applyInstrumentPriceChange(prop, newPrice, volBoost, ts, newsItem.id);
          refreshPropertyYields(prop);
        }
      });

      recalculateReitsFromProperties(ts, Math.random, newsItem.id, newsItem);
      recalculateIndices(stockReturns, ts);

      if (global.TradingEngine && isTradingAllowed()) {
        global.TradingEngine.processLimitOrders();
      }
    }

    notify('NEWS_EVENT', newsRecord);
    return true;
  }

  /**
   * Run one centralized 2-minute market simulation tick.
   * Formula:
   *   Total Return = Base Market Return + Sector Return + News Impact + Company Impact + Random Movement
   *   New Price = Previous Price * (1 + Total Return)
   */
  function runTick(options) {
    const opts = options || {};
    const nowMs = opts.timestamp || Date.now();

    if (!isTradingAllowed() && !opts.force) {
      state.nextTickAt = nowMs + SIMULATION_CONFIG.tickIntervalMs;
      notify('TICK_SKIPPED_STATUS');
      return { skipped: true, reason: state.marketStatus };
    }

    const rng = opts.seed !== undefined ? createSeededRng(opts.seed) : Math.random;

    state.tickCount += 1;
    state.lastTickAt = nowMs;
    state.nextTickAt = nowMs + SIMULATION_CONFIG.tickIntervalMs;

    // 1. Generate Base Market Return ONCE per update
    const baseMarketReturn = randomInRange(
      rng,
      SIMULATION_CONFIG.baseMarketRange.min,
      SIMULATION_CONFIG.baseMarketRange.max
    );

    // 2. Generate Sector Return ONCE per sector per update
    const sectorReturns = {};
    SECTORS.forEach((sec) => {
      sectorReturns[sec] = randomInRange(
        rng,
        SIMULATION_CONFIG.sectorRange.min,
        SIMULATION_CONFIG.sectorRange.max
      );
    });

    // 3. Check if a scheduled Pre-Black-Swan news event triggers on this tick (applied once)
    let triggeredNews = null;
    if (!opts.skipScheduledNews) {
      const candidate = PRE_BLACK_SWAN_NEWS.find(
        (n) => n.triggerOnTick === state.tickCount && !state.appliedNewsIds[n.id]
      );
      if (candidate) {
        state.appliedNewsIds[candidate.id] = true;
        triggeredNews = {
          id: candidate.id,
          headline: candidate.headline,
          description: candidate.description,
          timestamp: nowMs,
          category: candidate.category,
          severity: candidate.severity,
          affectedSectors: [...candidate.affectedSectors],
          affectedStocks: [...candidate.affectedStocks],
          priceImpact: { ...(candidate.sectorImpacts || {}), ...(candidate.stockImpacts || {}) },
          displayImpact: candidate.displayImpact,
          applied: true
        };
        state.news.unshift(triggeredNews);
      }
    }

    const companyImpacts = opts.companyImpacts || {};
    const stockReturns = {};

    // 4. Update all 20 stocks centrally (Random movement generated once per stock per update)
    getAllStocks().forEach((stock) => {
      const sectorRet = (sectorReturns[stock.sector] || 0) * stock.sectorSensitivity;
      const randomMove = randomInRange(
        rng,
        SIMULATION_CONFIG.randomRange.min,
        SIMULATION_CONFIG.randomRange.max
      );
      const companyImpact = typeof companyImpacts[stock.ticker] === 'number'
        ? companyImpacts[stock.ticker]
        : 0;
      const newsImpact = triggeredNews
        ? getStockNewsImpact(
            PRE_BLACK_SWAN_NEWS.find((n) => n.id === triggeredNews.id),
            stock
          )
        : 0;

      // Cap normal market/sector/company/random component at ±1.25%
      const normalComponent = clamp(
        baseMarketReturn + sectorRet + companyImpact + randomMove,
        -SIMULATION_CONFIG.normalUpdateCap,
        SIMULATION_CONFIG.normalUpdateCap
      );
      const totalReturn = normalComponent + newsImpact;

      const newPrice = stock.currentPrice * (1 + totalReturn);
      const volTick = Math.floor((stock.baseVolume * 0.015) * (0.7 + rng() * 0.9) * (1 + Math.abs(totalReturn) * 40));

      stockReturns[stock.ticker] = applyStockPriceChange(
        stock,
        newPrice,
        volTick,
        nowMs,
        triggeredNews ? triggeredNews.id : null
      );
    });

    // 5. Update Simulation NIFTY 50 & SENSEX
    recalculateIndices(stockReturns, nowMs);

    // 5b. Update all 6 Commodities centrally using Base + Category + Commodity-Specific + News + Correlation
    const newsDef = triggeredNews
      ? PRE_BLACK_SWAN_NEWS.find((n) => n.id === triggeredNews.id)
      : null;
    const baseCommodityReturn = (baseMarketReturn * 0.4) + randomInRange(rng, -0.0012, 0.0012);
    const commCategoryReturns = {};
    (COMMODITY_CATEGORIES || []).forEach((cat) => {
      const bound = cat === 'Energy' ? 0.0032 : cat === 'Industrial Metal' ? 0.0024 : 0.0020;
      commCategoryReturns[cat] = randomInRange(rng, -bound, bound);
    });

    const commTicks = {};
    getAllCommodities().forEach((comm) => {
      const catImpact = (commCategoryReturns[comm.category] || 0) * comm.categorySensitivity;
      const randomSpec = randomInRange(rng, -comm.volatilityFactor, comm.volatilityFactor);

      // Inter-commodity directional correlation (e.g., Silver tracks Gold, Aluminium tracks Copper, NatGas tracks Crude)
      let corrImpact = 0;
      if (comm.symbol === 'SILVER' && typeof commTicks.GOLD === 'number') corrImpact = commTicks.GOLD * 0.35;
      else if (comm.symbol === 'ALUMINIUM' && typeof commTicks.COPPER === 'number') corrImpact = commTicks.COPPER * 0.30;
      else if (comm.symbol === 'NATGAS' && typeof commTicks.CRUDE === 'number') corrImpact = commTicks.CRUDE * 0.25;

      const newsImpact = newsDef ? getStockNewsImpact(newsDef, comm) : 0;
      const normalComp = clamp(
        (baseCommodityReturn * comm.baseSensitivity) + catImpact + randomSpec + corrImpact,
        -SIMULATION_CONFIG.normalUpdateCap,
        SIMULATION_CONFIG.normalUpdateCap
      );
      const totalReturn = normalComp + newsImpact;
      const newPrice = comm.currentPrice * (1 + totalReturn);
      const volTick = Math.floor((comm.volume * 0.015 + 80) * (0.7 + rng() * 0.85) * (1 + Math.abs(totalReturn) * 35));

      commTicks[comm.symbol] = applyInstrumentPriceChange(
        comm,
        newPrice,
        volTick,
        nowMs,
        triggeredNews ? triggeredNews.id : null
      );
    });

    // 5c. Update all 36 Maharashtra Properties (slower, bounded property dynamics + city & category factors)
    const props = typeof getAllProperties === 'function' ? getAllProperties() : [];
    if (props.length) {
      const basePropertyReturn = (baseMarketReturn * 0.25) + randomInRange(rng, -0.0005, 0.0007);
      const propCategoryReturns = {
        Residential: randomInRange(rng, -0.0014, 0.0018),
        Commercial: randomInRange(rng, -0.0016, 0.0020),
        Industrial: randomInRange(rng, -0.0012, 0.0020)
      };
      const cityDemands = {};
      const interestFactor = (6.50 - (state.interestRatePct || 6.50)) * 0.0015;

      props.forEach((prop) => {
        if (cityDemands[prop.city] === undefined) {
          cityDemands[prop.city] = randomInRange(rng, -0.0011, 0.0014);
        }
        const catRet = propCategoryReturns[prop.category] || 0;
        const locDemand = cityDemands[prop.city] || 0;
        const propRandom = randomInRange(rng, -(prop.volatility || 0.005) * 0.65, (prop.volatility || 0.005) * 0.65);
        const newsImpact = newsDef ? getStockNewsImpact(newsDef, prop) : 0;
        const adminOverride = (opts.propertyImpacts && typeof opts.propertyImpacts[prop.id] === 'number')
          ? opts.propertyImpacts[prop.id]
          : 0;

        const normalComp = clamp(
          basePropertyReturn + catRet + locDemand + interestFactor + propRandom,
          -0.0075,
          0.0075
        );
        const totalRet = normalComp + newsImpact + adminOverride;
        const newPrice = prop.currentPrice * (1 + totalRet);
        const volTick = Math.floor(85 + rng() * 240);
        applyInstrumentPriceChange(prop, newPrice, volTick, nowMs, triggeredNews ? triggeredNews.id : null);
        refreshPropertyYields(prop);
      });

      // 5d. Update REIT NAV and controlled Premium/Discount prices from updated properties
      recalculateReitsFromProperties(nowMs, rng, triggeredNews ? triggeredNews.id : null, newsDef);

      // Update Real Estate Sim Index alongside equity indices
      const ratioAvg = props.reduce((acc, p) => acc + (p.openingPrice > 0 ? p.currentPrice / p.openingPrice : 1), 0) / props.length;
      if (state.realEstateMarketIndex) {
        const reIdx = state.realEstateMarketIndex;
        const prevRe = reIdx.currentValue;
        reIdx.currentValue = Math.max(1, round2(reIdx.baseValue * ratioAvg));
        reIdx.absChange = round2(reIdx.currentValue - reIdx.baseValue);
        reIdx.pctChange = reIdx.baseValue > 0 ? round2(((reIdx.currentValue - reIdx.baseValue) / reIdx.baseValue) * 100) : 0;
        reIdx.direction = reIdx.currentValue > prevRe ? 'UP' : reIdx.currentValue < prevRe ? 'DOWN' : 'FLAT';
        reIdx.history.push({ time: nowMs, value: reIdx.currentValue });
        if (reIdx.history.length > 240) reIdx.history.shift();
      }
    }

    // 5e. Accelerated Rental Income & REIT Distribution cycle (every 2 ticks cleanly, idempotent)
    if (opts.creditRentalPeriod || (state.tickCount > 0 && state.tickCount % 2 === 0)) {
      const targetPeriodId = opts.rentalPeriodId || `RE-TICK-P${Math.ceil(state.tickCount / 2)}`;
      processRealEstateIncomePeriod(targetPeriodId, { timestamp: nowMs, skipNotify: true });
    }

    // 5f. Fixed Income Yield Curve drift, Accelerated Simulation Clock, Coupons, Maturities, SIPs & FDs
    if (global.FixedIncomeEngine && state.yieldCurve) {
      const rateDrift = randomInRange(rng, -0.025, 0.025);
      state.yieldCurve.gsecShortPct = round2(clamp(state.yieldCurve.gsecShortPct + rateDrift * 0.8, 3.5, 11.5));
      state.yieldCurve.gsecMidPct = round2(clamp(state.yieldCurve.gsecMidPct + rateDrift, 4.0, 12.0));
      state.yieldCurve.gsecLongPct = round2(clamp(state.yieldCurve.gsecLongPct + rateDrift * 1.1, 4.2, 12.5));

      const minsPerMonth = (state.simClock && state.simClock.minutesPerSimulatedMonth) || 30;
      const tickMins = SIMULATION_CONFIG.tickIntervalMs / 60000;
      const deltaMonths = opts.skipClockAdvance ? 0 : (tickMins / minsPerMonth);

      global.FixedIncomeEngine.advanceSimulationClock(deltaMonths, {
        timestamp: nowMs,
        seed: opts.seed,
        noNoise: opts.skipClockAdvance,
        eventId: triggeredNews ? triggeredNews.id : null,
        skipNotify: true
      });
    }

    // 5g. Forex Simulation Tick (Currency Factors + Correlated INR Anchors + Derived Cross Pairs)
    if (global.ForexEngine) {
      global.ForexEngine.runForexTick({
        timestamp: nowMs,
        seed: opts.seed,
        skipScheduledNews: opts.skipScheduledNews
      });
    }

    // 5h. Money Market Simulation Tick (Short-term yield drift & history)
    if (global.MoneyMarketEngine) {
      global.MoneyMarketEngine.runMoneyMarketTick({
        timestamp: nowMs,
        seed: opts.seed,
        noNoise: opts.skipClockAdvance,
        eventId: triggeredNews ? triggeredNews.id : null
      });
    }

    // 5i. Mutual Funds NAV Valuation & Dealing Windows (driven by underlying assets)
    if (global.MutualFundsEngine) {
      global.MutualFundsEngine.runMutualFundsTick({
        timestamp: nowMs,
        seed: opts.seed,
        noNoise: opts.skipClockAdvance
      });
    }

    // 5j. ETFs NAV, Market Price & Premium/Discount Tick
    if (global.EtfEngine) {
      global.EtfEngine.runEtfsTick({
        timestamp: nowMs,
        seed: opts.seed,
        noNoise: opts.skipClockAdvance
      });
    }

    // 5k. Cryptocurrencies Tick (BTC-driven market beta + tier volatility + independent movement + news/admin shocks)
    const coins = typeof getAllCryptoCoins === 'function' ? getAllCryptoCoins() : [];
    if (coins.length && !opts.skipClockAdvance) {
      const cryptoImpacts = opts.cryptoImpacts || {};
      const btcCoin = typeof getCryptoCoin === 'function' ? getCryptoCoin('BTC') : null;
      let btcReturn = 0;
      const calcCryptoVolTick = (coin) => {
        const f = Math.pow(10, coin.qtyDecimals || 4);
        const rawV = (coin.bookTierSize || 1) * (0.35 + rng() * 1.15) * Math.max(0.25, coin.liquidityFactor || 1);
        return Math.round((rawV + Number.EPSILON) * f) / f;
      };

      if (btcCoin && !btcCoin.frozen) {
        const btcSpecific = randomInRange(rng, -btcCoin.volatilityFactor * 0.75, btcCoin.volatilityFactor * 0.75);
        const btcNews = newsDef ? getStockNewsImpact(newsDef, btcCoin) : 0;
        const btcAdmin = typeof cryptoImpacts.BTC === 'number' ? cryptoImpacts.BTC : 0;
        const btcNormal = clamp(baseMarketReturn * 0.45 + btcSpecific, -0.022, 0.022);
        const totalBtcRet = btcNormal + btcNews + btcAdmin;
        btcReturn = applyInstrumentPriceChange(
          btcCoin,
          btcCoin.currentPrice * (1 + totalBtcRet),
          calcCryptoVolTick(btcCoin),
          nowMs,
          triggeredNews ? triggeredNews.id : null
        );
      }

      coins.forEach((coin) => {
        if (coin.symbol === 'BTC' || coin.frozen) return;
        const coinSpecific = randomInRange(rng, -coin.volatilityFactor * 0.85, coin.volatilityFactor * 0.85);
        const btcBetaMove = btcReturn * (coin.btcCorrelation || 0.75) * 0.58;
        const coinNews = newsDef ? getStockNewsImpact(newsDef, coin) : 0;
        const coinAdmin = typeof cryptoImpacts[coin.symbol] === 'number' ? cryptoImpacts[coin.symbol] : 0;
        const normalComp = clamp(btcBetaMove + coinSpecific + baseMarketReturn * 0.2, -0.028, 0.028);
        const totalRet = normalComp + coinNews + coinAdmin;
        applyInstrumentPriceChange(
          coin,
          coin.currentPrice * (1 + totalRet),
          calcCryptoVolTick(coin),
          nowMs,
          triggeredNews ? triggeredNews.id : null
        );
      });
    }

    // 6. Match pending LIMIT orders against updated prices
    if (global.TradingEngine && isTradingAllowed()) {
      global.TradingEngine.processLimitOrders();
    }

    // 7. Record stable portfolio value snapshot for Portfolio Performance chart
    if (global.PortfolioEngine && typeof global.PortfolioEngine.getPortfolioSummary === 'function') {
      if (!Array.isArray(state.portfolioHistory)) {
        state.portfolioHistory = [{ time: state.lastTickAt || nowMs, value: state.portfolio.initialCapital || 1000000 }];
      }
      const snapVal = global.PortfolioEngine.getPortfolioSummary().totalPortfolioValue;
      state.portfolioHistory.push({ time: nowMs, value: snapVal });
      if (state.portfolioHistory.length > 360) state.portfolioHistory.shift();
    }

    notify('MARKET_TICK', {
      tickCount: state.tickCount,
      baseMarketReturn,
      sectorReturns,
      triggeredNews
    });

    return {
      skipped: false,
      tickCount: state.tickCount,
      baseMarketReturn,
      sectorReturns,
      triggeredNews
    };
  }

  /**
   * Run 1 deterministic opening-session tick at boot so all participants see
   * identical live non-zero gainers, losers, and index movements on load.
   */
  function runInitialSessionTick() {
    if (state.tickCount === 0) {
      return runTick({ seed: 20260818, skipScheduledNews: true });
    }
    return null;
  }

  function start() {
    stop();
    state.nextTickAt = Date.now() + SIMULATION_CONFIG.tickIntervalMs;

    simTimer = setInterval(() => {
      runTick();
    }, SIMULATION_CONFIG.tickIntervalMs);

    countdownTimer = setInterval(() => {
      notify('COUNTDOWN_TICK');
    }, 1000);
  }

  function stop() {
    if (simTimer) {
      clearInterval(simTimer);
      simTimer = null;
    }
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
  }

  function getSecondsUntilNextTick() {
    const diff = Math.max(0, Math.ceil((state.nextTickAt - Date.now()) / 1000));
    return diff;
  }

  function getCommodityOverviewMetrics() {
    const comms = getAllCommodities();
    const total = comms.length;
    const rising = comms.filter((c) => c.pctChange > 0).length;
    const falling = comms.filter((c) => c.pctChange < 0).length;
    const unchanged = total - rising - falling;

    const avgPct = (list) => {
      if (!list.length) return 0;
      return round2(list.reduce((sum, c) => sum + c.pctChange, 0) / list.length);
    };

    const precious = comms.filter((c) => c.category === 'Precious Metal');
    const energy = comms.filter((c) => c.category === 'Energy');
    const industrial = comms.filter((c) => c.category === 'Industrial Metal');

    return {
      total,
      rising,
      falling,
      unchanged,
      overallReturn: avgPct(comms),
      preciousMetalsReturn: avgPct(precious),
      energyReturn: avgPct(energy),
      industrialMetalsReturn: avgPct(industrial)
    };
  }

  function getRealEstateOverviewMetrics() {
    const props = typeof getAllProperties === 'function' ? getAllProperties() : [];
    const reits = typeof getAllReits === 'function' ? getAllReits() : [];
    const totalProperties = props.length;
    const totalReits = reits.length;
    const risingProperties = props.filter((p) => p.pctChange > 0).length;
    const fallingProperties = props.filter((p) => p.pctChange < 0).length;
    const avgPct = (list) => {
      if (!list.length) return 0;
      return round2(list.reduce((sum, item) => sum + (item.pctChange || 0), 0) / list.length);
    };
    const residential = props.filter((p) => p.category === 'Residential');
    const commercial = props.filter((p) => p.category === 'Commercial');
    const industrial = props.filter((p) => p.category === 'Industrial');
    const avgOcc = props.length
      ? round2((props.reduce((s, p) => s + (p.occupancyRate || 0), 0) / props.length) * 100)
      : 0;

    return {
      totalProperties,
      totalReits,
      risingProperties,
      fallingProperties,
      overallPropertyReturn: avgPct(props),
      residentialReturn: avgPct(residential),
      commercialReturn: avgPct(commercial),
      industrialReturn: avgPct(industrial),
      reitAvgReturn: avgPct(reits),
      avgOccupancyPct: avgOcc,
      indexValue: state.realEstateMarketIndex ? state.realEstateMarketIndex.currentValue : 1000,
      indexPctChange: state.realEstateMarketIndex ? state.realEstateMarketIndex.pctChange : 0
    };
  }

  global.MarketSimulation = {
    runTick,
    runInitialSessionTick,
    triggerNewsEvent,
    applyStockPriceChange,
    applyInstrumentPriceChange,
    recalculateIndices,
    recalculateReitsFromProperties,
    refreshPropertyYields,
    processRealEstateIncomePeriod,
    getCommodityOverviewMetrics,
    getRealEstateOverviewMetrics,
    isTradingAllowed,
    start,
    stop,
    getSecondsUntilNextTick
  };
})(typeof window !== 'undefined' ? window : globalThis);

