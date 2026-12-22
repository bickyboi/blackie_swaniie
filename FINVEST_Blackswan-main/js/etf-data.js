/**
 * Black Swan Terminal - ETF Simulation Datasets (24 Simulated ETFs)
 * Categories: Equity, Debt, Commodity, International, Thematic.
 * Every ETF basket sums to exactly 100% and maps to existing platform instruments
 * or clearly labelled simulated category benchmarks.
 */
(function (global) {
  'use strict';

  const ETF_CATEGORIES = ['Equity', 'Debt', 'Commodity', 'International', 'Thematic'];

  const ETF_UNIVERSE = [
    // Equity ETFs (8)
    { id: 'ETF-EQ-01', ticker: 'NIFTYBEES-SIM', name: 'Simulation Nifty 50 ETF', category: 'Equity', openingPrice: 245.00, expenseRatioPct: 0.05, aumCr: 18500, liquidity: 'Very High', riskLevel: 'High', benchmark: 'SIM NIFTY 50',
      basket: [{ ticker: 'INDEX_NIFTY50', weightPct: 98 }, { ticker: 'CASH_INR', weightPct: 2 }] },
    { id: 'ETF-EQ-02', ticker: 'BANKBEES-SIM', name: 'Simulation Banking ETF', category: 'Equity', openingPrice: 480.00, expenseRatioPct: 0.18, aumCr: 9200, liquidity: 'Very High', riskLevel: 'High', benchmark: 'Banking Sector Basket',
      basket: [{ ticker: 'HDFCBANK', weightPct: 35 }, { ticker: 'ICICIBANK', weightPct: 30 }, { ticker: 'SBIN', weightPct: 30 }, { ticker: 'CASH_INR', weightPct: 5 }] },
    { id: 'ETF-EQ-03', ticker: 'ITBEES-SIM', name: 'Simulation IT Leaders ETF', category: 'Equity', openingPrice: 390.00, expenseRatioPct: 0.22, aumCr: 4100, liquidity: 'High', riskLevel: 'High', benchmark: 'IT Sector Basket',
      basket: [{ ticker: 'TCS', weightPct: 40 }, { ticker: 'INFY', weightPct: 35 }, { ticker: 'WIPRO', weightPct: 20 }, { ticker: 'CASH_INR', weightPct: 5 }] },
    { id: 'ETF-EQ-04', ticker: 'AUTOBEES-SIM', name: 'Simulation Auto & Mobility ETF', category: 'Equity', openingPrice: 210.00, expenseRatioPct: 0.25, aumCr: 2800, liquidity: 'High', riskLevel: 'Very High', benchmark: 'Auto Sector Basket',
      basket: [{ ticker: 'MARUTI', weightPct: 35 }, { ticker: 'M&M', weightPct: 30 }, { ticker: 'TATAMOTORS', weightPct: 30 }, { ticker: 'CASH_INR', weightPct: 5 }] },
    { id: 'ETF-EQ-05', ticker: 'PHARMABEES-SIM', name: 'Simulation Pharma & Healthcare ETF', category: 'Equity', openingPrice: 165.00, expenseRatioPct: 0.23, aumCr: 1756, liquidity: 'High', riskLevel: 'High', benchmark: 'Pharma Sector Basket',
      basket: [{ ticker: 'SUNPHARMA', weightPct: 50 }, { ticker: 'CIPLA', weightPct: 45 }, { ticker: 'CASH_INR', weightPct: 5 }] },
    { id: 'ETF-EQ-06', ticker: 'FMCGBEES-SIM', name: 'Simulation FMCG & Staples ETF', category: 'Equity', openingPrice: 315.00, expenseRatioPct: 0.20, aumCr: 2100, liquidity: 'High', riskLevel: 'Moderate', benchmark: 'FMCG Basket',
      basket: [{ ticker: 'HINDUNILVR', weightPct: 50 }, { ticker: 'ITC', weightPct: 45 }, { ticker: 'CASH_INR', weightPct: 5 }] },
    { id: 'ETF-EQ-07', ticker: 'METALBEES-SIM', name: 'Simulation Metals & Mining ETF', category: 'Equity', openingPrice: 120.00, expenseRatioPct: 0.28, aumCr: 1350, liquidity: 'Moderate', riskLevel: 'Very High', benchmark: 'Metals Basket',
      basket: [{ ticker: 'TATASTEEL', weightPct: 45 }, { ticker: 'HINDALCO', weightPct: 45 }, { ticker: 'CASH_INR', weightPct: 10 }] },
    { id: 'ETF-EQ-08', ticker: 'SENSEXBEES-SIM', name: 'Simulation Sensex 30 ETF', category: 'Equity', openingPrice: 725.00, expenseRatioPct: 0.08, aumCr: 12400, liquidity: 'Very High', riskLevel: 'High', benchmark: 'SIM SENSEX',
      basket: [{ ticker: 'RELIANCE', weightPct: 25 }, { ticker: 'HDFCBANK', weightPct: 25 }, { ticker: 'TCS', weightPct: 20 }, { ticker: 'INFY', weightPct: 15 }, { ticker: 'LT', weightPct: 10 }, { ticker: 'CASH_INR', weightPct: 5 }] },

    // Debt ETFs (5)
    { id: 'ETF-DB-01', ticker: 'GSEC10Y-SIM', name: 'Simulation Government Bond ETF', category: 'Debt', openingPrice: 105.00, expenseRatioPct: 0.12, aumCr: 6400, liquidity: 'Very High', riskLevel: 'Low to Moderate', benchmark: '10Y G-Sec Sim',
      basket: [{ ticker: 'GOV-001', weightPct: 35 }, { ticker: 'GOV-002', weightPct: 35 }, { ticker: 'GOV-003', weightPct: 25 }, { ticker: 'CASH_INR', weightPct: 5 }] },
    { id: 'ETF-DB-02', ticker: 'LIQUIDETF-SIM', name: 'Simulation Liquid Overnight ETF', category: 'Debt', openingPrice: 1000.00, expenseRatioPct: 0.10, aumCr: 9800, liquidity: 'Very High', riskLevel: 'Low', benchmark: 'Overnight Repo/Call',
      basket: [{ ticker: 'REPO-001', weightPct: 45 }, { ticker: 'CALL-001', weightPct: 45 }, { ticker: 'CASH_INR', weightPct: 10 }] },
    { id: 'ETF-DB-03', ticker: 'CORPAAA-SIM', name: 'Simulation AAA Corporate Bond ETF', category: 'Debt', openingPrice: 112.00, expenseRatioPct: 0.18, aumCr: 3900, liquidity: 'High', riskLevel: 'Moderate', benchmark: 'AAA Corp Debt',
      basket: [{ ticker: 'CORP-001', weightPct: 50 }, { ticker: 'CORP-004', weightPct: 45 }, { ticker: 'CASH_INR', weightPct: 5 }] },
    { id: 'ETF-DB-04', ticker: 'SDL5Y-SIM', name: 'Simulation State Dev Loan ETF', category: 'Debt', openingPrice: 108.00, expenseRatioPct: 0.15, aumCr: 2700, liquidity: 'High', riskLevel: 'Low to Moderate', benchmark: 'SDL Basket',
      basket: [{ ticker: 'GOV-001', weightPct: 45 }, { ticker: 'TBR-003', weightPct: 45 }, { ticker: 'CASH_INR', weightPct: 10 }] },
    { id: 'ETF-DB-05', ticker: 'TBILL91-SIM', name: 'Simulation 91D Treasury Bill ETF', category: 'Debt', openingPrice: 102.00, expenseRatioPct: 0.08, aumCr: 5100, liquidity: 'Very High', riskLevel: 'Low', benchmark: '91D T-Bill',
      basket: [{ ticker: 'TBR-001', weightPct: 60 }, { ticker: 'TBR-002', weightPct: 35 }, { ticker: 'CASH_INR', weightPct: 5 }] },

    // Commodity ETFs (4)
    { id: 'ETF-CM-01', ticker: 'GOLDBEES-SIM', name: 'Simulation Gold ETF', category: 'Commodity', openingPrice: 70.00, expenseRatioPct: 0.35, aumCr: 8400, liquidity: 'Very High', riskLevel: 'Moderate', benchmark: 'Spot Gold Sim',
      basket: [{ ticker: 'GOLD', weightPct: 97 }, { ticker: 'CASH_INR', weightPct: 3 }] },
    { id: 'ETF-CM-02', ticker: 'SILVERBEES-SIM', name: 'Simulation Silver ETF', category: 'Commodity', openingPrice: 100.00, expenseRatioPct: 0.40, aumCr: 3200, liquidity: 'High', riskLevel: 'High', benchmark: 'Spot Silver Sim',
      basket: [{ ticker: 'SILVER', weightPct: 96 }, { ticker: 'CASH_INR', weightPct: 4 }] },
    { id: 'ETF-CM-03', ticker: 'ENERGYETF-SIM', name: 'Simulation Energy & Crude ETF', category: 'Commodity', openingPrice: 150.00, expenseRatioPct: 0.45, aumCr: 1900, liquidity: 'Moderate', riskLevel: 'Very High', benchmark: 'Energy Basket',
      basket: [{ ticker: 'CRUDE', weightPct: 65 }, { ticker: 'NATGAS', weightPct: 30 }, { ticker: 'CASH_INR', weightPct: 5 }] },
    { id: 'ETF-CM-04', ticker: 'INDMETAL-SIM', name: 'Simulation Industrial Metals ETF', category: 'Commodity', openingPrice: 135.00, expenseRatioPct: 0.42, aumCr: 1450, liquidity: 'Moderate', riskLevel: 'High', benchmark: 'Base Metals',
      basket: [{ ticker: 'COPPER', weightPct: 55 }, { ticker: 'ALUMINIUM', weightPct: 40 }, { ticker: 'CASH_INR', weightPct: 5 }] },

    // International ETFs (3)
    { id: 'ETF-IN-01', ticker: 'GLOBALTECH-SIM', name: 'Simulation Global Technology ETF', category: 'International', openingPrice: 320.00, expenseRatioPct: 0.55, aumCr: 4600, liquidity: 'High', riskLevel: 'Very High', benchmark: 'Global Tech (USD->INR)',
      basket: [{ ticker: 'INT_GLOBAL_EQ_SIM', weightPct: 95 }, { ticker: 'CASH_INR', weightPct: 5 }] },
    { id: 'ETF-IN-02', ticker: 'EMERGING-SIM', name: 'Simulation Emerging Markets ETF', category: 'International', openingPrice: 190.00, expenseRatioPct: 0.60, aumCr: 2200, liquidity: 'Moderate', riskLevel: 'Very High', benchmark: 'EM Equity (USD->INR)',
      basket: [{ ticker: 'INT_EM_EQ_SIM', weightPct: 92 }, { ticker: 'CASH_INR', weightPct: 8 }] },
    { id: 'ETF-IN-03', ticker: 'USDHEDGED-SIM', name: 'Simulation Global Balanced USD ETF', category: 'International', openingPrice: 250.00, expenseRatioPct: 0.50, aumCr: 1800, liquidity: 'Moderate', riskLevel: 'High', benchmark: 'Global + Gold (USD->INR)',
      basket: [{ ticker: 'INT_GLOBAL_EQ_SIM', weightPct: 70 }, { ticker: 'GOLD', weightPct: 25 }, { ticker: 'CASH_INR', weightPct: 5 }] },

    // Thematic ETFs (4)
    { id: 'ETF-TH-01', ticker: 'EVCLEAN-SIM', name: 'Simulation EV & Clean Energy ETF', category: 'Thematic', openingPrice: 185.00, expenseRatioPct: 0.38, aumCr: 2400, liquidity: 'High', riskLevel: 'Very High', benchmark: 'EV & Clean Power',
      basket: [{ ticker: 'TATAMOTORS', weightPct: 35 }, { ticker: 'M&M', weightPct: 25 }, { ticker: 'NTPC', weightPct: 25 }, { ticker: 'LT', weightPct: 10 }, { ticker: 'CASH_INR', weightPct: 5 }] },
    { id: 'ETF-TH-02', ticker: 'INFRABANK-SIM', name: 'Simulation Infra & Capex ETF', category: 'Thematic', openingPrice: 275.00, expenseRatioPct: 0.32, aumCr: 3100, liquidity: 'High', riskLevel: 'High', benchmark: 'Infra Leaders',
      basket: [{ ticker: 'LT', weightPct: 35 }, { ticker: 'NTPC', weightPct: 25 }, { ticker: 'SBIN', weightPct: 20 }, { ticker: 'TATASTEEL', weightPct: 15 }, { ticker: 'CASH_INR', weightPct: 5 }] },
    { id: 'ETF-TH-03', ticker: 'DIGITAL-SIM', name: 'Simulation Digital India ETF', category: 'Thematic', openingPrice: 295.00, expenseRatioPct: 0.35, aumCr: 2900, liquidity: 'High', riskLevel: 'High', benchmark: 'Digital & Telecom',
      basket: [{ ticker: 'BHARTIARTL', weightPct: 35 }, { ticker: 'TCS', weightPct: 30 }, { ticker: 'INFY', weightPct: 30 }, { ticker: 'CASH_INR', weightPct: 5 }] },
    { id: 'ETF-TH-04', ticker: 'ENERGYPSU-SIM', name: 'Simulation Energy & Power ETF', category: 'Thematic', openingPrice: 160.00, expenseRatioPct: 0.30, aumCr: 2600, liquidity: 'High', riskLevel: 'High', benchmark: 'Energy & Utilities',
      basket: [{ ticker: 'RELIANCE', weightPct: 35 }, { ticker: 'ONGC', weightPct: 30 }, { ticker: 'NTPC', weightPct: 30 }, { ticker: 'CASH_INR', weightPct: 5 }] }
  ];

  global.EtfData = {
    ETF_CATEGORIES,
    ETF_UNIVERSE
  };
})(typeof window !== 'undefined' ? window : globalThis);
