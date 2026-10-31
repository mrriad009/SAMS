import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion, useInView, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';
import { cn } from '@/lib/utils';

/** fade + rise + de-blur on scroll; siblings can stagger with `index` */
export function Reveal({ children, index = 0, className }: { children: ReactNode; index?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 26, filter: 'blur(6px)' }}
      whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      viewport={{ once: true, amount: 0.15, margin: '0px 0px -6% 0px' }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: Math.min(index, 6) * 0.08 }}
    >
      {children}
    </motion.div>
  );
}

/** headline whose words rise out of a mask one after another */
export function WordRise({ text, className, delay = 0, as: Tag = 'h2', accentFrom }: { text: string; className?: string; delay?: number; as?: 'h1' | 'h2' | 'h3'; accentFrom?: number }) {
  const ref = useRef<HTMLHeadingElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.5 });
  return (
    <Tag ref={ref} className={className} aria-label={text}>
      {text.split(' ').map((w, i) => (
        <span key={i} aria-hidden className="inline-block overflow-hidden pb-[0.12em] align-bottom">
          <motion.span
            className={cn('inline-block', accentFrom != null && i >= accentFrom && 'animate-shimmer bg-gradient-to-r from-primary via-sky-600 to-primary bg-[length:200%_100%] bg-clip-text text-transparent')}
            initial={{ y: '110%' }}
            animate={seen ? { y: 0 } : undefined}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: delay + i * 0.045 }}
          >
            {w}&nbsp;
          </motion.span>
        </span>
      ))}
    </Tag>
  );
}

/** small uppercase label that types itself out once visible, with a caret */
export function TypedTag({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true });
  const calm = useReducedMotion();
  const [n, setN] = useState(calm ? text.length : 0);
  useEffect(() => {
    if (!seen || calm) return;
    const t = setInterval(() => setN((v) => (v >= text.length ? (clearInterval(t), v) : v + 1)), 55);
    return () => clearInterval(t);
  }, [seen, calm, text]);
  return (
    <span ref={ref} className={cn('inline-flex items-center rounded-full px-3 py-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.12em] ring-1 ring-inset ring-slate-900/15 dark:ring-white/20', className)} aria-label={text}>
      <span aria-hidden>{text.slice(0, n)}</span>
      {n < text.length && <span aria-hidden className="ml-px h-3 w-px animate-pulse bg-current" />}
      <span aria-hidden className="invisible w-0">{text.slice(n)}</span>
    </span>
  );
}

/** card that turns toward the pointer */
export function Tilt({ children, className, max = 8 }: { children: ReactNode; className?: string; max?: number }) {
  const calm = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rx = useSpring(useTransform(y, [-0.5, 0.5], [max, -max]), { stiffness: 200, damping: 20 });
  const ry = useSpring(useTransform(x, [-0.5, 0.5], [-max, max]), { stiffness: 200, damping: 20 });
  return (
    <motion.div
      className={className}
      style={calm ? undefined : { rotateX: rx, rotateY: ry, transformPerspective: 1000 }}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse') return;
        const r = e.currentTarget.getBoundingClientRect();
        x.set((e.clientX - r.left) / r.width - 0.5);
        y.set((e.clientY - r.top) / r.height - 0.5);
      }}
      onPointerLeave={() => {
        x.set(0);
        y.set(0);
      }}
    >
      {children}
    </motion.div>
  );
}

/** endless sideways chip row (list is doubled so the loop is seamless) */
export function Marquee({ items }: { items: string[] }) {
  const row = [...items, ...items];
  return (
    <div className="overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_12%,#000_88%,transparent)]">
      <div className="flex w-max animate-marquee gap-3 hover:[animation-play-state:paused]">
        {row.map((c, i) => (
          <span key={i} className="whitespace-nowrap rounded-full border border-slate-200 bg-surface px-4 py-2 text-sm dark:border-white/15 dark:bg-dark-surface">
            {c}
          </span>
        ))}
      </div>
    </div>
  );
}

/** section label: small uppercase text with a short rule, no pill */
export function Eyebrow({ children, center, className }: { children: ReactNode; center?: boolean; className?: string }) {
  const rule = <span aria-hidden className="h-px w-8 bg-current opacity-50" />;
  return (
    <p className={cn('flex items-center gap-3 font-mono text-xs font-medium uppercase tracking-[0.16em] text-primary', center && 'justify-center', className)}>
      {rule}
      {children}
      {center && rule}
    </p>
  );
}
