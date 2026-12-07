import React, { useRef, useState } from 'react';
import { motion } from 'motion/react';

export interface DialOption {
  id: string;
  label: string;
  shortLabel: string;
  value: number;
  defaultValue: number;
  min: number;
  max: number;
  unit: string;
  icon: React.ReactNode;
  onChange: (value: number) => void;
  onCommit?: () => void;
}

interface DialSliderDeckProps {
  idPrefix: string;
  options: DialOption[];
}

const RING_RADIUS = 19;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const RULER_TICK_COUNT = 33;
const RULER_TRACK_PX = 224;

export const DialSliderDeck: React.FC<DialSliderDeckProps> = ({
  idPrefix,
  options,
}) => {
  const [selectedId, setSelectedId] = useState<string>(options[0]?.id ?? '');
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{
    startX: number;
    startValue: number;
    min: number;
    max: number;
    onChange: (value: number) => void;
    onCommit?: () => void;
  } | null>(null);

  if (options.length === 0) return null;

  const activeOption =
    options.find((opt) => opt.id === selectedId) ?? options[0];

  const span = Math.max(1, activeOption.max - activeOption.min);
  const pct = Math.max(
    0,
    Math.min(100, ((activeOption.value - activeOption.min) / span) * 100)
  );

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragRef.current = {
      startX: e.clientX,
      startValue: activeOption.value,
      min: activeOption.min,
      max: activeOption.max,
      onChange: activeOption.onChange,
      onCommit: activeOption.onCommit,
    };
  };

  const handleRulerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const dragSpan = Math.max(1, drag.max - drag.min);
    const nextRaw = drag.startValue - (dx / RULER_TRACK_PX) * dragSpan;
    const nextVal = Math.max(drag.min, Math.min(drag.max, Math.round(nextRaw)));
    drag.onChange(nextVal);
  };

  const handleRulerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
    setIsDragging(false);
    drag.onCommit?.();
  };

  const handleRulerKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 10 : 1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      activeOption.onChange(
        Math.min(activeOption.max, activeOption.value + step)
      );
      activeOption.onCommit?.();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      activeOption.onChange(
        Math.max(activeOption.min, activeOption.value - step)
      );
      activeOption.onCommit?.();
    } else if (e.key === 'Home') {
      e.preventDefault();
      activeOption.onChange(activeOption.min);
      activeOption.onCommit?.();
    } else if (e.key === 'End') {
      e.preventDefault();
      activeOption.onChange(activeOption.max);
      activeOption.onCommit?.();
    }
  };

  return (
    <div className="space-y-3">
      {/* Row of Circular Dial Buttons */}
      <div className="flex items-start justify-center gap-2.5 sm:gap-3 flex-nowrap overflow-x-auto py-0.5">
        {options.map((opt) => {
          const isActive = opt.id === activeOption.id;
          const optSpan = Math.max(1, opt.max - opt.min);
          const ratio = Math.max(
            0,
            Math.min(1, (opt.value - opt.min) / optSpan)
          );
          const isModified = opt.value !== opt.defaultValue;
          const dashOffset = RING_CIRCUMFERENCE * (1 - ratio);

          return (
            <motion.button
              key={opt.id}
              type="button"
              whileTap={{ scale: 0.92 }}
              transition={{ type: 'spring', stiffness: 500, damping: 28 }}
              onClick={() => setSelectedId(opt.id)}
              aria-pressed={isActive}
              aria-label={`${opt.label} (${opt.value}${opt.unit})`}
              className="group flex flex-col items-center gap-1 shrink-0 min-w-[50px]"
            >
              <span
                className={`relative w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
                  isActive
                    ? 'bg-[#EFF6FF]'
                    : 'bg-[#F8FAFC] group-hover:bg-[#F1F5F9]'
                }`}
              >
                <svg
                  viewBox="0 0 44 44"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  aria-hidden="true"
                >
                  <circle
                    cx="22"
                    cy="22"
                    r={RING_RADIUS}
                    fill="none"
                    stroke={isActive ? '#BFDBFE' : '#E2E8F0'}
                    strokeWidth="2.2"
                  />
                  {(isActive || isModified) && (
                    <motion.circle
                      cx="22"
                      cy="22"
                      r={RING_RADIUS}
                      fill="none"
                      stroke={isActive ? '#1D4ED8' : '#64748B'}
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeDasharray={RING_CIRCUMFERENCE}
                      initial={false}
                      animate={{ strokeDashoffset: dashOffset }}
                      transition={
                        isDragging
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 420, damping: 32 }
                      }
                      transform="rotate(-90 22 22)"
                    />
                  )}
                </svg>

                {isActive ? (
                  <span className="font-mono-num text-[11px] font-bold text-[#1D4ED8] leading-none">
                    {opt.value}
                  </span>
                ) : (
                  <span
                    className={`${
                      isModified ? 'text-[#14181F]' : 'text-[#475569]'
                    } group-hover:text-[#14181F] transition-colors`}
                  >
                    {opt.icon}
                  </span>
                )}
              </span>

              <span
                className={`text-[10px] leading-tight truncate max-w-[58px] ${
                  isActive
                    ? 'text-[#1D4ED8] font-semibold'
                    : 'text-[#64748B] font-medium'
                }`}
              >
                {opt.shortLabel}
              </span>
            </motion.button>
          );
        })}
      </div>

      {/* Single Shared Centered-Needle Scrubbable Tick Ruler */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between px-0.5">
          <span
            id={`${idPrefix}-ruler-label`}
            className="text-[11px] font-medium text-[#334155]"
          >
            {activeOption.label}
          </span>
          <span className="font-mono-num text-[11px] font-semibold text-[#1D4ED8]">
            {activeOption.value}
            {activeOption.unit}
          </span>
        </div>

        <div
          role="slider"
          tabIndex={0}
          aria-labelledby={`${idPrefix}-ruler-label`}
          aria-valuemin={activeOption.min}
          aria-valuemax={activeOption.max}
          aria-valuenow={activeOption.value}
          aria-valuetext={`${activeOption.value}${activeOption.unit}`}
          onPointerDown={handleRulerPointerDown}
          onPointerMove={handleRulerPointerMove}
          onPointerUp={handleRulerPointerUp}
          onPointerCancel={handleRulerPointerUp}
          onKeyDown={handleRulerKeyDown}
          className="relative h-9 w-full overflow-hidden select-none touch-none cursor-ew-resize focus-visible:outline-2 focus-visible:outline-[#1D4ED8] rounded-md"
        >
          {/* Moving Tick Lines Track */}
          <motion.div
            aria-hidden="true"
            className="absolute bottom-0 left-1/2 flex items-end justify-between pointer-events-none"
            style={{ width: `${RULER_TRACK_PX}px` }}
            initial={false}
            animate={{ x: `${-pct}%` }}
            transition={
              isDragging
                ? { duration: 0 }
                : { type: 'spring', stiffness: 460, damping: 36 }
            }
          >
            {Array.from({ length: RULER_TICK_COUNT }, (_, idx) => {
              const isCenterLine = idx === Math.floor(RULER_TICK_COUNT / 2);
              const isMajor = idx % 4 === 0;
              return (
                <span
                  key={idx}
                  className={`rounded-full ${
                    isCenterLine
                      ? 'w-0.5 h-5 bg-[#475569]'
                      : isMajor
                      ? 'w-px h-2.5 bg-[#94A3B8]'
                      : 'w-px h-1.5 bg-[#CBD5E1]'
                  }`}
                />
              );
            })}
          </motion.div>

          {/* Left & Right Soft Edge Fades */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-7 bg-gradient-to-r from-white to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-white to-transparent"
          />

          {/* Fixed Centered Dot */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0.5 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-[#1D4ED8]"
          />
        </div>
      </div>
    </div>
  );
};
