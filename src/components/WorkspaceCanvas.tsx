import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Contrast,
  Droplets,
  Eraser,
  Hand,
  Maximize2,
  MousePointer2,
  PaintBucket,
  Paintbrush,
  Palette,
  Redo2,
  RotateCcw,
  Sun,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { DialSliderDeck } from './DialSliderDeck';
import {
  BeadItem,
  BeadToolMode,
  GridCellCoord,
  ImageColorAdjustments,
  MirrorDirection,
  PatronTemplate,
  ProjectState,
  ShapeKind,
  WeavingType,
} from '../types/studio';
import {
  areAdjustmentsDefault,
  buildColorFilterString,
  buildDynamicThreadPlan,
  cellCoordKey,
  clampFloatingPalettePosition,
  DEFAULT_IMAGE_ADJUSTMENTS,
  findItemAtCell,
  getCanvasColorHistory,
  getCellsInSelectionRect,
  getShapeSvgPath,
  isPatronCellActive,
  mergeCellSelections,
  resolveMirrorAxisPos,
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
  zoom: number;
  minZoom: number;
  maxZoom: number;
  isPanMode: boolean;
  selectedCells: GridCellCoord[];
  selectedItems: BeadItem[];
  onChangeZoom: (updater: number | ((prev: number) => number)) => void;
  onTogglePanMode: () => void;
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
  mirrorDirection?: MirrorDirection | null;
  mirrorAxisRatio?: number;
  onMirrorAxisChange?: (ratio: number) => void;
}

const CELL_SIZE = 100;
const PALETTE_WIDTH = 264;
const PALETTE_HEIGHT = 430;

function getPeyoteOffset(col: number, row: number): { offsetX: number; offsetY: number } {
  // En tissage peyote, les rangs pairs sont décalés de la moitié d'une cellule
  const isEvenRow = row % 2 === 0;
  return {
    offsetX: isEvenRow ? CELL_SIZE / 2 : 0,
    offsetY: 0,
  };
}

