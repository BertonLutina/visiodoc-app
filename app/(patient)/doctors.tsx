import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Switch, View } from 'react-native';
import { router } from 'expo-router';
import { Baby, Search } from 'lucide-react-native';
import { BigTitle, Chips, EmptyState, ListRow, Panel, Screen, SearchField } from '@/components/layout';
import { DoctorCard, DoctorGrid, DoctorTile } from '@/components/DoctorCard';
import type { Doctor } from '@/types';
import { colors } from '@/theme/colors';
import { getCountry } from '@/config/countries';
import { useAuth } from '@/contexts/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { SignInForPricing } from '@/components/SignInForPricing';
import { getDoctors, shouldHideCommercialInfo } from '@/services/patientApi';
import { useT } from '@/i18n';

const filters = ['Tous', 'Généraliste', 'Pédiatrie', 'Cardio', 'Gynéco'];

export default function DoctorsSearch() {
  const t = useT();
  const { user } = useAuth();
  const country = getCountry(user?.countryCode ?? 'CD');
  const [active, setActive] = useState('Tous');
  const [query, setQuery] = useState('');
  const [childrenOnly, setChildrenOnly] = useState(false);
  const signedIn = !!user;
  const { data: doctors, loading, refreshing, refresh } = useAsync(
    () => getDoctors({ signedIn, acceptsChildren: childrenOnly }),
    [signedIn, childrenOnly],
  );

  const list = useMemo(() => {
    return (doctors ?? []).filter((d) => {
      const matchFilter =
        active === 'Tous' || d.specialty.toLowerCase().includes(active.toLowerCase().slice(0, 5));
      const matchQuery =
        !query ||
        `${d.firstName} ${d.lastName} ${d.specialty} ${d.city}`.toLowerCase().includes(query.toLowerCase());
      return matchFilter && matchQuery;
    });
  }, [active, query, doctors]);

  const card = (d: Doctor) => ({ doctor: d, country, signedIn, onPress: () => router.push(`/doctor/${d.id}`) });

  return (
    <Screen tabs refreshing={refreshing} onRefresh={refresh}>
      <BigTitle text={t('Trouver un praticien')} />
      <SearchField placeholder={t('Spécialité, nom, ville...')} value={query} onChangeText={setQuery} />
      <Chips items={filters.map((f) => ({ key: f, label: t(f) }))} value={active} onChange={setActive} />
      <Panel className="mb-4" style={{ paddingVertical: 3 }}>
        <ListRow
          icon={Baby}
          title={t('Consultations pour enfants')}
          right={
            <Switch
              value={childrenOnly}
              onValueChange={setChildrenOnly}
              accessibilityLabel={t('Consultations pour enfants')}
              trackColor={{ true: colors.primary, false: '#CFD8D4' }}
              thumbColor={colors.white}
            />
          }
        />
      </Panel>

      {!loading && list.some((d) => shouldHideCommercialInfo(d.fee, signedIn)) && (
        <SignInForPricing signedIn={signedIn} className="mb-4" />
      )}
      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 32 }} />
      ) : list.length === 0 ? (
        <EmptyState icon={Search} title={t('Aucun praticien trouvé.')} />
      ) : (
        <>
          <DoctorGrid>
            {list.slice(0, 2).map((d) => (
              <DoctorTile key={d.id} {...card(d)} />
            ))}
          </DoctorGrid>
          <View className="mt-3">
            {list.slice(2).map((d) => (
              <DoctorCard key={d.id} {...card(d)} />
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}
