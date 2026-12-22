/**
 * Black Swan Terminal - Institutional Stock Comparison Workspace
 * Compares any two simulation equities across 9 analytical tabs:
 * Overview, Performance, Price, Company Profile, Dividends, Financials,
 * Technicals, Risk Analysis, and Portfolio Impact.
 */
(function (global) {
  'use strict';

  const { esc, fmtINR, fmtSignedINR, fmtSignedPct, fmtTime } = global.MarketUtils;
  const { state, round2, getStock, getAllStocks } = global.MarketState;
  const { getPortfolioSummary, getHoldingForTicker } = global.PortfolioEngine;

  const COLORS = {
    stockA: '#6F9BC5',
    stockB: '#C58A65',
    pos: '#72A88A',
    neg: '#C97878',
    neutral: '#929BA5',
    muted: '#858E98',
    grid: '#29313A',
    heading: '#E5E7EB',
    num: '#F1F3F5',
    surface: '#151A20',
    surface2: '#191F26',
    surfaceElev: '#1E252D',
    border: '#303741',
    accent: '#7298BB'
  };

  let openMenu = null;
  let hoverState = null;

  function ensureCompareState() {
    const ui = state.ui;
    const all = getAllStocks();
    const fallbackA = (all[0] && all[0].ticker) || 'HDFCBANK';
    const fallbackB = (all[3] && all[3].ticker) || (all[1] && all[1].ticker) || 'TCS';
    if (ui.compareStockA === undefined) ui.compareStockA = fallbackA;
    if (ui.compareStockB === undefined) ui.compareStockB = fallbackB;
    if (!ui.compareTab) ui.compareTab = 'overview';
    if (!ui.compareTimeframe) ui.compareTimeframe = 'ALL';
    if (!ui.compareMetricMode) ui.compareMetricMode = 'price';
    if (!ui.comparePriceStyle) ui.comparePriceStyle = 'line';
    if (!ui.comparePriceAsset) ui.comparePriceAsset = 'both';
    if (ui.compareShowGrid === undefined) ui.compareShowGrid = true;
    if (ui.compareShowMarkers === undefined) ui.compareShowMarkers = true;
    if (ui.compareNavStart === undefined) ui.compareNavStart = 0;
    if (ui.compareNavEnd === undefined) ui.compareNavEnd = 1;
    if (!Array.isArray(ui.compareSavedPairs)) ui.compareSavedPairs = [];
    return ui;
  }

  function fmtVol(vol) {
    const v = Number(vol || 0);
    if (v >= 10000000) return `${(v / 10000000).toFixed(2)} Cr`;
    if (v >= 100000) return `${(v / 100000).toFixed(2)} L`;
    if (v >= 1000) return `${(v / 1000).toFixed(1)}K`;
    return v.toLocaleString('en-IN');
  }

  function fmtMarketCap(capCr) {
    const c = Number(capCr || 0);
    if (c >= 100000) return `₹${(c / 100000).toFixed(2)} L Cr`;
    return `₹${Math.round(c).toLocaleString('en-IN')} Cr`;
  }

  function dirColorClass(val) {
    const n = Number(val || 0);
    if (n > 0.0001) return 'text-[#72A88A]';
    if (n < -0.0001) return 'text-[#C97878]';
    return 'text-[#929BA5]';
  }

  function fmtNumCell(val, suffix = '') {
    if (val === null || val === undefined || !Number.isFinite(val)) {
      return '<span class="text-[#626B75]">Insufficient</span>';
    }
    return `<span class="font-num text-[#F1F3F5]">₹${val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${esc(suffix)}</span>`;
  }

  function getStockWindowReturn(stock, barsBack) {
    if (!stock || !Array.isArray(stock.history) || stock.history.length === 0) return null;
    if (barsBack === 'FULL') return stock.pctChange;
    const h = stock.history;
    if (h.length < 2) return stock.pctChange;
    const refIdx = Math.max(0, h.length - 1 - barsBack);
    const refClose = h[refIdx] ? h[refIdx].close : stock.openingPrice;
    if (!refClose) return null;
    return round2(((stock.currentPrice - refClose) / refClose) * 100);
  }

  function computeStockRiskStats(stock) {
    if (!stock) return null;
    const h = stock.history || [];
    const returns = [];
    for (let i = 1; i < h.length; i++) {
      const prev = h[i - 1].close || stock.openingPrice;
      const cur = h[i].close || prev;
      if (prev > 0) returns.push(((cur - prev) / prev) * 100);
    }
    let tickVolPct = null;
    if (returns.length >= 2) {
      const mean = returns.reduce((s, r) => s + r, 0) / returns.length;
      const variance = returns.reduce((s, r) => s + Math.pow(r - mean, 2), 0) / (returns.length - 1);
      tickVolPct = round2(Math.sqrt(variance));
    }

    let peak = stock.openingPrice || 1;
    let maxDrawdownPct = 0;
    h.forEach((pt) => {
      const hi = pt.high !== undefined ? pt.high : pt.close;
      const lo = pt.low !== undefined ? pt.low : pt.close;
      if (hi > peak) peak = hi;
      if (peak > 0) {
        const dd = ((lo - peak) / peak) * 100;
        if (dd < maxDrawdownPct) maxDrawdownPct = dd;
      }
    });

    const daySwingPct = stock.openingPrice > 0
      ? round2(((stock.dayHigh - stock.dayLow) / stock.openingPrice) * 100)
      : 0;
    const returnOverVol = tickVolPct && tickVolPct > 0
      ? round2(stock.pctChange / tickVolPct)
      : null;

    return {
      tickVolPct,
      returns,
      maxDrawdownPct: round2(maxDrawdownPct),
      daySwingPct,
      returnOverVol,
      sectorBeta: stock.sectorSensitivity
    };
  }

  function computePairCorrelation(stockA, stockB) {
    if (!stockA || !stockB) return null;
    const ha = stockA.history || [];
    const hb = stockB.history || [];
    const n = Math.min(ha.length, hb.length);
    if (n < 4) return null;
    const ra = [];
    const rb = [];
    for (let i = 1; i < n; i++) {
      const pa0 = ha[ha.length - n + i - 1].close;
      const pa1 = ha[ha.length - n + i].close;
      const pb0 = hb[hb.length - n + i - 1].close;
      const pb1 = hb[hb.length - n + i].close;
      if (pa0 > 0 && pb0 > 0) {
        ra.push((pa1 - pa0) / pa0);
        rb.push((pb1 - pb0) / pb0);
      }
    }
    if (ra.length < 3) return null;
    const ma = ra.reduce((s, v) => s + v, 0) / ra.length;
    const mb = rb.reduce((s, v) => s + v, 0) / rb.length;
    let num = 0;
    let da = 0;
    let db = 0;
    for (let i = 0; i < ra.length; i++) {
      const xa = ra[i] - ma;
      const xb = rb[i] - mb;
      num += xa * xb;
      da += xa * xa;
      db += xb * xb;
    }
    if (da <= 0 || db <= 0) return null;
    return round2(num / Math.sqrt(da * db));
  }

  function getAlignedSeries(stockA, stockB, ui) {
    const tfBarsMap = { '15M': 10, '30M': 20, '1H': 30, '3H': 60, '6H': 120, 'ALL': 9999 };
    const limit = tfBarsMap[ui.compareTimeframe || 'ALL'] || 9999;

    const rawA = stockA && Array.isArray(stockA.history) ? stockA.history : [];
    const rawB = stockB && Array.isArray(stockB.history) ? stockB.history : [];
    const baseLen = Math.max(rawA.length, rawB.length, 1);

    const buildSeries = (stock) => {
      if (!stock) return [];
      const h = (stock.history || []).slice(-limit);
      if (h.length === 0) {
        return [{
          time: Date.now(),
          open: stock.openingPrice,
          high: stock.currentPrice,
          low: stock.currentPrice,
          close: stock.currentPrice,
          volume: stock.volume || 0,
          retPct: stock.pctChange || 0
        }];
      }
      const basePx = h[0].close || stock.openingPrice || 1;
      return h.map((c) => ({
        ...c,
        retPct: round2(((c.close - basePx) / basePx) * 100)
      }));
    };

    let sA = buildSeries(stockA);
    let sB = buildSeries(stockB);

    const fullLen = Math.max(sA.length, sB.length, 1);
    const startRatio = Math.max(0, Math.min(0.9, Number(ui.compareNavStart || 0)));
    const endRatio = Math.max(startRatio + 0.08, Math.min(1, Number(ui.compareNavEnd !== undefined ? ui.compareNavEnd : 1)));

    const sliceSeries = (arr) => {
      if (arr.length <= 2) return arr;
      const i0 = Math.max(0, Math.floor(startRatio * (arr.length - 1)));
      const i1 = Math.min(arr.length, Math.max(i0 + 2, Math.ceil(endRatio * arr.length)));
      return arr.slice(i0, i1);
    };

    return {
      fullA: sA,
      fullB: sB,
      visA: sliceSeries(sA),
      visB: sliceSeries(sB),
      fullLen,
      baseLen
    };
  }

  function buildInsightBanner(text) {
    return `
      <div class="cmp-insight px-3.5 py-2.5 flex items-start gap-2.5 text-[12px] text-[#A1A8B0] leading-relaxed">
        <span class="material-symbols-outlined text-[16px] text-[#7298BB] shrink-0 mt-0.5">info</span>
        <span>${text}</span>
      </div>
    `;
  }

  function buildDualComparisonChart(stockA, stockB, ui) {
    const aligned = getAlignedSeries(stockA, stockB, ui);
    const isNorm = ui.compareMetricMode === 'normalized';
    const visA = aligned.visA;
    const visB = aligned.visB;
    const pointCount = Math.max(visA.length, visB.length, 1);

    const w = 920;
    const h = 300;
    const padL = 16;
    const padR = 74;
    const padT = 18;
    const padB = 28;
    const pw = w - padL - padR;
    const ph = h - padT - padB;

    const getVal = (pt) => (isNorm ? pt.retPct : pt.close);
    const allVals = [
      ...visA.map(getVal),
      ...visB.map(getVal)
    ].filter((v) => Number.isFinite(v));

    let minV = allVals.length ? Math.min(...allVals) : 0;
    let maxV = allVals.length ? Math.max(...allVals) : 100;
    if (isNorm) {
      minV = Math.min(minV, 0);
      maxV = Math.max(maxV, 0);
    }
    const span = maxV - minV || Math.max(1, Math.abs(maxV) * 0.04);
    const yMin = minV - span * 0.1;
    const yMax = maxV + span * 0.1;
    const ySpan = yMax - yMin || 1;

    const toX = (i, len) => {
      if (len <= 1) return padL + pw * 0.5;
      return padL + (i / (len - 1)) * pw;
    };
    const toY = (v) => padT + ph - ((v - yMin) / ySpan) * ph;

    // Gridlines & right Y-axis labels
    const yTicks = 5;
    let gridSvg = '';
    for (let t = 0; t <= yTicks; t++) {
      const ratio = t / yTicks;
      const val = yMax - ratio * ySpan;
      const y = (padT + ratio * ph).toFixed(1);
      if (ui.compareShowGrid) {
        gridSvg += `<line x1="${padL}" y1="${y}" x2="${padL + pw}" y2="${y}" stroke="${COLORS.grid}" stroke-width="1"/>`;
      }
      const lbl = isNorm
        ? `${val >= 0 ? '+' : ''}${val.toFixed(2)}%`
        : val >= 10000
          ? `${(val / 1000).toFixed(2)}K`
          : val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      gridSvg += `<text x="${padL + pw + 8}" y="${Number(y) + 3.5}" fill="${COLORS.muted}" font-family="'IBM Plex Mono', monospace" font-size="10">${lbl}</text>`;
    }

    const vTicks = Math.min(5, Math.max(2, pointCount));
    const refSeries = visA.length >= visB.length ? visA : visB;
    for (let k = 0; k < vTicks; k++) {
      const idx = refSeries.length <= 1 ? 0 : Math.round((k / (vTicks - 1)) * (refSeries.length - 1));
      const x = toX(idx, refSeries.length).toFixed(1);
      if (ui.compareShowGrid) {
        gridSvg += `<line x1="${x}" y1="${padT}" x2="${x}" y2="${padT + ph}" stroke="${COLORS.grid}" stroke-width="1" stroke-dasharray="2 3"/>`;
      }
      const ts = refSeries[idx] ? fmtTime(refSeries[idx].time).slice(0, 5) : '--';
      gridSvg += `<text x="${x}" y="${h - 8}" text-anchor="middle" fill="${COLORS.muted}" font-family="'IBM Plex Mono', monospace" font-size="10">${esc(ts)}</text>`;
    }

    if (isNorm) {
      const zeroY = toY(0).toFixed(1);
      gridSvg += `<line x1="${padL}" y1="${zeroY}" x2="${padL + pw}" y2="${zeroY}" stroke="#404954" stroke-width="1" stroke-dasharray="4 3"/>`;
    }

    const buildLineAndMarker = (series, stock, color, dashed) => {
      if (!stock || !series.length) return '';
      if (series.length === 1) {
        const y = toY(getVal(series[0])).toFixed(1);
        const x1 = (padL + pw * 0.2).toFixed(1);
        const x2 = (padL + pw * 0.8).toFixed(1);
        const tag = isNorm ? fmtSignedPct(getVal(series[0])) : series[0].close.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        return `
          <line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${color}" stroke-width="2" ${dashed ? 'stroke-dasharray="5 3"' : ''}/>
          <circle cx="${x2}" cy="${y}" r="3" fill="${color}"/>
          ${ui.compareShowMarkers ? `
            <rect x="${padL + pw + 4}" y="${Number(y) - 9}" width="66" height="18" rx="2" fill="${color}"/>
            <text x="${padL + pw + 37}" y="${Number(y) + 3.5}" text-anchor="middle" fill="#111418" font-family="'IBM Plex Mono', monospace" font-weight="600" font-size="9.5">${tag}</text>
          ` : ''}
        `;
      }
      const pts = series.map((pt, i) => `${toX(i, series.length).toFixed(1)},${toY(getVal(pt)).toFixed(1)}`).join(' ');
      const lastPt = series[series.length - 1];
      const lx = toX(series.length - 1, series.length).toFixed(1);
      const ly = toY(getVal(lastPt)).toFixed(1);
      const tag = isNorm
        ? fmtSignedPct(getVal(lastPt))
        : lastPt.close >= 10000
          ? `${(lastPt.close / 1000).toFixed(2)}K`
          : lastPt.close.toFixed(2);
      return `
        <polyline fill="none" stroke="${color}" stroke-width="2" ${dashed ? 'stroke-dasharray="5 3"' : ''} stroke-linecap="round" stroke-linejoin="round" points="${pts}"/>
        <circle cx="${lx}" cy="${ly}" r="3" fill="${color}"/>
        ${ui.compareShowMarkers ? `
          <rect x="${padL + pw + 4}" y="${Number(ly) - 9}" width="66" height="18" rx="2" fill="${color}"/>
          <text x="${padL + pw + 37}" y="${Number(ly) + 3.5}" text-anchor="middle" fill="#111418" font-family="'IBM Plex Mono', monospace" font-weight="600" font-size="9.5">${tag}</text>
        ` : ''}
      `;
    };

    const startTs = refSeries[0] ? fmtTime(refSeries[0].time) : '--';
    const endTs = refSeries[refSeries.length - 1] ? fmtTime(refSeries[refSeries.length - 1].time) : '--';

    // Range navigator spark SVG
    const navW = 920;
    const navH = 42;
    const buildNavPath = (fullArr) => {
      if (!fullArr || fullArr.length < 2) return '';
      const vals = fullArr.map((p) => p.close);
      const mn = Math.min(...vals);
      const mx = Math.max(...vals);
      const sp = mx - mn || 1;
      const line = vals.map((v, i) => `${i === 0 ? 'M' : 'L'}${((i / (vals.length - 1)) * navW).toFixed(1)},${(navH - 5 - ((v - mn) / sp) * (navH - 10)).toFixed(1)}`).join(' ');
      return `<path d="${line} L${navW},${navH} L0,${navH} Z" fill="rgba(114, 152, 187, 0.10)"/><path d="${line}" fill="none" stroke="#4F667C" stroke-width="1.2"/>`;
    };

    const selX1 = (Math.max(0, ui.compareNavStart || 0) * navW).toFixed(1);
    const selX2 = (Math.min(1, ui.compareNavEnd !== undefined ? ui.compareNavEnd : 1) * navW).toFixed(1);

    return {
      aligned,
      startTs,
      endTs,
      chartSvg: `
        <div class="relative select-none">
          <svg id="compare-main-svg" viewBox="0 0 ${w} ${h}" class="w-full h-[270px] sm:h-[300px] block" onmousemove="hoverCompareMainChart(event)" onmouseleave="leaveCompareMainChart()">
            ${gridSvg}
            ${buildLineAndMarker(visA, stockA, COLORS.stockA, false)}
            ${buildLineAndMarker(visB, stockB, COLORS.stockB, false)}
            <line id="cmp-crosshair-x" x1="0" y1="${padT}" x2="0" y2="${padT + ph}" stroke="#485360" stroke-width="1" stroke-dasharray="3 3" opacity="0"/>
          </svg>
          <div id="cmp-main-tooltip" class="hidden pointer-events-none absolute top-2 left-3 z-20 cmp-menu px-3 py-2 text-[11px] min-w-[215px]"></div>
        </div>
      `,
      navigatorHtml: `
        <div class="mt-2 pt-2 border-t border-[#252C34]">
          <div class="relative h-[42px] bg-[#13171D] border border-[#282F37] rounded overflow-hidden">
            <svg viewBox="0 0 ${navW} ${navH}" preserveAspectRatio="none" class="w-full h-full block">
              ${buildNavPath(aligned.fullA.length >= aligned.fullB.length ? aligned.fullA : aligned.fullB)}
              <rect x="${selX1}" y="0" width="${Math.max(8, Number(selX2) - Number(selX1)).toFixed(1)}" height="${navH}" fill="rgba(114, 152, 187, 0.14)" stroke="#587B9D" stroke-width="1"/>
            </svg>
            <div class="absolute bottom-1 right-2 flex items-center gap-1 text-[10px]">
              <button type="button" onclick="setCompareNavPreset(0, 1)" class="px-1.5 py-0.2 rounded bg-[#191F26]/90 border border-[#303741] text-[#A1A8B0] hover:text-[#E5E7EB] cursor-pointer">Full</button>
              <button type="button" onclick="setCompareNavPreset(0.5, 1)" class="px-1.5 py-0.2 rounded bg-[#191F26]/90 border border-[#303741] text-[#A1A8B0] hover:text-[#E5E7EB] cursor-pointer">Recent 50%</button>
              <button type="button" onclick="setCompareNavPreset(0.75, 1)" class="px-1.5 py-0.2 rounded bg-[#191F26]/90 border border-[#303741] text-[#A1A8B0] hover:text-[#E5E7EB] cursor-pointer">Last 25%</button>
            </div>
          </div>
        </div>
      `
    };
  }

  // =========================================================================
  // 9 WORKSPACE TABS
  // =========================================================================
  function renderOverviewTab(stockA, stockB) {
    const rows = [
      { label: 'Stock A', stock: stockA, color: COLORS.stockA },
      { label: 'Stock B', stock: stockB, color: COLORS.stockB }
    ];

    const summarySentence = stockA && stockB
      ? `${esc(stockA.ticker)} (${fmtINR(stockA.currentPrice)}, ${fmtSignedPct(stockA.pctChange)}) vs. ${esc(stockB.ticker)} (${fmtINR(stockB.currentPrice)}, ${fmtSignedPct(stockB.pctChange)}): spread stands at <span class="font-num text-[#F1F3F5]">${(stockA.pctChange - stockB.pctChange >= 0 ? '+' : '')}${(stockA.pctChange - stockB.pctChange).toFixed(2)} pp</span> over the simulation session.`
      : 'Select two simulation equities above to view side-by-side fundamental, price, and risk comparisons.';

    const metrics = [
      {
        label: 'Current Price',
        valA: stockA ? fmtINR(stockA.currentPrice) : '--',
        valB: stockB ? fmtINR(stockB.currentPrice) : '--'
      },
      {
        label: 'Opening Price',
        valA: stockA ? fmtINR(stockA.openingPrice) : '--',
        valB: stockB ? fmtINR(stockB.openingPrice) : '--'
      },
      {
        label: 'Event Return (%)',
        valA: stockA ? `<span class="${dirColorClass(stockA.pctChange)}">${fmtSignedPct(stockA.pctChange)}</span>` : '--',
        valB: stockB ? `<span class="${dirColorClass(stockB.pctChange)}">${fmtSignedPct(stockB.pctChange)}</span>` : '--'
      },
      {
        label: 'Session Range (Low – High)',
        valA: stockA ? `${fmtINR(stockA.dayLow)} – ${fmtINR(stockA.dayHigh)}` : '--',
        valB: stockB ? `${fmtINR(stockB.dayLow)} – ${fmtINR(stockB.dayHigh)}` : '--'
      },
      {
        label: 'Simulation Market Cap',
        valA: stockA ? fmtMarketCap(stockA.marketCap) : '--',
        valB: stockB ? fmtMarketCap(stockB.marketCap) : '--'
      },
      {
        label: 'Sector Beta Sensitivity',
        valA: stockA ? `${stockA.sectorSensitivity.toFixed(2)}x` : '--',
        valB: stockB ? `${stockB.sectorSensitivity.toFixed(2)}x` : '--'
      },
      {
        label: 'NIFTY / SENSEX Weight',
        valA: stockA ? `${(stockA.niftyWeight * 100).toFixed(1)}% / ${(stockA.sensexWeight * 100).toFixed(1)}%` : '--',
        valB: stockB ? `${(stockB.niftyWeight * 100).toFixed(1)}% / ${(stockB.sensexWeight * 100).toFixed(1)}%` : '--'
      }
    ];

    return `
      <div class="space-y-4">
        <div class="overflow-x-auto">
          <table class="cmp-table w-full text-left text-[12px] whitespace-nowrap">
            <thead>
              <tr class="text-[11px] font-medium text-[#858E98]">
                <th class="py-2.5 px-3">Symbol</th>
                <th class="py-2.5 px-3">Company Name</th>
                <th class="py-2.5 px-3">Sector</th>
                <th class="py-2.5 px-3 text-right">Market Cap</th>
                <th class="py-2.5 px-3 text-right">Stock Price</th>
                <th class="py-2.5 px-3 text-right">% Change</th>
                <th class="py-2.5 px-3 text-right">Volume</th>
                <th class="py-2.5 px-3 text-right">Sector Beta</th>
                <th class="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map((r) => {
                if (!r.stock) {
                  return `<tr><td colspan="9" class="py-3 px-3 text-[#626B75]">No ${r.label} selected</td></tr>`;
                }
                const s = r.stock;
                return `
                  <tr>
                    <td class="py-3 px-3">
                      <button type="button" onclick="openStockDetail('${esc(s.ticker)}')" class="inline-flex items-center gap-2 font-medium hover:underline cursor-pointer" style="color:${r.color};">
                        <span class="w-2 h-2 rounded-[2px] shrink-0" style="background:${r.color};"></span>
                        ${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: s.ticker, name: s.name, assetType: 'STOCK', size: 20 }) : ''}
                        <span>${esc(s.ticker)}</span>
                      </button>
                    </td>
                    <td class="py-3 px-3 text-[#E5E7EB]">${esc(s.name)}</td>
                    <td class="py-3 px-3 text-[#A1A8B0]">${esc(s.sector)}</td>
                    <td class="py-3 px-3 text-right font-num text-[#F1F3F5]">${fmtMarketCap(s.marketCap)}</td>
                    <td class="py-3 px-3 text-right font-num text-[#F1F3F5]">${fmtINR(s.currentPrice)}</td>
                    <td class="py-3 px-3 text-right font-num font-medium ${dirColorClass(s.pctChange)}">${fmtSignedPct(s.pctChange)}</td>
                    <td class="py-3 px-3 text-right font-num text-[#F1F3F5]">${fmtVol(s.volume)}</td>
                    <td class="py-3 px-3 text-right font-num text-[#F1F3F5]">${s.sectorSensitivity.toFixed(2)}x</td>
                    <td class="py-3 px-3 text-right">
                      <button type="button" onclick="openStockDetail('${esc(s.ticker)}')" class="cmp-btn px-2.5 py-1 text-[11px] cursor-pointer">Trade</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        ${buildInsightBanner(summarySentence)}

        <div class="overflow-x-auto">
          <table class="cmp-table w-full text-left text-[12px] whitespace-nowrap">
            <thead>
              <tr class="text-[11px] font-medium text-[#858E98]">
                <th class="py-2.5 px-3">Side-by-Side Key Metrics</th>
                <th class="py-2.5 px-3 text-right" style="color:${COLORS.stockA};">${stockA ? esc(stockA.ticker) : 'Stock A'}</th>
                <th class="py-2.5 px-3 text-right" style="color:${COLORS.stockB};">${stockB ? esc(stockB.ticker) : 'Stock B'}</th>
              </tr>
            </thead>
            <tbody>
              ${metrics.map((m) => `
                <tr>
                  <td class="py-2.5 px-3 text-[#A1A8B0]">${esc(m.label)}</td>
                  <td class="py-2.5 px-3 text-right font-num text-[#F1F3F5]">${m.valA}</td>
                  <td class="py-2.5 px-3 text-right font-num text-[#F1F3F5]">${m.valB}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderPerformanceTab(stockA, stockB) {
    const periods = [
      { id: 'w5', label: 'Last 5 Ticks', bars: 5 },
      { id: 'w15', label: 'Last 15 Ticks', bars: 15 },
      { id: 'w30', label: 'Last 30 Ticks', bars: 30 },
      { id: 'full', label: 'Full Event', bars: 'FULL' }
    ];

    const data = periods.map((p) => ({
      ...p,
      a: stockA ? getStockWindowReturn(stockA, p.bars) : null,
      b: stockB ? getStockWindowReturn(stockB, p.bars) : null
    }));

    const fullA = stockA ? stockA.pctChange : 0;
    const fullB = stockB ? stockB.pctChange : 0;
    const leadWord = fullA >= fullB ? 'higher than' : 'lower than';
    const insightText = stockA && stockB
      ? `Over the full simulation event, <span style="color:${COLORS.stockA};">${esc(stockA.ticker)}</span> returned <span class="font-num text-[#F1F3F5]">${fmtSignedPct(fullA)}</span>, which is ${leadWord} <span style="color:${COLORS.stockB};">${esc(stockB.ticker)}</span> at <span class="font-num text-[#F1F3F5]">${fmtSignedPct(fullB)}</span>. Returns are measured directly from simulation opening prices.`
      : 'Select two equities to compare event return windows.';

    // Grouped vertical bar SVG
    const w = 880;
    const h = 235;
    const padL = 24;
    const padR = 54;
    const padT = 26;
    const padB = 34;
    const pw = w - padL - padR;
    const ph = h - padT - padB;

    const allNums = data.flatMap((d) => [d.a, d.b]).filter((v) => v !== null && Number.isFinite(v));
    const rawMin = allNums.length ? Math.min(...allNums, 0) : -2;
    const rawMax = allNums.length ? Math.max(...allNums, 0) : 2;
    const span = Math.max(2, rawMax - rawMin);
    const yMin = Math.min(0, rawMin - span * 0.22);
    const yMax = Math.max(0.5, rawMax + span * 0.24);
    const ySpan = yMax - yMin || 1;
    const zeroY = padT + ((yMax - 0) / ySpan) * ph;

    let barsSvg = '';
    for (let i = 0; i <= 4; i++) {
      const ratio = i / 4;
      const y = (padT + ratio * ph).toFixed(1);
      const val = yMax - ratio * ySpan;
      barsSvg += `<line x1="${padL}" y1="${y}" x2="${padL + pw}" y2="${y}" stroke="${COLORS.grid}" stroke-width="1"/>`;
      barsSvg += `<text x="${padL + pw + 8}" y="${Number(y) + 3.5}" fill="${COLORS.muted}" font-family="'IBM Plex Mono', monospace" font-size="10">${val >= 0 ? '+' : ''}${val.toFixed(1)}%</text>`;
    }
    barsSvg += `<line x1="${padL}" y1="${zeroY.toFixed(1)}" x2="${padL + pw}" y2="${zeroY.toFixed(1)}" stroke="#424C57" stroke-width="1"/>`;

    const groupW = pw / data.length;
    const barW = Math.min(44, Math.max(20, groupW * 0.22));
    const gap = 8;

    data.forEach((d, idx) => {
      const cx = padL + groupW * idx + groupW / 2;
      barsSvg += `<text x="${cx.toFixed(1)}" y="${h - 10}" text-anchor="middle" fill="#A1A8B0" font-family="'Inter', sans-serif" font-size="11">${esc(d.label)}</text>`;

      const drawBar = (val, xPos, color) => {
        if (val === null || !Number.isFinite(val)) return;
        const barY = padT + ((yMax - Math.max(val, 0)) / ySpan) * ph;
        const bottomY = padT + ((yMax - Math.min(val, 0)) / ySpan) * ph;
        const barH = Math.max(2, bottomY - barY);
        const lblY = val >= 0 ? barY - 6 : bottomY + 12;
        barsSvg += `
          <rect x="${xPos.toFixed(1)}" y="${barY.toFixed(1)}" width="${barW}" height="${barH.toFixed(1)}" rx="2" fill="${color}"/>
          <text x="${(xPos + barW / 2).toFixed(1)}" y="${lblY.toFixed(1)}" text-anchor="middle" fill="${COLORS.num}" font-family="'IBM Plex Mono', monospace" font-size="10">${val >= 0 ? '+' : ''}${val.toFixed(2)}%</text>
        `;
      };

      drawBar(d.a, cx - barW - gap / 2, COLORS.stockA);
      drawBar(d.b, cx + gap / 2, COLORS.stockB);
    });

    return `
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <h3 class="text-[15px] font-semibold text-[#E5E7EB]">Event Return Comparison</h3>
            <span class="text-[11px] text-[#858E98]">Rolling Tick Windows &amp; Full Session</span>
          </div>
          <button type="button" onclick="downloadCompareCsv()" class="cmp-btn px-3 py-1 text-[11px] inline-flex items-center gap-1.5 cursor-pointer">
            <span class="material-symbols-outlined text-[14px]">download</span> Download CSV
          </button>
        </div>

        ${buildInsightBanner(insightText)}

        <div class="cmp-panel p-4 space-y-4">
          <div class="overflow-x-auto">
            <svg viewBox="0 0 ${w} ${h}" class="w-full min-w-[540px] h-[230px] block">${barsSvg}</svg>
          </div>

          <div class="overflow-x-auto border-t border-[#252C34] pt-2">
            <table class="cmp-table w-full text-left text-[12px] whitespace-nowrap">
              <thead>
                <tr class="text-[11px] font-medium text-[#858E98]">
                  <th class="py-2 px-3">Symbol</th>
                  ${data.map((d) => `<th class="py-2 px-3 text-right">${esc(d.label)}</th>`).join('')}
                  <th class="py-2 px-3 text-right">Abs Gain</th>
                </tr>
              </thead>
              <tbody>
                ${[
                  { stock: stockA, color: COLORS.stockA, key: 'a' },
                  { stock: stockB, color: COLORS.stockB, key: 'b' }
                ].map((row) => {
                  if (!row.stock) return '';
                  return `
                    <tr>
                      <td class="py-2.5 px-3 font-medium">
                        <span class="inline-flex items-center gap-2" style="color:${row.color};">
                          <span class="w-2.5 h-2.5 rounded-[2px]" style="background:${row.color};"></span>
                          ${esc(row.stock.ticker)}
                        </span>
                      </td>
                      ${data.map((d) => {
                        const v = d[row.key];
                        return `<td class="py-2.5 px-3 text-right font-num ${v !== null ? dirColorClass(v) : 'text-[#626B75]'}">${v === null ? '--' : fmtSignedPct(v)}</td>`;
                      }).join('')}
                      <td class="py-2.5 px-3 text-right font-num ${dirColorClass(row.stock.absChange)}">${fmtSignedINR(row.stock.absChange)}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  function renderPriceTab(stockA, stockB, ui) {
    const style = ui.comparePriceStyle || 'line';
    const assetSel = ui.comparePriceAsset || 'both';
    const targetStock = assetSel === 'B' ? (stockB || stockA) : (stockA || stockB);
    const candles = targetStock && Array.isArray(targetStock.history) && targetStock.history.length
      ? targetStock.history.slice(-45)
      : targetStock ? [{ open: targetStock.openingPrice, high: targetStock.currentPrice, low: targetStock.currentPrice, close: targetStock.currentPrice, volume: targetStock.volume || 0, time: Date.now() }] : [];

    let chartMarkup = '';
    if (style === 'candlestick' && targetStock) {
      const w = 880;
      const h = 250;
      const padL = 16;
      const padR = 72;
      const padT = 16;
      const padB = 56;
      const pw = w - padL - padR;
      const ph = h - padT - padB;
      const hi = Math.max(...candles.map((c) => c.high || c.close), 1);
      const lo = Math.min(...candles.map((c) => c.low || c.close), 0.01);
      const sp = hi - lo || hi * 0.02 || 1;
      const yMin = lo - sp * 0.1;
      const yMax = hi + sp * 0.1;
      const ySpan = yMax - yMin || 1;
      const toY = (v) => padT + ph - ((v - yMin) / ySpan) * ph;
      const maxVol = Math.max(...candles.map((c) => c.volume || 0), 1);

      let svg = '';
      for (let t = 0; t <= 4; t++) {
        const y = (padT + (t / 4) * ph).toFixed(1);
        const val = yMax - (t / 4) * ySpan;
        svg += `<line x1="${padL}" y1="${y}" x2="${padL + pw}" y2="${y}" stroke="${COLORS.grid}" stroke-width="1"/>`;
        svg += `<text x="${padL + pw + 8}" y="${Number(y) + 3.5}" fill="${COLORS.muted}" font-family="'IBM Plex Mono', monospace" font-size="10">${val.toFixed(2)}</text>`;
      }

      const stepW = pw / Math.max(1, candles.length);
      const bodyW = candles.length === 1 ? 14 : Math.max(4, Math.min(14, stepW * 0.56));
      candles.forEach((c, idx) => {
        const cx = candles.length === 1 ? padL + pw * 0.5 : padL + idx * stepW + stepW / 2;
        const bull = (c.close || 0) >= (c.open || 0);
        const col = bull ? COLORS.pos : COLORS.neg;
        const yo = toY(c.open || c.close);
        const yc = toY(c.close);
        const yh = toY(c.high || c.close);
        const yl = toY(c.low || c.close);
        const rectY = Math.min(yo, yc);
        const rectH = Math.max(1.5, Math.abs(yc - yo));
        const volH = Math.max(1, ((c.volume || 0) / maxVol) * 28);
        svg += `
          <line x1="${cx.toFixed(1)}" y1="${yh.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${yl.toFixed(1)}" stroke="${COLORS.neutral}" stroke-width="1"/>
          <rect x="${(cx - bodyW / 2).toFixed(1)}" y="${rectY.toFixed(1)}" width="${bodyW.toFixed(1)}" height="${rectH.toFixed(1)}" fill="${col}"/>
          <rect x="${(cx - bodyW / 2).toFixed(1)}" y="${(h - 20 - volH).toFixed(1)}" width="${bodyW.toFixed(1)}" height="${volH.toFixed(1)}" fill="${col}" opacity="0.45"/>
        `;
      });
      chartMarkup = `<svg viewBox="0 0 ${w} ${h}" class="w-full h-[250px] block">${svg}</svg>`;
    } else {
      const normalizedUi = { ...ui, compareMetricMode: 'normalized' };
      chartMarkup = buildDualComparisonChart(
        assetSel === 'B' ? null : stockA,
        assetSel === 'A' ? null : stockB,
        normalizedUi
      ).chartSvg;
    }

    return `
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 text-[11px]">
            ${[
              { id: 'both', lbl: 'Compare Both' },
              { id: 'A', lbl: stockA ? stockA.ticker : 'Stock A' },
              { id: 'B', lbl: stockB ? stockB.ticker : 'Stock B' }
            ].map((it) => `
              <button type="button" onclick="setComparePriceAsset('${it.id}')" class="px-2.5 py-1 rounded text-[11px] cursor-pointer ${assetSel === it.id ? 'bg-[#202A34] text-[#E5E7EB] border border-[#587B9D]' : 'cmp-btn'}">${esc(it.lbl)}</button>
            `).join('')}
          </div>
          <div class="flex items-center gap-1.5 text-[11px]">
            <button type="button" onclick="setComparePriceStyle('line')" class="px-2.5 py-1 rounded cursor-pointer ${style === 'line' ? 'bg-[#202A34] text-[#E5E7EB] border border-[#587B9D]' : 'cmp-btn'}">Relative Line (%)</button>
            <button type="button" onclick="setComparePriceStyle('candlestick')" class="px-2.5 py-1 rounded cursor-pointer ${style === 'candlestick' ? 'bg-[#202A34] text-[#E5E7EB] border border-[#587B9D]' : 'cmp-btn'}">Candlestick &amp; Vol</button>
          </div>
        </div>

        <div class="cmp-panel p-3">${chartMarkup}</div>

        <div class="overflow-x-auto">
          <table class="cmp-table w-full text-left text-[12px] whitespace-nowrap">
            <thead>
              <tr class="text-[11px] font-medium text-[#858E98]">
                <th class="py-2 px-3">Price &amp; Session OHLC</th>
                <th class="py-2 px-3 text-right">Open</th>
                <th class="py-2 px-3 text-right">Session High</th>
                <th class="py-2 px-3 text-right">Session Low</th>
                <th class="py-2 px-3 text-right">Last Price</th>
                <th class="py-2 px-3 text-right">Spread vs Open</th>
              </tr>
            </thead>
            <tbody>
              ${[
                { s: stockA, c: COLORS.stockA },
                { s: stockB, c: COLORS.stockB }
              ].filter((x) => x.s).map((x) => `
                <tr>
                  <td class="py-2.5 px-3 font-medium" style="color:${x.c};">${esc(x.s.ticker)} — ${esc(x.s.name)}</td>
                  <td class="py-2.5 px-3 text-right font-num text-[#F1F3F5]">${fmtINR(x.s.openingPrice)}</td>
                  <td class="py-2.5 px-3 text-right font-num text-[#F1F3F5]">${fmtINR(x.s.dayHigh)}</td>
                  <td class="py-2.5 px-3 text-right font-num text-[#F1F3F5]">${fmtINR(x.s.dayLow)}</td>
                  <td class="py-2.5 px-3 text-right font-num text-[#F1F3F5]">${fmtINR(x.s.currentPrice)}</td>
                  <td class="py-2.5 px-3 text-right font-num ${dirColorClass(x.s.absChange)}">${fmtSignedINR(x.s.absChange)} (${fmtSignedPct(x.s.pctChange)})</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderProfileTab(stockA, stockB) {
    const cardHtml = (stock, slotColor, slotLabel) => {
      if (!stock) {
        return `<div class="cmp-panel p-4 text-[12px] text-[#626B75]">No ${slotLabel} selected.</div>`;
      }
      const prof = global.StockResearchData ? global.StockResearchData.getStockResearch(stock.ticker) : null;
      return `
        <div class="cmp-panel p-4 space-y-3" style="border-top: 2px solid ${slotColor};">
          <div class="flex items-start justify-between gap-2 border-b border-[#252C34] pb-2.5">
            <div>
              <div class="text-[10px] uppercase tracking-wider text-[#858E98]">${slotLabel}</div>
              <h4 class="text-[15px] font-semibold text-[#E5E7EB] mt-0.5">${esc(stock.name)} <span class="font-normal" style="color:${slotColor};">(${esc(stock.ticker)})</span></h4>
              <div class="text-[11px] text-[#9199A3] mt-0.5">${esc(prof ? prof.industry : stock.sector)} · ${esc(stock.sector)}</div>
            </div>
            <span class="text-[11px] font-num text-[#F1F3F5]">${fmtMarketCap(stock.marketCap)}</span>
          </div>

          <p class="text-[12px] text-[#9199A3] leading-relaxed">${esc(prof ? prof.description : stock.name)}</p>

          <div class="grid grid-cols-2 gap-2 text-[11px] border-t border-[#252C34] pt-2.5">
            <div><span class="text-[#858E98] block">Risk Classification</span><span class="text-[#E5E7EB]">${esc(prof ? prof.riskClass : 'Standard')}</span></div>
            <div><span class="text-[#858E98] block">Shares Outstanding</span><span class="font-num text-[#F1F3F5]">${stock.sharesCr} Cr</span></div>
          </div>

          ${prof ? `
            <div class="space-y-2 border-t border-[#252C34] pt-2.5 text-[11px]">
              <div>
                <div class="text-[#858E98] font-medium mb-1">Core Operations</div>
                <ul class="space-y-0.5 text-[#A1A8B0]">${(prof.activities || []).map((x) => `<li>· ${esc(x)}</li>`).join('')}</ul>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <div class="text-[#72A88A] font-medium mb-1">Constructive Drivers</div>
                  <ul class="space-y-0.5 text-[#9199A3]">${(prof.bullishFactors || []).map((x) => `<li>+ ${esc(x)}</li>`).join('')}</ul>
                </div>
                <div>
                  <div class="text-[#C97878] font-medium mb-1">Structural Risks</div>
                  <ul class="space-y-0.5 text-[#9199A3]">${(prof.bearishFactors || []).map((x) => `<li>- ${esc(x)}</li>`).join('')}</ul>
                </div>
              </div>
            </div>
          ` : ''}
        </div>
      `;
    };

    return `
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        ${cardHtml(stockA, COLORS.stockA, 'Stock A')}
        ${cardHtml(stockB, COLORS.stockB, 'Stock B')}
      </div>
    `;
  }

  function renderDividendsTab(stockA, stockB) {
    const rows = [
      { metric: 'Dividend Yield (Annualized)', a: 'N/A (Sim)', b: 'N/A (Sim)' },
      { metric: 'Annual Dividend Per Share', a: 'N/A (Sim)', b: 'N/A (Sim)' },
      { metric: 'Dividend Payout Ratio', a: 'N/A (Sim)', b: 'N/A (Sim)' },
      { metric: 'Ex-Dividend Schedule', a: 'Not Applicable in Intraday Sim', b: 'Not Applicable in Intraday Sim' },
      { metric: 'Event Total Return Attribution', a: stockA ? fmtSignedPct(stockA.pctChange) : '--', b: stockB ? fmtSignedPct(stockB.pctChange) : '--', isDir: true, rawA: stockA ? stockA.pctChange : 0, rawB: stockB ? stockB.pctChange : 0 }
    ];

    return `
      <div class="space-y-4">
        ${buildInsightBanner('Corporate cash dividends are not distributed during this simulation competition and are marked transparently as <span class="text-[#E5E7EB]">N/A (Sim)</span> rather than fabricated. Participants seeking periodic income instruments can compare Bonds, Fixed Deposits, and REITs in their respective market desks.')}

        <div class="overflow-x-auto">
          <table class="cmp-table w-full text-left text-[12px] whitespace-nowrap">
            <thead>
              <tr class="text-[11px] font-medium text-[#858E98]">
                <th class="py-2.5 px-3">Distribution &amp; Yield Metric</th>
                <th class="py-2.5 px-3 text-right" style="color:${COLORS.stockA};">${stockA ? esc(stockA.ticker) : 'Stock A'}</th>
                <th class="py-2.5 px-3 text-right" style="color:${COLORS.stockB};">${stockB ? esc(stockB.ticker) : 'Stock B'}</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map((r) => `
                <tr>
                  <td class="py-2.5 px-3 text-[#A1A8B0]">${esc(r.metric)}</td>
                  <td class="py-2.5 px-3 text-right font-num ${r.isDir ? dirColorClass(r.rawA) : 'text-[#858E98]'}">${esc(r.a)}</td>
                  <td class="py-2.5 px-3 text-right font-num ${r.isDir ? dirColorClass(r.rawB) : 'text-[#858E98]'}">${esc(r.b)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderFinancialsTab(stockA, stockB) {
    const sections = [
      {
        title: 'Valuation',
        rows: [
          { label: 'Simulation Market Cap', valA: stockA ? fmtMarketCap(stockA.marketCap) : '--', valB: stockB ? fmtMarketCap(stockB.marketCap) : '--', live: true },
          { label: 'Shares Outstanding', valA: stockA ? `${stockA.sharesCr} Cr` : '--', valB: stockB ? `${stockB.sharesCr} Cr` : '--', live: true },
          { label: 'Price-to-Open Multiple', valA: stockA ? `${(stockA.currentPrice / stockA.openingPrice).toFixed(3)}x` : '--', valB: stockB ? `${(stockB.currentPrice / stockB.openingPrice).toFixed(3)}x` : '--', live: true },
          { label: 'NIFTY / SENSEX Weight', valA: stockA ? `${(stockA.niftyWeight * 100).toFixed(1)}% / ${(stockA.sensexWeight * 100).toFixed(1)}%` : '--', valB: stockB ? `${(stockB.niftyWeight * 100).toFixed(1)}% / ${(stockB.sensexWeight * 100).toFixed(1)}%` : '--', live: true },
          { label: 'P/E Ratio (TTM)', valA: 'N/A (Sim)', valB: 'N/A (Sim)' },
          { label: 'P/B Ratio', valA: 'N/A (Sim)', valB: 'N/A (Sim)' }
        ]
      },
      {
        title: 'Profitability',
        rows: [
          { label: 'Revenue (TTM)', valA: 'N/A (Sim)', valB: 'N/A (Sim)' },
          { label: 'Net Profit (TTM)', valA: 'N/A (Sim)', valB: 'N/A (Sim)' },
          { label: 'EPS (Earnings Per Share)', valA: 'N/A (Sim)', valB: 'N/A (Sim)' },
          { label: 'Return on Equity (ROE %)', valA: 'N/A (Sim)', valB: 'N/A (Sim)' }
        ]
      },
      {
        title: 'Financial Health',
        rows: [
          { label: 'Debt-to-Equity Ratio', valA: 'N/A (Sim)', valB: 'N/A (Sim)' },
          { label: 'Current Liquidity Ratio', valA: 'N/A (Sim)', valB: 'N/A (Sim)' },
          { label: 'Sector Risk Classification', valA: stockA ? stockA.sector : '--', valB: stockB ? stockB.sector : '--', live: true },
          { label: 'Sector Beta Multiplier', valA: stockA ? `${stockA.sectorSensitivity.toFixed(2)}x` : '--', valB: stockB ? `${stockB.sectorSensitivity.toFixed(2)}x` : '--', live: true }
        ]
      },
      {
        title: 'Growth',
        rows: [
          { label: 'Event Price Appreciation', valA: stockA ? fmtSignedPct(stockA.pctChange) : '--', valB: stockB ? fmtSignedPct(stockB.pctChange) : '--', dirA: stockA ? stockA.pctChange : 0, dirB: stockB ? stockB.pctChange : 0, isDir: true },
          { label: 'Revenue Growth (YoY)', valA: 'N/A (Sim)', valB: 'N/A (Sim)' },
          { label: 'EPS Growth (YoY)', valA: 'N/A (Sim)', valB: 'N/A (Sim)' }
        ]
      }
    ];

    return `
      <div class="space-y-4">
        ${buildInsightBanner('Verified simulation valuation & index weights come directly from live market state. Historical corporate accounting statements are excluded in frontend-only mode and displayed as N/A (Sim).')}

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          ${sections.map((sec) => `
            <div class="cmp-panel overflow-hidden">
              <div class="px-3.5 py-2.5 bg-[#191F26] border-b border-[#282F37] text-[12px] font-semibold text-[#E5E7EB]">${esc(sec.title)}</div>
              <table class="cmp-table w-full text-left text-[12px]">
                <thead>
                  <tr class="text-[11px] font-medium text-[#858E98]">
                    <th class="py-2 px-3">Line Item</th>
                    <th class="py-2 px-3 text-right" style="color:${COLORS.stockA};">${stockA ? esc(stockA.ticker) : 'A'}</th>
                    <th class="py-2 px-3 text-right" style="color:${COLORS.stockB};">${stockB ? esc(stockB.ticker) : 'B'}</th>
                  </tr>
                </thead>
                <tbody>
                  ${sec.rows.map((r) => `
                    <tr>
                      <td class="py-2 px-3 text-[#A1A8B0]">${esc(r.label)}</td>
                      <td class="py-2 px-3 text-right ${r.isDir ? `font-num ${dirColorClass(r.dirA)}` : r.live ? 'font-num text-[#F1F3F5]' : 'text-[#626B75]'}">${esc(r.valA)}</td>
                      <td class="py-2 px-3 text-right ${r.isDir ? `font-num ${dirColorClass(r.dirB)}` : r.live ? 'font-num text-[#F1F3F5]' : 'text-[#626B75]'}">${esc(r.valB)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function renderTechnicalsTab(stockA, stockB) {
    const te = global.TechnicalsEngine;
    const tA = te && stockA ? te.analyzeTechnicalSummary(stockA) : null;
    const tB = te && stockB ? te.analyzeTechnicalSummary(stockB) : null;

    const getSma = (tech, period) => {
      const m = tech && (tech.sma || []).find((x) => x.period === period);
      return m ? m.value : null;
    };

    const mA = tA && tA.momentum ? tA.momentum : {};
    const mB = tB && tB.momentum ? tB.momentum : {};
    const pA = tA && tA.pivots ? tA.pivots : null;
    const pB = tB && tB.pivots ? tB.pivots : null;
    const bA = tA && tA.bollinger ? tA.bollinger : {};
    const bB = tB && tB.bollinger ? tB.bollinger : {};

    const rows = [
      { label: 'Overall Consensus', valA: tA ? tA.overallReading : '--', valB: tB ? tB.overallReading : '--' },
      { label: 'SMA (5)', valA: fmtNumCell(getSma(tA, 5)), valB: fmtNumCell(getSma(tB, 5)), html: true },
      { label: 'SMA (20)', valA: fmtNumCell(getSma(tA, 20)), valB: fmtNumCell(getSma(tB, 20)), html: true },
      { label: 'SMA (50)', valA: fmtNumCell(getSma(tA, 50)), valB: fmtNumCell(getSma(tB, 50)), html: true },
      { label: 'RSI (14)', valA: mA.rsi !== null && mA.rsi !== undefined ? `${mA.rsi.toFixed(2)} (${mA.rsiSignal})` : 'Insufficient', valB: mB.rsi !== null && mB.rsi !== undefined ? `${mB.rsi.toFixed(2)} (${mB.rsiSignal})` : 'Insufficient' },
      { label: 'MACD (12,26,9)', valA: mA.macd !== null && mA.macd !== undefined ? `${mA.macd.toFixed(2)} (${mA.macdTrend})` : 'Insufficient', valB: mB.macd !== null && mB.macd !== undefined ? `${mB.macd.toFixed(2)} (${mB.macdTrend})` : 'Insufficient' },
      { label: 'ROC (12)', valA: mA.roc !== null && mA.roc !== undefined ? fmtSignedPct(mA.roc) : 'Insufficient', valB: mB.roc !== null && mB.roc !== undefined ? fmtSignedPct(mB.roc) : 'Insufficient' },
      { label: 'Bollinger (20,2) Upper / Lower', valA: bA.upper !== null && bA.upper !== undefined ? `₹${bA.upper.toFixed(2)} / ₹${bA.lower.toFixed(2)}` : 'Insufficient', valB: bB.upper !== null && bB.upper !== undefined ? `₹${bB.upper.toFixed(2)} / ₹${bB.lower.toFixed(2)}` : 'Insufficient' },
      { label: 'Pivot Resistance (R1) / Support (S1)', valA: pA ? `₹${pA.r1.toFixed(2)} / ₹${pA.s1.toFixed(2)}` : '--', valB: pB ? `₹${pB.r1.toFixed(2)} / ₹${pB.s1.toFixed(2)}` : '--' }
    ];

    // Normalized dual RSI (14) comparison chart when available
    let oscHtml = '<div class="py-8 text-center text-[11px] text-[#858E98]">RSI (14) oscillator curve populates automatically once 15+ session candles accumulate.</div>';
    if (te && stockA && stockB) {
      const ca = (stockA.history || []).map((x) => x.close);
      const cb = (stockB.history || []).map((x) => x.close);
      const rsiA = te.calcRSISeries(ca, 14).filter((v) => v !== null);
      const rsiB = te.calcRSISeries(cb, 14).filter((v) => v !== null);
      if (rsiA.length >= 2 || rsiB.length >= 2) {
        const w = 860;
        const h = 150;
        const padL = 20;
        const padR = 44;
        const padT = 14;
        const padB = 20;
        const pw = w - padL - padR;
        const ph = h - padT - padB;
        const toY = (v) => padT + ((100 - v) / 100) * ph;
        const buildPts = (arr) => arr.map((v, i) => `${(padL + (arr.length <= 1 ? pw * 0.5 : (i / (arr.length - 1)) * pw)).toFixed(1)},${toY(v).toFixed(1)}`).join(' ');
        oscHtml = `
          <svg viewBox="0 0 ${w} ${h}" class="w-full h-[150px] block">
            <line x1="${padL}" y1="${toY(70).toFixed(1)}" x2="${padL + pw}" y2="${toY(70).toFixed(1)}" stroke="${COLORS.grid}" stroke-dasharray="3 3"/>
            <line x1="${padL}" y1="${toY(50).toFixed(1)}" x2="${padL + pw}" y2="${toY(50).toFixed(1)}" stroke="${COLORS.grid}"/>
            <line x1="${padL}" y1="${toY(30).toFixed(1)}" x2="${padL + pw}" y2="${toY(30).toFixed(1)}" stroke="${COLORS.grid}" stroke-dasharray="3 3"/>
            <text x="${padL + pw + 8}" y="${toY(70) + 3}" fill="${COLORS.muted}" font-family="'IBM Plex Mono', monospace" font-size="9.5">70</text>
            <text x="${padL + pw + 8}" y="${toY(50) + 3}" fill="${COLORS.muted}" font-family="'IBM Plex Mono', monospace" font-size="9.5">50</text>
            <text x="${padL + pw + 8}" y="${toY(30) + 3}" fill="${COLORS.muted}" font-family="'IBM Plex Mono', monospace" font-size="9.5">30</text>
            ${rsiA.length >= 2 ? `<polyline fill="none" stroke="${COLORS.stockA}" stroke-width="1.8" points="${buildPts(rsiA)}"/>` : ''}
            ${rsiB.length >= 2 ? `<polyline fill="none" stroke="${COLORS.stockB}" stroke-width="1.8" points="${buildPts(rsiB)}"/>` : ''}
          </svg>
        `;
      }
    }

    return `
      <div class="space-y-4">
        <div class="overflow-x-auto">
          <table class="cmp-table w-full text-left text-[12px] whitespace-nowrap">
            <thead>
              <tr class="text-[11px] font-medium text-[#858E98]">
                <th class="py-2.5 px-3">Technical Indicator</th>
                <th class="py-2.5 px-3 text-right" style="color:${COLORS.stockA};">${stockA ? esc(stockA.ticker) : 'Stock A'}</th>
                <th class="py-2.5 px-3 text-right" style="color:${COLORS.stockB};">${stockB ? esc(stockB.ticker) : 'Stock B'}</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map((r) => `
                <tr>
                  <td class="py-2.5 px-3 text-[#A1A8B0]">${esc(r.label)}</td>
                  <td class="py-2.5 px-3 text-right ${r.html ? '' : 'font-num text-[#F1F3F5]'}">${r.html ? r.valA : esc(r.valA)}</td>
                  <td class="py-2.5 px-3 text-right ${r.html ? '' : 'font-num text-[#F1F3F5]'}">${r.html ? r.valB : esc(r.valB)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <div class="cmp-panel p-3">
          <div class="flex items-center justify-between text-[11px] text-[#858E98] mb-2">
            <span class="font-medium text-[#E5E7EB]">RSI (14) Momentum Comparison</span>
            <span>Threshold 30 / 70 Reference</span>
          </div>
          ${oscHtml}
        </div>
      </div>
    `;
  }

  function renderRiskTab(stockA, stockB) {
    const rA = computeStockRiskStats(stockA);
    const rB = computeStockRiskStats(stockB);
    const corr = computePairCorrelation(stockA, stockB);

    const maxVolBar = Math.max(
      rA && rA.tickVolPct !== null ? rA.tickVolPct : 0.1,
      rB && rB.tickVolPct !== null ? rB.tickVolPct : 0.1,
      0.5
    );
    const volPctWidth = (v) => (v !== null ? Math.min(100, Math.max(4, (v / maxVolBar) * 100)).toFixed(1) : '0');

    // Risk-Return Scatter Plot
    const scatterPts = [];
    if (stockA && rA) scatterPts.push({ sym: stockA.ticker, x: rA.tickVolPct !== null ? rA.tickVolPct : rA.daySwingPct, y: stockA.pctChange, c: COLORS.stockA });
    if (stockB && rB) scatterPts.push({ sym: stockB.ticker, x: rB.tickVolPct !== null ? rB.tickVolPct : rB.daySwingPct, y: stockB.pctChange, c: COLORS.stockB });
    const maxX = Math.max(1, ...scatterPts.map((p) => p.x * 1.25));
    const minY = Math.min(-1, ...scatterPts.map((p) => p.y - 1));
    const maxY = Math.max(1, ...scatterPts.map((p) => p.y + 1));

    const sw = 420;
    const sh = 180;
    const spadL = 44;
    const spadR = 24;
    const spadT = 16;
    const spadB = 28;
    const spw = sw - spadL - spadR;
    const sph = sh - spadT - spadB;
    const sx = (v) => spadL + (v / maxX) * spw;
    const sy = (v) => spadT + ((maxY - v) / (maxY - minY || 1)) * sph;

    return `
      <div class="space-y-4">
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div class="lg:col-span-7 overflow-x-auto">
            <table class="cmp-table w-full text-left text-[12px] whitespace-nowrap">
              <thead>
                <tr class="text-[11px] font-medium text-[#858E98]">
                  <th class="py-2.5 px-3">Risk Metric</th>
                  <th class="py-2.5 px-3 text-right" style="color:${COLORS.stockA};">${stockA ? esc(stockA.ticker) : 'A'}</th>
                  <th class="py-2.5 px-3 text-right" style="color:${COLORS.stockB};">${stockB ? esc(stockB.ticker) : 'B'}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td class="py-2.5 px-3 text-[#A1A8B0]">Observed Tick Volatility (σ)</td>
                  <td class="py-2.5 px-3 text-right font-num text-[#F1F3F5]">${rA && rA.tickVolPct !== null ? `${rA.tickVolPct.toFixed(2)}%` : 'Insufficient'}</td>
                  <td class="py-2.5 px-3 text-right font-num text-[#F1F3F5]">${rB && rB.tickVolPct !== null ? `${rB.tickVolPct.toFixed(2)}%` : 'Insufficient'}</td>
                </tr>
                <tr>
                  <td class="py-2.5 px-3 text-[#A1A8B0]">Max Observed Drawdown</td>
                  <td class="py-2.5 px-3 text-right font-num text-[#C97878]">${rA ? `${rA.maxDrawdownPct.toFixed(2)}%` : '--'}</td>
                  <td class="py-2.5 px-3 text-right font-num text-[#C97878]">${rB ? `${rB.maxDrawdownPct.toFixed(2)}%` : '--'}</td>
                </tr>
                <tr>
                  <td class="py-2.5 px-3 text-[#A1A8B0]">Session High–Low Swing (%)</td>
                  <td class="py-2.5 px-3 text-right font-num text-[#F1F3F5]">${rA ? `${rA.daySwingPct.toFixed(2)}%` : '--'}</td>
                  <td class="py-2.5 px-3 text-right font-num text-[#F1F3F5]">${rB ? `${rB.daySwingPct.toFixed(2)}%` : '--'}</td>
                </tr>
                <tr>
                  <td class="py-2.5 px-3 text-[#A1A8B0]">Sector Sensitivity (Beta)</td>
                  <td class="py-2.5 px-3 text-right font-num text-[#F1F3F5]">${rA ? `${rA.sectorBeta.toFixed(2)}x` : '--'}</td>
                  <td class="py-2.5 px-3 text-right font-num text-[#F1F3F5]">${rB ? `${rB.sectorBeta.toFixed(2)}x` : '--'}</td>
                </tr>
                <tr>
                  <td class="py-2.5 px-3 text-[#A1A8B0]">Return / Volatility Ratio</td>
                  <td class="py-2.5 px-3 text-right font-num text-[#F1F3F5]">${rA && rA.returnOverVol !== null ? rA.returnOverVol.toFixed(2) : 'Insufficient'}</td>
                  <td class="py-2.5 px-3 text-right font-num text-[#F1F3F5]">${rB && rB.returnOverVol !== null ? rB.returnOverVol.toFixed(2) : 'Insufficient'}</td>
                </tr>
                <tr>
                  <td class="py-2.5 px-3 text-[#A1A8B0]">Pair Return Correlation (ρ)</td>
                  <td colspan="2" class="py-2.5 px-3 text-right font-num text-[#F1F3F5]">${corr !== null ? corr.toFixed(2) : 'Insufficient (need 4+ ticks)'}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="lg:col-span-5 cmp-panel p-3.5 space-y-3">
            <div class="text-[12px] font-medium text-[#E5E7EB]">Risk vs. Event Return Dispersion</div>
            <svg viewBox="0 0 ${sw} ${sh}" class="w-full h-[175px] block">
              <line x1="${spadL}" y1="${sy(0).toFixed(1)}" x2="${spadL + spw}" y2="${sy(0).toFixed(1)}" stroke="${COLORS.grid}" stroke-dasharray="3 3"/>
              <line x1="${spadL}" y1="${spadT}" x2="${spadL}" y2="${spadT + sph}" stroke="${COLORS.grid}"/>
              <line x1="${spadL}" y1="${spadT + sph}" x2="${spadL + spw}" y2="${spadT + sph}" stroke="${COLORS.grid}"/>
              <text x="${spadL - 6}" y="${spadT + 6}" text-anchor="end" fill="${COLORS.muted}" font-family="'IBM Plex Mono', monospace" font-size="9">${maxY.toFixed(1)}%</text>
              <text x="${spadL - 6}" y="${sy(0) + 3}" text-anchor="end" fill="${COLORS.muted}" font-family="'IBM Plex Mono', monospace" font-size="9">0%</text>
              <text x="${spadL + spw / 2}" y="${sh - 6}" text-anchor="middle" fill="${COLORS.muted}" font-family="'Inter', sans-serif" font-size="9.5">Volatility / Range Swing (%)</text>
              ${scatterPts.map((p) => {
                const px = sx(p.x).toFixed(1);
                const py = sy(p.y).toFixed(1);
                return `
                  <circle cx="${px}" cy="${py}" r="5" fill="${p.c}"/>
                  <text x="${Number(px) + 8}" y="${Number(py) + 3}" fill="#E5E7EB" font-family="'IBM Plex Mono', monospace" font-size="10">${esc(p.sym)}</text>
                `;
              }).join('')}
            </svg>
            <div class="space-y-2 border-t border-[#252C34] pt-2 text-[11px]">
              ${[
                { s: stockA, r: rA, c: COLORS.stockA },
                { s: stockB, r: rB, c: COLORS.stockB }
              ].filter((x) => x.s).map((x) => `
                <div>
                  <div class="flex justify-between mb-1"><span style="color:${x.c};">${esc(x.s.ticker)}</span><span class="font-num text-[#F1F3F5]">${x.r && x.r.tickVolPct !== null ? `${x.r.tickVolPct.toFixed(2)}%` : `${x.r.daySwingPct.toFixed(2)}% swing`}</span></div>
                  <div class="h-1.5 w-full rounded bg-[#191F26] overflow-hidden"><div class="h-full" style="width:${volPctWidth(x.r.tickVolPct !== null ? x.r.tickVolPct : x.r.daySwingPct)}%; background:${x.c};"></div></div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderPortfolioTab(stockA, stockB) {
    const summary = getPortfolioSummary();
    const hA = stockA ? getHoldingForTicker(stockA.ticker) : null;
    const hB = stockB ? getHoldingForTicker(stockB.ticker) : null;
    const realA = stockA && state.portfolio.realizedByTicker ? (state.portfolio.realizedByTicker[stockA.ticker] || 0) : 0;
    const realB = stockB && state.portfolio.realizedByTicker ? (state.portfolio.realizedByTicker[stockB.ticker] || 0) : 0;

    const getVal = (holding, total) => (holding && total > 0 ? round2((holding.marketValue / total) * 100) : 0);
    const wA = getVal(hA, summary.totalPortfolioValue);
    const wB = getVal(hB, summary.totalPortfolioValue);

    const rows = [
      { label: 'Shares Held', a: hA ? String(hA.quantity) : '0', b: hB ? String(hB.quantity) : '0' },
      { label: 'Average Purchase Price', a: hA ? fmtINR(hA.avgBuyPrice) : '--', b: hB ? fmtINR(hB.avgBuyPrice) : '--' },
      { label: 'Current Market Price', a: stockA ? fmtINR(stockA.currentPrice) : '--', b: stockB ? fmtINR(stockB.currentPrice) : '--' },
      { label: 'Invested Cost Basis', a: hA ? fmtINR(hA.costBasis) : fmtINR(0), b: hB ? fmtINR(hB.costBasis) : fmtINR(0) },
      { label: 'Current Market Value', a: hA ? fmtINR(hA.marketValue) : fmtINR(0), b: hB ? fmtINR(hB.marketValue) : fmtINR(0) },
      { label: 'Unrealised P&L', a: hA ? fmtSignedINR(hA.unrealizedPnL) : fmtINR(0), b: hB ? fmtSignedINR(hB.unrealizedPnL) : fmtINR(0), isDir: true, rawA: hA ? hA.unrealizedPnL : 0, rawB: hB ? hB.unrealizedPnL : 0 },
      { label: 'Realised P&L', a: fmtSignedINR(realA), b: fmtSignedINR(realB), isDir: true, rawA: realA, rawB: realB },
      { label: 'Portfolio Allocation (%)', a: `${wA.toFixed(2)}%`, b: `${wB.toFixed(2)}%` }
    ];

    return `
      <div class="space-y-4">
        <div class="overflow-x-auto">
          <table class="cmp-table w-full text-left text-[12px] whitespace-nowrap">
            <thead>
              <tr class="text-[11px] font-medium text-[#858E98]">
                <th class="py-2.5 px-3">Team Portfolio Position</th>
                <th class="py-2.5 px-3 text-right" style="color:${COLORS.stockA};">${stockA ? esc(stockA.ticker) : 'Stock A'}</th>
                <th class="py-2.5 px-3 text-right" style="color:${COLORS.stockB};">${stockB ? esc(stockB.ticker) : 'Stock B'}</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map((r) => `
                <tr>
                  <td class="py-2.5 px-3 text-[#A1A8B0]">${esc(r.label)}</td>
                  <td class="py-2.5 px-3 text-right font-num ${r.isDir ? dirColorClass(r.rawA) : 'text-[#F1F3F5]'}">${esc(r.a)}</td>
                  <td class="py-2.5 px-3 text-right font-num ${r.isDir ? dirColorClass(r.rawB) : 'text-[#F1F3F5]'}">${esc(r.b)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <div class="cmp-insight px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <span class="text-[#A1A8B0]">Combined Exposure (<span class="font-num text-[#F1F3F5]">${(wA + wB).toFixed(2)}%</span> of Total Portfolio <span class="font-num text-[#F1F3F5]">${fmtINR(summary.totalPortfolioValue)}</span>)</span>
          <div class="flex items-center gap-2">
            ${stockA ? `<button type="button" onclick="openStockDetail('${esc(stockA.ticker)}')" class="cmp-btn px-2.5 py-1 text-[11px] cursor-pointer">Trade ${esc(stockA.ticker)}</button>` : ''}
            ${stockB ? `<button type="button" onclick="openStockDetail('${esc(stockB.ticker)}')" class="cmp-btn px-2.5 py-1 text-[11px] cursor-pointer">Trade ${esc(stockB.ticker)}</button>` : ''}
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // MAIN WORKSPACE RENDERER
  // =========================================================================
  function renderStockCompareView(reason) {
    const root = document.getElementById('stock-compare-root');
    if (!root) return;

    const ui = ensureCompareState();
    const activeEl = typeof document !== 'undefined' && document.activeElement;
    const isTypingSearch = activeEl && activeEl.id === 'cmp-stock-search';

    const stockA = ui.compareStockA ? getStock(ui.compareStockA) : null;
    const stockB = ui.compareStockB ? getStock(ui.compareStockB) : null;
    const allStocks = getAllStocks();

    const searchQ = (ui.compareSearchQuery || '').trim().toLowerCase();
    const matchingStocks = searchQ
      ? allStocks.filter((s) =>
        s.ticker.toLowerCase().includes(searchQ) ||
        s.name.toLowerCase().includes(searchQ) ||
        s.sector.toLowerCase().includes(searchQ)
      ).slice(0, 8)
      : [];

    const tabs = [
      { id: 'overview', label: 'Overview' },
      { id: 'performance', label: 'Performance' },
      { id: 'price', label: 'Price' },
      { id: 'profile', label: 'Company Profile' },
      { id: 'dividends', label: 'Dividends' },
      { id: 'financials', label: 'Financials' },
      { id: 'technicals', label: 'Technicals' },
      { id: 'risk', label: 'Risk Analysis' },
      { id: 'portfolio', label: 'Portfolio Impact' }
    ];

    const chartPack = buildDualComparisonChart(stockA, stockB, ui);

    // Preserve active search typing smoothly during live background price ticks
    if ((reason === 'MARKET_TICK' || reason === 'EXTERNAL_PRICE_UPDATE') && isTypingSearch && document.getElementById('cmp-main-chart-wrap')) {
      const wrap = document.getElementById('cmp-main-chart-wrap');
      if (wrap) wrap.innerHTML = chartPack.chartSvg;
      return;
    }

    const activeTab = ui.compareTab || 'overview';
    let tabHtml = '';
    if (activeTab === 'performance') tabHtml = renderPerformanceTab(stockA, stockB);
    else if (activeTab === 'price') tabHtml = renderPriceTab(stockA, stockB, ui);
    else if (activeTab === 'profile') tabHtml = renderProfileTab(stockA, stockB);
    else if (activeTab === 'dividends') tabHtml = renderDividendsTab(stockA, stockB);
    else if (activeTab === 'financials') tabHtml = renderFinancialsTab(stockA, stockB);
    else if (activeTab === 'technicals') tabHtml = renderTechnicalsTab(stockA, stockB);
    else if (activeTab === 'risk') tabHtml = renderRiskTab(stockA, stockB);
    else if (activeTab === 'portfolio') tabHtml = renderPortfolioTab(stockA, stockB);
    else tabHtml = renderOverviewTab(stockA, stockB);

    const widthWrap = ui.compareFullWidth ? 'w-full' : 'max-w-[1380px] mx-auto w-full';
    const titleLabel = stockA && stockB
      ? `${esc(stockA.ticker)} vs. ${esc(stockB.ticker)}`
      : stockA
        ? `${esc(stockA.ticker)} vs. Select Stock`
        : stockB
          ? `Select Stock vs. ${esc(stockB.ticker)}`
          : 'Select Stocks to Compare';

    root.innerHTML = `
      <div class="cmp-workspace min-h-full p-4 md:p-5">
        <div class="${widthWrap} space-y-4">

          <!-- 1. PAGE HEADER & BREADCRUMB -->
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[#282F37] pb-3">
            <div>
              <div class="flex items-center gap-1.5 text-[11px] text-[#858E98]">
                <button type="button" onclick="navigateTo('dashboard')" class="hover:text-[#E5E7EB] cursor-pointer">Home</button>
                <span>›</span>
                <button type="button" onclick="setMarketCategory('equity')" class="hover:text-[#E5E7EB] cursor-pointer">Equity</button>
                <span>›</span>
                <button type="button" onclick="openEquityMarket()" class="hover:text-[#E5E7EB] cursor-pointer">Stocks</button>
                <span>›</span>
                <span class="text-[#A1A8B0]">Compare</span>
              </div>
              <h1 class="text-[22px] font-semibold text-[#E5E7EB] tracking-tight mt-1">Compare Stocks: ${titleLabel}</h1>
            </div>

            <div class="flex items-center gap-2 text-[11px]">
              <button type="button" onclick="swapCompareStocks()" class="cmp-btn px-2.5 py-1.5 inline-flex items-center gap-1 cursor-pointer" title="Swap Stock A and Stock B">
                <span class="material-symbols-outlined text-[15px] text-[#858E98]">swap_horiz</span> Swap A/B
              </button>
              <button type="button" onclick="toggleCompareFullWidth()" class="cmp-btn px-2.5 py-1.5 inline-flex items-center gap-1 cursor-pointer">
                <span class="material-symbols-outlined text-[15px] text-[#858E98]">${ui.compareFullWidth ? 'compress' : 'fit_screen'}</span>
                ${ui.compareFullWidth ? 'Constrained' : 'Full Width'}
              </button>
            </div>
          </div>

          <!-- 2. STOCK SELECTION SEARCH BAR & UTILITY MENUS -->
          <div class="space-y-2.5">
            <div class="flex flex-wrap items-center gap-2.5">
              <div class="relative flex-1 min-w-[240px]">
                <span class="material-symbols-outlined text-[16px] text-[#858E98] absolute left-3 top-2.5 pointer-events-none">search</span>
                <input id="cmp-stock-search" type="text" value="${esc(ui.compareSearchQuery || '')}" oninput="setCompareSearch(this.value)" placeholder="Search for a stock to assign as Stock ${esc(ui.compareSearchSlot || 'B')}..." class="cmp-input w-full pl-9 pr-3 py-2 text-[12px]"/>
                ${matchingStocks.length > 0 ? `
                  <div class="cmp-menu absolute left-0 right-0 top-full mt-1 z-30 max-h-64 overflow-y-auto divide-y divide-[#252C34]">
                    ${matchingStocks.map((s) => `
                      <div class="px-3 py-2 flex items-center justify-between gap-2 text-[12px] hover:bg-[#242C35]">
                        <div class="min-w-0 flex items-center gap-2">
                          ${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: s.ticker, name: s.name, assetType: 'STOCK', size: 20 }) : ''}
                          <span class="font-medium text-[#E5E7EB]">${esc(s.ticker)}</span>
                          <span class="text-[#9199A3] truncate">${esc(s.name)}</span>
                          <span class="text-[10px] text-[#858E98]">${esc(s.sector)}</span>
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                          <span class="font-num text-[#F1F3F5] mr-1">${fmtINR(s.currentPrice)}</span>
                          <button type="button" onclick="setCompareStock('A', '${esc(s.ticker)}')" class="cmp-btn px-2 py-0.5 text-[10px] cursor-pointer" style="border-color:${COLORS.stockA}; color:${COLORS.stockA};">Set A</button>
                          <button type="button" onclick="setCompareStock('B', '${esc(s.ticker)}')" class="cmp-btn px-2 py-0.5 text-[10px] cursor-pointer" style="border-color:${COLORS.stockB}; color:${COLORS.stockB};">Set B</button>
                        </div>
                      </div>
                    `).join('')}
                  </div>
                ` : ''}
              </div>

              <!-- Metric Mode Dropdown -->
              <div class="relative">
                <button type="button" onclick="toggleCompareMenu('metric')" class="cmp-btn px-3 py-2 text-[12px] inline-flex items-center gap-1.5 cursor-pointer">
                  <span>${ui.compareMetricMode === 'normalized' ? 'Event Return (%)' : 'Stock Price'}</span>
                  <span class="material-symbols-outlined text-[15px] text-[#858E98]">expand_more</span>
                </button>
                ${openMenu === 'metric' ? `
                  <div class="cmp-menu absolute right-0 top-full mt-1 z-30 w-44 py-1 text-[12px]">
                    <button type="button" onclick="setCompareMetricMode('price')" class="w-full text-left px-3 py-1.5 hover:bg-[#242C35] cursor-pointer ${ui.compareMetricMode !== 'normalized' ? 'text-[#E5E7EB] bg-[#202A34]' : 'text-[#A1A8B0]'}">Stock Price (₹)</button>
                    <button type="button" onclick="setCompareMetricMode('normalized')" class="w-full text-left px-3 py-1.5 hover:bg-[#242C35] cursor-pointer ${ui.compareMetricMode === 'normalized' ? 'text-[#E5E7EB] bg-[#202A34]' : 'text-[#A1A8B0]'}">Event Return (%)</button>
                  </div>
                ` : ''}
              </div>

              <!-- Saved Comparisons Dropdown -->
              <div class="relative">
                <button type="button" onclick="toggleCompareMenu('saved')" class="cmp-btn px-3 py-2 text-[12px] inline-flex items-center gap-1.5 cursor-pointer">
                  <span>Saved</span>
                  <span class="material-symbols-outlined text-[15px] text-[#858E98]">expand_more</span>
                </button>
                ${openMenu === 'saved' ? `
                  <div class="cmp-menu absolute right-0 top-full mt-1 z-30 w-56 py-1 text-[12px]">
                    <button type="button" onclick="saveCurrentComparePair()" class="w-full text-left px-3 py-1.5 hover:bg-[#242C35] text-[#7298BB] border-b border-[#252C34] cursor-pointer">+ Save Current Pair</button>
                    ${ui.compareSavedPairs.map((pair) => `
                      <div class="px-3 py-1.5 flex items-center justify-between hover:bg-[#242C35]">
                        <button type="button" onclick="loadSavedComparePair('${esc(pair.id)}')" class="text-left text-[#A1A8B0] hover:text-[#E5E7EB] truncate cursor-pointer flex-1">${esc(pair.label)}</button>
                        <button type="button" onclick="deleteSavedComparePair('${esc(pair.id)}')" class="text-[#858E98] hover:text-[#C97878] ml-2 cursor-pointer">×</button>
                      </div>
                    `).join('')}
                  </div>
                ` : ''}
              </div>

              <!-- Options Dropdown -->
              <div class="relative">
                <button type="button" onclick="toggleCompareMenu('options')" class="cmp-btn px-3 py-2 text-[12px] inline-flex items-center gap-1.5 cursor-pointer">
                  <span>Options</span>
                  <span class="material-symbols-outlined text-[15px] text-[#858E98]">expand_more</span>
                </button>
                ${openMenu === 'options' ? `
                  <div class="cmp-menu absolute right-0 top-full mt-1 z-30 w-52 py-1 text-[12px]">
                    <button type="button" onclick="toggleCompareOption('compareShowGrid')" class="w-full text-left px-3 py-1.5 hover:bg-[#242C35] text-[#A1A8B0] flex justify-between cursor-pointer"><span>Show Gridlines</span><span>${ui.compareShowGrid ? 'On' : 'Off'}</span></button>
                    <button type="button" onclick="toggleCompareOption('compareShowMarkers')" class="w-full text-left px-3 py-1.5 hover:bg-[#242C35] text-[#A1A8B0] flex justify-between cursor-pointer"><span>Value End Markers</span><span>${ui.compareShowMarkers ? 'On' : 'Off'}</span></button>
                    <button type="button" onclick="setCompareNavPreset(0, 1)" class="w-full text-left px-3 py-1.5 hover:bg-[#242C35] text-[#A1A8B0] cursor-pointer border-t border-[#252C34]">Reset Range Navigator</button>
                  </div>
                ` : ''}
              </div>
            </div>

            <!-- Selected Stock Chips -->
            <div class="flex flex-wrap items-center gap-2 text-[12px]">
              ${[
                { slot: 'A', stock: stockA, color: COLORS.stockA },
                { slot: 'B', stock: stockB, color: COLORS.stockB }
              ].map((ch) => {
                const isTarget = (ui.compareSearchSlot || 'B') === ch.slot;
                return ch.stock ? `
                  <div class="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-[#191F26] border transition-colors" style="border-color:${isTarget ? ch.color : '#303741'};">
                    <span class="w-2 h-2 rounded-[2px] shrink-0" style="background:${ch.color};"></span>
                    ${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: ch.stock.ticker, name: ch.stock.name, assetType: 'STOCK', size: 18 }) : ''}
                    <button type="button" onclick="setCompareSearchSlot('${ch.slot}')" class="text-[#E5E7EB] font-medium cursor-pointer" title="Click to target Stock ${ch.slot} slot for search">${esc(ch.stock.ticker)} <span class="text-[#9199A3] font-normal">· ${esc(ch.stock.name)}</span></button>
                    <button type="button" onclick="clearCompareStock('${ch.slot}')" class="text-[#858E98] hover:text-[#E5E7EB] ml-1 cursor-pointer" aria-label="Remove Stock ${ch.slot}">×</button>
                  </div>
                ` : `
                  <button type="button" onclick="setCompareSearchSlot('${ch.slot}')" class="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-[#151A20] border border-dashed text-[#858E98] hover:text-[#E5E7EB] cursor-pointer" style="border-color:${ch.color};">
                    <span class="w-2 h-2 rounded-[2px] shrink-0" style="background:${ch.color};"></span>
                    <span>Select Stock ${ch.slot}</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>

          <!-- 3. MAIN PRICE COMPARISON CHART CONTAINER -->
          <div class="cmp-panel p-3.5 space-y-2.5">
            <!-- Chart Controls & Download -->
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-[#252C34] pb-2">
              <div class="flex flex-wrap items-center gap-1 text-[11px]">
                ${['15M', '30M', '1H', '3H', '6H', 'ALL'].map((tf) => {
                  const act = (ui.compareTimeframe || 'ALL') === tf;
                  return `<button type="button" onclick="setCompareTimeframe('${tf}')" class="px-2.5 py-1 rounded-t font-num cursor-pointer ${act ? 'bg-[#202A34] text-[#E5E7EB] border-b-2 border-[#7298BB]' : 'text-[#A1A8B0] hover:text-[#E5E7EB] border-b-2 border-transparent'}">${tf}</button>`;
                }).join('')}
              </div>

              <button type="button" onclick="downloadCompareCsv()" class="cmp-btn px-2.5 py-1 text-[11px] inline-flex items-center gap-1.5 cursor-pointer">
                <span class="material-symbols-outlined text-[14px]">download</span> Download
              </button>
            </div>

            <!-- Legend / Title / Session Span -->
            <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] px-1">
              <div class="flex items-center gap-4">
                ${stockA ? `<span class="inline-flex items-center gap-1.5 text-[#E5E7EB]"><span class="w-2.5 h-2.5 rounded-[2px]" style="background:${COLORS.stockA};"></span>${esc(stockA.ticker)}</span>` : ''}
                ${stockB ? `<span class="inline-flex items-center gap-1.5 text-[#E5E7EB]"><span class="w-2.5 h-2.5 rounded-[2px]" style="background:${COLORS.stockB};"></span>${esc(stockB.ticker)}</span>` : ''}
              </div>
              <div class="text-[13px] font-medium text-[#E5E7EB]">${ui.compareMetricMode === 'normalized' ? 'Event Return (%)' : 'Stock Price'}</div>
              <div class="font-num text-[11px] text-[#858E98]">${esc(chartPack.startTs)} → ${esc(chartPack.endTs)}</div>
            </div>

            <!-- Dual Comparison SVG Canvas & Range Navigator -->
            <div id="cmp-main-chart-wrap">${chartPack.chartSvg}</div>
            ${chartPack.navigatorHtml}
          </div>

          <!-- 4. COMPARISON WORKSPACE HEADER & 9 TABS -->
          <div class="cmp-panel p-4 space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="text-[16px] font-semibold text-[#E5E7EB]">Comparison</h2>
              <div class="flex items-center gap-2 text-[11px]">
                <button type="button" onclick="setCompareTab('technicals')" class="cmp-btn px-2.5 py-1 cursor-pointer">Indicators</button>
                <button type="button" onclick="downloadCompareCsv()" class="cmp-btn px-2.5 py-1 inline-flex items-center gap-1 cursor-pointer"><span class="material-symbols-outlined text-[14px]">download</span> Export</button>
              </div>
            </div>

            <div class="flex items-center gap-1 overflow-x-auto border-b border-[#252C34] text-[12px]">
              ${tabs.map((t) => {
                const act = activeTab === t.id;
                return `<button type="button" onclick="setCompareTab('${t.id}')" class="cmp-tab px-3 py-2 whitespace-nowrap cursor-pointer ${act ? 'cmp-tab-active font-medium' : ''}">${esc(t.label)}</button>`;
              }).join('')}
            </div>

            <div id="cmp-tab-body">${tabHtml}</div>
          </div>

        </div>
      </div>
    `;
  }

  // =========================================================================
  // GLOBAL INTERACTIVE HANDLERS
  // =========================================================================
  global.openStockComparison = function (tickerA, tickerB) {
    const ui = ensureCompareState();
    const all = getAllStocks();
    const cleanA = tickerA ? String(tickerA).toUpperCase() : ui.compareStockA;
    if (cleanA && getStock(cleanA)) ui.compareStockA = cleanA;

    if (tickerB && getStock(String(tickerB).toUpperCase())) {
      ui.compareStockB = String(tickerB).toUpperCase();
    } else if (ui.compareStockB === ui.compareStockA) {
      const peer = all.find((s) => s.ticker !== ui.compareStockA);
      if (peer) ui.compareStockB = peer.ticker;
    }

    openMenu = null;
    if (global.navigateTo) {
      global.navigateTo('stock-compare');
    } else {
      renderStockCompareView('OPEN_COMPARE');
    }
  };

  global.setCompareTab = function (tabId) {
    state.ui.compareTab = tabId || 'overview';
    openMenu = null;
    renderStockCompareView('TAB_SWITCH');
  };

  global.setCompareTimeframe = function (tf) {
    state.ui.compareTimeframe = tf || 'ALL';
    state.ui.compareNavStart = 0;
    state.ui.compareNavEnd = 1;
    openMenu = null;
    renderStockCompareView('TF_SWITCH');
  };

  global.setCompareMetricMode = function (mode) {
    state.ui.compareMetricMode = mode === 'normalized' ? 'normalized' : 'price';
    openMenu = null;
    renderStockCompareView('METRIC_MODE');
  };

  global.setCompareSearch = function (q) {
    state.ui.compareSearchQuery = String(q || '');
    openMenu = null;
    const focusStart = typeof document !== 'undefined' && document.activeElement && document.activeElement.selectionStart;
    renderStockCompareView('SEARCH');
    const inp = document.getElementById('cmp-stock-search');
    if (inp) {
      inp.focus();
      if (typeof focusStart === 'number') {
        try { inp.setSelectionRange(focusStart, focusStart); } catch (e) {}
      }
    }
  };

  global.setCompareSearchSlot = function (slot) {
    state.ui.compareSearchSlot = slot === 'A' ? 'A' : 'B';
    renderStockCompareView('SLOT_FOCUS');
  };

  global.setCompareStock = function (slot, ticker) {
    const t = String(ticker || '').toUpperCase();
    if (!getStock(t)) return;
    if (slot === 'A') state.ui.compareStockA = t;
    else state.ui.compareStockB = t;
    state.ui.compareSearchQuery = '';
    openMenu = null;
    renderStockCompareView('SELECT_STOCK');
  };

  global.clearCompareStock = function (slot) {
    if (slot === 'A') {
      state.ui.compareStockA = null;
      state.ui.compareSearchSlot = 'A';
    } else {
      state.ui.compareStockB = null;
      state.ui.compareSearchSlot = 'B';
    }
    renderStockCompareView('CLEAR_STOCK');
  };

  global.swapCompareStocks = function () {
    const tmp = state.ui.compareStockA;
    state.ui.compareStockA = state.ui.compareStockB;
    state.ui.compareStockB = tmp;
    renderStockCompareView('SWAP');
  };

  global.toggleCompareFullWidth = function () {
    state.ui.compareFullWidth = !state.ui.compareFullWidth;
    renderStockCompareView('FULL_WIDTH');
  };

  global.toggleCompareMenu = function (name) {
    openMenu = openMenu === name ? null : name;
    renderStockCompareView('MENU');
  };

  global.toggleCompareOption = function (key) {
    state.ui[key] = !state.ui[key];
    openMenu = null;
    renderStockCompareView('OPTION');
  };

  global.setCompareNavPreset = function (startRatio, endRatio) {
    state.ui.compareNavStart = startRatio;
    state.ui.compareNavEnd = endRatio;
    openMenu = null;
    renderStockCompareView('NAV_RANGE');
  };

  global.setComparePriceAsset = function (a) {
    state.ui.comparePriceAsset = a || 'both';
    renderStockCompareView('PRICE_ASSET');
  };

  global.setComparePriceStyle = function (st) {
    state.ui.comparePriceStyle = st === 'candlestick' ? 'candlestick' : 'line';
    renderStockCompareView('PRICE_STYLE');
  };

  global.saveCurrentComparePair = function () {
    const ui = ensureCompareState();
    if (!ui.compareStockA || !ui.compareStockB) return;
    const exists = ui.compareSavedPairs.some((p) => p.a === ui.compareStockA && p.b === ui.compareStockB);
    if (!exists) {
      ui.compareSavedPairs.unshift({
        id: `SAV-${Date.now()}`,
        a: ui.compareStockA,
        b: ui.compareStockB,
        label: `${ui.compareStockA} vs ${ui.compareStockB}`
      });
    }
    openMenu = null;
    if (global.showToast) global.showToast(`Saved comparison ${ui.compareStockA} vs ${ui.compareStockB}.`, 'success');
    renderStockCompareView('SAVE_PAIR');
  };

  global.loadSavedComparePair = function (id) {
    const ui = ensureCompareState();
    const pair = ui.compareSavedPairs.find((p) => p.id === id);
    if (!pair) return;
    ui.compareStockA = pair.a;
    ui.compareStockB = pair.b;
    openMenu = null;
    renderStockCompareView('LOAD_PAIR');
  };

  global.deleteSavedComparePair = function (id) {
    const ui = ensureCompareState();
    ui.compareSavedPairs = ui.compareSavedPairs.filter((p) => p.id !== id);
    renderStockCompareView('DEL_PAIR');
  };

  global.downloadCompareCsv = function () {
    const ui = ensureCompareState();
    const stockA = ui.compareStockA ? getStock(ui.compareStockA) : null;
    const stockB = ui.compareStockB ? getStock(ui.compareStockB) : null;
    let csv = 'Slot,Ticker,Name,Sector,Current Price,Opening Price,Event Return %,Day High,Day Low,Volume,Market Cap Cr\n';
    [
      { slot: 'Stock A', s: stockA },
      { slot: 'Stock B', s: stockB }
    ].forEach((row) => {
      if (!row.s) return;
      const s = row.s;
      csv += `"${row.slot}","${s.ticker}","${s.name}","${s.sector}",${s.currentPrice},${s.openingPrice},${s.pctChange},${s.dayHigh},${s.dayLow},${s.volume},${s.marketCap}\n`;
    });
    if (typeof Blob !== 'undefined' && global.URL && typeof global.URL.createObjectURL === 'function' && typeof document.createElement === 'function') {
      try {
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = global.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', `Compare_${(stockA && stockA.ticker) || 'A'}_vs_${(stockB && stockB.ticker) || 'B'}.csv`);
        if (document.body) {
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        }
      } catch (e) {}
    }
    if (global.showToast) global.showToast('Comparison exported to CSV.', 'success');
    openMenu = null;
  };

  global.hoverCompareMainChart = function (ev) {
    const svg = document.getElementById('compare-main-svg');
    const tip = document.getElementById('cmp-main-tooltip');
    const cross = document.getElementById('cmp-crosshair-x');
    if (!svg || !tip) return;
    const ui = ensureCompareState();
    const stockA = ui.compareStockA ? getStock(ui.compareStockA) : null;
    const stockB = ui.compareStockB ? getStock(ui.compareStockB) : null;
    const aligned = getAlignedSeries(stockA, stockB, ui);
    const visA = aligned.visA;
    const visB = aligned.visB;
    const ref = visA.length >= visB.length ? visA : visB;
    if (!ref.length) return;

    const rect = svg.getBoundingClientRect ? svg.getBoundingClientRect() : { left: 0, width: 920 };
    const relX = Math.max(0, Math.min(1, ((ev.clientX || 0) - rect.left - 16) / Math.max(1, (rect.width || 920) - 90)));
    const idxA = visA.length ? Math.round(relX * (visA.length - 1)) : 0;
    const idxB = visB.length ? Math.round(relX * (visB.length - 1)) : 0;
    const pA = visA[idxA];
    const pB = visB[idxB];
    const svgX = 16 + relX * (920 - 16 - 74);

    if (cross) {
      cross.setAttribute('x1', svgX.toFixed(1));
      cross.setAttribute('x2', svgX.toFixed(1));
      cross.setAttribute('opacity', '1');
    }

    const refPt = pA || pB;
    const spread = pA && pB ? round2(pA.retPct - pB.retPct) : null;
    tip.classList.remove('hidden');
    tip.innerHTML = `
      <div class="font-num text-[10px] text-[#858E98] border-b border-[#252C34] pb-1 mb-1">${refPt ? esc(fmtTime(refPt.time)) : '--'}</div>
      ${stockA && pA ? `<div class="flex justify-between gap-4"><span style="color:${COLORS.stockA};">${esc(stockA.ticker)}</span><span class="font-num text-[#F1F3F5]">${fmtINR(pA.close)} <span class="${dirColorClass(pA.retPct)}">(${fmtSignedPct(pA.retPct)})</span></span></div>` : ''}
      ${stockB && pB ? `<div class="flex justify-between gap-4"><span style="color:${COLORS.stockB};">${esc(stockB.ticker)}</span><span class="font-num text-[#F1F3F5]">${fmtINR(pB.close)} <span class="${dirColorClass(pB.retPct)}">(${fmtSignedPct(pB.retPct)})</span></span></div>` : ''}
      ${spread !== null ? `<div class="flex justify-between gap-4 border-t border-[#252C34] mt-1 pt-1"><span class="text-[#858E98]">Diff (A − B)</span><span class="font-num text-[#F1F3F5]">${spread >= 0 ? '+' : ''}${spread.toFixed(2)} pp</span></div>` : ''}
    `;
    hoverState = { relX };
  };

  global.leaveCompareMainChart = function () {
    const tip = document.getElementById('cmp-main-tooltip');
    const cross = document.getElementById('cmp-crosshair-x');
    if (tip) tip.classList.add('hidden');
    if (cross) cross.setAttribute('opacity', '0');
    hoverState = null;
  };

  global.StockCompareUI = {
    renderStockCompareView,
    ensureCompareState,
    computeStockRiskStats,
    computePairCorrelation,
    COLORS
  };
})(typeof window !== 'undefined' ? window : globalThis);
