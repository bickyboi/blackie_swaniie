/**
 * Centralised Real-Time Notification Engine
 * Deduplicated, preference-aware, simulation-clock-synced, participant-safe.
 */
(function (global) {
  'use strict';

  const CATEGORIES = [
    'Trading & Orders',
    'Portfolio & Investments',
    'Market Alerts',
    'News & Economic Events',
    'Competition & Leaderboard',
    'Team Activity',
    'Event & Schedule',
    'System & Account'
  ];

  const DEFAULT_PREFERENCES = {
    trading: true,
    portfolio: true,
    priceAlerts: true,
    market: true,
    news: true,
    economicCalendar: true,
    leaderboard: true,
    teamActivity: true,
    eventReminders: true,
    desktop: false
  };

  function getState() {
    if (global.MarketState && global.MarketState.state) return global.MarketState.state;
    const eng = global.MarketEngine || global.BlackSwanMarket;
    return eng && typeof eng.getState === 'function'
      ? eng.getState()
      : null;
  }

  function ensureInitialized() {
    const state = getState();
    if (!state) return [];
    if (!Array.isArray(state.notifications)) {
      state.notifications = [];
    }
    if (!state.notificationPreferences) {
      state.notificationPreferences = { ...DEFAULT_PREFERENCES };
    }
    if (!state._notifDedupKeys) {
      state._notifDedupKeys = {};
    }
    return state.notifications;
  }

  function isCategoryEnabled(category, priority) {
    if (String(priority).toUpperCase() === 'CRITICAL' || category === 'System & Account') {
      return true; // Critical security/service notifications cannot be silently disabled
    }
    const state = getState();
    const prefs = (state && state.notificationPreferences) || DEFAULT_PREFERENCES;
    const map = {
      'Trading & Orders': prefs.trading,
      'Portfolio & Investments': prefs.portfolio,
      'Market Alerts': prefs.market || prefs.priceAlerts,
      'News & Economic Events': prefs.news || prefs.economicCalendar,
      'Competition & Leaderboard': prefs.leaderboard,
      'Team Activity': prefs.teamActivity,
      'Event & Schedule': prefs.eventReminders
    };
    return map[category] !== false;
  }

  function getSimTimestamp() {
    const state = getState();
    const clk = (state && state.simClock) || {};
    return `M${Number(clk.currentSimMonth || 0).toFixed(1)} • R${Number(clk.simRound || 1)}`;
  }

  function pushNotification(payload) {
    const list = ensureInitialized();
    const state = getState();
    if (!state) return null;

    const p = payload || {};
    const priority = p.priority || 'Normal';
    const category = p.category || 'System & Account';
    if (!isCategoryEnabled(category, priority)) return null;

    const dedupKey = p.deduplication_key || p.source_event_id || null;
    if (dedupKey && state._notifDedupKeys[dedupKey]) {
      return null; // Prevent duplicate notification for same source event
    }
    if (dedupKey) state._notifDedupKeys[dedupKey] = true;

    const nowIso = new Date().toISOString();
    const item = {
      notification_id: p.notification_id || `NTF-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      category,
      priority,
      title: p.title || 'Platform Notification',
      description: p.description || '',
      source_module: p.source_module || 'SYSTEM',
      source_event_id: p.source_event_id || null,
      related_market: p.related_market || null,
      related_instrument_id: p.related_instrument_id || null,
      related_transaction_id: p.related_transaction_id || null,
      destination_route: p.destination_route || 'dashboard',
      is_read: false,
      read_at: null,
      is_archived: false,
      archived_at: null,
      created_at: nowIso,
      simulation_timestamp: getSimTimestamp(),
      deduplication_key: dedupKey
    };

    list.unshift(item);
    if (global.NotificationsUI && typeof global.NotificationsUI.updateBadge === 'function') {
      global.NotificationsUI.updateBadge();
    }
    return item;
  }

  function getNotifications(filters) {
    const list = ensureInitialized();
    const f = filters || {};
    return list.filter((n) => {
      if (f.archived === true && !n.is_archived) return false;
      if (f.archived === false && n.is_archived) return false;
      if (f.unreadOnly && n.is_read) return false;
      if (f.importantOnly && n.priority !== 'Important' && n.priority !== 'Critical') return false;
      if (f.category && f.category !== 'ALL' && n.category !== f.category) return false;
      if (f.priority && f.priority !== 'ALL' && n.priority !== f.priority) return false;
      if (f.search) {
        const q = String(f.search).toLowerCase();
        const hay = `${n.title} ${n.description} ${n.related_instrument_id || ''} ${n.related_transaction_id || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function getUnreadCount() {
    return ensureInitialized().filter((n) => !n.is_read && !n.is_archived).length;
  }

  function markAsRead(id) {
    const n = ensureInitialized().find((x) => x.notification_id === id);
    if (n && !n.is_read) {
      n.is_read = true;
      n.read_at = new Date().toISOString();
    }
  }

  function markAllAsRead() {
    const now = new Date().toISOString();
    ensureInitialized().forEach((n) => {
      if (!n.is_read && !n.is_archived) {
        n.is_read = true;
        n.read_at = now;
      }
    });
  }

  function archiveNotification(id) {
    const n = ensureInitialized().find((x) => x.notification_id === id);
    if (n) {
      n.is_archived = true;
      n.archived_at = new Date().toISOString();
    }
  }

  function getPreferences() {
    ensureInitialized();
    const state = getState();
    return (state && state.notificationPreferences) || { ...DEFAULT_PREFERENCES };
  }

  function setPreference(key, val) {
    const prefs = getPreferences();
    if (key in prefs) prefs[key] = Boolean(val);
  }

  // Subscribe to MarketEngine for real trading & transaction notifications
  if (global.MarketEngine && typeof global.MarketEngine.subscribe === 'function') {
    global.MarketEngine.subscribe((st, reason) => {
      if (!st || !Array.isArray(st.transactions) || st.transactions.length === 0) return;
      if (reason === 'TRADE_EXECUTED' || reason === 'ORDER_FILLED' || reason === 'TRANSACTION_ADDED') {
        const latest = st.transactions[0];
        if (!latest) return;
        pushNotification({
          category: 'Trading & Orders',
          priority: 'Important',
          title: `${latest.side || 'TRADE'} ${latest.symbol || latest.ticker || ''} Executed`,
          description: `${latest.qty || 0} units @ ₹${Number(latest.price || 0).toFixed(2)}`,
          source_module: 'TRADING_ENGINE',
          source_event_id: latest.id,
          related_market: latest.market || 'EQUITY',
          related_instrument_id: latest.symbol || latest.ticker || null,
          related_transaction_id: latest.id,
          destination_route: 'transactions',
          deduplication_key: `TXN-${latest.id}`
        });
      }
    });
  }

  global.NotificationEngine = {
    CATEGORIES,
    pushNotification,
    getNotifications,
    getUnreadCount,
    markAsRead,
    markAllAsRead,
    archiveNotification,
    getPreferences,
    setPreference
  };
})(typeof window !== 'undefined' ? window : globalThis);
