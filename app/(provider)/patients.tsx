import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { ChevronRight, Users } from 'lucide-react-native';
import { Avatar, Badge, ErrorNote } from '@/components/ui';
import { BigTitle, EmptyState, Panel, Screen, SearchField } from '@/components/layout';
import { colors } from '@/theme/colors';
import { useAuth } from '@/contexts/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { getPatients } from '@/services/providerApi';
import { genderLabel } from '@/services/registration';
import { currentProvider } from '@/data/mockProvider';
import { patientRoute } from '@/utils/patientRoute';
import { useT } from '@/i18n';

export default function ProviderPatients() {
  const t = useT();
  const { user } = useAuth();
  const uid = user?.id ?? currentProvider.id;
  const [query, setQuery] = useState('');
  const { data: patients, error: patientsError, refreshing, refresh } = useAsync(() => getPatients(uid), [uid]);
  const list = (patients ?? []).filter((p) =>
    `${p.firstName} ${p.lastName} ${p.parentName ?? ''} ${p.mainCondition}`.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <Screen tone="provider" tabs refreshing={refreshing} onRefresh={refresh}>
      <BigTitle text={t('Mes patients')} />
      <SearchField placeholder={t('Rechercher un patient...')} accessibilityLabel={t('Rechercher un patient...')} value={query} onChangeText={setQuery} />
      {patientsError ? <ErrorNote>{t('Erreur de chargement. Réessayez.')}</ErrorNote> : null}
      {!patientsError && patients && list.length === 0 ? <EmptyState icon={Users} title={t('Aucun patient pour le moment')} /> : null}
      {list.map((p) => (
        <Panel key={p.id} className="mb-3 flex-row items-center" onPress={() => router.push(patientRoute(p) as never)}>
          <Avatar initials={p.initials} size={56} />
          <View className="flex-1 mx-3.5">
            <Text className="font-sans-extrabold text-ink" style={{ fontSize: 16.5 }}>{p.firstName} {p.lastName}</Text>
            <Text className="font-sans text-muted mt-0.5" style={{ fontSize: 13.5 }}>
              {`${p.age !== null ? `${p.age} ${t('ans')}` : t('Âge inconnu')} · ${genderLabel(p.gender)}`}
            </Text>
            {p.parentName ? <Text className="font-sans text-muted mt-0.5" style={{ fontSize: 13.5 }}>{t('Parent : {parent}', { parent: p.parentName })}</Text> : null}
            {p.mainCondition ? <Text className="font-sans-semibold text-clay mt-0.5" style={{ fontSize: 13.5 }}>{p.mainCondition}</Text> : null}
          </View>
          {p.childId ? <Badge label={t('Enfant')} /> : <ChevronRight color={colors.faint} size={20} />}
        </Panel>
      ))}
    </Screen>
  );
}
