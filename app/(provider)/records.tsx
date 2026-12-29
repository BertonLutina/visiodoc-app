import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { FolderHeart } from 'lucide-react-native';
import { Avatar, Badge, ErrorNote } from '@/components/ui';
import { BigTitle, EmptyState, Panel, Screen, SearchField } from '@/components/layout';
import { useAuth } from '@/contexts/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { getPatients, getLatestRecordByPatient } from '@/services/providerApi';
import { RECORD_KIND_META } from '@/services/medicalRecordTaxonomy';
import { currentProvider } from '@/data/mockProvider';
import { patientRoute } from '@/utils/patientRoute';
import { useLanguage, useT } from '@/i18n';

export default function ProviderRecords() {
  const t = useT();
  const { code: lang } = useLanguage();
  const { user } = useAuth();
  const doctorId = user?.id ?? currentProvider.id;
  const [query, setQuery] = useState('');

  // `error` est lu explicitement : un échec de lecture (RLS, réseau) ne doit pas se déguiser
  // en « aucun patient », qui se lit comme une information clinique valide.
  const { data: patients, error: patientsError } = useAsync(() => getPatients(doctorId), [doctorId]);
  const { data: latestByPatient, error: latestError } = useAsync(
    () => getLatestRecordByPatient(doctorId),
    [doctorId, lang],
  );

  const list = useMemo(
    () => (patients ?? []).filter((p) => `${p.firstName} ${p.lastName} ${p.parentName ?? ''}`.toLowerCase().includes(query.toLowerCase())),
    [patients, query],
  );

  return (
    <Screen tone="provider" tabs>
      <BigTitle text={t('Dossiers médicaux')} />
      <SearchField placeholder={t('Rechercher un dossier...')} accessibilityLabel={t('Rechercher un dossier...')} value={query} onChangeText={setQuery} />
      {patientsError ? <ErrorNote>{t('Erreur de chargement. Réessayez.')}</ErrorNote> : null}
      <View className="flex-row flex-wrap" style={{ margin: -6 }}>
        {list.map((p) => {
          const last = latestByPatient?.get(p.id);
          const lastLabel = latestError
            ? t('Dernier acte indisponible')
            : last
              ? `${t(RECORD_KIND_META[last.kind].label)} · ${last.date}`
              : t('Aucun dossier pour le moment');
          const open = () => router.push(patientRoute(p) as never);
          return (
            <View key={p.id} style={{ width: '50%', padding: 6 }}>
              <Panel onPress={open} style={{ flex: 1, alignItems: 'center' }}>
                <Avatar initials={p.initials} size={62} />
                <Text className="font-sans-extrabold text-ink text-center mt-2.5" style={{ fontSize: 15.5 }}>{p.firstName} {p.lastName}</Text>
                {p.childId ? <View className="mt-1.5" style={{ alignItems: 'center' }}><Badge label={t('Enfant')} /></View> : null}
                <Text className="font-sans text-muted text-center mt-1.5" style={{ fontSize: 13, lineHeight: 18 }}>{lastLabel}</Text>
              </Panel>
            </View>
          );
        })}
      </View>
      {!patientsError && list.length === 0 ? <EmptyState icon={FolderHeart} title={t('Aucun patient pour le moment')} /> : null}
    </Screen>
  );
}
