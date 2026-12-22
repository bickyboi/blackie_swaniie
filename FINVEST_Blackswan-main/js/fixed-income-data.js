/**
 * Black Swan Terminal - Fixed Income Datasets (36 Simulation Bonds, 4 SIP Plans, 3 FD Banks)
 * Clearly designated as fictional simulation instruments — not real-world securities or bank quotes.
 */
(function (global) {
  'use strict';

  const BOND_CATEGORIES = [
    'Government securities',
    'State Development Loans',
    'PSU bonds',
    'Corporate bonds',
    'Financial institution bonds',
    'Municipal and infrastructure bonds'
  ];

  const DEFAULT_YIELD_CURVE = {
    benchmarkRepoPct: 6.50,
    gsecShortPct: 6.35, // 2-4 yrs
    gsecMidPct: 6.95,   // 5-9 yrs
    gsecLongPct: 7.35,  // 10+ yrs
    spreadByRatingBps: {
      'AAA (Sov)': 0,
      'AA+ (SDL)': 40,
      'AAA': 65,
      'AA+': 105,
      'AA': 145,
      'A+': 205,
      'A': 260,
      'BBB': 360
    }
  };

  const RATING_RANK = {
    'AAA (Sov)': 9,
    'AAA': 8,
    'AA+ (SDL)': 7,
    'AA+': 6,
    'AA': 5,
    'A+': 4,
    'A': 3,
    'BBB': 2,
    'D (Default)': 1
  };

  function inferBenchmarkBucket(years) {
    if (years <= 4) return 'gsecShortPct';
    if (years <= 9) return 'gsecMidPct';
    return 'gsecLongPct';
  }

  const RAW_BONDS = [
    // ==================== Central Government Securities (8) ====================
    { id: 'GOV-001', name: 'GOI 2028', issuer: 'Central Government Simulation Treasury', category: 'Government securities', couponRate: 6.25, maturityYears: 2, rating: 'AAA (Sov)', liquidity: 'High', structure: 'Fixed-rate sovereign' },
    { id: 'GOV-002', name: 'GOI 2030', issuer: 'Central Government Simulation Treasury', category: 'Government securities', couponRate: 6.75, maturityYears: 4, rating: 'AAA (Sov)', liquidity: 'High', structure: 'Fixed-rate sovereign' },
    { id: 'GOV-003', name: 'GOI 2032', issuer: 'Central Government Simulation Treasury', category: 'Government securities', couponRate: 7.00, maturityYears: 6, rating: 'AAA (Sov)', liquidity: 'High', structure: 'Fixed-rate sovereign' },
    { id: 'GOV-004', name: 'GOI 2035', issuer: 'Central Government Simulation Treasury', category: 'Government securities', couponRate: 7.20, maturityYears: 9, rating: 'AAA (Sov)', liquidity: 'High', structure: 'Fixed-rate sovereign' },
    { id: 'GOV-005', name: 'GOI 2040', issuer: 'Central Government Simulation Treasury', category: 'Government securities', couponRate: 7.40, maturityYears: 14, rating: 'AAA (Sov)', liquidity: 'High', structure: 'Fixed-rate sovereign' },
    { id: 'GOV-006', name: 'GOI 2045', issuer: 'Central Government Simulation Treasury', category: 'Government securities', couponRate: 7.50, maturityYears: 19, rating: 'AAA (Sov)', liquidity: 'High', structure: 'Fixed-rate sovereign' },
    { id: 'GOV-007', name: 'GOI FRB 2033', issuer: 'Central Government Simulation Treasury', category: 'Government securities', couponRate: 6.80, maturityYears: 7, rating: 'AAA (Sov)', liquidity: 'High', structure: 'Floating-rate (Benchmark + 30 bps)', isFloating: true, floatingSpreadBps: 30 },
    { id: 'GOV-008', name: 'GOI Zero 2030', issuer: 'Central Government Simulation Treasury', category: 'Government securities', couponRate: 0.00, maturityYears: 4, rating: 'AAA (Sov)', liquidity: 'High', structure: 'Zero-coupon discount', isZeroCoupon: true },

    // ==================== State Development Loans (5) ====================
    { id: 'SDL-001', name: 'Maharashtra SDL 2030', issuer: 'Government of Maharashtra (Sim)', category: 'State Development Loans', couponRate: 7.20, maturityYears: 4, rating: 'AA+ (SDL)', liquidity: 'High', structure: 'State development loan' },
    { id: 'SDL-002', name: 'Maharashtra SDL 2035', issuer: 'Government of Maharashtra (Sim)', category: 'State Development Loans', couponRate: 7.45, maturityYears: 9, rating: 'AA+ (SDL)', liquidity: 'High', structure: 'State development loan' },
    { id: 'SDL-003', name: 'Gujarat SDL 2033', issuer: 'Government of Gujarat (Sim)', category: 'State Development Loans', couponRate: 7.35, maturityYears: 7, rating: 'AA+ (SDL)', liquidity: 'High', structure: 'State development loan' },
    { id: 'SDL-004', name: 'Karnataka SDL 2035', issuer: 'Government of Karnataka (Sim)', category: 'State Development Loans', couponRate: 7.50, maturityYears: 9, rating: 'AA+ (SDL)', liquidity: 'Medium', structure: 'State development loan' },
    { id: 'SDL-005', name: 'Tamil Nadu SDL 2040', issuer: 'Government of Tamil Nadu (Sim)', category: 'State Development Loans', couponRate: 7.65, maturityYears: 14, rating: 'AA+ (SDL)', liquidity: 'Medium', structure: 'State development loan' },

    // ==================== PSU Bonds (6) ====================
    { id: 'PSU-001', name: 'National Power Corp 2031', issuer: 'National Power Corporation', category: 'PSU bonds', couponRate: 7.60, maturityYears: 5, rating: 'AAA', liquidity: 'High', structure: 'Senior PSU secured', energySector: true },
    { id: 'PSU-002', name: 'National Highway Fin 2033', issuer: 'National Highway Finance Corporation', category: 'PSU bonds', couponRate: 7.80, maturityYears: 7, rating: 'AAA', liquidity: 'High', structure: 'Senior PSU secured' },
    { id: 'PSU-003', name: 'Bharat Energy Corp 2034', issuer: 'Bharat Energy Corporation', category: 'PSU bonds', couponRate: 8.00, maturityYears: 8, rating: 'AAA', liquidity: 'High', structure: 'Senior PSU secured', energySector: true },
    { id: 'PSU-004', name: 'Natl Infra Finance 2036', issuer: 'National Infrastructure Finance Ltd.', category: 'PSU bonds', couponRate: 8.20, maturityYears: 10, rating: 'AA+', liquidity: 'Medium', structure: 'Senior unsecured PSU' },
    { id: 'PSU-005', name: 'State Transport Fin 2032', issuer: 'State Transport Finance Corporation', category: 'PSU bonds', couponRate: 8.60, maturityYears: 6, rating: 'AA', liquidity: 'Medium', structure: 'State-guaranteed PSU' },
    { id: 'PSU-006', name: 'Public Ind Dev Corp 2035', issuer: 'Public Industrial Development Corporation', category: 'PSU bonds', couponRate: 8.90, maturityYears: 9, rating: 'A+', liquidity: 'Medium', structure: 'Unsecured PSU debenture' },

    // ==================== Corporate Bonds / NCDs (9) ====================
    { id: 'CORP-001', name: 'Large Consumer Prod 2030', issuer: 'Large Consumer Products Ltd.', category: 'Corporate bonds', couponRate: 7.80, maturityYears: 4, rating: 'AAA', liquidity: 'High', structure: 'Secured NCD' },
    { id: 'CORP-002', name: 'Natl Telecom Services 2031', issuer: 'National Telecom Services Ltd.', category: 'Corporate bonds', couponRate: 8.10, maturityYears: 5, rating: 'AAA', liquidity: 'High', structure: 'Senior secured NCD' },
    { id: 'CORP-003', name: 'Industrial Mfg 2032', issuer: 'Industrial Manufacturing Ltd.', category: 'Corporate bonds', couponRate: 8.50, maturityYears: 6, rating: 'AA+', liquidity: 'Medium', structure: 'Secured NCD' },
    { id: 'CORP-004', name: 'Auto Components 2031', issuer: 'Automotive Components Ltd.', category: 'Corporate bonds', couponRate: 8.80, maturityYears: 5, rating: 'AA', liquidity: 'Medium', structure: 'Senior NCD' },
    { id: 'CORP-005', name: 'Commercial Realty Fin 2033', issuer: 'Commercial Realty Finance Ltd.', category: 'Corporate bonds', couponRate: 9.20, maturityYears: 7, rating: 'A+', liquidity: 'Medium', structure: 'Unsecured NCD' },
    { id: 'CORP-006', name: 'Regional Logistics 2032', issuer: 'Regional Logistics Ltd.', category: 'Corporate bonds', couponRate: 9.50, maturityYears: 6, rating: 'A', liquidity: 'Low', structure: 'Corporate NCD' },
    { id: 'CORP-007', name: 'Emerging Infra 2034', issuer: 'Emerging Infrastructure Ltd.', category: 'Corporate bonds', couponRate: 10.00, maturityYears: 8, rating: 'A', liquidity: 'Low', structure: 'High-yield project NCD' },
    { id: 'CORP-008', name: 'Mid-Sized Mfg 2031', issuer: 'Mid-Sized Manufacturing Ltd.', category: 'Corporate bonds', couponRate: 10.50, maturityYears: 5, rating: 'BBB', liquidity: 'Low', structure: 'Sub-investment border NCD' },
    { id: 'CORP-009', name: 'Growth Finance 2030', issuer: 'Growth Finance Ltd.', category: 'Corporate bonds', couponRate: 11.50, maturityYears: 4, rating: 'BBB', liquidity: 'Low', structure: 'High-yield NBFC NCD' },

    // ==================== Bank & Financial Institution Bonds (4) ====================
    { id: 'FIN-001', name: 'Natl Commercial Bank 2031', issuer: 'National Commercial Bank', category: 'Financial institution bonds', couponRate: 7.70, maturityYears: 5, rating: 'AA+', liquidity: 'High', structure: 'Senior secured' },
    { id: 'FIN-002', name: 'Urban Banking Corp 2033', issuer: 'Urban Banking Corporation', category: 'Financial institution bonds', couponRate: 8.20, maturityYears: 7, rating: 'AA', liquidity: 'Medium', structure: 'Senior unsecured' },
    { id: 'FIN-003', name: 'Dev Finance Inst 2034', issuer: 'Development Finance Institution', category: 'Financial institution bonds', couponRate: 8.50, maturityYears: 8, rating: 'AA+', liquidity: 'Medium', structure: 'Subordinated' },
    { id: 'FIN-004', name: 'Regional Finance AT1', issuer: 'Regional Finance Bank', category: 'Financial institution bonds', couponRate: 9.50, maturityYears: 10, rating: 'A+', liquidity: 'Medium', structure: 'Perpetual', isCallable: true, isPerpetual: true, callYears: 5 },

    // ==================== Municipal, Infrastructure & Green Bonds (4) ====================
    { id: 'THEME-001', name: 'Mumbai Municipal Infra 2033', issuer: 'Mumbai Municipal Infrastructure Bond', category: 'Municipal and infrastructure bonds', couponRate: 8.00, maturityYears: 7, rating: 'AA+', liquidity: 'Medium', structure: 'Municipal revenue bond' },
    { id: 'THEME-002', name: 'Pune Municipal Dev 2032', issuer: 'Pune Municipal Development Bond', category: 'Municipal and infrastructure bonds', couponRate: 8.20, maturityYears: 6, rating: 'AA', liquidity: 'Medium', structure: 'Municipal development bond' },
    { id: 'THEME-003', name: 'Natl Renewable Green 2034', issuer: 'National Renewable Energy Green Bond', category: 'Municipal and infrastructure bonds', couponRate: 8.40, maturityYears: 8, rating: 'AA+', liquidity: 'High', structure: 'Green energy bond', energySector: true },
    { id: 'THEME-004', name: 'Natl Infra Project 2036', issuer: 'National Infrastructure Project Bond', category: 'Municipal and infrastructure bonds', couponRate: 8.70, maturityYears: 10, rating: 'AA', liquidity: 'Medium', structure: 'Long-tenure infra bond' }
  ];

  const FixedIncomeMath = global.FixedIncomeMath;

  const BOND_UNIVERSE = RAW_BONDS.map((b) => {
    const faceValue = 1000;
    const benchmarkBucket = inferBenchmarkBucket(b.maturityYears);
    const benchmarkPct = DEFAULT_YIELD_CURVE[benchmarkBucket];
    const spreadMap = DEFAULT_YIELD_CURVE.spreadByRatingBps || {};
    const baseSpreadBps = typeof spreadMap[b.rating] === 'number' ? spreadMap[b.rating] : 100;
    const initialYieldPct = FixedIncomeMath
      ? FixedIncomeMath.round2(benchmarkPct + (baseSpreadBps / 100))
      : 7.00;
    const bondStub = {
      ...b,
      faceValue,
      remainingYears: b.maturityYears,
      targetYieldPct: initialYieldPct
    };
    const openingPrice = FixedIncomeMath
      ? FixedIncomeMath.calculateBondPriceDCF(bondStub, initialYieldPct, b.maturityYears)
      : faceValue;

    return {
      ...bondStub,
      ticker: b.id,
      symbol: b.id,
      assetType: 'BOND',
      unit: 'Units',
      unitLower: 'units',
      paymentFrequency: b.isZeroCoupon ? 'At Maturity' : 'Semi-Annual',
      maturityLabel: b.isPerpetual ? 'Callable / Perpetual' : `${b.maturityYears} years`,
      benchmarkBucket,
      baseSpreadBps,
      openingPrice,
      availableUnits: 50000,
      baseVolume: b.liquidity === 'High' ? 24000 : b.liquidity === 'Medium' ? 12000 : 5000,
      volatility: b.maturityYears >= 10 ? 0.0055 : b.rating === 'BBB' ? 0.0065 : 0.0035,
      simulationNotice: 'Fictional simulation debt security for Black Swan Terminal competition only.'
    };
  });

  // 4 Bond SIP Strategies (not guaranteed-return products)
  const BOND_SIP_PLANS = [
    {
      id: 'SIP-001',
      name: 'Government Stability',
      strategy: 'Sovereign G-Sec Laddered Core',
      riskProfile: 'Low Simulated Risk',
      description: 'Accumulates short-to-medium tenure central government securities across 2Y–9Y maturities using live market executions.',
      disclaimer: 'Strategy allocation only — returns fluctuate with benchmark yields and market prices; not guaranteed.',
      allocations: [
        { bondId: 'GOV-001', weightPct: 25 },
        { bondId: 'GOV-002', weightPct: 25 },
        { bondId: 'GOV-003', weightPct: 25 },
        { bondId: 'GOV-004', weightPct: 25 }
      ]
    },
    {
      id: 'SIP-002',
      name: 'Conservative Income',
      strategy: 'Sovereign + AAA High-Grade Blend',
      riskProfile: 'Low–Moderate Simulated Risk',
      description: 'Pairs liquid Government securities (50%) with AAA-rated PSU & Consumer corporate debentures (50%).',
      disclaimer: 'Strategy allocation only — executes actual bond purchases at live price + 0.1% fee.',
      allocations: [
        { bondId: 'GOV-002', weightPct: 25 },
        { bondId: 'GOV-003', weightPct: 25 },
        { bondId: 'PSU-001', weightPct: 25 },
        { bondId: 'CORP-001', weightPct: 25 }
      ]
    },
    {
      id: 'SIP-003',
      name: 'Balanced Fixed Income',
      strategy: 'Multi-Sector Sovereign, SDL, PSU & AA Core',
      riskProfile: 'Balanced Simulated Risk',
      description: 'Blends Government & Maharashtra SDL sovereign-backed paper with higher-coupon PSU & AA corporate bonds.',
      disclaimer: 'Strategy allocation only — subject to benchmark rate & credit spread movements.',
      allocations: [
        { bondId: 'GOV-003', weightPct: 25 },
        { bondId: 'SDL-001', weightPct: 25 },
        { bondId: 'PSU-004', weightPct: 25 },
        { bondId: 'CORP-004', weightPct: 25 }
      ]
    },
    {
      id: 'SIP-004',
      name: 'High Yield Strategy',
      strategy: 'Credit-Spread Maximizing Corporate Basket',
      riskProfile: 'Elevated Credit Risk',
      description: 'Targets higher coupon & YTM across A+, A, and BBB-rated corporate & NBFC debt securities.',
      disclaimer: 'High-yield strategy carries elevated credit spread & simulated default sensitivity; never guaranteed.',
      allocations: [
        { bondId: 'CORP-005', weightPct: 25 },
        { bondId: 'CORP-006', weightPct: 25 },
        { bondId: 'CORP-007', weightPct: 25 },
        { bondId: 'CORP-008', weightPct: 25 }
      ]
    }
  ];

  // 3 Fictional Simulation FD Providers
  const FD_PROVIDERS = [
    {
      id: 'FD-NAT',
      name: 'National Bank',
      riskLabel: 'Low simulated risk',
      riskBadgeColor: '#00e676',
      prematurePenaltyPct: 1.00,
      minDeposit: 5000,
      ratesByTenureMonths: {
        3: 5.75,
        6: 6.00,
        12: 6.50,
        24: 6.75
      },
      simulationNotice: 'Fictional simulation FD provider — benchmark sovereign-aligned rates.'
    },
    {
      id: 'FD-GRW',
      name: 'Growth Bank',
      riskLabel: 'Moderate simulated risk',
      riskBadgeColor: '#00e5ff',
      prematurePenaltyPct: 1.25,
      minDeposit: 5000,
      ratesByTenureMonths: {
        3: 6.25,
        6: 6.75,
        12: 7.25,
        24: 7.50
      },
      simulationNotice: 'Fictional simulation FD provider — competitive private-bank deposit schedule.'
    },
    {
      id: 'FD-SUM',
      name: 'Summit Finance Bank',
      riskLabel: 'Higher simulated risk',
      riskBadgeColor: '#ff9800',
      prematurePenaltyPct: 1.50,
      minDeposit: 5000,
      ratesByTenureMonths: {
        3: 7.00,
        6: 7.75,
        12: 8.50,
        24: 9.00
      },
      simulationNotice: 'Fictional simulation FD provider — elevated yield reflects higher simulated risk.'
    }
  ];

  global.FixedIncomeData = {
    BOND_CATEGORIES,
    DEFAULT_YIELD_CURVE,
    RATING_RANK,
    BOND_UNIVERSE,
    BOND_SIP_PLANS,
    FD_PROVIDERS
  };
})(typeof window !== 'undefined' ? window : globalThis);
