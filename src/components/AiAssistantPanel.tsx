import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  KeyRound,
  Loader2,
  RotateCcw,
  Send,
  Settings,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { AiChatMessage, AiSettings, CompiledAiDesign } from '../types/ai';
import {
  AI_PROVIDERS,
  getActiveApiKey,
  getActiveModel,
} from '../utils/aiSettings';
import {
  getShapeSvgPath,
  getTemplateById,
  isPatronCellActive,
} from '../utils/patternEngine';

interface AiAssistantPanelProps {
  settings: AiSettings;
  messages: AiChatMessage[];
  isLoading: boolean;
  autoApplyDesign: boolean;
  appliedMessageId: string | null;
  onToggleAutoApply: (next: boolean) => void;
  onSendMessage: (prompt: string) => void;
  onApplyDesign: (design: CompiledAiDesign, messageId: string) => void;
  onClearConversation: () => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

const STARTER_PROMPTS = [
  {
    label: 'Bracelet peau de tigre',
    prompt:
      'Je veux que tu me fasses le design d’un bracelet en peau de tigre avec des rayures réalistes, les bonnes couleurs, tailles de perles et rotations.',
  },
  {
    label: 'Bracelet peyote turquoise & or',
    prompt:
      'Crée un bracelet manchette géométrique style aztèque en tissage peyote avec du turquoise, de l’or solaire, du blanc nacré et des losanges orientés.',
  },
  {
    label: 'Cœur dégradé rubis & rose',
    prompt:
      'Dessine un cœur en perles avec un dégradé du rouge rubis au rose poudré et une étoile dorée au centre.',
  },
  {
    label: 'Sac motif damier chic',
    prompt:
      'Conçois un sac à main perlé avec un motif damier élégant noir onyx, perle nacrée et ambre doré.',
  },
];

export const AiAssistantPanel: React.FC<AiAssistantPanelProps> = ({
  settings,
  messages,
  isLoading,
  autoApplyDesign,
  appliedMessageId,
  onToggleAutoApply,
  onSendMessage,
  onApplyDesign,
  onClearConversation,
  onOpenSettings,
  onClose,
}) => {
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const activeProviderMeta = AI_PROVIDERS[settings.activeProvider];
  const activeKey = getActiveApiKey(settings);
  const activeModel = getActiveModel(settings);
  const isConfigured = activeKey.length > 0;

  useEffect(() => {
    window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 60);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, isLoading]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    setInput('');
    onSendMessage(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <aside
      aria-label="Assistant IA de création"
      data-testid="ai-assistant-panel"
      className="w-[min(88vw,340px)] md:w-80 xl:w-[348px] bg-white shadow-[1px_0_8px_rgba(15,23,42,0.06)] border-r border-[#E2E8F0]/80 z-20 flex flex-col h-full shrink-0"
    >
      {/* Panel Header */}
      <div className="px-4 py-3 border-b border-[#F1F5F9] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-xs sm:text-sm font-semibold text-[#14181F] truncate">
              Assistant IA de création
            </h2>
            <button
              type="button"
              onClick={onOpenSettings}
              data-testid="ai-open-settings-button"
              title="Configurer les clés API (Claude, Gemini, OpenRouter)"
              className="inline-flex items-center gap-1 text-[10px] font-medium text-[#64748B] hover:text-[#1D4ED8] transition-colors truncate max-w-full"
            >
              <Settings className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {activeProviderMeta.shortName} · {activeModel.split('/').pop()}
              </span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearConversation}
              title="Nouvelle conversation"
              aria-label="Nouvelle conversation"
              className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F5F6F8] hover:text-[#14181F] transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le panneau IA"
            title="Fermer le panneau IA"
            data-testid="ai-panel-close"
            className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F5F6F8] hover:text-[#14181F] transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Sub-bar: Auto-apply toggle */}
      <div className="px-4 py-2 bg-[#F8FAFC] border-b border-[#F1F5F9] flex items-center justify-between gap-2 text-[11px] shrink-0">
        <label className="inline-flex items-center gap-1.5 text-[#334155] font-medium cursor-pointer select-none">
          <input
            type="checkbox"
            checked={autoApplyDesign}
            onChange={(e) => onToggleAutoApply(e.target.checked)}
            className="rounded border-[#CBD5E1] text-[#1D4ED8] focus:ring-[#1D4ED8]"
          />
          <span>Appliquer sur la grille</span>
        </label>

        <button
          type="button"
          onClick={onOpenSettings}
          className={`text-[11px] font-medium px-2 py-0.5 rounded-md transition-colors ${
            isConfigured
              ? 'text-[#475569] hover:bg-[#E2E8F0]/60'
              : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
          }`}
        >
          {isConfigured ? 'Clé API' : 'Ajouter clé API'}
        </button>
      </div>

      {/* Chat Thread */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-3.5 py-3.5 space-y-3.5 bg-white"
      >
        {!isConfigured && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
            <div className="flex items-start gap-2">
              <KeyRound
                className="w-4 h-4 text-amber-700 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-amber-900">
                  Clé API {activeProviderMeta.shortName} requise
                </p>
                <p className="text-[11px] text-amber-800 leading-snug">
                  Ajoutez votre clé Claude, Gemini ou OpenRouter dans les paramètres pour activer l’IA.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenSettings}
              data-testid="ai-banner-open-settings"
              className="w-full py-1.5 px-3 rounded-lg text-xs font-semibold bg-[#1D4ED8] text-white hover:bg-[#1E40AF] transition-colors"
            >
              Configurer ma clé API
            </button>
          </div>
        )}

