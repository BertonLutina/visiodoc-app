import React, { useEffect, useState } from 'react';
import { Alert, Text } from 'react-native';
import { Button, ErrorNote } from '@/components/ui';
import { Chips, Panel, Screen, TopBar } from '@/components/layout';
import { AvailabilityTabs } from '@/components/AvailabilityTabs';
import { useAuth } from '@/contexts/AuthContext';
import { currentProvider } from '@/data/mockProvider';
import { getSchedulingSettings, saveSchedulingSettings } from '@/services/providerApi';
import { DEFAULT_SETTINGS, type SchedulingSettings } from '@/services/availabilityEngine';
import { useT } from '@/i18n';

type FieldDef = {
  key: keyof SchedulingSettings;
  label: string;
  hint: string;
  options: number[];
  unit: string;
};

const FIELDS: FieldDef[] = [
  { key: 'appointmentDurationMinutes', label: "Durée d'un rendez-vous", hint: 'Temps réservé pour chaque consultation.', options: [15, 20, 30, 45, 60], unit: 'min' },
  {
    key: 'slotIntervalMinutes',
    label: 'Intervalle entre créneaux',
    hint: '0 min enchaîne les créneaux sans écart. Les autres valeurs espacent le début de chaque créneau.',
    options: [0, 5, 10, 15, 20, 30, 45, 50, 60],
    unit: 'min',
  },
];

export default function SchedulingSettingsScreen() {
  const t = useT();
  const { user } = useAuth();
  const uid = user?.id ?? currentProvider.id;

  const [settings, setSettings] = useState<SchedulingSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    getSchedulingSettings(uid)
      .then((s) => active && setSettings(s))
      .catch((e: any) => active && setLoadError(e?.message ?? t('Impossible de charger les réglages.')))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [uid, retryNonce]);

  const onSave = async () => {
    setSaving(true);
    try {
      await saveSchedulingSettings(uid, {
        ...settings,
        bufferBeforeMinutes: 0,
        bufferAfterMinutes: 0,
        minimumNoticeMinutes: 0,
      });
      Alert.alert(t('Réglages enregistrés'));
    } catch (e: any) {
      Alert.alert(t('Erreur'), e?.message ?? t("Impossible d'enregistrer les réglages."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      tone="provider"
      header={<TopBar title={t('Réglages de réservation')} />}
      footer={!loading && !loadError ? <Button label={t('Enregistrer les réglages')} arrow loading={saving} onPress={onSave} /> : undefined}
    >
      <AvailabilityTabs active="settings" />

      {loading ? (
        <Text className="font-sans text-muted text-center mt-6">{t('Chargement…')}</Text>
      ) : loadError ? (
        <>
          <ErrorNote>{loadError}</ErrorNote>
          <Button label={t('Réessayer')} variant="outline" onPress={() => setRetryNonce((n) => n + 1)} />
        </>
      ) : (
        FIELDS.map((f) => (
          <Panel key={f.key} className="mb-4">
            <Text className="font-sans-extrabold text-ink" style={{ fontSize: 16.5 }}>{t(f.label)}</Text>
            <Text className="font-sans text-muted mt-1 mb-4" style={{ fontSize: 13.5, lineHeight: 19 }}>{t(f.hint)}</Text>
            <Chips
              wrap
              items={f.options.map((opt) => ({ key: String(opt), label: `${opt} ${t(f.unit)}` }))}
              value={String(settings[f.key])}
              onChange={(opt) => setSettings((s) => ({ ...s, [f.key]: Number(opt) }))}
              className=""
            />
          </Panel>
        ))
      )}
    </Screen>
  );
}
