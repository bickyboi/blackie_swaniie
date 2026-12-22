/**
 * Black Swan Terminal - Interactive Maharashtra Property Map Component
 * Supports MapLibre GL JS (OpenStreetMap / CARTO Dark tiles + GeoJSON overlays)
 * with automatic interactive local GeoJSON SVG fallback when offline or headless.
 */
(function (global) {
  'use strict';

  const CATEGORY_COLORS = {
    Residential: '#3b82f6',
    Commercial: '#a855f7',
    Industrial: '#ff9800'
  };

  function getGeo() {
    return global.MaharashtraGeo || {
      MAHARASHTRA_BOUNDS: { minLng: 72.55, maxLng: 81.05, minLat: 15.55, maxLat: 22.15, center: [76.25, 19.15] },
      STATE_GEOJSON: { type: 'FeatureCollection', features: [] },
      DISTRICTS_GEOJSON: { type: 'FeatureCollection', features: [] },
      CITY_LABELS: [],
      CORRIDOR_LINES: []
    };
  }

  /**
   * Project [lng, lat] onto SVG canvas [width x height] with zoom + pan offset.
   */
  function projectCoord(lng, lat, width, height, pad, viewState) {
    const geo = getGeo();
    const b = geo.MAHARASHTRA_BOUNDS;
    const innerW = width - pad * 2;
    const innerH = height - pad * 2;
    const normX = (lng - b.minLng) / (b.maxLng - b.minLng);
    const normY = 1 - (lat - b.minLat) / (b.maxLat - b.minLat);

    const baseX = pad + normX * innerW;
    const baseY = pad + normY * innerH;

    const zoom = (viewState && viewState.zoom) || 1;
    const cx = (viewState && viewState.centerLng) || ((b.minLng + b.maxLng) / 2);
    const cy = (viewState && viewState.centerLat) || ((b.minLat + b.maxLat) / 2);
    const cNormX = (cx - b.minLng) / (b.maxLng - b.minLng);
    const cNormY = 1 - (cy - b.minLat) / (b.maxLat - b.minLat);
    const cBaseX = pad + cNormX * innerW;
    const cBaseY = pad + cNormY * innerH;

    return {
      x: width / 2 + (baseX - cBaseX) * zoom,
      y: height / 2 + (baseY - cBaseY) * zoom
    };
  }

  /**
   * Cluster nearby markers in pixel space when zoom is low so dense Mumbai/Pune nodes stay clean.
   */
  function clusterMarkers(properties, width, height, pad, viewState, disableCluster) {
    const zoom = (viewState && viewState.zoom) || 1;
    const radiusPx = disableCluster || zoom >= 3.2 ? 0 : zoom >= 2.0 ? 22 : 34;
    const projected = (properties || []).map((p) => {
      const pt = projectCoord(p.lng, p.lat, width, height, pad, viewState);
      return { prop: p, x: pt.x, y: pt.y };
    });

    if (radiusPx <= 0) {
      return projected.map((item) => ({
        type: 'single',
        x: item.x,
        y: item.y,
        prop: item.prop,
        items: [item.prop],
        count: 1
      }));
    }

    const used = new Array(projected.length).fill(false);
    const clusters = [];

    for (let i = 0; i < projected.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      const group = [projected[i]];
      for (let j = i + 1; j < projected.length; j++) {
        if (used[j]) continue;
        const dx = projected[i].x - projected[j].x;
        const dy = projected[i].y - projected[j].y;
        if (Math.hypot(dx, dy) <= radiusPx) {
          used[j] = true;
          group.push(projected[j]);
        }
      }

      if (group.length === 1) {
        clusters.push({
          type: 'single',
          x: group[0].x,
          y: group[0].y,
          prop: group[0].prop,
          items: [group[0].prop],
          count: 1
        });
      } else {
        const avgX = group.reduce((s, g) => s + g.x, 0) / group.length;
        const avgY = group.reduce((s, g) => s + g.y, 0) / group.length;
        const avgLat = group.reduce((s, g) => s + g.prop.lat, 0) / group.length;
        const avgLng = group.reduce((s, g) => s + g.prop.lng, 0) / group.length;
        clusters.push({
          type: 'cluster',
          x: avgX,
          y: avgY,
          lat: avgLat,
          lng: avgLng,
          items: group.map((g) => g.prop),
          count: group.length
        });
      }
    }

    return clusters;
  }

  /**
   * Build interactive local GeoJSON SVG markup for Maharashtra (works online, offline, and in headless QA).
   */
  function buildFallbackSvgMarkup(options) {
    const opts = options || {};
    const properties = opts.properties || [];
    const selectedId = opts.selectedId || null;
    const width = opts.width || 760;
    const height = opts.height || 470;
    const pad = opts.mini ? 18 : 30;
    const viewState = opts.viewState || {
      zoom: opts.mini ? 1.1 : 1.0,
      centerLng: 76.25,
      centerLat: 19.05
    };
    const geo = getGeo();

    function ringToPath(coords) {
      return coords.map((pt, idx) => {
        const p = projectCoord(pt[0], pt[1], width, height, pad, viewState);
        return `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      }).join(' ') + ' Z';
    }

    const districtPaths = (geo.DISTRICTS_GEOJSON.features || []).map((f) => {
      const coords = (f.geometry && f.geometry.coordinates && f.geometry.coordinates[0]) || [];
      if (!coords.length) return '';
      const d = ringToPath(coords);
      return `<path d="${d}" fill="rgba(16, 28, 38, 0.55)" stroke="rgba(100, 116, 139, 0.28)" stroke-width="1"/>`;
    }).join('');

    const statePaths = (geo.STATE_GEOJSON.features || []).map((f) => {
      const coords = (f.geometry && f.geometry.coordinates && f.geometry.coordinates[0]) || [];
      if (!coords.length) return '';
      const d = ringToPath(coords);
      return `<path d="${d}" fill="rgba(0, 229, 255, 0.04)" stroke="#00e5ff" stroke-opacity="0.55" stroke-width="1.8"/>`;
    }).join('');

    const corridorPaths = (geo.CORRIDOR_LINES || []).map((c) => {
      const pts = c.coords.map((pt, idx) => {
        const p = projectCoord(pt[0], pt[1], width, height, pad, viewState);
        return `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      }).join(' ');
      return `<path d="${pts}" fill="none" stroke="rgba(255, 152, 0, 0.28)" stroke-width="1.4" stroke-dasharray="4 3"/>`;
    }).join('');

    const cityLabelsSvg = opts.mini ? '' : (geo.CITY_LABELS || []).map((city) => {
      const p = projectCoord(city.lng, city.lat, width, height, pad, viewState);
      return `<g transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})" pointer-events="none">` +
        `<circle r="2" fill="#64748b"/>` +
        `<text x="5" y="-4" fill="#94a3b8" font-size="9" font-family="Inter, sans-serif">${city.name}</text>` +
        `</g>`;
    }).join('');

    const clusters = clusterMarkers(properties, width, height, pad, viewState, Boolean(opts.mini));

    // Render singles and clusters; ensure selected property marker renders crisp on top
    const singlesFirst = clusters.filter((c) => !c.prop || c.prop.id !== selectedId);
    const selectedCluster = clusters.find((c) => c.prop && c.prop.id === selectedId);
    const orderedClusters = selectedCluster ? [...singlesFirst, selectedCluster] : clusters;

    const markersSvg = orderedClusters.map((c) => {
      if (c.type === 'cluster') {
        const containsSelected = selectedId && c.items.some((p) => p.id === selectedId);
        const ringColor = containsSelected ? '#00e5ff' : '#38bdf8';
        return `<g class="mh-map-cluster" data-cluster-lat="${c.lat.toFixed(4)}" data-cluster-lng="${c.lng.toFixed(4)}" ` +
          `data-cluster-count="${c.count}" transform="translate(${c.x.toFixed(1)},${c.y.toFixed(1)})" style="cursor:pointer;">` +
          `<circle r="16" fill="rgba(0, 229, 255, 0.14)" stroke="${ringColor}" stroke-width="1.5"/>` +
          `<circle r="11" fill="#0d131a" stroke="${ringColor}" stroke-width="1.6"/>` +
          `<text y="3.5" text-anchor="middle" fill="#f8fafc" font-size="10" font-weight="700" font-family="IBM Plex Mono, monospace">${c.count}</text>` +
          `</g>`;
      }

      const prop = c.prop;
      const isSelected = prop.id === selectedId;
      const color = CATEGORY_COLORS[prop.category] || '#00e5ff';
      const r = isSelected ? 8 : 5.5;
      const upDownColor = prop.pctChange > 0 ? '#00e676' : prop.pctChange < 0 ? '#ff3d57' : '#94a3b8';

      return `<g class="mh-map-marker ${isSelected ? 'is-selected' : ''}" data-property-id="${prop.id}" ` +
        `transform="translate(${c.x.toFixed(1)},${c.y.toFixed(1)})" style="cursor:pointer;">` +
        `<title>${prop.id} · ${prop.name} (${prop.city}) — ₹${Number(prop.currentPrice).toLocaleString('en-IN')}/sq.ft</title>` +
        (isSelected ? `<circle r="15" fill="rgba(0, 229, 255, 0.16)" stroke="#00e5ff" stroke-width="1.5"/>` : '') +
        `<circle r="${r}" fill="${color}" stroke="${isSelected ? '#ffffff' : '#060708'}" stroke-width="${isSelected ? 2 : 1.5}"/>` +
        (isSelected || (viewState.zoom >= 2.2 && !opts.mini)
          ? `<rect x="9" y="-11" width="${Math.max(66, prop.id.length * 7 + 16)}" height="18" rx="3" fill="rgba(6,7,8,0.88)" stroke="${isSelected ? '#00e5ff' : color}" stroke-width="0.9"/>` +
            `<text x="14" y="1" fill="#f8fafc" font-size="9" font-weight="700" font-family="IBM Plex Mono, monospace">${prop.id}</text>` +
            `<circle cx="${Math.max(66, prop.id.length * 7 + 16) + 2}" cy="-2" r="2.2" fill="${upDownColor}"/>`
          : '') +
        `</g>`;
    }).join('');

    // Gridlines for terminal aesthetic
    const gridLines = [];
    for (let x = 80; x < width; x += 80) {
      gridLines.push(`<line x1="${x}" y1="0" x2="${x}" y2="${height}" stroke="#141921" stroke-width="0.8"/>`);
    }
    for (let y = 60; y < height; y += 60) {
      gridLines.push(`<line x1="0" y1="${y}" x2="${width}" y2="${y}" stroke="#141921" stroke-width="0.8"/>`);
    }

    return `<svg class="mh-fallback-svg" viewBox="0 0 ${width} ${height}" width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Interactive Maharashtra Property Map">` +
      `<rect width="${width}" height="${height}" fill="#070a0f"/>` +
      gridLines.join('') +
      districtPaths +
      statePaths +
      corridorPaths +
      cityLabelsSvg +
      markersSvg +
      `<text x="12" y="${height - 10}" fill="#64748b" font-size="9" font-family="Inter, sans-serif">MAHARASHTRA GEOJSON VECTOR LAYER • ZOOM <tspan font-family="IBM Plex Mono, monospace">${viewState.zoom.toFixed(1)}x</tspan></text>` +
      `</svg>`;
  }

  class MaharashtraMapWidget {
    constructor(containerEl, options) {
      this.container = containerEl;
      this.options = options || {};
      this.mode = 'fallback'; // 'maplibre' | 'fallback'
      this.map = null;
      this.tileStatus = 'loading';
      this.viewState = {
        zoom: this.options.mini ? 2.4 : 1.0,
        centerLng: this.options.centerLng || 76.25,
        centerLat: this.options.centerLat || 19.05
      };
      this.properties = this.options.properties || [];
      this.selectedId = this.options.selectedId || null;
      this.onSelect = typeof this.options.onSelect === 'function' ? this.options.onSelect : function () {};
      this._dragging = false;
      this._dragStart = null;
      this._init();
    }

    _canTryMapLibre() {
      if (this.options.forceFallback) return false;
      if (typeof global.maplibregl === 'undefined') return false;
      if (typeof document === 'undefined' || !this.container) return false;
      // Avoid launching broken MapLibre in synthetic Node DOM where canvas WebGL doesn't exist
      try {
        const testCanvas = document.createElement('canvas');
        if (!testCanvas || typeof testCanvas.getContext !== 'function') return false;
        const gl = testCanvas.getContext('webgl') || testCanvas.getContext('experimental-webgl');
        return Boolean(gl);
      } catch (e) {
        return false;
      }
    }

    _init() {
      if (!this.container) return;
      if (this._canTryMapLibre()) {
        this._initMapLibre();
      } else {
        this.mode = 'fallback';
        this.tileStatus = 'local-geojson';
        this._renderFallback();
      }
    }

    _getBasemapStyle(mode) {
      const m = mode || this.basemapMode || 'dark';
      if (m === 'streets') {
        return {
          version: 8,
          sources: {
            'esri-streets': {
              type: 'raster',
              tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}'],
              tileSize: 256,
              attribution: '© Esri, OpenStreetMap contributors'
            }
          },
          layers: [
            { id: 'esri-streets-layer', type: 'raster', source: 'esri-streets', minzoom: 0, maxzoom: 17 }
          ]
        };
      }
      if (m === 'satellite') {
        return {
          version: 8,
          sources: {
            'esri-imagery': {
              type: 'raster',
              tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
              tileSize: 256,
              attribution: '© Esri, Maxar, Earthstar Geographics'
            },
            'esri-dark-labels': {
              type: 'raster',
              tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}'],
              tileSize: 256
            }
          },
          layers: [
            { id: 'esri-imagery-layer', type: 'raster', source: 'esri-imagery', minzoom: 0, maxzoom: 17 },
            { id: 'esri-ref', type: 'raster', source: 'esri-dark-labels', minzoom: 0, maxzoom: 16 }
          ]
        };
      }
      return {
        version: 8,
        sources: {
          'esri-dark-gray': {
            type: 'raster',
            tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'],
            tileSize: 256,
            attribution: '© Esri, OpenStreetMap contributors'
          },
          'esri-dark-labels': {
            type: 'raster',
            tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}'],
            tileSize: 256
          }
        },
        layers: [
          { id: 'esri-base', type: 'raster', source: 'esri-dark-gray', minzoom: 0, maxzoom: 16 },
          { id: 'esri-ref', type: 'raster', source: 'esri-dark-labels', minzoom: 0, maxzoom: 16 }
        ]
      };
    }

    _initMapLibre() {
      const geo = getGeo();
      const mapEl = this.container.querySelector('.mh-map-canvas') || this.container;
      this._domMarkers = [];
      this.basemapMode = this.options.basemapMode || 'dark';
      this._hasInitialFit = false;
      try {
        this.map = new global.maplibregl.Map({
          container: mapEl,
          style: this._getBasemapStyle(this.basemapMode),
          center: this.options.mini && this.selectedId ? [this.viewState.centerLng, this.viewState.centerLat] : geo.MAHARASHTRA_BOUNDS.center,
          zoom: this.options.mini ? 12 : 5.8,
          minZoom: 4.5,
          maxZoom: 17,
          attributionControl: true
        });

        this.mode = 'maplibre';
        this.tileStatus = 'loading';
        if (typeof this.map.addControl === 'function' && global.maplibregl.ScaleControl && !this.options.mini) {
          this.map.addControl(new global.maplibregl.ScaleControl({ maxWidth: 100, unit: 'metric' }), 'bottom-left');
        }

        const applyInitialBoundsAndMarkers = () => {
          if (!this.map) return;
          if (typeof this.map.resize === 'function') this.map.resize();
          if (!this._hasInitialFit && !this.options.mini && this.map.fitBounds) {
            this._hasInitialFit = true;
            this.map.fitBounds(
              [[geo.MAHARASHTRA_BOUNDS.minLng, geo.MAHARASHTRA_BOUNDS.minLat], [geo.MAHARASHTRA_BOUNDS.maxLng, geo.MAHARASHTRA_BOUNDS.maxLat]],
              { padding: 28, duration: 0 }
            );
          }
          this._syncMapLibreDomMarkers();
        };

        // Ensure canvas stretches cleanly after container settles without overriding later user zooms
        applyInitialBoundsAndMarkers();
        if (typeof global.requestAnimationFrame === 'function') {
          global.requestAnimationFrame(() => {
            if (this.map && typeof this.map.resize === 'function') this.map.resize();
            this._syncMapLibreDomMarkers();
          });
        }
        setTimeout(() => {
          if (this.map && typeof this.map.resize === 'function') this.map.resize();
          if (!this.options.mini && this.map && this.map.fitBounds) {
            this.map.fitBounds(
              [[geo.MAHARASHTRA_BOUNDS.minLng, geo.MAHARASHTRA_BOUNDS.minLat], [geo.MAHARASHTRA_BOUNDS.maxLng, geo.MAHARASHTRA_BOUNDS.maxLat]],
              { padding: 28, duration: 0 }
            );
          }
          this._syncMapLibreDomMarkers();
        }, 120);
        if (typeof global.ResizeObserver === 'function' && mapEl) {
          this._resizeObserver = new global.ResizeObserver(() => {
            if (this.map && typeof this.map.resize === 'function') this.map.resize();
            this._syncMapLibreDomMarkers();
          });
          this._resizeObserver.observe(mapEl);
        }

        let loadTimeout = setTimeout(() => {
          if (this.tileStatus === 'loading') {
            this.switchToFallback('Map tiles timed out — switched to bundled Maharashtra GeoJSON map.');
          }
        }, 7000);

        this.map.on('load', () => {
          clearTimeout(loadTimeout);
          this.tileStatus = 'live';
          if (typeof this.map.resize === 'function') this.map.resize();
          this._setupMapLibreLayers();
          if (!this.options.mini && this.map.fitBounds) {
            this.map.fitBounds(
              [[geo.MAHARASHTRA_BOUNDS.minLng, geo.MAHARASHTRA_BOUNDS.minLat], [geo.MAHARASHTRA_BOUNDS.maxLng, geo.MAHARASHTRA_BOUNDS.maxLat]],
              { padding: 28, duration: 0 }
            );
          }
          this._syncMapLibreDomMarkers();
        });

        this.map.on('zoomend', () => this._syncMapLibreDomMarkers());
        this.map.on('moveend', () => this._syncMapLibreDomMarkers());

        this.map.on('error', () => {
          if (this.tileStatus === 'loading') {
            clearTimeout(loadTimeout);
            this.switchToFallback('Map tiles offline or blocked — showing bundled Maharashtra GeoJSON map.');
          }
        });
      } catch (err) {
        this.switchToFallback('WebGL map unavailable — showing bundled Maharashtra GeoJSON map.');
      }
    }

    switchToFallback(reason) {
      this._clearDomMarkers();
      if (this._resizeObserver) {
        try { this._resizeObserver.disconnect(); } catch (e) {}
        this._resizeObserver = null;
      }
      if (this.map && typeof this.map.remove === 'function') {
        try { this.map.remove(); } catch (e) {}
      }
      this.map = null;
      this.mode = 'fallback';
      this.tileStatus = reason ? 'fallback-notice' : 'local-geojson';
      this.fallbackReason = reason || '';
      this._renderFallback();
    }

    _setupMapLibreLayers() {
      if (!this.map) return;
      const geo = getGeo();

      // Regional districts shading
      if (geo.DISTRICTS_GEOJSON && !this.map.getSource('mh-districts')) {
        this.map.addSource('mh-districts', { type: 'geojson', data: geo.DISTRICTS_GEOJSON });
      }
      if (this.map.getSource('mh-districts') && !this.map.getLayer('mh-districts-outline')) {
        this.map.addLayer({
          id: 'mh-districts-outline',
          type: 'line',
          source: 'mh-districts',
          paint: {
            'line-color': '#64748b',
            'line-width': 1,
            'line-dasharray': [3, 3],
            'line-opacity': 0.35
          }
        });
      }

      // Expressway & infrastructure corridors
      const corridorsGeoJson = {
        type: 'FeatureCollection',
        features: (geo.CORRIDOR_LINES || []).map((c) => ({
          type: 'Feature',
          properties: { name: c.name },
          geometry: { type: 'LineString', coordinates: c.coords }
        }))
      };
      if (!this.map.getSource('mh-corridors')) {
        this.map.addSource('mh-corridors', { type: 'geojson', data: corridorsGeoJson });
      }
      if (!this.map.getLayer('mh-corridors-line')) {
        this.map.addLayer({
          id: 'mh-corridors-line',
          type: 'line',
          source: 'mh-corridors',
          paint: {
            'line-color': '#ff9800',
            'line-width': 1.8,
            'line-dasharray': [4, 3],
            'line-opacity': 0.45
          }
        });
      }

      // Maharashtra State perimeter fill & cyan border
      if (!this.map.getSource('mh-state')) {
        this.map.addSource('mh-state', { type: 'geojson', data: geo.STATE_GEOJSON });
      }
      if (!this.map.getLayer('mh-state-fill')) {
        this.map.addLayer({
          id: 'mh-state-fill',
          type: 'fill',
          source: 'mh-state',
          paint: {
            'fill-color': '#00e5ff',
            'fill-opacity': this.basemapMode === 'dark' ? 0.045 : 0.03
          }
        });
      }
      if (!this.map.getLayer('mh-state-outline')) {
        this.map.addLayer({
          id: 'mh-state-outline',
          type: 'line',
          source: 'mh-state',
          paint: { 'line-color': '#00e5ff', 'line-width': 2.2, 'line-opacity': 0.78 }
        });
      }
    }

    setBasemap(mode) {
      this.basemapMode = mode || 'dark';
      if (this.mode !== 'maplibre' || !this.map) return;
      this.map.setStyle(this._getBasemapStyle(this.basemapMode));
      this.map.once('styledata', () => {
        this._setupMapLibreLayers();
        this._syncMapLibreDomMarkers();
      });
    }

    flyToRegion(lng, lat, zoom) {
      if (this.mode === 'maplibre' && this.map) {
        this.map.easeTo({ center: [lng, lat], zoom: zoom || 9.8, duration: 500 });
        return;
      }
      this.viewState = { zoom: zoom >= 9 ? 3.2 : 1.0, centerLng: lng, centerLat: lat };
      this._renderFallback();
    }

    _clearDomMarkers() {
      if (Array.isArray(this._domMarkers)) {
        this._domMarkers.forEach((m) => {
          try { m.remove(); } catch (e) {}
        });
      }
      this._domMarkers = [];
    }

    /**
     * Render interactive HTML DOM Markers (clusters + individual pins) directly on MapLibre.
     * Avoids GeoJSON Web Worker & glyph font failures while keeping markers sharp & clickable.
     */
    _syncMapLibreDomMarkers() {
      if (this.mode !== 'maplibre' || !this.map || !global.maplibregl) return;
      this._clearDomMarkers();

      const props = this.properties || [];
      if (!props.length) return;

      const zoom = typeof this.map.getZoom === 'function' ? this.map.getZoom() : 6;
      const radiusPx = this.options.mini || zoom >= 9.5 ? 0 : zoom >= 7.5 ? 20 : 28;
      const projected = props.map((p) => {
        const pt = this.map.project([p.lng, p.lat]);
        return { prop: p, x: pt.x, y: pt.y };
      });

      const used = new Array(projected.length).fill(false);
      const groups = [];

      for (let i = 0; i < projected.length; i++) {
        if (used[i]) continue;
        used[i] = true;
        const g = [projected[i]];
        if (radiusPx > 0) {
          for (let j = i + 1; j < projected.length; j++) {
            if (used[j]) continue;
            if (Math.hypot(projected[i].x - projected[j].x, projected[i].y - projected[j].y) <= radiusPx) {
              used[j] = true;
              g.push(projected[j]);
            }
          }
        }
        groups.push(g);
      }

      groups.forEach((g) => {
        if (g.length > 1) {
          const avgLng = g.reduce((s, x) => s + x.prop.lng, 0) / g.length;
          const avgLat = g.reduce((s, x) => s + x.prop.lat, 0) / g.length;
          const hasSelected = g.some((x) => x.prop.id === this.selectedId);
          const el = document.createElement('div');
          el.className = 'mh-dom-marker mh-dom-cluster';
          el.title = `${g.length} properties here — click to zoom`;
          // Outer anchor container stays 0x0 at exact [lng, lat]; inner badge is centered at (-17px, -17px)
          el.style.cssText = 'position:absolute;top:0;left:0;width:0;height:0;overflow:visible;cursor:pointer;';
          el.innerHTML = `<div style="position:absolute;left:-17px;top:-17px;width:34px;height:34px;border-radius:9999px;background:#0b1520;border:2px solid ${hasSelected ? '#ffffff' : '#00e5ff'};box-shadow:0 0 14px rgba(0,229,255,0.45);display:flex;align-items:center;justify-content:center;color:#f8fafc;font-family:'IBM Plex Mono',monospace;font-variant-numeric:tabular-nums lining-nums;font-size:12px;font-weight:700;">${g.length}</div>`;
          el.addEventListener('click', (e) => {
            e.stopPropagation();
            const curZ = this.map.getZoom();
            this.map.easeTo({ center: [avgLng, avgLat], zoom: Math.min(13, curZ + 2.5) });
          });
          const marker = new global.maplibregl.Marker({ element: el, anchor: 'top-left' })
            .setLngLat([avgLng, avgLat])
            .addTo(this.map);
          this._domMarkers.push(marker);
        } else {
          const prop = g[0].prop;
          const isSelected = prop.id === this.selectedId;
          const color = CATEGORY_COLORS[prop.category] || '#00e5ff';
          const up = prop.pctChange >= 0;
          const priceK = prop.currentPrice >= 1000 ? `₹${(prop.currentPrice / 1000).toFixed(1)}k` : `₹${Math.round(prop.currentPrice)}`;
          const el = document.createElement('div');
          el.className = 'mh-dom-marker mh-dom-pin';
          el.setAttribute('data-property-id', prop.id);
          // 0x0 anchor box prevents browser flex stretching from shifting markers off land!
          el.style.cssText = `position:absolute;top:0;left:0;width:0;height:0;overflow:visible;cursor:pointer;z-index:${isSelected ? 20 : 5};`;

          const dotSize = isSelected ? 16 : 13;
          const half = dotSize / 2;
          const haloHtml = isSelected
            ? `<div style="position:absolute;left:-15px;top:-15px;width:30px;height:30px;border-radius:9999px;background:rgba(0,229,255,0.22);border:1.8px solid #00e5ff;box-shadow:0 0 12px rgba(0,229,255,0.65);pointer-events:none;"></div>`
            : '';
          const dotHtml = `<div style="position:absolute;left:-${half}px;top:-${half}px;width:${dotSize}px;height:${dotSize}px;border-radius:9999px;background:${color};border:2px solid ${isSelected ? '#ffffff' : '#060708'};box-shadow:0 2px 8px rgba(0,0,0,0.85);"></div>`;
          const labelHtml = (isSelected || zoom >= 8.2) && !this.options.mini
            ? `<div style="position:absolute;left:${half + 5}px;top:-11px;padding:1px 6px;border-radius:3px;background:rgba(6,7,8,0.92);border:1px solid ${isSelected ? '#00e5ff' : color};color:#f8fafc;font-family:'IBM Plex Mono',monospace;font-variant-numeric:tabular-nums lining-nums;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.7);pointer-events:none;">` +
              `${prop.id} <span style="color:${up ? '#00e676' : '#ff3d57'};">${priceK}</span></div>`
            : '';
          el.innerHTML = haloHtml + dotHtml + labelHtml;

          let hoverPopup = null;
          el.addEventListener('mouseenter', () => {
            if (!global.maplibregl || !this.map) return;
            hoverPopup = new global.maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 14 });
            const chgColor = up ? '#00e676' : '#ff3d57';
            const html = `<div style="background:#0d1117;color:#f8fafc;border:1px solid #00e5ff;padding:8px 10px;border-radius:5px;font-family:Inter,sans-serif;font-size:11px;min-width:190px;box-shadow:0 6px 18px rgba(0,0,0,0.8);">` +
              `<div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:2px;"><span style="font-weight:700;color:${color};"><span style="font-family:'IBM Plex Mono',monospace;font-variant-numeric:tabular-nums lining-nums;">${prop.id}</span> · ${prop.category}</span><span style="color:${chgColor};font-weight:700;font-family:'IBM Plex Mono',monospace;font-variant-numeric:tabular-nums lining-nums;">${up ? '+' : ''}${Number(prop.pctChange).toFixed(2)}%</span></div>` +
              `<div style="font-family:Inter,sans-serif;font-weight:700;font-size:12px;color:#ffffff;margin-bottom:2px;">${prop.shortName || prop.name}</div>` +
              `<div style="color:#94a3b8;font-size:10px;">${prop.locality}, ${prop.city}</div>` +
              `<div style="margin-top:4px;padding-top:4px;border-top:1px solid #21262d;display:flex;justify-content:space-between;">` +
              `<span><span style="font-family:'IBM Plex Mono',monospace;font-variant-numeric:tabular-nums lining-nums;">₹${Number(prop.currentPrice).toLocaleString('en-IN')}</span>/sq.ft</span>` +
              `<span style="color:#00e676;">Yield <span style="font-family:'IBM Plex Mono',monospace;font-variant-numeric:tabular-nums lining-nums;">${Number(prop.netYieldPct).toFixed(1)}%</span></span>` +
              `</div></div>`;
            hoverPopup.setLngLat([prop.lng, prop.lat]).setHTML(html).addTo(this.map);
          });
          el.addEventListener('mouseleave', () => {
            if (hoverPopup) {
              try { hoverPopup.remove(); } catch (e) {}
              hoverPopup = null;
            }
          });
          el.addEventListener('click', (e) => {
            e.stopPropagation();
            if (hoverPopup) {
              try { hoverPopup.remove(); } catch (err) {}
            }
            this.selectedId = prop.id;
            this.onSelect(prop.id);
          });

          const marker = new global.maplibregl.Marker({ element: el, anchor: 'top-left' })
            .setLngLat([prop.lng, prop.lat])
            .addTo(this.map);
          this._domMarkers.push(marker);
        }
      });
    }

    update(properties, selectedId) {
      this.properties = properties || this.properties;
      this.selectedId = selectedId !== undefined ? selectedId : this.selectedId;
      if (this.mode === 'maplibre' && this.map) {
        this._syncMapLibreDomMarkers();
      } else {
        this._renderFallback();
      }
    }

    zoomIn() {
      if (this.mode === 'maplibre' && this.map) {
        this.map.zoomIn();
        return;
      }
      this.viewState.zoom = Math.min(5.5, Number((this.viewState.zoom * 1.4).toFixed(2)));
      this._renderFallback();
    }

    zoomOut() {
      if (this.mode === 'maplibre' && this.map) {
        this.map.zoomOut();
        return;
      }
      this.viewState.zoom = Math.max(1.0, Number((this.viewState.zoom / 1.4).toFixed(2)));
      this._renderFallback();
    }

    fitMaharashtra() {
      const geo = getGeo();
      if (this.mode === 'maplibre' && this.map) {
        if (this.map.fitBounds) {
          this.map.fitBounds(
            [[geo.MAHARASHTRA_BOUNDS.minLng, geo.MAHARASHTRA_BOUNDS.minLat], [geo.MAHARASHTRA_BOUNDS.maxLng, geo.MAHARASHTRA_BOUNDS.maxLat]],
            { padding: 26, duration: 400 }
          );
        } else {
          this.map.easeTo({ center: geo.MAHARASHTRA_BOUNDS.center, zoom: 5.5 });
        }
        return;
      }
      this.viewState = { zoom: 1.0, centerLng: 76.25, centerLat: 19.05 };
      this._renderFallback();
    }

    focusProperty(prop) {
      if (!prop) return;
      if (this.mode === 'maplibre' && this.map) {
        this.map.easeTo({ center: [prop.lng, prop.lat], zoom: 10.5 });
        return;
      }
      this.viewState = { zoom: 3.4, centerLng: prop.lng, centerLat: prop.lat };
      this._renderFallback();
    }

    _renderFallback() {
      if (!this.container) return;
      const target = this.container.querySelector('.mh-map-canvas') || this.container;
      const w = this.options.mini ? 420 : 760;
      const h = this.options.mini ? 240 : 470;
      target.innerHTML = buildFallbackSvgMarkup({
        properties: this.properties,
        selectedId: this.selectedId,
        width: w,
        height: h,
        mini: Boolean(this.options.mini),
        viewState: this.viewState
      });
      this._bindFallbackEvents(target);
    }

    _bindFallbackEvents(target) {
      if (!target || typeof target.querySelectorAll !== 'function') return;
      target.querySelectorAll('.mh-map-marker').forEach((el) => {
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          const id = el.getAttribute('data-property-id');
          if (id) {
            this.selectedId = id;
            this.onSelect(id);
          }
        });
      });
      target.querySelectorAll('.mh-map-cluster').forEach((el) => {
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          const lat = Number(el.getAttribute('data-cluster-lat'));
          const lng = Number(el.getAttribute('data-cluster-lng'));
          if (Number.isFinite(lat) && Number.isFinite(lng)) {
            this.viewState = {
              zoom: Math.min(4.5, Number((this.viewState.zoom * 1.9).toFixed(2))),
              centerLng: lng,
              centerLat: lat
            };
            this._renderFallback();
          }
        });
      });
    }

    destroy() {
      this._clearDomMarkers();
      if (this._resizeObserver) {
        try { this._resizeObserver.disconnect(); } catch (e) {}
        this._resizeObserver = null;
      }
      if (this.map && typeof this.map.remove === 'function') {
        try { this.map.remove(); } catch (e) {}
      }
      this.map = null;
    }
  }

  global.MaharashtraMap = {
    CATEGORY_COLORS,
    projectCoord,
    clusterMarkers,
    buildFallbackSvgMarkup,
    MaharashtraMapWidget
  };
})(typeof window !== 'undefined' ? window : globalThis);

