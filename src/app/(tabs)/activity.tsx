import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon, SocialPageBackground, ui, useColors, useThemedStyles, type Palette } from '@/dating/design';

export default function ActivityScreen() {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <SocialPageBackground />
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>互动</Text>
      </View>
      <View style={styles.empty}>
        <View style={styles.emptyIcon}>
          <Icon name="activity" size={26} color={colors.accent} />
        </View>
        <Text style={styles.emptyTitle}>暂无互动内容</Text>
      </View>
    </SafeAreaView>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    header: { minHeight: ui.headerHeight, paddingHorizontal: ui.gutter, justifyContent: 'center' },
    title: { color: colors.ink, fontSize: ui.headingSize, lineHeight: ui.headingLine, fontWeight: '800' },
    empty: {
      ...colors.cardShadow,
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: ui.cardRadius,
      marginHorizontal: ui.gutter,
      marginTop: 6,
      paddingHorizontal: 20,
      paddingVertical: 34,
      gap: 12,
    },
    emptyIcon: {
      width: 52,
      height: 52,
      borderRadius: ui.controlRadius,
      backgroundColor: colors.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyTitle: { color: colors.ink, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  });
}
