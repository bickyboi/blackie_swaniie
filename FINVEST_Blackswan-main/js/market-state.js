/**
 * Black Swan Terminal - Centralized Market & Participant State Store
 * Single source of truth for prices, price history, indices, news,
 * market status, orders, transactions, and portfolio state.
 */
(function (global) {
  'use strict';

  const { round2 } = global.MarketUtils;

  // Deterministic PRNG so all participants start with identical initial prices & history
  function createSeededRng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashTicker(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function buildInitialHistory(stock, count, intervalMs, nowMs) {
    const rng = createSeededRng(hashTicker(stock.ticker) ^ 0x51A7BEEF);
    const candles = [];
    // Walk backwards/forwards deterministically so the final candle closes near openingPrice
    const rawSteps = [];
    for (let i = 0; i < count; i++) {
      rawSteps.push((rng() - 0.49) * 0.0045);
    }
    // Start slightly below/above openingPrice so path arrives cleanly at openingPrice
    const netFactor = rawSteps.reduce((acc, r) => acc * (1 + r), 1);
    let price = round2(stock.openingPrice / (netFactor || 1));

    for (let i = 0; i < count; i++) {
      const open = price;
      const isLast = i === count - 1;
      const close = isLast
        ? stock.openingPrice
        : Math.max(0.01, round2(open * (1 + rawSteps[i])));
      const wickUp = Math.abs(rng() * 0.0022 * open);
      const wickDown = Math.abs(rng() * 0.0022 * open);
      const high = round2(Math.max(open, close) + wickUp);
      const low = Math.max(0.01, round2(Math.min(open, close) - wickDown));
      const volume = Math.floor((stock.baseVolume / count) * (0.65 + rng() * 0.85));
      const time = nowMs - (count - i) * intervalMs;

      candles.push({
        time,
        open,
        high,
        low,
        close,
        volume,
        eventId: null
      });
      price = close;
    }
    return candles;
  }

  const subscribers = new Set();

  function createInitialState() {
    const {
      SIMULATION_CONFIG,
      STOCK_UNIVERSE,
      COMMODITY_UNIVERSE,
      PRE_BLACK_SWAN_NEWS
    } = global.MarketData;
    const RealEstateData = global.RealEstateData || {};
    const PROPERTY_UNIVERSE = RealEstateData.PROPERTY_UNIVERSE || [];
    const REIT_UNIVERSE = RealEstateData.REIT_UNIVERSE || [];
    const FixedIncomeData = global.FixedIncomeData || {};
    const FixedIncomeMath = global.FixedIncomeMath || null;
    const BOND_UNIVERSE = FixedIncomeData.BOND_UNIVERSE || [];
    const DEFAULT_YIELD_CURVE = FixedIncomeData.DEFAULT_YIELD_CURVE || {
      benchmarkRepoPct: 6.50,
      gsecShortPct: 6.35,
      gsecMidPct: 6.95,
      gsecLongPct: 7.35,
      spreadByRatingBps: {}
    };
    const FD_PROVIDERS = FixedIncomeData.FD_PROVIDERS || [];
    const ForexData = global.ForexData || {};
    const FOREX_PAIRS = ForexData.FOREX_PAIRS || [];
    const ECONOMIC_CALENDAR_TEMPLATE = ForexData.ECONOMIC_CALENDAR_TEMPLATE || [];
    const FOREX_NEWS_TEMPLATES = ForexData.FOREX_NEWS_TEMPLATES || [];
    const MoneyMarketData = global.MoneyMarketData || {};
    const MONEY_MARKET_UNIVERSE = MoneyMarketData.MONEY_MARKET_UNIVERSE || [];
    const MutualFundsData = global.MutualFundsData || {};
    const MUTUAL_FUND_UNIVERSE = MutualFundsData.MUTUAL_FUND_UNIVERSE || [];
    const INTERNATIONAL_BENCHMARKS = MutualFundsData.INTERNATIONAL_BENCHMARKS || {};
    const EtfData = global.EtfData || {};
    const ETF_UNIVERSE = EtfData.ETF_UNIVERSE || [];
    const CryptoData = global.CryptoData || {};
    const CRYPTO_UNIVERSE = CryptoData.CRYPTO_UNIVERSE || [];

    const nowMs = Date.now();
    const stocks = {};
    const stockOrder = [];
    const commodities = {};
    const commodityOrder = [];
    const properties = {};
    const propertyOrder = [];
    const reits = {};
    const reitOrder = [];
    const bonds = {};
    const bondOrder = [];
    const forex = {};
    const forexOrder = [];
    const moneyMarket = {};
    const moneyMarketOrder = [];
    const mutualFunds = {};
    const mutualFundOrder = [];
    const etfs = {};
    const etfOrder = [];
    const crypto = {};
    const cryptoOrder = [];

    STOCK_UNIVERSE.forEach((meta) => {
      const history = buildInitialHistory(meta, 90, 2 * 60 * 1000, nowMs);
      let dayHigh = meta.openingPrice;
      let dayLow = meta.openingPrice;
      // Track intraday high/low over the recent opening window (last 15 candles)
      const recentWindow = history.slice(-15);
      recentWindow.forEach((c) => {
        if (c.high > dayHigh) dayHigh = c.high;
        if (c.low < dayLow) dayLow = c.low;
      });

      const openingPrice = round2(meta.openingPrice);
      const previousClose = openingPrice;
      const currentPrice = openingPrice;
      const marketCap = round2(currentPrice * meta.sharesCr); // in ₹ Crores

      stocks[meta.ticker] = {
        id: `EQ-${meta.ticker}`,
        assetType: 'EQUITY',
        ticker: meta.ticker,
        name: meta.name,
        sector: meta.sector,
        openingPrice,
        previousClose,
        currentPrice,
        dayHigh: round2(dayHigh),
        dayLow: round2(dayLow),
        volume: meta.baseVolume,
        sharesCr: meta.sharesCr,
        marketCap,
        absChange: 0,
        pctChange: 0,
        lastTickReturn: 0,
        sectorSensitivity: meta.sectorSensitivity,
        niftyWeight: meta.niftyWeight,
        sensexWeight: meta.sensexWeight,
        history
      };
      stockOrder.push(meta.ticker);
    });

    (COMMODITY_UNIVERSE || []).forEach((meta) => {
      const history = buildInitialHistory({ ...meta, ticker: meta.symbol }, 90, 2 * 60 * 1000, nowMs);
      let dayHigh = meta.openingPrice;
      let dayLow = meta.openingPrice;
      const recentWindow = history.slice(-15);
      recentWindow.forEach((c) => {
        if (c.high > dayHigh) dayHigh = c.high;
        if (c.low < dayLow) dayLow = c.low;
      });

      const openingPrice = round2(meta.openingPrice);
      commodities[meta.symbol] = {
        id: meta.id,
        assetType: 'COMMODITY',
        ticker: meta.symbol,
        symbol: meta.symbol,
        name: meta.name,
        category: meta.category,
        unit: meta.unit,
        unitLower: meta.unitLower,
        openingPrice,
        previousClose: openingPrice,
        currentPrice: openingPrice,
        dayHigh: round2(dayHigh),
        dayLow: round2(dayLow),
        volume: meta.baseVolume,
        absChange: 0,
        pctChange: 0,
        lastTickReturn: 0,
        volatilityLabel: meta.volatilityLabel,
        volatilityScore: meta.volatilityScore,
        volatilityFactor: meta.volatilityFactor,
        categorySensitivity: meta.categorySensitivity,
        baseSensitivity: meta.baseSensitivity,
        drivers: [...meta.drivers],
        history
      };
      commodityOrder.push(meta.symbol);
    });

    PROPERTY_UNIVERSE.forEach((meta) => {
      const history = buildInitialHistory(
        { ...meta, ticker: meta.id, baseVolume: Math.round((meta.totalAreaSqFt || 15000) * 0.18) },
        90,
        2 * 60 * 1000,
        nowMs
      );
      let dayHigh = meta.openingPrice;
      let dayLow = meta.openingPrice;
      history.slice(-15).forEach((c) => {
        if (c.high > dayHigh) dayHigh = c.high;
        if (c.low < dayLow) dayLow = c.low;
      });
      const openingPrice = round2(meta.openingPrice);
      const grossAnnualRent = meta.monthlyRentPerSqFt * meta.occupancyRate * 12;
      const netAnnualRent = Math.max(0, (meta.monthlyRentPerSqFt * meta.occupancyRate - (meta.maintenancePerSqFt || 0)) * 12);
      properties[meta.id] = {
        id: meta.id,
        assetType: 'PROPERTY',
        ticker: meta.id,
        symbol: meta.id,
        name: meta.name,
        shortName: meta.shortName || meta.name,
        city: meta.city,
        locality: meta.locality,
        district: meta.district,
        region: meta.region,
        category: meta.category,
        lat: meta.lat,
        lng: meta.lng,
        unit: meta.unit || 'sq. ft.',
        unitLower: meta.unitLower || 'sq. ft.',
        quantityIncrement: meta.quantityIncrement || 1,
        openingPrice,
        previousClose: openingPrice,
        currentPrice: openingPrice,
        dayHigh: round2(dayHigh),
        dayLow: round2(dayLow),
        volume: Math.round((meta.totalAreaSqFt || 15000) * 0.25),
        absChange: 0,
        pctChange: 0,
        lastTickReturn: 0,
        monthlyRentPerSqFt: meta.monthlyRentPerSqFt,
        occupancyRate: meta.occupancyRate,
        maintenancePerSqFt: meta.maintenancePerSqFt,
        grossYieldPct: openingPrice > 0 ? round2((grossAnnualRent / openingPrice) * 100) : 0,
        netYieldPct: openingPrice > 0 ? round2((netAnnualRent / openingPrice) * 100) : 0,
        totalAreaSqFt: meta.totalAreaSqFt,
        availableAreaSqFt: meta.availableAreaSqFt,
        liquidity: meta.liquidity || 'Medium',
        volatility: meta.volatility || 0.005,
        yearBuilt: meta.yearBuilt || 2021,
        developer: meta.developer || '',
        tenantType: meta.tenantType || '',
        highlights: [...(meta.highlights || [])],
        growthDrivers: [...(meta.growthDrivers || [])],
        riskFactors: [...(meta.riskFactors || [])],
        imageSvg: meta.imageSvg || '',
        frozen: false,
        history
      };
      propertyOrder.push(meta.id);
    });

    REIT_UNIVERSE.forEach((meta) => {
      const history = buildInitialHistory(
        { ...meta, ticker: meta.id, baseVolume: 18000 },
        90,
        2 * 60 * 1000,
        nowMs
      );
      let dayHigh = meta.openingPrice;
      let dayLow = meta.openingPrice;
      history.slice(-15).forEach((c) => {
        if (c.high > dayHigh) dayHigh = c.high;
        if (c.low < dayLow) dayLow = c.low;
      });
      const openingPrice = round2(meta.openingPrice);
      const navHistory = history.slice(-30).map((c) => ({
        time: c.time,
        nav: round2(c.close * 0.996),
        price: c.close,
        premiumPct: 0.4
      }));
      reits[meta.id] = {
        id: meta.id,
        assetType: 'REIT',
        ticker: meta.id,
        symbol: meta.id,
        name: meta.name,
        shortName: meta.shortName || meta.name,
        reitCategory: meta.reitCategory,
        category: meta.reitCategory,
        unit: meta.unit || 'Units',
        unitLower: meta.unitLower || 'units',
        quantityIncrement: meta.quantityIncrement || 1,
        availableUnits: meta.availableUnits || 250000,
        openingPrice,
        openingNav: meta.openingNav || openingPrice,
        nav: meta.openingNav || openingPrice,
        premiumDiscountPct: 0,
        previousClose: openingPrice,
        currentPrice: openingPrice,
        dayHigh: round2(dayHigh),
        dayLow: round2(dayLow),
        volume: 14500,
        absChange: 0,
        pctChange: 0,
        lastTickReturn: 0,
        distributionYieldAnnual: meta.distributionYieldAnnual || 0.07,
        distributionPerUnitPerPeriod: meta.distributionPerUnitPerPeriod || 0.85,
        occupancyRate: meta.occupancyRate || 0.93,
        managementFeePct: meta.managementFeePct || 0.45,
        debtRatioPct: meta.debtRatioPct || 25,
        liquidity: meta.liquidity || 'High',
        volatility: meta.volatility || 0.0042,
        holdingsComposition: (meta.holdingsComposition || []).map((h) => ({ ...h })),
        description: meta.description || '',
        strategy: meta.strategy || '',
        imageSvg: meta.imageSvg || '',
        frozen: false,
        history,
        navHistory
      };
      reitOrder.push(meta.id);
    });

    BOND_UNIVERSE.forEach((meta) => {
      const openingPrice = round2(meta.openingPrice || 1000);
      const history = buildInitialHistory(
        { ...meta, ticker: meta.id, openingPrice, baseVolume: meta.baseVolume || 12000 },
        90,
        2 * 60 * 1000,
        nowMs
      );
      let dayHigh = openingPrice;
      let dayLow = openingPrice;
      history.slice(-15).forEach((c) => {
        if (c.high > dayHigh) dayHigh = c.high;
        if (c.low < dayLow) dayLow = c.low;
      });
      const ytm = FixedIncomeMath
        ? FixedIncomeMath.solveBondYTM({ ...meta, currentPrice: openingPrice }, openingPrice, meta.maturityYears)
        : 7.00;
      const curYield = FixedIncomeMath
        ? FixedIncomeMath.getCurrentYieldPct(meta.faceValue, meta.couponRate, openingPrice, meta.isZeroCoupon)
        : meta.couponRate;
      const risk = FixedIncomeMath
        ? FixedIncomeMath.calculateDurationAndConvexity({ ...meta, currentPrice: openingPrice }, openingPrice, ytm)
        : { macaulayDuration: meta.maturityYears * 0.85, modifiedDuration: meta.maturityYears * 0.8, convexity: 12 };

      bonds[meta.id] = {
        id: meta.id,
        assetType: 'BOND',
        ticker: meta.id,
        symbol: meta.id,
        name: meta.name,
        issuer: meta.issuer,
        category: meta.category,
        rating: meta.rating,
        liquidity: meta.liquidity,
        structure: meta.structure,
        energySector: Boolean(meta.energySector),
        isFloating: Boolean(meta.isFloating),
        floatingSpreadBps: meta.floatingSpreadBps || 0,
        isZeroCoupon: Boolean(meta.isZeroCoupon),
        isCallable: Boolean(meta.isCallable),
        isPerpetual: Boolean(meta.isPerpetual),
        callYears: meta.callYears || null,
        callMonth: meta.callYears ? meta.callYears * 12 : null,
        paymentFrequency: meta.paymentFrequency,
        faceValue: meta.faceValue || 1000,
        couponRate: meta.couponRate,
        annualCoupon: FixedIncomeMath ? FixedIncomeMath.getAnnualCoupon(meta.faceValue, meta.couponRate, meta.isZeroCoupon) : 0,
        semiAnnualCoupon: FixedIncomeMath ? FixedIncomeMath.getSemiAnnualCoupon(meta.faceValue, meta.couponRate, meta.isZeroCoupon) : 0,
        maturityYears: meta.maturityYears,
        remainingYears: meta.maturityYears,
        maturityMonth: meta.maturityYears * 12,
        maturityLabel: meta.maturityLabel,
        nextCouponMonth: meta.isZeroCoupon ? null : 6,
        benchmarkBucket: meta.benchmarkBucket,
        baseSpreadBps: meta.baseSpreadBps || 0,
        creditSpreadBps: meta.baseSpreadBps || 0,
        idiosyncraticBps: 0,
        unit: 'Units',
        unitLower: 'units',
        availableUnits: meta.availableUnits || 50000,
        baseVolume: meta.baseVolume || 12000,
        openingPrice,
        previousClose: openingPrice,
        currentPrice: openingPrice,
        dayHigh: round2(dayHigh),
        dayLow: round2(dayLow),
        volume: meta.baseVolume || 12000,
        absChange: 0,
        pctChange: 0,
        lastTickReturn: 0,
        ytmPct: ytm,
        currentYieldPct: curYield,
        macaulayDuration: risk.macaulayDuration,
        modifiedDuration: risk.modifiedDuration,
        convexity: risk.convexity,
        volatility: meta.volatility || 0.004,
        frozen: false,
        matured: false,
        called: false,
        defaulted: false,
        recoveryValue: null,
        simulationNotice: meta.simulationNotice || '',
        history,
        yieldHistory: history.slice(-30).map((c) => ({
          time: c.time,
          price: c.close,
          ytmPct: FixedIncomeMath ? FixedIncomeMath.solveBondYTM(meta, c.close, meta.maturityYears) : ytm
        }))
      };
      bondOrder.push(meta.id);
    });

    function roundFx(val, dec) {
      const f = Math.pow(10, dec || 4);
      return Math.round((Number(val) + Number.EPSILON) * f) / f;
    }

    function buildFxAnchorHistory(meta, count, intervalMs, baseNowMs) {
      const rng = createSeededRng(hashTicker(meta.id) ^ 0xF02E5100);
      const candles = [];
      const rawSteps = [];
      for (let i = 0; i < count; i++) {
        rawSteps.push((rng() - 0.5) * 0.0028);
      }
      const netFactor = rawSteps.reduce((acc, r) => acc * (1 + r), 1);
      let p = meta.openingPrice / (netFactor || 1);
      for (let i = 0; i < count; i++) {
        const open = roundFx(p, meta.decimals || 4);
        const isLast = i === count - 1;
        const close = isLast ? meta.openingPrice : roundFx(open * (1 + rawSteps[i]), meta.decimals || 4);
        const wick = Math.abs(rng() * 0.0012 * open);
        candles.push({
          time: baseNowMs - (count - i) * intervalMs,
          open,
          high: roundFx(Math.max(open, close) + wick, meta.decimals || 4),
          low: Math.max(0.0001, roundFx(Math.min(open, close) - wick, meta.decimals || 4)),
          close,
          volume: Math.floor(8000 + rng() * 14000),
          eventId: null
        });
        p = close;
      }
      return candles;
    }

    // 1) Initialize the 4 INR anchor pairs first
    FOREX_PAIRS.filter((m) => !m.isCrossPair).forEach((meta) => {
      const history = buildFxAnchorHistory(meta, 90, 2 * 60 * 1000, nowMs);
      let dayHigh = meta.openingPrice;
      let dayLow = meta.openingPrice;
      history.slice(-15).forEach((c) => {
        if (c.high > dayHigh) dayHigh = c.high;
        if (c.low < dayLow) dayLow = c.low;
      });
      const halfSpr = meta.openingPrice * ((meta.baseSpreadBps || 8) / 20000);
      forex[meta.id] = {
        ...meta,
        assetType: 'FOREX',
        previousClose: meta.openingPrice,
        currentPrice: meta.openingPrice,
        bidPrice: roundFx(meta.openingPrice - halfSpr, meta.decimals),
        askPrice: roundFx(meta.openingPrice + halfSpr, meta.decimals),
        spread: roundFx(halfSpr * 2, meta.decimals),
        dayHigh: roundFx(dayHigh, meta.decimals),
        dayLow: roundFx(dayLow, meta.decimals),
        volume: 145000,
        absChange: 0,
        pctChange: 0,
        lastTickReturn: 0,
        frozen: false,
        history
      };
      forexOrder.push(meta.id);
    });

    // 2) Derive the 3 Cross Pairs strictly from INR Anchor Histories (Zero Triangular Arbitrage)
    FOREX_PAIRS.filter((m) => m.isCrossPair).forEach((meta) => {
      const usdInr = forex['USD/INR'];
      const eurInr = forex['EUR/INR'];
      const gbpInr = forex['GBP/INR'];
      const jpyInr = forex['JPY/INR'];
      const anchorLen = (usdInr && usdInr.history.length) || 90;
      const history = [];

      function calcCross(idx) {
        const u = usdInr.history[idx];
        const e = eurInr.history[idx];
        const g = gbpInr.history[idx];
        const j = jpyInr.history[idx];
        if (meta.id === 'EUR/USD') return { open: e.open / u.open, close: e.close / u.close };
        if (meta.id === 'GBP/USD') return { open: g.open / u.open, close: g.close / u.close };
        return { open: u.open / j.open, close: u.close / j.close }; // USD/JPY
      }

      for (let i = 0; i < anchorLen; i++) {
        const { open, close } = calcCross(i);
        const oR = roundFx(open, meta.decimals);
        const cR = i === anchorLen - 1 ? meta.openingPrice : roundFx(close, meta.decimals);
        const w = Math.abs(cR - oR) * 0.3 + cR * 0.0004;
        history.push({
          time: usdInr.history[i].time,
          open: oR,
          high: roundFx(Math.max(oR, cR) + w, meta.decimals),
          low: Math.max(0.0001, roundFx(Math.min(oR, cR) - w, meta.decimals)),
          close: cR,
          volume: 95000,
          eventId: null
        });
      }

      let dayHigh = meta.openingPrice;
      let dayLow = meta.openingPrice;
      history.slice(-15).forEach((c) => {
        if (c.high > dayHigh) dayHigh = c.high;
        if (c.low < dayLow) dayLow = c.low;
      });
      const halfSpr = meta.openingPrice * ((meta.baseSpreadBps || 8) / 20000);
      forex[meta.id] = {
        ...meta,
        assetType: 'FOREX',
        previousClose: meta.openingPrice,
        currentPrice: meta.openingPrice,
        bidPrice: roundFx(meta.openingPrice - halfSpr, meta.decimals),
        askPrice: roundFx(meta.openingPrice + halfSpr, meta.decimals),
        spread: roundFx(halfSpr * 2, meta.decimals),
        dayHigh: roundFx(dayHigh, meta.decimals),
        dayLow: roundFx(dayLow, meta.decimals),
        volume: 110000,
        absChange: 0,
        pctChange: 0,
        lastTickReturn: 0,
        frozen: false,
        history
      };
      forexOrder.push(meta.id);
    });

    // Seed initial opening Forex news items
    const openingFxNews = FOREX_NEWS_TEMPLATES.filter((n) => n.triggerOnTick === 0).map((n) => ({
      ...n,
      timestamp: nowMs - 10 * 60 * 1000,
      applied: true
    }));
    const appliedFxNewsIds = {};
    openingFxNews.forEach((n) => {
      appliedFxNewsIds[n.id] = true;
    });

    function round4Mm(n) {
      return Math.round((Number(n) + Number.EPSILON) * 10000) / 10000;
    }

    MONEY_MARKET_UNIVERSE.forEach((meta) => {
      const rate = Number(meta.annualYieldPct || 0) / 100;
      const days = Math.max(1, Number(meta.maturityDays || 1));
      const factor = 1 + (rate * days) / 365;
      const isDisc = meta.pricingConvention === 'DISCOUNTED';
      const unitPurchasePrice = isDisc ? round4Mm(100 / factor) : 100;
      const unitReturn = isDisc ? round4Mm(100 - unitPurchasePrice) : round4Mm(100 * rate * (days / 365));
      const unitMaturityValue = isDisc ? 100 : round4Mm(100 + unitReturn);

      const rng = createSeededRng(hashTicker(meta.id) ^ 0x6D6D3135);
      const history = [];
      const yieldHistory = [];
      const pts = 30;
      for (let i = 0; i < pts; i++) {
        const ts = nowMs - (pts - i) * 2 * 60 * 1000;
        const yJitter = i === pts - 1 ? 0 : round2((rng() - 0.5) * 0.14);
        const yVal = Math.max(2.0, round2(meta.annualYieldPct + yJitter));
        const pFactor = 1 + (yVal / 100) * (days / 365);
        const cPrice = isDisc ? round4Mm(100 / pFactor) : 100;
        const prevC = history.length ? history[history.length - 1].close : cPrice;
        history.push({
          time: ts,
          open: prevC,
          high: Math.max(prevC, cPrice),
          low: Math.min(prevC, cPrice),
          close: cPrice,
          volume: 150000,
          eventId: null
        });
        yieldHistory.push({
          time: ts,
          yieldPct: yVal,
          price: cPrice
        });
      }

      moneyMarket[meta.id] = {
        ...meta,
        ticker: meta.id,
        assetType: 'MONEY_MARKET',
        baseYieldPct: meta.annualYieldPct,
        openingYieldPct: meta.annualYieldPct,
        yieldChangePct: 0,
        adminSpreadBps: 0,
        unitFaceValue: 100,
        unitPurchasePrice,
        unitReturn,
        unitMaturityValue,
        previousClose: unitPurchasePrice,
        currentPrice: unitPurchasePrice,
        absChange: 0,
        pctChange: 0,
        volume: 250000,
        frozen: false,
        defaulted: false,
        delayedMaturityMonths: 0,
        history,
        yieldHistory
      };
      moneyMarketOrder.push(meta.id);
    });

    const intlBenchmarks = {};
    Object.keys(INTERNATIONAL_BENCHMARKS).forEach((k) => {
      intlBenchmarks[k] = {
        ...INTERNATIONAL_BENCHMARKS[k],
        currentValue: 100.0,
        previousValue: 100.0,
        frozen: false
      };
    });

    MUTUAL_FUND_UNIVERSE.forEach((meta) => {
      const rng = createSeededRng(hashTicker(meta.id) ^ 0x6D663138);
      const navHistory = [];
      const pts = 30;
      let nav = meta.initialNav;
      for (let i = 0; i < pts; i++) {
        const ts = nowMs - (pts - i) * 2 * 60 * 1000;
        const step = i === pts - 1 ? 0 : (rng() - 0.49) * 0.0025;
        const cNav = i === pts - 1 ? meta.initialNav : Math.max(90, round2(nav * (1 + step)));
        const prevN = navHistory.length ? navHistory[navHistory.length - 1].close : cNav;
        navHistory.push({
          time: ts,
          nav: cNav,
          open: prevN,
          high: Math.max(prevN, cNav),
          low: Math.min(prevN, cNav),
          close: cNav,
          volume: 50000
        });
        nav = cNav;
      }
      mutualFunds[meta.id] = {
        ...meta,
        ticker: meta.id,
        assetType: 'MUTUAL_FUND',
        previousNav: meta.initialNav,
        currentNav: meta.initialNav,
        currentPrice: meta.initialNav,
        absChange: 0,
        pctChange: 0,
        lastTickChange: 0,
        lastTickPct: 0,
        dayHigh: meta.initialNav,
        dayLow: meta.initialNav,
        volume: 50000,
        status: 'ACTIVE', // ACTIVE | SUSPENDED
        subscriptionsRestricted: false,
        redemptionsRestricted: false,
        valuationDelayed: false,
        navHistory
      };
      mutualFundOrder.push(meta.id);
    });

    ETF_UNIVERSE.forEach((meta) => {
      const history = buildInitialHistory({ ticker: meta.ticker, openingPrice: meta.openingPrice, baseVolume: 45000 }, 30, 2 * 60 * 1000, nowMs)
        .map((c) => ({ ...c, nav: c.close }));
      etfs[meta.id] = {
        ...meta,
        assetType: 'ETF',
        unit: 'Units',
        unitLower: 'units',
        nav: meta.openingPrice,
        previousClose: meta.openingPrice,
        currentPrice: meta.openingPrice,
        premiumDiscountPct: 0,
        absChange: 0,
        pctChange: 0,
        navReturnPct: 0,
        dayHigh: meta.openingPrice,
        dayLow: meta.openingPrice,
        volume: 45000,
        frozen: false,
        valuationDelayed: false,
        lastContributions: [],
        premiumHistory: [{ time: nowMs, premiumPct: 0 }],
        history
      };
      etfOrder.push(meta.id);
    });

    const realEstateIndexHistory = (propertyOrder.length && properties[propertyOrder[0]].history)
      ? properties[propertyOrder[0]].history.slice(-30).map((c, idx, arr) => ({
          time: c.time,
          value: idx === arr.length - 1 ? 1000 : round2(1000 * (c.close / (properties[propertyOrder[0]].openingPrice || 1)))
        }))
      : [{ time: nowMs, value: 1000 }];

    // Build initial index histories matching the stock histories
    const niftyHistory = [];
    const sensexHistory = [];
    const candleLen = stocks[stockOrder[0]].history.length;
    let niftyVal = SIMULATION_CONFIG.niftyBaseValue;
    let sensexVal = SIMULATION_CONFIG.sensexBaseValue;

    for (let i = 0; i < candleLen; i++) {
      if (i > 0) {
        let nRet = 0;
        let sRet = 0;
        stockOrder.forEach((t) => {
          const st = stocks[t];
          const prevC = st.history[i - 1].close;
          const curC = st.history[i].close;
          const r = prevC > 0 ? (curC - prevC) / prevC : 0;
          nRet += st.niftyWeight * r;
          sRet += st.sensexWeight * r;
        });
        niftyVal = round2(niftyVal * (1 + nRet));
        sensexVal = round2(sensexVal * (1 + sRet));
      }
      const ts = stocks[stockOrder[0]].history[i].time;
      niftyHistory.push({ time: ts, value: niftyVal });
      sensexHistory.push({ time: ts, value: sensexVal });
    }

    // Re-anchor latest index values cleanly to configured base values at t=0
    const niftyBase = round2(niftyVal);
    const sensexBase = round2(sensexVal);

    // Seed initial opening-context news item (already applied at open)
    const openingNews = PRE_BLACK_SWAN_NEWS.filter((n) => n.triggerOnTick === 0).map((n) => ({
      id: n.id,
      headline: n.headline,
      description: n.description,
      timestamp: nowMs - 15 * 60 * 1000,
      category: n.category,
      severity: n.severity,
      affectedSectors: [...n.affectedSectors],
      affectedStocks: [...n.affectedStocks],
      priceImpact: { ...(n.sectorImpacts || {}), ...(n.stockImpacts || {}) },
      displayImpact: n.displayImpact,
      applied: true
    }));

    const appliedNewsIds = {};
    openingNews.forEach((n) => {
      appliedNewsIds[n.id] = true;
    });

    CRYPTO_UNIVERSE.forEach((meta) => {
      const openingPrice = round2(meta.openingPrice);
      const halfSpread = Math.max(0.01, round2(openingPrice * ((meta.baseSpreadBps || 6) / 10000)));
      crypto[meta.symbol] = {
        id: meta.symbol,
        ticker: meta.symbol,
        symbol: meta.symbol,
        pair: meta.pair || `${meta.symbol}/INR`,
        name: meta.name,
        assetType: 'CRYPTO',
        category: meta.tier,
        tier: meta.tier,
        unit: meta.unit || meta.symbol,
        unitLower: meta.unitLower || meta.symbol.toLowerCase(),
        openingPrice,
        previousClose: openingPrice,
        currentPrice: openingPrice,
        dayHigh: openingPrice,
        dayLow: openingPrice,
        peakPrice: openingPrice,
        troughPrice: openingPrice,
        bestBid: round2(Math.max(0.01, openingPrice - halfSpread)),
        bestAsk: round2(openingPrice + halfSpread),
        spread: round2(halfSpread * 2),
        spreadPct: openingPrice > 0 ? round2(((halfSpread * 2) / openingPrice) * 100) : 0,
        decimals: meta.decimals || 2,
        minOrderQty: meta.minOrderQty || 0.0001,
        qtyDecimals: meta.qtyDecimals || 4,
        circulatingSupply: meta.circulatingSupply,
        maxSupply: meta.maxSupply !== undefined ? meta.maxSupply : null,
        marketCap: round2(openingPrice * (meta.circulatingSupply || 0)),
        volume: 0,
        absChange: 0,
        pctChange: 0,
        lastTickReturn: 0,
        volatilityFactor: meta.volatilityFactor || 0.02,
        btcCorrelation: meta.btcCorrelation !== undefined ? meta.btcCorrelation : 0.75,
        baseSpreadBps: meta.baseSpreadBps || 6,
        bookTierSize: meta.bookTierSize || 1,
        liquidityFactor: 1.0,
        color: meta.color || '#00e5ff',
        consensus: meta.consensus || '',
        blockTimeLabel: meta.blockTimeLabel || '',
        networkRole: meta.networkRole || '',
        description: meta.description || '',
        frozen: false,
        // Strictly initialise from simulation event opening point — no fabricated history
        history: [{
          time: nowMs,
          open: openingPrice,
          high: openingPrice,
          low: openingPrice,
          close: openingPrice,
          volume: 0,
          eventId: 'EVENT_OPEN'
        }]
      };
      cryptoOrder.push(meta.symbol);
    });

    if (CRYPTO_UNIVERSE.length && (!Array.isArray(openingNews) || !openingNews.some((n) => n.category === 'Crypto'))) {
      // keep existing opening news untouched unless empty; Crypto simulation generates live news on ticks/events
    }

    return {
      marketStatus: 'OPEN', // OPEN | FROZEN | EMERGENCY TRADING | CLOSED
      statusReason: '',
      roundLabel: SIMULATION_CONFIG.roundLabel,
      dayCounter: SIMULATION_CONFIG.dayCounter,
      tickCount: 0,
      lastTickAt: nowMs,
      nextTickAt: nowMs + SIMULATION_CONFIG.tickIntervalMs,
      stocks,
      stockOrder,
      commodities,
      commodityOrder,
      properties,
      propertyOrder,
      reits,
      reitOrder,
      bonds,
      bondOrder,
      yieldCurve: {
        benchmarkRepoPct: DEFAULT_YIELD_CURVE.benchmarkRepoPct,
        gsecShortPct: DEFAULT_YIELD_CURVE.gsecShortPct,
        gsecMidPct: DEFAULT_YIELD_CURVE.gsecMidPct,
        gsecLongPct: DEFAULT_YIELD_CURVE.gsecLongPct,
        spreadByRatingBps: { ...(DEFAULT_YIELD_CURVE.spreadByRatingBps || {}) },
        globalCreditSpreadShiftBps: 0
      },
      simClock: {
        startRealMs: nowMs,
        minutesPerSimulatedMonth: 30, // 30 real min = 1 sim month; 3h = 6 sim months; 6h = 12 sim months
        elapsedSimMonths: 0,
        currentSimMonth: 0,
        simRound: 1
      },
      creditedCouponEvents: {},
      processedBondMaturities: {},
      couponHistory: [],
      bondSips: [],
      sipCounter: 0,
      fixedDeposits: [],
      fdCounter: 0,
      fdProviders: FD_PROVIDERS.map((p) => ({
        ...p,
        ratesByTenureMonths: { ...(p.ratesByTenureMonths || {}) }
      })),
      fdWithdrawalRestricted: false,
      bondSettlementDelayActive: false,
      teamId: 'TEAM-01',
      forex,
      forexOrder,
      forexSpreadMultiplier: 1.0,
      forexSettlementDelayActive: false,
      forexMarketIndex: {
        id: 'FX_SIM_INDEX',
        name: 'Simulation FX Strength Index (vs INR)',
        baseValue: 1000,
        currentValue: 1000,
        absChange: 0,
        pctChange: 0,
        direction: 'FLAT'
      },
      currencyFactors: {
        USD: { ratePct: 5.25, inflationPct: 2.9, shiftBps: 0 },
        EUR: { ratePct: 3.75, inflationPct: 2.4, shiftBps: 0 },
        GBP: { ratePct: 4.75, inflationPct: 2.8, shiftBps: 0 },
        JPY: { ratePct: 0.25, inflationPct: 2.3, shiftBps: 0 },
        INR: { ratePct: 6.50, inflationPct: 4.8, shiftBps: 0 }
      },
      economicCalendar: ECONOMIC_CALENDAR_TEMPLATE.map((ev) => ({ ...ev })),
      forexNews: openingFxNews,
      appliedFxNewsIds,
      moneyMarket,
      moneyMarketOrder,
      moneyMarketPositions: [],
      mmCounter: 0,
      processedMmMaturities: {},
      moneyMarketSettlementDelayActive: false,
      mutualFunds,
      mutualFundOrder,
      etfs,
      etfOrder,
      crypto,
      cryptoOrder,
      cryptoLiquidityFactor: 1.0,
      cryptoBookCache: {},
      etfUnderlyingSnapshots: {},
      intlBenchmarks,
      mfUnderlyingSnapshots: {},
      mfLastValuedSimMonth: 0,
      mutualFundOrders: [],
      mfOrderCounter: 0,
      mfDealingWindowSimMonths: 0.5,
      mfSettlementDelayActive: false,
      realEstateMarketIndex: {
        id: 'MH_REALTY',
        name: 'Maharashtra Real Estate Sim Index',
        baseValue: 1000,
        currentValue: 1000,
        absChange: 0,
        pctChange: 0,
        direction: 'FLAT',
        history: realEstateIndexHistory
      },
      interestRatePct: 6.50,
      realEstatePeriodCount: 0,
      creditedRentalPeriods: {},
      rentalHistory: [],
      distributionHistory: [],
      indices: {
        NIFTY50: {
          id: 'NIFTY50',
          name: 'Simulation NIFTY 50',
          shortName: 'SIM NIFTY 50',
          baseValue: niftyBase,
          currentValue: niftyBase,
          absChange: 0,
          pctChange: 0,
          direction: 'FLAT',
          history: niftyHistory
        },
        SENSEX: {
          id: 'SENSEX',
          name: 'Simulation SENSEX',
          shortName: 'SIM SENSEX',
          baseValue: sensexBase,
          currentValue: sensexBase,
          absChange: 0,
          pctChange: 0,
          direction: 'FLAT',
          history: sensexHistory
        }
      },
      news: openingNews,
      appliedNewsIds,
      activeEventBanner: null,
      portfolio: {
        initialCapital: SIMULATION_CONFIG.initialCapital,
        cash: SIMULATION_CONFIG.initialCapital,
        realizedPnL: 0,
        realizedByTicker: {},
        cumulativeRentalIncome: 0,
        cumulativeDistributions: 0,
        rentalIncomeByProperty: {},
        distributionsByReit: {},
        cumulativeCoupons: 0,
        couponsByBond: {},
        realizedFdInterest: 0,
        sipTotalInvested: 0,
        realizedMmPnL: 0,
        realizedMmGrossInterest: 0,
        mfRealizedPnL: 0,
        mfHoldings: {},
        fxRealizedPnL: 0,
        fxRealizedByCurrency: { USD: 0, EUR: 0, GBP: 0, JPY: 0 },
        fxBalances: {
          USD: { currency: 'USD', balance: 0, costBasisInr: 0, avgAcquisitionRate: 0 },
          EUR: { currency: 'EUR', balance: 0, costBasisInr: 0, avgAcquisitionRate: 0 },
          GBP: { currency: 'GBP', balance: 0, costBasisInr: 0, avgAcquisitionRate: 0 },
          JPY: { currency: 'JPY', balance: 0, costBasisInr: 0, avgAcquisitionRate: 0 }
        },
        holdings: {} // ticker -> { ticker, quantity, avgBuyPrice, costBasis }
      },
      openOrders: [],
      orderHistory: [],
      transactions: [],
      watchlist: ['RELIANCE', 'TCS', 'HDFCBANK', 'INFY', 'BHARTIARTL', 'LT'],
      ui: {
        activeView: 'dashboard',
        activeMarketCategory: null, // null = rows directory | overview | equity | indices | commodities | real-estate | bonds | mutual-funds | forex | money-market
        selectedTicker: 'RELIANCE',
        selectedCommodity: 'GOLD',
        selectedProperty: 'RES-002',
        selectedReit: 'REIT-001',
        realEstateTab: 'properties', // properties | reits
        propertyCategory: 'All', // All | Residential | Commercial | Industrial
        propertyCity: 'All',
        propertySort: 'default', // default | price-desc | price-asc | yield-desc | gainers | occupancy
        propertySearch: '',
        propertyDetailTab: 'overview', // overview | financials | rental | history | position
        reitDetailTab: 'overview', // overview | composition | financials | distributions | position
        fixedIncomeTab: 'bonds', // bonds | sip | fd
        selectedBond: 'GOV-002',
        bondCategory: 'All',
        bondSearch: '',
        bondSort: 'default',
        bondDetailTab: 'overview', // overview | financials | yield-duration | coupons | history | position
        selectedSipPlan: 'SIP-001',
        selectedFdProvider: 'FD-NAT',
        selectedForexPair: 'USD/INR',
        forexSearch: '',
        forexFilter: 'all', // all | inr-pairs | cross-pairs | gainers | losers
        forexSort: 'default', // default | gainers | losers | volatility
        forexDetailTab: 'overview', // overview | chart | fundamentals | calendar | news | position
        forexTimeframe: '1D',
        selectedMoneyMarket: 'TBR-001',
        mmCategory: 'All',
        mmSearch: '',
        mmSort: 'default', // default | yield-desc | maturity-asc | risk-asc
        mmDetailTab: 'overview', // overview | financials | schedule | risk | history | position
        selectedMutualFund: 'MF-EQ-001',
        mfCategory: 'All',
        mfSearch: '',
        mfSort: 'default',
        mfDetailTab: 'overview', // overview | allocation | performance | risk | info | position
        selectedEtf: 'ETF-EQ-01',
        etfCategory: 'All',
        etfSearch: '',
        etfDetailTab: 'overview', // overview | composition | analysis | performance
        selectedCrypto: 'BTC',
        cryptoTerminalTab: 'trade', // trade | execution | analytics | portfolio | risk | more
        cryptoBookTab: 'ladder', // ladder | depth | aggregate
        cryptoBookAggStep: 1, // 1 | 5 | 10
        cryptoTimeframe: 'Full Event', // 1m | 5m | 15m | 1h | 4h | 1d | Full Event
        cryptoChartType: 'candlestick', // candlestick | line
        cryptoIndicators: { volume: true, ma5: false, ma10: false, ma20: false, ema: false },
        cryptoTierFilter: 'All',
        cryptoSearch: '',
        cryptoWatchlistSearch: '',
        cryptoSide: 'BUY',
        cryptoOrderType: 'MARKET',
        cryptoWatchlistOpen: true,
        cryptoBottomExpanded: false,
        commodityCategory: 'All', // All | Precious Metal | Energy | Industrial Metal
        commoditySort: 'default', // default | gainers | losers | highest-price | lowest-price | highest-volatility
        equitySector: 'All',
        equitySearch: '',
        equitySortBy: 'default',
        equitySortDir: 'desc',
        equityMoverFilter: 'all', // all | gainers | losers
        chartType: 'candlestick', // candlestick | line
        chartTimeframe: '1D', // 1D | 1H | 30M | 15M | 5M
        indexChartTarget: 'NIFTY50',
        compareStockA: 'HDFCBANK',
        compareStockB: 'TCS',
        compareTab: 'overview', // overview | performance | price | profile | dividends | financials | technicals | risk | portfolio
        compareTimeframe: 'ALL', // 15M | 30M | 1H | 3H | 6H | ALL
        compareMetricMode: 'price', // price | normalized
        comparePriceStyle: 'line', // line | candlestick
        comparePriceAsset: 'both', // both | A | B
        compareFullWidth: false,
        compareShowGrid: true,
        compareShowMarkers: true,
        compareSearchQuery: '',
        compareSearchSlot: 'B',
        compareNavStart: 0,
        compareNavEnd: 1,
        compareSavedPairs: [
          { id: 'SAV-1', a: 'HDFCBANK', b: 'TCS', label: 'HDFCBANK vs TCS' },
          { id: 'SAV-2', a: 'RELIANCE', b: 'INFY', label: 'RELIANCE vs INFY' },
          { id: 'SAV-3', a: 'HDFCBANK', b: 'ICICIBANK', label: 'HDFCBANK vs ICICIBANK' }
        ],
        glanceTab: 'overview', // overview | board | performance | breadth | event-impact | activity
        glanceTimeframe: 'FULL', // 1H | 3H | 6H | FULL
        glanceHeatmapAsset: 'ALL',
        glanceHeatmapSort: 'return-desc', // return-desc | return-asc | vol-desc | symbol
        glanceLeadersAsset: 'ALL',
        glanceBreadthScope: 'ALL', // ALL | EQUITY
        glanceBoardAsset: 'ALL',
        glanceBoardSector: 'All',
        glanceBoardSort: 'ret-desc',
        glanceBoardSearch: '',
        glanceActivePanels: ['asset-move', 'breadth', 'spread', 'sectors', 'volatility', 'activity'],
        glancePulseIds: ['NIFTY50', 'SENSEX', 'BANKING_IDX', 'IT_IDX', 'GOLD', 'CRUDE', 'USD/INR', 'GSEC10Y', 'BTC', 'ETH', 'AD_RATIO'],
        glanceHoveredSymbol: null,
        glanceLastRefreshAt: nowMs,
        intelMode: 'network', // network | competition | exposure | events
        intelFilter: 'ALL', // ALL | SUPPLIER | CUSTOMER | COMPETITOR | SECTOR | INDEX | RELATED | EVENT
        intelSearch: '',
        intelPerfOverlay: false,
        intelViewMode: 'graph', // graph | list
        intelFocusTicker: null,
        intelPath: [],
        intelSelectedNodeId: null,
        ordersTab: 'OPEN', // OPEN | FILLED | CANCELLED
        newsFilter: 'ALL'
      }
    };
  }

  const state = createInitialState();

  function subscribe(listener) {
    if (typeof listener === 'function') {
      subscribers.add(listener);
      return function unsubscribe() {
        subscribers.delete(listener);
      };
    }
    return function () {};
  }

  function notify(reason, payload) {
    subscribers.forEach((fn) => {
      try {
        fn(state, reason, payload);
      } catch (err) {
        console.error('[MarketState] Subscriber error:', err);
      }
    });
  }

  function getStock(ticker) {
    return state.stocks[ticker] || null;
  }

  function getAllStocks() {
    return state.stockOrder.map((t) => state.stocks[t]);
  }

  function getCommodity(symbol) {
    return state.commodities[symbol] || null;
  }

  function getAllCommodities() {
    return state.commodityOrder.map((s) => state.commodities[s]);
  }

  function getProperty(id) {
    return state.properties[String(id || '').toUpperCase()] || null;
  }

  function getAllProperties() {
    return (state.propertyOrder || []).map((id) => state.properties[id]).filter(Boolean);
  }

  function getReit(id) {
    return state.reits[String(id || '').toUpperCase()] || null;
  }

  function getAllReits() {
    return (state.reitOrder || []).map((id) => state.reits[id]).filter(Boolean);
  }

  function getBond(id) {
    return (state.bonds && state.bonds[String(id || '').toUpperCase()]) || null;
  }

  function getAllBonds() {
    return (state.bondOrder || []).map((id) => state.bonds[id]).filter(Boolean);
  }

  function getForexPair(id) {
    return (state.forex && state.forex[String(id || '').toUpperCase()]) || null;
  }

  function getAllForexPairs() {
    return (state.forexOrder || []).map((id) => state.forex[id]).filter(Boolean);
  }

  function getMoneyMarketInstrument(id) {
    return (state.moneyMarket && state.moneyMarket[String(id || '').toUpperCase()]) || null;
  }

  function getAllMoneyMarketInstruments() {
    return (state.moneyMarketOrder || []).map((id) => state.moneyMarket[id]).filter(Boolean);
  }

  function getMutualFund(id) {
    return (state.mutualFunds && state.mutualFunds[String(id || '').toUpperCase()]) || null;
  }

  function getAllMutualFunds() {
    return (state.mutualFundOrder || []).map((id) => state.mutualFunds[id]).filter(Boolean);
  }

  function getEtf(idOrTicker) {
    const key = String(idOrTicker || '').toUpperCase();
    if (state.etfs && state.etfs[key]) return state.etfs[key];
    return (state.etfOrder || []).map((id) => state.etfs[id]).find((e) => e && e.ticker === key) || null;
  }

  function getAllEtfs() {
    return (state.etfOrder || []).map((id) => state.etfs[id]).filter(Boolean);
  }

  function getCryptoCoin(symbolOrPair) {
    const raw = String(symbolOrPair || '').toUpperCase().trim();
    const sym = raw.endsWith('/INR') ? raw.slice(0, -4) : raw;
    return (state.crypto && state.crypto[sym]) || null;
  }

  function getAllCryptoCoins() {
    return (state.cryptoOrder || []).map((sym) => state.crypto[sym]).filter(Boolean);
  }

  function getInstrument(symbol) {
    const raw = String(symbol || '').toUpperCase().trim();
    const key = raw.endsWith('/INR') && !['USD/INR', 'EUR/INR', 'GBP/INR', 'JPY/INR'].includes(raw)
      ? raw.slice(0, -4)
      : raw;
    return state.stocks[key] || state.commodities[key] || state.properties[key] || state.reits[key] || (state.bonds && state.bonds[key]) || (state.forex && state.forex[raw]) || (state.moneyMarket && state.moneyMarket[key]) || (state.mutualFunds && state.mutualFunds[key]) || getEtf(key) || (state.crypto && state.crypto[key]) || null;
  }

  function getSectors() {
    return global.MarketData.SECTORS;
  }

  function exportSnapshot() {
    return JSON.parse(JSON.stringify(state));
  }

  function resetState() {
    const fresh = createInitialState();
    Object.keys(state).forEach((k) => delete state[k]);
    Object.assign(state, fresh);
    notify('RESET');
  }

  global.MarketState = {
    state,
    round2,
    createSeededRng,
    subscribe,
    notify,
    getStock,
    getAllStocks,
    getCommodity,
    getAllCommodities,
    getProperty,
    getAllProperties,
    getReit,
    getAllReits,
    getBond,
    getAllBonds,
    getForexPair,
    getAllForexPairs,
    getMoneyMarketInstrument,
    getAllMoneyMarketInstruments,
    getMutualFund,
    getAllMutualFunds,
    getEtf,
    getAllEtfs,
    getCryptoCoin,
    getAllCryptoCoins,
    getInstrument,
    getSectors,
    exportSnapshot,
    resetState
  };
})(typeof window !== 'undefined' ? window : globalThis);

