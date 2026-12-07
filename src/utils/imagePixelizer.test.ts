import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampCropRect,
  computePixelizedGridFromRgba,
  extractDistinctDisplayColors,
  extractDominantPalette,
  findNearestColorInPalette,
  fitCropToAspectRatio,
  parseSvgIntrinsicDimensions,
  pixelizeRgbaBuffer,
} from './imagePixelizer.ts';
import { createBeadItem } from './patternEngine.ts';

test('clampCropRect keeps normalized crop bounds within [0..1] and respects minimum size', () => {
  const clamped = clampCropRect({ x: -0.2, y: 0.8, width: 0.5, height: 0.5 });
  assert.equal(clamped.x, 0);
  assert.equal(clamped.y, 0.5);
  assert.equal(clamped.width, 0.5);
  assert.equal(clamped.height, 0.5);

  const tiny = clampCropRect({ x: 0.4, y: 0.4, width: 0.01, height: 0.01 }, 0.1);
  assert.equal(tiny.width, 0.1);
  assert.equal(tiny.height, 0.1);
});

test('fitCropToAspectRatio produces square visual crop on rectangular images', () => {
  const fitted = fitCropToAspectRatio(
    { x: 0.1, y: 0.1, width: 0.8, height: 0.8 },
    1, // 1:1 visual aspect
    2  // 2:1 natural image
  );
  const visualAspect = (fitted.width * 2) / fitted.height;
  assert.ok(Math.abs(visualAspect - 1) < 0.01);
});

test('findNearestColorInPalette maps vivid blue RGB to a curated blue bead hex', () => {
  const hex = findNearestColorInPalette(30, 90, 230);
  assert.ok(hex === '#2563EB' || hex === '#1E3A8A');
});

test('extractDominantPalette reduces distinct colors cleanly to maxColors', () => {
  const samples: Array<[number, number, number]> = [];
  for (let i = 0; i < 30; i++) {
    samples.push([220 - i * 2, 20 + i, 20]);
    samples.push([20, 180 - i * 2, 40 + i]);
    samples.push([30 + i, 50, 210 - i]);
  }
  const palette = extractDominantPalette(samples, 6);
  assert.ok(palette.length >= 3 && palette.length <= 6);
});

test('pixelizeRgbaBuffer produces exact cols*rows pixel buffer and hex matrix', () => {
  const rgba = new Uint8ClampedArray([
    200, 30, 30, 255,   30, 180, 50, 255,
    40, 80, 210, 255,   240, 200, 20, 255,
  ]);
  const matrix = pixelizeRgbaBuffer({
    rgba,
    sampleWidth: 2,
    sampleHeight: 2,
    targetCols: 2,
    targetRows: 2,
    paletteMode: 'exact',
    ignoreLightBackground: false,
  });

  assert.equal(matrix.cols, 2);
  assert.equal(matrix.rows, 2);
  assert.equal(matrix.pixelData.length, 16);
  assert.equal(matrix.hexGrid[0][0], '#C81E1E');
  assert.equal(matrix.hexGrid[1][1], '#F0C814');
});

test('computePixelizedGridFromRgba respects object mask and strict no-overlap in empty_only mode', () => {
  const rgba = new Uint8ClampedArray([
    250, 250, 250, 255,  185, 28, 28, 255,
    30, 58, 138, 255,    21, 128, 61, 255,
  ]);
  const existing = [createBeadItem('circle', '#D97706', 2, 1)];

  const res = computePixelizedGridFromRgba({
    rgba,
    sampleWidth: 2,
    sampleHeight: 2,
    targetCols: 2,
    targetRows: 2,
    offsetCol: 1,
    offsetRow: 1,
    gridCols: 4,
    gridRows: 4,
    maskKey: 'libre',
    beadShape: 'square',
    paletteMode: 'curated',
    ignoreLightBackground: true,
    conflictMode: 'empty_only',
    existingItems: existing,
  });

  assert.equal(res.skippedOccupied, 1);
  assert.equal(res.itemsToAdd.length, 2);
  assert.equal(res.idsToRemove.length, 0);
  assert.ok(res.itemsToAdd.every((b) => !(b.col === 2 && b.row === 1)));
});

test('computePixelizedGridFromRgba skips cells outside active object mask (sac)', () => {
  const total = 12 * 12;
  const rgba = new Uint8ClampedArray(total * 4);
  for (let i = 0; i < total; i++) {
    rgba[i * 4] = 185;
    rgba[i * 4 + 1] = 28;
    rgba[i * 4 + 2] = 28;
    rgba[i * 4 + 3] = 255;
  }

  const res = computePixelizedGridFromRgba({
    rgba,
    sampleWidth: 12,
    sampleHeight: 12,
    targetCols: 12,
    targetRows: 12,
    offsetCol: 1,
    offsetRow: 1,
    gridCols: 12,
    gridRows: 12,
    maskKey: 'sac',
    beadShape: 'circle',
    paletteMode: 'curated',
    ignoreLightBackground: false,
    conflictMode: 'empty_only',
    existingItems: [],
  });

  assert.equal(res.itemsToAdd.length, 102);
  assert.equal(res.skippedOutsideMask, 42);
});

test('parseSvgIntrinsicDimensions reads viewBox when width/height are omitted and respects explicit pixel attrs', () => {
  const viewBoxOnlySvg =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#2563EB"/></svg>'
    );
  assert.deepEqual(parseSvgIntrinsicDimensions(viewBoxOnlySvg), {
    width: 120,
    height: 120,
  });

  const explicitBase64Svg =
    'data:image/svg+xml;base64,' +
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160" viewBox="0 0 120 80"></svg>',
      'utf-8'
    ).toString('base64');
  assert.deepEqual(parseSvgIntrinsicDimensions(explicitBase64Svg), {
    width: 240,
    height: 160,
  });
});

test('computePixelizedGridFromRgba scales cleanly to custom finer grid sizes like 32x32', () => {
  const total = 32 * 32;
  const rgba = new Uint8ClampedArray(total * 4);
  for (let i = 0; i < total; i++) {
    rgba[i * 4] = 37;
    rgba[i * 4 + 1] = 99;
    rgba[i * 4 + 2] = 235;
    rgba[i * 4 + 3] = 255;
  }

  const res = computePixelizedGridFromRgba({
    rgba,
    sampleWidth: 32,
    sampleHeight: 32,
    targetCols: 32,
    targetRows: 32,
    offsetCol: 1,
    offsetRow: 1,
    gridCols: 32,
    gridRows: 32,
    maskKey: 'coeur',
    beadShape: 'circle',
    paletteMode: 'exact',
    ignoreLightBackground: false,
    conflictMode: 'empty_only',
    existingItems: [],
  });

  assert.equal(res.matrix.cols, 32);
  assert.equal(res.matrix.rows, 32);
  assert.ok(res.itemsToAdd.length > 500 && res.itemsToAdd.length < 1024);
  assert.ok(res.skippedOutsideMask > 200);
});

test('extractDistinctDisplayColors collapses near-identical anti-aliased shades into dominant distinct colors', () => {
  const counts = new Map<string, number>([
    ['#FFFFFF', 120],
    ['#FEFEFE', 14],
    ['#F9FAFB', 9],
    ['#1E3A8A', 85],
    ['#1E3B8B', 11],
    ['#203C8D', 6],
    ['#DC2626', 40],
  ]);

  const distinct = extractDistinctDisplayColors(counts);
  assert.deepEqual(distinct, ['#FFFFFF', '#1E3A8A', '#DC2626']);
});


