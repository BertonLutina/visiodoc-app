import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { FormTextInput } from '@/components/KeyboardForm';
import { FieldLabel } from '@/components/ui';
import { useTone } from '@/components/layout';
import { colors } from '@/theme/colors';
import { shadows } from '@/theme/tones';

/**
 * Code à 6 chiffres : six cases dessinées sous un seul champ transparent, pour garder le collage
 * et la proposition automatique du code reçu par SMS.
 */
export function CodeField({ label, value, onChange, length = 6 }: { label: string; value: string; onChange: (v: string) => void; length?: number }) {
  const c = useTone();
  const [focused, setFocused] = useState(false);
  return (
    <View className="mb-5">
      <FieldLabel>{label}</FieldLabel>
      <View>
        <View className="flex-row" style={{ gap: 8 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {Array.from({ length }, (_, i) => {
            const active = focused && i === Math.min(value.length, length - 1);
            return (
              <View
                key={i}
                className="flex-1 items-center justify-center bg-surface"
                style={[{ height: 64, borderRadius: 20, borderWidth: 2, borderColor: active ? c.main : 'transparent' }, shadows.soft]}
              >
                <Text className="font-sans-extrabold text-ink" style={{ fontSize: 25 }}>{value[i] ?? ''}</Text>
              </View>
            );
          })}
        </View>
        <FormTextInput
          value={value}
          onChangeText={(v) => onChange(v.replace(/\D/g, ''))}
          keyboardType="number-pad"
          maxLength={length}
          autoFocus
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          accessibilityLabel={label}
          caretHidden
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          selectionColor={colors.white}
          style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, color: 'transparent', opacity: 0.02, fontSize: 25 }}
        />
      </View>
    </View>
  );
}
