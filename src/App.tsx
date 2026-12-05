/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExportModal } from './components/ExportModal';
import {
  ImageImportWizardModal,
  ImportedImageCandidate,
} from './components/ImageImportWizardModal';
import { InspectorPanel } from './components/InspectorPanel';
import { LeftLibraryPanel } from './components/LeftLibraryPanel';
import { SavePatternModal } from './components/SavePatternModal';
import { TemplateLibraryModal } from './components/TemplateLibraryModal';
import { TopToolbar } from './components/TopToolbar';
import { WorkspaceCanvas } from './components/WorkspaceCanvas';
import {
  BeadItem,
  BeadToolMode,
  ExportOptions,
  GridCellCoord,
  ProjectState,
  RepeatMode,
  SavedCustomPattern,
  ShapeKind,
} from './types/studio';
import { exportProjectFile } from './utils/canvasExporter';
import {
  buildStarterSacBeads,
  canPlaceBeadItem,
  createBeadItem,
  createHistory,
  CURATED_BEAD_PALETTE,
  deleteCustomPatternFromStorage,
  fillEmptyCellsWithMotif,
  fillSelectedCellsWithBeads,
  filterValidSelectedCells,
  findItemAtCell,
  getActivePatronCells,
  getItemsInSelectedCells,
  getTemplateById,
  HistoryState,
  INITIAL_PROJECT_STATE,
  loadSavedPatterns,
  moveSelectedItemsByDelta,
  pushHistoryState,
  redoHistoryState,
  saveCustomPatternToStorage,
  toggleCellInSelection,
  undoHistoryState,
  updateSelectedBeadItems,
} from './utils/patternEngine';

