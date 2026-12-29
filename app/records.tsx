import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Pill, Shield } from 'lucide-react-native';
import { Avatar, Badge } from '@/components/ui';
import { Chips, IconTile, ListRow, Panel, Screen, TopBar } from '@/components/layout';
import { useAvatarUri } from '@/hooks/useAvatarUri';
import { colors } from '@/theme/colors';
import { useAuth } from '@/contexts/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { getMedicalRecords } from '@/services/patientApi';
import { listPatientChildren } from '@/services/childrenApi';
import { listMyRecordConsents, type ConsentState } from '@/services/medicalRecordConsent';
import { belongsToPerson, personScope, type PersonKey } from '@/utils/recordPerson';
import { RECORD_KIND_META, RECORD_KINDS } from '@/services/medicalRecordTaxonomy';
import type { MedicalRecordKind } from '@/types';
import { useLanguage, useT } from '@/i18n';

export default function MedicalRecords() {
  const t = useT();
  const { code: lang } = useLanguage();
  const { user } = useAuth();
  const avatarUri = useAvatarUri(user);
  const uid = user?.id ?? 'patient-1';
  const [active, setActive] = useState('Tout');
  // « Moi / Léa / Paul » : les relevés de chaque personne restent séparés.
  const [person, setPerson] = useState<PersonKey>('self');
  const { data: children } = useAsync(() => listPatientChildren(), [uid]);
  const { data: records } = useAsync(
    () => getMedicalRecords(uid, personScope(person)),
    [uid, lang, person],
  );

  // « Qui peut lire mon dossier » : lecture seule, le consentement est créé par le serveur à la réservation.
  const { data: consents } = useAsync(() => listMyRecordConsents(uid, t('Praticien')), [uid, lang]);
  const consentLabel: Record<ConsentState, string> = {
    granted: t('Accès accordé'),
    revoked: t('Accès retiré'),
    expired: t('Accès expiré'),
    pending: t('En attente'),
  };

  const filters = useMemo(
    () => [
      { key: 'Tout', match: undefined as MedicalRecordKind | undefined },
      ...RECORD_KINDS.map((k) => ({ key: RECORD_KIND_META[k].label, match: k })),
    ],
    [],
  );

  const list = useMemo(() => {
    // Une entrée archivée (`status === 'inactive'`) est une information périmée : ne jamais
    // la présenter au patient comme si elle était toujours d'actualité. Pas de bascule côté
    // patient — contrairement à la fiche prestataire, qui a besoin de l'historique complet.
    const all = (records ?? []).filter((r) => r.status !== 'inactive' && belongsToPerson(r, person));
    const f = filters.find((x) => x.key === active);
    if (!f?.match) return all;
    return all.filter((r) => r.kind === f.match);
  }, [active, records, filters, person]);

  const people = [
    { key: 'self' as PersonKey, label: t('Moi'), initials: initialsOf(user?.firstName, user?.lastName) },
    ...(children ?? []).map((c) => ({ key: c.id as PersonKey, label: c.firstName, initials: initialsOf(c.firstName, c.lastName) })),
  ];

  return (
    <Screen header={<TopBar title={t('Dossier médical')} />}>
      {people.length > 1 ? (
        <View style={{ marginHorizontal: -20 }} className="mb-3">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 16 }}>
            {people.map((p) => {
              const on = p.key === person;
              return (
                <Pressable key={p.key} onPress={() => setPerson(p.key)} accessibilityRole="radio" accessibilityState={{ selected: on }} className="items-center">
                  <View style={{ borderRadius: 40, padding: 3, borderWidth: 2.5, borderColor: on ? colors.primary : 'transparent' }}>
                    <Avatar initials={p.initials} size={60} uri={p.key === 'self' ? avatarUri : undefined} />
                  </View>
                  <Text className={`font-sans-bold mt-1 ${on ? 'text-ink' : 'text-muted'}`} style={{ fontSize: 13.5 }}>{p.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      <Panel className="mb-4" style={{ paddingVertical: 3 }}>
        <ListRow icon={Pill} title={t('Mes ordonnances')} onPress={() => router.push('/prescriptions')} divider={person !== 'self'} />
        {person !== 'self' ? (
          <ListRow icon={Shield} title={t('Profil santé et accès des médecins')} onPress={() => router.push(`/children/${person}`)} />
        ) : null}
      </Panel>

      <Chips items={filters.map((f) => ({ key: f.key, label: t(f.key) }))} value={active} onChange={setActive} />

      {list.map((r) => {
        const meta = RECORD_KIND_META[r.kind];
        return (
          <Panel key={r.id} className="mb-3 flex-row items-center">
            <IconTile icon={meta.icon} color={meta.color} bg={meta.color + '1F'} />
            <View className="flex-1 ml-3">
              <Text className="font-sans-extrabold" style={{ color: meta.color, fontSize: 12.5 }}>{t(meta.label)}</Text>
              <Text className="font-sans-bold text-ink mt-0.5" style={{ fontSize: 16, lineHeight: 21 }}>{r.title}</Text>
              <Text className="font-sans text-muted mt-0.5" style={{ fontSize: 13 }}>{r.date}</Text>
            </View>
          </Panel>
        );
      })}

      {person === 'self' && (consents ?? []).length > 0 ? (
        <Panel className="mt-2" style={{ backgroundColor: 'rgba(255,255,255,0.7)' }}>
          <Text className="font-sans-extrabold text-ink" style={{ fontSize: 16 }}>{t('Qui peut lire mon dossier')}</Text>
          <Text className="font-sans text-xs text-muted mt-1 mb-2 leading-5">
            {t("L'accès est accordé automatiquement au praticien que vous réservez.")}
          </Text>
          {(consents ?? []).map((c) => (
            <View key={c.id} className="flex-row items-center justify-between py-2">
              <Text className="font-sans-bold text-ink flex-1 mr-3" numberOfLines={1}>{c.doctorName}</Text>
              <Badge label={consentLabel[c.state]} tone={c.state === 'granted' ? 'green' : 'slate'} />
            </View>
          ))}
        </Panel>
      ) : null}
    </Screen>
  );
}

const initialsOf = (a?: string, b?: string) => `${(a ?? '').charAt(0)}${(b ?? '').charAt(0)}`.toUpperCase() || 'VD';
