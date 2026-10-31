import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform, type MotionValue } from 'framer-motion';
import { ArrowRight, Bell, Check, CloudCheck, FileSpreadsheet, FileText, QrCode, WifiOff } from 'lucide-react';
import { APP_NAME } from '@/config/app';
import { BrandMark } from '@/components/shared/BrandMark';
import { ThemeToggle } from '@/components/shared/ThemeToggle';
import { Button } from '@/components/ui/button';
import { Eyebrow, Reveal, Tilt, WordRise } from '@/components/landing/motion';
import { cn } from '@/lib/utils';

const ink = 'rounded-full bg-slate-900 px-6 text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200';

const ROSTER = [
  { name: 'Amina Rahman', id: '2024001' },
  { name: 'Karim Hossain', id: '2024002' },
  { name: 'Nusrat Jahan', id: '2024003' },
  { name: 'Rafi Ahmed', id: '2024004' },
];

const PROBLEMS = [
  { title: 'Records get lost', body: 'Paper sheets are misplaced, filled in late and cannot be searched. Every report has to be retyped.' },
  { title: 'Proxy attendance', body: 'A QR code that expires within minutes requires the student to be present in order to check in.', hot: true },
  { title: 'Follow-up is manual', body: 'Low attendance is usually found at the end of term. SAMS flags it as it happens and notifies the student.' },
];

const FEATURES = [
  { tag: '01 · QR check-in', title: 'Scan to check in.', body: 'Staff open a QR code for the session and students scan it from their phones. The code expires after a short window, and staff can still mark attendance by hand.', bg: 'bg-[#EFEAFF] dark:bg-violet-400/10', demo: <QrDemo /> },
  { tag: '02 · Offline', title: 'Offline marking.', body: 'Download the roster while connected, then mark students present, absent, late or excused without a connection. Records upload automatically once the device is back online.', bg: 'bg-[#E3EEFF] dark:bg-blue-400/10', demo: <OfflineDemo /> },
  { tag: '03 · Leave and alerts', title: 'Leave and alerts.', body: 'Students submit leave with dates, courses and a reason. Staff approve it from one inbox and the days are recorded as excused. Students are alerted by push, email or SMS when attendance falls.', bg: 'bg-[#E4F6FB] dark:bg-cyan-400/10', demo: <LeaveDemo /> },
  { tag: '04 · Import and reports', title: 'Import and reports.', body: 'Upload an Excel or CSV file of students, classes and sections, check the preview, then import. Export attendance as PDF or Excel by date range, section, course or defaulters.', bg: 'bg-[#F1F4FA] dark:bg-slate-400/10', demo: <ImportDemo /> },
];

const NOTES = [
  { who: 'Students', bg: 'bg-[#EFEAFF] dark:bg-violet-300/20', tilt: '-rotate-2', points: ['Scan the session QR to check in', 'View attendance by course', 'Submit leave and track the decision', 'Receive alerts when attendance is low'] },
  { who: 'Teachers and CRs', bg: 'bg-[#DCEAFF] dark:bg-blue-300/20', tilt: 'rotate-1', points: ['Mark attendance for a section from a phone', 'Open a QR code for each session', 'Review leave requests for the section', 'Keep marking while offline'] },
  { who: 'Administrators', bg: 'bg-[#FFF8E6] dark:bg-amber-300/15', tilt: '-rotate-1', points: ['Import students, classes and sections', 'Manage courses, routines and notices', 'Monitor trends and defaulters', 'Export reports for records'] },
];

/** steps through 0..max then restarts */
function useLoop(ms: number, max: number) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setN((v) => (v >= max ? 0 : v + 1)), ms);
    return () => clearInterval(t);
  }, [ms, max]);
  return n;
}

const panel = 'rounded-2xl border border-white/70 bg-white p-5 shadow-[0_20px_50px_-25px_rgba(30,40,80,0.35)] dark:border-white/10 dark:bg-dark-surface';

