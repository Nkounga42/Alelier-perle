import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ClipboardCopy,
  CopyPlus,
  FolderOpen,
  ImagePlus,
  LayoutGrid,
  List,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Settings,
  Share2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ProjectState, SavedProjectEntry, WeavingType } from '../types/studio';
import {
  buildColorFilterString,
  encodeSharedProjectToken,
  filterProjectsByQuery,
  getShapeSvgPath,
  getTemplateById,
  isPatronCellActive,
} from '../utils/patternEngine';
import ai_logo from '../../public/assets/ai_logo.png';

interface ProjectsHomeViewProps {
  projects: SavedProjectEntry[];
  weavingType: WeavingType;
  onChangeWeavingType: (weavingType: WeavingType) => void;
  onOpenProject: (entry: SavedProjectEntry) => void;
  onNewProjectClick: () => void;
  onImportNewProjectClick: () => void;
  onOpenAiAssistant?: () => void;
  onOpenSettings?: () => void;
  onRenameProject: (id: string, nextName: string) => void;
  onCopyProject: (entry: SavedProjectEntry) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onNotify: (msg: string) => void;
}

interface ActiveContextMenuState {
  entry: SavedProjectEntry;
  x: number;
  y: number;
}

const CONTEXT_MENU_WIDTH = 188;
const CONTEXT_MENU_HEIGHT = 216;

function clampMenuCoords(rawX: number, rawY: number): { x: number; y: number } {
  if (typeof window === 'undefined') return { x: rawX, y: rawY };
  const pad = 12;
  const maxX = Math.max(pad, window.innerWidth - CONTEXT_MENU_WIDTH - pad);
  const maxY = Math.max(pad, window.innerHeight - CONTEXT_MENU_HEIGHT - pad);
  return {
    x: Math.min(Math.max(pad, rawX), maxX),
    y: Math.min(Math.max(pad, rawY), maxY),
  };
}

