import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Eraser,
  Hand,
  Maximize2,
  MousePointer2,
  PaintBucket,
  Paintbrush,
  Redo2,
  RotateCcw,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  BeadItem,
  BeadToolMode,
  GridCellCoord,
  ImageColorAdjustments,
  PatronTemplate,
  ProjectState,
  ShapeKind,
} from '../types/studio';
import {
  areAdjustmentsDefault,
  buildColorFilterString,
  cellCoordKey,
  clampFloatingPalettePosition,
  DEFAULT_IMAGE_ADJUSTMENTS,
  findItemAtCell,
  getCellsInSelectionRect,
  getShapeSvgPath,
  isPatronCellActive,
  mergeCellSelections,
  SHAPE_CATALOG,
  TOOL_SHORTCUTS,
} from '../utils/patternEngine';
import { BeadColorPalette } from './BeadColorPalette';

interface WorkspaceCanvasProps {
  project: ProjectState;
  template: PatronTemplate;
  toolMode: BeadToolMode;
  activeShape: ShapeKind;
  activeColor: string;
  canUndo: boolean;
  canRedo: boolean;
  selectedCells: GridCellCoord[];
  selectedItems: BeadItem[];
  onChangeToolMode: (mode: BeadToolMode) => void;
  onSelectShape: (shape: ShapeKind) => void;
  onSelectColor: (color: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onSetSelectedCells: (cells: GridCellCoord[]) => void;
  onToggleSelectCell: (cell: GridCellCoord) => void;
  onClearSelection: () => void;
  onPlaceBead: (col: number, row: number, silentIfBlocked?: boolean) => void;
  onPaintAtCell: (col: number, row: number) => void;
  onEraseAtCell: (col: number, row: number) => void;
  onMoveSelectedByDelta: (dCol: number, dRow: number, silentIfBlocked?: boolean) => boolean;
  onUpdateItem: (id: string, patch: Partial<BeadItem>, recordHistory?: boolean) => void;
  onCommitHistory: () => void;
  onDropFiles: (files: FileList) => void;
  onInactiveCellClick: () => void;
}

const CELL_SIZE = 100;
const PALETTE_WIDTH = 264;
const PALETTE_HEIGHT = 430;

type CanvasGesture =
  | {
      mode: 'draw';
      lastCol: number;
      lastRow: number;
    }
  | {
      mode: 'paint';
      lastCol: number;
      lastRow: number;
    }
  | {
      mode: 'erase';
      lastCol: number;
      lastRow: number;
    }
  | {
      mode: 'select-move';
      lastCol: number;
      lastRow: number;
      moved: boolean;
      warnedBlocked: boolean;
    }
  | {
      mode: 'select-marquee';
      startCol: number;
      startRow: number;
      currentCol: number;
      currentRow: number;
      additive: boolean;
      dragged: boolean;
    }
  | {
      mode: 'pan';
      lastClientX: number;
      lastClientY: number;
    };

export const WorkspaceCanvas: React.FC<WorkspaceCanvasProps> = ({
  project,
  template,
  toolMode,
  activeShape,
  activeColor,
  canUndo,
  canRedo,
  selectedCells,
  selectedItems,
  onChangeToolMode,
  onSelectShape,
  onSelectColor,
  onUndo,
  onRedo,
  onSetSelectedCells,
  onToggleSelectCell,
  onClearSelection,
  onPlaceBead,
  onPaintAtCell,
  onEraseAtCell,
  onMoveSelectedByDelta,
  onUpdateItem,
  onCommitHistory,
  onDropFiles,
  onInactiveCellClick,
}) => {
  const [zoom, setZoom] = useState<number>(100);
  const [isPanMode, setIsPanMode] = useState<boolean>(false);
  const [isSpacePressed, setIsSpacePressed] = useState<boolean>(false);
  const [isChordPanning, setIsChordPanning] = useState<boolean>(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [marqueeBox, setMarqueeBox] = useState<{
    minCol: number;
    maxCol: number;
    minRow: number;
    maxRow: number;
  } | null>(null);
  const [contextPalette, setContextPalette] = useState<{
    x: number;
    y: number;
    cell: GridCellCoord | null;
  } | null>(null);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const paletteRef = useRef<HTMLDivElement | null>(null);
  const gestureRef = useRef<CanvasGesture | null>(null);
  const suppressContextMenuRef = useRef<boolean>(false);

  useEffect(() => {
    setIsPanMode(false);
  }, [toolMode]);

  useEffect(() => {
    const isTypingTarget = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      return Boolean(
        el &&
          (el.tagName === 'INPUT' ||
            el.tagName === 'TEXTAREA' ||
            el.tagName === 'SELECT' ||
            el.isContentEditable)
      );
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isTypingTarget(e.target)) {
        e.preventDefault();
        setIsSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpacePressed(false);
      }
    };
    const onBlur = () => setIsSpacePressed(false);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useEffect(() => {
    if (!contextPalette) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setContextPalette(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [contextPalette]);

  useEffect(() => {
    const el = paletteRef.current;
    if (!contextPalette || !el || typeof window === 'undefined') return;
    const adjustPosition = () => {
      const rect = el.getBoundingClientRect();
      const clamped = clampFloatingPalettePosition(
        contextPalette.x,
        contextPalette.y,
        rect.width || PALETTE_WIDTH,
        rect.height || PALETTE_HEIGHT,
        window.innerWidth,
        window.innerHeight,
        12
      );
      if (clamped.x !== contextPalette.x || clamped.y !== contextPalette.y) {
        setContextPalette((prev) =>
          prev ? { ...prev, x: clamped.x, y: clamped.y } : prev
        );
      }
    };
    adjustPosition();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(adjustPosition);
    observer.observe(el);
    return () => observer.disconnect();
  }, [contextPalette]);

  const selectedCellKeySet = useMemo(
    () => new Set(selectedCells.map(cellCoordKey)),
    [selectedCells]
  );

  const singleSelectedItem =
    selectedItems.length === 1 &&
    selectedCells.length <= selectedItems[0].colSpan * selectedItems[0].rowSpan
      ? selectedItems[0]
      : null;

  const virtualWidth = Math.max(1, project.gridCols) * CELL_SIZE;
  const virtualHeight = Math.max(1, project.gridRows) * CELL_SIZE;

  const { cells, activeCount, threadSegments } = useMemo(() => {
    const cellList: Array<{ c: number; r: number; active: boolean }> = [];
    const activeSet = new Set<string>();
    for (let r = 1; r <= project.gridRows; r++) {
      for (let c = 1; c <= project.gridCols; c++) {
        const active = isPatronCellActive(
          template.maskKey,
          c,
          r,
          project.gridCols,
          project.gridRows
        );
        cellList.push({ c, r, active });
        if (active) activeSet.add(`${c}-${r}`);
      }
    }

    const segments: Array<{ x1: number; y1: number; x2: number; y2: number; key: string }> = [];
    for (let r = 1; r <= project.gridRows; r++) {
      for (let c = 1; c <= project.gridCols; c++) {
        if (!activeSet.has(`${c}-${r}`)) continue;
        const cx = (c - 0.5) * CELL_SIZE;
        const cy = (r - 0.5) * CELL_SIZE;
        if (activeSet.has(`${c + 1}-${r}`)) {
          segments.push({
            x1: cx,
            y1: cy,
            x2: cx + CELL_SIZE,
            y2: cy,
            key: `h-${c}-${r}`,
          });
        }
        if (activeSet.has(`${c}-${r + 1}`)) {
          segments.push({
            x1: cx,
            y1: cy,
            x2: cx,
            y2: cy + CELL_SIZE,
            key: `v-${c}-${r}`,
          });
        }
      }
    }

    return {
      cells: cellList,
      activeCount: activeSet.size,
      threadSegments: segments,
    };
  }, [template.maskKey, project.gridCols, project.gridRows]);

  const getCellFromClientPoint = (
    clientX: number,
    clientY: number
  ): { col: number; row: number } | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const relX = (clientX - rect.left) / rect.width;
    const relY = (clientY - rect.top) / rect.height;
    if (relX < 0 || relX > 1 || relY < 0 || relY > 1) return null;

    const col = Math.min(project.gridCols, Math.max(1, Math.floor(relX * project.gridCols) + 1));
    const row = Math.min(project.gridRows, Math.max(1, Math.floor(relY * project.gridRows) + 1));
    return { col, row };
  };

  const startPanGesture = (clientX: number, clientY: number) => {
    setMarqueeBox(null);
    gestureRef.current = {
      mode: 'pan',
      lastClientX: clientX,
      lastClientY: clientY,
    };
    setIsChordPanning(true);
  };

  const handleMouseDown = (e: React.MouseEvent<Element>) => {
    if ((e.buttons & 3) === 3) {
      e.preventDefault();
      suppressContextMenuRef.current = true;
      if (gestureRef.current?.mode !== 'pan') {
        startPanGesture(e.clientX, e.clientY);
      }
    } else if (e.button === 2) {
      suppressContextMenuRef.current = false;
    }
  };

  const handleMouseUp = (e: React.MouseEvent<Element>) => {
    if (
      gestureRef.current?.mode === 'pan' &&
      !isPanMode &&
      !isSpacePressed &&
      (e.buttons & 3) !== 3 &&
      (e.buttons & 4) === 0
    ) {
      gestureRef.current = null;
      setIsChordPanning(false);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const isBothButtons = (e.buttons & 3) === 3;
    if (e.button === 2 && !isBothButtons) {
      suppressContextMenuRef.current = false;
    }

    if (isPanMode || isSpacePressed || e.button === 1 || isBothButtons) {
      e.preventDefault();
      if (isBothButtons || e.button === 2) {
        suppressContextMenuRef.current = true;
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      startPanGesture(e.clientX, e.clientY);
      return;
    }

    if (e.button !== 0) return;
    const cell = getCellFromClientPoint(e.clientX, e.clientY);
    if (!cell) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    const active = isPatronCellActive(
      template.maskKey,
      cell.col,
      cell.row,
      project.gridCols,
      project.gridRows
    );
    const hitItem = findItemAtCell(project.items, cell.col, cell.row);

    if (toolMode === 'draw') {
      if (!active) {
        onInactiveCellClick();
        return;
      }
      onPlaceBead(cell.col, cell.row, false);
      gestureRef.current = {
        mode: 'draw',
        lastCol: cell.col,
        lastRow: cell.row,
      };
      return;
    }

    if (toolMode === 'paint') {
      onPaintAtCell(cell.col, cell.row);
      gestureRef.current = {
        mode: 'paint',
        lastCol: cell.col,
        lastRow: cell.row,
      };
      return;
    }

    if (toolMode === 'erase') {
      if (hitItem) {
        onEraseAtCell(cell.col, cell.row);
      }
      gestureRef.current = {
        mode: 'erase',
        lastCol: cell.col,
        lastRow: cell.row,
      };
      return;
    }

    // Multi-cell select & drag-move mode
    const isCellSelected = selectedCellKeySet.has(cellCoordKey(cell));
    const isAdditive = (e.ctrlKey && e.shiftKey) || e.shiftKey || e.ctrlKey || e.metaKey;

    if (isCellSelected && hitItem && !isAdditive) {
      gestureRef.current = {
        mode: 'select-move',
        lastCol: cell.col,
        lastRow: cell.row,
        moved: false,
        warnedBlocked: false,
      };
    } else {
      gestureRef.current = {
        mode: 'select-marquee',
        startCol: cell.col,
        startRow: cell.row,
        currentCol: cell.col,
        currentRow: cell.row,
        additive: isAdditive,
        dragged: false,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if ((e.buttons & 3) === 3 && gestureRef.current?.mode !== 'pan') {
      suppressContextMenuRef.current = true;
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      startPanGesture(e.clientX, e.clientY);
    }

    const gesture = gestureRef.current;
    if (!gesture) return;

    if (gesture.mode === 'pan') {
      const chordOrMiddlePan = (e.buttons & 3) === 3 || (e.buttons & 4) !== 0;
      const singlePan =
        (isPanMode || isSpacePressed) &&
        (e.pointerType !== 'mouse' || (e.buttons & 1) !== 0);
      if (!chordOrMiddlePan && !singlePan) {
        gestureRef.current = null;
        setIsChordPanning(false);
        return;
      }
      const dx = e.clientX - gesture.lastClientX;
      const dy = e.clientY - gesture.lastClientY;
      gesture.lastClientX = e.clientX;
      gesture.lastClientY = e.clientY;
      if (viewportRef.current) {
        viewportRef.current.scrollLeft -= dx;
        viewportRef.current.scrollTop -= dy;
      }
      return;
    }

    const cell = getCellFromClientPoint(e.clientX, e.clientY);
    if (!cell) return;

    if (gesture.mode === 'draw') {
      if (cell.col === gesture.lastCol && cell.row === gesture.lastRow) return;
      gesture.lastCol = cell.col;
      gesture.lastRow = cell.row;
      onPlaceBead(cell.col, cell.row, true);
    } else if (gesture.mode === 'paint') {
      if (cell.col === gesture.lastCol && cell.row === gesture.lastRow) return;
      gesture.lastCol = cell.col;
      gesture.lastRow = cell.row;
      onPaintAtCell(cell.col, cell.row);
    } else if (gesture.mode === 'erase') {
      if (cell.col === gesture.lastCol && cell.row === gesture.lastRow) return;
      gesture.lastCol = cell.col;
      gesture.lastRow = cell.row;
      onEraseAtCell(cell.col, cell.row);
    } else if (gesture.mode === 'select-move') {
      const dCol = cell.col - gesture.lastCol;
      const dRow = cell.row - gesture.lastRow;
      if (dCol === 0 && dRow === 0) return;

      const movedOk = onMoveSelectedByDelta(dCol, dRow, gesture.warnedBlocked);
      if (movedOk) {
        gesture.lastCol = cell.col;
        gesture.lastRow = cell.row;
        gesture.moved = true;
        gesture.warnedBlocked = false;
      } else {
        gesture.warnedBlocked = true;
      }
    } else if (gesture.mode === 'select-marquee') {
      if (cell.col === gesture.currentCol && cell.row === gesture.currentRow) {
        return;
      }
      gesture.currentCol = cell.col;
      gesture.currentRow = cell.row;
      gesture.dragged = true;
      setMarqueeBox({
        minCol: Math.min(gesture.startCol, cell.col),
        maxCol: Math.max(gesture.startCol, cell.col),
        minRow: Math.min(gesture.startRow, cell.row),
        maxRow: Math.max(gesture.startRow, cell.row),
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const gesture = gestureRef.current;
    if (!gesture) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    gestureRef.current = null;
    setIsChordPanning(false);

    if (gesture.mode === 'pan') {
      return;
    }

    if (gesture.mode === 'paint') {
      onCommitHistory();
      return;
    }

    if (gesture.mode === 'select-move') {
      if (gesture.moved) {
        onCommitHistory();
      } else {
        // Plain click without modifier deselects multi-selection and keeps only this 1 cell
        onSetSelectedCells([{ col: gesture.lastCol, row: gesture.lastRow }]);
      }
      return;
    }

    if (gesture.mode === 'select-marquee') {
      setMarqueeBox(null);
      if (gesture.dragged) {
        const rectCells = getCellsInSelectionRect(
          { col: gesture.startCol, row: gesture.startRow },
          { col: gesture.currentCol, row: gesture.currentRow },
          template.maskKey,
          project.gridCols,
          project.gridRows
        );
        if (gesture.additive) {
          onSetSelectedCells(mergeCellSelections(selectedCells, rectCells));
        } else {
          onSetSelectedCells(rectCells);
        }
      } else {
        const clickedCell = { col: gesture.startCol, row: gesture.startRow };
        const active = isPatronCellActive(
          template.maskKey,
          clickedCell.col,
          clickedCell.row,
          project.gridCols,
          project.gridRows
        );
        if (active) {
          if (gesture.additive) {
            onToggleSelectCell(clickedCell);
          } else {
            onSetSelectedCells([clickedCell]);
          }
        } else if (!gesture.additive) {
          onClearSelection();
        }
      }
    }
  };

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (svgRef.current && svgRef.current.contains(e.target as Node)) return;
    const isBothButtons = (e.buttons & 3) === 3;
    if (e.button === 2 && !isBothButtons) {
      suppressContextMenuRef.current = false;
    }
    if (isPanMode || isSpacePressed || e.button === 1 || isBothButtons) {
      e.preventDefault();
      if (isBothButtons || e.button === 2) {
        suppressContextMenuRef.current = true;
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      startPanGesture(e.clientX, e.clientY);
    }
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (svgRef.current && svgRef.current.contains(e.target as Node)) return;
    if ((e.buttons & 3) === 3 && gestureRef.current?.mode !== 'pan') {
      suppressContextMenuRef.current = true;
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      startPanGesture(e.clientX, e.clientY);
    }
    const gesture = gestureRef.current;
    if (!gesture || gesture.mode !== 'pan') return;
    const chordOrMiddlePan = (e.buttons & 3) === 3 || (e.buttons & 4) !== 0;
    const singlePan =
      (isPanMode || isSpacePressed) &&
      (e.pointerType !== 'mouse' || (e.buttons & 1) !== 0);
    if (!chordOrMiddlePan && !singlePan) {
      gestureRef.current = null;
      setIsChordPanning(false);
      return;
    }
    const dx = e.clientX - gesture.lastClientX;
    const dy = e.clientY - gesture.lastClientY;
    gesture.lastClientX = e.clientX;
    gesture.lastClientY = e.clientY;
    if (viewportRef.current) {
      viewportRef.current.scrollLeft -= dx;
      viewportRef.current.scrollTop -= dy;
    }
  };

  const handleViewportPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (svgRef.current && svgRef.current.contains(e.target as Node)) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (gestureRef.current?.mode === 'pan') {
      gestureRef.current = null;
      setIsChordPanning(false);
    }
  };

  const handleQuickAdjustment = (
    key: keyof ImageColorAdjustments,
    value: number
  ) => {
    if (!singleSelectedItem || singleSelectedItem.kind !== 'image') return;
    onUpdateItem(
      singleSelectedItem.id,
      {
        imageAdjustments: {
          ...singleSelectedItem.imageAdjustments,
          [key]: value,
        },
      },
      false
    );
  };

  const handleResetImageColors = () => {
    if (!singleSelectedItem || singleSelectedItem.kind !== 'image') return;
    onUpdateItem(
      singleSelectedItem.id,
      {
        imageAdjustments: { ...DEFAULT_IMAGE_ADJUSTMENTS },
      },
      true
    );
  };

  const zoomFactor = zoom / 100;
  const aspect = project.gridCols / Math.max(1, project.gridRows);
  const artboardWidthCss = `min(560px, 74vw, calc(500px * ${aspect.toFixed(3)}))`;
  const zoomedArtboardWidthCss = `calc(${artboardWidthCss} * ${zoomFactor})`;
  const cursorClass = isChordPanning
    ? 'cursor-grabbing'
    : isPanMode || isSpacePressed
    ? 'cursor-grab active:cursor-grabbing'
    : toolMode === 'draw' || toolMode === 'paint'
    ? 'cursor-crosshair'
    : toolMode === 'erase'
    ? 'cursor-cell'
    : 'cursor-pointer';

  const openPaletteAtClientPoint = (clientX: number, clientY: number) => {
    const cell = getCellFromClientPoint(clientX, clientY);
    const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const viewportH = typeof window !== 'undefined' ? window.innerHeight : 900;
    const coords = clampFloatingPalettePosition(
      clientX,
      clientY,
      PALETTE_WIDTH,
      PALETTE_HEIGHT,
      viewportW,
      viewportH,
      12
    );
    setContextPalette({ ...coords, cell });
  };

  const contextCellItem = contextPalette?.cell
    ? findItemAtCell(project.items, contextPalette.cell.col, contextPalette.cell.row)
    : null;
  const isContextCellActive = contextPalette?.cell
    ? isPatronCellActive(
        template.maskKey,
        contextPalette.cell.col,
        contextPalette.cell.row,
        project.gridCols,
        project.gridRows
      )
    : false;

  return (
    <main
      aria-label="Zone de travail centrale"
      onContextMenu={(e) => {
        e.preventDefault();
        if (suppressContextMenuRef.current || (e.buttons & 1) !== 0) {
          suppressContextMenuRef.current = false;
          return;
        }
        openPaletteAtClientPoint(e.clientX, e.clientY);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragOver(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          onDropFiles(e.dataTransfer.files);
        }
      }}
      className="flex-1 drafting-mat relative flex flex-col overflow-hidden min-w-0"
    >
      {/* Inline Image Color Adjustment Strip */}
      {singleSelectedItem?.kind === 'image' && (
        <div
          role="region"
          aria-label="Ajustement rapide des couleurs de l'image"
          onContextMenu={(e) => e.stopPropagation()}
          className="mx-4 mt-3 px-4 py-2.5 bg-white rounded-xl shadow-sm space-y-2 z-10 shrink-0"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-[#14181F] whitespace-nowrap">
              Couleurs de l’image
            </span>
            <button
              type="button"
              onClick={handleResetImageColors}
              disabled={areAdjustmentsDefault(singleSelectedItem.imageAdjustments)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F5F6F8] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] text-[11px] font-medium text-[#334155] disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Réinitialiser</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-x-4 gap-y-2">
            <InlineColorSlider
              id="inline-brightness"
              label="Luminosité"
              value={singleSelectedItem.imageAdjustments.brightness}
              min={20}
              max={200}
              unit="%"
              onChange={(v) => handleQuickAdjustment('brightness', v)}
              onCommit={onCommitHistory}
            />
            <InlineColorSlider
              id="inline-contrast"
              label="Contraste"
              value={singleSelectedItem.imageAdjustments.contrast}
              min={20}
              max={200}
              unit="%"
              onChange={(v) => handleQuickAdjustment('contrast', v)}
              onCommit={onCommitHistory}
            />
            <InlineColorSlider
              id="inline-saturation"
              label="Saturation"
              value={singleSelectedItem.imageAdjustments.saturation}
              min={0}
              max={200}
              unit="%"
              onChange={(v) => handleQuickAdjustment('saturation', v)}
              onCommit={onCommitHistory}
            />
            <InlineColorSlider
              id="inline-hue"
              label="Teinte"
              value={singleSelectedItem.imageAdjustments.hue}
              min={-180}
              max={180}
              unit="°"
              onChange={(v) => handleQuickAdjustment('hue', v)}
              onCommit={onCommitHistory}
            />
          </div>
        </div>
      )}

      {/* Centered Canvas Viewport */}
      <div
        ref={viewportRef}
        onPointerDown={handleViewportPointerDown}
        onPointerMove={handleViewportPointerMove}
        onPointerUp={handleViewportPointerUp}
        onPointerCancel={handleViewportPointerUp}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
        className={`flex-1 overflow-auto flex ${
          isChordPanning ? 'cursor-grabbing' : isPanMode || isSpacePressed ? 'cursor-grab' : ''
        }`}
      >
        <div className="m-auto shrink-0 p-5 sm:p-8 pb-24 sm:pb-24">
          <div className="relative">
          {/* Template & Grid Dimension Header Readout */}
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2 px-0.5 text-[11px] text-[#475569]">
            <span className="font-medium text-[#14181F]">{template.name}</span>
            <span className="font-mono-num">
              {project.gridCols} col. × {project.gridRows} lig. · {project.items.length}/{activeCount} cases · Perles {template.beadSizeMm} mm
            </span>
          </div>

          <div className="flex flex-col">
            {/* Column Index Ruler */}
            {project.showGrid && (
              <div className="flex items-end pb-1">
                <div className="w-6 shrink-0" aria-hidden="true" />
                <div
                  aria-hidden="true"
                  className="grid flex-1 select-none"
                  style={{
                    gridTemplateColumns: `repeat(${project.gridCols}, minmax(0, 1fr))`,
                  }}
                >
                  {Array.from({ length: project.gridCols }, (_, idx) => {
                    const num = idx + 1;
                    const showNum =
                      project.gridCols <= 20 ||
                      num === 1 ||
                      (num % 5 === 0 && project.gridCols - num >= 3) ||
                      num === project.gridCols;
                    return (
                      <span
                        key={idx}
                        className="text-center font-mono-num text-[10px] text-[#64748B] whitespace-nowrap"
                      >
                        {showNum ? num : ''}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-stretch">
              {/* Row Index Ruler */}
              {project.showGrid && (
                <div
                  aria-hidden="true"
                  className="w-6 shrink-0 flex flex-col justify-between py-0 pr-1.5 select-none"
                >
                  {Array.from({ length: project.gridRows }, (_, idx) => {
                    const num = idx + 1;
                    const showNum =
                      project.gridRows <= 20 ||
                      num === 1 ||
                      (num % 5 === 0 && project.gridRows - num >= 3) ||
                      num === project.gridRows;
                    return (
                      <span
                        key={idx}
                        className="flex-1 flex items-center justify-end font-mono-num text-[10px] text-[#64748B]"
                      >
                        {showNum ? num : ''}
                      </span>
                    );
                  })}
                </div>
              )}

              {/* Main Perlage Artboard */}
              <div
                data-testid="pattern-workspace"
                className="bg-white rounded-sm shadow-[0_8px_28px_rgba(15,23,42,0.09)] overflow-hidden transition-[width] duration-150 ease-out"
                style={{
                  width: zoomedArtboardWidthCss,
                  aspectRatio: `${project.gridCols} / ${project.gridRows}`,
                }}
              >
                <svg
                  ref={svgRef}
                  data-testid="pattern-svg"
                  viewBox={`0 0 ${virtualWidth} ${virtualHeight}`}
                  className={`w-full h-full block touch-none ${cursorClass}`}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  onMouseDown={handleMouseDown}
                  onMouseUp={handleMouseUp}
                >
                  <defs>
                    <pattern
                      id="inactive-cell-hatch"
                      width="20"
                      height="20"
                      patternUnits="userSpaceOnUse"
                      patternTransform="rotate(45)"
                    >
                      <rect width="20" height="20" fill="#EDF0F5" />
                      <line
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="20"
                        stroke="#D8DEE8"
                        strokeWidth="4"
                      />
                    </pattern>
                  </defs>

                  {/* Object Mask Grid Cells */}
                  <g>
                    {cells.map(({ c, r, active }) => {
                      const x = (c - 1) * CELL_SIZE;
                      const y = (r - 1) * CELL_SIZE;
                      return (
                        <g
                          key={`cell-${c}-${r}`}
                          data-cell={`${c}-${r}`}
                          data-active={active ? 'true' : 'false'}
                        >
                          <rect
                            x={x}
                            y={y}
                            width={CELL_SIZE}
                            height={CELL_SIZE}
                            fill={
                              active
                                ? project.backgroundColor
                                : 'url(#inactive-cell-hatch)'
                            }
                            stroke={
                              project.showGrid
                                ? active
                                  ? 'rgba(30, 64, 175, 0.22)'
                                  : 'rgba(148, 163, 184, 0.28)'
                                : 'none'
                            }
                            strokeWidth={project.showGrid ? 2 : 0}
                          />
                          {active &&
                            project.showGrid &&
                            project.gridCols <= 24 &&
                            project.gridRows <= 24 && (
                              <circle
                                cx={x + CELL_SIZE / 2}
                                cy={y + CELL_SIZE / 2}
                                r={4}
                                fill="rgba(148, 163, 184, 0.35)"
                                pointerEvents="none"
                              />
                            )}
                        </g>
                      );
                    })}
                  </g>

                  {/* Bead Weaving Thread Guides */}
                  {project.showThreads && (
                    <g pointerEvents="none" opacity={0.5}>
                      {threadSegments.map((seg) => (
                        <line
                          key={seg.key}
                          x1={seg.x1}
                          y1={seg.y1}
                          x2={seg.x2}
                          y2={seg.y2}
                          stroke="#94A3B8"
                          strokeWidth={4}
                          strokeLinecap="round"
                        />
                      ))}
                    </g>
                  )}

                  {/* Non-overlapping Beads & Placed Images */}
                  <g>
                    {project.items.map((item) => {
                      const cx = (item.col - 1 + item.colSpan / 2) * CELL_SIZE;
                      const cy = (item.row - 1 + item.rowSpan / 2) * CELL_SIZE;
                      const boxW = item.colSpan * CELL_SIZE * (item.cellScale / 100);
                      const boxH = item.rowSpan * CELL_SIZE * (item.cellScale / 100);
                      const opacity = Math.max(0, Math.min(1, item.opacity / 100));

                      if (item.kind === 'shape' && item.shape) {
                        const shapeScale = Math.min(boxW, boxH) / 100;
                        const pathData = getShapeSvgPath(item.shape, 100);
                        return (
                          <g
                            key={item.id}
                            data-item-id={item.id}
                            data-col={item.col}
                            data-row={item.row}
                            opacity={opacity}
                            transform={`translate(${cx}, ${cy}) rotate(${item.rotation}) scale(${shapeScale.toFixed(3)})`}
                          >
                            <path
                              d={pathData}
                              fill={item.color}
                              stroke="rgba(15, 23, 42, 0.24)"
                              strokeWidth={3}
                            />
                            {item.shape === 'circle' && (
                              <circle
                                cx={-16}
                                cy={-16}
                                r={11}
                                fill="rgba(255, 255, 255, 0.42)"
                                pointerEvents="none"
                              />
                            )}
                          </g>
                        );
                      }

                      if (item.kind === 'image' && item.imageSrc) {
                        const aspectRatio = item.imageAspectRatio || 1;
                        let imgW = boxW;
                        let imgH = imgW / aspectRatio;
                        if (imgH > boxH) {
                          imgH = boxH;
                          imgW = imgH * aspectRatio;
                        }
                        const filterCss = buildColorFilterString(item.imageAdjustments);
                        return (
                          <g
                            key={item.id}
                            data-item-id={item.id}
                            data-col={item.col}
                            data-row={item.row}
                            opacity={opacity}
                            style={{ filter: filterCss }}
                            transform={`translate(${cx}, ${cy}) rotate(${item.rotation})`}
                          >
                            <image
                              href={item.imageSrc}
                              x={-imgW / 2}
                              y={-imgH / 2}
                              width={imgW}
                              height={imgH}
                              preserveAspectRatio="xMidYMid meet"
                            />
                          </g>
                        );
                      }

                      return null;
                    })}
                  </g>

                  {/* Selected Cells Highlight Overlays */}
                  {selectedCells.length > 0 && (
                    <g pointerEvents="none">
                      {selectedCells.map((cell) => (
                        <rect
                          key={`sel-${cell.col}-${cell.row}`}
                          data-selected-cell={`${cell.col}-${cell.row}`}
                          x={(cell.col - 1) * CELL_SIZE + 3}
                          y={(cell.row - 1) * CELL_SIZE + 3}
                          width={CELL_SIZE - 6}
                          height={CELL_SIZE - 6}
                          fill="rgba(37, 99, 235, 0.14)"
                          stroke="#2563EB"
                          strokeWidth={4}
                          rx={5}
                        />
                      ))}
                    </g>
                  )}

                  {/* Multi-cell Image Item Bounding Frame */}
                  {singleSelectedItem &&
                    (singleSelectedItem.colSpan > 1 ||
                      singleSelectedItem.rowSpan > 1) && (
                      <rect
                        x={(singleSelectedItem.col - 1) * CELL_SIZE + 3}
                        y={(singleSelectedItem.row - 1) * CELL_SIZE + 3}
                        width={singleSelectedItem.colSpan * CELL_SIZE - 6}
                        height={singleSelectedItem.rowSpan * CELL_SIZE - 6}
                        fill="none"
                        stroke="#2563EB"
                        strokeWidth={5}
                        strokeDasharray="10 6"
                        rx={6}
                        pointerEvents="none"
                      />
                    )}

                  {/* Live Marquee Drag Selection Box */}
                  {marqueeBox && (
                    <rect
                      data-testid="marquee-selection-box"
                      x={(marqueeBox.minCol - 1) * CELL_SIZE + 3}
                      y={(marqueeBox.minRow - 1) * CELL_SIZE + 3}
                      width={(marqueeBox.maxCol - marqueeBox.minCol + 1) * CELL_SIZE - 6}
                      height={(marqueeBox.maxRow - marqueeBox.minRow + 1) * CELL_SIZE - 6}
                      fill="rgba(37, 99, 235, 0.12)"
                      stroke="#1D4ED8"
                      strokeWidth={5}
                      strokeDasharray="12 6"
                      rx={6}
                      pointerEvents="none"
                    />
                  )}
                </svg>
              </div>
            </div>
          </div>
          </div>
        </div>
      </div>

      {/* Bottom Right Floating Zoom Controls */}
      <div
        onContextMenu={(e) => e.stopPropagation()}
        className="absolute bottom-20 right-3 lg:bottom-4 lg:right-4 flex items-center gap-1 bg-white rounded-xl p-1 shadow-md"
      >
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(50, z - 15))}
          aria-label="Dézoomer"
          className="p-1.5 rounded text-[#475569] hover:bg-[#F5F6F8] hover:text-[#14181F]"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <span className="font-mono-num text-xs font-medium text-[#14181F] px-2 min-w-[48px] text-center">
          {zoom}%
        </span>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(180, z + 15))}
          aria-label="Zoomer"
          className="p-1.5 rounded text-[#475569] hover:bg-[#F5F6F8] hover:text-[#14181F]"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoom(100)}
          aria-label="Réinitialiser le zoom à 100%"
          className="p-1.5 rounded text-[#475569] hover:bg-[#F5F6F8] hover:text-[#14181F]"
          title="Ajuster à 100%"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
        <div className="w-px h-4 bg-[#E2E8F0] mx-0.5" aria-hidden="true" />
        <button
          type="button"
          onClick={() => setIsPanMode((v) => !v)}
          aria-pressed={isPanMode}
          aria-label="Déplacer la vue (Main)"
          title="Déplacer la vue (Clic droit + clic gauche, ou Espace + glisser)"
          className={`p-1.5 rounded transition-colors ${
            isPanMode
              ? 'bg-[#EFF6FF] text-[#1D4ED8]'
              : 'text-[#475569] hover:bg-[#F5F6F8] hover:text-[#14181F]'
          }`}
        >
          <Hand className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Right-Click Floating Tool Palette */}
      {contextPalette && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={(e) => {
              e.stopPropagation();
              setContextPalette(null);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              openPaletteAtClientPoint(e.clientX, e.clientY);
            }}
            aria-hidden="true"
          />
          <div
            ref={paletteRef}
            role="dialog"
            aria-label="Palette d’outils"
            data-testid="canvas-context-palette"
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            style={{
              left: `${contextPalette.x}px`,
              top: `${contextPalette.y}px`,
              width: `${PALETTE_WIDTH}px`,
            }}
            className="fixed z-50 bg-white rounded-2xl shadow-2xl p-3.5 space-y-3 select-none max-h-[calc(100vh-24px)] overflow-y-auto"
          >
            {/* Header + Quick Undo/Redo */}
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-xs font-semibold text-[#14181F]">
                Palette d’outils
              </span>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => {
                    onUndo();
                    setContextPalette(null);
                  }}
                  disabled={!canUndo}
                  aria-label="Annuler"
                  title="Annuler"
                  className="p-1.5 rounded-md text-[#475569] hover:bg-[#F5F6F8] disabled:opacity-35 disabled:pointer-events-none transition-colors"
                >
                  <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onRedo();
                    setContextPalette(null);
                  }}
                  disabled={!canRedo}
                  aria-label="Rétablir"
                  title="Rétablir"
                  className="p-1.5 rounded-md text-[#475569] hover:bg-[#F5F6F8] disabled:opacity-35 disabled:pointer-events-none transition-colors"
                >
                  <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setContextPalette(null)}
                  aria-label="Fermer la palette"
                  className="p-1.5 rounded-md text-[#64748B] hover:bg-[#F5F6F8] hover:text-[#14181F] transition-colors"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Tool Modes */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#F5F6F8] rounded-xl">
              <button
                type="button"
                data-testid="palette-tool-draw"
                title={`Poser (${TOOL_SHORTCUTS.draw})`}
                onClick={() => {
                  onChangeToolMode('draw');
                  setContextPalette(null);
                }}
                aria-pressed={toolMode === 'draw'}
                className={`inline-flex items-center justify-between gap-1 py-1.5 px-2 rounded-lg text-xs font-medium transition-colors ${
                  toolMode === 'draw'
                    ? 'bg-white text-[#1D4ED8] shadow-xs'
                    : 'text-[#475569] hover:text-[#14181F]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Paintbrush className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Poser</span>
                </span>
                <kbd
                  aria-hidden="true"
                  className={`hidden md:inline-block px-1 py-0.5 rounded text-[10px] font-mono-num leading-none ${
                    toolMode === 'draw'
                      ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                      : 'bg-[#E2E8F0]/75 text-[#64748B]'
                  }`}
                >
                  {TOOL_SHORTCUTS.draw}
                </kbd>
              </button>
              <button
                type="button"
                data-testid="palette-tool-paint"
                title={`Peindre (${TOOL_SHORTCUTS.paint})`}
                onClick={() => {
                  onChangeToolMode('paint');
                  setContextPalette(null);
                }}
                aria-pressed={toolMode === 'paint'}
                className={`inline-flex items-center justify-between gap-1 py-1.5 px-2 rounded-lg text-xs font-medium transition-colors ${
                  toolMode === 'paint'
                    ? 'bg-white text-[#1D4ED8] shadow-xs'
                    : 'text-[#475569] hover:text-[#14181F]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <PaintBucket className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Peindre</span>
                </span>
                <kbd
                  aria-hidden="true"
                  className={`hidden md:inline-block px-1 py-0.5 rounded text-[10px] font-mono-num leading-none ${
                    toolMode === 'paint'
                      ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                      : 'bg-[#E2E8F0]/75 text-[#64748B]'
                  }`}
                >
                  {TOOL_SHORTCUTS.paint}
                </kbd>
              </button>
              <button
                type="button"
                data-testid="palette-tool-select"
                title={`Sélection (${TOOL_SHORTCUTS.select})`}
                onClick={() => {
                  onChangeToolMode('select');
                  setContextPalette(null);
                }}
                aria-pressed={toolMode === 'select'}
                className={`inline-flex items-center justify-between gap-1 py-1.5 px-2 rounded-lg text-xs font-medium transition-colors ${
                  toolMode === 'select'
                    ? 'bg-white text-[#1D4ED8] shadow-xs'
                    : 'text-[#475569] hover:text-[#14181F]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <MousePointer2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sélection</span>
                </span>
                <kbd
                  aria-hidden="true"
                  className={`hidden md:inline-block px-1 py-0.5 rounded text-[10px] font-mono-num leading-none ${
                    toolMode === 'select'
                      ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                      : 'bg-[#E2E8F0]/75 text-[#64748B]'
                  }`}
                >
                  {TOOL_SHORTCUTS.select}
                </kbd>
              </button>
              <button
                type="button"
                data-testid="palette-tool-erase"
                title={`Gomme (${TOOL_SHORTCUTS.erase})`}
                onClick={() => {
                  onChangeToolMode('erase');
                  setContextPalette(null);
                }}
                aria-pressed={toolMode === 'erase'}
                className={`inline-flex items-center justify-between gap-1 py-1.5 px-2 rounded-lg text-xs font-medium transition-colors ${
                  toolMode === 'erase'
                    ? 'bg-white text-[#DC2626] shadow-xs'
                    : 'text-[#475569] hover:text-[#14181F]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Gomme</span>
                </span>
                <kbd
                  aria-hidden="true"
                  className={`hidden md:inline-block px-1 py-0.5 rounded text-[10px] font-mono-num leading-none ${
                    toolMode === 'erase'
                      ? 'bg-[#FEF2F2] text-[#DC2626]'
                      : 'bg-[#E2E8F0]/75 text-[#64748B]'
                  }`}
                >
                  {TOOL_SHORTCUTS.erase}
                </kbd>
              </button>
            </div>

            {/* Bead Shapes */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-[#64748B]">Formes</span>
              <div className="grid grid-cols-4 gap-1.5">
                {SHAPE_CATALOG.map((shapeDef) => {
                  const isActive = activeShape === shapeDef.id;
                  return (
                    <button
                      key={shapeDef.id}
                      type="button"
                      title={shapeDef.label}
                      aria-label={shapeDef.label}
                      data-testid={`palette-shape-${shapeDef.id}`}
                      onClick={() => {
                        onSelectShape(shapeDef.id);
                        setContextPalette(null);
                      }}
                      className={`flex items-center justify-center p-2 rounded-lg transition-all ${
                        isActive
                          ? 'bg-[#EFF6FF] ring-2 ring-[#1D4ED8]/35'
                          : 'bg-[#F5F6F8] hover:bg-[#EFF6FF]/60'
                      }`}
                    >
                      <svg width="16" height="16" viewBox="-14 -14 28 28" aria-hidden="true">
                        <path
                          d={getShapeSvgPath(shapeDef.id, 20)}
                          fill={isActive ? activeColor : '#334155'}
                          stroke="rgba(15,23,42,0.2)"
                          strokeWidth="1.2"
                        />
                      </svg>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Color Palette */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-[#64748B]">Couleurs</span>
              <BeadColorPalette
                color={activeColor}
                onChange={(hex) => onSelectColor(hex)}
                onAfterSwatchPick={() => setContextPalette(null)}
                compact
                ariaLabelPrefix="Couleur"
              />
            </div>

            {/* Contextual Cell Action */}
            {contextPalette.cell && isContextCellActive && (
              <div className="pt-0.5">
                {contextCellItem ? (
                  <button
                    type="button"
                    data-testid="palette-erase-cell"
                    onClick={() => {
                      if (contextPalette.cell) {
                        onEraseAtCell(contextPalette.cell.col, contextPalette.cell.row);
                      }
                      setContextPalette(null);
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-[#FEF2F2] hover:bg-[#FEE2E2] text-xs font-medium text-[#DC2626] transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Supprimer cette perle</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="palette-place-cell"
                    onClick={() => {
                      if (contextPalette.cell) {
                        onPlaceBead(contextPalette.cell.col, contextPalette.cell.row, false);
                      }
                      setContextPalette(null);
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-lg bg-[#EFF6FF] hover:bg-[#DBEAFE] text-xs font-medium text-[#1D4ED8] transition-colors"
                  >
                    <Paintbrush className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Poser ici</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* Drag & Drop File Overlay */}
      {isDragOver && (
        <div className="absolute inset-0 bg-[#1D4ED8]/10 flex items-center justify-center z-30 pointer-events-none">
          <div className="bg-white px-6 py-4 rounded-2xl shadow-xl text-center">
            <p className="font-display text-sm font-semibold text-[#14181F]">
              Déposez votre image ici
            </p>
            <p className="text-xs text-[#64748B] mt-1">
              Formats acceptés : PNG, JPG, SVG
            </p>
          </div>
        </div>
      )}
    </main>
  );
};

interface InlineColorSliderProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (value: number) => void;
  onCommit: () => void;
}

const InlineColorSlider: React.FC<InlineColorSliderProps> = ({
  id,
  label,
  value,
  min,
  max,
  unit,
  onChange,
  onCommit,
}) => {
  return (
    <div className="flex items-center gap-2 min-w-0">
      <label htmlFor={id} className="text-[11px] font-medium text-[#475569] whitespace-nowrap w-16 shrink-0">
        {label}
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onMouseUp={onCommit}
        onTouchEnd={onCommit}
        className="flex-1 min-w-0 studio-slider"
      />
      <span className="font-mono-num text-[11px] text-[#14181F] w-9 text-right shrink-0">
        {value}
        {unit}
      </span>
    </div>
  );
};
