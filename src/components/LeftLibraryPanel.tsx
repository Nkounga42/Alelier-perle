import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Eraser,
  ImagePlus,
  ListChecks,
  MousePointer2,
  PaintBucket,
  Paintbrush,
  X,
} from 'lucide-react';
import {
  BeadItem,
  BeadToolMode,
  ShapeKind,
} from '../types/studio';
import {
  getNextToolMode,
  getShapeSvgPath,
  SHAPE_CATALOG,
  summarizeBeadInventory,
  TOOL_LABELS,
  TOOL_SHORTCUTS,
} from '../utils/patternEngine';
import { BeadColorPalette } from './BeadColorPalette';

type BottomSheetTab = 'tools' | 'shapes' | 'colors' | 'inventory';

interface LeftLibraryPanelProps {
  toolMode: BeadToolMode;
  activeShape: ShapeKind;
  activeColor: string;
  items: BeadItem[];
  activeCellCount: number;
  onChangeToolMode: (mode: BeadToolMode) => void;
  onSelectShape: (shape: ShapeKind) => void;
  onSelectColor: (color: string) => void;
  onClearGrid: () => void;
  onImportClick: () => void;
  onOpenTemplates: () => void;
}

const SHEET_TITLES: Record<BottomSheetTab, string> = {
  tools: 'Outil actif',
  shapes: 'Formes de perles',
  colors: 'Couleur de perle',
  inventory: 'Inventaire des perles',
};

