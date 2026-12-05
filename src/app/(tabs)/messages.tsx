import { Link, router } from 'expo-router';
import { useCallback } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/session';
import { compareSequence, loadInbox, messageText } from '@/dating/api';
import { Avatar, Icon, useColors, useThemedStyles, type Palette } from '@/dating/design';
import { useFocusedLoad } from '@/dating/use-focused-load';

function formatPreviewTime(time: string) {
  const date = new Date(time);

  if (date.toDateString() === new Date().toDateString()) {
    return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
  }

  return date.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' });
}

export default function MessagesScreen() {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const { session } = useAuth();
  const load = useCallback(() => session ? loadInbox(session) : Promise.resolve([]), [session]);
  const { data: threads, error, refresh } = useFocusedLoad(load, 12_000);

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>消息</Text>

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
              <Icon name="chat" size={25} />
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
                      <Avatar person={{ name }} size={54} />
                      <View style={[styles.details, index > 0 && styles.divider]}>
                        <View style={styles.info}>
                          <Text numberOfLines={1} style={styles.name}>{name}</Text>
                          <Text numberOfLines={1} style={[styles.preview, (!latestMessage || unread) && styles.fresh]}>
                            {ownMessage ? `你：${preview}` : preview}
                          </Text>
                        </View>
                        {latestMessage ? <Text style={styles.time}>{formatPreviewTime(latestMessage.acceptedAt)}</Text> : null}
                        <Icon name="chevron" size={16} color={colors.muted} />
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
  content: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 28 },
  title: { color: colors.ink, fontSize: 30, lineHeight: 38, fontWeight: '600', marginBottom: 22 },
  loader: { marginTop: 30 },
  listWrap: { ...colors.cardShadow, borderRadius: 28 },
  list: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 28,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 14,
    minHeight: 86,
    gap: 14,
  },
  rowPressed: { backgroundColor: colors.subtle },
  details: {
    flex: 1,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 13,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  info: { flex: 1, minWidth: 0, gap: 4 },
  name: { color: colors.ink, fontSize: 17, fontWeight: '600' },
  preview: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  fresh: { color: colors.accent },
  time: { color: colors.muted, fontSize: 11, flexShrink: 0, fontVariant: ['tabular-nums'] },
  empty: {
    ...colors.cardShadow,
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderRadius: 28,
    borderWidth: 1,
    gap: 9,
    paddingHorizontal: 20,
    paddingVertical: 34,
  },
  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { color: colors.ink, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  emptyText: { color: colors.muted, fontSize: 14, lineHeight: 22, textAlign: 'center' },
  primary: {
    minHeight: 44,
    marginTop: 7,
    backgroundColor: colors.accent,
    borderRadius: 22,
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  primaryLabel: { color: colors.white, fontWeight: '700', fontSize: 14 },
  pressed: { opacity: 0.82 },
});
}