function shouldShowRulerNumber(
  num: number,
  total: number,
  zoomPercent: number
): boolean {
  if (zoomPercent >= 85 && total <= 20) return true;
  const step = zoomPercent < 65 && total > 24 ? 10 : 5;
  return (
    num === 1 ||
    (num % step === 0 && total - num >= Math.ceil(step / 2)) ||
    num === total
  );
}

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
  zoom,
  minZoom,
  maxZoom,
  isPanMode,
  selectedCells,
  selectedItems,
  onChangeZoom,
  onTogglePanMode,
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
  mirrorDirection = null,
  mirrorAxisRatio = 0.5,
  onMirrorAxisChange,
}) => {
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

  const colorHistory = useMemo(() => {
    const merged: string[] = [];
    const seen = new Set<string>();
    for (const hex of [
      activeColor,
      ...getCanvasColorHistory(project.items, 16),
    ]) {
      const key = (hex ?? '').toUpperCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      merged.push(key);
    }
    return merged.slice(0, 12);
  }, [project.items, activeColor]);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const paletteRef = useRef<HTMLDivElement | null>(null);
  const gestureRef = useRef<CanvasGesture | null>(null);
  const suppressContextMenuRef = useRef<boolean>(false);
  const zoomRef = useRef<number>(zoom);
  zoomRef.current = zoom;
  const zoomLimitsRef = useRef({ minZoom, maxZoom });
  zoomLimitsRef.current = { minZoom, maxZoom };
  const onChangeZoomRef = useRef(onChangeZoom);
  onChangeZoomRef.current = onChangeZoom;
  const activeTouchIdsRef = useRef<Set<number>>(new Set());
  const pinchStateRef = useRef<{
    initialDistance: number;
    initialZoom: number;
    lastMidX: number;
    lastMidY: number;
  } | null>(null);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const getTouchDistance = (t1: Touch, t2: Touch) =>
      Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

    const getTouchMidpoint = (t1: Touch, t2: Touch) => ({
      x: (t1.clientX + t2.clientX) / 2,
      y: (t1.clientY + t2.clientY) / 2,
    });

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length >= 2) {
        e.preventDefault();
        gestureRef.current = null;
        setMarqueeBox(null);
        setIsChordPanning(false);

        const dist = Math.max(10, getTouchDistance(e.touches[0], e.touches[1]));
        const mid = getTouchMidpoint(e.touches[0], e.touches[1]);
        pinchStateRef.current = {
          initialDistance: dist,
          initialZoom: zoomRef.current,
          lastMidX: mid.x,
          lastMidY: mid.y,
        };
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length < 2) return;
      e.preventDefault();

      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = getTouchDistance(t1, t2);
      const mid = getTouchMidpoint(t1, t2);

      if (!pinchStateRef.current) {
        pinchStateRef.current = {
          initialDistance: Math.max(10, dist),
          initialZoom: zoomRef.current,
          lastMidX: mid.x,
          lastMidY: mid.y,
        };
        return;
      }

      const scale = dist / pinchStateRef.current.initialDistance;
      const { minZoom: minZ, maxZoom: maxZ } = zoomLimitsRef.current;
      const nextZoom = Math.min(
        maxZ,
        Math.max(minZ, Math.round(pinchStateRef.current.initialZoom * scale))
      );
      onChangeZoomRef.current(nextZoom);

      const dx = mid.x - pinchStateRef.current.lastMidX;
      const dy = mid.y - pinchStateRef.current.lastMidY;
      pinchStateRef.current.lastMidX = mid.x;
      pinchStateRef.current.lastMidY = mid.y;
      viewport.scrollLeft -= dx;
      viewport.scrollTop -= dy;
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        pinchStateRef.current = null;
      }
      if (e.touches.length === 0) {
        activeTouchIdsRef.current.clear();
      }
    };

    viewport.addEventListener('touchstart', handleTouchStart, { passive: false });
    viewport.addEventListener('touchmove', handleTouchMove, { passive: false });
    viewport.addEventListener('touchend', handleTouchEnd);
    viewport.addEventListener('touchcancel', handleTouchEnd);

    return () => {
      viewport.removeEventListener('touchstart', handleTouchStart);
      viewport.removeEventListener('touchmove', handleTouchMove);
      viewport.removeEventListener('touchend', handleTouchEnd);
      viewport.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, []);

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

  const mirrorAxisDragRef = useRef(false);
  const mirrorIsHorizontal =
    mirrorDirection === 'left' || mirrorDirection === 'right';
  const mirrorAxisCells = mirrorDirection
    ? resolveMirrorAxisPos(
        mirrorDirection,
        mirrorAxisRatio,
        project.gridCols,
        project.gridRows
      )
    : 0;
  const mirrorAxisPx = mirrorAxisCells * CELL_SIZE;
  const mirrorZoneRect = mirrorDirection
    ? mirrorIsHorizontal
      ? mirrorDirection === 'left'
        ? {
            x: mirrorAxisPx,
            y: 0,
            width: virtualWidth - mirrorAxisPx,
            height: virtualHeight,
          }
        : { x: 0, y: 0, width: mirrorAxisPx, height: virtualHeight }
      : mirrorDirection === 'top'
        ? {
            x: 0,
            y: mirrorAxisPx,
            width: virtualWidth,
            height: virtualHeight - mirrorAxisPx,
          }
        : { x: 0, y: 0, width: virtualWidth, height: mirrorAxisPx }
    : null;

  const updateMirrorAxisFromClient = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg || !mirrorDirection || !onMirrorAxisChange) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dim = mirrorIsHorizontal ? project.gridCols : project.gridRows;
    const rel = mirrorIsHorizontal
      ? (clientX - rect.left) / rect.width
      : (clientY - rect.top) / rect.height;
    const posCells = Math.min(dim, Math.max(0, rel * dim));
    onMirrorAxisChange(Math.round(posCells * 2) / 2 / dim);
  };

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
        const { offsetX: ox1, offsetY: oy1 } = project.weavingType === 'peyote'
          ? getPeyoteOffset(c, r)
          : { offsetX: 0, offsetY: 0 };
        const cx = (c - 0.5) * CELL_SIZE + ox1;
        const cy = (r - 0.5) * CELL_SIZE + oy1;
        if (activeSet.has(`${c + 1}-${r}`)) {
          const { offsetX: ox2, offsetY: oy2 } = project.weavingType === 'peyote'
            ? getPeyoteOffset(c + 1, r)
            : { offsetX: 0, offsetY: 0 };
          segments.push({
            x1: cx,
            y1: cy,
            x2: (c + 0.5) * CELL_SIZE + ox2,
            y2: cy,
            key: `h-${c}-${r}`,
          });
        }
        if (activeSet.has(`${c}-${r + 1}`)) {
          const { offsetX: ox2, offsetY: oy2 } = project.weavingType === 'peyote'
            ? getPeyoteOffset(c, r + 1)
            : { offsetX: 0, offsetY: 0 };
          segments.push({
            x1: cx,
            y1: cy,
            x2: cx,
            y2: (r + 0.5) * CELL_SIZE + oy2,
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

  const dynamicThreadPlan = useMemo(
    () => buildDynamicThreadPlan(project.items, CELL_SIZE),
    [project.items]
  );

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
    if (e.pointerType === 'touch') {
      activeTouchIdsRef.current.add(e.pointerId);
      if (activeTouchIdsRef.current.size >= 2 || pinchStateRef.current) {
        gestureRef.current = null;
        setMarqueeBox(null);
        setIsChordPanning(false);
        return;
      }
    }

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
    if (
      pinchStateRef.current ||
      (e.pointerType === 'touch' && activeTouchIdsRef.current.size >= 2)
    ) {
      gestureRef.current = null;
      setMarqueeBox(null);
      return;
    }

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
    if (e.pointerType === 'touch') {
      activeTouchIdsRef.current.delete(e.pointerId);
    }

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
        if (e.ctrlKey || e.metaKey) {
          openPaletteAtClientPoint(e.clientX, e.clientY);
          return;
        }
        const cell = getCellFromClientPoint(e.clientX, e.clientY);
        if (cell) {
          setContextPalette(null);
          onEraseAtCell(cell.col, cell.row);
        }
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
      className="flex-1  relative flex flex-col overflow-hidden min-w-0 pb-[68px]"
    >
      {/* Inline Image Color Adjustment Strip */}
      <AnimatePresence>
        {singleSelectedItem?.kind === 'image' && (
          <motion.div
            key={singleSelectedItem.id}
            role="region"
            aria-label="Ajustement rapide des couleurs de l'image"
            onContextMenu={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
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

          <DialSliderDeck
            idPrefix="inline-color"
            options={[
              {
                id: 'brightness',
                label: 'Luminosité',
                shortLabel: 'Luminosité',
                value: singleSelectedItem.imageAdjustments.brightness,
                defaultValue: DEFAULT_IMAGE_ADJUSTMENTS.brightness,
                min: 20,
                max: 200,
                unit: '%',
                icon: <Sun className="w-4 h-4" aria-hidden="true" />,
                onChange: (v) => handleQuickAdjustment('brightness', v),
                onCommit: onCommitHistory,
              },
              {
                id: 'contrast',
                label: 'Contraste',
                shortLabel: 'Contraste',
                value: singleSelectedItem.imageAdjustments.contrast,
                defaultValue: DEFAULT_IMAGE_ADJUSTMENTS.contrast,
                min: 20,
                max: 200,
                unit: '%',
                icon: <Contrast className="w-4 h-4" aria-hidden="true" />,
                onChange: (v) => handleQuickAdjustment('contrast', v),
                onCommit: onCommitHistory,
              },
              {
                id: 'saturation',
                label: 'Saturation',
                shortLabel: 'Saturation',
                value: singleSelectedItem.imageAdjustments.saturation,
                defaultValue: DEFAULT_IMAGE_ADJUSTMENTS.saturation,
                min: 0,
                max: 200,
                unit: '%',
                icon: <Droplets className="w-4 h-4" aria-hidden="true" />,
                onChange: (v) => handleQuickAdjustment('saturation', v),
                onCommit: onCommitHistory,
              },
              {
                id: 'hue',
                label: 'Teinte',
                shortLabel: 'Teinte',
                value: singleSelectedItem.imageAdjustments.hue,
                defaultValue: DEFAULT_IMAGE_ADJUSTMENTS.hue,
                min: -180,
                max: 180,
                unit: '°',
                icon: <Palette className="w-4 h-4" aria-hidden="true" />,
                onChange: (v) => handleQuickAdjustment('hue', v),
                onCommit: onCommitHistory,
              },
            ]}
          />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Canvas Viewport + Top-Left Zoom Controls */}
      <div className="relative flex-1 flex min-h-0 overflow-hidden">
        <div
          ref={viewportRef}
          onPointerDown={handleViewportPointerDown}
          onPointerMove={handleViewportPointerMove}
          onPointerUp={handleViewportPointerUp}
          onPointerCancel={handleViewportPointerUp}
          onMouseDown={handleMouseDown}
          onMouseUp={handleMouseUp}
          className={`flex-1 overflow-auto flex touch-pan-x touch-pan-y ${
            isChordPanning ? 'cursor-grabbing' : isPanMode || isSpacePressed ? 'cursor-grab' : ''
          }`}
        >
          <div className="m-auto shrink-0 p-4 sm:p-6 flex flex-col items-center">
            {/* Artboard + Strictly Anchored Column/Row Rulers (symmetric padding keeps grid centered) */}
            <div className={project.showGrid ? 'px-7 py-5' : ''}>
              <div
                className="relative"
                style={{
                  width: zoomedArtboardWidthCss,
                  aspectRatio: `${project.gridCols} / ${project.gridRows}`,
                }}
              >
                {/* Column Index Ruler */}
                {project.showGrid && (
                  <div
                    aria-hidden="true"
                    data-testid="column-ruler"
                    className="pointer-events-none select-none absolute bottom-full left-0 right-0 pb-1.5 grid"
                    style={{
                      gridTemplateColumns: `repeat(${project.gridCols}, minmax(0, 1fr))`,
                    }}
                  >
                    {Array.from({ length: project.gridCols }, (_, idx) => {
                      const num = idx + 1;
                      const showNum = shouldShowRulerNumber(
                        num,
                        project.gridCols,
                        zoom
                      );
                      return (
                        <div key={idx} className="relative min-w-0 h-3.5">
                          {showNum && (
                            <span className="absolute left-1/2 -translate-x-1/2 bottom-0 font-mono-num text-[10px] leading-none text-[#64748B] whitespace-nowrap">
                              {num}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Row Index Ruler */}
                {project.showGrid && (
                  <div
                    aria-hidden="true"
                    data-testid="row-ruler"
                    className="pointer-events-none select-none absolute top-0 bottom-0 right-full pr-1.5 w-7 grid"
                    style={{
                      gridTemplateRows: `repeat(${project.gridRows}, minmax(0, 1fr))`,
                    }}
                  >
                    {Array.from({ length: project.gridRows }, (_, idx) => {
                      const num = idx + 1;
                      const showNum = shouldShowRulerNumber(
                        num,
                        project.gridRows,
                        zoom
                      );
                      return (
                        <div key={idx} className="relative min-h-0">
                          {showNum && (
                            <span className="absolute right-0 top-1/2 -translate-y-1/2 font-mono-num text-[10px] leading-none text-[#64748B] whitespace-nowrap">
                              {num}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Main Perlage Artboard */}
                <div
                  data-testid="pattern-workspace"
                  className="w-full h-full bg-white rounded-sm shadow-[0_8px_28px_rgba(15,23,42,0.09)] overflow-hidden"
                >
                <svg
                  ref={svgRef}
                  data-testid="pattern-svg"
                  viewBox={
                    project.weavingType === 'peyote'
                      ? `0 0 ${virtualWidth + CELL_SIZE / 2} ${virtualHeight}`
                      : `0 0 ${virtualWidth} ${virtualHeight}`
                  }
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

                  {/* Background fill with hatch pattern (extended for peyote row offset) */}
                  <rect
                    x="0"
                    y="0"
                    width={
                      project.weavingType === 'peyote'
                        ? virtualWidth + CELL_SIZE / 2
                        : virtualWidth
                    }
                    height={virtualHeight}
                    fill="url(#inactive-cell-hatch)"
                  />

                  {/* Object Mask Grid Cells */}
                  <g>
                    {cells.map(({ c, r, active }) => {
                      const { offsetX, offsetY } = project.weavingType === 'peyote'
                        ? getPeyoteOffset(c, r)
                        : { offsetX: 0, offsetY: 0 };
                      const x = (c - 1) * CELL_SIZE + offsetX;
                      const y = (r - 1) * CELL_SIZE + offsetY;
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

                  {/* Peyote offset fill for empty space */}
                  {project.weavingType === 'peyote' && (
                    <g>
                      {cells
                        .filter(({ c, r }) => r % 2 === 0 && c === project.gridCols)
                        .map(({ c, r }) => {
                          const { offsetX } = getPeyoteOffset(c, r);
                          const x = (c - 1) * CELL_SIZE + offsetX + CELL_SIZE;
                          const y = (r - 1) * CELL_SIZE;
                          return (
                            <rect
                              key={`peyote-fill-${c}-${r}`}
                              x={x}
                              y={y}
                              width={CELL_SIZE / 2}
                              height={CELL_SIZE}
                              fill="url(#inactive-cell-hatch)"
                              stroke={project.showGrid ? 'rgba(148, 163, 184, 0.28)' : 'none'}
                              strokeWidth={project.showGrid ? 2 : 0}
                            />
                          );
                        })}
                    </g>
                  )}

                  {/* Bead Weaving Thread Guides (Underlay: structural joins between placed beads, or blueprint when empty) */}
                  {project.showThreads && (
                    <g pointerEvents="none" data-testid="thread-underlay">
                      {project.items.length === 0 ? (
                        <g opacity={0.28}>
                          {threadSegments.map((seg) => (
                            <line
                              key={seg.key}
                              x1={seg.x1}
                              y1={seg.y1}
                              x2={seg.x2}
                              y2={seg.y2}
                              stroke="#94A3B8"
                              strokeWidth={3.5}
                              strokeDasharray="8 8"
                              strokeLinecap="round"
                            />
                          ))}
                        </g>
                      ) : (
                        <g>
                          {dynamicThreadPlan.structuralLinks.map((seg) => (
                            <g key={seg.id}>
                              <line
                                x1={seg.x1}
                                y1={seg.y1}
                                x2={seg.x2}
                                y2={seg.y2}
                                stroke="rgba(255, 255, 255, 0.9)"
                                strokeWidth={9}
                                strokeLinecap="round"
                              />
                              <line
                                x1={seg.x1}
                                y1={seg.y1}
                                x2={seg.x2}
                                y2={seg.y2}
                                stroke="#0284C7"
                                strokeOpacity={0.62}
                                strokeWidth={4.5}
                                strokeLinecap="round"
                              />
                            </g>
                          ))}
                        </g>
                      )}
                    </g>
                  )}

                  {/* Mirror Target Zone (translucent area receiving mirrored beads) */}
                  {mirrorZoneRect && (
                    <rect
                      data-testid="mirror-target-zone"
                      x={mirrorZoneRect.x}
                      y={mirrorZoneRect.y}
                      width={mirrorZoneRect.width}
                      height={mirrorZoneRect.height}
                      fill="rgba(245, 158, 11, 0.10)"
                      pointerEvents="none"
                    />
                  )}

                  {/* Non-overlapping Beads & Placed Images */}
                  <g>
                    {project.items.map((item) => {
                      const { offsetX, offsetY } = project.weavingType === 'peyote'
                        ? getPeyoteOffset(item.col, item.row)
                        : { offsetX: 0, offsetY: 0 };
                      const cx = (item.col - 1 + item.colSpan / 2) * CELL_SIZE + offsetX;
                      const cy = (item.row - 1 + item.rowSpan / 2) * CELL_SIZE + offsetY;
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

                  {/* Dynamic Threading Guide Overlay (Direction arrows, bridges, return passes & start/end knots) */}
                  {project.showThreads && project.items.length > 0 && (
                    <g pointerEvents="none" data-testid="dynamic-thread-guide">
                      {dynamicThreadPlan.guideSteps.map((step) => {
                        const dx = step.x2 - step.x1;
                        const dy = step.y2 - step.y1;
                        const len = Math.hypot(dx, dy) || 1;
                        const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
                        const nx = -dy / len;
                        const ny = dx / len;
                        const offset = step.kind === 'return' ? 9 : 0;
                        const sx1 = step.x1 + nx * offset;
                        const sy1 = step.y1 + ny * offset;
                        const sx2 = step.x2 + nx * offset;
                        const sy2 = step.y2 + ny * offset;
                        const mx = (sx1 + sx2) / 2;
                        const my = (sy1 + sy2) / 2;
                        const strokeColor =
                          step.kind === 'return'
                            ? '#D97706'
                            : step.kind === 'bridge'
                              ? '#6366F1'
                              : '#0284C7';

                        return (
                          <g key={step.id}>
                            <line
                              x1={sx1}
                              y1={sy1}
                              x2={sx2}
                              y2={sy2}
                              stroke={strokeColor}
                              strokeOpacity={step.kind === 'bridge' ? 0.65 : 0.34}
                              strokeWidth={step.kind === 'return' ? 3 : 3.5}
                              strokeDasharray={
                                step.kind === 'bridge'
                                  ? '10 7'
                                  : step.kind === 'return'
                                    ? '7 5'
                                    : undefined
                              }
                              strokeLinecap="round"
                            />
                            <g transform={`translate(${mx}, ${my}) rotate(${angleDeg})`}>
                              <circle
                                cx={0}
                                cy={0}
                                r={9.5}
                                fill="rgba(255, 255, 255, 0.92)"
                                stroke={strokeColor}
                                strokeWidth={1.5}
                              />
                              <path
                                d="M -3.5 -4.2 L 4.5 0 L -3.5 4.2 Z"
                                fill={strokeColor}
                              />
                            </g>
                          </g>
                        );
                      })}

                      {dynamicThreadPlan.startPoint && (
                        <g
                          transform={`translate(${dynamicThreadPlan.startPoint.x}, ${dynamicThreadPlan.startPoint.y})`}
                        >
                          <circle
                            cx={-26}
                            cy={-26}
                            r={10}
                            fill="#16A34A"
                            stroke="#FFFFFF"
                            strokeWidth={2.5}
                          />
                          <circle cx={-26} cy={-26} r={3.2} fill="#FFFFFF" />
                        </g>
                      )}

                      {dynamicThreadPlan.endPoint &&
                        dynamicThreadPlan.endPoint.itemId !==
                          dynamicThreadPlan.startPoint?.itemId && (
                          <g
                            transform={`translate(${dynamicThreadPlan.endPoint.x}, ${dynamicThreadPlan.endPoint.y})`}
                          >
                            <circle
                              cx={26}
                              cy={26}
                              r={9}
                              fill="#D97706"
                              stroke="#FFFFFF"
                              strokeWidth={2.5}
                            />
                            <rect
                              x={22.8}
                              y={22.8}
                              width={6.4}
                              height={6.4}
                              rx={1.5}
                              fill="#FFFFFF"
                            />
                          </g>
                        )}
                    </g>
                  )}

                  {/* Selected Cells Highlight Overlays */}
                  {selectedCells.length > 0 && (
                    <g pointerEvents="none">
                      {selectedCells.map((cell) => {
                        const { offsetX, offsetY } = project.weavingType === 'peyote'
                          ? getPeyoteOffset(cell.col, cell.row)
                          : { offsetX: 0, offsetY: 0 };
                        return (
                          <rect
                            key={`sel-${cell.col}-${cell.row}`}
                            data-selected-cell={`${cell.col}-${cell.row}`}
                            x={(cell.col - 1) * CELL_SIZE + offsetX + 3}
                            y={(cell.row - 1) * CELL_SIZE + offsetY + 3}
                            width={CELL_SIZE - 6}
                            height={CELL_SIZE - 6}
                            fill="rgba(37, 99, 235, 0.14)"
                            stroke="#2563EB"
                            strokeWidth={4}
                            rx={5}
                          />
                        );
                      })}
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

                  {/* Mirror Axis Guide Line (draggable) */}
                  {mirrorDirection && (
                    <g data-testid="mirror-axis-group">
                      <line
                        data-testid="mirror-axis-line"
                        x1={
                          mirrorIsHorizontal ? mirrorAxisPx : 0
                        }
                        y1={
                          mirrorIsHorizontal ? 0 : mirrorAxisPx
                        }
                        x2={
                          mirrorIsHorizontal ? mirrorAxisPx : virtualWidth
                        }
                        y2={
                          mirrorIsHorizontal ? virtualHeight : mirrorAxisPx
                        }
                        stroke="#F59E0B"
                        strokeWidth={4}
                        strokeDasharray="14 8"
                        strokeLinecap="round"
                        opacity={0.85}
                        pointerEvents="none"
                      />
                      <line
                        data-testid="mirror-axis-handle"
                        x1={mirrorIsHorizontal ? mirrorAxisPx : 0}
                        y1={mirrorIsHorizontal ? 0 : mirrorAxisPx}
                        x2={mirrorIsHorizontal ? mirrorAxisPx : virtualWidth}
                        y2={mirrorIsHorizontal ? virtualHeight : mirrorAxisPx}
                        stroke="transparent"
                        strokeWidth={22}
                        style={{
                          cursor: mirrorIsHorizontal ? 'ew-resize' : 'ns-resize',
                          pointerEvents: 'stroke',
                        }}
                        onPointerDown={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          mirrorAxisDragRef.current = true;
                          try {
                            e.currentTarget.setPointerCapture(e.pointerId);
                          } catch {
                            // Pointer capture unsupported
                          }
                          updateMirrorAxisFromClient(e.clientX, e.clientY);
                        }}
                        onPointerMove={(e) => {
                          if (!mirrorAxisDragRef.current) return;
                          updateMirrorAxisFromClient(e.clientX, e.clientY);
                        }}
                        onPointerUp={(e) => {
                          mirrorAxisDragRef.current = false;
                          try {
                            e.currentTarget.releasePointerCapture(e.pointerId);
                          } catch {
                            // Pointer capture unsupported
                          }
                        }}
                        onPointerCancel={() => {
                          mirrorAxisDragRef.current = false;
                        }}
                      />
                    </g>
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

        {/* Top Left Floating Zoom Controls (Desktop / Tablet only; Mobile uses TopToolbar row) */}
        <div
          onContextMenu={(e) => e.stopPropagation()}
          data-testid="zoom-controls"
          className="hidden md:flex absolute top-3 left-3 z-10 items-center gap-1 bg-white rounded-xl p-1 shadow-md"
        >
        <button
          type="button"
          onClick={() => onChangeZoom((z) => Math.max(minZoom, z - 15))}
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
          onClick={() => onChangeZoom((z) => Math.min(maxZoom, z + 15))}
          aria-label="Zoomer"
          className="p-1.5 rounded text-[#475569] hover:bg-[#F5F6F8] hover:text-[#14181F]"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => onChangeZoom(100)}
          aria-label="Réinitialiser le zoom à 100%"
          className="p-1.5 rounded text-[#475569] hover:bg-[#F5F6F8] hover:text-[#14181F]"
          title="Ajuster à 100%"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
        <div className="w-px h-4 bg-[#E2E8F0] mx-0.5" aria-hidden="true" />
        <button
          type="button"
          onClick={onTogglePanMode}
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
      </div>

      {/* Right-Click Floating Tool Palette */}
      <AnimatePresence>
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
            <motion.div
              ref={paletteRef}
              role="dialog"
              aria-label="Palette d’outils"
              data-testid="canvas-context-palette"
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              initial={{ opacity: 0, scale: 0.94, y: -6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: -6 }}
              transition={{ type: 'spring', stiffness: 440, damping: 30 }}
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
                historySwatches={colorHistory}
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
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Drag & Drop File Overlay */}
      <AnimatePresence>
        {isDragOver && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="absolute inset-0 bg-[#1D4ED8]/10 flex items-center justify-center z-30 pointer-events-none"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white px-6 py-4 rounded-2xl shadow-xl text-center"
            >
              <p className="font-display text-sm font-semibold text-[#14181F]">
                Déposez votre image ici
              </p>
              <p className="text-xs text-[#64748B] mt-1">
                Formats acceptés : PNG, JPG, SVG
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
};
