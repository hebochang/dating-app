import { randomUUID } from 'expo-crypto';
import { Link, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/session';
import { apiMessage, likeCandidate, listCandidates, listOutgoingLikedIds, type PublicProfile } from '@/dating/api';
import { Icon, useColors, useThemedStyles, type Palette } from '@/dating/design';
import { PublicProfileCard } from '@/dating/public-profile-card';
import { useDating } from '@/dating/state';
import { useFocusedLoad } from '@/dating/use-focused-load';
import { useReducedMotion } from '@/dating/use-reduced-motion';

type CandidatePage = {
  candidates: PublicProfile[];
  likedIds: Set<string>;
  nextCursor?: string;
};

export default function MatchScreen() {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const { decisions, ready, decide } = useDating();
  const { session } = useAuth();
  const isFocused = useIsFocused();
  const reduceMotion = useReducedMotion();
  const [recentMatch, setRecentMatch] = useState<{ conversationId: string; name: string } | null>(null);
  const [choosing, setChoosing] = useState<PublicProfile | null>(null);
  const [exit] = useState(() => new Animated.Value(0));
  const [choiceError, setChoiceError] = useState('');
  const [pageFailure, setPageFailure] = useState<{ page: CandidatePage; message: string }>();
  const activeLike = useRef<{ userId: string; key: string } | null>(null);
  const decisionInFlight = useRef(false);
  const finishedIds = useRef(new Set<string>());
  const { height, width } = useWindowDimensions();
  const load = useCallback(async (): Promise<CandidatePage | null> => {
    if (!session || !ready) return null;
    const [page, likedIds] = await Promise.all([listCandidates(session), listOutgoingLikedIds(session)]);
    return { candidates: page.candidates ?? [], likedIds, nextCursor: page.nextCursor };
  }, [session, ready]);
  const { data, error, refresh, setData } = useFocusedLoad(load);

  const nextPerson = data?.candidates.find(({ userId }) => !decisions[userId] && !data.likedIds.has(userId));
  const person = choosing ?? nextPerson;
  const name = person?.displayName || '用户';
  const photoHeight = Math.max(224, Math.min(386, Math.round(height * 0.4)));
  const pageError = pageFailure?.page === data ? pageFailure?.message : undefined;

  useEffect(() => {
    if (!isFocused || !session || !data?.nextCursor || person || pageFailure?.page === data) return;
    const cursor = data.nextCursor;
    let active = true;
    void listCandidates(session, cursor).then((page) => {
      if (!active) return;
      setData((current) => current === data ? {
        candidates: page.candidates ?? [],
        likedIds: data.likedIds,
        nextCursor: page.nextCursor && page.nextCursor > cursor ? page.nextCursor : undefined,
      } : current);
    }).catch((error) => {
      if (active) setPageFailure({ page: data, message: apiMessage(error) });
    });
    return () => { active = false; };
  }, [data, isFocused, pageFailure, person, session, setData]);

  const displayedId = person?.userId;
  useLayoutEffect(() => {
    if (!displayedId) return;
    exit.setValue(0);
    return () => exit.stopAnimation();
  }, [displayedId, exit]);

  useEffect(() => {
    if (reduceMotion) exit.stopAnimation();
  }, [exit, reduceMotion]);

  async function choose(decision: 'like' | 'skip') {
    if (!nextPerson || !ready || !session || decisionInFlight.current || finishedIds.current.has(nextPerson.userId)) return;
    decisionInFlight.current = true;
    setChoosing(nextPerson);
    setChoiceError('');

    try {
      let match: { conversationId: string; name: string } | undefined;
      if (decision === 'like') {
        if (activeLike.current?.userId !== nextPerson.userId) {
          activeLike.current = { userId: nextPerson.userId, key: randomUUID() };
        }
        const result = await likeCandidate(session, nextPerson.userId, activeLike.current.key);
        activeLike.current = null;
        if (result.matched && result.conversationId) {
          match = { conversationId: result.conversationId, name: nextPerson.displayName || '用户' };
        }
      }
      if (!reduceMotion) {
        await new Promise<void>((resolve) => {
          Animated.timing(exit, {
            toValue: decision === 'like' ? 1 : -1,
            duration: 220,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: Platform.OS !== 'web',
          }).start(() => resolve());
        });
      }
      finishedIds.current.add(nextPerson.userId);
      decide(nextPerson.userId, decision);
      if (match) setRecentMatch(match);
    } catch (error) {
      setChoiceError(apiMessage(error));
    } finally {
      decisionInFlight.current = false;
      setChoosing(null);
    }
  }

  function retry() {
    if (pageError && !error) {
      setPageFailure(undefined);
    } else {
      refresh();
    }
  }

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.brand}>
          <View style={styles.brandIcon}><Icon name="heart" size={16} color={colors.white} /></View>
          <Text style={styles.brandName}>99久久</Text>
        </View>

        <View style={styles.headingRow}>
          <Text accessibilityRole="header" style={styles.heading}>匹配</Text>
        </View>

        {recentMatch && (
          <View style={styles.matchNotice}>
            <Text accessibilityLiveRegion="polite" style={styles.matchText}>和{recentMatch.name}匹配成功</Text>
            <Link href={{ pathname: '/chat/[id]', params: { id: recentMatch.conversationId } }} asChild>
              <Pressable style={styles.matchLink}>
                <Text style={styles.matchLinkText}>去聊天</Text>
                <Icon name="chevron" size={16} color={colors.accent} />
              </Pressable>
            </Link>
          </View>
        )}

        {choiceError ? <Text accessibilityRole="alert" style={styles.error}>{choiceError}</Text> : null}
        {!person && (error || pageError) ? (
          <View style={styles.empty}>
            <Text accessibilityRole="alert" style={styles.emptyTitle}>{error || pageError}</Text>
            <Pressable accessibilityRole="button" onPress={retry} style={[styles.button, styles.emptyButton]}>
              <Text style={styles.matchLinkText}>重试</Text>
            </Pressable>
          </View>
        ) : !person && (!ready || !data || data.nextCursor) ? (
          <Text style={styles.loading}>正在加载资料…</Text>
        ) : person ? (
          <Animated.View style={{
            opacity: exit.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }),
            transform: [
              { translateX: exit.interpolate({ inputRange: [-1, 0, 1], outputRange: [-Math.min(width, 500) * 0.66, 0, Math.min(width, 500) * 0.66] }) },
              { rotate: exit.interpolate({ inputRange: [-1, 0, 1], outputRange: ['-12deg', '0deg', '12deg'] }) },
            ],
          }}>
            <PublicProfileCard profile={person} photoHeight={photoHeight} />
            <Link href={{ pathname: '/person/[id]', params: { id: person.userId } }} asChild>
              <Pressable accessibilityLabel={`查看${name}的资料`} disabled={Boolean(choosing)}
                style={({ pressed }) => [styles.detailLink, pressed && styles.pressed]}>
                <Text style={styles.matchLinkText}>查看资料</Text>
                <Icon name="chevron" size={16} color={colors.accent} />
              </Pressable>
            </Link>
          </Animated.View>
        ) : (
          <View style={styles.empty}>
            <Icon name="heart" size={28} color={colors.accent} />
            <Text style={styles.emptyTitle}>暂时没有推荐</Text>
            <Link href="/messages" asChild>
              <Pressable style={StyleSheet.flatten([styles.button, styles.like, styles.emptyButton])}>
                <Text style={[styles.buttonText, styles.likeText]}>查看消息</Text>
              </Pressable>
            </Link>
            <Pressable accessibilityRole="button" onPress={refresh} style={[styles.button, styles.emptyButton]}>
              <Text style={styles.matchLinkText}>刷新推荐</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
      {ready && person && (
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" disabled={Boolean(choosing)} onPress={() => choose('skip')}
            style={({ pressed }) => [styles.button, styles.skip, (pressed || choosing) && styles.pressed]}>
            <Icon name="skip" size={19} />
            <Text style={styles.buttonText}>跳过</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={Boolean(choosing)} onPress={() => choose('like')}
            style={({ pressed }) => [styles.button, styles.like, (pressed || choosing) && styles.pressed]}>
            <Icon name="heart" size={19} color={colors.white} />
            <Text style={[styles.buttonText, styles.likeText]}>喜欢</Text>
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: 22, paddingTop: 18, paddingBottom: 16 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 22 },
  brandIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  brandName: { color: colors.accent, fontSize: 17, fontWeight: '700', letterSpacing: 1 },
  headingRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, marginBottom: 15 },
  heading: { color: colors.ink, fontSize: 30, lineHeight: 38, fontWeight: '600' },
  detailLink: { minHeight: 48, alignSelf: 'center', alignItems: 'center', flexDirection: 'row', gap: 4, paddingHorizontal: 12 },
  actions: { flexDirection: 'row', gap: 10, paddingHorizontal: 22, paddingTop: 8, paddingBottom: 12 },
  button: { flex: 1, minHeight: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 7 },
  skip: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  like: { backgroundColor: colors.accent },
  pressed: { opacity: 0.78 },
  buttonText: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  likeText: { color: colors.white },
  matchNotice: { backgroundColor: colors.accentSoft, borderRadius: 18, paddingLeft: 14, paddingRight: 6, marginBottom: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  matchText: { flex: 1, color: colors.accent, fontSize: 14, fontWeight: '600' },
  matchLink: { minHeight: 46, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 2 },
  matchLinkText: { color: colors.accent, fontSize: 14, fontWeight: '700' },
  loading: { marginTop: 20, color: colors.muted, fontSize: 14 },
  error: { color: colors.accent, fontSize: 14, marginBottom: 12 },
  empty: { ...colors.cardShadow, alignItems: 'center', paddingVertical: 52, paddingHorizontal: 18, gap: 12, borderRadius: 28, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  emptyTitle: { color: colors.ink, fontSize: 17, fontWeight: '600' },
  emptyButton: { flex: 0, paddingHorizontal: 22, marginTop: 4 },
});
}
