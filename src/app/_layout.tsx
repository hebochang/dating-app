import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { AuthProvider, useAuth } from '@/auth/session';
import { PaletteProvider, palettes } from '@/dating/design';
import { DatingProvider, useDating } from '@/dating/state';

SplashScreen.preventAutoHideAsync().catch(() => {});

const splashHoldMs = 1600;

export default function RootLayout() {
  return <AuthProvider><SessionLayout /></AuthProvider>;
}

function SessionLayout() {
  const { ready, session } = useAuth();
  const [holdSplash, setHoldSplash] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setHoldSplash(false), splashHoldMs);
    return () => clearTimeout(timer);
  }, []);

  const userId = session?.userId ?? null;
  return (
    <DatingProvider key={userId ?? 'guest'} userId={userId}>
      <ThemedShell signedIn={Boolean(userId)} authReady={ready} holdSplash={holdSplash} />
    </DatingProvider>
  );
}

function ThemedShell({ signedIn, authReady, holdSplash }: {
  signedIn: boolean; authReady: boolean; holdSplash: boolean;
}) {
  const { profile, ready } = useDating();
  const colors = palettes[profile.gender === '男' ? '男' : '女'];
  const splash = holdSplash || !ready || !authReady;
  const navigationTheme = {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      primary: colors.accent,
      background: colors.background,
      card: colors.surface,
      text: colors.ink,
      border: colors.line,
      notification: colors.accent,
    },
  };

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    <PaletteProvider gender={profile.gender}>
      <ThemeProvider value={navigationTheme}>
        <StatusBar style={splash ? 'light' : 'dark'} />
        <View style={[styles.frame, { backgroundColor: colors.frame }]}>
          <View style={[styles.app, { backgroundColor: colors.background }]}>
            {authReady && (
              <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
                <Stack.Protected guard={signedIn}>
                  <Stack.Screen name="(tabs)" />
                  <Stack.Screen name="chat/[id]" />
                  <Stack.Screen name="likes/[direction]" />
                  <Stack.Screen name="person/[id]" />
                </Stack.Protected>
                <Stack.Protected guard={!signedIn}>
                  <Stack.Screen name="login" />
                </Stack.Protected>
              </Stack>
            )}
          </View>
          {splash ? (
            <View accessibilityLabel="99久久，一次相遇，久久相伴" style={[styles.splash, { backgroundColor: colors.accent }]}>
              <Text style={[styles.brand, { color: colors.white }]}>99久久</Text>
              <Text style={[styles.slogan, { color: colors.white }]}>一次相遇，久久相伴</Text>
            </View>
          ) : null}
        </View>
      </ThemeProvider>
    </PaletteProvider>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1, alignItems: 'center', position: 'relative' },
  app: {
    flex: 1,
    width: '100%',
    maxWidth: Platform.OS === 'web' ? 500 : undefined,
  },
  splash: {
    ...StyleSheet.absoluteFill,
    zIndex: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: { fontSize: 40, lineHeight: 48, fontWeight: '700', letterSpacing: 2 },
  slogan: { marginTop: 12, fontSize: 16, lineHeight: 24, fontWeight: '500', letterSpacing: 3 },
});
