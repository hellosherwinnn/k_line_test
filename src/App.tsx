import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useCompletion } from '@ai-sdk/react'
import type { EChartsOption } from 'echarts'
import ReactECharts from 'echarts-for-react'
import type { CallbackDataParams, TopLevelFormatterParams } from 'echarts/types/dist/shared'
import {
  ArrowRight,
  BadgeDollarSign,
  Bot,
  BrainCircuit,
  CalendarRange,
  ChevronDown,
  CheckCircle2,
  Command,
  Cpu,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Layers3,
  Link2,
  ShieldAlert,
  Search,
  Settings2,
  Sparkles,
  TrendingDown,
  TrendingUp,
  UserRoundCog,
} from 'lucide-react'
import {
  getLlmPreset,
  llmProviderPresets,
  type LlmProviderId,
  type LlmUserConfig,
} from './llmConfig'
import { useSettingsStore } from './stores/settingsStore'
import {
  fetchDemoMarketBundle,
  fetchLiveStockData,
  fetchLiveStockNews,
} from './services/api'
import { categoryOrder, mockDatabase, type NewsCategory, type NewsEvent, type SymbolKey } from './mockData'

type CategoryFilter = 'All' | NewsCategory

type RibbonPoint = NewsEvent & {
  value: [string, number]
  clusterIndex: number
  clusterSize: number
}

type SelectedRange = {
  startDate: string
  endDate: string
}

type RangeStats = {
  priceChangePercent: number
  filteredNews: NewsEvent[]
}

type HydratedDataset = {
  klineData: Array<[string, number, number, number, number]>
  newsEvents: NewsEvent[]
  price: string
  delta: string
}

type SymbolProfile = {
  symbol: string
  name: string
}

type TimeRangePreset = {
  label: string
  days: number
}

type BrushSelectedEvent = {
  batch?: Array<{
    areas?: Array<{
      coordRange?: unknown
    }>
  }>
}

const sentimentChipMap: Record<NewsEvent['sentiment'], string> = {
  positive: 'bg-emerald-400/15 text-emerald-200 border-emerald-300/20',
  negative: 'bg-rose-400/15 text-rose-200 border-rose-300/20',
  neutral: 'bg-amber-300/12 text-amber-100 border-amber-200/20',
}

const sentimentLabelMap: Record<NewsEvent['sentiment'], string> = {
  positive: 'Positive',
  negative: 'Negative',
  neutral: 'Neutral',
}

const symbolProfiles: SymbolProfile[] = [
  { symbol: 'AAPL', name: 'Apple' },
  { symbol: 'NVDA', name: 'NVIDIA' },
  { symbol: 'MSFT', name: 'Microsoft' },
  { symbol: 'AMZN', name: 'Amazon' },
  { symbol: 'META', name: 'Meta' },
  { symbol: 'TSLA', name: 'Tesla' },
]

const timeRangePresets: TimeRangePreset[] = [
  { label: '1W', days: 7 },
  { label: '1M', days: 30 },
  { label: '3M', days: 90 },
  { label: '6M', days: 180 },
  { label: '1Y', days: 365 },
  { label: '2Y', days: 730 },
]

const symbolNameMap = Object.fromEntries(
  symbolProfiles.map((profile) => [profile.symbol, profile.name]),
) as Record<string, string>

const symbolQueryAliasMap: Record<string, string> = {
  apple: 'AAPL',
  nvidia: 'NVDA',
  microsoft: 'MSFT',
  amazon: 'AMZN',
  meta: 'META',
  tesla: 'TSLA',
  google: 'GOOGL',
  alphabet: 'GOOGL',
}

function normalizeSymbolQuery(query: string) {
  const trimmed = query.trim()
  if (!trimmed) return ''

  const alias = symbolQueryAliasMap[trimmed.toLowerCase()]
  if (alias) return alias

  return trimmed.toUpperCase().replace(/[^A-Z]/g, '')
}

function formatDate(date?: string | null) {
  if (!date) return '--'

  const parsedDate = new Date(date)
  if (Number.isNaN(parsedDate.getTime())) {
    return '--'
  }

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: '2-digit',
  }).format(parsedDate)
}

function getSentimentColor(sentiment: NewsEvent['sentiment']) {
  if (sentiment === 'positive') return '#52d3a7'
  if (sentiment === 'negative') return '#ff7a85'
  return '#d1ad74'
}

function deriveLeadingTags(newsEvents: NewsEvent[], limit = 6) {
  const counts = new Map<string, number>()

  for (const event of newsEvents) {
    for (const tag of event.tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1)
    }
  }

  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .slice(0, limit)
    .map(([tag]) => tag)
}

function getRegimeLabel(score: number) {
  if (score >= 74) return 'Expansion'
  if (score >= 62) return 'Constructive'
  if (score >= 48) return 'Balanced'
  return 'Fragile'
}

function getSentimentRank(sentiment: NewsEvent['sentiment']) {
  if (sentiment === 'negative') return 0
  if (sentiment === 'positive') return 1
  return 2
}

function sortEventsByImpact(events: NewsEvent[]) {
  return [...events].sort((left, right) => {
    const sentimentDelta = getSentimentRank(left.sentiment) - getSentimentRank(right.sentiment)
    if (sentimentDelta !== 0) return sentimentDelta
    return left.title.localeCompare(right.title)
  })
}

function buildRibbonData(newsEvents: NewsEvent[]): RibbonPoint[] {
  const grouped = new Map<string, NewsEvent[]>()

  for (const event of newsEvents) {
    const bucket = grouped.get(event.date) ?? []
    bucket.push(event)
    grouped.set(event.date, bucket)
  }

  return [...grouped.entries()].flatMap(([date, events]) => {
    const clusterSize = events.length
    const step = clusterSize <= 1 ? 0 : Math.min(0.085, 0.34 / Math.max(clusterSize - 1, 1))
    const baseY = 0.52 - ((clusterSize - 1) * step) / 2

    return events.map((event, index) => ({
      ...event,
      clusterIndex: index,
      clusterSize,
      value: [date, Number((baseY + index * step).toFixed(3))],
    }))
  })
}

function getEventArtwork(event: NewsEvent, symbol: SymbolKey) {
  if (event.imageUrl) {
    return event.imageUrl
  }

  const palette =
    event.sentiment === 'positive'
      ? ['#52d3a7', '#c7f9cc', '#1f3d34']
      : event.sentiment === 'negative'
        ? ['#df8b68', '#ffd6c9', '#3a2320']
        : ['#d1ad74', '#f4e3be', '#2f281b']

  const headline = event.title
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" role="img" aria-label="${headline}">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${palette[0]}" stop-opacity="0.95" />
          <stop offset="55%" stop-color="${palette[1]}" stop-opacity="0.82" />
          <stop offset="100%" stop-color="${palette[2]}" stop-opacity="0.96" />
        </linearGradient>
      </defs>
      <rect width="640" height="360" fill="#0b1016" />
      <rect x="16" y="16" width="608" height="328" rx="28" fill="url(#bg)" />
      <circle cx="528" cy="92" r="96" fill="rgba(255,255,255,0.18)" />
      <circle cx="136" cy="278" r="120" fill="rgba(15,23,42,0.22)" />
      <path d="M72 256 C168 188, 252 216, 328 154 S492 100, 572 62" fill="none" stroke="rgba(255,255,255,0.44)" stroke-width="8" stroke-linecap="round" />
      <text x="58" y="76" fill="rgba(255,255,255,0.88)" font-family="Manrope, Arial, sans-serif" font-size="26" letter-spacing="5">${symbol}</text>
      <text x="58" y="116" fill="rgba(15,23,42,0.66)" font-family="Sora, Arial, sans-serif" font-size="18" letter-spacing="3">${event.category.toUpperCase()}</text>
      <foreignObject x="56" y="170" width="456" height="126">
        <div xmlns="http://www.w3.org/1999/xhtml" style="font-family: Manrope, Arial, sans-serif; font-size: 34px; line-height: 1.18; color: rgba(11,16,22,0.88); font-weight: 800;">
          ${headline}
        </div>
      </foreignObject>
    </svg>
  `

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`
}

function isRibbonPoint(data: unknown): data is RibbonPoint {
  if (!data || typeof data !== 'object') return false
  return 'id' in data && 'sentiment' in data && 'summary' in data
}

function resolveEventFromParams(params: CallbackDataParams | TopLevelFormatterParams) {
  const payload = Array.isArray(params) ? params[0] : params
  return isRibbonPoint(payload.data) ? payload.data : null
}

function resolveDateFromParams(params: CallbackDataParams | TopLevelFormatterParams) {
  const payload = Array.isArray(params) ? params[0] : params

  if (typeof payload.name === 'string' && payload.name) {
    return payload.name
  }

  if (Array.isArray(payload.value) && typeof payload.value[0] === 'string') {
    return payload.value[0]
  }

  if (isRibbonPoint(payload.data)) {
    return payload.data.date
  }

  return null
}

function resolveBrushIndices(coordRange: unknown, dates: string[]): [number, number] | null {
  if (!Array.isArray(coordRange) || coordRange.length < 2) return null

  const [rawStart, rawEnd] = coordRange as unknown[]

  const toIndex = (value: unknown) => {
    if (typeof value === 'number') {
      return Math.min(Math.max(Math.round(value), 0), dates.length - 1)
    }
    if (typeof value === 'string') {
      const matchedIndex = dates.findIndex((date) => date === value)
      return matchedIndex >= 0 ? matchedIndex : null
    }

    return null
  }

  const startIndex = toIndex(rawStart)
  const endIndex = toIndex(rawEnd)

  if (startIndex === null || endIndex === null) return null

  return startIndex <= endIndex ? [startIndex, endIndex] : [endIndex, startIndex]
}

