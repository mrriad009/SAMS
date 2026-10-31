import { useQuery } from '@tanstack/react-query';
import { publicApi } from '@/services/endpoints';
import { applyAcademicConfig, type AppMode } from '@/config/academic';

export function useAppConfig() {
  return useQuery({
    queryKey: ['app-config'],
    queryFn: async () => {
      const config = (await publicApi.getConfig()).data.data;
      if (config) applyAcademicConfig(config);
      return config;
    },
    staleTime: 60_000,
  });
}

export function useAppMode(): AppMode {
  const { data } = useAppConfig();
  return data?.appMode === 'advanced' ? 'advanced' : 'general';
}
