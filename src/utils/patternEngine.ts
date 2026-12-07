import {
  BeadItem,
  BeadToolMode,
  ExportQuality,
  ExportResolutionPreset,
  GridCellCoord,
  ImageColorAdjustments,
  MirrorDirection,
  PatronMaskKey,
  PatronTemplate,
  ProjectState,
  RepeatMode,
  SavedCustomPattern,
  SavedProjectEntry,
  ShapeKind,
} from '../types/studio';

export const DEFAULT_IMAGE_ADJUSTMENTS: ImageColorAdjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  hue: 0,
};

export interface ShapeDefinition {
  id: ShapeKind;
  label: string;
}

export const SHAPE_CATALOG: ShapeDefinition[] = [
  { id: 'circle', label: 'Perle ronde' },
  { id: 'square', label: 'Perle carrée' },
  { id: 'diamond', label: 'Losange' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'cross', label: 'Croix' },
  { id: 'heart', label: 'Cœur' },
  { id: 'star', label: 'Étoile' },
  { id: 'hexagon', label: 'Hexagone' },
  { id: 'bead-round', label: 'Perle ronde ajourée' },
  { id: 'bead-oval', label: 'Perle ovale' },
  { id: 'bead-tube', label: 'Perle tubulaire' },
  { id: 'bead-teardrop', label: 'Perle goutte' },
  { id: 'bead-bicone', label: 'Perle biconique' },
];

export const CURATED_BEAD_PALETTE: string[] = [
  // Bleus & Turquoise
  '#1E3A8A', // Bleu saphir
  '#2563EB', // Bleu cobalt
  '#0284C7', // Bleu azur
  '#38BDF8', // Bleu ciel
  '#06B6D4', // Turquoise
  '#0F766E', // Vert émeraude
  // Verts & Nature
  '#15803D', // Vert forêt
  '#10B981', // Vert menthe
  '#84CC16', // Vert anis
  '#65A30D', // Olive claire
  // Ors, Jaunes & Cuivres
  '#FACC15', // Or solaire
  '#F59E0B', // Miel doré
  '#D97706', // Ambre doré
  '#EA580C', // Corail orangé
  '#7C2D12', // Bois / Marron
  // Rouges, Roses & Violets
  '#B91C1C', // Rouge rubis
  '#E11D48', // Framboise
  '#EC4899', // Rose vif
  '#F9A8D4', // Rose poudré
  '#7C3AED', // Améthyste
  '#A855F7', // Lavande vive
  // Neutres & Nacrés
  '#111827', // Onyx noir
  '#64748B', // Hématite grise
  '#F8FAFC', // Perle nacrée
];

export const BACKGROUND_SWATCHES: string[] = [
  '#FFFFFF',
  '#F8FAFC',
  '#F1F5F9',
  '#E2E8F0',
  '#EFF6FF',
  '#E0F2FE',
  '#ECFDF5',
  '#FEF3C7',
  '#FCE7F3',
  '#F3E8FF',
  '#1E293B',
  '#0F172A',
];

export const PATRON_TEMPLATES: PatronTemplate[] = [
  {
    id: 'planche-libre',
    name: 'Grille libre carrée',
    category: 'libre',
    description: 'Grille complète sans découpe pour créer librement vos propres formes.',
    defaultCols: 10,
    defaultRows: 10,
    beadSizeMm: 6,
    maskKey: 'libre',
  },
  {
    id: 'sac-main-perle',
    name: 'Sac à main perlé',
    category: 'accessoire',
    description: 'Patron complet de sac en perles avec anse supérieure et corps en U.',
    defaultCols: 12,
    defaultRows: 12,
    beadSizeMm: 8,
    maskKey: 'sac',
  },
  {
    id: 'coeur-perle',
    name: 'Cœur en perles',
    category: 'objet',
    description: 'Gabarit symétrique en forme de cœur pour porte-clés ou pendentif.',
    defaultCols: 11,
    defaultRows: 10,
    beadSizeMm: 6,
    maskKey: 'coeur',
  },
  {
    id: 'bracelet-manchette',
    name: 'Bracelet manchette',
    category: 'bijou',
    description: 'Bande horizontale de tissage avec extrémités affinées pour fermoir.',
    defaultCols: 14,
    defaultRows: 6,
    beadSizeMm: 4,
    maskKey: 'bracelet',
  },
  {
    id: 'pochette-rabat',
    name: 'Pochette à rabat',
    category: 'accessoire',
    description: 'Étui rectangulaire surmonté d’un rabat en pointe pour perlage tissé.',
    defaultCols: 10,
    defaultRows: 12,
    beadSizeMm: 6,
    maskKey: 'pochette',
  },
  {
    id: 'etoile-pendentif',
    name: 'Étoile décorative',
    category: 'objet',
    description: 'Silhouette d’étoile à 5 branches pour suspension ou broche perlée.',
    defaultCols: 11,
    defaultRows: 11,
    beadSizeMm: 5,
    maskKey: 'etoile',
  },
];

export function getTemplateById(id: string): PatronTemplate {
  return PATRON_TEMPLATES.find((t) => t.id === id) ?? PATRON_TEMPLATES[0];
}

/**
 * Determines whether cell (col, row) [1-based] belongs to the object's bead silhouette.
 */
export function isPatronCellActive(
  maskKey: PatronMaskKey,
  col: number,
  row: number,
  gridCols: number,
  gridRows: number
): boolean {
  if (col < 1 || col > gridCols || row < 1 || row > gridRows) return false;
  if (maskKey === 'libre') return true;

  // Normalized cell centers in [0..1]
  const u = (col - 0.5) / gridCols;
  const v = (row - 0.5) / gridRows;

  switch (maskKey) {
    case 'sac': {
      // Top arched handle (v < 0.27) + rectangular U-body (v >= 0.27)
      if (v < 0.27) {
        const inHandleSpan = u >= 0.28 && u <= 0.72;
        if (!inHandleSpan) return false;
        // Top strap bar OR left/right strap pillars
        const isTopStrap = v <= 0.11;
        const isLeftStrap = u >= 0.28 && u <= 0.38;
        const isRightStrap = u >= 0.62 && u <= 0.72;
        return isTopStrap || isLeftStrap || isRightStrap;
      }
      // Body: side margin 1 col on wide grids, chamfered bottom corners
      const inBodyX = u >= 0.08 && u <= 0.92;
      if (!inBodyX) return false;
      const isBottomCorner =
        v > 0.91 && (u < 0.16 || u > 0.84);
      return !isBottomCorner;
    }

    case 'coeur': {
      // Classic bead-art heart formula in normalized [-1.25..1.25] space
      const x = (u - 0.5) * 2.45;
      const y = -(v - 0.45) * 2.45;
      const eq = Math.pow(x * x + y * y - 1, 3) - x * x * Math.pow(y, 3);
      return eq <= 0.04;
    }

    case 'bracelet': {
      // Tapered clasp ends at leftmost and rightmost columns
      const isEndCol = u < 1 / gridCols || u > (gridCols - 1) / gridCols;
      if (isEndCol) {
        return v >= 0.28 && v <= 0.72;
      }
      return v >= 0.12 && v <= 0.88;
    }

    case 'pochette': {
      // Triangular flap on top 35%, full body below
      if (v < 0.35) {
        const progress = v / 0.35; // 0 at top -> 1 at body
        const halfWidth = 0.12 + progress * 0.38;
        return Math.abs(u - 0.5) <= halfWidth;
      }
      return u >= 0.08 && u <= 0.92 && v <= 0.94;
    }

    case 'etoile': {
      const dx = u - 0.5;
      const dy = v - 0.52;
      const dist = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx) + Math.PI / 2;
      // 5-point star polar radius threshold
      const starWave = Math.cos(angle * 5);
      const maxR = 0.27 + 0.19 * Math.max(-0.55, starWave);
      return dist <= maxR;
    }
  }
}

export function getActivePatronCells(
  maskKey: PatronMaskKey,
  gridCols: number,
  gridRows: number
): Array<{ col: number; row: number }> {
  const cells: Array<{ col: number; row: number }> = [];
  for (let r = 1; r <= gridRows; r++) {
    for (let c = 1; c <= gridCols; c++) {
      if (isPatronCellActive(maskKey, c, r, gridCols, gridRows)) {
        cells.push({ col: c, row: r });
      }
    }
  }
  return cells;
}

export interface GridRect {
  col: number;
  row: number;
  colSpan: number;
  rowSpan: number;
}

