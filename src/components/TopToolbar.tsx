import React from 'react';
import {
  ArrowLeft,
  Hand,
  Maximize2,
  Redo2,
  Save,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface TopToolbarProps {
  canUndo: boolean;
  canRedo: boolean;
  hasUnsavedChanges: boolean;
  isProjectEmpty: boolean;
  zoom: number;
  minZoom: number;
  maxZoom: number;
  isPanMode: boolean;
  onChangeZoom: (updater: (prev: number) => number) => void;
  onResetZoom: () => void;
  onTogglePanMode: () => void;
  onBackToProjects?: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onSaveProject: () => void;
  onOpenAiAssistant?: () => void;
  onOpenSettings?: () => void;
  isAiOpen?: boolean;
  isAiConfigured?: boolean;
  onToggleMobileRight?: () => void;
}

export const TopToolbar: React.FC<TopToolbarProps> = ({
  canUndo,
  canRedo,
  hasUnsavedChanges,
  isProjectEmpty,
  zoom,
  minZoom,
  maxZoom,
  isPanMode,
  onChangeZoom,
  onResetZoom,
  onTogglePanMode,
  onBackToProjects,
  onUndo,
  onRedo,
  onSaveProject,
  onOpenAiAssistant,
  onOpenSettings,
  isAiOpen = false,
  isAiConfigured = false,
  onToggleMobileRight,
}) => {
  return (
    <div className="shrink-0 z-20 bg-white">
      <header className="h-14 px-3 sm:px-4 lg:px-5 flex items-center justify-between gap-2.5 sm:gap-4">
        {/* Zone 1: Back to Projects + Wordmark */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 shrink-0">
          {onBackToProjects && (
            <button
              type="button"
              onClick={onBackToProjects}
              aria-label="Retour aux projets"
              title="Retour aux projets précédents"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#334155] bg-[#F5F6F8] hover:bg-[#E9ECF2] transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Projets</span>
            </button>
          )}
          <span className="font-display text-sm sm:text-base font-bold tracking-tight text-[#14181F] whitespace-nowrap shrink-0">
            Atelier Trame
          </span>
        </div>

        {/* Zone 2: Desktop Studio Tools */}
        <nav
          aria-label="Barre d'outils de création"
          className="hidden md:flex items-center gap-1.5 shrink-0"
        >
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="Annuler la dernière action"
            title="Annuler (Ctrl+Z)"
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium text-[#334155] hover:bg-[#F5F6F8] disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1D4ED8]"
          >
            <Undo2 className="w-4 h-4" aria-hidden="true" />
            <span className="hidden lg:inline">Annuler</span>
          </button>

          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            aria-label="Rétablir l'action annulée"
            title="Rétablir (Ctrl+Y)"
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium text-[#334155] hover:bg-[#F5F6F8] disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1D4ED8]"
          >
            <Redo2 className="w-4 h-4" aria-hidden="true" />
            <span className="hidden lg:inline">Rétablir</span>
          </button>

          <button
            type="button"
            onClick={onSaveProject}
            disabled={!hasUnsavedChanges || isProjectEmpty}
            title={
              isProjectEmpty
                ? 'Un projet vide ne peut pas être sauvegardé'
                : 'Sauvegarder le projet (Ctrl+S)'
            }
            data-testid="toolbar-save-project"
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
              hasUnsavedChanges && !isProjectEmpty
                ? 'bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE]'
                : 'text-[#334155] hover:bg-[#F5F6F8]'
            }`}
          >
            <Save className="w-4 h-4" aria-hidden="true" />
            <span>Sauvegarder</span>
          </button>

          {(onOpenAiAssistant || onOpenSettings) && (
            <div className="w-px h-5 bg-[#E2E8F0] mx-1" aria-hidden="true" />
          )}

          {onOpenAiAssistant && (
            <button
              type="button"
              onClick={onOpenAiAssistant}
              aria-pressed={isAiOpen}
              title="Ouvrir ou fermer le panneau Assistant IA à gauche"
              data-testid="toolbar-ai-assistant"
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
                isAiOpen
                  ? 'bg-[#1D4ED8] text-white hover:bg-[#1E40AF]'
                  : 'text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE]'
              }`}
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>Assistant IA</span>
            </button>
          )}

          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Paramètres et clés API"
              title="Paramètres et clés API (Claude, Gemini, OpenRouter)"
              data-testid="toolbar-settings"
              className="relative inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium text-[#334155] hover:bg-[#F5F6F8] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1D4ED8]"
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
              <span className="hidden lg:inline">Paramètres</span>
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isAiConfigured ? 'bg-emerald-500' : 'bg-amber-400'
                }`}
                aria-hidden="true"
              />
            </button>
          )}
        </nav>

        {/* Zone 3: Mobile Settings Toggle */}
        {(onToggleMobileRight || onOpenAiAssistant || onOpenSettings) && (
          <div className="flex items-center gap-1.5 shrink-0 lg:hidden">
            {onOpenAiAssistant && (
              <button
                type="button"
                onClick={onOpenAiAssistant}
                aria-pressed={isAiOpen}
                aria-label="Assistant IA"
                data-testid="mobile-ai-assistant"
                className={`inline-flex items-center gap-1 px-2.5 h-9 rounded-lg text-xs font-semibold md:hidden transition-colors ${
                  isAiOpen
                    ? 'bg-[#1D4ED8] text-white'
                    : 'bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>IA</span>
              </button>
            )}
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Paramètres API"
                data-testid="mobile-settings-button"
                className="relative inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#F5F6F8] text-[#334155] hover:bg-[#E9ECF2] md:hidden"
              >
                <Settings className="w-4 h-4" aria-hidden="true" />
                <span
                  className={`absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full ${
                    isAiConfigured ? 'bg-emerald-500' : 'bg-amber-400'
                  }`}
                  aria-hidden="true"
                />
              </button>
            )}
            {onToggleMobileRight && (
              <button
                type="button"
                onClick={onToggleMobileRight}
                aria-label="Ouvrir les réglages"
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#F5F6F8] text-[#334155] hover:bg-[#E9ECF2]"
              >
                <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </header>

      {/* Mobile Compact Action Row (< 768px): Zoom Controls + Undo/Redo/Save */}
      <div className="flex md:hidden items-center justify-between gap-2 px-3 py-1.5 bg-[#F5F6F8]">
        <div
          data-testid="mobile-zoom-controls"
          className="flex items-center gap-0.5 bg-white rounded-lg p-0.5 shadow-xs"
        >
          <button
            type="button"
            onClick={() => onChangeZoom((z) => Math.max(minZoom, z - 15))}
            aria-label="Dézoomer"
            className="p-1.5 rounded text-[#475569] hover:bg-[#F5F6F8] hover:text-[#14181F]"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono-num text-[11px] font-medium text-[#14181F] px-1 min-w-[38px] text-center">
            {zoom}%
          </span>
          <button
            type="button"
            onClick={() => onChangeZoom((z) => Math.min(maxZoom, z + 15))}
            aria-label="Zoomer"
            className="p-1.5 rounded text-[#475569] hover:bg-[#F5F6F8] hover:text-[#14181F]"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onResetZoom}
            aria-label="Réinitialiser le zoom à 100%"
            title="Ajuster à 100%"
            className="p-1.5 rounded text-[#475569] hover:bg-[#F5F6F8] hover:text-[#14181F]"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-3.5 bg-[#E2E8F0] mx-0.5" aria-hidden="true" />
          <button
            type="button"
            onClick={onTogglePanMode}
            aria-pressed={isPanMode}
            aria-label="Déplacer la vue (Main)"
            className={`p-1.5 rounded transition-colors ${
              isPanMode
                ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                : 'text-[#475569] hover:bg-[#F5F6F8] hover:text-[#14181F]'
            }`}
          >
            <Hand className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="Annuler la dernière action"
            className="p-1.5 rounded-md text-[#334155] disabled:opacity-35"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            aria-label="Rétablir l'action annulée"
            className="p-1.5 rounded-md text-[#334155] disabled:opacity-35"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onSaveProject}
            disabled={!hasUnsavedChanges || isProjectEmpty}
            aria-label="Sauvegarder le projet"
            title={
              isProjectEmpty
                ? 'Un projet vide ne peut pas être sauvegardé'
                : 'Sauvegarder le projet'
            }
            className={`p-1.5 rounded-md disabled:opacity-35 transition-colors ${
              hasUnsavedChanges && !isProjectEmpty
                ? 'text-[#1D4ED8] bg-[#EFF6FF]'
                : 'text-[#334155]'
            }`}
          >
            <Save className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
