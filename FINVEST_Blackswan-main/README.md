# Black Swan Terminal — Financial Markets Trading Simulation

A multi-asset financial markets trading simulation built for a full-day, team-based college investment competition. Participant teams manage a shared capital pool (`₹10,00,000.00` virtual INR), trade across 10 simulated market and benchmark modules, monitor cross-asset risk and valuation analytics, and respond to macroeconomic releases, breaking news, and Black Swan market shocks.

> **Current Build Status:** Functional **frontend prototype** running as a zero-dependency Vanilla JavaScript Single Page Application ([index.html](index.html)) backed by in-memory client engines (`MarketState`) and a static Node HTTP server ([server.cjs](server.cjs)). Backend services, PostgreSQL persistence, WebSocket synchronization, multi-user team authentication, and a web Admin Studio are **not yet implemented** and are blueprinted in [spec.md](spec.md).

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Key Features](#2-key-features)
3. [Event and Simulation Overview](#3-event-and-simulation-overview)
4. [Supported Markets](#4-supported-markets)
5. [Architecture Overview](#5-architecture-overview)
6. [Frontend Structure](#6-frontend-structure)
7. [Backend Structure](#7-backend-structure)
8. [Database and Data Models](#8-database-and-data-models)
9. [Trading Engine](#9-trading-engine)
10. [Financial Calculations](#10-financial-calculations)
11. [Simulation Engine](#11-simulation-engine)
12. [Black Swan and Scenario Engine](#12-black-swan-and-scenario-engine)
13. [Admin Panel](#13-admin-panel)
14. [Frontend-to-Backend Integration Map](#14-frontend-to-backend-integration-map)
15. [API Documentation](#15-api-documentation)
16. [Real-Time Architecture](#16-real-time-architecture)
17. [Setup and Installation](#17-setup-and-installation)
18. [Environment Variables](#18-environment-variables)
19. [Development Workflow](#19-development-workflow)
20. [Testing](#20-testing)
21. [Security and Reliability](#21-security-and-reliability)
22. [Deployment](#22-deployment)
23. [Current Implementation Status](#23-current-implementation-status)
24. [Roadmap](#24-roadmap)
25. [Known Limitations](#25-known-limitations)
26. [Contribution and Development Guidelines](#26-contribution-and-development-guidelines)
27. [License](#27-license)

---

## 1. Project Overview

Black Swan simulates an institutional multi-asset trading desk so university competition teams experience portfolio construction, cross-market contagion, liquidity constraints, and crisis risk management within a single-day schedule.

- **Simulate interconnected financial markets:** Price shocks in equities, commodities, sovereign/corporate yield curves, property corridors, and INR currency anchors propagate dynamically into market indices, REITs, ETFs, mutual funds, and crypto assets.
- **Manage shared team capital:** Every team operates from a unified cash account (`availableCash` + `reservedCash`), shared holdings, and an auditable transaction ledger.
- **Evaluate risk and valuation mechanics:** Incorporates transaction fees, property exit fees, weighted average cost basis, accrued bond coupons, fixed-deposit compounding/penalties, money-market day-count conventions, and NAV premiums/discounts.
- **Support crisis injection:** Programmatic market status controls (`OPEN`, `EMERGENCY TRADING`, `FROZEN`, `CLOSED`) and shock hooks allow event organizers to execute sudden Black Swan regimes.

---

## 2. Key Features

Status tags below reflect the actual codebase today: **Frontend Prototype** (works in browser RAM), **Mock / Synthetic** (hardcoded or generated client-side), **UI-Only**, or **Console-Only / Pending Backend**.

### Multi-Asset Markets
- **Equities (`20` stocks, `9` sectors):** Screener, `MARKET` and `LIMIT` execution, technical indicators, 7-tab detail terminal, 9-tab head-to-head **Stock Comparison**, and interactive **Stock Intelligence Graph** (*Frontend Prototype; static research metadata*).
- **Commodities (`6` instruments):** Gold, Silver, Crude Oil, Natural Gas, Copper, Aluminium with correlated returns and fractional unit trading (*Frontend Prototype*).
- **Real Estate (`36` properties + `3` REITs):** Interactive Maharashtra map via MapLibre GL JS (with bundled offline GeoJSON SVG fallback), property-derived REIT NAVs, periodic net rental/distribution credits (*Frontend Prototype*).
- **Bonds & Fixed Income (`36` bonds + `4` Bond SIPs + `3` FD providers):** DCF pricing, numerical YTM solver, duration/convexity, semi-annual coupons, recurring Bond SIPs, and quarterly compounded Fixed Deposits (*Frontend Prototype*).
- **Mutual Funds (`18` funds):** Underlying-weighted INR/USD benchmark NAVs, pro-rated expense deductions, 15-minute (`0.5` sim-month) dealing windows, and SIP/lumpsum calculator (*Frontend Prototype; chart mount defect noted in Section 4*).
- **ETFs (`24` funds):** Derived basket NAVs, bounded premium/discount market pricing, and constituent contribution attribution (*Frontend Prototype; chart mount defect noted in Section 4*).
- **Forex (`7` pairs / `5` currencies):** `4` INR spot pairs, `3` strictly derived zero-arbitrage cross pairs, multi-currency balances (`fxBalances`), and macro calendar integration (*Frontend Prototype*).
- **Money Market (`15` instruments):** Treasury Bills, Commercial Paper (`DISCOUNTED`), Certificates of Deposit, Call/Notice Money, and Repo (`SIMPLE_INTEREST`) on a `365`-day convention (*Frontend Prototype; chart mount defect noted in Section 4*).
- **Crypto (`10` INR spot pairs):** Dedicated 3-column trading terminal, order book, depth bar, recent fills, and BTC-beta correlated ticks (*Frontend Prototype + Synthetic Order Book*).
- **Market Indices (`2` headline benchmarks):** Real-time cap-weighted `Simulation NIFTY 50` and `Simulation SENSEX` plus synthetic real-estate/FX index trackers (*Frontend Prototype*).

### Trading and Portfolio
- Centralized `TradingEngine` pre-trade validation, cash/holding reservation tracking, fee calculation, fill execution, pending `LIMIT` order matching, and cancellation.
- Authoritative client `PortfolioEngine` valuation across cash, FX wallets, active FDs, money-market positions, direct holdings, mutual funds, ETFs, and earned income without double-counting underlying constituents.
- Multi-panel **Dashboard**, **Market at a Glance** multi-asset heatmap/analytics terminal (175 catalog instruments), **Watchlist**, **Orders** monitor, **Transactions** ledger, **News & Wire** (5 tabs incl. Situation Room), **Economic Calendar**, **Notifications** bell + history view (**UI-only/unwired**), and **Leaderboard** (**mock peer bots**).

### Simulation & Admin Controls
- Accelerated simulation clock (`minutesPerSimulatedMonth: 30`) alongside a 2-minute tick timer (`120,000 ms`).
- Initial deterministic boot tick (`seed: 20260818`) followed by periodic multi-layer market ticks.
- **31 programmatic control hooks** on `window.BlackSwanMarket` / `window.updateMarketPrices` (`js/event-compat.js`) (*Console-Only; authenticated web Admin Studio pending backend*).

---

## 3. Event and Simulation Overview

### Current Prototype Defaults (`SIMULATION_CONFIG` in `js/market-data.js`)

| Parameter | Current Code Value | Behavior |
|---|---:|---|
| Starting Capital | `₹10,00,000.00` (`1000000`) | Hardcoded initial cash on fresh load (`TEAM-01` / `QUANT_07`) |
| Standard Trading Fee | `0.1%` (`0.001`) | Applied to BUY and SELL order value (0% on FD booking) |
| Direct Property Sell Fee | `2.0%` (`0.02`) Exit Fee | Charged on direct `PROPERTY` sells only; REITs have `0%` exit fee |
| Tick Interval | `120,000 ms` (2 minutes) | Triggers `MarketSimulation.runTick()` on client `setInterval` |
| Normal Tick Return Cap | `±1.25%` (`0.0125`) | Bounds standard tick shocks for equities and commodities |
| Sim Clock Speed | `30` real min / sim month | Each 2-min tick advances fixed-income/MF clock by `2 / 30` sim months |
| Round & Day Counter | `'ROUND 01'`, `'04/10'` | Hardcoded initial labels in `MarketData` / `MarketState` |
| Market Statuses | `OPEN`, `EMERGENCY TRADING`, `FROZEN`, `CLOSED` | Trading blocked on `FROZEN` / `CLOSED`; tick loop paused unless forced |

### Intended Competition Design vs Prototype Behavior
- **Shared Team Capital:** In production, multiple participants (`PARTICIPANT` role) under one `team_id` trade against one PostgreSQL-locked team account. In the prototype, a single browser tab runs locally under hardcoded `teamId: 'TEAM-01'` and `QUANT_07` chrome strings, and reloading the page resets cash back to `₹10,00,000`.
- **Event Scheduling & Market Hours:** Intended backend sessions allow Super Admins to configure starting capital, tick intervals, simulation speed, and round boundaries pre-start; currently these constants live in `SIMULATION_CONFIG` inside client JavaScript.

---

## 4. Supported Markets

All quotes and metrics across the platform are **fictional simulation instruments** (`SIMULATED EXCHANGE PRICES — Fictional simulation quotes, distinct from live NSE/BSE prices`) and are never live exchange feeds.

| Market Category | Count | Key Fields | Trading & Pricing Behavior | Fees | Backend Status & Known Defects |
|---|---:|---|---|---|---|
| **Stocks (Equities)** | `20` across `9` sectors | `ticker`, `sector`, `openingPrice`, `sharesCr`, `niftyWeight`, `sensexWeight`, `history` | Whole integers, `MARKET` & `LIMIT`, long-only. Return = `market + sector*sens + news + random`, capped `±1.25%` | `0.1%` | **Local State Only.** Company fundamentals tab intentionally displays `"Not available in simulation"`; stock compare line 791 reads `prof.riskClass` (`undefined`). |
| **Crypto** | `10` pairs (`<SYM>/INR`) | `symbol`, `pair`, `tier`, `minOrderQty`, `qtyDecimals`, `btcCorrelation`, `baseSpreadBps` | Fractional (`0.0001`–`1`), `MARKET` & `LIMIT`, long-only. Driven by BTC beta + tier vol | `0.1%` | **Local + Synthetic Book.** `CryptoEngine.getOrderBook()` is PRNG-synthetic; order form submits directly without confirmation modal; command palette reads missing crypto fields. |
| **Commodities** | `6` (`GOLD`, `SILVER`, `CRUDE`, `NATGAS`, `COPPER`, `ALUMINIUM`) | `symbol`, `category`, `unit`, `currentPrice`, `openingPrice` | Fractional (`>= 0.01`, 2 dp), `MARKET` & `LIMIT`. Cross-correlated precious/energy/metal pairs | `0.1%` | **Local State Only.** Shared `_sharedTradeFormState` leaks typed quantity/side when switching detail views. |
| **Real Estate** | `36` Properties + `3` REITs | Property: `city`, `category`, `lat`, `lng`, `monthlyRentPerSqFt`, `occupancyRate`, `availableAreaSqFt`; REIT: `holdingsComposition`, `nav`, `premiumDiscountPct` | Properties: whole sq.ft. (`1` / increment), supply-capped, rental credited every 2 ticks. REITs: whole units, NAV derived from property basket | Properties: `0.1%` + **`2%` sell exit fee**; REITs: `0.1%`, `0%` exit | **Local State Only.** Property `realEstateMarketIndex` pushes history twice per tick when called cleanly; fallback offline SVG map drag-pan is unbound (markers click works). |
| **Bonds & Fixed Income** | `36` Bonds + `4` SIPs + `3` FD Banks | Bonds: `couponRate`, `remainingYears`, `callMonths`, `ytmPct`, `rating`, `availableUnits`; FDs: `ratesByTenureMonths`, `penaltyPct` | Bonds: integer units, DCF pricing from yield curve + rating spread, semi-annual coupons (`M6+`), callable/maturity redemption. SIPs execute bond legs. FDs compound quarterly | `0.1%` Bonds & SIP legs; `0%` FDs (`1.0–1.5%` premature exit penalty) | **Local State Only.** `FIN-004` opening price uses `10y` while runtime uses `5y` call; defaulted bonds are not blocked in `TradingEngine`; SIP batch lacks atomic rollback. |
| **Mutual Funds** | `18` funds (`7` categories) | `id`, `allocations`, `initialNav` (`₹100`), `currentNav`, `expenseRatioPct`, `exitLoadPct`, `minInvestment` (`₹1,000`) | Subscribe INR / Redeem units queued into 15-min (`0.5` sim-month) dealing windows | `0.1%` + fund `exitLoadPct` | **Partially Implemented.** `mountMfChart` passes a DOM node instead of canvas ID and calls nonexistent `.setData`; queued windows do not re-check `marketStatus` at settlement. |
| **ETFs** | `24` baskets | `id`, `ticker`, `basket`, `nav`, `currentPrice`, `premiumDiscountPct`, `expenseRatioPct`, `aumCr` | Integer units (`MARKET` via UI), basket-derived `NAV`, bounded `±2.5%` premium/discount | `0.1%` (via Stock branch fallback) | **Partially Implemented.** `mountEtfChart` broken similarly to MF; `expenseRatioPct` not deducted on ticks; depth book is synthetic (`12 bps`); no LIMIT UI exposed. |
| **Forex** | `7` pairs (`4` INR + `3` Crosses) | `id`, `baseCurrency`, `quoteCurrency`, `isCrossPair`, `decimals`, `bidPrice`, `askPrice`, `minQty` | Cross pairs derived from INR anchors; fills update `fxBalances` (`avgAcquisitionRate`, `costBasisInr`) | `0.1%` INR equivalent | **Partially Implemented.** `TradingEngine` enforces `0.01` min qty instead of `pair.minQty` (`1`/`100`) and executes at `currentPrice` (mid) instead of `bid`/`ask`; `runForexTick` ignores `pair.frozen`. |
| **Money Market** | `15` instruments | `id`, `category`, `pricingConvention`, `annualYieldPct`, `maturityDays`, `minInvestment`, `availableLiquidity` | Term-locked purchases by `INVEST_COST` or `FACE_VALUE`; `365`-day convention (`DISCOUNTED` / `SIMPLE_INTEREST`) | `0.1%` | **Partially Implemented.** `mountMmChart` chart call broken; `delayedMaturityMonths` property defined in data is unused by engine. |
| **Market Indices** | `2` benchmarks (`NIFTY50`, `SENSEX`) | `currentValue`, `baseValue`, `absChange`, `pctChange`, `direction`, `history` | Benchmark-only (non-tradable); updated from weighted equity returns (`weights = 1.0000`) | N/A | **Local State Only.** Real estate & FX tabs also display separate internal `Simulation` index series. |

---

## 5. Architecture Overview

### Current Client-Side Architecture (Implemented)

Every computation executes synchronously in browser memory using script-ordered IIFEs loaded into `index.html`. Zero `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, or browser persistence calls exist in the current frontend.

```mermaid
flowchart LR
  UI["25 SPA Views & Detail Panels"] -->|"Reads & Form Actions"| ENG["Domain & Trading Engines (TradingEngine, PortfolioEngine, FixedIncome/FX/MM/MF/ETF/Crypto/Glance)"]
  ENG -->|"Mutates State & Emits notify()"| MS[("MarketState.state (Browser RAM Only)")]
  TICK["setInterval (120s) + window.BlackSwanMarket"] -->|"Runs Causal Price Ticks / Shocks"| SIM["MarketSimulation + Domain Engines"]
  SIM --> MS
  MS -->|"Pub/Sub Listeners"| UI
```

### Target Production Architecture (Planned in `spec.md`)

To support 50–100 concurrent participants across 10–20 competing teams reliably:

```mermaid
flowchart TB
  subgraph Browser["Participant & Admin Browsers"]
    SPA["Refactored SPA Views (25 Views) + /admin Studio"]
    SVC["Frontend Adapters (ApiClient, AuthService, SocketManager, Cache)"]
    SPA --> SVC
  end

  subgraph Edge["HTTPS / WSS Reverse Proxy"]
    PROXY["Nginx / Caddy + Static SPA"]
  end

  subgraph Server["Modular Monolith (Node.js LTS + TypeScript + Fastify)"]
    REST["REST API (/api/v1/* + RBAC Guards)"]
    WS["Socket.IO Server (session, team, user, admin rooms)"]
    CORE["Trading, Accounting, Simulation, Scenario, Clock & Comms Services"]
    WORKER["BullMQ Scheduler (Ticks, Coupons, Maturities, SIPs, MF Windows)"]
  end

  subgraph Store["Authoritative Data Plane"]
    PG[("PostgreSQL 16 (ACID Ledgers, Orders, Candles, Scenarios, Audits)")]
    RD[("Redis 7 (Tick Queues, Snapshot Cache, Rate Limits, Pub/Sub)")]
  end

  SVC <-->|"HTTPS JSON + WSS"| PROXY
  PROXY <--> REST
  PROXY <--> WS
  REST --> CORE
  WORKER --> CORE
  CORE --> PG
  CORE --> RD
  CORE --> WS
```

---

## 6. Frontend Structure

- **Framework & Delivery:** Zero-dependency **Vanilla ES JavaScript** + **Tailwind CSS** (CDN `cdn.tailwindcss.com`) + **MapLibre GL JS v4.7.1** (CDN with offline GeoJSON SVG fallback). Compiled by [build_bulletproof_app.cjs](build_bulletproof_app.cjs) into a standalone [index.html](index.html) bundling inline CSS and **54 `<script>` blocks** (1 Tailwind config block + 53 JS source files).
- **Routing:** Hash-based router (`js/app.js` -> `navigateTo`) toggling `.active-view` across **25 `<section id="view-*">` views** (`#dashboard`, `#markets`, `#markets/<cat>`, `#glance`, `#stock/<ticker>`, `#compare/<A>/<B>`, `#commodity/<sym>`, `#property/<id>`, `#reit/<id>`, `#bond/<id>`, `#forex/<pair>`, `#money-market/<id>`, `#mutual-funds/<id>`, `#etf/<id>`, `#crypto/<sym>`, `#watchlist`, `#portfolio`, `#orders`, `#transactions`, `#news`, `#calendar`, `#notifications`, `#leaderboard`, `#simulation`, `#settings`, `#support`; `#trade` redirects to `#dashboard`).
- **Design System & Typography:** Custom dark trading terminal CSS (`css/terminal.css`) pairing `Inter` (UI labels, headings, descriptions, navigation) with `IBM Plex Mono` (`font-num`, `tabular-nums` for prices, deltas, balances, quantities, axes, and IDs). Shared builders live in `js/card-ui.js`, `js/badge-ui.js`, `js/asset-logos.js`, and `js/entity-visuals.js`.

### Actual Repository Directory Tree

```text
.
├── .gitignore
├── ARCHITECTURE.md                       # Routing & folder overview
├── README.md                             # Project documentation (this file)
├── build_bulletproof_app.cjs             # Compiles CSS, HTML templates & 53 JS modules into index.html
├── check_script_syntax.cjs               # Validates JS syntax across all inline <script> blocks
├── index.html                            # Compiled standalone SPA entry point
├── package.json                          # Zero-dependency manifest + start/build/verify scripts
├── server.cjs                            # Node static HTTP server with SPA fallback (port 3000)
├── spec.md                               # Backend integration & system architecture specification
├── test_runtime_sandbox.cjs              # Node VM runtime smoke test for compiled index.html scripts
├── vercel.json                           # Static deployment headers (no-cache) & SPA fallback routes
├── verify_view_ids.cjs                   # Verifies sidebar [data-view] targets match #view-* sections
├── assets/
│   ├── bull-sidebar.jpg                  # Sidebar glassmorphic bull background artwork
│   ├── entities/                         # 43 curated real-world entity photographs (.jpg)
│   └── logos/
│       ├── crypto/                       # 10 cryptocurrency icon SVGs (BTC..DOGE)
│       ├── flags/                        # 5 currency flag SVGs (EUR, GBP, INR, JPY, USD)
│       └── stocks/                       # 20 stock company logo SVGs
├── css/
│   └── terminal.css                      # Theme variables, typography, entity cards, charts & responsive CSS
└── js/                                   # 53 client-side modules loaded in build_bulletproof_app.cjs order
    ├── app.js                            # Bootloader, hash router, Command Palette (Ctrl+K), modals
    ├── asset-logos.js                    # Inline/SVG logo resolver across all markets
    ├── badge-ui.js                       # Unified status pill & rating/risk badge builders
    ├── card-ui.js                        # Shared entity card, KPI card & detail hero builders
    ├── entity-visuals.js                 # Local entity photo lookup & SVG candlestick trace renderer
    ├── market-data.js                    # SIMULATION_CONFIG, 20 stocks, 6 commodities, news seeds
    ├── market-state.js                   # Central in-memory state store & pub-sub notifier
    ├── market-simulation.js              # 2-minute tick simulation, index math & RE income cycle
    ├── trading-engine.js                 # Pre-trade checks, fees, fills, limit matching & order cancel
    ├── portfolio-engine.js               # Authoritative valuation, P&L, allocation & bot leaderboard
    ├── event-compat.js                   # Programmatic BlackSwanMarket / updateMarketPrices hooks
    ├── charts.js                         # Canvas chart engine (candlesticks, line charts, overlays)
    ├── technicals-engine.js              # SMA, EMA, Bollinger Bands, RSI, MACD calculators
    ├── market-glance-engine.js           # 175-asset market breadth, heatmap & risk sentiment engine
    ├── market-glance-ui.js               # 6-tab Market at a Glance terminal renderer
    ├── dashboard-ui.js                   # Flagship dashboard widgets & Total Assets chart
    ├── markets-ui.js                     # Markets directory, Equity/Indices screener, Watchlist, Orders, Leaderboard, Header
    ├── portfolio-ui.js                   # Portfolio summary, donut & per-market position breakdown
    ├── transactions-ui.js                # Transaction ledger table, filters & CSV export
    ├── stock-detail-ui.js                # 7-tab Equity detail workspace & trade drawer
    ├── stock-compare-ui.js               # 9-tab side-by-side Stock Comparison workspace
    ├── stock-intelligence-graph-ui.js    # Interactive Stock Intelligence Graph workspace
    ├── stock-research-data.js            # Static equity research metadata
    ├── stock-network-data.js             # Static supply/competitor ecosystem links
    ├── commodities-ui.js                 # Commodities market grid & detail workspace
    ├── real-estate-data.js               # 36 Maharashtra properties & 3 REIT catalogs
    ├── real-estate-ui.js                 # Real estate marketplace, property & REIT detail pages
    ├── maharashtra-geo.js                # Bundled offline Maharashtra polygon/district GeoJSON data
    ├── maharashtra-map.js                # MapLibre GL JS map + offline SVG map fallback
    ├── fixed-income-math.js              # DCF bond solver, YTM, duration, convexity, FD compounding
    ├── fixed-income-data.js              # 36 bonds, 4 SIPs, 3 FD banks, default yield curve
    ├── fixed-income-engine.js            # Bond/FD/SIP sim-clock settlements, coupons & defaults
    ├── fixed-income-ui.js                # Bonds, Bond SIP & FD tabs + Bond detail view
    ├── forex-data.js                     # 7 FX pairs, macro themes & ECAL template events
    ├── forex-engine.js                   # Anchor/cross-rate engine (no triangular arbitrage) & strength
    ├── forex-ui.js                       # Forex marketplace, FX wallet & pair detail page
    ├── money-market-data.js              # 15 short-term T-Bill, CP, CD, Call & Repo instruments
    ├── money-market-engine.js            # 365-day discounted/simple interest engine & maturity sweeps
    ├── money-market-ui.js                # Money market hub & detail page
    ├── mutual-funds-data.js              # 18 mutual funds + international benchmarks
    ├── mutual-funds-engine.js            # Underlying NAV valuation & 15m dealing windows
    ├── mutual-funds-ui.js                # Mutual funds screener, calculator & detail view
    ├── etf-data.js                       # 24 ETFs with basket constituent weights
    ├── etf-engine.js                     # ETF NAV, premium/discount & basket attribution
    ├── etf-ui.js                         # ETF screener, basket attribution & detail view
    ├── crypto-data.js                    # 10 INR spot crypto pairs & synthetic orderbook tiers
    ├── crypto-engine.js                  # Synthetic depth book & spread sync engine
    ├── crypto-ui.js                      # Multi-panel crypto terminal UI & order ticket
    ├── economic-calendar-engine.js       # Static/hybrid calendar queries & impact filters
    ├── economic-calendar-ui.js           # Daily/Weekly/Agenda macro calendar UI
    ├── news-intelligence-ui.js           # 5-tab News & Situation Room workspace
    ├── notifications-engine.js           # Unwired notification helper (references missing MarketEngine)
    └── notifications-ui.js               # Header bell dropdown & full notifications page markup
```

---

## 7. Backend Structure

**Current State:** No backend API, authentication service, WebSocket server, worker process, or database layer is implemented in this repository. Only [server.cjs](server.cjs) exists to serve static assets locally.

**Proposed Backend Structure (Planned in [spec.md](spec.md)):**
- **Runtime & Framework:** Node.js LTS + TypeScript + **Fastify** (modular monolith sized cleanly for ~50–100 concurrent users across 10–20 competing teams).
- **Planned Services:** `AuthService` (Argon2id + short-lived JWT + HttpOnly refresh cookies + RBAC), `TradingService` (row-locked fills & `Decimal.js` math), `MarketSimulationWorker` (BullMQ deterministic tick pipeline), `ScenarioEngine` (confidential server-side scenario staging & triggers), `CommsService` (news, macro calendar, notifications, WebSockets), and `AuditService`.

---

## 8. Database and Data Models

**Current State:** There is **no database schema or persistence layer**. All runtime records live in volatile memory inside `MarketState.state` (`js/market-state.js`).

### Data Ownership Today
- **Live In-Memory Models (`MarketState.state`):** Cash (`portfolio.cash`), `holdings`, `fxBalances`, `openOrders`, `orderHistory`, `transactions`, `fixedDeposits`, `bondSips`, `moneyMarketPositions`, `mfPendingOrders`, `mfHoldings`, per-instrument quotes & history arrays, `simClock`, `news`, `watchlist`, and `economicCalendar`.
- **Mock / Static Datasets:** `PEER_NAMES` (`49` synthetic competition teams computed from `NIFTY50.pctChange`), static stock research & ecosystem edges (`stock-research-data.js`, `stock-network-data.js`), synthetic crypto order book (`crypto-engine.js`), static Gateway/Support diagnostics, and pre-bundled `PRE_BLACK_SWAN_NEWS` triggers (`market-data.js`).

### Proposed Relational Schema (Planned — Not Yet Implemented)

Detailed in Section 7 of [spec.md](spec.md) for **PostgreSQL 16**:

```mermaid
erDiagram
  SIMULATION_SESSIONS ||--o{ TEAMS : "hosts"
  SIMULATION_SESSIONS ||--|| SIMULATION_CLOCKS : "tracks"
  SIMULATION_SESSIONS ||--o{ SCENARIO_DEFINITIONS : "stages"
  USERS ||--o{ TEAM_MEMBERSHIPS : "assigned"
  TEAMS ||--o{ TEAM_MEMBERSHIPS : "includes"
  TEAMS ||--|| TEAM_ACCOUNTS : "owns cash"
  TEAMS ||--o{ PORTFOLIO_HOLDINGS : "holds assets"
  TEAMS ||--o{ CURRENCY_BALANCES : "holds fx"
  TEAMS ||--o{ ORDERS : "submits"
  ORDERS ||--o{ EXECUTIONS : "matches"
  EXECUTIONS ||--|| TRANSACTIONS : "records"
  TRANSACTIONS ||--o{ CASH_LEDGER_ENTRIES : "proves balance"
  MARKET_CATEGORIES ||--o{ INSTRUMENTS : "groups"
  INSTRUMENTS ||--|| MARKET_PRICES : "live quote"
  INSTRUMENTS ||--o{ HISTORICAL_CANDLES : "OHLCV bars"
```

---

## 9. Trading Engine

Implemented client-side in [js/trading-engine.js](js/trading-engine.js) for Equities, Commodities, Properties, REITs, Bonds, Forex, ETFs, and Crypto (`MutualFundsEngine`, `MoneyMarketEngine`, and `FixedIncomeEngine` handle MF dealing windows, MM term placements, SIP subscriptions, and FDs via dedicated functions).

### Implemented Order Lifecycle
1. **Instrument Selection:** Participant opens an asset detail view and chooses **BUY** or **SELL** plus **MARKET** or **LIMIT**.
2. **Quantity Validation (`validateAndPreviewOrder`):** Enforces asset-specific rules (`Equity`/`Bond`/`REIT`/`ETF` whole integers; `Property` positive integers/increments up to `availableAreaSqFt`; `Commodity`/`Forex` `>= 0.01` up to 2 decimal places; `Crypto` `>= minOrderQty` up to `qtyDecimals`; `Bond`/`REIT` supply cap check).
3. **Market & Instrument Status Gate:** Rejects orders if `marketStatus` is `FROZEN` or `CLOSED`, if `inst.frozen` is true, if a bond is `matured`, or during `bondSettlementDelayActive` / `forexSettlementDelayActive`.
4. **Buying Power / Holdings Guard:** Checks `freeCash = cash - getReservedCash()` on `BUY` (no negative cash), or `availableShares = ownedShares - getLockedShares()` / `availableQuoteCurrency` on `SELL` (long-only; short selling explicitly rejected).
5. **Fee Preview:** Computes standard fee (`0.1%`) plus `2.0%` exit fee on Direct Property `SELL` orders.
6. **Execution or Queuing (`placeOrder`):**
   - **Immediate Fill (`MARKET` or immediately marketable `LIMIT`):** Executes at `inst.currentPrice`, debits/credits cash, updates holdings (`costBasis`, `avgBuyPrice`) and instrument supply/volume, appends `ORD-*` (`FILLED`) and `TXN-*` ledger rows, and calls `notify('TRADE_EXECUTED')`.
   - **Queued Limit Order:** Reserves cash (`BUY`) or locks shares/currency (`SELL`) and pushes `ORD-*` (`status: 'OPEN'`) onto `state.openOrders`. Evaluated FIFO on subsequent price ticks via `processLimitOrders()`.
   - **Cancellation:** `cancelOrder(orderId)` marks status `'CANCELLED'` and releases cash/unit locks.

### Partial Execution & Known Gaps
- **No partial fills:** `TradingEngine` fills orders all-or-nothing.
- **Limit fill price:** `processLimitOrders()` currently fills triggered limit orders at `inst.currentPrice` rather than capping strictly at `order.limitPrice`.
- **Mutual Fund dealing windows:** `processDealingWindows()` settles queued MF orders when `simClock` advances without re-checking whether market became `FROZEN`.
- **Confirmation UI gaps:** `#order-confirm-modal` title still displays `"CONFIRM EQUITY ORDER"` regardless of asset class; Crypto desk executes immediately on click without opening the modal; Forex fills at mid `currentPrice` instead of `bid`/`ask`.

---

## 10. Financial Calculations

All figures below match verified formulas in `js/portfolio-engine.js`, `js/trading-engine.js`, `js/market-simulation.js`, `js/fixed-income-math.js`, `js/money-market-engine.js`, `js/mutual-funds-engine.js`, `js/etf-engine.js`, and `js/forex-engine.js`.

### Portfolio & Accounting Identities (`PortfolioEngine` / `TradingEngine`)
- **Free Cash:**
  `freeCash = availableCash - reservedCash` (sum of `OPEN` order reservations + pending MF cash subscriptions).
- **Weighted Average Cost Basis (`BUY`):**
  `totalCost = round2(quantity * execPrice + fee)`
  `newAvgBuyPrice = round2((prevAvgBuyPrice * prevQty + quantity * execPrice) / (prevQty + quantity))` (Note: Equity/Asset `avgBuyPrice` tracks price excl. fee while `costBasis` includes capitalized `totalCost`; non-cross FX `avgAcquisitionRate` includes fee in `costBasisInr`).
- **Realized P&L (`SELL`):**
  `soldCostBasis = round2((existing.costBasis / existing.quantity) * sellQty)`
  `realizedDelta = round2(netProceeds - soldCostBasis)` where `netProceeds = orderValue - fee - exitFee`.
- **Unrealized P&L & Return %:**
  `unrealizedPnL = round2((holdingsMarketValue - securitiesCostBasis) + fxUnrealizedPnL + mmUnrealizedPnL + mfUnrealizedPnL)`
  `returnPct = round2(((totalPortfolioValue - initialCapital) / initialCapital) * 100)`
- **Total Portfolio Reconciliation Identity:**
  `totalPortfolioValue = availableCash + holdingsMarketValue + activeFdCurrentValue + fxMarketValueInr + mmMarketValue + mfMarketValue`
  `totalPnL = realizedPnL + unrealizedPnL + totalIncomeEarned + activeFdAccruedInterest === totalPortfolioValue - initialCapital`
- **Asset Allocation %:**
  `allocationPct = round2((assetClassMarketValue / totalPortfolioValue) * 100)` (Cash shows `100.00%` when `investedValue === 0`).

### Avoiding Double-Counting Across Basket Instruments
`PortfolioEngine.getPortfolioSummary()` tracks held assets cleanly without double-counting underlying constituents:
- **ETFs, Mutual Funds, and REITs:** Valued strictly from the **units directly held by the team** multiplied by their respective market price / live NAV (`holdingsMarketValue`, `mfMarketValue`). Constituent stocks, bonds, indices, and properties inside an ETF/MF/REIT basket drive **price/NAV calculation only** inside `EtfEngine`, `MutualFundsEngine`, and `recalculateReitsFromProperties`—they are never added separately to portfolio value unless bought directly.
- **Bond SIPs:** When a Bond SIP instalment executes (`processScheduledSips`), it places genuine underlying bond purchases (`BOND_SIP_BUY`) directly into `state.portfolio.holdings` alongside a ledger record (`sipTotalInvested` is informational only), so Bond SIPs never double-count holdings either.

### Asset-Class Pricing & Yield Equations
- **Market Indices (`Simulation NIFTY 50`, `Simulation SENSEX`):**
  `indexReturn = sum(stock.niftyWeight * stockReturn)` (`sum(weights) === 1.0000`) -> `nextIndexValue = round2(prevValue * (1 + indexReturn))`.
- **Bonds (`FixedIncomeMath`):**
  - *Discounted Cash Flow Price:* `P = sum[ CF(t) / (1 + y)^t ]` using annual compounding across remaining semi-annual coupon + principal cash flows (zero-coupon bonds use single `CF = faceValue`).
  - *Yield-To-Maturity (`solveBondYTM`):* Bracketed bisection + Newton-Raphson solver solving `P - sum[ CF(t) / (1 + y)^t ] = 0`.
  - *Current Yield %:* `((faceValue * couponRate / 100) / marketPrice) * 100`.
  - *Macaulay / Modified Duration:* `MacDur = sum(t * PV_t) / sum(PV_t)`; `ModDur = MacDur / (1 + y)`.
- **Fixed Deposits (`calculateFDQuarterlyAmount`):**
  `A = P * (1 + r / 400)^(4 * (tenureMonths / 12))` (quarterly compounding); premature exit recalculates accrual at `max(0, r - penaltyPct)`.
- **Money Market (`365`-day convention):**
  - *Discounted (`T-Bills`, `CP`):* `PurchasePrice = FaceValue / (1 + rate * days / 365)`.
  - *Simple Interest (`CD`, `Call/Notice`, `Repo`):* `Interest = Principal * rate * days / 365`.
- **Mutual Funds & ETFs:**
  - *Mutual Fund NAV:* `newNAV = prevNAV * (1 + sum(weight_i * assetRet_i) - (expenseRatioPct / 100) * (deltaDays / 365))`.
  - *ETF Market Price:* `newPrice = round2(newNAV * (1 + premiumDiscountPct / 100))` where `premiumDiscountPct` is clamped to `[-2.5%, +2.5%]`.
- **Forex Zero Triangular Arbitrage (`ForexEngine`):**
  `EUR/USD = EUR/INR / USD/INR`, `GBP/USD = GBP/INR / USD/INR`, `USD/JPY = USD/INR / JPY/INR`; bid/ask display spread `± ((baseSpreadBps * forexSpreadMultiplier) / 2) bps`.

---

## 11. Simulation Engine

Implemented client-side in [js/market-simulation.js](js/market-simulation.js):

1. **Deterministic Initialization & Boot Tick:** On state creation (`js/market-state.js`), `createSeededRng(hashTicker(...) ^ 0x51A7BEEF)` builds 90 historical seed bars ending at configured `openingPrice`. At boot, `runInitialSessionTick()` calls `runTick({ seed: 20260818, skipScheduledNews: true })` so initial non-zero movers are identical on fresh load.
2. **Periodic Random Ticks (Frontend-Only):** Subsequent 2-minute ticks (`setInterval` every `120,000 ms`) call `runTick()` with `Math.random()`. Because execution runs locally in each browser tab without a server broadcast, **different browsers diverge on price paths after Tick #1** in the current prototype.
3. **Causal Update Order inside `runTick()`:**
   `Base Market Return + Sector Return -> Equities & Indices -> Commodities -> Properties & REITs (+2-tick RE rental sweep) -> Yield Curve + Fixed Income Clock/Coupons/Maturities/SIPs/FDs -> Forex Anchors & Crosses -> Money Market -> Mutual Funds -> ETFs -> Crypto (BTC + altcoin betas) -> Pending LIMIT Matching -> Portfolio History Snapshot -> notify('MARKET_TICK')`.
4. **Live Market Disclaimer:** Prices are synthetic simulation ticks bounded by `normalUpdateCap` (`±1.25%`) and do not connect to NSE, BSE, MCX, SEBI, or cryptocurrency exchanges.

---

## 12. Black Swan and Scenario Engine

### Current Mechanism (`js/event-compat.js` + `js/market-data.js`)
- `js/event-compat.js` exposes `window.updateMarketPrices` and `window.BlackSwanMarket` so external scripts or organizers can inject percentage shocks or explicit price overrides relative to **the latest `currentPrice`** (never `openingPrice`), pause/freeze markets, publish alert banners (`activeEventBanner`), update the macro yield curve, restrict FD withdrawals or delay bond/FX/MM settlements, and cascade impacts cleanly into indices, REITs, ETFs, mutual funds, and bonds while preserving existing holdings and realized P&L.
- **Confidentiality & Architecture Gap:** Currently, `PRE_BLACK_SWAN_NEWS` (`js/market-data.js`) stores scheduled market events directly inside participant-downloadable client JS (with a minor Tick #4 collision where only the first matching scheduled item fires), and `window.BlackSwanMarket` is accessible in any participant's browser DevTools console. Neither scenario definitions nor hidden triggers are isolated yet. For security reasons, specific scheduled event content is intentionally omitted from public documentation.

### Planned Server-Side Scenario Engine (`spec.md`)
- Move `scenario_definitions`, `scenario_effects`, and draft announcements exclusively to PostgreSQL + Redis workers, stripping all unreleased scenarios/calendar actuals and console shock hooks from participant bundles.
- Support dry-run previews, idempotent trigger auditing (`scenario_executions`), multi-tick volatility/liquidity regimes, and synchronized WebSocket delivery (`scenario:started`, `news:published`, `market:tick`).

---

## 13. Admin Panel

**Current State:** **No web-based Admin UI exists yet.** All 31 administrative operations exist strictly as client console hooks under `window.BlackSwanMarket` (`js/event-compat.js`):

- **Session / Status / Announcements:** `setMarketStatus`, `publishMarketEvent`, `clearEventBanner`, `updateMarketPrices`, `freezeAssetTrading`, `setTickerConfig`.
- **Fixed Income & Macro Controls:** `setInterestRate`, `setYieldCurve`, `updateBondParams`, `setFdRates`, `setFdWithdrawalRestricted`, `setBondSettlementDelay`, `setSimClockSpeed`, `advanceFixedIncomeClock`.
- **FX / MM / MF / RE / ETF / Crypto Controls:** `applyForexReturns`, `setCurrencyFactors`, `setForexSpreadMultiplier`, `setForexSettlementDelay`, `releaseEconomicEvent`, `setMoneyMarketYields`, `updateMoneyMarketParams`, `setMoneyMarketSettlementDelay`, `advanceMoneyMarketClock`, `updateMutualFundParams`, `setMutualFundDealingWindow`, `setMutualFundSettlementDelay`, `recalculateMutualFundsNow`, `updatePropertyParams`, `updateReitParams`, `updateEtfParams`, `updateCryptoParams`.

**Planned Admin Studio (`spec.md`):** Separate RBAC-guarded `/admin` console enforcing `ADMIN` / `SUPER_ADMIN` permissions, typed confirmation modals for destructive/halt actions, live team telemetry, Scenario Studio CRUD, News/Calendar publishing, and immutable `admin_actions` audit logs.

---

## 14. Frontend-to-Backend Integration Map

All backend routes and WebSocket events listed below are **Proposed / Pending**; none exist in `server.cjs` today.

| Frontend Feature | Required Backend Service | Proposed API / WS Event | Data Required | Current Status |
|---|---|---|---|---|
| **Login & Session Auth** *(Missing UI)* | Auth Service | `POST /api/v1/auth/login`, `/refresh`, `/logout` | Credentials, `sessionCode`, team assignment, role | **Not Implemented** |
| **Team Dashboard** | Portfolio, Market, Comms, Leaderboard | `GET /api/v1/dashboard/bootstrap`, WS `market:tick`, `portfolio:updated` | Team summary, cash, snapshots, recent txns, rank | **Frontend Prototype** (Forex/chart bugs noted) |
| **Market Overview & Directory** | Market Data Service | `GET /api/v1/markets/categories`, `/overview`, WS `market:tick`, `market:status` | Enabled categories, indices, gainers/losers, breadth | **Frontend Prototype** |
| **Market at a Glance** | Glance Analytics Service | `GET /api/v1/markets/glance?tf=&scope=`, WS `market:tick` | 175-asset returns, volatility, spread, activity timeline | **Frontend Prototype** |
| **Stock Details & Research** | Market, Candles & Intelligence | `GET /api/v1/instruments/:sym/detail`, `/candles`, `/network` | OHLCV bars, network links, holding, asset news | **Frontend Prototype + Static Research** |
| **Stock Comparison** | Market Analytics & User Prefs | `GET /api/v1/analytics/compare`, `PUT /api/v1/users/me/preferences` | Dual candle series, rolling returns, Pearson `ρ` | **Frontend Prototype** |
| **Buy / Sell Order Execution** | ACID Trading Engine | `POST /api/v1/trading/preview`, `POST /api/v1/orders` (`Idempotency-Key`) | `symbol`, `side`, `orderType`, `quantity`, `limitPrice` | **Frontend Prototype** (RAM fills only) |
| **Orders & Cancellation** | Order Service | `GET /api/v1/orders`, `DELETE /api/v1/orders/:id`, WS `order:updated` | Open/filled/cancelled orders, reserved cash/qty | **Frontend Prototype** |
| **Portfolio & Ledger** | Portfolio & Accounting Service | `GET /api/v1/portfolio/summary`, `/positions`, `/transactions`, `/export.csv` | Balances, holdings, FDs, MM, FX, transactions | **Frontend Prototype** (Unfiltered CSV bug) |
| **Watchlist & Alerts** | Watchlist & Alert Service | `GET/POST/PATCH/DELETE /api/v1/watchlist/items`, `POST /api/v1/alerts` | Pinned symbols, editable notes, alert rules | **Partial Prototype** (No notes editor or alert engine) |
| **News & Wire** | News CMS Service | `GET /api/v1/news`, `PUT /api/v1/news/:id/state`, WS `news:published` | Articles, read/bookmark flags per user | **Frontend Prototype** (Bundled client news) |
| **Economic Calendar** | Calendar Service | `GET /api/v1/calendar`, WS `calendar:released` | Scheduled macro indicators; `actualValue` gated until release | **Frontend Prototype** (Auto-release missing) |
| **Notifications** | Notification Service | `GET /api/v1/notifications`, `PATCH .../read`, WS `notification:created` | Alert items, priority, unread counts, user prefs | **UI-Only / Unwired Engine** |
| **Leaderboard** | Leaderboard & Ranking Service | `GET /api/v1/leaderboard`, WS `leaderboard:updated` | Ranked real team valuations, P&L, return %, trade counts | **Mock Data** (`49` synthetic peer bots) |
| **Simulation Clock & Ticks** | Clock + BullMQ Sim Worker | `GET /api/v1/clock`, WS `clock:updated`, `market:tick` | Authoritative UTC clock, `simMonth`, `tickCount`, `nextTickAt` | **Frontend Prototype** (`setInterval`) |
| **Admin & Black Swan Studio** | Admin & Scenario Engine | `/api/v1/admin/*`, WS `scenario:started`, `admin:*` | Scenarios, effects, market status, team monitors, audits | **Console-Only (`window.BlackSwanMarket`)** |

---

## 15. API Documentation

> **Proposed API Contract (Planned — Not Yet Implemented):** No backend endpoints currently exist. The shapes below summarize the target contract specified in [spec.md](spec.md).

- **Base URL:** `https://<host>/api/v1`
- **Auth:** `Authorization: Bearer <jwt_access_token>` (`ADMIN` / `SUPER_ADMIN` required for `/api/v1/admin/*`).
- **Trade Idempotency:** All order placement, FD/SIP/MM bookings, and Admin shock triggers require `Idempotency-Key` headers.
- **Canonical Error Envelope (`400`, `401`, `403`, `404`, `409`, `423`, `429`, `500`):**

```json
{
  "error": {
    "code": "INSUFFICIENT_CASH",
    "message": "Available free cash ₹42,100.00 is below required total ₹43,103.06.",
    "details": { "freeCash": 42100.00, "required": 43103.06 },
    "requestId": "req_9f2a10"
  }
}
```

- **Key Proposed Endpoints:**
  - `POST /api/v1/auth/login` — Authenticates participant/admin against assigned `sessionCode` and returns team context + JWT.
  - `POST /api/v1/trading/preview` & `POST /api/v1/orders` — Server-side fee preview and row-locked atomic order creation/execution (`MARKET`, `LIMIT`, `FOREX`, `PROPERTY`, `REIT`, `BOND`, `ETF`, `CRYPTO`).
  - `DELETE /api/v1/orders/:id` — Cancels open limit order and releases reserved cash/shares cleanly.
  - `GET /api/v1/portfolio/summary` & `GET /api/v1/transactions/export.csv` — Reconciled team valuation and filtered ledger CSV export.
  - `POST /api/v1/admin/scenarios/:id/trigger` — Admin/Super-Admin endpoint activating confidential scenarios and broadcasting updated ticks/announcements.

---

## 16. Real-Time Architecture

- **Current Mechanism:** In-memory `MarketState.subscribe` / `notify` synchronously triggers UI re-renders in the local tab when ticks run (`every 120s` via `setInterval`) or trades execute. Counts (`#header-portfolio-val`, `#live-ticker-marquee`, `.sim-tick-countdown`) refresh every second locally. There is **no cross-tab or server-to-client push** today.
- **Planned Mechanism (`spec.md`):** **Socket.IO v4** backed by Redis Pub/Sub across four authorization-checked rooms (`session:<id>`, `team:<id>`, `user:<id>`, `admin:<id>`). Every frame carries a monotonically increasing room sequence (`seq`) and authoritative `serverTimeUtc` so missed frames or reconnects automatically trigger `GET /api/v1/bootstrap/resync`, eliminating stale prices and clock skew across browsers.

---

## 17. Setup and Installation

### Prerequisites
- **Node.js** (tested on `v24.13.1` with `npm v11.8.0`; Node 18+ LTS compatible).
- Internet access in the browser only for optional CDNs (Tailwind CSS, Google Fonts, MapLibre GL / Esri raster map tiles — Maharashtra GeoJSON SVG map and local `assets/entities/` photography work offline when served over HTTP).

### Local Setup (Current Prototype)

```bash
# 1. Clone the repository
git clone https://github.com/vihanshah/Test-Terminal.git
cd Test-Terminal

# 2. Dependency installation is not required (package.json has zero external dependencies)

# 3. Build compiled index.html (optional unless js/ or css/ was modified)
npm run build

# 4. Run syntax, view-ID, and runtime verification
npm run verify

# 5. Start the local HTTP static server (defaults to http://localhost:3000)
npm start
```

> **Note:** Running `npm start` executes `node server.cjs`, binds `PORT` (default `3000`, auto-incrementing if in use), serves [index.html](index.html), and automatically runs `start http://localhost:3000` on Windows. Opening `index.html` directly via `file://` also works for static inspection, though running via `npm start` is recommended for relative asset/SPA fallback behavior.
>
> **Database & Backend Setup:** Not applicable yet; no PostgreSQL migrations, Redis containers, or backend services exist in this repository.

---

## 18. Environment Variables

| Variable | Purpose | Status | Required | Example |
|---|---|---|---|---|
| `PORT` | HTTP listening port for `server.cjs` static server | **Implemented** (`server.cjs:6`) | No (default `3000`) | `3000` |
| `DATABASE_URL` | PostgreSQL 16 connection URI | **Proposed** (`spec.md`) | Yes (when backend built) | `postgresql://postgres:password@localhost:5432/blackswan` |
| `REDIS_URL` | Redis 7 URI for BullMQ ticks & Socket.IO adapter | **Proposed** (`spec.md`) | Yes (when backend built) | `redis://localhost:6379` |
| `JWT_ACCESS_SECRET` | Signing key for short-lived participant/admin access tokens | **Proposed** (`spec.md`) | Yes (when backend built) | `<32-byte-random-hex>` |
| `JWT_REFRESH_SECRET` | Signing key for `HttpOnly` refresh cookies | **Proposed** (`spec.md`) | Yes (when backend built) | `<32-byte-random-hex>` |
| `CORS_ORIGIN` | Allowed frontend origin for API & Socket.IO | **Proposed** (`spec.md`) | Yes (when backend built) | `https://blackswan.example.edu` |
| `ADMIN_TOTP_ENCRYPTION_KEY` | Symmetric encryption key for optional Admin 2FA secrets | **Proposed** (`spec.md`) | Optional | `<32-byte-base64-key>` |
| `SESSION_DEFAULT_PRNG_SEED` | Default seeded PRNG integer for reproducible tick simulation | **Proposed** (`spec.md`) | Optional | `20260818` |
| `NODE_ENV` | Runtime mode flag for logging, TLS cookies, error redaction | **Proposed** (`spec.md`) | Recommended | `production` |

---

## 19. Development Workflow

- **Available `package.json` Scripts:**
  - `npm start` — Starts `node server.cjs` static HTTP server.
  - `npm run build` — Runs `node build_bulletproof_app.cjs` to rebuild [index.html](index.html) from `css/terminal.css`, HTML templates, and all 53 `js/*.js` modules. Always run this after editing any file in `js/`, `css/`, or `build_bulletproof_app.cjs`!
  - `npm run verify` — Sequentially runs `build`, `check_script_syntax.cjs`, `verify_view_ids.cjs`, and `test_runtime_sandbox.cjs`.
- **Linting:** No ESLint or Prettier script is currently configured in `package.json`.
- **Adding a New Instrument:** Add metadata to the appropriate `js/*-data.js` catalog (`market-data.js`, `fixed-income-data.js`, `etf-data.js`, etc.), optionally add an SVG logo in `js/asset-logos.js` (`assets/logos/`) and photography mapping in `js/entity-visuals.js` (`assets/entities/`), verify IDs pass `MarketState.getInstrument()`, and run `npm run verify`.
- **Adding a New Market Category or View Module:**
  1. Create `js/<module>-data.js`, `js/<module>-engine.js`, and `js/<module>-ui.js` using an IIFE exposing `global.<Namespace>`.
  2. Register files in dependency order near the top of `build_bulletproof_app.cjs` and embed the `<section id="view-...">` HTML container + sidebar `[data-view]` link if top-level.
  3. Wire routing in `js/app.js` (`navigateTo`) and `MARKET_CATEGORIES` / `renderMarketsView` in `js/markets-ui.js`.
  4. Recompile and validate via `npm run verify`.
- **Modifying Financial Math or Scenarios:** Update centralized formulas solely inside `TradingEngine`, `PortfolioEngine`, `FixedIncomeMath`, or domain engines (never duplicate pricing/fee math inside UI files), and test external shock updates through `BlackSwanMarket.updateMarketPrices`.

---

## 20. Testing

### Existing Verification Infrastructure (`npm run verify`)
1. **[check_script_syntax.cjs](check_script_syntax.cjs):** Extracts every `<script>` block from `index.html` and compiles it via Node `vm.Script`. *(Gap: logs syntax errors to stderr without calling `process.exit(1)`.)*
2. **[verify_view_ids.cjs](verify_view_ids.cjs):** Asserts every `[data-view]` navigation item in `index.html` has a matching `#view-<id>` section container (exits `1` if missing).
3. **[test_runtime_sandbox.cjs](test_runtime_sandbox.cjs):** Runs all inline `<script>` blocks (except script #1 Tailwind CDN config) inside a minimal mock `window`/`document` VM sandbox to catch load-time exceptions. *(Gap: does not invoke sub-views, chart mounts, order execution, or DOM rendering beyond boot.)*

### Missing Test Coverage Needed Before Competition Launch
- **Unit & Math Parity Tests:** Exact `Decimal.js` tests covering 0.1% fees, 2% property exit fees, weighted average cost basis, DCF/YTM solver, quarterly FD compounding/penalties, 365D money-market math, derived FX crosses, and portfolio double-counting invariants.
- **API Integration & Concurrency Tests:** Parallel teammate `BUY`/`SELL` race conditions under PostgreSQL `SELECT ... FOR UPDATE`, `Idempotency-Key` replay, `LIMIT` vs `cancelOrder` locks, MF dealing-window rejection/settlement, and RBAC `403` / zero-leakage scenario isolation checks.
- **Browser E2E & Load Tests:** Playwright multi-browser team sync flows and 50–100 concurrent user shock bursts (including Chrome visual layout verification across all viewports).

---

## 21. Security and Reliability

- **Existing State:** The current prototype runs entirely client-side with **zero authentication, zero authorization, no persistence**, `window.BlackSwanMarket` / `window.MarketState` directly inspectable/mutable from browser DevTools, unescaped `n.title`/`n.description` string interpolation in `js/notifications-ui.js`, and future `PRE_BLACK_SWAN_NEWS` bundled into client JS. Static mock API keys rendered in `#view-settings` (`bs_live_...`) are non-functional UI placeholders.
- **Required Before Live Competition (`spec.md`):**
  - Move all pricing, fee, cash, holding, clock, and scenario authority strictly server-side (`TEAM_MEMBERSHIPS` scoped by verified JWT `teamId`).
  - Hash organizer-issued passwords with `argon2id`; use short-lived access JWTs (`15m`) + `HttpOnly; SameSite=Strict` refresh cookies; add Zod validation & HTML escaping everywhere (`notifications-ui.js` XSS fix).
  - Use PostgreSQL row-level locking (`SELECT ... FOR UPDATE`), `Idempotency-Key` deduplication on trades/admin ops, immutable `cash_ledger_entries` and `audit_logs`, and Redis sliding-window rate limits.

---

## 22. Deployment

- **Current Static Hosting:** Configured in [vercel.json](vercel.json) (`cleanUrls: true`, `no-cache` headers on all routes, fallback rewrite `/.* -> /index.html`). Serves the static frontend demo only cleanly to Vercel or any static CDN.
- **Recommended Production Event Deployment (`spec.md`):**
  - Provision a container host (e.g., 4 vCPU / 8 GB RAM VM near event venue) running **Nginx/Caddy TLS proxy** -> **Fastify API + Socket.IO server** + **BullMQ Simulation Worker** + **PostgreSQL 16** + **Redis 7** (or host static SPA on Vercel calling the TLS backend with strict `CORS_ORIGIN`).
  - Enforce HTTPS/WSS (`TLS 1.3`), automated `pg_dump` snapshots every 15 minutes during competition hours, pre-event DB seeding & rehearsal drill (`T-24h`), and clean `GET /api/v1/health` monitoring (`DB + Redis + BullMQ lag`).

---

## 23. Current Implementation Status

| Module | UI | Backend | Database | Functional Status | Remaining Work |
|---|---|---|---|---|---|
| **App Shell, Router & Theme** | Complete | None | None | **Partially Complete** | Persist prefs; fix theme selector overwriting `body.className` & CRT class |
| **Dashboard (`#dashboard`)** | Complete | None | None | **Partially Complete** | Wire backend snapshots/timeline; fix Forex ticker `.currentPrice`, `perfRange`, tooltip |
| **Equities, Detail, Compare & Intel Graph** | Complete | None | None | **Frontend Prototype** | Wire live APIs, fix `riskClass` typo (`stock-compare-ui.js`), move fundamentals/network to catalog |
| **Crypto Markets & Terminal** | Complete | None | None | **Prototype + Synthetic Book** | Add confirmation modal, HTML disabled button states, server book/liquidity, fix Command Palette fields |
| **Commodities & Real Estate / REITs** | Complete | None | None | **Frontend Prototype** | Fix cross-detail form state leak, server supply locks & idempotent rent scheduler, SVG map pan |
| **Bonds, Bond SIP & Fixed Deposits** | Complete | None | None | **Frontend Prototype** | Block defaulted bonds in trading, align `FIN-004` maturity/call years, atomic SIP rollback |
| **Mutual Funds, ETFs & Money Market** | Complete | None | None | **Partially Complete** | Fix broken canvas `.setData` chart mounts across all 3 details; enforce MF freeze checks & ETF expense deduction |
| **Forex** | Complete | None | None | **Partially Complete** | Enforce `pair.minQty`, respect `pair.frozen`, finalize `mid` vs `bid/ask` execution policy |
| **Market at a Glance Terminal** | Complete | None | None | **Frontend Prototype** | Replace proxy sector sparklines with server history snapshots |
| **Trading, Orders & Portfolio Valuation** | Complete | None | None | **Frontend Prototype (RAM)** | Move to ACID PostgreSQL transactions, unify modal title, paginate ledger & fix filtered CSV export |
| **Watchlist & Price Alerts** | Partial UI | None | None | **Partially Complete** | Add note input writer, build backend price alerts & persistence |
| **News & Economic Calendar** | Complete | None | None | **Prototype + Static Seeds** | Split unpublished scenarios from client bundle, fix tick-4 & `CAL`/`ECAL` merge bugs, auto-release calendar actuals |
| **Notifications (Bell & Page)** | Complete | None | None | **UI-Only / Unwired Engine** | Rewrite broken `MarketEngine` reference, escape template HTML strings, add backend pipeline & WS delivery |
| **Leaderboard & Event Rules** | Complete | None | None | **Mock Peer Bots / Static Rules** | Replace `PEER_NAMES` bots with real team standings & snapshot API; bind dynamic rulebook |
| **Settings & Support** | UI Shell | None | None | **UI-Only / Mock Readouts** | Remove fake gateway/DMA key placeholders, connect real WS latency & ticket endpoint |
| **Authentication & Admin Console** | Missing UI | None | None | **Console-Only (`BlackSwanMarket`)** | Build login/RBAC, Admin Studio UI, Scenario Studio, team oversight, strip window shock hooks |

---

## 24. Roadmap

Aligned with Phases 1–7 in [spec.md](spec.md):
1. **Foundation, DB & Auth:** Scaffold TypeScript/Fastify + PostgreSQL Prisma schema + Redis, participant/admin auth (`argon2id` + RBAC), and team/catalog seeders.
2. **ACID Trading & Accounting Core:** Migrate `TradingEngine` & `PortfolioEngine` into server row-locked transactions (`decimal.js`, `Idempotency-Key`, immutable `cash_ledger_entries`).
3. **Authoritative Simulation & Domain Lifecycles:** Move tick loop & deterministic keyed PRNG to BullMQ worker; port causal tick layers, coupons, maturities, SIPs, MF dealing windows, and rental credits; fix broken MF/ETF/MM charts & Dashboard bugs.
4. **Watchlists, Alerts, News, Calendar & Notifications:** Persist watchlists/notes, activate server Price Alerts, build non-leaking News & Economic Calendar release flows, and wire XSS-safe Notification pipeline.
5. **Realtime Socket.IO & Multi-Team Leaderboard:** Connect live rooms (`session`, `team`, `user`, `admin`), sequence-gap resync, real team standings, and live header/sidebar synchronization.
6. **Admin Studio & Scenario Engine:** Launch protected `/admin` control center, confidential scenario staging/dry-run/trigger auditing, and remove `window.BlackSwanMarket` from participant builds.
7. **Verification & Competition Launch:** Fix `check_script_syntax.cjs` exit code, add Vitest/Playwright E2E & concurrency suites, run 100-user load rehearsals, and deploy with 15-minute backups.

---

## 25. Known Limitations

- **Zero Data Persistence:** Refreshing or closing the tab resets `cashBalance` to `₹10,00,000` and erases all orders, holdings, positions, read news, and clock progress.
- **Single-User Hardcoded Session:** Every browser operates independently as `TEAM-01` / `QUANT_07` (`Rank #7` static badge); teammates cannot collaborate or share a live account.
- **Client-Side Price Divergence & Console Exposure:** Ticks after boot use `Math.random()` inside local RAM, future scheduled news sits in client JS, and `window.BlackSwanMarket` allows any user to manipulate prices in DevTools.
- **Active Frontend Defects Documented in Code:** Unwired `NotificationsEngine`, broken canvas mounts in `etf-ui.js` / `mutual-funds-ui.js` / `money-market-ui.js`, incomplete Dashboard chart range/tooltip bindings & Forex lookup mismatch, unfiltered CSV export, fake Settings/Support readouts, and mock Leaderboard bots.
- **Verification Scope:** `npm run verify` validates syntax, `#view-*` IDs, and boot-time JS execution only—live UI interaction, financial invariants, concurrency, and multi-browser state sync are untested automatically today.

---

## 26. Contribution and Development Guidelines

- **Modular Separation:** Keep market catalogs (`*-data.js`), mathematical/state engines (`*-engine.js`, `fixed-income-math.js`), and DOM templates (`*-ui.js`) cleanly decoupled. Never compute fees, cost basis, or P&L directly inside UI click handlers.
- **Shared Component & Helper Reuse:** Use `MarketUtils` (`round2`, `round4`, `esc`, `fmtINR`), `CardUI`, `BadgeUI`, `AssetLogos`, and `EntityVisuals` rather than recreating formatting, card wrappers, or icon fallbacks per market.
- **Numerical & Visual Conventions:** Keep all prices, deltas, percentages, balances, quantities, and identifiers inside `.font-num` (`IBM Plex Mono` with `tabular-nums`) and normal prose in `Inter`. Maintain high-contrast dark surfaces without heavy neon glow.
- **Build Discipline:** Never hand-edit [index.html](index.html) directly for permanent changes—always edit source files under `js/`, `css/`, or `build_bulletproof_app.cjs`, then run `npm run verify` before committing.

---

## 27. License

No standalone `LICENSE` file exists in the repository root. [package.json](package.json) declares `"license": "ISC"`; event organizers or repository owners should confirm licensing terms before public redistribution.
