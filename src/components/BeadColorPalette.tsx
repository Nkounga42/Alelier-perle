import React from 'react';
import { HexColorInput, HexColorPicker } from 'react-colorful';
import { CURATED_BEAD_PALETTE } from '../utils/patternEngine';

interface BeadColorPaletteProps {
  color: string;
  swatches?: string[];
  onChange: (hex: string, commit?: boolean) => void;
  onCommit?: () => void;
  onAfterSwatchPick?: () => void;
  compact?: boolean;
  squareSwatches?: boolean;
  ariaLabelPrefix?: string;
}

export const BeadColorPalette: React.FC<BeadColorPaletteProps> = ({
  color,
  swatches = CURATED_BEAD_PALETTE,
  onChange,
  onCommit,
  onAfterSwatchPick,
  compact = false,
  squareSwatches = false,
  ariaLabelPrefix = 'Couleur de perle',
}) => {
  const normalizedColor = color.toUpperCase();

  return (
    <div className={compact ? 'space-y-2' : 'space-y-2.5'}>
      {/* Nuancier (react-colorful) affiché directement */}
      <div
        data-testid={compact ? 'palette-color-picker' : 'bead-color-picker'}
        className={`bg-[#F5F6F8] rounded-xl space-y-2 studio-color-picker ${
          compact ? 'p-2 studio-color-picker--compact' : 'p-2.5'
        }`}
      >
        <HexColorPicker
          color={color}
          onChange={(nextHex) => onChange(nextHex.toUpperCase(), false)}
          onMouseUp={() => onCommit?.()}
          onTouchEnd={() => onCommit?.()}
        />
        <div className="flex items-center gap-2">
          <span
            className="w-4 h-4 rounded-full shadow-[inset_0_0_0_1px_rgba(15,23,42,0.16)] shrink-0"
            style={{ backgroundColor: normalizedColor }}
            aria-hidden="true"
          />
          <span className="text-[11px] font-medium text-[#64748B]">Hex</span>
          <HexColorInput
            color={color}
            onChange={(nextHex) => onChange(nextHex.toUpperCase(), true)}
            prefixed
            aria-label="Code couleur hexadécimal"
            className="flex-1 min-w-0 bg-white rounded-lg px-2.5 py-1 text-xs font-mono-num text-[#14181F] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 uppercase"
          />
        </div>
      </div>

      <div
        className={`px-0.5 py-0.5 ${
          compact
            ? 'grid grid-cols-8 gap-1.5'
            : 'grid grid-cols-8 gap-2'
        }`}
      >
        {swatches.map((hex) => {
          const selected = color.toLowerCase() === hex.toLowerCase();
          return (
            <button
              key={hex}
              type="button"
              aria-label={`${ariaLabelPrefix} ${hex}`}
              aria-pressed={selected}
              onClick={() => {
                onChange(hex, true);
                onAfterSwatchPick?.();
              }}
              className={`${
                compact ? 'w-5 h-5' : 'w-6 h-6'
              } ${
                squareSwatches ? 'rounded-md' : 'rounded-full'
              } transition-transform ${
                selected
                  ? 'ring-2 ring-[#1D4ED8] ring-offset-2 scale-110 shadow-xs'
                  : 'shadow-[inset_0_0_0_1px_rgba(15,23,42,0.14)] hover:scale-105'
              }`}
              style={{ backgroundColor: hex }}
            />
          );
        })}
      </div>
    </div>
  );
};
