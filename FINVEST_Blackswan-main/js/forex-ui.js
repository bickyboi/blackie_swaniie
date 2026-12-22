/**
 * Black Swan Terminal - Forex Spot Market & Pair Detail UI
 * Renders:
 * 1. Forex Market landing (7 currency pairs table, Currency Strength dashboard, Multi-Currency Wallet, Economic Calendar & News)
 * 2. Reusable Individual Pair Detail Page (#view-forex-detail) with 6 tabs and Currency Conversion Order Panel
 */
(function (global) {
  'use strict';

  const { SIMULATION_CONFIG } = global.MarketData;
  const { esc, fmtINR, fmtSignedINR, fmtSignedPct } = global.MarketUtils;
  const { CURRENCY_META, EVENT_SCHEDULE } = global.ForexData;
  const ForexEngine = global.ForexEngine;
  const { state, round2, getForexPair, getAllForexPairs, getInstrument } = global.MarketState;
  const { validateAndPreviewOrder, getFxBalance } = global.TradingEngine;
  const { getPortfolioSummary } = global.PortfolioEngine;
  const { renderCard, resolveTone } = global.CardUI;

  let fxChartInstance = null;

  const fxUiState = {
    chartType: 'area',
    timeframe: '1D'
  };

  function fmtRate(rate, pair) {
    const n = Number(rate || 0);
    const dec = (pair && pair.decimals) || 4;
    const prefix = !pair ? '' : pair.quoteCurrency === 'INR' ? '₹' : pair.quoteCurrency === 'USD' ? '$' : pair.quoteCurrency === 'JPY' ? '¥' : '';
    return `${prefix}${n.toFixed(dec)}`;
  }

  function fmtQuoteAmt(amt, quoteCur) {
    const prefix = quoteCur === 'INR' ? '₹' : quoteCur === 'USD' ? '$' : quoteCur === 'EUR' ? '€' : quoteCur === 'GBP' ? '£' : '¥';
    const dec = quoteCur === 'INR' || quoteCur === 'USD' ? 2 : 2;
    return `${prefix}${Number(amt || 0).toLocaleString('en-IN', { minimumFractionDigits: dec, maximumFractionDigits: dec })} ${quoteCur}`;
  }

  function getFormState() {
    if (!global._sharedTradeFormState) {
      global._sharedTradeFormState = {
        side: 'BUY',
        orderType: 'MARKET',
        quantity: 100,
        limitPrice: ''
      };
    }
    return global._sharedTradeFormState;
  }

  function getFilteredAndSortedPairs() {
    let list = getAllForexPairs();
    const filter = state.ui.forexFilter || 'all';
    const search = (state.ui.forexSearch || '').trim().toLowerCase();
    const sort = state.ui.forexSort || 'default';

    if (filter === 'inr-pairs') {
      list = list.filter((p) => !p.isCrossPair);
    } else if (filter === 'cross-pairs') {
      list = list.filter((p) => p.isCrossPair);
    } else if (filter === 'gainers') {
      list = list.filter((p) => p.pctChange > 0);
    } else if (filter === 'losers') {
      list = list.filter((p) => p.pctChange < 0);
    }

    if (search) {
      list = list.filter((p) =>
        p.id.toLowerCase().includes(search) ||
        p.name.toLowerCase().includes(search) ||
        p.baseCurrency.toLowerCase().includes(search) ||
        p.quoteCurrency.toLowerCase().includes(search)
      );
    }

    if (sort === 'gainers') {
      list = [...list].sort((a, b) => b.pctChange - a.pctChange);
    } else if (sort === 'losers') {
      list = [...list].sort((a, b) => a.pctChange - b.pctChange);
    } else if (sort === 'volatility') {
      list = [...list].sort((a, b) => b.volatilityFactor - a.volatilityFactor);
    }

    return list;
  }

  // =========================================================================
  // FOREX MARKET LANDING PAGE
  // =========================================================================
  function renderForexMarketSection() {
    const pairs = getAllForexPairs();
    const filtered = getFilteredAndSortedPairs();
    const strength = ForexEngine.getCurrencyStrengths();
    const summary = getPortfolioSummary();
    const fxIdx = state.forexMarketIndex || { currentValue: 1000, pctChange: 0 };
    const activeFilter = state.ui.forexFilter || 'all';
    const searchVal = state.ui.forexSearch || '';
    const sortVal = state.ui.forexSort || 'default';

    const filterBtns = [
      { key: 'all', label: `All Pairs (<span class="font-num">${pairs.length}</span>)` },
      { key: 'inr-pairs', label: 'INR Pairs (<span class="font-num">4</span>)' },
      { key: 'cross-pairs', label: 'Cross Pairs (<span class="font-num">3</span>)' },
      { key: 'gainers', label: 'Top Gainers' },
      { key: 'losers', label: 'Top Losers' }
    ].map((f) => `
      <button data-fx-filter="${f.key}" onclick="setForexFilter('${f.key}')" class="px-2.5 py-1.5 rounded text-[11px] font-bold cursor-pointer border ${activeFilter === f.key ? 'bg-[#17202b] text-primary border-primary' : 'bg-[#060708] text-on-surface-variant border-outline hover:text-white'}">${f.label}</button>
    `).join('');

    return `
      <!-- Forex Header & Top-Level Metrics -->
      <div class="terminal-panel p-4 mb-3">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <h2 class="text-[18px] font-bold text-white tracking-tight">Forex Currency Conversion Market</h2>
              ${global.BadgeUI ? global.BadgeUI.renderSimulationTag('Educational Simulation · No Leverage / No Shorting', 'xs') : '<span class="bs-badge bs-badge--xs bs-badge--sim">Educational Simulation · No Leverage / No Shorting</span>'}
            </div>
            <p class="text-[12px] text-on-surface-variant mt-0.5">
              Fictional event currency rates with live multi-currency settlement, derived cross-rate consistency, and <span class="font-num">0.1%</span> INR-equivalent conversion fee. Not an actual forex broker.
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-4 text-[11px]">
            <div>
              <div class="text-on-surface-variant text-[10px]">SIM FX INDEX</div>
              <div class="text-white font-num font-bold text-[14px]">${fxIdx.currentValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })} <span class="${fxIdx.pctChange >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(fxIdx.pctChange)}</span></div>
            </div>
            <div>
              <div class="text-on-surface-variant text-[10px]">MARKET STATUS</div>
              <div class="text-primary font-bold text-[13px]">${esc(state.marketStatus)}${state.forexSpreadMultiplier > 1 ? ` (Spread <span class="font-num">${state.forexSpreadMultiplier}x</span>)` : ''}</div>
            </div>
            <div>
              <div class="text-on-surface-variant text-[10px]">AVAILABLE INR CASH</div>
              <div class="text-white font-num font-bold text-[14px]">${fmtINR(summary.freeCash)}</div>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2 mt-3 pt-3 border-t border-outline">
          ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'TOTAL PAIRS', valueHtml: `<span class="font-num">${pairs.length}</span> Pairs` })}
          ${renderCard({ variant: 'terminal', tone: 'positive', label: 'STRONGEST CUR.', logoHtml: strength.strongest && global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: strength.strongest.code, name: strength.strongest.name, assetType: 'FOREX', size: 18 }) : '', valueHtml: strength.strongest ? `${strength.strongest.code} (<span class="font-num">${fmtSignedPct(strength.strongest.strengthPct)}</span>)` : '--' })}
          ${renderCard({ variant: 'terminal', tone: 'negative', label: 'WEAKEST CUR.', logoHtml: strength.weakest && global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: strength.weakest.code, name: strength.weakest.name, assetType: 'FOREX', size: 18 }) : '', valueHtml: strength.weakest ? `${strength.weakest.code} (<span class="font-num">${fmtSignedPct(strength.weakest.strengthPct)}</span>)` : '--' })}
          ${renderCard({ variant: 'terminal', tone: 'cyan', label: 'FX PORTFOLIO (INR)', value: fmtINR(summary.fxMarketValueInr, 0) })}
          ${renderCard({ variant: 'perf', layout: 'standard', tone: resolveTone(summary.fxUnrealizedPnL), label: 'FX UNREALIZED P&L', value: fmtSignedINR(summary.fxUnrealizedPnL), valueSizeClass: 'text-[14px] font-bold' })}
          ${renderCard({ variant: 'perf', layout: 'standard', tone: resolveTone(summary.fxRealizedPnL), label: 'FX REALIZED P&L', value: fmtSignedINR(summary.fxRealizedPnL), valueSizeClass: 'text-[14px] font-bold' })}
          ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'CROSS-RATE INVARIANT', numeric: false, value: 'EUR/USD = EUR/INR÷USD/INR', sub: 'Zero Triangular Arb', valueSizeClass: 'text-[11px] font-bold', className: 'col-span-2' })}
        </div>
      </div>

      <!-- Filter & Search Controls -->
      <div class="terminal-panel p-3 mb-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div class="flex items-center flex-wrap gap-1.5">${filterBtns}</div>
        <div class="flex flex-wrap items-center gap-2">
          <select id="fx-sort-select" onchange="setForexSort(this.value)" class="bg-[#060708] border border-outline rounded px-2.5 py-1.5 text-[11px] text-white outline-none">
            <option value="default" ${sortVal === 'default' ? 'selected' : ''}>Sort: Default</option>
            <option value="gainers" ${sortVal === 'gainers' ? 'selected' : ''}>Top Gainers (%)</option>
            <option value="losers" ${sortVal === 'losers' ? 'selected' : ''}>Top Losers (%)</option>
            <option value="volatility" ${sortVal === 'volatility' ? 'selected' : ''}>Highest Volatility</option>
          </select>
          <input id="fx-search-input" type="text" value="${esc(searchVal)}" oninput="setForexSearch(this.value)" placeholder="Search USD/INR, EUR..." class="bg-[#060708] border border-outline focus:border-[#4c8f9c] rounded px-3 py-1.5 text-[11px] text-white w-48 outline-none"/>
          ${global.CardUI && global.CardUI.renderViewModeToggle ? global.CardUI.renderViewModeToggle(state.ui.fxViewMode || 'cards', 'setForexViewMode') : ''}
        </div>
      </div>

      <!-- 7 Currency Pairs Showcase (Cards | Table) -->
      <div class="terminal-panel overflow-hidden mb-3">
        <div class="panel-header justify-between">
          <span>CURRENCY PAIR QUOTES (<span class="font-num">${filtered.length}</span> OF <span class="font-num">7</span> SIMULATION PAIRS)</span>
          <span class="text-[10px] text-on-surface-variant">Click any pair to open Detail Terminal, Charts &amp; Conversion Order Panel</span>
        </div>
        ${(state.ui.fxViewMode || 'cards') === 'cards' ? `
          <div class="p-3">
            ${filtered.length === 0 ? `
              <div class="py-10 text-center text-on-surface-variant text-[12px]">No currency pairs match the active filter.</div>
            ` : `
              <div class="bs-entity-grid bs-entity-grid--4">
                ${filtered.map((p) => {
                  const up = p.pctChange >= 0;
                  return global.CardUI && global.CardUI.renderEntityCard ? global.CardUI.renderEntityCard({
                    assetType: 'FOREX',
                    logoAssetType: 'FOREX',
                    symbol: p.id,
                    name: p.id,
                    history: p.history,
                    onclick: `openForexDetail('${p.id}')`,
                    idTagHtml: `<span class="text-[11px] font-medium text-[#8b9aa8]">${esc(p.name)}</span>`,
                    categoryBadgeHtml: `<span class="bs-ev-sector-pill">${p.isCrossPair ? 'Cross Pair' : 'INR Spot'}</span>`,
                    topRightHtml: p.frozen ? '<span class="bs-badge bs-badge--xs bs-badge--error">Frozen</span>' : '',
                    price: fmtRate(p.currentPrice, p),
                    changeHtml: `${up ? '▲' : '▼'} ${p.absChange >= 0 ? '+' : ''}${p.absChange.toFixed(p.decimals)} (${fmtSignedPct(p.pctChange)})`,
                    metrics: [
                      { label: 'Bid Rate', value: fmtRate(p.bidPrice, p), tone: 'positive' },
                      { label: 'Ask Rate', value: fmtRate(p.askPrice, p), tone: 'negative' },
                      { label: 'Session Range', value: `${p.dayLow.toFixed(p.decimals)} – ${p.dayHigh.toFixed(p.decimals)}` },
                      { label: 'Volatility', value: p.volatilityLabel }
                    ],
                    ctaLabel: 'FX Desk & Convert'
                  }) : '';
                }).join('')}
              </div>
            `}
          </div>
        ` : `
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-[12px] whitespace-nowrap">
            <thead class="bg-[#090b0e] text-on-surface-variant text-[10px] uppercase border-b border-outline">
              <tr>
                <th class="py-2.5 px-3">Pair</th>
                <th class="py-2.5 px-3">Currency Names &amp; Flags</th>
                <th class="py-2.5 px-3 text-right">Last Rate</th>
                <th class="py-2.5 px-3 text-right">Bid</th>
                <th class="py-2.5 px-3 text-right">Ask</th>
                <th class="py-2.5 px-3 text-right">Change</th>
                <th class="py-2.5 px-3 text-right">% Change</th>
                <th class="py-2.5 px-3 text-right">Session High / Low</th>
                <th class="py-2.5 px-3 text-center">Volatility</th>
                <th class="py-2.5 px-3 text-center">Status</th>
                <th class="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${filtered.map((p) => {
                const up = p.pctChange >= 0;
                return `
                  <tr onclick="openForexDetail('${p.id}')" class="hover:bg-[#11161d] cursor-pointer transition-colors">
                    <td class="py-2.5 px-3 font-bold text-white">
                      <span class="inline-flex items-center gap-2">
                        ${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: p.id, name: p.name, assetType: 'FOREX', size: 22 }) : ''}
                        <span>${esc(p.id)}</span>
                      </span>
                      ${p.isCrossPair ? (global.BadgeUI ? global.BadgeUI.render({ label: 'Cross', variant: 'info', size: 'xs', className: 'ml-1' }) : '<span class="ml-1 bs-badge bs-badge--xs bs-badge--info">Cross</span>') : ''}
                    </td>
                    <td class="py-2.5 px-3 text-on-surface-variant">${esc(p.name)}</td>
                    <td class="py-2.5 px-3 text-right font-num text-white font-bold">${fmtRate(p.currentPrice, p)}</td>
                    <td class="py-2.5 px-3 text-right font-num text-tertiary">${fmtRate(p.bidPrice, p)}</td>
                    <td class="py-2.5 px-3 text-right font-num text-error">${fmtRate(p.askPrice, p)}</td>
                    <td class="py-2.5 px-3 text-right font-num ${up ? 'text-tertiary' : 'text-error'}">${p.absChange >= 0 ? '+' : ''}${p.absChange.toFixed(p.decimals)}</td>
                    <td class="py-2.5 px-3 text-right font-num font-bold ${up ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(p.pctChange)}</td>
                    <td class="py-2.5 px-3 text-right font-num text-on-surface-variant">${p.dayHigh.toFixed(p.decimals)} / ${p.dayLow.toFixed(p.decimals)}</td>
                    <td class="py-2.5 px-3 text-center text-white">${esc(p.volatilityLabel)}</td>
                    <td class="py-2.5 px-3 text-center">${p.frozen ? (global.BadgeUI ? global.BadgeUI.render({ label: 'Frozen', variant: 'error', size: 'xs', icon: 'cancel' }) : '<span class="bs-badge bs-badge--xs bs-badge--error">Frozen</span>') : (global.BadgeUI ? global.BadgeUI.renderMarketStatus(state.marketStatus, { size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--success">${esc(state.marketStatus)}</span>`)}</td>
                    <td class="py-2.5 px-3 text-right">
                      <button onclick="event.stopPropagation(); openForexDetail('${p.id}')" class="bs-btn-accent py-1 px-2.5 text-[10px]">CONVERT</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
        `}
      </div>

      <!-- Currency Strength Dashboard + Multi-Currency Wallet -->
      <div class="grid grid-cols-1 xl:grid-cols-12 gap-3 mb-3">
        <div class="xl:col-span-5 terminal-panel p-4 space-y-3">
          <div class="flex items-center justify-between border-b border-outline pb-2">
            <span class="text-[12px] font-bold text-white">CURRENCY STRENGTH DASHBOARD</span>
            <span class="text-[10px] text-primary">DERIVED FROM LIVE FX RATES</span>
          </div>
          <div class="space-y-2.5">
            ${strength.ranked.map((s) => {
              const up = s.strengthPct >= 0;
              const barW = Math.min(100, Math.max(8, Math.round(50 + s.strengthPct * 12)));
              return `
                <div class="bs-card bs-card--terminal ${up ? 'is-positive' : 'is-negative'}">
                  <div class="flex items-center justify-between text-[11px]">
                    <span class="font-bold text-white inline-flex items-center gap-2">${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: s.code, name: s.name, assetType: 'FOREX', size: 18 }) : esc(s.flag)} ${esc(s.code)} <span class="text-on-surface-variant font-normal">(${esc(s.name)})</span></span>
                    <span class="font-bold ${up ? 'text-[#6ec498]' : 'text-[#df838d]'}"><span class="font-num">${fmtSignedPct(s.strengthPct)}</span> <span class="text-on-surface-variant font-normal">vs basket</span></span>
                  </div>
                  <div class="w-full h-1.5 bg-[#141921] rounded mt-1.5 overflow-hidden">
                    <div class="h-full rounded" style="width:${barW}%;background:${up ? '#59b586' : '#d4737e'};"></div>
                  </div>
                  <div class="flex justify-between text-[10px] text-on-surface-variant mt-1">
                    <span>Policy Rate: <span class="font-num">${s.policyRatePct.toFixed(2)}%</span> • ${s.code === 'INR' ? 'Base Settlement' : `<span class="font-num">₹${s.inrRate.toFixed(s.code === 'JPY' ? 4 : 2)}</span>`}</span>
                    <span>vs INR: <span class="font-num">${fmtSignedPct(s.vsInrPct)}</span></span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <div class="xl:col-span-7 terminal-panel p-4 space-y-3">
          <div class="flex items-center justify-between border-b border-outline pb-2">
            <span class="text-[12px] font-bold text-white">TEAM MULTI-CURRENCY WALLET (INR SETTLED)</span>
            <span class="text-[10px] text-on-surface-variant">Team: <span class="font-num">${esc(state.teamId || 'TEAM-01')}</span></span>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-[11px]">
              <thead class="bg-[#0b0e12] text-on-surface-variant border-b border-outline uppercase text-[10px]">
                <tr>
                  <th class="py-2 px-2.5">Currency</th>
                  <th class="py-2 px-2.5 text-right">Balance</th>
                  <th class="py-2 px-2.5 text-right">Avg Acq. Rate</th>
                  <th class="py-2 px-2.5 text-right">Live INR Rate</th>
                  <th class="py-2 px-2.5 text-right">INR Market Val</th>
                  <th class="py-2 px-2.5 text-right">Unrealized / Realized</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-outline">
                <tr class="bg-[#090d12]">
                  <td class="py-2 px-2.5 font-bold text-primary"><span class="inline-flex items-center gap-2">${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: 'INR', name: 'Indian Rupee', assetType: 'FOREX', size: 18 }) : '🇮🇳'} INR (Shared Cash)</span></td>
                  <td class="py-2 px-2.5 text-right font-num text-white font-bold">${fmtINR(summary.freeCash)}</td>
                  <td class="py-2 px-2.5 text-right font-num text-on-surface-variant">₹1.00</td>
                  <td class="py-2 px-2.5 text-right font-num text-white">₹1.00</td>
                  <td class="py-2 px-2.5 text-right font-num text-white font-bold">${fmtINR(summary.freeCash)}</td>
                  <td class="py-2 px-2.5 text-right text-on-surface-variant">Primary Settlement</td>
                </tr>
                ${(summary.fxBalances || []).map((b) => `
                  <tr onclick="openForexDetail('${b.currency}/INR')" class="hover:bg-[#11161d] cursor-pointer">
                    <td class="py-2 px-2.5 font-bold text-white"><span class="inline-flex items-center gap-2">${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: b.currency, name: b.currency, assetType: 'FOREX', size: 18 }) : esc(b.meta.flag || '')} ${esc(b.currency)}</span></td>
                    <td class="py-2 px-2.5 text-right font-num text-white font-bold">${Number(b.balance).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}</td>
                    <td class="py-2 px-2.5 text-right font-num text-on-surface-variant">${b.balance > 0 ? `₹${b.avgAcquisitionRate.toFixed(b.currency === 'JPY' ? 4 : 2)}` : '--'}</td>
                    <td class="py-2 px-2.5 text-right font-num text-white">₹${b.currentInrRate.toFixed(b.currency === 'JPY' ? 4 : 2)}</td>
                    <td class="py-2 px-2.5 text-right font-num text-primary font-bold">${fmtINR(b.marketValueInr)}</td>
                    <td class="py-2 px-2.5 text-right">
                      <span class="font-num ${b.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error'} font-bold">${fmtSignedINR(b.unrealizedPnL)}</span>
                      <span class="text-on-surface-variant text-[10px] block">Real: <span class="font-num">${fmtSignedINR(b.realizedPnL)}</span></span>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- Economic Calendar & Forex News Wire -->
      <div class="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <div class="xl:col-span-7 terminal-panel overflow-hidden">
          <div class="panel-header justify-between">
            <span>ECONOMIC CALENDAR (CENTRAL BANKS &amp; MACRO RELEASES)</span>
            <span class="text-[10px] text-on-surface-variant"><span class="font-num">12</span> Scheduled Events • Admin-released Actuals</span>
          </div>
          <div class="overflow-x-auto max-h-80 overflow-y-auto">
            <table class="w-full text-left text-[11px]">
              <thead class="bg-[#0b0e12] text-on-surface-variant border-b border-outline uppercase text-[10px]">
                <tr>
                  <th class="py-2 px-2.5">Time</th>
                  <th class="py-2 px-2.5">Event</th>
                  <th class="py-2 px-2.5 text-center">Cur</th>
                  <th class="py-2 px-2.5 text-center">Imp</th>
                  <th class="py-2 px-2.5 text-right">Prev / Fcst</th>
                  <th class="py-2 px-2.5 text-right">Actual &amp; Reaction</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-outline">
                ${(state.economicCalendar || []).map((ev) => {
                  const impCls = ev.importance === 'HIGH' ? 'bg-error/20 text-error' : ev.importance === 'MEDIUM' ? 'bg-secondary/20 text-secondary' : 'bg-[#15181e] text-on-surface-variant';
                  return `
                    <tr>
                      <td class="py-2 px-2.5 font-num text-primary font-bold">${esc(ev.scheduledTime)}</td>
                      <td class="py-2 px-2.5"><div class="text-white font-bold">${esc(ev.event)}</div><div class="text-[10px] text-on-surface-variant">${esc(ev.region)}</div></td>
                      <td class="py-2 px-2.5 text-center font-bold text-white">${esc(ev.currency)}</td>
                      <td class="py-2 px-2.5 text-center">${global.BadgeUI ? global.BadgeUI.renderSeverityBadge(ev.importance, 'xs') : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(ev.importance)}</span>`}</td>
                      <td class="py-2 px-2.5 text-right font-num text-on-surface-variant">${esc(ev.previous)} / <span class="text-white">${esc(ev.forecast)}</span></td>
                      <td class="py-2 px-2.5 text-right">${ev.actual ? `<span class="font-num text-tertiary font-bold">${esc(ev.actual)}</span><div class="text-[10px] text-on-surface-variant">${esc(ev.reaction)}</div>` : '<span class="text-on-surface-variant">Scheduled</span>'}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="xl:col-span-5 terminal-panel overflow-hidden">
          <div class="panel-header justify-between">
            <span>FOREX NEWS &amp; CENTRAL BANK WIRE</span>
            <span class="text-[10px] text-on-surface-variant">Simultaneous Team Feed</span>
          </div>
          <div class="p-3 space-y-2.5 max-h-80 overflow-y-auto">
            ${(state.forexNews || []).map((n) => `
              <div class="p-2.5 rounded bg-[#060708] border border-outline">
                <div class="flex items-center justify-between text-[10px] mb-1">
                  <span class="text-primary font-bold"><span class="font-num">${esc(n.releaseTime || '')}</span> • ${esc((n.affectedCurrencies || []).join('/'))}</span>
                  ${global.BadgeUI ? global.BadgeUI.render({ label: n.impactMagnitude || n.importance, variant: n.importance === 'HIGH' ? 'error' : 'warning', size: 'xs', mono: /\d/.test(String(n.impactMagnitude || '')) }) : `<span class="bs-badge bs-badge--xs ${n.importance === 'HIGH' ? 'bs-badge--error' : 'bs-badge--warning'}">${esc(n.impactMagnitude || n.importance)}</span>`}
                </div>
                <div class="text-[12px] font-bold text-white leading-snug">${esc(n.headline)}</div>
                <div class="text-[11px] text-on-surface-variant mt-0.5 leading-snug">${esc(n.description)}</div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // INDIVIDUAL CURRENCY PAIR DETAIL PAGE (#view-forex-detail) — 6 TABS
  // =========================================================================
  function renderForexDetailView() {
    const container = document.getElementById('view-forex-detail');
    if (!container) return;

    const pair = getForexPair(state.ui.selectedForexPair) || getAllForexPairs()[0];
    if (!pair) return;

    const up = pair.pctChange >= 0;
    const activeTab = state.ui.forexDetailTab || 'overview';
    const summary = getPortfolioSummary();

    const tabs = [
      { id: 'overview', label: 'Overview' },
      { id: 'chart', label: 'Chart' },
      { id: 'fundamentals', label: 'Market Fundamentals' },
      { id: 'calendar', label: 'Economic Calendar' },
      { id: 'news', label: 'News' },
      { id: 'position', label: 'My Position' }
    ];

    let tabBody = '';
    if (activeTab === 'chart') tabBody = renderPairChartTab(pair);
    else if (activeTab === 'fundamentals') tabBody = renderPairFundamentalsTab(pair);
    else if (activeTab === 'calendar') tabBody = renderPairCalendarTab(pair);
    else if (activeTab === 'news') tabBody = renderPairNewsTab(pair);
    else if (activeTab === 'position') tabBody = renderPairPositionTab(pair, summary);
    else tabBody = renderPairOverviewTab(pair);

    const fxHeroHtml = global.CardUI && global.CardUI.renderDetailHeader
      ? global.CardUI.renderDetailHeader({
          assetType: 'FOREX',
          logoAssetType: 'FOREX',
          symbol: pair.id,
          backLabel: 'Forex Market',
          backOnclick: "navigateTo('markets/forex')",
          topLeftExtraHtml: global.BadgeUI ? global.BadgeUI.renderSimulationTag('Simulation FX Exchange', 'xs') : '<span class="bs-badge bs-badge--xs bs-badge--sim">Simulation FX Exchange</span>',
          topRightHtml: pair.frozen
            ? (global.BadgeUI ? global.BadgeUI.render({ label: 'Frozen', variant: 'error', size: 'xs', icon: 'cancel' }) : '<span class="bs-badge bs-badge--xs bs-badge--error">Frozen</span>')
            : (global.BadgeUI ? global.BadgeUI.renderMarketStatus(state.marketStatus, { size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--success">${esc(state.marketStatus)}</span>`),
          badgesHtml: [
            global.BadgeUI ? global.BadgeUI.render({ label: pair.id, variant: 'info', size: 'xs', mono: true }) : `<span class="bs-badge bs-badge--xs bs-badge--info font-num">${esc(pair.id)}</span>`,
            pair.isCrossPair ? (global.BadgeUI ? global.BadgeUI.render({ label: 'Derived Cross Pair', variant: 'sim', size: 'xs' }) : '<span class="bs-badge bs-badge--xs bs-badge--sim">Derived Cross Pair</span>') : ''
          ].filter(Boolean),
          title: pair.name,
          subtitleHtml: esc(pair.description),
          priceLabel: 'Exchange Rate',
          price: fmtRate(pair.currentPrice, pair),
          changeHtml: `<span class="${up ? 'text-[#6ec498]' : 'text-[#df838d]'}">${pair.absChange >= 0 ? '+' : ''}${pair.absChange.toFixed(pair.decimals)} (${fmtSignedPct(pair.pctChange)})</span>`,
          kpis: [
            { label: 'Bid / Ask', value: `${fmtRate(pair.bidPrice, pair)} / ${fmtRate(pair.askPrice, pair)}` },
            { label: 'Spread', value: pair.spread.toFixed(pair.decimals) },
            { label: 'High / Low', value: `${pair.dayHigh.toFixed(pair.decimals)} / ${pair.dayLow.toFixed(pair.decimals)}` }
          ],
          tabs,
          activeTab,
          tabHandler: 'setForexDetailTab',
          tabDataAttr: 'data-fx-tab'
        })
      : '';

    container.innerHTML = `
      <div class="space-y-3">
        ${fxHeroHtml}

        <div class="grid grid-cols-1 xl:grid-cols-12 gap-3">
          <div class="xl:col-span-8 space-y-3">
            ${tabBody}
          </div>
          <div class="xl:col-span-4">
            ${renderPersistentFxOrderPanel(pair, summary)}
          </div>
        </div>
      </div>
    `;

    if (activeTab === 'overview' || activeTab === 'chart') {
      mountForexChart(pair);
    }
  }

  function renderPairOverviewTab(pair) {
    const strength = ForexEngine.getCurrencyStrengths();
    const baseStr = strength.ranked.find((s) => s.code === pair.baseCurrency);
    const quoteStr = strength.ranked.find((s) => s.code === pair.quoteCurrency);

    return `
      <div class="terminal-panel p-4 space-y-4">
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
          ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'OPENING RATE', value: fmtRate(pair.openingPrice, pair), valueSizeClass: 'text-[15px] font-bold' })}
          ${renderCard({ variant: 'terminal', tone: 'amber', label: 'VOLATILITY', numeric: false, value: pair.volatilityLabel, valueSizeClass: 'text-[15px] font-bold' })}
          ${renderCard({ variant: 'perf', layout: 'standard', tone: baseStr ? resolveTone(baseStr.strengthPct) : 'neutral', label: `${pair.baseCurrency} STRENGTH`, logoHtml: global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: pair.baseCurrency, name: pair.baseCurrency, assetType: 'FOREX', size: 20 }) : '', value: baseStr ? fmtSignedPct(baseStr.strengthPct) : '--', valueSizeClass: 'text-[16px] font-bold' })}
          ${renderCard({ variant: 'perf', layout: 'standard', tone: quoteStr ? resolveTone(quoteStr.strengthPct) : 'neutral', label: `${pair.quoteCurrency} STRENGTH`, logoHtml: global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: pair.quoteCurrency, name: pair.quoteCurrency, assetType: 'FOREX', size: 20 }) : '', value: quoteStr ? fmtSignedPct(quoteStr.strengthPct) : '--', valueSizeClass: 'text-[16px] font-bold' })}
        </div>
        <div class="h-[260px] bg-[#060708] border border-outline rounded p-2">
          <canvas id="fx-pair-chart-canvas" class="w-full h-full"></canvas>
        </div>
      </div>
    `;
  }

  function renderPairChartTab(pair) {
    const timeframes = [
      { id: '5M', label: '1M' },
      { id: '15M', label: '5M' },
      { id: '30M', label: '15M' },
      { id: '1H', label: '1H' },
      { id: '1D', label: 'Event Session' }
    ];
    return `
      <div class="terminal-panel p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-1.5">
            ${['area', 'line', 'candlestick'].map((tp) => `
              <button onclick="setFxChartType('${tp}')" class="px-2.5 py-1 rounded text-[11px] uppercase cursor-pointer border ${fxUiState.chartType === tp ? 'bg-[#192f37] border-[#4b8a98] text-[#dff2f6] font-semibold' : 'bg-[#060708] text-on-surface-variant border-outline'}">${tp}</button>
            `).join('')}
          </div>
          <div class="flex items-center gap-1.5">
            ${timeframes.map((tf) => `
              <button onclick="setFxTimeframe('${tf.id}')" class="px-2.5 py-1 rounded text-[11px] ${tf.id !== '1D' ? 'font-num' : ''} cursor-pointer border ${fxUiState.timeframe === tf.id ? 'bg-[#192f37] border-[#4b8a98] text-[#dff2f6] font-semibold' : 'bg-[#060708] text-on-surface-variant border-outline'}">${tf.label}</button>
            `).join('')}
          </div>
        </div>
        <div class="h-[340px] bg-[#060708] border border-outline rounded p-2">
          <canvas id="fx-pair-chart-canvas" class="w-full h-full"></canvas>
        </div>
      </div>
    `;
  }

  function renderPairFundamentalsTab(pair) {
    const baseMeta = CURRENCY_META[pair.baseCurrency] || { code: pair.baseCurrency, factors: [] };
    const quoteMeta = CURRENCY_META[pair.quoteCurrency] || { code: pair.quoteCurrency, factors: [] };
    const baseF = (state.currencyFactors && state.currencyFactors[pair.baseCurrency]) || baseMeta;
    const quoteF = (state.currencyFactors && state.currencyFactors[pair.quoteCurrency]) || quoteMeta;
    const rateDiff = round2((baseF.ratePct || baseMeta.policyRatePct) - (quoteF.ratePct || quoteMeta.policyRatePct));

    return `
      <div class="terminal-panel p-4 space-y-4">
        <div class="p-3 rounded bg-[#060708] border border-outline flex items-center justify-between text-[12px]">
          <span class="text-on-surface-variant">Policy Interest Rate Differential (${esc(pair.baseCurrency)} − ${esc(pair.quoteCurrency)}):</span>
          <span class="font-num font-bold ${rateDiff >= 0 ? 'text-tertiary' : 'text-error'}">${rateDiff >= 0 ? '+' : ''}${rateDiff.toFixed(2)}%</span>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          ${[
            { meta: baseMeta, fac: baseF, role: 'BASE CURRENCY' },
            { meta: quoteMeta, fac: quoteF, role: 'QUOTE CURRENCY' }
          ].map((x) => `
            <div class="bg-[#060708] border border-outline rounded p-3.5 space-y-2">
              <div class="text-[10px] text-primary font-bold">${x.role}</div>
              <div class="text-[15px] font-bold text-white">${esc(x.meta.flag)} ${esc(x.meta.code)} — ${esc(x.meta.name)}</div>
              <div class="text-[11px] text-on-surface-variant">${esc(x.meta.centralBank)} • Rate: <strong class="font-num text-white">${Number(x.fac.ratePct || x.meta.policyRatePct).toFixed(2)}%</strong> • CPI: <strong class="font-num text-white">${Number(x.fac.inflationPct || x.meta.inflationPct).toFixed(1)}%</strong></div>
              <ul class="list-disc pl-4 text-[11px] text-on-surface-variant space-y-1 pt-1">
                ${(x.meta.factors || []).map((f) => `<li>${esc(f)}</li>`).join('')}
              </ul>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function renderPairCalendarTab(pair) {
    const relevant = (state.economicCalendar || []).filter((e) => e.currency === pair.baseCurrency || e.currency === pair.quoteCurrency);
    return `
      <div class="terminal-panel p-4 space-y-4">
        <div class="text-[12px] font-bold text-white border-b border-outline pb-2">SCHEDULED RELEASES FOR ${esc(pair.baseCurrency)} &amp; ${esc(pair.quoteCurrency)}</div>
        <div class="space-y-2">
          ${relevant.map((ev) => `
            <div class="p-3 rounded bg-[#060708] border border-outline flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div>
                <span class="font-num text-primary font-bold">${esc(ev.scheduledTime)}</span> · <strong class="text-white">${esc(ev.event)}</strong>
                ${global.BadgeUI ? global.BadgeUI.render({ label: ev.currency, variant: 'neutral', size: 'xs', className: 'ml-1.5' }) : `<span class="ml-1.5 bs-badge bs-badge--xs bs-badge--neutral">${esc(ev.currency)}</span>`}
              </div>
              <div class="text-right">
                <span class="text-on-surface-variant">Prev <span class="font-num">${esc(ev.previous)}</span> | Fcst <span class="font-num">${esc(ev.forecast)}</span></span>
                ${ev.actual ? `<span class="ml-2 text-tertiary font-bold">Actual: <span class="font-num">${esc(ev.actual)}</span></span>` : '<span class="ml-2 text-secondary">Scheduled</span>'}
              </div>
            </div>
          `).join('')}
        </div>

        <div class="text-[11px] font-bold text-white pt-2 border-t border-outline">EVENT-WIDE TRADING SCHEDULE</div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px]">
          ${EVENT_SCHEDULE.map((w) => `
            <div class="p-2.5 rounded bg-[#060708] border border-outline">
              <div class="text-primary font-bold"><span class="font-num">${esc(w.time)}</span> — ${esc(w.label)}</div>
              <div class="text-on-surface-variant mt-0.5">${esc(w.desc)}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function renderPairNewsTab(pair) {
    const items = (state.forexNews || []).filter((n) =>
      !n.affectedCurrencies || n.affectedCurrencies.includes(pair.baseCurrency) || n.affectedCurrencies.includes(pair.quoteCurrency)
    );
    return `
      <div class="terminal-panel p-4 space-y-2.5">
        <div class="text-[12px] font-bold text-white border-b border-outline pb-2">NEWS AFFECTING ${esc(pair.id)}</div>
        ${items.map((n) => `
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="flex items-center justify-between text-[10px] mb-1">
              <span class="text-primary font-bold"><span class="font-num">${esc(n.releaseTime || '')}</span> • ${esc((n.affectedCurrencies || []).join(' / '))}</span>
              <span class="text-secondary ${/\d/.test(String(n.impactMagnitude || '')) ? 'font-num ' : ''}font-bold">${esc(n.impactMagnitude || '')}</span>
            </div>
            <div class="text-[13px] font-bold text-white">${esc(n.headline)}</div>
            <div class="text-[11px] text-on-surface-variant mt-0.5">${esc(n.description)}</div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderPairPositionTab(pair, summary) {
    const baseBal = (summary.fxBalances || []).find((b) => b.currency === pair.baseCurrency);
    const quoteBal = pair.quoteCurrency === 'INR'
      ? { balance: summary.freeCash, marketValueInr: summary.freeCash, avgAcquisitionRate: 1 }
      : (summary.fxBalances || []).find((b) => b.currency === pair.quoteCurrency);
    const pairTxns = (state.transactions || []).filter((t) => t.ticker === pair.id);

    return `
      <div class="terminal-panel p-4 space-y-4">
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12px]">
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">BASE BALANCE (${esc(pair.baseCurrency)})</div>
            <div class="text-primary font-bold text-[18px] mt-0.5"><span class="font-num">${baseBal ? Number(baseBal.balance).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 }) : '0.00'}</span> ${esc(pair.baseCurrency)}</div>
            <div class="text-[11px] text-on-surface-variant mt-1">INR Value: <strong class="font-num text-white">${fmtINR(baseBal ? baseBal.marketValueInr : 0)}</strong></div>
            <div class="text-[11px] ${baseBal && baseBal.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error'}">Unrealized P&amp;L: <span class="font-num">${fmtSignedINR(baseBal ? baseBal.unrealizedPnL : 0)}</span></div>
          </div>
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">QUOTE BALANCE (${esc(pair.quoteCurrency)})</div>
            <div class="text-white font-bold text-[18px] mt-0.5"><span class="font-num">${quoteBal ? Number(quoteBal.balance).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 }) : '0.00'}</span> ${esc(pair.quoteCurrency)}</div>
            <div class="text-[11px] text-on-surface-variant mt-1">INR Value: <strong class="font-num text-white">${fmtINR(quoteBal ? quoteBal.marketValueInr : 0)}</strong></div>
            <div class="text-[11px] text-on-surface-variant">${pair.isCrossPair ? `Required to BUY ${pair.baseCurrency}` : 'Shared INR settlement cash'}</div>
          </div>
        </div>

        <div class="bg-[#060708] border border-outline rounded overflow-hidden">
          <div class="px-3 py-2 border-b border-outline text-[11px] font-bold text-white">FX CONVERSION LEDGER (${esc(pair.id)})</div>
          ${pairTxns.length === 0 ? `
            <div class="p-4 text-center text-[11px] text-on-surface-variant">No conversions recorded for ${esc(pair.id)} yet.</div>
          ` : `
            <table class="w-full text-left text-[11px]">
              <thead class="bg-[#0b0e12] text-on-surface-variant border-b border-outline">
                <tr>
                  <th class="py-2 px-3">Txn / Team</th>
                  <th class="py-2 px-3">Side</th>
                  <th class="py-2 px-3 text-right">Qty (${esc(pair.baseCurrency)})</th>
                  <th class="py-2 px-3 text-right">Rate</th>
                  <th class="py-2 px-3 text-right">Gross (${esc(pair.quoteCurrency)})</th>
                  <th class="py-2 px-3 text-right">Fee (INR)</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-outline">
                ${pairTxns.map((t) => `
                  <tr>
                    <td class="py-2 px-3 font-num text-white">${esc(t.id)} (${esc(t.teamId || 'TEAM-01')})</td>
                    <td class="py-2 px-3 font-bold ${t.side === 'BUY' ? 'text-tertiary' : 'text-error'}">${esc(t.side)}</td>
                    <td class="py-2 px-3 text-right font-num text-white">${Number(t.quantity).toLocaleString('en-IN')}</td>
                    <td class="py-2 px-3 text-right font-num text-white">${Number(t.executionRate || t.price).toFixed(pair.decimals)}</td>
                    <td class="py-2 px-3 text-right font-num text-primary">${fmtQuoteAmt(t.grossValue, pair.quoteCurrency)}</td>
                    <td class="py-2 px-3 text-right font-num text-secondary">${fmtINR(t.fee)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          `}
        </div>
      </div>
    `;
  }

  function renderPersistentFxOrderPanel(pair, summary) {
    const form = getFormState();
    const preview = validateAndPreviewOrder({
      side: form.side,
      ticker: pair.id,
      orderType: form.orderType,
      quantity: form.quantity,
      limitPrice: form.limitPrice
    });
    const tradingAllowed = (state.marketStatus === 'OPEN' || state.marketStatus === 'EMERGENCY TRADING') && !pair.frozen && !state.forexSettlementDelayActive;
    const isBuy = form.side === 'BUY';
    const quoteBal = pair.quoteCurrency === 'INR'
      ? fmtINR(summary.freeCash)
      : `${getFxBalance(pair.quoteCurrency).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} ${pair.quoteCurrency}`;
    const baseBal = `${getFxBalance(pair.baseCurrency).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })} ${pair.baseCurrency}`;
    const needsQuoteConversion = isBuy && pair.isCrossPair && getFxBalance(pair.quoteCurrency) < (preview.quoteAmount || 0);

    return `
      <div class="terminal-panel p-4 space-y-3">
        <div class="flex items-center justify-between border-b border-outline pb-2">
          <span class="text-white font-bold text-[13px]">CONVERT ${esc(pair.id)}</span>
          <span class="text-[10px] text-primary"><span class="font-num">0.1%</span> FEE (INR EQUIV.)</span>
        </div>

        ${!tradingAllowed ? `
          <div class="p-2.5 rounded bg-error/15 border border-error text-error text-[11px] font-bold">
            ${pair.frozen ? 'PAIR FROZEN' : state.forexSettlementDelayActive ? 'SETTLEMENT SUSPENDED' : `MARKET ${esc(state.marketStatus)}: Halted`}
          </div>
        ` : ''}

        <div class="grid grid-cols-2 gap-1 bg-[#060708] p-1 rounded border border-outline">
          <button onclick="setFxTradeSide('BUY')" class="py-2 rounded font-bold text-[12px] cursor-pointer ${isBuy ? 'bg-tertiary text-black' : 'text-on-surface-variant hover:text-white'}">BUY ${esc(pair.baseCurrency)}</button>
          <button onclick="setFxTradeSide('SELL')" class="py-2 rounded font-bold text-[12px] cursor-pointer ${!isBuy ? 'bg-error text-white' : 'text-on-surface-variant hover:text-white'}">SELL ${esc(pair.baseCurrency)}</button>
        </div>

        <div class="grid grid-cols-2 gap-1 bg-[#060708] p-1 rounded border border-outline">
          <button onclick="setFxTradeOrderType('MARKET')" class="py-1.5 rounded font-bold text-[11px] cursor-pointer ${form.orderType === 'MARKET' ? 'bg-primary text-black' : 'text-on-surface-variant hover:text-white'}">MARKET</button>
          <button onclick="setFxTradeOrderType('LIMIT')" class="py-1.5 rounded font-bold text-[11px] cursor-pointer ${form.orderType === 'LIMIT' ? 'bg-primary text-black' : 'text-on-surface-variant hover:text-white'}">LIMIT</button>
        </div>

        ${form.orderType === 'LIMIT' ? `
          <div>
            <div class="flex justify-between text-[10px] text-on-surface-variant mb-1">
              <span>LIMIT RATE (${esc(pair.quoteCurrency)}/${esc(pair.baseCurrency)})</span>
              <span>Mid: <span class="font-num">${fmtRate(pair.currentPrice, pair)}</span></span>
            </div>
            <input id="fx-trade-limit-input" type="number" step="0.0001" min="0.0001" value="${esc(form.limitPrice || pair.currentPrice)}" oninput="updateFxTradeLimit(this.value, '${pair.id}')" class="w-full bg-[#060708] border border-outline focus:border-primary rounded px-3 py-2 text-white font-num text-[13px] outline-none"/>
          </div>
        ` : ''}

        <div>
          <div class="flex justify-between text-[10px] text-on-surface-variant mb-1">
            <span>AMOUNT (${esc(pair.baseCurrency)})</span>
            <span>${isBuy ? `Avail: <span class="font-num">${quoteBal}</span>` : `Held: <span class="font-num">${baseBal}</span>`}</span>
          </div>
          <input id="fx-trade-qty-input" type="number" step="1" min="0.01" value="${esc(form.quantity)}" oninput="updateFxTradeQty(this.value, '${pair.id}')" class="w-full bg-[#060708] border border-outline focus:border-primary rounded px-3 py-2 text-white font-num text-[13px] outline-none"/>
          <div class="grid grid-cols-4 gap-1 mt-1.5">
            ${(pair.id === 'JPY/INR' ? [1000, 5000, 10000, 50000] : [100, 500, 1000, 2500]).map((q) => `
              <button onclick="setFxTradeQtyPreset(${q}, '${pair.id}')" class="py-1 rounded bg-[#141921] hover:border-primary border border-outline text-[10px] font-num text-on-surface-variant cursor-pointer">${q}</button>
            `).join('')}
          </div>
        </div>

        ${needsQuoteConversion ? `
          <div class="p-2.5 rounded bg-secondary/15 border border-secondary/50 text-[11px] space-y-1.5">
            <div class="text-secondary font-bold">Need ${esc(pair.quoteCurrency)} to trade ${esc(pair.id)}:</div>
            <button onclick="openForexDetail('${pair.quoteCurrency === 'JPY' ? 'JPY/INR' : `${pair.quoteCurrency}/INR`}')" class="w-full py-1.5 rounded bg-secondary text-black font-bold text-[10px] cursor-pointer">
              CONVERT INR → ${esc(pair.quoteCurrency)} FIRST →
            </button>
          </div>
        ` : ''}

        <div id="fx-trade-breakdown" class="bg-[#060708] p-3 rounded border border-outline space-y-1.5 text-[11px]">
          ${renderFxBreakdownHtml(preview, pair)}
        </div>

        <div id="fx-trade-error" class="${preview.valid ? 'hidden' : ''} p-2 rounded bg-error/15 border border-error/50 text-error text-[11px]">
          ${esc(preview.error)}
        </div>

        <button id="fx-trade-submit-btn" onclick="requestOrderConfirmation('${pair.id}')" ${(!preview.valid || !tradingAllowed) ? 'disabled' : ''} class="w-full py-2.5 rounded font-extrabold text-[12px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${isBuy ? 'bg-tertiary hover:bg-[#00c853] text-black' : 'bg-error hover:bg-[#d50000] text-white'}">
          ${isBuy ? `REVIEW BUY ${esc(pair.baseCurrency)}` : `REVIEW SELL ${esc(pair.baseCurrency)}`}
        </button>
      </div>
    `;
  }

  function renderFxBreakdownHtml(preview, pair) {
    const isBuy = preview.side === 'BUY';
    return `
      <div class="flex justify-between text-on-surface-variant"><span>Conversion Rate:</span><span class="text-white font-num font-bold">${fmtRate(preview.executionPrice, pair)}</span></div>
      <div class="flex justify-between text-on-surface-variant"><span>${isBuy ? 'Quote Required:' : 'Quote Received:'}</span><span class="text-white font-num">${fmtQuoteAmt(preview.quoteAmount, pair.quoteCurrency)}</span></div>
      <div class="flex justify-between text-on-surface-variant"><span>INR Equivalent Value:</span><span class="text-white font-num">${fmtINR(preview.inrEquivalent)}</span></div>
      <div class="flex justify-between text-on-surface-variant"><span>Transaction Fee (<span class="font-num">0.1%</span> INR):</span><span class="text-secondary font-num">${fmtINR(preview.fee)}</span></div>
      <div class="flex justify-between border-t border-outline pt-1.5 text-white font-bold">
        <span>${pair.isCrossPair ? 'Quote Conversion:' : isBuy ? 'Total INR Debit:' : 'Net INR Credit:'}</span>
        <span class="font-num ${isBuy ? 'text-primary' : 'text-tertiary'}">${pair.isCrossPair ? fmtQuoteAmt(preview.quoteAmount, pair.quoteCurrency) : fmtINR(preview.totalAmount)}</span>
      </div>
      <div class="flex justify-between text-on-surface-variant"><span>Est. INR Cash After:</span><span class="text-white font-num font-bold">${fmtINR(preview.estimatedRemainingCash)}</span></div>
    `;
  }

  function refreshFxBreakdown(pairId) {
    const pair = getForexPair(pairId);
    if (!pair) return;
    const form = getFormState();
    const preview = validateAndPreviewOrder({
      side: form.side,
      ticker: pair.id,
      orderType: form.orderType,
      quantity: form.quantity,
      limitPrice: form.limitPrice
    });
    const box = document.getElementById('fx-trade-breakdown');
    const err = document.getElementById('fx-trade-error');
    const btn = document.getElementById('fx-trade-submit-btn');
    const tradingAllowed = (state.marketStatus === 'OPEN' || state.marketStatus === 'EMERGENCY TRADING') && !pair.frozen && !state.forexSettlementDelayActive;
    if (box) box.innerHTML = renderFxBreakdownHtml(preview, pair);
    if (err) {
      err.textContent = preview.error || '';
      err.classList.toggle('hidden', preview.valid);
    }
    if (btn) btn.disabled = !preview.valid || !tradingAllowed;
  }

  function mountForexChart(pair) {
    const canvas = document.getElementById('fx-pair-chart-canvas');
    if (!canvas || !global.StockMarketChart || !pair) return;
    fxChartInstance = new global.StockMarketChart('fx-pair-chart-canvas', {
      ticker: pair.id,
      chartType: fxUiState.chartType,
      timeframe: fxUiState.timeframe
    });
  }

  // =========================================================================
  // GLOBAL WINDOW HANDLERS
  // =========================================================================
  global.setForexFilter = function (f) {
    state.ui.forexFilter = f || 'all';
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.setForexSort = function (s) {
    state.ui.forexSort = s || 'default';
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.setForexSearch = function (q) {
    state.ui.forexSearch = q || '';
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
    const inp = document.getElementById('fx-search-input');
    if (inp && typeof inp.focus === 'function') {
      inp.focus();
      const len = inp.value.length;
      if (typeof inp.setSelectionRange === 'function') inp.setSelectionRange(len, len);
    }
  };

  global.setForexDetailTab = function (tab) {
    state.ui.forexDetailTab = tab || 'overview';
    renderForexDetailView();
  };

  global.setFxChartType = function (tp) {
    fxUiState.chartType = tp || 'area';
    renderForexDetailView();
  };

  global.setFxTimeframe = function (tf) {
    fxUiState.timeframe = tf || '1D';
    renderForexDetailView();
  };

  global.setFxTradeSide = function (side) {
    getFormState().side = side === 'SELL' ? 'SELL' : 'BUY';
    renderForexDetailView();
  };

  global.setFxTradeOrderType = function (ot) {
    const form = getFormState();
    form.orderType = ot === 'LIMIT' ? 'LIMIT' : 'MARKET';
    const pair = getForexPair(state.ui.selectedForexPair);
    if (pair && form.orderType === 'LIMIT' && !form.limitPrice) form.limitPrice = pair.currentPrice;
    renderForexDetailView();
  };

  global.updateFxTradeQty = function (val, id) {
    getFormState().quantity = Number(val);
    refreshFxBreakdown(id);
  };

  global.setFxTradeQtyPreset = function (qty, id) {
    getFormState().quantity = qty;
    const inp = document.getElementById('fx-trade-qty-input');
    if (inp) inp.value = String(qty);
    refreshFxBreakdown(id);
  };

  global.updateFxTradeLimit = function (val, id) {
    getFormState().limitPrice = val;
    refreshFxBreakdown(id);
  };

  global.setForexViewMode = function (mode) {
    state.ui.fxViewMode = mode === 'table' ? 'table' : 'cards';
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.ForexUI = {
    fxUiState,
    renderForexMarketSection,
    renderForexDetailView,
    getFilteredAndSortedPairs
  };
})(typeof window !== 'undefined' ? window : globalThis);

