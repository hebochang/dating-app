import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/session';
import type { Session } from '@/auth/storage';
import { getPublicProfile } from '@/dating/api';
import { SocialPageBackground, ui, useColors, useThemedStyles, type Palette } from '@/dating/design';
import { PublicProfileCard, publicProfilePhotoHeight } from '@/dating/public-profile-card';
import { SocialHeader } from '@/dating/social-header';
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
  const { width, height } = useWindowDimensions();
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
      <SocialPageBackground />
      <SocialHeader title="公开资料" onBack={returnToPreviousScreen} />
      <ScrollView contentContainerStyle={styles.content}>
        {profile ? (
          <Animated.View style={{
            opacity: entrance,
            transform: [{ translateY: entrance.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
          }}>
            <PublicProfileCard profile={profile} photoHeight={publicProfilePhotoHeight(width, height)} expanded />
          </Animated.View>
        ) : error || profile === null ? (
          <View style={styles.feedback}>
            <Text accessibilityRole={error ? 'alert' : undefined} style={styles.feedbackText}>
              {error || '此用户的公开资料暂不可用'}
            </Text>
            {error ? (
              <Pressable accessibilityRole="button" onPress={refresh} style={styles.retry}>
                <Text style={styles.action}>重试</Text>
              </Pressable>
            ) : null}
          </View>
        ) : <ActivityIndicator accessibilityLabel="正在加载资料" color={colors.accent} style={styles.loading} />}
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { paddingHorizontal: ui.gutter, paddingTop: 5, paddingBottom: 24 },
    loading: { marginTop: 40 },
    feedback: {
      marginTop: 10, alignItems: 'center', gap: 12, padding: 24, borderRadius: ui.cardRadius,
      backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line,
    },
    feedbackText: { color: colors.muted, fontSize: 15, textAlign: 'center' },
    retry: {
      minHeight: 44, paddingHorizontal: 16, justifyContent: 'center', alignItems: 'center',
      borderRadius: ui.controlRadius, backgroundColor: colors.accentSoft,
    },
    action: { color: colors.accent, fontSize: 15, fontWeight: '600' },
  });
}
