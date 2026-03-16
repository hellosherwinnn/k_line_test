export type LlmApiStyle = 'openai-compatible' | 'anthropic'

export type LlmProviderId =
  | 'gemini'
  | 'openai'
  | 'anthropic'
  | 'deepseek'
  | 'openrouter'
  | 'groq'
  | 'xai'
  | 'together'
  | 'fireworks'
  | 'minimax-cn'
  | 'minimax-global'

export type LlmProviderPreset = {
  id: LlmProviderId
  label: string
  family: string
  region: string
  description: string
  apiStyle: LlmApiStyle
  defaultModel: string
  defaultBaseUrl: string
  docsUrl: string
}

export type LlmUserConfig = {
  providerId: LlmProviderId
  apiStyle: LlmApiStyle
  model: string
  baseUrl: string
  apiKey: string
  rememberKey: boolean
}

export const LLM_SETTINGS_STORAGE_KEY = 'marketpulse.llm-settings.v1'

export const llmProviderPresets: LlmProviderPreset[] = [
  {
    id: 'gemini',
    label: 'Gemini',
    family: 'Google',
    region: 'Global',
    description: 'Fast setup, strong price-performance, and an official OpenAI-compatible gateway.',
    apiStyle: 'openai-compatible',
    defaultModel: 'gemini-2.5-flash',
    defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    docsUrl: 'https://ai.google.dev/gemini-api/docs/openai',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    family: 'OpenAI',
    region: 'Global',
    description: 'Broad ecosystem support and strong general-purpose reasoning models.',
    apiStyle: 'openai-compatible',
    defaultModel: 'gpt-4.1-mini',
    defaultBaseUrl: 'https://api.openai.com/v1',
    docsUrl: 'https://platform.openai.com/docs/api-reference/chat/create-chat-completion',
  },
  {
    id: 'anthropic',
    label: 'Claude',
    family: 'Anthropic',
    region: 'Global',
    description: 'Excellent long-form analysis and investor-facing writing quality.',
    apiStyle: 'anthropic',
    defaultModel: 'claude-sonnet-4-20250514',
    defaultBaseUrl: 'https://api.anthropic.com',
    docsUrl: 'https://docs.anthropic.com/en/api/messages',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    family: 'DeepSeek',
    region: 'Global',
    description: 'Popular low-cost option for coding and reasoning via OpenAI-style APIs.',
    apiStyle: 'openai-compatible',
    defaultModel: 'deepseek-chat',
    defaultBaseUrl: 'https://api.deepseek.com/v1',
    docsUrl: 'https://platform.deepseek.com/',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    family: 'OpenRouter',
    region: 'Global',
    description: 'Useful when users want one key to route across many model vendors.',
    apiStyle: 'openai-compatible',
    defaultModel: 'openai/gpt-4.1-mini',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    docsUrl: 'https://openrouter.ai/docs/api-reference/overview',
  },
  {
    id: 'groq',
    label: 'Groq',
    family: 'Groq',
    region: 'Global',
    description: 'Very fast inference and an OpenAI-compatible developer experience.',
    apiStyle: 'openai-compatible',
    defaultModel: 'llama-3.3-70b-versatile',
    defaultBaseUrl: 'https://api.groq.com/openai/v1',
    docsUrl: 'https://console.groq.com/docs/openai',
  },
  {
    id: 'xai',
    label: 'xAI',
    family: 'xAI',
    region: 'Global',
    description: 'Good fit if users already work inside the Grok/xAI ecosystem.',
    apiStyle: 'openai-compatible',
    defaultModel: 'grok-3-mini',
    defaultBaseUrl: 'https://api.x.ai/v1',
    docsUrl: 'https://docs.x.ai/docs/api-reference',
  },
  {
    id: 'together',
    label: 'Together AI',
    family: 'Together',
    region: 'Global',
    description: 'Wide open-model selection with OpenAI-compatible chat endpoints.',
    apiStyle: 'openai-compatible',
    defaultModel: 'meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo',
    defaultBaseUrl: 'https://api.together.xyz/v1',
    docsUrl: 'https://docs.together.ai/reference/chat-completions-1',
  },
  {
    id: 'fireworks',
    label: 'Fireworks',
    family: 'Fireworks',
    region: 'Global',
    description: 'Strong serving layer for open models with OpenAI-style integration.',
    apiStyle: 'openai-compatible',
    defaultModel: 'accounts/fireworks/models/llama-v3p1-70b-instruct',
    defaultBaseUrl: 'https://api.fireworks.ai/inference/v1',
    docsUrl: 'https://fireworks.ai/docs/api-reference/post-chatcompletions',
  },
  {
    id: 'minimax-cn',
    label: 'MiniMax CN',
    family: 'MiniMax',
    region: 'China Mainland',
    description: 'Mainland-facing endpoint, useful for domestic deployment and pricing.',
    apiStyle: 'openai-compatible',
    defaultModel: 'MiniMax-M2.5',
    defaultBaseUrl: 'https://api.minimaxi.com/v1',
    docsUrl: 'https://platform.minimaxi.com/docs/api-reference/api-overview',
  },
  {
    id: 'minimax-global',
    label: 'MiniMax Global',
    family: 'MiniMax',
    region: 'Global',
    description: 'Overseas MiniMax endpoint for users outside mainland routing paths.',
    apiStyle: 'openai-compatible',
    defaultModel: 'MiniMax-M2.5',
    defaultBaseUrl: 'https://api.minimax.io/v1',
    docsUrl: 'https://platform.minimaxi.com/docs/coding-plan/mini-agent',
  },
]

export function getLlmPreset(providerId: LlmProviderId) {
  return llmProviderPresets.find((preset) => preset.id === providerId) ?? llmProviderPresets[0]
}

export function createLlmConfig(providerId: LlmProviderId = 'gemini'): LlmUserConfig {
  const preset = getLlmPreset(providerId)

  return {
    providerId: preset.id,
    apiStyle: preset.apiStyle,
    model: preset.defaultModel,
    baseUrl: preset.defaultBaseUrl,
    apiKey: '',
    rememberKey: false,
  }
}

