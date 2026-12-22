/**
 * Black Swan Terminal - Mutual Funds NAV Valuation & Dealing Window Engine
 * Crisis-agnostic valuation engine deriving fund NAVs strictly from underlying
 * platform instruments, FX-converted international benchmarks, and pro-rated expense ratios.
 */
(function (global) {
  'use strict';

  const { SIMULATION_CONFIG } = global.MarketData;
  const MutualFundsData = global.MutualFundsData;
  const { round2, round4, fmtTime: formatTs } = global.MarketUtils;
  const { state, createSeededRng, getInstrument, notify } = global.MarketState;

  function getFeeRate() {
    return (SIMULATION_CONFIG && typeof SIMULATION_CONFIG.transactionFeeRate === 'number')
      ? SIMULATION_CONFIG.transactionFeeRate
      : 0.001;
  }

  function getMutualFund(id) {
    const key = String(id || '').toUpperCase();
    return (state.mutualFunds && state.mutualFunds[key]) || null;
  }

  function getAllMutualFunds() {
    return (state.mutualFundOrder || []).map((id) => state.mutualFunds[id]).filter(Boolean);
  }

  function getUsdInrRate() {
    if (global.ForexEngine && typeof global.ForexEngine.getCurrencyInrRate === 'function') {
      const r = global.ForexEngine.getCurrencyInrRate('USD');
      if (r > 0) return r;
    }
    const p = global.MarketState.getForexPair ? global.MarketState.getForexPair('USD/INR') : null;
    return p ? p.currentPrice : 90.00;
  }

  /**
   * Resolve the current INR valuation of any underlying allocation ticker.
   * Returns { valueInr, frozen } using last valid price if market/instrument is suspended.
   */
  function getUnderlyingInrValue(ticker) {
    if (ticker === 'CASH_INR') {
      return { valueInr: 100, frozen: false };
    }
    if (ticker === 'INDEX_NIFTY50') {
      const idx = state.indices && state.indices.NIFTY50;
      return { valueInr: idx ? idx.currentValue : 22000, frozen: state.marketStatus === 'FROZEN' || state.marketStatus === 'CLOSED' };
    }
    if (ticker === 'INT_GLOBAL_EQ_SIM' || ticker === 'INT_EM_EQ_SIM') {
      const bm = state.intlBenchmarks && state.intlBenchmarks[ticker];
      const usdVal = bm ? bm.currentValue : 100;
      return { valueInr: round4(usdVal * getUsdInrRate()), frozen: Boolean(bm && bm.frozen) };
    }
    const inst = getInstrument(ticker);
    if (!inst) {
      return { valueInr: 100, frozen: false };
    }
    if (inst.assetType === 'MONEY_MARKET' && inst.pricingConvention === 'SIMPLE_INTEREST') {
      const curMonth = (state.simClock && state.simClock.currentSimMonth) || 0;
      const daysElapsed = (curMonth * 365) / 12;
      const accruedFactor = 1 + ((inst.annualYieldPct || 0) / 100) * (daysElapsed / 365);
      return { valueInr: round4(100 * accruedFactor), frozen: Boolean(inst.frozen) };
    }
    return { valueInr: inst.currentPrice, frozen: Boolean(inst.frozen) };
  }

  /**
   * Drift international USD benchmarks gently on simulation ticks.
   */
  function stepInternationalBenchmarks(options) {
    const opts = options || {};
    const rng = opts.seed !== undefined ? createSeededRng(opts.seed) : Math.random;
    if (!state.intlBenchmarks) return;
    Object.keys(state.intlBenchmarks).forEach((key) => {
      const bm = state.intlBenchmarks[key];
      if (bm.frozen || opts.noNoise) return;
      const ret = bm.baseReturnPerTick + (rng() - 0.5) * 2 * bm.volatility;
      bm.previousValue = bm.currentValue;
      bm.currentValue = Math.max(10, round4(bm.currentValue * (1 + ret)));
    });
  }

  /**
   * Recalculate NAV for all active mutual funds based on underlying asset returns
   * since the last valuation snapshot, minus pro-rated expense ratio.
   */
  function recalculateAllFundNavs(options) {
    const opts = options || {};
    const nowMs = opts.timestamp || Date.now();
    const curMonth = (state.simClock && state.simClock.currentSimMonth) || 0;
    const prevClockMonth = typeof state.mfLastValuedSimMonth === 'number' ? state.mfLastValuedSimMonth : curMonth;
    const deltaSimMonths = Math.max(0, curMonth - prevClockMonth);
    const deltaDays = (deltaSimMonths * 365) / 12;

    if (!state.mfUnderlyingSnapshots) state.mfUnderlyingSnapshots = {};

    const nextSnapshots = {};
    const marketSuspended = state.marketStatus === 'FROZEN' || state.marketStatus === 'CLOSED';

    getAllMutualFunds().forEach((fund) => {
      if (fund.status === 'SUSPENDED' || fund.valuationDelayed) return;

      let weightedReturn = 0;
      (fund.allocations || []).forEach((alloc) => {
        const w = (alloc.weightPct || 0) / 100;
        const cur = getUnderlyingInrValue(alloc.ticker);
        const prevVal = state.mfUnderlyingSnapshots[alloc.ticker];
        nextSnapshots[alloc.ticker] = cur.valueInr;

        if (marketSuspended || cur.frozen || !prevVal || prevVal <= 0) {
          return;
        }
        const assetRet = (cur.valueInr - prevVal) / prevVal;
        weightedReturn += w * assetRet;
      });

      const expenseImpact = deltaDays > 0
        ? ((fund.expenseRatioPct || 0) / 100) * (deltaDays / 365)
        : 0;
      const netFundReturn = weightedReturn - expenseImpact;
      const prevNav = fund.currentNav;
      const newNav = Math.max(1, round4(prevNav * (1 + netFundReturn)));

      fund.previousNav = prevNav;
      fund.currentNav = newNav;
      fund.currentPrice = newNav;
      fund.absChange = round4(newNav - fund.initialNav);
      fund.pctChange = fund.initialNav > 0
        ? round2(((newNav - fund.initialNav) / fund.initialNav) * 100)
        : 0;
      fund.lastTickChange = round4(newNav - prevNav);
      fund.lastTickPct = prevNav > 0 ? round2(((newNav - prevNav) / prevNav) * 100) : 0;
      fund.dayHigh = Math.max(fund.dayHigh || newNav, newNav);
      fund.dayLow = Math.min(fund.dayLow || newNav, newNav);

      if (opts.recordHistory !== false) {
        fund.navHistory.push({
          time: nowMs,
          nav: newNav,
          close: newNav,
          open: prevNav,
          high: Math.max(prevNav, newNav),
          low: Math.min(prevNav, newNav),
          volume: fund.volume || 10000
        });
        if (fund.navHistory.length > 240) fund.navHistory.shift();
      }
    });

    Object.assign(state.mfUnderlyingSnapshots, nextSnapshots);
    state.mfLastValuedSimMonth = curMonth;
  }

  function runMutualFundsTick(options) {
    const opts = options || {};
    stepInternationalBenchmarks(opts);
    recalculateAllFundNavs(opts);
    processDealingWindows({ timestamp: opts.timestamp });
  }

  // =========================================================================
  // SUBSCRIPTION, REDEMPTION & 15-MINUTE DEALING WINDOWS
  // =========================================================================
  function getLockedMfUnits(fundId, excludeOrderId) {
    return round4((state.mutualFundOrders || [])
      .filter((o) => o.status === 'PENDING' && o.side === 'REDEEM' && o.fundId === fundId && o.id !== excludeOrderId)
      .reduce((sum, o) => sum + (o.units || 0), 0));
  }

  function getReservedMfCash(excludeOrderId) {
    return round2((state.mutualFundOrders || [])
      .filter((o) => o.status === 'PENDING' && o.side === 'SUBSCRIBE' && o.id !== excludeOrderId)
      .reduce((sum, o) => sum + (o.totalCashDebit || 0), 0));
  }

  function previewMutualFundOrder(request) {
    const req = request || {};
    const fund = getMutualFund(req.fundId);
    const side = String(req.side || 'SUBSCRIBE').toUpperCase();
    const base = {
      valid: false,
      error: '',
      fundId: fund ? fund.id : String(req.fundId || ''),
      fund,
      side,
      applicableNav: fund ? fund.currentNav : 0,
      amount: 0,
      units: 0,
      fee: 0,
      exitLoad: 0,
      totalCashDebit: 0,
      netProceeds: 0
    };

    if (!fund) {
      base.error = `Unknown Mutual Fund: ${req.fundId}`;
      return base;
    }
    if (state.marketStatus === 'FROZEN' || state.marketStatus === 'CLOSED') {
      base.error = `Market is ${state.marketStatus}. Mutual Fund dealing is halted.`;
      return base;
    }
    if (fund.status !== 'ACTIVE') {
      base.error = `${fund.id} (${fund.name}) is currently ${fund.status}.`;
      return base;
    }
    if (state.mfSettlementDelayActive) {
      base.error = 'Mutual Fund settlement is temporarily suspended due to operational disruption.';
      return base;
    }

    const freeCash = global.PortfolioEngine
      ? global.PortfolioEngine.getPortfolioSummary().freeCash
      : round2(state.portfolio.cash);

    if (side === 'SUBSCRIBE') {
      if (fund.subscriptionsRestricted) {
        base.error = `Subscriptions into ${fund.id} are temporarily restricted.`;
        return base;
      }
      const amt = round2(Number(req.amount));
      if (!Number.isFinite(amt) || amt < fund.minInvestment) {
        base.error = `Minimum subscription for ${fund.id} is ₹${fund.minInvestment.toLocaleString('en-IN')}.`;
        return base;
      }
      const fee = round2(amt * getFeeRate());
      const totalCashDebit = round2(amt + fee);
      const units = round4(amt / fund.currentNav);
      base.amount = amt;
      base.units = units;
      base.fee = fee;
      base.totalCashDebit = totalCashDebit;
      base.estimatedCashAfter = round2(freeCash - totalCashDebit);

      if (totalCashDebit > freeCash) {
        base.error = `Insufficient available cash. Required ₹${totalCashDebit.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (incl. 0.1% fee), available ₹${freeCash.toLocaleString('en-IN', { minimumFractionDigits: 2 })}.`;
        return base;
      }
      base.valid = true;
      return base;
    }

    // REDEEM
    if (fund.redemptionsRestricted) {
      base.error = `Redemptions from ${fund.id} are temporarily restricted.`;
      return base;
    }
    const unitsReq = round4(Number(req.units));
    const holding = (state.portfolio.mfHoldings && state.portfolio.mfHoldings[fund.id]) || null;
    const ownedUnits = holding ? round4(holding.units) : 0;
    const availUnits = Math.max(0, round4(ownedUnits - getLockedMfUnits(fund.id)));

    if (!Number.isFinite(unitsReq) || unitsReq <= 0) {
      base.error = 'Enter a valid positive number of units to redeem.';
      return base;
    }
    if (unitsReq > availUnits) {
      base.error = ownedUnits <= 0
        ? `You do not hold any units in ${fund.id}.`
        : `Insufficient units. Requested ${unitsReq.toFixed(4)}, available ${availUnits.toFixed(4)}.`;
      return base;
    }

    const grossValue = round2(unitsReq * fund.currentNav);
    const fee = round2(grossValue * getFeeRate());
    const exitLoad = round2(grossValue * ((fund.exitLoadPct || 0) / 100));
    const netProceeds = round2(grossValue - fee - exitLoad);

    base.units = unitsReq;
    base.amount = grossValue;
    base.fee = fee;
    base.exitLoad = exitLoad;
    base.netProceeds = netProceeds;
    base.estimatedCashAfter = round2(freeCash + netProceeds);
    base.valid = true;
    return base;
  }

  function submitMutualFundOrder(request) {
    const prev = previewMutualFundOrder(request);
    if (!prev.valid) {
      return { success: false, error: prev.error, preview: prev };
    }

    const ts = Date.now();
    const curMonth = (state.simClock && state.simClock.currentSimMonth) || 0;
    const windowMonths = typeof state.mfDealingWindowSimMonths === 'number'
      ? state.mfDealingWindowSimMonths
      : 0.5; // Default 15 real min = 0.5 sim months

    state.mfOrderCounter = (state.mfOrderCounter || 0) + 1;
    const orderId = `MFO-${String(state.mfOrderCounter).padStart(4, '0')}`;

    const order = {
      id: orderId,
      teamId: state.teamId || 'TEAM-01',
      fundId: prev.fundId,
      fundName: prev.fund.name,
      side: prev.side,
      amount: prev.amount,
      units: prev.units,
      fee: prev.fee,
      exitLoad: prev.exitLoad,
      totalCashDebit: prev.totalCashDebit,
      submittedNav: prev.applicableNav,
      executedNav: null,
      submittedSimMonth: curMonth,
      applicableWindowSimMonth: request.immediate ? curMonth : round4(curMonth + windowMonths),
      status: 'PENDING', // PENDING | PROCESSED | REJECTED | CANCELLED
      createdAt: ts,
      processedAt: null
    };

    state.mutualFundOrders.unshift(order);

    if (request.immediate) {
      processDealingWindows({ timestamp: ts, forceOrderId: order.id });
    } else {
      notify('MF_ORDER_QUEUED', order);
    }

    return { success: true, order };
  }

  function cancelMutualFundOrder(orderId) {
    const ord = (state.mutualFundOrders || []).find((o) => o.id === orderId);
    if (!ord || ord.status !== 'PENDING') return null;
    ord.status = 'CANCELLED';
    notify('MF_ORDER_CANCELLED', ord);
    return ord;
  }

  function processDealingWindows(options) {
    const opts = options || {};
    const ts = opts.timestamp || Date.now();
    const curMonth = (state.simClock && state.simClock.currentSimMonth) || 0;
    let processedCount = 0;

    (state.mutualFundOrders || []).slice().reverse().forEach((ord) => {
      if (ord.status !== 'PENDING') return;
      if (opts.forceOrderId && ord.id !== opts.forceOrderId) return;
      if (!opts.forceAll && curMonth < ord.applicableWindowSimMonth) return;

      const fund = getMutualFund(ord.fundId);
      if (!fund || fund.status !== 'ACTIVE' || state.mfSettlementDelayActive) {
        return;
      }

      const nav = fund.currentNav;
      if (ord.side === 'SUBSCRIBE') {
        const availCash = round2(state.portfolio.cash);
        if (ord.totalCashDebit > availCash) {
          ord.status = 'REJECTED';
          ord.rejectReason = 'Insufficient cash at dealing window.';
          return;
        }
        const units = round4(ord.amount / nav);
        state.portfolio.cash = round2(state.portfolio.cash - ord.totalCashDebit);

        if (!state.portfolio.mfHoldings) state.portfolio.mfHoldings = {};
        const h = state.portfolio.mfHoldings[fund.id];
        if (!h) {
          state.portfolio.mfHoldings[fund.id] = {
            fundId: fund.id,
            fundName: fund.name,
            category: fund.category,
            units,
            costBasis: ord.totalCashDebit,
            avgPurchaseNav: round4(ord.totalCashDebit / units)
          };
        } else {
          h.units = round4(h.units + units);
          h.costBasis = round2(h.costBasis + ord.totalCashDebit);
          h.avgPurchaseNav = round4(h.costBasis / h.units);
        }

        ord.units = units;
        ord.executedNav = nav;
        ord.status = 'PROCESSED';
        ord.processedAt = ts;
        processedCount += 1;

        state.transactions.unshift({
          id: `TXN-${ord.id}`,
          teamId: state.teamId || 'TEAM-01',
          timestamp: ts,
          time: formatTs(ts),
          type: 'MF_BUY',
          ticker: fund.id,
          name: `${fund.name} (${units.toFixed(4)} units)`,
          assetType: 'MUTUAL_FUND',
          unit: 'Units',
          side: 'BUY',
          orderType: 'NAV_WINDOW',
          quantity: units,
          price: nav,
          orderValue: ord.amount,
          fee: ord.fee,
          exitFee: 0,
          totalFee: ord.fee,
          totalAmount: ord.totalCashDebit,
          realizedPnL: 0,
          orderId: ord.id,
          cashAfter: state.portfolio.cash,
          status: 'PROCESSED'
        });
      } else {
        // REDEEM
        const h = state.portfolio.mfHoldings && state.portfolio.mfHoldings[fund.id];
        if (!h || h.units < ord.units) {
          ord.status = 'REJECTED';
          ord.rejectReason = 'Insufficient fund units at dealing window.';
          return;
        }
        const grossValue = round2(ord.units * nav);
        const fee = round2(grossValue * getFeeRate());
        const exitLoad = round2(grossValue * ((fund.exitLoadPct || 0) / 100));
        const netProceeds = round2(grossValue - fee - exitLoad);
        const soldCost = round2((h.costBasis / h.units) * ord.units);
        const realizedDelta = round2(netProceeds - soldCost);

        state.portfolio.cash = round2(state.portfolio.cash + netProceeds);
        state.portfolio.realizedPnL = round2((state.portfolio.realizedPnL || 0) + realizedDelta);
        state.portfolio.mfRealizedPnL = round2((state.portfolio.mfRealizedPnL || 0) + realizedDelta);
        state.portfolio.realizedByTicker[fund.id] = round2((state.portfolio.realizedByTicker[fund.id] || 0) + realizedDelta);

        h.units = round4(h.units - ord.units);
        if (h.units <= 0.0001) {
          delete state.portfolio.mfHoldings[fund.id];
        } else {
          h.costBasis = Math.max(0, round2(h.costBasis - soldCost));
          h.avgPurchaseNav = round4(h.costBasis / h.units);
        }

        ord.amount = grossValue;
        ord.fee = fee;
        ord.exitLoad = exitLoad;
        ord.executedNav = nav;
        ord.status = 'PROCESSED';
        ord.processedAt = ts;
        processedCount += 1;

        state.transactions.unshift({
          id: `TXN-${ord.id}`,
          teamId: state.teamId || 'TEAM-01',
          timestamp: ts,
          time: formatTs(ts),
          type: 'MF_REDEEM',
          ticker: fund.id,
          name: `${fund.name} (${ord.units.toFixed(4)} units)`,
          assetType: 'MUTUAL_FUND',
          unit: 'Units',
          side: 'SELL',
          orderType: 'NAV_WINDOW',
          quantity: ord.units,
          price: nav,
          orderValue: grossValue,
          fee,
          exitFee: exitLoad,
          totalFee: round2(fee + exitLoad),
          totalAmount: netProceeds,
          realizedPnL: realizedDelta,
          orderId: ord.id,
          cashAfter: state.portfolio.cash,
          status: 'PROCESSED'
        });
      }
    });

    if (processedCount > 0) {
      notify('MF_DEALING_PROCESSED', { processedCount });
    }
    return processedCount;
  }

  function getMutualFundsPortfolioSummary() {
    const rawHoldings = Object.values((state.portfolio && state.portfolio.mfHoldings) || {});
    let totalInvested = 0;
    let currentValue = 0;
    const holdings = rawHoldings.map((h) => {
      const fund = getMutualFund(h.fundId);
      const curNav = fund ? fund.currentNav : h.avgPurchaseNav;
      const mv = round2(h.units * curNav);
      const cb = round2(h.costBasis);
      const unrl = round2(mv - cb);
      totalInvested = round2(totalInvested + cb);
      currentValue = round2(currentValue + mv);
      return {
        ...h,
        currentNav: curNav,
        marketValue: mv,
        costBasis: cb,
        unrealizedPnL: unrl,
        unrealizedPnLPct: cb > 0 ? round2((unrl / cb) * 100) : 0,
        realizedPnL: round2((state.portfolio.realizedByTicker && state.portfolio.realizedByTicker[h.fundId]) || 0)
      };
    });

    const allFunds = getAllMutualFunds();
    const avgReturnPct = allFunds.length > 0
      ? round2(allFunds.reduce((s, f) => s + (f.pctChange || 0), 0) / allFunds.length)
      : 0;
    const bestFund = [...allFunds].sort((a, b) => b.pctChange - a.pctChange)[0] || null;

    return {
      totalFunds: allFunds.length,
      holdings,
      totalInvested,
      currentValue,
      unrealizedPnL: round2(currentValue - totalInvested),
      realizedPnL: round2((state.portfolio && state.portfolio.mfRealizedPnL) || 0),
      avgReturnPct,
      bestFund
    };
  }

  global.MutualFundsEngine = {
    getMutualFund,
    getAllMutualFunds,
    getUnderlyingInrValue,
    recalculateAllFundNavs,
    runMutualFundsTick,
    getLockedMfUnits,
    getReservedMfCash,
    previewMutualFundOrder,
    submitMutualFundOrder,
    cancelMutualFundOrder,
    processDealingWindows,
    getMutualFundsPortfolioSummary
  };
})(typeof window !== 'undefined' ? window : globalThis);
