import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from 'expo-crypto';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { AccountError, apiOrigin, requestTokens, type PasswordMode } from './api';
import { readSession, writeSession, type Session } from './storage';

type AuthContextValue = {
  session: Session | null;
  ready: boolean;
  authenticate: (mode: PasswordMode, username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const refreshEarlyMs = 60_000;
const refreshRetryMs = 15_000;

type Attempt = { key: string; fingerprint: string; started: number };

async function renew(session: Session): Promise<Session> {
  // The saved key lets a restart retry a rotation whose response was lost.
  const tokens = await requestTokens(session.origin, 'refresh', { refreshToken: session.refreshToken }, session.refreshKey);
  if (tokens.userId !== session.userId) throw new AccountError(401, '会话已失效，请重新登录。');
  return { ...session, ...tokens, refreshKey: randomUUID() };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [expiredSession, setExpiredSession] = useState<string | null>(null);
  const epoch = useRef(0);
  const pendingLogin = useRef<Attempt | null>(null);
  const advanceEpoch = useCallback(() => ++epoch.current, []);

  // Ignore stale responses if the account changes or the user signs out while a request is running.
  const save = useCallback(async (next: Session | null, version: number) => {
    if (version !== epoch.current) return;
    await writeSession(next);
    if (version === epoch.current) setSession(next);
  }, []);

  useEffect(() => {
    const version = epoch.current;
    async function restore() {
      const stored = await readSession();
      if (!stored || version !== epoch.current || stored.origin !== apiOrigin()) return;
      if (Date.parse(stored.expiresAt) > Date.now()) {
        setSession(stored);
        return;
      }
      try {
        await save(await renew(stored), version);
      } catch (error) {
        if (error instanceof AccountError && error.status === 401) {
          await save(null, version);
        } else if (version === epoch.current) {
          // Keep the previous refresh token available for a network retry.
          setExpiredSession(stored.refreshKey);
          setSession(stored);
        }
      }
    }
    void restore().catch(() => {}).finally(() => {
      if (version === epoch.current) setReady(true);
    });
    return () => { advanceEpoch(); };
  }, [advanceEpoch, save]);

  const authenticate = useCallback(async (mode: PasswordMode, username: string, password: string) => {
    const origin = apiOrigin();
    const version = advanceEpoch();
    const fingerprint = await digestStringAsync(CryptoDigestAlgorithm.SHA256, JSON.stringify([origin, mode, username, password]));
    if (version !== epoch.current) return;
    const previous = pendingLogin.current;
    const attempt = previous && previous.fingerprint === fingerprint && Date.now() - previous.started < 120_000
      ? previous
      : { fingerprint, key: randomUUID(), started: Date.now() };
    pendingLogin.current = attempt;
    try {
      const tokens = await requestTokens(origin, mode, { username, password }, attempt.key);
      await save({ ...tokens, username: username.toLowerCase(), origin, refreshKey: randomUUID() }, version);
      if (version === epoch.current) pendingLogin.current = null;
    } catch (error) {
      if (version === epoch.current && error instanceof AccountError && error.status >= 400 && error.status < 500) {
        pendingLogin.current = null;
      }
      throw error;
    }
  }, [advanceEpoch, save]);

  const signOut = useCallback(async () => {
    const version = advanceEpoch();
    pendingLogin.current = null;
    try {
      await save(null, version);
    } catch (error) {
      if (version === epoch.current) setSession(previous => previous && { ...previous });
      throw error;
    }
  }, [advanceEpoch, save]);

  useEffect(() => {
    if (!session) return;
    const version = epoch.current;
    let active = true;
    let refreshing = false;
    let timer: ReturnType<typeof setTimeout>;
    const expiresAt = Date.parse(session.expiresAt);
    const dueAt = expiresAt - refreshEarlyMs;
    const expiryTimer = setTimeout(() => setExpiredSession(session.refreshKey), Math.max(0, expiresAt - Date.now()));

    const check = async () => {
      if (!active || refreshing || version !== epoch.current) return;
      clearTimeout(timer);
      if (dueAt > Date.now()) {
        timer = setTimeout(check, Math.min(dueAt - Date.now(), 2_147_483_647));
        return;
      }
      refreshing = true;
      try {
        const next = await renew(session);
        if (active) await save(next, version);
      } catch (error) {
        if (active && version === epoch.current) {
          if (error instanceof AccountError && error.status === 401) {
            // Even if secure storage is temporarily unavailable, keep an invalid token out of memory.
            setSession(null);
            await writeSession(null).catch(() => {});
          } else {
            timer = setTimeout(check, refreshRetryMs);
          }
        }
      } finally {
        refreshing = false;
      }
    };
    void check();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void check();
    });
    return () => {
      active = false;
      clearTimeout(timer);
      clearTimeout(expiryTimer);
      subscription.remove();
    };
  }, [session, save]);

  const validSession = session?.refreshKey === expiredSession ? null : session;
  return <AuthContext.Provider value={{ session: validSession, ready, authenticate, signOut }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
