import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccountError } from '@/auth/api';
import { useAccountGender } from '@/auth/gender';
import { useAuth } from '@/auth/session';
import type { Gender } from '@/dating/data';
import { Icon, SocialPageBackground, palettes, ui, useColors, useThemedStyles, type Palette } from '@/dating/design';

const choices: readonly Gender[] = ['男', '女'];

export default function GenderScreen() {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const { gender, loadError, reload, confirm } = useAccountGender();
  const { signOut } = useAuth();
  const [selected, setSelected] = useState<Gender | null>(null);
  const [action, setAction] = useState<'confirm' | 'signOut' | null>(null);
  const [actionError, setActionError] = useState('');
  const actionInFlight = useRef(false);

  async function apply(nextAction: 'confirm' | 'signOut') {
    if (actionInFlight.current || (nextAction === 'confirm' && (!selected || gender !== null))) return;
    actionInFlight.current = true;
    setActionError('');
    setAction(nextAction);
    try {
      if (nextAction === 'signOut') await signOut();
      else if (selected) await confirm(selected);
    } catch (error) {
      const fallback = nextAction === 'signOut' ? '退出登录失败，请重试。' : '保存失败，请重试。';
      setActionError(error instanceof AccountError ? error.message : fallback);
    } finally {
      setAction(null);
      actionInFlight.current = false;
    }
  }

  const saving = action === 'confirm';
  const showChoices = gender === null;
  const error = actionError || loadError;
  const canConfirm = showChoices && selected !== null && action === null;

  return (
    <SafeAreaView style={styles.screen}>
      <SocialPageBackground />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.title}>设置性别</Text>
          {showChoices ? (
            <>
              <Text style={styles.description}>请选择你的性别。确认后无法更改。</Text>
              <View accessibilityRole="radiogroup" accessibilityLabel="性别" style={styles.options}>
                {choices.map((choice) => {
                  const chosen = selected === choice;
                  const optionColors = palettes[choice];
                  return (
                    <Pressable
                      key={choice}
                      accessibilityRole="radio"
                      accessibilityLabel={choice}
                      accessibilityState={{ checked: chosen, disabled: action !== null }}
                      disabled={action !== null}
                      onPress={() => { setSelected(choice); setActionError(''); }}
                      style={({ pressed }) => [
                        styles.option,
                        chosen && { borderColor: optionColors.accent, backgroundColor: optionColors.accentSoft },
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={[styles.radio, chosen && { borderColor: optionColors.accent, backgroundColor: optionColors.accent }]}>
                        {chosen && <Icon name="check" size={12} color={colors.white} />}
                      </View>
                      <Text style={[styles.choice, chosen && { color: optionColors.accent }]}>{choice}</Text>
                    </Pressable>
                  );
                })}
              </View>
              {actionError ? <Text role="alert" accessibilityLiveRegion="polite" style={styles.error}>{actionError}</Text> : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="确认并继续"
                accessibilityState={{ disabled: !canConfirm, busy: saving }}
                disabled={!canConfirm}
                onPress={() => void apply('confirm')}
                style={({ pressed }) => [styles.primary, !canConfirm && !saving && styles.primaryDisabled, pressed && styles.pressed]}
              >
                {saving && <ActivityIndicator size="small" color={colors.white} />}
                <Text style={[styles.primaryLabel, !canConfirm && !saving && styles.disabledLabel]}>确认并继续</Text>
              </Pressable>
            </>
          ) : error ? (
            <>
              <Text role="alert" accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>
              <Pressable
                accessibilityRole="button"
                disabled={action !== null}
                onPress={() => { setActionError(''); reload(); }}
                style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
              >
                <Text style={styles.primaryLabel}>重试</Text>
              </Pressable>
            </>
          ) : (
            <ActivityIndicator color={colors.accent} accessibilityLabel="正在加载性别设置" style={styles.loader} />
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: action !== null, busy: action === 'signOut' }}
          disabled={action !== null}
          onPress={() => void apply('signOut')}
          style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}
        >
          <Text style={styles.secondaryLabel}>退出登录</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(colors: Palette) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: {
      flexGrow: 1,
      justifyContent: 'center',
      paddingHorizontal: ui.gutter,
      paddingTop: 24,
      paddingBottom: 42,
      gap: 14,
    },
    card: {
      ...colors.cardShadow,
      backgroundColor: colors.surface,
      borderRadius: ui.cardRadius,
      padding: 24,
      gap: 16,
    },
    title: { color: colors.ink, fontSize: ui.headingSize, lineHeight: ui.headingLine, fontWeight: '800' },
    description: { color: colors.muted, fontSize: 14, lineHeight: 22 },
    options: { flexDirection: 'row', gap: 12 },
    option: {
      flex: 1,
      minHeight: 90,
      borderWidth: 1,
      borderRadius: ui.controlRadius,
      borderColor: colors.line,
      backgroundColor: colors.subtle,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 14,
    },
    radio: {
      position: 'absolute',
      top: 10,
      right: 10,
      width: 18,
      height: 18,
      borderWidth: 1,
      borderColor: colors.muted,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
    },
    choice: { color: colors.ink, fontSize: 20, fontWeight: '800' },
    primary: {
      minHeight: 48,
      borderRadius: ui.controlRadius,
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
      flexDirection: 'row',
      gap: 8,
      paddingHorizontal: 14,
    },
    primaryDisabled: { backgroundColor: colors.subtle },
    primaryLabel: { color: colors.white, fontSize: 15, fontWeight: '700' },
    disabledLabel: { color: colors.muted },
    secondary: { alignSelf: 'center', minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
    secondaryLabel: { color: colors.muted, fontSize: 14, fontWeight: '600' },
    error: { color: colors.ink, fontSize: 14, lineHeight: 21 },
    loader: { alignSelf: 'flex-start', marginVertical: 8 },
    pressed: { opacity: 0.76 },
  });
}
