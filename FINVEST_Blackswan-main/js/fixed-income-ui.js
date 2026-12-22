/**
 * Black Swan Terminal - Fixed Income Marketplace UI (Bonds, Bond SIP & Fixed Deposits)
 * Renders:
 * 1. Fixed Income Marketplace landing (Bonds 36-instrument screener | Bond SIP 4 plans | Fixed Deposits 3 banks)
 * 2. Reusable Bond Detail Page (#view-bond-detail) with 6 tabs and persistent Buy/Sell panel
 */
(function (global) {
  'use strict';

  const { SIMULATION_CONFIG } = global.MarketData;
  const { esc, fmtINR, fmtSignedINR, fmtSignedPct } = global.MarketUtils;
  const { BOND_CATEGORIES, RATING_RANK, BOND_SIP_PLANS } = global.FixedIncomeData;
  const FixedIncomeMath = global.FixedIncomeMath;
  const FixedIncomeEngine = global.FixedIncomeEngine;
  const { state, round2, getBond, getAllBonds, getInstrument } = global.MarketState;
  const { validateAndPreviewOrder } = global.TradingEngine;
  const { getPortfolioSummary, getHoldingForTicker } = global.PortfolioEngine;
  const { renderCard, resolveTone } = global.CardUI;

  let bondChartInstance = null;

  const fiUiState = {
    chartType: 'area',
    timeframe: '1D',
    sipAmount: 25000,
    sipFrequency: 'MONTH',
    sipDuration: 4,
    fdTenureMonths: 12,
    fdPrincipal: 100000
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

  function getRatingBadgeClass(rating) {
    const r = String(rating || '');
    if (r.startsWith('AAA')) return 'bs-badge bs-badge--xs bs-badge--success';
    if (r.startsWith('AA')) return 'bs-badge bs-badge--xs bs-badge--info';
    if (r.startsWith('A')) return 'bs-badge bs-badge--xs bs-badge--warning';
    return 'bs-badge bs-badge--xs bs-badge--error';
  }

  function getFilteredAndSortedBonds() {
    let list = getAllBonds();
    const cat = state.ui.bondCategory || 'All';
    const search = (state.ui.bondSearch || '').trim().toLowerCase();
    const sortBy = state.ui.bondSort || 'default';

    if (cat !== 'All') {
      list = list.filter((b) => b.category === cat);
    }

    if (search) {
      list = list.filter((b) =>
        b.id.toLowerCase().includes(search) ||
        b.name.toLowerCase().includes(search) ||
        b.issuer.toLowerCase().includes(search) ||
        b.category.toLowerCase().includes(search) ||
        b.rating.toLowerCase().includes(search)
      );
    }

    if (sortBy === 'coupon-desc') {
      list = [...list].sort((a, b) => b.couponRate - a.couponRate);
    } else if (sortBy === 'ytm-desc') {
      list = [...list].sort((a, b) => b.ytmPct - a.ytmPct);
    } else if (sortBy === 'ytm-asc') {
      list = [...list].sort((a, b) => a.ytmPct - b.ytmPct);
    } else if (sortBy === 'maturity-asc') {
      list = [...list].sort((a, b) => a.remainingYears - b.remainingYears);
    } else if (sortBy === 'maturity-desc') {
      list = [...list].sort((a, b) => b.remainingYears - a.remainingYears);
    } else if (sortBy === 'price-desc') {
      list = [...list].sort((a, b) => b.currentPrice - a.currentPrice);
    } else if (sortBy === 'gainers') {
      list = [...list].sort((a, b) => b.pctChange - a.pctChange);
    } else if (sortBy === 'losers') {
      list = [...list].sort((a, b) => a.pctChange - b.pctChange);
    } else if (sortBy === 'rating-desc') {
      list = [...list].sort((a, b) => (RATING_RANK[b.rating] || 0) - (RATING_RANK[a.rating] || 0));
    }

    return list;
  }

  // =========================================================================
  // FIXED INCOME MARKETPLACE LANDING SECTION (3 PRIMARY TABS)
  // =========================================================================
  function renderFixedIncomeMarketSection() {
    const metrics = FixedIncomeEngine.getFixedIncomeOverviewMetrics();
    const summary = getPortfolioSummary();
    const activeTab = state.ui.fixedIncomeTab || 'bonds';
    const yc = state.yieldCurve || {};
    const clk = state.simClock || { currentSimMonth: 0, simRound: 1, minutesPerSimulatedMonth: 30 };

    const headerHtml = `
      <div class="terminal-panel p-4 mb-3">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <h2 class="text-[18px] font-bold text-white tracking-tight">Fixed Income Marketplace</h2>
              ${global.BadgeUI ? global.BadgeUI.render({ labelHtml: 'Simulation Exchange · <span class="font-num">36</span> Bonds + <span class="font-num">4</span> SIP + <span class="font-num">3</span> FD', variant: 'sim', size: 'xs', icon: 'science' }) : '<span class="bs-badge bs-badge--xs bs-badge--sim">Simulation Exchange</span>'}
            </div>
            <p class="text-[12px] text-on-surface-variant mt-0.5">
              Fictional debt-market simulation instruments, DCF-priced bonds, systematic Bond SIPs, and quarterly-compounded Fixed Deposits. Not actual market quotations.
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-4 text-[11px]">
            <div>
              <div class="text-on-surface-variant text-[10px]">SIM CLOCK (SHARED)</div>
              <div class="text-primary font-bold text-[13px]">Month <span class="font-num">${Number(clk.currentSimMonth || 0).toFixed(2)}</span> • Round <span class="font-num">${clk.simRound || 1}</span></div>
              <div class="text-[10px] text-on-surface-variant"><span class="font-num">${clk.minutesPerSimulatedMonth || 30}m</span> real = <span class="font-num">1</span> sim month</div>
            </div>
            <div>
              <div class="text-on-surface-variant text-[10px]">BENCHMARK YIELD CURVE</div>
              <div class="text-white font-bold text-[12px]">Repo <span class="font-num">${Number(yc.benchmarkRepoPct || 6.5).toFixed(2)}%</span> | 2-4Y <span class="font-num">${Number(yc.gsecShortPct || 6.35).toFixed(2)}%</span> | 5-9Y <span class="font-num">${Number(yc.gsecMidPct || 6.95).toFixed(2)}%</span> | 10Y+ <span class="font-num">${Number(yc.gsecLongPct || 7.35).toFixed(2)}%</span></div>
            </div>
            <div>
              <div class="text-on-surface-variant text-[10px]">FREE CASH BALANCE</div>
              <div class="text-white font-num font-bold text-[14px]">${fmtINR(summary.freeCash)}</div>
            </div>
          </div>
        </div>

        <!-- Dynamic Portfolio Metrics Grid -->
        <div class="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2 mt-3 pt-3 border-t border-outline">
          ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'TOTAL FI INVESTED', value: fmtINR(metrics.totalFixedIncomeInvested, 0) })}
          ${renderCard({ variant: 'terminal', tone: 'cyan', label: 'FI MARKET VALUE', value: fmtINR(metrics.currentFixedIncomeMarketValue, 0) })}
          ${renderCard({ variant: 'terminal', tone: 'positive', label: 'ACCRUED COUPON', value: fmtINR(metrics.accruedCouponTotal) })}
          ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'EXPECTED ANNUAL CPN', value: fmtINR(metrics.expectedAnnualCoupon, 0) })}
          ${renderCard({ variant: 'terminal', tone: 'cyan', label: 'ACTIVE BOND SIP', valueHtml: `${metrics.activeSipCount} <span class="text-[#67b4c3] text-[11px]">(${fmtINR(metrics.activeSipContributions, 0)})</span>` })}
          ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'ACTIVE FD PRINCIPAL', value: fmtINR(metrics.activeFdPrincipal, 0) })}
          ${renderCard({ variant: 'terminal', tone: 'positive', label: 'ACCRUED FD INTEREST', value: `+${fmtINR(metrics.activeFdAccruedInterest)}` })}
          ${renderCard({ variant: 'terminal', tone: 'amber', label: 'NEXT COUPON / MAT.', numeric: false, valueHtml: `${metrics.nextCouponInfo ? `<span class="font-num">${esc(metrics.nextCouponInfo.bondId)}</span> @ <span class="font-num">M${metrics.nextCouponInfo.simMonth}</span>` : 'No active'}${metrics.nearestMaturityInfo ? ` / Mat <span class="font-num">M${metrics.nearestMaturityInfo.simMonth}</span>` : ''}`, valueSizeClass: 'text-[11px] font-bold text-[#d5a358]' })}
        </div>

        <!-- 3 Primary Fixed Income Tabs -->
        <div class="flex items-center justify-between flex-wrap gap-2 mt-3 pt-3 border-t border-outline">
          <div class="flex items-center gap-2">
            <button data-fi-tab="bonds" onclick="setFixedIncomeTab('bonds')" class="px-4 py-2 rounded border font-semibold text-[12px] cursor-pointer transition-colors ${activeTab === 'bonds' ? 'bg-[#192f37] border-[#4b8a98] text-[#dff2f6]' : 'bg-[#060708] text-on-surface-variant border-outline hover:text-white'}">
              BONDS (<span class="font-num">${metrics.totalBondsListed}</span>)
            </button>
            <button data-fi-tab="sip" onclick="setFixedIncomeTab('sip')" class="px-4 py-2 rounded border font-semibold text-[12px] cursor-pointer transition-colors ${activeTab === 'sip' ? 'bg-[#192f37] border-[#4b8a98] text-[#dff2f6]' : 'bg-[#060708] text-on-surface-variant border-outline hover:text-white'}">
              BOND SIP (<span class="font-num">${(state.bondSips || []).length}</span>)
            </button>
            <button data-fi-tab="fd" onclick="setFixedIncomeTab('fd')" class="px-4 py-2 rounded border font-semibold text-[12px] cursor-pointer transition-colors ${activeTab === 'fd' ? 'bg-[#192f37] border-[#4b8a98] text-[#dff2f6]' : 'bg-[#060708] text-on-surface-variant border-outline hover:text-white'}">
              FIXED DEPOSITS (<span class="font-num">${(state.fixedDeposits || []).length}</span>)
            </button>
          </div>
          <div class="text-[11px] text-on-surface-variant">
            ${activeTab === 'bonds'
              ? '<span class="font-num">₹1,000</span> Face Value • <span class="font-num">0.1%</span> Tx Fee • Rising <span class="font-num">' + metrics.risingBonds + '</span> ▲ / Falling <span class="font-num">' + metrics.fallingBonds + '</span> ▼'
              : activeTab === 'sip'
                ? 'Executes real bond purchases using shared cash + <span class="font-num">0.1%</span> fee • Strategy allocation, non-guaranteed'
                : 'Quarterly compounding A = P(1+r/400)^(4t) • Deductions & payouts settle in shared team cash'}
          </div>
        </div>
      </div>
    `;

    let bodyHtml = '';
    if (activeTab === 'sip') bodyHtml = renderBondSipTab();
    else if (activeTab === 'fd') bodyHtml = renderFixedDepositsTab();
    else bodyHtml = renderBondsDirectoryTab();

    return headerHtml + bodyHtml;
  }

  // =========================================================================
  // TAB 1: BONDS LISTING & SCREENER (36 INSTRUMENTS)
  // =========================================================================
  function renderBondsDirectoryTab() {
    const filtered = getFilteredAndSortedBonds();
    const activeCat = state.ui.bondCategory || 'All';
    const searchVal = state.ui.bondSearch || '';
    const sortBy = state.ui.bondSort || 'default';
    const allCount = getAllBonds().length;

    const catButtons = [
      { key: 'All', label: `All bonds (${allCount})` },
      ...BOND_CATEGORIES.map((c) => ({
        key: c,
        label: `${c} (${getAllBonds().filter((b) => b.category === c).length})`
      }))
    ].map((c) => `
      <button data-bond-cat="${esc(c.key)}" onclick="setBondCategory('${esc(c.key)}')" class="px-2.5 py-1.5 rounded text-[11px] font-bold cursor-pointer border ${activeCat === c.key ? 'bg-[#17202b] text-primary border-primary' : 'bg-[#060708] text-on-surface-variant border-outline hover:text-white'}">${esc(c.label)}</button>
    `).join('');

    return `
      <div class="terminal-panel p-3 mb-3 flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
        <div class="flex items-center flex-wrap gap-1.5">${catButtons}</div>
        <div class="flex flex-wrap items-center gap-2">
          <select id="fi-bond-sort" onchange="setBondSort(this.value)" class="bg-[#060708] border border-outline rounded px-2.5 py-1.5 text-[11px] text-white outline-none">
            <option value="default" ${sortBy === 'default' ? 'selected' : ''}>Sort: Default Order</option>
            <option value="coupon-desc" ${sortBy === 'coupon-desc' ? 'selected' : ''}>Highest coupon</option>
            <option value="ytm-desc" ${sortBy === 'ytm-desc' ? 'selected' : ''}>Highest YTM</option>
            <option value="ytm-asc" ${sortBy === 'ytm-asc' ? 'selected' : ''}>Lowest YTM</option>
            <option value="maturity-asc" ${sortBy === 'maturity-asc' ? 'selected' : ''}>Shortest maturity</option>
            <option value="maturity-desc" ${sortBy === 'maturity-desc' ? 'selected' : ''}>Longest maturity</option>
            <option value="price-desc" ${sortBy === 'price-desc' ? 'selected' : ''}>Highest market price</option>
            <option value="gainers" ${sortBy === 'gainers' ? 'selected' : ''}>Top gainers</option>
            <option value="losers" ${sortBy === 'losers' ? 'selected' : ''}>Top losers</option>
            <option value="rating-desc" ${sortBy === 'rating-desc' ? 'selected' : ''}>Highest credit rating</option>
          </select>
          <input id="fi-bond-search" type="text" value="${esc(searchVal)}" oninput="setBondSearch(this.value)" placeholder="Search bond ID, issuer, rating..." class="bg-[#060708] border border-outline focus:border-[#4c8f9c] rounded px-3 py-1.5 text-[11px] text-white w-56 outline-none"/>
          ${global.CardUI && global.CardUI.renderViewModeToggle ? global.CardUI.renderViewModeToggle(state.ui.bondsViewMode || 'cards', 'setBondsViewMode') : ''}
        </div>
      </div>

      <div class="terminal-panel overflow-hidden">
        <div class="panel-header justify-between">
          <span>SIMULATION BOND SCREENER (<span class="font-num">${filtered.length}</span> / <span class="font-num">${allCount}</span> INSTRUMENTS)</span>
          <span class="text-[10px] text-on-surface-variant">Click any instrument to open Bond Analytics, YTM/Duration &amp; Order Terminal</span>
        </div>
        ${(state.ui.bondsViewMode || 'cards') === 'cards' ? `
          <div class="p-3">
            ${filtered.length === 0 ? `
              <div class="py-10 text-center text-on-surface-variant text-[12px]">No bonds match the selected filters.</div>
            ` : `
              <div class="bs-entity-grid">
                ${filtered.map((b) => {
                  const up = b.pctChange >= 0;
                  const holding = getHoldingForTicker(b.id);
                  const owned = holding ? holding.quantity : 0;
                  const ratingPill = global.BadgeUI ? global.BadgeUI.renderRatingBadge(b.rating, 'xs') : `<span class="${getRatingBadgeClass(b.rating)}">${esc(b.rating)}</span>`;
                  return global.CardUI && global.CardUI.renderEntityCard ? global.CardUI.renderEntityCard({
                    assetType: 'BOND',
                    logoAssetType: 'BOND',
                    symbol: b.id,
                    logoSymbol: b.id,
                    name: b.name,
                    category: b.category,
                    history: b.yieldHistory,
                    onclick: `openBondDetail('${b.id}')`,
                    idTagHtml: `<span class="text-[11px] font-num font-medium text-[#8b9aa8]">${esc(b.id)}</span>`,
                    categoryBadgeHtml: `<span class="bs-ev-sector-pill">${esc(b.category)}</span> ${ratingPill}`,
                    topRightHtml: owned > 0 ? `<span class="bs-badge bs-badge--xs bs-badge--success font-num">${owned} Held</span>` : '',
                    subtitle: `${b.issuer} · ${b.structure}`,
                    price: fmtINR(b.currentPrice),
                    unit: `FV ₹${Number(b.faceValue).toLocaleString('en-IN')}`,
                    changeHtml: `${up ? '▲' : '▼'} ${fmtSignedPct(b.pctChange)}`,
                    metrics: [
                      { label: 'YTM', value: `${b.ytmPct.toFixed(2)}% p.a.`, tone: 'positive' },
                      { label: 'Coupon', value: b.isZeroCoupon ? 'Zero (0%)' : `${b.couponRate.toFixed(2)}%` },
                      { label: 'Maturity', value: b.maturityLabel },
                      { label: 'Liquidity', value: b.liquidity }
                    ],
                    ctaLabel: 'Bond Analytics & Trade'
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
                <th class="py-2.5 px-3">Bond ID &amp; Name</th>
                <th class="py-2.5 px-3">Issuer</th>
                <th class="py-2.5 px-3 text-right">Coupon</th>
                <th class="py-2.5 px-3 text-right">Mkt Price</th>
                <th class="py-2.5 px-3 text-right">Face Val</th>
                <th class="py-2.5 px-3 text-right">Cur. Yield</th>
                <th class="py-2.5 px-3 text-right">YTM</th>
                <th class="py-2.5 px-3 text-right">Maturity</th>
                <th class="py-2.5 px-3 text-center">Rating</th>
                <th class="py-2.5 px-3 text-center">Liquidity</th>
                <th class="py-2.5 px-3 text-right">Change</th>
                <th class="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${filtered.map((b) => {
                const up = b.pctChange >= 0;
                const holding = getHoldingForTicker(b.id);
                const owned = holding ? holding.quantity : 0;
                const couponTxt = b.isZeroCoupon
                  ? '<span class="font-num">0.00%</span> (Zero)'
                  : b.isFloating
                    ? `<span class="font-num">${b.couponRate.toFixed(2)}%</span> (FRB)`
                    : `<span class="font-num">${b.couponRate.toFixed(2)}%</span>`;
                return `
                  <tr onclick="openBondDetail('${b.id}')" class="hover:bg-[#11161d] cursor-pointer transition-colors">
                    <td class="py-2.5 px-3">
                      <div class="flex items-center gap-2.5">
                        ${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: b.id, name: b.issuer || b.name, assetType: 'BOND', size: 22 }) : ''}
                        <div>
                          <div class="font-bold text-white"><span class="font-num">${esc(b.id)}</span> <span class="text-on-surface-variant font-normal">· ${esc(b.name)}</span></div>
                          <div class="text-[10px] text-on-surface-variant">${esc(b.structure)}${b.defaulted ? ' • <span class="text-error font-bold">DEFAULTED</span>' : ''}</div>
                        </div>
                      </div>
                    </td>
                    <td class="py-2.5 px-3 text-on-surface-variant">${esc(b.issuer)}</td>
                    <td class="py-2.5 px-3 text-right text-white font-bold">${couponTxt}</td>
                    <td class="py-2.5 px-3 text-right font-num text-white font-bold">${fmtINR(b.currentPrice)}</td>
                    <td class="py-2.5 px-3 text-right font-num text-on-surface-variant">${fmtINR(b.faceValue, 0)}</td>
                    <td class="py-2.5 px-3 text-right font-num text-primary">${b.currentYieldPct.toFixed(2)}%</td>
                    <td class="py-2.5 px-3 text-right font-num text-tertiary font-bold">${b.ytmPct.toFixed(2)}%</td>
                    <td class="py-2.5 px-3 text-right font-num text-white">${esc(b.maturityLabel)}</td>
                    <td class="py-2.5 px-3 text-center">${global.BadgeUI ? global.BadgeUI.renderRatingBadge(b.rating, 'xs') : `<span class="${getRatingBadgeClass(b.rating)}">${esc(b.rating)}</span>`}</td>
                    <td class="py-2.5 px-3 text-center text-on-surface-variant">${esc(b.liquidity)}</td>
                    <td class="py-2.5 px-3 text-right font-num font-bold ${up ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(b.pctChange)}</td>
                    <td class="py-2.5 px-3 text-right">
                      ${owned > 0 ? `<span class="text-[10px] text-primary font-bold mr-1"><span class="font-num">${owned}</span>u</span>` : ''}
                      <button onclick="event.stopPropagation(); openBondDetail('${b.id}')" class="bs-btn-accent py-1 px-2.5 text-[10px]">TRADE</button>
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
  // TAB 2: BOND SIP MARKETPLACE (4 STRATEGIES + SUBSCRIPTIONS)
  // =========================================================================
  function renderBondSipTab() {
    const selectedPlanId = state.ui.selectedSipPlan || 'SIP-001';
    const selectedPlan = BOND_SIP_PLANS.find((p) => p.id === selectedPlanId) || BOND_SIP_PLANS[0];
    const totalPlanned = round2(fiUiState.sipAmount * fiUiState.sipDuration);
    const sips = state.bondSips || [];

    return `
      <div class="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <!-- Strategy Selection Cards + Configurator -->
        <div class="xl:col-span-5 space-y-3">
          <div class="terminal-panel p-4 space-y-3">
            <div class="flex items-center justify-between border-b border-outline pb-2">
              <span class="text-[12px] font-bold text-white">BOND SIP STRATEGIES (NON-GUARANTEED)</span>
              <span class="text-[10px] text-secondary">BUYS REAL PORTFOLIO UNITS</span>
            </div>
            <div class="space-y-2.5">
              ${BOND_SIP_PLANS.map((plan) => {
                const isSel = plan.id === selectedPlan.id;
                const riskPill = global.BadgeUI ? global.BadgeUI.renderRiskBadge(plan.riskProfile, 'xs') : `<span class="bs-badge bs-badge--xs bs-badge--info">${esc(plan.riskProfile)}</span>`;
                const mixText = (plan.allocations || []).map((a) => `${a.bondId} ${a.weightPct}%`).join(' · ');
                return global.CardUI && global.CardUI.renderEntityCard ? global.CardUI.renderEntityCard({
                  assetType: 'BOND',
                  logoAssetType: 'BOND_SIP',
                  symbol: plan.id,
                  name: plan.name,
                  category: 'SIP',
                  compact: true,
                  selected: isSel,
                  onclick: `selectSipPlan('${plan.id}')`,
                  idTagHtml: `<span class="text-[11px] font-num font-medium text-[#8b9aa8]">${esc(plan.id)}</span>`,
                  categoryBadgeHtml: `<span class="bs-ev-sector-pill">SIP</span> ${riskPill}`,
                  subtitle: plan.description,
                  price: plan.strategy,
                  metrics: [
                    { label: 'Allocation Mix', value: mixText || 'Diversified Basket' },
                    { label: 'Constituents', value: `${(plan.allocations || []).length} Bonds` }
                  ],
                  ctaLabel: isSel ? 'Selected Strategy' : 'Configure Plan'
                }) : '';
              }).join('')}
            </div>
          </div>

          <div class="terminal-panel p-4 space-y-3">
            <div class="text-[12px] font-bold text-white border-b border-outline pb-2">CONFIGURE SIP — ${esc(selectedPlan.name)}</div>
            <div>
              <label class="text-[10px] text-on-surface-variant block mb-1">INSTALMENT AMOUNT (₹)</label>
              <input id="fi-sip-amount" type="number" min="2000" step="1000" value="${fiUiState.sipAmount}" oninput="updateSipFormField('sipAmount', this.value)" class="w-full bg-[#060708] border border-outline focus:border-primary rounded px-3 py-2 text-white font-num text-[13px] outline-none"/>
              <div class="grid grid-cols-4 gap-1 mt-1.5">
                ${[10000, 25000, 50000, 100000].map((amt) => `
                  <button onclick="setSipAmountPreset(${amt})" class="py-1 rounded bg-[#141921] hover:border-primary border border-outline text-[10px] font-num text-on-surface-variant cursor-pointer">₹${(amt / 1000)}k</button>
                `).join('')}
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="text-[10px] text-on-surface-variant block mb-1">FREQUENCY</label>
                <select id="fi-sip-freq" onchange="updateSipFormField('sipFrequency', this.value)" class="w-full bg-[#060708] border border-outline rounded px-2.5 py-2 text-white text-[11px] outline-none">
                  <option value="MONTH" ${fiUiState.sipFrequency === 'MONTH' ? 'selected' : ''}>Every Simulated Month</option>
                  <option value="ROUND" ${fiUiState.sipFrequency === 'ROUND' ? 'selected' : ''}>Every Simulation Round</option>
                </select>
              </div>
              <div>
                <label class="text-[10px] text-on-surface-variant block mb-1">DURATION (INSTALMENTS)</label>
                <input id="fi-sip-duration" type="number" min="1" max="48" step="1" value="${fiUiState.sipDuration}" oninput="updateSipFormField('sipDuration', this.value)" class="w-full bg-[#060708] border border-outline focus:border-primary rounded px-3 py-2 text-white font-num text-[12px] outline-none"/>
              </div>
            </div>
            <div class="bg-[#060708] border border-outline rounded p-3 space-y-1 text-[11px]">
              <div class="flex justify-between"><span class="text-on-surface-variant">Strategy Target:</span><span class="text-white font-bold">${esc(selectedPlan.strategy)}</span></div>
              <div class="flex justify-between"><span class="text-on-surface-variant">Planned Total Outlay:</span><span class="text-primary font-num font-bold">${fmtINR(totalPlanned)}</span></div>
              <div class="text-[10px] text-secondary pt-1">${esc(selectedPlan.disclaimer)}</div>
            </div>
            <button onclick="startNewBondSip()" class="bs-btn-accent w-full py-2.5">
              START BOND SIP PLAN
            </button>
          </div>
        </div>

        <!-- Active & Historical SIP Subscriptions -->
        <div class="xl:col-span-7 terminal-panel p-4 space-y-3">
          <div class="flex items-center justify-between border-b border-outline pb-2">
            <span class="text-[12px] font-bold text-white">MY BOND SIP SUBSCRIPTIONS (<span class="font-num">${sips.length}</span>)</span>
            <span class="text-[10px] text-on-surface-variant">All purchased units reside directly in shared Portfolio Holdings</span>
          </div>

          ${sips.length === 0 ? `
            <div class="p-8 text-center text-[12px] text-on-surface-variant">
              No Bond SIP plans started yet. Select a strategy on the left to automate bond unit purchases.
            </div>
          ` : sips.map((sip) => {
            const val = FixedIncomeEngine.getSipMarketSummary(sip);
            const statusCls = sip.status === 'ACTIVE'
              ? 'bg-tertiary/15 text-tertiary border border-tertiary/40'
              : sip.status === 'PAUSED'
                ? 'bg-secondary/15 text-secondary border border-secondary/40'
                : sip.status === 'COMPLETED'
                  ? 'bg-primary/15 text-primary border border-primary/40'
                  : 'bg-error/15 text-error border border-error/40';
            return `
              <div class="bg-[#060708] border border-outline rounded p-3.5 space-y-2.5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span class="text-[12px] font-bold text-white"><span class="font-num">${esc(sip.id)}</span> · ${esc(sip.planName)}</span>
                    ${global.BadgeUI ? global.BadgeUI.renderOrderStatus(sip.status, 'xs') : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(sip.status)}</span>`}
                  </div>
                  <div class="flex items-center gap-1.5">
                    ${sip.status === 'ACTIVE' ? `
                      <button onclick="runSipInstalmentNow('${sip.id}')" class="px-2 py-1 rounded bg-primary/20 hover:bg-primary/35 text-primary text-[10px] font-bold cursor-pointer">EXECUTE NOW</button>
                      <button onclick="changeSipStatus('${sip.id}', 'PAUSED')" class="px-2 py-1 rounded bg-secondary/20 text-secondary text-[10px] font-bold cursor-pointer">PAUSE</button>
                      <button onclick="changeSipStatus('${sip.id}', 'CANCELLED')" class="px-2 py-1 rounded bg-error/20 text-error text-[10px] font-bold cursor-pointer">CANCEL</button>
                    ` : sip.status === 'PAUSED' ? `
                      <button onclick="changeSipStatus('${sip.id}', 'ACTIVE')" class="px-2 py-1 rounded bg-tertiary/20 text-tertiary text-[10px] font-bold cursor-pointer">RESUME</button>
                      <button onclick="changeSipStatus('${sip.id}', 'CANCELLED')" class="px-2 py-1 rounded bg-error/20 text-error text-[10px] font-bold cursor-pointer">CANCEL</button>
                    ` : ''}
                  </div>
                </div>

                <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  <div><span class="text-on-surface-variant block text-[9px]">INSTALMENT</span><span class="text-white font-bold"><span class="font-num">${fmtINR(sip.instalmentAmount)}</span> / ${sip.frequency}</span></div>
                  <div><span class="text-on-surface-variant block text-[9px]">COMPLETED</span><span class="text-white font-bold"><span class="font-num">${sip.completedInstalments} / ${sip.durationInstalments}</span> (<span class="font-num">${sip.failedInstalments}</span> failed)</span></div>
                  <div><span class="text-on-surface-variant block text-[9px]">TOTAL INVESTED</span><span class="text-white font-num font-bold">${fmtINR(sip.totalInvested)}</span></div>
                  <div><span class="text-on-surface-variant block text-[9px]">ACCUMULATED VALUE</span><span class="text-primary font-num font-bold">${fmtINR(val.marketValue)}</span></div>
                </div>

                ${val.holdingsBreakdown.length ? `
                  <div class="flex flex-wrap gap-1.5 pt-1">
                    ${val.holdingsBreakdown.map((hb) => `
                      <button onclick="openBondDetail('${hb.bondId}')" class="text-[10px] px-2 py-0.5 rounded bg-[#141921] hover:border-primary border border-outline text-white cursor-pointer">
                        <span class="font-num">${esc(hb.bondId)}</span>: <span class="text-primary font-bold"><span class="font-num">${hb.quantity}</span> units</span> (<span class="font-num">${fmtINR(hb.marketValue, 0)}</span>)
                      </button>
                    `).join('')}
                  </div>
                ` : ''}

                ${sip.instalmentHistory.length ? `
                  <div class="border-t border-outline pt-2 space-y-1 max-h-28 overflow-y-auto text-[10px]">
                    ${sip.instalmentHistory.slice(0, 6).map((h) => `
                      <div class="flex justify-between">
                        <span class="text-on-surface-variant"><span class="font-num">#${h.instalmentNumber}</span> (Sim <span class="font-num">M${Number(h.simMonth || 0).toFixed(1)}</span>) — <span class="${h.status === 'EXECUTED' ? 'text-tertiary' : 'text-error'} font-bold">${esc(h.status)}</span></span>
                        <span class="text-white ${h.status === 'EXECUTED' ? 'font-num' : ''}">${h.status === 'EXECUTED' ? fmtINR(h.amountSpent) : esc(h.reason || 'Skipped')}</span>
                      </div>
                    `).join('')}
                  </div>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // TAB 3: FIXED DEPOSIT MARKETPLACE (3 PROVIDERS + QUARTERLY COMPOUNDING)
  // =========================================================================
  function renderFixedDepositsTab() {
    const providers = state.fdProviders || [];
    const selectedProvId = state.ui.selectedFdProvider || (providers[0] && providers[0].id) || 'FD-NAT';
    const preview = FixedIncomeEngine.previewFixedDeposit({
      providerId: selectedProvId,
      tenureMonths: fiUiState.fdTenureMonths,
      principal: fiUiState.fdPrincipal
    });
    const fds = (state.fixedDeposits || []).map(FixedIncomeEngine.getFdValuation);

    return `
      <div class="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <!-- Providers + FD Creation Form -->
        <div class="xl:col-span-5 space-y-3">
          <div class="terminal-panel p-4 space-y-2.5">
            <div class="flex items-center justify-between border-b border-outline pb-2">
              <span class="text-[12px] font-bold text-white">FICTIONAL SIMULATION FD PROVIDERS</span>
              <span class="text-[10px] text-secondary">QUARTERLY COMPOUNDED</span>
            </div>
            ${providers.map((prov) => {
              const isSel = prov.id === selectedProvId;
              const riskPill = global.BadgeUI ? global.BadgeUI.render({ label: prov.riskLabel, variant: /low|safe|sovereign|zero/i.test(prov.riskLabel || '') ? 'success' : /moderate/i.test(prov.riskLabel || '') ? 'warning' : 'info', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--info">${esc(prov.riskLabel)}</span>`;
              return global.CardUI && global.CardUI.renderEntityCard ? global.CardUI.renderEntityCard({
                assetType: 'BOND',
                logoAssetType: 'FD',
                symbol: prov.id,
                name: prov.name,
                category: 'FD BANK',
                compact: true,
                selected: isSel,
                onclick: `selectFdProvider('${prov.id}')`,
                idTagHtml: `<span class="text-[11px] font-num font-medium text-[#8b9aa8]">${esc(prov.id)}</span>`,
                categoryBadgeHtml: `<span class="bs-ev-sector-pill">FD BANK</span> ${riskPill}`,
                price: `${Number(prov.ratesByTenureMonths[12] || 0).toFixed(2)}% p.a.`,
                unit: '12M Slab Rate',
                metrics: [
                  { label: '3M Tenor Rate', value: `${Number(prov.ratesByTenureMonths[3] || 0).toFixed(2)}% p.a.` },
                  { label: '6M Tenor Rate', value: `${Number(prov.ratesByTenureMonths[6] || 0).toFixed(2)}% p.a.` },
                  { label: '12M Tenor Rate', value: `${Number(prov.ratesByTenureMonths[12] || 0).toFixed(2)}% p.a.`, tone: 'positive' },
                  { label: '24M Tenor Rate', value: `${Number(prov.ratesByTenureMonths[24] || 0).toFixed(2)}% p.a.` }
                ],
                ctaLabel: isSel ? 'Selected Bank' : 'Select Provider'
              }) : '';
            }).join('')}
          </div>

          <div class="terminal-panel p-4 space-y-3">
            <div class="text-[12px] font-bold text-white border-b border-outline pb-2">BOOK NEW FIXED DEPOSIT</div>
            <div>
              <label class="text-[10px] text-on-surface-variant block mb-1">SELECT TENURE</label>
              <div class="grid grid-cols-4 gap-1.5">
                ${[3, 6, 12, 24].map((m) => `
                  <button onclick="setFdTenure(${m})" class="py-1.5 rounded text-[11px] font-semibold cursor-pointer border ${fiUiState.fdTenureMonths === m ? 'bg-[#192f37] text-[#dff2f6] border-[#4b8a98]' : 'bg-[#060708] text-on-surface-variant border-outline hover:text-white'}"><span class="font-num">${m}</span> Months</button>
                `).join('')}
              </div>
            </div>
            <div>
              <label class="text-[10px] text-on-surface-variant block mb-1">PRINCIPAL AMOUNT (₹)</label>
              <input id="fi-fd-principal" type="number" min="5000" step="5000" value="${fiUiState.fdPrincipal}" oninput="setFdPrincipal(this.value)" class="w-full bg-[#060708] border border-outline focus:border-primary rounded px-3 py-2 text-white font-num text-[13px] outline-none"/>
              <div class="grid grid-cols-4 gap-1 mt-1.5">
                ${[25000, 50000, 100000, 250000].map((amt) => `
                  <button onclick="setFdPrincipalPreset(${amt})" class="py-1 rounded bg-[#141921] hover:border-primary border border-outline text-[10px] font-num text-on-surface-variant cursor-pointer">₹${(amt / 1000)}k</button>
                `).join('')}
              </div>
            </div>

            <div class="bg-[#060708] border border-outline rounded p-3 space-y-1.5 text-[11px]">
              ${preview.valid ? `
                <div class="flex justify-between"><span class="text-on-surface-variant">Annual Interest Rate:</span><span class="text-primary font-bold"><span class="font-num">${preview.annualRatePct.toFixed(2)}%</span> p.a.</span></div>
                <div class="flex justify-between"><span class="text-on-surface-variant">Est. Interest Earned:</span><span class="text-tertiary font-num font-bold">+${fmtINR(preview.expectedInterest)}</span></div>
                <div class="flex justify-between border-t border-outline pt-1.5"><span class="text-white font-bold">Est. Maturity Payout:</span><span class="text-white font-num font-extrabold">${fmtINR(preview.maturityAmount)}</span></div>
                <div class="text-[10px] text-on-surface-variant">Formula: A = P(1 + r/400)^(4t) • Premature penalty: <span class="font-num">-${preview.provider.prematurePenaltyPct}%</span> rate</div>
              ` : `
                <div class="text-error font-bold">${esc(preview.error)}</div>
              `}
            </div>

            <button id="fi-fd-create-btn" onclick="submitNewFixedDeposit()" ${!preview.valid ? 'disabled' : ''} class="w-full py-2.5 rounded bg-[#173628] hover:bg-[#1e4633] border border-[#3e8c66] text-[#8ce0b7] font-semibold text-[12px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
              CREATE FIXED DEPOSIT
            </button>
          </div>
        </div>

        <!-- Active & Settled FD Ledger -->
        <div class="xl:col-span-7 terminal-panel p-4 space-y-3">
          <div class="flex items-center justify-between border-b border-outline pb-2">
            <span class="text-[12px] font-bold text-white">FIXED DEPOSITS LEDGER (<span class="font-num">${fds.length}</span>)</span>
            ${state.fdWithdrawalRestricted ? (global.BadgeUI ? global.BadgeUI.render({ label: 'Premature Withdrawals Restricted', variant: 'error', size: 'xs', icon: 'warning' }) : '<span class="bs-badge bs-badge--xs bs-badge--error">Premature Withdrawals Restricted</span>') : '<span class="text-[10px] text-on-surface-variant">Premature exit vs full maturity comparison</span>'}
          </div>

          ${fds.length === 0 ? `
            <div class="p-8 text-center text-[12px] text-on-surface-variant">
              No Fixed Deposits created yet. Select a simulation bank provider, tenure, and amount on the left.
            </div>
          ` : fds.map((fd) => {
            const isActive = fd.status === 'ACTIVE';
            const badgeCls = isActive
              ? 'bg-tertiary/15 text-tertiary border border-tertiary/40'
              : fd.status === 'MATURED'
                ? 'bg-primary/15 text-primary border border-primary/40'
                : 'bg-secondary/15 text-secondary border border-secondary/40';
            const comp = fd.prematureComparison;
            return `
              <div class="bg-[#060708] border border-outline rounded p-3.5 space-y-2.5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span class="text-[13px] font-bold text-white"><span class="font-num">${esc(fd.id)}</span> · ${esc(fd.providerName)}</span>
                    ${global.BadgeUI ? global.BadgeUI.renderOrderStatus(fd.status, 'xs') : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(fd.status)}</span>`}
                  </div>
                  <div class="text-[11px] text-on-surface-variant">
                    <span class="font-num">${fd.tenureMonths}M</span> @ <strong class="font-num text-white">${fd.annualRatePct.toFixed(2)}%</strong> • Start <span class="font-num">M${fd.startSimMonth.toFixed(1)}</span> → Mat <span class="font-num">M${fd.maturitySimMonth.toFixed(1)}</span>
                  </div>
                </div>

                <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  <div><span class="text-on-surface-variant block text-[9px]">PRINCIPAL</span><span class="text-white font-num font-bold">${fmtINR(fd.principal)}</span></div>
                  <div><span class="text-on-surface-variant block text-[9px]">${isActive ? 'ACCRUED INTEREST' : 'SETTLED INTEREST'}</span><span class="text-tertiary font-num font-bold">+${fmtINR(isActive ? fd.accruedInterest : fd.settledInterest)}</span></div>
                  <div><span class="text-on-surface-variant block text-[9px]">${isActive ? 'CURRENT VALUE' : 'FINAL PAYOUT'}</span><span class="text-primary font-num font-bold">${fmtINR(isActive ? fd.currentValue : fd.settledAmount)}</span></div>
                  <div><span class="text-on-surface-variant block text-[9px]">MATURITY AMOUNT</span><span class="text-white font-num font-bold">${fmtINR(fd.estimatedMaturityAmount)}</span></div>
                </div>

                ${isActive && comp ? `
                  <div class="p-2.5 rounded bg-[#0e1013] border border-outline flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[10px]">
                    <div class="text-on-surface-variant">
                      Maturity: <strong class="font-num text-white">${fmtINR(comp.fullMaturityAmount)}</strong> vs Premature Exit Now (<span class="font-num">${comp.effectiveRatePct.toFixed(2)}%</span> net after <span class="font-num">-${comp.penaltyPct}%</span> penalty): <strong class="font-num text-secondary">${fmtINR(comp.prematurePayout)}</strong> (Forfeits <span class="font-num">${fmtINR(comp.interestForfeited)}</span>)
                    </div>
                    <button onclick="withdrawFdEarly('${fd.id}')" ${state.fdWithdrawalRestricted ? 'disabled' : ''} class="px-3 py-1.5 rounded bg-error/15 hover:bg-error/30 text-error border border-error/50 font-bold cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-not-allowed">
                      PREMATURE WITHDRAW
                    </button>
                  </div>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // INDIVIDUAL BOND DETAIL PAGE (#view-bond-detail) — 6 TABS + ORDER PANEL
  // =========================================================================
  function renderBondDetailView() {
    const container = document.getElementById('view-bond-detail');
    if (!container) return;

    const bond = getBond(state.ui.selectedBond) || getAllBonds()[0];
    if (!bond) return;

    const up = bond.pctChange >= 0;
    const activeTab = state.ui.bondDetailTab || 'overview';
    const holding = getHoldingForTicker(bond.id);
    const ownedUnits = holding ? holding.quantity : 0;
    const summary = getPortfolioSummary();

    const tabs = [
      { id: 'overview', label: 'Overview' },
      { id: 'financials', label: 'Financials' },
      { id: 'yield-duration', label: 'Yield and Duration' },
      { id: 'coupons', label: 'Coupon History' },
      { id: 'history', label: 'Market History' },
      { id: 'position', label: 'My Position' }
    ];

    let tabBody = '';
    if (activeTab === 'financials') tabBody = renderBondFinancialsTab(bond);
    else if (activeTab === 'yield-duration') tabBody = renderBondYieldDurationTab(bond);
    else if (activeTab === 'coupons') tabBody = renderBondCouponTab(bond, holding);
    else if (activeTab === 'history') tabBody = renderBondHistoryTab(bond);
    else if (activeTab === 'position') tabBody = renderBondPositionTab(bond, holding);
    else tabBody = renderBondOverviewTab(bond);

    const bondHeroHtml = global.CardUI && global.CardUI.renderDetailHeader
      ? global.CardUI.renderDetailHeader({
          assetType: 'BOND',
          logoAssetType: 'BOND',
          symbol: bond.id,
          category: bond.category,
          backLabel: 'Fixed Income Market',
          backOnclick: "navigateTo('markets/bonds')",
          topLeftExtraHtml: global.BadgeUI ? global.BadgeUI.renderSimulationTag('Simulation Fixed Income Exchange', 'xs') : '<span class="bs-badge bs-badge--xs bs-badge--sim">Simulation Fixed Income Exchange</span>',
          topRightHtml: bond.matured
            ? (global.BadgeUI ? global.BadgeUI.render({ label: 'Matured', variant: 'info', size: 'xs', icon: 'check_circle' }) : '<span class="bs-badge bs-badge--xs bs-badge--info">Matured</span>')
            : bond.defaulted
              ? (global.BadgeUI ? global.BadgeUI.render({ label: 'Defaulted', variant: 'error', size: 'xs', icon: 'cancel' }) : '<span class="bs-badge bs-badge--xs bs-badge--error">Defaulted</span>')
              : bond.frozen
                ? (global.BadgeUI ? global.BadgeUI.render({ label: 'Frozen', variant: 'error', size: 'xs', icon: 'cancel' }) : '<span class="bs-badge bs-badge--xs bs-badge--error">Frozen</span>')
                : (global.BadgeUI ? global.BadgeUI.renderMarketStatus(state.marketStatus, { size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--success">${esc(state.marketStatus)}</span>`),
          badgesHtml: [
            global.BadgeUI ? global.BadgeUI.render({ labelHtml: `<span class="font-num">${esc(bond.id)}</span> · ${esc(bond.category)}`, variant: 'info', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--info font-num">${esc(bond.id)}</span>`,
            global.BadgeUI ? global.BadgeUI.renderRatingBadge(bond.rating, 'xs') : `<span class="${getRatingBadgeClass(bond.rating)}">${esc(bond.rating)}</span>`,
            `<span class="text-[11px] text-[#8b949e]">${esc(bond.structure)}</span>`
          ],
          title: bond.name,
          subtitleHtml: `Issuer: ${esc(bond.issuer)} · Face Value <span class="font-num text-[#c7d1dc]">₹${bond.faceValue.toLocaleString('en-IN')}</span> · Liquidity ${esc(bond.liquidity)}`,
          priceLabel: 'Market Price',
          price: fmtINR(bond.currentPrice),
          changeHtml: `<span class="${up ? 'text-[#6ec498]' : 'text-[#df838d]'}">${fmtSignedINR(bond.absChange)} (${fmtSignedPct(bond.pctChange)})</span>`,
          kpis: [
            { label: 'Coupon', value: `${bond.couponRate.toFixed(2)}%` },
            { label: 'YTM / Cur.Yld', value: `${bond.ytmPct.toFixed(2)}% / ${bond.currentYieldPct.toFixed(2)}%`, tone: 'positive' },
            { label: 'My Holding', value: `${ownedUnits} units`, tone: ownedUnits > 0 ? 'cyan' : 'neutral' }
          ],
          tabs,
          activeTab,
          tabHandler: 'setBondDetailTab',
          tabDataAttr: 'data-bond-tab'
        })
      : '';

    container.innerHTML = `
      <div class="space-y-3">
        ${bondHeroHtml}

        <div class="grid grid-cols-1 xl:grid-cols-12 gap-3">
          <div class="xl:col-span-8 space-y-3">
            ${tabBody}
          </div>
          <div class="xl:col-span-4">
            ${renderPersistentBondTradePanel(bond, summary, ownedUnits)}
          </div>
        </div>
      </div>
    `;

    if (activeTab === 'overview' || activeTab === 'history') {
      mountBondChart(bond);
    }
  }

  function renderBondOverviewTab(bond) {
    return `
      <div class="terminal-panel p-4 space-y-4">
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
          ${renderCard({ variant: 'info', tone: 'neutral', label: 'FACE VALUE', value: fmtINR(bond.faceValue), valueSizeClass: 'text-[15px] font-bold' })}
          ${renderCard({ variant: 'info', tone: 'cyan', label: `COUPON RATE (${bond.paymentFrequency.toUpperCase()})`, valueHtml: bond.isZeroCoupon ? '<span class="font-num">0%</span> <span class="text-[11px] font-sans">(Zero-Coupon)</span>' : `<span class="font-num">${bond.couponRate.toFixed(2)}%</span>`, valueSizeClass: 'text-[15px] font-bold' })}
          ${renderCard({ variant: 'info', tone: 'neutral', label: 'REMAINING MATURITY', valueHtml: bond.isPerpetual ? `Callable (<span class="font-num">${bond.callYears}Y</span>)` : `<span class="font-num">${bond.remainingYears.toFixed(2)}</span> <span class="text-[11px] font-sans">yrs</span>`, valueSizeClass: 'text-[15px] font-bold' })}
          ${renderCard({ variant: 'info', tone: 'cyan', label: 'MODIFIED DURATION', valueHtml: `<span class="font-num">${bond.modifiedDuration.toFixed(2)}</span> <span class="text-[11px] font-sans">yrs</span>`, valueSizeClass: 'text-[15px] font-bold' })}
        </div>

        <div class="h-[260px] bg-[#060708] border border-outline rounded p-2">
          <canvas id="fi-bond-chart-canvas" class="w-full h-full"></canvas>
        </div>

        <div class="p-3 rounded bg-[#060708] border border-outline text-[11px] text-on-surface-variant">
          ${esc(bond.simulationNotice)} Valued dynamically via DCF: <span class="text-white">P = Σ [CF(t) / (1 + y)^t]</span> where y = Benchmark + Credit Spread (<span class="font-num">${bond.creditSpreadBps} bps</span>).
        </div>
      </div>
    `;
  }

  function renderBondFinancialsTab(bond) {
    const flows = FixedIncomeMath.getBondCashFlows(bond);
    const y = Math.max(-0.08, bond.ytmPct / 100);
    return `
      <div class="terminal-panel p-4 space-y-4">
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-[12px]">
          ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'ANNUAL COUPON / UNIT', value: fmtINR(bond.annualCoupon), valueSizeClass: 'text-[14px] font-bold' })}
          ${renderCard({ variant: 'terminal', tone: 'positive', label: 'SEMI-ANNUAL PAYMENT', value: fmtINR(bond.semiAnnualCoupon), valueSizeClass: 'text-[14px] font-bold' })}
          ${renderCard({ variant: 'terminal', tone: 'cyan', label: 'CURRENT YIELD', value: `${bond.currentYieldPct.toFixed(2)}%`, valueSizeClass: 'text-[14px] font-bold' })}
        </div>

        <div class="bg-[#060708] border border-outline rounded overflow-hidden">
          <div class="px-3 py-2 border-b border-outline text-[11px] font-bold text-white">FUTURE DISCOUNTED CASH FLOW SCHEDULE (PER <span class="font-num">₹1,000</span> FACE VALUE UNIT)</div>
          <div class="max-h-72 overflow-y-auto">
            <table class="w-full text-left text-[11px]">
              <thead class="bg-[#0b0e12] text-on-surface-variant border-b border-outline">
                <tr>
                  <th class="py-2 px-3">Time (Years)</th>
                  <th class="py-2 px-3">Cash Flow Type</th>
                  <th class="py-2 px-3 text-right">Cash Flow</th>
                  <th class="py-2 px-3 text-right">Present Value @ YTM</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-outline">
                ${flows.map((f) => {
                  const pv = round2(f.cf / Math.pow(1 + y, f.t));
                  return `
                    <tr>
                      <td class="py-2 px-3 font-num text-white">${f.t.toFixed(2)}y</td>
                      <td class="py-2 px-3 text-on-surface-variant">${esc(f.type)}</td>
                      <td class="py-2 px-3 text-right font-num text-white">${fmtINR(f.cf)}</td>
                      <td class="py-2 px-3 text-right font-num text-primary font-bold">${fmtINR(pv)}</td>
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

  function renderBondYieldDurationTab(bond) {
    const baseY = bond.ytmPct;
    const remYears = bond.isPerpetual ? Math.max(2, bond.callYears || 5) : bond.remainingYears;
    const scenarios = [-100, -50, 0, 50, 100].map((bps) => {
      const shiftedY = Math.max(0.1, baseY + bps / 100);
      const repriced = FixedIncomeMath.calculateBondPriceDCF(bond, shiftedY, remYears);
      const diffPct = bond.currentPrice > 0 ? round2(((repriced - bond.currentPrice) / bond.currentPrice) * 100) : 0;
      return { bps, shiftedY, repriced, diffPct };
    });

    return `
      <div class="terminal-panel p-4 space-y-4">
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
          ${renderCard({ variant: 'perf', layout: 'standard', tone: 'positive', label: 'YTM (SOLVED)', value: `${bond.ytmPct.toFixed(2)}%`, valueSizeClass: 'text-[16px] font-bold' })}
          ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'MACAULAY DUR.', value: `${bond.macaulayDuration.toFixed(2)}y`, valueSizeClass: 'text-[15px] font-bold' })}
          ${renderCard({ variant: 'terminal', tone: 'cyan', label: 'MODIFIED DUR.', value: `${bond.modifiedDuration.toFixed(2)}y`, valueSizeClass: 'text-[15px] font-bold' })}
          ${renderCard({ variant: 'terminal', tone: 'amber', label: 'CONVEXITY / SPREAD', value: `${bond.convexity.toFixed(1)} • ${bond.creditSpreadBps} bps`, valueSizeClass: 'text-[14px] font-bold' })}
        </div>

        <div class="bg-[#060708] border border-outline rounded overflow-hidden">
          <div class="px-3 py-2 border-b border-outline text-[11px] font-bold text-white">FULL CASH-FLOW YIELD SENSITIVITY TABLE</div>
          <table class="w-full text-left text-[11px]">
            <thead class="bg-[#0b0e12] text-on-surface-variant border-b border-outline">
              <tr>
                <th class="py-2 px-3">Yield Shift</th>
                <th class="py-2 px-3 text-right">Target Yield</th>
                <th class="py-2 px-3 text-right">DCF Repriced Value</th>
                <th class="py-2 px-3 text-right">Price Impact</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${scenarios.map((s) => `
                <tr class="${s.bps === 0 ? 'bg-[#121c26]' : ''}">
                  <td class="py-2 px-3 text-white font-bold"><span class="font-num">${s.bps > 0 ? `+${s.bps}` : s.bps}</span> bps</td>
                  <td class="py-2 px-3 text-right font-num text-white">${s.shiftedY.toFixed(2)}%</td>
                  <td class="py-2 px-3 text-right font-num text-primary font-bold">${fmtINR(s.repriced)}</td>
                  <td class="py-2 px-3 text-right font-num font-bold ${s.diffPct >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedPct(s.diffPct)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderBondCouponTab(bond, holding) {
    const owned = holding ? holding.quantity : 0;
    const accruedUnit = FixedIncomeEngine.getAccruedCouponPerUnit(bond);
    const accruedTotal = round2(owned * accruedUnit);
    const bondCoupons = (state.couponHistory || []).filter((c) => c.bondId === bond.id);
    const totalReceived = (state.portfolio.couponsByBond && state.portfolio.couponsByBond[bond.id]) || 0;

    return `
      <div class="terminal-panel p-4 space-y-4">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">NEXT COUPON PAYMENT</div>
            <div class="text-white font-bold text-[15px]">${bond.isZeroCoupon ? 'None (Zero-Coupon)' : bond.nextCouponMonth ? `Sim Month <span class="font-num">${bond.nextCouponMonth}</span> (<span class="font-num">${fmtINR(bond.semiAnnualCoupon)}</span>/u)` : 'At Maturity'}</div>
          </div>
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">ACCRUED COUPON (MY HOLDING)</div>
            <div class="text-tertiary font-num font-bold text-[15px]">${fmtINR(accruedTotal)}</div>
          </div>
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-on-surface-variant text-[10px]">COUPONS RECEIVED</div>
            <div class="text-primary font-num font-bold text-[15px]">+${fmtINR(totalReceived)}</div>
          </div>
        </div>

        <div class="bg-[#060708] border border-outline rounded overflow-hidden">
          <div class="px-3 py-2 border-b border-outline text-[11px] font-bold text-white">COUPON CREDIT LEDGER (<span class="font-num">${esc(bond.id)}</span>)</div>
          ${bondCoupons.length === 0 ? `
            <div class="p-5 text-center text-[11px] text-on-surface-variant">
              ${bond.isZeroCoupon ? 'Zero-coupon bond: returns discount appreciation up to <span class="font-num">₹1,000</span> face value at maturity without periodic coupons.' : 'No coupon credits processed for this bond yet.'}
            </div>
          ` : `
            <table class="w-full text-left text-[11px]">
              <thead class="bg-[#0b0e12] text-on-surface-variant border-b border-outline">
                <tr>
                  <th class="py-2 px-3">Event ID</th>
                  <th class="py-2 px-3">Sim Month</th>
                  <th class="py-2 px-3 text-right">Units Held</th>
                  <th class="py-2 px-3 text-right">Coupon / Unit</th>
                  <th class="py-2 px-3 text-right">Cash Credited</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-outline">
                ${bondCoupons.map((c) => `
                  <tr>
                    <td class="py-2 px-3 font-num text-white">${esc(c.id)}</td>
                    <td class="py-2 px-3 font-num text-on-surface-variant">M${c.simMonth}</td>
                    <td class="py-2 px-3 text-right font-num text-white">${c.ownedUnits}</td>
                    <td class="py-2 px-3 text-right font-num text-white">${fmtINR(c.couponPerUnit)}</td>
                    <td class="py-2 px-3 text-right font-num text-tertiary font-bold">+${fmtINR(c.grossCoupon)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          `}
        </div>
      </div>
    `;
  }

  function renderBondHistoryTab(bond) {
    const snaps = (bond.yieldHistory || []).slice(-10).reverse();
    return `
      <div class="terminal-panel p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-1.5">
            ${['area', 'line', 'candlestick'].map((tp) => `
              <button onclick="setFiChartType('${tp}')" class="px-2.5 py-1 rounded text-[11px] uppercase cursor-pointer ${fiUiState.chartType === tp ? 'bg-primary text-black font-bold' : 'bg-[#060708] text-on-surface-variant border border-outline'}">${tp}</button>
            `).join('')}
          </div>
          <div class="flex items-center gap-1.5">
            ${['1D', '1H', '30M', '15M', '5M'].map((tf) => `
              <button onclick="setFiTimeframe('${tf}')" class="px-2.5 py-1 rounded text-[11px] font-num cursor-pointer ${fiUiState.timeframe === tf ? 'bg-secondary text-black font-bold' : 'bg-[#060708] text-on-surface-variant border border-outline'}">${tf}</button>
            `).join('')}
          </div>
        </div>
        <div class="h-[260px] bg-[#060708] border border-outline rounded p-2">
          <canvas id="fi-bond-chart-canvas" class="w-full h-full"></canvas>
        </div>
        <div class="bg-[#060708] border border-outline rounded overflow-hidden">
          <table class="w-full text-left text-[11px]">
            <thead class="bg-[#0b0e12] text-on-surface-variant border-b border-outline">
              <tr><th class="py-2 px-3">Time</th><th class="py-2 px-3 text-right">Market Price</th><th class="py-2 px-3 text-right">Solved YTM</th></tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${snaps.map((s) => `
                <tr>
                  <td class="py-2 px-3 font-num text-on-surface-variant">${new Date(s.time).toLocaleTimeString('en-IN', { hour12: false })}</td>
                  <td class="py-2 px-3 text-right font-num text-white font-bold">${fmtINR(s.price)}</td>
                  <td class="py-2 px-3 text-right font-num text-tertiary">${Number(s.ytmPct).toFixed(2)}%</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderBondPositionTab(bond, holding) {
    if (!holding || holding.quantity <= 0) {
      return `
        <div class="terminal-panel p-6 text-center">
          <div class="text-white font-bold text-[14px]">No Active Holding in <span class="font-num">${esc(bond.id)}</span></div>
          <div class="text-on-surface-variant text-[12px] mt-1">Purchase bond units using the order panel or a Bond SIP strategy to earn coupons and price returns.</div>
        </div>
      `;
    }
    const couponsEarned = (state.portfolio.couponsByBond && state.portfolio.couponsByBond[bond.id]) || 0;
    const combined = round2(holding.unrealizedPnL + holding.realizedPnL + couponsEarned);
    return `
      <div class="terminal-panel p-4 space-y-3">
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-[12px]">
          <div class="p-3 rounded bg-[#060708] border border-outline"><div class="text-on-surface-variant text-[10px]">OWNED UNITS</div><div class="text-primary font-num font-bold text-[16px]">${holding.quantity}</div></div>
          <div class="p-3 rounded bg-[#060708] border border-outline"><div class="text-on-surface-variant text-[10px]">AVG BUY PRICE</div><div class="text-white font-num font-bold text-[16px]">${fmtINR(holding.avgBuyPrice)}</div></div>
          <div class="p-3 rounded bg-[#060708] border border-outline"><div class="text-on-surface-variant text-[10px]">MARKET VALUE</div><div class="text-white font-num font-bold text-[16px]">${fmtINR(holding.marketValue)}</div></div>
          <div class="p-3 rounded bg-[#060708] border border-outline"><div class="text-on-surface-variant text-[10px]">UNREALIZED P&amp;L</div><div class="${holding.unrealizedPnL >= 0 ? 'text-tertiary' : 'text-error'} font-num font-bold text-[16px]">${fmtSignedINR(holding.unrealizedPnL)}</div></div>
          <div class="p-3 rounded bg-[#060708] border border-outline"><div class="text-on-surface-variant text-[10px]">COUPONS EARNED</div><div class="text-tertiary font-num font-bold text-[16px]">+${fmtINR(couponsEarned)}</div></div>
          <div class="p-3 rounded bg-[#060708] border border-outline"><div class="text-on-surface-variant text-[10px]">ACCRUED COUPON</div><div class="text-primary font-num font-bold text-[16px]">${fmtINR(holding.accruedCoupon)}</div></div>
        </div>
        <div class="p-3 rounded bg-[#060708] border border-outline flex justify-between text-[12px]">
          <span class="text-on-surface-variant">Combined Total Return (Price Gain + Realized + Coupons):</span>
          <span class="font-num font-bold ${combined >= 0 ? 'text-tertiary' : 'text-error'}">${fmtSignedINR(combined)}</span>
        </div>
      </div>
    `;
  }

  function renderPersistentBondTradePanel(bond, summary, ownedQty) {
    const form = getFormState();
    const preview = validateAndPreviewOrder({
      side: form.side,
      ticker: bond.id,
      orderType: form.orderType,
      quantity: form.quantity,
      limitPrice: form.limitPrice
    });
    const tradingAllowed = (state.marketStatus === 'OPEN' || state.marketStatus === 'EMERGENCY TRADING') && !bond.frozen && !bond.matured && !state.bondSettlementDelayActive;
    const isBuy = form.side === 'BUY';

    return `
      <div class="terminal-panel p-4 space-y-3">
        <div class="flex items-center justify-between border-b border-outline pb-2">
          <span class="text-white font-bold text-[13px]">TRADE <span class="font-num">${esc(bond.id)}</span></span>
          <span class="text-[10px] text-primary"><span class="font-num">0.1%</span> TX FEE • NO EXIT FEE</span>
        </div>

        ${!tradingAllowed ? `
          <div class="p-2.5 rounded bg-error/15 border border-error text-error text-[11px] font-bold">
            ${bond.matured ? 'BOND MATURED' : bond.frozen ? 'TRADING FROZEN' : state.bondSettlementDelayActive ? 'SETTLEMENT DELAY ACTIVE' : `MARKET ${esc(state.marketStatus)}`}
          </div>
        ` : ''}

        <div class="grid grid-cols-2 gap-1 bg-[#060708] p-1 rounded border border-outline">
          <button onclick="setBondTradeSide('BUY')" class="py-2 rounded font-bold text-[12px] cursor-pointer ${isBuy ? 'bg-tertiary text-black' : 'text-on-surface-variant hover:text-white'}">BUY</button>
          <button onclick="setBondTradeSide('SELL')" class="py-2 rounded font-bold text-[12px] cursor-pointer ${!isBuy ? 'bg-error text-white' : 'text-on-surface-variant hover:text-white'}">SELL</button>
        </div>

        <div class="grid grid-cols-2 gap-1 bg-[#060708] p-1 rounded border border-outline">
          <button onclick="setBondTradeOrderType('MARKET')" class="py-1.5 rounded font-bold text-[11px] cursor-pointer ${form.orderType === 'MARKET' ? 'bg-primary text-black' : 'text-on-surface-variant hover:text-white'}">MARKET</button>
          <button onclick="setBondTradeOrderType('LIMIT')" class="py-1.5 rounded font-bold text-[11px] cursor-pointer ${form.orderType === 'LIMIT' ? 'bg-primary text-black' : 'text-on-surface-variant hover:text-white'}">LIMIT</button>
        </div>

        ${form.orderType === 'LIMIT' ? `
          <div>
            <div class="flex justify-between text-[10px] text-on-surface-variant mb-1">
              <span>LIMIT PRICE (₹)</span>
              <span>Current: <span class="font-num">${fmtINR(bond.currentPrice)}</span></span>
            </div>
            <input id="fi-bond-limit-input" type="number" step="0.01" min="1" value="${esc(form.limitPrice || bond.currentPrice)}" oninput="updateBondTradeLimit(this.value, '${bond.id}')" class="w-full bg-[#060708] border border-outline focus:border-primary rounded px-3 py-2 text-white font-num text-[13px] outline-none"/>
          </div>
        ` : ''}

        <div>
          <div class="flex justify-between text-[10px] text-on-surface-variant mb-1">
            <span>QUANTITY (UNITS)</span>
            <span>${isBuy ? `Free Cash: <span class="font-num">${fmtINR(summary.freeCash, 0)}</span>` : `Owned: <span class="font-num">${ownedQty}</span> units`}</span>
          </div>
          <input id="fi-bond-qty-input" type="number" step="1" min="1" value="${esc(form.quantity)}" oninput="updateBondTradeQty(this.value, '${bond.id}')" class="w-full bg-[#060708] border border-outline focus:border-primary rounded px-3 py-2 text-white font-num text-[13px] outline-none"/>
          <div class="grid grid-cols-4 gap-1 mt-1.5">
            ${[5, 10, 25, 50].map((q) => `
              <button onclick="setBondTradeQtyPreset(${q}, '${bond.id}')" class="py-1 rounded bg-[#141921] hover:border-primary border border-outline text-[10px] font-num text-on-surface-variant cursor-pointer">${q}u</button>
            `).join('')}
          </div>
        </div>

        <div id="fi-bond-breakdown" class="bg-[#060708] p-3 rounded border border-outline space-y-1.5 text-[11px]">
          ${renderBondBreakdownHtml(preview)}
        </div>

        <div id="fi-bond-error" class="${preview.valid ? 'hidden' : ''} p-2 rounded bg-error/15 border border-error/50 text-error text-[11px]">
          ${esc(preview.error)}
        </div>

        <button id="fi-bond-submit-btn" onclick="requestOrderConfirmation('${bond.id}')" ${(!preview.valid || !tradingAllowed) ? 'disabled' : ''} class="w-full py-2.5 rounded font-extrabold text-[12px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${isBuy ? 'bg-tertiary hover:bg-[#00c853] text-black' : 'bg-error hover:bg-[#d50000] text-white'}">
          ${isBuy ? `REVIEW BUY <span class="font-num">${esc(bond.id)}</span>` : `REVIEW SELL <span class="font-num">${esc(bond.id)}</span>`}
        </button>
      </div>
    `;
  }

  function renderBondBreakdownHtml(preview) {
    const isBuy = preview.side === 'BUY';
    return `
      <div class="flex justify-between text-on-surface-variant"><span>Execution Price:</span><span class="text-white font-num font-bold">${fmtINR(preview.executionPrice)}</span></div>
      <div class="flex justify-between text-on-surface-variant"><span>${isBuy ? 'Order Value:' : 'Gross Sale Value:'}</span><span class="text-white font-num">${fmtINR(preview.orderValue)}</span></div>
      <div class="flex justify-between text-on-surface-variant"><span>Transaction Fee (<span class="font-num">0.1%</span>):</span><span class="text-secondary font-num">${fmtINR(preview.fee)}</span></div>
      <div class="flex justify-between border-t border-outline pt-1.5 text-white font-bold"><span>${isBuy ? 'Total Cost:' : 'Net Proceeds:'}</span><span class="font-num ${isBuy ? 'text-primary' : 'text-tertiary'}">${fmtINR(preview.totalAmount)}</span></div>
      <div class="flex justify-between text-on-surface-variant"><span>Est. Cash After:</span><span class="text-white font-num font-bold">${fmtINR(preview.estimatedRemainingCash)}</span></div>
    `;
  }

  function refreshBondBreakdown(id) {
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
    const box = document.getElementById('fi-bond-breakdown');
    const err = document.getElementById('fi-bond-error');
    const btn = document.getElementById('fi-bond-submit-btn');
    const tradingAllowed = (state.marketStatus === 'OPEN' || state.marketStatus === 'EMERGENCY TRADING') && !inst.frozen && !inst.matured;
    if (box) box.innerHTML = renderBondBreakdownHtml(preview);
    if (err) {
      err.textContent = preview.error || '';
      err.classList.toggle('hidden', preview.valid);
    }
    if (btn) btn.disabled = !preview.valid || !tradingAllowed;
  }

  function mountBondChart(bond) {
    const canvas = document.getElementById('fi-bond-chart-canvas');
    if (!canvas || !global.StockMarketChart || !bond) return;
    bondChartInstance = new global.StockMarketChart('fi-bond-chart-canvas', {
      ticker: bond.id,
      chartType: fiUiState.chartType,
      timeframe: fiUiState.timeframe
    });
  }

  // =========================================================================
  // GLOBAL WINDOW HANDLERS
  // =========================================================================
  global.setFixedIncomeTab = function (tab) {
    state.ui.fixedIncomeTab = tab;
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.setBondCategory = function (cat) {
    state.ui.bondCategory = cat || 'All';
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.setBondSearch = function (q) {
    state.ui.bondSearch = q || '';
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
    const inp = document.getElementById('fi-bond-search');
    if (inp && typeof inp.focus === 'function') {
      inp.focus();
      const len = inp.value.length;
      if (typeof inp.setSelectionRange === 'function') inp.setSelectionRange(len, len);
    }
  };

  global.setBondSort = function (sort) {
    state.ui.bondSort = sort || 'default';
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.setBondDetailTab = function (tab) {
    state.ui.bondDetailTab = tab || 'overview';
    renderBondDetailView();
  };

  global.setFiChartType = function (tp) {
    fiUiState.chartType = tp || 'area';
    renderBondDetailView();
  };

  global.setFiTimeframe = function (tf) {
    fiUiState.timeframe = tf || '1D';
    renderBondDetailView();
  };

  global.setBondTradeSide = function (side) {
    getFormState().side = side === 'SELL' ? 'SELL' : 'BUY';
    renderBondDetailView();
  };

  global.setBondTradeOrderType = function (ot) {
    const form = getFormState();
    form.orderType = ot === 'LIMIT' ? 'LIMIT' : 'MARKET';
    const b = getBond(state.ui.selectedBond);
    if (b && form.orderType === 'LIMIT' && !form.limitPrice) form.limitPrice = b.currentPrice;
    renderBondDetailView();
  };

  global.updateBondTradeQty = function (val, id) {
    getFormState().quantity = Number(val);
    refreshBondBreakdown(id);
  };

  global.setBondTradeQtyPreset = function (qty, id) {
    getFormState().quantity = qty;
    const inp = document.getElementById('fi-bond-qty-input');
    if (inp) inp.value = String(qty);
    refreshBondBreakdown(id);
  };

  global.updateBondTradeLimit = function (val, id) {
    getFormState().limitPrice = val;
    refreshBondBreakdown(id);
  };

  // Bond SIP Handlers
  global.selectSipPlan = function (planId) {
    state.ui.selectedSipPlan = planId;
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.updateSipFormField = function (field, val) {
    if (field === 'sipAmount' || field === 'sipDuration') fiUiState[field] = Number(val);
    else fiUiState[field] = val;
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.setSipAmountPreset = function (amt) {
    fiUiState.sipAmount = amt;
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.startNewBondSip = function () {
    const res = FixedIncomeEngine.createBondSip({
      planId: state.ui.selectedSipPlan || 'SIP-001',
      instalmentAmount: fiUiState.sipAmount,
      frequency: fiUiState.sipFrequency,
      durationInstalments: fiUiState.sipDuration
    });
    if (global.showToast) {
      global.showToast(res.success ? `Started ${res.sip.id} (${res.sip.planName})` : res.error, res.success ? 'success' : 'error');
    }
  };

  global.runSipInstalmentNow = function (sipId) {
    const res = FixedIncomeEngine.executeSipInstalment(sipId);
    if (global.showToast) {
      global.showToast(
        res.executed ? `SIP instalment executed: ₹${res.record.amountSpent.toLocaleString('en-IN')}` : (res.record && res.record.reason) || res.error || res.status,
        res.executed ? 'success' : 'warning'
      );
    }
  };

  global.changeSipStatus = function (sipId, status) {
    FixedIncomeEngine.setBondSipStatus(sipId, status);
  };

  // Fixed Deposit Handlers
  global.selectFdProvider = function (provId) {
    state.ui.selectedFdProvider = provId;
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.setFdTenure = function (months) {
    fiUiState.fdTenureMonths = Number(months);
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.setFdPrincipal = function (val) {
    fiUiState.fdPrincipal = Number(val);
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.setFdPrincipalPreset = function (val) {
    fiUiState.fdPrincipal = val;
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.submitNewFixedDeposit = function () {
    const res = FixedIncomeEngine.createFixedDeposit({
      providerId: state.ui.selectedFdProvider || 'FD-NAT',
      tenureMonths: fiUiState.fdTenureMonths,
      principal: fiUiState.fdPrincipal
    });
    if (global.showToast) {
      global.showToast(
        res.success ? `Created ${res.fd.id} with ${res.fd.providerName} (${fmtINR(res.fd.principal)})` : res.error,
        res.success ? 'success' : 'error'
      );
    }
  };

  global.withdrawFdEarly = function (fdId) {
    const res = FixedIncomeEngine.withdrawFixedDepositPrematurely(fdId);
    if (global.showToast) {
      global.showToast(
        res.success ? `FD ${fdId} withdrawn prematurely: ${fmtINR(res.calculation.prematurePayout)} credited` : res.error,
        res.success ? 'warning' : 'error'
      );
    }
  };

  global.setBondsViewMode = function (mode) {
    state.ui.bondsViewMode = mode === 'table' ? 'table' : 'cards';
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.FixedIncomeUI = {
    fiUiState,
    renderFixedIncomeMarketSection,
    renderBondDetailView,
    getFilteredAndSortedBonds
  };
})(typeof window !== 'undefined' ? window : globalThis);
