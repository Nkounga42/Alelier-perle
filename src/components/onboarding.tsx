import React, { useState, useEffect, useRef, useCallback } from 'react';
import bgImageUrl from "../../public/assets/onboarding_image.jpg"

export default function Onboarding() {
  const [currentStep, setCurrentStep] = useState(0);
  const [translateX, setTranslateX] = useState(0);
  const [bgError, setBgError] = useState(false);

  const totalSteps = 3;
  const bgRef = useRef(null);
  const touchStartX = useRef(0); 

  // Vérification du chargement de l'image de fond (fallback dégradé si erreur)
  useEffect(() => {
    const img = new Image();
    img.src = bgImageUrl;
    img.onerror = () => setBgError(true);
  }, [bgImageUrl]);

  // Calcul précis du décalage horizontal (X) selon la largeur de l'écran et de l'arrière-plan
  const updateParallax = useCallback(() => {
    if (!bgRef.current) return;
    const bgWidth = bgRef.current.offsetWidth;
    const viewportWidth = window.innerWidth;
    const maxTranslateX = Math.max(0, bgWidth - viewportWidth);
    const progress = currentStep / (totalSteps - 1);
    setTranslateX(-(maxTranslateX * progress));
  }, [currentStep, totalSteps]);

  // Recalculer lors du changement d'étape ou du redimensionnement de la fenêtre
  useEffect(() => {
    updateParallax();
    window.addEventListener('resize', updateParallax);
    return () => window.removeEventListener('resize', updateParallax);
  }, [updateParallax]);

  // Navigation sécurisée entre les étapes
  const goToStep = useCallback(
    (step) => {
      if (step >= 0 && step < totalSteps) {
        setCurrentStep(step);
      }
    },
    [totalSteps]
  );

  // Navigation au clavier (Flèches Gauche / Droite)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'ArrowRight') {
        goToStep(currentStep + 1);
      } else if (e.key === 'ArrowLeft') {
        goToStep(currentStep - 1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentStep, goToStep]);

  // Gestion du swipe tactile (mobile / tablette)
  const handleTouchStart = (e) => {
    touchStartX.current = e.changedTouches[0].screenX;
  };

  const handleTouchEnd = (e) => {
    const touchEndX = e.changedTouches[0].screenX;
    const diff = touchStartX.current - touchEndX;
    if (Math.abs(diff) > 50) {
      if (diff > 0) {
        goToStep(currentStep + 1);
      } else {
        goToStep(currentStep - 1);
      }
    }
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative h-screen w-screen overflow-hidden select-none bg-slate-950 text-white flex flex-col justify-end"
    >
      {/* 1. Image de fond panoramique avec défilement fluide en X */}
      <div
        ref={bgRef}
        style={{
          backgroundImage: bgError
            ? 'linear-gradient(120deg, #1e1b4b 0%, #312e81 35%, #0f766e 70%, #064e3b 100%)'
            : `url('${bgImageUrl}')`,
          transform: `translate3d(${translateX}px, 0, 0)`,
          transition: 'transform 0.85s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="fixed top-0 left-0 z-0 h-screen w-[240vw] md:w-[180vw] bg-cover bg-center will-change-transform"
      />

      {/* Dégradé subtil en bas pour assurer la lisibilité des contrôles */}
      <div className="fixed inset-0 z-10 pointer-events-none bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />

      {/* 2. Barre de contrôle minimaliste centrée en bas */}
      <main className="relative z-20 w-full flex flex-col items-center justify-end pb-10 sm:pb-14 px-6">
        <div className="flex items-center justify-between gap-4 sm:gap-8 w-full max-w-md">
          {/* Bouton Précédent */}
          <button
            type="button"
            onClick={() => goToStep(currentStep - 1)}
            disabled={currentStep === 0}
            className="px-5 py-2.5 rounded-full text-sm font-medium text-white bg-slate-900/50 hover:bg-slate-900/80 border border-white/15 backdrop-blur-md transition-all duration-200 disabled:opacity-0 disabled:pointer-events-none cursor-pointer"
          >
            Précédent
          </button>

          {/* Indicateurs de progression (Dots cliquables) */}
          <div
            className="flex items-center gap-2.5"
            role="tablist"
            aria-label="Étapes d'introduction"
          >
            {Array.from({ length: totalSteps }).map((_, index) => {
              const isActive = currentStep === index;
              return (
                <button
                  key={index}
                  type="button"
                  onClick={() => goToStep(index)}
                  aria-label={`Aller à l'étape ${index + 1}`}
                  aria-selected={isActive}
                  className={`h-2.5 rounded-full transition-all duration-300 cursor-pointer ${
                    isActive
                      ? 'w-8 bg-indigo-500'
                      : 'w-2.5 bg-white/40 hover:bg-white/70'
                  }`}
                />
              );
            })}
          </div>

          {/* Bouton Suivant */}
          <button
            type="button"
            onClick={() => goToStep(currentStep + 1)}
            disabled={currentStep === totalSteps - 1}
            className="px-5 py-2.5 rounded-full text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-500 active:scale-95 shadow-lg shadow-indigo-600/30 transition-all duration-200 disabled:opacity-0 disabled:pointer-events-none cursor-pointer"
          >
            Suivant
          </button>
        </div>
      </main>
    </div>
  );
}