import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';

import type { Session } from '@/auth/storage';
import { ChatConnection } from './chat-connection';

const ChatContext = createContext<ChatConnection | null>(null);

export function ChatProvider({ session, children }: { session: Session | null; children: ReactNode }) {
  const chat = useMemo(() => session ? new ChatConnection(session) : null, [session]);
  useEffect(() => chat?.start(), [chat]);
  return <ChatContext.Provider value={chat}>{children}</ChatContext.Provider>;
}

export function useChat() {
  return useContext(ChatContext);
}
