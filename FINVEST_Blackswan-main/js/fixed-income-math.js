/**
 * Black Swan Terminal - Fixed Income Mathematical Pricing, Yield & Compounding Engine
 * Implements exact Discounted Cash Flow (DCF) pricing, numerical YTM solver,
 * modified duration, convexity, floating-rate resets, and quarterly-compounded FD math.
 */
(function (global) {
  'use strict';

  const { round2, round4 } = global.MarketUtils;

  function getAnnualCoupon(faceValue, couponRatePct, isZeroCoupon) {
    if (isZeroCoupon) return 0;
    return round2((Number(faceValue || 1000) * Number(couponRatePct || 0)) / 100);
  }

  function getSemiAnnualCoupon(faceValue, couponRatePct, isZeroCoupon) {
    if (isZeroCoupon) return 0;
    return round2(getAnnualCoupon(faceValue, couponRatePct, false) / 2);
  }

  function getCurrentYieldPct(faceValue, couponRatePct, marketPrice, isZeroCoupon) {
    if (isZeroCoupon || !marketPrice || marketPrice <= 0) return 0;
    const annCoupon = (Number(faceValue || 1000) * Number(couponRatePct || 0)) / 100;
    return round2((annCoupon / Number(marketPrice)) * 100);
  }

  /**
   * Generate discounted future cash flows { tYears, cashFlow } for a bond.
   * Uses annual compounding P = sum(CF(t) / (1 + y)^t) consistently across pricing & YTM solver.
   */
  function getBondCashFlows(bond, remainingYearsOverride) {
    const face = Number(bond.faceValue || 1000);
    const remYears = Math.max(0.05, Number(remainingYearsOverride != null ? remainingYearsOverride : bond.remainingYears || 1));
    const isZero = Boolean(bond.isZeroCoupon);
    const semiCoupon = isZero ? 0 : (face * Number(bond.couponRate || 0) / 100) / 2;

    if (isZero) {
      return [{ t: remYears, cf: face, type: 'PRINCIPAL' }];
    }

    const totalPeriods = Math.max(1, Math.round(remYears * 2));
    const flows = [];
    for (let k = 1; k <= totalPeriods; k++) {
      // Align final cash flow strictly to remYears while spacing semi-annual periods backwards by 0.5 yr
      const t = Math.max(0.05, round4(remYears - (totalPeriods - k) * 0.5));
      const cf = k === totalPeriods ? (semiCoupon + face) : semiCoupon;
      flows.push({
        t,
        cf,
        type: k === totalPeriods ? 'COUPON+PRINCIPAL' : 'COUPON'
      });
    }
    return flows;
  }

  /**
   * Price bond from annual yield (%) using P = sum [ CF(t) / (1 + y)^t ].
   */
  function calculateBondPriceDCF(bond, yieldPct, remainingYearsOverride) {
    if (bond && bond.defaulted) {
      return round2(Math.max(10, Number(bond.recoveryValue || (bond.faceValue * 0.25))));
    }
    const y = Math.max(-0.08, Number(yieldPct || 0) / 100);
    const flows = getBondCashFlows(bond, remainingYearsOverride);
    let pv = 0;
    for (let i = 0; i < flows.length; i++) {
      pv += flows[i].cf / Math.pow(1 + y, flows[i].t);
    }
    return Math.max(1, round2(pv));
  }

  /**
   * Numerical solver for Yield-To-Maturity (% p.a.) satisfying P = sum [ CF(t) / (1 + y)^t ].
   * Uses bracketed Bisection + Newton refinement for guaranteed convergence across Zero-Coupon,
   * Par, Premium, Callable Perpetual, and Distressed Corporate bonds.
   */
  function solveBondYTM(bond, marketPrice, remainingYearsOverride) {
    const targetPrice = Number(marketPrice || bond.currentPrice || bond.faceValue || 1000);
    if (!Number.isFinite(targetPrice) || targetPrice <= 0) return 0;

    const flows = getBondCashFlows(bond, remainingYearsOverride);

    function pvAndDeriv(y) {
      let pv = 0;
      let dpv = 0;
      const onePlusY = 1 + y;
      if (onePlusY <= 0.01) return { pv: 1e12, dpv: -1e12 };
      for (let i = 0; i < flows.length; i++) {
        const t = flows[i].t;
        const cf = flows[i].cf;
        const disc = Math.pow(onePlusY, t);
        const term = cf / disc;
        pv += term;
        dpv -= (t * term) / onePlusY;
      }
      return { pv, dpv };
    }

    let low = -0.25;
    let high = 2.50;
    let guess = Math.max(-0.15, Math.min(1.5, Number(bond.targetYieldPct || bond.couponRate || 7) / 100));

    for (let iter = 0; iter < 60; iter++) {
      const { pv, dpv } = pvAndDeriv(guess);
      const diff = pv - targetPrice;
      if (Math.abs(diff) < 1e-6) break;

      if (diff > 0) low = Math.max(low, guess);
      else high = Math.min(high, guess);

      let next = guess;
      if (Math.abs(dpv) > 1e-9) {
        next = guess - diff / dpv;
      }
      if (!Number.isFinite(next) || next <= low || next >= high) {
        next = (low + high) / 2;
      }
      guess = next;
    }

    return round2(guess * 100);
  }

  /**
   * Compute Macaulay Duration, Modified Duration, and Convexity numerically from DCF cash flows.
   */
  function calculateDurationAndConvexity(bond, marketPrice, yieldPctOverride) {
    const price = Number(marketPrice || bond.currentPrice || bond.faceValue || 1000);
    const yPct = yieldPctOverride != null ? Number(yieldPctOverride) : solveBondYTM(bond, price);
    const y = Math.max(-0.08, yPct / 100);
    const onePlusY = 1 + y;
    const flows = getBondCashFlows(bond);

    let pvSum = 0;
    let weightedSum = 0;
    let convSum = 0;

    for (let i = 0; i < flows.length; i++) {
      const t = flows[i].t;
      const pv = flows[i].cf / Math.pow(onePlusY, t);
      pvSum += pv;
      weightedSum += t * pv;
      convSum += t * (t + 1) * pv;
    }

    const denom = pvSum > 0 ? pvSum : price;
    const macaulayDuration = round2(denom > 0 ? weightedSum / denom : 0);
    const modifiedDuration = round2(onePlusY > 0 ? macaulayDuration / onePlusY : macaulayDuration);
    const convexity = round2((denom > 0 && onePlusY > 0) ? convSum / (denom * onePlusY * onePlusY) : 0);

    return {
      ytmPct: round2(yPct),
      macaulayDuration,
      modifiedDuration,
      convexity
    };
  }

  /**
   * Fixed Deposit quarterly compounding formula: A = P * (1 + r / 400)^(4t)
   */
  function calculateFDQuarterlyAmount(principal, annualRatePct, tenureMonths) {
    const P = Number(principal || 0);
    const r = Math.max(0, Number(annualRatePct || 0));
    const tYears = Math.max(0, Number(tenureMonths || 0) / 12);
    if (P <= 0 || tYears <= 0) return round2(P);
    return round2(P * Math.pow(1 + r / 400, 4 * tYears));
  }

  function calculateFDAccruedInterest(principal, annualRatePct, elapsedMonths) {
    const m = Math.max(0, Number(elapsedMonths || 0));
    if (m <= 0) return 0;
    const total = calculateFDQuarterlyAmount(principal, annualRatePct, m);
    return Math.max(0, round2(total - Number(principal || 0)));
  }

  function calculateFDPrematureExit(principal, annualRatePct, tenureMonths, elapsedMonths, penaltyPct) {
    const P = Number(principal || 0);
    const r = Number(annualRatePct || 0);
    const pen = Math.max(0, Number(penaltyPct || 1.0));
    const mElapsed = Math.min(Number(tenureMonths || 0), Math.max(0, Number(elapsedMonths || 0)));
    const effectiveRate = Math.max(0, round2(r - pen));
    const payout = calculateFDQuarterlyAmount(P, effectiveRate, mElapsed);
    const earnedInterest = Math.max(0, round2(payout - P));
    const fullMaturityAmount = calculateFDQuarterlyAmount(P, r, tenureMonths);
    const fullMaturityInterest = Math.max(0, round2(fullMaturityAmount - P));
    const accruedNormal = calculateFDAccruedInterest(P, r, mElapsed);
    const interestForfeited = Math.max(0, round2(accruedNormal - earnedInterest));

    return {
      principal: round2(P),
      originalRatePct: round2(r),
      penaltyPct: round2(pen),
      effectiveRatePct: effectiveRate,
      elapsedMonths: round2(mElapsed),
      tenureMonths: Number(tenureMonths || 0),
      prematurePayout: payout,
      earnedInterest,
      accruedBeforePenalty: accruedNormal,
      interestForfeited,
      fullMaturityAmount,
      fullMaturityInterest
    };
  }

  global.FixedIncomeMath = {
    round2,
    round4,
    getAnnualCoupon,
    getSemiAnnualCoupon,
    getCurrentYieldPct,
    getBondCashFlows,
    calculateBondPriceDCF,
    solveBondYTM,
    calculateDurationAndConvexity,
    calculateFDQuarterlyAmount,
    calculateFDAccruedInterest,
    calculateFDPrematureExit
  };
})(typeof window !== 'undefined' ? window : globalThis);

