import React from 'react';
import { Linking, View } from 'react-native';
import { Download } from 'lucide-react-native';
import { Button } from '@/components/ui';
import { colors } from '@/theme/colors';
import { BigTitle, Ring, Screen } from '@/components/layout';
import { useT } from '@/i18n';

/** Écran bloquant : la version installée est plus ancienne que la version minimale supportée par le serveur. */
export function UpdateRequired({ storeUrl }: { storeUrl: string | null }) {
  const t = useT();
  return (
    <Screen contentStyle={{ justifyContent: 'center' }}>
      <View className="items-center mb-7">
        <Ring value={72} size={150} stroke={10}>
          <Download color={colors.primary} size={50} />
        </Ring>
      </View>
      <BigTitle
        center
        text={t('Mise à jour requise')}
        lightWords={3}
        sub={t('Cette version de VisioDoc n’est plus prise en charge. Mets l’application à jour pour continuer.')}
        className="mb-7"
      />
      {storeUrl ? <Button label={t('Mettre à jour')} arrow onPress={() => Linking.openURL(storeUrl)} /> : null}
    </Screen>
  );
}