export function doGridRectsOverlap(a: GridRect, b: GridRect): boolean {
  const aRight = a.col + a.colSpan - 1;
  const aBottom = a.row + a.rowSpan - 1;
  const bRight = b.col + b.colSpan - 1;
  const bBottom = b.row + b.rowSpan - 1;

  return !(
    aRight < b.col ||
    a.col > bRight ||
    aBottom < b.row ||
    a.row > bBottom
  );
}

export interface PlacementCheckResult {
  ok: boolean;
  reason?: 'out_of_bounds' | 'inactive_cell' | 'overlap';
}

export function canPlaceBeadItem(
  items: BeadItem[],
  candidate: GridRect,
  maskKey: PatronMaskKey,
  gridCols: number,
  gridRows: number,
  ignoreId?: string
): PlacementCheckResult {
  if (
    candidate.col < 1 ||
    candidate.row < 1 ||
    candidate.col + candidate.colSpan - 1 > gridCols ||
    candidate.row + candidate.rowSpan - 1 > gridRows
  ) {
    return { ok: false, reason: 'out_of_bounds' };
  }

  for (let r = candidate.row; r < candidate.row + candidate.rowSpan; r++) {
    for (let c = candidate.col; c < candidate.col + candidate.colSpan; c++) {
      if (!isPatronCellActive(maskKey, c, r, gridCols, gridRows)) {
        return { ok: false, reason: 'inactive_cell' };
      }
    }
  }

  for (const existing of items) {
    if (ignoreId && existing.id === ignoreId) continue;
    if (doGridRectsOverlap(candidate, existing)) {
      return { ok: false, reason: 'overlap' };
    }
  }

  return { ok: true };
}

export function findItemAtCell(
  items: BeadItem[],
  col: number,
  row: number
): BeadItem | null {
  for (const item of items) {
    if (
      col >= item.col &&
      col < item.col + item.colSpan &&
      row >= item.row &&
      row < item.row + item.rowSpan
    ) {
      return item;
    }
  }
  return null;
}

/**
 * Finds the best unoccupied rectangular slot inside the active patron mask.
 */
export function findFreeSlotForBlock(
  items: BeadItem[],
  preferredSpanCols: number,
  preferredSpanRows: number,
  maskKey: PatronMaskKey,
  gridCols: number,
  gridRows: number
): GridRect | null {
  const sizesToTry: Array<[number, number]> = [
    [preferredSpanCols, preferredSpanRows],
    [2, 2],
    [1, 1],
  ];

  const centerCol = Math.ceil(gridCols / 2);
  const centerRow = Math.ceil(gridRows / 2);

  for (const [spanC, spanR] of sizesToTry) {
    if (spanC > gridCols || spanR > gridRows) continue;
    const candidates: Array<{ rect: GridRect; dist: number }> = [];

    for (let r = 1; r <= gridRows - spanR + 1; r++) {
      for (let c = 1; c <= gridCols - spanC + 1; c++) {
        const rect: GridRect = { col: c, row: r, colSpan: spanC, rowSpan: spanR };
        const check = canPlaceBeadItem(items, rect, maskKey, gridCols, gridRows);
        if (check.ok) {
          const midC = c + (spanC - 1) / 2;
          const midR = r + (spanR - 1) / 2;
          const dist = Math.hypot(midC - centerCol, midR - centerRow);
          candidates.push({ rect, dist });
        }
      }
    }

    if (candidates.length > 0) {
      candidates.sort((a, b) => a.dist - b.dist);
      return candidates[0].rect;
    }
  }

  return null;
}

/**
 * Fills ONLY empty active cells of the patron with a repeating non-overlapping motif.
 * Existing beads are never overwritten or stacked upon.
 */
export function fillEmptyCellsWithMotif(
  existingItems: BeadItem[],
  maskKey: PatronMaskKey,
  gridCols: number,
  gridRows: number,
  mode: RepeatMode,
  shape: ShapeKind,
  color: string,
  cellScale = 78
): { items: BeadItem[]; addedCount: number } {
  const additions: BeadItem[] = [];
  const def = SHAPE_CATALOG.find((s) => s.id === shape);
  const baseName = def ? def.label : 'Perle';

  for (let r = 1; r <= gridRows; r++) {
    for (let c = 1; c <= gridCols; c++) {
      if (!isPatronCellActive(maskKey, c, r, gridCols, gridRows)) continue;
      if (mode === 'brick' && (c + r) % 2 !== 0) continue;

      const occupied = findItemAtCell(existingItems, c, r);
      if (occupied) continue; // Strict no-overlap rule

      let rotation = 0;
      if (mode === 'mirror') {
        const flipX = c % 2 === 0;
        const flipY = r % 2 === 0;
        if (flipX && flipY) rotation = 180;
        else if (flipX) rotation = 90;
        else if (flipY) rotation = -90;
      }

      additions.push({
        id: `bead-${Date.now()}-${r}-${c}-${Math.random().toString(36).slice(2, 6)}`,
        name: baseName,
        kind: 'shape',
        col: c,
        row: r,
        colSpan: 1,
        rowSpan: 1,
        shape,
        color,
        imageAdjustments: { ...DEFAULT_IMAGE_ADJUSTMENTS },
        cellScale,
        rotation,
        opacity: 100,
      });
    }
  }

  return {
    items: [...existingItems, ...additions],
    addedCount: additions.length,
  };
}

export const GRID_SIZE_MIN = 1;
export const GRID_SIZE_MAX = 100;

export function clampGridSize(value: number): number {
  if (!Number.isFinite(value)) return GRID_SIZE_MIN;
  return Math.min(GRID_SIZE_MAX, Math.max(GRID_SIZE_MIN, Math.round(value)));
}

/**
 * Converts a real-world object size (cm) and bead diameter (mm)
 * into a bead grid dimension (number of beads on each axis).
 */
export function computeBeadGridSize(
  widthCm: number,
  heightCm: number,
  beadSizeMm: number
): { cols: number; rows: number } {
  const beadMm = beadSizeMm > 0 ? beadSizeMm : 6;
  return {
    cols: clampGridSize(Math.round((widthCm * 10) / beadMm)),
    rows: clampGridSize(Math.round((heightCm * 10) / beadMm)),
  };
}

export function buildStarterSacBeads(
  gridCols = 12,
  gridRows = 12
): BeadItem[] {
  const items: BeadItem[] = [];
  const cols = gridCols;
  const rows = gridRows;
  const handleRows = Math.max(1, Math.floor(rows * 0.27));
  const bodyTopRow = Math.min(rows, Math.max(handleRows + 1, Math.round(rows / 3)));
  const leftEdgeCol = Math.max(1, Math.round(cols * 0.125));
  const rightEdgeCol = Math.min(cols, Math.round(cols * 0.9));

  for (let r = 1; r <= rows; r++) {
    for (let c = 1; c <= cols; c++) {
      if (!isPatronCellActive('sac', c, r, cols, rows)) continue;

      // Top handle in warm wood/amber beads
      if (r <= handleRows) {
        items.push({
          id: `bead-init-${r}-${c}`,
          name: 'Perle ronde',
          kind: 'shape',
          col: c,
          row: r,
          colSpan: 1,
          rowSpan: 1,
          shape: 'circle',
          color: '#7C2D12',
          imageAdjustments: { ...DEFAULT_IMAGE_ADJUSTMENTS },
          cellScale: 80,
          rotation: 0,
          opacity: 100,
        });
        continue;
      }

      // Outer border of bag in deep sapphire beads, leaving center empty to customize
      const isEdge =
        r === bodyTopRow || r === rows || c === leftEdgeCol || c === rightEdgeCol;
      if (isEdge) {
        items.push({
          id: `bead-init-${r}-${c}`,
          name: (c + r) % 2 === 0 ? 'Perle ronde' : 'Losange',
          kind: 'shape',
          col: c,
          row: r,
          colSpan: 1,
          rowSpan: 1,
          shape: (c + r) % 2 === 0 ? 'circle' : 'diamond',
          color: (c + r) % 2 === 0 ? '#1E3A8A' : '#D97706',
          imageAdjustments: { ...DEFAULT_IMAGE_ADJUSTMENTS },
          cellScale: 78,
          rotation: 0,
          opacity: 100,
        });
      }
    }
  }

  return items;
}

export const INITIAL_PROJECT_STATE: ProjectState = {
  templateId: 'sac-main-perle',
  backgroundColor: '#FFFFFF',
  gridCols: 12,
  gridRows: 12,
  showThreads: false,
  showGrid: true,
  weavingType: 'loom',
  items: buildStarterSacBeads(),
};

