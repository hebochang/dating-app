import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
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

import { people } from '@/dating/data';
import type { Message, Person } from '@/dating/data';
import { Avatar, Icon, useColors, useThemedStyles, type Palette } from '@/dating/design';
import { useDating } from '@/dating/state';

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
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { matchIds, messages, sendMessage, ready } = useDating();
  const person = ready && matchIds.includes(id) ? people.find((candidate) => candidate.id === id) : undefined;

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
          {person && <Avatar person={person} size={39} />}
          <Text accessibilityRole="header" numberOfLines={1} style={styles.headerTitle}>
            {person?.name ?? '聊天'}
          </Text>
        </View>

        {!ready ? (
          <ActivityIndicator accessibilityLabel="正在加载聊天" color={colors.accent} style={styles.loader} />
        ) : person ? (
          <Conversation key={person.id} person={person} messages={messages[person.id] ?? []} sendMessage={sendMessage} />
        ) : (
          <View style={styles.emptyTimeline}>
            <Text style={styles.emptyTitle}>当前聊天不可用</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/messages')}
              style={({ pressed }) => [styles.returnLink, pressed && styles.pressed]}
            >
              <Text style={styles.returnLabel}>查看消息</Text>
            </Pressable>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

type ConversationProps = {
  person: Person;
  messages: Message[];
  sendMessage: (personId: string, text: string) => void;
};

function Conversation({ person, messages, sendMessage }: ConversationProps) {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const [draft, setDraft] = useState('');
  const timeline = useRef<ComponentRef<typeof ScrollView>>(null);
  const canSend = draft.trim().length > 0;

  function scrollToLatest() {
    timeline.current?.scrollToEnd({ animated: false });
  }

  function submit() {
    const text = draft.trim();
    if (!text) {
      return;
    }

    sendMessage(person.id, text);
    setDraft('');
  }

  return (
    <>
      <ScrollView
        ref={timeline}
        style={styles.timeline}
        contentContainerStyle={[styles.timelineContent, messages.length === 0 && styles.emptyTimeline]}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={scrollToLatest}
      >
        {messages.length === 0 && (
          <>
            <View style={styles.emptyIcon}>
              <Icon name="chat" size={24} color={colors.accent} />
            </View>
            <Text style={styles.emptyTitle}>和{person.name}打个招呼吧</Text>
          </>
        )}

        {messages.map((message, index) => {
          const date = new Date(message.time);
          const previous = messages[index - 1];
          const startsDay = !previous || new Date(previous.time).toDateString() !== date.toDateString();
          const isMine = message.sender === 'me';
          const time = formatTime(date);

          return (
            <View key={message.id}>
              {startsDay && <Text style={styles.dayLabel}>{formatDay(date)}</Text>}
              <View
                accessible
                accessibilityLabel={`${isMine ? '我' : person.name}，${time}，${message.text}`}
                style={[styles.message, isMine && styles.myMessage]}
              >
                <View style={[styles.bubble, isMine && styles.myBubble]}>
                  <Text style={[styles.messageText, isMine && styles.myMessageText]}>{message.text}</Text>
                </View>
                <Text style={styles.messageTime}>{time}</Text>
              </View>
            </View>
          );
        })}
      </ScrollView>

      <View style={styles.composer}>
        <TextInput
          accessibilityLabel="消息"
          autoCapitalize="sentences"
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
          <Text style={[styles.sendLabel, !canSend && styles.sendLabelDisabled]}>发送</Text>
        </Pressable>
      </View>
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
