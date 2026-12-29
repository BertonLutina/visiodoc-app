import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTone } from '@/components/layout';
import { colors } from '@/theme/colors';

/** free : libre ; on : choisi ; off : indisponible ; blocked : retiré par le praticien (encore touchable). */
export type SlotState = 'free' | 'on' | 'off' | 'blocked';

export function SlotGrid({ slots, onPress }: { slots: { key: string; label: string; state: SlotState }[]; onPress: (key: string) => void }) {
  const c = useTone();
  return (
    <View className="flex-row flex-wrap" style={{ margin: -4 }}>
      {slots.map((s) => {
        const muted = s.state === 'off' || s.state === 'blocked';
        const on = s.state === 'on';
        return (
          <View key={s.key} style={{ width: '25%', padding: 4 }}>
            <Pressable
              disabled={s.state === 'off'}
              onPress={() => onPress(s.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: on, disabled: s.state === 'off' }}
              className="items-center justify-center rounded-full"
              style={{ minHeight: 46, backgroundColor: on ? c.main : muted ? '#EDF1EF' : colors.white, borderWidth: 1.5, borderColor: on ? c.main : muted ? '#EDF1EF' : c.outline }}
            >
              <Text className="font-sans-bold" style={{ fontSize: 14.5, color: on ? colors.white : muted ? '#75827D' : c.main, textDecorationLine: muted ? 'line-through' : 'none' }}>
                {s.label}
              </Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}
