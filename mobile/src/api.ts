import axios from 'axios';
import Constants from 'expo-constants';
import * as SecureStore from './secureStore';

// Override with EXPO_PUBLIC_API_URL for a local backend, e.g. http://192.168.x.x:5005/api/v1
export const API_URL: string =
  process.env.EXPO_PUBLIC_API_URL ?? (Constants.expoConfig?.extra?.apiUrl as string);

const ACCESS = 'accessToken';
const REFRESH = 'refreshToken';

export const api = axios.create({
  baseURL: API_URL,
  headers: { 'X-Client': 'mobile' },
});

export async function saveTokens(accessToken: string, refreshToken?: string) {
  await SecureStore.setItemAsync(ACCESS, accessToken);
  if (refreshToken) await SecureStore.setItemAsync(REFRESH, refreshToken);
}

export async function clearTokens() {
  await SecureStore.deleteItemAsync(ACCESS);
  await SecureStore.deleteItemAsync(REFRESH);
}

export const hasSession = async () => !!(await SecureStore.getItemAsync(ACCESS));

/** Set by the auth provider so an expired session or a forced password change updates the UI. */
export const authEvents: { expired?: () => void; mustChange?: () => void } = {};

/** Query function for a GET that returns the API's `data` field. */
export const get = <T = any>(url: string, params?: Record<string, unknown>) => async (): Promise<T> =>
  (await api.get(url, { params })).data.data;

export function errorMessage(error: any, fallback = 'Something went wrong') {
  if (!error?.response) return 'No connection. Check your internet and try again.';
  return error.response.data?.message ?? fallback;
}

/** For downloads that bypass axios (report files). */
export const accessToken = () => SecureStore.getItemAsync(ACCESS);

api.interceptors.request.use(async (config) => {
  const token = await SecureStore.getItemAsync(ACCESS);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// On 401: exchange the stored refresh token once, then retry; otherwise drop the session.
api.interceptors.response.use(undefined, async (error) => {
  const original = error.config;
  if (error.response?.status === 403 && error.response.data?.meta?.code === 'PASSWORD_CHANGE_REQUIRED') {
    authEvents.mustChange?.();
  }
  if (error.response?.status !== 401 || original._retry || original.url?.includes('/auth/')) {
    return Promise.reject(error);
  }
  original._retry = true;
  const refreshToken = await SecureStore.getItemAsync(REFRESH);
  if (!refreshToken) {
    // nothing to renew with: the session is over, so send the user back to sign in
    await clearTokens();
    authEvents.expired?.();
    return Promise.reject(error);
  }
  try {
    const { data } = await api.post('/auth/refresh-token', { refreshToken });
    await saveTokens(data.data.accessToken, data.data.refreshToken);
    original.headers.Authorization = `Bearer ${data.data.accessToken}`;
    return api(original);
  } catch (e: any) {
    // only a rejected refresh ends the session; a network error keeps the user signed in offline
    if (e?.response) {
      await clearTokens();
      authEvents.expired?.();
    }
    return Promise.reject(e);
  }
});
