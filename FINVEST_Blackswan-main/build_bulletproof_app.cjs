const fs = require('fs');
const path = require('path');

// Read files
const cssContent = fs.readFileSync(path.join(__dirname, 'css', 'terminal.css'), 'utf8');
const marketDataJs = fs.readFileSync(path.join(__dirname, 'js', 'market-data.js'), 'utf8');
const maharashtraGeoJs = fs.readFileSync(path.join(__dirname, 'js', 'maharashtra-geo.js'), 'utf8');
const realEstateDataJs = fs.readFileSync(path.join(__dirname, 'js', 'real-estate-data.js'), 'utf8');
const fixedIncomeMathJs = fs.readFileSync(path.join(__dirname, 'js', 'fixed-income-math.js'), 'utf8');
const fixedIncomeDataJs = fs.readFileSync(path.join(__dirname, 'js', 'fixed-income-data.js'), 'utf8');
const forexDataJs = fs.readFileSync(path.join(__dirname, 'js', 'forex-data.js'), 'utf8');
const moneyMarketDataJs = fs.readFileSync(path.join(__dirname, 'js', 'money-market-data.js'), 'utf8');
const mutualFundsDataJs = fs.readFileSync(path.join(__dirname, 'js', 'mutual-funds-data.js'), 'utf8');
const etfDataJs = fs.readFileSync(path.join(__dirname, 'js', 'etf-data.js'), 'utf8');
const cryptoDataJs = fs.readFileSync(path.join(__dirname, 'js', 'crypto-data.js'), 'utf8');
const assetLogosJs = fs.readFileSync(path.join(__dirname, 'js', 'asset-logos.js'), 'utf8');
const entityVisualsJs = fs.readFileSync(path.join(__dirname, 'js', 'entity-visuals.js'), 'utf8');
const badgeUiJs = fs.readFileSync(path.join(__dirname, 'js', 'badge-ui.js'), 'utf8');
const cardUiJs = fs.readFileSync(path.join(__dirname, 'js', 'card-ui.js'), 'utf8');
const marketStateJs = fs.readFileSync(path.join(__dirname, 'js', 'market-state.js'), 'utf8');
const fixedIncomeEngineJs = fs.readFileSync(path.join(__dirname, 'js', 'fixed-income-engine.js'), 'utf8');
const forexEngineJs = fs.readFileSync(path.join(__dirname, 'js', 'forex-engine.js'), 'utf8');
const moneyMarketEngineJs = fs.readFileSync(path.join(__dirname, 'js', 'money-market-engine.js'), 'utf8');
const mutualFundsEngineJs = fs.readFileSync(path.join(__dirname, 'js', 'mutual-funds-engine.js'), 'utf8');
const etfEngineJs = fs.readFileSync(path.join(__dirname, 'js', 'etf-engine.js'), 'utf8');
const cryptoEngineJs = fs.readFileSync(path.join(__dirname, 'js', 'crypto-engine.js'), 'utf8');
const marketSimJs = fs.readFileSync(path.join(__dirname, 'js', 'market-simulation.js'), 'utf8');
const tradingEngineJs = fs.readFileSync(path.join(__dirname, 'js', 'trading-engine.js'), 'utf8');
const portfolioEngineJs = fs.readFileSync(path.join(__dirname, 'js', 'portfolio-engine.js'), 'utf8');
const eventCompatJs = fs.readFileSync(path.join(__dirname, 'js', 'event-compat.js'), 'utf8');
const stockResearchJs = fs.readFileSync(path.join(__dirname, 'js', 'stock-research-data.js'), 'utf8');
const stockNetworkJs = fs.readFileSync(path.join(__dirname, 'js', 'stock-network-data.js'), 'utf8');
const technicalsJs = fs.readFileSync(path.join(__dirname, 'js', 'technicals-engine.js'), 'utf8');
const chartsJs = fs.readFileSync(path.join(__dirname, 'js', 'charts.js'), 'utf8');
const maharashtraMapJs = fs.readFileSync(path.join(__dirname, 'js', 'maharashtra-map.js'), 'utf8');
const realEstateUiJs = fs.readFileSync(path.join(__dirname, 'js', 'real-estate-ui.js'), 'utf8');
const fixedIncomeUiJs = fs.readFileSync(path.join(__dirname, 'js', 'fixed-income-ui.js'), 'utf8');
const forexUiJs = fs.readFileSync(path.join(__dirname, 'js', 'forex-ui.js'), 'utf8');
const moneyMarketUiJs = fs.readFileSync(path.join(__dirname, 'js', 'money-market-ui.js'), 'utf8');
const mutualFundsUiJs = fs.readFileSync(path.join(__dirname, 'js', 'mutual-funds-ui.js'), 'utf8');
const portfolioUiJs = fs.readFileSync(path.join(__dirname, 'js', 'portfolio-ui.js'), 'utf8');
const etfUiJs = fs.readFileSync(path.join(__dirname, 'js', 'etf-ui.js'), 'utf8');
const cryptoUiJs = fs.readFileSync(path.join(__dirname, 'js', 'crypto-ui.js'), 'utf8');
const newsIntelUiJs = fs.readFileSync(path.join(__dirname, 'js', 'news-intelligence-ui.js'), 'utf8');
const transactionsUiJs = fs.readFileSync(path.join(__dirname, 'js', 'transactions-ui.js'), 'utf8');
const economicCalendarEngineJs = fs.readFileSync(path.join(__dirname, 'js', 'economic-calendar-engine.js'), 'utf8');
const economicCalendarUiJs = fs.readFileSync(path.join(__dirname, 'js', 'economic-calendar-ui.js'), 'utf8');
const notificationsEngineJs = fs.readFileSync(path.join(__dirname, 'js', 'notifications-engine.js'), 'utf8');
const notificationsUiJs = fs.readFileSync(path.join(__dirname, 'js', 'notifications-ui.js'), 'utf8');
const dashboardUiJs = fs.readFileSync(path.join(__dirname, 'js', 'dashboard-ui.js'), 'utf8');
const stockDetailUiJs = fs.readFileSync(path.join(__dirname, 'js', 'stock-detail-ui.js'), 'utf8');
const stockIntelligenceGraphUiJs = fs.readFileSync(path.join(__dirname, 'js', 'stock-intelligence-graph-ui.js'), 'utf8');
const stockCompareUiJs = fs.readFileSync(path.join(__dirname, 'js', 'stock-compare-ui.js'), 'utf8');
const marketGlanceEngineJs = fs.readFileSync(path.join(__dirname, 'js', 'market-glance-engine.js'), 'utf8');
const marketGlanceUiJs = fs.readFileSync(path.join(__dirname, 'js', 'market-glance-ui.js'), 'utf8');
const commoditiesUiJs = fs.readFileSync(path.join(__dirname, 'js', 'commodities-ui.js'), 'utf8');
const marketsUiJs = fs.readFileSync(path.join(__dirname, 'js', 'markets-ui.js'), 'utf8');
const appJs = fs.readFileSync(path.join(__dirname, 'js', 'app.js'), 'utf8');

console.log('Generating perfected Obsidian/Cyan Black Swan Terminal index.html...');

