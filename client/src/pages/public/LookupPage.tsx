import { Search } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { StudentSearchBar } from '@/components/shared/StudentSearchBar';

export default function LookupPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-8 py-8 sm:py-16">
      <div className="space-y-4 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-md bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
          <Search className="h-3.5 w-3.5" /> No sign-in required
        </span>
        <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-5xl">
          Check any student&apos;s attendance
        </h1>
        <p className="text-muted-foreground sm:text-lg">
          Search by student ID to view their profile and attendance record.
        </p>
      </div>
      <Card>
        <CardContent className="p-4 sm:p-6">
          <StudentSearchBar size="large" autoFocus />
        </CardContent>
      </Card>
    </div>
  );
}
