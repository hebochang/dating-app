import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/session';
import type { Session } from '@/auth/storage';
import { getPublicProfile } from '@/dating/api';
import { Icon, useColors, useThemedStyles, type Palette } from '@/dating/design';
import { PublicProfileCard } from '@/dating/public-profile-card';
import { useFocusedLoad } from '@/dating/use-focused-load';
import { useReducedMotion } from '@/dating/use-reduced-motion';

export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  return session && id ? <PersonDetails key={id} id={id} session={session} /> : null;
}

function returnToPreviousScreen() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

function PersonDetails({ id, session }: { id: string; session: Session }) {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const load = useCallback(() => getPublicProfile(session, id), [session, id]);
  const { data: profile, error, refresh } = useFocusedLoad(load);
  const reduceMotion = useReducedMotion();
  const [entrance] = useState(() => new Animated.Value(1));
  const profileId = profile?.userId;

  useEffect(() => {
    if (!profileId || reduceMotion) return;
    entrance.setValue(0);
    const animation = Animated.timing(entrance, {
      toValue: 1,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => {
      animation.stop();
      entrance.setValue(1);
    };
  }, [entrance, profileId, reduceMotion]);

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="返回" onPress={returnToPreviousScreen}
          style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
          <Icon name="back" size={23} />
        </Pressable>
        <Text accessibilityRole="header" style={styles.title}>公开资料</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {profile ? (
          <Animated.View style={{
            opacity: entrance,
            transform: [{ translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
          }}>
            <PublicProfileCard profile={profile} photoHeight={240} expanded />
          </Animated.View>
        ) : error || profile === null ? (
          <View style={styles.feedback}>
            <Text accessibilityRole={error ? 'alert' : undefined} style={styles.feedbackText}>
              {error || '此用户的公开资料暂不可用'}
            </Text>
            {error ? (
              <Pressable accessibilityRole="button" onPress={refresh} style={styles.back}>
                <Text style={styles.action}>重试</Text>
              </Pressable>
            ) : null}
          </View>
        ) : <ActivityIndicator accessibilityLabel="正在加载资料" color={colors.accent} style={styles.feedback} />}
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: colors.line },
    back: { minWidth: 48, minHeight: 48, justifyContent: 'center', alignItems: 'center' },
    pressed: { opacity: 0.7 },
    title: { color: colors.ink, fontSize: 21, fontWeight: '600' },
    content: { padding: 22 },
    feedback: { marginTop: 20, alignItems: 'center' },
    feedbackText: { color: colors.muted, fontSize: 15, textAlign: 'center' },
    action: { color: colors.accent, fontSize: 15, fontWeight: '600' },
  });
}
