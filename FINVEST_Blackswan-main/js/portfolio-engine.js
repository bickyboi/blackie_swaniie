/**
 * Black Swan Terminal - Centralized Portfolio & Valuation Engine
 * Computes real-time portfolio valuation, weighted average cost basis,
 * unrealized P&L, realized P&L, return %, and per-holding allocation %.
 */
(function (global) {
  'use strict';

  const { state, round2, getInstrument } = global.MarketState;

  function getPortfolioSummary() {
    const p = state.portfolio;
    const holdingsRaw = Object.values(p.holdings || {});

    let investedValue = 0;
    let holdingsMarketValue = 0;
    let equityMarketValue = 0;
    let commodityMarketValue = 0;
    let propertyMarketValue = 0;
    let reitMarketValue = 0;
    let bondMarketValue = 0;
    let etfMarketValue = 0;
    let cryptoMarketValue = 0;

    const preliminary = holdingsRaw.map((h) => {
      const inst = getInstrument(h.ticker);
      const assetType = inst ? inst.assetType : (h.assetType || 'EQUITY');
      const isCommodity = assetType === 'COMMODITY';
      const isProperty = assetType === 'PROPERTY';
      const isReit = assetType === 'REIT';
      const isBond = assetType === 'BOND';
      const isEtf = assetType === 'ETF';
      const isCrypto = assetType === 'CRYPTO';
      const currentPrice = inst ? inst.currentPrice : h.avgBuyPrice;
      const marketValue = round2(h.quantity * currentPrice);
      const costBasis = round2(h.costBasis);
      const unrealizedPnL = round2(marketValue - costBasis);
      const unrealizedPnLPct = costBasis > 0
        ? round2((unrealizedPnL / costBasis) * 100)
        : 0;
      const tickerRealized = round2(p.realizedByTicker[h.ticker] || 0);
      const earnedIncome = isProperty
        ? round2((p.rentalIncomeByProperty && p.rentalIncomeByProperty[h.ticker]) || 0)
        : isReit
          ? round2((p.distributionsByReit && p.distributionsByReit[h.ticker]) || 0)
          : isBond
            ? round2((p.couponsByBond && p.couponsByBond[h.ticker]) || 0)
            : 0;
      const accruedCoupon = (isBond && inst && global.FixedIncomeEngine)
        ? round2(h.quantity * global.FixedIncomeEngine.getAccruedCouponPerUnit(inst))
        : 0;

      investedValue += costBasis;
      holdingsMarketValue += marketValue;
      if (isCommodity) commodityMarketValue += marketValue;
      else if (isProperty) propertyMarketValue += marketValue;
      else if (isReit) reitMarketValue += marketValue;
      else if (isBond) bondMarketValue += marketValue;
      else if (isEtf) etfMarketValue += marketValue;
      else if (isCrypto) cryptoMarketValue += marketValue;
      else equityMarketValue += marketValue;

      return {
        ticker: h.ticker,
        assetType,
        qtyDecimals: inst && inst.qtyDecimals ? inst.qtyDecimals : 2,
        unit: inst && inst.unit ? inst.unit : 'Shares',
        unitLower: inst && inst.unitLower ? inst.unitLower : 'shares',
        name: inst ? inst.name : h.ticker,
        sector: inst ? (inst.sector || inst.category) : 'Equity',
        city: inst && inst.city ? inst.city : '',
        rating: isBond && inst ? inst.rating : '',
        maturityLabel: isBond && inst ? inst.maturityLabel : '',
        nextCouponMonth: isBond && inst ? inst.nextCouponMonth : null,
        accruedCoupon,
        quantity: h.quantity,
        avgBuyPrice: round2(h.avgBuyPrice),
        costBasis,
        currentPrice: round2(currentPrice),
        marketValue,
        unrealizedPnL,
        unrealizedPnLPct,
        realizedPnL: tickerRealized,
        earnedIncome,
        allocationPct: 0
      };
    });

    investedValue = round2(investedValue);
    holdingsMarketValue = round2(holdingsMarketValue);
    equityMarketValue = round2(equityMarketValue);
    commodityMarketValue = round2(commodityMarketValue);
    propertyMarketValue = round2(propertyMarketValue);
    reitMarketValue = round2(reitMarketValue);
    bondMarketValue = round2(bondMarketValue);
    etfMarketValue = round2(etfMarketValue);
    cryptoMarketValue = round2(cryptoMarketValue);
    const realEstateMarketValue = round2(propertyMarketValue + reitMarketValue);

    // Active Fixed Deposits (Accrued interest is tracked only on ACTIVE FDs; Matured/Withdrawn FDs already settled into cash & realizedFdInterest)
    let activeFdPrincipal = 0;
    let activeFdAccruedInterest = 0;
    const fdValuations = (state.fixedDeposits || []).map((fd) => {
      if (global.FixedIncomeEngine && typeof global.FixedIncomeEngine.getFdValuation === 'function') {
        return global.FixedIncomeEngine.getFdValuation(fd);
      }
      return { ...fd, accruedInterest: 0, currentValue: fd.status === 'ACTIVE' ? fd.principal : 0 };
    });
    fdValuations.forEach((fd) => {
      if (fd.status === 'ACTIVE') {
        activeFdPrincipal = round2(activeFdPrincipal + fd.principal);
        activeFdAccruedInterest = round2(activeFdAccruedInterest + (fd.accruedInterest || 0));
      }
    });
    const activeFdCurrentValue = round2(activeFdPrincipal + activeFdAccruedInterest);
    const fixedIncomeMarketValue = round2(bondMarketValue + activeFdCurrentValue);

    const fxSummary = (global.ForexEngine && typeof global.ForexEngine.getForexPortfolioSummary === 'function')
      ? global.ForexEngine.getForexPortfolioSummary()
      : { currencies: [], activeCurrencies: [], totalMarketValueInr: 0, totalCostBasisInr: 0, totalUnrealizedPnL: 0, totalRealizedPnL: 0 };
    const fxMarketValueInr = round2(fxSummary.totalMarketValueInr || 0);
    const fxCostBasisInr = round2(fxSummary.totalCostBasisInr || 0);
    const fxUnrealizedPnL = round2(fxSummary.totalUnrealizedPnL || 0);
    const fxRealizedPnL = round2(fxSummary.totalRealizedPnL || 0);

    const mmSummary = (global.MoneyMarketEngine && typeof global.MoneyMarketEngine.getMoneyMarketPortfolioSummary === 'function')
      ? global.MoneyMarketEngine.getMoneyMarketPortfolioSummary()
      : { positions: [], activePositions: [], totalInvested: 0, totalCostBasis: 0, currentValue: 0, accruedInterest: 0, unrealizedPnL: 0, expectedMaturityProceeds: 0, realizedPnL: 0, realizedGrossInterest: 0 };
    const mmMarketValue = round2(mmSummary.currentValue || 0);
    const mmCostBasis = round2(mmSummary.totalCostBasis || 0);
    const mmAccruedInterest = round2(mmSummary.accruedInterest || 0);
    const mmUnrealizedPnL = round2(mmSummary.unrealizedPnL || 0);
    const mmRealizedPnL = round2(mmSummary.realizedPnL || 0);

    const mfSummary = (global.MutualFundsEngine && typeof global.MutualFundsEngine.getMutualFundsPortfolioSummary === 'function')
      ? global.MutualFundsEngine.getMutualFundsPortfolioSummary()
      : { holdings: [], totalInvested: 0, currentValue: 0, unrealizedPnL: 0, realizedPnL: 0 };
    const mfMarketValue = round2(mfSummary.currentValue || 0);
    const mfCostBasis = round2(mfSummary.totalInvested || 0);
    const mfUnrealizedPnL = round2(mfSummary.unrealizedPnL || 0);
    const mfRealizedPnL = round2(mfSummary.realizedPnL || 0);

    const totalInvestedWithFd = round2(investedValue + activeFdPrincipal + fxCostBasisInr + mmCostBasis + mfCostBasis);

    const availableCash = round2(p.cash);
    const reservedCash = global.TradingEngine
      ? global.TradingEngine.getReservedCash()
      : 0;
    const freeCash = round2(availableCash - reservedCash);
    const totalPortfolioValue = round2(availableCash + holdingsMarketValue + activeFdCurrentValue + fxMarketValueInr + mmMarketValue + mfMarketValue);
    const unrealizedPnL = round2((holdingsMarketValue - investedValue) + fxUnrealizedPnL + mmUnrealizedPnL + mfUnrealizedPnL);
    const realizedPnL = round2(p.realizedPnL);
    const cumulativeRentalIncome = round2(p.cumulativeRentalIncome || 0);
    const cumulativeDistributions = round2(p.cumulativeDistributions || 0);
    const cumulativeCoupons = round2(p.cumulativeCoupons || 0);
    const realizedFdInterest = round2(p.realizedFdInterest || 0);
    const totalIncomeEarned = round2(cumulativeRentalIncome + cumulativeDistributions + cumulativeCoupons + realizedFdInterest);
    // Strict P&L identity across Equities, Commodities, Real Estate, Fixed Income, Multi-Currency FX & Money Market: totalPortfolioValue - initialCapital === totalPnL
    const totalPnL = round2(realizedPnL + unrealizedPnL + totalIncomeEarned + activeFdAccruedInterest);
    const returnPct = p.initialCapital > 0
      ? round2(((totalPortfolioValue - p.initialCapital) / p.initialCapital) * 100)
      : 0;
    const cashAllocationPct = totalPortfolioValue > 0
      ? round2((availableCash / totalPortfolioValue) * 100)
      : 100;
    const commodityAllocationPct = totalPortfolioValue > 0
      ? round2((commodityMarketValue / totalPortfolioValue) * 100)
      : 0;
    const propertyAllocationPct = totalPortfolioValue > 0
      ? round2((propertyMarketValue / totalPortfolioValue) * 100)
      : 0;
    const reitAllocationPct = totalPortfolioValue > 0
      ? round2((reitMarketValue / totalPortfolioValue) * 100)
      : 0;
    const realEstateAllocationPct = totalPortfolioValue > 0
      ? round2((realEstateMarketValue / totalPortfolioValue) * 100)
      : 0;
    const bondAllocationPct = totalPortfolioValue > 0
      ? round2((bondMarketValue / totalPortfolioValue) * 100)
      : 0;
    const fdAllocationPct = totalPortfolioValue > 0
      ? round2((activeFdCurrentValue / totalPortfolioValue) * 100)
      : 0;
    const fixedIncomeAllocationPct = totalPortfolioValue > 0
      ? round2((fixedIncomeMarketValue / totalPortfolioValue) * 100)
      : 0;
    const fxAllocationPct = totalPortfolioValue > 0
      ? round2((fxMarketValueInr / totalPortfolioValue) * 100)
      : 0;
    const mmAllocationPct = totalPortfolioValue > 0
      ? round2((mmMarketValue / totalPortfolioValue) * 100)
      : 0;
    const mfAllocationPct = totalPortfolioValue > 0
      ? round2((mfMarketValue / totalPortfolioValue) * 100)
      : 0;
    const etfAllocationPct = totalPortfolioValue > 0
      ? round2((etfMarketValue / totalPortfolioValue) * 100)
      : 0;
    const cryptoAllocationPct = totalPortfolioValue > 0
      ? round2((cryptoMarketValue / totalPortfolioValue) * 100)
      : 0;
    const equityAllocationPct = totalPortfolioValue > 0
      ? round2((equityMarketValue / totalPortfolioValue) * 100)
      : 0;

    const holdings = preliminary
      .map((item) => ({
        ...item,
        allocationPct: totalPortfolioValue > 0
          ? round2((item.marketValue / totalPortfolioValue) * 100)
          : 0
      }))
      .sort((a, b) => b.marketValue - a.marketValue);

    return {
      initialCapital: round2(p.initialCapital),
      availableCash,
      reservedCash,
      freeCash,
      investedValue: totalInvestedWithFd,
      securitiesCostBasis: investedValue,
      holdingsMarketValue,
      equityMarketValue,
      commodityMarketValue,
      propertyMarketValue,
      reitMarketValue,
      realEstateMarketValue,
      bondMarketValue,
      etfMarketValue,
      cryptoMarketValue,
      activeFdPrincipal,
      activeFdAccruedInterest,
      activeFdCurrentValue,
      fixedIncomeMarketValue,
      fxMarketValueInr,
      fxCostBasisInr,
      fxUnrealizedPnL,
      fxRealizedPnL,
      fxBalances: fxSummary.currencies || [],
      mmMarketValue,
      mmCostBasis,
      mmPurchaseCost: round2(mmSummary.totalInvested || 0),
      mmAccruedInterest,
      mmUnrealizedPnL,
      mmRealizedPnL,
      mmRealizedGrossInterest: round2(mmSummary.realizedGrossInterest || 0),
      mmExpectedMaturityProceeds: round2(mmSummary.expectedMaturityProceeds || 0),
      mmPositions: mmSummary.positions || [],
      mfMarketValue,
      mfCostBasis,
      mfUnrealizedPnL,
      mfRealizedPnL,
      mfHoldings: mfSummary.holdings || [],
      totalPortfolioValue,
      unrealizedPnL,
      realizedPnL,
      cumulativeRentalIncome,
      cumulativeDistributions,
      cumulativeCoupons,
      realizedFdInterest,
      totalIncomeEarned,
      sipTotalInvested: round2(p.sipTotalInvested || 0),
      totalPnL,
      returnPct,
      cashAllocationPct,
      equityAllocationPct,
      commodityAllocationPct,
      propertyAllocationPct,
      reitAllocationPct,
      realEstateAllocationPct,
      bondAllocationPct,
      fdAllocationPct,
      fixedIncomeAllocationPct,
      fxAllocationPct,
      mmAllocationPct,
      mfAllocationPct,
      etfAllocationPct,
      cryptoAllocationPct,
      fixedDeposits: fdValuations,
      holdings
    };
  }

  function getHoldingForTicker(ticker) {
    const summary = getPortfolioSummary();
    return summary.holdings.find((h) => h.ticker === ticker) || null;
  }

  const PEER_NAMES = [
    'QUANT_NINJA', 'ALPHA_HUNTER', 'SWAN_TACTICIAN', 'NIFTY_HAWK', 'DELTA_NEUTRAL',
    'MACRO_VANGUARD', 'VEGA_ARBITRAGE', 'SIGMA_TRADER', 'THETA_HARVEST', 'APEX_QUANTS',
    'GAMMA_SCALPER', 'OMEGA_DESK', 'BULL_SYNDICATE', 'ZERO_BETA_PRO', 'YIELD_FORGE',
    'TREASURY_OPS', 'EQUITY_PULSE', 'COMMODITY_EDGE', 'FX_CARRY_CLUB', 'GILT_DURATION',
    'VOL_SURFACE', 'INDEX_ARB_01', 'QUANT_PHOENIX', 'TITAN_CAPITAL', 'SHARPE_RATIO',
    'KINETIC_FLOW', 'SILVER_BULLET', 'SOVEREIGN_CORE', 'BOND_LADDER', 'REIT_RANGERS',
    'SECTOR_ROTATE', 'LIQUID_ALPHA', 'IRON_CONDOR', 'MOMENTUM_X', 'VALUE_VAULT',
    'PAIR_TRADERS', 'BASIS_DESK', 'SPREAD_MASTERS', 'DURATION_PRO', 'MIDCAP_RAID',
    'CASH_IS_KING', 'HEDGE_FORGE', 'BETA_SHIELD', 'QUANT_TITANS', 'STRATA_FUNDS',
    'CHRONOS_CAP', 'PULSE_DESK', 'PRIME_ALLOC', 'APEX_TREASURY'
  ];

  function ensureLeaderboardPeers() {
    if (Array.isArray(state.leaderboardPeers) && state.leaderboardPeers.length > 0) {
      return state.leaderboardPeers;
    }
    const initCap = round2(state.portfolio.initialCapital || 1000000);
    state.leaderboardPeers = PEER_NAMES.map((name, i) => ({
      teamId: `PEER-${String(i + 1).padStart(2, '0')}`,
      name,
      // Deterministic risk/market beta for competition simulation once ticks advance
      beta: round2(-0.35 + (((i * 17) % 49) / 48) * 1.45),
      alphaPerTickPct: round2((((i * 23) % 49) - 18) * 0.018),
      baseTrades: 3 + ((i * 7) % 18),
      winRateBase: round2(48 + ((i * 13) % 30)),
      overrideValue: null
    }));
    return state.leaderboardPeers;
  }

  function tierForRank(rank) {
    if (rank === 1) return { tier: 'Grandmaster', badge: '🏆' };
    if (rank === 2) return { tier: 'Master', badge: '🥈' };
    if (rank === 3) return { tier: 'Master', badge: '🥉' };
    if (rank <= 10) return { tier: 'Diamond', badge: '⭐' };
    if (rank <= 25) return { tier: 'Platinum', badge: '◆' };
    return { tier: 'Contender', badge: '•' };
  }

  function getLeaderboardStandings() {
    const summary = getPortfolioSummary();
    const initCap = round2(summary.initialCapital || 1000000);
    const txns = Array.isArray(state.transactions) ? state.transactions : [];
    const nifty = state.indices && state.indices.NIFTY50 ? Number(state.indices.NIFTY50.pctChange || 0) : 0;
    const activeTicks = Math.max(0, Number(state.tickCount || 0) - 1); // Initial boot tick leaves peers even at start

    const closedTrades = txns.filter((t) => typeof t.realizedPnL === 'number' && t.side === 'SELL');
    const winningTrades = closedTrades.filter((t) => t.realizedPnL > 0);
    const userWinRate = closedTrades.length > 0
      ? round2((winningTrades.length / closedTrades.length) * 100)
      : (summary.totalPnL > 0 ? 100 : 0);

    const teamName = state.teamName || 'QUANT_07';
    const peers = ensureLeaderboardPeers();

    const rows = peers.map((peer) => {
      let totalValue = initCap;
      if (typeof peer.overrideValue === 'number' && peer.overrideValue > 0) {
        totalValue = round2(peer.overrideValue);
      } else if (activeTicks > 0) {
        const retPct = peer.beta * nifty + Math.min(20, activeTicks) * peer.alphaPerTickPct;
        totalValue = Math.max(100000, round2(initCap * (1 + retPct / 100)));
      }
      const totalPnL = round2(totalValue - initCap);
      const returnPct = initCap > 0 ? round2((totalPnL / initCap) * 100) : 0;
      const trades = activeTicks > 0 ? peer.baseTrades + Math.floor(activeTicks / 2) : 0;
      return {
        teamId: peer.teamId,
        name: peer.name,
        isUser: false,
        totalValue,
        totalPnL,
        returnPct,
        winRatePct: trades > 0 ? peer.winRateBase : 0,
        trades
      };
    });

    rows.push({
      teamId: state.teamId || teamName,
      name: teamName,
      isUser: true,
      totalValue: summary.totalPortfolioValue,
      totalPnL: summary.totalPnL,
      returnPct: summary.returnPct,
      winRatePct: userWinRate,
      trades: txns.length
    });

    rows.sort((a, b) => {
      if (b.totalValue !== a.totalValue) return b.totalValue - a.totalValue;
      if (b.returnPct !== a.returnPct) return b.returnPct - a.returnPct;
      if (a.isUser !== b.isUser) return a.isUser ? -1 : 1; // Tied at start -> user ranks at top of tie group
      return a.name.localeCompare(b.name);
    });

    const entries = rows.map((r, idx) => {
      const rank = idx + 1;
      const meta = tierForRank(rank);
      return { ...r, rank, tier: meta.tier, badge: meta.badge };
    });

    const userEntry = entries.find((e) => e.isUser) || entries[0];
    const nextHigherEntry = userEntry.rank > 1 ? entries[userEntry.rank - 2] : null;
    const gapToNext = nextHigherEntry ? round2(nextHigherEntry.totalValue - userEntry.totalValue) : 0;

    state.teamRank = userEntry.rank;
    state.totalTeams = entries.length;

    return {
      entries,
      leader: entries[0],
      userEntry,
      rank: userEntry.rank,
      totalTeams: entries.length,
      nextHigherEntry,
      gapToNext
    };
  }

  global.PortfolioEngine = {
    getPortfolioSummary,
    getHoldingForTicker,
    getLeaderboardStandings
  };
})(typeof window !== 'undefined' ? window : globalThis);

