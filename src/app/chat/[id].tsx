import { randomUUID } from 'expo-crypto';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/session';
import type { Session } from '@/auth/storage';
import { compareSequence, findConversation, listMessages, markRead, messageText, type ChatMessage } from '@/dating/api';
import type { ChatConnection } from '@/dating/chat-connection';
import { useChat } from '@/dating/chat-provider';
import type { OutgoingMessage } from '@/dating/chat-store';
import { Avatar, Icon, SocialPageBackground, ui, useColors, useThemedStyles, type Palette } from '@/dating/design';
import { SocialHeader } from '@/dating/social-header';
import { useFocusedLoad } from '@/dating/use-focused-load';

function goBack() {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace('/messages');
  }
}

function formatTime(date: Date) {
  return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
}

function formatDay(date: Date) {
  return date.toDateString() === new Date().toDateString()
    ? '今天'
    : date.toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' });
}

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const chat = useChat();
  return session && id && chat ? <Chat key={id} id={id} session={session} chat={chat} /> : null;
}

type ChatProps = { id: string; session: Session; chat: ChatConnection };

function Chat({ id, session, chat }: ChatProps) {
  const styles = useThemedStyles(createStyles);
  const find = useCallback(() => findConversation(session, id), [session, id]);
  const { data: thread, refresh } = useFocusedLoad(find);
  const peerName = thread?.peer?.displayName;

  useFocusEffect(useCallback(() => chat.subscribe((event) => {
    if (event.type === 'connected' ||
        (event.type === 'inbox.changed' && (!event.conversationId || event.conversationId === id))) refresh();
  }), [chat, id, refresh]));

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
      <SocialPageBackground />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
        <SocialHeader
          title={peerName ?? '聊天'}
          leading={peerName ? <Avatar person={{ name: peerName }} size={40} /> : undefined}
          onBack={goBack}
        />

        <Conversation
          id={id}
          peerName={peerName}
          peerDelivered={thread?.peerDeliveredSequence}
          peerRead={thread?.peerReadSequence}
          session={session}
          chat={chat}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

type History = { messages: ChatMessage[]; afterSequence: string };

function mergeHistory(previous: History | undefined, next: History): History {
  const messages = new Map(previous?.messages.map((message) => [message.messageId, message]));
  for (const message of next.messages) messages.set(message.messageId, message);
  const afterSequence = previous && compareSequence(previous.afterSequence, next.afterSequence) > 0
    ? previous.afterSequence
    : next.afterSequence;
  return {
    messages: [...messages.values()].sort((left, right) => compareSequence(left.sequence, right.sequence)),
    afterSequence,
  };
}

function Conversation({ id, peerName, peerDelivered, peerRead, session, chat }: ChatProps & {
  peerName?: string;
  peerDelivered?: string;
  peerRead?: string;
}) {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const sendInFlight = useRef(false);
  const [pending, setPending] = useState<OutgoingMessage[]>([]);
  const [connected, setConnected] = useState(false);
  const readCursor = useRef('0');
  const timeline = useRef<ComponentRef<typeof ScrollView>>(null);
  const load = useCallback(async () => {
    let afterSequence = await chat.store.cursor(id);
    while (true) {
      const page = await listMessages(session, id, afterSequence);
      const items = page.messages ?? [];
      const last = items.at(-1);
      if (!last) break;
      if (compareSequence(last.sequence, afterSequence) <= 0) break;
      await chat.store.saveHistory(id, items);
      afterSequence = last.sequence;
      if (!page.hasMore) break;
    }
    return chat.store.history(id);
  }, [chat, session, id]);
  const { data, error, refresh, setData } = useFocusedLoad(load, mergeHistory);
  const messages = data?.messages ?? [];
  const acceptedIds = new Set(messages.map((message) => message.clientMessageId));
  const canSend = data !== undefined && !sending && draft.trim().length > 0;

  useFocusEffect(useCallback(() => {
    let active = true;
    let outboxVersion = 0;
    const updateOutbox = () => {
      const version = ++outboxVersion;
      void chat.store.outbox().then((entries) => {
        if (active && version === outboxVersion) setPending(entries.filter((entry) => entry.conversationId === id));
      }).catch(() => {});
    };
    const showMessages = async (incoming: ChatMessage[]) => {
      const afterSequence = await chat.store.cursor(id);
      if (active) setData((previous) => mergeHistory(previous, { messages: incoming, afterSequence }));
    };
    setConnected(chat.connected);
    updateOutbox();
    void chat.store.history(id).then((cached) => {
      if (active && cached.messages.length) setData((previous) => mergeHistory(previous, cached));
    }).catch(() => {});
    const unsubscribe = chat.subscribe((event) => {
      if (event.type === 'outbox') updateOutbox();
      if (event.type === 'connected' || event.type === 'disconnected') setConnected(chat.connected);
      if (event.type === 'connected') refresh();
      if (event.type === 'message' && event.message.conversationId === id) {
        void showMessages([event.message]).catch(() => {});
        if (event.gap) refresh();
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [chat, id, refresh, setData]));

  const afterSequence = data?.afterSequence ?? '0';
  useFocusEffect(useCallback(() => {
    let active = true;
    if (connected && compareSequence(afterSequence, readCursor.current) > 0) {
      void markRead(session, id, afterSequence, randomUUID()).then(() => {
        if (active) readCursor.current = afterSequence;
      }).catch(() => {});
    }
    return () => { active = false; };
  }, [afterSequence, connected, id, session]));

  function scrollToLatest() {
    timeline.current?.scrollToEnd({ animated: false });
  }

  async function submit() {
    const text = draft.trim();
    if (!canSend || sendInFlight.current) return;
    sendInFlight.current = true;
    setSending(true);
    setSendError('');
    try {
      await chat.enqueue(id, text);
      setDraft((current) => current.trim() === text ? '' : current);
    } catch {
      setSendError('无法在设备上保存消息，请重试。');
    } finally {
      sendInFlight.current = false;
      setSending(false);
    }
  }

  return (
    <>
      {error ? (
        <View style={styles.status}>
          <Text accessibilityRole="alert" style={styles.emptyTitle}>{error}</Text>
          <Pressable accessibilityRole="button" onPress={refresh} style={styles.returnLink}>
            <Text style={styles.returnLabel}>重试</Text>
          </Pressable>
        </View>
      ) : null}
      {!data && !error ? (
        <ActivityIndicator accessibilityLabel="正在加载聊天" color={colors.accent} style={styles.loader} />
      ) : null}
      <ScrollView
        ref={timeline}
        style={styles.timeline}
        contentContainerStyle={[styles.timelineContent, messages.length === 0 && pending.length === 0 && styles.emptyTimeline]}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={scrollToLatest}
      >
        {data && messages.length === 0 && pending.length === 0 && !error && (
          <>
            <View style={styles.emptyIcon}>
              <Icon name="chat" size={24} color={colors.accent} />
            </View>
            <Text style={styles.emptyTitle}>{peerName ? `和${peerName}打个招呼吧` : '打个招呼吧'}</Text>
          </>
        )}

        {messages.map((message, index) => {
          const date = new Date(message.acceptedAt);
          const previous = messages[index - 1];
          const startsDay = !previous || new Date(previous.acceptedAt).toDateString() !== date.toDateString();
          const isMine = message.senderUserId === session.userId;
          const text = messageText(message);
          const time = formatTime(date);
          const receipt = compareSequence(peerRead, message.sequence) >= 0
            ? '已读'
            : compareSequence(peerDelivered, message.sequence) >= 0 ? '已送达' : '已发送';

          return (
            <View key={message.messageId}>
              {startsDay && <Text style={styles.dayLabel}>{formatDay(date)}</Text>}
              <View
                accessible
                accessibilityLabel={`${isMine ? '我' : peerName ?? '对方'}，${time}，${text}${isMine ? '，' + receipt : ''}`}
                style={[styles.message, isMine && styles.myMessage]}
              >
                <View style={[styles.bubble, isMine && styles.myBubble]}>
                  <Text style={[styles.messageText, isMine && styles.myMessageText]}>{text}</Text>
                </View>
                <Text style={styles.messageTime}>{isMine ? `${time} · ${receipt}` : time}</Text>
              </View>
            </View>
          );
        })}
        {pending.filter((entry) => !acceptedIds.has(entry.clientMessageId)).map((entry) => (
          <View key={entry.clientMessageId} style={[styles.message, styles.myMessage]}>
            <View style={[styles.bubble, styles.myBubble]}>
              <Text style={[styles.messageText, styles.myMessageText]}>{entry.text}</Text>
            </View>
            {entry.failed ? (
              <Pressable accessibilityRole="button" onPress={() => {
                void chat.removeFailed(entry).catch(() => setSendError('无法移除消息，请重试。'));
              }}>
                <Text style={styles.messageTime}>发送失败 · 移除</Text>
              </Pressable>
            ) : (
              <Text style={styles.messageTime}>{connected ? '发送中…' : '等待连接…'}</Text>
            )}
          </View>
        ))}
      </ScrollView>

      {sendError ? <Text accessibilityRole="alert" style={styles.sendError}>{sendError}</Text> : null}
      {data ? <View style={styles.composer}>
        <TextInput
          accessibilityLabel="消息"
          autoCapitalize="sentences"
          editable={!sending}
          maxLength={500}
          onChangeText={setDraft}
          onSubmitEditing={submit}
          placeholder="输入消息"
          placeholderTextColor={colors.muted}
          returnKeyType="send"
          style={styles.input}
          submitBehavior="submit"
          value={draft}
        />
        <Pressable
          accessibilityRole="button"
          disabled={!canSend}
          onPress={submit}
          style={({ pressed }) => [styles.send, !canSend && styles.sendDisabled, pressed && styles.pressed]}
        >
          <Text style={[styles.sendLabel, !canSend && styles.sendLabelDisabled]}>{sending ? '发送中…' : '发送'}</Text>
        </Pressable>
      </View> : null}
    </>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    screen: { flex: 1 },
    loader: {
      marginTop: 36,
    },
    status: {
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: ui.cardRadius,
      marginHorizontal: ui.gutter,
      marginTop: 12,
      paddingHorizontal: 16,
      paddingTop: 14,
    },
    sendError: { color: colors.accent, fontSize: 14, paddingHorizontal: ui.gutter, paddingVertical: 6 },
    timeline: {
      flex: 1,
      minHeight: 0,
    },
    timelineContent: {
      flexGrow: 1,
      paddingHorizontal: ui.gutter,
      paddingTop: 18,
      paddingBottom: 20,
      gap: 13,
    },
    emptyTimeline: {
      flexGrow: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 12,
    },
    emptyIcon: {
      width: 50,
      height: 50,
      backgroundColor: colors.accentSoft,
      borderRadius: ui.controlRadius,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyTitle: {
      color: colors.muted,
      fontSize: 16,
      lineHeight: 23,
      fontWeight: '600',
      textAlign: 'center',
    },
    returnLink: {
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: 15,
    },
    returnLabel: {
      color: colors.accent,
      fontSize: 15,
      fontWeight: '700',
    },
    dayLabel: {
      alignSelf: 'center',
      color: colors.muted,
      fontSize: 12,
      backgroundColor: colors.subtle,
      borderRadius: 12,
      paddingHorizontal: 11,
      paddingVertical: 4,
      marginBottom: 10,
    },
    message: {
      alignItems: 'flex-start',
      gap: 4,
    },
    myMessage: {
      alignItems: 'flex-end',
    },
    bubble: {
      maxWidth: '83%',
      backgroundColor: colors.surface,
      borderRadius: ui.cardRadius,
      borderBottomLeftRadius: 5,
      borderWidth: 1,
      borderColor: colors.line,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    myBubble: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
      borderBottomLeftRadius: ui.cardRadius,
      borderBottomRightRadius: 5,
    },
    messageText: {
      color: colors.ink,
      fontSize: 15,
      lineHeight: 23,
    },
    myMessageText: {
      color: colors.white,
    },
    messageTime: {
      color: colors.muted,
      fontSize: 11,
      paddingHorizontal: 3,
      fontVariant: ['tabular-nums'],
    },
    composer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: ui.gutter,
      paddingVertical: 10,
      backgroundColor: colors.surface,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.line,
    },
    input: {
      flex: 1,
      minWidth: 0,
      minHeight: 46,
      borderWidth: 1,
      borderColor: colors.line,
      backgroundColor: colors.background,
      borderRadius: ui.controlRadius,
      color: colors.ink,
      fontSize: 16,
      paddingHorizontal: 16,
      paddingVertical: 9,
    },
    send: {
      minHeight: 46,
      paddingHorizontal: 17,
      justifyContent: 'center',
      alignItems: 'center',
      borderRadius: ui.controlRadius,
      backgroundColor: colors.accent,
    },
    sendDisabled: {
      backgroundColor: colors.subtle,
    },
    sendLabel: {
      color: colors.white,
      fontSize: 15,
      fontWeight: '700',
    },
    sendLabelDisabled: {
      color: colors.muted,
    },
    pressed: {
      opacity: 0.7,
    },
  });
}
