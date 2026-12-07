/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { ExportModal } from './components/ExportModal';
import {
  ImageImportWizardModal,
  ImportedImageCandidate,
} from './components/ImageImportWizardModal';
import { InspectorPanel } from './components/InspectorPanel';
import { LeftLibraryPanel } from './components/LeftLibraryPanel';
import { ProjectsHomeView } from './components/ProjectsHomeView';
import { TemplateLibraryModal } from './components/TemplateLibraryModal';
import { TopToolbar } from './components/TopToolbar';
import { UnsavedChangesModal } from './components/UnsavedChangesModal';
import { WorkspaceCanvas } from './components/WorkspaceCanvas';
import {
  BeadItem,
  BeadToolMode,
  ExportOptions,
  GridCellCoord,
  MirrorDirection,
  ProjectState,
  SavedProjectEntry,
  ShapeKind,
  WeavingType,
} from './types/studio';
import { exportProjectFile } from './utils/canvasExporter';
import {
  buildMirroredItems,
  buildProjectCopyPayload,
  buildStarterSacBeads,
  canPlaceBeadItem,
  clampGridSize,
  createBeadItem,
  createHistory,
  CURATED_BEAD_PALETTE,
  decodeSharedProjectToken,
  deleteProjectFromList,
  duplicateProjectInList,
  fillSelectedCellsWithBeads,
  filterValidSelectedCells,
  findItemAtCell,
  getActivePatronCells,
  getItemsInSelectedCells,
  getCanvasColorHistory,
  getMirroredCell,
  getMirroredRect,
  getTemplateById,
  HistoryState,
  INITIAL_PROJECT_STATE,
  loadProjectsFromStorage,
  moveSelectedItemsByDelta,
  paintBeadColorAtCell,
  pushHistoryState,
  redoHistoryState,
  renameProjectInList,
  resolveToolShortcutFromKey,
  saveProjectsToStorage,
  toggleCellInSelection,
  undoHistoryState,
  updateSelectedBeadItems,
  upsertProjectInList,
} from './utils/patternEngine';

