import { randomUUID } from 'expo-crypto';
import { Platform } from 'react-native';

import type { Session } from '@/auth/storage';
import { compareSequence, type ChatMessage } from './api';
import { chatTransaction } from './chat-database';
import type { ChatTransaction } from './chat-database.types';

export type OutgoingMessage = {
  clientMessageId: string;
  conversationId: string;
  text: string;
  queuedAt: number;
  failed?: boolean;
};

function nextSequence(sequence: string) {
  return (BigInt(sequence) + 1n).toString();
}

export class ChatStore {
  private readonly prefix: string;

  constructor(session: Session) {
    this.prefix = JSON.stringify([session.origin, session.userId]) + '/';
  }

  deviceId() {
    if (Platform.OS === 'web') {
      // Separate browser tabs have independent sockets and ACK positions.
      const key = this.prefix + 'device';
      const saved = window.sessionStorage.getItem(key);
      if (saved) return Promise.resolve(saved);
      const id = randomUUID();
      window.sessionStorage.setItem(key, id);
      return Promise.resolve(id);
    }
    return chatTransaction(true, async (store) => {
      const key = this.prefix + 'device';
      const saved = await store.get<string>(key);
      if (saved) return saved;
      const id = randomUUID();
      await store.put(key, id);
      return id;
    });
  }

  private conversationPrefix(conversationId: string) {
    return this.prefix + 'messages/' + conversationId + '/';
  }

  private outboxKey(clientMessageId: string) {
    return this.prefix + 'outbox/' + clientMessageId;
  }

  history(conversationId: string) {
    const prefix = this.conversationPrefix(conversationId);
    return chatTransaction(false, async (store) => ({
      messages: await store.list<ChatMessage>(prefix + 'item/'),
      afterSequence: await store.get<string>(prefix + 'cursor') ?? '0',
    }));
  }

  cursor(conversationId: string) {
    return chatTransaction(false, async (store) => {
      return await store.get<string>(this.conversationPrefix(conversationId) + 'cursor') ?? '0';
    });
  }

  outbox() {
    return chatTransaction(false, async (store) => {
      const entries = await store.list<OutgoingMessage>(this.prefix + 'outbox/');
      return entries.sort((a, b) => a.queuedAt - b.queuedAt || a.clientMessageId.localeCompare(b.clientMessageId));
    });
  }

  saveOutgoing(message: OutgoingMessage) {
    return chatTransaction(true, (store) => store.put(this.outboxKey(message.clientMessageId), message));
  }

  removeOutgoing(clientMessageId: string) {
    return chatTransaction(true, (store) => store.remove(this.outboxKey(clientMessageId)));
  }

  private async saveMessages(store: ChatTransaction, conversationId: string, messages: ChatMessage[]) {
    const prefix = this.conversationPrefix(conversationId);
    const messageKey = (sequence: string) => prefix + 'item/' + sequence.padStart(20, '0');
    let cursor = await store.get<string>(prefix + 'cursor') ?? '0';
    const missing = messages.some((message) => compareSequence(message.sequence, nextSequence(cursor)) > 0);
    for (const message of messages) {
      await store.put(messageKey(message.sequence), message);
    }
    // If an incoming push arrived ahead of history, advance over it once the missing rows arrive.
    while (await store.get(messageKey(nextSequence(cursor)))) cursor = nextSequence(cursor);
    await store.put(prefix + 'cursor', cursor);
    return missing && messages.some((message) => compareSequence(message.sequence, cursor) > 0);
  }

  saveHistory(conversationId: string, messages: ChatMessage[]) {
    return chatTransaction(true, (store) => this.saveMessages(store, conversationId, messages));
  }

  saveAccepted(message: ChatMessage, clientMessageId: string) {
    return chatTransaction(true, async (store) => {
      const gap = await this.saveMessages(store, message.conversationId, [message]);
      await store.remove(this.outboxKey(clientMessageId));
      return gap;
    });
  }

  saveDelivery(deviceId: string, sequence: string, message?: ChatMessage, ownMessage = false) {
    return chatTransaction(true, async (store) => {
      const key = this.prefix + 'delivery/' + deviceId;
      const previous = await store.get<string>(key) ?? '0';
      if (compareSequence(sequence, previous) <= 0) return { duplicate: true, gap: false };
      let gap = false;
      if (message) {
        gap = await this.saveMessages(store, message.conversationId, [message]);
        if (ownMessage && message.clientMessageId) {
          await store.remove(this.outboxKey(message.clientMessageId));
        }
      }
      await store.put(key, sequence);
      return { duplicate: false, gap };
    });
  }
}
