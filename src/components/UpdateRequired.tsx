import React from 'react';
import { Linking, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Download } from 'lucide-react-native';
import { Button } from '@/components/ui';
import { colors } from '@/theme/colors';
import { useT } from '@/i18n';

/** Écran bloquant : la version installée est plus ancienne que la version minimale supportée par le serveur. */
export function UpdateRequired({ storeUrl }: { storeUrl: string | null }) {
  const t = useT();
  return (
    <SafeAreaView className="flex-1 bg-bg" edges={['top', 'bottom']}>
      <View className="flex-1 items-center justify-center px-8">
        <View className="w-20 h-20 rounded-3xl bg-primary-50 items-center justify-center mb-6">
          <Download color={colors.primary} size={34} />
        </View>
        <Text className="font-serif-bold text-2xl text-ink text-center mb-3">{t('Mise à jour requise')}</Text>
        <Text className="font-sans text-base text-muted text-center mb-8">
          {t('Cette version de VisioDoc n’est plus prise en charge. Mets l’application à jour pour continuer.')}
        </Text>
        {storeUrl ? <Button label={t('Mettre à jour')} onPress={() => Linking.openURL(storeUrl)} /> : null}
      </View>
    </SafeAreaView>
  );
}
