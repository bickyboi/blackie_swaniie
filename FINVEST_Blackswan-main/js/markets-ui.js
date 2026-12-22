/**
 * Black Swan Terminal - Reactive Markets, Equity, Stock Detail & Portfolio UI
 * Renders all participant-facing views from the single shared MarketState store.
 */
(function (global) {
  'use strict';

  const { MARKET_CATEGORIES, SECTORS, SIMULATION_CONFIG } = global.MarketData;
  const { esc, fmtINR, fmtSignedINR, fmtSignedPct, fmtCountdown, fmtTime } = global.MarketUtils;
  const { state, getStock, getAllStocks, getProperty, getReit, getBond, getForexPair, getMoneyMarketInstrument, getInstrument, subscribe, notify } = global.MarketState;
  const { getSecondsUntilNextTick } = global.MarketSimulation;
  const { validateAndPreviewOrder, placeOrder, cancelOrder } = global.TradingEngine;
  const { getPortfolioSummary, getHoldingForTicker } = global.PortfolioEngine;
  const { renderCard, resolveTone } = global.CardUI;

  let stockDetailChart = null;
  let indexOverviewChart = null;
  let indexDetailChart = null;
  let pendingConfirmOrder = null;

  // Shared UI state for the stock-detail order form
  const tradeFormState = global._sharedTradeFormState || (global._sharedTradeFormState = {
    side: 'BUY',
    orderType: 'MARKET',
    quantity: 10,
    limitPrice: ''
  });

  function assetLogo(opts) {
    return global.AssetLogos ? global.AssetLogos.renderAssetLogo(opts) : '';
  }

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
        return { label: 'Market Frozen', variant: 'error', icon: 'cancel', dot: false, badgeClass: 'bs-badge bs-badge--error bs-badge--sm', dotClass: 'bg-[#df838d]', textClass: 'text-[#df838d]' };
      case 'EMERGENCY TRADING':
        return { label: 'Emergency Trading', variant: 'warning', icon: 'warning', dot: false, badgeClass: 'bs-badge bs-badge--warning bs-badge--sm', dotClass: 'bg-[#d6a55c]', textClass: 'text-[#d6a55c]' };
      case 'CLOSED':
        return { label: 'Market Closed', variant: 'neutral', icon: 'schedule', dot: false, badgeClass: 'bs-badge bs-badge--neutral bs-badge--sm', dotClass: 'bg-[#9ba5b3]', textClass: 'text-[#9ba5b3]' };
      default:
        return { label: 'Market Open', variant: 'success', icon: 'check_circle', dot: true, badgeClass: 'bs-badge bs-badge--success bs-badge--sm', dotClass: 'bg-[#6cc497]', textClass: 'text-[#6cc497]' };
    }
  }

  function computeMarketBreadth() {
    const stocks = getAllStocks();
    let advancing = 0;
    let declining = 0;
    let unchanged = 0;
    let totalPct = 0;

    stocks.forEach((s) => {
      totalPct += s.pctChange;
      if (s.pctChange > 0) advancing += 1;
      else if (s.pctChange < 0) declining += 1;
      else unchanged += 1;
    });

    const avgPct = stocks.length > 0 ? totalPct / stocks.length : 0;
    let sentiment = 'NEUTRAL';
    if (advancing >= 12 || avgPct >= 0.35) sentiment = 'BULLISH';
    else if (declining >= 12 || avgPct <= -0.35) sentiment = 'BEARISH';

    const byChangeDesc = [...stocks].sort((a, b) => b.pctChange - a.pctChange);
    const byChangeAsc = [...stocks].sort((a, b) => a.pctChange - b.pctChange);
    const byVolDesc = [...stocks].sort((a, b) => b.volume - a.volume);

    return {
      advancing,
      declining,
      unchanged,
      avgPct,
      sentiment,
      topGainers: byChangeDesc.slice(0, 5),
      topLosers: byChangeAsc.slice(0, 5),
      mostActive: byVolDesc.slice(0, 5),
      topGainer: byChangeDesc[0],
      topLoser: byChangeAsc[0],
      mostActiveStock: byVolDesc[0]
    };
  }

  // =========================================================================
  // HEADER, MARQUEE, EVENT BANNER & COUNTDOWN SYNC
  // =========================================================================
  function renderHeaderAndChrome() {
    const summary = getPortfolioSummary();
    const statusMeta = getStatusMeta(state.marketStatus);

    const elVal = document.getElementById('header-portfolio-val');
    const elPnL = document.getElementById('header-portfolio-pnl');
    if (elVal) elVal.textContent = fmtINR(summary.totalPortfolioValue);
    if (elPnL) {
      const isPos = summary.returnPct >= 0;
      elPnL.textContent = fmtSignedPct(summary.returnPct);
      elPnL.className = isPos
        ? 'bs-badge bs-badge--xs bs-badge--success font-num'
        : 'bs-badge bs-badge--xs bs-badge--error font-num';
    }

    const headerPill = document.getElementById('header-market-pill');
    const headerBeacon = document.getElementById('header-market-beacon');
    const headerStatusText = document.getElementById('header-market-status-text');
    const headerDayText = document.getElementById('header-day-counter');
    if (headerPill) headerPill.className = `bs-badge bs-badge--xs bs-badge--${statusMeta.variant || 'success'}`;
    if (headerBeacon) headerBeacon.className = 'bs-badge-dot';
    if (headerStatusText) {
      headerStatusText.textContent = statusMeta.label;
      headerStatusText.className = '';
    }
    if (headerDayText) headerDayText.textContent = state.dayCounter;

    // Orders count badge in sidebar
    const ordersBadge = document.getElementById('sidebar-orders-count');
    if (ordersBadge) {
      ordersBadge.textContent = String(state.openOrders.length);
      ordersBadge.classList.toggle('hidden', state.openOrders.length === 0);
    }

    // Countdown labels across views
    const secLeft = getSecondsUntilNextTick();
    const cdText = fmtCountdown(secLeft);
    document.querySelectorAll('.sim-tick-countdown').forEach((el) => {
      el.textContent = cdText;
    });

    // Event / Crisis Alert Banner (from external Admin/Event integration only)
    const banner = document.getElementById('black-swan-alert-banner');
    const alertText = document.getElementById('black-swan-alert-text');
    if (banner && alertText) {
      if (state.activeEventBanner) {
        alertText.innerHTML = `<strong>${esc(state.activeEventBanner.severity)} EVENT:</strong> ${esc(state.activeEventBanner.headline)}${state.activeEventBanner.description ? ' — ' + esc(state.activeEventBanner.description) : ''}`;
        banner.classList.remove('hidden');
      } else if (state.marketStatus === 'FROZEN' || state.marketStatus === 'CLOSED') {
        alertText.innerHTML = `<strong>${esc(statusMeta.label)}:</strong> ${esc(state.statusReason || 'Trading has been temporarily suspended by market operations. Portfolio & holdings remain intact.')}`;
        banner.classList.remove('hidden');
      } else {
        banner.classList.add('hidden');
      }
    }
  }

  function renderTickerMarquee() {
    const marquee = document.getElementById('live-ticker-marquee');
    if (!marquee) return;

    const cfg = state.tickerConfig || {
      indices: true, stocks: true, commodities: true, forex: true,
      yields: true, intelligence: true, portfolio: true, clock: true, news: true
    };
    const items = [];

    // 1. Breaking News (prioritised when high/critical)
    if (cfg.news !== false && Array.isArray(state.news) && state.news.length > 0) {
      const topNews = state.news[0];
      const isBreaking = topNews.severity === 'HIGH' || topNews.severity === 'CRITICAL';
      items.push({
        badge: isBreaking ? 'BREAKING' : 'WIRE',
        badgeVariant: isBreaking ? 'error' : 'info',
        label: topNews.headline,
        val: fmtTime(topNews.timestamp),
        statusText: '',
        statusCls: 'text-on-surface-variant',
        onclick: `navigateTo('news')`
      });
    }

    // 2. Market Indices
    if (cfg.indices !== false && state.indices) {
      [state.indices.NIFTY50, state.indices.SENSEX].filter(Boolean).forEach((idx) => {
        const idxSym = (idx.name || '').toUpperCase().includes('SENSEX') ? 'SENSEX' : 'NIFTY50';
        items.push({
          logoHtml: assetLogo({ symbol: idxSym, name: idx.name, assetType: 'INDEX', size: 14 }),
          label: idx.shortName || idx.name,
          val: idx.currentValue.toLocaleString('en-IN', { minimumFractionDigits: 2 }),
          statusText: fmtSignedPct(idx.pctChange),
          statusCls: idx.pctChange > 0 ? 'text-tertiary' : idx.pctChange < 0 ? 'text-error' : 'text-on-surface-variant',
          onclick: `setMarketCategory('indices')`
        });
      });
    }

    // 3. Equity Stocks (top 6)
    if (cfg.stocks !== false) {
      getAllStocks().slice(0, 6).forEach((s) => {
        items.push({
          logoHtml: assetLogo({ symbol: s.ticker, name: s.name, assetType: 'STOCK', size: 14 }),
          label: s.ticker,
          val: fmtINR(s.currentPrice),
          statusText: fmtSignedPct(s.pctChange),
          statusCls: s.pctChange > 0 ? 'text-tertiary' : s.pctChange < 0 ? 'text-error' : 'text-on-surface-variant',
          onclick: `openStockDetail('${s.ticker}')`
        });
      });
    }

    // 3b. Selected ETFs & Top ETF
    if (cfg.etfs !== false && global.MarketState.getAllEtfs) {
      const etfs = global.MarketState.getAllEtfs();
      ['ETF-EQ-01', 'ETF-EQ-02', 'ETF-CM-01', 'ETF-DB-01', 'ETF-IN-01'].forEach((eid) => {
        const e = etfs.find((x) => x.id === eid);
        if (e) {
          items.push({
            logoHtml: assetLogo({ symbol: e.id, name: e.name, assetType: 'ETF', size: 14 }),
            badge: 'ETF',
            badgeVariant: 'info',
            label: e.ticker,
            val: fmtINR(e.currentPrice),
            statusText: fmtSignedPct(e.pctChange),
            statusCls: e.pctChange > 0 ? 'text-tertiary' : e.pctChange < 0 ? 'text-error' : 'text-on-surface-variant',
            onclick: `openEtfDetail('${e.id}')`
          });
        }
      });
    }

    // 3c. Crypto Spot INR (BTC, ETH, SOL)
    if (cfg.crypto !== false && global.MarketState.getAllCryptoCoins) {
      const coins = global.MarketState.getAllCryptoCoins();
      ['BTC', 'ETH', 'SOL'].forEach((csym) => {
        const c = coins.find((x) => x.symbol === csym);
        if (c) {
          items.push({
            logoHtml: assetLogo({ symbol: c.symbol, name: c.name, assetType: 'CRYPTO', size: 14 }),
            badge: 'CRYPTO',
            badgeVariant: 'info',
            label: c.pair,
            val: fmtINR(c.currentPrice, c.priceDecimals !== undefined ? c.priceDecimals : 2),
            statusText: fmtSignedPct(c.pctChange),
            statusCls: c.pctChange > 0 ? 'text-tertiary' : c.pctChange < 0 ? 'text-error' : 'text-on-surface-variant',
            onclick: `openCryptoTerminal('${c.symbol}')`
          });
        }
      });
    }

    // 4. Commodities
    if (cfg.commodities !== false && global.MarketState.getAllCommodities) {
      global.MarketState.getAllCommodities().forEach((c) => {
        items.push({
          logoHtml: assetLogo({ symbol: c.symbol, name: c.name, assetType: 'COMMODITY', size: 14 }),
          label: `${c.symbol}/${c.unitLower || 'u'}`,
          val: fmtINR(c.currentPrice),
          statusText: fmtSignedPct(c.pctChange),
          statusCls: c.pctChange > 0 ? 'text-tertiary' : c.pctChange < 0 ? 'text-error' : 'text-on-surface-variant',
          onclick: `openCommodityDetail('${c.symbol}')`
        });
      });
    }

    // 5. Forex
    if (cfg.forex !== false && global.MarketState.getAllForexPairs) {
      global.MarketState.getAllForexPairs().forEach((fx) => {
        const pre = fx.quoteCurrency === 'INR' ? '₹' : fx.quoteCurrency === 'USD' ? '$' : '¥';
        items.push({
          logoHtml: assetLogo({ symbol: fx.id, name: fx.name, assetType: 'FOREX', size: 14 }),
          label: fx.id,
          val: `${pre}${Number(fx.currentPrice).toFixed(fx.decimals || 4)}`,
          statusText: fmtSignedPct(fx.pctChange),
          statusCls: fx.pctChange > 0 ? 'text-tertiary' : fx.pctChange < 0 ? 'text-error' : 'text-on-surface-variant',
          onclick: `openForexDetail('${fx.id}')`
        });
      });
    }

    // 6. Bond & Money Market Yields (displayed in % / bps, not stock %)
    if (cfg.yields !== false && state.yieldCurve) {
      const yc = state.yieldCurve;
      items.push({
        label: '10Y G-SEC YLD',
        val: `${Number(yc.gsecLongPct || 7.35).toFixed(2)}%`,
        statusText: `${yc.globalCreditSpreadShiftBps ? `${yc.globalCreditSpreadShiftBps >= 0 ? '+' : ''}${yc.globalCreditSpreadShiftBps}bps` : '0bps'}`,
        statusCls: 'text-primary',
        onclick: `setMarketCategory('bonds')`
      });
      const tbr = getMoneyMarketInstrument ? getMoneyMarketInstrument('TBR-001') : null;
      if (tbr) {
        items.push({
          label: '91D T-BILL',
          val: `${tbr.annualYieldPct.toFixed(2)}%`,
          statusText: `${tbr.yieldChangePct >= 0 ? '+' : ''}${Math.round((tbr.yieldChangePct || 0) * 100)}bps`,
          statusCls: 'text-tertiary',
          onclick: `openMoneyMarketDetail('TBR-001')`
        });
      }
    }

    // 7. Market Intelligence (Breadth, Volatility, Top Gainer/Loser, Status)
    if (cfg.intelligence !== false) {
      const breadth = computeMarketBreadth();
      const allEq = getAllStocks();
      const avgAbsMove = allEq.length ? allEq.reduce((s, x) => s + Math.abs(x.pctChange || 0), 0) / allEq.length : 0;
      const volClass = avgAbsMove >= 3 ? 'EXTREME' : avgAbsMove >= 1.5 ? 'HIGH' : avgAbsMove >= 0.6 ? 'ELEVATED' : 'NORMAL';
      items.push({
        label: 'BREADTH',
        val: `${breadth.advancing}▲ / ${breadth.declining}▼`,
        statusText: `VOL: ${volClass}`,
        statusCls: volClass === 'EXTREME' || volClass === 'HIGH' ? 'text-error' : 'text-primary',
        onclick: ''
      });
      if (breadth.topGainers[0]) {
        const g = breadth.topGainers[0];
        items.push({
          logoHtml: assetLogo({ symbol: g.ticker, name: g.name, assetType: 'STOCK', size: 14 }),
          label: `TOP GAINER ${g.ticker}`,
          val: fmtINR(g.currentPrice),
          statusText: fmtSignedPct(g.pctChange),
          statusCls: 'text-tertiary',
          onclick: `openStockDetail('${g.ticker}')`
        });
      }
      if (breadth.topLosers[0]) {
        const l = breadth.topLosers[0];
        items.push({
          logoHtml: assetLogo({ symbol: l.ticker, name: l.name, assetType: 'STOCK', size: 14 }),
          label: `TOP LOSER ${l.ticker}`,
          val: fmtINR(l.currentPrice),
          statusText: fmtSignedPct(l.pctChange),
          statusCls: 'text-error',
          onclick: `openStockDetail('${l.ticker}')`
        });
      }
    }

    // 8. Team Portfolio Snapshot (Private to current team)
    if (cfg.portfolio !== false) {
      const s = getPortfolioSummary();
      items.push({
        badge: 'TEAM',
        badgeVariant: 'sim',
        label: state.teamId || 'TEAM-01',
        val: fmtINR(s.totalPortfolioValue, 0),
        statusText: fmtSignedPct(s.returnPct),
        statusCls: s.returnPct >= 0 ? 'text-tertiary' : 'text-error',
        onclick: `navigateTo('portfolio')`
      });
    }

    // 9. Event Clock
    if (cfg.clock !== false && state.simClock) {
      items.push({
        label: `${state.roundLabel || 'ROUND 01'}`,
        val: `M${(state.simClock.currentSimMonth || 0).toFixed(2)}`,
        statusText: state.marketStatus,
        statusCls: state.marketStatus === 'OPEN' ? 'text-tertiary' : 'text-error',
        onclick: ''
      });
    }

    const renderGroup = () => items.map((it) => {
      const clickAttr = it.onclick ? `onclick="${it.onclick}" class="mx-3 cursor-pointer hover:text-primary transition-colors inline-flex items-center gap-1.5"` : 'class="mx-3 inline-flex items-center gap-1.5"';
      const badgeHtml = it.badge
        ? (global.BadgeUI ? global.BadgeUI.render({ label: it.badge, variant: it.badgeVariant || 'info', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--info">${esc(it.badge)}</span>`)
        : '';
      const statusNum = it.statusText && /\d/.test(String(it.statusText));
      return `<span ${clickAttr}>${badgeHtml}${it.logoHtml || ''}<span class="text-on-surface-variant">${esc(it.label)}</span> <span class="font-num text-white font-bold">${esc(it.val)}</span> ${it.statusText ? `<span class="${statusNum ? 'font-num ' : ''}${it.statusCls}">${esc(it.statusText)}</span>` : ''}</span><span class="text-outline">|</span>`;
    }).join('');

    marquee.innerHTML = renderGroup() + renderGroup();
  }

  // =========================================================================
  // MARKETS LANDING, 8 CATEGORIES & EQUITY MARKET
  // =========================================================================
  function renderMarketsView() {
    const container = document.getElementById('markets-dynamic-root');
    if (!container) return;

    const activeCat = state.ui.activeMarketCategory || null;
    const statusMeta = getStatusMeta(state.marketStatus);
    const secLeft = getSecondsUntilNextTick();

    const directoryRows = [
      {
        id: 'overview',
        name: 'Markets Overview',
        icon: 'analytics',
        badge: 'SUMMARY',
        status: 'OVERVIEW',
        description: 'Indices, movers & news'
      },
      {
        id: 'glance-launch',
        name: 'Market at a Glance Terminal',
        icon: 'grid_view',
        badge: 'MULTI-ASSET · LIVE',
        status: 'OVERVIEW',
        description: 'Pulse strip, risk sentiment, 175-asset heatmap & analytics'
      },
      ...MARKET_CATEGORIES
    ];

    const headerBarHtml = `
      <div class="terminal-panel p-3 flex flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3 flex-wrap">
            ${activeCat ? `
              <button onclick="setMarketCategory(null)" class="px-2.5 py-1 bg-[#15181e] hover:bg-[#1b2028] border border-outline hover:border-[#345963] rounded text-[#62a6b4] hover:text-[#86c2cf] font-bold text-[11px] flex items-center gap-1 cursor-pointer">
                <span class="material-symbols-outlined text-[15px]">arrow_back</span> ALL MARKETS
              </button>
            ` : ''}
            <h1 class="text-[15px] font-bold text-white tracking-wide uppercase">MARKETS DIRECTORY</h1>
            ${global.BadgeUI ? global.BadgeUI.renderMarketStatus(state.marketStatus, { size: 'xs' }) : `<span class="${statusMeta.badgeClass}">${statusMeta.label}</span>`}
            ${global.BadgeUI ? global.BadgeUI.renderSimulationTag(SIMULATION_CONFIG.simulationDisclaimer, 'xs') : `<span class="bs-badge bs-badge--xs bs-badge--sim">${esc(SIMULATION_CONFIG.simulationDisclaimer)}</span>`}
          </div>
          <div class="flex items-center gap-4 text-[11px] text-on-surface-variant">
            <span><strong class="text-white">${esc(state.roundLabel)}</strong> • DAY <span class="font-num">${esc(state.dayCounter)}</span></span>
            <span>NEXT UPDATE: <strong class="font-num text-[#62a6b4] sim-tick-countdown">${fmtCountdown(secLeft)}</strong></span>
          </div>
        </div>
      </div>
    `;

    // First screen when opening Markets: ONLY the category rows list
    if (!activeCat) {
      const rowsListHtml = `
        <div class="terminal-panel flex flex-col overflow-hidden">
          <div class="panel-header">
            <span>MARKETS</span>
            <span class="text-[10px] text-on-surface-variant"><span class="font-num">${directoryRows.length}</span> CATEGORIES</span>
          </div>
          <div id="markets-category-rows" class="divide-y divide-outline">
            ${directoryRows.map((row) => {
              const isLive = row.status === 'ACTIVE';
              const isIndex = row.status === 'BENCHMARK';
              const isOverview = row.status === 'OVERVIEW';
              const catBadgeHtml = global.BadgeUI
                ? global.BadgeUI.renderCategoryBadge(row.badge, row.status, 'xs')
                : `<span class="bs-badge bs-badge--xs ${isLive ? 'bs-badge--success' : isIndex || isOverview ? 'bs-badge--info' : 'bs-badge--neutral'}">${esc(row.badge)}</span>`;
              const iconCls = isLive || isIndex || isOverview ? 'text-[#4d8f9d] group-hover:text-[#6db1bf] transition-colors' : 'text-on-surface-variant';
              return `
                <div onclick="setMarketCategory('${row.id}')" class="market-category-row flex items-center justify-between gap-4 px-4 py-3 cursor-pointer transition-colors group">
                  <div class="flex items-center gap-3.5 min-w-0">
                    <div class="w-9 h-9 rounded bg-[#090c10] border border-[#1f252e] group-hover:border-[#345963] group-hover:bg-[#0e151a] flex items-center justify-center shrink-0 transition-colors">
                      <span class="material-symbols-outlined text-[20px] ${iconCls}">${row.icon}</span>
                    </div>
                    <div class="flex items-center gap-2.5 flex-wrap min-w-0">
                      <span class="text-[14px] font-bold text-[#e6edf3] group-hover:text-[#c8e0e5] transition-colors">${esc(row.name)}</span>
                      ${catBadgeHtml}
                    </div>
                  </div>
                  <div class="flex items-center gap-2 text-[11px] font-semibold text-[#5593a1] group-hover:text-[#74b6c3] shrink-0 transition-colors">
                    <span class="hidden sm:inline">OPEN</span>
                    <span class="material-symbols-outlined text-[18px] group-hover:translate-x-0.5 transition-transform">chevron_right</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;

      container.innerHTML = headerBarHtml + rowsListHtml;
      return;
    }

    if (activeCat === 'glance-launch' && global.openMarketGlance) {
      global.openMarketGlance('overview');
      return;
    }

    let bodyHtml = '';
    if (activeCat === 'overview') {
      bodyHtml = renderMarketsOverviewSection();
    } else if (activeCat === 'equity') {
      bodyHtml = renderEquityMarketSection();
    } else if (activeCat === 'commodities' && global.CommoditiesUI) {
      bodyHtml = global.CommoditiesUI.renderCommoditiesMarketSection();
    } else if (activeCat === 'real-estate' && global.RealEstateUI) {
      bodyHtml = global.RealEstateUI.renderRealEstateMarketSection();
    } else if (activeCat === 'bonds' && global.FixedIncomeUI) {
      bodyHtml = global.FixedIncomeUI.renderFixedIncomeMarketSection();
    } else if (activeCat === 'forex' && global.ForexUI) {
      bodyHtml = global.ForexUI.renderForexMarketSection();
    } else if (activeCat === 'money-market' && global.MoneyMarketUI) {
      bodyHtml = global.MoneyMarketUI.renderMoneyMarketSection();
    } else if (activeCat === 'mutual-funds' && global.MutualFundsUI) {
      bodyHtml = global.MutualFundsUI.renderMutualFundsSection();
    } else if (activeCat === 'etfs' && global.EtfUI) {
      bodyHtml = global.EtfUI.renderEtfsMarketSection();
    } else if (activeCat === 'crypto' && global.CryptoUI) {
      bodyHtml = global.CryptoUI.renderCryptoMarketSection();
    } else if (activeCat === 'indices') {
      bodyHtml = renderIndicesCategorySection();
    } else {
      bodyHtml = renderComingSoonCategorySection(activeCat);
    }

    container.innerHTML = headerBarHtml + bodyHtml;

    // Bind charts / interactive map after DOM injection
    if (activeCat === 'overview') {
      setTimeout(() => {
        const canvas = document.getElementById('markets-overview-index-canvas');
        if (canvas) {
          indexOverviewChart = new global.IndexLineChart('markets-overview-index-canvas', state.ui.indexChartTarget);
        }
      }, 20);
    } else if (activeCat === 'commodities' && global.CommoditiesUI) {
      setTimeout(() => {
        global.CommoditiesUI.bindCommoditySparklines();
      }, 20);
    } else if (activeCat === 'real-estate' && global.RealEstateUI) {
      global.RealEstateUI.mountMainMapIfPresent();
    } else if (activeCat === 'indices') {
      setTimeout(() => {
        const canvas = document.getElementById('indices-detail-canvas');
        if (canvas) {
          indexDetailChart = new global.IndexLineChart('indices-detail-canvas', state.ui.indexChartTarget);
        }
      }, 20);
    }
  }

  function renderMarketsOverviewSection() {
    const breadth = computeMarketBreadth();
    const nifty = state.indices.NIFTY50;
    const sensex = state.indices.SENSEX;
    const sentimentVariant = breadth.sentiment === 'BULLISH'
      ? 'success'
      : breadth.sentiment === 'BEARISH'
        ? 'error'
        : 'info';
    const sentimentBadgeHtml = global.BadgeUI
      ? global.BadgeUI.render({ label: breadth.sentiment, variant: sentimentVariant, size: 'xs', icon: breadth.sentiment === 'BULLISH' ? 'trending_up' : breadth.sentiment === 'BEARISH' ? 'trending_down' : 'remove' })
      : `<span class="bs-badge bs-badge--xs bs-badge--${sentimentVariant}">${esc(breadth.sentiment)}</span>`;

    const renderStockMiniRow = (s, rightText, rightClass) => `
      <div onclick="openStockDetail('${s.ticker}')" class="flex items-center justify-between py-2 px-3 hover:bg-[#15181e] rounded cursor-pointer transition-colors border-b border-outline/60 last:border-b-0">
        <div class="flex items-center gap-2.5 min-w-0">
          ${assetLogo({ symbol: s.ticker, name: s.name, assetType: 'STOCK', size: 24 })}
          <div class="min-w-0">
            <div class="font-bold text-white text-[12px] truncate">${esc(s.ticker)} <span class="text-[10px] font-normal text-on-surface-variant ml-1">${esc(s.sector)}</span></div>
            <div class="text-[11px] text-on-surface-variant truncate">${esc(s.name)}</div>
          </div>
        </div>
        <div class="text-right font-num">
          <div class="text-[12px] font-bold text-white">${fmtINR(s.currentPrice)}</div>
          <div class="text-[11px] font-bold ${rightClass}">${rightText}</div>
        </div>
      </div>
    `;

    return `
      <!-- Top Summary Metrics -->
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
        ${renderCard({
          variant: 'asset',
          tone: resolveTone(nifty.pctChange),
          onclick: "setMarketCategory('indices')",
          logoHtml: assetLogo({ symbol: 'NIFTY50', name: 'Simulation NIFTY 50', assetType: 'INDEX', size: 28 }),
          labelHtml: 'SIMULATION NIFTY <span class="font-num">50</span>',
          badgeHtml: `<span class="bs-pill ${resolveTone(nifty.pctChange) === 'positive' ? 'is-positive' : resolveTone(nifty.pctChange) === 'negative' ? 'is-negative' : 'is-neutral'}">${nifty.direction === 'UP' ? '▲' : nifty.direction === 'DOWN' ? '▼' : '●'} INDEX</span>`,
          value: nifty.currentValue.toLocaleString('en-IN', { minimumFractionDigits: 2 }),
          valueSizeClass: 'text-[22px] font-bold',
          subHtml: `<span class="font-num font-semibold ${nifty.pctChange >= 0 ? 'text-[#6ec498]' : 'text-[#df838d]'}">${nifty.absChange >= 0 ? '+' : ''}${nifty.absChange.toFixed(2)} (${fmtSignedPct(nifty.pctChange)})</span>`
        })}
        ${renderCard({
          variant: 'asset',
          tone: resolveTone(sensex.pctChange),
          onclick: "setMarketCategory('indices')",
          logoHtml: assetLogo({ symbol: 'SENSEX', name: 'Simulation SENSEX', assetType: 'INDEX', size: 28 }),
          label: 'SIMULATION SENSEX',
          badgeHtml: `<span class="bs-pill ${resolveTone(sensex.pctChange) === 'positive' ? 'is-positive' : resolveTone(sensex.pctChange) === 'negative' ? 'is-negative' : 'is-neutral'}">${sensex.direction === 'UP' ? '▲' : sensex.direction === 'DOWN' ? '▼' : '●'} INDEX</span>`,
          value: sensex.currentValue.toLocaleString('en-IN', { minimumFractionDigits: 2 }),
          valueSizeClass: 'text-[22px] font-bold',
          subHtml: `<span class="font-num font-semibold ${sensex.pctChange >= 0 ? 'text-[#6ec498]' : 'text-[#df838d]'}">${sensex.absChange >= 0 ? '+' : ''}${sensex.absChange.toFixed(2)} (${fmtSignedPct(sensex.pctChange)})</span>`
        })}
        ${renderCard({
          variant: 'perf',
          tone: resolveTone(breadth.avgPct),
          icon: breadth.avgPct >= 0 ? 'trending_up' : 'trending_down',
          label: 'OVERALL MARKET MOVEMENT',
          badgeHtml: sentimentBadgeHtml,
          value: fmtSignedPct(breadth.avgPct),
          valueSizeClass: 'text-[22px] font-bold',
          subHtml: `<span class="inline-flex items-center gap-2.5 text-[11px]"><span class="text-[#6ec498] font-num">▲ ${breadth.advancing} Adv</span><span class="text-[#df838d] font-num">▼ ${breadth.declining} Dec</span><span class="font-num text-[#8b949e]">● ${breadth.unchanged} Unch</span></span>`
        })}
        ${renderCard({
          variant: 'summary',
          tone: 'cyan',
          icon: 'schedule',
          label: 'SIMULATION SESSION',
          badgeHtml: `<span class="bs-pill is-cyan font-num">${esc(state.roundLabel)}</span>`,
          numeric: false,
          valueHtml: `DAY <span class="font-num">${esc(state.dayCounter)}</span> • TICK <span class="font-num">#${state.tickCount}</span>`,
          valueSizeClass: 'text-[19px] font-bold',
          subHtml: `<span class="flex items-center justify-between w-full"><span>Next <span class="font-num">2</span>-Min Update</span><span class="font-num text-[#67b4c3] font-semibold sim-tick-countdown">${fmtCountdown(getSecondsUntilNextTick())}</span></span>`
        })}
      </div>

      <!-- Top Terminal Launcher + Eight Asset Categories -->
      <div class="terminal-panel px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-l-2 border-l-[#3d7c89]">
        <div class="text-[12px]">
          <strong class="text-white">Looking for the full Multi-Asset Terminal?</strong>
          <span class="text-on-surface-variant ml-1.5">View the Pulse Strip, Risk Appetite Gauge, 175-Instrument Heatmap &amp; Spread of Moves in Market at a Glance.</span>
        </div>
        <button onclick="openMarketGlance('overview')" class="px-3 py-1 bg-[#19232c] hover:bg-[#202d38] border border-[#355666] text-[#d3e2e8] font-semibold rounded text-[11px] cursor-pointer">
          OPEN MARKET AT A GLANCE →
        </button>
      </div>

      <!-- Eight Asset Categories Navigation Grid -->
      <div class="terminal-panel p-4">
        <div class="flex items-center justify-between mb-3">
          <div>
            <span class="text-[12px] font-bold text-white uppercase tracking-wider">EIGHT MARKET CATEGORIES</span>
            <span class="text-[11px] text-on-surface-variant ml-2">Select Equity / Stock Market to trade <span class="font-num">20</span> simulated stocks across <span class="font-num">9</span> sectors</span>
          </div>
          <button onclick="setMarketCategory('equity')" class="px-3 py-1.5 bg-[#3b8a9a] hover:bg-[#4b9cad] text-[#05080a] font-bold rounded text-[11px] transition-colors cursor-pointer">
            OPEN EQUITY MARKET (<span class="font-num">20</span> STOCKS) →
          </button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          ${MARKET_CATEGORIES.map((cat) => {
            const isActive = cat.status === 'ACTIVE';
            const isIndex = cat.status === 'BENCHMARK';
            const toneCls = isActive ? 'is-cyan' : isIndex ? 'is-neutral' : 'is-neutral';
            const catBadgeHtml = global.BadgeUI
              ? global.BadgeUI.renderCategoryBadge(cat.badge, cat.status, 'xs')
              : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(cat.badge)}</span>`;
            return `
              <div onclick="setMarketCategory('${cat.id}')" class="bs-card bs-card--info ${toneCls} bs-card-interactive flex flex-col justify-between gap-2.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="bs-badge-circle ${isActive || isIndex ? 'is-cyan' : 'is-neutral'}" style="width:28px;height:28px;">
                    <span class="material-symbols-outlined text-[16px]">${cat.icon}</span>
                  </span>
                  ${catBadgeHtml}
                </div>
                <div>
                  <div class="text-[13px] font-bold text-[#e6edf3]">${esc(cat.name)}</div>
                  <div class="text-[11px] text-on-surface-variant line-clamp-2 mt-0.5">${esc(cat.description)}</div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <!-- Indices Chart + Top Movers + News -->
      <div class="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <!-- Left 7 Cols: Movers & Index Chart -->
        <div class="xl:col-span-7 flex flex-col gap-3">
          <div class="terminal-panel flex flex-col">
            <div class="panel-header">
              <span>SIMULATION BENCHMARK CHART</span>
              <div class="flex gap-1 text-[11px]">
                <button onclick="setIndexChartTarget('NIFTY50')" class="px-2 py-0.5 rounded cursor-pointer ${state.ui.indexChartTarget === 'NIFTY50' ? 'bg-[#3b8a9a] text-[#05080a] font-bold' : 'bg-[#15181e] text-on-surface-variant hover:text-white'}">SIM NIFTY 50</button>
                <button onclick="setIndexChartTarget('SENSEX')" class="px-2 py-0.5 rounded cursor-pointer ${state.ui.indexChartTarget === 'SENSEX' ? 'bg-[#3b8a9a] text-[#05080a] font-bold' : 'bg-[#15181e] text-on-surface-variant hover:text-white'}">SIM SENSEX</button>
              </div>
            </div>
            <div class="h-[200px] bg-[#060708] p-2">
              <canvas id="markets-overview-index-canvas" class="w-full h-full block"></canvas>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div class="terminal-panel flex flex-col">
              <div class="panel-header">
                <span class="text-tertiary">TOP GAINERS</span>
                <span class="text-[10px] text-on-surface-variant">CLICK TO TRADE</span>
              </div>
              <div class="p-1.5">
                ${breadth.topGainers.map((s) => renderStockMiniRow(s, fmtSignedPct(s.pctChange), s.pctChange >= 0 ? 'text-tertiary' : 'text-error')).join('')}
              </div>
            </div>

            <div class="terminal-panel flex flex-col">
              <div class="panel-header">
                <span class="text-error">TOP LOSERS</span>
                <span class="text-[10px] text-on-surface-variant">CLICK TO TRADE</span>
              </div>
              <div class="p-1.5">
                ${breadth.topLosers.map((s) => renderStockMiniRow(s, fmtSignedPct(s.pctChange), s.pctChange >= 0 ? 'text-tertiary' : 'text-error')).join('')}
              </div>
            </div>
          </div>
        </div>

        <!-- Right 5 Cols: Most Active + Market News -->
        <div class="xl:col-span-5 flex flex-col gap-3">
          <div class="terminal-panel flex flex-col">
            <div class="panel-header">
              <span>MOST ACTIVELY TRADED</span>
              <span class="text-[10px] text-primary">BY VOLUME</span>
            </div>
            <div class="p-1.5">
              ${breadth.mostActive.map((s) => renderStockMiniRow(s, `Vol: ${fmtVol(s.volume)}`, 'text-primary')).join('')}
            </div>
          </div>

          <div class="terminal-panel flex flex-col flex-1">
            <div class="panel-header">
              <span>MARKET NEWS FEED</span>
              <button onclick="navigateTo('news')" class="text-[10px] text-primary hover:underline cursor-pointer">VIEW ALL →</button>
            </div>
            <div class="p-3 space-y-3 overflow-y-auto max-h-[280px]">
              ${state.news.slice(0, 4).map((n) => renderNewsCardCompact(n)).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderNewsCardCompact(n) {
    return `
      <div class="pb-2.5 border-b border-outline last:border-b-0 last:pb-0">
        <div class="flex items-center flex-wrap gap-2 text-[10px] mb-1">
          <span class="font-num text-primary font-bold">${fmtTime(n.timestamp)}</span>
          ${global.BadgeUI ? global.BadgeUI.renderSeverityBadge(n.severity, 'xs') : `<span class="bs-badge bs-badge--xs bs-badge--info">${esc(n.severity)}</span>`}
          <span class="text-on-surface-variant">${esc(n.category)}</span>
          ${n.displayImpact ? `<span class="ml-auto font-num text-secondary font-bold">${esc(n.displayImpact)}</span>` : ''}
        </div>
        <div class="text-[12px] font-bold text-white leading-snug">${esc(n.headline)}</div>
        <div class="text-[11px] text-on-surface-variant mt-0.5 leading-snug">${esc(n.description)}</div>
        ${n.affectedStocks && n.affectedStocks.length ? `
          <div class="flex flex-wrap gap-1 mt-1.5">
            ${n.affectedStocks.map((t) => `<button onclick="openAssetDetail('${t}')" class="text-[10px] px-1.5 py-0.5 bg-[#15181e] hover:border-primary border border-outline rounded text-primary cursor-pointer">${esc(t)}</button>`).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }

  // =========================================================================
  // EQUITY / STOCK MARKET LANDING PAGE (20 STOCKS, 9 SECTORS)
  // =========================================================================
  function getFilteredAndSortedStocks() {
    let list = getAllStocks();
    const sector = state.ui.equitySector || 'All';
    const search = (state.ui.equitySearch || '').trim().toLowerCase();
    const moverFilter = state.ui.equityMoverFilter || 'all';
    const sortBy = state.ui.equitySortBy || 'default';
    const sortDir = state.ui.equitySortDir || 'desc';

    if (sector !== 'All') {
      list = list.filter((s) => s.sector === sector);
    }

    if (search) {
      list = list.filter((s) =>
        s.ticker.toLowerCase().includes(search) ||
        s.name.toLowerCase().includes(search) ||
        s.sector.toLowerCase().includes(search)
      );
    }

    if (moverFilter === 'gainers') {
      list = list.filter((s) => s.pctChange > 0);
    } else if (moverFilter === 'losers') {
      list = list.filter((s) => s.pctChange < 0);
    }

    if (sortBy !== 'default') {
      const dir = sortDir === 'asc' ? 1 : -1;
      list = [...list].sort((a, b) => {
        if (sortBy === 'price') return (a.currentPrice - b.currentPrice) * dir;
        if (sortBy === 'change') return (a.pctChange - b.pctChange) * dir;
        if (sortBy === 'volume') return (a.volume - b.volume) * dir;
        return 0;
      });
    }

    return list;
  }

  function renderEquityMarketSection() {
    const breadth = computeMarketBreadth();
    const nifty = state.indices.NIFTY50;
    const sensex = state.indices.SENSEX;
    const filteredStocks = getFilteredAndSortedStocks();
    const activeSector = state.ui.equitySector || 'All';
    const moverFilter = state.ui.equityMoverFilter || 'all';
    const sortBy = state.ui.equitySortBy || 'default';
    const sortDir = state.ui.equitySortDir || 'desc';

    return `
      <!-- Equity Market Overview Bar -->
      <div class="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-2.5">
        ${renderCard({
          variant: 'asset',
          tone: resolveTone(nifty.pctChange),
          onclick: "setMarketCategory('indices')",
          logoHtml: assetLogo({ symbol: 'NIFTY50', name: 'Simulation NIFTY 50', assetType: 'INDEX', size: 22 }),
          labelHtml: 'SIMULATION NIFTY <span class="font-num">50</span>',
          value: nifty.currentValue.toLocaleString('en-IN', { minimumFractionDigits: 2 }),
          valueSizeClass: 'text-[17px] font-bold',
          subHtml: `<span class="font-num font-semibold ${nifty.pctChange >= 0 ? 'text-[#6ec498]' : 'text-[#df838d]'}">${fmtSignedPct(nifty.pctChange)}</span>`
        })}
        ${renderCard({
          variant: 'asset',
          tone: resolveTone(sensex.pctChange),
          onclick: "setMarketCategory('indices')",
          logoHtml: assetLogo({ symbol: 'SENSEX', name: 'Simulation SENSEX', assetType: 'INDEX', size: 22 }),
          label: 'SIMULATION SENSEX',
          value: sensex.currentValue.toLocaleString('en-IN', { minimumFractionDigits: 2 }),
          valueSizeClass: 'text-[17px] font-bold',
          subHtml: `<span class="font-num font-semibold ${sensex.pctChange >= 0 ? 'text-[#6ec498]' : 'text-[#df838d]'}">${fmtSignedPct(sensex.pctChange)}</span>`
        })}
        ${renderCard({
          variant: 'summary',
          tone: resolveTone(breadth.avgPct),
          icon: 'donut_small',
          iconSize: 22,
          label: 'MARKET BREADTH',
          numeric: false,
          valueHtml: `<span class="inline-flex items-center gap-2 text-[14px]"><span class="text-[#6ec498] font-num">${breadth.advancing}↑</span><span class="text-[#df838d] font-num">${breadth.declining}↓</span><span class="text-[#8b949e] font-num">${breadth.unchanged}•</span></span>`,
          valueSizeClass: 'font-bold',
          subHtml: `<span class="font-semibold ${breadth.avgPct >= 0 ? 'text-[#6ec498]' : 'text-[#df838d]'}">Avg <span class="font-num">${fmtSignedPct(breadth.avgPct)}</span></span>`
        })}
        ${renderCard({
          variant: 'perf',
          tone: 'positive',
          onclick: `openStockDetail('${breadth.topGainer.ticker}')`,
          logoHtml: assetLogo({ symbol: breadth.topGainer.ticker, name: breadth.topGainer.name, assetType: 'STOCK', size: 26 }),
          label: `TOP GAINER • ${breadth.topGainer.ticker}`,
          value: fmtSignedPct(breadth.topGainer.pctChange),
          valueSizeClass: 'text-[18px] font-bold',
          subHtml: `<span class="font-num text-[#c7d1dc]">${fmtINR(breadth.topGainer.currentPrice)}</span>`
        })}
        ${renderCard({
          variant: 'perf',
          tone: 'negative',
          onclick: `openStockDetail('${breadth.topLoser.ticker}')`,
          logoHtml: assetLogo({ symbol: breadth.topLoser.ticker, name: breadth.topLoser.name, assetType: 'STOCK', size: 26 }),
          label: `TOP LOSER • ${breadth.topLoser.ticker}`,
          value: fmtSignedPct(breadth.topLoser.pctChange),
          valueSizeClass: 'text-[18px] font-bold',
          subHtml: `<span class="font-num text-[#c7d1dc]">${fmtINR(breadth.topLoser.currentPrice)}</span>`
        })}
        ${renderCard({
          variant: 'asset',
          tone: 'cyan',
          onclick: `openStockDetail('${breadth.mostActiveStock.ticker}')`,
          logoHtml: assetLogo({ symbol: breadth.mostActiveStock.ticker, name: breadth.mostActiveStock.name, assetType: 'STOCK', size: 26 }),
          label: 'MOST ACTIVE',
          numeric: false,
          value: breadth.mostActiveStock.ticker,
          valueSizeClass: 'text-[16px] font-bold',
          subHtml: `<span class="text-[#67b4c3] font-semibold">Vol <span class="font-num">${fmtVol(breadth.mostActiveStock.volume)}</span></span>`
        })}
      </div>

      <!-- Filters, Search, Sort & 20-Stock Listing Table -->
      <div class="terminal-panel flex flex-col flex-1">
        <div class="p-3 border-b border-outline flex flex-col gap-2.5 bg-surface-elevated">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span class="text-white font-bold text-[13px]">EQUITY / STOCK MARKET — <span class="font-num">20</span> LISTED SECURITIES</span>
              <span class="text-[11px] text-[#62a6b4] font-bold">(<span class="font-num">${filteredStocks.length}/20</span> SHOWN)</span>
              <button onclick="openStockComparison()" class="ml-2 px-2.5 py-1 rounded bg-[#191F26] hover:bg-[#242C35] border border-[#303741] text-[#E5E7EB] text-[11px] font-medium cursor-pointer inline-flex items-center gap-1">
                <span class="material-symbols-outlined text-[14px] text-[#7298BB]">compare_arrows</span> Compare Stocks
              </button>
            </div>

            <!-- Search & Sort Controls -->
            <div class="flex flex-wrap items-center gap-2 text-[11px]">
              <div class="relative">
                <span class="material-symbols-outlined text-[15px] text-on-surface-variant absolute left-2.5 top-2">search</span>
                <input id="equity-search-input" type="text" value="${esc(state.ui.equitySearch)}" oninput="setEquitySearch(this.value)" placeholder="Search company or ticker..." class="bg-[#060708] border border-outline focus:border-[#4c8f9c] rounded pl-8 pr-3 py-1.5 text-[11px] text-white w-56 outline-none"/>
              </div>

              <div class="flex items-center gap-1 bg-[#060708] border border-outline rounded p-0.5">
                <button onclick="setEquityMoverFilter('all')" class="px-2 py-1 rounded cursor-pointer ${moverFilter === 'all' ? 'bg-[#1c333b] border border-[#3e7b88] text-[#d5eef3] font-semibold' : 'text-on-surface-variant hover:text-white'}">ALL</button>
                <button onclick="setEquityMoverFilter('gainers')" class="px-2 py-1 rounded cursor-pointer ${moverFilter === 'gainers' ? 'bg-[#142d22] border border-[#3a7a5c] text-[#7ed4a7] font-semibold' : 'text-on-surface-variant hover:text-white'}">GAINERS</button>
                <button onclick="setEquityMoverFilter('losers')" class="px-2 py-1 rounded cursor-pointer ${moverFilter === 'losers' ? 'bg-[#2f171b] border border-[#84454d] text-[#eb9aa2] font-semibold' : 'text-on-surface-variant hover:text-white'}">LOSERS</button>
              </div>

              <div class="flex items-center gap-1">
                <span class="text-on-surface-variant">SORT:</span>
                <button onclick="setEquitySort('default')" class="px-2 py-1 rounded border cursor-pointer ${sortBy === 'default' ? 'bg-[#12262c] border-[#3c7380] text-[#7cc0cc] font-bold' : 'bg-[#060708] border-outline text-on-surface-variant hover:text-white'}">DEFAULT</button>
                <button onclick="setEquitySort('price')" class="px-2 py-1 rounded border cursor-pointer ${sortBy === 'price' ? 'bg-[#12262c] border-[#3c7380] text-[#7cc0cc] font-bold' : 'bg-[#060708] border-outline text-on-surface-variant hover:text-white'}">PRICE ${sortBy === 'price' ? (sortDir === 'desc' ? '↓' : '↑') : ''}</button>
                <button onclick="setEquitySort('change')" class="px-2 py-1 rounded border cursor-pointer ${sortBy === 'change' ? 'bg-[#12262c] border-[#3c7380] text-[#7cc0cc] font-bold' : 'bg-[#060708] border-outline text-on-surface-variant hover:text-white'}">% CHG ${sortBy === 'change' ? (sortDir === 'desc' ? '↓' : '↑') : ''}</button>
                <button onclick="setEquitySort('volume')" class="px-2 py-1 rounded border cursor-pointer ${sortBy === 'volume' ? 'bg-[#12262c] border-[#3c7380] text-[#7cc0cc] font-bold' : 'bg-[#060708] border-outline text-on-surface-variant hover:text-white'}">VOLUME ${sortBy === 'volume' ? (sortDir === 'desc' ? '↓' : '↑') : ''}</button>
              </div>

              ${global.CardUI && global.CardUI.renderViewModeToggle ? global.CardUI.renderViewModeToggle(state.ui.equityViewMode || 'cards', 'setEquityViewMode') : ''}
            </div>
          </div>

          <!-- 9 Sector Filter Pills -->
          <div class="flex flex-wrap gap-1.5 text-[11px]">
            <button onclick="setEquitySector('All')" class="px-2.5 py-1 rounded border cursor-pointer ${activeSector === 'All' ? 'bg-[#192f37] border-[#4b8a98] text-[#dff2f6] font-semibold' : 'bg-[#060708] border-outline text-on-surface-variant hover:text-white'}">All Stocks</button>
            ${SECTORS.map((sec) => `
              <button onclick="setEquitySector('${sec}')" class="px-2.5 py-1 rounded border cursor-pointer ${activeSector === sec ? 'bg-[#192f37] border-[#4b8a98] text-[#dff2f6] font-semibold' : 'bg-[#060708] border-outline text-on-surface-variant hover:text-white'}">${esc(sec)}</button>
            `).join('')}
          </div>
        </div>

        ${(state.ui.equityViewMode || 'cards') === 'cards' ? `
          <div class="p-3">
            ${filteredStocks.length === 0 ? `
              <div class="py-10 text-center text-on-surface-variant text-[12px]">No stocks match the selected filters.</div>
            ` : `
              <div class="bs-entity-grid bs-entity-grid--4">
                ${filteredStocks.map((s) => {
                  const chgToneCls = s.absChange > 0 ? 'text-[#6ec498]' : s.absChange < 0 ? 'text-[#df838d]' : 'text-[#8b949e]';
                  const isUp = s.absChange >= 0;
                  const held = getHoldingForTicker(s.ticker);
                  return global.CardUI && global.CardUI.renderEntityCard ? global.CardUI.renderEntityCard({
                    assetType: 'EQUITY',
                    logoAssetType: 'STOCK',
                    symbol: s.ticker,
                    name: s.name,
                    sector: s.sector,
                    history: s.history,
                    onclick: `openStockDetail('${s.ticker}')`,
                    topRightHtml: held ? `<span class="bs-badge bs-badge--xs bs-badge--success font-num">${held.quantity} Held</span>` : '',
                    price: fmtINR(s.currentPrice),
                    changeHtml: `${isUp ? '▲' : '▼'} ${fmtSignedINR(s.absChange)} (${fmtSignedPct(s.pctChange)})`,
                    metrics: [
                      { label: 'Mkt Cap', value: fmtMarketCap(s.marketCap) },
                      { label: 'Day Range', value: `${fmtINR(s.dayLow)} – ${fmtINR(s.dayHigh)}` },
                      { label: 'Volume', value: fmtVol(s.volume) },
                      { label: 'Index Wt', value: `${(s.niftyWeight * 100).toFixed(1)}% Nifty` }
                    ],
                    ctaLabel: 'Open Terminal',
                    footerRightHtml: `<button type="button" onclick="event.stopPropagation(); toggleWatchlist('${s.ticker}')" class="px-2.5 py-1 rounded bg-[#0b0f14]/85 backdrop-blur-sm border border-white/15 hover:border-[#6bc4d2]/50 text-[#dbe3ec] text-[10.5px] font-medium cursor-pointer">${(state.watchlist || []).includes(s.ticker) ? '★ Watching' : '☆ Watch'}</button>`
                  }) : '';
                }).join('')}
              </div>
            `}
          </div>
        ` : `
        <div class="overflow-x-auto flex-1">
          <table class="w-full text-left text-[12px] whitespace-nowrap">
            <thead class="bg-[#15181e] text-[10px] text-on-surface-variant border-b border-outline uppercase">
              <tr>
                <th class="py-2.5 px-3">Company Name</th>
                <th class="py-2.5 px-3">Ticker</th>
                <th class="py-2.5 px-3">Sector</th>
                <th class="py-2.5 px-3 text-right">Current Price</th>
                <th class="py-2.5 px-3 text-right">Abs Change</th>
                <th class="py-2.5 px-3 text-right">% Change</th>
                <th class="py-2.5 px-3 text-right">Volume</th>
                <th class="py-2.5 px-3 text-right">Day High</th>
                <th class="py-2.5 px-3 text-right">Day Low</th>
                <th class="py-2.5 px-3 text-right">Market Cap</th>
                <th class="py-2.5 px-3 text-center">Action</th>
              </tr>
            </thead>
            <tbody id="equity-stocks-table-body" class="divide-y divide-outline">
              ${filteredStocks.length === 0 ? `
                <tr><td colspan="11" class="py-8 text-center text-on-surface-variant">No stocks match the selected filters.</td></tr>
              ` : filteredStocks.map((s) => {
                const chgColor = s.absChange > 0 ? 'text-tertiary' : s.absChange < 0 ? 'text-error' : 'text-on-surface-variant';
                return `
                  <tr onclick="openStockDetail('${s.ticker}')" class="hover:bg-[#15181e] transition-colors cursor-pointer group">
                    <td class="py-2.5 px-3 font-semibold text-white group-hover:text-[#cfe1e6]">
                      <div class="flex items-center gap-2.5">
                        ${assetLogo({ symbol: s.ticker, name: s.name, assetType: 'STOCK', size: 22 })}
                        <span>${esc(s.name)}</span>
                      </div>
                    </td>
                    <td class="py-2.5 px-3 font-bold text-[#62a6b4]">${esc(s.ticker)}</td>
                    <td class="py-2.5 px-3">${global.BadgeUI ? global.BadgeUI.render({ label: s.sector, variant: 'neutral', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(s.sector)}</span>`}</td>
                    <td class="py-2.5 px-3 font-num text-right font-bold text-white">${fmtINR(s.currentPrice)}</td>
                    <td class="py-2.5 px-3 font-num text-right font-bold ${chgColor}">${fmtSignedINR(s.absChange)}</td>
                    <td class="py-2.5 px-3 font-num text-right font-bold ${chgColor}">${fmtSignedPct(s.pctChange)}</td>
                    <td class="py-2.5 px-3 font-num text-right text-on-surface-variant">${fmtVol(s.volume)}</td>
                    <td class="py-2.5 px-3 font-num text-right text-on-surface-variant">${fmtINR(s.dayHigh)}</td>
                    <td class="py-2.5 px-3 font-num text-right text-on-surface-variant">${fmtINR(s.dayLow)}</td>
                    <td class="py-2.5 px-3 font-num text-right text-on-surface-variant">${fmtMarketCap(s.marketCap)}</td>
                    <td class="py-2.5 px-3 text-center">
                      <button onclick="event.stopPropagation(); openStockDetail('${s.ticker}')" class="px-2.5 py-1 bg-[#14272d] hover:bg-[#1c353d] border border-[#2d5863] text-[#83c4d0] font-semibold rounded text-[10px] transition-colors cursor-pointer">VIEW / TRADE</button>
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
  // MARKET INDICES CATEGORY & COMING SOON CATEGORIES
  // =========================================================================
  function renderIndicesCategorySection() {
    const nifty = state.indices.NIFTY50;
    const sensex = state.indices.SENSEX;
    const stocks = getAllStocks();

    return `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        ${[
          { id: 'NIFTY50', idx: nifty, desc: '20-stock free-float weighted NSE simulation benchmark' },
          { id: 'SENSEX', idx: sensex, desc: '20-stock flagship BSE simulation market index' }
        ].map(({ id, idx, desc }) => {
          const isUp = idx.pctChange >= 0;
          const chgCls = idx.pctChange > 0 ? 'text-[#6ec498]' : idx.pctChange < 0 ? 'text-[#df838d]' : 'text-[#8b949e]';
          const statusVariant = idx.direction === 'UP' ? 'success' : idx.direction === 'DOWN' ? 'error' : 'neutral';
          const dirLabel = idx.direction === 'UP' ? 'Bullish' : idx.direction === 'DOWN' ? 'Bearish' : 'Flat';
          const simTag = global.BadgeUI ? global.BadgeUI.renderSimulationTag('Simulation Index • Not Live NSE/BSE', 'xs') : '<span class="bs-badge bs-badge--xs bs-badge--sim">Simulation Index</span>';
          const dirPill = global.BadgeUI ? global.BadgeUI.render({ label: dirLabel, variant: statusVariant, size: 'xs', icon: idx.direction === 'UP' ? 'trending_up' : idx.direction === 'DOWN' ? 'trending_down' : undefined }) : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${dirLabel}</span>`;
          return global.CardUI && global.CardUI.renderEntityCard ? global.CardUI.renderEntityCard({
            assetType: 'INDEX',
            symbol: id,
            name: idx.name,
            subtitle: desc,
            history: idx.history,
            selected: state.ui.indexChartTarget === id,
            onclick: `setIndexChartTarget('${id}')`,
            categoryBadgeHtml: simTag,
            topRightHtml: dirPill,
            price: idx.currentValue.toLocaleString('en-IN', { minimumFractionDigits: 2 }),
            changeHtml: `<span class="${chgCls}">${idx.absChange >= 0 ? '+' : ''}${idx.absChange.toFixed(2)} (${fmtSignedPct(idx.pctChange)})</span>`,
            metrics: [
              { label: 'Base Open', value: idx.baseValue.toLocaleString('en-IN', { minimumFractionDigits: 2 }) },
              { label: 'Basket Weight', value: '20 Stocks (100%)' }
            ],
            ctaLabel: state.ui.indexChartTarget === id ? 'Viewing On Chart' : 'Focus On Chart'
          }) : '';
        }).join('')}
      </div>

      <div class="terminal-panel flex flex-col">
        <div class="panel-header">
          <span>HISTORICAL SIMULATION INDEX CHART</span>
          <div class="flex gap-1 text-[11px]">
            <button onclick="setIndexChartTarget('NIFTY50')" class="px-2.5 py-1 rounded border cursor-pointer ${state.ui.indexChartTarget === 'NIFTY50' ? 'bg-[#192f37] border-[#4b8a98] text-[#dff2f6] font-semibold' : 'bg-[#15181e] border-outline text-on-surface-variant hover:text-white'}">SIMULATION NIFTY <span class="font-num">50</span></button>
            <button onclick="setIndexChartTarget('SENSEX')" class="px-2.5 py-1 rounded border cursor-pointer ${state.ui.indexChartTarget === 'SENSEX' ? 'bg-[#192f37] border-[#4b8a98] text-[#dff2f6] font-semibold' : 'bg-[#15181e] border-outline text-on-surface-variant hover:text-white'}">SIMULATION SENSEX</button>
          </div>
        </div>
        <div class="h-[240px] bg-[#060708] p-3">
          <canvas id="indices-detail-canvas" class="w-full h-full block"></canvas>
        </div>
      </div>

      <div class="terminal-panel flex flex-col">
        <div class="panel-header">
          <span>INDEX CONSTITUENT WEIGHTS (<span class="font-num">20</span> STOCKS • <span class="font-num">100.00%</span> TOTAL)</span>
          <span class="text-[10px] text-on-surface-variant">Index futures/options trading coming soon</span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-[12px] whitespace-nowrap">
            <thead class="bg-[#15181e] text-[10px] text-on-surface-variant border-b border-outline">
              <tr>
                <th class="py-2 px-3">TICKER</th>
                <th class="py-2 px-3">COMPANY</th>
                <th class="py-2 px-3">SECTOR</th>
                <th class="py-2 px-3 text-right">PRICE (₹)</th>
                <th class="py-2 px-3 text-right">% CHANGE</th>
                <th class="py-2 px-3 text-right">NIFTY WEIGHT</th>
                <th class="py-2 px-3 text-right">SENSEX WEIGHT</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${stocks.map((s) => `
                <tr onclick="openStockDetail('${s.ticker}')" class="hover:bg-[#15181e] cursor-pointer">
                  <td class="py-2 px-3 font-bold text-primary">
                    <div class="flex items-center gap-2">
                      ${assetLogo({ symbol: s.ticker, name: s.name, assetType: 'STOCK', size: 20 })}
                      <span>${esc(s.ticker)}</span>
                    </div>
                  </td>
                  <td class="py-2 px-3 text-white">${esc(s.name)}</td>
                  <td class="py-2 px-3 text-on-surface-variant">${esc(s.sector)}</td>
                  <td class="py-2 px-3 font-num text-right text-white font-bold">${fmtINR(s.currentPrice)}</td>
                  <td class="py-2 px-3 font-num text-right font-bold ${s.pctChange >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(s.pctChange)}</td>
                  <td class="py-2 px-3 font-num text-right text-on-surface-variant">${(s.niftyWeight * 100).toFixed(1)}%</td>
                  <td class="py-2 px-3 font-num text-right text-on-surface-variant">${(s.sensexWeight * 100).toFixed(1)}%</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderComingSoonCategorySection(categoryId) {
    const cat = MARKET_CATEGORIES.find((c) => c.id === categoryId);
    if (!cat) return '';
    return `
      <div class="terminal-panel p-6 flex flex-col gap-5">
        <div class="flex flex-wrap items-start justify-between gap-4 border-b border-outline pb-4">
          <div class="flex items-start gap-3">
            <div class="w-11 h-11 rounded bg-[#15181e] border border-outline flex items-center justify-center text-secondary">
              <span class="material-symbols-outlined text-[24px]">${cat.icon}</span>
            </div>
            <div>
              <div class="flex items-center gap-2.5">
                <h2 class="text-[18px] font-bold text-white">${esc(cat.name)}</h2>
                ${global.BadgeUI ? global.BadgeUI.render({ label: 'Coming Soon', variant: 'warning', size: 'xs', icon: 'schedule' }) : '<span class="bs-badge bs-badge--xs bs-badge--warning">Coming Soon</span>'}
              </div>
              <p class="text-[13px] text-on-surface-variant mt-1 max-w-2xl">${esc(cat.description)}</p>
            </div>
          </div>

          <button onclick="setMarketCategory('equity')" class="px-4 py-2 bg-primary text-black font-bold rounded text-[12px] hover:bg-white transition-colors cursor-pointer">
            TRADE EQUITY / STOCK MARKET →
          </button>
        </div>

        <div class="bg-[#060708] border border-outline rounded p-4">
          <div class="text-[11px] text-secondary font-bold uppercase mb-2">TRADING STATUS: NOT YET IMPLEMENTED</div>
          <p class="text-[12px] text-on-surface-variant leading-relaxed">
            This asset class desk is scheduled for an upcoming simulation release. Order execution, live pricing feeds, and portfolio settlement for <strong>${esc(cat.name)}</strong> are intentionally disabled during this phase. Please use the <strong>Equity / Stock Market</strong> desk to trade the <span class="font-num">20</span> active stocks.
          </p>
        </div>

        <div>
          <div class="text-[11px] text-on-surface-variant uppercase font-bold mb-2">PLANNED INSTRUMENT COVERAGE</div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            ${(cat.plannedInstruments || []).map((inst) => `
              <div class="p-3 bg-[#060708] border border-outline rounded flex items-center justify-between">
                <span class="text-[12px] text-white">${esc(inst)}</span>
                <span class="text-[10px] text-on-surface-variant">SOON</span>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // INDIVIDUAL STOCK TRADING INTERFACE (#view-stock-detail)
  // =========================================================================
  function renderStockDetailView() {
    if (global.StockDetailUI) {
      global.StockDetailUI.renderStockDetailView();
      return;
    }
    const root = document.getElementById('stock-detail-root');
    if (!root) return;

    const ticker = state.ui.selectedTicker || 'RELIANCE';
    const stock = getStock(ticker) || getAllStocks()[0];
    const holding = getHoldingForTicker(stock.ticker);
    const summary = getPortfolioSummary();
    const statusMeta = getStatusMeta(state.marketStatus);
    const isWatched = state.watchlist.includes(stock.ticker);
    const isUp = stock.absChange >= 0;
    const chgColor = stock.absChange > 0 ? 'text-tertiary' : stock.absChange < 0 ? 'text-error' : 'text-on-surface-variant';
    const tradingAllowed = state.marketStatus === 'OPEN' || state.marketStatus === 'EMERGENCY TRADING';

    const preview = validateAndPreviewOrder({
      side: tradeFormState.side,
      ticker: stock.ticker,
      orderType: tradeFormState.orderType,
      quantity: tradeFormState.quantity,
      limitPrice: tradeFormState.limitPrice
    });

    const peers = getAllStocks().filter((s) => s.sector === stock.sector && s.ticker !== stock.ticker);

    root.innerHTML = `
      <!-- Breadcrumb & Stock Switcher -->
      <div class="terminal-panel px-3 py-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[12px] shrink-0">
        <div class="flex items-center gap-3 flex-wrap">
          <button onclick="openEquityMarket()" class="px-2.5 py-1 bg-[#15181e] hover:bg-[#1b2028] border border-outline rounded text-primary font-bold flex items-center gap-1 cursor-pointer">
            <span class="material-symbols-outlined text-[15px]">arrow_back</span> EQUITY MARKET
          </button>

          <select onchange="openStockDetail(this.value)" class="bg-[#060708] border border-outline rounded px-2.5 py-1 text-white text-[12px] font-mono cursor-pointer">
            ${getAllStocks().map((s) => `<option value="${s.ticker}" ${s.ticker === stock.ticker ? 'selected' : ''}>${s.ticker} — ${s.name} (${fmtINR(s.currentPrice)})</option>`).join('')}
          </select>

          <button onclick="toggleWatchlist('${stock.ticker}')" class="px-2.5 py-1 rounded border text-[11px] cursor-pointer ${isWatched ? 'bg-primary/15 border-primary text-primary font-bold' : 'bg-[#15181e] border-outline text-on-surface-variant hover:text-white'}">
            ${isWatched ? '★ WATCHING' : '☆ ADD WATCHLIST'}
          </button>
        </div>

        <div class="flex items-center gap-3 text-[11px]">
          ${global.BadgeUI ? global.BadgeUI.renderMarketStatus(state.marketStatus, { size: 'xs' }) : `<span class="${statusMeta.badgeClass}">${statusMeta.label}</span>`}
          <span class="text-on-surface-variant">NEXT UPDATE: <strong class="text-primary sim-tick-countdown">${fmtCountdown(getSecondsUntilNextTick())}</strong></span>
        </div>
      </div>

      <!-- 12 Stock Details Header Strip -->
      <div class="terminal-panel p-4 flex flex-col gap-3 shrink-0">
        <div class="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div class="flex items-center gap-2.5 flex-wrap">
              <h1 class="text-[20px] font-bold text-white">${esc(stock.name)}</h1>
              ${global.BadgeUI ? global.BadgeUI.render({ label: stock.ticker, variant: 'info', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--info">${esc(stock.ticker)}</span>`}
              ${global.BadgeUI ? global.BadgeUI.render({ label: stock.sector, variant: 'neutral', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(stock.sector)}</span>`}
              ${global.BadgeUI ? global.BadgeUI.renderSimulationTag(SIMULATION_CONFIG.simulationDisclaimer, 'xs') : `<span class="bs-badge bs-badge--xs bs-badge--sim">${esc(SIMULATION_CONFIG.simulationDisclaimer)}</span>`}
            </div>
          </div>

          <div class="flex items-baseline gap-3 font-mono">
            <span class="text-[28px] font-bold text-white">${fmtINR(stock.currentPrice)}</span>
            <span class="text-[14px] font-bold ${chgColor}">
              ${fmtSignedINR(stock.absChange)} (${fmtSignedPct(stock.pctChange)})
            </span>
          </div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-2 border-t border-outline font-mono text-[11px]">
          <div class="bg-[#060708] p-2 rounded border border-outline">
            <div class="text-[10px] text-on-surface-variant">OPENING PRICE</div>
            <div class="text-white font-bold mt-0.5">${fmtINR(stock.openingPrice)}</div>
          </div>
          <div class="bg-[#060708] p-2 rounded border border-outline">
            <div class="text-[10px] text-on-surface-variant">PREVIOUS CLOSE</div>
            <div class="text-white font-bold mt-0.5">${fmtINR(stock.previousClose)}</div>
          </div>
          <div class="bg-[#060708] p-2 rounded border border-outline">
            <div class="text-[10px] text-on-surface-variant">DAY HIGH</div>
            <div class="text-tertiary font-bold mt-0.5">${fmtINR(stock.dayHigh)}</div>
          </div>
          <div class="bg-[#060708] p-2 rounded border border-outline">
            <div class="text-[10px] text-on-surface-variant">DAY LOW</div>
            <div class="text-error font-bold mt-0.5">${fmtINR(stock.dayLow)}</div>
          </div>
          <div class="bg-[#060708] p-2 rounded border border-outline">
            <div class="text-[10px] text-on-surface-variant">TRADING VOLUME</div>
            <div class="text-white font-bold mt-0.5">${stock.volume.toLocaleString('en-IN')}</div>
          </div>
          <div class="bg-[#060708] p-2 rounded border border-outline">
            <div class="text-[10px] text-on-surface-variant">MARKET CAP</div>
            <div class="text-white font-bold mt-0.5">${fmtMarketCap(stock.marketCap)}</div>
          </div>
        </div>
      </div>

      <!-- Main Chart (8 Cols) + Buy/Sell Order Panel (4 Cols) -->
      <div class="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <!-- Chart Column -->
        <div class="xl:col-span-8 flex flex-col gap-3">
          <div class="terminal-panel flex flex-col">
            <div class="panel-header flex-wrap h-auto py-2 gap-2">
              <div class="flex items-center gap-2">
                <span class="text-white font-bold text-[12px]">PRICE & VOLUME CHART</span>
                <div class="flex gap-1 font-mono text-[10px] ml-2">
                  <button onclick="setStockChartType('candlestick')" class="px-2 py-0.5 rounded cursor-pointer ${state.ui.chartType === 'candlestick' ? 'bg-primary text-black font-bold' : 'bg-[#15181e] text-on-surface-variant hover:text-white'}">CANDLESTICK</button>
                  <button onclick="setStockChartType('line')" class="px-2 py-0.5 rounded cursor-pointer ${state.ui.chartType === 'line' ? 'bg-primary text-black font-bold' : 'bg-[#15181e] text-on-surface-variant hover:text-white'}">LINE</button>
                </div>
              </div>

              <div class="flex items-center gap-1 font-mono text-[11px]">
                ${['5M', '15M', '30M', '1H', '1D'].map((tf) => `
                  <button onclick="setStockChartTimeframe('${tf}')" class="px-2 py-0.5 rounded cursor-pointer ${state.ui.chartTimeframe === tf ? 'bg-primary text-black font-bold' : 'bg-[#15181e] text-on-surface-variant hover:text-white'}">${tf}</button>
                `).join('')}
              </div>
            </div>

            <div class="h-[370px] bg-[#060708] p-2 relative">
              <canvas id="stock-detail-chart-canvas" class="w-full h-full block"></canvas>
            </div>

            <div class="px-3 py-1.5 border-t border-outline bg-[#0e1013] flex flex-wrap items-center justify-between text-[10px] font-mono text-on-surface-variant">
              <div class="flex items-center gap-4">
                <span><span class="inline-block w-2.5 h-0.5 bg-[#ff9800] mr-1 align-middle"></span>Opening Ref: ${fmtINR(stock.openingPrice)}</span>
                <span><span class="inline-block w-2.5 h-2.5 bg-tertiary/40 mr-1 align-middle"></span>Bull Volume</span>
                <span><span class="inline-block w-2.5 h-2.5 bg-error/40 mr-1 align-middle"></span>Bear Volume</span>
              </div>
              <span>Hover chart for OHLCV & time details</span>
            </div>
          </div>

          <!-- Position Summary & Sector Peers -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div class="terminal-panel p-3 font-mono text-[12px]">
              <div class="text-[11px] font-bold text-on-surface-variant uppercase mb-2">YOUR POSITION IN ${esc(stock.ticker)}</div>
              ${holding ? `
                <div class="grid grid-cols-2 gap-2 text-[11px]">
                  <div class="bg-[#060708] p-2 rounded border border-outline">
                    <div class="text-on-surface-variant">SHARES HELD</div>
                    <div class="text-white font-bold text-[14px]">${holding.quantity}</div>
                  </div>
                  <div class="bg-[#060708] p-2 rounded border border-outline">
                    <div class="text-on-surface-variant">AVG BUY PRICE</div>
                    <div class="text-white font-bold text-[14px]">${fmtINR(holding.avgBuyPrice)}</div>
                  </div>
                  <div class="bg-[#060708] p-2 rounded border border-outline">
                    <div class="text-on-surface-variant">MARKET VALUE</div>
                    <div class="text-white font-bold text-[14px]">${fmtINR(holding.marketValue)}</div>
                  </div>
                  <div class="bg-[#060708] p-2 rounded border border-outline">
                    <div class="text-on-surface-variant">UNREALIZED P&L</div>
                    <div class="font-bold text-[14px] ${holding.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(holding.unrealizedPnL)}</div>
                  </div>
                </div>
              ` : `
                <div class="bg-[#060708] p-4 rounded border border-outline text-on-surface-variant text-[11px]">
                  You do not currently hold any shares of <strong class="text-white">${esc(stock.ticker)}</strong>. Use the trading panel to place a BUY order.
                </div>
              `}
            </div>

            <div class="terminal-panel p-3 font-mono text-[12px]">
              <div class="text-[11px] font-bold text-on-surface-variant uppercase mb-2">${esc(stock.sector.toUpperCase())} SECTOR PEERS</div>
              ${peers.length ? `
                <div class="space-y-1.5">
                  ${peers.map((p) => `
                    <div onclick="openStockDetail('${p.ticker}')" class="flex items-center justify-between p-2 bg-[#060708] hover:bg-[#15181e] border border-outline rounded cursor-pointer">
                      <div>
                        <span class="font-bold text-primary">${esc(p.ticker)}</span>
                        <span class="text-[11px] text-on-surface-variant ml-2 font-sans">${esc(p.name)}</span>
                      </div>
                      <div class="text-right">
                        <span class="text-white font-bold">${fmtINR(p.currentPrice)}</span>
                        <span class="ml-2 text-[11px] font-bold ${p.pctChange >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(p.pctChange)}</span>
                      </div>
                    </div>
                  `).join('')}
                </div>
              ` : `<div class="bg-[#060708] p-4 rounded border border-outline text-on-surface-variant text-[11px]">Sole listed representative in ${esc(stock.sector)} sector.</div>`}
            </div>
          </div>
        </div>

        <!-- Trading Panel (4 Cols) -->
        <div class="xl:col-span-4 flex flex-col gap-3">
          <div class="terminal-panel p-4 font-mono text-[12px] flex flex-col gap-3">
            <div class="flex items-center justify-between border-b border-outline pb-2">
              <span class="text-white font-bold text-[13px]">TRADE ${esc(stock.ticker)}</span>
              <span class="text-[10px] text-primary">FEE: ${(SIMULATION_CONFIG.transactionFeeRate * 100).toFixed(1)}%</span>
            </div>

            ${!tradingAllowed ? `
              <div class="p-3 rounded bg-[#ff3d57]/15 border border-[#ff3d57] text-[#ff3d57] text-[11px] font-bold">
                TRADING SUSPENDED: Market is currently ${esc(state.marketStatus)}. Existing holdings and portfolio values remain intact.
              </div>
            ` : ''}

            <!-- Buy / Sell Toggle -->
            <div class="grid grid-cols-2 gap-1 bg-[#060708] p-1 rounded border border-outline">
              <button onclick="setTradeFormSide('BUY')" class="py-2 rounded font-bold text-[12px] cursor-pointer transition-colors ${tradeFormState.side === 'BUY' ? 'bg-tertiary text-black' : 'text-on-surface-variant hover:text-white'}">BUY</button>
              <button onclick="setTradeFormSide('SELL')" class="py-2 rounded font-bold text-[12px] cursor-pointer transition-colors ${tradeFormState.side === 'SELL' ? 'bg-error text-white' : 'text-on-surface-variant hover:text-white'}">SELL</button>
            </div>

            <!-- Market / Limit Toggle -->
            <div class="grid grid-cols-2 gap-1 bg-[#060708] p-1 rounded border border-outline">
              <button onclick="setTradeFormOrderType('MARKET')" class="py-1.5 rounded font-bold text-[11px] cursor-pointer ${tradeFormState.orderType === 'MARKET' ? 'bg-primary text-black' : 'text-on-surface-variant hover:text-white'}">MARKET ORDER</button>
              <button onclick="setTradeFormOrderType('LIMIT')" class="py-1.5 rounded font-bold text-[11px] cursor-pointer ${tradeFormState.orderType === 'LIMIT' ? 'bg-primary text-black' : 'text-on-surface-variant hover:text-white'}">LIMIT ORDER</button>
            </div>

            ${tradeFormState.orderType === 'LIMIT' ? `
              <div>
                <div class="flex justify-between text-[10px] text-on-surface-variant uppercase mb-1">
                  <span>Limit Price (₹)</span>
                  <span>Current: ${fmtINR(stock.currentPrice)}</span>
                </div>
                <input id="stock-trade-limit-input" type="number" step="0.01" min="0.01" value="${esc(tradeFormState.limitPrice || stock.currentPrice)}" oninput="updateTradeFormLimit(this.value)" class="w-full bg-[#060708] border border-outline focus:border-primary rounded px-3 py-2 text-white font-mono text-[13px] outline-none"/>
              </div>
            ` : ''}

            <!-- Quantity Input -->
            <div>
              <div class="flex justify-between text-[10px] text-on-surface-variant uppercase mb-1">
                <span>Quantity (Shares)</span>
                <span>${tradeFormState.side === 'SELL' ? `Owned: ${preview.ownedShares} (Avail: ${preview.availableShares})` : `Max Affordable: ${Math.floor(summary.freeCash / (stock.currentPrice * (1 + SIMULATION_CONFIG.transactionFeeRate)))}`}</span>
              </div>
              <input id="stock-trade-qty-input" type="number" step="1" min="1" value="${esc(tradeFormState.quantity)}" oninput="updateTradeFormQty(this.value)" class="w-full bg-[#060708] border border-outline focus:border-primary rounded px-3 py-2 text-white font-mono text-[13px] outline-none"/>

              <div class="grid grid-cols-4 gap-1.5 mt-2">
                ${tradeFormState.side === 'BUY' ? `
                  <button onclick="setTradeQtyPreset(0.25, '${stock.ticker}')" class="py-1 bg-[#15181e] hover:bg-[#21262d] border border-outline rounded text-[10px] text-on-surface-variant cursor-pointer">25% CASH</button>
                  <button onclick="setTradeQtyPreset(0.50, '${stock.ticker}')" class="py-1 bg-[#15181e] hover:bg-[#21262d] border border-outline rounded text-[10px] text-on-surface-variant cursor-pointer">50% CASH</button>
                  <button onclick="setTradeQtyPreset(0.75, '${stock.ticker}')" class="py-1 bg-[#15181e] hover:bg-[#21262d] border border-outline rounded text-[10px] text-on-surface-variant cursor-pointer">75% CASH</button>
                  <button onclick="setTradeQtyPreset(1.00, '${stock.ticker}')" class="py-1 bg-[#15181e] hover:bg-[#21262d] border border-outline rounded text-[10px] text-on-surface-variant cursor-pointer">MAX</button>
                ` : `
                  <button onclick="setTradeSellPreset(0.25, '${stock.ticker}')" class="py-1 bg-[#15181e] hover:bg-[#21262d] border border-outline rounded text-[10px] text-on-surface-variant cursor-pointer">25%</button>
                  <button onclick="setTradeSellPreset(0.50, '${stock.ticker}')" class="py-1 bg-[#15181e] hover:bg-[#21262d] border border-outline rounded text-[10px] text-on-surface-variant cursor-pointer">50%</button>
                  <button onclick="setTradeSellPreset(0.75, '${stock.ticker}')" class="py-1 bg-[#15181e] hover:bg-[#21262d] border border-outline rounded text-[10px] text-on-surface-variant cursor-pointer">75%</button>
                  <button onclick="setTradeSellPreset(1.00, '${stock.ticker}')" class="py-1 bg-[#15181e] hover:bg-[#21262d] border border-outline rounded text-[10px] text-on-surface-variant cursor-pointer">ALL</button>
                `}
              </div>
            </div>

            <!-- Order Cost Breakdown -->
            <div id="stock-trade-breakdown" class="bg-[#060708] p-3 rounded border border-outline space-y-1.5 text-[11px]">
              ${renderTradeBreakdownHtml(preview)}
            </div>

            <div id="stock-trade-error" class="${preview.valid ? 'hidden' : ''} p-2.5 rounded bg-error/15 border border-error/50 text-error text-[11px]">
              ${esc(preview.error)}
            </div>

            <button id="stock-trade-submit-btn" onclick="requestOrderConfirmation('${stock.ticker}')" ${(!preview.valid || !tradingAllowed) ? 'disabled' : ''} class="w-full py-2.5 rounded font-extrabold text-[13px] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${tradeFormState.side === 'BUY' ? 'bg-tertiary hover:bg-[#00c853] text-black' : 'bg-error hover:bg-[#d50000] text-white'}">
              ${tradeFormState.side === 'BUY' ? `REVIEW BUY ${esc(stock.ticker)}` : `REVIEW SELL ${esc(stock.ticker)}`}
            </button>
          </div>
        </div>
      </div>
    `;

    setTimeout(() => {
      const canvas = document.getElementById('stock-detail-chart-canvas');
      if (canvas) {
        stockDetailChart = new global.StockMarketChart('stock-detail-chart-canvas', {
          ticker: stock.ticker,
          chartType: state.ui.chartType,
          timeframe: state.ui.chartTimeframe
        });
      }
    }, 20);
  }

  function renderTradeBreakdownHtml(preview) {
    const isBuy = preview.side === 'BUY';
    return `
      <div class="flex justify-between text-on-surface-variant">
        <span>${preview.orderType === 'LIMIT' && !preview.willExecuteImmediately ? 'Limit Price:' : 'Execution Price:'}</span>
        <span class="text-white font-bold">${fmtINR(preview.executionPrice)}</span>
      </div>
      <div class="flex justify-between text-on-surface-variant">
        <span>${isBuy ? 'Estimated Order Value:' : 'Gross Sale Value:'}</span>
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

  function refreshTradeBreakdownOnly(ticker) {
    if (global.StockDetailUI) {
      global.StockDetailUI.refreshDrawerBreakdown(ticker);
      return;
    }
    const stock = getStock(ticker);
    if (!stock) return;
    const preview = validateAndPreviewOrder({
      side: tradeFormState.side,
      ticker: stock.ticker,
      orderType: tradeFormState.orderType,
      quantity: tradeFormState.quantity,
      limitPrice: tradeFormState.limitPrice
    });
    const box = document.getElementById('stock-trade-breakdown');
    const errBox = document.getElementById('stock-trade-error');
    const btn = document.getElementById('stock-trade-submit-btn');
    const tradingAllowed = state.marketStatus === 'OPEN' || state.marketStatus === 'EMERGENCY TRADING';

    if (box) box.innerHTML = renderTradeBreakdownHtml(preview);
    if (errBox) {
      errBox.textContent = preview.error || '';
      errBox.classList.toggle('hidden', preview.valid);
    }
    if (btn) {
      btn.disabled = !preview.valid || !tradingAllowed;
    }
  }

  // =========================================================================
  // ORDER CONFIRMATION MODAL
  // =========================================================================
  function requestOrderConfirmation(ticker) {
    const inst = getInstrument(ticker);
    if (!inst) return;
    const preview = validateAndPreviewOrder({
      side: tradeFormState.side,
      ticker: inst.ticker || inst.symbol,
      orderType: tradeFormState.orderType,
      quantity: tradeFormState.quantity,
      limitPrice: tradeFormState.limitPrice
    });
    if (!preview.valid) {
      if (global.showToast) global.showToast(preview.error, 'error');
      return;
    }
    pendingConfirmOrder = {
      side: preview.side,
      ticker: preview.ticker,
      orderType: preview.orderType,
      quantity: preview.quantity,
      limitPrice: preview.limitPrice
    };
    openOrderConfirmModal(preview, inst);
  }

  function openOrderConfirmModal(preview, inst) {
    const modal = document.getElementById('order-confirm-modal');
    const body = document.getElementById('order-confirm-body');
    const confirmBtn = document.getElementById('order-confirm-execute-btn');
    if (!modal || !body || !confirmBtn) return;

    const isBuy = preview.side === 'BUY';
    const isComm = preview.assetType === 'COMMODITY';
    const isProp = preview.assetType === 'PROPERTY';
    const isReit = preview.assetType === 'REIT';
    const isBond = preview.assetType === 'BOND';
    const isForex = preview.assetType === 'FOREX';
    const unitLabel = isComm ? inst.unit : isProp ? 'sq. ft.' : (isReit || isBond) ? 'Unit' : isForex ? (inst.baseCurrency || 'Unit') : 'Share';
    const fmtFx = (val) => `${preview.quoteCurrency === 'INR' ? '₹' : preview.quoteCurrency === 'USD' ? '$' : '¥'}${Number(val || 0).toFixed(inst.decimals || 4)}`;
    const priceLabel = isForex
      ? fmtFx(inst.currentPrice)
      : (isComm || isProp)
        ? `${fmtINR(inst.currentPrice)} / ${inst.unitLower || 'unit'}`
        : fmtINR(inst.currentPrice);
    const execPriceLabel = isForex
      ? fmtFx(preview.executionPrice)
      : (isComm || isProp)
        ? `${fmtINR(preview.executionPrice)} / ${inst.unitLower || 'unit'}`
        : fmtINR(preview.executionPrice);
    const execMode = preview.willExecuteImmediately
      ? `Executes immediately at current price (${priceLabel})`
      : `Queues as OPEN Limit Order at ${isForex ? fmtFx(preview.limitPrice) : fmtINR(preview.limitPrice)}`;

    body.innerHTML = `
      <div class="flex items-center justify-between pb-2 border-b border-outline">
        <div>
          <div class="text-[15px] font-bold text-white">${esc(inst.name)} (${esc(inst.ticker || inst.symbol || inst.id)})</div>
          <div class="text-[11px] text-on-surface-variant">${esc(execMode)}</div>
        </div>
        ${global.BadgeUI ? global.BadgeUI.render({ label: `${preview.side} • ${preview.orderType}`, variant: isBuy ? 'success' : 'error', size: 'sm' }) : `<span class="bs-badge bs-badge--sm ${isBuy ? 'bs-badge--success' : 'bs-badge--error'}">${preview.side} • ${preview.orderType}</span>`}
      </div>
      <div class="space-y-1.5 text-[12px] pt-2">
        <div class="flex justify-between"><span class="text-on-surface-variant">Quantity:</span><span class="text-white font-bold"><span class="font-num">${isComm ? Number(preview.quantity).toFixed(2) : preview.quantity}</span> ${esc(preview.unitLower)}</span></div>
        <div class="flex justify-between"><span class="text-on-surface-variant">${isForex ? 'Conversion Rate' : `Price per ${esc(unitLabel)}`}:</span><span class="font-num text-white">${execPriceLabel}</span></div>
        ${isForex && preview.isCrossPair ? `<div class="flex justify-between"><span class="text-on-surface-variant">Quote Conversion (${esc(preview.quoteCurrency)}):</span><span class="font-num text-white">${Number(preview.quoteAmount || 0).toFixed(2)} ${esc(preview.quoteCurrency)}</span></div>` : ''}
        <div class="flex justify-between"><span class="text-on-surface-variant">${isForex ? 'INR Equivalent Value:' : 'Order Value:'}</span><span class="font-num text-white">${fmtINR(preview.orderValue)}</span></div>
        <div class="flex justify-between"><span class="text-on-surface-variant">Transaction Fee (<span class="font-num">0.1%</span>):</span><span class="font-num text-secondary">${fmtINR(preview.fee)}</span></div>
        ${preview.exitFee > 0 ? `<div class="flex justify-between"><span class="text-on-surface-variant">Property Exit Fee (<span class="font-num">2.0%</span>):</span><span class="font-num text-error font-bold">-${fmtINR(preview.exitFee)}</span></div>` : ''}
        <div class="flex justify-between border-t border-outline pt-1.5 font-bold"><span class="text-white">${isForex && preview.isCrossPair ? `Total ${esc(preview.quoteCurrency)} ${isBuy ? 'Debit' : 'Credit'}:` : isBuy ? 'Total Cost:' : 'Net Proceeds:'}</span><span class="font-num ${isBuy ? 'text-primary' : 'text-tertiary'}">${isForex && preview.isCrossPair ? `${Number(preview.totalAmount).toFixed(2)} ${esc(preview.quoteCurrency)}` : fmtINR(preview.totalAmount)}</span></div>
        <div class="flex justify-between"><span class="text-on-surface-variant">Remaining INR Cash After:</span><span class="font-num text-white font-bold">${fmtINR(preview.estimatedRemainingCash)}</span></div>
      </div>
    `;

    confirmBtn.className = `flex-1 py-2.5 rounded font-extrabold text-[12px] cursor-pointer ${isBuy ? 'bg-tertiary hover:bg-[#00c853] text-black' : 'bg-error hover:bg-[#d50000] text-white'}`;
    confirmBtn.textContent = `CONFIRM ${preview.side}`;
    modal.classList.remove('hidden');
  }

  function closeOrderConfirmModal() {
    const modal = document.getElementById('order-confirm-modal');
    if (modal) modal.classList.add('hidden');
    pendingConfirmOrder = null;
  }

  function confirmAndExecuteOrder() {
    if (!pendingConfirmOrder) return;
    if (pendingConfirmOrder.assetType === 'MUTUAL_FUND') {
      const mfReq = pendingConfirmOrder;
      closeOrderConfirmModal();
      const mfRes = global.MutualFundsEngine ? global.MutualFundsEngine.submitMutualFundOrder(mfReq) : { success: false, error: 'Engine unavailable' };
      if (!mfRes.success) {
        if (global.showToast) global.showToast(mfRes.error, 'error');
        return;
      }
      if (global.showToast) {
        global.showToast(
          `Mutual Fund ${mfRes.order.side} ${mfRes.order.id} queued for next NAV dealing window`,
          'success'
        );
      }
      return;
    }
    if (pendingConfirmOrder.assetType === 'MONEY_MARKET') {
      const mmReq = pendingConfirmOrder;
      closeOrderConfirmModal();
      const mmRes = global.MoneyMarketEngine ? global.MoneyMarketEngine.purchaseMoneyMarketInstrument(mmReq) : { success: false, error: 'Engine unavailable' };
      if (!mmRes.success) {
        if (global.showToast) global.showToast(mmRes.error, 'error');
        return;
      }
      if (global.showToast) {
        global.showToast(
          `Invested ${fmtINR(mmRes.position.purchasePrice)} in ${mmRes.position.instrumentId} (${mmRes.position.tenureDays}D @ ${mmRes.position.annualYieldPct.toFixed(2)}%, Fee ${fmtINR(mmRes.position.fee)})`,
          'success'
        );
      }
      return;
    }
    const req = pendingConfirmOrder;
    closeOrderConfirmModal();
    if (global.StockDetailUI) {
      global.StockDetailUI.detailState.drawerOpen = false;
    }
    if (global.CommoditiesUI) {
      global.CommoditiesUI.commDetailState.drawerOpen = false;
    }
    const res = placeOrder(req);
    if (!res.success) {
      if (global.showToast) global.showToast(res.error, 'error');
      return;
    }

    if (res.status === 'FILLED') {
      if (global.showToast) {
        global.showToast(
          `${req.side} filled: ${req.quantity} ${req.ticker} @ ${fmtINR(res.transaction.price)} (Fee ${fmtINR(res.transaction.fee)})`,
          'success'
        );
      }
    } else {
      if (global.showToast) {
        global.showToast(
          `LIMIT ${req.side} order ${res.order.id} placed for ${req.quantity} ${req.ticker} @ ${fmtINR(req.limitPrice)}`,
          'info'
        );
      }
    }
  }

  // =========================================================================
  // PORTFOLIO, DASHBOARD, WATCHLIST, ORDERS, TRANSACTIONS, NEWS, TRADE, RULES
  // =========================================================================
  function renderPortfolioView() {
    if (global.PortfolioUI) {
      global.PortfolioUI.renderPortfolioView();
      return;
    }
    const root = document.getElementById('portfolio-dynamic-root');
    if (!root) return;
    const s = getPortfolioSummary();
    const pnlCls = s.totalPnL >= 0 ? 'text-tertiary' : 'text-error';
    const unrealCls = s.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error';
    const realCls = s.realizedPnL >= 0 ? 'text-tertiary' : 'text-error';

    root.innerHTML = `
      <!-- Top Portfolio KPIs -->
      <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-3">
        <div class="terminal-panel p-3.5">
          <div class="text-[10px] font-mono text-on-surface-variant uppercase">TOTAL PORTFOLIO VALUE</div>
          <div class="text-[22px] font-bold text-white font-mono mt-1">${fmtINR(s.totalPortfolioValue)}</div>
          <div class="text-[11px] font-mono font-bold ${pnlCls} mt-0.5">${fmtSignedPct(s.returnPct)} Return</div>
        </div>
        <div class="terminal-panel p-3.5">
          <div class="text-[10px] font-mono text-on-surface-variant uppercase">INITIAL CAPITAL</div>
          <div class="text-[20px] font-bold text-white font-mono mt-1">${fmtINR(s.initialCapital)}</div>
          <div class="text-[11px] font-mono text-on-surface-variant mt-0.5">Virtual Allocation</div>
        </div>
        <div class="terminal-panel p-3.5">
          <div class="text-[10px] font-mono text-on-surface-variant uppercase">AVAILABLE CASH</div>
          <div class="text-[20px] font-bold text-white font-mono mt-1">${fmtINR(s.availableCash)}</div>
          <div class="text-[11px] font-mono text-on-surface-variant mt-0.5">${s.cashAllocationPct.toFixed(1)}% Cash${s.reservedCash > 0 ? ` (${fmtINR(s.reservedCash)} reserved)` : ''}</div>
        </div>
        <div class="terminal-panel p-3.5">
          <div class="text-[10px] font-mono text-on-surface-variant uppercase">INVESTED VALUE</div>
          <div class="text-[20px] font-bold text-white font-mono mt-1">${fmtINR(s.investedValue)}</div>
          <div class="text-[11px] font-mono text-on-surface-variant mt-0.5">Eq: ${s.equityAllocationPct.toFixed(1)}% • Comm: ${s.commodityAllocationPct.toFixed(1)}% • RE: ${(s.realEstateAllocationPct || 0).toFixed(1)}% • FI: ${(s.fixedIncomeAllocationPct || 0).toFixed(1)}% • FX: ${(s.fxAllocationPct || 0).toFixed(1)}%</div>
        </div>
        <div class="terminal-panel p-3.5">
          <div class="text-[10px] font-mono text-on-surface-variant uppercase">UNREALIZED / INCOME &amp; INT.</div>
          <div class="text-[18px] font-bold font-mono mt-1 ${unrealCls}">${fmtSignedINR(s.unrealizedPnL)}</div>
          <div class="text-[11px] font-mono text-tertiary mt-0.5">Rent/Dist/Cpn: +${fmtINR((s.totalIncomeEarned || 0) - (s.realizedFdInterest || 0))} • FD Int: +${fmtINR((s.activeFdAccruedInterest || 0) + (s.realizedFdInterest || 0))}</div>
        </div>
        <div class="terminal-panel p-3.5">
          <div class="text-[10px] font-mono text-on-surface-variant uppercase">REALIZED / OVERALL P&amp;L</div>
          <div class="text-[16px] font-bold font-mono mt-1 ${realCls}">Realized: ${fmtSignedINR(s.realizedPnL)}</div>
          <div class="text-[12px] font-bold font-mono ${pnlCls} mt-0.5">Overall: ${fmtSignedINR(s.totalPnL)}</div>
        </div>
      </div>

      <!-- Holdings Table -->
      <div class="terminal-panel flex flex-col flex-1 mb-3">
        <div class="panel-header">
          <span>PORTFOLIO HOLDINGS — EQUITIES, COMMODITIES, REAL ESTATE &amp; BONDS (${s.holdings.length} POSITIONS)</span>
          <div class="flex items-center gap-3 font-mono text-[11px] flex-wrap">
            <button onclick="setMarketCategory('forex')" class="text-primary hover:underline font-bold cursor-pointer">Forex (${(s.fxAllocationPct || 0).toFixed(1)}%) →</button>
            <button onclick="setMarketCategory('bonds')" class="text-primary hover:underline font-bold cursor-pointer">Fixed Income (${(s.fixedIncomeAllocationPct || 0).toFixed(1)}%) →</button>
            <button onclick="setMarketCategory('real-estate')" class="text-tertiary hover:underline font-bold cursor-pointer">Real Estate (${(s.realEstateAllocationPct || 0).toFixed(1)}%) →</button>
            <button onclick="setMarketCategory('commodities')" class="text-secondary hover:underline font-bold cursor-pointer">Commodities (${s.commodityAllocationPct.toFixed(1)}%) →</button>
            <button onclick="openEquityMarket()" class="text-primary hover:underline font-bold cursor-pointer">Equities (${s.equityAllocationPct.toFixed(1)}%) →</button>
          </div>
        </div>

        <div class="overflow-x-auto flex-1">
          <table class="w-full text-left font-mono text-[12px] whitespace-nowrap">
            <thead class="bg-[#15181e] text-[10px] text-on-surface-variant border-b border-outline uppercase">
              <tr>
                <th class="py-3 px-3">Symbol</th>
                <th class="py-3 px-3">Asset / Category</th>
                <th class="py-3 px-3 text-right">Qty</th>
                <th class="py-3 px-3 text-right">Avg Buy Price</th>
                <th class="py-3 px-3 text-right">Current Price</th>
                <th class="py-3 px-3 text-right">Market Value</th>
                <th class="py-3 px-3 text-right">Unrealized P&amp;L</th>
                <th class="py-3 px-3 text-right">Realized / Yield Income</th>
                <th class="py-3 px-3 text-right">Allocation %</th>
                <th class="py-3 px-3 text-center">Action</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${s.holdings.length === 0 ? `
                <tr>
                  <td colspan="10" class="py-10 text-center text-on-surface-variant">
                    No active securities holdings yet. Visit <button onclick="openEquityMarket()" class="text-primary underline cursor-pointer font-bold">Equity</button>, <button onclick="setMarketCategory('commodities')" class="text-secondary underline cursor-pointer font-bold">Commodities</button>, <button onclick="setMarketCategory('real-estate')" class="text-tertiary underline cursor-pointer font-bold">Real Estate</button>, or <button onclick="setMarketCategory('bonds')" class="text-primary underline cursor-pointer font-bold">Fixed Income</button>.
                  </td>
                </tr>
              ` : s.holdings.map((h) => {
                const uCls = h.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error';
                const rCls = (h.realizedPnL + (h.earnedIncome || 0)) >= 0 ? 'text-tertiary' : 'text-error';
                const isComm = h.assetType === 'COMMODITY';
                const isProp = h.assetType === 'PROPERTY';
                const isReit = h.assetType === 'REIT';
                const isBond = h.assetType === 'BOND';
                const clickFn = `openAssetDetail('${h.ticker}')`;
                const qtyDisplay = isComm ? `${Number(h.quantity).toFixed(2)} ${esc(h.unitLower)}` : (isProp || isReit || isBond) ? `${h.quantity} ${esc(h.unitLower)}` : String(h.quantity);
                const avgDisplay = (isComm || isProp) ? `${fmtINR(h.avgBuyPrice)}/${esc(h.unitLower)}` : fmtINR(h.avgBuyPrice);
                const curDisplay = (isComm || isProp) ? `${fmtINR(h.currentPrice)}/${esc(h.unitLower)}` : fmtINR(h.currentPrice);
                const extraBondMeta = isBond
                  ? `<div class="text-[10px] text-primary">Accrued: ${fmtINR(h.accruedCoupon || 0)} • ${h.nextCouponMonth ? `Next Cpn M${h.nextCouponMonth}` : 'At Mat'} • ${esc(h.maturityLabel || '')}</div>`
                  : '';
                return `
                  <tr onclick="${clickFn}" class="hover:bg-[#15181e] cursor-pointer transition-colors">
                    <td class="py-3 px-3 font-bold text-primary">${esc(h.ticker)}</td>
                    <td class="py-3 px-3">
                      <span class="text-white font-sans font-semibold">${esc(h.name)}</span>
                      <span class="text-[10px] text-on-surface-variant ml-1.5">(${esc(h.sector)})</span>
                      ${extraBondMeta}
                    </td>
                    <td class="py-3 px-3 text-right text-white font-bold">${qtyDisplay}</td>
                    <td class="py-3 px-3 text-right text-on-surface-variant">${avgDisplay}</td>
                    <td class="py-3 px-3 text-right text-white font-bold">${curDisplay}</td>
                    <td class="py-3 px-3 text-right text-white font-bold">${fmtINR(h.marketValue)}</td>
                    <td class="py-3 px-3 text-right font-bold ${uCls}">${fmtSignedINR(h.unrealizedPnL)} (${fmtSignedPct(h.unrealizedPnLPct)})</td>
                    <td class="py-3 px-3 text-right font-bold ${rCls}">${fmtSignedINR(h.realizedPnL)}${h.earnedIncome > 0 ? `<div class="text-[10px] text-primary">+${fmtINR(h.earnedIncome)} income</div>` : ''}</td>
                    <td class="py-3 px-3 text-right text-white">${h.allocationPct.toFixed(2)}%</td>
                    <td class="py-3 px-3 text-center">
                      <button onclick="event.stopPropagation(); ${clickFn}" class="px-2.5 py-1 bg-primary/20 hover:bg-primary/40 text-primary font-bold rounded text-[10px] cursor-pointer">TRADE</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>

      ${(s.fixedDeposits && s.fixedDeposits.length) || (state.bondSips && state.bondSips.length) ? `
        <div class="grid grid-cols-1 xl:grid-cols-2 gap-3 mb-3">
          <div class="terminal-panel overflow-hidden">
            <div class="panel-header"><span>FIXED DEPOSITS (${(s.fixedDeposits || []).length})</span><button onclick="setMarketCategory('bonds')" class="text-[10px] text-primary hover:underline cursor-pointer">Manage FDs →</button></div>
            <div class="p-3 font-mono text-[11px] space-y-2">
              ${(s.fixedDeposits || []).length === 0 ? '<div class="text-on-surface-variant">No Fixed Deposits created.</div>' : (s.fixedDeposits || []).map((fd) => `
                <div class="p-2.5 rounded bg-[#060708] border border-outline flex items-center justify-between gap-2">
                  <div>
                    <div class="font-bold text-white">${esc(fd.id)} · ${esc(fd.providerName)} <span class="text-primary">(${fd.annualRatePct.toFixed(2)}%)</span></div>
                    <div class="text-on-surface-variant text-[10px]">Start M${fd.startSimMonth.toFixed(1)} → Mat M${fd.maturitySimMonth.toFixed(1)} • Status: <strong class="text-white">${esc(fd.status)}</strong></div>
                  </div>
                  <div class="text-right">
                    <div class="text-white font-bold">Principal: ${fmtINR(fd.principal, 0)}</div>
                    <div class="text-tertiary text-[10px]">${fd.status === 'ACTIVE' ? `Accrued: +${fmtINR(fd.accruedInterest)} | Mat: ${fmtINR(fd.estimatedMaturityAmount, 0)}` : `Settled: ${fmtINR(fd.settledAmount)}`}</div>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="terminal-panel overflow-hidden">
            <div class="panel-header"><span>BOND SIP PLANS (${(state.bondSips || []).length})</span><button onclick="setMarketCategory('bonds')" class="text-[10px] text-primary hover:underline cursor-pointer">Manage SIPs →</button></div>
            <div class="p-3 font-mono text-[11px] space-y-2">
              ${(state.bondSips || []).length === 0 ? '<div class="text-on-surface-variant">No Bond SIP plans active.</div>' : (state.bondSips || []).map((sip) => {
                const sipVal = global.FixedIncomeEngine ? global.FixedIncomeEngine.getSipMarketSummary(sip) : { marketValue: 0 };
                return `
                  <div class="p-2.5 rounded bg-[#060708] border border-outline flex items-center justify-between gap-2">
                    <div>
                      <div class="font-bold text-white">${esc(sip.id)} · ${esc(sip.planName)} <span class="text-primary">[${esc(sip.status)}]</span></div>
                      <div class="text-on-surface-variant text-[10px]">${fmtINR(sip.instalmentAmount, 0)} / ${esc(sip.frequency)} • ${sip.completedInstalments}/${sip.durationInstalments} completed</div>
                    </div>
                    <div class="text-right">
                      <div class="text-white font-bold">Invested: ${fmtINR(sip.totalInvested, 0)}</div>
                      <div class="text-primary text-[10px]">Current Val: ${fmtINR(sipVal.marketValue, 0)}</div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      ` : ''}

      <!-- Forex Multi-Currency Holdings Section -->
      <div class="terminal-panel overflow-hidden mt-3">
        <div class="panel-header">
          <span>FOREX CURRENCY BALANCES (INR VALUATION: ${fmtINR(s.fxMarketValueInr || 0)})</span>
          <button onclick="setMarketCategory('forex')" class="text-[10px] text-primary hover:underline cursor-pointer">Open Forex Desk →</button>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left font-mono text-[12px] whitespace-nowrap">
            <thead class="bg-[#15181e] text-[10px] text-on-surface-variant border-b border-outline uppercase">
              <tr>
                <th class="py-2.5 px-3">Currency</th>
                <th class="py-2.5 px-3 text-right">Balance</th>
                <th class="py-2.5 px-3 text-right">Avg Acq. Rate</th>
                <th class="py-2.5 px-3 text-right">Current INR Rate</th>
                <th class="py-2.5 px-3 text-right">INR Market Value</th>
                <th class="py-2.5 px-3 text-right">Unrealized P&amp;L</th>
                <th class="py-2.5 px-3 text-right">Realized P&amp;L</th>
                <th class="py-2.5 px-3 text-center">Trade</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${(s.fxBalances || []).every((b) => b.balance <= 0) ? `
                <tr><td colspan="8" class="py-6 text-center text-on-surface-variant">No foreign currency balances held. Visit <button onclick="setMarketCategory('forex')" class="text-primary underline cursor-pointer font-bold">Forex Spot Market</button> to convert INR or cross pairs.</td></tr>
              ` : (s.fxBalances || []).filter((b) => b.balance > 0 || b.realizedPnL !== 0).map((b) => `
                <tr onclick="openForexDetail('${b.currency}/INR')" class="hover:bg-[#15181e] cursor-pointer">
                  <td class="py-2.5 px-3 font-bold text-white">${esc((b.meta && b.meta.flag) || '')} ${esc(b.currency)}</td>
                  <td class="py-2.5 px-3 text-right text-white font-bold">${Number(b.balance).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}</td>
                  <td class="py-2.5 px-3 text-right text-on-surface-variant">${b.balance > 0 ? `₹${b.avgAcquisitionRate.toFixed(b.currency === 'JPY' ? 4 : 2)}` : '--'}</td>
                  <td class="py-2.5 px-3 text-right text-white">₹${b.currentInrRate.toFixed(b.currency === 'JPY' ? 4 : 2)}</td>
                  <td class="py-2.5 px-3 text-right text-primary font-bold">${fmtINR(b.marketValueInr)}</td>
                  <td class="py-2.5 px-3 text-right font-bold ${b.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(b.unrealizedPnL)}</td>
                  <td class="py-2.5 px-3 text-right font-bold ${b.realizedPnL >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(b.realizedPnL)}</td>
                  <td class="py-2.5 px-3 text-center"><button onclick="event.stopPropagation(); openForexDetail('${b.currency}/INR')" class="px-2.5 py-0.5 bg-primary/20 text-primary font-bold rounded text-[10px] cursor-pointer">CONVERT</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Money Market Short-Term Debt Section -->
      <div class="terminal-panel overflow-hidden mt-3">
        <div class="panel-header">
          <span>MONEY MARKET INVESTMENTS (${(s.mmPositions || []).length} • CURRENT VALUE: ${fmtINR(s.mmMarketValue || 0)})</span>
          <button onclick="setMarketCategory('money-market')" class="text-[10px] text-primary hover:underline cursor-pointer">Open Money Market →</button>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 border-b border-outline bg-[#060708] font-mono text-[11px]">
          <div><span class="text-on-surface-variant text-[9px] block">ACTIVE INVESTED COST</span><strong class="text-white">${fmtINR(s.mmPurchaseCost || 0)}</strong></div>
          <div><span class="text-on-surface-variant text-[9px] block">ACCRUED RETURN (ACTIVE)</span><strong class="text-tertiary">${fmtSignedINR(s.mmAccruedInterest || 0)}</strong></div>
          <div><span class="text-on-surface-variant text-[9px] block">UNREALISED VALUE</span><strong class="text-primary">${fmtINR(s.mmMarketValue || 0)}</strong></div>
          <div><span class="text-on-surface-variant text-[9px] block">REALISED MATURITIES (NET P&amp;L)</span><strong class="${(s.mmRealizedPnL || 0) >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(s.mmRealizedPnL || 0)}</strong></div>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left font-mono text-[12px] whitespace-nowrap">
            <thead class="bg-[#15181e] text-[10px] text-on-surface-variant border-b border-outline uppercase">
              <tr>
                <th class="py-2.5 px-3">Instrument</th>
                <th class="py-2.5 px-3">Category</th>
                <th class="py-2.5 px-3 text-right">Principal / Face</th>
                <th class="py-2.5 px-3 text-right">Purchase Price</th>
                <th class="py-2.5 px-3 text-right">Yield %</th>
                <th class="py-2.5 px-3">Start → Maturity</th>
                <th class="py-2.5 px-3 text-right">Accrued Int.</th>
                <th class="py-2.5 px-3 text-right">Exp. Maturity Proceeds</th>
                <th class="py-2.5 px-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${(s.mmPositions || []).length === 0 ? `
                <tr><td colspan="9" class="py-6 text-center text-on-surface-variant">No Money Market holdings. Visit <button onclick="setMarketCategory('money-market')" class="text-primary underline cursor-pointer font-bold">Money Market Desk</button> to invest idle cash in T-Bills, CP, CD, Call Money, or Repo.</td></tr>
              ` : (s.mmPositions || []).map((pos) => `
                <tr onclick="openMoneyMarketDetail('${pos.instrumentId}')" class="hover:bg-[#15181e] cursor-pointer">
                  <td class="py-2.5 px-3 font-bold text-white">${esc(pos.instrumentId)} — ${esc(pos.instrumentName)}</td>
                  <td class="py-2.5 px-3 text-on-surface-variant">${esc(pos.category)}</td>
                  <td class="py-2.5 px-3 text-right text-white">${fmtINR(pos.principal)}</td>
                  <td class="py-2.5 px-3 text-right text-white">${fmtINR(pos.purchasePrice)}</td>
                  <td class="py-2.5 px-3 text-right text-tertiary font-bold">${pos.annualYieldPct.toFixed(2)}%</td>
                  <td class="py-2.5 px-3 text-on-surface-variant">${esc(pos.startDateLabel)} → <strong class="text-white">${esc(pos.maturityDateLabel)}</strong></td>
                  <td class="py-2.5 px-3 text-right text-tertiary font-bold">${pos.status === 'ACTIVE' ? fmtSignedINR(pos.accruedInterest) : 'Settled'}</td>
                  <td class="py-2.5 px-3 text-right text-primary font-bold">${fmtINR(pos.status === 'ACTIVE' ? pos.expectedMaturityProceeds : pos.settledAmount)}</td>
                  <td class="py-2.5 px-3 text-center">${global.BadgeUI ? global.BadgeUI.renderOrderStatus(pos.status, 'xs') : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(pos.status)}</span>`}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Mutual Funds Holdings Section -->
      <div class="terminal-panel overflow-hidden mt-3">
        <div class="panel-header">
          <span>MUTUAL FUNDS HOLDINGS (${(s.mfHoldings || []).length} • VALUE: ${fmtINR(s.mfMarketValue || 0)})</span>
          <button onclick="setMarketCategory('mutual-funds')" class="text-[10px] text-primary hover:underline cursor-pointer">Open Mutual Funds →</button>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left font-mono text-[12px] whitespace-nowrap">
            <thead class="bg-[#15181e] text-[10px] text-on-surface-variant border-b border-outline uppercase">
              <tr>
                <th class="py-2.5 px-3">Fund</th>
                <th class="py-2.5 px-3 text-right">Units</th>
                <th class="py-2.5 px-3 text-right">Avg Purchase NAV</th>
                <th class="py-2.5 px-3 text-right">Current NAV</th>
                <th class="py-2.5 px-3 text-right">Invested</th>
                <th class="py-2.5 px-3 text-right">Current Value</th>
                <th class="py-2.5 px-3 text-right">Unrealised P&amp;L</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${(s.mfHoldings || []).length === 0 ? `
                <tr><td colspan="7" class="py-6 text-center text-on-surface-variant">No Mutual Fund units held. Visit <button onclick="setMarketCategory('mutual-funds')" class="text-primary underline cursor-pointer font-bold">Mutual Funds Marketplace</button> to subscribe.</td></tr>
              ` : (s.mfHoldings || []).map((h) => `
                <tr onclick="openMutualFundDetail('${h.fundId}')" class="hover:bg-[#15181e] cursor-pointer">
                  <td class="py-2.5 px-3 font-bold text-white">${esc(h.fundId)} — ${esc(h.fundName)}</td>
                  <td class="py-2.5 px-3 text-right text-white font-bold">${Number(h.units).toFixed(4)}</td>
                  <td class="py-2.5 px-3 text-right text-on-surface-variant">₹${Number(h.avgPurchaseNav).toFixed(4)}</td>
                  <td class="py-2.5 px-3 text-right text-white">₹${Number(h.currentNav).toFixed(4)}</td>
                  <td class="py-2.5 px-3 text-right text-white">${fmtINR(h.costBasis)}</td>
                  <td class="py-2.5 px-3 text-right text-primary font-bold">${fmtINR(h.marketValue)}</td>
                  <td class="py-2.5 px-3 text-right font-bold ${h.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(h.unrealizedPnL)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderDashboardDynamic() {
    if (global.DashboardUI && document.getElementById('dashboard-dynamic-root')) {
      global.DashboardUI.renderDashboardView();
      return;
    }
    const s = getPortfolioSummary();
    const elTotal = document.getElementById('dash-total-value');
    const elTotalPnl = document.getElementById('dash-total-pnl');
    const elInvested = document.getElementById('dash-invested-value');
    const elInvestedRet = document.getElementById('dash-invested-ret');
    const elCash = document.getElementById('dash-cash-value');
    const elCashPct = document.getElementById('dash-cash-pct');
    const elRealized = document.getElementById('dash-realized-pnl');
    const elUnrealized = document.getElementById('dash-unrealized-pnl');

    if (elTotal) elTotal.textContent = fmtINR(s.totalPortfolioValue);
    if (elTotalPnl) {
      elTotalPnl.textContent = `${fmtSignedINR(s.totalPnL)} (${fmtSignedPct(s.returnPct)})`;
      elTotalPnl.className = `${s.totalPnL >= 0 ? 'text-tertiary' : 'text-error'} font-bold`;
    }
    if (elInvested) elInvested.textContent = fmtINR(s.investedValue);
    if (elInvestedRet) {
      elInvestedRet.textContent = `Mkt Value: ${fmtINR(s.holdingsMarketValue)}`;
    }
    if (elCash) elCash.textContent = fmtINR(s.availableCash);
    if (elCashPct) elCashPct.textContent = `${s.cashAllocationPct.toFixed(1)}% of Portfolio`;
    if (elRealized) {
      elRealized.textContent = fmtSignedINR(s.realizedPnL);
      elRealized.className = `${s.realizedPnL >= 0 ? 'text-tertiary' : 'text-error'} font-bold`;
    }
    if (elUnrealized) {
      elUnrealized.textContent = fmtSignedINR(s.unrealizedPnL);
      elUnrealized.className = `${s.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error'} font-bold`;
    }

    // Active holdings ledger on dashboard
    const tbody = document.getElementById('dash-holdings-tbody');
    if (tbody) {
      if (s.holdings.length === 0) {
        tbody.innerHTML = `<tr><td colspan="8" class="py-6 text-center text-on-surface-variant">No open equity holdings. <button onclick="openEquityMarket()" class="text-primary underline font-bold cursor-pointer">Open Equity Market →</button></td></tr>`;
      } else {
        tbody.innerHTML = s.holdings.map((h) => {
          const isComm = h.assetType === 'COMMODITY';
          const clickFn = `openAssetDetail('${h.ticker}')`;
          return `
          <tr onclick="${clickFn}" class="hover:bg-[#15181e] transition-colors cursor-pointer">
            <td class="py-2.5 px-4 font-bold text-white">${esc(h.ticker)}</td>
            <td class="py-2.5 px-4 text-on-surface-variant text-[11px]">${esc(h.sector)}</td>
            <td class="py-2.5 px-4 text-right">${isComm ? `${Number(h.quantity).toFixed(2)} ${esc(h.unitLower)}` : h.quantity}</td>
            <td class="py-2.5 px-4 text-right text-on-surface-variant">${fmtINR(h.avgBuyPrice)}</td>
            <td class="py-2.5 px-4 text-right font-bold text-white">${fmtINR(h.currentPrice)}</td>
            <td class="py-2.5 px-4 text-right font-bold ${h.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(h.unrealizedPnL)}</td>
            <td class="py-2.5 px-4 text-right font-bold ${h.unrealizedPnLPct >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(h.unrealizedPnLPct)}</td>
            <td class="py-2.5 px-4 text-center"><button onclick="event.stopPropagation(); ${clickFn}" class="px-2 py-0.5 bg-primary/20 hover:bg-primary/40 text-primary rounded text-[11px] font-bold cursor-pointer">TRADE</button></td>
          </tr>
        `;
        }).join('');
      }
    }

    // Sector movers on dashboard
    const sectorBox = document.getElementById('dash-sector-movers');
    if (sectorBox) {
      const stocks = getAllStocks();
      const sectorStats = SECTORS.map((sec) => {
        const list = stocks.filter((st) => st.sector === sec);
        const avg = list.reduce((sum, st) => sum + st.pctChange, 0) / Math.max(1, list.length);
        return { sector: sec, avg };
      }).sort((a, b) => b.avg - a.avg).slice(0, 6);

      sectorBox.innerHTML = sectorStats.map((item) => `
        <div onclick="setEquitySector('${item.sector}'); openEquityMarket()" class="flex items-center justify-between py-1.5 border-b border-outline last:border-b-0 cursor-pointer hover:text-primary">
          <span class="text-white font-bold">${esc(item.sector)}</span>
          <span class="font-bold ${item.avg >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(item.avg)}</span>
        </div>
      `).join('');
    }

    // Dashboard Wire Feed
    const wireBox = document.getElementById('dash-wire-feed');
    if (wireBox) {
      wireBox.innerHTML = state.news.slice(0, 4).map((n) => renderNewsCardCompact(n)).join('');
    }
  }

  let lastWatchlistFilterSig = '';
  let prevRenderedView = null;

  function getWatchlistAssetBadge(assetType) {
    const map = {
      EQUITY: { icon: 'candlestick_chart', cls: 'bg-[#00e5ff]/10 border-[#00e5ff]/30 text-[#00e5ff]' },
      COMMODITY: { icon: 'diamond', cls: 'bg-[#ff9800]/10 border-[#ff9800]/30 text-[#ff9800]' },
      ETF: { icon: 'stacked_line_chart', cls: 'bg-[#3b82f6]/10 border-[#3b82f6]/30 text-[#60a5fa]' },
      FOREX: { icon: 'currency_exchange', cls: 'bg-[#a855f7]/10 border-[#a855f7]/30 text-[#c084fc]' },
      BOND: { icon: 'account_balance', cls: 'bg-[#14b8a6]/10 border-[#14b8a6]/30 text-[#2dd4bf]' },
      MUTUAL_FUND: { icon: 'pie_chart', cls: 'bg-[#6366f1]/10 border-[#6366f1]/30 text-[#818cf8]' },
      PROPERTY: { icon: 'apartment', cls: 'bg-[#f59e0b]/10 border-[#f59e0b]/30 text-[#fbbf24]' },
      REIT: { icon: 'domain', cls: 'bg-[#f59e0b]/10 border-[#f59e0b]/30 text-[#fbbf24]' },
      MONEY_MARKET: { icon: 'savings', cls: 'bg-[#00e676]/10 border-[#00e676]/30 text-[#00e676]' },
      CRYPTO: { icon: 'currency_bitcoin', cls: 'bg-[#00e5ff]/10 border-[#00e5ff]/30 text-[#00e5ff]' }
    };
    return map[assetType] || map.EQUITY;
  }

  function buildWatchlistSparklineSvg(inst, isUp, isFlat, animate) {
    const rawHist = inst.history || inst.navHistory || [];
    const pts = rawHist.slice(-24).map((p) => Number(p.close !== undefined ? p.close : p.nav !== undefined ? p.nav : p.price)).filter((n) => Number.isFinite(n));
    if (pts.length < 2) {
      return '<span class="text-[11px] font-num text-on-surface-variant">--</span>';
    }
    const min = Math.min(...pts);
    const max = Math.max(...pts);
    const span = max - min || 1;
    const w = 68;
    const h = 22;
    const coords = pts.map((v, idx) => {
      const x = (idx / (pts.length - 1)) * w;
      const y = h - 3 - ((v - min) / span) * (h - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
    const stroke = isFlat ? '#8b949e' : isUp ? '#22c55e' : '#f87171';
    return `<div class="inline-flex items-center justify-center w-[68px] h-6"><svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" class="overflow-visible"><polyline pathLength="100" class="${animate ? 'wl-spark-draw' : ''}" fill="none" stroke="${stroke}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" points="${coords}"/></svg></div>`;
  }

  function fmtRateRange(inst) {
    return `${Number(inst.dayHigh || inst.currentPrice).toFixed(inst.decimals || 2)} / ${Number(inst.dayLow || inst.currentPrice).toFixed(inst.decimals || 2)}`;
  }

  function renderWatchlistView(opts = {}) {
    const tbody = document.getElementById('watchlist-table-body');
    const countEl = document.getElementById('watchlist-count-label');
    if (!state.watchlistPinned) state.watchlistPinned = {};
    if (!state.watchlistNotes) state.watchlistNotes = {};

    const catFilter = state.ui.watchlistCat || 'ALL';
    const sortBy = state.ui.watchlistSort || 'default';
    const searchQ = (state.ui.watchlistSearch || '').trim().toLowerCase();

    let watched = (state.watchlist || []).map((t) => getInstrument(t)).filter(Boolean);
    if (countEl) countEl.innerHTML = `<span class="font-num">${watched.length}</span> INSTRUMENTS WATCHED`;
    if (!tbody) return;

    if (catFilter !== 'ALL') {
      watched = watched.filter((inst) => {
        if (catFilter === 'REAL_ESTATE') return inst.assetType === 'PROPERTY' || inst.assetType === 'REIT';
        return inst.assetType === catFilter;
      });
    }
    if (searchQ) {
      watched = watched.filter((inst) =>
        (inst.ticker || inst.id || '').toLowerCase().includes(searchQ) ||
        (inst.name || '').toLowerCase().includes(searchQ)
      );
    }

    watched = [...watched].sort((a, b) => {
      const aSym = a.ticker || a.symbol || a.id;
      const bSym = b.ticker || b.symbol || b.id;
      const aPin = state.watchlistPinned[aSym] ? 1 : 0;
      const bPin = state.watchlistPinned[bSym] ? 1 : 0;
      if (sortBy === 'default' && aPin !== bPin) return bPin - aPin;
      if (sortBy === 'return-desc') return (b.pctChange || 0) - (a.pctChange || 0);
      if (sortBy === 'price-desc') return (b.currentPrice || b.currentNav || 0) - (a.currentPrice || a.currentNav || 0);
      if (sortBy === 'volume-desc') return (b.volume || 0) - (a.volume || 0);
      return 0;
    });

    if (watched.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" class="py-10 text-center text-on-surface-variant text-[12px]">No watched instruments match your filter. Browse Markets to add instruments.</td></tr>';
      lastWatchlistFilterSig = '';
      return;
    }

    const filterSig = `${catFilter}|${sortBy}|${searchQ}|${watched.length}`;
    const shouldAnimate = Boolean(opts.animate || filterSig !== lastWatchlistFilterSig);
    lastWatchlistFilterSig = filterSig;

    const summary = getPortfolioSummary();

    tbody.innerHTML = watched.map((inst, idx) => {
      const sym = inst.ticker || inst.symbol || inst.id;
      const isPinned = Boolean(state.watchlistPinned[sym]);
      const isSelected = state.ui.watchlistSelectedSym === sym;
      const note = state.watchlistNotes[sym] || '';
      const isFx = inst.assetType === 'FOREX';
      const isMm = inst.assetType === 'MONEY_MARKET';
      const isMf = inst.assetType === 'MUTUAL_FUND';
      const isCrypto = inst.assetType === 'CRYPTO';
      const curPrice = isMf ? inst.currentNav : inst.currentPrice;
      const openPrice = isMf ? inst.initialNav : (inst.openingPrice || inst.previousClose || curPrice);
      const eventPct = openPrice > 0 ? ((curPrice - openPrice) / openPrice) * 100 : (inst.pctChange || 0);
      const isUp = eventPct > 0;
      const isFlat = Math.abs(eventPct) < 0.005;
      const priceDecimals = isMf ? 4 : isCrypto ? (inst.priceDecimals !== undefined ? inst.priceDecimals : 2) : 2;

      const priceDisplay = isFx
        ? `${inst.quoteCurrency === 'INR' ? '₹' : inst.quoteCurrency === 'USD' ? '$' : '¥'}${Number(curPrice).toFixed(inst.decimals || 4)}`
        : isMm
          ? `${Number(inst.annualYieldPct || 0).toFixed(2)}% p.a.`
          : fmtINR(curPrice, priceDecimals);

      let contextHtml = `<span class="font-num">${fmtINR(inst.dayHigh || curPrice)} / ${fmtINR(inst.dayLow || curPrice)}</span>`;
      if (inst.assetType === 'BOND') contextHtml = `YTM <span class="font-num">${Number(inst.ytmPct || 0).toFixed(2)}%</span> • <span class="font-num">${esc(inst.maturityLabel || '')}</span>`;
      else if (isFx) contextHtml = `Spr <span class="font-num">${(inst.spread || 0).toFixed(inst.decimals || 4)}</span> • <span class="font-num">${fmtRateRange(inst)}</span>`;
      else if (inst.assetType === 'PROPERTY') contextHtml = `${esc(inst.city || '')} • ${esc(inst.category || '')}`;
      else if (isMm) contextHtml = `<span class="font-num">${inst.maturityDays}D</span> • ${esc(inst.riskLevel || '')}`;
      else if (isMf) contextHtml = `${esc(inst.riskLevel || '')} • Exp <span class="font-num">${Number(inst.expenseRatioPct || 0).toFixed(2)}%</span>`;
      else if (isCrypto) contextHtml = `Spr <span class="font-num">${Number(inst.spread || 0).toFixed(inst.priceDecimals || 2)}</span> • <span class="font-num">${fmtINR(inst.dayHigh || curPrice, priceDecimals)} / ${fmtINR(inst.dayLow || curPrice, priceDecimals)}</span>`;

      const hasSellable = summary.holdings.some((h) => h.ticker === sym && h.quantity > 0) ||
        (isMf && state.portfolio.mfHoldings && state.portfolio.mfHoldings[sym]);

      const symIsNum = /\d/.test(String(sym));
      const badge = getWatchlistAssetBadge(inst.assetType || 'EQUITY');
      const chgVariant = isFlat ? 'neutral' : isUp ? 'success' : 'error';
      const animAttr = shouldAnimate ? ` style="animation-delay: ${Math.min(idx, 12) * 35}ms;"` : '';
      const rowBgCls = isSelected
        ? 'bg-[#1b2028]/55'
        : 'hover:bg-[#151a22]/75';

      return `
        <tr onclick="selectWatchlistInstrument('${sym}')"${animAttr} class="group transition-all duration-200 cursor-pointer ${rowBgCls} ${shouldAnimate ? 'wl-row-animate' : ''}">
          <td class="py-3.5 pl-6 pr-3">
            <div class="flex items-center gap-3">
              <button onclick="event.stopPropagation(); toggleWatchlistPin('${sym}')" title="Pin to top" class="text-[13px] cursor-pointer shrink-0 transition-colors ${isPinned ? 'text-secondary' : 'text-on-surface-variant/60 group-hover:text-on-surface-variant hover:text-white'}">${isPinned ? '★' : '☆'}</button>
              ${assetLogo({ symbol: sym, name: inst.name, assetType: inst.assetType || 'EQUITY', size: 30, src: inst.imageSvg }) || `<div class="w-8 h-8 rounded-full border flex items-center justify-center shrink-0 ${badge.cls}"><span class="material-symbols-outlined text-[16px]">${badge.icon}</span></div>`}
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <span class="font-medium text-[#e6edf3] text-[13px] truncate group-hover:text-white transition-colors">${esc(inst.name)}</span>
                  ${note ? (global.BadgeUI ? global.BadgeUI.render({ label: 'Note', variant: 'info', size: 'xs', title: note }) : `<span title="${esc(note)}" class="bs-badge bs-badge--xs bs-badge--info">Note</span>`) : ''}
                </div>
                <div class="text-[11px] text-[#8b949e]/75 ${symIsNum ? 'font-num' : ''}">${esc(sym)}</div>
              </div>
            </div>
          </td>
          <td class="py-3.5 px-3">
            ${global.BadgeUI ? global.BadgeUI.render({ label: inst.assetType || 'EQUITY', variant: 'neutral', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(inst.assetType || 'EQUITY')}</span>`}
          </td>
          <td class="py-3.5 px-3 text-center">${buildWatchlistSparklineSvg(inst, isUp, isFlat, shouldAnimate)}</td>
          <td class="py-3.5 px-3 font-num text-right font-semibold text-[13px] text-[#e6edf3]">${priceDisplay}</td>
          <td class="py-3.5 px-3 text-right">
            ${global.BadgeUI ? global.BadgeUI.render({ label: fmtSignedPct(eventPct), variant: chgVariant, size: 'xs', mono: true }) : `<span class="bs-badge bs-badge--xs bs-badge--${chgVariant} font-num">${fmtSignedPct(eventPct)}</span>`}
          </td>
          <td class="py-3.5 px-3 text-right text-[#8b949e]/85 text-[11px]">${contextHtml}</td>
          <td class="py-3.5 px-3 font-num text-right font-semibold text-[#e6edf3]/90">${isCrypto ? `${Number(inst.volume || 0).toFixed(inst.qtyDecimals || 4)} ${esc(inst.symbol)}` : fmtVol(inst.volume || 0)}</td>
          <td class="py-3.5 pl-3 pr-6 text-center">
            <div class="inline-flex items-center gap-1.5">
              <button onclick="event.stopPropagation(); openAssetDetail('${sym}')" class="px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 font-semibold text-[11px] transition-colors cursor-pointer">BUY</button>
              ${hasSellable ? `<button onclick="event.stopPropagation(); openAssetDetail('${sym}')" class="px-2.5 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 font-semibold text-[11px] transition-colors cursor-pointer">SELL</button>` : ''}
              <button onclick="event.stopPropagation(); toggleWatchlist('${sym}')" title="Remove from Watchlist" class="w-7 h-7 inline-flex items-center justify-center rounded-lg bg-[#15181e] hover:bg-red-500/15 border border-[#252b36] hover:border-red-500/40 text-on-surface-variant hover:text-red-400 text-[11px] transition-colors cursor-pointer">✕</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  global.setWatchlistSearch = function (q) {
    state.ui.watchlistSearch = q;
    renderWatchlistView({ animate: true });
  };
  global.setWatchlistCategory = function (cat) {
    state.ui.watchlistCat = cat;
    renderWatchlistView({ animate: true });
  };
  global.setWatchlistSort = function (sort) {
    state.ui.watchlistSort = sort;
    renderWatchlistView({ animate: true });
  };
  global.toggleWatchlistPin = function (sym) {
    if (!state.watchlistPinned) state.watchlistPinned = {};
    state.watchlistPinned[sym] = !state.watchlistPinned[sym];
    renderWatchlistView({ animate: false });
  };
  global.selectWatchlistInstrument = function (sym) {
    state.ui.watchlistSelectedSym = sym;
    openAssetDetail(sym);
  };

  function renderOrdersView() {
    const tbody = document.getElementById('orders-table-body');
    if (!tbody) return;

    const tab = state.ui.ordersTab || 'OPEN';
    document.querySelectorAll('.orders-tab-btn').forEach((btn) => {
      const active = btn.getAttribute('data-tab') === tab;
      btn.className = active
        ? 'orders-tab-btn px-2.5 py-1 bg-primary text-black font-bold rounded cursor-pointer'
        : 'orders-tab-btn px-2.5 py-1 bg-[#15181e] text-on-surface-variant hover:text-white rounded cursor-pointer';
    });

    const list = tab === 'OPEN'
      ? state.openOrders
      : state.orderHistory.filter((o) => o.status === tab);

    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" class="text-center py-8 text-on-surface-variant text-[12px]">NO ${esc(tab)} ORDERS</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map((o) => `
      <tr class="border-b border-[#21262d] hover:bg-[#15181e] text-[12px]">
        <td class="py-2.5 px-4 font-num text-[#00e5ff] font-bold">${esc(o.id)}</td>
        <td class="py-2.5 px-4 font-num text-on-surface-variant">${esc(o.time)}</td>
        <td class="py-2.5 px-4 font-bold text-white cursor-pointer hover:text-primary" onclick="openAssetDetail('${o.ticker}')">
          <div class="flex items-center gap-2">
            ${assetLogo({ symbol: o.ticker, name: o.name || o.ticker, assetType: o.assetType, size: 20 })}
            <span>${esc(o.ticker)}</span>
          </div>
        </td>
        <td class="py-2.5 px-4">${global.BadgeUI ? global.BadgeUI.renderTransactionType(o.side, false, 'xs') : `<span class="bs-badge bs-badge--xs ${o.side === 'BUY' ? 'bs-badge--info' : 'bs-badge--error'}">${esc(o.side)}</span>`}</td>
        <td class="py-2.5 px-4 text-on-surface-variant">${esc(o.orderType)}</td>
        <td class="py-2.5 px-4 font-num text-right">${fmtINR(o.filledPrice || o.price, o.assetType === 'CRYPTO' ? 2 : 2)}</td>
        <td class="py-2.5 px-4 font-num text-right">${o.assetType === 'CRYPTO' ? (Number(o.quantity).toFixed(4).replace(/\.?0+$/, '') || '0') : o.quantity}</td>
        <td class="py-2.5 px-4 text-center">
          ${o.status === 'OPEN'
            ? `<button onclick="cancelMarketOrder('${o.id}')" class="px-2.5 py-0.5 bg-[#241215] hover:bg-[#32181c] border border-[#4a2228] text-[#df838d] rounded-full text-[11px] font-medium transition-colors cursor-pointer">Cancel</button>`
            : (global.BadgeUI ? global.BadgeUI.renderOrderStatus(o.status, 'xs') : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(o.status)}</span>`)
          }
        </td>
      </tr>
    `).join('');
  }

  function renderTransactionsView() {
    if (global.TransactionsUI) {
      global.TransactionsUI.renderTransactionsView();
      return;
    }
    const tbody = document.getElementById('transactions-table-body');
    if (!tbody) return;

    if (state.transactions.length === 0) {
      tbody.innerHTML = `<tr><td colspan="9" class="text-center py-8 text-on-surface-variant text-[12px]">NO EXECUTED TRANSACTIONS YET</td></tr>`;
      return;
    }

    tbody.innerHTML = state.transactions.map((t) => {
      const isComm = t.assetType === 'COMMODITY';
      const isIncome = t.type === 'PROPERTY_RENTAL_INCOME' || t.type === 'REIT_DISTRIBUTION' || t.type === 'BOND_COUPON' || t.type === 'FD_MATURITY' || t.type === 'FD_PREMATURE_WITHDRAWAL' || t.type === 'BOND_MATURITY' || t.type === 'BOND_CALL_REDEMPTION';
      const openFn = (t.assetType === 'FD') ? `setMarketCategory('bonds')` : `openAssetDetail('${t.ticker}')`;
      const qtyTxt = isComm ? `<span class="font-num">${Number(t.quantity).toFixed(2)}</span> ${esc((t.unit || '').toLowerCase())}` : `<span class="font-num">${t.quantity}</span>`;
      const badgeLabel = t.type || t.side || 'FILL';
      const typeBadgeHtml = global.BadgeUI
        ? global.BadgeUI.renderTransactionType(badgeLabel, isIncome, 'xs')
        : `<span class="bs-badge bs-badge--xs ${isIncome || t.side === 'BUY' || t.side === 'DEPOSIT' ? 'bs-badge--info' : 'bs-badge--error'}">${esc(badgeLabel)}</span>`;
      const statusBadgeHtml = global.BadgeUI
        ? global.BadgeUI.renderOrderStatus(t.status || 'CREDITED', 'xs')
        : `<span class="bs-badge bs-badge--xs bs-badge--success">${esc(t.status || 'CREDITED')}</span>`;
      const amtVal = (t.type === 'PROPERTY_RENTAL_INCOME' || t.type === 'REIT_DISTRIBUTION') ? t.netCashChange : t.totalAmount;
      const feeVal = typeof t.totalFee === 'number' ? t.totalFee : (t.fee || 0);
      return `
      <tr class="border-b border-[#21262d] hover:bg-[#15181e] text-[12px]">
        <td class="py-2.5 px-4 font-num text-[#00e5ff] font-bold">${esc(t.id)}</td>
        <td class="py-2.5 px-4 font-num text-on-surface-variant">${t.time ? esc(t.time) : fmtTime(t.timestamp)}</td>
        <td class="py-2.5 px-4 font-bold text-white cursor-pointer hover:text-primary" onclick="${openFn}">${esc(t.ticker)}</td>
        <td class="py-2.5 px-4">${typeBadgeHtml}</td>
        <td class="py-2.5 px-4 font-num text-right">${fmtINR(t.price)}</td>
        <td class="py-2.5 px-4 text-right">${qtyTxt}</td>
        <td class="py-2.5 px-4 font-num text-right ${isIncome ? 'text-tertiary' : 'text-white'} font-bold">${isIncome ? '+' : ''}${fmtINR(amtVal)}</td>
        <td class="py-2.5 px-4 font-num text-right text-secondary">${fmtINR(feeVal)}</td>
        <td class="py-2.5 px-4 text-center">${statusBadgeHtml}</td>
      </tr>
    `;
    }).join('');
  }

  function renderNewsView() {
    if (global.NewsIntelligenceUI) {
      global.NewsIntelligenceUI.renderNewsView();
      return;
    }
    const listBox = document.getElementById('news-feed-dynamic-list');
    if (!listBox) return;

    const filter = state.ui.newsFilter || 'ALL';
    document.querySelectorAll('.news-filter-btn').forEach((btn) => {
      const active = btn.getAttribute('data-filter') === filter;
      btn.className = active
        ? 'news-filter-btn px-2.5 py-0.5 bg-primary text-black font-bold rounded cursor-pointer'
        : 'news-filter-btn px-2.5 py-0.5 bg-[#15181e] text-on-surface-variant hover:text-white rounded cursor-pointer';
    });

    const filtered = filter === 'ALL'
      ? state.news
      : state.news.filter((n) => (n.category || '').toUpperCase().includes(filter) || (n.severity || '').toUpperCase() === filter);

    if (filtered.length === 0) {
      listBox.innerHTML = `<div class="py-8 text-center text-on-surface-variant text-[12px]">No market announcements in this category yet.</div>`;
      return;
    }

    listBox.innerHTML = filtered.map((n) => `
      <div class="pt-4 first:pt-0">
        <div class="flex items-center flex-wrap gap-2.5 text-[11px] mb-1.5">
          <span class="font-num text-primary font-bold">${fmtTime(n.timestamp)}</span>
          ${global.BadgeUI ? global.BadgeUI.renderSeverityBadge(n.severity, 'xs') : `<span class="bs-badge bs-badge--xs bs-badge--info">${esc(n.severity)}</span>`}
          <span class="text-on-surface-variant">${esc(n.category)}</span>
          ${n.displayImpact ? `<span class="ml-auto text-secondary font-bold">IMPACT: <span class="font-num">${esc(n.displayImpact)}</span></span>` : ''}
        </div>
        <h3 class="text-[14px] font-bold text-white mb-1">${esc(n.headline)}</h3>
        <p class="text-[13px] text-on-surface-variant leading-relaxed">${esc(n.description)}</p>
        <div class="flex flex-wrap items-center gap-2 mt-2 text-[10px]">
          ${(n.affectedSectors || []).map((sec) => `<span class="px-2 py-0.5 bg-[#15181e] border border-outline rounded text-on-surface-variant">${esc(sec)}</span>`).join('')}
          ${(n.affectedStocks || []).map((t) => `<button onclick="openAssetDetail('${t}')" class="px-2 py-0.5 bg-primary/10 hover:bg-primary/25 border border-primary/40 rounded text-primary font-bold cursor-pointer">${esc(t)}</button>`).join('')}
        </div>
      </div>
    `).join('');
  }

  function syncTradeTerminalView() {
    const stock = getStock(state.ui.selectedTicker) || getAllStocks()[0];
    if (!stock) return;

    const titleEl = document.getElementById('trade-active-ticker-title');
    const subEl = document.getElementById('trade-active-sector');
    const priceEl = document.getElementById('trade-active-price');
    const chgEl = document.getElementById('trade-active-change');
    const highEl = document.getElementById('trade-active-high');
    const lowEl = document.getElementById('trade-active-low');
    const volEl = document.getElementById('trade-active-vol');
    const selectEl = document.getElementById('trade-order-symbol');
    const cashEl = document.getElementById('trade-available-cash');
    const feeEl = document.getElementById('trade-est-fee');

    if (titleEl) titleEl.textContent = stock.ticker;
    if (subEl) subEl.textContent = `${stock.name} • ${stock.sector.toUpperCase()}`;
    if (priceEl) priceEl.textContent = fmtINR(stock.currentPrice);
    if (chgEl) {
      chgEl.textContent = `${fmtSignedINR(stock.absChange)} (${fmtSignedPct(stock.pctChange)})`;
      chgEl.className = `font-bold text-[12px] ${stock.absChange >= 0 ? 'text-tertiary' : 'text-error'}`;
    }
    if (highEl) highEl.textContent = fmtINR(stock.dayHigh);
    if (lowEl) lowEl.textContent = fmtINR(stock.dayLow);
    if (volEl) volEl.textContent = fmtVol(stock.volume);

    if (selectEl) {
      const currentVal = selectEl.value;
      selectEl.innerHTML = getAllStocks().map((s) =>
        `<option value="${s.ticker}" ${s.ticker === stock.ticker ? 'selected' : ''}>${s.ticker} (${fmtINR(s.currentPrice)})</option>`
      ).join('');
      if (currentVal && getStock(currentVal)) selectEl.value = stock.ticker;
    }

    const summary = getPortfolioSummary();
    if (cashEl) cashEl.textContent = fmtINR(summary.availableCash);
    const qtyInput = document.getElementById('trade-order-qty');
    const qty = qtyInput ? Number(qtyInput.value || 0) : 0;
    if (feeEl) feeEl.textContent = fmtINR(qty * stock.currentPrice * SIMULATION_CONFIG.transactionFeeRate);

    // Sync open positions table inside Trade Terminal
    const posTbody = document.getElementById('trade-positions-tbody');
    const totalUnrealEl = document.getElementById('trade-total-unrealized');
    if (totalUnrealEl) {
      totalUnrealEl.innerHTML = `TOTAL UNREALIZED P&amp;L: <span class="font-num">${fmtSignedINR(summary.unrealizedPnL)}</span>`;
      totalUnrealEl.className = `font-bold ${summary.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error'}`;
    }
    if (posTbody) {
      if (summary.holdings.length === 0) {
        posTbody.innerHTML = `<tr><td colspan="7" class="py-4 text-center text-on-surface-variant">No active holdings. Buy shares from the Order Entry panel or Equity Market.</td></tr>`;
      } else {
        posTbody.innerHTML = summary.holdings.map((h) => `
          <tr onclick="openStockDetail('${h.ticker}')" class="hover:bg-[#15181e] cursor-pointer">
            <td class="py-1.5 px-3 font-bold text-white">${esc(h.ticker)}</td>
            <td class="py-1.5 px-3 text-tertiary font-bold">LONG</td>
            <td class="py-1.5 px-3 text-right">${h.quantity}</td>
            <td class="py-1.5 px-3 text-right text-on-surface-variant">${fmtINR(h.avgBuyPrice)}</td>
            <td class="py-1.5 px-3 text-right font-bold text-white">${fmtINR(h.currentPrice)}</td>
            <td class="py-1.5 px-3 text-right font-bold ${h.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(h.unrealizedPnL)} (${fmtSignedPct(h.unrealizedPnLPct)})</td>
            <td class="py-1.5 px-3 text-center"><button onclick="event.stopPropagation(); openStockDetail('${h.ticker}')" class="px-2 py-0.5 bg-primary/20 text-primary rounded text-[10px] font-bold cursor-pointer">VIEW</button></td>
          </tr>
        `).join('');
      }
    }

    if (global.APP_STATE && global.APP_STATE.candlestickChartInstance) {
      global.APP_STATE.candlestickChartInstance.setTicker(stock.ticker);
    }
  }

  function renderSimulationRulesView() {
    const statusEl = document.getElementById('rules-market-status');
    const roundEl = document.getElementById('rules-round-info');
    if (statusEl) {
      const meta = getStatusMeta(state.marketStatus);
      statusEl.className = meta.badgeClass;
      const markerHtml = meta.dot
        ? '<span class="bs-badge-dot" aria-hidden="true"></span>'
        : (meta.icon ? `<span class="material-symbols-outlined bs-badge-icon" aria-hidden="true">${esc(meta.icon)}</span>` : '');
      statusEl.innerHTML = `${markerHtml}<span>${esc(meta.label)}</span>`;
    }
    if (roundEl) {
      roundEl.innerHTML = `${esc(state.roundLabel)} • DAY <span class="font-num">${esc(state.dayCounter)}</span> • TICK <span class="font-num">#${state.tickCount}</span>`;
    }
  }

  // =========================================================================
  // GLOBAL UI ACTIONS
  // =========================================================================
  global.setMarketCategory = function (categoryId) {
    state.ui.activeMarketCategory = categoryId || null;
    if (global.navigateTo) {
      global.navigateTo(categoryId ? `markets/${categoryId}` : 'markets');
    } else {
      renderMarketsView();
    }
  };

  global.openEquityMarket = function () {
    state.ui.activeMarketCategory = 'equity';
    if (global.navigateTo) {
      global.navigateTo('markets/equity');
    }
  };

  global.openAssetDetail = function (symbol) {
    const inst = getInstrument(String(symbol || '').toUpperCase());
    if (!inst) return;
    if (inst.assetType === 'COMMODITY' && global.openCommodityDetail) {
      global.openCommodityDetail(inst.symbol || inst.ticker);
    } else if (inst.assetType === 'PROPERTY') {
      global.openPropertyDetail(inst.id || inst.ticker);
    } else if (inst.assetType === 'REIT') {
      global.openReitDetail(inst.id || inst.ticker);
    } else if (inst.assetType === 'BOND') {
      global.openBondDetail(inst.id || inst.ticker);
    } else if (inst.assetType === 'FOREX') {
      global.openForexDetail(inst.id || inst.ticker);
    } else if (inst.assetType === 'MONEY_MARKET' && global.openMoneyMarketDetail) {
      global.openMoneyMarketDetail(inst.id || inst.ticker);
    } else if (inst.assetType === 'MUTUAL_FUND' && global.openMutualFundDetail) {
      global.openMutualFundDetail(inst.id || inst.ticker);
    } else if (inst.assetType === 'ETF' && global.openEtfDetail) {
      global.openEtfDetail(inst.id || inst.ticker);
    } else if (inst.assetType === 'CRYPTO' && global.openCryptoTerminal) {
      global.openCryptoTerminal(inst.symbol || inst.ticker);
    } else {
      global.openStockDetail(inst.ticker);
    }
  };

  global.openForexDetail = function (pairId) {
    const pair = typeof getForexPair === 'function' ? getForexPair(pairId) : null;
    if (!pair) return;
    state.ui.selectedForexPair = pair.id;
    state.ui.forexDetailTab = state.ui.forexDetailTab || 'overview';
    tradeFormState.limitPrice = pair.currentPrice.toFixed(pair.decimals || 4);
    if (global.navigateTo) global.navigateTo('forex-detail');
  };

  global.openBondDetail = function (bondId) {
    const bond = typeof getBond === 'function' ? getBond(bondId) : null;
    if (!bond) return;
    state.ui.selectedBond = bond.id;
    state.ui.bondDetailTab = state.ui.bondDetailTab || 'overview';
    tradeFormState.limitPrice = bond.currentPrice.toFixed(2);
    if (global.navigateTo) global.navigateTo('bond-detail');
  };

  global.openPropertyDetail = function (propId) {
    const prop = typeof getProperty === 'function' ? getProperty(propId) : null;
    if (!prop) return;
    state.ui.selectedProperty = prop.id;
    state.ui.propertyDetailTab = state.ui.propertyDetailTab || 'overview';
    tradeFormState.limitPrice = prop.currentPrice.toFixed(2);
    if (global.navigateTo) global.navigateTo('property-detail');
  };

  global.openReitDetail = function (reitId) {
    const reit = typeof getReit === 'function' ? getReit(reitId) : null;
    if (!reit) return;
    state.ui.selectedReit = reit.id;
    state.ui.reitDetailTab = state.ui.reitDetailTab || 'overview';
    tradeFormState.limitPrice = reit.currentPrice.toFixed(2);
    if (global.navigateTo) global.navigateTo('reit-detail');
  };

  global.openStockDetail = function (ticker) {
    const stock = getStock(String(ticker || '').toUpperCase());
    if (!stock) return;
    const isNewStock = state.ui.selectedTicker !== stock.ticker;
    state.ui.selectedTicker = stock.ticker;
    tradeFormState.limitPrice = stock.currentPrice.toFixed(2);
    if (global.StockDetailUI && (isNewStock || state.ui.activeView !== 'stock-detail')) {
      global.StockDetailUI.detailState.activeTab = 'overview';
      global.StockDetailUI.detailState.drawerOpen = false;
    }
    if (global.navigateTo) {
      global.navigateTo('stock-detail');
    }
  };

  global.setEquitySector = function (sector) {
    state.ui.equitySector = sector;
    renderMarketsView();
  };

  global.setEquityViewMode = function (mode) {
    state.ui.equityViewMode = mode === 'table' ? 'table' : 'cards';
    renderMarketsView();
  };

  global.setEquitySearch = function (query) {
    state.ui.equitySearch = query;
    renderMarketsView();
    const inp = document.getElementById('equity-search-input');
    if (inp) {
      inp.focus();
      const len = inp.value.length;
      inp.setSelectionRange(len, len);
    }
  };

  global.setEquityMoverFilter = function (filter) {
    state.ui.equityMoverFilter = filter;
    renderMarketsView();
  };

  global.setEquitySort = function (field) {
    if (state.ui.equitySortBy === field && field !== 'default') {
      state.ui.equitySortDir = state.ui.equitySortDir === 'desc' ? 'asc' : 'desc';
    } else {
      state.ui.equitySortBy = field;
      state.ui.equitySortDir = 'desc';
    }
    renderMarketsView();
  };

  global.setIndexChartTarget = function (indexId) {
    state.ui.indexChartTarget = indexId;
    renderMarketsView();
  };

  global.setStockChartType = function (type) {
    state.ui.chartType = type;
    if (stockDetailChart) stockDetailChart.setChartType(type);
    renderStockDetailView();
  };

  global.setStockChartTimeframe = function (tf) {
    state.ui.chartTimeframe = tf;
    if (stockDetailChart) stockDetailChart.setTimeframe(tf);
    renderStockDetailView();
  };

  global.setTradeFormSide = function (side) {
    tradeFormState.side = side;
    renderStockDetailView();
  };

  global.setTradeFormOrderType = function (orderType) {
    tradeFormState.orderType = orderType;
    const stock = getStock(state.ui.selectedTicker);
    if (orderType === 'LIMIT' && stock && !tradeFormState.limitPrice) {
      tradeFormState.limitPrice = stock.currentPrice.toFixed(2);
    }
    renderStockDetailView();
  };

  global.updateTradeFormQty = function (val) {
    tradeFormState.quantity = val;
    refreshTradeBreakdownOnly(state.ui.selectedTicker);
  };

  global.updateTradeFormLimit = function (val) {
    tradeFormState.limitPrice = val;
    refreshTradeBreakdownOnly(state.ui.selectedTicker);
  };

  global.setTradeQtyPreset = function (fraction, ticker) {
    const stock = getStock(ticker);
    const summary = getPortfolioSummary();
    if (!stock) return;
    const refPrice = tradeFormState.orderType === 'LIMIT' && Number(tradeFormState.limitPrice) > 0
      ? Number(tradeFormState.limitPrice)
      : stock.currentPrice;
    const maxShares = Math.floor((summary.freeCash * fraction) / (refPrice * (1 + SIMULATION_CONFIG.transactionFeeRate)));
    tradeFormState.quantity = Math.max(1, maxShares);
    const inp = document.getElementById('stock-trade-qty-input');
    if (inp) inp.value = tradeFormState.quantity;
    refreshTradeBreakdownOnly(ticker);
  };

  global.setTradeSellPreset = function (fraction, ticker) {
    const holding = getHoldingForTicker(ticker);
    const locked = global.TradingEngine.getLockedShares(ticker);
    const avail = Math.max(0, (holding ? holding.quantity : 0) - locked);
    tradeFormState.quantity = Math.max(1, Math.floor(avail * fraction));
    const inp = document.getElementById('stock-trade-qty-input');
    if (inp) inp.value = tradeFormState.quantity;
    refreshTradeBreakdownOnly(ticker);
  };

  global.toggleWatchlist = function (ticker) {
    const idx = state.watchlist.indexOf(ticker);
    if (idx === -1) {
      state.watchlist.push(ticker);
      if (global.showToast) global.showToast(`${ticker} added to watchlist.`, 'success');
    } else {
      state.watchlist.splice(idx, 1);
      if (global.showToast) global.showToast(`${ticker} removed from watchlist.`, 'info');
    }
    notify('WATCHLIST_UPDATED');
  };

  global.setOrdersTab = function (tab) {
    state.ui.ordersTab = tab;
    renderOrdersView();
  };

  global.cancelMarketOrder = function (orderId) {
    const ord = cancelOrder(orderId);
    if (ord && global.showToast) {
      global.showToast(`Order ${ord.id} (${ord.side} ${ord.ticker}) cancelled.`, 'warning');
    }
  };

  global.setNewsFilter = function (filter) {
    state.ui.newsFilter = filter;
    renderNewsView();
  };

  global.requestMoneyMarketConfirmation = function (instId) {
    if (!global.MoneyMarketEngine || !global.MoneyMarketUI) return;
    const form = global.MoneyMarketUI.getMmFormState();
    const preview = global.MoneyMarketEngine.previewMoneyMarketPurchase({
      instrumentId: instId,
      amount: form.amount,
      inputMode: form.inputMode
    });
    if (!preview.valid) {
      if (global.showToast) global.showToast(preview.error, 'error');
      return;
    }
    const inst = preview.instrument;
    const q = preview.quote;
    pendingConfirmOrder = {
      assetType: 'MONEY_MARKET',
      instrumentId: inst.id,
      amount: form.amount,
      inputMode: form.inputMode
    };

    const modal = document.getElementById('order-confirm-modal');
    const body = document.getElementById('order-confirm-body');
    const confirmBtn = document.getElementById('order-confirm-execute-btn');
    if (!modal || !body || !confirmBtn) return;

    const isDisc = inst.pricingConvention === 'DISCOUNTED';
    body.innerHTML = `
      <div class="flex items-center justify-between pb-2 border-b border-outline">
        <div>
          <div class="text-[15px] font-bold text-white">${esc(inst.id)} — ${esc(inst.name)}</div>
          <div class="text-[11px] text-on-surface-variant">${esc(inst.category)} • ${esc(inst.issuerProfile)} • ${inst.maturityDays}D Maturity</div>
        </div>
        ${global.BadgeUI ? global.BadgeUI.render({ label: 'MM Buy', variant: 'success', size: 'sm' }) : '<span class="bs-badge bs-badge--sm bs-badge--success">MM Buy</span>'}
      </div>
      <div class="space-y-1.5 text-[12px] pt-2">
        <div class="flex justify-between"><span class="text-on-surface-variant">Annualised Yield:</span><span class="font-num text-tertiary font-bold">${inst.annualYieldPct.toFixed(2)}% (<span class="font-num">365D</span> basis)</span></div>
        <div class="flex justify-between"><span class="text-on-surface-variant">Maturity Date:</span><span class="font-num text-white">${esc(preview.maturityDateLabel)} (${inst.maturityDays} days)</span></div>
        <div class="flex justify-between"><span class="text-on-surface-variant">${isDisc ? 'Purchase Price (Discounted):' : 'Invested Principal:'}</span><span class="font-num text-white">${fmtINR(q.purchaseCost)}</span></div>
        ${isDisc ? `<div class="flex justify-between"><span class="text-on-surface-variant">Face Value at Maturity:</span><span class="font-num text-white font-bold">${fmtINR(q.faceValue)}</span></div>` : ''}
        <div class="flex justify-between"><span class="text-on-surface-variant">${isDisc ? 'Expected Discount Gain:' : 'Expected Simple Interest:'}</span><span class="font-num text-tertiary font-bold">+${fmtINR(q.expectedReturn)}</span></div>
        <div class="flex justify-between"><span class="text-on-surface-variant">Transaction Fee (<span class="font-num">0.1%</span>):</span><span class="font-num text-secondary">${fmtINR(q.fee)}</span></div>
        <div class="flex justify-between border-t border-outline pt-1.5 font-bold"><span class="text-white">Total Cash Debit:</span><span class="font-num text-primary">${fmtINR(q.totalCashDebit)}</span></div>
        <div class="flex justify-between font-bold"><span class="text-white">Expected Maturity Proceeds:</span><span class="font-num text-tertiary">${fmtINR(q.maturityProceeds)}</span></div>
        <div class="flex justify-between"><span class="text-on-surface-variant">Remaining Cash After:</span><span class="font-num text-white font-bold">${fmtINR(preview.estimatedCashAfter)}</span></div>
      </div>
    `;
    confirmBtn.className = 'flex-1 py-2.5 rounded font-extrabold text-[12px] cursor-pointer bg-tertiary hover:bg-[#00c853] text-black';
    confirmBtn.textContent = 'CONFIRM INVESTMENT';
    modal.classList.remove('hidden');
  };

  global.requestMutualFundConfirmation = function (fundId) {
    if (!global.MutualFundsEngine || !global.MutualFundsUI) return;
    const form = global.MutualFundsUI.getMfFormState();
    const prev = global.MutualFundsEngine.previewMutualFundOrder({
      fundId,
      side: form.side,
      amount: form.amount,
      units: form.units
    });
    if (!prev.valid) {
      if (global.showToast) global.showToast(prev.error, 'error');
      return;
    }
    const fund = prev.fund;
    const isSub = prev.side === 'SUBSCRIBE';
    pendingConfirmOrder = {
      assetType: 'MUTUAL_FUND',
      fundId: fund.id,
      side: prev.side,
      amount: form.amount,
      units: form.units
    };

    const modal = document.getElementById('order-confirm-modal');
    const body = document.getElementById('order-confirm-body');
    const confirmBtn = document.getElementById('order-confirm-execute-btn');
    if (!modal || !body || !confirmBtn) return;

    body.innerHTML = `
      <div class="flex items-center justify-between pb-2 border-b border-outline">
        <div>
          <div class="text-[15px] font-bold text-white">${esc(fund.id)} — ${esc(fund.name)}</div>
          <div class="text-[11px] text-on-surface-variant">${esc(fund.category)} • Next 15-min NAV Dealing Window</div>
        </div>
        ${global.BadgeUI ? global.BadgeUI.render({ label: `MF ${prev.side}`, variant: isSub ? 'success' : 'error', size: 'sm' }) : `<span class="bs-badge bs-badge--sm ${isSub ? 'bs-badge--success' : 'bs-badge--error'}">MF ${esc(prev.side)}</span>`}
      </div>
      <div class="space-y-1.5 text-[12px] pt-2">
        <div class="flex justify-between"><span class="text-on-surface-variant">Applicable NAV (Est.):</span><span class="font-num text-white font-bold">₹${fund.currentNav.toFixed(4)}</span></div>
        <div class="flex justify-between"><span class="text-on-surface-variant">Estimated Units:</span><span class="font-num text-white">${Number(prev.units).toFixed(4)}</span></div>
        <div class="flex justify-between"><span class="text-on-surface-variant">Transaction Fee (<span class="font-num">0.1%</span>):</span><span class="font-num text-secondary">${fmtINR(prev.fee)}</span></div>
        <div class="flex justify-between border-t border-outline pt-1.5 font-bold"><span class="text-white">${isSub ? 'Total Cash Debit:' : 'Est. Net Proceeds:'}</span><span class="font-num ${isSub ? 'text-primary' : 'text-tertiary'}">${fmtINR(isSub ? prev.totalCashDebit : prev.netProceeds)}</span></div>
      </div>
    `;
    confirmBtn.className = `flex-1 py-2.5 rounded font-extrabold text-[12px] cursor-pointer ${isSub ? 'bg-tertiary text-black' : 'bg-error text-white'}`;
    confirmBtn.textContent = `CONFIRM ${prev.side}`;
    modal.classList.remove('hidden');
  };

  global.requestOrderConfirmation = requestOrderConfirmation;
  global.closeOrderConfirmModal = closeOrderConfirmModal;
  global.confirmAndExecuteOrder = confirmAndExecuteOrder;

  function renderLeaderboardView() {
    const root = document.getElementById('leaderboard-dynamic-root');
    if (!root || !global.PortfolioEngine || typeof global.PortfolioEngine.getLeaderboardStandings !== 'function') return;

    const lb = global.PortfolioEngine.getLeaderboardStandings();
    const clk = state.simClock || { currentSimMonth: 0, simRound: 1 };
    const leader = lb.leader;
    const you = lb.userEntry;
    const rankStr = String(you.rank).padStart(2, '0');

    const topRows = lb.entries.map((row) => {
      const rPad = String(row.rank).padStart(2, '0');
      const isLeader = row.rank === 1;
      const tierVariant = row.tier === 'Grandmaster'
        ? 'warning'
        : (row.tier === 'Master' || row.tier === 'Diamond')
          ? 'info'
          : 'neutral';
      const tierBadgeHtml = global.BadgeUI
        ? global.BadgeUI.render({ label: row.tier, variant: tierVariant, size: 'xs' })
        : `<span class="bs-badge bs-badge--xs bs-badge--${tierVariant}">${esc(row.tier)}</span>`;
      const rowCls = row.isUser ? 'bg-primary/10 border-2 border-primary' : 'hover:bg-[#15181e]';
      return `
        <tr class="${rowCls}">
          <td class="py-3 px-4 font-num ${row.isUser ? 'text-primary' : isLeader ? 'text-[#ff9800]' : 'text-white'} font-bold">#${rPad}</td>
          <td class="py-3 px-4 font-bold ${row.isUser ? 'text-primary' : 'text-white'}">${row.isUser ? `YOU (${esc(row.name)})` : esc(row.name)}</td>
          <td class="py-3 px-4">${tierBadgeHtml}</td>
          <td class="py-3 px-4 font-num text-right ${row.returnPct >= 0 ? 'text-tertiary' : 'text-danger'} font-bold">${fmtSignedPct(row.returnPct)}</td>
          <td class="py-3 px-4 font-num text-right ${row.isUser ? 'text-primary' : 'text-white'} font-bold">${fmtSignedINR(row.totalPnL)}</td>
          <td class="py-3 px-4 font-num text-right text-tertiary">${Number(row.winRatePct || 0).toFixed(1)}%</td>
          <td class="py-3 px-4 font-num text-right">${row.trades}</td>
          <td class="py-3 px-4 text-center">${row.badge}</td>
        </tr>
      `;
    }).join('');

    root.innerHTML = `
      <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
        ${renderCard({
          variant: 'summary',
          tone: 'amber',
          icon: 'emoji_events',
          labelHtml: 'CURRENT LEADER (RANK <span class="font-num">#1</span>)',
          numeric: false,
          value: leader.name,
          valueSizeClass: 'text-[21px] font-bold',
          subHtml: `<span class="text-[#6ec498] font-semibold"><span class="font-num">${fmtSignedPct(leader.returnPct)}</span> ROI (<span class="font-num">${fmtSignedINR(leader.totalPnL)}</span> P&amp;L)</span>`
        })}
        ${renderCard({
          variant: 'perf',
          layout: 'split',
          tone: resolveTone(you.totalPnL),
          icon: 'leaderboard',
          label: 'YOUR STANDING',
          numeric: false,
          valueHtml: `RANK <span class="font-num text-[#67b4c3]">#${rankStr} / ${lb.totalTeams}</span>`,
          valueSizeClass: 'text-[21px] font-bold',
          subHtml: `<span class="font-semibold ${you.totalPnL >= 0 ? 'text-[#6ec498]' : 'text-[#df838d]'}"><span class="font-num">${fmtSignedPct(you.returnPct)}</span> ROI (<span class="font-num">${fmtSignedINR(you.totalPnL)}</span> P&amp;L)</span>`
        })}
        ${renderCard({
          variant: 'summary',
          tone: 'cyan',
          icon: 'timer',
          label: 'COMPETITION SESSION STATUS',
          numeric: false,
          valueHtml: `ROUND <span class="font-num">${String(clk.simRound || 1).padStart(2, '0')}</span> • ${esc(SIMULATION_CONFIG.dayCounter)}`,
          valueSizeClass: 'text-[21px] font-bold',
          subHtml: lb.gapToNext > 0 ? `Gap to Rank <span class="font-num text-[#c7d1dc]">#${you.rank - 1}: ${fmtINR(lb.gapToNext)}</span>` : 'Leading Arena Standings'
        })}
      </div>

      <div class="terminal-panel flex flex-col flex-1">
        <div class="panel-header">
          <span>INSTITUTIONAL ARENA LEADERBOARD</span>
          <span class="text-[11px] text-primary font-bold"><span class="font-num">${lb.totalTeams}</span> QUALIFIED TRADERS</span>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full text-left text-[12px] whitespace-nowrap">
            <thead class="bg-[#15181e] text-[11px] text-on-surface-variant border-b border-outline">
              <tr>
                <th class="py-3 px-4">RANK</th>
                <th class="py-3 px-4">TRADER</th>
                <th class="py-3 px-4">TIER</th>
                <th class="py-3 px-4 text-right">RETURN %</th>
                <th class="py-3 px-4 text-right">TOTAL P&amp;L (₹)</th>
                <th class="py-3 px-4 text-right">WIN RATE</th>
                <th class="py-3 px-4 text-right">TRADES</th>
                <th class="py-3 px-4 text-center">BADGE</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${topRows}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderActiveViewContent(reason) {
    if (reason === 'COUNTDOWN_TICK') {
      const secLeft = getSecondsUntilNextTick();
      const cdText = fmtCountdown(secLeft);
      document.querySelectorAll('.sim-tick-countdown').forEach((el) => {
        el.textContent = cdText;
      });
      return;
    }

    renderHeaderAndChrome();
    if (reason === 'INIT' || reason === 'MARKET_TICK' || reason === 'NEWS_EVENT' || reason === 'EXTERNAL_PRICE_UPDATE' || reason === 'RESET') {
      renderTickerMarquee();
    }

    const view = state.ui.activeView;
    const enteredWatchlist = prevRenderedView !== 'watchlist' && view === 'watchlist';
    prevRenderedView = view;
    if (view === 'markets') renderMarketsView();
    else if (view === 'market-glance' && global.MarketGlanceUI) global.MarketGlanceUI.renderMarketGlanceView(reason);
    else if (view === 'stock-detail') renderStockDetailView();
    else if (view === 'stock-compare' && global.StockCompareUI) global.StockCompareUI.renderStockCompareView(reason);
    else if (view === 'commodity-detail' && global.CommoditiesUI) global.CommoditiesUI.renderCommodityDetailView();
    else if (view === 'property-detail' && global.RealEstateUI) global.RealEstateUI.renderPropertyDetailView();
    else if (view === 'reit-detail' && global.RealEstateUI) global.RealEstateUI.renderReitDetailView();
    else if (view === 'bond-detail' && global.FixedIncomeUI) global.FixedIncomeUI.renderBondDetailView();
    else if (view === 'forex-detail' && global.ForexUI) global.ForexUI.renderForexDetailView();
    else if (view === 'money-market-detail' && global.MoneyMarketUI) global.MoneyMarketUI.renderMoneyMarketDetailView();
    else if (view === 'mutual-fund-detail' && global.MutualFundsUI) global.MutualFundsUI.renderMutualFundDetailView();
    else if (view === 'etf-detail' && global.EtfUI) global.EtfUI.renderEtfDetailView();
    else if (view === 'crypto-detail' && global.CryptoUI) global.CryptoUI.renderCryptoTerminalView(reason);
    else if (view === 'portfolio') renderPortfolioView();
    else if (view === 'dashboard') renderDashboardDynamic();
    else if (view === 'watchlist') renderWatchlistView({ animate: enteredWatchlist || reason === 'INIT' || reason === 'RESET' });
    else if (view === 'orders') renderOrdersView();
    else if (view === 'transactions') renderTransactionsView();
    else if (view === 'news') renderNewsView();
    else if (view === 'calendar' && global.EconomicCalendarUI) global.EconomicCalendarUI.renderCalendarView();
    else if (view === 'notifications' && global.NotificationsUI) global.NotificationsUI.renderNotificationsView();
    else if (view === 'leaderboard') renderLeaderboardView();
    else if (view === 'simulation') renderSimulationRulesView();
  }

  subscribe((_st, reason) => {
    renderActiveViewContent(reason);
  });

  global.MarketsUI = {
    renderAll: () => renderActiveViewContent('INIT'),
    renderMarketsView,
    renderStockDetailView,
    renderPortfolioView,
    renderDashboardDynamic,
    renderWatchlistView,
    renderOrdersView,
    renderTransactionsView,
    renderNewsView,
    renderSimulationRulesView,
    renderHeaderAndChrome,
    renderTickerMarquee
  };
})(typeof window !== 'undefined' ? window : globalThis);

