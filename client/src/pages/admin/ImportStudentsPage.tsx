import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import { Download, FileSpreadsheet, ImageIcon, RefreshCw, Upload } from 'lucide-react';
import { toast } from 'sonner';
import {
  adminImportApi,
  type ImportDefaults,
  type ImportPreviewRow,
  type ImportRowData,
} from '@/services/endpoints';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

type Filter = 'all' | 'new' | 'exists' | 'error';

const IMAGE = /\.(png|jpe?g|bmp)$/i;

function apiMessage(error: unknown, fallback: string) {
  return axios.isAxiosError(error) ? (error.response?.data as { message?: string })?.message || fallback : fallback;
}

const STATUS: Record<ImportPreviewRow['status'], { label: string; variant: 'success' | 'secondary' | 'danger' }> = {
  new: { label: 'New', variant: 'success' },
  exists: { label: 'Already added', variant: 'secondary' },
  error: { label: 'Fix needed', variant: 'danger' },
};

function Stepper({ step }: { step: number }) {
  const steps = ['Upload', 'Review', 'Done'];
  return (
    <ol className="flex items-center gap-3 text-sm">
      {steps.map((label, i) => (
        <li key={label} className="flex items-center gap-3">
          <span
            className={cn(
              'flex h-6 w-6 items-center justify-center rounded-full border text-xs font-semibold',
              i <= step ? 'border-primary bg-primary text-white' : 'border-slate-300 text-muted-foreground'
            )}
          >
            {i + 1}
          </span>
          <span className={cn(i === step ? 'font-semibold' : 'text-muted-foreground')}>{label}</span>
          {i < steps.length - 1 && <span className="h-px w-8 bg-slate-300" />}
        </li>
      ))}
    </ol>
  );
}

/** a table cell that looks like text until you hover or focus it */
function EditCell({ value, onChange, className, label }: { value: string | number | undefined; onChange: (v: string) => void; className?: string; label: string }) {
  return (
    <input
      aria-label={label}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        'w-full min-w-0 rounded-md border border-transparent bg-transparent px-2 py-1 text-sm hover:border-slate-200 focus:border-primary focus:bg-white focus:outline-none dark:focus:bg-white/10',
        className
      )}
    />
  );
}

