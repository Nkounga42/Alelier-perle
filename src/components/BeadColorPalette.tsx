import React from 'react';
import { HexColorInput, HexColorPicker } from 'react-colorful';
import { CURATED_BEAD_PALETTE } from '../utils/patternEngine';

interface BeadColorPaletteProps {
  color: string;
  swatches?: string[];
  historySwatches?: string[];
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
  historySwatches,
  onChange,
  onCommit,
  onAfterSwatchPick,
  compact = false,
  squareSwatches = false,
  ariaLabelPrefix = 'Couleur de perle',
}) => {
  const normalizedColor = color.toUpperCase();
  const swatchGridClass = `px-0.5 py-0.5 ${
    compact ? 'grid grid-cols-8 gap-1.5' : 'grid grid-cols-8 gap-2'
  }`;

  const curatedKeys = new Set(swatches.map((s) => s.toLowerCase()));
  const history = (historySwatches ?? [])
    .filter((hex) => hex && !curatedKeys.has(hex.toLowerCase()))
    .slice(0, 16);

  const renderSwatch = (hex: string) => {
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
  };

  return (
    <div className={compact ? 'space-y-2' : 'space-y-2.5'}>
      {/* Nuancier (react-colorful) affiché directement */}
      <div
        data-testid={compact ? 'palette-color-picker' : 'bead-color-picker'}
        className={`space-y-2 studio-color-picker mb-8 ${
          compact ? ' studio-color-picker--compact' : ''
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

      {history.length > 0 && (
        <div className="space-y-1" data-testid="palette-color-history">
          <span className="block text-[10px] font-medium uppercase tracking-wide text-[#94A3B8] px-0.5">
            Couleurs du projet
          </span>
          <div className={swatchGridClass}>{history.map(renderSwatch)}</div>
        </div>
      )}

      <div className={swatchGridClass}>{swatches.map(renderSwatch)}</div>
    </div>
  );
};
