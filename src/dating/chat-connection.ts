import { randomUUID } from 'expo-crypto';
import { AppState, Platform } from 'react-native';

import type { Session } from '@/auth/storage';
import type { ChatMessage } from './api';
import { ChatStore, type OutgoingMessage } from './chat-store';

type ChatChange =
  | { type: 'connected' | 'disconnected' | 'outbox' }
  | { type: 'message'; message: ChatMessage; gap: boolean }
  | { type: 'inbox.changed'; conversationId?: string };

type ChatFrame = {
  type?: string;
  request_id?: string;
  delivery_sequence?: string;
  status?: number;
  conversationId?: string;
  message?: ChatMessage;
  body?: { acceptedMessage?: ChatMessage; error?: { code?: string } };
};

function socketURL(session: Session) {
  const configured = process.env.EXPO_PUBLIC_WS_URL;
  if (configured) {
    const url = new URL(configured);
    if ((url.protocol === 'wss:' || (__DEV__ && url.protocol === 'ws:')) &&
        !url.username && !url.password && !url.search && !url.hash) return url.href;
    throw new Error('请配置有效的 WSS 聊天地址。');
  }
  const url = new URL(session.origin);
  const local = ['localhost', '127.0.0.1', '10.0.2.2'].includes(url.hostname);
  if (__DEV__ && local && !process.env.EXPO_PUBLIC_API_URL) {
    url.port = '18082';
    if (Platform.OS === 'web') url.hostname = '127.0.0.1';
  }
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  url.pathname = url.pathname.replace(/\/$/, '') + '/v1/ws';
  return url.href;
}

function readMessage(value?: ChatMessage): ChatMessage {
  if (!value?.messageId || !value.conversationId || !value.senderUserId ||
      !/^[1-9]\d{0,19}$/.test(value.sequence) || !value.content || !value.acceptedAt) {
    throw new Error('Invalid chat message');
  }
  return value;
}

export class ChatConnection {
  readonly store: ChatStore;
  private listeners = new Set<(event: ChatChange) => void>();
  private socket?: WebSocket;
  private active = false;
  private running = false;
  private epoch = 0;
  private connectionTries = 0;
  private authenticatedAt = 0;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private requestTimer?: ReturnType<typeof setTimeout>;
  private inFlight?: OutgoingMessage;
  private flushing = false;
  private flushRequested = false;
  private online = false;

  constructor(private readonly session: Session) {
    this.store = new ChatStore(session);
  }

  get connected() {
    return this.online;
  }

