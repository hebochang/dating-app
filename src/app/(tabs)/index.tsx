import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { initialMatchIds, mutualLikeIds, people, type Person } from '@/dating/data';
import { Icon, useColors, useThemedStyles, type Palette } from '@/dating/design';
import { useDating } from '@/dating/state';

export default function MatchScreen() {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const { decisions, ready, decide } = useDating();
  const [recentMatch, setRecentMatch] = useState<Person | null>(null);
  const { height } = useWindowDimensions();

  const recommendations = people.filter(({ id }) => !initialMatchIds.includes(id) && !decisions[id]);
  const person = recommendations[0];
  const photoHeight = Math.max(224, Math.min(386, Math.round(height * 0.4)));

  function choose(decision: 'like' | 'skip') {
    if (!person || !ready) return;
    decide(person.id, decision);
    setRecentMatch(decision === 'like' && mutualLikeIds.includes(person.id) ? person : null);
  }

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.brand}>
          <View style={styles.brandIcon}><Icon name="heart" size={16} color={colors.white} /></View>
          <Text style={styles.brandName}>99久久</Text>
          <Text style={styles.demoLabel}>示例资料</Text>
        </View>

        <View style={styles.headingRow}>
          <Text accessibilityRole="header" style={styles.heading}>匹配</Text>
          {ready && recommendations.length > 0 && (
            <Text style={styles.meta}>还有 {recommendations.length} 位</Text>
          )}
        </View>

        {recentMatch && (
          <View style={styles.matchNotice}>
            <Text accessibilityLiveRegion="polite" style={styles.matchText}>和{recentMatch.name}匹配成功</Text>
            <Link href={{ pathname: '/chat/[id]', params: { id: recentMatch.id } }} asChild>
              <Pressable style={styles.matchLink}>
                <Text style={styles.matchLinkText}>去聊天</Text>
                <Icon name="chevron" size={16} color={colors.accent} />
              </Pressable>
            </Link>
          </View>
        )}

        {!ready ? (
          <Text style={styles.loading}>正在加载资料…</Text>
        ) : person ? (
          <View style={styles.cardWrap}>
          <View style={styles.card}>
            <Image
              key={person.id}
              source={person.photo}
              contentFit="cover"
              contentPosition={{ left: '50%', top: '42%' }}
              accessibilityLabel={`${person.name}的示例照片`}
              accessible
              style={[styles.photo, { height: photoHeight }]}
            />
            <View style={styles.details}>
              <View style={styles.nameRow}>
                <Text style={styles.name}>{person.name}</Text>
                <Text style={styles.age}>{person.age} 岁</Text>
              </View>
              <View style={styles.location}>
                <Icon name="pin" size={16} color={colors.muted} />
                <Text style={styles.meta}>{person.city} · {person.occupation}</Text>
              </View>
              <Text style={styles.bio}>{person.bio}</Text>
              <View style={styles.interests}>
                {person.interests.map((interest) => (
                  <Text key={interest} style={styles.interest}>{interest}</Text>
                ))}
              </View>
            </View>
          </View>
          </View>
        ) : (
          <View style={styles.empty}>
            <Icon name="heart" size={28} color={colors.accent} />
            <Text style={styles.emptyTitle}>今天的推荐看完了</Text>
            <Link href="/messages" asChild>
              <Pressable style={StyleSheet.flatten([styles.button, styles.like, styles.emptyButton])}>
                <Text style={[styles.buttonText, styles.likeText]}>查看消息</Text>
              </Pressable>
            </Link>
          </View>
        )}
      </ScrollView>
      {ready && person && (
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" onPress={() => choose('skip')}
            style={({ pressed }) => [styles.button, styles.skip, pressed && styles.pressed]}>
            <Icon name="skip" size={19} />
            <Text style={styles.buttonText}>跳过</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => choose('like')}
            style={({ pressed }) => [styles.button, styles.like, pressed && styles.pressed]}>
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
  demoLabel: { marginLeft: 'auto', color: colors.muted, fontSize: 12 },
  headingRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, marginBottom: 15 },
  heading: { color: colors.ink, fontSize: 30, lineHeight: 38, fontWeight: '600' },
  meta: { color: colors.muted, fontSize: 13, lineHeight: 20 },
  cardWrap: { ...colors.cardShadow, borderRadius: 28 },
  card: { backgroundColor: colors.surface, borderRadius: 28, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  photo: { width: '100%', backgroundColor: colors.subtle },
  details: { padding: 16 },
  nameRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  name: { color: colors.ink, fontSize: 24, fontWeight: '600', lineHeight: 32 },
  age: { color: colors.muted, fontSize: 14 },
  location: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  bio: { color: colors.ink, fontSize: 14, lineHeight: 22, marginTop: 10 },
  interests: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  interest: { color: colors.accent, fontSize: 12, lineHeight: 17, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, backgroundColor: colors.accentSoft },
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
  empty: { ...colors.cardShadow, alignItems: 'center', paddingVertical: 52, paddingHorizontal: 18, gap: 12, borderRadius: 28, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  emptyTitle: { color: colors.ink, fontSize: 17, fontWeight: '600' },
  emptyButton: { flex: 0, paddingHorizontal: 22, marginTop: 4 },
});
}
