/**
 * Black Swan Terminal - Curated Real-World Photography & Terminal Trace Library
 * Maps every market instrument (20 Stocks, 10 Crypto, 6 Commodities, 36 Properties + 3 REITs,
 * 36 Bonds + SIPs + FDs, 18 Mutual Funds, 24 ETFs, 7 Forex pairs, 15 Money Market, 2 Indices)
 * to local corporate, infrastructure, property, and commodity photography in assets/entities/
 * plus real-history SVG candlestick background traces with graceful zero-broken-image fallback.
 */
(function (global) {
  'use strict';

  const CATEGORY_THEMES = {
    EQUITY: { accent: '#5ea4b3', accentSoft: 'rgba(94, 164, 179, 0.16)', tint: 'rgba(94, 164, 179, 0.06)' },
    CRYPTO: { accent: '#62a6b4', accentSoft: 'rgba(98, 166, 180, 0.16)', tint: 'rgba(98, 166, 180, 0.06)' },
    COMMODITY: { accent: '#d2a154', accentSoft: 'rgba(210, 161, 84, 0.16)', tint: 'rgba(210, 161, 84, 0.06)' },
    REAL_ESTATE: { accent: '#6ab390', accentSoft: 'rgba(106, 179, 144, 0.15)', tint: 'rgba(106, 179, 144, 0.055)' },
    REIT: { accent: '#6ab390', accentSoft: 'rgba(106, 179, 144, 0.15)', tint: 'rgba(106, 179, 144, 0.055)' },
    BOND: { accent: '#c99b52', accentSoft: 'rgba(201, 155, 82, 0.15)', tint: 'rgba(201, 155, 82, 0.055)' },
    FIXED_INCOME: { accent: '#c99b52', accentSoft: 'rgba(201, 155, 82, 0.15)', tint: 'rgba(201, 155, 82, 0.055)' },
    MUTUAL_FUND: { accent: '#7999c4', accentSoft: 'rgba(121, 153, 196, 0.15)', tint: 'rgba(121, 153, 196, 0.055)' },
    ETF: { accent: '#5aa6b8', accentSoft: 'rgba(90, 166, 184, 0.16)', tint: 'rgba(90, 166, 184, 0.06)' },
    FOREX: { accent: '#66a9a2', accentSoft: 'rgba(102, 169, 162, 0.15)', tint: 'rgba(102, 169, 162, 0.055)' },
    MONEY_MARKET: { accent: '#7ca69c', accentSoft: 'rgba(124, 166, 156, 0.15)', tint: 'rgba(124, 166, 156, 0.05)' },
    INDEX: { accent: '#6a9fd1', accentSoft: 'rgba(106, 159, 209, 0.16)', tint: 'rgba(106, 159, 209, 0.06)' }
  };

  const STOCK_PHOTOS = {
    HDFCBANK: { url: 'assets/entities/stock-HDFCBANK.jpg', pos: 'center 24%' },
    ICICIBANK: { url: 'assets/entities/stock-ICICIBANK.jpg', pos: 'center center' },
    SBIN: { url: 'assets/entities/stock-SBIN.jpg', pos: 'center 35%' },
    TCS: { url: 'assets/entities/stock-TCS.jpg', pos: 'center center' },
    INFY: { url: 'assets/entities/stock-INFY.jpg', pos: 'center 42%' },
    WIPRO: { url: 'assets/entities/stock-WIPRO.jpg', pos: 'center center' },
    MARUTI: { url: 'assets/entities/stock-MARUTI.jpg', pos: 'center center' },
    'M&M': { url: 'assets/entities/stock-MM.jpg', pos: 'center center' },
    TATAMOTORS: { url: 'assets/entities/stock-TATAMOTORS.jpg', pos: 'center center' },
    SUNPHARMA: { url: 'assets/entities/stock-SUNPHARMA.jpg', pos: 'center center' },
    CIPLA: { url: 'assets/entities/stock-CIPLA.jpg', pos: 'center center' },
    RELIANCE: { url: 'assets/entities/stock-RELIANCE.jpg', pos: 'center 48%' },
    ONGC: { url: 'assets/entities/stock-ONGC.jpg', pos: 'center 45%' },
    NTPC: { url: 'assets/entities/stock-NTPC.jpg', pos: 'center center' },
    HINDUNILVR: { url: 'assets/entities/stock-HINDUNILVR.jpg', pos: 'center center' },
    ITC: { url: 'assets/entities/stock-ITC.jpg', pos: 'center 35%' },
    TATASTEEL: { url: 'assets/entities/stock-TATASTEEL.jpg', pos: 'center 52%' },
    HINDALCO: { url: 'assets/entities/stock-HINDALCO.jpg', pos: 'center center' },
    BHARTIARTL: { url: 'assets/entities/stock-BHARTIARTL.jpg', pos: 'center 14%' },
    LT: { url: 'assets/entities/stock-LT.jpg', pos: 'center 32%' }
  };

  const COMMODITY_PHOTOS = {
    GOLD: { url: 'assets/entities/comm-GOLD.jpg', pos: 'center center' },
    SILVER: { url: 'assets/entities/comm-SILVER.jpg', pos: 'center center' },
    CRUDE: { url: 'assets/entities/comm-CRUDE.jpg', pos: 'center 48%' },
    NATGAS: { url: 'assets/entities/comm-NATGAS.jpg', pos: 'center center' },
    COPPER: { url: 'assets/entities/comm-COPPER.jpg', pos: 'center 25%' },
    ALUMINIUM: { url: 'assets/entities/comm-ALUMINIUM.jpg', pos: 'center center' }
  };

  const CRYPTO_PHOTOS = {
    BTC: { url: 'assets/entities/crypto-INFRA.jpg', pos: 'center center' },
    ETH: { url: 'assets/entities/crypto-ALT.jpg', pos: 'center center' },
    BNB: { url: 'assets/entities/crypto-VAULT.jpg', pos: '56% 45%' },
    SOL: { url: 'assets/entities/crypto-ALT.jpg', pos: 'right center' },
    XRP: { url: 'assets/entities/crypto-INFRA.jpg', pos: 'left center' },
    ADA: { url: 'assets/entities/crypto-VAULT.jpg', pos: '56% 45%' },
    AVAX: { url: 'assets/entities/crypto-ALT.jpg', pos: 'center center' },
    DOT: { url: 'assets/entities/crypto-INFRA.jpg', pos: 'center center' },
    LINK: { url: 'assets/entities/crypto-VAULT.jpg', pos: '56% 45%' },
    DOGE: { url: 'assets/entities/crypto-INFRA.jpg', pos: 'center center' }
  };

  function getCategoryTheme(assetType, categoryOrSector) {
    const typeKey = String(assetType || 'EQUITY').toUpperCase().replace(/[\s-]+/g, '_');
    const sub = String(categoryOrSector || '').toUpperCase();
    if (typeKey === 'COMMODITY') {
      if (sub.includes('GOLD') || sub.includes('PRECIOUS')) {
        return { accent: '#d2a154', accentSoft: 'rgba(210, 161, 84, 0.18)', tint: 'rgba(210, 161, 84, 0.065)' };
      }
      if (sub.includes('SILVER')) {
        return { accent: '#9fb0c4', accentSoft: 'rgba(159, 176, 196, 0.16)', tint: 'rgba(159, 176, 196, 0.055)' };
      }
      if (sub.includes('ENERGY') || sub.includes('CRUDE') || sub.includes('GAS')) {
        return { accent: '#5fa1b5', accentSoft: 'rgba(95, 161, 181, 0.16)', tint: 'rgba(95, 161, 181, 0.06)' };
      }
      if (sub.includes('COPPER')) {
        return { accent: '#c9825b', accentSoft: 'rgba(201, 130, 91, 0.16)', tint: 'rgba(201, 130, 91, 0.055)' };
      }
    }
    if (typeKey === 'BOND' || typeKey === 'FIXED_INCOME') {
      if (sub.includes('GREEN') || sub.includes('ESG')) {
        return { accent: '#5ea882', accentSoft: 'rgba(94, 168, 130, 0.16)', tint: 'rgba(94, 168, 130, 0.055)' };
      }
      if (sub.includes('GOV') || sub.includes('SDL') || sub.includes('SOVEREIGN')) {
        return { accent: '#cfa15a', accentSoft: 'rgba(207, 161, 90, 0.16)', tint: 'rgba(207, 161, 90, 0.055)' };
      }
    }
    return CATEGORY_THEMES[typeKey] || CATEGORY_THEMES.EQUITY;
  }

  function escAttr(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function normKey(s) {
    return String(s || '').toUpperCase().replace('/INR', '').trim();
  }

  function resolvePhotoMeta(opts) {
    const o = opts || {};
    const t = String(o.assetType || 'EQUITY').toUpperCase().replace(/[\s-]+/g, '_');
    const sym = normKey(o.symbol || o.id);
    const sub = String(o.category || o.sector || '').toUpperCase();

    if (o.photoUrl) {
      return { url: o.photoUrl, pos: o.photoPos || 'center center' };
    }

    if (t === 'EQUITY' || t === 'STOCK') {
      if (STOCK_PHOTOS[sym]) return STOCK_PHOTOS[sym];
      return { url: 'assets/entities/mf-ASSET.jpg', pos: 'center center' };
    }
    if (t === 'COMMODITY') {
      if (COMMODITY_PHOTOS[sym]) return COMMODITY_PHOTOS[sym];
      return { url: 'assets/entities/comm-GOLD.jpg', pos: 'center center' };
    }
    if (t === 'CRYPTO') {
      if (CRYPTO_PHOTOS[sym]) return CRYPTO_PHOTOS[sym];
      return { url: 'assets/entities/crypto-INFRA.jpg', pos: 'center center' };
    }
    if (t === 'REAL_ESTATE' || t === 'PROPERTY') {
      if (sub.includes('INDUSTRIAL') || sub.includes('LOGISTIC') || sym.includes('IND')) {
        return { url: 'assets/entities/re-INDUSTRIAL.jpg', pos: 'center center' };
      }
      if (sub.includes('COMMERCIAL') || sym.includes('COM')) {
        return { url: 'assets/entities/re-COMMERCIAL.jpg', pos: 'center center' };
      }
      return { url: 'assets/entities/re-RESIDENTIAL.jpg', pos: 'center 35%' };
    }
    if (t === 'REIT') {
      return { url: 'assets/entities/re-REIT.jpg', pos: 'center 42%' };
    }
    if (t === 'BOND' || t === 'FIXED_INCOME') {
      if (sub.includes('FD')) return { url: 'assets/entities/bond-FD.jpg', pos: 'center center' };
      if (sub.includes('SIP')) return { url: 'assets/entities/mf-ASSET.jpg', pos: 'center center' };
      if (sub.includes('GOV') || sub.includes('SDL') || sym.includes('GSEC') || sym.includes('SDL')) {
        return { url: 'assets/entities/bond-GOV.jpg', pos: 'center 32%' };
      }
      return { url: 'assets/entities/bond-CORP.jpg', pos: 'center center' };
    }
    if (t === 'MONEY_MARKET') {
      if (sub.includes('TREASURY') || sub.includes('T-BILL') || sym.startsWith('TBR')) {
        return { url: 'assets/entities/bond-GOV.jpg', pos: 'center 32%' };
      }
      return { url: 'assets/entities/mm-TREASURY.jpg', pos: 'center center' };
    }
    if (t === 'MUTUAL_FUND') {
      if (sub.includes('GOLD')) return { url: 'assets/entities/comm-GOLD.jpg', pos: 'center center' };
      if (sub.includes('DEBT') || sub.includes('LIQUID') || sub.includes('GILT')) {
        return { url: 'assets/entities/bond-GOV.jpg', pos: 'center 32%' };
      }
      if (sub.includes('INTERNATIONAL') || sub.includes('GLOBAL')) {
        return { url: 'assets/entities/etf-GLOBAL.jpg', pos: 'center center' };
      }
      return { url: 'assets/entities/mf-ASSET.jpg', pos: 'center 35%' };
    }
    if (t === 'ETF') {
      if (sub.includes('COMMODITY') || sym.includes('GOLD')) return { url: 'assets/entities/comm-GOLD.jpg', pos: 'center center' };
      if (sub.includes('DEBT') || sym.includes('GILT') || sym.includes('LIQ')) return { url: 'assets/entities/bond-GOV.jpg', pos: 'center 32%' };
      if (sub.includes('INTERNATIONAL')) return { url: 'assets/entities/etf-GLOBAL.jpg', pos: 'center center' };
      return { url: 'assets/entities/etf-BASKET.jpg', pos: 'center 35%' };
    }
    if (t === 'FOREX') {
      if (sym.includes('USD') || sym.includes('EUR') || sym.includes('GBP')) {
        return sym.includes('INR')
          ? { url: 'assets/entities/fx-DESK.jpg', pos: 'center 28%' }
          : { url: 'assets/entities/bond-CORP.jpg', pos: 'center center' };
      }
      return { url: 'assets/entities/fx-DESK.jpg', pos: 'center 28%' };
    }
    if (t === 'INDEX') {
      if (sym.includes('SENSEX') || sym.includes('BSE')) {
        return { url: 'assets/entities/index-BSE.jpg', pos: 'center 38%' };
      }
      return { url: 'assets/entities/index-NSE.jpg', pos: 'center 42%' };
    }

    // Fallback: if data-URI property SVG is passed explicitly without category photo override
    if (o.imageUrl) {
      return { url: o.imageUrl, pos: 'center center' };
    }
    return { url: 'assets/entities/mf-ASSET.jpg', pos: 'center center' };
  }

  /**
   * Renders a restrained low-opacity candlestick & trend line backdrop strictly from real simulation history.
   */
  function extractPointValue(pt) {
    if (!pt || typeof pt !== 'object') return NaN;
    if (pt.close != null) return Number(pt.close);
    if (pt.price != null) return Number(pt.price);
    if (pt.nav != null) return Number(pt.nav);
    if (pt.value != null) return Number(pt.value);
    return NaN;
  }

  function renderCandlestickTrace(history) {
    if (!Array.isArray(history) || history.length < 2) return '';
    const slice = history.slice(-18);
    let min = Infinity;
    let max = -Infinity;
    slice.forEach((c) => {
      const val = extractPointValue(c);
      const h = Number(c.high != null ? c.high : val);
      const l = Number(c.low != null ? c.low : val);
      if (Number.isFinite(h) && h > max) max = h;
      if (Number.isFinite(l) && l < min) min = l;
    });
    if (!Number.isFinite(min) || !Number.isFinite(max)) return '';
    const span = max - min || Math.max(1, max * 0.01);
    const W = 220;
    const H = 120;
    const padY = 14;
    const toY = (v) => padY + (1 - (v - min) / span) * (H - padY * 2);
    const step = W / slice.length;

    const bars = slice.map((c, idx) => {
      const cl = extractPointValue(c);
      const prevCl = idx > 0 ? extractPointValue(slice[idx - 1]) : cl;
      const o = Number(c.open != null ? c.open : prevCl);
      const h = Number(c.high != null ? c.high : Math.max(o, cl));
      const l = Number(c.low != null ? c.low : Math.min(o, cl));
      if (![o, h, l, cl].every(Number.isFinite)) return '';
      const up = cl >= o;
      const col = up ? '#44a878' : '#b85460';
      const x = idx * step + step * 0.5;
      const yTop = toY(Math.max(o, cl));
      const yBot = toY(Math.min(o, cl));
      const bodyH = Math.max(2, yBot - yTop);
      return `<line x1="${x.toFixed(1)}" y1="${toY(h).toFixed(1)}" x2="${x.toFixed(1)}" y2="${toY(l).toFixed(1)}" stroke="${col}" stroke-opacity="0.45" stroke-width="1"/><rect x="${(x - 2.6).toFixed(1)}" y="${yTop.toFixed(1)}" width="5.2" height="${bodyH.toFixed(1)}" rx="0.8" fill="${col}" fill-opacity="0.48"/>`;
    }).join('');

    const pts = slice.map((c, idx) => {
      const x = idx * step + step * 0.5;
      const y = toY(extractPointValue(c));
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');

    return `
      <div class="bs-ev-candles" aria-hidden="true">
        <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
          <line x1="0" y1="35" x2="${W}" y2="35" stroke="#ffffff" stroke-opacity="0.06" stroke-dasharray="3 4"/>
          <line x1="0" y1="70" x2="${W}" y2="70" stroke="#ffffff" stroke-opacity="0.06" stroke-dasharray="3 4"/>
          <polyline points="${pts}" fill="none" stroke="#5ea4b3" stroke-opacity="0.52" stroke-width="1.2"/>
          ${bars}
        </svg>
      </div>
    `;
  }

  function onImgError(imgEl) {
    if (!imgEl) return;
    imgEl.style.display = 'none';
    if (imgEl.parentElement) {
      imgEl.parentElement.classList.add('is-fallback');
    }
  }

  /**
   * Renders right-side blended entity photography + subtle simulation candlestick backdrop.
   */
  function renderCardVisual(opts) {
    const o = opts || {};
    const meta = resolvePhotoMeta(o);
    let hist = Array.isArray(o.history) ? o.history : null;
    if (!hist && o.showCandles !== false && global.MarketState && (o.symbol || o.id)) {
      const inst = global.MarketState.getInstrument(o.symbol || o.id);
      if (inst) hist = inst.history || inst.navHistory || inst.yieldHistory || null;
    }
    const candleHtml = hist ? renderCandlestickTrace(hist) : '';

    return `
      ${candleHtml}
      <div class="bs-ev-photo" aria-hidden="true">
        <img src="${escAttr(meta.url)}" alt="" loading="lazy" decoding="async" draggable="false" style="object-position:${escAttr(meta.pos)};" onerror="if(window.EntityVisuals)window.EntityVisuals.onImgError(this)"/>
      </div>
    `;
  }

  /**
   * Renders blended right-anchored real-world photography for instrument detail hero headers.
   */
  function renderHeroVisual(opts) {
    const o = opts || {};
    const meta = resolvePhotoMeta(o);
    return `
      <div class="bs-detail-hero-art" aria-hidden="true">
        <img src="${escAttr(meta.url)}" alt="" loading="eager" decoding="async" draggable="false" style="object-position:${escAttr(meta.pos)};" onerror="if(window.EntityVisuals)window.EntityVisuals.onImgError(this)"/>
      </div>
    `;
  }

  global.EntityVisuals = {
    CATEGORY_THEMES,
    STOCK_PHOTOS,
    COMMODITY_PHOTOS,
    CRYPTO_PHOTOS,
    getCategoryTheme,
    resolvePhotoMeta,
    renderCandlestickTrace,
    renderCardVisual,
    renderHeroVisual,
    onImgError
  };
})(typeof window !== 'undefined' ? window : globalThis);
