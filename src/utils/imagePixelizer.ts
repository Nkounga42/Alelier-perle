import {
  BeadItem,
  ImageColorAdjustments,
  PatronMaskKey,
  ShapeKind,
} from '../types/studio';
import {
  buildColorFilterString,
  createBeadItem,
  CURATED_BEAD_PALETTE,
  findItemAtCell,
  isPatronCellActive,
} from './patternEngine';

export interface CropRect {
  /** Normalized left coordinate [0..1] */
  x: number;
  /** Normalized top coordinate [0..1] */
  y: number;
  /** Normalized width (0..1] */
  width: number;
  /** Normalized height (0..1] */
  height: number;
}

export const DEFAULT_CROP_RECT: CropRect = {
  x: 0.05,
  y: 0.05,
  width: 0.9,
  height: 0.9,
};

export function clampCropRect(rect: CropRect, minSize = 0.08): CropRect {
  const safeMin = Math.max(0.02, Math.min(0.5, minSize));
  const width = Math.max(safeMin, Math.min(1, rect.width));
  const height = Math.max(safeMin, Math.min(1, rect.height));
  const x = Math.max(0, Math.min(1 - width, rect.x));
  const y = Math.max(0, Math.min(1 - height, rect.y));
  return {
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
    width: Number(width.toFixed(4)),
    height: Number(height.toFixed(4)),
  };
}

/**
 * Centers and fits a crop rectangle to a target aspect ratio (width / height)
 * given the source image's natural aspect ratio.
 */
export function fitCropToAspectRatio(
  current: CropRect,
  targetDisplayAspect: number,
  imageNaturalAspect: number
): CropRect {
  if (targetDisplayAspect <= 0 || imageNaturalAspect <= 0) {
    return clampCropRect(current);
  }

  const cx = current.x + current.width / 2;
  const cy = current.y + current.height / 2;

  const normRatio = targetDisplayAspect / imageNaturalAspect;
  let width = current.width;
  let height = width / normRatio;

  if (height > 1) {
    height = 1;
    width = height * normRatio;
  }
  if (width > 1) {
    width = 1;
    height = width / normRatio;
  }

  return clampCropRect({
    x: cx - width / 2,
    y: cy - height / 2,
    width,
    height,
  });
}

function parseHexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function findNearestColorInPalette(
  r: number,
  g: number,
  b: number,
  palette: string[] = CURATED_BEAD_PALETTE
): string {
  let bestHex = palette[0] ?? '#1E3A8A';
  let bestDist = Infinity;

  for (const hex of palette) {
    const [pr, pg, pb] = parseHexToRgb(hex);
    const dr = r - pr;
    const dg = g - pg;
    const db = b - pb;
    const dist = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
    if (dist < bestDist) {
      bestDist = dist;
      bestHex = hex;
    }
  }
  return bestHex;
}

export const findNearestCuratedBeadColor = findNearestColorInPalette;

/**
 * Deduplicates a frequency map of hex colors into perceptually distinct
 * representative colors (most frequent color wins within `minPerceptualDist`).
 */
export function extractDistinctDisplayColors(
  colorCounts: Map<string, number>,
  minPerceptualDist = 28
): string[] {
  const sorted = Array.from(colorCounts.entries()).sort((a, b) => b[1] - a[1]);
  const thresholdSq = minPerceptualDist * minPerceptualDist;
  const distinct: Array<{ hex: string; rgb: [number, number, number] }> = [];

  for (const [hex] of sorted) {
    const [r, g, b] = parseHexToRgb(hex);
    const isDuplicate = distinct.some(({ rgb: [pr, pg, pb] }) => {
      const dr = r - pr;
      const dg = g - pg;
      const db = b - pb;
      return dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11 < thresholdSq;
    });
    if (!isDuplicate) {
      distinct.push({ hex, rgb: [r, g, b] });
    }
  }

  return distinct.map((d) => d.hex);
}

/**
 * Deterministic median-cut / bucket quantization extracting up to `maxColors`
 * representative RGB colors directly from the sampled image pixels.
 */
