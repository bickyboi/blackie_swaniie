/**
 * Black Swan Terminal - ETF Marketplace & Custom 4-Tab Research & Trading Workspace
 */
(function (global) {
  'use strict';

  const EtfData = global.EtfData;
  const EtfEngine = global.EtfEngine;
  const { esc, fmtINR, fmtSignedINR, fmtSignedPct } = global.MarketUtils;
  const { state, round2, getEtf, getAllEtfs } = global.MarketState;
  const { validateAndPreviewOrder } = global.TradingEngine;
  const { getPortfolioSummary, getHoldingForTicker } = global.PortfolioEngine;
  const { renderCard, resolveTone } = global.CardUI;

  let etfChartInstance = null;

  const etfUiState = {
    timeframe: '1D',
    showFullBasket: false,
    basketSearch: '',
    showTradingActivity: false,
    peerSort: 'return-desc',
    side: 'BUY',
    orderType: 'MARKET',
    quantity: 10,
    limitPrice: ''
  };

  // =========================================================================
  // 1. ETF MARKETPLACE LANDING
  // =========================================================================
  function renderEtfsMarketSection() {
    const allEtfs = getAllEtfs();
    const cat = state.ui.etfCategory || 'All';
    const search = (state.ui.etfSearch || '').trim().toLowerCase();

    let list = allEtfs;
    if (cat !== 'All') list = list.filter((e) => e.category === cat);
    if (search) {
      list = list.filter((e) =>
        e.id.toLowerCase().includes(search) ||
        e.ticker.toLowerCase().includes(search) ||
        e.name.toLowerCase().includes(search) ||
        e.category.toLowerCase().includes(search)
      );
    }

    const catBtns = ['All', ...(EtfData.ETF_CATEGORIES || [])].map((c) => {
      const cnt = c === 'All' ? allEtfs.length : allEtfs.filter((e) => e.category === c).length;
      const active = cat === c;
      return `<button onclick="setEtfCategory('${esc(c)}')" class="px-2.5 py-1.5 rounded text-[11px] font-bold cursor-pointer border ${active ? 'bg-[#17202b] text-primary border-primary' : 'bg-[#060708] text-on-surface-variant border-outline hover:text-white'}">${esc(c)} (<span class="font-num">${cnt}</span>)</button>`;
    }).join('');

    const avgRet = allEtfs.length
      ? allEtfs.reduce((s, e) => s + (Number(e.pctChange) || 0), 0) / allEtfs.length
      : 0;
    const sortedEtfs = [...allEtfs].sort((a, b) => (b.pctChange || 0) - (a.pctChange || 0));
    const bestEtf = sortedEtfs[0] || null;
    const summary = getPortfolioSummary();

    return `
      <div class="terminal-panel p-4 mb-3">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <h2 class="text-[18px] font-bold text-white tracking-tight uppercase">ETF MARKETPLACE (<span class="font-num">24</span> SIMULATED ETFS)</h2>
              ${global.BadgeUI ? global.BadgeUI.render({ label: 'Live NAV & Premium/Discount', variant: 'info', size: 'xs', dot: true }) : '<span class="bs-badge bs-badge--xs bs-badge--info">Live NAV &amp; Premium/Discount</span>'}
            </div>
            <p class="text-[12px] text-on-surface-variant mt-0.5">
              Trade <span class="font-num">24</span> simulated Exchange-Traded Funds across Equity, Debt, Commodity, International &amp; Thematic baskets with live constituent attribution.
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <input id="etf-search-input" type="text" value="${esc(search)}" oninput="setEtfSearch(this.value)" placeholder="Search ETF name or ticker..." class="bg-[#060708] border border-outline focus:border-[#4c8f9c] rounded px-3 py-1.5 text-white text-[11px] outline-none w-56"/>
            ${global.CardUI && global.CardUI.renderViewModeToggle ? global.CardUI.renderViewModeToggle(state.ui.etfViewMode || 'cards', 'setEtfViewMode') : ''}
          </div>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3 pt-3 border-t border-outline">
          ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'LISTED ETFS', valueHtml: `<span class="font-num">${allEtfs.length}</span> Baskets` })}
          ${renderCard({ variant: 'perf', layout: 'standard', tone: resolveTone(avgRet), label: 'AVG EVENT RETURN', value: fmtSignedPct(avgRet), valueSizeClass: 'text-[14px] font-bold' })}
          ${renderCard({ variant: 'perf', layout: 'standard', tone: bestEtf ? resolveTone(bestEtf.pctChange) : 'neutral', label: 'TOP PERFORMER', numeric: false, logoHtml: bestEtf && global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: bestEtf.id, name: bestEtf.name, assetType: 'ETF', size: 18 }) : '', valueHtml: bestEtf ? `${esc(bestEtf.ticker)} <span class="font-num">(${fmtSignedPct(bestEtf.pctChange)})</span>` : '--', valueSizeClass: 'text-[12.5px] font-bold' })}
          ${renderCard({ variant: 'terminal', tone: 'cyan', label: 'TEAM ETF VALUE', value: fmtINR(summary.etfMarketValue || 0) })}
        </div>
        <div class="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-outline">${catBtns}</div>
      </div>

      <div class="terminal-panel overflow-hidden">
        ${(state.ui.etfViewMode || 'cards') === 'cards' ? `
          <div class="p-3">
            ${list.length === 0 ? `
              <div class="py-10 text-center text-on-surface-variant text-[12px]">No ETFs match the selected filter.</div>
            ` : `
              <div class="bs-entity-grid">
                ${list.map((e) => {
                  const up = e.pctChange >= 0;
                  return global.CardUI && global.CardUI.renderEntityCard ? global.CardUI.renderEntityCard({
                    assetType: 'ETF',
                    logoAssetType: 'ETF',
                    symbol: e.id,
                    name: e.name,
                    category: e.category,
                    history: e.history,
                    onclick: `openEtfDetail('${e.id}')`,
                    idTagHtml: `<span class="text-[11px] font-num font-medium text-[#8b9aa8]">${esc(e.ticker)}</span>`,
                    topRightHtml: global.BadgeUI ? global.BadgeUI.render({ label: e.liquidity, variant: 'info', size: 'xs' }) : '',
                    subtitle: `Benchmark: ${e.benchmark}`,
                    price: fmtINR(e.currentPrice),
                    unit: 'Spot ETF',
                    changeHtml: `${up ? '▲' : '▼'} ${fmtSignedPct(e.pctChange)}`,
                    metrics: [
                      { label: 'Live NAV', value: fmtINR(e.nav) },
                      { label: 'Prem / Disc', value: fmtSignedPct(e.premiumDiscountPct), tone: e.premiumDiscountPct >= 0 ? 'amber' : 'cyan' },
                      { label: 'Expense', value: `${e.expenseRatioPct.toFixed(2)}%` },
                      { label: 'AUM', value: `₹${Number(e.aumCr).toLocaleString('en-IN')} Cr` }
                    ],
                    ctaLabel: 'Research & Trade ETF'
                  }) : '';
                }).join('')}
              </div>
            `}
          </div>
        ` : `
        <div class="overflow-x-auto">
          <table class="w-full text-left text-[11px] whitespace-nowrap">
            <thead class="bg-[#090b0e] text-on-surface-variant text-[10px] uppercase border-b border-outline">
              <tr>
                <th class="py-2.5 px-3">ETF</th>
                <th class="py-2.5 px-3">Category</th>
                <th class="py-2.5 px-3 text-right">Market Price</th>
                <th class="py-2.5 px-3 text-right">Live NAV</th>
                <th class="py-2.5 px-3 text-right">Prem / Disc</th>
                <th class="py-2.5 px-3 text-right">Event Return</th>
                <th class="py-2.5 px-3 text-right">Expense</th>
                <th class="py-2.5 px-3 text-right">AUM (₹ Cr)</th>
                <th class="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${list.map((e) => {
                const up = e.pctChange >= 0;
                return `
                  <tr onclick="openEtfDetail('${e.id}')" class="hover:bg-[#11161d] cursor-pointer transition-colors">
                    <td class="py-2.5 px-3">
                      <div class="flex items-center gap-2.5">
                        ${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: e.id, name: e.name, assetType: 'ETF', size: 24 }) : ''}
                        <div>
                          <div class="font-bold text-primary"><span class="font-num">${esc(e.id)}</span> <span class="text-on-surface-variant font-normal">(${esc(e.ticker)})</span></div>
                          <div class="text-white font-semibold text-[12px]">${esc(e.name)}</div>
                        </div>
                      </div>
                    </td>
                    <td class="py-2.5 px-3 text-on-surface-variant">${esc(e.category)}</td>
                    <td class="py-2.5 px-3 text-right font-num font-bold text-white">${fmtINR(e.currentPrice)}</td>
                    <td class="py-2.5 px-3 text-right font-num text-on-surface-variant">${fmtINR(e.nav)}</td>
                    <td class="py-2.5 px-3 text-right font-num ${e.premiumDiscountPct >= 0 ? 'text-secondary' : 'text-primary'}">${fmtSignedPct(e.premiumDiscountPct)}</td>
                    <td class="py-2.5 px-3 text-right font-num font-bold ${up ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(e.pctChange)}</td>
                    <td class="py-2.5 px-3 text-right font-num text-white">${e.expenseRatioPct.toFixed(2)}%</td>
                    <td class="py-2.5 px-3 text-right text-on-surface-variant"><span class="font-num">₹${Number(e.aumCr).toLocaleString('en-IN')}</span> Cr</td>
                    <td class="py-2.5 px-3 text-right">
                      <button onclick="event.stopPropagation(); openEtfDetail('${e.id}')" class="bs-btn-accent py-1 px-2.5 text-[10px]">RESEARCH &amp; TRADE →</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
        `}
      </div>
    `;
  }

  // =========================================================================
  // 2. CUSTOM 4-TAB ETF RESEARCH & TRADING WORKSPACE (#view-etf-detail)
  // =========================================================================
  function renderEtfDetailView() {
    const container = document.getElementById('view-etf-detail');
    if (!container) return;

    const etf = getEtf(state.ui.selectedEtf) || getAllEtfs()[0];
    if (!etf) return;

    const activeTab = state.ui.etfDetailTab || 'overview';
    const isWatched = (state.watchlist || []).includes(etf.ticker) || (state.watchlist || []).includes(etf.id);
    const up = etf.pctChange >= 0;
    const summary = getPortfolioSummary();
    const holding = getHoldingForTicker(etf.ticker);

    const tabs = [
      { id: 'overview', label: 'Overview' },
      { id: 'composition', label: 'Composition' },
      { id: 'analysis', label: 'Analysis' },
      { id: 'performance', label: 'Performance' }
    ];

    let tabBody = '';
    if (activeTab === 'composition') tabBody = renderEtfCompositionTab(etf);
    else if (activeTab === 'analysis') tabBody = renderEtfAnalysisTab(etf);
    else if (activeTab === 'performance') tabBody = renderEtfPerformanceTab(etf);
    else tabBody = renderEtfOverviewTab(etf, holding);

    const etfHeroHtml = global.CardUI && global.CardUI.renderDetailHeader
      ? global.CardUI.renderDetailHeader({
          assetType: 'ETF',
          logoAssetType: 'ETF',
          symbol: etf.id,
          category: etf.category,
          backLabel: 'ETF Marketplace',
          backOnclick: "navigateTo('markets/etfs')",
          topLeftExtraHtml: global.BadgeUI ? global.BadgeUI.renderSimulationTag('Simulated ETF Instrument', 'xs') : '<span class="bs-badge bs-badge--xs bs-badge--sim">Simulated ETF Instrument</span>',
          topRightHtml: `
            ${etf.frozen ? (global.BadgeUI ? global.BadgeUI.render({ label: 'Frozen', variant: 'error', size: 'xs', icon: 'cancel' }) : '<span class="bs-badge bs-badge--xs bs-badge--error">Frozen</span>') : (global.BadgeUI ? global.BadgeUI.renderMarketStatus(state.marketStatus, { size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--success">${esc(state.marketStatus)}</span>`)}
            <button onclick="toggleWatchlist('${etf.ticker}')" class="${isWatched ? 'bs-btn-accent' : 'bs-btn-ghost'}">
              ${isWatched ? '★ Watching' : '☆ Watchlist'}
            </button>
          `,
          badgesHtml: [
            global.BadgeUI ? global.BadgeUI.render({ labelHtml: `<span class="font-num">${esc(etf.id)}</span> · ${esc(etf.ticker)}`, variant: 'info', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--info font-num">${esc(etf.id)}</span>`,
            global.BadgeUI ? global.BadgeUI.render({ label: etf.category, variant: 'neutral', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(etf.category)}</span>`
          ],
          title: etf.name,
          subtitleHtml: `Benchmark: <strong class="text-white">${esc(etf.benchmark)}</strong> · Liquidity <strong class="text-white">${esc(etf.liquidity)}</strong>`,
          priceLabel: 'Market Price',
          price: fmtINR(etf.currentPrice),
          changeHtml: `<span class="${up ? 'text-[#6ec498]' : 'text-[#df838d]'}">${fmtSignedINR(etf.absChange)} (${fmtSignedPct(etf.pctChange)})</span>`,
          kpis: [
            { label: 'Live NAV', value: fmtINR(etf.nav) },
            { label: 'Prem / Disc', value: fmtSignedPct(etf.premiumDiscountPct), tone: etf.premiumDiscountPct >= 0 ? 'amber' : 'cyan' },
            { label: 'High / Low', value: `${fmtINR(etf.dayHigh)} / ${fmtINR(etf.dayLow)}` }
          ],
          tabs,
          activeTab,
          tabHandler: 'setEtfDetailTab',
          tabDataAttr: 'data-etf-tab'
        })
      : '';

    container.innerHTML = `
      <div class="space-y-3">
        <!-- Compact Instrument Header -->
        ${etfHeroHtml}

        <div class="grid grid-cols-1 xl:grid-cols-12 gap-3 items-start">
          <div class="xl:col-span-8 space-y-3">${tabBody}</div>
          <div class="xl:col-span-4">${renderPersistentEtfOrderPanel(etf, holding, summary)}</div>
        </div>
      </div>
    `;

    if (activeTab === 'overview' || activeTab === 'performance') {
      setTimeout(() => mountEtfChart(etf), 10);
    }
  }

  function renderEtfOverviewTab(etf, holding) {
    const contribs = [...(etf.lastContributions || [])].sort((a, b) => b.contributionPct - a.contributionPct);
    const topPos = contribs[0];
    const topNeg = contribs[contribs.length - 1];
    const spread = round2(etf.currentPrice * 0.0012);

    return `
      <!-- Chart + Timeframes -->
      <div class="terminal-panel p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-[12px] font-bold text-white">EVENT PRICE MOVEMENT &amp; VOLUME</span>
          <div class="flex gap-1">
            ${[
              { id: '15M', label: '1H' },
              { id: '30M', label: '3H' },
              { id: '1H', label: '6H' },
              { id: '1D', label: 'Full Event' }
            ].map((tf) => `
              <button onclick="setEtfTimeframe('${tf.id}')" class="px-2.5 py-1 rounded text-[10px] ${tf.id !== '1D' ? 'font-num' : ''} font-semibold cursor-pointer border ${etfUiState.timeframe === tf.id ? 'bg-[#192f37] border-[#4b8a98] text-[#dff2f6]' : 'bg-[#060708] text-on-surface-variant border-outline hover:text-white'}">${tf.label}</button>
            `).join('')}
          </div>
        </div>
        <div class="h-[260px] bg-[#060708] border border-outline rounded p-2">
          <canvas id="etf-detail-chart-canvas" class="w-full h-full"></canvas>
        </div>
      </div>

      <!-- Valuation + Trading Snapshot + Event Intelligence -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
        <div class="bs-card bs-card--info is-cyan space-y-2">
          <div class="flex items-center justify-between border-b border-outline pb-1.5">
            <span class="text-[12px] font-bold text-white">ETF VALUATION SNAPSHOT</span>
            <span class="bs-pill is-cyan">NAV ANALYTICS</span>
          </div>
          <div class="flex justify-between"><span class="text-on-surface-variant">Current NAV:</span><strong class="font-num text-white">${fmtINR(etf.nav)}</strong></div>
          <div class="flex justify-between"><span class="text-on-surface-variant">Market Price:</span><strong class="font-num text-white">${fmtINR(etf.currentPrice)}</strong></div>
          <div class="flex justify-between"><span class="text-on-surface-variant">Premium / Discount:</span><strong class="font-num ${etf.premiumDiscountPct >= 0 ? 'text-[#d5a358]' : 'text-[#67b4c3]'}">${fmtSignedPct(etf.premiumDiscountPct)}</strong></div>
          <div class="flex justify-between"><span class="text-on-surface-variant">AUM:</span><strong class="text-white"><span class="font-num">₹${Number(etf.aumCr).toLocaleString('en-IN')}</span> Cr</strong></div>
          <div class="flex justify-between"><span class="text-on-surface-variant">Expense Ratio:</span><strong class="font-num text-white">${etf.expenseRatioPct.toFixed(2)}%</strong></div>
          <div class="flex justify-between"><span class="text-on-surface-variant">Tracking Difference:</span><strong class="font-num text-[#67b4c3]">${fmtSignedPct(round2(etf.pctChange - etf.navReturnPct))}</strong></div>
        </div>

        <div class="bs-card bs-card--info ${resolveTone(etf.pctChange) === 'positive' ? 'is-positive' : resolveTone(etf.pctChange) === 'negative' ? 'is-negative' : 'is-neutral'} space-y-2">
          <div class="flex items-center justify-between border-b border-outline pb-1.5">
            <span class="text-[12px] font-bold text-white">TRADING &amp; EVENT INTELLIGENCE</span>
            <span class="bs-pill ${resolveTone(etf.pctChange) === 'positive' ? 'is-positive' : resolveTone(etf.pctChange) === 'negative' ? 'is-negative' : 'is-neutral'}">${esc(etf.liquidity)}</span>
          </div>
          <div class="flex justify-between"><span class="text-on-surface-variant">Simulated Volume:</span><strong class="font-num text-white">${Number(etf.volume || 0).toLocaleString('en-IN')}</strong></div>
          <div class="flex justify-between"><span class="text-on-surface-variant">Est. Bid/Ask Spread:</span><strong class="font-num text-white">${fmtINR(spread)}</strong></div>
          <div class="flex justify-between"><span class="text-on-surface-variant">Liquidity Tier:</span><strong class="text-[#67b4c3]">${esc(etf.liquidity)}</strong></div>
          <div class="flex justify-between"><span class="text-on-surface-variant">Top Positive Contributor:</span><strong class="text-[#6ec498]">${topPos ? `${esc(topPos.ticker)} (<span class="font-num">${fmtSignedPct(topPos.contributionPct)}</span>)` : '--'}</strong></div>
          <div class="flex justify-between"><span class="text-on-surface-variant">Top Negative Contributor:</span><strong class="text-[#df838d]">${topNeg ? `${esc(topNeg.ticker)} (<span class="font-num">${fmtSignedPct(topNeg.contributionPct)}</span>)` : '--'}</strong></div>
        </div>
      </div>

      <!-- My Position -->
      <div class="terminal-panel p-4 text-[11px]">
        <div class="text-[12px] font-bold text-white border-b border-outline pb-2 mb-2.5">MY TEAM POSITION IN ${esc(etf.ticker)}</div>
        ${!holding ? `
          <div class="text-on-surface-variant">No units currently held in ${esc(etf.ticker)}. Use the Buy/Sell panel to enter a position.</div>
        ` : `
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <div><span class="text-[9px] text-on-surface-variant block">UNITS</span><strong class="font-num text-white text-[13px]">${holding.quantity}</strong></div>
            <div><span class="text-[9px] text-on-surface-variant block">AVG COST</span><strong class="font-num text-white text-[13px]">${fmtINR(holding.avgBuyPrice)}</strong></div>
            <div><span class="text-[9px] text-on-surface-variant block">INVESTED</span><strong class="font-num text-white text-[13px]">${fmtINR(holding.costBasis)}</strong></div>
            <div><span class="text-[9px] text-on-surface-variant block">CURRENT VALUE</span><strong class="font-num text-primary text-[13px]">${fmtINR(holding.marketValue)}</strong></div>
            <div><span class="text-[9px] text-on-surface-variant block">UNREALISED P&amp;L</span><strong class="font-num ${holding.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error'} text-[13px]">${fmtSignedINR(holding.unrealizedPnL)}</strong></div>
          </div>
        `}
      </div>

      <!-- Expandable Trading Activity -->
      <div class="terminal-panel overflow-hidden text-[11px]">
        <button onclick="toggleEtfTradingActivity()" class="w-full p-3 flex items-center justify-between text-left hover:bg-[#15181e] cursor-pointer">
          <span class="font-bold text-white">TRADING ACTIVITY &amp; SIMULATED LIQUIDITY DEPTH</span>
          <span class="text-primary font-bold">${etfUiState.showTradingActivity ? 'HIDE ▲' : 'EXPAND ▼'}</span>
        </button>
        ${etfUiState.showTradingActivity ? `
          <div class="p-3 border-t border-outline grid grid-cols-2 gap-3 bg-[#060708]">
            <div>
              <div class="text-[10px] text-tertiary font-bold mb-1">SIMULATED BIDS</div>
              ${[1, 2, 3].map((i) => `<div class="flex justify-between py-0.5 font-num"><span>${fmtINR(etf.currentPrice - i * spread * 0.5)}</span><span class="text-on-surface-variant">${150 * i}</span></div>`).join('')}
            </div>
            <div>
              <div class="text-[10px] text-error font-bold mb-1">SIMULATED ASKS</div>
              ${[1, 2, 3].map((i) => `<div class="flex justify-between py-0.5 font-num"><span>${fmtINR(etf.currentPrice + i * spread * 0.5)}</span><span class="text-on-surface-variant">${140 * i}</span></div>`).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderEtfCompositionTab(etf) {
    const q = (etfUiState.basketSearch || '').trim().toLowerCase();
    const basket = (etf.basket || []).filter((b) => !q || b.ticker.toLowerCase().includes(q));
    const visible = etfUiState.showFullBasket ? basket : basket.slice(0, 5);
    const colors = ['#00e5ff', '#00e676', '#ff9800', '#a371f7', '#ff3d57', '#8b949e'];

    return `
      <div class="terminal-panel p-4 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-[12px] font-bold text-white">UNDERLYING ETF BASKET (<span class="font-num">100%</span> LOCKED)</span>
          <input type="text" value="${esc(etfUiState.basketSearch)}" oninput="setEtfBasketSearch(this.value)" placeholder="Search constituent..." class="bg-[#060708] border border-outline rounded px-2.5 py-1 text-white text-[11px] outline-none w-48"/>
        </div>
        <div class="w-full h-4 rounded overflow-hidden flex bg-[#060708] border border-outline">
          ${(etf.basket || []).map((b, i) => `<div title="${esc(b.ticker)}: ${b.weightPct}%" style="width:${b.weightPct}%;background:${colors[i % colors.length]};" class="h-full"></div>`).join('')}
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-[11px]">
            <thead class="bg-[#0b0e12] text-on-surface-variant border-b border-outline uppercase text-[10px]">
              <tr>
                <th class="py-2 px-2.5">Underlying Instrument</th>
                <th class="py-2 px-2.5 text-right">Weight %</th>
                <th class="py-2 px-2.5 text-right">Current Price (INR)</th>
                <th class="py-2 px-2.5 text-right">NAV Contribution</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${visible.map((b) => {
                const val = EtfEngine.getUnderlyingVal(b.ticker);
                const cObj = (etf.lastContributions || []).find((x) => x.ticker === b.ticker);
                const cPct = cObj ? cObj.contributionPct : 0;
                return `
                  <tr>
                    <td class="py-2 px-2.5 font-bold text-primary"><span class="inline-flex items-center gap-2">${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: b.ticker, name: val.label || b.ticker, size: 20 }) : ''}<span>${esc(b.ticker)}</span></span></td>
                    <td class="py-2 px-2.5 text-right font-num text-white font-bold">${b.weightPct.toFixed(1)}%</td>
                    <td class="py-2 px-2.5 text-right font-num text-white">${fmtINR(val.valueInr)}</td>
                    <td class="py-2 px-2.5 text-right font-num font-bold ${cPct >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(cPct)}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
        ${basket.length > 5 ? `
          <button onclick="toggleEtfFullBasket()" class="text-[11px] text-primary font-bold cursor-pointer">${etfUiState.showFullBasket ? 'Show Top <span class="font-num">5</span> Only ▲' : `Show All <span class="font-num">${basket.length}</span> Constituents ▼`}</button>
        ` : ''}
      </div>
    `;
  }

  function renderEtfAnalysisTab(etf) {
    return `
      <div class="terminal-panel p-4 space-y-3 text-[11px]">
        <div class="text-[12px] font-bold text-white border-b border-outline pb-2">RISK, VALUATION, TRACKING &amp; COST ANALYSIS</div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div class="bs-card bs-card--info is-amber space-y-1.5">
            <div class="text-[#d5a358] font-bold">RISK PROFILE</div>
            <div class="flex justify-between"><span class="text-on-surface-variant">Risk Classification:</span><strong class="text-white">${esc(etf.riskLevel)}</strong></div>
            <div class="flex justify-between"><span class="text-on-surface-variant">Liquidity Classification:</span><strong class="text-white">${esc(etf.liquidity)}</strong></div>
            <div class="flex justify-between"><span class="text-on-surface-variant">Currency / Rate Exposure:</span><strong class="text-white">${etf.category === 'International' ? 'USD/INR FX' : etf.category === 'Debt' ? 'Interest Rate / Yield Curve' : 'Domestic Market'}</strong></div>
          </div>
          <div class="bs-card bs-card--info is-cyan space-y-1.5">
            <div class="text-[#67b4c3] font-bold">VALUATION &amp; TRACKING</div>
            <div class="flex justify-between"><span class="text-on-surface-variant">NAV vs Market Price:</span><strong class="text-white"><span class="font-num">${fmtINR(etf.nav)}</span> vs <span class="font-num">${fmtINR(etf.currentPrice)}</span></strong></div>
            <div class="flex justify-between"><span class="text-on-surface-variant">Premium / Discount:</span><strong class="font-num ${etf.premiumDiscountPct >= 0 ? 'text-[#d5a358]' : 'text-[#67b4c3]'}">${fmtSignedPct(etf.premiumDiscountPct)}</strong></div>
            <div class="flex justify-between"><span class="text-on-surface-variant">NAV Return vs Market Return:</span><strong class="text-white"><span class="font-num">${fmtSignedPct(etf.navReturnPct)}</span> vs <span class="font-num">${fmtSignedPct(etf.pctChange)}</span></strong></div>
          </div>
        </div>
      </div>
    `;
  }

  function renderEtfPerformanceTab(etf) {
    const peers = getAllEtfs().filter((p) => p.category === etf.category).sort((a, b) => b.pctChange - a.pctChange);
    return `
      <div class="terminal-panel p-4 space-y-3">
        <div class="text-[12px] font-bold text-white border-b border-outline pb-2">EVENT PERFORMANCE &amp; PEER COMPARISON (${esc(etf.category)})</div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-[11px]">
            <thead class="bg-[#0b0e12] text-on-surface-variant border-b border-outline uppercase text-[10px]">
              <tr>
                <th class="py-2 px-2.5">ETF Name</th>
                <th class="py-2 px-2.5 text-right">Event Return</th>
                <th class="py-2 px-2.5 text-right">NAV Return</th>
                <th class="py-2 px-2.5 text-center">Risk</th>
                <th class="py-2 px-2.5 text-right">Expense</th>
                <th class="py-2 px-2.5 text-right">AUM</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${peers.map((p) => `
                <tr onclick="openEtfDetail('${p.id}')" class="hover:bg-[#11161d] cursor-pointer ${p.id === etf.id ? 'bg-[#17202b]' : ''}">
                  <td class="py-2 px-2.5 font-bold text-white"><span class="font-num">${esc(p.id)}</span> — ${esc(p.name)}</td>
                  <td class="py-2 px-2.5 text-right font-num font-bold ${p.pctChange >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(p.pctChange)}</td>
                  <td class="py-2 px-2.5 text-right font-num ${p.navReturnPct >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(p.navReturnPct)}</td>
                  <td class="py-2 px-2.5 text-center text-on-surface-variant">${esc(p.riskLevel)}</td>
                  <td class="py-2 px-2.5 text-right font-num text-white">${p.expenseRatioPct.toFixed(2)}%</td>
                  <td class="py-2 px-2.5 text-right text-on-surface-variant"><span class="font-num">₹${Number(p.aumCr).toLocaleString('en-IN')}</span> Cr</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderPersistentEtfOrderPanel(etf, holding, summary) {
    const prev = validateAndPreviewOrder({
      side: etfUiState.side,
      ticker: etf.ticker,
      orderType: etfUiState.orderType,
      quantity: etfUiState.quantity,
      limitPrice: etfUiState.limitPrice
    });
    const isBuy = etfUiState.side === 'BUY';

    return `
      <div class="terminal-panel p-4 space-y-3">
        <div class="flex items-center justify-between border-b border-outline pb-2">
          <span class="text-white font-bold text-[13px]">TRADE ${esc(etf.ticker)}</span>
          <span class="text-[10px] text-primary"><span class="font-num">0.1%</span> FEE</span>
        </div>
        <div class="grid grid-cols-2 gap-1 bg-[#060708] p-1 rounded border border-outline">
          <button onclick="setEtfTradeSide('BUY')" class="py-2 rounded font-bold text-[11px] cursor-pointer ${isBuy ? 'bg-tertiary text-black' : 'text-on-surface-variant hover:text-white'}">BUY ETF</button>
          <button onclick="setEtfTradeSide('SELL')" class="py-2 rounded font-bold text-[11px] cursor-pointer ${!isBuy ? 'bg-error text-white' : 'text-on-surface-variant hover:text-white'}">SELL ETF</button>
        </div>
        <div>
          <div class="flex justify-between text-[10px] text-on-surface-variant mb-1">
            <span>QUANTITY (UNITS)</span>
            <span>${isBuy ? `Cash: <span class="font-num">${fmtINR(summary.freeCash)}</span>` : `Held: <span class="font-num">${holding ? holding.quantity : 0}</span>`}</span>
          </div>
          <input id="etf-qty-input" type="number" min="1" step="1" value="${esc(etfUiState.quantity)}" oninput="updateEtfQty(this.value)" class="w-full bg-[#060708] border border-outline focus:border-primary rounded px-3 py-2 text-white font-num text-[13px] outline-none"/>
        </div>
        <div class="bg-[#060708] p-3 rounded border border-outline space-y-1.5 text-[11px]">
          <div class="flex justify-between text-on-surface-variant"><span>Market Price:</span><span class="text-white font-num font-bold">${fmtINR(etf.currentPrice)}</span></div>
          <div class="flex justify-between text-on-surface-variant"><span>Order Value:</span><span class="text-white font-num">${fmtINR(prev.orderValue)}</span></div>
          <div class="flex justify-between text-on-surface-variant"><span>Transaction Fee (<span class="font-num">0.1%</span>):</span><span class="text-secondary font-num">${fmtINR(prev.fee)}</span></div>
          <div class="flex justify-between border-t border-outline pt-1.5 text-white font-bold"><span>${isBuy ? 'Total Debit:' : 'Net Proceeds:'}</span><span class="font-num ${isBuy ? 'text-primary' : 'text-tertiary'}">${fmtINR(prev.totalAmount)}</span></div>
        </div>
        <div class="${prev.valid ? 'hidden' : ''} p-2 rounded bg-error/15 border border-error/50 text-error text-[11px]">${esc(prev.error)}</div>
        <button onclick="requestEtfOrderConfirmation('${etf.ticker}')" ${!prev.valid ? 'disabled' : ''} class="w-full py-2.5 rounded font-extrabold text-[12px] cursor-pointer disabled:opacity-40 ${isBuy ? 'bg-tertiary text-black' : 'bg-error text-white'}">
          ${isBuy ? 'REVIEW BUY ETF →' : 'REVIEW SELL ETF →'}
        </button>
      </div>
    `;
  }

  function mountEtfChart(etf) {
    const canvas = document.getElementById('etf-detail-chart-canvas');
    if (!canvas || !global.StockMarketChart || !etf) return;
    try {
      if (etfChartInstance) etfChartInstance.destroy();
      etfChartInstance = new global.StockMarketChart('etf-detail-chart-canvas', {
        ticker: etf.id,
        chartType: 'area',
        timeframe: etfUiState.timeframe || '1D',
        showVolume: true
      });
    } catch (e) {}
  }

  global.openEtfDetail = function (idOrTicker) {
    const etf = getEtf(idOrTicker);
    if (!etf) return;
    state.ui.selectedEtf = etf.id;
    state.ui.etfDetailTab = state.ui.etfDetailTab || 'overview';
    if (global.navigateTo) global.navigateTo(`etf/${etf.id}`);
  };
  global.setEtfCategory = function (c) { state.ui.etfCategory = c; if (global.MarketsUI) global.MarketsUI.renderMarketsView(); };
  global.setEtfViewMode = function (mode) { state.ui.etfViewMode = mode === 'table' ? 'table' : 'cards'; if (global.MarketsUI) global.MarketsUI.renderMarketsView(); };
  global.setEtfSearch = function (q) { state.ui.etfSearch = q; if (global.MarketsUI) global.MarketsUI.renderMarketsView(); };
  global.setEtfDetailTab = function (t) { state.ui.etfDetailTab = t; renderEtfDetailView(); };
  global.setEtfTimeframe = function (tf) { etfUiState.timeframe = tf; renderEtfDetailView(); };
  global.toggleEtfTradingActivity = function () { etfUiState.showTradingActivity = !etfUiState.showTradingActivity; renderEtfDetailView(); };
  global.toggleEtfFullBasket = function () { etfUiState.showFullBasket = !etfUiState.showFullBasket; renderEtfDetailView(); };
  global.setEtfBasketSearch = function (q) { etfUiState.basketSearch = q; renderEtfDetailView(); };
  global.setEtfTradeSide = function (s) { etfUiState.side = s; renderEtfDetailView(); };
  global.updateEtfQty = function (q) { etfUiState.quantity = q; renderEtfDetailView(); };
  global.requestEtfOrderConfirmation = function (ticker) {
    if (global._sharedTradeFormState) {
      global._sharedTradeFormState.side = etfUiState.side;
      global._sharedTradeFormState.orderType = etfUiState.orderType;
      global._sharedTradeFormState.quantity = etfUiState.quantity;
    }
    if (global.requestOrderConfirmation) global.requestOrderConfirmation(ticker);
  };

  global.EtfUI = {
    renderEtfsMarketSection,
    renderEtfDetailView
  };
})(typeof window !== 'undefined' ? window : globalThis);
