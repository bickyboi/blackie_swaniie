/**
 * Black Swan Terminal - Mutual Funds Marketplace & Fund Detail UI
 * Renders:
 * 1. Mutual Funds Landing Page (Overview metrics, Category filters, Search/Sort, 18 Fund Cards, Dealing Window Queue)
 * 2. Reusable 6-Tab Fund Detail Page (#view-mutual-fund-detail) + Subscription/Redemption Panel
 */
(function (global) {
  'use strict';

  const MutualFundsData = global.MutualFundsData;
  const MutualFundsEngine = global.MutualFundsEngine;
  const { esc, fmtINR, fmtSignedINR, fmtSignedPct } = global.MarketUtils;
  const { state, round2, getMutualFund, getAllMutualFunds } = global.MarketState;
  const { getPortfolioSummary } = global.PortfolioEngine;
  const { renderCard, resolveTone } = global.CardUI;

  let mfChartInstance = null;

  const mfFormState = global._mfTradeFormState || (global._mfTradeFormState = {
    fundId: 'MF-EQ-001',
    side: 'SUBSCRIBE', // SUBSCRIBE | REDEEM
    amount: 10000,
    units: 10,
    chartType: 'area',
    calcMode: 'LUMPSUM', // LUMPSUM | SIP
    calcAmount: 25000,
    calcReturnPct: 12.0,
    calcMonths: 12
  });

  function riskBadgeClass(riskLevel) {
    if (riskLevel === 'Low') return 'bs-badge bs-badge--xs bs-badge--success';
    if (riskLevel === 'Low to Moderate') return 'bs-badge bs-badge--xs bs-badge--info';
    if (riskLevel === 'Moderate') return 'bs-badge bs-badge--xs bs-badge--warning';
    return 'bs-badge bs-badge--xs bs-badge--error';
  }

  const RISK_RANK = {
    'Low': 1,
    'Low to Moderate': 2,
    'Moderate': 3,
    'High': 4,
    'Very High': 5
  };

  function getFilteredAndSortedFunds() {
    let list = getAllMutualFunds();
    const cat = state.ui.mfCategory || 'All';
    const risk = state.ui.mfRiskFilter || 'All';
    const search = (state.ui.mfSearch || '').trim().toLowerCase();
    const sort = state.ui.mfSort || 'default';

    if (cat !== 'All') {
      list = list.filter((f) => f.category === cat);
    }
    if (risk !== 'All') {
      list = list.filter((f) => f.riskLevel === risk);
    }
    if (search) {
      list = list.filter((f) =>
        f.id.toLowerCase().includes(search) ||
        f.name.toLowerCase().includes(search) ||
        f.category.toLowerCase().includes(search) ||
        f.subCategory.toLowerCase().includes(search)
      );
    }
    if (sort === 'return-desc') {
      list = [...list].sort((a, b) => b.pctChange - a.pctChange);
    } else if (sort === 'nav-desc') {
      list = [...list].sort((a, b) => b.currentNav - a.currentNav);
    } else if (sort === 'risk-asc') {
      list = [...list].sort((a, b) => (RISK_RANK[a.riskLevel] || 9) - (RISK_RANK[b.riskLevel] || 9));
    } else if (sort === 'expense-asc') {
      list = [...list].sort((a, b) => a.expenseRatioPct - b.expenseRatioPct);
    }
    return list;
  }

  // =========================================================================
  // 1. MUTUAL FUNDS LANDING PAGE
  // =========================================================================
  function renderMutualFundsSection() {
    const allFunds = getAllMutualFunds();
    const filtered = getFilteredAndSortedFunds();
    const summary = getPortfolioSummary();
    const mfSum = MutualFundsEngine.getMutualFundsPortfolioSummary();
    const activeCat = state.ui.mfCategory || 'All';
    const activeRisk = state.ui.mfRiskFilter || 'All';
    const searchVal = state.ui.mfSearch || '';
    const sortVal = state.ui.mfSort || 'default';
    const orders = state.mutualFundOrders || [];

    const catButtons = ['All', ...(MutualFundsData.MUTUAL_FUND_CATEGORIES || [])].map((c) => {
      const count = c === 'All' ? allFunds.length : allFunds.filter((f) => f.category === c).length;
      const active = activeCat === c;
      return `
        <button data-mf-cat="${esc(c)}" onclick="setMutualFundCategory('${esc(c)}')" class="px-2.5 py-1.5 rounded text-[11px] font-bold cursor-pointer border ${active ? 'bg-[#17202b] text-primary border-primary' : 'bg-[#060708] text-on-surface-variant border-outline hover:text-white'}">
          ${esc(c === 'All' ? 'All Funds' : c)} (<span class="font-num">${count}</span>)
        </button>
      `;
    }).join('');

    return `
      <!-- Mutual Funds Overview Header -->
      <div class="terminal-panel p-4 mb-3">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <h2 class="text-[18px] font-bold text-white tracking-tight uppercase">MUTUAL FUNDS MARKETPLACE</h2>
              ${global.BadgeUI ? global.BadgeUI.render({ labelHtml: '<span class="font-num">18</span> Funds · NAV Dealing Windows (<span class="font-num">15m</span> Sim)', variant: 'info', size: 'xs', dot: true }) : '<span class="bs-badge bs-badge--xs bs-badge--info">18 Funds</span>'}
            </div>
            <p class="text-[12px] text-on-surface-variant mt-0.5">
              Diversified NAV-based simulation funds across Equity, Debt, Hybrid, Gold, International &amp; Multi-Asset. Fund NAVs derive dynamically from underlying platform assets minus pro-rated expense ratios.
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-4 text-[11px] shrink-0">
            <div>
              <div class="text-on-surface-variant text-[10px]">AVAILABLE TEAM CASH</div>
              <div class="text-white font-num font-bold text-[14px]">${fmtINR(summary.freeCash)}</div>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-2 mt-3 pt-3 border-t border-outline">
          ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'AVAILABLE FUNDS', valueHtml: `<span class="font-num">${mfSum.totalFunds}</span> Funds` })}
          ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'TOTAL TEAM INVESTED', value: fmtINR(mfSum.totalInvested, 0) })}
          ${renderCard({ variant: 'terminal', tone: 'cyan', label: 'CURRENT PORTFOLIO VALUE', value: fmtINR(mfSum.currentValue) })}
          ${renderCard({ variant: 'perf', layout: 'standard', tone: resolveTone(mfSum.unrealizedPnL), label: 'UNREALISED P&L', value: fmtSignedINR(mfSum.unrealizedPnL), valueSizeClass: 'text-[14px] font-bold' })}
          ${renderCard({ variant: 'perf', layout: 'standard', tone: resolveTone(mfSum.realizedPnL), label: 'REALISED P&L', value: fmtSignedINR(mfSum.realizedPnL), valueSizeClass: 'text-[14px] font-bold' })}
          ${renderCard({ variant: 'perf', layout: 'standard', tone: resolveTone(mfSum.avgReturnPct), label: 'AVG FUND RETURN', value: fmtSignedPct(mfSum.avgReturnPct), valueSizeClass: 'text-[14px] font-bold' })}
          ${renderCard({ variant: 'perf', layout: 'standard', tone: mfSum.bestFund ? resolveTone(mfSum.bestFund.pctChange) : 'neutral', label: 'BEST PERFORMER', numeric: false, logoHtml: mfSum.bestFund && global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: mfSum.bestFund.id, name: mfSum.bestFund.name, assetType: 'MUTUAL_FUND', size: 18 }) : '', valueHtml: mfSum.bestFund ? `<span class="font-num">${esc(mfSum.bestFund.id)}</span> (<span class="font-num">${fmtSignedPct(mfSum.bestFund.pctChange)}</span>)` : '--', valueSizeClass: 'text-[11.5px] font-bold' })}
        </div>
      </div>

      <!-- Category & Risk Filters, Search & Sort + Compact 18-Fund Table -->
      <div class="terminal-panel overflow-hidden mb-3">
        <div class="p-3 border-b border-outline bg-[#0b0e12] flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
          <div class="flex flex-wrap items-center gap-1.5">${catButtons}</div>
          <div class="flex flex-wrap items-center gap-2 text-[11px]">
            <input id="mf-search-input" type="text" value="${esc(searchVal)}" oninput="setMutualFundSearch(this.value)" placeholder="Search fund name or ID..." class="bg-[#060708] border border-outline focus:border-primary rounded px-2.5 py-1.5 text-white text-[11px] outline-none w-44"/>
            <select onchange="setMutualFundRiskFilter(this.value)" class="bg-[#060708] border border-outline rounded px-2.5 py-1.5 text-white text-[11px] outline-none cursor-pointer">
              <option value="All" ${activeRisk === 'All' ? 'selected' : ''}>Risk: All</option>
              <option value="Low" ${activeRisk === 'Low' ? 'selected' : ''}>Risk: Low</option>
              <option value="Low to Moderate" ${activeRisk === 'Low to Moderate' ? 'selected' : ''}>Risk: Low to Moderate</option>
              <option value="Moderate" ${activeRisk === 'Moderate' ? 'selected' : ''}>Risk: Moderate</option>
              <option value="High" ${activeRisk === 'High' ? 'selected' : ''}>Risk: High</option>
              <option value="Very High" ${activeRisk === 'Very High' ? 'selected' : ''}>Risk: Very High</option>
            </select>
            <select onchange="setMutualFundSort(this.value)" class="bg-[#060708] border border-outline rounded px-2.5 py-1.5 text-white text-[11px] outline-none cursor-pointer">
              <option value="default" ${sortVal === 'default' ? 'selected' : ''}>Sort: Catalogue</option>
              <option value="nav-desc" ${sortVal === 'nav-desc' ? 'selected' : ''}>Sort: Current NAV (High → Low)</option>
              <option value="return-desc" ${sortVal === 'return-desc' ? 'selected' : ''}>Sort: Event Return (High → Low)</option>
              <option value="risk-asc" ${sortVal === 'risk-asc' ? 'selected' : ''}>Sort: Risk (Low → High)</option>
            </select>
            ${global.CardUI && global.CardUI.renderViewModeToggle ? global.CardUI.renderViewModeToggle(state.ui.mfViewMode || 'cards', 'setMutualFundViewMode') : ''}
          </div>
        </div>

        ${(state.ui.mfViewMode || 'cards') === 'cards' ? `
          <div class="p-3">
            ${filtered.length === 0 ? `
              <div class="py-10 text-center text-on-surface-variant text-[12px]">No mutual funds match your filter.</div>
            ` : `
              <div class="bs-entity-grid">
                ${filtered.map((f) => {
                  const up = f.pctChange >= 0;
                  const riskPill = global.BadgeUI ? global.BadgeUI.renderRiskBadge(f.riskLevel, 'xs') : `<span class="${riskBadgeClass(f.riskLevel)}">${esc(f.riskLevel)}</span>`;
                  const allocMini = (f.allocations || []).slice(0, 2).map((a) => `${a.ticker} ${a.weightPct}%`).join(' · ');
                  return global.CardUI && global.CardUI.renderEntityCard ? global.CardUI.renderEntityCard({
                    assetType: 'MUTUAL_FUND',
                    logoAssetType: 'MUTUAL_FUND',
                    symbol: f.id,
                    name: f.name,
                    category: f.category,
                    history: f.navHistory,
                    onclick: `openMutualFundDetail('${f.id}')`,
                    idTagHtml: `<span class="text-[11px] font-num font-medium text-[#8b9aa8]">${esc(f.id)}</span>`,
                    categoryBadgeHtml: `<span class="bs-ev-sector-pill">${esc(f.category)}</span> ${riskPill}`,
                    subtitle: allocMini ? `${f.subCategory || f.category} · ${allocMini}` : f.objective,
                    price: `₹${f.currentNav.toFixed(4)}`,
                    unit: 'NAV',
                    changeHtml: `${up ? '▲' : '▼'} ${fmtSignedPct(f.pctChange)}`,
                    metrics: [
                      { label: 'Expense Ratio', value: `${f.expenseRatioPct.toFixed(2)}% p.a.` },
                      { label: 'Min Invest', value: fmtINR(f.minInvestment, 0) },
                      { label: 'Exit Load', value: `${Number(f.exitLoadPct || 0).toFixed(2)}%` },
                      { label: 'Status', value: f.status, tone: f.status === 'ACTIVE' ? 'positive' : 'negative' }
                    ],
                    ctaLabel: 'Research & Invest'
                  }) : '';
                }).join('')}
              </div>
            `}
          </div>
        ` : `
        <div id="mf-funds-table-wrap" class="overflow-x-auto max-h-[520px] overflow-y-auto">
          <table class="w-full text-left text-[11px] whitespace-nowrap">
            <thead class="sticky top-0 z-10 bg-[#090b0e] text-on-surface-variant text-[10px] uppercase border-b border-outline">
              <tr>
                <th class="py-2.5 px-3">Fund Name</th>
                <th class="py-2.5 px-3">Category</th>
                <th class="py-2.5 px-3 text-right">Current NAV</th>
                <th class="py-2.5 px-3 text-right">Event Return (%)</th>
                <th class="py-2.5 px-3 text-center">Risk</th>
                <th class="py-2.5 px-3">Asset Allocation Summary</th>
                <th class="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody id="mf-funds-tbody" class="divide-y divide-outline">
              ${filtered.length === 0 ? `
                <tr><td colspan="7" class="py-6 text-center text-on-surface-variant">No mutual funds match your filter.</td></tr>
              ` : filtered.map((f) => {
                const up = f.pctChange >= 0;
                const allocSummary = (f.allocations || []).slice(0, 3).map((a) => `${esc(a.ticker)} <span class="font-num">${a.weightPct}%</span>`).join(' • ');
                return `
                  <tr onclick="openMutualFundDetail('${f.id}')" class="hover:bg-[#11161d] cursor-pointer transition-colors">
                    <td class="py-2 px-3">
                      <div class="flex items-center gap-2.5">
                        ${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: f.id, name: f.name, assetType: 'MUTUAL_FUND', size: 24 }) : ''}
                        <div>
                          <div class="flex items-center gap-2">
                            <span class="font-num font-bold text-primary">${esc(f.id)}</span>
                            <span class="text-white font-semibold text-[12px]">${esc(f.name)}</span>
                            ${f.status === 'ACTIVE' ? (global.BadgeUI ? global.BadgeUI.render({ label: 'Active', variant: 'success', size: 'xs', dot: true }) : '<span class="bs-badge bs-badge--xs bs-badge--success">Active</span>') : (global.BadgeUI ? global.BadgeUI.renderOrderStatus(f.status, 'xs') : `<span class="bs-badge bs-badge--xs bs-badge--error">${esc(f.status)}</span>`)}
                          </div>
                          <div class="text-[10px] text-on-surface-variant">Exp: <span class="font-num">${f.expenseRatioPct.toFixed(2)}%</span> • Min: <span class="font-num">${fmtINR(f.minInvestment, 0)}</span></div>
                        </div>
                      </div>
                    </td>
                    <td class="py-2 px-3 text-on-surface-variant">${esc(f.category)}</td>
                    <td class="py-2 px-3 text-right font-num">
                      <div class="font-bold text-white text-[12px]">₹${f.currentNav.toFixed(4)}</div>
                      <div class="text-[10px] ${up ? 'text-tertiary' : 'text-error'}">${f.absChange >= 0 ? '+' : ''}₹${f.absChange.toFixed(2)}</div>
                    </td>
                    <td class="py-2 px-3 text-right font-num font-bold text-[12px] ${up ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(f.pctChange)}</td>
                    <td class="py-2 px-3 text-center">${global.BadgeUI ? global.BadgeUI.renderRiskBadge(f.riskLevel, 'xs') : `<span class="${riskBadgeClass(f.riskLevel)}">${esc(f.riskLevel)}</span>`}</td>
                    <td class="py-2 px-3 text-on-surface-variant text-[10px] max-w-xs truncate">${allocSummary}</td>
                    <td class="py-2 px-3 text-right">
                      <button onclick="event.stopPropagation(); openMutualFundDetail('${f.id}')" class="bs-btn-accent py-1 px-2.5 text-[10px]">INVEST →</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
        `}
      </div>

      <!-- NAV Dealing Window Orders Queue -->
      <div class="terminal-panel overflow-hidden">
        <div class="panel-header justify-between">
          <span>MUTUAL FUND DEALING WINDOW ORDERS (<span class="font-num">${orders.length}</span>)</span>
          <span class="text-[10px] text-on-surface-variant">Orders execute at next <span class="font-num">15</span>-min simulated NAV dealing window</span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-[11px] whitespace-nowrap">
            <thead class="bg-[#0b0e12] text-on-surface-variant border-b border-outline uppercase text-[10px]">
              <tr>
                <th class="py-2 px-3">Order ID</th>
                <th class="py-2 px-3">Fund</th>
                <th class="py-2 px-3">Side</th>
                <th class="py-2 px-3 text-right">Amount / Units</th>
                <th class="py-2 px-3 text-right">Applicable NAV</th>
                <th class="py-2 px-3 text-center">Status</th>
                <th class="py-2 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${orders.length === 0 ? `
                <tr><td colspan="7" class="py-5 text-center text-on-surface-variant">No Mutual Fund subscription or redemption orders submitted yet.</td></tr>
              ` : orders.slice(0, 12).map((o) => `
                <tr>
                  <td class="py-2 px-3 font-num font-bold text-primary">${esc(o.id)}</td>
                  <td class="py-2 px-3 text-white"><span class="font-num">${esc(o.fundId)}</span> — ${esc(o.fundName)}</td>
                  <td class="py-2 px-3 font-bold ${o.side === 'SUBSCRIBE' ? 'text-tertiary' : 'text-error'}">${esc(o.side)}</td>
                  <td class="py-2 px-3 text-right text-white">${o.side === 'SUBSCRIBE' ? `<span class="font-num">${fmtINR(o.amount)}</span>` : `<span class="font-num">${o.units.toFixed(4)}</span> units`}</td>
                  <td class="py-2 px-3 text-right text-white">${o.executedNav ? `<span class="font-num">₹${o.executedNav.toFixed(4)}</span>` : `Est. <span class="font-num">₹${o.submittedNav.toFixed(2)}</span>`}</td>
                  <td class="py-2 px-3 text-center">${global.BadgeUI ? global.BadgeUI.renderOrderStatus(o.status, 'xs') : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(o.status)}</span>`}</td>
                  <td class="py-2 px-3 text-right">${o.status === 'PENDING' ? `<button onclick="cancelMfOrder('${o.id}')" class="px-2 py-0.5 rounded bg-error/20 text-error text-[10px] font-bold cursor-pointer">CANCEL</button>` : '--'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 2. INDIVIDUAL FUND DETAIL PAGE (#view-mutual-fund-detail) — 6 TABS
  // =========================================================================
  function renderMutualFundDetailView() {
    const container = document.getElementById('view-mutual-fund-detail');
    if (!container) return;

    const fund = getMutualFund(state.ui.selectedMutualFund) || getAllMutualFunds()[0];
    if (!fund) return;
    mfFormState.fundId = fund.id;

    const activeTab = state.ui.mfDetailTab || 'overview';
    const summary = getPortfolioSummary();
    const holding = (state.portfolio.mfHoldings && state.portfolio.mfHoldings[fund.id]) || null;
    const up = fund.pctChange >= 0;

    const tabs = [
      { id: 'overview', label: 'Overview' },
      { id: 'performance', label: 'Performance' },
      { id: 'allocation', label: 'Portfolio Allocation' },
      { id: 'calculator', label: 'Return Calculator' },
      { id: 'risk', label: 'Risk Analysis' },
      { id: 'position', label: 'My Investment' }
    ];

    let tabBody = '';
    if (activeTab === 'allocation') tabBody = renderMfAllocationTab(fund);
    else if (activeTab === 'performance') tabBody = renderMfPerformanceTab(fund);
    else if (activeTab === 'calculator') tabBody = renderMfCalculatorTab(fund);
    else if (activeTab === 'risk') tabBody = renderMfRiskTab(fund);
    else if (activeTab === 'position') tabBody = renderMfPositionTab(fund, holding);
    else tabBody = renderMfOverviewTab(fund);

    const mfHeroHtml = global.CardUI && global.CardUI.renderDetailHeader
      ? global.CardUI.renderDetailHeader({
          assetType: 'MUTUAL_FUND',
          logoAssetType: 'MUTUAL_FUND',
          symbol: fund.id,
          category: fund.category,
          backLabel: 'Mutual Funds',
          backOnclick: "navigateTo('markets/mutual-funds')",
          topLeftExtraHtml: global.BadgeUI ? global.BadgeUI.renderSimulationTag('15-Min Simulated NAV Dealing', 'xs') : '<span class="bs-badge bs-badge--xs bs-badge--sim">Simulated NAV</span>',
          topRightHtml: `
            ${global.BadgeUI ? global.BadgeUI.render({ label: `${fund.category} · ${fund.subCategory}`, variant: 'neutral', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(fund.category)} · ${esc(fund.subCategory)}</span>`}
            ${fund.status === 'ACTIVE' ? (global.BadgeUI ? global.BadgeUI.render({ label: 'Active', variant: 'success', size: 'xs', dot: true }) : '<span class="bs-badge bs-badge--xs bs-badge--success">Active</span>') : (global.BadgeUI ? global.BadgeUI.renderOrderStatus(fund.status, 'xs') : `<span class="bs-badge bs-badge--xs bs-badge--error">${esc(fund.status)}</span>`)}
          `,
          badgesHtml: [
            global.BadgeUI ? global.BadgeUI.render({ label: fund.id, variant: 'info', size: 'xs', mono: true }) : `<span class="bs-badge bs-badge--xs bs-badge--info font-num">${esc(fund.id)}</span>`,
            global.BadgeUI ? global.BadgeUI.renderRiskBadge(fund.riskLevel, 'xs', 'Risk') : `<span class="${riskBadgeClass(fund.riskLevel)}">${esc(fund.riskLevel)} Risk</span>`
          ],
          title: fund.name,
          subtitleHtml: esc(fund.objective),
          priceLabel: 'Current NAV',
          price: `₹${fund.currentNav.toFixed(4)}`,
          changeHtml: `<span class="${up ? 'text-[#6ec498]' : 'text-[#df838d]'}">${fund.absChange >= 0 ? '+' : ''}₹${fund.absChange.toFixed(2)} (${fmtSignedPct(fund.pctChange)})</span>`,
          kpis: [
            { label: 'Prev NAV', value: `₹${fund.previousNav.toFixed(4)}` },
            { label: 'Expense Ratio', value: `${fund.expenseRatioPct.toFixed(2)}% p.a.` },
            { label: 'Min Invest', value: fmtINR(fund.minInvestment, 0), tone: 'cyan' }
          ],
          tabs,
          activeTab,
          tabHandler: 'setMutualFundDetailTab',
          tabDataAttr: 'data-mf-tab'
        })
      : '';

    container.innerHTML = `
      <div class="space-y-3">
        ${mfHeroHtml}

        <div class="grid grid-cols-1 xl:grid-cols-12 gap-3 items-start">
          <div class="xl:col-span-8 space-y-3">${tabBody}</div>
          <div class="xl:col-span-4">${renderPersistentMfOrderPanel(fund, holding, summary)}</div>
        </div>
      </div>
    `;

    if (activeTab === 'performance') {
      setTimeout(() => mountMfChart(fund), 10);
    }
  }

  function renderMfOverviewTab(fund) {
    return `
      <div class="terminal-panel p-4 space-y-4">
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          ${renderCard({ variant: 'info', tone: 'neutral', label: 'INITIAL NAV', value: `₹${fund.initialNav.toFixed(2)}`, valueSizeClass: 'text-[15px] font-bold' })}
          ${renderCard({ variant: 'info', tone: 'cyan', label: 'HIGHEST / LOWEST NAV', value: `₹${fund.dayHigh.toFixed(2)} / ₹${fund.dayLow.toFixed(2)}`, valueSizeClass: 'text-[12.5px] font-bold' })}
          ${renderCard({ variant: 'info', tone: 'amber', label: 'ANNUAL EXPENSE RATIO', value: `${fund.expenseRatioPct.toFixed(2)}%`, valueColorClass: 'text-[#d5a358]', valueSizeClass: 'text-[15px] font-bold' })}
          ${renderCard({ variant: 'info', tone: 'neutral', label: 'EXIT LOAD', value: `${fund.exitLoadPct.toFixed(2)}%`, valueSizeClass: 'text-[15px] font-bold' })}
        </div>
        <div class="p-3 rounded bg-[#060708] border border-outline text-[11px] text-on-surface-variant">
          <strong class="text-white block mb-1">UNDERLYING VALUATION &amp; DEALING MODEL</strong>
          Participants own fund units rather than direct underlying securities. NAVs are recalculated from underlying asset movements minus pro-rated fund expenses. Orders queue for the next <span class="font-num">15</span>-minute simulated NAV dealing window.
        </div>
      </div>
    `;
  }

  function renderMfAllocationTab(fund) {
    const colors = ['#00e5ff', '#00e676', '#ff9800', '#a371f7', '#ff3d57', '#8b949e'];
    return `
      <div class="terminal-panel p-4 space-y-4">
        <div class="flex justify-between text-[12px] font-bold text-white">
          <span>UNDERLYING PORTFOLIO ALLOCATION (<span class="font-num">100%</span> LOCKED)</span>
          <span class="text-primary"><span class="font-num">${(fund.allocations || []).length}</span> CONSTITUENTS</span>
        </div>
        <div class="w-full h-4 rounded overflow-hidden flex bg-[#060708] border border-outline">
          ${(fund.allocations || []).map((a, idx) => `
            <div title="${esc(a.ticker)}: ${a.weightPct}%" style="width:${a.weightPct}%;background:${colors[idx % colors.length]};" class="h-full"></div>
          `).join('')}
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-[11px]">
            <thead class="bg-[#0b0e12] text-on-surface-variant border-b border-outline uppercase text-[10px]">
              <tr>
                <th class="py-2 px-2.5">Asset Class</th>
                <th class="py-2 px-2.5">Underlying Ticker / Benchmark</th>
                <th class="py-2 px-2.5 text-right">Weight %</th>
                <th class="py-2 px-2.5 text-right">Current INR Value</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${(fund.allocations || []).map((a, idx) => {
                const val = MutualFundsEngine.getUnderlyingInrValue(a.ticker);
                const isNumTicker = /\d|-/.test(String(a.ticker || ''));
                return `
                  <tr>
                    <td class="py-2 px-2.5 text-white"><span class="inline-block w-2 h-2 rounded-full mr-1.5" style="background:${colors[idx % colors.length]};"></span>${esc(a.assetClass)}</td>
                    <td class="py-2 px-2.5 ${isNumTicker ? 'font-num ' : ''}font-bold text-primary">${esc(a.ticker)}</td>
                    <td class="py-2 px-2.5 text-right font-num text-white font-bold">${a.weightPct.toFixed(1)}%</td>
                    <td class="py-2 px-2.5 text-right font-num text-on-surface-variant">${fmtINR(val.valueInr)}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderMfPerformanceTab(fund) {
    return `
      <div class="terminal-panel p-4 space-y-3">
        <div class="flex items-center justify-between">
          <span class="text-[12px] font-bold text-white"><span class="font-num">${esc(fund.id)}</span> NAV HISTORY</span>
          <div class="flex gap-1.5">
            ${['area', 'line'].map((tp) => `
              <button onclick="setMfChartType('${tp}')" class="px-2.5 py-1 rounded text-[10px] uppercase cursor-pointer border ${mfFormState.chartType === tp ? 'bg-[#192f37] border-[#4b8a98] text-[#dff2f6] font-semibold' : 'bg-[#060708] text-on-surface-variant border-outline'}">${tp}</button>
            `).join('')}
          </div>
        </div>
        <div class="h-[260px] bg-[#060708] border border-outline rounded p-2">
          <canvas id="mf-detail-chart-canvas" class="w-full h-full"></canvas>
        </div>
        <div class="grid grid-cols-3 gap-2 text-[11px]">
          <div class="p-2.5 rounded bg-[#060708] border border-outline"><span class="text-on-surface-variant block text-[9px]">EVENT RETURN</span><strong class="font-num ${fund.pctChange >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(fund.pctChange)}</strong></div>
          <div class="p-2.5 rounded bg-[#060708] border border-outline"><span class="text-on-surface-variant block text-[9px]">HIGHEST NAV</span><strong class="font-num text-white">₹${fund.dayHigh.toFixed(4)}</strong></div>
          <div class="p-2.5 rounded bg-[#060708] border border-outline"><span class="text-on-surface-variant block text-[9px]">LOWEST NAV</span><strong class="font-num text-white">₹${fund.dayLow.toFixed(4)}</strong></div>
        </div>
      </div>
    `;
  }

  function renderMfRiskTab(fund) {
    return `
      <div class="terminal-panel p-4 space-y-3 text-[11px]">
        <div class="flex items-center justify-between p-3 rounded bg-[#060708] border border-outline">
          <span class="text-on-surface-variant">Risk Classification:</span>
          ${global.BadgeUI ? global.BadgeUI.renderRiskBadge(fund.riskLevel, 'sm') : `<span class="${riskBadgeClass(fund.riskLevel)}">${esc(fund.riskLevel)}</span>`}
        </div>
        <div class="p-3 rounded bg-[#060708] border border-outline text-on-surface-variant space-y-1.5">
          <div><strong class="text-white">Market &amp; Valuation Risk:</strong> Fund NAV moves strictly with its underlying assets (${esc(fund.category)}).</div>
          ${fund.category === 'International' ? '<div><strong class="text-white">Currency Risk:</strong> Underlying USD benchmarks are translated into INR via live USD/INR exchange rates.</div>' : ''}
          <div><strong class="text-white">Expense Drag:</strong> Annual expense ratio of <span class="font-num">${fund.expenseRatioPct.toFixed(2)}%</span> is pro-rated into NAV over simulated time and is not deducted from cash separately.</div>
        </div>
      </div>
    `;
  }

  function renderMfCalculatorTab(fund) {
    const isLump = mfFormState.calcMode !== 'SIP';
    const amt = Math.max(500, Number(mfFormState.calcAmount || 25000));
    const annualPct = Math.max(0, Number(mfFormState.calcReturnPct || 12));
    const months = Math.max(1, Math.min(120, Number(mfFormState.calcMonths || 12)));
    const netRate = Math.max(0, (annualPct - (fund.expenseRatioPct || 0)) / 100);
    let totalInvested = 0;
    let projectedVal = 0;
    if (isLump) {
      totalInvested = amt;
      projectedVal = round2(amt * Math.pow(1 + netRate, months / 12));
    } else {
      const mRate = netRate / 12;
      totalInvested = round2(amt * months);
      projectedVal = mRate > 0
        ? round2(amt * ((Math.pow(1 + mRate, months) - 1) / mRate) * (1 + mRate))
        : totalInvested;
    }
    const estGain = round2(projectedVal - totalInvested);

    return `
      <div class="terminal-panel p-4 space-y-4">
        <div class="flex items-center justify-between border-b border-outline pb-2">
          <span class="text-[12px] font-bold text-white">HYPOTHETICAL RETURN CALCULATOR (NO CASH IMPACT)</span>
          <span class="text-[10px] text-secondary">ASSUMPTIONS SEPARATE FROM LIVE NAV</span>
        </div>

        <div class="grid grid-cols-2 gap-1 bg-[#060708] p-1 rounded border border-outline">
          <button onclick="setMfCalcMode('LUMPSUM')" class="py-1.5 rounded font-bold text-[11px] cursor-pointer ${isLump ? 'bg-primary text-black' : 'text-on-surface-variant hover:text-white'}">LUMPSUM PROJECTION</button>
          <button onclick="setMfCalcMode('SIP')" class="py-1.5 rounded font-bold text-[11px] cursor-pointer ${!isLump ? 'bg-primary text-black' : 'text-on-surface-variant hover:text-white'}">SIP PROJECTION</button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px]">
          <div>
            <label class="text-[10px] text-on-surface-variant block mb-1">${isLump ? 'LUMPSUM AMOUNT (₹)' : 'MONTHLY SIP (₹)'}</label>
            <input type="number" min="500" step="500" value="${esc(amt)}" oninput="updateMfCalc('calcAmount', this.value)" class="w-full bg-[#060708] border border-outline rounded px-2.5 py-1.5 text-white font-num outline-none"/>
          </div>
          <div>
            <label class="text-[10px] text-on-surface-variant block mb-1">ASSUMED ANNUAL RETURN (%)</label>
            <input type="number" min="0" max="50" step="0.5" value="${esc(annualPct)}" oninput="updateMfCalc('calcReturnPct', this.value)" class="w-full bg-[#060708] border border-outline rounded px-2.5 py-1.5 text-white font-num outline-none"/>
          </div>
          <div>
            <label class="text-[10px] text-on-surface-variant block mb-1">HORIZON (MONTHS)</label>
            <input type="number" min="1" max="120" step="1" value="${esc(months)}" oninput="updateMfCalc('calcMonths', this.value)" class="w-full bg-[#060708] border border-outline rounded px-2.5 py-1.5 text-white font-num outline-none"/>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
          ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'HYPOTHETICAL INVESTED', value: fmtINR(totalInvested), valueSizeClass: 'text-[15px] font-bold' })}
          ${renderCard({ variant: 'perf', layout: 'standard', tone: resolveTone(estGain), labelHtml: `EST. NET GAIN (AFTER <span class="font-num">${fund.expenseRatioPct.toFixed(2)}%</span> EXP.)`, value: `+${fmtINR(estGain)}`, valueSizeClass: 'text-[15px] font-bold' })}
          ${renderCard({ variant: 'summary', tone: 'cyan', label: 'PROJECTED VALUE', value: fmtINR(projectedVal), valueColorClass: 'text-[#67b4c3]', valueSizeClass: 'text-[16px] font-bold' })}
        </div>
      </div>
    `;
  }

  function renderMfInfoTab(fund) {
    return `
      <div class="terminal-panel p-4 space-y-2 text-[11px]">
        <div class="flex justify-between p-2.5 rounded bg-[#060708] border border-outline"><span class="text-on-surface-variant">Fund ID:</span><strong class="font-num text-white">${esc(fund.id)}</strong></div>
        <div class="flex justify-between p-2.5 rounded bg-[#060708] border border-outline"><span class="text-on-surface-variant">Category:</span><strong class="text-white">${esc(fund.category)} (${esc(fund.subCategory)})</strong></div>
        <div class="flex justify-between p-2.5 rounded bg-[#060708] border border-outline"><span class="text-on-surface-variant">Minimum Investment:</span><strong class="font-num text-white">${fmtINR(fund.minInvestment, 0)}</strong></div>
        <div class="flex justify-between p-2.5 rounded bg-[#060708] border border-outline"><span class="text-on-surface-variant">Dealing Window:</span><strong class="text-primary">Every <span class="font-num">15</span> simulated minutes</strong></div>
        <div class="flex justify-between p-2.5 rounded bg-[#060708] border border-outline"><span class="text-on-surface-variant">Transaction Fee:</span><strong class="text-secondary"><span class="font-num">0.10%</span> (Shared Engine Convention)</strong></div>
      </div>
    `;
  }

  function renderMfPositionTab(fund, holding) {
    const units = holding ? holding.units : 0;
    const mv = round2(units * fund.currentNav);
    const cb = holding ? holding.costBasis : 0;
    const unrl = round2(mv - cb);
    const txns = (state.transactions || []).filter((t) => t.assetType === 'MUTUAL_FUND' && t.ticker === fund.id);

    return `
      <div class="terminal-panel p-4 space-y-4">
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
          ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'UNITS HELD', value: units.toFixed(4), valueSizeClass: 'text-[15px] font-bold' })}
          ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'AVG PURCHASE NAV', value: holding ? `₹${holding.avgPurchaseNav.toFixed(4)}` : '--', valueSizeClass: 'text-[15px] font-bold' })}
          ${renderCard({ variant: 'summary', tone: 'cyan', label: 'CURRENT VALUE', value: fmtINR(mv), valueColorClass: 'text-[#67b4c3]', valueSizeClass: 'text-[15px] font-bold' })}
          ${renderCard({ variant: 'perf', layout: 'standard', tone: resolveTone(unrl), label: 'UNREALISED P&L', value: fmtSignedINR(unrl), valueSizeClass: 'text-[15px] font-bold' })}
        </div>
        <div class="text-[12px] font-bold text-white border-t border-outline pt-3">FUND TRANSACTIONS (<span class="font-num">${txns.length}</span>)</div>
        ${txns.length === 0 ? '<div class="text-on-surface-variant text-[11px]">No processed Mutual Fund transactions in this scheme yet.</div>' : `
          <div class="space-y-1.5 text-[11px]">
            ${txns.map((t) => `
              <div class="p-2 rounded bg-[#060708] border border-outline flex justify-between">
                <span><strong class="${t.side === 'BUY' ? 'text-tertiary' : 'text-error'}">${esc(t.type)}</strong> · <span class="font-num">${t.quantity.toFixed(4)}</span> units @ <span class="font-num">₹${t.price.toFixed(4)}</span></span>
                <span class="text-white font-num font-bold">${fmtINR(t.totalAmount)}</span>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    `;
  }

  function renderPersistentMfOrderPanel(fund, holding, summary) {
    const isSub = mfFormState.side === 'SUBSCRIBE';
    const prev = MutualFundsEngine.previewMutualFundOrder({
      fundId: fund.id,
      side: mfFormState.side,
      amount: mfFormState.amount,
      units: mfFormState.units
    });
    const ownedUnits = holding ? holding.units : 0;

    return `
      <div class="terminal-panel p-4 space-y-3">
        <div class="flex items-center justify-between border-b border-outline pb-2">
          <span class="text-white font-bold text-[13px]">${isSub ? 'SUBSCRIBE' : 'REDEEM'} <span class="font-num">${esc(fund.id)}</span></span>
          <span class="text-[10px] text-primary"><span class="font-num">0.1%</span> FEE</span>
        </div>

        <div class="grid grid-cols-2 gap-1 bg-[#060708] p-1 rounded border border-outline">
          <button onclick="setMfTradeSide('SUBSCRIBE')" class="py-2 rounded font-bold text-[11px] cursor-pointer ${isSub ? 'bg-tertiary text-black' : 'text-on-surface-variant hover:text-white'}">SUBSCRIBE</button>
          <button onclick="setMfTradeSide('REDEEM')" class="py-2 rounded font-bold text-[11px] cursor-pointer ${!isSub ? 'bg-error text-white' : 'text-on-surface-variant hover:text-white'}">REDEEM</button>
        </div>

        ${isSub ? `
          <div>
            <div class="flex justify-between text-[10px] text-on-surface-variant mb-1">
              <span>INVESTMENT AMOUNT (₹)</span>
              <span>Cash: <span class="font-num">${fmtINR(summary.freeCash)}</span></span>
            </div>
            <input id="mf-amount-input" type="number" min="${fund.minInvestment}" step="500" value="${esc(mfFormState.amount)}" oninput="updateMfAmount(this.value, '${fund.id}')" class="w-full bg-[#060708] border border-outline focus:border-primary rounded px-3 py-2 text-white font-num text-[13px] outline-none"/>
          </div>
        ` : `
          <div>
            <div class="flex justify-between text-[10px] text-on-surface-variant mb-1">
              <span>UNITS TO REDEEM</span>
              <span>Held: <span class="font-num">${ownedUnits.toFixed(4)}</span></span>
            </div>
            <input id="mf-units-input" type="number" min="0.0001" step="1" value="${esc(mfFormState.units)}" oninput="updateMfUnits(this.value, '${fund.id}')" class="w-full bg-[#060708] border border-outline focus:border-primary rounded px-3 py-2 text-white font-num text-[13px] outline-none"/>
          </div>
        `}

        <div id="mf-order-breakdown" class="bg-[#060708] p-3 rounded border border-outline space-y-1.5 text-[11px]">
          <div class="flex justify-between text-on-surface-variant"><span>Applicable NAV:</span><span class="text-white font-num font-bold">₹${fund.currentNav.toFixed(4)}</span></div>
          <div class="flex justify-between text-on-surface-variant"><span>Est. Units:</span><span class="text-white font-num">${Number(prev.units || 0).toFixed(4)}</span></div>
          <div class="flex justify-between text-on-surface-variant"><span>Transaction Fee (<span class="font-num">0.1%</span>):</span><span class="text-secondary font-num">${fmtINR(prev.fee)}</span></div>
          <div class="flex justify-between border-t border-outline pt-1.5 text-white font-bold">
            <span>${isSub ? 'Total Cash Debit:' : 'Est. Net Proceeds:'}</span>
            <span class="font-num ${isSub ? 'text-primary' : 'text-tertiary'}">${fmtINR(isSub ? prev.totalCashDebit : prev.netProceeds)}</span>
          </div>
        </div>

        <div id="mf-order-error" class="${prev.valid ? 'hidden' : ''} p-2 rounded bg-error/15 border border-error/50 text-error text-[11px]">${esc(prev.error)}</div>

        <button id="mf-submit-btn" onclick="requestMutualFundConfirmation('${fund.id}')" ${!prev.valid ? 'disabled' : ''} class="w-full py-2.5 rounded font-extrabold text-[12px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${isSub ? 'bg-tertiary text-black' : 'bg-error text-white'}">
          ${isSub ? 'REVIEW SUBSCRIPTION →' : 'REVIEW REDEMPTION →'}
        </button>
      </div>
    `;
  }

  function mountMfChart(fund) {
    const canvas = document.getElementById('mf-detail-chart-canvas');
    if (!canvas || !global.StockMarketChart || !fund) return;
    try {
      if (mfChartInstance) mfChartInstance.destroy();
      mfChartInstance = new global.StockMarketChart('mf-detail-chart-canvas', {
        ticker: fund.id,
        chartType: mfFormState.chartType || 'area',
        timeframe: '1D',
        showVolume: false
      });
    } catch (e) {}
  }

  // Global Handlers
  global.openMutualFundDetail = function (id) {
    const fund = getMutualFund(id);
    if (!fund) return;
    state.ui.selectedMutualFund = fund.id;
    state.ui.mfDetailTab = state.ui.mfDetailTab || 'overview';
    mfFormState.fundId = fund.id;
    if (global.navigateTo) global.navigateTo(`mutual-funds/${fund.id}`);
  };

  global.setMutualFundCategory = function (cat) {
    state.ui.mfCategory = cat;
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.setMutualFundRiskFilter = function (risk) {
    state.ui.mfRiskFilter = risk;
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.setMfCalcMode = function (mode) {
    mfFormState.calcMode = mode;
    renderMutualFundDetailView();
  };

  global.updateMfCalc = function (field, val) {
    mfFormState[field] = val;
    renderMutualFundDetailView();
  };

  global.setMutualFundSearch = function (q) {
    state.ui.mfSearch = q;
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
    const inp = document.getElementById('mf-search-input');
    if (inp) {
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    }
  };

  global.setMutualFundSort = function (sort) {
    state.ui.mfSort = sort;
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.setMutualFundDetailTab = function (tab) {
    state.ui.mfDetailTab = tab;
    renderMutualFundDetailView();
  };

  global.setMfChartType = function (tp) {
    mfFormState.chartType = tp;
    renderMutualFundDetailView();
  };

  global.setMfTradeSide = function (side) {
    mfFormState.side = side;
    renderMutualFundDetailView();
  };

  global.updateMfAmount = function (val, id) {
    mfFormState.amount = val;
    renderMutualFundDetailView();
  };

  global.updateMfUnits = function (val, id) {
    mfFormState.units = val;
    renderMutualFundDetailView();
  };

  global.cancelMfOrder = function (orderId) {
    MutualFundsEngine.cancelMutualFundOrder(orderId);
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.setMutualFundViewMode = function (mode) {
    state.ui.mfViewMode = mode === 'table' ? 'table' : 'cards';
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.MutualFundsUI = {
    renderMutualFundsSection,
    renderMutualFundDetailView,
    getMfFormState: () => mfFormState
  };
})(typeof window !== 'undefined' ? window : globalThis);
