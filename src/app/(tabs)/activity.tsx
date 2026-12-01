import { Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Icon, useThemedStyles, type Palette } from '@/dating/design';

export default function ActivityScreen() {
  const styles = useThemedStyles(createStyles);

  return (
    <SafeAreaView edges={['top']} style={styles.screen}>
      <Text accessibilityRole="header" style={styles.title}>互动</Text>
      <View style={styles.empty}>
        <View style={styles.emptyIcon}>
          <Icon name="activity" size={25} />
        </View>
        <Text style={styles.emptyTitle}>内容待定</Text>
        <Text style={styles.emptyText}>这个页签先留着，具体玩法还没定。</Text>
      </View>
    </SafeAreaView>
  );
}

function createStyles(colors: Palette) {
  return {
    screen: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 24, paddingTop: 24 },
    title: { color: colors.ink, fontSize: 30, lineHeight: 38, fontWeight: '600' as const, marginBottom: 22 },
    empty: {
      ...colors.cardShadow,
      alignItems: 'center' as const,
      backgroundColor: colors.surface,
      borderColor: colors.line,
      borderRadius: 28,
      borderWidth: 1,
      gap: 9,
      paddingHorizontal: 20,
      paddingVertical: 34,
    },
    emptyIcon: {
      width: 52,
      height: 52,
      borderRadius: 26,
      backgroundColor: colors.accentSoft,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      marginBottom: 4,
    },
    emptyTitle: { color: colors.ink, fontSize: 18, fontWeight: '700' as const, textAlign: 'center' as const },
    emptyText: { color: colors.muted, fontSize: 14, lineHeight: 22, textAlign: 'center' as const },
  };
}
