/**
 * Black Swan Terminal - Fixed Income Lifecycle, Yield Repricing, Clock, SIP & FD Engine
 * Handles DCF repricing, floating-rate resets, accelerated simulation clock,
 * idempotent semi-annual coupons, bond maturities, Bond SIPs, and Fixed Deposits.
 */
(function (global) {
  'use strict';

  const FixedIncomeMath = global.FixedIncomeMath;
  const FixedIncomeData = global.FixedIncomeData;
  const { round2, round4, fmtTime: formatTs } = global.MarketUtils;
  const { state, createSeededRng, getBond, getAllBonds, getInstrument, notify } = global.MarketState;

  function getBenchmarkYieldForBond(bond) {
    const yc = state.yieldCurve || {};
    const bucket = bond.benchmarkBucket || 'gsecMidPct';
    if (typeof yc[bucket] === 'number') return yc[bucket];
    return typeof yc.gsecMidPct === 'number' ? yc.gsecMidPct : 6.95;
  }

  function refreshBondMetrics(bond, timestampMs) {
    if (!bond || !FixedIncomeMath) return;
    const nowMs = timestampMs || Date.now();
    const curMonth = (state.simClock && state.simClock.currentSimMonth) || 0;
    const remMonths = Math.max(0, bond.maturityMonth - curMonth);
    bond.remainingYears = bond.matured ? 0 : Math.max(0.05, round4(remMonths / 12));

    if (bond.isFloating) {
      const repo = (state.yieldCurve && typeof state.yieldCurve.benchmarkRepoPct === 'number')
        ? state.yieldCurve.benchmarkRepoPct
        : 6.50;
      bond.couponRate = round2(Math.max(0.5, repo + (bond.floatingSpreadBps || 0) / 100));
    }

    bond.annualCoupon = FixedIncomeMath.getAnnualCoupon(bond.faceValue, bond.couponRate, bond.isZeroCoupon);
    bond.semiAnnualCoupon = FixedIncomeMath.getSemiAnnualCoupon(bond.faceValue, bond.couponRate, bond.isZeroCoupon);
    bond.currentYieldPct = FixedIncomeMath.getCurrentYieldPct(bond.faceValue, bond.couponRate, bond.currentPrice, bond.isZeroCoupon);

    if (!bond.matured && !bond.defaulted) {
      const remForCalc = bond.isPerpetual ? Math.max(2, bond.callYears || 5) : bond.remainingYears;
      bond.ytmPct = FixedIncomeMath.solveBondYTM(bond, bond.currentPrice, remForCalc);
      const risk = FixedIncomeMath.calculateDurationAndConvexity(
        { ...bond, remainingYears: remForCalc },
        bond.currentPrice,
        bond.ytmPct
      );
      bond.macaulayDuration = risk.macaulayDuration;
      bond.modifiedDuration = risk.modifiedDuration;
      bond.convexity = risk.convexity;
    } else {
      bond.ytmPct = bond.defaulted ? 0 : bond.couponRate;
      bond.macaulayDuration = 0;
      bond.modifiedDuration = 0;
      bond.convexity = 0;
    }

    if (Array.isArray(bond.yieldHistory)) {
      bond.yieldHistory.push({
        time: nowMs,
        price: bond.currentPrice,
        ytmPct: bond.ytmPct
      });
      if (bond.yieldHistory.length > 180) bond.yieldHistory.shift();
    }
  }

  /**
   * Estimate accrued coupon per bond unit since last semi-annual payment.
   */
  function getAccruedCouponPerUnit(bond) {
    if (!bond || bond.isZeroCoupon || bond.defaulted || bond.matured) return 0;
    const curMonth = (state.simClock && state.simClock.currentSimMonth) || 0;
    const lastPaidMonth = bond.nextCouponMonth ? Math.max(0, bond.nextCouponMonth - 6) : Math.floor(curMonth / 6) * 6;
    const elapsedInPeriod = Math.max(0, Math.min(6, curMonth - lastPaidMonth));
    return round2((bond.semiAnnualCoupon || 0) * (elapsedInPeriod / 6));
  }

  /**
   * Reprice all active bonds via full DCF valuation whenever benchmark yields, spreads,
   * or market simulation ticks change.
   */
  function repriceAllBonds(options) {
    const opts = options || {};
    const nowMs = opts.timestamp || Date.now();
    const rng = opts.seed !== undefined ? createSeededRng(opts.seed) : Math.random;
    const applyInstChange = global.MarketSimulation && global.MarketSimulation.applyInstrumentPriceChange;

    getAllBonds().forEach((bond) => {
      if (bond.matured || bond.frozen) return;

      if (bond.isFloating) {
        const repo = (state.yieldCurve && state.yieldCurve.benchmarkRepoPct) || 6.50;
        bond.couponRate = round2(Math.max(0.5, repo + (bond.floatingSpreadBps || 0) / 100));
        bond.annualCoupon = FixedIncomeMath.getAnnualCoupon(bond.faceValue, bond.couponRate, false);
        bond.semiAnnualCoupon = FixedIncomeMath.getSemiAnnualCoupon(bond.faceValue, bond.couponRate, false);
      }

      if (bond.defaulted) {
        const recPrice = Math.max(10, round2(bond.recoveryValue || bond.faceValue * 0.25));
        if (applyInstChange) {
          applyInstChange(bond, recPrice, 0, nowMs, opts.eventId || 'BOND_DEFAULT');
        } else {
          bond.currentPrice = recPrice;
        }
        refreshBondMetrics(bond, nowMs);
        return;
      }

      const benchPct = getBenchmarkYieldForBond(bond);
      const ratingSpreadBps = (state.yieldCurve && state.yieldCurve.spreadByRatingBps && typeof state.yieldCurve.spreadByRatingBps[bond.rating] === 'number')
        ? state.yieldCurve.spreadByRatingBps[bond.rating]
        : (bond.creditSpreadBps || bond.baseSpreadBps || 0);
      const globalShiftBps = (state.yieldCurve && Number(state.yieldCurve.globalCreditSpreadShiftBps)) || 0;
      const noiseBps = opts.noNoise ? 0 : (rng() - 0.5) * (bond.rating === 'BBB' ? 10 : 4);

      bond.creditSpreadBps = round2(ratingSpreadBps + (bond.category === 'Government securities' ? 0 : globalShiftBps) + (bond.idiosyncraticBps || 0));
      const targetYieldPct = benchPct + (bond.creditSpreadBps + noiseBps) / 100;

      const remMonths = Math.max(0, bond.maturityMonth - ((state.simClock && state.simClock.currentSimMonth) || 0));
      const remYears = bond.isPerpetual
        ? Math.max(2, bond.callYears || 5)
        : Math.max(0.05, round4(remMonths / 12));
      bond.remainingYears = bond.isPerpetual ? bond.maturityYears : remYears;

      const dcfPrice = FixedIncomeMath.calculateBondPriceDCF(bond, targetYieldPct, remYears);
      const volTick = Math.floor(80 + rng() * 240);

      if (applyInstChange) {
        applyInstChange(bond, dcfPrice, volTick, nowMs, opts.eventId || null);
      } else {
        bond.currentPrice = dcfPrice;
      }
      refreshBondMetrics(bond, nowMs);
    });
  }

  /**
   * Process semi-annual coupon credits idempotently for any bond whose scheduled coupon month is reached.
   */
  function processDueCoupons(timestampMs) {
    const ts = timestampMs || Date.now();
    const curMonth = (state.simClock && state.simClock.currentSimMonth) || 0;
    let totalCredited = 0;

    getAllBonds().forEach((bond) => {
      if (bond.isZeroCoupon || bond.defaulted || bond.matured) return;

      while (bond.nextCouponMonth && curMonth >= bond.nextCouponMonth) {
        const couponMonth = bond.nextCouponMonth;
        const eventKey = `${bond.id}:M${couponMonth}`;
        if (!state.creditedCouponEvents[eventKey]) {
          state.creditedCouponEvents[eventKey] = true;
          const holding = state.portfolio.holdings[bond.id];
          if (holding && holding.quantity > 0 && bond.semiAnnualCoupon > 0) {
            const qty = round2(holding.quantity);
            const couponAmt = round2(qty * bond.semiAnnualCoupon);
            state.portfolio.cash = round2(state.portfolio.cash + couponAmt);
            state.portfolio.cumulativeCoupons = round2((state.portfolio.cumulativeCoupons || 0) + couponAmt);
            state.portfolio.couponsByBond[bond.id] = round2((state.portfolio.couponsByBond[bond.id] || 0) + couponAmt);
            totalCredited = round2(totalCredited + couponAmt);

            state.couponHistory.unshift({
              id: `CPN-${eventKey}`,
              bondId: bond.id,
              bondName: bond.name,
              simMonth: couponMonth,
              timestamp: ts,
              ownedUnits: qty,
              couponPerUnit: bond.semiAnnualCoupon,
              grossCoupon: couponAmt
            });
            if (state.couponHistory.length > 250) state.couponHistory.pop();

            state.transactions.unshift({
              id: `TXN-CPN-${eventKey}`,
              timestamp: ts,
              time: formatTs(ts),
              type: 'BOND_COUPON',
              ticker: bond.id,
              name: bond.name,
              assetType: 'BOND',
              unit: 'Units',
              side: 'COUPON',
              orderType: 'COUPON',
              quantity: qty,
              price: bond.semiAnnualCoupon,
              orderValue: couponAmt,
              fee: 0,
              exitFee: 0,
              totalFee: 0,
              totalAmount: couponAmt,
              netCashChange: couponAmt,
              orderId: eventKey,
              cashAfter: state.portfolio.cash,
              status: 'CREDITED'
            });
          }
        }
        bond.nextCouponMonth = couponMonth + 6 <= bond.maturityMonth ? couponMonth + 6 : null;
      }
    });

    return totalCredited;
  }

  /**
   * Process Bond Maturities (and Admin-triggered Calls) idempotently.
   */
  function processDueMaturities(timestampMs, forceBondId) {
    const ts = timestampMs || Date.now();
    const curMonth = (state.simClock && state.simClock.currentSimMonth) || 0;
    let totalRedeemed = 0;

    getAllBonds().forEach((bond) => {
      const isForcedCall = forceBondId && bond.id === forceBondId;
      if (bond.matured) return;
      if (!isForcedCall && (bond.isPerpetual || curMonth < bond.maturityMonth)) return;
      if (state.processedBondMaturities[bond.id]) return;

      state.processedBondMaturities[bond.id] = true;
      bond.matured = true;
      if (isForcedCall) bond.called = true;
      bond.remainingYears = 0;
      bond.nextCouponMonth = null;

      const holding = state.portfolio.holdings[bond.id];
      if (holding && holding.quantity > 0) {
        const qty = round2(holding.quantity);
        const redeemPerUnit = bond.defaulted
          ? Math.max(10, round2(bond.recoveryValue || bond.faceValue * 0.25))
          : round2(bond.faceValue);
        const proceeds = round2(qty * redeemPerUnit);
        const realizedDelta = round2(proceeds - holding.costBasis);

        state.portfolio.cash = round2(state.portfolio.cash + proceeds);
        state.portfolio.realizedPnL = round2(state.portfolio.realizedPnL + realizedDelta);
        state.portfolio.realizedByTicker[bond.id] = round2((state.portfolio.realizedByTicker[bond.id] || 0) + realizedDelta);
        delete state.portfolio.holdings[bond.id];
        totalRedeemed = round2(totalRedeemed + proceeds);

        state.transactions.unshift({
          id: `TXN-MAT-${bond.id}`,
          timestamp: ts,
          time: formatTs(ts),
          type: isForcedCall ? 'BOND_CALL_REDEMPTION' : 'BOND_MATURITY',
          ticker: bond.id,
          name: bond.name,
          assetType: 'BOND',
          unit: 'Units',
          side: 'REDEEM',
          orderType: isForcedCall ? 'CALL' : 'MATURITY',
          quantity: qty,
          price: redeemPerUnit,
          orderValue: proceeds,
          fee: 0,
          exitFee: 0,
          totalFee: 0,
          totalAmount: proceeds,
          netCashChange: proceeds,
          realizedPnL: realizedDelta,
          orderId: `MAT-${bond.id}`,
          cashAfter: state.portfolio.cash,
          status: isForcedCall ? 'CALLED' : 'MATURED'
        });
      }

      refreshBondMetrics(bond, ts);
    });

    return totalRedeemed;
  }

  // =========================================================================
  // BOND SIP ENGINE
  // =========================================================================
  function createBondSip({ planId, instalmentAmount, frequency, durationInstalments }) {
    const plan = (FixedIncomeData.BOND_SIP_PLANS || []).find((p) => p.id === planId);
    if (!plan) return { success: false, error: `Unknown SIP plan: ${planId}` };

    const amount = round2(Number(instalmentAmount));
    if (!Number.isFinite(amount) || amount < 2000) {
      return { success: false, error: 'Minimum SIP instalment amount is ₹2,000.00.' };
    }

    const freq = frequency === 'ROUND' ? 'ROUND' : 'MONTH';
    const duration = Math.max(1, Math.min(48, Math.round(Number(durationInstalments || 4))));

    state.sipCounter = (state.sipCounter || 0) + 1;
    const nowMs = Date.now();
    const curMonth = (state.simClock && state.simClock.currentSimMonth) || 0;
    const curRound = (state.simClock && state.simClock.simRound) || 1;

    const sip = {
      id: `SIP-ORD-${String(state.sipCounter).padStart(3, '0')}`,
      planId: plan.id,
      planName: plan.name,
      strategy: plan.strategy,
      allocations: plan.allocations.map((a) => ({ ...a })),
      instalmentAmount: amount,
      frequency: freq,
      durationInstalments: duration,
      completedInstalments: 0,
      attemptedInstalments: 0,
      failedInstalments: 0,
      totalInvested: 0,
      accumulatedByBond: {},
      instalmentHistory: [],
      status: 'ACTIVE', // ACTIVE | PAUSED | CANCELLED | COMPLETED
      createdAt: nowMs,
      createdSimMonth: curMonth,
      nextDueSimMonth: freq === 'MONTH' ? Math.floor(curMonth) + 1 : null,
      nextDueRound: freq === 'ROUND' ? curRound + 1 : null
    };

    state.bondSips.unshift(sip);
    notify('SIP_CREATED', sip);
    return { success: true, sip };
  }

  function setBondSipStatus(sipId, nextStatus) {
    const sip = (state.bondSips || []).find((s) => s.id === sipId);
    if (!sip) return { success: false, error: 'SIP not found.' };
    if (sip.status === 'COMPLETED' || sip.status === 'CANCELLED') {
      return { success: false, error: `SIP ${sip.id} is already ${sip.status}.` };
    }
    sip.status = nextStatus;
    notify('SIP_STATUS_CHANGED', sip);
    return { success: true, sip };
  }

  /**
   * Execute one SIP instalment using the real TradingEngine.placeOrder.
   * Never creates a separate balance, never buys if cash is insufficient, and never silently skips failures.
   */
  function executeSipInstalment(sipId, options) {
    const opts = options || {};
    const sip = (state.bondSips || []).find((s) => s.id === sipId);
    if (!sip) return { executed: false, status: 'NOT_FOUND', error: 'SIP not found.' };
    if (sip.status !== 'ACTIVE') {
      return { executed: false, status: 'SKIPPED_STATUS', reason: `SIP is ${sip.status}` };
    }
    if (sip.completedInstalments >= sip.durationInstalments) {
      sip.status = 'COMPLETED';
      return { executed: false, status: 'ALREADY_COMPLETED' };
    }

    const triggerKey = opts.triggerKey || `${sip.id}:TRY-${sip.attemptedInstalments + 1}`;
    if (sip.instalmentHistory.some((h) => h.triggerKey === triggerKey)) {
      return { executed: false, status: 'ALREADY_PROCESSED' };
    }

    const ts = opts.timestamp || Date.now();
    const curMonth = (state.simClock && state.simClock.currentSimMonth) || 0;
    const summary = global.PortfolioEngine.getPortfolioSummary();
    const freeCash = summary.freeCash;
    const instNum = sip.attemptedInstalments + 1;

    // Require sufficient available team cash for the scheduled instalment
    if (freeCash < sip.instalmentAmount) {
      sip.attemptedInstalments += 1;
      sip.failedInstalments += 1;
      const failRec = {
        triggerKey,
        instalmentNumber: instNum,
        simMonth: curMonth,
        timestamp: ts,
        status: 'FAILED_INSUFFICIENT_CASH',
        reason: `Insufficient free cash (required ₹${sip.instalmentAmount.toLocaleString('en-IN')}, available ₹${freeCash.toLocaleString('en-IN')}).`,
        purchases: [],
        amountSpent: 0
      };
      sip.instalmentHistory.unshift(failRec);
      notify('SIP_INSTALMENT_FAILED', { sip, record: failRec });
      return { executed: false, status: 'FAILED_INSUFFICIENT_CASH', record: failRec };
    }

    // Build planned whole-unit bond purchases for the instalment
    const feeRate = (global.MarketData && global.MarketData.SIMULATION_CONFIG.transactionFeeRate) || 0.001;
    const orderPlan = [];
    let plannedCost = 0;

    sip.allocations.forEach((alloc) => {
      const bond = getBond(alloc.bondId);
      if (!bond || bond.matured || bond.frozen || bond.defaulted) return;
      const sliceBudget = (sip.instalmentAmount * alloc.weightPct) / 100;
      const qty = Math.floor(sliceBudget / (bond.currentPrice * (1 + feeRate)));
      if (qty > 0 && (typeof bond.availableUnits !== 'number' || qty <= bond.availableUnits)) {
        orderPlan.push({ bond, qty });
        plannedCost += qty * bond.currentPrice * (1 + feeRate);
      }
    });

    // Greedily allocate remaining budget across basket if whole-unit rounding left > 1 unit worth of cash
    let leftover = sip.instalmentAmount - plannedCost;
    if (leftover > 500) {
      for (let i = 0; i < orderPlan.length; i++) {
        const entry = orderPlan[i];
        const unitGross = entry.bond.currentPrice * (1 + feeRate);
        if (leftover >= unitGross) {
          const extra = Math.floor(leftover / unitGross);
          if (extra > 0) {
            entry.qty += extra;
            leftover -= extra * unitGross;
          }
        }
      }
    }

    if (orderPlan.length === 0) {
      sip.attemptedInstalments += 1;
      sip.failedInstalments += 1;
      const failRec = {
        triggerKey,
        instalmentNumber: instNum,
        simMonth: curMonth,
        timestamp: ts,
        status: 'FAILED_NO_TRADABLE_BONDS',
        reason: 'All underlying bonds are unavailable, frozen, defaulted, or unaffordable for whole units.',
        purchases: [],
        amountSpent: 0
      };
      sip.instalmentHistory.unshift(failRec);
      notify('SIP_INSTALMENT_FAILED', { sip, record: failRec });
      return { executed: false, status: 'FAILED_NO_TRADABLE_BONDS', record: failRec };
    }

    const purchases = [];
    let totalSpent = 0;
    let totalFee = 0;

    orderPlan.forEach((item) => {
      const res = global.TradingEngine.placeOrder({
        side: 'BUY',
        ticker: item.bond.id,
        orderType: 'MARKET',
        quantity: item.qty
      });
      if (res && res.success && res.transaction) {
        res.transaction.type = 'BOND_SIP_BUY';
        res.transaction.sipId = sip.id;
        totalSpent = round2(totalSpent + res.transaction.totalAmount);
        totalFee = round2(totalFee + res.transaction.fee);
        sip.accumulatedByBond[item.bond.id] = round2((sip.accumulatedByBond[item.bond.id] || 0) + item.qty);
        purchases.push({
          bondId: item.bond.id,
          quantity: item.qty,
          price: res.transaction.price,
          fee: res.transaction.fee,
          totalAmount: res.transaction.totalAmount,
          txnId: res.transaction.id
        });
      }
    });

    if (purchases.length === 0) {
      sip.attemptedInstalments += 1;
      sip.failedInstalments += 1;
      const failRec = {
        triggerKey,
        instalmentNumber: instNum,
        simMonth: curMonth,
        timestamp: ts,
        status: 'FAILED_ORDER_REJECTED',
        reason: 'Market halted or bond order rejected.',
        purchases: [],
        amountSpent: 0
      };
      sip.instalmentHistory.unshift(failRec);
      notify('SIP_INSTALMENT_FAILED', { sip, record: failRec });
      return { executed: false, status: 'FAILED_ORDER_REJECTED', record: failRec };
    }

    sip.attemptedInstalments += 1;
    sip.completedInstalments += 1;
    sip.totalInvested = round2(sip.totalInvested + totalSpent);
    state.portfolio.sipTotalInvested = round2((state.portfolio.sipTotalInvested || 0) + totalSpent);

    const execRec = {
      triggerKey,
      instalmentNumber: instNum,
      simMonth: curMonth,
      timestamp: ts,
      status: 'EXECUTED',
      purchases,
      amountSpent: totalSpent,
      feeSpent: totalFee
    };
    sip.instalmentHistory.unshift(execRec);

    if (sip.completedInstalments >= sip.durationInstalments) {
      sip.status = 'COMPLETED';
    } else if (sip.frequency === 'MONTH') {
      sip.nextDueSimMonth = (sip.nextDueSimMonth || Math.floor(curMonth)) + 1;
    } else {
      sip.nextDueRound = ((state.simClock && state.simClock.simRound) || 1) + 1;
    }

    notify('SIP_INSTALMENT_EXECUTED', { sip, record: execRec });
    return { executed: true, status: 'EXECUTED', record: execRec, sip };
  }

  function processDueSips(timestampMs) {
    const curMonth = (state.simClock && state.simClock.currentSimMonth) || 0;
    const curRound = (state.simClock && state.simClock.simRound) || 1;
    const results = [];

    (state.bondSips || []).forEach((sip) => {
      if (sip.status !== 'ACTIVE') return;
      if (sip.frequency === 'MONTH') {
        while (sip.status === 'ACTIVE' && sip.nextDueSimMonth != null && curMonth >= sip.nextDueSimMonth) {
          const mDue = sip.nextDueSimMonth;
          const r = executeSipInstalment(sip.id, { triggerKey: `${sip.id}:M${mDue}`, timestamp: timestampMs });
          results.push(r);
          // Advance nextDueSimMonth even on failure so failed attempts don't infinite-loop on same month
          if (!r.executed) sip.nextDueSimMonth = mDue + 1;
        }
      } else if (sip.frequency === 'ROUND') {
        if (sip.nextDueRound != null && curRound >= sip.nextDueRound) {
          const rDue = sip.nextDueRound;
          const r = executeSipInstalment(sip.id, { triggerKey: `${sip.id}:R${rDue}`, timestamp: timestampMs });
          results.push(r);
          if (!r.executed) sip.nextDueRound = rDue + 1;
        }
      }
    });

    return results;
  }

  function getSipMarketSummary(sip) {
    let marketValue = 0;
    let costApprox = 0;
    const holdingsBreakdown = [];
    Object.keys(sip.accumulatedByBond || {}).forEach((bondId) => {
      const qty = sip.accumulatedByBond[bondId] || 0;
      if (qty <= 0) return;
      const bond = getBond(bondId);
      const price = bond ? bond.currentPrice : 1000;
      const mv = round2(qty * price);
      marketValue = round2(marketValue + mv);
      holdingsBreakdown.push({ bondId, name: bond ? bond.name : bondId, quantity: qty, currentPrice: price, marketValue: mv });
    });
    costApprox = sip.totalInvested;
    return {
      marketValue,
      costBasisInvested: costApprox,
      unrealizedDelta: round2(marketValue - costApprox),
      holdingsBreakdown
    };
  }

  // =========================================================================
  // FIXED DEPOSIT ENGINE (Quarterly Compounding + Idempotent Maturity + Premature Exit)
  // =========================================================================
  function getFdProvider(providerId) {
    return (state.fdProviders || []).find((p) => p.id === providerId) || null;
  }

  function previewFixedDeposit({ providerId, tenureMonths, principal }) {
    const prov = getFdProvider(providerId);
    const P = round2(Number(principal));
    const tenure = Number(tenureMonths);
    if (!prov) return { valid: false, error: 'Unknown FD provider.' };
    const rate = prov.ratesByTenureMonths && prov.ratesByTenureMonths[tenure];
    if (typeof rate !== 'number') return { valid: false, error: `Unsupported tenure ${tenureMonths} months.` };
    if (!Number.isFinite(P) || P < prov.minDeposit) {
      return { valid: false, error: `Minimum deposit for ${prov.name} is ₹${prov.minDeposit.toLocaleString('en-IN')}.` };
    }
    const freeCash = global.PortfolioEngine.getPortfolioSummary().freeCash;
    if (P > freeCash) {
      return { valid: false, error: `Insufficient free cash (required ₹${P.toLocaleString('en-IN')}, available ₹${freeCash.toLocaleString('en-IN')}).` };
    }
    if (state.marketStatus === 'FROZEN' || state.marketStatus === 'CLOSED') {
      return { valid: false, error: `Market is ${state.marketStatus}. Cannot open new Fixed Deposit.` };
    }
    const maturityAmount = FixedIncomeMath.calculateFDQuarterlyAmount(P, rate, tenure);
    const expectedInterest = round2(maturityAmount - P);
    return {
      valid: true,
      error: '',
      provider: prov,
      principal: P,
      tenureMonths: tenure,
      annualRatePct: rate,
      maturityAmount,
      expectedInterest,
      freeCash
    };
  }

  function createFixedDeposit(req) {
    const prev = previewFixedDeposit(req);
    if (!prev.valid) return { success: false, error: prev.error };

    state.fdCounter = (state.fdCounter || 0) + 1;
    const nowMs = Date.now();
    const curMonth = (state.simClock && state.simClock.currentSimMonth) || 0;
    const id = `FD-${String(state.fdCounter).padStart(4, '0')}`;

    // Deduct principal from shared team cash immediately
    state.portfolio.cash = round2(state.portfolio.cash - prev.principal);

    const fd = {
      id,
      providerId: prev.provider.id,
      providerName: prev.provider.name,
      riskLabel: prev.provider.riskLabel,
      principal: prev.principal,
      annualRatePct: prev.annualRatePct,
      tenureMonths: prev.tenureMonths,
      prematurePenaltyPct: prev.provider.prematurePenaltyPct,
      startSimMonth: curMonth,
      maturitySimMonth: round4(curMonth + prev.tenureMonths),
      startTimestamp: nowMs,
      status: 'ACTIVE', // ACTIVE | MATURED | PREMATURE_WITHDRAWN
      estimatedMaturityAmount: prev.maturityAmount,
      expectedInterest: prev.expectedInterest,
      settledAmount: 0,
      settledInterest: 0,
      settledSimMonth: null
    };

    state.fixedDeposits.unshift(fd);

    state.transactions.unshift({
      id: `TXN-${id}-OPEN`,
      timestamp: nowMs,
      time: formatTs(nowMs),
      type: 'FD_CREATE',
      ticker: id,
      name: `${fd.providerName} (${fd.tenureMonths}M FD @ ${fd.annualRatePct}%)`,
      assetType: 'FD',
      unit: 'Deposit',
      side: 'DEPOSIT',
      orderType: 'FD',
      quantity: 1,
      price: fd.principal,
      orderValue: fd.principal,
      fee: 0,
      exitFee: 0,
      totalFee: 0,
      totalAmount: fd.principal,
      netCashChange: -fd.principal,
      orderId: id,
      cashAfter: state.portfolio.cash,
      status: 'ACTIVE'
    });

    notify('FD_CREATED', fd);
    return { success: true, fd };
  }

  function getFdValuation(fd) {
    if (!fd) return null;
    const curMonth = (state.simClock && state.simClock.currentSimMonth) || 0;
    if (fd.status !== 'ACTIVE') {
      return {
        ...fd,
        elapsedMonths: fd.status === 'MATURED' ? fd.tenureMonths : round2((fd.settledSimMonth || fd.startSimMonth) - fd.startSimMonth),
        accruedInterest: 0, // Settled FDs already moved principal + interest to cash
        currentValue: 0,
        prematureComparison: null
      };
    }
    const elapsedMonths = Math.min(fd.tenureMonths, Math.max(0, round4(curMonth - fd.startSimMonth)));
    const accruedInterest = FixedIncomeMath.calculateFDAccruedInterest(fd.principal, fd.annualRatePct, elapsedMonths);
    const currentValue = round2(fd.principal + accruedInterest);
    const prematureComparison = FixedIncomeMath.calculateFDPrematureExit(
      fd.principal,
      fd.annualRatePct,
      fd.tenureMonths,
      elapsedMonths,
      fd.prematurePenaltyPct
    );
    return {
      ...fd,
      elapsedMonths: round2(elapsedMonths),
      accruedInterest,
      currentValue,
      prematureComparison
    };
  }

  function processDueFixedDeposits(timestampMs) {
    const ts = timestampMs || Date.now();
    const curMonth = (state.simClock && state.simClock.currentSimMonth) || 0;
    let totalSettled = 0;

    (state.fixedDeposits || []).forEach((fd) => {
      if (fd.status !== 'ACTIVE' || fd.settledAmount > 0) return;
      if (curMonth < fd.maturitySimMonth) return;

      const maturityAmount = fd.estimatedMaturityAmount;
      const earnedInterest = round2(maturityAmount - fd.principal);

      fd.status = 'MATURED';
      fd.settledAmount = maturityAmount;
      fd.settledInterest = earnedInterest;
      fd.settledSimMonth = fd.maturitySimMonth;

      state.portfolio.cash = round2(state.portfolio.cash + maturityAmount);
      state.portfolio.realizedFdInterest = round2((state.portfolio.realizedFdInterest || 0) + earnedInterest);
      totalSettled = round2(totalSettled + maturityAmount);

      state.transactions.unshift({
        id: `TXN-${fd.id}-MAT`,
        timestamp: ts,
        time: formatTs(ts),
        type: 'FD_MATURITY',
        ticker: fd.id,
        name: `${fd.providerName} (${fd.tenureMonths}M FD Maturity)`,
        assetType: 'FD',
        unit: 'Deposit',
        side: 'MATURITY',
        orderType: 'FD',
        quantity: 1,
        price: maturityAmount,
        orderValue: maturityAmount,
        fee: 0,
        exitFee: 0,
        totalFee: 0,
        totalAmount: maturityAmount,
        netCashChange: maturityAmount,
        realizedPnL: earnedInterest,
        orderId: fd.id,
        cashAfter: state.portfolio.cash,
        status: 'MATURED'
      });
    });

    return totalSettled;
  }

  function withdrawFixedDepositPrematurely(fdId, timestampMs) {
    const fd = (state.fixedDeposits || []).find((f) => f.id === fdId);
    if (!fd) return { success: false, error: 'Fixed Deposit not found.' };
    if (fd.status !== 'ACTIVE') return { success: false, error: `FD ${fd.id} is already ${fd.status}.` };
    if (state.fdWithdrawalRestricted) {
      return { success: false, error: 'Premature FD withdrawals are temporarily restricted during liquidity stress.' };
    }

    const ts = timestampMs || Date.now();
    const curMonth = (state.simClock && state.simClock.currentSimMonth) || 0;
    const elapsedMonths = Math.max(0, round4(curMonth - fd.startSimMonth));
    const calc = FixedIncomeMath.calculateFDPrematureExit(
      fd.principal,
      fd.annualRatePct,
      fd.tenureMonths,
      elapsedMonths,
      fd.prematurePenaltyPct
    );

    fd.status = 'PREMATURE_WITHDRAWN';
    fd.settledAmount = calc.prematurePayout;
    fd.settledInterest = calc.earnedInterest;
    fd.settledSimMonth = curMonth;

    state.portfolio.cash = round2(state.portfolio.cash + calc.prematurePayout);
    state.portfolio.realizedFdInterest = round2((state.portfolio.realizedFdInterest || 0) + calc.earnedInterest);

    state.transactions.unshift({
      id: `TXN-${fd.id}-EARLY`,
      timestamp: ts,
      time: formatTs(ts),
      type: 'FD_PREMATURE_WITHDRAWAL',
      ticker: fd.id,
      name: `${fd.providerName} Premature Withdrawal (-${fd.prematurePenaltyPct}% penalty)`,
      assetType: 'FD',
      unit: 'Deposit',
      side: 'WITHDRAW',
      orderType: 'FD',
      quantity: 1,
      price: calc.prematurePayout,
      orderValue: calc.prematurePayout,
      fee: calc.interestForfeited,
      exitFee: 0,
      totalFee: calc.interestForfeited,
      totalAmount: calc.prematurePayout,
      netCashChange: calc.prematurePayout,
      realizedPnL: calc.earnedInterest,
      orderId: fd.id,
      cashAfter: state.portfolio.cash,
      status: 'WITHDRAWN'
    });

    notify('FD_WITHDRAWN', { fd, calculation: calc });
    return { success: true, fd, calculation: calc };
  }

  // =========================================================================
  // ACCELERATED SIMULATION CLOCK STEPPER (Single Shared Clock)
  // =========================================================================
  function advanceSimulationClock(deltaSimMonths, options) {
    const opts = options || {};
    const delta = Math.max(0, Number(deltaSimMonths || 0));
    const ts = opts.timestamp || Date.now();

    state.simClock.elapsedSimMonths = round4((state.simClock.elapsedSimMonths || 0) + delta);
    state.simClock.currentSimMonth = state.simClock.elapsedSimMonths;
    if (opts.advanceRound) {
      state.simClock.simRound = (state.simClock.simRound || 1) + 1;
    }

    const couponsCredited = processDueCoupons(ts);
    const bondsRedeemed = processDueMaturities(ts);
    const fdsSettled = processDueFixedDeposits(ts);
    const mmRes = (global.MoneyMarketEngine && typeof global.MoneyMarketEngine.processDueMoneyMarketMaturities === 'function')
      ? global.MoneyMarketEngine.processDueMoneyMarketMaturities(ts)
      : { maturedCount: 0, totalCredited: 0 };
    const mfProcessed = (global.MutualFundsEngine && typeof global.MutualFundsEngine.processDealingWindows === 'function')
      ? global.MutualFundsEngine.processDealingWindows({ timestamp: ts })
      : 0;
    const sipResults = processDueSips(ts);

    if (opts.repriceBonds !== false) {
      repriceAllBonds({ timestamp: ts, seed: opts.seed, noNoise: opts.noNoise, eventId: opts.eventId });
    }

    if (!opts.skipNotify) {
      notify('SIM_CLOCK_ADVANCED', {
        currentSimMonth: state.simClock.currentSimMonth,
        simRound: state.simClock.simRound,
        couponsCredited,
        bondsRedeemed,
        fdsSettled,
        mmMaturedCount: mmRes.maturedCount,
        mmCredited: mmRes.totalCredited
      });
    }

    return {
      currentSimMonth: state.simClock.currentSimMonth,
      simRound: state.simClock.simRound,
      couponsCredited,
      bondsRedeemed,
      fdsSettled,
      mmMaturedCount: mmRes.maturedCount,
      mmCredited: mmRes.totalCredited,
      sipResults
    };
  }

  function advanceSimulationRound(options) {
    const opts = options || {};
    const roundMonths = typeof opts.simMonths === 'number' ? opts.simMonths : 1;
    return advanceSimulationClock(roundMonths, { ...opts, advanceRound: true });
  }

  function getFixedIncomeOverviewMetrics() {
    const bonds = getAllBonds();
    const s = global.PortfolioEngine ? global.PortfolioEngine.getPortfolioSummary() : null;
    const holdings = (s && s.holdings) || [];
    const bondHoldings = holdings.filter((h) => h.assetType === 'BOND');

    let bondCostBasis = 0;
    let bondMarketValue = 0;
    let accruedCouponTotal = 0;
    let expectedAnnualCoupon = 0;
    let nextCouponInfo = null;
    let nearestMaturityInfo = null;

    bondHoldings.forEach((h) => {
      const b = getBond(h.ticker);
      bondCostBasis += h.costBasis;
      bondMarketValue += h.marketValue;
      if (b) {
        accruedCouponTotal += round2(h.quantity * getAccruedCouponPerUnit(b));
        expectedAnnualCoupon += round2(h.quantity * (b.annualCoupon || 0));
        if (b.nextCouponMonth != null && (!nextCouponInfo || b.nextCouponMonth < nextCouponInfo.simMonth)) {
          nextCouponInfo = { bondId: b.id, simMonth: b.nextCouponMonth };
        }
        if (!b.matured && !b.isPerpetual && (!nearestMaturityInfo || b.maturityMonth < nearestMaturityInfo.simMonth)) {
          nearestMaturityInfo = { bondId: b.id, simMonth: b.maturityMonth };
        }
      }
    });

    const activeFds = (state.fixedDeposits || []).filter((f) => f.status === 'ACTIVE').map(getFdValuation);
    const activeFdPrincipal = round2(activeFds.reduce((sum, f) => sum + f.principal, 0));
    const activeFdAccruedInterest = round2(activeFds.reduce((sum, f) => sum + f.accruedInterest, 0));
    const activeFdValue = round2(activeFdPrincipal + activeFdAccruedInterest);

    const activeSips = (state.bondSips || []).filter((x) => x.status === 'ACTIVE');
    const activeSipInvested = round2(activeSips.reduce((sum, x) => sum + (x.totalInvested || 0), 0));

    return {
      totalFixedIncomeInvested: round2(bondCostBasis + activeFdPrincipal),
      currentFixedIncomeMarketValue: round2(bondMarketValue + activeFdValue),
      bondMarketValue: round2(bondMarketValue),
      accruedCouponTotal: round2(accruedCouponTotal),
      cumulativeCouponsReceived: round2((state.portfolio && state.portfolio.cumulativeCoupons) || 0),
      expectedAnnualCoupon: round2(expectedAnnualCoupon),
      activeSipCount: activeSips.length,
      activeSipContributions: activeSipInvested,
      activeFdCount: activeFds.length,
      activeFdPrincipal,
      activeFdAccruedInterest,
      realizedFdInterest: round2((state.portfolio && state.portfolio.realizedFdInterest) || 0),
      nextCouponInfo,
      nearestMaturityInfo,
      totalBondsListed: bonds.length,
      risingBonds: bonds.filter((b) => b.pctChange > 0).length,
      fallingBonds: bonds.filter((b) => b.pctChange < 0).length
    };
  }

  global.FixedIncomeEngine = {
    refreshBondMetrics,
    getAccruedCouponPerUnit,
    repriceAllBonds,
    processDueCoupons,
    processDueMaturities,
    createBondSip,
    setBondSipStatus,
    executeSipInstalment,
    processDueSips,
    getSipMarketSummary,
    getFdProvider,
    previewFixedDeposit,
    createFixedDeposit,
    getFdValuation,
    processDueFixedDeposits,
    withdrawFixedDepositPrematurely,
    advanceSimulationClock,
    advanceSimulationRound,
    getFixedIncomeOverviewMetrics
  };
})(typeof window !== 'undefined' ? window : globalThis);