        {messages.length === 0 ? (
          <div className="py-2 space-y-4">
            <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]/70 space-y-1.5">
              <div className="flex items-center gap-2 text-[#1D4ED8]">
                <Wand2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="font-display text-xs font-semibold text-[#14181F]">
                  Créez par simple question
                </span>
              </div>
              <p className="text-[11px] text-[#64748B] leading-relaxed">
                Décrivez le bijou ou motif voulu. L’IA règle la taille de grille, le tissage, les couleurs, les tailles et rotations des perles directement sur votre canevas.
              </p>
            </div>

            <div className="space-y-2">
              <span className="block text-[11px] font-semibold text-[#64748B] uppercase tracking-wide px-0.5">
                Exemples rapides
              </span>
              <div className="space-y-2">
                {STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    disabled={!isConfigured || isLoading}
                    onClick={() => onSendMessage(item.prompt)}
                    data-testid="ai-starter-prompt"
                    className="w-full text-left p-2.5 rounded-xl bg-[#F8FAFC] hover:bg-[#EFF6FF] border border-[#E2E8F0]/70 hover:border-[#1D4ED8]/35 transition-all disabled:opacity-50 disabled:pointer-events-none group"
                  >
                    <div className="text-xs font-semibold text-[#14181F] group-hover:text-[#1D4ED8]">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-[#64748B] mt-0.5 line-clamp-2 leading-snug">
                      {item.prompt}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            const isApplied = appliedMessageId === msg.id;

            return (
              <div
                key={msg.id}
                className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[94%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed space-y-2.5 ${
                    isUser
                      ? 'bg-[#1D4ED8] text-white rounded-br-sm'
                      : 'bg-[#F8FAFC] text-[#14181F] border border-[#E2E8F0]/70 rounded-bl-sm'
                  }`}
                >
                  <div className="whitespace-pre-wrap">{msg.content}</div>

                  {msg.error && (
                    <div className="flex items-start gap-2 p-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-[11px]">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                      <div className="space-y-1">
                        <div>{msg.error}</div>
                        <button
                          type="button"
                          onClick={onOpenSettings}
                          className="font-semibold underline hover:text-red-900"
                        >
                          Ouvrir les paramètres API
                        </button>
                      </div>
                    </div>
                  )}

                  {msg.design && (
                    <AiDesignPreviewCard
                      compiled={msg.design}
                      isApplied={isApplied}
                      onApply={() => onApplyDesign(msg.design!, msg.id)}
                    />
                  )}
                </div>
              </div>
            );
          })
        )}

        {isLoading && (
          <div className="flex justify-start">
            <div className="rounded-2xl rounded-bl-sm px-3.5 py-2.5 bg-[#F8FAFC] border border-[#E2E8F0]/70 flex items-center gap-2 text-xs text-[#475569]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#1D4ED8] shrink-0" aria-hidden="true" />
              <span>
                {activeProviderMeta.shortName} place les perles sur la grille…
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Chat Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-[#F1F5F9] bg-white shrink-0"
      >
        <div className="flex items-end gap-1.5">
          <textarea
            ref={textareaRef}
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              isConfigured
                ? 'Ex : Bracelet en peau de tigre…'
                : 'Configurez votre clé API…'
            }
            disabled={!isConfigured || isLoading}
            data-testid="ai-chat-input"
            className="flex-1 resize-none bg-[#F5F6F8] rounded-xl px-3 py-2 text-xs text-[#14181F] placeholder:text-[#94A3B8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!isConfigured || isLoading || input.trim().length === 0}
            data-testid="ai-chat-send"
            aria-label="Envoyer à l’IA"
            className="inline-flex items-center justify-center w-9 h-9 rounded-xl text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-40 disabled:pointer-events-none transition-colors shrink-0"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </form>
    </aside>
  );
};

interface AiDesignPreviewCardProps {
  compiled: CompiledAiDesign;
  isApplied: boolean;
  onApply: () => void;
}

const AiDesignPreviewCard: React.FC<AiDesignPreviewCardProps> = ({
  compiled,
  isApplied,
  onApply,
}) => {
  const { state, projectName, beadCount, distinctColors } = compiled;
  const template = getTemplateById(state.templateId);
  const cell = 12;
  const isPeyote = state.weavingType === 'peyote';
  const svgW = state.gridCols * cell + (isPeyote ? cell / 2 : 0);
  const svgH = state.gridRows * cell;

  const activeCells: Array<{ c: number; r: number }> = [];
  if (state.gridCols * state.gridRows <= 900) {
    for (let r = 1; r <= state.gridRows; r++) {
      for (let c = 1; c <= state.gridCols; c++) {
        if (isPatronCellActive(template.maskKey, c, r, state.gridCols, state.gridRows)) {
          activeCells.push({ c, r });
        }
      }
    }
  }

  return (
    <div
      data-testid="ai-design-preview-card"
      className="bg-white rounded-xl border border-[#E2E8F0] p-2.5 space-y-2 shadow-xs"
    >
      <div className="space-y-0.5">
        <div className="font-display text-xs font-semibold text-[#14181F] truncate">
          {projectName}
        </div>
        <div className="text-[10px] text-[#64748B] font-mono-num">
          {template.name} · {state.gridCols}×{state.gridRows} ·{' '}
          {isPeyote ? 'Peyote' : 'Métier'} · {beadCount} perles
        </div>
      </div>

      {/* Live Mini SVG Preview */}
      <div
        className="w-full max-h-32 rounded-lg p-2 flex items-center justify-center overflow-hidden border border-[#E2E8F0]/80"
        style={{ backgroundColor: state.backgroundColor }}
      >
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="max-h-24 max-w-full w-auto h-auto"
          aria-label={`Aperçu du motif ${projectName}`}
        >
          {activeCells.map(({ c, r }) => {
            const x = (c - 1) * cell + (isPeyote && r % 2 === 0 ? cell / 2 : 0);
            const y = (r - 1) * cell;
            return (
              <rect
                key={`cell-${c}-${r}`}
                x={x + 0.5}
                y={y + 0.5}
                width={cell - 1}
                height={cell - 1}
                rx={1.2}
                fill="rgba(15,23,42,0.04)"
                stroke="rgba(15,23,42,0.08)"
                strokeWidth="0.45"
              />
            );
          })}

          {state.items.map((item) => {
            const peyoteShift =
              isPeyote && item.row % 2 === 0 ? cell / 2 : 0;
            const cx =
              (item.col - 1 + item.colSpan / 2) * cell + peyoteShift;
            const cy = (item.row - 1 + item.rowSpan / 2) * cell;
            const size =
              Math.min(item.colSpan, item.rowSpan) *
              cell *
              (item.cellScale / 100);
            return (
              <g
                key={item.id}
                transform={`translate(${cx}, ${cy}) rotate(${item.rotation})`}
                opacity={item.opacity / 100}
              >
                <path
                  d={getShapeSvgPath(item.shape ?? 'circle', size)}
                  fill={item.color}
                  stroke="rgba(15,23,42,0.22)"
                  strokeWidth="0.55"
                />
              </g>
            );
          })}
        </svg>
      </div>

      {/* Colors + Apply Action */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 flex-wrap min-w-0">
          {distinctColors.slice(0, 7).map((hex) => (
            <span
              key={hex}
              title={hex}
              className="w-3 h-3 rounded-full border border-black/15 shrink-0"
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={onApply}
          data-testid="ai-apply-design-button"
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors shrink-0 ${
            isApplied
              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
              : 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
          }`}
        >
          {isApplied ? (
            <>
              <Check className="w-3 h-3" aria-hidden="true" />
              <span>Appliqué</span>
            </>
          ) : (
            <>
              <Wand2 className="w-3 h-3" aria-hidden="true" />
              <span>Appliquer</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
