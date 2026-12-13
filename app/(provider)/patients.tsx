import React, { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Search } from 'lucide-react-native';
import { Avatar, Card } from '@/components/ui';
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
    <SafeAreaView className="flex-1 bg-bg" edges={['top']}>
      <View className="px-5 pt-2">
        <Text className="font-serif-bold text-3xl text-ink mb-4" style={{ letterSpacing: -0.3 }}>
          {t('Mes patients')}
        </Text>
        <View className="flex-row items-center border border-line rounded-2xl px-4 py-1 bg-surface">
          <Search color={colors.muted} size={18} />
          <TextInput
            placeholder={t('Rechercher un patient...')}
            placeholderTextColor={colors.muted}
            value={query}
            onChangeText={setQuery}
            className="flex-1 ml-2 py-3 text-base text-ink"
            style={{ fontFamily: 'Mulish_400Regular' }}
          />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 20, paddingTop: 12 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.accent} colors={[colors.accent]} />
        }
      >
        {patientsError ? (
          <Card className="mb-3 items-center">
            <Text className="font-sans-semibold text-ink text-center">{t('Erreur de chargement. Réessayez.')}</Text>
          </Card>
        ) : null}
        {!patientsError && patients && list.length === 0 ? (
          <Card className="items-center">
            <Text className="font-sans-semibold text-ink text-center">{t('Aucun patient pour le moment')}</Text>
          </Card>
        ) : null}
        {list.map((p) => (
          <Card key={p.id} className="mb-3 flex-row items-center">
            <Avatar initials={p.initials} size={44} tone="light" />
            <View className="flex-1 ml-3.5">
              <Text className="font-sans-bold text-ink">
                {p.firstName} {p.lastName}
              </Text>
              <Text className="font-sans text-xs text-muted mt-0.5">
                {p.childId ? `${t('Enfant')} · ` : ''}
                {p.age !== null ? `${p.age} ${t('ans')}` : t('Âge inconnu')}
                {` · ${genderLabel(p.gender)}`}
              </Text>
              {p.parentName ? (
                <Text className="font-sans text-xs text-muted mt-0.5">{t('Parent : {parent}', { parent: p.parentName })}</Text>
              ) : null}
              <Text className="font-sans text-xs text-clay mt-0.5">{p.mainCondition}</Text>
            </View>
            <Pressable onPress={() => router.push(patientRoute(p))} className="bg-accent-50 px-4 py-2.5 rounded-2xl">
              <Text className="text-accent font-sans-bold">{t('Voir')}</Text>
            </Pressable>
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
