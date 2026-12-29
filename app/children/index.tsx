import React, { useCallback } from 'react';
import { Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Baby, ChevronRight, Plus } from 'lucide-react-native';
import { Avatar, Button } from '@/components/ui';
import { EmptyState, IconButton, Panel, Screen, TopBar } from '@/components/layout';
import { colors } from '@/theme/colors';
import { useAsync } from '@/hooks/useAsync';
import {
  calculateChildAge,
  getLatestChildMeasurements,
  listPatientChildren,
  measurementAgeText,
} from '@/services/childrenApi';
import { genderLabel } from '@/services/registration';
import type { ChildMeasurements, PatientChild } from '@/types/children';
import { useT } from '@/i18n';

type ChildRow = PatientChild & { measurements: ChildMeasurements | null };

async function loadChildren(): Promise<ChildRow[]> {
  const list = await listPatientChildren();
  return Promise.all(
    list.map(async (c) => ({ ...c, measurements: await getLatestChildMeasurements(c.id).catch(() => null) })),
  );
}

export default function MyChildren() {
  const t = useT();
  const { data, loading, error, refreshing, refresh, reload } = useAsync(loadChildren, []);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  const list = data ?? [];

  return (
    <Screen
      header={<TopBar title={t('Mes enfants')} right={<IconButton icon={Plus} filled label={t('Ajouter un enfant')} onPress={() => router.push('/children/add')} />} />}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      {error ? (
        <Panel tint="warning" className="mb-4">
          <Text className="font-sans-semibold text-sm text-center mb-3" style={{ color: '#8A3A0C' }}>{t('Erreur de chargement. Réessayez.')}</Text>
          <Button label={t('Réessayer')} variant="outline" small onPress={reload} />
        </Panel>
      ) : null}

      {!loading && !error && list.length === 0 ? (
        <EmptyState icon={Baby} title={t("Aucun enfant enregistré pour l'instant.")}>
          <Button label={t('Ajouter un enfant')} arrow onPress={() => router.push('/children/add')} />
        </EmptyState>
      ) : null}

      {list.map((c) => {
        const age = calculateChildAge(c.dateOfBirth);
        const m = c.measurements;
        return (
          <Panel key={c.id} className="mb-3" onPress={() => router.push(`/children/${c.id}`)}>
            <View className="flex-row items-center">
              <Avatar initials={`${c.firstName.charAt(0)}${c.lastName.charAt(0)}`.toUpperCase() || '?'} size={72} />
              <View className="flex-1 mx-4">
                <Text className="font-sans-extrabold text-ink" style={{ fontSize: 19 }}>
                  {c.firstName} {c.lastName}
                </Text>
                <Text className="font-sans text-muted mt-0.5" style={{ fontSize: 14 }}>
                  {age !== null ? `${age} ${t('ans')}` : t('Âge inconnu')} · {genderLabel(c.gender)}
                </Text>
              </View>
              <ChevronRight color={colors.faint} size={20} />
            </View>
            <View className="flex-row mt-4" style={{ gap: 10 }}>
              {[
                m?.weightKg != null ? `${m.weightKg} kg` : t('Poids inconnu'),
                m?.heightCm != null ? `${m.heightCm} cm` : t('Taille inconnue'),
              ].map((v) => (
                <Panel key={v} tint="soft" style={{ flex: 1, borderRadius: 20, padding: 13 }}>
                  <Text className="font-sans-extrabold text-ink" style={{ fontSize: 17 }}>{v}</Text>
                </Panel>
              ))}
            </View>
            {m?.measuredAt ? <Text className="font-sans text-xs text-muted mt-2.5">{measurementAgeText(m.measuredAt)}</Text> : null}
          </Panel>
        );
      })}
      {list.length > 0 ? <Button label={t('Ajouter un enfant')} variant="outline" icon={Plus} onPress={() => router.push('/children/add')} /> : null}
    </Screen>
  );
}
