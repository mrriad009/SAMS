import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { authApi, adminReportsApi, departmentApi } from '@/services/endpoints';
import { AlertPreferencesCard } from '@/components/shared/AlertPreferencesCard';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useReadOnlyStaff } from '@/hooks/useReadOnlyStaff';
import { cn } from '@/lib/utils';

const TERM_KEYS = ['term_label', 'term_count', 'term_months', 'term_start_month'] as const;

const PRESETS = [
  { id: 'university', name: 'University', hint: '8 semesters, 6 months each', values: { term_label: 'Semester', term_count: '8', term_months: '6', term_start_month: '7' } },
  { id: 'college', name: 'College', hint: '2 years, 12 months each', values: { term_label: 'Year', term_count: '2', term_months: '12', term_start_month: '7' } },
  { id: 'school', name: 'School', hint: 'Class 1–10, one per year', values: { term_label: 'Class', term_count: '10', term_months: '12', term_start_month: '1' } },
] as const;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export default function SettingsPage() {
  const readOnly = useReadOnlyStaff();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [profile, setProfile] = useState({ name: user?.name || '', phone: user?.phone || '' });
  const [passwords, setPasswords] = useState({ current: '', newPass: '' });
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [department, setDepartment] = useState({ code: '', name: '' });

  useQuery({
    queryKey: ['settings'],
    queryFn: async () => {
      const res = await adminReportsApi.getSettings();
      setSettings(res.data.data);
      return res.data.data;
    },
  });

  const { data: departments } = useQuery({
    queryKey: ['departments'],
    queryFn: async () => (await departmentApi.list()).data.data,
  });

  const addDepartment = useMutation({
    mutationFn: () => departmentApi.create(department),
    onSuccess: () => {
      toast.success('Department added');
      setDepartment({ code: '', name: '' });
      queryClient.invalidateQueries({ queryKey: ['departments'] });
      queryClient.invalidateQueries({ queryKey: ['app-config'] });
    },
    onError: (error: { response?: { data?: { message?: string } } }) => {
      toast.error(error.response?.data?.message || 'Could not add the department');
    },
  });

  const updateSettingsMutation = useMutation({
    mutationFn: (d: Record<string, string>) => adminReportsApi.updateSettings(d),
    onSuccess: () => {
      toast.success('Settings saved');
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      queryClient.invalidateQueries({ queryKey: ['app-config'] });
    },
  });

  const updateProfileMutation = useMutation({
    mutationFn: (d: { name: string; phone: string }) => adminReportsApi.updateProfile(d),
    onSuccess: () => toast.success('Profile updated'),
  });

  const saveStructure = useMutation({
    mutationFn: () => adminReportsApi.updateSettings(Object.fromEntries(TERM_KEYS.map((k) => [k, settings[k] ?? '']))),
    onSuccess: () => {
      toast.success('Academic structure saved. Every student’s current term was recalculated.');
      queryClient.invalidateQueries({ queryKey: ['settings'] });
      queryClient.invalidateQueries({ queryKey: ['app-config'] });
    },
    onError: (error: { response?: { data?: { message?: string } } }) => {
      toast.error(error.response?.data?.message || 'Could not save the academic structure');
    },
  });

  const activePreset = PRESETS.find((p) => TERM_KEYS.every((k) => (settings[k] ?? '') === p.values[k]))?.id;

  const changePassword = async () => {
    try {
      await authApi.changePassword(passwords.current, passwords.newPass);
      toast.success('Password changed');
      setPasswords({ current: '', newPass: '' });
    } catch {
      toast.error('Failed to change password');
    }
  };

  return (
    <div className="min-w-0 space-y-6 max-w-3xl">
      <div>
        <h2 className="font-display text-3xl font-semibold tracking-tight">Settings</h2>
        <p className="text-muted-foreground">{readOnly ? 'View-only system configuration' : 'System configuration and profile'}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Academic structure</CardTitle>
          <p className="text-sm text-muted-foreground">
            How your institution counts terms. Students move to the next term automatically from their batch year.
          </p>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-3">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={readOnly}
                onClick={() => setSettings({ ...settings, ...p.values })}
                className={cn(
                  'rounded-xl border p-4 text-left transition-colors disabled:cursor-not-allowed',
                  activePreset === p.id
                    ? 'border-primary bg-primary/5 ring-1 ring-primary'
                    : 'border-slate-200 hover:border-primary/50 dark:border-white/10'
                )}
              >
                <span className="block font-semibold">{p.name}</span>
                <span className="text-xs text-muted-foreground">{p.hint}</span>
              </button>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="term_label">Term name</Label>
              <Input id="term_label" readOnly={readOnly} placeholder="Semester" value={settings.term_label ?? ''} onChange={(e) => setSettings({ ...settings, term_label: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="term_count">Number of terms</Label>
              <Input id="term_count" type="number" min={1} max={20} readOnly={readOnly} value={settings.term_count ?? ''} onChange={(e) => setSettings({ ...settings, term_count: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="term_months">Each term lasts</Label>
              <select id="term_months" className="select-field" disabled={readOnly} value={settings.term_months ?? '6'} onChange={(e) => setSettings({ ...settings, term_months: e.target.value })}>
                {['3', '4', '6', '12'].map((m) => (
                  <option key={m} value={m}>{m} months</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="term_start_month">New batches start in</Label>
              <select id="term_start_month" className="select-field" disabled={readOnly} value={settings.term_start_month ?? '7'} onChange={(e) => setSettings({ ...settings, term_start_month: e.target.value })}>
                {MONTHS.map((m, i) => (
                  <option key={m} value={String(i + 1)}>{m}</option>
                ))}
              </select>
            </div>
          </div>
          {!readOnly && (
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={() => saveStructure.mutate()} disabled={saveStructure.isPending}>
                {saveStructure.isPending ? 'Saving…' : 'Save structure'}
              </Button>
              <span className="text-xs text-muted-foreground">Saving recalculates every student’s and class representative’s current term.</span>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>System Settings</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1">
            <Label>Attendance Threshold (%)</Label>
            <Input type="number" readOnly={readOnly} value={settings.attendance_threshold || '75'} onChange={(e) => setSettings({ ...settings, attendance_threshold: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label>Academic Year</Label>
            <Input readOnly={readOnly} value={settings.academic_year || ''} onChange={(e) => setSettings({ ...settings, academic_year: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label>App mode</Label>
            <select
              className="select-field"
              disabled={readOnly}
              value={settings.app_mode === 'advanced' ? 'advanced' : 'general'}
              onChange={(e) => setSettings({ ...settings, app_mode: e.target.value })}
            >
              <option value="general">General — quick attendance (section, calendar, ID grid)</option>
              <option value="advanced">Advanced — full admin panel</option>
            </select>
            <p className="text-xs text-muted-foreground">
              General mode opens the simplified attendance screen after login. Advanced shows all features.
            </p>
          </div>
          {!readOnly && (
            <Button
              onClick={() =>
                updateSettingsMutation.mutate({
                  attendance_threshold: settings.attendance_threshold ?? '75',
                  academic_year: settings.academic_year ?? '',
                  app_mode: settings.app_mode === 'advanced' ? 'advanced' : 'general',
                })
              }
            >
              Save settings
            </Button>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Departments</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <ul className="space-y-1 text-sm">
            {(departments || []).map((item) => (
              <li key={item.id}>{item.code} · {item.name}</li>
            ))}
          </ul>
          {!readOnly && (
            <div className="grid gap-2 sm:grid-cols-[8rem_1fr_auto]">
              <Input placeholder="EEE" value={department.code} onChange={(e) => setDepartment({ ...department, code: e.target.value })} />
              <Input placeholder="Department name" value={department.name} onChange={(e) => setDepartment({ ...department, name: e.target.value })} />
              <Button onClick={() => addDepartment.mutate()} disabled={addDepartment.isPending}>Add</Button>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Courses, routines, and staff stay inside their own department. Admins can see every department from this panel.
          </p>
        </CardContent>
      </Card>

      <AlertPreferencesCard />

      {!readOnly && (
        <>
          <Card>
            <CardHeader><CardTitle>Admin Profile</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1"><Label>Name</Label><Input value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} /></div>
              <div className="space-y-1"><Label>Phone</Label><Input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} /></div>
              <Button onClick={() => updateProfileMutation.mutate(profile)}>Update Profile</Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Change Password</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1"><Label>Current Password</Label><Input type="password" value={passwords.current} onChange={(e) => setPasswords({ ...passwords, current: e.target.value })} /></div>
              <div className="space-y-1"><Label>New Password</Label><Input type="password" value={passwords.newPass} onChange={(e) => setPasswords({ ...passwords, newPass: e.target.value })} /></div>
              <Button onClick={changePassword}>Change Password</Button>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
