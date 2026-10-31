import axios from 'axios';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';

// Override with EXPO_PUBLIC_API_URL for a local backend, e.g. http://192.168.x.x:5005/api/v1
const API_URL: string =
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

api.interceptors.request.use(async (config) => {
  const token = await SecureStore.getItemAsync(ACCESS);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// On 401: exchange the stored refresh token once, then retry; otherwise drop the session.
api.interceptors.response.use(undefined, async (error) => {
  const original = error.config;
  if (error.response?.status !== 401 || original._retry || original.url?.includes('/auth/')) {
    return Promise.reject(error);
  }
  original._retry = true;
  const refreshToken = await SecureStore.getItemAsync(REFRESH);
  if (!refreshToken) return Promise.reject(error);
  try {
    const { data } = await api.post('/auth/refresh-token', { refreshToken });
    await saveTokens(data.data.accessToken, data.data.refreshToken);
    original.headers.Authorization = `Bearer ${data.data.accessToken}`;
    return api(original);
  } catch (e) {
    await clearTokens();
    return Promise.reject(e);
  }
});
