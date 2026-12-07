import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowLeftToLine,
  ArrowRight,
  ArrowRightToLine,
  ArrowUpToLine,
  Check,
  Columns3,
  Contrast,
  Crop,
  Droplets,
  Grid3X3,
  Maximize2,
  MoveHorizontal,
  MoveVertical,
  Palette,
  RotateCcw,
  Rows3,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { DialSliderDeck } from './DialSliderDeck';
import {
  BeadItem,
  ImageColorAdjustments,
  PatronMaskKey,
  ShapeKind,
} from '../types/studio';
import {
  areAdjustmentsDefault,
  canPlaceBeadItem,
  clampGridSize,
  DEFAULT_IMAGE_ADJUSTMENTS,
  getShapeSvgPath,
  GRID_SIZE_MAX,
  GRID_SIZE_MIN,
  isPatronCellActive,
  SHAPE_CATALOG,
} from '../utils/patternEngine';
import {
  clampCropRect,
  computePixelizedGridFromRgba,
  CropRect,
  DEFAULT_CROP_RECT,
  drawPixelizedMatrixToCanvas,
  fitCropToAspectRatio,
  PixelConflictMode,
  PixelPaletteMode,
  rasterizeImageToCanvas,
  sampleCroppedImageRgba,
} from '../utils/imagePixelizer';

export interface ImportedImageCandidate {
  fileName: string;
  dataUrl: string;
}

interface ImageImportWizardModalProps {
  candidate: ImportedImageCandidate | null;
  gridCols: number;
  gridRows: number;
  maskKey: PatronMaskKey;
  defaultBeadShape: ShapeKind;
  existingItems: BeadItem[];
  onApplyBeads: (params: {
    itemsToAdd: BeadItem[];
    idsToRemove: string[];
    nextGridCols: number;
    nextGridRows: number;
    fileName: string;
  }) => void;
  onCancel: () => void;
}

type WizardStep = 'crop' | 'pixelize';
type DragHandle = 'move' | 'nw' | 'ne' | 'sw' | 'se';
type MobilePreviewTab = 'grid' | 'image';
type MobileSheetTab =
  | 'crop-format'
  | 'crop-frame'
  | 'pix-grid'
  | 'pix-zone'
  | 'pix-beads'
  | 'pix-colors';

