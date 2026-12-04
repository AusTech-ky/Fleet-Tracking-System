'use client';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { getToken } from '@/lib/auth';
import { DESTINATIONS } from './nav-items';

/**
 * The phone's primary navigation: a bar pinned to the bottom of the screen.
 *
 * Only below `md`. On a desktop the same destinations are a row in the header,
 * where the pointer already is; a bar glued to the bottom of a 1400px window
 * is a long way from everything else.
 *
 * `fixed`, not `absolute`: it has to stay put over a full-bleed map as well as
 * over a page that scrolls, and those two have different containing blocks.
 */
export function BottomNav({ active, alertCount }: {
  /** Which tab to light up; 'none' for a page that is not one of them. */
  active: 'dashboard' | 'tracking' | 'reports' | 'alerts' | 'none';
  /** Live count where the page has one; otherwise the bar fetches its own. */
  alertCount?: number;
}) {
  const { data } = useQuery({
    queryKey: ['alerts', 'badge'],
    queryFn: () => api.listAlerts(undefined, 50),
    enabled: alertCount === undefined && typeof window !== 'undefined' && !!getToken(),
    staleTime: 60_000,
    retry: false,
  });
  const alerts = alertCount ?? data?.length ?? 0;

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      {DESTINATIONS.map((d) => {
        const on = d.key === active;
        const Icon = d.icon;
        return (
          <Link
            key={d.key}
            href={d.href}
            aria-current={on ? 'page' : undefined}
            className={`relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium transition-colors ${
              on ? 'text-brand' : 'text-fg-muted'
            }`}
          >
            <span className="relative">
              <Icon size={22} />
              {d.key === 'alerts' && alerts > 0 && (
                <span className="absolute -right-2 -top-1 min-w-4 rounded-full bg-danger px-1 text-[10px] font-semibold leading-4 text-white">
                  {alerts > 99 ? '99+' : alerts}
                </span>
              )}
            </span>
            {d.short ?? d.label}
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * Spacer for a scrolling page, so its last card is not left under the bar.
 * The map page does not use it — the map is meant to run under the bar.
 */
export function BottomNavSpacer() {
  // `shrink-0` is load-bearing. Settings lays its page out as a flex column
  // with a definite height and `overflow-y-auto`; flex-shrink still applies
  // when a flex container scrolls, and an empty div's automatic minimum is
  // zero — so without this the spacer collapsed and the last control on the
  // page sat underneath the bottom bar.
  return <div aria-hidden className="h-[calc(4rem+env(safe-area-inset-bottom))] shrink-0 md:hidden" />;
}
