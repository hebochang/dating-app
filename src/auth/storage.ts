import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { isTokens, type Tokens } from './api';

export type Session = Tokens & { username: string; origin: string; refreshKey: string };

const storageKey = 'dating.account.session.v1';
let pendingWrite: Promise<void> = Promise.resolve();

export async function readSession(): Promise<Session | null> {
  await pendingWrite;
  const text = Platform.OS === 'web'
    ? window.sessionStorage.getItem(storageKey)
    : await SecureStore.getItemAsync(storageKey);
  if (!text) return null;
  const value = JSON.parse(text);
  if (isTokens(value) && 'username' in value && typeof value.username === 'string' &&
      'origin' in value && typeof value.origin === 'string' &&
      'refreshKey' in value && typeof value.refreshKey === 'string' && value.refreshKey) {
    return value as Session;
  }
  return null;
}

export function writeSession(session: Session | null): Promise<void> {
  // Serializing native storage writes keeps a slow rotation from overwriting a later logout.
  const write = pendingWrite.then(async () => {
    if (Platform.OS === 'web') {
      if (session) window.sessionStorage.setItem(storageKey, JSON.stringify(session));
      else window.sessionStorage.removeItem(storageKey);
    } else if (session) {
      await SecureStore.setItemAsync(storageKey, JSON.stringify(session), {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      });
    } else {
      await SecureStore.deleteItemAsync(storageKey);
    }
  });
  pendingWrite = write.catch(() => {});
  return write.catch(() => { throw new Error('无法更新设备上的登录信息，请重试。'); });
}
