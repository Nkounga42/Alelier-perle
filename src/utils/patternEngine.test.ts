import test from 'node:test';
import assert from 'node:assert/strict';
import {
  areAdjustmentsDefault,
  buildColorFilterString,
  buildDynamicThreadPlan,
  buildProjectCopyPayload,
  buildSeedProjects,
  canPlaceBeadItem,
  clampFloatingPalettePosition,
  createBeadItem,
  createHistory,
  decodeSharedProjectToken,
  DEFAULT_IMAGE_ADJUSTMENTS,
  deleteCustomPatternFromStorage,
  deleteProjectFromList,
  doGridRectsOverlap,
  duplicateProjectInList,
  encodeSharedProjectToken,
  fillEmptyCellsWithMotif,
  fillSelectedCellsWithBeads,
  filterProjectsByQuery,
  findFreeSlotForBlock,
  getCellsInSelectionRect,
  getExportDimensions,
  getExportQualityValue,
  getItemsInSelectedCells,
  getNextToolMode,
  getShapeSvgPath,
  INITIAL_PROJECT_STATE,
  isPatronCellActive,
  loadProjectsFromStorage,
  loadSavedPatterns,
  mergeCellSelections,
  moveSelectedItemsByDelta,
  paintBeadColorAtCell,
  PATRON_TEMPLATES,
  pushHistoryState,
  redoHistoryState,
  renameProjectInList,
  resolveToolShortcutFromKey,
  saveCustomPatternToStorage,
  SHAPE_CATALOG,
  summarizeBeadInventory,
  toggleCellInSelection,
  TOOL_SHORTCUTS,
  undoHistoryState,
  updateSelectedBeadItems,
  upsertProjectInList,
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

test('paintBeadColorAtCell recolors existing shape beads without adding to empty cells', () => {
  const b1 = createBeadItem('heart', '#1E3A8A', 3, 4);
  const resHit = paintBeadColorAtCell([b1], 3, 4, '#B91C1C');
  assert.equal(resHit.changed, true);
  assert.equal(resHit.items[0].color, '#B91C1C');
  assert.equal(resHit.items[0].shape, 'heart');

  const resEmpty = paintBeadColorAtCell([b1], 4, 4, '#B91C1C');
  assert.equal(resEmpty.changed, false);
  assert.equal(resEmpty.items.length, 1);
});

test('projects storage seeds initial projects and supports upsert, duplicate, and delete', () => {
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

  const seeded = loadProjectsFromStorage(mockStorage);
  assert.equal(seeded.length, 3);
  assert.ok(seeded.every((p) => p.state.items.length > 0));

  const duped = duplicateProjectInList(seeded, seeded[0].id);
  assert.equal(duped.length, 4);
  assert.ok(duped[0].name.includes('(copie)'));

  const updated = upsertProjectInList(duped, {
    ...seeded[1],
    name: 'Cœur modifié',
  });
  assert.equal(updated.length, 4);
  assert.equal(updated[0].name, 'Cœur modifié');

  const afterDel = deleteProjectFromList(updated, updated[0].id);
  assert.equal(afterDel.length, 3);
});

test('filterProjectsByQuery filters projects by accent-insensitive name, template, and dimensions', () => {
  const seeded = buildSeedProjects();

  assert.equal(filterProjectsByQuery(seeded, '').length, 3);
  assert.equal(filterProjectsByQuery(seeded, '   ').length, 3);

  // Accent-insensitive match on "Cœur"
  const coeurMatches = filterProjectsByQuery(seeded, 'coeur');
  assert.equal(coeurMatches.length, 1);
  assert.equal(coeurMatches[0].id, 'proj-seed-coeur');

  // Match on template / name keyword
  const bracMatches = filterProjectsByQuery(seeded, 'MANCHETTE');
  assert.equal(bracMatches.length, 1);
  assert.equal(bracMatches[0].id, 'proj-seed-bracelet');

  // Match on grid dimensions
  const dimMatches = filterProjectsByQuery(seeded, '12x12');
  assert.equal(dimMatches.length, 1);
  assert.equal(dimMatches[0].id, 'proj-seed-sac');

  // Non-matching query returns empty list
  assert.equal(filterProjectsByQuery(seeded, 'introuvable').length, 0);
});

test('renameProjectInList, copy payload, and share token round-trip cleanly', () => {
  const seeded = buildSeedProjects();
  const renamed = renameProjectInList(seeded, seeded[0].id, '  Sac royal  ');
  assert.equal(renamed[0].name, 'Sac royal');

  // Blank rename leaves list untouched
  const unchanged = renameProjectInList(renamed, renamed[0].id, '   ');
  assert.equal(unchanged[0].name, 'Sac royal');

  const payload = JSON.parse(buildProjectCopyPayload(renamed[0]));
  assert.equal(payload.name, 'Sac royal');
  assert.equal(payload.state.templateId, renamed[0].state.templateId);

  const token = encodeSharedProjectToken(renamed[0]);
  const decoded = decodeSharedProjectToken(token);
  assert.ok(decoded !== null);
  assert.equal(decoded.name, 'Sac royal');
  assert.equal(decoded.state.items.length, renamed[0].state.items.length);
  assert.equal(decodeSharedProjectToken('invalid-token!!!'), null);
});

test('PATRON_TEMPLATES lists Grille libre first', () => {
  assert.equal(PATRON_TEMPLATES[0].category, 'libre');
  assert.equal(PATRON_TEMPLATES[0].id, 'planche-libre');
});

test('clampFloatingPalettePosition keeps right-click palette inside viewport bounds', () => {
  assert.deepEqual(
    clampFloatingPalettePosition(320, 240, 256, 360, 1440, 900, 12),
    { x: 320, y: 240 }
  );

  // Near bottom-right corner clamps cleanly
  assert.deepEqual(
    clampFloatingPalettePosition(1420, 880, 256, 360, 1440, 900, 12),
    { x: 1440 - 256 - 12, y: 900 - 360 - 12 }
  );

  // Negative / near top-left clamps to padding
  assert.deepEqual(
    clampFloatingPalettePosition(-20, 2, 256, 360, 1440, 900, 12),
    { x: 12, y: 12 }
  );
});

test('resolveToolShortcutFromKey maps letter and digit shortcuts safely without modifiers', () => {
  assert.equal(TOOL_SHORTCUTS.draw, 'P');
  assert.equal(TOOL_SHORTCUTS.paint, 'B');
  assert.equal(TOOL_SHORTCUTS.select, 'S');
  assert.equal(TOOL_SHORTCUTS.erase, 'G');

  assert.equal(resolveToolShortcutFromKey('p'), 'draw');
  assert.equal(resolveToolShortcutFromKey('B'), 'paint');
  assert.equal(resolveToolShortcutFromKey('s'), 'select');
  assert.equal(resolveToolShortcutFromKey('G'), 'erase');

  assert.equal(resolveToolShortcutFromKey('1'), 'draw');
  assert.equal(resolveToolShortcutFromKey('2'), 'paint');
  assert.equal(resolveToolShortcutFromKey('3'), 'select');
  assert.equal(resolveToolShortcutFromKey('4'), 'erase');

  // Must ignore keys when Ctrl / Meta / Alt are held
  assert.equal(resolveToolShortcutFromKey('s', { ctrlKey: true }), null);
  assert.equal(resolveToolShortcutFromKey('p', { metaKey: true }), null);
  assert.equal(resolveToolShortcutFromKey('b', { altKey: true }), null);
  assert.equal(resolveToolShortcutFromKey('x'), null);
});

test('getNextToolMode cycles cleanly through Poser -> Peindre -> Sélection -> Gomme', () => {
  assert.equal(getNextToolMode('draw'), 'paint');
  assert.equal(getNextToolMode('paint'), 'select');
  assert.equal(getNextToolMode('select'), 'erase');
  assert.equal(getNextToolMode('erase'), 'draw');
});

test('buildDynamicThreadPlan dynamically connects placed beads and bridges clusters', () => {
  assert.equal(buildDynamicThreadPlan([]).guideSteps.length, 0);
  assert.equal(buildDynamicThreadPlan([]).startPoint, null);

  const single = [createBeadItem('circle', '#1E3A8A', 2, 2)];
  const singlePlan = buildDynamicThreadPlan(single);
  assert.ok(singlePlan.startPoint !== null);
  assert.equal(singlePlan.endPoint, null);
  assert.equal(singlePlan.structuralLinks.length, 0);

  // Adjacent L-shape: (2,2) -> (3,2) -> (3,3)
  const b1 = createBeadItem('circle', '#1E3A8A', 2, 2);
  const b2 = createBeadItem('circle', '#1E3A8A', 3, 2);
  const b3 = createBeadItem('circle', '#1E3A8A', 3, 3);
  const connectedPlan = buildDynamicThreadPlan([b1, b2, b3]);
  assert.equal(connectedPlan.structuralLinks.length, 2);
  assert.equal(connectedPlan.guideSteps.length, 2);
  assert.ok(connectedPlan.guideSteps.every((s) => s.kind === 'primary'));
  assert.equal(connectedPlan.startPoint?.itemId, b1.id);
  assert.equal(connectedPlan.endPoint?.itemId, b3.id);

  // Adding a separated cluster bridges dynamically without false orthogonal links
  const far = createBeadItem('diamond', '#D97706', 6, 5);
  const bridgedPlan = buildDynamicThreadPlan([b1, b2, b3, far]);
  assert.equal(bridgedPlan.structuralLinks.length, 2);
  assert.ok(bridgedPlan.guideSteps.some((s) => s.kind === 'bridge' && s.toId === far.id));
});


