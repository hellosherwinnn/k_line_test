import fs from 'node:fs'
import path from 'node:path'
import type { KLineDatum, NewsCategory, NewsEvent } from '../mockData'
import { getDatabasePath, initializeDatabase, readMarketBundle } from './sqlite'

export type DemoMarketBundle = {
  symbol: string
  candles: KLineDatum[]
  news: NewsEvent[]
}

export type DemoMarketCache = Record<string, DemoMarketBundle>

function readServerEnv(key: string) {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
  return env?.[key]
}

export function getDemoJsonPath() {
  return readServerEnv('DEMO_JSON_PATH') ?? path.join(process.cwd(), 'demoData.json')
}

function inferDemoCategory(title: string, reason: string): NewsCategory {
  const source = `${title} ${reason}`.toLowerCase()

  if (/(earnings|margin|revenue|forecast|quarter|target|guidance)/.test(source)) return 'Financial'
  if (/(policy|regulation|government|tariff|rule|antitrust)/.test(source)) return 'Policy'
  if (/(product|chip|device|launch|ai|software|platform|feature|partnership)/.test(source)) return 'Product'
  if (/(ceo|cfo|executive|board|management|leadership|hire)/.test(source)) return 'Management'
  return 'Market'
}

function toFrontendNews(symbol: string, rows: Array<Record<string, unknown>>): NewsEvent[] {
  return rows.map((row, index) => {
    const title = String(row.title ?? 'Untitled event')
    const summary = String(row.bullish_bearish_reason ?? 'No summary available.')
    const category = inferDemoCategory(title, summary)
    const sentimentScore = Number(row.sentiment_score ?? 0)

    return {
      id: Number(String(row.id ?? index + 1).replace(/\D/g, '').slice(-9) || index + 1),
      date: String(row.date ?? ''),
      title,
      sentiment: sentimentScore > 0.15 ? 'positive' : sentimentScore < -0.15 ? 'negative' : 'neutral',
      category,
      summary,
      tags: [category, symbol, 'Demo'],
      imageUrl: String(row.image_url ?? '').trim() || undefined,
    }
  })
}

function toFrontendCandles(rows: Array<Record<string, unknown>>): KLineDatum[] {
  return rows.map((row) => [
    String(row.date ?? ''),
    Number(row.open ?? 0),
    Number(row.close ?? 0),
    Number(row.low ?? 0),
    Number(row.high ?? 0),
  ])
}

export function readDemoBundleFromSqlite(symbol: string): DemoMarketBundle {
  const db = initializeDatabase({ readonly: true, fileMustExist: true })

  try {
    const bundle = readMarketBundle(db, symbol)
    return {
      symbol,
      candles: toFrontendCandles(bundle.candles as Array<Record<string, unknown>>),
      news: toFrontendNews(symbol, bundle.news as Array<Record<string, unknown>>),
    }
  } finally {
    db.close()
  }
}

export function readDemoCacheFromSqlite(symbols: string[]): DemoMarketCache {
  const cache: DemoMarketCache = {}

  for (const symbol of symbols) {
    cache[symbol] = readDemoBundleFromSqlite(symbol)
  }

  return cache
}

export function readDemoCacheFromJson(): DemoMarketCache {
  const demoJsonPath = getDemoJsonPath()
  if (!fs.existsSync(demoJsonPath)) {
    return {}
  }

  return JSON.parse(fs.readFileSync(demoJsonPath, 'utf-8')) as DemoMarketCache
}

export function loadDemoMarketBundle(symbol: string): DemoMarketBundle {
  const shouldPreferJson =
    readServerEnv('VERCEL') === '1' || readServerEnv('DEMO_DATA_MODE') === 'json'

  if (shouldPreferJson) {
    return readDemoCacheFromJson()[symbol] ?? { symbol, candles: [], news: [] }
  }

  try {
    return readDemoBundleFromSqlite(symbol)
  } catch {
    return readDemoCacheFromJson()[symbol] ?? { symbol, candles: [], news: [] }
  }
}

export function getDemoArtifactsInfo() {
  return {
    databasePath: getDatabasePath(),
    demoJsonPath: getDemoJsonPath(),
  }
}
