import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Eraser,
  FlipHorizontal2,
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
  MirrorDirection,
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

type BottomSheetTab = 'tools' | 'shapes' | 'colors' | 'mirror' | 'inventory';

interface LeftLibraryPanelProps {
  toolMode: BeadToolMode;
  activeShape: ShapeKind;
  activeColor: string;
  colorHistory?: string[];
  mirrorEnabled: boolean;
  mirrorDirection: MirrorDirection | null;
  items: BeadItem[];
  activeCellCount: number;
  onChangeToolMode: (mode: BeadToolMode) => void;
  onSelectShape: (shape: ShapeKind) => void;
  onSelectColor: (color: string) => void;
  onToggleMirror: (enabled: boolean) => void;
  onSelectMirrorDirection: (direction: MirrorDirection) => void;
  onClearGrid: () => void;
  onImportClick: () => void;
  onOpenTemplates: () => void;
}

const SHEET_TITLES: Record<BottomSheetTab, string> = {
  tools: 'Outil actif',
  shapes: 'Formes de perles',
  colors: 'Couleur de perle',
  mirror: 'Miroir',
  inventory: 'Inventaire des perles',
};

const MirrorDirectionGlyph: React.FC<{ direction: MirrorDirection }> = ({
  direction,
}) => {
  const isHorizontal = direction === 'left' || direction === 'right';
  const sourceRect =
    direction === 'left'
      ? { x: 3, y: 3, width: 13, height: 26 }
      : direction === 'right'
        ? { x: 16, y: 3, width: 13, height: 26 }
        : direction === 'top'
          ? { x: 3, y: 3, width: 26, height: 13 }
          : { x: 3, y: 16, width: 26, height: 13 };
  const arrowPoints =
    direction === 'left'
      ? '20,14 26,16 20,18'
      : direction === 'right'
        ? '12,14 6,16 12,18'
        : direction === 'top'
          ? '14,20 16,26 18,20'
          : '14,12 16,6 18,12';

  return (
    <svg viewBox="0 0 32 32" className="w-7 h-7" aria-hidden="true">
      <rect
        x="2.5"
        y="2.5"
        width="27"
        height="27"
        rx="5"
        fill="#F8FAFC"
        stroke="#CBD5E1"
        strokeWidth="1.2"
      />
      <rect {...sourceRect} fill="rgba(245, 158, 11, 0.30)" />
      {isHorizontal ? (
        <line
          x1="16"
          y1="3"
          x2="16"
          y2="29"
          stroke="#F59E0B"
          strokeWidth="1.4"
          strokeDasharray="3 2"
        />
      ) : (
        <line
          x1="3"
          y1="16"
          x2="29"
          y2="16"
          stroke="#F59E0B"
          strokeWidth="1.4"
          strokeDasharray="3 2"
        />
      )}
      <polygon points={arrowPoints} fill="#F59E0B" />
    </svg>
  );
};

const MIRROR_DIRECTIONS: Array<{
  id: MirrorDirection;
  label: string;
}> = [
  { id: 'top', label: 'Haut' },
  { id: 'bottom', label: 'Bas' },
  { id: 'left', label: 'Gauche' },
  { id: 'right', label: 'Droite' },
];

