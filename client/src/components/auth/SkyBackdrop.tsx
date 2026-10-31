import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

const CLOUDS = [
  'left-[-8%] bottom-[-6%] h-56 w-[45%]',
  'left-[30%] bottom-[-12%] h-64 w-[50%]',
  'right-[-10%] bottom-[-4%] h-56 w-[45%]',
  'left-[10%] bottom-[8%] h-28 w-[26%] opacity-70',
  'right-[8%] bottom-[10%] h-28 w-[28%] opacity-70',
];

/** Sky and soft clouds behind the auth cards. A photo at client/public/auth-bg.jpg replaces the drawn sky. */
export function SkyBackdrop({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-gradient-to-b from-[#8fbdf0] via-[#c9e0fa] to-[#eef5ff] dark:from-[#101c44] dark:via-[#0d1737] dark:to-[#0a1024]">
      <div aria-hidden className="absolute inset-0 bg-[url('/auth-bg.jpg')] bg-cover bg-center" />
      {CLOUDS.map((c) => (
        <div key={c} aria-hidden className={cn('absolute rounded-full bg-white blur-2xl dark:bg-white/5', c)} />
      ))}
      {children}
    </div>
  );
}
