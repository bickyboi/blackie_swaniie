/**
 * Black Swan Terminal - Future Admin & Event Compatibility Layer
 * Provides clean external integration hooks for Admin-driven crisis price overrides,
 * market status transitions (OPEN, FROZEN, EMERGENCY TRADING, CLOSED), and event announcements.
 * Participant UI never exposes controls for these; they are invoked externally.
 */
(function (global) {
  'use strict';

  const VALID_STATUSES = ['OPEN', 'FROZEN', 'EMERGENCY TRADING', 'CLOSED'];

  const { SIMULATION_CONFIG } = global.MarketData;
  const { state, round2, getInstrument, getAllStocks, getProperty, getReit, notify } = global.MarketState;
  const {
    applyInstrumentPriceChange,
    recalculateIndices,
    recalculateReitsFromProperties,
    refreshPropertyYields,
    isTradingAllowed
  } = global.MarketSimulation;

  function setMarketStatus(status, reason) {
    const normalized = String(status || '').toUpperCase().trim();
    if (!VALID_STATUSES.includes(normalized)) {
      throw new Error(`Invalid market status "${status}". Expected one of: ${VALID_STATUSES.join(', ')}`);
    }

    state.marketStatus = normalized;
    state.statusReason = reason || '';
    notify('MARKET_STATUS_CHANGED', { status: normalized, reason: state.statusReason });
    return { status: state.marketStatus, reason: state.statusReason };
  }

  function publishMarketEvent(eventAnnouncement) {
    if (!eventAnnouncement || !eventAnnouncement.headline) return null;
    const ts = eventAnnouncement.timestamp || Date.now();
    const record = {
      id: eventAnnouncement.id || `EVT-${ts}`,
      headline: eventAnnouncement.headline,
      description: eventAnnouncement.description || '',
      timestamp: ts,
      category: eventAnnouncement.category || 'MARKET EVENT',
      severity: eventAnnouncement.severity || 'HIGH',
      affectedSectors: Array.isArray(eventAnnouncement.affectedSectors) ? [...eventAnnouncement.affectedSectors] : [],
      affectedStocks: Array.isArray(eventAnnouncement.affectedStocks) ? [...eventAnnouncement.affectedStocks] : [],
      priceImpact: eventAnnouncement.priceImpact || {},
      displayImpact: eventAnnouncement.displayImpact || '',
      applied: true
    };

    if (!state.appliedNewsIds[record.id]) {
      state.appliedNewsIds[record.id] = true;
      state.news.unshift(record);
    }

    state.activeEventBanner = {
      eventId: record.id,
      headline: record.headline,
      description: record.description,
      severity: record.severity,
      timestamp: ts
    };

    notify('EVENT_ANNOUNCEMENT', record);
    return record;
  }

  function clearEventBanner() {
    state.activeEventBanner = null;
    notify('EVENT_BANNER_CLEARED');
  }

  /**
   * Externally supplied market price update handler.
   * Always applies updates relative to the LATEST market price (never openingPrice),
   * preserves existing holdings, realized P&L, transaction history, and prior price history,
   * and recalculates portfolio valuation & market indices automatically.
   *
   * @param {Array|Object} priceUpdates - Item(s) with:
   *   { ticker, previousPrice?, newPrice?, percentageMovement?, eventId?, timestamp?, volume? }
   * @param {Object} options - Optional { marketStatus?, statusReason?, eventAnnouncement? }
   */
  function updateMarketPrices(priceUpdates, options) {
    const updates = Array.isArray(priceUpdates) ? priceUpdates : [priceUpdates];
    const opts = options || {};
    const stockReturns = {};
    const appliedUpdates = [];
    const defaultTs = Date.now();

    // Initialize zero returns for all stocks so index recalculation covers full 100% basket
    getAllStocks().forEach((s) => {
      stockReturns[s.ticker] = 0;
    });

    updates.forEach((u) => {
      if (!u || (!u.ticker && !u.symbol)) return;
      const ticker = String(u.ticker || u.symbol).toUpperCase();
      const inst = getInstrument(ticker);
      if (!inst) return;

      // Always apply crisis/external movements against the latest market price
      const latestPrice = inst.currentPrice;
      let targetPrice;

      if (typeof u.newPrice === 'number' && Number.isFinite(u.newPrice)) {
        targetPrice = u.newPrice;
      } else if (typeof u.percentageMovement === 'number' && Number.isFinite(u.percentageMovement)) {
        targetPrice = latestPrice * (1 + u.percentageMovement / 100);
      } else {
        return;
      }

      targetPrice = Math.max(SIMULATION_CONFIG.minPrice, round2(targetPrice));
      const ts = u.timestamp ? new Date(u.timestamp).getTime() : defaultTs;
      const ret = applyInstrumentPriceChange(
        inst,
        targetPrice,
        typeof u.volume === 'number' ? u.volume : 0,
        ts,
        u.eventId || 'EXTERNAL_UPDATE'
      );

      if (inst.assetType === 'EQUITY') {
        stockReturns[ticker] = ret;
      } else if (inst.assetType === 'PROPERTY' && typeof refreshPropertyYields === 'function') {
        refreshPropertyYields(inst);
      } else if (inst.assetType === 'BOND' && global.FixedIncomeEngine) {
        global.FixedIncomeEngine.refreshBondMetrics(inst, ts);
      } else if (inst.assetType === 'FOREX' && global.ForexEngine) {
        global.ForexEngine.applyPairSnapshot(inst, targetPrice, 0, ts, u.eventId || 'EXTERNAL_FX');
      }
      appliedUpdates.push({
        ticker,
        assetType: inst.assetType,
        previousPrice: latestPrice,
        newPrice: inst.currentPrice,
        percentageMovement: latestPrice > 0
          ? round2(((inst.currentPrice - latestPrice) / latestPrice) * 100)
          : 0,
        eventId: u.eventId || null,
        timestamp: ts
      });
    });

    const touchedProperty = appliedUpdates.some((u) => u.assetType === 'PROPERTY');
    const touchedReitExplicitly = appliedUpdates.some((u) => u.assetType === 'REIT');
    if (touchedProperty && !touchedReitExplicitly && typeof recalculateReitsFromProperties === 'function') {
      recalculateReitsFromProperties(defaultTs, () => 0.5, 'EXTERNAL_PROP_REIT_SYNC');
    }

    const touchedForex = appliedUpdates.some((u) => u.assetType === 'FOREX');
    if (touchedForex && global.ForexEngine) {
      global.ForexEngine.recalculateCrossRates(defaultTs, 'EXTERNAL_FX_CROSS_SYNC', 0);
    }

    recalculateIndices(stockReturns, defaultTs);

    if (opts.marketStatus) {
      setMarketStatus(opts.marketStatus, opts.statusReason);
    }

    if (opts.eventAnnouncement) {
      publishMarketEvent(opts.eventAnnouncement);
    }

    if (global.TradingEngine && isTradingAllowed()) {
      global.TradingEngine.processLimitOrders();
    }

    notify('EXTERNAL_PRICE_UPDATE', appliedUpdates);
    return appliedUpdates;
  }

  /**
   * Future Admin / Black Swan property override without resetting holdings, purchase cost, or earned rent.
   */
  function updatePropertyParams(propertyId, params) {
    const prop = typeof getProperty === 'function' ? getProperty(propertyId) : getInstrument(propertyId);
    if (!prop || prop.assetType !== 'PROPERTY' || !params) return null;

    if (typeof params.occupancyRate === 'number') {
      prop.occupancyRate = Math.max(0, Math.min(1, Number(params.occupancyRate)));
    }
    if (typeof params.monthlyRentPerSqFt === 'number') {
      prop.monthlyRentPerSqFt = Math.max(0, round2(params.monthlyRentPerSqFt));
    }
    if (typeof params.maintenancePerSqFt === 'number') {
      prop.maintenancePerSqFt = Math.max(0, round2(params.maintenancePerSqFt));
    }
    if (typeof params.liquidity === 'string') {
      prop.liquidity = params.liquidity;
    }
    if (typeof params.frozen === 'boolean') {
      prop.frozen = params.frozen;
    }
    if (typeof params.newPrice === 'number' || typeof params.percentageMovement === 'number') {
      updateMarketPrices([{
        ticker: prop.id,
        newPrice: params.newPrice,
        percentageMovement: params.percentageMovement,
        eventId: params.eventId || 'ADMIN_PROPERTY_UPDATE'
      }]);
    } else {
      if (typeof refreshPropertyYields === 'function') refreshPropertyYields(prop);
      notify('EXTERNAL_PROPERTY_PARAMS_UPDATE', { propertyId: prop.id });
    }
    return prop;
  }

  /**
   * Future Admin / Black Swan REIT override without resetting holdings, cost basis, or distributions.
   */
  function updateReitParams(reitId, params) {
    const reit = typeof getReit === 'function' ? getReit(reitId) : getInstrument(reitId);
    if (!reit || reit.assetType !== 'REIT' || !params) return null;

    if (typeof params.nav === 'number' && params.nav > 0) {
      reit.nav = round2(params.nav);
      reit.premiumDiscountPct = reit.nav > 0 ? round2(((reit.currentPrice - reit.nav) / reit.nav) * 100) : 0;
    }
    if (typeof params.distributionPerUnitPerPeriod === 'number') {
      reit.distributionPerUnitPerPeriod = Math.max(0, round2(params.distributionPerUnitPerPeriod));
    }
    if (typeof params.occupancyRate === 'number') {
      reit.occupancyRate = Math.max(0, Math.min(1, Number(params.occupancyRate)));
    }
    if (typeof params.frozen === 'boolean') {
      reit.frozen = params.frozen;
    }
    if (typeof params.newPrice === 'number' || typeof params.percentageMovement === 'number') {
      updateMarketPrices([{
        ticker: reit.id,
        newPrice: params.newPrice,
        percentageMovement: params.percentageMovement,
        eventId: params.eventId || 'ADMIN_REIT_UPDATE'
      }]);
    } else {
      notify('EXTERNAL_REIT_PARAMS_UPDATE', { reitId: reit.id });
    }
    return reit;
  }

  function setInterestRate(ratePct) {
    const nextRate = Number(ratePct);
    if (!Number.isFinite(nextRate) || nextRate <= 0) return state.interestRatePct;
    state.interestRatePct = round2(nextRate);
    notify('INTEREST_RATE_UPDATED', { interestRatePct: state.interestRatePct });
    return state.interestRatePct;
  }

  function freezeAssetTrading(symbol, frozen) {
    const inst = getInstrument(symbol);
    if (!inst) return null;
    inst.frozen = Boolean(frozen);
    notify('ASSET_FREEZE_CHANGED', { symbol: inst.ticker || inst.id, frozen: inst.frozen });
    return inst;
  }

  // =========================================================================
  // FUTURE ADMIN / BLACK SWAN COMPATIBILITY FOR FIXED INCOME
  // =========================================================================
  function setYieldCurve(updates) {
    if (!state.yieldCurve || !updates) return null;
    ['benchmarkRepoPct', 'gsecShortPct', 'gsecMidPct', 'gsecLongPct', 'globalCreditSpreadShiftBps'].forEach((k) => {
      if (typeof updates[k] === 'number' && Number.isFinite(updates[k])) {
        state.yieldCurve[k] = round2(updates[k]);
      }
    });
    if (updates.spreadByRatingBps && typeof updates.spreadByRatingBps === 'object') {
      Object.keys(updates.spreadByRatingBps).forEach((rKey) => {
        const v = Number(updates.spreadByRatingBps[rKey]);
        if (Number.isFinite(v)) state.yieldCurve.spreadByRatingBps[rKey] = round2(v);
      });
    }
    if (typeof updates.benchmarkRepoPct === 'number') {
      state.interestRatePct = round2(updates.benchmarkRepoPct);
    }
    if (global.FixedIncomeEngine) {
      global.FixedIncomeEngine.repriceAllBonds({ noNoise: true, eventId: updates.eventId || 'ADMIN_YIELD_CURVE' });
    }
    notify('YIELD_CURVE_UPDATED', state.yieldCurve);
    return state.yieldCurve;
  }

  function updateBondParams(bondId, params) {
    const bond = getInstrument(bondId);
    if (!bond || bond.assetType !== 'BOND' || !params) return null;
    if (typeof params.rating === 'string') bond.rating = params.rating;
    if (typeof params.idiosyncraticBps === 'number') bond.idiosyncraticBps = round2(params.idiosyncraticBps);
    if (typeof params.liquidity === 'string') bond.liquidity = params.liquidity;
    if (typeof params.frozen === 'boolean') bond.frozen = params.frozen;
    if (typeof params.defaulted === 'boolean') bond.defaulted = params.defaulted;
    if (typeof params.recoveryValue === 'number') bond.recoveryValue = round2(params.recoveryValue);

    if (params.callNow && bond.isCallable && global.FixedIncomeEngine) {
      global.FixedIncomeEngine.processDueMaturities(Date.now(), bond.id);
    } else if (typeof params.newPrice === 'number' || typeof params.percentageMovement === 'number') {
      updateMarketPrices([{
        ticker: bond.id,
        newPrice: params.newPrice,
        percentageMovement: params.percentageMovement,
        eventId: params.eventId || 'ADMIN_BOND_UPDATE'
      }]);
    } else if (global.FixedIncomeEngine) {
      global.FixedIncomeEngine.repriceAllBonds({ noNoise: true, eventId: params.eventId || 'ADMIN_BOND_PARAMS' });
      notify('EXTERNAL_BOND_PARAMS_UPDATE', { bondId: bond.id });
    }
    return bond;
  }

  function setFdRates(providerId, ratesByTenureMonths) {
    const prov = (state.fdProviders || []).find((p) => p.id === providerId);
    if (!prov || !ratesByTenureMonths) return null;
    Object.keys(ratesByTenureMonths).forEach((t) => {
      const r = Number(ratesByTenureMonths[t]);
      if (Number.isFinite(r) && r >= 0) prov.ratesByTenureMonths[Number(t)] = round2(r);
    });
    notify('FD_RATES_UPDATED', { providerId });
    return prov;
  }

  function setFdWithdrawalRestricted(restricted) {
    state.fdWithdrawalRestricted = Boolean(restricted);
    notify('FD_RESTRICTION_CHANGED', { restricted: state.fdWithdrawalRestricted });
    return state.fdWithdrawalRestricted;
  }

  function setBondSettlementDelay(delayed) {
    state.bondSettlementDelayActive = Boolean(delayed);
    notify('BOND_SETTLEMENT_DELAY_CHANGED', { delayed: state.bondSettlementDelayActive });
    return state.bondSettlementDelayActive;
  }

  function setSimClockSpeed(minutesPerSimulatedMonth) {
    const mins = Number(minutesPerSimulatedMonth);
    if (Number.isFinite(mins) && mins > 0 && state.simClock) {
      state.simClock.minutesPerSimulatedMonth = round2(mins);
      notify('SIM_CLOCK_CONFIG_CHANGED', state.simClock);
    }
    return state.simClock;
  }

  function advanceFixedIncomeClock(simMonths, advanceRound) {
    if (!global.FixedIncomeEngine) return null;
    return global.FixedIncomeEngine.advanceSimulationClock(simMonths, {
      advanceRound: Boolean(advanceRound),
      noNoise: true
    });
  }

  // =========================================================================
  // FUTURE ADMIN / BLACK SWAN COMPATIBILITY FOR FOREX
  // =========================================================================
  function applyForexReturns(currencyReturns, options) {
    if (!global.ForexEngine) return null;
    global.ForexEngine.applyCurrencyReturns(currencyReturns, options);
    return state.forex;
  }

  function setCurrencyFactors(factorsByCurrency) {
    if (!state.currencyFactors || !factorsByCurrency) return null;
    Object.keys(factorsByCurrency).forEach((cur) => {
      const c = cur.toUpperCase();
      if (!state.currencyFactors[c]) return;
      Object.assign(state.currencyFactors[c], factorsByCurrency[cur]);
    });
    notify('CURRENCY_FACTORS_UPDATED', state.currencyFactors);
    return state.currencyFactors;
  }

  function setForexSpreadMultiplier(mult) {
    const m = Number(mult);
    if (!Number.isFinite(m) || m < 0.5) return state.forexSpreadMultiplier;
    state.forexSpreadMultiplier = round2(m);
    if (global.ForexEngine) {
      global.ForexEngine.recalculateCrossRates(false, 'FX_SPREAD_CHANGE', 0);
    }
    notify('FOREX_SPREAD_UPDATED', { multiplier: state.forexSpreadMultiplier });
    return state.forexSpreadMultiplier;
  }

  function setForexSettlementDelay(delayed) {
    state.forexSettlementDelayActive = Boolean(delayed);
    notify('FOREX_SETTLEMENT_DELAY_CHANGED', { delayed: state.forexSettlementDelayActive });
    return state.forexSettlementDelayActive;
  }

  function releaseEconomicEvent(calId, params) {
    if (!global.ForexEngine) return null;
    return global.ForexEngine.releaseCalendarEvent(calId, params);
  }

  // =========================================================================
  // FUTURE ADMIN / BLACK SWAN COMPATIBILITY FOR MONEY MARKET
  // =========================================================================
  function setMoneyMarketYields(yieldUpdatesByIdOrCategory, options) {
    if (!state.moneyMarket || !yieldUpdatesByIdOrCategory) return null;
    const opts = options || {};
    const list = global.MoneyMarketEngine ? global.MoneyMarketEngine.getAllMoneyMarketInstruments() : [];
    list.forEach((inst) => {
      if (typeof yieldUpdatesByIdOrCategory[inst.id] === 'number') {
        inst.baseYieldPct = round2(yieldUpdatesByIdOrCategory[inst.id]);
      } else if (typeof yieldUpdatesByIdOrCategory[inst.category] === 'number') {
        inst.baseYieldPct = round2(yieldUpdatesByIdOrCategory[inst.category]);
      }
      if (yieldUpdatesByIdOrCategory.spreadBpsById && typeof yieldUpdatesByIdOrCategory.spreadBpsById[inst.id] === 'number') {
        inst.adminSpreadBps = round2(yieldUpdatesByIdOrCategory.spreadBpsById[inst.id]);
      }
    });
    if (global.MoneyMarketEngine) {
      global.MoneyMarketEngine.runMoneyMarketTick({ noNoise: true, eventId: opts.eventId || 'ADMIN_MM_YIELDS' });
    }
    notify('MONEY_MARKET_YIELDS_UPDATED', yieldUpdatesByIdOrCategory);
    return state.moneyMarket;
  }

  function updateMoneyMarketParams(instId, params) {
    const inst = global.MarketState && global.MarketState.getMoneyMarketInstrument
      ? global.MarketState.getMoneyMarketInstrument(instId)
      : null;
    if (!inst || !params) return null;
    if (typeof params.baseYieldPct === 'number') inst.baseYieldPct = round2(params.baseYieldPct);
    if (typeof params.annualYieldPct === 'number') inst.baseYieldPct = round2(params.annualYieldPct);
    if (typeof params.adminSpreadBps === 'number') inst.adminSpreadBps = round2(params.adminSpreadBps);
    if (typeof params.availableLiquidity === 'number') inst.availableLiquidity = Math.max(0, round2(params.availableLiquidity));
    if (typeof params.frozen === 'boolean') inst.frozen = params.frozen;
    if (typeof params.defaulted === 'boolean') inst.defaulted = params.defaulted;
    if (typeof params.liquidity === 'string') inst.liquidity = params.liquidity;

    // Optionally apply credit stress, delayed maturity, or recovery rate to active positions in this instrument
    if (params.applyToHoldings) {
      (state.moneyMarketPositions || []).forEach((pos) => {
        if (pos.instrumentId === inst.id && pos.status === 'ACTIVE') {
          if (typeof params.defaulted === 'boolean') pos.defaulted = params.defaulted;
          if (typeof params.recoveryRate === 'number') pos.recoveryRate = Math.max(0, Math.min(1, Number(params.recoveryRate)));
          if (typeof params.delayedSimMonths === 'number') pos.delayedSimMonths = Math.max(0, Number(params.delayedSimMonths));
        }
      });
    }

    if (global.MoneyMarketEngine) {
      global.MoneyMarketEngine.runMoneyMarketTick({ noNoise: true, eventId: params.eventId || 'ADMIN_MM_PARAMS' });
    }
    notify('MONEY_MARKET_PARAMS_UPDATED', { instrumentId: inst.id });
    return inst;
  }

  function setMoneyMarketSettlementDelay(delayed) {
    state.moneyMarketSettlementDelayActive = Boolean(delayed);
    notify('MM_SETTLEMENT_DELAY_CHANGED', { delayed: state.moneyMarketSettlementDelayActive });
    return state.moneyMarketSettlementDelayActive;
  }

  function advanceMoneyMarketClock(simMonths, advanceRound) {
    if (!global.FixedIncomeEngine) return null;
    return global.FixedIncomeEngine.advanceSimulationClock(simMonths, {
      advanceRound: Boolean(advanceRound),
      noNoise: true
    });
  }

  // =========================================================================
  // FUTURE ADMIN / BLACK SWAN COMPATIBILITY FOR MUTUAL FUNDS (CRISIS-AGNOSTIC)
  // =========================================================================
  function updateMutualFundParams(fundId, params) {
    const fund = global.MarketState && global.MarketState.getMutualFund
      ? global.MarketState.getMutualFund(fundId)
      : null;
    if (!fund || !params) return null;
    if (typeof params.expenseRatioPct === 'number') fund.expenseRatioPct = Math.max(0, round2(params.expenseRatioPct));
    if (typeof params.exitLoadPct === 'number') fund.exitLoadPct = Math.max(0, round2(params.exitLoadPct));
    if (typeof params.status === 'string') fund.status = params.status;
    if (typeof params.subscriptionsRestricted === 'boolean') fund.subscriptionsRestricted = params.subscriptionsRestricted;
    if (typeof params.redemptionsRestricted === 'boolean') fund.redemptionsRestricted = params.redemptionsRestricted;
    if (typeof params.valuationDelayed === 'boolean') fund.valuationDelayed = params.valuationDelayed;
    notify('MUTUAL_FUND_PARAMS_UPDATED', { fundId: fund.id });
    return fund;
  }

  function setMutualFundDealingWindow(simMonths) {
    const m = Number(simMonths);
    if (!Number.isFinite(m) || m < 0) return state.mfDealingWindowSimMonths;
    state.mfDealingWindowSimMonths = m;
    notify('MF_DEALING_WINDOW_UPDATED', { simMonths: m });
    return m;
  }

  function setMutualFundSettlementDelay(delayed) {
    state.mfSettlementDelayActive = Boolean(delayed);
    notify('MF_SETTLEMENT_DELAY_CHANGED', { delayed: state.mfSettlementDelayActive });
    return state.mfSettlementDelayActive;
  }

  function recalculateMutualFundsNow(options) {
    if (!global.MutualFundsEngine) return null;
    global.MutualFundsEngine.recalculateAllFundNavs(options || { recordHistory: true });
    notify('MUTUAL_FUNDS_REVALUED');
    return state.mutualFunds;
  }

  function setTickerConfig(cfg) {
    if (!cfg || typeof cfg !== 'object') return state.tickerConfig;
    state.tickerConfig = Object.assign(state.tickerConfig || {}, cfg);
    notify('EXTERNAL_PRICE_UPDATE', { tickerConfig: state.tickerConfig });
    return state.tickerConfig;
  }

  function updateEtfParams(idOrTicker, params) {
    const etf = global.MarketState && global.MarketState.getEtf
      ? global.MarketState.getEtf(idOrTicker)
      : null;
    if (!etf || !params) return null;
    if (typeof params.frozen === 'boolean') etf.frozen = params.frozen;
    if (typeof params.valuationDelayed === 'boolean') etf.valuationDelayed = params.valuationDelayed;
    if (typeof params.liquidity === 'string') etf.liquidity = params.liquidity;
    if (typeof params.expenseRatioPct === 'number') etf.expenseRatioPct = Math.max(0, round2(params.expenseRatioPct));
    notify('ETF_PARAMS_UPDATED', { etfId: etf.id });
    return etf;
  }

  function updateCryptoParams(symbolOrAll, params) {
    if (!params || !global.MarketState) return null;
    const key = String(symbolOrAll || 'ALL').toUpperCase();
    const list = key === 'ALL'
      ? (global.MarketState.getAllCryptoCoins ? global.MarketState.getAllCryptoCoins() : [])
      : [global.MarketState.getCryptoCoin ? global.MarketState.getCryptoCoin(key) : null].filter(Boolean);
    if (!list.length) return null;

    if (key === 'ALL' && typeof params.globalLiquidityFactor === 'number') {
      state.cryptoLiquidityFactor = Math.max(0.15, Number(params.globalLiquidityFactor));
    }

    const priceUpdates = [];
    list.forEach((coin) => {
      if (typeof params.frozen === 'boolean') coin.frozen = params.frozen;
      if (typeof params.liquidityFactor === 'number') coin.liquidityFactor = Math.max(0.15, Number(params.liquidityFactor));
      if (typeof params.baseSpreadBps === 'number') coin.baseSpreadBps = Math.max(1, Number(params.baseSpreadBps));
      if (typeof params.newPrice === 'number' || typeof params.percentageMovement === 'number') {
        priceUpdates.push({
          ticker: coin.symbol,
          newPrice: params.newPrice,
          percentageMovement: params.percentageMovement,
          eventId: params.eventId || 'ADMIN_CRYPTO_SHOCK'
        });
      } else if (global.CryptoEngine) {
        global.CryptoEngine.syncCoinBook(coin.symbol);
      }
    });

    if (priceUpdates.length) {
      updateMarketPrices(priceUpdates, {
        eventAnnouncement: params.eventAnnouncement,
        marketStatus: params.marketStatus,
        statusReason: params.statusReason
      });
    } else {
      notify('CRYPTO_PARAMS_UPDATED', { target: key });
    }
    return list.length === 1 ? list[0] : list;
  }

  global.updateMarketPrices = updateMarketPrices;
  global.BlackSwanMarket = {
    updateCryptoParams,
    updateEtfParams,
    setTickerConfig,
    updateMarketPrices,
    updatePropertyParams,
    updateReitParams,
    setYieldCurve,
    updateBondParams,
    setFdRates,
    setFdWithdrawalRestricted,
    setBondSettlementDelay,
    setSimClockSpeed,
    advanceFixedIncomeClock,
    applyForexReturns,
    setCurrencyFactors,
    setForexSpreadMultiplier,
    setForexSettlementDelay,
    releaseEconomicEvent,
    setMoneyMarketYields,
    updateMoneyMarketParams,
    setMoneyMarketSettlementDelay,
    advanceMoneyMarketClock,
    updateMutualFundParams,
    setMutualFundDealingWindow,
    setMutualFundSettlementDelay,
    recalculateMutualFundsNow,
    setInterestRate,
    freezeAssetTrading,
    setMarketStatus,
    publishMarketEvent,
    clearEventBanner
  };
})(typeof window !== 'undefined' ? window : globalThis);

