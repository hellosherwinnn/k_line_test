import { NextRequest, NextResponse } from 'next/server'
import { loadDemoMarketBundle } from '../../../src/server/demoCache'

export async function GET(request: NextRequest) {
  const symbol = request.nextUrl.searchParams.get('symbol')?.trim().toUpperCase()

  if (!symbol) {
    return NextResponse.json({ error: 'Missing symbol query parameter.' }, { status: 400 })
  }

  try {
    return NextResponse.json(loadDemoMarketBundle(symbol))
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown demo cache error.'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
