import { jsPDF } from 'jspdf';
import { ExportOptions, PatronTemplate, ProjectState } from '../types/studio';
import {
  buildColorFilterString,
  buildDynamicThreadPlan,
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

  const threadPlan = includeGuides ? buildDynamicThreadPlan(state.items, 100) : null;

  // Optional weaving threads connecting adjacent placed beads (or active cells if empty)
  if (includeGuides && threadPlan) {
    ctx.save();
    if (state.items.length === 0) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.setLineDash([8, 8]);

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
    } else {
      ctx.lineCap = 'round';
      for (const seg of threadPlan.structuralLinks) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(2, 132, 199, 0.62)';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();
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

  // Dynamic directional thread guide overlay above beads
  if (includeGuides && threadPlan && state.items.length > 0) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const step of threadPlan.guideSteps) {
      const dx = step.x2 - step.x1;
      const dy = step.y2 - step.y1;
      const len = Math.hypot(dx, dy) || 1;
      const angle = Math.atan2(dy, dx);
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

      ctx.save();
      ctx.strokeStyle = strokeColor;
      ctx.globalAlpha = step.kind === 'bridge' ? 0.65 : 0.34;
      ctx.lineWidth = step.kind === 'return' ? 3 : 3.5;
      if (step.kind === 'bridge') ctx.setLineDash([10, 7]);
      else if (step.kind === 'return') ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(sx1, sy1);
      ctx.lineTo(sx2, sy2);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(angle);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = strokeColor;
      ctx.beginPath();
      ctx.moveTo(-3.5, -4.2);
      ctx.lineTo(4.5, 0);
      ctx.lineTo(-3.5, 4.2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    if (threadPlan.startPoint) {
      ctx.save();
      ctx.translate(threadPlan.startPoint.x, threadPlan.startPoint.y);
      ctx.fillStyle = '#16A34A';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(-26, -26, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-26, -26, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (
      threadPlan.endPoint &&
      threadPlan.endPoint.itemId !== threadPlan.startPoint?.itemId
    ) {
      ctx.save();
      ctx.translate(threadPlan.endPoint.x, threadPlan.endPoint.y);
      ctx.fillStyle = '#D97706';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(26, 26, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(22.8, 22.8, 6.4, 6.4);
      ctx.restore();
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
