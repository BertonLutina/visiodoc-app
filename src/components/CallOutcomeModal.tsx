import React, { useEffect, useState } from 'react';
import { Alert, Modal, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { Button } from '@/components/ui';
import { BigTitle, ToneProvider } from '@/components/layout';
import { noShowAvailableAt, noShowButtonState } from '@/utils/noShowAvailableAt';
import { showAbsentChoice } from '@/utils/nextConsultation';
import { useT } from '@/i18n';

type Props = {
  visible: boolean;
  scheduledAt: string | null;
  startedAt: string | null;
  /** Crochet : non nul = le patient a rejoint (donnée pas encore fournie par le backend, passer null). */
  patientJoinedAt?: string | null;
  onEnd: () => void;
  onAbsent: () => void;
  onLater: () => void;
};

const REFRESH_MS = 20_000;

/** Choix du prestataire en quittant l'appel. « Le patient est absent » est grisé tant que l'attente minimale court. */
export function CallOutcomeModal({ visible, scheduledAt, startedAt, patientJoinedAt = null, onEnd, onAbsent, onLater }: Props) {
  const t = useT();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!visible) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), REFRESH_MS);
    return () => clearInterval(id);
  }, [visible]);

  const state = noShowButtonState({ availableAt: noShowAvailableAt(scheduledAt, startedAt), now, patientJoinedAt });
  const showAbsent = showAbsentChoice(patientJoinedAt);
  const hint = state.enabled
    ? null
    : state.reason === 'joined'
      ? t('Le patient a rejoint la consultation')
      : t('Disponible dans {n} min', { n: state.minutes });

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => {}}>
      <ToneProvider tone="provider">
        <View className="flex-1 justify-end" style={{ backgroundColor: 'rgba(11,42,34,0.62)' }}>
          <View style={{ backgroundColor: '#F8FBFA', borderTopLeftRadius: 36, borderTopRightRadius: 36, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 36 }}>
            <View className="self-center rounded-full mb-5" style={{ width: 44, height: 5, backgroundColor: '#CFD8D4' }} />
            <BigTitle center bold={t("Fin de l'appel")} sub={t('Que veux-tu faire de cette consultation ?')} size={28} className="mb-6" />

            <Button
              label={t('Terminer la consultation')}
              icon={Check}
              onPress={() =>
                Alert.alert(t('Terminer la consultation ?'), t('Tu confirmes la fin de la consultation ?'), [
                  { text: t('Non'), style: 'cancel' },
                  { text: t('Oui'), onPress: onEnd },
                ])
              }
            />

            {showAbsent ? (
              <>
                <Button label={t('Le patient est absent')} variant="outline" className="mt-3" disabled={!state.enabled} onPress={state.enabled ? onAbsent : undefined} />
                {hint ? <Text className="font-sans-semibold text-xs text-muted text-center mt-2">{hint}</Text> : null}
              </>
            ) : null}

            <Button label={t('Revenir plus tard')} variant="ghost" className="mt-2" onPress={onLater} />
          </View>
        </View>
      </ToneProvider>
    </Modal>
  );
}
