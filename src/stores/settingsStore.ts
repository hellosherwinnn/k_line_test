import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { createLlmConfig, getLlmPreset, type LlmProviderId, type LlmUserConfig } from '../llmConfig'

export type MarketPulseSettingsState = {
  polygonApiKey: string
  rememberPolygonKey: boolean
  llmConfig: LlmUserConfig
  setPolygonApiKey: (polygonApiKey: string) => void
  setRememberPolygonKey: (rememberPolygonKey: boolean) => void
  setLlmConfig: (llmConfig: LlmUserConfig) => void
  setLlmProvider: (providerId: LlmProviderId) => void
  setRememberKey: (rememberKey: boolean) => void
  resetSettings: () => void
}

const initialLlmConfig = createLlmConfig('gemini')

export const useSettingsStore = create<MarketPulseSettingsState>()(
  persist(
    (set) => ({
      polygonApiKey: '',
      rememberPolygonKey: false,
      llmConfig: initialLlmConfig,
      setPolygonApiKey: (polygonApiKey) => set({ polygonApiKey }),
      setRememberPolygonKey: (rememberPolygonKey) => set({ rememberPolygonKey }),
      setLlmConfig: (llmConfig) => set({ llmConfig }),
      setLlmProvider: (providerId) =>
        set((state) => {
          const preset = getLlmPreset(providerId)

          return {
            llmConfig: {
              ...state.llmConfig,
              providerId: preset.id,
              apiStyle: preset.apiStyle,
              model: preset.defaultModel,
              baseUrl: preset.defaultBaseUrl,
              apiKey: '',
            },
          }
        }),
      setRememberKey: (rememberKey) =>
        set((state) => ({
          llmConfig: {
            ...state.llmConfig,
            rememberKey,
          },
        })),
      resetSettings: () =>
        set({
          polygonApiKey: '',
          rememberPolygonKey: false,
          llmConfig: initialLlmConfig,
        }),
    }),
    {
      name: 'marketpulse-settings',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        polygonApiKey: state.rememberPolygonKey ? state.polygonApiKey : '',
        rememberPolygonKey: state.rememberPolygonKey,
        llmConfig: {
          ...state.llmConfig,
          apiKey: state.llmConfig.rememberKey ? state.llmConfig.apiKey : '',
        },
      }),
    },
  ),
)
