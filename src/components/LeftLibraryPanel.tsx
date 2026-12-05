import React, { useState } from 'react';
import {
  Eraser,
  ImagePlus,
  ListChecks,
  MousePointer2,
  Paintbrush,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  BeadItem,
  BeadToolMode,
  RepeatMode,
  ShapeKind,
} from '../types/studio';
import {
  CURATED_BEAD_PALETTE,
  getShapeSvgPath,
  SHAPE_CATALOG,
  summarizeBeadInventory,
} from '../utils/patternEngine';

interface LeftLibraryPanelProps {
  toolMode: BeadToolMode;
  activeShape: ShapeKind;
  activeColor: string;
  items: BeadItem[];
  activeCellCount: number;
  selectedItemId: string | null;
  onChangeToolMode: (mode: BeadToolMode) => void;
  onSelectShape: (shape: ShapeKind) => void;
  onSelectColor: (color: string) => void;
  onSelectItem: (id: string) => void;
  onDeleteItem: (id: string) => void;
  onFillEmptyMotif: (mode: RepeatMode) => void;
  onClearGrid: () => void;
  onImportClick: () => void;
  onOpenTemplates: () => void;
  onCloseMobile?: () => void;
}

export const LeftLibraryPanel: React.FC<LeftLibraryPanelProps> = ({
  toolMode,
  activeShape,
  activeColor,
  items,
  activeCellCount,
  selectedItemId,
  onChangeToolMode,
  onSelectShape,
  onSelectColor,
  onSelectItem,
  onDeleteItem,
  onFillEmptyMotif,
  onClearGrid,
  onImportClick,
  onOpenTemplates,
  onCloseMobile,
}) => {
  const [activeTab, setActiveTab] = useState<'beads' | 'inventory'>('beads');
  const inventory = summarizeBeadInventory(items);

  return (
    <aside
      aria-label="Outils de perlage et inventaire"
      className="w-72 bg-white border-r border-[#E2E5EB] flex flex-col h-full shrink-0 select-none"
    >
      {/* Mobile Header */}
      {onCloseMobile && (
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#E2E5EB] lg:hidden">
          <span className="font-display text-sm font-semibold text-[#14181F]">
            Perles & Outils
          </span>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Fermer le panneau gauche"
            className="p-1.5 rounded-md text-[#64748B] hover:bg-[#F5F6F8]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Segmented Navigation Tabs */}
      <div className="p-3 border-b border-[#E2E5EB]">
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#F1F3F7] rounded-lg" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'beads'}
            onClick={() => setActiveTab('beads')}
            className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'beads'
                ? 'bg-white text-[#14181F] shadow-xs'
                : 'text-[#64748B] hover:text-[#14181F]'
            }`}
          >
            <Paintbrush className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Perles & Outils</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'inventory'}
            onClick={() => setActiveTab('inventory')}
            className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === 'inventory'
                ? 'bg-white text-[#14181F] shadow-xs'
                : 'text-[#64748B] hover:text-[#14181F]'
            }`}
          >
            <ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Inventaire ({items.length})</span>
          </button>
        </div>
      </div>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {activeTab === 'beads' ? (
          <>
            {/* Tool Mode Switcher */}
            <section aria-labelledby="tool-mode-heading" className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 id="tool-mode-heading" className="font-display text-xs font-semibold text-[#14181F]">
                  Outil actif
                </h2>
                <span className="text-[11px] text-[#64748B]">Sans superposition</span>
              </div>

              <div className="grid grid-cols-3 gap-1 p-1 bg-[#F1F3F7] rounded-lg">
                <button
                  type="button"
                  onClick={() => onChangeToolMode('draw')}
                  aria-pressed={toolMode === 'draw'}
                  className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    toolMode === 'draw'
                      ? 'bg-white text-[#1D4ED8] shadow-xs'
                      : 'text-[#475569] hover:text-[#14181F]'
                  }`}
                >
                  <Paintbrush className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Poser</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeToolMode('select')}
                  aria-pressed={toolMode === 'select'}
                  className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    toolMode === 'select'
                      ? 'bg-white text-[#1D4ED8] shadow-xs'
                      : 'text-[#475569] hover:text-[#14181F]'
                  }`}
                >
                  <MousePointer2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sélection</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeToolMode('erase')}
                  aria-pressed={toolMode === 'erase'}
                  className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    toolMode === 'erase'
                      ? 'bg-white text-[#DC2626] shadow-xs'
                      : 'text-[#475569] hover:text-[#14181F]'
                  }`}
                >
                  <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Gomme</span>
                </button>
              </div>
            </section>

            {/* Bead Shapes */}
            <section aria-labelledby="shapes-heading" className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 id="shapes-heading" className="font-display text-xs font-semibold text-[#14181F]">
                  Formes de perles
                </h2>
                <span className="text-[11px] text-[#64748B]">1 par case</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {SHAPE_CATALOG.map((shapeDef) => {
                  const isActive = activeShape === shapeDef.id;
                  return (
                    <button
                      key={shapeDef.id}
                      type="button"
                      onClick={() => onSelectShape(shapeDef.id)}
                      aria-pressed={isActive}
                      className={`group flex flex-col items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
                        isActive
                          ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                          : 'border-[#E2E5EB] bg-white hover:border-[#1D4ED8] hover:bg-[#F8FAFF]'
                      }`}
                    >
                      <svg
                        width="24"
                        height="24"
                        viewBox="-16 -16 32 32"
                        aria-hidden="true"
                      >
                        <path
                          d={getShapeSvgPath(shapeDef.id, 22)}
                          fill={isActive ? activeColor : '#334155'}
                          stroke="rgba(15,23,42,0.22)"
                          strokeWidth="1.2"
                        />
                      </svg>
                      <span className="text-[11px] font-medium text-[#14181F]">
                        {shapeDef.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Bead Color Palette */}
            <section aria-labelledby="bead-color-heading" className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 id="bead-color-heading" className="font-display text-xs font-semibold text-[#14181F]">
                  Couleur de perle
                </h2>
                <span className="font-mono-num text-[11px] text-[#64748B] uppercase">
                  {activeColor}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {CURATED_BEAD_PALETTE.map((hex) => {
                  const selected = activeColor.toLowerCase() === hex.toLowerCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`Couleur de perle ${hex}`}
                      onClick={() => onSelectColor(hex)}
                      className={`w-6 h-6 rounded-full border transition-transform ${
                        selected
                          ? 'border-[#1D4ED8] ring-2 ring-[#1D4ED8]/30 scale-110'
                          : 'border-[#CBD5E1] hover:scale-105'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  );
                })}

                <label className="inline-flex items-center gap-1 px-2 h-6 rounded-md border border-[#E2E5EB] bg-[#F8FAFC] hover:bg-[#F1F5F9] cursor-pointer text-[11px] font-medium text-[#334155]">
                  <input
                    type="color"
                    value={activeColor}
                    onChange={(e) => onSelectColor(e.target.value)}
                    className="sr-only"
                  />
                  <span
                    className="w-3 h-3 rounded-full border border-black/15"
                    style={{ backgroundColor: activeColor }}
                  />
                  <span>Autre</span>
                </label>
              </div>
            </section>

            <div className="h-px bg-[#E2E5EB]" />

            {/* Fill Empty Cells with Motif */}
            <section aria-labelledby="autofill-heading" className="space-y-2.5">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                <h2 id="autofill-heading" className="font-display text-xs font-semibold text-[#14181F]">
                  Remplir les cases vides
                </h2>
              </div>
              <p className="text-[11px] text-[#64748B] leading-snug">
                Complète uniquement les cases libres du patron sans recouvrir vos perles existantes.
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => onFillEmptyMotif('grid')}
                  className="py-1.5 px-2 rounded-md border border-[#E2E5EB] bg-[#F8FAFC] hover:border-[#1D4ED8] hover:bg-[#EFF6FF] text-[11px] font-medium text-[#14181F] transition-colors"
                >
                  Grille
                </button>
                <button
                  type="button"
                  onClick={() => onFillEmptyMotif('brick')}
                  className="py-1.5 px-2 rounded-md border border-[#E2E5EB] bg-[#F8FAFC] hover:border-[#1D4ED8] hover:bg-[#EFF6FF] text-[11px] font-medium text-[#14181F] transition-colors"
                >
                  Quinconce
                </button>
                <button
                  type="button"
                  onClick={() => onFillEmptyMotif('mirror')}
                  className="py-1.5 px-2 rounded-md border border-[#E2E5EB] bg-[#F8FAFC] hover:border-[#1D4ED8] hover:bg-[#EFF6FF] text-[11px] font-medium text-[#14181F] transition-colors"
                >
                  Miroir
                </button>
              </div>
            </section>

            <div className="h-px bg-[#E2E5EB]" />

            {/* Image Import */}
            <section aria-labelledby="import-section-heading" className="space-y-2">
              <h2 id="import-section-heading" className="font-display text-xs font-semibold text-[#14181F]">
                Motif ou image personnelle
              </h2>
              <button
                type="button"
                onClick={onImportClick}
                className="w-full flex flex-col items-center justify-center gap-1.5 py-3.5 px-3 rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] hover:border-[#1D4ED8] hover:bg-[#EFF6FF]/60 transition-colors text-center focus-visible:outline-2 focus-visible:outline-[#1D4ED8]"
              >
                <ImagePlus className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
                <span className="text-xs font-medium text-[#14181F]">
                  Importer PNG, JPG ou SVG
                </span>
                <span className="text-[11px] text-[#64748B]">
                  Rogner puis pixeliser sur la grille
                </span>
              </button>
            </section>
          </>
        ) : (
          <section aria-labelledby="inventory-heading" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 id="inventory-heading" className="font-display text-xs font-semibold text-[#14181F]">
                  Perles utilisées
                </h2>
                <p className="font-mono-num text-[11px] text-[#64748B]">
                  {items.length} élément{items.length > 1 ? 's' : ''} · {activeCellCount} cases actives
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenTemplates}
                className="text-[11px] font-medium text-[#1D4ED8] hover:underline"
              >
                Patrons
              </button>
            </div>

            {items.length > 0 && (
              <button
                type="button"
                onClick={onClearGrid}
                className="w-full py-1.5 px-3 rounded-md border border-[#FECACA] bg-[#FEF2F2] text-xs font-medium text-[#DC2626] hover:bg-[#FEE2E2] transition-colors"
              >
                Vider toute la grille
              </button>
            )}

            {inventory.length === 0 ? (
              <div className="py-6 px-3 text-center border border-[#E2E5EB] rounded-lg bg-[#F8FAFC]">
                <p className="text-xs text-[#475569] mb-3">
                  Aucune perle posée sur ce patron.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('beads')}
                  className="px-3 py-1.5 rounded-md text-xs font-medium bg-[#1D4ED8] text-white hover:bg-[#1E40AF]"
                >
                  Poser des perles
                </button>
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <h3 className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wide">
                    Récapitulatif par type
                  </h3>
                  <ul className="space-y-1">
                    {inventory.map((entry) => (
                      <li
                        key={entry.key}
                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border border-[#E2E5EB] bg-[#F8FAFC] text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {entry.kind === 'shape' ? (
                            <svg width="16" height="16" viewBox="-12 -12 24 24" className="shrink-0" aria-hidden="true">
                              <path
                                d={getShapeSvgPath(entry.shape ?? 'circle', 16)}
                                fill={entry.color}
                                stroke="rgba(15,23,42,0.22)"
                                strokeWidth="1"
                              />
                            </svg>
                          ) : (
                            <span className="w-4 h-4 rounded-sm bg-[#1D4ED8]/15 border border-[#1D4ED8]/40 shrink-0" />
                          )}
                          <span className="truncate text-[#14181F] font-medium">
                            {entry.label}
                          </span>
                        </div>
                        <span className="font-mono-num text-xs font-semibold text-[#1D4ED8] shrink-0">
                          ×{entry.count}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-[#E2E5EB]">
                  <h3 className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wide">
                    Cases occupées
                  </h3>
                  <ul className="space-y-1 max-h-64 overflow-y-auto pr-1">
                    {items.map((item) => {
                      const isSelected = item.id === selectedItemId;
                      return (
                        <li
                          key={item.id}
                          className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-md border text-xs ${
                            isSelected
                              ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                              : 'border-[#E2E5EB] bg-white hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onSelectItem(item.id)}
                            className="flex items-center gap-2 flex-1 min-w-0 text-left"
                          >
                            {item.kind === 'image' && item.imageSrc ? (
                              <img
                                src={item.imageSrc}
                                alt=""
                                referrerPolicy="no-referrer"
                                className="w-5 h-5 rounded object-cover border border-[#E2E5EB] shrink-0"
                              />
                            ) : (
                              <svg width="16" height="16" viewBox="-12 -12 24 24" className="shrink-0" aria-hidden="true">
                                <path
                                  d={getShapeSvgPath(item.shape ?? 'circle', 16)}
                                  fill={item.color}
                                  stroke="rgba(15,23,42,0.22)"
                                  strokeWidth="1"
                                />
                              </svg>
                            )}
                            <span className="truncate text-[#14181F]">{item.name}</span>
                            <span className="font-mono-num text-[10px] text-[#64748B] shrink-0">
                              C{item.col}·L{item.row}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteItem(item.id)}
                            aria-label={`Supprimer ${item.name} colonne ${item.col} ligne ${item.row}`}
                            className="p-1 rounded text-[#94A3B8] hover:text-[#DC2626]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </>
            )}
          </section>
        )}
      </div>
    </aside>
  );
};
