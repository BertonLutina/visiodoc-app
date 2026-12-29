import React, { useMemo, useState } from 'react';
import { Keyboard, Pressable, Text, View } from 'react-native';
import { FormTextInput } from '@/components/KeyboardForm';
import { Check, Plus } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { FieldLabel, fieldBox } from '@/components/ui';
import { useTone } from '@/components/layout';
import { useT } from '@/i18n';

// Normalise : sans accents, minuscule, sans espaces superflus
const norm = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

type Props = {
  label?: string;
  value: string;
  onChangeText: (v: string) => void;
  options: string[];
  placeholder?: string;
  /** Nombre max de suggestions affichées */
  limit?: number;
};

export function Autocomplete({
  label,
  value,
  onChangeText,
  options,
  placeholder,
  limit = 8,
}: Props) {
  const [focused, setFocused] = useState(false);
  const t = useT();
  const c = useTone();

  const q = norm(value);
  const exactMatch = useMemo(() => options.some((o) => norm(o) === q), [options, q]);

  const suggestions = useMemo(() => {
    if (!q) return options.slice(0, limit);
    const starts = options.filter((o) => norm(o).startsWith(q));
    const contains = options.filter((o) => !norm(o).startsWith(q) && norm(o).includes(q));
    return [...starts, ...contains].slice(0, limit);
  }, [options, q, limit]);

  const choose = (s: string) => {
    onChangeText(s);
    setFocused(false);
    Keyboard.dismiss();
  };

  const showList = focused && (suggestions.length > 0 || (!!value && !exactMatch));

  return (
    <View className="mb-4">
      {label ? <FieldLabel>{label}</FieldLabel> : null}
      <FormTextInput
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setTimeout(() => setFocused(false), 150)}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        autoCorrect={false}
        className="px-4 py-3 text-base text-ink"
        style={[fieldBox, { borderColor: showList ? c.main : 'transparent', fontFamily: 'Mulish_500Medium' }]}
      />

      {showList ? (
        <View
          className="mt-2 bg-surface overflow-hidden"
          style={{ borderRadius: 20, borderWidth: 1, borderColor: colors.hairline }}
        >
          {/* Saisie libre si aucune correspondance exacte */}
          {!!value && !exactMatch ? (
            <Pressable
              onPress={() => choose(value)}
              className="flex-row items-center px-4 py-3 border-b border-line"
            >
              <Plus color={c.main} size={16} />
              <Text className="font-sans-semibold ml-2" style={{ color: c.main }} numberOfLines={1}>
                {t('Utiliser « {value} »', { value })}
              </Text>
            </Pressable>
          ) : null}

          {suggestions.map((s, i) => {
            const active = norm(s) === q;
            return (
              <Pressable
                key={s}
                onPress={() => choose(s)}
                className={`flex-row items-center px-4 py-3.5 ${i < suggestions.length - 1 ? 'border-b border-line' : ''}`}
              >
                <Text className="flex-1 font-sans-medium text-ink" numberOfLines={1}>
                  {s}
                </Text>
                {active ? <Check color={c.main} size={18} strokeWidth={3} /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
