import { config as loadEnv } from 'dotenv'
import {
  initializeDatabase,
  upsertMarketData,
  upsertNewsEvents,
  type PersistedMarketDataRow,
  type PersistedNewsEvent,
} from '../src/server/sqlite'
import type { SymbolKey } from '../src/mockData'

loadEnv({ path: '.env.local' })
loadEnv()

type RuntimeEnv = {
  env?: Record<string, string | undefined>
}

type PolygonAggregateResponse = {
  results?: Array<{
    t: number
    o: number
    h: number
    l: number
    c: number
    v: number
  }>
}

type AlphaVantageNewsResponse = {
  feed?: Array<{
    title?: string
    url?: string
    time_published?: string
    summary?: string
    banner_image?: string
    source?: string
    overall_sentiment_score?: string | number
  }>
}

function readServerEnv(key: string) {
  const processRef = (globalThis as { process?: RuntimeEnv }).process
  return processRef?.env?.[key]
}

function getRequiredEnv(key: string, helpText: string) {
  const value = readServerEnv(key)
  if (!value) {
    throw new Error(`Missing ${key}. ${helpText}`)
  }

  return value
}

function inferSentimentScore(title: string, summary: string) {
  const source = `${title} ${summary}`.toLowerCase()

  if (/(beat|surge|expand|upgrade|strong|partnership|record|lift|growth|bullish)/.test(source)) {
    return 0.55
  }

  if (/(miss|risk|lawsuit|regulation|delay|cut|warning|fall|weak|bearish)/.test(source)) {
    return -0.55
  }

  return 0
}

function inferReason(summary: string, sentimentScore: number) {
  if (!summary.trim()) {
    return sentimentScore > 0
      ? 'Rule-based pass marked this headline as supportive for sentiment.'
      : sentimentScore < 0
        ? 'Rule-based pass marked this headline as a sentiment headwind.'
        : 'Rule-based pass marked this headline as neutral.'
  }

  return summary.trim()
}

const syntheticCategoryCycle = ['Market', 'Product', 'Financial', 'Policy', 'Management'] as const