export function buildColorFilterString(adj: ImageColorAdjustments): string {
  return `brightness(${adj.brightness}%) contrast(${adj.contrast}%) saturate(${adj.saturation}%) hue-rotate(${adj.hue}deg)`;
}

export function areAdjustmentsDefault(adj: ImageColorAdjustments): boolean {
  return (
    adj.brightness === DEFAULT_IMAGE_ADJUSTMENTS.brightness &&
    adj.contrast === DEFAULT_IMAGE_ADJUSTMENTS.contrast &&
    adj.saturation === DEFAULT_IMAGE_ADJUSTMENTS.saturation &&
    adj.hue === DEFAULT_IMAGE_ADJUSTMENTS.hue
  );
}

/**
 * Generates an SVG path string centered at (0, 0) within [-size/2, size/2].
 */
// export function getShapeSvgPath(shape: ShapeKind, size: number): string {
//   const r = size / 2;

//   switch (shape) {
//     case 'square': {
//       return `M ${-r} ${-r} L ${r} ${-r} L ${r} ${r} L ${-r} ${r} Z`;
//     }
//     case 'circle': {
//       return `M ${-r} 0 A ${r} ${r} 0 1 0 ${r} 0 A ${r} ${r} 0 1 0 ${-r} 0 Z`;
//     }
//     case 'triangle': {
//       const h = r * 0.866;
//       return `M 0 ${(-h).toFixed(2)} L ${r} ${h.toFixed(2)} L ${-r} ${h.toFixed(2)} Z`;
//     }
//     case 'diamond': {
//       return `M 0 ${-r} L ${r * 0.78} 0 L 0 ${r} L ${-r * 0.78} 0 Z`;
//     }
//     case 'cross': {
//       const t = r * 0.34;
//       return [
//         `M ${-t} ${-r}`,
//         `L ${t} ${-r}`,
//         `L ${t} ${-t}`,
//         `L ${r} ${-t}`,
//         `L ${r} ${t}`,
//         `L ${t} ${t}`,
//         `L ${t} ${r}`,
//         `L ${-t} ${r}`,
//         `L ${-t} ${t}`,
//         `L ${-r} ${t}`,
//         `L ${-r} ${-t}`,
//         `L ${-t} ${-t}`,
//         'Z',
//       ].join(' ');
//     }
//     case 'hexagon': {
//       const pts: string[] = [];
//       for (let i = 0; i < 6; i++) {
//         const angle = (Math.PI / 3) * i - Math.PI / 2;
//         const px = Math.cos(angle) * r;
//         const py = Math.sin(angle) * r;
//         pts.push(`${i === 0 ? 'M' : 'L'} ${px.toFixed(2)} ${py.toFixed(2)}`);
//       }
//       pts.push('Z');
//       return pts.join(' ');
//     }
//     case 'star': {
//       const pts: string[] = [];
//       const inner = r * 0.42;
//       const yBias = r * 0.095;
//       for (let i = 0; i < 10; i++) {
//         const rad = i % 2 === 0 ? r : inner;
//         const angle = (Math.PI / 5) * i - Math.PI / 2;
//         const px = Math.cos(angle) * rad;
//         const py = Math.sin(angle) * rad + yBias;
//         pts.push(`${i === 0 ? 'M' : 'L'} ${px.toFixed(2)} ${py.toFixed(2)}`);
//       }
//       pts.push('Z');
//       return pts.join(' ');
//     }
//     case 'heart': {
//       const s = r;
//       const yShift = -s * 0.14;
//       return [
//         `M 0 ${(s * 0.85 + yShift).toFixed(2)}`,
//         `C ${(-s * 1.15).toFixed(2)} ${(s * 0.15 + yShift).toFixed(2)}, ${(-s * 1.05).toFixed(2)} ${(-s * 0.78 + yShift).toFixed(2)}, 0 ${(-s * 0.32 + yShift).toFixed(2)}`,
//         `C ${(s * 1.05).toFixed(2)} ${(-s * 0.78 + yShift).toFixed(2)}, ${(s * 1.15).toFixed(2)} ${(s * 0.15 + yShift).toFixed(2)}, 0 ${(s * 0.85 + yShift).toFixed(2)}`,
//         'Z',
//       ].join(' ');
//     }
//   }
// }
export function getShapeSvgPath(shape: ShapeKind, size: number): string {
  const r = size / 2;

  switch (shape) {
    case 'square': {
      return `M ${-r} ${-r} L ${r} ${-r} L ${r} ${r} L ${-r} ${r} Z`;
    }
    case 'circle': {
      return `M ${-r} 0 A ${r} ${r} 0 1 0 ${r} 0 A ${r} ${r} 0 1 0 ${-r} 0 Z`;
    }
    case 'triangle': {
      const h = r * 0.866;
      return `M 0 ${(-h).toFixed(2)} L ${r} ${h.toFixed(2)} L ${-r} ${h.toFixed(2)} Z`;
    }
    case 'diamond': {
      return `M 0 ${-r} L ${r * 0.78} 0 L 0 ${r} L ${-r * 0.78} 0 Z`;
    }
    case 'cross': {
      const t = r * 0.34;
      return [
        `M ${-t} ${-r}`,
        `L ${t} ${-r}`,
        `L ${t} ${-t}`,
        `L ${r} ${-t}`,
        `L ${r} ${t}`,
        `L ${t} ${t}`,
        `L ${t} ${r}`,
        `L ${-t} ${r}`,
        `L ${-t} ${t}`,
        `L ${-r} ${t}`,
        `L ${-r} ${-t}`,
        `L ${-t} ${-t}`,
        'Z',
      ].join(' ');
    }
    case 'hexagon': {
      const pts: string[] = [];
      for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 3) * i - Math.PI / 2;
        const px = Math.cos(angle) * r;
        const py = Math.sin(angle) * r;
        pts.push(`${i === 0 ? 'M' : 'L'} ${px.toFixed(2)} ${py.toFixed(2)}`);
      }
      pts.push('Z');
      return pts.join(' ');
    }
    case 'star': {
      const pts: string[] = [];
      const inner = r * 0.42;
      const yBias = r * 0.095;
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? r : inner;
        const angle = (Math.PI / 5) * i - Math.PI / 2;
        const px = Math.cos(angle) * rad;
        const py = Math.sin(angle) * rad + yBias;
        pts.push(`${i === 0 ? 'M' : 'L'} ${px.toFixed(2)} ${py.toFixed(2)}`);
      }
      pts.push('Z');
      return pts.join(' ');
    }
    case 'heart': {
      const s = r;
      const yShift = -s * 0.14;
      return [
        `M 0 ${(s * 0.85 + yShift).toFixed(2)}`,
        `C ${(-s * 1.15).toFixed(2)} ${(s * 0.15 + yShift).toFixed(2)}, ${(-s * 1.05).toFixed(2)} ${(-s * 0.78 + yShift).toFixed(2)}, 0 ${(-s * 0.32 + yShift).tdevised ? '' : yShift}`,
        `C ${(s * 1.05).toFixed(2)} ${(-s * 0.78 + yShift).toFixed(2)}, ${(s * 1.15).toFixed(2)} ${(s * 0.15 + yShift).toFixed(2)}, 0 ${(s * 0.85 + yShift).toFixed(2)}`,
        'Z',
      ].join(' ');
    }
    // --- Nouvelles formes de perles ---
    case 'bead-round': {
      // Perle ronde avec un trou central visible (effet donut/perle ajourée)
      const outerR = r;
      const holeR = r * 0.3;
      return [
        `M ${-outerR} 0`,
        `A ${outerR} ${outerR} 0 1 0 ${outerR} 0`,
        `A ${outerR} ${outerR} 0 1 0 ${-outerR} 0`,
        `M ${-holeR} 0`,
        `A ${holeR} ${holeR} 0 1 1 ${holeR} 0`,
        `A ${holeR} ${holeR} 0 1 1 ${-holeR} 0`,
        'Z',
      ].join(' ');
    }
    case 'bead-oval': {
      // Perle ovale (type perle de rocaille allongée ou perle de bohème)
      const rx = r * 0.65;
      const ry = r * 0.95;
      return `M 0 ${-ry} C ${rx} ${-ry}, ${rx} ${ry}, 0 ${ry} C ${-rx} ${ry}, ${-rx} ${-ry}, 0 ${-ry} Z`;
    }
    case 'bead-tube': {
      // Perle tubulaire / cylindrique (rocailles allongées ou "bugle")
      const w = r * 0.5;
      const h = r * 0.9;
      const c = r * 0.15; // coins arrondis
      return [
        `M ${-w + c} ${-h}`,
        `L ${w - c} ${-h}`,
        `Q ${w} ${-h} ${w} ${-h + c}`,
        `L ${w} ${h - c}`,
        `Q ${w} ${h} ${w - c} ${h}`,
        `L ${-w + c} ${h}`,
        `Q ${-w} ${h} ${-w} ${h - c}`,
        `L ${-w} ${-h + c}`,
        `Q ${-w} ${-h} ${-w + c} ${-h}`,
        'Z',
      ].join(' ');
    }
    case 'bead-teardrop': {
      // Perle goutte / larme (pendentif ou perle facettée en poire)
      return [
        `M 0 ${-r}`,
        `C ${(r * 0.65).toFixed(2)} ${(-r * 0.2).toFixed(2)}, ${(r * 0.85).toFixed(2)} ${(r * 0.6).toFixed(2)}, 0 ${r}`,
        `C ${(-r * 0.85).toFixed(2)} ${(r * 0.6).toFixed(2)}, ${(-r * 0.65).toFixed(2)} ${(-r * 0.2).toFixed(2)}, 0 ${-r}`,
        'Z',
      ].join(' ');
    }
    case 'bead-bicone': {
      // Perle biconique / toupie (très classique en bijouterie / Swarovski)
      return [
        `M 0 ${-r}`,
        `L ${(r * 0.85).toFixed(2)} 0`,
        `L 0 ${r}`,
        `L ${(-r * 0.85).toFixed(2)} 0`,
        'Z',
      ].join(' ');
    }
  }
}
export function createBeadItem(
  shape: ShapeKind,
  color: string,
  col: number,
  row: number
): BeadItem {
  const def = SHAPE_CATALOG.find((s) => s.id === shape);
  return {
    id: `bead-${Date.now()}-${col}-${row}-${Math.random().toString(36).slice(2, 6)}`,
    name: def ? def.label : 'Perle',
    kind: 'shape',
    col,
    row,
    colSpan: 1,
    rowSpan: 1,
    shape,
    color,
    imageAdjustments: { ...DEFAULT_IMAGE_ADJUSTMENTS },
    cellScale: 80,
    rotation: 0,
    opacity: 100,
  };
}

