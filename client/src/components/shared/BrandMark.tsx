import { GraduationCap } from 'lucide-react';
import { cn } from '@/lib/utils';

export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary text-white', className)}>
      <GraduationCap className="h-5 w-5" />
    </span>
  );
}
