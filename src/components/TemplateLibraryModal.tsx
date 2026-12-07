import React, { useEffect } from 'react';
import { Trash2, X } from 'lucide-react';
import { PatronTemplate, SavedCustomPattern } from '../types/studio';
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

export const TemplateLibraryModal: React.FC<TemplateLibraryModalProps> = ({
  isOpen,
  activeTemplateId,
  savedPatterns,
  onSelectTemplate,
  onLoadSavedPattern,
  onDeleteSavedPattern,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="library-modal-title"
      data-testid="template-library-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden"
      >
        {/* Simplified Header */}
        <div className="px-6 py-4 flex items-center justify-between gap-4">
          <h2 id="library-modal-title" className="font-display text-lg font-semibold text-[#14181F]">
            Bibliothèque de patrons d’objets
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la bibliothèque"
            className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F5F6F8] hover:text-[#14181F] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Simplified Clickable Cards Grid (No Categories) */}
        <div className="flex-1 overflow-y-auto px-6 pb-6 pt-1 space-y-6">
          <div
            data-testid="template-cards-grid"
            className="grid grid-cols-2 sm:grid-cols-3 gap-4"
          >
            {PATRON_TEMPLATES.map((tpl) => (
              <TemplateCard
                key={tpl.id}
                template={tpl}
                isActive={tpl.id === activeTemplateId}
                onOpen={() => {
                  onSelectTemplate(tpl.id);
                  onClose();
                }}
              />
            ))}
          </div>

          {savedPatterns.length > 0 && (
            <section aria-labelledby="saved-patterns-heading" className="space-y-3">
              <h3
                id="saved-patterns-heading"
                className="font-display text-sm font-semibold text-[#14181F]"
              >
                Mes patrons enregistrés
              </h3>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {savedPatterns.map((saved) => {
                  const tpl = getTemplateById(saved.state.templateId);
                  return (
                    <article
                      key={saved.id}
                      onClick={() => {
                        onLoadSavedPattern(saved);
                        onClose();
                      }}
                      className="rounded-xl bg-[#F8FAFC] hover:bg-[#EFF6FF] p-3.5 flex items-center justify-between gap-2 transition-all cursor-pointer group"
                    >
                      <div className="min-w-0">
                        <h4 className="font-display text-sm font-semibold text-[#14181F] group-hover:text-[#1D4ED8] transition-colors truncate">
                          {saved.name}
                        </h4>
                        <p className="text-xs text-[#64748B] truncate mt-0.5">
                          {tpl.name}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteSavedPattern(saved.id);
                        }}
                        aria-label={`Supprimer ${saved.name}`}
                        className="p-1.5 rounded-md text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </article>
                  );
                })}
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
  onOpen: () => void;
}> = ({ template, isActive, onOpen }) => {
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
    <button
      type="button"
      onClick={onOpen}
      data-testid={`template-card-${template.id}`}
      className={`text-left rounded-xl p-3.5 flex flex-col gap-3 transition-all cursor-pointer group focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
        isActive
          ? 'bg-[#EFF6FF] shadow-sm ring-2 ring-[#1D4ED8]/35'
          : 'bg-[#F8FAFC] hover:bg-[#EFF6FF]/80 hover:shadow-md'
      }`}
    >
      <div className="w-full h-28 bg-white rounded-lg p-3 flex items-center justify-center shadow-xs">
        <svg
          viewBox={`0 0 ${cols * 10} ${rows * 10}`}
          className="h-full max-w-full w-auto transition-transform duration-150 group-hover:scale-105"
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

      <h4 className="font-display text-sm font-semibold text-[#14181F] group-hover:text-[#1D4ED8] transition-colors truncate px-0.5">
        {template.name}
      </h4>
    </button>
  );
};
