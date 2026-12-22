/**
 * Black Swan Terminal - Shared Status Badge & Pill System
 * Centralises semantic variants, sizing, subtle outline icons/dots,
 * and dark terminal colour calibration across all markets and views.
 */
(function (global) {
  'use strict';

  const { esc } = global.MarketUtils || {
    esc: (s) => String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
  };

  const VARIANT_MAP = {
    success: 'bs-badge--success',
    positive: 'bs-badge--success',
    active: 'bs-badge--success',
    warning: 'bs-badge--warning',
    pending: 'bs-badge--warning',
    error: 'bs-badge--error',
    negative: 'bs-badge--error',
    danger: 'bs-badge--error',
    info: 'bs-badge--info',
    cyan: 'bs-badge--info',
    sim: 'bs-badge--sim',
    simulation: 'bs-badge--sim',
    neutral: 'bs-badge--neutral',
    inactive: 'bs-badge--neutral',
    closed: 'bs-badge--neutral'
  };

  const SIZE_MAP = {
    xs: 'bs-badge--xs',
    sm: 'bs-badge--sm',
    md: 'bs-badge--md',
    lg: 'bs-badge--lg'
  };

  function toTitleCase(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
  }

  function render(opts = {}) {
    const variantCls = VARIANT_MAP[opts.variant || 'neutral'] || 'bs-badge--neutral';
    const sizeCls = SIZE_MAP[opts.size || 'sm'] || 'bs-badge--sm';
    const borderCls = opts.border === false ? 'bs-badge--no-border' : '';
    const monoCls = opts.mono ? 'font-num' : '';
    const cls = ['bs-badge', variantCls, sizeCls, borderCls, monoCls, opts.className || '']
      .filter(Boolean)
      .join(' ');

    const dotHtml = opts.dot ? '<span class="bs-badge-dot" aria-hidden="true"></span>' : '';
    const iconHtml = !opts.dot && opts.icon
      ? `<span class="material-symbols-outlined bs-badge-icon" aria-hidden="true">${esc(opts.icon)}</span>`
      : '';
    const textHtml = opts.labelHtml != null ? opts.labelHtml : esc(opts.label || '');
    const titleAttr = opts.title ? ` title="${esc(opts.title)}"` : '';
    const idAttr = opts.id ? ` id="${esc(opts.id)}"` : '';

    return `<span${idAttr} class="${cls}"${titleAttr}>${dotHtml}${iconHtml}<span>${textHtml}</span></span>`;
  }

  function getMarketStatusMeta(status) {
    const s = String(status || 'OPEN').toUpperCase();
    if (s === 'FROZEN') {
      return {
        label: 'Market Frozen',
        variant: 'error',
        icon: 'cancel',
        dot: false,
        badgeClass: 'bs-badge bs-badge--error bs-badge--sm',
        dotClass: 'bg-[#df838d]',
        textClass: 'text-[#df838d]'
      };
    }
    if (s === 'EMERGENCY TRADING') {
      return {
        label: 'Emergency Trading',
        variant: 'warning',
        icon: 'warning',
        dot: false,
        badgeClass: 'bs-badge bs-badge--warning bs-badge--sm',
        dotClass: 'bg-[#d6a55c]',
        textClass: 'text-[#d6a55c]'
      };
    }
    if (s === 'CLOSED') {
      return {
        label: 'Market Closed',
        variant: 'neutral',
        icon: 'schedule',
        dot: false,
        badgeClass: 'bs-badge bs-badge--neutral bs-badge--sm',
        dotClass: 'bg-[#9ba5b3]',
        textClass: 'text-[#9ba5b3]'
      };
    }
    return {
      label: 'Market Open',
      variant: 'success',
      icon: 'check_circle',
      dot: true,
      badgeClass: 'bs-badge bs-badge--success bs-badge--sm',
      dotClass: 'bg-[#6cc497]',
      textClass: 'text-[#6cc497]'
    };
  }

  function renderMarketStatus(status, opts = {}) {
    const meta = getMarketStatusMeta(status);
    return render({
      id: opts.id,
      label: opts.label || meta.label,
      variant: meta.variant,
      size: opts.size || 'sm',
      icon: opts.icon !== undefined ? opts.icon : meta.icon,
      dot: opts.dot !== undefined ? opts.dot : meta.dot,
      border: opts.border !== false,
      className: opts.className
    });
  }

  function renderSimulationTag(label, size = 'xs', icon = 'science') {
    return render({
      label: label || 'Simulation Exchange • Not Live NSE/BSE',
      variant: 'sim',
      size,
      icon
    });
  }

  function renderCategoryBadge(badgeText, status, size = 'xs') {
    const raw = String(badgeText || '');
    const st = String(status || '').toUpperCase();
    let variant = 'neutral';
    let dot = false;
    if (st === 'ACTIVE') {
      variant = 'success';
      dot = true;
    } else if (st === 'BENCHMARK' || st === 'OVERVIEW') {
      variant = 'info';
      dot = st === 'OVERVIEW';
    }
    const labelHtml = esc(raw).replace(/(\d+(?:\.\d+)?)/g, '<span class="font-num">$1</span>');
    return render({
      labelHtml,
      variant,
      size,
      dot
    });
  }

  function renderOrderStatus(status, size = 'xs') {
    const s = String(status || '').toUpperCase();
    if (['FILLED', 'PROCESSED', 'ACTIVE', 'COMPLETED', 'MATURED', 'CREDITED', 'SUCCESS', 'EXECUTED'].includes(s)) {
      return render({ label: toTitleCase(s), variant: 'success', size, icon: 'check_circle' });
    }
    if (['PENDING', 'AWAITING EXECUTION', 'REVIEW', 'IN REVIEW', 'OPEN'].includes(s)) {
      return render({ label: toTitleCase(s), variant: 'warning', size, icon: s === 'OPEN' ? 'schedule' : 'pending' });
    }
    if (['PARTIALLY FILLED', 'IN PROGRESS', 'PROCESSING', 'PREMATURE_WITHDRAWAL', 'PREMATURE WITHDRAWAL'].includes(s)) {
      return render({ label: toTitleCase(s.replace(/_/g, ' ')), variant: 'info', size, icon: 'timelapse' });
    }
    if (['FAILED', 'REJECTED', 'DEFAULTED', 'ERROR', 'FROZEN'].includes(s)) {
      return render({ label: toTitleCase(s), variant: 'error', size, icon: 'cancel' });
    }
    return render({ label: toTitleCase(s.replace(/_/g, ' ')), variant: 'neutral', size, icon: 'block' });
  }

  function renderTransactionType(typeOrSide, isIncome, size = 'xs') {
    const raw = String(typeOrSide || 'TRADE');
    const upper = raw.toUpperCase();
    const label = toTitleCase(upper.replace(/_/g, ' '));
    if (isIncome || ['COUPON', 'DIVIDEND', 'RENT', 'DISTRIBUTION', 'INTEREST', 'MATURITY'].some((k) => upper.includes(k))) {
      return render({ label, variant: 'success', size, icon: 'payments' });
    }
    if (upper.includes('SELL') || upper.includes('REDEEM') || upper.includes('WITHDRAW')) {
      return render({ label, variant: 'error', size });
    }
    if (upper.includes('BUY') || upper.includes('SUBSCRIB') || upper.includes('DEPOSIT') || upper.includes('PURCHASE')) {
      return render({ label, variant: 'info', size });
    }
    return render({ label, variant: 'neutral', size });
  }

  function renderRiskBadge(riskLevel, size = 'xs', suffix = '') {
    const r = String(riskLevel || 'Moderate');
    const l = r.toLowerCase();
    let variant = 'error';
    if (l.includes('very low') || l === 'low') variant = 'success';
    else if (l.includes('low to moderate')) variant = 'info';
    else if (l === 'moderate') variant = 'warning';
    return render({
      label: suffix ? `${r} ${suffix}` : r,
      variant,
      size
    });
  }

  function renderSeverityBadge(sev, size = 'xs') {
    const s = String(sev || 'INFO').toUpperCase();
    if (s === 'CRITICAL') return render({ label: 'Critical', variant: 'error', size, icon: 'error' });
    if (s === 'HIGH' || s === 'IMPORTANT') return render({ label: toTitleCase(s), variant: 'warning', size, icon: 'warning' });
    if (s === 'MODERATE' || s === 'MED' || s === 'MEDIUM') return render({ label: s === 'MED' ? 'Medium' : toTitleCase(s), variant: 'info', size });
    return render({ label: toTitleCase(s), variant: 'neutral', size });
  }

  function renderCalendarStatus(status, size = 'xs') {
    const s = String(status || 'SCHEDULED').toUpperCase();
    if (s === 'RELEASED') return render({ label: 'Released', variant: 'success', size, icon: 'check_circle' });
    if (s === 'DELAYED') return render({ label: 'Delayed', variant: 'warning', size, icon: 'warning' });
    if (s === 'CANCELLED') return render({ label: 'Cancelled', variant: 'neutral', size, icon: 'block' });
    return render({ label: 'Scheduled', variant: 'info', size, icon: 'schedule' });
  }

  function renderRatingBadge(rating, size = 'xs') {
    const r = String(rating || '').toUpperCase();
    let variant = 'warning';
    if (r === 'SOV' || r === 'AAA' || r === 'AA+') variant = 'success';
    else if (r === 'AA' || r === 'AA-' || r === 'A+') variant = 'info';
    else if (r.startsWith('B') || r.startsWith('C') || r === 'D') variant = 'error';
    return render({ label: r, variant, size });
  }

  global.BadgeUI = {
    render,
    getMarketStatusMeta,
    renderMarketStatus,
    renderSimulationTag,
    renderCategoryBadge,
    renderOrderStatus,
    renderTransactionType,
    renderRiskBadge,
    renderSeverityBadge,
    renderCalendarStatus,
    renderRatingBadge
  };
})(typeof window !== 'undefined' ? window : globalThis);
