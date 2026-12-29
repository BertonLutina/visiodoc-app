import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { genderLabel, type Gender } from '@/services/registration';
import { useT } from '@/i18n';
import { FieldLabel } from '@/components/ui';
import { useTone } from '@/components/layout';
import { shadows } from '@/theme/tones';

type Props = {
  value: Gender | null;
  onChange: (v: Gender) => void;
};

/** Sélecteur à deux choix (Masculin / Féminin → 'male' / 'female'). Aucun choix par défaut. */
export function GenderField({ value, onChange }: Props) {
  const t = useT();
  const c = useTone();
  const options: { value: Gender; label: string }[] = [
    { value: 'male', label: genderLabel('male') },
    { value: 'female', label: genderLabel('female') },
  ];
  return (
    <View className="mb-4">
      <FieldLabel>{t('Genre')}</FieldLabel>
      <View className="flex-row gap-3">
        {options.map((o) => {
          const selected = value === o.value;
          return (
            <Pressable
              key={o.value}
              onPress={() => onChange(o.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              className="flex-1 items-center justify-center"
              style={[{ minHeight: 52, borderRadius: 999, backgroundColor: selected ? c.main : '#FFFFFF' }, selected ? null : shadows.soft]}
            >
              <Text className={`font-sans-bold text-base ${selected ? 'text-white' : 'text-ink'}`}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
