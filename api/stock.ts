import { fetchStockData } from '../src/server/marketData'

export default async function handler(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const symbol = url.searchParams.get('symbol')
  const days = Number(url.searchParams.get('days') ?? '30')
  const polygonApiKey = request.headers.get('x-polygon-api-key') ?? undefined

  if (!symbol) {
    return Response.json({ error: 'Missing symbol' }, { status: 400 })
  }

  try {
    const data = await fetchStockData(symbol, days, polygonApiKey)
    return Response.json(data)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown stock data error'
    return Response.json({ error: message }, { status: 500 })
  }
}
