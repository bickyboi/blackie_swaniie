/**
 * Black Swan Terminal - Interactive Stock & Index Canvas Chart Engine
 * Driven strictly by shared MarketState history (never generates random data on render).
 * Supports Candlestick, Line, and Area charts, Volume bars, MA 20, MA 50,
 * Bollinger Bands, RSI, MACD sub-panel, High/Low markers, Opening Price reference line,
 * Current Price indicator, Timeframe filters (1D, 1H, 30M, 15M, 5M), Zoom/Pan, and OHLC tooltips.
 */
(function (global) {
  'use strict';

  function formatTimeLabel(ts) {
    const d = new Date(ts);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  function formatPrice(val) {
    const n = Number(val);
    const dec = Math.abs(n) > 0 && Math.abs(n) < 10 ? 4 : 2;
    return n.toLocaleString('en-IN', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }

  function getTimeframeCount(historyLen, timeframe) {
    const tf = String(timeframe || '1D').toUpperCase();
    const counts = {
      '5M': 12,
      '15M': 22,
      '30M': 36,
      '1H': 56,
      '1D': historyLen
    };
    return Math.min(historyLen, counts[tf] || historyLen);
  }

  class StockMarketChart {
    constructor(canvasId, options) {
      this.canvas = document.getElementById(canvasId);
      if (!this.canvas) return;
      this.ctx = this.canvas.getContext('2d');
      this.options = options || {};
      this.ticker = this.options.ticker || 'RELIANCE';
      this.chartType = this.options.chartType || 'candlestick'; // 'candlestick' | 'line' | 'area'
      this.timeframe = this.options.timeframe || '1D'; // '1D' | '1H' | '30M' | '15M' | '5M'
      this.indicators = Object.assign(
        { ma20: false, ma50: false, bb: false, rsi: false, macd: false },
        this.options.indicators || {}
      );
      this.onHoverOhlc = this.options.onHoverOhlc || null;
      this.crosshair = null;
      this.zoomCount = null; // null = default timeframe window
      this.panOffset = 0; // bars from right edge
      this._dragging = false;
      this._dragStartX = 0;
      this._dragStartPan = 0;
      this._bound = false;
      this.initEvents();
      this.resize();
      this.render();
    }

    setTicker(ticker) {
      if (this.ticker !== ticker) {
        this.ticker = ticker;
        this.zoomCount = null;
        this.panOffset = 0;
      }
      this.render();
    }

    setChartType(type) {
      if (type === 'line' || type === 'area' || type === 'candlestick') {
        this.chartType = type;
      } else {
        this.chartType = 'candlestick';
      }
      this.render();
    }

    setTimeframe(tf) {
      this.timeframe = String(tf || '1D').toUpperCase();
      this.zoomCount = null;
      this.panOffset = 0;
      this.render();
    }

    setIndicators(ind) {
      this.indicators = Object.assign({}, this.indicators, ind || {});
      this.render();
    }

    resetZoom() {
      this.zoomCount = null;
      this.panOffset = 0;
      this.render();
    }

    zoomBy(factor) {
      if (!global.MarketState) return;
      const stock = global.MarketState.getInstrument
        ? global.MarketState.getInstrument(this.ticker)
        : global.MarketState.getStock(this.ticker);
      if (!stock) return;
      const fullHistory = Array.isArray(stock.history) && stock.history.length
        ? stock.history
        : (Array.isArray(stock.navHistory) ? stock.navHistory : []);
      const maxBars = fullHistory.length;
      if (!maxBars) return;
      const baseCount = this.zoomCount || getTimeframeCount(maxBars, this.timeframe);
      const next = Math.max(8, Math.min(maxBars, Math.round(baseCount * factor)));
      this.zoomCount = next;
      this.panOffset = Math.min(this.panOffset, Math.max(0, maxBars - next));
      this.render();
    }

    initEvents() {
      if (!this.canvas || this._bound) return;
      this._bound = true;

      this._onMouseDown = (e) => {
        this._dragging = true;
        this._dragStartX = e.clientX;
        this._dragStartPan = this.panOffset;
        this.canvas.style.cursor = 'grabbing';
      };

      this._onMouseUp = () => {
        if (this._dragging) {
          this._dragging = false;
          if (this.canvas) this.canvas.style.cursor = 'crosshair';
        }
      };

      this._onMouseMove = (e) => {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        if (this._dragging && global.MarketState) {
          const stock = global.MarketState.getInstrument
            ? global.MarketState.getInstrument(this.ticker)
            : global.MarketState.getStock(this.ticker);
          if (stock) {
            const fullHistory = Array.isArray(stock.history) && stock.history.length
              ? stock.history
              : (Array.isArray(stock.navHistory) ? stock.navHistory : []);
            const maxBars = fullHistory.length;
            const visibleCount = this.zoomCount || getTimeframeCount(maxBars, this.timeframe);
            const pxPerBar = Math.max(4, (this.canvas.width - 78) / visibleCount);
            const deltaBars = Math.round((e.clientX - this._dragStartX) / pxPerBar);
            this.panOffset = Math.max(0, Math.min(maxBars - visibleCount, this._dragStartPan + deltaBars));
          }
        }

        this.crosshair = { x, y };
        this.render();
      };

      this._onMouseLeave = () => {
        this.crosshair = null;
        this.render();
      };

      this._onWheel = (e) => {
        e.preventDefault();
        this.zoomBy(e.deltaY < 0 ? 0.85 : 1.18);
      };

      this._onResize = () => {
        if (this.canvas && this.canvas.isConnected === false) {
          this.destroy();
          return;
        }
        this.resize();
        this.render();
      };

      this.canvas.addEventListener('mousedown', this._onMouseDown);
      if (typeof window.addEventListener === 'function') window.addEventListener('mouseup', this._onMouseUp);
      this.canvas.addEventListener('mousemove', this._onMouseMove);
      this.canvas.addEventListener('mouseleave', this._onMouseLeave);
      this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
      if (typeof window.addEventListener === 'function') window.addEventListener('resize', this._onResize);
    }

    destroy() {
      if (!this._bound) return;
      this._bound = false;
      if (this.canvas && typeof this.canvas.removeEventListener === 'function') {
        this.canvas.removeEventListener('mousedown', this._onMouseDown);
        this.canvas.removeEventListener('mousemove', this._onMouseMove);
        this.canvas.removeEventListener('mouseleave', this._onMouseLeave);
        this.canvas.removeEventListener('wheel', this._onWheel);
      }
      if (typeof window.removeEventListener === 'function') {
        window.removeEventListener('mouseup', this._onMouseUp);
        window.removeEventListener('resize', this._onResize);
      }
      this.canvas = null;
      this.ctx = null;
    }

    resize() {
      if (!this.canvas || !this.canvas.parentElement) return;
      const rect = this.canvas.parentElement.getBoundingClientRect();
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(240, Math.floor(rect.height || 380));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
    }

    render() {
      if (!this.canvas || !this.ctx || !global.MarketState) return;
      const stock = global.MarketState.getInstrument
        ? global.MarketState.getInstrument(this.ticker)
        : global.MarketState.getStock(this.ticker);
      const fullHistory = stock && Array.isArray(stock.history) && stock.history.length
        ? stock.history
        : (stock && Array.isArray(stock.navHistory) ? stock.navHistory : []);
      if (!stock || !fullHistory.length) return;

      const openRef = Number(
        stock.openingPrice != null ? stock.openingPrice
          : (stock.previousNav != null ? stock.previousNav
            : (stock.initialNav != null ? stock.initialNav
              : (stock.previousClose != null ? stock.previousClose
                : (stock.unitPurchasePrice != null ? stock.unitPurchasePrice : (fullHistory[0].open || fullHistory[0].close || 0)))))
      );
      const currRef = Number(
        stock.currentPrice != null ? stock.currentPrice
          : (stock.currentNav != null ? stock.currentNav : fullHistory[fullHistory.length - 1].close)
      );

      const totalLen = fullHistory.length;
      const windowCount = Math.min(totalLen, this.zoomCount || getTimeframeCount(totalLen, this.timeframe));
      const maxPan = Math.max(0, totalLen - windowCount);
      const safePan = Math.max(0, Math.min(maxPan, this.panOffset));
      const endIdx = totalLen - safePan;
      const startIdx = Math.max(0, endIdx - windowCount);
      const candles = fullHistory.slice(startIdx, endIdx);
      if (!candles.length) return;

      // Compute full-history indicator series so values match Technicals tab accurately
      const Tech = global.TechnicalsEngine;
      const closes = fullHistory.map((c) => c.close);
      const ma20Full = (this.indicators.ma20 && Tech && totalLen >= 20) ? Tech.calcSMASeries(closes, 20) : null;
      const ma50Full = (this.indicators.ma50 && Tech && totalLen >= 50) ? Tech.calcSMASeries(closes, 50) : null;
      const bbFull = (this.indicators.bb && Tech && totalLen >= 20) ? Tech.calcBollingerSeries(closes, 20, 2) : null;
      const rsiFull = (this.indicators.rsi && Tech && totalLen >= 15) ? Tech.calcRSISeries(closes, 14) : null;
      const macdFull = (this.indicators.macd && Tech && totalLen >= 35) ? Tech.calcMACDSeries(closes, 12, 26, 9) : null;

      const showRsi = Boolean(rsiFull);
      const showMacd = Boolean(macdFull);
      const oscCount = (showRsi ? 1 : 0) + (showMacd ? 1 : 0);

      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;
      ctx.clearRect(0, 0, w, h);

      const rightPad = 80;
      const bottomTimeH = 20;
      const oscPanelH = oscCount > 0 ? 58 * oscCount : 0;
      const volH = 42;
      const topPad = 24;
      const plotW = Math.max(100, w - rightPad);
      const chartH = Math.max(95, h - bottomTimeH - volH - oscPanelH - topPad);
      const chartTop = topPad;
      const chartBottom = chartTop + chartH;
      const volTop = chartBottom + 4;

      // Determine visible min/max including overlays & openingPrice
      let minPrice = openRef;
      let maxPrice = openRef;
      let maxVol = 1;
      let highestBar = { idx: 0, val: -Infinity };
      let lowestBar = { idx: 0, val: Infinity };

      candles.forEach((c, i) => {
        if (c.low < minPrice) minPrice = c.low;
        if (c.high > maxPrice) maxPrice = c.high;
        if (c.high > highestBar.val) highestBar = { idx: i, val: c.high };
        if (c.low < lowestBar.val) lowestBar = { idx: i, val: c.low };
        if (c.volume > maxVol) maxVol = c.volume;

        const gIdx = startIdx + i;
        if (ma20Full && ma20Full[gIdx] !== null) {
          minPrice = Math.min(minPrice, ma20Full[gIdx]);
          maxPrice = Math.max(maxPrice, ma20Full[gIdx]);
        }
        if (ma50Full && ma50Full[gIdx] !== null) {
          minPrice = Math.min(minPrice, ma50Full[gIdx]);
          maxPrice = Math.max(maxPrice, ma50Full[gIdx]);
        }
        if (bbFull && bbFull.upper[gIdx] !== null) {
          maxPrice = Math.max(maxPrice, bbFull.upper[gIdx]);
          minPrice = Math.min(minPrice, bbFull.lower[gIdx]);
        }
      });

      const rawSpan = maxPrice - minPrice || currRef * 0.02 || 1;
      const pad = rawSpan * 0.1;
      minPrice -= pad;
      maxPrice += pad;
      const priceRange = maxPrice - minPrice || 1;
      const priceToY = (p) => chartTop + chartH - ((p - minPrice) / priceRange) * chartH;

      // Grid & Y-axis labels
      ctx.strokeStyle = '#1b2028';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      for (let i = 0; i <= 5; i++) {
        const y = chartTop + (chartH * i) / 5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(plotW, y);
        ctx.stroke();

        const p = maxPrice - (priceRange * i) / 5;
        ctx.fillStyle = '#8b949e';
        ctx.font = '10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText('₹' + formatPrice(p), plotW + 6, y + 3);
      }
      ctx.setLineDash([]);

      const count = candles.length;
      const stepW = plotW / count;
      const bodyW = Math.max(Math.min(stepW * 0.68, 16), 2);
      const labelEvery = Math.max(1, Math.floor(count / 6));

      ctx.font = '10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      candles.forEach((c, idx) => {
        if (idx % labelEvery === 0 || idx === count - 1) {
          const x = idx * stepW + stepW / 2;
          ctx.strokeStyle = '#14181f';
          ctx.beginPath();
          ctx.moveTo(x, chartTop);
          ctx.lineTo(x, chartBottom);
          ctx.stroke();

          ctx.fillStyle = '#8b949e';
          ctx.fillText(formatTimeLabel(c.time), Math.min(plotW - 18, Math.max(18, x)), h - 5);
        }
      });

      // Opening Price Reference Line
      const openRefY = priceToY(openRef);
      if (openRefY >= chartTop && openRefY <= chartBottom) {
        ctx.save();
        ctx.strokeStyle = '#ff9800';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(0, openRefY);
        ctx.lineTo(plotW, openRefY);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = 'rgba(255, 152, 0, 0.16)';
        ctx.fillRect(6, openRefY - 14, 118, 14);
        ctx.fillStyle = '#ff9800';
        ctx.font = 'bold 9px "IBM Plex Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`OPEN ₹${formatPrice(openRef)}`, 10, openRefY - 4);
        ctx.restore();
      }

      // Bollinger Bands overlay
      if (bbFull) {
        const drawSeriesLine = (arr, color, dash = []) => {
          ctx.save();
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.1;
          ctx.setLineDash(dash);
          ctx.beginPath();
          let started = false;
          candles.forEach((_c, idx) => {
            const val = arr[startIdx + idx];
            if (val === null) return;
            const x = idx * stepW + stepW / 2;
            const y = priceToY(val);
            if (!started) { ctx.moveTo(x, y); started = true; }
            else ctx.lineTo(x, y);
          });
          ctx.stroke();
          ctx.restore();
        };
        drawSeriesLine(bbFull.upper, 'rgba(139, 92, 246, 0.75)', [3, 2]);
        drawSeriesLine(bbFull.lower, 'rgba(139, 92, 246, 0.75)', [3, 2]);
        drawSeriesLine(bbFull.middle, 'rgba(139, 92, 246, 0.45)', []);
      }

      // Volume Bars
      candles.forEach((c, idx) => {
        const x = idx * stepW + stepW / 2;
        const isBull = c.close >= c.open;
        const barH = Math.max(2, (c.volume / maxVol) * (volH - 4));
        ctx.fillStyle = isBull ? 'rgba(0, 230, 118, 0.34)' : 'rgba(255, 61, 87, 0.34)';
        ctx.fillRect(x - bodyW / 2, volTop + volH - barH, bodyW, barH);
      });

      // Price Series: Candlestick / Line / Area
      if (this.chartType === 'line' || this.chartType === 'area') {
        const isUpOverall = currRef >= openRef;
        const lineColor = isUpOverall ? '#00e676' : '#ff3d57';

        ctx.beginPath();
        candles.forEach((c, idx) => {
          const x = idx * stepW + stepW / 2;
          const y = priceToY(c.close);
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.strokeStyle = lineColor;
        ctx.lineWidth = 2;
        ctx.stroke();

        if (this.chartType === 'area') {
          const grad = ctx.createLinearGradient(0, chartTop, 0, chartBottom);
          grad.addColorStop(0, isUpOverall ? 'rgba(0, 230, 118, 0.32)' : 'rgba(255, 61, 87, 0.32)');
          grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.lineTo((count - 1) * stepW + stepW / 2, chartBottom);
          ctx.lineTo(stepW / 2, chartBottom);
          ctx.closePath();
          ctx.fillStyle = grad;
          ctx.fill();
        }

        candles.forEach((c, idx) => {
          if (c.eventId) {
            const x = idx * stepW + stepW / 2;
            const y = priceToY(c.close);
            ctx.fillStyle = '#ff9800';
            ctx.beginPath();
            ctx.arc(x, y, 3.5, 0, Math.PI * 2);
            ctx.fill();
          }
        });
      } else {
        // Candlestick Mode
        candles.forEach((c, idx) => {
          const x = idx * stepW + stepW / 2;
          const isBull = c.close >= c.open;
          const color = isBull ? '#00e676' : '#ff3d57';
          const highY = priceToY(c.high);
          const lowY = priceToY(c.low);
          const openY = priceToY(c.open);
          const closeY = priceToY(c.close);

          ctx.strokeStyle = color;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(x, highY);
          ctx.lineTo(x, lowY);
          ctx.stroke();

          const topY = Math.min(openY, closeY);
          const bH = Math.max(Math.abs(openY - closeY), 2);
          ctx.fillStyle = color;
          ctx.fillRect(x - bodyW / 2, topY, bodyW, bH);
        });
      }

      // MA 20 & MA 50 overlays
      const drawOverlayMA = (arr, color) => {
        if (!arr) return;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        let started = false;
        candles.forEach((_c, idx) => {
          const val = arr[startIdx + idx];
          if (val === null) return;
          const x = idx * stepW + stepW / 2;
          const y = priceToY(val);
          if (!started) { ctx.moveTo(x, y); started = true; }
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.restore();
      };
      drawOverlayMA(ma20Full, '#00e5ff');
      drawOverlayMA(ma50Full, '#ff9800');

      // High & Low Markers
      const hiX = highestBar.idx * stepW + stepW / 2;
      const hiY = priceToY(highestBar.val);
      const loX = lowestBar.idx * stepW + stepW / 2;
      const loY = priceToY(lowestBar.val);
      ctx.save();
      ctx.font = 'bold 9px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#00e676';
      ctx.textAlign = hiX > plotW - 70 ? 'right' : 'left';
      ctx.fillText(`H: ₹${formatPrice(highestBar.val)}`, hiX + (hiX > plotW - 70 ? -4 : 4), Math.max(chartTop + 10, hiY - 4));
      ctx.fillStyle = '#ff3d57';
      ctx.textAlign = loX > plotW - 70 ? 'right' : 'left';
      ctx.fillText(`L: ₹${formatPrice(lowestBar.val)}`, loX + (loX > plotW - 70 ? -4 : 4), Math.min(chartBottom - 4, loY + 11));
      ctx.restore();

      // Current Price Indicator Line & Y-axis Pill
      const curY = priceToY(stock.currentPrice);
      if (curY >= chartTop && curY <= chartBottom) {
        const isUp = stock.currentPrice >= stock.previousClose;
        const curCol = isUp ? '#00e676' : '#ff3d57';
        ctx.save();
        ctx.strokeStyle = curCol;
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(0, curY);
        ctx.lineTo(plotW, curY);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = curCol;
        ctx.fillRect(plotW + 2, curY - 9, rightPad - 4, 18);
        ctx.fillStyle = '#060708';
        ctx.font = 'bold 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText('₹' + formatPrice(stock.currentPrice), plotW + 6, curY + 3);
        ctx.restore();
      }

      // Oscillator Sub-panels (RSI & MACD)
      let nextOscTop = volTop + volH + 4;
      if (showRsi) {
        const oscH = 52;
        ctx.save();
        ctx.strokeStyle = '#21262d';
        ctx.beginPath();
        ctx.moveTo(0, nextOscTop);
        ctx.lineTo(plotW, nextOscTop);
        ctx.stroke();

        // 70 / 30 lines
        const rsiToY = (r) => nextOscTop + 6 + (oscH - 10) * (1 - r / 100);
        ctx.setLineDash([2, 2]);
        ctx.strokeStyle = 'rgba(255, 61, 87, 0.35)';
        ctx.beginPath(); ctx.moveTo(0, rsiToY(70)); ctx.lineTo(plotW, rsiToY(70)); ctx.stroke();
        ctx.strokeStyle = 'rgba(0, 230, 118, 0.35)';
        ctx.beginPath(); ctx.moveTo(0, rsiToY(30)); ctx.lineTo(plotW, rsiToY(30)); ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = '#00e5ff';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        let started = false;
        let lastRsi = null;
        candles.forEach((_c, idx) => {
          const val = rsiFull[startIdx + idx];
          if (val === null) return;
          lastRsi = val;
          const x = idx * stepW + stepW / 2;
          const y = rsiToY(val);
          if (!started) { ctx.moveTo(x, y); started = true; }
          else ctx.lineTo(x, y);
        });
        ctx.stroke();

        ctx.fillStyle = '#8b949e';
        ctx.font = 'bold 9px "IBM Plex Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`RSI(14): ${lastRsi !== null ? lastRsi.toFixed(1) : 'N/A'}`, 6, nextOscTop + 12);
        ctx.fillText('70', plotW + 6, rsiToY(70) + 3);
        ctx.fillText('30', plotW + 6, rsiToY(30) + 3);
        ctx.restore();
        nextOscTop += oscH + 4;
      }

      if (showMacd) {
        const oscH = 52;
        ctx.save();
        ctx.strokeStyle = '#21262d';
        ctx.beginPath();
        ctx.moveTo(0, nextOscTop);
        ctx.lineTo(plotW, nextOscTop);
        ctx.stroke();

        let maxAbs = 0.01;
        candles.forEach((_c, idx) => {
          const g = startIdx + idx;
          if (macdFull.macdLine[g] !== null) maxAbs = Math.max(maxAbs, Math.abs(macdFull.macdLine[g]));
          if (macdFull.signalLine[g] !== null) maxAbs = Math.max(maxAbs, Math.abs(macdFull.signalLine[g]));
          if (macdFull.histogram[g] !== null) maxAbs = Math.max(maxAbs, Math.abs(macdFull.histogram[g]));
        });
        const zeroY = nextOscTop + oscH / 2;
        const mToY = (v) => zeroY - (v / maxAbs) * (oscH * 0.4);

        // Histogram bars
        candles.forEach((_c, idx) => {
          const hVal = macdFull.histogram[startIdx + idx];
          if (hVal === null) return;
          const x = idx * stepW + stepW / 2;
          const y = mToY(hVal);
          ctx.fillStyle = hVal >= 0 ? 'rgba(0, 230, 118, 0.45)' : 'rgba(255, 61, 87, 0.45)';
          ctx.fillRect(x - bodyW / 2, Math.min(y, zeroY), bodyW, Math.max(1, Math.abs(y - zeroY)));
        });

        const drawM = (arr, color) => {
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          let started = false;
          candles.forEach((_c, idx) => {
            const val = arr[startIdx + idx];
            if (val === null) return;
            const x = idx * stepW + stepW / 2;
            const y = mToY(val);
            if (!started) { ctx.moveTo(x, y); started = true; }
            else ctx.lineTo(x, y);
          });
          ctx.stroke();
        };
        drawM(macdFull.macdLine, '#00e5ff');
        drawM(macdFull.signalLine, '#ff9800');

        const latestM = macdFull.macdLine[endIdx - 1];
        const latestS = macdFull.signalLine[endIdx - 1];
        ctx.fillStyle = '#8b949e';
        ctx.font = 'bold 9px "IBM Plex Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(
          `MACD(12,26,9): ${latestM !== null ? latestM.toFixed(2) : 'N/A'} / Sig: ${latestS !== null ? latestS.toFixed(2) : 'N/A'}`,
          6,
          nextOscTop + 12
        );
        ctx.restore();
      }

      // Top-left OHLC Status Strip
      let activeCandle = candles[candles.length - 1];
      let activeGlobalIdx = endIdx - 1;
      if (this.crosshair && this.crosshair.x <= plotW) {
        const hoverIdx = Math.min(count - 1, Math.max(0, Math.floor(this.crosshair.x / stepW)));
        activeCandle = candles[hoverIdx];
        activeGlobalIdx = startIdx + hoverIdx;
      }

      if (activeCandle) {
        ctx.save();
        ctx.font = '10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'left';
        const cBull = activeCandle.close >= activeCandle.open;
        ctx.fillStyle = '#8b949e';
        const ohlcTxt = `${stock.ticker} (${formatTimeLabel(activeCandle.time)})  O:${formatPrice(activeCandle.open)}  H:${formatPrice(activeCandle.high)}  L:${formatPrice(activeCandle.low)}  C:${formatPrice(activeCandle.close)}  Vol:${activeCandle.volume.toLocaleString('en-IN')}`;
        ctx.fillStyle = cBull ? '#00e676' : '#ff3d57';
        ctx.fillText(ohlcTxt, 8, 14);
        ctx.restore();
      }

      // Crosshair & Hover Tooltip
      if (this.crosshair && this.crosshair.x <= plotW) {
        const { x, y } = this.crosshair;
        const idx = Math.min(count - 1, Math.max(0, Math.floor(x / stepW)));
        const hovered = candles[idx];
        const snapX = idx * stepW + stepW / 2;

        ctx.save();
        ctx.strokeStyle = '#8b949e';
        ctx.setLineDash([2, 2]);
        ctx.lineWidth = 1;

        ctx.beginPath();
        ctx.moveTo(snapX, chartTop);
        ctx.lineTo(snapX, h - bottomTimeH);
        ctx.stroke();

        if (y >= chartTop && y <= chartBottom) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(plotW, y);
          ctx.stroke();
        }
        ctx.setLineDash([]);

        if (y >= chartTop && y <= chartBottom) {
          const hoverPrice = maxPrice - ((y - chartTop) / chartH) * priceRange;
          ctx.fillStyle = '#00e5ff';
          ctx.fillRect(plotW + 2, y - 9, rightPad - 4, 18);
          ctx.fillStyle = '#000';
          ctx.font = 'bold 10px "IBM Plex Mono", monospace';
          ctx.textAlign = 'left';
          ctx.fillText('₹' + formatPrice(hoverPrice), plotW + 6, y + 3);
        }

        if (hovered) {
          const boxW = 205;
          const extraRows = (ma20Full && ma20Full[activeGlobalIdx] !== null ? 1 : 0) + (hovered.eventId ? 1 : 0);
          const boxH = 84 + extraRows * 14;
          const boxX = snapX + 14 + boxW > plotW ? Math.max(8, snapX - boxW - 14) : snapX + 14;
          const boxY = chartTop + 6;

          ctx.fillStyle = 'rgba(14, 16, 19, 0.94)';
          ctx.strokeStyle = '#30363d';
          ctx.lineWidth = 1;
          ctx.fillRect(boxX, boxY, boxW, boxH);
          ctx.strokeRect(boxX, boxY, boxW, boxH);

          ctx.font = 'bold 10px "IBM Plex Mono", monospace';
          ctx.textAlign = 'left';
          ctx.fillStyle = '#00e5ff';
          ctx.fillText(`${stock.ticker} • ${formatTimeLabel(hovered.time)}`, boxX + 8, boxY + 15);

          ctx.font = '10px "IBM Plex Mono", monospace';
          ctx.fillStyle = '#e6edf3';
          ctx.fillText(`O: ₹${formatPrice(hovered.open)}   H: ₹${formatPrice(hovered.high)}`, boxX + 8, boxY + 31);
          ctx.fillText(`L: ₹${formatPrice(hovered.low)}   C: ₹${formatPrice(hovered.close)}`, boxX + 8, boxY + 46);
          ctx.fillStyle = '#8b949e';
          ctx.fillText(`Vol: ${hovered.volume.toLocaleString('en-IN')}`, boxX + 8, boxY + 61);

          const chg = hovered.close - openRef;
          const chgPct = openRef > 0 ? (chg / openRef) * 100 : 0;
          ctx.fillStyle = chg >= 0 ? '#00e676' : '#ff3d57';
          ctx.fillText(`vs Open: ${chg >= 0 ? '+' : ''}${chgPct.toFixed(2)}%`, boxX + 8, boxY + 76);

          let rowY = boxY + 90;
          if (ma20Full && ma20Full[activeGlobalIdx] !== null) {
            ctx.fillStyle = '#00e5ff';
            ctx.fillText(`MA20: ₹${formatPrice(ma20Full[activeGlobalIdx])}`, boxX + 8, rowY);
            rowY += 14;
          }
          if (hovered.eventId) {
            ctx.fillStyle = '#ff9800';
            ctx.fillText(`Event: ${hovered.eventId}`, boxX + 8, rowY);
          }
        }
        ctx.restore();
      }
    }
  }

  class IndexLineChart {
    constructor(canvasId, indexId) {
      this.canvas = document.getElementById(canvasId);
      if (!this.canvas) return;
      this.ctx = this.canvas.getContext('2d');
      this.indexId = indexId || 'NIFTY50';
      this.crosshair = null;
      this._bound = false;
      this.initEvents();
      this.resize();
      this.render();
    }

    setIndex(indexId) {
      this.indexId = indexId;
      this.render();
    }

    initEvents() {
      if (!this.canvas || this._bound) return;
      this._bound = true;
      this._onMouseMove = (e) => {
        const rect = this.canvas.getBoundingClientRect();
        this.crosshair = { x: e.clientX - rect.left, y: e.clientY - rect.top };
        this.render();
      };
      this._onMouseLeave = () => {
        this.crosshair = null;
        this.render();
      };
      this._onResize = () => {
        if (this.canvas && this.canvas.isConnected === false) {
          this.destroy();
          return;
        }
        this.resize();
        this.render();
      };
      this.canvas.addEventListener('mousemove', this._onMouseMove);
      this.canvas.addEventListener('mouseleave', this._onMouseLeave);
      if (typeof window.addEventListener === 'function') window.addEventListener('resize', this._onResize);
    }

    destroy() {
      if (!this._bound) return;
      this._bound = false;
      if (this.canvas && typeof this.canvas.removeEventListener === 'function') {
        this.canvas.removeEventListener('mousemove', this._onMouseMove);
        this.canvas.removeEventListener('mouseleave', this._onMouseLeave);
      }
      if (typeof window.removeEventListener === 'function') {
        window.removeEventListener('resize', this._onResize);
      }
      this.canvas = null;
      this.ctx = null;
    }

    resize() {
      if (!this.canvas || !this.canvas.parentElement) return;
      const rect = this.canvas.parentElement.getBoundingClientRect();
      const w = Math.max(240, Math.floor(rect.width));
      const h = Math.max(150, Math.floor(rect.height || 200));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
    }

    render() {
      if (!this.canvas || !this.ctx || !global.MarketState) return;
      const indexObj = global.MarketState.state.indices[this.indexId];
      if (!indexObj || !indexObj.history.length) return;

      const pts = indexObj.history;
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;
      ctx.clearRect(0, 0, w, h);

      const rightPad = 74;
      const bottomPad = 20;
      const topPad = 12;
      const plotW = Math.max(80, w - rightPad);
      const chartH = Math.max(60, h - bottomPad - topPad);

      let minV = indexObj.baseValue;
      let maxV = indexObj.baseValue;
      pts.forEach((p) => {
        if (p.value < minV) minV = p.value;
        if (p.value > maxV) maxV = p.value;
      });
      const span = maxV - minV || indexObj.baseValue * 0.005 || 1;
      minV -= span * 0.12;
      maxV += span * 0.12;
      const range = maxV - minV || 1;

      const toY = (v) => topPad + chartH - ((v - minV) / range) * chartH;

      ctx.strokeStyle = '#1b2028';
      ctx.setLineDash([3, 3]);
      for (let i = 0; i <= 4; i++) {
        const y = topPad + (chartH * i) / 4;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(plotW, y);
        ctx.stroke();

        const val = maxV - (range * i) / 4;
        ctx.fillStyle = '#8b949e';
        ctx.font = '10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(formatPrice(val), plotW + 6, y + 3);
      }
      ctx.setLineDash([]);

      const baseY = toY(indexObj.baseValue);
      ctx.strokeStyle = '#ff9800';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(0, baseY);
      ctx.lineTo(plotW, baseY);
      ctx.stroke();
      ctx.setLineDash([]);

      const isUp = indexObj.currentValue >= indexObj.baseValue;
      const col = isUp ? '#00e676' : '#ff3d57';
      const grad = ctx.createLinearGradient(0, topPad, 0, topPad + chartH);
      grad.addColorStop(0, isUp ? 'rgba(0, 230, 118, 0.30)' : 'rgba(255, 61, 87, 0.30)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');

      const step = plotW / Math.max(1, pts.length - 1);
      ctx.beginPath();
      pts.forEach((p, idx) => {
        const x = idx * step;
        const y = toY(p.value);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.lineTo((pts.length - 1) * step, topPad + chartH);
      ctx.lineTo(0, topPad + chartH);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      const labelStep = Math.max(1, Math.floor(pts.length / 5));
      ctx.fillStyle = '#8b949e';
      ctx.font = '10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      pts.forEach((p, idx) => {
        if (idx % labelStep === 0 || idx === pts.length - 1) {
          const x = Math.min(plotW - 18, Math.max(18, idx * step));
          ctx.fillText(formatTimeLabel(p.time), x, h - 5);
        }
      });

      if (this.crosshair && this.crosshair.x <= plotW) {
        const idx = Math.min(pts.length - 1, Math.max(0, Math.round(this.crosshair.x / step)));
        const pt = pts[idx];
        const x = idx * step;
        const y = toY(pt.value);

        ctx.strokeStyle = '#8b949e';
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(x, topPad);
        ctx.lineTo(x, topPad + chartH);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();

        const boxW = 160;
        const boxX = x + 10 + boxW > plotW ? Math.max(6, x - boxW - 10) : x + 10;
        ctx.fillStyle = 'rgba(14, 16, 19, 0.94)';
        ctx.strokeStyle = '#30363d';
        ctx.fillRect(boxX, topPad + 4, boxW, 42);
        ctx.strokeRect(boxX, topPad + 4, boxW, 42);
        ctx.fillStyle = '#00e5ff';
        ctx.font = 'bold 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`${indexObj.shortName} • ${formatTimeLabel(pt.time)}`, boxX + 8, topPad + 20);
        ctx.fillStyle = '#e6edf3';
        ctx.fillText(`Value: ${formatPrice(pt.value)}`, boxX + 8, topPad + 36);
      }
    }
  }

  class CandlestickChart extends StockMarketChart {
    constructor(canvasId) {
      const initialTicker = (global.MarketState && global.MarketState.state.ui.selectedTicker) || 'RELIANCE';
      super(canvasId, { ticker: initialTicker, chartType: 'candlestick', timeframe: '1D' });
    }
    addTick() {
      this.render();
    }
  }

  class MiniSparklineChart {
    constructor(canvasId, symbol) {
      this.canvas = document.getElementById(canvasId);
      if (!this.canvas) return;
      this.ctx = this.canvas.getContext('2d');
      this.symbol = symbol;
      this.resize();
      this.render();
    }

    resize() {
      if (!this.canvas || !this.canvas.parentElement) return;
      const rect = this.canvas.parentElement.getBoundingClientRect();
      const w = Math.max(160, Math.floor(rect.width || 220));
      const h = Math.max(46, Math.floor(rect.height || 54));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
    }

    render() {
      if (!this.canvas || !this.ctx || !global.MarketState) return;
      const inst = global.MarketState.getInstrument
        ? global.MarketState.getInstrument(this.symbol)
        : null;
      if (!inst || !inst.history.length) return;

      const pts = inst.history.slice(-30);
      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;
      ctx.clearRect(0, 0, w, h);

      let minV = inst.openingPrice;
      let maxV = inst.openingPrice;
      pts.forEach((p) => {
        if (p.close < minV) minV = p.close;
        if (p.close > maxV) maxV = p.close;
      });
      const span = maxV - minV || inst.currentPrice * 0.01 || 1;
      minV -= span * 0.12;
      maxV += span * 0.12;
      const range = maxV - minV || 1;

      const padY = 4;
      const plotH = Math.max(20, h - padY * 2);
      const toY = (v) => padY + plotH - ((v - minV) / range) * plotH;
      const step = w / Math.max(1, pts.length - 1);

      // Opening reference dashed line
      const openY = toY(inst.openingPrice);
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 152, 0, 0.45)';
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, openY);
      ctx.lineTo(w, openY);
      ctx.stroke();
      ctx.restore();

      const isUp = inst.pctChange >= 0;
      const col = isUp ? '#00e676' : '#ff3d57';
      const grad = ctx.createLinearGradient(0, padY, 0, padY + plotH);
      grad.addColorStop(0, isUp ? 'rgba(0, 230, 118, 0.28)' : 'rgba(255, 61, 87, 0.28)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

      ctx.beginPath();
      pts.forEach((p, idx) => {
        const x = idx * step;
        const y = toY(p.close);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.lineTo((pts.length - 1) * step, padY + plotH);
      ctx.lineTo(0, padY + plotH);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    }
  }

  class CryptoTerminalChart {
    constructor(canvasId, options) {
      this.canvas = document.getElementById(canvasId);
      if (!this.canvas) return;
      this.ctx = this.canvas.getContext('2d');
      this.options = options || {};
      this.symbol = this.options.symbol || 'BTC';
      this.chartType = this.options.chartType || 'candlestick';
      this.timeframe = this.options.timeframe || 'Full Event';
      this.indicators = Object.assign(
        { volume: true, ma5: false, ma10: false, ma20: false, ema: false },
        this.options.indicators || {}
      );
      this.onHoverOhlc = this.options.onHoverOhlc || null;
      this.crosshair = null;
      this.zoomCount = null;
      this.panOffset = 0;
      this._dragging = false;
      this._dragStartX = 0;
      this._dragStartPan = 0;
      this._bound = false;
      this.initEvents();
      this.resize();
      this.render();
    }

    setSymbol(symbol) {
      if (this.symbol !== symbol) {
        this.symbol = symbol;
        this.zoomCount = null;
        this.panOffset = 0;
      }
      this.render();
    }

    setChartType(type) {
      this.chartType = (type === 'line') ? 'line' : 'candlestick';
      this.render();
    }

    setTimeframe(tf) {
      this.timeframe = String(tf || 'Full Event');
      this.zoomCount = null;
      this.panOffset = 0;
      this.render();
    }

    setIndicators(ind) {
      this.indicators = Object.assign({}, this.indicators, ind || {});
      this.render();
    }

    resetZoom() {
      this.zoomCount = null;
      this.panOffset = 0;
      this.render();
    }

    getCandles() {
      if (!global.CryptoEngine || typeof global.CryptoEngine.getCryptoCandles !== 'function') return [];
      return global.CryptoEngine.getCryptoCandles(this.symbol, this.timeframe);
    }

    zoomBy(factor) {
      const candles = this.getCandles();
      const maxBars = candles.length;
      if (maxBars <= 2) return;
      const baseCount = this.zoomCount || maxBars;
      const next = Math.max(4, Math.min(maxBars, Math.round(baseCount * factor)));
      this.zoomCount = next;
      this.panOffset = Math.min(this.panOffset, Math.max(0, maxBars - next));
      this.render();
    }

    initEvents() {
      if (!this.canvas || this._bound) return;
      this._bound = true;

      this._onMouseDown = (e) => {
        this._dragging = true;
        this._dragStartX = e.clientX;
        this._dragStartPan = this.panOffset;
        this.canvas.style.cursor = 'grabbing';
      };

      this._onMouseUp = () => {
        if (this._dragging) {
          this._dragging = false;
          if (this.canvas) this.canvas.style.cursor = 'crosshair';
        }
      };

      this._onMouseMove = (e) => {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        if (this._dragging) {
          const candles = this.getCandles();
          const maxBars = candles.length;
          const visibleCount = Math.min(maxBars, this.zoomCount || maxBars);
          if (visibleCount > 1) {
            const pxPerBar = Math.max(4, (this.canvas.width - 84) / visibleCount);
            const deltaBars = Math.round((e.clientX - this._dragStartX) / pxPerBar);
            this.panOffset = Math.max(0, Math.min(maxBars - visibleCount, this._dragStartPan + deltaBars));
          }
        }

        this.crosshair = { x, y };
        this.render();
      };

      this._onMouseLeave = () => {
        this.crosshair = null;
        this.render();
      };

      this._onWheel = (e) => {
        e.preventDefault();
        this.zoomBy(e.deltaY < 0 ? 0.85 : 1.18);
      };

      this._onResize = () => {
        if (this.canvas && this.canvas.isConnected === false) {
          this.destroy();
          return;
        }
        this.resize();
        this.render();
      };

      this.canvas.addEventListener('mousedown', this._onMouseDown);
      if (typeof window.addEventListener === 'function') window.addEventListener('mouseup', this._onMouseUp);
      this.canvas.addEventListener('mousemove', this._onMouseMove);
      this.canvas.addEventListener('mouseleave', this._onMouseLeave);
      this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
      if (typeof window.addEventListener === 'function') window.addEventListener('resize', this._onResize);
    }

    destroy() {
      if (!this._bound) return;
      this._bound = false;
      if (this.canvas && typeof this.canvas.removeEventListener === 'function') {
        this.canvas.removeEventListener('mousedown', this._onMouseDown);
        this.canvas.removeEventListener('mousemove', this._onMouseMove);
        this.canvas.removeEventListener('mouseleave', this._onMouseLeave);
        this.canvas.removeEventListener('wheel', this._onWheel);
      }
      if (typeof window.removeEventListener === 'function') {
        window.removeEventListener('mouseup', this._onMouseUp);
        window.removeEventListener('resize', this._onResize);
      }
      this.canvas = null;
      this.ctx = null;
    }

    resize() {
      if (!this.canvas || !this.canvas.parentElement) return;
      const rect = this.canvas.parentElement.getBoundingClientRect();
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(240, Math.floor(rect.height || 340));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
    }

    render() {
      if (!this.canvas || !this.ctx || !global.MarketState) return;
      const coin = global.MarketState.getCryptoCoin
        ? global.MarketState.getCryptoCoin(this.symbol)
        : null;
      if (!coin) return;

      const fullHistory = this.getCandles();
      const totalLen = fullHistory.length;
      if (!totalLen) return;

      const windowCount = Math.min(totalLen, this.zoomCount || totalLen);
      const maxPan = Math.max(0, totalLen - windowCount);
      const safePan = Math.max(0, Math.min(maxPan, this.panOffset));
      const endIdx = totalLen - safePan;
      const startIdx = Math.max(0, endIdx - windowCount);
      const candles = fullHistory.slice(startIdx, endIdx);
      if (!candles.length) return;

      const Tech = global.TechnicalsEngine;
      const closes = fullHistory.map((c) => c.close);
      const ma5Full = (this.indicators.ma5 && Tech && totalLen >= 5) ? Tech.calcSMASeries(closes, 5) : null;
      const ma10Full = (this.indicators.ma10 && Tech && totalLen >= 10) ? Tech.calcSMASeries(closes, 10) : null;
      const ma20Full = (this.indicators.ma20 && Tech && totalLen >= 20) ? Tech.calcSMASeries(closes, 20) : null;
      const emaFull = (this.indicators.ema && Tech && totalLen >= 12) ? Tech.calcEMASeries(closes, 12) : null;

      const ctx = this.ctx;
      const w = this.canvas.width;
      const h = this.canvas.height;
      ctx.clearRect(0, 0, w, h);

      const showVol = Boolean(this.indicators.volume);
      const rightPad = 92;
      const bottomTimeH = 22;
      const volH = showVol ? Math.max(54, Math.floor(h * 0.2)) : 0;
      const topPad = 14;
      const plotW = Math.max(120, w - rightPad);
      const chartH = Math.max(110, h - bottomTimeH - volH - topPad - (showVol ? 8 : 0));
      const chartTop = topPad;
      const chartBottom = chartTop + chartH;
      const volTop = chartBottom + 8;

      let minPrice = coin.openingPrice;
      let maxPrice = coin.openingPrice;
      let maxVol = 0;
      let highestBar = { idx: 0, val: -Infinity };
      let lowestBar = { idx: 0, val: Infinity };

      candles.forEach((c, i) => {
        if (c.low < minPrice) minPrice = c.low;
        if (c.high > maxPrice) maxPrice = c.high;
        if (c.high > highestBar.val) highestBar = { idx: i, val: c.high };
        if (c.low < lowestBar.val) lowestBar = { idx: i, val: c.low };
        if (c.volume > maxVol) maxVol = c.volume;

        const gIdx = startIdx + i;
        [ma5Full, ma10Full, ma20Full, emaFull].forEach((arr) => {
          if (arr && arr[gIdx] !== null) {
            minPrice = Math.min(minPrice, arr[gIdx]);
            maxPrice = Math.max(maxPrice, arr[gIdx]);
          }
        });
      });

      const flatSpan = Math.max(coin.currentPrice * 0.008, 0.5);
      const rawSpan = (maxPrice - minPrice) > 0 ? (maxPrice - minPrice) : flatSpan;
      const pad = rawSpan * 0.14;
      if ((maxPrice - minPrice) === 0) {
        minPrice = coin.currentPrice - flatSpan;
        maxPrice = coin.currentPrice + flatSpan;
      } else {
        minPrice -= pad;
        maxPrice += pad;
      }
      const priceRange = maxPrice - minPrice || 1;
      const priceToY = (p) => chartTop + chartH - ((p - minPrice) / priceRange) * chartH;

      // Subtle Horizontal Grid & Right Y-Axis Labels
      ctx.strokeStyle = '#191e26';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      for (let i = 0; i <= 5; i++) {
        const y = chartTop + (chartH * i) / 5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(plotW, y);
        ctx.stroke();

        const p = maxPrice - (priceRange * i) / 5;
        ctx.fillStyle = '#8b949e';
        ctx.font = '10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText('₹' + formatPrice(p), plotW + 6, y + 3);
      }
      ctx.setLineDash([]);

      // Right axis separator
      ctx.strokeStyle = '#21262d';
      ctx.beginPath();
      ctx.moveTo(plotW, chartTop);
      ctx.lineTo(plotW, h - bottomTimeH);
      ctx.stroke();

      const count = candles.length;
      const stepW = plotW / Math.max(1, count);
      const bodyW = count === 1 ? 16 : Math.max(Math.min(stepW * 0.66, 16), 3);
      const centerX = (idx) => (count === 1 ? plotW * 0.5 : idx * stepW + stepW / 2);

      // Vertical time gridlines + bottom labels
      const labelEvery = Math.max(1, Math.floor(count / 6));
      ctx.font = '10px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      candles.forEach((c, idx) => {
        if (idx % labelEvery === 0 || idx === count - 1) {
          const x = centerX(idx);
          ctx.strokeStyle = '#14181f';
          ctx.beginPath();
          ctx.moveTo(x, chartTop);
          ctx.lineTo(x, chartBottom);
          ctx.stroke();

          ctx.fillStyle = '#8b949e';
          ctx.fillText(formatTimeLabel(c.time), Math.min(plotW - 20, Math.max(20, x)), h - 6);
        }
      });

      // Opening Price Reference Line
      const openRefY = priceToY(coin.openingPrice);
      if (openRefY >= chartTop && openRefY <= chartBottom) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 152, 0, 0.65)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(0, openRefY);
        ctx.lineTo(plotW, openRefY);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = 'rgba(255, 152, 0, 0.14)';
        ctx.fillRect(6, Math.max(chartTop + 2, openRefY - 15), 132, 13);
        ctx.fillStyle = '#ff9800';
        ctx.font = 'bold 9px "IBM Plex Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`OPEN ₹${formatPrice(coin.openingPrice)}`, 10, Math.max(chartTop + 12, openRefY - 5));
        ctx.restore();
      }

      // Main Price Series (Candlestick or Line)
      if (this.chartType === 'line') {
        const isUpOverall = coin.currentPrice >= coin.openingPrice;
        const lineColor = isUpOverall ? '#00e676' : '#ff3d57';
        if (count === 1) {
          const x = centerX(0);
          const y = priceToY(candles[0].close);
          ctx.fillStyle = lineColor;
          ctx.beginPath();
          ctx.arc(x, y, 4.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.beginPath();
          candles.forEach((c, idx) => {
            const x = centerX(idx);
            const y = priceToY(c.close);
            if (idx === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.strokeStyle = lineColor;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      } else {
        candles.forEach((c, idx) => {
          const x = centerX(idx);
          const isBull = c.close >= c.open;
          const color = isBull ? '#00e676' : '#ff3d57';
          const highY = priceToY(c.high);
          const lowY = priceToY(c.low);
          const openY = priceToY(c.open);
          const closeY = priceToY(c.close);

          ctx.strokeStyle = color;
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(x, highY);
          ctx.lineTo(x, lowY);
          ctx.stroke();

          const topY = Math.min(openY, closeY);
          const bH = Math.max(Math.abs(openY - closeY), 2);
          ctx.fillStyle = color;
          ctx.fillRect(x - bodyW / 2, topY, bodyW, bH);
        });
      }

      // Overlay Moving Averages (MA 5, MA 10, MA 20, EMA)
      const drawOverlay = (arr, color) => {
        if (!arr) return;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        let started = false;
        candles.forEach((_c, idx) => {
          const val = arr[startIdx + idx];
          if (val === null) return;
          const x = centerX(idx);
          const y = priceToY(val);
          if (!started) { ctx.moveTo(x, y); started = true; }
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.restore();
      };
      drawOverlay(ma5Full, '#f59e0b');
      drawOverlay(ma10Full, '#a855f7');
      drawOverlay(ma20Full, '#00e5ff');
      drawOverlay(emaFull, '#38bdf8');

      // High / Low badges when >1 distinct prices
      if (highestBar.val > lowestBar.val) {
        ctx.save();
        ctx.font = 'bold 9px "IBM Plex Mono", monospace';
        const hiX = centerX(highestBar.idx);
        const hiY = priceToY(highestBar.val);
        ctx.fillStyle = '#00e676';
        ctx.textAlign = hiX > plotW - 90 ? 'right' : 'left';
        ctx.fillText(`H: ₹${formatPrice(highestBar.val)}`, hiX + (hiX > plotW - 90 ? -4 : 4), Math.max(chartTop + 10, hiY - 4));

        const loX = centerX(lowestBar.idx);
        const loY = priceToY(lowestBar.val);
        ctx.fillStyle = '#ff3d57';
        ctx.textAlign = loX > plotW - 90 ? 'right' : 'left';
        ctx.fillText(`L: ₹${formatPrice(lowestBar.val)}`, loX + (loX > plotW - 90 ? -4 : 4), Math.min(chartBottom - 4, loY + 11));
        ctx.restore();
      }

      // Current Price Horizontal Dashed Line & Right Axis Badge
      const curY = priceToY(coin.currentPrice);
      if (curY >= chartTop && curY <= chartBottom) {
        const isUp = coin.currentPrice >= coin.openingPrice;
        const curCol = isUp ? '#00e676' : '#ff3d57';
        ctx.save();
        ctx.strokeStyle = curCol;
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(0, curY);
        ctx.lineTo(plotW, curY);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = curCol;
        ctx.fillRect(plotW + 2, curY - 9, rightPad - 4, 18);
        ctx.fillStyle = '#060708';
        ctx.font = 'bold 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText('₹' + formatPrice(coin.currentPrice), plotW + 6, curY + 3);
        ctx.restore();
      }

      // Volume Sub-Panel (Strict Genuine Simulated/Executed Volume)
      if (showVol && volH > 0) {
        ctx.save();
        ctx.strokeStyle = '#21262d';
        ctx.beginPath();
        ctx.moveTo(0, volTop);
        ctx.lineTo(plotW, volTop);
        ctx.stroke();

        ctx.fillStyle = '#8b949e';
        ctx.font = '9px "IBM Plex Mono", monospace';
        ctx.textAlign = 'left';
        const curVolTotal = candles.reduce((s, c) => s + Number(c.volume || 0), 0);
        ctx.fillText(`VOL (${coin.symbol}): ${curVolTotal.toLocaleString('en-IN', { maximumFractionDigits: coin.qtyDecimals || 4 })}`, 6, volTop + 12);

        if (maxVol > 0) {
          candles.forEach((c, idx) => {
            if (!c.volume) return;
            const x = centerX(idx);
            const isBull = c.close >= c.open;
            const barH = Math.max(2, (c.volume / maxVol) * (volH - 18));
            ctx.fillStyle = isBull ? 'rgba(0, 230, 118, 0.48)' : 'rgba(255, 61, 87, 0.48)';
            ctx.fillRect(x - bodyW / 2, volTop + volH - barH, bodyW, barH);
          });
          ctx.fillStyle = '#8b949e';
          ctx.fillText(maxVol.toFixed(Math.min(2, coin.qtyDecimals || 2)), plotW + 6, volTop + 14);
        } else {
          ctx.fillStyle = '#484f58';
          ctx.fillText('Awaiting market ticks / trades', 6, volTop + 28);
        }
        ctx.restore();
      }

      // Crosshair + OHLC Callback
      let activeCandle = candles[candles.length - 1];
      let activeGlobalIdx = endIdx - 1;
      if (this.crosshair && this.crosshair.x <= plotW) {
        const hoverIdx = count === 1 ? 0 : Math.min(count - 1, Math.max(0, Math.floor(this.crosshair.x / stepW)));
        activeCandle = candles[hoverIdx];
        activeGlobalIdx = startIdx + hoverIdx;
        const snapX = centerX(hoverIdx);
        const y = this.crosshair.y;

        ctx.save();
        ctx.strokeStyle = '#8b949e';
        ctx.setLineDash([2, 2]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(snapX, chartTop);
        ctx.lineTo(snapX, h - bottomTimeH);
        ctx.stroke();

        if (y >= chartTop && y <= chartBottom) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(plotW, y);
          ctx.stroke();

          const hoverPrice = maxPrice - ((y - chartTop) / chartH) * priceRange;
          ctx.setLineDash([]);
          ctx.fillStyle = '#00e5ff';
          ctx.fillRect(plotW + 2, y - 9, rightPad - 4, 18);
          ctx.fillStyle = '#000';
          ctx.font = 'bold 10px "IBM Plex Mono", monospace';
          ctx.textAlign = 'left';
          ctx.fillText('₹' + formatPrice(hoverPrice), plotW + 6, y + 3);
        }
        ctx.setLineDash([]);

        if (activeCandle) {
          const boxW = 216;
          const boxH = 82;
          const boxX = snapX + 14 + boxW > plotW ? Math.max(8, snapX - boxW - 14) : snapX + 14;
          const boxY = chartTop + 6;
          ctx.fillStyle = 'rgba(11, 14, 19, 0.94)';
          ctx.strokeStyle = '#30363d';
          ctx.fillRect(boxX, boxY, boxW, boxH);
          ctx.strokeRect(boxX, boxY, boxW, boxH);

          ctx.font = 'bold 10px "IBM Plex Mono", monospace';
          ctx.fillStyle = '#00e5ff';
          ctx.fillText(`${coin.pair} • ${formatTimeLabel(activeCandle.time)}`, boxX + 8, boxY + 15);
          ctx.font = '10px "IBM Plex Mono", monospace';
          ctx.fillStyle = '#e6edf3';
          ctx.fillText(`O: ₹${formatPrice(activeCandle.open)}  H: ₹${formatPrice(activeCandle.high)}`, boxX + 8, boxY + 31);
          ctx.fillText(`L: ₹${formatPrice(activeCandle.low)}  C: ₹${formatPrice(activeCandle.close)}`, boxX + 8, boxY + 46);
          ctx.fillStyle = '#8b949e';
          ctx.fillText(`Vol: ${Number(activeCandle.volume || 0).toFixed(Math.min(3, coin.qtyDecimals || 3))} ${coin.symbol}`, boxX + 8, boxY + 61);
          const chg = activeCandle.close - activeCandle.open;
          const chgPct = activeCandle.open > 0 ? (chg / activeCandle.open) * 100 : 0;
          ctx.fillStyle = chg >= 0 ? '#00e676' : '#ff3d57';
          ctx.fillText(`Candle: ${chg >= 0 ? '+' : ''}₹${formatPrice(chg)} (${chgPct >= 0 ? '+' : ''}${chgPct.toFixed(2)}%)`, boxX + 8, boxY + 75);
        }
        ctx.restore();
      }

      if (typeof this.onHoverOhlc === 'function' && activeCandle) {
        this.onHoverOhlc({
          candle: activeCandle,
          timeStr: formatTimeLabel(activeCandle.time),
          ma5: ma5Full ? ma5Full[activeGlobalIdx] : null,
          ma10: ma10Full ? ma10Full[activeGlobalIdx] : null,
          ma20: ma20Full ? ma20Full[activeGlobalIdx] : null,
          ema: emaFull ? emaFull[activeGlobalIdx] : null,
          totalBars: totalLen
        });
      }
    }
  }

  global.StockMarketChart = StockMarketChart;
  global.IndexLineChart = IndexLineChart;
  global.MiniSparklineChart = MiniSparklineChart;
  global.CandlestickChart = CandlestickChart;
  global.CryptoTerminalChart = CryptoTerminalChart;
})(typeof window !== 'undefined' ? window : globalThis);