export const ImageImportWizardModal: React.FC<ImageImportWizardModalProps> = ({
  candidate,
  gridCols,
  gridRows,
  maskKey,
  defaultBeadShape,
  existingItems,
  onApplyBeads,
  onCancel,
}) => {
  const [step, setStep] = useState<WizardStep>('crop');
  const [mobilePreviewTab, setMobilePreviewTab] =
    useState<MobilePreviewTab>('grid');
  const [mobileSheet, setMobileSheet] = useState<MobileSheetTab | null>(null);
  const mobileNavRef = useRef<HTMLDivElement | null>(null);
  const [rasterSource, setRasterSource] = useState<HTMLCanvasElement | null>(
    null
  );
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({
    w: 400,
    h: 400,
  });

  // Step 1: Crop state
  const [crop, setCrop] = useState<CropRect>(DEFAULT_CROP_RECT);
  const cropStageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    handle: DragHandle;
    startClientX: number;
    startClientY: number;
    startCrop: CropRect;
  } | null>(null);

  // Step 2: Pixelize state (including patron grid size)
  const [wizardGridCols, setWizardGridCols] = useState<number>(gridCols);
  const [wizardGridRows, setWizardGridRows] = useState<number>(gridRows);
  const [targetCols, setTargetCols] = useState<number>(gridCols);
  const [targetRows, setTargetRows] = useState<number>(gridRows);
  const [offsetCol, setOffsetCol] = useState<number>(1);
  const [offsetRow, setOffsetRow] = useState<number>(1);
  const [beadShape, setBeadShape] = useState<ShapeKind>(defaultBeadShape);
  const [paletteMode, setPaletteMode] = useState<PixelPaletteMode>('exact');
  const [ignoreLightBg, setIgnoreLightBg] = useState<boolean>(false);
  const [conflictMode, setConflictMode] =
    useState<PixelConflictMode>('empty_only');
  const [adjustments, setAdjustments] = useState<ImageColorAdjustments>({
    ...DEFAULT_IMAGE_ADJUSTMENTS,
  });
  const pixelCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Reset state whenever a new image candidate opens
  useEffect(() => {
    if (!candidate) {
      setRasterSource(null);
      return;
    }
    setStep('crop');
    setMobilePreviewTab('grid');
    setMobileSheet(null);
    setCrop(DEFAULT_CROP_RECT);
    setWizardGridCols(gridCols);
    setWizardGridRows(gridRows);
    setTargetCols(gridCols);
    setTargetRows(gridRows);
    setOffsetCol(1);
    setOffsetRow(1);
    setBeadShape(defaultBeadShape);
    setPaletteMode('exact');
    setIgnoreLightBg(false);
    setConflictMode('empty_only');
    setAdjustments({ ...DEFAULT_IMAGE_ADJUSTMENTS });

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const rasterized = rasterizeImageToCanvas(img, candidate.dataUrl);
      setNaturalSize({
        w: rasterized.width,
        h: rasterized.height,
      });
      setRasterSource(rasterized.canvas);
    };
    img.onerror = () => {
      setRasterSource(null);
    };
    img.src = candidate.dataUrl;
  }, [candidate, gridCols, gridRows, defaultBeadShape]);

  // Clamp offset if targetCols / targetRows increases
  useEffect(() => {
    setOffsetCol((c) => Math.max(1, Math.min(wizardGridCols - targetCols + 1, c)));
    setOffsetRow((r) => Math.max(1, Math.min(wizardGridRows - targetRows + 1, r)));
  }, [targetCols, targetRows, wizardGridCols, wizardGridRows]);

  const validExistingItems = useMemo(() => {
    const kept: BeadItem[] = [];
    for (const item of existingItems) {
      const check = canPlaceBeadItem(
        kept,
        item,
        maskKey,
        wizardGridCols,
        wizardGridRows
      );
      if (check.ok) kept.push(item);
    }
    return kept;
  }, [existingItems, maskKey, wizardGridCols, wizardGridRows]);

  // Step 2 Live Pixelization Result
  const pixelResult = useMemo(() => {
    if (!rasterSource || step !== 'pixelize') {
      return null;
    }
    const sampled = sampleCroppedImageRgba(
      rasterSource,
      crop,
      targetCols,
      targetRows,
      adjustments
    );
    return computePixelizedGridFromRgba({
      rgba: sampled.rgba,
      sampleWidth: sampled.sampleWidth,
      sampleHeight: sampled.sampleHeight,
      targetCols,
      targetRows,
      offsetCol,
      offsetRow,
      gridCols: wizardGridCols,
      gridRows: wizardGridRows,
      maskKey,
      beadShape,
      paletteMode,
      ignoreLightBackground: ignoreLightBg,
      conflictMode,
      existingItems: validExistingItems,
    });
  }, [
    rasterSource,
    step,
    crop,
    targetCols,
    targetRows,
    offsetCol,
    offsetRow,
    wizardGridCols,
    wizardGridRows,
    maskKey,
    beadShape,
    paletteMode,
    ignoreLightBg,
    conflictMode,
    adjustments,
    validExistingItems,
  ]);

  // Paint the live pixelized image canvas whenever matrix changes
  useEffect(() => {
    if (step !== 'pixelize' || !pixelResult || !pixelCanvasRef.current) return;
    drawPixelizedMatrixToCanvas(
      pixelCanvasRef.current,
      pixelResult.matrix,
      true
    );
  }, [step, pixelResult, mobilePreviewTab]);

  // Close mobile bottom sheet on outside click or Escape
  useEffect(() => {
    if (!mobileSheet) return;
    const handlePointerDown = (e: PointerEvent) => {
      const el = mobileNavRef.current;
      if (el && !el.contains(e.target as Node)) {
        setMobileSheet(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileSheet(null);
      }
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileSheet]);

  if (!candidate) return null;

  const imageAspect = naturalSize.w / Math.max(1, naturalSize.h);
  const cropPxW = Math.round(crop.width * naturalSize.w);
  const cropPxH = Math.round(crop.height * naturalSize.h);

  // Interactive crop pointer handlers
  const beginCropDrag = (
    e: React.PointerEvent<HTMLElement>,
    handle: DragHandle
  ) => {
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCrop: crop,
    };
  };

  const moveCropDrag = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    const stage = cropStageRef.current;
    if (!drag || !stage) return;

    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dx = (e.clientX - drag.startClientX) / rect.width;
    const dy = (e.clientY - drag.startClientY) / rect.height;
    const s = drag.startCrop;
    const minSize = 0.08;

    if (drag.handle === 'move') {
      setCrop(
        clampCropRect(
          {
            ...s,
            x: Math.max(0, Math.min(1 - s.width, s.x + dx)),
            y: Math.max(0, Math.min(1 - s.height, s.y + dy)),
          },
          minSize
        )
      );
      return;
    }

    let nextX = s.x;
    let nextY = s.y;
    let nextW = s.width;
    let nextH = s.height;

    if (drag.handle === 'nw' || drag.handle === 'sw') {
      const maxX = s.x + s.width - minSize;
      nextX = Math.max(0, Math.min(maxX, s.x + dx));
      nextW = s.x + s.width - nextX;
    } else {
      nextW = Math.max(minSize, Math.min(1 - s.x, s.width + dx));
    }

    if (drag.handle === 'nw' || drag.handle === 'ne') {
      const maxY = s.y + s.height - minSize;
      nextY = Math.max(0, Math.min(maxY, s.y + dy));
      nextH = s.y + s.height - nextY;
    } else {
      nextH = Math.max(minSize, Math.min(1 - s.y, s.height + dy));
    }

    setCrop(
      clampCropRect(
        { x: nextX, y: nextY, width: nextW, height: nextH },
        minSize
      )
    );
  };

  const endCropDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (!dragRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
  };

  const updateWizardGridSize = (
    nextCols: number,
    nextRows: number,
    forceFullTarget = false
  ) => {
    const safeCols = clampGridSize(nextCols);
    const safeRows = clampGridSize(nextRows);
    const wasFullCols = targetCols === wizardGridCols;
    const wasFullRows = targetRows === wizardGridRows;

    setWizardGridCols(safeCols);
    setWizardGridRows(safeRows);

    if (forceFullTarget || wasFullCols || targetCols > safeCols) {
      setTargetCols(safeCols);
      setOffsetCol(1);
    }
    if (forceFullTarget || wasFullRows || targetRows > safeRows) {
      setTargetRows(safeRows);
      setOffsetRow(1);
    }
  };

  const handleFitFullGrid = () => {
    setTargetCols(wizardGridCols);
    setTargetRows(wizardGridRows);
    setOffsetCol(1);
    setOffsetRow(1);
  };

  const handleApply = () => {
    if (!pixelResult) return;
    onApplyBeads({
      itemsToAdd: pixelResult.itemsToAdd,
      idsToRemove: pixelResult.idsToRemove,
      nextGridCols: wizardGridCols,
      nextGridRows: wizardGridRows,
      fileName: candidate.fileName,
    });
  };

  // Precompute grid cells for Step 2 preview
  const previewLookup = new Map<string, string>();
  if (pixelResult) {
    for (const cell of pixelResult.previewCells) {
      if (cell.willPlace && cell.color) {
        previewLookup.set(`${cell.col}-${cell.row}`, cell.color);
      }
    }
  }
  const existingMap = new Map<string, BeadItem>();
  for (const item of validExistingItems) {
    for (let r = item.row; r < item.row + item.rowSpan; r++) {
      for (let c = item.col; c < item.col + item.colSpan; c++) {
        existingMap.set(`${c}-${r}`, item);
      }
    }
  }

  const goToStep = (nextStep: WizardStep) => {
    setMobileSheet(null);
    setStep(nextStep);
  };

  const toggleMobileSheet = (tab: MobileSheetTab) => {
    setMobileSheet((prev) => (prev === tab ? null : tab));
  };

  const renderCropFormatSection = () => (
    <section className="space-y-2.5">
      <h3 className="font-display text-xs font-semibold text-[#14181F]">
        Proportions de recadrage
      </h3>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setCrop({ x: 0, y: 0, width: 1, height: 1 })}
          className="px-2.5 py-2 rounded-lg bg-[#F5F6F8] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] text-xs font-medium text-[#14181F] transition-colors"
        >
          Image complète
        </button>
        <button
          type="button"
          onClick={() =>
            setCrop((c) => fitCropToAspectRatio(c, 1, imageAspect))
          }
          className="px-2.5 py-2 rounded-lg bg-[#F5F6F8] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] text-xs font-medium text-[#14181F] transition-colors"
        >
          Carré (1:1)
        </button>
        <button
          type="button"
          onClick={() =>
            setCrop((c) =>
              fitCropToAspectRatio(
                c,
                wizardGridCols / Math.max(1, wizardGridRows),
                imageAspect
              )
            )
          }
          className="col-span-2 px-2.5 py-2 rounded-lg bg-[#EFF6FF] hover:bg-[#DBEAFE] text-xs font-medium text-[#1D4ED8] transition-colors"
        >
          Ratio du patron ({wizardGridCols} : {wizardGridRows})
        </button>
      </div>
    </section>
  );

  const renderCropFrameSection = (idPrefix: string) => (
    <section className="space-y-3 lg:pt-2">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-xs font-semibold text-[#14181F]">
          Ajustement du cadre
        </h3>
        <button
          type="button"
          onClick={() => setCrop(DEFAULT_CROP_RECT)}
          className="text-[11px] font-medium text-[#1D4ED8] hover:underline"
        >
          Réinitialiser
        </button>
      </div>

      <DialSliderDeck
        idPrefix={`${idPrefix}-crop-frame`}
        options={[
          {
            id: 'crop-x',
            label: 'Bord gauche',
            shortLabel: 'Gauche',
            value: Math.round(crop.x * 100),
            defaultValue: Math.round(DEFAULT_CROP_RECT.x * 100),
            min: 0,
            max: Math.max(0, Math.round((1 - crop.width) * 100)),
            unit: '%',
            icon: <ArrowLeftToLine className="w-4 h-4" aria-hidden="true" />,
            onChange: (pct) =>
              setCrop((c) => clampCropRect({ ...c, x: pct / 100 })),
          },
          {
            id: 'crop-y',
            label: 'Bord haut',
            shortLabel: 'Haut',
            value: Math.round(crop.y * 100),
            defaultValue: Math.round(DEFAULT_CROP_RECT.y * 100),
            min: 0,
            max: Math.max(0, Math.round((1 - crop.height) * 100)),
            unit: '%',
            icon: <ArrowUpToLine className="w-4 h-4" aria-hidden="true" />,
            onChange: (pct) =>
              setCrop((c) => clampCropRect({ ...c, y: pct / 100 })),
          },
          {
            id: 'crop-w',
            label: 'Largeur rognée',
            shortLabel: 'Largeur',
            value: Math.round(crop.width * 100),
            defaultValue: Math.round(DEFAULT_CROP_RECT.width * 100),
            min: 10,
            max: 100,
            unit: '%',
            icon: <MoveHorizontal className="w-4 h-4" aria-hidden="true" />,
            onChange: (pct) =>
              setCrop((c) => clampCropRect({ ...c, width: pct / 100 })),
          },
          {
            id: 'crop-h',
            label: 'Hauteur rognée',
            shortLabel: 'Hauteur',
            value: Math.round(crop.height * 100),
            defaultValue: Math.round(DEFAULT_CROP_RECT.height * 100),
            min: 10,
            max: 100,
            unit: '%',
            icon: <MoveVertical className="w-4 h-4" aria-hidden="true" />,
            onChange: (pct) =>
              setCrop((c) => clampCropRect({ ...c, height: pct / 100 })),
          },
        ]}
      />
    </section>
  );

  const renderGridSizeSection = (idPrefix: string) => (
    <>
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-xs font-semibold text-[#14181F]">
            Taille de la grille
          </h3>
          <span className="font-mono-num text-[11px] text-[#1D4ED8] font-medium">
            {wizardGridCols} × {wizardGridRows}
          </span>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {Array.from(
            new Map(
              [
                { cols: gridCols, rows: gridRows, label: `${gridCols}×${gridRows}` },
                { cols: 12, rows: 12, label: '12×12' },
                { cols: 24, rows: 24, label: '24×24' },
                { cols: 48, rows: 48, label: '48×48' },
                { cols: 100, rows: 100, label: '100×100' },
              ].map((p) => [`${p.cols}x${p.rows}`, p])
            ).values()
          )
            .slice(0, 5)
            .map((preset) => {
              const active =
                wizardGridCols === preset.cols &&
                wizardGridRows === preset.rows;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    updateWizardGridSize(preset.cols, preset.rows, true)
                  }
                  className={`flex-1 min-w-[54px] py-1.5 px-1.5 rounded-md font-mono-num text-[11px] font-medium whitespace-nowrap transition-all ${
                    active
                      ? 'bg-[#EFF6FF] text-[#1D4ED8] ring-2 ring-[#1D4ED8]/35'
                      : 'bg-[#F5F6F8] text-[#334155] hover:bg-[#E9ECF2]'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
        </div>

        <DialSliderDeck
          idPrefix={`${idPrefix}-grid`}
          options={[
            {
              id: 'cols',
              label: 'Colonnes de la grille',
              shortLabel: 'Colonnes',
              value: wizardGridCols,
              defaultValue: gridCols,
              min: GRID_SIZE_MIN,
              max: GRID_SIZE_MAX,
              unit: ' col.',
              icon: <Columns3 className="w-4 h-4" aria-hidden="true" />,
              onChange: (val) => updateWizardGridSize(val, wizardGridRows),
            },
            {
              id: 'rows',
              label: 'Lignes de la grille',
              shortLabel: 'Lignes',
              value: wizardGridRows,
              defaultValue: gridRows,
              min: GRID_SIZE_MIN,
              max: GRID_SIZE_MAX,
              unit: ' lig.',
              icon: <Rows3 className="w-4 h-4" aria-hidden="true" />,
              onChange: (val) => updateWizardGridSize(wizardGridCols, val),
            },
          ]}
        />
      </section>

      {validExistingItems.length > 0 && (
        <section className="space-y-2 pt-2">
          <h3 className="font-display text-xs font-semibold text-[#14181F]">
            Perles déjà posées
          </h3>
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#F1F3F7] rounded-lg">
            <button
              type="button"
              onClick={() => setConflictMode('empty_only')}
              className={`py-1.5 px-2 rounded-md text-[11px] font-medium transition-colors ${
                conflictMode === 'empty_only'
                  ? 'bg-white text-[#1D4ED8] shadow-xs'
                  : 'text-[#475569] hover:text-[#14181F]'
              }`}
            >
              Cases libres
            </button>
            <button
              type="button"
              onClick={() => setConflictMode('replace')}
              className={`py-1.5 px-2 rounded-md text-[11px] font-medium transition-colors ${
                conflictMode === 'replace'
                  ? 'bg-white text-[#1D4ED8] shadow-xs'
                  : 'text-[#475569] hover:text-[#14181F]'
              }`}
            >
              Remplacer zone
            </button>
          </div>
        </section>
      )}
    </>
  );

  const renderZoneSection = (idPrefix: string) => {
    const zoneOptions = [
      {
        id: 'width',
        label: 'Largeur (colonnes)',
        shortLabel: 'Largeur',
        value: targetCols,
        defaultValue: wizardGridCols,
        min: 2,
        max: wizardGridCols,
        unit: ' col.',
        icon: <MoveHorizontal className="w-4 h-4" aria-hidden="true" />,
        onChange: setTargetCols,
      },
      {
        id: 'height',
        label: 'Hauteur (lignes)',
        shortLabel: 'Hauteur',
        value: targetRows,
        defaultValue: wizardGridRows,
        min: 2,
        max: wizardGridRows,
        unit: ' lig.',
        icon: <MoveVertical className="w-4 h-4" aria-hidden="true" />,
        onChange: setTargetRows,
      },
      ...(targetCols < wizardGridCols
        ? [
            {
              id: 'offset-col',
              label: 'Colonne de départ',
              shortLabel: 'Départ X',
              value: offsetCol,
              defaultValue: 1,
              min: 1,
              max: wizardGridCols - targetCols + 1,
              unit: ' col',
              icon: <ArrowRightToLine className="w-4 h-4" aria-hidden="true" />,
              onChange: setOffsetCol,
            },
          ]
        : []),
      ...(targetRows < wizardGridRows
        ? [
            {
              id: 'offset-row',
              label: 'Ligne de départ',
              shortLabel: 'Départ Y',
              value: offsetRow,
              defaultValue: 1,
              min: 1,
              max: wizardGridRows - targetRows + 1,
              unit: ' lig',
              icon: <ArrowDownToLine className="w-4 h-4" aria-hidden="true" />,
              onChange: setOffsetRow,
            },
          ]
        : []),
    ];

    return (
      <section className="space-y-3 lg:pt-2">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-xs font-semibold text-[#14181F]">
            Zone de l’image
          </h3>
          <button
            type="button"
            onClick={handleFitFullGrid}
            className="text-[11px] font-medium text-[#1D4ED8] hover:underline"
          >
            Pleine grille
          </button>
        </div>

        <DialSliderDeck idPrefix={`${idPrefix}-zone`} options={zoneOptions} />
      </section>
    );
  };

  const renderBeadsAndPaletteSection = () => (
    <>
      <section className="space-y-2 lg:pt-2">
        <h3 className="font-display text-xs font-semibold text-[#14181F]">
          Forme des perles
        </h3>
        <div className="flex items-center gap-1.5 overflow-x-auto p-0.5 pb-1">
          {SHAPE_CATALOG.map((shapeDef) => {
            const active = beadShape === shapeDef.id;
            return (
              <button
                key={shapeDef.id}
                type="button"
                title={shapeDef.label}
                aria-label={shapeDef.label}
                onClick={() => setBeadShape(shapeDef.id)}
                className={`shrink-0 w-9 h-9 flex items-center justify-center rounded-md transition-all ${
                  active
                    ? 'bg-[#EFF6FF] text-[#1D4ED8] ring-2 ring-[#1D4ED8]/35'
                    : 'bg-[#F5F6F8] text-[#334155] hover:bg-[#EFF6FF]/60'
                }`}
              >
                <svg width="16" height="16" viewBox="-14 -14 28 28" aria-hidden="true">
                  <path
                    d={getShapeSvgPath(shapeDef.id, 20)}
                    fill="currentColor"
                  />
                </svg>
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-2.5 pt-2">
        <h3 className="font-display text-xs font-semibold text-[#14181F]">
          Palette et fond
        </h3>
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#F1F3F7] rounded-lg">
          <button
            type="button"
            onClick={() => setPaletteMode('exact')}
            className={`py-1.5 px-1.5 rounded-md text-[11px] font-medium transition-colors ${
              paletteMode === 'exact'
                ? 'bg-white text-[#1D4ED8] shadow-xs'
                : 'text-[#475569] hover:text-[#14181F]'
            }`}
          >
            Fidèle
          </button>
          <button
            type="button"
            onClick={() => setPaletteMode('auto12')}
            className={`py-1.5 px-1.5 rounded-md text-[11px] font-medium transition-colors ${
              paletteMode === 'auto12'
                ? 'bg-white text-[#1D4ED8] shadow-xs'
                : 'text-[#475569] hover:text-[#14181F]'
            }`}
          >
            12 couleurs
          </button>
          <button
            type="button"
            onClick={() => setPaletteMode('curated')}
            className={`py-1.5 px-1.5 rounded-md text-[11px] font-medium transition-colors ${
              paletteMode === 'curated'
                ? 'bg-white text-[#1D4ED8] shadow-xs'
                : 'text-[#475569] hover:text-[#14181F]'
            }`}
          >
            Palette perles
          </button>
        </div>

        <label className="flex items-center justify-between gap-2 pt-1 cursor-pointer">
          <span className="text-xs text-[#334155]">
            Ignorer le fond blanc
          </span>
          <input
            type="checkbox"
            checked={ignoreLightBg}
            onChange={(e) => setIgnoreLightBg(e.target.checked)}
            className="w-4 h-4 accent-[#1D4ED8] rounded"
          />
        </label>
      </section>
    </>
  );

  const renderColorAdjustmentsSection = (idPrefix: string) => (
    <section className="space-y-3 lg:pt-2">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-xs font-semibold text-[#14181F]">
          Ajustement des couleurs
        </h3>
        <button
          type="button"
          onClick={() =>
            setAdjustments({ ...DEFAULT_IMAGE_ADJUSTMENTS })
          }
          disabled={areAdjustmentsDefault(adjustments)}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8] hover:underline disabled:opacity-40 disabled:pointer-events-none"
        >
          <RotateCcw className="w-3 h-3" aria-hidden="true" />
          <span>Réinitialiser</span>
        </button>
      </div>

      <DialSliderDeck
        idPrefix={`${idPrefix}-color`}
        options={[
          {
            id: 'brightness',
            label: 'Luminosité',
            shortLabel: 'Luminosité',
            value: adjustments.brightness,
            defaultValue: DEFAULT_IMAGE_ADJUSTMENTS.brightness,
            min: 20,
            max: 200,
            unit: '%',
            icon: <Sun className="w-4 h-4" aria-hidden="true" />,
            onChange: (v) =>
              setAdjustments((a) => ({ ...a, brightness: v })),
          },
          {
            id: 'contrast',
            label: 'Contraste',
            shortLabel: 'Contraste',
            value: adjustments.contrast,
            defaultValue: DEFAULT_IMAGE_ADJUSTMENTS.contrast,
            min: 20,
            max: 200,
            unit: '%',
            icon: <Contrast className="w-4 h-4" aria-hidden="true" />,
            onChange: (v) =>
              setAdjustments((a) => ({ ...a, contrast: v })),
          },
          {
            id: 'saturation',
            label: 'Saturation',
            shortLabel: 'Saturation',
            value: adjustments.saturation,
            defaultValue: DEFAULT_IMAGE_ADJUSTMENTS.saturation,
            min: 0,
            max: 200,
            unit: '%',
            icon: <Droplets className="w-4 h-4" aria-hidden="true" />,
            onChange: (v) =>
              setAdjustments((a) => ({ ...a, saturation: v })),
          },
          {
            id: 'hue',
            label: 'Teinte',
            shortLabel: 'Teinte',
            value: adjustments.hue,
            defaultValue: DEFAULT_IMAGE_ADJUSTMENTS.hue,
            min: -180,
            max: 180,
            unit: '°',
            icon: <Palette className="w-4 h-4" aria-hidden="true" />,
            onChange: (v) => setAdjustments((a) => ({ ...a, hue: v })),
          },
        ]}
      />
    </section>
  );

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-wizard-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-[60] bg-[#0F172A]/60 flex items-center justify-center p-0 lg:p-5"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
        className="bg-white rounded-none lg:rounded-2xl shadow-2xl w-full h-full lg:h-auto lg:max-w-5xl lg:max-h-[92vh] flex flex-col overflow-hidden"
      >
        {/* Top Header + Mobile Primary Action */}
        <div className="h-14 lg:h-auto px-3 sm:px-5 lg:py-3.5 flex items-center justify-between gap-2 sm:gap-3 bg-white z-20 shrink-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {step === 'pixelize' && (
              <button
                type="button"
                onClick={() => goToStep('crop')}
                aria-label="Retour au recadrage"
                className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#F5F6F8] text-[#334155] hover:bg-[#E9ECF2] shrink-0"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <div className="min-w-0">
              <h2
                id="import-wizard-title"
                className="font-display text-sm lg:text-lg font-semibold text-[#14181F] truncate"
              >
                {step === 'crop'
                  ? 'Rogner l’image importée'
                  : 'Pixeliser pour la grille de perlage'}
              </h2>
              {step === 'pixelize' && (
                <p className="text-[11px] lg:text-xs text-[#64748B] truncate">
                  Grille {wizardGridCols} × {wizardGridRows} ·{' '}
                  {pixelResult ? `${pixelResult.itemsToAdd.length} perles` : ''}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 lg:gap-3 shrink-0">
            {/* Desktop Step Indicator */}
            <div className="hidden lg:flex items-center gap-1.5 text-xs bg-[#F5F6F8] p-1 rounded-lg">
              <button
                type="button"
                onClick={() => goToStep('crop')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-medium transition-colors ${
                  step === 'crop'
                    ? 'bg-white text-[#1D4ED8] shadow-xs'
                    : 'text-[#475569] hover:text-[#14181F]'
                }`}
              >
                <Crop className="w-3.5 h-3.5" aria-hidden="true" />
                <span>1. Rogner</span>
              </button>
              <button
                type="button"
                onClick={() => rasterSource && goToStep('pixelize')}
                disabled={!rasterSource}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-medium transition-colors disabled:opacity-40 ${
                  step === 'pixelize'
                    ? 'bg-white text-[#1D4ED8] shadow-xs'
                    : 'text-[#475569] hover:text-[#14181F]'
                }`}
              >
                <Grid3X3 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>2. Pixeliser</span>
              </button>
            </div>

            {/* Mobile Primary CTA (mirrors TopToolbar pattern) */}
            {step === 'crop' ? (
              <button
                type="button"
                disabled={!rasterSource}
                onClick={() => goToStep('pixelize')}
                className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50"
              >
                <span>Suivant</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                disabled={!pixelResult || pixelResult.itemsToAdd.length === 0}
                onClick={handleApply}
                className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Appliquer</span>
              </button>
            )}

            <button
              type="button"
              onClick={onCancel}
              aria-label="Fermer l'assistant d'importation"
              className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F5F6F8] hover:text-[#14181F]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Main Body: Central Preview + Mobile Bottom Nav + Desktop Sidebar */}
        <div className="flex-1 min-h-0 relative flex flex-col lg:flex-row overflow-hidden">
          {/* Preview Workspace (always visible above mobile bottom nav) */}
          <div className="flex-1 min-h-0 drafting-mat p-3 sm:p-5 pb-24 lg:p-6 lg:pb-6 flex flex-col items-center justify-center overflow-auto">
            {step === 'crop' ? (
              <div className="flex flex-col items-center gap-2.5 max-w-full">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 w-full text-[11px] text-[#475569] px-0.5">
                  <span>Glissez le cadre ou les coins</span>
                  <span className="font-mono-num shrink-0">
                    {cropPxW} × {cropPxH} px
                  </span>
                </div>

                {/* Image + Crop Frame */}
                <div
                  ref={cropStageRef}
                  data-testid="crop-stage"
                  className="relative bg-[#0F172A] rounded-lg overflow-hidden shadow-lg select-none touch-none"
                  style={{
                    width: `min(500px, 78vw, calc(420px * ${imageAspect.toFixed(3)}))`,
                    aspectRatio: `${naturalSize.w} / ${naturalSize.h}`,
                  }}
                >
                  <img
                    src={candidate.dataUrl}
                    alt="Aperçu à rogner"
                    draggable={false}
                    className="w-full h-full object-contain block pointer-events-none"
                  />

                  {/* Dimmed outer mask (4 strips around crop box) */}
                  <div
                    className="absolute left-0 right-0 top-0 bg-[#0F172A]/55 pointer-events-none"
                    style={{ height: `${crop.y * 100}%` }}
                  />
                  <div
                    className="absolute left-0 right-0 bottom-0 bg-[#0F172A]/55 pointer-events-none"
                    style={{ height: `${(1 - crop.y - crop.height) * 100}%` }}
                  />
                  <div
                    className="absolute left-0 bg-[#0F172A]/55 pointer-events-none"
                    style={{
                      top: `${crop.y * 100}%`,
                      height: `${crop.height * 100}%`,
                      width: `${crop.x * 100}%`,
                    }}
                  />
                  <div
                    className="absolute right-0 bg-[#0F172A]/55 pointer-events-none"
                    style={{
                      top: `${crop.y * 100}%`,
                      height: `${crop.height * 100}%`,
                      width: `${(1 - crop.x - crop.width) * 100}%`,
                    }}
                  />

                  {/* Draggable Active Crop Box */}
                  <div
                    data-testid="crop-box"
                    onPointerDown={(e) => beginCropDrag(e, 'move')}
                    onPointerMove={moveCropDrag}
                    onPointerUp={endCropDrag}
                    className="absolute ring-2 ring-white shadow-[0_0_0_1px_rgba(29,78,216,0.9)] cursor-move"
                    style={{
                      left: `${crop.x * 100}%`,
                      top: `${crop.y * 100}%`,
                      width: `${crop.width * 100}%`,
                      height: `${crop.height * 100}%`,
                    }}
                  >
                    {/* Rule-of-thirds visual guides */}
                    <div className="absolute inset-y-0 left-1/3 w-px bg-white/35 pointer-events-none" />
                    <div className="absolute inset-y-0 left-2/3 w-px bg-white/35 pointer-events-none" />
                    <div className="absolute inset-x-0 top-1/3 h-px bg-white/35 pointer-events-none" />
                    <div className="absolute inset-x-0 top-2/3 h-px bg-white/35 pointer-events-none" />

                    {/* 4 Corner Handles */}
                    {(
                      [
                        { id: 'nw', pos: '-top-1.5 -left-1.5 cursor-nwse-resize' },
                        { id: 'ne', pos: '-top-1.5 -right-1.5 cursor-nesw-resize' },
                        { id: 'sw', pos: '-bottom-1.5 -left-1.5 cursor-nesw-resize' },
                        { id: 'se', pos: '-bottom-1.5 -right-1.5 cursor-nwse-resize' },
                      ] as const
                    ).map((h) => (
                      <div
                        key={h.id}
                        onPointerDown={(e) => beginCropDrag(e, h.id)}
                        onPointerMove={moveCropDrag}
                        onPointerUp={endCropDrag}
                        className={`absolute w-3.5 h-3.5 bg-white ring-2 ring-[#1D4ED8] rounded-xs ${h.pos}`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="w-full flex flex-col items-center gap-3 lg:gap-4 my-auto">
                {/* Mobile Preview Mode Switcher */}
                <div className="flex lg:hidden items-center gap-1 p-1 bg-white rounded-xl shadow-xs">
                  <button
                    type="button"
                    onClick={() => setMobilePreviewTab('grid')}
                    className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                      mobilePreviewTab === 'grid'
                        ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                        : 'text-[#475569]'
                    }`}
                  >
                    Sur votre grille
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobilePreviewTab('image')}
                    className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                      mobilePreviewTab === 'image'
                        ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                        : 'text-[#475569]'
                    }`}
                  >
                    Image pixelisée
                  </button>
                </div>

                <div className="w-full max-w-2xl grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                  {/* Left: Raw Pixelized Cropped Image Canvas */}
                  <div
                    className={`flex-col items-center gap-2 ${
                      mobilePreviewTab === 'image' ? 'flex' : 'hidden lg:flex'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full max-w-[300px] text-[11px] text-[#475569] px-0.5">
                      <span className="font-medium text-[#14181F]">
                        Image pixelisée
                      </span>
                      <span className="font-mono-num">
                        {targetCols} × {targetRows} px
                      </span>
                    </div>
                    <div
                      className="bg-white rounded-md shadow-md overflow-hidden flex items-center justify-center"
                      style={{
                        width: `min(280px, 76vw, calc(280px * ${(targetCols / Math.max(1, targetRows)).toFixed(3)}))`,
                        aspectRatio: `${targetCols} / ${targetRows}`,
                      }}
                    >
                      <canvas
                        ref={pixelCanvasRef}
                        data-testid="pixelized-image-canvas"
                        width={Math.max(120, targetCols * 24)}
                        height={Math.max(120, targetRows * 24)}
                        className="w-full h-full block"
                      />
                    </div>
                  </div>

                  {/* Right: Mapped Beading Grid Preview */}
                  <div
                    className={`flex-col items-center gap-2 ${
                      mobilePreviewTab === 'grid' ? 'flex' : 'hidden lg:flex'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full max-w-[300px] text-[11px] text-[#475569] px-0.5">
                      <span className="font-medium text-[#14181F]">
                        Sur votre grille
                      </span>
                      {pixelResult && (
                        <span className="font-mono-num">
                          {pixelResult.itemsToAdd.length} perles
                        </span>
                      )}
                    </div>

                    <div
                      data-testid="pixelize-preview"
                      className="bg-white rounded-md shadow-md overflow-hidden"
                      style={{
                        width: `min(300px, 80vw, calc(280px * ${(wizardGridCols / Math.max(1, wizardGridRows)).toFixed(3)}))`,
                        aspectRatio: `${wizardGridCols} / ${wizardGridRows}`,
                      }}
                    >
                      <svg
                        viewBox={`0 0 ${wizardGridCols * 100} ${wizardGridRows * 100}`}
                        className="w-full h-full block"
                      >
                        {Array.from({ length: wizardGridRows }, (_, rIdx) =>
                          Array.from({ length: wizardGridCols }, (_, cIdx) => {
                            const c = cIdx + 1;
                            const r = rIdx + 1;
                            const x = (c - 1) * 100;
                            const y = (r - 1) * 100;
                            const active = isPatronCellActive(
                              maskKey,
                              c,
                              r,
                              wizardGridCols,
                              wizardGridRows
                            );
                            const newHex = previewLookup.get(`${c}-${r}`);
                            const existing = existingMap.get(`${c}-${r}`);
                            const isTargetZone =
                              c >= offsetCol &&
                              c < offsetCol + targetCols &&
                              r >= offsetRow &&
                              r < offsetRow + targetRows;

                            return (
                              <g key={`${c}-${r}`}>
                                <rect
                                  x={x}
                                  y={y}
                                  width={100}
                                  height={100}
                                  fill={
                                    active
                                      ? isTargetZone
                                        ? '#FFFFFF'
                                        : '#F8FAFC'
                                      : '#EAEDF2'
                                  }
                                  stroke={
                                    active
                                      ? 'rgba(30, 64, 175, 0.22)'
                                      : 'rgba(148, 163, 184, 0.22)'
                                  }
                                  strokeWidth={2}
                                />

                                {existing &&
                                  (!newHex || conflictMode === 'empty_only') &&
                                  existing.kind === 'shape' &&
                                  existing.shape && (
                                    <g
                                      opacity={0.35}
                                      transform={`translate(${x + 50}, ${y + 50}) scale(0.76)`}
                                    >
                                      <path
                                        d={getShapeSvgPath(existing.shape, 100)}
                                        fill={existing.color}
                                      />
                                    </g>
                                  )}

                                {newHex && (
                                  <g
                                    data-pixel-bead={`${c}-${r}`}
                                    transform={`translate(${x + 50}, ${y + 50}) scale(0.84)`}
                                  >
                                    <path
                                      d={getShapeSvgPath(beadShape, 100)}
                                      fill={newHex}
                                      stroke="rgba(15, 23, 42, 0.25)"
                                      strokeWidth={3}
                                    />
                                    {beadShape === 'circle' && (
                                      <circle
                                        cx={-16}
                                        cy={-16}
                                        r={11}
                                        fill="rgba(255,255,255,0.42)"
                                      />
                                    )}
                                  </g>
                                )}
                              </g>
                            );
                          })
                        )}

                        <rect
                          x={(offsetCol - 1) * 100 + 2}
                          y={(offsetRow - 1) * 100 + 2}
                          width={targetCols * 100 - 4}
                          height={targetRows * 100 - 4}
                          fill="none"
                          stroke="#1D4ED8"
                          strokeWidth={4}
                          strokeDasharray="10 6"
                          pointerEvents="none"
                        />
                      </svg>
                    </div>
                  </div>
                </div>

                {/* Extracted Palette Preview */}
                {pixelResult && pixelResult.uniqueColors.length > 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-xl">
                    <span className="text-[11px] text-[#64748B] mr-1 font-mono-num">
                      {pixelResult.uniqueColors.length} couleur
                      {pixelResult.uniqueColors.length > 1 ? 's' : ''} :
                    </span>
                    {pixelResult.uniqueColors.slice(0, 24).map((hex) => (
                      <span
                        key={hex}
                        title={hex}
                        className="w-4 h-4 rounded-xs shadow-xs shrink-0"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                )}

                {pixelResult && pixelResult.skippedOccupied > 0 && (
                  <p className="text-[11px] text-[#475569]">
                    {pixelResult.skippedOccupied} case
                    {pixelResult.skippedOccupied > 1 ? 's' : ''} déjà occupée
                    {pixelResult.skippedOccupied > 1 ? 's' : ''} conservée
                    {pixelResult.skippedOccupied > 1 ? 's' : ''} sans superposition.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Desktop Right Configuration Panel */}
          <div className="hidden lg:block w-80 bg-white shadow-[-1px_0_6px_rgba(15,23,42,0.04)] p-5 overflow-y-auto space-y-5 shrink-0">
            {step === 'crop' ? (
              <>
                {renderCropFormatSection()}
                {renderCropFrameSection('desktop')}
              </>
            ) : (
              <>
                {renderGridSizeSection('desktop')}
                {renderZoneSection('desktop')}
                {renderBeadsAndPaletteSection()}
                {renderColorAdjustmentsSection('desktop')}
              </>
            )}
          </div>

          {/* Mobile Bottom Navigation + Floating Sheet (matches main editor bottom bar) */}
          <div
            ref={mobileNavRef}
            className="lg:hidden absolute bottom-0 left-1/2 -translate-x-1/2 z-30 w-full sm:w-[min(560px,calc(100%-24px))] pointer-events-none flex flex-col items-center select-none"
          >
            <AnimatePresence mode="wait">
              {mobileSheet && (
                <motion.div
                  key={mobileSheet}
                  role="region"
                  aria-label="Réglages de pixelisation"
                  initial={{ opacity: 0, y: 20, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 14, scale: 0.97 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                  className="pointer-events-auto mb-2 w-[calc(100%-16px)] sm:w-[360px] max-h-[48vh] bg-white rounded-2xl shadow-[0_14px_40px_rgba(15,23,42,0.16)] flex flex-col overflow-hidden"
                >
                  <div
                    className="w-9 h-1 rounded-full bg-[#CBD5E1] mx-auto mt-2.5 mb-1.5 shrink-0"
                    aria-hidden="true"
                  />
                  <div className="px-4 pb-4 pt-1 overflow-y-auto space-y-4">
                    {mobileSheet === 'crop-format' && renderCropFormatSection()}
                    {mobileSheet === 'crop-frame' && renderCropFrameSection('mobile')}
                    {mobileSheet === 'pix-grid' && renderGridSizeSection('mobile')}
                    {mobileSheet === 'pix-zone' && renderZoneSection('mobile')}
                    {mobileSheet === 'pix-beads' && renderBeadsAndPaletteSection()}
                    {mobileSheet === 'pix-colors' &&
                      renderColorAdjustmentsSection('mobile')}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {step === 'crop' ? (
              <nav
                aria-label="Outils de recadrage"
                className="pointer-events-auto w-full bg-white/95 backdrop-blur-md shadow-[0_-6px_28px_rgba(15,23,42,0.09)] sm:rounded-t-2xl px-2 pt-1.5 pb-2 grid grid-cols-2 gap-1"
              >
                <button
                  type="button"
                  onClick={() => toggleMobileSheet('crop-format')}
                  aria-expanded={mobileSheet === 'crop-format'}
                  className="group flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition-colors"
                >
                  <span
                    className={`w-12 sm:w-14 h-7 rounded-full flex items-center justify-center transition-colors ${
                      mobileSheet === 'crop-format'
                        ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                        : 'text-[#475569] group-hover:bg-[#F1F5F9]'
                    }`}
                  >
                    <Crop className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span
                    className={`text-[11px] font-medium leading-tight ${
                      mobileSheet === 'crop-format'
                        ? 'text-[#1D4ED8] font-semibold'
                        : 'text-[#334155]'
                    }`}
                  >
                    Format
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleMobileSheet('crop-frame')}
                  aria-expanded={mobileSheet === 'crop-frame'}
                  className="group flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition-colors"
                >
                  <span
                    className={`w-12 sm:w-14 h-7 rounded-full flex items-center justify-center transition-colors ${
                      mobileSheet === 'crop-frame'
                        ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                        : 'text-[#475569] group-hover:bg-[#F1F5F9]'
                    }`}
                  >
                    <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span
                    className={`text-[11px] font-medium leading-tight ${
                      mobileSheet === 'crop-frame'
                        ? 'text-[#1D4ED8] font-semibold'
                        : 'text-[#334155]'
                    }`}
                  >
                    Cadre
                  </span>
                </button>
              </nav>
            ) : (
              <nav
                aria-label="Outils de pixelisation"
                className="pointer-events-auto w-full bg-white/95 backdrop-blur-md shadow-[0_-6px_28px_rgba(15,23,42,0.09)] sm:rounded-t-2xl px-1.5 sm:px-3 pt-1.5 pb-2 grid grid-cols-4 gap-1"
              >
                <button
                  type="button"
                  onClick={() => toggleMobileSheet('pix-grid')}
                  aria-expanded={mobileSheet === 'pix-grid'}
                  className="group flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition-colors"
                >
                  <span
                    className={`w-12 sm:w-14 h-7 rounded-full flex items-center justify-center transition-colors ${
                      mobileSheet === 'pix-grid'
                        ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                        : 'text-[#475569] group-hover:bg-[#F1F5F9]'
                    }`}
                  >
                    <Grid3X3 className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span
                    className={`text-[11px] font-medium leading-tight ${
                      mobileSheet === 'pix-grid'
                        ? 'text-[#1D4ED8] font-semibold'
                        : 'text-[#334155]'
                    }`}
                  >
                    Grille
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleMobileSheet('pix-zone')}
                  aria-expanded={mobileSheet === 'pix-zone'}
                  className="group flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition-colors"
                >
                  <span
                    className={`w-12 sm:w-14 h-7 rounded-full flex items-center justify-center transition-colors ${
                      mobileSheet === 'pix-zone'
                        ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                        : 'text-[#475569] group-hover:bg-[#F1F5F9]'
                    }`}
                  >
                    <Maximize2 className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span
                    className={`text-[11px] font-medium leading-tight ${
                      mobileSheet === 'pix-zone'
                        ? 'text-[#1D4ED8] font-semibold'
                        : 'text-[#334155]'
                    }`}
                  >
                    Zone
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleMobileSheet('pix-beads')}
                  aria-expanded={mobileSheet === 'pix-beads'}
                  className="group flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition-colors"
                >
                  <span
                    className={`w-12 sm:w-14 h-7 rounded-full flex items-center justify-center transition-colors ${
                      mobileSheet === 'pix-beads'
                        ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                        : 'text-[#475569] group-hover:bg-[#F1F5F9]'
                    }`}
                  >
                    <svg width="17" height="17" viewBox="-14 -14 28 28" aria-hidden="true">
                      <path
                        d={getShapeSvgPath(beadShape, 20)}
                        fill="currentColor"
                      />
                    </svg>
                  </span>
                  <span
                    className={`text-[11px] font-medium leading-tight ${
                      mobileSheet === 'pix-beads'
                        ? 'text-[#1D4ED8] font-semibold'
                        : 'text-[#334155]'
                    }`}
                  >
                    Perles
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleMobileSheet('pix-colors')}
                  aria-expanded={mobileSheet === 'pix-colors'}
                  className="group flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition-colors"
                >
                  <span
                    className={`w-12 sm:w-14 h-7 rounded-full flex items-center justify-center transition-colors ${
                      mobileSheet === 'pix-colors'
                        ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                        : 'text-[#475569] group-hover:bg-[#F1F5F9]'
                    }`}
                  >
                    <Palette className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span
                    className={`text-[11px] font-medium leading-tight ${
                      mobileSheet === 'pix-colors'
                        ? 'text-[#1D4ED8] font-semibold'
                        : 'text-[#334155]'
                    }`}
                  >
                    Couleurs
                  </span>
                </button>
              </nav>
            )}
          </div>
        </div>

        {/* Desktop Footer Navigation Actions */}
        <div className="hidden lg:flex px-5 py-3.5 bg-[#F8FAFC] items-center justify-between gap-3">
          {step === 'crop' ? (
            <>
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2 rounded-lg text-xs font-medium text-[#475569] hover:bg-[#E9ECF2]"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={!rasterSource}
                onClick={() => goToStep('pixelize')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50"
              >
                <span>Suivant : Pixeliser</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => goToStep('crop')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-[#334155] bg-white shadow-xs hover:bg-[#F1F5F9]"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Retour au recadrage</span>
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onCancel}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium text-[#475569] hover:bg-[#E9ECF2]"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={!pixelResult || pixelResult.itemsToAdd.length === 0}
                  onClick={handleApply}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50"
                >
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>Appliquer sur la grille</span>
                </button>
              </div>
            </>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};