function buildAiSummary(range: SelectedRange, stats: RangeStats) {
  const movement = stats.priceChangePercent.toFixed(1)
  const movementDirection =
    stats.priceChangePercent > 0 ? 'up' : stats.priceChangePercent < 0 ? 'down' : 'flat'
  const primaryHeadline = stats.filteredNews[0]?.title
  const secondaryHeadline = stats.filteredNews[1]?.title

  if (stats.filteredNews.length === 0) {
    return `From ${formatDate(range.startDate)} to ${formatDate(range.endDate)}, the stock moved ${movementDirection} by ${Math.abs(
      stats.priceChangePercent,
    ).toFixed(1)}%. No major headlines were linked to the move, so this looks more like positioning, technical flow, and risk appetite shifting together.`
  }

  if (stats.priceChangePercent >= 0) {
    return `From ${formatDate(range.startDate)} to ${formatDate(range.endDate)}, the stock gained ${movement}%. The clearest driver was "${primaryHeadline}", which strengthened the growth narrative${
      secondaryHeadline ? `, while "${secondaryHeadline}" added further support` : ''
    }.`
  }

  return `From ${formatDate(range.startDate)} to ${formatDate(range.endDate)}, the stock fell ${Math.abs(
    stats.priceChangePercent,
  ).toFixed(1)}%. The main pressure point was "${primaryHeadline}"${
    secondaryHeadline ? `, and "${secondaryHeadline}" was not enough to reverse sentiment` : ''
  }.`
}

function formatPrice(value: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(value)
}

function deriveDeltaFromKlines(klineData: Array<[string, number, number, number, number]>) {
  const latest = klineData.at(-1)
  const previous = klineData.at(-2)

  if (!latest || !previous) {
    return {
      price: '$0.00',
      delta: '+0.0%',
    }
  }

  const price = latest[2]
  const percent = ((latest[2] - previous[2]) / previous[2]) * 100

  return {
    price: formatPrice(price),
    delta: `${percent >= 0 ? '+' : ''}${percent.toFixed(1)}%`,
  }
}

function sliceKlineWindow(
  klineData: Array<[string, number, number, number, number]>,
  days: number,
) {
  if (klineData.length <= days) return klineData
  return klineData.slice(-days)
}

function alignNewsToTradingDates(
  newsEvents: NewsEvent[],
  tradingDates: string[],
): NewsEvent[] {
  if (tradingDates.length === 0) return []

  const sortedDates = [...tradingDates].sort((left, right) => left.localeCompare(right))
  const firstTradingDate = sortedDates[0]

  return newsEvents
    .map((event) => {
      if (event.date < firstTradingDate) {
        return null
      }

      let mappedDate = event.date
      if (!sortedDates.includes(event.date)) {
        const nearestDate =
          [...sortedDates].reverse().find((tradingDate) => tradingDate <= event.date) ?? null

        if (!nearestDate) {
          return null
        }

        mappedDate = nearestDate
      }

      return {
        ...event,
        date: mappedDate,
      }
    })
    .filter((event): event is NewsEvent => Boolean(event))
}

function createFallbackDataset(symbol: string) {
  return {
    symbol,
    name: symbolNameMap[symbol] ?? symbol,
    price: '--',
    delta: '--',
    overview:
      'Live context for this symbol will appear here once market data and linked headlines are available.',
    sentimentScore: 56,
    klineData: [] as Array<[string, number, number, number, number]>,
    newsEvents: [] as NewsEvent[],
  }
}

const categoryConfig: Record<
  CategoryFilter,
  { label: string; icon: typeof Layers3; accent: string; glow: string }
> = {
  All: {
    label: 'All Catalysts',
    icon: Layers3,
    accent: 'text-amber-100',
    glow: 'from-amber-300/18 to-emerald-300/10',
  },
  Market: {
    label: 'Market Pulse',
    icon: Globe,
    accent: 'text-sage',
    glow: 'from-emerald-300/18 to-lime-300/10',
  },
  Policy: {
    label: 'Policy Impact',
    icon: ShieldAlert,
    accent: 'text-orange-200',
    glow: 'from-orange-300/18 to-rose-400/10',
  },
  Financial: {
    label: 'Financials',
    icon: BadgeDollarSign,
    accent: 'text-amber-100',
    glow: 'from-amber-300/18 to-yellow-300/10',
  },
  Product: {
    label: 'Product & Tech',
    icon: Cpu,
    accent: 'text-emerald-200',
    glow: 'from-emerald-300/18 to-teal-300/10',
  },
  Management: {
    label: 'Management',
    icon: UserRoundCog,
    accent: 'text-amber-200',
    glow: 'from-amber-200/18 to-orange-300/10',
  },
}

function maskApiKey(apiKey: string) {
  if (!apiKey) return 'Not connected'
  if (apiKey.length <= 8) return 'Saved locally'
  return `${apiKey.slice(0, 4)}...${apiKey.slice(-4)}`
}

type SettingsDraft = {
  polygonApiKey: string
  rememberPolygonKey: boolean
  llmConfig: LlmUserConfig
}

type ProviderSettingsModalProps = {
  draftSettings: SettingsDraft
  setDraftSettings: Dispatch<SetStateAction<SettingsDraft>>
  onClose: () => void
  onSave: () => void
}

