/**
 * Black Swan Terminal - Stock Intelligence Graph Workstation UI
 * Interactive company relationship network with cluster layout, directional edges,
 * pan/zoom canvas, relationship modes, performance overlay, entity explorer, and List view.
 */
(function (global) {
  'use strict';

  const { esc, fmtINR, fmtSignedPct, fmtTime } = global.MarketUtils;
  const { state, getStock } = global.MarketState;

  const VIEW_W = 1280;
  const VIEW_H = 720;
  const CX = 640;
  const CY = 360;

  // Persistent pan/zoom transform preserved across background market ticks
  const viewTransform = { x: 0, y: 0, scale: 1 };
  let isDragging = false;
  let dragMoved = false;
  let dragStart = { x: 0, y: 0 };

  const EDGE_STYLE = {
    SUPPLIER: { stroke: '#5C8D89', dash: '', label: 'Supplier' },
    CUSTOMER: { stroke: '#5B8BA0', dash: '', label: 'Customer' },
    COMPETITOR: { stroke: '#C59A5B', dash: '5 3', label: 'Competitor' },
    SECTOR: { stroke: '#626B75', dash: '', label: 'Sector' },
    INDEX: { stroke: '#6F9BC5', dash: '', label: 'Index / ETF' },
    SHARED_EXPOSURE: { stroke: '#6F9BC5', dash: '4 3', label: 'ETF Exposure' },
    RELATED: { stroke: '#858E98', dash: '3 3', label: 'Related / Affiliate' }
  };

  function ensureIntelState(rootTicker) {
    const ui = state.ui;
    if (!ui.intelMode) ui.intelMode = 'network';
    if (!ui.intelFilter) ui.intelFilter = 'ALL';
    if (ui.intelSearch === undefined) ui.intelSearch = '';
    if (ui.intelPerfOverlay === undefined) ui.intelPerfOverlay = false;
    if (!ui.intelViewMode) ui.intelViewMode = 'graph';
    if (!Array.isArray(ui.intelPath)) ui.intelPath = [];
    if (rootTicker && (!ui.intelFocusTicker || (ui.intelRootTicker && ui.intelRootTicker !== rootTicker))) {
      ui.intelRootTicker = rootTicker;
      ui.intelFocusTicker = rootTicker;
      ui.intelPath = [rootTicker];
      ui.intelSelectedNodeId = null;
    }
    if (!ui.intelFocusTicker && rootTicker) {
      ui.intelFocusTicker = rootTicker;
      ui.intelRootTicker = rootTicker;
      ui.intelPath = [rootTicker];
    }
    return ui;
  }

  function fmtMarketCap(capCr) {
    const c = Number(capCr || 0);
    if (!c) return '';
    if (c >= 100000) return `₹${(c / 100000).toFixed(2)} L Cr`;
    return `₹${Math.round(c).toLocaleString('en-IN')} Cr`;
  }

  function dirColor(pct) {
    const n = Number(pct || 0);
    if (n > 0.005) return '#72A88A';
    if (n < -0.005) return '#C97878';
    return '#929BA5';
  }

  function filterNetwork(net, ui) {
    if (!net || !net.center) return { center: null, nodes: [], edges: [] };
    const mode = ui.intelMode || 'network';
    const catFilter = ui.intelFilter || 'ALL';
    const q = (ui.intelSearch || '').trim().toLowerCase();

    const getNodeCats = (node) => Array.isArray(node.categories) && node.categories.length > 0 ? node.categories : [node.category];

    const allowedByMode = (node) => {
      const cats = getNodeCats(node);
      if (mode === 'competition') return cats.some((c) => ['COMPETITOR', 'SECTOR', 'INDEX'].includes(c));
      if (mode === 'exposure') return cats.some((c) => ['SECTOR', 'INDEX', 'SUPPLIER'].includes(c)) && (node.entityType !== 'STOCK' || cats.includes('SECTOR') || cats.includes('INDEX') || node.entityType === 'COMMODITY');
      if (mode === 'events') return Boolean(node.eventExposed);
      // default 'network' displays Business Network + Key Sector/Peer clusters
      return true;
    };

    const allowedByCat = (node) => {
      if (catFilter === 'ALL') return true;
      if (catFilter === 'EVENT') return Boolean(node.eventExposed);
      return getNodeCats(node).includes(catFilter);
    };

    let filteredNodes = net.nodes.filter((n) => allowedByMode(n) && allowedByCat(n));
    const nodeIds = new Set(filteredNodes.map((n) => n.id));
    nodeIds.add(net.center.id);

    const filteredEdges = net.edges.filter((e) => {
      const peerId = e.source === net.center.id ? e.target : e.source;
      if (!nodeIds.has(peerId)) return false;
      if (mode === 'exposure' && e.category === 'COMPETITOR') return false;
      return true;
    });

    // Search match marking & active filter placement category resolution
    filteredNodes = filteredNodes.map((n) => {
      const cats = getNodeCats(n);
      let displayCategory = n.category;
      if (catFilter !== 'ALL' && catFilter !== 'EVENT' && cats.includes(catFilter)) {
        displayCategory = catFilter;
      } else if (mode === 'competition' && cats.includes('COMPETITOR')) {
        displayCategory = 'COMPETITOR';
      }
      return {
        ...n,
        displayCategory,
        searchMatch: Boolean(q) && (
          n.symbol.toLowerCase().includes(q) ||
          n.name.toLowerCase().includes(q) ||
          (n.relationshipLabel || '').toLowerCase().includes(q) ||
          (n.sector || '').toLowerCase().includes(q)
        )
      };
    });

    return {
      center: net.center,
      nodes: filteredNodes,
      edges: filteredEdges,
      activeEvents: net.activeEvents || []
    };
  }

  /**
   * Deterministic non-overlapping cluster layout inspired by Reference Images 1 & 2:
   * - Center entity anchored at (640, 360)
   * - Left cluster: Suppliers
   * - Right cluster: Customers
   * - Top arc clusters: Sector, Benchmarks, ETFs
   * - Bottom clusters: Competitors & Related / Affiliates
   */
  function computeClusterLayout(filtered) {
    const center = filtered.center;
    if (!center) return { centerPos: { x: CX, y: CY, w: 214, h: 92 }, placedNodes: [], hubs: [] };

    const cardW = 160;
    const cardH = 52;

    const groups = {
      SUPPLIER: filtered.nodes.filter((n) => (n.displayCategory || n.category) === 'SUPPLIER'),
      CUSTOMER: filtered.nodes.filter((n) => (n.displayCategory || n.category) === 'CUSTOMER'),
      UPPER: filtered.nodes.filter((n) => {
        const c = n.displayCategory || n.category;
        return c === 'SECTOR' || c === 'INDEX';
      }),
      COMPETITOR: filtered.nodes.filter((n) => (n.displayCategory || n.category) === 'COMPETITOR'),
      RELATED: filtered.nodes.filter((n) => (n.displayCategory || n.category) === 'RELATED')
    };

    const placedNodes = [];
    const hubs = [];
    const nodePosMap = {};
    nodePosMap[center.id] = { x: CX, y: CY, w: 214, h: 92 };

    // Left vertical stack(s) for Suppliers
    if (groups.SUPPLIER.length > 0) {
      const hub = { id: 'HUB-SUPPLIER', x: 396, y: CY, label: `${groups.SUPPLIER.length} Suppliers`, color: EDGE_STYLE.SUPPLIER.stroke, dir: 'INBOUND' };
      hubs.push(hub);
      const list = groups.SUPPLIER;
      const col1Count = Math.min(8, list.length);
      const stepY = Math.min(64, Math.max(58, 540 / Math.max(1, col1Count)));
      const startY = CY - ((col1Count - 1) * stepY) / 2;
      list.forEach((n, idx) => {
        const col = idx >= 8 ? 1 : 0;
        const row = idx >= 8 ? idx - 8 : idx;
        const x = col === 0 ? 114 : 292;
        const y = col === 0 ? startY + row * stepY : 120 + row * 64;
        const placed = { ...n, x, y, w: cardW, h: cardH, hubId: hub.id };
        placedNodes.push(placed);
        nodePosMap[n.id] = placed;
      });
    }

    // Right vertical stack for Customers
    if (groups.CUSTOMER.length > 0) {
      const hub = { id: 'HUB-CUSTOMER', x: 884, y: CY, label: `${groups.CUSTOMER.length} Customers`, color: EDGE_STYLE.CUSTOMER.stroke, dir: 'OUTBOUND' };
      hubs.push(hub);
      const list = groups.CUSTOMER;
      const stepY = Math.min(64, Math.max(58, 540 / Math.max(1, list.length)));
      const startY = CY - ((list.length - 1) * stepY) / 2;
      list.forEach((n, idx) => {
        const col = idx >= 8 ? 1 : 0;
        const row = idx >= 8 ? idx - 8 : idx;
        const x = col === 0 ? 1166 : 988;
        const y = col === 0 ? startY + row * stepY : 120 + row * 64;
        const placed = { ...n, x, y, w: cardW, h: cardH, hubId: hub.id };
        placedNodes.push(placed);
        nodePosMap[n.id] = placed;
      });
    }

    // Upper row for Sector / Benchmarks / ETFs
    if (groups.UPPER.length > 0) {
      const hub = { id: 'HUB-UPPER', x: CX, y: 205, label: `Sector & Benchmarks (${groups.UPPER.length})`, color: EDGE_STYLE.INDEX.stroke, dir: 'BIDIRECTIONAL' };
      hubs.push(hub);
      const list = groups.UPPER;
      const stepX = Math.min(182, Math.max(166, 760 / Math.max(1, list.length)));
      const startX = CX - ((list.length - 1) * stepX) / 2;
      list.forEach((n, idx) => {
        const row = idx >= 5 ? 1 : 0;
        const col = idx >= 5 ? idx - 5 : idx;
        const x = list.length <= 5 ? startX + col * stepX : CX - 340 + col * 170;
        const y = row === 0 ? 74 : 138;
        const placed = { ...n, x, y, w: cardW, h: cardH, hubId: hub.id };
        placedNodes.push(placed);
        nodePosMap[n.id] = placed;
      });
    }

    // Bottom Left / Center: Competitors
    if (groups.COMPETITOR.length > 0) {
      const hasRelated = groups.RELATED.length > 0;
      const hubX = hasRelated ? 515 : CX;
      const hub = { id: 'HUB-COMPETITOR', x: hubX, y: 506, label: `Competitors (${groups.COMPETITOR.length})`, color: EDGE_STYLE.COMPETITOR.stroke, dir: 'BIDIRECTIONAL' };
      hubs.push(hub);
      const list = groups.COMPETITOR;
      const spacingX = 172;
      const startX = hubX - ((list.length - 1) * spacingX) / 2;
      list.forEach((n, idx) => {
        const x = Math.max(240, Math.min(920, startX + idx * spacingX));
        const y = 626;
        const placed = { ...n, x, y, w: cardW, h: cardH, hubId: hub.id };
        placedNodes.push(placed);
        nodePosMap[n.id] = placed;
      });
    }

    // Bottom Right: Group Affiliates / Related Companies
    if (groups.RELATED.length > 0) {
      const hubX = groups.COMPETITOR.length > 0 ? 810 : CX;
      const hub = { id: 'HUB-RELATED', x: hubX, y: 506, label: `Related (${groups.RELATED.length})`, color: EDGE_STYLE.RELATED.stroke, dir: 'BIDIRECTIONAL' };
      hubs.push(hub);
      const list = groups.RELATED;
      const spacingX = 172;
      const startX = hubX - ((list.length - 1) * spacingX) / 2;
      list.forEach((n, idx) => {
        const x = Math.max(540, Math.min(1040, startX + idx * spacingX));
        const y = 626;
        const placed = { ...n, x, y, w: cardW, h: cardH, hubId: hub.id };
        placedNodes.push(placed);
        nodePosMap[n.id] = placed;
      });
    }

    return {
      centerPos: nodePosMap[center.id],
      placedNodes,
      hubs,
      nodePosMap
    };
  }

  function renderEntityDetailPanel(selectedNode, net, center) {
    if (!selectedNode) return '';
    const isCenter = selectedNode.id === center.id;
    const relEdges = net.edges.filter((e) => e.source === selectedNode.id || e.target === selectedNode.id);
    const activeNews = (net.activeEvents || []).filter((ev) =>
      (ev.affectedStocks || []).includes(selectedNode.symbol) ||
      (ev.affectedSectors || []).includes(selectedNode.sector)
    );

    return `
      <aside class="sig-drawer w-full lg:w-[295px] shrink-0 p-3 flex flex-col gap-3 overflow-y-auto max-h-[620px] text-[11px]">
        <div class="flex items-start justify-between gap-2 border-b border-[#252c36] pb-2">
          <div class="flex items-start gap-2.5 min-w-0">
            ${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: selectedNode.symbol, name: selectedNode.name, assetType: selectedNode.entityType, size: 28 }) : ''}
            <div class="min-w-0">
              <div class="text-[9.5px] uppercase tracking-wider text-[#858E98]">${esc(selectedNode.relationshipLabel || selectedNode.category)}</div>
              <h3 class="text-[14px] font-semibold text-[#E5E7EB] mt-0.5 leading-snug">${esc(selectedNode.name)}</h3>
              <div class="font-num text-[11px] text-[#7298BB] mt-0.5">${esc(selectedNode.symbol)} · ${esc(selectedNode.sector || selectedNode.exchange)}</div>
            </div>
          </div>
          <button type="button" onclick="selectIntelNode(null)" class="text-[#858E98] hover:text-white px-1 cursor-pointer" aria-label="Close detail">×</button>
        </div>

        <div class="grid grid-cols-2 gap-2">
          <div class="p-2 rounded bg-[#080b10] border border-[#252c36]">
            <span class="text-[9.5px] text-[#858E98] block">SIM PRICE</span>
            <strong class="font-num text-[13px] text-[#F1F3F5]">${selectedNode.currentPrice !== null && selectedNode.currentPrice !== undefined ? fmtINR(selectedNode.currentPrice) : 'Index/Sector'}</strong>
          </div>
          <div class="p-2 rounded bg-[#080b10] border border-[#252c36]">
            <span class="text-[9.5px] text-[#858E98] block">EVENT MOVE</span>
            <strong class="font-num text-[13px]" style="color:${dirColor(selectedNode.pctChange)};">${fmtSignedPct(selectedNode.pctChange || 0)}</strong>
          </div>
        </div>

        ${!isCenter ? `
          <div class="p-2.5 rounded bg-[#141921] border border-[#252c36] space-y-1.5">
            <div class="flex justify-between text-[10px]"><span class="text-[#858E98]">Connection</span><strong class="text-[#E5E7EB]">${esc(selectedNode.direction === 'INBOUND' ? '→ Feeds Selected' : selectedNode.direction === 'OUTBOUND' ? 'Selected → Downstream' : 'Linked')}</strong></div>
            ${selectedNode.strength ? `<div class="flex justify-between text-[10px]"><span class="text-[#858E98]">Strength / Weight</span><strong class="font-num text-[#E5E7EB]">${esc(selectedNode.strength)}</strong></div>` : ''}
            <div class="flex justify-between text-[10px]"><span class="text-[#858E98]">Data Origin</span><span class="text-[#A1A8B0]">${esc(selectedNode.dataOrigin || 'Simulation')}</span></div>
            ${relEdges.map((ed) => ed.description ? `<p class="text-[10.5px] text-[#9199A3] pt-1 border-t border-[#252c36] leading-snug"><span class="text-[#7298BB] font-medium">${esc(ed.label || ed.category)}:</span> ${esc(ed.description)}</p>` : '').join('')}
          </div>
        ` : ''}

        ${activeNews.length > 0 ? `
          <div class="p-2.5 rounded bg-[#1A1612] border border-[#C59A5B]/40 space-y-1">
            <div class="text-[9.5px] font-semibold text-[#C59A5B] uppercase">Observed Event Exposure (${activeNews.length})</div>
            ${activeNews.slice(0, 2).map((ev) => `
              <div class="text-[10px] text-[#E5E7EB] leading-snug">· ${esc(ev.headline)}</div>
            `).join('')}
          </div>
        ` : ''}

        <div class="space-y-1.5 mt-auto pt-2 border-t border-[#252c36]">
          ${selectedNode.explorable && !isCenter ? `
            <button type="button" onclick="exploreIntelStock('${esc(selectedNode.symbol)}')" class="w-full py-1.5 px-3 rounded bg-[#1E2936] hover:bg-[#243242] border border-[#7298BB] text-[#E5E7EB] font-medium cursor-pointer flex items-center justify-center gap-1.5">
              <span class="material-symbols-outlined text-[14px]">hub</span>
              Explore ${esc(selectedNode.symbol)} Network
            </button>
          ` : ''}
          ${selectedNode.openAction ? `
            <button type="button" onclick="${selectedNode.openAction}" class="w-full py-1.5 px-3 rounded bg-[#161b22] hover:bg-[#1f2630] border border-[#303741] text-[#A1A8B0] hover:text-white font-medium cursor-pointer flex items-center justify-center gap-1.5">
              <span class="material-symbols-outlined text-[14px]">open_in_new</span>
              Open ${esc(selectedNode.symbol)} Detail Page
            </button>
          ` : ''}
        </div>
      </aside>
    `;
  }

  function renderListTable(filtered, ui) {
    const selectedId = ui.intelSelectedNodeId;
    return `
      <div class="terminal-panel overflow-hidden">
        <div class="panel-header justify-between">
          <span>CONNECTED ENTITIES LIST (<span class="font-num">${filtered.nodes.length}</span>)</span>
          <span class="text-[10px] text-on-surface-variant">Click row to inspect or open detail page</span>
        </div>
        <div class="overflow-x-auto max-h-[540px]">
          <table class="w-full text-left text-[12px] whitespace-nowrap">
            <thead class="bg-[#15181e] text-[10px] text-on-surface-variant border-b border-outline uppercase sticky top-0">
              <tr>
                <th class="py-2 px-3">Entity</th>
                <th class="py-2 px-3">Symbol</th>
                <th class="py-2 px-3">Relationship</th>
                <th class="py-2 px-3">Strength / Origin</th>
                <th class="py-2 px-3">Sector</th>
                <th class="py-2 px-3 text-right">Current Price</th>
                <th class="py-2 px-3 text-right">% Change</th>
                <th class="py-2 px-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${filtered.nodes.length === 0
                ? '<tr><td colspan="8" class="py-8 text-center text-on-surface-variant">No connected entities match the active mode or filter.</td></tr>'
                : filtered.nodes.map((n) => {
                  const sel = n.id === selectedId;
                  return `
                    <tr onclick="selectIntelNode('${esc(n.id)}')" class="cursor-pointer transition-colors ${sel ? 'bg-[#1E2936]' : 'hover:bg-[#15181e]'}">
                      <td class="py-2 px-3 font-medium text-white"><span class="inline-flex items-center gap-2">${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: n.symbol, name: n.name, assetType: n.entityType, size: 20 }) : ''}<span>${esc(n.name)}</span></span></td>
                      <td class="py-2 px-3 font-num text-primary">${esc(n.symbol)}</td>
                      <td class="py-2 px-3 text-on-surface-variant">${esc(n.relationshipLabel || n.category)}</td>
                      <td class="py-2 px-3 text-[11px] text-on-surface-variant">${esc(n.strength || n.dataOrigin || 'Sim')}</td>
                      <td class="py-2 px-3 text-on-surface-variant">${esc(n.sector || '--')}</td>
                      <td class="py-2 px-3 font-num text-right text-white">${n.currentPrice !== null && n.currentPrice !== undefined ? fmtINR(n.currentPrice) : '--'}</td>
                      <td class="py-2 px-3 font-num text-right" style="color:${dirColor(n.pctChange)};">${fmtSignedPct(n.pctChange || 0)}</td>
                      <td class="py-2 px-3 text-center">
                        <div class="inline-flex gap-1">
                          ${n.explorable ? `<button type="button" onclick="event.stopPropagation(); exploreIntelStock('${esc(n.symbol)}')" class="px-2 py-0.5 rounded bg-[#161b22] border border-[#303741] text-[#A1A8B0] hover:text-white text-[10px] cursor-pointer">Focus</button>` : ''}
                          ${n.openAction ? `<button type="button" onclick="event.stopPropagation(); ${n.openAction}" class="px-2 py-0.5 rounded bg-[#161b22] border border-[#303741] text-primary text-[10px] cursor-pointer">Open →</button>` : ''}
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderIntelligenceTab(rootStock) {
    if (!rootStock || !global.StockNetworkData) {
      return '<div class="terminal-panel p-6 text-center text-on-surface-variant text-[12px]">Stock intelligence engine unavailable.</div>';
    }

    const ui = ensureIntelState(rootStock.ticker);
    const focusTicker = ui.intelFocusTicker || rootStock.ticker;
    const net = global.StockNetworkData.getNetworkForStock(focusTicker);
    if (!net || !net.center) {
      return `
        <div class="terminal-panel p-8 text-center space-y-2">
          <div class="text-[14px] font-semibold text-white">No Configured Relationship Graph</div>
          <p class="text-[12px] text-on-surface-variant">No network relationships are configured for ${esc(focusTicker)}.</p>
        </div>
      `;
    }

    const filtered = filterNetwork(net, ui);
    const layout = computeClusterLayout(filtered);
    const selectedId = ui.intelSelectedNodeId;
    const selectedNode = selectedId === net.center.id
      ? net.center
      : filtered.nodes.find((n) => n.id === selectedId) || null;
    const perfOn = Boolean(ui.intelPerfOverlay);

    // SVG Edges & Hub Spokes
    const hubLineSvg = layout.hubs.map((hub) => {
      const dim = selectedId && selectedId !== net.center.id && !filtered.nodes.some((n) => n.id === selectedId && n.hubId === hub.id);
      return `<line x1="${CX}" y1="${CY}" x2="${hub.x}" y2="${hub.y}" stroke="${hub.color}" stroke-width="1.2" opacity="${dim ? '0.16' : '0.7'}"/>`;
    }).join('');

    const nodeEdgesSvg = layout.placedNodes.map((n) => {
      const hub = layout.hubs.find((h) => h.id === n.hubId);
      const sx = hub ? hub.x : CX;
      const sy = hub ? hub.y : CY;
      const st = EDGE_STYLE[n.displayCategory || n.category] || EDGE_STYLE.RELATED;
      const isHighlight = selectedId && (selectedId === n.id || selectedId === net.center.id);
      const dim = selectedId && !isHighlight;
      return `
        <line x1="${sx}" y1="${sy}" x2="${n.x}" y2="${n.y}"
          class="sig-edge ${dim ? 'sig-edge-dim' : ''}"
          stroke="${n.eventExposed && ui.intelMode === 'events' ? '#C59A5B' : st.stroke}"
          stroke-width="${isHighlight ? '1.8' : '1.0'}"
          ${st.dash ? `stroke-dasharray="${st.dash}"` : ''}/>
      `;
    }).join('');

    const hubsSvg = layout.hubs.map((hub) => `
      <g>
        <circle cx="${hub.x}" cy="${hub.y}" r="4.5" fill="#161b22" stroke="${hub.color}" stroke-width="1.4"/>
        <rect x="${hub.x - 52}" y="${hub.y - 22}" width="104" height="14" rx="2" fill="#0e1217" stroke="#252c36" stroke-width="0.8"/>
        <text x="${hub.x}" y="${hub.y - 12.5}" text-anchor="middle" fill="#A1A8B0" font-family="'Inter', sans-serif" font-size="9">${esc(hub.label)}</text>
      </g>
    `).join('');

    // Central Company Node Card
    const cp = layout.centerPos;
    const c = net.center;
    const cBg = perfOn ? (c.pctChange > 0.005 ? '#122219' : c.pctChange < -0.005 ? '#261417' : '#161b22') : '#161b22';
    const centerMeta = global.AssetLogos ? global.AssetLogos.resolveAssetLogoMeta({ symbol: c.symbol, name: c.name, assetType: 'STOCK' }) : null;
    const centerHasImg = Boolean(centerMeta && centerMeta.src);
    const centerTextX = cp.x - cp.w / 2 + (centerHasImg ? 36 : 12);
    const centerSvg = `
      <g data-node-id="${esc(c.id)}" onclick="handleIntelNodeClick(event, '${esc(c.id)}')" onmouseenter="hoverIntelNode(event, '${esc(c.id)}')" onmouseleave="leaveIntelNode()" class="sig-node">
        <rect x="${cp.x - cp.w / 2}" y="${cp.y - cp.h / 2}" width="${cp.w}" height="${cp.h}" rx="4" fill="${cBg}" stroke="#7298BB" stroke-width="1.8"/>
        ${centerHasImg ? `<defs><clipPath id="sig-clip-center"><circle cx="${cp.x - cp.w / 2 + 20}" cy="${cp.y - 16}" r="10"/></clipPath></defs><image href="${centerMeta.src}" x="${cp.x - cp.w / 2 + 10}" y="${cp.y - 26}" width="20" height="20" clip-path="url(#sig-clip-center)" preserveAspectRatio="xMidYMid slice"/>` : ''}
        <text x="${centerTextX}" y="${cp.y - 22}" fill="#E5E7EB" font-family="'Inter', sans-serif" font-size="13" font-weight="600">${esc(c.name.length > (centerHasImg ? 18 : 22) ? c.name.slice(0, centerHasImg ? 17 : 21) + '…' : c.name)}</text>
        <text x="${centerTextX}" y="${cp.y - 6}" fill="#858E98" font-family="'IBM Plex Mono', monospace" font-size="10">${esc(c.symbol)} · ${esc(c.sector.toUpperCase())}</text>
        <line x1="${cp.x - cp.w / 2 + 10}" y1="${cp.y + 4}" x2="${cp.x + cp.w / 2 - 10}" y2="${cp.y + 4}" stroke="#252c36" stroke-width="1"/>
        <text x="${cp.x - cp.w / 2 + 12}" y="${cp.y + 23}" fill="#F1F3F5" font-family="'IBM Plex Mono', monospace" font-size="14" font-weight="600">${fmtINR(c.currentPrice)}</text>
        <text x="${cp.x + cp.w / 2 - 12}" y="${cp.y + 23}" text-anchor="end" fill="${dirColor(c.pctChange)}" font-family="'IBM Plex Mono', monospace" font-size="12" font-weight="600">${fmtSignedPct(c.pctChange)}</text>
        <text x="${cp.x - cp.w / 2 + 12}" y="${cp.y + 38}" fill="#858E98" font-family="'IBM Plex Mono', monospace" font-size="9">Mkt Cap: ${esc(fmtMarketCap(c.marketCap))}</text>
      </g>
    `;

    // Surrounding Entity Cards
    const nodesSvg = layout.placedNodes.map((n) => {
      const isSel = selectedId === n.id;
      const isDim = (selectedId && !isSel && selectedId !== net.center.id) || (ui.intelSearch && !n.searchMatch);
      const fillCol = perfOn
        ? (n.pctChange > 0.005 ? '#122219' : n.pctChange < -0.005 ? '#261417' : '#12161c')
        : '#12161c';
      const strokeCol = isSel
        ? '#7298BB'
        : n.searchMatch
          ? '#7298BB'
          : n.eventExposed && ui.intelMode === 'events'
            ? '#C59A5B'
            : perfOn
              ? (n.pctChange > 0.005 ? '#486F59' : n.pctChange < -0.005 ? '#854B4B' : '#252c36')
              : '#252c36';

      const pxText = n.currentPrice !== null && n.currentPrice !== undefined
        ? `₹${Number(n.currentPrice).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
        : n.exchange;
      const pctText = fmtSignedPct(n.pctChange || 0);
      const tagText = (n.relationshipLabel || n.category).slice(0, 20);
      const nMeta = global.AssetLogos ? global.AssetLogos.resolveAssetLogoMeta({ symbol: n.symbol, name: n.name, assetType: n.entityType }) : null;
      const hasImg = Boolean(nMeta && nMeta.src);
      const clipId = `sig-clip-${String(n.id).replace(/[^A-Za-z0-9_-]/g, '_')}`;
      const textX = n.x - n.w / 2 + (hasImg ? 26 : 8);
      const maxChars = hasImg ? 16 : 19;

      return `
        <g data-node-id="${esc(n.id)}" onclick="handleIntelNodeClick(event, '${esc(n.id)}')" onmouseenter="hoverIntelNode(event, '${esc(n.id)}')" onmouseleave="leaveIntelNode()" class="sig-node ${isDim ? 'sig-node-dim' : ''}">
          <rect x="${n.x - n.w / 2}" y="${n.y - n.h / 2}" width="${n.w}" height="${n.h}" rx="3" fill="${fillCol}" stroke="${strokeCol}" stroke-width="${isSel || n.searchMatch ? '1.6' : '1'}"/>
          ${hasImg ? `<defs><clipPath id="${clipId}"><circle cx="${n.x - n.w / 2 + 14}" cy="${n.y - 8}" r="7.5"/></clipPath></defs><image href="${nMeta.src}" x="${n.x - n.w / 2 + 6.5}" y="${n.y - 15.5}" width="15" height="15" clip-path="url(#${clipId})" preserveAspectRatio="xMidYMid slice"/>` : ''}
          <text x="${textX}" y="${n.y - 10}" fill="#E5E7EB" font-family="'Inter', sans-serif" font-size="10.5" font-weight="600">${esc(n.name.length > maxChars ? n.name.slice(0, maxChars - 1) + '…' : n.name)}</text>
          <text x="${textX}" y="${n.y + 3}" fill="#858E98" font-family="'IBM Plex Mono', monospace" font-size="9">${esc(n.symbol)} · ${esc(tagText.slice(0, hasImg ? 14 : 20))}</text>
          <text x="${n.x - n.w / 2 + 8}" y="${n.y + 18}" fill="#F1F3F5" font-family="'IBM Plex Mono', monospace" font-size="10">${esc(pxText)}</text>
          <text x="${n.x + n.w / 2 - 8}" y="${n.y + 18}" text-anchor="end" fill="${dirColor(n.pctChange)}" font-family="'IBM Plex Mono', monospace" font-size="10" font-weight="600">${esc(pctText)}</text>
        </g>
      `;
    }).join('');

    const modes = [
      { id: 'network', label: 'Business Network' },
      { id: 'competition', label: 'Competition' },
      { id: 'exposure', label: 'Market Exposure' },
      { id: 'events', label: 'Event Impact' }
    ];

    const filters = [
      { id: 'ALL', label: 'All' },
      { id: 'SUPPLIER', label: 'Suppliers' },
      { id: 'CUSTOMER', label: 'Customers' },
      { id: 'COMPETITOR', label: 'Competitors' },
      { id: 'SECTOR', label: 'Sector' },
      { id: 'INDEX', label: 'Indices / ETFs' },
      { id: 'RELATED', label: 'Related' },
      { id: 'EVENT', label: 'Event Exposure' }
    ];

    const pathCrumbs = (ui.intelPath || [c.symbol]).map((sym, idx) => `
      ${idx > 0 ? '<span class="text-[#626B75]">›</span>' : ''}
      <button type="button" onclick="jumpIntelPath(${idx})" class="hover:text-white cursor-pointer ${idx === ui.intelPath.length - 1 ? 'text-[#E5E7EB] font-semibold' : 'text-[#7298BB]'}">${esc(sym)}</button>
    `).join(' ');

    return `
      <div class="flex flex-col gap-2.5">
        <!-- COMPACT GRAPH TERMINAL TOOLBAR -->
        <div class="terminal-panel px-3 py-2 flex flex-col gap-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2 text-[11px]">
              ${global.BadgeUI ? global.BadgeUI.render({ label: c.symbol, variant: 'neutral', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(c.symbol)}</span>`}
              <span class="text-[#A1A8B0]">Network Path: ${pathCrumbs}</span>
              ${ui.intelPath.length > 1 ? `<button type="button" onclick="resetIntelToRoot()" class="px-2 py-0.5 rounded bg-[#15181e] border border-[#303741] text-[#858E98] hover:text-white text-[10px] cursor-pointer">↩ Reset to ${esc(ui.intelRootTicker || rootStock.ticker)}</button>` : ''}
            </div>

            <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
              <div class="relative">
                <span class="material-symbols-outlined text-[14px] text-[#858E98] absolute left-2 top-1.5 pointer-events-none">search</span>
                <input id="sig-search-input" type="text" value="${esc(ui.intelSearch || '')}" oninput="setIntelSearch(this.value)" placeholder="Highlight node..." class="bg-[#080b10] border border-[#252c36] focus:border-[#587B9D] rounded pl-7 pr-2 py-1 text-[11px] text-white w-40 outline-none"/>
              </div>

              <button type="button" onclick="toggleIntelPerfOverlay()" class="px-2.5 py-1 rounded border text-[11px] cursor-pointer ${perfOn ? 'bg-[#1E2936] border-[#7298BB] text-[#E5E7EB]' : 'bg-[#15181e] border-[#252c36] text-[#A1A8B0] hover:text-white'}">Market Performance</button>

              <div class="flex rounded border border-[#252c36] overflow-hidden">
                <button type="button" onclick="setIntelViewMode('graph')" class="px-2.5 py-1 cursor-pointer ${ui.intelViewMode !== 'list' ? 'bg-[#1E2936] text-white font-medium' : 'bg-[#15181e] text-[#858E98] hover:text-white'}">Graph View</button>
                <button type="button" onclick="setIntelViewMode('list')" class="px-2.5 py-1 cursor-pointer ${ui.intelViewMode === 'list' ? 'bg-[#1E2936] text-white font-medium' : 'bg-[#15181e] text-[#858E98] hover:text-white'}">List View</button>
              </div>

              <button type="button" onclick="zoomIntelGraph(0.15)" class="px-2 py-1 rounded bg-[#15181e] border border-[#252c36] hover:border-[#303741] text-[#E5E7EB] font-num cursor-pointer" title="Zoom In">+</button>
              <button type="button" onclick="zoomIntelGraph(-0.15)" class="px-2 py-1 rounded bg-[#15181e] border border-[#252c36] hover:border-[#303741] text-[#E5E7EB] font-num cursor-pointer" title="Zoom Out">−</button>
              <button type="button" onclick="resetIntelViewport()" class="px-2.5 py-1 rounded bg-[#15181e] border border-[#252c36] hover:border-[#303741] text-[#A1A8B0] hover:text-white cursor-pointer">Focus / Reset</button>
            </div>
          </div>

          <!-- Relationship Mode + Category Filters -->
          <div class="flex flex-wrap items-center justify-between gap-2 border-t border-[#21262d] pt-1.5 text-[10.5px]">
            <div class="flex flex-wrap items-center gap-1">
              <span class="text-[#858E98] mr-1">Mode:</span>
              ${modes.map((m) => `
                <button type="button" onclick="setIntelMode('${m.id}')" class="px-2.5 py-0.5 rounded cursor-pointer ${ui.intelMode === m.id ? 'bg-[#1E2936] border border-[#7298BB] text-[#E5E7EB] font-medium' : 'bg-[#0b0e13] border border-[#252c36] text-[#858E98] hover:text-white'}">${esc(m.label)}</button>
              `).join('')}
            </div>

            <div class="flex flex-wrap items-center gap-1">
              <span class="text-[#858E98] mr-1">Filter:</span>
              ${filters.map((f) => `
                <button type="button" onclick="setIntelFilter('${f.id}')" class="px-2 py-0.5 rounded cursor-pointer ${ui.intelFilter === f.id ? 'bg-[#202A34] text-[#E5E7EB] border border-[#587B9D]' : 'bg-transparent text-[#858E98] hover:text-white border border-transparent'}">${esc(f.label)}</button>
              `).join('')}
            </div>
          </div>
        </div>

        <!-- MAIN WORKSPACE BODY: LARGE GRAPH CANVAS (DEFAULT) OR LIST VIEW -->
        ${ui.intelViewMode === 'list' ? renderListTable(filtered, ui) : `
          <div class="flex flex-col lg:flex-row sig-canvas-shell overflow-hidden min-h-[540px] relative">
            <!-- Large Interactive Network Canvas -->
            <div class="relative flex-1 min-h-[540px] overflow-hidden select-none"
              onmousedown="startIntelPan(event)"
              onmousemove="moveIntelPan(event)"
              onmouseup="endIntelPan()"
              onmouseleave="endIntelPan()">
              ${filtered.nodes.length === 0 ? `
                <div class="absolute inset-0 flex flex-col items-center justify-center p-6 text-center z-10 pointer-events-none">
                  <div class="text-[13px] font-medium text-[#E5E7EB]">No Matching Network Entities</div>
                  <p class="text-[11px] text-[#858E98] mt-1">${ui.intelMode === 'events' ? 'No active published events directly target this stock or its peers right now.' : 'Try selecting "All" filters or switching back to Business Network mode.'}</p>
                </div>
              ` : ''}

              <svg id="sig-network-svg" viewBox="0 0 ${VIEW_W} ${VIEW_H}" class="w-full h-[540px] xl:h-[600px] block">
                <g id="sig-viewport-g" transform="translate(${(CX * (1 - viewTransform.scale) + viewTransform.x).toFixed(1)}, ${(CY * (1 - viewTransform.scale) + viewTransform.y).toFixed(1)}) scale(${viewTransform.scale.toFixed(3)})">
                  ${hubLineSvg}
                  ${nodeEdgesSvg}
                  ${hubsSvg}
                  ${nodesSvg}
                  ${centerSvg}
                </g>
              </svg>

              <!-- Compact Bottom Legend -->
              <div class="absolute bottom-2 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none text-[10px] text-[#858E98]">
                <div class="flex flex-wrap items-center gap-3 bg-[#0e1217]/90 border border-[#252c36] rounded px-2.5 py-1">
                  <span><span class="inline-block w-3 h-0.5 mr-1 align-middle" style="background:${EDGE_STYLE.SUPPLIER.stroke};"></span>Supplier</span>
                  <span><span class="inline-block w-3 h-0.5 mr-1 align-middle" style="background:${EDGE_STYLE.CUSTOMER.stroke};"></span>Customer</span>
                  <span><span class="inline-block w-3 h-0.5 mr-1 align-middle border-t border-dashed" style="border-color:${EDGE_STYLE.COMPETITOR.stroke};"></span>Competitor</span>
                  <span><span class="inline-block w-3 h-0.5 mr-1 align-middle" style="background:${EDGE_STYLE.INDEX.stroke};"></span>Index / ETF</span>
                  <span><span class="inline-block w-3 h-0.5 mr-1 align-middle border-t border-dashed" style="border-color:${EDGE_STYLE.RELATED.stroke};"></span>Related</span>
                </div>
                <span class="bg-[#0e1217]/90 border border-[#252c36] rounded px-2 py-0.5 font-num">${filtered.nodes.length} Connected Entities · Simulation Network</span>
              </div>

              <!-- Hover Tooltip -->
              <div id="sig-hover-tooltip" class="hidden pointer-events-none absolute top-3 left-3 z-30 bg-[#161b22] border border-[#303741] rounded px-3 py-2 text-[11px] min-w-[200px] shadow-lg"></div>
            </div>

            ${renderEntityDetailPanel(selectedNode, filtered, net.center)}
          </div>
        `}
      </div>
    `;
  }

  function applyViewportTransform() {
    const g = document.getElementById('sig-viewport-g');
    if (g) {
      // Keep zoom anchored around SVG center (640, 360) smoothly
      const tx = CX * (1 - viewTransform.scale) + viewTransform.x;
      const ty = CY * (1 - viewTransform.scale) + viewTransform.y;
      g.setAttribute('transform', `translate(${tx.toFixed(1)}, ${ty.toFixed(1)}) scale(${viewTransform.scale.toFixed(3)})`);
    }
  }

  function refreshGraphDomOnly() {
    if (global.StockDetailUI && typeof global.StockDetailUI.renderStockDetailView === 'function') {
      global.StockDetailUI.renderStockDetailView('INTEL_UPDATE');
      applyViewportTransform();
    }
  }

  // =========================================================================
  // GLOBAL GRAPH HANDLERS
  // =========================================================================
  global.openStockIntelligenceGraph = function (ticker) {
    const sym = String(ticker || state.ui.selectedTicker || 'RELIANCE').toUpperCase();
    const st = getStock(sym);
    if (!st) return;
    state.ui.selectedTicker = st.ticker;
    state.ui.intelRootTicker = st.ticker;
    state.ui.intelFocusTicker = st.ticker;
    state.ui.intelPath = [st.ticker];
    state.ui.intelSelectedNodeId = null;
    if (global.StockDetailUI && global.StockDetailUI.detailState) {
      global.StockDetailUI.detailState.activeTab = 'intelligence';
    }
    if (global.navigateTo) {
      global.navigateTo(`stock/${st.ticker}`);
    }
  };

  global.setIntelMode = function (mode) {
    state.ui.intelMode = mode || 'network';
    refreshGraphDomOnly();
  };

  global.setIntelFilter = function (filter) {
    state.ui.intelFilter = filter || 'ALL';
    refreshGraphDomOnly();
  };

  global.setIntelSearch = function (q) {
    state.ui.intelSearch = String(q || '');
    const inpPos = typeof document !== 'undefined' && document.activeElement && document.activeElement.selectionStart;
    refreshGraphDomOnly();
    const inp = document.getElementById('sig-search-input');
    if (inp) {
      inp.focus();
      if (typeof inpPos === 'number') {
        try { inp.setSelectionRange(inpPos, inpPos); } catch (e) {}
      }
    }
  };

  global.toggleIntelPerfOverlay = function () {
    state.ui.intelPerfOverlay = !state.ui.intelPerfOverlay;
    refreshGraphDomOnly();
  };

  global.setIntelViewMode = function (vmMode) {
    state.ui.intelViewMode = vmMode === 'list' ? 'list' : 'graph';
    refreshGraphDomOnly();
  };

  global.zoomIntelGraph = function (delta) {
    viewTransform.scale = Math.max(0.55, Math.min(2.1, Math.round((viewTransform.scale + delta) * 100) / 100));
    applyViewportTransform();
  };

  global.resetIntelViewport = function () {
    viewTransform.x = 0;
    viewTransform.y = 0;
    viewTransform.scale = 1;
    state.ui.intelSelectedNodeId = null;
    refreshGraphDomOnly();
  };

  global.selectIntelNode = function (nodeId) {
    state.ui.intelSelectedNodeId = state.ui.intelSelectedNodeId === nodeId ? null : nodeId;
    refreshGraphDomOnly();
  };

  global.handleIntelNodeClick = function (ev, nodeId) {
    if (ev && ev.stopPropagation) ev.stopPropagation();
    if (dragMoved) return;
    global.selectIntelNode(nodeId);
  };

  global.exploreIntelStock = function (ticker) {
    const sym = String(ticker || '').toUpperCase();
    if (!getStock(sym)) return;
    if (!Array.isArray(state.ui.intelPath)) state.ui.intelPath = [];
    if (state.ui.intelPath[state.ui.intelPath.length - 1] !== sym) {
      state.ui.intelPath.push(sym);
    }
    state.ui.intelFocusTicker = sym;
    state.ui.intelSelectedNodeId = null;
    viewTransform.x = 0;
    viewTransform.y = 0;
    viewTransform.scale = 1;
    refreshGraphDomOnly();
  };

  global.jumpIntelPath = function (idx) {
    const path = state.ui.intelPath || [];
    if (idx < 0 || idx >= path.length) return;
    state.ui.intelPath = path.slice(0, idx + 1);
    state.ui.intelFocusTicker = path[idx];
    state.ui.intelSelectedNodeId = null;
    viewTransform.x = 0;
    viewTransform.y = 0;
    viewTransform.scale = 1;
    refreshGraphDomOnly();
  };

  global.resetIntelToRoot = function () {
    const rootSym = state.ui.intelRootTicker || state.ui.selectedTicker || 'RELIANCE';
    state.ui.intelPath = [rootSym];
    state.ui.intelFocusTicker = rootSym;
    state.ui.intelSelectedNodeId = null;
    viewTransform.x = 0;
    viewTransform.y = 0;
    viewTransform.scale = 1;
    refreshGraphDomOnly();
  };

  global.startIntelPan = function (ev) {
    if (!ev || (ev.button !== undefined && ev.button !== 0)) return;
    isDragging = true;
    dragMoved = false;
    dragStart = { x: ev.clientX || 0, y: ev.clientY || 0, ox: viewTransform.x, oy: viewTransform.y };
  };

  global.moveIntelPan = function (ev) {
    if (!isDragging || !ev) return;
    const dx = (ev.clientX || 0) - dragStart.x;
    const dy = (ev.clientY || 0) - dragStart.y;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragMoved = true;
    viewTransform.x = dragStart.ox + dx;
    viewTransform.y = dragStart.oy + dy;
    applyViewportTransform();
  };

  global.endIntelPan = function () {
    isDragging = false;
  };

  global.hoverIntelNode = function (_ev, nodeId) {
    const tip = document.getElementById('sig-hover-tooltip');
    if (!tip || !global.StockNetworkData) return;
    const focusTicker = state.ui.intelFocusTicker || state.ui.selectedTicker || 'RELIANCE';
    const net = global.StockNetworkData.getNetworkForStock(focusTicker);
    const node = nodeId === net.center.id ? net.center : net.nodes.find((n) => n.id === nodeId);
    if (!node) return;
    tip.classList.remove('hidden');
    tip.innerHTML = `
      <div class="font-semibold text-[#E5E7EB]">${esc(node.name)} <span class="font-num text-[#7298BB]">(${esc(node.symbol)})</span></div>
      <div class="text-[10px] text-[#858E98] mt-0.5">${esc(node.relationshipLabel || node.category)} · ${esc(node.sector || '')}</div>
      <div class="flex items-center justify-between gap-4 font-num mt-1.5 border-t border-[#252c36] pt-1">
        <span class="text-[#F1F3F5]">${node.currentPrice !== null && node.currentPrice !== undefined ? fmtINR(node.currentPrice) : 'Benchmark'}</span>
        <span style="color:${dirColor(node.pctChange)};">${fmtSignedPct(node.pctChange || 0)}</span>
      </div>
    `;
  };

  global.leaveIntelNode = function () {
    const tip = document.getElementById('sig-hover-tooltip');
    if (tip) tip.classList.add('hidden');
  };

  global.StockIntelligenceGraphUI = {
    renderIntelligenceTab,
    applyViewportTransform
  };
})(typeof window !== 'undefined' ? window : globalThis);