export function extractDominantPalette(
  rgbList: Array<[number, number, number]>,
  maxColors = 12
): string[] {
  if (rgbList.length === 0) return [];
  if (rgbList.length <= maxColors) {
    return Array.from(new Set(rgbList.map(([r, g, b]) => rgbToHex(r, g, b))));
  }

  type Bucket = Array<[number, number, number]>;
  const buckets: Bucket[] = [rgbList.map((c) => [...c] as [number, number, number])];

  while (buckets.length < maxColors) {
    // Pick bucket with largest RGB channel range
    let bestIdx = -1;
    let bestRange = -1;
    let splitChannel = 0;

    for (let i = 0; i < buckets.length; i++) {
      const b = buckets[i];
      if (b.length < 2) continue;
      for (let ch = 0; ch < 3; ch++) {
        let minV = 255;
        let maxV = 0;
        for (const px of b) {
          if (px[ch] < minV) minV = px[ch];
          if (px[ch] > maxV) maxV = px[ch];
        }
        const range = maxV - minV;
        if (range > bestRange) {
          bestRange = range;
          bestIdx = i;
          splitChannel = ch;
        }
      }
    }

    if (bestIdx === -1 || bestRange <= 4) break;
    const target = buckets.splice(bestIdx, 1)[0];
    target.sort((a, b) => a[splitChannel] - b[splitChannel]);
    const mid = Math.floor(target.length / 2);
    buckets.push(target.slice(0, mid), target.slice(mid));
  }

  const palette: string[] = [];
  for (const b of buckets) {
    if (b.length === 0) continue;
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (const [r, g, bl] of b) {
      sr += r;
      sg += g;
      sb += bl;
    }
    palette.push(rgbToHex(sr / b.length, sg / b.length, sb / b.length));
  }
  return Array.from(new Set(palette));
}

export type PixelPaletteMode = 'exact' | 'auto12' | 'curated';
export type PixelConflictMode = 'empty_only' | 'replace';

export interface PixelizedImageMatrix {
  cols: number;
  rows: number;
  /** Exact cols * rows * 4 RGBA pixel buffer of the pixelized image */
  pixelData: Uint8ClampedArray;
  /** Hex color (or null when transparent/ignored) per [row][col] */
  hexGrid: Array<Array<string | null>>;
  paletteUsed: string[];
}

export interface PixelizeMatrixOptions {
  rgba: Uint8ClampedArray | number[];
  sampleWidth: number;
  sampleHeight: number;
  targetCols: number;
  targetRows: number;
  paletteMode: PixelPaletteMode;
  ignoreLightBackground: boolean;
}

/**
 * Core image pixelization script: downsamples an RGBA image buffer into an
 * exact `targetCols × targetRows` pixel mosaic with optional color reduction.
 */
