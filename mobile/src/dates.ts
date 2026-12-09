/** ISO weekday: 1=Mon … 7=Sun, matching the routine's `dayOfWeek`. */
export const isoDay = (d = new Date()) => (d.getDay() === 0 ? 7 : d.getDay());

/** Local YYYY-MM-DD, the format the API uses for class dates. */
export const todayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Saturday first, like the web routine.
export const WEEK_DAYS = [
  { value: 6, short: 'Sat' },
  { value: 7, short: 'Sun' },
  { value: 1, short: 'Mon' },
  { value: 2, short: 'Tue' },
  { value: 3, short: 'Wed' },
  { value: 4, short: 'Thu' },
  { value: 5, short: 'Fri' },
];

/** "14:10:00" → minutes since midnight */
export const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** Today's class that is running now, or starts within `lead` minutes (staff open the app just before class). */
export function classNow<T extends { dayOfWeek: number; startTime: string; endTime: string }>(slots: T[], d = new Date(), lead = 15, grace = 0): T | undefined {
  const now = d.getHours() * 60 + d.getMinutes();
  const today = slots.filter((s) => s.dayOfWeek === isoDay(d)).sort((a, b) => a.startTime.localeCompare(b.startTime));
  // a class running (or about to) wins; otherwise the latest one that ended less than `grace` minutes ago
  return (
    today.find((s) => minutes(s.startTime) - lead <= now && now < minutes(s.endTime)) ??
    today.filter((s) => minutes(s.endTime) <= now && now < minutes(s.endTime) + grace).pop()
  );
}

/** "14:10:00" → "2:10 PM" */
export function clock(time: string) {
  const [h, m] = time.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

export const shortDate = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** Announcements are stored as HTML on the web; the app shows plain text. */
export const plain = (html: string) =>
  html
    .replace(/<\/(p|div|li|h\d)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\n{2,}/g, '\n')
    .trim();
