'use client';
import { createContext, useContext } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import { getToken } from './auth';
import { INACTIVE_AFTER_SEC } from './motion';

/**
 * Tenant settings that affect how the whole UI reads, supplied by context.
 *
 * `motionState()` is called from the map, the sidebar tree, the fleet tiles and
 * the overview page. Threading a threshold through four component trees as a
 * prop would touch a lot of code to carry one number, so it rides in context
 * and `motionState()` stays a pure function with an explicit parameter — which
 * keeps it trivially unit-testable.
 */
const InactiveAfterCtx = createContext<number>(INACTIVE_AFTER_SEC);

/** Seconds without a position before a vehicle is shown as inactive. */
export function useInactiveAfterSec(): number {
  return useContext(InactiveAfterCtx);
}

export function FleetSettingsProvider({ children }: { children: React.ReactNode }) {
  const { data } = useQuery({
    queryKey: ['alert-config'],
    queryFn: () => api.alertConfig(),
    // The login page has no token. Firing an authenticated request there would
    // 401 and trip the session-expired redirect on a page that is already the
    // destination of that redirect.
    enabled: typeof window !== 'undefined' && !!getToken(),
    staleTime: 5 * 60_000, // changes rarely; no need to refetch on every mount
  });

  // Until it loads, fall back to the server's own default rather than to some
  // other number — otherwise dots would visibly change colour on load.
  return (
    <InactiveAfterCtx.Provider value={data?.inactiveAfterSec ?? INACTIVE_AFTER_SEC}>
      {children}
    </InactiveAfterCtx.Provider>
  );
}
