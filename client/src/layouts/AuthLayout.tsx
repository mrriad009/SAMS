import { Link, Outlet } from 'react-router-dom';
import { motion } from 'framer-motion';
import { APP_NAME } from '@/config/app';
import { BrandMark } from '@/components/shared/BrandMark';
import { ThemeToggle } from '@/components/shared/ThemeToggle';
import { SkyBackdrop } from '@/components/auth/SkyBackdrop';

// Layout for forgot/reset password: the same sky backdrop as sign in, with the page's own card in the middle.
export function AuthLayout() {
  return (
    <SkyBackdrop>
      <header className="relative mx-auto flex w-full max-w-6xl items-center justify-between p-4 sm:p-6">
        <Link to="/" className="flex items-center gap-2.5">
          <BrandMark className="h-8 w-8" />
          <span className="font-display text-lg font-semibold">{APP_NAME}</span>
        </Link>
        <ThemeToggle />
      </header>
      <main className="relative flex flex-1 items-start justify-center px-4 pb-12 pt-4 sm:items-center sm:pt-0">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-sm">
          <Outlet />
          <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-300">
            <Link to="/login" className="font-semibold text-slate-900 hover:underline dark:text-white">
              Back to sign in
            </Link>
          </p>
        </motion.div>
      </main>
    </SkyBackdrop>
  );
}
