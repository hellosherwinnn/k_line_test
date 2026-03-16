import { createAnthropic } from '@ai-sdk/anthropic'
import { createOpenAI } from '@ai-sdk/openai'
import { generateText, streamText } from 'ai'
import { createLlmConfig, type LlmUserConfig } from '../llmConfig'
import type { NewsEvent, SymbolKey } from '../mockData'

type AnalyzeRangeInput = {
  symbol: SymbolKey
  startDate: string
  endDate: string
  priceChangePercent: number
  news: NewsEvent[]
}

type AnalyzeRangeRequest = AnalyzeRangeInput & {
  llmConfig?: LlmUserConfig
}

type RuntimeEnv = Record<string, string | undefined>

function readServerEnv(key: string) {
  const env = (globalThis as { process?: { env?: RuntimeEnv } }).process?.env
  return env?.[key]
}

function buildPrompt(input: AnalyzeRangeInput) {
  const newsBlock =
    input.news.length > 0
      ? input.news
          .map(
            (event, index) =>
              `${index + 1}. [${event.date}] ${event.title}\nSummary: ${event.summary}`,
          )
          .join('\n\n')
      : 'No major headlines were found in the selected range.'

  return [
    'You are a senior Wall Street quantitative analyst.',
    `The stock is ${input.symbol}.`,
    `Selected time range: ${input.startDate} to ${input.endDate}.`,
    `Price movement over the range: ${input.priceChangePercent.toFixed(2)}%.`,
    'Core news during the range:',
    newsBlock,
    'Write a concise explanation in Chinese, around 100 Chinese characters, explaining the most likely fundamental reason for the move.',
    'Do not use bullet points.',
    'Prioritize causal attribution over generic market commentary.',
  ].join('\n')
}

function createDemoSummary(input: AnalyzeRangeInput) {
  const movement = input.priceChangePercent.toFixed(1)
  const headline = input.news[0]?.title

  if (!headline) {
    return `Demo mode is active. ${input.symbol} moved ${movement}% between ${input.startDate} and ${input.endDate}, with no major preloaded headline inside the selected range, so the move looks closer to positioning, technical flow, and broader risk appetite.`
  }

  return `Demo mode is active. ${input.symbol} moved ${movement}% between ${input.startDate} and ${input.endDate}. The clearest catalyst in the selected window was "${headline}". Add your own model key in Settings for live deep attribution.`
}

function createDemoTextStream(summary: string) {
  const encoder = new TextEncoder()

  return new ReadableStream({
    async start(controller) {
      for (const token of summary) {
        controller.enqueue(encoder.encode(token))
        await new Promise((resolve) => setTimeout(resolve, 24))
      }

      controller.close()
    },
  })
}

function resolveConfig(inputConfig?: LlmUserConfig): LlmUserConfig | null {
  if (inputConfig?.apiKey?.trim()) {
    return {
      ...inputConfig,
      apiKey: inputConfig.apiKey.trim(),
      baseUrl: inputConfig.baseUrl.trim(),
      model: inputConfig.model.trim(),
    }
  }

  const fallbackApiKey = readServerEnv('GEMINI_API_KEY')
  if (!fallbackApiKey) {
    return null
  }

  const fallback = createLlmConfig('gemini')
  return {
    ...fallback,
    apiKey: fallbackApiKey,
    baseUrl: readServerEnv('GEMINI_BASE_URL') ?? fallback.baseUrl,
    model: readServerEnv('GEMINI_DEEP_MODEL') ?? fallback.model,
  }
}

function buildModel(config: LlmUserConfig) {
  if (config.apiStyle === 'anthropic') {
    const anthropic = createAnthropic({
      apiKey: config.apiKey,
      baseURL: config.baseUrl,
    })

    return anthropic(config.model)
  }

  const openai = createOpenAI({
    apiKey: config.apiKey,
    baseURL: config.baseUrl,
  })

  return openai(config.model)
}

function wrapTextStream(textStream: AsyncIterable<string>) {
  const encoder = new TextEncoder()

  return new ReadableStream({
    async start(controller) {
      for await (const token of textStream) {
        if (!token) continue
        controller.enqueue(encoder.encode(token))
      }

      controller.close()
    },
  })
}

export async function analyzeMarketRange(input: AnalyzeRangeRequest): Promise<string> {
  const config = resolveConfig(input.llmConfig)
  if (!config) {
    return createDemoSummary(input)
  }

  const result = await generateText({
    model: buildModel(config),
    prompt: buildPrompt(input),
    temperature: 0.4,
  })

  return result.text || createDemoSummary(input)
}

export async function streamMarketRangeAnalysis(input: AnalyzeRangeRequest): Promise<ReadableStream> {
  const config = resolveConfig(input.llmConfig)
  if (!config) {
    return createDemoTextStream(createDemoSummary(input))
  }

  const result = streamText({
    model: buildModel(config),
    prompt: buildPrompt(input),
    temperature: 0.4,
  })

  return wrapTextStream(result.textStream)
}
