/**
 * Black Swan Terminal - Stock Intelligence Relationship Data Engine
 * Combines live simulation state relationships (Sector, Peers, Benchmarks, ETFs, News Exposure)
 * with explicitly tagged simulated business ecosystem connections (Suppliers, Customers, Group Affiliates).
 * Never fabricates contract percentages, fake financials, or hidden admin Black Swan scenarios.
 */
(function (global) {
  'use strict';

  const { state, getStock, getAllStocks, getCommodity, getAllEtfs } = global.MarketState;

  // Explicitly configured simulated ecosystem connections (tagged origin: 'Simulation Network')
  // Structural directional links only; no fabricated contract revenue or COGS percentages.
  const ECOSYSTEM_LINKS = [
    // Automotive & Metals Supply Chain
    { src: 'TATASTEEL', tgt: 'TATAMOTORS', relType: 'SUPPLIER', role: 'Component / Steel Supplier', strength: 'Major', desc: 'Flat and automotive-grade steel input relationship configured in simulation.' },
    { src: 'HINDALCO', tgt: 'TATAMOTORS', relType: 'SUPPLIER', role: 'Component / Aluminium Supplier', strength: 'Moderate', desc: 'Rolled aluminium & EV enclosure structural metal link in simulation.' },
    { src: 'TCS', tgt: 'TATAMOTORS', relType: 'SUPPLIER', role: 'Technology Provider', strength: 'Moderate', desc: 'Enterprise software and connected-vehicle IT engineering support.' },
    { src: 'ALUMINIUM', tgt: 'TATAMOTORS', relType: 'SUPPLIER', role: 'Raw Material Input (Metal)', strength: 'Moderate', isCommodity: true, desc: 'Industrial aluminium commodity price sensitivity for auto body components.' },
    { src: 'COPPER', tgt: 'TATAMOTORS', relType: 'SUPPLIER', role: 'EV Wiring Input (Commodity)', strength: 'Minor', isCommodity: true, desc: 'Copper wiring harness cost sensitivity in simulation model.' },

    { src: 'TATASTEEL', tgt: 'MARUTI', relType: 'SUPPLIER', role: 'Component / Steel Supplier', strength: 'Major', desc: 'Sheet and structural automotive steel relationship in simulation.' },
    { src: 'HINDALCO', tgt: 'MARUTI', relType: 'SUPPLIER', role: 'Aluminium Input Provider', strength: 'Moderate', desc: 'Powertrain & body aluminium casting supply link.' },
    { src: 'TATASTEEL', tgt: 'M&M', relType: 'SUPPLIER', role: 'Component / Steel Supplier', strength: 'Major', desc: 'SUV & tractor chassis steel relationship in simulation.' },
    { src: 'INFY', tgt: 'M&M', relType: 'SUPPLIER', role: 'Technology Provider', strength: 'Minor', desc: 'Enterprise manufacturing ERP & digital dealer systems.' },

    // Tata Group Affiliates (Parent / Group Company links)
    { src: 'TATAMOTORS', tgt: 'TCS', relType: 'AFFILIATE', role: 'Group Company Affiliate', strength: 'Moderate', bidirectional: true, desc: 'Shared Tata simulation conglomerate group association.' },
    { src: 'TATAMOTORS', tgt: 'TATASTEEL', relType: 'AFFILIATE', role: 'Group Company Affiliate', strength: 'Moderate', bidirectional: true, desc: 'Shared Tata simulation conglomerate group association.' },
    { src: 'TCS', tgt: 'TATASTEEL', relType: 'AFFILIATE', role: 'Group Company Affiliate', strength: 'Moderate', bidirectional: true, desc: 'Shared Tata simulation conglomerate group association.' },

    // Metals & Macro Commodities + Power/EPC
    { src: 'ALUMINIUM', tgt: 'HINDALCO', relType: 'SUPPLIER', role: 'Primary Commodity Benchmark', strength: 'Major', isCommodity: true, desc: 'Upstream LME/simulation aluminium price linkage.' },
    { src: 'COPPER', tgt: 'HINDALCO', relType: 'SUPPLIER', role: 'Refined Metal Benchmark', strength: 'Moderate', isCommodity: true, desc: 'Copper rod & refining price sensitivity.' },
    { src: 'HINDALCO', tgt: 'HINDUNILVR', relType: 'SUPPLIER', role: 'Packaging Material Supplier', strength: 'Minor', desc: 'Flexible foil & consumer packaging input relationship.' },
    { src: 'HINDALCO', tgt: 'ITC', relType: 'SUPPLIER', role: 'Packaging Material Supplier', strength: 'Minor', desc: 'Food & FMCG packaging foil association.' },
    { src: 'TATASTEEL', tgt: 'LT', relType: 'SUPPLIER', role: 'Construction Steel Supplier', strength: 'Major', desc: 'Heavy structural steel supply to EPC construction projects.' },
    { src: 'HINDALCO', tgt: 'LT', relType: 'SUPPLIER', role: 'Transmission Metal Supplier', strength: 'Moderate', desc: 'Aluminium conductor & copper substation equipment inputs.' },
    { src: 'LT', tgt: 'TATASTEEL', relType: 'SUPPLIER', role: 'Industrial EPC Contractor', strength: 'Moderate', desc: 'Blast furnace & steel plant engineering support.' },
    { src: 'NTPC', tgt: 'TATASTEEL', relType: 'SUPPLIER', role: 'Industrial Power Provider', strength: 'Moderate', desc: 'Baseload industrial grid power & industrial utility link.' },

    // Energy, Refining, Utilities & Commodities
    { src: 'CRUDE', tgt: 'ONGC', relType: 'SUPPLIER', role: 'Crude Oil Benchmark', strength: 'Major', isCommodity: true, desc: 'Direct upstream realization sensitivity to crude oil prices.' },
    { src: 'NATGAS', tgt: 'ONGC', relType: 'SUPPLIER', role: 'Natural Gas Benchmark', strength: 'Moderate', isCommodity: true, desc: 'Domestic offshore & onshore gas benchmark linkage.' },
    { src: 'LT', tgt: 'ONGC', relType: 'SUPPLIER', role: 'Offshore EPC Partner', strength: 'Moderate', desc: 'Offshore platform fabrication & engineering contractor.' },
    { src: 'ONGC', tgt: 'RELIANCE', relType: 'SUPPLIER', role: 'Upstream Energy Supplier', strength: 'Moderate', desc: 'Domestic crude & natural gas feedstock ecosystem link.' },
    { src: 'ONGC', tgt: 'NTPC', relType: 'SUPPLIER', role: 'Fuel & Gas Supplier', strength: 'Minor', desc: 'Natural gas supply for gas-turbine power stations.' },
    { src: 'CRUDE', tgt: 'RELIANCE', relType: 'SUPPLIER', role: 'Refining Feedstock Input', strength: 'Major', isCommodity: true, desc: 'Primary oil-to-chemicals refining margin feedstock exposure.' },
    { src: 'NATGAS', tgt: 'NTPC', relType: 'SUPPLIER', role: 'Thermal Fuel Input', strength: 'Minor', isCommodity: true, desc: 'Natural gas input sensitivity for combined-cycle units.' },
    { src: 'LT', tgt: 'RELIANCE', relType: 'SUPPLIER', role: 'Industrial EPC Contractor', strength: 'Moderate', desc: 'Petrochemical, refinery & clean-energy construction partner.' },
    { src: 'LT', tgt: 'NTPC', relType: 'SUPPLIER', role: 'Power Plant EPC Builder', strength: 'Major', desc: 'Boiler-turbine-generator & solar substation construction partner.' },

    // Banking, IT & Enterprise Services
    { src: 'TCS', tgt: 'HDFCBANK', relType: 'SUPPLIER', role: 'Technology Provider', strength: 'Major', desc: 'Core banking digital architecture & payments IT provider.' },
    { src: 'INFY', tgt: 'HDFCBANK', relType: 'SUPPLIER', role: 'Technology Provider', strength: 'Moderate', desc: 'Enterprise cloud modernization & analytics support.' },
    { src: 'INFY', tgt: 'ICICIBANK', relType: 'SUPPLIER', role: 'Technology Provider', strength: 'Major', desc: 'Core digital banking platform & cybersecurity partner.' },
    { src: 'WIPRO', tgt: 'ICICIBANK', relType: 'SUPPLIER', role: 'Technology Provider', strength: 'Minor', desc: 'IT infrastructure & managed cloud services.' },
    { src: 'TCS', tgt: 'SBIN', relType: 'SUPPLIER', role: 'Technology Provider', strength: 'Major', desc: 'Core banking system support and branch automation services.' },
    { src: 'WIPRO', tgt: 'SUNPHARMA', relType: 'SUPPLIER', role: 'Technology Provider', strength: 'Minor', desc: 'Regulatory ERP & manufacturing IT systems provider.' },
    { src: 'INFY', tgt: 'RELIANCE', relType: 'SUPPLIER', role: 'Technology Provider', strength: 'Moderate', desc: 'Enterprise cloud & retail SAP transformation services.' },
    { src: 'TCS', tgt: 'BHARTIARTL', relType: 'SUPPLIER', role: 'Technology Provider', strength: 'Moderate', desc: 'Telecom OSS/BSS billing and 5G digital software services.' },
    { src: 'INFY', tgt: 'HINDUNILVR', relType: 'SUPPLIER', role: 'Technology Provider', strength: 'Minor', desc: 'FMCG distribution & analytics ERP support.' },
    { src: 'TCS', tgt: 'ITC', relType: 'SUPPLIER', role: 'Technology Provider', strength: 'Minor', desc: 'Supply-chain digitization & enterprise IT partner.' },

    // Institutional Corporate Finance & Infrastructure Links
    { src: 'HDFCBANK', tgt: 'LT', relType: 'CUSTOMER', role: 'Banking Partner', strength: 'Moderate', desc: 'Working capital guarantees & corporate treasury services.' },
    { src: 'SBIN', tgt: 'LT', relType: 'SUPPLIER', role: 'Project Finance Provider', strength: 'Major', desc: 'Large infrastructure project lending & PSU syndication.' },
    { src: 'SBIN', tgt: 'NTPC', relType: 'SUPPLIER', role: 'Project Finance Provider', strength: 'Major', desc: 'Long-term power utility & renewable capex financing.' },
    { src: 'ICICIBANK', tgt: 'RELIANCE', relType: 'SUPPLIER', role: 'Institutional Banking Partner', strength: 'Moderate', desc: 'Trade finance & institutional capital structuring.' },
    { src: 'HDFCBANK', tgt: 'MARUTI', relType: 'SUPPLIER', role: 'Retail Auto Finance Partner', strength: 'Moderate', desc: 'Dealer inventory & retail passenger vehicle loan ecosystem.' },

    // Telecom & Pharma Ecosystem Links
    { src: 'LT', tgt: 'BHARTIARTL', relType: 'SUPPLIER', role: 'Network Infra Builder', strength: 'Moderate', desc: 'Enterprise fiber rollout & telecom tower construction.' },
    { src: 'BHARTIARTL', tgt: 'HDFCBANK', relType: 'SUPPLIER', role: 'Service Provider (Enterprise Telecom)', strength: 'Minor', desc: 'Branch enterprise connectivity & cloud VPN services.' },
    { src: 'LT', tgt: 'CIPLA', relType: 'SUPPLIER', role: 'Facility Engineering Partner', strength: 'Minor', desc: 'Cleanroom pharmaceutical manufacturing facility construction.' },
    { src: 'WIPRO', tgt: 'CIPLA', relType: 'SUPPLIER', role: 'Technology Provider', strength: 'Minor', desc: 'Quality compliance & manufacturing analytics IT.' }
  ];

  function getStockEventExposures(ticker, sector) {
    const newsList = Array.isArray(state.news) ? state.news : [];
    return newsList.filter((n) => {
      const stocks = Array.isArray(n.affectedStocks) ? n.affectedStocks : [];
      const sectors = Array.isArray(n.affectedSectors) ? n.affectedSectors : [];
      return stocks.includes(ticker) || (sector && sectors.includes(sector));
    });
  }

  /**
   * Build the structured relationship graph dataset centered on a given stock ticker.
   * Returns { center, nodes, edges, countsByCategory, activeEvents }.
   */
  function getNetworkForStock(ticker) {
    const sym = String(ticker || '').toUpperCase().trim();
    const stock = getStock(sym);
    if (!stock) {
      return {
        center: null,
        nodes: [],
        edges: [],
        countsByCategory: {},
        activeEvents: []
      };
    }

    const activeEvents = getStockEventExposures(stock.ticker, stock.sector);
    const hasStockEventExposure = activeEvents.length > 0;

    const nodes = [];
    const edges = [];
    const seenNodeIds = new Set();
    const nodeById = new Map();

    const addNode = (nodeObj) => {
      if (seenNodeIds.has(nodeObj.id)) {
        const existing = nodeById.get(nodeObj.id);
        if (existing) {
          if (!Array.isArray(existing.categories)) existing.categories = [existing.category];
          if (nodeObj.category && !existing.categories.includes(nodeObj.category)) {
            existing.categories.push(nodeObj.category);
          }
          if (!Array.isArray(existing.roles)) {
            existing.roles = existing.relationshipLabel ? [existing.relationshipLabel] : [];
          }
          if (nodeObj.relationshipLabel && !existing.roles.includes(nodeObj.relationshipLabel)) {
            existing.roles.push(nodeObj.relationshipLabel);
            existing.relationshipLabel = existing.roles.join(' · ');
          }
          if (nodeObj.eventExposed) existing.eventExposed = true;
        }
        return existing || nodeObj;
      }
      seenNodeIds.add(nodeObj.id);
      nodeObj.categories = nodeObj.category ? [nodeObj.category] : [];
      nodeObj.roles = nodeObj.relationshipLabel ? [nodeObj.relationshipLabel] : [];
      nodeById.set(nodeObj.id, nodeObj);
      nodes.push(nodeObj);
      return nodeObj;
    };

    const centerNode = {
      id: stock.ticker,
      entityType: 'STOCK',
      category: 'CENTER',
      name: stock.name,
      symbol: stock.ticker,
      exchange: 'SIM',
      sector: stock.sector,
      currentPrice: stock.currentPrice,
      absChange: stock.absChange,
      pctChange: stock.pctChange,
      marketCap: stock.marketCap,
      volume: stock.volume,
      openAction: `openStockDetail('${stock.ticker}')`,
      explorable: true,
      eventExposed: hasStockEventExposure,
      eventCount: activeEvents.length,
      dataOrigin: 'MARKET_STATE'
    };

    // 1. Directional & Ecosystem Relationships (Suppliers, Customers, Affiliates)
    ECOSYSTEM_LINKS.forEach((link, idx) => {
      const isOutbound = link.src === stock.ticker;
      const isInbound = link.tgt === stock.ticker;
      if (!isOutbound && !isInbound) return;

      const peerSym = isOutbound ? link.tgt : link.src;
      let category = link.relType;
      let relLabel = link.role;
      let direction = 'BIDIRECTIONAL';

      if (link.relType === 'AFFILIATE') {
        category = 'RELATED';
        direction = 'BIDIRECTIONAL';
      } else if (isInbound) {
        // Peer supplies/provides to center stock -> SUPPLIER
        category = 'SUPPLIER';
        direction = 'INBOUND';
        relLabel = link.role;
      } else {
        // Center stock supplies/provides to peer -> CUSTOMER
        category = 'CUSTOMER';
        direction = 'OUTBOUND';
        relLabel = link.relType === 'CUSTOMER' ? link.role : 'Downstream Customer';
      }

      let entityObj = null;
      let entityType = 'STOCK';
      if (link.isCommodity && getCommodity) {
        const comm = getCommodity(peerSym);
        if (comm) {
          entityType = 'COMMODITY';
          const commEvents = getStockEventExposures(comm.symbol, comm.category);
          entityObj = {
            id: comm.symbol,
            entityType,
            category,
            relationshipLabel: relLabel,
            strength: link.strength || null,
            direction,
            name: comm.name,
            symbol: comm.symbol,
            exchange: 'COMM',
            sector: comm.category,
            currentPrice: comm.currentPrice,
            absChange: comm.absChange,
            pctChange: comm.pctChange,
            unitLower: comm.unitLower || '',
            openAction: `openCommodityDetail('${comm.symbol}')`,
            explorable: false,
            eventExposed: commEvents.length > 0,
            dataOrigin: 'Simulation Network + Commodity Market'
          };
        }
      } else {
        const peerStock = getStock(peerSym);
        if (peerStock) {
          const peerEvents = getStockEventExposures(peerStock.ticker, peerStock.sector);
          entityObj = {
            id: peerStock.ticker,
            entityType: 'STOCK',
            category,
            relationshipLabel: relLabel,
            strength: link.strength || null,
            direction,
            name: peerStock.name,
            symbol: peerStock.ticker,
            exchange: 'SIM',
            sector: peerStock.sector,
            currentPrice: peerStock.currentPrice,
            absChange: peerStock.absChange,
            pctChange: peerStock.pctChange,
            marketCap: peerStock.marketCap,
            openAction: `openStockDetail('${peerStock.ticker}')`,
            explorable: true,
            eventExposed: peerEvents.length > 0,
            dataOrigin: 'Simulation Network'
          };
        }
      }

      if (entityObj) {
        addNode(entityObj);
        edges.push({
          id: `EDGE-ECO-${idx}-${entityObj.id}`,
          source: direction === 'INBOUND' ? entityObj.id : centerNode.id,
          target: direction === 'INBOUND' ? centerNode.id : entityObj.id,
          category,
          label: relLabel,
          direction,
          strength: link.strength || null,
          description: link.desc,
          dataOrigin: 'Simulation Network Config',
          eventExposed: entityObj.eventExposed
        });
      }
    });

    // 2. Competitors / Sector Peers (strictly from live Stock Universe same sector)
    const peers = (getAllStocks ? getAllStocks() : []).filter((p) => p.sector === stock.sector && p.ticker !== stock.ticker);
    peers.forEach((p) => {
      const peerEvents = getStockEventExposures(p.ticker, p.sector);
      const id = `COMP-${p.ticker}`;
      // If peer already in ecosystem node (e.g., RELIANCE <-> ONGC, TCS <-> TATAMOTORS), merge Competitor role onto canonical node
      const nodeId = seenNodeIds.has(p.ticker) ? p.ticker : id;
      addNode({
        id: nodeId,
        symbol: p.ticker,
        entityType: 'STOCK',
        category: 'COMPETITOR',
        relationshipLabel: `${stock.sector} Peer`,
        strength: 'Sector Peer',
        direction: 'BIDIRECTIONAL',
        name: p.name,
        exchange: 'SIM',
        sector: p.sector,
        currentPrice: p.currentPrice,
        absChange: p.absChange,
        pctChange: p.pctChange,
        marketCap: p.marketCap,
        relPerfPct: Math.round((p.pctChange - stock.pctChange) * 100) / 100,
        openAction: `openStockDetail('${p.ticker}')`,
        explorable: true,
        eventExposed: peerEvents.length > 0,
        dataOrigin: 'MARKET_STATE (Sector)'
      });
      edges.push({
        id: `EDGE-COMP-${p.ticker}`,
        source: centerNode.id,
        target: nodeId,
        category: 'COMPETITOR',
        label: `Sector Peer (${stock.sector})`,
        direction: 'BIDIRECTIONAL',
        strength: 'Peer',
        description: `Competes directly in the ${stock.sector} simulation sector.`,
        dataOrigin: 'MARKET_STATE',
        eventExposed: peerEvents.length > 0
      });
    });

    // 3. Sector Classification Node (cap-weighted performance from live MarketState)
    const sectorAll = (getAllStocks ? getAllStocks() : []).filter((s) => s.sector === stock.sector);
    const secCap = sectorAll.reduce((sum, s) => sum + (s.marketCap || 0), 0);
    const secRet = secCap > 0
      ? Math.round((sectorAll.reduce((sum, s) => sum + s.pctChange * (s.marketCap || 0), 0) / secCap) * 100) / 100
      : stock.pctChange;
    const secNodeId = `SEC-${stock.sector.toUpperCase()}`;
    addNode({
      id: secNodeId,
      symbol: stock.sector.toUpperCase(),
      entityType: 'SECTOR',
      category: 'SECTOR',
      relationshipLabel: 'Primary Sector',
      strength: `${stock.sectorSensitivity.toFixed(2)}x Beta`,
      direction: 'OUTBOUND',
      name: `${stock.sector} Sector (${sectorAll.length} stocks)`,
      exchange: 'SECTOR',
      sector: stock.sector,
      currentPrice: null,
      pctChange: secRet,
      openAction: `setEquitySector('${stock.sector}'); setMarketCategory('equity');`,
      explorable: false,
      eventExposed: activeEvents.some((n) => (n.affectedSectors || []).includes(stock.sector)),
      dataOrigin: 'MARKET_STATE'
    });
    edges.push({
      id: `EDGE-SEC-${secNodeId}`,
      source: centerNode.id,
      target: secNodeId,
      category: 'SECTOR',
      label: `Sector (${stock.sectorSensitivity.toFixed(2)}x)`,
      direction: 'BIDIRECTIONAL',
      strength: null,
      description: `${stock.name} carries a ${stock.sectorSensitivity.toFixed(2)}x sensitivity beta to ${stock.sector} shocks.`,
      dataOrigin: 'MARKET_STATE',
      eventExposed: hasStockEventExposure
    });

    // 4. Simulation Benchmark Indices (only configured indices where stock has weight)
    const idxConfigs = [
      { key: 'NIFTY50', weight: stock.niftyWeight, label: 'SIM NIFTY 50' },
      { key: 'SENSEX', weight: stock.sensexWeight, label: 'SIM SENSEX' }
    ];
    idxConfigs.forEach((ic) => {
      const idxObj = state.indices && state.indices[ic.key];
      if (!idxObj || !ic.weight || ic.weight <= 0) return;
      const nid = `IDX-${ic.key}`;
      const wtPct = (ic.weight * 100).toFixed(1);
      addNode({
        id: nid,
        symbol: ic.key,
        entityType: 'INDEX',
        category: 'INDEX',
        relationshipLabel: `Constituent (${wtPct}%)`,
        strength: `${wtPct}% Weight`,
        direction: 'BIDIRECTIONAL',
        name: idxObj.name || ic.label,
        exchange: 'INDEX',
        sector: 'Benchmark Index',
        currentPrice: idxObj.currentValue,
        absChange: idxObj.absChange,
        pctChange: idxObj.pctChange,
        openAction: `setMarketCategory('indices')`,
        explorable: false,
        eventExposed: Math.abs(idxObj.pctChange) >= 0.5,
        dataOrigin: 'MARKET_STATE (Index Weight)'
      });
      edges.push({
        id: `EDGE-${nid}`,
        source: centerNode.id,
        target: nid,
        category: 'INDEX',
        label: `Index Weight ${wtPct}%`,
        direction: 'BIDIRECTIONAL',
        strength: `${wtPct}%`,
        description: `Configured ${wtPct}% index weight in ${idxObj.name}.`,
        dataOrigin: 'MARKET_STATE',
        eventExposed: hasStockEventExposure
      });
    });

    // 5. ETF Shared Exposures (strictly from configured EtfData baskets holding this stock)
    const etfs = getAllEtfs ? getAllEtfs() : [];
    etfs.forEach((etf) => {
      const item = (etf.basket || []).find((b) => b.ticker === stock.ticker);
      if (!item) return;
      const eid = `ETF-${etf.id}`;
      addNode({
        id: eid,
        symbol: etf.ticker,
        entityType: 'ETF',
        category: 'INDEX',
        relationshipLabel: `ETF Basket (${item.weightPct}%)`,
        strength: `${item.weightPct}% Basket`,
        direction: 'BIDIRECTIONAL',
        name: etf.name,
        exchange: 'ETF',
        sector: etf.category || 'ETF',
        currentPrice: etf.currentPrice,
        absChange: etf.absChange,
        pctChange: etf.pctChange,
        openAction: `openEtfDetail('${etf.id}')`,
        explorable: false,
        eventExposed: hasStockEventExposure,
        dataOrigin: 'EtfData (Configured Basket)'
      });
      edges.push({
        id: `EDGE-${eid}`,
        source: centerNode.id,
        target: eid,
        category: 'SHARED_EXPOSURE',
        label: `Held ${item.weightPct}% in ETF`,
        direction: 'BIDIRECTIONAL',
        strength: `${item.weightPct}%`,
        description: `${stock.ticker} comprises ${item.weightPct}% of ${etf.name} underlying basket.`,
        dataOrigin: 'EtfData',
        eventExposed: hasStockEventExposure
      });
    });

    const countsByCategory = {};
    nodes.forEach((n) => {
      const cats = Array.isArray(n.categories) && n.categories.length > 0 ? n.categories : [n.category];
      cats.forEach((c) => {
        countsByCategory[c] = (countsByCategory[c] || 0) + 1;
      });
    });

    return {
      center: centerNode,
      nodes,
      edges,
      countsByCategory,
      activeEvents
    };
  }

  global.StockNetworkData = {
    ECOSYSTEM_LINKS,
    getNetworkForStock
  };
})(typeof window !== 'undefined' ? window : globalThis);
