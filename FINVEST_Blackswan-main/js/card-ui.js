/**
 * Black Swan Terminal - Shared Card Design System & Reusable Builders
 * Centralises card variants (info, perf, summary, asset, terminal) with muted
 * financial-terminal tones, clean hierarchy, and AssetLogos integration.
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

  function resolveTone(val, neutralValue = 0) {
    const n = Number(val);
    if (!Number.isFinite(n)) return 'neutral';
    if (n > neutralValue) return 'positive';
    if (n < neutralValue) return 'negative';
    return 'neutral';
  }

  function toneClass(tone) {
    if (tone === 'positive') return 'is-positive';
    if (tone === 'negative') return 'is-negative';
    if (tone === 'cyan') return 'is-cyan';
    if (tone === 'amber') return 'is-amber';
    return 'is-neutral';
  }

  function toneTextClass(tone) {
    if (tone === 'positive') return 'text-[#6ec498]';
    if (tone === 'negative') return 'text-[#df838d]';
    if (tone === 'cyan') return 'text-[#67b4c3]';
    if (tone === 'amber') return 'text-[#d5a358]';
    return 'text-[#f1f3f5]';
  }

  function renderIconBadge(opts = {}) {
    if (opts.logoHtml) return opts.logoHtml;
    if (opts.symbol && global.AssetLogos) {
      return global.AssetLogos.renderAssetLogo({
        symbol: opts.symbol,
        name: opts.name || opts.symbol,
        assetType: opts.assetType,
        size: opts.size || 28,
        src: opts.logoSrc
      });
    }
    if (!opts.icon) return '';
    const tCls = toneClass(opts.tone || 'neutral');
    const px = opts.size || 28;
    const iconPx = Math.max(13, Math.round(px * 0.56));
    return `<span class="bs-badge-circle ${tCls}" style="width:${px}px;height:${px}px;"><span class="material-symbols-outlined" style="font-size:${iconPx}px;">${esc(opts.icon)}</span></span>`;
  }

  function renderPill(html, tone = 'neutral', className = '') {
    if (global.BadgeUI && typeof global.BadgeUI.render === 'function') {
      return global.BadgeUI.render({ labelHtml: html, variant: tone, size: 'xs', className });
    }
    return `<span class="bs-pill ${toneClass(tone)} ${className}">${html}</span>`;
  }

  /**
   * Renders a shared terminal card across 5 variants:
   * - 'info': Standard Information Card
   * - 'perf': Performance Card (directional tint + focal figure + supporting metric)
   * - 'summary': Financial Summary Card (overhead gradient + top edge highlight + hierarchy)
   * - 'asset': Instrument / Asset Card
   * - 'terminal': Compact Terminal Metric Card
   */
  function renderCard(opts = {}) {
    const variant = opts.variant || 'info';
    const tone = opts.tone || 'neutral';
    const layout = opts.layout || (variant === 'perf' ? 'spotlight' : 'standard');
    const tCls = toneClass(tone);
    const vClass = `bs-card bs-card--${variant}`;
    const interactiveCls = opts.onclick ? 'bs-card-interactive' : '';
    const wrapClass = [vClass, tCls, interactiveCls, opts.className || ''].filter(Boolean).join(' ');

    const labelHtml = opts.labelHtml != null ? opts.labelHtml : (opts.label ? esc(opts.label) : '');
    const valueHtml = opts.valueHtml != null ? opts.valueHtml : (opts.value != null ? esc(opts.value) : '');
    const subHtml = opts.subHtml != null ? opts.subHtml : (opts.sub ? esc(opts.sub) : '');
    const numCls = opts.numeric === false ? '' : 'font-num';

    const defaultValueSize =
      variant === 'perf' ? 'text-[20px] sm:text-[22px] font-bold'
      : variant === 'summary' ? 'text-[17px] sm:text-[19px] font-bold'
      : variant === 'terminal' ? 'text-[13.5px] font-bold'
      : 'text-[15px] font-bold';
    const valSizeCls = opts.valueSizeClass || defaultValueSize;
    const valToneCls = opts.valueColorClass || (variant === 'perf' || tone === 'positive' || tone === 'negative' ? toneTextClass(tone) : 'text-[#f1f3f5]');

    const badgeVisual = renderIconBadge({
      icon: opts.icon,
      logoHtml: opts.logoHtml,
      symbol: opts.symbol,
      name: opts.name,
      assetType: opts.assetType,
      logoSrc: opts.logoSrc,
      tone: opts.iconTone || tone,
      size: opts.iconSize || (variant === 'perf' ? 30 : variant === 'summary' ? 28 : 24)
    });

    const clickAttr = opts.onclick ? ` onclick="${opts.onclick}"` : '';
    const titleAttr = opts.title ? ` title="${esc(opts.title)}"` : '';
    const extraAttrs = opts.attrs ? ` ${opts.attrs}` : '';

    let innerHtml = '';

    if (layout === 'spotlight') {
      // Reference-inspired composition: icon/logo badge + top label/pill, hero metric, supporting sub
      innerHtml = `
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            ${badgeVisual}
            <div class="min-w-0">
              ${labelHtml ? `<div class="bs-card-label truncate">${labelHtml}</div>` : ''}
            </div>
          </div>
          ${opts.badgeHtml ? `<div class="shrink-0">${opts.badgeHtml}</div>` : ''}
        </div>
        <div class="mt-2.5 leading-tight tracking-tight ${numCls} ${valSizeCls} ${valToneCls}">${valueHtml}</div>
        ${subHtml ? `<div class="bs-card-sub mt-1 truncate">${subHtml}</div>` : ''}
      `;
    } else if (layout === 'split') {
      // Label + prominent value on left, contextual icon pill / right detail on right
      innerHtml = `
        <div class="flex items-center justify-between gap-2.5">
          <div class="min-w-0">
            ${labelHtml ? `<div class="bs-card-label truncate">${labelHtml}</div>` : ''}
            <div class="mt-1 leading-tight tracking-tight ${numCls} ${valSizeCls} ${valToneCls}">${valueHtml}</div>
            ${subHtml ? `<div class="bs-card-sub mt-1 truncate">${subHtml}</div>` : ''}
          </div>
          <div class="flex flex-col items-end gap-1 shrink-0">
            ${badgeVisual}
            ${opts.badgeHtml || ''}
          </div>
        </div>
      `;
    } else {
      // Standard & Compact Terminal layout
      innerHtml = `
        <div class="flex items-center justify-between gap-1.5">
          ${labelHtml ? `<span class="bs-card-label truncate">${labelHtml}</span>` : '<span></span>'}
          ${opts.badgeHtml ? `<span class="shrink-0">${opts.badgeHtml}</span>` : badgeVisual}
        </div>
        <div class="${variant === 'terminal' ? 'mt-1' : 'mt-1.5'} leading-tight tracking-tight ${numCls} ${valSizeCls} ${valToneCls}">${valueHtml}</div>
        ${subHtml ? `<div class="bs-card-sub mt-1 truncate">${subHtml}</div>` : ''}
      `;
    }

    return `<div class="${wrapClass}"${clickAttr}${titleAttr}${extraAttrs}>${innerHtml}</div>`;
  }

  /**
   * Shared Entity Card (HDFC Bank visual standard: wide dark surface, clean identity + vertical pipe,
   * tabular monospace price & delta pill, pipe-separated 2x2 metrics, real-history candlestick backdrop,
   * and blended right-side real-world photography).
   */
  function renderEntityCard(opts = {}) {
    const o = opts || {};
    const assetType = o.assetType || 'EQUITY';
    const category = o.category || o.sector || '';
    const theme = global.EntityVisuals
      ? global.EntityVisuals.getCategoryTheme(assetType, category || o.symbol)
      : { accent: '#5ea4b3', accentSoft: 'rgba(94,164,179,0.16)', tint: 'rgba(94,164,179,0.06)' };

    const logoHtml = o.logoHtml != null
      ? o.logoHtml
      : (global.AssetLogos
          ? global.AssetLogos.renderAssetLogo({
              symbol: o.logoSymbol || o.symbol || o.id,
              name: o.name || o.title,
              assetType: o.logoAssetType || assetType,
              size: o.logoSize || 36
            })
          : '');

    const artHtml = o.hideVisual || !global.EntityVisuals
      ? ''
      : global.EntityVisuals.renderCardVisual({
          assetType,
          symbol: o.visualSymbol || o.symbol || o.id,
          category,
          imageUrl: o.imageUrl || '',
          photoUrl: o.photoUrl || '',
          photoPos: o.photoPos || '',
          history: o.history || null,
          showCandles: o.showCandles
        });

    const title = esc(o.name || o.title || '');
    const subtitleHtml = o.subtitleHtml != null ? o.subtitleHtml : esc(o.subtitle || '');
    const priceHtml = o.priceHtml != null ? o.priceHtml : esc(o.price || '');
    const unitHtml = o.unitHtml != null ? o.unitHtml : (o.unit ? `<span class="text-[11px] font-normal text-[#8b949e] ml-1">${esc(o.unit)}</span>` : '');
    const changeHtml = o.changeHtml != null ? o.changeHtml : '';
    const topRightHtml = o.topRightHtml != null ? o.topRightHtml : '';
    const idTagHtml = o.idTagHtml != null
      ? o.idTagHtml
      : (o.symbol ? `<span class="text-[11.5px] font-num font-medium text-[#8b9aa8]">${esc(o.symbol)}</span>` : '');

    // Delta pill helper: wrap delta in clean bordered pill with neutral grey when flat (0.00)
    let formattedChangeHtml = '';
    if (changeHtml) {
      if (changeHtml.includes('bs-ev-delta-pill')) {
        formattedChangeHtml = changeHtml;
      } else {
        const plainTxt = changeHtml.replace(/<[^>]*>/g, '').trim();
        const hasNonZeroDigit = /[1-9]/.test(plainTxt);
        const isNeutralQuote = plainTxt.toLowerCase().includes('unit quote');
        const pillState = (!hasNonZeroDigit || isNeutralQuote)
          ? 'is-flat'
          : (/(?:^|\s|\(|▲)-[0-9₹]/.test(plainTxt) || plainTxt.includes('▼') || changeHtml.includes('#df838d'))
            ? 'is-down'
            : (changeHtml.includes('#6ec498') || plainTxt.includes('▲') || /\+[0-9₹]/.test(plainTxt))
              ? 'is-up'
              : 'is-flat';
        formattedChangeHtml = `<span class="bs-ev-delta-pill ${pillState} font-num">${changeHtml}</span>`;
      }
    }

    // Format category badge with sleek neutral bordered pill if simple category passed
    const categoryBadgeHtml = o.categoryBadgeHtml || (category ? `<span class="bs-ev-sector-pill">${esc(category)}</span>` : '');

    const metrics = Array.isArray(o.metrics) ? o.metrics : [];
    const metricsHtml = metrics.length
      ? `<div class="bs-entity-metrics${o.wideMetrics ? ' bs-entity-metrics--wide' : ''}">
          ${metrics.map((m) => `
            <div class="bs-entity-metric-cell">
              <div class="bs-entity-metric-label truncate">${esc(m.label)}</div>
              <div class="bs-entity-metric-val font-num truncate ${m.tone ? toneTextClass(m.tone) : ''}">${m.valueHtml != null ? m.valueHtml : esc(m.value || '—')}</div>
            </div>
          `).join('')}
        </div>`
      : '';

    const ctaText = esc(o.ctaLabel || 'Open Terminal');
    const footerRightHtml = o.footerRightHtml != null ? o.footerRightHtml : '';
    const compactCls = o.compact ? ' bs-entity-card--compact' : '';
    const selectedCls = o.selected ? ' is-selected' : '';
    const clickCls = o.onclick ? ' is-clickable' : '';
    const extraCls = o.className ? ` ${esc(o.className)}` : '';
    const clickAttr = o.onclick ? ` onclick="${esc(o.onclick)}"` : '';
    const extraAttrs = o.attrs ? ` ${o.attrs}` : '';
    const styleVars = `--bs-ev-tint:${theme.tint};--bs-ev-hover:${theme.accentSoft};`;

    return `
      <div class="bs-entity-card${compactCls}${selectedCls}${clickCls}${extraCls}" style="${styleVars}"${clickAttr}${extraAttrs}>
        ${artHtml}
        <div class="bs-entity-card__inner">
          <div>
            <div class="flex items-start justify-between gap-2">
              <div class="flex items-center gap-3 min-w-0">
                ${logoHtml}
                <span class="bs-ev-ident-sep" aria-hidden="true"></span>
                <div class="min-w-0">
                  <h3 class="text-[16px] sm:text-[17px] font-bold text-[#f1f5f9] truncate leading-tight tracking-tight">${title}</h3>
                  <div class="flex items-center gap-2 flex-wrap mt-1">
                    ${idTagHtml}
                    ${categoryBadgeHtml}
                  </div>
                </div>
              </div>
              ${topRightHtml ? `<div class="shrink-0 flex items-center gap-1">${topRightHtml}</div>` : ''}
            </div>
            ${subtitleHtml ? `<div class="text-[11px] text-[#8492a0] mt-2 line-clamp-1 max-w-[66%]">${subtitleHtml}</div>` : ''}
          </div>

          <div class="mt-1">
            <div class="flex items-center flex-wrap gap-x-3 gap-y-1">
              <div class="text-[23px] sm:text-[25px] font-bold font-num text-[#f8fafc] leading-none tracking-tight">${priceHtml}${unitHtml}</div>
              ${formattedChangeHtml}
            </div>
            ${o.extraBodyHtml || ''}
            ${metricsHtml ? `<div class="mt-3">${metricsHtml}</div>` : ''}
          </div>
        </div>

        <div class="bs-entity-footer">
          <span class="bs-entity-cta">
            <span>${ctaText}</span>
            <span aria-hidden="true">→</span>
          </span>
          ${footerRightHtml ? `<div class="flex items-center gap-1.5 shrink-0">${footerRightHtml}</div>` : ''}
        </div>
      </div>
    `;
  }

  /**
   * Shared Detail Page Header Hero + Integrated Tab Navigation
   */
  function renderDetailHeader(opts = {}) {
    const o = opts || {};
    const assetType = o.assetType || 'EQUITY';
    const category = o.category || o.sector || '';
    const theme = global.EntityVisuals
      ? global.EntityVisuals.getCategoryTheme(assetType, category || o.symbol)
      : { accent: '#5ea4b3', accentSoft: 'rgba(94,164,179,0.16)', tint: 'rgba(94,164,179,0.06)' };

    const logoHtml = o.logoHtml != null
      ? o.logoHtml
      : (global.AssetLogos
          ? global.AssetLogos.renderAssetLogo({
              symbol: o.logoSymbol || o.symbol || o.id,
              name: o.title || o.name,
              assetType: o.logoAssetType || assetType,
              size: o.logoSize || 38
            })
          : '');

    const heroArtHtml = o.hideVisual || !global.EntityVisuals
      ? ''
      : global.EntityVisuals.renderHeroVisual({
          assetType,
          symbol: o.visualSymbol || o.symbol || o.id,
          category,
          imageUrl: o.imageUrl || ''
        });

    const badgesHtml = Array.isArray(o.badgesHtml) ? o.badgesHtml.join('') : (o.badgesHtml || '');
    const kpisHtml = Array.isArray(o.kpis) && o.kpis.length
      ? `<div class="pl-4 border-l border-white/10 space-y-1 text-[11px] min-w-[140px]">
          ${o.kpis.map((k) => `
            <div class="flex items-center justify-between gap-3">
              <span class="text-[#8b949e]">${esc(k.label)}</span>
              <span class="font-num font-semibold ${k.tone ? toneTextClass(k.tone) : 'text-[#e6edf3]'}">${k.valueHtml != null ? k.valueHtml : esc(k.value || '—')}</span>
            </div>
          `).join('')}
        </div>`
      : (o.rightStatsHtml || '');

    const tabs = Array.isArray(o.tabs) ? o.tabs : [];
    const tabsHtml = tabs.length
      ? `<div class="bs-detail-tabs">
          ${tabs.map((t) => {
            const active = t.id === o.activeTab;
            const clickJs = t.onclick || (o.tabHandler ? `${o.tabHandler}('${t.id}')` : '');
            const attrName = o.tabDataAttr ? ` ${o.tabDataAttr}="${esc(t.id)}"` : '';
            return `<button type="button"${attrName} onclick="${esc(clickJs)}" class="bs-detail-tab${active ? ' is-active' : ''}">${esc(t.label)}</button>`;
          }).join('')}
        </div>`
      : '';

    return `
      <div class="bs-detail-hero" style="--bs-ev-tint:${theme.tint};">
        ${heroArtHtml}
        <div class="bs-detail-topbar">
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" onclick="${esc(o.backOnclick || "navigateTo('markets')")}" class="bs-btn-ghost">
              ← ${esc(o.backLabel || 'Back to Markets')}
            </button>
            ${o.topLeftExtraHtml || ''}
          </div>
          <div class="flex flex-wrap items-center gap-2 text-[11px]">
            ${o.topRightHtml || ''}
          </div>
        </div>

        <div class="bs-detail-main">
          <div class="flex items-start gap-3.5 min-w-0">
            ${logoHtml}
            <div class="min-w-0">
              ${badgesHtml ? `<div class="flex items-center gap-1.5 flex-wrap">${badgesHtml}</div>` : ''}
              <h1 class="text-[20px] sm:text-[22px] font-bold text-white mt-1 leading-snug tracking-tight">${o.titleHtml != null ? o.titleHtml : esc(o.title || '')}</h1>
              ${o.subtitleHtml ? `<div class="text-[11.5px] text-[#8b949e] mt-0.5">${o.subtitleHtml}</div>` : ''}
            </div>
          </div>

          <div class="bs-detail-price-block shrink-0">
            <div>
              <div class="text-[9.5px] uppercase tracking-wider text-[#8b949e] font-semibold">${esc(o.priceLabel || 'Current Price')}</div>
              <div class="text-[24px] sm:text-[26px] font-bold font-num leading-tight ${o.priceTone ? toneTextClass(o.priceTone) : 'text-white'}">${o.priceHtml != null ? o.priceHtml : esc(o.price || '')}${o.unit ? `<span class="text-[11px] font-normal text-[#8b949e] ml-1">${esc(o.unit)}</span>` : ''}</div>
              ${o.changeHtml ? `<div class="text-[11.5px] font-num font-semibold mt-0.5">${o.changeHtml}</div>` : ''}
            </div>
            ${kpisHtml}
          </div>
        </div>

        ${tabsHtml}
      </div>
    `;
  }

  /**
   * Compact segmented metric bar (replaces verbose row-of-identical-cards strips)
   */
  function renderMetricStrip(items = [], cols) {
    const colCount = cols || items.length;
    const modCls = [5, 6, 9].includes(colCount) ? ` bs-metric-grid--${colCount}` : '';
    return `
      <div class="bs-metric-grid${modCls}">
        ${items.map((m) => `
          <div class="bs-metric-tile">
            <div class="text-[9.5px] uppercase tracking-wider text-[#7f8a96]">${esc(m.label)}</div>
            <div class="text-[12.5px] font-bold font-num mt-0.5 ${m.tone ? toneTextClass(m.tone) : 'text-[#e6edf3]'}">${m.valueHtml != null ? m.valueHtml : esc(m.value || '—')}</div>
            ${m.sub ? `<div class="text-[9.5px] text-[#7f8a96] font-num mt-0.5">${esc(m.sub)}</div>` : ''}
          </div>
        `).join('')}
      </div>
    `;
  }

  /**
   * Compact Cards | Table segmented toggle
   */
  function renderViewModeToggle(mode, onclickFnName) {
    const isTable = mode === 'table';
    return `
      <div class="bs-view-toggle" role="group" aria-label="View Mode">
        <button type="button" onclick="${esc(onclickFnName)}('cards')" class="bs-view-toggle-btn${!isTable ? ' is-active' : ''}">
          <span class="material-symbols-outlined text-[13px]">grid_view</span>
          <span>Cards</span>
        </button>
        <button type="button" onclick="${esc(onclickFnName)}('table')" class="bs-view-toggle-btn${isTable ? ' is-active' : ''}">
          <span class="material-symbols-outlined text-[13px]">table_rows</span>
          <span>Table</span>
        </button>
      </div>
    `;
  }

  global.CardUI = {
    resolveTone,
    toneClass,
    toneTextClass,
    renderIconBadge,
    renderPill,
    renderCard,
    renderEntityCard,
    renderDetailHeader,
    renderMetricStrip,
    renderViewModeToggle
  };
})(typeof window !== 'undefined' ? window : globalThis);
