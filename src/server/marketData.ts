import type { KLineDatum, NewsCategory, NewsEvent } from '../mockData'

type RuntimeEnv = Record<string, string | undefined>

type PolygonAggregateResponse = {
  results?: Array<{
    t: number
    o: number
    h: number
    l: number
    c: number
  }>
}

type PolygonNewsResponse = {
  next_url?: string
  results?: Array<{
    id: string
    title: string
    published_utc: string
    description?: string
    image_url?: string
  }>
}

function readServerEnv(key: string) {
  const env = (globalThis as { process?: { env?: RuntimeEnv } }).process?.env
  return env?.[key]
}

function resolvePolygonApiKey(apiKey?: string) {
  const resolved = apiKey?.trim() || readServerEnv('POLYGON_API_KEY')

  if (!resolved) {
    throw new Error(
      'Missing Polygon API key. Add one in Settings or configure POLYGON_API_KEY in your environment.',
    )
  }

  return resolved
}

function inferNewsCategory(title: string, summary: string): NewsCategory {
  const source = `${title} ${summary}`.toLowerCase()

  if (/(earnings|margin|revenue|forecast|quarter|target|guidance)/.test(source)) {
    return 'Financial'
  }

  if (/(policy|regulation|government|tariff|rule|antitrust)/.test(source)) {
    return 'Policy'
  }

  if (/(product|chip|device|launch|ai|software|platform|feature|partnership)/.test(source)) {
    return 'Product'
  }

  if (/(ceo|cfo|executive|board|management|leadership|hire)/.test(source)) {
    return 'Management'
  }

  return 'Market'
}

function inferSentiment(title: string, summary: string): NewsEvent['sentiment'] {
  const source = `${title} ${summary}`.toLowerCase()

  if (/(beat|surge|expand|upgrade|strong|partnership|record|lift|growth)/.test(source)) {
    return 'positive'
  }

  if (/(miss|risk|lawsuit|regulation|delay|cut|warning|fall|weak)/.test(source)) {
    return 'negative'
  }

  return 'neutral'
}

export async function fetchStockData(
  symbol: string,
  days: number,
  apiKey?: string,
): Promise<KLineDatum[]> {
  const resolvedApiKey = resolvePolygonApiKey(apiKey)
  const to = new Date()
  const from = new Date()
  from.setDate(to.getDate() - days)

  const fromDate = from.toISOString().slice(0, 10)
  const toDate = to.toISOString().slice(0, 10)

  const url = new URL(
    `https://api.polygon.io/v2/aggs/ticker/${symbol.toUpperCase()}/range/1/day/${fromDate}/${toDate}`,
  )
  url.searchParams.set('adjusted', 'true')
  url.searchParams.set('sort', 'asc')
  url.searchParams.set('limit', String(Math.max(days + 10, 60)))
  url.searchParams.set('apiKey', resolvedApiKey)

  // Polygon aggregate bars documentation:
  // https://polygon.io/docs/rest/stocks/aggregates/custom-bars
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Polygon aggregate request failed: ${response.status}`)
  }

  const data = (await response.json()) as PolygonAggregateResponse
  return (
    data.results?.map((row) => [
      new Date(row.t).toISOString().slice(0, 10),
      row.o,
      row.c,
      row.l,
      row.h,
    ]) ?? []
  )
}

export async function fetchStockNews(
  symbol: string,
  from: string,
  to: string,
  apiKey?: string,
): Promise<NewsEvent[]> {
  const resolvedApiKey = resolvePolygonApiKey(apiKey)
  const initialUrl = new URL('https://api.polygon.io/v2/reference/news')
  initialUrl.searchParams.set('ticker', symbol.toUpperCase())
  initialUrl.searchParams.set('published_utc.gte', from)
  initialUrl.searchParams.set('published_utc.lte', `${to}T23:59:59Z`)
  initialUrl.searchParams.set('limit', '50')
  initialUrl.searchParams.set('sort', 'published_utc')
  initialUrl.searchParams.set('order', 'asc')
  initialUrl.searchParams.set('apiKey', resolvedApiKey)

  const collected: NonNullable<PolygonNewsResponse['results']> = []
  const seenIds = new Set<string>()
  let nextUrl: string | null = initialUrl.toString()
  let pageCount = 0

  while (nextUrl && pageCount < 4 && collected.length < 180) {
    const requestUrl = new URL(nextUrl)
    requestUrl.searchParams.set('apiKey', resolvedApiKey)

    // Polygon news documentation:
    // https://polygon.io/docs/rest/stocks/news/
    const response = await fetch(requestUrl)
    if (!response.ok) {
      throw new Error(`Polygon news request failed: ${response.status}`)
    }

    const data = (await response.json()) as PolygonNewsResponse
    for (const item of data.results ?? []) {
      if (!item.title?.trim() || seenIds.has(item.id)) continue
      seenIds.add(item.id)
      collected.push(item)
    }

    nextUrl = data.next_url ?? null
    pageCount += 1
  }

  return collected.map((item, index) => {
    const summary = item.description?.trim() || 'No summary returned by Polygon.'
    const category = inferNewsCategory(item.title, summary)

    return {
      id: Number(item.id.replace(/\D/g, '').slice(-9) || `${Date.now()}${index}`),
      date: item.published_utc.slice(0, 10),
      title: item.title,
      sentiment: inferSentiment(item.title, summary),
      category,
      summary,
      tags: [category, symbol.toUpperCase(), 'Polygon'],
      imageUrl: item.image_url?.trim() || undefined,
    }
  })
}
