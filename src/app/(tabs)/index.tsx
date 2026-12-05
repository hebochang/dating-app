import { randomUUID } from 'expo-crypto';
import { PublicProfileCard, publicProfilePhotoHeight } from '@/dating/public-profile-card';
import { Link, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/session';
import { apiMessage, likeCandidate, listCandidates, listOutgoingLikedIds, type PublicProfile } from '@/dating/api';
import { Icon, SocialPageBackground, ui, useColors, useThemedStyles, type Palette } from '@/dating/design';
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
  const photoHeight = publicProfilePhotoHeight(width, height);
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
      <SocialPageBackground />
      <View style={styles.headingRow}>
        <Text accessibilityRole="header" style={styles.heading}>推荐</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="刷新推荐" disabled={Boolean(choosing)}
          onPress={retry} style={({ pressed }) => [styles.refresh, (pressed || choosing) && styles.pressed]}>
          <Icon name="refresh" color={colors.ink} size={23} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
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
          <ActivityIndicator accessibilityLabel="正在加载资料" color={colors.accent} style={styles.loading} />
        ) : person ? (
          <Animated.View style={{
            opacity: exit.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }),
            transform: [
              { translateX: exit.interpolate({ inputRange: [-1, 0, 1], outputRange: [-Math.min(width, 500) * 0.66, 0, Math.min(width, 500) * 0.66] }) },
              { rotate: exit.interpolate({ inputRange: [-1, 0, 1], outputRange: ['-12deg', '0deg', '12deg'] }) },
            ],
          }}>
            <PublicProfileCard profile={person} photoHeight={photoHeight} />
          </Animated.View>
        ) : (
          <View style={styles.empty}>
            <Icon name="heart" size={28} color={colors.accent} />
            <Text style={styles.emptyTitle}>暂时没有推荐</Text>
            <Link href="/messages" asChild>
              <Pressable style={StyleSheet.flatten([styles.button, styles.emptyPrimary])}>
                <Text style={styles.buttonText}>查看消息</Text>
              </Pressable>
            </Link>
          </View>
        )}
      </ScrollView>
      {ready && person && (
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" accessibilityLabel="跳过" disabled={Boolean(choosing)}
            onPress={() => choose('skip')}
            style={({ pressed }) => [styles.circleButton, styles.skip, (pressed || choosing) && styles.pressed]}>
            <Icon name="skip" size={27} color={colors.white} />
          </Pressable>
          <Link href={{ pathname: '/person/[id]', params: { id: person.userId } }} asChild>
            <Pressable accessibilityLabel={`查看${name}的资料`} disabled={Boolean(choosing)}
              style={StyleSheet.flatten([styles.button, styles.detailLink, Boolean(choosing) && styles.pressed])}>
              <Icon name="profile" size={21} color={colors.white} />
              <Text style={styles.buttonText}>查看资料</Text>
            </Pressable>
          </Link>
          <Pressable accessibilityRole="button" accessibilityLabel="喜欢" disabled={Boolean(choosing)}
            onPress={() => choose('like')}
            style={({ pressed }) => [styles.circleButton, styles.like, (pressed || choosing) && styles.pressed]}>
            <Icon name="heart" size={24} color={colors.accent} />
          </Pressable>
        </View>
      )}
    </SafeAreaView>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    headingRow: {
      paddingHorizontal: ui.gutter,
      minHeight: ui.headerHeight,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    heading: { color: colors.ink, fontSize: ui.headingSize, lineHeight: ui.headingLine, fontWeight: '800' },
    refresh: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: 'rgba(255,255,255,0.54)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    content: { flexGrow: 1, paddingHorizontal: ui.gutter, paddingTop: 6, paddingBottom: 16 },
    actions: {
      backgroundColor: colors.background,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 15,
      paddingHorizontal: 20,
      paddingTop: 4,
      paddingBottom: 13,
    },
    circleButton: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
    skip: { backgroundColor: colors.muted },
    like: { backgroundColor: colors.accentSoft },
    button: { minHeight: 48, borderRadius: 25, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
    detailLink: {
      flex: 1,
      maxWidth: 170,
      minHeight: 52,
      paddingHorizontal: 12,
      backgroundColor: colors.accent,
      backgroundImage: 'linear-gradient(135deg, rgba(255,255,255,0.13), rgba(0,0,0,0.04))',
    },
    pressed: { opacity: 0.72 },
    buttonText: { color: colors.white, fontSize: 15, fontWeight: '700' },
    matchNotice: {
      backgroundColor: colors.accentSoft,
      borderRadius: 16,
      paddingLeft: 14,
      paddingRight: 6,
      marginBottom: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    matchText: { flex: 1, color: colors.accent, fontSize: 14, fontWeight: '700' },
    matchLink: { minHeight: 46, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 2 },
    matchLinkText: { color: colors.accent, fontSize: 14, fontWeight: '700' },
    loading: { marginTop: 42 },
    error: { color: colors.accent, fontSize: 14, marginBottom: 12 },
    empty: {
      ...colors.cardShadow,
      alignItems: 'center',
      paddingVertical: 49,
      paddingHorizontal: 20,
      gap: 12,
      borderRadius: 24,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.line,
    },
    emptyTitle: { color: colors.ink, fontSize: 16, fontWeight: '600', textAlign: 'center' },
    emptyButton: { paddingHorizontal: 22, marginTop: 4 },
    emptyPrimary: { paddingHorizontal: 24, marginTop: 4, backgroundColor: colors.accent },
  });
}
