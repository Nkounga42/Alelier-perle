import { jsPDF } from 'jspdf';
import { ExportOptions, PatronTemplate, ProjectState } from '../types/studio';
import {
  buildColorFilterString,
  getExportDimensions,
  getExportQualityValue,
  getShapeSvgPath,
  isPatronCellActive,
} from './patternEngine';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Impossible de charger une image pour l’export.'));
    img.src = src;
  });
}

export async function renderProjectToCanvas(
  state: ProjectState,
  template: PatronTemplate,
  targetWidth: number,
  targetHeight: number,
  includeGuides: boolean,
  opaqueBackdrop: boolean
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexte graphique 2D indisponible.');
  }

  if (opaqueBackdrop) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
  }

  const virtualW = Math.max(1, state.gridCols) * 100;
  const virtualH = Math.max(1, state.gridRows) * 100;
  const scale = Math.min(targetWidth / virtualW, targetHeight / virtualH);
  const drawW = virtualW * scale;
  const drawH = virtualH * scale;
  const offsetX = (targetWidth - drawW) / 2;
  const offsetY = (targetHeight - drawH) / 2;

  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);

  // Draw object silhouette cells (active vs inactive)
  for (let r = 1; r <= state.gridRows; r++) {
    for (let c = 1; c <= state.gridCols; c++) {
      const x = (c - 1) * 100;
      const y = (r - 1) * 100;
      const active = isPatronCellActive(
        template.maskKey,
        c,
        r,
        state.gridCols,
        state.gridRows
      );

      if (active) {
        ctx.fillStyle = state.backgroundColor;
        ctx.fillRect(x, y, 100, 100);
        if (includeGuides) {
          ctx.strokeStyle = 'rgba(30, 64, 175, 0.22)';
          ctx.lineWidth = 2;
          ctx.strokeRect(x, y, 100, 100);
        }
      } else if (includeGuides) {
        ctx.fillStyle = '#F1F5F9';
        ctx.fillRect(x, y, 100, 100);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, y, 100, 100);
      }
    }
  }

  // Optional weaving threads connecting adjacent active cells
  if (includeGuides) {
    ctx.save();
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';

    for (let r = 1; r <= state.gridRows; r++) {
      for (let c = 1; c <= state.gridCols; c++) {
        if (!isPatronCellActive(template.maskKey, c, r, state.gridCols, state.gridRows)) {
          continue;
        }
        const cx = (c - 0.5) * 100;
        const cy = (r - 0.5) * 100;

        if (
          c < state.gridCols &&
          isPatronCellActive(template.maskKey, c + 1, r, state.gridCols, state.gridRows)
        ) {
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + 100, cy);
          ctx.stroke();
        }
        if (
          r < state.gridRows &&
          isPatronCellActive(template.maskKey, c, r + 1, state.gridCols, state.gridRows)
        ) {
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx, cy + 100);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  // Preload unique image sources
  const imageCache = new Map<string, HTMLImageElement>();
  for (const item of state.items) {
    if (item.kind === 'image' && item.imageSrc && !imageCache.has(item.imageSrc)) {
      try {
        const img = await loadImage(item.imageSrc);
        imageCache.set(item.imageSrc, img);
      } catch {
        // Ignore unreachable image
      }
    }
  }

  // Draw non-overlapping bead items
  for (const item of state.items) {
    const cx = (item.col - 1 + item.colSpan / 2) * 100;
    const cy = (item.row - 1 + item.rowSpan / 2) * 100;
    const boxW = item.colSpan * 100 * (item.cellScale / 100);
    const boxH = item.rowSpan * 100 * (item.cellScale / 100);

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, item.opacity / 100));
    ctx.translate(cx, cy);
    ctx.rotate((item.rotation * Math.PI) / 180);

    if (item.kind === 'shape' && item.shape) {
      const normalizedPath = new Path2D(getShapeSvgPath(item.shape, 100));
      const shapeScale = Math.min(boxW, boxH) / 100;
      ctx.save();
      ctx.scale(shapeScale, shapeScale);
      ctx.fillStyle = item.color;
      ctx.fill(normalizedPath);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
      ctx.lineWidth = 3;
      ctx.stroke(normalizedPath);

      if (item.shape === 'circle') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
        ctx.beginPath();
        ctx.arc(-16, -16, 11, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (item.kind === 'image' && item.imageSrc) {
      const img = imageCache.get(item.imageSrc);
      if (img) {
        const aspect =
          item.imageAspectRatio ||
          (img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 1);
        let drawImgW = boxW;
        let drawImgH = drawImgW / aspect;
        if (drawImgH > boxH) {
          drawImgH = boxH;
          drawImgW = drawImgH * aspect;
        }
        ctx.filter = buildColorFilterString(item.imageAdjustments);
        ctx.drawImage(img, -drawImgW / 2, -drawImgH / 2, drawImgW, drawImgH);
      }
    }

    ctx.restore();
  }

  ctx.restore();
  return canvas;
}

export async function exportProjectFile(
  state: ProjectState,
  template: PatronTemplate,
  options: ExportOptions
): Promise<void> {
  const dims = getExportDimensions(
    options.resolution,
    state.gridCols,
    state.gridRows
  );
  const qualityValue = getExportQualityValue(options.quality);
  const safeBaseName =
    (options.fileName.trim() || 'mon-patron-perlage')
      .replace(/[^a-zA-Z0-9-_àâäéèêëïîôöùûüç ]/g, '')
      .trim() || 'mon-patron-perlage';

  const opaqueBackdrop = options.format !== 'png';
  const canvas = await renderProjectToCanvas(
    state,
    template,
    dims.width,
    dims.height,
    options.includeGuides,
    opaqueBackdrop
  );

  if (options.format === 'png') {
    const dataUrl = canvas.toDataURL('image/png');
    triggerDownload(dataUrl, `${safeBaseName}.png`);
    return;
  }

  if (options.format === 'jpg') {
    const dataUrl = canvas.toDataURL('image/jpeg', qualityValue);
    triggerDownload(dataUrl, `${safeBaseName}.jpg`);
    return;
  }

  const isLandscape = dims.width > dims.height;
  const pdf = new jsPDF({
    orientation: isLandscape ? 'landscape' : 'portrait',
    unit: 'px',
    format: [dims.width, dims.height],
  });
  const imgData = canvas.toDataURL('image/jpeg', qualityValue);
  pdf.addImage(imgData, 'JPEG', 0, 0, dims.width, dims.height);
  pdf.save(`${safeBaseName}.pdf`);
}

function triggerDownload(url: string, filename: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
