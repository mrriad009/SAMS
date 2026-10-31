import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { LogIn, UserPlus } from 'lucide-react';
import { APP_NAME } from '@/config/app';
import { BrandMark } from '@/components/shared/BrandMark';
import { ThemeToggle } from '@/components/shared/ThemeToggle';
import { LoginForm } from '@/components/auth/LoginForm';
import { RegisterForm } from '@/components/auth/RegisterForm';
import { SkyBackdrop } from '@/components/auth/SkyBackdrop';
import { cn } from '@/lib/utils';

// Layout route for /login and /register: a soft card over a sky backdrop; the form cross-fades between modes.
// Drop a photo at client/public/auth-bg.jpg to put a real image behind the card instead of the drawn sky.
export function AuthShell() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const isLogin = pathname !== '/register';
  // bumps on every keystroke so the icon above the form reacts to typing
  const [beat, setBeat] = useState(0);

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
        <div className={cn('w-full transition-[max-width] duration-300', isLogin ? 'max-w-sm' : 'max-w-lg')}>
          <div className="rounded-3xl border border-white/80 bg-gradient-to-b from-cyan-100/80 via-white/90 to-white/90 p-6 shadow-[0_24px_60px_-24px_rgba(50,110,170,0.45)] backdrop-blur-xl dark:border-white/10 dark:from-sky-400/10 dark:via-dark-surface/80 dark:to-dark-surface/80 sm:p-8">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={isLogin ? 'login' : 'register'}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div className="flex flex-col items-center gap-3 text-center">
                  <motion.span
                    key={beat}
                    initial={beat ? { scale: 0.88, rotate: beat % 2 ? -6 : 6 } : false}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: 'spring', stiffness: 520, damping: 14 }}
                    className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-slate-900 shadow-md dark:bg-white/10 dark:text-white"
                  >
                    {isLogin ? <LogIn className="h-5 w-5" /> : <UserPlus className="h-5 w-5" />}
                  </motion.span>
                  <div className="space-y-1">
                    <h1 className="font-display text-3xl font-semibold tracking-tight">
                      {isLogin ? 'Sign in' : 'Create your account'}
                    </h1>
                    <p className="text-sm text-muted-foreground">
                      {isLogin ? 'Use your student ID or email to continue to your classes.' : 'Student registration takes about a minute.'}
                    </p>
                  </div>
                </div>
                <div onInput={() => setBeat((b) => b + 1)}>{isLogin ? <LoginForm /> : <RegisterForm />}</div>
                <p className="text-center text-sm text-muted-foreground">
                  {isLogin ? 'New student?' : 'Already registered?'}{' '}
                  <button
                    type="button"
                    onClick={() => navigate(isLogin ? '/register' : '/login', { replace: true })}
                    className="font-semibold text-slate-900 underline-offset-4 hover:underline dark:text-white"
                  >
                    {isLogin ? 'Create an account' : 'Sign in'}
                  </button>
                </p>
              </motion.div>
            </AnimatePresence>
          </div>
          <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-300">
            Just checking a record?{' '}
            <Link to="/lookup" className="font-semibold text-slate-900 hover:underline dark:text-white">
              Look up a student
            </Link>
          </p>
        </div>
      </main>
    </SkyBackdrop>
  );
}
