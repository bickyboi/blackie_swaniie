/**
 * Black Swan Terminal - Core Application Bootstrap & Router
 */
(function (global) {
  'use strict';

  const { state, getStock, getAllStocks, getCommodity, getAllCommodities, getProperty, getAllProperties, getReit, getAllReits, getBond, getAllBonds, getForexPair, getAllForexPairs, getMoneyMarketInstrument, getAllMoneyMarketInstruments, getMutualFund, getAllMutualFunds, getEtf, getAllEtfs, getCryptoCoin, getAllCryptoCoins } = global.MarketState;

  // Compatibility wrapper for global UI state references
  global.APP_STATE = {
    get activeView() { return state.ui.activeView; },
    set activeView(v) { state.ui.activeView = v; },
    get selectedTicker() { return state.ui.selectedTicker; },
    set selectedTicker(t) { state.ui.selectedTicker = t; }
  };

  function navigateTo(viewId, _legacyOpt = false, ev = null) {
    if (ev && ev.preventDefault) {
      ev.preventDefault();
    }

    let raw = String(viewId || 'dashboard').replace(/^#/, '');

    // Support deep-link hashes like #stock/RELIANCE or #stock/RELIANCE/intelligence
    if (raw.startsWith('stock/')) {
      const parts = raw.slice('stock/'.length).split('/').filter(Boolean);
      const ticker = (parts[0] || '').toUpperCase();
      if (getStock(ticker)) {
        state.ui.selectedTicker = ticker;
      }
      if (parts[1] && parts[1].toLowerCase() === 'intelligence' && global.StockDetailUI && global.StockDetailUI.detailState) {
        global.StockDetailUI.detailState.activeTab = 'intelligence';
      }
      raw = 'stock-detail';
    } else if (raw.startsWith('commodity/')) {
      const sym = raw.slice('commodity/'.length).toUpperCase();
      if (getCommodity(sym)) {
        state.ui.selectedCommodity = sym;
      }
      raw = 'commodity-detail';
    } else if (raw.startsWith('property/')) {
      const pid = raw.slice('property/'.length).toUpperCase();
      if (typeof getProperty === 'function' && getProperty(pid)) {
        state.ui.selectedProperty = pid;
      }
      raw = 'property-detail';
    } else if (raw.startsWith('reit/')) {
      const rid = raw.slice('reit/'.length).toUpperCase();
      if (typeof getReit === 'function' && getReit(rid)) {
        state.ui.selectedReit = rid;
      }
      raw = 'reit-detail';
    } else if (raw.startsWith('bond/')) {
      const bid = raw.slice('bond/'.length).toUpperCase();
      if (typeof getBond === 'function' && getBond(bid)) {
        state.ui.selectedBond = bid;
      }
      raw = 'bond-detail';
    } else if (raw.startsWith('forex/')) {
      const fid = raw.slice('forex/'.length).replace('-', '/').toUpperCase();
      if (typeof getForexPair === 'function' && getForexPair(fid)) {
        state.ui.selectedForexPair = fid;
      }
      raw = 'forex-detail';
    } else if (raw.startsWith('money-market/')) {
      const mid = raw.slice('money-market/'.length).toUpperCase();
      if (typeof getMoneyMarketInstrument === 'function' && getMoneyMarketInstrument(mid)) {
        state.ui.selectedMoneyMarket = mid;
      }
      raw = 'money-market-detail';
    } else if (raw.startsWith('mutual-funds/')) {
      const mfid = raw.slice('mutual-funds/'.length).toUpperCase();
      if (typeof getMutualFund === 'function' && getMutualFund(mfid)) {
        state.ui.selectedMutualFund = mfid;
      }
      raw = 'mutual-fund-detail';
    } else if (raw.startsWith('etf/')) {
      const eid = raw.slice('etf/'.length).toUpperCase();
      if (typeof getEtf === 'function' && getEtf(eid)) {
        state.ui.selectedEtf = eid;
      }
      raw = 'etf-detail';
    } else if (raw.startsWith('crypto/')) {
      const sym = raw.slice('crypto/'.length).toUpperCase().replace('/INR', '');
      if (typeof getCryptoCoin === 'function' && getCryptoCoin(sym)) {
        state.ui.selectedCrypto = sym;
      }
      raw = 'crypto-detail';
    } else if (raw === 'glance' || raw === 'market-glance' || raw === 'markets/glance') {
      raw = 'market-glance';
    } else if (raw === 'compare' || raw === 'stock-compare' || raw.startsWith('compare/')) {
      if (raw.startsWith('compare/')) {
        const parts = raw.slice('compare/'.length).split('/').filter(Boolean);
        if (parts[0] && typeof getStock === 'function' && getStock(parts[0].toUpperCase())) {
          state.ui.compareStockA = parts[0].toUpperCase();
        }
        if (parts[1] && typeof getStock === 'function' && getStock(parts[1].toUpperCase())) {
          state.ui.compareStockB = parts[1].toUpperCase();
        }
      }
      raw = 'stock-compare';
    } else if (raw === 'trade') {
      // Standalone Trade Terminal removed; redirect to Dashboard
      raw = 'dashboard';
    } else if (raw === 'markets') {
      // Opening #markets directly shows only the category rows list first
      state.ui.activeMarketCategory = null;
    } else if (raw.startsWith('markets/')) {
      const cat = raw.slice('markets/'.length);
      state.ui.activeMarketCategory = (cat === 'fixed-income') ? 'bonds' : (cat || null);
      raw = 'markets';
    }

    state.ui.activeView = raw;
    const targetHash = raw === 'stock-detail'
      ? `#stock/${state.ui.selectedTicker}`
      : raw === 'commodity-detail'
        ? `#commodity/${state.ui.selectedCommodity}`
        : raw === 'property-detail'
          ? `#property/${state.ui.selectedProperty}`
          : raw === 'reit-detail'
            ? `#reit/${state.ui.selectedReit}`
            : raw === 'bond-detail'
              ? `#bond/${state.ui.selectedBond}`
              : raw === 'forex-detail'
                ? `#forex/${String(state.ui.selectedForexPair || 'USD/INR').replace('/', '-')}`
                : raw === 'money-market-detail'
                  ? `#money-market/${state.ui.selectedMoneyMarket || 'TBR-001'}`
                  : raw === 'mutual-fund-detail'
                    ? `#mutual-funds/${state.ui.selectedMutualFund || 'MF-EQ-001'}`
                    : raw === 'etf-detail'
                      ? `#etf/${state.ui.selectedEtf || 'ETF-EQ-01'}`
                      : raw === 'crypto-detail'
                        ? `#crypto/${state.ui.selectedCrypto || 'BTC'}`
                        : raw === 'stock-compare'
                          ? `#compare/${state.ui.compareStockA || 'HDFCBANK'}/${state.ui.compareStockB || 'TCS'}`
                          : raw === 'market-glance'
                            ? '#glance'
                            : (raw === 'markets' && state.ui.activeMarketCategory)
                  ? `#markets/${state.ui.activeMarketCategory}`
                  : `#${raw}`;

    try {
      if (global.location.hash !== targetHash) {
        global.history.replaceState(null, null, targetHash);
      }
    } catch (e) {}

    // Highlight active sidebar button (highlight Markets for sub-detail views too)
    const navMatch = (raw === 'stock-detail' || raw === 'stock-compare' || raw === 'commodity-detail' || raw === 'property-detail' || raw === 'reit-detail' || raw === 'bond-detail' || raw === 'forex-detail' || raw === 'money-market-detail' || raw === 'mutual-fund-detail' || raw === 'etf-detail' || raw === 'crypto-detail') ? 'markets' : raw;
    document.querySelectorAll('.nav-item').forEach((el) => {
      if (el.getAttribute('data-view') === navMatch) {
        el.classList.add('active');
      } else {
        el.classList.remove('active');
      }
    });

    // Switch SPA views with strict display isolation
    document.querySelectorAll('.spa-view').forEach((view) => {
      if (view.id === `view-${raw}`) {
        view.classList.add('active-view');
        view.style.setProperty('display', 'flex', 'important');
      } else {
        view.classList.remove('active-view');
        view.style.setProperty('display', 'none', 'important');
      }
    });

    // Render view-specific dynamic UI
    if (global.MarketsUI) {
      global.MarketsUI.renderAll();
    }

    const viewport = document.getElementById('app-viewport');
    if (viewport) viewport.scrollTop = 0;
  }

  function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    const borderCol = type === 'error' ? 'border-[#ff3d57]' : type === 'warning' ? 'border-[#ff9800]' : 'border-[#00e5ff]';
    const icon = type === 'error' ? 'error' : type === 'warning' ? 'warning' : 'check_circle';
    const iconCol = type === 'error' ? 'text-[#ff3d57]' : type === 'warning' ? 'text-[#ff9800]' : 'text-[#00e5ff]';

    toast.className = `flex items-center gap-3 bg-[#0e1013] border-l-4 ${borderCol} border border-[#21262d] px-4 py-3 rounded shadow-2xl text-[13px] pointer-events-auto transition-all duration-300`;
    toast.innerHTML = `
      <span class="material-symbols-outlined ${iconCol} text-[18px]">${icon}</span>
      <span class="text-on-surface flex-1"></span>
      <button class="text-on-surface-variant hover:text-white" onclick="this.parentElement.remove()"><span class="material-symbols-outlined text-[16px]">close</span></button>
    `;
    toast.querySelector('span.flex-1').textContent = message;

    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      setTimeout(() => toast.remove(), 300);
    }, 4000);
  }

  // Quick order execution wrapper using centralized TradingEngine
  function executeOrder(side, symbol, qty, _price, orderType = 'MARKET', limitPrice = null) {
    const stock = getStock(String(symbol || '').toUpperCase());
    if (!stock) {
      showToast(`Unknown ticker: ${symbol}`, 'error');
      return;
    }
    const res = global.TradingEngine.placeOrder({
      side,
      ticker: stock.ticker,
      orderType,
      quantity: Number(qty),
      limitPrice
    });
    if (!res.success) {
      showToast(res.error, 'error');
      return;
    }
    if (res.status === 'FILLED') {
      showToast(`${side} filled: ${qty} ${stock.ticker} @ ₹${res.transaction.price.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 'success');
    } else {
      showToast(`LIMIT ${side} order ${res.order.id} queued @ ₹${res.order.limitPrice}`, 'info');
    }
  }

  function exportTransactionsCSV() {
    let csv = 'Transaction ID,Order ID,Time,Ticker,Side,Order Type,Price,Quantity,Order Value,Fee (0.1%),Total Amount,Realized P&L,Status\n';
    state.transactions.forEach((t) => {
      csv += `"${t.id}","${t.orderId || ''}","${t.time}","${t.ticker}","${t.side}","${t.orderType}",${t.price},${t.quantity},${t.orderValue},${t.fee},${t.totalAmount},${t.realizedPnL},"${t.status}"\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `BlackSwan_Transactions_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast('Transactions exported successfully to CSV.', 'success');
  }

  // Command Palette & Search (Pages + 20 Stocks)
  function openCommandPalette() {
    const modal = document.getElementById('command-palette-modal');
    const input = document.getElementById('command-palette-input');
    if (modal && input) {
      modal.classList.remove('hidden');
      input.value = '';
      input.focus();
      filterCommandResults('');
    }
  }

  function closeCommandPalette() {
    const modal = document.getElementById('command-palette-modal');
    if (modal) modal.classList.add('hidden');
  }

  function filterCommandResults(query) {
    const list = document.getElementById('command-palette-results');
    if (!list) return;

    const q = String(query || '').toLowerCase().trim();
    const pages = [
      { name: 'Dashboard', icon: 'dashboard', id: 'dashboard', desc: 'Portfolio summary & market feed' },
      { name: 'Markets Overview', icon: 'show_chart', id: 'markets', desc: '8 Asset Categories, Indices, Movers & News' },
      { name: 'Market at a Glance', icon: 'grid_view', id: 'market-glance', desc: 'Multi-Asset Terminal · Pulse, Risk Gauge & Heatmap' },
      { name: 'Equity / Stock Market', icon: 'candlestick_chart', id: 'markets/equity', desc: '20 Listed Stocks across 9 Sectors' },
      { name: 'Compare Stocks', icon: 'compare_arrows', id: 'stock-compare', desc: 'Institutional 9-Tab Equity Comparison Workspace' },
      { name: 'Crypto Markets (Spot INR)', icon: 'currency_bitcoin', id: 'markets/crypto', desc: '10 Live Coins • Order Book & Terminal' },
      { name: 'Watchlist', icon: 'visibility', id: 'watchlist', desc: 'Tracked equity price monitors' },
      { name: 'Portfolio', icon: 'account_balance_wallet', id: 'portfolio', desc: 'Holdings, realized & unrealized P&L' },
      { name: 'Orders', icon: 'receipt_long', id: 'orders', desc: 'Open limit orders & execution history' },
      { name: 'Transactions', icon: 'list_alt', id: 'transactions', desc: 'Audit ledger & CSV export' },
      { name: 'News & Wire', icon: 'newspaper', id: 'news', desc: 'Simulated market announcements' },
      { name: 'Economic Calendar', icon: 'calendar_month', id: 'calendar', desc: 'Scheduled macroeconomic releases' },
      { name: 'Notifications', icon: 'notifications', id: 'notifications', desc: 'Trading, portfolio & market alerts' },
      { name: 'Leaderboard', icon: 'leaderboard', id: 'leaderboard', desc: 'Rankings & trader competition' },
      { name: 'Event & Rules', icon: 'gavel', id: 'simulation', desc: 'Simulation parameters & competition rules' },
      { name: 'Settings', icon: 'settings', id: 'settings', desc: 'Terminal preferences & display' },
      { name: 'Support & Status', icon: 'contact_support', id: 'support', desc: 'System ping & diagnostics' }
    ];

    const matchedStocks = getAllStocks().filter((s) =>
      !q || s.ticker.toLowerCase().includes(q) || s.name.toLowerCase().includes(q) || s.sector.toLowerCase().includes(q)
    ).slice(0, q ? 10 : 5);

    const matchedCommodities = getAllCommodities().filter((c) =>
      !q || c.symbol.toLowerCase().includes(q) || c.name.toLowerCase().includes(q) || c.category.toLowerCase().includes(q)
    ).slice(0, q ? 6 : 2);

    const matchedProps = (typeof getAllProperties === 'function' ? getAllProperties() : []).filter((p) =>
      !q || p.id.toLowerCase().includes(q) || p.name.toLowerCase().includes(q) || p.city.toLowerCase().includes(q) || p.locality.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)
    ).slice(0, q ? 6 : 2);

    const matchedReits = (typeof getAllReits === 'function' ? getAllReits() : []).filter((r) =>
      !q || r.id.toLowerCase().includes(q) || r.name.toLowerCase().includes(q) || r.reitCategory.toLowerCase().includes(q)
    ).slice(0, q ? 3 : 2);

    const matchedBonds = (typeof getAllBonds === 'function' ? getAllBonds() : []).filter((b) =>
      !q || b.id.toLowerCase().includes(q) || b.name.toLowerCase().includes(q) || b.issuer.toLowerCase().includes(q) || b.category.toLowerCase().includes(q) || b.rating.toLowerCase().includes(q)
    ).slice(0, q ? 6 : 2);

    const matchedForex = (typeof getAllForexPairs === 'function' ? getAllForexPairs() : []).filter((fx) =>
      !q || fx.id.toLowerCase().includes(q) || fx.name.toLowerCase().includes(q) || fx.baseCurrency.toLowerCase().includes(q) || fx.quoteCurrency.toLowerCase().includes(q)
    ).slice(0, q ? 7 : 2);

    const matchedMm = (typeof getAllMoneyMarketInstruments === 'function' ? getAllMoneyMarketInstruments() : []).filter((m) =>
      !q || m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q) || m.issuerProfile.toLowerCase().includes(q)
    ).slice(0, q ? 6 : 2);

    const matchedEtfs = (typeof getAllEtfs === 'function' ? getAllEtfs() : []).filter((e) =>
      !q || e.id.toLowerCase().includes(q) || e.ticker.toLowerCase().includes(q) || e.name.toLowerCase().includes(q) || e.category.toLowerCase().includes(q) || (e.benchmark || '').toLowerCase().includes(q) || (e.basket || []).some((b) => b.ticker.toLowerCase().includes(q))
    ).slice(0, q ? 6 : 2);

    const matchedCrypto = (typeof getAllCryptoCoins === 'function' ? getAllCryptoCoins() : []).filter((c) =>
      !q || c.symbol.toLowerCase().includes(q) || c.pair.toLowerCase().includes(q) || c.name.toLowerCase().includes(q) || (c.tierLabel || '').toLowerCase().includes(q) || (c.categoryTag || '').toLowerCase().includes(q)
    ).slice(0, q ? 10 : 3);

    const matchedPages = pages.filter((p) =>
      !q || p.name.toLowerCase().includes(q) || p.desc.toLowerCase().includes(q) || p.id.includes(q)
    );

    if (matchedPages.length === 0 && matchedStocks.length === 0 && matchedCommodities.length === 0 && matchedProps.length === 0 && matchedReits.length === 0 && matchedBonds.length === 0 && matchedForex.length === 0 && matchedMm.length === 0 && matchedEtfs.length === 0 && matchedCrypto.length === 0) {
      list.innerHTML = `<div class="p-4 text-center text-on-surface-variant text-[13px]">No matching command or ticker found.</div>`;
      return;
    }

    const logoBadge = (symbol, name, assetType, fallbackIcon, fallbackCls, src) => {
      if (window.AssetLogos) return window.AssetLogos.renderAssetLogo({ symbol, name, assetType, size: 26, src });
      return `<span class="material-symbols-outlined text-[18px] ${fallbackCls}">${fallbackIcon}</span>`;
    };

    const etfItems = matchedEtfs.map((e) => `
      <div onclick="openEtfDetail('${e.id}'); closeCommandPalette();" class="flex items-center justify-between px-4 py-2.5 hover:bg-[#1b2028] cursor-pointer rounded transition-colors group">
        <div class="flex items-center gap-3">
          ${logoBadge(e.id, e.name, 'ETF', 'stacked_line_chart', 'text-primary')}
          <div>
            <div class="text-[13px] font-bold text-white group-hover:text-[#00e5ff]">${e.ticker} <span class="font-normal text-on-surface-variant">— ${e.name}</span></div>
            <div class="text-[11px] text-on-surface-variant">${e.category} ETF • <span class="font-num">₹${e.currentPrice.toFixed(2)}</span> (NAV <span class="font-num">₹${e.nav.toFixed(2)}</span>)</div>
          </div>
        </div>
        ${global.BadgeUI ? global.BadgeUI.render({ label: 'ETF', variant: 'info', size: 'xs' }) : '<span class="bs-badge bs-badge--xs bs-badge--info">ETF</span>'}
      </div>
    `).join('');

    const mmItems = matchedMm.map((m) => `
      <div onclick="openMoneyMarketDetail('${m.id}'); closeCommandPalette();" class="flex items-center justify-between px-4 py-2.5 hover:bg-[#1b2028] cursor-pointer rounded transition-colors group">
        <div class="flex items-center gap-3">
          ${logoBadge(m.id, m.issuer || m.name, 'MONEY_MARKET', 'savings', 'text-tertiary')}
          <div>
            <div class="text-[13px] font-bold text-white group-hover:text-[#00e5ff]"><span class="font-num">${m.id}</span> <span class="font-normal text-on-surface-variant">— ${m.name} (<span class="font-num">${m.maturityDays}D</span>)</span></div>
            <div class="text-[11px] text-on-surface-variant">${m.category} • <span class="font-num">${m.annualYieldPct.toFixed(2)}%</span> p.a. • ${m.riskLevel} Risk</div>
          </div>
        </div>
        ${global.BadgeUI ? global.BadgeUI.render({ label: 'Money Market', variant: 'success', size: 'xs' }) : '<span class="bs-badge bs-badge--xs bs-badge--success">Money Market</span>'}
      </div>
    `).join('');

    const forexItems = matchedForex.map((fx) => `
      <div onclick="openForexDetail('${fx.id}'); closeCommandPalette();" class="flex items-center justify-between px-4 py-2.5 hover:bg-[#1b2028] cursor-pointer rounded transition-colors group">
        <div class="flex items-center gap-3">
          ${logoBadge(fx.id, fx.name, 'FOREX', 'currency_exchange', 'text-secondary')}
          <div>
            <div class="text-[13px] font-bold text-white group-hover:text-[#00e5ff]">${fx.id} <span class="font-normal text-on-surface-variant">— ${fx.name}</span></div>
            <div class="text-[11px] text-on-surface-variant">Spot <span class="font-num">${fx.currentPrice.toFixed(fx.decimals)}</span> (<span class="font-num">${fx.pctChange >= 0 ? '+' : ''}${fx.pctChange.toFixed(2)}%</span>)</div>
          </div>
        </div>
        ${global.BadgeUI ? global.BadgeUI.render({ label: 'Forex', variant: 'warning', size: 'xs' }) : '<span class="bs-badge bs-badge--xs bs-badge--warning">Forex</span>'}
      </div>
    `).join('');

    const bondItems = matchedBonds.map((b) => `
      <div onclick="openBondDetail('${b.id}'); closeCommandPalette();" class="flex items-center justify-between px-4 py-2.5 hover:bg-[#1b2028] cursor-pointer rounded transition-colors group">
        <div class="flex items-center gap-3">
          ${logoBadge(b.id, b.issuer || b.name, 'BOND', 'account_balance', 'text-primary')}
          <div>
            <div class="text-[13px] font-bold text-white group-hover:text-[#00e5ff]"><span class="font-num">${b.id}</span> <span class="font-normal text-on-surface-variant">— ${b.name}</span></div>
            <div class="text-[11px] text-on-surface-variant">${b.rating} • Coupon <span class="font-num">${b.couponRate.toFixed(2)}%</span> • <span class="font-num">₹${b.currentPrice.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span> (YTM <span class="font-num">${b.ytmPct.toFixed(2)}%</span>)</div>
          </div>
        </div>
        ${global.BadgeUI ? global.BadgeUI.render({ label: 'Bond', variant: 'info', size: 'xs' }) : '<span class="bs-badge bs-badge--xs bs-badge--info">Bond</span>'}
      </div>
    `).join('');

    const propItems = matchedProps.map((p) => `
      <div onclick="openPropertyDetail('${p.id}'); closeCommandPalette();" class="flex items-center justify-between px-4 py-2.5 hover:bg-[#1b2028] cursor-pointer rounded transition-colors group">
        <div class="flex items-center gap-3">
          ${logoBadge(p.id, p.name, 'PROPERTY', 'apartment', 'text-tertiary', p.imageSvg)}
          <div>
            <div class="text-[13px] font-bold text-white group-hover:text-[#00e5ff]"><span class="font-num">${p.id}</span> <span class="font-normal text-on-surface-variant">— ${p.name}</span></div>
            <div class="text-[11px] text-on-surface-variant">${p.category} • ${p.locality}, ${p.city} • <span class="font-num">₹${p.currentPrice.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>/sq.ft</div>
          </div>
        </div>
        ${global.BadgeUI ? global.BadgeUI.render({ label: 'Property', variant: 'success', size: 'xs' }) : '<span class="bs-badge bs-badge--xs bs-badge--success">Property</span>'}
      </div>
    `).join('');

    const reitItems = matchedReits.map((r) => `
      <div onclick="openReitDetail('${r.id}'); closeCommandPalette();" class="flex items-center justify-between px-4 py-2.5 hover:bg-[#1b2028] cursor-pointer rounded transition-colors group">
        <div class="flex items-center gap-3">
          ${logoBadge(r.id, r.name, 'REIT', 'domain', 'text-primary')}
          <div>
            <div class="text-[13px] font-bold text-white group-hover:text-[#00e5ff]"><span class="font-num">${r.id}</span> <span class="font-normal text-on-surface-variant">— ${r.name}</span></div>
            <div class="text-[11px] text-on-surface-variant">${r.reitCategory} • <span class="font-num">₹${r.currentPrice.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>/unit</div>
          </div>
        </div>
        ${global.BadgeUI ? global.BadgeUI.render({ label: 'REIT', variant: 'info', size: 'xs' }) : '<span class="bs-badge bs-badge--xs bs-badge--info">REIT</span>'}
      </div>
    `).join('');

    const commItems = matchedCommodities.map((c) => `
      <div onclick="openCommodityDetail('${c.symbol}'); closeCommandPalette();" class="flex items-center justify-between px-4 py-2.5 hover:bg-[#1b2028] cursor-pointer rounded transition-colors group">
        <div class="flex items-center gap-3">
          ${logoBadge(c.symbol, c.name, 'COMMODITY', 'diamond', 'text-secondary')}
          <div>
            <div class="text-[13px] font-bold text-white group-hover:text-[#00e5ff]">${c.symbol} <span class="font-normal text-on-surface-variant">— ${c.name}</span></div>
            <div class="text-[11px] text-on-surface-variant">${c.category} • <span class="font-num">₹${c.currentPrice.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>/${c.unitLower} (<span class="font-num">${c.pctChange >= 0 ? '+' : ''}${c.pctChange.toFixed(2)}%</span>)</div>
          </div>
        </div>
        ${global.BadgeUI ? global.BadgeUI.render({ label: 'Commodity', variant: 'warning', size: 'xs' }) : '<span class="bs-badge bs-badge--xs bs-badge--warning">Commodity</span>'}
      </div>
    `).join('');

    const stockItems = matchedStocks.map((s) => `
      <div onclick="openStockDetail('${s.ticker}'); closeCommandPalette();" class="flex items-center justify-between px-4 py-2.5 hover:bg-[#1b2028] cursor-pointer rounded transition-colors group">
        <div class="flex items-center gap-3">
          ${logoBadge(s.ticker, s.name, 'STOCK', 'candlestick_chart', 'text-primary')}
          <div>
            <div class="text-[13px] font-bold text-white group-hover:text-[#00e5ff]">${s.ticker} <span class="font-normal text-on-surface-variant">— ${s.name}</span></div>
            <div class="text-[11px] text-on-surface-variant">${s.sector} • <span class="font-num">₹${s.currentPrice.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span> (<span class="font-num">${s.pctChange >= 0 ? '+' : ''}${s.pctChange.toFixed(2)}%</span>)</div>
          </div>
        </div>
        ${global.BadgeUI ? global.BadgeUI.render({ label: 'Equity', variant: 'info', size: 'xs' }) : '<span class="bs-badge bs-badge--xs bs-badge--info">Equity</span>'}
      </div>
    `).join('');

    const pageItems = matchedPages.map((p) => `
      <div onclick="navigateTo('${p.id}', true, event); closeCommandPalette();" class="flex items-center justify-between px-4 py-2.5 hover:bg-[#1b2028] cursor-pointer rounded transition-colors group">
        <div class="flex items-center gap-3">
          <span class="material-symbols-outlined text-[18px] text-on-surface-variant group-hover:text-[#00e5ff]">${p.icon}</span>
          <div>
            <div class="text-[13px] font-bold text-white group-hover:text-[#00e5ff]">${p.name}</div>
            <div class="text-[11px] text-on-surface-variant">${p.desc}</div>
          </div>
        </div>
        ${global.BadgeUI ? global.BadgeUI.render({ label: 'View', variant: 'neutral', size: 'xs' }) : '<span class="bs-badge bs-badge--xs bs-badge--neutral">View</span>'}
      </div>
    `).join('');

    const cryptoItems = matchedCrypto.map((c) => `
      <div onclick="openCryptoTerminal('${c.symbol}'); closeCommandPalette();" class="flex items-center justify-between px-4 py-2.5 hover:bg-[#1b2028] cursor-pointer rounded transition-colors group">
        <div class="flex items-center gap-3">
          ${logoBadge(c.symbol, c.name, 'CRYPTO', 'currency_bitcoin', 'text-[#00e5ff]')}
          <div>
            <div class="text-[13px] font-bold text-white group-hover:text-[#00e5ff]">${c.pair} <span class="font-normal text-on-surface-variant">— ${c.name}</span></div>
            <div class="text-[11px] text-on-surface-variant">${c.tierLabel} • <span class="font-num">₹${c.currentPrice.toLocaleString('en-IN', { minimumFractionDigits: c.priceDecimals, maximumFractionDigits: c.priceDecimals })}</span> (<span class="font-num">${c.pctChange >= 0 ? '+' : ''}${c.pctChange.toFixed(2)}%</span>)</div>
          </div>
        </div>
        ${global.BadgeUI ? global.BadgeUI.render({ label: 'Crypto', variant: 'info', size: 'xs' }) : '<span class="bs-badge bs-badge--xs bs-badge--info">Crypto</span>'}
      </div>
    `).join('');

    list.innerHTML = stockItems + cryptoItems + etfItems + commItems + propItems + reitItems + bondItems + forexItems + mmItems + pageItems;
  }

  function bootApp() {
    // Run 1 deterministic opening-session tick so all participants see live movers at t=0
    global.MarketSimulation.runInitialSessionTick();

    // Start 2-minute centralized price simulation & 1s countdown clock
    global.MarketSimulation.start();

    const initialHash = (global.location.hash || '').replace(/^#/, '') || 'dashboard';
    navigateTo(initialHash, false);

    // Global click delegation for [data-view] buttons
    document.addEventListener('click', (e) => {
      const navTarget = e.target.closest('[data-view]');
      if (navTarget) {
        e.preventDefault();
        const targetView = navTarget.getAttribute('data-view');
        if (targetView) navigateTo(targetView, true, e);
      }
    });

    if (global.addEventListener) {
      global.addEventListener('hashchange', () => {
        const hash = (global.location.hash || '').replace(/^#/, '') || 'dashboard';
        navigateTo(hash, false);
      });

      global.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
          e.preventDefault();
          openCommandPalette();
        } else if (e.key === 'Escape') {
          closeCommandPalette();
          if (global.closeOrderConfirmModal) global.closeOrderConfirmModal();
        }
      });
    }

    const fsBtn = document.getElementById('header-fullscreen-toggle');
    if (fsBtn) {
      fsBtn.addEventListener('click', () => {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(() => {});
        } else {
          document.exitFullscreen().catch(() => {});
        }
      });
    }

    // Live footer clock
    setInterval(() => {
      const clock = document.getElementById('live-clock');
      if (clock) {
        clock.textContent = new Date().toLocaleTimeString('en-US', { hour12: false }) + ' GMT+5:30';
      }
    }, 1000);
  }

  global.navigateTo = navigateTo;
  global.showToast = showToast;
  global.executeOrder = executeOrder;
  global.exportTransactionsCSV = exportTransactionsCSV;
  global.openCommandPalette = openCommandPalette;
  global.closeCommandPalette = closeCommandPalette;
  global.filterCommandResults = filterCommandResults;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootApp);
  } else {
    bootApp();
  }
})(typeof window !== 'undefined' ? window : globalThis);
