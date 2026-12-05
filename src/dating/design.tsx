import { Image } from 'expo-image';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View, type ColorValue, type ViewStyle } from 'react-native';

import type { Gender } from './data';

export type Palette = {
  background: string;
  surface: string;
  ink: string;
  muted: string;
  line: string;
  accent: string;
  accentSoft: string;
  subtle: string;
  white: string;
  frame: string;
  wash: string;
  cardShadow: ViewStyle;
};

export const ui = { gutter: 16, cardRadius: 18, headingSize: 26, headingLine: 34, headerHeight: 64, controlRadius: 14 } as const;

function shadow(rgb: string): ViewStyle {
  return Platform.OS === 'web'
    ? { boxShadow: `0 12px 32px rgba(${rgb}, 0.08)` }
    : {
        shadowColor: `rgb(${rgb})`,
        shadowOpacity: 0.1,
        shadowRadius: 16,
        shadowOffset: { width: 0, height: 8 },
        elevation: 2,
      };
}

export const palettes: Record<Gender, Palette> = {
  女: {
    background: '#FBF5F6',
    surface: '#FFFFFF',
    ink: '#3C2A31',
    muted: '#7A5C66',
    line: '#F1E1E5',
    accent: '#B8526B',
    accentSoft: '#F8E7EB',
    subtle: '#F7EEEF',
    white: '#FFFFFF',
    frame: '#F3DDE2',
    wash: '#F8DBE5',
    cardShadow: shadow('154, 78, 98'),
  },
  男: {
    background: '#F5F8FC',
    surface: '#FFFFFF',
    ink: '#1A2B3C',
    muted: '#5C6E82',
    line: '#E2EAF2',
    accent: '#1F5FB8',
    accentSoft: '#E6F0FA',
    subtle: '#EEF3F8',
    white: '#FFFFFF',
    frame: '#D7E4F2',
    wash: '#D7E7FA',
    cardShadow: shadow('31, 95, 184'),
  },
};

export const guestColors: Palette = {
  background: '#F7F7FA',
  surface: '#FFFFFF',
  ink: '#28243D',
  muted: '#6E6A80',
  line: '#EBE9F1',
  accent: '#705ACF',
  accentSoft: '#EEEBFC',
  subtle: '#F5F3FA',
  white: '#FFFFFF',
  frame: '#EFEDF5',
  wash: '#DFE3FC',
  cardShadow: shadow('71, 57, 96'),
};

const PaletteContext = createContext(guestColors);
const styleCache = new WeakMap<Palette, Map<(colors: Palette) => unknown, unknown>>();

export function PaletteProvider({ colors, children }: { colors: Palette; children: ReactNode }) {
  return <PaletteContext.Provider value={colors}>{children}</PaletteContext.Provider>;
}

export function SocialPageBackground() {
  const colors = useColors();
  return <View pointerEvents="none" aria-hidden style={[styles.pageWash, {
    backgroundImage: `linear-gradient(171deg, ${colors.wash} 0%, ${colors.background} 94%)`,
  }]} />;
}

export function useColors() {
  return useContext(PaletteContext);
}

export function useThemedStyles<T>(factory: (colors: Palette) => T): T {
  const colors = useColors();
  return useMemo(() => {
    let bucket = styleCache.get(colors);
    if (!bucket) {
      bucket = new Map();
      styleCache.set(colors, bucket);
    }
    const cached = bucket.get(factory);
    if (cached) return cached as T;
    const styles = factory(colors);
    bucket.set(factory, styles);
    return styles;
  }, [colors, factory]);
}

const symbols = {
  discover: { ios: 'safari', android: 'explore', web: 'explore' },
  match: { ios: 'heart.text.square', android: 'favorite_border', web: 'favorite_border' },
  profile: { ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' },
  heart: { ios: 'heart.fill', android: 'favorite', web: 'favorite' },
  skip: { ios: 'xmark', android: 'close', web: 'close' },
  pin: { ios: 'location', android: 'location_on', web: 'location_on' },
  back: { ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' },
  chevron: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  send: { ios: 'arrow.up', android: 'arrow_upward', web: 'arrow_upward' },
  edit: { ios: 'pencil', android: 'edit', web: 'edit' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  chat: { ios: 'bubble.left', android: 'chat_bubble_outline', web: 'chat_bubble_outline' },
  activity: { ios: 'person.2', android: 'diversity_3', web: 'diversity_3' },
  refresh: { ios: 'arrow.clockwise', android: 'refresh', web: 'refresh' },
  briefcase: { ios: 'briefcase', android: 'work_outline', web: 'work_outline' },
} satisfies Record<string, SymbolViewProps['name']>;

export function Icon({ name, color, size = 22 }: {
  name: keyof typeof symbols;
  color?: ColorValue;
  size?: number;
}) {
  const colors = useColors();
  return <SymbolView name={symbols[name]} tintColor={color ?? colors.ink} size={size} weight="medium" />;
}

export function Avatar({ person, size = 52 }: {
  person: { name: string; photo?: number };
  size?: number;
}) {
  const colors = useColors();
  const dimensions = { width: size, height: size, borderRadius: size / 2 };

  if (person.photo) {
    return <Image source={person.photo} contentFit="cover" style={[styles.avatar, dimensions]} />;
  }

  return (
    <View style={[styles.avatar, dimensions, { backgroundColor: colors.accentSoft }]}>
      <Text style={[styles.initial, { fontSize: size * 0.36, color: colors.accent }]}>{Array.from(person.name)[0]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pageWash: {
    position: 'absolute', top: 0, left: 0, right: 0, height: 260,
  },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  initial: { fontWeight: '600' },
});
