/**
 * Black Swan Terminal - Money Market Pricing, Accrual & Maturity Engine
 * Handles 365-day discounted (T-Bills, CP) & simple-interest (CD, Call/Notice, Repo) math,
 * 0.1% fee deduction, idempotent maturity settlement, accelerated global clock accrual,
 * and Admin/Black Swan scenario hooks.
 */
(function (global) {
  'use strict';

  const { SIMULATION_CONFIG } = global.MarketData;
  const MoneyMarketData = global.MoneyMarketData;
  const DAYS_PER_YEAR = MoneyMarketData.DAYS_PER_YEAR || 365;
  const { round2, round4, fmtTime: formatTs } = global.MarketUtils;
  const { state, createSeededRng, getInstrument, notify } = global.MarketState;

  function daysToSimMonths(days) {
    return round4((Number(days || 0) * 12) / DAYS_PER_YEAR);
  }

  function simMonthsToDays(months) {
    return (Number(months || 0) * DAYS_PER_YEAR) / 12;
  }

  function formatSimDateLabel(simMonthVal) {
    const baseMs = Date.UTC(2026, 11, 5); // Event anchor date: 05 Dec 2026
    const daysOffset = Math.round(simMonthsToDays(simMonthVal));
    const dt = new Date(baseMs + daysOffset * 86400000);
    return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
  }

  function getMoneyMarketInstrument(id) {
    const key = String(id || '').toUpperCase();
    return (state.moneyMarket && state.moneyMarket[key]) || null;
  }

  function getAllMoneyMarketInstruments() {
    return (state.moneyMarketOrder || []).map((id) => state.moneyMarket[id]).filter(Boolean);
  }

  function getFeeRate() {
    return (SIMULATION_CONFIG && typeof SIMULATION_CONFIG.transactionFeeRate === 'number')
      ? SIMULATION_CONFIG.transactionFeeRate
      : 0.001;
  }

  /**
   * Compute per-₹100 unit price and return metrics under 365-day annualisation.
   * For DISCOUNTED (T-Bills, CP): PurchasePrice = FaceValue / (1 + Rate * Days / 365)
   * For SIMPLE_INTEREST (CD, Call/Notice, Repo): Interest = Principal * Rate * Days / 365
   */
  function calculateUnitMetrics(inst) {
    const rate = Math.max(0, Number(inst.annualYieldPct || 0)) / 100;
    const days = Math.max(1, Number(inst.maturityDays || 1));
    const accrualFactor = 1 + (rate * days) / DAYS_PER_YEAR;
    if (inst.pricingConvention === 'DISCOUNTED') {
      const unitPurchasePrice = round4(100 / accrualFactor);
      const unitDiscount = round4(100 - unitPurchasePrice);
      return {
        unitFaceValue: 100,
        unitPurchasePrice,
        unitReturn: unitDiscount,
        unitMaturityValue: 100
      };
    }
    const unitInterest = round4(100 * rate * (days / DAYS_PER_YEAR));
    return {
      unitFaceValue: 100,
      unitPurchasePrice: 100,
      unitReturn: unitInterest,
      unitMaturityValue: round4(100 + unitInterest)
    };
  }

  /**
   * Compute purchase, expected return, fee, and maturity proceeds for a given INR amount.
   * @param {Object} inst Money Market instrument
   * @param {number} rawAmount INR investment amount (purchase cost / principal)
   * @param {Object} options Optional { inputMode: 'INVEST_COST' | 'FACE_VALUE' }
   */
  function calculateInvestmentQuote(inst, rawAmount, options) {
    const opts = options || {};
    const mode = opts.inputMode === 'FACE_VALUE' ? 'FACE_VALUE' : 'INVEST_COST';
    const rate = Math.max(0, Number(inst.annualYieldPct || 0)) / 100;
    const days = Math.max(1, Number(inst.maturityDays || 1));
    const factor = 1 + (rate * days) / DAYS_PER_YEAR;
    const amt = Number(rawAmount);

    if (!Number.isFinite(amt) || amt <= 0) {
      return {
        validAmount: false,
        purchaseCost: 0,
        faceValue: 0,
        expectedReturn: 0,
        maturityProceeds: 0,
        fee: 0,
        totalCashDebit: 0
      };
    }

    let purchaseCost = 0;
    let faceValue = 0;
    let expectedReturn = 0;
    let maturityProceeds = 0;

    if (inst.pricingConvention === 'DISCOUNTED') {
      if (mode === 'FACE_VALUE') {
        faceValue = round2(amt);
        purchaseCost = round2(faceValue / factor);
      } else {
        purchaseCost = round2(amt);
        faceValue = round2(purchaseCost * factor);
      }
      expectedReturn = round2(faceValue - purchaseCost);
      maturityProceeds = faceValue;
    } else {
      purchaseCost = round2(amt);
      faceValue = purchaseCost;
      expectedReturn = round2(purchaseCost * rate * (days / DAYS_PER_YEAR));
      maturityProceeds = round2(purchaseCost + expectedReturn);
    }

    const fee = round2(purchaseCost * getFeeRate());
    const totalCashDebit = round2(purchaseCost + fee);

    return {
      validAmount: true,
      pricingConvention: inst.pricingConvention,
      annualYieldPct: inst.annualYieldPct,
      maturityDays: days,
      purchaseCost,
      faceValue,
      expectedReturn,
      maturityProceeds,
      fee,
      totalCashDebit
    };
  }

  function previewMoneyMarketPurchase(request) {
    const req = request || {};
    const inst = getMoneyMarketInstrument(req.instrumentId);
    const base = {
      valid: false,
      error: '',
      instrumentId: inst ? inst.id : String(req.instrumentId || ''),
      instrument: inst,
      quote: null,
      freeCash: 0,
      estimatedCashAfter: 0
    };

    if (!inst) {
      base.error = `Unknown Money Market instrument: ${req.instrumentId}`;
      return base;
    }

    if (state.marketStatus === 'FROZEN' || state.marketStatus === 'CLOSED') {
      base.error = `Market is currently ${state.marketStatus}. New Money Market investments are halted.`;
      return base;
    }

    if (state.moneyMarketSettlementDelayActive) {
      base.error = 'Money Market payment settlement is temporarily suspended due to operational disruption.';
      return base;
    }

    if (inst.frozen) {
      base.error = `${inst.id} (${inst.name}) trading is temporarily frozen by Market Operations.`;
      return base;
    }

    if (inst.defaulted) {
      base.error = `${inst.id} (${inst.name}) is under credit default / restructuring.`;
      return base;
    }

    const quote = calculateInvestmentQuote(inst, req.amount, { inputMode: req.inputMode });
    base.quote = quote;

    const freeCash = global.PortfolioEngine
      ? global.PortfolioEngine.getPortfolioSummary().freeCash
      : round2(state.portfolio.cash);
    base.freeCash = freeCash;

    if (!quote.validAmount || quote.purchaseCost <= 0) {
      base.error = 'Enter a valid positive investment amount.';
      return base;
    }

    if (quote.purchaseCost < inst.minInvestment) {
      base.error = `Minimum investment for ${inst.id} is ₹${inst.minInvestment.toLocaleString('en-IN')}.`;
      return base;
    }

    if (quote.purchaseCost > inst.availableLiquidity) {
      base.error = `Amount exceeds remaining desk liquidity (₹${inst.availableLiquidity.toLocaleString('en-IN')}).`;
      return base;
    }

    if (quote.totalCashDebit > freeCash) {
      base.error = `Insufficient available cash. Required ₹${quote.totalCashDebit.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (incl. 0.1% fee), available ₹${freeCash.toLocaleString('en-IN', { minimumFractionDigits: 2 })}.`;
      return base;
    }

    const curMonth = (state.simClock && state.simClock.currentSimMonth) || 0;
    const matMonth = round4(curMonth + daysToSimMonths(inst.maturityDays));
    base.estimatedCashAfter = round2(freeCash - quote.totalCashDebit);
    base.startSimMonth = curMonth;
    base.maturitySimMonth = matMonth;
    base.startDateLabel = formatSimDateLabel(curMonth);
    base.maturityDateLabel = formatSimDateLabel(matMonth);
    base.valid = true;
    return base;
  }

  function purchaseMoneyMarketInstrument(request) {
    const prev = previewMoneyMarketPurchase(request);
    if (!prev.valid) {
      return { success: false, error: prev.error, preview: prev };
    }

    const inst = prev.instrument;
    const q = prev.quote;
    const ts = Date.now();

    state.mmCounter = (state.mmCounter || 0) + 1;
    const posId = `MM-${String(state.mmCounter).padStart(4, '0')}`;

    // Deduct purchase cost + 0.1% transaction fee once from shared team cash
    state.portfolio.cash = round2(state.portfolio.cash - q.totalCashDebit);
    inst.availableLiquidity = Math.max(0, round2(inst.availableLiquidity - q.purchaseCost));
    inst.volume = Math.round((inst.volume || 0) + q.purchaseCost);

    const pos = {
      id: posId,
      teamId: state.teamId || 'TEAM-01',
      instrumentId: inst.id,
      instrumentName: inst.name,
      category: inst.category,
      issuer: inst.issuer,
      issuerProfile: inst.issuerProfile,
      pricingConvention: inst.pricingConvention,
      creditRating: inst.creditRating,
      riskLevel: inst.riskLevel,
      collateral: inst.collateral,
      withdrawalTerms: inst.withdrawalTerms,
      tenureDays: inst.maturityDays,
      tenureSimMonths: daysToSimMonths(inst.maturityDays),
      annualYieldPct: inst.annualYieldPct,
      principal: q.pricingConvention === 'DISCOUNTED' ? q.faceValue : q.purchaseCost,
      faceValue: q.faceValue,
      purchasePrice: q.purchaseCost,
      fee: q.fee,
      costBasisTotal: q.totalCashDebit,
      expectedReturn: q.expectedReturn,
      expectedMaturityProceeds: q.maturityProceeds,
      startSimMonth: prev.startSimMonth,
      maturitySimMonth: prev.maturitySimMonth,
      delayedSimMonths: 0,
      startDateLabel: prev.startDateLabel,
      maturityDateLabel: prev.maturityDateLabel,
      purchaseTimestamp: ts,
      status: 'ACTIVE', // ACTIVE | MATURED | DEFAULT_SETTLED
      defaulted: false,
      recoveryRate: 1,
      settledAmount: 0,
      settledReturn: 0,
      settledTimestamp: null
    };

    state.moneyMarketPositions.unshift(pos);

    state.transactions.unshift({
      id: `TXN-${posId}-BUY`,
      teamId: state.teamId || 'TEAM-01',
      timestamp: ts,
      time: formatTs(ts),
      type: 'MM_BUY',
      ticker: inst.id,
      name: `${inst.name} (${inst.maturityDays}D @ ${inst.annualYieldPct.toFixed(2)}%)`,
      assetType: 'MONEY_MARKET',
      unit: 'Placement',
      side: 'BUY',
      orderType: q.pricingConvention === 'DISCOUNTED' ? 'DISCOUNT' : 'PLACEMENT',
      quantity: 1,
      price: q.purchaseCost,
      orderValue: q.purchaseCost,
      fee: q.fee,
      exitFee: 0,
      totalFee: q.fee,
      totalAmount: q.totalCashDebit,
      netCashChange: -q.totalCashDebit,
      realizedPnL: 0,
      orderId: posId,
      cashAfter: state.portfolio.cash,
      status: 'FILLED'
    });

    notify('MONEY_MARKET_PURCHASED', pos);
    return { success: true, position: pos, preview: prev };
  }

  /**
   * Compute live accrued return & current market valuation for a Money Market placement.
   * Matured positions report 0 accrued interest & 0 active market value so proceeds settled
   * into cash are never double-counted.
   */
  function getPositionValuation(pos) {
    if (!pos) return null;
    if (pos.status !== 'ACTIVE') {
      return {
        ...pos,
        elapsedDays: pos.tenureDays,
        remainingDays: 0,
        progressPct: 100,
        accruedInterest: 0,
        currentValue: 0,
        unrealizedPnL: 0
      };
    }

    const curMonth = (state.simClock && state.simClock.currentSimMonth) || 0;
    const effectiveMatMonth = pos.maturitySimMonth + (pos.delayedSimMonths || 0);
    const elapsedMonths = Math.min(pos.tenureSimMonths, Math.max(0, curMonth - pos.startSimMonth));
    const elapsedDays = Math.min(pos.tenureDays, Math.max(0, round2(simMonthsToDays(elapsedMonths))));
    const remainingMonths = Math.max(0, effectiveMatMonth - curMonth);
    const remainingDays = Math.max(0, Math.ceil(simMonthsToDays(remainingMonths)));
    const ratio = pos.tenureSimMonths > 0 ? Math.min(1, elapsedMonths / pos.tenureSimMonths) : 1;

    if (pos.defaulted) {
      const recVal = round2(pos.purchasePrice * (typeof pos.recoveryRate === 'number' ? pos.recoveryRate : 0.35));
      return {
        ...pos,
        elapsedDays,
        remainingDays,
        progressPct: round2(ratio * 100),
        accruedInterest: 0,
        currentValue: recVal,
        unrealizedPnL: round2(recVal - pos.costBasisTotal)
      };
    }

    const accruedInterest = round2(pos.expectedReturn * ratio);
    const currentValue = round2(pos.purchasePrice + accruedInterest);
    const unrealizedPnL = round2(currentValue - pos.costBasisTotal);

    return {
      ...pos,
      elapsedDays,
      remainingDays,
      progressPct: round2(ratio * 100),
      accruedInterest,
      currentValue,
      unrealizedPnL
    };
  }

  /**
   * Process matured Money Market positions idempotently using global simulation clock.
   * Ensures every placement credits proceeds exactly once.
   */
  function processDueMoneyMarketMaturities(timestampMs) {
    const ts = timestampMs || Date.now();
    const curMonth = (state.simClock && state.simClock.currentSimMonth) || 0;
    let totalCredited = 0;
    let maturedCount = 0;

    (state.moneyMarketPositions || []).forEach((pos) => {
      if (!pos || pos.status !== 'ACTIVE' || pos.settledAmount > 0) return;
      if (state.processedMmMaturities && state.processedMmMaturities[pos.id]) return;

      const effectiveMatMonth = pos.maturitySimMonth + (pos.delayedSimMonths || 0);
      if (curMonth < effectiveMatMonth) return;

      if (!state.processedMmMaturities) state.processedMmMaturities = {};
      state.processedMmMaturities[pos.id] = true;

      const isDefaulted = Boolean(pos.defaulted);
      const proceeds = isDefaulted
        ? round2(pos.purchasePrice * (typeof pos.recoveryRate === 'number' ? pos.recoveryRate : 0.35))
        : round2(pos.expectedMaturityProceeds);
      const grossReturn = round2(proceeds - pos.purchasePrice);
      const realizedNetPnL = round2(proceeds - pos.costBasisTotal);

      pos.status = isDefaulted ? 'DEFAULT_SETTLED' : 'MATURED';
      pos.settledAmount = proceeds;
      pos.settledReturn = grossReturn;
      pos.settledTimestamp = ts;

      state.portfolio.cash = round2(state.portfolio.cash + proceeds);
      state.portfolio.realizedPnL = round2((state.portfolio.realizedPnL || 0) + realizedNetPnL);
      state.portfolio.realizedMmPnL = round2((state.portfolio.realizedMmPnL || 0) + realizedNetPnL);
      state.portfolio.realizedMmGrossInterest = round2((state.portfolio.realizedMmGrossInterest || 0) + Math.max(0, grossReturn));
      state.portfolio.realizedByTicker[pos.instrumentId] = round2(
        (state.portfolio.realizedByTicker[pos.instrumentId] || 0) + realizedNetPnL
      );

      const inst = getMoneyMarketInstrument(pos.instrumentId);
      if (inst) {
        inst.availableLiquidity = round2((inst.availableLiquidity || 0) + pos.purchasePrice);
      }

      totalCredited = round2(totalCredited + proceeds);
      maturedCount += 1;

      state.transactions.unshift({
        id: `TXN-${pos.id}-MAT`,
        teamId: state.teamId || 'TEAM-01',
        timestamp: ts,
        time: formatTs(ts),
        type: isDefaulted ? 'MM_RECOVERY' : 'MM_MATURITY',
        ticker: pos.instrumentId,
        name: `${pos.instrumentName} (${pos.tenureDays}D Maturity)`,
        assetType: 'MONEY_MARKET',
        unit: 'Placement',
        side: 'REDEEM',
        orderType: 'MATURITY',
        quantity: 1,
        price: proceeds,
        orderValue: proceeds,
        fee: 0,
        exitFee: 0,
        totalFee: 0,
        totalAmount: proceeds,
        netCashChange: proceeds,
        realizedPnL: realizedNetPnL,
        orderId: pos.id,
        cashAfter: state.portfolio.cash,
        status: pos.status
      });
    });

    if (maturedCount > 0) {
      notify('MONEY_MARKET_MATURED', { maturedCount, totalCredited });
    }
    return { maturedCount, totalCredited };
  }

  /**
   * Update Money Market quotes & yield history on simulation tick or Admin rate adjustment.
   */
  function runMoneyMarketTick(options) {
    const opts = options || {};
    const nowMs = opts.timestamp || Date.now();
    const rng = opts.seed !== undefined ? createSeededRng(opts.seed) : Math.random;
    const yc = state.yieldCurve || {};
    const repoAnchor = typeof yc.benchmarkRepoPct === 'number' ? yc.benchmarkRepoPct : 6.50;
    const gsecShort = typeof yc.gsecShortPct === 'number' ? yc.gsecShortPct : 6.35;

    getAllMoneyMarketInstruments().forEach((inst) => {
      if (inst.frozen || inst.defaulted) {
        return;
      }

      const prevYield = inst.annualYieldPct;
      const anchorShift = inst.category === 'Treasury Bills'
        ? (gsecShort - 6.35) * 0.25
        : (repoAnchor - 6.50) * 0.30;
      const spreadShift = (inst.category === 'Commercial Paper' && yc.globalCreditSpreadShiftBps)
        ? (yc.globalCreditSpreadShiftBps / 100) * (inst.creditRating === 'A2+' ? 0.65 : 0.35)
        : 0;
      const randomDriftBps = opts.noNoise ? 0 : (rng() - 0.5) * (inst.category === 'Commercial Paper' ? 5 : 2.5);
      const targetYield = Math.max(
        2.0,
        Math.min(18.0, round2(inst.baseYieldPct + anchorShift + spreadShift + (inst.adminSpreadBps || 0) / 100 + randomDriftBps / 100))
      );

      inst.annualYieldPct = targetYield;
      inst.yieldChangePct = round2(targetYield - inst.openingYieldPct);
      const unitMetrics = calculateUnitMetrics(inst);
      inst.unitPurchasePrice = unitMetrics.unitPurchasePrice;
      inst.unitReturn = unitMetrics.unitReturn;
      inst.unitMaturityValue = unitMetrics.unitMaturityValue;
      inst.currentPrice = unitMetrics.unitPurchasePrice;
      inst.absChange = round4(inst.currentPrice - inst.previousClose);
      inst.pctChange = inst.previousClose > 0
        ? round2(((inst.currentPrice - inst.previousClose) / inst.previousClose) * 100)
        : 0;

      if (Array.isArray(inst.yieldHistory)) {
        inst.yieldHistory.push({
          time: nowMs,
          yieldPct: inst.annualYieldPct,
          price: inst.currentPrice,
          prevYield
        });
        if (inst.yieldHistory.length > 180) inst.yieldHistory.shift();
      }
      if (Array.isArray(inst.history)) {
        const lastClose = inst.history.length ? inst.history[inst.history.length - 1].close : inst.currentPrice;
        inst.history.push({
          time: nowMs,
          open: lastClose,
          high: Math.max(lastClose, inst.currentPrice),
          low: Math.min(lastClose, inst.currentPrice),
          close: inst.currentPrice,
          volume: Math.round(inst.volume || 10000),
          eventId: opts.eventId || null
        });
        if (inst.history.length > 240) inst.history.shift();
      }
    });
  }

  /**
   * Compute dynamic Money Market overview & portfolio summary metrics.
   */
  function getMoneyMarketPortfolioSummary() {
    const positions = (state.moneyMarketPositions || []).map(getPositionValuation);
    const active = positions.filter((p) => p.status === 'ACTIVE');
    const matured = positions.filter((p) => p.status !== 'ACTIVE');

    let totalInvestedPrincipal = 0;
    let totalPurchaseCost = 0;
    let totalCostBasis = 0;
    let accruedInterest = 0;
    let currentValue = 0;
    let expectedMaturityProceeds = 0;
    let weightedYieldSum = 0;
    let nextMaturity = null;

    active.forEach((p) => {
      totalInvestedPrincipal = round2(totalInvestedPrincipal + p.principal);
      totalPurchaseCost = round2(totalPurchaseCost + p.purchasePrice);
      totalCostBasis = round2(totalCostBasis + p.costBasisTotal);
      accruedInterest = round2(accruedInterest + p.accruedInterest);
      currentValue = round2(currentValue + p.currentValue);
      expectedMaturityProceeds = round2(expectedMaturityProceeds + p.expectedMaturityProceeds);
      weightedYieldSum += p.purchasePrice * p.annualYieldPct;
      if (!nextMaturity || (p.maturitySimMonth + (p.delayedSimMonths || 0)) < nextMaturity.effectiveSimMonth) {
        nextMaturity = {
          positionId: p.id,
          instrumentId: p.instrumentId,
          instrumentName: p.instrumentName,
          remainingDays: p.remainingDays,
          maturityDateLabel: p.maturityDateLabel,
          effectiveSimMonth: p.maturitySimMonth + (p.delayedSimMonths || 0),
          expectedMaturityProceeds: p.expectedMaturityProceeds
        };
      }
    });

    const avgActiveYieldPct = totalPurchaseCost > 0
      ? round2(weightedYieldSum / totalPurchaseCost)
      : 0;
    const allInsts = getAllMoneyMarketInstruments();
    const avgMarketYieldPct = allInsts.length > 0
      ? round2(allInsts.reduce((s, i) => s + i.annualYieldPct, 0) / allInsts.length)
      : 0;

    return {
      positions,
      activePositions: active,
      maturedPositions: matured,
      activeCount: active.length,
      maturedCount: matured.length,
      totalInvested: totalPurchaseCost,
      totalFacePrincipal: totalInvestedPrincipal,
      totalCostBasis,
      currentValue,
      accruedInterest,
      unrealizedPnL: round2(currentValue - totalCostBasis),
      expectedMaturityProceeds,
      realizedPnL: round2((state.portfolio && state.portfolio.realizedMmPnL) || 0),
      realizedGrossInterest: round2((state.portfolio && state.portfolio.realizedMmGrossInterest) || 0),
      avgActiveYieldPct,
      avgMarketYieldPct,
      nextMaturity,
      totalInstrumentsListed: allInsts.length
    };
  }

  global.MoneyMarketEngine = {
    DAYS_PER_YEAR,
    daysToSimMonths,
    simMonthsToDays,
    formatSimDateLabel,
    getMoneyMarketInstrument,
    getAllMoneyMarketInstruments,
    calculateUnitMetrics,
    calculateInvestmentQuote,
    previewMoneyMarketPurchase,
    purchaseMoneyMarketInstrument,
    getPositionValuation,
    processDueMoneyMarketMaturities,
    runMoneyMarketTick,
    getMoneyMarketPortfolioSummary
  };
})(typeof window !== 'undefined' ? window : globalThis);

