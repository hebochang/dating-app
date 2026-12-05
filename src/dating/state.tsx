import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

import { normalizeProfile } from './completeness';
import { initialProfile, type Message, type Profile } from './data';

type Decision = 'like' | 'skip';

type DatingData = {
  profile: Profile;
  decisions: Record<string, Decision>;
  matchIds: string[];
  messages: Record<string, Message[]>;
};

type DatingContextValue = Pick<DatingData, 'profile' | 'decisions'> & {
  ready: boolean;
  saveProfile: (profile: Profile) => void;
  decide: (personId: string, decision: Decision) => void;
};

const initialData: DatingData = {
  profile: initialProfile,
  decisions: {},
  matchIds: [],
  messages: {},
};

const DatingContext = createContext<DatingContextValue | null>(null);

export function DatingProvider({ children, userId }: { children: ReactNode; userId: string | null }) {
  const storageKey = userId ? `xiangyu.demo.v1.user.${userId}` : null;
  const [data, setData] = useState(initialData);
  const [ready, setReady] = useState(!storageKey);

  useEffect(() => {
    if (!storageKey) return;
    let active = true;
    AsyncStorage.getItem(storageKey).then((stored) => {
      if (active && stored) {
        const restored: DatingData = JSON.parse(stored);
        setData({ ...initialData, ...restored, profile: normalizeProfile(restored.profile) });
      }
    }).catch(() => {
      // The app can still load if device storage is unavailable.
    }).finally(() => {
      if (active) setReady(true);
    });
    return () => { active = false; };
  }, [storageKey]);

  useEffect(() => {
    if (ready && storageKey) {
      // Asset IDs are assigned by Metro and can change between builds.
      const storedProfile = { ...data.profile };
      delete storedProfile.photo;
      void AsyncStorage.setItem(storageKey, JSON.stringify({ ...data, profile: storedProfile })).catch(() => {});
    }
  }, [data, ready, storageKey]);

  const value: DatingContextValue = {
    profile: data.profile,
    decisions: data.decisions,
    ready,
    saveProfile(profile) {
      setData((current) => ({ ...current, profile: normalizeProfile(profile) }));
    },
    decide(personId, decision) {
      setData((current) => {
        if (current.decisions[personId]) return current;
        return { ...current, decisions: { ...current.decisions, [personId]: decision } };
      });
    },
  };

  return <DatingContext.Provider value={value}>{children}</DatingContext.Provider>;
}

export function useDating() {
  const value = useContext(DatingContext);
  if (!value) throw new Error('useDating must be used inside DatingProvider');
  return value;
}