export function createImageBeadItem(
  name: string,
  imageSrc: string,
  aspectRatio: number,
  slot: GridRect
): BeadItem {
  return {
    id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.replace(/\.[^/.]+$/, '') || 'Image importée',
    kind: 'image',
    col: slot.col,
    row: slot.row,
    colSpan: slot.colSpan,
    rowSpan: slot.rowSpan,
    color: '#1D4ED8',
    imageSrc,
    imageAdjustments: { ...DEFAULT_IMAGE_ADJUSTMENTS },
    imageAspectRatio: aspectRatio,
    cellScale: 92,
    rotation: 0,
    opacity: 100,
  };
}

export function summarizeBeadInventory(
  items: BeadItem[]
): Array<{ key: string; label: string; color: string; shape?: ShapeKind; kind: 'shape' | 'image'; count: number }> {
  const map = new Map<
    string,
    { key: string; label: string; color: string; shape?: ShapeKind; kind: 'shape' | 'image'; count: number }
  >();

  for (const item of items) {
    if (item.kind === 'image') {
      const key = `img-${item.name}`;
      const cur = map.get(key);
      if (cur) cur.count += 1;
      else map.set(key, { key, label: item.name, color: '#1D4ED8', kind: 'image', count: 1 });
    } else {
      const shape = item.shape ?? 'circle';
      const key = `${shape}-${item.color.toLowerCase()}`;
      const def = SHAPE_CATALOG.find((s) => s.id === shape);
      const cur = map.get(key);
      if (cur) cur.count += 1;
      else {
        map.set(key, {
          key,
          label: def ? def.label : 'Perle',
          color: item.color,
          shape,
          kind: 'shape',
          count: 1,
        });
      }
    }
  }

  return Array.from(map.values()).sort((a, b) => b.count - a.count);
}

/**
 * Returns the colors actually used by shape beads on the canvas,
 * ordered by frequency (desc) then first appearance. Used to seed
 * the "project colors" history row in the bead color palette.
 */
