import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Baby } from 'lucide-react-native';
import { AddChildForm } from '@/components/AddChildForm';
import { Ring, Screen, TopBar } from '@/components/layout';
import { colors } from '@/theme/colors';
import { useT } from '@/i18n';

export default function AddChild() {
  const t = useT();
  return (
    <Screen form header={<TopBar title={t('Ajouter un enfant')} />}>
      <View className="items-center mb-5">
        <Ring value={100} size={104}>
          <Baby color={colors.primary} size={42} />
        </Ring>
      </View>
      <AddChildForm onAdded={() => router.back()} onCancel={() => router.back()} />
    </Screen>
  );
}
