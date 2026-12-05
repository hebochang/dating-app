import { StyleSheet, Text, View } from 'react-native';

import type { PublicProfile } from './api';
import { Avatar, Icon, useColors, useThemedStyles, type Palette } from './design';

export function PublicProfileCard({ profile, photoHeight, expanded = false }: {
  profile: PublicProfile;
  photoHeight: number;
  expanded?: boolean;
}) {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const name = profile.displayName || '用户';
  const location = [profile.city, profile.occupation].filter(Boolean).join(' · ');
  const interests = [...new Set(profile.interests)];

  return (
    <View style={styles.cardWrap}>
      <View style={styles.card}>
        <View style={[styles.photo, { height: photoHeight }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <Avatar person={{ name }} size={104} />
        </View>
        <View style={styles.details}>
          <View style={styles.nameRow}>
            <Text accessibilityRole="header" style={styles.name}>{name}</Text>
            {profile.age ? <Text style={styles.age}>{profile.age} 岁</Text> : null}
          </View>
          {location ? (
            <View style={styles.location}>
              <Icon name="pin" size={16} color={colors.muted} />
              <Text style={styles.meta}>{location}</Text>
            </View>
          ) : null}
          {profile.bio ? <Text style={styles.bio} numberOfLines={expanded ? undefined : 3}>{profile.bio}</Text> : null}
          {interests.length ? (
            <View style={styles.interests}>
              {interests.map((interest) => <Text key={interest} style={styles.interest}>{interest}</Text>)}
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    cardWrap: { ...colors.cardShadow, borderRadius: 28 },
    card: { backgroundColor: colors.surface, borderRadius: 28, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
    photo: { width: '100%', backgroundColor: colors.subtle, alignItems: 'center', justifyContent: 'center' },
    details: { padding: 16 },
    nameRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
    name: { color: colors.ink, fontSize: 24, fontWeight: '600', lineHeight: 32, flexShrink: 1 },
    age: { color: colors.muted, fontSize: 14 },
    location: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
    meta: { color: colors.muted, fontSize: 13, lineHeight: 20, flexShrink: 1 },
    bio: { color: colors.ink, fontSize: 14, lineHeight: 22, marginTop: 10 },
    interests: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
    interest: { color: colors.accent, fontSize: 12, lineHeight: 17, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, backgroundColor: colors.accentSoft },
  });
}
