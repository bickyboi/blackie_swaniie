/**
 * Notifications UI — Top-Nav Dropdown + Dedicated Full-Page History
 */
(function (global) {
  'use strict';

  const ui = {
    dropdownOpen: false,
    dropdownFilter: 'ALL', // 'ALL' | 'UNREAD' | 'IMPORTANT' | 'Trading & Orders' | 'Market Alerts' | 'Portfolio & Investments'
    pageTab: 'all', // 'all' | 'unread' | 'important' | 'archived'
    category: 'ALL',
    priority: 'ALL',
    search: ''
  };

  function getEng() {
    return global.NotificationEngine;
  }

  function categoryIcon(cat) {
    const map = {
      'Trading & Orders': 'receipt_long',
      'Portfolio & Investments': 'pie_chart',
      'Market Alerts': 'trending_up',
      'News & Economic Events': 'newspaper',
      'Competition & Leaderboard': 'leaderboard',
      'Team Activity': 'groups',
      'Event & Schedule': 'schedule',
      'System & Account': 'security'
    };
    return map[cat] || 'notifications';
  }

  function priorityBadge(p) {
    if (global.BadgeUI && typeof global.BadgeUI.renderSeverityBadge === 'function') {
      return global.BadgeUI.renderSeverityBadge(p, 'xs');
    }
    if (p === 'Critical') return '<span class="bs-badge bs-badge--xs bs-badge--error">Critical</span>';
    if (p === 'Important') return '<span class="bs-badge bs-badge--xs bs-badge--warning">Important</span>';
    return '<span class="bs-badge bs-badge--xs bs-badge--neutral">Normal</span>';
  }

  function updateBadge() {
    const eng = getEng();
    const badge = document.getElementById('notif-unread-badge');
    if (!eng || !badge) return;
    const count = eng.getUnreadCount();
    badge.textContent = count > 99 ? '99+' : String(count);
    badge.classList.toggle('hidden', count === 0);
  }

  function renderDropdown() {
    const panel = document.getElementById('notif-dropdown-panel');
    const eng = getEng();
    if (!panel || !eng) return;

    if (!ui.dropdownOpen) {
      panel.classList.add('hidden');
      return;
    }
    panel.classList.remove('hidden');

    const unread = eng.getUnreadCount();
    const filterOpts = { archived: false };
    if (ui.dropdownFilter === 'UNREAD') filterOpts.unreadOnly = true;
    else if (ui.dropdownFilter === 'IMPORTANT') filterOpts.importantOnly = true;
    else if (ui.dropdownFilter !== 'ALL') filterOpts.category = ui.dropdownFilter;

    const items = eng.getNotifications(filterOpts).slice(0, 12);

    panel.innerHTML = `
      <div class="p-3 border-b border-outline flex items-center justify-between bg-[#15181e]">
        <div class="flex items-center gap-2">
          <span class="text-white font-bold text-[12px]">Notifications</span>
          ${global.BadgeUI ? global.BadgeUI.render({ labelHtml: `<span class="font-num">${unread}</span> unread`, variant: 'info', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--info"><span class="font-num">${unread}</span> unread</span>`}
        </div>
        <div class="flex items-center gap-2 text-[10px]">
          <button onclick="markAllNotificationsRead()" class="text-on-surface-variant hover:text-white cursor-pointer">Mark all read</button>
          <button onclick="openAllNotificationsPage()" class="text-primary hover:underline font-bold cursor-pointer">View All</button>
        </div>
      </div>
      <div class="px-2 py-1.5 border-b border-outline flex items-center gap-1 overflow-x-auto text-[10px]">
        ${['ALL', 'UNREAD', 'IMPORTANT', 'Trading & Orders', 'Market Alerts', 'Portfolio & Investments'].map((f) => {
          const label = f === 'ALL' ? 'All' : f === 'UNREAD' ? 'Unread' : f === 'IMPORTANT' ? 'Important' : f.split(' ')[0];
          const active = ui.dropdownFilter === f;
          return `<button onclick="setNotifDropdownFilter('${f}')" class="px-2 py-0.5 rounded cursor-pointer whitespace-nowrap ${active ? 'bg-primary text-black font-bold' : 'text-on-surface-variant hover:text-white'}">${label}</button>`;
        }).join('')}
      </div>
      <div class="max-h-80 overflow-y-auto divide-y divide-outline">
        ${items.length === 0 ? `<div class="p-6 text-center text-on-surface-variant text-[11px]">No notifications to display.</div>` : items.map((n) => `
          <div onclick="handleNotificationClick('${n.notification_id}')" class="p-3 hover:bg-white/[0.03] cursor-pointer flex items-start gap-2.5 ${n.is_read ? 'opacity-70' : ''}">
            <span class="material-symbols-outlined text-[16px] text-primary mt-0.5">${categoryIcon(n.category)}</span>
            <div class="flex-1 min-w-0">
              <div class="flex items-center justify-between gap-2">
                <span class="text-white font-semibold text-[11px] truncate">${n.title}</span>
                ${!n.is_read ? '<span class="w-1.5 h-1.5 rounded-full bg-primary shrink-0"></span>' : ''}
              </div>
              <div class="text-[11px] text-on-surface-variant truncate mt-0.5">${n.description}</div>
              <div class="flex items-center gap-2 mt-1 text-[9px] text-on-surface-variant">
                <span class="font-num">${n.simulation_timestamp || ''}</span>
                ${priorityBadge(n.priority)}
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderNotificationsView() {
    const root = document.getElementById('notifications-dynamic-root');
    const eng = getEng();
    if (!root || !eng) return;

    const all = eng.getNotifications({});
    const unreadCount = eng.getUnreadCount();
    const importantCount = all.filter((n) => !n.is_archived && (n.priority === 'Important' || n.priority === 'Critical')).length;
    const todayStr = new Date().toISOString().slice(0, 10);
    const todayCount = all.filter((n) => !n.is_archived && String(n.created_at || '').startsWith(todayStr)).length;

    const filterOpts = {
      archived: ui.pageTab === 'archived',
      unreadOnly: ui.pageTab === 'unread',
      importantOnly: ui.pageTab === 'important',
      category: ui.category,
      priority: ui.priority,
      search: ui.search
    };
    const list = eng.getNotifications(filterOpts);

    const { renderCard } = global.CardUI;
    root.innerHTML = `
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
        ${renderCard({ variant: 'summary', tone: 'neutral', icon: 'notifications', label: 'TOTAL NOTIFICATIONS', value: String(all.length), valueSizeClass: 'text-[20px] font-bold' })}
        ${renderCard({ variant: 'summary', tone: 'cyan', icon: 'mark_email_unread', label: 'UNREAD NOTIFICATIONS', value: String(unreadCount), valueColorClass: 'text-[#67b4c3]', valueSizeClass: 'text-[20px] font-bold' })}
        ${renderCard({ variant: 'summary', tone: 'amber', icon: 'notification_important', label: 'IMPORTANT NOTIFICATIONS', value: String(importantCount), valueColorClass: 'text-[#d5a358]', valueSizeClass: 'text-[20px] font-bold' })}
        ${renderCard({ variant: 'perf', layout: 'split', tone: 'positive', icon: 'today', label: "TODAY'S NOTIFICATIONS", value: String(todayCount), valueSizeClass: 'text-[20px] font-bold' })}
      </div>

      <div class="terminal-panel p-3 flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-1.5 text-[11px]">
          ${['all', 'unread', 'important', 'archived'].map((t) => `
            <button onclick="setNotifPageTab('${t}')" class="px-2.5 py-1 rounded font-bold uppercase cursor-pointer ${ui.pageTab === t ? 'bg-primary text-black' : 'bg-[#15181e] text-on-surface-variant border border-outline'}">${t}</button>
          `).join('')}
        </div>
        <div class="flex items-center gap-2 text-[11px]">
          <button onclick="markAllNotificationsRead()" class="px-2.5 py-1 rounded bg-[#15181e] border border-outline text-primary hover:text-white cursor-pointer">MARK ALL READ</button>
          <button onclick="clearNotifFilters()" class="px-2.5 py-1 rounded bg-white/5 text-on-surface-variant hover:text-white cursor-pointer">CLEAR FILTERS</button>
        </div>
      </div>

      <div class="terminal-panel p-3 flex flex-wrap items-center gap-2 text-[11px]">
        <input type="text" value="${ui.search}" oninput="setNotifFilter('search', this.value)" placeholder="Search notifications, instrument, ref ID..." class="bg-[#15181e] border border-outline rounded px-2.5 py-1 text-white placeholder-on-surface-variant w-60" />
        <select onchange="setNotifFilter('category', this.value)" class="bg-[#15181e] border border-outline rounded px-2 py-1 text-white">
          <option value="ALL">All Categories</option>
          ${eng.CATEGORIES.map((c) => `<option value="${c}" ${ui.category === c ? 'selected' : ''}>${c}</option>`).join('')}
        </select>
        <select onchange="setNotifFilter('priority', this.value)" class="bg-[#15181e] border border-outline rounded px-2 py-1 text-white">
          <option value="ALL">All Priorities</option>
          <option value="Critical" ${ui.priority === 'Critical' ? 'selected' : ''}>Critical</option>
          <option value="Important" ${ui.priority === 'Important' ? 'selected' : ''}>Important</option>
          <option value="Normal" ${ui.priority === 'Normal' ? 'selected' : ''}>Normal</option>
        </select>
      </div>

      <div class="terminal-panel flex-1 overflow-hidden">
        <div class="panel-header">
          <span class="text-white font-bold text-[13px]">NOTIFICATION HISTORY</span>
          <span class="text-[11px] text-on-surface-variant"><span class="font-num">${list.length}</span> ITEMS</span>
        </div>
        <div class="divide-y divide-outline">
          ${list.length === 0 ? `<div class="p-8 text-center text-on-surface-variant text-[12px]">No notifications match the current filters.</div>` : list.map((n) => `
            <div onclick="handleNotificationClick('${n.notification_id}')" class="p-3 hover:bg-white/[0.03] cursor-pointer flex items-center justify-between gap-3 ${n.is_read ? 'opacity-75' : ''}">
              <div class="flex items-start gap-3 min-w-0">
                <span class="material-symbols-outlined text-[18px] text-primary mt-0.5">${categoryIcon(n.category)}</span>
                <div class="min-w-0">
                  <div class="flex items-center gap-2">
                    <span class="text-white font-semibold text-[12px]">${n.title}</span>
                    ${priorityBadge(n.priority)}
                    ${!n.is_read ? '<span class="w-1.5 h-1.5 rounded-full bg-primary"></span>' : ''}
                  </div>
                  <div class="text-[11px] text-on-surface-variant mt-0.5">${n.description}</div>
                  <div class="text-[10px] text-on-surface-variant mt-1">${n.category} • <span class="font-num">${n.simulation_timestamp || ''}</span></div>
                </div>
              </div>
              <button onclick="event.stopPropagation(); archiveNotificationItem('${n.notification_id}')" class="px-2 py-1 rounded bg-[#15181e] border border-outline text-[10px] text-on-surface-variant hover:text-white cursor-pointer">ARCHIVE</button>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  global.toggleNotificationsDropdown = function () {
    ui.dropdownOpen = !ui.dropdownOpen;
    renderDropdown();
  };

  global.setNotifDropdownFilter = function (f) {
    ui.dropdownFilter = f;
    renderDropdown();
  };

  global.openAllNotificationsPage = function () {
    ui.dropdownOpen = false;
    renderDropdown();
    if (typeof global.navigateTo === 'function') global.navigateTo('notifications');
  };

  global.markAllNotificationsRead = function () {
    const eng = getEng();
    if (!eng) return;
    eng.markAllAsRead();
    updateBadge();
    renderDropdown();
    renderNotificationsView();
  };

  global.handleNotificationClick = function (id) {
    const eng = getEng();
    if (!eng) return;
    const item = eng.getNotifications({}).find((n) => n.notification_id === id);
    eng.markAsRead(id);
    ui.dropdownOpen = false;
    updateBadge();
    renderDropdown();
    if (item && item.destination_route && typeof global.navigateTo === 'function') {
      global.navigateTo(item.destination_route);
    } else {
      renderNotificationsView();
    }
  };

  global.archiveNotificationItem = function (id) {
    const eng = getEng();
    if (!eng) return;
    eng.archiveNotification(id);
    updateBadge();
    renderNotificationsView();
  };

  global.setNotifPageTab = function (tab) {
    ui.pageTab = tab;
    renderNotificationsView();
  };

  global.setNotifFilter = function (key, val) {
    ui[key] = val;
    renderNotificationsView();
  };

  global.clearNotifFilters = function () {
    ui.category = 'ALL';
    ui.priority = 'ALL';
    ui.search = '';
    renderNotificationsView();
  };

  global.NotificationsUI = {
    updateBadge,
    renderDropdown,
    renderNotificationsView
  };
})(typeof window !== 'undefined' ? window : globalThis);
