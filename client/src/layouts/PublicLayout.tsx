import { APP_NAME } from '@/config/app';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import { BrandMark } from '@/components/shared/BrandMark';
import { ThemeToggle } from '@/components/shared/ThemeToggle';
import { StudentSearchBar } from '@/components/shared/StudentSearchBar';
import { Button } from '@/components/ui/button';

export function PublicLayout() {
  const { pathname } = useLocation();
  const isLookupHome = pathname === '/lookup';

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-slate-200 bg-surface/80 backdrop-blur dark:border-slate-700 dark:bg-dark-surface/80">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <Link to="/lookup" className="flex shrink-0 items-center gap-2">
            <BrandMark />
            <span className="font-display text-sm font-bold leading-snug">{APP_NAME}</span>
          </Link>
          {!isLookupHome && <StudentSearchBar className="sm:max-w-xl sm:flex-1" />}
          <div className="flex shrink-0 items-center gap-1">
            <ThemeToggle />
            <Button size="sm" asChild>
              <Link to="/login">
                <LogIn className="mr-1.5 h-4 w-4" />
                Sign in
              </Link>
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 p-4 lg:p-6">
        <Outlet />
      </main>
    </div>
  );
}
