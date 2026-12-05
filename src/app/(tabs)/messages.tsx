import { Link, router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/session';
import { compareSequence, loadInbox, messageText, type ConversationSummary } from '@/dating/api';
import { useChat } from '@/dating/chat-provider';
import { Avatar, Icon, SocialPageBackground, ui, useColors, useThemedStyles, type Palette } from '@/dating/design';
import { useFocusedLoad } from '@/dating/use-focused-load';

function formatPreviewTime(time: string) {
  const date = new Date(time);

  if (date.toDateString() === new Date().toDateString()) {
    return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
  }

  return date.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' });
}

function mergeInbox(previous: ConversationSummary[] | undefined, next: ConversationSummary[]) {
  const prior = new Map(previous?.map((thread) => [thread.conversationId, thread]));
  return next.map((thread) => {
    const latest = prior.get(thread.conversationId);
    if (!latest || compareSequence(latest.latestSequence, thread.latestSequence) <= 0) return thread;
    return { ...thread, latestMessage: latest.latestMessage, latestSequence: latest.latestSequence };
  });
}

export default function MessagesScreen() {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const { session } = useAuth();
  const chat = useChat();
  const load = useCallback(() => session ? loadInbox(session) : Promise.resolve([]), [session]);
  const { data: threads, error, refresh, setData } = useFocusedLoad(load, mergeInbox);

  useFocusEffect(useCallback(() => chat?.subscribe((event) => {
    if (event.type === 'connected' || event.type === 'inbox.changed') refresh();
    if (event.type !== 'message') return;
    const { message } = event;
    if (!threads?.some((thread) => thread.conversationId === message.conversationId)) {
      refresh();
      return;
    }
    setData((previous) => {
      if (!previous) return previous;
      const thread = previous.find((item) => item.conversationId === message.conversationId);
      if (!thread || compareSequence(message.sequence, thread.latestSequence) <= 0) return previous;
      return [
        { ...thread, latestMessage: message, latestSequence: message.sequence },
        ...previous.filter((item) => item !== thread),
      ];
    });
  }), [chat, refresh, setData, threads]));

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <SocialPageBackground />
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>消息</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content}>

        {error ? (
          <View style={styles.empty}>
            <Text accessibilityRole="alert" style={styles.emptyText}>{error}</Text>
            <Pressable accessibilityRole="button" onPress={refresh} style={styles.primary}>
              <Text style={styles.primaryLabel}>重试</Text>
            </Pressable>
          </View>
        ) : null}
        {!threads && !error ? (
          <ActivityIndicator accessibilityLabel="正在加载消息" color={colors.accent} style={styles.loader} />
        ) : threads?.length === 0 && !error ? (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Icon name="chat" size={25} color={colors.accent} />
            </View>
            <Text style={styles.emptyTitle}>还没有消息</Text>
            <Text style={styles.emptyText}>在匹配页点喜欢，匹配之后就能在这里聊天。</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.navigate('/')}
              style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
            >
              <Text style={styles.primaryLabel}>去匹配</Text>
            </Pressable>
          </View>
        ) : threads?.length ? (
          <View style={styles.listWrap}>
            <View style={styles.list}>
              {threads.map(({ conversationId, peer, latestMessage, latestSequence, readSequence }, index) => {
                const name = peer?.displayName || '用户';
                const unread = compareSequence(latestSequence, readSequence) > 0;
                const ownMessage = latestMessage?.senderUserId === session?.userId;
                const preview = latestMessage ? messageText(latestMessage) : '新匹配，打个招呼吧';
                return (
                  <Link key={conversationId} href={{ pathname: '/chat/[id]', params: { id: conversationId } }} asChild>
                    <Pressable accessibilityLabel={`和${name}的对话${unread ? '，有未读消息' : ''}`}>
                      {({ pressed }) => (
                        <View style={[styles.row, pressed && styles.rowPressed]}>
                          <Avatar person={{ name }} size={48} />
                          <View style={[styles.details, index > 0 && styles.divider]}>
                            <View style={styles.line}>
                              <Text numberOfLines={1} style={styles.name}>{name}</Text>
                              {latestMessage ? <Text style={styles.time}>{formatPreviewTime(latestMessage.acceptedAt)}</Text> : null}
                            </View>
                            <View style={styles.line}>
                              <Text numberOfLines={1} style={[styles.preview, (!latestMessage || unread) && styles.fresh]}>
                                {ownMessage ? `你：${preview}` : preview}
                              </Text>
                              {unread ? <View style={styles.unread} /> : null}
                            </View>
                          </View>
                        </View>
                      )}
                    </Pressable>
                  </Link>
                );
              })}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    header: { minHeight: ui.headerHeight, paddingHorizontal: ui.gutter, justifyContent: 'center' },
    content: { paddingHorizontal: ui.gutter, paddingTop: 6, paddingBottom: 24, gap: 12 },
    title: { color: colors.ink, fontSize: ui.headingSize, lineHeight: ui.headingLine, fontWeight: '800' },
    loader: { marginTop: 34 },
    listWrap: { ...colors.cardShadow, borderRadius: ui.cardRadius },
    list: { backgroundColor: colors.surface, borderRadius: ui.cardRadius, overflow: 'hidden' },
    row: {
      minHeight: 78,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 14,
    },
    rowPressed: { backgroundColor: colors.subtle },
    details: {
      flex: 1,
      alignSelf: 'stretch',
      justifyContent: 'center',
      gap: 5,
      paddingVertical: 13,
    },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
    line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    name: { flex: 1, minWidth: 0, color: colors.ink, fontSize: 16, fontWeight: '700' },
    preview: { flex: 1, minWidth: 0, color: colors.muted, fontSize: 13, lineHeight: 19 },
    fresh: { color: colors.accent, fontWeight: '600' },
    time: { color: colors.muted, fontSize: 11, flexShrink: 0, fontVariant: ['tabular-nums'] },
    unread: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent },
    empty: {
      ...colors.cardShadow,
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: ui.cardRadius,
      gap: 9,
      paddingHorizontal: 20,
      paddingVertical: 34,
    },
    emptyIcon: {
      width: 52,
      height: 52,
      borderRadius: ui.controlRadius,
      backgroundColor: colors.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },
    emptyTitle: { color: colors.ink, fontSize: 16, fontWeight: '700', textAlign: 'center' },
    emptyText: { color: colors.muted, fontSize: 14, lineHeight: 22, textAlign: 'center' },
    primary: {
      minHeight: 44,
      marginTop: 7,
      backgroundColor: colors.accent,
      borderRadius: ui.controlRadius,
      justifyContent: 'center',
      paddingHorizontal: 18,
    },
    primaryLabel: { color: colors.white, fontWeight: '700', fontSize: 14 },
    pressed: { opacity: 0.82 },
  });
}
