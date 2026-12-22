/**
 * Black Swan Terminal - Enhanced Team Portfolio Dashboard UI
 * Organised into 3 primary sections: Investments | Positions | Activity
 * Reads exclusively from PortfolioEngine.getPortfolioSummary() and MarketState.state.
 */
(function (global) {
  'use strict';

  const { state, round2, getInstrument } = global.MarketState;
  const { esc, fmtINR, fmtSignedINR, fmtSignedPct } = global.MarketUtils;
  const { getPortfolioSummary } = global.PortfolioEngine;
  const { renderCard, resolveTone } = global.CardUI;

  let latestAllocSnapshot = { items: [], slicePaths: {}, activeSlicePaths: {} };

  function getPortfolioUiState() {
    if (!state.ui.portfolioTab) state.ui.portfolioTab = 'investments'; // investments | positions | activity
    if (!state.ui.portfolioTimeframe) state.ui.portfolioTimeframe = 'FULL'; // 1H | 3H | 6H | FULL
    if (!state.ui.positionsFilter) state.ui.positionsFilter = 'ALL';
    if (!state.ui.positionsSearch) state.ui.positionsSearch = '';
    if (!state.ui.positionsSort) state.ui.positionsSort = 'value-desc';
    if (!state.ui.positionsPnlFilter) state.ui.positionsPnlFilter = 'ALL';
    if (!state.ui.activityMarket) state.ui.activityMarket = 'ALL';
    if (!state.ui.activityType) state.ui.activityType = 'ALL';
    if (!state.ui.activityMember) state.ui.activityMember = 'ALL';
    if (!state.ui.activitySearch) state.ui.activitySearch = '';
    return state.ui;
  }

  function buildDonutSlicePath(cx, cy, rInner, rOuter, startDeg, endDeg, cornerR) {
    const spanDeg = endDeg - startDeg;
    if (spanDeg >= 359.5) {
      return [
        `M ${cx} ${cy - rOuter}`,
        `A ${rOuter} ${rOuter} 0 1 1 ${cx} ${cy + rOuter}`,
        `A ${rOuter} ${rOuter} 0 1 1 ${cx} ${cy - rOuter}`,
        'Z',
        `M ${cx} ${cy - rInner}`,
        `A ${rInner} ${rInner} 0 1 0 ${cx} ${cy + rInner}`,
        `A ${rInner} ${rInner} 0 1 0 ${cx} ${cy - rInner}`,
        'Z'
      ].join(' ');
    }

    const toXY = (deg, rad) => {
      const a = ((deg - 90) * Math.PI) / 180;
      return {
        x: +(cx + rad * Math.cos(a)).toFixed(2),
        y: +(cy + rad * Math.sin(a)).toFixed(2)
      };
    };

    const startRad = (startDeg * Math.PI) / 180;
    const endRad = (endDeg * Math.PI) / 180;
    const spanRad = endRad - startRad;
    const cr = Math.min(cornerR, (rOuter - rInner) * 0.42, rInner * spanRad * 0.38);
    const largeArc = spanDeg > 180 ? 1 : 0;

    if (cr < 0.8) {
      const p1 = toXY(startDeg, rOuter);
      const p2 = toXY(endDeg, rOuter);
      const p3 = toXY(endDeg, rInner);
      const p4 = toXY(startDeg, rInner);
      return [
        `M ${p1.x} ${p1.y}`,
        `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${p2.x} ${p2.y}`,
        `L ${p3.x} ${p3.y}`,
        `A ${rInner} ${rInner} 0 ${largeArc} 0 ${p4.x} ${p4.y}`,
        'Z'
      ].join(' ');
    }

    const dDegOuter = (cr / rOuter) * (180 / Math.PI);
    const dDegInner = (cr / rInner) * (180 / Math.PI);
    const oStart = toXY(startDeg + dDegOuter, rOuter);
    const oEnd = toXY(endDeg - dDegOuter, rOuter);
    const oCornerEnd = toXY(endDeg, rOuter);
    const rEndOuter = toXY(endDeg, rOuter - cr);
    const rEndInner = toXY(endDeg, rInner + cr);
    const iCornerEnd = toXY(endDeg, rInner);
    const iEnd = toXY(endDeg - dDegInner, rInner);
    const iStart = toXY(startDeg + dDegInner, rInner);
    const iCornerStart = toXY(startDeg, rInner);
    const lStartInner = toXY(startDeg, rInner + cr);
    const lStartOuter = toXY(startDeg, rOuter - cr);
    const oCornerStart = toXY(startDeg, rOuter);

    return [
      `M ${oStart.x} ${oStart.y}`,
      `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${oEnd.x} ${oEnd.y}`,
      `Q ${oCornerEnd.x} ${oCornerEnd.y} ${rEndOuter.x} ${rEndOuter.y}`,
      `L ${rEndInner.x} ${rEndInner.y}`,
      `Q ${iCornerEnd.x} ${iCornerEnd.y} ${iEnd.x} ${iEnd.y}`,
      `A ${rInner} ${rInner} 0 ${largeArc} 0 ${iStart.x} ${iStart.y}`,
      `Q ${iCornerStart.x} ${iCornerStart.y} ${lStartInner.x} ${lStartInner.y}`,
      `L ${lStartOuter.x} ${lStartOuter.y}`,
      `Q ${oCornerStart.x} ${oCornerStart.y} ${oStart.x} ${oStart.y}`,
      'Z'
    ].join(' ');
  }

  function renderAssetAllocationCard(markets, s, ui) {
    const items = [
      ...markets,
      {
        id: 'CASH',
        label: 'Available Cash',
        route: null,
        color: '#475569',
        mv: s.availableCash,
        cb: s.availableCash,
        alloc: s.cashAllocationPct
      }
    ];

    const nonZero = items.filter((it) => it.alloc > 0);
    const investedFirst = [...markets].filter((it) => it.alloc > 0).sort((a, b) => b.alloc - a.alloc)[0];
    const largestOverall = [...nonZero].sort((a, b) => b.alloc - a.alloc)[0] || items[items.length - 1];
    const defaultActive = investedFirst || largestOverall;

    if (!ui.portfolioAllocActiveId || !items.some((it) => it.id === ui.portfolioAllocActiveId)) {
      ui.portfolioAllocActiveId = defaultActive.id;
    }
    const activeItem = items.find((it) => it.id === ui.portfolioAllocActiveId) || defaultActive;

    const cx = 110;
    const cy = 110;
    const rInner = 54;
    const rOuter = 77;
    const rActiveInner = 51;
    const rActiveOuter = 86;

    const gapDeg = nonZero.length > 1 ? 3 : 0;
    const usableDeg = 360 - nonZero.length * gapDeg;
    const minSliceDeg = nonZero.length > 1 ? 7 : 360;
    const totalRaw = nonZero.reduce((sum, it) => sum + it.alloc, 0) || 100;

    // Reserve minimum arc width for tiny non-zero allocations so slices remain clickable
    let rawDegs = nonZero.map((it) => (it.alloc / totalRaw) * usableDeg);
    const underMin = rawDegs.reduce((acc, d) => acc + (d < minSliceDeg ? minSliceDeg - d : 0), 0);
    if (underMin > 0 && nonZero.length > 1) {
      const abovePool = rawDegs.reduce((acc, d) => acc + (d > minSliceDeg ? d - minSliceDeg : 0), 0);
      rawDegs = rawDegs.map((d) => {
        if (d < minSliceDeg) return minSliceDeg;
        if (abovePool <= 0) return d;
        return d - ((d - minSliceDeg) / abovePool) * underMin;
      });
    }

    const slicePaths = {};
    const activeSlicePaths = {};
    let curDeg = 0;

    const baseSliceHtml = nonZero.map((it, idx) => {
      const startDeg = curDeg;
      const endDeg = startDeg + rawDegs[idx];
      curDeg = endDeg + gapDeg;

      const normalD = buildDonutSlicePath(cx, cy, rInner, rOuter, startDeg, endDeg, 6);
      const activeD = buildDonutSlicePath(cx, cy, rActiveInner, rActiveOuter, startDeg, endDeg, 7);
      slicePaths[it.id] = normalD;
      activeSlicePaths[it.id] = activeD;

      return `<path data-alloc-slice="${it.id}" d="${normalD}" fill="${it.color}" fill-rule="evenodd" fill-opacity="0.88" class="alloc-donut-slice" onmouseenter="hoverPortfolioAlloc('${it.id}', true)" onclick="handlePortfolioAllocClick('${it.id}', 'slice')"><title>${esc(it.label)}: ${it.alloc.toFixed(1)}% (${fmtINR(it.mv)})</title></path>`;
    }).join('');

    latestAllocSnapshot = { items, slicePaths, activeSlicePaths };

    const activeWedgeD = activeSlicePaths[activeItem.id] || '';
    const hasActiveSlice = Boolean(activeWedgeD);
    const isCashSelected = activeItem.id === 'CASH';
    const filterTargetId = isCashSelected ? 'ALL' : activeItem.id;
    const filterBtnLabel = isCashSelected ? 'All Positions →' : `Positions →`;

    return `
      <div class="xl:col-span-5 terminal-panel p-4 flex flex-col justify-between gap-3">
        <!-- Header -->
        <div class="flex flex-wrap items-start justify-between gap-2 border-b border-outline pb-2.5">
          <div>
            <div class="text-[12px] font-bold text-white tracking-wide">ASSET ALLOCATION (<span class="font-num">100%</span>)</div>
            <div class="text-[11px] text-on-surface-variant mt-0.5">Click or hover donut sectors &amp; legend pills to inspect allocation</div>
          </div>
          <span class="text-[10px] text-on-surface-variant font-medium px-2 py-0.5 rounded bg-[#060708] border border-outline"><span class="font-num">${markets.length}</span> Markets + Cash</span>
        </div>

        <!-- Body: Interactive Donut + Legend Pills -->
        <div class="flex flex-col sm:flex-row items-center gap-3 flex-1">
          <!-- Donut Chart -->
          <div class="relative w-full sm:w-[46%] h-[225px] flex items-center justify-center shrink-0" onmouseleave="hidePortfolioAllocTooltip()">
            <svg viewBox="0 0 220 220" class="w-[216px] h-[216px] alloc-donut-svg overflow-visible" aria-label="Asset Allocation Interactive Donut Chart">
              <circle cx="${cx}" cy="${cy}" r="${(rInner + rOuter) / 2}" fill="none" stroke="#15181e" stroke-width="${rOuter - rInner}"/>
              ${baseSliceHtml}
              <circle id="alloc-zero-halo" cx="${cx}" cy="${cy}" r="${rOuter + 5}" fill="none" stroke="${activeItem.color}" stroke-width="2" stroke-dasharray="4 3" opacity="${hasActiveSlice ? '0' : '0.65'}"/>
              <path id="alloc-active-wedge" d="${activeWedgeD}" fill="${activeItem.color}" fill-rule="evenodd" stroke="#0e1013" stroke-width="2.5" opacity="${hasActiveSlice ? '1' : '0'}" class="alloc-active-wedge"/>
              <text id="alloc-center-val" x="${cx}" y="${cy - 5}" text-anchor="middle" fill="#e6edf3" font-family="'IBM Plex Mono', monospace" font-size="21" font-weight="700" style="font-variant-numeric: tabular-nums;">${activeItem.alloc.toFixed(1)}%</text>
              <text id="alloc-center-lbl" x="${cx}" y="${cy + 14}" text-anchor="middle" fill="#8b949e" font-family="'Inter', sans-serif" font-size="10.5" font-weight="600">${esc(activeItem.label)}</text>
            </svg>
            <div id="alloc-chart-tooltip" class="hidden pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 z-20 rounded-md bg-[#0b0e14]/95 border border-[#30363d] px-2.5 py-1.5 text-[11px] whitespace-nowrap shadow-lg">
              <div id="alloc-tip-title" class="font-semibold text-white"></div>
              <div class="flex items-center gap-2 text-[#8b949e] mt-0.5">
                <span id="alloc-tip-dot" class="w-2 h-2 rounded-full inline-block"></span>
                <span>Value: <strong id="alloc-tip-val" class="font-num text-white"></strong></span>
                <span id="alloc-tip-pct" class="font-num text-primary"></span>
              </div>
            </div>
          </div>

          <!-- Interactive Legend Pills -->
          <div id="alloc-legend-list" class="w-full sm:w-[54%] max-h-[225px] overflow-y-auto pr-0.5 flex flex-col gap-1">
            ${items.map((it) => {
              const isSelected = it.id === activeItem.id;
              return `
                <button type="button" data-alloc-btn="${it.id}" onmouseenter="hoverPortfolioAlloc('${it.id}', false)" onclick="handlePortfolioAllocClick('${it.id}', 'pill')" class="w-full flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[11px] transition-colors cursor-pointer border ${isSelected ? 'bg-[#1b2028] text-white font-semibold border-[#30363d]' : 'bg-transparent hover:bg-[#15181e]/75 text-[#8b949e] border-transparent'}">
                  <span class="flex items-center gap-2 min-w-0">
                    <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${it.color};"></span>
                    <span class="truncate">${esc(it.label)}</span>
                  </span>
                  <span class="font-num shrink-0 ml-2 ${isSelected ? 'text-white' : 'text-[#e6edf3]/80'}">${it.alloc.toFixed(1)}%</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <!-- Footer -->
        <div class="border-t border-outline pt-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <div class="flex items-center gap-1.5 text-on-surface-variant min-w-0">
            <span>Active:</span>
            <strong id="alloc-footer-label" class="text-white font-semibold truncate">${esc(activeItem.label)}</strong>
            <span id="alloc-footer-meta" class="font-num text-[#e6edf3]/90">(${fmtINR(activeItem.mv)} · ${activeItem.alloc.toFixed(1)}%)</span>
            <span class="material-symbols-outlined text-[15px] text-emerald-400 shrink-0">ads_click</span>
          </div>
          <button id="alloc-filter-btn" type="button" onclick="openPositionsForMarket('${filterTargetId}')" class="px-2.5 py-1 rounded-md bg-[#15181e] hover:bg-[#1b2028] border border-outline hover:border-primary text-[10px] font-bold text-primary transition-colors cursor-pointer shrink-0">${filterBtnLabel}</button>
        </div>
      </div>
    `;
  }

  function buildMarketBreakdown(s) {
    const sumCost = (arr) => round2(arr.reduce((acc, h) => acc + (h.costBasis || 0), 0));
    const eqHold = s.holdings.filter((h) => h.assetType === 'EQUITY');
    const commHold = s.holdings.filter((h) => h.assetType === 'COMMODITY');
    const propHold = s.holdings.filter((h) => h.assetType === 'PROPERTY');
    const reitHold = s.holdings.filter((h) => h.assetType === 'REIT');
    const bondHold = s.holdings.filter((h) => h.assetType === 'BOND');
    const etfHold = s.holdings.filter((h) => h.assetType === 'ETF');
    const cryptoHold = s.holdings.filter((h) => h.assetType === 'CRYPTO');

    const markets = [
      { id: 'EQUITY', label: 'Equity', route: 'equity', color: '#00e5ff', mv: s.equityMarketValue, cb: sumCost(eqHold), alloc: s.equityAllocationPct },
      { id: 'CRYPTO', label: 'Crypto', route: 'crypto', color: '#ec4899', mv: s.cryptoMarketValue || 0, cb: sumCost(cryptoHold), alloc: s.cryptoAllocationPct || 0 },
      { id: 'ETF', label: 'ETFs', route: 'etfs', color: '#38bdf8', mv: s.etfMarketValue || 0, cb: sumCost(etfHold), alloc: s.etfAllocationPct || 0 },
      { id: 'MUTUAL_FUND', label: 'Mutual Funds', route: 'mutual-funds', color: '#00e676', mv: s.mfMarketValue || 0, cb: s.mfCostBasis || 0, alloc: s.mfAllocationPct || 0 },
      { id: 'BOND', label: 'Bonds (incl. SIP)', route: 'bonds', color: '#a371f7', mv: s.bondMarketValue, cb: sumCost(bondHold), alloc: s.bondAllocationPct },
      { id: 'FD', label: 'Fixed Deposits', route: 'bonds', color: '#ff9800', mv: s.activeFdCurrentValue, cb: s.activeFdPrincipal, alloc: s.fdAllocationPct },
      { id: 'COMMODITY', label: 'Commodities', route: 'commodities', color: '#f78166', mv: s.commodityMarketValue, cb: sumCost(commHold), alloc: s.commodityAllocationPct },
      { id: 'PROPERTY', label: 'Real Estate', route: 'real-estate', color: '#79c0ff', mv: s.propertyMarketValue, cb: sumCost(propHold), alloc: s.propertyAllocationPct },
      { id: 'REIT', label: 'REITs', route: 'real-estate', color: '#d2a8ff', mv: s.reitMarketValue, cb: sumCost(reitHold), alloc: s.reitAllocationPct },
      { id: 'FOREX', label: 'Forex', route: 'forex', color: '#56d364', mv: s.fxMarketValueInr || 0, cb: s.fxCostBasisInr || 0, alloc: s.fxAllocationPct || 0 },
      { id: 'MONEY_MARKET', label: 'Money Market', route: 'money-market', color: '#e3b341', mv: s.mmMarketValue || 0, cb: s.mmCostBasis || 0, alloc: s.mmAllocationPct || 0 }
    ];

    return markets.map((m) => {
      const pnl = round2(m.mv - m.cb);
      const retPct = m.cb > 0 ? round2((pnl / m.cb) * 100) : 0;
      return { ...m, pnl, retPct };
    });
  }

  function renderPortfolioPerfSvg(s, tf) {
    const raw = Array.isArray(state.portfolioHistory) && state.portfolioHistory.length > 0
      ? state.portfolioHistory
      : [{ time: Date.now(), value: s.initialCapital }];
    const pts = [...raw, { time: Date.now(), value: s.totalPortfolioValue }];
    const sliceCount = tf === '1H' ? 30 : tf === '3H' ? 90 : tf === '6H' ? 180 : pts.length;
    const vis = pts.slice(-Math.max(2, sliceCount));
    const vals = vis.map((p) => p.value);
    const min = Math.min(...vals, s.initialCapital);
    const max = Math.max(...vals, s.initialCapital);
    const span = max - min || 1;
    const w = 520;
    const h = 110;
    const coords = vals.map((v, i) => {
      const x = (i / (vals.length - 1)) * w;
      const y = h - 8 - ((v - min) / span) * (h - 16);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
    const baseLineY = (h - 8 - ((s.initialCapital - min) / span) * (h - 16)).toFixed(1);
    const stroke = s.totalPnL >= 0 ? '#00e676' : '#ff3d57';

    return {
      high: max,
      low: min,
      svg: `
        <svg viewBox="0 0 ${w} ${h}" class="w-full h-28 bg-[#060708] border border-outline rounded">
          <line x1="0" y1="${baseLineY}" x2="${w}" y2="${baseLineY}" stroke="#484f58" stroke-dasharray="4 4" stroke-width="1"/>
          <polyline fill="none" stroke="${stroke}" stroke-width="2" points="${coords}"/>
        </svg>
      `
    };
  }

  function renderPortfolioView() {
    const root = document.getElementById('portfolio-dynamic-root');
    if (!root) return;

    const s = getPortfolioSummary();
    const ui = getPortfolioUiState();
    const tab = ui.portfolioTab;

    const totalPositionsCount = s.holdings.length +
      (s.mfHoldings ? s.mfHoldings.length : 0) +
      (s.fixedDeposits ? s.fixedDeposits.filter((f) => f.status === 'ACTIVE').length : 0) +
      (s.mmPositions ? s.mmPositions.filter((m) => m.status === 'ACTIVE').length : 0) +
      (s.fxBalances ? s.fxBalances.filter((b) => b.balance > 0).length : 0);

    const navHtml = `
      <div class="terminal-panel p-3 flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2">
          <button onclick="setPortfolioTab('investments')" class="px-4 py-1.5 rounded text-[12px] font-bold cursor-pointer ${tab === 'investments' ? 'bg-primary text-black' : 'bg-[#060708] text-on-surface-variant border border-outline hover:text-white'}">
            INVESTMENTS
          </button>
          <button onclick="setPortfolioTab('positions')" class="px-4 py-1.5 rounded text-[12px] font-bold cursor-pointer ${tab === 'positions' ? 'bg-primary text-black' : 'bg-[#060708] text-on-surface-variant border border-outline hover:text-white'}">
            POSITIONS (<span class="font-num">${totalPositionsCount}</span>)
          </button>
          <button onclick="setPortfolioTab('activity')" class="px-4 py-1.5 rounded text-[12px] font-bold cursor-pointer ${tab === 'activity' ? 'bg-primary text-black' : 'bg-[#060708] text-on-surface-variant border border-outline hover:text-white'}">
            ACTIVITY (<span class="font-num">${(state.transactions || []).length}</span>)
          </button>
        </div>
        <div class="flex items-center gap-3 text-[11px] text-on-surface-variant">
          <span>TEAM: <strong class="font-num text-white">${esc(state.teamId || 'TEAM-01')}</strong></span>
          <span>CAPITAL: <strong class="font-num text-white">${fmtINR(s.initialCapital, 0)}</strong></span>
          <span>STATUS: <strong class="text-primary">${esc(state.marketStatus)}</strong></span>
        </div>
      </div>
    `;

    let bodyHtml = '';
    if (tab === 'positions') bodyHtml = renderPositionsSection(s, ui);
    else if (tab === 'activity') bodyHtml = renderActivitySection(s, ui);
    else bodyHtml = renderInvestmentsSection(s, ui);

    root.innerHTML = navHtml + bodyHtml;
  }

  // =========================================================================
  // 1. INVESTMENTS SECTION (Overview, Performance, Allocation, Breakdown)
  // =========================================================================
  function renderInvestmentsSection(s, ui) {
    const markets = buildMarketBreakdown(s);
    const perf = renderPortfolioPerfSvg(s, ui.portfolioTimeframe);
    const totalFees = round2((state.transactions || []).reduce((acc, t) => acc + (t.totalFee || t.fee || 0), 0));
    const cashUtilPct = s.initialCapital > 0
      ? Math.max(0, Math.min(100, round2(((s.initialCapital - s.availableCash) / s.initialCapital) * 100)))
      : 0;

    const activeMarkets = markets.filter((m) => m.cb > 0 || m.mv > 0);
    const bestMkt = activeMarkets.length ? [...activeMarkets].sort((a, b) => b.retPct - a.retPct)[0] : null;
    const worstMkt = activeMarkets.length ? [...activeMarkets].sort((a, b) => a.retPct - b.retPct)[0] : null;
    const bestHold = s.holdings.length ? [...s.holdings].sort((a, b) => b.unrealizedPnLPct - a.unrealizedPnLPct)[0] : null;
    const worstHold = s.holdings.length ? [...s.holdings].sort((a, b) => a.unrealizedPnLPct - b.unrealizedPnLPct)[0] : null;

    return `
      <!-- Primary Portfolio Statistics -->
      <div class="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        ${renderCard({
          variant: 'summary',
          tone: 'cyan',
          icon: 'account_balance',
          label: 'TOTAL PORTFOLIO VALUE',
          value: fmtINR(s.totalPortfolioValue),
          valueSizeClass: 'text-[18px] sm:text-[19px] font-bold'
        })}
        ${renderCard({
          variant: 'summary',
          tone: 'neutral',
          icon: 'stacked_line_chart',
          label: 'TOTAL INVESTED',
          value: fmtINR(s.investedValue),
          valueColorClass: 'text-[#67b4c3]',
          valueSizeClass: 'text-[18px] sm:text-[19px] font-bold'
        })}
        ${renderCard({
          variant: 'summary',
          tone: 'neutral',
          icon: 'account_balance_wallet',
          label: 'AVAILABLE CASH',
          value: fmtINR(s.availableCash),
          valueSizeClass: 'text-[18px] sm:text-[19px] font-bold'
        })}
        ${renderCard({
          variant: 'perf',
          layout: 'standard',
          tone: resolveTone(s.totalPnL),
          icon: s.totalPnL >= 0 ? 'trending_up' : 'trending_down',
          label: 'TOTAL P&L (REAL / UNREAL)',
          value: fmtSignedINR(s.totalPnL),
          valueSizeClass: 'text-[17px] font-bold',
          subHtml: `<span class="font-num">${fmtSignedINR(s.realizedPnL)} / ${fmtSignedINR(s.unrealizedPnL)}</span>`
        })}
        ${renderCard({
          variant: 'perf',
          tone: resolveTone(s.returnPct),
          icon: s.returnPct >= 0 ? 'north_east' : 'south_east',
          label: 'EVENT RETURN (%)',
          value: fmtSignedPct(s.returnPct),
          valueSizeClass: 'text-[19px] font-bold'
        })}
        ${renderCard({
          variant: 'perf',
          tone: resolveTone(s.totalPnL),
          icon: 'today',
          label: "TODAY'S P&L",
          value: fmtSignedINR(s.totalPnL),
          valueSizeClass: 'text-[18px] font-bold'
        })}
      </div>

      <!-- Portfolio Performance Chart + Visual Asset Allocation -->
      <div class="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <div class="xl:col-span-7 terminal-panel p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-[12px] font-bold text-white">PORTFOLIO PERFORMANCE TIMELINE</span>
            <div class="flex gap-1">
              ${['1H', '3H', '6H', 'FULL'].map((tf) => `
                <button onclick="setPortfolioTimeframe('${tf}')" class="px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${ui.portfolioTimeframe === tf ? 'bg-primary text-black' : 'bg-[#060708] text-on-surface-variant border border-outline'}">${tf === 'FULL' ? 'Full Event' : tf}</button>
              `).join('')}
            </div>
          </div>
          ${perf.svg}
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'STARTING CAPITAL', value: fmtINR(s.initialCapital, 0) })}
            ${renderCard({ variant: 'terminal', tone: 'positive', label: 'HIGHEST VALUE', value: fmtINR(perf.high) })}
            ${renderCard({ variant: 'terminal', tone: 'negative', label: 'LOWEST VALUE', value: fmtINR(perf.low) })}
            ${renderCard({ variant: 'terminal', tone: resolveTone(s.returnPct), label: 'EVENT RETURN', value: fmtSignedPct(s.returnPct) })}
          </div>
        </div>

        ${renderAssetAllocationCard(markets, s, ui)}
      </div>

      <!-- Market-Wise Investment Breakdown Table -->
      <div class="terminal-panel overflow-hidden">
        <div class="panel-header justify-between">
          <span>MARKET-WISE INVESTMENT BREAKDOWN</span>
          <span class="text-[10px] text-on-surface-variant">All <span class="font-num">${markets.length}</span> Active Market Buckets</span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-[12px] whitespace-nowrap">
            <thead class="bg-[#15181e] text-[10px] text-on-surface-variant border-b border-outline uppercase">
              <tr>
                <th class="py-2.5 px-3">Market</th>
                <th class="py-2.5 px-3 text-right">Current Value</th>
                <th class="py-2.5 px-3 text-right">Total Invested</th>
                <th class="py-2.5 px-3 text-right">Profit / Loss</th>
                <th class="py-2.5 px-3 text-right">Return %</th>
                <th class="py-2.5 px-3 text-right">Allocation</th>
                <th class="py-2.5 px-3 text-center">View Details</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${markets.map((m) => `
                <tr class="hover:bg-[#15181e]">
                  <td class="py-2.5 px-3 font-bold text-white"><span class="inline-block w-2 h-2 rounded-full mr-2" style="background:${m.color};"></span>${esc(m.label)}</td>
                  <td class="py-2.5 px-3 text-right font-num text-white font-bold">${fmtINR(m.mv)}</td>
                  <td class="py-2.5 px-3 text-right font-num text-on-surface-variant">${fmtINR(m.cb)}</td>
                  <td class="py-2.5 px-3 text-right font-num font-bold ${m.pnl >= 0 ? 'text-tertiary' : 'text-error'}">${m.cb > 0 || m.mv > 0 ? fmtSignedINR(m.pnl) : '--'}</td>
                  <td class="py-2.5 px-3 text-right font-num font-bold ${m.retPct >= 0 ? 'text-tertiary' : 'text-error'}">${m.cb > 0 ? fmtSignedPct(m.retPct) : '--'}</td>
                  <td class="py-2.5 px-3 text-right font-num text-white">${m.alloc.toFixed(2)}%</td>
                  <td class="py-2.5 px-3 text-center">
                    ${m.mv > 0 || m.cb > 0
                      ? `<button onclick="openPositionsForMarket('${m.id}')" class="px-2.5 py-0.5 bg-primary/20 text-primary font-bold rounded text-[10px] cursor-pointer">POSITIONS →</button>`
                      : `<button onclick="setMarketCategory('${m.route}')" class="px-2.5 py-0.5 bg-[#15181e] border border-outline hover:border-primary text-on-surface-variant hover:text-white font-bold rounded text-[10px] cursor-pointer">EXPLORE</button>`}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Team Performance & Competition Summary -->
      <div class="terminal-panel p-4">
        <div class="text-[12px] font-bold text-white border-b border-outline pb-2 mb-3">TEAM PERFORMANCE &amp; COMPETITION METRICS</div>
        <div class="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5 text-[11px]">
          ${renderCard({ variant: 'terminal', tone: 'amber', label: 'TOTAL FEES PAID', value: fmtINR(totalFees) })}
          ${renderCard({ variant: 'terminal', tone: 'cyan', label: 'CASH UTILISATION', value: `${cashUtilPct.toFixed(1)}%` })}
          ${renderCard({ variant: 'perf', layout: 'standard', tone: bestMkt ? resolveTone(bestMkt.retPct) : 'neutral', label: 'BEST MARKET', numeric: false, valueHtml: bestMkt ? `${esc(bestMkt.label)} <span class="font-num">(${fmtSignedPct(bestMkt.retPct)})</span>` : '--', valueSizeClass: 'text-[12.5px] font-bold' })}
          ${renderCard({ variant: 'perf', layout: 'standard', tone: worstMkt ? resolveTone(worstMkt.retPct) : 'neutral', label: 'WORST MARKET', numeric: false, valueHtml: worstMkt ? `${esc(worstMkt.label)} <span class="font-num">(${fmtSignedPct(worstMkt.retPct)})</span>` : '--', valueSizeClass: 'text-[12.5px] font-bold' })}
          ${renderCard({ variant: 'perf', layout: 'standard', tone: bestHold ? resolveTone(bestHold.unrealizedPnLPct) : 'neutral', label: 'BEST HOLDING', numeric: false, logoHtml: bestHold && global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: bestHold.ticker, name: bestHold.name, assetType: bestHold.assetType, size: 18 }) : '', valueHtml: bestHold ? `${esc(bestHold.ticker)} <span class="font-num">(${fmtSignedPct(bestHold.unrealizedPnLPct)})</span>` : '--', valueSizeClass: 'text-[12.5px] font-bold' })}
          ${renderCard({ variant: 'perf', layout: 'standard', tone: worstHold ? resolveTone(worstHold.unrealizedPnLPct) : 'neutral', label: 'WORST HOLDING', numeric: false, logoHtml: worstHold && global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: worstHold.ticker, name: worstHold.name, assetType: worstHold.assetType, size: 18 }) : '', valueHtml: worstHold ? `${esc(worstHold.ticker)} <span class="font-num">(${fmtSignedPct(worstHold.unrealizedPnLPct)})</span>` : '--', valueSizeClass: 'text-[12.5px] font-bold' })}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 2. POSITIONS SECTION (All Market-Specific Tables)
  // =========================================================================
  function renderPositionsSection(s, ui) {
    const filter = ui.positionsFilter;
    const filters = [
      { id: 'ALL', label: 'All Positions' },
      { id: 'EQUITY', label: 'Equity' },
      { id: 'CRYPTO', label: 'Crypto' },
      { id: 'ETF', label: 'ETFs' },
      { id: 'MUTUAL_FUND', label: 'Mutual Funds' },
      { id: 'BOND', label: 'Bonds' },
      { id: 'COMMODITY', label: 'Commodities' },
      { id: 'PROPERTY', label: 'Real Estate' },
      { id: 'REIT', label: 'REITs' },
      { id: 'FOREX', label: 'Forex' },
      { id: 'MONEY_MARKET', label: 'Money Market' },
      { id: 'FD', label: 'Fixed Deposits' }
    ];

    const show = (id) => filter === 'ALL' || filter === id;
    const eqList = s.holdings.filter((h) => h.assetType === 'EQUITY');
    const cryptoList = s.holdings.filter((h) => h.assetType === 'CRYPTO');
    const etfList = s.holdings.filter((h) => h.assetType === 'ETF');
    const commList = s.holdings.filter((h) => h.assetType === 'COMMODITY');
    const propList = s.holdings.filter((h) => h.assetType === 'PROPERTY');
    const reitList = s.holdings.filter((h) => h.assetType === 'REIT');
    const bondList = s.holdings.filter((h) => h.assetType === 'BOND');
    const mfList = s.mfHoldings || [];
    const fxList = (s.fxBalances || []).filter((b) => b.balance > 0 || b.realizedPnL !== 0);
    const mmList = s.mmPositions || [];
    const fdList = s.fixedDeposits || [];

    return `
      <div class="terminal-panel p-3 flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap gap-1.5">
          ${filters.map((f) => `
            <button onclick="setPositionsFilter('${f.id}')" class="px-2.5 py-1 rounded text-[10px] font-bold cursor-pointer border ${filter === f.id ? 'bg-[#17202b] text-primary border-primary' : 'bg-[#060708] text-on-surface-variant border-outline hover:text-white'}">${esc(f.label).replace(/\((\d+)\)/g, '(<span class="font-num">$1</span>)')}</button>
          `).join('')}
        </div>
        <button onclick="exportTransactionsCSV()" class="px-3 py-1 bg-[#15181e] hover:border-primary border border-outline rounded text-[11px] text-primary font-bold cursor-pointer">EXPORT CSV</button>
      </div>

      ${show('EQUITY') ? renderTablePanel('EQUITY POSITIONS', eqList.length, ['Stock Name', 'Quantity', 'Avg Cost', 'LTP', 'Current Value', 'Invested', 'P&L', 'P&L %'], eqList.map((h) => `
        <tr onclick="openAssetDetail('${h.ticker}')" class="hover:bg-[#15181e] cursor-pointer">
          <td class="py-2 px-3 font-bold text-white"><span class="inline-flex items-center gap-2">${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: h.ticker, name: h.name, assetType: 'STOCK', size: 22 }) : ''}${esc(h.ticker)} — ${esc(h.name)}</span></td>
          <td class="py-2 px-3 text-right font-num">${h.quantity}</td>
          <td class="py-2 px-3 text-right font-num text-on-surface-variant">${fmtINR(h.avgBuyPrice)}</td>
          <td class="py-2 px-3 text-right font-num text-white">${fmtINR(h.currentPrice)}</td>
          <td class="py-2 px-3 text-right font-num text-white font-bold">${fmtINR(h.marketValue)}</td>
          <td class="py-2 px-3 text-right font-num text-on-surface-variant">${fmtINR(h.costBasis)}</td>
          <td class="py-2 px-3 text-right font-num font-bold ${h.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(h.unrealizedPnL)}</td>
          <td class="py-2 px-3 text-right font-num font-bold ${h.unrealizedPnLPct >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(h.unrealizedPnLPct)}</td>
        </tr>
      `).join('')) : ''}

      ${show('ETF') ? renderTablePanel('ETF POSITIONS', etfList.length, ['ETF Name', 'Category', 'Units', 'Avg Price', 'Market Price', 'NAV', 'Prem/Disc', 'Current Value', 'Unrealised P&L', 'Return %'], etfList.map((h) => {
        const etfObj = getInstrument(h.ticker);
        const nav = etfObj ? etfObj.nav : h.currentPrice;
        const prem = etfObj ? etfObj.premiumDiscountPct : 0;
        const cat = etfObj ? etfObj.category : 'ETF';
        return `
          <tr onclick="openEtfDetail('${h.ticker}')" class="hover:bg-[#15181e] cursor-pointer">
            <td class="py-2 px-3 font-bold text-white"><span class="inline-flex items-center gap-2">${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: h.ticker, name: h.name, assetType: 'ETF', size: 22 }) : ''}<span class="font-num">${esc(h.ticker)}</span> — ${esc(h.name)}</span></td>
            <td class="py-2 px-3 text-on-surface-variant">${esc(cat)}</td>
            <td class="py-2 px-3 text-right font-num">${h.quantity}</td>
            <td class="py-2 px-3 text-right font-num text-on-surface-variant">${fmtINR(h.avgBuyPrice)}</td>
            <td class="py-2 px-3 text-right font-num text-white">${fmtINR(h.currentPrice)}</td>
            <td class="py-2 px-3 text-right font-num text-on-surface-variant">${fmtINR(nav)}</td>
            <td class="py-2 px-3 text-right font-num ${prem >= 0 ? 'text-secondary' : 'text-primary'}">${fmtSignedPct(prem)}</td>
            <td class="py-2 px-3 text-right font-num text-white font-bold">${fmtINR(h.marketValue)}</td>
            <td class="py-2 px-3 text-right font-num font-bold ${h.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(h.unrealizedPnL)}</td>
            <td class="py-2 px-3 text-right font-num font-bold ${h.unrealizedPnLPct >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(h.unrealizedPnLPct)}</td>
          </tr>
        `;
      }).join('')) : ''}

      ${show('CRYPTO') ? renderTablePanel('CRYPTO SPOT POSITIONS', cryptoList.length, ['Coin Pair', 'Tier', 'Quantity', 'Avg Buy', 'LTP', 'Current Value', 'Invested', 'Unrealised P&L', 'Return %'], cryptoList.map((h) => {
        const coin = getInstrument(h.ticker);
        const qDec = coin && coin.qtyDecimals ? coin.qtyDecimals : 4;
        const pDec = coin && coin.priceDecimals !== undefined ? coin.priceDecimals : 2;
        const tier = coin ? (coin.tierLabel || coin.sector) : 'Crypto';
        return `
          <tr onclick="openCryptoTerminal('${esc(h.ticker)}')" class="hover:bg-[#15181e] cursor-pointer">
            <td class="py-2 px-3 font-bold text-white"><span class="inline-flex items-center gap-2">${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: h.ticker, name: h.name, assetType: 'CRYPTO', size: 22 }) : ''}${esc(h.ticker)}/INR — ${esc(h.name)}</span></td>
            <td class="py-2 px-3 text-on-surface-variant">${esc(tier)}</td>
            <td class="py-2 px-3 text-right font-num">${Number(h.quantity).toFixed(qDec).replace(/\.?0+$/, '') || '0'} ${esc(h.ticker)}</td>
            <td class="py-2 px-3 text-right font-num text-on-surface-variant">${fmtINR(h.avgBuyPrice, pDec)}</td>
            <td class="py-2 px-3 text-right font-num text-white">${fmtINR(h.currentPrice, pDec)}</td>
            <td class="py-2 px-3 text-right font-num text-white font-bold">${fmtINR(h.marketValue)}</td>
            <td class="py-2 px-3 text-right font-num text-on-surface-variant">${fmtINR(h.costBasis)}</td>
            <td class="py-2 px-3 text-right font-num font-bold ${h.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(h.unrealizedPnL)}</td>
            <td class="py-2 px-3 text-right font-num font-bold ${h.unrealizedPnLPct >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(h.unrealizedPnLPct)}</td>
          </tr>
        `;
      }).join('')) : ''}

      ${show('MUTUAL_FUND') ? renderTablePanel('MUTUAL FUNDS HOLDINGS', mfList.length, ['Fund Name', 'Units', 'Avg NAV', 'Current NAV', 'Current Value', 'Invested', 'Unrealised P&L', 'Return %'], mfList.map((h) => `
        <tr onclick="openMutualFundDetail('${h.fundId}')" class="hover:bg-[#15181e] cursor-pointer">
          <td class="py-2 px-3 font-bold text-white"><span class="inline-flex items-center gap-2">${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: h.fundId, name: h.fundName, assetType: 'MUTUAL_FUND', size: 22 }) : ''}<span class="font-num">${esc(h.fundId)}</span> — ${esc(h.fundName)}</span></td>
          <td class="py-2 px-3 text-right font-num">${Number(h.units).toFixed(4)}</td>
          <td class="py-2 px-3 text-right font-num text-on-surface-variant">₹${Number(h.avgPurchaseNav).toFixed(4)}</td>
          <td class="py-2 px-3 text-right font-num text-white">₹${Number(h.currentNav).toFixed(4)}</td>
          <td class="py-2 px-3 text-right font-num text-primary font-bold">${fmtINR(h.marketValue)}</td>
          <td class="py-2 px-3 text-right font-num text-white">${fmtINR(h.costBasis)}</td>
          <td class="py-2 px-3 text-right font-num font-bold ${h.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(h.unrealizedPnL)}</td>
          <td class="py-2 px-3 text-right font-num font-bold ${h.unrealizedPnLPct >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(h.unrealizedPnLPct)}</td>
        </tr>
      `).join('')) : ''}

      ${show('BOND') ? renderTablePanel('BOND POSITIONS (INCL. BOND SIP UNDERLYING)', bondList.length, ['Bond Name', 'Qty', 'Avg Price', 'Market Price', 'Current Value', 'Maturity', 'Unrealised P&L'], bondList.map((h) => `
        <tr onclick="openBondDetail('${h.ticker}')" class="hover:bg-[#15181e] cursor-pointer">
          <td class="py-2 px-3 font-bold text-white"><span class="inline-flex items-center gap-2">${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: h.ticker, name: h.name, assetType: 'BOND', size: 22 }) : ''}<span class="font-num">${esc(h.ticker)}</span> — ${esc(h.name)}</span></td>
          <td class="py-2 px-3 text-right font-num">${h.quantity}</td>
          <td class="py-2 px-3 text-right font-num text-on-surface-variant">${fmtINR(h.avgBuyPrice)}</td>
          <td class="py-2 px-3 text-right font-num text-white">${fmtINR(h.currentPrice)}</td>
          <td class="py-2 px-3 text-right font-num text-white font-bold">${fmtINR(h.marketValue)}</td>
          <td class="py-2 px-3 text-right font-num text-on-surface-variant">${esc(h.maturityLabel || '--')}</td>
          <td class="py-2 px-3 text-right font-num font-bold ${h.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(h.unrealizedPnL)}</td>
        </tr>
      `).join('')) : ''}

      ${show('COMMODITY') ? renderTablePanel('COMMODITY POSITIONS', commList.length, ['Commodity', 'Quantity', 'Avg Price', 'Current Price', 'Current Value', 'P&L', 'Return %'], commList.map((h) => `
        <tr onclick="openAssetDetail('${h.ticker}')" class="hover:bg-[#15181e] cursor-pointer">
          <td class="py-2 px-3 font-bold text-white"><span class="inline-flex items-center gap-2">${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: h.ticker, name: h.name, assetType: 'COMMODITY', size: 22 }) : ''}${esc(h.ticker)} — ${esc(h.name)}</span></td>
          <td class="py-2 px-3 text-right"><span class="font-num">${Number(h.quantity).toFixed(2)}</span> ${esc(h.unitLower)}</td>
          <td class="py-2 px-3 text-right font-num text-on-surface-variant">${fmtINR(h.avgBuyPrice)}</td>
          <td class="py-2 px-3 text-right font-num text-white">${fmtINR(h.currentPrice)}</td>
          <td class="py-2 px-3 text-right font-num text-white font-bold">${fmtINR(h.marketValue)}</td>
          <td class="py-2 px-3 text-right font-num font-bold ${h.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(h.unrealizedPnL)}</td>
          <td class="py-2 px-3 text-right font-num font-bold ${h.unrealizedPnLPct >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(h.unrealizedPnLPct)}</td>
        </tr>
      `).join('')) : ''}

      ${show('PROPERTY') ? renderTablePanel('REAL ESTATE POSITIONS', propList.length, ['Property Name', 'Location', 'Area', 'Avg Price', 'Current Val.', 'Rental Income', 'Unrealised P&L'], propList.map((h) => `
        <tr onclick="openPropertyDetail('${h.ticker}')" class="hover:bg-[#15181e] cursor-pointer">
          <td class="py-2 px-3 font-bold text-white"><span class="inline-flex items-center gap-2">${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: h.ticker, name: h.name, assetType: 'PROPERTY', size: 22 }) : ''}<span class="font-num">${esc(h.ticker)}</span> — ${esc(h.name)}</span></td>
          <td class="py-2 px-3 text-on-surface-variant">${esc(h.city || '--')}</td>
          <td class="py-2 px-3 text-right"><span class="font-num">${h.quantity}</span> sq.ft</td>
          <td class="py-2 px-3 text-right font-num text-on-surface-variant">${fmtINR(h.avgBuyPrice)}</td>
          <td class="py-2 px-3 text-right font-num text-white font-bold">${fmtINR(h.marketValue)}</td>
          <td class="py-2 px-3 text-right font-num text-tertiary">+${fmtINR(h.earnedIncome || 0)}</td>
          <td class="py-2 px-3 text-right font-num font-bold ${h.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(h.unrealizedPnL)}</td>
        </tr>
      `).join('')) : ''}

      ${show('REIT') ? renderTablePanel('REIT POSITIONS', reitList.length, ['REIT Name', 'Units', 'Avg Cost', 'Current Price', 'Current Value', 'Distributions', 'P&L'], reitList.map((h) => `
        <tr onclick="openReitDetail('${h.ticker}')" class="hover:bg-[#15181e] cursor-pointer">
          <td class="py-2 px-3 font-bold text-white"><span class="inline-flex items-center gap-2">${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: h.ticker, name: h.name, assetType: 'REIT', size: 22 }) : ''}${esc(h.ticker)} — ${esc(h.name)}</span></td>
          <td class="py-2 px-3 text-right font-num">${h.quantity}</td>
          <td class="py-2 px-3 text-right font-num text-on-surface-variant">${fmtINR(h.avgBuyPrice)}</td>
          <td class="py-2 px-3 text-right font-num text-white">${fmtINR(h.currentPrice)}</td>
          <td class="py-2 px-3 text-right font-num text-white font-bold">${fmtINR(h.marketValue)}</td>
          <td class="py-2 px-3 text-right font-num text-tertiary">+${fmtINR(h.earnedIncome || 0)}</td>
          <td class="py-2 px-3 text-right font-num font-bold ${h.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(h.unrealizedPnL)}</td>
        </tr>
      `).join('')) : ''}

      ${show('FOREX') ? renderTablePanel('FOREX CURRENCY BALANCES', fxList.length, ['Currency', 'Quantity Held', 'Avg Acq. Rate', 'Current INR Rate', 'INR Valuation', 'Unrealised P&L'], fxList.map((b) => `
        <tr onclick="openForexDetail('${b.currency}/INR')" class="hover:bg-[#15181e] cursor-pointer">
          <td class="py-2 px-3 font-bold text-white"><span class="inline-flex items-center gap-2">${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: b.currency, name: b.currency, assetType: 'FOREX', size: 20 }) : ''}${esc(b.currency)}</span></td>
          <td class="py-2 px-3 font-num text-right font-bold text-white">${Number(b.balance).toFixed(4)}</td>
          <td class="py-2 px-3 font-num text-right text-on-surface-variant">${b.balance > 0 ? `₹${b.avgAcquisitionRate.toFixed(4)}` : '--'}</td>
          <td class="py-2 px-3 font-num text-right text-white">₹${b.currentInrRate.toFixed(4)}</td>
          <td class="py-2 px-3 font-num text-right text-primary font-bold">${fmtINR(b.marketValueInr)}</td>
          <td class="py-2 px-3 font-num text-right font-bold ${b.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(b.unrealizedPnL)}</td>
        </tr>
      `).join('')) : ''}

      ${show('MONEY_MARKET') ? renderTablePanel('MONEY MARKET INVESTMENTS', mmList.length, ['Instrument', 'Principal / Face', 'Yield %', 'Accrued Int.', 'Maturity Date', 'Exp. Maturity Val', 'Status'], mmList.map((pos) => `
        <tr onclick="openMoneyMarketDetail('${pos.instrumentId}')" class="hover:bg-[#15181e] cursor-pointer">
          <td class="py-2 px-3 font-bold text-white"><span class="inline-flex items-center gap-2">${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: pos.instrumentId, name: pos.instrumentName, assetType: 'MONEY_MARKET', size: 22 }) : ''}<span class="font-num">${esc(pos.instrumentId)}</span> — ${esc(pos.instrumentName)}</span></td>
          <td class="py-2 px-3 font-num text-right text-white">${fmtINR(pos.principal)}</td>
          <td class="py-2 px-3 font-num text-right text-tertiary font-bold">${pos.annualYieldPct.toFixed(2)}%</td>
          <td class="py-2 px-3 text-right text-tertiary">${pos.status === 'ACTIVE' ? `<span class="font-num">${fmtSignedINR(pos.accruedInterest)}</span>` : 'Settled'}</td>
          <td class="py-2 px-3 font-num text-on-surface-variant">${esc(pos.maturityDateLabel)}</td>
          <td class="py-2 px-3 font-num text-right text-primary font-bold">${fmtINR(pos.status === 'ACTIVE' ? pos.expectedMaturityProceeds : pos.settledAmount)}</td>
          <td class="py-2 px-3 text-center">${global.BadgeUI ? global.BadgeUI.renderOrderStatus(pos.status, 'xs') : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(pos.status)}</span>`}</td>
        </tr>
      `).join('')) : ''}

      ${show('FD') ? renderTablePanel('FIXED DEPOSITS', fdList.length, ['Provider', 'Principal', 'Rate %', 'Tenure', 'Accrued Interest', 'Maturity Month', 'Est. Maturity', 'Status'], fdList.map((fd) => `
        <tr class="hover:bg-[#15181e]">
          <td class="py-2 px-3 font-bold text-white"><span class="inline-flex items-center gap-2">${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: fd.providerId || fd.id, name: fd.providerName, assetType: 'FD', size: 22 }) : ''}<span class="font-num">${esc(fd.id)}</span> · ${esc(fd.providerName)}</span></td>
          <td class="py-2 px-3 font-num text-right text-white">${fmtINR(fd.principal, 0)}</td>
          <td class="py-2 px-3 font-num text-right text-tertiary font-bold">${fd.annualRatePct.toFixed(2)}%</td>
          <td class="py-2 px-3 font-num text-right">${fd.tenureMonths}M</td>
          <td class="py-2 px-3 font-num text-right text-tertiary">+${fmtINR(fd.accruedInterest || 0)}</td>
          <td class="py-2 px-3 font-num text-right">M${fd.maturitySimMonth.toFixed(1)}</td>
          <td class="py-2 px-3 font-num text-right text-primary font-bold">${fmtINR(fd.estimatedMaturityAmount, 0)}</td>
          <td class="py-2 px-3 text-center">${global.BadgeUI ? global.BadgeUI.renderOrderStatus(fd.status, 'xs') : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(fd.status)}</span>`}</td>
        </tr>
      `).join('')) : ''}
    `;
  }

  function renderTablePanel(title, count, headers, rowsHtml) {
    return `
      <div class="terminal-panel overflow-hidden">
        <div class="panel-header justify-between">
          <span>${esc(title)} (<span class="font-num">${count}</span>)</span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-[12px] whitespace-nowrap">
            <thead class="bg-[#15181e] text-[10px] text-on-surface-variant border-b border-outline uppercase">
              <tr>${headers.map((h) => `<th class="py-2 px-3">${esc(h)}</th>`).join('')}</tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${count === 0 ? `<tr><td colspan="${headers.length}" class="py-5 text-center text-on-surface-variant">No positions in this category.</td></tr>` : rowsHtml}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 3. ACTIVITY SECTION (Consolidated Ledger & Team Attribution)
  // =========================================================================
  function renderActivitySection(s, ui) {
    const txns = (state.transactions || []).filter((t) => {
      if (ui.activityMarket !== 'ALL' && (t.assetType || 'EQUITY') !== ui.activityMarket) return false;
      if (ui.activityType !== 'ALL' && (t.side || '') !== ui.activityType) return false;
      if (ui.activitySearch && !(t.ticker || '').toLowerCase().includes(ui.activitySearch.toLowerCase()) && !(t.name || '').toLowerCase().includes(ui.activitySearch.toLowerCase())) return false;
      return true;
    });

    const totalVal = round2(txns.reduce((acc, t) => acc + (t.orderValue || t.totalAmount || 0), 0));

    return `
      <div class="terminal-panel p-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div class="flex flex-wrap items-center gap-2">
          <input type="text" value="${esc(ui.activitySearch)}" oninput="setActivitySearch(this.value)" placeholder="Search ticker or instrument..." class="bg-[#060708] border border-outline rounded px-2.5 py-1 text-white outline-none w-48"/>
          <select onchange="setActivityMarket(this.value)" class="bg-[#060708] border border-outline rounded px-2.5 py-1 text-white outline-none">
            <option value="ALL" ${ui.activityMarket === 'ALL' ? 'selected' : ''}>All Markets</option>
            <option value="EQUITY" ${ui.activityMarket === 'EQUITY' ? 'selected' : ''}>Equity</option>
            <option value="CRYPTO" ${ui.activityMarket === 'CRYPTO' ? 'selected' : ''}>Crypto</option>
            <option value="ETF" ${ui.activityMarket === 'ETF' ? 'selected' : ''}>ETFs</option>
            <option value="COMMODITY" ${ui.activityMarket === 'COMMODITY' ? 'selected' : ''}>Commodities</option>
            <option value="BOND" ${ui.activityMarket === 'BOND' ? 'selected' : ''}>Bonds</option>
            <option value="FD" ${ui.activityMarket === 'FD' ? 'selected' : ''}>Fixed Deposits</option>
            <option value="FOREX" ${ui.activityMarket === 'FOREX' ? 'selected' : ''}>Forex</option>
            <option value="MONEY_MARKET" ${ui.activityMarket === 'MONEY_MARKET' ? 'selected' : ''}>Money Market</option>
            <option value="MUTUAL_FUND" ${ui.activityMarket === 'MUTUAL_FUND' ? 'selected' : ''}>Mutual Funds</option>
          </select>
          <select onchange="setActivityType(this.value)" class="bg-[#060708] border border-outline rounded px-2.5 py-1 text-white outline-none">
            <option value="ALL" ${ui.activityType === 'ALL' ? 'selected' : ''}>All Types</option>
            <option value="BUY" ${ui.activityType === 'BUY' ? 'selected' : ''}>BUY</option>
            <option value="SELL" ${ui.activityType === 'SELL' ? 'selected' : ''}>SELL</option>
            <option value="REDEEM" ${ui.activityType === 'REDEEM' ? 'selected' : ''}>MATURITY / REDEEM</option>
            <option value="COUPON" ${ui.activityType === 'COUPON' ? 'selected' : ''}>INCOME / COUPON</option>
          </select>
        </div>
        <div class="flex items-center gap-3">
          <span class="text-on-surface-variant">Team: <strong class="font-num text-white">${esc(state.teamId || 'TEAM-01')}</strong> (<span class="font-num">${txns.length}</span> txns • <span class="font-num">${fmtINR(totalVal, 0)}</span>)</span>
          <button onclick="exportTransactionsCSV()" class="px-2.5 py-1 bg-primary text-black font-bold rounded cursor-pointer">EXPORT CSV</button>
        </div>
      </div>

      ${renderTablePanel('CONSOLIDATED ACTIVITY LEDGER', txns.length, ['Time', 'Instrument', 'Market', 'Type', 'Qty', 'Price / NAV', 'Gross', 'Fee', 'Team Member', 'Status'], txns.slice(0, 60).map((t) => `
        <tr class="hover:bg-[#15181e]">
          <td class="py-2 px-3 font-num text-on-surface-variant">${esc(t.time)}</td>
          <td class="py-2 px-3 font-bold text-white"><span class="inline-flex items-center gap-2">${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: t.ticker, name: t.name, assetType: t.assetType || 'EQUITY', size: 20 }) : ''}${esc(t.ticker)} — ${esc(t.name)}</span></td>
          <td class="py-2 px-3 text-on-surface-variant text-[10px]">${esc(t.assetType || 'EQUITY')}</td>
          <td class="py-2 px-3 font-bold ${t.side === 'BUY' || t.side === 'DEPOSIT' ? 'text-primary' : 'text-tertiary'}">${esc(t.type || t.side)}</td>
          <td class="py-2 px-3 font-num text-right">${t.assetType === 'CRYPTO' ? (Number(t.quantity).toFixed(4).replace(/\.?0+$/, '') || '0') : t.quantity}</td>
          <td class="py-2 px-3 font-num text-right">${fmtINR(t.price)}</td>
          <td class="py-2 px-3 font-num text-right text-white">${fmtINR(t.orderValue || t.totalAmount)}</td>
          <td class="py-2 px-3 font-num text-right text-secondary">${fmtINR(t.totalFee || t.fee || 0)}</td>
          <td class="py-2 px-3 font-num text-on-surface-variant">${esc(t.teamId || state.teamId || 'TEAM-01')}</td>
          <td class="py-2 px-3 text-center">${global.BadgeUI ? global.BadgeUI.renderOrderStatus(t.status || 'FILLED', 'xs') : `<span class="bs-badge bs-badge--xs bs-badge--success">${esc(t.status || 'FILLED')}</span>`}</td>
        </tr>
      `).join(''))}
    `;
  }

  function applyPortfolioAllocFocus(id, showTip) {
    const item = latestAllocSnapshot.items.find((it) => it.id === id);
    if (!item) return;
    state.ui.portfolioAllocActiveId = id;

    const wedge = document.getElementById('alloc-active-wedge');
    const halo = document.getElementById('alloc-zero-halo');
    const d = latestAllocSnapshot.activeSlicePaths[id] || '';
    if (wedge) {
      if (d) {
        wedge.setAttribute('d', d);
        wedge.setAttribute('fill', item.color);
        wedge.setAttribute('opacity', '1');
      } else {
        wedge.setAttribute('opacity', '0');
      }
    }
    if (halo) {
      if (d) {
        halo.setAttribute('opacity', '0');
      } else {
        halo.setAttribute('stroke', item.color);
        halo.setAttribute('opacity', '0.65');
      }
    }

    const cVal = document.getElementById('alloc-center-val');
    const cLbl = document.getElementById('alloc-center-lbl');
    if (cVal) cVal.textContent = `${item.alloc.toFixed(1)}%`;
    if (cLbl) cLbl.textContent = item.label;

    document.querySelectorAll('[data-alloc-btn]').forEach((btn) => {
      const btnId = btn.getAttribute('data-alloc-btn');
      const sel = btnId === id;
      btn.className = `w-full flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[11px] transition-colors cursor-pointer border ${sel ? 'bg-[#1b2028] text-white font-semibold border-[#30363d]' : 'bg-transparent hover:bg-[#15181e]/75 text-[#8b949e] border-transparent'}`;
      if (btn.lastElementChild) {
        btn.lastElementChild.className = `font-num shrink-0 ml-2 ${sel ? 'text-white' : 'text-[#e6edf3]/80'}`;
      }
    });

    const fLbl = document.getElementById('alloc-footer-label');
    const fMeta = document.getElementById('alloc-footer-meta');
    const fBtn = document.getElementById('alloc-filter-btn');
    if (fLbl) fLbl.textContent = item.label;
    if (fMeta) fMeta.textContent = `(${fmtINR(item.mv)} · ${item.alloc.toFixed(1)}%)`;
    if (fBtn) {
      const target = item.id === 'CASH' ? 'ALL' : item.id;
      fBtn.setAttribute('onclick', `openPositionsForMarket('${target}')`);
      fBtn.textContent = item.id === 'CASH' ? 'All Positions →' : 'Positions →';
    }

    const tip = document.getElementById('alloc-chart-tooltip');
    if (tip) {
      if (showTip) {
        const tTitle = document.getElementById('alloc-tip-title');
        const tDot = document.getElementById('alloc-tip-dot');
        const tVal = document.getElementById('alloc-tip-val');
        const tPct = document.getElementById('alloc-tip-pct');
        if (tTitle) tTitle.textContent = item.label;
        if (tDot && tDot.style) tDot.style.background = item.color;
        if (tVal) tVal.textContent = fmtINR(item.mv);
        if (tPct) tPct.textContent = `${item.alloc.toFixed(1)}%`;
        tip.classList.remove('hidden');
      } else {
        tip.classList.add('hidden');
      }
    }
  }

  // Global Handlers
  global.hoverPortfolioAlloc = function (id, showTip) {
    applyPortfolioAllocFocus(id, Boolean(showTip));
  };
  global.hidePortfolioAllocTooltip = function () {
    const tip = document.getElementById('alloc-chart-tooltip');
    if (tip) tip.classList.add('hidden');
  };
  global.handlePortfolioAllocClick = function (id, source) {
    applyPortfolioAllocFocus(id, source === 'slice');
  };
  global.setPortfolioTab = function (tab) {
    state.ui.portfolioTab = tab;
    renderPortfolioView();
  };
  global.setPortfolioTimeframe = function (tf) {
    state.ui.portfolioTimeframe = tf;
    renderPortfolioView();
  };
  global.openPositionsForMarket = function (mktId) {
    state.ui.portfolioTab = 'positions';
    state.ui.positionsFilter = mktId;
    renderPortfolioView();
  };
  global.setPositionsFilter = function (f) {
    state.ui.positionsFilter = f;
    renderPortfolioView();
  };
  global.setActivityMarket = function (m) {
    state.ui.activityMarket = m;
    renderPortfolioView();
  };
  global.setActivityType = function (tp) {
    state.ui.activityType = tp;
    renderPortfolioView();
  };
  global.setActivitySearch = function (q) {
    state.ui.activitySearch = q;
    renderPortfolioView();
  };

  global.PortfolioUI = {
    renderPortfolioView
  };
})(typeof window !== 'undefined' ? window : globalThis);
