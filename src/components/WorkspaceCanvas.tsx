import React, { useMemo, useRef, useState } from 'react';
import { Maximize2, RotateCcw, Sparkles, Trash2, X, ZoomIn, ZoomOut } from 'lucide-react';
import {
  BeadItem,
  BeadToolMode,
  GridCellCoord,
  ImageColorAdjustments,
  PatronTemplate,
  ProjectState,
} from '../types/studio';
import {
  areAdjustmentsDefault,
  buildColorFilterString,
  cellCoordKey,
  DEFAULT_IMAGE_ADJUSTMENTS,
  findItemAtCell,
  getCellsInSelectionRect,
  getShapeSvgPath,
  isPatronCellActive,
  mergeCellSelections,
} from '../utils/patternEngine';

interface WorkspaceCanvasProps {
  project: ProjectState;
  template: PatronTemplate;
  toolMode: BeadToolMode;
  selectedCells: GridCellCoord[];
  selectedItems: BeadItem[];
  onSetSelectedCells: (cells: GridCellCoord[]) => void;
  onToggleSelectCell: (cell: GridCellCoord) => void;
  onClearSelection: () => void;
  onPlaceBead: (col: number, row: number, silentIfBlocked?: boolean) => void;
  onEraseAtCell: (col: number, row: number) => void;
  onMoveSelectedByDelta: (dCol: number, dRow: number, silentIfBlocked?: boolean) => boolean;
  onFillSelectedCells: () => void;
  onDeleteSelectedItems: () => void;
  onUpdateItem: (id: string, patch: Partial<BeadItem>, recordHistory?: boolean) => void;
  onCommitHistory: () => void;
  onDropFiles: (files: FileList) => void;
  onInactiveCellClick: () => void;
}

const CELL_SIZE = 100;

type CanvasGesture =
  | {
      mode: 'draw';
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
    };

export const WorkspaceCanvas: React.FC<WorkspaceCanvasProps> = ({
  project,
  template,
  toolMode,
  selectedCells,
  selectedItems,
  onSetSelectedCells,
  onToggleSelectCell,
  onClearSelection,
  onPlaceBead,
  onEraseAtCell,
  onMoveSelectedByDelta,
  onFillSelectedCells,
  onDeleteSelectedItems,
  onUpdateItem,
  onCommitHistory,
  onDropFiles,
  onInactiveCellClick,
}) => {
  const [zoom, setZoom] = useState<number>(100);
  const [isDragOver, setIsDragOver] = useState(false);
  const [marqueeBox, setMarqueeBox] = useState<{
    minCol: number;
    maxCol: number;
    minRow: number;
    maxRow: number;
  } | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const gestureRef = useRef<CanvasGesture | null>(null);

  const selectedCellKeySet = useMemo(
    () => new Set(selectedCells.map(cellCoordKey)),
    [selectedCells]
  );

  const singleSelectedItem =
    selectedItems.length === 1 &&
    selectedCells.length <= selectedItems[0].colSpan * selectedItems[0].rowSpan
      ? selectedItems[0]
      : null;

  const emptySelectedCount = useMemo(
    () =>
      selectedCells.filter(
        (cell) => !findItemAtCell(project.items, cell.col, cell.row)
      ).length,
    [selectedCells, project.items]
  );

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

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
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
    const isAdditive = e.shiftKey || e.ctrlKey || e.metaKey;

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
    const gesture = gestureRef.current;
    if (!gesture) return;
    const cell = getCellFromClientPoint(e.clientX, e.clientY);
    if (!cell) return;

    if (gesture.mode === 'draw') {
      if (cell.col === gesture.lastCol && cell.row === gesture.lastRow) return;
      gesture.lastCol = cell.col;
      gesture.lastRow = cell.row;
      onPlaceBead(cell.col, cell.row, true);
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

    if (gesture.mode === 'select-move') {
      if (gesture.moved) {
        onCommitHistory();
      } else {
        // Plain click on an already-selected bead cell toggles it off
        onToggleSelectCell({ col: gesture.lastCol, row: gesture.lastRow });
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
          onToggleSelectCell(clickedCell);
        } else if (!gesture.additive) {
          onClearSelection();
        }
      }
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
  const cursorClass =
    toolMode === 'draw'
      ? 'cursor-crosshair'
      : toolMode === 'erase'
      ? 'cursor-cell'
      : 'cursor-pointer';

  return (
    <main
      aria-label="Zone de travail centrale"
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
          className="mx-4 mt-3 px-4 py-2.5 bg-white border border-[#E2E5EB] rounded-lg shadow-xs space-y-2 z-10 shrink-0"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-[#14181F] whitespace-nowrap">
              Couleurs de l’image
            </span>
            <button
              type="button"
              onClick={handleResetImageColors}
              disabled={areAdjustmentsDefault(singleSelectedItem.imageAdjustments)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#E2E5EB] bg-[#F8FAFC] hover:bg-[#EFF6FF] hover:text-[#1D4ED8] text-[11px] font-medium text-[#334155] disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap"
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
      <div className="flex-1 overflow-auto flex items-center justify-center p-5 sm:p-8">
        <div
          className="relative transition-transform duration-150 ease-out"
          style={{
            transform: `scale(${zoomFactor})`,
            transformOrigin: 'center center',
          }}
        >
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
                className="bg-white rounded-sm shadow-[0_8px_28px_rgba(15,23,42,0.08)] border border-[#D5DAE3] overflow-hidden"
                style={{
                  width: artboardWidthCss,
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

      {/* Bottom Left Multi-Cell Selection Action Bar */}
      {selectedCells.length > 0 && (
        <div
          data-testid="selection-bar"
          className="absolute bottom-16 left-3 sm:bottom-4 sm:left-4 flex flex-wrap items-center gap-1.5 bg-white border border-[#BFDBFE] rounded-lg px-2.5 py-1.5 shadow-sm z-10 max-w-[calc(100%-24px)] sm:max-w-[calc(100%-190px)]"
        >
          <span className="font-mono-num text-xs font-semibold text-[#1D4ED8] whitespace-nowrap pr-1">
            {selectedCells.length} case{selectedCells.length > 1 ? 's' : ''}
          </span>
          {emptySelectedCount > 0 && (
            <button
              type="button"
              onClick={onFillSelectedCells}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[11px] font-medium text-[#1D4ED8] transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              <span>Remplir ({emptySelectedCount})</span>
            </button>
          )}
          {selectedItems.length > 0 && (
            <button
              type="button"
              onClick={onDeleteSelectedItems}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[11px] font-medium text-[#DC2626] transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3 h-3" aria-hidden="true" />
              <span>Supprimer ({selectedItems.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClearSelection}
            aria-label="Tout désélectionner"
            title="Tout désélectionner (Échap)"
            className="p-1 rounded-md text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#14181F]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Bottom Right Floating Zoom Controls */}
      <div className="absolute bottom-4 right-4 flex items-center gap-1 bg-white border border-[#E2E5EB] rounded-lg p-1 shadow-xs">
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
      </div>

      {/* Drag & Drop File Overlay */}
      {isDragOver && (
        <div className="absolute inset-0 bg-[#1D4ED8]/10 border-2 border-dashed border-[#1D4ED8] flex items-center justify-center z-30 pointer-events-none">
          <div className="bg-white px-6 py-4 rounded-xl shadow-md border border-[#E2E5EB] text-center">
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
