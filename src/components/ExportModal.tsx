import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import {
  ExportFormat,
  ExportOptions,
  ExportQuality,
  ExportResolutionPreset,
} from '../types/studio';
import { getExportDimensions } from '../utils/patternEngine';

interface ExportModalProps {
  isOpen: boolean;
  gridCols: number;
  gridRows: number;
  defaultShowGuides: boolean;
  onExport: (options: ExportOptions) => Promise<void>;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  gridCols,
  gridRows,
  defaultShowGuides,
  onExport,
  onClose,
}) => {
  const [format, setFormat] = useState<ExportFormat>('png');
  const [resolution, setResolution] = useState<ExportResolutionPreset>('hd');
  const [quality, setQuality] = useState<ExportQuality>('high');
  const [includeGuides, setIncludeGuides] = useState<boolean>(defaultShowGuides);
  const [fileName, setFileName] = useState<string>('mon-patron-perlage');
  const [isExporting, setIsExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const dims = getExportDimensions(resolution, gridCols, gridRows);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsExporting(true);
    try {
      await onExport({
        format,
        resolution,
        quality,
        includeGuides,
        fileName,
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Une erreur est survenue lors de l’export.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E2E5EB] rounded-xl shadow-xl w-full max-w-md overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-[#E2E5EB] flex items-center justify-between">
          <div>
            <h2 id="export-modal-title" className="font-display text-base font-semibold text-[#14181F]">
              Télécharger le patron
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Choisissez le format et la taille de votre fiche de perlage.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre d'export"
            className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F5F6F8]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* File Name */}
          <div className="space-y-1.5">
            <label htmlFor="export-filename" className="block text-xs font-medium text-[#334155]">
              Nom du fichier
            </label>
            <input
              id="export-filename"
              type="text"
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#CBD5E1] focus:outline-none focus:border-[#1D4ED8]"
              placeholder="mon-patron-perlage"
            />
          </div>

          {/* Format Selection */}
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[#334155]">Format de fichier</span>
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'png', label: 'PNG', desc: 'Net & sans perte' },
                { id: 'jpg', label: 'JPG', desc: 'Léger & universel' },
                { id: 'pdf', label: 'PDF', desc: 'Prêt à imprimer' },
              ] as const).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFormat(item.id)}
                  className={`p-2.5 rounded-lg border text-left ${
                    format === item.id
                      ? 'border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]'
                      : 'border-[#E2E5EB] bg-white text-[#334155] hover:border-[#CBD5E1]'
                  }`}
                >
                  <div className="text-xs font-semibold">{item.label}</div>
                  <div className="text-[11px] text-[#64748B] mt-0.5">{item.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Resolution / Size */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="export-resolution" className="text-xs font-medium text-[#334155]">
                Taille et résolution
              </label>
              <span className="font-mono-num text-[11px] text-[#64748B]">
                {dims.width} × {dims.height} px
              </span>
            </div>
            <select
              id="export-resolution"
              value={resolution}
              onChange={(e) => setResolution(e.target.value as ExportResolutionPreset)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#CBD5E1] bg-white focus:outline-none focus:border-[#1D4ED8]"
            >
              <option value="standard">Web standard (largeur 1000 px)</option>
              <option value="hd">Haute définition (largeur 2000 px)</option>
              <option value="ultra">Impression grand format (largeur 3200 px)</option>
              <option value="a4">Page A4 complète — 300 DPI (2480 × 3508 px)</option>
            </select>
          </div>

          {/* Quality */}
          {format !== 'png' && (
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#334155]">Qualité</span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#F1F3F7] rounded-lg">
                {([
                  { id: 'standard', label: 'Normale' },
                  { id: 'high', label: 'Haute' },
                  { id: 'max', label: 'Maximale' },
                ] as const).map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setQuality(q.id)}
                    className={`py-1.5 rounded-md text-xs font-medium transition-colors ${
                      quality === q.id
                        ? 'bg-white text-[#1D4ED8] shadow-xs'
                        : 'text-[#475569] hover:text-[#14181F]'
                    }`}
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Include Guides */}
          <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer">
            <span className="text-xs text-[#334155]">
              Inclure la grille et les fils de perlage
            </span>
            <input
              type="checkbox"
              checked={includeGuides}
              onChange={(e) => setIncludeGuides(e.target.checked)}
              className="w-4 h-4 accent-[#1D4ED8] rounded"
            />
          </label>

          {errorMsg && (
            <p role="alert" className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-2.5">
              {errorMsg}
            </p>
          )}
        </div>

        <div className="px-6 py-4 bg-[#F8FAFC] border-t border-[#E2E5EB] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium text-[#475569] hover:bg-[#E9ECF2]"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={isExporting}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-60"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>{isExporting ? 'Préparation…' : `Télécharger (${format.toUpperCase()})`}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
