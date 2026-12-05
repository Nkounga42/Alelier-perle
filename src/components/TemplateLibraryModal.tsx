import React, { useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { PatronTemplate, SavedCustomPattern, TemplateCategory } from '../types/studio';
import {
  getTemplateById,
  isPatronCellActive,
  PATRON_TEMPLATES,
} from '../utils/patternEngine';

interface TemplateLibraryModalProps {
  isOpen: boolean;
  activeTemplateId: string;
  savedPatterns: SavedCustomPattern[];
  onSelectTemplate: (templateId: string) => void;
  onLoadSavedPattern: (saved: SavedCustomPattern) => void;
  onDeleteSavedPattern: (id: string) => void;
  onClose: () => void;
}

type LibraryFilter = 'all' | TemplateCategory | 'custom';

export const TemplateLibraryModal: React.FC<TemplateLibraryModalProps> = ({
  isOpen,
  activeTemplateId,
  savedPatterns,
  onSelectTemplate,
  onLoadSavedPattern,
  onDeleteSavedPattern,
  onClose,
}) => {
  const [filter, setFilter] = useState<LibraryFilter>('all');

  if (!isOpen) return null;

  const filteredTemplates = PATRON_TEMPLATES.filter((t) =>
    filter === 'all' ? true : filter === 'custom' ? false : t.category === filter
  );

  const showSaved = filter === 'all' || filter === 'custom';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="library-modal-title"
      className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-[#E2E5EB] rounded-xl shadow-xl w-full max-w-4xl max-h-[86vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E2E5EB] flex items-center justify-between gap-4">
          <div>
            <h2 id="library-modal-title" className="font-display text-lg font-semibold text-[#14181F]">
              Bibliothèque de patrons d’objets
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Chaque patron définit la forme exacte des cases perlables de l’objet à créer.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la bibliothèque"
            className="p-2 rounded-lg text-[#64748B] hover:bg-[#F5F6F8] hover:text-[#14181F]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter Tabs */}
        <div className="px-6 py-3 border-b border-[#E2E5EB] bg-[#F8FAFC] flex items-center gap-2 overflow-x-auto">
          {[
            { id: 'all', label: 'Tous les modèles' },
            { id: 'accessoire', label: 'Accessoires' },
            { id: 'bijou', label: 'Bijoux' },
            { id: 'objet', label: 'Objets' },
            { id: 'libre', label: 'Grille libre' },
            { id: 'custom', label: `Mes patrons (${savedPatterns.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as LibraryFilter)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-[#1D4ED8] text-white'
                  : 'bg-white text-[#475569] border border-[#E2E5EB] hover:text-[#14181F]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Grid Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-8">
          {showSaved && (
            <section aria-labelledby="saved-patterns-heading" className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 id="saved-patterns-heading" className="font-display text-sm font-semibold text-[#14181F]">
                  Mes patrons enregistrés
                </h3>
                <span className="font-mono-num text-xs text-[#64748B]">
                  {savedPatterns.length} projet{savedPatterns.length > 1 ? 's' : ''}
                </span>
              </div>

              {savedPatterns.length === 0 ? (
                <div className="p-5 rounded-lg border border-[#E2E5EB] bg-[#F8FAFC] text-xs text-[#64748B]">
                  Vous n’avez pas encore enregistré de patron personnalisé. Utilisez le bouton « Enregistrer » dans la barre supérieure pour sauvegarder votre composition actuelle.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {savedPatterns.map((saved) => {
                    const tpl = getTemplateById(saved.state.templateId);
                    const dateLabel = new Date(saved.savedAt).toLocaleDateString('fr-FR', {
                      day: 'numeric',
                      month: 'short',
                    });
                    return (
                      <div
                        key={saved.id}
                        className="rounded-lg border border-[#E2E5EB] bg-white p-4 flex flex-col justify-between gap-3 hover:border-[#1D4ED8] transition-colors"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="font-display text-sm font-semibold text-[#14181F] truncate">
                              {saved.name}
                            </h4>
                            <p className="text-xs text-[#64748B] mt-0.5">
                              {tpl.name} · {dateLabel}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onDeleteSavedPattern(saved.id)}
                            aria-label={`Supprimer ${saved.name}`}
                            className="p-1.5 rounded text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-[#F1F5F9]">
                          <span className="font-mono-num text-[11px] text-[#64748B]">
                            {saved.state.items.length} perle{saved.state.items.length > 1 ? 's' : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              onLoadSavedPattern(saved);
                              onClose();
                            }}
                            className="px-3 py-1.5 rounded-md text-xs font-medium bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] transition-colors"
                          >
                            Ouvrir
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {filteredTemplates.length > 0 && (
            <section aria-labelledby="preset-templates-heading" className="space-y-3">
              <h3 id="preset-templates-heading" className="font-display text-sm font-semibold text-[#14181F]">
                Formes d’objets prédéfinies
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {filteredTemplates.map((tpl) => (
                  <TemplateCard
                    key={tpl.id}
                    template={tpl}
                    isActive={tpl.id === activeTemplateId}
                    onSelect={() => {
                      onSelectTemplate(tpl.id);
                      onClose();
                    }}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};

const TemplateCard: React.FC<{
  template: PatronTemplate;
  isActive: boolean;
  onSelect: () => void;
}> = ({ template, isActive, onSelect }) => {
  const cols = template.defaultCols;
  const rows = template.defaultRows;
  const cells: Array<{ c: number; r: number; active: boolean }> = [];
  for (let r = 1; r <= rows; r++) {
    for (let c = 1; c <= cols; c++) {
      cells.push({
        c,
        r,
        active: isPatronCellActive(template.maskKey, c, r, cols, rows),
      });
    }
  }

  return (
    <div
      className={`rounded-lg border p-4 flex flex-col justify-between gap-4 transition-colors ${
        isActive
          ? 'border-[#1D4ED8] bg-[#EFF6FF]/40'
          : 'border-[#E2E5EB] bg-white hover:border-[#94A3B8]'
      }`}
    >
      <div className="flex items-center justify-center h-32 bg-[#F8FAFC] rounded-md border border-[#E2E5EB] p-3">
        <svg
          viewBox={`0 0 ${cols * 10} ${rows * 10}`}
          className="h-full max-w-full w-auto"
          aria-hidden="true"
        >
          {cells.map((cell) =>
            cell.active ? (
              <circle
                key={`${cell.c}-${cell.r}`}
                cx={(cell.c - 0.5) * 10}
                cy={(cell.r - 0.5) * 10}
                r={3.7}
                fill={isActive ? '#1D4ED8' : '#334155'}
              />
            ) : (
              <rect
                key={`${cell.c}-${cell.r}`}
                x={(cell.c - 1) * 10 + 1}
                y={(cell.r - 1) * 10 + 1}
                width={8}
                height={8}
                rx={1}
                fill="#E2E8F0"
                opacity={0.45}
              />
            )
          )}
        </svg>
      </div>

      <div className="space-y-1">
        <h4 className="font-display text-sm font-semibold text-[#14181F]">
          {template.name}
        </h4>
        <p className="text-xs text-[#64748B] leading-relaxed">
          {template.description}
        </p>
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-[#F1F5F9]">
        <span className="font-mono-num text-[11px] text-[#475569]">
          {cols} × {rows} · {template.beadSizeMm} mm
        </span>
        <button
          type="button"
          onClick={onSelect}
          aria-label={`Utiliser le patron ${template.name}`}
          className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
            isActive
              ? 'bg-[#1D4ED8] text-white'
              : 'bg-[#F5F6F8] text-[#14181F] hover:bg-[#1D4ED8] hover:text-white'
          }`}
        >
          {isActive ? 'Sélectionné' : 'Utiliser ce patron'}
        </button>
      </div>
    </div>
  );
};
