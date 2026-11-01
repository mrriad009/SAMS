import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { api, authEvents, clearTokens, hasSession, saveTokens } from './api';

export interface User {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'teacher' | 'student';
  avatarUrl?: string | null;
  mustChangePassword?: boolean;
  contactEmail?: string | null;
  emailVerifiedAt?: string | null;
  profile?: {
    studentId?: string;
    teacherId?: string;
    department?: string;
    semester?: number | null;
    section?: string | null;
    staffType?: 'teacher' | 'cr';
    designation?: string;
    batchYear?: number | null;
  } | null;
}

interface AuthState {
  user: User | null;
  ready: boolean;
  emailSkipped: boolean;
  signIn: (login: string, password: string) => Promise<User>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
  patchUser: (changes: Partial<User>) => void;
  skipEmail: () => void;
}

const USER_KEY = 'sams-user';
const SKIP_KEY = 'sams-email-skipped-at';
const SKIP_DAYS = 7; // ask again after a week, like a gentle reminder
const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [emailSkipped, setEmailSkipped] = useState(false);

  const store = useCallback((next: User | null) => {
    setUser(next);
    void (next ? AsyncStorage.setItem(USER_KEY, JSON.stringify(next)) : AsyncStorage.removeItem(USER_KEY));
  }, []);

  const patchUser = useCallback((changes: Partial<User>) => {
    setUser((prev) => {
      const next = prev ? { ...prev, ...changes } : prev;
      if (next) void AsyncStorage.setItem(USER_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const refreshUser = useCallback(async () => {
    const { data } = await api.get('/auth/me');
    store(data.data);
  }, [store]);

  useEffect(() => {
    authEvents.expired = () => store(null);
    authEvents.mustChange = () => patchUser({ mustChangePassword: true });
  });

  // Start from the saved user so the app opens offline, then refresh it when the server answers.
  useEffect(() => {
    void (async () => {
      const skippedAt = Number(await AsyncStorage.getItem(SKIP_KEY));
      if (skippedAt && Date.now() - skippedAt < SKIP_DAYS * 86_400_000) setEmailSkipped(true);
      if (await hasSession()) {
        const saved = await AsyncStorage.getItem(USER_KEY);
        if (saved) setUser(JSON.parse(saved));
        setReady(true);
        refreshUser().catch((e) => {
          // 401: token rejected; 404: the account no longer exists on this server
          if (e?.response?.status === 401 || e?.response?.status === 404) void clearTokens().then(() => store(null));
        });
      } else {
        setReady(true);
      }
    })();
  }, [refreshUser, store]);

  const signIn = useCallback(
    async (login: string, password: string) => {
      const { data } = await api.post('/auth/login', { email: login.trim(), password });
      await saveTokens(data.data.accessToken, data.data.refreshToken);
      store(data.data.user);
      setEmailSkipped(false);
      void AsyncStorage.removeItem(SKIP_KEY);
      return data.data.user as User;
    },
    [store]
  );

  const signOut = useCallback(async () => {
    const refreshToken = await SecureStore.getItemAsync('refreshToken');
    // wait briefly so the request still carries the token, but never hang sign-out on a slow network
    await Promise.race([api.post('/auth/logout', { refreshToken }), new Promise((r) => setTimeout(r, 1500))]).catch(() => undefined);
    await clearTokens();
    store(null);
  }, [store]);

  const value = useMemo(
    () => ({ user, ready, emailSkipped, signIn, signOut, refreshUser, patchUser, skipEmail: () => { setEmailSkipped(true); void AsyncStorage.setItem(SKIP_KEY, String(Date.now())); } }),
    [user, ready, emailSkipped, signIn, signOut, refreshUser, patchUser]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}

/** Where a signed-in user belongs: first-login setup, the student tabs or the staff tabs. */
export function homeFor(user: User, emailSkipped: boolean) {
  if (user.mustChangePassword || (!user.emailVerifiedAt && !emailSkipped)) return '/setup' as const;
  return user.role === 'student' ? ('/(student)/home' as const) : ('/(staff)/attendance' as const);
}
