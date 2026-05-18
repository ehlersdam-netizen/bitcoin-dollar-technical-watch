# Bitcoin & Dollar Technical Watch

Version 1.0 is a small React and TypeScript dashboard for watching two markets:

- BTC/USD: Bitcoin priced in US dollars, with a EUR reference price.
- USD/EUR: how many euros one US dollar buys. A rising USD/EUR line means a stronger dollar versus the euro.

The dashboard is for informational and educational purposes only. It is not investment advice.

## Data Sources

- CoinGecko provides current BTC prices and 365 days of BTC/USD historical prices.
- Frankfurter provides current and historical USD/EUR exchange-rate data.

Current BTC price and current USD/EUR rate refresh every 60 seconds. Historical datasets are fetched once when the page loads.

## Indicators

For both BTC/USD and USD/EUR, the app calculates:

- SMA50
- SMA200
- Distance from SMA200
- RSI14
- Trend status
- Momentum status
- Extension status
- Neutral market interpretation text

Charts show the market price or rate with SMA50 and SMA200 overlays.

## Run Locally

Install dependencies if needed:

```sh
npm install
```

Start the local dev server:

```sh
npm run dev
```

Open the local URL Vite prints, usually `http://localhost:5173`.

## Build

Create a production build:

```sh
npm run build
```

The app does not include trading execution, buy/sell prompts, or investment advice.
