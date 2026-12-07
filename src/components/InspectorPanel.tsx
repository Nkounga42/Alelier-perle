import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowRightToLine,
  ArrowUp,
  Columns3,
  Contrast,
  Download,
  Droplets,
  GitCommitHorizontal,
  Grid3X3,
  MoveHorizontal,
  MoveVertical,
  Palette,
  Pencil,
  RotateCcw,
  Rows3,
  Scaling,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { DialOption, DialSliderDeck } from './DialSliderDeck';
import {
  BeadItem,
  GridCellCoord,
  ImageColorAdjustments,
  PatronTemplate,
  ShapeKind,
  WeavingType,
} from '../types/studio';
import {
  areAdjustmentsDefault,
  BACKGROUND_SWATCHES,
  computeBeadGridSize,
  DEFAULT_IMAGE_ADJUSTMENTS,
  getShapeSvgPath,
  GRID_SIZE_MAX,
  GRID_SIZE_MIN,
  SHAPE_CATALOG,
} from '../utils/patternEngine';
import { BeadColorPalette } from './BeadColorPalette';
import { WeavingTypeIllustration } from './WeavingTypeIllustration';

interface InspectorPanelProps {
  projectName: string;
  selectedCells: GridCellCoord[];
  selectedItems: BeadItem[];
  backgroundColor: string;
  gridCols: number;
  gridRows: number;
  activeCellCount: number;
  template: PatronTemplate;
  showGrid: boolean;
  showThreads: boolean;
  weavingType: WeavingType;
  colorHistory?: string[];
  onRenameProject: (nextName: string) => void;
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
  onChangeWeavingType: (weavingType: WeavingType) => void;
  onToggleGrid: () => void;
  onToggleThreads: () => void;
  onOpenTemplates: () => void;
  onOpenExportModal: () => void;
  onCloseMobile?: () => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  projectName,
  selectedCells,
  selectedItems,
  backgroundColor,
  gridCols,
  gridRows,
  activeCellCount,
  template,
  showGrid,
  showThreads,
  weavingType,
  colorHistory,
  onRenameProject,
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
  onChangeWeavingType,
  onToggleGrid,
  onToggleThreads,
  onOpenTemplates,
  onOpenExportModal,
  onCloseMobile,
}) => {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(projectName);
  const [realWidthCm, setRealWidthCm] = useState('');
  const [realHeightCm, setRealHeightCm] = useState('');
  const [beadSizeMm, setBeadSizeMm] = useState(String(template.beadSizeMm));
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setBeadSizeMm(String(template.beadSizeMm));
  }, [template.beadSizeMm]);

  useEffect(() => {
    if (!isEditingTitle) {
      setTitleDraft(projectName);
    }
  }, [projectName, isEditingTitle]);

  useEffect(() => {
    if (isEditingTitle) {
      window.setTimeout(() => {
        titleInputRef.current?.focus();
        titleInputRef.current?.select();
      }, 0);
    }
  }, [isEditingTitle]);

  const startEditingTitle = () => {
    setTitleDraft(projectName);
    setIsEditingTitle(true);
  };

  const commitTitleRename = () => {
    const trimmed = titleDraft.trim();
    setIsEditingTitle(false);
    if (!trimmed || trimmed === projectName) {
      setTitleDraft(projectName);
      return;
    }
    onRenameProject(trimmed);
  };

  const cancelTitleRename = () => {
    setIsEditingTitle(false);
    setTitleDraft(projectName);
  };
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
      className="w-80 bg-white shadow-[-1px_0_6px_rgba(15,23,42,0.04)] z-10 flex flex-col h-full shrink-0"
    >
      {/* Mobile Header */}
      {onCloseMobile && (
        <div className="flex items-center justify-between px-4 py-3 lg:hidden">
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
        {/* Primary Export Action (First in Réglages) */}
        <button
          type="button"
          onClick={() => {
            onCloseMobile?.();
            onOpenExportModal();
          }}
          data-testid="inspector-download-button"
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          <span>Télécharger</span>
        </button>

        {/* Project Name (Click to rename) */}
        <div className="space-y-1">
          <span className="block text-[11px] font-medium text-[#64748B]">
            Nom du projet
          </span>
          {isEditingTitle ? (
            <input
              ref={titleInputRef}
              type="text"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitleRename}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitTitleRename();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  cancelTitleRename();
                }
              }}
              aria-label="Nouveau titre du projet"
              data-testid="project-title-input"
              maxLength={80}
              className="w-full px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#14181F] bg-[#F5F6F8] ring-2 ring-[#1D4ED8] outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={startEditingTitle}
              aria-label={`Renommer le projet « ${projectName} »`}
              title="Cliquer pour renommer le projet"
              data-testid="project-title-button"
              className="w-full group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#F5F6F8] hover:bg-[#EFF6FF] text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#1D4ED8]"
            >
              <span className="font-display text-xs font-semibold text-[#14181F] truncate">
                {projectName}
              </span>
              <Pencil
                className="w-3.5 h-3.5 shrink-0 text-[#94A3B8] group-hover:text-[#1D4ED8] transition-colors"
                aria-hidden="true"
              />
            </button>
          )}
        </div>

        {selectedItem ? (
          <>
            {/* Selected Image Header (Perle sélectionnée header removed) */}
            {selectedItem.kind === 'image' && (
              <div className="flex items-center justify-between gap-2 pb-1">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[#64748B]">
                    Image sélectionnée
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
            )}

            {/* Grid-based Dimensions and Placement (Strict no-overlap) */}
            <section className="space-y-3.5 border rounded-md p-2  border-[#E5E7EB]">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-xs font-semibold text-[#14181F]">
                  Dimensions et placement
                </h3>
                <span className="text-[11px] text-[#64748B]">Sans superposition</span>
              </div>

              <div className="hidden lg:block">
                <DialSliderDeck
                  idPrefix="inspector-dims-desk"
                  options={[
                    {
                      id: 'col',
                      label: 'Placement (colonne)',
                      shortLabel: 'Colonne',
                      value: selectedItem.col,
                      defaultValue: 1,
                      min: 1,
                      max: Math.max(1, gridCols - selectedItem.colSpan + 1),
                      unit: ' col',
                      icon: <ArrowRightToLine className="w-4 h-4" aria-hidden="true" />,
                      onChange: (val) =>
                        onAttemptPlacementUpdate(selectedItem.id, { col: val }, false),
                      onCommit: onCommitHistory,
                    },
                    {
                      id: 'row',
                      label: 'Placement (ligne)',
                      shortLabel: 'Ligne',
                      value: selectedItem.row,
                      defaultValue: 1,
                      min: 1,
                      max: Math.max(1, gridRows - selectedItem.rowSpan + 1),
                      unit: ' lig',
                      icon: <ArrowDownToLine className="w-4 h-4" aria-hidden="true" />,
                      onChange: (val) =>
                        onAttemptPlacementUpdate(selectedItem.id, { row: val }, false),
                      onCommit: onCommitHistory,
                    },
                    ...(selectedItem.kind === 'image'
                      ? [
                          {
                            id: 'colSpan',
                            label: 'Largeur (colonnes)',
                            shortLabel: 'Largeur',
                            value: selectedItem.colSpan,
                            defaultValue: 1,
                            min: 1,
                            max: Math.max(1, gridCols - selectedItem.col + 1),
                            unit: ' col.',
                            icon: <MoveHorizontal className="w-4 h-4" aria-hidden="true" />,
                            onChange: (val: number) =>
                              onAttemptPlacementUpdate(selectedItem.id, { colSpan: val }, false),
                            onCommit: onCommitHistory,
                          },
                          {
                            id: 'rowSpan',
                            label: 'Hauteur (lignes)',
                            shortLabel: 'Hauteur',
                            value: selectedItem.rowSpan,
                            defaultValue: 1,
                            min: 1,
                            max: Math.max(1, gridRows - selectedItem.row + 1),
                            unit: ' lig.',
                            icon: <MoveVertical className="w-4 h-4" aria-hidden="true" />,
                            onChange: (val: number) =>
                              onAttemptPlacementUpdate(selectedItem.id, { rowSpan: val }, false),
                            onCommit: onCommitHistory,
                          },
                        ]
                      : []),
                    {
                      id: 'cellScale',
                      label: 'Taille dans la case',
                      shortLabel: 'Taille',
                      value: selectedItem.cellScale,
                      defaultValue: 84,
                      min: 30,
                      max: 100,
                      unit: '%',
                      icon: <Scaling className="w-4 h-4" aria-hidden="true" />,
                      onChange: (val) =>
                        onUpdateItem(selectedItem.id, { cellScale: val }, false),
                      onCommit: onCommitHistory,
                    },
                  ]}
                />
              </div>

              <div className="lg:hidden">
                <DialSliderDeck
                  idPrefix="inspector-dims-mob"
                  options={([
                    ...(selectedItem.kind === 'image'
                      ? [
                          {
                            id: 'colSpan',
                            label: 'Largeur (colonnes)',
                            shortLabel: 'Largeur',
                            value: selectedItem.colSpan,
                            defaultValue: 1,
                            min: 1,
                            max: Math.max(1, gridCols - selectedItem.col + 1),
                            unit: ' col.',
                            icon: <MoveHorizontal className="w-4 h-4" aria-hidden="true" />,
                            onChange: (val: number) =>
                              onAttemptPlacementUpdate(selectedItem.id, { colSpan: val }, false),
                            onCommit: onCommitHistory,
                          },
                          {
                            id: 'rowSpan',
                            label: 'Hauteur (lignes)',
                            shortLabel: 'Hauteur',
                            value: selectedItem.rowSpan,
                            defaultValue: 1,
                            min: 1,
                            max: Math.max(1, gridRows - selectedItem.row + 1),
                            unit: ' lig.',
                            icon: <MoveVertical className="w-4 h-4" aria-hidden="true" />,
                            onChange: (val: number) =>
                              onAttemptPlacementUpdate(selectedItem.id, { rowSpan: val }, false),
                            onCommit: onCommitHistory,
                          },
                        ]
                      : []),
                    {
                      id: 'cellScale',
                      label: 'Taille dans la case',
                      shortLabel: 'Taille',
                      value: selectedItem.cellScale,
                      defaultValue: 84,
                      min: 30,
                      max: 100,
                      unit: '%',
                      icon: <Scaling className="w-4 h-4" aria-hidden="true" />,
                      onChange: (val: number) =>
                        onUpdateItem(selectedItem.id, { cellScale: val }, false),
                      onCommit: onCommitHistory,
                    },
                  ] as DialOption[])}
                />
              </div>

              <RotationStepField
                id="inspector-rotation"
                value={selectedItem.rotation}
                onChange={(val) =>
                  onUpdateItem(selectedItem.id, { rotation: val }, true)
                }
              />
            </section>

            {/* Shape + Color OR Color Adjustments for Imported Images */}
            {selectedItem.kind === 'shape' ? (
              <section className="space-y-4 pt-2">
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
                          className={`flex items-center justify-center p-2 rounded-md transition-all ${
                            active
                              ? 'bg-[#EFF6FF] ring-2 ring-[#1D4ED8]/35'
                              : 'bg-[#F8FAFC] hover:bg-[#EFF6FF]/60'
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
                  <h3 className="font-display text-xs font-semibold text-[#14181F]">
                    Couleur de la perle
                  </h3>

                  <BeadColorPalette
                    color={selectedItem.color}
                    historySwatches={colorHistory}
                    onChange={(hex, commit = false) =>
                      onUpdateItem(selectedItem.id, { color: hex }, commit)
                    }
                    onCommit={onCommitHistory}
                    ariaLabelPrefix="Choisir la couleur"
                  />
                </div>
              </section>
            ) : (
              <section className="space-y-3.5 pt-2">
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

                <DialSliderDeck
                  idPrefix="inspector-color"
                  options={[
                    {
                      id: 'brightness',
                      label: 'Luminosité',
                      shortLabel: 'Luminosité',
                      value: selectedItem.imageAdjustments.brightness,
                      defaultValue: DEFAULT_IMAGE_ADJUSTMENTS.brightness,
                      min: 20,
                      max: 200,
                      unit: '%',
                      icon: <Sun className="w-4 h-4" aria-hidden="true" />,
                      onChange: (val) => handleAdjustmentChange('brightness', val),
                      onCommit: onCommitHistory,
                    },
                    {
                      id: 'contrast',
                      label: 'Contraste',
                      shortLabel: 'Contraste',
                      value: selectedItem.imageAdjustments.contrast,
                      defaultValue: DEFAULT_IMAGE_ADJUSTMENTS.contrast,
                      min: 20,
                      max: 200,
                      unit: '%',
                      icon: <Contrast className="w-4 h-4" aria-hidden="true" />,
                      onChange: (val) => handleAdjustmentChange('contrast', val),
                      onCommit: onCommitHistory,
                    },
                    {
                      id: 'saturation',
                      label: 'Saturation',
                      shortLabel: 'Saturation',
                      value: selectedItem.imageAdjustments.saturation,
                      defaultValue: DEFAULT_IMAGE_ADJUSTMENTS.saturation,
                      min: 0,
                      max: 200,
                      unit: '%',
                      icon: <Droplets className="w-4 h-4" aria-hidden="true" />,
                      onChange: (val) => handleAdjustmentChange('saturation', val),
                      onCommit: onCommitHistory,
                    },
                    {
                      id: 'hue',
                      label: 'Teinte',
                      shortLabel: 'Teinte',
                      value: selectedItem.imageAdjustments.hue,
                      defaultValue: DEFAULT_IMAGE_ADJUSTMENTS.hue,
                      min: -180,
                      max: 180,
                      unit: '°',
                      icon: <Palette className="w-4 h-4" aria-hidden="true" />,
                      onChange: (val) => handleAdjustmentChange('hue', val),
                      onCommit: onCommitHistory,
                    },
                  ]}
                />
              </section>
            )}
          </>
        ) : isMultiMode ? (
          <>
            {/* Multi-Cell Selection Header */}
            <div className="flex items-center bg-[] justify-between gap-2 pb-1">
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
                      className="flex items-center justify-center py-2 rounded-md bg-[#F5F6F8] hover:bg-[#EFF6FF] text-[#334155] hover:text-[#1D4ED8] transition-colors"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNudge(0, -1)}
                      aria-label="Déplacer d'une case vers le haut"
                      className="flex items-center justify-center py-2 rounded-md bg-[#F5F6F8] hover:bg-[#EFF6FF] text-[#334155] hover:text-[#1D4ED8] transition-colors"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNudge(0, 1)}
                      aria-label="Déplacer d'une case vers le bas"
                      className="flex items-center justify-center py-2 rounded-md bg-[#F5F6F8] hover:bg-[#EFF6FF] text-[#334155] hover:text-[#1D4ED8] transition-colors"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNudge(1, 0)}
                      aria-label="Déplacer d'une case vers la droite"
                      className="flex items-center justify-center py-2 rounded-md bg-[#F5F6F8] hover:bg-[#EFF6FF] text-[#334155] hover:text-[#1D4ED8] transition-colors"
                    >
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </section>

                {/* Batch Shape & Color */}
                {firstSelectedShapeItem && (
                  <section className="space-y-4 pt-2">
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
                              className={`flex items-center justify-center p-2 rounded-md transition-all ${
                                allSame
                                  ? 'bg-[#EFF6FF] ring-2 ring-[#1D4ED8]/35'
                                  : 'bg-[#F8FAFC] hover:bg-[#EFF6FF]/60'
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
                      <BeadColorPalette
                        color={firstSelectedShapeItem.color}
                        historySwatches={colorHistory}
                        onChange={(hex, commit = false) =>
                          onUpdateSelectedItems({ color: hex }, commit)
                        }
                        onCommit={onCommitHistory}
                        ariaLabelPrefix="Appliquer la couleur"
                      />
                    </div>
                  </section>
                )}

                {/* Batch Scale & Rotation */}
                <section className="space-y-3.5 pt-2">
                  <h3 className="font-display text-xs font-semibold text-[#14181F]">
                    Réglages groupés
                  </h3>
                  <DialSliderDeck
                    idPrefix="multi-scale"
                    options={[
                      {
                        id: 'cellScale',
                        label: 'Taille dans la case',
                        shortLabel: 'Taille',
                        value: selectedItems[0].cellScale,
                        defaultValue: 84,
                        min: 30,
                        max: 100,
                        unit: '%',
                        icon: <Scaling className="w-4 h-4" aria-hidden="true" />,
                        onChange: (val) =>
                          onUpdateSelectedItems({ cellScale: val }, false),
                        onCommit: onCommitHistory,
                      },
                    ]}
                  />
                  <RotationStepField
                    id="multi-rotation"
                    value={selectedItems[0].rotation}
                    onChange={(val) =>
                      onUpdateSelectedItems({ rotation: val }, true)
                    }
                  />
                </section>
              </>
            )}
          </>
        ) : (
          <div className="py-4 px-3 rounded-lg bg-[#F5F6F8] text-xs text-[#475569] leading-relaxed">
            Cliquez sur une case active du patron pour poser une perle, ou passez en mode « Sélection » pour sélectionner une ou plusieurs cases (clic ou glisser-déposer).
          </div>
        )}

        {/* Canvas Grid & Object Mask Settings */}
        <section className="space-y-3.5 pt-2">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-xs font-semibold text-[#14181F]">
              Grille et forme de l’objet
            </h3> 
          </div>

          <div className="p-2.5 rounded-lg bg-[#F5F6F8] space-y-1">
            <div className="text-xs font-medium text-[#14181F]">{template.name}</div>
            <div className="text-[11px] text-[#64748B] font-mono-num">
              {gridCols} col. × {gridRows} lig. · {activeCellCount} cases · Perles {template.beadSizeMm} mm
            </div>
          </div>

          <DialSliderDeck
            idPrefix="inspector-grid"
            options={[
              {
                id: 'cols',
                label: 'Colonnes du patron',
                shortLabel: 'Colonnes',
                value: gridCols,
                defaultValue: template.defaultCols,
                min: GRID_SIZE_MIN,
                max: GRID_SIZE_MAX,
                unit: ' col.',
                icon: <Columns3 className="w-4 h-4" aria-hidden="true" />,
                onChange: (val) => onChangeGridSize(val, gridRows, false),
                onCommit: onCommitHistory,
              },
              {
                id: 'rows',
                label: 'Lignes du patron',
                shortLabel: 'Lignes',
                value: gridRows,
                defaultValue: template.defaultRows,
                min: GRID_SIZE_MIN,
                max: GRID_SIZE_MAX,
                unit: ' lig.',
                icon: <Rows3 className="w-4 h-4" aria-hidden="true" />,
                onChange: (val) => onChangeGridSize(gridCols, val, false),
                onCommit: onCommitHistory,
              },
            ]}
          />

          <div className="space-y-2 pt-1">
            <span className="block text-xs text-[#334155]">
              Depuis une taille réelle
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              <label className="space-y-1">
                <span className="block text-[10px] font-medium text-[#64748B]">
                  Largeur (cm)
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step={0.5}
                  value={realWidthCm}
                  onChange={(e) => setRealWidthCm(e.target.value)}
                  placeholder="ex. 12"
                  aria-label="Largeur réelle en centimètres"
                  data-testid="grid-real-width"
                  className="w-full px-2 py-1.5 text-xs text-center font-mono-num rounded-lg bg-[#F5F6F8] text-[#14181F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[10px] font-medium text-[#64748B]">
                  Hauteur (cm)
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step={0.5}
                  value={realHeightCm}
                  onChange={(e) => setRealHeightCm(e.target.value)}
                  placeholder="ex. 8"
                  aria-label="Hauteur réelle en centimètres"
                  data-testid="grid-real-height"
                  className="w-full px-2 py-1.5 text-xs text-center font-mono-num rounded-lg bg-[#F5F6F8] text-[#14181F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[10px] font-medium text-[#64748B]">
                  Perle Ø (mm)
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step={0.5}
                  value={beadSizeMm}
                  onChange={(e) => setBeadSizeMm(e.target.value)}
                  aria-label="Diamètre de la perle en millimètres"
                  data-testid="grid-bead-size"
                  className="w-full px-2 py-1.5 text-xs text-center font-mono-num rounded-lg bg-[#F5F6F8] text-[#14181F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={() => {
                const widthCm = parseFloat(realWidthCm);
                const heightCm = parseFloat(realHeightCm);
                const beadMm = parseFloat(beadSizeMm);
                if (
                  !Number.isFinite(widthCm) || widthCm <= 0 ||
                  !Number.isFinite(heightCm) || heightCm <= 0 ||
                  !Number.isFinite(beadMm) || beadMm <= 0
                ) {
                  return;
                }
                const { cols, rows } = computeBeadGridSize(
                  widthCm,
                  heightCm,
                  beadMm
                );
                onChangeGridSize(cols, rows, true);
              }}
              data-testid="grid-compute-from-real-size"
              className="w-full py-1.5 rounded-lg text-[11px] font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] transition-colors"
            >
              Calculer le nombre de perles
            </button>
          </div>

          <div className="space-y-2 pt-1">
            <span className="block text-xs text-[#334155]">Fond des cases</span>
            <BeadColorPalette
              color={backgroundColor}
              swatches={BACKGROUND_SWATCHES}
              onChange={(hex) => onChangeBackground(hex)}
              squareSwatches
              ariaLabelPrefix="Fond"
            />
          </div>

          <div className="space-y-2 pt-1">
            <label
              htmlFor="inspector-weaving-type"
              className="block text-xs text-[#334155]"
            >
              Type de tissage
            </label>
            <div className="flex items-center gap-2.5">
              <WeavingTypeIllustration type={weavingType} className="w-10 h-10 shrink-0" />
              <select
                id="inspector-weaving-type"
                value={weavingType}
                onChange={(e) =>
                  onChangeWeavingType(e.target.value as WeavingType)
                }
                data-testid="weaving-type-select"
                className="flex-1 min-w-0 px-3 py-2 text-sm rounded-lg bg-[#F5F6F8] text-[#14181F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25"
              >
                <option value="loom">Tissage sur métier</option>
                <option value="peyote">Tissage peyote</option>
              </select>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <span className="block text-xs text-[#334155]">Affichage du canevas</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onToggleGrid}
                aria-pressed={showGrid}
                aria-label="Afficher ou masquer la grille"
                data-testid="settings-toggle-grid"
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium transition-colors ${
                  showGrid
                    ? 'bg-[#EFF6FF] text-[#1D4ED8] ring-1 ring-[#1D4ED8]/30'
                    : 'bg-[#F8FAFC] text-[#475569] hover:bg-[#F1F5F9] hover:text-[#14181F]'
                }`}
              >
                <Grid3X3 className="w-4 h-4" aria-hidden="true" />
                <span>Grille</span>
              </button>

              <button
                type="button"
                onClick={onToggleThreads}
                aria-pressed={showThreads}
                aria-label="Afficher ou masquer les fils de perlage"
                data-testid="settings-toggle-threads"
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-medium transition-colors ${
                  showThreads
                    ? 'bg-[#EFF6FF] text-[#1D4ED8] ring-1 ring-[#1D4ED8]/30'
                    : 'bg-[#F8FAFC] text-[#475569] hover:bg-[#F1F5F9] hover:text-[#14181F]'
                }`}
              >
                <GitCommitHorizontal className="w-4 h-4" aria-hidden="true" />
                <span>Fils</span>
              </button>
            </div>
          </div>
        </section>
      </div>
    </aside>
  );
};

