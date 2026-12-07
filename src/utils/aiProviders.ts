import { AiProviderId } from '../types/ai';
import { AI_PROVIDERS } from './aiSettings';

export interface ProviderConversationMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface CallAiProviderOptions {
  provider: AiProviderId;
  apiKey: string;
  model: string;
  systemPrompt: string;
  messages: ProviderConversationMessage[];
  maxTokens?: number;
  expectJson?: boolean;
  fetchFn?: typeof fetch;
  signal?: AbortSignal;
  onModelResolved?: (resolvedModel: string) => void;
}

export interface AvailableModelOption {
  id: string;
  label: string;
}

export class AiProviderError extends Error {
  status?: number;
  provider: AiProviderId;

  constructor(provider: AiProviderId, message: string, status?: number) {
    super(message);
    this.name = 'AiProviderError';
    this.provider = provider;
    this.status = status;
  }
}

export function normalizeProviderModelId(
  provider: AiProviderId,
  model: string
): string {
  const trimmed = model.trim();
  if (!trimmed) return AI_PROVIDERS[provider].defaultModel;
  if (provider === 'gemini') {
    return trimmed.replace(/^models\//i, '');
  }
  return trimmed;
}

function formatProviderHttpError(
  provider: AiProviderId,
  status: number,
  rawDetail: string,
  model: string
): string {
  const providerName = AI_PROVIDERS[provider].shortName;
  const cleanDetail = rawDetail.trim();
  if (status === 401 || status === 403) {
    return `Clé API ${providerName} invalide ou non autorisée (${status}). Vérifiez votre clé dans les Paramètres.`;
  }
  if (status === 404) {
    return cleanDetail
      ? `Modèle « ${model} » introuvable sur ${providerName} (${cleanDetail}). Vérifiez ou actualisez la liste des modèles dans les Paramètres.`
      : `Modèle « ${model} » introuvable sur ${providerName}. Vérifiez le nom du modèle dans les Paramètres.`;
  }
  if (status === 429) {
    return `Limite de requêtes ou quota dépassé sur ${providerName}. Réessayez dans quelques instants.`;
  }
  return cleanDetail
    ? `Erreur ${providerName} (${status}) : ${cleanDetail}`
    : `Erreur ${providerName} (${status}).`;
}

async function parseErrorDetail(res: Response): Promise<string> {
  try {
    const text = await res.text();
    if (!text) return '';
    try {
      const parsed = JSON.parse(text) as {
        error?: { message?: string } | string;
        message?: string;
      };
      if (typeof parsed.error === 'string') return parsed.error;
      if (parsed.error && typeof parsed.error.message === 'string') {
        return parsed.error.message;
      }
      if (typeof parsed.message === 'string') return parsed.message;
    } catch {
      return text.slice(0, 240);
    }
    return text.slice(0, 240);
  } catch {
    return '';
  }
}

export function buildProviderRequest(options: CallAiProviderOptions): {
  url: string;
  init: RequestInit;
} {
  const {
    provider,
    apiKey,
    model,
    systemPrompt,
    messages,
    maxTokens = 6144,
    expectJson = true,
    signal,
  } = options;
  const trimmedKey = apiKey.trim();
  const cleanModel = normalizeProviderModelId(provider, model);

  if (provider === 'claude') {
    return {
      url: 'https://api.anthropic.com/v1/messages',
      init: {
        method: 'POST',
        signal,
        headers: {
          'content-type': 'application/json',
          'x-api-key': trimmedKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: cleanModel,
          max_tokens: maxTokens,
          temperature: 0.6,
          system: systemPrompt,
          messages: messages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      },
    };
  }

  if (provider === 'gemini') {
    const generationConfig: Record<string, unknown> = {
      temperature: 0.65,
      maxOutputTokens: maxTokens,
    };
    if (expectJson) {
      generationConfig.responseMimeType = 'application/json';
    }
    return {
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        cleanModel
      )}:generateContent`,
      init: {
        method: 'POST',
        signal,
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': trimmedKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemPrompt }],
          },
          contents: messages.map((m) => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: m.content }],
          })),
          generationConfig,
        }),
      },
    };
  }

  const referer =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://atelier-trame.local';

  return {
    url: 'https://openrouter.ai/api/v1/chat/completions',
    init: {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${trimmedKey}`,
        'HTTP-Referer': referer,
        'X-Title': 'Atelier Trame',
      },
      body: JSON.stringify({
        model: cleanModel,
        temperature: 0.65,
        max_tokens: maxTokens,
        messages: [
          { role: 'system', content: systemPrompt },
          ...messages.map((m) => ({ role: m.role, content: m.content })),
        ],
      }),
    },
  };
}

