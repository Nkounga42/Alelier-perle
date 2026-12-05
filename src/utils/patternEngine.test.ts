import test from 'node:test';
import assert from 'node:assert/strict';
import {
  areAdjustmentsDefault,
  buildColorFilterString,
  canPlaceBeadItem,
  createBeadItem,
  createHistory,
  DEFAULT_IMAGE_ADJUSTMENTS,
  deleteCustomPatternFromStorage,
  doGridRectsOverlap,
  fillEmptyCellsWithMotif,
  fillSelectedCellsWithBeads,
  findFreeSlotForBlock,
  getCellsInSelectionRect,
  getExportDimensions,
  getExportQualityValue,
  getItemsInSelectedCells,
  getShapeSvgPath,
  INITIAL_PROJECT_STATE,
  isPatronCellActive,
  loadSavedPatterns,
  mergeCellSelections,
  moveSelectedItemsByDelta,
  pushHistoryState,
  redoHistoryState,
  saveCustomPatternToStorage,
  SHAPE_CATALOG,
  summarizeBeadInventory,
  toggleCellInSelection,
  undoHistoryState,
  updateSelectedBeadItems,
} from './patternEngine';

test('isPatronCellActive carves distinct object shapes such as sac and coeur', () => {
  // Sac: top corner (1,1) is outside handle, strap at (4,1) is active, middle bag body (6,7) is active
  assert.equal(isPatronCellActive('sac', 1, 1, 12, 12), false);
  assert.equal(isPatronCellActive('sac', 4, 1, 12, 12), true);
  assert.equal(isPatronCellActive('sac', 6, 7, 12, 12), true);

  // Coeur: center (6,5) is active, top corner (1,1) is inactive
  assert.equal(isPatronCellActive('coeur', 1, 1, 11, 10), false);
  assert.equal(isPatronCellActive('coeur', 6, 5, 11, 10), true);
});

test('canPlaceBeadItem strictly blocks overlapping placements and inactive cells', () => {
  const beadA = createBeadItem('circle', '#1E3A8A', 5, 6);
  const items = [beadA];

  // Same cell -> overlap rejected
  const sameCell = canPlaceBeadItem(
    items,
    { col: 5, row: 6, colSpan: 1, rowSpan: 1 },
    'libre',
    10,
    10
  );
  assert.equal(sameCell.ok, false);
  assert.equal(sameCell.reason, 'overlap');

  // Multi-cell block intersecting (5,6) -> overlap rejected
  const blockOverlap = canPlaceBeadItem(
    items,
    { col: 4, row: 5, colSpan: 2, rowSpan: 2 },
    'libre',
    10,
    10
  );
  assert.equal(blockOverlap.ok, false);
  assert.equal(blockOverlap.reason, 'overlap');

  // Adjacent free cell -> allowed
  const freeCell = canPlaceBeadItem(
    items,
    { col: 6, row: 6, colSpan: 1, rowSpan: 1 },
    'libre',
    10,
    10
  );
  assert.equal(freeCell.ok, true);

  // Moving beadA itself while ignoring its own ID -> allowed
  const moveSelf = canPlaceBeadItem(
    items,
    { col: 5, row: 6, colSpan: 1, rowSpan: 1 },
    'libre',
    10,
    10,
    beadA.id
  );
  assert.equal(moveSelf.ok, true);

  // Inactive cell on coeur -> rejected
  const inactiveCheck = canPlaceBeadItem(
    [],
    { col: 1, row: 1, colSpan: 1, rowSpan: 1 },
    'coeur',
    11,
    10
  );
  assert.equal(inactiveCheck.ok, false);
  assert.equal(inactiveCheck.reason, 'inactive_cell');
});

test('fillEmptyCellsWithMotif fills only empty active cells without ever overlapping', () => {
  const existing = [createBeadItem('diamond', '#D97706', 5, 5)];
  const { items, addedCount } = fillEmptyCellsWithMotif(
    existing,
    'libre',
    6,
    6,
    'brick',
    'circle',
    '#1E3A8A'
  );
  assert.ok(addedCount > 0);
  // Verify zero pairwise overlaps across all resulting items
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      assert.equal(doGridRectsOverlap(items[i], items[j]), false);
    }
  }
  // Original bead at (5,5) preserved untouched
  const at55 = items.filter((it) => it.col === 5 && it.row === 5);
  assert.equal(at55.length, 1);
  assert.equal(at55[0].shape, 'diamond');
});

test('findFreeSlotForBlock finds non-overlapping space for imported images', () => {
  const occupied = [createBeadItem('circle', '#1E3A8A', 5, 5)];
  const slot = findFreeSlotForBlock(occupied, 3, 3, 'libre', 10, 10);
  assert.ok(slot !== null);
  assert.equal(doGridRectsOverlap(slot, occupied[0]), false);
});

test('summarizeBeadInventory counts beads grouped by shape and color', () => {
  const items = [
    createBeadItem('circle', '#1E3A8A', 1, 1),
    createBeadItem('circle', '#1E3A8A', 2, 1),
    createBeadItem('diamond', '#D97706', 3, 1),
  ];
  const summary = summarizeBeadInventory(items);
  assert.equal(summary.length, 2);
  assert.equal(summary[0].count, 2);
  assert.equal(summary[1].count, 1);
});

test('buildColorFilterString formats adjustments and detects defaults', () => {
  assert.equal(areAdjustmentsDefault(DEFAULT_IMAGE_ADJUSTMENTS), true);
  assert.equal(
    buildColorFilterString(DEFAULT_IMAGE_ADJUSTMENTS),
    'brightness(100%) contrast(100%) saturate(100%) hue-rotate(0deg)'
  );
  const modified = { brightness: 120, contrast: 90, saturation: 140, hue: -30 };
  assert.equal(areAdjustmentsDefault(modified), false);
  assert.equal(
    buildColorFilterString(modified),
    'brightness(120%) contrast(90%) saturate(140%) hue-rotate(-30deg)'
  );
});

