/**
 * Black Swan Terminal - Commodities Market Landing & Commodity Detail UI
 * Renders the 6-instrument Commodities Market landing page (with equal-weighted
 * simulation performance indices, filters, sorting, mini charts, and shared Buy drawer)
 * plus the dedicated Commodity Detail page without altering Equity UI.
 */
(function (global) {
  'use strict';

  const { COMMODITY_CATEGORIES, SIMULATION_CONFIG } = global.MarketData;
  const { esc, fmtINR, fmtSignedINR, fmtSignedPct, fmtTime, fmtCountdown } = global.MarketUtils;
  const { state, getCommodity, getAllCommodities } = global.MarketState;
  const { getCommodityOverviewMetrics, getSecondsUntilNextTick } = global.MarketSimulation;
  const { validateAndPreviewOrder } = global.TradingEngine;
  const { getPortfolioSummary, getHoldingForTicker } = global.PortfolioEngine;
  const { renderCard, resolveTone } = global.CardUI;

  let commodityChartInstance = null;

  const commDetailState = {
    chartType: 'candlestick',
    timeframe: '1D',
    drawerOpen: false,
    drawerTicker: null
  };

  function fmtUnitPrice(price, unitLower) {
    return `${fmtINR(price)} / ${unitLower}`;
  }

  function getFormState() {
    if (!global._sharedTradeFormState) {
      global._sharedTradeFormState = {
        side: 'BUY',
        orderType: 'MARKET',
        quantity: 1,
        limitPrice: ''
      };
    }
    return global._sharedTradeFormState;
  }

  function getFilteredAndSortedCommodities() {
    let list = getAllCommodities();
    const cat = state.ui.commodityCategory || 'All';
    const sortBy = state.ui.commoditySort || 'default';

    if (cat !== 'All') {
      list = list.filter((c) => c.category === cat);
    }

    if (sortBy === 'gainers') {
      list = [...list].sort((a, b) => b.pctChange - a.pctChange);
    } else if (sortBy === 'losers') {
      list = [...list].sort((a, b) => a.pctChange - b.pctChange);
    } else if (sortBy === 'highest-price') {
      list = [...list].sort((a, b) => b.currentPrice - a.currentPrice);
    } else if (sortBy === 'lowest-price') {
      list = [...list].sort((a, b) => a.currentPrice - b.currentPrice);
    } else if (sortBy === 'highest-volatility') {
      list = [...list].sort((a, b) => (b.volatilityScore - a.volatilityScore) || (b.volatilityFactor - a.volatilityFactor));
    }

    return list;
  }

  // =========================================================================
  // COMMODITIES MARKET LANDING PAGE (Inside #view-markets -> commodities)
  // =========================================================================
  function renderCommoditiesMarketSection() {
    const metrics = getCommodityOverviewMetrics();
    const summary = getPortfolioSummary();
    const list = getFilteredAndSortedCommodities();
    const activeCat = state.ui.commodityCategory || 'All';
    const activeSort = state.ui.commoditySort || 'default';
    const tradingAllowed = state.marketStatus === 'OPEN' || state.marketStatus === 'EMERGENCY TRADING';

    const perfCard = (title, retVal, subtitle) => {
      const tone = resolveTone(retVal);
      const icon = retVal > 0 ? 'trending_up' : retVal < 0 ? 'trending_down' : 'horizontal_rule';
      return renderCard({
        variant: 'perf',
        tone,
        icon,
        label: title,
        badgeHtml: '<span class="bs-pill is-neutral text-[9px]">SIM INDEX</span>',
        value: fmtSignedPct(retVal),
        valueSizeClass: 'text-[22px] font-bold',
        sub: subtitle
      });
    };

    const drawerHtml = (commDetailState.drawerOpen && commDetailState.drawerTicker)
      ? renderSharedCommodityDrawer(getCommodity(commDetailState.drawerTicker), summary, tradingAllowed)
      : '';

    return `
      <!-- A. Commodities Market Header -->
      <div class="terminal-panel p-4 flex flex-col gap-3">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div class="flex items-center gap-2.5 flex-wrap">
              <h2 class="text-[18px] font-bold text-white">Commodities Market</h2>
              ${global.BadgeUI ? global.BadgeUI.render({ labelHtml: '<span class="font-num">6</span> Tradable Instruments', variant: 'info', size: 'xs' }) : '<span class="bs-badge bs-badge--xs bs-badge--info"><span class="font-num">6</span> Tradable Instruments</span>'}
            </div>
            <p class="text-[12px] text-on-surface-variant mt-0.5">Trade precious metals, energy and industrial commodities.</p>
          </div>

          <div class="flex flex-wrap items-center gap-3 text-[11px]">
            <div class="bg-[#060708] border border-outline rounded px-3 py-1.5">
              <span class="text-on-surface-variant">TOTAL:</span> <strong class="font-num text-white">${metrics.total}</strong>
            </div>
            <div class="bg-[#060708] border border-outline rounded px-3 py-1.5">
              <span class="text-tertiary font-bold">▲ <span class="font-num">${metrics.rising}</span> RISING</span>
              <span class="text-outline mx-1.5">|</span>
              <span class="text-error font-bold">▼ <span class="font-num">${metrics.falling}</span> FALLING</span>
            </div>
            <div class="bg-[#060708] border border-outline rounded px-3 py-1.5">
              <span class="text-on-surface-variant">OVERALL MOVE:</span>
              <strong class="font-num ${metrics.overallReturn >= 0 ? 'text-tertiary' : 'text-error'} ml-1">${fmtSignedPct(metrics.overallReturn)}</strong>
            </div>
            <div class="bg-[#060708] border border-outline rounded px-3 py-1.5">
              <span class="text-on-surface-variant">AVAILABLE CASH:</span>
              <strong class="font-num text-primary ml-1">${fmtINR(summary.availableCash)}</strong>
            </div>
          </div>
        </div>
      </div>

      <!-- B. Simulation Performance Indices Overview -->
      <div class="flex items-center justify-between px-1">
        <span class="text-[11px] text-on-surface-variant uppercase font-bold">COMMODITIES SIMULATION PERFORMANCE INDICES (EQUAL-WEIGHTED • NOT LIVE EXCHANGE INDICES)</span>
        <span class="text-[11px] text-on-surface-variant">Commodity Allocation: <strong class="font-num text-white">${summary.commodityAllocationPct.toFixed(2)}%</strong> (<span class="font-num">${fmtINR(summary.commodityMarketValue)}</span>)</span>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        ${perfCard('COMMODITIES MARKET', metrics.overallReturn, 'All 6 Instruments (Equal-Weighted)')}
        ${perfCard('PRECIOUS METALS', metrics.preciousMetalsReturn, 'Gold & Silver')}
        ${perfCard('ENERGY COMMODITIES', metrics.energyReturn, 'Crude Oil & Natural Gas')}
        ${perfCard('INDUSTRIAL METALS', metrics.industrialMetalsReturn, 'Copper & Aluminium')}
      </div>

      <!-- Filters & Sorting Toolbar -->
      <div class="terminal-panel p-3 flex flex-wrap items-center justify-between gap-3 bg-surface-elevated">
        <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
          <button onclick="setCommodityCategoryFilter('All')" class="px-3 py-1.5 rounded border cursor-pointer ${activeCat === 'All' ? 'bg-[#192f37] border-[#4b8a98] text-[#dff2f6] font-semibold' : 'bg-[#060708] border-outline text-on-surface-variant hover:text-white'}">All (<span class="font-num">6</span>)</button>
          <button onclick="setCommodityCategoryFilter('Precious Metal')" class="px-3 py-1.5 rounded border cursor-pointer ${activeCat === 'Precious Metal' ? 'bg-[#192f37] border-[#4b8a98] text-[#dff2f6] font-semibold' : 'bg-[#060708] border-outline text-on-surface-variant hover:text-white'}">Precious Metals</button>
          <button onclick="setCommodityCategoryFilter('Energy')" class="px-3 py-1.5 rounded border cursor-pointer ${activeCat === 'Energy' ? 'bg-[#192f37] border-[#4b8a98] text-[#dff2f6] font-semibold' : 'bg-[#060708] border-outline text-on-surface-variant hover:text-white'}">Energy</button>
          <button onclick="setCommodityCategoryFilter('Industrial Metal')" class="px-3 py-1.5 rounded border cursor-pointer ${activeCat === 'Industrial Metal' ? 'bg-[#192f37] border-[#4b8a98] text-[#dff2f6] font-semibold' : 'bg-[#060708] border-outline text-on-surface-variant hover:text-white'}">Industrial Metals</button>
        </div>

        <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span class="text-on-surface-variant">SORT:</span>
          ${[
            { id: 'default', label: 'Default' },
            { id: 'gainers', label: 'Top Gainers' },
            { id: 'losers', label: 'Top Losers' },
            { id: 'highest-price', label: 'Highest Price' },
            { id: 'lowest-price', label: 'Lowest Price' },
            { id: 'highest-volatility', label: 'Highest Volatility' }
          ].map((s) => `
            <button onclick="setCommoditySort('${s.id}')" class="px-2.5 py-1 rounded border cursor-pointer ${activeSort === s.id ? 'bg-[#192f37] border-[#4b8a98] text-[#dff2f6] font-semibold' : 'bg-[#060708] border-outline text-on-surface-variant hover:text-white'}">${esc(s.label)}</button>
          `).join('')}
        </div>
      </div>

      <!-- C. Commodity Instrument Cards Grid -->
      <div id="commodities-cards-grid" class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        ${list.map((c) => renderCommodityCard(c, tradingAllowed)).join('')}
      </div>

      ${drawerHtml}
    `;
  }

  function renderCommodityCard(c, tradingAllowed) {
    const isUp = c.pctChange >= 0;
    const holding = getHoldingForTicker(c.symbol);

    const volVariant = c.volatilityLabel === 'Very High'
      ? 'error'
      : (c.volatilityLabel === 'High' || c.volatilityLabel === 'Medium-High')
        ? 'warning'
        : 'info';

    const volBadge = global.BadgeUI
      ? global.BadgeUI.render({ label: `${c.volatilityLabel} Vol`, variant: volVariant, size: 'xs', className: 'shrink-0' })
      : `<span class="bs-badge bs-badge--xs bs-badge--${volVariant} shrink-0">${esc(c.volatilityLabel)} Vol</span>`;

    const holdChipHtml = holding
      ? `<span class="bs-badge bs-badge--xs bs-badge--success font-num">${holding.quantity.toFixed(2)} ${esc(c.unitLower)}</span>`
      : '';

    return global.CardUI && global.CardUI.renderEntityCard
      ? global.CardUI.renderEntityCard({
          assetType: 'COMMODITY',
          logoAssetType: 'COMMODITY',
          symbol: c.symbol,
          name: c.name,
          category: c.category,
          history: c.history,
          attrs: `data-commodity-card="${esc(c.symbol)}"`,
          onclick: `openCommodityDetail('${esc(c.symbol)}')`,
          idTagHtml: `<span class="text-[11px] font-num font-medium text-[#8b9aa8]">${esc(c.symbol)}</span>`,
          topRightHtml: `${holdChipHtml} ${volBadge}`,
          price: fmtINR(c.currentPrice),
          unit: `/ ${c.unitLower}`,
          changeHtml: `${isUp ? '▲' : '▼'} ${fmtSignedINR(c.absChange)} (${fmtSignedPct(c.pctChange)})`,
          metrics: [
            { label: 'Today High', value: fmtUnitPrice(c.dayHigh, c.unitLower), tone: 'positive' },
            { label: 'Today Low', value: fmtUnitPrice(c.dayLow, c.unitLower), tone: 'negative' },
            { label: 'Sim Volume', value: `${c.volume.toLocaleString('en-IN')} ${c.unitLower}` },
            { label: 'Min Unit', value: `0.01 ${c.unitLower}` }
          ],
          ctaLabel: 'Open Terminal',
          footerRightHtml: `
            <button type="button" onclick="event.stopPropagation(); openCommodityBuyDrawer('${esc(c.symbol)}')" ${tradingAllowed ? '' : 'disabled'} class="px-2.5 py-1 rounded bg-[#0b0f14]/85 backdrop-blur-sm border border-[#3a7c5e] hover:bg-[#173628] text-[#7ed4a7] text-[10.5px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
              Buy ${esc(c.symbol)}
            </button>
          `
        })
      : '';
  }

  function bindCommoditySparklines() {
    const list = getFilteredAndSortedCommodities();
    list.forEach((c) => {
      const canvas = document.getElementById(`comm-spark-${c.symbol}`);
      if (canvas && global.MiniSparklineChart) {
        new global.MiniSparklineChart(`comm-spark-${c.symbol}`, c.symbol);
      }
    });
  }

  // =========================================================================
  // INDIVIDUAL COMMODITY DETAIL PAGE (#view-commodity-detail)
  // =========================================================================
  function renderCommodityDetailView() {
    const root = document.getElementById('commodity-detail-root');
    if (!root) return;

    const comm = getCommodity(state.ui.selectedCommodity) || getAllCommodities()[0];
    if (!comm) return;

    const holding = getHoldingForTicker(comm.symbol);
    const summary = getPortfolioSummary();
    const tradingAllowed = state.marketStatus === 'OPEN' || state.marketStatus === 'EMERGENCY TRADING';
    const chgCls = comm.absChange > 0 ? 'text-tertiary' : comm.absChange < 0 ? 'text-error' : 'text-on-surface-variant';
    const commTxns = state.transactions.filter((t) => t.ticker === comm.symbol);
    const relevantNews = state.news.filter((n) =>
      (n.affectedStocks && n.affectedStocks.includes(comm.symbol)) ||
      (n.affectedSectors && n.affectedSectors.includes(comm.category))
    );

    const drawerHtml = commDetailState.drawerOpen
      ? renderSharedCommodityDrawer(comm, summary, tradingAllowed)
      : '';

    const chgClsHero = comm.absChange > 0 ? 'text-[#6ec498]' : comm.absChange < 0 ? 'text-[#df838d]' : 'text-[#8b949e]';
    const switcherHtml = `
      <select onchange="openCommodityDetail(this.value)" aria-label="Select commodity" class="bg-[#090c10] border border-white/10 rounded px-2.5 py-1 text-white text-[11px] font-medium cursor-pointer outline-none focus:border-[#5ea4b3]">
        ${getAllCommodities().map((c) => `<option value="${esc(c.symbol)}" ${c.symbol === comm.symbol ? 'selected' : ''}>${esc(c.symbol)} — ${esc(c.name)} (${fmtUnitPrice(c.currentPrice, c.unitLower)})</option>`).join('')}
      </select>
      ${global.BadgeUI ? global.BadgeUI.renderSimulationTag('Simulated Commodity Exchange • Not Live MCX/COMEX', 'xs') : '<span class="bs-badge bs-badge--xs bs-badge--sim">Simulated Commodity Exchange</span>'}
    `;
    const heroHeaderHtml = global.CardUI && global.CardUI.renderDetailHeader
      ? global.CardUI.renderDetailHeader({
          assetType: 'COMMODITY',
          logoAssetType: 'COMMODITY',
          symbol: comm.symbol,
          category: comm.category,
          backLabel: 'Commodities Market',
          backOnclick: "setMarketCategory('commodities')",
          topLeftExtraHtml: switcherHtml,
          topRightHtml: `
            <span class="text-[#8b949e]">NEXT TICK: <strong class="font-num text-[#cce7ee] sim-tick-countdown">${fmtCountdown(getSecondsUntilNextTick())}</strong></span>
            ${global.BadgeUI ? global.BadgeUI.renderMarketStatus(state.marketStatus, { size: 'xs' }) : `<span class="bs-badge bs-badge--xs ${tradingAllowed ? 'bs-badge--success' : 'bs-badge--error'}">${esc(state.marketStatus)}</span>`}
          `,
          badgesHtml: [
            global.BadgeUI ? global.BadgeUI.render({ label: comm.symbol, variant: 'info', size: 'xs', mono: true }) : `<span class="bs-badge bs-badge--xs bs-badge--info font-num">${esc(comm.symbol)}</span>`,
            global.BadgeUI ? global.BadgeUI.render({ label: comm.category, variant: 'neutral', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(comm.category)}</span>`,
            global.BadgeUI ? global.BadgeUI.render({ label: `${comm.volatilityLabel} Volatility`, variant: comm.volatilityLabel === 'Very High' ? 'error' : (comm.volatilityLabel === 'High' || comm.volatilityLabel === 'Medium-High') ? 'warning' : 'info', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--warning">${esc(comm.volatilityLabel)} Volatility</span>`
          ],
          title: comm.name,
          subtitleHtml: `Trading Unit: <strong class="text-[#e6edf3]">${esc(comm.unit)}</strong> · Opening <span class="font-num text-[#e6edf3]">${fmtUnitPrice(comm.openingPrice, comm.unitLower)}</span> · Vol <span class="font-num text-[#e6edf3]">${comm.volume.toLocaleString('en-IN')}</span> ${esc(comm.unitLower)}`,
          priceLabel: `Spot Quote (${comm.unit})`,
          price: fmtINR(comm.currentPrice),
          unit: `/ ${comm.unitLower}`,
          changeHtml: `<span class="${chgClsHero}">${comm.absChange >= 0 ? '▲' : '▼'} ${fmtSignedINR(comm.absChange)} (${fmtSignedPct(comm.pctChange)})</span>`,
          kpis: [
            { label: 'Day High', value: fmtUnitPrice(comm.dayHigh, comm.unitLower), tone: 'positive' },
            { label: 'Day Low', value: fmtUnitPrice(comm.dayLow, comm.unitLower), tone: 'negative' },
            { label: 'Held', value: holding ? `${holding.quantity.toFixed(2)} ${comm.unitLower}` : `0.00 ${comm.unitLower}`, tone: holding ? 'cyan' : 'neutral' }
          ]
        })
      : '';

    root.innerHTML = `
      <div class="flex flex-col gap-3 pb-20">
        <!-- Top Header -->
        ${heroHeaderHtml}

        <!-- Price Stats Strip -->
        ${global.CardUI && global.CardUI.renderMetricStrip ? global.CardUI.renderMetricStrip([
          { label: 'Opening Price', value: fmtUnitPrice(comm.openingPrice, comm.unitLower) },
          { label: 'Today High', value: fmtUnitPrice(comm.dayHigh, comm.unitLower), tone: 'positive' },
          { label: 'Today Low', value: fmtUnitPrice(comm.dayLow, comm.unitLower), tone: 'negative' },
          { label: 'Sim Volume', value: `${comm.volume.toLocaleString('en-IN')} ${comm.unitLower}`, tone: 'cyan' },
          { label: 'Min Increment', value: `0.01 ${comm.unitLower}`, tone: 'amber' }
        ], 5) : ''}

        <!-- Interactive Chart -->
        <div class="terminal-panel flex flex-col">
          <div class="panel-header flex-wrap h-auto py-2 gap-2">
            <div class="flex items-center gap-2">
              <span class="text-white font-bold text-[12px]">${esc(comm.symbol)} PRICE CHART (₹ / ${esc(comm.unitLower)})</span>
              <div class="flex gap-1 text-[10px] bg-[#060708] p-0.5 rounded border border-outline">
                ${['candlestick', 'line', 'area'].map((ct) => `
                  <button onclick="setCommodityChartType('${ct}')" class="px-2 py-0.5 rounded uppercase cursor-pointer ${commDetailState.chartType === ct ? 'bg-[#192f37] text-[#dff2f6] font-semibold' : 'text-on-surface-variant hover:text-white'}">${ct === 'candlestick' ? 'Candles' : ct}</button>
                `).join('')}
              </div>
            </div>
            <div class="flex items-center gap-1 text-[11px]">
              ${['5M', '15M', '30M', '1H', '1D'].map((tf) => `
                <button onclick="setCommodityTimeframe('${tf}')" class="px-2 py-0.5 rounded cursor-pointer ${commDetailState.timeframe === tf ? 'bg-[#192f37] text-[#dff2f6] font-semibold' : 'text-on-surface-variant hover:text-white'}">${tf}</button>
              `).join('')}
            </div>
          </div>
          <div class="h-[360px] bg-[#060708] p-2">
            <canvas id="commodity-detail-chart-canvas" class="w-full h-full block cursor-crosshair"></canvas>
          </div>
        </div>

        <!-- Drivers + Position + News -->
        <div class="grid grid-cols-1 xl:grid-cols-12 gap-3">
          <div class="xl:col-span-4 terminal-panel p-4 flex flex-col gap-2.5">
            <div class="border-b border-outline pb-2 text-[11px] font-bold text-white uppercase">KEY MARKET DRIVERS (${esc(comm.name.toUpperCase())})</div>
            <ul class="space-y-1.5 text-[12px] text-on-surface-variant">
              ${comm.drivers.map((d) => `<li class="flex items-center gap-2"><span class="w-1.5 h-1.5 rounded-full bg-primary"></span><span>${esc(d)}</span></li>`).join('')}
            </ul>
            <div class="mt-2 pt-2 border-t border-outline text-[11px] text-on-surface-variant">
              Category Sensitivity: <strong class="font-num text-white">${comm.categorySensitivity.toFixed(2)}x</strong>
            </div>
          </div>

          <div class="xl:col-span-4 terminal-panel p-4 text-[12px] flex flex-col justify-between gap-2.5">
            <div class="border-b border-outline pb-2 text-[11px] font-bold text-white uppercase">YOUR POSITION IN ${esc(comm.symbol)}</div>
            ${holding ? `
              <div class="grid grid-cols-2 gap-2 text-[11px]">
                ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'QUANTITY', valueHtml: `<span class="font-num">${holding.quantity.toFixed(2)}</span> <span class="text-[11px] font-sans text-on-surface-variant">${esc(comm.unitLower)}</span>` })}
                ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'AVG BUY PRICE', value: fmtUnitPrice(holding.avgBuyPrice, comm.unitLower) })}
                ${renderCard({ variant: 'terminal', tone: 'cyan', label: 'MARKET VALUE', value: fmtINR(holding.marketValue) })}
                ${renderCard({ variant: 'perf', layout: 'standard', tone: resolveTone(holding.unrealizedPnL), label: 'UNREALIZED P&L', valueHtml: `${fmtSignedINR(holding.unrealizedPnL)} <span class="text-[11px] opacity-80">(${fmtSignedPct(holding.unrealizedPnLPct)})</span>`, valueSizeClass: 'text-[12.5px] font-bold' })}
              </div>
            ` : `
              <div class="bg-[#060708] p-4 rounded border border-outline text-on-surface-variant text-[11px]">
                You do not currently hold any ${esc(comm.name)} (${esc(comm.symbol)}). Available cash: <strong class="font-num text-white">${fmtINR(summary.availableCash)}</strong>.
              </div>
            `}
          </div>

          <div class="xl:col-span-4 terminal-panel p-4 flex flex-col gap-2.5">
            <div class="border-b border-outline pb-2 text-[11px] font-bold text-white uppercase">RELEVANT COMMODITY NEWS</div>
            ${relevantNews.length ? relevantNews.slice(0, 3).map((n) => `
              <div class="p-2.5 bg-[#060708] border border-outline rounded text-[11px]">
                <div class="flex items-center justify-between gap-2 text-[10px] font-bold"><span class="font-num text-primary">${fmtTime(n.timestamp)}</span>${global.BadgeUI ? global.BadgeUI.renderSeverityBadge(n.severity, 'xs') : `<span class="bs-badge bs-badge--xs bs-badge--info">${esc(n.severity)}</span>`}</div>
                <div class="text-white font-semibold mt-0.5">${esc(n.headline)}</div>
              </div>
            `).join('') : '<div class="text-[11px] text-on-surface-variant">No commodity-specific announcements yet.</div>'}
          </div>
        </div>

        <!-- Commodity Transaction History -->
        <div class="terminal-panel flex flex-col">
          <div class="panel-header">
            <span>TRADING HISTORY FOR ${esc(comm.symbol)} (<span class="font-num">${commTxns.length}</span>)</span>
            <span class="text-[10px] text-on-surface-variant"><span class="font-num">0.1%</span> FEE INCLUDED</span>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-[12px] whitespace-nowrap">
              <thead class="bg-[#15181e] text-[10px] text-on-surface-variant border-b border-outline">
                <tr>
                  <th class="py-2 px-3">TIME</th>
                  <th class="py-2 px-3">SIDE</th>
                  <th class="py-2 px-3">TYPE</th>
                  <th class="py-2 px-3 text-right">QTY (${esc(comm.unit.toUpperCase())})</th>
                  <th class="py-2 px-3 text-right">PRICE / ${esc(comm.unit.toUpperCase())}</th>
                  <th class="py-2 px-3 text-right">FEE (0.1%)</th>
                  <th class="py-2 px-3 text-right">TOTAL</th>
                  <th class="py-2 px-3 text-right">REALIZED P&L</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-outline">
                ${commTxns.length === 0 ? `
                  <tr><td colspan="8" class="py-6 text-center text-on-surface-variant">No executed trades for ${esc(comm.symbol)} yet.</td></tr>
                ` : commTxns.map((t) => `
                  <tr class="hover:bg-[#15181e]">
                    <td class="py-2 px-3 font-num text-on-surface-variant">${esc(t.time)}</td>
                    <td class="py-2 px-3">${global.BadgeUI ? global.BadgeUI.renderTransactionType(t.side, false, 'xs') : `<span class="bs-badge bs-badge--xs ${t.side === 'BUY' ? 'bs-badge--info' : 'bs-badge--error'}">${esc(t.side)}</span>`}</td>
                    <td class="py-2 px-3 text-on-surface-variant">${esc(t.orderType)}</td>
                    <td class="py-2 px-3 text-right text-white font-bold"><span class="font-num">${Number(t.quantity).toFixed(2)}</span> ${esc(comm.unitLower)}</td>
                    <td class="py-2 px-3 font-num text-right text-white">${fmtUnitPrice(t.price, comm.unitLower)}</td>
                    <td class="py-2 px-3 font-num text-right text-secondary">${fmtINR(t.fee)}</td>
                    <td class="py-2 px-3 font-num text-right text-white font-bold">${fmtINR(t.totalAmount)}</td>
                    <td class="py-2 px-3 font-num text-right font-bold ${t.side === 'SELL' ? (t.realizedPnL >= 0 ? 'text-tertiary' : 'text-error') : 'text-on-surface-variant'}">${t.side === 'SELL' ? fmtSignedINR(t.realizedPnL) : '—'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- Persistent Bottom Trade Bar -->
      <div class="fixed bottom-[26px] left-0 lg:left-[200px] xl:left-[220px] right-0 z-30 bg-[#0e1013]/95 backdrop-blur border-t border-outline px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-4 text-[12px]">
          <div>
            <span class="text-primary font-bold">${esc(comm.symbol)}</span>
            <span class="font-num text-white font-bold ml-2">${fmtUnitPrice(comm.currentPrice, comm.unitLower)}</span>
            <span class="font-num ml-1.5 text-[11px] font-bold ${comm.pctChange >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(comm.pctChange)}</span>
          </div>
          <span class="hidden md:inline text-outline">|</span>
          <span class="hidden md:inline text-[11px] text-on-surface-variant">Cash: <strong class="font-num text-white">${fmtINR(summary.availableCash)}</strong></span>
          <span class="hidden sm:inline text-[11px] text-on-surface-variant">Owned: <strong class="text-white"><span class="font-num">${holding ? holding.quantity.toFixed(2) : '0.00'}</span> ${esc(comm.unitLower)}</strong></span>
        </div>
        <div class="flex items-center gap-2 w-full sm:w-auto">
          <button onclick="openCommodityTradeDrawer('BUY')" ${tradingAllowed ? '' : 'disabled'} class="flex-1 sm:flex-none px-6 py-2 bg-tertiary hover:bg-[#00c853] text-black font-extrabold rounded text-[12px] cursor-pointer disabled:opacity-40">BUY</button>
          <button onclick="openCommodityTradeDrawer('SELL')" ${tradingAllowed ? '' : 'disabled'} class="flex-1 sm:flex-none px-6 py-2 bg-error hover:bg-[#d50000] text-white font-extrabold rounded text-[12px] cursor-pointer disabled:opacity-40">SELL</button>
        </div>
      </div>

      ${drawerHtml}
    `;

    setTimeout(() => {
      const canvas = document.getElementById('commodity-detail-chart-canvas');
      if (canvas && global.StockMarketChart) {
        commodityChartInstance = new global.StockMarketChart('commodity-detail-chart-canvas', {
          ticker: comm.symbol,
          chartType: commDetailState.chartType,
          timeframe: commDetailState.timeframe
        });
      }
    }, 15);
  }

  // =========================================================================
  // SHARED COMMODITY ORDER DRAWER (Uses TradingEngine + Order Confirm Modal)
  // =========================================================================
  function renderSharedCommodityDrawer(comm, summary, tradingAllowed) {
    if (!comm) return '';
    const form = getFormState();
    const preview = validateAndPreviewOrder({
      side: form.side,
      ticker: comm.symbol,
      orderType: form.orderType,
      quantity: form.quantity,
      limitPrice: form.limitPrice
    });

    return `
      <div class="fixed inset-0 z-40 flex justify-end modal-backdrop" onclick="if(event.target===this) closeCommodityDrawer()">
        <div class="w-full max-w-md bg-surface border-l border-outline h-full flex flex-col justify-between p-4 overflow-y-auto shadow-2xl">
          <div class="space-y-3">
            <div class="flex items-center justify-between border-b border-outline pb-3">
              <div>
                <div class="text-[15px] font-bold text-white">${esc(comm.name)} (${esc(comm.symbol)})</div>
                <div class="font-num text-[12px] text-primary font-bold mt-0.5">${fmtUnitPrice(comm.currentPrice, comm.unitLower)} <span class="ml-1 ${comm.pctChange >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(comm.pctChange)}</span></div>
              </div>
              <button onclick="closeCommodityDrawer()" class="p-1.5 text-on-surface-variant hover:text-white rounded cursor-pointer">
                <span class="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            ${!tradingAllowed ? `
              <div class="p-3 rounded bg-error/15 border border-error text-error text-[11px] font-bold">
                Market is ${esc(state.marketStatus)}. Orders cannot be submitted.
              </div>
            ` : ''}

            <div class="grid grid-cols-2 gap-1 bg-[#060708] p-1 rounded border border-outline">
              <button onclick="setCommodityDrawerSide('BUY', '${esc(comm.symbol)}')" class="py-2 rounded font-bold text-[12px] cursor-pointer ${form.side === 'BUY' ? 'bg-tertiary text-black' : 'text-on-surface-variant hover:text-white'}">BUY</button>
              <button onclick="setCommodityDrawerSide('SELL', '${esc(comm.symbol)}')" class="py-2 rounded font-bold text-[12px] cursor-pointer ${form.side === 'SELL' ? 'bg-error text-white' : 'text-on-surface-variant hover:text-white'}">SELL</button>
            </div>

            <div class="grid grid-cols-2 gap-1 bg-[#060708] p-1 rounded border border-outline">
              <button onclick="setCommodityDrawerOrderType('MARKET', '${esc(comm.symbol)}')" class="py-1.5 rounded font-bold text-[11px] cursor-pointer ${form.orderType === 'MARKET' ? 'bg-primary text-black' : 'text-on-surface-variant hover:text-white'}">MARKET</button>
              <button onclick="setCommodityDrawerOrderType('LIMIT', '${esc(comm.symbol)}')" class="py-1.5 rounded font-bold text-[11px] cursor-pointer ${form.orderType === 'LIMIT' ? 'bg-primary text-black' : 'text-on-surface-variant hover:text-white'}">LIMIT</button>
            </div>

            ${form.orderType === 'LIMIT' ? `
              <div>
                <div class="flex justify-between text-[10px] text-on-surface-variant uppercase mb-1">
                  <span>Limit Price (₹ / ${esc(comm.unitLower)})</span>
                  <span>Current: ${fmtINR(comm.currentPrice)}</span>
                </div>
                <input id="comm-trade-limit-input" type="number" step="0.01" min="0.01" value="${esc(form.limitPrice || comm.currentPrice)}" oninput="updateCommodityDrawerLimit(this.value, '${esc(comm.symbol)}')" class="w-full bg-[#060708] border border-outline focus:border-primary rounded px-3 py-2 text-white text-[13px] outline-none"/>
              </div>
            ` : ''}

            <div>
              <div class="flex justify-between text-[10px] text-on-surface-variant uppercase mb-1">
                <span>Quantity (${esc(comm.unit)} • min <span class="font-num">0.01</span>)</span>
                <span>${form.side === 'SELL' ? `Owned: <span class="font-num">${preview.ownedShares.toFixed(2)}</span> ${esc(comm.unitLower)}` : `Avail Cash: <span class="font-num">${fmtINR(summary.freeCash)}</span>`}</span>
              </div>
              <input id="comm-trade-qty-input" type="number" step="0.01" min="0.01" value="${esc(form.quantity)}" oninput="updateCommodityDrawerQty(this.value, '${esc(comm.symbol)}')" class="w-full bg-[#060708] border border-outline focus:border-primary rounded px-3 py-2 text-white text-[13px] outline-none"/>
              <div class="grid grid-cols-4 gap-1.5 mt-2">
                ${['0.50', '1.00', '5.00', '10.00'].map((q) => `
                  <button onclick="setCommodityQtyPreset('${q}', '${esc(comm.symbol)}')" class="py-1 bg-[#15181e] hover:bg-[#21262d] border border-outline rounded text-[10px] text-on-surface-variant cursor-pointer"><span class="font-num">${q}</span> ${esc(comm.unitLower)}</button>
                `).join('')}
              </div>
            </div>

            <div id="comm-trade-breakdown" class="bg-[#060708] p-3 rounded border border-outline space-y-1.5 text-[11px]">
              ${renderCommodityBreakdownHtml(preview, comm)}
            </div>

            <div id="comm-trade-error" class="${preview.valid ? 'hidden' : ''} p-2.5 rounded bg-error/15 border border-error/50 text-error text-[11px]">
              ${esc(preview.error)}
            </div>
          </div>

          <div class="pt-4 border-t border-outline mt-4 space-y-2">
            <button id="comm-trade-submit-btn" onclick="requestOrderConfirmation('${esc(comm.symbol)}')" ${(!preview.valid || !tradingAllowed) ? 'disabled' : ''} class="w-full py-2.5 rounded font-extrabold text-[13px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${form.side === 'BUY' ? 'bg-tertiary hover:bg-[#00c853] text-black' : 'bg-error hover:bg-[#d50000] text-white'}">
              ${form.side === 'BUY' ? `REVIEW BUY ${esc(comm.symbol)}` : `REVIEW SELL ${esc(comm.symbol)}`}
            </button>
            <button onclick="closeCommodityDrawer()" class="w-full py-2 bg-[#15181e] hover:bg-[#21262d] text-on-surface-variant rounded text-[11px] font-bold cursor-pointer">CLOSE</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderCommodityBreakdownHtml(preview, comm) {
    const isBuy = preview.side === 'BUY';
    return `
      <div class="flex justify-between text-on-surface-variant">
        <span>${preview.orderType === 'LIMIT' && !preview.willExecuteImmediately ? 'Limit Price:' : 'Execution Price:'}</span>
        <span class="font-num text-white font-bold">${fmtUnitPrice(preview.executionPrice, comm.unitLower)}</span>
      </div>
      <div class="flex justify-between text-on-surface-variant">
        <span>${isBuy ? 'Order Value:' : 'Gross Sale Value:'}</span>
        <span class="font-num text-white">${fmtINR(preview.orderValue)}</span>
      </div>
      <div class="flex justify-between text-on-surface-variant">
        <span>Transaction Fee (<span class="font-num">0.1%</span>):</span>
        <span class="font-num text-secondary">${fmtINR(preview.fee)}</span>
      </div>
      <div class="flex justify-between border-t border-outline pt-1.5 text-white font-bold">
        <span>${isBuy ? 'Total Cost:' : 'Net Sale Proceeds:'}</span>
        <span class="font-num ${isBuy ? 'text-primary' : 'text-tertiary'}">${fmtINR(preview.totalAmount)}</span>
      </div>
      <div class="flex justify-between text-on-surface-variant pt-1">
        <span>Available Cash:</span>
        <span class="text-white">${fmtINR(preview.availableCash)}</span>
      </div>
      <div class="flex justify-between text-on-surface-variant">
        <span>Est. Remaining Cash:</span>
        <span class="font-bold ${preview.estimatedRemainingCash >= 0 ? 'text-white' : 'text-error'}">${fmtINR(preview.estimatedRemainingCash)}</span>
      </div>
    `;
  }

  function refreshCommodityDrawer(symbol) {
    const comm = getCommodity(symbol);
    if (!comm) return;
    const form = getFormState();
    const preview = validateAndPreviewOrder({
      side: form.side,
      ticker: comm.symbol,
      orderType: form.orderType,
      quantity: form.quantity,
      limitPrice: form.limitPrice
    });
    const box = document.getElementById('comm-trade-breakdown');
    const errBox = document.getElementById('comm-trade-error');
    const btn = document.getElementById('comm-trade-submit-btn');
    const tradingAllowed = state.marketStatus === 'OPEN' || state.marketStatus === 'EMERGENCY TRADING';

    if (box) box.innerHTML = renderCommodityBreakdownHtml(preview, comm);
    if (errBox) {
      errBox.textContent = preview.error || '';
      errBox.classList.toggle('hidden', preview.valid);
    }
    if (btn) btn.disabled = !preview.valid || !tradingAllowed;
  }

  function reRenderCurrentCommodityView() {
    if (state.ui.activeView === 'commodity-detail') {
      renderCommodityDetailView();
    } else if (state.ui.activeView === 'markets' && state.ui.activeMarketCategory === 'commodities' && global.MarketsUI) {
      global.MarketsUI.renderMarketsView();
    }
  }

  // =========================================================================
  // GLOBAL HANDLERS
  // =========================================================================
  global.setCommodityCategoryFilter = function (cat) {
    state.ui.commodityCategory = cat || 'All';
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.setCommoditySort = function (sortBy) {
    state.ui.commoditySort = sortBy || 'default';
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.openCommodityDetail = function (symbol) {
    const comm = getCommodity(String(symbol || '').toUpperCase());
    if (!comm) return;
    state.ui.selectedCommodity = comm.symbol;
    commDetailState.drawerOpen = false;
    commDetailState.drawerTicker = comm.symbol;
    getFormState().limitPrice = comm.currentPrice.toFixed(2);
    if (global.navigateTo) {
      global.navigateTo('commodity-detail');
    }
  };

  global.openCommodityBuyDrawer = function (symbol) {
    const comm = getCommodity(String(symbol || '').toUpperCase());
    if (!comm) return;
    const form = getFormState();
    form.side = 'BUY';
    form.quantity = 1;
    form.limitPrice = comm.currentPrice.toFixed(2);
    commDetailState.drawerTicker = comm.symbol;
    commDetailState.drawerOpen = true;
    reRenderCurrentCommodityView();
  };

  global.openCommodityTradeDrawer = function (side) {
    const comm = getCommodity(state.ui.selectedCommodity);
    if (!comm) return;
    const form = getFormState();
    form.side = side === 'SELL' ? 'SELL' : 'BUY';
    form.limitPrice = comm.currentPrice.toFixed(2);
    commDetailState.drawerTicker = comm.symbol;
    commDetailState.drawerOpen = true;
    renderCommodityDetailView();
  };

  global.closeCommodityDrawer = function () {
    commDetailState.drawerOpen = false;
    reRenderCurrentCommodityView();
  };

  global.setCommodityDrawerSide = function (side, symbol) {
    getFormState().side = side;
    commDetailState.drawerTicker = symbol;
    reRenderCurrentCommodityView();
  };

  global.setCommodityDrawerOrderType = function (orderType, symbol) {
    const form = getFormState();
    form.orderType = orderType;
    const comm = getCommodity(symbol);
    if (orderType === 'LIMIT' && comm && !form.limitPrice) {
      form.limitPrice = comm.currentPrice.toFixed(2);
    }
    commDetailState.drawerTicker = symbol;
    reRenderCurrentCommodityView();
  };

  global.updateCommodityDrawerQty = function (val, symbol) {
    getFormState().quantity = val;
    refreshCommodityDrawer(symbol);
  };

  global.updateCommodityDrawerLimit = function (val, symbol) {
    getFormState().limitPrice = val;
    refreshCommodityDrawer(symbol);
  };

  global.setCommodityQtyPreset = function (qtyStr, symbol) {
    getFormState().quantity = qtyStr;
    const inp = document.getElementById('comm-trade-qty-input');
    if (inp) inp.value = qtyStr;
    refreshCommodityDrawer(symbol);
  };

  global.setCommodityChartType = function (ct) {
    commDetailState.chartType = ct;
    if (commodityChartInstance) commodityChartInstance.setChartType(ct);
    renderCommodityDetailView();
  };

  global.setCommodityTimeframe = function (tf) {
    commDetailState.timeframe = tf;
    if (commodityChartInstance) commodityChartInstance.setTimeframe(tf);
    renderCommodityDetailView();
  };

  global.CommoditiesUI = {
    renderCommoditiesMarketSection,
    bindCommoditySparklines,
    renderCommodityDetailView,
    commDetailState
  };
})(typeof window !== 'undefined' ? window : globalThis);

