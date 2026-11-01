import { QueryClient } from '@tanstack/react-query';

export const WEEK = 7 * 24 * 60 * 60 * 1000;

// Cached answers live a week so screens still render offline; 'offlineFirst' tries the network but falls back to them.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { gcTime: WEEK, staleTime: 30_000, retry: 1, networkMode: 'offlineFirst' },
    mutations: { networkMode: 'online' },
  },
});
