/**
 * Economic Calendar UI — Daily, Weekly & Agenda Views + Event Detail Modal
 * Preserves Obsidian/Cyan dark terminal theme.
 */
(function (global) {
  'use strict';

  const uiState = {
    viewMode: 'agenda', // 'daily' | 'weekly' | 'agenda'
    selectedDate: '2026-12-08',
    country: 'ALL',
    category: 'ALL',
    impact: 'ALL',
    market: 'ALL',
    status: 'ALL',
    search: '',
    detailEventId: null
  };

  function getCalEngine() {
    return global.EconomicCalendarEngine;
  }

  function impactBadge(impact) {
    if (global.BadgeUI && typeof global.BadgeUI.renderSeverityBadge === 'function') {
      return global.BadgeUI.renderSeverityBadge(impact, 'xs');
    }
    const lvl = String(impact || 'Low').toUpperCase();
    if (lvl === 'HIGH') return '<span class="bs-badge bs-badge--xs bs-badge--warning">High</span>';
    if (lvl === 'MEDIUM') return '<span class="bs-badge bs-badge--xs bs-badge--info">Medium</span>';
    return '<span class="bs-badge bs-badge--xs bs-badge--neutral">Low</span>';
  }

  function statusBadge(status) {
    if (global.BadgeUI && typeof global.BadgeUI.renderCalendarStatus === 'function') {
      return global.BadgeUI.renderCalendarStatus(status, 'xs');
    }
    const s = String(status || 'SCHEDULED').toUpperCase();
    if (s === 'RELEASED') return '<span class="bs-badge bs-badge--xs bs-badge--success">Released</span>';
    if (s === 'DELAYED') return '<span class="bs-badge bs-badge--xs bs-badge--warning">Delayed</span>';
    if (s === 'CANCELLED') return '<span class="bs-badge bs-badge--xs bs-badge--neutral">Cancelled</span>';
    return '<span class="bs-badge bs-badge--xs bs-badge--info">Scheduled</span>';
  }

  function shiftDate(dateStr, deltaDays) {
    const d = new Date(dateStr + 'T00:00:00Z');
    if (isNaN(d.getTime())) return '2026-12-08';
    d.setUTCDate(d.getUTCDate() + deltaDays);
    return d.toISOString().slice(0, 10);
  }

  function renderEventRow(ev, eng) {
    const actualDisplay = ev.status === 'RELEASED' && ev.actual != null ? `<span class="font-num text-tertiary font-bold">${ev.actual}</span>` : '<span class="text-on-surface-variant">—</span>';
    const countdown = eng.getCountdownText(ev);
    return `
      <tr onclick="openCalendarEventDetail('${ev.id}')" class="hover:bg-white/[0.03] transition-colors cursor-pointer">
        <td class="py-2.5 px-3 text-[11px]">
          <div class="text-white font-num font-bold">${ev.scheduledTime}</div>
          <div class="text-[10px] font-num text-primary">${countdown}</div>
        </td>
        <td class="py-2.5 px-3 text-[11px] whitespace-nowrap">
          <span class="mr-1">${ev.flag || '🌐'}</span><span class="text-on-surface-variant font-bold">${ev.country}</span>
        </td>
        <td class="py-2.5 px-3">
          <div class="text-white font-semibold text-[12px]">${ev.event}</div>
          <div class="text-[10px] text-on-surface-variant">${ev.category}</div>
        </td>
        <td class="py-2.5 px-3 text-center">${impactBadge(ev.impact)}</td>
        <td class="py-2.5 px-3 text-right font-num text-[11px] text-on-surface-variant">${ev.previous ?? '—'}</td>
        <td class="py-2.5 px-3 text-right font-num text-[11px] text-white">${ev.forecast ?? '—'}</td>
        <td class="py-2.5 px-3 text-right text-[11px]">${actualDisplay}</td>
        <td class="py-2.5 px-3 text-center">${statusBadge(ev.status)}</td>
      </tr>
    `;
  }

  function renderDetailModal(ev) {
    if (!ev) return '';
    const actualVal = ev.status === 'RELEASED' && ev.actual != null ? ev.actual : 'Pending Release';
    const actualHasNum = ev.status === 'RELEASED' && ev.actual != null;
    const marketsHtml = (ev.affectedMarkets || []).map((m) => (global.BadgeUI ? global.BadgeUI.render({ label: m, variant: 'info', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--info">${m}</span>`)).join(' ');
    return `
      <div class="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4" onclick="closeCalendarEventDetail()">
        <div class="bg-[#0f1318] border border-outline rounded-lg max-w-xl w-full p-5 flex flex-col gap-4 shadow-2xl" onclick="event.stopPropagation()">
          <div class="flex items-start justify-between gap-3 border-b border-outline pb-3">
            <div>
              <div class="flex items-center gap-2 text-[11px] text-on-surface-variant mb-1">
                <span>${ev.flag || '🌐'} ${ev.country}</span>
                <span>•</span>
                <span>${ev.category}</span>
                <span>•</span>
                <span class="font-num">${ev.scheduledDate} ${ev.scheduledTime}</span>
              </div>
              <h3 class="text-white font-bold text-[15px]">${ev.event}</h3>
            </div>
            <button onclick="closeCalendarEventDetail()" class="text-on-surface-variant hover:text-white text-[12px] px-2 py-1 border border-outline rounded cursor-pointer">ESC</button>
          </div>

          <div class="grid grid-cols-3 gap-2 text-[11px]">
            <div class="bg-[#15181e] border border-outline rounded p-2.5">
              <div class="text-on-surface-variant text-[10px]">PREVIOUS</div>
              <div class="text-white font-num font-bold text-[13px] mt-0.5">${ev.previous ?? '—'}</div>
            </div>
            <div class="bg-[#15181e] border border-outline rounded p-2.5">
              <div class="text-on-surface-variant text-[10px]">FORECAST</div>
              <div class="text-primary font-num font-bold text-[13px] mt-0.5">${ev.forecast ?? '—'}</div>
            </div>
            <div class="bg-[#15181e] border border-outline rounded p-2.5">
              <div class="text-on-surface-variant text-[10px]">ACTUAL</div>
              <div class="text-tertiary ${actualHasNum ? 'font-num ' : ''}font-bold text-[13px] mt-0.5">${actualVal}</div>
            </div>
          </div>

          <div class="flex flex-col gap-2 text-[12px] text-on-surface-variant leading-relaxed">
            <div><span class="text-white font-semibold">Description:</span> ${ev.description || 'Scheduled macroeconomic indicator release.'}</div>
            <div><span class="text-white font-semibold">Indicator Explanation:</span> ${ev.indicatorExplanation || 'Measures key macroeconomic activity.'}</div>
            <div><span class="text-white font-semibold">Why It Matters:</span> ${ev.whyItMatters || 'Influences market pricing and rate expectations.'}</div>
          </div>

          <div class="flex items-center justify-between border-t border-outline pt-3 text-[11px]">
            <div class="flex items-center gap-1.5 flex-wrap"><span class="text-on-surface-variant">AFFECTED:</span> ${marketsHtml}</div>
            <div>${statusBadge(ev.status)}</div>
          </div>
        </div>
      </div>
    `;
  }

  function renderCalendarView() {
    const root = document.getElementById('economic-calendar-dynamic-root');
    const eng = getCalEngine();
    if (!root || !eng) return;

    const stats = eng.getSummaryStats();
    const categories = eng.getCategories();
    const clk = eng.getSimClockInfo();

    const filters = {
      country: uiState.country,
      category: uiState.category,
      impact: uiState.impact,
      market: uiState.market,
      status: uiState.status,
      search: uiState.search,
      date: uiState.viewMode === 'daily' ? uiState.selectedDate : null
    };
    const events = eng.getPublishedEvents(filters);
    const detailEv = uiState.detailEventId ? eng.getPublishedEvents().find((e) => e.id === uiState.detailEventId) : null;

    let bodyHtml = '';
    if (events.length === 0) {
      bodyHtml = `<div class="p-8 text-center text-on-surface-variant text-[12px]">No economic events match the current filters.</div>`;
    } else if (uiState.viewMode === 'weekly') {
      const grouped = {};
      events.forEach((ev) => {
        if (!grouped[ev.scheduledDate]) grouped[ev.scheduledDate] = [];
        grouped[ev.scheduledDate].push(ev);
      });
      bodyHtml = Object.keys(grouped).sort().map((dateKey) => `
        <div class="border-b border-outline last:border-b-0">
          <div class="bg-[#15181e] px-3 py-1.5 text-[11px] font-bold text-primary border-b border-outline"><span class="font-num">${dateKey}</span> (<span class="font-num">${grouped[dateKey].length}</span> events)</div>
          <table class="w-full text-left whitespace-nowrap">
            <tbody class="divide-y divide-outline">${grouped[dateKey].map((e) => renderEventRow(e, eng)).join('')}</tbody>
          </table>
        </div>
      `).join('');
    } else {
      bodyHtml = `
        <div class="overflow-x-auto">
          <table class="w-full text-left whitespace-nowrap">
            <thead class="bg-[#15181e] text-[10px] text-on-surface-variant border-b border-outline sticky top-0">
              <tr>
                <th class="py-2.5 px-3">TIME / CLOCK</th>
                <th class="py-2.5 px-3">REGION</th>
                <th class="py-2.5 px-3">EVENT &amp; CATEGORY</th>
                <th class="py-2.5 px-3 text-center">IMPACT</th>
                <th class="py-2.5 px-3 text-right">PREV</th>
                <th class="py-2.5 px-3 text-right">FORECAST</th>
                <th class="py-2.5 px-3 text-right">ACTUAL</th>
                <th class="py-2.5 px-3 text-center">STATUS</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline">
              ${events.map((e) => renderEventRow(e, eng)).join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    const { renderCard } = global.CardUI;
    root.innerHTML = `
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        ${renderCard({ variant: 'summary', tone: 'neutral', icon: 'today', label: "TODAY'S EVENTS", value: String(stats.todayCount), valueSizeClass: 'text-[20px] font-bold' })}
        ${renderCard({ variant: 'summary', tone: 'negative', icon: 'priority_high', label: 'HIGH-IMPACT EVENTS', value: String(stats.highImpactCount), valueColorClass: 'text-[#df838d]', valueSizeClass: 'text-[20px] font-bold' })}
        ${renderCard({ variant: 'summary', tone: 'cyan', icon: 'schedule', label: 'UPCOMING EVENTS', value: String(stats.upcomingCount), valueColorClass: 'text-[#67b4c3]', valueSizeClass: 'text-[20px] font-bold' })}
        ${renderCard({ variant: 'perf', layout: 'split', tone: 'positive', icon: 'check_circle', label: 'RELEASED EVENTS', value: String(stats.releasedCount), valueSizeClass: 'text-[20px] font-bold' })}
      </div>

      <div class="terminal-panel p-3 flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-1.5">
          <button onclick="setCalendarViewMode('daily')" class="px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${uiState.viewMode === 'daily' ? 'bg-primary text-black' : 'bg-[#15181e] text-on-surface-variant border border-outline'}">DAILY</button>
          <button onclick="setCalendarViewMode('weekly')" class="px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${uiState.viewMode === 'weekly' ? 'bg-primary text-black' : 'bg-[#15181e] text-on-surface-variant border border-outline'}">WEEKLY</button>
          <button onclick="setCalendarViewMode('agenda')" class="px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${uiState.viewMode === 'agenda' ? 'bg-primary text-black' : 'bg-[#15181e] text-on-surface-variant border border-outline'}">AGENDA</button>
          <span class="ml-2 text-[10px] text-on-surface-variant">SIM CLOCK: <span class="font-num">M${clk.currentSimMonth.toFixed(1)} • R${clk.simRound}</span></span>
        </div>

        <div class="flex items-center gap-1.5 text-[11px]">
          <button onclick="shiftCalendarDate(-1)" class="px-2 py-1 rounded bg-[#15181e] border border-outline text-on-surface-variant hover:text-white cursor-pointer">&lt;</button>
          <span class="px-2 text-white font-num font-bold">${uiState.selectedDate}</span>
          <button onclick="shiftCalendarDate(1)" class="px-2 py-1 rounded bg-[#15181e] border border-outline text-on-surface-variant hover:text-white cursor-pointer">&gt;</button>
        </div>
      </div>

      <div class="terminal-panel p-3 flex flex-wrap items-center gap-2 text-[11px]">
        <input type="text" value="${uiState.search}" oninput="setCalendarFilter('search', this.value)" placeholder="Search events..." class="bg-[#15181e] border border-outline rounded px-2.5 py-1 text-white placeholder-on-surface-variant focus:outline-none focus:border-primary w-44" />
        <select onchange="setCalendarFilter('country', this.value)" class="bg-[#15181e] border border-outline rounded px-2 py-1 text-white">
          <option value="ALL">All Regions</option>
          <option value="IN" ${uiState.country === 'IN' ? 'selected' : ''}>India (IN)</option>
          <option value="US" ${uiState.country === 'US' ? 'selected' : ''}>United States (US)</option>
          <option value="GLOBAL" ${uiState.country === 'GLOBAL' ? 'selected' : ''}>Global</option>
        </select>
        <select onchange="setCalendarFilter('category', this.value)" class="bg-[#15181e] border border-outline rounded px-2 py-1 text-white">
          <option value="ALL">All Categories</option>
          ${categories.map((c) => `<option value="${c}" ${uiState.category === c ? 'selected' : ''}>${c}</option>`).join('')}
        </select>
        <select onchange="setCalendarFilter('impact', this.value)" class="bg-[#15181e] border border-outline rounded px-2 py-1 text-white">
          <option value="ALL">All Impact</option>
          <option value="High" ${uiState.impact === 'High' ? 'selected' : ''}>High</option>
          <option value="Medium" ${uiState.impact === 'Medium' ? 'selected' : ''}>Medium</option>
          <option value="Low" ${uiState.impact === 'Low' ? 'selected' : ''}>Low</option>
        </select>
        <select onchange="setCalendarFilter('status', this.value)" class="bg-[#15181e] border border-outline rounded px-2 py-1 text-white">
          <option value="ALL">All Status</option>
          <option value="SCHEDULED" ${uiState.status === 'SCHEDULED' ? 'selected' : ''}>Scheduled</option>
          <option value="RELEASED" ${uiState.status === 'RELEASED' ? 'selected' : ''}>Released</option>
          <option value="DELAYED" ${uiState.status === 'DELAYED' ? 'selected' : ''}>Delayed</option>
          <option value="CANCELLED" ${uiState.status === 'CANCELLED' ? 'selected' : ''}>Cancelled</option>
        </select>
        <button onclick="clearCalendarFilters()" class="px-2.5 py-1 rounded bg-white/5 hover:bg-white/10 text-on-surface-variant hover:text-white cursor-pointer">CLEAR</button>
      </div>

      <div class="terminal-panel flex-1 overflow-hidden">
        <div class="panel-header">
          <span class="text-white font-bold text-[13px]">ECONOMIC CALENDAR</span>
          <span class="text-[11px] text-on-surface-variant"><span class="font-num">${events.length}</span> PUBLISHED EVENTS</span>
        </div>
        ${bodyHtml}
      </div>
      ${renderDetailModal(detailEv)}
    `;
  }

  global.setCalendarViewMode = function (mode) {
    uiState.viewMode = mode;
    renderCalendarView();
  };

  global.shiftCalendarDate = function (delta) {
    uiState.selectedDate = shiftDate(uiState.selectedDate, delta);
    renderCalendarView();
  };

  global.setCalendarFilter = function (key, val) {
    uiState[key] = val;
    renderCalendarView();
  };

  global.clearCalendarFilters = function () {
    uiState.country = 'ALL';
    uiState.category = 'ALL';
    uiState.impact = 'ALL';
    uiState.market = 'ALL';
    uiState.status = 'ALL';
    uiState.search = '';
    renderCalendarView();
  };

  global.openCalendarEventDetail = function (id) {
    uiState.detailEventId = id;
    renderCalendarView();
  };

  global.closeCalendarEventDetail = function () {
    uiState.detailEventId = null;
    renderCalendarView();
  };

  global.EconomicCalendarUI = {
    renderCalendarView
  };
})(typeof window !== 'undefined' ? window : globalThis);
