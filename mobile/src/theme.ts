import { useColorScheme } from 'react-native';

// Mirrors client/tailwind.config.js so web and mobile share one palette.
const light = {
  dark: false,
  primary: '#2F6BFF',
  primarySoft: '#E6EEFF',
  bg: '#F4F7FC',
  gradient: ['#DCE8FF', '#EEF4FF', '#F8FBFF'] as readonly [string, string, string],
  surface: '#FFFFFF',
  surfaceAlt: '#F4F7FC',
  text: '#0B1020',
  muted: '#5D6679',
  faint: '#98A1B5',
  border: 'rgba(15, 23, 42, 0.08)',
  divider: 'rgba(15, 23, 42, 0.08)',
  track: '#E6EBF4',
  ink: '#0B1020',
  onInk: '#FFFFFF',
  success: '#16A34A',
  warning: '#D9A20B',
  danger: '#E5484D',
  info: '#0EA5E9',
};

const dark: typeof light = {
  dark: true,
  primary: '#5B8BFF',
  primarySoft: 'rgba(91, 139, 255, 0.16)',
  bg: '#090C15',
  gradient: ['#101A33', '#0B1120', '#090C15'],
  surface: '#121726',
  surfaceAlt: '#161C2E',
  text: '#EEF2FA',
  muted: '#98A1B5',
  faint: '#7C869B',
  border: 'rgba(255, 255, 255, 0.08)',
  divider: 'rgba(255, 255, 255, 0.08)',
  track: '#242B3D',
  ink: '#FFFFFF',
  onInk: '#0B1020',
  success: '#22C55E',
  warning: '#EAB308',
  danger: '#F87171',
  info: '#38BDF8',
};

export type Palette = typeof light;

export function useTheme(): Palette {
  return useColorScheme() === 'dark' ? dark : light;
}

export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_600SemiBold',
  display: 'InterTight_600SemiBold',
  displaySemi: 'InterTight_600SemiBold',
};

/** Same colour rule as the web app: at or above the threshold is fine, within 10 points is a warning. */
export function attendanceColor(pct: number, threshold: number, c: Palette) {
  if (pct >= threshold) return c.success;
  if (pct >= threshold - 10) return c.warning;
  return c.danger;
}

export const statusColor = (status: string, c: Palette) =>
  ({ present: c.success, late: c.warning, excused: c.info, absent: c.danger } as Record<string, string>)[status] ?? c.faint;
