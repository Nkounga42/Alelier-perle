import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Save, X } from 'lucide-react';

interface UnsavedChangesModalProps {
  isOpen: boolean;
  projectName: string;
  isProjectEmpty: boolean;
  onSaveAndLeave: () => void;
  onDiscardAndLeave: () => void;
  onCancel: () => void;
}

export const UnsavedChangesModal: React.FC<UnsavedChangesModalProps> = ({
  isOpen,
  projectName,
  isProjectEmpty,
  onSaveAndLeave,
  onDiscardAndLeave,
  onCancel,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onCancel]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="unsaved-modal-title"
          data-testid="unsaved-changes-modal"
          onClick={onCancel}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4"
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 28 }}
            className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
          >
            <div className="px-5 pt-5 pb-2 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-full bg-[#FEF3C7] text-[#D97706] flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                </span>
                <h2
                  id="unsaved-modal-title"
                  className="font-display text-base font-semibold text-[#14181F] truncate"
                >
                  {isProjectEmpty
                    ? 'Projet vide non sauvegardé'
                    : 'Modifications non enregistrées'}
                </h2>
              </div>
              <button
                type="button"
                onClick={onCancel}
                aria-label="Fermer"
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F5F6F8] hover:text-[#14181F] transition-colors shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="px-5 py-3">
              {isProjectEmpty ? (
                <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                  Le projet <span className="font-semibold text-[#14181F]">« {projectName} »</span> est vide et ne peut pas être sauvegardé. Voulez-vous quitter sans sauvegarder ?
                </p>
              ) : (
                <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                  Vous avez effectué des modifications sur <span className="font-semibold text-[#14181F]">« {projectName} »</span> sans les sauvegarder. Voulez-vous les sauvegarder avant de quitter ?
                </p>
              )}
            </div>

            <div className="px-5 py-3.5 bg-[#F8FAFC] flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={onCancel}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-[#475569] hover:bg-[#E9ECF2] transition-colors"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={onDiscardAndLeave}
                data-testid="unsaved-discard-btn"
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-[#DC2626] bg-[#FEF2F2] hover:bg-[#FEE2E2] transition-colors"
              >
                Quitter sans sauvegarder
              </button>
              {!isProjectEmpty && (
                <button
                  type="button"
                  onClick={onSaveAndLeave}
                  data-testid="unsaved-save-btn"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] transition-colors"
                >
                  <Save className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sauvegarder</span>
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
