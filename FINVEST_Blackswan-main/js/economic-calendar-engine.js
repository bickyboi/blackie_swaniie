/**
 * Economic Calendar Engine — Dynamic, Admin-Manageable Simulation Calendar
 * Strictly participant-safe: no Black Swan, crisis, or confidential scenario references.
 */
(function (global) {
  'use strict';

  const DEFAULT_CATEGORIES = [
    'Central Bank Decisions',
    'Inflation',
    'Economic Growth',
    'Employment',
    'Government & Fiscal Policy',
    'Trade & External Sector',
    'Commodities & Energy',
    'Banking & Liquidity',
    'Real Estate',
    'Global Economic Indicators'
  ];

  const COUNTRY_FLAGS = {
    IN: '🇮🇳',
    US: '🇺🇸',
    EU: '🇪🇺',
    UK: '🇬🇧',
    JP: '🇯🇵',
    CN: '🇨🇳',
    GLOBAL: '🌐'
  };

  function getEngine() {
    return global.MarketEngine || global.BlackSwanMarket;
  }

  function getState() {
    if (global.MarketState && global.MarketState.state) return global.MarketState.state;
    const eng = getEngine();
    return eng && typeof eng.getState === 'function' ? eng.getState() : null;
  }

  function getSimClockInfo() {
    const state = getState();
    const clk = (state && state.simClock) || {};
    return {
      currentSimMonth: Number(clk.currentSimMonth || 0),
      simRound: Number(clk.simRound || 1),
      minutesPerSimulatedMonth: Number(clk.minutesPerSimulatedMonth || 5),
      isPaused: Boolean(clk.isPaused)
    };
  }

  function buildSeedEvents() {
    const now = new Date().toISOString();
    return [
      {
        id: 'ECAL-RBI-RATE',
        event: 'RBI Monetary Policy Repo Rate Decision [SIM]',
        country: 'IN',
        flag: COUNTRY_FLAGS.IN,
        currency: 'INR',
        category: 'Central Bank Decisions',
        description: 'Reserve Bank of India Monetary Policy Committee benchmark repo rate announcement.',
        indicatorExplanation: 'The repo rate is the rate at which the central bank lends short-term funds to commercial banks.',
        whyItMatters: 'Directly influences borrowing costs, bond yields, banking margins, and INR liquidity.',
        scheduledDate: '2026-12-08',
        scheduledTime: '10:00',
        simMonth: 1,
        impact: 'High',
        previous: '6.50%',
        forecast: '6.50%',
        actual: null,
        unit: '%',
        affectedMarkets: ['FIXED_INCOME', 'FOREX', 'EQUITY', 'MONEY_MARKET'],
        status: 'SCHEDULED',
        published: true,
        lastUpdated: now
      },
      {
        id: 'ECAL-IN-CPI',
        event: 'India CPI Inflation (YoY) [SIM]',
        country: 'IN',
        flag: COUNTRY_FLAGS.IN,
        currency: 'INR',
        category: 'Inflation',
        description: 'Consumer Price Index year-over-year change measuring retail inflation across urban and rural baskets.',
        indicatorExplanation: 'Tracks price changes in a representative basket of consumer goods and services.',
        whyItMatters: 'Key input for central bank rate decisions and real yield expectations.',
        scheduledDate: '2026-12-08',
        scheduledTime: '17:30',
        simMonth: 1,
        impact: 'High',
        previous: '5.49%',
        forecast: '5.35%',
        actual: null,
        unit: '%',
        affectedMarkets: ['FIXED_INCOME', 'EQUITY', 'COMMODITIES'],
        status: 'SCHEDULED',
        published: true,
        lastUpdated: now
      },
      {
        id: 'ECAL-US-NFP',
        event: 'US Non-Farm Payrolls [SIM]',
        country: 'US',
        flag: COUNTRY_FLAGS.US,
        currency: 'USD',
        category: 'Employment',
        description: 'Monthly change in the number of employed people in the US, excluding the farming industry.',
        indicatorExplanation: 'Measures job creation across manufacturing, construction, and services sectors.',
        whyItMatters: 'Stronger-than-expected payrolls often strengthen USD and lift global yields.',
        scheduledDate: '2026-12-08',
        scheduledTime: '19:00',
        simMonth: 2,
        impact: 'High',
        previous: '212K',
        forecast: '195K',
        actual: null,
        unit: 'Jobs',
        affectedMarkets: ['FOREX', 'EQUITY', 'ETF'],
        status: 'SCHEDULED',
        published: true,
        lastUpdated: now
      },
      {
        id: 'ECAL-IN-GDP',
        event: 'India Quarterly GDP Growth (YoY) [SIM]',
        country: 'IN',
        flag: COUNTRY_FLAGS.IN,
        currency: 'INR',
        category: 'Economic Growth',
        description: 'Gross Domestic Product annualized growth rate reflecting overall domestic economic output.',
        indicatorExplanation: 'Broadest measure of aggregate economic activity across agriculture, industry, and services.',
        whyItMatters: 'Drives broad equity sentiment, cyclical sector rotation, and sovereign credit outlook.',
        scheduledDate: '2026-12-08',
        scheduledTime: '16:00',
        simMonth: 0,
        impact: 'High',
        previous: '6.70%',
        forecast: '6.80%',
        actual: '6.90%',
        unit: '%',
        affectedMarkets: ['EQUITY', 'ETF', 'MUTUAL_FUNDS'],
        status: 'RELEASED',
        published: true,
        lastUpdated: now
      },
      {
        id: 'ECAL-FISCAL-DEF',
        event: 'Central Government Fiscal Deficit Update [SIM]',
        country: 'IN',
        flag: COUNTRY_FLAGS.IN,
        currency: 'INR',
        category: 'Government & Fiscal Policy',
        description: 'Monthly cumulative fiscal deficit as a percentage of the full-year budget estimate.',
        indicatorExplanation: 'Measures the gap between government expenditure and revenue receipts.',
        whyItMatters: 'Impacts sovereign borrowing calendar and long-duration G-Sec yields.',
        scheduledDate: '2026-12-09',
        scheduledTime: '15:30',
        simMonth: 2,
        impact: 'Medium',
        previous: '46.5%',
        forecast: '48.0%',
        actual: null,
        unit: '% of BE',
        affectedMarkets: ['FIXED_INCOME', 'MONEY_MARKET'],
        status: 'SCHEDULED',
        published: true,
        lastUpdated: now
      },
      {
        id: 'ECAL-TRADE-BAL',
        event: 'India Merchandise Trade Balance [SIM]',
        country: 'IN',
        flag: COUNTRY_FLAGS.IN,
        currency: 'INR',
        category: 'Trade & External Sector',
        description: 'Difference between merchandise exports and imports for the reporting period.',
        indicatorExplanation: 'Tracks net external goods flow and import bill pressure.',
        whyItMatters: 'Widening deficits can weigh on INR and FX reserves.',
        scheduledDate: '2026-12-09',
        scheduledTime: '14:00',
        simMonth: 3,
        impact: 'Medium',
        previous: '-$20.8B',
        forecast: '-$21.5B',
        actual: null,
        unit: 'USD Bn',
        affectedMarkets: ['FOREX', 'COMMODITIES'],
        status: 'SCHEDULED',
        published: true,
        lastUpdated: now
      },
      {
        id: 'ECAL-EIA-CRUDE',
        event: 'Global Crude Oil Inventory Report [SIM]',
        country: 'GLOBAL',
        flag: COUNTRY_FLAGS.GLOBAL,
        currency: 'USD',
        category: 'Commodities & Energy',
        description: 'Weekly change in commercial crude oil inventories held by producers and refiners.',
        indicatorExplanation: 'Indicates supply-demand balance in global energy markets.',
        whyItMatters: 'Directly affects crude prices, energy stocks, and import-dependent currencies.',
        scheduledDate: '2026-12-10',
        scheduledTime: '20:00',
        simMonth: 3,
        impact: 'Medium',
        previous: '-1.4M',
        forecast: '-0.8M',
        actual: null,
        unit: 'Barrels',
        affectedMarkets: ['COMMODITIES', 'EQUITY', 'FOREX'],
        status: 'SCHEDULED',
        published: true,
        lastUpdated: now
      },
      {
        id: 'ECAL-LIQ-LAF',
        event: 'Banking System Liquidity & LAF Operations [SIM]',
        country: 'IN',
        flag: COUNTRY_FLAGS.IN,
        currency: 'INR',
        category: 'Banking & Liquidity',
        description: 'Net liquidity injection or absorption under the Liquidity Adjustment Facility.',
        indicatorExplanation: 'Shows surplus or deficit cash conditions in the interbank money market.',
        whyItMatters: 'Governs overnight call rates, T-Bill yields, and short-term CP/CD pricing.',
        scheduledDate: '2026-12-10',
        scheduledTime: '11:00',
        simMonth: 2,
        impact: 'Medium',
        previous: '+₹42,000 Cr',
        forecast: '+₹35,000 Cr',
        actual: null,
        unit: 'INR Cr',
        affectedMarkets: ['MONEY_MARKET', 'FIXED_INCOME', 'EQUITY'],
        status: 'DELAYED',
        published: true,
        lastUpdated: now
      },
      {
        id: 'ECAL-RE-HOUSING',
        event: 'Maharashtra Urban Housing Price Index [SIM]',
        country: 'IN',
        flag: COUNTRY_FLAGS.IN,
        currency: 'INR',
        category: 'Real Estate',
        description: 'Quarterly residential and commercial property price index across major Maharashtra cities.',
        indicatorExplanation: 'Tracks weighted transaction price movements in key urban micro-markets.',
        whyItMatters: 'Guides real estate valuations, REIT yields, and housing finance sentiment.',
        scheduledDate: '2026-12-11',
        scheduledTime: '12:00',
        simMonth: 4,
        impact: 'Low',
        previous: '+4.2%',
        forecast: '+4.5%',
        actual: null,
        unit: '% YoY',
        affectedMarkets: ['REAL_ESTATE', 'REITS'],
        status: 'SCHEDULED',
        published: true,
        lastUpdated: now
      },
      {
        id: 'ECAL-GLOBAL-PMI',
        event: 'Global Composite PMI Flash [SIM]',
        country: 'GLOBAL',
        flag: COUNTRY_FLAGS.GLOBAL,
        currency: 'USD',
        category: 'Global Economic Indicators',
        description: 'Purchasing Managers Index combining manufacturing and services activity across major economies.',
        indicatorExplanation: 'Readings above 50 indicate expansion; below 50 indicate contraction.',
        whyItMatters: 'Provides an early read on global growth momentum and risk appetite.',
        scheduledDate: '2026-12-12',
        scheduledTime: '18:30',
        simMonth: 4,
        impact: 'High',
        previous: '51.4',
        forecast: '51.8',
        actual: null,
        unit: 'Index',
        affectedMarkets: ['EQUITY', 'ETF', 'COMMODITIES', 'FOREX'],
        status: 'SCHEDULED',
        published: true,
        lastUpdated: now
      }
    ];
  }

  function ensureInitialized() {
    const state = getState();
    if (!state) return [];
    if (!Array.isArray(state.economicCalendarCategories)) {
      state.economicCalendarCategories = DEFAULT_CATEGORIES.slice();
    }
    if (!Array.isArray(state.economicCalendar) || state.economicCalendar.length === 0) {
      state.economicCalendar = buildSeedEvents();
    } else {
      const existingIds = new Set(state.economicCalendar.map((e) => e.id));
      const seeds = buildSeedEvents().filter((s) => !existingIds.has(s.id));
      state.economicCalendar = state.economicCalendar.concat(seeds).map((ev) => ({
        published: ev.published !== false,
        country: ev.country || (ev.currency === 'USD' ? 'US' : 'IN'),
        flag: ev.flag || COUNTRY_FLAGS[ev.country || 'IN'] || '🌐',
        category: ev.category || 'Global Economic Indicators',
        impact: ev.impact || (ev.importance === 'HIGH' ? 'High' : ev.importance === 'MEDIUM' ? 'Medium' : 'Low'),
        affectedMarkets: Array.isArray(ev.affectedMarkets) ? ev.affectedMarkets : ['FOREX'],
        scheduledDate: ev.scheduledDate || '2026-12-08',
        scheduledTime: ev.scheduledTime || '12:00',
        simMonth: Number.isFinite(Number(ev.simMonth)) ? Number(ev.simMonth) : 1,
        status: String(ev.status || 'SCHEDULED').toUpperCase(),
        lastUpdated: ev.lastUpdated || new Date().toISOString(),
        ...ev
      }));
    }
    return state.economicCalendar;
  }

  function getCategories() {
    const state = getState();
    ensureInitialized();
    return (state && state.economicCalendarCategories) || DEFAULT_CATEGORIES.slice();
  }

  function setCategories(cats) {
    const state = getState();
    if (!state || !Array.isArray(cats)) return;
    state.economicCalendarCategories = cats.slice();
  }

  function getPublishedEvents(filters) {
    const events = ensureInitialized().filter((ev) => ev.published !== false);
    const f = filters || {};
    return events.filter((ev) => {
      if (f.country && f.country !== 'ALL' && ev.country !== f.country) return false;
      if (f.category && f.category !== 'ALL' && ev.category !== f.category) return false;
      if (f.impact && f.impact !== 'ALL' && String(ev.impact).toUpperCase() !== String(f.impact).toUpperCase()) return false;
      if (f.status && f.status !== 'ALL' && String(ev.status).toUpperCase() !== String(f.status).toUpperCase()) return false;
      if (f.market && f.market !== 'ALL' && !(ev.affectedMarkets || []).includes(f.market)) return false;
      if (f.date && ev.scheduledDate !== f.date) return false;
      if (f.search) {
        const q = String(f.search).toLowerCase();
        const hay = `${ev.event} ${ev.category} ${ev.country} ${ev.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => `${a.scheduledDate} ${a.scheduledTime}`.localeCompare(`${b.scheduledDate} ${b.scheduledTime}`));
  }

  function getSummaryStats() {
    const events = getPublishedEvents();
    const todayStr = events[0] ? events[0].scheduledDate : '2026-12-08';
    return {
      total: events.length,
      todayCount: events.filter((e) => e.scheduledDate === todayStr).length,
      highImpactCount: events.filter((e) => String(e.impact).toUpperCase() === 'HIGH').length,
      upcomingCount: events.filter((e) => e.status === 'SCHEDULED' || e.status === 'DELAYED').length,
      releasedCount: events.filter((e) => e.status === 'RELEASED').length
    };
  }

  function getCountdownText(ev) {
    if (!ev) return '';
    if (ev.status === 'RELEASED') return 'Released';
    if (ev.status === 'CANCELLED') return 'Cancelled';
    if (ev.status === 'DELAYED') return 'Delayed';
    const clk = getSimClockInfo();
    const diff = Number(ev.simMonth || 0) - clk.currentSimMonth;
    if (diff <= 0) return 'Due Now';
    const mins = Math.max(1, Math.round(diff * clk.minutesPerSimulatedMonth));
    return `In ~${mins}m (M${ev.simMonth})`;
  }

  function upsertEvent(eventData) {
    const list = ensureInitialized();
    const now = new Date().toISOString();
    const idx = list.findIndex((e) => e.id === eventData.id);
    const normalized = {
      ...eventData,
      flag: eventData.flag || COUNTRY_FLAGS[eventData.country] || '🌐',
      published: eventData.published !== false,
      lastUpdated: now
    };
    if (idx >= 0) {
      list[idx] = { ...list[idx], ...normalized };
      return list[idx];
    }
    list.push(normalized);
    return normalized;
  }

  function releaseEvent(id, actualValue, opts) {
    const list = ensureInitialized();
    const ev = list.find((e) => e.id === id);
    if (!ev) return null;
    ev.actual = actualValue !== undefined ? String(actualValue) : ev.actual;
    ev.status = 'RELEASED';
    ev.lastUpdated = new Date().toISOString();
    if (opts && opts.reaction) ev.reaction = opts.reaction;
    return ev;
  }

  function getRelatedEventsForInstrument(symbol, market) {
    const events = getPublishedEvents();
    const mkt = String(market || 'EQUITY').toUpperCase();
    return events.filter((e) => (e.status === 'SCHEDULED' || e.status === 'DELAYED') && (e.affectedMarkets || []).includes(mkt)).slice(0, 3);
  }

  function getDashboardEvents(limit) {
    return getPublishedEvents().filter((e) => e.status === 'SCHEDULED' || e.status === 'DELAYED').slice(0, limit || 4);
  }

  function getUpcomingTickerEvents(limit) {
    return getPublishedEvents().filter((e) => e.status === 'SCHEDULED' || e.status === 'DELAYED').slice(0, limit || 3);
  }

  global.EconomicCalendarEngine = {
    getCategories,
    setCategories,
    getPublishedEvents,
    getSummaryStats,
    getSimClockInfo,
    getCountdownText,
    upsertEvent,
    releaseEvent,
    getRelatedEventsForInstrument,
    getDashboardEvents,
    getUpcomingTickerEvents
  };
})(typeof window !== 'undefined' ? window : globalThis);
