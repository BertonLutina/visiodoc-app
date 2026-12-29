import React from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Phone } from 'lucide-react-native';
import { Button } from '@/components/ui';
import { IconTile, Panel } from '@/components/layout';
import { useAuth } from '@/contexts/AuthContext';
import { useT } from '@/i18n';

/** Vrai si le profil n'a pas de numéro : on invite (sans jamais bloquer) à en ajouter un. */
export const needsPhoneInvite = (user: { phone?: string | null } | null | undefined): boolean =>
  !!user && !(user.phone ?? '').trim();

/**
 * Invitation NON bloquante (le téléphone est facultatif) : affichée dans le profil seulement quand
 * le compte n'a pas de numéro, avec un bouton vers l'édition du profil.
 */
export function PhoneInvite() {
  const t = useT();
  const { user } = useAuth();
  if (!needsPhoneInvite(user)) return null;
  return (
    <View testID="phone-invite" className="mb-4">
      <Panel>
        <View className="flex-row items-center">
          <IconTile icon={Phone} />
          <Text className="flex-1 font-sans-medium text-ink ml-3" style={{ fontSize: 14, lineHeight: 20 }}>
            {t('Ajoute ton numéro pour recevoir les rappels par SMS ou WhatsApp.')}
          </Text>
        </View>
        <Button testID="phone-invite-button" label={t('Ajouter mon numéro')} variant="soft" small className="mt-3" onPress={() => router.push('/profile-edit')} />
      </Panel>
    </View>
  );
}
