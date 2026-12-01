import { Link, router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { people } from '@/dating/data';
import { Avatar, Icon, useColors, useThemedStyles, type Palette } from '@/dating/design';
import { useDating } from '@/dating/state';

function formatPreviewTime(time: number) {
  const date = new Date(time);

  if (date.toDateString() === new Date().toDateString()) {
    return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
  }

  return date.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' });
}

export default function MessagesScreen() {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const { matchIds, messages, ready } = useDating();
  const threads = matchIds.flatMap((id) => {
    const person = people.find((candidate) => candidate.id === id);
    if (!person) return [];
    const conversation = messages[id];
    return [{ person, latest: conversation?.[conversation.length - 1] }];
  }).sort((left, right) => {
    if (!left.latest && right.latest) return -1;
    if (left.latest && !right.latest) return 1;
    return (right.latest?.time ?? 0) - (left.latest?.time ?? 0);
  });

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>消息</Text>

        {!ready ? (
          <ActivityIndicator accessibilityLabel="正在加载消息" color={colors.accent} style={styles.loader} />
        ) : threads.length === 0 ? (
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
        ) : (
          <View style={styles.listWrap}>
          <View style={styles.list}>
            {threads.map(({ person, latest }, index) => (
              <Link key={person.id} href={{ pathname: '/chat/[id]', params: { id: person.id } }} asChild>
                <Pressable accessibilityLabel={`和${person.name}的对话`}>
                  {({ pressed }) => (
                    <View style={[styles.row, pressed && styles.rowPressed]}>
                      <Avatar person={person} size={54} />
                      <View style={[styles.details, index > 0 && styles.divider]}>
                        <View style={styles.info}>
                          <Text numberOfLines={1} style={styles.name}>{person.name}</Text>
                          <Text numberOfLines={1} style={[styles.preview, !latest && styles.fresh]}>
                            {latest ? (latest.sender === 'me' ? `你：${latest.text}` : latest.text) : '新匹配，打个招呼吧'}
                          </Text>
                        </View>
                        {latest ? <Text style={styles.time}>{formatPreviewTime(latest.time)}</Text> : null}
                        <Icon name="chevron" size={16} color={colors.muted} />
                      </View>
                    </View>
                  )}
                </Pressable>
              </Link>
            ))}
          </View>
          </View>
        )}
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
