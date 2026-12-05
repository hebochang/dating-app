import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { apiMessage } from './api';

export function useFocusedLoad<T>(load: () => Promise<T>, merge?: (previous: T | undefined, next: T) => T) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const refetch = useRef<() => void>(undefined);
  const refresh = useCallback(() => refetch.current?.(), []);

  useFocusEffect(useCallback(() => {
    let active = true;
    let loading = false;
    let refreshQueued = false;
    async function fetchData() {
      if (loading) {
        refreshQueued = true;
        return;
      }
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
      refetch.current = undefined;
      subscription.remove();
    };
  }, [load, merge]));

  return { data, error, refresh, setData };
}
