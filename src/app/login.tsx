import { type ComponentRef, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/auth/session';
import { SocialPageBackground, ui, useColors, useThemedStyles, type Palette } from '@/dating/design';

function passwordByteLength(password: string) {
  let bytes = 0;
  for (const char of password) {
    const point = char.codePointAt(0)!;
    if (point <= 0x7f) bytes += 1;
    else if (point <= 0x7ff) bytes += 2;
    else if (point <= 0xffff) bytes += 3;
    else bytes += 4;
  }
  return bytes;
}

export default function LoginScreen() {
  const colors = useColors();
  const styles = useThemedStyles(createStyles);
  const { authenticate } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);
  const passwordInput = useRef<ComponentRef<typeof TextInput>>(null);
  const registering = mode === 'register';
  const actionLabel = registering ? '注册并登录' : '登录';

  async function submit() {
    if (inFlight.current) return;
    const account = username.trim();
    if (!/^[a-zA-Z0-9_]{3,32}$/.test(account)) {
      setError('用户名需为 3–32 个英文字母、数字或下划线。');
      return;
    }
    const bytes = passwordByteLength(password);
    if (bytes < 8 || bytes > 72) {
      setError('密码需为 8–72 个 UTF-8 字节，一个汉字通常占 3 个字节。');
      return;
    }
    inFlight.current = true;
    setSubmitting(true);
    setError('');
    try {
      await authenticate(mode, account, password);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '请求失败，请稍后重试。');
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  function switchMode() {
    if (inFlight.current) return;
    setMode(registering ? 'login' : 'register');
    setPassword('');
    setVisible(false);
    setError('');
  }

  return (
    <SafeAreaView style={styles.screen}>
      <SocialPageBackground />
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.brand}>
            <Text style={styles.brandName}>99久久</Text>
          </View>
          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.title}>{registering ? '注册账号' : '账号登录'}</Text>
            <View style={styles.field}>
              <Text style={styles.label}>用户名</Text>
              <TextInput
                accessibilityLabel="用户名"
                autoCapitalize="none"
                autoComplete="username"
                autoCorrect={false}
                editable={!submitting}
                onChangeText={(value) => { setUsername(value); setError(''); }}
                onSubmitEditing={() => passwordInput.current?.focus()}
                placeholder={registering ? '3–32 个字母、数字或下划线' : '输入用户名'}
                placeholderTextColor={colors.muted}
                returnKeyType="next"
                selectionColor={colors.accent}
                style={styles.input}
                value={username}
              />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>密码</Text>
              <View style={styles.passwordShell}>
                <TextInput
                  ref={passwordInput}
                  accessibilityLabel="密码"
                  autoCapitalize="none"
                  autoComplete={registering ? 'new-password' : 'current-password'}
                  autoCorrect={false}
                  editable={!submitting}
                  onChangeText={(value) => { setPassword(value); setError(''); }}
                  onSubmitEditing={submit}
                  placeholder={registering ? '设置密码（8–72 字节）' : '输入密码'}
                  placeholderTextColor={colors.muted}
                  returnKeyType="done"
                  secureTextEntry={!visible}
                  selectionColor={colors.accent}
                  style={[styles.input, styles.passwordInput]}
                  value={password}
                />
                <Pressable
                  accessibilityLabel={visible ? '隐藏密码' : '显示密码'}
                  accessibilityRole="button"
                  onPress={() => setVisible(!visible)}
                  style={styles.visibility}>
                  <Text style={styles.secondaryText}>{visible ? '隐藏' : '显示'}</Text>
                </Pressable>
              </View>
            </View>
            {error ? <Text accessibilityLiveRegion="polite" role="alert" style={styles.error}>{error}</Text> : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={actionLabel}
              accessibilityState={{ disabled: submitting, busy: submitting }}
              disabled={submitting}
              onPress={submit}
              style={({ pressed }) => [styles.submit, (pressed || submitting) && styles.pressed]}>
              {submitting && <ActivityIndicator size="small" color={colors.white} />}
              <Text style={styles.submitText}>{actionLabel}</Text>
            </Pressable>
          </View>
          <Pressable
            accessibilityLabel={registering ? '去登录' : '去注册'}
            accessibilityRole="button"
            disabled={submitting}
            onPress={switchMode}
            style={({ pressed }) => [styles.switch, pressed && styles.pressed]}>
            <Text style={styles.switchText}>{registering ? '已有账号？' : '还没有账号？'}</Text>
            <Text style={styles.secondaryText}>{registering ? '去登录' : '去注册'}</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors: Palette) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: ui.gutter, paddingVertical: 32 },
  brand: { marginHorizontal: 4, marginBottom: 22 },
  brandName: { fontSize: 32, letterSpacing: -1, fontWeight: '800', color: colors.accent },
  card: {
    ...colors.cardShadow, padding: 24, gap: 20,
    borderRadius: ui.cardRadius, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface,
  },
  title: { fontSize: ui.headingSize, lineHeight: ui.headingLine, fontWeight: '700', color: colors.ink, marginBottom: 2 },
  field: { gap: 8 },
  label: { fontSize: 14, fontWeight: '600', color: colors.ink },
  input: {
    minHeight: 50, paddingVertical: 12, paddingHorizontal: 14, color: colors.ink,
    fontSize: 16, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.background,
  },
  passwordShell: { position: 'relative', justifyContent: 'center' },
  passwordInput: { paddingRight: 65 },
  visibility: { position: 'absolute', right: 4, minHeight: 44, paddingHorizontal: 10, justifyContent: 'center' },
  error: { color: colors.accent, fontSize: 14, lineHeight: 20 },
  submit: {
    minHeight: 50, borderRadius: 14, backgroundColor: colors.accent, padding: 12,
    justifyContent: 'center', alignItems: 'center', flexDirection: 'row', gap: 8,
  },
  submitText: { color: colors.white, fontSize: 16, fontWeight: '700' },
  pressed: { opacity: 0.72 },
  switch: { marginTop: 12, minHeight: 44, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' },
  switchText: { fontSize: 14, color: colors.muted },
  secondaryText: { fontSize: 14, fontWeight: '600', color: colors.accent },
});
