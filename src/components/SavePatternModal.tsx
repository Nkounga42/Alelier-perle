import React, { useState } from 'react';
import { BookmarkPlus, X } from 'lucide-react';

interface SavePatternModalProps {
  isOpen: boolean;
  onSave: (name: string) => void;
  onClose: () => void;
}

export const SavePatternModal: React.FC<SavePatternModalProps> = ({
  isOpen,
  onSave,
  onClose,
}) => {
  const [name, setName] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave(name.trim());
    setName('');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-modal-title"
      className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E2E5EB] rounded-xl shadow-xl w-full max-w-sm overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[#E2E5EB] flex items-center justify-between">
          <h2 id="save-modal-title" className="font-display text-base font-semibold text-[#14181F]">
            Enregistrer ce patron
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F5F6F8]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <label htmlFor="custom-pattern-name" className="block text-xs font-medium text-[#334155]">
            Nom de votre création
          </label>
          <input
            id="custom-pattern-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            autoFocus
            placeholder="Ex. Motif losanges printemps"
            className="w-full px-3 py-2 text-sm rounded-lg border border-[#CBD5E1] focus:outline-none focus:border-[#1D4ED8]"
          />
          <p className="text-[11px] text-[#64748B]">
            Votre patron sera conservé dans « Mes patrons » dans la bibliothèque.
          </p>
        </div>

        <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E5EB] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg text-xs font-medium text-[#475569] hover:bg-[#E9ECF2]"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={!name.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] disabled:opacity-50"
          >
            <BookmarkPlus className="w-4 h-4" aria-hidden="true" />
            <span>Enregistrer</span>
          </button>
        </div>
      </form>
    </div>
  );
};