test('getShapeSvgPath produces valid SVG path data for every catalog shape', () => {
  for (const def of SHAPE_CATALOG) {
    const d = getShapeSvgPath(def.id, 80);
    assert.ok(d.startsWith('M '), `Expected path for ${def.id} to start with M`);
    assert.ok(d.endsWith('Z'), `Expected path for ${def.id} to close with Z`);
  }
});

test('history stack supports push, undo, redo, and clears future on new push', () => {
  let h = createHistory(1);
  h = pushHistoryState(h, 2);
  h = pushHistoryState(h, 3);
  assert.equal(h.present, 3);

  h = undoHistoryState(h);
  assert.equal(h.present, 2);
  h = redoHistoryState(h);
  assert.equal(h.present, 3);

  h = pushHistoryState(h, 99);
  assert.equal(h.present, 99);
  assert.equal(h.future.length, 0);
});

test('getExportDimensions and quality presets compute exact pixel bounds', () => {
  const hd = getExportDimensions('hd', 14, 6);
  assert.equal(hd.width, 2000);
  assert.equal(hd.height, Math.round(2000 * (6 / 14)));

  const a4 = getExportDimensions('a4', 12, 12);
  assert.equal(a4.width, 2480);
  assert.equal(a4.height, 3508);

  assert.equal(getExportQualityValue('max'), 1.0);
});

test('custom pattern storage saves, loads, and deletes cleanly', () => {
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
    removeItem: (k: string) => {
      mem.delete(k);
    },
    clear: () => mem.clear(),
    key: () => null,
    length: 0,
  } as unknown as Storage;

  assert.equal(loadSavedPatterns(mockStorage).length, 0);
  const afterSave = saveCustomPatternToStorage('Sac bleu nuit', INITIAL_PROJECT_STATE, mockStorage);
  assert.equal(afterSave.length, 1);
  assert.equal(afterSave[0].name, 'Sac bleu nuit');

  const loaded = loadSavedPatterns(mockStorage);
  assert.equal(loaded.length, 1);

  const afterDelete = deleteCustomPatternFromStorage(loaded[0].id, mockStorage);
  assert.equal(afterDelete.length, 0);
});

test('multi-cell selection collects active cells, toggles, merges, and resolves items', () => {
  const rectCells = getCellsInSelectionRect(
    { col: 1, row: 1 },
    { col: 4, row: 2 },
    'sac',
    12,
    12
  );
  // On sac 12x12, col 1..3 row 1..2 are inactive, col 4 row 1 & 2 are active
  assert.deepEqual(rectCells, [
    { col: 4, row: 1 },
    { col: 4, row: 2 },
  ]);

  let sel = toggleCellInSelection([], { col: 5, row: 5 });
  sel = toggleCellInSelection(sel, { col: 6, row: 5 });
  assert.equal(sel.length, 2);
  sel = toggleCellInSelection(sel, { col: 5, row: 5 });
  assert.deepEqual(sel, [{ col: 6, row: 5 }]);

  const merged = mergeCellSelections(sel, [
    { col: 6, row: 5 },
    { col: 7, row: 5 },
  ]);
  assert.equal(merged.length, 2);

  const b1 = createBeadItem('circle', '#1E3A8A', 6, 5);
  const b2 = createBeadItem('diamond', '#D97706', 8, 5);
  const hitItems = getItemsInSelectedCells([b1, b2], merged);
  assert.deepEqual(
    hitItems.map((i) => i.id),
    [b1.id]
  );
});

test('moveSelectedItemsByDelta moves adjacent group rigidly and blocks non-selected overlap', () => {
  const b1 = createBeadItem('circle', '#1E3A8A', 4, 5);
  const b2 = createBeadItem('circle', '#1E3A8A', 5, 5);
  const obstacle = createBeadItem('square', '#B91C1C', 7, 5);
  const items = [b1, b2, obstacle];

  // Shift b1 & b2 right by 1 -> b1 moves into b2's old cell (5,5), b2 moves to (6,5)
  const validMove = moveSelectedItemsByDelta(
    items,
    [b1.id, b2.id],
    1,
    0,
    'libre',
    10,
    10
  );
  assert.equal(validMove.ok, true);
  assert.equal(validMove.items.find((i) => i.id === b1.id)?.col, 5);
  assert.equal(validMove.items.find((i) => i.id === b2.id)?.col, 6);

  // Shift right by 2 -> b2 collides with obstacle at (7,5)
  const blockedMove = moveSelectedItemsByDelta(
    items,
    [b1.id, b2.id],
    2,
    0,
    'libre',
    10,
    10
  );
  assert.equal(blockedMove.ok, false);
  assert.equal(blockedMove.reason, 'overlap');
});

test('fillSelectedCellsWithBeads and updateSelectedBeadItems respect strict no-overlap', () => {
  const existing = [createBeadItem('diamond', '#D97706', 5, 5)];
  const selection = [
    { col: 5, row: 5 },
    { col: 6, row: 5 },
    { col: 7, row: 5 },
  ];
  const { items, addedCount } = fillSelectedCellsWithBeads(
    existing,
    selection,
    'libre',
    10,
    10,
    'heart',
    '#B91C1C'
  );
  assert.equal(addedCount, 2);
  assert.equal(items.length, 3);
  assert.equal(items.find((i) => i.col === 5 && i.row === 5)?.shape, 'diamond');

  const updated = updateSelectedBeadItems(
    items,
    items.map((i) => i.id),
    { color: '#0F766E' }
  );
  assert.ok(updated.every((i) => i.color === '#0F766E'));
});