function ProviderSettingsModal({
  draftSettings,
  setDraftSettings,
  onClose,
  onSave,
}: ProviderSettingsModalProps) {
  const [showPolygonKey, setShowPolygonKey] = useState(false)
  const [showLlmKey, setShowLlmKey] = useState(false)
  const activePreset = getLlmPreset(draftSettings.llmConfig.providerId)

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/60 px-4 backdrop-blur-xl"
    >
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 14, scale: 0.98 }}
        transition={{ duration: 0.24, ease: 'easeOut' }}
        className="glass-panel glow-stroke relative flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-[32px]"
      >
        <div className="flex items-start justify-between gap-6 border-b border-white/10 px-6 py-5">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] uppercase tracking-[0.28em] text-slate-300/72">
              <Settings2 className="h-3.5 w-3.5 text-amber-100" />
              Settings
            </div>
            <h3 className="mt-3 font-display text-2xl font-semibold tracking-[-0.04em] text-white">
              Bring your own model key
            </h3>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300/72">
              Configure your Polygon data source and choose which AI provider powers the
              on-demand analysis panel. Keys are only remembered on this device if you enable
              the toggle below.
            </p>
          </div>

          <button
            onClick={onClose}
            className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-200 transition hover:bg-white/10"
          >
            Close
          </button>
        </div>

        <div className="hide-scrollbar grid min-h-0 flex-1 gap-6 overflow-y-auto px-6 py-6 xl:grid-cols-[1.35fr_0.9fr]">
          <div className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              {llmProviderPresets.map((preset) => {
                const isActive = preset.id === draftSettings.llmConfig.providerId

                return (
                  <button
                    key={preset.id}
                    onClick={() =>
                      setDraftSettings((current) => ({
                        ...current,
                        llmConfig: {
                          ...current.llmConfig,
                          providerId: preset.id,
                          apiStyle: preset.apiStyle,
                          baseUrl: preset.defaultBaseUrl,
                          model: preset.defaultModel,
                          apiKey: '',
                        },
                      }))
                    }
                    className={`rounded-[24px] border p-4 text-left transition ${
                      isActive
                        ? 'border-amber-200/35 bg-gradient-to-br from-amber-300/16 to-emerald-300/10 shadow-[0_0_0_1px_rgba(209,173,116,0.16),0_0_24px_rgba(209,173,116,0.14)]'
                        : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-display text-lg font-semibold text-white">
                          {preset.label}
                        </p>
                        <p className="mt-1 text-[11px] uppercase tracking-[0.24em] text-slate-400">
                          {preset.family} / {preset.region}
                        </p>
                      </div>
                      {isActive ? (
                        <CheckCircle2 className="h-4.5 w-4.5 text-amber-100" />
                      ) : null}
                    </div>
                    <p className="mt-3 text-sm leading-6 text-slate-300/72">
                      {preset.description}
                    </p>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-[28px] border border-white/10 bg-slate-950/50 p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.28em] text-slate-400">
                    Active provider
                  </p>
                  <p className="mt-2 font-display text-xl font-semibold text-white">
                    {activePreset.label}
                  </p>
                </div>
                <a
                  href={activePreset.docsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-200 transition hover:bg-white/10"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  Docs
                </a>
              </div>

              <div className="mt-5 space-y-4">
                <label className="block">
                  <span className="text-[11px] uppercase tracking-[0.24em] text-slate-400">
                    Polygon API Key
                  </span>
                  <div className="mt-2 flex items-center gap-2 rounded-[18px] border border-white/10 bg-white/[0.04] px-4 py-3">
                    <KeyRound className="h-4 w-4 flex-shrink-0 text-slate-400" />
                    <input
                      id="polygon-api-key"
                      name="polygon-api-key"
                      autoComplete="off"
                      data-1p-ignore
                      data-lpignore="true"
                      type={showPolygonKey ? 'text' : 'password'}
                      value={draftSettings.polygonApiKey}
                      onChange={(event) =>
                        setDraftSettings((current) => ({
                          ...current,
                          polygonApiKey: event.target.value,
                        }))
                      }
                      className="w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-500"
                      placeholder="Paste your Polygon API key"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPolygonKey((current) => !current)}
                      className="text-slate-400 transition hover:text-slate-200"
                    >
                      {showPolygonKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </label>

                <label className="block">
                  <span className="text-[11px] uppercase tracking-[0.24em] text-slate-400">
                    AI Provider
                  </span>
                  <select
                    value={draftSettings.llmConfig.providerId}
                    onChange={(event) => {
                      const preset = getLlmPreset(event.target.value as LlmProviderId)
                      setDraftSettings((current) => ({
                        ...current,
                        llmConfig: {
                          ...current.llmConfig,
                          providerId: preset.id,
                          apiStyle: preset.apiStyle,
                          model: preset.defaultModel,
                          baseUrl: preset.defaultBaseUrl,
                          apiKey: '',
                        },
                      }))
                    }}
                    className="mt-2 w-full rounded-[18px] border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-white outline-none transition focus:border-amber-200/35"
                  >
                    {llmProviderPresets.map((preset) => (
                      <option key={preset.id} value={preset.id} className="bg-slate-950 text-white">
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-[11px] uppercase tracking-[0.24em] text-slate-400">
                    LLM API Key
                  </span>
                  <div className="mt-2 flex items-center gap-2 rounded-[18px] border border-white/10 bg-white/[0.04] px-4 py-3">
                    <KeyRound className="h-4 w-4 flex-shrink-0 text-slate-400" />
                    <input
                      id="llm-api-key"
                      name="llm-api-key"
                      autoComplete="new-password"
                      data-1p-ignore
                      data-lpignore="true"
                      type={showLlmKey ? 'text' : 'password'}
                      value={draftSettings.llmConfig.apiKey}
                      onChange={(event) =>
                        setDraftSettings((current) => ({
                          ...current,
                          llmConfig: {
                            ...current.llmConfig,
                            apiKey: event.target.value,
                          },
                        }))
                      }
                      className="w-full bg-transparent text-sm text-white outline-none placeholder:text-slate-500"
                      placeholder={`Paste your ${activePreset.label} API key`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowLlmKey((current) => !current)}
                      className="text-slate-400 transition hover:text-slate-200"
                    >
                      {showLlmKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </label>
              </div>
            </div>

            <div className="rounded-[28px] border border-white/10 bg-gradient-to-br from-amber-300/14 to-emerald-300/10 p-5">
              <div className="space-y-4">
                <label className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={draftSettings.rememberPolygonKey}
                    onChange={(event) =>
                      setDraftSettings((current) => ({
                        ...current,
                        rememberPolygonKey: event.target.checked,
                      }))
                    }
                    className="mt-1 h-4 w-4 rounded border-white/10 bg-slate-950/40 text-amber-300 focus:ring-amber-300/30"
                  />
                  <span className="text-sm leading-6 text-slate-100/88">
                    Remember Polygon API key on this device
                  </span>
                </label>

                <label className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={draftSettings.llmConfig.rememberKey}
                    onChange={(event) =>
                      setDraftSettings((current) => ({
                        ...current,
                        llmConfig: {
                          ...current.llmConfig,
                          rememberKey: event.target.checked,
                        },
                      }))
                    }
                    className="mt-1 h-4 w-4 rounded border-white/10 bg-slate-950/40 text-amber-300 focus:ring-amber-300/30"
                  />
                  <span className="text-sm leading-6 text-slate-100/88">
                    Remember LLM API key on this device
                  </span>
                </label>

                <p className="text-sm leading-6 text-slate-300/68">
                  These values live in browser local storage for convenience. That works well for a
                  local open-source demo, but it is not a hardened production secret vault.
                </p>
              </div>
            </div>

            <div className="rounded-[28px] border border-white/10 bg-white/[0.04] p-5">
              <p className="text-[11px] uppercase tracking-[0.28em] text-slate-400">
                Routing style
              </p>
              <p className="mt-2 text-sm text-slate-200">
                {draftSettings.llmConfig.apiStyle === 'anthropic'
                  ? 'Anthropic Messages API'
                  : 'OpenAI-compatible Chat Completions'}
              </p>
              <p className="mt-2 text-sm leading-6 text-slate-300/68">
                Most presets in this list route through an OpenAI-compatible endpoint. Claude
                uses Anthropic&apos;s native Messages API.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] uppercase tracking-[0.22em] text-slate-300/72">
                  {draftSettings.llmConfig.model}
                </span>
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] uppercase tracking-[0.22em] text-slate-300/72">
                  Demo fallback ready
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                onClick={onClose}
                className="rounded-full border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-200 transition hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                onClick={onSave}
                className="rounded-full border border-amber-200/30 bg-amber-300/12 px-5 py-3 text-sm font-medium text-amber-50 shadow-[0_0_0_1px_rgba(209,173,116,0.18),0_0_26px_rgba(209,173,116,0.18)] transition hover:-translate-y-0.5 hover:bg-amber-300/16"
              >
                Save settings
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  )
}

function App() {
  const [isProviderSettingsOpen, setIsProviderSettingsOpen] = useState(false)
  const [isSymbolMenuOpen, setIsSymbolMenuOpen] = useState(false)
  const [isLeftRailVisible, setIsLeftRailVisible] = useState(true)
  const [isRightPanelVisible, setIsRightPanelVisible] = useState(true)
  const polygonApiKey = useSettingsStore((state) => state.polygonApiKey)
  const rememberPolygonKey = useSettingsStore((state) => state.rememberPolygonKey)
  const storedLlmConfig = useSettingsStore((state) => state.llmConfig)
  const updatePolygonApiKey = useSettingsStore((state) => state.setPolygonApiKey)
  const updateRememberPolygonKey = useSettingsStore((state) => state.setRememberPolygonKey)
  const updateStoredLlmConfig = useSettingsStore((state) => state.setLlmConfig)
  const [draftSettings, setDraftSettings] = useState<SettingsDraft>({
    polygonApiKey,
    rememberPolygonKey,
    llmConfig: storedLlmConfig,
  })
  const [currentSymbol, setCurrentSymbol] = useState<string>('AAPL')
  const [symbolQuery, setSymbolQuery] = useState('AAPL')
  const [timeWindowDays, setTimeWindowDays] = useState(30)
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>('All')
  const [activeEvent, setActiveEvent] = useState<NewsEvent | null>(null)
  const [hoveredEventDate, setHoveredEventDate] = useState<string | null>(null)
  const [lockedEventDate, setLockedEventDate] = useState<string | null>(null)
  const [selectedRange, setSelectedRange] = useState<SelectedRange | null>(null)
  const [rangeStats, setRangeStats] = useState<RangeStats | null>(null)
  const [isAiThinking, setIsAiThinking] = useState(false)
  const [aiSummary, setAiSummary] = useState<string | null>(null)
  const [hydratedData, setHydratedData] = useState<Partial<Record<SymbolKey, HydratedDataset>>>({})
  const [isLoadingSymbolData, setIsLoadingSymbolData] = useState(true)
  const [dataError, setDataError] = useState<string | null>(null)
  const analysisRequestIdRef = useRef(0)
  const aiStreamAnchorRef = useRef<HTMLDivElement | null>(null)
  const activeLlmPreset = getLlmPreset(storedLlmConfig.providerId)
  const hasLlmKey = storedLlmConfig.apiKey.trim().length > 0
  const {
    completion,
    complete,
    setCompletion,
    stop,
    isLoading: isStreamingCompletion,
  } = useCompletion({
    api: '/api/analyze-deep',
    streamProtocol: 'text',
  })

  const currentDataset = {
    ...(mockDatabase[currentSymbol] ?? createFallbackDataset(currentSymbol)),
    ...hydratedData[currentSymbol],
  }
  const allNewsEvents = currentDataset.newsEvents
  const visibleNewsEvents =
    activeCategory === 'All'
      ? allNewsEvents
      : allNewsEvents.filter((event) => event.category === activeCategory)
  const activeEventDate = lockedEventDate ?? hoveredEventDate
  const activeDateEvents = activeEventDate
    ? sortEventsByImpact(visibleNewsEvents.filter((event) => event.date === activeEventDate))
    : []
  const eventStreamEvents = activeEventDate ? activeDateEvents : visibleNewsEvents
  const leadingTags = deriveLeadingTags(visibleNewsEvents.length > 0 ? visibleNewsEvents : allNewsEvents)
  const regimeLabel = getRegimeLabel(currentDataset.sentimentScore)
  const chartDates = currentDataset.klineData.map(([date]) => date)
  const candleSeries = currentDataset.klineData.map(([, open, close, low, high]) => [
    open,
    close,
    low,
    high,
  ])
  const closeSeries = currentDataset.klineData.map(([, , close]) => close)
  const lowSeries = currentDataset.klineData.map(([, , , low]) => low)
  const highSeries = currentDataset.klineData.map(([, , , , high]) => high)
  const priceMin = lowSeries.length > 0 ? Math.min(...lowSeries) : 0
  const priceMax = highSeries.length > 0 ? Math.max(...highSeries) : 0
  const priceRange = Math.max(priceMax - priceMin, 1)
  const ribbonData = buildRibbonData(visibleNewsEvents)
  const lowByDate = new Map(currentDataset.klineData.map(([date, , , low]) => [date, low]))
  const chartEventData: RibbonPoint[] = ribbonData.map((event) => {
    const anchorLow = lowByDate.get(event.date) ?? priceMin
    const clusterBase = anchorLow - priceRange * 0.045
    const clusterStep = priceRange * 0.018

    return {
      ...event,
      value: [event.date, Number((clusterBase - event.clusterIndex * clusterStep).toFixed(3))],
    }
  })
  const resetInteractionState = () => {
    analysisRequestIdRef.current += 1
    stop()
    setActiveEvent(null)
    setHoveredEventDate(null)
    setLockedEventDate(null)
    setSelectedRange(null)
    setRangeStats(null)
    setIsAiThinking(false)
    setAiSummary(null)
    setCompletion('')
  }

  const openProviderSettings = () => {
    setDraftSettings({
      polygonApiKey,
      rememberPolygonKey,
      llmConfig: storedLlmConfig,
    })
    setIsProviderSettingsOpen(true)
  }

  const saveProviderSettings = () => {
    updatePolygonApiKey(draftSettings.polygonApiKey.trim())
    updateRememberPolygonKey(draftSettings.rememberPolygonKey)
    updateStoredLlmConfig({
      ...draftSettings.llmConfig,
      apiKey: draftSettings.llmConfig.apiKey.trim(),
      model: draftSettings.llmConfig.model.trim(),
      baseUrl: draftSettings.llmConfig.baseUrl.trim(),
    })
    setIsProviderSettingsOpen(false)
  }

  useEffect(() => {
    setIsAiThinking(isStreamingCompletion)
  }, [isStreamingCompletion])

  useEffect(() => {
    if (completion) {
      setAiSummary(completion)
    }
  }, [completion])

  useEffect(() => {
    if (!aiSummary && !isAiThinking) return
    aiStreamAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [aiSummary, isAiThinking])

  useEffect(() => {
    setSymbolQuery(currentSymbol)
  }, [currentSymbol])

  useEffect(() => {
    const nextActiveDateEvents = activeEventDate
      ? sortEventsByImpact(visibleNewsEvents.filter((event) => event.date === activeEventDate))
      : []

    if (nextActiveDateEvents.length === 0) {
      if (activeEvent && activeEventDate) {
        setActiveEvent(null)
      }
      return
    }

    if (!activeEvent || activeEvent.date !== activeEventDate) {
      setActiveEvent(nextActiveDateEvents[0])
      return
    }

    const stillPresent = nextActiveDateEvents.some((event) => event.id === activeEvent.id)
    if (!stillPresent) {
      setActiveEvent(nextActiveDateEvents[0])
    }
  }, [activeEvent, activeEventDate, visibleNewsEvents])

  const handleSymbolChange = (symbol: string) => {
    const normalizedSymbol = normalizeSymbolQuery(symbol)
    if (!normalizedSymbol || normalizedSymbol === currentSymbol) {
      setIsSymbolMenuOpen(false)
      return
    }

    setCurrentSymbol(normalizedSymbol)
    setIsSymbolMenuOpen(false)
    resetInteractionState()
  }

  const handleSymbolSearch = () => {
    const nextSymbol = normalizeSymbolQuery(symbolQuery)
    if (!nextSymbol) return
    setSymbolQuery(nextSymbol)
    handleSymbolChange(nextSymbol)
  }

  const handleCategoryChange = (category: CategoryFilter) => {
    if (category === activeCategory) return
    setActiveCategory(category)
    resetInteractionState()
  }

  const handleTimeWindowChange = (days: number) => {
    if (days === timeWindowDays) return
    setTimeWindowDays(days)
    resetInteractionState()
  }

  useEffect(() => {
    let cancelled = false

    async function hydrateSymbol() {
      setIsLoadingSymbolData(true)
      setDataError(null)

      try {
        const defaultTo = new Date()
        const defaultFrom = new Date()
        defaultFrom.setDate(defaultTo.getDate() - timeWindowDays)

        const fallback = mockDatabase[currentSymbol]
        const from = fallback?.klineData[0]?.[0] ?? defaultFrom.toISOString().slice(0, 10)
        const to = fallback?.klineData.at(-1)?.[0] ?? defaultTo.toISOString().slice(0, 10)

        if (!polygonApiKey.trim()) {
          const demoBundle = await fetchDemoMarketBundle(currentSymbol)
          if (cancelled) return

          if (demoBundle.candles.length === 0) {
            setDataError(
              `Demo mode is active. Only preloaded symbols are available right now. To query ${currentSymbol}, add your Polygon API key in Settings.`,
            )
            return
          }

          const slicedCandles = sliceKlineWindow(demoBundle.candles, timeWindowDays)
          const alignedNews = alignNewsToTradingDates(
            demoBundle.news,
            slicedCandles.map(([date]) => date),
          )

          setHydratedData((current) => ({
            ...current,
            [currentSymbol]: {
              klineData: slicedCandles,
              newsEvents: alignedNews,
              ...deriveDeltaFromKlines(slicedCandles),
            },
          }))
          return
        }

        const [stockData, stockNews] = await Promise.all([
          fetchLiveStockData(currentSymbol, timeWindowDays, polygonApiKey),
          fetchLiveStockNews(currentSymbol, from, to, polygonApiKey),
        ])

        if (cancelled) return

        const alignedNews = alignNewsToTradingDates(
          stockNews,
          stockData.map(([date]) => date),
        )

        setHydratedData((current) => ({
          ...current,
          [currentSymbol]: {
            klineData: stockData,
            newsEvents: alignedNews,
            ...deriveDeltaFromKlines(stockData),
          },
        }))
      } catch (error) {
        if (cancelled) return

        try {
          const demoBundle = await fetchDemoMarketBundle(currentSymbol)
          if (cancelled) return

          if (demoBundle.candles.length > 0) {
            const slicedCandles = sliceKlineWindow(demoBundle.candles, timeWindowDays)
            const alignedNews = alignNewsToTradingDates(
              demoBundle.news,
              slicedCandles.map(([date]) => date),
            )

            setHydratedData((current) => ({
              ...current,
              [currentSymbol]: {
                klineData: slicedCandles,
                newsEvents: alignedNews,
                ...deriveDeltaFromKlines(slicedCandles),
              },
            }))

            setDataError(
              error instanceof Error
                ? `Live API unavailable. Using local fallback data for now. ${error.message.replace(
                    'The live API route is unavailable in this runtime. ',
                    '',
                  )}`
                : 'Live market sync failed, so the dashboard fell back to Demo data.',
            )
            return
          }
        } catch {
          // Ignore secondary fallback errors and show the primary failure below.
        }

        setDataError(error instanceof Error ? error.message : 'Failed to load market data.')
      } finally {
        if (!cancelled) {
          setIsLoadingSymbolData(false)
        }
      }
    }

    void hydrateSymbol()

    return () => {
      cancelled = true
    }
  }, [currentSymbol, polygonApiKey, timeWindowDays])

  const runRangeAttributionAnalysis = async (range: SelectedRange, stats: RangeStats) => {
    const requestId = analysisRequestIdRef.current + 1
    analysisRequestIdRef.current = requestId
    stop()
    setIsAiThinking(true)
    setAiSummary('')
    setCompletion('')

    try {
      await complete('', {
        body: {
          symbol: currentSymbol,
          startDate: range.startDate,
          endDate: range.endDate,
          priceChangePercent: stats.priceChangePercent,
          news: stats.filteredNews,
          llmConfig: storedLlmConfig,
          stream: true,
        },
      })
    } catch {
      if (analysisRequestIdRef.current === requestId) {
        const fallbackPrefix = hasLlmKey
          ? 'Live analysis was unavailable, so MarketPulse switched to the local attribution summary.'
          : `Demo mode is active because no ${activeLlmPreset.label} key is connected yet.`

        setAiSummary(`${fallbackPrefix} ${buildAiSummary(range, stats)}`)
        setCompletion('')
      }
    } finally {
      if (analysisRequestIdRef.current === requestId) {
        setIsAiThinking(false)
      }
    }
  }

  const chartOption: EChartsOption = {
    animationDuration: 700,
    animationDurationUpdate: 400,
    backgroundColor: 'transparent',
    toolbox: {
      show: true,
      right: 20,
      top: 14,
      itemSize: 15,
      iconStyle: {
        borderColor: 'rgba(226, 232, 240, 0.45)',
      },
      emphasis: {
        iconStyle: {
          borderColor: '#a78bfa',
        },
      },
      feature: {
        brush: {
          type: ['rect', 'keep', 'clear'],
        },
      },
    },
    brush: {
      toolbox: ['rect', 'keep', 'clear'],
      xAxisIndex: 0,
      brushMode: 'single',
      throttleType: 'debounce',
      throttleDelay: 250,
      transformable: false,
      brushStyle: {
        borderWidth: 1,
        color: 'rgba(209, 173, 116, 0.12)',
        borderColor: 'rgba(209, 173, 116, 0.7)',
      },
      outOfBrush: {
        colorAlpha: 0.16,
      },
    },
    grid: { left: 56, right: 26, top: 18, bottom: 24 },
    tooltip: {
      trigger: 'item',
      backgroundColor: 'rgba(8, 15, 29, 0.94)',
      borderColor: 'rgba(148, 163, 184, 0.18)',
      borderWidth: 1,
      padding: 0,
      textStyle: {
        color: '#e2e8f0',
        fontFamily: 'Manrope, sans-serif',
      },
      formatter: (params: TopLevelFormatterParams) => {
        const current = Array.isArray(params) ? params[0] : params

        if (current.seriesType === 'candlestick' && Array.isArray(current.data)) {
          const [rawOpen, rawClose, rawLow, rawHigh] = current.data
          const open = Number(rawOpen)
          const close = Number(rawClose)
          const low = Number(rawLow)
          const high = Number(rawHigh)
          const delta = (((close - open) / open) * 100).toFixed(2)

          return `
            <div style="min-width: 210px; padding: 14px 14px 12px;">
              <div style="font-size: 11px; letter-spacing: 0.18em; text-transform: uppercase; color: rgba(226,232,240,0.5);">Price Action</div>
              <div style="margin-top: 6px; font-size: 18px; font-weight: 700;">${formatDate(String(current.name))}</div>
              <div style="margin-top: 10px; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; font-size: 12px; color: rgba(226,232,240,0.72);">
                <div>Open <strong style="display:block; color:#f8fafc; font-size:14px;">${open}</strong></div>
                <div>Close <strong style="display:block; color:#f8fafc; font-size:14px;">${close}</strong></div>
                <div>Low <strong style="display:block; color:#f8fafc; font-size:14px;">${low}</strong></div>
                <div>High <strong style="display:block; color:#f8fafc; font-size:14px;">${high}</strong></div>
              </div>
              <div style="margin-top: 10px; border-top: 1px solid rgba(148,163,184,0.14); padding-top: 10px; font-size: 12px; color: ${close >= open ? '#9ae6b4' : '#fda4af'};">
                Session move ${delta}%
              </div>
            </div>
          `
        }

        const event = resolveEventFromParams(current)
        if (!event) return ''

        return `
          <div style="min-width: 250px; padding: 14px 14px 12px;">
            <div style="font-size: 11px; letter-spacing: 0.18em; text-transform: uppercase; color: rgba(226,232,240,0.5);">Event Ribbon</div>
            <div style="margin-top: 6px; font-size: 16px; line-height: 1.45; font-weight: 700;">${event.title}</div>
            <div style="margin-top: 10px; display: inline-flex; align-items: center; gap: 8px; border-radius: 999px; padding: 6px 10px; background: rgba(255,255,255,0.04); font-size: 12px;">
              <span style="display:inline-block; width:8px; height:8px; border-radius:999px; background:${getSentimentColor(event.sentiment)}"></span>
              ${sentimentLabelMap[event.sentiment]}
            </div>
            <p style="margin: 10px 0 0; font-size: 12px; line-height: 1.6; color: rgba(226,232,240,0.72);">${event.summary}</p>
          </div>
        `
      },
    },
    axisPointer: {
      lineStyle: { color: 'rgba(148, 163, 184, 0.22)' },
      label: { backgroundColor: 'rgba(15, 23, 42, 0.86)' },
    },
    xAxis: {
      type: 'category',
      data: chartDates,
      boundaryGap: true,
      axisLine: { lineStyle: { color: 'rgba(148, 163, 184, 0.18)' } },
      axisTick: { show: false },
      axisLabel: {
        color: 'rgba(226, 232, 240, 0.42)',
        margin: 14,
        formatter: (value: string) => formatDate(value),
        interval: 4,
      },
      splitLine: { show: false },
    },
    yAxis: {
      scale: true,
      min: priceMin - priceRange * 0.16,
      max: priceMax + priceRange * 0.04,
      axisLine: { show: true, lineStyle: { color: 'rgba(148, 163, 184, 0.12)' } },
      axisTick: { show: false },
      axisLabel: { color: 'rgba(226, 232, 240, 0.38)', margin: 16 },
      splitLine: { show: false },
    },
    dataZoom: [{ type: 'inside', xAxisIndex: 0, start: 0, end: 100 }],
    series: [
      {
        name: 'Momentum',
        type: 'line',
        data: closeSeries,
        smooth: true,
        showSymbol: false,
        lineStyle: { width: 1.5, color: 'rgba(209, 173, 116, 0.58)' },
        areaStyle: { color: 'rgba(131, 181, 161, 0.05)' },
      },
      {
        name: 'K Line',
        type: 'candlestick',
        data: candleSeries,
        itemStyle: {
          color: '#52d3a7',
          color0: '#ff7a85',
          borderColor: '#6ee7c8',
          borderColor0: '#ffa0ac',
        },
      },
      {
        name: 'Date Cluster',
        type: 'scatter',
        coordinateSystem: 'cartesian2d',
        data: chartEventData,
        symbolSize: (_value: unknown, params: CallbackDataParams) => {
          const point = isRibbonPoint(params.data) ? params.data : null
          return point ? Math.max(7, 11 - Math.min(point.clusterIndex, 4)) : 9
        },
        itemStyle: {
          color: (params: CallbackDataParams) =>
            isRibbonPoint(params.data) ? getSentimentColor(params.data.sentiment) : '#d1ad74',
          opacity: 0.9,
          shadowBlur: 10,
          shadowColor: 'rgba(15, 23, 42, 0.45)',
        },
        label: {
          show: true,
          position: 'right',
          color: '#f8fafc',
          fontSize: 10,
          formatter: (params: CallbackDataParams) => {
            const point = isRibbonPoint(params.data) ? params.data : null
            if (!point || point.clusterIndex !== 0 || point.clusterSize <= 1) return ''
            return `+${point.clusterSize - 1}`
          },
          backgroundColor: 'rgba(15,23,42,0.82)',
          borderRadius: 999,
          padding: [3, 6],
        },
        emphasis: {
          scale: true,
        },
        z: 6,
      },
    ],
  }

  const chartEvents = {
    mouseover: (params: CallbackDataParams) => {
      const hoveredDate = resolveDateFromParams(params)
      if (hoveredDate && !lockedEventDate) {
        setHoveredEventDate(hoveredDate)
      }

      if (params.seriesName === 'Event Ribbon') {
        const event = resolveEventFromParams(params)
        if (event) {
          setActiveEvent(event)
        }
      }
    },
    click: (params: CallbackDataParams) => {
      const clickedDate = resolveDateFromParams(params)
      if (!clickedDate) return

      setLockedEventDate(clickedDate)
      setHoveredEventDate(clickedDate)

      const event = resolveEventFromParams(params)
      if (event) {
        setActiveEvent(event)
        return
      }

      const clusterEvents = sortEventsByImpact(
        visibleNewsEvents.filter((item) => item.date === clickedDate),
      )
      setActiveEvent(clusterEvents[0] ?? null)
    },
    brushSelected: (params: BrushSelectedEvent) => {
      const area = params.batch?.[0]?.areas?.[0]
      const indices = resolveBrushIndices(area?.coordRange, chartDates)

      if (!indices) {
        analysisRequestIdRef.current += 1
        stop()
        setSelectedRange(null)
        setRangeStats(null)
        setIsAiThinking(false)
        setAiSummary(null)
        setCompletion('')
        return
      }

      const [startIndex, endIndex] = indices
      const startDate = chartDates[startIndex]
      const endDate = chartDates[endIndex]
      const startOpen = currentDataset.klineData[startIndex][1]
      const endClose = currentDataset.klineData[endIndex][2]
      const priceChangePercent = Number((((endClose - startOpen) / startOpen) * 100).toFixed(2))
      const filteredNews = visibleNewsEvents.filter(
        (event) => event.date >= startDate && event.date <= endDate,
      )
      const nextRange = { startDate, endDate }
      const nextStats = { priceChangePercent, filteredNews }

      setSelectedRange(nextRange)
      setRangeStats(nextStats)
      setAiSummary(null)
      void runRangeAttributionAnalysis(nextRange, nextStats)
    },
    globalout: () => {
      if (!lockedEventDate) {
        setActiveEvent(null)
        setHoveredEventDate(null)
      }
    },
  }

  const hasRangeAnalysis = Boolean(selectedRange && rangeStats)

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-slate-950">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-[-8%] top-16 h-72 w-72 rounded-full bg-amber-300/10 blur-3xl" />
        <div className="absolute right-[-6%] top-24 h-80 w-80 rounded-full bg-lime-300/10 blur-3xl" />
        <div className="absolute bottom-[-8%] left-1/3 h-72 w-72 rounded-full bg-emerald-400/10 blur-3xl" />
      </div>

      <AnimatePresence>
        {isLoadingSymbolData ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/55 backdrop-blur-md"
          >
            <div className="glass-panel flex items-center gap-4 rounded-[28px] px-6 py-5">
              <div className="h-10 w-10 animate-spin rounded-full border-2 border-white/10 border-t-amber-200" />
              <div>
                <p className="font-display text-lg font-semibold text-white">
                  Loading live market context
                </p>
                <p className="text-sm text-slate-300/72">
                  Syncing candles, headlines, and event markers for {currentSymbol}.
                </p>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {isProviderSettingsOpen ? (
          <ProviderSettingsModal
            draftSettings={draftSettings}
            setDraftSettings={setDraftSettings}
            onClose={() => setIsProviderSettingsOpen(false)}
            onSave={saveProviderSettings}
          />
        ) : null}
      </AnimatePresence>

      <header className="relative z-40 h-16 flex-shrink-0 px-4 py-3 sm:px-6">
        <motion.div
          initial={{ opacity: 0, y: -18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: 'easeOut' }}
          className="glass-panel glow-stroke flex h-full items-center justify-between gap-4 overflow-visible rounded-full px-4 sm:px-5"
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-200 via-orange-300 to-emerald-300 shadow-[0_0_30px_rgba(209,173,116,0.32)]">
              <Command className="h-4.5 w-4.5 text-slate-950" />
            </div>
            <div className="min-w-0">
              <p className="truncate font-display text-base font-semibold tracking-wide text-white">
                MarketPulse AI
              </p>
              <p className="truncate text-xs text-slate-300/70">
                Event-aware command center
              </p>
            </div>
          </div>

          <div className="flex min-w-0 flex-1 items-center justify-end gap-3">
            <div className="relative hidden md:block">
              <button
                onClick={() => setIsSymbolMenuOpen((current) => !current)}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 text-sm text-slate-100 transition hover:bg-white/[0.08]"
              >
                <span className="font-semibold">{currentSymbol}</span>
                <span className="text-slate-400">{symbolNameMap[currentSymbol] ?? 'Custom symbol'}</span>
                <ChevronDown className="h-4 w-4 text-slate-400" />
              </button>

              <AnimatePresence>
                {isSymbolMenuOpen ? (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 8 }}
                    className="absolute right-0 top-12 z-[90] w-56 overflow-hidden rounded-[22px] border border-white/10 bg-[#161c27] p-2 shadow-[0_22px_60px_rgba(5,8,14,0.68)]"
                  >
                    <div className="space-y-1">
                      {symbolProfiles.map((profile) => (
                        <button
                          key={profile.symbol}
                          onClick={() => handleSymbolChange(profile.symbol)}
                          className={`flex w-full items-center justify-between rounded-[16px] px-3 py-2.5 text-left text-sm transition ${
                            currentSymbol === profile.symbol
                              ? 'bg-amber-300/12 text-white'
                              : 'text-slate-300 hover:bg-white/[0.05]'
                          }`}
                        >
                          <span className="font-semibold">{profile.symbol}</span>
                          <span className="text-xs text-slate-400">{profile.name}</span>
                        </button>
                      ))}
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
            <form
              onSubmit={(event) => {
                event.preventDefault()
                handleSymbolSearch()
              }}
              className="hidden h-10 min-w-0 max-w-xl flex-1 items-center gap-3 rounded-full border border-white/10 bg-slate-950/55 px-4 text-sm text-slate-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] md:flex"
            >
              <Search className="h-4 w-4 flex-shrink-0 text-slate-400" />
              <input
                aria-label="Search symbol"
                value={symbolQuery}
                onChange={(event) => setSymbolQuery(event.target.value)}
                className="w-full bg-transparent outline-none placeholder:text-slate-500"
                placeholder="Search any ticker, e.g. AMD or GOOGL"
              />
              <button
                type="submit"
                className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] uppercase tracking-[0.24em] text-slate-300 transition hover:bg-white/10"
              >
                Open
              </button>
            </form>
            <button
              onClick={openProviderSettings}
              className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-sm text-slate-200 transition hover:bg-white/[0.08]"
            >
              <Settings2 className="h-4 w-4 text-amber-100" />
              <span className="hidden sm:inline">Settings</span>
            </button>
            <button
              onClick={() => setIsLeftRailVisible((current) => !current)}
              className="hidden rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-slate-300 transition hover:bg-white/[0.08] xl:inline-flex"
            >
              {isLeftRailVisible ? 'Hide filters' : 'Show filters'}
            </button>
            <button
              onClick={() => setIsRightPanelVisible((current) => !current)}
              className="hidden rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-slate-300 transition hover:bg-white/[0.08] xl:inline-flex"
            >
              {isRightPanelVisible ? 'Hide AI' : 'Show AI'}
            </button>
            <div className="hidden items-center gap-2 rounded-full border border-amber-200/20 bg-amber-300/10 px-4 py-2 text-xs text-amber-50 xl:flex">
              <Sparkles className="h-4 w-4" />
              {hasLlmKey ? 'BYOK AI ready' : 'Add your own AI key'}
            </div>
          </div>
        </motion.div>
      </header>

      <div className="relative z-10 flex flex-1 gap-4 overflow-hidden px-4 pb-4 sm:px-6">
        {isLeftRailVisible ? (
        <aside className="glass-panel glow-stroke hidden w-60 flex-shrink-0 overflow-hidden xl:block">
          <div className="flex h-full flex-col gap-3 p-4">
            <div className="rounded-[22px] border border-white/10 bg-white/[0.04] px-4 py-4">
              <p className="text-[11px] uppercase tracking-[0.28em] text-slate-400">
                Catalyst Atlas
              </p>
              <p className="mt-2 font-display text-lg font-semibold text-white">
                {currentDataset.name}
              </p>
              <p className="mt-1 text-sm text-slate-300/72">
                Tighten the ribbon around the themes driving this tape.
              </p>
            </div>

            <div className="hide-scrollbar min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
              {categoryOrder.map((category) => {
                const config = categoryConfig[category]
                const Icon = config.icon
                const isActive = activeCategory === category
                const count =
                  category === 'All'
                    ? allNewsEvents.length
                    : allNewsEvents.filter((event) => event.category === category).length

                return (
                  <button
                    key={category}
                    onClick={() => handleCategoryChange(category)}
                    className={`w-full rounded-[18px] border px-3 py-3 text-left transition ${
                      isActive
                        ? `border-amber-200/35 bg-gradient-to-br ${config.glow} shadow-[0_0_0_1px_rgba(209,173,116,0.16),0_0_24px_rgba(209,173,116,0.14)]`
                        : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className={`flex h-8 w-8 items-center justify-center rounded-xl bg-white/[0.06] ${config.accent}`}>
                          <Icon className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-[13px] font-semibold text-white">{config.label}</p>
                          <p className="mt-1 text-xs text-slate-400">
                            {count} event{count === 1 ? '' : 's'}
                          </p>
                        </div>
                      </div>
                      {isActive ? (
                        <span className="rounded-full border border-amber-200/30 bg-amber-300/12 px-2 py-1 text-[10px] uppercase tracking-[0.22em] text-amber-50">
                          Active
                        </span>
                      ) : null}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </aside>
        ) : null}

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={currentSymbol}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.28, ease: 'easeOut' }}
            className="flex min-w-0 flex-1 gap-4 overflow-hidden"
          >
        <section className="flex min-w-0 flex-1 flex-col gap-3 overflow-hidden">
          {dataError ? (
            <div className="rounded-[22px] border border-amber-300/20 bg-amber-400/10 px-4 py-3 text-sm text-amber-100/88">
              {dataError}
            </div>
          ) : null}
          <motion.section
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.16, ease: 'easeOut' }}
            className="glass-panel glow-stroke flex flex-1 min-h-0 flex-col overflow-hidden p-2.5"
          >
            <div className="flex flex-shrink-0 flex-col gap-2">
              <div className="flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between">
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-2 rounded-full border border-amber-200/15 bg-amber-300/10 px-3 py-1 text-[10px] uppercase tracking-[0.3em] text-amber-50/90">
                    <CalendarRange className="h-3.5 w-3.5" />
                    Narrative Chart
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <h1 className="font-display text-lg font-semibold tracking-[-0.04em] text-white xl:text-xl">
                      Price-first market canvas
                    </h1>
                    <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[10px] uppercase tracking-[0.24em] text-slate-300/74">
                      {currentDataset.name}
                    </span>
                    <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[10px] uppercase tracking-[0.24em] text-slate-300/74">
                      {currentDataset.price}
                    </span>
                    <span
                      className={`rounded-full border px-3 py-1.5 text-[10px] uppercase tracking-[0.24em] ${
                        currentDataset.delta.startsWith('-')
                          ? 'border-rose-300/20 bg-rose-400/10 text-rose-200'
                          : 'border-emerald-300/20 bg-emerald-400/10 text-emerald-200'
                      }`}
                    >
                      {currentDataset.delta}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-5 text-slate-300/66">
                    Brush the move, inspect the date clusters, and keep the chart as the visual anchor.
                  </p>
                </div>

                <div className="grid flex-shrink-0 gap-2 md:grid-cols-4">
                  <div className="rounded-[18px] border border-white/10 bg-slate-950/45 px-3 py-2.5">
                    <p className="text-[10px] uppercase tracking-[0.26em] text-slate-400">Data</p>
                    <p className="mt-1 text-lg font-semibold text-white">{currentDataset.klineData.length}D</p>
                  </div>
                  <div className="rounded-[18px] border border-white/10 bg-slate-950/45 px-3 py-2.5">
                    <p className="text-[10px] uppercase tracking-[0.26em] text-slate-400">Events</p>
                    <p className="mt-1 text-lg font-semibold text-white">{allNewsEvents.length}</p>
                  </div>
                  <div className="rounded-[18px] border border-white/10 bg-slate-950/45 px-3 py-2.5">
                    <p className="text-[10px] uppercase tracking-[0.26em] text-slate-400">Range</p>
                    <p className="mt-1 text-xs font-semibold text-white">
                      {chartDates.length > 0
                        ? `${formatDate(chartDates[0])} - ${formatDate(chartDates.at(-1))}`
                        : 'Awaiting market data'}
                    </p>
                  </div>
                  <div className="rounded-[18px] border border-white/10 bg-slate-950/45 px-3 py-2.5">
                    <p className="text-[10px] uppercase tracking-[0.26em] text-slate-400">Regime</p>
                    <p className="mt-1 text-xs font-semibold text-amber-100">{regimeLabel}</p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {timeRangePresets.map((preset) => (
                  <button
                    key={preset.days}
                    onClick={() => handleTimeWindowChange(preset.days)}
                    className={`rounded-full border px-3 py-1.5 text-[10px] uppercase tracking-[0.24em] transition ${
                      timeWindowDays === preset.days
                        ? 'border-amber-200/30 bg-amber-300/12 text-amber-50 shadow-[0_0_18px_rgba(209,173,116,0.16)]'
                        : 'border-white/10 bg-white/[0.04] text-slate-300/74 hover:bg-white/[0.07]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-2 flex min-h-0 flex-1 flex-col overflow-hidden rounded-[30px] border border-white/10 bg-slate-950/45">
              <div className="flex flex-shrink-0 items-center justify-between gap-4 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-[0.28em] text-slate-400">
                    {currentSymbol} / Event-aware K-line canvas
                  </p>
                  <p className="mt-1 text-xs text-slate-300/72">
                    {activeCategory === 'All'
                      ? 'Showing all catalyst nodes for the selected symbol.'
                      : `Filtered to ${categoryConfig[activeCategory].label}.`}
                  </p>
                </div>
                <div className="hidden rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[10px] uppercase tracking-[0.22em] text-slate-300 lg:block">
                  Hover or click nodes to inspect the date cluster
                </div>
              </div>

              <div className="relative min-h-0 flex-1 overflow-hidden">
                <div className="soft-grid pointer-events-none absolute inset-0 opacity-10" />
                <ReactECharts option={chartOption} onEvents={chartEvents} style={{ height: '100%', width: '100%' }} />
              </div>
            </div>
          </motion.section>
          <motion.section
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.85, delay: 0.28, ease: 'easeOut' }}
            className="glass-panel glow-stroke h-[14.5rem] flex-shrink-0 overflow-hidden p-4"
          >
            <div className="flex h-full flex-col gap-4 overflow-hidden">
              <div className="flex flex-shrink-0 flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] uppercase tracking-[0.28em] text-slate-300/70">
                    <Sparkles className="h-3.5 w-3.5 text-amber-100" />
                    News Grid
                  </div>
                  <h2 className="mt-2 font-display text-lg font-semibold tracking-[-0.04em] text-white">
                    {activeEventDate
                      ? `${formatDate(activeEventDate)} carries ${eventStreamEvents.length} mapped event${eventStreamEvents.length === 1 ? '' : 's'}.`
                      : 'Hover to preview a date cluster, click to lock it in place.'}
                  </h2>
                </div>
                <button
                  onClick={() => {
                    if (lockedEventDate) {
                      setLockedEventDate(null)
                      setHoveredEventDate(null)
                      setActiveEvent(null)
                      return
                    }

                    const firstEvent = visibleNewsEvents[0] ?? null
                    setLockedEventDate(firstEvent?.date ?? null)
                    setHoveredEventDate(firstEvent?.date ?? null)
                    setActiveEvent(firstEvent)
                  }}
                  className="inline-flex items-center gap-2 self-start rounded-full border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-slate-200 transition hover:bg-white/10"
                >
                  {lockedEventDate ? 'Unlock date' : 'Lock first date'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              <div className="hide-scrollbar min-h-0 flex-1 overflow-y-auto pr-1">
                {eventStreamEvents.length > 0 ? (
                  <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
                    {eventStreamEvents.map((event) => {
                      const isActive = activeEvent?.id === event.id

                      return (
                        <motion.button
                          key={event.id}
                          whileHover={{ y: -4 }}
                          onMouseEnter={() => {
                            setHoveredEventDate(event.date)
                            setActiveEvent(event)
                          }}
                          onFocus={() => {
                            setHoveredEventDate(event.date)
                            setActiveEvent(event)
                          }}
                          onClick={() => {
                            setLockedEventDate(event.date)
                            setHoveredEventDate(event.date)
                            setActiveEvent(event)
                          }}
                          className={`group flex h-full min-w-0 flex-col rounded-[24px] border bg-slate-950/55 p-4 text-left transition ${
                            isActive
                              ? 'border-amber-200/50 shadow-[0_0_0_1px_rgba(209,173,116,0.24),0_0_32px_rgba(209,173,116,0.18)]'
                              : 'border-white/10'
                          }`}
                        >
                          <div
                            className={`relative h-28 flex-shrink-0 overflow-hidden rounded-[24px] border ${
                              isActive ? 'border-amber-200/35' : 'border-white/10'
                            }`}
                          >
                            <img src={getEventArtwork(event, currentSymbol)} alt={event.title} className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]" loading="lazy" />
                            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.24),transparent_24%),linear-gradient(180deg,rgba(15,23,42,0.02),rgba(15,23,42,0.56))]" />
                            <div className="absolute inset-x-4 top-4 flex items-center justify-between">
                              <span className="rounded-full border border-white/10 bg-slate-950/50 px-3 py-1 text-[10px] uppercase tracking-[0.28em] text-slate-200/80">
                                {formatDate(event.date)}
                              </span>
                              <span className={`rounded-full border px-3 py-1 text-[10px] uppercase tracking-[0.28em] ${sentimentChipMap[event.sentiment]}`}>
                                {sentimentLabelMap[event.sentiment]}
                              </span>
                            </div>
                          </div>

                          <div className="mt-4 flex min-h-0 flex-1 flex-col overflow-hidden">
                            <h3 className="text-clamp-2 font-display text-lg font-semibold leading-tight tracking-[-0.04em] text-white transition group-hover:text-amber-50">
                              {event.title}
                            </h3>
                            <p className="text-clamp-3 mt-2 text-sm leading-5 text-slate-300/72">
                              {event.summary}
                            </p>

                            <div className="mt-3 flex flex-wrap gap-2 overflow-hidden">
                              {event.tags.map((tag) => (
                                <span
                                  key={tag}
                                  className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[10px] uppercase tracking-[0.22em] text-slate-300/70"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          </div>
                        </motion.button>
                      )
                    })}
                  </div>
                ) : (
                  <div className="flex h-full items-center justify-center rounded-[28px] border border-dashed border-white/10 bg-slate-950/30 px-6 text-center">
                    <p className="max-w-md text-sm leading-7 text-slate-300/72">
                      {activeEventDate
                        ? `No mapped events on ${formatDate(activeEventDate)} under the current filter.`
                        : 'Move across the chart to preview all events attached to a specific date.'}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </motion.section>
        </section>

        {isRightPanelVisible ? (
        <motion.aside
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.22, ease: 'easeOut' }}
          className="glass-panel glow-stroke hidden h-full w-[25rem] flex-shrink-0 overflow-hidden xl:block"
        >
          <div className="flex h-full flex-col overflow-hidden p-5 sm:p-6">
            <div className="flex flex-shrink-0 items-start justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-amber-200/15 bg-amber-300/10 px-3 py-1 text-[11px] uppercase tracking-[0.28em] text-amber-50/90">
                  <Bot className="h-3.5 w-3.5" />
                  AI Co-pilot
                </div>
                <h2 className="mt-4 font-display text-2xl font-semibold tracking-[-0.04em] text-white">
                  {hasRangeAnalysis
                    ? 'Attribution analysis'
                    : activeEvent
                      ? 'Focused event intelligence'
                      : 'Market overview'}
                </h2>
              </div>
              <button
                onClick={openProviderSettings}
                className={`rounded-full border px-3 py-2 text-[11px] uppercase tracking-[0.26em] transition ${
                  hasLlmKey
                    ? 'border-emerald-300/15 bg-emerald-400/10 text-emerald-100/80'
                    : 'border-amber-300/15 bg-amber-400/10 text-amber-100/80'
                }`}
              >
                {hasLlmKey ? activeLlmPreset.label : 'Connect model'}
              </button>
            </div>

            <div className="hide-scrollbar mt-5 min-h-0 flex-1 overflow-y-auto pr-1">
              <div className="mb-5 rounded-[24px] border border-white/10 bg-white/[0.04] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.28em] text-slate-400">
                      Model routing
                    </p>
                    <p className="mt-2 font-display text-lg font-semibold text-white">
                      {activeLlmPreset.label}
                    </p>
                    <p className="mt-1 text-sm text-slate-300/72">
                      {hasLlmKey
                        ? `${maskApiKey(storedLlmConfig.apiKey)} stored ${storedLlmConfig.rememberKey ? 'on this device' : 'for this session'}.`
                        : 'No personal API key connected yet.'}
                    </p>
                  </div>
                  <button
                    onClick={openProviderSettings}
                    className="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-200 transition hover:bg-white/10"
                  >
                    Edit
                  </button>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] uppercase tracking-[0.22em] text-slate-300/72">
                    {storedLlmConfig.apiStyle === 'anthropic' ? 'Anthropic API' : 'OpenAI-compatible'}
                  </span>
                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] uppercase tracking-[0.22em] text-slate-300/72">
                    {storedLlmConfig.model}
                  </span>
                </div>
              </div>

              <AnimatePresence mode="wait" initial={false}>
                {hasRangeAnalysis && selectedRange && rangeStats ? (
                  <motion.div
                    key={`${selectedRange.startDate}-${selectedRange.endDate}-${aiSummary ? 'summary' : isAiThinking ? 'thinking' : 'idle'}`}
                    initial={{ opacity: 0, y: 18, filter: 'blur(8px)' }}
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                    exit={{ opacity: 0, y: -12, filter: 'blur(8px)' }}
                    transition={{ duration: 0.3, ease: 'easeOut' }}
                    className="space-y-5"
                  >
                    <div className="rounded-[28px] border border-white/10 bg-slate-950/50 p-5">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="text-[11px] uppercase tracking-[0.28em] text-slate-400">
                            Selected range
                          </p>
                          <p className="mt-3 font-display text-2xl font-semibold tracking-[-0.04em] text-white">
                            {formatDate(selectedRange.startDate)} - {formatDate(selectedRange.endDate)}
                          </p>
                        </div>
                        <BrainCircuit className="h-5 w-5 text-amber-100" />
                      </div>

                      <div className="mt-4 rounded-[24px] border border-white/10 bg-white/[0.04] px-4 py-4">
                        <p className="text-[11px] uppercase tracking-[0.28em] text-slate-400">
                          Movement
                        </p>
                        <p
                          className={`mt-2 text-xl font-semibold ${
                            rangeStats.priceChangePercent >= 0 ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {rangeStats.priceChangePercent >= 0 ? '+' : ''}
                          {rangeStats.priceChangePercent.toFixed(1)}%
                        </p>
                        <p className="mt-2 text-sm text-slate-300/72">
                          {rangeStats.filteredNews.length} linked catalyst
                          {rangeStats.filteredNews.length === 1 ? '' : 's'} in this window
                        </p>
                      </div>
                    </div>

                    <div className="rounded-[28px] border border-white/10 bg-gradient-to-br from-amber-300/12 via-slate-950/30 to-emerald-300/10 p-5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.28em] text-slate-300/70">
                          <Sparkles className="h-4 w-4 text-amber-100" />
                          AI attribution
                        </div>
                        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] uppercase tracking-[0.24em] text-slate-400">
                          Brush linked
                        </span>
                      </div>

                      {!isAiThinking && !aiSummary ? (
                        <div className="mt-5 space-y-4">
                          <div className="flex flex-wrap gap-2">
                            {rangeStats.filteredNews.length > 0 ? (
                              rangeStats.filteredNews.map((event) => (
                                <span
                                  key={event.id}
                                  className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] uppercase tracking-[0.22em] text-slate-300/72"
                                >
                                  {event.title}
                                </span>
                              ))
                            ) : (
                              <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] uppercase tracking-[0.22em] text-slate-300/72">
                                No major headlines detected
                              </span>
                            )}
                          </div>

                          <button
                            onClick={() => {
                              void runRangeAttributionAnalysis(selectedRange, rangeStats)
                            }}
                            className="w-full rounded-[22px] border border-amber-200/30 bg-amber-300/12 px-4 py-4 text-left text-sm font-medium text-amber-50 shadow-[0_0_0_1px_rgba(209,173,116,0.18),0_0_26px_rgba(209,173,116,0.18)] transition hover:-translate-y-0.5 hover:bg-amber-300/16 hover:shadow-[0_0_0_1px_rgba(209,173,116,0.26),0_0_34px_rgba(209,173,116,0.24)]"
                          >
                            <span className="inline-flex items-center gap-2">
                              <Sparkles className="h-4 w-4" />
                              {hasLlmKey ? 'Run AI attribution' : 'Run demo attribution'}
                            </span>
                          </button>
                        </div>
                      ) : null}

                      {isAiThinking ? (
                        <motion.div
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          className="mt-5 space-y-4"
                        >
                          <div className="shimmer-bar h-3 w-2/3 rounded-full animate-shimmer" />
                          <div className="shimmer-bar h-3 w-full rounded-full animate-shimmer" />
                          <div className="shimmer-bar h-3 w-5/6 rounded-full animate-shimmer" />
                          <div className="rounded-[24px] border border-white/10 bg-slate-950/55 px-4 py-4">
                            <p className="text-sm text-slate-300/74">
                              AI is stitching price action, headline timing, and sentiment overlap...
                            </p>
                          </div>
                        </motion.div>
                      ) : null}

                      {aiSummary ? (
                        <motion.div
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="mt-5 rounded-[24px] border border-white/10 bg-slate-950/55 p-4"
                        >
                          <p className="text-sm leading-7 text-slate-100/90">{aiSummary}</p>
                          <button
                            onClick={() => {
                              void runRangeAttributionAnalysis(selectedRange, rangeStats)
                            }}
                            className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-200 transition hover:bg-white/10"
                          >
                            <Sparkles className="h-4 w-4" />
                            {hasLlmKey ? 'Ask AI again' : 'Run demo again'}
                          </button>
                        </motion.div>
                      ) : null}
                      <div ref={aiStreamAnchorRef} />
                    </div>

                    <button
                      onClick={resetInteractionState}
                      className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-200 transition hover:bg-white/10"
                    >
                      Clear analysis
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </motion.div>
                ) : activeEventDate && activeDateEvents.length === 0 ? (
                  <motion.div
                    key={`cluster-empty-${activeEventDate}`}
                    initial={{ opacity: 0, y: 18, filter: 'blur(8px)' }}
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                    exit={{ opacity: 0, y: -12, filter: 'blur(8px)' }}
                    transition={{ duration: 0.3, ease: 'easeOut' }}
                    className="space-y-5"
                  >
                    <div className="rounded-[28px] border border-white/10 bg-slate-950/50 p-5">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="text-[11px] uppercase tracking-[0.28em] text-slate-400">
                            Event cluster
                          </p>
                          <p className="mt-3 font-display text-2xl font-semibold tracking-[-0.04em] text-white">
                            {formatDate(activeEventDate)}
                          </p>
                        </div>
                        <BrainCircuit className="h-5 w-5 text-amber-100" />
                      </div>

                      <div className="mt-4 rounded-[24px] border border-white/10 bg-white/[0.04] px-4 py-4">
                        <p className="text-sm leading-7 text-slate-300/80">
                          No mapped events were found for this exact date under the current category filter.
                        </p>
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        setActiveEvent(null)
                        setHoveredEventDate(null)
                        setLockedEventDate(null)
                      }}
                      className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-200 transition hover:bg-white/10"
                    >
                      {lockedEventDate ? 'Unlock date' : 'Back to market overview'}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </motion.div>
                ) : activeDateEvents.length > 0 ? (
                  <motion.div
                    key={`cluster-${activeEventDate}`}
                    initial={{ opacity: 0, y: 18, filter: 'blur(8px)' }}
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                    exit={{ opacity: 0, y: -12, filter: 'blur(8px)' }}
                    transition={{ duration: 0.3, ease: 'easeOut' }}
                    className="space-y-5"
                  >
                    <div className="rounded-[28px] border border-white/10 bg-slate-950/50 p-5">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="text-[11px] uppercase tracking-[0.28em] text-slate-400">
                            Event cluster
                          </p>
                          <p className="mt-3 font-display text-2xl font-semibold tracking-[-0.04em] text-white">
                            {activeEventDate ? formatDate(activeEventDate) : 'Current hover'}
                          </p>
                        </div>
                        <BrainCircuit className="h-5 w-5 text-amber-100" />
                      </div>

                      <div className="mt-4 flex flex-wrap gap-2">
                        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-[11px] uppercase tracking-[0.24em] text-slate-300/78">
                          {activeDateEvents.length} event{activeDateEvents.length === 1 ? '' : 's'}
                        </span>
                        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-[11px] uppercase tracking-[0.24em] text-slate-300/78">
                          {activeCategory === 'All' ? 'All categories' : categoryConfig[activeCategory].label}
                        </span>
                        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-[11px] uppercase tracking-[0.24em] text-slate-300/78">
                          {lockedEventDate ? 'Date locked' : 'Hover preview'}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-[28px] border border-white/10 bg-gradient-to-br from-amber-300/12 via-slate-950/30 to-emerald-300/10 p-4">
                      <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.28em] text-slate-300/70">
                        <Sparkles className="h-4 w-4 text-amber-100" />
                        All events at this position
                      </div>

                      <div className="mt-4 space-y-3">
                        {activeDateEvents.map((event) => {
                          const isFocused = activeEvent?.id === event.id

                          return (
                            <button
                              key={event.id}
                              onMouseEnter={() => setActiveEvent(event)}
                              onFocus={() => setActiveEvent(event)}
                              onClick={() => setActiveEvent(event)}
                              className={`w-full rounded-[22px] border p-4 text-left transition ${
                                isFocused
                                  ? 'border-amber-200/40 bg-white/[0.06]'
                                  : 'border-white/10 bg-slate-950/45 hover:bg-white/[0.04]'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <p className="text-sm font-semibold leading-6 text-white">{event.title}</p>
                                <span
                                  className={`rounded-full border px-3 py-1 text-[10px] uppercase tracking-[0.24em] ${sentimentChipMap[event.sentiment]}`}
                                >
                                  {sentimentLabelMap[event.sentiment]}
                                </span>
                              </div>
                              <p className="mt-3 text-sm leading-6 text-slate-300/78">{event.summary}</p>
                              <div className="mt-3 flex flex-wrap gap-2">
                                {event.tags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[10px] uppercase tracking-[0.22em] text-slate-300/70"
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        setActiveEvent(null)
                        setHoveredEventDate(null)
                        setLockedEventDate(null)
                      }}
                      className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-200 transition hover:bg-white/10"
                    >
                      {lockedEventDate ? 'Unlock date' : 'Back to market overview'}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </motion.div>
                ) : activeEvent ? (
                  <motion.div
                    key={activeEvent.id}
                    initial={{ opacity: 0, y: 18, filter: 'blur(8px)' }}
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                    exit={{ opacity: 0, y: -12, filter: 'blur(8px)' }}
                    transition={{ duration: 0.3, ease: 'easeOut' }}
                    className="space-y-5"
                  >
                    <div className="rounded-[28px] border border-white/10 bg-slate-950/50 p-5">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="text-[11px] uppercase tracking-[0.28em] text-slate-400">
                            Active event
                          </p>
                          <p className="mt-3 font-display text-2xl font-semibold tracking-[-0.04em] text-white">
                            {activeEvent.title}
                          </p>
                        </div>
                        <BrainCircuit className="h-5 w-5 text-amber-100" />
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-[11px] uppercase tracking-[0.24em] text-slate-300/78">
                          {formatDate(activeEvent.date)}
                        </span>
                        <span className={`rounded-full border px-3 py-2 text-[11px] uppercase tracking-[0.24em] ${sentimentChipMap[activeEvent.sentiment]}`}>
                          {sentimentLabelMap[activeEvent.sentiment]}
                        </span>
                      </div>

                      <p className="mt-5 text-sm leading-7 text-slate-100/88">
                        {activeEvent.summary}
                      </p>
                    </div>

                    <div className="rounded-[28px] border border-white/10 bg-gradient-to-br from-amber-300/12 via-slate-950/30 to-emerald-300/10 p-5">
                      <div className="flex items-center justify-between">
                        <p className="text-[11px] uppercase tracking-[0.28em] text-slate-400">
                          AI read-through
                        </p>
                        {activeEvent.sentiment === 'positive' ? (
                          <TrendingUp className="h-4 w-4 text-emerald-300" />
                        ) : activeEvent.sentiment === 'negative' ? (
                          <TrendingDown className="h-4 w-4 text-rose-300" />
                        ) : (
                          <Sparkles className="h-4 w-4 text-amber-100" />
                        )}
                      </div>
                      <p className="mt-4 text-sm leading-7 text-slate-100/90">
                        {activeEvent.sentiment === 'positive'
                          ? 'This pulse strengthened the bullish narrative and helped traders justify paying up for momentum continuation.'
                          : activeEvent.sentiment === 'negative'
                            ? 'This pulse introduced a fear pocket and explains why buyers briefly stepped back despite the broader uptrend.'
                            : 'This pulse balanced optimism with caution, keeping the trend intact while raising sensitivity to the next headline.'}
                      </p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        {activeEvent.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] uppercase tracking-[0.22em] text-slate-300/72"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        setActiveEvent(null)
                        setHoveredEventDate(null)
                        setLockedEventDate(null)
                      }}
                      className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-200 transition hover:bg-white/10"
                    >
                      Back to market overview
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </motion.div>
                ) : (
                  <motion.div
                    key="overview"
                    initial={{ opacity: 0, y: 18, filter: 'blur(8px)' }}
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                    exit={{ opacity: 0, y: -12, filter: 'blur(8px)' }}
                    transition={{ duration: 0.3, ease: 'easeOut' }}
                    className="space-y-5"
                  >
                    <div className="rounded-[28px] border border-white/10 bg-slate-950/50 p-5">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="text-[11px] uppercase tracking-[0.28em] text-slate-400">
                            Sentiment Thermometer
                          </p>
                          <p className="mt-3 max-w-[15rem] text-sm leading-7 text-slate-300/72">
                            No event selected. The co-pilot falls back to the broader regime view.
                          </p>
                        </div>
                        <BrainCircuit className="h-5 w-5 text-amber-100" />
                      </div>

                      <div className="relative mt-8 flex justify-center">
                        <div className="relative h-44 w-80 overflow-hidden">
                          <div
                            className="absolute inset-x-0 bottom-0 h-80 rounded-full p-4"
                            style={{
                              background:
                                'conic-gradient(from 180deg at 50% 100%, #52d3a7 0deg 132deg, #d1ad74 132deg 156deg, rgba(71, 85, 105, 0.28) 156deg 180deg, transparent 180deg 360deg)',
                            }}
                          >
                            <div className="h-full w-full rounded-full bg-[#09111f]" />
                          </div>
                            <div className="absolute inset-x-10 bottom-10 rounded-[28px] border border-white/10 bg-slate-950/75 px-5 py-4 text-center backdrop-blur-xl">
                              <p className="text-[11px] uppercase tracking-[0.28em] text-slate-400">
                                Bullish skew
                              </p>
                              <p className="mt-2 font-display text-4xl font-semibold tracking-[-0.05em] text-white">
                                {currentDataset.sentimentScore}
                              </p>
                              <p className="mt-2 text-sm text-emerald-300">
                                {currentDataset.name} default regime
                              </p>
                            </div>
                          </div>
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-3">
                        <div className="rounded-[22px] border border-white/10 bg-white/[0.04] px-4 py-4">
                          <p className="text-[11px] uppercase tracking-[0.26em] text-slate-400">
                            7-day tilt
                          </p>
                          <p className="mt-2 text-lg font-semibold text-emerald-300">{regimeLabel}</p>
                          <p className="mt-1 text-sm text-slate-300/72">
                            Confidence {Math.max(currentDataset.sentimentScore - 4, 52)}%
                          </p>
                        </div>
                        <div className="rounded-[22px] border border-white/10 bg-white/[0.04] px-4 py-4">
                          <p className="text-[11px] uppercase tracking-[0.26em] text-slate-400">
                            Crowding risk
                          </p>
                          <p className="mt-2 text-lg font-semibold text-amber-100">
                            {Math.max(100 - currentDataset.sentimentScore, 18)}%
                          </p>
                          <p className="mt-1 text-sm text-slate-300/72">
                            Heat rises when the tape outruns fresh catalysts.
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 rounded-[24px] border border-white/10 bg-white/[0.04] px-4 py-4">
                        <p className="text-[11px] uppercase tracking-[0.28em] text-slate-400">
                          Key topics
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {leadingTags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full border border-white/10 bg-slate-950/70 px-3 py-2 text-[10px] uppercase tracking-[0.24em] text-slate-200/82"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-[28px] border border-white/10 bg-gradient-to-br from-amber-300/12 via-slate-950/35 to-emerald-300/10 p-5">
                      <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.28em] text-slate-300/70">
                        <Sparkles className="h-4 w-4 text-amber-100" />
                        Co-pilot summary
                      </div>
                      <p className="mt-4 text-sm leading-7 text-slate-100/90">
                        {currentDataset.overview}
                      </p>
                      <div className="mt-5 grid grid-cols-2 gap-3">
                        <div className="rounded-[22px] border border-white/10 bg-slate-950/55 px-4 py-4">
                          <p className="text-[11px] uppercase tracking-[0.26em] text-slate-400">
                            T+1 bias
                          </p>
                          <p className="mt-2 text-lg font-semibold text-emerald-300">
                            {currentDataset.sentimentScore >= 60 ? 'Leaning up' : 'Mixed'}
                          </p>
                          <p className="mt-1 text-sm text-slate-300/72">
                            {Math.max(currentDataset.sentimentScore - 8, 50)}% confidence
                          </p>
                        </div>
                        <div className="rounded-[22px] border border-white/10 bg-slate-950/55 px-4 py-4">
                          <p className="text-[11px] uppercase tracking-[0.26em] text-slate-400">
                            T+7 bias
                          </p>
                          <p className="mt-2 text-lg font-semibold text-amber-100">
                            {currentDataset.sentimentScore >= 70 ? 'Trend intact' : 'Watch closely'}
                          </p>
                          <p className="mt-1 text-sm text-slate-300/72">
                            Supported by {allNewsEvents.length} mapped catalysts
                          </p>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </motion.aside>
        ) : null}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}

export default App
