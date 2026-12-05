import { randomUUID } from 'expo-crypto';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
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

import { AccountError } from '@/auth/api';
import { useAuth } from '@/auth/session';
import type { Session } from '@/auth/storage';
import { apiMessage, compareSequence, findConversation, listMessages, markRead, messageText, sendText, type ChatMessage } from '@/dating/api';
import { Avatar, Icon, useColors, useThemedStyles, type Palette } from '@/dating/design';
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
  return session && id ? <Chat key={id} id={id} session={session} /> : null;
}

function Chat({ id, session }: { id: string; session: Session }) {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const find = useCallback(() => findConversation(session, id), [session, id]);
  const { data: thread } = useFocusedLoad(find);
  const peerName = thread?.peer?.displayName;

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
        <View style={styles.header}>
          <Pressable
            accessibilityLabel="返回"
            accessibilityRole="button"
            onPress={goBack}
            style={({ pressed }) => [styles.back, pressed && styles.pressed]}
          >
            <Icon name="back" size={23} color={colors.ink} />
          </Pressable>
          {peerName && <Avatar person={{ name: peerName }} size={39} />}
          <Text accessibilityRole="header" numberOfLines={1} style={styles.headerTitle}>
            {peerName ?? '聊天'}
          </Text>
        </View>

        <Conversation id={id} peerName={peerName} session={session} />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

type History = { messages: ChatMessage[]; afterSequence: string };
const emptyHistory: History = { messages: [], afterSequence: '0' };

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

function Conversation({ id, peerName, session }: { id: string; peerName?: string; session: Session }) {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const sendInFlight = useRef(false);
  const pendingSend = useRef<{ text: string; key: string } | null>(null);
  const historyCursor = useRef('0');
  const readCursor = useRef('0');
  const timeline = useRef<ComponentRef<typeof ScrollView>>(null);
  const load = useCallback(async () => {
    let afterSequence = historyCursor.current;
    const messages: ChatMessage[] = [];
    for (let pageNumber = 0; pageNumber < 10; pageNumber++) {
      const page = await listMessages(session, id, afterSequence);
      const items = page.messages ?? [];
      const last = items.at(-1);
      if (!last) break;
      messages.push(...items);
      afterSequence = last.sequence;
      if (!page.hasMore) break;
    }
    if (compareSequence(afterSequence, readCursor.current) > 0) {
      try {
        await markRead(session, id, afterSequence, randomUUID());
        readCursor.current = afterSequence;
      } catch {
        // Keep received messages visible and retry the read cursor on the next poll.
      }
    }
    return { messages, afterSequence };
  }, [session, id]);
  const { data, error, refresh, setData } = useFocusedLoad(load, 4_000, mergeHistory);
  const messages = data?.messages ?? [];
  const canSend = data !== undefined && !sending && draft.trim().length > 0;

  useEffect(() => {
    if (data) historyCursor.current = data.afterSequence;
  }, [data]);

  function scrollToLatest() {
    timeline.current?.scrollToEnd({ animated: false });
  }

  async function submit() {
    const text = draft.trim();
    if (!canSend || sendInFlight.current) return;
    sendInFlight.current = true;
    setSending(true);
    setSendError('');
    if (pendingSend.current?.text !== text) pendingSend.current = { text, key: randomUUID() };
    try {
      const accepted = await sendText(session, id, text, pendingSend.current.key);
      setData((previous) => mergeHistory(previous, { ...emptyHistory, messages: [accepted] }));
      setDraft((current) => current.trim() === text ? '' : current);
      pendingSend.current = null;
    } catch (error) {
      if (error instanceof AccountError && error.status >= 400 && error.status < 500 && error.status !== 429) {
        pendingSend.current = null;
      }
      setSendError(apiMessage(error));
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
        contentContainerStyle={[styles.timelineContent, messages.length === 0 && styles.emptyTimeline]}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={scrollToLatest}
      >
        {data && messages.length === 0 && !error && (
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

          return (
            <View key={message.messageId}>
              {startsDay && <Text style={styles.dayLabel}>{formatDay(date)}</Text>}
              <View
                accessible
                accessibilityLabel={`${isMine ? '我' : peerName ?? '对方'}，${time}，${text}`}
                style={[styles.message, isMine && styles.myMessage]}
              >
                <View style={[styles.bubble, isMine && styles.myBubble]}>
                  <Text style={[styles.messageText, isMine && styles.myMessageText]}>{text}</Text>
                </View>
                <Text style={styles.messageTime}>{time}</Text>
              </View>
            </View>
          );
        })}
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
    backgroundColor: colors.surface,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 14,
    paddingVertical: 9,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: colors.ink,
    fontSize: 19,
    fontWeight: '700',
    flex: 1,
    paddingRight: 5,
  },
  loader: {
    marginTop: 36,
  },
  status: { alignItems: 'center', paddingHorizontal: 18, paddingTop: 18 },
  sendError: { color: colors.accent, fontSize: 14, paddingHorizontal: 16, paddingVertical: 6 },
  timeline: {
    flex: 1,
    minHeight: 0,
  },
  timelineContent: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 20,
    gap: 13,
  },
  emptyTimeline: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 22,
  },
  emptyIcon: {
    width: 50,
    height: 50,
    backgroundColor: colors.accentSoft,
    borderRadius: 25,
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
    paddingBottom: 12,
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
    borderRadius: 19,
    borderBottomLeftRadius: 5,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  myBubble: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
    borderBottomLeftRadius: 19,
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
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.background,
    borderRadius: 23,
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
    borderRadius: 23,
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