export function pixelizeRgbaBuffer(
  options: PixelizeMatrixOptions
): PixelizedImageMatrix {
  const {
    rgba,
    sampleWidth,
    sampleHeight,
    targetCols,
    targetRows,
    paletteMode,
    ignoreLightBackground,
  } = options;

  const pixelData = new Uint8ClampedArray(targetCols * targetRows * 4);
  const rawRgbGrid: Array<Array<[number, number, number] | null>> = [];
  const validRgbSamples: Array<[number, number, number]> = [];

  for (let tr = 0; tr < targetRows; tr++) {
    const rowArr: Array<[number, number, number] | null> = [];
    for (let tc = 0; tc < targetCols; tc++) {
      if (sampleWidth <= 0 || sampleHeight <= 0) {
        rowArr.push(null);
        continue;
      }

      const x0 = Math.floor((tc * sampleWidth) / targetCols);
      const x1 = Math.max(x0 + 1, Math.floor(((tc + 1) * sampleWidth) / targetCols));
      const y0 = Math.floor((tr * sampleHeight) / targetRows);
      const y1 = Math.max(y0 + 1, Math.floor(((tr + 1) * sampleHeight) / targetRows));

      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumA = 0;
      let count = 0;

      for (let py = y0; py < Math.min(sampleHeight, y1); py++) {
        for (let px = x0; px < Math.min(sampleWidth, x1); px++) {
          const idx = (py * sampleWidth + px) * 4;
          const a = rgba[idx + 3] ?? 255;
          sumR += (rgba[idx] ?? 0) * (a / 255);
          sumG += (rgba[idx + 1] ?? 0) * (a / 255);
          sumB += (rgba[idx + 2] ?? 0) * (a / 255);
          sumA += a;
          count += 1;
        }
      }

      const avgA = count > 0 ? sumA / count : 0;
      if (avgA < 64) {
        rowArr.push(null);
        continue;
      }

      const alphaNorm = avgA / 255;
      const r = Math.min(255, Math.round(sumR / count / alphaNorm));
      const g = Math.min(255, Math.round(sumG / count / alphaNorm));
      const b = Math.min(255, Math.round(sumB / count / alphaNorm));

      if (ignoreLightBackground && r >= 238 && g >= 238 && b >= 238) {
        rowArr.push(null);
        continue;
      }

      rowArr.push([r, g, b]);
      validRgbSamples.push([r, g, b]);
    }
    rawRgbGrid.push(rowArr);
  }

  const autoPalette =
    paletteMode === 'auto12'
      ? extractDominantPalette(validRgbSamples, 12)
      : paletteMode === 'curated'
      ? CURATED_BEAD_PALETTE
      : [];

  const hexGrid: Array<Array<string | null>> = [];
  const paletteSet = new Set<string>();

  for (let tr = 0; tr < targetRows; tr++) {
    const hexRow: Array<string | null> = [];
    for (let tc = 0; tc < targetCols; tc++) {
      const rgb = rawRgbGrid[tr][tc];
      const outIdx = (tr * targetCols + tc) * 4;
      if (!rgb) {
        hexRow.push(null);
        pixelData[outIdx] = 0;
        pixelData[outIdx + 1] = 0;
        pixelData[outIdx + 2] = 0;
        pixelData[outIdx + 3] = 0;
        continue;
      }

      const hex =
        paletteMode === 'exact'
          ? rgbToHex(rgb[0], rgb[1], rgb[2])
          : findNearestColorInPalette(rgb[0], rgb[1], rgb[2], autoPalette);
      const [fr, fg, fb] = parseHexToRgb(hex);

      pixelData[outIdx] = fr;
      pixelData[outIdx + 1] = fg;
      pixelData[outIdx + 2] = fb;
      pixelData[outIdx + 3] = 255;

      hexRow.push(hex);
      paletteSet.add(hex);
    }
    hexGrid.push(hexRow);
  }

  return {
    cols: targetCols,
    rows: targetRows,
    pixelData,
    hexGrid,
    paletteUsed: Array.from(paletteSet),
  };
}

export interface PixelizedCellPreview {
  col: number;
  row: number;
  color: string | null;
  activeInMask: boolean;
  occupiedExisting: boolean;
  willPlace: boolean;
}

export interface PixelizeParams extends PixelizeMatrixOptions {
  offsetCol: number;
  offsetRow: number;
  gridCols: number;
  gridRows: number;
  maskKey: PatronMaskKey;
  beadShape: ShapeKind;
  conflictMode: PixelConflictMode;
  existingItems: BeadItem[];
}

export interface PixelizeResult {
  matrix: PixelizedImageMatrix;
  previewCells: PixelizedCellPreview[];
  itemsToAdd: BeadItem[];
  idsToRemove: string[];
  uniqueColors: string[];
  skippedOccupied: number;
  skippedOutsideMask: number;
}

/**
 * Pixelizes an RGBA buffer and maps the resulting pixel mosaic onto
 * non-overlapping bead items inside the active object patron mask.
 */
