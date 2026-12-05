import React from 'react';
import { RotateCcw, Trash2, X } from 'lucide-react';
import {
  BeadItem,
  ImageColorAdjustments,
  PatronTemplate,
  ShapeKind,
} from '../types/studio';
import {
  areAdjustmentsDefault,
  BACKGROUND_SWATCHES,
  CURATED_BEAD_PALETTE,
  DEFAULT_IMAGE_ADJUSTMENTS,
  getShapeSvgPath,
  SHAPE_CATALOG,
} from '../utils/patternEngine';

interface InspectorPanelProps {
  selectedItem: BeadItem | null;
  backgroundColor: string;
  gridCols: number;
  gridRows: number;
  activeCellCount: number;
  template: PatronTemplate;
  showThreads: boolean;
  onAttemptPlacementUpdate: (
    id: string,
    patch: Partial<Pick<BeadItem, 'col' | 'row' | 'colSpan' | 'rowSpan'>>,
    recordHistory?: boolean
  ) => void;
  onUpdateItem: (id: string, patch: Partial<BeadItem>, recordHistory?: boolean) => void;
  onCommitHistory: () => void;
  onDeleteItem: (id: string) => void;
  onChangeBackground: (color: string) => void;
  onChangeGridSize: (gridCols: number, gridRows: number, commit?: boolean) => void;
  onToggleThreads: () => void;
  onOpenTemplates: () => void;
  onCloseMobile?: () => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  selectedItem,
  backgroundColor,
  gridCols,
  gridRows,
  activeCellCount,
  template,
  showThreads,
  onAttemptPlacementUpdate,
  onUpdateItem,
  onCommitHistory,
  onDeleteItem,
  onChangeBackground,
  onChangeGridSize,
  onToggleThreads,
  onOpenTemplates,
  onCloseMobile,
}) => {
  const handleAdjustmentChange = (
    key: keyof ImageColorAdjustments,
    value: number
  ) => {
    if (!selectedItem) return;
    onUpdateItem(
      selectedItem.id,
      {
        imageAdjustments: {
          ...selectedItem.imageAdjustments,
          [key]: value,
        },
      },
      false
    );
  };

  const handleResetAdjustments = () => {
    if (!selectedItem) return;
    onUpdateItem(
      selectedItem.id,
      {
        imageAdjustments: { ...DEFAULT_IMAGE_ADJUSTMENTS },
      },
      true
    );
  };

  return (
    <aside
      aria-label="Panneau de réglages"
      className="w-80 bg-white border-l border-[#E2E5EB] flex flex-col h-full shrink-0"
    >
      {/* Mobile Header */}
      {onCloseMobile && (
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#E2E5EB] lg:hidden">
          <span className="font-display text-sm font-semibold text-[#14181F]">Réglages</span>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Fermer le panneau de réglages"
            className="p-1.5 rounded-md text-[#64748B] hover:bg-[#F5F6F8]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {selectedItem ? (
          <>
            {/* Selected Item Header */}
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E2E5EB]">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#64748B]">
                  {selectedItem.kind === 'image' ? 'Image sélectionnée' : 'Perle sélectionnée'}
                </p>
                <h2 className="font-display text-sm font-semibold text-[#14181F] truncate">
                  {selectedItem.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onDeleteItem(selectedItem.id)}
                aria-label={`Supprimer ${selectedItem.name}`}
                className="p-2 rounded-lg text-[#DC2626] hover:bg-[#FEF2F2] transition-colors shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            {/* Grid-based Dimensions and Placement (Strict no-overlap) */}
            <section className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-xs font-semibold text-[#14181F]">
                  Dimensions et placement
                </h3>
                <span className="text-[11px] text-[#64748B]">Sans superposition</span>
              </div>

              <SliderField
                id="inspector-col"
                label="Placement (colonne)"
                value={selectedItem.col}
                min={1}
                max={Math.max(1, gridCols - selectedItem.colSpan + 1)}
                unit=" col"
                onChange={(val) =>
                  onAttemptPlacementUpdate(selectedItem.id, { col: val }, false)
                }
                onCommit={onCommitHistory}
              />

              <SliderField
                id="inspector-row"
                label="Placement (ligne)"
                value={selectedItem.row}
                min={1}
                max={Math.max(1, gridRows - selectedItem.rowSpan + 1)}
                unit=" lig"
                onChange={(val) =>
                  onAttemptPlacementUpdate(selectedItem.id, { row: val }, false)
                }
                onCommit={onCommitHistory}
              />

              {selectedItem.kind === 'image' && (
                <>
                  <SliderField
                    id="inspector-colspan"
                    label="Largeur (colonnes)"
                    value={selectedItem.colSpan}
                    min={1}
                    max={Math.max(1, gridCols - selectedItem.col + 1)}
                    unit=" col."
                    onChange={(val) =>
                      onAttemptPlacementUpdate(selectedItem.id, { colSpan: val }, false)
                    }
                    onCommit={onCommitHistory}
                  />

                  <SliderField
                    id="inspector-rowspan"
                    label="Hauteur (lignes)"
                    value={selectedItem.rowSpan}
                    min={1}
                    max={Math.max(1, gridRows - selectedItem.row + 1)}
                    unit=" lig."
                    onChange={(val) =>
                      onAttemptPlacementUpdate(selectedItem.id, { rowSpan: val }, false)
                    }
                    onCommit={onCommitHistory}
                  />
                </>
              )}

              <SliderField
                id="inspector-cell-scale"
                label="Taille dans la case"
                value={selectedItem.cellScale}
                min={30}
                max={100}
                unit="%"
                onChange={(val) =>
                  onUpdateItem(selectedItem.id, { cellScale: val }, false)
                }
                onCommit={onCommitHistory}
              />

              <SliderField
                id="inspector-rotation"
                label="Rotation"
                value={selectedItem.rotation}
                min={-180}
                max={180}
                unit="°"
                onChange={(val) =>
                  onUpdateItem(selectedItem.id, { rotation: val }, false)
                }
                onCommit={onCommitHistory}
              />

              <SliderField
                id="inspector-opacity"
                label="Opacité"
                value={selectedItem.opacity}
                min={10}
                max={100}
                unit="%"
                onChange={(val) =>
                  onUpdateItem(selectedItem.id, { opacity: val }, false)
                }
                onCommit={onCommitHistory}
              />
            </section>

            {/* Shape + Color OR Color Adjustments for Imported Images */}
            {selectedItem.kind === 'shape' ? (
              <section className="space-y-4 pt-3 border-t border-[#E2E5EB]">
                <div className="space-y-2">
                  <h3 className="font-display text-xs font-semibold text-[#14181F]">
                    Forme de la perle
                  </h3>
                  <div className="grid grid-cols-4 gap-1.5">
                    {SHAPE_CATALOG.map((shapeDef) => {
                      const active = selectedItem.shape === shapeDef.id;
                      return (
                        <button
                          key={shapeDef.id}
                          type="button"
                          title={shapeDef.label}
                          aria-label={`Changer en ${shapeDef.label}`}
                          onClick={() =>
                            onUpdateItem(
                              selectedItem.id,
                              { shape: shapeDef.id as ShapeKind, name: shapeDef.label },
                              true
                            )
                          }
                          className={`flex items-center justify-center p-2 rounded-md border transition-colors ${
                            active
                              ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                              : 'border-[#E2E5EB] bg-white hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <svg width="18" height="18" viewBox="-14 -14 28 28" aria-hidden="true">
                            <path
                              d={getShapeSvgPath(shapeDef.id, 20)}
                              fill={selectedItem.color}
                              stroke="rgba(15,23,42,0.22)"
                              strokeWidth="1.2"
                            />
                          </svg>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-xs font-semibold text-[#14181F]">
                      Couleur de la perle
                    </h3>
                    <span className="font-mono-num text-[11px] text-[#64748B] uppercase">
                      {selectedItem.color}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {CURATED_BEAD_PALETTE.map((hex) => {
                      const active = selectedItem.color.toLowerCase() === hex.toLowerCase();
                      return (
                        <button
                          key={hex}
                          type="button"
                          aria-label={`Choisir la couleur ${hex}`}
                          onClick={() =>
                            onUpdateItem(selectedItem.id, { color: hex }, true)
                          }
                          className={`w-6 h-6 rounded-full border transition-transform ${
                            active
                              ? 'border-[#1D4ED8] ring-2 ring-[#1D4ED8]/25 scale-110'
                              : 'border-[#CBD5E1] hover:scale-105'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      );
                    })}

                    <label
                      className="inline-flex items-center gap-1.5 px-2.5 h-6 rounded-md border border-[#E2E5EB] bg-[#F8FAFC] hover:bg-[#F1F5F9] cursor-pointer text-[11px] font-medium text-[#334155]"
                      title="Sélecteur de couleur libre"
                    >
                      <input
                        type="color"
                        value={selectedItem.color}
                        onChange={(e) =>
                          onUpdateItem(selectedItem.id, { color: e.target.value }, false)
                        }
                        onBlur={onCommitHistory}
                        className="sr-only"
                      />
                      <span
                        className="w-3 h-3 rounded-full border border-black/15"
                        style={{ backgroundColor: selectedItem.color }}
                      />
                      <span>Autre</span>
                    </label>
                  </div>
                </div>
              </section>
            ) : (
              <section className="space-y-3.5 pt-2 border-t border-[#E2E5EB]">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-xs font-semibold text-[#14181F]">
                    Ajustement des couleurs
                  </h3>
                  <button
                    type="button"
                    onClick={handleResetAdjustments}
                    disabled={areAdjustmentsDefault(selectedItem.imageAdjustments)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-[#1D4ED8] hover:bg-[#EFF6FF] disabled:opacity-40 disabled:pointer-events-none transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    <span>Réinitialiser</span>
                  </button>
                </div>

                <SliderField
                  id="inspector-brightness"
                  label="Luminosité"
                  value={selectedItem.imageAdjustments.brightness}
                  min={20}
                  max={200}
                  unit="%"
                  onChange={(val) => handleAdjustmentChange('brightness', val)}
                  onCommit={onCommitHistory}
                />

                <SliderField
                  id="inspector-contrast"
                  label="Contraste"
                  value={selectedItem.imageAdjustments.contrast}
                  min={20}
                  max={200}
                  unit="%"
                  onChange={(val) => handleAdjustmentChange('contrast', val)}
                  onCommit={onCommitHistory}
                />

                <SliderField
                  id="inspector-saturation"
                  label="Saturation"
                  value={selectedItem.imageAdjustments.saturation}
                  min={0}
                  max={200}
                  unit="%"
                  onChange={(val) => handleAdjustmentChange('saturation', val)}
                  onCommit={onCommitHistory}
                />

                <SliderField
                  id="inspector-hue"
                  label="Teinte"
                  value={selectedItem.imageAdjustments.hue}
                  min={-180}
                  max={180}
                  unit="°"
                  onChange={(val) => handleAdjustmentChange('hue', val)}
                  onCommit={onCommitHistory}
                />
              </section>
            )}
          </>
        ) : (
          <div className="py-4 px-3 rounded-lg border border-[#E2E5EB] bg-[#F8FAFC] text-xs text-[#475569] leading-relaxed">
            Cliquez sur une case active du patron pour poser une perle, ou passez en mode « Sélection » pour déplacer ou ajuster un élément sans superposition.
          </div>
        )}

        {/* Canvas Grid & Object Mask Settings */}
        <section className="space-y-3.5 pt-4 border-t border-[#E2E5EB]">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-xs font-semibold text-[#14181F]">
              Grille et forme de l’objet
            </h3>
            <button
              type="button"
              onClick={onOpenTemplates}
              className="text-[11px] font-medium text-[#1D4ED8] hover:underline"
            >
              Changer
            </button>
          </div>

          <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E5EB] space-y-1">
            <div className="text-xs font-medium text-[#14181F]">{template.name}</div>
            <div className="text-[11px] text-[#64748B] font-mono-num">
              {gridCols} col. × {gridRows} lig. · {activeCellCount} cases · Perles {template.beadSizeMm} mm
            </div>
          </div>

          <SliderField
            id="inspector-grid-cols"
            label="Colonnes du patron"
            value={gridCols}
            min={5}
            max={20}
            unit=" col."
            onChange={(val) => onChangeGridSize(val, gridRows, false)}
            onCommit={onCommitHistory}
          />

          <SliderField
            id="inspector-grid-rows"
            label="Lignes du patron"
            value={gridRows}
            min={5}
            max={20}
            unit=" lig."
            onChange={(val) => onChangeGridSize(gridCols, val, false)}
            onCommit={onCommitHistory}
          />

          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[#334155]">Fond des cases</span>
              <span className="font-mono-num text-[11px] text-[#64748B] uppercase">
                {backgroundColor}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {BACKGROUND_SWATCHES.map((hex) => {
                const active = backgroundColor.toLowerCase() === hex.toLowerCase();
                return (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Fond ${hex}`}
                    onClick={() => onChangeBackground(hex)}
                    className={`w-6 h-6 rounded-md border transition-transform ${
                      active
                        ? 'border-[#1D4ED8] ring-2 ring-[#1D4ED8]/25 scale-105'
                        : 'border-[#CBD5E1] hover:scale-105'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                );
              })}
              <label className="inline-flex items-center gap-1 px-2 h-6 rounded-md border border-[#E2E5EB] bg-white hover:bg-[#F8FAFC] cursor-pointer text-[11px] text-[#334155]">
                <input
                  type="color"
                  value={backgroundColor}
                  onChange={(e) => onChangeBackground(e.target.value)}
                  className="sr-only"
                />
                <span>Libre</span>
              </label>
            </div>
          </div>

          <label className="flex items-center justify-between gap-2 pt-1 cursor-pointer">
            <span className="text-xs text-[#334155]">Afficher les fils de perlage</span>
            <input
              type="checkbox"
              checked={showThreads}
              onChange={onToggleThreads}
              className="w-4 h-4 accent-[#1D4ED8] rounded"
            />
          </label>
        </section>
      </div>
    </aside>
  );
};

interface SliderFieldProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  onChange: (value: number) => void;
  onCommit: () => void;
}

const SliderField: React.FC<SliderFieldProps> = ({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  onChange,
  onCommit,
}) => {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-xs font-medium text-[#334155]">
          {label}
        </label>
        <span className="font-mono-num text-[11px] font-medium text-[#14181F]">
          {value}
          {unit}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onMouseUp={onCommit}
        onTouchEnd={onCommit}
        className="w-full studio-slider"
      />
    </div>
  );
};
