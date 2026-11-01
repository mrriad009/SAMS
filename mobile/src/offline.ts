import { useEffect, useState, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { onlineManager } from '@tanstack/react-query';
import { api } from './api';

// React Query pauses fetches and retries them when the phone is back online.
onlineManager.setEventListener((setOnline) =>
  NetInfo.addEventListener((state) => setOnline(!!state.isConnected && state.isInternetReachable !== false))
);

export function useOnline() {
  return useSyncExternalStore(
    (cb) => onlineManager.subscribe(cb),
    () => onlineManager.isOnline()
  );
}

export interface PendingAttendance {
  localId: string;
  sessionId: string | null;
  courseId: string;
  courseCode: string;
  date: string;
  records: Array<{ studentId: string; status: string }>;
  savedAt: string;
}

const QUEUE_KEY = 'sams-attendance-queue';
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export async function listPending(): Promise<PendingAttendance[]> {
  try {
    return JSON.parse((await AsyncStorage.getItem(QUEUE_KEY)) ?? '[]');
  } catch {
    return [];
  }
}

async function writePending(rows: PendingAttendance[]) {
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(rows));
  emit();
}

/** A later save for the same class replaces the earlier one, so the newest marks win. */
export async function enqueueAttendance(item: Omit<PendingAttendance, 'localId' | 'savedAt'>) {
  const rows = (await listPending()).filter((r) => !(r.courseId === item.courseId && r.date === item.date));
  rows.push({ ...item, localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, savedAt: new Date().toISOString() });
  await writePending(rows);
}

export async function submitAttendance(item: Pick<PendingAttendance, 'sessionId' | 'courseId' | 'date' | 'records'>) {
  let sessionId = item.sessionId;
  if (!sessionId) {
    // same defaults the web app uses when a class is started from the attendance screen
    const { data } = await api.post('/admin/sessions', {
      courseId: item.courseId,
      date: item.date,
      startTime: '09:00:00',
      endTime: '10:30:00',
      topic: 'Class',
      roomNumber: '—',
    });
    sessionId = data.data.id as string;
  }
  await api.post(`/admin/sessions/${sessionId}/attendance`, { records: item.records });
  return sessionId;
}

let flushing = false;

/** Sends every waiting save in order. A failed one stays queued so nothing marked offline is lost. */
export async function flushPending(): Promise<{ synced: number; left: number }> {
  if (flushing || !onlineManager.isOnline()) return { synced: 0, left: (await listPending()).length };
  flushing = true;
  let synced = 0;
  try {
    const left: PendingAttendance[] = [];
    for (const row of await listPending()) {
      try {
        await submitAttendance(row);
        synced += 1;
      } catch {
        left.push(row);
      }
    }
    await writePending(left);
    return { synced, left: left.length };
  } finally {
    flushing = false;
  }
}

export function usePending() {
  const [rows, setRows] = useState<PendingAttendance[]>([]);
  useEffect(() => {
    const load = () => void listPending().then(setRows);
    load();
    listeners.add(load);
    return () => {
      listeners.delete(load);
    };
  }, []);
  return rows;
}

/** Flushes the queue whenever the connection comes back. */
export function useAutoSync(onSynced?: (n: number) => void) {
  const online = useOnline();
  useEffect(() => {
    if (!online) return;
    void flushPending().then(({ synced }) => synced > 0 && onSynced?.(synced));
  }, [online, onSynced]);
}
