import { config as loadEnv } from 'dotenv'
import express, { type Request, type Response } from 'express'
import { Readable } from 'node:stream'
import type { LlmUserConfig } from '../src/llmConfig'
import type { NewsEvent, SymbolKey } from '../src/mockData'
import { loadDemoMarketBundle } from '../src/server/demoCache'
import { analyzeMarketRange, streamMarketRangeAnalysis } from '../src/server/marketAi'
import { fetchStockData, fetchStockNews } from '../src/server/marketData'

loadEnv({ path: '.env.local' })
loadEnv()

type AnalyzeDeepPayload = {
  symbol: SymbolKey
  startDate: string
  endDate: string
  priceChangePercent: number
  news: NewsEvent[]
  llmConfig?: LlmUserConfig
  stream?: boolean
}

const app = express()
const port = Number(process.env.API_PORT ?? '3001')

app.disable('x-powered-by')
app.use(express.json({ limit: '1mb' }))

function getTrimmedHeader(request: Request, name: string) {
  return request.header(name)?.trim() || undefined
}

function sendJsonError(response: Response, error: unknown, fallbackMessage: string, status = 500) {
  const message = error instanceof Error ? error.message : fallbackMessage
  response.status(status).json({ error: message })
}

app.get('/api/health', (_request, response) => {
  response.json({
    ok: true,
    runtime: 'express',
    port,
  })
})

app.get('/api/market', (request, response) => {
  const symbol = request.query.symbol?.toString().trim().toUpperCase()

  if (!symbol) {
    response.status(400).json({ error: 'Missing symbol query parameter.' })
    return
  }

  try {
    response.json(loadDemoMarketBundle(symbol))
  } catch (error) {
    sendJsonError(response, error, 'Unknown demo market cache error.')
  }
})

app.get('/api/stock', async (request, response) => {
  const symbol = request.query.symbol?.toString().trim().toUpperCase()
  const days = Number(request.query.days?.toString() ?? '30')
  const polygonApiKey = getTrimmedHeader(request, 'x-polygon-api-key')

  if (!symbol) {
    response.status(400).json({ error: 'Missing symbol query parameter.' })
    return
  }

  try {
    const data = await fetchStockData(symbol, days, polygonApiKey)
    response.json(data)
  } catch (error) {
    sendJsonError(response, error, 'Unknown stock data error.')
  }
})

app.get('/api/news', async (request, response) => {
  const symbol = request.query.symbol?.toString().trim().toUpperCase()
  const from = request.query.from?.toString().trim()
  const to = request.query.to?.toString().trim()
  const polygonApiKey = getTrimmedHeader(request, 'x-polygon-api-key')

  if (!symbol || !from || !to) {
    response.status(400).json({ error: 'Missing symbol, from, or to query parameter.' })
    return
  }

  try {
    const data = await fetchStockNews(symbol, from, to, polygonApiKey)
    response.json(data)
  } catch (error) {
    sendJsonError(response, error, 'Unknown news data error.')
  }
})

app.post('/api/analyze-deep', async (request, response) => {
  const payload = request.body as AnalyzeDeepPayload

  if (!payload?.symbol || !payload?.startDate || !payload?.endDate) {
    response.status(400).json({ error: 'Missing analysis payload fields.' })
    return
  }

  try {
    if (payload.stream) {
      const stream = await streamMarketRangeAnalysis(payload)
      response.setHeader('Content-Type', 'text/plain; charset=utf-8')
      response.setHeader('Cache-Control', 'no-cache, no-transform')

      Readable.fromWeb(stream as globalThis.ReadableStream<Uint8Array>).pipe(response)
      return
    }

    const summary = await analyzeMarketRange(payload)
    response.json({ summary })
  } catch (error) {
    sendJsonError(response, error, 'Unknown AI analysis error.')
  }
})

app.listen(port, () => {
  console.log(`MarketPulse local API listening on http://localhost:${port}`)
})
