import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { PatronTemplate } from '../types/studio';
import {
  isPatronCellActive,
  PATRON_TEMPLATES,
} from '../utils/patternEngine';

interface TemplateLibraryModalProps {
  isOpen: boolean;
  activeTemplateId: string;
  onSelectTemplate: (templateId: string) => void;
  onClose: () => void;
}

export const TemplateLibraryModal: React.FC<TemplateLibraryModalProps> = ({
  isOpen,
  activeTemplateId,
  onSelectTemplate,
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

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="library-modal-title"
          data-testid="template-library-modal"
          onClick={onClose}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4"
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 28 }}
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
        </div>
      </motion.div>
    </motion.div>
      )}
    </AnimatePresence>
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
    <motion.button
      type="button"
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.98 }}
      transition={{ type: 'spring', stiffness: 420, damping: 26 }}
      onClick={onOpen}
      data-testid={`template-card-${template.id}`}
      className={`text-left rounded-xl p-3.5 flex flex-col gap-3 transition-colors cursor-pointer group focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
        isActive
          ? 'bg-[#EFF6FF] shadow-sm ring-2 ring-[#1D4ED8]/35'
          : 'bg-[#F8FAFC] hover:bg-[#EFF6FF]/80 hover:ring-2 hover:ring-[#1D4ED8]/25'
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
    </motion.button>
  );
};
