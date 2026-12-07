import React from 'react';
import {
  ArrowLeft,
  BookmarkPlus,
  Download,
  GitCommitHorizontal,
  Grid3X3,
  ImagePlus,
  LayoutTemplate,
  Redo2,
  SlidersHorizontal,
  Undo2,
} from 'lucide-react';

interface TopToolbarProps {
  canUndo: boolean;
  canRedo: boolean;
  showGrid: boolean;
  showThreads: boolean;
  activeTemplateName: string;
  onBackToProjects?: () => void;
  onImportClick: () => void;
  onOpenTemplates: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleGrid: () => void;
  onToggleThreads: () => void;
  onOpenSaveModal: () => void;
  onOpenExportModal: () => void;
  onToggleMobileRight?: () => void;
}

export const TopToolbar: React.FC<TopToolbarProps> = ({
  canUndo,
  canRedo,
  showGrid,
  showThreads,
  activeTemplateName,
  onBackToProjects,
  onImportClick,
  onOpenTemplates,
  onUndo,
  onRedo,
  onToggleGrid,
  onToggleThreads,
  onOpenSaveModal,
  onOpenExportModal,
  onToggleMobileRight,
}) => {
  return (
    <div className="shrink-0 z-20 bg-white shadow-[0_1px_4px_rgba(15,23,42,0.06)]">
      <header className="h-14 px-3 sm:px-4 lg:px-5 flex items-center justify-between gap-3 sm:gap-4">
        {/* Zone 1: Back to Projects + Single-line Wordmark */}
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
          <span
            className="hidden xl:inline text-xs text-[#64748B] whitespace-nowrap truncate max-w-[180px]"
            title={activeTemplateName}
          >
            {activeTemplateName}
          </span>
        </div>

        {/* Zone 2: Desktop Studio Tools */}
        <nav
          aria-label="Barre d'outils de création"
          className="hidden md:flex items-center gap-1.5"
        >
          <button
            type="button"
            onClick={onImportClick}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-[#14181F] bg-[#F5F6F8] hover:bg-[#E9ECF2] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1D4ED8]"
          >
            <ImagePlus className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
            <span>Importer</span>
          </button>

          <button
            type="button"
            onClick={onOpenTemplates}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-[#14181F] bg-[#F5F6F8] hover:bg-[#E9ECF2] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1D4ED8]"
          >
            <LayoutTemplate className="w-4 h-4 text-[#475569]" aria-hidden="true" />
            <span>Patrons</span>
          </button>

          <div className="w-2 shrink-0" aria-hidden="true" />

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

          <div className="w-2 shrink-0" aria-hidden="true" />

          <button
            type="button"
            onClick={onToggleGrid}
            aria-pressed={showGrid}
            aria-label="Afficher ou masquer la grille"
            className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
              showGrid
                ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                : 'bg-white text-[#475569] hover:bg-[#F5F6F8]'
            }`}
          >
            <Grid3X3 className="w-4 h-4" aria-hidden="true" />
            <span className="hidden lg:inline">Grille</span>
          </button>

          <button
            type="button"
            onClick={onToggleThreads}
            aria-pressed={showThreads}
            aria-label="Afficher ou masquer les fils de perlage"
            className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
              showThreads
                ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                : 'bg-white text-[#475569] hover:bg-[#F5F6F8]'
            }`}
          >
            <GitCommitHorizontal className="w-4 h-4" aria-hidden="true" />
            <span className="hidden lg:inline">Fils</span>
          </button>

          <button
            type="button"
            onClick={onOpenSaveModal}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-[#334155] hover:bg-[#F5F6F8] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1D4ED8]"
          >
            <BookmarkPlus className="w-4 h-4" aria-hidden="true" />
            <span>Enregistrer</span>
          </button>
        </nav>

        {/* Zone 3: Primary CTA + Mobile Settings Toggle */}
        <div className="flex items-center gap-2 shrink-0">
          {onToggleMobileRight && (
            <button
              type="button"
              onClick={onToggleMobileRight}
              aria-label="Ouvrir les réglages"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#F5F6F8] text-[#334155] hover:bg-[#E9ECF2]"
            >
              <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onOpenExportModal}
            className="inline-flex items-center gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Télécharger</span>
          </button>
        </div>
      </header>

      {/* Mobile Compact Action Row (< 768px) */}
      <div className="flex md:hidden items-center justify-between gap-1 px-3 py-1.5 bg-[#F5F6F8]">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onImportClick}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium text-[#14181F] bg-white shadow-xs whitespace-nowrap"
          >
            <ImagePlus className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
            <span>Importer</span>
          </button>
          <button
            type="button"
            onClick={onOpenTemplates}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-medium text-[#14181F] bg-white shadow-xs whitespace-nowrap"
          >
            <LayoutTemplate className="w-3.5 h-3.5 text-[#475569]" aria-hidden="true" />
            <span>Patrons</span>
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
            onClick={onOpenSaveModal}
            aria-label="Enregistrer ce patron"
            className="p-1.5 rounded-md text-[#334155]"
          >
            <BookmarkPlus className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