export default function App() {
  const [history, setHistory] = useState<HistoryState<ProjectState>>(() =>
    createHistory(INITIAL_PROJECT_STATE)
  );
  const project = history.present;

  const liveProjectRef = useRef<ProjectState>(project);
  liveProjectRef.current = project;
  const committedSnapshotRef = useRef<ProjectState>(project);

  const [toolMode, setToolMode] = useState<BeadToolMode>('draw');
  const [activeShape, setActiveShape] = useState<ShapeKind>('circle');
  const [activeColor, setActiveColor] = useState<string>(CURATED_BEAD_PALETTE[0]);
  const [selectedCells, setSelectedCells] = useState<GridCellCoord[]>([]);
  const [savedPatterns, setSavedPatterns] = useState<SavedCustomPattern[]>(() =>
    loadSavedPatterns()
  );

  const [isTemplatesOpen, setIsTemplatesOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isSaveOpen, setIsSaveOpen] = useState(false);
  const [importQueue, setImportQueue] = useState<ImportedImageCandidate[]>([]);

  const [mobileLeftOpen, setMobileLeftOpen] = useState(false);
  const [mobileRightOpen, setMobileRightOpen] = useState(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeTemplate = getTemplateById(project.templateId);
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
  const liveSelectedCellsRef = useRef<GridCellCoord[]>(validSelectedCells);
  liveSelectedCellsRef.current = validSelectedCells;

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

  // Keyboard Shortcuts for Undo / Redo / Selection actions
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && toolMode === 'select') {
        e.preventDefault();
        const cur = liveProjectRef.current;
        const tpl = getTemplateById(cur.templateId);
        setSelectedCells(
          getActivePatronCells(tpl.maskKey, cur.gridCols, cur.gridRows)
        );
      } else if (e.key === 'Escape') {
        setSelectedCells([]);
      } else if (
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
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, toolMode, selectedItems, applyProjectChange]);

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
          return {
            ...prev,
            items: [...prev.items, newBead],
          };
        },
        true
      );
      setSelectedCells([{ col, row }]);
    },
    [activeShape, activeColor, applyProjectChange, showToast]
  );

  // Erase item occupying cell (col, row)
  const handleEraseAtCell = useCallback(
    (col: number, row: number) => {
      const current = liveProjectRef.current;
      const hit = findItemAtCell(current.items, col, row);
      if (!hit) return;

      applyProjectChange(
        (prev) => ({
          ...prev,
          items: prev.items.filter((i) => i.id !== hit.id),
        }),
        true
      );
      setSelectedCells((prev) =>
        prev.filter(
          (c) =>
            !(
              c.col >= hit.col &&
              c.col < hit.col + hit.colSpan &&
              c.row >= hit.row &&
              c.row < hit.row + hit.rowSpan
            )
        )
      );
    },
    [applyProjectChange]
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

  const handleFillEmptyMotif = useCallback(
    (mode: RepeatMode) => {
      const current = liveProjectRef.current;
      const tpl = getTemplateById(current.templateId);
      const result = fillEmptyCellsWithMotif(
        current.items,
        tpl.maskKey,
        current.gridCols,
        current.gridRows,
        mode,
        activeShape,
        activeColor
      );

      if (result.addedCount === 0) {
        showToast('Aucune case libre disponible pour ce motif.');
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
        `${result.addedCount} perle${result.addedCount > 1 ? 's' : ''} ajoutée${result.addedCount > 1 ? 's' : ''} sur les cases libres.`
      );
      setMobileLeftOpen(false);
    },
    [activeShape, activeColor, applyProjectChange, showToast]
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

  const handleSelectTemplate = useCallback(
    (templateId: string) => {
      const tpl = getTemplateById(templateId);
      applyProjectChange((prev) => {
        const nextItems =
          templateId === 'sac-main-perle' ? buildStarterSacBeads() : [];
        return {
          ...prev,
          templateId,
          gridCols: tpl.defaultCols,
          gridRows: tpl.defaultRows,
          items: nextItems,
        };
      }, true);
      setSelectedCells([]);
      showToast(`Patron « ${tpl.name} » appliqué.`);
    },
    [applyProjectChange, showToast]
  );

  const handleChangeGridSize = useCallback(
    (nextCols: number, nextRows: number, commit = false) => {
      applyProjectChange((prev) => {
        const tpl = getTemplateById(prev.templateId);
        const kept: BeadItem[] = [];
        for (const item of prev.items) {
          const check = canPlaceBeadItem(
            kept,
            item,
            tpl.maskKey,
            nextCols,
            nextRows
          );
          if (check.ok) kept.push(item);
        }
        return {
          ...prev,
          gridCols: nextCols,
          gridRows: nextRows,
          items: kept,
        };
      }, commit);
    },
    [applyProjectChange]
  );

  const handleSaveCustomPattern = useCallback(
    (name: string) => {
      const updated = saveCustomPatternToStorage(name, project);
      setSavedPatterns(updated);
      showToast(`Patron « ${name} » enregistré dans votre bibliothèque.`);
    },
    [project, showToast]
  );

  const handleLoadSavedPattern = useCallback(
    (saved: SavedCustomPattern) => {
      const restored = structuredClone(saved.state);
      applyProjectChange(() => restored, true);
      setSelectedCells([]);
      showToast(`Patron « ${saved.name} » chargé.`);
    },
    [applyProjectChange, showToast]
  );

  const handleDeleteSavedPattern = useCallback(
    (id: string) => {
      const updated = deleteCustomPatternFromStorage(id);
      setSavedPatterns(updated);
      showToast('Patron supprimé de votre bibliothèque.');
    },
    [showToast]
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

      <TopToolbar
        canUndo={history.past.length > 0}
        canRedo={history.future.length > 0}
        showGrid={project.showGrid}
        showThreads={project.showThreads}
        activeTemplateName={activeTemplate.name}
        onImportClick={() => fileInputRef.current?.click()}
        onOpenTemplates={() => setIsTemplatesOpen(true)}
        onUndo={handleUndo}
        onRedo={handleRedo}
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
        onOpenSaveModal={() => setIsSaveOpen(true)}
        onOpenExportModal={() => setIsExportOpen(true)}
        onToggleMobileLeft={() => {
          setMobileLeftOpen((v) => !v);
          setMobileRightOpen(false);
        }}
        onToggleMobileRight={() => {
          setMobileRightOpen((v) => !v);
          setMobileLeftOpen(false);
        }}
      />

      {/* Main 3-Column Studio Workspace */}
      <div className="flex-1 flex min-h-0 relative">
        {/* Desktop Left Panel */}
        <div className="hidden lg:flex h-full">
          <LeftLibraryPanel
            toolMode={toolMode}
            activeShape={activeShape}
            activeColor={activeColor}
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
            onFillEmptyMotif={handleFillEmptyMotif}
            onClearGrid={handleClearGrid}
            onImportClick={() => fileInputRef.current?.click()}
            onOpenTemplates={() => setIsTemplatesOpen(true)}
          />
        </div>

        {/* Mobile Left Drawer */}
        {mobileLeftOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden bg-[#0F172A]/40">
            <LeftLibraryPanel
              toolMode={toolMode}
              activeShape={activeShape}
              activeColor={activeColor}
              items={project.items}
              activeCellCount={activeCellCount}
              onChangeToolMode={(m) => {
                setToolMode(m);
                setMobileLeftOpen(false);
              }}
              onSelectShape={(shape) => {
                setActiveShape(shape);
                setToolMode('draw');
                setMobileLeftOpen(false);
              }}
              onSelectColor={setActiveColor}
              onFillEmptyMotif={handleFillEmptyMotif}
              onClearGrid={handleClearGrid}
              onImportClick={() => {
                fileInputRef.current?.click();
                setMobileLeftOpen(false);
              }}
              onOpenTemplates={() => {
                setMobileLeftOpen(false);
                setIsTemplatesOpen(true);
              }}
              onCloseMobile={() => setMobileLeftOpen(false)}
            />
            <div
              className="flex-1"
              onClick={() => setMobileLeftOpen(false)}
              aria-hidden="true"
            />
          </div>
        )}

        {/* Central Canvas Workspace */}
        <WorkspaceCanvas
          project={project}
          template={activeTemplate}
          toolMode={toolMode}
          selectedCells={validSelectedCells}
          selectedItems={selectedItems}
          onSetSelectedCells={setSelectedCells}
          onToggleSelectCell={handleToggleSelectCell}
          onClearSelection={handleClearSelection}
          onPlaceBead={handlePlaceBead}
          onEraseAtCell={handleEraseAtCell}
          onMoveSelectedByDelta={handleMoveSelectedByDelta}
          onFillSelectedCells={handleFillSelectedCells}
          onDeleteSelectedItems={handleDeleteSelectedItems}
          onUpdateItem={handleUpdateItem}
          onCommitHistory={handleCommitHistory}
          onDropFiles={(files) => handleImportFiles(files)}
          onInactiveCellClick={() =>
            showToast('Case hors de la forme du patron de l’objet.')
          }
        />

        {/* Desktop Right Inspector */}
        <div className="hidden lg:flex h-full">
          <InspectorPanel
            selectedCells={validSelectedCells}
            selectedItems={selectedItems}
            backgroundColor={project.backgroundColor}
            gridCols={project.gridCols}
            gridRows={project.gridRows}
            activeCellCount={activeCellCount}
            template={activeTemplate}
            showThreads={project.showThreads}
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
            onToggleThreads={() =>
              applyProjectChange(
                (prev) => ({ ...prev, showThreads: !prev.showThreads }),
                false
              )
            }
            onOpenTemplates={() => setIsTemplatesOpen(true)}
          />
        </div>

        {/* Mobile Right Drawer */}
        {mobileRightOpen && (
          <div className="fixed inset-0 z-40 flex justify-end lg:hidden bg-[#0F172A]/40">
            <div
              className="flex-1"
              onClick={() => setMobileRightOpen(false)}
              aria-hidden="true"
            />
            <InspectorPanel
              selectedCells={validSelectedCells}
              selectedItems={selectedItems}
              backgroundColor={project.backgroundColor}
              gridCols={project.gridCols}
              gridRows={project.gridRows}
              activeCellCount={activeCellCount}
              template={activeTemplate}
              showThreads={project.showThreads}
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
              onCloseMobile={() => setMobileRightOpen(false)}
            />
          </div>
        )}
      </div>

      {/* Modals */}
      <TemplateLibraryModal
        isOpen={isTemplatesOpen}
        activeTemplateId={project.templateId}
        savedPatterns={savedPatterns}
        onSelectTemplate={handleSelectTemplate}
        onLoadSavedPattern={handleLoadSavedPattern}
        onDeleteSavedPattern={handleDeleteSavedPattern}
        onClose={() => setIsTemplatesOpen(false)}
      />

      <SavePatternModal
        isOpen={isSaveOpen}
        onSave={handleSaveCustomPattern}
        onClose={() => setIsSaveOpen(false)}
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

      {/* Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-16 sm:bottom-4 left-1/2 -translate-x-1/2 z-50 bg-[#14181F] text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg whitespace-nowrap max-w-[90vw] truncate"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
