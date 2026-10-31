import { useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { adminLogsApi } from '@/services/endpoints';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { SelectField } from '@/components/ui/select-field';
import { Skeleton } from '@/components/ui/skeleton';

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export default function ActivityLogPage() {
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');

  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ['audit-logs', search, role],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) =>
      (await adminLogsApi.list({ q: search || undefined, role: role || undefined, before: pageParam, limit: 50 })).data.data!,
    getNextPageParam: (last) => last.nextBefore ?? undefined,
  });

  const rows = data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div className="min-w-0 space-y-6">
      <div className="page-header">
        <div>
          <h2 className="font-display text-3xl font-semibold tracking-tight">Activity log</h2>
          <p className="text-sm text-muted-foreground sm:text-base">Who changed what, and when. Entries are kept for 180 days.</p>
        </div>
      </div>

      <form className="flex flex-col gap-3 sm:flex-row" onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()); }}>
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-9" placeholder="Search by person or action" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <SelectField className="sm:w-44" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Filter by role">
          <option value="">Everyone</option>
          <option value="admin">Admins</option>
          <option value="teacher">Teachers and CRs</option>
          <option value="student">Students</option>
        </SelectField>
        <Button type="submit" variant="outline">Search</Button>
      </form>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-2 p-4">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10" />)}</div>
          ) : rows.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">Nothing recorded yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {rows.map((row) => (
                <li key={row.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
                  <span className="w-32 shrink-0 text-xs text-muted-foreground">{when(row.createdAt)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{row.action}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {row.actorName ?? 'Unknown'}{row.detail ? ` · ${row.detail}` : ''}{row.ip ? ` · ${row.ip}` : ''}
                    </p>
                  </div>
                  {row.actorRole && <Badge variant="secondary" className="w-fit capitalize">{row.actorRole}</Badge>}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {hasNextPage && (
        <div className="text-center">
          <Button variant="outline" onClick={() => void fetchNextPage()} disabled={isFetchingNextPage}>
            {isFetchingNextPage ? 'Loading…' : 'Load older entries'}
          </Button>
        </div>
      )}
    </div>
  );
}
