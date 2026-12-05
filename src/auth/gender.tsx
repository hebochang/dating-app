import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

import type { Gender } from '@/dating/data';
import { AccountError, postJson } from './api';
import { useAuth } from './session';

type AccountGender = {
  gender: Gender | null | undefined;
  loadError: string;
  reload: () => void;
  confirm: (choice: Gender) => Promise<void>;
};

const Context = createContext<AccountGender | null>(null);

function readGender(response: { gender?: string }): Gender | null {
  if (response.gender === '男' || response.gender === '女') return response.gender;
  if (response.gender === undefined || response.gender === '') return null;
  throw new Error('账号性别信息异常，请重试。');
}

// The provider is keyed by account in the root layout.
export function AccountGenderProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const [gender, setGender] = useState<Gender | null>();
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const revision = useRef(0);
  const known = gender === '男' || gender === '女';
  const reload = useCallback(() => {
    setLoadError('');
    setAttempt(n => n + 1);
  }, []);

  useEffect(() => {
    if (!session || known) return;
    const current = revision.current;
    let active = true;
    void postJson<{ gender?: string }>(session.origin, '/v1/account/gender/get', {}, {
      accessToken: session.accessToken,
    }).then(readGender).then(value => {
      if (active && current === revision.current) {
        setLoadError('');
        setGender(value);
      }
    }).catch((err: Error) => {
      if (active && current === revision.current) setLoadError(err.message);
    });
    return () => { active = false; };
  }, [attempt, known, session]);

  async function confirm(choice: Gender) {
    if (!session || gender !== null) throw new Error('请重新读取账号信息。');
    ++revision.current;
    try {
      const response = await postJson<{ gender?: string }>(session.origin, '/v1/account/gender/set', { gender: choice }, {
        accessToken: session.accessToken,
      });
      if (readGender(response) !== choice) throw new Error('未能确认选择，请重试。');
      setGender(choice);
    } catch (error) {
      // Another device may already have completed this account.
      if (error instanceof AccountError && error.status === 409) {
        setGender(undefined);
        reload();
      }
      throw error;
    }
  }

  return <Context.Provider value={{ gender, loadError, reload, confirm }}>{children}</Context.Provider>;
}

export function useAccountGender(): AccountGender {
  const value = useContext(Context);
  if (!value) throw new Error('AccountGenderProvider is required');
  return value;
}
