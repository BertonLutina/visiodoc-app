import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { Fingerprint, ScanFace } from 'lucide-react-native';
import { Button } from '@/components/ui';
import { colors } from '@/theme/colors';
import { BigTitle, Ring, Screen } from '@/components/layout';
import { BrandLogo } from '@/components/BrandLogo';
import { useAuth } from '@/contexts/AuthContext';
import { authErrorMessage } from '@/utils/authError';
import { useT } from '@/i18n';

/** Écran affiché au lancement tant que la biométrie n'a pas été validée. */
export function BiometricLock() {
  const { lockedFirstName, unlock, logout, biometricLabel } = useAuth();
  const [busy, setBusy] = useState(false);
  const autoTried = useRef(false);
  const t = useT();
  const Icon = biometricLabel === 'Face ID' ? ScanFace : Fingerprint;

  const tryUnlock = useCallback(async () => {
    setBusy(true);
    try {
      await unlock();
    } catch (e) {
      Alert.alert(t('Connexion impossible'), authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }, [unlock, t]);

  // Demande automatique une seule fois à l'ouverture.
  useEffect(() => {
    if (autoTried.current) return;
    autoTried.current = true;
    tryUnlock();
  }, [tryUnlock]);

  return (
    <Screen
      header={<BrandLogo size={36} withWordmark />}
      contentStyle={{ justifyContent: 'center' }}
      footer={
        <>
          <Button label={t('Déverrouiller avec {method}', { method: biometricLabel })} onPress={tryUnlock} loading={busy} />
          <Button label={t('Se déconnecter')} variant="ghost" onPress={logout} />
        </>
      }
    >
      <View className="items-center mb-7">
        <Ring value={72} size={170} stroke={11}>
          <Icon color={colors.primary} size={62} />
        </Ring>
      </View>
      <BigTitle
        center
        text={lockedFirstName ? t('Bonjour {name}', { name: lockedFirstName }) : t('Bon retour')}
        sub={t('Déverrouillez VisioDoc pour accéder à votre espace.')}
      />
    </Screen>
  );
}