export default function App() {
  const [projects, setProjects] = useState<SavedProjectEntry[]>(() =>
    loadProjectsFromStorage()
  );
  const [screen, setScreen] = useState<'home' | 'editor'>(() => {
    if (
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('autostart') === '1'
    ) {
      return 'editor';
    }
    return 'home';
  });
  const [activeProjectId, setActiveProjectId] = useState<string>(
    () => projects[0]?.id ?? 'proj-seed-sac'
  );

  const [history, setHistory] = useState<HistoryState<ProjectState>>(() =>
    createHistory(projects[0]?.state ?? INITIAL_PROJECT_STATE)
  );
  const project = history.present;

  const liveProjectRef = useRef<ProjectState>(project);
  liveProjectRef.current = project;
  const committedSnapshotRef = useRef<ProjectState>(project);

  const [toolMode, setToolMode] = useState<BeadToolMode>('draw');
  const [activeShape, setActiveShape] = useState<ShapeKind>('circle');
  const [activeColor, setActiveColor] = useState<string>(CURATED_BEAD_PALETTE[0]);
  const [selectedCells, setSelectedCells] = useState<GridCellCoord[]>([]);
  const [zoom, setZoom] = useState<number>(100);
  const [isPanMode, setIsPanMode] = useState<boolean>(false);
  const MIN_ZOOM = 50;
  const MAX_ZOOM = 220;

  useEffect(() => {
    setIsPanMode(false);
  }, [toolMode]);

  const [draftProjectMeta, setDraftProjectMeta] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [savedSnapshot, setSavedSnapshot] = useState<ProjectState | null>(
    () => projects[0]?.state ?? INITIAL_PROJECT_STATE
  );

  const [isTemplatesOpen, setIsTemplatesOpen] = useState(false);
  const [selectedWeavingType, setSelectedWeavingType] = useState<WeavingType>('loom');
  const [newProjectGrid, setNewProjectGrid] = useState<{ cols: number; rows: number }>(
    () => {
      const tpl = getTemplateById('planche-libre');
      return { cols: tpl.defaultCols, rows: tpl.defaultRows };
    }
  );
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isUnsavedModalOpen, setIsUnsavedModalOpen] = useState(false);
  const [importQueue, setImportQueue] = useState<ImportedImageCandidate[]>([]);

  const [mobileRightOpen, setMobileRightOpen] = useState(false);
  const [mirrorEnabled, setMirrorEnabled] = useState(false);
  const [mirrorDirection, setMirrorDirection] = useState<MirrorDirection | null>(null);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeTemplate = getTemplateById(project.templateId);
  const activeProjectEntry = projects.find((p) => p.id === activeProjectId) ?? null;
  const activeProjectName =
    activeProjectEntry?.name ?? draftProjectMeta?.name ?? activeTemplate.name;
  const isProjectEmpty = project.items.length === 0;
  const hasUnsavedChanges = useMemo(() => {
    if (savedSnapshot === null) {
      return project.items.length > 0;
    }
    return JSON.stringify(project) !== JSON.stringify(savedSnapshot);
  }, [project, savedSnapshot]);

  const validSelectedCells = useMemo(
    () =>
      filterValidSelectedCells(
        selectedCells,
        activeTemplate.maskKey,
        project.gridCols,
        project.gridRows
      ),
    [selectedCells, activeTemplate.maskKey, project.gridCols, project.gridRows]
  );
  const selectedItems = useMemo(
    () => getItemsInSelectedCells(project.items, validSelectedCells),
    [project.items, validSelectedCells]
  );
  const beadColorHistory = useMemo(() => {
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

  const liveSelectedCellsRef = useRef<GridCellCoord[]>(validSelectedCells);
  liveSelectedCellsRef.current = validSelectedCells;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (screen !== 'editor' || !hasUnsavedChanges || isProjectEmpty) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [screen, hasUnsavedChanges, isProjectEmpty]);

  const activeCellCount = useMemo(
    () =>
      getActivePatronCells(
        activeTemplate.maskKey,
        project.gridCols,
        project.gridRows
      ).length,
    [activeTemplate.maskKey, project.gridCols, project.gridRows]
  );

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleHashShare = () => {
      const hash = window.location.hash;
      if (!hash.startsWith('#partage=')) return;
      const token = hash.slice('#partage='.length);
      const decoded = decodeSharedProjectToken(token);
      if (!decoded) return;

      const importedEntry: SavedProjectEntry = {
        id: `proj-shared-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: `${decoded.name} (partagé)`,
        updatedAt: new Date().toISOString(),
        state: decoded.state,
      };
      if (decoded.state.items.length > 0) {
        setProjects((prev) => {
          const nextList = upsertProjectInList(prev, importedEntry);
          saveProjectsToStorage(nextList);
          return nextList;
        });
        setDraftProjectMeta(null);
        setSavedSnapshot(importedEntry.state);
      } else {
        setDraftProjectMeta({ id: importedEntry.id, name: importedEntry.name });
        setSavedSnapshot(null);
      }
      committedSnapshotRef.current = importedEntry.state;
      liveProjectRef.current = importedEntry.state;
      setActiveProjectId(importedEntry.id);
      setHistory(createHistory(importedEntry.state));
      setSelectedCells([]);
      setIsUnsavedModalOpen(false);
      setScreen('editor');
      showToast(`Projet partagé « ${decoded.name} » ouvert.`);
      window.history.replaceState(
        null,
        '',
        window.location.pathname + window.location.search
      );
    };

    handleHashShare();
    window.addEventListener('hashchange', handleHashShare);
    return () => window.removeEventListener('hashchange', handleHashShare);
  }, [showToast]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const applyProjectChange = useCallback(
    (updater: (prev: ProjectState) => ProjectState, recordHistory = true) => {
      setHistory((prevHistory) => {
        const nextPresent = updater(prevHistory.present);
        if (recordHistory) {
          committedSnapshotRef.current = nextPresent;
          return pushHistoryState(prevHistory, nextPresent);
        }
        return {
          ...prevHistory,
          present: nextPresent,
        };
      });
    },
    []
  );

  const handleCommitHistory = useCallback(() => {
    setHistory((prevHistory) => {
      const before = committedSnapshotRef.current;
      const current = prevHistory.present;
      if (before === current) return prevHistory;
      committedSnapshotRef.current = current;
      const updatedPast = [...prevHistory.past, before];
      if (updatedPast.length > 40) updatedPast.shift();
      return {
        past: updatedPast,
        present: current,
        future: [],
      };
    });
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      const next = undoHistoryState(prev);
      committedSnapshotRef.current = next.present;
      return next;
    });
  }, []);

  const handleRedo = useCallback(() => {
    setHistory((prev) => {
      const next = redoHistoryState(prev);
      committedSnapshotRef.current = next.present;
      return next;
    });
  }, []);

  const handleSaveCurrentProject = useCallback((): boolean => {
    const current = liveProjectRef.current;
    if (current.items.length === 0) {
      showToast('Un projet vide ne peut pas être sauvegardé.');
      return false;
    }
    const projectName =
      activeProjectEntry?.name ?? draftProjectMeta?.name ?? activeTemplate.name;
    const updatedEntry: SavedProjectEntry = {
      id: activeProjectId,
      name: projectName,
      updatedAt: new Date().toISOString(),
      state: current,
    };
    setProjects((prev) => {
      const nextList = upsertProjectInList(prev, updatedEntry);
      saveProjectsToStorage(nextList);
      return nextList;
    });
    setDraftProjectMeta(null);
    setSavedSnapshot(current);
    showToast(`Projet « ${projectName} » sauvegardé.`);
    return true;
  }, [
    activeProjectEntry,
    draftProjectMeta,
    activeTemplate.name,
    activeProjectId,
    showToast,
  ]);

  const handleBackToProjectsRequest = useCallback(() => {
    if (hasUnsavedChanges) {
      setIsUnsavedModalOpen(true);
      return;
    }
    setSelectedCells([]);
    setDraftProjectMeta(null);
    setScreen('home');
  }, [hasUnsavedChanges]);

  // Keyboard Shortcuts for Tools / Undo / Redo / Save / Selection actions
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (screen !== 'editor') return;
      if (
        isTemplatesOpen ||
        isExportOpen ||
        isUnsavedModalOpen ||
        importQueue.length > 0
      ) {
        return;
      }

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveCurrentProject();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && toolMode === 'select') {
        e.preventDefault();
        const cur = liveProjectRef.current;
        const tpl = getTemplateById(cur.templateId);
        setSelectedCells(
          getActivePatronCells(tpl.maskKey, cur.gridCols, cur.gridRows)
        );
        return;
      }
      if (e.key === 'Escape') {
        setSelectedCells([]);
        return;
      }
      if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        selectedItems.length > 0
      ) {
        e.preventDefault();
        const removeIds = new Set(selectedItems.map((i) => i.id));
        applyProjectChange(
          (prev) => ({
            ...prev,
            items: prev.items.filter((i) => !removeIds.has(i.id)),
          }),
          true
        );
        return;
      }

      const nextTool = resolveToolShortcutFromKey(e.key, {
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
      });
      if (nextTool) {
        e.preventDefault();
        setToolMode(nextTool);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    screen,
    isTemplatesOpen,
    isExportOpen,
    isUnsavedModalOpen,
    importQueue.length,
    handleSaveCurrentProject,
    handleUndo,
    handleRedo,
    toolMode,
    selectedItems,
    applyProjectChange,
  ]);

  // Place a single non-overlapping bead on cell (col, row)
  const handlePlaceBead = useCallback(
    (col: number, row: number, silentIfBlocked = false) => {
      const current = liveProjectRef.current;
      const tpl = getTemplateById(current.templateId);
      const check = canPlaceBeadItem(
        current.items,
        { col, row, colSpan: 1, rowSpan: 1 },
        tpl.maskKey,
        current.gridCols,
        current.gridRows
      );

      if (!check.ok) {
        if (!silentIfBlocked) {
          if (check.reason === 'overlap') {
            showToast('Superposition impossible : cette case contient déjà une perle.');
          } else if (check.reason === 'inactive_cell') {
            showToast('Case hors de la forme du patron.');
          }
        }
        return;
      }

      const newBead = createBeadItem(activeShape, activeColor, col, row);
      const mirrorCell = mirrorDirection
        ? getMirroredCell(col, row, mirrorDirection, current.gridCols, current.gridRows)
        : null;
      applyProjectChange(
        (prev) => {
          const tplInner = getTemplateById(prev.templateId);
          const recheck = canPlaceBeadItem(
            prev.items,
            { col, row, colSpan: 1, rowSpan: 1 },
            tplInner.maskKey,
            prev.gridCols,
            prev.gridRows
          );
          if (!recheck.ok) return prev;
          const nextItems = [...prev.items, newBead];
          if (mirrorCell) {
            const mirrorBead = createBeadItem(
              activeShape,
              activeColor,
              mirrorCell.col,
              mirrorCell.row
            );
            const mirrorCheck = canPlaceBeadItem(
              nextItems,
              mirrorBead,
              tplInner.maskKey,
              prev.gridCols,
              prev.gridRows
            );
            if (mirrorCheck.ok) nextItems.push(mirrorBead);
          }
          return {
            ...prev,
            items: nextItems,
          };
        },
        true
      );
      setSelectedCells(
        mirrorCell ? [{ col, row }, mirrorCell] : [{ col, row }]
      );
    },
    [activeShape, activeColor, applyProjectChange, showToast, mirrorDirection]
  );

  // Paint existing bead color on cell (col, row) without adding or overlapping
  const handlePaintAtCell = useCallback(
    (col: number, row: number) => {
      const current = liveProjectRef.current;
      const res = paintBeadColorAtCell(current.items, col, row, activeColor);
      if (!res.changed) return;
      let nextItems = res.items;
      if (mirrorDirection) {
        const mirrorCell = getMirroredCell(
          col,
          row,
          mirrorDirection,
          current.gridCols,
          current.gridRows
        );
        if (mirrorCell) {
          nextItems = paintBeadColorAtCell(
            nextItems,
            mirrorCell.col,
            mirrorCell.row,
            activeColor
          ).items;
        }
      }
      const nextProject: ProjectState = {
        ...current,
        items: nextItems,
      };
      liveProjectRef.current = nextProject;
      applyProjectChange(() => nextProject, false);
    },
    [activeColor, applyProjectChange, mirrorDirection]
  );

  // Erase item occupying cell (col, row)
  const handleEraseAtCell = useCallback(
    (col: number, row: number) => {
      const current = liveProjectRef.current;
      const hit = findItemAtCell(current.items, col, row);
      if (!hit) return;

      const removedRects = [
        { col: hit.col, row: hit.row, colSpan: hit.colSpan, rowSpan: hit.rowSpan },
      ];
      const removeIds = new Set([hit.id]);
      if (mirrorDirection) {
        const mirrorRect = getMirroredRect(
          {
            col: hit.col,
            row: hit.row,
            colSpan: hit.colSpan,
            rowSpan: hit.rowSpan,
          },
          mirrorDirection,
          current.gridCols,
          current.gridRows
        );
        if (mirrorRect) {
          const mirrorHit = findItemAtCell(
            current.items,
            mirrorRect.col,
            mirrorRect.row
          );
          if (mirrorHit && !removeIds.has(mirrorHit.id)) {
            removeIds.add(mirrorHit.id);
            removedRects.push({
              col: mirrorHit.col,
              row: mirrorHit.row,
              colSpan: mirrorHit.colSpan,
              rowSpan: mirrorHit.rowSpan,
            });
          }
        }
      }

      applyProjectChange(
        (prev) => ({
          ...prev,
          items: prev.items.filter((i) => !removeIds.has(i.id)),
        }),
        true
      );
      setSelectedCells((prev) =>
        prev.filter(
          (c) =>
            !removedRects.some(
              (r) =>
                c.col >= r.col &&
                c.col < r.col + r.colSpan &&
                c.row >= r.row &&
                c.row < r.row + r.rowSpan
            )
        )
      );
    },
    [applyProjectChange, mirrorDirection]
  );

  const handleToggleSelectCell = useCallback((cell: GridCellCoord) => {
    setSelectedCells((prev) => toggleCellInSelection(prev, cell));
  }, []);

  const handleClearSelection = useCallback(() => {
    setSelectedCells([]);
  }, []);

  // Move all currently selected items rigidly by (dCol, dRow) without overlap
  const handleMoveSelectedByDelta = useCallback(
    (dCol: number, dRow: number, silentIfBlocked = false): boolean => {
      if (dCol === 0 && dRow === 0) return true;
      const current = liveProjectRef.current;
      const activeSel = liveSelectedCellsRef.current;
      const currentSelectedItems = getItemsInSelectedCells(
        current.items,
        activeSel
      );
      if (currentSelectedItems.length === 0) return false;

      const tpl = getTemplateById(current.templateId);
      const selectedIds = currentSelectedItems.map((i) => i.id);
      const moveResult = moveSelectedItemsByDelta(
        current.items,
        selectedIds,
        dCol,
        dRow,
        tpl.maskKey,
        current.gridCols,
        current.gridRows
      );

      if (!moveResult.ok) {
        if (!silentIfBlocked) {
          if (moveResult.reason === 'overlap') {
            showToast('Superposition impossible : une case visée est déjà occupée.');
          } else {
            showToast('Placement hors de la forme de l’objet.');
          }
        }
        return false;
      }

      const nextProject: ProjectState = {
        ...current,
        items: moveResult.items,
      };
      const nextSelected = activeSel.map((c) => ({
        col: c.col + dCol,
        row: c.row + dRow,
      }));
      liveProjectRef.current = nextProject;
      liveSelectedCellsRef.current = nextSelected;

      applyProjectChange(() => nextProject, false);
      setSelectedCells(nextSelected);
      return true;
    },
    [applyProjectChange, showToast]
  );

  const handleAttemptPlacementUpdate = useCallback(
    (
      id: string,
      patch: Partial<Pick<BeadItem, 'col' | 'row' | 'colSpan' | 'rowSpan'>>,
      recordHistory = false
    ) => {
      const current = liveProjectRef.current;
      const target = current.items.find((i) => i.id === id);
      if (!target) return;

      const candidate = {
        col: patch.col ?? target.col,
        row: patch.row ?? target.row,
        colSpan: patch.colSpan ?? target.colSpan,
        rowSpan: patch.rowSpan ?? target.rowSpan,
      };
      const tpl = getTemplateById(current.templateId);
      const check = canPlaceBeadItem(
        current.items,
        candidate,
        tpl.maskKey,
        current.gridCols,
        current.gridRows,
        id
      );

      if (!check.ok) {
        if (check.reason === 'overlap') {
          showToast('Superposition impossible : ces cases sont déjà occupées.');
        } else {
          showToast('Dimensions ou placement hors de la forme du patron.');
        }
        return;
      }

      applyProjectChange(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) =>
            item.id === id ? { ...item, ...candidate } : item
          ),
        }),
        recordHistory
      );
      setSelectedCells([{ col: candidate.col, row: candidate.row }]);
    },
    [applyProjectChange, showToast]
  );

  const handleUpdateItem = useCallback(
    (id: string, patch: Partial<BeadItem>, recordHistory = true) => {
      applyProjectChange(
        (prev) => ({
          ...prev,
          items: prev.items.map((item) =>
            item.id === id ? { ...item, ...patch } : item
          ),
        }),
        recordHistory
      );
    },
    [applyProjectChange]
  );

  const handleUpdateSelectedItems = useCallback(
    (
      patch: Partial<
        Pick<
          BeadItem,
          'shape' | 'color' | 'cellScale' | 'rotation' | 'opacity' | 'name'
        >
      >,
      recordHistory = true
    ) => {
      const selectedIds = selectedItems.map((i) => i.id);
      if (selectedIds.length === 0) return;
      applyProjectChange(
        (prev) => ({
          ...prev,
          items: updateSelectedBeadItems(prev.items, selectedIds, patch),
        }),
        recordHistory
      );
    },
    [selectedItems, applyProjectChange]
  );

  const handleFillSelectedCells = useCallback(() => {
    if (validSelectedCells.length === 0) return;
    const current = liveProjectRef.current;
    const tpl = getTemplateById(current.templateId);
    const result = fillSelectedCellsWithBeads(
      current.items,
      validSelectedCells,
      tpl.maskKey,
      current.gridCols,
      current.gridRows,
      activeShape,
      activeColor
    );

    if (result.addedCount === 0) {
      showToast('Toutes les cases sélectionnées sont déjà occupées.');
      return;
    }

    applyProjectChange(
      (prev) => ({
        ...prev,
        items: result.items,
      }),
      true
    );
    showToast(
      `${result.addedCount} perle${result.addedCount > 1 ? 's' : ''} posée${result.addedCount > 1 ? 's' : ''} dans la sélection.`
    );
  }, [validSelectedCells, activeShape, activeColor, applyProjectChange, showToast]);

  const handleDeleteSelectedItems = useCallback(() => {
    if (selectedItems.length === 0) return;
    const removeIds = new Set(selectedItems.map((i) => i.id));
    applyProjectChange(
      (prev) => ({
        ...prev,
        items: prev.items.filter((i) => !removeIds.has(i.id)),
      }),
      true
    );
    showToast(
      `${selectedItems.length} perle${selectedItems.length > 1 ? 's' : ''} supprimée${selectedItems.length > 1 ? 's' : ''}.`
    );
  }, [selectedItems, applyProjectChange, showToast]);

  const handleDeleteItem = useCallback(
    (id: string) => {
      const target = liveProjectRef.current.items.find((i) => i.id === id);
      applyProjectChange(
        (prev) => ({
          ...prev,
          items: prev.items.filter((i) => i.id !== id),
        }),
        true
      );
      if (target) {
        setSelectedCells((prev) =>
          prev.filter(
            (c) =>
              !(
                c.col >= target.col &&
                c.col < target.col + target.colSpan &&
                c.row >= target.row &&
                c.row < target.row + target.rowSpan
              )
          )
        );
      }
    },
    [applyProjectChange]
  );

  const handleClearGrid = useCallback(() => {
    if (liveProjectRef.current.items.length === 0) return;
    applyProjectChange((prev) => ({ ...prev, items: [] }), true);
    setSelectedCells([]);
    showToast('Grille vidée.');
  }, [applyProjectChange, showToast]);

  const handleImportFiles = useCallback(
    (files: FileList | null) => {
      if (!files || files.length === 0) return;

      Array.from(files).forEach((file) => {
        const lower = file.name.toLowerCase();
        const isAllowed =
          file.type === 'image/png' ||
          file.type === 'image/jpeg' ||
          file.type === 'image/svg+xml' ||
          lower.endsWith('.png') ||
          lower.endsWith('.jpg') ||
          lower.endsWith('.jpeg') ||
          lower.endsWith('.svg');

        if (!isAllowed) {
          showToast('Format non pris en charge. Utilisez PNG, JPG ou SVG.');
          return;
        }

        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          if (!dataUrl) return;
          setImportQueue((prev) => [
            ...prev,
            {
              fileName: file.name,
              dataUrl,
            },
          ]);
        };
        reader.readAsDataURL(file);
      });
    },
    [showToast]
  );

  const handleApplyPixelizedImport = useCallback(
    ({
      itemsToAdd,
      idsToRemove,
      nextGridCols,
      nextGridRows,
      fileName,
    }: {
      itemsToAdd: BeadItem[];
      idsToRemove: string[];
      nextGridCols: number;
      nextGridRows: number;
      fileName: string;
    }) => {
      const removeSet = new Set(idsToRemove);
      applyProjectChange(
        (prev) => {
          const tpl = getTemplateById(prev.templateId);
          const kept: BeadItem[] = [];
          for (const item of prev.items) {
            if (removeSet.has(item.id)) continue;
            const check = canPlaceBeadItem(
              kept,
              item,
              tpl.maskKey,
              nextGridCols,
              nextGridRows
            );
            if (check.ok) kept.push(item);
          }
          return {
            ...prev,
            gridCols: nextGridCols,
            gridRows: nextGridRows,
            items: [...kept, ...itemsToAdd],
          };
        },
        true
      );
      setImportQueue((prev) => prev.slice(1));
      setSelectedCells(
        itemsToAdd.map((item) => ({ col: item.col, row: item.row }))
      );
      const cleanName = fileName.replace(/\.[^/.]+$/, '') || fileName;
      showToast(
        `${itemsToAdd.length} perle${itemsToAdd.length > 1 ? 's' : ''} appliquée${itemsToAdd.length > 1 ? 's' : ''} sur grille ${nextGridCols}×${nextGridRows} depuis « ${cleanName} ».`
      );
    },
    [applyProjectChange, showToast]
  );

  const handleOpenProject = useCallback((entry: SavedProjectEntry) => {
    const nextState = entry.state;
    committedSnapshotRef.current = nextState;
    liveProjectRef.current = nextState;
    setDraftProjectMeta(null);
    setSavedSnapshot(nextState);
    setIsUnsavedModalOpen(false);
    setActiveProjectId(entry.id);
    setHistory(createHistory(nextState));
    setSelectedCells([]);
    setScreen('editor');
  }, []);

  const handleCreateNewProjectFromTemplate = useCallback(
    (templateId: string, cols?: number, rows?: number) => {
      const tpl = getTemplateById(templateId);
      const nextCols = clampGridSize(cols ?? tpl.defaultCols);
      const nextRows = clampGridSize(rows ?? tpl.defaultRows);
      const nextState: ProjectState = {
        templateId,
        backgroundColor: '#FFFFFF',
        gridCols: nextCols,
        gridRows: nextRows,
        showThreads: false,
        showGrid: true,
        weavingType: selectedWeavingType,
        items:
          templateId === 'sac-main-perle'
            ? buildStarterSacBeads(nextCols, nextRows)
            : [],
      };
      setNewProjectGrid({ cols: nextCols, rows: nextRows });
      const newId = `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      committedSnapshotRef.current = nextState;
      liveProjectRef.current = nextState;
      setDraftProjectMeta({ id: newId, name: tpl.name });
      setSavedSnapshot(null);
      setIsUnsavedModalOpen(false);
      setActiveProjectId(newId);
      setHistory(createHistory(nextState));
      setSelectedCells([]);
      setScreen('editor');
      showToast(`Nouveau projet « ${tpl.name} » prêt.`);
    },
    [selectedWeavingType, showToast]
  );

  const handleDuplicateProject = useCallback(
    (id: string) => {
      setProjects((prev) => {
        const nextList = duplicateProjectInList(prev, id);
        saveProjectsToStorage(nextList);
        return nextList;
      });
      showToast('Projet dupliqué.');
    },
    [showToast]
  );

  const handleDeleteProject = useCallback(
    (id: string) => {
      setProjects((prev) => {
        const nextList = deleteProjectFromList(prev, id);
        saveProjectsToStorage(nextList);
        return nextList;
      });
      showToast('Projet supprimé.');
    },
    [showToast]
  );

  const handleRenameProject = useCallback(
    (id: string, nextName: string) => {
      const trimmed = nextName.trim();
      if (!trimmed) return;
      setProjects((prev) => {
        const nextList = renameProjectInList(prev, id, trimmed);
        saveProjectsToStorage(nextList);
        return nextList;
      });
      showToast(`Projet renommé en « ${trimmed} ».`);
    },
    [showToast]
  );

  const handleRenameActiveProject = useCallback(
    (nextName: string) => {
      const trimmed = nextName.trim();
      if (!trimmed) return;
      const existing = projects.find((p) => p.id === activeProjectId);
      if (existing) {
        setProjects((prev) => {
          const nextList = renameProjectInList(prev, activeProjectId, trimmed);
          saveProjectsToStorage(nextList);
          return nextList;
        });
      } else {
        setDraftProjectMeta({ id: activeProjectId, name: trimmed });
      }
      showToast(`Projet renommé en « ${trimmed} ».`);
    },
    [projects, activeProjectId, showToast]
  );

  const handleCopyProject = useCallback(
    async (entry: SavedProjectEntry) => {
      const payload = buildProjectCopyPayload(entry);
      let copied = false;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(payload);
          copied = true;
        }
      } catch {
        copied = false;
      }

      if (!copied) {
        try {
          const el = document.createElement('textarea');
          el.value = payload;
          el.setAttribute('readonly', '');
          el.style.position = 'fixed';
          el.style.opacity = '0';
          document.body.appendChild(el);
          el.select();
          copied = document.execCommand('copy');
          document.body.removeChild(el);
        } catch {
          copied = false;
        }
      }

      if (copied) {
        showToast(`« ${entry.name} » copié dans le presse-papiers.`);
      } else {
        showToast('Impossible d’accéder au presse-papiers.');
      }
    },
    [showToast]
  );

  const handleImportNewProjectClick = useCallback(() => {
    const tpl = getTemplateById('planche-libre');
    const nextState: ProjectState = {
      templateId: tpl.id,
      backgroundColor: '#FFFFFF',
      gridCols: 20,
      gridRows: 20,
      showThreads: false,
      showGrid: true,
      weavingType: selectedWeavingType,
      items: [],
    };
    const newId = `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    committedSnapshotRef.current = nextState;
    liveProjectRef.current = nextState;
    setDraftProjectMeta({ id: newId, name: 'Motif importé' });
    setSavedSnapshot(null);
    setIsUnsavedModalOpen(false);
    setActiveProjectId(newId);
    setHistory(createHistory(nextState));
    setSelectedCells([]);
    setScreen('editor');
    window.setTimeout(() => fileInputRef.current?.click(), 50);
  }, [selectedWeavingType]);

  const handleSelectTemplate = useCallback(
    (templateId: string, cols?: number, rows?: number) => {
      if (screen === 'home') {
        handleCreateNewProjectFromTemplate(templateId, cols, rows);
        return;
      }
      const tpl = getTemplateById(templateId);
      const nextCols = clampGridSize(cols ?? tpl.defaultCols);
      const nextRows = clampGridSize(rows ?? tpl.defaultRows);
      applyProjectChange((prev) => {
        const nextItems =
          templateId === 'sac-main-perle'
            ? buildStarterSacBeads(nextCols, nextRows)
            : [];
        return {
          ...prev,
          templateId,
          gridCols: nextCols,
          gridRows: nextRows,
          items: nextItems,
        };
      }, true);
      setSelectedCells([]);
      showToast(`Patron « ${tpl.name} » appliqué.`);
    },
    [screen, handleCreateNewProjectFromTemplate, applyProjectChange, showToast]
  );

  const handleChangeWeavingType = useCallback((weavingType: WeavingType) => {
    setSelectedWeavingType(weavingType);
    applyProjectChange(
      (prev) => ({ ...prev, weavingType }),
      true
    );
  }, [applyProjectChange]);

  const handleLibraryWeavingType = useCallback(
    (weavingType: WeavingType) => {
      if (screen === 'home') {
        setSelectedWeavingType(weavingType);
        return;
      }
      handleChangeWeavingType(weavingType);
    },
    [screen, handleChangeWeavingType]
  );

  const handleChangeGridSize = useCallback(
    (nextCols: number, nextRows: number, commit = false) => {
      const safeCols = clampGridSize(nextCols);
      const safeRows = clampGridSize(nextRows);
      applyProjectChange((prev) => {
        const tpl = getTemplateById(prev.templateId);
        const kept: BeadItem[] = [];
        for (const item of prev.items) {
          const check = canPlaceBeadItem(
            kept,
            item,
            tpl.maskKey,
            safeCols,
            safeRows
          );
          if (check.ok) kept.push(item);
        }
        return {
          ...prev,
          gridCols: safeCols,
          gridRows: safeRows,
          items: kept,
        };
      }, commit);
    },
    [applyProjectChange]
  );

  const handleToggleMirror = useCallback((enabled: boolean) => {
    setMirrorEnabled(enabled);
    if (!enabled) setMirrorDirection(null);
  }, []);

  const handleSelectMirrorDirection = useCallback(
    (direction: MirrorDirection) => {
      const isDeselect = mirrorDirection === direction;
      setMirrorDirection(isDeselect ? null : direction);
      if (isDeselect) return;

      const current = liveProjectRef.current;
      const tpl = getTemplateById(current.templateId);
      const additions = buildMirroredItems(
        current.items,
        direction,
        current.gridCols,
        current.gridRows,
        tpl.maskKey
      );
      if (additions.length === 0) {
        showToast('Aucune perle à reproduire de ce côté.');
        return;
      }
      applyProjectChange(
        (prev) => ({
          ...prev,
          items: [...prev.items, ...additions],
        }),
        true
      );
      showToast(
        `${additions.length} perle${additions.length > 1 ? 's' : ''} reproduite${additions.length > 1 ? 's' : ''} en miroir.`
      );
    },
    [mirrorDirection, applyProjectChange, showToast]
  );

  const handleExport = useCallback(
    async (options: ExportOptions) => {
      await exportProjectFile(project, activeTemplate, options);
      showToast(
        `Fichier ${options.format.toUpperCase()} téléchargé avec succès.`
      );
    },
    [project, activeTemplate, showToast]
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#F5F6F8] text-[#14181F]">
        {/* Hidden File Input for Image Import */}
        <input
          ref={fileInputRef}
          type="file"
          data-testid="image-import-input"
          tabIndex={-1}
          aria-hidden="true"
          accept="image/png,image/jpeg,image/svg+xml,.png,.jpg,.jpeg,.svg"
          multiple
          className="hidden"
          onChange={(e) => {
            handleImportFiles(e.target.files);
            e.target.value = '';
          }}
        />

        <AnimatePresence mode="wait" initial={false}>
          {screen === 'home' ? (
            <motion.div
              key="screen-home"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="flex-1 flex min-h-0 overflow-hidden"
            >
              <ProjectsHomeView
                projects={projects}
                weavingType={selectedWeavingType}
                onChangeWeavingType={setSelectedWeavingType}
                onOpenProject={handleOpenProject}
                onNewProjectClick={() => setIsTemplatesOpen(true)}
                onImportNewProjectClick={handleImportNewProjectClick}
                onRenameProject={handleRenameProject}
                onCopyProject={handleCopyProject}
                onDuplicateProject={handleDuplicateProject}
                onDeleteProject={handleDeleteProject}
                onNotify={showToast}
              />
            </motion.div>
          ) : (
            <motion.div
              key="screen-editor"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="flex-1 flex flex-col min-h-0 overflow-hidden"
            >
          <TopToolbar
            canUndo={history.past.length > 0}
            canRedo={history.future.length > 0}
            hasUnsavedChanges={hasUnsavedChanges}
            isProjectEmpty={isProjectEmpty}
            zoom={zoom}
            minZoom={MIN_ZOOM}
            maxZoom={MAX_ZOOM}
            isPanMode={isPanMode}
            onChangeZoom={setZoom}
            onResetZoom={() => setZoom(100)}
            onTogglePanMode={() => setIsPanMode((v) => !v)}
            onBackToProjects={handleBackToProjectsRequest}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onSaveProject={handleSaveCurrentProject}
            onToggleMobileRight={() => setMobileRightOpen((v) => !v)}
          />

          {/* Main Studio Workspace + Android Bottom Bar */}
          <div className="flex-1 flex min-h-0 relative">
            {/* Central Canvas + Absolute Bottom-0 Android Navigation Bar */}
            <div className="relative flex-1 flex min-w-0 h-full overflow-hidden">
              <WorkspaceCanvas
                project={project}
                template={activeTemplate}
                toolMode={toolMode}
                activeShape={activeShape}
                activeColor={activeColor}
                canUndo={history.past.length > 0}
                canRedo={history.future.length > 0}
                zoom={zoom}
                minZoom={MIN_ZOOM}
                maxZoom={MAX_ZOOM}
                isPanMode={isPanMode}
                selectedCells={validSelectedCells}
                selectedItems={selectedItems}
                onChangeZoom={setZoom}
                onTogglePanMode={() => setIsPanMode((v) => !v)}
                onChangeToolMode={setToolMode}
                onSelectShape={(shape) => {
                  setActiveShape(shape);
                  if (toolMode === 'erase') setToolMode('draw');
                }}
                onSelectColor={(color) => {
                  setActiveColor(color);
                  if (toolMode === 'erase') setToolMode('draw');
                }}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onSetSelectedCells={setSelectedCells}
                onToggleSelectCell={handleToggleSelectCell}
                onClearSelection={handleClearSelection}
                onPlaceBead={handlePlaceBead}
                onPaintAtCell={handlePaintAtCell}
                onEraseAtCell={handleEraseAtCell}
                onMoveSelectedByDelta={handleMoveSelectedByDelta}
                onUpdateItem={handleUpdateItem}
                onCommitHistory={handleCommitHistory}
                onDropFiles={(files) => handleImportFiles(files)}
                onInactiveCellClick={() =>
                  showToast('Case hors de la forme du patron de l’objet.')
                }
                mirrorDirection={mirrorDirection}
              />

              <LeftLibraryPanel
                toolMode={toolMode}
                activeShape={activeShape}
                activeColor={activeColor}
                colorHistory={beadColorHistory}
                mirrorEnabled={mirrorEnabled}
                mirrorDirection={mirrorDirection}
                items={project.items}
                activeCellCount={activeCellCount}
                onChangeToolMode={setToolMode}
                onSelectShape={(shape) => {
                  setActiveShape(shape);
                  if (toolMode === 'erase') setToolMode('draw');
                }}
                onSelectColor={(color) => {
                  setActiveColor(color);
                  if (toolMode === 'erase') setToolMode('draw');
                }}
                onToggleMirror={handleToggleMirror}
                onSelectMirrorDirection={handleSelectMirrorDirection}
                onClearGrid={handleClearGrid}
                onImportClick={() => fileInputRef.current?.click()}
                onOpenTemplates={() => setIsTemplatesOpen(true)}
              />
            </div>

            {/* Desktop Right Inspector */}
            <div className="hidden lg:flex h-full">
              <InspectorPanel
                projectName={activeProjectName}
                selectedCells={validSelectedCells}
                selectedItems={selectedItems}
                backgroundColor={project.backgroundColor}
                gridCols={project.gridCols}
                gridRows={project.gridRows}
                activeCellCount={activeCellCount}
                template={activeTemplate}
                showGrid={project.showGrid}
                showThreads={project.showThreads}
                weavingType={project.weavingType}
                colorHistory={beadColorHistory}
                onRenameProject={handleRenameActiveProject}
                onAttemptPlacementUpdate={handleAttemptPlacementUpdate}
                onUpdateItem={handleUpdateItem}
                onUpdateSelectedItems={handleUpdateSelectedItems}
                onMoveSelectedByDelta={handleMoveSelectedByDelta}
                onFillSelectedCells={handleFillSelectedCells}
                onDeleteSelectedItems={handleDeleteSelectedItems}
                onClearSelection={handleClearSelection}
                onCommitHistory={handleCommitHistory}
                onDeleteItem={handleDeleteItem}
                onChangeBackground={(color) =>
                  applyProjectChange(
                    (prev) => ({ ...prev, backgroundColor: color }),
                    true
                  )
                }
                onChangeGridSize={handleChangeGridSize}
                onChangeWeavingType={handleChangeWeavingType}
                onToggleGrid={() =>
                  applyProjectChange(
                    (prev) => ({ ...prev, showGrid: !prev.showGrid }),
                    false
                  )
                }
                onToggleThreads={() =>
                  applyProjectChange(
                    (prev) => ({ ...prev, showThreads: !prev.showThreads }),
                    false
                  )
                }
                onOpenTemplates={() => setIsTemplatesOpen(true)}
                onOpenExportModal={() => setIsExportOpen(true)}
              />
            </div>

            {/* Mobile Right Drawer */}
            <AnimatePresence>
              {mobileRightOpen && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="fixed inset-0 z-40 flex justify-end lg:hidden bg-[#0F172A]/40"
                >
                  <div
                    className="flex-1"
                    onClick={() => setMobileRightOpen(false)}
                    aria-hidden="true"
                  />
                  <motion.div
                    initial={{ x: '100%' }}
                    animate={{ x: 0 }}
                    exit={{ x: '100%' }}
                    transition={{ type: 'spring', stiffness: 380, damping: 34 }}
                    className="h-full flex"
                  >
                    <InspectorPanel
                      projectName={activeProjectName}
                      selectedCells={validSelectedCells}
                      selectedItems={selectedItems}
                      backgroundColor={project.backgroundColor}
                      gridCols={project.gridCols}
                      gridRows={project.gridRows}
                      activeCellCount={activeCellCount}
                      template={activeTemplate}
                      showGrid={project.showGrid}
                      showThreads={project.showThreads}
                      weavingType={project.weavingType}
                      colorHistory={beadColorHistory}
                      onRenameProject={handleRenameActiveProject}
                      onAttemptPlacementUpdate={handleAttemptPlacementUpdate}
                      onUpdateItem={handleUpdateItem}
                      onUpdateSelectedItems={handleUpdateSelectedItems}
                      onMoveSelectedByDelta={handleMoveSelectedByDelta}
                      onFillSelectedCells={handleFillSelectedCells}
                      onDeleteSelectedItems={handleDeleteSelectedItems}
                      onClearSelection={handleClearSelection}
                      onCommitHistory={handleCommitHistory}
                      onDeleteItem={handleDeleteItem}
                      onChangeBackground={(color) =>
                        applyProjectChange(
                          (prev) => ({ ...prev, backgroundColor: color }),
                          true
                        )
                      }
                      onChangeGridSize={handleChangeGridSize}
                      onChangeWeavingType={handleChangeWeavingType}
                      onToggleGrid={() =>
                        applyProjectChange(
                          (prev) => ({ ...prev, showGrid: !prev.showGrid }),
                          false
                        )
                      }
                      onToggleThreads={() =>
                        applyProjectChange(
                          (prev) => ({ ...prev, showThreads: !prev.showThreads }),
                          false
                        )
                      }
                      onOpenTemplates={() => {
                        setMobileRightOpen(false);
                        setIsTemplatesOpen(true);
                      }}
                      onOpenExportModal={() => setIsExportOpen(true)}
                      onCloseMobile={() => setMobileRightOpen(false)}
                    />
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
            </motion.div>
          )}
        </AnimatePresence>

      {/* Modals */}
      <TemplateLibraryModal
        isOpen={isTemplatesOpen}
        activeTemplateId={screen === 'editor' ? project.templateId : ''}
        activeWeavingType={screen === 'editor' ? project.weavingType : selectedWeavingType}
        gridCols={screen === 'editor' ? project.gridCols : newProjectGrid.cols}
        gridRows={screen === 'editor' ? project.gridRows : newProjectGrid.rows}
        onSelectTemplate={handleSelectTemplate}
        onSelectWeavingType={handleLibraryWeavingType}
        onClose={() => setIsTemplatesOpen(false)}
      />

      <ExportModal
        isOpen={isExportOpen}
        gridCols={project.gridCols}
        gridRows={project.gridRows}
        defaultShowGuides={project.showThreads || project.showGrid}
        onExport={handleExport}
        onClose={() => setIsExportOpen(false)}
      />

      <ImageImportWizardModal
        candidate={importQueue[0] ?? null}
        gridCols={project.gridCols}
        gridRows={project.gridRows}
        maskKey={activeTemplate.maskKey}
        defaultBeadShape={activeShape}
        existingItems={project.items}
        onApplyBeads={handleApplyPixelizedImport}
        onCancel={() => setImportQueue((prev) => prev.slice(1))}
      />

      <UnsavedChangesModal
        isOpen={isUnsavedModalOpen}
        projectName={activeProjectName}
        isProjectEmpty={isProjectEmpty}
        onSaveAndLeave={() => {
          if (handleSaveCurrentProject()) {
            setIsUnsavedModalOpen(false);
            setSelectedCells([]);
            setScreen('home');
          }
        }}
        onDiscardAndLeave={() => {
          setIsUnsavedModalOpen(false);
          setSelectedCells([]);
          setDraftProjectMeta(null);
          setScreen('home');
        }}
        onCancel={() => setIsUnsavedModalOpen(false)}
      />

      {/* Feedback Toast */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            key={toastMessage}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 14, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            className="fixed bottom-16 sm:bottom-4 left-1/2 -translate-x-1/2 z-50 bg-[#14181F] text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg whitespace-nowrap max-w-[90vw] truncate"
          >
            {toastMessage}
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
