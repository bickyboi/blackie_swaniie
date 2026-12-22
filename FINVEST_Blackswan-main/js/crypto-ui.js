/**
 * Black Swan Terminal - Crypto Markets Landing & Dedicated 3-Column Crypto Trading Terminal
 * Connects strictly to CryptoData, CryptoEngine, MarketState, TradingEngine, and PortfolioEngine.
 */
(function (global) {
  'use strict';

  const { CRYPTO_TIERS } = global.CryptoData || { CRYPTO_TIERS: [] };
  const { state, round2, getCryptoCoin, getAllCryptoCoins, notify } = global.MarketState;
  const { esc, fmtINR, fmtSignedINR, fmtSignedPct } = global.MarketUtils;
  const CryptoEng = global.CryptoEngine;
  const { renderCard, resolveTone } = global.CardUI;

  let cryptoChart = null;
  const cryptoForm = {
    side: 'BUY',
    orderType: 'MARKET',
    qty: '0.01',
    limitPrice: ''
  };

  function fmtCoinPrice(val) {
    const n = Number(val || 0);
    return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  function fmtCoinQty(qty, dec) {
    const n = Number(qty || 0);
    const d = Math.min(4, Math.max(0, Number(dec || 4)));
    return n.toLocaleString('en-IN', { minimumFractionDigits: d > 2 ? 2 : 0, maximumFractionDigits: d });
  }

  function fmtLargeSupply(val) {
    if (val === null || val === undefined) return 'Not Applicable';
    const n = Number(val);
    if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
    if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
    return n.toLocaleString('en-IN');
  }

  function fmtCompactCap(val) {
    const n = Number(val || 0);
    if (n >= 1e12) return `₹${(n / 1e12).toFixed(2)}T`;
    if (n >= 1e7) return `₹${(n / 1e7).toFixed(2)} Cr`;
    if (n >= 1e5) return `₹${(n / 1e5).toFixed(2)} L`;
    return fmtINR(n);
  }

  function isWatched(symbol) {
    return Array.isArray(state.watchlist) && state.watchlist.includes(symbol);
  }

  function formatOhlcHtml(coin, payload) {
    if (!coin || !payload || !payload.candle) return '';
    const c = payload.candle;
    const chg = round2(c.close - c.open);
    const chgPct = c.open > 0 ? round2((chg / c.open) * 100) : 0;
    const bullCls = chg >= 0 ? 'text-tertiary' : 'text-error';
    const indParts = [];
    if (payload.ma5 !== null && payload.ma5 !== undefined) indParts.push(`<span class="text-[#f59e0b]">MA5 <span class="font-num">${fmtCoinPrice(payload.ma5)}</span></span>`);
    if (payload.ma10 !== null && payload.ma10 !== undefined) indParts.push(`<span class="text-[#a855f7]">MA10 <span class="font-num">${fmtCoinPrice(payload.ma10)}</span></span>`);
    if (payload.ma20 !== null && payload.ma20 !== undefined) indParts.push(`<span class="text-primary">MA20 <span class="font-num">${fmtCoinPrice(payload.ma20)}</span></span>`);
    if (payload.ema !== null && payload.ema !== undefined) indParts.push(`<span class="text-[#38bdf8]">EMA12 <span class="font-num">${fmtCoinPrice(payload.ema)}</span></span>`);

    return `
      <span class="font-bold text-white">${esc(coin.pair)}</span>
      <span class="font-num text-on-surface-variant">${esc(payload.timeStr)}</span>
      <span class="text-on-surface-variant">O <strong class="font-num ${bullCls}">${fmtCoinPrice(c.open)}</strong></span>
      <span class="text-on-surface-variant">H <strong class="font-num ${bullCls}">${fmtCoinPrice(c.high)}</strong></span>
      <span class="text-on-surface-variant">L <strong class="font-num ${bullCls}">${fmtCoinPrice(c.low)}</strong></span>
      <span class="text-on-surface-variant">C <strong class="font-num ${bullCls}">${fmtCoinPrice(c.close)}</strong></span>
      <span class="font-num font-bold ${bullCls}">${chg >= 0 ? '+' : ''}${fmtCoinPrice(chg).replace('₹', '₹')} (${fmtSignedPct(chgPct)})</span>
      ${indParts.length ? `<span class="flex items-center gap-2 ml-2">${indParts.join('')}</span>` : ''}
      ${payload.totalBars <= 1 ? (global.BadgeUI ? global.BadgeUI.render({ label: 'Event Start · Live Candles Append Per Tick', variant: 'sim', size: 'xs', icon: 'schedule', className: 'ml-auto' }) : '<span class="ml-auto bs-badge bs-badge--xs bs-badge--sim">Event Start · Live Candles Append Per Tick</span>') : ''}
    `;
  }

  function buildDepthSvg(book, coin) {
    if (!book) return '';
    const bids = [...(book.bidsDepth || [])].sort((a, b) => a.price - b.price);
    const asks = [...(book.asksDepth || [])].sort((a, b) => a.price - b.price);
    const allPts = [...bids, ...asks];
    if (allPts.length < 2) {
      return '<div class="py-10 text-center text-[11px] text-on-surface-variant">Depth unavailable</div>';
    }
    const minP = allPts[0].price;
    const maxP = allPts[allPts.length - 1].price;
    const pSpan = maxP - minP || 1;
    const maxCum = Math.max(...allPts.map((x) => x.cumQty), 0.0001);
    const w = 260;
    const h = 150;
    const padL = 6;
    const padR = 6;
    const padT = 10;
    const padB = 22;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const toX = (p) => padL + ((p - minP) / pSpan) * pw;
    const toY = (q) => padT + ph - (q / maxCum) * ph;

    // Stepped cumulative bid area (descending from left outward toward mid)
    const bidLine = bids.map((b, i) => `${i === 0 ? 'M' : 'L'}${toX(b.price).toFixed(1)},${toY(b.cumQty).toFixed(1)}`).join(' ');
    const bidArea = bids.length
      ? `${bidLine} L${toX(bids[bids.length - 1].price).toFixed(1)},${(padT + ph).toFixed(1)} L${toX(bids[0].price).toFixed(1)},${(padT + ph).toFixed(1)} Z`
      : '';

    const askLine = asks.map((a, i) => `${i === 0 ? 'M' : 'L'}${toX(a.price).toFixed(1)},${toY(a.cumQty).toFixed(1)}`).join(' ');
    const askArea = asks.length
      ? `${askLine} L${toX(asks[asks.length - 1].price).toFixed(1)},${(padT + ph).toFixed(1)} L${toX(asks[0].price).toFixed(1)},${(padT + ph).toFixed(1)} Z`
      : '';

    const midX = toX(book.midPrice);
    return `
      <div class="p-2 flex flex-col gap-1.5">
        <svg viewBox="0 0 ${w} ${h}" class="w-full h-36 bg-[#060708] border border-outline rounded">
          <defs>
            <linearGradient id="cryptoBidGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#00e676" stop-opacity="0.35"/>
              <stop offset="100%" stop-color="#00e676" stop-opacity="0.04"/>
            </linearGradient>
            <linearGradient id="cryptoAskGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#ff3d57" stop-opacity="0.35"/>
              <stop offset="100%" stop-color="#ff3d57" stop-opacity="0.04"/>
            </linearGradient>
          </defs>
          ${bidArea ? `<path d="${bidArea}" fill="url(#cryptoBidGrad)"/><path d="${bidLine}" fill="none" stroke="#00e676" stroke-width="1.6"/>` : ''}
          ${askArea ? `<path d="${askArea}" fill="url(#cryptoAskGrad)"/><path d="${askLine}" fill="none" stroke="#ff3d57" stroke-width="1.6"/>` : ''}
          <line x1="${midX.toFixed(1)}" y1="${padT}" x2="${midX.toFixed(1)}" y2="${padT + ph}" stroke="#00e5ff" stroke-dasharray="3 3" stroke-width="1"/>
          <text x="${padL + 2}" y="${h - 6}" fill="#00e676" font-family="'IBM Plex Mono', monospace" font-size="9">${fmtCoinPrice(minP)}</text>
          <text x="${midX.toFixed(1)}" y="${h - 6}" text-anchor="middle" fill="#00e5ff" font-family="'IBM Plex Mono', monospace" font-size="9">Mid ${fmtCoinPrice(book.midPrice)}</text>
          <text x="${w - padR - 2}" y="${h - 6}" text-anchor="end" fill="#ff3d57" font-family="'IBM Plex Mono', monospace" font-size="9">${fmtCoinPrice(maxP)}</text>
        </svg>
        <div class="grid grid-cols-2 gap-2 text-[10px] bg-[#060708] border border-outline rounded p-2">
          <div><span class="text-on-surface-variant block">CUMULATIVE BID DEPTH</span><strong class="font-num text-tertiary">${fmtCoinQty(book.totalBidQty, coin.qtyDecimals)} ${esc(coin.symbol)}</strong></div>
          <div class="text-right"><span class="text-on-surface-variant block">CUMULATIVE ASK DEPTH</span><strong class="font-num text-error">${fmtCoinQty(book.totalAskQty, coin.qtyDecimals)} ${esc(coin.symbol)}</strong></div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // CRYPTO MARKETS LANDING PAGE (Inside Markets -> Crypto)
  // =========================================================================
  function renderCryptoMarketSection() {
    const coins = getAllCryptoCoins();
    const summary = CryptoEng ? CryptoEng.getCryptoMarketSummary() : { count: coins.length, totalMarketCap: 0, btcDominancePct: 0, gainers: 0, losers: 0 };
    const tierFilter = state.ui.cryptoTierFilter || 'All';
    const searchQ = (state.ui.cryptoSearch || '').trim().toLowerCase();
    const sortBy = state.ui.cryptoSort || 'default';

    let list = coins.filter((c) => {
      if (tierFilter === 'Gainers') return (c.pctChange || 0) > 0;
      if (tierFilter === 'Losers') return (c.pctChange || 0) < 0;
      if (tierFilter !== 'All' && c.tier !== tierFilter) return false;
      if (searchQ && !c.symbol.toLowerCase().includes(searchQ) && !c.name.toLowerCase().includes(searchQ) && !c.tier.toLowerCase().includes(searchQ)) return false;
      return true;
    });

    if (sortBy === 'gainers') list = [...list].sort((a, b) => (b.pctChange || 0) - (a.pctChange || 0));
    else if (sortBy === 'losers') list = [...list].sort((a, b) => (a.pctChange || 0) - (b.pctChange || 0));
    else if (sortBy === 'price-desc') list = [...list].sort((a, b) => b.currentPrice - a.currentPrice);
    else if (sortBy === 'cap-desc') list = [...list].sort((a, b) => (b.marketCap || 0) - (a.marketCap || 0));
    else if (sortBy === 'vol-desc') list = [...list].sort((a, b) => (b.volume || 0) - (a.volume || 0));

    const sortedRet = [...coins].sort((a, b) => (b.pctChange || 0) - (a.pctChange || 0));
    const topGainer = sortedRet[0];
    const topLoser = sortedRet[sortedRet.length - 1];
    const btc = getCryptoCoin('BTC');

    return `
      <div class="flex flex-col gap-3">
        <!-- Market Header Strip -->
        <div class="terminal-panel p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div class="flex items-center gap-2">
              ${global.BadgeUI ? global.BadgeUI.render({ label: 'Spot INR Crypto Desk', variant: 'info', size: 'xs', dot: true }) : '<span class="bs-badge bs-badge--xs bs-badge--info">Spot INR Crypto Desk</span>'}
              <h2 class="text-[15px] font-bold text-white">CRYPTOCURRENCY MARKETS (<span class="font-num">${coins.length}</span> COINS)</h2>
            </div>
            <p class="text-[11px] text-on-surface-variant mt-0.5">Select any cryptocurrency to open its dedicated multi-panel Trading Terminal with live Order Book, Depth &amp; Candlestick chart.</p>
          </div>
          <div class="flex flex-wrap items-center gap-4 text-[11px]">
            <div><span class="text-on-surface-variant block text-[9px]">TOTAL CRYPTO MKT CAP</span><strong class="font-num text-white">${fmtCompactCap(summary.totalMarketCap)}</strong></div>
            <div><span class="text-on-surface-variant block text-[9px]">BTC DOMINANCE</span><strong class="font-num text-secondary">${summary.btcDominancePct.toFixed(1)}%</strong></div>
            <div><span class="text-on-surface-variant block text-[9px]">BREADTH</span><strong class="font-num"><span class="text-tertiary">${summary.gainers}↑</span> / <span class="text-error">${summary.losers}↓</span></strong></div>
          </div>
        </div>

        <!-- Gainer / Loser / Leader Spotlight -->
        <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          ${btc ? renderCard({
            variant: 'asset',
            tone: resolveTone(btc.pctChange),
            onclick: "openCryptoTerminal('BTC')",
            logoHtml: global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: 'BTC', name: btc.name, assetType: 'CRYPTO', size: 30 }) : '',
            label: `MARKET LEADER • ${btc.pair}`,
            badgeHtml: '<span class="bs-pill is-cyan">DOMINANT</span>',
            value: fmtCoinPrice(btc.currentPrice),
            valueSizeClass: 'text-[19px] font-bold',
            subHtml: `<span class="flex items-center justify-between w-full"><span>${esc(btc.name)}</span><span class="font-num font-semibold ${btc.pctChange >= 0 ? 'text-[#6ec498]' : 'text-[#df838d]'}">${fmtSignedPct(btc.pctChange)}</span></span>`
          }) : ''}
          ${topGainer ? renderCard({
            variant: 'perf',
            tone: 'positive',
            onclick: `openCryptoTerminal('${topGainer.symbol}')`,
            logoHtml: global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: topGainer.symbol, name: topGainer.name, assetType: 'CRYPTO', size: 30 }) : '',
            label: `TOP GAINER • ${topGainer.pair}`,
            badgeHtml: '<span class="bs-pill is-positive">▲ LEADER</span>',
            value: fmtSignedPct(topGainer.pctChange),
            valueSizeClass: 'text-[22px] font-bold',
            subHtml: `<span class="flex items-center justify-between w-full"><span>${esc(topGainer.name)}</span><span class="font-num text-[#f1f3f5] font-semibold">${fmtCoinPrice(topGainer.currentPrice)}</span></span>`
          }) : ''}
          ${topLoser ? renderCard({
            variant: 'perf',
            tone: 'negative',
            onclick: `openCryptoTerminal('${topLoser.symbol}')`,
            logoHtml: global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: topLoser.symbol, name: topLoser.name, assetType: 'CRYPTO', size: 30 }) : '',
            label: `TOP LOSER • ${topLoser.pair}`,
            badgeHtml: '<span class="bs-pill is-negative">▼ LAGGARD</span>',
            value: fmtSignedPct(topLoser.pctChange),
            valueSizeClass: 'text-[22px] font-bold',
            subHtml: `<span class="flex items-center justify-between w-full"><span>${esc(topLoser.name)}</span><span class="font-num text-[#f1f3f5] font-semibold">${fmtCoinPrice(topLoser.currentPrice)}</span></span>`
          }) : ''}
        </div>

        <!-- Filters Toolbar -->
        <div class="terminal-panel p-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div class="flex flex-wrap items-center gap-1.5">
            ${['All', ...CRYPTO_TIERS, 'Gainers', 'Losers'].map((t) => {
              const act = tierFilter === t;
              return `<button onclick="setCryptoTierFilter('${esc(t)}')" class="px-2.5 py-1 rounded border cursor-pointer ${act ? 'bg-[#192f37] border-[#4b8a98] text-[#dff2f6] font-semibold' : 'bg-[#060708] text-on-surface-variant border-outline hover:text-white'}">${esc(t)}</button>`;
            }).join('')}
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <input type="text" value="${esc(state.ui.cryptoSearch || '')}" oninput="setCryptoSearch(this.value)" placeholder="Search coin or symbol..." class="bg-[#060708] border border-outline focus:border-[#4c8f9c] rounded px-2.5 py-1 text-white outline-none w-44"/>
            <select onchange="setCryptoSort(this.value)" class="bg-[#060708] border border-outline rounded px-2 py-1 text-white outline-none cursor-pointer">
              <option value="default" ${sortBy === 'default' ? 'selected' : ''}>Sort: Market Order</option>
              <option value="gainers" ${sortBy === 'gainers' ? 'selected' : ''}>Top Gainers</option>
              <option value="losers" ${sortBy === 'losers' ? 'selected' : ''}>Top Losers</option>
              <option value="price-desc" ${sortBy === 'price-desc' ? 'selected' : ''}>Price High → Low</option>
              <option value="cap-desc" ${sortBy === 'cap-desc' ? 'selected' : ''}>Market Cap</option>
              <option value="vol-desc" ${sortBy === 'vol-desc' ? 'selected' : ''}>Volume</option>
            </select>
            ${global.CardUI && global.CardUI.renderViewModeToggle ? global.CardUI.renderViewModeToggle(state.ui.cryptoViewMode || 'cards', 'setCryptoViewMode') : ''}
          </div>
        </div>

        <!-- 10-Coin Market Showcase (Cards or Table) -->
        <div class="terminal-panel overflow-hidden">
          <div class="panel-header justify-between">
            <span>SPOT INR CRYPTOCURRENCY MARKETS</span>
            <span class="text-[10px] text-on-surface-variant"><span class="font-num">${list.length}/${coins.length}</span> COINS • CLICK ANY COIN TO OPEN TERMINAL</span>
          </div>
          ${(state.ui.cryptoViewMode || 'cards') === 'cards' ? `
            <div class="p-3">
              <div class="bs-entity-grid bs-entity-grid--4">
                ${list.map((c) => {
                  const watched = isWatched(c.symbol);
                  const tierPill = c.tier ? `<span class="bs-ev-sector-pill">${esc(c.tier)}</span>` : '';
                  const hist = c.history;
                  return global.CardUI && global.CardUI.renderEntityCard ? global.CardUI.renderEntityCard({
                    assetType: 'CRYPTO',
                    logoAssetType: 'CRYPTO',
                    symbol: c.symbol,
                    name: c.name,
                    subtitle: c.networkRole,
                    history: hist,
                    onclick: `openCryptoTerminal('${c.symbol}')`,
                    idTagHtml: `<span class="text-[11px] font-num font-medium text-[#8b9aa8]">${esc(c.pair)}</span>`,
                    categoryBadgeHtml: tierPill,
                    price: fmtCoinPrice(c.currentPrice),
                    changeHtml: `${c.pctChange >= 0 ? '▲' : '▼'} ${fmtSignedPct(c.pctChange)}`,
                    metrics: [
                      { label: 'Bid / Ask', value: `${fmtCoinPrice(c.bestBid)} / ${fmtCoinPrice(c.bestAsk)}` },
                      { label: '24H Range', value: `${fmtCoinPrice(c.dayLow)} – ${fmtCoinPrice(c.dayHigh)}` },
                      { label: 'Volume', value: `${fmtCoinQty(c.volume, c.qtyDecimals)} ${c.symbol}` },
                      { label: 'Mkt Cap', value: fmtCompactCap(c.marketCap) }
                    ],
                    ctaLabel: 'Open Terminal',
                    footerRightHtml: `<button type="button" onclick="event.stopPropagation(); toggleWatchlist('${c.symbol}')" class="px-2.5 py-1 rounded bg-[#0b0f14]/85 backdrop-blur-sm border border-white/15 hover:border-[#6bc4d2]/50 text-[#dbe3ec] text-[10.5px] font-medium cursor-pointer">${watched ? '★ Watching' : '☆ Watch'}</button>`
                  }) : '';
                }).join('')}
              </div>
            </div>
          ` : `
          <div class="overflow-x-auto">
            <table class="w-full text-left text-[12px] whitespace-nowrap">
              <thead class="bg-[#15181e] text-[10px] text-on-surface-variant border-b border-outline uppercase">
                <tr>
                  <th class="py-2.5 px-3">Coin / Pair</th>
                  <th class="py-2.5 px-3">Tier</th>
                  <th class="py-2.5 px-3 text-right">Price (INR)</th>
                  <th class="py-2.5 px-3 text-right">Event Change</th>
                  <th class="py-2.5 px-3 text-right">Bid / Ask</th>
                  <th class="py-2.5 px-3 text-right">Session High / Low</th>
                  <th class="py-2.5 px-3 text-right">Volume</th>
                  <th class="py-2.5 px-3 text-right">Market Cap</th>
                  <th class="py-2.5 px-3 text-center">Terminal</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-outline">
                ${list.map((c) => {
                  const upCls = c.pctChange > 0 ? 'text-tertiary' : c.pctChange < 0 ? 'text-error' : 'text-on-surface-variant';
                  const watched = isWatched(c.symbol);
                  return `
                    <tr onclick="openCryptoTerminal('${c.symbol}')" class="hover:bg-[#15181e] cursor-pointer transition-colors">
                      <td class="py-2.5 px-3">
                        <div class="flex items-center gap-2.5">
                          <button onclick="event.stopPropagation(); toggleWatchlist('${c.symbol}')" title="Watchlist" class="text-[13px] cursor-pointer ${watched ? 'text-secondary' : 'text-on-surface-variant hover:text-white'}">${watched ? '★' : '☆'}</button>
                          ${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: c.symbol, name: c.name, assetType: 'CRYPTO', size: 26 }) : `<span class="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-black shrink-0" style="background:${c.color};">${esc(c.symbol.slice(0, 2))}</span>`}
                          <div>
                            <div class="font-bold text-white">${esc(c.name)} <span class="text-[#7ab6c4] text-[11px]">${esc(c.pair)}</span></div>
                            <div class="text-[10px] text-on-surface-variant">${esc(c.networkRole)}</div>
                          </div>
                        </div>
                      </td>
                      <td class="py-2.5 px-3">${global.BadgeUI ? global.BadgeUI.render({ label: c.tier, variant: 'neutral', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(c.tier)}</span>`}</td>
                      <td class="py-2.5 px-3 text-right font-num font-bold text-white">${fmtCoinPrice(c.currentPrice)}</td>
                      <td class="py-2.5 px-3 text-right font-num font-bold ${upCls}">${fmtSignedPct(c.pctChange)}</td>
                      <td class="py-2.5 px-3 text-right font-num text-[11px] text-on-surface-variant">${fmtCoinPrice(c.bestBid)} / ${fmtCoinPrice(c.bestAsk)}</td>
                      <td class="py-2.5 px-3 text-right font-num text-[11px] text-on-surface-variant">${fmtCoinPrice(c.dayHigh)} / ${fmtCoinPrice(c.dayLow)}</td>
                      <td class="py-2.5 px-3 text-right font-num text-white">${fmtCoinQty(c.volume, c.qtyDecimals)} ${esc(c.symbol)}</td>
                      <td class="py-2.5 px-3 text-right font-num text-on-surface-variant">${fmtCompactCap(c.marketCap)}</td>
                      <td class="py-2.5 px-3 text-center">
                        <button onclick="event.stopPropagation(); openCryptoTerminal('${c.symbol}')" class="bs-btn-accent py-1 px-2.5 text-[10px]">TRADE →</button>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
          `}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // INDIVIDUAL CRYPTO TRADING TERMINAL (#view-crypto-detail)
  // =========================================================================
  function getOrderPreview(coin) {
    if (!global.TradingEngine) return { valid: false, error: 'Engine unavailable', fee: 0, orderValue: 0, totalAmount: 0, freeCash: 0, availableShares: 0 };
    const req = {
      side: cryptoForm.side,
      ticker: coin.symbol,
      orderType: cryptoForm.orderType,
      quantity: Number(cryptoForm.qty),
      limitPrice: cryptoForm.orderType === 'LIMIT' ? Number(cryptoForm.limitPrice || coin.currentPrice) : undefined
    };
    return global.TradingEngine.validateAndPreviewOrder(req);
  }

  function buildOrderEntryHtml(coin) {
    const preview = getOrderPreview(coin);
    const isBuy = cryptoForm.side === 'BUY';
    const isLimit = cryptoForm.orderType === 'LIMIT';
    const held = preview.availableShares || 0;
    const freeCash = preview.freeCash || 0;
    const px = isLimit ? Number(cryptoForm.limitPrice || coin.currentPrice) : coin.currentPrice;

    return `
      <div id="crypto-order-entry" class="border-t border-outline bg-[#0b0e13] p-2.5 flex flex-col gap-2 shrink-0">
        <div class="flex items-center justify-between text-[10px]">
          <span class="font-bold text-white uppercase tracking-wide">SPOT ORDER · ${esc(coin.pair)}</span>
          <span class="text-on-surface-variant font-num">Fee <span class="text-secondary">0.10%</span></span>
        </div>

        <!-- BUY / SELL Toggle -->
        <div class="grid grid-cols-2 gap-1">
          <button type="button" onclick="setCryptoOrderSide('BUY')" class="py-1 rounded text-[11px] font-semibold cursor-pointer ${isBuy ? 'bg-[#173628] border border-[#3e8c66] text-[#8ce0b7]' : 'bg-[#060708] text-on-surface-variant border border-outline hover:text-white'}">BUY ${esc(coin.symbol)}</button>
          <button type="button" onclick="setCryptoOrderSide('SELL')" class="py-1 rounded text-[11px] font-semibold cursor-pointer ${!isBuy ? 'bg-[#38191f] border border-[#964955] text-[#f09ca5]' : 'bg-[#060708] text-on-surface-variant border border-outline hover:text-white'}">SELL ${esc(coin.symbol)}</button>
        </div>

        <!-- MARKET / LIMIT + Quick Presets -->
        <div class="flex items-center justify-between gap-1 text-[10px]">
          <div class="flex gap-1">
            <button type="button" onclick="setCryptoOrderType('MARKET')" class="px-2 py-0.5 rounded font-semibold cursor-pointer ${!isLimit ? 'bg-[#192f37] border border-[#4b8a98] text-[#dff2f6]' : 'bg-[#060708] text-on-surface-variant border border-outline'}">Market</button>
            <button type="button" onclick="setCryptoOrderType('LIMIT')" class="px-2 py-0.5 rounded font-semibold cursor-pointer ${isLimit ? 'bg-[#192f37] border border-[#4b8a98] text-[#dff2f6]' : 'bg-[#060708] text-on-surface-variant border border-outline'}">Limit</button>
          </div>
          <div class="flex gap-1">
            ${[0.25, 0.5, 1].map((frac) => `
              <button type="button" onclick="setCryptoOrderPct(${frac})" class="px-1.5 py-0.5 rounded bg-[#060708] hover:border-primary border border-outline text-on-surface-variant hover:text-white font-num cursor-pointer">${Math.round(frac * 100)}%</button>
            `).join('')}
          </div>
        </div>

        <!-- Inputs -->
        <div class="grid grid-cols-1 gap-1.5 text-[11px]">
          ${isLimit ? `
            <div class="flex items-center justify-between gap-2 bg-[#060708] border border-outline focus-within:border-primary rounded px-2 py-1">
              <span class="text-[10px] text-on-surface-variant shrink-0">Limit (₹)</span>
              <input id="crypto-limit-input" type="number" step="0.01" min="0.01" value="${esc(cryptoForm.limitPrice || coin.currentPrice.toFixed(2))}" oninput="updateCryptoLimitInput(this.value)" class="w-full bg-transparent text-right font-num font-bold text-white outline-none text-[11px]"/>
            </div>
          ` : ''}
          <div class="flex items-center justify-between gap-2 bg-[#060708] border border-outline focus-within:border-primary rounded px-2 py-1">
            <span class="text-[10px] text-on-surface-variant shrink-0">Qty (${esc(coin.symbol)})</span>
            <input id="crypto-qty-input" type="number" step="${coin.minOrderQty || 0.0001}" min="${coin.minOrderQty || 0.0001}" value="${esc(cryptoForm.qty)}" oninput="updateCryptoQtyInput(this.value)" class="w-full bg-transparent text-right font-num font-bold text-white outline-none text-[11px]"/>
          </div>
        </div>

        <!-- Live Fee & Total Preview -->
        <div id="crypto-order-preview" class="bg-[#060708] border border-outline rounded p-2 text-[10px] space-y-1">
          <div class="flex justify-between"><span class="text-on-surface-variant">${isBuy ? 'Free INR Cash' : `Avail ${esc(coin.symbol)}`}</span><strong class="font-num text-white">${isBuy ? fmtINR(freeCash) : `${fmtCoinQty(held, coin.qtyDecimals)} ${esc(coin.symbol)}`}</strong></div>
          <div class="flex justify-between"><span class="text-on-surface-variant">Est. Order Value (@ <span class="font-num">${fmtCoinPrice(px)}</span>)</span><span id="crypto-prev-val" class="font-num text-white">${fmtINR(preview.orderValue || 0)}</span></div>
          <div class="flex justify-between"><span class="text-on-surface-variant">Fee (0.1%)</span><span id="crypto-prev-fee" class="font-num text-secondary">${fmtINR(preview.fee || 0)}</span></div>
          <div class="flex justify-between border-t border-outline pt-1 font-bold"><span class="text-white">${isBuy ? 'Total Debit' : 'Net Proceeds'}</span><span id="crypto-prev-total" class="font-num ${isBuy ? 'text-primary' : 'text-tertiary'}">${fmtINR(preview.totalAmount || 0)}</span></div>
          <div id="crypto-prev-err" class="${preview.valid ? 'hidden' : ''} text-[10px] text-error pt-0.5 leading-snug">${esc(preview.error || '')}</div>
        </div>

        <button id="crypto-submit-btn" type="button" onclick="submitCryptoTerminalOrder()" class="w-full py-1.5 rounded font-semibold text-[11px] cursor-pointer transition-colors ${isBuy ? 'bg-[#173628] hover:bg-[#1e4633] border border-[#3e8c66] text-[#8ce0b7]' : 'bg-[#38191f] hover:bg-[#492129] border border-[#964955] text-[#f09ca5]'} ${coin.frozen ? 'opacity-50 cursor-not-allowed' : ''}">
          ${coin.frozen ? 'TRADING SUSPENDED' : `${isBuy ? 'BUY' : 'SELL'} ${esc(coin.symbol)} (${isLimit ? 'LIMIT' : 'MARKET'})`}
        </button>
      </div>
    `;
  }

  function buildOrderBookHtml(coin, book) {
    const mode = state.ui.cryptoBookTab || 'ladder';
    const aggStep = state.ui.cryptoBookAggStep || 1;
    const midUp = coin.pctChange >= 0;

    let bodyHtml = '';
    if (mode === 'depth') {
      bodyHtml = buildDepthSvg(book, coin);
    } else {
      const asksRows = (book.asksLadder || []).map((row) => `
        <div onclick="prefillCryptoLimitPrice(${row.price})" class="relative grid grid-cols-3 items-center px-2 py-0.5 text-[10.5px] font-num hover:bg-[#1a1f28] cursor-pointer">
          <div class="absolute inset-y-0 right-0 bg-[#ff3d57]/15 pointer-events-none" style="width:${row.depthPct}%;"></div>
          <span class="relative z-[1] text-[#ff3d57] font-semibold">${fmtCoinPrice(row.price)}</span>
          <span class="relative z-[1] text-right text-[#e6edf3]">${fmtCoinQty(row.qty, coin.qtyDecimals)}${row.hasParticipantOrder ? ' <span class="text-primary text-[8px] font-sans font-bold">YOU</span>' : ''}</span>
          <span class="relative z-[1] text-right text-on-surface-variant">${fmtCoinQty(row.cumQty, coin.qtyDecimals)}</span>
        </div>
      `).join('');

      const bidsRows = (book.bids || []).map((row) => `
        <div onclick="prefillCryptoLimitPrice(${row.price})" class="relative grid grid-cols-3 items-center px-2 py-0.5 text-[10.5px] font-num hover:bg-[#1a1f28] cursor-pointer">
          <div class="absolute inset-y-0 right-0 bg-[#00e676]/15 pointer-events-none" style="width:${row.depthPct}%;"></div>
          <span class="relative z-[1] text-[#00e676] font-semibold">${fmtCoinPrice(row.price)}</span>
          <span class="relative z-[1] text-right text-[#e6edf3]">${fmtCoinQty(row.qty, coin.qtyDecimals)}${row.hasParticipantOrder ? ' <span class="text-primary text-[8px] font-sans font-bold">YOU</span>' : ''}</span>
          <span class="relative z-[1] text-right text-on-surface-variant">${fmtCoinQty(row.cumQty, coin.qtyDecimals)}</span>
        </div>
      `).join('');

      bodyHtml = `
        ${mode === 'aggregate' ? `
          <div class="px-2 py-1 border-b border-outline flex items-center justify-between text-[10px] bg-[#060708]">
            <span class="text-on-surface-variant">Bucket Tick Step</span>
            <div class="flex gap-1">
              ${[1, 5, 10].map((st) => `
                <button type="button" onclick="setCryptoBookAggStep(${st})" class="px-1.5 py-0.5 rounded font-num cursor-pointer ${aggStep === st ? 'bg-[#192f37] border border-[#4b8a98] text-[#dff2f6] font-semibold' : 'bg-[#15181e] text-on-surface-variant'}">${st}x</button>
              `).join('')}
            </div>
          </div>
        ` : ''}
        <div class="grid grid-cols-3 px-2 py-1 text-[9.5px] text-on-surface-variant border-b border-outline uppercase font-semibold">
          <span>Price (₹)</span>
          <span class="text-right">Size</span>
          <span class="text-right">Sum</span>
        </div>
        <div class="flex flex-col">${asksRows}</div>
        <div class="px-2 py-1 bg-[#12161d] border-y border-outline flex items-center justify-between text-[10.5px]">
          <span class="font-num font-bold ${midUp ? 'text-tertiary' : 'text-error'}">${fmtCoinPrice(coin.currentPrice)} ${midUp ? '▲' : '▼'}</span>
          <span class="font-num text-[9.5px] text-on-surface-variant">Spd ${fmtCoinPrice(book.spread)} (${book.spreadPct.toFixed(2)}%)</span>
        </div>
        <div class="flex flex-col">${bidsRows}</div>
      `;
    }

    return `
      <div class="flex flex-col">
        <!-- Order Book Header & Mode Switcher -->
        <div class="px-2.5 py-1.5 bg-[#12151b] border-b border-outline flex items-center justify-between gap-1">
          <div class="flex items-center gap-1 text-[10px]">
            ${[
              { id: 'ladder', label: 'Ladder' },
              { id: 'depth', label: 'Depth' },
              { id: 'aggregate', label: 'Aggregate' }
            ].map((tb) => `
              <button type="button" onclick="setCryptoBookTab('${tb.id}')" class="px-2 py-0.5 rounded font-semibold cursor-pointer ${mode === tb.id ? 'bg-[#192f37] border border-[#4b8a98] text-[#dff2f6]' : 'text-on-surface-variant hover:text-white'}">${tb.label}</button>
            `).join('')}
          </div>
          <span class="text-[9.5px] text-on-surface-variant font-num">${book.openOrdersCount > 0 ? `<span class="text-primary">${book.openOrdersCount}</span> Open` : 'SIM BOOK'}</span>
        </div>
        <!-- Bid / Ask Ratio Strip -->
        <div class="px-2 py-1 bg-[#060708] border-b border-outline">
          <div class="flex justify-between text-[9.5px] font-num mb-0.5">
            <span class="text-tertiary">Bid ${book.bidRatioPct.toFixed(1)}%</span>
            <span class="text-error">Ask ${book.askRatioPct.toFixed(1)}%</span>
          </div>
          <div class="w-full h-1 rounded overflow-hidden flex bg-[#15181e]">
            <div style="width:${book.bidRatioPct}%;" class="bg-[#00e676]"></div>
            <div style="width:${book.askRatioPct}%;" class="bg-[#ff3d57]"></div>
          </div>
        </div>
        ${bodyHtml}
      </div>
    `;
  }

  function buildRecentTradesHtml(coin) {
    const trades = CryptoEng ? CryptoEng.getRecentTrades(coin.symbol, 25) : [];
    return `
      <div class="border-t border-outline flex flex-col">
        <div class="px-2.5 py-1.5 bg-[#12151b] border-b border-outline flex items-center justify-between">
          <span class="text-[10px] font-bold text-white uppercase tracking-wide">RECENT TRADES</span>
          <span class="text-[9.5px] font-num text-on-surface-variant">${trades.length} Executions</span>
        </div>
        <div class="grid grid-cols-3 px-2 py-1 text-[9.5px] text-on-surface-variant border-b border-outline uppercase font-semibold">
          <span>Time</span>
          <span class="text-right">Price (₹)</span>
          <span class="text-right">Qty</span>
        </div>
        <div class="max-h-[128px] overflow-y-auto divide-y divide-[#171b22]">
          ${trades.length === 0
            ? `<div class="py-4 px-2 text-center text-[10.5px] text-on-surface-variant">No executed trades yet for ${esc(coin.symbol)}.</div>`
            : trades.map((t) => {
                const isBuy = t.side === 'BUY';
                return `
                  <div class="grid grid-cols-3 px-2 py-1 text-[10.5px] font-num hover:bg-[#15181e]">
                    <span class="text-on-surface-variant">${esc(t.time)}</span>
                    <span class="text-right font-semibold ${isBuy ? 'text-[#00e676]' : 'text-[#ff3d57]'}">${fmtCoinPrice(t.price)}</span>
                    <span class="text-right text-white">${fmtCoinQty(t.quantity, coin.qtyDecimals)}</span>
                  </div>
                `;
              }).join('')}
        </div>
      </div>
    `;
  }

  function buildCentreTabBody(coin) {
    const tab = state.ui.cryptoTerminalTab || 'trade';
    const tf = state.ui.cryptoTimeframe || 'Full Event';
    const cType = state.ui.cryptoChartType || 'candlestick';
    const ind = state.ui.cryptoIndicators || { volume: true, ma5: false, ma10: false, ma20: false, ema: false };

    if (tab === 'trade') {
      const candles = CryptoEng ? CryptoEng.getCryptoCandles(coin.symbol, tf) : coin.history;
      const lastC = candles[candles.length - 1] || { open: coin.openingPrice, high: coin.openingPrice, low: coin.openingPrice, close: coin.currentPrice, time: Date.now() };
      const tfList = ['1m', '5m', '15m', '1h', '4h', '1d', 'Full Event'];
      return `
        <div class="flex flex-col flex-1 min-h-0">
          <!-- Chart Controls Toolbar -->
          <div class="px-2.5 py-1.5 bg-[#0d1015] border-b border-outline flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
            <div class="flex flex-wrap items-center gap-1">
              ${tfList.map((interval) => `
                <button type="button" onclick="setCryptoTimeframe('${interval}')" class="px-2 py-0.5 rounded font-num cursor-pointer ${tf === interval ? 'bg-[#192f37] border border-[#4b8a98] text-[#dff2f6] font-semibold' : 'bg-[#060708] border border-outline text-on-surface-variant hover:text-white'}">${interval}</button>
              `).join('')}
              <span class="h-3.5 w-px bg-outline mx-1"></span>
              <button type="button" onclick="setCryptoChartType('candlestick')" class="px-2 py-0.5 rounded font-bold cursor-pointer ${cType === 'candlestick' ? 'bg-[#1b222c] text-primary border border-primary/40' : 'text-on-surface-variant hover:text-white'}">Candles</button>
              <button type="button" onclick="setCryptoChartType('line')" class="px-2 py-0.5 rounded font-bold cursor-pointer ${cType === 'line' ? 'bg-[#1b222c] text-primary border border-primary/40' : 'text-on-surface-variant hover:text-white'}">Line</button>
              <span class="h-3.5 w-px bg-outline mx-1"></span>
              ${[
                { k: 'volume', label: 'Vol' },
                { k: 'ma5', label: 'MA5' },
                { k: 'ma10', label: 'MA10' },
                { k: 'ma20', label: 'MA20' },
                { k: 'ema', label: 'EMA' }
              ].map((it) => `
                <button type="button" onclick="toggleCryptoIndicator('${it.k}')" class="px-1.5 py-0.5 rounded font-num text-[10px] cursor-pointer ${ind[it.k] ? 'bg-primary/20 text-primary border border-primary/40 font-bold' : 'bg-[#060708] border border-outline text-on-surface-variant hover:text-white'}">${it.label}</button>
              `).join('')}
            </div>
            <div class="flex items-center gap-1">
              <button type="button" onclick="zoomCryptoChart(0.8)" title="Zoom In" class="px-2 py-0.5 rounded bg-[#060708] border border-outline hover:border-primary text-white font-num cursor-pointer">+</button>
              <button type="button" onclick="zoomCryptoChart(1.25)" title="Zoom Out" class="px-2 py-0.5 rounded bg-[#060708] border border-outline hover:border-primary text-white font-num cursor-pointer">−</button>
              <button type="button" onclick="resetCryptoChart()" class="px-2 py-0.5 rounded bg-[#060708] border border-outline hover:border-primary text-on-surface-variant hover:text-white cursor-pointer">Reset</button>
              <button type="button" onclick="toggleCryptoFullscreenChart()" class="px-2 py-0.5 rounded bg-[#060708] border border-outline hover:border-primary text-on-surface-variant hover:text-white cursor-pointer">Full</button>
            </div>
          </div>

          <!-- OHLC Readout Strip -->
          <div id="crypto-ohlc-bar" class="px-2.5 py-1 bg-[#080a0e] border-b border-outline flex flex-wrap items-center gap-3 text-[10.5px]">
            ${formatOhlcHtml(coin, { candle: lastC, timeStr: new Date(lastC.time).toTimeString().slice(0, 5), totalBars: candles.length })}
          </div>

          <!-- Main Candlestick + Volume Canvas -->
          <div id="crypto-chart-canvas-wrap" class="relative flex-1 min-h-[340px] bg-[#060708]">
            <canvas id="crypto-terminal-canvas" class="w-full h-full block cursor-crosshair"></canvas>
          </div>
        </div>
      `;
    }

    if (tab === 'execution') {
      const openCryptoOrders = (state.openOrders || []).filter((o) => o.assetType === 'CRYPTO');
      const executedCrypto = (state.transactions || []).filter((t) => t.assetType === 'CRYPTO');
      const historyCrypto = (state.orderHistory || []).filter((o) => {
        const inst = getCryptoCoin(o.ticker);
        return Boolean(inst);
      });

      return `
        <div class="p-3 overflow-y-auto flex-1 space-y-3">
          <div class="terminal-panel overflow-hidden">
            <div class="panel-header justify-between">
              <span>OPEN CRYPTO ORDERS</span>
              <span class="font-num text-[10px] text-primary">${openCryptoOrders.length} PENDING</span>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-left text-[11px] whitespace-nowrap">
                <thead class="bg-[#15181e] text-[10px] text-on-surface-variant border-b border-outline uppercase">
                  <tr><th class="py-2 px-3">Order ID</th><th class="py-2 px-3">Coin</th><th class="py-2 px-3">Side</th><th class="py-2 px-3 text-right">Limit Price</th><th class="py-2 px-3 text-right">Qty</th><th class="py-2 px-3 text-center">Action</th></tr>
                </thead>
                <tbody class="divide-y divide-outline">
                  ${openCryptoOrders.length === 0
                    ? '<tr><td colspan="6" class="py-6 text-center text-on-surface-variant">No open limit orders.</td></tr>'
                    : openCryptoOrders.map((o) => `
                      <tr class="hover:bg-[#15181e]">
                        <td class="py-2 px-3 font-num text-primary font-bold">${esc(o.id)}</td>
                        <td class="py-2 px-3 font-bold text-white cursor-pointer hover:text-primary" onclick="selectCryptoCoin('${esc(o.ticker)}')">${esc(o.ticker)}/INR</td>
                        <td class="py-2 px-3">${global.BadgeUI ? global.BadgeUI.renderTransactionType(o.side, false, 'xs') : `<span class="bs-badge bs-badge--xs ${o.side === 'BUY' ? 'bs-badge--info' : 'bs-badge--error'}">${esc(o.side)}</span>`}</td>
                        <td class="py-2 px-3 text-right font-num text-white">${fmtCoinPrice(o.limitPrice)}</td>
                        <td class="py-2 px-3 text-right font-num text-white">${fmtCoinQty(o.quantity, 4)}</td>
                        <td class="py-2 px-3 text-center"><button onclick="cancelCryptoOrder('${esc(o.id)}')" class="px-2 py-0.5 rounded bg-error/20 hover:bg-error/40 text-error font-bold text-[10px] cursor-pointer">CANCEL</button></td>
                      </tr>
                    `).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <div class="terminal-panel overflow-hidden">
            <div class="panel-header justify-between">
              <span>EXECUTED CRYPTO TRADES</span>
              <span class="font-num text-[10px] text-on-surface-variant">${executedCrypto.length} FILLS</span>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-left text-[11px] whitespace-nowrap">
                <thead class="bg-[#15181e] text-[10px] text-on-surface-variant border-b border-outline uppercase">
                  <tr><th class="py-2 px-3">Txn ID</th><th class="py-2 px-3">Time</th><th class="py-2 px-3">Coin</th><th class="py-2 px-3">Side</th><th class="py-2 px-3 text-right">Price</th><th class="py-2 px-3 text-right">Qty</th><th class="py-2 px-3 text-right">Fee</th><th class="py-2 px-3 text-right">Net INR</th></tr>
                </thead>
                <tbody class="divide-y divide-outline">
                  ${executedCrypto.length === 0
                    ? '<tr><td colspan="8" class="py-6 text-center text-on-surface-variant">No executed crypto trades yet.</td></tr>'
                    : executedCrypto.slice(0, 30).map((t) => `
                      <tr class="hover:bg-[#15181e]">
                        <td class="py-2 px-3 font-num text-primary">${esc(t.id)}</td>
                        <td class="py-2 px-3 font-num text-on-surface-variant">${esc(t.time)}</td>
                        <td class="py-2 px-3 font-bold text-white">${esc(t.ticker)}</td>
                        <td class="py-2 px-3 font-bold ${t.side === 'BUY' ? 'text-tertiary' : 'text-error'}">${esc(t.side)}</td>
                        <td class="py-2 px-3 text-right font-num text-white">${fmtCoinPrice(t.price)}</td>
                        <td class="py-2 px-3 text-right font-num text-white">${fmtCoinQty(t.quantity, 4)}</td>
                        <td class="py-2 px-3 text-right font-num text-secondary">${fmtINR(t.totalFee || t.fee || 0)}</td>
                        <td class="py-2 px-3 text-right font-num font-bold text-white">${fmtINR(t.totalAmount)}</td>
                      </tr>
                    `).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <div class="terminal-panel overflow-hidden">
            <div class="panel-header justify-between">
              <span>CRYPTO ORDER HISTORY</span>
              <span class="font-num text-[10px] text-on-surface-variant">${historyCrypto.length} RECORDS</span>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-left text-[11px] whitespace-nowrap">
                <thead class="bg-[#15181e] text-[10px] text-on-surface-variant border-b border-outline uppercase">
                  <tr><th class="py-2 px-3">Order ID</th><th class="py-2 px-3">Time</th><th class="py-2 px-3">Coin</th><th class="py-2 px-3">Type</th><th class="py-2 px-3 text-right">Price</th><th class="py-2 px-3 text-right">Qty</th><th class="py-2 px-3 text-center">Status</th></tr>
                </thead>
                <tbody class="divide-y divide-outline">
                  ${historyCrypto.length === 0
                    ? '<tr><td colspan="7" class="py-5 text-center text-on-surface-variant">No crypto order records yet.</td></tr>'
                    : historyCrypto.slice(0, 25).map((o) => `
                      <tr class="hover:bg-[#15181e]">
                        <td class="py-2 px-3 font-num text-primary">${esc(o.id)}</td>
                        <td class="py-2 px-3 font-num text-on-surface-variant">${esc(o.time)}</td>
                        <td class="py-2 px-3 font-bold text-white">${esc(o.ticker)}</td>
                        <td class="py-2 px-3 text-on-surface-variant">${esc(o.side)} ${esc(o.orderType)}</td>
                        <td class="py-2 px-3 text-right font-num text-white">${fmtCoinPrice(o.filledPrice || o.price)}</td>
                        <td class="py-2 px-3 text-right font-num text-white">${fmtCoinQty(o.quantity, 4)}</td>
                        <td class="py-2 px-3 text-center">${global.BadgeUI ? global.BadgeUI.renderOrderStatus(o.status, 'xs') : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(o.status)}</span>`}</td>
                      </tr>
                    `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
    }

    if (tab === 'analytics') {
      const a = CryptoEng ? CryptoEng.getCoinAnalytics(coin.symbol) : null;
      const peers = getAllCryptoCoins();
      return `
        <div class="p-3 overflow-y-auto flex-1 space-y-3">
          <div class="grid grid-cols-2 md:grid-cols-3 gap-2.5 text-[11px]">
            ${renderCard({ variant: 'info', tone: 'cyan', label: 'MARKET CAPITALISATION', value: fmtCompactCap(a.marketCap), valueSizeClass: 'text-[15px] font-bold' })}
            ${renderCard({ variant: 'info', tone: 'neutral', label: 'CIRCULATING SUPPLY', value: `${fmtLargeSupply(a.circulatingSupply)} ${coin.symbol}`, valueSizeClass: 'text-[15px] font-bold' })}
            ${renderCard({ variant: 'info', tone: 'neutral', label: 'MAXIMUM SUPPLY', numeric: a.maxSupply !== null, value: a.maxSupply === null ? 'Not Applicable' : `${fmtLargeSupply(a.maxSupply)} ${coin.symbol}`, valueColorClass: a.maxSupply === null ? 'text-on-surface-variant' : 'text-[#f1f3f5]', valueSizeClass: 'text-[14px] font-bold' })}
            ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'SIMULATION VOLUME', value: `${fmtCoinQty(a.volume, coin.qtyDecimals)} ${coin.symbol}` })}
            ${renderCard({ variant: 'terminal', tone: 'amber', label: `VOLATILITY (${a.observedVolatilityPct !== null ? 'OBSERVED / TICK' : 'MODEL BASELINE'})`, value: a.observedVolatilityPct !== null ? `${a.observedVolatilityPct.toFixed(2)}%` : `${a.baselineVolatilityPct.toFixed(2)}% (Ref)` })}
            ${renderCard({ variant: 'perf', layout: 'standard', tone: resolveTone(a.eventReturnPct), label: 'EVENT HISTORICAL RETURN', value: fmtSignedPct(a.eventReturnPct), valueSizeClass: 'text-[16px] font-bold' })}
            ${renderCard({ variant: 'perf', layout: 'standard', tone: 'negative', label: 'OBSERVED MAX DRAWDOWN', value: `${a.maxDrawdownPct.toFixed(2)}%`, valueSizeClass: 'text-[15px] font-bold' })}
            ${renderCard({ variant: 'terminal', tone: 'cyan', label: 'BTC CORRELATION', value: a.observedBtcCorr !== null ? a.observedBtcCorr.toFixed(2) : `${a.modelBtcBeta.toFixed(2)} (Beta)` })}
            ${renderCard({ variant: 'perf', layout: 'standard', tone: resolveTone(a.relVsBtcPct), label: 'RELATIVE PERFORMANCE VS BTC', value: fmtSignedPct(a.relVsBtcPct), valueSizeClass: 'text-[15px] font-bold' })}
          </div>

          <div class="terminal-panel overflow-hidden">
            <div class="panel-header justify-between">
              <span>CROSS-COIN RELATIVE COMPARISON</span>
              <span class="text-[10px] text-on-surface-variant font-num">${a.candlesCount} CANDLES RECORDED</span>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-left text-[11px] whitespace-nowrap">
                <thead class="bg-[#15181e] text-[10px] text-on-surface-variant border-b border-outline uppercase">
                  <tr><th class="py-2 px-3">Coin</th><th class="py-2 px-3">Tier</th><th class="py-2 px-3 text-right">Price</th><th class="py-2 px-3 text-right">Event Return</th><th class="py-2 px-3 text-right">BTC Beta</th><th class="py-2 px-3 text-right">Market Cap</th></tr>
                </thead>
                <tbody class="divide-y divide-outline">
                  ${peers.map((p) => `
                    <tr onclick="selectCryptoCoin('${p.symbol}')" class="hover:bg-[#15181e] cursor-pointer ${p.symbol === coin.symbol ? 'bg-[#151b24]' : ''}">
                      <td class="py-2 px-3 font-bold text-white"><span class="inline-flex items-center gap-2">${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: p.symbol, name: p.name, assetType: 'CRYPTO', size: 18 }) : ''}<span>${esc(p.pair)} <span class="text-on-surface-variant font-normal">${esc(p.name)}</span></span></span></td>
                      <td class="py-2 px-3 text-on-surface-variant">${esc(p.tier)}</td>
                      <td class="py-2 px-3 text-right font-num text-white">${fmtCoinPrice(p.currentPrice)}</td>
                      <td class="py-2 px-3 text-right font-num font-bold ${p.pctChange >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(p.pctChange)}</td>
                      <td class="py-2 px-3 text-right font-num text-primary">${p.btcCorrelation.toFixed(2)}</td>
                      <td class="py-2 px-3 text-right font-num text-on-surface-variant">${fmtCompactCap(p.marketCap)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
    }

    if (tab === 'portfolio') {
      const summary = global.PortfolioEngine ? global.PortfolioEngine.getPortfolioSummary() : { availableCash: 0, cryptoMarketValue: 0, cryptoAllocationPct: 0, holdings: [] };
      const cryptoHoldings = (summary.holdings || []).filter((h) => h.assetType === 'CRYPTO');
      const coinHolding = cryptoHoldings.find((h) => h.ticker === coin.symbol) || null;
      return `
        <div class="p-3 overflow-y-auto flex-1 space-y-3">
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
            ${renderCard({ variant: 'summary', tone: 'neutral', label: `${coin.symbol} QUANTITY HELD`, logoHtml: global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: coin.symbol, name: coin.name, assetType: 'CRYPTO', size: 22 }) : '', value: `${coinHolding ? fmtCoinQty(coinHolding.quantity, coin.qtyDecimals) : '0'} ${coin.symbol}`, valueSizeClass: 'text-[15px] font-bold' })}
            ${renderCard({ variant: 'summary', tone: 'cyan', label: `${coin.symbol} MARKET VALUE`, value: fmtINR(coinHolding ? coinHolding.marketValue : 0), valueSizeClass: 'text-[15px] font-bold' })}
            ${renderCard({ variant: 'info', tone: 'cyan', label: 'TOTAL CRYPTO EXPOSURE', valueHtml: `${fmtINR(summary.cryptoMarketValue || 0)} <span class="text-[11px] opacity-80">(${(summary.cryptoAllocationPct || 0).toFixed(1)}%)</span>`, valueSizeClass: 'text-[15px] font-bold' })}
            ${renderCard({ variant: 'summary', tone: 'positive', label: 'TEAM AVAILABLE CASH', value: fmtINR(summary.availableCash || 0), valueSizeClass: 'text-[15px] font-bold' })}
          </div>

          <div class="terminal-panel overflow-hidden">
            <div class="panel-header justify-between">
              <span>TEAM CRYPTO POSITIONS</span>
              <span class="font-num text-[10px] text-on-surface-variant">${cryptoHoldings.length} ACTIVE HOLDINGS</span>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-left text-[11px] whitespace-nowrap">
                <thead class="bg-[#15181e] text-[10px] text-on-surface-variant border-b border-outline uppercase">
                  <tr><th class="py-2 px-3">Coin</th><th class="py-2 px-3 text-right">Qty</th><th class="py-2 px-3 text-right">Avg Price</th><th class="py-2 px-3 text-right">Current Price</th><th class="py-2 px-3 text-right">Market Value</th><th class="py-2 px-3 text-right">Unrealised P&amp;L</th></tr>
                </thead>
                <tbody class="divide-y divide-outline">
                  ${cryptoHoldings.length === 0
                    ? `<tr><td colspan="6" class="py-6 text-center text-on-surface-variant">No cryptocurrency holdings yet. Use the Buy/Sell panel on the right to enter a position.</td></tr>`
                    : cryptoHoldings.map((h) => `
                      <tr onclick="selectCryptoCoin('${esc(h.ticker)}')" class="hover:bg-[#15181e] cursor-pointer ${h.ticker === coin.symbol ? 'bg-[#151b24]' : ''}">
                        <td class="py-2 px-3 font-bold text-white"><span class="inline-flex items-center gap-2">${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: h.ticker, name: h.name, assetType: 'CRYPTO', size: 18 }) : ''}<span>${esc(h.ticker)} — ${esc(h.name)}</span></span></td>
                        <td class="py-2 px-3 text-right font-num text-white">${fmtCoinQty(h.quantity, h.qtyDecimals)}</td>
                        <td class="py-2 px-3 text-right font-num text-on-surface-variant">${fmtCoinPrice(h.avgBuyPrice)}</td>
                        <td class="py-2 px-3 text-right font-num text-white">${fmtCoinPrice(h.currentPrice)}</td>
                        <td class="py-2 px-3 text-right font-num font-bold text-white">${fmtINR(h.marketValue)}</td>
                        <td class="py-2 px-3 text-right font-num font-bold ${h.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(h.unrealizedPnL)} (${fmtSignedPct(h.unrealizedPnLPct)})</td>
                      </tr>
                    `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `;
    }

    if (tab === 'risk') {
      const r = CryptoEng ? CryptoEng.getTeamCoinRisk(coin.symbol) : null;
      const a = CryptoEng ? CryptoEng.getCoinAnalytics(coin.symbol) : null;
      const riskCol = r.concentrationRisk === 'Critical' || r.concentrationRisk === 'High'
        ? 'text-error'
        : r.concentrationRisk === 'Moderate'
          ? 'text-secondary'
          : 'text-tertiary';
      return `
        <div class="p-3 overflow-y-auto flex-1 space-y-3">
          <div class="grid grid-cols-2 md:grid-cols-3 gap-2.5 text-[11px]">
            <div class="terminal-panel p-3"><span class="text-[9px] text-on-surface-variant block">COIN VOLATILITY</span><strong class="font-num text-[15px] text-secondary">${a.observedVolatilityPct !== null ? `${a.observedVolatilityPct.toFixed(2)}% Obs` : `${a.baselineVolatilityPct.toFixed(2)}% Base`}</strong></div>
            <div class="terminal-panel p-3"><span class="text-[9px] text-on-surface-variant block">TEAM ${esc(coin.symbol)} EXPOSURE</span><strong class="font-num text-[15px] text-white">${fmtINR(r.marketValue)} (<span class="font-num">${r.portfolioWeightPct.toFixed(2)}%</span>)</strong></div>
            <div class="terminal-panel p-3"><span class="text-[9px] text-on-surface-variant block">% OF CRYPTO PORTFOLIO</span><strong class="font-num text-[15px] text-primary">${r.cryptoSharePct.toFixed(2)}%</strong></div>
            <div class="terminal-panel p-3"><span class="text-[9px] text-on-surface-variant block">UNREALISED P&amp;L</span><strong class="font-num text-[15px] ${r.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(r.unrealizedPnL)}</strong></div>
            <div class="terminal-panel p-3"><span class="text-[9px] text-on-surface-variant block">REALISED P&amp;L</span><strong class="font-num text-[15px] ${r.realizedPnL >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(r.realizedPnL)}</strong></div>
            <div class="terminal-panel p-3"><span class="text-[9px] text-on-surface-variant block">DRAWDOWN FROM PEAK</span><strong class="font-num text-[15px] text-error">${r.drawdownFromPeakPct.toFixed(2)}%</strong></div>
          </div>
          <div class="terminal-panel p-3.5 flex items-center justify-between text-[12px]">
            <div>
              <div class="text-[10px] text-on-surface-variant uppercase">POSITION CONCENTRATION RISK (${esc(state.teamId || 'TEAM-01')})</div>
              <div class="text-[11px] text-on-surface-variant mt-0.5">Evaluates single-coin exposure against total shared team portfolio capital.</div>
            </div>
            ${global.BadgeUI ? global.BadgeUI.renderRiskBadge(r.concentrationRisk, 'sm') : `<span class="bs-badge bs-badge--sm bs-badge--warning">${esc(r.concentrationRisk)}</span>`}
          </div>
        </div>
      `;
    }

    // MORE tab: coin metadata, simulated blockchain parameters & coin-specific news
    const relatedNews = (state.news || []).filter((n) => {
      const stocks = n.affectedStocks || [];
      const text = `${n.headline || ''} ${n.description || ''} ${n.category || ''}`.toUpperCase();
      return stocks.includes(coin.symbol) || text.includes(coin.symbol) || text.includes('CRYPTO');
    });

    return `
      <div class="p-3 overflow-y-auto flex-1 space-y-3">
        <div class="terminal-panel p-3.5 space-y-2">
          <div class="flex items-center justify-between border-b border-outline pb-2">
            <span class="text-[12px] font-bold text-white">${esc(coin.name)} (${esc(coin.pair)}) PROTOCOL OVERVIEW</span>
            ${global.BadgeUI ? global.BadgeUI.render({ label: coin.tier, variant: 'neutral', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(coin.tier)}</span>`}
          </div>
          <p class="text-[12px] text-on-surface-variant leading-relaxed">${esc(coin.description)}</p>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-[11px]">
            <div class="p-2 rounded bg-[#060708] border border-outline"><span class="text-[9px] text-on-surface-variant block">CONSENSUS</span><strong class="text-white">${esc(coin.consensus)}</strong></div>
            <div class="p-2 rounded bg-[#060708] border border-outline"><span class="text-[9px] text-on-surface-variant block">BLOCK CADENCE</span><strong class="font-num text-white">${esc(coin.blockTimeLabel)}</strong></div>
            <div class="p-2 rounded bg-[#060708] border border-outline"><span class="text-[9px] text-on-surface-variant block">MIN ORDER SIZE</span><strong class="font-num text-primary">${coin.minOrderQty} ${esc(coin.symbol)}</strong></div>
            <div class="p-2 rounded bg-[#060708] border border-outline"><span class="text-[9px] text-on-surface-variant block">SIMULATION STATUS</span><strong class="${coin.frozen ? 'text-error' : 'text-tertiary'}">${coin.frozen ? 'SUSPENDED' : 'ACTIVE SPOT'}</strong></div>
          </div>
        </div>

        <div class="terminal-panel overflow-hidden">
          <div class="panel-header justify-between">
            <span>RECENT NEWS &amp; ANNOUNCEMENTS (${esc(coin.symbol)} / CRYPTO)</span>
            <span class="font-num text-[10px] text-on-surface-variant">${relatedNews.length} ITEMS</span>
          </div>
          <div class="divide-y divide-outline">
            ${relatedNews.length === 0
              ? `<div class="py-6 text-center text-[11px] text-on-surface-variant">No public announcements impacting ${esc(coin.symbol)} released yet.</div>`
              : relatedNews.slice(0, 8).map((n) => `
                <div class="p-3 hover:bg-[#15181e]">
                  <div class="flex items-center justify-between text-[10px] text-on-surface-variant mb-1">
                    ${global.BadgeUI ? global.BadgeUI.render({ label: n.category || 'Market Event', variant: 'warning', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--warning">${esc(n.category || 'Market Event')}</span>`}
                    <span class="font-num">${new Date(n.timestamp || Date.now()).toTimeString().slice(0, 8)}</span>
                  </div>
                  <div class="text-[12px] font-bold text-white">${esc(n.headline)}</div>
                  <div class="text-[11px] text-on-surface-variant mt-0.5">${esc(n.description)}</div>
                </div>
              `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function renderCryptoTerminalView(reason) {
    const root = document.getElementById('crypto-detail-root');
    if (!root) return;

    const selectedSym = state.ui.selectedCrypto || 'BTC';
    const coin = getCryptoCoin(selectedSym) || getAllCryptoCoins()[0];
    if (!coin) return;

    const activeElId = (typeof document !== 'undefined' && document.activeElement && document.activeElement.id) || '';
    const userTypingInForm = activeElId === 'crypto-qty-input' || activeElId === 'crypto-limit-input' || activeElId === 'crypto-watchlist-search';

    // Sync live limit price placeholder if empty
    if (!cryptoForm.limitPrice) {
      cryptoForm.limitPrice = coin.currentPrice.toFixed(2);
    }

    const coins = getAllCryptoCoins();
    const wq = (state.ui.cryptoWatchlistSearch || '').trim().toLowerCase();
    const filteredWatchlist = coins.filter((c) => !wq || c.symbol.toLowerCase().includes(wq) || c.name.toLowerCase().includes(wq));
    const book = CryptoEng ? CryptoEng.getOrderBook(coin.symbol) : null;

    // On background ticks while on trade view (and especially while user is typing), avoid full DOM tear-down
    if ((reason === 'MARKET_TICK' || reason === 'EXTERNAL_PRICE_UPDATE') && document.getElementById('crypto-terminal-shell') && userTypingInForm) {
      if (cryptoChart) {
        cryptoChart.setSymbol(coin.symbol);
        cryptoChart.render();
      }
      const bookEl = document.getElementById('crypto-right-book');
      const tradesEl = document.getElementById('crypto-right-trades');
      if (bookEl && book) bookEl.innerHTML = buildOrderBookHtml(coin, book);
      if (tradesEl) tradesEl.innerHTML = buildRecentTradesHtml(coin);
      refreshCryptoOrderPreview(coin);
      return;
    }

    const tab = state.ui.cryptoTerminalTab || 'trade';
    const upCls = coin.pctChange > 0 ? 'text-tertiary' : coin.pctChange < 0 ? 'text-error' : 'text-on-surface-variant';
    const wlOpen = state.ui.cryptoWatchlistOpen !== false;
    const isFullscreen = Boolean(state.ui.cryptoFullscreenChart);
    const openOrdersCount = (state.openOrders || []).filter((o) => o.assetType === 'CRYPTO' && o.ticker === coin.symbol).length;
    const latestCryptoNews = (state.news || []).find((n) => (n.affectedStocks || []).includes(coin.symbol) || String(n.category || '').toUpperCase().includes('CRYPTO')) || (state.news || [])[0];
    const watched = isWatched(coin.symbol);
    const bottomOpen = Boolean(state.ui.cryptoBottomExpanded);

    root.innerHTML = `
      <div id="crypto-terminal-shell" class="flex flex-col flex-1 min-h-0 bg-background text-on-surface">
        <!-- 1. TOP APPLICATION HEADER -->
        <div class="px-3 py-1.5 bg-[#0b0e13] border-b border-outline flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2.5 flex-wrap">
            ${global.BadgeUI ? global.BadgeUI.render({ label: 'Crypto', variant: 'info', size: 'xs' }) : '<span class="bs-badge bs-badge--xs bs-badge--info">Crypto</span>'}
            <div class="flex items-center gap-2">
              ${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: coin.symbol, name: coin.name, assetType: 'CRYPTO', size: 22 }) : `<span class="w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold text-black shrink-0" style="background:${coin.color};">${esc(coin.symbol.slice(0, 2))}</span>`}
              <strong class="text-[13px] font-bold text-white">${esc(coin.pair)}</strong>
              <span class="text-[11px] text-on-surface-variant">${esc(coin.name)}</span>
              ${global.BadgeUI ? global.BadgeUI.render({ label: coin.tier, variant: 'neutral', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(coin.tier)}</span>`}
            </div>
            <select aria-label="Switch Cryptocurrency" onchange="selectCryptoCoin(this.value)" class="bg-[#060708] border border-outline focus:border-primary rounded px-2 py-0.5 text-[11px] text-white outline-none cursor-pointer">
              ${coins.map((c) => `<option value="${esc(c.symbol)}" ${c.symbol === coin.symbol ? 'selected' : ''}>${esc(c.pair)} · ${esc(c.name)}</option>`).join('')}
            </select>
          </div>

          <div class="flex items-center gap-2 text-[10.5px]">
            ${coin.frozen ? (global.BadgeUI ? global.BadgeUI.render({ label: 'Coin Frozen', variant: 'error', size: 'xs', icon: 'cancel' }) : '<span class="bs-badge bs-badge--xs bs-badge--error">Coin Frozen</span>') : (global.BadgeUI ? global.BadgeUI.renderMarketStatus(state.marketStatus, { size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(state.marketStatus)}</span>`)}
            ${global.BadgeUI ? global.BadgeUI.renderSimulationTag('Simulation · Paper', 'xs') : '<span class="bs-badge bs-badge--xs bs-badge--sim">Simulation · Paper</span>'}
            <button type="button" onclick="toggleWatchlist('${coin.symbol}')" title="Toggle Global Watchlist" class="px-2 py-0.5 rounded bg-[#060708] border border-outline hover:border-primary cursor-pointer ${watched ? 'text-secondary' : 'text-on-surface-variant'}">${watched ? '★ Watched' : '☆ Watch'}</button>
            <button type="button" onclick="closeCryptoTerminal()" class="px-2.5 py-0.5 rounded bg-[#15181e] hover:bg-[#1b2028] border border-outline text-white font-bold cursor-pointer">Close ×</button>
          </div>
        </div>

        <!-- 2. MARKET NAVIGATION BAR -->
        <div class="px-3 py-1 bg-[#080a0e] border-b border-outline flex items-center justify-between gap-2 overflow-x-auto shrink-0">
          <div class="flex items-center gap-1 text-[11px]">
            ${[
              { id: 'trade', label: 'Trade' },
              { id: 'execution', label: `Execution${openOrdersCount ? ` (${openOrdersCount})` : ''}` },
              { id: 'analytics', label: 'Analytics' },
              { id: 'portfolio', label: 'Portfolio' },
              { id: 'risk', label: 'Risk' },
              { id: 'more', label: 'More' }
            ].map((item) => `
              <button type="button" onclick="setCryptoTerminalTab('${item.id}')" class="px-3 py-1 rounded font-semibold cursor-pointer transition-colors whitespace-nowrap ${tab === item.id ? 'bg-[#171d26] text-primary border border-primary/35' : 'text-on-surface-variant hover:text-white border border-transparent'}">${esc(item.label)}</button>
            `).join('')}
          </div>
          <div class="flex items-center gap-1.5 text-[10px] shrink-0">
            <button type="button" onclick="toggleCryptoWatchlistPanel()" class="lg:hidden px-2 py-0.5 rounded bg-[#15181e] border border-outline text-on-surface-variant cursor-pointer">${wlOpen ? 'Hide Watchlist' : 'Show Watchlist'}</button>
          </div>
        </div>

        <!-- 3. THREE-COLUMN DENSE TERMINAL BODY (~19% Left | ~60% Centre | ~21% Right) -->
        <div class="flex flex-col lg:flex-row flex-1 min-h-0 overflow-hidden">
          <!-- LEFT PANEL: CRYPTO WATCHLIST (~19%) -->
          ${!isFullscreen ? `
            <aside class="${wlOpen ? 'flex' : 'hidden'} lg:flex flex-col w-full lg:w-[19%] lg:min-w-[215px] lg:max-w-[280px] border-b lg:border-b-0 lg:border-r border-outline bg-[#090b0f] shrink-0 max-h-[220px] lg:max-h-none">
              <div class="px-2.5 py-2 border-b border-outline flex flex-col gap-1.5 bg-[#0d1015]">
                <div class="flex items-center justify-between text-[10px]">
                  <span class="font-bold text-white tracking-wide">WATCHLIST</span>
                  <span class="font-num text-on-surface-variant">${filteredWatchlist.length} / ${coins.length} priced</span>
                </div>
                <input id="crypto-watchlist-search" type="text" value="${esc(state.ui.cryptoWatchlistSearch || '')}" oninput="setCryptoWatchlistSearch(this.value)" placeholder="Filter coin or ticker..." class="w-full bg-[#060708] border border-outline focus:border-primary rounded px-2 py-1 text-[10.5px] text-white outline-none"/>
              </div>
              <div class="grid grid-cols-3 px-2.5 py-1 text-[9.5px] text-on-surface-variant border-b border-outline uppercase font-semibold bg-[#080a0e]">
                <span>Coin</span>
                <span class="text-right">Price</span>
                <span class="text-right">%</span>
              </div>
              <div class="flex-1 overflow-y-auto divide-y divide-[#161a21]">
                ${filteredWatchlist.map((c) => {
                  const active = c.symbol === coin.symbol;
                  const cUp = c.pctChange > 0 ? 'text-tertiary' : c.pctChange < 0 ? 'text-error' : 'text-on-surface-variant';
                  return `
                    <div onclick="selectCryptoCoin('${c.symbol}')" class="px-2.5 py-1.5 cursor-pointer flex items-center justify-between gap-1 text-[11px] transition-colors ${active ? 'bg-[#151c26] border-l-2 border-primary' : 'hover:bg-[#12161d]'}">
                      <div class="flex items-center gap-2 min-w-0">
                        ${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: c.symbol, name: c.name, assetType: 'CRYPTO', size: 18 }) : `<span class="w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-bold text-black shrink-0" style="background:${c.color};">${esc(c.symbol.slice(0, 2))}</span>`}
                        <div class="min-w-0">
                          <div class="font-bold truncate ${active ? 'text-primary' : 'text-white'}">${esc(c.symbol)}/INR</div>
                          <div class="text-[9px] text-on-surface-variant truncate">${esc(c.name)}</div>
                        </div>
                      </div>
                      <div class="text-right font-num shrink-0">
                        <div class="text-white font-semibold text-[10.5px]">${fmtCoinPrice(c.currentPrice)}</div>
                        <div class="text-[9.5px] ${cUp}">${fmtSignedINR(c.absChange).replace('₹', '₹')} · ${fmtSignedPct(c.pctChange)}</div>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </aside>
          ` : ''}

          <!-- CENTRE PANEL: INSTRUMENT BAR + MAIN CHART + TAB CONTENT (~60%) -->
          <main class="flex flex-col flex-1 min-w-0 min-h-0 bg-[#060708]">
            <!-- Compact Horizontal Instrument Info Bar -->
            <div class="px-3 py-2 bg-[#0b0e13] border-b border-outline flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div class="flex items-center gap-3 flex-wrap">
                <div class="flex items-center gap-2">
                  ${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: coin.symbol, name: coin.name, assetType: 'CRYPTO', size: 20 }) : ''}
                  <span class="text-[13px] font-bold text-white">${esc(coin.pair)}</span>
                  <span class="font-num text-[17px] font-extrabold text-white">${fmtCoinPrice(coin.currentPrice)}</span>
                  <span class="font-num text-[11px] font-bold ${upCls}">${fmtSignedINR(coin.absChange)} (${fmtSignedPct(coin.pctChange)})</span>
                </div>
              </div>
              <div class="flex flex-wrap items-center gap-3.5 text-[10.5px]">
                <div><span class="text-on-surface-variant">High </span><strong class="font-num text-white">${fmtCoinPrice(coin.dayHigh)}</strong></div>
                <div><span class="text-on-surface-variant">Low </span><strong class="font-num text-white">${fmtCoinPrice(coin.dayLow)}</strong></div>
                <div><span class="text-on-surface-variant">Vol </span><strong class="font-num text-white">${fmtCoinQty(coin.volume, coin.qtyDecimals)} ${esc(coin.symbol)}</strong></div>
                <div><span class="text-on-surface-variant">Bid </span><strong class="font-num text-tertiary">${fmtCoinPrice(coin.bestBid)}</strong></div>
                <div><span class="text-on-surface-variant">Ask </span><strong class="font-num text-error">${fmtCoinPrice(coin.bestAsk)}</strong></div>
                <div><span class="text-on-surface-variant">Spread </span><strong class="font-num text-white">${fmtCoinPrice(coin.spread)} (${(coin.spreadPct || 0).toFixed(2)}%)</strong></div>
              </div>
            </div>

            ${buildCentreTabBody(coin)}
          </main>

          <!-- RIGHT PANEL: ORDER BOOK (LADDER/DEPTH/AGG) + RECENT TRADES + BUY/SELL TICKET (~21%) -->
          ${!isFullscreen ? `
            <aside class="flex flex-col w-full lg:w-[21%] lg:min-w-[270px] lg:max-w-[335px] border-t lg:border-t-0 lg:border-l border-outline bg-[#090b0f] shrink-0 overflow-y-auto">
              <div id="crypto-right-book">${book ? buildOrderBookHtml(coin, book) : ''}</div>
              <div id="crypto-right-trades">${buildRecentTradesHtml(coin)}</div>
              ${buildOrderEntryHtml(coin)}
            </aside>
          ` : ''}
        </div>

        <!-- 4. COMPACT BOTTOM SUPPORTING AREA -->
        <div class="border-t border-outline bg-[#0b0e13] px-3 py-1.5 shrink-0">
          <div class="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
            <div class="flex items-center gap-2 min-w-0">
              ${global.BadgeUI ? global.BadgeUI.render({ label: 'Intel', variant: 'warning', size: 'xs', className: 'shrink-0' }) : '<span class="bs-badge bs-badge--xs bs-badge--warning shrink-0">Intel</span>'}
              <span class="text-on-surface-variant truncate">${latestCryptoNews ? esc(latestCryptoNews.headline) : `Monitoring live ${esc(coin.pair)} event liquidity and order book execution.`}</span>
            </div>
            <div class="flex items-center gap-3 shrink-0">
              <span class="text-on-surface-variant">Open Orders: <strong class="font-num text-primary">${openOrdersCount}</strong></span>
              <button type="button" onclick="toggleCryptoBottomPanel()" class="text-primary hover:underline font-bold cursor-pointer">${bottomOpen ? 'Hide Details ▴' : 'Market Details ▾'}</button>
            </div>
          </div>
          ${bottomOpen ? `
            <div class="mt-2 pt-2 border-t border-outline grid grid-cols-1 md:grid-cols-3 gap-2 text-[10.5px]">
              <div class="bg-[#060708] border border-outline rounded p-2">
                <div class="text-[9px] text-on-surface-variant uppercase">COIN SUMMARY</div>
                <div class="text-white font-semibold mt-0.5">${esc(coin.name)} (${esc(coin.tier)})</div>
                <div class="text-on-surface-variant mt-0.5">${esc(coin.networkRole)} · ${esc(coin.consensus)}</div>
              </div>
              <div class="bg-[#060708] border border-outline rounded p-2">
                <div class="text-[9px] text-on-surface-variant uppercase">MARKET MECHANICS</div>
                <div class="text-on-surface-variant mt-0.5">BTC Correlation: <strong class="font-num text-white">${coin.btcCorrelation.toFixed(2)}</strong> · Spread: <strong class="font-num text-white">${(coin.spreadPct || 0).toFixed(2)}%</strong></div>
                <div class="text-on-surface-variant mt-0.5">Max Supply: <strong class="font-num text-white">${coin.maxSupply === null ? 'Not Applicable' : fmtLargeSupply(coin.maxSupply)}</strong></div>
              </div>
              <div class="bg-[#060708] border border-outline rounded p-2">
                <div class="text-[9px] text-on-surface-variant uppercase">SIMULATION NOTICE</div>
                <div class="text-on-surface-variant mt-0.5">Prices, fills &amp; liquidity reflect internal Black Swan simulation rules with <span class="font-num">0.1%</span> execution fee.</div>
              </div>
            </div>
          ` : ''}
        </div>
      </div>
    `;

    // Initialize or re-bind Canvas Candlestick Chart cleanly in Trade tab
    if (tab === 'trade' && global.CryptoTerminalChart) {
      if (cryptoChart) {
        cryptoChart.destroy();
        cryptoChart = null;
      }
      cryptoChart = new global.CryptoTerminalChart('crypto-terminal-canvas', {
        symbol: coin.symbol,
        chartType: state.ui.cryptoChartType || 'candlestick',
        timeframe: state.ui.cryptoTimeframe || 'Full Event',
        indicators: state.ui.cryptoIndicators || { volume: true, ma5: false, ma10: false, ma20: false, ema: false },
        onHoverOhlc: (payload) => {
          const bar = document.getElementById('crypto-ohlc-bar');
          if (bar) bar.innerHTML = formatOhlcHtml(coin, payload);
        }
      });
    }
  }

  function refreshCryptoOrderPreview(coinArg) {
    const coin = coinArg || getCryptoCoin(state.ui.selectedCrypto || 'BTC');
    if (!coin) return;
    const preview = getOrderPreview(coin);
    const valEl = document.getElementById('crypto-prev-val');
    const feeEl = document.getElementById('crypto-prev-fee');
    const totEl = document.getElementById('crypto-prev-total');
    const errEl = document.getElementById('crypto-prev-err');
    if (valEl) valEl.textContent = fmtINR(preview.orderValue || 0);
    if (feeEl) feeEl.textContent = fmtINR(preview.fee || 0);
    if (totEl) totEl.textContent = fmtINR(preview.totalAmount || 0);
    if (errEl) {
      errEl.textContent = preview.error || '';
      if (preview.valid) errEl.classList.add('hidden');
      else errEl.classList.remove('hidden');
    }
  }

  // Global Actions
  global.openCryptoTerminal = function (symbol) {
    const coin = getCryptoCoin(symbol || 'BTC');
    if (!coin) return;
    state.ui.selectedCrypto = coin.symbol;
    cryptoForm.limitPrice = coin.currentPrice.toFixed(2);
    cryptoForm.qty = String(coin.minOrderQty || 0.01);
    if (global.navigateTo) {
      global.navigateTo(`crypto/${coin.symbol}`);
    } else {
      state.ui.activeView = 'crypto-detail';
      renderCryptoTerminalView('INIT');
    }
  };

  global.closeCryptoTerminal = function () {
    state.ui.activeMarketCategory = 'crypto';
    state.ui.cryptoFullscreenChart = false;
    if (global.navigateTo) {
      global.navigateTo('markets/crypto');
    }
  };

  global.selectCryptoCoin = function (symbol) {
    const coin = getCryptoCoin(symbol);
    if (!coin) return;
    state.ui.selectedCrypto = coin.symbol;
    cryptoForm.limitPrice = coin.currentPrice.toFixed(2);
    cryptoForm.qty = String(coin.minOrderQty || 0.01);
    if (global.location && global.history && typeof global.history.replaceState === 'function') {
      try { global.history.replaceState(null, null, `#crypto/${coin.symbol}`); } catch (e) {}
    }
    renderCryptoTerminalView('COIN_SWITCH');
  };

  global.setCryptoTerminalTab = function (tab) {
    state.ui.cryptoTerminalTab = tab || 'trade';
    renderCryptoTerminalView('TAB_SWITCH');
  };

  global.setCryptoBookTab = function (tab) {
    state.ui.cryptoBookTab = tab || 'ladder';
    const coin = getCryptoCoin(state.ui.selectedCrypto || 'BTC');
    const el = document.getElementById('crypto-right-book');
    if (coin && el && CryptoEng) {
      el.innerHTML = buildOrderBookHtml(coin, CryptoEng.getOrderBook(coin.symbol));
    } else {
      renderCryptoTerminalView('BOOK_TAB');
    }
  };

  global.setCryptoBookAggStep = function (step) {
    state.ui.cryptoBookAggStep = Number(step || 1);
    const coin = getCryptoCoin(state.ui.selectedCrypto || 'BTC');
    const el = document.getElementById('crypto-right-book');
    if (coin && el && CryptoEng) {
      el.innerHTML = buildOrderBookHtml(coin, CryptoEng.getOrderBook(coin.symbol));
    }
  };

  global.setCryptoTimeframe = function (tf) {
    state.ui.cryptoTimeframe = tf;
    if (cryptoChart) cryptoChart.setTimeframe(tf);
    renderCryptoTerminalView('TF_SWITCH');
  };

  global.setCryptoChartType = function (t) {
    state.ui.cryptoChartType = t;
    if (cryptoChart) cryptoChart.setChartType(t);
    renderCryptoTerminalView('CHART_TYPE');
  };

  global.toggleCryptoIndicator = function (key) {
    if (!state.ui.cryptoIndicators) state.ui.cryptoIndicators = { volume: true };
    state.ui.cryptoIndicators[key] = !state.ui.cryptoIndicators[key];
    if (cryptoChart) cryptoChart.setIndicators(state.ui.cryptoIndicators);
    renderCryptoTerminalView('INDICATOR_TOGGLE');
  };

  global.zoomCryptoChart = function (factor) {
    if (cryptoChart) cryptoChart.zoomBy(factor);
  };

  global.resetCryptoChart = function () {
    if (cryptoChart) cryptoChart.resetZoom();
  };

  global.toggleCryptoFullscreenChart = function () {
    state.ui.cryptoFullscreenChart = !state.ui.cryptoFullscreenChart;
    renderCryptoTerminalView('FULLSCREEN');
  };

  global.toggleCryptoWatchlistPanel = function () {
    state.ui.cryptoWatchlistOpen = state.ui.cryptoWatchlistOpen === false ? true : false;
    renderCryptoTerminalView('WL_PANEL');
  };

  global.toggleCryptoBottomPanel = function () {
    state.ui.cryptoBottomExpanded = !state.ui.cryptoBottomExpanded;
    renderCryptoTerminalView('BOTTOM_PANEL');
  };

  global.setCryptoWatchlistSearch = function (q) {
    state.ui.cryptoWatchlistSearch = q;
    renderCryptoTerminalView('WL_FILTER');
  };

  global.setCryptoTierFilter = function (tier) {
    state.ui.cryptoTierFilter = tier;
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.setCryptoSearch = function (q) {
    state.ui.cryptoSearch = q;
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.setCryptoSort = function (sort) {
    state.ui.cryptoSort = sort;
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.prefillCryptoLimitPrice = function (price) {
    cryptoForm.orderType = 'LIMIT';
    cryptoForm.limitPrice = Number(price).toFixed(2);
    renderCryptoTerminalView('PREFILL_PRICE');
  };

  global.setCryptoOrderSide = function (side) {
    cryptoForm.side = side === 'SELL' ? 'SELL' : 'BUY';
    renderCryptoTerminalView('ORDER_SIDE');
  };

  global.setCryptoOrderType = function (orderType) {
    const coin = getCryptoCoin(state.ui.selectedCrypto || 'BTC');
    cryptoForm.orderType = orderType === 'LIMIT' ? 'LIMIT' : 'MARKET';
    if (coin && !cryptoForm.limitPrice) cryptoForm.limitPrice = coin.currentPrice.toFixed(2);
    renderCryptoTerminalView('ORDER_TYPE');
  };

  global.setCryptoOrderPct = function (fraction) {
    const coin = getCryptoCoin(state.ui.selectedCrypto || 'BTC');
    if (!coin || !global.TradingEngine) return;
    const dec = coin.qtyDecimals || 4;
    const factor = Math.pow(10, dec);
    const feeRate = global.TradingEngine.getFeeRate();
    if (cryptoForm.side === 'BUY') {
      const freeCash = Math.max(0, round2(state.portfolio.cash - global.TradingEngine.getReservedCash()));
      const px = cryptoForm.orderType === 'LIMIT' ? Number(cryptoForm.limitPrice || coin.currentPrice) : coin.currentPrice;
      const rawQty = px > 0 ? (freeCash * fraction) / (px * (1 + feeRate)) : 0;
      const floored = Math.floor(rawQty * factor) / factor;
      cryptoForm.qty = String(Math.max(coin.minOrderQty || 0.0001, floored));
    } else {
      const held = (state.portfolio.holdings[coin.symbol] && state.portfolio.holdings[coin.symbol].quantity) || 0;
      const locked = global.TradingEngine.getLockedShares(coin.symbol);
      const avail = Math.max(0, held - locked);
      const floored = Math.floor(avail * fraction * factor) / factor;
      cryptoForm.qty = String(floored);
    }
    renderCryptoTerminalView('ORDER_PCT');
  };

  global.updateCryptoQtyInput = function (val) {
    cryptoForm.qty = String(val);
    refreshCryptoOrderPreview();
  };

  global.updateCryptoLimitInput = function (val) {
    cryptoForm.limitPrice = String(val);
    refreshCryptoOrderPreview();
  };

  global.submitCryptoTerminalOrder = function () {
    const coin = getCryptoCoin(state.ui.selectedCrypto || 'BTC');
    if (!coin || !global.TradingEngine) return;
    const res = global.TradingEngine.placeOrder({
      side: cryptoForm.side,
      ticker: coin.symbol,
      orderType: cryptoForm.orderType,
      quantity: Number(cryptoForm.qty),
      limitPrice: cryptoForm.orderType === 'LIMIT' ? Number(cryptoForm.limitPrice || coin.currentPrice) : undefined
    });
    if (!res.success) {
      if (global.showToast) global.showToast(res.error, 'error');
      refreshCryptoOrderPreview(coin);
      return;
    }
    if (global.showToast) {
      if (res.status === 'FILLED') {
        global.showToast(`${cryptoForm.side} filled: ${fmtCoinQty(res.transaction.quantity, coin.qtyDecimals)} ${coin.symbol} @ ${fmtCoinPrice(res.transaction.price)} (Fee ${fmtINR(res.transaction.fee)})`, 'success');
      } else {
        global.showToast(`LIMIT ${cryptoForm.side} order ${res.order.id} placed for ${fmtCoinQty(res.order.quantity, coin.qtyDecimals)} ${coin.symbol} @ ${fmtCoinPrice(res.order.limitPrice)}`, 'info');
      }
    }
    renderCryptoTerminalView('ORDER_SUBMITTED');
  };

  global.cancelCryptoOrder = function (orderId) {
    if (!global.TradingEngine) return;
    const cancelled = global.TradingEngine.cancelOrder(orderId);
    if (cancelled && global.showToast) {
      global.showToast(`Order ${cancelled.id} cancelled.`, 'info');
    }
    renderCryptoTerminalView('ORDER_CANCELLED');
  };

  global.setCryptoViewMode = function (mode) {
    state.ui.cryptoViewMode = mode === 'table' ? 'table' : 'cards';
    if (global.MarketsUI && global.MarketsUI.renderMarketsView) global.MarketsUI.renderMarketsView();
  };

  global.CryptoUI = {
    renderCryptoMarketSection,
    renderCryptoTerminalView,
    getOrderPreview
  };
})(typeof window !== 'undefined' ? window : globalThis);
