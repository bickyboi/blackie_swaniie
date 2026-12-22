/**
 * Black Swan Terminal - Centralized Trading Engine
 * Validates and executes BUY/SELL MARKET and LIMIT orders with 0.1% fees,
 * cash/holding guards, weighted average cost basis, and market status enforcement.
 */
(function (global) {
  'use strict';

  const { SIMULATION_CONFIG } = global.MarketData;
  const { state, round2, getInstrument, notify } = global.MarketState;

  let orderSeq = 1000;
  let txnSeq = 10000;

  function nextOrderId() {
    orderSeq += 1;
    return `ORD-${orderSeq}`;
  }

  function nextTxnId() {
    txnSeq += 1;
    return `TXN-${txnSeq}`;
  }

  function formatTimestamp(ms) {
    const d = new Date(ms || Date.now());
    return d.toTimeString().split(' ')[0];
  }

  function roundFx(num, dec) {
    const f = Math.pow(10, dec || 4);
    return Math.round((Number(num) + Number.EPSILON) * f) / f;
  }

  function roundQty(num, dec) {
    return roundFx(num, dec || 4);
  }

  function getReservedCash(excludeOrderId) {
    const openOrdReserved = state.openOrders
      .filter((o) => o.status === 'OPEN' && o.id !== excludeOrderId && (o.side === 'BUY' || o.assetType === 'FOREX'))
      .reduce((sum, o) => sum + (o.reservedAmount || 0), 0);
    const mfReserved = (global.MutualFundsEngine && typeof global.MutualFundsEngine.getReservedMfCash === 'function')
      ? global.MutualFundsEngine.getReservedMfCash(excludeOrderId)
      : 0;
    return round2(openOrdReserved + mfReserved);
  }

  function getLockedCurrency(currencyCode, excludeOrderId) {
    const cur = String(currencyCode || '').toUpperCase();
    return roundFx(
      state.openOrders
        .filter((o) => o.status === 'OPEN' && o.assetType === 'FOREX' && o.id !== excludeOrderId)
        .reduce((sum, o) => {
          if (o.side === 'SELL' && o.baseCurrency === cur) return sum + Number(o.quantity || 0);
          if (o.side === 'BUY' && o.quoteCurrency === cur && o.quoteCurrency !== 'INR') return sum + Number(o.reservedQuoteAmount || 0);
          return sum;
        }, 0),
      4
    );
  }

  function getFxBalance(currencyCode) {
    const cur = String(currencyCode || '').toUpperCase();
    if (cur === 'INR') return round2(state.portfolio.cash);
    const rec = state.portfolio.fxBalances && state.portfolio.fxBalances[cur];
    return rec ? roundFx(rec.balance || 0, 4) : 0;
  }

  function getFxInrRate(currencyCode) {
    const cur = String(currencyCode || 'INR').toUpperCase();
    if (cur === 'INR') return 1;
    if (global.ForexEngine && typeof global.ForexEngine.getCurrencyInrRate === 'function') {
      return global.ForexEngine.getCurrencyInrRate(cur);
    }
    const p = state.forex && state.forex[`${cur}/INR`];
    return p ? p.currentPrice : 0;
  }

  function getLockedShares(ticker, excludeOrderId) {
    return state.openOrders
      .filter((o) => o.side === 'SELL' && o.ticker === ticker && o.status === 'OPEN' && o.id !== excludeOrderId)
      .reduce((sum, o) => sum + o.quantity, 0);
  }

  function getFeeRate() {
    return SIMULATION_CONFIG.transactionFeeRate;
  }

  function getExitFeeRate(inst, side) {
    if (inst && inst.assetType === 'PROPERTY' && String(side || '').toUpperCase() === 'SELL') {
      return 0.02; // 2% Direct Property Exit Fee on SELL only (REITs have NO exit fee)
    }
    return 0;
  }

  function getTransactionType(inst, side) {
    const s = String(side || '').toUpperCase();
    if (inst && inst.assetType === 'PROPERTY') {
      return s === 'BUY' ? 'PROPERTY_BUY' : 'PROPERTY_SELL';
    }
    if (inst && inst.assetType === 'REIT') {
      return s === 'BUY' ? 'REIT_BUY' : 'REIT_SELL';
    }
    if (inst && inst.assetType === 'BOND') {
      return s === 'BUY' ? 'BOND_BUY' : 'BOND_SELL';
    }
    if (inst && inst.assetType === 'FOREX') {
      return s === 'BUY' ? 'FOREX_BUY' : 'FOREX_SELL';
    }
    if (inst && inst.assetType === 'CRYPTO') {
      return s === 'BUY' ? 'CRYPTO_BUY' : 'CRYPTO_SELL';
    }
    return s;
  }

  /**
   * Compute full order preview & validation without mutating state.
   */
  function validateAndPreviewOrder(request, options) {
    const opts = options || {};
    const side = String(request.side || '').toUpperCase();
    const orderType = String(request.orderType || 'MARKET').toUpperCase();
    const ticker = String(request.ticker || '').toUpperCase();
    const rawQuantity = Number(request.quantity);
    const inst = getInstrument(ticker);
    const isCommodity = Boolean(inst && inst.assetType === 'COMMODITY');
    const isProperty = Boolean(inst && inst.assetType === 'PROPERTY');
    const isReit = Boolean(inst && inst.assetType === 'REIT');
    const isBond = Boolean(inst && inst.assetType === 'BOND');
    const isForex = Boolean(inst && inst.assetType === 'FOREX');
    const isCrypto = Boolean(inst && inst.assetType === 'CRYPTO');
    const qtyDec = isCrypto ? (inst.qtyDecimals || 4) : 2;
    const quantity = isCrypto ? roundQty(rawQuantity, qtyDec) : (isCommodity || isForex) ? round2(rawQuantity) : rawQuantity;
    const feeRate = getFeeRate();
    const exitFeeRate = getExitFeeRate(inst, side);

    const basePreview = {
      valid: false,
      error: '',
      side,
      orderType,
      ticker,
      assetType: inst ? inst.assetType : 'EQUITY',
      unit: inst && inst.unit ? inst.unit : 'Shares',
      unitLower: inst && inst.unitLower ? inst.unitLower : 'shares',
      quantity: isFinite(quantity) ? quantity : 0,
      executionPrice: 0,
      limitPrice: null,
      orderValue: 0,
      fee: 0,
      exitFee: 0,
      totalFee: 0,
      totalAmount: 0,
      availableCash: round2(state.portfolio.cash),
      freeCash: round2(state.portfolio.cash - getReservedCash(opts.excludeOrderId)),
      estimatedRemainingCash: round2(state.portfolio.cash),
      ownedShares: 0,
      availableShares: 0,
      willExecuteImmediately: false
    };

    if (state.marketStatus === 'FROZEN' || state.marketStatus === 'CLOSED') {
      basePreview.error = `Market is ${state.marketStatus}. Trading is currently halted.`;
      return basePreview;
    }

    if (!inst) {
      basePreview.error = `Unknown symbol: ${ticker}`;
      return basePreview;
    }

    if (inst.frozen) {
      basePreview.error = `${inst.name} (${ticker}) trading is currently suspended.`;
      return basePreview;
    }

    if (isBond && inst.matured) {
      basePreview.error = `${inst.name} (${ticker}) has matured and can no longer be traded.`;
      return basePreview;
    }

    if (isBond && state.bondSettlementDelayActive) {
      basePreview.error = 'Bond market settlement is temporarily suspended due to operational disruption.';
      return basePreview;
    }

    if (isForex && state.forexSettlementDelayActive) {
      basePreview.error = 'Forex payment & settlement is temporarily suspended due to market disruption.';
      return basePreview;
    }

    if (side !== 'BUY' && side !== 'SELL') {
      basePreview.error = 'Order side must be BUY or SELL.';
      return basePreview;
    }

    if (orderType !== 'MARKET' && orderType !== 'LIMIT') {
      basePreview.error = 'Order type must be MARKET or LIMIT.';
      return basePreview;
    }

    if (isCommodity) {
      if (!Number.isFinite(rawQuantity) || rawQuantity < 0.01 || Math.abs(rawQuantity * 100 - Math.round(rawQuantity * 100)) > 1e-6) {
        basePreview.error = `Quantity must be at least 0.01 ${inst.unitLower || 'units'} (max 2 decimal places).`;
        return basePreview;
      }
    } else if (isProperty) {
      const inc = inst.quantityIncrement || 1;
      if (!Number.isFinite(rawQuantity) || rawQuantity <= 0 || !Number.isInteger(rawQuantity) || (rawQuantity % inc !== 0)) {
        basePreview.error = `Property quantity must be a positive multiple of ${inc} ${inst.unit || 'sq. ft.'}.`;
        return basePreview;
      }
      if (side === 'BUY' && typeof inst.availableAreaSqFt === 'number' && rawQuantity > inst.availableAreaSqFt) {
        basePreview.error = `Requested ${rawQuantity} sq. ft. exceeds available area (${inst.availableAreaSqFt.toLocaleString('en-IN')} sq. ft.).`;
        return basePreview;
      }
    } else if (isReit || isBond) {
      const lbl = isBond ? 'bond' : 'REIT';
      if (!Number.isFinite(rawQuantity) || rawQuantity <= 0 || !Number.isInteger(rawQuantity)) {
        basePreview.error = `Quantity must be a positive whole number of ${lbl} units.`;
        return basePreview;
      }
      if (side === 'BUY' && typeof inst.availableUnits === 'number' && rawQuantity > inst.availableUnits) {
        basePreview.error = `Requested ${rawQuantity} units exceeds available ${lbl} units (${inst.availableUnits.toLocaleString('en-IN')}).`;
        return basePreview;
      }
    } else if (isForex) {
      if (!Number.isFinite(rawQuantity) || rawQuantity < 0.01 || Math.abs(rawQuantity * 100 - Math.round(rawQuantity * 100)) > 1e-6) {
        basePreview.error = `Quantity must be at least 0.01 ${inst.baseCurrency} (max 2 decimal places).`;
        return basePreview;
      }
    } else if (isCrypto) {
      const minQ = inst.minOrderQty || 0.0001;
      const decFactor = Math.pow(10, inst.qtyDecimals || 4);
      if (!Number.isFinite(rawQuantity) || rawQuantity < minQ || Math.abs(rawQuantity * decFactor - Math.round(rawQuantity * decFactor)) > 1e-5) {
        basePreview.error = `Quantity must be at least ${minQ} ${inst.symbol} (max ${inst.qtyDecimals || 4} decimal places).`;
        return basePreview;
      }
    } else {
      if (!Number.isFinite(rawQuantity) || rawQuantity <= 0 || !Number.isInteger(rawQuantity)) {
        basePreview.error = 'Quantity must be a positive whole number of shares.';
        return basePreview;
      }
    }

    let limitPrice = null;
    if (orderType === 'LIMIT') {
      limitPrice = Number(request.limitPrice);
      if (!Number.isFinite(limitPrice) || limitPrice <= 0) {
        basePreview.error = 'Limit price must be greater than 0.';
        return basePreview;
      }
      limitPrice = isForex ? roundFx(limitPrice, inst.decimals || 4) : round2(limitPrice);
    }

    const freeCash = round2(state.portfolio.cash - getReservedCash(opts.excludeOrderId));

    // Determine whether a LIMIT order satisfies its price condition right now
    let willExecuteImmediately = orderType === 'MARKET';
    if (orderType === 'LIMIT') {
      if (side === 'BUY' && inst.currentPrice <= limitPrice) {
        willExecuteImmediately = true;
      } else if (side === 'SELL' && inst.currentPrice >= limitPrice) {
        willExecuteImmediately = true;
      }
    }

    const pricingPrice = (orderType === 'LIMIT' && !willExecuteImmediately)
      ? limitPrice
      : inst.currentPrice;

    if (isForex) {
      const baseCur = inst.baseCurrency;
      const quoteCur = inst.quoteCurrency;
      const isCross = Boolean(inst.isCrossPair);
      const quoteAmount = roundFx(quantity * pricingPrice, isCross ? 4 : 2);
      const baseInrRate = getFxInrRate(baseCur);
      const quoteInrRate = getFxInrRate(quoteCur);
      const inrEquivalent = isCross ? round2(quantity * baseInrRate) : round2(quoteAmount);
      const fee = round2(inrEquivalent * feeRate);

      const ownedBase = getFxBalance(baseCur);
      const lockedBase = getLockedCurrency(baseCur, opts.excludeOrderId);
      const availableBase = Math.max(0, roundFx(ownedBase - lockedBase, 4));

      const ownedQuote = quoteCur === 'INR' ? round2(state.portfolio.cash) : getFxBalance(quoteCur);
      const availableQuote = quoteCur === 'INR'
        ? freeCash
        : Math.max(0, roundFx(ownedQuote - getLockedCurrency(quoteCur, opts.excludeOrderId), 4));

      const cashDelta = isCross
        ? -fee
        : (side === 'BUY' ? -round2(inrEquivalent + fee) : round2(inrEquivalent - fee));

      const fxPreview = {
        ...basePreview,
        isForex: true,
        isCrossPair: isCross,
        baseCurrency: baseCur,
        quoteCurrency: quoteCur,
        executionPrice: pricingPrice,
        currentMarketPrice: inst.currentPrice,
        limitPrice,
        quoteAmount,
        inrEquivalent,
        orderValue: inrEquivalent,
        fee,
        exitFee: 0,
        totalFee: fee,
        totalAmount: isCross ? quoteAmount : (side === 'BUY' ? round2(inrEquivalent + fee) : round2(inrEquivalent - fee)),
        reservedCashAmount: isCross ? fee : (side === 'BUY' ? round2(inrEquivalent + fee) : 0),
        reservedQuoteAmount: (isCross && side === 'BUY') ? quoteAmount : 0,
        freeCash,
        estimatedRemainingCash: round2(state.portfolio.cash + cashDelta),
        ownedShares: ownedBase,
        availableShares: availableBase,
        ownedBaseBalance: ownedBase,
        availableBaseBalance: availableBase,
        ownedQuoteBalance: ownedQuote,
        availableQuoteBalance: availableQuote,
        willExecuteImmediately
      };

      if (side === 'BUY') {
        if (!isCross) {
          if (fxPreview.totalAmount > freeCash) {
            fxPreview.error = `Insufficient INR cash. Required ₹${fxPreview.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}, available ₹${freeCash.toLocaleString('en-IN', { minimumFractionDigits: 2 })}.`;
            return fxPreview;
          }
        } else {
          if (quoteAmount > availableQuote) {
            fxPreview.error = `Insufficient ${quoteCur} balance for ${inst.id}. Required ${quoteAmount.toFixed(2)} ${quoteCur}, available ${availableQuote.toFixed(2)} ${quoteCur}. Convert INR to ${quoteCur} first.`;
            return fxPreview;
          }
          if (fee > freeCash) {
            fxPreview.error = `Insufficient INR cash to cover 0.1% conversion fee (₹${fee.toFixed(2)}).`;
            return fxPreview;
          }
        }
      } else {
        if (quantity > availableBase) {
          fxPreview.error = ownedBase <= 0
            ? `Short selling is not allowed. You do not hold any ${baseCur}.`
            : `Insufficient ${baseCur} balance. Requested ${quantity} ${baseCur}, available ${availableBase} ${baseCur}.`;
          return fxPreview;
        }
        if (isCross && fee > freeCash) {
          fxPreview.error = `Insufficient INR cash to cover 0.1% conversion fee (₹${fee.toFixed(2)}).`;
          return fxPreview;
        }
      }

      fxPreview.valid = true;
      return fxPreview;
    }

    const holding = state.portfolio.holdings[ticker];
    const roundFn = isCrypto ? (v) => roundQty(v, qtyDec) : round2;
    const ownedShares = holding ? roundFn(holding.quantity) : 0;
    const lockedShares = roundFn(getLockedShares(ticker, opts.excludeOrderId));
    const availableShares = Math.max(0, roundFn(ownedShares - lockedShares));

    const orderValue = round2(quantity * pricingPrice);
    const fee = round2(orderValue * feeRate);
    const exitFee = exitFeeRate > 0 ? round2(orderValue * exitFeeRate) : 0;
    const totalFee = round2(fee + exitFee);
    const totalAmount = side === 'BUY'
      ? round2(orderValue + fee)
      : round2(orderValue - fee - exitFee);

    const estimatedRemainingCash = side === 'BUY'
      ? round2(state.portfolio.cash - totalAmount)
      : round2(state.portfolio.cash + totalAmount);

    const preview = {
      ...basePreview,
      executionPrice: pricingPrice,
      currentMarketPrice: inst.currentPrice,
      limitPrice,
      orderValue,
      fee,
      exitFee,
      totalFee,
      totalAmount,
      freeCash,
      estimatedRemainingCash,
      ownedShares,
      availableShares,
      willExecuteImmediately
    };

    if (side === 'BUY') {
      if (totalAmount > freeCash) {
        preview.error = `Insufficient available cash. Required ₹${totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}, available ₹${freeCash.toLocaleString('en-IN', { minimumFractionDigits: 2 })}.`;
        return preview;
      }
    } else {
      if (quantity > availableShares) {
        const unitLbl = (isCommodity || isProperty || isReit || isBond || isCrypto) ? (inst.unitLower || inst.unit || 'units') : 'shares';
        preview.error = ownedShares === 0
          ? `Short selling is not allowed. You do not own any ${ticker}.`
          : `Insufficient holdings. Requested ${quantity} ${unitLbl}, available to sell ${availableShares} ${unitLbl} (${ownedShares} held, ${lockedShares} locked in open orders).`;
        return preview;
      }
    }

    preview.valid = true;
    return preview;
  }

  /**
   * Execute a validated fill at the given execution price.
   */
  function executeForexFill(side, inst, quantity, execRate, orderType, orderId, timestampMs) {
    const ts = timestampMs || Date.now();
    const feeRate = getFeeRate();
    const baseCur = inst.baseCurrency;
    const quoteCur = inst.quoteCurrency;
    const isCross = Boolean(inst.isCrossPair);
    const quoteAmount = roundFx(quantity * execRate, isCross ? 4 : 2);
    const baseInrRate = getFxInrRate(baseCur);
    const quoteInrRate = getFxInrRate(quoteCur);
    const inrEquivalent = isCross ? round2(quantity * baseInrRate) : round2(quoteAmount);
    const fee = round2(inrEquivalent * feeRate);

    const fxBals = state.portfolio.fxBalances;
    let realizedDelta = 0;

    if (!isCross) {
      // INR Pair (e.g. USD/INR, EUR/INR, GBP/INR, JPY/INR)
      const baseRec = fxBals[baseCur] || (fxBals[baseCur] = { currency: baseCur, balance: 0, costBasisInr: 0, avgAcquisitionRate: 0 });
      if (side === 'BUY') {
        const totalCostInr = round2(inrEquivalent + fee);
        state.portfolio.cash = round2(state.portfolio.cash - totalCostInr);
        baseRec.balance = roundFx(baseRec.balance + quantity, 4);
        baseRec.costBasisInr = round2(baseRec.costBasisInr + totalCostInr);
        baseRec.avgAcquisitionRate = baseRec.balance > 0 ? roundFx(baseRec.costBasisInr / baseRec.balance, inst.decimals || 4) : 0;
      } else {
        const netProceedsInr = round2(inrEquivalent - fee);
        state.portfolio.cash = round2(state.portfolio.cash + netProceedsInr);
        const soldCostInr = baseRec.balance > 0 ? round2((baseRec.costBasisInr / baseRec.balance) * quantity) : 0;
        realizedDelta = round2(netProceedsInr - soldCostInr);

        state.portfolio.realizedPnL = round2(state.portfolio.realizedPnL + realizedDelta);
        state.portfolio.fxRealizedPnL = round2((state.portfolio.fxRealizedPnL || 0) + realizedDelta);
        state.portfolio.fxRealizedByCurrency[baseCur] = round2((state.portfolio.fxRealizedByCurrency[baseCur] || 0) + realizedDelta);
        state.portfolio.realizedByTicker[inst.id] = round2((state.portfolio.realizedByTicker[inst.id] || 0) + realizedDelta);

        baseRec.balance = Math.max(0, roundFx(baseRec.balance - quantity, 4));
        if (baseRec.balance <= 0.0001) {
          baseRec.balance = 0;
          baseRec.costBasisInr = 0;
          baseRec.avgAcquisitionRate = 0;
        } else {
          baseRec.costBasisInr = Math.max(0, round2(baseRec.costBasisInr - soldCostInr));
          baseRec.avgAcquisitionRate = roundFx(baseRec.costBasisInr / baseRec.balance, inst.decimals || 4);
        }
      }
    } else {
      // Cross Pair conversion (e.g. EUR/USD BUY spends USD -> credits EUR; SELL spends EUR -> credits USD)
      const soldCur = side === 'BUY' ? quoteCur : baseCur;
      const boughtCur = side === 'BUY' ? baseCur : quoteCur;
      const soldQty = side === 'BUY' ? quoteAmount : quantity;
      const boughtQty = side === 'BUY' ? quantity : quoteAmount;
      const boughtInrRate = getFxInrRate(boughtCur);

      const soldRec = fxBals[soldCur] || (fxBals[soldCur] = { currency: soldCur, balance: 0, costBasisInr: 0, avgAcquisitionRate: 0 });
      const boughtRec = fxBals[boughtCur] || (fxBals[boughtCur] = { currency: boughtCur, balance: 0, costBasisInr: 0, avgAcquisitionRate: 0 });

      const releasedSoldCostInr = soldRec.balance > 0 ? round2((soldRec.costBasisInr / soldRec.balance) * soldQty) : 0;
      const acquiredMarketInr = round2(boughtQty * boughtInrRate);

      // Deduct INR fee cleanly once from shared INR cash; realize sold-currency INR P&L vs acquired market value
      state.portfolio.cash = round2(state.portfolio.cash - fee);
      realizedDelta = round2(acquiredMarketInr - releasedSoldCostInr);

      state.portfolio.realizedPnL = round2(state.portfolio.realizedPnL + realizedDelta);
      state.portfolio.fxRealizedPnL = round2((state.portfolio.fxRealizedPnL || 0) + realizedDelta);
      state.portfolio.fxRealizedByCurrency[soldCur] = round2((state.portfolio.fxRealizedByCurrency[soldCur] || 0) + realizedDelta);
      state.portfolio.realizedByTicker[inst.id] = round2((state.portfolio.realizedByTicker[inst.id] || 0) + realizedDelta);

      soldRec.balance = Math.max(0, roundFx(soldRec.balance - soldQty, 4));
      if (soldRec.balance <= 0.0001) {
        soldRec.balance = 0;
        soldRec.costBasisInr = 0;
        soldRec.avgAcquisitionRate = 0;
      } else {
        soldRec.costBasisInr = Math.max(0, round2(soldRec.costBasisInr - releasedSoldCostInr));
        soldRec.avgAcquisitionRate = roundFx(soldRec.costBasisInr / soldRec.balance, 4);
      }

      const boughtNewCostInr = round2(acquiredMarketInr + fee);
      boughtRec.balance = roundFx(boughtRec.balance + boughtQty, 4);
      boughtRec.costBasisInr = round2(boughtRec.costBasisInr + boughtNewCostInr);
      boughtRec.avgAcquisitionRate = boughtRec.balance > 0 ? roundFx(boughtRec.costBasisInr / boughtRec.balance, 4) : 0;
    }

    const volAdd = Math.max(10, Math.round(quantity));
    inst.volume += volAdd;
    if (inst.history && inst.history.length > 0) {
      inst.history[inst.history.length - 1].volume += volAdd;
    }

    const netVal = isCross ? quoteAmount : (side === 'BUY' ? round2(inrEquivalent + fee) : round2(inrEquivalent - fee));
    const txn = {
      id: nextTxnId(),
      teamId: state.teamId || 'TEAM-01',
      orderId,
      timestamp: ts,
      time: formatTimestamp(ts),
      type: getTransactionType(inst, side),
      ticker: inst.id,
      pair: inst.id,
      name: inst.name,
      assetType: 'FOREX',
      baseCurrency: baseCur,
      quoteCurrency: quoteCur,
      unit: baseCur,
      side,
      orderType,
      price: execRate,
      executionRate: execRate,
      quantity: round2(quantity),
      grossValue: quoteAmount,
      orderValue: inrEquivalent,
      inrEquivalent,
      fee,
      exitFee: 0,
      totalFee: fee,
      totalAmount: netVal,
      netValue: netVal,
      realizedPnL: realizedDelta,
      cashAfter: state.portfolio.cash,
      status: 'FILLED'
    };
    state.transactions.unshift(txn);
    return txn;
  }

  function executeFill(side, ticker, quantity, execPrice, orderType, orderId, timestampMs) {
    const inst = getInstrument(ticker);
    if (inst && inst.assetType === 'FOREX') {
      return executeForexFill(side, inst, quantity, execPrice, orderType, orderId, timestampMs);
    }
    const ts = timestampMs || Date.now();
    const feeRate = getFeeRate();
    const exitFeeRate = getExitFeeRate(inst, side);
    const orderValue = round2(quantity * execPrice);
    const fee = round2(orderValue * feeRate);
    const exitFee = exitFeeRate > 0 ? round2(orderValue * exitFeeRate) : 0;
    const totalFee = round2(fee + exitFee);

    let realizedDelta = 0;

    if (side === 'BUY') {
      const totalCost = round2(orderValue + fee);
      state.portfolio.cash = round2(state.portfolio.cash - totalCost);

      if (inst && inst.assetType === 'PROPERTY' && typeof inst.availableAreaSqFt === 'number') {
        inst.availableAreaSqFt = Math.max(0, round2(inst.availableAreaSqFt - quantity));
      } else if (inst && (inst.assetType === 'REIT' || inst.assetType === 'BOND') && typeof inst.availableUnits === 'number') {
        inst.availableUnits = Math.max(0, round2(inst.availableUnits - quantity));
      }

      const isCryptoInst = Boolean(inst && inst.assetType === 'CRYPTO');
      const holdDec = isCryptoInst ? (inst.qtyDecimals || 4) : 2;
      const cleanQty = isCryptoInst ? roundQty(quantity, holdDec) : round2(quantity);
      const existing = state.portfolio.holdings[ticker];
      if (!existing) {
        state.portfolio.holdings[ticker] = {
          ticker,
          assetType: inst ? inst.assetType : 'EQUITY',
          unit: inst && inst.unit ? inst.unit : 'Shares',
          quantity: cleanQty,
          avgBuyPrice: round2(execPrice),
          costBasis: totalCost
        };
      } else {
        const prevQty = existing.quantity;
        const prevNotional = existing.avgBuyPrice * prevQty;
        const newQty = isCryptoInst ? roundQty(prevQty + cleanQty, holdDec) : round2(prevQty + quantity);
        existing.quantity = newQty;
        existing.avgBuyPrice = round2((prevNotional + orderValue) / newQty);
        existing.costBasis = round2(existing.costBasis + totalCost);
      }
    } else {
      const netProceeds = round2(orderValue - fee - exitFee);
      state.portfolio.cash = round2(state.portfolio.cash + netProceeds);

      if (inst && inst.assetType === 'PROPERTY' && typeof inst.availableAreaSqFt === 'number') {
        const maxArea = typeof inst.totalAreaSqFt === 'number' ? inst.totalAreaSqFt : Infinity;
        inst.availableAreaSqFt = Math.min(maxArea, round2(inst.availableAreaSqFt + quantity));
      } else if (inst && (inst.assetType === 'REIT' || inst.assetType === 'BOND') && typeof inst.availableUnits === 'number') {
        inst.availableUnits = round2(inst.availableUnits + quantity);
      }

      const isCryptoSell = Boolean(inst && inst.assetType === 'CRYPTO');
      const holdDec = isCryptoSell ? (inst.qtyDecimals || 4) : 2;
      const cleanSellQty = isCryptoSell ? roundQty(quantity, holdDec) : round2(quantity);
      const existing = state.portfolio.holdings[ticker];
      const costBasisPerShare = existing.costBasis / existing.quantity;
      const soldCostBasis = round2(costBasisPerShare * cleanSellQty);
      realizedDelta = round2(netProceeds - soldCostBasis);

      state.portfolio.realizedPnL = round2(state.portfolio.realizedPnL + realizedDelta);
      state.portfolio.realizedByTicker[ticker] = round2(
        (state.portfolio.realizedByTicker[ticker] || 0) + realizedDelta
      );

      existing.quantity = isCryptoSell ? roundQty(existing.quantity - cleanSellQty, holdDec) : round2(existing.quantity - quantity);
      if (existing.quantity <= (isCryptoSell ? 1e-8 : 0)) {
        delete state.portfolio.holdings[ticker];
      } else {
        existing.costBasis = round2(existing.costBasis - soldCostBasis);
      }
    }

    const isCryptoExec = Boolean(inst && inst.assetType === 'CRYPTO');
    const qtyDecOut = isCryptoExec ? (inst.qtyDecimals || 4) : 2;
    const savedQty = isCryptoExec ? roundQty(quantity, qtyDecOut) : round2(quantity);

    // Update instrument volume and append trade volume to latest candle
    const volAdd = isCryptoExec ? savedQty : Math.max(1, Math.round(quantity));
    inst.volume = isCryptoExec ? roundQty((inst.volume || 0) + volAdd, qtyDecOut) : ((inst.volume || 0) + volAdd);
    if (inst.history && inst.history.length > 0) {
      const lastCandle = inst.history[inst.history.length - 1];
      lastCandle.volume = isCryptoExec ? roundQty((lastCandle.volume || 0) + volAdd, qtyDecOut) : ((lastCandle.volume || 0) + volAdd);
      if (isCryptoExec && execPrice > lastCandle.high) lastCandle.high = round2(execPrice);
      if (isCryptoExec && execPrice < lastCandle.low) lastCandle.low = round2(execPrice);
    }

    const txn = {
      id: nextTxnId(),
      orderId,
      timestamp: ts,
      time: formatTimestamp(ts),
      type: getTransactionType(inst, side),
      ticker,
      name: inst ? inst.name : ticker,
      assetType: inst ? inst.assetType : 'EQUITY',
      unit: inst && inst.unit ? inst.unit : 'Shares',
      side,
      orderType,
      price: round2(execPrice),
      quantity: savedQty,
      orderValue,
      fee,
      exitFee,
      totalFee,
      totalAmount: side === 'BUY' ? round2(orderValue + fee) : round2(orderValue - fee - exitFee),
      realizedPnL: side === 'SELL' ? realizedDelta : 0,
      status: 'FILLED'
    };
    state.transactions.unshift(txn);

    return txn;
  }

  /**
   * Place a MARKET or LIMIT order.
   * Returns { success, status, order, transaction, error }
   */
  function placeOrder(request) {
    const preview = validateAndPreviewOrder(request);
    if (!preview.valid) {
      return { success: false, error: preview.error, preview };
    }

    const nowMs = Date.now();
    const orderId = nextOrderId();

    if (preview.willExecuteImmediately) {
      const inst = getInstrument(preview.ticker);
      const execPrice = inst.currentPrice;
      const txn = executeFill(
        preview.side,
        preview.ticker,
        preview.quantity,
        execPrice,
        preview.orderType,
        orderId,
        nowMs
      );

      const filledOrder = {
        id: orderId,
        timestamp: nowMs,
        time: formatTimestamp(nowMs),
        ticker: preview.ticker,
        side: preview.side,
        orderType: preview.orderType,
        price: execPrice,
        limitPrice: preview.limitPrice,
        quantity: preview.quantity,
        reservedAmount: 0,
        status: 'FILLED'
      };
      state.orderHistory.unshift(filledOrder);

      if (inst && inst.assetType === 'CRYPTO' && global.CryptoEngine) {
        global.CryptoEngine.syncCoinBook(inst.symbol);
      }
      notify('TRADE_EXECUTED', { order: filledOrder, transaction: txn });
      return {
        success: true,
        status: 'FILLED',
        order: filledOrder,
        transaction: txn
      };
    }

    // Queue pending LIMIT order
    const openOrder = {
      id: orderId,
      timestamp: nowMs,
      time: formatTimestamp(nowMs),
      ticker: preview.ticker,
      assetType: preview.assetType,
      baseCurrency: preview.baseCurrency || null,
      quoteCurrency: preview.quoteCurrency || null,
      side: preview.side,
      orderType: 'LIMIT',
      price: preview.limitPrice,
      limitPrice: preview.limitPrice,
      quantity: preview.quantity,
      reservedAmount: preview.isForex ? (preview.reservedCashAmount || 0) : (preview.side === 'BUY' ? preview.totalAmount : 0),
      reservedQuoteAmount: preview.isForex ? (preview.reservedQuoteAmount || 0) : 0,
      status: 'OPEN'
    };
    state.openOrders.unshift(openOrder);
    state.orderHistory.unshift(openOrder);
    if (preview.assetType === 'CRYPTO' && global.CryptoEngine) {
      global.CryptoEngine.syncCoinBook(preview.ticker);
    }

    notify('ORDER_PLACED', { order: openOrder });
    return {
      success: true,
      status: 'OPEN',
      order: openOrder,
      transaction: null
    };
  }

  /**
   * Check and execute any OPEN limit orders whose limit condition is satisfied.
   */
  function processLimitOrders() {
    if (state.marketStatus === 'FROZEN' || state.marketStatus === 'CLOSED') {
      return [];
    }

    const filled = [];
    const remaining = [];

    // Process oldest orders first
    const queue = [...state.openOrders].reverse();
    queue.forEach((order) => {
      const inst = getInstrument(order.ticker);
      if (!inst) {
        order.status = 'CANCELLED';
        return;
      }

      const conditionMet = order.side === 'BUY'
        ? inst.currentPrice <= order.limitPrice
        : inst.currentPrice >= order.limitPrice;

      if (!conditionMet) {
        remaining.push(order);
        return;
      }

      // Re-validate cash/holdings excluding this order's own reservation
      const check = validateAndPreviewOrder(
        {
          side: order.side,
          ticker: order.ticker,
          orderType: 'MARKET',
          quantity: order.quantity
        },
        { excludeOrderId: order.id }
      );

      if (!check.valid) {
        remaining.push(order);
        return;
      }

      const txn = executeFill(
        order.side,
        order.ticker,
        order.quantity,
        inst.currentPrice,
        'LIMIT',
        order.id,
        Date.now()
      );
      order.status = 'FILLED';
      order.filledPrice = inst.currentPrice;
      order.reservedAmount = 0;
      filled.push({ order, transaction: txn });
    });

    state.openOrders = remaining.reverse();

    if (filled.length > 0) {
      if (global.CryptoEngine) {
        filled.forEach((f) => {
          if (f.order && f.order.assetType === 'CRYPTO') global.CryptoEngine.syncCoinBook(f.order.ticker);
        });
      }
      notify('LIMIT_ORDERS_FILLED', filled);
    }
    return filled;
  }

  function cancelOrder(orderId) {
    const idx = state.openOrders.findIndex((o) => o.id === orderId);
    if (idx === -1) return null;
    const order = state.openOrders.splice(idx, 1)[0];
    order.status = 'CANCELLED';
    order.reservedAmount = 0;
    if (order.assetType === 'CRYPTO' && global.CryptoEngine) {
      global.CryptoEngine.syncCoinBook(order.ticker);
    }
    notify('ORDER_CANCELLED', order);
    return order;
  }

  global.TradingEngine = {
    getFeeRate,
    getReservedCash,
    getLockedShares,
    getLockedCurrency,
    getFxBalance,
    validateAndPreviewOrder,
    placeOrder,
    processLimitOrders,
    cancelOrder
  };
})(typeof window !== 'undefined' ? window : globalThis);