export function computePixelizedGridFromRgba(
  params: PixelizeParams
): PixelizeResult {
  const {
    offsetCol,
    offsetRow,
    gridCols,
    gridRows,
    maskKey,
    beadShape,
    conflictMode,
    existingItems,
  } = params;

  const matrix = pixelizeRgbaBuffer(params);
  const previewCells: PixelizedCellPreview[] = [];
  const itemsToAdd: BeadItem[] = [];
  const idsToRemoveSet = new Set<string>();
  const colorCounts = new Map<string, number>();
  let skippedOccupied = 0;
  let skippedOutsideMask = 0;

  for (let tr = 0; tr < matrix.rows; tr++) {
    for (let tc = 0; tc < matrix.cols; tc++) {
      const hex = matrix.hexGrid[tr][tc];
      if (!hex) continue;

      const gridCol = offsetCol + tc;
      const gridRow = offsetRow + tr;
      if (gridCol < 1 || gridCol > gridCols || gridRow < 1 || gridRow > gridRows) {
        continue;
      }

      const activeInMask = isPatronCellActive(
        maskKey,
        gridCol,
        gridRow,
        gridCols,
        gridRows
      );

      if (!activeInMask) {
        skippedOutsideMask += 1;
        previewCells.push({
          col: gridCol,
          row: gridRow,
          color: hex,
          activeInMask: false,
          occupiedExisting: false,
          willPlace: false,
        });
        continue;
      }

      const existing = findItemAtCell(existingItems, gridCol, gridRow);
      const occupiedExisting = Boolean(existing);

      if (occupiedExisting && conflictMode === 'empty_only') {
        skippedOccupied += 1;
        previewCells.push({
          col: gridCol,
          row: gridRow,
          color: hex,
          activeInMask: true,
          occupiedExisting: true,
          willPlace: false,
        });
        continue;
      }

      if (existing && conflictMode === 'replace') {
        idsToRemoveSet.add(existing.id);
      }

      colorCounts.set(hex, (colorCounts.get(hex) ?? 0) + 1);
      itemsToAdd.push(createBeadItem(beadShape, hex, gridCol, gridRow));
      previewCells.push({
        col: gridCol,
        row: gridRow,
        color: hex,
        activeInMask: true,
        occupiedExisting,
        willPlace: true,
      });
    }
  }

  return {
    matrix,
    previewCells,
    itemsToAdd,
    idsToRemove: Array.from(idsToRemoveSet),
    uniqueColors: extractDistinctDisplayColors(colorCounts),
    skippedOccupied,
    skippedOutsideMask,
  };
}

/**
 * Parses intrinsic width/height from an SVG data URL (checking explicit
 * width/height attributes first, then falling back to viewBox).
 */
export function parseSvgIntrinsicDimensions(
  dataUrl: string
): { width: number; height: number } | null {
  if (!dataUrl || !dataUrl.toLowerCase().startsWith('data:image/svg+xml')) {
    return null;
  }

  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return null;

  const header = dataUrl.slice(0, commaIdx).toLowerCase();
  const payload = dataUrl.slice(commaIdx + 1);
  let svgText = '';

  try {
    if (header.includes(';base64')) {
      svgText =
        typeof atob === 'function'
          ? atob(payload)
          : Buffer.from(payload, 'base64').toString('utf-8');
    } else {
      svgText = decodeURIComponent(payload);
    }
  } catch {
    svgText = payload;
  }

  const svgTagMatch = svgText.match(/<svg\b[^>]*>/i);
  if (!svgTagMatch) return null;
  const tag = svgTagMatch[0];

  const parseNumericAttr = (attrName: string): number | null => {
    const re = new RegExp(`\\b${attrName}\\s*=\\s*["']([^"']+)["']`, 'i');
    const m = tag.match(re);
    if (!m) return null;
    const raw = m[1].trim();
    if (raw.endsWith('%')) return null;
    const val = parseFloat(raw);
    return Number.isFinite(val) && val > 0 ? val : null;
  };

  const attrW = parseNumericAttr('width');
  const attrH = parseNumericAttr('height');
  if (attrW && attrH) {
    return { width: attrW, height: attrH };
  }

  const viewBoxMatch = tag.match(/\bviewBox\s*=\s*["']([^"']+)["']/i);
  if (viewBoxMatch) {
    const parts = viewBoxMatch[1]
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (
      parts.length === 4 &&
      parts.every((n) => Number.isFinite(n)) &&
      parts[2] > 0 &&
      parts[3] > 0
    ) {
      return { width: parts[2], height: parts[3] };
    }
  }

  return null;
}

/**
 * Browser-only helper: rasterizes a loaded HTMLImageElement (including SVGs
 * without explicit pixel width/height) onto a clean bitmap HTMLCanvasElement
 * using 5-arg drawImage so subsequent 9-arg crop draws are 100% deterministic.
 */
