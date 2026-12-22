/**
 * Black Swan Terminal - Forex Simulation Market Datasets
 * 7 Fictional Event Currency Pairs (4 INR Anchor Pairs + 3 Derived Cross Pairs),
 * 5 Currencies (USD, EUR, GBP, JPY, INR), 12 Scheduled Economic Calendar Releases,
 * Forex News Templates, and Currency Fundamentals.
 */
(function (global) {
  'use strict';

  const CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY', 'INR'];

  const CURRENCY_META = {
    USD: {
      code: 'USD',
      name: 'US Dollar',
      symbol: '$',
      flag: '🇺🇸',
      centralBank: 'Federal Reserve (Fed)',
      policyRatePct: 5.25,
      inflationPct: 2.9,
      factors: [
        'Federal Reserve interest-rate path & dot plot guidance',
        'US CPI inflation & PCE core trend',
        'Non-Farm Payrolls (NFP) & labor market tightness',
        'US GDP growth & safe-haven global reserve demand'
      ]
    },
    EUR: {
      code: 'EUR',
      name: 'Euro',
      symbol: '€',
      flag: '🇪🇺',
      centralBank: 'European Central Bank (ECB)',
      policyRatePct: 3.75,
      inflationPct: 2.4,
      factors: [
        'ECB monetary policy & deposit facility rate trajectory',
        'Eurozone core & headline HICP inflation',
        'Eurozone manufacturing & services GDP momentum',
        'European sovereign spread stability'
      ]
    },
    GBP: {
      code: 'GBP',
      name: 'British Pound',
      symbol: '£',
      flag: '🇬🇧',
      centralBank: 'Bank of England (BoE)',
      policyRatePct: 4.75,
      inflationPct: 2.8,
      factors: [
        'Bank of England MPC rate votes & forward guidance',
        'UK CPI & services wage inflation',
        'UK labor employment & wage growth',
        'UK GDP expansion & services balance'
      ]
    },
    JPY: {
      code: 'JPY',
      name: 'Japanese Yen',
      symbol: '¥',
      flag: '🇯🇵',
      centralBank: 'Bank of Japan (BoJ)',
      policyRatePct: 0.25,
      inflationPct: 2.3,
      factors: [
        'Bank of Japan policy normalization & YCC commentary',
        'Tokyo / National Core CPI inflation',
        'US–Japan & global sovereign yield differentials',
        'Safe-haven funding unwind flows'
      ]
    },
    INR: {
      code: 'INR',
      name: 'Indian Rupee',
      symbol: '₹',
      flag: '🇮🇳',
      centralBank: 'Reserve Bank of India (RBI)',
      policyRatePct: 6.50,
      inflationPct: 4.8,
      factors: [
        'RBI Monetary Policy Committee (MPC) stance',
        'India CPI food & core inflation print',
        'India GDP growth & FII/FDI capital inflows',
        'Crude oil import costs, trade balance & broad USD strength'
      ]
    }
  };

  // Exactly 7 Currency Pairs matching exact specification opening rates:
  // INR Anchors: USD/INR 90.00, EUR/INR 104.40, GBP/INR 120.60, JPY/INR 0.60
  // Derived Crosses: EUR/USD = 104.40/90 = 1.16, GBP/USD = 120.60/90 = 1.34, USD/JPY = 90/0.60 = 150.00
  const FOREX_PAIRS = [
    {
      id: 'USD/INR',
      pair: 'USD/INR',
      ticker: 'USD/INR',
      baseCurrency: 'USD',
      quoteCurrency: 'INR',
      isCrossPair: false,
      quoteType: 'INR_PAIR',
      name: 'US Dollar / Indian Rupee',
      flags: '🇺🇸 / 🇮🇳',
      openingPrice: 90.00,
      decimals: 4,
      baseSpreadBps: 8,
      volatilityLabel: 'Moderate',
      volatilityFactor: 0.0022,
      minQty: 1,
      stepQty: 1,
      unit: 'USD',
      unitLower: 'USD',
      description: 'INR required per 1 US Dollar (simulation rate). Primary domestic FX benchmark.'
    },
    {
      id: 'EUR/INR',
      pair: 'EUR/INR',
      ticker: 'EUR/INR',
      baseCurrency: 'EUR',
      quoteCurrency: 'INR',
      isCrossPair: false,
      quoteType: 'INR_PAIR',
      name: 'Euro / Indian Rupee',
      flags: '🇪🇺 / 🇮🇳',
      openingPrice: 104.40,
      decimals: 4,
      baseSpreadBps: 10,
      volatilityLabel: 'Moderate',
      volatilityFactor: 0.0026,
      minQty: 1,
      stepQty: 1,
      unit: 'EUR',
      unitLower: 'EUR',
      description: 'INR required per 1 Euro (simulation rate).'
    },
    {
      id: 'GBP/INR',
      pair: 'GBP/INR',
      ticker: 'GBP/INR',
      baseCurrency: 'GBP',
      quoteCurrency: 'INR',
      isCrossPair: false,
      quoteType: 'INR_PAIR',
      name: 'British Pound / Indian Rupee',
      flags: '🇬🇧 / 🇮🇳',
      openingPrice: 120.60,
      decimals: 4,
      baseSpreadBps: 12,
      volatilityLabel: 'Medium–High',
      volatilityFactor: 0.0028,
      minQty: 1,
      stepQty: 1,
      unit: 'GBP',
      unitLower: 'GBP',
      description: 'INR required per 1 British Pound (simulation rate).'
    },
    {
      id: 'JPY/INR',
      pair: 'JPY/INR',
      ticker: 'JPY/INR',
      baseCurrency: 'JPY',
      quoteCurrency: 'INR',
      isCrossPair: false,
      quoteType: 'INR_PAIR',
      name: 'Japanese Yen / Indian Rupee',
      flags: '🇯🇵 / 🇮🇳',
      openingPrice: 0.6000,
      decimals: 5,
      baseSpreadBps: 12,
      volatilityLabel: 'Medium–High',
      volatilityFactor: 0.0030,
      minQty: 100,
      stepQty: 1,
      unit: 'JPY',
      unitLower: 'JPY',
      description: 'INR required per 1 Japanese Yen (simulation rate, 4–5 decimals precision).'
    },
    {
      id: 'EUR/USD',
      pair: 'EUR/USD',
      ticker: 'EUR/USD',
      baseCurrency: 'EUR',
      quoteCurrency: 'USD',
      isCrossPair: true,
      quoteType: 'CROSS_PAIR',
      name: 'Euro / US Dollar',
      flags: '🇪🇺 / 🇺🇸',
      openingPrice: 1.1600,
      decimals: 4,
      baseSpreadBps: 6,
      volatilityLabel: 'Moderate',
      volatilityFactor: 0.0024,
      minQty: 1,
      stepQty: 1,
      unit: 'EUR',
      unitLower: 'EUR',
      description: 'USD required per 1 Euro. Strictly derived via EUR/INR ÷ USD/INR.'
    },
    {
      id: 'GBP/USD',
      pair: 'GBP/USD',
      ticker: 'GBP/USD',
      baseCurrency: 'GBP',
      quoteCurrency: 'USD',
      isCrossPair: true,
      quoteType: 'CROSS_PAIR',
      name: 'British Pound / US Dollar',
      flags: '🇬🇧 / 🇺🇸',
      openingPrice: 1.3400,
      decimals: 4,
      baseSpreadBps: 8,
      volatilityLabel: 'Medium–High',
      volatilityFactor: 0.0027,
      minQty: 1,
      stepQty: 1,
      unit: 'GBP',
      unitLower: 'GBP',
      description: 'USD required per 1 British Pound. Strictly derived via GBP/INR ÷ USD/INR.'
    },
    {
      id: 'USD/JPY',
      pair: 'USD/JPY',
      ticker: 'USD/JPY',
      baseCurrency: 'USD',
      quoteCurrency: 'JPY',
      isCrossPair: true,
      quoteType: 'CROSS_PAIR',
      name: 'US Dollar / Japanese Yen',
      flags: '🇺🇸 / 🇯🇵',
      openingPrice: 150.0000,
      decimals: 4,
      baseSpreadBps: 8,
      volatilityLabel: 'High',
      volatilityFactor: 0.0031,
      minQty: 1,
      stepQty: 1,
      unit: 'USD',
      unitLower: 'USD',
      description: 'JPY required per 1 US Dollar. Strictly derived via USD/INR ÷ JPY/INR.'
    }
  ];

  // 12 Scheduled Economic Calendar Events inspired by central-bank & macro releases
  const ECONOMIC_CALENDAR_TEMPLATE = [
    { id: 'CAL-01', event: 'RBI Monetary Policy Decision', region: 'India', currency: 'INR', scheduledTime: '10:30 AM', importance: 'HIGH', previous: '6.50%', forecast: '6.50%', actual: null, status: 'SCHEDULED', reaction: 'Pending release', defaultImpact: { INR: 0.004 } },
    { id: 'CAL-02', event: 'India CPI Inflation (YoY)', region: 'India', currency: 'INR', scheduledTime: '10:45 AM', importance: 'HIGH', previous: '4.92%', forecast: '4.80%', actual: null, status: 'SCHEDULED', reaction: 'Pending release', defaultImpact: { INR: -0.003 } },
    { id: 'CAL-03', event: 'European Central Bank Rate Decision', region: 'Eurozone', currency: 'EUR', scheduledTime: '11:00 AM', importance: 'HIGH', previous: '3.75%', forecast: '3.75%', actual: null, status: 'SCHEDULED', reaction: 'Pending release', defaultImpact: { EUR: 0.004 } },
    { id: 'CAL-04', event: 'Bank of England Rate Decision', region: 'United Kingdom', currency: 'GBP', scheduledTime: '11:15 AM', importance: 'HIGH', previous: '4.75%', forecast: '4.75%', actual: null, status: 'SCHEDULED', reaction: 'Pending release', defaultImpact: { GBP: 0.004 } },
    { id: 'CAL-05', event: 'Bank of Japan Policy Decision', region: 'Japan', currency: 'JPY', scheduledTime: '11:30 AM', importance: 'HIGH', previous: '0.25%', forecast: '0.35%', actual: null, status: 'SCHEDULED', reaction: 'Pending release', defaultImpact: { JPY: 0.005 } },
    { id: 'CAL-06', event: 'India GDP Growth (YoY)', region: 'India', currency: 'INR', scheduledTime: '11:45 AM', importance: 'HIGH', previous: '7.10%', forecast: '7.20%', actual: null, status: 'SCHEDULED', reaction: 'Pending release', defaultImpact: { INR: 0.004 } },
    { id: 'CAL-07', event: 'India Trade Balance', region: 'India', currency: 'INR', scheduledTime: '12:00 PM', importance: 'MEDIUM', previous: '-$22.1B', forecast: '-$21.5B', actual: null, status: 'SCHEDULED', reaction: 'Pending release', defaultImpact: { INR: 0.002 } },
    { id: 'CAL-08', event: 'US Federal Reserve Interest Rate Decision', region: 'United States', currency: 'USD', scheduledTime: '12:15 PM', importance: 'HIGH', previous: '5.25%', forecast: '5.25%', actual: null, status: 'SCHEDULED', reaction: 'Pending release', defaultImpact: { USD: 0.006 } },
    { id: 'CAL-09', event: 'US CPI Inflation (YoY)', region: 'United States', currency: 'USD', scheduledTime: '12:25 PM', importance: 'HIGH', previous: '2.90%', forecast: '2.85%', actual: null, status: 'SCHEDULED', reaction: 'Pending release', defaultImpact: { USD: 0.005 } },
    { id: 'CAL-10', event: 'US Non-Farm Payrolls', region: 'United States', currency: 'USD', scheduledTime: '01:00 PM', importance: 'HIGH', previous: '185K', forecast: '190K', actual: null, status: 'SCHEDULED', reaction: 'Pending release', defaultImpact: { USD: 0.004 } },
    { id: 'CAL-11', event: 'US GDP Growth (QoQ Ann.)', region: 'United States', currency: 'USD', scheduledTime: '01:30 PM', importance: 'MEDIUM', previous: '2.60%', forecast: '2.50%', actual: null, status: 'SCHEDULED', reaction: 'Pending release', defaultImpact: { USD: 0.003 } },
    { id: 'CAL-12', event: 'US Trade Balance', region: 'United States', currency: 'USD', scheduledTime: '01:45 PM', importance: 'LOW', previous: '-$70.4B', forecast: '-$69.8B', actual: null, status: 'SCHEDULED', reaction: 'Pending release', defaultImpact: { USD: 0.001 } }
  ];

  // Event Trading Schedule Windows (reference timeline synced to global trading status)
  const EVENT_SCHEDULE = [
    { time: '10:00 AM', label: 'Initial Trading Session', status: 'OPEN', desc: 'All 7 currency pairs open for live spot conversion.' },
    { time: '10:30 AM – 12:30 PM', label: 'Ordinary Economic Announcements', status: 'OPEN / FREEZE', desc: 'Scheduled RBI, ECB, BoE, BoJ, Fed & CPI releases trigger brief freeze windows.' },
    { time: '02:00 PM', label: 'Black Swan Window', status: 'FROZEN', desc: 'Scenario shock announcement & circuit breaker pause.' },
    { time: '02:15 PM', label: 'Emergency Trading', status: 'EMERGENCY TRADING', desc: 'Rebalancing permitted under elevated volatility & wider spreads.' },
    { time: '03:00 PM onwards', label: 'Recovery Market', status: 'OPEN', desc: 'Spread normalization & liquidity stabilization.' },
    { time: '04:45 PM', label: 'Final Trading Freeze', status: 'CLOSED', desc: 'Pre-audit portfolio lock across all asset classes.' }
  ];

  // Initial & Scheduled Forex News Templates
  const FOREX_NEWS_TEMPLATES = [
    {
      id: 'NEWS-FX-01',
      headline: 'RBI Maintains Policy Rate Amid Inflation Concerns',
      description: 'Reserve Bank of India holds repo at 6.50% citing food price vigilance while steady FII debt flows cushion the Rupee.',
      releaseTime: '10:00 AM',
      affectedCurrencies: ['INR', 'USD'],
      impactDirection: 'INR FIRM',
      impactMagnitude: '+0.25% INR',
      importance: 'HIGH',
      currencyImpacts: { INR: 0.0025 },
      triggerOnTick: 0
    },
    {
      id: 'NEWS-FX-02',
      headline: 'Federal Reserve Signals Prolonged Restrictive Monetary Policy',
      description: 'Fed officials emphasize patience before rate cuts, keeping US Treasury yields elevated and supporting broad USD demand.',
      releaseTime: '10:30 AM',
      affectedCurrencies: ['USD', 'EUR', 'GBP', 'JPY', 'INR'],
      impactDirection: 'USD BULLISH',
      impactMagnitude: '+0.40% USD',
      importance: 'HIGH',
      currencyImpacts: { USD: 0.0040 },
      triggerOnTick: 2
    },
    {
      id: 'NEWS-FX-03',
      headline: 'European Economic Growth Slows Below Consensus Estimates',
      description: 'Eurozone industrial output softness weighs on EUR crosses while traders price cautious ECB easing bets.',
      releaseTime: '11:05 AM',
      affectedCurrencies: ['EUR', 'USD', 'INR'],
      impactDirection: 'EUR BEARISH',
      impactMagnitude: '-0.35% EUR',
      importance: 'MEDIUM',
      currencyImpacts: { EUR: -0.0035 },
      triggerOnTick: 5
    },
    {
      id: 'NEWS-FX-04',
      headline: 'Bank of Japan Signals Policy Normalisation Path',
      description: 'BoJ commentary points toward gradual short-rate adjustment if wage momentum holds, narrowing JPY rate differentials.',
      releaseTime: '11:35 AM',
      affectedCurrencies: ['JPY', 'USD', 'INR'],
      impactDirection: 'JPY BULLISH',
      impactMagnitude: '+0.45% JPY',
      importance: 'HIGH',
      currencyImpacts: { JPY: 0.0045 },
      triggerOnTick: 8
    },
    {
      id: 'NEWS-FX-05',
      headline: "India's Crude Oil Import Bill Increases Alongside Firm FII Equity Inflows",
      description: 'Higher energy import outflows slightly offset robust foreign institutional capital inflows into Indian blue chips.',
      releaseTime: '12:10 PM',
      affectedCurrencies: ['INR', 'USD'],
      impactDirection: 'INR MIXED',
      impactMagnitude: '-0.18% INR',
      importance: 'MEDIUM',
      currencyImpacts: { INR: -0.0018 },
      triggerOnTick: 11
    }
  ];

  global.ForexData = {
    CURRENCIES,
    CURRENCY_META,
    FOREX_PAIRS,
    ECONOMIC_CALENDAR_TEMPLATE,
    EVENT_SCHEDULE,
    FOREX_NEWS_TEMPLATES
  };
})(typeof window !== 'undefined' ? window : globalThis);

