/**
 * Black Swan Terminal - Crypto Market Intelligence, Order Book & Risk Engine
 * Order book is strictly derived from actual open LIMIT orders in MarketState
 * combined with deterministic, liquidity-scaled reference depth around market price
 * (never randomized on re-render). Analytics & Recent Trades strictly reflect
 * actual simulation history and executed transactions.
 */
(function (global) {
  'use strict';

  const { state, round2, createSeededRng, getCryptoCoin, getAllCryptoCoins } = global.MarketState;

  function roundQty(val, decimals) {
    const f = Math.pow(10, decimals || 4);
    return Math.round((Number(val || 0) + Number.EPSILON) * f) / f;
  }

  function hashStr(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function roundPriceStep(price, step) {
    const s = Math.max(0.01, step);
    return round2(Math.round(price / s) * s);
  }

  function getDefaultTickStep(coin) {
    const p = coin.currentPrice || coin.openingPrice || 100;
    if (p >= 1000000) return 100;
    if (p >= 100000) return 10;
    if (p >= 10000) return 1;
    if (p >= 500) return 0.5;
    if (p >= 50) return 0.1;
    return 0.05;
  }

  /**
   * Build deterministic order book + depth ladders for a cryptocurrency.
   * Integrates actual open participant LIMIT orders from state.openOrders.
   */
  function getOrderBook(symbolOrPair, opts) {
    const coin = getCryptoCoin(symbolOrPair);
    if (!coin) return null;

    const options = opts || {};
    const aggMult = Math.max(1, Number(options.aggStep || (state.ui && state.ui.cryptoBookAggStep) || 1));
    const levels = Math.max(4, Math.min(12, Number(options.levels || 7)));
    const mid = Math.max(0.01, coin.currentPrice);
    const liqFactor = Math.max(0.15, Number(coin.liquidityFactor || 1) * Number(state.cryptoLiquidityFactor || 1));
    const tickStep = round2(Math.max(0.01, getDefaultTickStep(coin) * aggMult));
    const halfSpread = Math.max(tickStep * 0.5, round2(mid * ((coin.baseSpreadBps || 6) / 10000) / liqFactor));
    const baseBestAsk = Math.max(0.01, round2(mid + halfSpread));
    const baseBestBid = Math.max(0.01, round2(Math.min(baseBestAsk - 0.01, mid - halfSpread)));

    const rng = createSeededRng(
      hashStr(`${coin.symbol}|${coin.currentPrice.toFixed(2)}|${state.tickCount || 0}|${liqFactor.toFixed(2)}|${aggMult}`)
    );

    const tierQty = (coin.bookTierSize || 1) * liqFactor * Math.sqrt(aggMult);
    const askMap = new Map();
    const bidMap = new Map();

    // Baseline simulated exchange liquidity levels (deterministic per tick/price)
    for (let i = 0; i < levels; i++) {
      const askPx = roundPriceStep(baseBestAsk + i * tickStep, tickStep);
      const safeAskPx = Math.max(baseBestAsk, askPx);
      const askLiq = roundQty(tierQty * (0.45 + rng() * 1.4) * (1 + i * 0.22), coin.qtyDecimals || 4);
      const prevA = askMap.get(safeAskPx) || { price: safeAskPx, liquidityQty: 0, participantQty: 0, orderIds: [] };
      prevA.liquidityQty = roundQty(prevA.liquidityQty + askLiq, coin.qtyDecimals || 4);
      askMap.set(safeAskPx, prevA);

      const bidPx = Math.max(0.01, roundPriceStep(baseBestBid - i * tickStep, tickStep));
      const safeBidPx = Math.max(0.01, Math.min(baseBestBid, bidPx));
      const bidLiq = roundQty(tierQty * (0.45 + rng() * 1.4) * (1 + i * 0.22), coin.qtyDecimals || 4);
      const prevB = bidMap.get(safeBidPx) || { price: safeBidPx, liquidityQty: 0, participantQty: 0, orderIds: [] };
      prevB.liquidityQty = roundQty(prevB.liquidityQty + bidLiq, coin.qtyDecimals || 4);
      bidMap.set(safeBidPx, prevB);
    }

    // Merge real open participant LIMIT orders into the live order book
    const participantOrders = (state.openOrders || []).filter(
      (o) => o.status === 'OPEN' && o.ticker === coin.symbol
    );

    participantOrders.forEach((o) => {
      const px = aggMult > 1 ? roundPriceStep(o.limitPrice, tickStep) : round2(o.limitPrice);
      const map = o.side === 'SELL' ? askMap : bidMap;
      const rec = map.get(px) || { price: px, liquidityQty: 0, participantQty: 0, orderIds: [] };
      rec.participantQty = roundQty(rec.participantQty + Number(o.quantity || 0), coin.qtyDecimals || 4);
      rec.orderIds.push(o.id);
      map.set(px, rec);
    });

    const keepWithParticipant = (sorted) => {
      const top = sorted.slice(0, levels);
      const extra = sorted.slice(levels).filter((r) => r.participantQty > 0);
      return extra.length ? top.slice(0, Math.max(1, levels - extra.length)).concat(extra) : top;
    };
    const asksAsc = keepWithParticipant(Array.from(askMap.values()).sort((a, b) => a.price - b.price));
    let askCum = 0;
    asksAsc.forEach((row) => {
      row.qty = roundQty(row.liquidityQty + row.participantQty, coin.qtyDecimals || 4);
      askCum = roundQty(askCum + row.qty, coin.qtyDecimals || 4);
      row.cumQty = askCum;
      row.hasParticipantOrder = row.participantQty > 0;
    });

    const bidsDesc = keepWithParticipant(Array.from(bidMap.values()).sort((a, b) => b.price - a.price));
    let bidCum = 0;
    bidsDesc.forEach((row) => {
      row.qty = roundQty(row.liquidityQty + row.participantQty, coin.qtyDecimals || 4);
      bidCum = roundQty(bidCum + row.qty, coin.qtyDecimals || 4);
      row.cumQty = bidCum;
      row.hasParticipantOrder = row.participantQty > 0;
    });

    const maxCum = Math.max(askCum, bidCum, 0.0001);
    asksAsc.forEach((r) => { r.depthPct = round2((r.cumQty / maxCum) * 100); });
    bidsDesc.forEach((r) => { r.depthPct = round2((r.cumQty / maxCum) * 100); });

    const topAsk = asksAsc.length ? asksAsc[0].price : baseBestAsk;
    const topBid = bidsDesc.length ? bidsDesc[0].price : baseBestBid;
    const spread = round2(Math.max(0, topAsk - topBid));
    const spreadPct = mid > 0 ? round2((spread / mid) * 100) : 0;
    const totalDepthQty = roundQty(askCum + bidCum, coin.qtyDecimals || 4);
    const bidRatioPct = totalDepthQty > 0 ? round2((bidCum / totalDepthQty) * 100) : 50;
    const askRatioPct = totalDepthQty > 0 ? round2(100 - bidRatioPct) : 50;

    return {
      symbol: coin.symbol,
      pair: coin.pair,
      midPrice: mid,
      tickStep,
      aggStep: aggMult,
      bestBid: topBid,
      bestAsk: topAsk,
      spread,
      spreadPct,
      totalAskQty: askCum,
      totalBidQty: bidCum,
      bidRatioPct,
      askRatioPct,
      asksAsc,
      asksLadder: [...asksAsc].reverse(),
      bids: bidsDesc,
      asksDepth: asksAsc.map((r) => ({ price: r.price, cumQty: r.cumQty, qty: r.qty })),
      bidsDepth: bidsDesc.map((r) => ({ price: r.price, cumQty: r.cumQty, qty: r.qty })),
      openOrdersCount: participantOrders.length,
      participantOrders
    };
  }

  function syncCoinBook(symbolOrPair) {
    const coin = getCryptoCoin(symbolOrPair);
    if (!coin) return null;
    const book = getOrderBook(coin.symbol, { aggStep: 1 });
    if (book) {
      coin.bestBid = book.bestBid;
      coin.bestAsk = book.bestAsk;
      coin.spread = book.spread;
      coin.spreadPct = book.spreadPct;
    }
    return book;
  }

  function getRecentTrades(symbolOrPair, limit = 30) {
    const coin = getCryptoCoin(symbolOrPair);
    if (!coin) return [];
    return (state.transactions || [])
      .filter((t) => t.assetType === 'CRYPTO' && (t.ticker === coin.symbol || t.symbol === coin.symbol))
      .slice(0, limit);
  }

  function getCryptoCandles(symbolOrPair, timeframe) {
    const coin = getCryptoCoin(symbolOrPair);
    if (!coin || !Array.isArray(coin.history)) return [];
    const raw = coin.history;
    const tf = String(timeframe || 'Full Event');
    const bucketSizes = {
      '1m': 1,
      '5m': 3,
      '15m': 6,
      '1h': 15,
      '4h': 30,
      '1d': 1,
      'Full Event': 1
    };
    const bSize = bucketSizes[tf] || 1;
    if (bSize <= 1 || raw.length <= bSize) {
      return raw;
    }
    const grouped = [];
    for (let i = 0; i < raw.length; i += bSize) {
      const slice = raw.slice(i, i + bSize);
      const first = slice[0];
      const last = slice[slice.length - 1];
      let hi = -Infinity;
      let lo = Infinity;
      let vol = 0;
      let evtId = null;
      slice.forEach((c) => {
        if (c.high > hi) hi = c.high;
        if (c.low < lo) lo = c.low;
        vol += Number(c.volume || 0);
        if (c.eventId && c.eventId !== 'EVENT_OPEN') evtId = c.eventId;
      });
      grouped.push({
        time: last.time,
        open: first.open,
        high: hi,
        low: lo,
        close: last.close,
        volume: roundQty(vol, coin.qtyDecimals || 4),
        eventId: evtId
      });
    }
    return grouped;
  }

  function calcReturns(candles) {
    const rets = [];
    for (let i = 1; i < candles.length; i++) {
      const prev = candles[i - 1].close;
      const cur = candles[i].close;
      if (prev > 0) rets.push((cur - prev) / prev);
    }
    return rets;
  }

  function calcCorrelation(xs, ys) {
    const n = Math.min(xs.length, ys.length);
    if (n < 3) return null;
    const a = xs.slice(-n);
    const b = ys.slice(-n);
    const meanA = a.reduce((s, v) => s + v, 0) / n;
    const meanB = b.reduce((s, v) => s + v, 0) / n;
    let num = 0;
    let denA = 0;
    let denB = 0;
    for (let i = 0; i < n; i++) {
      const da = a[i] - meanA;
      const db = b[i] - meanB;
      num += da * db;
      denA += da * da;
      denB += db * db;
    }
    const denom = Math.sqrt(denA * denB);
    if (!denom) return null;
    return round2(num / denom);
  }

  function getCoinAnalytics(symbolOrPair) {
    const coin = getCryptoCoin(symbolOrPair);
    if (!coin) return null;
    const hist = Array.isArray(coin.history) ? coin.history : [];
    const rets = calcReturns(hist);

    let observedVolPct = null;
    if (rets.length >= 2) {
      const mean = rets.reduce((s, r) => s + r, 0) / rets.length;
      const variance = rets.reduce((s, r) => s + Math.pow(r - mean, 2), 0) / (rets.length - 1);
      observedVolPct = round2(Math.sqrt(variance) * 100);
    }

    let runningPeak = hist.length ? hist[0].close : coin.openingPrice;
    let maxDrawdownPct = 0;
    hist.forEach((c) => {
      if (c.high > runningPeak) runningPeak = c.high;
      if (runningPeak > 0) {
        const dd = ((c.low - runningPeak) / runningPeak) * 100;
        if (dd < maxDrawdownPct) maxDrawdownPct = dd;
      }
    });

    const btc = getCryptoCoin('BTC');
    let observedBtcCorr = coin.symbol === 'BTC' ? 1.0 : null;
    if (coin.symbol !== 'BTC' && btc && Array.isArray(btc.history)) {
      observedBtcCorr = calcCorrelation(rets, calcReturns(btc.history));
    }

    const relVsBtcPct = btc ? round2((coin.pctChange || 0) - (btc.pctChange || 0)) : 0;

    return {
      symbol: coin.symbol,
      pair: coin.pair,
      marketCap: round2(coin.currentPrice * (coin.circulatingSupply || 0)),
      circulatingSupply: coin.circulatingSupply,
      maxSupply: coin.maxSupply,
      volume: roundQty(coin.volume || 0, coin.qtyDecimals || 4),
      eventReturnPct: round2(coin.pctChange || 0),
      baselineVolatilityPct: round2((coin.volatilityFactor || 0) * 100),
      observedVolatilityPct: observedVolPct,
      maxDrawdownPct: round2(maxDrawdownPct),
      modelBtcBeta: round2(coin.btcCorrelation || 0),
      observedBtcCorr,
      relVsBtcPct,
      candlesCount: hist.length
    };
  }

  function getTeamCoinRisk(symbolOrPair) {
    const coin = getCryptoCoin(symbolOrPair);
    if (!coin) return null;
    const summary = global.PortfolioEngine ? global.PortfolioEngine.getPortfolioSummary() : {
      totalPortfolioValue: 1000000,
      cryptoMarketValue: 0,
      holdings: []
    };
    const holding = (summary.holdings || []).find((h) => h.ticker === coin.symbol) || null;
    const mv = holding ? round2(holding.marketValue) : 0;
    const costBasis = holding ? round2(holding.costBasis) : 0;
    const unrealizedPnL = holding ? round2(holding.unrealizedPnL) : 0;
    const realizedPnL = round2((state.portfolio && state.portfolio.realizedByTicker && state.portfolio.realizedByTicker[coin.symbol]) || 0);
    const totalVal = Math.max(1, summary.totalPortfolioValue || 1);
    const cryptoTotal = summary.cryptoMarketValue || 0;
    const portfolioWeightPct = round2((mv / totalVal) * 100);
    const cryptoSharePct = cryptoTotal > 0 ? round2((mv / cryptoTotal) * 100) : 0;
    const drawdownFromPeakPct = coin.peakPrice > 0
      ? round2(((coin.currentPrice - coin.peakPrice) / coin.peakPrice) * 100)
      : 0;

    let concentrationRisk = 'None';
    if (portfolioWeightPct >= 35) concentrationRisk = 'Critical';
    else if (portfolioWeightPct >= 20) concentrationRisk = 'High';
    else if (portfolioWeightPct >= 8) concentrationRisk = 'Moderate';
    else if (portfolioWeightPct > 0) concentrationRisk = 'Low';

    return {
      symbol: coin.symbol,
      heldQty: holding ? holding.quantity : 0,
      avgBuyPrice: holding ? holding.avgBuyPrice : 0,
      marketValue: mv,
      costBasis,
      unrealizedPnL,
      realizedPnL,
      portfolioWeightPct,
      cryptoSharePct,
      drawdownFromPeakPct,
      concentrationRisk
    };
  }

  function getCryptoMarketSummary() {
    const coins = getAllCryptoCoins();
    const totalMarketCap = round2(coins.reduce((s, c) => s + (c.marketCap || 0), 0));
    const gainers = coins.filter((c) => (c.pctChange || 0) > 0).length;
    const losers = coins.filter((c) => (c.pctChange || 0) < 0).length;
    const btc = getCryptoCoin('BTC');
    const btcDominancePct = totalMarketCap > 0 && btc ? round2(((btc.marketCap || 0) / totalMarketCap) * 100) : 0;
    return {
      count: coins.length,
      totalMarketCap,
      btcDominancePct,
      gainers,
      losers,
      unchanged: coins.length - gainers - losers
    };
  }

  global.CryptoEngine = {
    roundQty,
    getOrderBook,
    syncCoinBook,
    getRecentTrades,
    getCryptoCandles,
    getCoinAnalytics,
    getTeamCoinRisk,
    getCryptoMarketSummary
  };
})(typeof window !== 'undefined' ? window : globalThis);
