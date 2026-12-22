/**
 * Black Swan Terminal - Market Intelligence & Black Swan Command Centre
 * Renders:
 * 1. Intelligence Overview (KPIs, Sentiment Monitor, Breaking News Command Centre)
 * 2. Live News Feed (Search, Category/Severity/Region/Market filters, Bookmarks, Read/Unread)
 * 3. Global Situation Room (Interactive Regional Map)
 * 4. Market Impact Analysis & Cross-Asset Sentiment
 * 5. News Archive & Development Timeline + Detailed Article Modal/Drawer
 */
(function (global) {
  'use strict';

  const { state, round2, getInstrument } = global.MarketState;
  const { esc, fmtTime } = global.MarketUtils;

  const NEWS_CATEGORIES = [
    'ALL', 'Global Economy', 'Indian Economy', 'Equity Markets', 'Banking & Finance',
    'Interest Rates', 'Inflation', 'Commodities', 'Energy', 'Geopolitics',
    'Technology & Cybersecurity', 'Government Policy', 'Bonds & Fixed Income',
    'Forex', 'Real Estate', 'Mutual Funds', 'ETFs', 'Crypto', 'Market Recovery'
  ];

  const REGIONS = [
    { id: 'ALL', label: 'All Regions' },
    { id: 'India', label: 'India', x: 525, y: 158 },
    { id: 'North America', label: 'North America', x: 165, y: 112 },
    { id: 'Europe', label: 'Europe', x: 385, y: 92 },
    { id: 'Middle East', label: 'Middle East', x: 445, y: 140 },
    { id: 'East Asia', label: 'East Asia', x: 610, y: 115 },
    { id: 'Southeast Asia', label: 'Southeast Asia', x: 585, y: 175 }
  ];

  function getNewsUiState() {
    if (!state.ui.newsTab) state.ui.newsTab = 'overview'; // overview | feed | situation | impact | archive
    if (!state.ui.newsSearch) state.ui.newsSearch = '';
    if (!state.ui.newsCategory) state.ui.newsCategory = 'ALL';
    if (!state.ui.newsSeverity) state.ui.newsSeverity = 'ALL';
    if (!state.ui.newsRegion) state.ui.newsRegion = 'ALL';
    if (!state.ui.newsSort) state.ui.newsSort = 'latest';
    if (state.ui.newsUnreadOnly === undefined) state.ui.newsUnreadOnly = false;
    if (state.ui.newsBookmarksOnly === undefined) state.ui.newsBookmarksOnly = false;
    if (!state.newsReadMap) state.newsReadMap = {};
    if (!state.newsBookmarks) state.newsBookmarks = {};
    return state.ui;
  }

  function getNormalizedArticles() {
    const seen = new Set();
    const combined = [...(state.news || []), ...(state.forexNews || [])];
    const list = [];
    combined.forEach((n) => {
      if (!n || !n.id || seen.has(n.id)) return;
      seen.add(n.id);
      const sev = String(n.severity || n.importance || 'MODERATE').toUpperCase();
      list.push({
        ...n,
        severity: sev === 'CRITICAL' ? 'CRITICAL' : sev === 'HIGH' ? 'HIGH' : sev === 'LOW' ? 'INFORMATIONAL' : 'MODERATE',
        region: n.region || ((n.affectedCurrencies && n.affectedCurrencies.includes('INR')) || (n.category || '').includes('INDIA') ? 'India' : 'Global'),
        source: n.source || 'Simulation Newswire',
        impactStatus: n.applied ? 'Impact applied' : 'Reported',
        read: Boolean(state.newsReadMap && state.newsReadMap[n.id]),
        bookmarked: Boolean(state.newsBookmarks && state.newsBookmarks[n.id])
      });
    });
    return list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  }

  function computeOverallSentiment() {
    const niftyPct = (state.indices && state.indices.NIFTY50 && state.indices.NIFTY50.pctChange) || 0;
    if (state.marketStatus === 'FROZEN' || state.marketStatus === 'CLOSED') {
      return { label: 'Fear', variant: 'error', cls: 'bs-badge bs-badge--xs bs-badge--error' };
    }
    if (state.marketStatus === 'EMERGENCY TRADING') {
      return { label: 'Uncertainty', variant: 'warning', cls: 'bs-badge bs-badge--xs bs-badge--warning' };
    }
    if (niftyPct >= 1.0) return { label: 'Risk-On', variant: 'success', cls: 'bs-badge bs-badge--xs bs-badge--success' };
    if (niftyPct <= -1.0) return { label: 'Risk-Off', variant: 'error', cls: 'bs-badge bs-badge--xs bs-badge--error' };
    if (niftyPct > 0.15) return { label: 'Recovery', variant: 'info', cls: 'bs-badge bs-badge--xs bs-badge--info' };
    return { label: 'Neutral', variant: 'neutral', cls: 'bs-badge bs-badge--xs bs-badge--neutral' };
  }

  function severityBadge(sev) {
    if (global.BadgeUI && typeof global.BadgeUI.renderSeverityBadge === 'function') {
      return global.BadgeUI.renderSeverityBadge(sev, 'xs');
    }
    if (sev === 'CRITICAL') return '<span class="bs-badge bs-badge--xs bs-badge--error">Critical</span>';
    if (sev === 'HIGH') return '<span class="bs-badge bs-badge--xs bs-badge--warning">High</span>';
    if (sev === 'MODERATE') return '<span class="bs-badge bs-badge--xs bs-badge--info">Moderate</span>';
    return '<span class="bs-badge bs-badge--xs bs-badge--neutral">Info</span>';
  }

  function renderNewsView() {
    const root = document.getElementById('news-intelligence-root');
    if (!root) return;

    const ui = getNewsUiState();
    const articles = getNormalizedArticles();
    const breaking = articles.filter((a) => a.severity === 'CRITICAL' || a.severity === 'HIGH');
    const unreadCount = articles.filter((a) => !a.read).length;
    const sentiment = computeOverallSentiment();
    const affectedMkts = new Set();
    articles.forEach((a) => (a.affectedSectors || []).forEach((s) => affectedMkts.add(s)));

    const tabs = [
      { id: 'overview', labelHtml: 'Intelligence Overview' },
      { id: 'feed', labelHtml: `Live News Feed (<span class="font-num">${articles.length}</span>)` },
      { id: 'situation', labelHtml: 'Global Situation Room' },
      { id: 'impact', labelHtml: 'Market Impact Analysis' },
      { id: 'archive', labelHtml: 'News Archive &amp; Timeline' }
    ];

    const headerHtml = `
      <div class="terminal-panel p-4">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div class="flex items-center gap-2.5 flex-wrap">
              <h1 class="text-[18px] font-extrabold text-white tracking-tight uppercase">MARKET INTELLIGENCE</h1>
              ${global.BadgeUI ? global.BadgeUI.render({ label: `Sentiment: ${sentiment.label}`, variant: sentiment.variant, size: 'xs' }) : `<span class="${sentiment.cls}">Sentiment: ${esc(sentiment.label)}</span>`}
            </div>
            <p class="text-[12px] text-on-surface-variant mt-0.5">Global developments. Market reactions. Investment intelligence.</p>
          </div>
          <div class="flex flex-wrap items-center gap-4 text-[11px]">
            <div><span class="text-[9px] text-on-surface-variant block">BREAKING / HIGH</span><strong class="font-num text-error">${breaking.length}</strong></div>
            <div><span class="text-[9px] text-on-surface-variant block">UNREAD</span><strong class="font-num text-primary">${unreadCount}</strong></div>
            <div><span class="text-[9px] text-on-surface-variant block">MARKETS AFFECTED</span><strong class="font-num text-white">${affectedMkts.size}</strong></div>
            <div><span class="text-[9px] text-on-surface-variant block">SIM PHASE</span><strong class="text-white"><span class="font-num">${esc(state.roundLabel || 'ROUND 01')}</span> • <span class="font-num">M${((state.simClock && state.simClock.currentSimMonth) || 0).toFixed(2)}</span></strong></div>
            <div><span class="text-[9px] text-on-surface-variant block">LATEST WIRE</span><strong class="font-num text-tertiary">${articles[0] ? fmtTime(articles[0].timestamp) : '--'}</strong></div>
          </div>
        </div>
        <div class="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-outline">
          ${tabs.map((t) => `
            <button data-news-tab="${t.id}" onclick="setNewsTab('${t.id}')" class="px-3 py-1.5 rounded text-[11px] font-bold cursor-pointer ${ui.newsTab === t.id ? 'bg-primary text-black' : 'bg-[#060708] text-on-surface-variant border border-outline hover:text-white'}">${t.labelHtml}</button>
          `).join('')}
        </div>
      </div>
    `;

    let bodyHtml = '';
    if (ui.newsTab === 'feed') bodyHtml = renderLiveFeedTab(articles, ui);
    else if (ui.newsTab === 'situation') bodyHtml = renderSituationRoomTab(articles, ui);
    else if (ui.newsTab === 'impact') bodyHtml = renderMarketImpactTab(articles);
    else if (ui.newsTab === 'archive') bodyHtml = renderArchiveTimelineTab(articles);
    else bodyHtml = renderOverviewTab(articles, breaking);

    const detailModalHtml = ui.selectedNewsId ? renderArticleDetailPanel(articles.find((a) => a.id === ui.selectedNewsId)) : '';

    root.innerHTML = headerHtml + bodyHtml + detailModalHtml;
  }

  function renderOverviewTab(articles, breaking) {
    return `
      <div class="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <!-- Breaking News Command Centre -->
        <div class="xl:col-span-7 terminal-panel p-4 space-y-3">
          <div class="flex items-center justify-between border-b border-outline pb-2">
            <span class="text-[12px] font-bold text-white">BREAKING NEWS COMMAND CENTRE</span>
            <span class="text-[10px] text-error font-bold"><span class="font-num">${breaking.length}</span> PRIORITY DEVELOPMENTS</span>
          </div>
          ${breaking.length === 0 ? '<div class="text-on-surface-variant text-[12px] py-6 text-center">No critical or high-severity developments reported yet.</div>' : `
            <div class="space-y-2.5">
              ${breaking.slice(0, 6).map((n) => renderCompactArticleRow(n)).join('')}
            </div>
          `}
        </div>

        <!-- Latest Wire + Sentiment Summary -->
        <div class="xl:col-span-5 space-y-3">
          <div class="terminal-panel p-4 space-y-2.5">
            <div class="flex items-center justify-between border-b border-outline pb-2">
              <span class="text-[12px] font-bold text-white">LATEST DEVELOPMENTS</span>
              <button onclick="setNewsTab('feed')" class="text-[10px] text-primary cursor-pointer">VIEW ALL →</button>
            </div>
            <div class="space-y-2">
              ${articles.slice(0, 5).map((n) => renderCompactArticleRow(n)).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderCompactArticleRow(n) {
    const toneCls = n.severity === 'CRITICAL' || n.severity === 'HIGH' ? 'is-negative' : !n.read ? 'is-cyan' : 'is-neutral';
    return `
      <div onclick="openNewsArticle('${esc(n.id)}')" class="bs-card bs-card--info ${toneCls} bs-card-interactive">
        <div class="flex items-center justify-between gap-2 text-[10px] mb-1">
          <div class="flex items-center gap-1.5 flex-wrap">
            ${severityBadge(n.severity)}
            <span class="font-num text-[#67b4c3] font-bold">${fmtTime(n.timestamp)}</span>
            <span class="text-on-surface-variant">${esc(n.region)} • ${esc(n.category || 'MARKET')}</span>
          </div>
          <div class="flex items-center gap-1.5">
            ${global.BadgeUI ? global.BadgeUI.render({ label: n.impactStatus, variant: n.applied ? 'success' : 'neutral', size: 'xs', icon: n.applied ? 'check_circle' : 'schedule' }) : `<span class="bs-badge bs-badge--xs ${n.applied ? 'bs-badge--success' : 'bs-badge--neutral'}">${esc(n.impactStatus)}</span>`}
            <button onclick="event.stopPropagation(); toggleNewsBookmark('${esc(n.id)}')" class="text-[12px] cursor-pointer ${n.bookmarked ? 'text-[#d5a358]' : 'text-on-surface-variant'}">${n.bookmarked ? '★' : '☆'}</button>
          </div>
        </div>
        <div class="text-[13px] font-bold text-[#e6edf3] leading-snug">${esc(n.headline)}</div>
        <div class="text-[11px] text-on-surface-variant mt-0.5 line-clamp-2">${esc(n.description)}</div>
      </div>
    `;
  }

  function renderLiveFeedTab(articles, ui) {
    let list = articles.filter((n) => {
      if (ui.newsCategory !== 'ALL' && !(n.category || '').toLowerCase().includes(ui.newsCategory.toLowerCase())) return false;
      if (ui.newsSeverity !== 'ALL' && n.severity !== ui.newsSeverity) return false;
      if (ui.newsRegion !== 'ALL' && n.region !== ui.newsRegion) return false;
      if (ui.newsUnreadOnly && n.read) return false;
      if (ui.newsBookmarksOnly && !n.bookmarked) return false;
      if (ui.newsSearch && !(n.headline || '').toLowerCase().includes(ui.newsSearch.toLowerCase()) && !(n.description || '').toLowerCase().includes(ui.newsSearch.toLowerCase())) return false;
      return true;
    });

    if (ui.newsSort === 'impact') {
      const rank = { CRITICAL: 4, HIGH: 3, MODERATE: 2, INFORMATIONAL: 1 };
      list = [...list].sort((a, b) => (rank[b.severity] || 0) - (rank[a.severity] || 0));
    }

    return `
      <div class="terminal-panel p-3 flex flex-wrap items-center gap-2 text-[11px]">
        <input type="text" value="${esc(ui.newsSearch)}" oninput="setNewsSearch(this.value)" placeholder="Search headlines..." class="bg-[#060708] border border-outline rounded px-2.5 py-1 text-white outline-none w-48"/>
        <select onchange="setNewsCategory(this.value)" class="bg-[#060708] border border-outline rounded px-2 py-1 text-white outline-none">
          ${NEWS_CATEGORIES.map((c) => `<option value="${esc(c)}" ${ui.newsCategory === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
        </select>
        <select onchange="setNewsSeverity(this.value)" class="bg-[#060708] border border-outline rounded px-2 py-1 text-white outline-none">
          <option value="ALL" ${ui.newsSeverity === 'ALL' ? 'selected' : ''}>All Severities</option>
          <option value="CRITICAL" ${ui.newsSeverity === 'CRITICAL' ? 'selected' : ''}>CRITICAL</option>
          <option value="HIGH" ${ui.newsSeverity === 'HIGH' ? 'selected' : ''}>HIGH</option>
          <option value="MODERATE" ${ui.newsSeverity === 'MODERATE' ? 'selected' : ''}>MODERATE</option>
          <option value="INFORMATIONAL" ${ui.newsSeverity === 'INFORMATIONAL' ? 'selected' : ''}>INFO</option>
        </select>
        <select onchange="setNewsRegion(this.value)" class="bg-[#060708] border border-outline rounded px-2 py-1 text-white outline-none">
          ${REGIONS.map((r) => `<option value="${esc(r.id)}" ${ui.newsRegion === r.id ? 'selected' : ''}>${esc(r.label)}</option>`).join('')}
        </select>
        <button onclick="toggleNewsUnreadOnly()" class="px-2.5 py-1 rounded border cursor-pointer ${ui.newsUnreadOnly ? 'bg-primary text-black font-bold border-primary' : 'bg-[#060708] text-on-surface-variant border-outline'}">Unread Only</button>
        <button onclick="toggleNewsBookmarksOnly()" class="px-2.5 py-1 rounded border cursor-pointer ${ui.newsBookmarksOnly ? 'bg-secondary text-black font-bold border-secondary' : 'bg-[#060708] text-on-surface-variant border-outline'}">Bookmarks</button>
      </div>

      <div class="terminal-panel p-4 space-y-2.5">
        ${list.length === 0 ? '<div class="text-center py-8 text-on-surface-variant text-[12px]">No matching intelligence items.</div>' : list.slice(0, 30).map((n) => renderCompactArticleRow(n)).join('')}
      </div>
    `;
  }

  function renderSituationRoomTab(articles, ui) {
    const selectedReg = ui.newsRegion === 'ALL' ? 'India' : ui.newsRegion;
    const regArticles = articles.filter((a) => a.region === selectedReg || selectedReg === 'ALL');

    return `
      <div class="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <div class="xl:col-span-7 terminal-panel p-4 space-y-3">
          <div class="flex items-center justify-between border-b border-outline pb-2">
            <span class="text-[12px] font-bold text-white">GLOBAL SITUATION ROOM — REGIONAL HOTSPOTS</span>
            <span class="text-[10px] text-primary">CLICK A REGION TO FILTER</span>
          </div>
          <svg viewBox="0 0 760 260" class="w-full h-64 bg-[#060708] border border-outline rounded">
            <rect x="0" y="0" width="760" height="260" fill="#060708"/>
            <path d="M80,60 L230,50 L250,150 L150,210 L90,140 Z M330,50 L450,45 L470,120 L340,125 Z M370,130 L480,125 L495,210 L380,220 Z M490,70 L670,60 L690,170 L510,190 Z" fill="#141921" stroke="#21262d" stroke-width="1"/>
            ${REGIONS.filter((r) => r.x).map((r) => {
              const cnt = articles.filter((a) => a.region === r.id).length;
              const active = selectedReg === r.id;
              return `
                <g onclick="selectSituationRegion('${r.id}')" class="cursor-pointer">
                  <circle cx="${r.x}" cy="${r.y}" r="${active ? 14 : 10}" fill="${cnt > 0 ? '#00e5ff' : '#484f58'}" fill-opacity="0.25" stroke="${active ? '#ff9800' : '#00e5ff'}" stroke-width="1.8"/>
                  <circle cx="${r.x}" cy="${r.y}" r="4" fill="${cnt > 0 ? '#00e5ff' : '#8b949e'}"/>
                  <text x="${r.x}" y="${r.y + 22}" text-anchor="middle" fill="#e6edf3" font-size="10" font-family="Inter, sans-serif">${esc(r.label)} (<tspan font-family="IBM Plex Mono, monospace">${cnt}</tspan>)</text>
                </g>
              `;
            }).join('')}
          </svg>
        </div>
        <div class="xl:col-span-5 terminal-panel p-4 space-y-2.5">
          <div class="text-[12px] font-bold text-white border-b border-outline pb-2">DEVELOPMENTS IN ${esc(selectedReg.toUpperCase())} (<span class="font-num">${regArticles.length}</span>)</div>
          <div class="space-y-2 max-h-64 overflow-y-auto">
            ${regArticles.length === 0 ? '<div class="text-on-surface-variant text-[11px] py-4">No region-specific developments yet.</div>' : regArticles.map((n) => renderCompactArticleRow(n)).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function renderMarketImpactTab(articles) {
    const markets = [
      { name: 'Equity', val: (state.indices && state.indices.NIFTY50 && state.indices.NIFTY50.pctChange) || 0 },
      { name: 'Bonds', val: state.yieldCurve ? -(state.yieldCurve.globalCreditSpreadShiftBps || 0) / 100 : 0 },
      { name: 'Commodities', val: (global.MarketState.getCommodity && global.MarketState.getCommodity('GOLD')) ? global.MarketState.getCommodity('GOLD').pctChange : 0 },
      { name: 'Forex', val: (global.MarketState.getForexPair && global.MarketState.getForexPair('USD/INR')) ? global.MarketState.getForexPair('USD/INR').pctChange : 0 },
      { name: 'Real Estate', val: (state.realEstateMarketIndex && state.realEstateMarketIndex.pctChange) || 0 },
      { name: 'Money Market', val: 0 },
      { name: 'Mutual Funds', val: 0 },
      { name: 'ETFs', val: 0 },
      { name: 'Crypto', val: (global.MarketState.getCryptoCoin && global.MarketState.getCryptoCoin('BTC')) ? global.MarketState.getCryptoCoin('BTC').pctChange : 0 }
    ];

    return `
      <div class="terminal-panel p-4 space-y-4">
        <div class="text-[12px] font-bold text-white border-b border-outline pb-2">CROSS-ASSET SENTIMENT MONITOR</div>
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-[11px]">
          ${markets.map((m) => {
            const label = m.val >= 1 ? 'Very Positive' : m.val > 0.1 ? 'Positive' : m.val <= -1 ? 'Very Negative' : m.val < -0.1 ? 'Negative' : 'Neutral';
            const tone = m.val > 0.1 ? 'positive' : m.val < -0.1 ? 'negative' : 'neutral';
            return global.CardUI.renderCard({
              variant: 'perf',
              layout: 'standard',
              tone,
              icon: m.val > 0.1 ? 'trending_up' : m.val < -0.1 ? 'trending_down' : 'horizontal_rule',
              iconSize: 20,
              label: m.name,
              numeric: false,
              value: label,
              valueSizeClass: 'text-[13.5px] font-bold',
              subHtml: `<span class="font-num">${m.val >= 0 ? '+' : ''}${Number(m.val || 0).toFixed(2)}%</span>`
            });
          }).join('')}
        </div>
      </div>
    `;
  }

  function renderArchiveTimelineTab(articles) {
    return `
      <div class="terminal-panel p-4 space-y-3">
        <div class="text-[12px] font-bold text-white border-b border-outline pb-2">DEVELOPMENT TIMELINE &amp; ARCHIVE (<span class="font-num">${articles.length}</span>)</div>
        <div class="space-y-2">
          ${articles.map((n) => `
            <div onclick="openNewsArticle('${esc(n.id)}')" class="p-2.5 rounded bg-[#060708] border border-outline hover:border-primary cursor-pointer flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div class="flex items-center gap-2">
                <span class="font-num text-primary font-bold">${fmtTime(n.timestamp)}</span>
                ${severityBadge(n.severity)}
                <span class="text-white font-semibold">${esc(n.headline)}</span>
              </div>
              <span class="text-tertiary text-[10px]">${esc(n.impactStatus)}</span>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function renderArticleDetailPanel(article) {
    if (!article) return '';
    const related = (article.affectedStocks || []).map((sym) => getInstrument(sym)).filter(Boolean);
    return `
      <div class="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
        <div class="terminal-panel w-full max-w-2xl max-h-[85vh] overflow-y-auto p-5 space-y-4">
          <div class="flex items-center justify-between border-b border-outline pb-2">
            <div class="flex items-center gap-2 text-[10px]">
              ${severityBadge(article.severity)}
              <span class="font-num text-primary font-bold">${fmtTime(article.timestamp)}</span>
              <span class="text-on-surface-variant">${esc(article.source)} • ${esc(article.region)}</span>
            </div>
            <button onclick="closeNewsArticle()" class="text-on-surface-variant hover:text-white text-[12px] font-bold cursor-pointer">CLOSE ✕</button>
          </div>
          <h2 class="text-[18px] font-extrabold text-white">${esc(article.headline)}</h2>
          <p class="text-[13px] text-on-background leading-relaxed">${esc(article.description)}</p>
          <div class="p-3 rounded bg-[#060708] border border-outline text-[11px] space-y-1">
            <div class="text-primary font-bold">WHY THIS MATTERS &amp; SIMULATION STATUS</div>
            <div class="text-on-surface-variant">Status: <strong class="text-tertiary">${esc(article.impactStatus)}</strong> • Affected Sectors: ${(article.affectedSectors || []).map(esc).join(', ') || 'Broad Market'}</div>
          </div>
          ${related.length > 0 ? `
            <div class="space-y-1.5">
              <div class="text-[11px] font-bold text-white">AFFECTED INSTRUMENTS (CLICK TO INSPECT)</div>
              <div class="flex flex-wrap gap-2">
                ${related.map((inst) => {
                  const sym = inst.ticker || inst.symbol || inst.id;
                  const isNumSym = /\d|-/.test(String(sym || ''));
                  return `<button onclick="closeNewsArticle(); openAssetDetail('${esc(sym)}')" class="px-2.5 py-1 rounded bg-[#060708] border border-outline hover:border-primary text-[11px] text-primary inline-flex items-center gap-1.5 cursor-pointer">${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: sym, name: inst.name || sym, assetType: inst.assetType, size: 16 }) : ''}<span>${isNumSym ? `<span class="font-num">${esc(sym)}</span>` : esc(sym)} (<span class="font-num">${inst.pctChange >= 0 ? '+' : ''}${Number(inst.pctChange || 0).toFixed(2)}%</span>)</span></button>`;
                }).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  // Global Handlers
  global.setNewsTab = function (t) { state.ui.newsTab = t; renderNewsView(); };
  global.setNewsSearch = function (q) { state.ui.newsSearch = q; renderNewsView(); };
  global.setNewsCategory = function (c) { state.ui.newsCategory = c; renderNewsView(); };
  global.setNewsSeverity = function (s) { state.ui.newsSeverity = s; renderNewsView(); };
  global.setNewsRegion = function (r) { state.ui.newsRegion = r; renderNewsView(); };
  global.selectSituationRegion = function (r) { state.ui.newsRegion = r; renderNewsView(); };
  global.toggleNewsUnreadOnly = function () { state.ui.newsUnreadOnly = !state.ui.newsUnreadOnly; renderNewsView(); };
  global.toggleNewsBookmarksOnly = function () { state.ui.newsBookmarksOnly = !state.ui.newsBookmarksOnly; renderNewsView(); };
  global.toggleNewsBookmark = function (id) {
    if (!state.newsBookmarks) state.newsBookmarks = {};
    state.newsBookmarks[id] = !state.newsBookmarks[id];
    renderNewsView();
  };
  global.openNewsArticle = function (id) {
    if (!state.newsReadMap) state.newsReadMap = {};
    state.newsReadMap[id] = true;
    state.ui.selectedNewsId = id;
    renderNewsView();
  };
  global.closeNewsArticle = function () {
    state.ui.selectedNewsId = null;
    renderNewsView();
  };

  global.NewsIntelligenceUI = {
    renderNewsView
  };
})(typeof window !== 'undefined' ? window : globalThis);
