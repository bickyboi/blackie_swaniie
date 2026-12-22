/**
 * Black Swan Terminal - Mutual Funds Simulation Datasets
 * 18 Fictional Mutual Funds across Equity, Debt, Hybrid, Gold, International & Multi-Asset.
 * All allocations sum to exactly 100% and map to existing platform instruments or clearly
 * labelled simulated category benchmarks.
 */
(function (global) {
  'use strict';

  const MUTUAL_FUND_CATEGORIES = [
    'Equity',
    'Debt',
    'Hybrid',
    'Gold',
    'International',
    'Multi-Asset'
  ];

  // Clearly labelled simulated benchmarks for international equity (denominated in USD, converted to INR via USD/INR)
  const INTERNATIONAL_BENCHMARKS = {
    INT_GLOBAL_EQ_SIM: {
      id: 'INT_GLOBAL_EQ_SIM',
      name: 'Simulated Global Developed Equity Benchmark (USD)',
      currency: 'USD',
      baseReturnPerTick: 0.0004,
      volatility: 0.0032
    },
    INT_EM_EQ_SIM: {
      id: 'INT_EM_EQ_SIM',
      name: 'Simulated Emerging Markets Equity Benchmark (USD)',
      currency: 'USD',
      baseReturnPerTick: 0.0005,
      volatility: 0.0045
    }
  };

  const MUTUAL_FUND_UNIVERSE = [
    // A. Equity Funds (6)
    {
      id: 'MF-EQ-001',
      name: 'Large Cap Growth Fund',
      category: 'Equity',
      subCategory: 'Large Cap',
      objective: 'Long-term capital appreciation by investing predominantly in simulated large-cap blue-chip equities.',
      riskLevel: 'High',
      initialNav: 100.00,
      expenseRatioPct: 1.20,
      exitLoadPct: 0.00,
      minInvestment: 1000,
      allocations: [
        { assetClass: 'Large-Cap Equity', ticker: 'RELIANCE', weightPct: 18 },
        { assetClass: 'Large-Cap Equity', ticker: 'HDFCBANK', weightPct: 18 },
        { assetClass: 'Large-Cap Equity', ticker: 'TCS', weightPct: 16 },
        { assetClass: 'Large-Cap Equity', ticker: 'ICICIBANK', weightPct: 14 },
        { assetClass: 'Large-Cap Equity', ticker: 'INFY', weightPct: 14 },
        { assetClass: 'Cash', ticker: 'CASH_INR', weightPct: 20 }
      ]
    },
    {
      id: 'MF-EQ-002',
      name: 'Flexi Cap Fund',
      category: 'Equity',
      subCategory: 'Flexi Cap',
      objective: 'Dynamic equity allocation across large, mid, and sectoral leaders in the simulated equity universe.',
      riskLevel: 'High',
      initialNav: 100.00,
      expenseRatioPct: 1.30,
      exitLoadPct: 0.00,
      minInvestment: 1000,
      allocations: [
        { assetClass: 'Large-Cap Equity', ticker: 'RELIANCE', weightPct: 20 },
        { assetClass: 'Large-Cap Equity', ticker: 'HDFCBANK', weightPct: 15 },
        { assetClass: 'Mid-Cap Equity', ticker: 'TATAMOTORS', weightPct: 15 },
        { assetClass: 'Mid-Cap Equity', ticker: 'CIPLA', weightPct: 15 },
        { assetClass: 'Infrastructure Equity', ticker: 'LT', weightPct: 20 },
        { assetClass: 'Cash', ticker: 'CASH_INR', weightPct: 15 }
      ]
    },
    {
      id: 'MF-EQ-003',
      name: 'Mid Cap Opportunities Fund',
      category: 'Equity',
      subCategory: 'Mid Cap',
      objective: 'Capital growth from high-beta simulated mid-cap industrial, auto, and pharma equities.',
      riskLevel: 'Very High',
      initialNav: 100.00,
      expenseRatioPct: 1.50,
      exitLoadPct: 0.00,
      minInvestment: 1000,
      allocations: [
        { assetClass: 'Mid-Cap Equity', ticker: 'TATAMOTORS', weightPct: 22 },
        { assetClass: 'Mid-Cap Equity', ticker: 'M&M', weightPct: 20 },
        { assetClass: 'Mid-Cap Equity', ticker: 'CIPLA', weightPct: 18 },
        { assetClass: 'Mid-Cap Equity', ticker: 'HINDALCO', weightPct: 15 },
        { assetClass: 'Mid-Cap Equity', ticker: 'WIPRO', weightPct: 10 },
        { assetClass: 'Cash', ticker: 'CASH_INR', weightPct: 15 }
      ]
    },
    {
      id: 'MF-EQ-004',
      name: 'Small Cap Discovery Fund',
      category: 'Equity',
      subCategory: 'Small Cap',
      objective: 'Aggressive growth targeting higher-volatility cyclical and emerging equity exposures.',
      riskLevel: 'Very High',
      initialNav: 100.00,
      expenseRatioPct: 1.60,
      exitLoadPct: 0.00,
      minInvestment: 1000,
      allocations: [
        { assetClass: 'Small-Cap Equity', ticker: 'TATASTEEL', weightPct: 25 },
        { assetClass: 'Small-Cap Equity', ticker: 'HINDALCO', weightPct: 20 },
        { assetClass: 'Small-Cap Equity', ticker: 'ONGC', weightPct: 20 },
        { assetClass: 'Small-Cap Equity', ticker: 'WIPRO', weightPct: 20 },
        { assetClass: 'Cash', ticker: 'CASH_INR', weightPct: 15 }
      ]
    },
    {
      id: 'MF-EQ-005',
      name: 'Nifty 50 Index Fund',
      category: 'Equity',
      subCategory: 'Index',
      objective: 'Passively track the Simulation NIFTY 50 benchmark with low expense ratio.',
      riskLevel: 'High',
      initialNav: 100.00,
      expenseRatioPct: 0.25,
      exitLoadPct: 0.00,
      minInvestment: 1000,
      allocations: [
        { assetClass: 'Broad-Market Index Equity', ticker: 'INDEX_NIFTY50', weightPct: 95 },
        { assetClass: 'Cash', ticker: 'CASH_INR', weightPct: 5 }
      ]
    },
    {
      id: 'MF-EQ-006',
      name: 'Infrastructure & Banking Fund',
      category: 'Equity',
      subCategory: 'Sectoral',
      objective: 'Concentrated thematic exposure to simulated Indian banking, power, and infrastructure leaders.',
      riskLevel: 'Very High',
      initialNav: 100.00,
      expenseRatioPct: 1.50,
      exitLoadPct: 0.00,
      minInvestment: 1000,
      allocations: [
        { assetClass: 'Banking Equity', ticker: 'HDFCBANK', weightPct: 25 },
        { assetClass: 'Banking Equity', ticker: 'ICICIBANK', weightPct: 20 },
        { assetClass: 'Banking Equity', ticker: 'SBIN', weightPct: 15 },
        { assetClass: 'Infrastructure Equity', ticker: 'LT', weightPct: 15 },
        { assetClass: 'Infrastructure Equity', ticker: 'NTPC', weightPct: 15 },
        { assetClass: 'Cash', ticker: 'CASH_INR', weightPct: 10 }
      ]
    },

    // B. Debt Funds (5)
    {
      id: 'MF-DEBT-001',
      name: 'Liquid Fund',
      category: 'Debt',
      subCategory: 'Liquid',
      objective: 'Capital preservation and high liquidity via overnight repo, call money, and 91D T-Bills.',
      riskLevel: 'Low',
      initialNav: 100.00,
      expenseRatioPct: 0.20,
      exitLoadPct: 0.00,
      minInvestment: 1000,
      allocations: [
        { assetClass: 'Money-Market Instruments', ticker: 'CALL-001', weightPct: 30 },
        { assetClass: 'Money-Market Instruments', ticker: 'REPO-001', weightPct: 30 },
        { assetClass: 'Short-Term Debt', ticker: 'TBR-001', weightPct: 30 },
        { assetClass: 'Cash', ticker: 'CASH_INR', weightPct: 10 }
      ]
    },
    {
      id: 'MF-DEBT-002',
      name: 'Money Market Fund',
      category: 'Debt',
      subCategory: 'Money Market',
      objective: 'Optimal short-term yield across Treasury Bills, Commercial Paper, and Bank CDs.',
      riskLevel: 'Low',
      initialNav: 100.00,
      expenseRatioPct: 0.20,
      exitLoadPct: 0.00,
      minInvestment: 1000,
      allocations: [
        { assetClass: 'Money-Market Instruments', ticker: 'TBR-002', weightPct: 30 },
        { assetClass: 'Money-Market Instruments', ticker: 'CP-001', weightPct: 30 },
        { assetClass: 'Money-Market Instruments', ticker: 'CD-002', weightPct: 30 },
        { assetClass: 'Cash', ticker: 'CASH_INR', weightPct: 10 }
      ]
    },
    {
      id: 'MF-DEBT-003',
      name: 'Short Duration Debt Fund',
      category: 'Debt',
      subCategory: 'Short Duration',
      objective: 'Steady accrual income from short-duration PSU/corporate bonds and 182D–364D T-Bills.',
      riskLevel: 'Low to Moderate',
      initialNav: 100.00,
      expenseRatioPct: 0.60,
      exitLoadPct: 0.00,
      minInvestment: 1000,
      allocations: [
        { assetClass: 'Short-Term Debt', ticker: 'TBR-003', weightPct: 30 },
        { assetClass: 'Corporate Bonds', ticker: 'CORP-001', weightPct: 30 },
        { assetClass: 'Government Bonds', ticker: 'GOV-001', weightPct: 30 },
        { assetClass: 'Cash', ticker: 'CASH_INR', weightPct: 10 }
      ]
    },
    {
      id: 'MF-DEBT-004',
      name: 'Corporate Bond Fund',
      category: 'Debt',
      subCategory: 'Corporate Bond',
      objective: 'Higher fixed-income yield by investing in simulated investment-grade corporate debt.',
      riskLevel: 'Moderate',
      initialNav: 100.00,
      expenseRatioPct: 0.70,
      exitLoadPct: 0.00,
      minInvestment: 1000,
      allocations: [
        { assetClass: 'Corporate Bonds', ticker: 'CORP-001', weightPct: 35 },
        { assetClass: 'Corporate Bonds', ticker: 'CORP-004', weightPct: 30 },
        { assetClass: 'Corporate Bonds', ticker: 'CORP-007', weightPct: 30 },
        { assetClass: 'Cash', ticker: 'CASH_INR', weightPct: 5 }
      ]
    },
    {
      id: 'MF-DEBT-005',
      name: 'Government Securities Fund',
      category: 'Debt',
      subCategory: 'G-Sec',
      objective: 'Sovereign-backed duration exposure across simulated Government of India bonds.',
      riskLevel: 'Moderate',
      initialNav: 100.00,
      expenseRatioPct: 0.50,
      exitLoadPct: 0.00,
      minInvestment: 1000,
      allocations: [
        { assetClass: 'Government Bonds', ticker: 'GOV-001', weightPct: 35 },
        { assetClass: 'Government Bonds', ticker: 'GOV-002', weightPct: 30 },
        { assetClass: 'Government Bonds', ticker: 'GOV-003', weightPct: 30 },
        { assetClass: 'Cash', ticker: 'CASH_INR', weightPct: 5 }
      ]
    },

    // C. Hybrid Funds (3)
    {
      id: 'MF-HYB-001',
      name: 'Aggressive Hybrid Fund',
      category: 'Hybrid',
      subCategory: 'Aggressive Hybrid',
      objective: 'Growth-oriented 70/25 equity-debt mix for capital appreciation with a fixed-income cushion.',
      riskLevel: 'High',
      initialNav: 100.00,
      expenseRatioPct: 1.30,
      exitLoadPct: 0.00,
      minInvestment: 1000,
      allocations: [
        { assetClass: 'Broad-Market Index Equity', ticker: 'INDEX_NIFTY50', weightPct: 40 },
        { assetClass: 'Large-Cap Equity', ticker: 'RELIANCE', weightPct: 15 },
        { assetClass: 'Large-Cap Equity', ticker: 'HDFCBANK', weightPct: 15 },
        { assetClass: 'Government Bonds', ticker: 'GOV-002', weightPct: 15 },
        { assetClass: 'Corporate Bonds', ticker: 'CORP-001', weightPct: 10 },
        { assetClass: 'Cash', ticker: 'CASH_INR', weightPct: 5 }
      ]
    },
    {
      id: 'MF-HYB-002',
      name: 'Balanced Advantage Fund',
      category: 'Hybrid',
      subCategory: 'Balanced Advantage',
      objective: 'Balanced 50% equity and 45% debt allocation seeking lower drawdown across cycles.',
      riskLevel: 'Moderate',
      initialNav: 100.00,
      expenseRatioPct: 1.20,
      exitLoadPct: 0.00,
      minInvestment: 1000,
      allocations: [
        { assetClass: 'Broad-Market Index Equity', ticker: 'INDEX_NIFTY50', weightPct: 50 },
        { assetClass: 'Government Bonds', ticker: 'GOV-001', weightPct: 25 },
        { assetClass: 'Corporate Bonds', ticker: 'CORP-001', weightPct: 20 },
        { assetClass: 'Cash', ticker: 'CASH_INR', weightPct: 5 }
      ]
    },
    {
      id: 'MF-HYB-003',
      name: 'Conservative Hybrid Fund',
      category: 'Hybrid',
      subCategory: 'Conservative Hybrid',
      objective: 'Income-first 70% debt and 25% equity allocation for capital stability with mild growth.',
      riskLevel: 'Low to Moderate',
      initialNav: 100.00,
      expenseRatioPct: 0.80,
      exitLoadPct: 0.00,
      minInvestment: 1000,
      allocations: [
        { assetClass: 'Broad-Market Index Equity', ticker: 'INDEX_NIFTY50', weightPct: 25 },
        { assetClass: 'Government Bonds', ticker: 'GOV-001', weightPct: 35 },
        { assetClass: 'Corporate Bonds', ticker: 'CORP-001', weightPct: 20 },
        { assetClass: 'Short-Term Debt', ticker: 'TBR-001', weightPct: 15 },
        { assetClass: 'Cash', ticker: 'CASH_INR', weightPct: 5 }
      ]
    },

    // D. Gold Fund (1)
    {
      id: 'MF-GOLD-001',
      name: 'Gold Fund',
      category: 'Gold',
      subCategory: 'Precious Metal',
      objective: 'Track simulated domestic Gold prices as an inflation and crisis-hedging allocation.',
      riskLevel: 'Moderate',
      initialNav: 100.00,
      expenseRatioPct: 0.50,
      exitLoadPct: 0.00,
      minInvestment: 1000,
      allocations: [
        { assetClass: 'Gold', ticker: 'GOLD', weightPct: 95 },
        { assetClass: 'Cash', ticker: 'CASH_INR', weightPct: 5 }
      ]
    },

    // E. International Funds (2)
    {
      id: 'MF-INT-001',
      name: 'Global Equity Fund',
      category: 'International',
      subCategory: 'Global Developed',
      objective: 'Geographic diversification into simulated global developed equities, translated to INR via live USD/INR.',
      riskLevel: 'Very High',
      initialNav: 100.00,
      expenseRatioPct: 1.50,
      exitLoadPct: 0.00,
      minInvestment: 1000,
      allocations: [
        { assetClass: 'International Equity', ticker: 'INT_GLOBAL_EQ_SIM', weightPct: 95 },
        { assetClass: 'Cash', ticker: 'CASH_INR', weightPct: 5 }
      ]
    },
    {
      id: 'MF-INT-002',
      name: 'Emerging Markets Fund',
      category: 'International',
      subCategory: 'Emerging Markets',
      objective: 'Exposure to simulated emerging-market equities denominated in USD and valued in INR.',
      riskLevel: 'Very High',
      initialNav: 100.00,
      expenseRatioPct: 1.60,
      exitLoadPct: 0.00,
      minInvestment: 1000,
      allocations: [
        { assetClass: 'International Equity', ticker: 'INT_EM_EQ_SIM', weightPct: 90 },
        { assetClass: 'Cash', ticker: 'CASH_INR', weightPct: 10 }
      ]
    },

    // F. Multi-Asset Fund (1)
    {
      id: 'MF-MULTI-001',
      name: 'Multi-Asset Allocation Fund',
      category: 'Multi-Asset',
      subCategory: 'Multi-Asset',
      objective: 'Diversified 40% Equity, 30% Debt, 20% Gold, and 10% Cash allocation for all-weather resilience.',
      riskLevel: 'Moderate',
      initialNav: 100.00,
      expenseRatioPct: 1.10,
      exitLoadPct: 0.00,
      minInvestment: 1000,
      allocations: [
        { assetClass: 'Broad-Market Index Equity', ticker: 'INDEX_NIFTY50', weightPct: 40 },
        { assetClass: 'Government Bonds', ticker: 'GOV-002', weightPct: 15 },
        { assetClass: 'Corporate Bonds', ticker: 'CORP-001', weightPct: 15 },
        { assetClass: 'Gold', ticker: 'GOLD', weightPct: 20 },
        { assetClass: 'Cash', ticker: 'CASH_INR', weightPct: 10 }
      ]
    }
  ];

  global.MutualFundsData = {
    MUTUAL_FUND_CATEGORIES,
    INTERNATIONAL_BENCHMARKS,
    MUTUAL_FUND_UNIVERSE
  };
})(typeof window !== 'undefined' ? window : globalThis);
