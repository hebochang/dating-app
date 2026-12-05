import { Platform } from 'react-native';

export type PasswordMode = 'login' | 'register';
export type Tokens = { userId: string; accessToken: string; refreshToken: string; expiresAt: string };

export function isTokens(value: unknown): value is Tokens {
  if (!value || typeof value !== 'object') return false;
  const data = value as Partial<Tokens>;
  return typeof data.userId === 'string' && !!data.userId &&
    typeof data.accessToken === 'string' && !!data.accessToken &&
    typeof data.refreshToken === 'string' && !!data.refreshToken &&
    typeof data.expiresAt === 'string' && Number.isFinite(Date.parse(data.expiresAt));
}

export function apiOrigin(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '');
  if (configured) {
    const url = new URL(configured);
    if (url.username || url.password || url.search || url.hash ||
        (url.protocol !== 'https:' && !(__DEV__ && url.protocol === 'http:'))) {
      throw new Error('请配置有效的 HTTPS 接口地址。');
    }
    return configured;
  }
  if (Platform.OS === 'web') return window.location.origin;
  if (__DEV__) return Platform.OS === 'android' ? 'http://10.0.2.2:18080' : 'http://127.0.0.1:18080';
  throw new Error('请配置账号服务的 HTTPS 地址。');
}

export class AccountError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export async function postJson<T>(
  origin: string,
  path: string,
  body: object,
  { accessToken, key, messages, fallback = '服务暂时不可用，请稍后重试。' }: {
    accessToken?: string;
    key?: string;
    messages?: Record<number, string>;
    fallback?: string;
  },
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (key) headers['Idempotency-Key'] = key;
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    const response = await fetch(origin + path, {
      method: 'POST',
      headers,
      credentials: 'omit',
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) throw new AccountError(response.status, messages?.[response.status] ?? fallback);
    return await response.json() as T;
  } catch (err) {
    if (err instanceof AccountError) throw err;
    throw new AccountError(0, '无法连接服务，请检查网络后重试。');
  } finally {
    clearTimeout(timer);
  }
}

export async function requestTokens(
  origin: string,
  operation: PasswordMode | 'refresh',
  body: Record<string, string>,
  key: string,
): Promise<Tokens> {
  const path = operation === 'refresh' ? '/refresh' : '/password/' + operation;
  const data = await postJson<unknown>(origin, '/v1/account' + path, body, {
    key,
    fallback: '账号服务暂时不可用，请稍后重试。',
    messages: {
      400: '请检查账号和密码的格式。',
      401: operation === 'refresh' ? '登录已过期，请重新登录。' : '账号或密码错误，请重新输入。',
      409: '这个用户名已被注册，请更换用户名或直接登录。',
      429: '尝试次数过多，请稍后再试。',
    },
  });
  if (!isTokens(data)) throw new AccountError(502, '登录响应异常，请稍后重试。');
  return { userId: data.userId, accessToken: data.accessToken, refreshToken: data.refreshToken, expiresAt: data.expiresAt };
}
