import { useEffect, useState } from 'react'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  calculateDistanceFromSma,
  calculateRollingSma,
  calculateRsi,
  calculateSma,
  getMomentumStatus,
  getTrendStatus,
  interpretMarket,
} from './lib/technicalAnalysis'
import './App.css'

const BTC_PRICE_API =
  'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd,eur&include_24hr_change=true'
const BTC_HISTORY_API =
  'https://api.coingecko.com/api/v3/coins/bitcoin/market_chart?vs_currency=usd&days=365&interval=daily'
const BTC_PRICE_REFRESH_INTERVAL_MS = 60_000
const FX_RATE_API =
  'https://api.frankfurter.dev/v2/rates?base=USD&quotes=EUR'

interface CoinGeckoPriceResponse {
  bitcoin?: {
    usd?: number
    eur?: number
    usd_24h_change?: number
  }
}

interface BtcPrice {
  usd: number
  eur: number
  change24h?: number
  lastUpdated: Date
}

interface CoinGeckoMarketChartResponse {
  prices?: [number, number][]
}

interface HistoricalPricePoint {
  date: Date
  timestamp: number
  priceUsd: number
}

interface ChartPoint {
  date: string
  priceUsd: number
  sma50: number | null
  sma200: number | null
}

interface FrankfurterRateResponse {
  date?: string
  base?: string
  quote?: string
  rate?: number
}

interface FxRate {
  rate: number
  date: Date
  lastUpdated: Date
}

interface FxRatePoint {
  date: Date
  timestamp: number
  rate: number
}

interface FxChartPoint {
  date: string
  rate: number
  sma50: number | null
  sma200: number | null
}

function formatCurrency(value: number, currency: 'USD' | 'EUR') {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(value)
}

function formatPercent(value: number) {
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date)
}

function formatShortDate(date: Date) {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  }).format(date)
}

function formatApiDate(date: Date) {
  return date.toISOString().slice(0, 10)
}

function formatFxRate(value: number) {
  return value.toFixed(4)
}

function getFxHistoryApi() {
  const endDate = new Date()
  const startDate = new Date(endDate)

  startDate.setDate(startDate.getDate() - 365)

  return `${FX_RATE_API}&from=${formatApiDate(startDate)}&to=${formatApiDate(endDate)}`
}

