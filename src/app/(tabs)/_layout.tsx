import { Tabs } from 'expo-router';
import { StyleSheet } from 'react-native';

import { Icon, useColors } from '@/dating/design';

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
      <Tabs.Screen name="index" options={{
        title: '匹配',
        tabBarIcon: ({ color }) => <Icon name="match" color={color} />,
      }} />
      <Tabs.Screen name="activity" options={{
        title: '互动',
        tabBarIcon: ({ color }) => <Icon name="activity" color={color} />,
      }} />
      <Tabs.Screen name="messages" options={{
        title: '消息',
        tabBarIcon: ({ color }) => <Icon name="chat" color={color} />,
      }} />
      <Tabs.Screen name="profile" options={{
        title: '我的',
        tabBarIcon: ({ color }) => <Icon name="profile" color={color} />,
      }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderTopWidth: 1,
    elevation: 0,
  },
  label: { fontSize: 12, fontWeight: '600' },
});
