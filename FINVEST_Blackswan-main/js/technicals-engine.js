/**
 * Black Swan Terminal - Technical Indicators & Analysis Engine
 * Computes SMA, EMA, RSI, MACD, Bollinger Bands, ROC, and Pivot Support/Resistance
 * strictly from actual simulated price history in MarketState.
 * Never fabricates values when insufficient historical observations exist.
 */
(function (global) {
  'use strict';

  const { round2 } = global.MarketUtils;

  function calcSMASeries(values, period) {
    const out = new Array(values.length).fill(null);
    if (!Array.isArray(values) || values.length < period || period <= 0) return out;
    let sum = 0;
    for (let i = 0; i < values.length; i++) {
      sum += values[i];
      if (i >= period) sum -= values[i - period];
      if (i >= period - 1) out[i] = round2(sum / period);
    }
    return out;
  }

  function calcSMA(values, period) {
    if (!Array.isArray(values) || values.length < period || period <= 0) return null;
    let sum = 0;
    for (let i = values.length - period; i < values.length; i++) {
      sum += values[i];
    }
    return round2(sum / period);
  }

  function calcEMASeries(values, period) {
    const out = new Array(values.length).fill(null);
    if (!Array.isArray(values) || values.length < period || period <= 0) return out;
    const k = 2 / (period + 1);
    let seedSum = 0;
    for (let i = 0; i < period; i++) seedSum += values[i];
    let ema = seedSum / period;
    out[period - 1] = round2(ema);
    for (let i = period; i < values.length; i++) {
      ema = values[i] * k + ema * (1 - k);
      out[i] = round2(ema);
    }
    return out;
  }

  function calcEMA(values, period) {
    const series = calcEMASeries(values, period);
    return series.length ? series[series.length - 1] : null;
  }

  function calcRSISeries(values, period = 14) {
    const out = new Array(values.length).fill(null);
    if (!Array.isArray(values) || values.length < period + 1) return out;

    let gainSum = 0;
    let lossSum = 0;
    for (let i = 1; i <= period; i++) {
      const diff = values[i] - values[i - 1];
      if (diff >= 0) gainSum += diff;
      else lossSum += Math.abs(diff);
    }

    let avgGain = gainSum / period;
    let avgLoss = lossSum / period;
    out[period] = avgLoss === 0 ? 100 : round2(100 - 100 / (1 + avgGain / avgLoss));

    for (let i = period + 1; i < values.length; i++) {
      const diff = values[i] - values[i - 1];
      const gain = diff > 0 ? diff : 0;
      const loss = diff < 0 ? Math.abs(diff) : 0;
      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;
      out[i] = avgLoss === 0 ? 100 : round2(100 - 100 / (1 + avgGain / avgLoss));
    }
    return out;
  }

  function calcMACDSeries(values, fast = 12, slow = 26, signal = 9) {
    const len = values.length;
    const macdLine = new Array(len).fill(null);
    const signalLine = new Array(len).fill(null);
    const histogram = new Array(len).fill(null);

    if (!Array.isArray(values) || len < slow + signal) {
      return { macdLine, signalLine, histogram };
    }

    const emaFast = calcEMASeries(values, fast);
    const emaSlow = calcEMASeries(values, slow);
    const validMacd = [];
    const validIndices = [];

    for (let i = 0; i < len; i++) {
      if (emaFast[i] !== null && emaSlow[i] !== null) {
        const m = round2(emaFast[i] - emaSlow[i]);
        macdLine[i] = m;
        validMacd.push(m);
        validIndices.push(i);
      }
    }

    if (validMacd.length >= signal) {
      const sigSeries = calcEMASeries(validMacd, signal);
      for (let j = 0; j < sigSeries.length; j++) {
        const origIdx = validIndices[j];
        if (sigSeries[j] !== null) {
          signalLine[origIdx] = sigSeries[j];
          histogram[origIdx] = round2(macdLine[origIdx] - sigSeries[j]);
        }
      }
    }

    return { macdLine, signalLine, histogram };
  }

  function calcBollingerSeries(values, period = 20, mult = 2) {
    const len = values.length;
    const middle = calcSMASeries(values, period);
    const upper = new Array(len).fill(null);
    const lower = new Array(len).fill(null);

    if (!Array.isArray(values) || len < period) {
      return { middle, upper, lower };
    }

    for (let i = period - 1; i < len; i++) {
      const mean = middle[i];
      let sqSum = 0;
      for (let j = i - period + 1; j <= i; j++) {
        const d = values[j] - mean;
        sqSum += d * d;
      }
      const stdDev = Math.sqrt(sqSum / period);
      upper[i] = round2(mean + mult * stdDev);
      lower[i] = round2(mean - mult * stdDev);
    }

    return { middle, upper, lower };
  }

  function calcROC(values, period = 12) {
    if (!Array.isArray(values) || values.length <= period) return null;
    const prev = values[values.length - 1 - period];
    const curr = values[values.length - 1];
    if (!prev || prev === 0) return null;
    return round2(((curr - prev) / prev) * 100);
  }

  /**
   * Classic Floor Pivot Point from session OHLC:
   *   P = (High + Low + Close) / 3
   *   R1 = 2*P - Low,  R2 = P + (High - Low)
   *   S1 = 2*P - High, S2 = P - (High - Low)
   */
  function calcPivotPoints(stock) {
    if (!stock) return null;
    const high = Number(stock.dayHigh);
    const low = Number(stock.dayLow);
    const close = Number(stock.currentPrice);
    if (!Number.isFinite(high) || !Number.isFinite(low) || !Number.isFinite(close)) return null;

    const pivot = round2((high + low + close) / 3);
    const range = high - low;
    const r1 = round2(2 * pivot - low);
    const r2 = round2(pivot + range);
    const s1 = round2(2 * pivot - high);
    const s2 = Math.max(0.01, round2(pivot - range));

    return { pivot, r1, r2, s1, s2, method: 'Classic Floor Pivot (Session H/L/C)' };
  }

  function analyzeTechnicalSummary(stock) {
    if (!stock || !Array.isArray(stock.history)) return null;
    const closes = stock.history.map((c) => c.close);
    const count = closes.length;
    const currentPrice = stock.currentPrice;

    const maPeriods = [5, 10, 20, 50, 100, 200];
    const sma = maPeriods.map((p) => {
      const value = calcSMA(closes, p);
      let signal = 'INSUFFICIENT';
      if (value !== null) {
        signal = currentPrice > value ? 'BULLISH' : currentPrice < value ? 'BEARISH' : 'NEUTRAL';
      }
      return { label: `SMA ${p}`, period: p, value, signal };
    });

    const emaPeriods = [20, 50];
    const ema = emaPeriods.map((p) => {
      const value = calcEMA(closes, p);
      let signal = 'INSUFFICIENT';
      if (value !== null) {
        signal = currentPrice > value ? 'BULLISH' : currentPrice < value ? 'BEARISH' : 'NEUTRAL';
      }
      return { label: `EMA ${p}`, period: p, value, signal };
    });

    const rsiSeries = calcRSISeries(closes, 14);
    const rsi = rsiSeries.length ? rsiSeries[rsiSeries.length - 1] : null;
    let rsiReading = 'Insufficient data';
    let rsiSignal = 'INSUFFICIENT';
    if (rsi !== null) {
      if (rsi > 70) {
        rsiReading = 'Overbought (> 70)';
        rsiSignal = 'BEARISH';
      } else if (rsi < 30) {
        rsiReading = 'Oversold (< 30)';
        rsiSignal = 'BULLISH';
      } else if (rsi >= 55) {
        rsiReading = 'Positive Momentum (55–70)';
        rsiSignal = 'BULLISH';
      } else if (rsi <= 45) {
        rsiReading = 'Weak Momentum (30–45)';
        rsiSignal = 'BEARISH';
      } else {
        rsiReading = 'Neutral Zone (45–55)';
        rsiSignal = 'NEUTRAL';
      }
    }

    const macdObj = calcMACDSeries(closes, 12, 26, 9);
    const macd = macdObj.macdLine[count - 1];
    const macdSignal = macdObj.signalLine[count - 1];
    const macdHist = macdObj.histogram[count - 1];
    let macdReading = 'Insufficient data';
    let macdTrend = 'INSUFFICIENT';
    if (macd !== null && macdSignal !== null) {
      if (macd > macdSignal) {
        macdReading = 'MACD above Signal Line';
        macdTrend = 'BULLISH';
      } else if (macd < macdSignal) {
        macdReading = 'MACD below Signal Line';
        macdTrend = 'BEARISH';
      } else {
        macdReading = 'MACD on Signal Line';
        macdTrend = 'NEUTRAL';
      }
    }

    const roc = calcROC(closes, 12);
    let rocTrend = 'INSUFFICIENT';
    if (roc !== null) {
      rocTrend = roc > 0 ? 'BULLISH' : roc < 0 ? 'BEARISH' : 'NEUTRAL';
    }

    const bb = calcBollingerSeries(closes, 20, 2);
    const bbUpper = bb.upper[count - 1];
    const bbMiddle = bb.middle[count - 1];
    const bbLower = bb.lower[count - 1];

    // Transparent rule evaluation across all available signals
    const signals = [];
    const allMAs = [...sma, ...ema];
    allMAs.forEach((m) => {
      if (m.value !== null) {
        signals.push({
          indicator: m.label,
          rule: `Price ₹${currentPrice.toFixed(2)} vs ${m.label} ₹${m.value.toFixed(2)}`,
          signal: m.signal
        });
      }
    });

    if (rsi !== null) {
      signals.push({
        indicator: 'RSI (14)',
        rule: `RSI = ${rsi.toFixed(2)} (${rsiReading})`,
        signal: rsiSignal
      });
    }
    if (macd !== null && macdSignal !== null) {
      signals.push({
        indicator: 'MACD (12,26,9)',
        rule: `${macd.toFixed(2)} vs Signal ${macdSignal.toFixed(2)}`,
        signal: macdTrend
      });
    }
    if (roc !== null) {
      signals.push({
        indicator: 'ROC (12)',
        rule: `12-bar Rate of Change = ${roc >= 0 ? '+' : ''}${roc.toFixed(2)}%`,
        signal: rocTrend
      });
    }

    let bullishCount = 0;
    let bearishCount = 0;
    let neutralCount = 0;
    signals.forEach((s) => {
      if (s.signal === 'BULLISH') bullishCount += 1;
      else if (s.signal === 'BEARISH') bearishCount += 1;
      else neutralCount += 1;
    });

    let overallReading = 'NEUTRAL';
    if (bullishCount > bearishCount + 1) overallReading = 'BULLISH';
    else if (bearishCount > bullishCount + 1) overallReading = 'BEARISH';

    const sma20Item = sma.find((x) => x.period === 20);
    const sma50Item = sma.find((x) => x.period === 50);
    let maTrendText = 'Insufficient MA data';
    if (sma20Item && sma20Item.value !== null && sma50Item && sma50Item.value !== null) {
      if (currentPrice > sma20Item.value && currentPrice > sma50Item.value) {
        maTrendText = 'Price trading above SMA 20 & SMA 50 (Bullish alignment)';
      } else if (currentPrice < sma20Item.value && currentPrice < sma50Item.value) {
        maTrendText = 'Price trading below SMA 20 & SMA 50 (Bearish alignment)';
      } else {
        maTrendText = 'Mixed price position relative to SMA 20 & SMA 50';
      }
    }

    return {
      observationCount: count,
      sma,
      ema,
      momentum: {
        rsi,
        rsiReading,
        rsiSignal,
        macd,
        macdSignal,
        macdHist,
        macdReading,
        macdTrend,
        roc,
        rocTrend
      },
      bollinger: {
        upper: bbUpper,
        middle: bbMiddle,
        lower: bbLower
      },
      pivots: calcPivotPoints(stock),
      maTrendText,
      signals,
      counts: {
        bullish: bullishCount,
        bearish: bearishCount,
        neutral: neutralCount,
        total: signals.length
      },
      overallReading
    };
  }

  global.TechnicalsEngine = {
    calcSMA,
    calcSMASeries,
    calcEMA,
    calcEMASeries,
    calcRSISeries,
    calcMACDSeries,
    calcBollingerSeries,
    calcROC,
    calcPivotPoints,
    analyzeTechnicalSummary
  };
})(typeof window !== 'undefined' ? window : globalThis);

