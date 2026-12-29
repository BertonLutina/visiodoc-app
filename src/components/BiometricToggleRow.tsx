import React, { useState } from 'react';
import { Switch } from 'react-native';
import { Fingerprint, ScanFace } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { ListGroup, ListRow, SectionHeader } from '@/components/layout';
import { useAuth } from '@/contexts/AuthContext';
import { useT } from '@/i18n';

/** Section « Sécurité » : active / désactive le déverrouillage biométrique. */
export function BiometricToggleRow({ tone = 'primary' }: { tone?: 'primary' | 'accent' }) {
  const { biometricAvailable, biometricLabel, biometricEnabled, setBiometricEnabled } = useAuth();
  const [busy, setBusy] = useState(false);
  const t = useT();

  if (!biometricAvailable) return null;

  const Icon = biometricLabel === 'Face ID' ? ScanFace : Fingerprint;
  const tint = tone === 'accent' ? colors.accent : colors.primary;

  const onChange = async (next: boolean) => {
    setBusy(true);
    try {
      await setBiometricEnabled(next);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SectionHeader title={t('Sécurité')} />
      <ListGroup>
        <ListRow
          icon={Icon}
          title={t('Déverrouillage par {method}', { method: biometricLabel })}
          sub={t("Demandé à chaque ouverture de l'app")}
          right={
            <Switch value={biometricEnabled} onValueChange={onChange} disabled={busy} trackColor={{ true: tint, false: '#CFD8D4' }} thumbColor={colors.white} />
          }
        />
      </ListGroup>
    </>
  );
}
