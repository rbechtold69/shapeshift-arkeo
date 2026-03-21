import { useState, useEffect, useCallback } from 'react'
import { JsonRpcProvider, formatEther } from 'ethers'
import './App.css'

// Arkeo-powered and fallback RPCs — Multi-provider support
const CHAINS = {
  thorchain: {
    name: 'THORChain',
    type: 'cosmos',
    rpc: 'https://thornode.ninerealms.com',
    midgard: 'https://midgard.ninerealms.com/v2',
    symbol: 'RUNE',
    color: '#23DCC8',
    arkeo: false, // No THORChain provider on Arkeo yet
    providers: [],
  },
  ethereum: {
    name: 'Ethereum',
    type: 'evm',
    rpc: 'https://rpc.arkeomarketplace.com/oxfury/eth-mainnet-fullnode',
    symbol: 'ETH',
    color: '#627EEA',
    arkeo: true,
    providers: ['0xFury', 'InnovationTheory'],
  },
  base: {
    name: 'Base',
    type: 'evm',
    rpc: 'https://rpc.arkeomarketplace.com/liquify/base-mainnet-fullnode',
    symbol: 'ETH',
    color: '#0052FF',
    arkeo: true,
    providers: ['Liquify', '0xFury', 'InnovationTheory'],
  },
  bsc: {
    name: 'BNB Chain',
    type: 'evm',
    rpc: 'https://rpc.arkeomarketplace.com/liquify/bsc-mainnet-fullnode',
    symbol: 'BNB',
    color: '#F0B90B',
    arkeo: true,
    providers: ['Liquify'],
  },
  polygon: {
    name: 'Polygon',
    type: 'evm',
    rpc: 'https://rpc.arkeomarketplace.com/liquify/polygon-mainnet-fullnode',
    symbol: 'MATIC',
    color: '#8247E5',
    arkeo: true,
    providers: ['Liquify'],
  },
  arbitrum: {
    name: 'Arbitrum',
    type: 'evm',
    rpc: 'https://rpc.arkeomarketplace.com/everstake/arbitrum-mainnet-fullnode',
    symbol: 'ETH',
    color: '#28A0F0',
    arkeo: true,
    providers: ['Everstake'],
  },
}

interface Pool {
  asset: string
  assetDepth: string
  runeDepth: string
  assetPrice: string
  assetPriceUSD: string
  volume24h: string
  status: string
  annualPercentageRate: string
}

interface NetworkInfo {
  bondingAPY: string
  totalReserve: string
  totalPooledRune: string
  activeBonds: string[]
  activeNodeCount: string
}

interface ChainStatus {
  name: string
  block: string
  latency: number
  arkeo: boolean
  online: boolean
}