export const ProjectsHomeView: React.FC<ProjectsHomeViewProps> = ({
  projects,
  weavingType,
  onChangeWeavingType,
  onOpenProject,
  onNewProjectClick,
  onImportNewProjectClick,
  onOpenAiAssistant,
  onOpenSettings,
  onRenameProject,
  onCopyProject,
  onDuplicateProject,
  onDeleteProject,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const [contextMenu, setContextMenu] = useState<ActiveContextMenuState | null>(null);
  const [renameTarget, setRenameTarget] = useState<SavedProjectEntry | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [shareTarget, setShareTarget] = useState<SavedProjectEntry | null>(null);
  const [shareLinkCopied, setShareLinkCopied] = useState(false);

  const renameInputRef = useRef<HTMLInputElement | null>(null);

  const filteredProjects = useMemo(
    () => filterProjectsByQuery(projects, searchQuery),
    [projects, searchQuery]
  );

  const hasSearch = searchQuery.trim().length > 0;

  useEffect(() => {
    if (!contextMenu && !renameTarget && !shareTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setContextMenu(null);
        setRenameTarget(null);
        setShareTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [contextMenu, renameTarget, shareTarget]);

  useEffect(() => {
    if (renameTarget) {
      window.setTimeout(() => {
        renameInputRef.current?.focus();
        renameInputRef.current?.select();
      }, 10);
    }
  }, [renameTarget]);

  const openMenuAtButton = (
    entry: SavedProjectEntry,
    e: React.MouseEvent<HTMLButtonElement>
  ) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const coords = clampMenuCoords(
      rect.right - CONTEXT_MENU_WIDTH,
      rect.bottom + 6
    );
    setContextMenu((prev) =>
      prev && prev.entry.id === entry.id ? null : { entry, ...coords }
    );
  };

  const openMenuAtPointer = (
    entry: SavedProjectEntry,
    e: React.MouseEvent<HTMLElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const coords = clampMenuCoords(e.clientX, e.clientY);
    setContextMenu({ entry, ...coords });
  };

  const shareUrl = useMemo(() => {
    if (!shareTarget || typeof window === 'undefined') return '';
    const token = encodeSharedProjectToken(shareTarget);
    return `${window.location.origin}${window.location.pathname}#partage=${token}`;
  }, [shareTarget]);

  const handleCopyShareLink = async () => {
    if (!shareUrl) return;
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const el = document.createElement('textarea');
        el.value = shareUrl;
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
      setShareLinkCopied(true);
      onNotify('Lien de partage copié dans le presse-papiers.');
      window.setTimeout(() => setShareLinkCopied(false), 2000);
    } else {
      onNotify('Impossible de copier le lien.');
    }
  };

  const handleNativeShare = async () => {
    if (!shareTarget || !shareUrl || !navigator.share) return;
    try {
      await navigator.share({
        title: shareTarget.name,
        text: `Découvrez le patron de perlage « ${shareTarget.name} » sur Atelier Trame.`,
        url: shareUrl,
      });
      setShareTarget(null);
    } catch {
      // User dismissed share sheet cleanly
    }
  };

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-white text-[#14181F]">
      {/* Studio Home Header */}
      <header className="shrink-0 bg-white z-10 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-display text-base sm:text-lg font-bold tracking-tight text-[#14181F] whitespace-nowrap">
            Atelier Trame
          </span>
          <span className="hidden lg:inline text-xs text-[#64748B] pl-2 truncate">
            Studio de création de patrons et motifs de perlage
          </span>
        </div>

        <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
       

          {onOpenAiAssistant && (
            <button
              type="button"
              onClick={onOpenAiAssistant}
              aria-label="Créer avec l'IA"
              title="Créer un design avec l'IA"
              data-testid="home-ai-button"
              style={{
                background:
                  'radial-gradient(100% 100% at 100% 0%, #89E5FF 0%, #5468FF 100%)',
              }}
              className="inline-flex items-center justify-center gap-1.5 p-2 md:px-3.5 md:py-2 rounded-lg text-xs font-semibold text-white shadow-xs hover:brightness-105 active:brightness-95 transition-all whitespace-nowrap"
            >
              <img src={ai_logo} width={20}/>
              
              <span className="hidden md:inline">Créer avec l’IA</span>
            </button>
          )}

          <button
            type="button"
            onClick={onImportNewProjectClick}
            aria-label="Importer une image"
            title="Importer une image"
            className="inline-flex items-center justify-center gap-1.5 p-2 md:px-3 md:py-2 rounded-lg text-xs font-medium text-[#1D4ED8] md:text-[#14181F] bg-transparent hover:bg-[#F5F6F8] md:bg-[#F5F6F8] md:hover:bg-[#E9ECF2] transition-colors whitespace-nowrap"
          >
            <ImagePlus className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
            <span className="hidden md:inline">Importer une image</span>
          </button>

          <button
            type="button"
            onClick={onNewProjectClick}
            aria-label="Nouveau projet"
            title="Nouveau projet"
            className="inline-flex items-center justify-center gap-1.5 p-2 md:px-4 md:py-2 rounded-lg text-xs font-semibold text-[#1D4ED8] bg-transparent hover:bg-[#EFF6FF] md:text-white md:bg-[#1D4ED8] md:hover:bg-[#1E40AF] transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span className="hidden md:inline">Nouveau projet</span>
          </button>
             {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Paramètres et clés API"
              title="Paramètres et clés API"
              data-testid="home-settings-button"
              className="inline-flex items-center justify-center gap-1.5 p-2 md:px-3 md:py-2 rounded-lg text-xs font-medium text-[#334155] bg-transparent hover:bg-[#F5F6F8] md:bg-[#F5F6F8] md:hover:bg-[#E9ECF2] transition-colors whitespace-nowrap"
            >
              <Settings className="w-4 h-4 text-[#475569]" aria-hidden="true" />
              <span className="hidden lg:inline">Paramètres</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Projects Gallery */}
      <main className="flex-1 overflow-y-auto bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-9 space-y-5">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#14181F]">
              Projets précédents
            </h1>
            <p className="text-xs sm:text-sm text-[#475569] mt-1">
              Cliquez sur un projet pour l’ouvrir ou utilisez le menu pour gérer vos patrons.
            </p>
          </div>

          {projects.length > 0 && (
            <div className="flex flex-row items-center justify-between gap-2 sm:gap-3">
              {/* Search Bar */}
              <div className="relative flex-1 min-w-0 md:max-w-md">
                <Search
                  className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher un projet ou un patron..."
                  aria-label="Rechercher un projet"
                  data-testid="projects-search-input"
                  className="w-full bg-[#F5F6F8] rounded-lg pl-9 pr-9 py-2 text-xs sm:text-sm text-[#14181F] placeholder:text-[#94A3B8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 transition-shadow"
                />
                {hasSearch && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Effacer la recherche"
                    data-testid="projects-search-clear"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#64748B] hover:text-[#14181F] hover:bg-[#F1F5F9] transition-colors"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Grid / List View Switcher (Desktop only) */}
              <div
                role="group"
                aria-label="Mode d'affichage des projets"
                className="hidden md:inline-flex items-center p-1 bg-[#F5F6F8] rounded-lg shrink-0"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-pressed={viewMode === 'grid'}
                  aria-label="Affichage en grille"
                  title="Grille"
                  data-testid="view-mode-grid"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    viewMode === 'grid'
                      ? 'bg-[#1D4ED8] text-white shadow-xs'
                      : 'text-[#475569] hover:text-[#14181F] hover:bg-[#F1F5F9]'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Grille</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-pressed={viewMode === 'list'}
                  aria-label="Affichage en liste"
                  title="Liste"
                  data-testid="view-mode-list"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    viewMode === 'list'
                      ? 'bg-[#1D4ED8] text-white shadow-xs'
                      : 'text-[#475569] hover:text-[#14181F] hover:bg-[#F1F5F9]'
                  }`}
                >
                  <List className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Liste</span>
                </button>
              </div>
            </div>
          )}

          {projects.length === 0 ? (
            <div className="bg-white rounded-2xl p-10 text-center max-w-lg mx-auto space-y-4 shadow-sm">
              <div className="w-11 h-11 rounded-full bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center mx-auto">
                <FolderOpen className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-base font-semibold text-[#14181F]">
                  Aucun projet enregistré
                </h2>
                <p className="text-xs text-[#64748B]">
                  Créez votre premier patron de perlage à partir d’un gabarit ou importez une image à pixeliser.
                </p>
              </div>
              <button
                type="button"
                onClick={onNewProjectClick}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] transition-colors"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Créer un premier projet</span>
              </button>
            </div>
          ) : filteredProjects.length === 0 ? (
            <div
              data-testid="projects-empty-search"
              className="bg-white rounded-2xl p-10 text-center max-w-lg mx-auto space-y-4 shadow-sm"
            >
              <div className="w-11 h-11 rounded-full bg-[#F1F5F9] text-[#475569] flex items-center justify-center mx-auto">
                <Search className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-base font-semibold text-[#14181F]">
                  Aucun résultat pour « {searchQuery.trim()} »
                </h2>
                <p className="text-xs text-[#64748B]">
                  Essayez un autre nom de projet ou un autre type de patron.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] transition-colors"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Réinitialiser la recherche</span>
              </button>
            </div>
          ) : viewMode === 'grid' ? (
            <div
              data-testid="projects-grid"
              className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5"
            >
              {filteredProjects.map((entry) => (
                <ProjectCard
                  key={entry.id}
                  entry={entry}
                  isMenuOpen={contextMenu?.entry.id === entry.id}
                  onOpen={() => onOpenProject(entry)}
                  onOpenMenuButton={(e) => openMenuAtButton(entry, e)}
                  onContextMenu={(e) => openMenuAtPointer(entry, e)}
                />
              ))}
            </div>
          ) : (
            <div data-testid="projects-list" className="flex flex-col gap-3">
              {filteredProjects.map((entry) => (
                <ProjectListItem
                  key={entry.id}
                  entry={entry}
                  isMenuOpen={contextMenu?.entry.id === entry.id}
                  onOpen={() => onOpenProject(entry)}
                  onOpenMenuButton={(e) => openMenuAtButton(entry, e)}
                  onContextMenu={(e) => openMenuAtPointer(entry, e)}
                />
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Project Context Menu Overlay */}
      <AnimatePresence>
        {contextMenu && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={(e) => {
                e.stopPropagation();
                setContextMenu(null);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setContextMenu(null);
              }}
              aria-hidden="true"
            />
            <motion.div
              role="menu"
              aria-label={`Actions pour ${contextMenu.entry.name}`}
              data-testid="project-context-menu"
              initial={{ opacity: 0, scale: 0.94, y: -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: -4 }}
              transition={{ type: 'spring', stiffness: 450, damping: 30 }}
              style={{
                left: `${contextMenu.x}px`,
                top: `${contextMenu.y}px`,
                width: `${CONTEXT_MENU_WIDTH}px`,
              }}
              className="fixed z-50 bg-white rounded-xl shadow-xl py-1.5 text-xs text-[#14181F]"
            >
            <button
              type="button"
              role="menuitem"
              data-testid="context-menu-rename"
              onClick={() => {
                setRenameTarget(contextMenu.entry);
                setRenameDraft(contextMenu.entry.name);
                setContextMenu(null);
              }}
              className="w-full px-3 py-2 flex items-center gap-2.5 text-left hover:bg-[#F1F5F9] transition-colors"
            >
              <Pencil className="w-3.5 h-3.5 text-[#475569]" aria-hidden="true" />
              <span>Renommer</span>
            </button>

            <button
              type="button"
              role="menuitem"
              data-testid="context-menu-copy"
              onClick={() => {
                onCopyProject(contextMenu.entry);
                setContextMenu(null);
              }}
              className="w-full px-3 py-2 flex items-center gap-2.5 text-left hover:bg-[#F1F5F9] transition-colors"
            >
              <ClipboardCopy className="w-3.5 h-3.5 text-[#475569]" aria-hidden="true" />
              <span>Copier</span>
            </button>

            <button
              type="button"
              role="menuitem"
              data-testid="context-menu-duplicate"
              onClick={() => {
                onDuplicateProject(contextMenu.entry.id);
                setContextMenu(null);
              }}
              className="w-full px-3 py-2 flex items-center gap-2.5 text-left hover:bg-[#F1F5F9] transition-colors"
            >
              <CopyPlus className="w-3.5 h-3.5 text-[#475569]" aria-hidden="true" />
              <span>Dupliquer</span>
            </button>

            <button
              type="button"
              role="menuitem"
              data-testid="context-menu-share"
              onClick={() => {
                setShareTarget(contextMenu.entry);
                setShareLinkCopied(false);
                setContextMenu(null);
              }}
              className="w-full px-3 py-2 flex items-center gap-2.5 text-left hover:bg-[#F1F5F9] transition-colors"
            >
              <Share2 className="w-3.5 h-3.5 text-[#475569]" aria-hidden="true" />
              <span>Partager</span>
            </button>

            <div className="my-1.5 h-px bg-[#F1F5F9]" role="separator" />

            <button
              type="button"
              role="menuitem"
              data-testid="context-menu-delete"
              onClick={() => {
                onDeleteProject(contextMenu.entry.id);
                setContextMenu(null);
              }}
              className="w-full px-3 py-2 flex items-center gap-2.5 text-left text-[#DC2626] hover:bg-[#FEF2F2] transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Supprimer</span>
            </button>
          </motion.div>
        </>
        )}
      </AnimatePresence>

      {/* Rename Project Modal */}
      <AnimatePresence>
        {renameTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
            onClick={() => setRenameTarget(null)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="rename-project-title"
              data-testid="rename-project-modal"
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ type: 'spring', stiffness: 400, damping: 28 }}
              className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden"
            >
            <div className="px-5 pt-5 pb-2 flex items-center justify-between">
              <h2
                id="rename-project-title"
                className="font-display text-base font-semibold text-[#14181F]"
              >
                Renommer le projet
              </h2>
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                aria-label="Fermer"
                className="p-1 rounded-md text-[#64748B] hover:text-[#14181F] hover:bg-[#F1F5F9] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!renameDraft.trim()) return;
                onRenameProject(renameTarget.id, renameDraft);
                setRenameTarget(null);
              }}
              className="px-5 pb-5 pt-2 space-y-4"
            >
              <div className="space-y-1.5">
                <label
                  htmlFor="rename-project-input"
                  className="block text-xs font-medium text-[#475569]"
                >
                  Nouveau nom du projet
                </label>
                <input
                  ref={renameInputRef}
                  id="rename-project-input"
                  data-testid="rename-project-input"
                  type="text"
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  placeholder="Ex : Sac de soirée bleu"
                  className="w-full bg-[#F5F6F8] rounded-lg px-3 py-2 text-sm text-[#14181F] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 transition-colors"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setRenameTarget(null)}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium text-[#475569] bg-[#F5F6F8] hover:bg-[#E9ECF2] transition-colors"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={!renameDraft.trim()}
                  data-testid="rename-project-submit"
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
        )}
      </AnimatePresence>

      {/* Share Project Modal */}
      <AnimatePresence>
        {shareTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
            onClick={() => setShareTarget(null)}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="share-project-title"
              data-testid="share-project-modal"
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ type: 'spring', stiffness: 400, damping: 28 }}
              className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden"
            >
            <div className="px-5 pt-5 pb-2 flex items-center justify-between">
              <h2
                id="share-project-title"
                className="font-display text-base font-semibold text-[#14181F]"
              >
                Partager le projet
              </h2>
              <button
                type="button"
                onClick={() => setShareTarget(null)}
                aria-label="Fermer"
                className="p-1 rounded-md text-[#64748B] hover:text-[#14181F] hover:bg-[#F1F5F9] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 pb-5 pt-2 space-y-4">
              <p className="text-xs text-[#475569]">
                Partagez <span className="font-semibold text-[#14181F]">« {shareTarget.name} »</span> via ce lien direct pour ouvrir une copie du patron dans l’atelier.
              </p>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  aria-label="Lien de partage du projet"
                  data-testid="share-project-url-input"
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 min-w-0 bg-[#F5F6F8] rounded-lg px-3 py-2 text-xs font-mono-num text-[#475569] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30"
                />
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  data-testid="share-copy-link-btn"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] transition-colors shrink-0"
                >
                  {shareLinkCopied ? (
                    <>
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copié</span>
                    </>
                  ) : (
                    <>
                      <ClipboardCopy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copier le lien</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between pt-1">
                {typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? (
                  <button
                    type="button"
                    onClick={handleNativeShare}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-[#1D4ED8] bg-[#EFF6FF] hover:bg-[#DBEAFE] transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Partager via l’appareil</span>
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={() => setShareTarget(null)}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium text-[#475569] bg-[#F5F6F8] hover:bg-[#E9ECF2] transition-colors"
                >
                  Fermer
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

interface ProjectItemCardProps {
  entry: SavedProjectEntry;
  isMenuOpen: boolean;
  onOpen: () => void;
  onOpenMenuButton: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onContextMenu: (e: React.MouseEvent<HTMLElement>) => void;
}

const ProjectCard: React.FC<ProjectItemCardProps> = ({
  entry,
  isMenuOpen,
  onOpen,
  onOpenMenuButton,
  onContextMenu,
}) => {
  const tpl = getTemplateById(entry.state.templateId);
  const dateLabel = formatUpdatedDate(entry.updatedAt);

  return (
    <motion.article
      data-testid={`project-card-${entry.id}`}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.99 }}
      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
      onClick={onOpen}
      onContextMenu={onContextMenu}
      className="bg-white rounded-xl overflow-hidden shadow-xs hover:ring-2 hover:ring-[#1D4ED8]/25 transition-shadow flex flex-col cursor-pointer group"
    >
      {/* SVG Preview Thumbnail */}
      <div className="w-full h-28 sm:h-48 bg-[#F8FAFC] p-2.5 sm:p-4 flex items-center justify-center">
        <div className="w-full h-full flex items-center justify-center transition-transform duration-150 group-hover:scale-[1.03]">
          <ProjectThumbnailSvg state={entry.state} />
        </div>
      </div>

      {/* Metadata & Context Menu Trigger */}
      <div className="p-2.5 sm:p-4 flex-1 flex flex-col justify-between gap-1.5 sm:gap-3">
        <div className="min-w-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpen();
            }}
            aria-label={`Ouvrir le projet ${entry.name}`}
            className="text-left block w-full focus-visible:outline-2 focus-visible:outline-[#1D4ED8] rounded-xs"
          >
            <h2 className="font-display text-xs sm:text-sm font-semibold text-[#14181F] group-hover:text-[#1D4ED8] transition-colors truncate">
              {entry.name}
            </h2>
          </button>
          <p className="text-[11px] sm:text-xs text-[#64748B] mt-0.5 truncate">
            {tpl.name}
          </p>
        </div>

        <div className="flex items-center justify-between gap-1.5 sm:gap-2 pt-0.5 sm:pt-1">
          <span className="text-[10px] sm:text-[11px] text-[#64748B] truncate">
            {dateLabel}
          </span>

          <button
            type="button"
            onClick={onOpenMenuButton}
            aria-haspopup="menu"
            aria-expanded={isMenuOpen}
            aria-label={`Actions pour ${entry.name}`}
            data-testid={`project-menu-btn-${entry.id}`}
            className={`p-1 sm:p-1.5 rounded-md transition-colors shrink-0 ${
              isMenuOpen
                ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                : 'text-[#64748B] hover:text-[#14181F] hover:bg-[#F1F5F9]'
            }`}
          >
            <MoreVertical className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </motion.article>
  );
};

const ProjectListItem: React.FC<ProjectItemCardProps> = ({
  entry,
  isMenuOpen,
  onOpen,
  onOpenMenuButton,
  onContextMenu,
}) => {
  const tpl = getTemplateById(entry.state.templateId);
  const dateLabel = formatUpdatedDate(entry.updatedAt);

  return (
    <motion.article
      data-testid={`project-row-${entry.id}`}
      whileHover={{ y: -1 }}
      whileTap={{ scale: 0.995 }}
      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
      onClick={onOpen}
      onContextMenu={onContextMenu}
      className="bg-white rounded-xl p-3 sm:p-3.5 shadow-xs hover:ring-2 hover:ring-[#1D4ED8]/25 transition-shadow flex items-center justify-between gap-3 sm:gap-4 cursor-pointer group"
    >
      <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
        <div className="w-14 h-14 sm:w-16 sm:h-16 shrink-0 rounded-lg bg-[#F8FAFC] p-1.5 flex items-center justify-center">
          <div className="w-full h-full flex items-center justify-center transition-transform duration-150 group-hover:scale-105">
            <ProjectThumbnailSvg state={entry.state} />
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpen();
            }}
            aria-label={`Ouvrir le projet ${entry.name}`}
            className="text-left block w-full focus-visible:outline-2 focus-visible:outline-[#1D4ED8] rounded-xs"
          >
            <h2 className="font-display text-sm sm:text-base font-semibold text-[#14181F] group-hover:text-[#1D4ED8] transition-colors truncate">
              {entry.name}
            </h2>
          </button>
          <p className="text-xs text-[#64748B] truncate mt-0.5">
            {tpl.name} · {dateLabel}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenMenuButton}
        aria-haspopup="menu"
        aria-expanded={isMenuOpen}
        aria-label={`Actions pour ${entry.name}`}
        data-testid={`project-menu-btn-${entry.id}`}
        className={`p-2 rounded-lg transition-colors shrink-0 ${
          isMenuOpen
            ? 'bg-[#EFF6FF] text-[#1D4ED8]'
            : 'text-[#64748B] hover:text-[#14181F] hover:bg-[#F1F5F9]'
        }`}
      >
        <MoreVertical className="w-4 h-4" aria-hidden="true" />
      </button>
    </motion.article>
  );
};

const CELL_UNIT = 100;

const ProjectThumbnailSvg: React.FC<{ state: ProjectState }> = ({ state }) => {
  const tpl = getTemplateById(state.templateId);
  const cols = Math.max(1, state.gridCols);
  const rows = Math.max(1, state.gridRows);

  const activeCells = useMemo(() => {
    const list: Array<{ c: number; r: number }> = [];
    for (let r = 1; r <= rows; r++) {
      for (let c = 1; c <= cols; c++) {
        if (isPatronCellActive(tpl.maskKey, c, r, cols, rows)) {
          list.push({ c, r });
        }
      }
    }
    return list;
  }, [tpl.maskKey, cols, rows]);

  const showCellStroke = cols <= 24 && rows <= 24;

  return (
    <svg
      viewBox={`0 0 ${cols * CELL_UNIT} ${rows * CELL_UNIT}`}
      className="max-h-full max-w-full w-auto h-full rounded-xs shadow-xs bg-white"
      aria-hidden="true"
    >
      {/* Active patron silhouette cells */}
      {activeCells.map(({ c, r }) => (
        <rect
          key={`bg-${c}-${r}`}
          x={(c - 1) * CELL_UNIT}
          y={(r - 1) * CELL_UNIT}
          width={CELL_UNIT}
          height={CELL_UNIT}
          fill={state.backgroundColor}
          stroke={showCellStroke ? 'rgba(30, 64, 175, 0.16)' : 'none'}
          strokeWidth={showCellStroke ? 2 : 0}
        />
      ))}

      {/* Placed beads & images */}
      {state.items.map((item) => {
        const cx = (item.col - 1 + item.colSpan / 2) * CELL_UNIT;
        const cy = (item.row - 1 + item.rowSpan / 2) * CELL_UNIT;
        const boxW = item.colSpan * CELL_UNIT * (item.cellScale / 100);
        const boxH = item.rowSpan * CELL_UNIT * (item.cellScale / 100);
        const opacity = Math.max(0, Math.min(1, item.opacity / 100));

        if (item.kind === 'shape' && item.shape) {
          const shapeScale = Math.min(boxW, boxH) / 100;
          return (
            <g
              key={item.id}
              opacity={opacity}
              transform={`translate(${cx}, ${cy}) rotate(${item.rotation}) scale(${shapeScale.toFixed(3)})`}
            >
              <path
                d={getShapeSvgPath(item.shape, 100)}
                fill={item.color}
                stroke="rgba(15, 23, 42, 0.22)"
                strokeWidth={3}
              />
            </g>
          );
        }

        if (item.kind === 'image' && item.imageSrc) {
          const aspectRatio = item.imageAspectRatio || 1;
          let imgW = boxW;
          let imgH = imgW / aspectRatio;
          if (imgH > boxH) {
            imgH = boxH;
            imgW = imgH * aspectRatio;
          }
          return (
            <g
              key={item.id}
              opacity={opacity}
              style={{ filter: buildColorFilterString(item.imageAdjustments) }}
              transform={`translate(${cx}, ${cy}) rotate(${item.rotation})`}
            >
              <image
                href={item.imageSrc}
                x={-imgW / 2}
                y={-imgH / 2}
                width={imgW}
                height={imgH}
                preserveAspectRatio="xMidYMid meet"
              />
            </g>
          );
        }

        return null;
      })}
    </svg>
  );
};

function formatUpdatedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Récent';
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 2) return 'À l’instant';
  if (diffMin < 60) return `Il y a ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Il y a ${diffHours} h`;
  return date.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
  });
}
