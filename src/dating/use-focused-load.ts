import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { apiMessage } from './api';

export function useFocusedLoad<T>(load: () => Promise<T>, intervalMs?: number, merge?: (previous: T | undefined, next: T) => T) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const refetch = useRef<() => void>(undefined);
  const refresh = useCallback(() => refetch.current?.(), []);

  useFocusEffect(useCallback(() => {
    let active = true;
    let loading = false;
    let refreshQueued = false;
    let timer: ReturnType<typeof setTimeout>;
    async function fetchData() {
      if (loading) {
        refreshQueued = true;
        return;
      }
      clearTimeout(timer);
      loading = true;
      try {
        if (AppState.currentState === 'background') return;
        const next = await load();
        if (!active) return;
        setData(merge ? (previous) => merge(previous, next) : next);
        setError('');
      } catch (error) {
        if (active) setError(apiMessage(error));
      } finally {
        loading = false;
        if (active && refreshQueued) {
          refreshQueued = false;
          void fetchData();
        } else if (active && intervalMs) {
          timer = setTimeout(fetchData, intervalMs);
        }
      }
    }
    refetch.current = () => { void fetchData(); };
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void fetchData();
    });
    void fetchData();
    return () => {
      active = false;
      clearTimeout(timer);
      refetch.current = undefined;
      subscription.remove();
    };
  }, [load, intervalMs, merge]));

  return { data, error, refresh, setData };
}
