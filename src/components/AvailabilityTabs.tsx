import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useT } from '@/i18n';
import { shadows } from '@/theme/tones';

const TABS = [
  { key: 'weekly', label: 'Hebdomadaire', href: '/provider/availability' },
  { key: 'overrides', label: 'Exceptions & Congés', href: '/provider/availability-overrides' },
  { key: 'settings', label: 'Réglages', href: '/provider/scheduling-settings' },
] as const;

export function AvailabilityTabs({ active }: { active: (typeof TABS)[number]['key'] }) {
  const translate = useT();
  return (
    <View className="flex-row bg-surface mb-5"
      style={[{ borderRadius: 999, padding: 5 }, shadows.card]}>
      {TABS.map((t) => {
        const on = t.key === active;
        return (
          <Pressable
            key={t.key}
            onPress={() => {
              if (!on) router.replace(t.href as any);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            className={`items-center justify-center rounded-full px-2 ${on ? 'bg-accent' : ''}`}
            style={{ minHeight: 44, flexGrow: 1, flexShrink: 1 }}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              className={`font-sans-bold text-xs ${on ? 'text-white' : 'text-muted'}`}
            >
              {translate(t.label)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
