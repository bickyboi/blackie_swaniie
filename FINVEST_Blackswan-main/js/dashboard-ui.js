/**
 * Dashboard UI — Reference-Matched Multi-Asset Trading Terminal Layout
 * 1. Upper-Left 2x2 Instrument Cards + Upper-Right Portfolio Allocation (Vertical Bars)
 * 2. Lower-Left Portfolio Performance Chart (68%) + Lower-Right Holdings & Balance (32%)
 * 3. Secondary Lower Row: Recent Transactions, Market Intelligence & Team Rank
 */
(function (global) {
  'use strict';

  const { fmtINR, fmtSignedPct: fmtPct } = global.MarketUtils || {
    fmtINR: (val) => {
      const n = Number(val || 0);
      return `${n < 0 ? '-' : ''}₹${Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    },
    fmtSignedPct: (val) => {
      const n = Number(val || 0);
      return `${n > 0 ? '+' : ''}${n.toFixed(2)}%`;
    }
  };

  let perfRange = 'FULL'; // '1H' | '3H' | '6H' | 'FULL'
  let holdingsTab = 'all'; // 'all' | 'market' | 'top'
  let txnTab = 'all'; // 'all' | 'buy' | 'sell' | 'income' | 'other'

  let selectedTimelineIdx = 0;

  function fmtCompactINR(val) {
    const n = Number(val || 0);
    if (Math.abs(n) >= 100000) return `₹${(n / 100000).toFixed(2)}L`;
    if (Math.abs(n) >= 1000) return `₹${(n / 1000).toFixed(1)}k`;
    return `₹${n.toFixed(0)}`;
  }

  function buildPerfChartSvg(snapshots, startingCapital, currentVal, intervals) {
    const times = Array.isArray(intervals) && intervals.length >= 2
      ? intervals
      : ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00'];

    const rawVals = (Array.isArray(snapshots) && snapshots.length >= 1)
      ? snapshots.map((s) => Number(s.totalValue || s.value || currentVal))
      : [startingCapital, currentVal];

    const minV = Math.min(...rawVals, startingCapital) * 0.998;
    const maxV = Math.max(...rawVals, startingCapital) * 1.002;
    const span = Math.max(100, maxV - minV);

    const w = 640;
    const h = 165;
    const padL = 56;
    const padR = 14;
    const padT = 12;
    const padB = 12;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const yTicks = [1, 0.75, 0.5, 0.25, 0].map((t) => {
      const val = minV + t * span;
      const y = padT + (1 - t) * plotH;
      return { val, y };
    });

    const vGridCount = Math.min(7, times.length);
    const vGrids = Array.from({ length: vGridCount }, (_, i) => {
      const x = padL + (i / Math.max(1, vGridCount - 1)) * plotW;
      return x;
    });

    const pts = rawVals.map((v, i) => {
      const x = padL + (rawVals.length === 1 ? 0 : (i / (rawVals.length - 1)) * plotW);
      const y = padT + (1 - (v - minV) / span) * plotH;
      return { x, y, v };
    });
    const polyPts = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const lastPt = pts[pts.length - 1];
    const refY = padT + (1 - (startingCapital - minV) / span) * plotH;

    const activeIdx = Math.min(selectedTimelineIdx, times.length - 1);
    const activeSnapVal = rawVals[Math.min(activeIdx, rawVals.length - 1)] ?? currentVal;
    const activeDiff = activeSnapVal - startingCapital;
    const activePct = ((activeIdx + 0.5) / Math.max(1, times.slice(0, 7).length)) * 100;

    return `
      <div class="flex flex-col gap-2">
        <div class="relative" onmousemove="onDashboardChartHover(event, ${startingCapital}, ${minV}, ${maxV})" onmouseleave="onDashboardChartLeave()">
          <svg viewBox="0 0 ${w} ${h}" class="w-full h-44 overflow-visible">
            <!-- Vertical Grid Lines -->
            ${vGrids.map((x) => `<line x1="${x.toFixed(1)}" y1="${padT}" x2="${x.toFixed(1)}" y2="${h - padB}" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>`).join('')}
            <!-- Y-Axis Labels -->
            ${yTicks.map((tk) => `<text x="4" y="${(tk.y + 3).toFixed(1)}" fill="#6b7280" font-size="10" font-family="IBM Plex Mono, monospace">${fmtCompactINR(tk.val)}</text>`).join('')}
            <!-- Starting Capital Reference Line -->
            <line x1="${padL}" y1="${refY.toFixed(1)}" x2="${w - padR}" y2="${refY.toFixed(1)}" stroke="rgba(255,255,255,0.14)" stroke-dasharray="3 3" stroke-width="1"/>
            <!-- Electric Blue Performance Line (No Cyan Fill) -->
            <polyline fill="none" stroke="#2563eb" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round" points="${polyPts}"/>
            <!-- Hover Crosshair -->
            <line id="dash-chart-crosshair" x1="0" y1="${padT}" x2="0" y2="${h - padB}" stroke="rgba(255,255,255,0.22)" stroke-dasharray="2 2" stroke-width="1" class="hidden"/>
            <!-- Current Point Marker -->
            <circle cx="${lastPt.x.toFixed(1)}" cy="${lastPt.y.toFixed(1)}" r="3.5" fill="#2563eb" stroke="rgba(37,99,235,0.35)" stroke-width="6"/>
          </svg>
          <div id="dash-chart-tooltip" class="hidden pointer-events-none absolute top-2 bg-[#1e222b] border border-white/10 rounded-md px-2.5 py-1.5 shadow-lg text-[10px] text-white z-20"></div>
        </div>

        <!-- Bottom Event Timeline Scrubber -->
        <div class="pl-14 pr-3 relative pt-5 flex flex-col gap-1.5">
          <div style="left: calc(${activePct.toFixed(1)}% - 40px);" class="absolute top-0 bg-[#1e222b] border border-white/10 rounded px-2 py-0.5 text-[10px] text-white whitespace-nowrap shadow">
            ${activeDiff >= 0 ? 'Earned ' : ''}<span class="font-num ${activeDiff >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${activeDiff >= 0 ? '+' : ''}${fmtINR(activeDiff)}</span>
          </div>
          <div class="flex items-center gap-1">
            ${times.slice(0, 7).map((t, idx) => `
              <div onclick="selectDashboardTimeline(${idx})" class="flex-1 flex items-center gap-1 cursor-pointer group" title="${t} • ${fmtINR(rawVals[Math.min(idx, rawVals.length - 1)] ?? currentVal)}">
                <div class="h-2 flex-1 rounded-sm transition-colors ${idx === activeIdx ? 'bg-blue-600/40 border border-blue-500/50' : 'bg-[#1c2028] group-hover:bg-[#252a34]'}"></div>
                <div class="w-2 h-2 rotate-45 shrink-0 ${idx === activeIdx ? 'bg-white' : 'bg-[#363c48]'}"></div>
              </div>
            `).join('')}
          </div>
          <div class="flex items-center justify-between text-[10px] font-num text-[#6b7280]">
            ${times.slice(0, 7).map((t, idx) => `<span class="${idx === activeIdx ? 'text-white font-semibold' : ''}">${t}</span>`).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function toArr(v) {
    return Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : []);
  }

  function pickHoldingOrMarketCard(holdings, assetType, catalogList, cfg) {
    const typeKey = String(assetType).toUpperCase();
    const matchedHoldings = (Array.isArray(holdings) ? holdings : [])
      .filter((h) => String(h.assetType || (typeKey === 'EQUITY' ? 'EQUITY' : '')).toUpperCase() === typeKey && Number(h.quantity ?? h.qty ?? 0) > 0)
      .sort((a, b) => Number(b.marketValue ?? b.currentValue ?? 0) - Number(a.marketValue ?? a.currentValue ?? 0));

    if (matchedHoldings.length > 0) {
      const top = matchedHoldings[0];
      const sym = top.ticker || top.symbol || top.id || typeKey;
      const obj = catalogList.find((x) => x.id === sym || x.ticker === sym || x.symbol === sym);
      const qty = Number(top.quantity ?? top.qty ?? 0);
      const val = Number(top.marketValue ?? top.currentValue ?? 0);
      const ret = Number(top.unrealizedPnLPct ?? top.returnPct ?? 0);
      const navId = (obj && (cfg.useIdForDetail ? obj.id : null)) || sym;
      return {
        symbol: sym,
        name: top.name || (obj && obj.name) || sym,
        tag: typeKey,
        unit: cfg.formatUnit(qty, obj),
        price: fmtINR(val),
        chgPct: fmtPct(ret),
        isUp: ret >= 0,
        onclick: `${cfg.detailFn}('${navId}')`
      };
    }

    const fallback = cfg.pickFallback(catalogList);
    if (!fallback) return null;
    const sym = fallback.symbol || fallback.ticker || fallback.id || typeKey;
    const p = Number(fallback.ltp ?? fallback.currentPrice ?? fallback.price ?? fallback.nav ?? 0);
    const chg = Number(fallback.pctChange ?? fallback.changePct ?? fallback.dayChangePct ?? 0);
    const navId = (cfg.useIdForDetail ? fallback.id : null) || sym;
    return {
      symbol: sym,
      name: fallback.name || fallback.companyName || sym,
      tag: typeKey,
      unit: cfg.formatUnit(0, fallback),
      price: fmtINR(p),
      chgPct: fmtPct(chg),
      isUp: chg >= 0,
      onclick: `${cfg.detailFn}('${navId}')`
    };
  }

  function pickTopInstruments(state, holdings) {
    const cards = [];
    const stocks = (global.MarketState && typeof global.MarketState.getAllStocks === 'function')
      ? global.MarketState.getAllStocks()
      : toArr(state.universe);
    const eqCard = pickHoldingOrMarketCard(holdings, 'EQUITY', stocks, {
      detailFn: 'openStockDetail',
      pickFallback: (list) => list[0],
      formatUnit: (q) => `${q.toLocaleString('en-IN')} ${q === 1 ? 'Share' : 'Shares'}`
    });
    if (eqCard) cards.push(eqCard);

    const comList = toArr(state.commodities);
    const comCard = pickHoldingOrMarketCard(holdings, 'COMMODITY', comList, {
      detailFn: 'openCommodityDetail',
      pickFallback: (list) => list.find((c) => /gold/i.test(c.name || c.symbol || '')) || list[0],
      formatUnit: (q, obj) => {
        const base = (obj && obj.unit) || 'Gram';
        const lbl = q === 1 ? base : (base === 'Gram' ? 'Grams' : base === 'Barrel' ? 'Barrels' : base);
        return `${q.toLocaleString('en-IN')} ${lbl}`;
      }
    });
    if (comCard) cards.push(comCard);

    const etfList = toArr(state.etfs);
    const etfCard = pickHoldingOrMarketCard(holdings, 'ETF', etfList, {
      detailFn: 'openEtfDetail',
      useIdForDetail: true,
      pickFallback: (list) => list[0],
      formatUnit: (q) => `${q.toLocaleString('en-IN')} ${q === 1 ? 'Unit' : 'Units'}`
    });
    if (etfCard) cards.push(etfCard);
    const fxList = toArr(state.forexPairs || state.forex);
    const usdinr = fxList.find((p) => /USD.*INR/i.test(p.pair || p.symbol || '')) || fxList[0];
    if (usdinr) {
      const chg = Number(usdinr.pctChange ?? usdinr.changePct ?? usdinr.dayChangePct ?? 0);
      const fxRate = usdinr.ltp ?? usdinr.rate ?? usdinr.price ?? usdinr.spotRate ?? usdinr.bid;
      cards.push({
        symbol: usdinr.pair || usdinr.symbol || 'USD/INR',
        name: 'Spot FX',
        tag: 'FOREX',
        price: fxRate !== undefined && fxRate !== null ? `₹${Number(fxRate).toFixed(2)}` : '—',
        chgPct: fmtPct(chg),
        isUp: chg >= 0,
        onclick: `navigateTo('markets')`
      });
    }
    return cards.slice(0, 4);
  }

  function renderDashboardView() {
    const root = document.getElementById('dashboard-dynamic-root');
    const state = (global.MarketState && global.MarketState.state) || (global.MarketEngine && typeof global.MarketEngine.getState === 'function' ? global.MarketEngine.getState() : null);
    if (!root) return;
    if (!state) {
      root.innerHTML = '<div class="terminal-panel p-4 text-on-surface-variant text-[12px]">Initializing MarketState...</div>';
      return;
    }
    try {
    const clk = state.simClock || { currentSimMonth: 0, simRound: 1 };
    const summary = (global.PortfolioEngine && typeof global.PortfolioEngine.getPortfolioSummary === 'function') ? global.PortfolioEngine.getPortfolioSummary() : null;
    const startingCap = Number((summary && summary.initialCapital) ?? state.initialCapital ?? state.startingCapital ?? 1000000);
    const cash = Number((summary && (summary.cash ?? summary.cashBalance ?? summary.availableCash)) ?? state.cash ?? state.cashBalance ?? state.availableCash ?? startingCap);

    const totalValue = summary ? Number(summary.totalPortfolioValue || cash) : cash;
    const totalPnl = totalValue - startingCap;
    const eventReturnPct = startingCap > 0 ? (totalPnl / startingCap) * 100 : 0;

    const holdings = ((summary && Array.isArray(summary.holdings)) ? summary.holdings : []).filter((h) => Number(h.quantity ?? h.qty ?? 0) > 0);
    const lb = (global.PortfolioEngine && typeof global.PortfolioEngine.getLeaderboardStandings === 'function')
      ? global.PortfolioEngine.getLeaderboardStandings()
      : { rank: state.teamRank || 1, totalTeams: state.totalTeams || 50, userEntry: { returnPct: eventReturnPct, trades: 0 }, gapToNext: 0 };
    const txns = Array.isArray(state.transactions) ? state.transactions.slice(0, 5) : [];
    const calEvents = global.EconomicCalendarEngine ? global.EconomicCalendarEngine.getDashboardEvents(3) : [];
    const newsItems = Array.isArray(state.news) ? state.news.slice(0, 3) : [];

    const cards = pickTopInstruments(state, holdings);

    // Build asset-class allocation from actual holdings + cash, reconciling to totalValue
    const byMarket = {};
    holdings.forEach((h) => {
      const m = h.assetType || h.market || 'Equity';
      byMarket[m] = (byMarket[m] || 0) + Number(h.marketValue ?? h.currentValue ?? 0);
    });
    const holdingsSum = Object.values(byMarket).reduce((a, b) => a + b, 0);
    const otherInvested = Math.max(0, totalValue - cash - holdingsSum);
    if (otherInvested > 0.5) {
      byMarket['Invested Assets'] = (byMarket['Invested Assets'] || 0) + otherInvested;
    }
    const allocRows = Object.keys(byMarket)
      .filter((m) => byMarket[m] > 0.01)
      .sort((a, b) => byMarket[b] - byMarket[a])
      .map((m) => ({
        label: m,
        value: byMarket[m],
        pct: totalValue > 0 ? (byMarket[m] / totalValue) * 100 : 0
      }));
    allocRows.unshift({
      label: 'Available Cash',
      value: cash,
      pct: totalValue > 0 ? (cash / totalValue) * 100 : 100
    });

    let filteredHoldings = holdings.slice();
    if (holdingsTab === 'top') {
      filteredHoldings.sort((a, b) => Number(b.unrealizedPnLPct ?? b.returnPct ?? 0) - Number(a.unrealizedPnLPct ?? a.returnPct ?? 0));
    } else if (holdingsTab === 'market') {
      filteredHoldings.sort((a, b) => String(a.assetType || a.market || '').localeCompare(String(b.assetType || b.market || '')));
    }

    const tickerItems = [];
    toArr(state.indices).slice(0, 3).forEach((idx) => {
      const v = Number(idx.ltp ?? idx.currentValue ?? idx.value ?? idx.price ?? 0);
      tickerItems.push({ label: idx.name || idx.symbol, val: v.toLocaleString('en-IN', { maximumFractionDigits: 2 }), pct: Number(idx.pctChange ?? idx.changePct ?? idx.dayChangePct ?? 0) });
    });
    toArr(state.commodities).slice(0, 3).forEach((c) => {
      const v = Number(c.ltp ?? c.currentPrice ?? c.price ?? 0);
      tickerItems.push({ label: c.symbol || c.name, val: fmtINR(v), pct: Number(c.pctChange ?? c.changePct ?? c.dayChangePct ?? 0) });
    });
    toArr(state.forexPairs || state.forex).slice(0, 2).forEach((fx) => {
      const v = fx.ltp ?? fx.rate ?? fx.price ?? fx.spotRate ?? fx.bid;
      tickerItems.push({ label: fx.pair || fx.symbol, val: v !== undefined && v !== null ? `₹${Number(v).toFixed(2)}` : '—', pct: Number(fx.pctChange ?? fx.changePct ?? fx.dayChangePct ?? 0) });
    });

    const eq = cards.find((c) => c.tag === 'EQUITY') || { symbol: 'HDFCBANK', name: 'HDFC Bank', unit: '0 Shares', price: '—', chgPct: '0.00%', isUp: true, onclick: "navigateTo('markets')" };
    const com = cards.find((c) => c.tag === 'COMMODITY') || { symbol: 'GOLD', name: 'Gold', unit: '0 Grams', price: '—', chgPct: '0.00%', isUp: true, onclick: "navigateTo('markets')" };
    const etf = cards.find((c) => c.tag === 'ETF') || { symbol: 'ETF-EQ-01', name: 'Nifty 50 ETF', unit: '0 Units', price: '—', chgPct: '0.00%', isUp: true, onclick: "navigateTo('markets')" };
    const fx = cards.find((c) => c.tag === 'FOREX') || { symbol: 'USD/INR', name: 'Spot FX', price: '—', chgPct: '0.00%', isUp: true, onclick: "navigateTo('markets')" };

    root.innerHTML = `
      <!-- TOP HORIZONTAL MARKET TICKER -->
      <div class="terminal-panel px-3 py-1.5 flex items-center gap-4 overflow-x-auto whitespace-nowrap text-[11px]">
        ${tickerItems.map((t) => `
          <div class="flex items-center gap-1.5 shrink-0">
            <span class="text-on-surface-variant">${t.label}</span>
            <span class="font-num text-white font-semibold">${t.val}</span>
            <span class="font-num ${t.pct >= 0 ? 'text-tertiary' : 'text-danger'}">${fmtPct(t.pct)}</span>
          </div>
        `).join('<span class="text-outline">|</span>')}
      </div>

      <!-- UPPER ROW: 2x2 Reference-Matched Instrument Cards (Left ~42%) + Portfolio Allocation (Right ~58%) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div class="lg:col-span-5 grid grid-cols-2 gap-3">
          ${[
            { item: eq, unit: eq.unit || '0 Shares', icon: 'account_balance', iconBg: 'rgba(34,197,94,0.14)', iconColor: '#22c55e', borderGrad: 'linear-gradient(135deg, rgba(34,197,94,0.45) 0%, rgba(38,39,48,0.85) 38%, rgba(38,39,48,0.85) 100%)' },
            { item: com, unit: com.unit || '0 Grams', icon: 'diamond', iconBg: 'rgba(20,184,166,0.14)', iconColor: '#14b8a6', borderGrad: 'linear-gradient(225deg, rgba(20,184,166,0.45) 0%, rgba(38,39,48,0.85) 38%, rgba(38,39,48,0.85) 100%)' },
            { item: etf, unit: etf.unit || '0 Units', icon: 'layers', iconBg: 'rgba(59,130,246,0.14)', iconColor: '#3b82f6', borderGrad: 'linear-gradient(45deg, rgba(59,130,246,0.45) 0%, rgba(38,39,48,0.85) 38%, rgba(38,39,48,0.85) 100%)' },
            { item: fx, unit: '1 USD', icon: 'currency_exchange', iconBg: 'rgba(234,179,8,0.14)', iconColor: '#eab308', borderGrad: 'linear-gradient(315deg, rgba(234,179,8,0.45) 0%, rgba(38,39,48,0.85) 38%, rgba(38,39,48,0.85) 100%)' }
          ].map(({ item, unit, icon, iconBg, iconColor, borderGrad }) => `
            <div onclick="${item.onclick}" style="background: ${borderGrad}; padding: 1px; border-radius: 12px;" class="cursor-pointer transition-opacity hover:opacity-95">
              <div style="background: #17171D; border-radius: 11px;" class="p-3.5 h-full flex flex-col justify-between gap-3">
                <div class="flex items-center gap-2.5">
                  ${global.AssetLogos
                    ? global.AssetLogos.renderAssetLogo({ symbol: item.symbol, name: item.name, assetType: item.tag, size: 32 })
                    : `<div style="background: ${iconBg}; color: ${iconColor};" class="w-8 h-8 rounded-full flex items-center justify-center shrink-0"><span class="material-symbols-outlined text-[16px]">${icon}</span></div>`
                  }
                  <div class="min-w-0">
                    <div class="text-[12px] font-semibold text-white leading-tight truncate">${item.symbol}</div>
                    <div class="text-[11px] text-[#8b95a5] leading-tight truncate">${item.name}</div>
                  </div>
                </div>
                <div class="text-[20px] font-num font-bold text-white tracking-tight leading-none">${item.price}</div>
                <div class="flex items-center justify-between text-[11px]">
                  <span class="text-[#8b95a5]">${String(unit || '').replace(/^([+-]?[\d.,]+)/, '<span class="font-num">$1</span>')}</span>
                  <span class="font-num ${item.isUp ? 'text-emerald-400' : 'text-rose-400'}">${item.chgPct}</span>
                </div>
              </div>
            </div>
          `).join('')}
        </div>

        <div class="lg:col-span-7 terminal-panel p-4 flex flex-col justify-between gap-3">
          <div class="flex items-center justify-between">
            <div class="text-[14px] font-semibold text-white">Portfolio Value</div>
            <div class="text-right font-num">
              <span class="text-[15px] font-semibold text-white">${fmtINR(totalValue)}</span>
              <span class="text-[10px] text-on-surface-variant ml-2">M${Number(clk.currentSimMonth || 0).toFixed(1)} • R${clk.simRound || 1}</span>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
            <!-- Left (~40%): 3 Compact Asset Rows -->
            <div class="sm:col-span-5 flex flex-col gap-2">
              ${allocRows.slice(0, 3).map((r) => `
                <div class="flex items-center justify-between px-3 py-2 rounded-lg bg-[#15181e] border border-outline text-[11px]">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <div class="w-7 h-7 rounded-full bg-primary/15 text-primary flex items-center justify-center shrink-0">
                      <span class="material-symbols-outlined text-[14px]">${r.label === 'Available Cash' ? 'account_balance_wallet' : 'pie_chart'}</span>
                    </div>
                    <div class="min-w-0">
                      <div class="text-white font-medium truncate">${r.label}</div>
                      <div class="text-[10px] text-on-surface-variant"><span class="font-num">${r.pct.toFixed(1)}%</span> weight</div>
                    </div>
                  </div>
                  <span class="font-num text-white shrink-0 ml-2">${fmtINR(r.value)}</span>
                </div>
              `).join('')}
            </div>

            <!-- Right (~60%): Narrow Vertical Bars (Blue Invested + Cyan Cash + Diagonal-Striped Benchmark Cap) -->
            <div class="sm:col-span-7 flex items-end justify-between gap-2 h-36 px-2 pt-2">
              ${(() => {
                const snaps = Array.isArray(state.portfolioHistory) ? state.portfolioHistory : [];
                const cols = (state.eventSchedule && Array.isArray(state.eventSchedule.intervals) && state.eventSchedule.intervals.length > 0)
                  ? state.eventSchedule.intervals.slice(0, 7)
                  : ['09–10', '10–11', '11–12', '12–13', '13–14', '14–15', '15–16'];
                return cols.map((lbl, idx) => {
                  const snap = snaps[idx] || (idx === 0 ? { totalValue, cash } : null);
                  if (!snap) {
                    return `
                      <div class="flex flex-col items-center gap-1.5 flex-1 h-full justify-end" title="${lbl}: Pending simulation period">
                        <div class="w-2.5 rounded-full opacity-30" style="height: 55%; background: repeating-linear-gradient(-45deg, rgba(255,255,255,0.12) 0 3px, rgba(255,255,255,0.02) 3px 6px);"></div>
                        <span class="text-[10px] font-num text-on-surface-variant">${lbl}</span>
                      </div>
                    `;
                  }
                  const tv = Math.max(1, Number(snap.totalValue || totalValue));
                  const cVal = Number(snap.cash !== undefined ? snap.cash : cash);
                  const invVal = Math.max(0, tv - cVal);
                  const invH = invVal > 0 ? Math.max(8, Math.round((invVal / tv) * 65)) : 0;
                  const cashH = Math.max(8, Math.round((cVal / tv) * 65));
                  const capH = Math.max(12, 85 - invH - cashH);
                  return `
                    <div class="flex flex-col items-center gap-1.5 flex-1 h-full justify-end" title="${lbl} • Total: ${fmtINR(tv)} | Invested: ${fmtINR(invVal)} | Cash: ${fmtINR(cVal)}">
                      <div class="w-2.5 flex flex-col items-center justify-end gap-0.5 h-full">
                        <div class="w-full rounded-full" style="height: ${capH}%; background: repeating-linear-gradient(-45deg, rgba(255,255,255,0.16) 0 3px, rgba(255,255,255,0.03) 3px 6px);"></div>
                        <div class="w-full rounded-full bg-cyan-400 transition-all duration-300" style="height: ${cashH}%;"></div>
                        ${invH > 0 ? `<div class="w-full rounded-full bg-blue-600 transition-all duration-300" style="height: ${invH}%;"></div>` : ''}
                      </div>
                      <span class="text-[10px] font-num text-on-surface-variant">${lbl}</span>
                    </div>
                  `;
                }).join('');
              })()}
            </div>
          </div>
        </div>
      </div>

      <!-- LOWER MAIN ROW: Portfolio Performance Chart (Left ~68%) + Narrow Portfolio Holdings & Balance (Right ~32%) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div style="background: linear-gradient(180deg, rgba(190, 198, 210, 0.07) 0%, rgba(190, 198, 210, 0.025) 35%, rgba(15, 19, 24, 0) 75%), #0f1318;" class="lg:col-span-8 terminal-panel p-4 flex flex-col gap-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div class="text-[12px] text-on-surface-variant">Total Assets</div>
              <div class="flex items-baseline gap-3 mt-0.5">
                <span class="text-[22px] font-num font-semibold text-white">${fmtINR(totalValue)}</span>
                <span class="text-[12px] font-num ${totalPnl >= 0 ? 'text-tertiary' : 'text-danger'}">${fmtPct(eventReturnPct)} (${fmtINR(totalPnl)})</span>
              </div>
            </div>
            <div class="flex items-center gap-0.5 bg-[#15181e] border border-outline rounded-md p-0.5 text-[10px]">
              ${['1H', '3H', '6H', 'FULL'].map((r) => `
                <button onclick="setDashboardPerfRange('${r}')" class="px-2 py-0.5 rounded cursor-pointer ${perfRange === r ? 'bg-white/10 text-white font-semibold' : 'text-on-surface-variant hover:text-white'}">${r === 'FULL' ? 'Full Event' : r}</button>
              `).join('')}
            </div>
          </div>
          ${buildPerfChartSvg(state.portfolioHistory || [], startingCap, totalValue, state.eventSchedule && state.eventSchedule.intervals)}
        </div>

        <div class="lg:col-span-4 flex flex-col gap-3">
          <div style="background: linear-gradient(180deg, rgba(255,255,255,0.03) 0%, rgba(15,19,24,0) 40%), #111318; border: 1px solid rgba(255,255,255,0.08); border-radius: 14px;" class="p-3.5 flex-1 flex flex-col">
            <div class="flex items-center justify-between mb-2.5">
              <span class="text-[14px] font-semibold text-white">Portfolio</span>
              <button onclick="navigateTo('portfolio')" class="text-[11px] text-primary hover:underline cursor-pointer">Full View →</button>
            </div>
            <div class="grid grid-cols-3 gap-1 bg-[#161820] border border-white/10 rounded-lg p-0.5 text-[11px] mb-3">
              ${[['all', 'All'], ['market', 'By Market'], ['top', 'Top']].map(([k, lbl]) => `
                <button onclick="setDashboardHoldingsTab('${k}')" class="py-1 rounded-md text-center cursor-pointer transition-colors ${holdingsTab === k ? 'bg-[#252934] text-white font-medium shadow-sm' : 'text-[#8b95a5] hover:text-white'}">${lbl}</button>
              `).join('')}
            </div>
            <div class="flex-1 overflow-y-auto max-h-44 flex flex-col gap-2">
              ${filteredHoldings.length === 0 ? `
                <div class="py-5 text-center flex flex-col items-center gap-1.5">
                  <div class="w-8 h-8 rounded-full bg-[#1c1f27] border border-white/10 flex items-center justify-center">
                    <span class="material-symbols-outlined text-[16px] text-[#8b95a5]">account_balance_wallet</span>
                  </div>
                  <div class="text-[11px] text-[#8b95a5]">No active holdings yet.</div>
                  <button onclick="navigateTo('markets')" class="text-[11px] text-primary hover:underline cursor-pointer">Explore Markets →</button>
                </div>
              ` : filteredHoldings.slice(0, 6).map((h) => {
                const sym = h.ticker || h.symbol || h.name || 'ASSET';
                const mkt = h.assetType || h.market || 'EQUITY';
                const qVal = Number(h.quantity ?? h.qty ?? 0);
                const mVal = Number(h.marketValue ?? h.currentValue ?? 0);
                const ret = Number(h.unrealizedPnLPct ?? h.returnPct ?? 0);
                return `
                  <div onclick="navigateTo('portfolio')" style="background: linear-gradient(180deg, rgba(255,255,255,0.025) 0%, rgba(255,255,255,0) 100%), #1a1d25; border: 1px solid rgba(255,255,255,0.08);" class="rounded-xl px-3 py-2 flex items-center justify-between cursor-pointer hover:border-white/20 transition-colors">
                    <div class="flex items-center gap-2.5 min-w-0">
                      ${global.AssetLogos
                        ? global.AssetLogos.renderAssetLogo({ symbol: sym, name: h.name || sym, assetType: mkt, size: 30 })
                        : `<div class="w-8 h-8 rounded-full bg-blue-500/15 text-blue-400 flex items-center justify-center shrink-0"><span class="material-symbols-outlined text-[15px]">trending_up</span></div>`
                      }
                      <div class="min-w-0">
                        <div class="text-[12px] font-semibold text-white truncate">${sym}</div>
                        <div class="text-[10px] text-[#8b95a5] truncate">${mkt} • <span class="font-num">${qVal}</span></div>
                      </div>
                    </div>
                    <div class="text-right font-num shrink-0 ml-2">
                      <div class="text-[12px] text-white">${fmtINR(mVal)}</div>
                      <div class="text-[10px] ${ret >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${fmtPct(ret)}</div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <div style="background: radial-gradient(ellipse at 68% 10%, rgba(14, 116, 244, 0.22) 0%, transparent 55%), #05070b; border: 1px solid rgba(255,255,255,0.09); border-radius: 18px;" class="p-3 flex flex-col gap-3 shadow-lg">
            <div class="flex items-center justify-between px-1">
              <div>
                <div class="text-[14px] font-semibold text-white leading-tight">Treasury</div>
                <div class="text-[10.5px] text-[#8b95a5] mt-0.5">Shared Simulation Account</div>
              </div>
              <button onclick="navigateTo('portfolio')" style="background: linear-gradient(180deg, #1d6ef2 0%, #0b47b8 100%); box-shadow: 0 2px 10px rgba(11,71,184,0.45), inset 0 1px 0 rgba(255,255,255,0.22);" class="px-3.5 py-1 rounded-full text-[11px] font-medium text-white cursor-pointer hover:opacity-95">View Details</button>
            </div>
            <div style="background: radial-gradient(circle at 84% 58%, rgba(0, 212, 255, 0.88) 0%, rgba(0, 128, 255, 0.45) 38%, transparent 66%), radial-gradient(circle at 18% 82%, rgba(0, 82, 255, 0.92) 0%, transparent 58%), linear-gradient(135deg, #031754 0%, #082da6 46%, #005ce6 100%); border-radius: 14px; border: 1px solid rgba(255,255,255,0.12); box-shadow: inset 0 1px 0 rgba(56, 189, 248, 0.42);" class="p-4 flex flex-col justify-between min-h-[126px] relative overflow-hidden">
              <div style="background: radial-gradient(circle, rgba(255,255,255,0.10) 0%, transparent 70%);" class="w-40 h-40 rounded-full absolute -right-10 -bottom-12 pointer-events-none"></div>
              <div style="background: radial-gradient(circle, rgba(0,212,255,0.14) 0%, transparent 70%);" class="w-32 h-32 rounded-full absolute right-8 -top-10 pointer-events-none"></div>
              <div class="relative z-10 flex items-center gap-2">
                <div class="flex items-center">
                  <span class="w-4 h-4 rounded-full bg-white/95 inline-block shadow-sm"></span>
                  <span class="w-4 h-4 rounded-full bg-blue-500/65 -ml-1.5 inline-block backdrop-blur-sm border border-white/15"></span>
                </div>
                <span class="text-[10px] text-white/75 tracking-wider">${state.teamName || 'QUANT_07'}</span>
              </div>
              <div class="relative z-10 mt-5">
                <div class="text-[22px] font-num font-semibold text-white tracking-tight leading-none">${(() => { const s = fmtINR(cash); const p = s.split('.'); return p.length === 2 ? `${p[0]}<span class="text-white/60">.${p[1]}</span>` : s; })()}</div>
                <div class="text-[11px] text-white/80 mt-1.5">Available Cash</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- SECONDARY LOWER ROW: Recent Transactions, Market Intelligence, Team Rank -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div style="background: linear-gradient(180deg, rgba(255,255,255,0.03) 0%, rgba(15,19,24,0) 40%), #111318; border: 1px solid rgba(255,255,255,0.08); border-radius: 14px;" class="p-3.5 flex flex-col">
          <div class="flex items-center justify-between mb-2.5">
            <span class="text-[14px] font-semibold text-white">Recent Transactions</span>
            <button onclick="navigateTo('transactions')" class="text-[11px] text-primary hover:underline cursor-pointer">Full Ledger →</button>
          </div>
          <div class="grid grid-cols-5 gap-1 bg-[#161820] border border-white/10 rounded-lg p-0.5 text-[10px] mb-3">
            ${[['all', 'All'], ['buy', 'Buy'], ['sell', 'Sell'], ['income', 'Income'], ['other', 'Other']].map(([k, lbl]) => `
              <button onclick="setDashboardTxnFilter('${k}')" class="py-1 rounded-md text-center cursor-pointer transition-colors ${txnTab === k ? 'bg-[#252934] text-white font-medium shadow-sm' : 'text-[#8b95a5] hover:text-white'}">${lbl}</button>
            `).join('')}
          </div>
          <div class="flex flex-col gap-2">
            ${(() => {
              const allTxns = Array.isArray(state.transactions) ? state.transactions : [];
              const filteredTxns = allTxns.filter((t) => {
                if (txnTab === 'all') return true;
                const s = String(t.side || t.type || '').toUpperCase();
                if (txnTab === 'buy') return s.includes('BUY') || s.includes('SUBSCRIB') || s.includes('PURCHASE');
                if (txnTab === 'sell') return s.includes('SELL') || s.includes('REDEEM');
                if (txnTab === 'income') return s.includes('COUPON') || s.includes('DIVIDEND') || s.includes('RENT') || s.includes('DISTRIB') || s.includes('INTEREST') || s.includes('INCOME');
                return !s.includes('BUY') && !s.includes('SELL') && !s.includes('COUPON') && !s.includes('INCOME');
              }).slice(0, 5);
              if (filteredTxns.length === 0) {
                return `
                  <div class="py-5 text-center flex flex-col items-center gap-1.5">
                    <div class="w-8 h-8 rounded-full bg-[#1c1f27] border border-white/10 flex items-center justify-center">
                      <span class="material-symbols-outlined text-[16px] text-[#8b95a5]">receipt_long</span>
                    </div>
                    <div class="text-[11px] text-[#8b95a5]">No transactions yet.</div>
                    <button onclick="navigateTo('markets')" class="text-[11px] text-primary hover:underline cursor-pointer">Explore Markets →</button>
                  </div>
                `;
              }
              return filteredTxns.map((t) => {
                const sym = t.symbol || t.ticker || t.instrument || 'TRADE';
                const side = String(t.side || t.type || 'TRADE').toUpperCase();
                const isDebit = side.includes('BUY') || side.includes('SUBSCRIB') || side.includes('PURCHASE');
                const amt = Number(t.netAmount ?? t.totalAmount ?? t.amount ?? 0);
                const status = t.status || 'Executed';
                return `
                  <div onclick="navigateTo('transactions')" style="background: linear-gradient(180deg, rgba(255,255,255,0.025) 0%, rgba(255,255,255,0) 100%), #1a1d25; border: 1px solid rgba(255,255,255,0.08);" class="rounded-xl px-3 py-2 flex items-center justify-between cursor-pointer hover:border-white/20 transition-colors">
                    <div class="flex items-center gap-2.5 min-w-0">
                      ${global.AssetLogos
                        ? global.AssetLogos.renderAssetLogo({ symbol: sym, name: t.name || sym, assetType: t.assetType || t.market || 'EQUITY', size: 28 })
                        : `<div class="w-7 h-7 rounded-full ${isDebit ? 'bg-rose-500/15 text-rose-400' : 'bg-emerald-500/15 text-emerald-400'} flex items-center justify-center shrink-0"><span class="material-symbols-outlined text-[14px]">${isDebit ? 'arrow_upward' : 'arrow_downward'}</span></div>`
                      }
                      <div class="min-w-0">
                        <div class="text-[12px] font-semibold text-white truncate">${sym} <span class="text-[#8b95a5] font-normal">· ${side}</span></div>
                        <div class="text-[10px] text-[#8b95a5] truncate">${t.assetType || t.market || 'EQUITY'} · <span class="font-num">${t.simTime || t.time || 'Sim'}</span></div>
                      </div>
                    </div>
                    <div class="text-right shrink-0 ml-2">
                      <div class="font-num text-[12px] ${isDebit ? 'text-rose-400' : 'text-emerald-400'}">${isDebit ? '-' : '+'}${fmtINR(Math.abs(amt))}</div>
                      <div class="text-[10px] text-[#8b95a5]">${status}</div>
                    </div>
                  </div>
                `;
              }).join('');
            })()}
          </div>
        </div>

        <div class="terminal-panel overflow-hidden">
          <div class="panel-header">
            <span class="text-white">Market Intelligence</span>
            <button onclick="navigateTo('calendar')" class="text-[11px] text-primary hover:underline cursor-pointer font-normal">Calendar →</button>
          </div>
          <div class="divide-y divide-outline">
            ${calEvents.map((ev) => `
              <div onclick="navigateTo('calendar')" class="px-3 py-2 hover:bg-white/[0.02] cursor-pointer text-[11px]">
                <div class="text-white truncate">${ev.flag || '🌐'} ${ev.event}</div>
                <div class="text-[10px] font-num text-on-surface-variant">${ev.scheduledDate} ${ev.scheduledTime}</div>
              </div>
            `).join('')}
            ${newsItems.slice(0, 1).map((n) => `
              <div onclick="navigateTo('news')" class="px-3 py-2 hover:bg-white/[0.02] cursor-pointer text-[11px]">
                <div class="text-white truncate">${n.headline || n.title}</div>
                <div class="text-[10px] text-on-surface-variant">News &amp; Wire</div>
              </div>
            `).join('')}
          </div>
        </div>

        ${(() => {
          const allTiedAtStart = Number(state.tickCount || 0) <= 1 && (state.transactions || []).length === 0 && totalPnl === 0;
          let px = 165;
          let py = 86;
          if (!allTiedAtStart) {
            const rankPct = (lb.totalTeams - lb.rank) / Math.max(1, lb.totalTeams - 1);
            const tPos = 0.14 + 0.72 * rankPct;
            const cBezier = (u, p0, p1, p2, p3) => {
              const m = 1 - u;
              return m * m * m * p0 + 3 * m * m * u * p1 + 3 * m * u * u * p2 + u * u * u * p3;
            };
            if (tPos <= 0.5) {
              const u = tPos * 2;
              px = cBezier(u, 40, 110, 115, 165);
              py = cBezier(u, 138, 135, 88, 86);
            } else {
              const u = (tPos - 0.5) * 2;
              px = cBezier(u, 165, 215, 210, 285);
              py = cBezier(u, 86, 84, 38, 18);
            }
          }
          const guidePath = py < 112
            ? `M ${px.toFixed(1)} ${py.toFixed(1)} L ${px.toFixed(1)} 112 L 245 112`
            : `M ${px.toFixed(1)} ${py.toFixed(1)} L 245 ${py.toFixed(1)}`;
          const tip = `Team ${state.teamName || 'QUANT_07'} • Rank #${lb.rank} / ${lb.totalTeams} • ${fmtPct(lb.userEntry.returnPct)} Return` + (lb.gapToNext > 0 ? ` • Gap to #${lb.rank - 1}: ${fmtINR(lb.gapToNext)}` : '');
          return `
        <div onclick="navigateTo('leaderboard')" title="${tip}" style="background: radial-gradient(circle at 52% 62%, rgba(59, 130, 246, 0.22) 0%, rgba(11, 13, 18, 0.96) 62%), #0b0d12; border: 1px solid rgba(255,255,255,0.09); border-radius: 14px;" class="p-4 flex flex-col justify-between relative overflow-hidden cursor-pointer hover:border-blue-500/40 transition-colors min-h-[175px]">
          <svg viewBox="0 0 320 140" class="absolute inset-0 w-full h-full pointer-events-none" preserveAspectRatio="none">
            <defs>
              <linearGradient id="teamCurveGrad" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="rgba(59,130,246,0.18)"/>
                <stop offset="50%" stop-color="#60a5fa"/>
                <stop offset="100%" stop-color="rgba(59,130,246,0.18)"/>
              </linearGradient>
              <filter id="teamGlow" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="3" result="blur"/>
                <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
              </filter>
            </defs>
            <path d="M 40 138 C 110 135, 115 88, 165 86 C 215 84, 210 38, 285 18" fill="none" stroke="url(#teamCurveGrad)" stroke-width="1.6" filter="url(#teamGlow)"/>
            <path d="${guidePath}" fill="none" stroke="rgba(255,255,255,0.14)" stroke-dasharray="2 2" stroke-width="1"/>
            <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="3" fill="#ffffff" filter="url(#teamGlow)"/>
          </svg>

          <div class="relative z-10 flex items-start justify-between">
            <div>
              <div class="text-[11px] font-semibold text-[#d1d5db]">Team Progress</div>
              <div class="text-[28px] font-bold text-white leading-tight mt-0.5 tracking-tight">
                Rank <span class="text-[#3b82f6] font-mono">#${lb.rank}</span>
              </div>
            </div>
            <span class="text-[11px] text-primary hover:underline">Leaderboard →</span>
          </div>

          <div class="relative z-10 flex items-end justify-end mt-6">
            <div class="text-right text-[11px]">
              <span class="font-num text-white font-semibold">${lb.rank}</span>
              <span class="text-[#6b7280] font-num"> / </span>
              <span class="text-[#3b82f6] font-semibold"><span class="font-num">${lb.totalTeams}</span> Teams</span>
              <div class="text-[10px] ${totalPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'} mt-0.5"><span class="font-num">${fmtPct(eventReturnPct)}</span> Return</div>
            </div>
          </div>
        </div>`;
        })()}
      </div>
    `;
    } catch (err) {
      root.innerHTML = `<div class="terminal-panel p-4 text-danger text-[12px]">Dashboard render error: ${err && err.message ? err.message : err}</div>`;
    }
  }

  global.onDashboardChartHover = function (e, startingCap, minV, maxV) {
    const tip = document.getElementById('dash-chart-tooltip');
    const cross = document.getElementById('dash-chart-crosshair');
    if (!tip || !e || !e.currentTarget) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const svgX = (relX / Math.max(1, rect.width)) * 640;
    if (cross) {
      cross.setAttribute('x1', svgX.toFixed(1));
      cross.setAttribute('x2', svgX.toFixed(1));
      cross.classList.remove('hidden');
    }
    tip.style.left = `${Math.min(rect.width - 130, Math.max(56, relX + 8))}px`;
    tip.innerHTML = `<div class="text-on-surface-variant">Portfolio</div><div class="font-semibold font-num">${fmtINR(startingCap)}</div>`;
    tip.classList.remove('hidden');
  };

  global.onDashboardChartLeave = function () {
    const tip = document.getElementById('dash-chart-tooltip');
    const cross = document.getElementById('dash-chart-crosshair');
    if (tip) tip.classList.add('hidden');
    if (cross) cross.classList.add('hidden');
  };

  global.selectDashboardTimeline = function (idx) {
    selectedTimelineIdx = Number(idx || 0);
    renderDashboardView();
  };

  global.setDashboardPerfRange = function (r) {
    perfRange = r;
    renderDashboardView();
  };

  global.setDashboardHoldingsTab = function (t) {
    holdingsTab = t;
    renderDashboardView();
  };

  global.setDashboardTxnFilter = function (f) {
    txnTab = f;
    renderDashboardView();
  };

  global.DashboardUI = {
    renderDashboardView
  };

  if (typeof document !== 'undefined') {
    const ensureRenderedOnce = () => {
      const root = document.getElementById('dashboard-dynamic-root');
      if (root && !root.innerHTML) renderDashboardView();
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', ensureRenderedOnce);
    } else {
      ensureRenderedOnce();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
