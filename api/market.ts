import { loadDemoMarketBundle } from '../src/server/demoCache'

export default async function handler(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const symbol = url.searchParams.get('symbol')?.trim().toUpperCase()

  if (!symbol) {
    return Response.json({ error: 'Missing symbol query parameter.' }, { status: 400 })
  }

  try {
    return Response.json(loadDemoMarketBundle(symbol))
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown demo market cache error.'
    return Response.json({ error: message }, { status: 500 })
  }
}
