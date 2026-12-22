# Black Swan — Complete Backend Integration & System Functionality Specification (`SPEC.md`)

- **Project Name:** Black Swan — Scenario-Driven Financial Trading Simulation
- **Specification Version:** `3.0.0` (Authoritative System & Backend Integration Blueprint)
- **Baseline Date:** `2026-12-20`
- **Repository Root:** `c:\meow\mehh` (`spec.md` — preserved filename for `README.md` link compatibility)
- **Document Scope:** Full technical audit of the existing single-page frontend prototype and implementation-ready specification for transforming it into a multi-user, team-based, ACID-consistent, scenario-driven financial trading simulation platform.

> **Important Scope Notice:** This document describes the authoritative technical specification only. As of `2026-12-20`, the codebase runs strictly as a client-side in-memory Single-Page Application (`index.html` compiled by `build_bulletproof_app.cjs`, served by `server.cjs`). No backend server, relational database, authentication, WebSocket transport, or browser storage (`localStorage`/`sessionStorage`/`indexedDB`) currently exists.

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Project Overview](#2-project-overview)
3. [Current Prototype Audit](#3-current-prototype-audit)
4. [Current vs Required Functionality](#4-current-vs-required-functionality)
5. [System Architecture](#5-system-architecture)
6. [Roles and Permissions](#6-roles-and-permissions)
7. [Database Design](#7-database-design)
8. [Frontend-to-Backend Mapping](#8-frontend-to-backend-mapping)
9. [API Specification](#9-api-specification)
10. [Trading Engine](#10-trading-engine)
11. [Financial Accounting](#11-financial-accounting)
12. [Market Simulation Engine](#12-market-simulation-engine)
13. [Simulation Clock](#13-simulation-clock)
14. [Black Swan Scenario Engine](#14-black-swan-scenario-engine)
15. [Admin Control System](#15-admin-control-system)
16. [Realtime Architecture](#16-realtime-architecture)
17. [Frontend Service Layer](#17-frontend-service-layer)
18. [Authentication and Security](#18-authentication-and-security)
19. [Concurrency and Data Integrity](#19-concurrency-and-data-integrity)
20. [Charts and Historical Data](#20-charts-and-historical-data)
21. [News, Calendar and Notifications](#21-news-calendar-and-notifications)
22. [Leaderboard and Competition](#22-leaderboard-and-competition)
23. [Asset Metadata and Logos](#23-asset-metadata-and-logos)
24. [Error Handling](#24-error-handling)
25. [Performance and Scalability](#25-performance-and-scalability)
26. [Testing Strategy](#26-testing-strategy)
27. [Deployment and Event Operations](#27-deployment-and-event-operations)
28. [Implementation Roadmap](#28-implementation-roadmap)
29. [Risks and Open Questions](#29-risks-and-open-questions)
30. [Glossary](#30-glossary)

---

## 1. Executive Summary

Black Swan is a team-based, one-day college financial markets competition prototype built around an institutional dark-theme multi-asset trading terminal. Participants act in competing teams, share a common virtual capital pool (`₹10,00,000.00` opening INR cash by default), trade across **10 active market/benchmark modules** totaling **175 primary catalog instruments** plus Fixed Income SIPs/Fixed Deposits and headline market indices, analyze relationships and technicals, track macroeconomic releases, and react to news-driven market regimes and abrupt Black Swan disruptions.

### Core Audit Findings
1. **Substantial Client-Side Functional Core Exists—Only in Browser RAM:** Unlike a static mockup, the prototype already implements deterministic/stochastic market simulation (`MarketSimulation`), cross-asset validation and order fills (`TradingEngine`), unified net-worth valuation (`PortfolioEngine`), DCF bond pricing (`FixedIncomeMath`), 365-day money market accounting (`MoneyMarketEngine`), derived FX cross-rates (`ForexEngine`), NAV derivation (`EtfEngine`, `MutualFundsEngine`), and technical indicators (`TechnicalsEngine`). However, **every state value, trade, balance, price tick, and timer runs in volatile browser memory (`MarketState.state`)**—a page refresh erases everything back to `₹10,00,000`.
2. **Multi-User Teams, Auth & Security Do Not Exist:** Identity is hardcoded to `teamId: 'TEAM-01'` in `MarketState`, `'QUANT_07'` in static HTML header/fallback strings, and `#7` on the static Leaderboard sidebar badge. Peer competitors (`49` bots in `PEER_NAMES`) are deterministically fabricated client-side.
3. **Simulation Clock & Shocks Are Client-Controlled:** Every browser runs its own `setInterval(..., 120000)` tick using `Math.random()` after boot, causing cross-browser price divergence and exposing administrative shock hooks (`window.BlackSwanMarket`, `window.updateMarketPrices`) directly on the global `window` object without a web Admin UI or access control.
4. **Targeted Prototype Defects Discovered:** Code inspection uncovered specific bugs that must be resolved during backend integration: unwired `NotificationEngine` (`global.MarketEngine` does not exist), broken `<canvas>` initialization (`setData`) in ETF, Mutual Fund, and Money Market detail views, Dashboard Forex lookup mismatch (`.currentPrice` ignored), Dashboard stacked-bar/tooltip mismatches against `state.portfolioHistory`, duplicate news tick trigger (`triggerOnTick: 4`), double index-history push on real estate ticks, and CSV exports ignoring active table filters.

### Target Architecture Summary
To serve **50–100 concurrent participants (10–20 teams)** reliably without over-engineering microservices, this specification defines a **TypeScript Modular Monolith (Node.js LTS + Fastify)** backed by **PostgreSQL 16** (authoritative ACID ledger with `SELECT ... FOR UPDATE` row locking and fixed-point `Decimal` arithmetic), **Redis** (job/tick scheduling via BullMQ, Socket.IO pub/sub adapter, and rate limiting), **Socket.IO** (real-time event delivery), and a separate authenticated **Admin Console**.

---

## 2. Project Overview

### 2.1 Competition Context
- **Event Format:** One-day team-based college investment simulation (e.g., 6–8 real-world hours split across configurable rounds or continuous accelerated simulation months).
- **Scale:** 50–100 participants organized into 10–20 teams of ~3–6 members each, plus 1–5 event Administrators / System Operators.
- **Shared Team Capital Rule:** Team members share a single authoritative cash balance (`availableCash` + `reservedCash`), shared asset holdings, shared open limit orders, shared Fixed Deposits / Bond SIPs / Money Market placements, and a unified transaction ledger attributing *who* placed each order while never splitting cash/holdings per member.
- **Benchmark Starting Capital:** `₹10,00,000.00` virtual INR (`SIMULATION_CONFIG.initialCapital`, Admin-configurable pre-session).

### 2.2 Simulation Instrument Scope (Verified Codebase Inventory)

| Category | Count | Identifiers / Coverage | Core Financial Conventions |
|---|---:|---|---|
| **Equities** | 20 | `HDFCBANK`, `ICICIBANK`, `SBIN`, `TCS`, `INFY`, `WIPRO`, `MARUTI`, `M&M`, `TATAMOTORS`, `SUNPHARMA`, `CIPLA`, `RELIANCE`, `ONGC`, `NTPC`, `HINDUNILVR`, `ITC`, `TATASTEEL`, `HINDALCO`, `BHARTIARTL`, `LT` across 9 `SECTORS` | Whole integer shares, `MARKET` & `LIMIT`, `0.1%` tx fee, long-only |
| **Crypto (Spot INR)** | 10 | `BTC`, `ETH`, `BNB`, `SOL`, `XRP`, `ADA`, `AVAX`, `DOT`, `LINK`, `DOGE` (`<SYM>/INR`) across 3 `CRYPTO_TIERS` | Fractional `minOrderQty` (`0.0001`–`1`), `2–4` qty decimals, `0.1%` fee, long-only |
| **ETFs** | 24 | `ETF-EQ-01`..`08` (`NIFTYBEES-SIM` etc.), `ETF-DB-01`..`05`, `ETF-CM-01`..`04`, `ETF-IN-01`..`03`, `ETF-TH-01`..`04` | Integer units, `0.1%` fee; NAV from baskets, Market Price = `NAV * (1 + premDisc%)` |
| **Mutual Funds** | 18 | `MF-EQ-001`..`006`, `MF-DEBT-001`..`005`, `MF-HYB-001`..`003`, `MF-GOLD-001`, `MF-INT-001`..`002`, `MF-MULTI-001` | Base NAV `₹100.00`, min `₹1,000`, `0.1%` fee + optional `exitLoadPct`; 15m (`0.5` sim month) NAV dealing windows |
| **Commodities** | 6 | `GOLD` (Gram), `SILVER` (Gram), `CRUDE` (Barrel), `NATGAS` (MMBtu), `COPPER` (Kg), `ALUMINIUM` (Kg) | Fractional (`min 0.01`, step `0.01`), `MARKET` & `LIMIT`, `0.1%` fee |
| **Real Estate Properties** | 36 | `RES-001`..`012`, `COM-001`..`012`, `IND-001`..`012` across Maharashtra corridors | Integer sq.ft., `0.1%` fee BUY/SELL + **`2.0%` Exit Fee on SELL**, periodic net rental credit |
| **REITs** | 3 | `REIT-001` (Office), `REIT-002` (Retail), `REIT-003` (Diversified) | Integer units, `0.1%` fee, **`0%` exit fee**, NAV derived from properties, periodic distribution |
| **Bonds** | 36 | `GOV-001`..`008` (incl. `GOV-007` FRB & `GOV-008` zero-coupon), `SDL-001`..`005`, `PSU-001`..`006`, `CORP-001`..`009`, `FIN-001`..`004` (incl. `FIN-004` callable AT1), `THEME-001`..`004` | `₹1,000` face, DCF pricing, `0.1%` fee, semi-annual coupons (`M6, M12...`), callable/maturity redemption |
| **Bond SIPs** | 4 | `SIP-001`..`SIP-004` (25% equal-weighted 4-bond baskets) | Min `₹2,000`, executes `TradingEngine` bond `BUY` legs (`BOND_SIP_BUY`), no portfolio duplication |
| **Fixed Deposits** | 3 Providers | `FD-NAT`, `FD-GRW`, `FD-SUM` (tenures `3M`, `6M`, `12M`, `24M`) | Min `₹5,000`, `0%` fee, quarterly compounding `P(1 + r/400)^(4t)`, premature penalty `1.00–1.50%` |
| **Forex** | 7 Pairs | 4 INR anchors (`USD/INR`, `EUR/INR`, `GBP/INR`, `JPY/INR`) + 3 derived crosses (`EUR/USD`, `GBP/USD`, `USD/JPY`) | Multi-currency `fxBalances`, `0.1%` INR-equivalent fee from INR cash, zero triangular arbitrage |
| **Money Market** | 15 | `TBR-001`..`003`, `CP-001`..`003`, `CD-001`..`003`, `CALL-001`..`003`, `REPO-001`..`003` | `DISCOUNTED` (T-Bill/CP) or `SIMPLE_INTEREST` (CD/Call/Repo), `365`-day basis, `0.1%` fee, term-locked to maturity |
| **Market Indices** | 2 | `Simulation NIFTY 50` (base `22,000.00`), `Simulation SENSEX` (base `72,500.00`) | Cap-weighted returns from 20 equities (`sum weights = 1.0000`) |

---

## 3. Current Prototype Audit

### 3.1 Architecture & Build Footprint
- **Compilation:** [build_bulletproof_app.cjs](file:///c:/meow/mehh/build_bulletproof_app.cjs) concatenates [css/terminal.css](file:///c:/meow/mehh/css/terminal.css) and **52 JavaScript files** in dependency order into a single self-contained [index.html](file:///c:/meow/mehh/index.html) (`53` `<script>` tags including Tailwind CDN config). Zero Node runtime dependencies (`package.json` has empty `dependencies`).
- **CDN Dependencies in `<head>`:** Tailwind CSS (`cdn.tailwindcss.com`), Google Fonts (`Inter`, `IBM Plex Mono`, `Material Symbols Outlined`), MapLibre GL JS `v4.7.1` (`unpkg.com`, `defer`), and Esri ArcGIS raster tile endpoints inside `maharashtra-map.js`.
- **Views & Navigation:** **25 `<section id="view-*">` views** toggled via inline `.active-view` CSS, driven by **13 unique `[data-view]` navigation targets** and hash routes (`#dashboard`, `#markets/<cat>`, `#stock/<ticker>`, `#compare/<A>/<B>`, `#glance`, `#commodity/<sym>`, `#property/<id>`, `#reit/<id>`, `#bond/<id>`, `#forex/<pair>`, `#money-market/<id>`, `#mutual-funds/<id>`, `#etf/<id>`, `#crypto/<sym>`, `#watchlist`, `#portfolio`, `#orders`, `#transactions`, `#news`, `#calendar`, `#notifications`, `#leaderboard`, `#simulation`, `#settings`, `#support`). `#trade` redirects to `#dashboard`.
- **Storage & Network Audit:** `grep`/`Select-String` across `js/*.js` and `build_bulletproof_app.cjs` confirms **zero calls** to `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `localStorage`, `sessionStorage`, or `indexedDB`. [server.cjs](file:///c:/meow/mehh/server.cjs) is strictly a static file server.

### 3.2 Classification Key
Every existing feature is audited below using the required 8-tier taxonomy:
1. **Fully implemented in frontend** (complete client feature; requires zero backend beyond optional telemetry).
2. **Functional using local state only** (working JS engine/UI; state lost on refresh; single-browser scope).
3. **Functional using mock or hardcoded data** (UI/math runs over fabricated or hardcoded datasets/peers).
4. **Partially implemented** (some workflows work, while key controls, charts, or edge checks are incomplete/broken).
5. **UI only with no functional logic** (presentational markup or toast-only widgets).
6. **Requires backend implementation** (system capability does not exist in codebase).
7. **Requires backend integration and frontend changes** (client logic must move server-side and UI refactored to consume APIs/WS).
8. **Requires additional clarification or design decision** (policy/product ambiguity identified in code).

### 3.3 Module-by-Module Audit Matrix

| Area / Feature | Current Source Files | Observed Implementation & Defects | Primary Classification | Backend Migration Classification |
|---|---|---|---|---|
| **App Shell, Theme Switcher & CRT Toggle** | `build_bulletproof_app.cjs`, `css/terminal.css` | Switches `theme-obsidian`/`matrix`/`amber` & `.enable-crt` in DOM. Defect: theme selector overwrites `document.body.className`, wiping base Tailwind classes and CRT toggle; zero persistence. | `4` Partially implemented | `7` Requires backend/storage + fix |
| **Header Profile Chip & Sidebar Badges** | `build_bulletproof_app.cjs`, `js/markets-ui.js` | `#header-portfolio-val/pnl`, `#header-market-pill`, `#sidebar-orders-count` update dynamically; however header `QUANT_07`, sidebar `#7` Leaderboard rank, and `Shock` badge are hardcoded HTML strings. | `4` Partially implemented | `7` Requires backend integration & frontend sync |
| **Command Palette (`Ctrl+K`)** | `js/app.js` | Searches 17 static page entries & 9 asset classes locally. Defects: `getAllMutualFunds()` is destructured but never searched; reads invalid `c.tierLabel`/`c.categoryTag`/`c.priceDecimals` on Crypto coins (`undefined`). | `4` Partially implemented | `7` Fix field mapping + back search via cached metadata/API |
| **Settings (DMA API Key, 2FA, Latency Ping)** | `build_bulletproof_app.cjs` (`#view-settings`) | Static `<input value="bs_live_994827...">`, static `12ms Optimal` label, non-interactive `Enabled` 2FA pill. | `5` UI only with no functional logic | `6` / `7` Repurpose or remove misleading mock credentials |
| **Support & Logs (Gateway Pings, Dispatch Ticket)** | `build_bulletproof_app.cjs` (`#view-support`) | 6 static gateway uptime cards, 4 static diagnostic timestamps, and ticket form whose submit button triggers a toast without reading inputs. | `5` UI only with no functional logic | `6` / `7` Implement backend ticket persistence & real health probes |
| **Dashboard (`#view-dashboard`)** | `js/dashboard-ui.js` | Live portfolio valuation & Top Holdings cards work against `MarketState`. **Defects:** Top ticker & 4th card show `'—'` for Forex (`currentPrice` omitted); Portfolio Value bar chart reads nonexistent `state.eventSchedule` & `snap.totalValue`/`cash` (repeats current values); `Total Assets` SVG ignores `perfRange` & hover tooltip always shows starting capital; Recent Transactions ignores `t.netCashChange`; Treasury hardcodes `QUANT_07` fallback. | `4` Partially implemented (`2` + `3`) | `7` Server snapshots/timeline + frontend bug fixes |
| **Markets Directory & Overview** | `js/markets-ui.js`, `js/market-data.js` | 12 directory rows, live breadth, `NIFTY50`/`SENSEX` cards. Header text still says `"EIGHT MARKET CATEGORIES"` while rendering 10 categories + 2 terminals. | `2` Local state only | `7` Authoritative market directory & live breadth feed |
| **Market at a Glance Terminal** | `js/market-glance-engine.js`, `js/market-glance-ui.js` | 175-asset unified heatmap, customizable Pulse Strip (14 options), 6 sub-views, observed window volatility/breadth. **Approximations:** Sector sparklines & asset-class sparklines synthesize proxy series; Risk Appetite falls back to `0.4`; Activity Timeline uses `lastTickAt` for movers. | `2` Local state only | `7` Server-computed aggregated snapshots & candles |
| **Equity Market & Stock Detail (7 Tabs)** | `js/markets-ui.js`, `js/stock-detail-ui.js`, `js/technicals-engine.js` | 20 stocks, live screener, `StockMarketChart`, `TechnicalsEngine`, peer comparison, Trade drawer & modal. **Scope:** Corporate fundamentals (`Revenue`, `EPS`, `P/E`, `ROE`, `Dividends`) explicitly render `"Not available in simulation"`. | `2` Local state only | `7` Server order routing, market data & candle history |
| **Stock Comparison (9 Tabs)** | `js/stock-compare-ui.js`, `js/stock-research-data.js` | SVG dual chart, rolling windows, risk scatter, Pearson correlation `ρ`, static educational profiles. **Defect:** Line 791 reads `prof.riskClass` instead of `riskClassification` (`undefined`). Saved pairs do not persist. | `2` Local state + `3` static profile metadata | `7` Persist saved pairs + server historical comparison data |
| **Stock Intelligence Graph** | `js/stock-intelligence-graph-ui.js`, `js/stock-network-data.js` | Interactive SVG network combining 45 static `ECOSYSTEM_LINKS` (`Simulation Network`) with live `MarketState` peers, indices, ETF weights, and news exposure. | `2` Local state + `3` static relationship graph | `7` Serve graph metadata from catalog + live server exposure |
| **Crypto Spot Desk & 3-Col Terminal** | `js/crypto-data.js`, `js/crypto-engine.js`, `js/crypto-ui.js` | 10 INR pairs, 6-tab terminal, `CryptoTerminalChart`. **Defects:** Order book & depth are PRNG-synthetic (`CryptoEngine.getOrderBook`); submits trade directly **without confirmation modal**; submit button not HTML-disabled when invalid/frozen; `.toFixed(2)` limit precision; tick #1 starts with 1 candle (`EVENT_OPEN`). | `4` (`2` trades + `3` synthetic book) | `7` Server book/liquidity model, confirm flow & ACID execution |
| **Commodities Market & Detail** | `js/commodities-ui.js`, `js/market-simulation.js` | 6 correlated commodities, unit pricing (`0.01`), `MARKET`/`LIMIT` drawer + modal. **Quirk:** Shared `_sharedTradeFormState` leaks `quantity`/`side`/`orderType` across detail pages. | `2` Local state only | `7` Server correlated ticks & atomic execution |
| **Real Estate (36 Properties + 3 REITs)** | `js/real-estate-data.js`, `js/real-estate-ui.js`, `js/maharashtra-map.js`, `js/maharashtra-geo.js` | 36 Maharashtra properties (`0.1%` + `2%` sell exit fee), 3 REITs (`0%` exit fee, property-derived NAV), MapLibre GL + Esri tiles + offline GeoJSON SVG fallback (click markers/clusters work; fallback SVG drag-pan unbound). Rental/distributions credit every 2 ticks (`idempotent` in-mem map). | `2` Local state only | `7` Server rent/distribution scheduler, supply lock & map persistence |
| **Fixed Income (36 Bonds, 4 SIPs, 3 FDs)** | `js/fixed-income-math.js`, `js/fixed-income-engine.js`, `js/fixed-income-ui.js` | DCF pricing, YTM Newton-Raphson solver, duration/convexity, coupons, SIPs, quarterly FDs, premature penalties. **Defects:** `FIN-004` opening price uses 10y maturity while runtime uses 5y call; defaulted bonds not blocked in `TradingEngine`; SIP batch legs lack all-or-nothing rollback; `createBondSip` doesn't check market status. | `2` Local state only | `7` Server yield curve, coupon/maturity scheduler & atomic SIPs |
| **Mutual Funds (18 Funds)** | `js/mutual-funds-data.js`, `js/mutual-funds-engine.js`, `js/mutual-funds-ui.js` | Dynamic underlying NAVs, pro-rated expense ratios, 15-min dealing windows, Lumpsum/SIP calculator. **Defects:** Chart broken (`mountMfChart` passes DOM node + calls nonexistent `.setData`); dead `renderMfInfoTab`; missing `expense-asc` option; `exitLoad` hidden in UI/modal; `processDealingWindows` ignores `marketStatus` once queued; calculator hides negative net returns. | `4` Partially implemented (`2`) | `7` Fix UI chart + server dealing window queue |
| **ETFs (24 Baskets)** | `js/etf-data.js`, `js/etf-engine.js`, `js/etf-ui.js` | 24 basket ETFs, live NAV + prem/disc tracking, 4-tab detail UI. **Defects:** Chart broken (`mountEtfChart` passes DOM node + calls `.setData`); `expenseRatioPct` never deducted from NAV; depth/12bps spread hardcoded synthetic; `1H/3H/6H` map to `15M/30M/1H`; no LIMIT form UI; `TradingEngine` falls back to Equity branch; `CORPAAA-SIM`/`SDL5Y-SIM` basket labels differ slightly from holdings. | `4` Partially implemented (`2` + `3`) | `7` Server NAV/premium engine, fix chart & explicit ETF trade rules |
| **Forex (7 Pairs / 5 Currencies)** | `js/forex-data.js`, `js/forex-engine.js`, `js/forex-ui.js` | 4 INR anchors + 3 derived crosses, multi-currency `fxBalances`. **Defects:** `minQty` (`1`/`100`) ignored by `TradingEngine` (`0.01`); `bidPrice`/`askPrice`/`forexSpreadMultiplier` ignored on execution (fills at mid `currentPrice`); `pair.frozen` ignored in `runForexTick`; `CAL-*` + `ECAL-*` schema merge renders 22 events under `"12 Scheduled Events"`. | `4` Partially implemented (`2`) | `7` Decide spread fill policy (`#8`), enforce `minQty` & server FX rates |
| **Money Market (15 Instruments)** | `js/money-market-data.js`, `js/money-market-engine.js`, `js/money-market-ui.js` | `DISCOUNTED` (T-Bills/CP) & `SIMPLE_INTEREST` (CD/Call/Repo) 365-day math, calculator, maturity calendar. **Defects:** Chart broken (`mountMmChart` passes DOM node + calls `.setData`); unused `delayedMaturityMonths` property. | `4` Partially implemented (`2`) | `7` Fix UI chart + server ACID placement & maturity settlement |
| **TradingEngine & Order Confirm Modal** | `js/trading-engine.js`, `js/markets-ui.js`, `build_bulletproof_app.cjs` | Shared validation, reserve tracking, weighted avg cost, FIFO/avg P&L, LIMIT matcher. **Defects:** Modal title hardcoded `CONFIRM EQUITY ORDER`; LIMIT orders fill at `inst.currentPrice` instead of `limitPrice`; Equity `avgBuyPrice` excludes fee while FX `!isCross` includes fee; `resetState()` omits `orderSeq`/`txnSeq`; `cancelOrder` leaves `reservedQuoteAmount`. | `4` (`2` in-memory matching) | `7` Authoritative Postgres ACID trading engine + `8` fill rule clarification |
| **Portfolio & Watchlist** | `js/portfolio-engine.js`, `js/portfolio-ui.js`, `js/markets-ui.js` | Accurate multi-asset valuation without double-counting, SVG donut, 11 breakdown tables. **Defects:** Unused search/sort UI state keys; `ACTIVITY` market select lacks `PROPERTY`/`REIT`; CSV export dumps unfiltered history; Watchlist `Note` is read-only (`no writer`), Price Alerts non-existent. | `4` (`2` + missing note/alert CRUD) | `7` Server portfolio read API, persisted watchlists & alert rules |
| **Orders & Transactions Ledger** | `js/markets-ui.js`, `js/transactions-ui.js` | Full filtering/search/modal inspection (`Orders` & `Transactions`). **Defects:** `exportFilteredTransactionsCSV()` exports all rows instead of filtered rows; input loses focus on typing; 50/60-row hard truncation without pagination. | `4` (`2` local ledger) | `7` Paginated server ledger, true filtered CSV export |
| **News & Market Intelligence** | `js/news-intelligence-ui.js`, `js/market-data.js` | 5-tab terminal UI, bookmarks/read tracking. **Defects:** Tick 4 collision (`NEWS-SIM-02` vs `NEWS-RE-SIM-01`) drops RE news; `impact` tab hardcodes `0` for MM/MF/ETF; sentiment ignores news; Situation Room marks most news unplotted `'Global'`; zero persistence. | `4` (`2` + `3` static map) | `7` Server news CMS, impact metrics & read/bookmark persistence |
| **Economic Calendar** | `js/economic-calendar-engine.js`, `js/economic-calendar-ui.js` | Daily/Weekly/Agenda views, search/filters. **Defects:** `CAL-*` + `ECAL-*` merge bug mislabels EUR/GBP/JPY as `IN`/`🇮🇳` and mixes 12h/24h sorting; events never auto-release when clock passes `simMonth`; hardcoded date `'2026-12-08'`; no Admin CRUD UI. | `4` (`3` static seeds + `2` clock drift) | `7` Unified backend calendar entity & Admin CRUD + scheduled release |
| **Notifications** | `js/notifications-engine.js`, `js/notifications-ui.js` | Rich dropdown & full history view markup exist. **Critical Defect:** Engine subscribes to nonexistent `global.MarketEngine`, reads wrong fields (`symbol`/`qty`/`market`), has **zero callers**, no settings UI for `DEFAULT_PREFERENCES`, and interpolates `title`/`description` unescaped. | `5` UI only / unwired engine | `6` / `7` Backend notification service, DB store, WS delivery & XSS fix |
| **Leaderboard & Event Rules** | `js/portfolio-engine.js`, `js/markets-ui.js`, `build_bulletproof_app.cjs` | 50-row leaderboard table & static rules view. **Mock:** Peers are 49 synthetic bots driven by `NIFTY50.pctChange`; ties force user `#1`; sidebar badge hardcodes `#7`; Rules KPIs/rulebook are static HTML. | `3` Functional using mock bots (`5` static rules) | `6` / `7` Real multi-team backend ranking engine + configurable rules |
| **Admin Control & Scenario Hooks** | `js/event-compat.js` (`BlackSwanMarket`) | 31 client-side console APIs (`updateMarketPrices`, `setMarketStatus`, shocks, clock speed, freeze/delay). Zero web UI, zero authentication, zero server broadcast or persistence. | `2` / `4` Console-only JS API | `6` Full authenticated Admin Console + backend Scenario Engine |
| **Verification Scripts** | `check_script_syntax.cjs`, `verify_view_ids.cjs`, `test_runtime_sandbox.cjs` | Verify syntax, 13 `data-view` IDs, and boot of `#dashboard` only. **Gaps:** `check_script_syntax.cjs` never exits non-zero; 24/25 views never tested; zero trading/accounting unit or concurrency tests. | `4` Partial smoke verification | `7` Expand into unit, API integration, Playwright E2E & load suites |

---

## 4. Current vs Required Functionality

| Domain | What Currently Works (Client-Only Prototype) | What Is Required for Production Event Platform |
|---|---|---|
| **Identity & Session** | Single hardcoded local session (`TEAM-01` / `QUANT_07`). Zero login or access barriers. | Authenticated team-member & admin sessions, RBAC enforcement on every endpoint and WebSocket room, zero client spoofing of `teamId` or `role`. |
| **Team Collaboration** | Single browser tab state; teammates cannot see each other's trades. | Multiple logged-in participants per team sharing one PostgreSQL cash balance, holding ledger, open orders, FD/SIP/MM positions, and watchlist, with individual `placedByUserId` audit trails. |
| **Persistence** | None. Reloading browser wipes all trades, P&L, news read flags, and clock. | PostgreSQL ACID storage for all financial ledgers, orders, candles, scenario states, news, calendar events, and user preferences (`Theme`, `CRT`, `NotificationPreferences`). |
| **Trading & Pricing Authority** | Client `TradingEngine` executes fills against client `Math.random()` prices; `BlackSwanMarket` is exposed on `window`. | Server-only pricing, validation, reservation, execution, fee calculation, cost-basis tracking, and P&L calculation. Client submits order intents with idempotency keys and renders server-confirmed state. |
| **Market Ticks & Clock** | Each browser runs its own uncoordinated 2-min `setInterval` and `simClock`. | Authoritative server simulation clock + Redis/BullMQ scheduler emitting synchronized ticks, candle bars, coupon/rental/maturity payouts, MF dealing windows, and countdown timestamps across all clients. |
| **Black Swan Scenarios** | Scheduled news triggers ticks in `market-data.js` (with tick 4 collision); shocks run manually via browser console. | Server-side Admin Scenario Studio supporting multi-stage scenario definitions, isolated storage (never leaked in participant payloads until activated), atomic shock application, and immutable audit history. |
| **Leaderboard** | Compares user against 49 deterministic bot teams generated from NIFTY movements. | Authoritative backend ranking across real competing teams (optional sandbox/practice bots toggleable by Admin), deterministic tie-breaker rules, and periodic/on-fill snapshot history. |
| **Notifications & Alerts** | Engine dead (`MarketEngine` missing); zero triggers active; no UI for alert rules. | Server event-driven notification pipeline (fills, rejections, coupons, maturities, margin/exposure thresholds, news, calendar releases, Admin broadcasts) + persisted Watchlist Price Alerts. |
| **Verification** | Smoke script checks `#dashboard` boot only. | Automated financial math unit tests, transactional concurrency race tests, Playwright multi-browser E2E flows, and pre-event rehearsal scripts. |

---

## 5. System Architecture

### 5.1 Recommended Technology Stack (Sized for 50–100 Concurrent Users)
Given the event scale (50–100 active browser connections across 10–20 teams, single-day deployment, and existing zero-bundler Vanilla ES JS frontend), **microservices or distributed event buses (Kafka/Kubernetes) would add operational fragility without benefit**.

- **Recommended Backend:** **Node.js 20+ LTS + TypeScript + Fastify** (Modular Monolith). Reuses JSON/JavaScript fluency across the team, enables clean migration/validation of existing math formulas (`FixedIncomeMath`, `MoneyMarketEngine`, `ForexEngine`, `TechnicalsEngine`) into strict server domain services with **`decimal.js`** (`ROUND_HALF_UP`).
- **Database:** **PostgreSQL 16** (single primary instance with automated snapshots) accessed via **Prisma ORM + raw SQL `SELECT ... FOR UPDATE`** inside `$transaction` blocks for ledger/inventory locking.
- **Realtime & Caching / Scheduling:** **Redis 7** backing **Socket.IO** rooms + **BullMQ** deterministic repeatable jobs / delayed dealing-window / scenario triggers + sliding-window API rate limits.
- **Validation & Observability:** **Zod** request/response schema validation, **Pino** structured JSON logs, Prometheus `/metrics` or lightweight health/admin diagnostics dashboard.
- **Frontend Delivery:** Existing Vanilla JS SPA refactored to keep all visual layouts/components while replacing local engines with `src/services/*` / `js/services/*` API + Socket.IO adapters (retaining [build_bulletproof_app.cjs](file:///c:/meow/mehh/build_bulletproof_app.cjs) or serving modular assets behind Caddy/Nginx TLS or Vercel + Render/Fly/VPS). Admin Console hosted either under a protected `/admin` SPA route (excluded from participant bundles/APIs unless authenticated) or separate static bundle talking to `/api/v1/admin/*`.

*Meaningful Alternative:* **FastAPI (Python) + PostgreSQL + Redis** is a viable alternative if organizers prefer Python for financial modeling, though Node.js + TypeScript eliminates cross-language drift when porting the existing 15+ JS financial engines (`fixed-income-math.js`, `portfolio-engine.js`, etc.).

### 5.2 Component Responsibilities & System Topology

```mermaid
flowchart TB
  subgraph Client["Participant & Admin Browsers"]
    PUI["Participant SPA (25 Views, Shared UI Components)"]
    AUI["Admin Studio (Separate Route / App)"]
    SVC["Frontend Service Layer (ApiClient, QueryCache, SocketManager)"]
    PUI --> SVC
    AUI --> SVC
  end

  subgraph Edge["TLS Reverse Proxy (Nginx / Caddy)"]
    GW["HTTPS / WSS Termination + Static SPA"]
  end

  subgraph Backend["Black Swan Modular Monolith (Node.js + TypeScript + Fastify)"]
    API["REST API Layer (Auth, Markets, Trading, Portfolio, Watchlist, Admin)"]
    WS["Realtime Gateway (Socket.IO Rooms: event, team, user, admin)"]
    TRD["Trading & Accounting Engine (Validation, Locking, Fee, Cost Basis, Ledger)"]
    SIM["Market Simulation & PRNG Engine (10 Asset Classes, Indices, NAVs, Cross-Rates)"]
    CLK["Simulation Clock & Scheduler (BullMQ: Ticks, Coupons, Maturities, SIPs, MF Windows)"]
    SCN["Black Swan Scenario Engine (Staging, Triggers, Multi-Asset Shocks, Recovery)"]
    COM["Comms & Competition Service (News, Calendar, Notifications, Leaderboard)"]
    AUD["Audit & Reconciliation Worker"]
  end

  subgraph Store["Authoritative Data Plane"]
    PG[("PostgreSQL 16 (ACID Ledger, Prices, Orders, Scenarios, Audits)")]
    RD[("Redis 7 (Tick Queues, Hot Market Snapshot Cache, Rate Limits, Pub/Sub)")]
  end

  SVC <-->|"HTTPS REST + WSS"| GW
  GW <--> API
  GW <--> WS
  API --> TRD
  API --> COM
  API --> SCN
  CLK --> SIM
  CLK --> TRD
  CLK --> COM
  SCN --> SIM
  SCN --> COM
  TRD --> PG
  SIM --> PG
  SIM --> RD
  COM --> PG
  AUD --> PG
  TRD -->|"Domain Events"| WS
  SIM -->|"Tick Batch / Status"| WS
  COM -->|"News / Alerts / Ranks"| WS
```

### 5.3 Strict Source-of-Truth Boundaries
- **Frontend MUST NOT calculate or invent:** execution prices, fees, available/reserved cash, portfolio valuation, P&L, tax/exit fees, rankings, candle bars, or scenario countdowns. Client-side preview calculations (e.g., showing estimated fee before confirmation) are strictly advisory previews and may be replaced by `/api/v1/trading/preview`.
- **Backend API + Engines MUST own:** cash debits/credits, order matching/rejection, market tick progression, simulated month progression, coupon/rent/maturity scheduling, scenario effect resolution, and visibility gating of unreleased scenarios/calendar actuals.

---

## 6. Roles and Permissions

### 6.1 Role Architecture Decision
- **`Team Member` is modeled as a `PARTICIPANT` with a required `team_memberships` assignment (NOT a separate system role):** A competition participant always acts on behalf of one assigned `team_id` in a `simulation_session_id`. Supporting team-level roles inside `team_memberships` (`CAPTAIN` | `MEMBER`, informational or optional view/limit metadata—by default all members have equal trading rights) avoids duplicating RBAC across two user roles while preserving per-user accountability (`placed_by_user_id` on orders/transactions).
- **`ADMIN` vs `SUPER_ADMIN` (`System Operator`) Separation:** Necessary for live event integrity. An **Admin** operates the live competition (pause/resume clock, publish news, trigger approved scenarios, update calendar, monitor teams). A **Super Admin / System Operator** controls destructive or foundational actions: creating/resetting simulation sessions, mutating starting capital or fee rates pre-start, forcing manual ledger adjustments/reconciliations, creating/disabling Admin accounts, and rotating secrets.

### 6.2 RBAC Matrix (Enforced Server-Side via Middleware + Policy Guards)

| Capability | Unauth | `PARTICIPANT` (Assigned Team) | `ADMIN` | `SUPER_ADMIN` |
|---|:---:|:---:|:---:|:---:|
| Login / Logout / Refresh Token | Allow | Allow | Allow | Allow |
| View Active Markets, Quotes, Published News, Released/Public Calendar | Deny | Allow | Allow | Allow |
| View Own Team Portfolio, Cash, Holdings, Orders, Ledger | Deny | Allow (Own `team_id` ONLY) | Allow (All teams) | Allow (All teams) |
| View Other Teams' Private Portfolio / Open Orders / Ledger | Deny | **Deny (403)** | Allow (Monitor) | Allow (Monitor) |
| Place / Cancel Orders, Create FD/SIP/MM/MF Orders | Deny | Allow (Own `team_id`, respects `OPEN` status) | **Deny** (Admins don't trade) | **Deny** |
| Manage Watchlist Notes & Personal Price Alerts | Deny | Allow (Team/User scope) | Allow (Read) | Allow (Read) |
| Manage Notifications & Preferences (`Theme`, `CRT`, `Alert Flags`) | Deny | Allow (Own user) | Allow | Allow |
| Publish News, Manage Economic Calendar Events | Deny | **Deny (403)** | Allow | Allow |
| View Unpublished / Staged Scenarios, Draft News, Confidential Triggers | Deny | **Deny (403 & Zero API leakage)** | Allow | Allow |
| Start / Pause / Resume Simulation, Change Market Status, Trigger Scenario | Deny | **Deny (403)** | Allow (Requires Confirm) | Allow (Requires Confirm) |
| Freeze/Unfreeze Asset, Default Bond/MM, Adjust Yield Curve / FX Multiplier | Deny | **Deny (403)** | Allow | Allow |
| Configure Initial Capital / Fee Rates / Teams / Users / Reset Simulation | Deny | **Deny (403)** | Deny | Allow (Pre-start / Confirm) |
| Manual Ledger Adjustment / Reconciliation Replay / View Audit Logs | Deny | **Deny (403)** | Read Audit Logs | Full Allow (Dual-Confirm) |

---

## 7. Database Design

### 7.1 Relational Design Principles (PostgreSQL 16)
1. **No Duplicate Authoritative Balances:** `team_accounts.available_cash` and `team_accounts.reserved_cash` are updated strictly within the same PostgreSQL `SERIALIZABLE` or row-locked (`SELECT ... FOR UPDATE`) transaction that appends an immutable `cash_ledger_entries` row. Every cached dashboard/leaderboard total reconciles deterministically from `team_accounts` + `portfolio_holdings` + `fixed_deposits` + `money_market_positions` + `currency_balances` + active `market_prices`.
2. **Instrument Master vs Market State vs Historical Data:** Static catalog fields (`instruments`, `instrument_metadata`, `etf_constituents`, `fund_allocations`) are separated cleanly from volatile live state (`market_prices`, `instrument_market_states`) and append-only historical time series (`price_snapshots`, `historical_candles`).
3. **Money & Precision:** Monetary INR values use `NUMERIC(18, 2)` or `NUMERIC(20, 4)` (sub-paisa intermediate basis/rates); FX rates, units, and NAVs use `NUMERIC(18, 6)` or `NUMERIC(18, 8)`.

### 7.2 Entity-Relationship Overview

```mermaid
erDiagram
  SIMULATION_SESSIONS ||--o{ TEAMS : "hosts"
  SIMULATION_SESSIONS ||--|| SIMULATION_CLOCKS : "tracks"
  SIMULATION_SESSIONS ||--|| MARKET_STATUS_STATES : "records"
  SIMULATION_SESSIONS ||--o{ SCENARIO_DEFINITIONS : "configures"
  USERS ||--o{ TEAM_MEMBERSHIPS : "belongs"
  TEAMS ||--o{ TEAM_MEMBERSHIPS : "has"
  TEAMS ||--|| TEAM_ACCOUNTS : "owns"
  TEAMS ||--o{ CURRENCY_BALANCES : "holds fx"
  TEAMS ||--o{ PORTFOLIO_HOLDINGS : "holds"
  TEAMS ||--o{ ORDERS : "places"
  TEAMS ||--o{ FIXED_DEPOSITS : "books"
  TEAMS ||--o{ BOND_SIP_SUBSCRIPTIONS : "subscribes"
  TEAMS ||--o{ MONEY_MARKET_POSITIONS : "places"
  TEAMS ||--o{ MUTUAL_FUND_ORDERS : "queues"
  ORDERS ||--o{ EXECUTIONS : "fills"
  EXECUTIONS ||--|| TRANSACTIONS : "records"
  TRANSACTIONS ||--o{ CASH_LEDGER_ENTRIES : "posts"
  PORTFOLIO_HOLDINGS ||--o{ HOLDING_LOTS : "traces basis"
  MARKET_CATEGORIES ||--o{ INSTRUMENTS : "groups"
  INSTRUMENTS ||--|| INSTRUMENT_METADATA : "describes"
  INSTRUMENTS ||--|| MARKET_PRICES : "current quote"
  INSTRUMENTS ||--o{ HISTORICAL_CANDLES : "OHLCV"
  SCENARIO_DEFINITIONS ||--o{ SCENARIO_EFFECTS : "defines"
  SCENARIO_DEFINITIONS ||--o{ SCENARIO_EXECUTIONS : "runs"
```

### 7.3 Complete Entity Catalogue

#### A. Identity, Teams & Sessions

| Entity | Purpose | PK | Key Attributes | Foreign Keys & Unique Constraints | Indexes | Retention & Mutability | Owner Service |
|---|---|---|---|---|---|---|---|
| `users` | Login accounts (participants & staff) | `id` (`UUID`) | `email`, `username`, `password_hash`, `display_name`, `role` (`PARTICIPANT\|ADMIN\|SUPER_ADMIN`), `is_active`, `preferences_json` (theme, crt, notif prefs), `last_login_at` | `UNIQUE(email)`, `UNIQUE(username)` | `idx_users_role` | Retained post-event (archived); **Mutable** | Auth Service |
| `simulation_sessions` | Isolated competition instance | `id` (`UUID`) | `code`, `name`, `status` (`DRAFT\|ACTIVE\|PAUSED\|ENDED`), `initial_capital` (`1000000.00`), `default_fee_rate` (`0.001`), `property_exit_fee_rate` (`0.02`), `prng_seed`, `started_at`, `ended_at` | `UNIQUE(code)` | `idx_sessions_status` | Permanent; **Mutable** (`status`) | Admin / Sim Service |
| `simulation_configuration` | Tunable rules per session | `session_id` (`UUID`) | `tick_interval_ms` (`120000`), `normal_update_cap` (`0.0125`), `min_price` (`0.01`), `base_market_range_json`, `sector_range_json`, `random_range_json`, `mf_dealing_window_sim_months` (`0.5`), `leaderboard_mode`, `ticker_config_json` | FK `session_id -> simulation_sessions.id` | PK | Permanent; **Mutable** (`SUPER_ADMIN`) | Admin Service |
| `system_configuration` | Global platform settings & operational flags | `key` (`VARCHAR(64)`) | `value_json`, `description`, `updated_by`, `updated_at` | FK `updated_by -> users.id` | PK | Permanent; **Mutable** (`SUPER_ADMIN`) | Admin Service |
| `simulation_clocks` | Authoritative session clock & market tick counter | `session_id` (`UUID`) | `round_label`, `sim_round` (`INT`), `day_counter_label`, `current_sim_month` (`NUMERIC(12,6)`), `minutes_per_sim_month` (`INT`), `tick_count` (`INT`), `is_paused` (`BOOL`), `last_tick_at`, `next_tick_at`, `real_estate_period_count` | FK `session_id -> simulation_sessions.id` | PK | Permanent; **Mutable** (Clock Worker) | Clock Service |
| `teams` | Competing participant teams | `id` (`UUID`) | `session_id`, `team_code` (`TEAM-01`), `name` (`QUANT_07`), `is_synthetic_bot` (`BOOL`), `status` (`ACTIVE\|DISQUALIFIED`) | FK `session_id -> simulation_sessions.id`; `UNIQUE(session_id, team_code)` | `idx_teams_session` | Permanent; **Mutable** | Team Service |
| `team_memberships` | Links participants to teams | `id` (`UUID`) | `team_id`, `user_id`, `session_id`, `member_role` (`CAPTAIN\|MEMBER`), `joined_at` | FKs `team_id`, `user_id`, `session_id`; `UNIQUE(session_id, user_id)` | `idx_tm_team` | Permanent; **Mutable** (Pre-event) | Team Service |

#### B. Markets, Instruments & Historical Data

| Entity | Purpose | PK | Key Attributes | Foreign Keys & Unique Constraints | Indexes | Retention & Mutability | Owner Service |
|---|---|---|---|---|---|---|---|
| `market_categories` | Configurable directory of asset classes | `id` (`VARCHAR(32)`) | `display_name`, `icon`, `status_badge`, `display_order`, `is_enabled` | `UNIQUE(id)` | `idx_mcat_order` | Permanent; **Mutable** (`ADMIN`) | Market Service |
| `instruments` | Master catalog of all 175+ instruments + indices | `id` (`VARCHAR(32)`) | `category_id`, `symbol` (`RELIANCE`, `GOLD`, `USD/INR`, `GOV-001`, `ETF-EQ-01`, `BTC`...), `name`, `asset_type`, `sub_category`, `opening_price`, `decimals`, `min_order_qty`, `qty_step`, `available_supply`, `total_supply`, `is_tradable` | FK `category_id -> market_categories.id`; `UNIQUE(symbol, asset_type)` | `idx_inst_type`, `idx_inst_cat` | Master data; **Mutable** (`ADMIN`) | Market Service |
| `instrument_metadata` | Asset-class-specific static params & visual metadata | `instrument_id` (`VARCHAR(32)`) | `sector`, `issuer`, `issuer_profile`, `city`, `district`, `locality`, `lat`, `lng`, `credit_rating`, `coupon_rate`, `maturity_months`, `call_months`, `is_floating`, `floating_spread_bps`, `is_zero_coupon`, `is_perpetual`, `pricing_convention`, `maturity_days`, `expense_ratio_pct`, `aum_cr`, `exit_load_pct`, `risk_level`, `volatility_factor`, `beta_sensitivity`, `btc_correlation`, `nifty_weight`, `sensex_weight`, `logo_asset_path`, `metadata_json` (`drivers`, `highlights`, `ecosystem_links`) | FK `instrument_id -> instruments.id` | `idx_meta_sector` | Master data; **Mutable** (`ADMIN`) | Market Service |
| `etf_constituents` & `fund_allocations` | 100%-summing basket weights for ETFs & MFs | `id` (`BIGSERIAL`) | `parent_instrument_id`, `underlying_ref` (`RELIANCE`, `INDEX_NIFTY50`, `CASH_INR`, `INT_GLOBAL_EQ_SIM`), `asset_class_label`, `weight_pct` (`NUMERIC(7,4)`) | FK `parent_instrument_id -> instruments.id`; `UNIQUE(parent_instrument_id, underlying_ref)` | `idx_basket_parent` | Master data; **Mutable** (`ADMIN`) | Market Service |
| `market_status_states` | Current session & global desk restrictions | `session_id` (`UUID`) | `market_status` (`OPEN\|EMERGENCY_TRADING\|FROZEN\|CLOSED`), `status_reason`, `interest_rate_pct`, `yield_curve_json`, `forex_spread_multiplier`, `currency_factors_json`, `bond_settlement_delay`, `fd_withdrawal_restricted`, `mm_settlement_delay`, `mf_settlement_delay`, `crypto_liquidity_factor`, `updated_at` | FK `session_id -> simulation_sessions.id` | PK | Permanent; **Mutable** (Sim/Admin) | Market Service |
| `market_prices` | Authoritative live quote & per-instrument flags | `id` (`BIGSERIAL`) | `session_id`, `instrument_id`, `current_price`, `opening_price`, `previous_close`, `day_high`, `day_low`, `bid_price`, `ask_price`, `spread`, `derived_nav`, `premium_discount_pct`, `annual_yield_pct`, `ytm_pct`, `volume`, `frozen` (`BOOL`), `defaulted` (`BOOL`), `matured` (`BOOL`), `recovery_value`, `idiosyncratic_bps`, `next_coupon_sim_month`, `version` (`INT`), `updated_at` | FKs `session_id`, `instrument_id`; `UNIQUE(session_id, instrument_id)` | `idx_mp_session_inst` | Hot session state; **Mutable** (`MarketSim`) | Market Service |
| `price_snapshots` | Tick-level full market & portfolio telemetry archive | `id` (`BIGSERIAL`) | `session_id`, `tick_number`, `sim_month`, `instrument_id`, `price`, `nav`, `yield_pct`, `volume`, `abs_change`, `pct_change`, `prng_step_hash`, `recorded_at` | FKs `session_id`, `instrument_id`; `UNIQUE(session_id, tick_number, instrument_id)` | `idx_psnap_session_tick`, `idx_psnap_inst_time` | Append-only audit/replay (`>=30 days`); **Append-only** | Market Service |
| `historical_candles` | Persisted OHLCV bars for charts & technicals | `id` (`BIGSERIAL`) | `session_id`, `instrument_id`, `timeframe` (`2M\|5M\|15M\|30M\|1H`), `bucket_start`, `open`, `high`, `low`, `close`, `volume`, `event_id` (`VARCHAR(64)`) | FKs `session_id`, `instrument_id`; `UNIQUE(session_id, instrument_id, timeframe, bucket_start)` | `idx_candle_lookup` | Permanent post-event; **Append-only / Upsert current open bucket** | Market Service |

#### C. Accounts, Orders, Executions & Ledgers

| Entity | Purpose | PK | Key Attributes | Foreign Keys & Unique Constraints | Indexes | Retention & Mutability | Owner Service |
|---|---|---|---|---|---|---|---|
| `team_accounts` | Single authoritative INR cash account per team | `team_id` (`UUID`) | `session_id`, `opening_cash`, `available_cash`, `reserved_cash`, `realized_pnl`, `cumulative_rental_income`, `cumulative_distributions`, `cumulative_coupons`, `realized_fd_interest`, `realized_mm_pnl`, `mf_realized_pnl`, `fx_realized_pnl`, `version`, `updated_at` | FKs `team_id -> teams.id`, `session_id -> simulation_sessions.id` | PK | Permanent; **Mutable** (`SELECT FOR UPDATE` only) | Accounting / Trading Engine |
| `currency_balances` | Multi-currency FX wallet balances & cost basis per team | `id` (`BIGSERIAL`) | `team_id`, `session_id`, `currency_code` (`USD\|EUR\|GBP\|JPY`), `balance` (`NUMERIC(18,4)`), `reserved_balance`, `cost_basis_inr`, `avg_acquisition_rate` (`NUMERIC(18,6)`), `realized_pnl_inr` | FKs `team_id`, `session_id`; `UNIQUE(team_id, currency_code)` | `idx_fxbal_team` | Permanent; **Mutable** (Row-locked) | Trading / FX Engine |
| `portfolio_holdings` | Aggregated team positions (Equity, ETF, MF, Bond, Commodity, RE, REIT, Crypto) | `id` (`BIGSERIAL`) | `team_id`, `session_id`, `instrument_id`, `asset_type`, `quantity` (`NUMERIC(18,4)`), `locked_quantity`, `avg_buy_price` (`NUMERIC(18,4)`), `cost_basis` (`NUMERIC(18,2)`), `realized_pnl`, `updated_at` | FKs `team_id`, `session_id`, `instrument_id`; `UNIQUE(team_id, instrument_id)` | `idx_hold_team` | Permanent; **Mutable** (Row-locked) | Trading Engine |
| `holding_lots` | Tax/lot provenance & cost-basis attribution records | `id` (`UUID`) | `holding_id`, `team_id`, `instrument_id`, `execution_id`, `original_qty`, `remaining_qty`, `unit_price`, `fee_allocated`, `cost_basis_per_unit`, `acquired_sim_month`, `created_at` | FKs `holding_id`, `team_id`, `instrument_id`, `execution_id` | `idx_lots_holding` | Audit ledger; **Mutable remaining_qty / Append per buy** | Trading Engine |
| `orders` | All participant order intents & reservation state | `id` (`UUID`) | `client_order_ref` (`ORD-1001`), `idempotency_key`, `session_id`, `team_id`, `placed_by_user_id`, `instrument_id`, `asset_type`, `side` (`BUY\|SELL\|SUBSCRIBE\|REDEEM`), `order_type` (`MARKET\|LIMIT\|NAV_WINDOW\|SIP_AUTO`), `requested_qty`, `filled_qty`, `limit_price`, `reserved_cash_inr`, `reserved_currency_code`, `reserved_currency_amt`, `applicable_sim_month`, `status` (`PENDING\|OPEN\|PARTIALLY_FILLED\|FILLED\|CANCELLED\|REJECTED\|EXPIRED`), `rejection_reason`, `created_at`, `updated_at` | FKs `session_id`, `team_id`, `placed_by_user_id`, `instrument_id`; `UNIQUE(team_id, idempotency_key)` | `idx_ord_team_status`, `idx_ord_open_match` | Permanent; **Mutable status** | Trading Engine |
| `executions` / `trades` | Concrete match/fill records (allows future partial fills) | `id` (`UUID`) | `order_id`, `session_id`, `team_id`, `instrument_id`, `side`, `filled_qty`, `exec_price`, `gross_value_inr`, `tx_fee_inr`, `exit_fee_inr`, `net_settlement_inr`, `realized_pnl_inr`, `executed_sim_month`, `executed_at` | FKs `order_id`, `session_id`, `team_id`, `instrument_id` | `idx_exec_order`, `idx_exec_team_time` | Permanent; **Append-only** | Trading Engine |
| `transactions` | Participant-visible unified activity feed record | `id` (`UUID`) | `txn_ref` (`TXN-10001`), `session_id`, `team_id`, `user_id`, `order_id`, `execution_id`, `instrument_id`, `asset_type`, `txn_type` (`BUY\|SELL\|BOND_SIP_BUY\|PROPERTY_RENTAL_INCOME\|REIT_DISTRIBUTION\|BOND_COUPON\|BOND_MATURITY\|BOND_CALL_REDEMPTION\|FD_CREATE\|FD_MATURITY\|FD_PREMATURE_WITHDRAWAL\|MM_BUY\|MM_MATURITY\|MM_RECOVERY\|MF_BUY\|MF_REDEEM`), `quantity`, `price`, `gross_value`, `fee`, `exit_fee`, `net_cash_change`, `realized_pnl`, `cash_after`, `status` (`FILLED\|CREDITED`), `sim_month`, `occurred_at` | FKs `session_id`, `team_id`, `user_id`, `instrument_id`; `UNIQUE(session_id, txn_ref)` | `idx_txn_team_time`, `idx_txn_type` | Permanent; **Append-only** | Accounting Engine |
| `cash_ledger_entries` | Immutable double-entry-style cash trail proving every rupee of `team_accounts` | `id` (`BIGSERIAL`) | `team_id`, `session_id`, `transaction_id`, `entry_type` (`OPENING\|DEBIT_RESERVE\|RELEASE_RESERVE\|TRADE_DEBIT\|TRADE_CREDIT\|FEE\|EXIT_FEE\|INCOME\|COUPON\|MATURITY\|ADMIN_ADJUSTMENT`), `delta_available_cash`, `delta_reserved_cash`, `balance_after_available`, `balance_after_reserved`, `idempotency_key`, `created_at` | FKs `team_id`, `session_id`, `transaction_id`; `UNIQUE(team_id, idempotency_key)` | `idx_ledger_team_id` | Permanent; **Append-only** | Accounting Engine |

#### D. Domain Lifecycle Entities (FDs, Bond SIPs, Money Market & Income Schedules)

| Entity | Purpose | PK | Key Attributes | Foreign Keys & Unique Constraints | Indexes | Retention & Mutability | Owner Service |
|---|---|---|---|---|---|---|---|
| `fixed_deposits` | Team FD contracts & maturity state | `id` (`UUID`) | `fd_ref`, `team_id`, `session_id`, `provider_id` (`FD-NAT\|FD-GRW\|FD-SUM`), `provider_name`, `principal`, `annual_rate_pct`, `penalty_pct`, `tenure_months`, `start_sim_month`, `maturity_sim_month`, `estimated_maturity_amount`, `settled_amount`, `settled_interest`, `status` (`ACTIVE\|MATURED\|PREMATURE_WITHDRAWN`), `created_at` | FKs `team_id`, `session_id`, `created_by_user_id`; `UNIQUE(session_id, fd_ref)` | `idx_fd_due` | Permanent; **Mutable** (`status`) | Fixed Income Service |
| `bond_sip_subscriptions` | Recurring fixed-income investment schedules | `id` (`UUID`) | `sip_ref`, `team_id`, `session_id`, `plan_id` (`SIP-001`..`004`), `amount_per_instalment`, `frequency` (`MONTH\|ROUND`), `total_instalments`, `executed_instalments`, `next_due_sim_month`, `next_due_round`, `status` (`ACTIVE\|PAUSED\|COMPLETED\|CANCELLED`), `created_at` | FKs `team_id`, `session_id` | `idx_sip_due` | Permanent; **Mutable** | Fixed Income Service |
| `money_market_positions` | Term-locked T-Bill/CP/CD/Call/Repo placements | `id` (`UUID`) | `mm_ref`, `team_id`, `session_id`, `instrument_id`, `pricing_convention`, `purchase_price`, `face_value`, `fee_paid`, `annual_yield_pct`, `tenure_days`, `start_sim_month`, `maturity_sim_month`, `delayed_sim_months`, `expected_maturity_proceeds`, `settled_amount`, `defaulted`, `recovery_rate`, `status` (`ACTIVE\|MATURED\|DEFAULT_SETTLED`) | FKs `team_id`, `session_id`, `instrument_id` | `idx_mm_due` | Permanent; **Mutable** | Money Market Service |
| `scheduled_settlements` | Idempotency table preventing duplicate coupons/maturities/rentals across restarts | `id` (`BIGSERIAL`) | `session_id`, `settlement_key` (`CPN:GOV-001:M6`, `RE-P4`, `FD-01-MAT`), `settlement_type`, `sim_month`, `processed_at` | FK `session_id`; `UNIQUE(session_id, settlement_key)` | PK | Permanent; **Append-only** | Scheduler Service |

#### E. Watchlists, Alerts, News, Scenarios, Leaderboard & Audits

| Entity | Purpose | PK | Key Attributes | Foreign Keys & Unique Constraints | Indexes | Retention & Mutability | Owner Service |
|---|---|---|---|---|---|---|---|
| `watchlists` | Container supporting default & team/user watchlists | `id` (`UUID`) | `session_id`, `team_id`, `user_id`, `name`, `is_default` | FKs `session_id`, `team_id`, `user_id` | `idx_wl_team_user` | Permanent; **Mutable** | Watchlist Service |
| `watchlist_items` | Saved instruments, pins & notes | `id` (`BIGSERIAL`) | `watchlist_id`, `instrument_id`, `is_pinned` (`BOOL`), `note` (`VARCHAR(280)`), `sort_order`, `created_at` | FKs `watchlist_id`, `instrument_id`; `UNIQUE(watchlist_id, instrument_id)` | `idx_wli_wl` | Permanent; **Mutable** | Watchlist Service |
| `price_alerts` | Participant price/pct threshold triggers | `id` (`UUID`) | `session_id`, `team_id`, `user_id`, `instrument_id`, `condition` (`ABOVE\|BELOW\|PCT_MOVE_GE`), `threshold_value`, `status` (`ACTIVE\|TRIGGERED\|DISABLED`), `triggered_at` | FKs `session_id`, `team_id`, `user_id`, `instrument_id` | `idx_alerts_active` | Permanent; **Mutable** | Notification Service |
| `scenario_definitions` | Confidential Black Swan scenario blueprints | `id` (`UUID`) | `session_id`, `code`, `internal_name`, `description`, `category`, `trigger_type` (`MANUAL\|AT_TICK\|AT_SIM_MONTH`), `trigger_value`, `duration_ticks`, `status` (`DRAFT\|SCHEDULED\|ACTIVE\|PAUSED\|COMPLETED\|CANCELLED`), `is_confidential` (`BOOL`), `announcement_draft_json`, `created_by` | FKs `session_id`, `created_by` | `idx_scn_session` | Permanent; **Mutable** (`ADMIN`) | Scenario Engine |
| `scenario_effects` | Targeted shock rules per scenario | `id` (`BIGSERIAL`) | `scenario_id`, `target_scope` (`MARKET\|SECTOR\|INSTRUMENT\|YIELD_CURVE\|FX_SPREAD\|LIQUIDITY\|STATUS`), `target_key`, `price_shock_pct`, `volatility_multiplier`, `liquidity_multiplier`, `spread_shift_bps`, `recovery_curve_json`, `delay_ticks` | FK `scenario_id -> scenario_definitions.id` | `idx_scneff_scn` | Permanent; **Mutable** (`DRAFT/SCHEDULED`) | Scenario Engine |
| `scenario_executions` | Immutable execution record of applied shocks | `id` (`UUID`) | `scenario_id`, `session_id`, `idempotency_key`, `executed_by_user_id`, `started_tick`, `ended_tick`, `started_sim_month`, `applied_effects_snapshot_json`, `status`, `executed_at` | FKs `scenario_id`, `session_id`, `executed_by_user_id`; `UNIQUE(session_id, idempotency_key)` | `idx_scnexec_session` | Permanent; **Append-only** | Scenario Engine |
| `news_articles` & `announcements` | Participant news & admin banners | `id` (`UUID`) | `session_id`, `article_ref`, `headline`, `description`, `category`, `region`, `source`, `severity` (`CRITICAL\|HIGH\|MODERATE\|INFORMATIONAL`), `display_impact`, `affected_sectors_json`, `affected_instruments_json`, `affected_currencies_json`, `scenario_id` (nullable), `impact_applied` (`BOOL`), `is_published` (`BOOL`), `published_at`, `published_sim_month` | FKs `session_id`, `scenario_id` | `idx_news_pub` | Permanent; **Mutable (`impact_applied`, retraction)** | News Service |
| `news_user_states` | Read/bookmark tracking per user | `id` (`BIGSERIAL`) | `user_id`, `article_id`, `is_read`, `is_bookmarked`, `updated_at` | FKs `user_id`, `article_id`; `UNIQUE(user_id, article_id)` | `idx_nus_user` | Permanent; **Mutable** | News Service |
| `economic_calendar_events` | Unified scheduled macro events (`ECAL` + `CAL`) | `id` (`UUID`) | `session_id`, `event_ref`, `event_name`, `country_code`, `flag`, `currency_code`, `category`, `description`, `scheduled_date`, `scheduled_time_label`, `scheduled_sim_month`, `impact_level` (`LOW\|MEDIUM\|HIGH`), `previous_value`, `forecast_value`, `actual_value`, `unit`, `affected_markets_json`, `reaction_summary`, `status` (`SCHEDULED\|DELAYED\|RELEASED\|CANCELLED`), `is_visible_to_participants` (`BOOL`), `scenario_id` | FKs `session_id`, `scenario_id` | `idx_ecal_session` | Permanent; **Mutable** (`ADMIN`, releases once) | Calendar Service |
| `notifications` | Persisted multi-channel alert inbox | `id` (`UUID`) | `session_id`, `team_id` (nullable = broadcast), `user_id` (nullable = team/global), `category`, `priority` (`Critical\|Important\|Normal`), `title`, `description`, `destination_route`, `dedup_key`, `created_at` | FKs `session_id`, `team_id`, `user_id`; `UNIQUE(session_id, user_id, dedup_key)` | `idx_notif_user_time` | Permanent; **Append-only** (state in `notification_reads`) | Notification Service |
| `notification_reads` | Per-user read/archived flags for broadcasts & alerts | `id` (`BIGSERIAL`) | `notification_id`, `user_id`, `is_read`, `is_archived`, `read_at`, `archived_at` | FKs `notification_id`, `user_id`; `UNIQUE(notification_id, user_id)` | `idx_nr_user` | Permanent; **Mutable** | Notification Service |
| `leaderboard_snapshots` | Point-in-time rank history per tick | `id` (`BIGSERIAL`) | `session_id`, `tick_number`, `sim_month`, `team_id`, `rank`, `total_portfolio_value`, `cash_balance`, `invested_value`, `total_pnl`, `return_pct`, `win_rate_pct`, `trades_count`, `tier`, `captured_at` | FKs `session_id`, `team_id`; `UNIQUE(session_id, tick_number, team_id)` | `idx_lb_tick_rank` | Permanent; **Append-only** | Leaderboard Service |
| `admin_actions` & `audit_logs` | Tamper-evident audit log of all staff & security actions | `id` (`UUID`) | `session_id`, `actor_user_id`, `actor_role`, `action_type`, `target_type`, `target_id`, `reason`, `before_json`, `after_json`, `ip_address`, `user_agent`, `created_at` | FKs `session_id`, `actor_user_id` | `idx_audit_session_time` | Permanent; **Append-only (No UPDATE/DELETE grant)** | Audit Service |

---

## 8. Frontend-to-Backend Mapping

Every view container (`#view-*`), global chrome bar, modal, and Admin module is mapped below to its required backend contracts. *(P0 = Event Blocker, P1 = Core Experience, P2 = Polish / Ops.)*

### 8.1 Global App Chrome & Shared Modals

| Component | Route / DOM ID | Current Source & Behavior | Backend Service & Endpoints | DB Entities & WS Events | User Actions & Validations | UI States (Load / Err / Empty) | Expected Response Shape | Status / Priority |
|---|---|---|---|---|---|---|---|---|
| **Header Bar & Team Chrome** | `#header-portfolio-val`, `#header-portfolio-pnl`, `#header-market-pill`, `#sidebar-orders-count`, Profile (`QUANT_07`) | Hardcoded `QUANT_07`, `#7`; live numbers from local `PortfolioEngine` & `MarketState`. | Auth + Portfolio + Clock (`GET /api/v1/auth/me`, `/portfolio/summary`, `/clock`) | `teams`, `team_accounts`, `simulation_clocks`, `orders`; WS: `portfolio:updated`, `clock:updated`, `market:status` | View balance/status, click notification bell, toggle fullscreen | Skeleton on boot; `"Connecting..."` banner on WS loss | `{ team: { code, name, rank }, account: { totalValue, returnPct }, clock: {...}, openOrdersCount }` | Status `4` -> `7` **P0** |
| **Global Market Ticker** | `#live-ticker-marquee` | `MarketsUI.renderTickerMarquee()` pulls 9 groups from `MarketState`. | Market Stream + Portfolio (`GET /api/v1/markets/ticker`) | `market_prices`, `news_articles`, `team_accounts`, `simulation_clocks`; WS: `ticker:updated`, `market:tick` | Click item to jump to detail route (`#stock/...`, `#etf/...`, `#crypto/...`) | Keep previous tick on brief disconnect | `{ config: {...}, items: [{ group, symbol, price, pctChange, route }] }` | Status `2` -> `7` **P1** |
| **Order Confirm Modal** | `#order-confirm-modal` | Hardcodes header `"CONFIRM EQUITY ORDER"`; previews locally via `TradingEngine`. | Trading Preview & Execution (`POST /api/v1/trading/preview`, `POST /api/v1/orders`) | `market_prices`, `team_accounts`, `portfolio_holdings`, `orders`, `executions`, `transactions` | Review side, qty, fee, exit fee; click `CONFIRM` (disables button + sends `Idempotency-Key`) | Spinner `"Executing..."`; inline validation error (`INSUFFICIENT_CASH`, `MARKET_FROZEN`) | `{ orderId, status, executionPrice, fee, exitFee, netAmount, updatedAccount }` | Status `4` -> `7` **P0** |
| **Command Palette** | `#command-palette-modal` (`Ctrl+K`) | Searches cached 17 pages + 9 asset classes (omits Mutual Funds & Indices, breaks crypto labels). | Cached Markets Catalog (`GET /api/v1/instruments/catalog`) | `instruments`, `instrument_metadata` | Type query, select match to navigate | Instant local filter over synced catalog; `"No matching symbols"` | `{ items: [{ assetType, id, symbol, name, currentPrice, pctChange, tier }] }` | Status `4` -> `7` **P1** |

### 8.2 Participant Views (All 25 SPA Views)

| Page / Module | Route & DOM Root | Current Source & Functionality | Backend Service & Endpoints | DB Entities & WS Events | User Actions & Validations | Loading / Error / Empty States | Expected Response Summary | Status / Priority |
|---|---|---|---|---|---|---|---|---|
| **1. Dashboard** | `#dashboard` (`#view-dashboard`) | KPI showcase cards (Forex `—` bug), Allocation bars (schema bug), Total Assets SVG (ignores `perfRange`), Holdings, Recent Txns, Intel, Team Standing. | Portfolio, Market Data, News, Calendar, Leaderboard (`GET /api/v1/dashboard/bootstrap`) | `team_accounts`, `portfolio_holdings`, `leaderboard_snapshots`, `transactions`, `news_articles`, `economic_calendar_events`; WS: `market:tick`, `portfolio:updated`, `leaderboard:updated` | Switch `perfRange` (`1H/3H/6H/FULL`), hover chart, filter holdings/txns | Skeleton cards; empty states (`Cash 100%`, `No transactions yet`) | `{ summary, allocation, historySeries, showcase, recentTxns, calendarPreview, teamStanding }` | Status `4` -> `7` **P0** |
| **2. Markets Directory & Markets Overview** | `#markets` / `#markets/overview` (`#view-markets`) | 12 directory rows, 10 category cards (`EIGHT` copy bug), NIFTY/SENSEX cards, breadth, top 5 gainers/losers/active. | Market Service (`GET /api/v1/markets/overview`, `/markets/categories`) | `market_categories`, `market_prices`, `instruments`; WS: `market:tick`, `market:status` | Open category, inspect movers | Initial shimmer; retry button on 503; empty movers if flat | `{ categories: [...], indices: { NIFTY50, SENSEX }, breadth, movers: { gainers, losers, active }, latestNews }` | Status `2` -> `7` **P1** |
| **3. Market at a Glance Terminal** | `#glance` / `#markets/glance` (`#view-market-glance`) | 6 sub-views, 175-asset heatmap, 14-item Pulse Strip, Risk Gauge, volatility, breadth, executed txns. | Glance Analytics (`GET /api/v1/markets/glance?tf=1H&scope=ALL`) | `market_prices`, `historical_candles`, `transactions`, `news_articles`; WS: `market:tick`, `news:published` | Change timeframe (`1H/3H/6H/FULL`), switch tabs, search/sort board, toggle panel deck | Partial panel skeleton; fallback `"Insufficient window bars"` | `{ universe: 175, riskSentiment, pulse, sectors, breadth, spreadHistogram, activityTimeline }` | Status `2` -> `7` **P1** |
| **4. Equity Market Screener** | `#markets/equity` (`#view-markets`) | 20 stocks, search, sector pills (`9`), gainers/losers filter, price/change/vol sort. | Market Data (`GET /api/v1/instruments?category=EQUITY`) | `instruments`, `instrument_metadata`, `market_prices`; WS: `market:tick` | Filter sector, sort, click row to `#stock/<TICKER>` | Skeleton table; `"No stocks match filters"` | `{ indices, breadth, stocks: [{ symbol, name, sector, currentPrice, absChange, pctChange, volume, dayHigh, dayLow, marketCap }] }` | Status `2` -> `7` **P0** |
| **5. Stock Detail (7 Tabs)** | `#stock/<TICKER>` (`#view-stock-detail`) | Overview chart, Research, Technicals, Fundamentals (`Not available`), News & Events, Intelligence, My Position, Order drawer. | Market, Charts, Portfolio, Trading (`GET /api/v1/instruments/:symbol/detail`, `GET /candles`, `POST /orders`) | `instruments`, `historical_candles`, `portfolio_holdings`, `transactions`, `news_articles`; WS: `market:tick`, `order:updated` | Switch tabs, draw indicators (`MA/BB/RSI/MACD`), toggle watchlist, submit `MARKET`/`LIMIT` whole-share order | Chart spinner; `"Insufficient data (need N)"`; `"No trades for stock"` | `{ instrument, candles, holding, transactions, announcements, networkSummary }` | Status `2` -> `7` **P0** |
| **6. Stock Comparison (9 Tabs)** | `#compare/<A>/<B>` (`#view-stock-compare`) | Side-by-side SVG chart, rolling windows, profiles (`riskClass` bug), correlation, risk scatter, CSV export. | Market & Analytics (`GET /api/v1/analytics/compare?a=HDFCBANK&b=TCS&tf=FULL`, `PUT /api/v1/preferences`) | `instruments`, `historical_candles`, `users.preferences_json` | Select Stock A/B, swap, change mode, save pair | Chart skeleton; `"Need >=4 ticks for ρ"` | `{ stockA, stockB, seriesA, seriesB, rollingReturns, correlation, researchA, researchB }` | Status `4` -> `7` **P2** |
| **7. Stock Intelligence Graph** | `#stock/<T>/intelligence` (inside `#view-stock-detail`) | SVG 5-cluster relationship map + List mode + Event Exposure overlay. | Market Intelligence (`GET /api/v1/instruments/:symbol/network`) | `instrument_metadata`, `etf_constituents`, `market_prices`, `news_articles`; WS: `news:impact_applied` | Filter clusters, pan/zoom, click node to pivot | Loading node spinner; `"No ecosystem links"` | `{ center, nodes: [...], edges: [...], eventExposures }` | Status `2` -> `7` **P2** |
| **8. Commodities & Detail** | `#markets/commodities`, `#commodity/<SYM>` | 6 commodities, equal-weight indices, unit pricing (`0.01`), `StockMarketChart`, drivers, drawer. | Market, Charts, Trading (`GET /api/v1/instruments?category=COMMODITY`, `POST /api/v1/orders`) | `instruments`, `market_prices`, `historical_candles`, `portfolio_holdings`; WS: `market:tick` | Filter, sort, trade decimal qty (`>= 0.01`, 2 dp) | Error alert on < `0.01`; `"No trades yet"` | `{ categoryMetrics, instruments, detail: { instrument, candles, drivers, holding } }` | Status `2` -> `7` **P0** |
| **9. Real Estate (Map, Properties, REITs)** | `#markets/real-estate`, `#property/<ID>`, `#reit/<ID>` | 36 properties (MapLibre + SVG fallback), 2% sell exit fee, rent cycles; 3 REITs (0% exit fee, derived NAV). | Realty & Trading (`GET /api/v1/real-estate/overview`, `GET /properties/:id`, `GET /reits/:id`, `POST /orders`) | `instruments`, `market_prices`, `portfolio_holdings`, `transactions`; WS: `market:tick`, `settlement:credited` | Switch basemap, filter city/category, buy/sell integer sq.ft./units, inspect rent/dist history | Map tile fallback to SVG; error `"Exceeds available sq.ft."` | `{ index, properties, reits, rentHistory, distHistory }` | Status `2` -> `7` **P0** |
| **10. Fixed Income (Bonds, SIP, FD)** | `#markets/bonds`, `#bond/<ID>` | 36 DCF bonds, YTM/duration, coupons/maturities, 4 SIPs, 3 FD providers (compounding, penalty). | Fixed Income & Trading (`GET /api/v1/fixed-income/overview`, `POST /orders`, `POST /fixed-income/sips`, `POST /fixed-income/fds`, `POST /fds/:id/withdraw`) | `instruments`, `market_prices`, `fixed_deposits`, `bond_sip_subscriptions`, `transactions`; WS: `yield_curve:updated`, `settlement:credited` | Filter/sort bonds, trade bonds (`>=1`), start/pause/cancel SIP (`>=₹2,000`), book/withdraw FD (`>=₹5,000`) | Block trade on `FROZEN`/`DEFAULTED`/`MATURED`; inline `fdWithdrawalRestricted` alert | `{ yieldCurve, bonds, sipPlans, activeSips, fdProviders, fixedDeposits, couponHistory }` | Status `2` -> `7` **P0** |
| **11. Mutual Funds & Detail** | `#markets/mutual-funds`, `#mutual-funds/<ID>` | 18 NAV funds, 15-min queue, calculator, broken chart bug, hidden exitLoad. | MF Engine (`GET /api/v1/mutual-funds`, `POST /mutual-funds/orders`, `DELETE /mutual-funds/orders/:id`) | `instruments`, `etf_constituents`/`fund_allocations`, `mutual_fund_orders`/`orders`, `portfolio_holdings`; WS: `nav:updated`, `order:updated` | Subscribe INR (`>=1000`), Redeem units (`<= avail`), cancel `PENDING`, run calculator | Spinner while window pending; `"No MF orders submitted"` | `{ funds, holdings, pendingOrders, navHistory }` | Status `4` -> `7` **P0** |
| **12. ETF Marketplace & Detail** | `#markets/etfs`, `#etf/<ID>` | 24 ETFs, NAV + prem/disc, broken chart bug, synthetic depth, no expense deduction, no LIMIT UI. | ETF Engine & Trading (`GET /api/v1/etfs`, `GET /etfs/:id`, `POST /orders`) | `instruments`, `etf_constituents`, `market_prices`, `historical_candles`; WS: `etf:nav_updated`, `market:tick` | Filter category, inspect basket attribution, place integer `MARKET`/`LIMIT` order | Skeleton table; fallback `"Basket attribution empty"` | `{ etfs, detail: { etf, nav, premiumDiscountPct, basketAttribution, candles, holding } }` | Status `4` -> `7` **P0** |
| **13. Forex & Detail** | `#markets/forex`, `#forex/<PAIR>` | 7 pairs (`4` INR + `3` crosses), `fxBalances`, mid fills ignore spread & `minQty`, 22-row calendar collision. | FX & Trading (`GET /api/v1/forex`, `GET /forex/:pair`, `POST /orders`) | `instruments`, `currency_balances`, `market_prices`, `economic_calendar_events`; WS: `market:tick` | Convert INR <-> USD/EUR/GBP/JPY or cross pair; validate `minQty` + quote balance | Inline button `"Convert INR -> Quote"`; error on `forexSettlementDelay` | `{ fxIndex, strengths, pairs, walletBalances, calendar, fxNews }` | Status `4` -> `7` **P0** |
| **14. Money Market & Detail** | `#markets/money-market`, `#money-market/<ID>` | 15 short-term debt items (`DISCOUNTED` / `SIMPLE_INTEREST`), 365D calculator, broken chart bug. | MM Service (`GET /api/v1/money-market`, `POST /money-market/invest`) | `instruments`, `market_prices`, `money_market_positions`, `transactions`; WS: `settlement:credited` | Select Invest-Cost vs Face-Value mode, place term investment, inspect schedule | Block on `mmSettlementDelayActive` / `< minInvestment` / `< liquidity` | `{ instruments, positions, maturitiesCalendar, quotesHistory }` | Status `4` -> `7` **P0** |
| **15. Crypto Markets & Terminal** | `#markets/crypto`, `#crypto/<SYM>` | 10 spot INR pairs, 6-tab terminal, PRNG synthetic orderbook, fires without modal/disable guard. | Crypto & Trading (`GET /api/v1/crypto`, `GET /crypto/:sym/book`, `POST /orders`, `DELETE /orders/:id`) | `instruments`, `market_prices`, `orders`, `historical_candles`, `transactions`; WS: `market:tick`, `orderbook:updated` | Switch coin/interval/agg, click book row to set limit, place `MARKET`/`LIMIT` (`>= minOrderQty`) | Confirmation dialog (to add); `"No executed trades yet"` | `{ coins, detail: { coin, book, candles, openOrders, recentTrades, concentrationRisk } }` | Status `4` -> `7` **P0** |
| **15b. Market Indices** | `#markets/indices` (`#view-markets`) | Live weighted `Simulation NIFTY 50` & `Simulation SENSEX`, `IndexLineChart`, 20-stock weight table. | Market Index Service (`GET /api/v1/markets/indices`, `/instruments/:indexId/candles`) | `instruments`, `instrument_metadata`, `market_prices`, `historical_candles`; WS: `market:tick` | Inspect index series & constituent weights (`100%` sum) | Skeleton chart; fallback empty chart before ticks | `{ indices: [{ id, currentValue, baseValue, absChange, pctChange, direction, history }], constituents: [...] }` | Status `2` -> `7` **P1** |
| **16. Watchlist** | `#watchlist` (`#view-watchlist`) | Saved symbols, SVG sparklines, pin toggle; `Note` has no editor; Price Alerts don't exist. | Watchlist & Alerts (`GET /api/v1/watchlist`, `POST /watchlist/items`, `PATCH /watchlist/items/:sym`, `POST /alerts`) | `watchlists`, `watchlist_items`, `price_alerts`, `market_prices`; WS: `market:tick`, `alert:triggered` | Add/remove symbol, pin, edit note (`max 280` chars), create/toggle price alert | Empty state `"Add instruments from any market"`; toast confirmation | `{ watchlistId, items: [{ symbol, name, assetType, currentPrice, eventPct, isPinned, note, alerts }] }` | Status `4` -> `7` **P1** |
| **17. Portfolio (Investments, Positions, Activity)** | `#portfolio` (`#view-portfolio`) | Valuation, donut, allocation table, 11 holdings tables, consolidated activity, broken CSV filters. | Portfolio Service (`GET /api/v1/portfolio/summary`, `/positions`, `/activity`, `/export.csv`) | `team_accounts`, `portfolio_holdings`, `currency_balances`, `fixed_deposits`, `money_market_positions`, `transactions`; WS: `portfolio:updated` | Filter positions, switch timeline (`1H..FULL`), filter activity by member/market, download filtered CSV | Zero-invested `"Available Cash 100%"`; empty holdings message | `{ summary, history, allocation, positionsByMarket, activity: { rows, total } }` | Status `4` -> `7` **P0** |
| **18. Orders** | `#orders` (`#view-orders`) | Shows `OPEN`/`FILLED`/`CANCELLED` orders (`MutualFunds` separate); cancel button releases reserve. | Order Service (`GET /api/v1/orders?status=OPEN`, `DELETE /api/v1/orders/:id`) | `orders`, `team_accounts`, `portfolio_holdings`; WS: `order:updated` | Filter by status/asset, cancel active order (returns error if already filled in race) | Spinner on cancel; `"409 ORDER_ALREADY_FILLED"`; `"No open orders"` | `{ items: [...], total }` | Status `2` -> `7` **P0** |
| **19. Transactions Ledger** | `#transactions` (`#view-transactions`) | KPIs, filters, inspection modal; CSV ignores filters; capped at 50 rows; focus lost on search. | Ledger Service (`GET /api/v1/transactions`, `/transactions/:id`, `/transactions/export.csv`) | `transactions`, `executions`, `cash_ledger_entries`; WS: `transaction:created` | Search, filter market/type/P&L/date range, paginate, inspect audit detail, export CSV | Debounced search skeleton; `"No matching transactions"` | `{ summary, items, page, pageSize, total }` | Status `4` -> `7` **P1** |
| **20. News & Market Intelligence** | `#news` (`#view-news`) | 5 tabs, bookmarks/reads in memory; `impact` hardcodes `0` for MM/MF/ETF; tick 4 bug; unplotted Global. | News Service (`GET /api/v1/news`, `/news/impact`, `PUT /news/:id/state`) | `news_articles`, `news_user_states`, `market_prices`; WS: `news:published`, `news:impact_applied` | Filter category/severity/region/unread/bookmark, inspect reaction, bookmark | Empty breaking wire `"No priority developments"`; retry banner | `{ articles, sentiment, crossAssetImpact, bookmarks, readIds }` | Status `4` -> `7` **P1** |
| **21. Economic Calendar** | `#calendar` (`#view-calendar`) | Daily/Weekly/Agenda views; `CAL-*` vs `ECAL-*` merge bug; static date `'2026-12-08'`; no auto-release. | Calendar Service (`GET /api/v1/calendar`) | `economic_calendar_events`, `simulation_clocks`; WS: `calendar:updated`, `calendar:released` | Toggle view (`agenda/daily/weekly`), filter country/category/impact/status, inspect event modal | `"No events match filter"`; hide unreleased `actual_value` | `{ summary, categories, events: [...] }` | Status `4` -> `7` **P1** |
| **22. Notifications (Bell & Full Page)** | `#notifications` + header dropdown | Engine unwired (`MarketEngine` missing); zero triggers; unescaped XSS risk on `title`/`description`. | Notification Service (`GET /api/v1/notifications`, `PATCH /notifications/:id/read`, `POST /notifications/mark-all-read`, `PATCH /notifications/:id/archive`) | `notifications`, `notification_reads`; WS: `notification:created` | Open dropdown, filter All/Unread/Important/Category, mark read, archive, navigate | Bell badge `0` hidden; `"All caught up"` empty state | `{ unreadCount, items: [...], preferences }` | Status `5` -> `6`/`7` **P1** |
| **23. Leaderboard** | `#leaderboard` (`#view-leaderboard`) | 50 synthetic peer bots (`PEER_NAMES`); forces ties to user `#1`; sidebar badge hardcodes `#7`. | Leaderboard Service (`GET /api/v1/leaderboard`) | `leaderboard_snapshots`, `teams`, `team_accounts`; WS: `leaderboard:updated` | View rank cards & standings table, track gap to next rank | `"Rankings compute after first tick"`; highlight own team row | `{ yourTeam, leader, standings: [{ rank, teamCode, teamName, totalValue, returnPct, totalPnL, winRatePct, trades, tier }] }` | Status `3` -> `6`/`7` **P0** |
| **24. Event & Rules** | `#simulation` (`#view-simulation`) | Dynamic only on `#rules-market-status`, `#rules-round-info`, countdown; static rulebook/KPIs. | Session Config (`GET /api/v1/session/rules`) | `simulation_sessions`, `simulation_configuration`, `simulation_clocks`; WS: `market:status`, `clock:updated` | Read live session parameters & competition rules | Error fallback if session config unreachable | `{ session, clock, marketStatus, parameters, rulesMarkdown }` | Status `5` -> `7` **P2** |
| **25. Settings & Preferences** | `#settings` (`#view-settings`) | Theme + CRT don't persist (theme wipes CRT); DMA API key, 12ms latency, 2FA `"Enabled"` are inert fake UI. | Preferences & Session Auth (`GET/PATCH /api/v1/users/me/preferences`) | `users.preferences_json` | Switch theme, toggle CRT, configure notification category toggles, view assigned team info | Optimistic local CSS + debounced `PATCH`; error rollback | `{ theme, enableCrt, notificationPreferences }` | Status `5` -> `7` **P2** |
| **26. Support & Diagnostics** | `#support` (`#view-support`) | 6 fake gateway cards, hardcoded diagnostic timestamps, dispatch button triggers toast only. | Support & Health (`GET /api/v1/health/diagnostics`, `POST /api/v1/support/tickets`) | `support_tickets` (new/optional) or `audit_logs`, Redis/DB ping | Inspect API/WS latency & session connection state; submit support issue with category & message | Form min-length validation (`>=10` chars); ticket ID toast confirmation | `{ systemHealth, wsLatencyMs, activeFeeds, ticketId }` | Status `5` -> `6` **P2** |
| **27. Admin Dashboard *(New Required Module)*** | `/admin` (Protected SPA route/app) | Zero UI exists; only `window.BlackSwanMarket` 31 JS methods exist in `event-compat.js`. | Admin, Scenario, News, Calendar, Team & Monitoring APIs (`/api/v1/admin/*`) | All tables + `scenario_*` + `admin_actions` + `audit_logs`; WS: `admin:*` | Configure capital/clock/teams, start/pause/end sim, build/schedule/trigger Black Swan shocks, publish news/calendar, inspect team accounts, reconcile ledger | Role guard; typed confirmation modal on destructive ops (`EMERGENCY_STOP`, `DEFAULT_BOND`, `RESET`) | Structured operation receipts + audit ID | Status `6` **P0** |

---

## 9. API Specification

All endpoints use versioned JSON over HTTPS (`/api/v1/*`) with ISO-8601 UTC timestamps, decimal numeric strings or fixed-precision numbers, and standard error envelopes (see Section 24).
- **Auth Guard:** All non-public endpoints require a valid session (`Authorization: Bearer <access_jwt>` + `HttpOnly` refresh cookie).
- **Admin Guard:** Endpoints under `/api/v1/admin/*` require `role IN ('ADMIN', 'SUPER_ADMIN')`.

### 9.1 Endpoint Index Across All 25 Domains

| Domain | Method & Path | Auth | Purpose | Idempotency | Primary DB Tables | Frontend Consumers |
|---|---|---|---|---|---|---|
| **Auth** | `POST /api/v1/auth/login` | Public | Authenticate participant/admin; issue token & set refresh cookie | N/A | `users`, `team_memberships` | Login screen (New) |
| **Auth** | `POST /api/v1/auth/refresh` | Cookie | Rotate access token silently | N/A | `users` | `ApiClient` |
| **Auth** | `POST /api/v1/auth/logout` | User | Revoke session refresh token | Yes | `users` | Top Chrome |
| **Profile** | `GET /api/v1/users/me` | User | Fetch current user, role, assigned team & preferences | N/A | `users`, `team_memberships`, `teams` | Boot, Header, Settings |
| **Profile** | `PATCH /api/v1/users/me/preferences` | User | Persist `theme`, `enableCrt`, notification category toggles | Last-write-wins | `users.preferences_json` | `#settings`, `#notifications` |
| **Teams** | `GET /api/v1/teams/me` | `PARTICIPANT` | Fetch team identity, roster, members online/activity summary | N/A | `teams`, `team_memberships`, `users` | Dashboard, Portfolio, Header |
| **Session** | `GET /api/v1/session/current` | User | Active session parameters, fee rates, rulebook & disclaimer | N/A | `simulation_sessions`, `simulation_configuration` | `#simulation`, Boot |
| **Clock** | `GET /api/v1/clock` | User | Authoritative `currentSimMonth`, `tickCount`, `nextTickAt`, `isPaused` | N/A | `simulation_clocks` | Header countdown, FI, MM, MF, Calendar |
| **Markets** | `GET /api/v1/markets/categories` | User | Directory of enabled market categories & live counts | N/A | `market_categories`, `instruments` | `#markets` |
| **Markets** | `GET /api/v1/markets/overview` | User | Indices (`NIFTY50`, `SENSEX`), equity breadth, gainers/losers/active | N/A | `market_prices`, `instruments`, `news_articles` | `#markets/overview`, `#markets/equity` |
| **Markets** | `GET /api/v1/markets/ticker` | User | Ordered ticker strip items respecting `tickerConfig` | N/A | `market_prices`, `team_accounts`, `news_articles` | `#live-ticker-marquee` |
| **Markets** | `GET /api/v1/markets/glance?tf=1H&scope=ALL` | User | Consolidated 175-asset snapshot, heatmap, risk sentiment, spread | N/A | `market_prices`, `historical_candles`, `transactions` | `#market-glance` |
| **Instruments** | `GET /api/v1/instruments?category=&search=&sort=` | User | Filtered/sorted instrument listings with live quotes | N/A | `instruments`, `instrument_metadata`, `market_prices` | All Market Tabs, Command Palette |
| **Instruments** | `GET /api/v1/instruments/:symbol` | User | Full instrument detail (baskets, yield metrics, drivers, network) | N/A | `instruments`, `instrument_metadata`, `etf_constituents`, `market_prices` | All `*-detail` Views |
| **Instruments** | `GET /api/v1/instruments/:symbol/network` | User | Hybrid ecosystem + live market exposure + news link graph | N/A | `instrument_metadata`, `etf_constituents`, `news_articles` | `#stock/:t/intelligence` |
| **Prices** | `GET /api/v1/prices/latest?symbols=` | User | Lightweight batch quote poll fallback when WS degrades | N/A | `market_prices` | `MarketDataService` |
| **Charts** | `GET /api/v1/instruments/:symbol/candles?tf=1H&limit=300` | User | Server-aggregated OHLCV candles (`2M`, `5M`, `15M`, `30M`, `1H`, `1D`) | N/A | `historical_candles` | `StockMarketChart`, `CryptoTerminalChart`, Compare |
| **Charts** | `GET /api/v1/markets/crypto/:symbol/orderbook?agg=1` | User | Current simulated ladder (`4-12` levels) merged with open LIMIT qty | N/A | `market_prices`, `orders` | `#crypto/:sym` |
| **Trading** | `POST /api/v1/trading/preview` | `PARTICIPANT` | Non-mutating validation & exact fee/exit-fee/cash impact estimate | Safe | `market_prices`, `team_accounts`, `portfolio_holdings` | All Trade Forms, `#order-confirm-modal` |
| **Trading** | `POST /api/v1/orders` | `PARTICIPANT` | Submit `MARKET` or `LIMIT` order (Equities, Crypto, ETF, Commodity, RE, REIT, Bond, FX) | **Required (`Idempotency-Key`)** | `orders`, `executions`, `transactions`, `team_accounts`, `portfolio_holdings`, `cash_ledger_entries` | All Detail Trade Drawers / Panels |
| **Orders** | `GET /api/v1/orders?status=OPEN` | `PARTICIPANT` | List team open, filled, or cancelled orders | N/A | `orders` | `#orders`, `#crypto/:sym`, `#stock/:t` |
| **Orders** | `DELETE /api/v1/orders/:orderId` | `PARTICIPANT` | Cancel `OPEN` order & atomically release cash/holding reserve | **Required** | `orders`, `team_accounts`, `portfolio_holdings`, `cash_ledger_entries` | `#orders`, Crypto Execution tab |
| **Executions** | `GET /api/v1/executions?orderId=` | `PARTICIPANT` | Trade fill audit breakdown (gross, tx fee, exit fee, lot P&L) | N/A | `executions`, `transactions` | `#transactions` Inspect modal |
| **Domain Trading** | `POST /api/v1/mutual-funds/orders`, `DELETE /api/v1/mutual-funds/orders/:id` | `PARTICIPANT` | Queue or cancel 15m NAV dealing-window `SUBSCRIBE` / `REDEEM` order | **Required** | `mutual_fund_orders`/`orders`, `team_accounts`, `portfolio_holdings` | `#markets/mutual-funds`, `#mutual-funds/:id` |
| **Domain Trading** | `POST /api/v1/fixed-income/sips`, `PATCH /api/v1/fixed-income/sips/:id` | `PARTICIPANT` | Create, pause, resume, cancel, or trigger Bond SIP plan | **Required** | `bond_sip_subscriptions`, `orders`, `portfolio_holdings` | `#markets/bonds` (SIP tab) |
| **Domain Trading** | `POST /api/v1/fixed-income/fds`, `POST /api/v1/fixed-income/fds/:id/withdraw` | `PARTICIPANT` | Book quarterly-compounded FD or execute premature withdrawal | **Required** | `fixed_deposits`, `team_accounts`, `transactions`, `cash_ledger_entries` | `#markets/bonds` (FD tab) |
| **Domain Trading** | `POST /api/v1/money-market/invest` | `PARTICIPANT` | Book term-locked T-Bill / CP / CD / Call / Repo placement | **Required** | `money_market_positions`, `team_accounts`, `transactions`, `market_prices` | `#markets/money-market`, `#money-market/:id` |
| **Portfolio** | `GET /api/v1/portfolio/summary` | `PARTICIPANT` | Unified valuation, cash, reserved, P&Ls, allocation breakdown | N/A | `team_accounts`, `portfolio_holdings`, `fixed_deposits`, `money_market_positions`, `currency_balances`, `market_prices` | Dashboard, Header, `#portfolio` |
| **Portfolio** | `GET /api/v1/portfolio/history?tf=1H` | `PARTICIPANT` | Team equity & cash curve snapshots for `Total Assets` & bar charts | N/A | `price_snapshots` / `portfolio_snapshots` | `#dashboard`, `#portfolio` |
| **Holdings** | `GET /api/v1/portfolio/holdings?market=ALL` | `PARTICIPANT` | Market-grouped positions with unrealized P&L, NAV, prem/disc, FX | N/A | `portfolio_holdings`, `currency_balances`, `fixed_deposits`, `money_market_positions`, `market_prices` | `#portfolio` Positions tab |
| **Ledger** | `GET /api/v1/transactions?...` & `/export.csv` | `PARTICIPANT` | Paginated, filtered transaction ledger (`search`, `market`, `type`, `pnl`, `sort`, `from/to`) + filtered CSV stream | N/A | `transactions`, `cash_ledger_entries` | `#transactions`, `#portfolio` Activity |
| **Watchlists** | `GET /api/v1/watchlist`, `POST /api/v1/watchlist/items`, `PATCH /api/v1/watchlist/items/:symbol`, `DELETE /api/v1/watchlist/items/:symbol` | `PARTICIPANT` | Read saved instruments + pin toggle + editable note (`<=280` chars) | Idempotent PUT/DELETE | `watchlists`, `watchlist_items`, `market_prices` | `#watchlist`, Detail Watch buttons |
| **Alerts** | `GET /api/v1/alerts`, `POST /api/v1/alerts`, `DELETE /api/v1/alerts/:id` | `PARTICIPANT` | Manage price/pct movement alert rules evaluated every tick | **Required on POST** | `price_alerts` | `#watchlist`, `#notifications` |
| **News & Events** | `GET /api/v1/news`, `PUT /api/v1/news/:id/state`, `GET /api/v1/events/active-banner` | User | Fetch published news/FX wire, persist read/bookmark flags | Idempotent | `news_articles`, `news_user_states` | `#news`, `#dashboard`, `#markets/overview` |
| **Calendar** | `GET /api/v1/calendar?view=&country=&category=&impact=&status=` | User | Public macro events (`actual_value` nulled unless `status = RELEASED`) | N/A | `economic_calendar_events` | `#calendar`, `#markets/forex`, `#dashboard` |
| **Notifications** | `GET /api/v1/notifications`, `PATCH /api/v1/notifications/:id/read`, `POST /api/v1/notifications/read-all`, `PATCH /api/v1/notifications/:id/archive` | User | Bell badge count, filtered inbox history, per-user read/archive persistence | Idempotent | `notifications`, `notification_reads` | Header Bell, `#notifications` |
| **Leaderboard** | `GET /api/v1/leaderboard` | User | Authoritative live team rankings, tier, return %, trade counts, gap | N/A | `leaderboard_snapshots`, `teams`, `team_accounts` | `#leaderboard`, Sidebar badge, Dashboard Rank |
| **Admin** | `/api/v1/admin/*` (Sessions, Clock, Market Status, Instruments, Scenarios, News, Calendar, Teams, Monitoring, Audit) | `ADMIN` / `SUPER_ADMIN` | Full simulation governance (detailed in Section 15 & below) | **Required on mutations** | All + `scenario_*`, `admin_actions`, `audit_logs` | Admin Console (`/admin`) |
| **Monitoring** | `GET /api/v1/health`, `GET /api/v1/diagnostics`, `POST /api/v1/support/tickets` | Public / User | Liveness, DB/Redis/WS latency readout, real support ticket creation | **Required on POST** | `support_tickets`, `audit_logs` | `#support`, Deployment probes |

### 9.2 Detailed Contract Examples (Core Workflows)

#### 1. `POST /api/v1/orders` — Place Standard Order
- **Auth:** `PARTICIPANT` (`team_id` resolved strictly from signed JWT/session — never from request body).
- **Headers:** `Authorization: Bearer <jwt>`, `Idempotency-Key: <uuid-v4>`.
- **Request JSON:**
```json
{
  "symbol": "HDFCBANK",
  "assetType": "EQUITY",
  "side": "BUY",
  "orderType": "LIMIT",
  "quantity": 25,
  "limitPrice": 1725.50,
  "expectedQuoteVersion": 142
}
```
- **Validation:** `symbol` exists & tradable; `marketStatus IN ('OPEN', 'EMERGENCY_TRADING')`; `!frozen`; `!matured`; `!defaulted`; `quantity` matches asset-type rules; `limitPrice > 0` when `LIMIT`; `freeCash >= totalDebit` (BUY) or `availableQty >= quantity` (SELL).
- **Success Response (`201 Created` — Queued `LIMIT` or Filled):**
```json
{
  "order": {
    "id": "b1f2c900-4d32-4b67-9c12-901a4f7c1122",
    "clientOrderRef": "ORD-1042",
    "symbol": "HDFCBANK",
    "assetType": "EQUITY",
    "side": "BUY",
    "orderType": "LIMIT",
    "requestedQty": 25,
    "filledQty": 25,
    "limitPrice": 1725.50,
    "executionPrice": 1722.40,
    "status": "FILLED",
    "reservedCashInr": 0,
    "createdAt": "2026-12-20T09:14:22.184Z"
  },
  "transaction": {
    "id": "f4c19a01-8b77-4090-bc21-019283746500",
    "txnRef": "TXN-10088",
    "txnType": "BUY",
    "grossValue": 43060.00,
    "fee": 43.06,
    "exitFee": 0.00,
    "netCashChange": -43103.06,
    "cashAfter": 956896.94,
    "realizedPnL": 0.00
  },
  "account": {
    "availableCash": 956896.94,
    "reservedCash": 0.00,
    "freeCash": 956896.94
  }
}
```
- **Error Codes:** `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 TEAM_ACCESS_FORBIDDEN`, `404 UNKNOWN_INSTRUMENT`, `409 INSUFFICIENT_CASH | INSUFFICIENT_HOLDINGS | INSUFFICIENT_SUPPLY | STALE_PRICE_CONFLICT | DUPLICATE_IDEMPOTENCY_CONFLICT`, `423 MARKET_FROZEN | MARKET_CLOSED | INSTRUMENT_SUSPENDED | SETTLEMENT_DELAY_ACTIVE`, `429 RATE_LIMITED`.

#### 2. `POST /api/v1/auth/login`
- **Request JSON:**
```json
{
  "username": "aarav.sharma",
  "password": "••••••••",
  "sessionCode": "BS-WINTER-2026"
}
```
- **Response (`200 OK`):**
```json
{
  "accessToken": "eyJhbGciOi...",
  "expiresInSec": 900,
  "user": {
    "id": "u-0042",
    "username": "aarav.sharma",
    "displayName": "Aarav Sharma",
    "role": "PARTICIPANT",
    "team": { "id": "t-07", "teamCode": "TEAM-07", "teamName": "QUANT_07", "memberRole": "CAPTAIN" },
    "preferences": { "theme": "theme-obsidian", "enableCrt": false, "notifications": { "trading": true, "news": true } }
  }
}
```

#### 3. `GET /api/v1/portfolio/summary`
- **Response (`200 OK`):**
```json
{
  "sessionId": "s-01",
  "teamId": "t-07",
  "teamCode": "TEAM-07",
  "teamName": "QUANT_07",
  "asOfTick": 18,
  "asOfSimMonth": 0.60,
  "initialCapital": 1000000.00,
  "availableCash": 685400.00,
  "reservedCash": 25000.00,
  "freeCash": 660400.00,
  "investedValue": 314180.00,
  "holdingsMarketValue": 339210.50,
  "totalPortfolioValue": 1024610.50,
  "realizedPnL": 4120.00,
  "unrealizedPnL": 25030.50,
  "totalIncomeEarned": 960.00,
  "activeFdAccruedInterest": 312.50,
  "totalPnL": 30423.00,
  "returnPct": 2.46,
  "byMarket": {
    "EQUITY": { "invested": 120000.00, "marketValue": 131500.00, "unrealizedPnL": 11500.00, "allocationPct": 12.83 },
    "ETF": { "invested": 85000.00, "marketValue": 88400.00, "unrealizedPnL": 3400.00, "allocationPct": 8.63 },
    "CRYPTO": { "invested": 40000.00, "marketValue": 43800.00, "unrealizedPnL": 3800.00, "allocationPct": 4.27 },
    "MUTUAL_FUND": { "invested": 25000.00, "marketValue": 26100.00, "unrealizedPnL": 1100.00, "allocationPct": 2.55 },
    "BOND": { "invested": 20000.00, "marketValue": 20450.00, "unrealizedPnL": 450.00, "allocationPct": 2.00 },
    "FD": { "invested": 15000.00, "marketValue": 15312.50, "unrealizedPnL": 0.00, "allocationPct": 1.49 },
    "COMMODITY": { "invested": 0.00, "marketValue": 0.00, "unrealizedPnL": 0.00, "allocationPct": 0.00 },
    "PROPERTY": { "invested": 0.00, "marketValue": 0.00, "unrealizedPnL": 0.00, "allocationPct": 0.00 },
    "REIT": { "invested": 0.00, "marketValue": 0.00, "unrealizedPnL": 0.00, "allocationPct": 0.00 },
    "FOREX": { "invested": 9180.00, "marketValue": 9448.00, "unrealizedPnL": 268.00, "allocationPct": 0.92 },
    "MONEY_MARKET": { "invested": 4000.00, "marketValue": 4200.00, "unrealizedPnL": 200.00, "allocationPct": 0.41 }
  }
}
```

#### 4. `POST /api/v1/admin/scenarios/:id/trigger`
- **Auth:** `ADMIN` or `SUPER_ADMIN`, requires `Idempotency-Key`.
- **Request JSON:**
```json
{
  "confirmToken": "TRIGGER-SCENARIO-OIL-SHOCK",
  "publishAnnouncementNow": true,
  "overrideDurationTicks": 6,
  "reason": "Phase 2 sudden Middle East supply shock"
}
```
- **Response (`200 OK`):**
```json
{
  "executionId": "ex-scn-902",
  "scenarioId": "scn-oil-01",
  "status": "ACTIVE",
  "startedTick": 24,
  "startedSimMonth": 0.80,
  "affectedInstrumentCount": 41,
  "newsArticleId": "news-902"
}
```

---

## 10. Trading Engine

### 10.1 Supported Order Types & Scope
Aligned with existing frontend interfaces (with Crypto modal + ETF `LIMIT` UI fixes):
- **`MARKET`:** Available across Equities, Crypto, ETFs, Commodities, Properties, REITs, Bonds, and Forex. Executes immediately against authoritative backend quote.
- **`LIMIT`:** Available across Equities, Crypto, Commodities, Properties, REITs, Bonds, ETFs *(backend supported; requires adding UI LIMIT toggle in `etf-ui.js`)*, and Forex. Queues as `OPEN` with locked cash/holdings if non-marketable; fills immediately if already crossing (`BUY` limit `>=` market price, or `SELL` limit `<=` market price).
- **`NAV_WINDOW`:** Exclusive to Mutual Funds (`SUBSCRIBE` / `REDEEM`), queued as `PENDING` until `current_sim_month >= applicable_sim_month`.
- **`SIP_AUTO`:** System-triggered recurring Bond SIP purchases executing whole-unit `BUY` orders atomically.
- *Out-of-Scope Order Types:* **Stop / Stop-Loss / Trailing Stop** and **Short Selling / Margin Borrowing** are explicitly unsupported in the prototype UI and excluded unless organizers approve margin & shorting rules (Section 29).

### 10.2 Order Status Lifecycle (`stateDiagram-v2`)

```mermaid
stateDiagram-v2
  [*] --> PENDING : "Submit MF Dealing Order / Async Pre-check"
  [*] --> OPEN : "Non-marketable LIMIT Order (Cash or Qty Reserved)"
  [*] --> FILLED : "Immediate MARKET or Crossing LIMIT Fill"
  PENDING --> FILLED : "NAV Window / Validation Succeeds"
  PENDING --> REJECTED : "Insufficient Balance or Desk Restricted at Window"
  PENDING --> CANCELLED : "User Cancels Pending MF Order"
  OPEN --> PARTIALLY_FILLED : "Optional Partial Fill Mode (if enabled)"
  PARTIALLY_FILLED --> FILLED : "Remaining Qty Matched"
  OPEN --> FILLED : "Price Crosses Limit + Re-validation Passes"
  OPEN --> REJECTED : "Instrument Defaulted / Suspended at Trigger"
  OPEN --> CANCELLED : "User / Admin Cancels Open Order"
  OPEN --> EXPIRED : "Session Ends (ENDED)"
```

### 10.3 Authoritative 23-Step Execution Pipeline (Mapped from Section 7 Prompt)

```mermaid
sequenceDiagram
  autonumber
  participant C as "Participant Browser"
  participant API as "Fastify API + Zod"
  participant DB as "PostgreSQL (TXN + FOR UPDATE)"
  participant LED as "Ledger & Portfolio Service"
  participant WS as "Socket.IO Rooms"
  C->>API: POST /api/v1/orders (Idempotency-Key)
  API->>API: 1-2. Verify JWT, Role = PARTICIPANT, Session team_id
  API->>DB: BEGIN TRANSACTION
  DB->>DB: 3-4. Check Membership, Session ACTIVE & MarketStatus != FROZEN/CLOSED
  DB->>DB: 5-10. Lock instrument_market_prices & team_accounts + holding row (ordered lock)
  DB->>DB: 11-12. Validate qty/price rules, supply, freeCash = available - reserved, availQty
  alt Marketable (MARKET or Crossing LIMIT)
    DB->>DB: 14-15. Compute orderValue, 0.1% txFee, 2% RE exitFee
    DB->>LED: 16-20. Update cash, holdings, costBasis, realizedPnL, append EXECUTION, TXN & CASH_LEDGER
    DB->>API: COMMIT
    API->>WS: 21-22. Emit order:updated, portfolio:updated, leaderboard dirty
    API-->>C: 23. HTTP 201 { order: FILLED, transaction, account }
  else Non-Marketable LIMIT
    DB->>DB: 13. Increment team_accounts.reserved_cash OR holding.locked_quantity
    DB->>DB: Insert ORDER (OPEN) + CASH_LEDGER (DEBIT_RESERVE if BUY)
    DB->>API: COMMIT
    API->>WS: Emit order:updated & portfolio:updated
    API-->>C: 23. HTTP 201 { order: OPEN }
  end
```

### 10.4 Asset-Specific Validation Rules Matrix

| Asset Type | Quantity Validation Rule | Min / Step | Supply / Desk Limit | Extra Desk Gates (`423`) | Fee & Exit Fee |
|---|---|---|---|---|---|
| `EQUITY` | Positive integer | `1` / `1` | None | `frozen` | `0.1%` BUY/SELL |
| `ETF` | Positive integer | `1` / `1` | None | `frozen` | `0.1%` BUY/SELL |
| `CRYPTO` | Finite positive, `<= qtyDecimals` | `inst.minOrderQty` (`0.0001`–`1`) / step `10^-qtyDecimals` | None | `frozen` | `0.1%` BUY/SELL |
| `COMMODITY` | Finite positive, max 2 decimals | `0.01` / `0.01` | None | `frozen` | `0.1%` BUY/SELL |
| `PROPERTY` | Positive integer multiple of `quantityIncrement` | `1` sq.ft. | `BUY <= availableAreaSqFt` | `frozen` | `0.1%` BUY; **`2.1%` total on SELL** (`0.1% + 2.0%`) |
| `REIT` | Positive integer | `1` unit | `BUY <= availableUnits` | `frozen` | `0.1%` BUY/SELL (`0%` exit fee) |
| `BOND` | Positive integer | `1` unit | `BUY <= availableUnits` | `frozen`, `matured`, `defaulted`, `bondSettlementDelay` | `0.1%` BUY/SELL |
| `FOREX` | Finite positive *(resolve prototype gap: enforce `inst.minQty` (`1`, `100` for `JPY/INR`) instead of flat `0.01`)* | Pair `minQty` / `stepQty` | Balance check on base/quote currency | `frozen`, `forexSettlementDelay` | `0.1%` of INR equivalent (always debited from INR cash) |
| `MUTUAL_FUND` | `SUBSCRIBE`: INR `>= 1000`; `REDEEM`: units max `4` decimals `<= availableUnits` | `₹1,000` / `0.0001 u` | None | `subscriptionsRestricted` / `redemptionsRestricted`, `mfSettlementDelay` | `0.1%` + `exitLoadPct` (`REDEEM`) |
| `MONEY_MARKET` | INR `>= inst.minInvestment` (`5k`–`25k`) | `minInvestment` | `purchaseCost <= availableLiquidity` | `frozen`, `defaulted`, `mmSettlementDelay` | `0.1%` on purchase cost |
| `FD` | INR `>= prov.minDeposit` (`₹5,000`), tenures `3, 6, 12, 24` | `₹5,000` | None | `fdWithdrawalRestricted` blocks premature exit | `0%` tx fee (`1.0–1.5%` penalty on early exit) |

### 10.5 Limit Order & Settlement Safeguards
- **Trigger Matching Clarification (`TBD` Decision #1):** Prototype `TradingEngine.processLimitOrders()` currently fills triggered limit orders at `inst.currentPrice` (market price after tick jump) rather than `limitPrice`. Backend must codify whether Limit Orders fill at the favorable market gap price (`inst.currentPrice`) or capped at `order.limitPrice`.
- **Atomic Bond SIP Batch Execution:** Prototype executes 4 basket buys in a loop without rollback. Backend `executeSipInstalment` MUST execute all 4 bond fills inside a single Postgres transaction (skipping halted constituents only if explicitly permitted by rule, never partially debiting cash on failure).
- **Order Cancellation Invariant:** When cancelling an `OPEN` order, `DELETE /api/v1/orders/:id` MUST re-read `orders` with `FOR UPDATE`; if the matcher filled it concurrently, return `409 ORDER_ALREADY_FILLED`.

---

## 11. Financial Accounting

### 11.1 Cash & Account Components
For each team's single `team_accounts` row (opening balance `openingCash = ₹10,00,000.00`):
- **`available_cash`:** Liquid INR settled in the team account (includes cash committed as `reserved_cash` for pending BUY orders until those orders fill/expire/cancel).
- **`reserved_cash`:** Sum of INR cash currently locked by `OPEN` limit `BUY` orders (`orderValue + 0.1% fee`, or `fee` only for cross-pair FX limit orders) + `PENDING` `MUTUAL_FUND` subscription debits.
- **`free_cash`:** Spendable balance for new orders:
  $$\text{freeCash} = \text{availableCash} - \text{reservedCash}$$
  Invariant enforced inside every DB transaction: `freeCash >= 0` and `reservedCash >= 0` and `availableCash >= reservedCash`.

### 11.2 Authoritative Valuation & Reconciliation Equation
Reproducing `PortfolioEngine.getPortfolioSummary()` faithfully on the backend without double-counting:

$$\text{totalPortfolioValue} = \text{availableCash} + \text{holdingsMarketValue} + \text{activeFdCurrentValue} + \text{fxMarketValueInr} + \text{mmMarketValue} + \text{mfMarketValue}$$

Where:
1. **`holdingsMarketValue`:** $\sum (\text{qty}_i \times \text{currentPrice}_i)$ across `EQUITY`, `ETF`, `CRYPTO`, `COMMODITY`, `PROPERTY`, `REIT`, `BOND`. *(Reserved SELL quantities remain owned by the team until executed, so total `qty_i` is valued; ETFs and REITs are valued at **Market Price**, never adding underlying constituent asset values again; Bond `SIP` units reside inside `BOND` holdings with zero duplication.)*
2. **`activeFdCurrentValue`:** $\sum (\text{principal}_k + \text{accruedInterest}_k)$ strictly for `status = 'ACTIVE'` FDs (matured/withdrawn FDs contribute `0` because principal + interest are already settled into `availableCash`).
3. **`fxMarketValueInr`:** $\sum_{c \in \{USD, EUR, GBP, JPY\}} (\text{balance}_c \times \text{inrRate}_c)$.
4. **`mmMarketValue`:** $\sum (\text{purchasePrice}_m + \text{linearAccruedInterest}_m)$ strictly for `status = 'ACTIVE'` MM positions (`0` once settled at maturity; recovery estimate if `defaulted`).
5. **`mfMarketValue`:** $\sum (\text{units}_f \times \text{currentNav}_f)$.

### 11.3 Cost Basis, Fee Capitalization & P&L Formulas
To eliminate the prototype inconsistency where Equity `avgBuyPrice` excluded fees while FX `avgAcquisitionRate` included fees:
- **Standard Holdings (`EQUITY`, `ETF`, `CRYPTO`, `COMMODITY`, `PROPERTY`, `REIT`, `BOND`, `MUTUAL_FUND`):**
  - `cost_basis` **includes transaction fees**: $\text{costBasis}_{new} = \text{costBasis}_{old} + \text{grossOrderValue} + \text{txFee}$.
  - Display metric `avgBuyPrice` = unweighted execution cost $\frac{\sum (\text{qty} \times \text{execPrice})}{\text{totalQty}}$ (kept separate for participant UI readability), while `cost_basis_per_unit` = `cost_basis / quantity` drives accounting P&L.
  - Partial `SELL` / `REDEEM` reduces `cost_basis` proportionally: $\text{soldCostBasis} = \text{round2}\left(\frac{\text{costBasis}}{\text{qty}} \times \text{sellQty}\right)$.
  - `realizedDelta` on `SELL` = $\text{netProceeds} - \text{soldCostBasis}$ where $\text{netProceeds} = \text{grossOrderValue} - \text{txFee} - \text{exitFee}$.
  - `unrealizedPnL` = $\text{marketValue} - \text{costBasis}$.
- **Foreign Exchange Cross Pairs:**
  - Closing `baseCurrency` in a `CROSS` trade converts its proportional `cost_basis_inr` to `soldCostInr`, marks the acquired `quoteCurrency` (or `baseCurrency` on BUY) at current spot INR valuation `acquiredMarketInr`, books `realizedDelta = acquiredMarketInr - soldCostInr`, and deducts the INR `0.1%` fee from `availableCash` while capitalizing it into the bought currency's `cost_basis_inr`.
- **Master Reconciliation Check (Automated Audit Assertion):**
  $$\text{totalPortfolioValue} - \text{initialCapital} \equiv \text{realizedPnL} + \text{unrealizedPnL} + \text{totalIncomeEarned} + \text{activeFdAccruedInterest} \pm \text{roundingTolerance}$$
  Where rounding tolerance per account across N trades must stay within `<= ₹0.05` (using fixed `NUMERIC(20,4)` intermediates and `Decimal.ROUND_HALF_UP`).

---

## 12. Market Simulation Engine

### 12.1 Tick Cadence & PRNG Reproducibility
- **Tick Loop:** Runs in a single authoritative BullMQ repeatable worker every **`tickIntervalMs` (`120,000 ms` = 2 min)** when `simulation_sessions.status = 'ACTIVE'` and `market_status IN ('OPEN', 'EMERGENCY_TRADING')`.
- **Seeded Replayability:** Unlike the prototype (`Math.random()` after boot tick #1), the backend uses a deterministic keyed PRNG derived from `(session.prng_seed, tick_number, step_name)` stored per tick in `price_snapshots.prng_step_hash`. This ensures exact disaster recovery and post-event replayability while remaining unpredictable to participants (`prng_seed` is never exposed to clients).
- **No Unbounded Growth in Memory:** `market_prices` holds only the latest tick row per instrument; full ticks append to `price_snapshots` and aggregate into `historical_candles` without loading unbounded arrays into memory.

### 12.2 Authoritative Tick Dependency Order (Per 2-Min Tick)
Must execute in strict causal sequence so derived assets reflect underlying movements on the same tick without stale lags:
1. **Clock Advance:** Advance `current_sim_month += tickRealMinutes / minutes_per_sim_month`; increment `tick_count`; compute `last_tick_at`, `next_tick_at`.
2. **Active Scenario & Scheduled Event Resolution:** Evaluate `AT_TICK` / `AT_SIM_MONTH` triggers; pull active `scenario_effects` (price shocks, volatility multipliers, spread shifts, yield shifts).
3. **Layer 1 — Macro Yield Curve & Policy Drift:** Drift `gsecShortPct`, `gsecMidPct`, `gsecLongPct` (`±0.025%` bounded `[3.5..11.5]`, `[4.0..12.0]`, `[4.2..12.5]`) + active scenario curve shifts; step `INT_GLOBAL_EQ_SIM` and `INT_EM_EQ_SIM`.
4. **Layer 2 — Equities (`20`), NIFTY 50 & SENSEX:** Apply `clamp(marketRet + sectorRet * sensitivity + companyImpact + random, -0.0125, +0.0125) + scenarioShock` (min `0.01`); compute actual weighted stock returns -> update `NIFTY50` and `SENSEX`.
5. **Layer 3 — Commodities (`6`):** Apply correlated precious/energy/industrial model (`SILVER <- 0.35*GOLD`, `ALUMINIUM <- 0.30*COPPER`, `NATGAS <- 0.25*CRUDE`), clamp normal move `±0.0125` + `scenarioShock`.
6. **Layer 4 — Forex (`7` Pairs):** Update currency factors -> apply INR anchor moves (`USD/INR`, `EUR/INR`, `GBP/INR`, `JPY/INR`, respecting `pair.frozen` guard — fixing prototype gap!) -> strictly derive `EUR/USD`, `GBP/USD`, `USD/JPY` -> compute `bidPrice`/`askPrice` using `forexSpreadMultiplier`.
7. **Layer 5 — Real Estate (`36`) -> REITs (`3`) & Single Realty Index Push:** Update properties (`[-0.0075, +0.0075]` + macro rate sensitivity + shock) -> refresh yields -> update `realEstateMarketIndex` **once per tick** (fixing double-push bug) -> derive 3 REIT NAVs + bounded `[-3.5%, +4.0%]` premium/discount.
8. **Layer 6 — Fixed Income (`36` Bonds) & Money Market (`15`):** Reprice active non-frozen non-defaulted bonds via DCF (`callYears` consistent on perpetual AT1 `FIN-004`, fixing opening/runtime discrepancy!); drift Money Market yields (`[2.0%, 18.0%]`).
9. **Layer 7 — Mutual Funds (`18`) & ETFs (`24`):** Recompute weighted NAVs across live Layer 1–6 prices (`etfUnderlyingSnapshots` initialized at session boot so tick #1 is active!). Deduct pro-rated `expenseRatioPct` for both MFs **and ETFs** (configurable policy flag); adjust ETF `premiumDiscountPct` (`±2.5%` clamp) -> `ETF Market Price`.
10. **Layer 8 — Crypto (`10` Coins):** Update BTC (`normal ±0.022` + shock) and correlated altcoins (`normal ±0.028` + shock), min `0.01`, scaling liquidity factor & volume.
11. **Layer 9 — Lifecycle Settlements & Order Matching:** Run idempotent sweeps (Coupons, Bond/FD/MM Maturities, Bond SIPs, MF Dealing Windows, Every-2-Tick RE Rental/REIT Distributions), then run `TradingEngine.processLimitOrders()` and evaluate `price_alerts`!
12. **Layer 10 — Snapshots & Broadcast:** Write `price_snapshots`, upsert `historical_candles`, update team `leaderboard_snapshots`, push single atomic `market:tick` + team-scoped updates over Socket.IO.

---

## 13. Simulation Clock

### 13.1 Authoritative Timing Model

```mermaid
flowchart LR
  S["Simulation Start (simMonth = 0.0, tickCount = 1)"] -->|"BullMQ Timer (every 120s)"| G{"Session ACTIVE & Clock Unpaused?"}
  G -->|"Paused / FROZEN / CLOSED"| SKIP["Skip Price Tick; Emit clock:updated heartbeat"]
  G -->|"Running"| ADV["Advance simMonth += 2m / minutes_per_sim_month"]
  ADV --> SWEEP["Sweep Due Events (Coupons M6+, Maturities, SIPs, MF Windows, Rentals)"]
  SWEEP --> PUSH["Push Authoritative { serverTimeUtc, currentSimMonth, nextTickAt }"]
```

- **Default Mapping:** `minutes_per_sim_month = 30` (1 real hour = `2.0` simulated months; a 2-minute real tick = `0.0667` sim months; a `15m` Mutual Fund dealing window = `0.5` sim months).
- **Zero Client Authority:** Frontends calculate `secondsRemaining = max(0, Math.floor((serverClock.nextTickAtUtc - (Date.now() + serverClockOffsetMs)) / 1000))` using `serverTimeUtc` returned on handshake/heartbeat, preventing local machine clock skew from desyncing countdown displays.
- **Pause / Resume / Manual Advance:** Pausing freezes `next_tick_at` and sets `is_paused = true` without triggering tick mutations. Admin `advanceFixedIncomeClock` / clock speed changes write new `simulation_clocks` values inside a transaction, immediately run due sweeps if `sim_month` skipped forward, and broadcast `clock:updated`.

---

## 14. Black Swan Scenario Engine

### 14.1 Isolation & Non-Leakage Rule
- **`scenario_definitions` and `scenario_effects` NEVER appear in any participant API response or client state bundle.** The current prototype mixes future scheduled news (`PRE_BLACK_SWAN_NEWS` with `triggerOnTick: 2..12`) directly inside `js/market-data.js` delivered to every participant browser! In production, all future scenarios, future news drafts, scheduled `ECAL` actual values (`actual_value` nulled until `RELEASED`), and trigger timestamps stay strictly on the server until activation/publication.

### 14.2 Scenario Data Model & Impact Algebra
Each `scenario_definition` supports one or more `scenario_effects`:
- **Target Scopes:**
  - `ALL_EQUITIES`, `SECTOR:<name>` (e.g., `Banking`, `Energy`), `INSTRUMENT:<symbol>` (e.g., `GOLD`, `USD/INR`, `CRUDE`, `RELIANCE`, `BTC`)
  - `PROPERTY_CATEGORY:<RESIDENTIAL|COMMERCIAL|INDUSTRIAL>`
  - `YIELD_CURVE` (`gsecShortShiftBps`, `gsecMidShiftBps`, `gsecLongShiftBps`, `globalCreditSpreadShiftBps`)
  - `DESK_RESTRICTION` (`bondSettlementDelay`, `fdWithdrawalRestricted`, `mmSettlementDelay`, `mfSettlementDelay`, `forexSpreadMultiplier`, `marketStatus -> EMERGENCY_TRADING | FROZEN`)
  - `DEFAULT_EVENT` (`bondId` or `mmId` -> `defaulted: true`, `recoveryValue / recoveryRate`)
- **Multi-Tick Execution Profiles:**
  - *Impulse Shock (Default)*: Applied once at activation tick via `scenario_executions` (`Idempotency-Key` guarded).
  - *Sustained Regime / Decay*: Spreads impact over `duration_ticks`, optionally boosting `volatility_multiplier` (`e.g. 2.5x`) and shrinking `liquidity_multiplier` (`0.4x`), with optional gradual mean-reversion curve (`recovery_curve_json`).
- **Secondary Propagation Automatic:** Whenever underlying Equities, Commodities, Bonds, Properties, or `USD/INR` move from a scenario shock, **Layer 5–7 recalculations automatically reprice REITs, DCF Bonds, Mutual Funds, and ETFs** inside the exact same tick—keeping cross-asset consistency guaranteed without manual overrides per ETF/MF.

```mermaid
sequenceDiagram
  actor Admin
  participant UI as "Admin Scenario Studio"
  participant API as "Admin API + Auth Guard"
  participant SCN as "Scenario Engine"
  participant SIM as "Market Simulation"
  participant COM as "News & Notifications"
  participant WS as "Socket.IO"

  Admin->>UI: Preview Scenario Effects (Dry Run)
  UI->>API: POST /api/v1/admin/scenarios/:id/preview
  API-->>UI: Estimated Price/Index/NAV Deltas (Zero DB Mutation)
  Admin->>UI: Activate Scenario + Publish Optional News
  UI->>API: POST /api/v1/admin/scenarios/:id/trigger (Confirm + Idempotency Key)
  API->>SCN: Lock & Record scenario_executions
  opt Publish Announcement Linked
    SCN->>COM: Mark news_articles is_published = true, impact_applied = true
  end
  SCN->>SIM: Execute Authoritative Tick Shocks Across Target Layers -> Derived NAVs
  SIM->>WS: Broadcast scenario:started + news:published + market:tick
```

---

## 15. Admin Control System

A dedicated authenticated **Admin Studio** replaces the prototype's insecure browser console hooks (`window.BlackSwanMarket`), mapping every operation to audited `/api/v1/admin/*` endpoints:

| Control Module | Required Operations | Guardrails & Confirmation |
|---|---|---|
| **Session & Capital** | Create/configure session, edit pre-start `initialCapital`, `defaultFeeRate`, `propertyExitFeeRate`, start/pause/resume/end competition, reset sandbox session | `SUPER_ADMIN` required for capital/reset; reset blocked unless confirmed by typing session code |
| **Clock Controls** | Configure `minutesPerSimMonth`, tick interval, pause/resume clock, manually advance `simMonth` / round | Confirm required on manual advance (shows which coupons/maturities/SIPs will execute) |
| **Market & Instrument Controls** | Set global `marketStatus` (`OPEN \| EMERGENCY_TRADING \| FROZEN \| CLOSED`) with public `statusReason`; freeze/unfreeze specific instruments; adjust property/REIT/ETF/crypto parameters | Reason mandatory; emergency `FROZEN` broadcasts immediately to all teams |
| **Fixed Income & Desk Policy** | Shift yield curve (`repo`, `2-4Y`, `5-9Y`, `10Y+`, `globalCreditSpreadShiftBps`), update bond rating/spread, force bond call, trigger Bond/MM default + recovery %, toggle `bondSettlementDelay`, `fdWithdrawalRestricted`, `mmSettlementDelay`, `mfSettlementDelay`, `forexSpreadMultiplier` | Confirmation modal on bond/MM default & settlement freezes |
| **Scenario Studio** | CRUD scenarios & multi-asset effects, dry-run preview impact calculator, schedule by tick/simMonth, trigger/pause/end active scenario, inspect execution history | Confidential isolation; dry-run preview mandatory UX before trigger |
| **News, Calendar & Broadcasts** | Create/publish/retract news articles (separate from scenario engine unless explicitly linked), CRUD Economic Calendar events, release macro actuals (`status -> RELEASED`), send emergency alert banner or targeted/global notifications, toggle `tickerConfig` | Cannot leak unpublished drafts; calendar actual release triggers notifications |
| **Teams, Users & Monitoring** | Seed/import participant CSV, assign team memberships, inspect live cash/holdings/open orders/error logs, review immutable `admin_actions`, run ledger reconciliation check (`verifyAllTeamBalances`) | Read-only financial monitoring (`Admins` cannot place team trades); `SUPER_ADMIN` dual-confirmation for manual cash reconciliation adjustment |

---

## 16. Realtime Architecture

### 16.1 Transport Selection: Socket.IO + Snapshot Catch-Up
WebSockets via **Socket.IO (v4)** with Redis adapter is chosen over Server-Sent Events (SSE) for bi-directional room authorization, ping/latency measurement (`GET /diagnostics` -> real RTT instead of hardcoded `12ms`), automatic reconnection, and binary/JSON batching at ~100 concurrent sockets.

### 16.2 Authorized Rooms & Subscriptions
On WS handshake (`auth: { token }`), the server binds each socket after verifying JWT:
- `session:<sessionId>` — Public market state (ticks, status, clock, news, calendar, leaderboard).
- `team:<teamId>` — Private team state (order fills, limit triggers, settlements, team balance updates). **Server validates JWT `teamId`; client cannot join arbitrary `team:*` rooms.**
- `user:<userId>` — Personal inbox events (notification read sync, preference updates, alert triggers).
- `admin:<sessionId>` — Admin-only telemetry, scenario pre-triggers, error alerts.

### 16.3 Canonical Event Catalogue (All Include `eventId`, `seq`, `serverTimeUtc`, `simMonth`)

| Event Name | Room Scope | Payload Structure (Summary) |
|---|---|---|
| `market:tick` | `session:<id>` | `{ tickCount, simMonth, nextTickAt, marketStatus, prices: [{ symbol, price, absChange, pctChange, volume, nav?, premDiscPct?, ytmPct?, yieldPct?, bid?, ask?, frozen? }], indices: { NIFTY50, SENSEX, FX_SIM, REALTY } }` |
| `market:status` | `session:<id>` | `{ marketStatus, statusReason, deskFlags: { fdWithdrawalRestricted, bondSettlementDelay, ... } }` |
| `clock:updated` | `session:<id>` | `{ currentSimMonth, simRound, roundLabel, dayCounter, minutesPerSimMonth, isPaused, lastTickAt, nextTickAt }` |
| `ticker:updated` | `session:<id>` | `{ config, customItems }` |
| `etf:nav_updated` | `session:<id>` | `{ updates: [{ symbol, nav, currentPrice, premDiscPct }] }` (included/linked on tick) |
| `scenario:started` | `session:<id>` | `{ executionId, publicTitle, category, startedTick }` *(internal triggers omitted)* |
| `scenario:ended` | `session:<id>` | `{ executionId, endedTick }` |
| `news:published` | `session:<id>` | `{ article: { id, headline, description, category, region, severity, impactStatus, affectedSectors, affectedStocks, publishedAt } }` |
| `news:impact_applied` | `session:<id>` | `{ articleId, impactStatus: "Impact applied" }` |
| `calendar:released` | `session:<id>` | `{ eventId, actualValue, status: "RELEASED", reactionSummary }` |
| `order:submitted` | `team:<id>` | `{ orderId, clientOrderRef, symbol, side, orderType, status, placedBy }` |
| `order:updated` | `team:<id>` | `{ orderId, status, filledQty, execPrice, fee, exitFee, reason? }` |
| `order:rejected` | `team:<id>` | `{ orderId, errorCode, message }` |
| `portfolio:updated` | `team:<id>` | `{ availableCash, reservedCash, totalPortfolioValue, totalPnL, returnPct, changedSymbols: [...] }` |
| `settlement:credited` | `team:<id>` | `{ txnType, refId, symbol, netCashChange, summaryMessage }` |
| `notification:created` | `user:<id>` / `team:<id>` | `{ notification: { id, category, priority, title, description, destinationRoute, createdAt } }` |
| `alert:triggered` | `user:<id>` / `team:<id>` | `{ alertId, symbol, condition, threshold, currentPrice }` |
| `leaderboard:updated` | `session:<id>` | `{ tickCount, standingsSummary: [...], capturedAt }` |

### 16.4 Ordering, Deduplication & Disconnect Recovery
- Every room maintains a monotonically increasing `seq` (`Redis INCR`).
- Clients store `lastSeqByRoom[room]`. On reconnect (or if `incoming.seq !== lastSeq + 1`), client triggers `GET /api/v1/bootstrap/resync` (or view refresh queries) before resuming delta application; duplicate `eventId`s in client state are ignored idempotently.

---

## 17. Frontend Service Layer

### 17.1 Target Modular Service Architecture
Preserve all visual components (`CardUI`, `BadgeUI`, `AssetLogos`, `Charts`, `MaharashtraMapWidget`, 25 view layouts) while replacing direct state mutation in `js/market-state.js` and `js/trading-engine.js` with thin services:

| Service Module | Responsibility | Migrated Frontend Consumers |
|---|---|---|
| `ApiClient` | Central `fetch` wrapper, `Authorization` header injection, automatic single-flight token refresh on `401`, structured `ApiError` normalization, `Idempotency-Key` UUID generator | All Services |
| `AuthService` | Login/logout, session restoration on boot, role/team context, theme/CRT & notification preference persistence | `app.js`, `#view-settings`, Top Header (`teamName` + `rank` sync) |
| `RealtimeManager` | Socket.IO lifecycle, room subscription, exponential backoff (`1s..30s`), sequence-gap resync trigger, online/offline indicator pill | Global Chrome, `QueryCache` |
| `QueryCache` / `AppStore` | Holds hydrated read-only state slices (`catalog`, `latestQuotes`, `portfolioSummary`, `clock`, `openOrders`, `notifications`), dispatches granular subscribers so typing inputs & charts aren't destroyed | All 25 Views |
| `MarketDataService` | Hydrates 175-instrument catalog, directory, glance analytics, historical candles, crypto orderbook, network graph, stock comparison | `MarketsUI`, `MarketGlanceUI`, `StockDetailUI`, `StockCompareUI`, `StockIntelligenceGraphUI`, all market UIs |
| `TradingService` & `OrderService` | Calls `/trading/preview`, places/cancels orders with `Idempotency-Key`, manages MF/FD/SIP/MM endpoints; forbids local cash/holding mutation | `#order-confirm-modal`, `CryptoUI`, `EtfUI`, `MutualFundsUI`, `FixedIncomeUI`, `MoneyMarketUI`, `RealEstateUI`, `CommoditiesUI`, `ForexUI` |
| `PortfolioService` | Fetches summary, positions, allocation history, paginated transactions, filtered CSV downloads | `DashboardUI`, `PortfolioUI`, `TransactionsUI`, Header |
| `WatchlistService` | CRUD watched symbols, pin toggle, notes (`PATCH`), and price alert rules | `MarketsUI` (Watchlist), Detail Watchlist buttons |
| `NewsService`, `CalendarService`, `NotificationService` | Manages news feed + read/bookmark sync, macro calendar queries, notification bell count, read-all/archive mutations | `NewsIntelligenceUI`, `EconomicCalendarUI`, `NotificationsUI` |
| `LeaderboardService` & `AdminService` | Authoritative standings view; Admin Studio API calls (isolated in `/admin` bundle/guard) | `MarketsUI` (`Leaderboard`), `/admin` |

### 17.2 Mandatory Frontend Fixes During Backend Wiring (Zero UI Redesign)
While swapping mock engines for `ApiClient`, address the exact defects caught in Section 3:
1. Replace hardcoded HTML `QUANT_07`, `#7` leaderboard badge, static `#rules-market-status`/rulebook, and static `CONFIRM EQUITY ORDER` modal title with reactive store bindings.
2. Add confirmation flow (or explicit 1-click preference) & proper HTML `disabled` state on `#crypto-submit-btn`; fix `Crypto` property lookups (`tier`, `decimals`) in `app.js` and `markets-ui.js`.
3. Fix canvas chart mount bugs in `etf-ui.js`, `mutual-funds-ui.js`, and `money-market-ui.js` (pass canvas ID string, bind candle series response cleanly).
4. Fix `dashboard-ui.js` bugs: read `.currentPrice` on Forex ticker/card, bind `Portfolio Value` bars & `Total Assets` SVG to `/portfolio/history?tf=...`, fix hover tooltip to show hovered snapshot value, read `netCashChange` for RE income rows.
5. Fix `stock-compare-ui.js:791` (`prof.riskClassification`), include Mutual Funds & Indices in Command Palette, fix `filterTransactionsCSV` to pass active filters to `/transactions/export.csv`, escape `title`/`description` in `notifications-ui.js`, and fix Theme selector in `build_bulletproof_app.cjs` (`classList` toggle instead of overwriting `body.className`).

---

## 18. Authentication and Security

### 18.1 Competition Authentication Model
- **Recommended Auth:** Pre-seeded organizer-issued **Participant Credentials** (`username` + strong one-time password / PIN issued per participant, bound in `team_memberships` to their assigned team and `sessionCode`) + separate **Admin / Super Admin Credentials** (mandatory long password + optional TOTP 2FA). Allows fast 50–100 user morning onboarding without public self-registration chaos.
- **Passwords & Tokens:**
  - Hash passwords with **`argon2id`** (`memoryCost >= 65536`, `timeCost >= 3`).
  - Issue short-lived JWT access tokens (`15m`, memory-only on client) paired with `HttpOnly; Secure; SameSite=Strict` refresh token cookies (stored hashed in Redis/DB with rotation & reuse detection).
- **Rate Limiting:** Global IP limit (`120 req/min`), strict Auth limit (`5 failed attempts / 5 min / account+IP`), Trading endpoint limit (`30 orders/min/user`, `60/min/team`).
- **Validation & Input Sanitization:** Strict Zod schemas stripping unknown keys; explicit string escaping across every template literal (fixing unescaped `n.title`/`n.description` in `notifications-ui.js`); parameterized queries via Prisma/pg (zero SQL string interpolation).
- **Anti-Cheat / Zero Trust Checklist:**
  - Reject any request attempting to pass `teamId`, `cash`, `price`, `fee`, `realizedPnL`, or `status` overrides from client payloads.
  - Remove `window.BlackSwanMarket`, `window.updateMarketPrices`, `window.MarketState`, `window.TradingEngine` mutations from participant client builds.
  - Never send draft/untriggered scenarios, unreleased `economic_calendar_events.actual_value`, or future scheduled news (`triggerOnTick > currentTick`) to participant API responses or WS rooms.
  - Log every Admin state mutation, login failure, and rejected unauthorized (`403`) call to `audit_logs` with IP and timestamp.

---

## 19. Concurrency and Data Integrity

With 50–100 participants sharing 10–20 team accounts, concurrent mutations on the same team cash balance, holdings, and instrument supply MUST remain strictly ACID.

### 19.1 Concurrency Hazard Matrix & Mitigations

| Concurrent Scenario | Risk Without Protection | Mandatory Backend Mitigation |
|---|---|---|
| **Two teammates submit BUY orders simultaneously** | Both read ₹10L free cash before either writes -> balance goes negative | `SELECT * FROM team_accounts WHERE team_id = $1 FOR UPDATE` serializes cash mutations for that team; second transaction reads post-first-order `freeCash` and cleanly fails with `409 INSUFFICIENT_CASH` if short. |
| **Parallel SELL of same holding** | Both check `quantity = 50` and sell `40` each (`-30` net) | `SELECT * FROM portfolio_holdings WHERE team_id = $1 AND instrument_id = $2 FOR UPDATE` locks row + deducts/checks `quantity - locked_quantity >= sellQty`. |
| **BUY executes while teammate edits/cancels LIMIT order** | Double-spend of released reserve cash vs fill | Both `placeOrder`, `cancelOrder`, and `processLimitOrders` lock `orders` + `team_accounts` in fixed order; `cancelOrder` checks `status = 'OPEN'` after lock acquisition, returning `409 ORDER_ALREADY_FILLED` if filled first. |
| **Market tick / Admin scenario shifts price during user order confirmation** | Participant confirms BUY at `₹1,450`, tick jumps to `₹1,620` before POST arrives | Request carries `expectedQuoteVersion` (or optional `maxSlippagePct`). If `market_prices.version !== expectedQuoteVersion` AND price moved beyond configured tolerance (or `MARKET` vs stale price flag enabled), return `409 STALE_PRICE_CONFLICT` with latest quote. |
| **Simulation pause / freeze occurs while orders are in flight** | Trade executes during frozen market | Trading DB transaction locks `market_status_states` (shared read / version check) and aborts if status changed to `FROZEN` or `CLOSED`, returning `423 MARKET_FROZEN`. |
| **Participant clicks Confirm twice or retries after timeout** | Duplicate order execution / double fee charge | Every mutating endpoint requires `Idempotency-Key` stored under `UNIQUE(team_id, idempotency_key)` (or cached response snapshot in `orders` / `idempotency_records`). Replay returns identical `201` result; different payload with same key returns `409 DUPLICATE_IDEMPOTENCY_CONFLICT`. |
| **Multi-leg Bond SIP executes when last bond leg lacks cash/supply** | Partial SIP fill debits cash unevenly across basket | All 4 SIP bond fills share ONE PostgreSQL `$transaction`; if non-optional failure occurs, whole instalment rolls back atomically. |

### 19.2 Deadlock-Free Canonical Lock Ordering
Whenever any transaction touches multiple rows (`TradingEngine`, `TickEngine`, `Scheduler`), PostgreSQL `FOR UPDATE` locks MUST always be acquired in strict ascending order:
1. `market_status_states` (session check)
2. `market_prices` rows ordered ascending by `instrument_id` (plus supply counters on Properties/REITs/Bonds/MM)
3. `team_accounts` ordered ascending by `team_id`
4. `currency_balances` ordered ascending by `currency_code`
5. `portfolio_holdings` ordered ascending by `instrument_id`
6. `orders` ordered ascending by `id`

---

## 20. Charts and Historical Data

### 20.1 OHLCV & Snapshots Replacement Plan
In the prototype, `market-state.js` seeds 90 deterministic `Mulberry32` pre-event candles (`buildInitialHistory`) for stocks, commodities, properties, REITs, bonds, FX anchors, and 30 bars for ETFs/MFs/MM, while Crypto starts with 1 candle (`EVENT_OPEN`).
- **Backend Ownership:** Boot session initialization seeds configurable pre-event history cleanly into `historical_candles` (tagged `event_id = 'PRE_SESSION_SEED'` vs live bars tagged `'LIVE_TICK'` or `<scenario_execution_id>`) so **no client fabricates candles**. Every live 2-minute tick closes the active `2M` bucket and triggers aggregate rollups into `5M`, `15M`, `30M`, and `1H` buckets.
- **Canonical OHLCV Schema (`GET /api/v1/instruments/:symbol/candles`):**
```json
{
  "symbol": "RELIANCE",
  "timeframe": "15M",
  "bars": [
    { "t": 1797760800000, "o": 2840.00, "h": 2852.10, "l": 2837.50, "c": 2849.75, "v": 142500, "eventId": null },
    { "t": 1797761700000, "o": 2849.75, "h": 2860.00, "l": 2810.00, "c": 2818.40, "v": 389200, "eventId": "scn-oil-01" }
  ]
}
```

### 20.2 Frontend Visualization Alignment Fixes
1. **Fix Canvas Binding Bugs:** `etf-ui.js`, `mutual-funds-ui.js`, and `money-market-ui.js` MUST pass canvas ID strings (e.g., `'etf-detail-chart-canvas'`) to `StockMarketChart` and supply normalized `.bars` arrays rather than calling undefined `.setData(...)`.
2. **Harmonize Timeframe Labels:** Standardize ETF (`1H/3H/6H/Full Event` currently mapped to `15M/30M/1H/1D`) and Forex (`1M/5M/15M/1H/Event Session`) controls so labels match exact API `tf` query parameters.
3. **Portfolio Equity & Allocation Charts (`#view-dashboard`, `#view-portfolio`):**
   - Backend records `portfolio_snapshots` (`{ timeUtc, simMonth, totalPortfolioValue, availableCash, reservedCash, investedValue }`) for each team per tick (and on significant fill milestones).
   - `DashboardUI` `Portfolio Value` stacked bar chart binds directly to `/api/v1/portfolio/history` (fixing missing `snap.totalValue`/`snap.cash` keys and hardcoded `['09–10'...'15–16']`), `Total Assets` obeys `perfRange` (`1H`, `3H`, `6H`, `FULL`), and `onDashboardChartHover` computes/displays the actual hovered point value and timestamp instead of `startingCap`.
4. **Missing / Insufficient Observations:** When `bars.length < indicatorPeriod` (`RSI(14)`, `MACD(12,26,9)`, `SMA(100/200)`, `Correlation >=4 ticks`), backend/frontend cleanly return `null` / `INSUFFICIENT` badges instead of zero-padding or extrapolating.

---

## 21. News, Calendar and Notifications

### 21.1 Strict Decoupling: News vs Scenario Engine
- Publishing an article (`POST /api/v1/admin/news`) creates a participant-visible entry in `news_articles` and pushes `news:published` over Socket.IO. **Publishing news NEVER automatically alters market prices** unless the Admin explicitly links and triggers a `scenario_definition` (at which point Scenario Engine sets `news_articles.impact_applied = true` and emits `news:impact_applied`).
- News categorization normalizes `region` (`India`, `North America`, `Europe`, `Middle East`, `East Asia`, `Southeast Asia`, `Global`), fixing the prototype's Global Situation Room bug where uncategorized news defaulted off-map to `'Global'`.
- `NewsIntelligence` Cross-Asset Sentiment Monitor replaces hardcoded `0` values for `Money Market` (avg 365D yield delta bps), `Mutual Funds` (avg NAV % move across 18 funds), and `ETFs` (avg price % move across 24 ETFs) with live server series.

### 21.2 Economic Calendar Unification
- Resolves the prototype collision between `ForexData.ECONOMIC_CALENDAR_TEMPLATE` (`CAL-01..12` with 12h labels & mislabelled `IN`/`🇮🇳` for EUR/GBP/JPY) and `EconomicCalendarEngine` (`ECAL-*` with 24h labels). All events unify into `economic_calendar_events` with valid ISO country codes (`IN`, `US`, `EU`, `GB`, `JP`, `CN`, `GLOBAL`), canonical 24h + UTC/simMonth sorting, and visibility flags:
  - Confidential hidden Black Swan triggers (`is_visible_to_participants = false`) MUST NOT enter `/api/v1/calendar` participant responses.
  - `actual_value` and `reaction_summary` are ALWAYS redacted (`null`) in participant API responses while `status IN ('SCHEDULED', 'DELAYED', 'CANCELLED')`, revealed strictly upon `RELEASED`.

### 21.3 Full Notification Pipeline (Replacing Unwired Prototype Engine)
- Fixes the broken prototype `notifications-engine.js` (`global.MarketEngine.subscribe` dead reference) by making the backend **Notification Service** the single producer persisting rows into `notifications` + per-user `notification_reads` across all **8 categories**:
  1. `Trading & Orders` (fills, partial fills, limit triggers, rejections, insufficient cash/holdings, cancellations)
  2. `Portfolio & Investments` (P&L threshold +/-5% crossed, coupons, REIT/rental credits, bond/FD/MM maturities, SIP fills/skips)
  3. `Market Alerts` (user `price_alerts` triggered, high volatility / circuit halt)
  4. `News & Economic Events` (`CRITICAL`/`HIGH` breaking news, macro calendar actuals released)
  5. `Competition & Leaderboard` (rank tier changes, top-3 entry/exit)
  6. `Team Activity` (teammate placed/cancelled order with actor attribution)
  7. `Event & Schedule` (session start/pause/resume, 15m MF dealing window reminders)
  8. `System & Account` (WS reconnect notice, Admin broadcast, security events)
- Deduplication enforced by unique `(session_id, user_id, dedup_key)` constraint; HTML escaping mandatory in all frontend renders.

---

## 22. Leaderboard and Competition

### 22.1 Authoritative Ranking Calculation
- Replaces `PortfolioEngine`'s 49 local synthetic `PEER_NAMES` bots with authoritative rankings over real database `teams` (`WHERE session_id = $1 AND status = 'ACTIVE'`, optionally including `is_synthetic_bot = true` ONLY if Admin configures `leaderboard_mode = 'PRACTICE_WITH_BOTS'`).
- Computes rankings directly using the same valuation helper as `PortfolioService` (guaranteeing team portfolio value shown on Dashboard matches Leaderboard to the paisa).
- **Tie-Breaking Policy (Explicit Rule Replacing Prototype Bias):**
  Instead of the prototype's `isUser ? -1 : 1` rule that forced the current viewer to Rank `#1` at `₹10,00,000` ties:
  1. Primary: `totalPortfolioValue` descending (equivalently `returnPct` descending when capital is equal).
  2. Secondary *(TBD Organizer Sign-Off — Recommended)*: `realizedPnL + totalIncomeEarned` descending, then earliest last-winning-trade timestamp ascending, with identical rank number shared when ties remain exact at start (`t=0`: all `20` teams tied at `#1`).
- **Tiers (Preserving Prototype Labels):** Rank `#1` `Grandmaster`, `#2–#3` `Master`, `#4–#10` `Diamond`, `#11–#25` `Platinum`, `#26+` `Contender`.
- **Snapshot & Final Settlement:** Captured every tick into `leaderboard_snapshots`, frozen cleanly when `simulation_sessions.status = 'ENDED'` after settling pending queues/halt checks per event close policy. Sidebar leaderboard badge reads `leaderData.yourTeam.rank` rather than static `#7`.

---

## 23. Asset Metadata and Logos

- **Static Logo Inventory Consolidation:** Consolidates the 35 on-disk SVGs under `assets/logos/` (`20` stocks incl. `M_M.svg` for `M&M`, `10` crypto coins, `5` flags) and the Base64 catalog in [js/asset-logos.js](file:///c:/meow/mehh/js/asset-logos.js) into cacheable static assets (`/assets/logos/...`, `Cache-Control: public, max-age=86400, immutable`).
- **Metadata Separation:** `instruments` + `instrument_metadata` store `logo_asset_path`, `category_palette_key`, `property_thumbnail_type` (or static SVG endpoints for the 36 properties & 3 REITs rather than re-sending SVG strings in tick WebSocket payloads).
- **Tick Payloads Stay Lean:** Live `market:tick` WebSocket messages transmit only `symbol` + numeric changes (`price`, `absChange`, `pctChange`, `nav`, `volume`) — frontend joins against cached `QueryCache.catalog` for display name, sector, issuer, and logo.

---

## 24. Error Handling

### 24.1 Canonical API Error Envelope
All non-2xx API responses MUST return this deterministic structure without exposing stack traces, SQL errors, or internal file paths:
```json
{
  "error": {
    "code": "INSUFFICIENT_CASH",
    "message": "Order requires ₹45,045.00 including 0.1% fee, but free team cash is ₹38,200.00.",
    "details": { "requiredInr": 45045.00, "freeCashInr": 38200.00, "reservedCashInr": 12000.00 },
    "retryable": false,
    "traceId": "req-7c2f91b0"
  }
}
```

### 24.2 Error Code Catalogue & Client Behavior

| HTTP | Error Code | Trigger Condition | Retryable | Frontend UX Behavior |
|---:|---|---|:---:|---|
| `401` | `UNAUTHENTICATED` | Missing, expired, or revoked access JWT | Auto-once | Silently call `/auth/refresh`; on failure redirect to Login view preserving deep-link target. |
| `403` | `FORBIDDEN` | Role insufficient (`PARTICIPANT -> /admin/*`) or wrong `team_id` | No | Toast permission denial + log telemetry; strip inaccessible UI controls. |
| `404` | `UNKNOWN_INSTRUMENT` | Symbol/ID not in session catalog | No | Render empty/not-found banner with `Back to Markets` action. |
| `400` | `INVALID_QUANTITY` / `INVALID_PRICE` | Negative/fractional violation, below `minOrderQty` / `minInvestment`, bad step | No | Inline red field hint next to input (`#trade-error-box`); re-enable form button. |
| `409` | `INSUFFICIENT_CASH` | `totalDebit > freeCash` | No | Inline error showing `availableCash - reservedCash`; offer jump to Cash/Open Orders to cancel locks. |
| `409` | `INSUFFICIENT_HOLDINGS` / `INSUFFICIENT_SUPPLY` | `sellQty > availableQty` or `buyQty > deskSupply` | No | Inline error showing locked vs available shares/units/sq.ft. |
| `423` | `MARKET_CLOSED` / `MARKET_FROZEN` / `SIMULATION_PAUSED` | Trading attempted during halted/paused/ended session | No | Disable submit CTA globally across all markets; display status reason banner. |
| `423` | `INSTRUMENT_SUSPENDED` / `SETTLEMENT_DELAY_ACTIVE` | Asset `frozen`, `matured`, `defaulted`, or desk delay toggle ON | No | Show asset/desk status pill error; preserve form values. |
| `409` | `STALE_PRICE_CONFLICT` | Market tick shifted price since preview (`expectedQuoteVersion` mismatch) | User retry | Refresh quote & preview inside confirmation modal with `"Price Updated — Review & Confirm"`. |
| `409` | `DUPLICATE_IDEMPOTENCY_CONFLICT` / `ORDER_ALREADY_FILLED` | Same `Idempotency-Key` with different payload, or concurrent cancel after fill | No | Refresh orders/portfolio cache from server and notify actual outcome. |
| `409` | `SCENARIO_UNAVAILABLE` | Admin tries to trigger completed/cancelled scenario | No | Refresh scenario list in Admin console and warn staff. |
| `429` | `RATE_LIMITED` | Sliding threshold exceeded (`Retry-After` header) | Backoff | Show `"Too many requests — retrying in Ns"` countdown toast. |
| `500` | `INTERNAL_SERVER_ERROR` | Unexpected unhandled exception | Bounded retry | Generic `"Temporary server error (Ref: traceId). Your balance was not altered."` toast; page error log. |

---

## 25. Performance and Scalability

### 25.1 Capacity Target & Resource Sizing
- **Load Profile:** 50–100 concurrent participants, ~1–5 orders/sec average bursts (up to 40–60 orders/sec immediately after a Black Swan news release), 1 tick broadcast every 120s over ~100 WebSockets.
- **Recommended Deployment Capacity:** 1 App container (**2–4 vCPU, 4 GB RAM** Node/Fastify + Socket.IO + BullMQ worker, or split API + Worker containers on same host), **PostgreSQL 16** (2 vCPU, 4 GB RAM, SSD, connection pool max 25 via PgBouncer/Prisma), **Redis 7** (512 MB RAM).

### 25.2 Optimization Strategies
1. **Batch Market Updates & Zero N+1 Lookups:** Tick worker computes all 175 instruments + 2 indices inside memory in `< 50 ms`, commits bulk `UNNEST` PostgreSQL update + `price_snapshots` copy in one transaction, caches compressed snapshot JSON in Redis (`bs:session:<id>:snapshot`), and emits **one** `market:tick` WebSocket frame (~15–20 KB JSON) per tick instead of 175 individual socket messages.
2. **Database Indexing:** Composite indexes on `(session_id, team_id, status)` for `orders`, `(session_id, team_id, occurred_at DESC)` for `transactions`, and `(session_id, instrument_id, timeframe, bucket_start DESC)` for `historical_candles` ensure `< 10 ms` queries.
3. **Frontend DOM Surgical Updates:** Fix prototype input-focus loss in `transactions-ui.js`, `etf-ui.js`, `mutual-funds-ui.js`, `crypto-ui.js`, and `commodities-ui.js` by debouncing search (`150 ms`) and updating only table `<tbody>`/summary metric nodes instead of wiping full section `innerHTML` on every keystroke or `1s` countdown tick (which currently only updates `.sim-tick-countdown` cleanly). Cache `<canvas>` `Chart` instances across live ticks.

---

## 26. Testing Strategy

### 26.1 Test Pyramid & Automated Coverage Requirements

| Test Tier | Target Scope & Concrete Scenarios | Tooling |
|---|---|---|
| **Unit Tests** | Exact `Decimal.js` assertions matching existing math: `FixedIncomeMath` (DCF, YTM Newton-Raphson, Macaulay/Modified Duration, FD quarterly compounding & penalties), `MoneyMarketEngine` (`DISCOUNTED` vs `SIMPLE_INTEREST` 365D), `ForexEngine` cross-rates zero triangular arbitrage, `TradingEngine` fee/exit-fee/cost-basis formulas, `PortfolioEngine` zero double-counting invariant, `Leaderboard` ranking tie-breakers. | Vitest / Node Test Runner |
| **Integration Tests (Real PostgreSQL + Redis)** | Order lifecycle (`MARKET`, crossing `LIMIT`, queued `LIMIT` + tick trigger, cancel release), Bond SIP multi-leg rollback on last leg failure, Mutual Fund 15m dealing window settlement + rejection at window, Property 2% exit fee deduction, Idempotent coupons/maturities/rentals across simulated worker restart, RBAC 403 tests & non-leakage check (verify zero scenario/calendar leaks in participant JSON). | Vitest + Supertest + Testcontainers |
| **Concurrency Race Tests** | 5 concurrent teammate threads attempting `BUY` when `freeCash` covers only 2 orders (assert `3` cleanly return `409`, `freeCash >= 0`, exact ledger sum); parallel `SELL` against shared holding; simultaneous `cancelOrder` vs tick `processLimitOrders` match; duplicate `Idempotency-Key` replay under concurrent requests. | Vitest + `Promise.allSettled` |
| **End-to-End Tests** | Multi-browser simulation: Team A (2 members) & Team B login -> Team A Member 1 buys `RELIANCE`, `GOLD`, `ETF-EQ-01`, `USD/INR`, `RES-001`, books FD & MF subscribe -> Member 2 sees instant live portfolio/activity update -> Admin triggers Oil Crisis Scenario + publishes News -> ETF/MF/Commodity/Equity charts update & Leaderboard re-ranks -> Team A sells `RES-001` verifying 2.1% fees -> Admin pauses/resumes/ends event. | Playwright (`chromium`) |
| **Failure & Chaos Tests** | Kill worker mid-tick (verify no half-committed tick or duplicate settlement); disconnect WebSocket during shock (verify gap-resync catches missed seq frames); DB transient error returns safe `500` envelope; frontend static-HTML fallback behavior. | Playwright + Scripted harness |
| **Existing Prototype Verification Upgrade** | Fix [check_script_syntax.cjs](file:///c:/meow/mehh/check_script_syntax.cjs) to `process.exit(1)` on syntax error; upgrade [verify_view_ids.cjs](file:///c:/meow/mehh/verify_view_ids.cjs) for bidirectional route verification across all 25 views & `*-root` elements; upgrade [test_runtime_sandbox.cjs](file:///c:/meow/mehh/test_runtime_sandbox.cjs) to render all 25 views & catch `NaN`/`undefined`. | Node scripts (`npm run verify`) |

---

## 27. Deployment and Event Operations

### 27.1 Deployment Topology
- **Architecture:** Single well-provisioned Linux VM (e.g., 4 vCPU / 8 GB RAM VPS close to competition venue region) running Docker Compose (`caddy` TLS proxy -> `api` Fastify container, `worker` BullMQ simulation container, `postgres` 16 with persistent volume, `redis` 7), OR Frontend static assets (`index.html` / [vercel.json](file:///c:/meow/mehh/vercel.json)) on Edge CDN pointing `VITE_API_BASE` / `API_ORIGIN` to the HTTPS backend domain (with strict CORS allowlist).
- **Environment & Secrets:** Inject via `.env` / platform secret manager (never committed): `DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CORS_ORIGIN`, `ADMIN_TOTP_ENCRYPTION_KEY`, `SESSION_DEFAULT_PRNG_SEED`. Enforce `NODE_ENV=production` + TLS 1.3 (`wss://`, `https://`).
- **Migrations & Backups:** Versioned Prisma SQL migrations run cleanly pre-deploy (`prisma migrate deploy`); automated `pg_dump --format=custom` backup every **15 minutes** to off-host object storage during competition hours + zero-downtime health probe `GET /api/v1/health` verifying DB & Redis ping.
- **Rollback Plan:** Tagged container digests; keep backward-compatible additive migrations so rolling back `api`/`worker` image restores previous stable build within `< 2 min`; never run destructive `DROP` migrations during event day.

### 27.2 Event-Day Operations Runbook
1. **T-24 Hours (Setup & Rehearsal):** Deploy production stack; run migration & seed scripts; import final team roster CSV + verify team capital (`₹10,00,000.00`), 175 instruments, initial 90-bar seeds, calendar events, and confidential scenarios; run full 10-team load test & snapshot restore drill; reset clean pre-event state.
2. **T-1 Hour (Pre-Opening):** Verify `simulation_sessions.status = 'DRAFT'` or `'PAUSED'`, `market_status = 'CLOSED'`; confirm participants can log in, see team name/members, browse Markets/Watchlist/Calendar, and confirm WS green status without trading yet.
3. **Market Open (Event Start):** Super Admin switches `simulation_sessions.status -> 'ACTIVE'`, `market_status -> 'OPEN'`, clock unpaused; initial session tick executes; verify all clients sync `nextTickAt`.
4. **Live Operation:** Staff monitor `/admin` telemetry (orders/min, failed orders, WS connections, queue lag, ledger audit checks); trigger scheduled/staged Black Swan scenarios; publish news & release Economic Calendar actuals (`ECAL-*`/`CAL-*`).
5. **Emergency Halt (If Needed):** Admin triggers `market_status = 'FROZEN'` or clock pause (`POST /admin/clock/pause`) with mandatory reason; all active trading locks atomically (`423`) and displays emergency banner until resolved.
6. **Event Close & Final Results Export:** Freeze markets (`CLOSED` -> expire/cancel unfilled `OPEN` orders per policy), finalize pending MF window/maturity sweeps per competition cutoff rules, run full DB reconciliation verification (`verifyAllTeamBalances`), lock `leaderboard_snapshots`, and export authoritative JSON/CSV final team standings, ledgers, and audit logs.

---

## 28. Implementation Roadmap

Each phase produces a testable vertical slice without breaking existing UI functionality.

### Phase 1 — Foundation, Database & Auth
- **Deliverables:** Fastify + TypeScript project scaffold, Prisma PostgreSQL schema (Section 7), migrations, `argon2id` auth + JWT/cookie RBAC, team roster seeder, initial catalog seeder (175 instruments + baskets + calendar), `/health` endpoint.
- **Dependencies:** Confirmed organizer decisions on auth credential format (#29.1) & initial teams list.
- **Frontend Changes:** Add Login modal/screen wrapper before `bootApp()`, `ApiClient` & `AuthService`, fix header hardcoded `QUANT_07` & theme class overwrite bug.
- **Testing:** Schema constraints, RBAC 401/403 suite, team isolation checks.
- **Acceptance Criteria:** 100 seeded accounts log in cleanly across 20 teams; `/admin/*` rejects participants cleanly (`403`).

### Phase 2 — Financial Core (Trading & Accounting Engine)
- **Deliverables:** Atomic Postgres transaction Trading Engine (`TradingEngine` port with `decimal.js`), `team_accounts`, `currency_balances`, `portfolio_holdings`, `holding_lots`, `cash_ledger_entries`, `orders`, `executions`, `transactions`, `Idempotency-Key` middleware, Preview/Place/Cancel/Portfolio/Ledger APIs.
- **Dependencies:** Phase 1 complete; sign-off on Limit fill price rule & FX bid/ask execution rule (#29.2–#29.3).
- **Frontend Changes:** Connect `TradingService`, `PortfolioService`, `OrderService`; fix Crypto confirmation modal + submit disable guard, Portfolio Activity market filter, filtered CSV export, modal title binding.
- **Testing:** Unit accounting invariants (`Total Portfolio Value - Initial Capital === Total P&L`), 10-thread concurrency race suite.
- **Acceptance Criteria:** Parallel team trades produce zero negative cash, zero oversells, and exact ledger reconciliation across all 10 asset classes.

### Phase 3 — Domain Lifecycles & Market Simulation Engine
- **Deliverables:** Server `MarketSimulation` worker (deterministic keyed PRNG, 12-layer causal tick sequence, derived ETF/MF/REIT/FX cross-rates), `simulation_clocks`, `historical_candles` rollup, idempotent sweeps (Coupons, Bond/FD/MM maturities, Bond SIP atomic legs, MF 15m dealing windows, RE rental cycles), `MarketDataService` & Chart Candle endpoints.
- **Dependencies:** Phase 2 complete.
- **Frontend Changes:** Connect all 10 market views & 11 detail pages to Market/Chart/Domain APIs; fix broken canvas mounts in `etf-ui.js`, `mutual-funds-ui.js`, `money-market-ui.js`; fix `dashboard-ui.js` Forex `currentPrice`, stacked bars, `perfRange`, and chart tooltip.
- **Testing:** Simulation engine determinism replay test, DCF/365D/compounding math parity tests vs existing prototype, candle rollup tests.
- **Acceptance Criteria:** Two independent browsers see identical live quotes, synchronized countdowns, working charts across all detail views, and automatic server-side coupon/rent/maturity payouts.

### Phase 4 — Frontend Watchlist, Research, Alerts, News, Calendar & Notifications
- **Deliverables:** Persisted Watchlists (`notes` + `pins`), Price Alert evaluator (`price_alerts`), unified Economic Calendar API + release trigger, News user read/bookmark sync, persisted 8-category Notification Service + fixed XSS-safe Notification UI.
- **Dependencies:** Phase 3 complete.
- **Frontend Changes:** Connect `WatchlistService` (add note input + price alert modal), `NewsService` (fix live MM/MF/ETF sentiment cards + region mapping), `CalendarService`, `NotificationService`, Command Palette Mutual Funds/Indices fix, `stock-compare-ui.js` `riskClassification` fix, `Users` preference persistence (`Theme`/`CRT`/Notifications).
- **Testing:** End-to-end Playwright CRUD for Watchlist/Alerts/News/Calendar/Notifications + verified zero leaked `actual_value` pre-release.
- **Acceptance Criteria:** Refreshing the browser preserves watchlist notes, alerts, theme preferences, bookmarks, notification read states, and portfolio data 100%.

### Phase 5 — Realtime WebSocket Delivery & Authoritative Leaderboard
- **Deliverables:** Socket.IO server + Redis adapter, room auth (`session`, `team`, `user`, `admin`), sequence numbering + resync endpoint, real-team `Leaderboard` computation + snapshot history.
- **Dependencies:** Phases 3 & 4 complete.
- **Frontend Changes:** Wire `RealtimeManager` & `LeaderboardService`; sync live rank in sidebar `#rank` badge (replacing hardcoded `#7`), Dashboard Team Progress widget, header balance/open-orders counters, and instant teammate order sync.
- **Testing:** Multi-tab live sync test, WS disconnect/reconnect sequence-gap recovery test.
- **Acceptance Criteria:** Teammate A's trade updates Teammate B's balance and holding table within `< 500 ms` without refresh.

### Phase 6 — Admin Control System & Black Swan Scenario Engine
- **Deliverables:** Protected `/api/v1/admin/*` routes, Scenario Studio engine (multi-target shock definitions, dry-run preview, scheduled & manual triggers, recovery curves, confidentiality guards), News/Calendar/Broadcast CMS, Team Account monitor, Audit Logs (`admin_actions`), Emergency Freeze.
- **Dependencies:** Phase 5 complete.
- **Frontend Changes:** Build clean Admin Console SPA view/bundle (isolated from participant JS); strip `window.BlackSwanMarket` / `window.updateMarketPrices` from participant client builds; wire `/api/v1/support/tickets` & live health diagnostics.
- **Testing:** RBAC negative tests (participant attempting scenario/admin call), multi-stage Black Swan propagation E2E test verifying scenario isolation pre-trigger -> shock -> ETF/MF/REIT NAV cascades -> News/Alert delivery.
- **Acceptance Criteria:** Admins can run an entire scripted + ad-hoc Black Swan day without server SSH or console commands; zero hidden scenarios ever leak in participant traffic.

### Phase 7 — Load Validation, Security Hardening & Event-Day Readiness
- **Deliverables:** Production Docker Compose + TLS + 15m automated DB backups, 100-user concurrency & k6 load benchmarks, expanded `npm run verify` (`check_script_syntax` failure exit, full 25-view render verification, unit/integration CI), organizer dry-run rehearsal & runbook.
- **Dependencies:** Phases 1–6 frozen.
- **Acceptance Criteria:** 100 virtual users sustain peak trading + tick shock bursts at `< 150 ms` p95 order latency with `0` reconciliation errors and clean backup recovery drill.

---

## 29. Risks and Open Questions

### Critical Open Product & Financial Decisions (Must Resolve Before Phase 2)
1. **Limit Order Fill Price Policy:** Prototype `TradingEngine.processLimitOrders()` fills triggered limit orders at `inst.currentPrice` (granting participants gap price improvement). Decide whether production executes at `inst.currentPrice` OR strictly at `order.limitPrice` (with surplus cash released on BUY).
2. **Forex Execution Pricing (`mid` vs `bid/ask`):** Prototype calculates `bidPrice`/`askPrice` + `forexSpreadMultiplier` visually in `ForexEngine` while `TradingEngine` fills all FX trades at `currentPrice` (mid). Decide whether production enforces `askPrice` on `BUY` and `bidPrice` on `SELL` (making widened crisis spreads economically binding).
3. **Forex Minimum Quantity & JPY Precision:** Prototype `forex-data.js` declares `minQty: 1` (`100` for `JPY/INR`) while `TradingEngine` accepts `0.01`. Confirm adopting `pair.minQty` + `5`-decimal UI display consistency for `JPY/INR`.
4. **ETF Expense Ratio Deduction & Intraday Liquidity:** Prototype deducts pro-rated `expenseRatioPct` from Mutual Fund NAVs, but omits it from `EtfEngine.runEtfsTick` and uses synthetic depth (`12 bps`) in `etf-ui.js`. Decide whether ETFs should deduct expense ratios similarly and use real seeded book liquidity.
5. **Leaderboard Tie-Breaker & Practice Bot Toggle:** Replace prototype's hardcoded user-wins-ties behavior (`isUser ? -1 : 1`). Confirm tie-breaker hierarchy (`realized + income` vs shared ranks) and whether `49` bot peers stay disabled during live competition.
6. **Continuous Session vs Hard Round Reset:** Clarify whether multi-round days (`ROUND 01`, `DAY 04/10`) carry portfolios forward across rounds or reset accounts/prices between rounds (`END_OF_ROUND` liquidation).
7. **Crypto Order Confirmation Modal:** Decide whether `#crypto-detail` should open `#order-confirm-modal` (consistent with every other asset class) or keep instant terminal execution behind an optional user toggle.
8. **Support Dispatch & TOTP 2FA Scope:** Clarify whether Support Tickets go to an Admin inbox tab and whether Admin accounts require hardware/TOTP 2FA while participants use organizer-issued credentials.

### Key Technical Risks & Mitigations
- **Client-Side Clock Drift & Tab Throttling:** Mitigated by server-only BullMQ ticks and `serverTimeUtc`-offset client countdowns.
- **Unintentional Cross-Asset Double Counting on Scenarios:** Mitigated by running automated post-tick reconciliation checks comparing `totalPortfolioValue - initialCapital` against `realized + unrealized + income + fdAccrued`.
- **Accidental Scenario Leakage in Bundles/Payloads:** Mitigated by storing scenarios exclusively server-side, returning sanitized public fields only when `is_published = true` / `status = 'ACTIVE'`, and automating API leak assertions in integration tests.

---

## 30. Glossary

| Term | Definition in Black Swan Platform |
|---|---|
| **Authoritative Ledger** | Append-only PostgreSQL `cash_ledger_entries` + `transactions` trail owned exclusively by the backend Accounting Engine; proves every change in team cash/holdings. |
| **Available Cash vs Free Cash** | `availableCash` is settled INR in `team_accounts`; `freeCash = availableCash - reservedCash` is spendable cash available for new trades after deducting `OPEN` limit BUY & `PENDING` MF reservations. |
| **Black Swan Scenario** | An Admin-configured or scheduled multi-asset disruption (macro, crisis, freeze, default, liquidity crunch) stored confidentially on the backend until triggered. |
| **Cross Pair (FX)** | Currency pairs without INR as quote (`EUR/USD`, `GBP/USD`, `USD/JPY`) whose mid rates derive strictly from INR anchors (`USD/INR`, `EUR/INR`, `GBP/INR`, `JPY/INR`) to prevent triangular arbitrage. |
| **DCF Pricing** | Discounted Cash Flow bond valuation implemented in `FixedIncomeMath`, discounting semi-annual coupons and principal using benchmark yield curve + rating/global/idiosyncratic spreads. |
| **Dealing Window (MF)** | Periodic simulated settlement cycle (`mfDealingWindowSimMonths = 0.5`, ~15 real minutes at `30m = 1 sim month`) during which `PENDING` Mutual Fund orders execute at current derived NAV. |
| **Discounted vs Simple Interest (MM)** | Money Market pricing conventions on a `365`-day basis: `DISCOUNTED` (T-Bills, CPs purchased below `₹100` par) vs `SIMPLE_INTEREST` (CDs, Call/Notice, Repos purchased at par accruing interest linearly). |
| **Exit Fee (`2.0%`)** | Additional fee charged solely on Direct Property (`PROPERTY`) `SELL` transactions (total `2.1%` with `0.1%` transaction fee); REITs carry `0%` exit fee. |
| **Idempotency-Key** | Client-generated UUID attached to mutating requests (`POST /orders`, `/admin/scenarios/:id/trigger`) ensuring retries after network drops never double-execute orders or double-apply shocks. |
| **Primary Catalog (`175` Assets)** | Total instruments tracked in `MarketGlanceEngine.getUnifiedUniverse`: `20` Equities, `6` Commodities, `36` Properties, `3` REITs, `36` Bonds, `7` FX pairs, `15` Money Market instruments, `18` Mutual Funds, `24` ETFs, and `10` Cryptocurrencies. |
| **Simulation Clock** | Server-managed accelerated calendar mapping real-world competition minutes to simulated months (`minutes_per_sim_month`, default `30 real min = 1 sim month`) driving coupons, maturities, SIPs, and rent cycles. |
