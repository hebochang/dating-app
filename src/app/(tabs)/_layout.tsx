import { Tabs } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Icon, useColors } from '@/dating/design';

const tabs = [
  { name: 'index', title: '匹配', icon: 'match' },
  { name: 'activity', title: '互动', icon: 'activity' },
  { name: 'messages', title: '消息', icon: 'chat' },
  { name: 'profile', title: '我的', icon: 'profile' },
] as const;

export default function TabLayout() {
  const colors = useColors();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: [styles.bar, { backgroundColor: colors.surface, borderTopColor: colors.line }],
        tabBarLabelStyle: styles.label,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelPosition: 'below-icon',
      }}>
      {tabs.map(({ name, title, icon }) => (
        <Tabs.Screen key={name} name={name} options={{
          title,
          tabBarIcon: ({ color, focused }) => (
            <View style={[styles.tabIcon, focused && { backgroundColor: colors.accentSoft }]}>
              <Icon name={icon} color={color} />
            </View>
          ),
        }} />
      ))}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderTopWidth: 1,
    elevation: 0,
  },
  label: { fontSize: 12, fontWeight: '600' },
  tabIcon: { width: 36, height: 26, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
