'use client';
import type { MotionState } from '@/lib/motion';

/**
 * A glyph per motion state, for the dashboard's status tiles.
 *
 * Each one says what the state means rather than decorating it: an arrow for
 * under way, a pause for stopped with the engine running, the parking P for
 * parked, a struck-through antenna for a tracker that has stopped reporting.
 * Colour alone already distinguishes them on the map — these exist so a tile
 * is readable without having learnt the colour code, and to anyone who cannot
 * separate the red from the green.
 */
const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

function Svg({ size, children }: { size: number; children: React.ReactNode }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden {...stroke}>{children}</svg>;
}

/** Every tracker on the account: a set, not a state. */
export function IconFleet({ size = 18 }: { size?: number }) {
  return (
    <Svg size={size}>
      <rect x="3" y="3" width="7.5" height="7.5" rx="2" />
      <rect x="13.5" y="3" width="7.5" height="7.5" rx="2" />
      <rect x="3" y="13.5" width="7.5" height="7.5" rx="2" />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" />
    </Svg>
  );
}

export function MotionIcon({ state, size = 18 }: { state: MotionState; size?: number }) {
  switch (state) {
    // Under way: a heading arrow, the same idea as the marker's heading
    // chevron. Filled, not outlined — as an outline at 18px the notch at the
    // tail closes up and the whole thing reads as a letter A.
    case 'moving':
      return (
        <Svg size={size}>
          <path d="M12 3 20.5 20.5 12 16.2 3.5 20.5 12 3Z" fill="currentColor" stroke="none" />
        </Svg>
      );
    // Engine on, not moving.
    case 'stopped':
      return <Svg size={size}><path d="M9.5 5v14M14.5 5v14" strokeWidth={2.4} /></Svg>;
    // Engine off. The P is what a driver already reads as "parked".
    case 'parked':
      return (
        <Svg size={size}>
          <rect x="3.5" y="3.5" width="17" height="17" rx="4" />
          <path d="M9.8 17V7.8h3.1a2.9 2.9 0 0 1 0 5.8H9.8" />
        </Svg>
      );
    // Not reporting. The power symbol, rather than a struck-through antenna:
    // the antenna's two arcs collapse into each other at this size, and this
    // one is read correctly by everybody without being read at all.
    case 'inactive':
      return (
        <Svg size={size}>
          <path d="M12 3.5v8" strokeWidth={2.2} />
          <path d="M7.1 6.6a7 7 0 1 0 9.8 0" />
        </Svg>
      );
  }
}
