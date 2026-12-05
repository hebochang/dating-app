import { randomUUID } from 'expo-crypto';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccountError } from '@/auth/api';
import { useAuth } from '@/auth/session';
import { apiMessage, likeCandidate, loadLikes, type LikeDirection } from '@/dating/api';
import { Avatar, Icon, useColors, useThemedStyles, type Palette } from '@/dating/design';
import { useFocusedLoad } from '@/dating/use-focused-load';

export default function LikesScreen() {
  const { direction } = useLocalSearchParams<{ direction: string }>();
  return <LikesList key={direction} direction={direction === 'incoming' ? 'incoming' : 'outgoing'} />;
}

function LikesList({ direction }: { direction: LikeDirection }) {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const { session } = useAuth();
  const incoming = direction === 'incoming';
  const title = incoming ? '喜欢我的人' : '我的喜欢';
  const load = useCallback(() => session ? loadLikes(session, direction) : Promise.resolve([]), [session, direction]);
  const { data, error, refresh, setData } = useFocusedLoad(load);
  const [replyingTo, setReplyingTo] = useState('');
  const [replyError, setReplyError] = useState('');
  const [feedback, setFeedback] = useState('');
  const activeReply = useRef(false);
  const retryKeys = useRef(new Map<string, string>());

  async function likeBack(userId: string, name: string) {
    if (!session || activeReply.current) return;
    activeReply.current = true;
    setReplyingTo(userId);
    setReplyError('');
    setFeedback('');
    const key = retryKeys.current.get(userId) ?? randomUUID();
    retryKeys.current.set(userId, key);
    try {
      const result = await likeCandidate(session, userId, key);
      retryKeys.current.delete(userId);
      if (result.matched && result.conversationId) {
        setData((previous) => previous?.map((item) => item.peer.userId === userId
          ? { ...item, matched: true, conversationId: result.conversationId }
          : item));
        setFeedback(`和${name}匹配成功`);
      }
      refresh();
    } catch (error) {
      if (error instanceof AccountError && [400, 403, 404, 409].includes(error.status)) {
        retryKeys.current.delete(userId);
        refresh();
      }
      setReplyError(apiMessage(error));
    } finally {
      activeReply.current = false;
      setReplyingTo('');
    }
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.screen}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="返回我的"
          onPress={() => router.canGoBack() ? router.back() : router.replace('/profile')}
          style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
          <Icon name="back" size={20} color={colors.accent} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      </View>
      <FlatList
        data={data ?? []}
        keyExtractor={({ peer }) => peer.userId}
        contentContainerStyle={styles.content}
        ListHeaderComponent={error || replyError || feedback ? (
          <View style={styles.feedbackRow}>
            {error || replyError ? (
              <Text accessibilityRole="alert" style={styles.error}>{replyError || error}</Text>
            ) : <Text accessibilityLiveRegion="polite" style={styles.feedback}>{feedback}</Text>}
            {error ? (
              <Pressable accessibilityRole="button" onPress={refresh} style={styles.action}>
                <Text style={styles.actionText}>重试</Text>
              </Pressable>
            ) : null}
          </View>
        ) : undefined}
        ListEmptyComponent={
          !data && !error ? <ActivityIndicator color={colors.accent} accessibilityLabel="正在加载" /> :
          !error ? (
            <View style={styles.empty}>
              <View style={styles.emptyIcon}><Icon name={incoming ? 'match' : 'heart'} color={colors.accent} size={27} /></View>
              <Text style={styles.emptyTitle}>{incoming ? '还没有人喜欢你' : '还没有点过喜欢'}</Text>
              {incoming ? null : (
                <Pressable accessibilityRole="button" onPress={() => router.replace('/')} style={styles.action}>
                  <Text style={styles.actionText}>去匹配</Text>
                </Pressable>
              )}
            </View>
          ) : undefined
        }
        renderItem={({ item: { peer, matched, conversationId } }) => {
          const name = peer.displayName || '用户';
          const details = [peer.age ? `${peer.age} 岁` : '', peer.city, peer.occupation].filter(Boolean).join(' · ');
          return (
            <View style={styles.row}>
              <Link href={{ pathname: '/person/[id]', params: { id: peer.userId } }} asChild>
                <Pressable
                  accessibilityLabel={`查看${name}的资料`}
                  accessibilityRole="link"
                  style={({ pressed }) => [styles.person, pressed && styles.pressed]}>
                  <Avatar person={{ name }} size={48} />
                  <View style={styles.personDetails}>
                    <Text numberOfLines={1} style={styles.name}>{name}</Text>
                    {details ? <Text numberOfLines={1} style={styles.details}>{details}</Text> : null}
                  </View>
                  <Icon name="chevron" size={14} color={colors.muted} />
                </Pressable>
              </Link>
              {conversationId ? (
                <Link href={{ pathname: '/chat/[id]', params: { id: conversationId } }} asChild>
                  <Pressable accessibilityLabel={`和${name}聊天`} accessibilityRole="link" style={styles.action}>
                    <Text style={styles.actionText}>去聊天</Text>
                  </Pressable>
                </Link>
              ) : incoming && !matched ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`回喜欢${name}`}
                  accessibilityState={{ busy: replyingTo === peer.userId }}
                  disabled={Boolean(replyingTo)}
                  onPress={() => void likeBack(peer.userId, name)}
                  style={({ pressed }) => [styles.action, (pressed || Boolean(replyingTo)) && styles.pressed]}>
                  <Text style={styles.actionText}>{replyingTo === peer.userId ? '处理中…' : '回喜欢'}</Text>
                </Pressable>
              ) : (
                <Text style={styles.relationship}>{matched ? '已匹配' : '已喜欢'}</Text>
              )}
            </View>
          );
        }}
      />
    </SafeAreaView>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    header: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 24, paddingTop: 20, paddingBottom: 16 },
    title: { color: colors.ink, fontSize: 26, fontWeight: '700' },
    back: {
      width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.line,
      backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center',
    },
    content: { paddingHorizontal: 24, paddingTop: 5, paddingBottom: 24, gap: 10 },
    row: {
      flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 78, paddingHorizontal: 12,
      borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface,
    },
    person: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0, alignSelf: 'stretch' },
    personDetails: { flex: 1, minWidth: 0, gap: 3 },
    name: { color: colors.ink, fontSize: 16, fontWeight: '700' },
    details: { color: colors.muted, fontSize: 13 },
    relationship: { color: colors.muted, fontSize: 13, paddingHorizontal: 8 },
    action: {
      minHeight: 42, borderRadius: 22, backgroundColor: colors.accentSoft,
      alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12,
    },
    actionText: { color: colors.accent, fontSize: 13, fontWeight: '700' },
    pressed: { opacity: 0.65 },
    feedbackRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 8 },
    feedback: { color: colors.accent, fontSize: 14, fontWeight: '600', flex: 1 },
    error: { color: colors.muted, fontSize: 14, flex: 1 },
    empty: {
      minHeight: 170, borderWidth: 1, borderColor: colors.line, borderRadius: 24,
      backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', gap: 12,
    },
    emptyIcon: {
      width: 54, height: 54, borderRadius: 27, backgroundColor: colors.accentSoft,
      alignItems: 'center', justifyContent: 'center',
    },
    emptyTitle: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  });
}
