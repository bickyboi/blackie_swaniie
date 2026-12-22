/**
 * Black Swan Terminal - Educational Company & Sector Research Profiles
 * Static educational profiles for the 20 simulation stocks across 9 sectors.
 * Clearly distinguished from live market research or real analyst recommendations.
 */
(function (global) {
  'use strict';

  const SECTOR_PROFILES = {
    Banking: {
      outlook: 'Sensitive to RBI repo rate cycles, system credit growth, net interest margins (NIM), and retail/corporate asset quality.',
      characteristics: 'High leverage financial intermediaries; core earnings depend on deposit franchise and loan-book credit costs.',
      drivers: ['Credit expansion across retail and MSME segments', 'Low-cost CASA deposit mobilization', 'Digital banking fee income growth'],
      risks: ['Policy rate hikes compressing treasury gains', 'Elevated credit costs or NPA cycles during economic slowdowns', 'Deposit competition pressuring margins'],
      riskClass: 'Moderate-High (Rate & Macro Sensitive)'
    },
    IT: {
      outlook: 'Driven by global enterprise cloud migration, AI transformation pipelines, and US/EU discretionary IT budgets.',
      characteristics: 'Asset-light, high free-cash-flow exporters with operating leverage tied to utilization and currency movements.',
      drivers: ['Enterprise generative AI & cloud modernization deals', 'Multi-year large deal Total Contract Value (TCV)', 'Offshore delivery mix optimization'],
      risks: ['Macro slowdown delaying US/European client spending', 'Pricing pressure and wage inflation', 'Rapid technology disruption requiring reskilling'],
      riskClass: 'Moderate (Global Demand & FX Sensitive)'
    },
    Automobile: {
      outlook: 'Cyclical domestic consumption play sensitive to interest rates, fuel/crude oil prices, and EV transition capex.',
      characteristics: 'Capital-intensive manufacturing with operating leverage tied to monthly wholesale/retail volume trends.',
      drivers: ['SUV and premium passenger vehicle mix shift', 'Electrification and hybrid powertrain launches', 'Rural and urban disposable income recovery'],
      risks: ['Crude oil spikes raising ownership and logistics costs', 'Rate hikes increasing vehicle financing EMIs', 'Raw material (steel/aluminium) inflation'],
      riskClass: 'Moderate-High (Cyclical & Rate Sensitive)'
    },
    Pharma: {
      outlook: 'Defensive healthcare sector anchored by domestic chronic therapies and regulated US/EU specialty generic exports.',
      characteristics: 'R&D-intensive with regulatory compliance gates; relatively insulated from domestic interest rate swings.',
      drivers: ['Specialty and complex generic product approvals', 'Steady domestic chronic care volume growth', 'Patent cliff opportunities in regulated markets'],
      risks: ['Regulatory inspection observations or import alerts', 'US generic price erosion', 'R&D pipeline delays'],
      riskClass: 'Low-Moderate (Defensive / Regulatory)'
    },
    Energy: {
      outlook: 'Directly impacted by global crude oil supply, refining margins, domestic power demand, and clean energy capex.',
      characteristics: 'Scale-driven upstream, refining, and power utilities balancing commodity cyclicality with long-term energy transition.',
      drivers: ['Crude oil price and refining crack spread trends', 'Rising industrial and peak electricity demand', 'Renewable and green hydrogen capacity expansion'],
      risks: ['Sharp crude oil volatility and geopolitical supply shocks', 'Government windfall/tariff policy adjustments', 'High capital expenditure execution cycles'],
      riskClass: 'Moderate-High (Commodity & Geopolitical)'
    },
    FMCG: {
      outlook: 'Defensive consumer staples sector tracking rural wage trends, monsoon patterns, and input commodity inflation.',
      characteristics: 'High return on capital, strong brand distribution moats, and steady cash generation across cycles.',
      drivers: ['Rural volume recovery and premiumization', 'Distribution reach in tier-2/tier-3 markets', 'Gross margin expansion when agri/palm oil inputs soften'],
      risks: ['Sub-normal monsoon hurting rural purchasing power', 'Input cost spikes compressing margins', 'Heightened regional competition'],
      riskClass: 'Low-Moderate (Defensive Staples)'
    },
    Metals: {
      outlook: 'Highly cyclical industrial materials tied to domestic infrastructure capex and global manufacturing/China demand.',
      characteristics: 'Capital-heavy commodity producers whose margins expand rapidly in upcycles and compress during global slowdowns.',
      drivers: ['National infrastructure, rail, and construction spending', 'Global industrial restocking and benchmark metal prices', 'Captive raw material integration'],
      risks: ['Global recession or export dumping pressures', 'Coking coal and energy input inflation', 'High cyclical earnings volatility'],
      riskClass: 'High (Cyclical Commodity)'
    },
    Telecom: {
      outlook: 'Consolidated domestic connectivity market focused on 5G monetization, ARPU expansion, and enterprise fiber.',
      characteristics: 'High upfront spectrum/network capex followed by recurring subscription cash flows and strong operating leverage.',
      drivers: ['Tariff hikes and 4G-to-5G data upgrades lifting ARPU', 'Enterprise connectivity and home broadband growth', 'Deleveraging as capex intensity peaks'],
      risks: ['Regulatory spectrum obligations', 'Intense price competition', 'Elevated network maintenance and upgrade capex'],
      riskClass: 'Moderate (Capex & Tariff Sensitive)'
    },
    Infrastructure: {
      outlook: 'Direct beneficiary of public capital expenditure across transport, power transmission, defense, and urban projects.',
      characteristics: 'Order-book driven engineering, procurement, and construction (EPC) execution over multi-year timelines.',
      drivers: ['Government infrastructure budget allocations', 'Private industrial capex revival', 'Healthy order-book-to-revenue visibility'],
      risks: ['Working capital stretch and execution delays', 'Commodity input cost escalation on fixed-price contracts', 'Higher borrowing costs delaying project awards'],
      riskClass: 'Moderate-High (Capex Cycle Sensitive)'
    }
  };

  const COMPANY_PROFILES = {
    HDFCBANK: {
      industry: 'Private Sector Banking',
      description: 'Simulated profile of a leading private-sector universal bank serving retail, corporate, and wealth management clients.',
      activities: ['Retail & corporate lending', 'CASA deposit banking & payments', 'Treasury & institutional financial services'],
      bullish: ['Strong deposit franchise supporting balance-sheet scale', 'Resilient credit underwriting across cycles', 'Benefits from broad economic and infrastructure credit demand'],
      bearish: ['Margin sensitivity when policy rates shift abruptly', 'Deposit mobilization competition can raise funding costs'],
      opportunities: ['Digital banking cross-sell across retail customers', 'Semi-urban branch expansion'],
      risks: ['RBI repo rate hikes tightening liquidity', 'Systemic credit cycle deterioration']
    },
    ICICIBANK: {
      industry: 'Private Sector Banking',
      description: 'Simulated profile of a diversified private-sector bank with strong corporate, SME, and digital retail banking operations.',
      activities: ['Retail mortgages & personal banking', 'Corporate & SME working capital finance', 'Digital ecosystem & treasury services'],
      bullish: ['Balanced mix of retail and corporate loan growth', 'Strong digital onboarding and fee income traction'],
      bearish: ['Higher sector sensitivity (1.12x) amplifies banking swings', 'Exposure to cyclical corporate credit conditions'],
      opportunities: ['Ecosystem banking for mid-market enterprises', 'Wealth & cross-border remittance flows'],
      risks: ['Interest rate volatility', 'Macroeconomic slowdown affecting asset quality']
    },
    SBIN: {
      industry: 'Public Sector Banking',
      description: 'Simulated profile of India\'s largest public-sector banking institution with nationwide branch reach and sovereign scale.',
      activities: ['Mass-market retail deposits & lending', 'Infrastructure & PSU project finance', 'Rural, agri, and treasury operations'],
      bullish: ['Unmatched low-cost deposit base', 'Direct beneficiary of government infrastructure capex lending'],
      bearish: ['Higher sector beta (1.20x) increases volatility during macro stress', 'Sensitivity to sovereign bond yield movements'],
      opportunities: ['PSU and manufacturing capex financing', 'Digital YONO-style retail monetization'],
      risks: ['Policy rate shocks', 'Cyclical corporate or rural credit stress']
    },
    TCS: {
      industry: 'IT Consulting & Software Services',
      description: 'Simulated profile of a premier global IT services and digital engineering exporter serving Fortune 500 enterprises.',
      activities: ['Enterprise application modernization', 'Cloud, AI & cognitive automation services', 'BFSI, retail, and telecom IT outsourcing'],
      bullish: ['Lower sector sensitivity (0.95x) offers relative stability in IT', 'High-margin enterprise AI & cloud transformation deals'],
      bearish: ['US/EU client budget freezes can slow revenue growth', 'High valuation expectations during tech rallies'],
      opportunities: ['Generative AI platform integration across legacy clients', 'European outsourcing market share gains'],
      risks: ['Global macroeconomic contraction', 'Talent attrition and wage inflation']
    },
    INFY: {
      industry: 'IT Consulting & Digital Services',
      description: 'Simulated profile of a global digital consulting and next-generation AI services leader with broad industry verticals.',
      activities: ['AI-first enterprise platforms', 'Cloud migration & cybersecurity', 'Core banking & enterprise ERP consulting'],
      bullish: ['Strong responsiveness to enterprise AI breakthroughs', 'Healthy discretionary digital pipeline'],
      bearish: ['Slightly higher volatility (1.08x) during tech pullbacks', 'Exposure to discretionary consulting cycles'],
      opportunities: ['Large vendor consolidation deals', 'Automated software delivery productivity'],
      risks: ['Prolonged client decision cycles', 'Cross-currency headwinds']
    },
    WIPRO: {
      industry: 'IT Services & Business Process',
      description: 'Simulated profile of an established IT services, cloud infrastructure, and engineering transformation provider.',
      activities: ['Cloud & infrastructure management', 'Digital engineering & BPO services', 'Enterprise cybersecurity consulting'],
      bullish: ['Operating leverage upside when IT spending accelerates', 'Turnaround potential in large enterprise accounts'],
      bearish: ['Highest IT sector sensitivity (1.15x) amplifies drawdowns', 'Historically slower top-line momentum vs peers'],
      opportunities: ['AI-led managed services contracts', 'Cost-takeout transformation deals'],
      risks: ['Competitive pricing pressure', 'Execution lag in consulting segments']
    },
    MARUTI: {
      industry: 'Passenger Vehicles',
      description: 'Simulated profile of India\'s largest passenger vehicle manufacturer with deep domestic dealership and service coverage.',
      activities: ['Hatchback, sedan & SUV manufacturing', 'CNG & hybrid powertrain vehicles', 'Domestic & export automotive sales'],
      bullish: ['Defensive auto leader (0.92x sensitivity) with strong market share', 'Growing SUV and hybrid product mix'],
      bearish: ['Sensitive to crude oil price spikes and RBI rate hikes', 'Entry-level demand can soften during inflation'],
      opportunities: ['EV and hybrid model rollout', 'Rural penetration recovery'],
      risks: ['Rising steel/aluminium input costs', 'Higher auto loan interest rates']
    },
    'M&M': {
      industry: 'Automobiles & Farm Equipment',
      description: 'Simulated profile of a diversified SUV manufacturer and leading agricultural tractor producer.',
      activities: ['Utility vehicles & SUVs', 'Agricultural tractors & farm machinery', 'Electric SUV development'],
      bullish: ['Dual growth engines across urban SUVs and rural tractors', 'Strong brand equity in utility vehicles'],
      bearish: ['Exposed to both monsoon/rural cycles and urban rate cycles', 'Supply chain component bottlenecks'],
      opportunities: ['Born-electric SUV portfolio expansion', 'Farm mechanization growth'],
      risks: ['Crude oil surge hurting auto sentiment', 'Adverse monsoon impacting tractor demand']
    },
    TATAMOTORS: {
      industry: 'Commercial, Passenger & EV Autos',
      description: 'Simulated profile of an integrated automotive group spanning domestic EVs, commercial trucks, and global luxury vehicles.',
      activities: ['Domestic passenger & electric vehicles', 'Commercial freight trucks & buses', 'Global luxury automotive segment'],
      bullish: ['High growth torque during auto/EV upcycles', 'Strong commercial vehicle linkage to infrastructure capex'],
      bearish: ['Highest auto sector sensitivity (1.22x) drives sharp swings', 'Global luxury demand sensitivity'],
      opportunities: ['Domestic EV leadership expansion', 'Deleveraging and margin improvement'],
      risks: ['Crude oil spikes and interest rate hikes', 'Global tariff or demand shocks']
    },
    SUNPHARMA: {
      industry: 'Specialty & Generic Pharmaceuticals',
      description: 'Simulated profile of a leading specialty pharmaceutical company with strong domestic chronic care and global specialty franchises.',
      activities: ['Global specialty dermatology & oncology', 'Domestic branded chronic formulations', 'Active pharmaceutical ingredients (APIs)'],
      bullish: ['Benefits directly from major regulatory drug approvals', 'Defensive earnings resilience during market turbulence'],
      bearish: ['Regulatory compliance scrutiny at export plants', 'Higher R&D outlays for specialty pipeline'],
      opportunities: ['New specialty molecule launches', 'Expanding global market access'],
      risks: ['USFDA or regulatory delays', 'Patent litigation outcomes']
    },
    CIPLA: {
      industry: 'Pharmaceuticals & Respiratory Care',
      description: 'Simulated profile of a globally recognized pharmaceutical maker specializing in respiratory, chronic, and complex generic therapies.',
      activities: ['Respiratory inhalation products', 'Domestic branded prescriptions', 'US & emerging-market complex generics'],
      bullish: ['Strong positioning in complex respiratory approvals', 'Low-debt defensive healthcare profile'],
      bearish: ['Pricing pressure in standard US generics', 'Supply chain concentration risk'],
      opportunities: ['Complex peptide and inhaler launches', 'Consumer wellness brand expansion'],
      risks: ['Regulatory inspection setbacks', 'API raw material cost swings']
    },
    RELIANCE: {
      industry: 'Integrated Energy, Refining & Conglomerate',
      description: 'Simulated profile of a diversified energy-to-retail conglomerate spanning oil-to-chemicals, clean energy, and digital platforms.',
      activities: ['Oil-to-chemicals (O2C) & refining', 'Clean solar & green hydrogen investments', 'Consumer digital & retail ecosystems'],
      bullish: ['Heavyweight index constituent across NIFTY & SENSEX (11%)', 'Diversified cash flows cushion pure upstream oil volatility'],
      bearish: ['Large capex cycles across new energy businesses', 'Refining margin sensitivity to global demand'],
      opportunities: ['New energy gigafactory scale-up', 'Digital & retail monetization'],
      risks: ['Global crude supply shocks', 'Global trade slowdown compressing petrochemical spreads']
    },
    ONGC: {
      industry: 'Upstream Oil & Gas Exploration',
      description: 'Simulated profile of a premier upstream hydrocarbon exploration and production enterprise.',
      activities: ['Domestic & offshore crude oil production', 'Natural gas exploration', 'Upstream energy asset development'],
      bullish: ['Direct beneficiary of rising global crude oil prices', 'Highest energy sector sensitivity (1.25x) in supply-squeeze rallies'],
      bearish: ['Sharp downside if global crude prices retreat', 'Mature field production decline challenges'],
      opportunities: ['Deepwater gas discoveries', 'Energy security investments'],
      risks: ['Crude price collapse', 'Regulatory price caps or windfall levies']
    },
    NTPC: {
      industry: 'Power Generation & Utilities',
      description: 'Simulated profile of India\'s largest integrated power utility transitioning rapidly toward utility-scale solar and renewables.',
      activities: ['Baseload thermal power generation', 'Utility-scale solar & wind expansion', 'Long-term regulated power purchase agreements'],
      bullish: ['Lowest energy sensitivity (0.85x) offers defensive stability', 'Regulated return framework shields cash flows'],
      bearish: ['Slower upside during aggressive bull markets', 'Coal supply & grid transition execution'],
      opportunities: ['Renewable energy capacity scaling', 'Energy storage & green power contracts'],
      risks: ['Fuel supply disruptions', 'Power distribution company payment delays']
    },
    HINDUNILVR: {
      industry: 'Personal Care & Consumer Staples',
      description: 'Simulated profile of a flagship fast-moving consumer goods company with household penetration across beauty, home, and nutrition.',
      activities: ['Home & personal care brands', 'Packaged foods & refreshments', 'Nationwide urban & rural distribution'],
      bullish: ['Defensive low-beta (0.90x) anchor during equity market stress', 'Strong pricing power and brand loyalty'],
      bearish: ['Modest volume growth when rural demand softens', 'Premium valuation multiples'],
      opportunities: ['Premium skincare & beauty expansion', 'Rural consumption recovery'],
      risks: ['Palm oil & packaging inflation', 'Aggressive regional competition']
    },
    ITC: {
      industry: 'Diversified FMCG, Agri & Paperboards',
      description: 'Simulated profile of a cash-generative consumer conglomerate across FMCG foods, hotels/hospitality, agri-business, and packaging.',
      activities: ['Branded packaged foods & staples', 'Agri-business & leaf tobacco', 'Paperboards & sustainable packaging'],
      bullish: ['Expanding FMCG foods margin profile', 'Strong dividend & free cash flow cushion'],
      bearish: ['Regulatory taxation sensitivity on legacy segments', 'Agri-commodity volatility'],
      opportunities: ['Scaling consumer food brands', 'Sustainable packaging demand'],
      risks: ['Excise/tax policy changes', 'Rural demand slowdown']
    },
    TATASTEEL: {
      industry: 'Integrated Steel & Metallurgy',
      description: 'Simulated profile of a global integrated steel producer with captive iron ore resources serving auto, infra, and construction.',
      activities: ['Flat & long steel manufacturing', 'Captive iron ore mining', 'Automotive & infrastructure steel supply'],
      bullish: ['High operating leverage to national infrastructure capex', 'Captive domestic raw material cost advantage'],
      bearish: ['High cyclicality (1.15x Metals sensitivity)', 'Global steel price swings and import pressure'],
      opportunities: ['Domestic capacity expansion for infra demand', 'Low-carbon steel transition'],
      risks: ['Global industrial slowdown', 'Coking coal price spikes']
    },
    HINDALCO: {
      industry: 'Aluminium, Copper & Value-Added Metals',
      description: 'Simulated profile of an integrated aluminium and copper producer supplying downstream packaging, EVs, and power transmission.',
      activities: ['Primary aluminium smelting', 'Downstream rolled & extruded metals', 'Copper refining & industrial rods'],
      bullish: ['Benefits from EV lightweighting, renewables, and grid capex', 'Balanced upstream and downstream conversion earnings'],
      bearish: ['Sensitive to global LME aluminium price movements', 'Energy-intensive smelting cost structure'],
      opportunities: ['Beverage can & EV battery enclosure demand', 'Power grid copper expansion'],
      risks: ['Global commodity downturn', 'Energy & alumina cost spikes']
    },
    BHARTIARTL: {
      industry: 'Telecommunications & Digital Connectivity',
      description: 'Simulated profile of a leading integrated telecom operator providing 4G/5G mobile, enterprise fiber, and home broadband.',
      activities: ['Mobile wireless 4G/5G services', 'Enterprise cloud & fiber connectivity', 'Home broadband & digital payments'],
      bullish: ['Strong ARPU improvement trend in consolidated market', 'Resilient recurring subscription cash flows'],
      bearish: ['High ongoing spectrum & 5G network capex', 'Sensitivity to tariff regulation'],
      opportunities: ['5G enterprise & data center connectivity', 'Postpaid & broadband subscriber upgrades'],
      risks: ['Competitive tariff disruption', 'Elevated debt servicing if rates rise']
    },
    LT: {
      industry: 'Engineering, Construction & Infrastructure',
      description: 'Simulated profile of a premier EPC infrastructure, defense engineering, and heavy industrial technology conglomerate.',
      activities: ['Transport, rail & metro EPC construction', 'Power transmission & renewable grids', 'Heavy engineering & defense systems'],
      bullish: ['Flagship beneficiary of government infrastructure capex', 'Multi-year order book visibility'],
      bearish: ['Working capital intensity and project execution timelines', 'Sensitivity to interest rates and steel/cement costs'],
      opportunities: ['National highway, rail & green grid tenders', 'International Middle East & energy EPC orders'],
      risks: ['Raw material cost spikes', 'Project approval or execution delays']
    }
  };

  function getStockResearch(ticker) {
    const stock = global.MarketState ? global.MarketState.getStock(ticker) : null;
    if (!stock) return null;
    const sectorProf = SECTOR_PROFILES[stock.sector] || {};
    const compProf = COMPANY_PROFILES[stock.ticker] || {};
    return {
      ticker: stock.ticker,
      name: stock.name,
      sector: stock.sector,
      industry: compProf.industry || stock.sector,
      description: compProf.description || `Simulated equity profile for ${stock.name} in the ${stock.sector} sector.`,
      activities: compProf.activities || [],
      sectorOutlook: sectorProf.outlook || '',
      businessCharacteristics: sectorProf.characteristics || '',
      growthDrivers: sectorProf.drivers || [],
      majorRisks: sectorProf.risks || [],
      riskClassification: sectorProf.riskClass || 'Moderate',
      sectorSensitivity: stock.sectorSensitivity,
      bullishFactors: compProf.bullish || [],
      bearishFactors: compProf.bearish || [],
      opportunities: compProf.opportunities || [],
      risks: compProf.risks || []
    };
  }

  global.StockResearchData = {
    SECTOR_PROFILES,
    COMPANY_PROFILES,
    getStockResearch
  };
})(typeof window !== 'undefined' ? window : globalThis);

