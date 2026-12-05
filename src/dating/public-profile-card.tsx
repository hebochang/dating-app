import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';

import type { PublicProfile } from './api';
import { Icon, ui, useColors, useThemedStyles, type Palette } from './design';

const discoveryCover = require('../../assets/images/discovery-cover.jpg');

export function publicProfilePhotoHeight(width: number, height: number) {
  const availableWidth = Math.min(width, 500) - 2 * ui.gutter;
  return Math.max(225, Math.min(462, Math.round(height * 0.51), Math.round(availableWidth * 1.17)));
}

export function PublicProfileCard({ profile, photoHeight, expanded = false }: {
  profile: PublicProfile;
  photoHeight: number;
  expanded?: boolean;
}) {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const name = profile.displayName || '用户';
  const interests = [...new Set(profile.interests)];

  return (
    <View>
      <View style={[styles.photo, { height: photoHeight }]}>
        <Image source={discoveryCover} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
        <Text style={styles.photoLabel}>暂无公开照片</Text>
      </View>
      <View style={styles.details}>
        <View style={styles.nameRow}>
          <Text accessibilityRole="header" style={styles.name}>{name}</Text>
          {profile.age ? <Text style={styles.age}>{profile.age} 岁</Text> : null}
        </View>
        {profile.city || profile.occupation ? (
          <View style={styles.metaRow}>
            {profile.city ? (
              <View style={styles.metaItem}>
                <Icon name="pin" size={17} color={colors.muted} />
                <Text style={styles.meta} numberOfLines={expanded ? undefined : 2}>{profile.city}</Text>
              </View>
            ) : null}
            {profile.occupation ? (
              <View style={styles.metaItem}>
                <Icon name="briefcase" size={17} color={colors.muted} />
                <Text style={styles.meta} numberOfLines={expanded ? undefined : 2}>{profile.occupation}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
        {profile.bio ? <Text style={styles.bio} numberOfLines={expanded ? undefined : 3}>{profile.bio}</Text> : null}
        {interests.length > 0 ? (
          <View style={styles.interests}>
            {interests.map((interest) => <Text key={interest} style={styles.interest}>{interest}</Text>)}
          </View>
        ) : null}
      </View>
    </View>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    photo: {
      borderTopLeftRadius: ui.cardRadius,
      borderTopRightRadius: ui.cardRadius,
      backgroundColor: colors.frame,
      overflow: 'hidden',
      padding: 15,
      justifyContent: 'flex-end',
      alignItems: 'flex-start',
    },
    photoLabel: {
      color: colors.white,
      backgroundColor: 'rgba(32,27,48,0.76)',
      borderRadius: 12,
      paddingHorizontal: 10,
      paddingVertical: 4,
      marginBottom: 15,
      fontSize: 11,
      lineHeight: 16,
      fontWeight: '600',
    },
    details: {
      ...colors.cardShadow,
      marginTop: -20,
      backgroundColor: colors.surface,
      borderRadius: ui.cardRadius,
      paddingHorizontal: 19,
      paddingVertical: 18,
      gap: 12,
    },
    nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 9 },
    name: { color: colors.ink, fontSize: ui.headingSize, lineHeight: ui.headingLine, fontWeight: '800', flexShrink: 1 },
    age: {
      color: colors.accent,
      backgroundColor: colors.accentSoft,
      borderRadius: 8,
      paddingHorizontal: 8,
      paddingVertical: 2,
      fontSize: 12,
      fontWeight: '700',
      lineHeight: 19,
    },
    metaRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, rowGap: 8 },
    metaItem: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
    meta: { color: colors.ink, fontSize: 14, lineHeight: 20, flexShrink: 1 },
    bio: { color: colors.muted, fontSize: 14, lineHeight: 22 },
    interests: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    interest: {
      color: colors.muted,
      fontSize: 12,
      lineHeight: 17,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 10,
      backgroundColor: colors.subtle,
    },
  });
}