export function getCanvasColorHistory(
  items: BeadItem[],
  limit = 12
): string[] {
  const counts = new Map<string, number>();
  const firstSeen: string[] = [];

  for (const item of items) {
    if (item.kind !== 'shape') continue;
    const hex = (item.color ?? '').trim().toUpperCase();
    if (!/^#[0-9A-F]{6}$/i.test(hex)) continue;
    const key = hex.toUpperCase();
    if (!counts.has(key)) firstSeen.push(key);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return firstSeen
    .map((hex, index) => ({ hex, index, count: counts.get(hex) ?? 0 }))
    .sort((a, b) => b.count - a.count || a.index - b.index)
    .slice(0, Math.max(0, limit))
    .map((entry) => entry.hex);
}

// Mirror Symmetry Engine
export function isHorizontalMirror(direction: MirrorDirection): boolean {
  return direction === 'left' || direction === 'right';
}

/**
 * Resolves the mirror axis position (in cell units along the mirrored axis)
 * from a 0..1 ratio. Snapped to half-cell steps so cells always map cleanly.
 */
export function resolveMirrorAxisPos(
  direction: MirrorDirection,
  ratio: number,
  gridCols: number,
  gridRows: number
): number {
  const dim = Math.max(1, isHorizontalMirror(direction) ? gridCols : gridRows);
  const pos = Math.min(dim, Math.max(0, ratio * dim));
  const snapped = Math.round(pos * 2) / 2;
  return Math.min(dim, Math.max(0, snapped));
}

function defaultMirrorAxis(
  direction: MirrorDirection,
  gridCols: number,
  gridRows: number
): number {
  return isHorizontalMirror(direction) ? gridCols / 2 : gridRows / 2;
}

/** True when the 1-based cell lies strictly on the source side of the mirror axis. */
export function isCellOnMirrorSourceSide(
  col: number,
  row: number,
  direction: MirrorDirection,
  gridCols: number,
  gridRows: number,
  axisPos?: number
): boolean {
  const axis = axisPos ?? defaultMirrorAxis(direction, gridCols, gridRows);
  if (isHorizontalMirror(direction)) {
    const center = col - 0.5;
    return direction === 'left' ? center < axis : center > axis;
  }
  const center = row - 0.5;
  return direction === 'top' ? center < axis : center > axis;
}

/** Mirrored counterpart of a cell, or null when the cell is on the axis / opposite side. */
export function getMirroredCell(
  col: number,
  row: number,
  direction: MirrorDirection,
  gridCols: number,
  gridRows: number,
  axisPos?: number
): GridCellCoord | null {
  if (!isCellOnMirrorSourceSide(col, row, direction, gridCols, gridRows, axisPos)) {
    return null;
  }
  const axis = axisPos ?? defaultMirrorAxis(direction, gridCols, gridRows);
  if (isHorizontalMirror(direction)) {
    const mCol = Math.floor(2 * axis - (col - 0.5)) + 1;
    if (mCol < 1 || mCol > gridCols) return null;
    return { col: mCol, row };
  }
  const mRow = Math.floor(2 * axis - (row - 0.5)) + 1;
  if (mRow < 1 || mRow > gridRows) return null;
  return { col, row: mRow };
}

/** Mirrored counterpart of a rect, or null when it is not fully on the source side. */
export function getMirroredRect(
  rect: GridRect,
  direction: MirrorDirection,
  gridCols: number,
  gridRows: number,
  axisPos?: number
): GridRect | null {
  const axis = axisPos ?? defaultMirrorAxis(direction, gridCols, gridRows);

  if (isHorizontalMirror(direction)) {
    const center = rect.col - 1 + rect.colSpan / 2;
    const onSource = direction === 'left' ? center < axis : center > axis;
    if (!onSource) return null;
    const leftEdge = 2 * axis - (rect.col - 1 + rect.colSpan);
    const newCol = Math.floor(leftEdge) + 1;
    if (newCol < 1 || newCol + rect.colSpan - 1 > gridCols) return null;
    return {
      col: newCol,
      row: rect.row,
      colSpan: rect.colSpan,
      rowSpan: rect.rowSpan,
    };
  }

  const center = rect.row - 1 + rect.rowSpan / 2;
  const onSource = direction === 'top' ? center < axis : center > axis;
  if (!onSource) return null;
  const topEdge = 2 * axis - (rect.row - 1 + rect.rowSpan);
  const newRow = Math.floor(topEdge) + 1;
  if (newRow < 1 || newRow + rect.rowSpan - 1 > gridRows) return null;
  return {
    col: rect.col,
    row: newRow,
    colSpan: rect.colSpan,
    rowSpan: rect.rowSpan,
  };
}

/**
 * Builds mirrored copies of every item lying on the source side of the axis.
 * Copies are only added where the patron mask is active and no bead overlaps.
 */
export function buildMirroredItems(
  items: BeadItem[],
  direction: MirrorDirection,
  gridCols: number,
  gridRows: number,
  maskKey: PatronMaskKey,
  axisPos?: number
): BeadItem[] {
  const additions: BeadItem[] = [];
  const occupied = [...items];

  items.forEach((item, index) => {
    const mirrored = getMirroredRect(
      {
        col: item.col,
        row: item.row,
        colSpan: item.colSpan,
        rowSpan: item.rowSpan,
      },
      direction,
      gridCols,
      gridRows,
      axisPos
    );
    if (!mirrored) return;

    const check = canPlaceBeadItem(
      occupied,
      mirrored,
      maskKey,
      gridCols,
      gridRows
    );
    if (!check.ok) return;

    const copy: BeadItem = {
      ...item,
      id: `bead-mirror-${Date.now()}-${index}-${Math.random()
        .toString(36)
        .slice(2, 7)}`,
      col: mirrored.col,
      row: mirrored.row,
    };
    additions.push(copy);
    occupied.push(copy);
  });

  return additions;
}

// Undo / Redo History Engine
export interface HistoryState<T> {
  past: T[];
  present: T;
  future: T[];
}

const MAX_HISTORY_ENTRIES = 40;

export function createHistory<T>(initial: T): HistoryState<T> {
  return {
    past: [],
    present: initial,
    future: [],
  };
}

export function pushHistoryState<T>(
  history: HistoryState<T>,
  nextPresent: T
): HistoryState<T> {
  const nextPast = [...history.past, history.present];
  if (nextPast.length > MAX_HISTORY_ENTRIES) {
    nextPast.shift();
  }
  return {
    past: nextPast,
    present: nextPresent,
    future: [],
  };
}

export function undoHistoryState<T>(history: HistoryState<T>): HistoryState<T> {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1];
  const newPast = history.past.slice(0, -1);
  return {
    past: newPast,
    present: previous,
    future: [history.present, ...history.future],
  };
}

export function redoHistoryState<T>(history: HistoryState<T>): HistoryState<T> {
  if (history.future.length === 0) return history;
  const next = history.future[0];
  const newFuture = history.future.slice(1);
  return {
    past: [...history.past, history.present],
    present: next,
    future: newFuture,
  };
}

export function getExportDimensions(
  preset: ExportResolutionPreset,
  gridCols: number,
  gridRows: number
): { width: number; height: number; label: string } {
  const ratio = gridRows / Math.max(1, gridCols);
  switch (preset) {
    case 'standard': {
      const w = 1000;
      return { width: w, height: Math.round(w * ratio), label: 'Web standard' };
    }
    case 'hd': {
      const w = 2000;
      return { width: w, height: Math.round(w * ratio), label: 'Haute définition' };
    }
    case 'ultra': {
      const w = 3200;
      return { width: w, height: Math.round(w * ratio), label: 'Qualité impression' };
    }
    case 'a4': {
      return { width: 2480, height: 3508, label: 'Format A4 (300 DPI)' };
    }
  }
}

export function getExportQualityValue(quality: ExportQuality): number {
  switch (quality) {
    case 'standard':
      return 0.78;
    case 'high':
      return 0.92;
    case 'max':
      return 1.0;
  }
}

const CUSTOM_PATTERNS_STORAGE_KEY = 'atelier_trame_perlage_patterns_v2';

export function loadSavedPatterns(
  storage: Storage | null = typeof window !== 'undefined' ? window.localStorage : null
): SavedCustomPattern[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(CUSTOM_PATTERNS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCustomPatternToStorage(
  name: string,
  state: ProjectState,
  storage: Storage | null = typeof window !== 'undefined' ? window.localStorage : null
): SavedCustomPattern[] {
  const existing = loadSavedPatterns(storage);
  const newEntry: SavedCustomPattern = {
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || 'Patron de perlage',
    savedAt: new Date().toISOString(),
    state: structuredClone(state),
  };
  const updated = [newEntry, ...existing];
  if (storage) {
    storage.setItem(CUSTOM_PATTERNS_STORAGE_KEY, JSON.stringify(updated));
  }
  return updated;
}

export function deleteCustomPatternFromStorage(
  id: string,
  storage: Storage | null = typeof window !== 'undefined' ? window.localStorage : null
): SavedCustomPattern[] {
  const existing = loadSavedPatterns(storage);
  const updated = existing.filter((item) => item.id !== id);
  if (storage) {
    storage.setItem(CUSTOM_PATTERNS_STORAGE_KEY, JSON.stringify(updated));
  }
  return updated;
}

// Multi-Cell Selection Helpers
export function cellCoordKey(cell: GridCellCoord): string {
  return `${cell.col}-${cell.row}`;
}

export function getCellsInSelectionRect(
  start: GridCellCoord,
  end: GridCellCoord,
  maskKey: PatronMaskKey,
  gridCols: number,
  gridRows: number
): GridCellCoord[] {
  const minCol = Math.max(1, Math.min(start.col, end.col));
  const maxCol = Math.min(gridCols, Math.max(start.col, end.col));
  const minRow = Math.max(1, Math.min(start.row, end.row));
  const maxRow = Math.min(gridRows, Math.max(start.row, end.row));

  const cells: GridCellCoord[] = [];
  for (let r = minRow; r <= maxRow; r++) {
    for (let c = minCol; c <= maxCol; c++) {
      if (isPatronCellActive(maskKey, c, r, gridCols, gridRows)) {
        cells.push({ col: c, row: r });
      }
    }
  }
  return cells;
}

export function toggleCellInSelection(
  selected: GridCellCoord[],
  cell: GridCellCoord
): GridCellCoord[] {
  const key = cellCoordKey(cell);
  const exists = selected.some((c) => cellCoordKey(c) === key);
  if (exists) {
    return selected.filter((c) => cellCoordKey(c) !== key);
  }
  return [...selected, cell];
}

export function mergeCellSelections(
  base: GridCellCoord[],
  additions: GridCellCoord[]
): GridCellCoord[] {
  const seen = new Set(base.map(cellCoordKey));
  const result = [...base];
  for (const cell of additions) {
    const key = cellCoordKey(cell);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(cell);
    }
  }
  return result;
}

export function filterValidSelectedCells(
  selected: GridCellCoord[],
  maskKey: PatronMaskKey,
  gridCols: number,
  gridRows: number
): GridCellCoord[] {
  const seen = new Set<string>();
  const result: GridCellCoord[] = [];
  for (const cell of selected) {
    if (!isPatronCellActive(maskKey, cell.col, cell.row, gridCols, gridRows)) {
      continue;
    }
    const key = cellCoordKey(cell);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(cell);
    }
  }
  return result;
}

export function getItemsInSelectedCells(
  items: BeadItem[],
  selectedCells: GridCellCoord[]
): BeadItem[] {
  if (selectedCells.length === 0) return [];
  const seenIds = new Set<string>();
  const matched: BeadItem[] = [];
  for (const cell of selectedCells) {
    const hit = findItemAtCell(items, cell.col, cell.row);
    if (hit && !seenIds.has(hit.id)) {
      seenIds.add(hit.id);
      matched.push(hit);
    }
  }
  return matched;
}

export function moveSelectedItemsByDelta(
  allItems: BeadItem[],
  selectedIds: string[],
  dCol: number,
  dRow: number,
  maskKey: PatronMaskKey,
  gridCols: number,
  gridRows: number
): {
  ok: boolean;
  items: BeadItem[];
  reason?: 'out_of_bounds' | 'inactive_cell' | 'overlap';
} {
  if (selectedIds.length === 0 || (dCol === 0 && dRow === 0)) {
    return { ok: true, items: allItems };
  }

  const selectedSet = new Set(selectedIds);
  const staticItems = allItems.filter((item) => !selectedSet.has(item.id));
  const movedMap = new Map<string, BeadItem>();

  for (const item of allItems) {
    if (!selectedSet.has(item.id)) continue;
    const candidateRect: GridRect = {
      col: item.col + dCol,
      row: item.row + dRow,
      colSpan: item.colSpan,
      rowSpan: item.rowSpan,
    };
    const check = canPlaceBeadItem(
      staticItems,
      candidateRect,
      maskKey,
      gridCols,
      gridRows
    );
    if (!check.ok) {
      return { ok: false, items: allItems, reason: check.reason };
    }
    movedMap.set(item.id, {
      ...item,
      col: candidateRect.col,
      row: candidateRect.row,
    });
  }

  return {
    ok: true,
    items: allItems.map((item) => movedMap.get(item.id) ?? item),
  };
}

export function fillSelectedCellsWithBeads(
  existingItems: BeadItem[],
  selectedCells: GridCellCoord[],
  maskKey: PatronMaskKey,
  gridCols: number,
  gridRows: number,
  shape: ShapeKind,
  color: string,
  cellScale = 80
): { items: BeadItem[]; addedCount: number } {
  const additions: BeadItem[] = [];
  const def = SHAPE_CATALOG.find((s) => s.id === shape);
  const baseName = def ? def.label : 'Perle';
  const seen = new Set<string>();

  for (const cell of selectedCells) {
    const key = cellCoordKey(cell);
    if (seen.has(key)) continue;
    seen.add(key);

    if (!isPatronCellActive(maskKey, cell.col, cell.row, gridCols, gridRows)) {
      continue;
    }
    if (findItemAtCell(existingItems, cell.col, cell.row)) {
      continue;
    }

    additions.push({
      id: `bead-${Date.now()}-${cell.row}-${cell.col}-${Math.random().toString(36).slice(2, 6)}`,
      name: baseName,
      kind: 'shape',
      col: cell.col,
      row: cell.row,
      colSpan: 1,
      rowSpan: 1,
      shape,
      color,
      imageAdjustments: { ...DEFAULT_IMAGE_ADJUSTMENTS },
      cellScale,
      rotation: 0,
      opacity: 100,
    });
  }

  return {
    items: [...existingItems, ...additions],
    addedCount: additions.length,
  };
}

export function updateSelectedBeadItems(
  allItems: BeadItem[],
  selectedIds: string[],
  patch: Partial<Pick<BeadItem, 'shape' | 'color' | 'cellScale' | 'rotation' | 'opacity' | 'name'>>
): BeadItem[] {
  if (selectedIds.length === 0) return allItems;
  const selectedSet = new Set(selectedIds);
  return allItems.map((item) => {
    if (!selectedSet.has(item.id)) return item;
    if (item.kind === 'image') {
      return {
        ...item,
        cellScale: patch.cellScale ?? item.cellScale,
        rotation: patch.rotation ?? item.rotation,
        opacity: patch.opacity ?? item.opacity,
      };
    }
    return {
      ...item,
      ...patch,
    };
  });
}

// Paint Tool Helper (changes color of existing shape bead on cell without adding/overlapping)
export function paintBeadColorAtCell(
  items: BeadItem[],
  col: number,
  row: number,
  color: string
): { changed: boolean; items: BeadItem[] } {
  const hit = findItemAtCell(items, col, row);
  if (!hit || hit.kind !== 'shape') {
    return { changed: false, items };
  }
  if (hit.color.toLowerCase() === color.toLowerCase()) {
    return { changed: false, items };
  }
  return {
    changed: true,
    items: items.map((item) =>
      item.id === hit.id ? { ...item, color } : item
    ),
  };
}

// Persistent Projects Hub Helpers
const PROJECTS_STORAGE_KEY = 'atelier_trame_projects_v1';

export function buildSeedProjects(): SavedProjectEntry[] {
  const now = Date.now();

  // 1. Sac à main saphir & ambre
  const sacState: ProjectState = structuredClone(INITIAL_PROJECT_STATE);

  // 2. Cœur rubis & perle (11x10)
  const coeurItems: BeadItem[] = [];
  for (let r = 1; r <= 10; r++) {
    for (let c = 1; c <= 11; c++) {
      if (!isPatronCellActive('coeur', c, r, 11, 10)) continue;
      const isCenterHighlight = c >= 5 && c <= 7 && r >= 4 && r <= 6;
      coeurItems.push({
        id: `seed-coeur-${r}-${c}`,
        name: isCenterHighlight ? 'Perle ronde' : 'Cœur',
        kind: 'shape',
        col: c,
        row: r,
        colSpan: 1,
        rowSpan: 1,
        shape: isCenterHighlight ? 'circle' : 'heart',
        color: isCenterHighlight ? '#F8FAFC' : '#B91C1C',
        imageAdjustments: { ...DEFAULT_IMAGE_ADJUSTMENTS },
        cellScale: 80,
        rotation: 0,
        opacity: 100,
      });
    }
  }
  const coeurState: ProjectState = {
    templateId: 'coeur-perle',
    backgroundColor: '#FFFFFF',
    gridCols: 11,
    gridRows: 10,
    showThreads: false,
    showGrid: true,
    weavingType: 'loom',
    items: coeurItems,
  };

  // 3. Bracelet manchette émeraude & doré (14x6)
  const braceletItems: BeadItem[] = [];
  for (let r = 1; r <= 6; r++) {
    for (let c = 1; c <= 14; c++) {
      if (!isPatronCellActive('bracelet', c, r, 14, 6)) continue;
      const isDiamondCenter = (c + r) % 2 === 0;
      braceletItems.push({
        id: `seed-brac-${r}-${c}`,
        name: isDiamondCenter ? 'Losange' : 'Perle carrée',
        kind: 'shape',
        col: c,
        row: r,
        colSpan: 1,
        rowSpan: 1,
        shape: isDiamondCenter ? 'diamond' : 'square',
        color: isDiamondCenter ? '#D97706' : '#0F766E',
        imageAdjustments: { ...DEFAULT_IMAGE_ADJUSTMENTS },
        cellScale: 78,
        rotation: 0,
        opacity: 100,
      });
    }
  }
  const braceletState: ProjectState = {
    templateId: 'bracelet-manchette',
    backgroundColor: '#F8FAFC',
    gridCols: 14,
    gridRows: 6,
    showThreads: false,
    showGrid: true,
    weavingType: 'loom',
    items: braceletItems,
  };

  return [
    {
      id: 'proj-seed-sac',
      name: 'Sac à main saphir & ambre',
      updatedAt: new Date(now - 1000 * 60 * 35).toISOString(),
      state: sacState,
    },
    {
      id: 'proj-seed-coeur',
      name: 'Cœur rubis & perle',
      updatedAt: new Date(now - 1000 * 60 * 60 * 5).toISOString(),
      state: coeurState,
    },
    {
      id: 'proj-seed-bracelet',
      name: 'Bracelet manchette émeraude',
      updatedAt: new Date(now - 1000 * 60 * 60 * 24).toISOString(),
      state: braceletState,
    },
  ];
}

function hasNonEmptyGrid(entry: SavedProjectEntry | null | undefined): entry is SavedProjectEntry {
  return Boolean(
    entry &&
      entry.state &&
      Array.isArray(entry.state.items) &&
      entry.state.items.length > 0
  );
}

export function loadProjectsFromStorage(
  storage: Storage | null = typeof window !== 'undefined' ? window.localStorage : null
): SavedProjectEntry[] {
  if (!storage) return buildSeedProjects();
  try {
    const raw = storage.getItem(PROJECTS_STORAGE_KEY);
    if (raw === null) {
      const seeded = buildSeedProjects();
      storage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Migration: add weavingType to existing projects
    const migrated = parsed.map((p: SavedProjectEntry) => ({
      ...p,
      state: {
        ...p.state,
        weavingType: p.state.weavingType || 'loom',
      },
    }));
    const nonEmpty = migrated.filter(hasNonEmptyGrid);
    if (nonEmpty.length !== migrated.length) {
      storage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(nonEmpty));
    }
    return nonEmpty;
  } catch {
    return buildSeedProjects();
  }
}

export function saveProjectsToStorage(
  projects: SavedProjectEntry[],
  storage: Storage | null = typeof window !== 'undefined' ? window.localStorage : null
): void {
  if (!storage) return;
  try {
    const nonEmpty = projects.filter(hasNonEmptyGrid);
    storage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(nonEmpty));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function upsertProjectInList(
  projects: SavedProjectEntry[],
  entry: SavedProjectEntry
): SavedProjectEntry[] {
  const rest = projects.filter((p) => p.id !== entry.id);
  if (!hasNonEmptyGrid(entry)) {
    return rest;
  }
  return [entry, ...rest];
}

export function duplicateProjectInList(
  projects: SavedProjectEntry[],
  id: string
): SavedProjectEntry[] {
  const target = projects.find((p) => p.id === id);
  if (!target) return projects;
  const copy: SavedProjectEntry = {
    id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: `${target.name} (copie)`,
    updatedAt: new Date().toISOString(),
    state: structuredClone(target.state),
  };
  return [copy, ...projects];
}

export function deleteProjectFromList(
  projects: SavedProjectEntry[],
  id: string
): SavedProjectEntry[] {
  return projects.filter((p) => p.id !== id);
}

function normalizeSearchToken(value: string): string {
  return value
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function filterProjectsByQuery(
  projects: SavedProjectEntry[],
  query: string
): SavedProjectEntry[] {
  const normalizedQuery = normalizeSearchToken(query);
  if (!normalizedQuery) return projects;

  return projects.filter((entry) => {
    const tpl = getTemplateById(entry.state.templateId);
    const haystack = normalizeSearchToken(
      `${entry.name} ${tpl.name} ${entry.state.gridCols}x${entry.state.gridRows}`
    );
    return haystack.includes(normalizedQuery);
  });
}

export function renameProjectInList(
  projects: SavedProjectEntry[],
  id: string,
  nextName: string
): SavedProjectEntry[] {
  const trimmed = nextName.trim();
  if (!trimmed) return projects;
  return projects.map((entry) =>
    entry.id === id
      ? {
          ...entry,
          name: trimmed,
          updatedAt: new Date().toISOString(),
        }
      : entry
  );
}

export function buildProjectCopyPayload(entry: SavedProjectEntry): string {
  return JSON.stringify(
    {
      name: entry.name,
      state: entry.state,
    },
    null,
    2
  );
}

export function encodeSharedProjectToken(entry: SavedProjectEntry): string {
  const json = JSON.stringify({
    name: entry.name,
    state: entry.state,
  });
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeSharedProjectToken(
  token: string
): { name: string; state: ProjectState } | null {
  try {
    const padded = token.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const base64 = padded + '='.repeat(padLen);
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    if (
      !parsed ||
      typeof parsed.name !== 'string' ||
      !parsed.state ||
      typeof parsed.state.gridCols !== 'number' ||
      typeof parsed.state.gridRows !== 'number' ||
      !Array.isArray(parsed.state.items)
    ) {
      return null;
    }
    return {
      name: parsed.name,
      state: parsed.state as ProjectState,
    };
  } catch {
    return null;
  }
}

export function clampFloatingPalettePosition(
  rawX: number,
  rawY: number,
  menuWidth: number,
  menuHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  padding = 12
): { x: number; y: number } {
  const maxX = Math.max(padding, viewportWidth - menuWidth - padding);
  const maxY = Math.max(padding, viewportHeight - menuHeight - padding);
  return {
    x: Math.min(Math.max(padding, rawX), maxX),
    y: Math.min(Math.max(padding, rawY), maxY),
  };
}

export const TOOL_SHORTCUTS: Record<BeadToolMode, string> = {
  draw: 'P',
  paint: 'B',
  select: 'S',
  erase: 'G',
};

export const TOOL_CYCLE_ORDER: BeadToolMode[] = [
  'draw',
  'paint',
  'select',
  'erase',
];

export const TOOL_LABELS: Record<BeadToolMode, string> = {
  draw: 'Poser',
  paint: 'Peindre',
  select: 'Sélection',
  erase: 'Gomme',
};

export function getNextToolMode(current: BeadToolMode): BeadToolMode {
  const idx = TOOL_CYCLE_ORDER.indexOf(current);
  if (idx === -1) return TOOL_CYCLE_ORDER[0];
  return TOOL_CYCLE_ORDER[(idx + 1) % TOOL_CYCLE_ORDER.length];
}

export function resolveToolShortcutFromKey(
  key: string,
  modifiers: { ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean } = {}
): BeadToolMode | null {
  if (modifiers.ctrlKey || modifiers.metaKey || modifiers.altKey) {
    return null;
  }
  const normalized = key.trim().toLowerCase();
  switch (normalized) {
    case 'p':
    case '1':
      return 'draw';
    case 'b':
    case '2':
      return 'paint';
    case 's':
    case '3':
      return 'select';
    case 'g':
    case '4':
      return 'erase';
    default:
      return null;
  }
}

export interface ThreadSegment {
  id: string;
  fromId: string;
  toId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  orientation: 'h' | 'v' | 'diag';
}

export interface ThreadGuideStep {
  id: string;
  fromId: string;
  toId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: 'primary' | 'return' | 'bridge';
}

export interface DynamicThreadPlan {
  structuralLinks: ThreadSegment[];
  guideSteps: ThreadGuideStep[];
  startPoint: { x: number; y: number; itemId: string } | null;
  endPoint: { x: number; y: number; itemId: string } | null;
}

interface BeadNode {
  item: BeadItem;
  cx: number;
  cy: number;
}

function findShortestNodePath(
  startId: string,
  targetSet: Set<string>,
  adjMap: Map<string, string[]>
): string[] | null {
  const queue: string[] = [startId];
  const parent = new Map<string, string | null>();
  parent.set(startId, null);

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    if (cur !== startId && targetSet.has(cur)) {
      const path: string[] = [];
      let trace: string | null = cur;
      while (trace !== null) {
        path.push(trace);
        trace = parent.get(trace) ?? null;
      }
      path.reverse();
      return path;
    }

    const neighbors = adjMap.get(cur) ?? [];
    for (const nb of neighbors) {
      if (!parent.has(nb)) {
        parent.set(nb, cur);
        queue.push(nb);
      }
    }
  }
  return null;
}

/**
 * Dynamically computes how to thread placed beads together:
 * - structuralLinks: every orthogonal join between adjacent placed beads
 * - guideSteps: continuous weaving order ('primary' forward passes, 'return'
 *   pass-throughs along already-threaded beads, and 'bridge' lines joining
 *   separated bead clusters)
 */
export function buildDynamicThreadPlan(
  items: BeadItem[],
  cellSize = 100
): DynamicThreadPlan {
  if (items.length === 0) {
    return {
      structuralLinks: [],
      guideSteps: [],
      startPoint: null,
      endPoint: null,
    };
  }

  const nodeMap = new Map<string, BeadNode>();
  const cellOwner = new Map<string, BeadItem>();

  for (const item of items) {
    const cx = (item.col - 1 + item.colSpan / 2) * cellSize;
    const cy = (item.row - 1 + item.rowSpan / 2) * cellSize;
    nodeMap.set(item.id, { item, cx, cy });
    for (let r = item.row; r < item.row + item.rowSpan; r++) {
      for (let c = item.col; c < item.col + item.colSpan; c++) {
        cellOwner.set(`${c}-${r}`, item);
      }
    }
  }

  const structuralLinks: ThreadSegment[] = [];
  const adjMap = new Map<string, string[]>();
  const seenEdgePairs = new Set<string>();

  for (const item of items) {
    adjMap.set(item.id, []);
  }

  const addOrthogonalEdge = (a: BeadItem, b: BeadItem, orientation: 'h' | 'v') => {
    if (a.id === b.id) return;
    const pairKey = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
    if (seenEdgePairs.has(pairKey)) return;
    seenEdgePairs.add(pairKey);

    const nodeA = nodeMap.get(a.id)!;
    const nodeB = nodeMap.get(b.id)!;
    adjMap.get(a.id)!.push(b.id);
    adjMap.get(b.id)!.push(a.id);

    structuralLinks.push({
      id: `link-${pairKey}`,
      fromId: a.id,
      toId: b.id,
      x1: nodeA.cx,
      y1: nodeA.cy,
      x2: nodeB.cx,
      y2: nodeB.cy,
      orientation,
    });
  };

  for (const item of items) {
    for (let r = item.row; r < item.row + item.rowSpan; r++) {
      for (let c = item.col; c < item.col + item.colSpan; c++) {
        const rightNeighbor = cellOwner.get(`${c + 1}-${r}`);
        if (rightNeighbor) {
          addOrthogonalEdge(item, rightNeighbor, 'h');
        }
        const bottomNeighbor = cellOwner.get(`${c}-${r + 1}`);
        if (bottomNeighbor) {
          addOrthogonalEdge(item, bottomNeighbor, 'v');
        }
      }
    }
  }

  // Sort nodes top-to-bottom, left-to-right so traversal starts naturally at top-left
  const sortedNodes = Array.from(nodeMap.values()).sort((a, b) =>
    a.item.row !== b.item.row ? a.item.row - b.item.row : a.item.col - b.item.col
  );

  // Partition into 4-connected bead components
  const visitedComponent = new Set<string>();
  const components: BeadNode[][] = [];

  for (const seed of sortedNodes) {
    if (visitedComponent.has(seed.item.id)) continue;
    const comp: BeadNode[] = [];
    const stack = [seed.item.id];
    visitedComponent.add(seed.item.id);
    while (stack.length > 0) {
      const id = stack.pop()!;
      const node = nodeMap.get(id)!;
      comp.push(node);
      for (const nb of adjMap.get(id) ?? []) {
        if (!visitedComponent.has(nb)) {
          visitedComponent.add(nb);
          stack.push(nb);
        }
      }
    }
    comp.sort((a, b) =>
      a.item.row !== b.item.row ? a.item.row - b.item.row : a.item.col - b.item.col
    );
    components.push(comp);
  }

  const guideSteps: ThreadGuideStep[] = [];
  const traversedDirected = new Set<string>();
  const componentTrails: Array<{ start: BeadNode; end: BeadNode; nodes: BeadNode[] }> = [];

  for (const comp of components) {
    const startNode = comp[0];
    const unvisited = new Set(comp.map((n) => n.item.id));
    unvisited.delete(startNode.item.id);

    let current = startNode;
    let preferredDirX = 1;
    const trailNodes: BeadNode[] = [startNode];

    while (unvisited.size > 0) {
      const unvisitedNeighbors = (adjMap.get(current.item.id) ?? []).filter((id) =>
        unvisited.has(id)
      );

      if (unvisitedNeighbors.length > 0) {
        // Choose next adjacent bead: prefer corners/stubs (fewer unvisited neighbors)
        // and continue along the current row direction before stepping down/up.
        unvisitedNeighbors.sort((idA, idB) => {
          const nA = nodeMap.get(idA)!;
          const nB = nodeMap.get(idB)!;

          const degA = (adjMap.get(idA) ?? []).filter((x) => unvisited.has(x)).length;
          const degB = (adjMap.get(idB) ?? []).filter((x) => unvisited.has(x)).length;
          if (degA !== degB) return degA - degB;

          const sameRowA = nA.item.row === current.item.row ? 0 : 1;
          const sameRowB = nB.item.row === current.item.row ? 0 : 1;
          if (sameRowA !== sameRowB) return sameRowA - sameRowB;

          if (sameRowA === 0) {
            const dirMatchA =
              Math.sign(nA.item.col - current.item.col) === preferredDirX ? 0 : 1;
            const dirMatchB =
              Math.sign(nB.item.col - current.item.col) === preferredDirX ? 0 : 1;
            if (dirMatchA !== dirMatchB) return dirMatchA - dirMatchB;
          }

          return nA.item.row !== nB.item.row
            ? nA.item.row - nB.item.row
            : nA.item.col - nB.item.col;
        });

        const nextNode = nodeMap.get(unvisitedNeighbors[0])!;
        if (nextNode.item.row !== current.item.row) {
          preferredDirX = nextNode.item.col >= current.item.col ? -1 : 1;
        } else {
          const stepSign = Math.sign(nextNode.item.col - current.item.col);
          if (stepSign !== 0) preferredDirX = stepSign;
        }

        const dirKey = `${current.item.id}->${nextNode.item.id}`;
        const revKey = `${nextNode.item.id}->${current.item.id}`;
        const isReturn = traversedDirected.has(dirKey) || traversedDirected.has(revKey);
        traversedDirected.add(dirKey);

        guideSteps.push({
          id: `step-${guideSteps.length}-${current.item.id}-${nextNode.item.id}`,
          fromId: current.item.id,
          toId: nextNode.item.id,
          x1: current.cx,
          y1: current.cy,
          x2: nextNode.cx,
          y2: nextNode.cy,
          kind: isReturn ? 'return' : 'primary',
        });

        unvisited.delete(nextNode.item.id);
        current = nextNode;
        trailNodes.push(nextNode);
      } else {
        // Dead-end: pass thread back through already-placed beads to nearest unvisited bead
        const path = findShortestNodePath(current.item.id, unvisited, adjMap);
        if (!path || path.length < 2) break;

        for (let i = 0; i < path.length - 1; i++) {
          const fromNode = nodeMap.get(path[i])!;
          const toNode = nodeMap.get(path[i + 1])!;
          const isFinalNewHop = i === path.length - 2;
          const dirKey = `${fromNode.item.id}->${toNode.item.id}`;
          const revKey = `${toNode.item.id}->${fromNode.item.id}`;
          const alreadyUsed = traversedDirected.has(dirKey) || traversedDirected.has(revKey);
          traversedDirected.add(dirKey);

          guideSteps.push({
            id: `step-${guideSteps.length}-${fromNode.item.id}-${toNode.item.id}`,
            fromId: fromNode.item.id,
            toId: toNode.item.id,
            x1: fromNode.cx,
            y1: fromNode.cy,
            x2: toNode.cx,
            y2: toNode.cy,
            kind: !isFinalNewHop || alreadyUsed ? 'return' : 'primary',
          });

          if (toNode.item.row !== fromNode.item.row) {
            preferredDirX = toNode.item.col >= fromNode.item.col ? -1 : 1;
          }
          current = toNode;
          unvisited.delete(toNode.item.id);
          trailNodes.push(toNode);
        }
      }
    }

    componentTrails.push({
      start: startNode,
      end: current,
      nodes: trailNodes,
    });
  }

  // If multiple separated clusters exist, join them via closest bead bridges
  if (componentTrails.length > 1) {
    if (componentTrails.length <= 120) {
      const connected = new Set<number>([0]);
      while (connected.size < componentTrails.length) {
        let bestDist = Infinity;
        let bestTargetIdx = -1;
        let bestFromNode: BeadNode | null = null;
        let bestToNode: BeadNode | null = null;

        for (const fromIdx of connected) {
          for (let toIdx = 0; toIdx < componentTrails.length; toIdx++) {
            if (connected.has(toIdx)) continue;
            for (const u of componentTrails[fromIdx].nodes) {
              for (const v of componentTrails[toIdx].nodes) {
                const d = (u.cx - v.cx) * (u.cx - v.cx) + (u.cy - v.cy) * (u.cy - v.cy);
                if (d < bestDist) {
                  bestDist = d;
                  bestTargetIdx = toIdx;
                  bestFromNode = u;
                  bestToNode = v;
                }
              }
            }
          }
        }

        if (bestTargetIdx === -1 || !bestFromNode || !bestToNode) break;
        connected.add(bestTargetIdx);
        guideSteps.push({
          id: `bridge-${guideSteps.length}-${bestFromNode.item.id}-${bestToNode.item.id}`,
          fromId: bestFromNode.item.id,
          toId: bestToNode.item.id,
          x1: bestFromNode.cx,
          y1: bestFromNode.cy,
          x2: bestToNode.cx,
          y2: bestToNode.cy,
          kind: 'bridge',
        });
      }
    } else {
      for (let i = 0; i < componentTrails.length - 1; i++) {
        const u = componentTrails[i].end;
        const v = componentTrails[i + 1].start;
        guideSteps.push({
          id: `bridge-${guideSteps.length}-${u.item.id}-${v.item.id}`,
          fromId: u.item.id,
          toId: v.item.id,
          x1: u.cx,
          y1: u.cy,
          x2: v.cx,
          y2: v.cy,
          kind: 'bridge',
        });
      }
    }
  }

  const firstStart = componentTrails[0]?.start ?? sortedNodes[0];
  const lastEnd =
    guideSteps.length > 0
      ? nodeMap.get(guideSteps[guideSteps.length - 1].toId) ?? componentTrails[componentTrails.length - 1].end
      : componentTrails[componentTrails.length - 1].end;

  return {
    structuralLinks,
    guideSteps,
    startPoint: firstStart
      ? { x: firstStart.cx, y: firstStart.cy, itemId: firstStart.item.id }
      : null,
    endPoint:
      items.length >= 2 && lastEnd
        ? { x: lastEnd.cx, y: lastEnd.cy, itemId: lastEnd.item.id }
        : null,
  };
}


