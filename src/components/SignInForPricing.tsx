import React from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Lock } from 'lucide-react-native';
import { Button } from '@/components/ui';
import { IconTile, Panel } from '@/components/layout';
import { useT } from '@/i18n';

/**
 * Remplace tarif + créneaux quand `shouldHideCommercialInfo` est vrai.
 * Le bouton vers la connexion n'a de sens que pour un visiteur ; un utilisateur connecté dont le
 * tarif est `null` voit seulement le message.
 */
export function SignInForPricing({ signedIn, className = '' }: { signedIn: boolean; className?: string }) {
  const t = useT();
  return (
    <Panel className={className}>
      <View className="flex-row items-center">
        <IconTile icon={Lock} />
        <Text className="flex-1 font-sans-bold text-ink ml-3" style={{ fontSize: 15, lineHeight: 21 }}>
          {t('Connecte-toi pour voir le tarif et les disponibilités')}
        </Text>
      </View>
      {!signedIn && <Button label={t('Se connecter')} variant="outline" small className="mt-3.5" onPress={() => router.push('/(auth)/login')} />}
    </Panel>
  );
}
