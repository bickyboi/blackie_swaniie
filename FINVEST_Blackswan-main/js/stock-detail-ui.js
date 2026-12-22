/**
 * Black Swan Terminal - Upgraded Individual Stock Detail & Trading Interface
 * Renders the 6-tab professional stock detail terminal (Overview, Research,
 * Technicals, Fundamentals, News & Events, My Position) with persistent
 * Buy/Sell action bar and slide-over Order Entry drawer.
 */
(function (global) {
  'use strict';

  const { SIMULATION_CONFIG } = global.MarketData;
  const { esc, fmtINR, fmtSignedINR, fmtSignedPct, fmtTime: fmtDateTime, fmtCountdown } = global.MarketUtils;
  const { state, getStock, getAllStocks } = global.MarketState;
  const { getSecondsUntilNextTick } = global.MarketSimulation;
  const { validateAndPreviewOrder } = global.TradingEngine;
  const { getPortfolioSummary, getHoldingForTicker } = global.PortfolioEngine;
  const { renderCard, resolveTone } = global.CardUI;

  let stockChartInstance = null;

  const detailState = {
    activeTab: 'overview', // overview | research | technicals | fundamentals | news-events | position
    chartType: 'candlestick', // candlestick | line | area
    timeframe: '1D', // 1D | 1H | 30M | 15M | 5M
    indicators: {
      ma20: true,
      ma50: false,
      bb: false,
      rsi: false,
      macd: false
    },
    drawerOpen: false,
    newsScope: 'relevant' // relevant | all
  };

  function fmtVol(vol) {
    const v = Number(vol || 0);
    if (v >= 10000000) return (v / 10000000).toFixed(2) + ' Cr';
    if (v >= 100000) return (v / 100000).toFixed(2) + ' L';
    if (v >= 1000) return (v / 1000).toFixed(1) + 'K';
    return String(v);
  }

  function fmtMarketCap(capCr) {
    const c = Number(capCr || 0);
    if (c >= 100000) return `₹${(c / 100000).toFixed(2)} L Cr`;
    return `₹${Math.round(c).toLocaleString('en-IN')} Cr`;
  }

  function getStatusMeta(status) {
    if (global.BadgeUI && typeof global.BadgeUI.getMarketStatusMeta === 'function') {
      return global.BadgeUI.getMarketStatusMeta(status);
    }
    switch (status) {
      case 'FROZEN':
        return { label: 'Market Frozen', variant: 'error', icon: 'cancel', dot: false, badgeClass: 'bs-badge bs-badge--error bs-badge--sm', dotClass: 'bg-[#df838d]' };
      case 'EMERGENCY TRADING':
        return { label: 'Emergency Trading', variant: 'warning', icon: 'warning', dot: false, badgeClass: 'bs-badge bs-badge--warning bs-badge--sm', dotClass: 'bg-[#d6a55c]' };
      case 'CLOSED':
        return { label: 'Market Closed', variant: 'neutral', icon: 'schedule', dot: false, badgeClass: 'bs-badge bs-badge--neutral bs-badge--sm', dotClass: 'bg-[#9ba5b3]' };
      default:
        return { label: 'Market Open', variant: 'success', icon: 'check_circle', dot: true, badgeClass: 'bs-badge bs-badge--success bs-badge--sm', dotClass: 'bg-[#6cc497]' };
    }
  }

  function getFormState() {
    if (!global._sharedTradeFormState) {
      global._sharedTradeFormState = {
        side: 'BUY',
        orderType: 'MARKET',
        quantity: 10,
        limitPrice: ''
      };
    }
    return global._sharedTradeFormState;
  }

  function signalBadge(sig) {
    if (global.BadgeUI) {
      if (sig === 'BULLISH') return global.BadgeUI.render({ label: 'Bullish', variant: 'success', size: 'xs', icon: 'trending_up' });
      if (sig === 'BEARISH') return global.BadgeUI.render({ label: 'Bearish', variant: 'error', size: 'xs', icon: 'trending_down' });
      if (sig === 'INSUFFICIENT') return global.BadgeUI.render({ label: 'Insufficient Data', variant: 'neutral', size: 'xs', icon: 'block' });
      return global.BadgeUI.render({ label: 'Neutral', variant: 'info', size: 'xs' });
    }
    if (sig === 'BULLISH') return '<span class="bs-badge bs-badge--xs bs-badge--success">Bullish</span>';
    if (sig === 'BEARISH') return '<span class="bs-badge bs-badge--xs bs-badge--error">Bearish</span>';
    if (sig === 'INSUFFICIENT') return '<span class="bs-badge bs-badge--xs bs-badge--neutral">Insufficient Data</span>';
    return '<span class="bs-badge bs-badge--xs bs-badge--info">Neutral</span>';
  }

  // =========================================================================
  // MAIN RENDER ENTRY POINT
  // =========================================================================
  function renderStockDetailView() {
    const root = document.getElementById('stock-detail-root');
    if (!root) return;

    const ticker = state.ui.selectedTicker || 'RELIANCE';
    const stock = getStock(ticker) || getAllStocks()[0];
    const holding = getHoldingForTicker(stock.ticker);
    const summary = getPortfolioSummary();
    const statusMeta = getStatusMeta(state.marketStatus);
    const isWatched = state.watchlist.includes(stock.ticker);
    const chgColor = stock.absChange > 0 ? 'text-tertiary' : stock.absChange < 0 ? 'text-error' : 'text-on-surface-variant';
    const tradingAllowed = state.marketStatus === 'OPEN' || state.marketStatus === 'EMERGENCY TRADING';

    const tabs = [
      { id: 'overview', label: 'Overview', icon: 'monitoring' },
      { id: 'research', label: 'Research', icon: 'menu_book' },
      { id: 'technicals', label: 'Technicals', icon: 'query_stats' },
      { id: 'fundamentals', label: 'Fundamentals', icon: 'account_balance' },
      { id: 'news-events', label: 'News & Events', icon: 'newspaper' },
      { id: 'intelligence', label: 'Intelligence', icon: 'hub' },
      { id: 'position', label: 'My Position', icon: 'account_balance_wallet' }
    ];

    const simTagHtml = global.BadgeUI
      ? global.BadgeUI.renderSimulationTag('Simulation Exchange • Not Live NSE/BSE', 'xs')
      : '<span class="bs-badge bs-badge--xs bs-badge--sim">Simulation Exchange • Not Live NSE/BSE</span>';
    const marketStatusHtml = global.BadgeUI
      ? global.BadgeUI.renderMarketStatus(state.marketStatus, { size: 'xs' })
      : `<span class="${statusMeta.badgeClass}">${statusMeta.label}</span>`;

    const switcherControlsHtml = `
      <button onclick="openStockComparison('${esc(stock.ticker)}')" class="bs-btn-ghost">
        <span class="material-symbols-outlined text-[14px] text-[#7298BB]">compare_arrows</span> Compare
      </button>
      <select onchange="openStockDetail(this.value)" aria-label="Select stock" class="bg-[#090c10] border border-white/10 rounded px-2.5 py-1 text-white text-[11px] font-medium cursor-pointer outline-none focus:border-[#5ea4b3]">
        ${getAllStocks().map((s) => `<option value="${esc(s.ticker)}" ${s.ticker === stock.ticker ? 'selected' : ''}>${esc(s.ticker)} — ${esc(s.name)} (${fmtINR(s.currentPrice)})</option>`).join('')}
      </select>
      ${simTagHtml}
    `;

    const topRightHtml = `
      ${marketStatusHtml}
      <span class="text-[#8b949e] hidden sm:inline">NEXT TICK: <strong class="font-num text-[#cce7ee] sim-tick-countdown">${fmtCountdown(getSecondsUntilNextTick())}</strong></span>
      <button onclick="toggleWatchlist('${esc(stock.ticker)}')" class="${isWatched ? 'bs-btn-accent' : 'bs-btn-ghost'}">
        <span class="material-symbols-outlined text-[14px]">${isWatched ? 'bookmark_added' : 'bookmark_add'}</span>
        ${isWatched ? 'Watching' : 'Watchlist'}
      </button>
    `;

    const chgCls = stock.absChange > 0 ? 'text-[#6ec498]' : stock.absChange < 0 ? 'text-[#df838d]' : 'text-[#8b949e]';
    const heroKpis = [
      { label: 'Day High / Low', value: `${fmtINR(stock.dayHigh)} / ${fmtINR(stock.dayLow)}` },
      { label: 'Volume', value: fmtVol(stock.volume) },
      { label: 'Market Cap', value: fmtMarketCap(stock.marketCap) },
      holding ? { label: 'My Position', value: `${holding.quantity} Sh`, tone: 'positive' } : { label: 'Index Weight', value: `${(stock.niftyWeight * 100).toFixed(1)}% Nifty` }
    ];

    const mappedTabs = tabs.map((t) => ({
      id: t.id,
      label: t.id === 'position' && holding ? `${t.label} (${holding.quantity})` : t.label
    }));

    const headerHtml = global.CardUI && global.CardUI.renderDetailHeader
      ? global.CardUI.renderDetailHeader({
          assetType: 'EQUITY',
          logoAssetType: 'STOCK',
          symbol: stock.ticker,
          sector: stock.sector,
          backLabel: 'Equity Market',
          backOnclick: 'openEquityMarket()',
          topLeftExtraHtml: switcherControlsHtml,
          topRightHtml,
          badgesHtml: [
            global.BadgeUI ? global.BadgeUI.render({ label: stock.ticker, variant: 'info', size: 'xs', mono: true }) : `<span class="bs-badge bs-badge--xs bs-badge--info font-num">${esc(stock.ticker)}</span>`,
            global.BadgeUI ? global.BadgeUI.render({ label: stock.sector, variant: 'neutral', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(stock.sector)}</span>`
          ],
          title: stock.name,
          subtitleHtml: `Simulation NSE Equity • Sector Sensitivity <span class="font-num text-[#c7d1dc]">${Number(stock.sectorSensitivity || 1).toFixed(2)}x</span> • Prev Close <span class="font-num text-[#c7d1dc]">${fmtINR(stock.previousClose)}</span>`,
          priceLabel: 'Spot Price',
          price: fmtINR(stock.currentPrice),
          changeHtml: `<span class="${chgCls}">${stock.absChange >= 0 ? '▲' : '▼'} ${fmtSignedINR(stock.absChange)} (${fmtSignedPct(stock.pctChange)})</span>`,
          kpis: heroKpis,
          tabs: mappedTabs,
          activeTab: detailState.activeTab,
          tabHandler: 'setStockDetailTab'
        })
      : '';

    let tabBodyHtml = '';
    switch (detailState.activeTab) {
      case 'research':
        tabBodyHtml = renderResearchTab(stock);
        break;
      case 'technicals':
        tabBodyHtml = renderTechnicalsTab(stock);
        break;
      case 'fundamentals':
        tabBodyHtml = renderFundamentalsTab(stock);
        break;
      case 'news-events':
        tabBodyHtml = renderNewsEventsTab(stock);
        break;
      case 'intelligence':
        tabBodyHtml = global.StockIntelligenceGraphUI
          ? global.StockIntelligenceGraphUI.renderIntelligenceTab(stock)
          : '<div class="terminal-panel p-6 text-center text-on-surface-variant">Loading Intelligence Graph...</div>';
        break;
      case 'position':
        tabBodyHtml = renderMyPositionTab(stock, holding, summary);
        break;
      default:
        tabBodyHtml = renderOverviewTab(stock, holding, summary);
        break;
    }

    const persistentBottomBarHtml = renderPersistentTradeBar(stock, holding, summary, tradingAllowed);
    const drawerHtml = detailState.drawerOpen ? renderOrderDrawer(stock, holding, summary, tradingAllowed) : '';

    root.innerHTML = `
      <div class="flex flex-col gap-3 pb-20">
        ${headerHtml}
        ${tabBodyHtml}
      </div>
      ${persistentBottomBarHtml}
      ${drawerHtml}
    `;

    if (detailState.activeTab === 'overview') {
      setTimeout(() => {
        const canvas = document.getElementById('stock-detail-chart-canvas');
        if (canvas) {
          stockChartInstance = new global.StockMarketChart('stock-detail-chart-canvas', {
            ticker: stock.ticker,
            chartType: detailState.chartType,
            timeframe: detailState.timeframe,
            indicators: detailState.indicators
          });
        }
      }, 15);
    }
  }

  // =========================================================================
  // TAB 1: OVERVIEW
  // =========================================================================
  function renderOverviewTab(stock, holding, summary) {
    const obsCount = stock.history.length;
    const statusMeta = getStatusMeta(state.marketStatus);
    const rangeSpan = Math.max(0.01, stock.dayHigh - stock.dayLow);
    const rangePct = Math.max(0, Math.min(100, ((stock.currentPrice - stock.dayLow) / rangeSpan) * 100));

    const recentCandles = stock.history.slice(-6).reverse();
    const relevantNews = getRelevantNews(stock).slice(0, 3);

    const indicatorDefs = [
      { key: 'ma20', label: 'MA 20', minObs: 20 },
      { key: 'ma50', label: 'MA 50', minObs: 50 },
      { key: 'bb', label: 'BB (20,2)', minObs: 20 },
      { key: 'rsi', label: 'RSI (14)', minObs: 15 },
      { key: 'macd', label: 'MACD', minObs: 35 }
    ];

    const chgTone = resolveTone(stock.pctChange || stock.absChange);
    const statusTone = (state.marketStatus === 'FROZEN' || state.marketStatus === 'CLOSED')
      ? 'negative'
      : state.marketStatus === 'EMERGENCY TRADING'
        ? 'amber'
        : 'positive';

    return `
      <!-- A. Price Summary Strip -->
      ${global.CardUI && global.CardUI.renderMetricStrip ? global.CardUI.renderMetricStrip([
        { label: 'Current', value: fmtINR(stock.currentPrice), tone: 'cyan' },
        { label: 'Opening', value: fmtINR(stock.openingPrice) },
        { label: 'Prev Close', value: fmtINR(stock.previousClose) },
        { label: 'Day High', value: fmtINR(stock.dayHigh), tone: 'positive' },
        { label: 'Day Low', value: fmtINR(stock.dayLow), tone: 'negative' },
        { label: 'Abs Change', value: fmtSignedINR(stock.absChange), tone: chgTone },
        { label: '% Change', value: fmtSignedPct(stock.pctChange), tone: chgTone },
        { label: 'Volume', value: fmtVol(stock.volume), tone: 'cyan' },
        { label: 'Status', value: state.marketStatus, tone: statusTone }
      ], 9) : ''}

      <!-- B. Prominent Main Financial Chart -->
      <div class="terminal-panel flex flex-col">
        <div class="panel-header flex-wrap h-auto py-2 gap-2">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-white font-bold text-[12px]">${esc(stock.ticker)} INTERACTIVE CHART</span>

            <!-- Chart Types: Candlestick / Line / Area -->
            <div class="flex gap-1 text-[10px] bg-[#060708] p-0.5 rounded border border-outline">
              ${['candlestick', 'line', 'area'].map((ct) => `
                <button onclick="setStockDetailChartType('${ct}')" class="px-2 py-0.5 rounded uppercase cursor-pointer ${detailState.chartType === ct ? 'bg-[#192f37] text-[#dff2f6] font-semibold' : 'text-on-surface-variant hover:text-white'}">${ct === 'candlestick' ? 'Candles' : ct}</button>
              `).join('')}
            </div>

            <!-- Calculated Technical Indicators -->
            <div class="flex items-center gap-1 text-[10px] flex-wrap">
              <span class="text-on-surface-variant mr-0.5">INDICATORS:</span>
              ${indicatorDefs.map((ind) => {
                const available = obsCount >= ind.minObs;
                const on = detailState.indicators[ind.key] && available;
                return `<button onclick="toggleStockChartIndicator('${ind.key}')" ${available ? '' : 'disabled title="Insufficient simulated history"'} class="px-1.5 py-0.5 rounded border cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${on ? 'bg-[#192f37] border-[#4b8a98] text-[#dff2f6] font-semibold' : 'bg-[#15181e] border-outline text-on-surface-variant hover:text-white'}">${ind.label}</button>`;
              }).join('')}
            </div>
          </div>

          <div class="flex items-center gap-2 text-[11px]">
            <!-- Timeframe Selector -->
            <div class="flex items-center gap-0.5 bg-[#060708] p-0.5 rounded border border-outline">
              ${['5M', '15M', '30M', '1H', '1D'].map((tf) => `
                <button onclick="setStockDetailTimeframe('${tf}')" class="px-2 py-0.5 rounded cursor-pointer ${detailState.timeframe === tf ? 'bg-[#192f37] text-[#dff2f6] font-semibold' : 'text-on-surface-variant hover:text-white'}">${tf}</button>
              `).join('')}
            </div>
            <!-- Zoom & Pan Controls -->
            <div class="flex items-center gap-1">
              <button onclick="zoomStockDetailChart(0.8)" title="Zoom In" class="px-1.5 py-0.5 bg-[#15181e] hover:bg-[#1b2028] border border-outline rounded text-white cursor-pointer">+</button>
              <button onclick="zoomStockDetailChart(1.25)" title="Zoom Out" class="px-1.5 py-0.5 bg-[#15181e] hover:bg-[#1b2028] border border-outline rounded text-white cursor-pointer">-</button>
              <button onclick="resetStockDetailChartZoom()" title="Reset Zoom & Pan" class="px-2 py-0.5 bg-[#15181e] hover:bg-[#1b2028] border border-outline rounded text-on-surface-variant hover:text-white text-[10px] cursor-pointer">RESET</button>
            </div>
          </div>
        </div>

        <div class="${(detailState.indicators.rsi || detailState.indicators.macd) ? 'h-[470px]' : 'h-[395px]'} bg-[#060708] p-2 relative">
          <canvas id="stock-detail-chart-canvas" class="w-full h-full block cursor-crosshair"></canvas>
        </div>

        <div class="px-3 py-1.5 border-t border-outline bg-[#0e1013] flex flex-wrap items-center justify-between gap-2 text-[10px] text-on-surface-variant">
          <div class="flex flex-wrap items-center gap-3">
            <span><span class="inline-block w-2.5 h-0.5 bg-[#ff9800] mr-1 align-middle"></span>Open Ref (<span class="font-num">${fmtINR(stock.openingPrice)}</span>)</span>
            <span><span class="inline-block w-2 h-2 bg-tertiary mr-1 align-middle"></span>Bullish</span>
            <span><span class="inline-block w-2 h-2 bg-error mr-1 align-middle"></span>Bearish</span>
            ${detailState.indicators.ma20 ? '<span class="text-primary">● MA <span class="font-num">20</span></span>' : ''}
            ${detailState.indicators.ma50 ? '<span class="text-secondary">● MA <span class="font-num">50</span></span>' : ''}
            ${detailState.indicators.bb ? '<span class="text-[#a78bfa]">● Bollinger (<span class="font-num">20,2</span>)</span>' : ''}
          </div>
          <span>Scroll to zoom • Drag to pan • ${obsCount} bars in state</span>
        </div>
      </div>

      <!-- C. Stock Statistics & D. Your Position & E. Market Activity -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <!-- C. Stock Statistics (4 Cols) -->
        <div class="lg:col-span-4 terminal-panel p-3.5 text-[12px] flex flex-col gap-3">
          <div class="flex items-center justify-between border-b border-outline pb-2">
            <span class="text-[11px] font-bold text-white uppercase">STOCK STATISTICS</span>
            <span class="text-[10px] text-on-surface-variant">${esc(stock.sector)}</span>
          </div>

          <div>
            <div class="flex justify-between text-[10px] text-on-surface-variant mb-1">
              <span>DAY LOW: <span class="font-num">${fmtINR(stock.dayLow)}</span></span>
              <span>DAY RANGE</span>
              <span>DAY HIGH: <span class="font-num">${fmtINR(stock.dayHigh)}</span></span>
            </div>
            <div class="h-2 w-full bg-[#060708] border border-outline rounded relative">
              <div class="h-full bg-gradient-to-r from-[#ff3d57] via-[#00e5ff] to-[#00e676] rounded opacity-70" style="width: 100%;"></div>
              <div class="w-2.5 h-2.5 bg-white border-2 border-primary rounded-full absolute -top-0.5" style="left: calc(${rangePct.toFixed(1)}% - 5px);"></div>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2 text-[11px]">
            ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'OPENING PRICE', value: fmtINR(stock.openingPrice) })}
            ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'PREVIOUS CLOSE', value: fmtINR(stock.previousClose) })}
            ${renderCard({ variant: 'terminal', tone: 'cyan', label: 'TRADING VOLUME', value: stock.volume.toLocaleString('en-IN') })}
            ${renderCard({ variant: 'terminal', tone: 'amber', label: 'SIM MARKET CAP', value: fmtMarketCap(stock.marketCap) })}
          </div>
        </div>

        <!-- D. Your Position in This Stock (4 Cols) -->
        <div class="lg:col-span-4 terminal-panel p-3.5 text-[12px] flex flex-col justify-between gap-3">
          <div class="flex items-center justify-between border-b border-outline pb-2">
            <span class="text-[11px] font-bold text-white uppercase">YOUR POSITION IN ${esc(stock.ticker)}</span>
            <button onclick="setStockDetailTab('position')" class="text-[10px] text-primary hover:underline cursor-pointer">Full Details →</button>
          </div>
          ${holding ? `
            <div class="grid grid-cols-2 gap-2 text-[11px]">
              ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'SHARES OWNED', value: String(holding.quantity), valueSizeClass: 'text-[14px] font-bold' })}
              ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'AVG BUY PRICE', value: fmtINR(holding.avgBuyPrice), valueSizeClass: 'text-[14px] font-bold' })}
              ${renderCard({ variant: 'terminal', tone: 'cyan', label: 'MARKET VALUE', value: fmtINR(holding.marketValue) })}
              ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'INVESTED', value: fmtINR(holding.costBasis) })}
              ${renderCard({ variant: 'perf', layout: 'standard', tone: resolveTone(holding.unrealizedPnL), label: 'UNREALIZED P&L', valueHtml: `${fmtSignedINR(holding.unrealizedPnL)} <span class="text-[11px] opacity-80">(${fmtSignedPct(holding.unrealizedPnLPct)})</span>`, valueSizeClass: 'text-[12.5px] font-bold' })}
              ${renderCard({ variant: 'terminal', tone: 'cyan', label: 'PORTFOLIO ALLOC', value: `${holding.allocationPct.toFixed(2)}%` })}
            </div>
          ` : `
            <div class="flex-1 bs-surface-well p-4 flex flex-col items-center justify-center text-center gap-2.5">
              <div class="text-on-surface-variant text-[12px]">You don't currently own <strong class="text-white">${esc(stock.ticker)}</strong>.</div>
              <div class="text-[10px] text-on-surface-variant">Available Cash: <strong class="font-num text-white">${fmtINR(summary.availableCash)}</strong></div>
              <button onclick="openStockTradeDrawer('BUY')" class="px-4 py-1.5 bg-[#173628] hover:bg-[#1e4633] border border-[#3e8c66] text-[#8ce0b7] font-semibold rounded text-[11px] cursor-pointer">BUY ${esc(stock.ticker)}</button>
            </div>
          `}
        </div>

        <!-- E. Market Activity (4 Cols) -->
        <div class="lg:col-span-4 terminal-panel p-3.5 text-[12px] flex flex-col gap-2.5">
          <div class="flex items-center justify-between border-b border-outline pb-2">
            <span class="text-[11px] font-bold text-white uppercase">MARKET ACTIVITY</span>
            <button onclick="setStockDetailTab('news-events')" class="text-[10px] text-primary hover:underline cursor-pointer">News & Events →</button>
          </div>

          <div class="text-[10px] text-on-surface-variant uppercase">RECENT SESSION BARS</div>
          <div class="bg-[#060708] border border-outline rounded divide-y divide-outline text-[11px]">
            ${recentCandles.slice(0, 4).map((c) => {
              const diff = c.close - c.open;
              const pct = c.open > 0 ? (diff / c.open) * 100 : 0;
              return `
                <div class="flex items-center justify-between px-2.5 py-1.5">
                  <span class="font-num text-on-surface-variant">${fmtDateTime(c.time)}</span>
                  <span class="font-num text-white font-bold">${fmtINR(c.close)}</span>
                  <span class="font-num ${diff >= 0 ? 'text-tertiary' : 'text-error'} font-bold">${fmtSignedPct(pct)}</span>
                  <span class="text-on-surface-variant">Vol <span class="font-num">${fmtVol(c.volume)}</span></span>
                </div>
              `;
            }).join('')}
          </div>

          <div class="text-[10px] text-on-surface-variant uppercase mt-1">RELEVANT ANNOUNCEMENTS</div>
          ${relevantNews.length ? relevantNews.slice(0, 2).map((n) => `
            <div class="p-2 bg-[#060708] border border-outline rounded text-[11px]">
              <div class="flex justify-between text-[10px] text-primary font-bold"><span class="font-num">${fmtDateTime(n.timestamp)}</span><span>${esc(n.severity)}</span></div>
              <div class="text-white font-medium mt-0.5 line-clamp-2">${esc(n.headline)}</div>
            </div>
          `).join('') : '<div class="text-[11px] text-on-surface-variant bg-[#060708] p-2.5 rounded border border-outline">No stock-specific announcements yet.</div>'}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // TAB 2: RESEARCH
  // =========================================================================
  function renderResearchTab(stock) {
    const prof = global.StockResearchData ? global.StockResearchData.getStockResearch(stock.ticker) : null;
    const peers = getAllStocks().filter((s) => s.sector === stock.sector);

    if (!prof) {
      return '<div class="terminal-panel p-6 text-on-surface-variant">Research profile unavailable.</div>';
    }

    return `
      <div class="bg-[#ff9800]/10 border border-[#ff9800]/40 rounded px-3 py-2 text-[11px] text-secondary flex items-center justify-between flex-wrap gap-2">
        <span>EDUCATIONAL SIMULATION PROFILE — Static company & sector overview for learning purposes. Not real financial analyst advice.</span>
        <span>SECTOR SENSITIVITY: <strong class="font-num">${prof.sectorSensitivity.toFixed(2)}x</strong></span>
      </div>

      <!-- Company Overview & Investment Profile -->
      <div class="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <div class="xl:col-span-6 terminal-panel p-4 flex flex-col gap-3">
          <div class="flex items-center justify-between border-b border-outline pb-2">
            <span class="text-[12px] font-bold text-white uppercase">COMPANY OVERVIEW</span>
            <span class="text-[11px] text-primary">${esc(prof.industry)}</span>
          </div>
          <p class="text-[13px] text-on-surface leading-relaxed">${esc(prof.description)}</p>
          <div>
            <div class="text-[10px] text-on-surface-variant uppercase mb-1.5">PRIMARY BUSINESS ACTIVITIES</div>
            <ul class="space-y-1.5 text-[12px] text-on-surface-variant">
              ${prof.activities.map((a) => `<li class="flex items-center gap-2"><span class="w-1.5 h-1.5 rounded-full bg-primary"></span><span>${esc(a)}</span></li>`).join('')}
            </ul>
          </div>
        </div>

        <div class="xl:col-span-6 terminal-panel p-4 flex flex-col gap-3">
          <div class="flex items-center justify-between border-b border-outline pb-2">
            <span class="text-[12px] font-bold text-white uppercase">INVESTMENT PROFILE</span>
            <span class="text-[11px] text-secondary font-bold">${esc(prof.riskClassification)}</span>
          </div>
          <div class="space-y-2.5 text-[12px]">
            <div>
              <div class="text-[10px] text-on-surface-variant uppercase">SECTOR OUTLOOK (${esc(prof.sector.toUpperCase())})</div>
              <p class="text-on-surface mt-0.5">${esc(prof.sectorOutlook)}</p>
            </div>
            <div>
              <div class="text-[10px] text-on-surface-variant uppercase">BUSINESS CHARACTERISTICS</div>
              <p class="text-on-surface-variant mt-0.5">${esc(prof.businessCharacteristics)}</p>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <div class="bg-[#060708] p-2.5 rounded border border-outline">
                <div class="text-[10px] text-tertiary font-bold mb-1">KEY GROWTH DRIVERS</div>
                <ul class="space-y-1 text-[11px] text-on-surface-variant">
                  ${prof.growthDrivers.map((d) => `<li>• ${esc(d)}</li>`).join('')}
                </ul>
              </div>
              <div class="bg-[#060708] p-2.5 rounded border border-outline">
                <div class="text-[10px] text-error font-bold mb-1">MAJOR SECTOR RISKS</div>
                <ul class="space-y-1 text-[11px] text-on-surface-variant">
                  ${prof.majorRisks.map((r) => `<li>• ${esc(r)}</li>`).join('')}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Bullish / Bearish / Opportunities / Risks -->
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        <div class="terminal-panel p-3.5 border-t-2 border-t-tertiary">
          <div class="text-[11px] font-bold text-tertiary uppercase mb-2">BULLISH FACTORS</div>
          <ul class="space-y-1.5 text-[12px] text-on-surface-variant">${prof.bullishFactors.map((x) => `<li>+ ${esc(x)}</li>`).join('')}</ul>
        </div>
        <div class="terminal-panel p-3.5 border-t-2 border-t-error">
          <div class="text-[11px] font-bold text-error uppercase mb-2">BEARISH FACTORS</div>
          <ul class="space-y-1.5 text-[12px] text-on-surface-variant">${prof.bearishFactors.map((x) => `<li>- ${esc(x)}</li>`).join('')}</ul>
        </div>
        <div class="terminal-panel p-3.5 border-t-2 border-t-primary">
          <div class="text-[11px] font-bold text-primary uppercase mb-2">OPPORTUNITIES</div>
          <ul class="space-y-1.5 text-[12px] text-on-surface-variant">${prof.opportunities.map((x) => `<li>→ ${esc(x)}</li>`).join('')}</ul>
        </div>
        <div class="terminal-panel p-3.5 border-t-2 border-t-secondary">
          <div class="text-[11px] font-bold text-secondary uppercase mb-2">KEY RISKS</div>
          <ul class="space-y-1.5 text-[12px] text-on-surface-variant">${prof.risks.map((x) => `<li>! ${esc(x)}</li>`).join('')}</ul>
        </div>
      </div>

      <!-- Sector Comparison Table -->
      <div class="terminal-panel flex flex-col">
        <div class="panel-header">
          <span>SECTOR COMPARISON — ${esc(stock.sector.toUpperCase())} (<span class="font-num">${peers.length}</span> SIMULATION STOCKS)</span>
          <span class="text-[10px] text-on-surface-variant">CLICK ANY PEER TO COMPARE</span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-[12px] whitespace-nowrap">
            <thead class="bg-[#15181e] text-[10px] text-on-surface-variant border-b border-outline">
              <tr>
                <th class="py-2.5 px-3">TICKER</th>
                <th class="py-2.5 px-3">COMPANY</th>
                <th class="py-2.5 px-3 text-right">CURRENT PRICE</th>
                <th class="py-2.5 px-3 text-right">ABS CHANGE</th>
                <th class="py-2.5 px-3 text-right">% CHANGE</th>
                <th class="py-2.5 px-3 text-right">SECTOR SENSITIVITY</th>
                <th class="py-2.5 px-3 text-right">VOLUME</th>
                <th class="py-2.5 px-3 text-right">MKT CAP</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${peers.map((p) => {
                const isCur = p.ticker === stock.ticker;
                return `
                  <tr onclick="openStockDetail('${esc(p.ticker)}')" class="cursor-pointer transition-colors ${isCur ? 'bg-primary/10' : 'hover:bg-[#15181e]'}">
                    <td class="py-2.5 px-3 font-bold ${isCur ? 'text-primary' : 'text-white'}">
                      <span class="inline-flex items-center gap-2">
                        ${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: p.ticker, name: p.name, assetType: 'STOCK', size: 20 }) : ''}
                        <span>${esc(p.ticker)}</span>
                      </span> ${isCur ? '<span class="text-[9px] ml-1 text-primary">(ACTIVE)</span>' : `<button type="button" onclick="event.stopPropagation(); openStockComparison('${esc(stock.ticker)}', '${esc(p.ticker)}')" class="ml-2 px-1.5 py-0.5 rounded bg-[#191F26] border border-[#303741] text-[#A1A8B0] hover:text-[#E5E7EB] text-[9px] font-normal cursor-pointer">Compare</button>`}
                    </td>
                    <td class="py-2.5 px-3 text-white">${esc(p.name)}</td>
                    <td class="py-2.5 px-3 font-num text-right font-bold text-white">${fmtINR(p.currentPrice)}</td>
                    <td class="py-2.5 px-3 font-num text-right font-bold ${p.absChange >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(p.absChange)}</td>
                    <td class="py-2.5 px-3 font-num text-right font-bold ${p.pctChange >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(p.pctChange)}</td>
                    <td class="py-2.5 px-3 font-num text-right text-on-surface-variant">${p.sectorSensitivity.toFixed(2)}x</td>
                    <td class="py-2.5 px-3 font-num text-right text-on-surface-variant">${fmtVol(p.volume)}</td>
                    <td class="py-2.5 px-3 font-num text-right text-on-surface-variant">${fmtMarketCap(p.marketCap)}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // TAB 3: TECHNICALS
  // =========================================================================
  function renderTechnicalsTab(stock) {
    const tech = global.TechnicalsEngine ? global.TechnicalsEngine.analyzeTechnicalSummary(stock) : null;
    if (!tech) {
      return '<div class="terminal-panel p-6 text-on-surface-variant">Technical engine unavailable.</div>';
    }

    const tot = Math.max(1, tech.counts.total);
    const bullPct = (tech.counts.bullish / tot) * 100;
    const bearPct = (tech.counts.bearish / tot) * 100;
    const readingVariant = tech.overallReading === 'BULLISH' ? 'success' : tech.overallReading === 'BEARISH' ? 'error' : 'info';

    return `
      <div class="bg-[#0e1013] border border-outline rounded px-3 py-2 text-[11px] text-on-surface-variant flex flex-wrap items-center justify-between gap-2">
        <span>Calculated strictly from <strong class="font-num text-white">${tech.observationCount}</strong> simulated price bars in MarketState. Educational indicators only — not predictive advice.</span>
        <span>Current Price: <strong class="font-num text-white">${fmtINR(stock.currentPrice)}</strong></span>
      </div>

      <!-- Top Dashboard Grid: Trend Summary + Moving Averages + Support/Resistance -->
      <div class="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <!-- C & E. Trend Analysis & Signal Counts (4 Cols) -->
        <div class="xl:col-span-4 terminal-panel p-4 flex flex-col justify-between gap-3">
          <div class="flex items-center justify-between border-b border-outline pb-2">
            <span class="text-[11px] font-bold text-white uppercase">TREND & TECHNICAL READING</span>
            ${global.BadgeUI ? global.BadgeUI.render({ label: tech.overallReading, variant: readingVariant, size: 'xs', icon: tech.overallReading === 'BULLISH' ? 'trending_up' : tech.overallReading === 'BEARISH' ? 'trending_down' : 'remove' }) : `<span class="bs-badge bs-badge--xs bs-badge--${readingVariant}">${esc(tech.overallReading)}</span>`}
          </div>

          <div class="space-y-2.5 text-[12px]">
            <div class="flex justify-between items-center">
              <span class="text-tertiary font-bold">Bullish Signals</span>
              <span class="font-num text-white font-bold">${tech.counts.bullish} / ${tech.counts.total}</span>
            </div>
            <div class="h-2 bg-[#060708] rounded overflow-hidden border border-outline">
              <div class="h-full bg-tertiary" style="width: ${bullPct.toFixed(1)}%;"></div>
            </div>

            <div class="flex justify-between items-center">
              <span class="text-error font-bold">Bearish Signals</span>
              <span class="font-num text-white font-bold">${tech.counts.bearish} / ${tech.counts.total}</span>
            </div>
            <div class="h-2 bg-[#060708] rounded overflow-hidden border border-outline">
              <div class="h-full bg-error" style="width: ${bearPct.toFixed(1)}%;"></div>
            </div>

            <div class="flex justify-between items-center text-[11px] text-on-surface-variant">
              <span>Neutral Signals:</span>
              <span class="font-num text-white font-bold">${tech.counts.neutral}</span>
            </div>
          </div>

          <div class="bg-[#060708] p-2.5 rounded border border-outline text-[11px] text-on-surface-variant">
            <div class="text-[10px] text-primary font-bold uppercase mb-1">MOVING AVERAGE ALIGNMENT</div>
            <div>${esc(tech.maTrendText)}</div>
          </div>
        </div>

        <!-- A. Moving Averages Table (4 Cols) -->
        <div class="xl:col-span-4 terminal-panel p-4 flex flex-col gap-3">
          <div class="flex items-center justify-between border-b border-outline pb-2">
            <span class="text-[11px] font-bold text-white uppercase">MOVING AVERAGES (SMA & EMA)</span>
            <span class="text-[10px] text-on-surface-variant"><span class="font-num">${tech.observationCount}</span> BARS AVAILABLE</span>
          </div>
          <div class="divide-y divide-outline text-[12px]">
            ${[...tech.sma, ...tech.ema].map((m) => `
              <div class="flex items-center justify-between py-2">
                <span class="text-on-surface-variant font-bold">${esc(m.label)}</span>
                <span class="font-num text-white font-bold">${m.value !== null ? fmtINR(m.value) : `<span class="text-on-surface-variant font-normal text-[11px]">Insufficient data (need ${m.period})</span>`}</span>
                <span>${signalBadge(m.signal)}</span>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- B. Momentum & D. Support/Resistance (4 Cols) -->
        <div class="xl:col-span-4 flex flex-col gap-3">
          <!-- Momentum Indicators -->
          <div class="terminal-panel p-4 flex flex-col gap-2.5">
            <div class="flex items-center justify-between border-b border-outline pb-2">
              <span class="text-[11px] font-bold text-white uppercase">MOMENTUM INDICATORS</span>
              <span class="text-[10px] text-on-surface-variant">OSCILLATORS</span>
            </div>
            <div class="space-y-2 text-[12px]">
              <div class="flex items-center justify-between">
                <span class="text-on-surface-variant">RSI (<span class="font-num">14</span>)</span>
                <span class="font-num text-white font-bold">${tech.momentum.rsi !== null ? `${tech.momentum.rsi.toFixed(2)}` : 'Insufficient data'}</span>
                <span>${signalBadge(tech.momentum.rsiSignal)}</span>
              </div>
              <div class="text-[10px] text-on-surface-variant -mt-1">${esc(tech.momentum.rsiReading)}</div>

              <div class="flex items-center justify-between pt-1 border-t border-outline">
                <span class="text-on-surface-variant">MACD (<span class="font-num">12,26,9</span>)</span>
                <span class="font-num text-white font-bold">${tech.momentum.macd !== null ? tech.momentum.macd.toFixed(2) : 'Insufficient data'}</span>
                <span>${signalBadge(tech.momentum.macdTrend)}</span>
              </div>
              <div class="grid grid-cols-2 gap-2 text-[11px] bg-[#060708] p-2 rounded border border-outline">
                <div>Signal Line: <strong class="font-num text-white">${tech.momentum.macdSignal !== null ? tech.momentum.macdSignal.toFixed(2) : 'N/A'}</strong></div>
                <div>Histogram: <strong class="font-num ${(tech.momentum.macdHist || 0) >= 0 ? 'text-tertiary' : 'text-error'}">${tech.momentum.macdHist !== null ? tech.momentum.macdHist.toFixed(2) : 'N/A'}</strong></div>
              </div>

              <div class="flex items-center justify-between pt-1 border-t border-outline">
                <span class="text-on-surface-variant">Rate of Change (<span class="font-num">12</span>)</span>
                <span class="font-num font-bold ${(tech.momentum.roc || 0) >= 0 ? 'text-tertiary' : 'text-error'}">${tech.momentum.roc !== null ? fmtSignedPct(tech.momentum.roc) : 'Insufficient data'}</span>
                <span>${signalBadge(tech.momentum.rocTrend)}</span>
              </div>
            </div>
          </div>

          <!-- D. Support & Resistance (Classic Floor Pivot) -->
          <div class="terminal-panel p-4 flex flex-col gap-2">
            <div class="flex items-center justify-between border-b border-outline pb-2">
              <span class="text-[11px] font-bold text-white uppercase">SUPPORT & RESISTANCE</span>
              <span class="text-[10px] text-on-surface-variant">FLOOR PIVOT</span>
            </div>
            ${tech.pivots ? `
              ${renderCard({ variant: 'summary', tone: 'cyan', label: 'PIVOT POINT (P = (H+L+C)/3)', value: fmtINR(tech.pivots.pivot), valueSizeClass: 'text-[16px] font-bold text-[#67b4c3]', className: 'mb-1 text-center' })}
              <div class="grid grid-cols-2 gap-2 text-[12px]">
                <div class="bs-card bs-card--terminal is-negative flex justify-between items-center"><span class="text-[#df838d] font-semibold">R1</span><strong class="font-num text-[#f1f3f5]">${fmtINR(tech.pivots.r1)}</strong></div>
                <div class="bs-card bs-card--terminal is-positive flex justify-between items-center"><span class="text-[#6ec498] font-semibold">S1</span><strong class="font-num text-[#f1f3f5]">${fmtINR(tech.pivots.s1)}</strong></div>
                <div class="bs-card bs-card--terminal is-negative flex justify-between items-center"><span class="text-[#df838d] font-semibold">R2</span><strong class="font-num text-[#f1f3f5]">${fmtINR(tech.pivots.r2)}</strong></div>
                <div class="bs-card bs-card--terminal is-positive flex justify-between items-center"><span class="text-[#6ec498] font-semibold">S2</span><strong class="font-num text-[#f1f3f5]">${fmtINR(tech.pivots.s2)}</strong></div>
              </div>
              <div class="text-[10px] text-on-surface-variant">${esc(tech.pivots.method)}</div>
            ` : '<div class="text-[11px] text-on-surface-variant">Insufficient OHLC data.</div>'}
          </div>
        </div>
      </div>

      <!-- Transparent Rule Breakdown Table -->
      <div class="terminal-panel flex flex-col">
        <div class="panel-header">
          <span>TRANSPARENT TECHNICAL SIGNAL RULES</span>
          <span class="text-[10px] text-on-surface-variant">EDUCATIONAL INDICATOR SUMMARY</span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-[12px]">
            <thead class="bg-[#15181e] text-[10px] text-on-surface-variant border-b border-outline">
              <tr>
                <th class="py-2 px-3">INDICATOR</th>
                <th class="py-2 px-3">DERIVATION RULE / OBSERVATION</th>
                <th class="py-2 px-3 text-right">SIGNAL</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${tech.signals.map((sig) => `
                <tr class="hover:bg-[#15181e]">
                  <td class="py-2 px-3 font-bold text-white">${esc(sig.indicator)}</td>
                  <td class="py-2 px-3 text-on-surface-variant">${esc(sig.rule)}</td>
                  <td class="py-2 px-3 text-right">${signalBadge(sig.signal)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // TAB 4: FUNDAMENTALS
  // =========================================================================
  function renderFundamentalsTab(stock) {
    const prof = global.StockResearchData ? global.StockResearchData.getStockResearch(stock.ticker) : null;
    const unavailableMetrics = [
      { label: 'Revenue (TTM)', desc: 'Total operating top-line sales' },
      { label: 'Net Profit (TTM)', desc: 'Bottom-line net earnings after tax' },
      { label: 'EPS (Earnings Per Share)', desc: 'Net profit divided by shares outstanding' },
      { label: 'P/E Ratio', desc: 'Price relative to per-share earnings' },
      { label: 'P/B Ratio', desc: 'Price relative to book value per share' },
      { label: 'ROE (%)', desc: 'Return on shareholders equity' },
      { label: 'Debt-to-Equity', desc: 'Total debt relative to equity capital' },
      { label: 'Dividend Yield (%)', desc: 'Annual dividend per share / price' }
    ];

    return `
      <div class="bg-[#ff9800]/10 border border-[#ff9800]/40 rounded px-3 py-2 text-[11px] text-secondary">
        SIMULATION NOTICE: Real corporate financial statements (Revenue, Net Profit, EPS, P/E, P/B, ROE, Debt/Equity, Dividend Yield) are not loaded in this frontend-only simulation phase and are honestly marked as unavailable rather than fabricated.
      </div>

      <div class="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <!-- Company Information & Simulation Valuation -->
        <div class="xl:col-span-5 terminal-panel p-4 flex flex-col gap-3">
          <div class="flex items-center justify-between border-b border-outline pb-2">
            <span class="text-[12px] font-bold text-white uppercase">COMPANY & SIMULATION VALUATION</span>
            <span class="text-[10px] text-primary">${esc(stock.ticker)}</span>
          </div>
          <p class="text-[13px] text-on-surface-variant leading-relaxed">${esc(prof ? prof.description : stock.name)}</p>

          <div class="grid grid-cols-2 gap-2.5 text-[11px]">
            ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'SECTOR', numeric: false, value: stock.sector })}
            ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'INDUSTRY', numeric: false, value: prof ? prof.industry : stock.sector })}
            ${renderCard({ variant: 'terminal', tone: 'cyan', label: 'SIM MARKET CAP', value: fmtMarketCap(stock.marketCap) })}
            ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'SIM SHARES OUT', valueHtml: `<span class="font-num">${stock.sharesCr}</span> Cr` })}
            ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'NIFTY / SENSEX WT', value: `${(stock.niftyWeight * 100).toFixed(1)}% / ${(stock.sensexWeight * 100).toFixed(1)}%` })}
            ${renderCard({ variant: 'terminal', tone: 'amber', label: 'SECTOR BETA', value: `${stock.sectorSensitivity.toFixed(2)}x` })}
          </div>
        </div>

        <!-- Financial Metrics Table -->
        <div class="xl:col-span-7 terminal-panel p-4 flex flex-col gap-3">
          <div class="flex items-center justify-between border-b border-outline pb-2">
            <span class="text-[12px] font-bold text-white uppercase">FINANCIAL STATEMENT METRICS</span>
            <span class="text-[10px] text-on-surface-variant">FRONTEND SIMULATION SCOPE</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[12px]">
            ${unavailableMetrics.map((m) => `
              <div class="bg-[#060708] p-3 rounded border border-outline flex flex-col justify-between gap-1">
                <div class="flex items-center justify-between">
                  <span class="text-white font-bold text-[12px]">${esc(m.label)}</span>
                  ${global.BadgeUI ? global.BadgeUI.render({ label: 'Not available in simulation', variant: 'neutral', size: 'xs', icon: 'block' }) : '<span class="bs-badge bs-badge--xs bs-badge--neutral">Not available in simulation</span>'}
                </div>
                <div class="text-[11px] text-on-surface-variant">${esc(m.desc)}</div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>

      <!-- Financial Charts Empty State & Educational Health Guide -->
      <div class="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <div class="xl:col-span-7 terminal-panel p-4 flex flex-col gap-3">
          <div class="flex items-center justify-between border-b border-outline pb-2">
            <span class="text-[12px] font-bold text-white uppercase">FINANCIAL TREND CHARTS (REVENUE / PROFIT / EPS)</span>
            <span class="text-[10px] text-on-surface-variant">DATA-GATED</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            ${['Revenue Trend', 'Net Profit Trend', 'EPS Trend'].map((title) => `
              <div class="bg-[#060708] border border-dashed border-outline rounded p-4 text-center flex flex-col items-center justify-center min-h-[120px]">
                <span class="material-symbols-outlined text-[24px] text-on-surface-variant mb-1.5">bar_chart</span>
                <div class="text-[12px] font-bold text-white">${esc(title)}</div>
                <div class="text-[10px] text-on-surface-variant mt-1">Not available in simulation (no fabricated statement data)</div>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="xl:col-span-5 terminal-panel p-4 flex flex-col gap-2.5">
          <div class="border-b border-outline pb-2">
            <span class="text-[12px] font-bold text-white uppercase">EDUCATIONAL FUNDAMENTAL HEALTH GUIDE</span>
          </div>
          <div class="space-y-2 text-[12px] text-on-surface-variant leading-relaxed">
            <p><strong class="text-white">Valuation (P/E & P/B):</strong> Compare price multiples against sector peers to evaluate growth expectations vs margin of safety.</p>
            <p><strong class="text-white">Profitability (ROE):</strong> Measures how efficiently equity capital generates net earnings across economic cycles.</p>
            <p><strong class="text-white">Leverage (Debt/Equity):</strong> Higher leverage amplifies downside during interest rate hikes or Black Swan credit freezes.</p>
            <p><strong class="text-white">Simulation Focus:</strong> During this round, focus on sector sensitivity, market cap weight, and macro/news catalysts.</p>
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // TAB 5: NEWS & EVENTS (With Price Reaction & Black Swan Compatibility)
  // =========================================================================
  function getRelevantNews(stock) {
    return state.news.filter((n) => {
      const hasStock = Array.isArray(n.affectedStocks) && n.affectedStocks.includes(stock.ticker);
      const hasSector = Array.isArray(n.affectedSectors) && n.affectedSectors.includes(stock.sector);
      const isGlobal = (!n.affectedStocks || n.affectedStocks.length === 0) && (!n.affectedSectors || n.affectedSectors.length === 0);
      return hasStock || hasSector || isGlobal;
    });
  }

  function findEventPriceReaction(stock, eventId, timestampMs) {
    if (!stock || !Array.isArray(stock.history) || stock.history.length === 0) return null;
    let candleIdx = -1;
    if (eventId) {
      candleIdx = stock.history.findIndex((c) => c.eventId === eventId);
    }
    if (candleIdx === -1 && timestampMs) {
      let bestDiff = Infinity;
      stock.history.forEach((c, idx) => {
        const diff = Math.abs(c.time - timestampMs);
        if (diff <= 3 * 60 * 1000 && diff < bestDiff) {
          bestDiff = diff;
          candleIdx = idx;
        }
      });
    }
    if (candleIdx === -1) return null;
    const candle = stock.history[candleIdx];
    const before = candle.open;
    const after = candle.close;
    const pct = before > 0 ? ((after - before) / before) * 100 : 0;
    return { before, after, pct, time: candle.time };
  }

  function renderNewsEventsTab(stock) {
    const list = detailState.newsScope === 'all' ? state.news : getRelevantNews(stock);

    // Also inspect stock.history for any external/event candles (including Black Swan overrides)
    const eventCandles = stock.history.filter((c) => Boolean(c.eventId)).slice().reverse();

    return `
      <div class="terminal-panel p-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div class="flex items-center gap-2">
          <span class="text-white font-bold uppercase">NEWS & MARKET EVENTS FOR ${esc(stock.ticker)}</span>
          <span class="text-on-surface-variant">(<span class="font-num">${list.length}</span> ITEMS)</span>
        </div>
        <div class="flex gap-1">
          <button onclick="setStockNewsScope('relevant')" class="px-2.5 py-1 rounded border cursor-pointer ${detailState.newsScope === 'relevant' ? 'bg-[#192f37] border-[#4b8a98] text-[#dff2f6] font-semibold' : 'bg-[#15181e] border-outline text-on-surface-variant hover:text-white'}">RELEVANT TO ${esc(stock.ticker)} / ${esc(stock.sector.toUpperCase())}</button>
          <button onclick="setStockNewsScope('all')" class="px-2.5 py-1 rounded border cursor-pointer ${detailState.newsScope === 'all' ? 'bg-[#192f37] border-[#4b8a98] text-[#dff2f6] font-semibold' : 'bg-[#15181e] border-outline text-on-surface-variant hover:text-white'}">ALL MARKET NEWS</button>
        </div>
      </div>

      <div class="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <!-- News Feed Cards (7 Cols) -->
        <div class="xl:col-span-7 terminal-panel flex flex-col">
          <div class="panel-header">
            <span>MARKET ANNOUNCEMENTS & PRICE REACTION</span>
            ${global.BadgeUI ? global.BadgeUI.render({ label: 'Live Wire', variant: 'success', size: 'xs', dot: true }) : '<span class="bs-badge bs-badge--xs bs-badge--success">Live Wire</span>'}
          </div>
          <div class="p-4 divide-y divide-outline space-y-4">
            ${list.length === 0 ? `
              <div class="py-8 text-center text-on-surface-variant text-[12px]">No announcements affecting ${esc(stock.ticker)} yet.</div>
            ` : list.map((n) => {
              const reaction = findEventPriceReaction(stock, n.id, n.timestamp);
              return `
                <div class="pt-4 first:pt-0">
                  <div class="flex items-center flex-wrap gap-2 text-[10px] mb-1.5">
                    <span class="font-num text-primary font-bold">${fmtDateTime(n.timestamp)}</span>
                    ${global.BadgeUI ? global.BadgeUI.renderSeverityBadge(n.severity, 'xs') : `<span class="bs-badge bs-badge--xs bs-badge--info">${esc(n.severity)}</span>`}
                    ${n.severity === 'CRITICAL' ? (global.BadgeUI ? global.BadgeUI.render({ label: 'Major Market Event', variant: 'error', size: 'xs', icon: 'warning' }) : '<span class="bs-badge bs-badge--xs bs-badge--error">Major Market Event</span>') : ''}
                    <span class="text-on-surface-variant">${esc(n.category)}</span>
                    ${n.displayImpact ? `<span class="ml-auto font-num text-secondary font-bold">${esc(n.displayImpact)}</span>` : ''}
                  </div>
                  <h3 class="text-[14px] font-bold text-white mb-1">${esc(n.headline)}</h3>
                  <p class="text-[12px] text-on-surface-variant leading-relaxed">${esc(n.description)}</p>
                  <div class="flex flex-wrap items-center gap-1.5 mt-2 text-[10px]">
                    ${(n.affectedSectors || []).map((sec) => `<span class="px-1.5 py-0.5 rounded bg-[#15181e] border border-outline text-on-surface-variant">${esc(sec)}</span>`).join('')}
                    ${(n.affectedStocks || []).map((t) => `<button onclick="openStockDetail('${esc(t)}')" class="px-1.5 py-0.5 rounded bg-primary/10 border border-primary/40 text-primary font-bold cursor-pointer">${esc(t)}</button>`).join('')}
                  </div>
                  ${reaction ? `
                    <div class="mt-2.5 bg-[#060708] border border-outline rounded p-2 grid grid-cols-3 gap-2 text-[11px]">
                      <div><span class="text-[10px] text-on-surface-variant block">BEFORE</span><strong class="font-num text-white">${fmtINR(reaction.before)}</strong></div>
                      <div><span class="text-[10px] text-on-surface-variant block">AFTER</span><strong class="font-num text-white">${fmtINR(reaction.after)}</strong></div>
                      <div><span class="text-[10px] text-on-surface-variant block">REACTION</span><strong class="font-num ${reaction.pct >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(reaction.pct)}</strong></div>
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <!-- Chronological Event Timeline (5 Cols) -->
        <div class="xl:col-span-5 terminal-panel flex flex-col">
          <div class="panel-header">
            <span>EVENT TIMELINE & SHOCK REACTIONS</span>
            <span class="text-[10px] text-on-surface-variant"><span class="font-num">${eventCandles.length}</span> RECORDED</span>
          </div>
          <div class="p-4 space-y-3 text-[11px]">
            ${eventCandles.length === 0 ? `
              <div class="bg-[#060708] border border-outline rounded p-4 text-center text-on-surface-variant">
                No triggered price-shock or event candles recorded for ${esc(stock.ticker)} yet. Scheduled news & external market updates appear here with pre/post prices.
              </div>
            ` : eventCandles.map((c) => {
              const pct = c.open > 0 ? ((c.close - c.open) / c.open) * 100 : 0;
              const matchedNews = state.news.find((n) => n.id === c.eventId);
              return `
                <div class="p-3 bg-[#060708] border border-outline rounded flex flex-col gap-1.5">
                  <div class="flex items-center justify-between">
                    <span class="font-num text-primary font-bold">${esc(c.eventId)}</span>
                    <span class="font-num text-on-surface-variant">${fmtDateTime(c.time)}</span>
                  </div>
                  ${matchedNews ? `<div class="text-white font-semibold text-[12px]">${esc(matchedNews.headline)}</div>` : ''}
                  <div class="flex items-center justify-between border-t border-outline pt-1.5">
                    <span>Pre: <strong class="font-num text-white">${fmtINR(c.open)}</strong></span>
                    <span>Post: <strong class="font-num text-white">${fmtINR(c.close)}</strong></span>
                    <span class="font-num font-bold ${pct >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(pct)}</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // TAB 6: MY POSITION
  // =========================================================================
  function renderMyPositionTab(stock, holding, summary) {
    const stockTxns = state.transactions.filter((t) => t.ticker === stock.ticker);
    const sectorHoldingsVal = summary.holdings
      .filter((h) => h.sector === stock.sector)
      .reduce((acc, h) => acc + h.marketValue, 0);
    const sectorConcPct = summary.totalPortfolioValue > 0
      ? (sectorHoldingsVal / summary.totalPortfolioValue) * 100
      : 0;
    const tickerRealized = Number(state.portfolio.realizedByTicker[stock.ticker] || 0);
    const totalTickerPnL = (holding ? holding.unrealizedPnL : 0) + tickerRealized;
    const pnlContributionPct = summary.totalPnL !== 0
      ? (totalTickerPnL / Math.abs(summary.totalPnL)) * 100
      : 0;

    return `
      <!-- Current Holding Card -->
      ${holding ? `
        <div class="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-2.5">
          ${renderCard({ variant: 'summary', tone: 'neutral', label: 'QUANTITY OWNED', value: String(holding.quantity), icon: 'inventory_2', iconSize: 22, valueSizeClass: 'text-[19px] font-bold' })}
          ${renderCard({ variant: 'info', tone: 'neutral', label: 'AVG BUY PRICE', value: fmtINR(holding.avgBuyPrice), valueSizeClass: 'text-[17px] font-bold' })}
          ${renderCard({ variant: 'summary', tone: 'cyan', label: 'CURRENT PRICE', value: fmtINR(stock.currentPrice), icon: 'payments', iconSize: 22, valueSizeClass: 'text-[17px] font-bold' })}
          ${renderCard({ variant: 'info', tone: 'neutral', label: 'TOTAL INVESTED', value: fmtINR(holding.costBasis), valueSizeClass: 'text-[17px] font-bold' })}
          ${renderCard({ variant: 'summary', tone: 'cyan', label: 'MARKET VALUE', value: fmtINR(holding.marketValue), valueSizeClass: 'text-[17px] font-bold' })}
          ${renderCard({ variant: 'perf', tone: resolveTone(holding.unrealizedPnL), label: 'UNREALIZED P&L', value: fmtSignedINR(holding.unrealizedPnL), icon: holding.unrealizedPnL >= 0 ? 'trending_up' : 'trending_down', iconSize: 24, valueSizeClass: 'text-[17px] font-bold' })}
          ${renderCard({ variant: 'perf', tone: resolveTone(holding.unrealizedPnLPct), label: 'RETURN %', value: fmtSignedPct(holding.unrealizedPnLPct), sub: `Weight: ${holding.allocationPct.toFixed(2)}%`, logoHtml: global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: stock.ticker, name: stock.name, assetType: 'STOCK', size: 26 }) : '', valueSizeClass: 'text-[19px] font-bold' })}
        </div>
      ` : `
        <div class="terminal-panel p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <div class="text-[15px] font-bold text-white">You don't currently own this stock.</div>
            <div class="text-[12px] text-on-surface-variant mt-1">
              Available Cash: <strong class="font-num text-white">${fmtINR(summary.availableCash)}</strong> • Realized P&L in ${esc(stock.ticker)}: <strong class="font-num ${tickerRealized >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(tickerRealized)}</strong>
            </div>
          </div>
          <button onclick="openStockTradeDrawer('BUY')" class="px-5 py-2.5 bg-tertiary hover:bg-[#00c853] text-black font-extrabold rounded text-[12px] cursor-pointer">
            BUY ${esc(stock.ticker)} STOCK
          </button>
        </div>
      `}

      <!-- Position Analysis & Trading History -->
      <div class="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <div class="xl:col-span-4 terminal-panel p-4 text-[12px] flex flex-col gap-2.5">
          <div class="border-b border-outline pb-2 text-[11px] font-bold text-white uppercase">PORTFOLIO IMPACT ANALYSIS</div>
          <div class="flex justify-between py-1.5 border-b border-outline">
            <span class="text-on-surface-variant">% of Portfolio Invested:</span>
            <strong class="font-num text-white">${holding ? holding.allocationPct.toFixed(2) : '0.00'}%</strong>
          </div>
          <div class="flex justify-between py-1.5 border-b border-outline">
            <span class="text-on-surface-variant">${esc(stock.sector)} Sector Concentration:</span>
            <strong class="font-num text-white">${sectorConcPct.toFixed(2)}%</strong>
          </div>
          <div class="flex justify-between py-1.5 border-b border-outline">
            <span class="text-on-surface-variant">Current Exposure:</span>
            <strong class="font-num text-white">${fmtINR(holding ? holding.marketValue : 0)}</strong>
          </div>
          <div class="flex justify-between py-1.5 border-b border-outline">
            <span class="text-on-surface-variant">Realized P&L (${esc(stock.ticker)}):</span>
            <strong class="font-num ${tickerRealized >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(tickerRealized)}</strong>
          </div>
          <div class="flex justify-between py-1.5 border-b border-outline">
            <span class="text-on-surface-variant">P&L Contribution:</span>
            <strong class="font-num ${totalTickerPnL >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(totalTickerPnL)} (${summary.totalPnL !== 0 ? `${pnlContributionPct.toFixed(1)}%` : '0.0%'})</strong>
          </div>
          <div class="flex justify-between py-1.5">
            <span class="text-on-surface-variant">Position Status:</span>
            <strong class="${!holding ? 'text-on-surface-variant' : holding.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error'}">
              ${!holding ? 'NO OPEN POSITION' : holding.unrealizedPnL >= 0 ? 'PROFITABLE' : 'IN DRAWDOWN'}
            </strong>
          </div>
        </div>

        <div class="xl:col-span-8 terminal-panel flex flex-col">
          <div class="panel-header">
            <span>TRADING HISTORY FOR ${esc(stock.ticker)} (<span class="font-num">${stockTxns.length}</span>)</span>
            <span class="text-[10px] text-on-surface-variant"><span class="font-num">0.1%</span> FEE INCLUDED</span>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-[12px] whitespace-nowrap">
              <thead class="bg-[#15181e] text-[10px] text-on-surface-variant border-b border-outline">
                <tr>
                  <th class="py-2.5 px-3">DATE / TIME</th>
                  <th class="py-2.5 px-3">SIDE</th>
                  <th class="py-2.5 px-3">TYPE</th>
                  <th class="py-2.5 px-3 text-right">QTY</th>
                  <th class="py-2.5 px-3 text-right">EXEC PRICE</th>
                  <th class="py-2.5 px-3 text-right">FEE (0.1%)</th>
                  <th class="py-2.5 px-3 text-right">TOTAL VALUE</th>
                  <th class="py-2.5 px-3 text-right">REALIZED P&L</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-outline">
                ${stockTxns.length === 0 ? `
                  <tr><td colspan="8" class="py-8 text-center text-on-surface-variant">No executed trades for ${esc(stock.ticker)} yet.</td></tr>
                ` : stockTxns.map((t) => `
                  <tr class="hover:bg-[#15181e]">
                    <td class="py-2.5 px-3 font-num text-on-surface-variant">${esc(t.time)}</td>
                    <td class="py-2.5 px-3">${global.BadgeUI ? global.BadgeUI.renderTransactionType(t.side, false, 'xs') : `<span class="bs-badge bs-badge--xs ${t.side === 'BUY' ? 'bs-badge--info' : 'bs-badge--error'}">${esc(t.side)}</span>`}</td>
                    <td class="py-2.5 px-3 text-on-surface-variant">${esc(t.orderType)}</td>
                    <td class="py-2.5 px-3 font-num text-right text-white font-bold">${t.quantity}</td>
                    <td class="py-2.5 px-3 font-num text-right text-white">${fmtINR(t.price)}</td>
                    <td class="py-2.5 px-3 font-num text-right text-secondary">${fmtINR(t.fee)}</td>
                    <td class="py-2.5 px-3 font-num text-right text-white font-bold">${fmtINR(t.totalAmount)}</td>
                    <td class="py-2.5 px-3 font-num text-right font-bold ${t.side === 'SELL' ? (t.realizedPnL >= 0 ? 'text-tertiary' : 'text-error') : 'text-on-surface-variant'}">${t.side === 'SELL' ? fmtSignedINR(t.realizedPnL) : '—'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // PERSISTENT BOTTOM BAR & SLIDE-OVER ORDER DRAWER (SECTION 10)
  // =========================================================================
  function renderPersistentTradeBar(stock, holding, summary, tradingAllowed) {
    return `
      <div class="fixed bottom-[26px] left-0 lg:left-[200px] xl:left-[220px] right-0 z-30 bg-[#0e1013]/95 backdrop-blur border-t border-outline px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-4 text-[12px]">
          <div>
            <span class="text-primary font-bold">${esc(stock.ticker)}</span>
            <span class="font-num text-white font-bold ml-2">${fmtINR(stock.currentPrice)}</span>
            <span class="font-num ml-1.5 text-[11px] font-bold ${stock.pctChange >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(stock.pctChange)}</span>
          </div>
          <span class="hidden md:inline text-outline">|</span>
          <span class="hidden md:inline text-[11px] text-on-surface-variant">Cash: <strong class="font-num text-white">${fmtINR(summary.availableCash)}</strong></span>
          <span class="hidden sm:inline text-[11px] text-on-surface-variant">Owned: <strong class="font-num text-white">${holding ? holding.quantity : 0}</strong></span>
        </div>

        <div class="flex items-center gap-2 w-full sm:w-auto">
          ${!tradingAllowed ? `<span class="text-[11px] text-error font-bold mr-2">TRADING HALTED (${esc(state.marketStatus)})</span>` : ''}
          <button onclick="openStockTradeDrawer('BUY')" ${tradingAllowed ? '' : 'disabled'} class="flex-1 sm:flex-none px-6 py-2 bg-tertiary hover:bg-[#00c853] text-black font-extrabold rounded text-[12px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
            BUY
          </button>
          <button onclick="openStockTradeDrawer('SELL')" ${tradingAllowed ? '' : 'disabled'} class="flex-1 sm:flex-none px-6 py-2 bg-error hover:bg-[#d50000] text-white font-extrabold rounded text-[12px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
            SELL
          </button>
        </div>
      </div>
    `;
  }

  function renderOrderDrawer(stock, holding, summary, tradingAllowed) {
    const form = getFormState();
    const preview = validateAndPreviewOrder({
      side: form.side,
      ticker: stock.ticker,
      orderType: form.orderType,
      quantity: form.quantity,
      limitPrice: form.limitPrice
    });

    return `
      <div class="fixed inset-0 z-40 flex justify-end modal-backdrop" onclick="if(event.target===this) closeStockTradeDrawer()">
        <div class="w-full max-w-md bg-surface border-l border-outline h-full flex flex-col justify-between p-4 overflow-y-auto shadow-2xl">
          <div class="space-y-3">
            <div class="flex items-center justify-between border-b border-outline pb-3">
              <div>
                <div class="text-[15px] font-bold text-white">${esc(stock.name)} (${esc(stock.ticker)})</div>
                <div class="font-num text-[12px] text-primary font-bold mt-0.5">${fmtINR(stock.currentPrice)} <span class="ml-1 ${stock.pctChange >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(stock.pctChange)}</span></div>
              </div>
              <button onclick="closeStockTradeDrawer()" class="p-1.5 text-on-surface-variant hover:text-white rounded cursor-pointer">
                <span class="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            ${!tradingAllowed ? `
              <div class="p-3 rounded bg-error/15 border border-error text-error text-[11px] font-bold">
                Market is ${esc(state.marketStatus)}. Orders cannot be submitted.
              </div>
            ` : ''}

            <!-- Buy / Sell Toggle -->
            <div class="grid grid-cols-2 gap-1 bg-[#060708] p-1 rounded border border-outline">
              <button onclick="setTradeFormSide('BUY')" class="py-2 rounded font-bold text-[12px] cursor-pointer ${form.side === 'BUY' ? 'bg-tertiary text-black' : 'text-on-surface-variant hover:text-white'}">BUY</button>
              <button onclick="setTradeFormSide('SELL')" class="py-2 rounded font-bold text-[12px] cursor-pointer ${form.side === 'SELL' ? 'bg-error text-white' : 'text-on-surface-variant hover:text-white'}">SELL</button>
            </div>

            <!-- Order Type: Market / Limit -->
            <div class="grid grid-cols-2 gap-1 bg-[#060708] p-1 rounded border border-outline">
              <button onclick="setTradeFormOrderType('MARKET')" class="py-1.5 rounded font-bold text-[11px] cursor-pointer ${form.orderType === 'MARKET' ? 'bg-primary text-black' : 'text-on-surface-variant hover:text-white'}">MARKET</button>
              <button onclick="setTradeFormOrderType('LIMIT')" class="py-1.5 rounded font-bold text-[11px] cursor-pointer ${form.orderType === 'LIMIT' ? 'bg-primary text-black' : 'text-on-surface-variant hover:text-white'}">LIMIT</button>
            </div>

            ${form.orderType === 'LIMIT' ? `
              <div>
                <div class="flex justify-between text-[10px] text-on-surface-variant uppercase mb-1">
                  <span>Limit Price (₹)</span>
                  <span>Market: ${fmtINR(stock.currentPrice)}</span>
                </div>
                <input id="stock-trade-limit-input" type="number" step="0.01" min="0.01" value="${esc(form.limitPrice || stock.currentPrice)}" oninput="updateTradeFormLimit(this.value)" class="w-full bg-[#060708] border border-outline focus:border-primary rounded px-3 py-2 text-white text-[13px] outline-none"/>
              </div>
            ` : ''}

            <div>
              <div class="flex justify-between text-[10px] text-on-surface-variant uppercase mb-1">
                <span>Quantity (Shares)</span>
                <span>${form.side === 'SELL' ? `Owned: <span class="font-num">${preview.ownedShares}</span> (Avail: <span class="font-num">${preview.availableShares}</span>)` : `Max: <span class="font-num">${Math.floor(summary.freeCash / (stock.currentPrice * (1 + SIMULATION_CONFIG.transactionFeeRate)))}</span>`}</span>
              </div>
              <input id="stock-trade-qty-input" type="number" step="1" min="1" value="${esc(form.quantity)}" oninput="updateTradeFormQty(this.value)" class="w-full bg-[#060708] border border-outline focus:border-primary rounded px-3 py-2 text-white text-[13px] outline-none"/>
              <div class="grid grid-cols-4 gap-1.5 mt-2">
                ${form.side === 'BUY' ? `
                  <button onclick="setTradeQtyPreset(0.25, '${esc(stock.ticker)}')" class="py-1 bg-[#15181e] hover:bg-[#21262d] border border-outline rounded text-[10px] text-on-surface-variant cursor-pointer">25%</button>
                  <button onclick="setTradeQtyPreset(0.50, '${esc(stock.ticker)}')" class="py-1 bg-[#15181e] hover:bg-[#21262d] border border-outline rounded text-[10px] text-on-surface-variant cursor-pointer">50%</button>
                  <button onclick="setTradeQtyPreset(0.75, '${esc(stock.ticker)}')" class="py-1 bg-[#15181e] hover:bg-[#21262d] border border-outline rounded text-[10px] text-on-surface-variant cursor-pointer">75%</button>
                  <button onclick="setTradeQtyPreset(1.00, '${esc(stock.ticker)}')" class="py-1 bg-[#15181e] hover:bg-[#21262d] border border-outline rounded text-[10px] text-on-surface-variant cursor-pointer">MAX</button>
                ` : `
                  <button onclick="setTradeSellPreset(0.25, '${esc(stock.ticker)}')" class="py-1 bg-[#15181e] hover:bg-[#21262d] border border-outline rounded text-[10px] text-on-surface-variant cursor-pointer">25%</button>
                  <button onclick="setTradeSellPreset(0.50, '${esc(stock.ticker)}')" class="py-1 bg-[#15181e] hover:bg-[#21262d] border border-outline rounded text-[10px] text-on-surface-variant cursor-pointer">50%</button>
                  <button onclick="setTradeSellPreset(0.75, '${esc(stock.ticker)}')" class="py-1 bg-[#15181e] hover:bg-[#21262d] border border-outline rounded text-[10px] text-on-surface-variant cursor-pointer">75%</button>
                  <button onclick="setTradeSellPreset(1.00, '${esc(stock.ticker)}')" class="py-1 bg-[#15181e] hover:bg-[#21262d] border border-outline rounded text-[10px] text-on-surface-variant cursor-pointer">ALL</button>
                `}
              </div>
            </div>

            <div id="stock-trade-breakdown" class="bg-[#060708] p-3 rounded border border-outline space-y-1.5 text-[11px]">
              ${renderDrawerBreakdownHtml(preview)}
            </div>

            <div id="stock-trade-error" class="${preview.valid ? 'hidden' : ''} p-2.5 rounded bg-error/15 border border-error/50 text-error text-[11px]">
              ${esc(preview.error)}
            </div>
          </div>

          <div class="pt-4 border-t border-outline mt-4 space-y-2">
            <button id="stock-trade-submit-btn" onclick="requestOrderConfirmation('${esc(stock.ticker)}')" ${(!preview.valid || !tradingAllowed) ? 'disabled' : ''} class="w-full py-2.5 rounded font-extrabold text-[13px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${form.side === 'BUY' ? 'bg-tertiary hover:bg-[#00c853] text-black' : 'bg-error hover:bg-[#d50000] text-white'}">
              ${form.side === 'BUY' ? `REVIEW BUY ${esc(stock.ticker)}` : `REVIEW SELL ${esc(stock.ticker)}`}
            </button>
            <button onclick="closeStockTradeDrawer()" class="w-full py-2 bg-[#15181e] hover:bg-[#21262d] text-on-surface-variant rounded text-[11px] font-bold cursor-pointer">CLOSE</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderDrawerBreakdownHtml(preview) {
    const isBuy = preview.side === 'BUY';
    return `
      <div class="flex justify-between text-on-surface-variant">
        <span>${preview.orderType === 'LIMIT' && !preview.willExecuteImmediately ? 'Limit Price:' : 'Execution Price:'}</span>
        <span class="text-white font-bold">${fmtINR(preview.executionPrice)}</span>
      </div>
      <div class="flex justify-between text-on-surface-variant">
        <span>${isBuy ? 'Order Value:' : 'Gross Sale Value:'}</span>
        <span class="text-white">${fmtINR(preview.orderValue)}</span>
      </div>
      <div class="flex justify-between text-on-surface-variant">
        <span>Transaction Fee (0.1%):</span>
        <span class="text-secondary">${fmtINR(preview.fee)}</span>
      </div>
      <div class="flex justify-between border-t border-outline pt-1.5 text-white font-bold">
        <span>${isBuy ? 'Total Cost:' : 'Net Sale Proceeds:'}</span>
        <span class="${isBuy ? 'text-primary' : 'text-tertiary'}">${fmtINR(preview.totalAmount)}</span>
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

  function refreshDrawerBreakdown(ticker) {
    const stock = getStock(ticker);
    if (!stock) return;
    const form = getFormState();
    const preview = validateAndPreviewOrder({
      side: form.side,
      ticker: stock.ticker,
      orderType: form.orderType,
      quantity: form.quantity,
      limitPrice: form.limitPrice
    });
    const box = document.getElementById('stock-trade-breakdown');
    const errBox = document.getElementById('stock-trade-error');
    const btn = document.getElementById('stock-trade-submit-btn');
    const tradingAllowed = state.marketStatus === 'OPEN' || state.marketStatus === 'EMERGENCY TRADING';

    if (box) box.innerHTML = renderDrawerBreakdownHtml(preview);
    if (errBox) {
      errBox.textContent = preview.error || '';
      errBox.classList.toggle('hidden', preview.valid);
    }
    if (btn) btn.disabled = !preview.valid || !tradingAllowed;
  }

  // =========================================================================
  // GLOBAL HANDLERS FOR UPGRADED STOCK DETAIL VIEW
  // =========================================================================
  global.setStockDetailTab = function (tabId) {
    detailState.activeTab = tabId || 'overview';
    renderStockDetailView();
  };

  global.setStockDetailChartType = function (chartType) {
    detailState.chartType = chartType;
    state.ui.chartType = chartType;
    if (stockChartInstance) stockChartInstance.setChartType(chartType);
    renderStockDetailView();
  };

  global.setStockDetailTimeframe = function (tf) {
    detailState.timeframe = tf;
    state.ui.chartTimeframe = tf;
    if (stockChartInstance) stockChartInstance.setTimeframe(tf);
    renderStockDetailView();
  };

  global.toggleStockChartIndicator = function (key) {
    detailState.indicators[key] = !detailState.indicators[key];
    if (stockChartInstance) stockChartInstance.setIndicators(detailState.indicators);
    renderStockDetailView();
  };

  global.zoomStockDetailChart = function (factor) {
    if (stockChartInstance) stockChartInstance.zoomBy(factor);
  };

  global.resetStockDetailChartZoom = function () {
    if (stockChartInstance) stockChartInstance.resetZoom();
  };

  global.setStockNewsScope = function (scope) {
    detailState.newsScope = scope;
    renderStockDetailView();
  };

  global.openStockTradeDrawer = function (side) {
    const form = getFormState();
    if (side === 'BUY' || side === 'SELL') {
      form.side = side;
    }
    const stock = getStock(state.ui.selectedTicker);
    if (stock && !form.limitPrice) {
      form.limitPrice = stock.currentPrice.toFixed(2);
    }
    detailState.drawerOpen = true;
    renderStockDetailView();
  };

  global.closeStockTradeDrawer = function () {
    detailState.drawerOpen = false;
    renderStockDetailView();
  };

  global.StockDetailUI = {
    renderStockDetailView,
    refreshDrawerBreakdown,
    getFormState,
    detailState
  };
})(typeof window !== 'undefined' ? window : globalThis);

