import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Plus, Trash2, type LucideIcon } from 'lucide-react-native';
import { useTone } from '@/components/layout';
import { colors } from '@/theme/colors';

/** Case à toucher pour choisir une heure ou une date. */
export function PickBox({ label, value, icon: Icon, active = false, onPress }: { label?: string; value: string; icon?: LucideIcon; active?: boolean; onPress: () => void }) {
  const c = useTone();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label ? `${label} ${value}` : value}
      accessibilityState={{ selected: active }}
      className="flex-1 justify-center"
      style={{ minHeight: label ? 64 : 50, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: c.soft, borderWidth: 1.5, borderColor: active ? c.main : 'transparent' }}
    >
      {label ? <Text className="font-sans-semibold text-muted mb-0.5" style={{ fontSize: 12.5 }}>{label}</Text> : null}
      <View className={`flex-row items-center ${label ? '' : 'justify-center'}`}>
        {Icon ? <Icon color={c.main} size={16} /> : null}
        <Text className="font-sans-extrabold text-ink" style={{ fontSize: 15, marginLeft: Icon ? 8 : 0, flexShrink: 1 }}>{value}</Text>
      </View>
    </Pressable>
  );
}

/** Lien « + Ajouter… » d'une carte. */
export function AddLink({ label, onPress }: { label: string; onPress: () => void }) {
  const c = useTone();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" className="flex-row items-center self-start" style={{ minHeight: 44 }}>
      <Plus color={c.main} size={18} />
      <Text className="font-sans-bold ml-1.5" style={{ color: c.main, fontSize: 14.5 }}>{label}</Text>
    </Pressable>
  );
}

export function TrashButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={4} accessibilityRole="button" accessibilityLabel={label} className="items-center justify-center ml-1" style={{ width: 44, height: 44 }}>
      <Trash2 color="#C22020" size={20} />
    </Pressable>
  );
}
