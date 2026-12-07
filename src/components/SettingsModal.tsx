import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  RefreshCw,
  Settings,
  ShieldCheck,
  Trash2,
  X,
  AlertCircle,
} from 'lucide-react';
import { AiProviderId, AiSettings } from '../types/ai';
import {
  AI_PROVIDER_ORDER,
  AI_PROVIDERS,
  maskApiKey,
  normalizeAiSettings,
} from '../utils/aiSettings';
import {
  AvailableModelOption,
  fetchAvailableModels,
  testAiConnection,
} from '../utils/aiProviders';

interface SettingsModalProps {
  isOpen: boolean;
  settings: AiSettings;
  onSaveSettings: (next: AiSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  settings,
  onSaveSettings,
  onClose,
}) => {
  const [draft, setDraft] = useState<AiSettings>(settings);
  const [editingProvider, setEditingProvider] = useState<AiProviderId>(
    settings.activeProvider
  );
  const [showKey, setShowKey] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [liveModels, setLiveModels] = useState<
    Partial<Record<AiProviderId, AvailableModelOption[]>>
  >({});
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDraft(settings);
    setEditingProvider(settings.activeProvider);
    setShowKey(false);
    setTestResult(null);
  }, [isOpen, settings]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const keyForTab = (draft.keys[editingProvider] ?? '').trim();
    if (!keyForTab) return;
    if (liveModels[editingProvider] && liveModels[editingProvider]!.length > 0) {
      return;
    }

    let cancelled = false;
    fetchAvailableModels(editingProvider, keyForTab)
      .then((fetched) => {
        if (cancelled || fetched.length === 0) return;
        setLiveModels((prev) => ({ ...prev, [editingProvider]: fetched }));
        setDraft((prev) => {
          const cur = prev.models[editingProvider];
          if (cur && fetched.some((m) => m.id === cur)) return prev;
          return {
            ...prev,
            models: {
              ...prev.models,
              [editingProvider]: fetched[0].id,
            },
          };
        });
      })
      .catch(() => {
        // Silent background discovery; user can manually refresh/test
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, editingProvider, draft.keys, liveModels]);

  const providerMeta = AI_PROVIDERS[editingProvider];
  const currentKey = draft.keys[editingProvider] ?? '';
  const currentModel = draft.models[editingProvider] ?? providerMeta.defaultModel;
  const modelOptions: AvailableModelOption[] = (() => {
    const live = liveModels[editingProvider] ?? [];
    if (live.length === 0) return providerMeta.suggestedModels;
    const seen = new Set(providerMeta.suggestedModels.map((m) => m.id));
    return [
      ...providerMeta.suggestedModels,
      ...live.filter((m) => !seen.has(m.id)),
    ];
  })();
  const isCustomModel = !modelOptions.some((m) => m.id === currentModel);

  const handleSelectProvider = (providerId: AiProviderId) => {
    setEditingProvider(providerId);
    setDraft((prev) => ({ ...prev, activeProvider: providerId }));
    setShowKey(false);
    setTestResult(null);
  };

  const handleKeyChange = (value: string) => {
    setTestResult(null);
    setDraft((prev) => ({
      ...prev,
      keys: {
        ...prev.keys,
        [editingProvider]: value,
      },
    }));
  };

  const handleModelChange = (value: string) => {
    setTestResult(null);
    setDraft((prev) => ({
      ...prev,
      models: {
        ...prev.models,
        [editingProvider]: value,
      },
    }));
  };

  const handleRefreshModels = async () => {
    const trimmed = currentKey.trim();
    if (!trimmed && editingProvider !== 'openrouter') {
      setTestResult({
        ok: false,
        message: `Entrez d'abord une clé API ${providerMeta.shortName} pour charger ses modèles.`,
      });
      return;
    }
    setIsLoadingModels(true);
    try {
      const fetched = await fetchAvailableModels(editingProvider, trimmed);
      if (fetched.length === 0) {
        setTestResult({
          ok: false,
          message: `Impossible de récupérer la liste des modèles ${providerMeta.shortName}. Vérifiez votre clé API.`,
        });
        return;
      }
      setLiveModels((prev) => ({ ...prev, [editingProvider]: fetched }));
      if (!fetched.some((m) => m.id === currentModel)) {
        handleModelChange(fetched[0].id);
      }
      setTestResult({
        ok: true,
        message: `${fetched.length} modèles ${providerMeta.shortName} chargés.`,
      });
    } finally {
      setIsLoadingModels(false);
    }
  };

  const handleTestConnection = async () => {
    const trimmed = currentKey.trim();
    if (!trimmed) {
      setTestResult({
        ok: false,
        message: `Entrez d'abord une clé API ${providerMeta.shortName}.`,
      });
      return;
    }
    setIsTesting(true);
    setTestResult(null);
    try {
      const resolvedModel = await testAiConnection(
        editingProvider,
        trimmed,
        currentModel,
        fetch,
        (nextModel) => handleModelChange(nextModel)
      );
      setTestResult({
        ok: true,
        message: `Connexion ${providerMeta.shortName} validée (${resolvedModel}).`,
      });
    } catch (err) {
      setTestResult({
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : 'Échec du test de connexion.',
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings(normalizeAiSettings(draft));
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-modal-title"
          data-testid="settings-modal"
          onClick={onClose}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4"
        >
          <motion.form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 28 }}
            className="bg-white rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 py-4 flex items-center justify-between gap-3 border-b border-[#F1F5F9]">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
                  <Settings className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2
                    id="settings-modal-title"
                    className="font-display text-base font-semibold text-[#14181F] truncate"
                  >
                    Paramètres · Clés API IA
                  </h2>
                  <p className="text-xs text-[#64748B] truncate">
                    Configurez Claude, Gemini ou OpenRouter pour générer vos designs.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer les paramètres"
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F5F6F8] hover:text-[#14181F] transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-5">
              {/* Provider Selector */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-[#334155]">
                  Fournisseur actif
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {AI_PROVIDER_ORDER.map((providerId) => {
                    const meta = AI_PROVIDERS[providerId];
                    const isSelected = editingProvider === providerId;
                    const hasKey = draft.keys[providerId].trim().length > 0;
                    return (
                      <button
                        key={providerId}
                        type="button"
                        onClick={() => handleSelectProvider(providerId)}
                        aria-pressed={isSelected}
                        data-testid={`settings-provider-tab-${providerId}`}
                        className={`text-left p-3 rounded-xl transition-all border ${
                          isSelected
                            ? 'bg-[#EFF6FF] border-[#1D4ED8] ring-2 ring-[#1D4ED8]/20'
                            : 'bg-[#F8FAFC] border-transparent hover:bg-[#F1F5F9]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className={`font-display text-xs font-semibold truncate ${
                              isSelected ? 'text-[#1D4ED8]' : 'text-[#14181F]'
                            }`}
                          >
                            {meta.shortName}
                          </span>
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              hasKey ? 'bg-emerald-500' : 'bg-[#CBD5E1]'
                            }`}
                            title={hasKey ? 'Clé enregistrée' : 'Aucune clé'}
                          />
                        </div>
                        <div className="text-[10px] text-[#64748B] mt-1 truncate">
                          {hasKey ? maskApiKey(draft.keys[providerId]) : 'Non configurée'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Provider Configuration Card */}
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]/70 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-[#14181F]">
                      {providerMeta.name}
                    </h3>
                    <p className="text-xs text-[#64748B] mt-0.5 leading-relaxed">
                      {providerMeta.description}
                    </p>
                  </div>
                  <a
                    href={providerMeta.docsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8] hover:underline shrink-0"
                  >
                    <span>Obtenir une clé</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                </div>

                {/* API Key Input */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="settings-api-key-input"
                      className="text-xs font-medium text-[#334155] flex items-center gap-1.5"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />
                      <span>Clé API {providerMeta.shortName}</span>
                    </label>
                    {currentKey.trim().length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleKeyChange('')}
                        className="inline-flex items-center gap-1 text-[11px] text-[#DC2626] hover:underline"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                        <span>Effacer</span>
                      </button>
                    )}
                  </div>

                  <div className="relative flex items-center">
                    <input
                      id="settings-api-key-input"
                      type={showKey ? 'text' : 'password'}
                      value={currentKey}
                      onChange={(e) => handleKeyChange(e.target.value)}
                      placeholder={providerMeta.keyPlaceholder}
                      autoComplete="off"
                      spellCheck={false}
                      data-testid="settings-api-key-input"
                      className="w-full bg-white border border-[#E2E8F0] rounded-lg pl-3 pr-10 py-2 text-xs font-mono-num text-[#14181F] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      aria-label={
                        showKey ? 'Masquer la clé API' : 'Afficher la clé API'
                      }
                      className="absolute right-2 p-1.5 rounded-md text-[#64748B] hover:text-[#14181F] hover:bg-[#F1F5F9]"
                    >
                      {showKey ? (
                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  <p className="text-[11px] text-[#64748B]">{providerMeta.docsHint}</p>
                </div>

                {/* Model Selector */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="settings-model-select"
                      className="block text-xs font-medium text-[#334155]"
                    >
                      Modèle utilisé
                    </label>
                    <button
                      type="button"
                      onClick={handleRefreshModels}
                      disabled={
                        isLoadingModels ||
                        (editingProvider !== 'openrouter' &&
                          currentKey.trim().length === 0)
                      }
                      data-testid="settings-refresh-models"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8] hover:underline disabled:opacity-45 disabled:pointer-events-none"
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${isLoadingModels ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>
                        {isLoadingModels
                          ? 'Chargement…'
                          : 'Actualiser les modèles'}
                      </span>
                    </button>
                  </div>
                  <select
                    id="settings-model-select"
                    value={isCustomModel ? '__custom__' : currentModel}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '__custom__') {
                        handleModelChange(currentModel || providerMeta.defaultModel);
                      } else {
                        handleModelChange(val);
                      }
                    }}
                    data-testid="settings-model-select"
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-2 text-xs text-[#14181F] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
                  >
                    {modelOptions.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                    <option value="__custom__">Modèle personnalisé…</option>
                  </select>

                  <input
                    type="text"
                    value={currentModel}
                    onChange={(e) => handleModelChange(e.target.value)}
                    placeholder={providerMeta.defaultModel}
                    aria-label="Identifiant exact du modèle"
                    data-testid="settings-model-input"
                    className="w-full bg-white border border-[#E2E8F0] rounded-lg px-3 py-1.5 text-[11px] font-mono-num text-[#475569] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
                  />
                </div>

                {/* Test Connection */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleTestConnection}
                    disabled={isTesting || currentKey.trim().length === 0}
                    data-testid="settings-test-connection"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-[#CBD5E1] text-[#14181F] hover:bg-[#F1F5F9] disabled:opacity-45 disabled:pointer-events-none transition-colors"
                  >
                    {isTesting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                    )}
                    <span>{isTesting ? 'Test en cours…' : 'Tester la connexion'}</span>
                  </button>
                </div>

                {testResult && (
                  <div
                    role="status"
                    className={`flex items-start gap-2 p-2.5 rounded-lg text-xs ${
                      testResult.ok
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-red-50 text-red-700 border border-red-200'
                    }`}
                  >
                    {testResult.ok ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    )}
                    <span>{testResult.message}</span>
                  </div>
                )}
              </div>

              {/* Privacy Note */}
              <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#F5F6F8] text-[11px] text-[#475569] leading-relaxed">
                <ShieldCheck className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Vos clés API restent enregistrées localement dans votre navigateur et ne transitent par aucun serveur intermédiaire.
                </span>
              </div>
            </div>

            {/* Footer */}
            <div className="px-6 py-3.5 border-t border-[#F1F5F9] flex items-center justify-end gap-2 bg-white">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-xs font-medium text-[#475569] hover:bg-[#F5F6F8] transition-colors"
              >
                Annuler
              </button>
              <button
                type="submit"
                data-testid="settings-save-button"
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] transition-colors"
              >
                Enregistrer les paramètres
              </button>
            </div>
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
