# Black Swan Terminal — Architecture Guide

## 1. Folder Structure
- `build_bulletproof_app.cjs` — SPA compiler that reads `css/terminal.css`, all `js/*.js` modules, and HTML view shells into `index.html`.
- `index.html` — Compiled self-contained SPA entry point served locally (`server.cjs`) and on Vercel (`vercel.json`).
- `css/terminal.css` — Master theme tokens and shared terminal styles.
- `assets/bull-sidebar.jpg` — Sidebar & dashboard hero artwork watermark.
- `js/` — Client-side data catalogs, domain engines, state store, and view renderers.
- `server.cjs` — Zero-dependency HTTP static server for SPA delivery.
- `check_script_syntax.cjs`, `verify_view_ids.cjs`, `test_runtime_sandbox.cjs` — Build & runtime verification scripts.

## 2. Application Entry & Route Organisation
- Entry point: `index.html` boots `js/app.js` (`bootApp()` on `DOMContentLoaded`).
- Router: `navigateTo(viewId, _legacyOpt, ev)` toggles `.active-view` sections (`#view-<id>`) and syncs URL hash fragments (`#dashboard`, `#markets/<cat>`, `#stock/<ticker>`, `#commodity/<sym>`, `#property/<id>`, `#reit/<id>`, `#bond/<id>`, `#forex/<pair>`, `#money-market/<id>`, `#mutual-funds/<id>`, `#etf/<id>`, `#calendar`, `#notifications`, `#portfolio`, `#orders`, `#transactions`, `#news`, `#watchlist`, `#leaderboard`, `#simulation`, `#settings`, `#support`).
- Removed standalone Trade Terminal routes (`#trade`) redirect to `#dashboard`.

## 3. State Ownership & Single Source of Truth
- **Shared Utilities (`js/market-data.js` -> `global.MarketUtils`)**: `round2`, `round4`, `clamp`, `esc`, `fmtINR`, `fmtSignedINR`, `fmtSignedPct`, `fmtPct`, `fmtTime`, `fmtCountdown`.
- **Market & Portfolio State (`js/market-state.js` -> `global.MarketState`)**: Owns `state` (`cashBalance`, `initialCapital`, prices, histories, `simClock`, `orders`, `transactions`, `notifications`, `economicCalendar`, `news`) and `subscribe` / `notify` pub-sub.
- **Trading Execution (`js/trading-engine.js` -> `global.TradingEngine`)**: Single validated order/execution path across Equity, Commodities, Properties, REITs, Bonds, Forex, and ETFs (0.1% fee convention + property 2% exit fee).
- **Portfolio Valuation (`js/portfolio-engine.js` -> `global.PortfolioEngine`)**: Authoritative `getPortfolioSummary()` reconciling cash, FX INR balances, direct holdings (without double-counting ETF/MF/REIT/Bond SIP underlying constituents), accrued income, and realised/unrealised P&L.
- **Domain Engines**: `fixed-income-math.js`, `fixed-income-engine.js`, `forex-engine.js`, `money-market-engine.js`, `mutual-funds-engine.js`, `etf-engine.js`, `market-simulation.js`, `technicals-engine.js`, `economic-calendar-engine.js`, `notifications-engine.js`, `event-compat.js`.

## 4. UI Renderers
- `dashboard-ui.js` (`#view-dashboard`)
- `markets-ui.js` (`#view-markets`, Watchlist, Orders, Leaderboard, Simulation Rules, Header/Ticker)
- Market detail & sub-market UIs: `stock-detail-ui.js`, `commodities-ui.js`, `real-estate-ui.js`, `maharashtra-map.js`, `fixed-income-ui.js`, `forex-ui.js`, `money-market-ui.js`, `mutual-funds-ui.js`, `etf-ui.js`, `charts.js`
- `portfolio-ui.js` (`#view-portfolio`), `transactions-ui.js` (`#view-transactions`), `news-intelligence-ui.js` (`#view-news`), `economic-calendar-ui.js` (`#view-calendar`), `notifications-ui.js` (top-nav dropdown + `#view-notifications`)

## 5. Build & Verification Commands
- `npm run build` — Recompiles `index.html` from `js/`, `css/`, and `build_bulletproof_app.cjs`.
- `npm run verify` — Builds `index.html`, checks syntax of all inline `<script>` blocks, verifies every nav `data-view` has a matching `#view-*` section, and runs `test_runtime_sandbox.cjs`.
- `npm start` — Starts `server.cjs` on port 3000.
