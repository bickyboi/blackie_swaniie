/**
 * Black Swan Terminal - Real Estate Investment Market UI
 * Renders:
 * 1. Real Estate Market landing (Properties interactive map + 36-asset directory | REITs 3-trust marketplace)
 * 2. Individual Property Detail & Trading Page (#view-property-detail)
 * 3. Individual REIT Detail & Trading Page (#view-reit-detail)
 */
(function (global) {
  'use strict';

  const { SIMULATION_CONFIG } = global.MarketData;
  const { esc, fmtINR, fmtSignedINR, fmtSignedPct, fmtCountdown } = global.MarketUtils;
  const { PROPERTY_CATEGORY_META, REAL_ESTATE_NEWS } = global.RealEstateData;
  const { state, round2, getProperty, getAllProperties, getReit, getAllReits, getInstrument } = global.MarketState;
  const { getRealEstateOverviewMetrics, getSecondsUntilNextTick } = global.MarketSimulation;
  const { validateAndPreviewOrder } = global.TradingEngine;
  const { getPortfolioSummary, getHoldingForTicker } = global.PortfolioEngine;
  const { renderCard, resolveTone } = global.CardUI;

  let mainMapWidget = null;
  let miniMapWidget = null;
  let propertyChartInstance = null;
  let reitChartInstance = null;

  const reUiState = {
    chartType: 'area',
    timeframe: '1D',
    mapBasemap: 'dark',
    drawerOpen: false,
    drawerTicker: null
  };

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

  function getCategoryStyle(category) {
    return PROPERTY_CATEGORY_META[category] || PROPERTY_CATEGORY_META.Commercial;
  }

  function getFilteredAndSortedProperties() {
    let list = getAllProperties();
    const cat = state.ui.propertyCategory || 'All';
    const city = state.ui.propertyCity || 'All';
    const search = (state.ui.propertySearch || '').trim().toLowerCase();
    const sortBy = state.ui.propertySort || 'default';

    if (cat !== 'All') {
      list = list.filter((p) => p.category === cat);
    }
    if (city !== 'All') {
      list = list.filter((p) => p.city === city);
    }
    if (search) {
      list = list.filter((p) =>
        p.id.toLowerCase().includes(search) ||
        p.name.toLowerCase().includes(search) ||
        p.city.toLowerCase().includes(search) ||
        p.locality.toLowerCase().includes(search) ||
        p.category.toLowerCase().includes(search)
      );
    }

    if (sortBy === 'price-desc') {
      list = [...list].sort((a, b) => b.currentPrice - a.currentPrice);
    } else if (sortBy === 'price-asc') {
      list = [...list].sort((a, b) => a.currentPrice - b.currentPrice);
    } else if (sortBy === 'yield-desc') {
      list = [...list].sort((a, b) => b.netYieldPct - a.netYieldPct);
    } else if (sortBy === 'gainers') {
      list = [...list].sort((a, b) => b.pctChange - a.pctChange);
    } else if (sortBy === 'occupancy') {
      list = [...list].sort((a, b) => b.occupancyRate - a.occupancyRate);
    }

    return list;
  }

  function renderStatReturnText(pct) {
    const cls = pct > 0 ? 'text-tertiary' : pct < 0 ? 'text-error' : 'text-white';
    return `<span class="font-num ${cls}">${fmtSignedPct(pct)}</span>`;
  }

  function renderRealEstateMarketSection() {
    const metrics = getRealEstateOverviewMetrics();
    const summary = getPortfolioSummary();
    const secLeft = getSecondsUntilNextTick();
    const activeTab = state.ui.realEstateTab || 'properties';
    const filteredProps = getFilteredAndSortedProperties();
    const allProps = getAllProperties();
    const allCities = ['All', ...Array.from(new Set(allProps.map((p) => p.city)))];

    let selectedProp = getProperty(state.ui.selectedProperty);
    if (!selectedProp || !filteredProps.some((p) => p.id === selectedProp.id)) {
      selectedProp = filteredProps[0] || allProps[0] || null;
      if (selectedProp) state.ui.selectedProperty = selectedProp.id;
    }

    const headerHtml = `
      <div class="terminal-panel p-4 mb-3">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <h2 class="text-[18px] font-bold text-white tracking-tight">Maharashtra Real Estate Investment Market</h2>
              ${global.BadgeUI ? global.BadgeUI.render({ labelHtml: 'Live · <span class="font-num">36</span> Properties + <span class="font-num">3</span> REITs', variant: 'success', size: 'xs', dot: true }) : '<span class="bs-badge bs-badge--xs bs-badge--success">Live · <span class="font-num">36</span> Properties + <span class="font-num">3</span> REITs</span>'}
            </div>
            <p class="text-[12px] text-on-surface-variant mt-0.5">
              Trade fractional Maharashtra residential, commercial &amp; industrial assets on an interactive state map, or invest in <span class="font-num">3</span> income-distributing REITs.
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-4 text-[11px]">
            <div>
              <div class="text-on-surface-variant text-[10px]">SIM REALTY INDEX</div>
              <div class="text-white font-bold text-[14px]"><span class="font-num">${metrics.indexValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span> ${renderStatReturnText(metrics.indexPctChange)}</div>
            </div>
            <div>
              <div class="text-on-surface-variant text-[10px]">RE VALUE / INCOME</div>
              <div class="text-primary font-bold text-[14px]"><span class="font-num">${fmtINR(summary.realEstateMarketValue, 0)}</span> <span class="text-tertiary text-[11px]">(<span class="font-num">+${fmtINR(summary.totalIncomeEarned, 0)}</span> rent/dist)</span></div>
            </div>
            <div>
              <div class="text-on-surface-variant text-[10px]">FREE CASH BALANCE</div>
              <div class="text-white font-num font-bold text-[14px]">${fmtINR(summary.freeCash)}</div>
            </div>
            <div>
              <div class="text-on-surface-variant text-[10px]">NEXT TICK</div>
              <div class="sim-tick-countdown font-num text-secondary font-bold text-[14px]">${fmtCountdown(secLeft)}</div>
            </div>
          </div>
        </div>

        <!-- Compact Simulation Performance Indices -->
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 mt-3 pt-3 border-t border-outline">
          ${renderCard({
            variant: 'terminal',
            tone: metrics.risingProperties >= metrics.fallingProperties ? 'positive' : 'negative',
            label: 'PROPERTIES RISING / FALLING',
            numeric: false,
            valueHtml: `<span class="text-[#6ec498] font-num">${metrics.risingProperties} ▲</span><span class="text-on-surface-variant mx-1">/</span><span class="text-[#df838d] font-num">${metrics.fallingProperties} ▼</span>`
          })}
          ${renderCard({ variant: 'perf', layout: 'standard', tone: resolveTone(metrics.residentialReturn), labelHtml: 'RESIDENTIAL (<span class="font-num">12</span>)', value: fmtSignedPct(metrics.residentialReturn), valueSizeClass: 'text-[14.5px] font-bold' })}
          ${renderCard({ variant: 'perf', layout: 'standard', tone: resolveTone(metrics.commercialReturn), labelHtml: 'COMMERCIAL (<span class="font-num">12</span>)', value: fmtSignedPct(metrics.commercialReturn), valueSizeClass: 'text-[14.5px] font-bold' })}
          ${renderCard({ variant: 'perf', layout: 'standard', tone: resolveTone(metrics.industrialReturn), labelHtml: 'INDUSTRIAL (<span class="font-num">12</span>)', value: fmtSignedPct(metrics.industrialReturn), valueSizeClass: 'text-[14.5px] font-bold' })}
          ${renderCard({ variant: 'perf', layout: 'standard', tone: resolveTone(metrics.reitAvgReturn), labelHtml: 'REITS AVG (<span class="font-num">3</span>)', value: fmtSignedPct(metrics.reitAvgReturn), valueSizeClass: 'text-[14.5px] font-bold' })}
          ${renderCard({ variant: 'terminal', tone: 'cyan', label: 'AVG OCCUPANCY / RATE', value: `${metrics.avgOccupancyPct}% • ${(state.interestRatePct || 6.5).toFixed(2)}%` })}
        </div>

        <!-- Two Distinct Market Sections Tabs -->
        <div class="flex items-center justify-between flex-wrap gap-2 mt-3 pt-3 border-t border-outline">
          <div class="flex items-center gap-2">
            <button data-re-tab="properties" onclick="setRealEstateTab('properties')" class="px-4 py-2 rounded border font-semibold text-[12px] cursor-pointer transition-colors ${activeTab === 'properties' ? 'bg-[#192f37] border-[#4b8a98] text-[#dff2f6]' : 'bg-[#060708] text-on-surface-variant border-outline hover:text-white'}">
              PROPERTIES MAP (<span class="font-num">36</span>)
            </button>
            <button data-re-tab="reits" onclick="setRealEstateTab('reits')" class="px-4 py-2 rounded border font-semibold text-[12px] cursor-pointer transition-colors ${activeTab === 'reits' ? 'bg-[#192f37] border-[#4b8a98] text-[#dff2f6]' : 'bg-[#060708] text-on-surface-variant border-outline hover:text-white'}">
              REITs MARKETPLACE (<span class="font-num">3</span>)
            </button>
          </div>
          <div class="text-[11px] text-on-surface-variant">
            ${activeTab === 'properties'
              ? 'Fee: <span class="text-white"><span class="font-num">0.1%</span> Buy</span> • <span class="text-secondary font-bold"><span class="font-num">0.1% + 2.0%</span> Exit Fee on Sell</span> • Net rent credited per cycle'
              : 'REITs trade separately off-map • Fee: <span class="text-tertiary font-bold"><span class="font-num">0.1%</span> Buy/Sell (NO <span class="font-num">2%</span> Exit Fee)</span> • Periodic distributions'}
          </div>
        </div>
      </div>
    `;

    const tabContent = activeTab === 'reits'
      ? renderReitsMarketplaceSection()
      : renderPropertiesMapSection(filteredProps, selectedProp, allCities);

    return headerHtml + tabContent + renderRealEstateNewsPanel();
  }

  function mountMainMapIfPresent() {
    const activeTab = state.ui.realEstateTab || 'properties';
    if (activeTab === 'reits') {
      getAllReits().forEach((r) => {
        if (global.MiniSparklineChart) {
          new global.MiniSparklineChart(`reit-spark-${r.id}`, { ticker: r.id });
        }
      });
      return;
    }
    const filteredProps = getFilteredAndSortedProperties();
    const selectedProp = getProperty(state.ui.selectedProperty) || filteredProps[0] || null;
    mountOrUpdateMainMap(filteredProps, selectedProp ? selectedProp.id : null);
  }

  function renderPropertiesMapSection(filteredProps, selectedProp, allCities) {
    const activeCat = state.ui.propertyCategory || 'All';
    const activeCity = state.ui.propertyCity || 'All';
    const sortBy = state.ui.propertySort || 'default';
    const searchVal = state.ui.propertySearch || '';

    const catButtons = [
      { key: 'All', label: 'All (36)', dot: '#00e5ff' },
      { key: 'Residential', label: 'Residential (12)', dot: '#3b82f6' },
      { key: 'Commercial', label: 'Commercial (12)', dot: '#a855f7' },
      { key: 'Industrial', label: 'Industrial & Logistics (12)', dot: '#ff9800' }
    ].map((c) => {
      const isAct = activeCat === c.key;
      return `<button data-re-cat="${c.key}" onclick="setPropertyCategory('${c.key}')" class="px-3 py-1.5 rounded text-[11px] font-bold flex items-center gap-1.5 cursor-pointer border ${isAct ? 'bg-[#17202b] text-white border-primary' : 'bg-[#060708] text-on-surface-variant border-outline hover:text-white'}"><span class="w-2 h-2 rounded-full inline-block" style="background:${c.dot};"></span>${esc(c.label)}</button>`;
    }).join('');

    const infoPanelHtml = selectedProp ? renderSelectedPropertyInfoPanel(selectedProp) : `
      <div class="terminal-panel p-6 flex items-center justify-center text-on-surface-variant text-[12px]">
        No matching property selected. Clear filters to inspect Maharashtra assets.
      </div>
    `;

    return `
      <!-- Filter & Search Controls -->
      <div class="terminal-panel p-3 mb-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div class="flex items-center flex-wrap gap-1.5">${catButtons}</div>
        <div class="flex flex-wrap items-center gap-2">
          <select id="re-city-filter" onchange="setPropertyCity(this.value)" class="bg-[#060708] border border-outline rounded px-2.5 py-1.5 text-[11px] text-white outline-none">
            ${allCities.map((city) => `<option value="${esc(city)}" ${activeCity === city ? 'selected' : ''}>${city === 'All' ? 'All Cities (MH)' : esc(city)}</option>`).join('')}
          </select>
          <select id="re-sort-select" onchange="setPropertySort(this.value)" class="bg-[#060708] border border-outline rounded px-2.5 py-1.5 text-[11px] text-white outline-none">
            <option value="default" ${sortBy === 'default' ? 'selected' : ''}>Sort: Default</option>
            <option value="price-desc" ${sortBy === 'price-desc' ? 'selected' : ''}>Price: High → Low</option>
            <option value="price-asc" ${sortBy === 'price-asc' ? 'selected' : ''}>Price: Low → High</option>
            <option value="yield-desc" ${sortBy === 'yield-desc' ? 'selected' : ''}>Net Yield: High → Low</option>
            <option value="gainers" ${sortBy === 'gainers' ? 'selected' : ''}>Top Gainers (%)</option>
            <option value="occupancy" ${sortBy === 'occupancy' ? 'selected' : ''}>Occupancy: High → Low</option>
          </select>
          <input id="re-search-input" type="text" value="${esc(searchVal)}" oninput="setPropertySearch(this.value)" placeholder="Search ID, locality, city..." class="bg-[#060708] border border-outline focus:border-primary rounded px-3 py-1.5 text-[11px] text-white w-52 outline-none"/>
        </div>
      </div>

      <!-- 67% Map / 33% Selected Property Panel -->
      <div class="grid grid-cols-1 xl:grid-cols-12 gap-3 mb-3">
        <div class="xl:col-span-8 terminal-panel flex flex-col overflow-hidden">
          <div class="panel-header justify-between flex-wrap gap-2">
            <div class="flex items-center gap-2">
              <span class="text-primary text-[11px] font-bold">INTERACTIVE MAHARASHTRA PROPERTY MAP</span>
              ${global.BadgeUI ? global.BadgeUI.render({ id: 're-map-mode-badge', labelHtml: `Showing <span class="font-num">${filteredProps.length}</span> of <span class="font-num">36</span> Assets`, variant: 'neutral', size: 'xs' }) : `<span id="re-map-mode-badge" class="bs-badge bs-badge--xs bs-badge--neutral">Showing <span class="font-num">${filteredProps.length}</span> of <span class="font-num">36</span> Assets</span>`}
            </div>
            <div class="flex items-center flex-wrap gap-1.5">
              <div class="flex items-center bg-[#060708] border border-outline rounded p-0.5 mr-1">
                ${['dark', 'streets', 'satellite'].map((bm) => `
                  <button onclick="setReBasemap('${bm}')" class="px-2 py-0.5 rounded text-[10px] uppercase cursor-pointer ${reUiState.mapBasemap === bm ? 'bg-[#192f37] text-[#dff2f6] font-semibold' : 'text-on-surface-variant hover:text-white'}">${bm}</button>
                `).join('')}
              </div>
              <button onclick="zoomReMap(1)" title="Zoom In" class="px-2 py-1 bg-[#060708] hover:border-primary border border-outline rounded text-[11px] font-num text-white cursor-pointer">+</button>
              <button onclick="zoomReMap(-1)" title="Zoom Out" class="px-2 py-1 bg-[#060708] hover:border-primary border border-outline rounded text-[11px] font-num text-white cursor-pointer">−</button>
              <button onclick="fitReMapMaharashtra()" class="px-2.5 py-1 bg-[#060708] hover:border-primary border border-outline rounded text-[10px] text-primary cursor-pointer">FIT MAHARASHTRA</button>
              <button onclick="focusSelectedPropertyOnMap()" class="px-2.5 py-1 bg-[#060708] hover:border-primary border border-outline rounded text-[10px] text-white cursor-pointer">CENTER SELECTED</button>
            </div>
          </div>
          <!-- Quick City Hub Fly-To Bar -->
          <div class="px-3 py-1.5 border-b border-outline bg-[#080b10] flex items-center gap-1.5 overflow-x-auto no-scrollbar text-[10px]">
            <span class="text-on-surface-variant shrink-0 mr-1">JUMP HUB:</span>
            <button onclick="fitReMapMaharashtra()" class="px-2 py-0.5 rounded bg-[#141921] hover:border-primary border border-outline text-primary font-bold shrink-0 cursor-pointer">ALL MH</button>
            <button onclick="flyReMapHub(72.91, 19.12, 10.6)" class="px-2 py-0.5 rounded bg-[#060708] hover:border-primary border border-outline text-white shrink-0 cursor-pointer">Mumbai / MMR</button>
            <button onclick="flyReMapHub(72.978, 19.22, 11.4)" class="px-2 py-0.5 rounded bg-[#060708] hover:border-primary border border-outline text-white shrink-0 cursor-pointer">Thane &amp; Bhiwandi</button>
            <button onclick="flyReMapHub(73.03, 19.07, 11.2)" class="px-2 py-0.5 rounded bg-[#060708] hover:border-primary border border-outline text-white shrink-0 cursor-pointer">Navi Mumbai</button>
            <button onclick="flyReMapHub(73.85, 18.61, 10.6)" class="px-2 py-0.5 rounded bg-[#060708] hover:border-primary border border-outline text-white shrink-0 cursor-pointer">Pune Corridor</button>
            <button onclick="flyReMapHub(73.76, 19.99, 11.8)" class="px-2 py-0.5 rounded bg-[#060708] hover:border-primary border border-outline text-white shrink-0 cursor-pointer">Nashik</button>
            <button onclick="flyReMapHub(79.05, 21.08, 10.8)" class="px-2 py-0.5 rounded bg-[#060708] hover:border-primary border border-outline text-white shrink-0 cursor-pointer">Nagpur</button>
            <button onclick="flyReMapHub(75.24, 19.84, 11.5)" class="px-2 py-0.5 rounded bg-[#060708] hover:border-primary border border-outline text-white shrink-0 cursor-pointer">Sambhajinagar</button>
            <button onclick="flyReMapHub(74.24, 16.70, 12.0)" class="px-2 py-0.5 rounded bg-[#060708] hover:border-primary border border-outline text-white shrink-0 cursor-pointer">Kolhapur</button>
          </div>
          <div id="re-maharashtra-map" class="relative w-full bg-[#070a0f]" style="width:100%;height:500px;min-height:460px;">
            <div class="mh-map-canvas w-full h-full" style="width:100%;height:100%;position:relative;"></div>
          </div>
          <div class="px-3 py-2 border-t border-outline bg-[#080a0e] flex flex-wrap items-center justify-between gap-2 text-[10px] text-on-surface-variant">
            <div class="flex items-center flex-wrap gap-3.5">
              <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full inline-block" style="background:#3b82f6;"></span>Residential</span>
              <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full inline-block" style="background:#a855f7;"></span>Commercial</span>
              <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full inline-block" style="background:#ff9800;"></span>Industrial &amp; Logistics</span>
              <span class="flex items-center gap-1.5"><span class="w-4 h-0.5 inline-block" style="border-top:2px dashed #ff9800;"></span>Expressways &amp; MIDC Corridors</span>
            </div>
            <span>Hover pin for yield &amp; price • Click cluster to expand • Click pin to inspect</span>
          </div>
        </div>

        <div id="re-selected-property-panel" class="xl:col-span-4">
          ${infoPanelHtml}
        </div>
      </div>

      <!-- Full 36-Property Directory Showcase (Cards | Table) -->
      <div class="terminal-panel overflow-hidden mb-3">
        <div class="panel-header justify-between flex-wrap gap-2 h-auto py-2">
          <span>MAHARASHTRA PROPERTY DIRECTORY (<span class="font-num">${filteredProps.length}</span> ASSETS)</span>
          <div class="flex items-center gap-2.5">
            <span class="text-[10px] text-on-surface-variant hidden sm:inline">Click asset card to inspect or open detail terminal</span>
            ${global.CardUI && global.CardUI.renderViewModeToggle ? global.CardUI.renderViewModeToggle(state.ui.reViewMode || 'cards', 'setRealEstateViewMode') : ''}
          </div>
        </div>
        ${(state.ui.reViewMode || 'cards') === 'cards' ? `
          <div class="p-3">
            ${filteredProps.length === 0 ? `
              <div class="py-10 text-center text-on-surface-variant text-[12px]">No matching Maharashtra properties.</div>
            ` : `
              <div class="bs-entity-grid">
                ${filteredProps.map((p) => {
                  const catMeta = getCategoryStyle(p.category);
                  const holding = getHoldingForTicker(p.id);
                  const ownedArea = holding ? holding.quantity : 0;
                  const up = p.pctChange >= 0;
                  const chgCls = up ? 'text-[#6ec498]' : 'text-[#df838d]';
                  const catBadge = global.BadgeUI
                    ? global.BadgeUI.render({ label: catMeta.label, variant: p.category === 'COMMERCIAL' ? 'info' : p.category === 'INDUSTRIAL' ? 'warning' : 'success', size: 'xs' })
                    : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(catMeta.label)}</span>`;
                  return global.CardUI && global.CardUI.renderEntityCard ? global.CardUI.renderEntityCard({
                    assetType: 'REAL_ESTATE',
                    logoAssetType: 'PROPERTY',
                    symbol: p.id,
                    name: p.name,
                    category: p.category,
                    history: p.history,
                    selected: selectedProp && selectedProp.id === p.id,
                    onclick: `openAssetDetail('${p.id}')`,
                    idTagHtml: `<span class="text-[11px] font-num font-medium text-[#8b9aa8]">${esc(p.id)}</span>`,
                    categoryBadgeHtml: catBadge,
                    topRightHtml: ownedArea > 0 ? `<span class="bs-badge bs-badge--xs bs-badge--success font-num">${ownedArea} sf</span>` : '',
                    subtitle: `${p.locality}, ${p.city} · Built ${p.yearBuilt}`,
                    price: fmtINR(p.currentPrice),
                    unit: '/ sq.ft.',
                    changeHtml: `${up ? '▲' : '▼'} ${fmtSignedPct(p.pctChange)}`,
                    metrics: [
                      { label: 'Net Yield', value: `${p.netYieldPct.toFixed(2)}% p.a.`, tone: 'positive' },
                      { label: 'Occupancy', value: `${(p.occupancyRate * 100).toFixed(0)}%` },
                      { label: 'Rent / sf', value: fmtINR(p.monthlyRentPerSqFt) },
                      { label: 'Liquidity', value: p.liquidity }
                    ],
                    ctaLabel: 'Property Terminal',
                    footerRightHtml: `<button type="button" onclick="event.stopPropagation(); selectPropertyFromDirectory('${p.id}')" class="px-2.5 py-1 rounded bg-[#0b0f14]/85 backdrop-blur-sm border border-white/15 hover:border-[#6bc4d2]/50 text-[#dbe3ec] text-[10px] font-medium cursor-pointer">Focus Map</button>`
                  }) : '';
                }).join('')}
              </div>
            `}
          </div>
        ` : `
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-[12px]">
            <thead class="bg-[#090b0e] text-on-surface-variant text-[10px] uppercase border-b border-outline">
              <tr>
                <th class="py-2.5 px-3">ID &amp; Property</th>
                <th class="py-2.5 px-3">Category</th>
                <th class="py-2.5 px-3">Location</th>
                <th class="py-2.5 px-3 text-right">Price / sq. ft.</th>
                <th class="py-2.5 px-3 text-right">Change</th>
                <th class="py-2.5 px-3 text-right">Net Rent / Yield</th>
                <th class="py-2.5 px-3 text-right">Occupancy</th>
                <th class="py-2.5 px-3 text-right">Owned / Action</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${filteredProps.map((p) => renderPropertyDirectoryRow(p, selectedProp && selectedProp.id === p.id)).join('')}
            </tbody>
          </table>
        </div>
        `}
      </div>
    `;
  }

  function renderSelectedPropertyInfoPanel(prop) {
    const catMeta = getCategoryStyle(prop.category);
    const holding = getHoldingForTicker(prop.id);
    const ownedArea = holding ? holding.quantity : 0;
    const netMonthlyRentPerSqFt = Math.max(0, round2(prop.monthlyRentPerSqFt * prop.occupancyRate - prop.maintenancePerSqFt));
    const up = prop.pctChange >= 0;

    return `
      <div class="terminal-panel p-4 flex flex-col gap-3 h-full justify-between">
        <div>
          <div class="rounded overflow-hidden border border-white/10 mb-3 bg-[#060708] relative">
            <img src="${global.EntityVisuals ? global.EntityVisuals.resolvePhotoMeta({ assetType: 'REAL_ESTATE', symbol: prop.id, category: prop.category }).url : prop.imageSvg}" alt="${esc(prop.name)}" class="w-full h-32 object-cover" onerror="this.src='${prop.imageSvg}'"/>
          </div>
          <div class="flex items-start justify-between gap-2">
            <div>
              <div class="flex items-center gap-1.5 flex-wrap">
                ${global.BadgeUI ? global.BadgeUI.render({ labelHtml: `<span class="font-num">${esc(prop.id)}</span> · ${esc(catMeta.label)}`, variant: prop.category === 'COMMERCIAL' ? 'info' : prop.category === 'INDUSTRIAL' ? 'warning' : 'success', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--info"><span class="font-num">${esc(prop.id)}</span> · ${esc(catMeta.label)}</span>`}
                ${prop.frozen ? (global.BadgeUI ? global.BadgeUI.render({ label: 'Suspended', variant: 'error', size: 'xs', icon: 'cancel' }) : '<span class="bs-badge bs-badge--xs bs-badge--error">Suspended</span>') : ''}
              </div>
              <h3 class="text-[16px] font-bold text-white mt-1.5 leading-snug">${esc(prop.name)}</h3>
              <div class="text-[11px] text-on-surface-variant">${esc(prop.locality)}, ${esc(prop.city)} (<span class="font-num">${prop.lat.toFixed(4)}°N, ${prop.lng.toFixed(4)}°E</span>)</div>
            </div>
          </div>

          <div class="mt-3 p-3 rounded bg-[#060708] border border-outline flex items-baseline justify-between">
            <div>
              <div class="text-[10px] text-on-surface-variant">SIMULATION PRICE</div>
              <div class="text-[22px] font-extrabold text-white"><span class="font-num">${fmtINR(prop.currentPrice)}</span> <span class="text-[11px] font-normal text-on-surface-variant">/ sq. ft.</span></div>
            </div>
            <div class="text-right font-num">
              <div class="text-[12px] font-bold ${up ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(prop.absChange)}</div>
              <div class="text-[11px] font-bold ${up ? 'text-tertiary' : 'text-error'}">(${fmtSignedPct(prop.pctChange)})</div>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-2 mt-3 text-[11px]">
            <div class="p-2 rounded bg-[#060708] border border-outline">
              <div class="text-on-surface-variant text-[10px]">GROSS / NET RENT</div>
              <div class="text-white font-num font-bold">${fmtINR(prop.monthlyRentPerSqFt)} / <span class="text-tertiary">${fmtINR(netMonthlyRentPerSqFt)}</span></div>
            </div>
            <div class="p-2 rounded bg-[#060708] border border-outline">
              <div class="text-on-surface-variant text-[10px]">OCCUPANCY / NET YIELD</div>
              <div class="text-white font-bold"><span class="font-num">${(prop.occupancyRate * 100).toFixed(0)}%</span> • <span class="text-primary font-num">${prop.netYieldPct.toFixed(2)}%</span> p.a.</div>
            </div>
            <div class="p-2 rounded bg-[#060708] border border-outline">
              <div class="text-on-surface-variant text-[10px]">AVAIL. AREA / LIQUIDITY</div>
              <div class="text-white font-bold"><span class="font-num">${prop.availableAreaSqFt.toLocaleString('en-IN')}</span> sq.ft • ${esc(prop.liquidity)}</div>
            </div>
            <div class="p-2 rounded bg-[#060708] border border-outline">
              <div class="text-on-surface-variant text-[10px]">MY HOLDING</div>
              <div class="font-bold ${ownedArea > 0 ? 'text-primary' : 'text-on-surface-variant'}">${ownedArea > 0 ? `<span class="font-num">${ownedArea}</span> sq. ft. (<span class="font-num">${fmtINR(holding.marketValue, 0)}</span>)` : '<span class="font-num">0</span> sq. ft.'}</div>
            </div>
          </div>
        </div>

        <div class="pt-3 border-t border-outline space-y-2">
          <button onclick="openAssetDetail('${prop.id}')" class="bs-btn-accent w-full py-2.5">
            OPEN PROPERTY DETAIL &amp; ANALYTICS →
          </button>
          <div class="grid grid-cols-2 gap-2">
            <button onclick="openPropertyTrade('${prop.id}', 'BUY')" class="py-2 rounded bg-tertiary/15 hover:bg-tertiary/25 text-tertiary border border-tertiary/50 font-bold text-[11px] cursor-pointer">
              BUY SQ. FT.
            </button>
            <button onclick="openPropertyTrade('${prop.id}', 'SELL')" ${ownedArea <= 0 ? 'disabled' : ''} class="py-2 rounded bg-error/15 hover:bg-error/25 text-error border border-error/50 font-bold text-[11px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
              SELL (<span class="font-num">2%</span> EXIT FEE)
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function renderPropertyDirectoryRow(p, isSelected) {
    const catMeta = getCategoryStyle(p.category);
    const holding = getHoldingForTicker(p.id);
    const ownedArea = holding ? holding.quantity : 0;
    const up = p.pctChange >= 0;

    return `
      <tr onclick="selectPropertyFromDirectory('${p.id}')" class="cursor-pointer transition-colors ${isSelected ? 'bg-[#121c26]' : 'hover:bg-[#11151b]'}">
        <td class="py-2.5 px-3">
          <div class="font-bold text-white inline-flex items-center gap-2">${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: p.id, name: p.name, assetType: 'PROPERTY', size: 22, src: p.imageSvg }) : ''}<span><span class="font-num">${esc(p.id)}</span> <span class="text-on-surface-variant font-normal">· ${esc(p.shortName)}</span></span></div>
        </td>
        <td class="py-2.5 px-3">
          ${global.BadgeUI ? global.BadgeUI.render({ label: p.category, variant: p.category === 'COMMERCIAL' ? 'info' : p.category === 'INDUSTRIAL' ? 'warning' : 'success', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(p.category)}</span>`}
        </td>
        <td class="py-2.5 px-3 text-on-surface-variant">${esc(p.locality)}, ${esc(p.city)}</td>
        <td class="py-2.5 px-3 text-right font-num text-white font-bold">${fmtINR(p.currentPrice)}</td>
        <td class="py-2.5 px-3 text-right font-num font-bold ${up ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(p.pctChange)}</td>
        <td class="py-2.5 px-3 text-right font-num text-white">${fmtINR(p.monthlyRentPerSqFt)} <span class="text-primary">(${p.netYieldPct.toFixed(1)}%)</span></td>
        <td class="py-2.5 px-3 text-right font-num text-white">${(p.occupancyRate * 100).toFixed(0)}%</td>
        <td class="py-2.5 px-3 text-right">
          <div class="flex items-center justify-end gap-1.5">
            ${ownedArea > 0 ? `<span class="text-[10px] text-primary font-bold mr-1"><span class="font-num">${ownedArea}</span> sf</span>` : ''}
            <button onclick="event.stopPropagation(); openAssetDetail('${p.id}')" class="px-2.5 py-1 rounded bg-[#15181e] hover:border-primary border border-outline text-primary text-[10px] font-bold cursor-pointer">DETAIL &amp; TRADE</button>
          </div>
        </td>
      </tr>
    `;
  }

  function renderReitsMarketplaceSection() {
    const reits = getAllReits();
    const cardsHtml = reits.map((r) => renderReitCard(r)).join('');

    setTimeout(() => {
      reits.forEach((r) => {
        if (global.MiniSparklineChart) {
          new global.MiniSparklineChart(`reit-spark-${r.id}`, { ticker: r.id });
        }
      });
    }, 15);

    return `
      <div class="terminal-panel p-4 mb-3">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-2 pb-3 mb-3 border-b border-outline">
          <div>
            <h3 class="text-[15px] font-bold text-white">Maharashtra Real Estate Investment Trusts (REITs)</h3>
            <p class="text-[11px] text-on-surface-variant">Diversified pooled real estate trusts. NAV tracks underlying Maharashtra property valuations in real time with periodic cash distributions and 0% exit fee.</p>
          </div>
          ${global.BadgeUI ? global.BadgeUI.render({ labelHtml: 'Liquid Units · <span class="font-num">0.1%</span> Fee Only', variant: 'success', size: 'xs', icon: 'check_circle' }) : '<span class="bs-badge bs-badge--xs bs-badge--success">Liquid Units · <span class="font-num">0.1%</span> Fee Only</span>'}
        </div>

        <div class="bs-entity-grid">
          ${cardsHtml}
        </div>
      </div>
    `;
  }

  function renderReitCard(reit) {
    const holding = getHoldingForTicker(reit.id);
    const ownedUnits = holding ? holding.quantity : 0;
    const up = reit.pctChange >= 0;
    const premSign = reit.premiumDiscountPct >= 0 ? '+' : '';
    const topAssets = (reit.holdingsComposition || []).slice(0, 3).map((c) => `${c.propertyId} (${c.weightPct}%)`).join(' · ');

    return global.CardUI && global.CardUI.renderEntityCard
      ? global.CardUI.renderEntityCard({
          assetType: 'REIT',
          logoAssetType: 'REIT',
          symbol: reit.id,
          name: reit.name,
          category: reit.reitCategory || 'REIT',
          history: reit.history,
          onclick: `openAssetDetail('${reit.id}')`,
          idTagHtml: `<span class="text-[11px] font-num font-medium text-[#8b9aa8]">${esc(reit.id)}</span>`,
          topRightHtml: ownedUnits > 0 ? `<span class="bs-badge bs-badge--xs bs-badge--success font-num">${ownedUnits} Units</span>` : '',
          subtitle: topAssets || reit.description,
          price: fmtINR(reit.currentPrice),
          unit: 'Unit',
          changeHtml: `${up ? '▲' : '▼'} ${fmtSignedINR(reit.absChange)} (${fmtSignedPct(reit.pctChange)})`,
          metrics: [
            { label: 'Underlying NAV', value: `${fmtINR(reit.nav)} (${premSign}${reit.premiumDiscountPct.toFixed(1)}%)` },
            { label: 'Dist. Yield', value: `${(reit.distributionYieldAnnual * 100).toFixed(2)}% p.a.`, tone: 'positive' },
            { label: 'Occupancy', value: `${(reit.occupancyRate * 100).toFixed(1)}%` },
            { label: 'Payout / Period', value: fmtINR(reit.distributionPerUnitPerPeriod) }
          ],
          ctaLabel: 'Open REIT Terminal',
          footerRightHtml: `
            <div class="flex items-center gap-1.5">
              <button type="button" onclick="event.stopPropagation(); openPropertyTrade('${reit.id}', 'BUY')" class="px-2.5 py-1 rounded bg-[#0b0f14]/85 backdrop-blur-sm border border-[#3a7c5e] hover:bg-[#173628] text-[#7ed4a7] text-[10px] font-semibold cursor-pointer">Buy</button>
              <button type="button" onclick="event.stopPropagation(); openPropertyTrade('${reit.id}', 'SELL')" ${ownedUnits <= 0 ? 'disabled' : ''} class="px-2.5 py-1 rounded bg-[#0b0f14]/85 backdrop-blur-sm border border-[#8c434d] hover:bg-[#35171c] text-[#eb9aa2] text-[10px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">Sell</button>
            </div>
          `
        })
      : '';
  }

  function renderRealEstateNewsPanel() {
    const simReNews = (state.news || []).filter((n) => n.category === 'REAL_ESTATE');
    const items = [
      ...simReNews.map((n) => ({
        title: n.headline,
        source: 'Simulation Wire',
        category: n.category,
        impact: n.displayImpact || 'Macro Catalyst',
        summary: n.description
      })),
      ...(REAL_ESTATE_NEWS || []).map((n) => ({
        title: n.title,
        source: n.source,
        category: n.category,
        impact: n.sentiment,
        summary: n.summary
      }))
    ].slice(0, 6);

    return `
      <div class="terminal-panel overflow-hidden">
        <div class="panel-header justify-between">
          <span>MAHARASHTRA REAL ESTATE &amp; POLICY WIRE</span>
          <span class="text-[10px] text-on-surface-variant">Infrastructure, RBI Rates &amp; MIDC Logistics Catalysts</span>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 p-3">
          ${items.map((item) => `
            <div class="bg-[#060708] border border-outline rounded p-3">
              <div class="flex items-center justify-between text-[10px] mb-1">
                <span class="text-primary font-bold">${esc(item.source)}</span>
                <span class="text-secondary font-bold">${esc(item.impact)}</span>
              </div>
              <div class="text-[12px] font-bold text-white leading-snug">${esc(item.title)}</div>
              <div class="text-[11px] text-on-surface-variant mt-1 leading-snug">${esc(item.summary)}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // INDIVIDUAL PROPERTY DETAIL & TRADING PAGE (#view-property-detail)
  // =========================================================================
  function renderPropertyDetailView() {
    const container = document.getElementById('view-property-detail');
    if (!container) return;

    const prop = getProperty(state.ui.selectedProperty) || getAllProperties()[0];
    if (!prop) return;

    const catMeta = getCategoryStyle(prop.category);
    const up = prop.pctChange >= 0;
    const activeTab = state.ui.propertyDetailTab || 'overview';
    const holding = getHoldingForTicker(prop.id);
    const ownedArea = holding ? holding.quantity : 0;
    const summary = getPortfolioSummary();

    const tabs = [
      { id: 'overview', label: 'Overview' },
      { id: 'financials', label: 'Financials' },
      { id: 'rental', label: 'Rental Income' },
      { id: 'history', label: 'Market History' },
      { id: 'position', label: 'My Position' }
    ];

    let tabBody = '';
    if (activeTab === 'financials') tabBody = renderPropertyFinancialsTab(prop);
    else if (activeTab === 'rental') tabBody = renderPropertyRentalTab(prop, holding);
    else if (activeTab === 'history') tabBody = renderPropertyHistoryTab(prop);
    else if (activeTab === 'position') tabBody = renderPropertyPositionTab(prop, holding, summary);
    else tabBody = renderPropertyOverviewTab(prop);

    const propHeroHtml = global.CardUI && global.CardUI.renderDetailHeader
      ? global.CardUI.renderDetailHeader({
          assetType: 'REAL_ESTATE',
          logoAssetType: 'PROPERTY',
          symbol: prop.id,
          category: prop.category,
          backLabel: 'Maharashtra Properties',
          backOnclick: "navigateTo('markets/real-estate')",
          topLeftExtraHtml: global.BadgeUI ? global.BadgeUI.renderSimulationTag('Simulation Realty Exchange', 'xs') : '<span class="bs-badge bs-badge--xs bs-badge--sim">Simulation Realty Exchange</span>',
          topRightHtml: prop.frozen
            ? (global.BadgeUI ? global.BadgeUI.render({ label: 'Frozen', variant: 'error', size: 'xs', icon: 'cancel' }) : '<span class="bs-badge bs-badge--xs bs-badge--error">Frozen</span>')
            : (global.BadgeUI ? global.BadgeUI.renderMarketStatus(state.marketStatus, { size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--success">${esc(state.marketStatus)}</span>`),
          badgesHtml: [
            global.BadgeUI ? global.BadgeUI.render({ labelHtml: `<span class="font-num">${esc(prop.id)}</span> · ${esc(catMeta.label)}`, variant: prop.category === 'COMMERCIAL' ? 'info' : prop.category === 'INDUSTRIAL' ? 'warning' : 'success', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--info font-num">${esc(prop.id)}</span>`,
            global.BadgeUI ? global.BadgeUI.render({ label: `${prop.locality}, ${prop.city}`, variant: 'neutral', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(prop.locality)}</span>`
          ],
          title: prop.name,
          subtitleHtml: `Developer: ${esc(prop.developer)} · Built <span class="font-num">${prop.yearBuilt}</span> · District: ${esc(prop.district)} · Tenants: ${esc(prop.tenantType)}`,
          priceLabel: 'Price / Sq. Ft.',
          price: fmtINR(prop.currentPrice),
          changeHtml: `<span class="${up ? 'text-[#6ec498]' : 'text-[#df838d]'}">${fmtSignedINR(prop.absChange)} (${fmtSignedPct(prop.pctChange)})</span>`,
          kpis: [
            { label: 'Net Yield', value: `${prop.netYieldPct.toFixed(2)}% p.a.`, tone: 'positive' },
            { label: 'Occupancy', value: `${(prop.occupancyRate * 100).toFixed(0)}%` },
            { label: 'My Holding', value: `${ownedArea} sq.ft.`, tone: ownedArea > 0 ? 'cyan' : 'neutral' }
          ],
          tabs,
          activeTab,
          tabHandler: 'setPropertyDetailTab',
          tabDataAttr: 'data-prop-tab'
        })
      : '';

    container.innerHTML = `
      <div class="space-y-3">
        <!-- Header Card -->
        ${propHeroHtml}

        <!-- Main Workspace: Analytics (8 cols) + Persistent Buy/Sell Order Panel (4 cols) -->
        <div class="grid grid-cols-1 xl:grid-cols-12 gap-3">
          <div class="xl:col-span-8 space-y-3">
            ${tabBody}
          </div>
          <div class="xl:col-span-4">
            ${renderPersistentTradePanel(prop, summary, ownedArea)}
          </div>
        </div>
      </div>
    `;

    if (activeTab === 'overview') {
      mountMiniPropertyMap(prop);
    } else if (activeTab === 'history') {
      mountPropertyHistoryChart(prop);
    }
  }

  function renderPropertyOverviewTab(prop) {
    const netMonthlyRentPerSqFt = Math.max(0, round2(prop.monthlyRentPerSqFt * prop.occupancyRate - prop.maintenancePerSqFt));
    return `
      <div class="terminal-panel p-4 space-y-4">
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">OPENING PRICE</div>
            <div class="text-white font-num font-bold text-[14px] mt-0.5">${fmtINR(prop.openingPrice)}</div>
          </div>
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">DAY HIGH / LOW</div>
            <div class="text-white font-num font-bold text-[14px] mt-0.5">${fmtINR(prop.dayHigh, 0)} / ${fmtINR(prop.dayLow, 0)}</div>
          </div>
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">NET MONTHLY RENT / SQ. FT.</div>
            <div class="text-tertiary font-num font-bold text-[14px] mt-0.5">${fmtINR(netMonthlyRentPerSqFt)}</div>
          </div>
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">AVAILABLE / TOTAL AREA</div>
            <div class="text-primary font-num font-bold text-[14px] mt-0.5">${prop.availableAreaSqFt.toLocaleString('en-IN')} / ${prop.totalAreaSqFt.toLocaleString('en-IN')}</div>
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div class="bg-[#060708] border border-outline rounded p-3">
            <div class="text-[11px] font-bold text-primary mb-2">INVESTMENT HIGHLIGHTS</div>
            <ul class="space-y-1.5 text-[12px] text-on-surface-variant list-disc pl-4">
              ${prop.highlights.map((h) => `<li class="text-white/90">${esc(h)}</li>`).join('')}
            </ul>
            <div class="text-[11px] font-bold text-tertiary mt-3 mb-1">GROWTH DRIVERS</div>
            <ul class="space-y-1 text-[12px] text-on-surface-variant list-disc pl-4">
              ${prop.growthDrivers.map((d) => `<li>${esc(d)}</li>`).join('')}
            </ul>
            <div class="text-[11px] font-bold text-error mt-3 mb-1">KEY RISK FACTORS</div>
            <ul class="space-y-1 text-[12px] text-on-surface-variant list-disc pl-4">
              ${prop.riskFactors.map((r) => `<li>${esc(r)}</li>`).join('')}
            </ul>
          </div>

          <div class="bg-[#060708] border border-outline rounded p-3 flex flex-col">
            <div class="flex items-center justify-between mb-2">
              <span class="text-[11px] font-bold text-primary">LOCATION GEOGRAPHY (${esc(prop.city.toUpperCase())})</span>
              <span class="text-[10px] font-num text-on-surface-variant">${prop.lat.toFixed(4)}°N, ${prop.lng.toFixed(4)}°E</span>
            </div>
            <div id="re-property-mini-map" class="flex-1 rounded overflow-hidden border border-outline bg-[#070a0f]" style="width:100%;height:240px;min-height:220px;position:relative;">
              <div class="mh-map-canvas w-full h-full" style="width:100%;height:100%;position:relative;"></div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderPropertyFinancialsTab(prop) {
    const grossMonthly100 = round2(100 * prop.monthlyRentPerSqFt * prop.occupancyRate);
    const maint100 = round2(100 * prop.maintenancePerSqFt);
    const netMonthly100 = Math.max(0, round2(grossMonthly100 - maint100));
    const exitFeePerSqFt = round2(prop.currentPrice * 0.02);

    return `
      <div class="terminal-panel p-4 space-y-4">
        <div class="text-[12px] font-bold text-white border-b border-outline pb-2">PROPERTY VALUATION, YIELD &amp; FEE SCHEDULE</div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-[12px]">
          <div class="bg-[#060708] border border-outline rounded p-3 space-y-2">
            <div class="flex justify-between"><span class="text-on-surface-variant">Price / sq. ft.:</span><span class="text-white font-num font-bold">${fmtINR(prop.currentPrice)}</span></div>
            <div class="flex justify-between"><span class="text-on-surface-variant">Monthly Gross Rent / sq. ft.:</span><span class="text-white font-num">${fmtINR(prop.monthlyRentPerSqFt)}</span></div>
            <div class="flex justify-between"><span class="text-on-surface-variant">Effective Occupancy Rate:</span><span class="text-tertiary font-num font-bold">${(prop.occupancyRate * 100).toFixed(1)}%</span></div>
            <div class="flex justify-between"><span class="text-on-surface-variant">Monthly Maintenance / sq. ft.:</span><span class="text-error font-num">-${fmtINR(prop.maintenancePerSqFt)}</span></div>
            <div class="flex justify-between border-t border-outline pt-2"><span class="text-white font-bold">Gross Annual Yield:</span><span class="text-primary font-num font-bold">${prop.grossYieldPct.toFixed(2)}%</span></div>
            <div class="flex justify-between"><span class="text-white font-bold">Net Annual Rental Yield:</span><span class="text-tertiary font-num font-bold">${prop.netYieldPct.toFixed(2)}%</span></div>
          </div>
          <div class="bg-[#060708] border border-outline rounded p-3 space-y-2">
            <div class="flex justify-between"><span class="text-on-surface-variant">Buy Transaction Fee:</span><span class="text-white font-num">0.10%</span></div>
            <div class="flex justify-between"><span class="text-on-surface-variant">Sell Transaction Fee:</span><span class="text-white font-num">0.10%</span></div>
            <div class="flex justify-between"><span class="text-on-surface-variant">Property Exit Fee (Sell Only):</span><span class="text-secondary font-bold"><span class="font-num">2.00%</span> (<span class="font-num">${fmtINR(exitFeePerSqFt)}</span>/sq.ft)</span></div>
            <div class="flex justify-between"><span class="text-on-surface-variant">Liquidity Classification:</span><span class="text-white">${esc(prop.liquidity)}</span></div>
            <div class="flex justify-between border-t border-outline pt-2"><span class="text-white">Est. <span class="font-num">100</span> sq.ft Net Rent / Period:</span><span class="text-tertiary font-num font-bold">${fmtINR(netMonthly100)}</span></div>
          </div>
        </div>
      </div>
    `;
  }

  function renderPropertyRentalTab(prop, holding) {
    const ownedSqFt = holding ? holding.quantity : 0;
    const estGross = round2(ownedSqFt * prop.monthlyRentPerSqFt * prop.occupancyRate);
    const estMaint = round2(ownedSqFt * prop.maintenancePerSqFt);
    const estNet = Math.max(0, round2(estGross - estMaint));
    const propHistory = (state.rentalHistory || []).filter((r) => r.propertyId === prop.id);
    const totalCredited = (state.portfolio.rentalIncomeByProperty && state.portfolio.rentalIncomeByProperty[prop.id]) || 0;

    return `
      <div class="terminal-panel p-4 space-y-4">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">RENTAL FORMULA (PER CYCLE)</div>
            <div class="text-white font-bold mt-1"><span class="font-num">${ownedSqFt}</span> sq.ft × <span class="font-num">${fmtINR(prop.monthlyRentPerSqFt)}</span> × <span class="font-num">${(prop.occupancyRate * 100).toFixed(0)}%</span></div>
            <div class="text-error text-[10px] mt-0.5">Minus Maintenance: <span class="font-num">${fmtINR(estMaint)}</span></div>
          </div>
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">PROJECTED NEXT CREDIT</div>
            <div class="text-tertiary font-num font-extrabold text-[18px] mt-0.5">${fmtINR(estNet)}</div>
            <div class="text-[10px] text-on-surface-variant">Credited directly to Team Cash Balance</div>
          </div>
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">CUMULATIVE RENT EARNED</div>
            <div class="text-primary font-num font-extrabold text-[18px] mt-0.5">${fmtINR(totalCredited)}</div>
            <div class="text-[10px] text-on-surface-variant">Tracked separately from capital gain</div>
          </div>
        </div>

        <div class="bg-[#060708] border border-outline rounded overflow-hidden">
          <div class="px-3 py-2 border-b border-outline text-[11px] font-bold text-white flex justify-between">
            <span>RENTAL INCOME LEDGER (<span class="font-num">${esc(prop.id)}</span>)</span>
            <span class="text-on-surface-variant">Periods processed: <span class="font-num">${state.realEstatePeriodCount || 0}</span></span>
          </div>
          ${propHistory.length === 0 ? `
            <div class="p-5 text-center text-[11px] text-on-surface-variant">
              No rental income credits recorded for <span class="font-num">${esc(prop.id)}</span> yet. Hold sq. ft. across accelerated simulation periods to earn cash rent automatically.
            </div>
          ` : `
            <table class="w-full text-left text-[11px]">
              <thead class="bg-[#0b0e12] text-on-surface-variant border-b border-outline">
                <tr>
                  <th class="py-2 px-3">Period</th>
                  <th class="py-2 px-3 text-right">Owned Sq.Ft</th>
                  <th class="py-2 px-3 text-right">Gross Rent</th>
                  <th class="py-2 px-3 text-right">Maintenance</th>
                  <th class="py-2 px-3 text-right">Net Cash Credit</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-outline">
                ${propHistory.map((row) => `
                  <tr>
                    <td class="py-2 px-3 font-num text-white font-bold">${esc(row.periodId)}</td>
                    <td class="py-2 px-3 text-right font-num text-white">${row.ownedSqFt}</td>
                    <td class="py-2 px-3 text-right font-num text-white">${fmtINR(row.grossRent)}</td>
                    <td class="py-2 px-3 text-right font-num text-error">-${fmtINR(row.maintenance)}</td>
                    <td class="py-2 px-3 text-right font-num text-tertiary font-bold">+${fmtINR(row.netRent)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          `}
        </div>
      </div>
    `;
  }

  function renderPropertyHistoryTab(prop) {
    return `
      <div class="terminal-panel p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-1.5">
            <button onclick="setReChartType('area')" class="px-2.5 py-1 rounded text-[11px] cursor-pointer ${reUiState.chartType === 'area' ? 'bg-primary text-black font-bold' : 'bg-[#060708] text-on-surface-variant border border-outline'}">AREA</button>
            <button onclick="setReChartType('candlestick')" class="px-2.5 py-1 rounded text-[11px] cursor-pointer ${reUiState.chartType === 'candlestick' ? 'bg-primary text-black font-bold' : 'bg-[#060708] text-on-surface-variant border border-outline'}">CANDLE</button>
            <button onclick="setReChartType('line')" class="px-2.5 py-1 rounded text-[11px] cursor-pointer ${reUiState.chartType === 'line' ? 'bg-primary text-black font-bold' : 'bg-[#060708] text-on-surface-variant border border-outline'}">LINE</button>
          </div>
          <div class="flex items-center gap-1.5">
            ${['1D', '1H', '30M', '15M', '5M'].map((tf) => `
              <button onclick="setReTimeframe('${tf}')" class="px-2.5 py-1 rounded text-[11px] font-num cursor-pointer ${reUiState.timeframe === tf ? 'bg-secondary text-black font-bold' : 'bg-[#060708] text-on-surface-variant border border-outline'}">${tf}</button>
            `).join('')}
          </div>
        </div>
        <div class="h-[320px] bg-[#060708] border border-outline rounded p-2">
          <canvas id="re-property-history-canvas" class="w-full h-full"></canvas>
        </div>
      </div>
    `;
  }

  function renderPropertyPositionTab(prop, holding, summary) {
    if (!holding || holding.quantity <= 0) {
      return `
        <div class="terminal-panel p-6 text-center">
          <div class="text-white font-bold text-[14px]">No Active Position in <span class="font-num">${esc(prop.id)}</span></div>
          <div class="text-on-surface-variant text-[12px] mt-1">Purchase sq. ft. using the trading panel to start earning rental cash flows and appreciation.</div>
        </div>
      `;
    }

    const earnedRent = (state.portfolio.rentalIncomeByProperty && state.portfolio.rentalIncomeByProperty[prop.id]) || 0;
    const totalCombinedReturn = round2(holding.unrealizedPnL + holding.realizedPnL + earnedRent);

    return `
      <div class="terminal-panel p-4 space-y-3">
        <div class="text-[12px] font-bold text-white border-b border-outline pb-2">MY POSITION — ${esc(prop.name)} (<span class="font-num">${esc(prop.id)}</span>)</div>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-[12px]">
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">OWNED AREA</div>
            <div class="text-primary font-bold text-[16px]"><span class="font-num">${holding.quantity}</span> sq. ft.</div>
          </div>
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">AVG BUY PRICE</div>
            <div class="text-white font-num font-bold text-[16px]">${fmtINR(holding.avgBuyPrice)}</div>
          </div>
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">COST BASIS (INCL. FEE)</div>
            <div class="text-white font-num font-bold text-[16px]">${fmtINR(holding.costBasis)}</div>
          </div>
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">CURRENT MARKET VALUE</div>
            <div class="text-white font-num font-bold text-[16px]">${fmtINR(holding.marketValue)}</div>
          </div>
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">APPRECIATION (UNREALIZED)</div>
            <div class="font-num font-bold text-[16px] ${holding.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(holding.unrealizedPnL)} (${fmtSignedPct(holding.unrealizedPnLPct)})</div>
          </div>
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">RENTAL INCOME EARNED</div>
            <div class="text-tertiary font-num font-bold text-[16px]">+${fmtINR(earnedRent)}</div>
          </div>
        </div>
        <div class="p-3 rounded bg-[#060708] border border-outline flex items-center justify-between text-[12px]">
          <span class="text-on-surface-variant">Combined Net Return (Appreciation + Realized + Rental Income):</span>
          <span class="font-num font-extrabold text-[15px] ${totalCombinedReturn >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(totalCombinedReturn)}</span>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // INDIVIDUAL REIT DETAIL & TRADING PAGE (#view-reit-detail)
  // =========================================================================
  function renderReitDetailView() {
    const container = document.getElementById('view-reit-detail');
    if (!container) return;

    const reit = getReit(state.ui.selectedReit) || getAllReits()[0];
    if (!reit) return;

    const up = reit.pctChange >= 0;
    const activeTab = state.ui.reitDetailTab || 'overview';
    const holding = getHoldingForTicker(reit.id);
    const ownedUnits = holding ? holding.quantity : 0;
    const summary = getPortfolioSummary();

    const tabs = [
      { id: 'overview', label: 'Overview' },
      { id: 'composition', label: 'Portfolio Composition' },
      { id: 'financials', label: 'Financials & NAV' },
      { id: 'distributions', label: 'Distribution History' },
      { id: 'position', label: 'My Position' }
    ];

    let tabBody = '';
    if (activeTab === 'composition') tabBody = renderReitCompositionTab(reit);
    else if (activeTab === 'financials') tabBody = renderReitFinancialsTab(reit);
    else if (activeTab === 'distributions') tabBody = renderReitDistributionsTab(reit, holding);
    else if (activeTab === 'position') tabBody = renderReitPositionTab(reit, holding);
    else tabBody = renderReitOverviewTab(reit);

    const reitHeroHtml = global.CardUI && global.CardUI.renderDetailHeader
      ? global.CardUI.renderDetailHeader({
          assetType: 'REIT',
          logoAssetType: 'REIT',
          symbol: reit.id,
          category: 'REIT',
          backLabel: 'REITs Marketplace',
          backOnclick: "navigateTo('markets/real-estate')",
          topLeftExtraHtml: global.BadgeUI ? global.BadgeUI.render({ labelHtml: 'No Exit Fee on Sell (<span class="font-num">0.1%</span> Tx Fee)', variant: 'success', size: 'xs', icon: 'check_circle' }) : '<span class="bs-badge bs-badge--xs bs-badge--success">No Exit Fee</span>',
          topRightHtml: reit.frozen
            ? (global.BadgeUI ? global.BadgeUI.render({ label: 'Frozen', variant: 'error', size: 'xs', icon: 'cancel' }) : '<span class="bs-badge bs-badge--xs bs-badge--error">Frozen</span>')
            : (global.BadgeUI ? global.BadgeUI.renderMarketStatus(state.marketStatus, { size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--success">${esc(state.marketStatus)}</span>`),
          badgesHtml: [
            global.BadgeUI ? global.BadgeUI.render({ labelHtml: `<span class="font-num">${esc(reit.id)}</span> · ${esc(reit.reitCategory)}`, variant: 'info', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--info font-num">${esc(reit.id)}</span>`
          ],
          title: reit.name,
          subtitleHtml: esc(reit.description),
          priceLabel: 'Unit Market Price',
          price: fmtINR(reit.currentPrice),
          changeHtml: `<span class="${up ? 'text-[#6ec498]' : 'text-[#df838d]'}">${fmtSignedINR(reit.absChange)} (${fmtSignedPct(reit.pctChange)})</span>`,
          kpis: [
            { label: 'Derived NAV', value: fmtINR(reit.nav) },
            { label: 'Prem / Disc', value: fmtSignedPct(reit.premiumDiscountPct), tone: reit.premiumDiscountPct >= 0 ? 'amber' : 'cyan' },
            { label: 'My Units', value: String(ownedUnits), tone: ownedUnits > 0 ? 'cyan' : 'neutral' }
          ],
          tabs,
          activeTab,
          tabHandler: 'setReitDetailTab',
          tabDataAttr: 'data-reit-tab'
        })
      : '';

    container.innerHTML = `
      <div class="space-y-3">
        ${reitHeroHtml}

        <div class="grid grid-cols-1 xl:grid-cols-12 gap-3">
          <div class="xl:col-span-8 space-y-3">
            ${tabBody}
          </div>
          <div class="xl:col-span-4">
            ${renderPersistentTradePanel(reit, summary, ownedUnits)}
          </div>
        </div>
      </div>
    `;

    if (activeTab === 'overview') {
      mountReitChart(reit);
    }
  }

  function renderReitOverviewTab(reit) {
    return `
      <div class="terminal-panel p-4 space-y-4">
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">DISTRIBUTION YIELD</div>
            <div class="text-tertiary font-bold text-[15px]"><span class="font-num">${(reit.distributionYieldAnnual * 100).toFixed(2)}%</span> p.a.</div>
          </div>
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">PORTFOLIO OCCUPANCY</div>
            <div class="text-white font-num font-bold text-[15px]">${(reit.occupancyRate * 100).toFixed(1)}%</div>
          </div>
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">LEVERAGE / DEBT RATIO</div>
            <div class="text-white font-num font-bold text-[15px]">${reit.debtRatioPct.toFixed(1)}%</div>
          </div>
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">MGMT EXPENSE FEE</div>
            <div class="text-white font-num font-bold text-[15px]">${reit.managementFeePct.toFixed(2)}%</div>
          </div>
        </div>

        <div class="bg-[#060708] border border-outline rounded p-3">
          <div class="text-[11px] font-bold text-primary mb-1">TRUST STRATEGY</div>
          <div class="text-[12px] text-white/90">${esc(reit.strategy)}</div>
        </div>

        <div class="h-[260px] bg-[#060708] border border-outline rounded p-2">
          <canvas id="re-reit-chart-canvas" class="w-full h-full"></canvas>
        </div>
      </div>
    `;
  }

  function renderReitCompositionTab(reit) {
    return `
      <div class="terminal-panel p-4 space-y-3">
        <div class="text-[12px] font-bold text-white border-b border-outline pb-2">UNDERLYING PROPERTY BASKET (SUM = <span class="font-num">100%</span>)</div>
        <div class="space-y-2.5">
          ${reit.holdingsComposition.map((c) => {
            const p = getProperty(c.propertyId);
            const catMeta = getCategoryStyle(c.category);
            return `
              <div onclick="openAssetDetail('${c.propertyId}')" class="p-3 rounded bg-[#060708] border border-outline hover:border-primary cursor-pointer">
                <div class="flex items-center justify-between text-[12px]">
                  <div>
                    <span class="font-num font-bold text-white">${esc(c.propertyId)}</span> · ${esc(c.propertyName)}
                    <span class="text-[10px] text-on-surface-variant ml-1">(${esc(c.city)})</span>
                  </div>
                  <div class="text-right">
                    <span class="text-primary font-bold"><span class="font-num">${c.weightPct}%</span> Weight</span>
                    ${p ? `<span class="ml-2 font-num ${p.pctChange >= 0 ? 'text-tertiary' : 'text-error'} text-[11px]">${fmtINR(p.currentPrice)} (${fmtSignedPct(p.pctChange)})</span>` : ''}
                  </div>
                </div>
                <div class="w-full h-1.5 bg-[#141921] rounded mt-2 overflow-hidden">
                  <div class="h-full rounded" style="width:${c.weightPct}%;background:${catMeta.color};"></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  function renderReitFinancialsTab(reit) {
    const recentNav = (reit.navHistory || []).slice(-10).reverse();
    return `
      <div class="terminal-panel p-4 space-y-3">
        <div class="text-[12px] font-bold text-white border-b border-outline pb-2">REIT NAV VS MARKET PRICE AUDIT</div>
        <div class="grid grid-cols-3 gap-2.5 text-[11px]">
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">LIVE MARKET PRICE</div>
            <div class="text-white font-num font-bold text-[15px]">${fmtINR(reit.currentPrice)}</div>
          </div>
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">WEIGHTED ASSET NAV</div>
            <div class="text-primary font-num font-bold text-[15px]">${fmtINR(reit.nav)}</div>
          </div>
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">FEE ADVANTAGE</div>
            <div class="text-tertiary font-bold text-[15px]"><span class="font-num">0%</span> Exit Fee</div>
          </div>
        </div>

        <div class="bg-[#060708] border border-outline rounded overflow-hidden">
          <table class="w-full text-left text-[11px]">
            <thead class="bg-[#0b0e12] text-on-surface-variant border-b border-outline">
              <tr>
                <th class="py-2 px-3">Snapshot Time</th>
                <th class="py-2 px-3 text-right">Derived NAV</th>
                <th class="py-2 px-3 text-right">Market Price</th>
                <th class="py-2 px-3 text-right">Premium / Discount</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${recentNav.map((row) => `
                <tr>
                  <td class="py-2 px-3 font-num text-on-surface-variant">${new Date(row.time).toLocaleTimeString('en-IN', { hour12: false })}</td>
                  <td class="py-2 px-3 text-right font-num text-white">${fmtINR(row.nav)}</td>
                  <td class="py-2 px-3 text-right font-num text-white font-bold">${fmtINR(row.price)}</td>
                  <td class="py-2 px-3 text-right font-num ${row.premiumPct >= 0 ? 'text-secondary' : 'text-primary'}">${fmtSignedPct(row.premiumPct)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderReitDistributionsTab(reit, holding) {
    const ownedUnits = holding ? holding.quantity : 0;
    const estNext = round2(ownedUnits * reit.distributionPerUnitPerPeriod);
    const distRows = (state.distributionHistory || []).filter((d) => d.reitId === reit.id);
    const totalEarned = (state.portfolio.distributionsByReit && state.portfolio.distributionsByReit[reit.id]) || 0;

    return `
      <div class="terminal-panel p-4 space-y-4">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">PAYOUT PER UNIT</div>
            <div class="text-white font-num font-bold text-[16px]">${fmtINR(reit.distributionPerUnitPerPeriod)}</div>
          </div>
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">PROJECTED NEXT PAYOUT</div>
            <div class="text-tertiary font-num font-bold text-[16px]">+${fmtINR(estNext)}</div>
          </div>
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">CUMULATIVE DISTRIBUTIONS</div>
            <div class="text-primary font-num font-bold text-[16px]">+${fmtINR(totalEarned)}</div>
          </div>
        </div>

        <div class="bg-[#060708] border border-outline rounded overflow-hidden">
          <div class="px-3 py-2 border-b border-outline text-[11px] font-bold text-white">DISTRIBUTION LEDGER (<span class="font-num">${esc(reit.id)}</span>)</div>
          ${distRows.length === 0 ? `
            <div class="p-5 text-center text-[11px] text-on-surface-variant">No distributions credited yet for <span class="font-num">${esc(reit.id)}</span>. Hold REIT units across simulation periods to receive automatic cash payouts.</div>
          ` : `
            <table class="w-full text-left text-[11px]">
              <thead class="bg-[#0b0e12] text-on-surface-variant border-b border-outline">
                <tr>
                  <th class="py-2 px-3">Period</th>
                  <th class="py-2 px-3 text-right">Units Held</th>
                  <th class="py-2 px-3 text-right">Rate / Unit</th>
                  <th class="py-2 px-3 text-right">Cash Credited</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-outline">
                ${distRows.map((d) => `
                  <tr>
                    <td class="py-2 px-3 font-num text-white font-bold">${esc(d.periodId)}</td>
                    <td class="py-2 px-3 text-right font-num text-white">${d.ownedUnits}</td>
                    <td class="py-2 px-3 text-right font-num text-white">${fmtINR(d.distributionPerUnit)}</td>
                    <td class="py-2 px-3 text-right font-num text-tertiary font-bold">+${fmtINR(d.netDistribution)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          `}
        </div>
      </div>
    `;
  }

  function renderReitPositionTab(reit, holding) {
    if (!holding || holding.quantity <= 0) {
      return `
        <div class="terminal-panel p-6 text-center">
          <div class="text-white font-bold text-[14px]">No Active Holding in <span class="font-num">${esc(reit.id)}</span></div>
          <div class="text-on-surface-variant text-[12px] mt-1">Buy units using the trading panel to participate in diversified property NAV growth and distributions.</div>
        </div>
      `;
    }
    const earnedDist = (state.portfolio.distributionsByReit && state.portfolio.distributionsByReit[reit.id]) || 0;
    const combined = round2(holding.unrealizedPnL + holding.realizedPnL + earnedDist);
    return `
      <div class="terminal-panel p-4 space-y-3">
        <div class="text-[12px] font-bold text-white border-b border-outline pb-2">MY REIT POSITION (<span class="font-num">${esc(reit.id)}</span>)</div>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-[12px]">
          <div class="p-3 rounded bg-[#060708] border border-outline"><div class="text-on-surface-variant text-[10px]">OWNED UNITS</div><div class="text-primary font-num font-bold text-[16px]">${holding.quantity}</div></div>
          <div class="p-3 rounded bg-[#060708] border border-outline"><div class="text-on-surface-variant text-[10px]">MARKET VALUE</div><div class="text-white font-num font-bold text-[16px]">${fmtINR(holding.marketValue)}</div></div>
          <div class="p-3 rounded bg-[#060708] border border-outline"><div class="text-on-surface-variant text-[10px]">UNREALIZED P&amp;L</div><div class="${holding.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error'} font-num font-bold text-[16px]">${fmtSignedINR(holding.unrealizedPnL)}</div></div>
          <div class="p-3 rounded bg-[#060708] border border-outline"><div class="text-on-surface-variant text-[10px]">DISTRIBUTIONS EARNED</div><div class="text-tertiary font-num font-bold text-[16px]">+${fmtINR(earnedDist)}</div></div>
          <div class="p-3 rounded bg-[#060708] border border-outline col-span-2"><div class="text-on-surface-variant text-[10px]">TOTAL NET RETURN</div><div class="${combined >= 0 ? 'text-tertiary' : 'text-error'} font-num font-bold text-[16px]">${fmtSignedINR(combined)}</div></div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // PERSISTENT BUY / SELL TRADING PANEL (SHARED ENGINE)
  // =========================================================================
  function renderPersistentTradePanel(inst, summary, ownedQty) {
    const form = getFormState();
    const isProperty = inst.assetType === 'PROPERTY';
    const preview = validateAndPreviewOrder({
      side: form.side,
      ticker: inst.id,
      orderType: form.orderType,
      quantity: form.quantity,
      limitPrice: form.limitPrice
    });
    const tradingAllowed = (state.marketStatus === 'OPEN' || state.marketStatus === 'EMERGENCY TRADING') && !inst.frozen;
    const isBuy = form.side === 'BUY';

    return `
      <div class="terminal-panel p-4 space-y-3">
        <div class="flex items-center justify-between border-b border-outline pb-2">
          <span class="text-white font-bold text-[13px]">TRADE <span class="font-num">${esc(inst.id)}</span></span>
          <span class="text-[10px] ${isProperty && !isBuy ? 'text-secondary font-bold' : 'text-primary'}">
            ${isProperty ? '<span class="font-num">0.1%</span> TX + <span class="font-num">2%</span> SELL EXIT FEE' : '<span class="font-num">0.1%</span> TX FEE • <span class="font-num">0%</span> EXIT FEE'}
          </span>
        </div>

        ${!tradingAllowed ? `
          <div class="p-2.5 rounded bg-error/15 border border-error text-error text-[11px] font-bold">
            ${inst.frozen ? `ASSET FROZEN: <span class="font-num">${esc(inst.id)}</span> trading suspended.` : `MARKET ${esc(state.marketStatus)}: Trading halted.`}
          </div>
        ` : ''}

        <div class="grid grid-cols-2 gap-1 bg-[#060708] p-1 rounded border border-outline">
          <button onclick="setReTradeSide('BUY', '${inst.id}')" class="py-2 rounded font-bold text-[12px] cursor-pointer ${isBuy ? 'bg-tertiary text-black' : 'text-on-surface-variant hover:text-white'}">BUY</button>
          <button onclick="setReTradeSide('SELL', '${inst.id}')" class="py-2 rounded font-bold text-[12px] cursor-pointer ${!isBuy ? 'bg-error text-white' : 'text-on-surface-variant hover:text-white'}">SELL</button>
        </div>

        <div class="grid grid-cols-2 gap-1 bg-[#060708] p-1 rounded border border-outline">
          <button onclick="setReTradeOrderType('MARKET', '${inst.id}')" class="py-1.5 rounded font-bold text-[11px] cursor-pointer ${form.orderType === 'MARKET' ? 'bg-primary text-black' : 'text-on-surface-variant hover:text-white'}">MARKET</button>
          <button onclick="setReTradeOrderType('LIMIT', '${inst.id}')" class="py-1.5 rounded font-bold text-[11px] cursor-pointer ${form.orderType === 'LIMIT' ? 'bg-primary text-black' : 'text-on-surface-variant hover:text-white'}">LIMIT</button>
        </div>

        ${form.orderType === 'LIMIT' ? `
          <div>
            <div class="flex justify-between text-[10px] text-on-surface-variant mb-1">
              <span>LIMIT PRICE (₹)</span>
              <span>Current: <span class="font-num">${fmtINR(inst.currentPrice)}</span></span>
            </div>
            <input id="re-trade-limit-input" type="number" step="0.01" min="0.01" value="${esc(form.limitPrice || inst.currentPrice)}" oninput="updateReTradeLimit(this.value, '${inst.id}')" class="w-full bg-[#060708] border border-outline focus:border-primary rounded px-3 py-2 text-white font-num text-[13px] outline-none"/>
          </div>
        ` : ''}

        <div>
          <div class="flex justify-between text-[10px] text-on-surface-variant mb-1">
            <span>QUANTITY (${esc(inst.unit).toUpperCase()})</span>
            <span>${isBuy ? `Free Cash: <span class="font-num">${fmtINR(summary.freeCash, 0)}</span>` : `Owned: <span class="font-num">${ownedQty}</span> ${esc(inst.unitLower)}`}</span>
          </div>
          <input id="re-trade-qty-input" type="number" step="${inst.quantityIncrement || 1}" min="${inst.quantityIncrement || 1}" value="${esc(form.quantity)}" oninput="updateReTradeQty(this.value, '${inst.id}')" class="w-full bg-[#060708] border border-outline focus:border-primary rounded px-3 py-2 text-white font-num text-[13px] outline-none"/>
          <div class="grid grid-cols-4 gap-1 mt-1.5">
            ${(isProperty ? [5, 10, 25, 50] : [10, 50, 100, 250]).map((q) => `
              <button onclick="setReTradeQtyPreset(${q}, '${inst.id}')" class="py-1 rounded bg-[#141921] hover:border-primary border border-outline text-[10px] font-num text-on-surface-variant cursor-pointer">${q}</button>
            `).join('')}
          </div>
        </div>

        <div id="re-trade-breakdown" class="bg-[#060708] p-3 rounded border border-outline space-y-1.5 text-[11px]">
          ${renderReTradeBreakdownHtml(preview, inst)}
        </div>

        <div id="re-trade-error" class="${preview.valid ? 'hidden' : ''} p-2 rounded bg-error/15 border border-error/50 text-error text-[11px]">
          ${esc(preview.error)}
        </div>

        <button id="re-trade-submit-btn" onclick="requestOrderConfirmation('${inst.id}')" ${(!preview.valid || !tradingAllowed) ? 'disabled' : ''} class="w-full py-2.5 rounded font-extrabold text-[12px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${isBuy ? 'bg-tertiary hover:bg-[#00c853] text-black' : 'bg-error hover:bg-[#d50000] text-white'}">
          ${isBuy ? `REVIEW BUY <span class="font-num">${esc(inst.id)}</span>` : `REVIEW SELL <span class="font-num">${esc(inst.id)}</span>`}
        </button>
      </div>
    `;
  }

  function renderReTradeBreakdownHtml(preview, inst) {
    const isBuy = preview.side === 'BUY';
    const isProp = inst && inst.assetType === 'PROPERTY';
    const projNetRent = isProp
      ? Math.max(0, round2((preview.quantity || 0) * ((inst.monthlyRentPerSqFt * inst.occupancyRate) - inst.maintenancePerSqFt)))
      : 0;
    return `
      <div class="flex justify-between text-on-surface-variant"><span>Execution Price:</span><span class="text-white font-num font-bold">${fmtINR(preview.executionPrice)}</span></div>
      <div class="flex justify-between text-on-surface-variant"><span>${isBuy ? 'Order Value:' : 'Gross Sale Value:'}</span><span class="text-white font-num">${fmtINR(preview.orderValue)}</span></div>
      <div class="flex justify-between text-on-surface-variant"><span>Transaction Fee (<span class="font-num">0.1%</span>):</span><span class="text-secondary font-num">${fmtINR(preview.fee)}</span></div>
      ${preview.exitFee > 0 ? `<div class="flex justify-between text-on-surface-variant"><span>Property Exit Fee (<span class="font-num">2.0%</span>):</span><span class="text-error font-num font-bold">-${fmtINR(preview.exitFee)}</span></div>` : ''}
      <div class="flex justify-between border-t border-outline pt-1.5 text-white font-bold">
        <span>${isBuy ? 'Total Cost:' : 'Net Proceeds:'}</span>
        <span class="font-num ${isBuy ? 'text-primary' : 'text-tertiary'}">${fmtINR(preview.totalAmount)}</span>
      </div>
      <div class="flex justify-between text-on-surface-variant"><span>Est. Cash After:</span><span class="text-white font-num font-bold">${fmtINR(preview.estimatedRemainingCash)}</span></div>
      ${isProp && isBuy ? `<div class="flex justify-between text-tertiary pt-1 border-t border-outline/60"><span>Est. Net Rent / Period:</span><span class="font-num font-bold">+${fmtINR(projNetRent)}</span></div>` : ''}
    `;
  }

  function refreshTradeBreakdownOnly(id) {
    const inst = getInstrument(id);
    if (!inst) return;
    const form = getFormState();
    const preview = validateAndPreviewOrder({
      side: form.side,
      ticker: inst.id,
      orderType: form.orderType,
      quantity: form.quantity,
      limitPrice: form.limitPrice
    });
    const box = document.getElementById('re-trade-breakdown');
    const err = document.getElementById('re-trade-error');
    const btn = document.getElementById('re-trade-submit-btn');
    const tradingAllowed = (state.marketStatus === 'OPEN' || state.marketStatus === 'EMERGENCY TRADING') && !inst.frozen;
    if (box) box.innerHTML = renderReTradeBreakdownHtml(preview, inst);
    if (err) {
      err.textContent = preview.error || '';
      err.classList.toggle('hidden', preview.valid);
    }
    if (btn) btn.disabled = !preview.valid || !tradingAllowed;
  }

  // =========================================================================
  // MAP & CHART MOUNTING HELPERS
  // =========================================================================
  function mountOrUpdateMainMap(filteredProps, selectedId) {
    const host = document.getElementById('re-maharashtra-map');
    if (!host || !global.MaharashtraMap) return;
    if (mainMapWidget) {
      mainMapWidget.destroy();
      mainMapWidget = null;
    }
    mainMapWidget = new global.MaharashtraMap.MaharashtraMapWidget(host, {
      properties: filteredProps,
      selectedId,
      basemapMode: reUiState.mapBasemap,
      onSelect: (propId) => {
        state.ui.selectedProperty = propId;
        const prop = getProperty(propId);
        const panel = document.getElementById('re-selected-property-panel');
        if (panel && prop) {
          panel.innerHTML = renderSelectedPropertyInfoPanel(prop);
        }
        if (mainMapWidget) {
          mainMapWidget.update(getFilteredAndSortedProperties(), propId);
        }
      }
    });
  }

  function mountMiniPropertyMap(prop) {
    const host = document.getElementById('re-property-mini-map');
    if (!host || !global.MaharashtraMap || !prop) return;
    if (miniMapWidget) {
      miniMapWidget.destroy();
      miniMapWidget = null;
    }
    miniMapWidget = new global.MaharashtraMap.MaharashtraMapWidget(host, {
      properties: [prop],
      selectedId: prop.id,
      mini: true,
      centerLng: prop.lng,
      centerLat: prop.lat
    });
  }

  function mountPropertyHistoryChart(prop) {
    const canvas = document.getElementById('re-property-history-canvas');
    if (!canvas || !global.StockMarketChart || !prop) return;
    propertyChartInstance = new global.StockMarketChart('re-property-history-canvas', {
      ticker: prop.id,
      chartType: reUiState.chartType,
      timeframe: reUiState.timeframe
    });
  }

  function mountReitChart(reit) {
    const canvas = document.getElementById('re-reit-chart-canvas');
    if (!canvas || !global.StockMarketChart || !reit) return;
    reitChartInstance = new global.StockMarketChart('re-reit-chart-canvas', {
      ticker: reit.id,
      chartType: 'area',
      timeframe: '1D'
    });
  }

  // =========================================================================
  // GLOBAL WINDOW HANDLERS
  // =========================================================================
  global.setRealEstateTab = function (tab) {
    state.ui.realEstateTab = tab === 'reits' ? 'reits' : 'properties';
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.setPropertyCategory = function (cat) {
    state.ui.propertyCategory = cat || 'All';
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.setPropertyCity = function (city) {
    state.ui.propertyCity = city || 'All';
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.setPropertySort = function (sort) {
    state.ui.propertySort = sort || 'default';
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.setPropertySearch = function (q) {
    state.ui.propertySearch = q || '';
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.selectPropertyFromDirectory = function (propId) {
    state.ui.selectedProperty = propId;
    const prop = getProperty(propId);
    const panel = document.getElementById('re-selected-property-panel');
    if (panel && prop) {
      panel.innerHTML = renderSelectedPropertyInfoPanel(prop);
    }
    if (mainMapWidget) {
      mainMapWidget.update(getFilteredAndSortedProperties(), propId);
      if (prop) mainMapWidget.focusProperty(prop);
    }
  };

  global.zoomReMap = function (dir) {
    if (!mainMapWidget) return;
    if (dir > 0) mainMapWidget.zoomIn();
    else mainMapWidget.zoomOut();
  };

  global.fitReMapMaharashtra = function () {
    if (mainMapWidget) mainMapWidget.fitMaharashtra();
  };

  global.focusSelectedPropertyOnMap = function () {
    const prop = getProperty(state.ui.selectedProperty);
    if (mainMapWidget && prop) mainMapWidget.focusProperty(prop);
  };

  global.setReBasemap = function (mode) {
    reUiState.mapBasemap = mode || 'dark';
    if (mainMapWidget) mainMapWidget.setBasemap(reUiState.mapBasemap);
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.flyReMapHub = function (lng, lat, zoom) {
    if (mainMapWidget) mainMapWidget.flyToRegion(lng, lat, zoom);
  };

  global.openPropertyTrade = function (assetId, side) {
    const form = getFormState();
    form.side = side === 'SELL' ? 'SELL' : 'BUY';
    form.orderType = 'MARKET';
    form.quantity = assetId.startsWith('REIT-') ? 25 : 10;
    if (typeof global.openAssetDetail === 'function') {
      global.openAssetDetail(assetId);
    }
  };

  global.setPropertyDetailTab = function (tab) {
    state.ui.propertyDetailTab = tab || 'overview';
    renderPropertyDetailView();
  };

  global.setReitDetailTab = function (tab) {
    state.ui.reitDetailTab = tab || 'overview';
    renderReitDetailView();
  };

  global.setReChartType = function (type) {
    reUiState.chartType = type || 'area';
    renderPropertyDetailView();
  };

  global.setReTimeframe = function (tf) {
    reUiState.timeframe = tf || '1D';
    renderPropertyDetailView();
  };

  global.setReTradeSide = function (side, id) {
    const form = getFormState();
    form.side = side === 'SELL' ? 'SELL' : 'BUY';
    const inst = getInstrument(id);
    if (inst && inst.assetType === 'PROPERTY') renderPropertyDetailView();
    else renderReitDetailView();
  };

  global.setReTradeOrderType = function (type, id) {
    const form = getFormState();
    form.orderType = type === 'LIMIT' ? 'LIMIT' : 'MARKET';
    const inst = getInstrument(id);
    if (inst && form.orderType === 'LIMIT' && !form.limitPrice) {
      form.limitPrice = inst.currentPrice;
    }
    if (inst && inst.assetType === 'PROPERTY') renderPropertyDetailView();
    else renderReitDetailView();
  };

  global.updateReTradeQty = function (val, id) {
    getFormState().quantity = Number(val);
    refreshTradeBreakdownOnly(id);
  };

  global.setReTradeQtyPreset = function (qty, id) {
    getFormState().quantity = qty;
    const inp = document.getElementById('re-trade-qty-input');
    if (inp) inp.value = String(qty);
    refreshTradeBreakdownOnly(id);
  };

  global.updateReTradeLimit = function (val, id) {
    getFormState().limitPrice = val;
    refreshTradeBreakdownOnly(id);
  };

  global.setRealEstateViewMode = function (mode) {
    state.ui.reViewMode = mode === 'table' ? 'table' : 'cards';
    if (global.MarketsUI && global.MarketsUI.renderMarketsView) global.MarketsUI.renderMarketsView();
  };

  global.RealEstateUI = {
    reUiState,
    renderRealEstateMarketSection,
    mountMainMapIfPresent,
    renderPropertyDetailView,
    renderReitDetailView,
    getFilteredAndSortedProperties,
    getMainMapWidget: () => mainMapWidget
  };
})(typeof window !== 'undefined' ? window : globalThis);
