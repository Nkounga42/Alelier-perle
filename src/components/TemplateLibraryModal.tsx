import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { PatronTemplate, WeavingType } from '../types/studio';
import { WeavingTypeIllustration } from './WeavingTypeIllustration';
import {
  clampGridSize,
  computeBeadGridSize,
  GRID_SIZE_MAX,
  GRID_SIZE_MIN,
  isPatronCellActive,
  PATRON_TEMPLATES,
} from '../utils/patternEngine';

interface TemplateLibraryModalProps {
  isOpen: boolean;
  activeTemplateId: string;
  activeWeavingType: WeavingType;
  gridCols: number;
  gridRows: number;
  onSelectTemplate: (templateId: string, gridCols: number, gridRows: number) => void;
  onSelectWeavingType: (weavingType: WeavingType) => void;
  onClose: () => void;
}

export const TemplateLibraryModal: React.FC<TemplateLibraryModalProps> = ({
  isOpen,
  activeTemplateId,
  activeWeavingType,
  gridCols,
  gridRows,
  onSelectTemplate,
  onSelectWeavingType,
  onClose,
}) => {
  const [colsDraft, setColsDraft] = useState(String(gridCols));
  const [rowsDraft, setRowsDraft] = useState(String(gridRows));
  const [realWidthCm, setRealWidthCm] = useState('');
  const [realHeightCm, setRealHeightCm] = useState('');
  const [beadSizeMmDraft, setBeadSizeMmDraft] = useState('6');

  useEffect(() => {
    if (!isOpen) return;
    setColsDraft(String(gridCols));
    setRowsDraft(String(gridRows));
    setRealWidthCm('');
    setRealHeightCm('');
    setBeadSizeMmDraft('6');
  }, [isOpen, gridCols, gridRows]);

  const handleComputeFromRealSize = () => {
    const widthCm = parseFloat(realWidthCm);
    const heightCm = parseFloat(realHeightCm);
    const beadMm = parseFloat(beadSizeMmDraft);
    if (
      !Number.isFinite(widthCm) || widthCm <= 0 ||
      !Number.isFinite(heightCm) || heightCm <= 0 ||
      !Number.isFinite(beadMm) || beadMm <= 0
    ) {
      return;
    }
    const { cols, rows } = computeBeadGridSize(widthCm, heightCm, beadMm);
    setColsDraft(String(cols));
    setRowsDraft(String(rows));
  };

  const effectiveCols = (() => {
    const parsed = parseInt(colsDraft, 10);
    return Number.isNaN(parsed) ? gridCols : clampGridSize(parsed);
  })();
  const effectiveRows = (() => {
    const parsed = parseInt(rowsDraft, 10);
    return Number.isNaN(parsed) ? gridRows : clampGridSize(parsed);
  })();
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
            className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden"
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

        {/* Cards Grid + Settings Sidebar */}
        <div className="flex-1 flex flex-col sm:flex-row min-h-0 overflow-hidden">
          {/* Simplified Clickable Cards Grid (No Categories) */}
          <div className="flex-1 overflow-y-auto px-6 pb-6 pt-1 min-h-0">
            <div
              data-testid="template-cards-grid"
              className="grid grid-cols-2 lg:grid-cols-3 gap-4"
            >
            {PATRON_TEMPLATES.map((tpl) => (
              <TemplateCard
                key={tpl.id}
                template={tpl}
                isActive={tpl.id === activeTemplateId}
                onOpen={() => {
                  onSelectTemplate(tpl.id, effectiveCols, effectiveRows);
                  onClose();
                }}
              />
            ))}
            </div>
          </div>

          {/* Project Settings Sidebar */}
          <aside
            aria-label="Paramètres du projet"
            className="sm:w-60 shrink-0 border-t sm:border-t-0 sm:border-l border-[#F1F5F9] px-4 py-3 space-y-4 overflow-y-auto"
          >
            <div className="space-y-1">
              <label
                htmlFor="library-weaving-type"
                className="block text-xs font-medium text-[#64748B]"
              >
                Type de tissage
              </label>
              <div className="flex items-center gap-2">
                <WeavingTypeIllustration type={activeWeavingType} className="w-9 h-9 shrink-0" />
                <select
                  id="library-weaving-type"
                  value={activeWeavingType}
                  onChange={(e) =>
                    onSelectWeavingType(e.target.value as WeavingType)
                  }
                  data-testid="library-weaving-type-select"
                  className="flex-1 min-w-0 px-3 py-1.5 text-xs rounded-lg bg-[#F5F6F8] text-[#14181F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25"
                >
                  <option value="loom">Tissage sur métier</option>
                  <option value="peyote">Tissage peyote</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <span className="block text-xs font-medium text-[#64748B]">
                Nombre de perles
              </span>
              <div className="flex items-center gap-2">
                <label htmlFor="library-grid-cols" className="flex items-center gap-1.5 text-xs text-[#334155]">
                  <span className="font-medium">X</span>
                  <input
                    id="library-grid-cols"
                    type="number"
                    inputMode="numeric"
                    min={GRID_SIZE_MIN}
                    max={GRID_SIZE_MAX}
                    value={colsDraft}
                    onChange={(e) => setColsDraft(e.target.value)}
                    onBlur={() => setColsDraft(String(effectiveCols))}
                    data-testid="library-grid-cols-input"
                    className="w-14 px-2 py-1.5 text-xs text-center font-mono-num rounded-lg bg-[#F5F6F8] text-[#14181F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25"
                  />
                </label>
                <span className="text-[#64748B] text-xs" aria-hidden="true">×</span>
                <label htmlFor="library-grid-rows" className="flex items-center gap-1.5 text-xs text-[#334155]">
                  <span className="font-medium">Y</span>
                  <input
                    id="library-grid-rows"
                    type="number"
                    inputMode="numeric"
                    min={GRID_SIZE_MIN}
                    max={GRID_SIZE_MAX}
                    value={rowsDraft}
                    onChange={(e) => setRowsDraft(e.target.value)}
                    onBlur={() => setRowsDraft(String(effectiveRows))}
                    data-testid="library-grid-rows-input"
                    className="w-14 px-2 py-1.5 text-xs text-center font-mono-num rounded-lg bg-[#F5F6F8] text-[#14181F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25"
                  />
                </label>
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#64748B]">
                Depuis une taille réelle
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                <label htmlFor="library-real-width" className="space-y-0.5">
                  <span className="block text-[10px] font-medium text-[#94A3B8]">L (cm)</span>
                  <input
                    id="library-real-width"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step={0.5}
                    value={realWidthCm}
                    onChange={(e) => setRealWidthCm(e.target.value)}
                    placeholder="12"
                    className="w-full px-1.5 py-1.5 text-xs text-center font-mono-num rounded-lg bg-[#F5F6F8] text-[#14181F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25"
                  />
                </label>
                <label htmlFor="library-real-height" className="space-y-0.5">
                  <span className="block text-[10px] font-medium text-[#94A3B8]">H (cm)</span>
                  <input
                    id="library-real-height"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step={0.5}
                    value={realHeightCm}
                    onChange={(e) => setRealHeightCm(e.target.value)}
                    placeholder="8"
                    className="w-full px-1.5 py-1.5 text-xs text-center font-mono-num rounded-lg bg-[#F5F6F8] text-[#14181F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25"
                  />
                </label>
                <label htmlFor="library-bead-size" className="space-y-0.5">
                  <span className="block text-[10px] font-medium text-[#94A3B8]">Ø (mm)</span>
                  <input
                    id="library-bead-size"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step={0.5}
                    value={beadSizeMmDraft}
                    onChange={(e) => setBeadSizeMmDraft(e.target.value)}
                    className="w-full px-1.5 py-1.5 text-xs text-center font-mono-num rounded-lg bg-[#F5F6F8] text-[#14181F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25"
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={handleComputeFromRealSize}
                data-testid="library-compute-grid"
                className="w-full py-1.5 rounded-lg text-[11px] font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] transition-colors"
              >
                Calculer
              </button>
            </div>
          </aside>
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