export function extractTextFromProviderResponse(
  provider: AiProviderId,
  data: unknown
): string {
  if (!data || typeof data !== 'object') return '';

  if (provider === 'claude') {
    const payload = data as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const parts = Array.isArray(payload.content)
      ? payload.content
          .filter((c) => c.type === 'text' && typeof c.text === 'string')
          .map((c) => c.text ?? '')
      : [];
    return parts.join('\n').trim();
  }

  if (provider === 'gemini') {
    const payload = data as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const parts = payload.candidates?.[0]?.content?.parts ?? [];
    return parts
      .map((p) => (typeof p.text === 'string' ? p.text : ''))
      .join('\n')
      .trim();
  }

  const payload = data as {
    choices?: Array<{
      message?: { content?: string | Array<{ text?: string }> };
    }>;
  };
  const msgContent = payload.choices?.[0]?.message?.content;
  if (typeof msgContent === 'string') return msgContent.trim();
  if (Array.isArray(msgContent)) {
    return msgContent
      .map((item) => (typeof item.text === 'string' ? item.text : ''))
      .join('\n')
      .trim();
  }
  return '';
}

export async function fetchAvailableModels(
  provider: AiProviderId,
  apiKey: string,
  fetchFn: typeof fetch = fetch
): Promise<AvailableModelOption[]> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey && provider !== 'openrouter') {
    return [];
  }

  if (provider === 'gemini') {
    const res = await fetchFn(
      'https://generativelanguage.googleapis.com/v1beta/models?pageSize=100',
      {
        method: 'GET',
        headers: {
          'x-goog-api-key': trimmedKey,
        },
      }
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      models?: Array<{
        name?: string;
        displayName?: string;
        supportedGenerationMethods?: string[];
      }>;
    };
    const list = (json.models ?? [])
      .filter((m) => {
        const name = (m.name ?? '').toLowerCase();
        const methods = m.supportedGenerationMethods ?? [];
        const supportsGen = methods.includes('generateContent');
        const isTextGemini =
          name.includes('gemini') &&
          !name.includes('embedding') &&
          !name.includes('tts') &&
          !name.includes('image') &&
          !name.includes('robotics');
        return supportsGen && isTextGemini;
      })
      .map((m) => {
        const id = (m.name ?? '').replace(/^models\//i, '');
        return {
          id,
          label: m.displayName ? `${m.displayName} (${id})` : id,
        };
      });

    // Prioritize Gemini 4 Hydrogen/Neon, 3.5 Flash Lite, and Flash Latest
    list.sort((a, b) => {
      const score = (id: string) => {
        if (id === 'gemini-4-hydrogen') return 0;
        if (id === 'gemini-4-neon') return 1;
        if (id === 'gemini-3.5-flash-lite') return 2;
        if (id === 'gemini-flash-latest') return 3;
        if (id.startsWith('gemini-4-')) return 4;
        if (id.includes('flash') && !id.includes('2.5')) return 5;
        if (id.includes('2.5')) return 9;
        return 6;
      };
      const diff = score(a.id) - score(b.id);
      return diff !== 0 ? diff : b.id.localeCompare(a.id);
    });
    return list;
  }

  if (provider === 'claude') {
    const res = await fetchFn('https://api.anthropic.com/v1/models', {
      method: 'GET',
      headers: {
        'x-api-key': trimmedKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: Array<{ id?: string; display_name?: string }>;
    };
    return (json.data ?? [])
      .filter((m): m is { id: string; display_name?: string } => Boolean(m.id))
      .map((m) => ({
        id: m.id,
        label: m.display_name ? `${m.display_name} (${m.id})` : m.id,
      }));
  }

  const res = await fetchFn('https://openrouter.ai/api/v1/models', {
    method: 'GET',
    headers: trimmedKey ? { Authorization: `Bearer ${trimmedKey}` } : {},
  });
  if (!res.ok) return [];
  const json = (await res.json()) as {
    data?: Array<{ id?: string; name?: string }>;
  };
  return (json.data ?? [])
    .filter((m): m is { id: string; name?: string } => Boolean(m.id))
    .slice(0, 40)
    .map((m) => ({
      id: m.id,
      label: m.name ? `${m.name} (${m.id})` : m.id,
    }));
}

async function resolveWorkingGeminiCandidates(
  failedModel: string,
  apiKey: string,
  fetchFn: typeof fetch
): Promise<string[]> {
  const preferredFallbacks = [
    'gemini-4-hydrogen',
    'gemini-3.5-flash-lite',
    'gemini-flash-latest',
  ];
  const seen = new Set<string>([failedModel]);
  const candidates: string[] = [];

  try {
    const available = await fetchAvailableModels('gemini', apiKey, fetchFn);
    for (const item of available) {
      if (!seen.has(item.id) && !item.id.includes('2.5')) {
        seen.add(item.id);
        candidates.push(item.id);
      }
    }
  } catch {
    // Continue with known safe defaults if list endpoint fails
  }

  for (const fallback of preferredFallbacks) {
    if (!seen.has(fallback)) {
      seen.add(fallback);
      candidates.push(fallback);
    }
  }

  return candidates.slice(0, 3);
}

export async function callAiProvider(
  options: CallAiProviderOptions
): Promise<string> {
  const { provider, apiKey, model, fetchFn = fetch, onModelResolved } = options;
  if (!apiKey.trim()) {
    throw new AiProviderError(
      provider,
      `Aucune clé API configurée pour ${AI_PROVIDERS[provider].shortName}. Ajoutez votre clé dans les Paramètres.`
    );
  }

  const cleanModel = normalizeProviderModelId(provider, model);
  const { url, init } = buildProviderRequest({ ...options, model: cleanModel });
  let res: Response;
  try {
    res = await fetchFn(url, init);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new AiProviderError(provider, 'Requête annulée.');
    }
    throw new AiProviderError(
      provider,
      `Impossible de joindre ${AI_PROVIDERS[provider].shortName}. Vérifiez votre connexion internet.`
    );
  }

  // If Gemini model returned 404 (e.g. deprecated model id), auto-discover a working model
  if (!res.ok && res.status === 404 && provider === 'gemini') {
    const fallbackModels = await resolveWorkingGeminiCandidates(
      cleanModel,
      apiKey,
      fetchFn
    );
    for (const fallbackModel of fallbackModels) {
      const retryReq = buildProviderRequest({
        ...options,
        model: fallbackModel,
      });
      const retryRes = await fetchFn(retryReq.url, retryReq.init);
      if (retryRes.ok) {
        onModelResolved?.(fallbackModel);
        const retryData = (await retryRes.json()) as unknown;
        const retryText = extractTextFromProviderResponse(provider, retryData);
        if (retryText) return retryText;
      }
    }
  }

  if (!res.ok) {
    const detail = await parseErrorDetail(res);
    throw new AiProviderError(
      provider,
      formatProviderHttpError(provider, res.status, detail, cleanModel),
      res.status
    );
  }

  const data = (await res.json()) as unknown;
  const text = extractTextFromProviderResponse(provider, data);
  if (!text) {
    throw new AiProviderError(
      provider,
      `${AI_PROVIDERS[provider].shortName} a renvoyé une réponse vide.`
    );
  }
  return text;
}

export async function testAiConnection(
  provider: AiProviderId,
  apiKey: string,
  model: string,
  fetchFn: typeof fetch = fetch,
  onModelResolved?: (resolvedModel: string) => void
): Promise<string> {
  const cleanModel = normalizeProviderModelId(provider, model);
  let resolved = cleanModel;
  await callAiProvider({
    provider,
    apiKey,
    model: cleanModel,
    systemPrompt: 'Reply strictly with OK.',
    messages: [{ role: 'user', content: 'OK' }],
    maxTokens: 24,
    expectJson: false,
    fetchFn,
    onModelResolved: (nextModel) => {
      resolved = nextModel;
      onModelResolved?.(nextModel);
    },
  });
  return resolved;
}