export const LeftLibraryPanel: React.FC<LeftLibraryPanelProps> = ({
  toolMode,
  activeShape,
  activeColor,
  items,
  activeCellCount,
  onChangeToolMode,
  onSelectShape,
  onSelectColor,
  onClearGrid,
  onImportClick,
  onOpenTemplates,
}) => {
  const [openSheet, setOpenSheet] = useState<BottomSheetTab | null>(null);
  const [isMobileOrTablet, setIsMobileOrTablet] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(max-width: 1023px)').matches;
  });
  const [isPressingTools, setIsPressingTools] = useState(false);
  const [cycledToolHint, setCycledToolHint] = useState<BeadToolMode | null>(null);
  const containerRef = useRef<HTMLElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef<boolean>(false);
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const hintTimerRef = useRef<number | null>(null);
  const inventory = summarizeBeadInventory(items);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 1023px)');
    const syncViewport = () => setIsMobileOrTablet(mq.matches);
    syncViewport();
    mq.addEventListener('change', syncViewport);
    return () => mq.removeEventListener('change', syncViewport);
  }, []);

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearLongPressTimer();
      if (hintTimerRef.current !== null) {
        window.clearTimeout(hintTimerRef.current);
      }
    };
  }, []);

  const showCycledHint = (mode: BeadToolMode) => {
    setCycledToolHint(mode);
    if (hintTimerRef.current !== null) {
      window.clearTimeout(hintTimerRef.current);
    }
    hintTimerRef.current = window.setTimeout(() => {
      setCycledToolHint(null);
      hintTimerRef.current = null;
    }, 1300);
  };

  useEffect(() => {
    if (!openSheet) return;

    const handlePointerDown = (e: PointerEvent) => {
      const el = containerRef.current;
      if (el && !el.contains(e.target as Node)) {
        setOpenSheet(null);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenSheet(null);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openSheet]);

  const toggleSheet = (tab: BottomSheetTab) => {
    setOpenSheet((prev) => (prev === tab ? null : tab));
  };

  const renderActiveToolIcon = () => {
    switch (toolMode) {
      case 'paint':
        return <PaintBucket className="w-4 h-4" aria-hidden="true" />;
      case 'select':
        return <MousePointer2 className="w-4 h-4" aria-hidden="true" />;
      case 'erase':
        return <Eraser className="w-4 h-4" aria-hidden="true" />;
      case 'draw':
      default:
        return <Paintbrush className="w-4 h-4" aria-hidden="true" />;
    }
  };

  return (
    <aside
      ref={containerRef}
      aria-label="Outils de perlage et inventaire"
      data-testid="android-bottom-nav"
      className="absolute bottom-0 left-1/2 -translate-x-1/2 z-30 w-full sm:w-[min(560px,calc(100%-24px))] pointer-events-none flex flex-col items-center select-none"
    >
      {/* Floating Android Bottom Sheet above Navigation Bar */}
      <AnimatePresence mode="wait">
        {openSheet && (
          <motion.div
            key={openSheet}
            role="region"
            aria-label={SHEET_TITLES[openSheet]}
            data-testid={`bottom-sheet-${openSheet}`}
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            className="pointer-events-auto mb-2 w-[calc(100%-16px)] sm:w-[340px] max-h-[calc(100vh-156px)] bg-white rounded-2xl shadow-[0_14px_40px_rgba(15,23,42,0.14)] flex flex-col overflow-hidden"
          >
          {/* Android Sheet Drag Pill */}
          <div className="w-9 h-1 rounded-full bg-[#CBD5E1] mx-auto mt-2.5 mb-2 md:mb-0 shrink-0" aria-hidden="true" />

          <div className="hidden md:flex items-center justify-between px-4 pt-2 pb-1.5 shrink-0">
            <h2 className="font-display text-xs font-semibold text-[#14181F]">
              {openSheet === 'inventory'
                ? `${SHEET_TITLES.inventory} (${items.length})`
                : SHEET_TITLES[openSheet]}
            </h2>
            <button
              type="button"
              onClick={() => setOpenSheet(null)}
              aria-label="Fermer le panneau d'outils"
              className="p-1 rounded-md text-[#64748B] hover:bg-[#F5F6F8] hover:text-[#14181F] transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="px-4 pb-4 pt-1 overflow-y-auto space-y-4">
            {openSheet === 'tools' && (
              <section aria-labelledby="tool-mode-heading" className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span id="tool-mode-heading" className="text-[11px] text-[#64748B]">
                    Mode de travail
                  </span>
                  <span className="text-[11px] text-[#64748B]">Sans superposition</span>
                </div>

                <div className="grid grid-cols-4 gap-1.5 p-1.5 bg-[#F1F3F7] rounded-xl">
                  <button
                    type="button"
                    onClick={() => onChangeToolMode('draw')}
                    aria-pressed={toolMode === 'draw'}
                    title={`Poser (${TOOL_SHORTCUTS.draw})`}
                    className={`relative aspect-square w-full flex flex-col items-center justify-center gap-1 p-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                      toolMode === 'draw'
                        ? 'bg-white text-[#1D4ED8] shadow-xs'
                        : 'text-[#475569] hover:text-[#14181F]'
                    }`}
                  >
                    <kbd
                      aria-hidden="true"
                      className={`hidden md:inline-block absolute top-1 right-1 px-1 py-0.5 rounded text-[9px] font-mono-num leading-none ${
                        toolMode === 'draw'
                          ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                          : 'bg-[#E2E8F0]/75 text-[#64748B]'
                      }`}
                    >
                      {TOOL_SHORTCUTS.draw}
                    </kbd>
                    <Paintbrush className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate max-w-full">Poser</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeToolMode('paint')}
                    aria-pressed={toolMode === 'paint'}
                    title={`Peindre (${TOOL_SHORTCUTS.paint})`}
                    className={`relative aspect-square w-full flex flex-col items-center justify-center gap-1 p-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                      toolMode === 'paint'
                        ? 'bg-white text-[#1D4ED8] shadow-xs'
                        : 'text-[#475569] hover:text-[#14181F]'
                    }`}
                  >
                    <kbd
                      aria-hidden="true"
                      className={`hidden md:inline-block absolute top-1 right-1 px-1 py-0.5 rounded text-[9px] font-mono-num leading-none ${
                        toolMode === 'paint'
                          ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                          : 'bg-[#E2E8F0]/75 text-[#64748B]'
                      }`}
                    >
                      {TOOL_SHORTCUTS.paint}
                    </kbd>
                    <PaintBucket className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate max-w-full">Peindre</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeToolMode('select')}
                    aria-pressed={toolMode === 'select'}
                    title={`Sélection (${TOOL_SHORTCUTS.select})`}
                    className={`relative aspect-square w-full flex flex-col items-center justify-center gap-1 p-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                      toolMode === 'select'
                        ? 'bg-white text-[#1D4ED8] shadow-xs'
                        : 'text-[#475569] hover:text-[#14181F]'
                    }`}
                  >
                    <kbd
                      aria-hidden="true"
                      className={`hidden md:inline-block absolute top-1 right-1 px-1 py-0.5 rounded text-[9px] font-mono-num leading-none ${
                        toolMode === 'select'
                          ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                          : 'bg-[#E2E8F0]/75 text-[#64748B]'
                      }`}
                    >
                      {TOOL_SHORTCUTS.select}
                    </kbd>
                    <MousePointer2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate max-w-full">Sélection</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeToolMode('erase')}
                    aria-pressed={toolMode === 'erase'}
                    title={`Gomme (${TOOL_SHORTCUTS.erase})`}
                    className={`relative aspect-square w-full flex flex-col items-center justify-center gap-1 p-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                      toolMode === 'erase'
                        ? 'bg-white text-[#DC2626] shadow-xs'
                        : 'text-[#475569] hover:text-[#14181F]'
                    }`}
                  >
                    <kbd
                      aria-hidden="true"
                      className={`hidden md:inline-block absolute top-1 right-1 px-1 py-0.5 rounded text-[9px] font-mono-num leading-none ${
                        toolMode === 'erase'
                          ? 'bg-[#FEF2F2] text-[#DC2626]'
                          : 'bg-[#E2E8F0]/75 text-[#64748B]'
                      }`}
                    >
                      {TOOL_SHORTCUTS.erase}
                    </kbd>
                    <Eraser className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate max-w-full">Gomme</span>
                  </button>
                </div>

                {toolMode === 'paint' && (
                  <p className="text-[11px] text-[#475569] leading-snug">
                    Cliquez ou glissez sur les perles posées pour changer leur couleur.
                  </p>
                )}

                {toolMode === 'select' && (
                  <p className="text-[11px] text-[#475569] leading-snug">
                    Glissez pour une zone, cliquez pour 1 case (Ctrl+Maj pour ajouter).
                  </p>
                )}

                {isMobileOrTablet && (
                  <p className="text-[11px] text-[#64748B] leading-snug">
                    Touchez Outils pour passer à l’outil suivant · Maintenez pour ouvrir cette liste.
                  </p>
                )}
              </section>
            )}

            {openSheet === 'shapes' && (
              <section aria-labelledby="shapes-heading" className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span id="shapes-heading" className="text-[11px] text-[#64748B]">
                    Choisir une perle
                  </span>
                  <span className="text-[11px] text-[#64748B]">1 par case</span>
                </div>

                <div className="grid grid-rows-2 grid-flow-col auto-cols-[92px] gap-2 overflow-x-auto p-0.5 pb-1.5">
                  {SHAPE_CATALOG.map((shapeDef) => {
                    const isActive = activeShape === shapeDef.id;
                    return (
                      <button
                        key={shapeDef.id}
                        type="button"
                        onClick={() => onSelectShape(shapeDef.id)}
                        aria-pressed={isActive}
                        className={`group flex flex-col items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg transition-all focus-visible:outline-2 focus-visible:outline-[#1D4ED8] ${
                          isActive
                            ? 'bg-[#EFF6FF] text-[#1D4ED8] ring-2 ring-[#1D4ED8]/35'
                            : 'bg-[#F8FAFC] hover:bg-[#EFF6FF]/60'
                        }`}
                      >
                        <svg
                          width="24"
                          height="24"
                          viewBox="-16 -16 32 32"
                          aria-hidden="true"
                        >
                          <path
                            d={getShapeSvgPath(shapeDef.id, 22)}
                            fill={isActive ? activeColor : '#334155'}
                            stroke="rgba(15,23,42,0.22)"
                            strokeWidth="1.2"
                          />
                        </svg>
                        <span className="text-[11px] font-medium text-[#14181F]">
                          {shapeDef.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {openSheet === 'colors' && (
              <section aria-labelledby="bead-color-heading" className="space-y-2.5">
                <span id="bead-color-heading" className="sr-only">
                  Couleur de perle
                </span>
                <BeadColorPalette
                  color={activeColor}
                  onChange={(hex) => onSelectColor(hex)}
                  ariaLabelPrefix="Couleur de perle"
                />
              </section>
            )}

            {openSheet === 'inventory' && (
              <section aria-labelledby="inventory-heading" className="space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 id="inventory-heading" className="font-display text-xs font-semibold text-[#14181F]">
                      Perles utilisées
                    </h3>
                    <p className="font-mono-num text-[11px] text-[#64748B]">
                      {items.length} élément{items.length > 1 ? 's' : ''} · {activeCellCount} cases actives
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenSheet(null);
                      onOpenTemplates();
                    }}
                    className="text-[11px] font-medium text-[#1D4ED8] hover:underline"
                  >
                    Patrons
                  </button>
                </div>

                {items.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearGrid}
                    className="w-full py-1.5 px-3 rounded-md bg-[#FEF2F2] text-xs font-medium text-[#DC2626] hover:bg-[#FEE2E2] transition-colors"
                  >
                    Vider toute la grille
                  </button>
                )}

                {inventory.length === 0 ? (
                  <div className="py-6 px-3 text-center rounded-lg bg-[#F5F6F8]">
                    <p className="text-xs text-[#475569] mb-3">
                      Aucune perle posée sur ce patron.
                    </p>
                    <button
                      type="button"
                      onClick={() => setOpenSheet('tools')}
                      className="px-3 py-1.5 rounded-md text-xs font-medium bg-[#1D4ED8] text-white hover:bg-[#1E40AF]"
                    >
                      Poser des perles
                    </button>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <h4 className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wide">
                      Récapitulatif par type
                    </h4>
                    <ul className="space-y-1">
                      {inventory.map((entry) => (
                        <li
                          key={entry.key}
                          className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-md bg-[#F5F6F8] text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {entry.kind === 'shape' ? (
                              <svg width="16" height="16" viewBox="-12 -12 24 24" className="shrink-0" aria-hidden="true">
                                <path
                                  d={getShapeSvgPath(entry.shape ?? 'circle', 16)}
                                  fill={entry.color}
                                  stroke="rgba(15,23,42,0.22)"
                                  strokeWidth="1"
                                />
                              </svg>
                            ) : (
                              <span className="w-4 h-4 rounded-sm bg-[#1D4ED8]/15 shrink-0" />
                            )}
                            <span className="truncate text-[#14181F] font-medium">
                              {entry.label}
                            </span>
                          </div>
                          <span className="font-mono-num text-xs font-semibold text-[#1D4ED8] shrink-0">
                            ×{entry.count}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )}
          </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Android Material-Style Bottom Navigation Bar */}
      <nav
        aria-label="Barre de navigation des outils"
        className="pointer-events-auto w-full bg-white/95 backdrop-blur-md shadow-[0_-6px_28px_rgba(15,23,42,0.09)] sm:rounded-t-2xl px-1.5 sm:px-3 pt-1.5 pb-2 grid grid-cols-5 gap-1"
      >
        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          onPointerDown={(e) => {
            if (!isMobileOrTablet || (e.pointerType === 'mouse' && e.button !== 0)) {
              return;
            }
            clearLongPressTimer();
            longPressTriggeredRef.current = false;
            pressOriginRef.current = { x: e.clientX, y: e.clientY };
            setIsPressingTools(true);
            longPressTimerRef.current = window.setTimeout(() => {
              longPressTriggeredRef.current = true;
              setIsPressingTools(false);
              setCycledToolHint(null);
              setOpenSheet('tools');
              if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                try {
                  navigator.vibrate(12);
                } catch {
                  // Ignore vibration denial
                }
              }
            }, 420);
          }}
          onPointerMove={(e) => {
            if (!pressOriginRef.current || longPressTimerRef.current === null) return;
            const dist = Math.hypot(
              e.clientX - pressOriginRef.current.x,
              e.clientY - pressOriginRef.current.y
            );
            if (dist > 10) {
              clearLongPressTimer();
              setIsPressingTools(false);
            }
          }}
          onPointerUp={() => {
            clearLongPressTimer();
            setIsPressingTools(false);
            pressOriginRef.current = null;
          }}
          onPointerCancel={() => {
            clearLongPressTimer();
            setIsPressingTools(false);
            pressOriginRef.current = null;
          }}
          onPointerLeave={() => {
            clearLongPressTimer();
            setIsPressingTools(false);
          }}
          onContextMenu={(e) => {
            if (isMobileOrTablet) {
              e.preventDefault();
            }
          }}
          onClick={() => {
            clearLongPressTimer();
            setIsPressingTools(false);
            if (longPressTriggeredRef.current) {
              longPressTriggeredRef.current = false;
              return;
            }
            if (isMobileOrTablet) {
              const nextMode = getNextToolMode(toolMode);
              onChangeToolMode(nextMode);
              if (openSheet && openSheet !== 'tools') {
                setOpenSheet(null);
              }
              showCycledHint(nextMode);
              return;
            }
            toggleSheet('tools');
          }}
          aria-expanded={openSheet === 'tools'}
          aria-label={
            isMobileOrTablet
              ? `Outils (${TOOL_LABELS[toolMode]}) — toucher pour changer, maintenir pour la liste`
              : `Outils (${TOOL_LABELS[toolMode]})`
          }
          title={
            isMobileOrTablet
              ? 'Touchez pour passer à l’outil suivant · Maintenez pour afficher la liste'
              : 'Outils'
          }
          data-testid="nav-tab-tools"
          className="relative group flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition-colors touch-manipulation select-none"
        >
          <AnimatePresence>
            {isMobileOrTablet && cycledToolHint && (
              <motion.span
                key={cycledToolHint}
                initial={{ opacity: 0, y: 6, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.94 }}
                transition={{ duration: 0.16 }}
                className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-md bg-[#14181F] text-white text-[10px] font-medium whitespace-nowrap shadow-md"
              >
                {TOOL_LABELS[cycledToolHint]}
              </motion.span>
            )}
          </AnimatePresence>
          <span
            className={`relative w-12 sm:w-14 h-7 rounded-full flex items-center justify-center transition-all ${
              openSheet === 'tools'
                ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                : toolMode === 'erase'
                  ? 'bg-[#FEF2F2] text-[#DC2626]'
                  : 'bg-[#EFF6FF]/75 text-[#1D4ED8] group-hover:bg-[#DBEAFE]/70'
            } ${isPressingTools ? 'ring-2 ring-[#1D4ED8]/45 scale-95' : ''}`}
          >
            {renderActiveToolIcon()}
            <span
              aria-hidden="true"
              className="hidden md:inline-block absolute -top-0.5 -right-0.5 px-1 rounded-full bg-white text-[9px] font-mono-num font-semibold text-[#475569] shadow-xs leading-tight"
            >
              {TOOL_SHORTCUTS[toolMode]}
            </span>
          </span>
          <span
            className={`text-[11px] font-medium leading-tight ${
              openSheet === 'tools' ? 'text-[#1D4ED8] font-semibold' : 'text-[#334155]'
            }`}
          >
            Outils
          </span>
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          onClick={() => toggleSheet('shapes')}
          aria-expanded={openSheet === 'shapes'}
          data-testid="nav-tab-shapes"
          className="group flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition-colors"
        >
          <span
            className={`w-12 sm:w-14 h-7 rounded-full flex items-center justify-center transition-colors ${
              openSheet === 'shapes'
                ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                : 'text-[#334155] group-hover:bg-[#F1F5F9]'
            }`}
          >
            <svg width="17" height="17" viewBox="-14 -14 28 28" aria-hidden="true">
              <path
                d={getShapeSvgPath(activeShape, 20)}
                fill={activeColor}
                stroke="rgba(15,23,42,0.22)"
                strokeWidth="1.2"
              />
            </svg>
          </span>
          <span
            className={`text-[11px] font-medium leading-tight ${
              openSheet === 'shapes' ? 'text-[#1D4ED8] font-semibold' : 'text-[#334155]'
            }`}
          >
            Formes
          </span>
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          onClick={() => toggleSheet('colors')}
          aria-expanded={openSheet === 'colors'}
          data-testid="nav-tab-colors"
          className="group flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition-colors"
        >
          <span
            className={`w-12 sm:w-14 h-7 rounded-full flex items-center justify-center transition-colors ${
              openSheet === 'colors'
                ? 'bg-[#DBEAFE]'
                : 'group-hover:bg-[#F1F5F9]'
            }`}
          >
            <span
              className="w-4 h-4 rounded-full shadow-[inset_0_0_0_1px_rgba(15,23,42,0.18)]"
              style={{ backgroundColor: activeColor }}
              aria-hidden="true"
            />
          </span>
          <span
            className={`text-[11px] font-medium leading-tight ${
              openSheet === 'colors' ? 'text-[#1D4ED8] font-semibold' : 'text-[#334155]'
            }`}
          >
            Couleurs
          </span>
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          onClick={() => {
            setOpenSheet(null);
            onImportClick();
          }}
          title="Importer PNG, JPG ou SVG"
          data-testid="nav-action-import"
          className="group flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition-colors"
        >
          <span className="w-12 sm:w-14 h-7 rounded-full flex items-center justify-center transition-colors text-[#1D4ED8] group-hover:bg-[#EFF6FF]">
            <ImagePlus className="w-4 h-4" aria-hidden="true" />
          </span>
          <span className="text-[11px] font-medium leading-tight text-[#334155]">
            Importer
          </span>
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          onClick={() => toggleSheet('inventory')}
          aria-expanded={openSheet === 'inventory'}
          data-testid="nav-tab-inventory"
          className="group flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition-colors"
        >
          <span
            className={`relative w-12 sm:w-14 h-7 rounded-full flex items-center justify-center transition-colors ${
              openSheet === 'inventory'
                ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                : 'text-[#475569] group-hover:bg-[#F1F5F9]'
            }`}
          >
            <ListChecks className="w-4 h-4" aria-hidden="true" />
          </span>
          <span
            className={`text-[11px] font-medium leading-tight ${
              openSheet === 'inventory' ? 'text-[#1D4ED8] font-semibold' : 'text-[#334155]'
            }`}
          >
            Inventaire
          </span>
        </motion.button>
      </nav>
    </aside>
  );
};
