'use client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { ToastProvider } from './Toast';
import { TooltipLayer } from './TooltipLayer';
import { FleetSettingsProvider } from '@/lib/fleet-settings';

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { staleTime: 10_000, retry: 1 } } }),
  );
  return (
    <QueryClientProvider client={client}>
      <FleetSettingsProvider>
        <ToastProvider>
          {children}
          <TooltipLayer />
        </ToastProvider>
      </FleetSettingsProvider>
    </QueryClientProvider>
  );
}
