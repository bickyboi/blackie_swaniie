/**
 * Black Swan Terminal - Money Market Datasets
 * 15 Fictional Short-Term Debt & Liquidity Instruments inspired by Indian Money Market structures:
 * - 3 Treasury Bills (Zero-Coupon Discounted)
 * - 3 Commercial Papers (Discounted Unsecured Corporate Debt)
 * - 3 Certificates of Deposit (Interest-Bearing Bank Placements)
 * - 3 Call / Notice Money Placements (Short-Term Liquidity with Fixed Maturity)
 * - 3 Repo Instruments (Collateralized Liquidity Agreements)
 */
(function (global) {
  'use strict';

  const MONEY_MARKET_CATEGORIES = [
    'Treasury Bills',
    'Commercial Paper',
    'Certificates of Deposit',
    'Call / Notice Money',
    'Repo'
  ];

  const DAYS_PER_YEAR = 365;

  const RISK_SORT_RANK = {
    'Very Low': 1,
    'Low': 2,
    'Moderate': 3,
    'Higher': 4
  };

  const MONEY_MARKET_UNIVERSE = [
    // A. Treasury Bills (3) — Zero-Coupon Discounted Sovereign Simulation Securities
    {
      id: 'TBR-001',
      name: 'T-Bill 91D',
      category: 'Treasury Bills',
      issuer: 'Sovereign Simulation Treasury (GOI-Sim)',
      issuerProfile: 'Sovereign Treasury',
      maturityDays: 91,
      annualYieldPct: 5.80,
      pricingConvention: 'DISCOUNTED',
      creditRating: 'Sovereign (Sim)',
      riskLevel: 'Very Low',
      riskNote: 'Simulated sovereign short-term discount bill; highest liquidity tier.',
      liquidity: 'Very High',
      collateral: 'Unsecured Sovereign Sovereign-Sim Guarantee',
      minInvestment: 10000,
      availableLiquidity: 10000000,
      withdrawalTerms: 'Zero-coupon bill held to 91D maturity; early market exit not active in this event phase.',
      benchmarkRef: 'RBI-Sim 91D T-Bill Cut-Off',
      description: 'Simulated 91-day zero-coupon sovereign bill issued below face value and redeemed at par at maturity.'
    },
    {
      id: 'TBR-002',
      name: 'T-Bill 182D',
      category: 'Treasury Bills',
      issuer: 'Sovereign Simulation Treasury (GOI-Sim)',
      issuerProfile: 'Sovereign Treasury',
      maturityDays: 182,
      annualYieldPct: 6.00,
      pricingConvention: 'DISCOUNTED',
      creditRating: 'Sovereign (Sim)',
      riskLevel: 'Very Low',
      riskNote: 'Simulated 6-month sovereign discount bill; zero credit default assumption.',
      liquidity: 'Very High',
      collateral: 'Unsecured Sovereign-Sim Guarantee',
      minInvestment: 10000,
      availableLiquidity: 10000000,
      withdrawalTerms: 'Zero-coupon bill held to 182D maturity (~6 simulated months); redeemed at full face value.',
      benchmarkRef: 'RBI-Sim 182D T-Bill Cut-Off',
      description: 'Simulated 182-day sovereign Treasury Bill priced at a discount to face value.'
    },
    {
      id: 'TBR-003',
      name: 'T-Bill 364D',
      category: 'Treasury Bills',
      issuer: 'Sovereign Simulation Treasury (GOI-Sim)',
      issuerProfile: 'Sovereign Treasury',
      maturityDays: 364,
      annualYieldPct: 6.20,
      pricingConvention: 'DISCOUNTED',
      creditRating: 'Sovereign (Sim)',
      riskLevel: 'Very Low',
      riskNote: 'Simulated 1-year sovereign discount bill; longer duration sensitivity if benchmark yields rise.',
      liquidity: 'High',
      collateral: 'Unsecured Sovereign-Sim Guarantee',
      minInvestment: 10000,
      availableLiquidity: 10000000,
      withdrawalTerms: 'Zero-coupon bill held to 364D maturity (~12 simulated months); redeemed at face value.',
      benchmarkRef: 'RBI-Sim 364D T-Bill Cut-Off',
      description: 'Simulated 364-day sovereign discount Treasury Bill for full-event yield lock-in.'
    },

    // B. Commercial Paper (3) — Discounted Unsecured Corporate Borrowing
    {
      id: 'CP-001',
      name: 'Corporate CP',
      category: 'Commercial Paper',
      issuer: 'Apex Conglomerate Sim Ltd',
      issuerProfile: 'Large Corporate',
      maturityDays: 30,
      annualYieldPct: 6.50,
      pricingConvention: 'DISCOUNTED',
      creditRating: 'A1+',
      riskLevel: 'Low',
      riskNote: 'Low simulated credit risk for prime large corporate; unsecured commercial paper.',
      liquidity: 'High',
      collateral: 'Unsecured Corporate Promissory Note (No Collateral)',
      minInvestment: 25000,
      availableLiquidity: 5000000,
      withdrawalTerms: 'Discounted unsecured corporate paper held to 30D maturity; subject to issuer credit events.',
      benchmarkRef: '30D A1+ CP Discount Yield',
      description: 'Simulated 30-day prime large-corporate Commercial Paper issued at a discount to face value.'
    },
    {
      id: 'CP-002',
      name: 'Corporate CP',
      category: 'Commercial Paper',
      issuer: 'Bharati Industrial Holdings Sim',
      issuerProfile: 'Established Corporate',
      maturityDays: 90,
      annualYieldPct: 7.20,
      pricingConvention: 'DISCOUNTED',
      creditRating: 'A1',
      riskLevel: 'Moderate',
      riskNote: 'Moderate credit risk; sensitive to corporate spread widening under stress scenarios.',
      liquidity: 'Moderate',
      collateral: 'Unsecured Corporate Promissory Note (No Collateral)',
      minInvestment: 25000,
      availableLiquidity: 4000000,
      withdrawalTerms: 'Discounted unsecured corporate paper held to 90D maturity; higher yield compensates corporate credit spread.',
      benchmarkRef: '90D A1 CP Discount Yield',
      description: 'Simulated 90-day established-corporate Commercial Paper offering an elevated discount yield.'
    },
    {
      id: 'CP-003',
      name: 'Corporate CP',
      category: 'Commercial Paper',
      issuer: 'Deccan Mobility Finance Sim',
      issuerProfile: 'Mid-sized Corporate',
      maturityDays: 180,
      annualYieldPct: 8.50,
      pricingConvention: 'DISCOUNTED',
      creditRating: 'A2+',
      riskLevel: 'Higher',
      riskNote: 'Higher simulated credit & liquidity risk; A2+ paper is vulnerable during credit freeze shocks.',
      liquidity: 'Moderate-Low',
      collateral: 'Unsecured Mid-Cap Corporate Obligation',
      minInvestment: 25000,
      availableLiquidity: 3000000,
      withdrawalTerms: 'Held to 180D maturity. Higher credit spread reflects default & delayed-repayment exposure in crisis events.',
      benchmarkRef: '180D A2+ High-Yield CP',
      description: 'Simulated 180-day mid-sized corporate Commercial Paper carrying elevated credit spread and yield.'
    },

    // C. Certificates of Deposit (3) — Negotiable Bank Short-Term Instruments (Simple Interest at Maturity)
    {
      id: 'CD-001',
      name: 'Bank CD',
      category: 'Certificates of Deposit',
      issuer: 'National Horizon Bank (Sim)',
      issuerProfile: 'Large Bank',
      maturityDays: 30,
      annualYieldPct: 5.90,
      pricingConvention: 'SIMPLE_INTEREST',
      creditRating: 'A1+ (Bank)',
      riskLevel: 'Low',
      riskNote: 'Low simulated bank counterparty risk backed by large-bank liquidity buffer.',
      liquidity: 'High',
      collateral: 'Senior Bank Deposit Certificate (Sim)',
      minInvestment: 20000,
      availableLiquidity: 7500000,
      withdrawalTerms: 'Simple-interest placement locked for 30D; full principal and interest credited at maturity.',
      benchmarkRef: '1M Large Bank CD Rate',
      description: 'Simulated 30-day Certificate of Deposit issued by a tier-1 scheduled bank paying simple interest at maturity.'
    },
    {
      id: 'CD-002',
      name: 'Bank CD',
      category: 'Certificates of Deposit',
      issuer: 'Metro Commercial Bank (Sim)',
      issuerProfile: 'Established Bank',
      maturityDays: 90,
      annualYieldPct: 6.30,
      pricingConvention: 'SIMPLE_INTEREST',
      creditRating: 'A1+ (Bank)',
      riskLevel: 'Low',
      riskNote: 'Low-to-moderate banking sector exposure over a 90-day horizon.',
      liquidity: 'High',
      collateral: 'Senior Bank Deposit Certificate (Sim)',
      minInvestment: 20000,
      availableLiquidity: 6000000,
      withdrawalTerms: 'Simple-interest bank CD locked to 90D maturity with transparent 365-day return accrual.',
      benchmarkRef: '3M Established Bank CD Rate',
      description: 'Simulated 90-day Certificate of Deposit from an established commercial bank.'
    },
    {
      id: 'CD-003',
      name: 'Bank CD',
      category: 'Certificates of Deposit',
      issuer: 'Sahyadri Regional Bank (Sim)',
      issuerProfile: 'Smaller Bank',
      maturityDays: 180,
      annualYieldPct: 7.00,
      pricingConvention: 'SIMPLE_INTEREST',
      creditRating: 'A1 (Bank)',
      riskLevel: 'Moderate',
      riskNote: 'Moderate counterparty risk; smaller regional bank pays higher yield spread.',
      liquidity: 'Moderate',
      collateral: 'Regional Bank Deposit Certificate (Sim)',
      minInvestment: 20000,
      availableLiquidity: 4000000,
      withdrawalTerms: 'Simple-interest bank CD locked to 180D maturity; subject to banking liquidity stress in crisis scenarios.',
      benchmarkRef: '6M Regional Bank CD Rate',
      description: 'Simulated 180-day Certificate of Deposit from a smaller bank compensating with 7.00% annualised yield.'
    },

    // D. Call / Notice Money (3) — Simplified Short-Term Liquidity Placements
    {
      id: 'CALL-001',
      name: 'Overnight Money',
      category: 'Call / Notice Money',
      issuer: 'Interbank Call Liquidity Desk (Sim)',
      issuerProfile: 'Tier-1 Scheduled Banks (Sim)',
      maturityDays: 1,
      annualYieldPct: 5.50,
      pricingConvention: 'SIMPLE_INTEREST',
      creditRating: 'A1+ (Call)',
      riskLevel: 'Low',
      riskNote: 'Low overnight interbank placement risk; designed for very rapid cash parking.',
      liquidity: 'Very High',
      collateral: 'Unsecured Interbank Overnight Placement (Sim)',
      minInvestment: 5000,
      availableLiquidity: 15000000,
      withdrawalTerms: 'Fixed 1-day maturity. Automatically settles principal + overnight simple interest back to shared INR cash.',
      benchmarkRef: 'Sim Weighted Avg Call Rate (WACR)',
      description: 'Ultra-short 1-day overnight liquidity placement paying simple interest on maturity.'
    },
    {
      id: 'CALL-002',
      name: 'Notice Money',
      category: 'Call / Notice Money',
      issuer: 'Interbank Notice Desk (Sim)',
      issuerProfile: 'Primary Dealers & Banks (Sim)',
      maturityDays: 7,
      annualYieldPct: 5.70,
      pricingConvention: 'SIMPLE_INTEREST',
      creditRating: 'A1+ (Notice)',
      riskLevel: 'Low',
      riskNote: 'Low 7-day notice-money placement risk with scheduled maturity settlement.',
      liquidity: 'High',
      collateral: 'Unsecured Interbank 7D Placement (Sim)',
      minInvestment: 5000,
      availableLiquidity: 12000000,
      withdrawalTerms: 'Fixed 7-day notice term for event simplicity; no premature withdrawal before Day 7 settlement.',
      benchmarkRef: '7D Sim Notice Money Rate',
      description: 'Simulated 7-day interbank Notice Money liquidity placement with fixed maturity settlement.'
    },
    {
      id: 'CALL-003',
      name: 'Notice Money',
      category: 'Call / Notice Money',
      issuer: 'Interbank Notice Desk (Sim)',
      issuerProfile: 'Primary Dealers & Banks (Sim)',
      maturityDays: 14,
      annualYieldPct: 5.90,
      pricingConvention: 'SIMPLE_INTEREST',
      creditRating: 'A1+ (Notice)',
      riskLevel: 'Low',
      riskNote: 'Low 14-day notice-money placement risk with transparent fixed maturity return.',
      liquidity: 'High',
      collateral: 'Unsecured Interbank 14D Placement (Sim)',
      minInvestment: 5000,
      availableLiquidity: 10000000,
      withdrawalTerms: 'Fixed 14-day notice term; auto-credits principal and accrued 365-day simple interest on maturity.',
      benchmarkRef: '14D Sim Notice Money Rate',
      description: 'Simulated 14-day Notice Money liquidity placement bridging overnight cash and 30-day instruments.'
    },

    // E. Repo Instruments (3) — Collateralized Liquidity Agreements
    {
      id: 'REPO-001',
      name: 'Overnight Repo',
      category: 'Repo',
      issuer: 'Tri-Party Clearing Desk (Sim)',
      issuerProfile: 'Cleared Repo Counterparty (Sim)',
      maturityDays: 1,
      annualYieldPct: 5.60,
      pricingConvention: 'SIMPLE_INTEREST',
      creditRating: 'AA+ / Collateralized',
      riskLevel: 'Low',
      riskNote: 'Low, subject to collateral and counterparty assumptions (backed by sovereign T-Bills).',
      liquidity: 'Very High',
      collateral: '105% Sovereign T-Bills & Short G-Sec Basket (Sim)',
      minInvestment: 10000,
      availableLiquidity: 15000000,
      withdrawalTerms: 'Fixed 1-day secured repo; principal + repo return settled back to shared INR cash at maturity.',
      benchmarkRef: 'Sim TREPS Overnight Repo',
      description: 'Collateralized 1-day repurchase agreement backed by simulated sovereign short-term securities.'
    },
    {
      id: 'REPO-002',
      name: '7-Day Repo',
      category: 'Repo',
      issuer: 'Tri-Party Clearing Desk (Sim)',
      issuerProfile: 'Cleared Repo Counterparty (Sim)',
      maturityDays: 7,
      annualYieldPct: 5.80,
      pricingConvention: 'SIMPLE_INTEREST',
      creditRating: 'AA+ / Collateralized',
      riskLevel: 'Low',
      riskNote: 'Low, subject to collateral and counterparty assumptions (tri-party G-Sec collateralized).',
      liquidity: 'High',
      collateral: '105% G-Sec & AAA PSU Bond Haircut Basket (Sim)',
      minInvestment: 10000,
      availableLiquidity: 12000000,
      withdrawalTerms: 'Fixed 7-day secured repo; early unwind disabled in simulation to preserve term cashflow predictability.',
      benchmarkRef: '7D Sim Term Repo Rate',
      description: 'Secured 7-day liquidity placement earning agreed repo rate against a tri-party sovereign collateral basket.'
    },
    {
      id: 'REPO-003',
      name: '14-Day Repo',
      category: 'Repo',
      issuer: 'Tri-Party Clearing Desk (Sim)',
      issuerProfile: 'Cleared Repo Counterparty (Sim)',
      maturityDays: 14,
      annualYieldPct: 6.00,
      pricingConvention: 'SIMPLE_INTEREST',
      creditRating: 'AA+ / Collateralized',
      riskLevel: 'Low',
      riskNote: 'Low, subject to collateral and counterparty assumptions (haircut-protected tri-party collateral).',
      liquidity: 'High',
      collateral: '106% G-Sec & State Development Loan Basket (Sim)',
      minInvestment: 10000,
      availableLiquidity: 10000000,
      withdrawalTerms: 'Fixed 14-day term repo; principal and agreed repo interest settle automatically at maturity.',
      benchmarkRef: '14D Sim Term Repo Rate',
      description: 'Secured 14-day term repurchase agreement backed by simulated government and state debt collateral.'
    }
  ];

  global.MoneyMarketData = {
    MONEY_MARKET_CATEGORIES,
    DAYS_PER_YEAR,
    RISK_SORT_RANK,
    MONEY_MARKET_UNIVERSE
  };
})(typeof window !== 'undefined' ? window : globalThis);

