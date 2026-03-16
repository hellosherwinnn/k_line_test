import { NextRequest } from 'next/server'
import type { LlmUserConfig } from '../../../src/llmConfig'
import type { NewsEvent, SymbolKey } from '../../../src/mockData'
import { analyzeMarketRange, streamMarketRangeAnalysis } from '../../../src/server/marketAi'

type AnalyzeDeepPayload = {
  symbol: SymbolKey
  startDate: string
  endDate: string
  priceChangePercent: number
  news: NewsEvent[]
  llmConfig?: LlmUserConfig
  stream?: boolean
}

export async function POST(request: NextRequest) {
  let payload: AnalyzeDeepPayload

  try {
    payload = (await request.json()) as AnalyzeDeepPayload
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body.' }), { status: 400 })
  }

  try {
    if (payload.stream) {
      const stream = await streamMarketRangeAnalysis(payload)
      return new Response(stream, {
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
        },
      })
    }

    const summary = await analyzeMarketRange(payload)
    return Response.json({ summary })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown AI analysis error.'
    return new Response(JSON.stringify({ error: message }), { status: 500 })
  }
}
