/**
 * Black Swan Terminal - Locally Bundled Maharashtra Geographical Dataset
 * State outline, regional/district GeoJSON polygons, and city anchors for
 * MapLibre GL JS overlays and offline SVG/Canvas interactive fallback rendering.
 */
(function (global) {
  'use strict';

  const MAHARASHTRA_BOUNDS = {
    minLng: 72.55,
    maxLng: 81.05,
    minLat: 15.55,
    maxLat: 22.15,
    center: [76.25, 19.15] // [lng, lat]
  };

  // Simplified realistic Maharashtra state boundary GeoJSON
  const STATE_GEOJSON = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { name: 'Maharashtra', code: 'MH' },
        geometry: {
          type: 'Polygon',
          coordinates: [[
            [72.68, 20.12],
            [72.92, 20.42],
            [73.45, 20.85],
            [73.78, 21.55],
            [74.22, 21.98],
            [74.95, 21.72],
            [75.65, 21.38],
            [76.48, 21.52],
            [77.28, 21.74],
            [78.15, 21.68],
            [78.95, 21.45],
            [79.68, 21.58],
            [80.42, 21.35],
            [80.88, 20.72],
            [80.65, 19.92],
            [80.32, 19.22],
            [79.92, 18.74],
            [79.22, 19.28],
            [78.52, 19.72],
            [77.88, 19.55],
            [77.72, 18.92],
            [77.22, 18.22],
            [76.62, 17.85],
            [76.12, 17.32],
            [75.48, 17.02],
            [74.72, 16.75],
            [74.38, 16.22],
            [73.85, 15.72],
            [73.42, 15.88],
            [73.28, 16.55],
            [73.12, 17.28],
            [72.95, 18.02],
            [72.82, 18.88],
            [72.76, 19.18],
            [72.72, 19.65],
            [72.68, 20.12]
          ]]
        }
      }
    ]
  };

  // Regional & major investment corridor GeoJSON features
  const DISTRICTS_GEOJSON = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { name: 'Mumbai & Konkan', cluster: 'MMR', highlight: '#00e5ff' },
        geometry: {
          type: 'Polygon',
          coordinates: [[
            [72.72, 19.45], [73.35, 19.45], [73.42, 18.75], [72.82, 18.75], [72.72, 19.45]
          ]]
        }
      },
      {
        type: 'Feature',
        properties: { name: 'Thane & Palghar', cluster: 'MMR-North', highlight: '#00e5ff' },
        geometry: {
          type: 'Polygon',
          coordinates: [[
            [72.68, 20.12], [73.45, 20.12], [73.65, 19.15], [72.92, 19.15], [72.68, 20.12]
          ]]
        }
      },
      {
        type: 'Feature',
        properties: { name: 'Pune Corridor', cluster: 'Pune', highlight: '#a855f7' },
        geometry: {
          type: 'Polygon',
          coordinates: [[
            [73.42, 19.05], [74.55, 19.05], [74.65, 18.18], [73.48, 18.18], [73.42, 19.05]
          ]]
        }
      },
      {
        type: 'Feature',
        properties: { name: 'Nashik Division', cluster: 'Nashik', highlight: '#3b82f6' },
        geometry: {
          type: 'Polygon',
          coordinates: [[
            [73.45, 20.68], [74.68, 20.68], [74.72, 19.55], [73.45, 19.55], [73.45, 20.68]
          ]]
        }
      },
      {
        type: 'Feature',
        properties: { name: 'Marathwada (Sambhajinagar)', cluster: 'Sambhajinagar', highlight: '#ff9800' },
        geometry: {
          type: 'Polygon',
          coordinates: [[
            [74.75, 20.38], [77.15, 20.15], [77.25, 18.25], [75.05, 18.35], [74.75, 20.38]
          ]]
        }
      },
      {
        type: 'Feature',
        properties: { name: 'Western Maharashtra (Kolhapur)', cluster: 'Kolhapur', highlight: '#3b82f6' },
        geometry: {
          type: 'Polygon',
          coordinates: [[
            [73.48, 17.85], [75.35, 17.75], [74.65, 16.05], [73.48, 16.15], [73.48, 17.85]
          ]]
        }
      },
      {
        type: 'Feature',
        properties: { name: 'Vidarbha (Nagpur)', cluster: 'Nagpur', highlight: '#ff9800' },
        geometry: {
          type: 'Polygon',
          coordinates: [[
            [77.25, 21.58], [80.75, 21.35], [80.42, 19.15], [77.55, 19.72], [77.25, 21.58]
          ]]
        }
      }
    ]
  };

  const CITY_LABELS = [
    { name: 'Mumbai', lat: 19.076, lng: 72.8777, tier: 1 },
    { name: 'Thane', lat: 19.2183, lng: 72.9781, tier: 2 },
    { name: 'Navi Mumbai', lat: 19.033, lng: 73.0297, tier: 2 },
    { name: 'Pune', lat: 18.5204, lng: 73.8567, tier: 1 },
    { name: 'Nashik', lat: 19.9975, lng: 73.7898, tier: 1 },
    { name: 'Nagpur', lat: 21.1458, lng: 79.0882, tier: 1 },
    { name: 'Chh. Sambhajinagar', lat: 19.8762, lng: 75.3433, tier: 2 },
    { name: 'Kolhapur', lat: 16.705, lng: 74.2433, tier: 2 }
  ];

  // Expressways & corridors rendered subtly on fallback vector map
  const CORRIDOR_LINES = [
    { name: 'Mumbai–Pune Expressway', coords: [[72.88, 19.07], [73.05, 19.02], [73.48, 18.78], [73.85, 18.55]] },
    { name: 'Samruddhi Mahamarg', coords: [[73.05, 19.28], [73.79, 19.98], [75.24, 19.84], [77.05, 20.52], [79.04, 21.10]] },
    { name: 'Mumbai–Nashik Corridor', coords: [[72.95, 19.19], [73.05, 19.28], [73.76, 19.99]] },
    { name: 'Pune–Kolhapur NH48', coords: [[73.85, 18.52], [74.02, 17.68], [74.24, 16.70]] }
  ];

  global.MaharashtraGeo = {
    MAHARASHTRA_BOUNDS,
    STATE_GEOJSON,
    DISTRICTS_GEOJSON,
    CITY_LABELS,
    CORRIDOR_LINES
  };
})(typeof window !== 'undefined' ? window : globalThis);

