/**
 * Black Swan Terminal - Money Market Liquidity & Short-Term Debt UI
 * Renders:
 * 1. Money Market Landing Page (Overview metrics, Category filters, Search & Sorting,
 *    15-instrument table, Top-Yielding Spotlight, Quick Calculator, Upcoming Maturity Calendar, Team Placements)
 * 2. Reusable 6-Tab Instrument Detail Page (#view-money-market-detail) + Purchase Order & Calculator Panel
 */
(function (global) {
  'use strict';

  const { SIMULATION_CONFIG } = global.MarketData;
  const { esc, fmtINR, fmtSignedINR, fmtPct } = global.MarketUtils;
  const MoneyMarketData = global.MoneyMarketData;
  const MoneyMarketEngine = global.MoneyMarketEngine;
  const { state, round2, getMoneyMarketInstrument, getAllMoneyMarketInstruments } = global.MarketState;
  const { getPortfolioSummary } = global.PortfolioEngine;
  const { renderCard, resolveTone } = global.CardUI;

  let mmChartInstance = null;

  const mmFormState = global._mmTradeFormState || (global._mmTradeFormState = {
    instrumentId: 'TBR-001',
    amount: 50000,
    inputMode: 'INVEST_COST', // INVEST_COST | FACE_VALUE
    chartType: 'line'
  });

  function riskBadgeClass(riskLevel) {
    switch (riskLevel) {
      case 'Very Low':
        return 'bs-badge bs-badge--xs bs-badge--success';
      case 'Low':
        return 'bs-badge bs-badge--xs bs-badge--info';
      case 'Moderate':
        return 'bs-badge bs-badge--xs bs-badge--warning';
      default:
        return 'bs-badge bs-badge--xs bs-badge--error';
    }
  }

  function conventionBadge(conv) {
    if (global.BadgeUI) {
      return conv === 'DISCOUNTED'
        ? global.BadgeUI.render({ label: 'Discounted Zero-Coupon', variant: 'info', size: 'xs' })
        : global.BadgeUI.render({ label: 'Simple Interest', variant: 'success', size: 'xs' });
    }
    return conv === 'DISCOUNTED'
      ? '<span class="bs-badge bs-badge--xs bs-badge--info">Discounted Zero-Coupon</span>'
      : '<span class="bs-badge bs-badge--xs bs-badge--success">Simple Interest</span>';
  }

  function getFilteredAndSortedInstruments() {
    let list = getAllMoneyMarketInstruments();
    const cat = state.ui.mmCategory || 'All';
    const search = (state.ui.mmSearch || '').trim().toLowerCase();
    const sort = state.ui.mmSort || 'default';

    if (cat !== 'All') {
      list = list.filter((i) => i.category === cat);
    }

    if (search) {
      list = list.filter((i) =>
        i.id.toLowerCase().includes(search) ||
        i.name.toLowerCase().includes(search) ||
        i.category.toLowerCase().includes(search) ||
        i.issuer.toLowerCase().includes(search) ||
        i.issuerProfile.toLowerCase().includes(search) ||
        (i.creditRating || '').toLowerCase().includes(search)
      );
    }

    if (sort === 'yield-desc') {
      list = [...list].sort((a, b) => b.annualYieldPct - a.annualYieldPct);
    } else if (sort === 'maturity-asc') {
      list = [...list].sort((a, b) => a.maturityDays - b.maturityDays);
    } else if (sort === 'risk-asc') {
      const rank = MoneyMarketData.RISK_SORT_RANK || {};
      list = [...list].sort((a, b) => (rank[a.riskLevel] || 9) - (rank[b.riskLevel] || 9) || b.annualYieldPct - a.annualYieldPct);
    }

    return list;
  }

  // =========================================================================
  // 1. MONEY MARKET LANDING PAGE
  // =========================================================================
  function renderMoneyMarketSection() {
    const allInsts = getAllMoneyMarketInstruments();
    const filtered = getFilteredAndSortedInstruments();
    const summary = getPortfolioSummary();
    const mmSum = MoneyMarketEngine.getMoneyMarketPortfolioSummary();
    const activeCat = state.ui.mmCategory || 'All';
    const searchVal = state.ui.mmSearch || '';
    const sortVal = state.ui.mmSort || 'default';
    const curMonth = (state.simClock && state.simClock.currentSimMonth) || 0;
    const minsPerMonth = (state.simClock && state.simClock.minutesPerSimulatedMonth) || 30;

    // Ensure calculator points to a valid instrument
    const calcInst = getMoneyMarketInstrument(mmFormState.instrumentId) || allInsts[0];
    const calcQuote = calcInst
      ? MoneyMarketEngine.calculateInvestmentQuote(calcInst, mmFormState.amount, { inputMode: mmFormState.inputMode })
      : null;

    const topYielding = [...allInsts].sort((a, b) => b.annualYieldPct - a.annualYieldPct).slice(0, 4);
    const activeUpcoming = [...mmSum.activePositions].sort(
      (a, b) => (a.maturitySimMonth + (a.delayedSimMonths || 0)) - (b.maturitySimMonth + (b.delayedSimMonths || 0))
    );

    const catButtons = ['All', ...(MoneyMarketData.MONEY_MARKET_CATEGORIES || [])].map((c) => {
      const count = c === 'All' ? allInsts.length : allInsts.filter((i) => i.category === c).length;
      const active = activeCat === c;
      return `
        <button data-mm-cat="${esc(c)}" onclick="setMoneyMarketCategory('${esc(c)}')" class="px-2.5 py-1.5 rounded text-[11px] font-bold cursor-pointer border ${active ? 'bg-[#17202b] text-primary border-primary' : 'bg-[#060708] text-on-surface-variant border-outline hover:text-white'}">
          ${esc(c)} (<span class="font-num">${count}</span>)
        </button>
      `;
    }).join('');

    return `
      <!-- Money Market Liquidity & Overview Header -->
      <div class="terminal-panel p-4 mb-3">
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <h2 class="text-[18px] font-bold text-white tracking-tight uppercase">MONEY MARKET — SHORT-TERM LIQUIDITY DESK</h2>
              ${global.BadgeUI ? global.BadgeUI.render({ labelHtml: '<span class="font-num">15</span> Instruments · <span class="font-num">365</span>-Day Convention', variant: 'info', size: 'xs', dot: true }) : '<span class="bs-badge bs-badge--xs bs-badge--info">15 Instruments</span>'}
              ${state.moneyMarketSettlementDelayActive ? (global.BadgeUI ? global.BadgeUI.render({ label: 'Settlement Delay Active', variant: 'error', size: 'xs', icon: 'warning' }) : '<span class="bs-badge bs-badge--xs bs-badge--error">Settlement Delay Active</span>') : ''}
            </div>
            <p class="text-[12px] text-on-surface-variant mt-0.5">
              Fictional Indian short-term debt simulation: Treasury Bills, Commercial Paper, Certificates of Deposit, Call/Notice Money &amp; Collateralized Repo. Cash &amp; <span class="font-num">0.1%</span> fee settle on the shared team balance.
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-4 text-[11px] shrink-0">
            <div>
              <div class="text-on-surface-variant text-[10px]">GLOBAL EVENT CLOCK</div>
              <div class="text-primary font-bold text-[13px]">Sim Month <span class="font-num">${curMonth.toFixed(2)}</span> <span class="text-on-surface-variant text-[10px]">(<span class="font-num">${minsPerMonth}m</span> = <span class="font-num">1M</span>)</span></div>
            </div>
            <div>
              <div class="text-on-surface-variant text-[10px]">AVAILABLE TEAM CASH</div>
              <div class="text-white font-num font-bold text-[14px]">${fmtINR(summary.freeCash)}</div>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2 mt-3 pt-3 border-t border-outline">
          ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'TOTAL MM INVESTED', value: fmtINR(mmSum.totalInvested, 0) })}
          ${renderCard({ variant: 'terminal', tone: 'cyan', label: 'CURRENT VALUE', value: fmtINR(mmSum.currentValue) })}
          ${renderCard({ variant: 'terminal', tone: 'positive', label: 'ACCRUED INTEREST', value: fmtSignedINR(mmSum.accruedInterest) })}
          ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'EXP. MATURITY PROCEEDS', value: fmtINR(mmSum.expectedMaturityProceeds) })}
          ${renderCard({ variant: 'terminal', tone: 'neutral', label: 'ACTIVE PLACEMENTS', valueHtml: `${mmSum.activeCount} <span class="text-[10px] text-on-surface-variant font-sans">(<span class="font-num">${mmSum.maturedCount}</span> mat.)</span>` })}
          ${renderCard({ variant: 'terminal', tone: 'cyan', label: 'AVG ANNUALISED YIELD', valueHtml: mmSum.activeCount > 0 ? `<span class="font-num">${fmtPct(mmSum.avgActiveYieldPct)}</span>` : `<span class="font-num">${fmtPct(mmSum.avgMarketYieldPct)}</span> <span class="text-[10px] font-sans">(Desk)</span>` })}
          ${renderCard({ variant: 'terminal', tone: 'amber', label: 'NEXT MATURITY DATE', numeric: false, valueHtml: mmSum.nextMaturity ? `<span class="font-num">${esc(mmSum.nextMaturity.maturityDateLabel)}</span> (<span class="font-num">${mmSum.nextMaturity.remainingDays}D</span>)` : 'None Active', valueSizeClass: 'text-[12px] font-bold text-[#d5a358]' })}
          ${renderCard({ variant: 'perf', layout: 'standard', tone: resolveTone(mmSum.realizedPnL), label: 'REALISED MATURITIES', value: fmtSignedINR(mmSum.realizedPnL), valueSizeClass: 'text-[14px] font-bold' })}
        </div>
      </div>

      <!-- Filter, Search & Sort Controls + 15-Instrument Liquidity Table -->
      <div class="terminal-panel overflow-hidden mb-3">
        <div class="p-3 border-b border-outline bg-[#0b0e12] flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
          <div class="flex flex-wrap items-center gap-1.5">
            ${catButtons}
          </div>
          <div class="flex flex-wrap items-center gap-2 text-[11px]">
            <input id="mm-search-input" type="text" value="${esc(searchVal)}" oninput="setMoneyMarketSearch(this.value)" placeholder="Search ID, issuer, rating..." class="bg-[#060708] border border-outline focus:border-primary rounded px-2.5 py-1.5 text-white text-[11px] outline-none w-52"/>
            <select onchange="setMoneyMarketSort(this.value)" class="bg-[#060708] border border-outline rounded px-2.5 py-1.5 text-white text-[11px] outline-none cursor-pointer">
              <option value="default" ${sortVal === 'default' ? 'selected' : ''}>Sort: Desk Order</option>
              <option value="yield-desc" ${sortVal === 'yield-desc' ? 'selected' : ''}>Sort: Annualised Yield (High → Low)</option>
              <option value="maturity-asc" ${sortVal === 'maturity-asc' ? 'selected' : ''}>Sort: Maturity (Shortest First)</option>
              <option value="risk-asc" ${sortVal === 'risk-asc' ? 'selected' : ''}>Sort: Risk Level (Lowest First)</option>
            </select>
            ${global.CardUI && global.CardUI.renderViewModeToggle ? global.CardUI.renderViewModeToggle(state.ui.mmViewMode || 'cards', 'setMoneyMarketViewMode') : ''}
          </div>
        </div>

        ${(state.ui.mmViewMode || 'cards') === 'cards' ? `
          <div class="p-3">
            ${filtered.length === 0 ? `
              <div class="py-8 text-center text-on-surface-variant text-[12px]">No Money Market instruments match the active filter.</div>
            ` : `
              <div class="bs-entity-grid">
                ${filtered.map((inst) => {
                  const sample1L = MoneyMarketEngine.calculateInvestmentQuote(inst, 100000);
                  const riskPill = global.BadgeUI ? global.BadgeUI.renderRiskBadge(inst.riskLevel, 'xs') : `<span class="${riskBadgeClass(inst.riskLevel)}">${esc(inst.riskLevel)}</span>`;
                  return global.CardUI && global.CardUI.renderEntityCard ? global.CardUI.renderEntityCard({
                    assetType: 'MONEY_MARKET',
                    logoAssetType: 'MONEY_MARKET',
                    symbol: inst.id,
                    name: inst.name,
                    category: inst.category,
                    history: inst.history,
                    onclick: `openMoneyMarketDetail('${inst.id}')`,
                    idTagHtml: `<span class="text-[11px] font-num font-medium text-[#8b9aa8]">${esc(inst.id)}</span>`,
                    categoryBadgeHtml: `<span class="bs-ev-sector-pill">${esc(inst.category)}</span> ${riskPill}`,
                    subtitle: `${inst.issuerProfile} · ${inst.creditRating}`,
                    price: `${inst.annualYieldPct.toFixed(2)}% p.a.`,
                    unit: `${inst.maturityDays}D Tenor`,
                    changeHtml: `Unit Quote ${fmtINR(inst.unitPurchasePrice, 2)}`,
                    metrics: [
                      { label: 'Min Invest', value: fmtINR(inst.minInvestment, 0) },
                      { label: '₹1L Maturity', value: fmtINR(sample1L.maturityProceeds), tone: 'positive' },
                      { label: 'Avail Liq.', value: fmtINR(inst.availableLiquidity, 0) },
                      { label: 'Rating', value: inst.creditRating }
                    ],
                    ctaLabel: 'Place Money Market Trade'
                  }) : '';
                }).join('')}
              </div>
            `}
          </div>
        ` : `
        <div class="overflow-x-auto">
          <table class="w-full text-left text-[11px] whitespace-nowrap">
            <thead class="bg-[#090b0e] text-on-surface-variant text-[10px] uppercase border-b border-outline">
              <tr>
                <th class="py-2.5 px-3">ID &amp; Instrument</th>
                <th class="py-2.5 px-3">Category &amp; Convention</th>
                <th class="py-2.5 px-3">Issuer Profile</th>
                <th class="py-2.5 px-3 text-right">Maturity</th>
                <th class="py-2.5 px-3 text-right">Annualised Yield</th>
                <th class="py-2.5 px-3 text-center">Rating</th>
                <th class="py-2.5 px-3 text-center">Risk Tier</th>
                <th class="py-2.5 px-3 text-right">Min Invest</th>
                <th class="py-2.5 px-3 text-right">Avail. Liquidity</th>
                <th class="py-2.5 px-3 text-right">Exp. Maturity (per ₹1L)</th>
                <th class="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody id="mm-instruments-tbody" class="divide-y divide-outline">
              ${filtered.length === 0 ? `
                <tr><td colspan="11" class="py-6 text-center text-on-surface-variant">No Money Market instruments match the active filter.</td></tr>
              ` : filtered.map((inst) => {
                const sample1L = MoneyMarketEngine.calculateInvestmentQuote(inst, 100000);
                return `
                  <tr onclick="openMoneyMarketDetail('${inst.id}')" class="hover:bg-[#11161d] cursor-pointer transition-colors">
                    <td class="py-2.5 px-3">
                      <div class="flex items-center gap-2.5">
                        ${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: inst.id, name: inst.issuer || inst.name, assetType: 'MONEY_MARKET', size: 22 }) : ''}
                        <div>
                          <div class="font-num font-bold text-primary">${esc(inst.id)}</div>
                          <div class="text-white font-semibold text-[12px]">${esc(inst.name)}</div>
                        </div>
                      </div>
                    </td>
                    <td class="py-2.5 px-3">
                      <div class="text-white">${esc(inst.category)}</div>
                      <div class="mt-0.5">${conventionBadge(inst.pricingConvention)}</div>
                    </td>
                    <td class="py-2.5 px-3 text-on-surface-variant">${esc(inst.issuerProfile)}</td>
                    <td class="py-2.5 px-3 text-right font-num font-bold text-white">${inst.maturityDays}D</td>
                    <td class="py-2.5 px-3 text-right font-num font-extrabold text-tertiary text-[12px]">${inst.annualYieldPct.toFixed(2)}%</td>
                    <td class="py-2.5 px-3 text-center text-white font-bold">${esc(inst.creditRating)}</td>
                    <td class="py-2.5 px-3 text-center">${global.BadgeUI ? global.BadgeUI.renderRiskBadge(inst.riskLevel, 'xs') : `<span class="${riskBadgeClass(inst.riskLevel)}">${esc(inst.riskLevel)}</span>`}</td>
                    <td class="py-2.5 px-3 text-right font-num text-on-surface-variant">${fmtINR(inst.minInvestment, 0)}</td>
                    <td class="py-2.5 px-3 text-right font-num text-white">${fmtINR(inst.availableLiquidity, 0)}</td>
                    <td class="py-2.5 px-3 text-right font-num text-primary font-bold">${fmtINR(sample1L.maturityProceeds)} <span class="text-[9px] text-on-surface-variant block">+${fmtINR(sample1L.expectedReturn)}</span></td>
                    <td class="py-2.5 px-3 text-right">
                      <button onclick="event.stopPropagation(); openMoneyMarketDetail('${inst.id}')" class="bs-btn-accent py-1 px-2.5 text-[10px]">INVEST →</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
        `}
      </div>

      <!-- Top Yielding + Quick Yield & Maturity Calculator + Upcoming Maturity Calendar -->
      <div class="grid grid-cols-1 xl:grid-cols-12 gap-3 mb-3">
        <div class="xl:col-span-4 terminal-panel p-4 space-y-3">
          <div class="flex items-center justify-between border-b border-outline pb-2">
            <span class="text-[12px] font-bold text-white">TOP-YIELDING INSTRUMENTS</span>
            <span class="text-[10px] text-secondary">HIGHEST ANNUALISED YIELD</span>
          </div>
          <div class="space-y-2">
            ${topYielding.map((t) => `
              <div onclick="openMoneyMarketDetail('${t.id}')" class="p-2.5 rounded bg-[#060708] border border-outline hover:border-primary cursor-pointer flex items-center justify-between">
                <div>
                  <div class="font-bold text-white text-[12px]"><span class="font-num">${esc(t.id)}</span> · ${esc(t.name)} <span class="text-[10px] font-num text-on-surface-variant">(${t.maturityDays}D)</span></div>
                  <div class="text-[10px] text-on-surface-variant">${esc(t.issuerProfile)} • ${esc(t.creditRating)} • <span class="text-white">${esc(t.riskLevel)} Risk</span></div>
                </div>
                <div class="text-right font-num">
                  <div class="text-[14px] font-extrabold text-tertiary">${t.annualYieldPct.toFixed(2)}%</div>
                  <div class="text-[9px] text-primary"><span class="font-sans">MIN</span> ${fmtINR(t.minInvestment, 0)}</div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="xl:col-span-4 terminal-panel p-4 space-y-3">
          <div class="flex items-center justify-between border-b border-outline pb-2">
            <span class="text-[12px] font-bold text-white">SHORT-TERM INVESTMENT CALCULATOR</span>
            <span class="text-[10px] text-primary"><span class="font-num">365</span>-DAY BASIS</span>
          </div>
          ${calcInst && calcQuote ? `
            <div class="space-y-2 text-[11px]">
              <div>
                <label class="text-[10px] text-on-surface-variant block mb-1">INSTRUMENT</label>
                <select onchange="setMmCalcInstrument(this.value)" class="w-full bg-[#060708] border border-outline rounded px-2.5 py-1.5 text-white text-[11px] outline-none">
                  ${allInsts.map((i) => `<option value="${i.id}" ${i.id === calcInst.id ? 'selected' : ''}>${i.id} — ${i.name} (${i.maturityDays}D • ${i.annualYieldPct.toFixed(2)}%)</option>`).join('')}
                </select>
              </div>
              <div>
                <div class="flex justify-between text-[10px] text-on-surface-variant mb-1">
                  <span>INVESTMENT AMOUNT (₹)</span>
                  <span>Avail Cash: <span class="font-num">${fmtINR(summary.freeCash)}</span></span>
                </div>
                <input id="mm-calc-amount-input" type="number" min="${calcInst.minInvestment}" step="1000" value="${esc(mmFormState.amount)}" oninput="updateMmCalcAmount(this.value)" class="w-full bg-[#060708] border border-outline focus:border-primary rounded px-2.5 py-1.5 text-white font-num text-[12px] outline-none"/>
              </div>
              <div id="mm-calc-breakdown" class="bg-[#060708] border border-outline rounded p-2.5 space-y-1 text-[11px]">
                ${renderQuoteBreakdownRows(calcInst, calcQuote)}
              </div>
              <button onclick="openMoneyMarketDetail('${calcInst.id}')" class="w-full py-2 rounded bg-primary text-black font-bold text-[11px] cursor-pointer">
                REVIEW &amp; INVEST IN <span class="font-num">${esc(calcInst.id)}</span> →
              </button>
            </div>
          ` : ''}
        </div>

        <div class="xl:col-span-4 terminal-panel p-4 space-y-3">
          <div class="flex items-center justify-between border-b border-outline pb-2">
            <span class="text-[12px] font-bold text-white">UPCOMING MATURITY CALENDAR</span>
            <span class="text-[10px] text-primary"><span class="font-num">${activeUpcoming.length}</span> SCHEDULED</span>
          </div>
          <div class="space-y-2 max-h-72 overflow-y-auto">
            ${activeUpcoming.length === 0 ? `
              <div class="p-4 text-center text-on-surface-variant text-[11px] bg-[#060708] border border-outline rounded">
                No active Money Market placements scheduled for maturity yet. Select any T-Bill, CP, CD, Call Money, or Repo above to park liquidity.
              </div>
            ` : activeUpcoming.map((pos) => `
              <div onclick="openMoneyMarketDetail('${pos.instrumentId}')" class="p-2.5 rounded bg-[#060708] border border-outline hover:border-primary cursor-pointer space-y-1.5 text-[11px]">
                <div class="flex items-center justify-between font-num">
                  <span class="font-bold text-white">${esc(pos.id)} · ${esc(pos.instrumentId)} (${pos.tenureDays}D)</span>
                  <span class="text-secondary font-bold">${pos.remainingDays}D <span class="font-sans">left</span></span>
                </div>
                <div class="flex items-center justify-between text-[10px] text-on-surface-variant">
                  <span>Matures: <strong class="font-num text-white">${esc(pos.maturityDateLabel)}</strong></span>
                  <span>Proceeds: <strong class="font-num text-tertiary">${fmtINR(pos.expectedMaturityProceeds)}</strong></span>
                </div>
                <div class="w-full h-1.5 bg-[#141921] rounded overflow-hidden">
                  <div class="h-full bg-primary rounded" style="width:${Math.min(100, Math.max(4, pos.progressPct))}%"></div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>

      <!-- Team's Active & Matured Money Market Investments Table -->
      <div class="terminal-panel overflow-hidden">
        <div class="panel-header justify-between">
          <span>TEAM MONEY MARKET PLACEMENTS (<span class="font-num">${mmSum.positions.length}</span>)</span>
          <span class="text-[10px] text-on-surface-variant">Auto-settled once via shared simulation clock</span>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-[11px] whitespace-nowrap">
            <thead class="bg-[#0b0e12] text-on-surface-variant border-b border-outline uppercase text-[10px]">
              <tr>
                <th class="py-2 px-3">Placement ID</th>
                <th class="py-2 px-3">Instrument</th>
                <th class="py-2 px-3 text-right">Purchase Cost</th>
                <th class="py-2 px-3 text-right">Principal / Face</th>
                <th class="py-2 px-3 text-right">Yield %</th>
                <th class="py-2 px-3">Start → Maturity</th>
                <th class="py-2 px-3 text-right">Accrued Return</th>
                <th class="py-2 px-3 text-right">Current Value</th>
                <th class="py-2 px-3 text-right">Exp. Maturity Proceeds</th>
                <th class="py-2 px-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${mmSum.positions.length === 0 ? `
                <tr><td colspan="10" class="py-6 text-center text-on-surface-variant">No Money Market placements recorded yet.</td></tr>
              ` : mmSum.positions.map((pos) => `
                <tr onclick="openMoneyMarketDetail('${pos.instrumentId}')" class="hover:bg-[#11161d] cursor-pointer">
                  <td class="py-2 px-3 font-num font-bold text-primary">${esc(pos.id)}</td>
                  <td class="py-2 px-3 text-white font-semibold"><span class="font-num">${esc(pos.instrumentId)}</span> — ${esc(pos.instrumentName)} <span class="text-[10px] text-on-surface-variant">(${esc(pos.category)})</span></td>
                  <td class="py-2 px-3 text-right font-num text-white">${fmtINR(pos.purchasePrice)}</td>
                  <td class="py-2 px-3 text-right font-num text-white">${fmtINR(pos.principal)}</td>
                  <td class="py-2 px-3 text-right font-num text-tertiary font-bold">${pos.annualYieldPct.toFixed(2)}%</td>
                  <td class="py-2 px-3 font-num text-on-surface-variant">${esc(pos.startDateLabel)} → <strong class="text-white">${esc(pos.maturityDateLabel)}</strong></td>
                  <td class="py-2 px-3 text-right ${pos.status === 'ACTIVE' ? 'font-num ' : ''}text-tertiary font-bold">${pos.status === 'ACTIVE' ? fmtSignedINR(pos.accruedInterest) : 'Settled'}</td>
                  <td class="py-2 px-3 text-right font-num text-white font-bold">${pos.status === 'ACTIVE' ? fmtINR(pos.currentValue) : '--'}</td>
                  <td class="py-2 px-3 text-right font-num text-primary font-bold">${fmtINR(pos.status === 'ACTIVE' ? pos.expectedMaturityProceeds : pos.settledAmount)}</td>
                  <td class="py-2 px-3 text-center">
                    ${global.BadgeUI ? global.BadgeUI.renderOrderStatus(pos.status, 'xs') : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(pos.status)}</span>`}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderQuoteBreakdownRows(inst, q) {
    const isDisc = inst.pricingConvention === 'DISCOUNTED';
    return `
      <div class="flex justify-between text-on-surface-variant"><span>Annualised Yield:</span><span class="text-tertiary font-num font-bold">${inst.annualYieldPct.toFixed(2)}% (${inst.maturityDays}D / 365)</span></div>
      <div class="flex justify-between text-on-surface-variant"><span>${isDisc ? 'Discounted Purchase Price:' : 'Invested Principal:'}</span><span class="text-white font-num">${fmtINR(q.purchaseCost)}</span></div>
      ${isDisc ? `<div class="flex justify-between text-on-surface-variant"><span>Face Value at Maturity:</span><span class="text-white font-num font-bold">${fmtINR(q.faceValue)}</span></div>` : ''}
      <div class="flex justify-between text-on-surface-variant"><span>${isDisc ? 'Expected Discount Gain:' : 'Expected Simple Interest:'}</span><span class="text-tertiary font-num font-bold">+${fmtINR(q.expectedReturn)}</span></div>
      <div class="flex justify-between text-on-surface-variant"><span>Transaction Fee (<span class="font-num">0.1%</span>):</span><span class="text-secondary font-num">${fmtINR(q.fee)}</span></div>
      <div class="flex justify-between border-t border-outline pt-1 text-white font-bold"><span>Total Cash Debit Now:</span><span class="text-primary font-num">${fmtINR(q.totalCashDebit)}</span></div>
      <div class="flex justify-between text-white font-bold"><span>Expected Maturity Proceeds:</span><span class="text-tertiary font-num">${fmtINR(q.maturityProceeds)}</span></div>
    `;
  }

  // =========================================================================
  // 2. REUSABLE INSTRUMENT DETAIL PAGE (#view-money-market-detail) — 6 TABS
  // =========================================================================
  function renderMoneyMarketDetailView() {
    const container = document.getElementById('view-money-market-detail');
    if (!container) return;

    const inst = getMoneyMarketInstrument(state.ui.selectedMoneyMarket) || getAllMoneyMarketInstruments()[0];
    if (!inst) return;
    if (mmFormState.instrumentId !== inst.id) {
      mmFormState.instrumentId = inst.id;
      if (Number(mmFormState.amount) < inst.minInvestment) {
        mmFormState.amount = inst.minInvestment;
      }
    }

    const activeTab = state.ui.mmDetailTab || 'overview';
    const summary = getPortfolioSummary();
    const mmSum = MoneyMarketEngine.getMoneyMarketPortfolioSummary();
    const instPositions = mmSum.positions.filter((p) => p.instrumentId === inst.id);

    const tabs = [
      { id: 'overview', label: 'Overview' },
      { id: 'financials', label: 'Financial Details' },
      { id: 'schedule', label: 'Maturity Schedule' },
      { id: 'risk', label: 'Risk Information' },
      { id: 'history', label: 'Market History' },
      { id: 'position', label: `My Position (${instPositions.length})` }
    ];

    let tabBody = '';
    if (activeTab === 'financials') tabBody = renderMmFinancialsTab(inst);
    else if (activeTab === 'schedule') tabBody = renderMmScheduleTab(inst, instPositions);
    else if (activeTab === 'risk') tabBody = renderMmRiskTab(inst);
    else if (activeTab === 'history') tabBody = renderMmHistoryTab(inst);
    else if (activeTab === 'position') tabBody = renderMmPositionTab(inst, instPositions);
    else tabBody = renderMmOverviewTab(inst);

    const mmHeroHtml = global.CardUI && global.CardUI.renderDetailHeader
      ? global.CardUI.renderDetailHeader({
          assetType: 'MONEY_MARKET',
          logoAssetType: 'MONEY_MARKET',
          symbol: inst.id,
          category: inst.category,
          backLabel: 'Money Market',
          backOnclick: "navigateTo('markets/money-market')",
          topLeftExtraHtml: global.BadgeUI ? global.BadgeUI.renderSimulationTag('Simulation Money Market Desk', 'xs') : '<span class="bs-badge bs-badge--xs bs-badge--sim">Simulation Money Market Desk</span>',
          topRightHtml: `
            ${global.BadgeUI ? global.BadgeUI.render({ label: inst.category, variant: 'neutral', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(inst.category)}</span>`}
            ${inst.frozen ? (global.BadgeUI ? global.BadgeUI.render({ label: 'Frozen', variant: 'error', size: 'xs', icon: 'cancel' }) : '<span class="bs-badge bs-badge--xs bs-badge--error">Frozen</span>') : inst.defaulted ? (global.BadgeUI ? global.BadgeUI.render({ label: 'Defaulted', variant: 'error', size: 'xs', icon: 'cancel' }) : '<span class="bs-badge bs-badge--xs bs-badge--error">Defaulted</span>') : (global.BadgeUI ? global.BadgeUI.renderMarketStatus(state.marketStatus, { size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--success">${esc(state.marketStatus)}</span>`)}
          `,
          badgesHtml: [
            global.BadgeUI ? global.BadgeUI.render({ label: inst.id, variant: 'info', size: 'xs', mono: true }) : `<span class="bs-badge bs-badge--xs bs-badge--info font-num">${esc(inst.id)}</span>`,
            conventionBadge(inst.pricingConvention),
            global.BadgeUI ? global.BadgeUI.renderRiskBadge(inst.riskLevel, 'xs', 'Risk') : `<span class="${riskBadgeClass(inst.riskLevel)}">${esc(inst.riskLevel)} Risk</span>`
          ],
          titleHtml: `${esc(inst.name)} <span class="text-[#8b949e] font-normal text-[14px]">— ${esc(inst.issuerProfile)}</span>`,
          subtitleHtml: `Issuer: ${esc(inst.issuer)} · Credit Rating <strong class="text-white">${esc(inst.creditRating)}</strong> · Liquidity <strong class="text-white">${esc(inst.liquidity)}</strong>`,
          priceLabel: 'Annualised Yield',
          priceTone: 'positive',
          price: `${inst.annualYieldPct.toFixed(2)}%`,
          changeHtml: `<span class="text-[#8b949e]"><span class="font-num">${inst.maturityDays}D</span> Tenure · <span class="font-num">365</span>-Day Convention</span>`,
          kpis: [
            { label: 'Unit Quote (₹100 Par)', value: fmtINR(inst.unitPurchasePrice, 4) },
            { label: 'Min Investment', value: fmtINR(inst.minInvestment, 0) },
            { label: 'Avail Liquidity', value: fmtINR(inst.availableLiquidity, 0), tone: 'cyan' }
          ],
          tabs,
          activeTab,
          tabHandler: 'setMoneyMarketDetailTab',
          tabDataAttr: 'data-mm-tab'
        })
      : '';

    container.innerHTML = `
      <div class="space-y-3">
        <!-- Instrument Header -->
        ${mmHeroHtml}

        <!-- Body: Main Tab Content + Persistent Investment Panel -->
        <div class="grid grid-cols-1 xl:grid-cols-12 gap-3 items-start">
          <div class="xl:col-span-8 space-y-3">${tabBody}</div>
          <div class="xl:col-span-4">${renderPersistentMmOrderPanel(inst, summary)}</div>
        </div>
      </div>
    `;

    if (activeTab === 'history') {
      setTimeout(() => mountMmChart(inst), 10);
    }
  }

  function renderMmOverviewTab(inst) {
    const sample1L = MoneyMarketEngine.calculateInvestmentQuote(inst, 100000);
    const curMonth = (state.simClock && state.simClock.currentSimMonth) || 0;
    const matMonth = curMonth + MoneyMarketEngine.daysToSimMonths(inst.maturityDays);
    return `
      <div class="terminal-panel p-4 space-y-4">
        <div class="text-[13px] text-on-background leading-relaxed">
          ${esc(inst.description)}
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          ${renderCard({ variant: 'info', tone: 'neutral', label: 'MATURITY TENURE', valueHtml: `<span class="font-num">${inst.maturityDays}</span> <span class="text-[11px] font-sans">Days</span>`, valueSizeClass: 'text-[15px] font-bold' })}
          ${renderCard({ variant: 'info', tone: 'cyan', label: 'START → MATURITY', value: `${MoneyMarketEngine.formatSimDateLabel(curMonth)} → ${MoneyMarketEngine.formatSimDateLabel(matMonth)}`, valueSizeClass: 'text-[12px] font-bold text-[#67b4c3]' })}
          ${renderCard({ variant: 'info', tone: 'neutral', label: 'BENCHMARK REF', numeric: false, value: inst.benchmarkRef, valueSizeClass: 'text-[12.5px] font-bold' })}
          ${renderCard({ variant: 'summary', tone: 'positive', label: 'SAMPLE ₹1,00,000 MATURITY', value: fmtINR(sample1L.maturityProceeds), valueColorClass: 'text-[#6ec498]', valueSizeClass: 'text-[15px] font-bold' })}
        </div>
        <div class="p-3 rounded bg-[#060708] border border-outline space-y-1.5 text-[11px]">
          <div class="text-white font-bold">COLLATERAL &amp; WITHDRAWAL TERMS</div>
          <div class="text-on-surface-variant"><strong class="text-white">Backing / Collateral:</strong> ${esc(inst.collateral)}</div>
          <div class="text-on-surface-variant"><strong class="text-white">Settlement &amp; Withdrawal Rule:</strong> ${esc(inst.withdrawalTerms)}</div>
        </div>
      </div>
    `;
  }

  function renderMmFinancialsTab(inst) {
    const isDisc = inst.pricingConvention === 'DISCOUNTED';
    const slabs = [25000, 50000, 100000, 250000, 500000].filter((a) => a >= inst.minInvestment);
    return `
      <div class="terminal-panel p-4 space-y-4">
        <div class="p-3 rounded bg-[#060708] border border-outline space-y-1.5 text-[11px]">
          <div class="text-primary font-bold">${isDisc ? 'ZERO-COUPON DISCOUNTED PRICING CONVENTION' : '<span class="font-num">365</span>-DAY SIMPLE INTEREST PLACEMENT CONVENTION'}</div>
          ${isDisc ? `
            <div class="text-white">Purchase Price = Face Value ÷ (1 + Yield × <span class="font-num">${inst.maturityDays} ÷ 365</span>)</div>
            <div class="text-on-surface-variant">At <span class="font-num">₹100</span> Face Value and <span class="font-num">${inst.annualYieldPct.toFixed(2)}%</span> annualised yield: Purchase Price = <strong class="font-num text-white">${fmtINR(inst.unitPurchasePrice, 4)}</strong>, Discount = <strong class="font-num text-tertiary">${fmtINR(inst.unitReturn, 4)}</strong>. No duplicate coupon is paid because the full gain is realized by redeeming at Face Value.</div>
          ` : `
            <div class="text-white">Interest = Principal × Rate × <span class="font-num">${inst.maturityDays} ÷ 365</span> | Maturity Proceeds = Principal + Interest</div>
            <div class="text-on-surface-variant">Per <span class="font-num">₹100</span> Principal at <span class="font-num">${inst.annualYieldPct.toFixed(2)}%</span> annualised yield over <span class="font-num">${inst.maturityDays}</span> days: Interest = <strong class="font-num text-tertiary">${fmtINR(inst.unitReturn, 4)}</strong>, Total Maturity Value = <strong class="font-num text-white">${fmtINR(inst.unitMaturityValue, 4)}</strong>.</div>
          `}
        </div>

        <div class="text-[11px] font-bold text-white">SLAB COMPARISON TABLE (INCLUDING <span class="font-num">0.1%</span> TRANSACTION FEE)</div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-[11px]">
            <thead class="bg-[#0b0e12] text-on-surface-variant border-b border-outline uppercase text-[10px]">
              <tr>
                <th class="py-2 px-2.5">Investment Amount</th>
                <th class="py-2 px-2.5 text-right">${isDisc ? 'Face Value' : 'Principal'}</th>
                <th class="py-2 px-2.5 text-right">${isDisc ? 'Discount Gain' : 'Gross Interest'}</th>
                <th class="py-2 px-2.5 text-right">Fee (0.1%)</th>
                <th class="py-2 px-2.5 text-right">Total Cash Debit</th>
                <th class="py-2 px-2.5 text-right">Maturity Proceeds</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${slabs.map((amt) => {
                const q = MoneyMarketEngine.calculateInvestmentQuote(inst, amt);
                return `
                  <tr>
                    <td class="py-2 px-2.5 font-num font-bold text-white">${fmtINR(amt, 0)}</td>
                    <td class="py-2 px-2.5 text-right font-num text-white">${fmtINR(q.faceValue)}</td>
                    <td class="py-2 px-2.5 text-right font-num text-tertiary font-bold">+${fmtINR(q.expectedReturn)}</td>
                    <td class="py-2 px-2.5 text-right font-num text-secondary">${fmtINR(q.fee)}</td>
                    <td class="py-2 px-2.5 text-right font-num text-primary font-bold">${fmtINR(q.totalCashDebit)}</td>
                    <td class="py-2 px-2.5 text-right font-num text-white font-bold">${fmtINR(q.maturityProceeds)}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderMmScheduleTab(inst, instPositions) {
    const curMonth = (state.simClock && state.simClock.currentSimMonth) || 0;
    const minsPerMonth = (state.simClock && state.simClock.minutesPerSimulatedMonth) || 30;
    const matDeltaMonths = MoneyMarketEngine.daysToSimMonths(inst.maturityDays);
    const estRealMinutes = Math.max(0.5, round2(matDeltaMonths * minsPerMonth));
    return `
      <div class="terminal-panel p-4 space-y-4">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-[9px] text-on-surface-variant">GLOBAL CLOCK RATE</div>
            <div class="text-[13px] font-bold text-white mt-0.5"><span class="font-num">${minsPerMonth}</span> real min = <span class="font-num">1</span> sim month</div>
          </div>
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-[9px] text-on-surface-variant">SIMULATED TENURE</div>
            <div class="text-[13px] font-bold text-primary mt-0.5"><span class="font-num">${inst.maturityDays}</span> days (<span class="font-num">${matDeltaMonths.toFixed(2)}</span> sim months)</div>
          </div>
          <div class="p-3 rounded bg-[#060708] border border-outline">
            <div class="text-[9px] text-on-surface-variant">EST. EVENT TIME TO MATURITY</div>
            <div class="text-[13px] font-bold text-tertiary mt-0.5"><span class="font-num">~${estRealMinutes}</span> real min</div>
          </div>
        </div>
        <div class="text-[11px] font-bold text-white">SCHEDULED MATURITIES FOR <span class="font-num">${esc(inst.id)}</span></div>
        ${instPositions.length === 0 ? `
          <div class="p-4 text-center text-on-surface-variant text-[11px] bg-[#060708] border border-outline rounded">No placements in <span class="font-num">${esc(inst.id)}</span> scheduled yet. Current Clock: Sim <span class="font-num">M${curMonth.toFixed(2)}</span>.</div>
        ` : `
          <div class="space-y-2">
            ${instPositions.map((p) => `
              <div class="p-3 rounded bg-[#060708] border border-outline flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div>
                  <span class="font-num text-primary font-bold">${esc(p.id)}</span> · Start <span class="font-num">${esc(p.startDateLabel)}</span> → Maturity <strong class="font-num text-white">${esc(p.maturityDateLabel)}</strong>
                </div>
                <div>
                  <span class="text-white font-num font-bold">${fmtINR(p.expectedMaturityProceeds)}</span>
                  ${global.BadgeUI ? global.BadgeUI.renderOrderStatus(p.status, 'xs') : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(p.status)}</span>`}
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    `;
  }

  function renderMmRiskTab(inst) {
    return `
      <div class="terminal-panel p-4 space-y-3">
        <div class="flex items-center justify-between p-3 rounded bg-[#060708] border border-outline text-[12px]">
          <span class="text-on-surface-variant">Simulated Risk Classification:</span>
          ${global.BadgeUI ? global.BadgeUI.renderRiskBadge(inst.riskLevel, 'sm', 'Risk') : `<span class="${riskBadgeClass(inst.riskLevel)}">${esc(inst.riskLevel)} Risk</span>`}
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
          <div class="p-3 rounded bg-[#060708] border border-outline space-y-1.5">
            <div class="text-primary font-bold">CREDIT &amp; COUNTERPARTY PROFILE</div>
            <div class="text-white">Issuer: ${esc(inst.issuer)} (${esc(inst.issuerProfile)})</div>
            <div class="text-on-surface-variant">Simulated Credit Rating: <strong class="text-white">${esc(inst.creditRating)}</strong></div>
            <div class="text-on-surface-variant mt-1">${esc(inst.riskNote)}</div>
          </div>
          <div class="p-3 rounded bg-[#060708] border border-outline space-y-1.5">
            <div class="text-primary font-bold">COLLATERAL &amp; LIQUIDITY PROFILE</div>
            <div class="text-white">Liquidity Tier: ${esc(inst.liquidity)}</div>
            <div class="text-on-surface-variant">Security / Collateral: ${esc(inst.collateral)}</div>
            <div class="text-on-surface-variant">Terms: ${esc(inst.withdrawalTerms)}</div>
          </div>
        </div>
        <div class="p-3 rounded bg-secondary/10 border border-secondary/40 text-[11px] text-on-surface-variant">
          <strong class="text-secondary">Simulation Disclosure:</strong> Unsecured corporate debt (Commercial Paper) and bank deposits (CDs) carry higher credit &amp; liquidity stress sensitivity than sovereign Treasury Bills. Repo returns remain low risk subject to tri-party collateral and counterparty assumptions.
        </div>
      </div>
    `;
  }

  function renderMmHistoryTab(inst) {
    const hist = [...(inst.yieldHistory || [])].reverse().slice(0, 12);
    return `
      <div class="terminal-panel p-4 space-y-3">
        <div class="flex items-center justify-between">
          <span class="text-[12px] font-bold text-white"><span class="font-num">${esc(inst.id)}</span> UNIT PRICE &amp; YIELD HISTORY</span>
          <div class="flex gap-1.5">
            ${['line', 'area'].map((tp) => `
              <button onclick="setMmChartType('${tp}')" class="px-2.5 py-1 rounded text-[10px] uppercase cursor-pointer border ${mmFormState.chartType === tp ? 'bg-[#192f37] border-[#4b8a98] text-[#dff2f6] font-semibold' : 'bg-[#060708] text-on-surface-variant border-outline hover:text-white'}">${tp}</button>
            `).join('')}
          </div>
        </div>
        <div class="h-[260px] bg-[#060708] border border-outline rounded p-2">
          <canvas id="mm-detail-chart-canvas" class="w-full h-full"></canvas>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left text-[11px]">
            <thead class="bg-[#0b0e12] text-on-surface-variant border-b border-outline uppercase text-[10px]">
              <tr>
                <th class="py-1.5 px-2.5">Snapshot Time</th>
                <th class="py-1.5 px-2.5 text-right">Annualised Yield %</th>
                <th class="py-1.5 px-2.5 text-right">Unit Quote (₹100 Par)</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${hist.map((h) => `
                <tr>
                  <td class="py-1.5 px-2.5 font-num text-on-surface-variant">${new Date(h.time).toLocaleTimeString('en-IN', { hour12: false })}</td>
                  <td class="py-1.5 px-2.5 text-right font-num text-tertiary font-bold">${Number(h.yieldPct).toFixed(2)}%</td>
                  <td class="py-1.5 px-2.5 text-right font-num text-white">${fmtINR(h.price, 4)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function renderMmPositionTab(inst, instPositions) {
    const txns = (state.transactions || []).filter((t) => t.assetType === 'MONEY_MARKET' && t.ticker === inst.id);
    return `
      <div class="terminal-panel p-4 space-y-4">
        <div class="text-[12px] font-bold text-white">TEAM HOLDINGS IN <span class="font-num">${esc(inst.id)}</span></div>
        ${instPositions.length === 0 ? `
          <div class="p-4 bg-[#060708] border border-outline rounded text-on-surface-variant text-[11px]">No placements in <span class="font-num">${esc(inst.id)}</span> yet. Use the Investment Panel on the right to allocate cash.</div>
        ` : `
          <div class="space-y-2">
            ${instPositions.map((pos) => `
              <div class="p-3 rounded bg-[#060708] border border-outline grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div>
                  <div class="text-[9px] text-on-surface-variant"><span class="font-num">${esc(pos.id)}</span> (${esc(pos.status)})</div>
                  <div class="text-white font-bold">Cost: <span class="font-num">${fmtINR(pos.purchasePrice)}</span></div>
                </div>
                <div>
                  <div class="text-[9px] text-on-surface-variant">Principal / Face</div>
                  <div class="text-white font-num font-bold">${fmtINR(pos.principal)} (${pos.annualYieldPct.toFixed(2)}%)</div>
                </div>
                <div>
                  <div class="text-[9px] text-on-surface-variant">Accrued Return</div>
                  <div class="text-tertiary font-bold">${pos.status === 'ACTIVE' ? `<span class="font-num">${fmtSignedINR(pos.accruedInterest)}</span>` : `<span class="font-num">+${fmtINR(pos.settledReturn)}</span> settled`}</div>
                </div>
                <div>
                  <div class="text-[9px] text-on-surface-variant">Maturity (<span class="font-num">${esc(pos.maturityDateLabel)}</span>)</div>
                  <div class="text-primary font-num font-bold">${fmtINR(pos.status === 'ACTIVE' ? pos.expectedMaturityProceeds : pos.settledAmount)}</div>
                </div>
              </div>
            `).join('')}
          </div>
        `}

        <div class="text-[12px] font-bold text-white border-t border-outline pt-3">TRANSACTION HISTORY (<span class="font-num">${txns.length}</span>)</div>
        ${txns.length === 0 ? '<div class="text-on-surface-variant text-[11px]">No transactions yet for this instrument.</div>' : `
          <div class="space-y-1.5 text-[11px]">
            ${txns.map((t) => `
              <div class="p-2 rounded bg-[#060708] border border-outline flex justify-between">
                <span><strong class="${t.side === 'REDEEM' ? 'text-tertiary' : 'text-primary'}">${esc(t.type)}</strong> · <span class="font-num">${esc(t.time)}</span></span>
                <span class="text-white font-bold"><span class="font-num">${fmtINR(t.totalAmount)}</span> (Fee <span class="font-num">${fmtINR(t.fee)}</span>)</span>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    `;
  }

  function renderPersistentMmOrderPanel(inst, summary) {
    const prev = MoneyMarketEngine.previewMoneyMarketPurchase({
      instrumentId: inst.id,
      amount: mmFormState.amount,
      inputMode: mmFormState.inputMode
    });
    const q = prev.quote || MoneyMarketEngine.calculateInvestmentQuote(inst, mmFormState.amount, { inputMode: mmFormState.inputMode });
    const presets = Array.from(new Set([inst.minInvestment, 25000, 50000, 100000, 250000].filter((x) => x >= inst.minInvestment))).slice(0, 4);
    const canBuy = (state.marketStatus === 'OPEN' || state.marketStatus === 'EMERGENCY TRADING') && !inst.frozen && !inst.defaulted && !state.moneyMarketSettlementDelayActive;

    return `
      <div class="terminal-panel p-4 space-y-3">
        <div class="flex items-center justify-between border-b border-outline pb-2">
          <span class="text-white font-bold text-[13px]">INVEST IN <span class="font-num">${esc(inst.id)}</span></span>
          <span class="text-[10px] text-primary"><span class="font-num">0.1%</span> FEE</span>
        </div>

        <div>
          <div class="flex justify-between text-[10px] text-on-surface-variant mb-1">
            <span>${inst.pricingConvention === 'DISCOUNTED' && mmFormState.inputMode === 'FACE_VALUE' ? 'TARGET FACE VALUE (₹)' : 'INVESTMENT AMOUNT (₹)'}</span>
            <span>Free Cash: <span class="font-num">${fmtINR(summary.freeCash)}</span></span>
          </div>
          <input id="mm-buy-amount-input" type="number" min="${inst.minInvestment}" step="1000" value="${esc(mmFormState.amount)}" oninput="updateMmBuyAmount(this.value, '${inst.id}')" class="w-full bg-[#060708] border border-outline focus:border-primary rounded px-3 py-2 text-white font-num text-[13px] outline-none"/>
          <div class="grid grid-cols-4 gap-1 mt-1.5">
            ${presets.map((amt) => `
              <button onclick="setMmBuyPreset(${amt}, '${inst.id}')" class="py-1 rounded bg-[#141921] hover:border-primary border border-outline text-[10px] font-num text-on-surface-variant cursor-pointer">${amt >= 100000 ? `${amt / 100000}L` : `${amt / 1000}K`}</button>
            `).join('')}
          </div>
        </div>

        ${inst.pricingConvention === 'DISCOUNTED' ? `
          <div class="grid grid-cols-2 gap-1 bg-[#060708] p-1 rounded border border-outline text-[10px]">
            <button onclick="setMmInputMode('INVEST_COST', '${inst.id}')" class="py-1 rounded font-bold cursor-pointer ${mmFormState.inputMode === 'INVEST_COST' ? 'bg-primary text-black' : 'text-on-surface-variant hover:text-white'}">BY PURCHASE COST</button>
            <button onclick="setMmInputMode('FACE_VALUE', '${inst.id}')" class="py-1 rounded font-bold cursor-pointer ${mmFormState.inputMode === 'FACE_VALUE' ? 'bg-primary text-black' : 'text-on-surface-variant hover:text-white'}">BY FACE VALUE</button>
          </div>
        ` : ''}

        <div id="mm-buy-breakdown" class="bg-[#060708] p-3 rounded border border-outline space-y-1.5 text-[11px]">
          ${renderQuoteBreakdownRows(inst, q)}
          <div class="flex justify-between text-on-surface-variant"><span>Maturity Date:</span><span class="text-white font-num">${esc(prev.maturityDateLabel || MoneyMarketEngine.formatSimDateLabel(((state.simClock && state.simClock.currentSimMonth) || 0) + MoneyMarketEngine.daysToSimMonths(inst.maturityDays)))}</span></div>
          <div class="flex justify-between text-on-surface-variant"><span>Cash After Debit:</span><span class="text-white font-num font-bold">${fmtINR(prev.valid ? prev.estimatedCashAfter : Math.max(0, summary.freeCash - q.totalCashDebit))}</span></div>
        </div>

        <div id="mm-buy-error" class="${prev.valid ? 'hidden' : ''} p-2 rounded bg-error/15 border border-error/50 text-error text-[11px]">
          ${esc(prev.error)}
        </div>

        <button id="mm-buy-submit-btn" onclick="requestMoneyMarketConfirmation('${inst.id}')" ${(!prev.valid || !canBuy) ? 'disabled' : ''} class="w-full py-2.5 rounded font-extrabold text-[12px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed bg-tertiary hover:bg-[#00c853] text-black">
          REVIEW INVESTMENT →
        </button>
      </div>
    `;
  }

  function refreshMmPanelBreakdown(instId) {
    const inst = getMoneyMarketInstrument(instId);
    if (!inst) return;
    const summary = getPortfolioSummary();
    const prev = MoneyMarketEngine.previewMoneyMarketPurchase({
      instrumentId: inst.id,
      amount: mmFormState.amount,
      inputMode: mmFormState.inputMode
    });
    const q = prev.quote || MoneyMarketEngine.calculateInvestmentQuote(inst, mmFormState.amount, { inputMode: mmFormState.inputMode });
    const box = document.getElementById('mm-buy-breakdown');
    const err = document.getElementById('mm-buy-error');
    const btn = document.getElementById('mm-buy-submit-btn');
    const canBuy = (state.marketStatus === 'OPEN' || state.marketStatus === 'EMERGENCY TRADING') && !inst.frozen && !inst.defaulted && !state.moneyMarketSettlementDelayActive;

    if (box) {
      box.innerHTML = `${renderQuoteBreakdownRows(inst, q)}
        <div class="flex justify-between text-on-surface-variant"><span>Maturity Date:</span><span class="text-white font-num">${esc(prev.maturityDateLabel || MoneyMarketEngine.formatSimDateLabel(((state.simClock && state.simClock.currentSimMonth) || 0) + MoneyMarketEngine.daysToSimMonths(inst.maturityDays)))}</span></div>
        <div class="flex justify-between text-on-surface-variant"><span>Cash After Debit:</span><span class="text-white font-num font-bold">${fmtINR(prev.valid ? prev.estimatedCashAfter : Math.max(0, summary.freeCash - q.totalCashDebit))}</span></div>`;
    }
    if (err) {
      err.textContent = prev.error || '';
      err.classList.toggle('hidden', prev.valid);
    }
    if (btn) btn.disabled = !prev.valid || !canBuy;
  }

  function mountMmChart(inst) {
    const canvas = document.getElementById('mm-detail-chart-canvas');
    if (!canvas || !global.StockMarketChart || !inst) return;
    try {
      if (mmChartInstance) mmChartInstance.destroy();
      mmChartInstance = new global.StockMarketChart('mm-detail-chart-canvas', {
        ticker: inst.id,
        chartType: mmFormState.chartType || 'line',
        timeframe: '1D',
        showVolume: false
      });
    } catch (e) {}
  }

  // Global Event Handlers
  global.openMoneyMarketDetail = function (id) {
    const inst = getMoneyMarketInstrument(id);
    if (!inst) return;
    state.ui.selectedMoneyMarket = inst.id;
    state.ui.mmDetailTab = state.ui.mmDetailTab || 'overview';
    mmFormState.instrumentId = inst.id;
    if (Number(mmFormState.amount) < inst.minInvestment) {
      mmFormState.amount = inst.minInvestment;
    }
    if (global.navigateTo) global.navigateTo(`money-market/${inst.id}`);
  };

  global.setMoneyMarketCategory = function (cat) {
    state.ui.mmCategory = cat;
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.setMoneyMarketSearch = function (q) {
    state.ui.mmSearch = q;
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
    const inp = document.getElementById('mm-search-input');
    if (inp) {
      inp.focus();
      const len = inp.value.length;
      inp.setSelectionRange(len, len);
    }
  };

  global.setMoneyMarketSort = function (sort) {
    state.ui.mmSort = sort;
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.setMoneyMarketDetailTab = function (tab) {
    state.ui.mmDetailTab = tab;
    renderMoneyMarketDetailView();
  };

  global.setMmChartType = function (tp) {
    mmFormState.chartType = tp;
    renderMoneyMarketDetailView();
  };

  global.setMmCalcInstrument = function (id) {
    mmFormState.instrumentId = id;
    const inst = getMoneyMarketInstrument(id);
    if (inst && Number(mmFormState.amount) < inst.minInvestment) {
      mmFormState.amount = inst.minInvestment;
    }
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.updateMmCalcAmount = function (val) {
    mmFormState.amount = val;
    const inst = getMoneyMarketInstrument(mmFormState.instrumentId) || getAllMoneyMarketInstruments()[0];
    const box = document.getElementById('mm-calc-breakdown');
    if (box && inst) {
      const q = MoneyMarketEngine.calculateInvestmentQuote(inst, val, { inputMode: mmFormState.inputMode });
      box.innerHTML = renderQuoteBreakdownRows(inst, q);
    }
  };

  global.updateMmBuyAmount = function (val, id) {
    mmFormState.amount = val;
    refreshMmPanelBreakdown(id);
  };

  global.setMmBuyPreset = function (amt, id) {
    mmFormState.amount = amt;
    const inp = document.getElementById('mm-buy-amount-input');
    if (inp) inp.value = amt;
    refreshMmPanelBreakdown(id);
  };

  global.setMmInputMode = function (mode, id) {
    mmFormState.inputMode = mode;
    renderMoneyMarketDetailView();
  };

  global.setMoneyMarketViewMode = function (mode) {
    state.ui.mmViewMode = mode === 'table' ? 'table' : 'cards';
    if (global.MarketsUI) global.MarketsUI.renderMarketsView();
  };

  global.MoneyMarketUI = {
    renderMoneyMarketSection,
    renderMoneyMarketDetailView,
    getMmFormState: () => mmFormState
  };
})(typeof window !== 'undefined' ? window : globalThis);
