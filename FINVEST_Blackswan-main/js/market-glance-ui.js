/**
 * Black Swan Terminal - Market at a Glance Institutional Workstation UI
 * Reference-inspired compact multi-asset terminal with Pulse Strip, Risk Gauge,
 * Central Multi-Asset Heatmap, Leaders & Laggards, Lower Analytics & 6 Views.
 */
(function (global) {
  'use strict';

  const { esc, fmtINR, fmtSignedPct, fmtTime, fmtCountdown } = global.MarketUtils;
  const { state, round2, getInstrument } = global.MarketState;
  const { getSecondsUntilNextTick } = global.MarketSimulation;

  const AVAILABLE_PANELS = [
    { id: 'asset-move', label: 'Average Move by Asset Class' },
    { id: 'breadth', label: 'Market Breadth' },
    { id: 'spread', label: 'Spread of Moves' },
    { id: 'sectors', label: 'Sector Performance' },
    { id: 'volatility', label: 'Market Volatility' },
    { id: 'activity', label: 'Trading Activity & Most Active' },
    { id: 'event-impact', label: 'Event Impact & Intelligence' },
    { id: 'timeline', label: 'Market Activity Timeline' }
  ];

  const DEFAULT_PANELS = ['asset-move', 'breadth', 'spread', 'sectors', 'volatility', 'activity'];

  const DEFAULT_PULSE_IDS = ['NIFTY50', 'SENSEX', 'BANKING_IDX', 'IT_IDX', 'GOLD', 'CRUDE', 'USD/INR', 'GSEC10Y', 'BTC', 'ETH', 'AD_RATIO'];

  let openMenu = null; // null | 'add-panel' | 'pulse'
  let hoverTileCache = null;

  function ensureGlanceState() {
    const ui = state.ui;
    if (!ui.glanceTab) ui.glanceTab = 'overview';
    if (!ui.glanceTimeframe) ui.glanceTimeframe = 'FULL';
    if (!ui.glanceHeatmapAsset) ui.glanceHeatmapAsset = 'ALL';
    if (!ui.glanceHeatmapSort) ui.glanceHeatmapSort = 'return-desc';
    if (!ui.glanceLeadersAsset) ui.glanceLeadersAsset = 'ALL';
    if (!ui.glanceBreadthScope) ui.glanceBreadthScope = 'ALL';
    if (!ui.glanceBoardAsset) ui.glanceBoardAsset = 'ALL';
    if (!ui.glanceBoardSector) ui.glanceBoardSector = 'All';
    if (!ui.glanceBoardSort) ui.glanceBoardSort = 'ret-desc';
    if (ui.glanceBoardSearch === undefined) ui.glanceBoardSearch = '';
    if (!Array.isArray(ui.glanceActivePanels)) ui.glanceActivePanels = [...DEFAULT_PANELS];
    if (!Array.isArray(ui.glancePulseIds)) ui.glancePulseIds = [...DEFAULT_PULSE_IDS];
    return ui;
  }

  function fmtVal(n, decimals = 2, prefix = '₹') {
    if (n === null || n === undefined || !Number.isFinite(n)) return 'N/A';
    return `${prefix}${Number(n).toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
  }

  function fmtVol(v, isCrypto, qDec, sym) {
    const n = Number(v || 0);
    if (isCrypto) return `${n.toFixed(qDec || 4)} ${sym || ''}`.trim();
    if (n >= 10000000) return `${(n / 10000000).toFixed(2)} Cr`;
    if (n >= 100000) return `${(n / 100000).toFixed(2)} L`;
    if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
    return String(Math.round(n));
  }

  function dirCls(v) {
    if (v === null || v === undefined || !Number.isFinite(v)) return 'text-[#858E98]';
    if (v > 0.005) return 'text-[#72A88A]';
    if (v < -0.005) return 'text-[#C97878]';
    return 'text-[#929BA5]';
  }

  function heatBgStyle(pct) {
    if (pct === null || pct === undefined || !Number.isFinite(pct) || Math.abs(pct) < 0.005) {
      return 'background-color: #191F26; color: #929BA5;';
    }
    const norm = Math.min(1, Math.abs(pct) / 3.2);
    const alpha = (0.14 + norm * 0.34).toFixed(2);
    if (pct > 0) {
      return `background-color: rgba(114, 168, 138, ${alpha}); color: #E5EFE9;`;
    }
    return `background-color: rgba(201, 120, 120, ${alpha}); color: #F5E6E6;`;
  }

  function buildSparkSvg(values, pct, w = 74, h = 22) {
    if (!Array.isArray(values) || values.length < 2) {
      return `<div class="flex items-center text-[9.5px] font-num text-[#626B75]" style="height:${h}px;">No history</div>`;
    }
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const pts = values.map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - 2 - ((v - min) / span) * (h - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
    const stroke = pct > 0.005 ? '#72A88A' : pct < -0.005 ? '#C97878' : '#858E98';
    return `<svg viewBox="0 0 ${w} ${h}" class="w-full h-[22px] block overflow-visible"><polyline fill="none" stroke="${stroke}" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" points="${pts}"/></svg>`;
  }

  function getPulseCatalogue(snap) {
    const { items, equityBreadth, sectors, volatility } = snap;
    const findInst = (sym) => items.find((i) => i.symbol === sym || i.id === sym);
    const findSec = (sec) => sectors.find((s) => s.sector === sec);
    const nifty = state.indices && state.indices.NIFTY50;
    const sensex = state.indices && state.indices.SENSEX;
    const yc = state.yieldCurve;
    const banking = findSec('Banking');
    const it = findSec('IT');
    const gold = findInst('GOLD');
    const silver = findInst('SILVER');
    const crude = findInst('CRUDE');
    const usdinr = findInst('USD/INR');
    const eurinr = findInst('EUR/INR');
    const btc = findInst('BTC');
    const eth = findInst('ETH');

    const map = {};
    if (nifty) {
      map.NIFTY50 = {
        id: 'NIFTY50',
        label: 'SIM NIFTY 50',
        val: nifty.currentValue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        sub: fmtSignedPct(nifty.pctChange),
        pct: nifty.pctChange,
        spark: (nifty.history || []).slice(-24).map((p) => p.value),
        action: `setMarketCategory('indices')`
      };
    }
    if (sensex) {
      map.SENSEX = {
        id: 'SENSEX',
        label: 'SIM SENSEX',
        val: sensex.currentValue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        sub: fmtSignedPct(sensex.pctChange),
        pct: sensex.pctChange,
        spark: (sensex.history || []).slice(-24).map((p) => p.value),
        action: `setMarketCategory('indices')`
      };
    }
    if (banking) {
      map.BANKING_IDX = {
        id: 'BANKING_IDX',
        label: 'BANKING SEC',
        val: fmtSignedPct(banking.weightedReturnPct),
        sub: `${banking.advancing}/${banking.count} Adv`,
        pct: banking.weightedReturnPct,
        spark: banking.sparkValues,
        action: `setEquitySector('Banking'); setMarketCategory('equity');`
      };
    }
    if (it) {
      map.IT_IDX = {
        id: 'IT_IDX',
        label: 'IT SECTOR',
        val: fmtSignedPct(it.weightedReturnPct),
        sub: `${it.advancing}/${it.count} Adv`,
        pct: it.weightedReturnPct,
        spark: it.sparkValues,
        action: `setEquitySector('IT'); setMarketCategory('equity');`
      };
    }
    if (gold) {
      map.GOLD = {
        id: 'GOLD',
        label: 'GOLD / g',
        val: fmtVal(gold.currentPrice, 2),
        sub: gold.periodPct !== null ? fmtSignedPct(gold.periodPct) : 'N/A',
        pct: gold.periodPct,
        spark: gold.sparkValues,
        action: gold.openAction
      };
    }
    if (silver) {
      map.SILVER = {
        id: 'SILVER',
        label: 'SILVER / g',
        val: fmtVal(silver.currentPrice, 2),
        sub: silver.periodPct !== null ? fmtSignedPct(silver.periodPct) : 'N/A',
        pct: silver.periodPct,
        spark: silver.sparkValues,
        action: silver.openAction
      };
    }
    if (crude) {
      map.CRUDE = {
        id: 'CRUDE',
        label: 'CRUDE OIL',
        val: fmtVal(crude.currentPrice, 2),
        sub: crude.periodPct !== null ? fmtSignedPct(crude.periodPct) : 'N/A',
        pct: crude.periodPct,
        spark: crude.sparkValues,
        action: crude.openAction
      };
    }
    if (usdinr) {
      map['USD/INR'] = {
        id: 'USD/INR',
        label: 'USD/INR',
        val: fmtVal(usdinr.currentPrice, 4),
        sub: usdinr.periodPct !== null ? fmtSignedPct(usdinr.periodPct) : 'N/A',
        pct: usdinr.periodPct,
        spark: usdinr.sparkValues,
        action: usdinr.openAction
      };
    }
    if (eurinr) {
      map['EUR/INR'] = {
        id: 'EUR/INR',
        label: 'EUR/INR',
        val: fmtVal(eurinr.currentPrice, 4),
        sub: eurinr.periodPct !== null ? fmtSignedPct(eurinr.periodPct) : 'N/A',
        pct: eurinr.periodPct,
        spark: eurinr.sparkValues,
        action: eurinr.openAction
      };
    }
    if (yc) {
      const shift = yc.globalCreditSpreadShiftBps || 0;
      map.GSEC10Y = {
        id: 'GSEC10Y',
        label: '10Y G-SEC YLD',
        val: `${Number(yc.gsecLongPct || 7.35).toFixed(2)}%`,
        sub: `${shift >= 0 ? '+' : ''}${shift} bps`,
        pct: shift > 0 ? -0.5 : shift < 0 ? 0.5 : 0,
        spark: [],
        action: `setMarketCategory('bonds')`
      };
    }
    if (btc) {
      map.BTC = {
        id: 'BTC',
        label: 'BTC/INR',
        val: fmtVal(btc.currentPrice, 0),
        sub: btc.periodPct !== null ? fmtSignedPct(btc.periodPct) : 'N/A',
        pct: btc.periodPct,
        spark: btc.sparkValues,
        action: btc.openAction
      };
    }
    if (eth) {
      map.ETH = {
        id: 'ETH',
        label: 'ETH/INR',
        val: fmtVal(eth.currentPrice, 0),
        sub: eth.periodPct !== null ? fmtSignedPct(eth.periodPct) : 'N/A',
        pct: eth.periodPct,
        spark: eth.sparkValues,
        action: eth.openAction
      };
    }
    map.AD_RATIO = {
      id: 'AD_RATIO',
      label: 'EQ A/D RATIO',
      val: equityBreadth.adRatio !== null ? `${equityBreadth.adRatio.toFixed(2)}x` : `${equityBreadth.advancing}:0`,
      sub: `${equityBreadth.advancing}↑ / ${equityBreadth.declining}↓`,
      pct: equityBreadth.avgPct,
      spark: snap.breadthHistory.map((b) => b.pctAdv),
      action: `setGlanceTab('breadth')`
    };
    map.VOLATILITY = {
      id: 'VOLATILITY',
      label: 'COMP VOL σ',
      val: volatility.compositeVolPct !== null ? `${volatility.compositeVolPct.toFixed(2)}%` : 'N/A',
      sub: volatility.classification,
      pct: null,
      spark: [],
      action: `setGlanceTab('performance')`
    };

    return map;
  }

  // =========================================================================
  // LEFT COLUMN: RISK APPETITE / SENTIMENT GAUGE
  // =========================================================================
  function buildRiskSentimentPanel(sentiment, timeframe) {
    const cx = 110;
    const cy = 96;
    const r = 74;
    const strokeW = 14;
    const arcPt = (deg) => {
      const rad = (deg * Math.PI) / 180;
      return {
        x: (cx + r * Math.cos(rad)).toFixed(1),
        y: (cy - r * Math.sin(rad)).toFixed(1)
      };
    };
    const segs = [
      { a1: 180, a2: 144, color: '#C97878' },
      { a1: 142, a2: 108, color: '#C59A5B' },
      { a1: 106, a2: 74, color: '#4B5563' },
      { a1: 72, a2: 38, color: '#5A7D6C' },
      { a1: 36, a2: 0, color: '#72A88A' }
    ];

    const arcsSvg = segs.map((s) => {
      const p1 = arcPt(s.a1);
      const p2 = arcPt(s.a2);
      return `<path d="M ${p1.x} ${p1.y} A ${r} ${r} 0 0 1 ${p2.x} ${p2.y}" fill="none" stroke="${s.color}" stroke-width="${strokeW}" stroke-linecap="butt" opacity="0.88"/>`;
    }).join('');

    const needleDeg = 180 - (sentiment.score / 100) * 180;
    const needleRad = (needleDeg * Math.PI) / 180;
    const nx = (cx + (r - 12) * Math.cos(needleRad)).toFixed(1);
    const ny = (cy - (r - 12) * Math.sin(needleRad)).toFixed(1);

    const maxFactorAbs = Math.max(1.5, ...sentiment.factors.map((f) => Math.abs(f.val || 0)));

    return `
      <div class="mg-panel flex flex-col">
        <div class="mg-panel-head">
          <span>RISK SENTIMENT <span class="font-num text-[#858E98]">${esc(timeframe)}</span></span>
          <span class="text-[9.5px] font-normal normal-case text-[#858E98]" title="${esc(sentiment.methodology)}">Composite Model</span>
        </div>
        <div class="p-3 flex flex-col items-center">
          <svg viewBox="0 0 220 128" class="w-full max-w-[230px] block">
            ${arcsSvg}
            <line x1="${cx}" y1="${cy}" x2="${nx}" y2="${ny}" stroke="#E5E7EB" stroke-width="2" stroke-linecap="round"/>
            <circle cx="${cx}" cy="${cy}" r="4" fill="#E5E7EB"/>
            <text x="20" y="${cy + 14}" fill="#858E98" font-family="'Inter', sans-serif" font-size="9">Risk-off</text>
            <text x="200" y="${cy + 14}" text-anchor="end" fill="#858E98" font-family="'Inter', sans-serif" font-size="9">Risk-on</text>
            <text x="${cx}" y="${cy + 16}" text-anchor="middle" fill="#F1F3F5" font-family="'IBM Plex Mono', monospace" font-size="14" font-weight="600">${sentiment.score}</text>
            <text x="${cx}" y="${cy + 29}" text-anchor="middle" fill="${sentiment.color}" font-family="'Inter', sans-serif" font-size="10" font-weight="700" letter-spacing="0.06em">${esc(sentiment.label)}</text>
          </svg>
        </div>

        <div class="border-t border-[#252C34] divide-y divide-[#1E242C] text-[11px]">
          ${sentiment.factors.map((f) => {
            const pctW = Math.min(46, Math.max(4, (Math.abs(f.val || 0) / maxFactorAbs) * 46)).toFixed(1);
            const isPos = f.val >= 0;
            const col = f.kind === 'vol' ? '#C59A5B' : (isPos ? '#72A88A' : '#C97878');
            return `
              <div class="px-3 py-1.5 flex items-center justify-between gap-2">
                <span class="text-[#A1A8B0] truncate w-[108px] shrink-0">${esc(f.label)}</span>
                <div class="flex-1 h-3 relative flex items-center">
                  <div class="absolute left-1/2 top-0.5 bottom-0.5 w-px bg-[#303741]"></div>
                  <div class="absolute h-1.5 rounded-[1px]" style="${isPos ? 'left:50%;' : `right:50%;`} width:${pctW}%; background:${col};"></div>
                </div>
                <span class="font-num text-right w-[62px] shrink-0 ${f.kind === 'vol' ? 'text-[#C59A5B]' : dirCls(f.val)}">${esc(f.display)}</span>
              </div>
            `;
          }).join('')}
        </div>
        <div class="px-3 py-2 border-t border-[#252C34] text-[9.5px] text-[#858E98] leading-snug">
          ${esc(sentiment.methodology)}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // CENTRE COLUMN: MULTI-ASSET BOARD HEAT MAP
  // =========================================================================
  function buildCentralHeatmapPanel(snap, ui) {
    const tfLabel = ui.glanceTimeframe === 'FULL' ? 'Full Event' : ui.glanceTimeframe;
    const assetFilter = ui.glanceHeatmapAsset || 'ALL';
    const sortMode = ui.glanceHeatmapSort || 'return-desc';

    const sortList = (arr) => {
      const copy = [...arr];
      if (sortMode === 'return-asc') copy.sort((a, b) => (a.periodPct ?? -999) - (b.periodPct ?? -999));
      else if (sortMode === 'vol-desc') copy.sort((a, b) => (b.volume || 0) - (a.volume || 0));
      else if (sortMode === 'symbol') copy.sort((a, b) => a.symbol.localeCompare(b.symbol));
      else copy.sort((a, b) => (b.periodPct ?? -999) - (a.periodPct ?? -999));
      return copy;
    };

    const groups = global.MarketGlanceEngine.ASSET_CLASS_META
      .filter((m) => assetFilter === 'ALL' || m.key === assetFilter)
      .map((m) => {
        const list = sortList(snap.items.filter((i) => i.assetType === m.key));
        const valid = list.filter((x) => x.hasSufficientPeriod && x.periodPct !== null);
        const avgPct = valid.length ? round2(valid.reduce((s, x) => s + x.periodPct, 0) / valid.length) : null;
        return { ...m, list, avgPct };
      })
      .filter((g) => g.list.length > 0);

    const visibleCount = groups.reduce((s, g) => s + g.list.length, 0);
    const hoverItem = ui.glanceHoveredSymbol
      ? snap.items.find((i) => i.symbol === ui.glanceHoveredSymbol || i.id === ui.glanceHoveredSymbol)
      : null;

    const renderTileGrid = (group) => {
      // Compact grid density tuned per group size
      const colsCls = group.list.length >= 20
        ? 'grid-cols-4 sm:grid-cols-6'
        : group.list.length >= 10
          ? 'grid-cols-3 sm:grid-cols-5'
          : 'grid-cols-2 sm:grid-cols-3';

      return `
        <div class="space-y-1">
          <div class="flex items-center justify-between text-[10px] border-b border-[#252C34] pb-0.5">
            <span class="font-semibold text-[#A1A8B0] uppercase tracking-wider">${esc(group.label)} (<span class="font-num">${group.list.length}</span>)</span>
            <span class="font-num font-semibold ${dirCls(group.avgPct)}">${group.avgPct !== null ? fmtSignedPct(group.avgPct) : 'N/A'}</span>
          </div>
          <div class="grid ${colsCls} gap-1">
            ${group.list.map((it) => `
              <button type="button" onclick="${it.openAction}" onmouseenter="hoverGlanceHeatTile('${esc(it.symbol)}')" class="mg-heat-tile px-1.5 py-1 text-center cursor-pointer flex flex-col items-center justify-center min-h-[36px]" style="${heatBgStyle(it.periodPct)}">
                <span class="text-[9.5px] font-medium truncate max-w-full leading-tight">${esc(it.shortLabel)}</span>
                <span class="font-num text-[9.5px] font-semibold leading-tight">${it.periodPct !== null ? `${it.periodPct >= 0 ? '+' : ''}${it.periodPct.toFixed(2)}%` : 'N/A'}</span>
              </button>
            `).join('')}
          </div>
        </div>
      `;
    };

    return `
      <div class="mg-panel flex flex-col">
        <div class="mg-panel-head flex-wrap">
          <span>BOARD HEAT MAP <span class="font-num text-[#E5E7EB]">${esc(tfLabel)} · ${visibleCount}</span> <span class="text-[#858E98]">INSTRUMENTS</span></span>
          <div class="flex items-center gap-1.5 normal-case font-normal">
            <select aria-label="Filter Heatmap Asset" onchange="setGlanceHeatmapAsset(this.value)" class="mg-btn px-1.5 py-0.5 text-[10px] outline-none cursor-pointer">
              <option value="ALL" ${assetFilter === 'ALL' ? 'selected' : ''}>All Assets</option>
              ${global.MarketGlanceEngine.ASSET_CLASS_META.map((m) => `<option value="${m.key}" ${assetFilter === m.key ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}
            </select>
            <select aria-label="Sort Heatmap" onchange="setGlanceHeatmapSort(this.value)" class="mg-btn px-1.5 py-0.5 text-[10px] outline-none cursor-pointer">
              <option value="return-desc" ${sortMode === 'return-desc' ? 'selected' : ''}>% High → Low</option>
              <option value="return-asc" ${sortMode === 'return-asc' ? 'selected' : ''}>% Low → High</option>
              <option value="vol-desc" ${sortMode === 'vol-desc' ? 'selected' : ''}>Volume</option>
              <option value="symbol" ${sortMode === 'symbol' ? 'selected' : ''}>Symbol</option>
            </select>
          </div>
        </div>

        <!-- Grouped Multi-Asset Grid -->
        <div class="p-2.5 grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[430px] overflow-y-auto">
          ${groups.map(renderTileGrid).join('')}
        </div>

        <!-- Live Hover Inspector + Intensity Scale -->
        <div class="border-t border-[#252C34] px-3 py-1.5 bg-[#0D1117] flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
          <div id="mg-heat-inspector" class="flex items-center gap-3 min-w-0">
            ${hoverItem ? `
              <strong class="text-[#E5E7EB]">${esc(hoverItem.symbol)}</strong>
              <span class="text-[#858E98] truncate">${esc(hoverItem.name)} (${esc(hoverItem.groupLabel)})</span>
              <span class="font-num text-[#F1F3F5]">${fmtVal(hoverItem.currentPrice, hoverItem.decimals, hoverItem.pricePrefix)}</span>
              <span class="font-num ${dirCls(hoverItem.periodPct)}">${hoverItem.periodPct !== null ? fmtSignedPct(hoverItem.periodPct) : 'N/A'}</span>
              <span class="font-num text-[#858E98]">Vol: ${fmtVol(hoverItem.volume, hoverItem.assetType === 'CRYPTO', hoverItem.qtyDecimals, hoverItem.symbol)}</span>
              ${hoverItem.assetType === 'EQUITY' ? `<button type="button" onclick="openStockIntelligenceGraph('${esc(hoverItem.symbol)}')" class="ml-1 px-2 py-0.5 rounded bg-[#1E2936] hover:bg-[#243242] border border-[#7298BB] text-[#E5E7EB] text-[10px] cursor-pointer">View Intelligence Graph</button>` : ''}
            ` : '<span class="text-[#858E98]">Hover any heatmap tile to inspect price, change &amp; volume · Click to open terminal</span>'}
          </div>
          <div class="flex items-center gap-1 text-[9.5px] font-num text-[#858E98] shrink-0">
            <span>-3.0%</span>
            <span class="w-3 h-2 inline-block" style="background:rgba(201,120,120,0.48)"></span>
            <span class="w-3 h-2 inline-block" style="background:rgba(201,120,120,0.22)"></span>
            <span class="w-3 h-2 inline-block" style="background:#191F26"></span>
            <span class="w-3 h-2 inline-block" style="background:rgba(114,168,138,0.22)"></span>
            <span class="w-3 h-2 inline-block" style="background:rgba(114,168,138,0.48)"></span>
            <span>+3.0%</span>
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // RIGHT COLUMN: LEADERS AND LAGGARDS
  // =========================================================================
  function buildLeadersLaggardsPanel(snap, ui) {
    const assetFilter = ui.glanceLeadersAsset || 'ALL';
    const eligible = snap.items.filter((i) =>
      (assetFilter === 'ALL' || i.assetType === assetFilter) &&
      i.hasSufficientPeriod && i.periodPct !== null
    );

    const leaders = [...eligible].filter((i) => i.periodPct > 0.005).sort((a, b) => b.periodPct - a.periodPct).slice(0, 7);
    const laggards = [...eligible].filter((i) => i.periodPct < -0.005).sort((a, b) => a.periodPct - b.periodPct).slice(0, 7);
    const maxMag = Math.max(0.5, ...leaders.map((x) => Math.abs(x.periodPct)), ...laggards.map((x) => Math.abs(x.periodPct)));

    const renderList = (arr, isLead, emptyMsg) => {
      if (!arr.length) return `<div class="py-3 px-2 text-[10.5px] text-[#858E98]">${emptyMsg}</div>`;
      return arr.map((it) => {
        const w = Math.min(100, Math.max(8, (Math.abs(it.periodPct) / maxMag) * 100)).toFixed(0);
        const col = isLead ? '#72A88A' : '#C97878';
        return `
          <div onclick="${it.openAction}" class="px-2.5 py-1 hover:bg-[#191F26] cursor-pointer grid grid-cols-12 items-center gap-1.5 text-[11px]">
            <div class="col-span-6 min-w-0 flex items-center gap-1.5">
              ${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: it.symbol, name: it.name, assetType: it.assetType, size: 18 }) : ''}
              <div class="min-w-0">
                <div class="text-[#E5E7EB] truncate font-medium leading-tight">${esc(it.symbol)}</div>
                <div class="text-[9px] text-[#858E98] truncate leading-tight">${esc(it.name)} · ${esc(it.groupLabel)}</div>
              </div>
            </div>
            <div class="col-span-3 h-1.5 bg-[#191F26] rounded-[1px] overflow-hidden">
              <div class="h-full" style="width:${w}%; background:${col};"></div>
            </div>
            <div class="col-span-3 text-right font-num font-semibold text-[10.5px] ${isLead ? 'text-[#72A88A]' : 'text-[#C97878]'}">${fmtSignedPct(it.periodPct)}</div>
          </div>
        `;
      }).join('');
    };

    return `
      <div class="mg-panel flex flex-col">
        <div class="mg-panel-head">
          <span>LEADERS AND LAGGARDS</span>
          <select aria-label="Filter Leaders Market" onchange="setGlanceLeadersAsset(this.value)" class="mg-btn px-1.5 py-0.5 text-[10px] outline-none normal-case font-normal cursor-pointer">
            <option value="ALL" ${assetFilter === 'ALL' ? 'selected' : ''}>All</option>
            ${global.MarketGlanceEngine.ASSET_CLASS_META.map((m) => `<option value="${m.key}" ${assetFilter === m.key ? 'selected' : ''}>${esc(m.short)}</option>`).join('')}
          </select>
        </div>
        <div class="divide-y divide-[#252C34]">
          <div>
            <div class="px-2.5 py-1 text-[9.5px] font-semibold text-[#72A88A] uppercase tracking-wider bg-[#0E1218]">LEADERS</div>
            <div class="divide-y divide-[#1A2029]">${renderList(leaders, true, 'No positive gainers in current window.')}</div>
          </div>
          <div>
            <div class="px-2.5 py-1 text-[9.5px] font-semibold text-[#C97878] uppercase tracking-wider bg-[#0E1218]">LAGGARDS</div>
            <div class="divide-y divide-[#1A2029]">${renderList(laggards, false, 'No declining instruments in current window.')}</div>
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // MODULAR LOWER ANALYTICAL PANELS
  // =========================================================================
  function buildAverageAssetMovePanel(snap) {
    const valid = snap.assetClasses.filter((a) => a.avgPct !== null);
    const maxAbs = Math.max(0.5, ...valid.map((a) => Math.abs(a.avgPct)));

    return `
      <div class="mg-panel flex flex-col">
        <div class="mg-panel-head">
          <span>AVERAGE MOVE BY ASSET CLASS</span>
          <span class="text-[9.5px] font-normal normal-case text-[#858E98]">Equal-Weighted</span>
        </div>
        <div class="divide-y divide-[#1C222B] text-[11px]">
          ${snap.assetClasses.map((a) => {
            const pct = a.avgPct;
            const barW = pct !== null ? Math.min(46, Math.max(4, (Math.abs(pct) / maxAbs) * 46)).toFixed(1) : '0';
            const pos = (pct || 0) >= 0;
            const col = pct === null ? '#626B75' : (pos ? '#72A88A' : '#C97878');
            return `
              <div onclick="setMarketCategory('${a.route}')" class="px-3 py-1.5 hover:bg-[#191F26] cursor-pointer grid grid-cols-12 items-center gap-2">
                <span class="col-span-4 text-[#A1A8B0] truncate">${esc(a.label)}</span>
                <div class="col-span-4 h-3 relative flex items-center">
                  <div class="absolute left-1/2 top-0.5 bottom-0.5 w-px bg-[#303741]"></div>
                  ${pct !== null ? `<div class="absolute h-1.5 rounded-[1px]" style="${pos ? 'left:50%;' : 'right:50%;'} width:${barW}%; background:${col};"></div>` : ''}
                </div>
                <span class="col-span-2 text-right font-num font-semibold ${dirCls(pct)}">${pct !== null ? fmtSignedPct(pct) : 'N/A'}</span>
                <span class="col-span-2 text-right font-num text-[10px] text-[#858E98]">${a.advancing}/${a.totalCount}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  function buildMarketBreadthPanel(snap, ui) {
    const scope = ui.glanceBreadthScope || 'ALL';
    const b = scope === 'EQUITY' ? snap.equityBreadth : snap.breadth;
    const total = Math.max(1, b.total);
    const circ = 2 * Math.PI * 36;
    const advLen = (b.advancing / total) * circ;
    const decLen = (b.declining / total) * circ;
    const unchLen = Math.max(0, circ - advLen - decLen);

    return `
      <div class="mg-panel flex flex-col">
        <div class="mg-panel-head">
          <span>BREADTH · ${esc(b.scopeLabel)}</span>
          <select aria-label="Breadth Scope" onchange="setGlanceBreadthScope(this.value)" class="mg-btn px-1.5 py-0.5 text-[10px] outline-none normal-case font-normal cursor-pointer">
            <option value="ALL" ${scope === 'ALL' ? 'selected' : ''}>All Eligible</option>
            <option value="EQUITY" ${scope === 'EQUITY' ? 'selected' : ''}>Equities Only</option>
          </select>
        </div>
        <div class="p-3 flex items-center justify-between gap-4">
          <svg viewBox="0 0 100 100" class="w-24 h-24 shrink-0">
            <circle cx="50" cy="50" r="36" fill="none" stroke="#1E252D" stroke-width="11"/>
            <circle cx="50" cy="50" r="36" fill="none" stroke="#72A88A" stroke-width="11" stroke-dasharray="${advLen.toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 50 50)"/>
            <circle cx="50" cy="50" r="36" fill="none" stroke="#C97878" stroke-width="11" stroke-dasharray="${decLen.toFixed(1)} ${circ.toFixed(1)}" stroke-dashoffset="-${advLen.toFixed(1)}" transform="rotate(-90 50 50)"/>
            <circle cx="50" cy="50" r="36" fill="none" stroke="#525B66" stroke-width="11" stroke-dasharray="${unchLen.toFixed(1)} ${circ.toFixed(1)}" stroke-dashoffset="-${(advLen + decLen).toFixed(1)}" transform="rotate(-90 50 50)"/>
            <text x="50" y="48" text-anchor="middle" fill="#F1F3F5" font-family="'IBM Plex Mono', monospace" font-size="13" font-weight="600">${b.adRatio !== null ? b.adRatio.toFixed(2) : `${b.advancing}:0`}</text>
            <text x="50" y="60" text-anchor="middle" fill="#858E98" font-family="'Inter', sans-serif" font-size="8.5">A/D RATIO</text>
          </svg>
          <div class="flex-1 space-y-1.5 text-[11px]">
            <div class="flex justify-between"><span class="text-[#72A88A]">Advancing</span><span class="font-num text-[#F1F3F5]">${b.advancing} (${b.pctAdv.toFixed(1)}%)</span></div>
            <div class="flex justify-between"><span class="text-[#C97878]">Declining</span><span class="font-num text-[#F1F3F5]">${b.declining} (${b.pctDec.toFixed(1)}%)</span></div>
            <div class="flex justify-between"><span class="text-[#929BA5]">Unchanged</span><span class="font-num text-[#F1F3F5]">${b.unchanged}</span></div>
            <div class="flex justify-between border-t border-[#252C34] pt-1"><span class="text-[#858E98]">Direction</span><span class="font-semibold ${b.direction === 'BULLISH' ? 'text-[#72A88A]' : b.direction === 'BEARISH' ? 'text-[#C97878]' : 'text-[#A1A8B0]'}">${esc(b.direction)}</span></div>
          </div>
        </div>
      </div>
    `;
  }

  function buildSpreadOfMovesPanel(snap) {
    const sp = snap.spread;
    if (!sp || sp.count === 0) {
      return `
        <div class="mg-panel flex flex-col">
          <div class="mg-panel-head"><span>SPREAD OF MOVES</span></div>
          <div class="p-6 text-center text-[11px] text-[#858E98]">Insufficient return observations in selected timeframe.</div>
        </div>
      `;
    }
    const maxCnt = Math.max(1, ...sp.bins.map((b) => b.count));
    const w = 310;
    const h = 112;
    const padT = 14;
    const padB = 22;
    const ph = h - padT - padB;
    const colW = w / sp.bins.length;
    const barsSvg = sp.bins.map((b, i) => {
      const bw = Math.max(18, colW - 8);
      const bx = i * colW + (colW - bw) / 2;
      const bh = Math.max(2, (b.count / maxCnt) * ph);
      const by = padT + ph - bh;
      const col = b.kind === 'pos' ? '#72A88A' : b.kind === 'neg' ? '#C97878' : '#525B66';
      return `
        <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="${col}" rx="1"/>
        <text x="${(bx + bw / 2).toFixed(1)}" y="${(by - 3).toFixed(1)}" text-anchor="middle" fill="#A1A8B0" font-family="'IBM Plex Mono', monospace" font-size="8.5">${b.count}</text>
        <text x="${(bx + bw / 2).toFixed(1)}" y="${h - 6}" text-anchor="middle" fill="#858E98" font-family="'IBM Plex Mono', monospace" font-size="8">${esc(b.label)}</text>
      `;
    }).join('');

    return `
      <div class="mg-panel flex flex-col">
        <div class="mg-panel-head">
          <span>SPREAD OF MOVES</span>
          <span class="font-num text-[#858E98]">${sp.count} instruments</span>
        </div>
        <div class="p-3 space-y-2">
          <div class="flex flex-wrap items-center justify-between text-[11px]">
            <span>Median: <strong class="font-num ${dirCls(sp.median)}">${fmtSignedPct(sp.median)}</strong></span>
            <span>Mean: <strong class="font-num ${dirCls(sp.mean)}">${fmtSignedPct(sp.mean)}</strong></span>
            <span class="text-[#858E98]">Range: <span class="font-num">${fmtSignedPct(sp.min)}..${fmtSignedPct(sp.max)}</span></span>
          </div>
          <svg viewBox="0 0 ${w} ${h}" class="w-full h-[110px] block">${barsSvg}</svg>
        </div>
      </div>
    `;
  }

  function buildSectorPerformancePanel(snap) {
    const sorted = [...snap.sectors].sort((a, b) => b.weightedReturnPct - a.weightedReturnPct);
    const maxAbs = Math.max(0.5, ...sorted.map((s) => Math.abs(s.weightedReturnPct)));
    return `
      <div class="mg-panel flex flex-col">
        <div class="mg-panel-head">
          <span>SECTOR PERFORMANCE (EQUITY)</span>
          <span class="text-[9.5px] font-normal normal-case text-[#858E98]">${esc(sorted[0] ? sorted[0].method : '')}</span>
        </div>
        <div class="divide-y divide-[#1C222B] text-[11px]">
          ${sorted.map((s) => {
            const w = Math.min(100, Math.max(6, (Math.abs(s.weightedReturnPct) / maxAbs) * 100)).toFixed(0);
            const pos = s.weightedReturnPct >= 0;
            return `
              <div onclick="setEquitySector('${esc(s.sector)}'); setMarketCategory('equity');" class="px-3 py-1.5 hover:bg-[#191F26] cursor-pointer grid grid-cols-12 items-center gap-2">
                <span class="col-span-4 text-[#E5E7EB] truncate">${esc(s.sector)}</span>
                <div class="col-span-4 h-1.5 bg-[#191F26] rounded-[1px] overflow-hidden"><div class="h-full" style="width:${w}%; background:${pos ? '#72A88A' : '#C97878'};"></div></div>
                <span class="col-span-2 text-right font-num font-semibold ${dirCls(s.weightedReturnPct)}">${fmtSignedPct(s.weightedReturnPct)}</span>
                <span class="col-span-2 text-right font-num text-[10px] text-[#858E98]">${s.advancing}/${s.count}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  function buildVolatilityPanel(snap) {
    const vol = snap.volatility;
    const badgeCls = vol.classification === 'High'
      ? 'text-[#C97878]'
      : vol.classification === 'Elevated'
        ? 'text-[#C59A5B]'
        : 'text-[#858E98]';
    const maxV = Math.max(0.5, ...vol.perClass.map((c) => c.avgVolPct || 0));

    return `
      <div class="mg-panel flex flex-col">
        <div class="mg-panel-head">
          <span>MARKET VOLATILITY (OBSERVED σ)</span>
          <span class="font-semibold ${badgeCls}">${esc(vol.classification.toUpperCase())}</span>
        </div>
        <div class="divide-y divide-[#1C222B] text-[11px]">
          ${vol.perClass.map((c) => {
            const w = c.avgVolPct !== null ? Math.min(100, Math.max(6, (c.avgVolPct / maxV) * 100)).toFixed(0) : '0';
            return `
              <div class="px-3 py-1.5 grid grid-cols-12 items-center gap-2">
                <span class="col-span-5 text-[#A1A8B0] truncate">${esc(c.label)}</span>
                <div class="col-span-4 h-1.5 bg-[#191F26] rounded-[1px] overflow-hidden"><div class="h-full bg-[#C59A5B]" style="width:${w}%;"></div></div>
                <span class="col-span-3 text-right font-num text-[#F1F3F5]">${c.avgVolPct !== null ? `${c.avgVolPct.toFixed(2)}%` : 'N/A'}</span>
              </div>
            `;
          }).join('')}
        </div>
        <div class="px-3 py-2 border-t border-[#252C34] text-[9.5px] text-[#858E98] leading-snug">
          ${esc(vol.formula)}
        </div>
      </div>
    `;
  }

  function buildActivityPanel(snap) {
    const act = snap.activity;
    const marketVolLeaders = [...snap.items].sort((a, b) => (b.volume || 0) - (a.volume || 0)).slice(0, 4);

    return `
      <div class="mg-panel flex flex-col">
        <div class="mg-panel-head">
          <span>TRADING ACTIVITY &amp; MOST ACTIVE</span>
          <span class="font-num text-[#7298BB]">${act.totalTrades} Executed</span>
        </div>
        <div class="p-3 space-y-2.5 text-[11px]">
          <div class="grid grid-cols-2 gap-2">
            ${global.CardUI.renderCard({ variant: 'terminal', tone: 'neutral', label: 'TEAM EXECUTED TRADES', value: String(act.totalTrades), valueSizeClass: 'text-[15px] font-bold' })}
            ${global.CardUI.renderCard({ variant: 'terminal', tone: 'cyan', label: 'TEAM EXECUTED VALUE', value: fmtINR(act.totalValue, 0), valueSizeClass: 'text-[15px] font-bold' })}
          </div>

          ${act.totalTrades === 0
            ? `<div class="text-[10.5px] text-[#858E98] py-1">No executed participant trades recorded yet (pending/cancelled orders excluded).</div>`
            : `<div class="text-[10.5px] text-[#A1A8B0] flex justify-between border-t border-[#252C34] pt-1.5">
                 <span>Top Traded: <strong class="text-[#E5E7EB]">${esc(act.mostActiveInstrument.symbol)}</strong></span>
                 <span class="font-num text-[#F1F3F5]">${act.mostActiveInstrument.tradeCount} fills · ${fmtINR(act.mostActiveInstrument.tradedValue, 0)}</span>
               </div>`}

          <div class="border-t border-[#252C34] pt-2">
            <div class="text-[9.5px] text-[#858E98] uppercase mb-1">Market Volume Leaders (Session Engine)</div>
            <div class="divide-y divide-[#1C222B]">
              ${marketVolLeaders.map((it) => `
                <div onclick="${it.openAction}" class="py-1 flex items-center justify-between hover:bg-[#191F26] cursor-pointer px-1">
                  <span class="text-[#E5E7EB] font-medium">${esc(it.symbol)} <span class="text-[9.5px] text-[#858E98]">(${esc(it.groupLabel)})</span></span>
                  <span class="font-num text-[#F1F3F5]">${fmtVol(it.volume, it.assetType === 'CRYPTO', it.qtyDecimals, it.symbol)}</span>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function buildEventImpactPanel(snap) {
    const events = snap.eventImpact.slice(0, 4);
    return `
      <div class="mg-panel flex flex-col">
        <div class="mg-panel-head">
          <span>EVENT IMPACT &amp; INTELLIGENCE</span>
          <button type="button" onclick="navigateTo('news')" class="text-[9.5px] text-[#7298BB] hover:underline normal-case font-normal cursor-pointer">Full Wire →</button>
        </div>
        <div class="divide-y divide-[#1C222B] text-[11px]">
          ${events.length === 0
            ? '<div class="p-4 text-center text-[#858E98]">No published simulation market events recorded yet.</div>'
            : events.map((ev) => `
              <div class="px-3 py-2 space-y-1">
                <div class="flex items-center justify-between gap-2 text-[9.5px]">
                  <span class="font-num text-[#858E98]">${fmtTime(ev.timestamp)}</span>
                  <span class="text-[#A1A8B0]">${esc(ev.category)}</span>
                  ${ev.observedAvgPct !== null ? `<span class="font-num font-semibold ${dirCls(ev.observedAvgPct)}">${fmtSignedPct(ev.observedAvgPct)}</span>` : '<span class="text-[#626B75]">--</span>'}
                </div>
                <div class="text-[#E5E7EB] font-medium leading-snug">${esc(ev.headline)}</div>
                <div class="text-[9.5px] text-[#858E98]">${esc(ev.attributionLabel)}${ev.affectedStocks.length ? `: ${ev.affectedStocks.join(', ')}` : ''}</div>
              </div>
            `).join('')}
        </div>
      </div>
    `;
  }

  function buildTimelinePanel(snap) {
    return `
      <div class="mg-panel flex flex-col">
        <div class="mg-panel-head"><span>MARKET ACTIVITY TIMELINE</span></div>
        <div class="divide-y divide-[#1C222B] text-[11px] max-h-[250px] overflow-y-auto">
          ${snap.timeline.map((ev) => `
            <div onclick="${ev.action}" class="px-3 py-1.5 hover:bg-[#191F26] cursor-pointer flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="text-[#E5E7EB] truncate">${esc(ev.title)}</div>
                <div class="text-[9.5px] font-num text-[#858E98]">${fmtTime(ev.time)} · ${esc(ev.detail)}</div>
              </div>
              ${ev.pct !== null ? `<span class="font-num font-semibold shrink-0 ${dirCls(ev.pct)}">${fmtSignedPct(ev.pct)}</span>` : ''}
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function renderPanelById(id, snap, ui) {
    if (id === 'asset-move') return buildAverageAssetMovePanel(snap);
    if (id === 'breadth') return buildMarketBreadthPanel(snap, ui);
    if (id === 'spread') return buildSpreadOfMovesPanel(snap);
    if (id === 'sectors') return buildSectorPerformancePanel(snap);
    if (id === 'volatility') return buildVolatilityPanel(snap);
    if (id === 'activity') return buildActivityPanel(snap);
    if (id === 'event-impact') return buildEventImpactPanel(snap);
    if (id === 'timeline') return buildTimelinePanel(snap);
    return '';
  }

  // =========================================================================
  // DEDICATED SUB-VIEWS: BOARD | PERFORMANCE | BREADTH | EVENT IMPACT | ACTIVITY
  // =========================================================================
  function renderBoardView(snap, ui) {
    const aFilter = ui.glanceBoardAsset || 'ALL';
    const sFilter = ui.glanceBoardSector || 'All';
    const sortBy = ui.glanceBoardSort || 'ret-desc';
    const search = (ui.glanceBoardSearch || '').trim().toLowerCase();

    let rows = snap.items.filter((it) => {
      if (aFilter !== 'ALL' && it.assetType !== aFilter) return false;
      if (sFilter !== 'All' && it.sector !== sFilter) return false;
      if (search && !it.symbol.toLowerCase().includes(search) && !it.name.toLowerCase().includes(search)) return false;
      return true;
    });

    rows = [...rows].sort((a, b) => {
      if (sortBy === 'ret-asc') return (a.periodPct ?? 999) - (b.periodPct ?? 999);
      if (sortBy === 'vol-desc') return (b.volume || 0) - (a.volume || 0);
      if (sortBy === 'val-desc') return (b.participantValue || 0) - (a.participantValue || 0);
      if (sortBy === 'vola-desc') return (b.obsVolatilityPct ?? -1) - (a.obsVolatilityPct ?? -1);
      if (sortBy === 'vola-asc') return (a.obsVolatilityPct ?? 999) - (b.obsVolatilityPct ?? 999);
      return (b.periodPct ?? -999) - (a.periodPct ?? -999);
    });

    return `
      <div class="mg-panel flex flex-col">
        <div class="mg-panel-head flex-wrap py-2">
          <span>MULTI-ASSET INSTRUMENT BOARD (<span class="font-num">${rows.length}/${snap.items.length}</span>)</span>
          <div class="flex flex-wrap items-center gap-2 normal-case font-normal text-[11px]">
            <input id="mg-board-search" type="text" value="${esc(ui.glanceBoardSearch || '')}" oninput="setGlanceBoardSearch(this.value)" placeholder="Filter symbol or name..." class="mg-btn px-2 py-1 text-[11px] outline-none w-44 text-[#E5E7EB]"/>
            <select onchange="setGlanceBoardAsset(this.value)" class="mg-btn px-2 py-1 text-[11px] outline-none cursor-pointer">
              <option value="ALL" ${aFilter === 'ALL' ? 'selected' : ''}>All Asset Classes</option>
              ${global.MarketGlanceEngine.ASSET_CLASS_META.map((m) => `<option value="${m.key}" ${aFilter === m.key ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}
            </select>
            ${aFilter === 'EQUITY' ? `
              <select onchange="setGlanceBoardSector(this.value)" class="mg-btn px-2 py-1 text-[11px] outline-none cursor-pointer">
                <option value="All">All Sectors</option>
                ${(global.MarketData.SECTORS || []).map((sec) => `<option value="${sec}" ${sFilter === sec ? 'selected' : ''}>${esc(sec)}</option>`).join('')}
              </select>
            ` : ''}
            <select onchange="setGlanceBoardSort(this.value)" class="mg-btn px-2 py-1 text-[11px] outline-none cursor-pointer">
              <option value="ret-desc" ${sortBy === 'ret-desc' ? 'selected' : ''}>Sort: Highest Return</option>
              <option value="ret-asc" ${sortBy === 'ret-asc' ? 'selected' : ''}>Sort: Lowest Return</option>
              <option value="vol-desc" ${sortBy === 'vol-desc' ? 'selected' : ''}>Sort: Highest Volume</option>
              <option value="val-desc" ${sortBy === 'val-desc' ? 'selected' : ''}>Sort: Participant Traded Value</option>
              <option value="vola-desc" ${sortBy === 'vola-desc' ? 'selected' : ''}>Sort: Highest Volatility</option>
              <option value="vola-asc" ${sortBy === 'vola-asc' ? 'selected' : ''}>Sort: Lowest Volatility</option>
            </select>
          </div>
        </div>
        <div class="overflow-x-auto max-h-[600px]">
          <table class="w-full text-left text-[11px] whitespace-nowrap">
            <thead class="sticky top-0 bg-[#161b22] text-[10px] text-[#858E98] border-b border-[#252c36] uppercase z-10">
              <tr>
                <th class="py-2 px-3">Symbol</th>
                <th class="py-2 px-3">Instrument</th>
                <th class="py-2 px-3">Asset Class</th>
                <th class="py-2 px-3 text-right">Current Price / NAV</th>
                <th class="py-2 px-3 text-right">Abs Change</th>
                <th class="py-2 px-3 text-right">Return %</th>
                <th class="py-2 px-3 text-right">Mkt Vol</th>
                <th class="py-2 px-3 text-right">Team Val</th>
                <th class="py-2 px-3 text-right">Obs Vol σ</th>
                <th class="py-2 px-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[#1D242E]">
              ${rows.map((r) => `
                <tr onclick="${r.openAction}" class="hover:bg-[#191F26] cursor-pointer">
                  <td class="py-1.5 px-3 font-medium text-[#7298BB] font-num"><span class="inline-flex items-center gap-2">${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: r.symbol, name: r.name, assetType: r.assetType, size: 18 }) : ''}<span>${esc(r.symbol)}</span></span></td>
                  <td class="py-1.5 px-3 text-[#E5E7EB] max-w-[210px] truncate">${esc(r.name)}</td>
                  <td class="py-1.5 px-3 text-[#858E98]">${esc(r.groupLabel)}</td>
                  <td class="py-1.5 px-3 text-right font-num text-[#F1F3F5]">${fmtVal(r.currentPrice, r.decimals, r.pricePrefix)}</td>
                  <td class="py-1.5 px-3 text-right font-num ${dirCls(r.periodAbs)}">${r.periodAbs !== null ? `${r.periodAbs >= 0 ? '+' : ''}${Number(r.periodAbs).toFixed(2)}` : 'N/A'}</td>
                  <td class="py-1.5 px-3 text-right font-num font-semibold ${dirCls(r.periodPct)}">${r.periodPct !== null ? fmtSignedPct(r.periodPct) : 'N/A'}</td>
                  <td class="py-1.5 px-3 text-right font-num text-[#A1A8B0]">${fmtVol(r.volume, r.assetType === 'CRYPTO', r.qtyDecimals, r.symbol)}</td>
                  <td class="py-1.5 px-3 text-right font-num text-[#A1A8B0]">${r.participantValue > 0 ? fmtINR(r.participantValue, 0) : '₹0'}</td>
                  <td class="py-1.5 px-3 text-right font-num text-[#C59A5B]">${r.obsVolatilityPct !== null ? `${r.obsVolatilityPct.toFixed(2)}%` : 'N/A'}</td>
                  <td class="py-1.5 px-3 text-center text-[9.5px] ${r.frozen ? 'text-[#C97878]' : 'text-[#858E98]'}">
                    ${r.assetType === 'EQUITY' ? `<button type="button" onclick="event.stopPropagation(); openStockIntelligenceGraph('${esc(r.symbol)}')" class="px-1.5 py-0.5 rounded bg-[#191F26] hover:bg-[#222A35] border border-[#303741] text-[#A1A8B0] hover:text-[#E5E7EB] text-[9.5px] cursor-pointer mr-1">View Intelligence Graph</button>` : ''}
                    <span>${esc(r.statusLabel)}</span>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderPerformanceTabView(snap) {
    const nifty = state.indices && state.indices.NIFTY50;
    const sensex = state.indices && state.indices.SENSEX;
    const nHist = nifty ? (nifty.history || []).slice(-60) : [];
    const sHist = sensex ? (sensex.history || []).slice(-60) : [];
    const buildIdxRet = (arr) => {
      if (arr.length < 2) return [];
      const base = arr[0].value || 1;
      return arr.map((p) => round2(((p.value - base) / base) * 100));
    };
    const rN = buildIdxRet(nHist);
    const rS = buildIdxRet(sHist);
    const allV = [...rN, ...rS, 0];
    const mn = Math.min(...allV);
    const mx = Math.max(...allV);
    const sp = mx - mn || 1;
    const w = 880;
    const h = 190;
    const padL = 20;
    const padR = 54;
    const padT = 16;
    const padB = 22;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const toY = (v) => padT + ((mx - v) / sp) * ph;
    const mkLine = (arr) => arr.map((v, i) => `${(padL + (arr.length <= 1 ? pw * 0.5 : (i / (arr.length - 1)) * pw)).toFixed(1)},${toY(v).toFixed(1)}`).join(' ');

    return `
      <div class="space-y-3">
        <div class="mg-panel p-3 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span class="font-semibold text-[#E5E7EB]">BENCHMARK INDEX RELATIVE PERFORMANCE (%)</span>
            <div class="flex items-center gap-4">
              <span class="text-[#7298BB]">● SIM NIFTY 50: <strong class="font-num">${nifty ? fmtSignedPct(nifty.pctChange) : '--'}</strong></span>
              <span class="text-[#C59A5B]">● SIM SENSEX: <strong class="font-num">${sensex ? fmtSignedPct(sensex.pctChange) : '--'}</strong></span>
            </div>
          </div>
          <svg viewBox="0 0 ${w} ${h}" class="w-full h-[185px] block">
            <line x1="${padL}" y1="${toY(0).toFixed(1)}" x2="${padL + pw}" y2="${toY(0).toFixed(1)}" stroke="#29313A" stroke-dasharray="3 3"/>
            <text x="${padL + pw + 8}" y="${padT + 8}" fill="#858E98" font-family="'IBM Plex Mono', monospace" font-size="9.5">${mx.toFixed(2)}%</text>
            <text x="${padL + pw + 8}" y="${toY(0) + 3}" fill="#858E98" font-family="'IBM Plex Mono', monospace" font-size="9.5">0.00%</text>
            <text x="${padL + pw + 8}" y="${padT + ph}" fill="#858E98" font-family="'IBM Plex Mono', monospace" font-size="9.5">${mn.toFixed(2)}%</text>
            ${rN.length >= 2 ? `<polyline fill="none" stroke="#7298BB" stroke-width="1.8" points="${mkLine(rN)}"/>` : ''}
            ${rS.length >= 2 ? `<polyline fill="none" stroke="#C59A5B" stroke-width="1.8" points="${mkLine(rS)}"/>` : ''}
          </svg>
        </div>

        <div class="mg-panel overflow-hidden">
          <div class="mg-panel-head"><span>ASSET CLASS PERFORMANCE BREAKDOWN</span><span class="text-[9.5px] font-normal normal-case text-[#858E98]">Equal-Weighted constituent moves</span></div>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-[11px] whitespace-nowrap">
              <thead class="bg-[#161b22] text-[10px] text-[#858E98] border-b border-[#252c36] uppercase">
                <tr>
                  <th class="py-2 px-3">Asset Class</th>
                  <th class="py-2 px-3 text-right">Instruments</th>
                  <th class="py-2 px-3 text-right">Adv / Dec</th>
                  <th class="py-2 px-3 text-right">Avg Move (%)</th>
                  <th class="py-2 px-3">Additional Yield / Note</th>
                  <th class="py-2 px-3 w-24 text-center">Trend</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#1D242E]">
                ${snap.assetClasses.map((a) => `
                  <tr onclick="setMarketCategory('${a.route}')" class="hover:bg-[#191F26] cursor-pointer">
                    <td class="py-2 px-3 font-medium text-[#E5E7EB]">${esc(a.label)}</td>
                    <td class="py-2 px-3 text-right font-num text-[#A1A8B0]">${a.validCount}/${a.totalCount}</td>
                    <td class="py-2 px-3 text-right font-num"><span class="text-[#72A88A]">${a.advancing}</span> / <span class="text-[#C97878]">${a.declining}</span></td>
                    <td class="py-2 px-3 text-right font-num font-semibold ${dirCls(a.avgPct)}">${a.avgPct !== null ? fmtSignedPct(a.avgPct) : 'N/A'}</td>
                    <td class="py-2 px-3 font-num text-[10px] text-[#858E98]">${esc(a.extraMetric || a.methodLabel)}</td>
                    <td class="py-2 px-3">${buildSparkSvg(a.sparkValues, a.avgPct, 82, 20)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  function renderBreadthTabView(snap, ui) {
    const bh = snap.breadthHistory || [];
    const w = 880;
    const h = 160;
    const padL = 20;
    const padR = 46;
    const padT = 14;
    const padB = 22;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const pts = bh.map((b, i) => `${(padL + (bh.length <= 1 ? pw * 0.5 : (i / (bh.length - 1)) * pw)).toFixed(1)},${(padT + ((100 - b.pctAdv) / 100) * ph).toFixed(1)}`).join(' ');

    return `
      <div class="space-y-3">
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
          ${buildMarketBreadthPanel(snap, ui)}
          ${buildSpreadOfMovesPanel(snap)}
        </div>
        <div class="mg-panel p-3 space-y-2">
          <div class="flex items-center justify-between text-[11px]">
            <span class="font-semibold text-[#E5E7EB]">EQUITY ADVANCE % HISTORY (OBSERVED SESSION SNAPSHOTS)</span>
            <span class="font-num text-[#858E98]">${bh.length} snapshots</span>
          </div>
          ${bh.length < 2
            ? '<div class="py-8 text-center text-[11px] text-[#858E98]">Insufficient historical snapshots recorded yet.</div>'
            : `<svg viewBox="0 0 ${w} ${h}" class="w-full h-[155px] block">
                <line x1="${padL}" y1="${padT + ph * 0.5}" x2="${padL + pw}" y2="${padT + ph * 0.5}" stroke="#29313A" stroke-dasharray="3 3"/>
                <text x="${padL + pw + 6}" y="${padT + 8}" fill="#858E98" font-family="'IBM Plex Mono', monospace" font-size="9.5">100%</text>
                <text x="${padL + pw + 6}" y="${padT + ph * 0.5 + 3}" fill="#858E98" font-family="'IBM Plex Mono', monospace" font-size="9.5">50%</text>
                <text x="${padL + pw + 6}" y="${padT + ph}" fill="#858E98" font-family="'IBM Plex Mono', monospace" font-size="9.5">0%</text>
                <polyline fill="none" stroke="#72A88A" stroke-width="1.8" points="${pts}"/>
              </svg>`}
        </div>
      </div>
    `;
  }

  function renderEventImpactTabView(snap) {
    return `
      <div class="space-y-3">
        ${state.activeEventBanner ? `
          <div class="mg-panel p-3 border-l-2 border-l-[#C59A5B] flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div>
              <span class="text-[#C59A5B] font-semibold uppercase tracking-wider">ACTIVE MARKET ANNOUNCEMENT:</span>
              <span class="text-[#E5E7EB] ml-1.5">${esc(state.activeEventBanner.headline || state.activeEventBanner)}</span>
            </div>
            <button type="button" onclick="navigateTo('news')" class="mg-btn px-2.5 py-1 text-[10.5px] cursor-pointer">Open Market Intelligence →</button>
          </div>
        ` : ''}
        <div class="mg-panel overflow-hidden">
          <div class="mg-panel-head"><span>PUBLISHED SIMULATION EVENTS &amp; OBSERVED MARKET MOVEMENTS</span></div>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-[11px] whitespace-nowrap">
              <thead class="bg-[#161b22] text-[10px] text-[#858E98] border-b border-[#252c36] uppercase">
                <tr>
                  <th class="py-2 px-3">Time</th>
                  <th class="py-2 px-3">Category</th>
                  <th class="py-2 px-3">Event Headline</th>
                  <th class="py-2 px-3">Affected Sectors / Assets</th>
                  <th class="py-2 px-3 text-right">Observed Post-Event Move</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#1D242E]">
                ${snap.eventImpact.length === 0
                  ? '<tr><td colspan="5" class="py-6 text-center text-[#858E98]">No public events released yet.</td></tr>'
                  : snap.eventImpact.map((ev) => `
                    <tr onclick="navigateTo('news')" class="hover:bg-[#191F26] cursor-pointer">
                      <td class="py-2 px-3 font-num text-[#858E98]">${fmtTime(ev.timestamp)}</td>
                      <td class="py-2 px-3 text-[#C59A5B]">${esc(ev.category)}</td>
                      <td class="py-2 px-3 text-[#E5E7EB] max-w-[360px] truncate">${esc(ev.headline)}</td>
                      <td class="py-2 px-3 text-[#A1A8B0]">${esc([...ev.affectedSectors, ...ev.affectedStocks].slice(0, 4).join(', ') || 'Broad Market')}</td>
                      <td class="py-2 px-3 text-right font-num font-semibold ${dirCls(ev.observedAvgPct)}">${ev.observedAvgPct !== null ? `${fmtSignedPct(ev.observedAvgPct)} (${ev.matchedCount})` : 'Broad'}</td>
                    </tr>
                  `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  function renderActivityTabView(snap) {
    const act = snap.activity;
    return `
      <div class="space-y-3">
        ${buildActivityPanel(snap)}
        <div class="mg-panel overflow-hidden">
          <div class="mg-panel-head"><span>GENUINE EXECUTED TRANSACTIONS LEDGER (SELECTED PERIOD)</span><span class="font-num text-[#858E98]">${act.totalTrades} fills</span></div>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-[11px] whitespace-nowrap">
              <thead class="bg-[#161b22] text-[10px] text-[#858E98] border-b border-[#252c36] uppercase">
                <tr>
                  <th class="py-2 px-3">Txn ID</th>
                  <th class="py-2 px-3">Time</th>
                  <th class="py-2 px-3">Instrument</th>
                  <th class="py-2 px-3">Market</th>
                  <th class="py-2 px-3">Side</th>
                  <th class="py-2 px-3 text-right">Qty</th>
                  <th class="py-2 px-3 text-right">Price</th>
                  <th class="py-2 px-3 text-right">Executed Value</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#1D242E]">
                ${act.executedTransactions.length === 0
                  ? '<tr><td colspan="8" class="py-6 text-center text-[#858E98]">No genuine executed team transactions recorded in this window.</td></tr>'
                  : act.executedTransactions.slice(0, 40).map((t) => `
                    <tr class="hover:bg-[#191F26]">
                      <td class="py-2 px-3 font-num text-[#7298BB]">${esc(t.id)}</td>
                      <td class="py-2 px-3 font-num text-[#858E98]">${esc(t.time || fmtTime(t.timestamp))}</td>
                      <td class="py-2 px-3 font-medium text-[#E5E7EB]">${esc(t.ticker || t.symbol)}</td>
                      <td class="py-2 px-3 text-[#858E98]">${esc(t.assetType || 'EQUITY')}</td>
                      <td class="py-2 px-3 font-semibold ${String(t.side).includes('BUY') ? 'text-[#72A88A]' : 'text-[#C97878]'}">${esc(t.type || t.side)}</td>
                      <td class="py-2 px-3 text-right font-num text-[#F1F3F5]">${t.quantity}</td>
                      <td class="py-2 px-3 text-right font-num text-[#F1F3F5]">${fmtINR(t.price)}</td>
                      <td class="py-2 px-3 text-right font-num font-semibold text-[#F1F3F5]">${fmtINR(t.orderValue !== undefined ? t.orderValue : t.totalAmount)}</td>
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
  // MAIN WORKSPACE RENDERER
  // =========================================================================
  function renderMarketGlanceView(reason) {
    const root = document.getElementById('market-glance-root');
    if (!root || !global.MarketGlanceEngine) return;

    const ui = ensureGlanceState();
    const activeEl = typeof document !== 'undefined' && document.activeElement;
    const isTypingBoardSearch = Boolean(activeEl && activeEl.id === 'mg-board-search');
    const boardSelPos = isTypingBoardSearch ? activeEl.selectionStart : null;

    const snap = global.MarketGlanceEngine.getSnapshot(ui.glanceTimeframe, ui.glanceBreadthScope);
    const pulseCat = getPulseCatalogue(snap);
    const pulseItems = ui.glancePulseIds.map((id) => pulseCat[id]).filter(Boolean);
    const isOpen = state.marketStatus === 'OPEN' || state.marketStatus === 'EMERGENCY TRADING';
    const statusText = state.marketStatus === 'OPEN' ? 'SIM OPEN' : state.marketStatus === 'FROZEN' ? 'SIM FROZEN' : state.marketStatus;
    const simM = state.simClock && Number.isFinite(state.simClock.currentSimMonth) ? state.simClock.currentSimMonth.toFixed(2) : '0.00';

    const tabs = [
      { id: 'overview', label: 'Overview', icon: 'dashboard' },
      { id: 'board', label: 'Board', icon: 'table_rows' },
      { id: 'performance', label: 'Performance', icon: 'monitoring' },
      { id: 'breadth', label: 'Breadth', icon: 'donut_small' },
      { id: 'event-impact', label: 'Event Impact', icon: 'bolt' },
      { id: 'activity', label: 'Activity', icon: 'receipt_long' }
    ];

    const timeframes = [
      { id: '1H', label: '1H' },
      { id: '3H', label: '3H' },
      { id: '6H', label: '6H' },
      { id: 'FULL', label: 'Full Event' }
    ];

    const activeTab = ui.glanceTab || 'overview';
    let mainBodyHtml = '';
    if (activeTab === 'board') {
      mainBodyHtml = renderBoardView(snap, ui);
    } else if (activeTab === 'performance') {
      mainBodyHtml = renderPerformanceTabView(snap);
    } else if (activeTab === 'breadth') {
      mainBodyHtml = renderBreadthTabView(snap, ui);
    } else if (activeTab === 'event-impact') {
      mainBodyHtml = renderEventImpactTabView(snap);
    } else if (activeTab === 'activity') {
      mainBodyHtml = renderActivityTabView(snap);
    } else {
      const enabledPanels = (ui.glanceActivePanels || []).filter((id, idx, a) => a.indexOf(id) === idx && AVAILABLE_PANELS.some((p) => p.id === id));
      mainBodyHtml = `
        <!-- PRIMARY 3-COLUMN ANALYTICAL WORKSPACE (~25% | ~50% | ~25%) -->
        <div class="grid grid-cols-1 xl:grid-cols-12 gap-2.5 items-start">
          <div class="xl:col-span-3">${buildRiskSentimentPanel(snap.sentiment, ui.glanceTimeframe === 'FULL' ? 'FULL' : ui.glanceTimeframe)}</div>
          <div class="xl:col-span-6">${buildCentralHeatmapPanel(snap, ui)}</div>
          <div class="xl:col-span-3">${buildLeadersLaggardsPanel(snap, ui)}</div>
        </div>

        <!-- LOWER MODULAR ANALYTICAL DECK -->
        <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 items-start">
          ${enabledPanels.map((pid) => renderPanelById(pid, snap, ui)).join('')}
        </div>
      `;
    }

    root.innerHTML = `
      <div class="mg-terminal min-h-full p-2.5 md:p-3 space-y-2.5 text-[12px]">

        <!-- 1. COMPACT TERMINAL HEADER -->
        <div class="mg-panel px-3 py-1.5 flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2.5">
            ${global.BadgeUI ? global.BadgeUI.render({ label: 'Mkts', variant: 'info', size: 'xs' }) : '<span class="bs-badge bs-badge--xs bs-badge--info">Mkts</span>'}
            <h1 class="text-[14px] font-semibold text-[#E5E7EB] tracking-tight">Markets at a Glance</h1>
            ${global.BadgeUI ? global.BadgeUI.renderMarketStatus(state.marketStatus, { label: state.marketStatus === 'OPEN' ? 'Sim Open' : state.marketStatus === 'FROZEN' ? 'Sim Frozen' : undefined, size: 'xs' }) : `<span class="bs-badge bs-badge--xs ${isOpen ? 'bs-badge--success' : 'bs-badge--error'}">${esc(statusText)}</span>`}
          </div>

          <div class="flex flex-wrap items-center gap-3 text-[10.5px] text-[#858E98]">
            <span>${esc(state.roundLabel || 'ROUND 01')} · <span class="font-num text-[#E5E7EB]">M${simM}</span></span>
            <span>Tick <strong class="font-num text-[#E5E7EB]">#${state.tickCount}</strong> (<span class="font-num">${fmtTime(state.lastTickAt)}</span>)</span>
            <span class="hidden sm:inline">Next: <strong class="font-num text-[#7298BB] sim-tick-countdown">${fmtCountdown(getSecondsUntilNextTick())}</strong></span>
            <button type="button" onclick="navigateTo('markets')" class="mg-btn px-2 py-0.5 text-[10.5px] cursor-pointer">Close ×</button>
          </div>
        </div>

        <!-- 2. MARKET CONTROLS & NAVIGATION TOOLBAR -->
        <div class="mg-panel px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <!-- View Tabs -->
          <div class="flex flex-wrap items-center gap-1">
            ${tabs.map((t) => `
              <button type="button" onclick="setGlanceTab('${t.id}')" class="px-2.5 py-1 rounded-[3px] inline-flex items-center gap-1 cursor-pointer ${activeTab === t.id ? 'mg-btn-active font-medium' : 'mg-btn'}">
                <span class="material-symbols-outlined text-[14px]">${t.icon}</span>
                <span>${esc(t.label)}</span>
              </button>
            `).join('')}
          </div>

          <!-- Timeframe Selector -->
          <div class="flex items-center gap-1">
            ${timeframes.map((tf) => `
              <button type="button" onclick="setGlanceTimeframe('${tf.id}')" class="px-2 py-1 rounded-[3px] font-num cursor-pointer ${ui.glanceTimeframe === tf.id ? 'mg-btn-active font-semibold' : 'mg-btn'}">${esc(tf.label)}</button>
            `).join('')}
          </div>

          <!-- Toolbar Actions: Refresh | + Add Panel | Pulse | Reset -->
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" onclick="refreshMarketGlance()" class="mg-btn px-2 py-1 inline-flex items-center gap-1 cursor-pointer">
              <span class="material-symbols-outlined text-[14px]">refresh</span> Refresh
            </button>

            <div class="relative">
              <button type="button" onclick="toggleGlanceMenu('add-panel')" class="mg-btn px-2 py-1 inline-flex items-center gap-1 cursor-pointer">+ Add panel</button>
              ${openMenu === 'add-panel' ? `
                <div class="absolute right-0 top-full mt-1 z-30 w-60 bg-[#181E27] border border-[#303741] rounded shadow-xl p-1.5 text-[11px]">
                  <div class="px-2 py-1 text-[9.5px] uppercase text-[#858E98] border-b border-[#252C34] mb-1">Toggle Analytical Panels</div>
                  ${AVAILABLE_PANELS.map((p) => {
                    const active = (ui.glanceActivePanels || []).includes(p.id);
                    return `
                      <button type="button" onclick="toggleGlancePanel('${p.id}')" class="w-full text-left px-2 py-1 rounded hover:bg-[#222A35] flex items-center justify-between cursor-pointer ${active ? 'text-[#E5E7EB]' : 'text-[#858E98]'}">
                        <span>${esc(p.label)}</span>
                        <span class="font-num text-[10px] ${active ? 'text-[#72A88A]' : 'text-[#626B75]'}">${active ? '✓ Active' : '+ Add'}</span>
                      </button>
                    `;
                  }).join('')}
                </div>
              ` : ''}
            </div>

            <div class="relative">
              <button type="button" onclick="toggleGlanceMenu('pulse')" class="mg-btn px-2 py-1 inline-flex items-center gap-1 cursor-pointer">Pulse ⌄</button>
              ${openMenu === 'pulse' ? `
                <div class="absolute right-0 top-full mt-1 z-30 w-52 bg-[#181E27] border border-[#303741] rounded shadow-xl p-1.5 text-[11px] max-h-64 overflow-y-auto">
                  <div class="px-2 py-1 text-[9.5px] uppercase text-[#858E98] border-b border-[#252C34] mb-1">Customize Pulse Strip</div>
                  ${Object.values(pulseCat).map((pc) => {
                    const on = ui.glancePulseIds.includes(pc.id);
                    return `
                      <button type="button" onclick="toggleGlancePulseItem('${esc(pc.id)}')" class="w-full text-left px-2 py-1 rounded hover:bg-[#222A35] flex items-center justify-between cursor-pointer ${on ? 'text-[#E5E7EB]' : 'text-[#858E98]'}">
                        <span>${esc(pc.label)}</span>
                        <span class="font-num text-[10px] ${on ? 'text-[#72A88A]' : 'text-[#626B75]'}">${on ? 'ON' : 'OFF'}</span>
                      </button>
                    `;
                  }).join('')}
                </div>
              ` : ''}
            </div>

            <button type="button" onclick="resetGlanceLayout()" class="mg-btn px-2 py-1 inline-flex items-center gap-1 cursor-pointer">
              <span class="material-symbols-outlined text-[14px]">restart_alt</span> Reset
            </button>
          </div>
        </div>

        <!-- 3. HORIZONTAL MARKET PULSE STRIP -->
        <div class="mg-panel flex items-stretch overflow-hidden">
          <div class="px-2 bg-[#161B22] border-r border-[#252C36] flex items-center justify-center shrink-0">
            <span class="text-[9px] font-bold tracking-widest text-[#858E98]" style="writing-mode:vertical-rl; transform:rotate(180deg);">PULSE</span>
          </div>
          <div class="flex items-stretch overflow-x-auto flex-1 divide-x divide-[#1E242E]">
            ${pulseItems.map((pt) => {
              const pTone = pt.pct > 0.005 ? 'hover:bg-[#121c18]' : pt.pct < -0.005 ? 'hover:bg-[#1c1316]' : 'hover:bg-[#191F26]';
              return `
              <div onclick="${pt.action}" class="px-2.5 py-1.5 min-w-[132px] max-w-[155px] shrink-0 ${pTone} cursor-pointer flex flex-col justify-between gap-1 transition-colors">
                <div class="flex items-center gap-1.5 min-w-0">${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: pt.symbol || pt.id, name: pt.label, assetType: pt.assetType, size: 14 }) : ''}<span class="text-[9.5px] font-semibold text-[#858E98] truncate">${esc(pt.label)}</span></div>
                <div class="flex items-baseline justify-between gap-1.5 font-num">
                  <span class="text-[12px] font-semibold text-[#F1F3F5]">${esc(pt.val)}</span>
                  <span class="text-[10px] font-medium ${dirCls(pt.pct)}">${esc(pt.sub)}</span>
                </div>
                ${buildSparkSvg(pt.spark, pt.pct, 90, 20)}
              </div>`;
            }).join('')}
          </div>
        </div>

        <!-- 4. COMPACT OVERALL MARKET SNAPSHOT RIBBON -->
        <div class="mg-panel px-3 py-1.5 flex flex-wrap items-center justify-between gap-3 text-[11px]">
          <div class="flex flex-wrap items-center gap-4">
            <span>Direction: <strong class="${snap.breadth.direction === 'BULLISH' ? 'text-[#72A88A]' : snap.breadth.direction === 'BEARISH' ? 'text-[#C97878]' : 'text-[#E5E7EB]'}">${esc(snap.breadth.direction)}</strong></span>
            <span>Breadth: <strong class="font-num text-[#72A88A]">${snap.breadth.advancing} Adv</strong> / <strong class="font-num text-[#C97878]">${snap.breadth.declining} Dec</strong> / <span class="font-num text-[#929BA5]">${snap.breadth.unchanged} Unch</span></span>
            <span>A/D Ratio: <strong class="font-num text-[#F1F3F5]">${snap.breadth.adRatio !== null ? `${snap.breadth.adRatio.toFixed(2)}x` : `${snap.breadth.advancing}:0`}</strong></span>
            <span>Volatility: <strong class="text-[#C59A5B]">${esc(snap.volatility.classification)}</strong> <span class="font-num text-[#858E98]">(${snap.volatility.compositeVolPct !== null ? `${snap.volatility.compositeVolPct.toFixed(2)}%` : 'N/A'})</span></span>
          </div>
          <div class="flex items-center gap-4 text-[10.5px]">
            <span>Executed Activity: <strong class="font-num text-[#F1F3F5]">${snap.activity.totalTrades}</strong> trades (<strong class="font-num text-[#F1F3F5]">${fmtINR(snap.activity.totalValue, 0)}</strong>)</span>
            <span class="text-[#858E98]">Scope: <strong class="font-num text-[#A1A8B0]">${snap.items.length}</strong> Instruments</span>
          </div>
        </div>

        <!-- 5. ACTIVE WORKSPACE BODY -->
        ${mainBodyHtml}

      </div>
    `;

    if (isTypingBoardSearch) {
      const inp = document.getElementById('mg-board-search');
      if (inp) {
        inp.focus();
        if (typeof boardSelPos === 'number') {
          try { inp.setSelectionRange(boardSelPos, boardSelPos); } catch (e) {}
        }
      }
    }
  }

  // =========================================================================
  // GLOBAL ACTION HANDLERS
  // =========================================================================
  global.openMarketGlance = function (tabId) {
    const ui = ensureGlanceState();
    if (tabId) ui.glanceTab = tabId;
    openMenu = null;
    if (global.navigateTo) global.navigateTo('market-glance');
    else renderMarketGlanceView('OPEN');
  };

  global.setGlanceTab = function (tabId) {
    state.ui.glanceTab = tabId || 'overview';
    openMenu = null;
    renderMarketGlanceView('TAB');
  };

  global.setGlanceTimeframe = function (tf) {
    state.ui.glanceTimeframe = tf || 'FULL';
    openMenu = null;
    renderMarketGlanceView('TIMEFRAME');
  };

  global.refreshMarketGlance = function () {
    state.ui.glanceLastRefreshAt = Date.now();
    openMenu = null;
    renderMarketGlanceView('MANUAL_REFRESH');
    if (global.showToast) global.showToast('Market at a Glance synced from simulation state.', 'info');
  };

  global.toggleGlanceMenu = function (name) {
    openMenu = openMenu === name ? null : name;
    renderMarketGlanceView('MENU');
  };

  global.toggleGlancePanel = function (panelId) {
    const ui = ensureGlanceState();
    const idx = ui.glanceActivePanels.indexOf(panelId);
    if (idx === -1) ui.glanceActivePanels.push(panelId);
    else ui.glanceActivePanels.splice(idx, 1);
    renderMarketGlanceView('PANEL_TOGGLE');
  };

  global.toggleGlancePulseItem = function (id) {
    const ui = ensureGlanceState();
    const idx = ui.glancePulseIds.indexOf(id);
    if (idx === -1) ui.glancePulseIds.push(id);
    else if (ui.glancePulseIds.length > 1) ui.glancePulseIds.splice(idx, 1);
    renderMarketGlanceView('PULSE_TOGGLE');
  };

  global.resetGlanceLayout = function () {
    const ui = ensureGlanceState();
    ui.glanceTab = 'overview';
    ui.glanceTimeframe = 'FULL';
    ui.glanceHeatmapAsset = 'ALL';
    ui.glanceHeatmapSort = 'return-desc';
    ui.glanceLeadersAsset = 'ALL';
    ui.glanceBreadthScope = 'ALL';
    ui.glanceActivePanels = [...DEFAULT_PANELS];
    ui.glancePulseIds = [...DEFAULT_PULSE_IDS];
    openMenu = null;
    renderMarketGlanceView('RESET_LAYOUT');
  };

  global.setGlanceHeatmapAsset = function (val) {
    state.ui.glanceHeatmapAsset = val || 'ALL';
    renderMarketGlanceView('HEAT_FILTER');
  };

  global.setGlanceHeatmapSort = function (val) {
    state.ui.glanceHeatmapSort = val || 'return-desc';
    renderMarketGlanceView('HEAT_SORT');
  };

  global.hoverGlanceHeatTile = function (sym) {
    state.ui.glanceHoveredSymbol = sym;
    const insp = document.getElementById('mg-heat-inspector');
    const ui = ensureGlanceState();
    if (!insp || !global.MarketGlanceEngine) return;
    const snap = global.MarketGlanceEngine.getSnapshot(ui.glanceTimeframe, ui.glanceBreadthScope);
    const it = snap.items.find((x) => x.symbol === sym || x.id === sym);
    if (it) {
      insp.innerHTML = `
        ${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: it.symbol, name: it.name, assetType: it.assetType, size: 18 }) : ''}
        <strong class="text-[#E5E7EB]">${esc(it.symbol)}</strong>
        <span class="text-[#858E98] truncate">${esc(it.name)} (${esc(it.groupLabel)})</span>
        <span class="font-num text-[#F1F3F5]">${fmtVal(it.currentPrice, it.decimals, it.pricePrefix)}</span>
        <span class="font-num ${dirCls(it.periodPct)}">${it.periodPct !== null ? fmtSignedPct(it.periodPct) : 'N/A'}</span>
        <span class="font-num text-[#858E98]">Vol: ${fmtVol(it.volume, it.assetType === 'CRYPTO', it.qtyDecimals, it.symbol)}</span>
        ${it.assetType === 'EQUITY' ? `<button type="button" onclick="openStockIntelligenceGraph('${esc(it.symbol)}')" class="ml-1 px-2 py-0.5 rounded bg-[#1E2936] hover:bg-[#243242] border border-[#7298BB] text-[#E5E7EB] text-[10px] cursor-pointer">View Intelligence Graph</button>` : ''}
      `;
    }
  };

  global.setGlanceLeadersAsset = function (val) {
    state.ui.glanceLeadersAsset = val || 'ALL';
    renderMarketGlanceView('LEADERS_FILTER');
  };

  global.setGlanceBreadthScope = function (val) {
    state.ui.glanceBreadthScope = val || 'ALL';
    renderMarketGlanceView('BREADTH_SCOPE');
  };

  global.setGlanceBoardAsset = function (val) {
    state.ui.glanceBoardAsset = val || 'ALL';
    state.ui.glanceBoardSector = 'All';
    renderMarketGlanceView('BOARD_ASSET');
  };

  global.setGlanceBoardSector = function (val) {
    state.ui.glanceBoardSector = val || 'All';
    renderMarketGlanceView('BOARD_SECTOR');
  };

  global.setGlanceBoardSort = function (val) {
    state.ui.glanceBoardSort = val || 'ret-desc';
    renderMarketGlanceView('BOARD_SORT');
  };

  global.setGlanceBoardSearch = function (q) {
    state.ui.glanceBoardSearch = String(q || '');
    const focusPos = typeof document !== 'undefined' && document.activeElement && document.activeElement.selectionStart;
    renderMarketGlanceView('BOARD_SEARCH');
    const inp = document.getElementById('mg-board-search');
    if (inp) {
      inp.focus();
      if (typeof focusPos === 'number') {
        try { inp.setSelectionRange(focusPos, focusPos); } catch (e) {}
      }
    }
  };

  global.MarketGlanceUI = {
    AVAILABLE_PANELS,
    renderMarketGlanceView,
    ensureGlanceState
  };
})(typeof window !== 'undefined' ? window : globalThis);
