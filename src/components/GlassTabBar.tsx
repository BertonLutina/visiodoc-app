import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { colors } from '@/theme/colors';
import { shadows } from '@/theme/tones';
import { useT } from '@/i18n';

/** Barre d'onglets flottante (Android et web) : l'onglet actif est rempli de la couleur de l'espace. */
export function GlassTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  tint = colors.primary,
}: BottomTabBarProps & { tint?: string }) {
  const insets = useSafeAreaInsets();
  const t = useT();

  return (
    // Flotte au-dessus du contenu : les écrans d'onglet laissent la place (voir `useTabBarSpace`).
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 14, right: 14, bottom: (insets.bottom || 0) + 12 }}>
      <View style={[{ flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.97)', borderRadius: 32, padding: 7 }, shadows.float]}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const label = t((options.title ?? route.name) as string);
          const focused = state.index === index;
          const color = focused ? colors.white : colors.muted;

          const onPress = () => {
            const event = emitter.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!focused && !event.defaultPrevented) navigateToTab(route.key);
          };
          const onLongPress = () =>
            emitter.emit({ type: 'tabLongPress', target: route.key });

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              onLongPress={onLongPress}
              accessibilityRole="button"
              accessibilityState={focused ? { selected: true } : {}}
              accessibilityLabel={label}
              style={{ flex: 1, minHeight: 56, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? tint : 'transparent' }}
            >
              {options.tabBarIcon?.({ focused, color, size: 22 })}
              <Text numberOfLines={1} style={{ color, fontFamily: 'Mulish_700Bold', fontSize: 11.5, marginTop: 3 }}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
