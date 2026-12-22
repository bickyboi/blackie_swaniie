/**
 * Black Swan Terminal - Market Data & Configuration
 * Defines the 20-stock equity universe across 9 sectors, 8 market categories,
 * index constituent weights (100% sum), and configurable simulation parameters.
 */
(function (global) {
  'use strict';

  const SIMULATION_CONFIG = {
    initialCapital: 1000000, // ₹10,00,000 virtual capital
    transactionFeeRate: 0.001, // 0.1% per executed trade
    tickIntervalMs: 120000, // 2 minutes per simulation price update
    baseMarketRange: { min: -0.0015, max: 0.0015 }, // -0.15% to +0.15%
    sectorRange: { min: -0.0020, max: 0.0020 }, // -0.20% to +0.20%
    randomRange: { min: -0.0025, max: 0.0025 }, // -0.25% to +0.25%
    normalUpdateCap: 0.0125, // ±1.25% cap for normal ticks
    minPrice: 0.01,
    roundLabel: 'ROUND 01',
    dayCounter: '04/10',
    niftyBaseValue: 22000.00,
    sensexBaseValue: 72500.00,
    simulationDisclaimer: 'SIMULATED EXCHANGE PRICES — Fictional simulation quotes, distinct from live NSE/BSE prices.'
  };

  const MARKET_CATEGORIES = [
    {
      id: 'equity',
      name: 'Equity / Stock Market',
      shortName: 'Equities',
      status: 'ACTIVE',
      icon: 'candlestick_chart',
      badge: 'LIVE • 20 STOCKS',
      accent: 'primary',
      description: '9 sectors • Spot & limit orders'
    },
    {
      id: 'commodities',
      name: 'Commodities',
      shortName: 'Commodities',
      status: 'ACTIVE',
      icon: 'diamond',
      badge: 'LIVE • 6 INSTRUMENTS',
      accent: 'primary',
      plannedInstruments: ['Gold (GOLD)', 'Silver (SILVER)', 'Crude Oil (CRUDE)', 'Natural Gas (NATGAS)', 'Copper (COPPER)', 'Aluminium (ALUMINIUM)'],
      description: 'Precious metals, energy & metals'
    },
    {
      id: 'real-estate',
      name: 'Real Estate',
      shortName: 'Real Estate',
      status: 'ACTIVE',
      icon: 'apartment',
      badge: 'LIVE • 36 PROPS + 3 REITS',
      accent: 'primary',
      plannedInstruments: ['Maharashtra Interactive Property Map (36 Assets)', '3 Institutional REITs', 'Rental Yield & Income Engine'],
      description: 'Maharashtra map & 3 REITs'
    },
    {
      id: 'bonds',
      name: 'Bonds & Fixed Income',
      shortName: 'Fixed Income',
      status: 'ACTIVE',
      icon: 'account_balance',
      badge: 'LIVE • 36 BONDS + SIP + FD',
      accent: 'primary',
      plannedInstruments: ['36 Simulation Bonds (G-Sec, SDL, PSU, Corp, Bank, Green)', '4 Bond SIP Strategies', '3 Fixed Deposit Banks'],
      description: 'DCF/YTM bonds, SIPs & FDs'
    },
    {
      id: 'mutual-funds',
      name: 'Mutual Funds',
      shortName: 'Mutual Funds',
      status: 'ACTIVE',
      icon: 'pie_chart',
      badge: 'LIVE • 18 FUNDS',
      accent: 'primary',
      plannedInstruments: ['6 Equity Funds', '5 Debt Funds', '3 Hybrid Funds', 'Gold, International & Multi-Asset'],
      description: '7 NAV-based fund categories'
    },
    {
      id: 'etfs',
      name: 'ETFs',
      shortName: 'ETFs',
      status: 'ACTIVE',
      icon: 'stacked_line_chart',
      badge: 'LIVE • 24 ETFS',
      accent: 'primary',
      plannedInstruments: ['8 Equity ETFs', '5 Debt ETFs', '4 Commodity ETFs', '3 International & 4 Thematic ETFs'],
      description: 'Basket NAV & premium/discount'
    },
    {
      id: 'forex',
      name: 'Forex',
      shortName: 'Forex',
      status: 'ACTIVE',
      icon: 'currency_exchange',
      badge: 'LIVE • 7 PAIRS',
      accent: 'primary',
      plannedInstruments: ['4 INR Major Pairs (USD, EUR, GBP, JPY)', '3 Cross Pairs (EUR/USD, GBP/USD, USD/JPY)', 'Multi-Currency Wallet & Economic Calendar'],
      description: 'Spot INR & cross currency pairs'
    },
    {
      id: 'money-market',
      name: 'Money Market',
      shortName: 'Money Market',
      status: 'ACTIVE',
      icon: 'savings',
      badge: 'LIVE • 15 INSTRUMENTS',
      accent: 'primary',
      plannedInstruments: ['Treasury Bills (91D / 182D / 364D)', 'Commercial Paper (CP)', 'Certificates of Deposit (CD)', 'Call/Notice Money & Repo'],
      description: 'T-Bills, CP, CD, Call & Repo'
    },
    {
      id: 'crypto',
      name: 'Crypto',
      shortName: 'Crypto',
      status: 'ACTIVE',
      icon: 'currency_bitcoin',
      badge: 'LIVE • 10 COINS',
      accent: 'primary',
      plannedInstruments: ['BTC/INR, ETH/INR, BNB/INR, SOL/INR, XRP/INR', 'ADA/INR, AVAX/INR, DOT/INR, LINK/INR, DOGE/INR'],
      description: '10 spot INR pairs & order book'
    },
    {
      id: 'indices',
      name: 'Market Indices',
      shortName: 'Indices',
      status: 'BENCHMARK',
      icon: 'monitoring',
      badge: 'LIVE BENCHMARKS',
      accent: 'primary',
      plannedInstruments: ['Simulation NIFTY 50', 'Simulation SENSEX'],
      description: 'NIFTY 50 & SENSEX weights'
    }
  ];

  const SECTORS = [
    'Banking',
    'IT',
    'Automobile',
    'Pharma',
    'Energy',
    'FMCG',
    'Metals',
    'Telecom',
    'Infrastructure'
  ];

  // Exactly 20 stocks across 9 sectors with fictional simulation opening prices.
  // niftyWeight sums to 1.0000; sensexWeight sums to 1.0000.
  const STOCK_UNIVERSE = [
    // Banking (3)
    { ticker: 'HDFCBANK', name: 'HDFC Bank', sector: 'Banking', openingPrice: 1450.00, sectorSensitivity: 1.05, sharesCr: 760, baseVolume: 425000, niftyWeight: 0.11, sensexWeight: 0.12 },
    { ticker: 'ICICIBANK', name: 'ICICI Bank', sector: 'Banking', openingPrice: 1080.00, sectorSensitivity: 1.12, sharesCr: 702, baseVolume: 380000, niftyWeight: 0.09, sensexWeight: 0.10 },
    { ticker: 'SBIN', name: 'State Bank of India', sector: 'Banking', openingPrice: 720.00, sectorSensitivity: 1.20, sharesCr: 892, baseVolume: 610000, niftyWeight: 0.05, sensexWeight: 0.05 },

    // IT (3)
    { ticker: 'TCS', name: 'Tata Consultancy Services', sector: 'IT', openingPrice: 3640.00, sectorSensitivity: 0.95, sharesCr: 362, baseVolume: 215000, niftyWeight: 0.08, sensexWeight: 0.09 },
    { ticker: 'INFY', name: 'Infosys', sector: 'IT', openingPrice: 1420.00, sectorSensitivity: 1.08, sharesCr: 415, baseVolume: 340000, niftyWeight: 0.07, sensexWeight: 0.08 },
    { ticker: 'WIPRO', name: 'Wipro', sector: 'IT', openingPrice: 465.00, sectorSensitivity: 1.15, sharesCr: 522, baseVolume: 490000, niftyWeight: 0.03, sensexWeight: 0.03 },

    // Automobile (3)
    { ticker: 'MARUTI', name: 'Maruti Suzuki', sector: 'Automobile', openingPrice: 10850.00, sectorSensitivity: 0.92, sharesCr: 31.4, baseVolume: 68000, niftyWeight: 0.04, sensexWeight: 0.04 },
    { ticker: 'M&M', name: 'Mahindra & Mahindra', sector: 'Automobile', openingPrice: 2480.00, sectorSensitivity: 1.05, sharesCr: 124, baseVolume: 185000, niftyWeight: 0.04, sensexWeight: 0.04 },
    { ticker: 'TATAMOTORS', name: 'Tata Motors', sector: 'Automobile', openingPrice: 840.00, sectorSensitivity: 1.22, sharesCr: 368, baseVolume: 540000, niftyWeight: 0.03, sensexWeight: 0.03 },

    // Pharma (2)
    { ticker: 'SUNPHARMA', name: 'Sun Pharmaceutical', sector: 'Pharma', openingPrice: 1540.00, sectorSensitivity: 0.95, sharesCr: 240, baseVolume: 195000, niftyWeight: 0.03, sensexWeight: 0.03 },
    { ticker: 'CIPLA', name: 'Cipla', sector: 'Pharma', openingPrice: 1290.00, sectorSensitivity: 1.05, sharesCr: 80.7, baseVolume: 162000, niftyWeight: 0.02, sensexWeight: 0.02 },

    // Energy (3)
    { ticker: 'RELIANCE', name: 'Reliance Industries', sector: 'Energy', openingPrice: 2680.00, sectorSensitivity: 1.05, sharesCr: 676, baseVolume: 465000, niftyWeight: 0.11, sensexWeight: 0.11 },
    { ticker: 'ONGC', name: 'ONGC', sector: 'Energy', openingPrice: 245.00, sectorSensitivity: 1.25, sharesCr: 1258, baseVolume: 720000, niftyWeight: 0.03, sensexWeight: 0.02 },
    { ticker: 'NTPC', name: 'NTPC', sector: 'Energy', openingPrice: 335.00, sectorSensitivity: 0.85, sharesCr: 970, baseVolume: 510000, niftyWeight: 0.03, sensexWeight: 0.03 },

    // FMCG (2)
    { ticker: 'HINDUNILVR', name: 'Hindustan Unilever', sector: 'FMCG', openingPrice: 2210.00, sectorSensitivity: 0.90, sharesCr: 235, baseVolume: 145000, niftyWeight: 0.04, sensexWeight: 0.04 },
    { ticker: 'ITC', name: 'ITC', sector: 'FMCG', openingPrice: 415.00, sectorSensitivity: 1.05, sharesCr: 1248, baseVolume: 680000, niftyWeight: 0.05, sensexWeight: 0.05 },

    // Metals (2)
    { ticker: 'TATASTEEL', name: 'Tata Steel', sector: 'Metals', openingPrice: 142.00, sectorSensitivity: 1.15, sharesCr: 1248, baseVolume: 890000, niftyWeight: 0.03, sensexWeight: 0.02 },
    { ticker: 'HINDALCO', name: 'Hindalco', sector: 'Metals', openingPrice: 580.00, sectorSensitivity: 1.05, sharesCr: 224, baseVolume: 315000, niftyWeight: 0.02, sensexWeight: 0.02 },

    // Telecom (1)
    { ticker: 'BHARTIARTL', name: 'Bharti Airtel', sector: 'Telecom', openingPrice: 1380.00, sectorSensitivity: 1.00, sharesCr: 569, baseVolume: 275000, niftyWeight: 0.05, sensexWeight: 0.04 },

    // Infrastructure (1)
    { ticker: 'LT', name: 'Larsen & Toubro', sector: 'Infrastructure', openingPrice: 3250.00, sectorSensitivity: 1.00, sharesCr: 137, baseVolume: 172000, niftyWeight: 0.05, sensexWeight: 0.04 }
  ];

  const COMMODITY_CATEGORIES = [
    'Precious Metal',
    'Energy',
    'Industrial Metal'
  ];

  // Exactly 6 tradable simulated commodities with fictional opening prices and units
  const COMMODITY_UNIVERSE = [
    {
      id: 'COMM-GOLD',
      symbol: 'GOLD',
      name: 'Gold',
      category: 'Precious Metal',
      openingPrice: 7000.00,
      unit: 'Gram',
      unitLower: 'gram',
      volatilityLabel: 'Medium',
      volatilityScore: 2,
      volatilityFactor: 0.0022,
      categorySensitivity: 0.90,
      baseSensitivity: 0.65,
      baseVolume: 18500,
      drivers: ['Safe-haven demand', 'Inflation expectations', 'Interest rate changes', 'USD/INR movements', 'Geopolitical uncertainty']
    },
    {
      id: 'COMM-SILVER',
      symbol: 'SILVER',
      name: 'Silver',
      category: 'Precious Metal',
      openingPrice: 100.00,
      unit: 'Gram',
      unitLower: 'gram',
      volatilityLabel: 'High',
      volatilityScore: 3,
      volatilityFactor: 0.0038,
      categorySensitivity: 1.25,
      baseSensitivity: 0.95,
      baseVolume: 92000,
      drivers: ['Precious metal demand', 'Industrial demand', 'Electronics & solar industry demand', 'Inflation expectations']
    },
    {
      id: 'COMM-CRUDE',
      symbol: 'CRUDE',
      name: 'Crude Oil',
      category: 'Energy',
      openingPrice: 6000.00,
      unit: 'Barrel',
      unitLower: 'barrel',
      volatilityLabel: 'Very High',
      volatilityScore: 4,
      volatilityFactor: 0.0055,
      categorySensitivity: 1.20,
      baseSensitivity: 1.15,
      baseVolume: 34200,
      drivers: ['Global supply & demand', 'Geopolitical developments', 'Production cuts', 'Transportation & energy demand']
    },
    {
      id: 'COMM-NATGAS',
      symbol: 'NATGAS',
      name: 'Natural Gas',
      category: 'Energy',
      openingPrice: 250.00,
      unit: 'MMBtu',
      unitLower: 'MMBtu',
      volatilityLabel: 'Very High',
      volatilityScore: 4,
      volatilityFactor: 0.0065,
      categorySensitivity: 1.35,
      baseSensitivity: 1.10,
      baseVolume: 128000,
      drivers: ['Weather-related demand', 'Storage levels', 'Supply disruptions', 'Energy consumption']
    },
    {
      id: 'COMM-COPPER',
      symbol: 'COPPER',
      name: 'Copper',
      category: 'Industrial Metal',
      openingPrice: 850.00,
      unit: 'Kg',
      unitLower: 'kg',
      volatilityLabel: 'Medium-High',
      volatilityScore: 3,
      volatilityFactor: 0.0032,
      categorySensitivity: 1.15,
      baseSensitivity: 1.05,
      baseVolume: 64500,
      drivers: ['Infrastructure spending', 'Manufacturing demand', 'Construction activity', 'Electric vehicle & electronics demand']
    },
    {
      id: 'COMM-ALUMINIUM',
      symbol: 'ALUMINIUM',
      name: 'Aluminium',
      category: 'Industrial Metal',
      openingPrice: 250.00,
      unit: 'Kg',
      unitLower: 'kg',
      volatilityLabel: 'Medium',
      volatilityScore: 2,
      volatilityFactor: 0.0025,
      categorySensitivity: 1.00,
      baseSensitivity: 0.90,
      baseVolume: 81000,
      drivers: ['Manufacturing activity', 'Construction demand', 'Automotive demand', 'Electricity & production costs']
    }
  ];

  // Configurable Pre-Black-Swan news events (applied only once when triggered)
  const PRE_BLACK_SWAN_NEWS = [
    {
      id: 'NEWS-OPEN-01',
      headline: 'RBI Holds Policy Stance Ahead of Quarterly Liquidity Review',
      description: 'Central bank commentary points to steady credit growth across private and public sector lenders while monitoring core inflation.',
      category: 'MONETARY POLICY',
      severity: 'MEDIUM',
      affectedSectors: ['Banking'],
      affectedStocks: ['HDFCBANK', 'ICICIBANK', 'SBIN'],
      sectorImpacts: { Banking: 0.004 },
      stockImpacts: {},
      displayImpact: '+0.40% Banking',
      triggerOnTick: 0 // Initial opening wire item (already reflected at open)
    },
    {
      id: 'NEWS-SIM-01',
      headline: 'Major AI Breakthrough Accelerates Enterprise Cloud Automation Deals',
      description: 'Tier-1 software exporters report surge in multi-year AI transformation pipelines across North American and European banking clients.',
      category: 'TECHNOLOGY',
      severity: 'HIGH',
      affectedSectors: ['IT'],
      affectedStocks: ['TCS', 'INFY', 'WIPRO'],
      sectorImpacts: { IT: 0.022 },
      stockImpacts: { TCS: 0.025, INFY: 0.022, WIPRO: 0.018 },
      displayImpact: '+1.8% to +2.5% IT',
      triggerOnTick: 2
    },
    {
      id: 'NEWS-SIM-02',
      headline: 'RBI Raises Repo Rate by 0.50% to Anchor Inflation Expectations',
      description: 'Monetary Policy Committee delivers a 50 bps rate hike; borrowing-sensitive auto stocks face margin pressure while bank NIM outlook adjusts.',
      category: 'MACRO / RBI',
      severity: 'HIGH',
      affectedSectors: ['Banking', 'Automobile'],
      affectedStocks: ['HDFCBANK', 'ICICIBANK', 'SBIN', 'MARUTI', 'M&M', 'TATAMOTORS'],
      sectorImpacts: { Banking: -0.012, Automobile: -0.016 },
      stockImpacts: {},
      displayImpact: '-1.2% Banking, -1.6% Auto',
      triggerOnTick: 4
    },
    {
      id: 'NEWS-SIM-03',
      headline: 'Global Crude Oil Supply Declines Amid Maritime Shipping Constraints',
      description: 'Upstream energy producers and crude oil benchmarks rally on tighter supply forecasts while automotive fuel sensitivity weighs on vehicle demand.',
      category: 'ENERGY / MACRO',
      severity: 'HIGH',
      affectedSectors: ['Energy', 'Automobile'],
      affectedStocks: ['RELIANCE', 'ONGC', 'NTPC', 'MARUTI', 'M&M', 'TATAMOTORS', 'CRUDE', 'NATGAS', 'GOLD'],
      sectorImpacts: { Energy: 0.018, Automobile: -0.014 },
      stockImpacts: { ONGC: 0.026, RELIANCE: 0.016, NTPC: 0.008, CRUDE: 0.032, NATGAS: 0.018, GOLD: 0.008 },
      displayImpact: '+3.2% Crude, +1.8% NatGas, +0.8% Gold',
      triggerOnTick: 6
    },
    {
      id: 'NEWS-SIM-04',
      headline: 'Government Announces ₹1.8 Lakh Cr National Infrastructure Capex Push',
      description: 'Accelerated highway, rail corridor, and grid expansion awards boost engineering order books and industrial copper & aluminium demand.',
      category: 'FISCAL POLICY',
      severity: 'HIGH',
      affectedSectors: ['Infrastructure', 'Metals', 'Banking'],
      affectedStocks: ['LT', 'TATASTEEL', 'HINDALCO', 'SBIN', 'HDFCBANK', 'ICICIBANK', 'COPPER', 'ALUMINIUM'],
      sectorImpacts: { Infrastructure: 0.026, Metals: 0.020, Banking: 0.008 },
      stockImpacts: { COPPER: 0.024, ALUMINIUM: 0.018, CRUDE: 0.008, GOLD: -0.004 },
      displayImpact: '+2.4% Copper, +1.8% Aluminium, +2.6% Infra',
      triggerOnTick: 8
    },
    {
      id: 'NEWS-COMM-01',
      headline: 'Global Inflation Expectations Edge Higher; Safe-Haven Demand Increases',
      description: 'Elevated core price readings prompt defensive positioning in precious metals while energy markets track tight inventory levels.',
      category: 'COMMODITIES / MACRO',
      severity: 'MEDIUM',
      affectedSectors: ['Precious Metal', 'Energy'],
      affectedStocks: ['GOLD', 'SILVER', 'CRUDE', 'NATGAS'],
      sectorImpacts: {},
      stockImpacts: { GOLD: 0.016, SILVER: 0.014, CRUDE: 0.009, NATGAS: 0.007 },
      displayImpact: '+1.6% Gold, +1.4% Silver, +0.9% Crude',
      triggerOnTick: 3
    },
    {
      id: 'NEWS-COMM-02',
      headline: 'Geopolitical Conflict Escalation Sparks Safe-Haven & Energy Supply Bid',
      description: 'Heightened regional tensions lift gold, silver, and energy contracts while industrial metals soften on trade-route uncertainty.',
      category: 'GEOPOLITICAL',
      severity: 'HIGH',
      affectedSectors: ['Precious Metal', 'Energy', 'Industrial Metal'],
      affectedStocks: ['GOLD', 'SILVER', 'CRUDE', 'NATGAS', 'COPPER', 'ALUMINIUM'],
      sectorImpacts: {},
      stockImpacts: { GOLD: 0.022, SILVER: 0.018, CRUDE: 0.034, NATGAS: 0.020, COPPER: -0.012, ALUMINIUM: -0.009 },
      displayImpact: '+3.4% Crude, +2.2% Gold, -1.2% Copper',
      triggerOnTick: 7
    },
    {
      id: 'NEWS-SIM-05',
      headline: 'Major Pharmaceutical Regulatory Approval Clears Complex Specialty Formulations',
      description: 'Fast-track regulatory clearance opens high-margin export corridors for leading domestic pharmaceutical manufacturers.',
      category: 'HEALTHCARE',
      severity: 'MEDIUM',
      affectedSectors: ['Pharma'],
      affectedStocks: ['SUNPHARMA', 'CIPLA'],
      sectorImpacts: { Pharma: 0.024 },
      stockImpacts: { SUNPHARMA: 0.028, CIPLA: 0.020 },
      displayImpact: '+2.0% to +2.8% Pharma',
      triggerOnTick: 10
    },
    {
      id: 'NEWS-SIM-06',
      headline: 'Rural Consumption & Festive FMCG Volume Growth Exceeds Consensus',
      description: 'Channel checks indicate robust double-digit volume recovery across staples and personal care categories.',
      category: 'CONSUMER',
      severity: 'MEDIUM',
      affectedSectors: ['FMCG'],
      affectedStocks: ['HINDUNILVR', 'ITC'],
      sectorImpacts: { FMCG: 0.016 },
      stockImpacts: {},
      displayImpact: '+1.6% FMCG',
      triggerOnTick: 12
    },
    {
      id: 'NEWS-RE-SIM-01',
      headline: 'Maharashtra Logistics & MMR Transit Upgrade Boosts Industrial & Residential Values',
      description: 'Accelerated Metro & Samruddhi corridor commissioning strengthens occupancy and rental outlook across Bhiwandi, Chakan, Powai, and Pune hubs.',
      category: 'REAL_ESTATE',
      severity: 'MEDIUM',
      affectedSectors: ['Real Estate'],
      affectedStocks: ['IND-001', 'IND-005', 'RES-002', 'RES-007', 'COM-001'],
      sectorImpacts: {},
      stockImpacts: {},
      propertyCategoryImpacts: { Industrial: 0.011, Residential: 0.008, Commercial: 0.006 },
      displayImpact: '+1.1% Industrial RE, +0.8% Residential RE',
      triggerOnTick: 4
    },
    {
      id: 'NEWS-RE-SIM-02',
      headline: 'RBI Liquidity Policy Signals Stable Borrowing Costs for Real Estate & REITs',
      description: 'Steady repo expectations support commercial Grade-A cap rates and bolster institutional inflows into Maharashtra office and retail REITs.',
      category: 'REAL_ESTATE',
      severity: 'MEDIUM',
      affectedSectors: ['Real Estate'],
      affectedStocks: ['COM-001', 'COM-002', 'COM-008', 'REIT-001', 'REIT-002', 'REIT-003'],
      sectorImpacts: {},
      stockImpacts: {},
      propertyCategoryImpacts: { Commercial: 0.009, Residential: 0.006, Industrial: 0.005 },
      displayImpact: '+0.9% Commercial RE & REIT Demand',
      triggerOnTick: 9
    }
  ];

  function round2(num) {
    return Math.round((Number(num) + Number.EPSILON) * 100) / 100;
  }

  function round4(num) {
    return Math.round((Number(num) + Number.EPSILON) * 10000) / 10000;
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtINR(val, decimals = 2) {
    const n = Number(val || 0);
    return (n < 0 ? '-₹' : '₹') + Math.abs(n).toLocaleString('en-IN', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }

  function fmtSignedINR(val, decimals = 2) {
    const n = Number(val || 0);
    const sign = n > 0 ? '+' : n < 0 ? '-' : '';
    return `${sign}₹${Math.abs(n).toLocaleString('en-IN', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    })}`;
  }

  function fmtSignedPct(val, decimals = 2) {
    const n = Number(val || 0);
    const sign = n > 0 ? '+' : '';
    return `${sign}${n.toFixed(decimals)}%`;
  }

  function fmtPct(val, decimals = 2) {
    return `${Number(val || 0).toFixed(decimals)}%`;
  }

  function fmtTime(ts) {
    return new Date(ts || Date.now()).toLocaleTimeString('en-IN', { hour12: false });
  }

  function fmtCountdown(sec) {
    const sTotal = Math.max(0, Math.floor(Number(sec || 0)));
    const m = Math.floor(sTotal / 60);
    const s = sTotal % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  global.MarketUtils = {
    round2,
    round4,
    clamp,
    esc,
    fmtINR,
    fmtSignedINR,
    fmtSignedPct,
    fmtPct,
    fmtTime,
    fmtCountdown
  };

  global.MarketData = {
    SIMULATION_CONFIG,
    MARKET_CATEGORIES,
    SECTORS,
    STOCK_UNIVERSE,
    COMMODITY_CATEGORIES,
    COMMODITY_UNIVERSE,
    PRE_BLACK_SWAN_NEWS
  };
})(typeof window !== 'undefined' ? window : globalThis);