const html = `<!DOCTYPE html>
<html class="dark" lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Black Swan Terminal | Institutional Trading System</title>
  
  <!-- Tailwind CSS -->
  <script src="https://cdn.tailwindcss.com?plugins=forms,container-queries"></script>
  
  <!-- Fonts & Icons -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&family=IBM+Plex+Mono:wght@400;500;600;700&display=swap" rel="stylesheet"/>
  <link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=swap" rel="stylesheet"/>
  <!-- Optional MapLibre GL JS (automatically falls back to bundled Maharashtra GeoJSON SVG layer offline) -->
  <link href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css" rel="stylesheet"/>
  <script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js" defer></script>
  
  <script id="tailwind-config">
    tailwind.config = {
      darkMode: "class",
      theme: {
        extend: {
          colors: {
            "primary": "#00e5ff",
            "primary-container": "#00626e",
            "on-primary": "#001f24",
            "secondary": "#ff9800",
            "secondary-container": "#ff9800",
            "tertiary": "#00e676",
            "error": "#ff3d57",
            "background": "#060708",
            "surface": "#0e1013",
            "surface-elevated": "#15181e",
            "surface-variant": "#1b2028",
            "on-background": "#e6edf3",
            "on-surface": "#e6edf3",
            "on-surface-variant": "#8b949e",
            "outline": "#21262d",
            "outline-variant": "#30363d"
          },
          fontFamily: {
            "sans": ["Inter", "sans-serif"],
            "mono": ["IBM Plex Mono", "monospace"],
            "num": ["IBM Plex Mono", "monospace"],
            "body-md": ["Inter", "sans-serif"],
            "data-md": ["IBM Plex Mono", "monospace"],
            "data-lg": ["IBM Plex Mono", "monospace"],
            "label-caps": ["Inter", "sans-serif"]
          }
        }
      }
    }
  </script>

  <!-- Inlined Master Terminal CSS -->
  <style>
${cssContent}

    /* ====================================================================== */
    /* GLOBAL FINTECH DESIGN SYSTEM — TYPOGRAPHY, SURFACES, TABLES & CONTROLS */
    /* ====================================================================== */
    html, body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
      letter-spacing: -0.005em;
    }
    .font-num, .font-mono, .tabular-nums, .sim-tick-countdown,
    input[type="number"], code, pre {
      font-family: var(--font-num, 'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace) !important;
      font-variant-numeric: tabular-nums lining-nums;
      font-feature-settings: "tnum" 1, "lnum" 1;
    }
    .terminal-panel {
      background-color: #0f1318;
      border: 1px solid rgba(255, 255, 255, 0.075);
      border-radius: 8px;
      box-shadow: none;
    }
    .panel-header {
      padding: 10px 14px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.07);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      font-size: 13px;
      font-weight: 600;
    }
    table {
      border-collapse: collapse;
    }
    table thead th {
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.03em;
      color: #8b95a5;
    }
    table tbody td {
      font-size: 12.5px;
    }
    input[type="text"], input[type="number"], input[type="search"], select, textarea {
      border-radius: 6px;
      transition: border-color 150ms ease, box-shadow 150ms ease;
    }
    input[type="text"]:focus, input[type="number"]:focus, input[type="search"]:focus, select:focus, textarea:focus {
      outline: none;
      border-color: rgba(88, 157, 171, 0.55);
      box-shadow: 0 0 0 1px rgba(88, 157, 171, 0.15);
    }
    button {
      transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease, opacity 150ms ease;
    }

    /* Absolute Rule for View Isolation: Enforce display none unless active-view */
    .spa-view {
      display: none !important;
    }
    .spa-view.active-view {
      display: flex !important;
    }

    /* Sidebar Glassmorphism + Subtle Bull Watermark */
    .sidebar-glass {
      background: linear-gradient(180deg, rgba(14, 18, 24, 0.92) 0%, rgba(10, 13, 18, 0.88) 100%);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      border-right: 1px solid rgba(255, 255, 255, 0.08);
    }
    .sidebar-bull-watermark {
      position: absolute;
      inset: 0;
      pointer-events: none;
      z-index: 0;
      background-image:
        linear-gradient(180deg, rgba(12, 15, 20, 0.98) 0%, rgba(12, 15, 20, 0.82) 48%, rgba(12, 15, 20, 0.55) 100%),
        url('assets/bull-sidebar.jpg');
      background-repeat: no-repeat, no-repeat;
      background-position: center bottom, center bottom 28px;
      background-size: 100% 100%, 92% auto;
      opacity: 0.18;
    }
    @media (max-width: 768px) {
      .sidebar-bull-watermark {
        opacity: 0.08;
      }
    }
    .nav-item {
      transition: background-color 160ms ease, color 160ms ease, border-color 160ms ease;
    }
    .nav-item:hover {
      background-color: rgba(255, 255, 255, 0.045);
    }
    .nav-item.active {
      background: linear-gradient(90deg, rgba(79, 168, 184, 0.09) 0%, rgba(79, 168, 184, 0.02) 100%);
      border-left: 2px solid #4992a0;
      color: #7ab9c6;
      font-weight: 600;
      box-shadow: none;
    }
  </style>
</head>
<body class="bg-background text-on-surface font-sans h-screen w-screen overflow-hidden flex flex-col selection:bg-primary selection:text-black">
  
  <!-- CRT Scanline Effect Overlay (Pointer events disabled) -->
  <div class="crt-overlay" style="pointer-events: none;"></div>

  <!-- Event / Market Status Alert Banner (Driven by external event integration) -->
  <div id="black-swan-alert-banner" class="hidden black-swan-banner px-4 py-2 flex items-center justify-between z-50 shrink-0">
    <div class="flex items-center gap-3">
      <span class="material-symbols-outlined text-[#ff3d57] text-[20px] animate-pulse">warning</span>
      <span id="black-swan-alert-text" class="text-[12px] text-white"></span>
    </div>
    <div class="flex items-center gap-2">
      <button onclick="if(window.BlackSwanMarket) window.BlackSwanMarket.clearEventBanner()" class="px-2.5 py-1 bg-[#21262d] hover:bg-[#30363d] text-on-surface-variant rounded text-[11px] cursor-pointer">DISMISS</button>
    </div>
  </div>

  <!-- Master Top AppBar -->
  <header class="h-[50px] bg-surface border-b border-outline flex items-center justify-between px-4 shrink-0 z-30">
    <div class="flex items-center gap-4">
      <!-- Logo / System Tag -->
      <a href="#dashboard" data-view="dashboard" onclick="navigateTo('dashboard', true, event)" class="flex items-center gap-2.5 group cursor-pointer">
        <div class="w-8 h-8 flex items-center justify-center bg-primary text-black font-extrabold text-[13px] rounded-sm tracking-tighter">
          BS
        </div>
        <div class="flex flex-col">
          <span class="font-bold text-primary tracking-wider uppercase text-[13px] leading-tight group-hover:text-white transition-colors">BLACK SWAN</span>
          <span class="text-on-surface-variant text-[10px] tracking-widest uppercase">PRO TERMINAL <span class="font-num">v4.8</span></span>
        </div>
      </a>

      <div class="h-5 w-px bg-outline mx-2 hidden sm:block"></div>

      <!-- Market Status Pill -->
      <div class="hidden sm:flex items-center gap-3 text-[12px]">
        <span class="text-on-surface-variant">DAY <strong id="header-day-counter" class="text-white font-num">04/10</strong></span>
        <span class="text-outline">|</span>
        <span id="header-market-pill" class="bs-badge bs-badge--xs bs-badge--success">
          <span id="header-market-beacon" class="bs-badge-dot"></span>
          <span id="header-market-status-text">Market Open</span>
        </span>
      </div>
    </div>

    <!-- Center Search & Command Palette Trigger -->
    <div class="flex items-center gap-4">
      <div onclick="openCommandPalette()" class="hidden md:flex items-center bg-[#060708] border border-outline hover:border-primary px-3 py-1.5 w-72 rounded cursor-pointer transition-all group">
        <span class="material-symbols-outlined text-[16px] text-on-surface-variant group-hover:text-primary mr-2">search</span>
        <span class="text-on-surface-variant text-[12px] flex-1">Search Tickers or Commands...</span>
        <kbd class="text-[10px] bg-[#15181e] border border-outline px-1.5 py-0.5 rounded text-on-surface-variant">Ctrl+K</kbd>
      </div>

      <!-- Quick Portfolio Value Chip -->
      <div class="flex items-center gap-3 bg-[#060708] border border-outline rounded px-3 py-1 text-[12px]">
        <span class="text-on-surface-variant text-[11px] uppercase">PORTFOLIO:</span>
        <span id="header-portfolio-val" class="text-white font-bold text-[13px] font-num">₹10,00,000.00</span>
        <span id="header-portfolio-pnl" class="bs-badge bs-badge--xs bs-badge--success font-num">+0.00%</span>
      </div>
    </div>

    <!-- Right Header Controls -->
    <div class="flex items-center gap-2 text-on-surface-variant">
      <button onclick="openCommandPalette()" title="Command Palette" class="p-1.5 hover:text-primary hover:bg-[#15181e] rounded transition-colors cursor-pointer">
        <span class="material-symbols-outlined text-[18px]">terminal</span>
      </button>
      <button id="header-fullscreen-toggle" title="Fullscreen Toggle" class="p-1.5 hover:text-primary hover:bg-[#15181e] rounded transition-colors cursor-pointer">
        <span class="material-symbols-outlined text-[18px]">fullscreen</span>
      </button>
      <div class="relative">
        <button id="header-notif-bell" onclick="toggleNotificationsDropdown()" title="Notifications" class="p-1.5 hover:text-primary hover:bg-[#15181e] rounded transition-colors cursor-pointer relative">
          <span class="material-symbols-outlined text-[18px]">notifications</span>
          <span id="notif-unread-badge" class="hidden absolute -top-0.5 -right-0.5 px-1 min-w-[14px] h-[14px] rounded-full bg-primary text-black font-num text-[9px] font-bold flex items-center justify-center">0</span>
        </button>
        <div id="notif-dropdown-panel" class="hidden absolute right-0 mt-2 w-80 sm:w-96 bg-[#0f1318] border border-outline rounded-lg shadow-2xl z-50 overflow-hidden"></div>
      </div>
      <button data-view="settings" onclick="navigateTo('settings', true, event)" title="Terminal Settings" class="p-1.5 hover:text-primary hover:bg-[#15181e] rounded transition-colors cursor-pointer">
        <span class="material-symbols-outlined text-[18px]">settings</span>
      </button>
      
      <div class="h-5 w-px bg-outline mx-1"></div>

      <!-- User Profile Badge -->
      <div data-view="settings" onclick="navigateTo('settings', true, event)" class="flex items-center gap-2 px-2 py-1 bg-[#15181e] hover:bg-[#1b2028] border border-outline rounded cursor-pointer transition-colors">
        <div class="w-6 h-6 rounded-full bg-primary/20 text-primary border border-primary flex items-center justify-center text-[11px] font-bold">
          BS
        </div>
        <span class="text-[12px] font-bold text-white hidden lg:inline">QUANT_07</span>
      </div>
    </div>
  </header>

  <!-- Live Market Ticker Marquee -->
  <div class="h-[32px] ticker-wrap flex items-center text-[12px] shrink-0">
    <div id="live-ticker-marquee" class="ticker-content flex items-center">
      <span class="mx-4"><span class="text-on-surface-variant">SIM NIFTY 50</span> <span class="ml-1 text-white font-bold font-num">22,000.00</span></span>
    </div>
  </div>

  <!-- Body Content: Sidebar + Active View -->
  <div class="flex-1 flex overflow-hidden min-h-0">
    
    <!-- Master Sidebar Navigation -->
    <nav class="w-[200px] xl:w-[220px] sidebar-glass relative flex flex-col z-20 shrink-0 overflow-hidden font-sans">
      <div class="sidebar-bull-watermark" aria-hidden="true"></div>
      <div class="relative z-10 flex flex-col flex-1 py-3 overflow-y-auto">
      
      <!-- Primary Core Nav -->
      <div class="flex flex-col gap-0.5 px-2">
        <button data-view="dashboard" onclick="navigateTo('dashboard', true, event)" class="nav-item active h-9 px-3 flex items-center gap-3 text-on-surface-variant hover:text-white hover:bg-[#15181e] transition-colors rounded text-[13px] w-full text-left cursor-pointer">
          <span class="material-symbols-outlined text-[18px]">dashboard</span>
          <span class="font-medium">Dashboard</span>
        </button>

        <button data-view="markets" onclick="navigateTo('markets', true, event)" class="nav-item h-9 px-3 flex items-center gap-3 text-on-surface-variant hover:text-white hover:bg-[#15181e] transition-colors rounded text-[13px] w-full text-left cursor-pointer">
          <span class="material-symbols-outlined text-[18px]">show_chart</span>
          <span class="font-medium">Markets</span>
        </button>

        <button data-view="market-glance" onclick="navigateTo('market-glance', true, event)" class="nav-item h-9 px-3 flex items-center gap-3 text-on-surface-variant hover:text-white hover:bg-[#15181e] transition-colors rounded text-[13px] w-full text-left cursor-pointer">
          <span class="material-symbols-outlined text-[18px]">grid_view</span>
          <span class="font-medium">Market at a Glance</span>
        </button>

        <button data-view="watchlist" onclick="navigateTo('watchlist', true, event)" class="nav-item h-9 px-3 flex items-center gap-3 text-on-surface-variant hover:text-white hover:bg-[#15181e] transition-colors rounded text-[13px] w-full text-left cursor-pointer">
          <span class="material-symbols-outlined text-[18px]">visibility</span>
          <span class="font-medium">Watchlist</span>
        </button>

        <button data-view="portfolio" onclick="navigateTo('portfolio', true, event)" class="nav-item h-9 px-3 flex items-center gap-3 text-on-surface-variant hover:text-white hover:bg-[#15181e] transition-colors rounded text-[13px] w-full text-left cursor-pointer">
          <span class="material-symbols-outlined text-[18px]">account_balance_wallet</span>
          <span class="font-medium">Portfolio</span>
        </button>

        <button data-view="orders" onclick="navigateTo('orders', true, event)" class="nav-item h-9 px-3 flex items-center gap-3 text-on-surface-variant hover:text-white hover:bg-[#15181e] transition-colors rounded text-[13px] w-full text-left cursor-pointer">
          <span class="material-symbols-outlined text-[18px]">receipt_long</span>
          <span class="font-medium">Orders</span>
          <span id="sidebar-orders-count" class="hidden ml-auto bs-badge bs-badge--xs bs-badge--info font-num">0</span>
        </button>

        <button data-view="transactions" onclick="navigateTo('transactions', true, event)" class="nav-item h-9 px-3 flex items-center gap-3 text-on-surface-variant hover:text-white hover:bg-[#15181e] transition-colors rounded text-[13px] w-full text-left cursor-pointer">
          <span class="material-symbols-outlined text-[18px]">list_alt</span>
          <span class="font-medium">Transactions</span>
        </button>

        <button data-view="news" onclick="navigateTo('news', true, event)" class="nav-item h-9 px-3 flex items-center gap-3 text-on-surface-variant hover:text-white hover:bg-[#15181e] transition-colors rounded text-[13px] w-full text-left cursor-pointer">
          <span class="material-symbols-outlined text-[18px]">newspaper</span>
          <span class="font-medium">News & Wire</span>
          <span class="ml-auto bs-badge bs-badge--xs bs-badge--success"><span class="bs-badge-dot"></span><span>Live</span></span>
        </button>

        <button data-view="calendar" onclick="navigateTo('calendar', true, event)" class="nav-item h-9 px-3 flex items-center gap-3 text-on-surface-variant hover:text-white hover:bg-[#15181e] transition-colors rounded text-[13px] w-full text-left cursor-pointer">
          <span class="material-symbols-outlined text-[18px]">calendar_month</span>
          <span class="font-medium">Economic Calendar</span>
        </button>

        <div class="h-px bg-outline my-2 mx-1"></div>
        <div class="px-3 py-1 text-[10px] font-bold tracking-wider text-on-surface-variant uppercase">ARENA & RULES</div>

        <button data-view="leaderboard" onclick="navigateTo('leaderboard', true, event)" class="nav-item h-9 px-3 flex items-center gap-3 text-on-surface-variant hover:text-white hover:bg-[#15181e] transition-colors rounded text-[13px] w-full text-left cursor-pointer">
          <span class="material-symbols-outlined text-[18px]">leaderboard</span>
          <span class="font-medium">Leaderboard</span>
          <span class="ml-auto bs-badge bs-badge--xs bs-badge--info font-num">#7</span>
        </button>

        <button data-view="simulation" onclick="navigateTo('simulation', true, event)" class="nav-item h-9 px-3 flex items-center gap-3 text-on-surface-variant hover:text-white hover:bg-[#15181e] transition-colors rounded text-[13px] w-full text-left cursor-pointer">
          <span class="material-symbols-outlined text-[18px]">gavel</span>
          <span class="font-medium">Event & Rules</span>
          <span class="ml-auto bs-badge bs-badge--xs bs-badge--error">Shock</span>
        </button>
      </div>

      <!-- Bottom Nav (Settings & Support) -->
      <div class="mt-auto flex flex-col gap-0.5 px-2 pt-3 border-t border-outline">
        <button data-view="settings" onclick="navigateTo('settings', true, event)" class="nav-item h-9 px-3 flex items-center gap-3 text-on-surface-variant hover:text-white hover:bg-[#15181e] transition-colors rounded text-[13px] w-full text-left cursor-pointer">
          <span class="material-symbols-outlined text-[18px]">settings</span>
          <span class="font-medium">Settings</span>
        </button>

        <button data-view="support" onclick="navigateTo('support', true, event)" class="nav-item h-9 px-3 flex items-center gap-3 text-on-surface-variant hover:text-white hover:bg-[#15181e] transition-colors rounded text-[13px] w-full text-left cursor-pointer">
          <span class="material-symbols-outlined text-[18px]">contact_support</span>
          <span class="font-medium">Support & Logs</span>
        </button>
      </div>
      </div>
    </nav>

    <!-- Main Dynamic SPA Views Container -->
    <main id="app-viewport" class="flex-1 flex flex-col h-full min-w-0 bg-background overflow-hidden relative">

      <!-- ============================================================== -->
      <!-- VIEW 1: DASHBOARD                                              -->
      <!-- ============================================================== -->
      <section id="view-dashboard" class="spa-view active-view flex-1 flex-col h-full overflow-y-auto p-3 gap-3 bg-background font-sans">
        <div id="dashboard-dynamic-root" class="flex flex-col gap-3"></div>
      </section>

      <!-- ============================================================== -->
      <!-- VIEW 2: MARKETS (8 Categories + Overview + Equity Market)      -->
      <!-- ============================================================== -->
      <section id="view-markets" class="spa-view flex-1 flex-col h-full overflow-y-auto p-3 gap-3 bg-background font-sans">
        <div id="markets-dynamic-root" class="flex flex-col gap-3 flex-1"></div>
      </section>

      <!-- ============================================================== -->
      <!-- VIEW 2A-GLANCE: MARKET AT A GLANCE INSTITUTIONAL TERMINAL     -->
      <!-- ============================================================== -->
      <section id="view-market-glance" class="spa-view flex-1 flex-col h-full overflow-y-auto bg-background font-sans">
        <div id="market-glance-root" class="flex-1"></div>
      </section>

      <!-- ============================================================== -->
      <!-- VIEW 2B: INDIVIDUAL STOCK TRADING INTERFACE                    -->
      <!-- ============================================================== -->
      <section id="view-stock-detail" class="spa-view flex-1 flex-col h-full overflow-y-auto p-3 gap-3 bg-background font-sans">
        <div id="stock-detail-root" class="flex flex-col gap-3"></div>
      </section>

      <!-- ============================================================== -->
      <!-- VIEW 2B-CMP: INSTITUTIONAL STOCK COMPARISON WORKSPACE          -->
      <!-- ============================================================== -->
      <section id="view-stock-compare" class="spa-view flex-1 flex-col h-full overflow-y-auto bg-[#111418] font-sans">
        <div id="stock-compare-root" class="flex-1"></div>
      </section>

      <!-- ============================================================== -->
      <!-- VIEW 2C: INDIVIDUAL COMMODITY DETAIL & TRADING INTERFACE       -->
      <!-- ============================================================== -->
      <section id="view-commodity-detail" class="spa-view flex-1 flex-col h-full overflow-y-auto p-3 gap-3 bg-background font-sans">
        <div id="commodity-detail-root" class="flex flex-col gap-3"></div>
      </section>

      <!-- ============================================================== -->
      <!-- VIEW 2D: INDIVIDUAL PROPERTY DETAIL & TRADING INTERFACE        -->
      <!-- ============================================================== -->
      <section id="view-property-detail" class="spa-view flex-1 flex-col h-full overflow-y-auto p-3 gap-3 bg-background font-sans"></section>

      <!-- ============================================================== -->
      <!-- VIEW 2E: INDIVIDUAL REIT DETAIL & TRADING INTERFACE            -->
      <!-- ============================================================== -->
      <section id="view-reit-detail" class="spa-view flex-1 flex-col h-full overflow-y-auto p-3 gap-3 bg-background font-sans"></section>

      <!-- ============================================================== -->
      <!-- VIEW 2F: INDIVIDUAL BOND DETAIL & TRADING INTERFACE            -->
      <!-- ============================================================== -->
      <section id="view-bond-detail" class="spa-view flex-1 flex-col h-full overflow-y-auto p-3 gap-3 bg-background font-sans"></section>

      <!-- ============================================================== -->
      <!-- VIEW 2G: INDIVIDUAL FOREX PAIR DETAIL & CONVERSION INTERFACE   -->
      <!-- ============================================================== -->
      <section id="view-forex-detail" class="spa-view flex-1 flex-col h-full overflow-y-auto p-3 gap-3 bg-background font-sans"></section>

      <!-- ============================================================== -->
      <!-- VIEW 2H: INDIVIDUAL MONEY MARKET INSTRUMENT DETAIL INTERFACE   -->
      <!-- ============================================================== -->
      <section id="view-money-market-detail" class="spa-view flex-1 flex-col h-full overflow-y-auto p-3 gap-3 bg-background font-sans"></section>

      <!-- ============================================================== -->
      <!-- VIEW 2I: INDIVIDUAL MUTUAL FUND DETAIL & DEALING INTERFACE     -->
      <!-- ============================================================== -->
      <section id="view-mutual-fund-detail" class="spa-view flex-1 flex-col h-full overflow-y-auto p-3 gap-3 bg-background font-sans"></section>

      <!-- ============================================================== -->
      <!-- VIEW 2J: INDIVIDUAL ETF RESEARCH & TRADING WORKSPACE           -->
      <!-- ============================================================== -->
      <section id="view-etf-detail" class="spa-view flex-1 flex-col h-full overflow-y-auto p-3 gap-3 bg-background font-sans"></section>

      <!-- ============================================================== -->
      <!-- VIEW 2K: INDIVIDUAL CRYPTO TRADING TERMINAL                    -->
      <!-- ============================================================== -->
      <section id="view-crypto-detail" class="spa-view flex-1 flex-col h-full overflow-hidden bg-background font-sans">
        <div id="crypto-detail-root" class="flex flex-col flex-1 min-h-0 h-full"></div>
      </section>


      <!-- ============================================================== -->
      <!-- VIEW 4: WATCHLIST                                              -->
      <!-- ============================================================== -->
      <section id="view-watchlist" class="spa-view flex-1 flex-col h-full overflow-y-auto p-3 gap-3 bg-background font-sans">
        <div class="terminal-panel flex flex-col flex-1">
          <div class="panel-header flex-wrap gap-2">
            <div class="flex items-center gap-3">
              <span class="text-white font-bold text-[13px]">MULTI-ASSET WATCHLIST</span>
              <span id="watchlist-count-label" class="text-[11px] text-tertiary font-bold"><span class="font-num">6</span> INSTRUMENTS WATCHED</span>
            </div>
            <div class="flex flex-wrap items-center gap-2 text-[11px]">
              <input id="watchlist-search-input" type="text" oninput="setWatchlistSearch(this.value)" placeholder="Filter watched..." class="bg-[#060708] border border-outline focus:border-primary rounded px-2.5 py-1 text-white text-[11px] outline-none w-40"/>
              <select id="watchlist-cat-select" onchange="setWatchlistCategory(this.value)" class="bg-[#060708] border border-outline rounded px-2 py-1 text-white text-[11px] outline-none cursor-pointer">
                <option value="ALL">All Markets</option>
                <option value="EQUITY">Equity</option>
                <option value="ETF">ETFs</option>
                <option value="COMMODITY">Commodities</option>
                <option value="BOND">Bonds</option>
                <option value="FOREX">Forex</option>
                <option value="REAL_ESTATE">Real Estate</option>
                <option value="MONEY_MARKET">Money Market</option>
                <option value="MUTUAL_FUND">Mutual Funds</option>
                <option value="CRYPTO">Crypto</option>
              </select>
              <select id="watchlist-sort-select" onchange="setWatchlistSort(this.value)" class="bg-[#060708] border border-outline rounded px-2 py-1 text-white text-[11px] outline-none cursor-pointer">
                <option value="default">Sort: Pinned First</option>
                <option value="return-desc">Sort: Event Return (High → Low)</option>
                <option value="price-desc">Sort: Price (High → Low)</option>
                <option value="volume-desc">Sort: Activity / Volume</option>
              </select>
              <button onclick="openEquityMarket()" class="px-2.5 py-1 bg-primary text-black font-bold rounded text-[11px] hover:bg-white transition-colors flex items-center gap-1 cursor-pointer">
                <span class="material-symbols-outlined text-[16px]">add</span> BROWSE MARKETS
              </button>
            </div>
          </div>

          <div class="p-3 flex-1 flex flex-col min-h-0">
            <div class="bg-[#090b0f] border border-[#21262d]/70 rounded-2xl overflow-hidden flex-1 flex flex-col">
              <div class="overflow-x-auto flex-1">
                <table class="w-full min-w-[1000px] text-left text-[12px] whitespace-nowrap border-collapse">
                  <thead class="bg-[#15181e]/55 text-[11px] font-medium text-[#8b949e]/75 border-b border-[#21262d]/60 uppercase tracking-wider sticky top-0 z-10 backdrop-blur-sm">
                    <tr>
                      <th class="py-3.5 pl-6 pr-3 font-medium">Instrument</th>
                      <th class="py-3.5 px-3 font-medium">Market</th>
                      <th class="py-3.5 px-3 font-medium text-center">Trend</th>
                      <th class="py-3.5 px-3 font-medium text-right">Price / NAV</th>
                      <th class="py-3.5 px-3 font-medium text-right">Event Change (%)</th>
                      <th class="py-3.5 px-3 font-medium text-right">Session High / Low &amp; Context</th>
                      <th class="py-3.5 px-3 font-medium text-right">Volume / Activity</th>
                      <th class="py-3.5 pl-3 pr-6 font-medium text-center">Quick Actions</th>
                    </tr>
                  </thead>
                  <tbody id="watchlist-table-body" class="divide-y divide-[#21262d]/45">
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </section>


      <!-- ============================================================== -->
      <!-- VIEW 5: PORTFOLIO                                              -->
      <!-- ============================================================== -->
      <section id="view-portfolio" class="spa-view flex-1 flex-col h-full overflow-y-auto p-3 gap-3 bg-background font-sans">
        <div id="portfolio-dynamic-root" class="flex flex-col gap-3 flex-1"></div>
      </section>


      <!-- ============================================================== -->
      <!-- VIEW 6: ORDERS                                                 -->
      <!-- ============================================================== -->
      <section id="view-orders" class="spa-view flex-1 flex-col h-full overflow-y-auto p-3 gap-3 bg-background font-sans">
        
        <div class="terminal-panel flex flex-col flex-1">
          <div class="panel-header">
            <div class="flex items-center gap-3">
              <span class="text-white font-bold text-[13px]">LIVE ORDER MANAGEMENT QUEUE</span>
            </div>
            <div class="flex gap-1 text-[11px]">
              <button data-tab="OPEN" onclick="setOrdersTab('OPEN')" class="orders-tab-btn px-2.5 py-1 bg-primary text-black font-bold rounded cursor-pointer">OPEN ORDERS</button>
              <button data-tab="FILLED" onclick="setOrdersTab('FILLED')" class="orders-tab-btn px-2.5 py-1 bg-[#15181e] text-on-surface-variant hover:text-white rounded cursor-pointer">FILLED</button>
              <button data-tab="CANCELLED" onclick="setOrdersTab('CANCELLED')" class="orders-tab-btn px-2.5 py-1 bg-[#15181e] text-on-surface-variant hover:text-white rounded cursor-pointer">CANCELLED</button>
            </div>
          </div>

          <div class="overflow-x-auto flex-1">
            <table class="w-full text-left text-[12px] whitespace-nowrap">
              <thead class="bg-[#15181e] text-[11px] text-on-surface-variant border-b border-outline">
                <tr>
                  <th class="py-3 px-4">ORDER ID</th>
                  <th class="py-3 px-4">TIMESTAMP</th>
                  <th class="py-3 px-4">TICKER</th>
                  <th class="py-3 px-4">SIDE</th>
                  <th class="py-3 px-4">TYPE</th>
                  <th class="py-3 px-4 text-right">PRICE (₹)</th>
                  <th class="py-3 px-4 text-right">QTY</th>
                  <th class="py-3 px-4 text-center">ACTION</th>
                </tr>
              </thead>
              <tbody id="orders-table-body" class="divide-y divide-outline">
              </tbody>
            </table>
          </div>
        </div>

      </section>


      <!-- ============================================================== -->
      <!-- VIEW 7: TRANSACTIONS                                           -->
      <!-- ============================================================== -->
      <section id="view-transactions" class="spa-view flex-1 flex-col h-full overflow-y-auto p-3 gap-3 bg-background font-sans">
        <div id="transactions-dynamic-root" class="flex flex-col gap-3 flex-1"></div>
      </section>


      <!-- ============================================================== -->
      <!-- VIEW 8: NEWS & WIRE                                            -->
      <!-- ============================================================== -->
      <section id="view-news" class="spa-view flex-1 flex-col h-full overflow-y-auto p-3 gap-3 bg-background font-sans">
        <div id="news-intelligence-root" class="flex flex-col gap-3 flex-1"></div>
      </section>

      <section id="view-calendar" class="spa-view flex-1 flex-col h-full overflow-y-auto p-3 gap-3 bg-background font-sans">
        <div id="economic-calendar-dynamic-root" class="flex flex-col gap-3 flex-1"></div>
      </section>

      <section id="view-notifications" class="spa-view flex-1 flex-col h-full overflow-y-auto p-3 gap-3 bg-background font-sans">
        <div id="notifications-dynamic-root" class="flex flex-col gap-3 flex-1"></div>
      </section>


      <!-- ============================================================== -->
      <!-- VIEW 9: LEADERBOARD                                            -->
      <!-- ============================================================== -->
      <section id="view-leaderboard" class="spa-view flex-1 flex-col h-full overflow-y-auto p-3 gap-3 bg-background font-sans">
        <div id="leaderboard-dynamic-root" class="flex flex-col gap-3 flex-1"></div>
      </section>


      <!-- ============================================================== -->
      <!-- VIEW 10: SIMULATION & EVENT RULES (Participant Read-Only)      -->
      <!-- ============================================================== -->
      <section id="view-simulation" class="spa-view flex-1 flex-col h-full overflow-y-auto p-3 gap-3 bg-background font-sans">
        
        <div class="terminal-panel p-4">
          <div class="flex items-center justify-between mb-3 flex-wrap gap-2">
            <div class="flex items-center gap-2">
              <span class="material-symbols-outlined text-primary text-[22px]">gavel</span>
              <h2 class="text-[16px] font-bold text-white">SIMULATION SESSION STATUS & TRADING PARAMETERS</h2>
            </div>
            <span id="rules-market-status" class="bs-badge bs-badge--sm bs-badge--success"><span class="bs-badge-dot"></span><span>Market Open</span></span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 text-[12px]">
            <div class="bs-card bs-card--summary is-cyan">
              <div class="flex items-center justify-between gap-2">
                <span class="bs-card-label">CURRENT SESSION</span>
                <span class="bs-badge-circle is-cyan" style="width:24px;height:24px;"><span class="material-symbols-outlined" style="font-size:13px;">event_note</span></span>
              </div>
              <div id="rules-round-info" class="text-[#f1f3f5] font-bold text-[16px] mt-1.5">ROUND <span class="font-num">01</span> • DAY <span class="font-num">04/10</span></div>
            </div>
            <div class="bs-card bs-card--summary is-cyan">
              <div class="flex items-center justify-between gap-2">
                <span class="bs-card-label">NEXT <span class="font-num">2</span>-MIN PRICE UPDATE</span>
                <span class="bs-badge-circle is-cyan" style="width:24px;height:24px;"><span class="material-symbols-outlined" style="font-size:13px;">schedule</span></span>
              </div>
              <div class="text-[#67b4c3] font-bold text-[18px] mt-1.5 font-num sim-tick-countdown">02:00</div>
            </div>
            <div class="bs-card bs-card--summary is-positive">
              <div class="flex items-center justify-between gap-2">
                <span class="bs-card-label">INITIAL VIRTUAL CAPITAL</span>
                <span class="bs-badge-circle is-positive" style="width:24px;height:24px;"><span class="material-symbols-outlined" style="font-size:13px;">account_balance_wallet</span></span>
              </div>
              <div class="text-[#f1f3f5] font-bold font-num text-[18px] mt-1.5">₹10,00,000.00</div>
            </div>
            <div class="bs-card bs-card--summary is-amber">
              <div class="flex items-center justify-between gap-2">
                <span class="bs-card-label">TRANSACTION FEE RATE</span>
                <span class="bs-badge-circle is-amber" style="width:24px;height:24px;"><span class="material-symbols-outlined" style="font-size:13px;">percent</span></span>
              </div>
              <div class="text-[#d5a358] font-bold text-[16px] mt-1.5"><span class="font-num">0.1%</span> PER EXECUTED TRADE</div>
            </div>
          </div>
        </div>

        <!-- Competition Rules Card -->
        <div class="terminal-panel p-4 text-[12px]">
          <div class="panel-header -mx-4 -mt-4 mb-3">
            <span>OFFICIAL COMPETITION RULEBOOK & PARAMETERS</span>
          </div>
          <div class="space-y-3 text-on-surface-variant">
            <div class="flex items-start gap-2">
              <span class="text-primary font-bold font-num">01.</span>
              <span><strong class="text-white">Initial Capital:</strong> <span class="font-num text-white">₹10,00,000</span> virtual balance allotted per team at simulation start.</span>
            </div>
            <div class="flex items-start gap-2">
              <span class="text-primary font-bold font-num">02.</span>
              <span><strong class="text-white">Trading Constraints:</strong> Long-only spot trading. No short selling, no leverage, and no negative cash balances are permitted.</span>
            </div>
            <div class="flex items-start gap-2">
              <span class="text-primary font-bold font-num">03.</span>
              <span><strong class="text-white">Order Types & Fees:</strong> Market and Limit orders are supported with a <span class="font-num text-white">0.1%</span> transaction fee on executed order value.</span>
            </div>
            <div class="flex items-start gap-2">
              <span class="text-primary font-bold font-num">04.</span>
              <span><strong class="text-white">Market Events:</strong> Prices update every <span class="font-num text-white">2</span> minutes during active trading, reflecting market drift, sector correlations, and announced news events.</span>
            </div>
          </div>
        </div>

      </section>


      <!-- ============================================================== -->
      <!-- VIEW 11: SETTINGS                                              -->
      <!-- ============================================================== -->
      <section id="view-settings" class="spa-view flex-1 flex-col h-full overflow-y-auto p-3 gap-3 bg-background font-sans">
        
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 text-[12px]">
          
          <!-- Theme & Display Customization -->
          <div class="terminal-panel p-4 flex flex-col gap-3">
            <span class="text-[13px] font-bold text-white uppercase border-b border-outline pb-2">THEME & DISPLAY CUSTOMIZATION</span>
            
            <div>
              <label class="text-[11px] text-on-surface-variant block mb-1">Color Theme</label>
              <select onchange="document.body.className = 'font-sans h-screen w-screen overflow-hidden flex flex-col selection:bg-primary selection:text-black ' + this.value; showToast('Theme applied: ' + this.value, 'success');" class="w-full bg-[#060708] border border-outline rounded p-2 text-white text-[12px] cursor-pointer">
                <option value="theme-obsidian">Obsidian Dark (Cyan & Amber Default)</option>
                <option value="theme-matrix">Matrix Green (Terminal Monospace)</option>
                <option value="theme-amber">Amber Horizon (Bloomberg Classic)</option>
              </select>
            </div>

            <div class="flex items-center justify-between py-2 border-t border-outline">
              <div>
                <div class="text-white font-bold">CRT Retro Scanline Overlay</div>
                <div class="text-[10px] text-on-surface-variant">Adds CRT phosphor scanline simulation</div>
              </div>
              <input type="checkbox" onchange="document.body.classList.toggle('enable-crt', this.checked); showToast('CRT Scanline toggle changed', 'info');" class="rounded bg-[#060708] border-outline text-primary focus:ring-0 cursor-pointer"/>
            </div>
          </div>

          <!-- API & Security -->
          <div class="terminal-panel p-4 flex flex-col gap-3">
            <span class="text-[13px] font-bold text-white uppercase border-b border-outline pb-2">API GATEWAYS & RISK LIMITS</span>
            
            <div>
              <label class="text-[11px] text-on-surface-variant block mb-1">Direct Market Access API Key</label>
              <input type="password" value="bs_live_9948271038102938471" readonly class="w-full bg-[#060708] border border-outline rounded p-2 text-on-surface-variant font-num text-[12px]"/>
            </div>

            <div class="flex justify-between items-center py-2 border-t border-outline">
              <div>
                <div class="text-white font-bold">Latency Benchmark</div>
                <div class="text-[10px] text-on-surface-variant">NSE Gateway DMA ping: <span class="font-num">12ms</span></div>
              </div>
              <span class="bs-badge bs-badge--xs bs-badge--success"><span class="material-symbols-outlined bs-badge-icon" aria-hidden="true">check_circle</span><span>Optimal</span></span>
            </div>

            <div class="flex justify-between items-center py-2 border-t border-outline">
              <div>
                <div class="text-white font-bold">Two-Factor Authentication</div>
                <div class="text-[10px] text-on-surface-variant">Hardware Key & TOTP Authenticator</div>
              </div>
              <span class="bs-badge bs-badge--xs bs-badge--success"><span class="material-symbols-outlined bs-badge-icon" aria-hidden="true">check_circle</span><span>Enabled</span></span>
            </div>
          </div>

        </div>

      </section>


      <!-- ============================================================== -->
      <!-- VIEW 12: SUPPORT & LOGS                                        -->
      <!-- ============================================================== -->
      <section id="view-support" class="spa-view flex-1 flex-col h-full overflow-y-auto p-3 gap-3 bg-background font-sans">
        
        <div class="grid grid-cols-1 xl:grid-cols-12 gap-3">
          
          <div class="xl:col-span-8 flex flex-col terminal-panel">
            <div class="panel-header">
              <span>SYSTEM STATUS & GATEWAY PINGS</span>
              <span class="bs-badge bs-badge--xs bs-badge--success"><span class="bs-badge-dot"></span><span>All Systems Operational</span></span>
            </div>
            
            <div class="p-4 grid grid-cols-2 md:grid-cols-3 gap-2.5 text-[12px]">
              <div class="bs-card bs-card--terminal is-positive">
                <div class="bs-card-label">NSE FEED GATEWAY</div>
                <div class="text-[#f1f3f5] font-bold font-num text-[15px] my-1">12 ms</div>
                <span class="text-[#6ec498] text-[10px] font-semibold">● <span class="font-num">100.0%</span> UPTIME</span>
              </div>
              <div class="bs-card bs-card--terminal is-positive">
                <div class="bs-card-label">BSE MATCHING ENGINE</div>
                <div class="text-[#f1f3f5] font-bold font-num text-[15px] my-1">14 ms</div>
                <span class="text-[#6ec498] text-[10px] font-semibold">● <span class="font-num">100.0%</span> UPTIME</span>
              </div>
              <div class="bs-card bs-card--terminal is-positive">
                <div class="bs-card-label">MCX COMMODITY FEED</div>
                <div class="text-[#f1f3f5] font-bold font-num text-[15px] my-1">19 ms</div>
                <span class="text-[#6ec498] text-[10px] font-semibold">● <span class="font-num">99.98%</span> UPTIME</span>
              </div>
              <div class="bs-card bs-card--terminal is-positive">
                <div class="bs-card-label">FX SPOT INSTITUTIONAL FEED</div>
                <div class="text-[#f1f3f5] font-bold font-num text-[15px] my-1">18 ms</div>
                <span class="text-[#6ec498] text-[10px] font-semibold">● <span class="font-num">99.99%</span> UPTIME</span>
              </div>
              <div class="bs-card bs-card--terminal is-amber">
                <div class="bs-card-label">CME GLOBEX CHICAGO</div>
                <div class="text-[#f1f3f5] font-bold font-num text-[15px] my-1">112 ms</div>
                <span class="text-[#6ec498] text-[10px] font-semibold">● <span class="font-num">100.0%</span> UPTIME</span>
              </div>
              <div class="bs-card bs-card--terminal is-cyan">
                <div class="bs-card-label">RISK ENGINE DMA</div>
                <div class="text-[#f1f3f5] font-bold font-num text-[15px] my-1">4 ms</div>
                <span class="text-[#6ec498] text-[10px] font-semibold">● <span class="font-num">100.0%</span> UPTIME</span>
              </div>
            </div>

            <!-- Live Diagnostic Terminal Stream -->
            <div class="p-4 border-t border-outline">
              <div class="text-[11px] text-on-surface-variant uppercase mb-2">LIVE DIAGNOSTIC LOG STREAM</div>
              <div class="bg-[#060708] p-3 rounded border border-outline text-[11px] text-on-surface-variant space-y-1 h-36 overflow-y-auto">
                <div><span class="font-num">[12:46:00.102]</span> <span class="text-tertiary">INFO</span> Direct Memory Access connection initialized on socket <span class="font-num">0x4892</span>.</div>
                <div><span class="font-num">[12:46:01.455]</span> <span class="text-tertiary">INFO</span> Market data tick rate: <span class="font-num">4,200</span> msg/sec. <span class="font-num">0</span> dropped packets.</div>
                <div><span class="font-num">[12:46:03.882]</span> <span class="text-primary">SYNC</span> Portfolio state verified against persistent transaction ledger.</div>
                <div><span class="font-num">[12:46:05.120]</span> <span class="text-tertiary">INFO</span> Order book depth visualizer active. Low latency mode ON.</div>
              </div>
            </div>
          </div>

          <!-- Open Ticket Card -->
          <div class="xl:col-span-4 flex flex-col terminal-panel p-4 text-[12px]">
            <span class="text-white font-bold uppercase mb-2">CREATE SUPPORT DISPATCH TICKET</span>
            <div class="space-y-3 flex-1">
              <div>
                <label class="text-[10px] text-on-surface-variant block mb-1">Issue Category</label>
                <select class="w-full bg-[#060708] border border-outline rounded p-2 text-white text-[12px] cursor-pointer">
                  <option>Order Execution / DMA Latency</option>
                  <option>Data Feed Discrepancy</option>
                  <option>Portfolio Rebalancing Error</option>
                  <option>Account & Arena Credentials</option>
                </select>
              </div>
              <div>
                <label class="text-[10px] text-on-surface-variant block mb-1">Message Description</label>
                <textarea rows="4" placeholder="Describe the diagnostic details..." class="w-full bg-[#060708] border border-outline rounded p-2 text-white text-[12px] resize-none"></textarea>
              </div>
              <button onclick="showToast('Support ticket dispatched to institutional desk.', 'success')" class="w-full py-2.5 bg-primary text-black font-bold rounded hover:bg-white transition-colors cursor-pointer">
                DISPATCH TICKET
              </button>
            </div>
          </div>

        </div>

      </section>

    </main>
  </div>

  <!-- Master Status Bar -->
  <footer class="h-[26px] bg-surface border-t border-outline flex items-center justify-between px-4 text-[10px] shrink-0 uppercase tracking-wider text-on-surface-variant z-20">
    <div class="flex items-center gap-4">
      <span class="text-primary font-bold">SYS: OPERATIONAL</span>
      <span class="text-outline">|</span>
      <span class="text-tertiary font-bold">FEED: DMA LIVE</span>
      <span class="text-outline">|</span>
      <span class="hidden sm:inline">SIM ENGINE: <span class="font-num">2</span>-MIN TICKS</span>
    </div>
    <div class="flex items-center gap-4">
      <span>LAT: <strong class="text-primary font-num">12ms</strong></span>
      <span>CONN: <strong class="text-tertiary">TLS <span class="font-num">1.3 256</span>-BIT</strong></span>
      <span class="hidden sm:inline font-num" id="live-clock">12:46:12 GMT+5:30</span>
    </div>
  </footer>

  <!-- Command Palette Modal (Ctrl+K) -->
  <div id="command-palette-modal" class="hidden fixed inset-0 z-50 modal-backdrop flex items-start justify-center pt-20 p-4">
    <div class="w-full max-w-xl bg-surface border border-outline rounded-lg shadow-2xl overflow-hidden flex flex-col font-sans">
      <div class="p-3 border-b border-outline flex items-center gap-3 bg-[#060708]">
        <span class="material-symbols-outlined text-[20px] text-primary">terminal</span>
        <input id="command-palette-input" oninput="filterCommandResults(this.value)" type="text" placeholder="Type a view, symbol, or command..." class="w-full bg-transparent text-white text-[13px] border-none outline-none focus:ring-0 p-0 placeholder-on-surface-variant"/>
        <kbd onclick="closeCommandPalette()" class="cursor-pointer text-[10px] bg-[#15181e] border border-outline px-1.5 py-0.5 rounded text-on-surface-variant hover:text-white">ESC</kbd>
      </div>
      <div id="command-palette-results" class="max-h-80 overflow-y-auto p-2 flex flex-col gap-1">
        <!-- Filter results -->
      </div>
    </div>
  </div>

  <!-- Order Confirmation Modal -->
  <div id="order-confirm-modal" class="hidden fixed inset-0 z-50 modal-backdrop flex items-center justify-center p-4">
    <div class="w-full max-w-md bg-surface border border-outline rounded-lg shadow-2xl overflow-hidden flex flex-col font-sans">
      <div class="panel-header">
        <span class="text-white font-bold">CONFIRM EQUITY ORDER</span>
        <button onclick="closeOrderConfirmModal()" class="text-on-surface-variant hover:text-white cursor-pointer">
          <span class="material-symbols-outlined text-[18px]">close</span>
        </button>
      </div>
      <div id="order-confirm-body" class="p-4 flex flex-col gap-2"></div>
      <div class="p-3 border-t border-outline bg-[#060708] flex gap-2">
        <button onclick="closeOrderConfirmModal()" class="flex-1 py-2.5 bg-[#15181e] hover:bg-[#21262d] text-on-surface-variant rounded font-bold text-[12px] cursor-pointer">CANCEL</button>
        <button id="order-confirm-execute-btn" onclick="confirmAndExecuteOrder()" class="flex-1 py-2.5 bg-primary text-black rounded font-extrabold text-[12px] cursor-pointer">CONFIRM</button>
      </div>
    </div>
  </div>

  <!-- Toast Container -->
  <div id="toast-container" class="fixed bottom-10 right-6 z-50 flex flex-col gap-2 pointer-events-none max-w-md w-full"></div>

  <!-- Core Scripts (Modular Architecture) -->
  <script>
${marketDataJs}
  </script>

  <script>
${maharashtraGeoJs}
  </script>

  <script>
${realEstateDataJs}
  </script>

  <script>
${fixedIncomeMathJs}
  </script>

  <script>
${fixedIncomeDataJs}
  </script>

  <script>
${forexDataJs}
  </script>

  <script>
${moneyMarketDataJs}
  </script>

  <script>
${mutualFundsDataJs}
  </script>

  <script>
${etfDataJs}
  </script>

  <script>
${cryptoDataJs}
  </script>

  <script>
${assetLogosJs}
  </script>

  <script>
${entityVisualsJs}
  </script>

  <script>
${badgeUiJs}
  </script>

  <script>
${cardUiJs}
  </script>

  <script>
${marketStateJs}
  </script>

  <script>
${fixedIncomeEngineJs}
  </script>

  <script>
${forexEngineJs}
  </script>

  <script>
${moneyMarketEngineJs}
  </script>

  <script>
${mutualFundsEngineJs}
  </script>

  <script>
${etfEngineJs}
  </script>

  <script>
${cryptoEngineJs}
  </script>

  <script>
${marketSimJs}
  </script>

  <script>
${tradingEngineJs}
  </script>

  <script>
${portfolioEngineJs}
  </script>

  <script>
${eventCompatJs}
  </script>

  <script>
${stockResearchJs}
  </script>

  <script>
${technicalsJs}
  </script>

  <script>
${chartsJs}
  </script>

  <script>
${maharashtraMapJs}
  </script>

  <script>
${realEstateUiJs}
  </script>

  <script>
${fixedIncomeUiJs}
  </script>

  <script>
${forexUiJs}
  </script>

  <script>
${moneyMarketUiJs}
  </script>

  <script>
${mutualFundsUiJs}
  </script>

  <script>
${portfolioUiJs}
  </script>

  <script>
${etfUiJs}
  </script>

  <script>
${cryptoUiJs}
  </script>

  <script>
${newsIntelUiJs}
  </script>
  <script>
${transactionsUiJs}
  </script>
  <script>
${economicCalendarEngineJs}
  </script>
  <script>
${economicCalendarUiJs}
  </script>
  <script>
${notificationsEngineJs}
  </script>
  <script>
${notificationsUiJs}
  </script>
  <script>
${dashboardUiJs}
  </script>

  <script>
${stockDetailUiJs}
  </script>

  <script>
${stockNetworkJs}
  </script>

  <script>
${stockIntelligenceGraphUiJs}
  </script>

  <script>
${stockCompareUiJs}
  </script>

  <script>
${marketGlanceEngineJs}
  </script>

  <script>
${marketGlanceUiJs}
  </script>

  <script>
${commoditiesUiJs}
  </script>

  <script>
${marketsUiJs}
  </script>

  <script>
${appJs}
  </script>
</body>
</html>
`;

fs.writeFileSync(path.join(__dirname, 'index.html'), html, 'utf8');
console.log('Successfully generated index.html!');
