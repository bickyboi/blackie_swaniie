/**
 * Black Swan Terminal - ETF NAV, Premium/Discount & Basket Attribution Engine
 * Derives NAV from underlying platform assets, maintains market price with
 * bounded premium/discount, and computes constituent NAV contributions.
 */
(function (global) {
  'use strict';

  const { round2, round4 } = global.MarketUtils;
  const { state, createSeededRng, getInstrument, notify } = global.MarketState;

  function getEtf(idOrTicker) {
    const key = String(idOrTicker || '').toUpperCase();
    return (state.etfs && state.etfs[key]) || null;
  }

  function getAllEtfs() {
    return (state.etfOrder || []).map((id) => state.etfs[id]).filter(Boolean);
  }

  function getUnderlyingVal(ticker) {
    if (global.MutualFundsEngine && typeof global.MutualFundsEngine.getUnderlyingInrValue === 'function') {
      return global.MutualFundsEngine.getUnderlyingInrValue(ticker);
    }
    const inst = getInstrument(ticker);
    return { valueInr: inst ? inst.currentPrice : 100, frozen: Boolean(inst && inst.frozen) };
  }

  function runEtfsTick(options) {
    const opts = options || {};
    const nowMs = opts.timestamp || Date.now();
    const rng = opts.seed !== undefined ? createSeededRng(opts.seed) : Math.random;
    if (!state.etfUnderlyingSnapshots) state.etfUnderlyingSnapshots = {};
    const nextSnaps = {};
    const marketSuspended = state.marketStatus === 'FROZEN' || state.marketStatus === 'CLOSED';

    getAllEtfs().forEach((etf) => {
      if (etf.frozen || etf.valuationDelayed) return;

      let basketRet = 0;
      const contributions = [];
      (etf.basket || []).forEach((item) => {
        const w = (item.weightPct || 0) / 100;
        const cur = getUnderlyingVal(item.ticker);
        const prev = state.etfUnderlyingSnapshots[item.ticker];
        nextSnaps[item.ticker] = cur.valueInr;
        const assetRet = (!marketSuspended && !cur.frozen && prev > 0) ? (cur.valueInr - prev) / prev : 0;
        const contribPct = round4(w * assetRet * 100);
        basketRet += w * assetRet;
        contributions.push({
          ticker: item.ticker,
          weightPct: item.weightPct,
          currentPrice: cur.valueInr,
          contributionPct: contribPct
        });
      });

      const prevNav = etf.nav;
      const newNav = Math.max(1, round2(prevNav * (1 + basketRet)));
      const premDrift = opts.noNoise ? 0 : (rng() - 0.5) * 0.35;
      etf.premiumDiscountPct = round2(Math.max(-2.5, Math.min(2.5, (etf.premiumDiscountPct || 0) + premDrift)));
      const newPrice = Math.max(1, round2(newNav * (1 + etf.premiumDiscountPct / 100)));

      etf.previousClose = etf.currentPrice;
      etf.nav = newNav;
      etf.currentPrice = newPrice;
      etf.absChange = round2(newPrice - etf.openingPrice);
      etf.pctChange = etf.openingPrice > 0 ? round2(((newPrice - etf.openingPrice) / etf.openingPrice) * 100) : 0;
      etf.navReturnPct = etf.openingPrice > 0 ? round2(((newNav - etf.openingPrice) / etf.openingPrice) * 100) : 0;
      etf.dayHigh = Math.max(etf.dayHigh || newPrice, newPrice);
      etf.dayLow = Math.min(etf.dayLow || newPrice, newPrice);
      etf.volume = Math.round((etf.volume || 25000) + (opts.noNoise ? 0 : 1200 + rng() * 3500));
      etf.lastContributions = contributions;
      if (Array.isArray(etf.premiumHistory)) {
        etf.premiumHistory.push({ time: nowMs, premiumPct: etf.premiumDiscountPct });
        if (etf.premiumHistory.length > 120) etf.premiumHistory.shift();
      }
      if (Array.isArray(etf.history)) {
        etf.history.push({
          time: nowMs,
          open: etf.previousClose,
          high: Math.max(etf.previousClose, newPrice),
          low: Math.min(etf.previousClose, newPrice),
          close: newPrice,
          nav: newNav,
          volume: Math.round(etf.volume * 0.05)
        });
        if (etf.history.length > 240) etf.history.shift();
      }
    });

    Object.assign(state.etfUnderlyingSnapshots, nextSnaps);
  }

  global.EtfEngine = {
    getEtf,
    getAllEtfs,
    getUnderlyingVal,
    runEtfsTick
  };
})(typeof window !== 'undefined' ? window : globalThis);
