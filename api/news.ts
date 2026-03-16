import { fetchStockNews } from '../src/server/marketData'

export default async function handler(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const symbol = url.searchParams.get('symbol')
  const from = url.searchParams.get('from')
  const to = url.searchParams.get('to')
  const polygonApiKey = request.headers.get('x-polygon-api-key') ?? undefined

  if (!symbol || !from || !to) {
    return Response.json({ error: 'Missing symbol, from, or to' }, { status: 400 })
  }

  try {
    const data = await fetchStockNews(symbol, from, to, polygonApiKey)
    return Response.json(data)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown news error'
    return Response.json({ error: message }, { status: 500 })
  }
}