const ROTATION_STEPS = [0, 90, 180, 270, 360] as const;

interface RotationStepFieldProps {
  id: string;
  value: number;
  onChange: (value: number) => void;
}

const RotationStepField: React.FC<RotationStepFieldProps> = ({
  id,
  value,
  onChange,
}) => {
  const normalized =
    value === 360 ? 360 : ((Math.round(value) % 360) + 360) % 360;

  return (
    <div className="space-y-1.5" role="group" aria-labelledby={`${id}-label`}>
      <div className="flex items-center justify-between">
        <span id={`${id}-label`} className="text-xs font-medium text-[#334155]">
          Rotation
        </span>
        <span className="font-mono-num text-[11px] font-medium text-[#14181F]">
          {normalized}°
        </span>
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {ROTATION_STEPS.map((deg) => {
          const active = normalized === deg;
          return (
            <button
              key={deg}
              type="button"
              onClick={() => onChange(deg)}
              aria-pressed={active}
              className={`py-1.5 rounded-md font-mono-num text-[11px] font-medium transition-colors ${
                active
                  ? 'bg-[#EFF6FF] text-[#1D4ED8] ring-2 ring-[#1D4ED8]/35'
                  : 'bg-[#F8FAFC] text-[#475569] hover:bg-[#EFF6FF]/60 hover:text-[#14181F]'
              }`}
            >
              {deg}°
            </button>
          );
        })}
      </div>
    </div>
  );
};
