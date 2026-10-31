import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ShieldCheck, MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import axios from 'axios';
import { authApi } from '@/services/endpoints';
import { useAuthStore } from '@/store/authStore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export const OPEN_EMAIL_SETUP = 'sams:open-email-setup';
const SKIP_KEY = 'sams-email-setup-skipped';
const RESEND_SECONDS = 45;

const messageOf = (error: unknown) =>
  axios.isAxiosError(error) ? (error.response?.data as { message?: string })?.message ?? 'Something went wrong' : 'Something went wrong';

const skippedThisSession = () => {
  try { return sessionStorage.getItem(SKIP_KEY) === '1'; } catch { return false; }
};

/** First-login setup: replace the starting password, then add and verify a real email. */
export function AccountSetupDialog() {
  const user = useAuthStore((s) => s.user);
  const patchUser = useAuthStore((s) => s.patchUser);
  const setAccessToken = useAuthStore((s) => s.setAccessToken);
  const queryClient = useQueryClient();

  const [skipped, setSkipped] = useState(skippedThisSession);
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [email, setEmail] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState('');
  const [devCode, setDevCode] = useState<string>();
  const [wait, setWait] = useState(0);
  // opened from the profile page, also to replace an email that is already verified
  const [forced, setForced] = useState(false);

  useEffect(() => {
    const open = () => { setForced(true); setSkipped(false); setCodeSent(false); setCode(''); };
    window.addEventListener(OPEN_EMAIL_SETUP, open);
    return () => window.removeEventListener(OPEN_EMAIL_SETUP, open);
  }, []);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  if (!user) return null;
  const needsPassword = !!user.mustChangePassword;
  const needsEmail = !user.emailVerifiedAt || forced;
  if (!needsPassword && (!needsEmail || (skipped && !forced))) return null;

  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    try { await job(); } catch (error) { toast.error(messageOf(error)); } finally { setBusy(false); }
  };

  const savePassword = () => run(async () => {
    const { data } = await authApi.changePassword(current, next);
    setAccessToken(data.data!.accessToken);
    patchUser({ mustChangePassword: false });
    await queryClient.invalidateQueries(); // pages that were refused while the password was unchanged
    toast.success('Password updated');
  });

  const sendCode = () => run(async () => {
    const { data } = await authApi.requestEmailCode(email.trim());
    setCodeSent(true);
    setDevCode(data.data?.devCode);
    setWait(RESEND_SECONDS);
    toast.success(`Code sent to ${email.trim()}`);
  });

  const verify = () => run(async () => {
    const { data } = await authApi.verifyEmail(code);
    patchUser({ contactEmail: data.data!.email, emailVerifiedAt: new Date().toISOString() });
    setForced(false);
    toast.success('Email verified. Alerts and password resets will go there.');
  });

  const passwordProblem =
    next && next.length < 8 ? 'Use at least 8 characters' : confirm && next !== confirm ? 'The two passwords do not match' : '';
  const canSavePassword = !!current && next.length >= 8 && next === confirm;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/55 p-4 backdrop-blur-sm sm:items-center" role="dialog" aria-modal="true">
      <Card className="max-h-[92vh] w-full max-w-md overflow-y-auto">
        {needsPassword ? (
          <>
            <CardHeader>
              <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary"><ShieldCheck className="h-5 w-5" /></div>
              <CardTitle className="font-display text-2xl">Choose your own password</CardTitle>
              <CardDescription>You signed in with the password you were given. Pick a new one before you continue.</CardDescription>
            </CardHeader>
            <CardContent>
              <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (canSavePassword) void savePassword(); }}>
                <div className="space-y-2">
                  <Label htmlFor="cur">Current password</Label>
                  <Input id="cur" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="new">New password</Label>
                  <Input id="new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="conf">Repeat new password</Label>
                  <Input id="conf" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
                  {passwordProblem && <p className="text-xs text-danger">{passwordProblem}</p>}
                </div>
                <Button className="w-full" type="submit" disabled={busy || !canSavePassword}>{busy ? 'Saving…' : 'Save password'}</Button>
              </form>
            </CardContent>
          </>
        ) : (
          <>
            <CardHeader>
              <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary"><MailCheck className="h-5 w-5" /></div>
              <CardTitle className="font-display text-2xl">Verify your email</CardTitle>
              <CardDescription>
                Class alerts, leave updates and password resets are sent here. Without a verified email you cannot reset a forgotten password yourself.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!codeSent ? (
                <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (email.trim()) void sendCode(); }}>
                  <div className="space-y-2">
                    <Label htmlFor="mail">Your email</Label>
                    <Input id="mail" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
                  </div>
                  <Button className="w-full" type="submit" disabled={busy || !email.trim()}>{busy ? 'Sending…' : 'Send code'}</Button>
                  <button type="button" className="w-full text-center text-sm text-muted-foreground hover:text-foreground" onClick={() => { try { sessionStorage.setItem(SKIP_KEY, '1'); } catch { /* private mode */ } setSkipped(true); setForced(false); }}>
                    {forced ? 'Cancel' : 'Do this later'}
                  </button>
                </form>
              ) : (
                <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (code.length === 6) void verify(); }}>
                  <div className="space-y-2">
                    <Label htmlFor="otp">6-digit code sent to {email.trim()}</Label>
                    <Input id="otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="text-center font-mono text-xl tracking-[0.5em]" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
                    {devCode && <p className="text-xs text-muted-foreground">Mail is not configured on this server. Code for testing: <span className="font-mono">{devCode}</span></p>}
                  </div>
                  <Button className="w-full" type="submit" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Verify email'}</Button>
                  <div className="flex justify-between text-sm">
                    <button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => { setCodeSent(false); setCode(''); }}>Change email</button>
                    <button type="button" className="text-primary disabled:text-muted-foreground" disabled={wait > 0 || busy} onClick={() => void sendCode()}>
                      {wait > 0 ? `Resend in ${wait}s` : 'Resend code'}
                    </button>
                  </div>
                </form>
              )}
            </CardContent>
          </>
        )}
      </Card>
    </div>
  );
}
