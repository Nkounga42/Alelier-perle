import { AiProviderId, AiProviderMeta, AiSettings } from '../types/ai';

export const AI_SETTINGS_STORAGE_KEY = 'atelier-trame-ai-settings-v1';

export const AI_PROVIDERS: Record<AiProviderId, AiProviderMeta> = {
  claude: {
    id: 'claude',
    name: 'Claude (Anthropic)',
    shortName: 'Claude',
    description: 'Modèles Anthropic Claude pour des motifs structurés et des conseils créatifs précis.',
    keyPlaceholder: 'sk-ant-api03-...',
    docsHint: 'Obtenez une clé sur console.anthropic.com',
    docsUrl: 'https://console.anthropic.com/settings/keys',
    defaultModel: 'claude-sonnet-4-5',
    suggestedModels: [
      { id: 'claude-sonnet-4-5', label: 'Claude Sonnet 4.5 (Recommandé)' },
      { id: 'claude-3-7-sonnet-latest', label: 'Claude 3.7 Sonnet' },
      { id: 'claude-3-5-haiku-latest', label: 'Claude 3.5 Haiku (Rapide)' },
    ],
  },
  gemini: {
    id: 'gemini',
    name: 'Google Gemini',
    shortName: 'Gemini',
    description: 'Modèles Google Gemini rapides avec sortie JSON structurée native.',
    keyPlaceholder: 'AIzaSy...',
    docsHint: 'Obtenez une clé sur aistudio.google.com',
    docsUrl: 'https://aistudio.google.com/apikey',
    defaultModel: 'gemini-4-hydrogen',
    suggestedModels: [
      { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Défaut)' },
      { id: 'gemini-4-neon', label: 'Gemini 4 Neon' },
      { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon (Payant)' },
      { id: 'gemini-4-argon', label: 'Gemini 4 Argon (Payant)' },
      { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite' },
      { id: 'gemini-flash-latest', label: 'Gemini Flash Latest' },
    ],
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter',
    shortName: 'OpenRouter',
    description: 'Accès unifié à Claude, Gemini, GPT et modèles open-source avec une seule clé.',
    keyPlaceholder: 'sk-or-v1-...',
    docsHint: 'Obtenez une clé sur openrouter.ai/keys',
    docsUrl: 'https://openrouter.ai/keys',
    defaultModel: 'anthropic/claude-sonnet-4',
    suggestedModels: [
      { id: 'anthropic/claude-sonnet-4', label: 'anthropic/claude-sonnet-4 (Recommandé)' },
      { id: 'google/gemini-2.5-flash', label: 'google/gemini-2.5-flash' },
      { id: 'openai/gpt-4o-mini', label: 'openai/gpt-4o-mini' },
    ],
  },
};

export const AI_PROVIDER_ORDER: AiProviderId[] = ['claude', 'gemini', 'openrouter'];

export function createDefaultAiSettings(): AiSettings {
  return {
    activeProvider: 'gemini',
    keys: {
      claude: '',
      gemini: '',
      openrouter: '',
    },
    models: {
      claude: AI_PROVIDERS.claude.defaultModel,
      gemini: AI_PROVIDERS.gemini.defaultModel,
      openrouter: AI_PROVIDERS.openrouter.defaultModel,
    },
  };
}

export function normalizeAiSettings(raw: unknown): AiSettings {
  const defaults = createDefaultAiSettings();
  if (!raw || typeof raw !== 'object') return defaults;
  const candidate = raw as Partial<AiSettings>;

  const activeProvider: AiProviderId =
    candidate.activeProvider === 'claude' ||
    candidate.activeProvider === 'gemini' ||
    candidate.activeProvider === 'openrouter'
      ? candidate.activeProvider
      : defaults.activeProvider;

  const keys: Record<AiProviderId, string> = {
    claude: typeof candidate.keys?.claude === 'string' ? candidate.keys.claude.trim() : '',
    gemini: typeof candidate.keys?.gemini === 'string' ? candidate.keys.gemini.trim() : '',
    openrouter:
      typeof candidate.keys?.openrouter === 'string'
        ? candidate.keys.openrouter.trim()
        : '',
  };

  const rawGeminiModel =
    typeof candidate.models?.gemini === 'string'
      ? candidate.models.gemini.trim()
      : '';
  const migratedGeminiModel =
    !rawGeminiModel ||
    rawGeminiModel === 'gemini-2.5-flash' ||
    rawGeminiModel === 'gemini-2.5-pro'
      ? defaults.models.gemini
      : rawGeminiModel;

  const models: Record<AiProviderId, string> = {
    claude:
      typeof candidate.models?.claude === 'string' && candidate.models.claude.trim()
        ? candidate.models.claude.trim()
        : defaults.models.claude,
    gemini: migratedGeminiModel,
    openrouter:
      typeof candidate.models?.openrouter === 'string' && candidate.models.openrouter.trim()
        ? candidate.models.openrouter.trim()
        : defaults.models.openrouter,
  };

  return { activeProvider, keys, models };
}

export function loadAiSettings(): AiSettings {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createDefaultAiSettings();
  }
  try {
    const raw = window.localStorage.getItem(AI_SETTINGS_STORAGE_KEY);
    if (!raw) return createDefaultAiSettings();
    return normalizeAiSettings(JSON.parse(raw));
  } catch {
    return createDefaultAiSettings();
  }
}

export function saveAiSettings(settings: AiSettings): AiSettings {
  const normalized = normalizeAiSettings(settings);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(
        AI_SETTINGS_STORAGE_KEY,
        JSON.stringify(normalized)
      );
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }
  return normalized;
}

export function getActiveApiKey(settings: AiSettings): string {
  return (settings.keys[settings.activeProvider] ?? '').trim();
}

export function getActiveModel(settings: AiSettings): string {
  const custom = (settings.models[settings.activeProvider] ?? '').trim();
  return custom || AI_PROVIDERS[settings.activeProvider].defaultModel;
}

export function hasAnyConfiguredApiKey(settings: AiSettings): boolean {
  return AI_PROVIDER_ORDER.some((id) => settings.keys[id].trim().length > 0);
}

export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (!trimmed) return 'Non configurée';
  if (trimmed.length <= 10) return '••••••';
  return `${trimmed.slice(0, 6)}••••${trimmed.slice(-4)}`;
}