function App() {
  const [pools, setPools] = useState<Pool[]>([])
  const [network, setNetwork] = useState<NetworkInfo | null>(null)
  const [chainStatuses, setChainStatuses] = useState<ChainStatus[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchAddress, setSearchAddress] = useState('')
  const [balanceResult, setBalanceResult] = useState<{ chain: string; balance: string; latency: number } | null>(null)

  const fetchData = useCallback(async () => {
    try {
      setError(null)
      
      // Fetch THORChain pool data via Midgard
      const poolsRes = await fetch('https://midgard.ninerealms.com/v2/pools?status=available&period=24h')
      const poolsData = await poolsRes.json()
      
      // Sort by TVL (runeDepth)
      const sorted = poolsData
        .sort((a: Pool, b: Pool) => parseFloat(b.runeDepth) - parseFloat(a.runeDepth))
        .slice(0, 12)
      setPools(sorted)

      // Fetch network info
      const netRes = await fetch('https://midgard.ninerealms.com/v2/network')
      const netData = await netRes.json()
      setNetwork(netData)

      // Check chain statuses
      const statuses: ChainStatus[] = []
      for (const [, chain] of Object.entries(CHAINS)) {
        const start = performance.now()
        try {
          if (chain.type === 'evm') {
            const provider = new JsonRpcProvider(chain.rpc)
            const block = await provider.getBlockNumber()
            statuses.push({
              name: chain.name,
              block: block.toLocaleString(),
              latency: Math.round(performance.now() - start),
              arkeo: chain.arkeo,
              online: true,
            })
          } else {
            const res = await fetch(`${chain.rpc}/thorchain/lastblock`)
            const data = await res.json()
            statuses.push({
              name: chain.name,
              block: data[0]?.thorchain || '?',
              latency: Math.round(performance.now() - start),
              arkeo: chain.arkeo,
              online: true,
            })
          }
        } catch {
          statuses.push({
            name: chain.name,
            block: '—',
            latency: Math.round(performance.now() - start),
            arkeo: chain.arkeo,
            online: false,
          })
        }
      }
      setChainStatuses(statuses)
      setLoading(false)
    } catch (err: any) {
      setError(err.message || 'Failed to fetch data')
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
    const interval = setInterval(fetchData, 30000)
    return () => clearInterval(interval)
  }, [fetchData])

  const lookupBalance = async () => {
    if (!searchAddress.startsWith('0x') || searchAddress.length !== 42) {
      setError('Enter a valid EVM address (0x...)')
      return
    }
    try {
      setError(null)
      // Use Base via Arkeo
      const start = performance.now()
      const provider = new JsonRpcProvider(CHAINS.base.rpc)
      const balance = await provider.getBalance(searchAddress)
      setBalanceResult({
        chain: 'Base',
        balance: parseFloat(formatEther(balance)).toFixed(6) + ' ETH',
        latency: Math.round(performance.now() - start),
      })
    } catch (err: any) {
      setError(err.message)
    }
  }

  const formatRune = (amount: string) => {
    return (parseFloat(amount) / 1e8).toLocaleString(undefined, { maximumFractionDigits: 0 })
  }

  const formatUSD = (amount: string) => {
    return '$' + parseFloat(amount).toLocaleString(undefined, { maximumFractionDigits: 2 })
  }

  const formatAsset = (asset: string) => {
    const parts = asset.split('.')
    return parts.length > 1 ? parts[1].split('-')[0] : asset
  }

  return (
    <div className="app">
      {/* Header */}
      <header className="header">
        <div className="header-inner">
          <div className="logo">
            <span className="logo-icon">🦊</span>
            <span className="logo-text">ShapeShift <span className="accent">via Arkeo</span></span>
          </div>
          <div className="header-right">
            <a href="https://arkeomarketplace.com" target="_blank" rel="noopener" className="marketplace-link">
              ← Marketplace
            </a>
            <a href="https://swap.arkeomarketplace.com/swap" target="_blank" rel="noopener" className="swap-link">
              THORChain Swap →
            </a>
          </div>
        </div>
      </header>

      {/* Chain Status Bar */}
      <div className="chain-status-bar">
        {chainStatuses.map((cs, i) => (
          <div key={i} className={`chain-status ${cs.online ? 'online' : 'offline'}`}>
            <span className="chain-dot">{cs.online ? '🟢' : '🔴'}</span>
            <span className="chain-info">
              <strong>{cs.name}</strong>
              <span className="chain-block">#{cs.block}</span>
            </span>
            <span className={`chain-tag ${cs.arkeo ? 'arkeo' : 'fallback'}`}>
              {cs.arkeo ? '⚡ Arkeo' : '↩ Fallback'}
            </span>
            <span className="chain-latency">{cs.latency}ms</span>
          </div>
        ))}
      </div>

      {error && <div className="error-banner">⚠️ {error}</div>}

      {/* Network Overview */}
      {network && (
        <div className="network-overview">
          <h2>🌐 THORChain Network</h2>
          <div className="network-stats">
            <div className="net-stat">
              <span className="net-label">Active Nodes</span>
              <span className="net-value">{network.activeNodeCount}</span>
            </div>
            <div className="net-stat">
              <span className="net-label">Bonding APY</span>
              <span className="net-value">{(parseFloat(network.bondingAPY) * 100).toFixed(2)}%</span>
            </div>
            <div className="net-stat">
              <span className="net-label">Total Pooled</span>
              <span className="net-value">{formatRune(network.totalPooledRune)} RUNE</span>
            </div>
            <div className="net-stat">
              <span className="net-label">Total Reserve</span>
              <span className="net-value">{formatRune(network.totalReserve)} RUNE</span>
            </div>
          </div>
        </div>
      )}

      {/* Balance Lookup */}
      <div className="balance-lookup">
        <h2>🔍 Balance Lookup via Arkeo</h2>
        <p className="section-sub">Query any EVM address balance through Arkeo sentinel</p>
        <div className="search-row">
          <input
            type="text"
            placeholder="0x... (EVM address)"
            value={searchAddress}
            onChange={(e) => setSearchAddress(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && lookupBalance()}
          />
          <button onClick={lookupBalance}>Lookup via ⚡ Arkeo</button>
        </div>
        {balanceResult && (
          <div className="balance-result">
            <span>{balanceResult.chain}: <strong>{balanceResult.balance}</strong></span>
            <span className="result-latency">⚡ {balanceResult.latency}ms via Arkeo</span>
          </div>
        )}
      </div>

      {/* Top Pools */}
      <div className="pools-section">
        <h2>📊 Top THORChain Pools</h2>
        <p className="section-sub">Live pool data from THORChain Midgard API</p>
        
        {loading ? (
          <div className="loading">Loading pool data...</div>
        ) : (
          <div className="pool-grid">
            {pools.map((pool, i) => (
              <div key={i} className="pool-card">
                <div className="pool-header">
                  <span className="pool-rank">#{i + 1}</span>
                  <span className="pool-asset">{formatAsset(pool.asset)}/RUNE</span>
                  <span className={`pool-status ${pool.status}`}>{pool.status}</span>
                </div>
                <div className="pool-stats">
                  <div className="pool-stat">
                    <span className="label">Price</span>
                    <span className="value">{formatUSD(pool.assetPriceUSD)}</span>
                  </div>
                  <div className="pool-stat">
                    <span className="label">TVL (RUNE)</span>
                    <span className="value">{formatRune(pool.runeDepth)}</span>
                  </div>
                  <div className="pool-stat">
                    <span className="label">24h Volume</span>
                    <span className="value">{formatRune(pool.volume24h)}</span>
                  </div>
                  <div className="pool-stat">
                    <span className="label">APR</span>
                    <span className="value apr">{(parseFloat(pool.annualPercentageRate) * 100).toFixed(2)}%</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* How It Works */}
      <div className="how-it-works">
        <h2>How This Frontend Works</h2>
        <div className="hw-grid">
          <div className="hw-item">
            <div className="hw-icon">🦊</div>
            <strong>ShapeShift-style UI</strong>
            <p>Multi-chain DeFi dashboard showing THORChain pools, network stats, and cross-chain balances</p>
          </div>
          <div className="hw-item">
            <div className="hw-icon">⚡</div>
            <strong>Arkeo RPC</strong>
            <p>EVM chain data (Base, BSC) routed through Arkeo sentinel. THORChain via Midgard (Arkeo provider coming soon)</p>
          </div>
          <div className="hw-item">
            <div className="hw-icon">🛒</div>
            <strong>Marketplace Listed</strong>
            <p>This frontend is listed on the Arkeo marketplace. Any provider can host a copy.</p>
          </div>
          <div className="hw-item">
            <div className="hw-icon">🔓</div>
            <strong>No Middleman</strong>
            <p>No KYC, no signup. Smart contract data read directly from the blockchain.</p>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="footer">
        <p>
          Multi-chain DeFi data via{' '}
          <a href="https://arkeomarketplace.com" target="_blank" rel="noopener">Arkeo Network</a>
          {' '}— Decentralized marketplace for blockchain data and interaction
        </p>
        <p className="footer-sub">
          Inspired by ShapeShift DAO. Not affiliated with ShapeShift. Open source.
        </p>
      </footer>
    </div>
  )
}

export default App
