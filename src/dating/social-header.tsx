import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon, ui, useThemedStyles, type Palette } from './design';

export function SocialHeader({ title, subtitle, leading, onBack, backLabel = '返回' }: {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  onBack: () => void;
  backLabel?: string;
}) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={backLabel}
        onPress={onBack}
        style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
        <Icon name="back" size={22} />
      </Pressable>
      {leading}
      <View style={styles.text}>
        <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle} numberOfLines={1}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    header: {
      minHeight: ui.headerHeight,
      paddingHorizontal: ui.gutter,
      flexDirection: 'row',
      gap: 12,
      alignItems: 'center',
    },
    back: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
    },
    pressed: { opacity: 0.7 },
    text: { flex: 1, minWidth: 0 },
    title: { color: colors.ink, fontSize: ui.headingSize, lineHeight: ui.headingLine, fontWeight: '800' },
    subtitle: { color: colors.muted, fontSize: 13, lineHeight: 17 },
  });
}