  subscribe(listener: (event: ChatChange) => void) {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  private notify(event: ChatChange) {
    for (const listener of this.listeners) listener(event);
  }

  start() {
    this.running = true;
    this.active = AppState.currentState !== 'background';
    if (this.active) void this.connect();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active' && !this.active) {
        this.active = true;
        void this.connect();
      } else if (state === 'background' && this.active) {
        this.active = false;
        this.disconnect();
      }
    });
    return () => {
      this.running = false;
      this.disconnect();
      appState.remove();
    };
  }

  async enqueue(conversationId: string, text: string) {
    await this.store.saveOutgoing({ conversationId, text, clientMessageId: randomUUID(), queuedAt: Date.now() });
    this.notify({ type: 'outbox' });
    void this.flush();
  }

  async removeFailed(message: OutgoingMessage) {
    if (!message.failed) return;
    await this.store.removeOutgoing(message.clientMessageId);
    this.notify({ type: 'outbox' });
  }

  private disconnect() {
    this.epoch++;
    clearTimeout(this.reconnectTimer);
    clearTimeout(this.requestTimer);
    this.inFlight = undefined;
    const socket = this.socket;
    this.socket = undefined;
    if (socket && socket.readyState < WebSocket.CLOSING) socket.close();
    if (this.online) {
      this.online = false;
      this.notify({ type: 'disconnected' });
    }
  }

  private reconnect() {
    if (this.authenticatedAt && Date.now() - this.authenticatedAt >= 30_000) this.connectionTries = 0;
    this.authenticatedAt = 0;
    this.disconnect();
    if (!this.running || !this.active) return;
    const delay = Math.min(30_000, 1_000 * 2 ** Math.min(this.connectionTries++, 5));
    this.reconnectTimer = setTimeout(() => { void this.connect(); }, delay * (0.6 + Math.random() * 0.4));
  }

  private async connect() {
    if (!this.running || !this.active || this.socket) return;
    const epoch = ++this.epoch;
    try {
      const device = await this.store.deviceId();
      if (this.epoch !== epoch) return;
      const socket = new WebSocket(socketURL(this.session));
      this.socket = socket;
      const current = () => this.socket === socket;
      let queue = Promise.resolve();
      this.requestTimer = setTimeout(() => { if (current()) this.reconnect(); }, 12_000);
      socket.onopen = () => {
        if (!current()) return;
        socket.send(JSON.stringify({ type: 'authenticate', token: this.session.accessToken, device_id: device }));
      };
      socket.onmessage = ({ data }) => {
        queue = queue.then(async () => {
          if (!current()) return;
          await this.receive(socket, device, JSON.parse(String(data)) as ChatFrame);
        }).catch(() => { if (current()) this.reconnect(); });
      };
      socket.onclose = () => { if (current()) this.reconnect(); };
      socket.onerror = () => { if (current()) this.reconnect(); };
    } catch {
      if (this.epoch === epoch) this.reconnect();
    }
  }

  private async receive(socket: WebSocket, deviceId: string, frame: ChatFrame) {
    if (frame.type === 'authenticated') {
      clearTimeout(this.requestTimer);
      this.online = true;
      this.authenticatedAt = Date.now();
      this.notify({ type: 'connected' });
      void this.flush();
      return;
    }
    if (!this.online) throw new Error('Authentication failed');
    if (frame.type === 'result') {
      await this.receiveResult(socket, frame);
      return;
    }
    if (frame.type !== 'chat.message' && frame.type !== 'inbox.changed') {
      if (frame.delivery_sequence) throw new Error('Unknown delivery type');
      return;
    }
    const sequence = frame.delivery_sequence;
    if (!sequence && frame.type === 'inbox.changed') {
      this.notify({ type: 'inbox.changed', conversationId: frame.conversationId });
      return;
    }
    if (!sequence || !/^[1-9]\d{0,19}$/.test(sequence)) throw new Error('Invalid delivery sequence');
    const message = frame.type === 'chat.message' ? readMessage(frame.message) : undefined;
    const ownMessage = message?.senderUserId === this.session.userId;
    const { duplicate, gap } = await this.store.saveDelivery(deviceId, sequence, message, ownMessage);
    if (!duplicate) {
      if (message) this.notify({ type: 'message', message, gap });
      else this.notify({ type: 'inbox.changed', conversationId: frame.conversationId });
      if (ownMessage) this.notify({ type: 'outbox' });
    }
    if (this.socket === socket) {
      socket.send(JSON.stringify({ type: 'ack', delivery_sequence: sequence }));
    }
  }

  private async receiveResult(socket: WebSocket, frame: ChatFrame) {
    const pending = this.inFlight;
    if (!pending || frame.request_id !== pending.clientMessageId) return;
    clearTimeout(this.requestTimer);
    const status = frame.status ?? 500;
    if (status === 200) {
      const message = readMessage(frame.body?.acceptedMessage);
      if (message.conversationId !== pending.conversationId || message.clientMessageId !== pending.clientMessageId) {
        throw new Error('Invalid chat send response');
      }
      const gap = await this.store.saveAccepted(message, pending.clientMessageId);
      this.connectionTries = 0;
      this.notify({ type: 'message', message, gap });
    } else if (status >= 400 && status < 500 && ![401, 408, 429].includes(status)) {
      await this.store.saveOutgoing({ ...pending, failed: true });
    } else {
      throw new Error('Chat send is temporarily unavailable');
    }
    this.notify({ type: 'outbox' });
    if (this.socket === socket) {
      this.inFlight = undefined;
      void this.flush();
    }
  }

  private async flush() {
    const socket = this.socket;
    if (!socket || !this.online || this.inFlight) return;
    if (this.flushing) {
      this.flushRequested = true;
      return;
    }
    this.flushing = true;
    try {
      const pending = (await this.store.outbox()).find((entry) => !entry.failed);
      if (!pending || this.socket !== socket) return;
      this.inFlight = pending;
      socket.send(JSON.stringify({
        type: 'command',
        request_id: pending.clientMessageId,
        operation: 'chat.send',
        idempotency_key: pending.clientMessageId,
        payload: {
          conversationId: pending.conversationId,
          clientMessageId: pending.clientMessageId,
          content: { text: pending.text },
        },
      }));
      this.requestTimer = setTimeout(() => { if (this.socket === socket) this.reconnect(); }, 12_000);
    } catch {
      if (this.socket === socket) this.reconnect();
    } finally {
      this.flushing = false;
      if (this.flushRequested) {
        this.flushRequested = false;
        void this.flush();
      }
    }
  }
}
