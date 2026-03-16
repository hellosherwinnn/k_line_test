import type { KLineDatum, NewsEvent, SymbolKey } from '../mockData'
import type { LlmUserConfig } from '../llmConfig'

export type RangeAnalysisPayload = {
  symbol: SymbolKey
  startDate: string
  endDate: string
  priceChangePercent: number
  news: NewsEvent[]
}

export type DemoMarketBundle = {
  symbol: string
  candles: KLineDatum[]
  news: NewsEvent[]
}

// In local development, leave VITE_API_BASE_URL empty for same-origin requests.
// If your API is hosted elsewhere, point VITE_API_BASE_URL to that backend origin.
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? ''

function buildRuntimeUnavailableMessage() {
  return 'The live API route is unavailable in this runtime. Start the API server or set VITE_API_BASE_URL to a backend origin.'
}

function parseErrorMessage(text: string, status: number) {
  if (!text.trim()) {
    return `Request failed: ${status}`
  }

  try {
    const payload = JSON.parse(text) as { error?: string; message?: string }
    return payload.error || payload.message || `Request failed: ${status}`
  } catch {
    return text
  }
}

async function requestJson<T>(input: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${input}`, init)
  const responseText = await response.text()

  if (!response.ok) {
    throw new Error(parseErrorMessage(responseText, response.status))
  }

  const contentType = response.headers.get('content-type') ?? ''

  try {
    return JSON.parse(responseText) as T
  } catch {
    if (
      !contentType.includes('application/json') ||
      /^\s*(<!doctype html|<html|import\s)/i.test(responseText)
    ) {
      throw new Error(buildRuntimeUnavailableMessage())
    }

    throw new Error('The API responded with malformed JSON.')
  }
}

export async function fetchStockData(symbol: string, days: number): Promise<KLineDatum[]> {
  const query = new URLSearchParams({
    symbol,
    days: String(days),
  })

  return requestJson<KLineDatum[]>(`/api/stock?${query.toString()}`)
}

export async function fetchStockNews(
  symbol: string,
  from: string,
  to: string,
): Promise<NewsEvent[]> {
  const query = new URLSearchParams({
    symbol,
    from,
    to,
  })

  return requestJson<NewsEvent[]>(`/api/news?${query.toString()}`)
}

export async function fetchLiveStockData(
  symbol: string,
  days: number,
  polygonApiKey: string,
): Promise<KLineDatum[]> {
  const query = new URLSearchParams({
    symbol,
    days: String(days),
  })

  return requestJson<KLineDatum[]>(`/api/stock?${query.toString()}`, {
    headers: {
      'x-polygon-api-key': polygonApiKey,
    },
  })
}

export async function fetchLiveStockNews(
  symbol: string,
  from: string,
  to: string,
  polygonApiKey: string,
): Promise<NewsEvent[]> {
  const query = new URLSearchParams({
    symbol,
    from,
    to,
  })

  return requestJson<NewsEvent[]>(`/api/news?${query.toString()}`, {
    headers: {
      'x-polygon-api-key': polygonApiKey,
    },
  })
}

export async function fetchDemoMarketBundle(symbol: string): Promise<DemoMarketBundle> {
  const query = new URLSearchParams({
    symbol,
  })

  return requestJson<DemoMarketBundle>(`/api/market?${query.toString()}`)
}

export async function analyzeMarketRange(
  payload: RangeAnalysisPayload,
  llmConfig?: LlmUserConfig,
  options?: { onToken?: (token: string) => void },
): Promise<string> {
  const response = await fetch(`${API_BASE_URL}/api/analyze-deep`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      ...payload,
      llmConfig,
      stream: Boolean(options?.onToken),
    }),
  })

  if (!response.ok) {
    const message = await response.text()
    throw new Error(message || `Request failed: ${response.status}`)
  }

  if (!options?.onToken) {
    const data = (await response.json()) as { summary: string }
    return data.summary
  }

  const reader = response.body?.getReader()
  if (!reader) throw new Error('Streaming reader unavailable')

  const decoder = new TextDecoder()
  let buffered = ''
  let output = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break

    buffered += decoder.decode(value, { stream: true })
    const frames = buffered.split('\n\n')
    buffered = frames.pop() ?? ''

    for (const frame of frames) {
      const line = frame
        .split('\n')
        .find((entry) => entry.startsWith('data: '))

      if (!line) continue

      const payloadText = line.slice(6)
      if (payloadText === '[DONE]') continue

      const data = JSON.parse(payloadText) as { token?: string; done?: boolean }
      if (data.token) {
        output += data.token
        options.onToken(data.token)
      }
    }
  }

  return output
}
