import type { Device, Position } from './types';

/**
 * Vehicle motion state — the single source of truth for the colour a vehicle
 * shows on the map and in the sidebar. Both surfaces call this, so they can
 * never disagree about what a dot means.
 *
 *   moving    green   speed > 0
 *   stopped   yellow  speed 0, ignition ON  (idling, traffic, at a job)
 *   parked    red     speed 0, ignition OFF
 *   inactive  black   no report within the tenant's inactivity window, or
 *                     never reported, or the device is suspended/retired
 *
 * Stopped vs parked is decided by ignition — that is exactly the signal the
 * FTC927 reports, and it's the line operators care about ("engine running while
 * not moving"). A device that has never sent a position is inactive, not
 * parked: we don't know where it is.
 */
export type MotionState = 'moving' | 'stopped' | 'parked' | 'inactive';

/**
 * No fix for this long → the vehicle is treated as inactive.
 *
 * Only a fallback: the live value is the tenant's `inactiveAfterSec`, read via
 * `useInactiveAfterSec()`. This constant is what we use before that setting has
 * loaded, and it matches the server default so the two never disagree once it
 * arrives.
 */
export const INACTIVE_AFTER_SEC = 7 * 24 * 60 * 60;

export function motionState(
  d: Device,
  pos: Position | undefined,
  now = Date.now(),
  inactiveAfterSec = INACTIVE_AFTER_SEC,
): MotionState {
  if (d.status === 'suspended' || d.status === 'retired') return 'inactive';
  if (!pos) return 'inactive';
  if ((now - Date.parse(pos.ts)) / 1000 > inactiveAfterSec) return 'inactive';
  if (pos.speedKph > 0) return 'moving';
  if (pos.ignition === true) return 'stopped';
  return 'parked';
}

/** Hex colours, for the map (MapLibre markers can't read Tailwind classes). */
export const MOTION_HEX: Record<MotionState, string> = {
  moving: '#16a34a',   // green-600
  stopped: '#eab308',  // yellow-500
  parked: '#dc2626',   // red-600
  inactive: '#111827', // gray-900 (black)
};

/**
 * Tailwind BACKGROUND classes, for the coloured disc a vehicle sits in. The
 * sidebar draws the same disc-and-glyph mark as the map marker (.fleet-dot in
 * globals.css, fed by MOTION_HEX) so the two surfaces look like one system.
 *
 * `inactive` has no dark-mode variant on purpose: the glyph inside is always
 * white, so the disc must stay dark in both themes, exactly as MOTION_HEX
 * keeps it at #111827 for the map.
 */
export const MOTION_BG: Record<MotionState, string> = {
  moving: 'bg-green-600',
  stopped: 'bg-yellow-500',
  parked: 'bg-red-600',
  inactive: 'bg-gray-900',
};

/**
 * Text colour to use ON a MOTION_BG disc or pill.
 *
 * White everywhere except `stopped`: white on yellow-500 is about 1.9:1, well
 * under any legibility threshold. Dark text on the same amber is ~9:1.
 */
export const MOTION_ON: Record<MotionState, string> = {
  moving: 'text-white',
  stopped: 'text-gray-900',
  parked: 'text-white',
  inactive: 'text-white',
};

/**
 * Pill treatment for the fleet status filter: a vertical gradient on the state
 * colour plus a shadow tinted to match. A flat fill reads as a crude colour
 * swatch at this size; the gradient and coloured shadow give it a little depth
 * without inventing a colour that is not in the palette.
 */
export const MOTION_PILL: Record<MotionState, string> = {
  moving: 'bg-gradient-to-b from-green-500 to-green-700 shadow-green-900/40',
  stopped: 'bg-gradient-to-b from-yellow-400 to-yellow-500 shadow-yellow-900/40',
  parked: 'bg-gradient-to-b from-red-500 to-red-700 shadow-red-900/40',
  inactive: 'bg-gradient-to-b from-gray-700 to-gray-900 shadow-black/40',
};

/**
 * Background for the count chip nested inside a pill. A translucent tint of
 * the pill's own text colour, so it reads as a recess rather than a new hue.
 */
export const MOTION_CHIP: Record<MotionState, string> = {
  moving: 'bg-black/25',
  stopped: 'bg-black/15', // dark text on amber, so tint dark
  parked: 'bg-black/25',
  inactive: 'bg-white/15',
};

export const MOTION_LABEL: Record<MotionState, string> = {
  moving: 'Moving',
  stopped: 'Stopped',
  parked: 'Parked',
  inactive: 'Inactive',
};

/** Human hint for a tooltip: "Moving · 51 km/h", "Parked · 3 min ago". */
export function motionHint(state: MotionState, pos: Position | undefined, relative: (iso: string) => string): string {
  if (state === 'moving' && pos) return `${MOTION_LABEL.moving} · ${pos.speedKph} km/h`;
  if (state === 'inactive') return pos ? `${MOTION_LABEL.inactive} · last fix ${relative(pos.ts)}` : `${MOTION_LABEL.inactive} · no position yet`;
  return pos ? `${MOTION_LABEL[state]} · ${relative(pos.ts)}` : MOTION_LABEL[state];
}
