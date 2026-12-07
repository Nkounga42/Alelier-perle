import React from 'react';
import { WeavingType } from '../types/studio';

interface WeavingTypeIllustrationProps {
  type: WeavingType;
  className?: string;
}

/**
 * Small SVG illustration showing what each weaving technique looks like:
 * - loom: warp (vertical) and weft (horizontal) threads with beads at intersections
 * - peyote: staggered brick-like rows of beads offset by half a bead
 */
export const WeavingTypeIllustration: React.FC<WeavingTypeIllustrationProps> = ({
  type,
  className = 'w-10 h-10',
}) => {
  if (type === 'peyote') {
    const rows = [
      { y: 9, xs: [9, 21, 33] },
      { y: 17, xs: [15, 27, 39] },
      { y: 25, xs: [9, 21, 33] },
      { y: 33, xs: [15, 27, 39] },
    ];
    return (
      <svg
        viewBox="0 0 48 48"
        className={className}
        aria-hidden="true"
        data-testid="weaving-illustration-peyote"
      >
        <rect x="2" y="2" width="44" height="44" rx="10" fill="#F8FAFC" />
        {rows.map((row) =>
          row.xs.map((x) => (
            <circle
              key={`${x}-${row.y}`}
              cx={x}
              cy={row.y}
              r="5"
              fill="#1D4ED8"
              stroke="#FFFFFF"
              strokeWidth="1.4"
            />
          ))
        )}
      </svg>
    );
  }

  const threads = [12, 24, 36];
  const beads = threads.flatMap((x) =>
    threads.map((y) => ({ x, y }))
  );
  return (
    <svg
      viewBox="0 0 48 48"
      className={className}
      aria-hidden="true"
      data-testid="weaving-illustration-loom"
    >
      <rect x="2" y="2" width="44" height="44" rx="10" fill="#F8FAFC" />
      {threads.map((t) => (
        <g key={t} stroke="#CBD5E1" strokeWidth="1.4">
          <line x1={t} y1="7" x2={t} y2="41" />
          <line x1="7" y1={t} x2="41" y2={t} />
        </g>
      ))}
      {beads.map((b) => (
        <circle
          key={`${b.x}-${b.y}`}
          cx={b.x}
          cy={b.y}
          r="4.6"
          fill="#1D4ED8"
          stroke="#FFFFFF"
          strokeWidth="1.2"
        />
      ))}
    </svg>
  );
};