export default function ImportStudentsPage() {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState(0);
  const [rows, setRows] = useState<ImportPreviewRow[]>([]);
  const [newPrograms, setNewPrograms] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [dragging, setDragging] = useState(false);
  const [reading, setReading] = useState<'file' | 'photo'>('file');
  const [defaults, setDefaults] = useState<ImportDefaults>({});
  const [result, setResult] = useState<{ created: number; failed: Array<{ studentId: string; message: string }> } | null>(null);

  const show = (data: { rows: ImportPreviewRow[]; newPrograms: string[]; summary: { error: number } }) => {
    setRows(data.rows);
    setNewPrograms(data.newPrograms);
    setDirty(false);
    setFilter(data.summary.error ? 'error' : 'all');
  };

  const previewMutation = useMutation({
    mutationFn: async (file: File) => (await adminImportApi.preview(file, defaults)).data.data!,
    onSuccess: (data) => {
      show(data);
      setStep(1);
    },
    onError: (e) => toast.error(apiMessage(e, 'Could not read that file')),
  });

  const recheck = useMutation({
    mutationFn: async () => (await adminImportApi.validate(rows.map((r) => ({ row: r.row, ...r.data })), defaults)).data.data!,
    onSuccess: (data) => {
      show(data);
      toast.success('Rows checked again');
    },
    onError: (e) => toast.error(apiMessage(e, 'Could not check the rows')),
  });

  const commitMutation = useMutation({
    mutationFn: async () => (await adminImportApi.commit(rows.filter((r) => r.status === 'new').map((r) => r.data))).data.data!,
    onSuccess: (data) => {
      setResult(data);
      setStep(2);
      qc.invalidateQueries({ queryKey: ['admin-students'] });
    },
    onError: (e) => toast.error(apiMessage(e, 'Import failed')),
  });

  const downloadTemplate = async () => {
    try {
      const blob = await adminImportApi.template();
      const url = URL.createObjectURL(blob);
      Object.assign(document.createElement('a'), { href: url, download: 'student-import-template.xlsx' }).click();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast.error(apiMessage(e, 'Could not download the template'));
    }
  };

  const pick = (file?: File) => {
    if (!file) return;
    setReading(IMAGE.test(file.name) ? 'photo' : 'file');
    previewMutation.mutate(file);
  };

  const edit = (row: number, field: keyof ImportRowData, value: string) => {
    const numeric = field === 'level' || field === 'batchYear';
    setRows((rs) =>
      rs.map((r) => (r.row === row ? { ...r, data: { ...r.data, [field]: numeric ? Number(value) || undefined : value } } : r))
    );
    setDirty(true);
  };

  const restart = () => {
    setStep(0);
    setRows([]);
    setResult(null);
    setDirty(false);
  };

  const count = (s: ImportPreviewRow['status']) => rows.filter((r) => r.status === s).length;
  const shown = rows.filter((r) => filter === 'all' || r.status === filter);
  const toAdd = count('new');
  const setDefault = (k: keyof ImportDefaults) => (e: React.ChangeEvent<HTMLInputElement>) => setDefaults((d) => ({ ...d, [k]: e.target.value }));

  return (
    <div className="mx-auto max-w-5xl min-w-0 space-y-8">
      <div className="space-y-4">
        <div>
          <h2 className="font-display text-3xl font-semibold tracking-tight">Import students</h2>
          <p className="text-muted-foreground">
            Bring in a whole class from a spreadsheet or a photo of a list. Classes and sections are created from the rows.
          </p>
        </div>
        <Stepper step={step} />
      </div>

      {step === 0 && (
        <div className="space-y-6">
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardContent className="space-y-4 p-6">
                <h3 className="font-display text-xl font-semibold">1. Prepare your list</h3>
                <p className="text-sm text-muted-foreground">
                  One row per student. Needed: Student ID, Full Name, Program, Section, and a Class/Semester or a Batch Year.
                  Your own column names usually work — Roll, Class, Grade and Group are recognised.
                </p>
                <p className="text-sm text-muted-foreground">
                  A clear photo or screenshot of a printed list also works, as long as there is one student per line.
                </p>
                <Button variant="outline" onClick={downloadTemplate}>
                  <Download className="mr-2 h-4 w-4" />
                  Download template (.xlsx)
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <h3 className="mb-4 font-display text-xl font-semibold">2. Upload a spreadsheet or photo</h3>
                <button
                  type="button"
                  onClick={() => input.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    pick(e.dataTransfer.files[0]);
                  }}
                  className={cn(
                    'flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-10 text-center transition-colors',
                    dragging ? 'border-primary bg-primary/5' : 'border-slate-300 hover:border-primary/60'
                  )}
                >
                  {previewMutation.isPending ? (
                    <span className="text-sm text-muted-foreground">
                      {reading === 'photo' ? 'Reading the photo… this can take up to a minute' : 'Reading file…'}
                    </span>
                  ) : (
                    <>
                      <span className="flex gap-3 text-muted-foreground">
                        <FileSpreadsheet className="h-8 w-8" />
                        <ImageIcon className="h-8 w-8" />
                      </span>
                      <span className="font-medium">Drop a file here, or click to choose</span>
                      <span className="text-xs text-muted-foreground">.xlsx, .csv, .png or .jpg · up to 1,000 students</span>
                    </>
                  )}
                </button>
                <input
                  ref={input}
                  type="file"
                  accept=".xlsx,.csv,.png,.jpg,.jpeg,.bmp,image/*"
                  className="hidden"
                  onChange={(e) => {
                    pick(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardContent className="p-0">
              <details className="group">
                <summary className="cursor-pointer list-none p-6 font-medium [&::-webkit-details-marker]:hidden">
                  List missing some columns?
                  <span className="ml-2 text-sm font-normal text-muted-foreground">Fill in values that apply to every student.</span>
                </summary>
                <div className="grid gap-4 px-6 pb-6 sm:grid-cols-2 lg:grid-cols-4">
                  {(
                    [
                      ['program', 'Program', 'e.g. Science'],
                      ['level', 'Class / Semester', 'e.g. 8'],
                      ['section', 'Section', 'e.g. A'],
                      ['batchYear', 'Batch year', 'e.g. 2024'],
                    ] as const
                  ).map(([k, label, ph]) => (
                    <div key={k} className="space-y-1.5">
                      <Label htmlFor={`d-${k}`}>{label}</Label>
                      <Input id={`d-${k}`} placeholder={ph} value={defaults[k] ?? ''} onChange={setDefault(k)} />
                    </div>
                  ))}
                  <p className="text-xs text-muted-foreground sm:col-span-2 lg:col-span-4">
                    These fill only blank cells. Values already in your file or photo are kept.
                  </p>
                </div>
              </details>
            </CardContent>
          </Card>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              { key: 'new', label: 'Will be added', value: count('new') },
              { key: 'exists', label: 'Already in the system', value: count('exists') },
              { key: 'error', label: 'Need fixing', value: count('error') },
            ].map((s) => (
              <Card key={s.key}>
                <CardContent className="p-5">
                  <p className="font-display text-4xl font-semibold">{s.value}</p>
                  <p className="text-sm text-muted-foreground">{s.label}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          {newPrograms.length > 0 && (
            <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm dark:border-white/10 dark:bg-white/5">
              New program{newPrograms.length > 1 ? 's' : ''} will be created: <strong>{newPrograms.join(', ')}</strong>
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {(['all', 'new', 'exists', 'error'] as Filter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-sm',
                    filter === f ? 'border-primary bg-primary/10 font-semibold text-primary' : 'border-slate-200 text-muted-foreground dark:border-white/15'
                  )}
                >
                  {{ all: 'All', new: 'New', exists: 'Already added', error: 'Fix needed' }[f]}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">Click any cell to correct it, then re-check.</p>
          </div>

          <Card>
            <div className="max-h-[460px] overflow-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="sticky top-0 z-10">
                  <tr className="text-left">
                    <th className="p-3">Row</th>
                    <th className="p-3">Student ID</th>
                    <th className="p-3">Name</th>
                    <th className="p-3">Program</th>
                    <th className="p-3">Class</th>
                    <th className="p-3">Section</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                  {shown.map((r) => (
                    <tr key={r.row} className="align-top">
                      <td className="p-3 font-mono text-xs text-muted-foreground">{r.row}</td>
                      <td className="p-1.5"><EditCell label="Student ID" className="font-mono" value={r.data.studentId} onChange={(v) => edit(r.row, 'studentId', v)} /></td>
                      <td className="p-1.5"><EditCell label="Name" value={r.data.name} onChange={(v) => edit(r.row, 'name', v)} /></td>
                      <td className="p-1.5"><EditCell label="Program" value={r.data.program} onChange={(v) => edit(r.row, 'program', v)} /></td>
                      <td className="w-20 p-1.5"><EditCell label="Class" value={r.data.level ?? (r.data.batchYear ? `B${r.data.batchYear}` : '')} onChange={(v) => edit(r.row, 'level', v)} /></td>
                      <td className="w-20 p-1.5"><EditCell label="Section" value={r.data.section} onChange={(v) => edit(r.row, 'section', v)} /></td>
                      <td className="p-3">
                        <Badge variant={STATUS[r.status].variant}>{STATUS[r.status].label}</Badge>
                        {r.messages.length > 0 && <p className="mt-1 text-xs text-muted-foreground">{r.messages.join('; ')}</p>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button variant="ghost" onClick={restart}>Choose a different file</Button>
            <div className="flex flex-wrap items-center gap-3">
              {dirty ? (
                <>
                  <span className="text-sm text-muted-foreground">You edited rows. Check them again before importing.</span>
                  <Button variant="outline" disabled={recheck.isPending} onClick={() => recheck.mutate()}>
                    <RefreshCw className={cn('mr-2 h-4 w-4', recheck.isPending && 'animate-spin')} />
                    Re-check rows
                  </Button>
                </>
              ) : (
                <>
                  {count('error') > 0 && <span className="text-sm text-muted-foreground">Rows that need fixing are skipped.</span>}
                  <Button disabled={toAdd === 0 || commitMutation.isPending} onClick={() => commitMutation.mutate()}>
                    <Upload className="mr-2 h-4 w-4" />
                    {commitMutation.isPending ? 'Importing…' : `Import ${toAdd} student${toAdd === 1 ? '' : 's'}`}
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {step === 2 && result && (
        <Card>
          <CardContent className="space-y-4 p-8">
            <p className="font-display text-5xl font-semibold">{result.created}</p>
            <p className="text-lg">students imported.</p>
            <p className="text-sm text-muted-foreground">
              Each student signs in with their Student ID as both username and first password. Ask them to change it after signing in.
            </p>
            {result.failed.length > 0 && (
              <div className="rounded-xl border border-danger/40 p-3 text-sm">
                <p className="mb-1 font-semibold text-danger">{result.failed.length} could not be added</p>
                <ul className="list-disc pl-5">
                  {result.failed.map((f) => (
                    <li key={f.studentId}>
                      <span className="font-mono">{f.studentId}</span> — {f.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex gap-3 pt-2">
              <Button asChild><Link to="/admin/students">View students</Link></Button>
              <Button variant="outline" onClick={restart}>Import another file</Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