function RosterDemo() {
  const n = useLoop(1000, ROSTER.length + 2);
  const present = Math.min(n, ROSTER.length);
  return (
    <div className="relative mx-auto w-full max-w-md">
      <div className={panel}>
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs text-muted-foreground">Section A · Today, 10:00</p>
            <p className="font-display text-xl font-semibold">Data Structures</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" /> QR open
          </span>
        </div>
        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-white/10">
          <motion.div className="h-full rounded-full bg-primary" animate={{ width: `${(present / ROSTER.length) * 100}%` }} />
        </div>
        <p className="mt-2 text-xs text-muted-foreground"><b className="text-slate-900 dark:text-white">{present}</b> of {ROSTER.length} present</p>
        <ul className="mt-3 divide-y divide-slate-100 dark:divide-white/10">
          {ROSTER.map((s, i) => (
            <li key={s.id} className="flex items-center gap-3 py-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold dark:bg-white/10">{s.name.split(' ').map((w) => w[0]).join('')}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{s.name}</p>
                <p className="font-mono text-xs text-muted-foreground">{s.id}</p>
              </div>
              <AnimatePresence mode="wait" initial={false}>
                {i < n ? (
                  <motion.span key="p" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2.5 py-1 text-xs font-semibold text-success">
                    <Check className="h-3 w-3" /> Present
                  </motion.span>
                ) : (
                  <motion.span key="w" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="rounded-full border border-slate-200 px-2.5 py-1 text-xs text-muted-foreground dark:border-white/15">Waiting</motion.span>
                )}
              </AnimatePresence>
            </li>
          ))}
        </ul>
      </div>
      <AnimatePresence>
        {n > ROSTER.length && (
          <motion.div initial={{ opacity: 0, y: 16, x: 16 }} animate={{ opacity: 1, y: 0, x: 0 }} exit={{ opacity: 0 }} className={cn(panel, 'absolute -bottom-6 -right-2 flex max-w-[15rem] items-start gap-3 p-3 sm:-right-8')}>
            <span className="rounded-lg bg-warning/15 p-1.5 text-warning"><Bell className="h-4 w-4" /></span>
            <div>
              <p className="text-sm font-semibold">Low attendance alert</p>
              <p className="text-xs text-muted-foreground">Karim H. is at 68%. Sent by push and email.</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function QrDemo() {
  const n = useLoop(1400, 2);
  const cells = Array.from({ length: 81 }, (_, i) => (i * 7 + Math.floor(i / 9) * 3) % 5 < 3);
  return (
    <div className="mx-auto flex w-64 flex-col items-center rounded-[2rem] border-4 border-[#8f89e8] bg-white p-5 shadow-[0_30px_60px_-30px_rgba(80,70,200,0.5)] dark:bg-dark-surface">
      <p className="mb-3 text-xs font-semibold text-muted-foreground">Scan to check in</p>
      <div className="relative grid grid-cols-9 gap-[3px] overflow-hidden rounded-lg bg-white p-2 dark:bg-slate-100">
        {cells.map((on, i) => <span key={i} className={cn('h-4 w-4 rounded-[2px]', on ? 'bg-slate-900' : 'bg-transparent')} />)}
        <motion.span className="absolute inset-x-0 h-0.5 bg-primary shadow-[0_0_10px_2px] shadow-primary/60" animate={{ top: ['6%', '94%', '6%'] }} transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }} />
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Expires in 12:00</p>
      <div className="mt-3 h-9 w-full">
        <AnimatePresence>
          {n === 2 && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-center justify-center gap-1.5 rounded-full bg-success/10 py-2 text-xs font-semibold text-success">
              <Check className="h-3.5 w-3.5" /> Amina checked in
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function OfflineDemo() {
  const n = useLoop(1300, 3);
  const states = [
    { icon: WifiOff, label: 'Offline', sub: '3 records saved on this phone', tone: 'text-warning bg-warning/10' },
    { icon: WifiOff, label: 'Offline', sub: '6 records saved on this phone', tone: 'text-warning bg-warning/10' },
    { icon: CloudCheck, label: 'Back online', sub: 'Syncing 6 records…', tone: 'text-primary bg-primary/10' },
    { icon: CloudCheck, label: 'All synced', sub: 'Nothing waiting to upload', tone: 'text-success bg-success/10' },
  ];
  const s = states[n];
  return (
    <div className={cn(panel, 'mx-auto max-w-sm space-y-4')}>
      <p className="font-display text-xl font-semibold">Today’s sessions</p>
      <AnimatePresence mode="wait">
        <motion.div key={n} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={cn('flex items-center gap-3 rounded-xl p-3', s.tone)}>
          <s.icon className="h-5 w-5" />
          <div>
            <p className="text-sm font-semibold">{s.label}</p>
            <p className="text-xs opacity-80">{s.sub}</p>
          </div>
        </motion.div>
      </AnimatePresence>
      <div className="space-y-2">
        {['Present', 'Absent', 'Late', 'Excused'].map((x, i) => (
          <div key={x} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-white/5">
            <span>{ROSTER[i].name}</span>
            <span className="text-xs font-semibold text-muted-foreground">{x}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function LeaveDemo() {
  const n = useLoop(1500, 2);
  return (
    <div className="mx-auto max-w-sm space-y-3">
      <div className={panel}>
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold">Leave request · 2 days</p>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={n > 0 ? 'a' : 'p'} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} className={cn('rounded-full px-2.5 py-1 text-xs font-semibold', n > 0 ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning')}>
              {n > 0 ? 'Approved · Excused' : 'Pending'}
            </motion.span>
          </AnimatePresence>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">Amina Rahman · Mon–Tue · Medical</p>
      </div>
      <AnimatePresence>
        {n === 2 && (
          <motion.div initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className={cn(panel, 'flex items-center gap-3 p-3')}>
            <span className="rounded-lg bg-primary/10 p-1.5 text-primary"><Bell className="h-4 w-4" /></span>
            <p className="text-xs">Your leave was approved. Those days are marked excused.</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ImportDemo() {
  const n = useLoop(1100, 4);
  return (
    <div className="mx-auto max-w-sm space-y-3">
      <div className={cn(panel, 'space-y-3')}>
        <div className="flex items-center gap-3">
          <span className="rounded-lg bg-primary/10 p-2 text-primary"><FileSpreadsheet className="h-5 w-5" /></span>
          <div>
            <p className="text-sm font-semibold">class-8-students.xlsx</p>
            <p className="text-xs text-muted-foreground">Checking rows…</p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          {[['New', 40 * Math.min(n, 3), 'text-success'], ['Already there', 2 * Math.min(n, 3), 'text-muted-foreground'], ['Fix needed', n > 1 ? 1 : 0, 'text-danger']].map(([l, v, c]) => (
            <div key={l as string} className="rounded-lg bg-slate-50 p-2 dark:bg-white/5">
              <p className={cn('font-display text-2xl font-semibold', c as string)}>{v}</p>
              <p className="text-[11px] text-muted-foreground">{l}</p>
            </div>
          ))}
        </div>
      </div>
      <div className={cn(panel, 'flex items-center gap-3 p-3')}>
        <span className="rounded-lg bg-secondary/10 p-1.5 text-secondary"><FileText className="h-4 w-4" /></span>
        <p className="text-xs">Defaulters report · PDF and Excel · ready to download</p>
      </div>
    </div>
  );
}


function Nav() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <header
      className={cn(
        'fixed left-1/2 top-3.5 z-50 flex w-[min(1120px,calc(100%-32px))] -translate-x-1/2 items-center justify-between rounded-full py-2.5 pl-4 pr-2.5 backdrop-blur-xl transition-all duration-300',
        scrolled ? 'bg-white/90 shadow-[0_10px_30px_-14px_rgba(20,40,80,0.35)] dark:bg-dark-surface/90' : 'bg-white/50 ring-1 ring-white/60 dark:bg-white/5 dark:ring-white/10'
      )}
    >
      <Link to="/" className="flex items-center gap-2.5">
        <BrandMark className="h-8 w-8" />
        <span className="hidden font-display text-lg font-semibold sm:block">{APP_NAME}</span>
      </Link>
      <nav className="hidden items-center gap-1 text-sm font-medium text-slate-600 dark:text-slate-300 md:flex">
        {[['Features', '#features'], ['Roles', '#roles']].map(([l, h]) => (
          <a key={l} href={h} className="rounded-full px-3.5 py-2 transition-colors hover:bg-slate-900/5 hover:text-slate-900 dark:hover:bg-white/10 dark:hover:text-white">{l}</a>
        ))}
        <Link to="/lookup" className="rounded-full px-3.5 py-2 transition-colors hover:bg-slate-900/5 hover:text-slate-900 dark:hover:bg-white/10 dark:hover:text-white">Student lookup</Link>
      </nav>
      <div className="flex items-center gap-1.5">
        <ThemeToggle />
        <Button variant="ghost" size="sm" className="rounded-full" asChild><Link to="/login">Sign in</Link></Button>
        <Button size="sm" className={ink} asChild><Link to="/register">Get started</Link></Button>
      </div>
    </header>
  );
}

/** product window that starts tipped back and stands up as it scrolls into view; floating cards drift at different depths */
function HeroStage() {
  const calm = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 95%', 'start 25%'] });
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const rotateX = useTransform(scrollYProgress, [0, 1], [calm ? 0 : 26, 0]);
  const rotateY = useSpring(useTransform(px, [-0.5, 0.5], [-6, 6]), { stiffness: 120, damping: 20 });
  const fx = (d: number) => useTransform(px, (v) => (calm ? 0 : v * d));
  const fy = (d: number) => useTransform([py, scrollYProgress], ([y, t]: number[]) => (calm ? 0 : y * d - t * d * 3));
  const bars = [62, 74, 70, 88, 81, 92, 85];

  return (
    <div
      ref={ref}
      className="relative mx-auto mt-14 w-full max-w-5xl [perspective:1600px]"
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse') return;
        px.set(e.clientX / window.innerWidth - 0.5);
        py.set(e.clientY / window.innerHeight - 0.5);
      }}
    >
      <motion.div style={{ rotateX, rotateY, transformOrigin: '50% 100%' }} className="overflow-hidden rounded-2xl border border-white/70 bg-white/80 shadow-[0_40px_90px_-30px_rgba(20,50,100,0.45)] backdrop-blur dark:border-white/10 dark:bg-dark-surface/80">
        <div className="flex items-center gap-1.5 border-b border-slate-200/80 px-4 py-3 dark:border-white/10">
          <span className="h-2.5 w-2.5 rounded-full bg-[#ff6159]" /><span className="h-2.5 w-2.5 rounded-full bg-[#ffbd2e]" /><span className="h-2.5 w-2.5 rounded-full bg-[#28c940]" />
          <span className="ml-3 rounded-md bg-slate-100 px-3 py-0.5 text-[11px] text-muted-foreground dark:bg-white/10">sams · Section A · Today</span>
        </div>
        <div className="grid gap-6 p-6 sm:p-8 md:grid-cols-[1.25fr_1fr]">
          <RosterDemo />
          <div className="space-y-4">
            <div className={cn(panel, 'space-y-3')}>
              <p className="text-sm font-semibold">Attendance this week</p>
              <div className="flex h-28 items-end gap-2">
                {bars.map((h, i) => (
                  <motion.div key={i} className="flex-1 rounded-t bg-primary/80" initial={{ height: 0 }} whileInView={{ height: `${h}%` }} viewport={{ once: true }} transition={{ duration: 0.8, delay: 0.3 + i * 0.07, ease: [0.22, 1, 0.36, 1] }} />
                ))}
              </div>
              <div className="flex justify-between text-[10px] text-muted-foreground">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i}>{d}</span>)}</div>
            </div>
            <div className={cn(panel, 'space-y-2')}>
              <p className="text-sm font-semibold">Needs a follow-up</p>
              {['Karim Hossain · 68%', 'Rafi Ahmed · 72%'].map((x) => (
                <div key={x} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-white/5"><span>{x}</span><span className="rounded-full bg-warning/15 px-2 py-0.5 font-semibold text-warning">Notify</span></div>
              ))}
            </div>
          </div>
        </div>
      </motion.div>

      <motion.div style={{ x: fx(40), y: fy(30) }} className="pointer-events-none absolute -left-4 top-16 z-10 hidden w-56 md:block lg:-left-12">
        <div className="animate-bob rounded-xl border border-white/80 bg-white p-3 shadow-[0_24px_40px_-20px_rgba(20,40,90,0.5)] dark:border-white/10 dark:bg-dark-surface">
          <div className="flex items-center gap-2.5"><span className="rounded-lg bg-primary/10 p-1.5 text-primary"><QrCode className="h-4 w-4" /></span><div><p className="text-xs font-semibold">Checked in by QR</p><p className="text-[11px] text-muted-foreground">Amina Rahman · 10:02</p></div></div>
        </div>
      </motion.div>
      <motion.div style={{ x: fx(-30), y: fy(55) }} className="pointer-events-none absolute -right-4 bottom-10 z-10 hidden w-56 md:block lg:-right-10">
        <div className="animate-bob rounded-xl border border-white/80 bg-white p-3 shadow-[0_24px_40px_-20px_rgba(20,40,90,0.5)] [animation-delay:-2s] dark:border-white/10 dark:bg-dark-surface">
          <div className="flex items-center gap-2.5"><span className="rounded-lg bg-success/10 p-1.5 text-success"><Check className="h-4 w-4" /></span><div><p className="text-xs font-semibold">Leave approved</p><p className="text-[11px] text-muted-foreground">Marked excused · 2 days</p></div></div>
        </div>
      </motion.div>
    </div>
  );
}

/** cards stick near the top; as the next one slides over, the one beneath shrinks slightly */
function StackCard({ f, i, n, progress }: { f: (typeof FEATURES)[number]; i: number; n: number; progress: MotionValue<number> }) {
  const last = i === n - 1;
  const scale = useTransform(progress, [i / n, (i + 1) / n], [1, last ? 1 : 0.95]);
  return (
    <div className="sticky mb-[10vh]" style={{ top: 96 + i * 14 }}>
      <motion.div style={{ scale, transformOrigin: '50% 0%' }} className="glow-border relative isolate grid items-center gap-8 rounded-[2rem] bg-surface p-6 shadow-[0_30px_70px_-40px_rgba(17,34,85,0.4)] ring-1 ring-slate-200 dark:bg-dark-surface dark:ring-white/10 sm:p-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-14">
        <div className="space-y-5">
          <Eyebrow>{f.tag}</Eyebrow>
          <WordRise as="h3" text={f.title} className="font-display text-3xl font-semibold leading-tight tracking-tight" />
          <p className="text-muted-foreground">{f.body}</p>
          <Button asChild className={ink}><Link to="/register">Get started <ArrowRight className="ml-1 h-4 w-4" /></Link></Button>
        </div>
        <div className={cn('rounded-2xl p-6 sm:p-10', f.bg)}>{f.demo}</div>
      </motion.div>
    </div>
  );
}

function StackedFeatures() {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 80%', 'end 60%'] });
  return (
    <div ref={ref} className="relative">
      {FEATURES.map((f, i) => (
        <StackCard key={f.tag} f={f} i={i} n={FEATURES.length} progress={scrollYProgress} />
      ))}
    </div>
  );
}

export default function LandingPage() {
  return (
    <div className="min-h-screen overflow-x-clip bg-background text-slate-900 dark:bg-dark-bg dark:text-slate-100">
      <Nav />

      <section className="relative overflow-hidden bg-gradient-to-b from-[#8fbdf0] via-[#c9e0fa] to-[#eef5ff] px-4 pb-16 pt-36 dark:from-[#101c44] dark:via-[#0d1737] dark:to-[#0a1024]">
        <div className="relative mx-auto max-w-5xl text-center">
          <WordRise as="h1" text="Attendance for every class." accentFrom={2} className="font-display text-5xl font-semibold leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl" />
          <motion.p initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.4 }} className="mx-auto mt-6 max-w-2xl text-lg text-slate-600 dark:text-slate-300">
            Mark attendance by QR code or by hand, online or offline. Handle leave requests, flag low attendance and export reports from one system.
          </motion.p>
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.55 }} className="mt-8 flex flex-wrap justify-center gap-3">
            <Button size="lg" className={ink} asChild><Link to="/register">Get started</Link></Button>
            <Button size="lg" variant="outline" className="rounded-full" asChild><Link to="/lookup">Look up a student</Link></Button>
          </motion.div>
          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">Runs in the browser and installs on a phone’s home screen.</p>
        </div>
        <HeroStage />
      </section>

      <section className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
        <div className="mx-auto max-w-4xl space-y-4 text-center">
          <Reveal><Eyebrow center>Why SAMS</Eyebrow></Reveal>
          <WordRise text="Problems with paper registers" className="font-display text-4xl font-semibold tracking-tight sm:text-5xl" />
        </div>
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {PROBLEMS.map((p, i) => (
            <Reveal key={p.title} index={i}>
              <Tilt className="h-full">
                <div className={cn('h-full rounded-2xl p-7', p.hot ? 'bg-primary text-white shadow-[0_30px_60px_-30px_rgba(47,107,255,0.55)]' : 'border border-slate-200 bg-surface dark:border-white/10 dark:bg-dark-surface')}>
                  <h3 className="font-display text-2xl font-semibold">{p.title}</h3>
                  <p className={cn('mt-3 text-sm leading-relaxed', p.hot ? 'text-white/85' : 'text-muted-foreground')}>{p.body}</p>
                </div>
              </Tilt>
            </Reveal>
          ))}
        </div>
      </section>

      <section id="features" className="mx-auto max-w-6xl px-4 pb-10 sm:px-6">
        <div className="mx-auto mb-14 max-w-4xl space-y-4 text-center">
          <Reveal><Eyebrow center>Features</Eyebrow></Reveal>
          <WordRise text="What SAMS does" className="font-display text-4xl font-semibold tracking-tight sm:text-5xl" />
        </div>
        <StackedFeatures />
      </section>

      <section id="roles" className="py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="mb-14 space-y-4">
            <Reveal><Eyebrow>Roles</Eyebrow></Reveal>
            <WordRise text="Who uses it" className="font-display text-4xl font-semibold tracking-tight sm:text-5xl" />
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {NOTES.map((n, i) => (
              <motion.div key={n.who} initial={{ opacity: 0, y: 40 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.12, duration: 0.6, ease: [0.22, 1, 0.36, 1] }} whileHover={{ rotate: 0, y: -6 }} className={cn('rounded-xl p-6 shadow-[0_14px_30px_-18px_rgba(0,0,0,0.35)]', n.bg, n.tilt)}>
                <h3 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">{n.who}</h3>
                <ul className="mt-4 space-y-2.5">
                  {n.points.map((p) => (
                    <li key={p} className="flex gap-2.5 text-sm text-slate-800 dark:text-slate-200"><Check className="mt-0.5 h-4 w-4 shrink-0" />{p}</li>
                  ))}
                </ul>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden bg-gradient-to-b from-[#9cc6f2] via-[#cfe3fb] to-[#eef5ff] py-24 text-slate-900 dark:from-[#14224f] dark:via-[#0f1a3d] dark:to-[#0b132c] dark:text-white">
        <div aria-hidden className="absolute -left-24 bottom-[-8rem] h-80 w-80 rounded-full bg-white/40 dark:bg-white/[0.04]" />
        <div aria-hidden className="absolute -right-16 top-[-6rem] h-72 w-72 rotate-45 bg-white/40 dark:bg-white/[0.04]" />
        <div className="relative mx-auto max-w-3xl space-y-6 px-4 text-center">
          <WordRise text="Set up your first class." className="font-display text-4xl font-semibold tracking-tight sm:text-5xl" />
          <Reveal index={1}><p className="text-slate-700 dark:text-white/70">Import your students and take attendance in your next session.</p></Reveal>
          <Reveal index={2}>
            <div className="flex flex-wrap justify-center gap-3">
              <Button size="lg" className={cn(ink, 'animate-ping2')} asChild><Link to="/register">Create an account</Link></Button>
              <Button size="lg" variant="ghost" className="rounded-full hover:bg-slate-900/5 dark:text-white dark:hover:bg-white/10" asChild><Link to="/login">Sign in</Link></Button>
            </div>
          </Reveal>
        </div>
      </section>

      <footer className="border-t border-slate-200 py-8 text-center text-sm text-muted-foreground dark:border-white/10">
        © {new Date().getFullYear()} {APP_NAME}
      </footer>
    </div>
  );
}
