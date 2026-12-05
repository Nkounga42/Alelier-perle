import React from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  BeadItem,
  GridCellCoord,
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
  selectedCells: GridCellCoord[];
  selectedItems: BeadItem[];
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
  onUpdateSelectedItems: (
    patch: Partial<Pick<BeadItem, 'shape' | 'color' | 'cellScale' | 'rotation' | 'opacity' | 'name'>>,
    recordHistory?: boolean
  ) => void;
  onMoveSelectedByDelta: (dCol: number, dRow: number, silentIfBlocked?: boolean) => boolean;
  onFillSelectedCells: () => void;
  onDeleteSelectedItems: () => void;
  onClearSelection: () => void;
  onCommitHistory: () => void;
  onDeleteItem: (id: string) => void;
  onChangeBackground: (color: string) => void;
  onChangeGridSize: (gridCols: number, gridRows: number, commit?: boolean) => void;
  onToggleThreads: () => void;
  onOpenTemplates: () => void;
  onCloseMobile?: () => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  selectedCells,
  selectedItems,
  backgroundColor,
  gridCols,
  gridRows,
  activeCellCount,
  template,
  showThreads,
  onAttemptPlacementUpdate,
  onUpdateItem,
  onUpdateSelectedItems,
  onMoveSelectedByDelta,
  onFillSelectedCells,
  onDeleteSelectedItems,
  onClearSelection,
  onCommitHistory,
  onDeleteItem,
  onChangeBackground,
  onChangeGridSize,
  onToggleThreads,
  onOpenTemplates,
  onCloseMobile,
}) => {
  const singleSelectedItem =
    selectedItems.length === 1 &&
    selectedCells.length <= selectedItems[0].colSpan * selectedItems[0].rowSpan
      ? selectedItems[0]
      : null;
  const selectedItem = singleSelectedItem;

  const isMultiMode = selectedCells.length > 0 && !singleSelectedItem;

  const occupiedSelectedCellCount = selectedItems.reduce(
    (sum, item) => sum + item.colSpan * item.rowSpan,
    0
  );
  const emptySelectedCount = Math.max(
    0,
    selectedCells.length - occupiedSelectedCellCount
  );

  const firstSelectedShapeItem =
    selectedItems.find((item) => item.kind === 'shape') ?? null;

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

  const handleNudge = (dCol: number, dRow: number) => {
    if (onMoveSelectedByDelta(dCol, dRow, false)) {
      onCommitHistory();
    }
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
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={onClearSelection}
                  aria-label="Désélectionner"
                  title="Désélectionner"
                  className="p-2 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#14181F] transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteItem(selectedItem.id)}
                  aria-label={`Supprimer ${selectedItem.name}`}
                  className="p-2 rounded-lg text-[#DC2626] hover:bg-[#FEF2F2] transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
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
        ) : isMultiMode ? (
          <>
            {/* Multi-Cell Selection Header */}
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E2E5EB]">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#1D4ED8]">
                  Sélection multiple
                </p>
                <h2 className="font-display text-sm font-semibold text-[#14181F] truncate">
                  {selectedCells.length} case{selectedCells.length > 1 ? 's' : ''} sélectionnée{selectedCells.length > 1 ? 's' : ''}
                </h2>
                <p className="text-[11px] text-[#64748B] font-mono-num">
                  {selectedItems.length} perle{selectedItems.length > 1 ? 's' : ''} · {emptySelectedCount} libre{emptySelectedCount > 1 ? 's' : ''}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={onClearSelection}
                  aria-label="Tout désélectionner"
                  title="Tout désélectionner"
                  className="p-2 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#14181F] transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
                {selectedItems.length > 0 && (
                  <button
                    type="button"
                    onClick={onDeleteSelectedItems}
                    aria-label="Supprimer les perles sélectionnées"
                    className="p-2 rounded-lg text-[#DC2626] hover:bg-[#FEF2F2] transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Fill Empty Cells in Selection */}
            {emptySelectedCount > 0 && (
              <button
                type="button"
                onClick={onFillSelectedCells}
                className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-xs font-semibold text-white transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  Remplir les cases libres ({emptySelectedCount})
                </span>
              </button>
            )}

            {selectedItems.length > 0 && (
              <>
                {/* Group Nudge Controls */}
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-xs font-semibold text-[#14181F]">
                      Déplacer la sélection
                    </h3>
                    <span className="text-[11px] text-[#64748B]">Sans superposition</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleNudge(-1, 0)}
                      aria-label="Déplacer d'une case vers la gauche"
                      className="flex items-center justify-center py-2 rounded-md border border-[#E2E5EB] bg-[#F8FAFC] hover:border-[#1D4ED8] hover:bg-[#EFF6FF] text-[#334155] hover:text-[#1D4ED8] transition-colors"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNudge(0, -1)}
                      aria-label="Déplacer d'une case vers le haut"
                      className="flex items-center justify-center py-2 rounded-md border border-[#E2E5EB] bg-[#F8FAFC] hover:border-[#1D4ED8] hover:bg-[#EFF6FF] text-[#334155] hover:text-[#1D4ED8] transition-colors"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNudge(0, 1)}
                      aria-label="Déplacer d'une case vers le bas"
                      className="flex items-center justify-center py-2 rounded-md border border-[#E2E5EB] bg-[#F8FAFC] hover:border-[#1D4ED8] hover:bg-[#EFF6FF] text-[#334155] hover:text-[#1D4ED8] transition-colors"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNudge(1, 0)}
                      aria-label="Déplacer d'une case vers la droite"
                      className="flex items-center justify-center py-2 rounded-md border border-[#E2E5EB] bg-[#F8FAFC] hover:border-[#1D4ED8] hover:bg-[#EFF6FF] text-[#334155] hover:text-[#1D4ED8] transition-colors"
                    >
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </section>

                {/* Batch Shape & Color */}
                {firstSelectedShapeItem && (
                  <section className="space-y-4 pt-3 border-t border-[#E2E5EB]">
                    <div className="space-y-2">
                      <h3 className="font-display text-xs font-semibold text-[#14181F]">
                        Forme des perles sélectionnées
                      </h3>
                      <div className="grid grid-cols-4 gap-1.5">
                        {SHAPE_CATALOG.map((shapeDef) => {
                          const allSame = selectedItems
                            .filter((i) => i.kind === 'shape')
                            .every((i) => i.shape === shapeDef.id);
                          return (
                            <button
                              key={shapeDef.id}
                              type="button"
                              title={shapeDef.label}
                              aria-label={`Appliquer ${shapeDef.label} à la sélection`}
                              onClick={() =>
                                onUpdateSelectedItems(
                                  { shape: shapeDef.id as ShapeKind, name: shapeDef.label },
                                  true
                                )
                              }
                              className={`flex items-center justify-center p-2 rounded-md border transition-colors ${
                                allSame
                                  ? 'border-[#1D4ED8] bg-[#EFF6FF]'
                                  : 'border-[#E2E5EB] bg-white hover:bg-[#F8FAFC]'
                              }`}
                            >
                              <svg width="18" height="18" viewBox="-14 -14 28 28" aria-hidden="true">
                                <path
                                  d={getShapeSvgPath(shapeDef.id, 20)}
                                  fill={firstSelectedShapeItem.color}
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
                      <h3 className="font-display text-xs font-semibold text-[#14181F]">
                        Couleur des perles sélectionnées
                      </h3>
                      <div className="flex flex-wrap items-center gap-2">
                        {CURATED_BEAD_PALETTE.map((hex) => {
                          const allSame = selectedItems
                            .filter((i) => i.kind === 'shape')
                            .every((i) => i.color.toLowerCase() === hex.toLowerCase());
                          return (
                            <button
                              key={hex}
                              type="button"
                              aria-label={`Appliquer la couleur ${hex} à la sélection`}
                              onClick={() => onUpdateSelectedItems({ color: hex }, true)}
                              className={`w-6 h-6 rounded-full border transition-transform ${
                                allSame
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
                            value={firstSelectedShapeItem.color}
                            onChange={(e) =>
                              onUpdateSelectedItems({ color: e.target.value }, false)
                            }
                            onBlur={onCommitHistory}
                            className="sr-only"
                          />
                          <span
                            className="w-3 h-3 rounded-full border border-black/15"
                            style={{ backgroundColor: firstSelectedShapeItem.color }}
                          />
                          <span>Autre</span>
                        </label>
                      </div>
                    </div>
                  </section>
                )}

                {/* Batch Scale, Rotation & Opacity */}
                <section className="space-y-3.5 pt-3 border-t border-[#E2E5EB]">
                  <h3 className="font-display text-xs font-semibold text-[#14181F]">
                    Réglages groupés
                  </h3>
                  <SliderField
                    id="multi-cell-scale"
                    label="Taille dans la case"
                    value={selectedItems[0].cellScale}
                    min={30}
                    max={100}
                    unit="%"
                    onChange={(val) =>
                      onUpdateSelectedItems({ cellScale: val }, false)
                    }
                    onCommit={onCommitHistory}
                  />
                  <SliderField
                    id="multi-rotation"
                    label="Rotation"
                    value={selectedItems[0].rotation}
                    min={-180}
                    max={180}
                    unit="°"
                    onChange={(val) =>
                      onUpdateSelectedItems({ rotation: val }, false)
                    }
                    onCommit={onCommitHistory}
                  />
                  <SliderField
                    id="multi-opacity"
                    label="Opacité"
                    value={selectedItems[0].opacity}
                    min={10}
                    max={100}
                    unit="%"
                    onChange={(val) =>
                      onUpdateSelectedItems({ opacity: val }, false)
                    }
                    onCommit={onCommitHistory}
                  />
                </section>
              </>
            )}
          </>
        ) : (
          <div className="py-4 px-3 rounded-lg border border-[#E2E5EB] bg-[#F8FAFC] text-xs text-[#475569] leading-relaxed">
            Cliquez sur une case active du patron pour poser une perle, ou passez en mode « Sélection » pour sélectionner une ou plusieurs cases (clic ou glisser-déposer).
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
            max={48}
            unit=" col."
            onChange={(val) => onChangeGridSize(val, gridRows, false)}
            onCommit={onCommitHistory}
          />

          <SliderField
            id="inspector-grid-rows"
            label="Lignes du patron"
            value={gridRows}
            min={5}
            max={48}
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