export function rasterizeImageToCanvas(
  img: HTMLImageElement,
  dataUrl?: string
): { canvas: HTMLCanvasElement; width: number; height: number } {
  const svgDims = dataUrl ? parseSvgIntrinsicDimensions(dataUrl) : null;
  const isSvg = Boolean(
    dataUrl && dataUrl.toLowerCase().startsWith('data:image/svg+xml')
  );

  const intrinsicW = Math.max(
    1,
    svgDims?.width ?? (img.naturalWidth || img.width || 400)
  );
  const intrinsicH = Math.max(
    1,
    svgDims?.height ?? (img.naturalHeight || img.height || 400)
  );

  const maxRaw = Math.max(intrinsicW, intrinsicH);
  let scale = 1;
  if (isSvg && maxRaw < 600) {
    scale = 600 / maxRaw;
  } else if (maxRaw > 1600) {
    scale = 1600 / maxRaw;
  }

  const rasterW = Math.max(1, Math.round(intrinsicW * scale));
  const rasterH = Math.max(1, Math.round(intrinsicH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = rasterW;
  canvas.height = rasterH;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, rasterW, rasterH);
    ctx.drawImage(img, 0, 0, rasterW, rasterH);
  }

  return {
    canvas,
    width: Math.round(intrinsicW),
    height: Math.round(intrinsicH),
  };
}

/**
 * Browser-only helper: renders the cropped portion of a raster canvas or image
 * with color adjustments onto an offscreen canvas and extracts RGBA samples.
 */
export function sampleCroppedImageRgba(
  source: HTMLCanvasElement | HTMLImageElement,
  crop: CropRect,
  targetCols: number,
  targetRows: number,
  adjustments: ImageColorAdjustments
): { rgba: Uint8ClampedArray; sampleWidth: number; sampleHeight: number } {
  const subSampleFactor = 4;
  const sampleWidth = Math.max(1, targetCols * subSampleFactor);
  const sampleHeight = Math.max(1, targetRows * subSampleFactor);

  const canvas = document.createElement('canvas');
  canvas.width = sampleWidth;
  canvas.height = sampleHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      rgba: new Uint8ClampedArray(sampleWidth * sampleHeight * 4),
      sampleWidth,
      sampleHeight,
    };
  }

  const natW = Math.max(
    1,
    'naturalWidth' in source
      ? source.naturalWidth || source.width || 100
      : source.width || 100
  );
  const natH = Math.max(
    1,
    'naturalHeight' in source
      ? source.naturalHeight || source.height || 100
      : source.height || 100
  );
  const sx = crop.x * natW;
  const sy = crop.y * natH;
  const sw = Math.max(1, crop.width * natW);
  const sh = Math.max(1, crop.height * natH);

  ctx.clearRect(0, 0, sampleWidth, sampleHeight);
  ctx.filter = buildColorFilterString(adjustments);
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, sampleWidth, sampleHeight);

  const data = ctx.getImageData(0, 0, sampleWidth, sampleHeight);
  return {
    rgba: data.data,
    sampleWidth,
    sampleHeight,
  };
}

/**
 * Renders the pixelized `cols × rows` matrix onto a visible preview <canvas>
 * using crisp nearest-neighbor pixel blocks (`imageSmoothingEnabled = false`).
 */
export function drawPixelizedMatrixToCanvas(
  canvas: HTMLCanvasElement,
  matrix: PixelizedImageMatrix,
  showPixelGrid = true
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Subtle checkerboard backdrop for transparent/ignored pixels
  const checker = 12;
  for (let y = 0; y < h; y += checker) {
    for (let x = 0; x < w; x += checker) {
      ctx.fillStyle =
        ((Math.floor(x / checker) + Math.floor(y / checker)) % 2 === 0)
          ? '#F8FAFC'
          : '#E2E8F0';
      ctx.fillRect(x, y, checker, checker);
    }
  }

  // Paint exact pixelized ImageData upscaled sharply
  const tinyCanvas = document.createElement('canvas');
  tinyCanvas.width = matrix.cols;
  tinyCanvas.height = matrix.rows;
  const tinyCtx = tinyCanvas.getContext('2d');
  if (tinyCtx) {
    const imgData = new ImageData(
      new Uint8ClampedArray(matrix.pixelData),
      matrix.cols,
      matrix.rows
    );
    tinyCtx.putImageData(imgData, 0, 0);

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tinyCanvas, 0, 0, w, h);
  }

  if (showPixelGrid) {
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)';
    ctx.lineWidth = 1;
    const cellW = w / Math.max(1, matrix.cols);
    const cellH = h / Math.max(1, matrix.rows);
    for (let c = 1; c < matrix.cols; c++) {
      const px = Math.round(c * cellW) + 0.5;
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
      ctx.stroke();
    }
    for (let r = 1; r < matrix.rows; r++) {
      const py = Math.round(r * cellH) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
      ctx.stroke();
    }
  }
}
