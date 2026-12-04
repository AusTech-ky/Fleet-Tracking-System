'use client';

/**
 * The app's destinations, in one place.
 *
 * The header pill row, the phone's bottom bar and the profile menu all draw
 * from this. Naming a route in three hand-written lists is how a rename ends
 * up half-applied.
 */
export interface Destination {
  key: string;
  label: string;
  /** Shorter wording for the bottom bar, where a tab is ~80px wide. */
  short?: string;
  href: string;
  icon: (p: { size?: number }) => React.ReactElement;
}

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

function Svg({ size = 22, children }: { size?: number; children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden {...stroke}>
      {children}
    </svg>
  );
}

/** Bar chart in a frame — the dashboard is figures, not a map. */
export const IconDashboard = ({ size }: { size?: number }) => (
  <Svg size={size}><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M8 16v-4M12 16V8M16 16v-6" /></Svg>
);
/** A folded map, as distinct from the dashboard's chart. */
export const IconTracking = ({ size }: { size?: number }) => (
  <Svg size={size}><path d="M9 4 3 6.5v13L9 17l6 2.5 6-2.5v-13L15 6.5 9 4Z" /><path d="M9 4v13M15 6.5v13" /></Svg>
);
export const IconReports = ({ size }: { size?: number }) => (
  <Svg size={size}><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></Svg>
);
export const IconAlerts = ({ size }: { size?: number }) => (
  <Svg size={size}><path d="M18 8a6 6 0 1 0-12 0c0 6-2 7-2 7h16s-2-1-2-7Z" /><path d="M10.3 20a2 2 0 0 0 3.4 0" /></Svg>
);

/**
 * `/tracking?panel=alerts` rather than a plain route: alerts are a panel over
 * the live map, not a page of their own, so the tab opens the map with the
 * panel up. The tracking page reads the parameter on mount.
 */
export const DESTINATIONS: Destination[] = [
  { key: 'dashboard', label: 'Dashboard', href: '/dashboard', icon: IconDashboard },
  { key: 'tracking', label: 'Live tracking', short: 'Tracking', href: '/tracking', icon: IconTracking },
  { key: 'reports', label: 'Reports', href: '/reports', icon: IconReports },
  { key: 'alerts', label: 'Alerts', href: '/tracking?panel=alerts', icon: IconAlerts },
];
