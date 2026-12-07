export type ShapeKind =
  | 'circle'
  | 'square'
  | 'diamond'
  | 'triangle'
  | 'cross'
  | 'heart'
  | 'star'
  | 'hexagon'
  | 'bead-round'
  | 'bead-oval'
  | 'bead-tube'
  | 'bead-teardrop'
  | 'bead-bicone';

export type RepeatMode = 'grid' | 'brick' | 'mirror';

export type WeavingType = 'loom' | 'peyote';

/** Source side mirrored across the central axis of the grid */
export type MirrorDirection = 'left' | 'right' | 'top' | 'bottom';

export type BeadToolMode = 'draw' | 'paint' | 'select' | 'erase';

export interface ImageColorAdjustments {
  brightness: number; // 20 to 200 (100 = default)
  contrast: number; // 20 to 200 (100 = default)
  saturation: number; // 0 to 200 (100 = default)
  hue: number; // -180 to 180 (0 = default)
}

export interface BeadItem {
  id: string;
  name: string;
  kind: 'shape' | 'image';
  /** 1-based starting column */
  col: number;
  /** 1-based starting row */
  row: number;
  /** Width in grid columns (>= 1) */
  colSpan: number;
  /** Height in grid rows (>= 1) */
  rowSpan: number;
  shape?: ShapeKind;
  color: string;
  imageSrc?: string;
  imageAdjustments: ImageColorAdjustments;
  imageAspectRatio?: number;
  /** Visual scale inside the cell(s) (20..100%) */
  cellScale: number;
  rotation: number;
  opacity: number;
}

export interface GridCellCoord {
  col: number;
  row: number;
}

export type TemplateCategory = 'accessoire' | 'bijou' | 'objet' | 'libre';

export type PatronMaskKey =
  | 'sac'
  | 'coeur'
  | 'bracelet'
  | 'pochette'
  | 'etoile'
  | 'libre';

export interface PatronTemplate {
  id: string;
  name: string;
  category: TemplateCategory;
  description: string;
  defaultCols: number;
  defaultRows: number;
  beadSizeMm: number;
  maskKey: PatronMaskKey;
}

export interface ProjectState {
  templateId: string;
  backgroundColor: string;
  gridCols: number;
  gridRows: number;
  showThreads: boolean;
  showGrid: boolean;
  weavingType: WeavingType;
  items: BeadItem[];
}

export interface SavedCustomPattern {
  id: string;
  name: string;
  savedAt: string;
  state: ProjectState;
}

export interface SavedProjectEntry {
  id: string;
  name: string;
  updatedAt: string;
  state: ProjectState;
}

export type ExportFormat = 'png' | 'jpg' | 'pdf';
export type ExportResolutionPreset = 'standard' | 'hd' | 'ultra' | 'a4';
export type ExportQuality = 'standard' | 'high' | 'max';

export interface ExportOptions {
  format: ExportFormat;
  resolution: ExportResolutionPreset;
  quality: ExportQuality;
  includeGuides: boolean;
  fileName: string;
}
