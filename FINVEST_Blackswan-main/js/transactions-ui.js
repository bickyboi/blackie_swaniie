/**
 * Black Swan Terminal - Enhanced Transaction Audit Ledger & Analytics UI
 * Reads exclusively from MarketState.state.transactions.
 */
(function (global) {
  'use strict';

  const { state, round2 } = global.MarketState;
  const { esc, fmtINR, fmtSignedINR } = global.MarketUtils;
  const { renderCard, resolveTone } = global.CardUI;

  function getTxnUiState() {
    if (!state.ui.txnMarket) state.ui.txnMarket = 'ALL';
    if (!state.ui.txnType) state.ui.txnType = 'ALL';
    if (!state.ui.txnStatus) state.ui.txnStatus = 'ALL';
    if (!state.ui.txnPnl) state.ui.txnPnl = 'ALL';
    if (!state.ui.txnSearch) state.ui.txnSearch = '';
    if (!state.ui.txnSort) state.ui.txnSort = 'newest';
    if (!state.ui.txnPageSize) state.ui.txnPageSize = 50;
    return state.ui;
  }

  function getFilteredTransactions(ui) {
    const raw = state.transactions || [];
    const q = (ui.txnSearch || '').trim().toLowerCase();

    let list = raw.filter((t) => {
      const mkt = t.assetType || 'EQUITY';
      if (ui.txnMarket !== 'ALL' && mkt !== ui.txnMarket) return false;
      if (ui.txnType !== 'ALL') {
        const tp = String(t.type || t.side || '').toUpperCase();
        if (ui.txnType === 'BUY' && t.side !== 'BUY') return false;
        if (ui.txnType === 'SELL' && t.side !== 'SELL') return false;
        if (ui.txnType === 'INCOME' && !['PROPERTY_RENTAL_INCOME', 'REIT_DISTRIBUTION', 'BOND_COUPON'].includes(tp)) return false;
        if (ui.txnType === 'MATURITY' && !tp.includes('MATURITY') && !tp.includes('CALL') && !tp.includes('RECOVERY')) return false;
        if (ui.txnType === 'FD' && !['FD_CREATE', 'FD_MATURITY', 'FD_PREMATURE_WITHDRAWAL'].includes(tp)) return false;
      }
      if (ui.txnStatus !== 'ALL' && String(t.status || 'FILLED').toUpperCase() !== ui.txnStatus) return false;
      if (ui.txnPnl === 'PROFIT' && !(Number(t.realizedPnL || 0) > 0)) return false;
      if (ui.txnPnl === 'LOSS' && !(Number(t.realizedPnL || 0) < 0)) return false;
      if (q) {
        const hay = `${t.id || ''} ${t.ticker || ''} ${t.name || ''} ${mkt}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (ui.txnSort === 'oldest') {
      list = [...list].sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
    } else if (ui.txnSort === 'val-desc') {
      list = [...list].sort((a, b) => (b.totalAmount || 0) - (a.totalAmount || 0));
    } else if (ui.txnSort === 'val-asc') {
      list = [...list].sort((a, b) => (a.totalAmount || 0) - (b.totalAmount || 0));
    } else {
      list = [...list].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    }
    return list;
  }

  function renderTransactionsView() {
    const root = document.getElementById('transactions-dynamic-root');
    if (!root) return;

    const ui = getTxnUiState();
    const allTxns = state.transactions || [];
    const filtered = getFilteredTransactions(ui);

    const buyCount = allTxns.filter((t) => t.side === 'BUY').length;
    const sellCount = allTxns.filter((t) => t.side === 'SELL').length;
    const totalCharges = round2(allTxns.reduce((s, t) => s + (typeof t.totalFee === 'number' ? t.totalFee : (t.fee || 0)), 0));
    const totalRealised = round2(allTxns.reduce((s, t) => s + (Number(t.realizedPnL) || 0), 0));
    const latest = allTxns[0];

    const buyPct = (buyCount + sellCount) > 0 ? Math.round((buyCount / (buyCount + sellCount)) * 100) : 50;

    // Group by market for compact analytics
    const byMarket = {};
    allTxns.forEach((t) => {
      const k = t.assetType || 'EQUITY';
      byMarket[k] = (byMarket[k] || 0) + 1;
    });

    const selectedTxn = ui.selectedTxnId ? allTxns.find((t) => t.id === ui.selectedTxnId) : null;

    root.innerHTML = `
      <!-- Top Transaction Overview -->
      <div class="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5">
        ${renderCard({ variant: 'summary', tone: 'neutral', icon: 'receipt_long', iconSize: 20, label: 'TOTAL TRANSACTIONS', value: String(allTxns.length), valueSizeClass: 'text-[17px] font-bold' })}
        ${renderCard({ variant: 'info', tone: 'cyan', icon: 'add_shopping_cart', iconSize: 20, label: 'BUY TRANSACTIONS', value: String(buyCount), valueColorClass: 'text-[#67b4c3]', valueSizeClass: 'text-[17px] font-bold' })}
        ${renderCard({ variant: 'info', tone: 'negative', icon: 'sell', iconSize: 20, label: 'SELL TRANSACTIONS', value: String(sellCount), valueColorClass: 'text-[#df838d]', valueSizeClass: 'text-[17px] font-bold' })}
        ${renderCard({ variant: 'terminal', tone: 'amber', icon: 'payments', iconSize: 18, label: 'TOTAL CHARGES', value: fmtINR(totalCharges), valueSizeClass: 'text-[16px] font-bold' })}
        ${renderCard({ variant: 'perf', layout: 'standard', tone: resolveTone(totalRealised), icon: totalRealised >= 0 ? 'trending_up' : 'trending_down', iconSize: 20, label: 'TOTAL REALISED P&L', value: fmtSignedINR(totalRealised), valueSizeClass: 'text-[16px] font-bold' })}
        ${renderCard({ variant: 'summary', tone: 'cyan', label: 'LATEST TRANSACTION', numeric: false, valueHtml: latest ? `${esc(latest.ticker)}` : 'None', subHtml: latest ? `<span class="font-num">${esc(latest.time)}</span>` : 'No executions yet', valueSizeClass: 'text-[14px] font-bold' })}
      </div>

      <!-- Compact Transaction Analytics -->
      <div class="terminal-panel p-3 text-[11px] flex flex-wrap items-center justify-between gap-4">
        <div class="flex items-center gap-3 min-w-[220px]">
          <span class="text-on-surface-variant">BUY / SELL SPLIT:</span>
          <div class="w-32 h-2.5 rounded overflow-hidden flex bg-[#060708] border border-outline">
            <div style="width:${buyPct}%" class="bg-primary h-full"></div>
            <div style="width:${100 - buyPct}%" class="bg-error h-full"></div>
          </div>
          <span class="font-num text-white font-bold">${buyCount}B / ${sellCount}S</span>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          ${Object.keys(byMarket).map((m) => global.BadgeUI ? global.BadgeUI.render({ labelHtml: `${esc(m)}: <strong class="font-num text-white">${byMarket[m]}</strong>`, variant: 'neutral', size: 'xs' }) : `<span class="bs-badge bs-badge--xs bs-badge--neutral">${esc(m)}: <strong class="font-num text-white">${byMarket[m]}</strong></span>`).join('')}
        </div>
      </div>

      <!-- Filters & Search Toolbar -->
      <div class="terminal-panel p-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div class="flex flex-wrap items-center gap-2">
          <input id="txn-search-input" type="text" value="${esc(ui.txnSearch)}" oninput="setTxnSearch(this.value)" placeholder="Search ID, symbol, market..." class="bg-[#060708] border border-outline focus:border-primary rounded px-2.5 py-1 text-white outline-none w-48"/>
          <select onchange="setTxnMarket(this.value)" class="bg-[#060708] border border-outline rounded px-2 py-1 text-white outline-none">
            <option value="ALL" ${ui.txnMarket === 'ALL' ? 'selected' : ''}>All Markets</option>
            <option value="EQUITY" ${ui.txnMarket === 'EQUITY' ? 'selected' : ''}>Equity</option>
            <option value="CRYPTO" ${ui.txnMarket === 'CRYPTO' ? 'selected' : ''}>Crypto</option>
            <option value="MUTUAL_FUND" ${ui.txnMarket === 'MUTUAL_FUND' ? 'selected' : ''}>Mutual Funds</option>
            <option value="ETF" ${ui.txnMarket === 'ETF' ? 'selected' : ''}>ETFs</option>
            <option value="BOND" ${ui.txnMarket === 'BOND' ? 'selected' : ''}>Bonds</option>
            <option value="COMMODITY" ${ui.txnMarket === 'COMMODITY' ? 'selected' : ''}>Commodities</option>
            <option value="PROPERTY" ${ui.txnMarket === 'PROPERTY' ? 'selected' : ''}>Real Estate</option>
            <option value="REIT" ${ui.txnMarket === 'REIT' ? 'selected' : ''}>REITs</option>
            <option value="FOREX" ${ui.txnMarket === 'FOREX' ? 'selected' : ''}>Forex</option>
            <option value="MONEY_MARKET" ${ui.txnMarket === 'MONEY_MARKET' ? 'selected' : ''}>Money Market</option>
            <option value="FD" ${ui.txnMarket === 'FD' ? 'selected' : ''}>Fixed Deposits</option>
          </select>
          <select onchange="setTxnType(this.value)" class="bg-[#060708] border border-outline rounded px-2 py-1 text-white outline-none">
            <option value="ALL" ${ui.txnType === 'ALL' ? 'selected' : ''}>All Types</option>
            <option value="BUY" ${ui.txnType === 'BUY' ? 'selected' : ''}>Buy</option>
            <option value="SELL" ${ui.txnType === 'SELL' ? 'selected' : ''}>Sell</option>
            <option value="INCOME" ${ui.txnType === 'INCOME' ? 'selected' : ''}>Income / Coupon / Rent</option>
            <option value="MATURITY" ${ui.txnType === 'MATURITY' ? 'selected' : ''}>Maturity</option>
            <option value="FD" ${ui.txnType === 'FD' ? 'selected' : ''}>Fixed Deposits</option>
          </select>
          <select onchange="setTxnPnl(this.value)" class="bg-[#060708] border border-outline rounded px-2 py-1 text-white outline-none">
            <option value="ALL" ${ui.txnPnl === 'ALL' ? 'selected' : ''}>All P&amp;L</option>
            <option value="PROFIT" ${ui.txnPnl === 'PROFIT' ? 'selected' : ''}>Profitable Only</option>
            <option value="LOSS" ${ui.txnPnl === 'LOSS' ? 'selected' : ''}>Loss-Making Only</option>
          </select>
          <select onchange="setTxnSort(this.value)" class="bg-[#060708] border border-outline rounded px-2 py-1 text-white outline-none">
            <option value="newest" ${ui.txnSort === 'newest' ? 'selected' : ''}>Sort: Newest</option>
            <option value="oldest" ${ui.txnSort === 'oldest' ? 'selected' : ''}>Sort: Oldest</option>
            <option value="val-desc" ${ui.txnSort === 'val-desc' ? 'selected' : ''}>Sort: Highest Value</option>
            <option value="val-asc" ${ui.txnSort === 'val-asc' ? 'selected' : ''}>Sort: Lowest Value</option>
          </select>
        </div>
        <div class="flex items-center gap-2">
          <button onclick="clearTxnFilters()" class="px-2.5 py-1 bg-[#15181e] border border-outline rounded text-on-surface-variant hover:text-white cursor-pointer">CLEAR</button>
          <button onclick="exportFilteredTransactionsCSV()" class="px-3 py-1 bg-primary text-black font-bold rounded cursor-pointer">EXPORT CSV (${filtered.length})</button>
        </div>
      </div>

      <!-- Enhanced Transaction Table -->
      <div class="terminal-panel overflow-hidden flex-1 flex flex-col">
        <div class="overflow-x-auto flex-1">
          <table class="w-full text-left text-[12px] whitespace-nowrap">
            <thead class="bg-[#15181e] text-[10px] text-on-surface-variant border-b border-outline uppercase sticky top-0 z-10">
              <tr>
                <th class="py-2.5 px-3">Time</th>
                <th class="py-2.5 px-3">Transaction ID</th>
                <th class="py-2.5 px-3">Instrument &amp; Market</th>
                <th class="py-2.5 px-3">Type</th>
                <th class="py-2.5 px-3 text-right">Qty</th>
                <th class="py-2.5 px-3 text-right">Exec Price</th>
                <th class="py-2.5 px-3 text-right">Gross</th>
                <th class="py-2.5 px-3 text-right">Charges</th>
                <th class="py-2.5 px-3 text-right">Net Amount</th>
                <th class="py-2.5 px-3 text-center">Status</th>
                <th class="py-2.5 px-3 text-center">Action</th>
              </tr>
            </thead>
            <tbody id="transactions-table-body" class="divide-y divide-outline">
              ${filtered.length === 0 ? `
                <tr><td colspan="11" class="text-center py-8 text-on-surface-variant">${allTxns.length === 0 ? 'NO EXECUTED TRANSACTIONS YET' : 'No transactions match active filters.'}</td></tr>
              ` : filtered.slice(0, ui.txnPageSize).map((t) => {
                const isComm = t.assetType === 'COMMODITY';
                const isMf = t.assetType === 'MUTUAL_FUND';
                const isCrypto = t.assetType === 'CRYPTO';
                const isIncome = ['PROPERTY_RENTAL_INCOME', 'REIT_DISTRIBUTION', 'BOND_COUPON', 'FD_MATURITY', 'MM_MATURITY', 'BOND_MATURITY'].includes(t.type);
                const qtyTxt = isComm ? `<span class="font-num">${Number(t.quantity).toFixed(2)}</span> ${esc((t.unit || '').toLowerCase())}` : isMf ? `<span class="font-num">${Number(t.quantity).toFixed(4)}</span> u` : isCrypto ? `<span class="font-num">${Number(t.quantity).toFixed(4).replace(/\.?0+$/, '') || '0'}</span> ${esc(t.ticker)}` : `<span class="font-num">${t.quantity}</span>`;
                const badgeCls = isIncome ? 'bg-tertiary/20 text-tertiary' : (t.side === 'BUY' || t.side === 'DEPOSIT') ? 'bg-primary/20 text-primary' : 'bg-error/20 text-error';
                const feeVal = typeof t.totalFee === 'number' ? t.totalFee : (t.fee || 0);
                const grossVal = t.orderValue !== undefined ? t.orderValue : t.totalAmount;
                const netVal = (t.type === 'PROPERTY_RENTAL_INCOME' || t.type === 'REIT_DISTRIBUTION') ? t.netCashChange : t.totalAmount;

                return `
                  <tr onclick="openTransactionDetail('${esc(t.id)}')" class="hover:bg-[#15181e] cursor-pointer transition-colors">
                    <td class="py-2 px-3 font-num text-on-surface-variant">${esc(t.time || new Date(t.timestamp).toLocaleTimeString('en-IN', { hour12: false }))}</td>
                    <td class="py-2 px-3 font-num text-primary font-bold">${esc(t.id)}</td>
                    <td class="py-2 px-3"><span class="inline-flex items-center gap-2">${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: t.ticker, name: t.name || t.ticker, assetType: t.assetType || 'EQUITY', size: 22 }) : ''}<span class="text-white font-bold">${esc(t.ticker)}</span> <span class="text-[10px] text-on-surface-variant">(${esc(t.assetType || 'EQUITY')})</span></span></td>
                    <td class="py-2 px-3">${global.BadgeUI ? global.BadgeUI.renderTransactionType(t.type || t.side, isIncome, 'xs') : `<span class="bs-badge bs-badge--xs ${isIncome ? 'bs-badge--success' : (t.side === 'BUY' || t.side === 'DEPOSIT') ? 'bs-badge--info' : 'bs-badge--error'}">${esc(t.type || t.side)}</span>`}</td>
                    <td class="py-2 px-3 text-right text-white">${qtyTxt}</td>
                    <td class="py-2 px-3 font-num text-right">${fmtINR(t.price)}</td>
                    <td class="py-2 px-3 font-num text-right text-on-surface-variant">${fmtINR(grossVal)}</td>
                    <td class="py-2 px-3 font-num text-right text-secondary">${fmtINR(feeVal)}</td>
                    <td class="py-2 px-3 font-num text-right font-bold ${isIncome ? 'text-tertiary' : 'text-white'}">${isIncome ? '+' : ''}${fmtINR(netVal)}</td>
                    <td class="py-2 px-3 text-center">${global.BadgeUI ? global.BadgeUI.renderOrderStatus(t.status || 'FILLED', 'xs') : `<span class="bs-badge bs-badge--xs bs-badge--success">${esc(t.status || 'FILLED')}</span>`}</td>
                    <td class="py-2 px-3 text-center"><button onclick="event.stopPropagation(); openTransactionDetail('${esc(t.id)}')" class="px-2 py-0.5 rounded bg-[#15181e] border border-outline text-primary text-[10px] font-bold cursor-pointer">INSPECT</button></td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>

      ${selectedTxn ? renderTxnDetailModal(selectedTxn) : ''}
    `;
  }

  function renderTxnDetailModal(t) {
    const feeVal = typeof t.totalFee === 'number' ? t.totalFee : (t.fee || 0);
    const grossVal = t.orderValue !== undefined ? t.orderValue : t.totalAmount;
    return `
      <div class="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
        <div class="terminal-panel w-full max-w-lg p-5 space-y-3">
          <div class="flex items-center justify-between border-b border-outline pb-2">
            <div class="flex items-center gap-2.5">
              ${global.AssetLogos ? global.AssetLogos.renderAssetLogo({ symbol: t.ticker, name: t.name || t.ticker, assetType: t.assetType || 'EQUITY', size: 28 }) : ''}
              <div>
                <div class="font-num text-primary font-bold text-[14px]">${esc(t.id)}</div>
                <div class="text-[10px] text-on-surface-variant"><span class="font-num">${esc(t.time)}</span> • ${esc(t.assetType || 'EQUITY')}</div>
              </div>
            </div>
            <button onclick="closeTransactionDetail()" class="text-on-surface-variant hover:text-white font-bold text-[12px] cursor-pointer">CLOSE ✕</button>
          </div>
          <div class="space-y-1.5 text-[11px] bg-[#060708] border border-outline rounded p-3">
            <div class="flex justify-between"><span class="text-on-surface-variant">Instrument:</span><strong class="text-white">${esc(t.ticker)} — ${esc(t.name)}</strong></div>
            <div class="flex justify-between"><span class="text-on-surface-variant">Transaction Type:</span><strong class="text-primary">${esc(t.type || t.side)} (${esc(t.orderType || 'MARKET')})</strong></div>
            <div class="flex justify-between"><span class="text-on-surface-variant">Quantity:</span><strong class="text-white"><span class="font-num">${t.quantity}</span> ${esc(t.unit || '')}</strong></div>
            <div class="flex justify-between"><span class="text-on-surface-variant">Execution Price:</span><strong class="font-num text-white">${fmtINR(t.price)}</strong></div>
            <div class="flex justify-between"><span class="text-on-surface-variant">Gross Value:</span><strong class="font-num text-white">${fmtINR(grossVal)}</strong></div>
            <div class="flex justify-between"><span class="text-on-surface-variant">Charges / Fee (<span class="font-num">0.1%</span>):</span><strong class="font-num text-secondary">${fmtINR(feeVal)}</strong></div>
            <div class="flex justify-between border-t border-outline pt-1.5"><span class="text-white font-bold">Net Amount:</span><strong class="font-num text-tertiary">${fmtINR(t.totalAmount)}</strong></div>
            ${typeof t.cashAfter === 'number' ? `<div class="flex justify-between"><span class="text-on-surface-variant">Cash Balance After:</span><strong class="font-num text-white">${fmtINR(t.cashAfter)}</strong></div>` : ''}
            ${t.orderId ? `<div class="flex justify-between"><span class="text-on-surface-variant">Order Reference:</span><strong class="font-num text-on-surface-variant">${esc(t.orderId)}</strong></div>` : ''}
          </div>
          <div class="flex justify-end gap-2">
            <button onclick="closeTransactionDetail()" class="px-4 py-1.5 rounded bg-primary text-black font-bold text-[11px] cursor-pointer">DONE</button>
          </div>
        </div>
      </div>
    `;
  }

  global.setTxnSearch = function (q) { state.ui.txnSearch = q; renderTransactionsView(); };
  global.setTxnMarket = function (m) { state.ui.txnMarket = m; renderTransactionsView(); };
  global.setTxnType = function (t) { state.ui.txnType = t; renderTransactionsView(); };
  global.setTxnPnl = function (p) { state.ui.txnPnl = p; renderTransactionsView(); };
  global.setTxnSort = function (s) { state.ui.txnSort = s; renderTransactionsView(); };
  global.clearTxnFilters = function () {
    state.ui.txnMarket = 'ALL';
    state.ui.txnType = 'ALL';
    state.ui.txnStatus = 'ALL';
    state.ui.txnPnl = 'ALL';
    state.ui.txnSearch = '';
    state.ui.txnSort = 'newest';
    renderTransactionsView();
  };
  global.openTransactionDetail = function (id) { state.ui.selectedTxnId = id; renderTransactionsView(); };
  global.closeTransactionDetail = function () { state.ui.selectedTxnId = null; renderTransactionsView(); };
  global.exportFilteredTransactionsCSV = function () {
    if (global.exportTransactionsCSV) global.exportTransactionsCSV();
  };

  global.TransactionsUI = {
    renderTransactionsView
  };
})(typeof window !== 'undefined' ? window : globalThis);
