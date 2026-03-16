# MarketPulse AI

MarketPulse AI is a cinematic stock event analysis canvas built with React, Tailwind CSS, Framer Motion, ECharts, SQLite, and flexible BYOK model routing. It pairs a narrative candlestick chart with an event ribbon, AI co-pilot panel, and demo-friendly local data pipeline so the project still feels complete even before a user adds API keys.

## Highlights

- Single-screen command-center layout with polished motion and glassmorphism
- Range brush on the chart with streaming AI attribution in the right panel
- BYOK settings for Polygon plus multiple LLM providers
- Demo fallback that reads preloaded local data when no Polygon key is configured
- SQLite seed pipeline plus `demoData.json` export for stable serverless deploys

## Stack

- Frontend: React, Vite, Tailwind CSS, Framer Motion, ECharts
- Local data: `better-sqlite3` with `demo.db`
- AI routing: Vercel AI SDK with OpenAI-compatible and Anthropic-style providers
- Demo deploy fallback: `demoData.json`

## Environment

Create `.env.local` in the project root:

```env
# Polygon market data
POLYGON_API_KEY=your_polygon_key

# Alpha Vantage historical news seeding
ALPHAVANTAGE_API_KEY=your_alpha_vantage_key
DEMO_SEED_TO=2026-03-13

# Optional server-side fallback model key for local testing
GEMINI_API_KEY=
GEMINI_DEEP_MODEL=gemini-2.5-pro

# Demo data artifacts
DATABASE_PATH=./demo.db
DEMO_JSON_PATH=./demoData.json

# In Vercel or other read-only serverless runtimes, prefer JSON fallback
DEMO_DATA_MODE=json

# Leave empty for same-origin local requests
VITE_API_BASE_URL=

# Local API server port target for Vite proxy
VITE_API_PROXY_TARGET=http://localhost:3001
```

## Local Run

Install dependencies:

```bash
npm install
```

Seed demo data for `AAPL`, `NVDA`, `MSFT`, `AMZN`, `META`, and `TSLA` into SQLite, then export JSON:

```bash
npm run seed
```

Start the app:

```bash
npm run dev
```

Start the local API server:

```bash
npm run dev:api
```

Start frontend and local API together:

```bash
npm run dev:full
```

Optional commands:

```bash
npm run db:init
npm run sync:data -- AAPL NVDA
npm run export:demo
npm run build
npm run lint
```

## Data Seeding

`npm run seed` runs two steps:

1. `scripts/syncData.ts`
   Pulls up to two years of daily candles from Polygon and historical ticker news from Alpha Vantage for the default demo symbols, then writes the merged result into `demo.db`. If the news API is unavailable or rate-limited, the script backfills rule-based demo events so the chart still has complete coverage.
2. `scripts/exportDemoJson.ts`
   Reads the SQLite cache and exports `demoData.json` for serverless-safe demo mode.

You can also seed a subset manually:

```bash
npm run sync:data -- AAPL AMZN
```

## Demo Mode

If the user does not provide a Polygon API key in Settings:

- the frontend calls `GET /api/market`
- the backend first tries to read `demo.db` in read-only mode
- if SQLite is unavailable, it falls back to `demoData.json`
- if the symbol is not preloaded, the UI shows a clear demo-only message instead of failing

If the user does not provide an LLM key:

- range analysis still works
- `/api/analyze-deep` returns a streamed demo attribution summary
- the UI keeps the same loading and typewriter-style rendering

## Serverless Best Practice

SQLite is great for local development and seeding, but serverless filesystems are immutable during execution. The safest deployment flow is:

1. Run `npm run seed` locally or in CI.
2. Commit or otherwise package `demoData.json`.
3. Set `DEMO_DATA_MODE=json` in production.
4. Keep `demo.db` for local development only.

This project already supports that pattern:

- `src/server/sqlite.ts` can open SQLite in read-only mode
- `src/server/demoCache.ts` prefers JSON on Vercel or when `DEMO_DATA_MODE=json`
- `app/api/market/route.ts` and `api/market.ts` consume that unified fallback

## API Notes

- `GET /api/market?symbol=AAPL`
  Returns demo candles and news from SQLite or JSON cache.
- `GET /api/stock`
  Uses a user-supplied Polygon key for live candle data.
- `GET /api/news`
  Uses a user-supplied Polygon key for live ticker news.
- `POST /api/analyze-deep`
  Streams AI attribution text using the selected provider, with demo fallback if no model key is present.

## Deployment Notes

- For Vercel, package `demoData.json` with the app and set `DEMO_DATA_MODE=json`.
- If you later move beyond demo caching, consider replacing SQLite with a managed hosted database.
- The frontend Settings modal stores BYOK credentials in browser local storage only when the user opts in.