export const LeftLibraryPanel: React.FC<LeftLibraryPanelProps> = ({
  toolMode,
  activeShape,
  activeColor,
  colorHistory,
  mirrorEnabled,
  mirrorDirection,
  items,
  activeCellCount,
  onChangeToolMode,
  onSelectShape,
  onSelectColor,
  onToggleMirror,
  onSelectMirrorDirection,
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

          <div className="px-4 pb-4 pt-1 overflow-y-auto  space-y-4">
            {openSheet === 'tools' && (
              <section aria-labelledby="tool-mode-heading" className="space-y-2.5  ">
                

                <div className="grid grid-cols-4      rounded-xl">
                  <button
                    type="button"
                    onClick={() => onChangeToolMode('draw')}
                    aria-pressed={toolMode === 'draw'}
                    title={`Poser (${TOOL_SHORTCUTS.draw})`}
                    className={`relative aspect-square w-full flex flex-col items-center justify-center gap-1  rounded-lg text-[11px] font-medium transition-colors ${
                      toolMode === 'draw'
                        ? 'bg-white text-[#1D4ED8]'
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
                        ? 'bg-white text-[#1D4ED8]'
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
                        ? 'bg-white text-[#1D4ED8]'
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
                        ? 'bg-white text-[#DC2626]'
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
 
              </section>
            )}

            {openSheet === 'shapes' && (
              <section aria-labelledby="shapes-heading" className="space-y-2.5">
                 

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
                  historySwatches={colorHistory}
                  onChange={(hex) => onSelectColor(hex)}
                  ariaLabelPrefix="Couleur de perle"
                />
              </section>
            )}

            {openSheet === 'mirror' && (
              <section aria-labelledby="mirror-heading" className="space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 id="mirror-heading" className="font-display text-xs font-semibold text-[#14181F]">
                      Miroir
                    </h3>
                    <p className="text-[11px] text-[#64748B] leading-snug mt-0.5">
                      Reproduire les perles de l’autre côté de l’axe central.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={mirrorEnabled}
                    aria-label="Activer le mode miroir"
                    data-testid="mirror-switch"
                    onClick={() => onToggleMirror(!mirrorEnabled)}
                    className={`relative w-10 h-6 rounded-full transition-colors shrink-0 ${
                      mirrorEnabled ? 'bg-[#1D4ED8]' : 'bg-[#CBD5E1]'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${
                        mirrorEnabled ? 'left-[18px]' : 'left-0.5'
                      }`}
                    />
                  </button>
                </div>

                {mirrorEnabled && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      {MIRROR_DIRECTIONS.map((dir) => {
                        const isActive = mirrorDirection === dir.id;
                        return (
                          <button
                            key={dir.id}
                            type="button"
                            onClick={() => onSelectMirrorDirection(dir.id)}
                            aria-pressed={isActive}
                            data-testid={`mirror-dir-${dir.id}`}
                            className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-medium transition-colors ${
                              isActive
                                ? 'bg-[#EFF6FF] text-[#1D4ED8] ring-1 ring-[#1D4ED8]/30'
                                : 'bg-[#F8FAFC] text-[#475569] hover:bg-[#F1F5F9] hover:text-[#14181F]'
                            }`}
                          >
                            <MirrorDirectionGlyph direction={dir.id} />
                            <span>{dir.label}</span>
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-[#64748B] leading-snug">
                      {mirrorDirection
                        ? 'La zone ambrée montre où les perles seront reproduites. Déplacez la ligne pointillée pour ajuster l’axe.'
                        : 'Choisissez un côté : les perles existantes seront reproduites en miroir et les nouvelles poses suivront la symétrie.'}
                    </p>
                  </>
                )}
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
        className="pointer-events-auto w-full bg-white/95 backdrop-blur-md shadow-[0_-6px_28px_rgba(15,23,42,0.09)] sm:rounded-t-2xl px-1.5 sm:px-3 pt-1.5 pb-2 grid grid-cols-6 gap-1"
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
              className="hidden md:inline-block absolute -top-0.5 -right-0.5 px-1 rounded-full bg-white text-[9px] font-mono-num font-semibold text-[#475569] leading-tight"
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
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" className="text-current">
              <path d="M12 3L13.9101 4.87147L16.5 4.20577L17.2184 6.78155L19.7942 7.5L19.1285 10.0899L21 12L19.1285 13.9101L19.7942 16.5L17.2184 17.2184L16.5 19.7942L13.9101 19.1285L12 21L10.0899 19.1285L7.5 19.7942L6.78155 17.2184L4.20577 16.5L4.87147 13.9101L3 12L4.87147 10.0899L4.20577 7.5L6.78155 6.78155L7.5 4.20577L10.0899 4.87147L12 3Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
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
          onClick={() => toggleSheet('mirror')}
          aria-expanded={openSheet === 'mirror'}
          data-testid="nav-tab-mirror"
          className="group flex flex-col items-center justify-center gap-0.5 py-1 rounded-xl transition-colors"
        >
          <span
            className={`w-12 sm:w-14 h-7 rounded-full flex items-center justify-center transition-colors ${
              openSheet === 'mirror'
                ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                : mirrorEnabled
                  ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'text-[#334155] group-hover:bg-[#F1F5F9]'
            }`}
          >
            <FlipHorizontal2 className="w-4 h-4" aria-hidden="true" />
          </span>
          <span
            className={`text-[11px] font-medium leading-tight ${
              openSheet === 'mirror' ? 'text-[#1D4ED8] font-semibold' : 'text-[#334155]'
            }`}
          >
            Miroir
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
