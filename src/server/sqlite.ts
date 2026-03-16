import Database from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'
import type { KLineDatum } from '../mockData'

type RuntimeProcess = {
  env?: Record<string, string | undefined>
}

type OpenDatabaseOptions = {
  readonly?: boolean
  fileMustExist?: boolean
}

function readServerEnv(key: string) {
  const processRef = (globalThis as { process?: RuntimeProcess }).process
  return processRef?.env?.[key]
}

export function getDatabasePath() {
  return readServerEnv('DATABASE_PATH') ?? path.join(process.cwd(), 'demo.db')
}

export function openDatabase(options: OpenDatabaseOptions = {}) {
  const databasePath = getDatabasePath()
  if (!options.readonly) {
    fs.mkdirSync(path.dirname(databasePath), { recursive: true })
  }

  return new Database(databasePath, {
    readonly: Boolean(options.readonly),
    fileMustExist: options.fileMustExist ?? Boolean(options.readonly),
  })
}

export function initializeDatabase(options: OpenDatabaseOptions = {}) {
  const db = openDatabase(options)

  if (options.readonly) {
    return db
  }

  db.pragma('journal_mode = WAL')
  db.exec(`
    CREATE TABLE IF NOT EXISTS market_data (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      symbol TEXT NOT NULL,
      date TEXT NOT NULL,
      open REAL NOT NULL,
      high REAL NOT NULL,
      low REAL NOT NULL,
      close REAL NOT NULL,
      volume INTEGER NOT NULL,
      UNIQUE(symbol, date)
    );

    CREATE TABLE IF NOT EXISTS news_events (
      id TEXT PRIMARY KEY,
      symbol TEXT NOT NULL,
      date TEXT NOT NULL,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      image_url TEXT,
      publisher TEXT NOT NULL,
      sentiment_score REAL NOT NULL,
      bullish_bearish_reason TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_market_symbol_date ON market_data(symbol, date);
    CREATE INDEX IF NOT EXISTS idx_news_symbol_date ON news_events(symbol, date);
  `)

  const existingColumns = db
    .prepare(`PRAGMA table_info(news_events)`)
    .all() as Array<{ name?: string }>

  const hasImageColumn = existingColumns.some((column) => column.name === 'image_url')
  if (!hasImageColumn) {
    db.exec(`ALTER TABLE news_events ADD COLUMN image_url TEXT`)
  }

  return db
}

export type PersistedMarketDataRow = [
  date: KLineDatum[0],
  open: KLineDatum[1],
  close: KLineDatum[2],
  low: KLineDatum[3],
  high: KLineDatum[4],
  volume: number,
]

export function upsertMarketData(
  db: Database.Database,
  symbol: string,
  rows: PersistedMarketDataRow[],
) {
  const statement = db.prepare(`
    INSERT INTO market_data (symbol, date, open, high, low, close, volume)
    VALUES (@symbol, @date, @open, @high, @low, @close, @volume)
    ON CONFLICT(symbol, date) DO UPDATE SET
      open = excluded.open,
      high = excluded.high,
      low = excluded.low,
      close = excluded.close,
      volume = excluded.volume
  `)

  const transaction = db.transaction((inputRows: PersistedMarketDataRow[]) => {
    for (const row of inputRows) {
      statement.run({
        symbol,
        date: row[0],
        open: row[1],
        high: row[4],
        low: row[3],
        close: row[2],
        volume: row[5],
      })
    }
  })

  transaction(rows)
}

export type PersistedNewsEvent = {
  id: string
  symbol: string
  date: string
  title: string
  url: string
  image_url?: string
  publisher: string
  sentiment_score: number
  bullish_bearish_reason: string
}

export function upsertNewsEvents(
  db: Database.Database,
  rows: PersistedNewsEvent[],
) {
  const statement = db.prepare(`
    INSERT INTO news_events (
      id,
      symbol,
      date,
      title,
      url,
      image_url,
      publisher,
      sentiment_score,
      bullish_bearish_reason
    )
    VALUES (
      @id,
      @symbol,
      @date,
      @title,
      @url,
      @image_url,
      @publisher,
      @sentiment_score,
      @bullish_bearish_reason
    )
    ON CONFLICT(id) DO UPDATE SET
      symbol = excluded.symbol,
      date = excluded.date,
      title = excluded.title,
      url = excluded.url,
      image_url = excluded.image_url,
      publisher = excluded.publisher,
      sentiment_score = excluded.sentiment_score,
      bullish_bearish_reason = excluded.bullish_bearish_reason
  `)

  const transaction = db.transaction((inputRows: PersistedNewsEvent[]) => {
    for (const row of inputRows) {
      statement.run(row)
    }
  })

  transaction(rows)
}

export function readMarketBundle(db: Database.Database, symbol: string) {
  const candles = db
    .prepare(
      `
        SELECT date, open, high, low, close, volume
        FROM market_data
        WHERE symbol = ?
        ORDER BY date ASC
      `,
    )
    .all(symbol)

  const news = db
    .prepare(
      `
        SELECT id, symbol, date, title, url, publisher, sentiment_score, bullish_bearish_reason
        , image_url
        FROM news_events
        WHERE symbol = ?
        ORDER BY date ASC
      `,
    )
    .all(symbol)

  return { candles, news }
}