function buildSyntheticNewsEvents(
  symbol: SymbolKey,
  candles: PersistedMarketDataRow[],
): PersistedNewsEvent[] {
  if (candles.length === 0) return []

  const stride = Math.max(Math.floor(candles.length / 18), 8)

  return candles.flatMap((row, index) => {
    const shouldEmit = index === 0 || index === candles.length - 1 || index % stride === 0
    if (!shouldEmit) return []

    const [date, open, close] = row
    const sentimentScore = close > open ? 0.42 : close < open ? -0.42 : 0
    const category = syntheticCategoryCycle[index % syntheticCategoryCycle.length]
    const directionLabel =
      sentimentScore > 0 ? 'constructive' : sentimentScore < 0 ? 'risk-off' : 'balanced'
    const reason =
      sentimentScore > 0
        ? 'Rule-based local demo event generated from a strong trading stretch and improving tape structure.'
        : sentimentScore < 0
          ? 'Rule-based local demo event generated from a weaker tape pocket and elevated downside pressure.'
          : 'Rule-based local demo event generated from a range-bound session cluster.'

    return [
      {
        id: `demo-${symbol}-${date}-${index}`,
        symbol,
        date,
        title: `${symbol} ${category.toLowerCase()} pulse marks a ${directionLabel} regime shift`,
        url: `https://example.com/demo/${symbol.toLowerCase()}/${date}`,
        image_url: undefined,
        publisher: 'MarketPulse Demo',
        sentiment_score: sentimentScore,
        bullish_bearish_reason: reason,
      },
    ]
  })
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function fetchWithRetry(url: URL, label: string, attempt = 0): Promise<Response> {
  const response = await fetch(url)
  if (response.ok) {
    return response
  }

  if (response.status === 429 && attempt < 5) {
    const delayMs = 1500 * (attempt + 1)
    console.log(`${label} hit rate limits, retrying in ${delayMs}ms...`)
    await sleep(delayMs)
    return fetchWithRetry(url, label, attempt + 1)
  }

  throw new Error(`${label} failed with ${response.status}`)
}

async function fetchPolygonAggregates(symbol: SymbolKey, from: string, to: string, apiKey: string) {
  const url = new URL(
    `https://api.polygon.io/v2/aggs/ticker/${symbol}/range/1/day/${from}/${to}`,
  )
  url.searchParams.set('adjusted', 'true')
  url.searchParams.set('sort', 'asc')
  url.searchParams.set('limit', '1000')
  url.searchParams.set('apiKey', apiKey)

  const response = await fetchWithRetry(url, 'Polygon aggregate request')

  return (await response.json()) as PolygonAggregateResponse
}

function toAlphaDateTime(date: string, endOfDay = false) {
  return `${date.replaceAll('-', '')}T${endOfDay ? '2359' : '0000'}`
}

function normalizeAlphaDate(timePublished?: string) {
  if (!timePublished || timePublished.length < 8) return ''
  const yyyy = timePublished.slice(0, 4)
  const mm = timePublished.slice(4, 6)
  const dd = timePublished.slice(6, 8)
  return `${yyyy}-${mm}-${dd}`
}

async function fetchAlphaVantageNews(
  symbol: SymbolKey,
  from: string,
  to: string,
  apiKey: string,
) {
  const url = new URL('https://www.alphavantage.co/query')
  url.searchParams.set('function', 'NEWS_SENTIMENT')
  url.searchParams.set('tickers', symbol)
  url.searchParams.set('time_from', toAlphaDateTime(from))
  url.searchParams.set('time_to', toAlphaDateTime(to, true))
  url.searchParams.set('sort', 'EARLIEST')
  url.searchParams.set('limit', '1000')
  url.searchParams.set('apikey', apiKey)

  const response = await fetchWithRetry(url, 'Alpha Vantage news request')
  return (await response.json()) as AlphaVantageNewsResponse
}

async function syncSymbol(symbol: SymbolKey, polygonApiKey: string, alphaVantageApiKey?: string) {
  const db = initializeDatabase()
  const to = new Date(readServerEnv('DEMO_SEED_TO') ?? '2026-03-13T23:59:59Z')
  const from = new Date(to)
  from.setDate(to.getDate() - 730)

  const fromDate = from.toISOString().slice(0, 10)
  const toDate = to.toISOString().slice(0, 10)

  try {
    const aggregateResponse = await fetchPolygonAggregates(symbol, fromDate, toDate, polygonApiKey)

    const candles: PersistedMarketDataRow[] =
      aggregateResponse.results?.map((row) => [
        new Date(row.t).toISOString().slice(0, 10),
        row.o,
        row.c,
        row.l,
        row.h,
        row.v,
      ]) ?? []

    let enrichedNews: PersistedNewsEvent[] = []
    if (alphaVantageApiKey) {
      try {
        const newsResponse = await fetchAlphaVantageNews(symbol, fromDate, toDate, alphaVantageApiKey)
        const cleanedNews =
          newsResponse.feed?.filter(
            (item) => item.title?.trim() && (item.summary?.trim().length ?? 0) >= 20,
          ) ?? []

        enrichedNews = cleanedNews.map((item, index) => {
          const summary = item.summary?.trim() ?? ''
          const modelScore = Number(item.overall_sentiment_score ?? NaN)
          const sentimentScore = Number.isFinite(modelScore)
            ? Math.max(-1, Math.min(1, modelScore))
            : inferSentimentScore(item.title ?? '', summary)

          return {
            id: `${symbol}-${item.time_published ?? fromDate}-${index}`,
            symbol,
            date: normalizeAlphaDate(item.time_published),
            title: item.title ?? 'Untitled event',
            url: item.url ?? `https://www.alphavantage.co/query?function=NEWS_SENTIMENT&tickers=${symbol}`,
            image_url: item.banner_image?.trim() || undefined,
            publisher: item.source?.trim() || 'Alpha Vantage',
            sentiment_score: sentimentScore,
            bullish_bearish_reason: inferReason(summary, sentimentScore),
          }
        })
      } catch (error) {
        console.warn(
          `Falling back to synthetic demo events for ${symbol} because Alpha Vantage news could not be fully fetched.`,
        )
        console.warn(error instanceof Error ? error.message : error)
      }
    }

    const combinedNews =
      enrichedNews.length >= 24
        ? enrichedNews
        : [...enrichedNews, ...buildSyntheticNewsEvents(symbol, candles)]

    upsertMarketData(db, symbol, candles)
    upsertNewsEvents(db, combinedNews)
    console.log(`Seeded ${symbol}: ${candles.length} candles, ${combinedNews.length} news rows.`)
  } finally {
    db.close()
  }
}

async function main() {
  const polygonApiKey = getRequiredEnv(
    'POLYGON_API_KEY',
    'Create one at https://polygon.io/ and add it to .env.local or your shell environment.',
  )
  const alphaVantageApiKey = readServerEnv('ALPHAVANTAGE_API_KEY')?.trim()

  const args = process.argv
    .slice(2)
    .map((value) => value.toUpperCase())
    .filter(Boolean) as SymbolKey[]

  const symbols: SymbolKey[] =
    args.length > 0 ? args : ['AAPL', 'NVDA', 'MSFT', 'AMZN', 'META', 'TSLA']

  for (const symbol of symbols) {
    await syncSymbol(symbol, polygonApiKey, alphaVantageApiKey)
  }
}

main().catch((error) => {
  console.error('syncData pipeline failed.')
  console.error(error)
  process.exit(1)
})