function App() {
  const [btcPrice, setBtcPrice] = useState<BtcPrice | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [historicalPrices, setHistoricalPrices] = useState<
    HistoricalPricePoint[]
  >([])
  const [isHistoryLoading, setIsHistoryLoading] = useState(true)
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [fxRate, setFxRate] = useState<FxRate | null>(null)
  const [isFxRateLoading, setIsFxRateLoading] = useState(true)
  const [fxRateError, setFxRateError] = useState<string | null>(null)
  const [fxHistoricalRates, setFxHistoricalRates] = useState<FxRatePoint[]>([])
  const [isFxHistoryLoading, setIsFxHistoryLoading] = useState(true)
  const [fxHistoryError, setFxHistoryError] = useState<string | null>(null)

  useEffect(() => {
    async function fetchBtcPrice() {
      try {
        setIsLoading(true)
        setError(null)

        const response = await fetch(BTC_PRICE_API)

        if (!response.ok) {
          throw new Error('Unable to load BTC price right now.')
        }

        const data = (await response.json()) as CoinGeckoPriceResponse
        const bitcoin = data.bitcoin

        if (typeof bitcoin?.usd !== 'number' || typeof bitcoin.eur !== 'number') {
          throw new Error('BTC price data was missing from the response.')
        }

        setBtcPrice({
          usd: bitcoin.usd,
          eur: bitcoin.eur,
          change24h: bitcoin.usd_24h_change,
          lastUpdated: new Date(),
        })
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load BTC price right now.',
        )
      } finally {
        setIsLoading(false)
      }
    }

    void fetchBtcPrice()

    const refreshInterval = window.setInterval(() => {
      void fetchBtcPrice()
    }, BTC_PRICE_REFRESH_INTERVAL_MS)

    return () => window.clearInterval(refreshInterval)
  }, [])

  useEffect(() => {
    async function fetchHistoricalPrices() {
      try {
        setIsHistoryLoading(true)
        setHistoryError(null)

        const response = await fetch(BTC_HISTORY_API)

        if (!response.ok) {
          throw new Error('Unable to load historical BTC prices right now.')
        }

        const data = (await response.json()) as CoinGeckoMarketChartResponse

        if (!Array.isArray(data.prices)) {
          throw new Error('Historical BTC price data was missing.')
        }

        const prices = data.prices
          .filter(
            (point): point is [number, number] =>
              Array.isArray(point) &&
              typeof point[0] === 'number' &&
              typeof point[1] === 'number',
          )
          .map(([timestamp, priceUsd]) => ({
            date: new Date(timestamp),
            timestamp,
            priceUsd,
          }))

        setHistoricalPrices(prices)
      } catch (err) {
        setHistoryError(
          err instanceof Error
            ? err.message
            : 'Unable to load historical BTC prices right now.',
        )
      } finally {
        setIsHistoryLoading(false)
      }
    }

    void fetchHistoricalPrices()
  }, [])

  useEffect(() => {
    async function fetchFxRate() {
      try {
        setIsFxRateLoading(true)
        setFxRateError(null)

        const response = await fetch(FX_RATE_API)

        if (!response.ok) {
          throw new Error('Unable to load USD/EUR rate right now.')
        }

        const data = (await response.json()) as FrankfurterRateResponse[]
        const latestRate = data.at(-1)

        if (
          typeof latestRate?.rate !== 'number' ||
          typeof latestRate.date !== 'string'
        ) {
          throw new Error('USD/EUR rate data was missing from the response.')
        }

        setFxRate({
          rate: latestRate.rate,
          date: new Date(`${latestRate.date}T00:00:00Z`),
          lastUpdated: new Date(),
        })
      } catch (err) {
        setFxRateError(
          err instanceof Error
            ? err.message
            : 'Unable to load USD/EUR rate right now.',
        )
      } finally {
        setIsFxRateLoading(false)
      }
    }

    void fetchFxRate()

    const refreshInterval = window.setInterval(() => {
      void fetchFxRate()
    }, BTC_PRICE_REFRESH_INTERVAL_MS)

    return () => window.clearInterval(refreshInterval)
  }, [])

  useEffect(() => {
    async function fetchFxHistoricalRates() {
      try {
        setIsFxHistoryLoading(true)
        setFxHistoryError(null)

        const response = await fetch(getFxHistoryApi())

        if (!response.ok) {
          throw new Error('Unable to load historical USD/EUR rates right now.')
        }

        const data = (await response.json()) as FrankfurterRateResponse[]
        const ratesByDate = new Map<string, FxRatePoint>()

        data.forEach((point) => {
          if (typeof point.date !== 'string' || typeof point.rate !== 'number') {
            return
          }

          const date = new Date(`${point.date}T00:00:00Z`)

          ratesByDate.set(point.date, {
            date,
            timestamp: date.getTime(),
            rate: point.rate,
          })
        })

        const rates = Array.from(ratesByDate.values()).sort(
          (first, second) => first.timestamp - second.timestamp,
        )

        setFxHistoricalRates(rates)
      } catch (err) {
        setFxHistoryError(
          err instanceof Error
            ? err.message
            : 'Unable to load historical USD/EUR rates right now.',
        )
      } finally {
        setIsFxHistoryLoading(false)
      }
    }

    void fetchFxHistoricalRates()
  }, [])

  const changeClassName =
    btcPrice?.change24h === undefined
      ? 'change-neutral'
      : btcPrice.change24h >= 0
        ? 'change-positive'
        : 'change-negative'
  const firstHistoricalPrice = historicalPrices[0]
  const latestHistoricalPrice = historicalPrices.at(-1)
  const historicalUsdPrices = historicalPrices.map((point) => point.priceUsd)
  const sma50 = calculateSma(historicalUsdPrices, 50)
  const sma200 = calculateSma(historicalUsdPrices, 200)
  const rollingSma50 = calculateRollingSma(historicalUsdPrices, 50)
  const rollingSma200 = calculateRollingSma(historicalUsdPrices, 200)
  const chartData: ChartPoint[] = historicalPrices.map((point, index) => ({
    date: formatShortDate(point.date),
    priceUsd: point.priceUsd,
    sma50: rollingSma50[index],
    sma200: rollingSma200[index],
  }))
  const rsi14 = calculateRsi(historicalUsdPrices, 14)
  const distanceFromSma200 =
    latestHistoricalPrice && sma200
      ? calculateDistanceFromSma(latestHistoricalPrice.priceUsd, sma200)
      : null
  const momentumStatus = rsi14 === null ? null : getMomentumStatus(rsi14)
  const rsiInterpretation =
    momentumStatus === null
      ? null
      : momentumStatus === 'Neutral'
        ? 'Neutral momentum'
        : momentumStatus
  const trendLabel =
    latestHistoricalPrice && sma50 && sma200
      ? getTrendStatus(latestHistoricalPrice.priceUsd, sma50, sma200)
      : null
  const trendClassName =
    trendLabel === 'Bullish'
      ? 'change-positive'
      : trendLabel === 'Bearish'
        ? 'change-negative'
        : 'change-neutral'
  const marketInterpretation =
    latestHistoricalPrice &&
    sma50 &&
    sma200 &&
    rsi14 !== null &&
    distanceFromSma200 !== null
      ? interpretMarket(
          latestHistoricalPrice.priceUsd,
          sma50,
          sma200,
          rsi14,
          distanceFromSma200,
        )
      : null
  const firstFxHistoricalRate = fxHistoricalRates[0]
  const latestFxHistoricalRate = fxHistoricalRates.at(-1)
  const fxRateValues = fxHistoricalRates.map((point) => point.rate)
  const fxSma50 = calculateSma(fxRateValues, 50)
  const fxSma200 = calculateSma(fxRateValues, 200)
  const fxRollingSma50 = calculateRollingSma(fxRateValues, 50)
  const fxRollingSma200 = calculateRollingSma(fxRateValues, 200)
  const fxChartData: FxChartPoint[] = fxHistoricalRates.map((point, index) => ({
    date: formatShortDate(point.date),
    rate: point.rate,
    sma50: fxRollingSma50[index],
    sma200: fxRollingSma200[index],
  }))
  const fxRsi14 = calculateRsi(fxRateValues, 14)
  const fxDistanceFromSma200 =
    latestFxHistoricalRate && fxSma200
      ? calculateDistanceFromSma(latestFxHistoricalRate.rate, fxSma200)
      : null
  const fxMomentumStatus = fxRsi14 === null ? null : getMomentumStatus(fxRsi14)
  const fxRsiInterpretation =
    fxMomentumStatus === null
      ? null
      : fxMomentumStatus === 'Neutral'
        ? 'Neutral momentum'
        : fxMomentumStatus
  const fxTrendLabel =
    latestFxHistoricalRate && fxSma50 && fxSma200
      ? getTrendStatus(latestFxHistoricalRate.rate, fxSma50, fxSma200)
      : null
  const fxTrendClassName =
    fxTrendLabel === 'Bullish'
      ? 'change-positive'
      : fxTrendLabel === 'Bearish'
        ? 'change-negative'
        : 'change-neutral'
  const fxMarketInterpretation =
    latestFxHistoricalRate &&
    fxSma50 &&
    fxSma200 &&
    fxRsi14 !== null &&
    fxDistanceFromSma200 !== null
      ? interpretMarket(
          latestFxHistoricalRate.rate,
          fxSma50,
          fxSma200,
          fxRsi14,
          fxDistanceFromSma200,
          'USD/EUR',
        )
      : null

  return (
    <main className="app-shell">
      <section className="intro" aria-labelledby="page-title">
        <p className="eyebrow">Technical dashboard</p>
        <h1 id="page-title">Bitcoin & Dollar Technical Watch</h1>
        <p className="subtitle">
          Tracks Bitcoin and the US dollar versus the euro using simple
          technical indicators, historical context, and neutral market readouts.
        </p>
        <p className="hero-disclaimer">
          This dashboard is for informational and educational purposes only. It
          is not investment advice.
        </p>
      </section>

      <section className="market-section" aria-labelledby="btc-section-title">
        <div className="section-header">
          <div>
            <p className="eyebrow">Bitcoin market</p>
            <h2 id="btc-section-title">BTC/USD technical watch</h2>
            <p>
              BTC/USD shows Bitcoin priced in US dollars, with a separate EUR
              reference in the price card.
            </p>
          </div>
        </div>

      <section className="watch-grid" aria-label="Bitcoin technical watch cards">
        <article className="watch-card price-card">
          <h2>BTC price</h2>

          {isLoading && <p className="status-text">Loading latest BTC price...</p>}

          {error && !isLoading && (
            <p className="status-text error-text" role="alert">
              {error}
            </p>
          )}

          {btcPrice && !isLoading && !error && (
            <>
              <div className="price-list" aria-label="Current Bitcoin prices">
                <p>
                  <span>USD</span>
                  <strong>{formatCurrency(btcPrice.usd, 'USD')}</strong>
                </p>
                <p>
                  <span>EUR</span>
                  <strong>{formatCurrency(btcPrice.eur, 'EUR')}</strong>
                </p>
              </div>

              <p className={`change-text ${changeClassName}`}>
                24h change:{' '}
                {btcPrice.change24h === undefined
                  ? 'Not available'
                  : formatPercent(btcPrice.change24h)}
              </p>
              <p className="card-detail">
                Last updated: {btcPrice.lastUpdated.toLocaleTimeString()}
              </p>
              <p className="refresh-note">
                Current BTC price updates automatically every 60 seconds.
              </p>
            </>
          )}
        </article>

        <article className="watch-card trend-card">
          <h2>Technical trend</h2>

          {isHistoryLoading && (
            <p className="status-text">Waiting for historical BTC/USD data...</p>
          )}

          {historyError && !isHistoryLoading && (
            <p className="status-text error-text" role="alert">
              Trend unavailable until historical data loads.
            </p>
          )}

          {!isHistoryLoading && !historyError && trendLabel && sma50 && sma200 && (
            <>
              <p className={`trend-label ${trendClassName}`}>{trendLabel}</p>
              <div className="data-list" aria-label="Bitcoin trend indicators">
                <p>
                  <span>SMA50</span>
                  <strong>{formatCurrency(sma50, 'USD')}</strong>
                </p>
                <p>
                  <span>SMA200</span>
                  <strong>{formatCurrency(sma200, 'USD')}</strong>
                </p>
                <p>
                  <span>Distance from SMA200</span>
                  <strong>
                    {distanceFromSma200 === null
                      ? 'Not available'
                      : formatPercent(distanceFromSma200)}
                  </strong>
                </p>
                <p>
                  <span>RSI14</span>
                  <strong>{rsi14 === null ? 'Not available' : rsi14.toFixed(1)}</strong>
                </p>
                <p>
                  <span>RSI interpretation</span>
                  <strong>{rsiInterpretation ?? 'Not available'}</strong>
                </p>
              </div>
              <p className="card-detail indicator-note">
                Uses simple moving averages and RSI from historical BTC/USD
                prices. This is informational only, not investment advice.
              </p>
            </>
          )}

          {!isHistoryLoading && !historyError && !trendLabel && (
            <p className="status-text">
              At least 200 historical price points are needed for SMA200.
            </p>
          )}
        </article>

        <article className="watch-card">
          <h2>Next step</h2>
          <p className="card-value">Placeholder</p>
          <p className="card-detail">
            A simple watchlist action or observation will appear here later.
          </p>
        </article>

        <article className="watch-card history-card">
          <h2>Historical data</h2>

          {isHistoryLoading && (
            <p className="status-text">Loading 365 days of BTC/USD data...</p>
          )}

          {historyError && !isHistoryLoading && (
            <p className="status-text error-text" role="alert">
              {historyError}
            </p>
          )}

          {!isHistoryLoading &&
            !historyError &&
            firstHistoricalPrice &&
            latestHistoricalPrice && (
            <div className="data-list" aria-label="Historical Bitcoin data summary">
              <p>
                <span>Data points</span>
                <strong>{historicalPrices.length}</strong>
              </p>
              <p>
                <span>First date</span>
                <strong>{formatDate(firstHistoricalPrice.date)}</strong>
              </p>
              <p>
                <span>Latest date</span>
                <strong>{formatDate(latestHistoricalPrice.date)}</strong>
              </p>
              <p>
                <span>Latest close</span>
                <strong>
                  {formatCurrency(latestHistoricalPrice.priceUsd, 'USD')}
                </strong>
              </p>
            </div>
          )}

          {!isHistoryLoading && !historyError && !latestHistoricalPrice && (
            <p className="status-text">No historical prices were returned.</p>
          )}
        </article>
      </section>

      <section className="interpretation-card" aria-labelledby="interpretation-title">
        <h2 id="interpretation-title">Market interpretation</h2>

        {isHistoryLoading && (
          <p className="status-text">Waiting for indicator data...</p>
        )}

        {historyError && !isHistoryLoading && (
          <p className="status-text error-text" role="alert">
            Interpretation unavailable until historical data loads.
          </p>
        )}

        {!isHistoryLoading && !historyError && marketInterpretation && (
          <>
            <div className="interpretation-grid">
              <p>
                <span>Trend status</span>
                <strong>{marketInterpretation.trend}</strong>
              </p>
              <p>
                <span>Momentum status</span>
                <strong>{marketInterpretation.momentum}</strong>
              </p>
              <p>
                <span>Extension status</span>
                <strong>{marketInterpretation.extension}</strong>
              </p>
            </div>
            <p className="interpretation-summary">
              {marketInterpretation.summary} This is a neutral technical readout,
              not investment advice.
            </p>
          </>
        )}

        {!isHistoryLoading && !historyError && !marketInterpretation && (
          <p className="status-text">
            At least 200 historical price points are needed for the full
            interpretation.
          </p>
        )}
      </section>

      <section className="chart-card" aria-labelledby="chart-title">
        <div className="chart-header">
          <div>
            <h2 id="chart-title">BTC/USD historical chart</h2>
            <p>
              Daily BTC/USD price with SMA50 and SMA200 overlays from the
              365-day historical dataset.
            </p>
          </div>
        </div>

        {isHistoryLoading && (
          <p className="status-text">Loading chart data...</p>
        )}

        {historyError && !isHistoryLoading && (
          <p className="status-text error-text" role="alert">
            Chart unavailable until historical data loads.
          </p>
        )}

        {!isHistoryLoading && !historyError && chartData.length > 0 && (
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={chartData}
                margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
              >
                <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                <XAxis
                  dataKey="date"
                  minTickGap={36}
                  stroke="var(--text)"
                  tick={{ fill: 'var(--text)', fontSize: 12 }}
                  tickLine={false}
                />
                <YAxis
                  domain={['dataMin', 'dataMax']}
                  stroke="var(--text)"
                  tick={{ fill: 'var(--text)', fontSize: 12 }}
                  tickFormatter={(value) =>
                    `$${Intl.NumberFormat(undefined, {
                      notation: 'compact',
                      maximumFractionDigits: 1,
                    }).format(Number(value))}`
                  }
                  tickLine={false}
                  width={72}
                />
                <Tooltip
                  contentStyle={{
                    background: 'var(--tooltip-bg)',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    color: 'var(--text-h)',
                  }}
                  formatter={(value, name) => [
                    formatCurrency(Number(value), 'USD'),
                    name,
                  ]}
                />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="priceUsd"
                  name="BTC price"
                  stroke="var(--chart-price)"
                  strokeWidth={2.5}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="sma50"
                  name="SMA50"
                  stroke="var(--chart-sma50)"
                  strokeWidth={2}
                  dot={false}
                  connectNulls={false}
                />
                <Line
                  type="monotone"
                  dataKey="sma200"
                  name="SMA200"
                  stroke="var(--chart-sma200)"
                  strokeWidth={2}
                  dot={false}
                  connectNulls={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        {!isHistoryLoading && !historyError && chartData.length === 0 && (
          <p className="status-text">No chart data was returned.</p>
        )}

        <p className="card-detail chart-note">
          Chart data is informational only and is not investment advice.
        </p>
      </section>
      </section>

      <section className="market-section" aria-labelledby="fx-section-title">
        <div className="section-header">
          <div>
            <p className="eyebrow">Dollar market</p>
            <h2 id="fx-section-title">USD/EUR technical watch</h2>
            <p>
              USD/EUR shows how many euros one US dollar buys, with the same
              simple indicator framework used for the Bitcoin section. A rising
              USD/EUR line means a stronger dollar versus the euro.
            </p>
          </div>
        </div>

        <section
          className="watch-grid fx-grid"
          aria-label="USD/EUR technical watch cards"
        >
          <article className="watch-card price-card">
            <h2>USD/EUR rate</h2>

            {isFxRateLoading && (
              <p className="status-text">Loading latest USD/EUR rate...</p>
            )}

            {fxRateError && !isFxRateLoading && (
              <p className="status-text error-text" role="alert">
                {fxRateError}
              </p>
            )}

            {fxRate && !isFxRateLoading && !fxRateError && (
              <>
                <div className="price-list" aria-label="Current USD/EUR rate">
                  <p>
                    <span>1 USD buys</span>
                    <strong>{formatFxRate(fxRate.rate)} EUR</strong>
                  </p>
                </div>
                <p className="card-detail">
                  Rate date: {formatDate(fxRate.date)}
                </p>
                <p className="card-detail">
                  Last updated: {fxRate.lastUpdated.toLocaleTimeString()}
                </p>
                <p className="refresh-note">
                  Current USD/EUR rate updates automatically every 60 seconds.
                </p>
              </>
            )}
          </article>

          <article className="watch-card trend-card">
            <h2>Technical trend</h2>

            {isFxHistoryLoading && (
              <p className="status-text">Waiting for historical USD/EUR data...</p>
            )}

            {fxHistoryError && !isFxHistoryLoading && (
              <p className="status-text error-text" role="alert">
                Trend unavailable until USD/EUR historical data loads.
              </p>
            )}

            {!isFxHistoryLoading &&
              !fxHistoryError &&
              fxTrendLabel &&
              fxSma50 &&
              fxSma200 && (
                <>
                  <p className={`trend-label ${fxTrendClassName}`}>
                    {fxTrendLabel}
                  </p>
                  <div className="data-list" aria-label="USD/EUR trend indicators">
                    <p>
                      <span>SMA50</span>
                      <strong>{formatFxRate(fxSma50)}</strong>
                    </p>
                    <p>
                      <span>SMA200</span>
                      <strong>{formatFxRate(fxSma200)}</strong>
                    </p>
                    <p>
                      <span>Distance from SMA200</span>
                      <strong>
                        {fxDistanceFromSma200 === null
                          ? 'Not available'
                          : formatPercent(fxDistanceFromSma200)}
                      </strong>
                    </p>
                    <p>
                      <span>RSI14</span>
                      <strong>
                        {fxRsi14 === null ? 'Not available' : fxRsi14.toFixed(1)}
                      </strong>
                    </p>
                    <p>
                      <span>RSI interpretation</span>
                      <strong>{fxRsiInterpretation ?? 'Not available'}</strong>
                    </p>
                  </div>
                  <p className="card-detail indicator-note">
                    Uses simple moving averages and RSI from historical USD/EUR
                    rates. This is informational only, not investment advice.
                  </p>
                </>
              )}

            {!isFxHistoryLoading && !fxHistoryError && !fxTrendLabel && (
              <p className="status-text">
                At least 200 historical rate points are needed for SMA200.
              </p>
            )}
          </article>

          <article className="watch-card history-card">
            <h2>Historical data</h2>

            {isFxHistoryLoading && (
              <p className="status-text">Loading 365 days of USD/EUR data...</p>
            )}

            {fxHistoryError && !isFxHistoryLoading && (
              <p className="status-text error-text" role="alert">
                {fxHistoryError}
              </p>
            )}

            {!isFxHistoryLoading &&
              !fxHistoryError &&
              firstFxHistoricalRate &&
              latestFxHistoricalRate && (
                <div className="data-list" aria-label="Historical USD/EUR data summary">
                  <p>
                    <span>Data points</span>
                    <strong>{fxHistoricalRates.length}</strong>
                  </p>
                  <p>
                    <span>First date</span>
                    <strong>{formatDate(firstFxHistoricalRate.date)}</strong>
                  </p>
                  <p>
                    <span>Latest date</span>
                    <strong>{formatDate(latestFxHistoricalRate.date)}</strong>
                  </p>
                  <p>
                    <span>Latest rate</span>
                    <strong>{formatFxRate(latestFxHistoricalRate.rate)}</strong>
                  </p>
                </div>
              )}

            {!isFxHistoryLoading && !fxHistoryError && !latestFxHistoricalRate && (
              <p className="status-text">No historical USD/EUR rates were returned.</p>
            )}
          </article>
        </section>

        <section
          className="interpretation-card"
          aria-labelledby="fx-interpretation-title"
        >
          <h2 id="fx-interpretation-title">Market interpretation</h2>

          {isFxHistoryLoading && (
            <p className="status-text">Waiting for USD/EUR indicator data...</p>
          )}

          {fxHistoryError && !isFxHistoryLoading && (
            <p className="status-text error-text" role="alert">
              Interpretation unavailable until USD/EUR historical data loads.
            </p>
          )}

          {!isFxHistoryLoading && !fxHistoryError && fxMarketInterpretation && (
            <>
              <div className="interpretation-grid">
                <p>
                  <span>Trend status</span>
                  <strong>{fxMarketInterpretation.trend}</strong>
                </p>
                <p>
                  <span>Momentum status</span>
                  <strong>{fxMarketInterpretation.momentum}</strong>
                </p>
                <p>
                  <span>Extension status</span>
                  <strong>{fxMarketInterpretation.extension}</strong>
                </p>
              </div>
              <p className="interpretation-summary">
                {fxMarketInterpretation.summary} This is a neutral technical
                readout, not investment advice.
              </p>
            </>
          )}

          {!isFxHistoryLoading && !fxHistoryError && !fxMarketInterpretation && (
            <p className="status-text">
              At least 200 historical rate points are needed for the full
              interpretation.
            </p>
          )}
        </section>

        <section className="chart-card" aria-labelledby="fx-chart-title">
          <div className="chart-header">
            <div>
              <h2 id="fx-chart-title">USD/EUR historical chart</h2>
              <p>
                Daily USD/EUR rate with SMA50 and SMA200 overlays from the
                historical FX dataset.
              </p>
            </div>
          </div>

          {isFxHistoryLoading && (
            <p className="status-text">Loading USD/EUR chart data...</p>
          )}

          {fxHistoryError && !isFxHistoryLoading && (
            <p className="status-text error-text" role="alert">
              Chart unavailable until USD/EUR historical data loads.
            </p>
          )}

          {!isFxHistoryLoading && !fxHistoryError && fxChartData.length > 0 && (
            <div className="chart-wrap">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={fxChartData}
                  margin={{ top: 10, right: 10, left: 0, bottom: 0 }}
                >
                  <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                  <XAxis
                    dataKey="date"
                    minTickGap={36}
                    stroke="var(--text)"
                    tick={{ fill: 'var(--text)', fontSize: 12 }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={['dataMin', 'dataMax']}
                    stroke="var(--text)"
                    tick={{ fill: 'var(--text)', fontSize: 12 }}
                    tickFormatter={(value) => Number(value).toFixed(3)}
                    tickLine={false}
                    width={72}
                  />
                  <Tooltip
                    contentStyle={{
                      background: 'var(--tooltip-bg)',
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                      color: 'var(--text-h)',
                    }}
                    formatter={(value, name) => [
                      `${formatFxRate(Number(value))} EUR`,
                      name,
                    ]}
                  />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="rate"
                    name="USD/EUR rate"
                    stroke="var(--chart-price)"
                    strokeWidth={2.5}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="sma50"
                    name="SMA50"
                    stroke="var(--chart-sma50)"
                    strokeWidth={2}
                    dot={false}
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="sma200"
                    name="SMA200"
                    stroke="var(--chart-sma200)"
                    strokeWidth={2}
                    dot={false}
                    connectNulls={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          {!isFxHistoryLoading && !fxHistoryError && fxChartData.length === 0 && (
            <p className="status-text">No USD/EUR chart data was returned.</p>
          )}

          <p className="card-detail chart-note">
            Chart data is informational only and is not investment advice.
          </p>
        </section>
      </section>

      <section className="data-status-card" aria-labelledby="data-status-title">
        <h2 id="data-status-title">Data status</h2>
        <div className="data-status-list">
          <p>
            <span>BTC price</span>
            <strong>refreshes every 60 seconds</strong>
          </p>
          <p>
            <span>USD/EUR rate</span>
            <strong>refreshes every 60 seconds</strong>
          </p>
          <p>
            <span>Historical data</span>
            <strong>fetched once on page load</strong>
          </p>
          <p>
            <span>Sources</span>
            <strong>CoinGecko and Frankfurter</strong>
          </p>
        </div>
      </section>

      <footer className="app-footer">
        Bitcoin & Dollar Technical Watch · Version 1.0 · Data from CoinGecko
        and Frankfurter
      </footer>
    </main>
  )
}

export default App
