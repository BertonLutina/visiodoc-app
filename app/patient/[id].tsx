import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { AlertTriangle, ChevronRight, Lock, Phone, Plus, Video } from 'lucide-react-native';
import { Avatar, Badge, ErrorNote } from '@/components/ui';
import { Chips, EmptyState, IconButton, IconTile, ListGroup, ListRow, Panel, Screen, SectionHeader, TopBar } from '@/components/layout';
import { colors } from '@/theme/colors';
import { useAsync } from '@/hooks/useAsync';
import { getPatient, getPatientConsultationHistory } from '@/services/providerApi';
import { calculateChildAge, checkChildRecordAccess, getChild } from '@/services/childrenApi';
import { genderLabel } from '@/services/registration';
import { getMedicalRecords } from '@/services/patientApi';
import { accessLogKey, logMedicalRecordAccess } from '@/services/medicalRecordAccessLog';
import { currentProvider } from '@/data/mockProvider';
import { useAuth } from '@/contexts/AuthContext';
import { RECORD_KIND_META, RECORD_KINDS } from '@/services/medicalRecordTaxonomy';
import type { MedicalRecordKind } from '@/types';
import { useLanguage, useT } from '@/i18n';

export default function PatientProfile() {
  const t = useT();
  const { code: lang } = useLanguage();
  const { id, childId: childIdParam } = useLocalSearchParams<{ id: string; childId?: string }>();
  // Fiche d'un ENFANT (childId) ou du parent seul : jamais les deux dans le même écran.
  const childId = childIdParam || null;
  const { user } = useAuth();
  const doctorId = user?.id ?? currentProvider.id;
  const [activeFilter, setActiveFilter] = useState('Tout');
  const [showArchived, setShowArchived] = useState(false);

  // `error` est lu explicitement : un refus RLS ne doit jamais s'afficher comme un dossier
  // vide (en clinique, « aucune allergie connue » et « lecture impossible » ne sont pas la
  // même information).
  const { data: adult, error: adultError, reload: reloadAdult } = useAsync(
    () => (childId ? Promise.resolve(null) : getPatient(id)),
    [id, childId],
  );
  const { data: child, error: childError, reload: reloadChild } = useAsync(
    () => (childId ? getChild(childId) : Promise.resolve(null)),
    [childId],
  );
  // Accès au dossier de l'enfant : un accès retiré par le parent prévaut sur la consultation.
  const { data: childAccess } = useAsync(
    () => (childId ? checkChildRecordAccess(doctorId, childId) : Promise.resolve({ hasAccess: true, isRevoked: false })),
    [doctorId, childId],
  );
  const accessRevoked = !!childId && childAccess?.isRevoked === true;
  const patient = useMemo(() => {
    if (!childId) return adult;
    if (!child) return null;
    return {
      id: child.id,
      firstName: child.firstName,
      lastName: child.lastName,
      initials: `${child.firstName.charAt(0)}${child.lastName.charAt(0)}`.toUpperCase(),
      age: calculateChildAge(child.dateOfBirth),
      gender: child.gender,
      bloodType: child.bloodType,
      allergiesSummary: child.allergies,
      address: null,
      emergencyContactName: null,
      emergencyContactPhone: null,
    };
  }, [adult, child, childId]);
  const patientError = childId ? childError : adultError;
  const reloadPatient = childId ? reloadChild : reloadAdult;
  const { data: records, error: recordsError, reload: reloadRecords } = useAsync(
    () => (accessRevoked ? Promise.resolve([]) : getMedicalRecords(id, { childId })),
    [id, childId, lang, accessRevoked],
  );
  // Journal d'accès : un seul appel serveur par ouverture du dossier, avec tous les dossiers affichés (non bloquant).
  const loggedOpening = useRef<string | null>(null);
  useEffect(() => {
    if (!records || accessRevoked) return;
    const opening = { patientId: id, childId: childId ?? null, medicalRecordIds: records.map((r) => r.id) };
    const key = accessLogKey(opening);
    if (loggedOpening.current === key) return;
    loggedOpening.current = key;
    void logMedicalRecordAccess(opening);
  }, [records, id, childId, accessRevoked]);

  const { data: consultations, error: consultationsError } = useAsync(
    () => getPatientConsultationHistory(doctorId, id, { childId }),
    [doctorId, id, childId, lang],
  );

  useFocusEffect(
    useCallback(() => {
      reloadPatient();
      reloadRecords();
    }, [reloadPatient, reloadRecords]),
  );

  const kindFilters = useMemo(
    () => [
      { key: 'Tout', match: undefined as MedicalRecordKind | undefined },
      ...RECORD_KINDS.map((k) => ({ key: RECORD_KIND_META[k].label, match: k })),
    ],
    [],
  );

  const visibleRecords = useMemo(() => {
    const all = records ?? [];
    const byStatus = showArchived ? all : all.filter((r) => r.status !== 'inactive');
    const f = kindFilters.find((x) => x.key === activeFilter);
    if (!f?.match) return byStatus;
    return byStatus.filter((r) => r.kind === f.match);
  }, [records, activeFilter, showArchived, kindFilters]);

  const suffix = childId ? `&childId=${childId}` : '';
  const addEntry = () => router.push(`/patient/record-form?patientId=${id}${suffix}`);

  return (
    <Screen tone="provider" header={<TopBar title={t('Fiche patient')} right={<IconButton icon={Plus} filled label={t('Ajouter')} onPress={addEntry} />} />}>
      {patientError ? <ErrorNote>{t('Erreur de chargement de la fiche patient. Réessayez.')}</ErrorNote> : null}

      <Panel>
        <View className="flex-row items-center">
          <Avatar initials={patient?.initials ?? '?'} size={80} />
          <View className="flex-1 ml-4">
            <Text className="font-sans-extrabold text-ink" style={{ fontSize: 21, letterSpacing: -0.4 }}>
              {patient ? `${patient.firstName} ${patient.lastName}` : childId ? t('Enfant') : t('Patient')}
            </Text>
            {patient && (
              <Text className="font-sans text-muted mt-1" style={{ fontSize: 14.5 }}>
                {patient.age !== null ? `${patient.age} ${t('ans')}` : t('Âge inconnu')}
                {` · ${genderLabel(patient.gender)}`}
                {patient.bloodType ? ` · ${patient.bloodType}` : ''}
              </Text>
            )}
            {childId && patient ? <Text className="font-sans-semibold text-xs text-clay mt-1">{t('Profil santé déclaré par le parent')}</Text> : null}
          </View>
        </View>
        {patient?.allergiesSummary ? (
          <Panel tint="danger" className="mt-3.5 flex-row items-center" style={{ borderRadius: 18, padding: 13 }}>
            <AlertTriangle color="#B42318" size={19} />
            <Text className="flex-1 font-sans-bold ml-2.5" style={{ color: '#B42318', fontSize: 14.5 }}>
              {t('⚠ Allergies :').replace(/^⚠\s*/, '')} {patient.allergiesSummary}
            </Text>
          </Panel>
        ) : null}
        {patient?.emergencyContactName ? (
          <View className="mt-3.5 flex-row items-center">
            <Phone color={colors.accent} size={19} />
            <View className="flex-1 ml-3">
              <Text className="font-sans text-xs text-muted">{t("Contact d'urgence")}</Text>
              <Text className="font-sans-bold text-ink mt-0.5" style={{ fontSize: 14.5 }}>
                {patient.emergencyContactName}
                {patient.emergencyContactPhone ? ` · ${patient.emergencyContactPhone}` : ''}
              </Text>
            </View>
          </View>
        ) : null}
      </Panel>

      <SectionHeader title={t('Historique médical')} />
      <Chips items={kindFilters.map((f) => ({ key: f.key, label: t(f.key) }))} value={activeFilter} onChange={setActiveFilter} className="mb-3" />

      {accessRevoked ? (
        <EmptyState icon={Lock} title={t("Le parent a retiré l'accès au dossier de l'enfant.")} />
      ) : recordsError ? (
        <ErrorNote>{t('Erreur de chargement. Réessayez.')}</ErrorNote>
      ) : visibleRecords.length === 0 ? (
        <Panel className="mb-3">
          <Text className="font-sans text-sm text-muted text-center">{t('Aucun élément pour le moment')}</Text>
        </Panel>
      ) : (
        visibleRecords.map((r) => {
          const meta = RECORD_KIND_META[r.kind];
          return (
            <Panel
              key={r.id}
              className="mb-3 flex-row items-center"
              style={{ opacity: r.status === 'inactive' ? 0.5 : 1 }}
              onPress={() => router.push(`/patient/record-form?patientId=${id}&recordId=${r.id}${suffix}`)}
            >
              <IconTile icon={meta.icon} color={meta.color} bg={meta.color + '1F'} />
              <View className="flex-1 mx-3">
                <Text className="font-sans-extrabold" style={{ color: meta.color, fontSize: 12.5 }}>{t(meta.label)}</Text>
                <Text className="font-sans-bold text-ink mt-0.5" style={{ fontSize: 15.5, lineHeight: 20 }}>{r.title}</Text>
                <Text className="font-sans text-muted mt-0.5" style={{ fontSize: 13 }}>{r.date}</Text>
              </View>
              {r.attachments.length > 0 ? <Badge label={t('{n} pièce(s)', { n: r.attachments.length })} tone="slate" /> : <ChevronRight color={colors.faint} size={20} />}
            </Panel>
          );
        })
      )}
      <Pressable onPress={() => setShowArchived((s) => !s)} accessibilityRole="button" className="self-start justify-center" style={{ minHeight: 44 }}>
        <Text className="font-sans-bold text-accent" style={{ fontSize: 14 }}>
          {showArchived ? t('Masquer les entrées archivées') : t('Afficher les entrées archivées')}
        </Text>
      </Pressable>

      <SectionHeader title={t('Historique des consultations')} className="mt-4 mb-3" />
      {consultationsError ? (
        <ErrorNote>{t('Erreur de chargement. Réessayez.')}</ErrorNote>
      ) : (consultations ?? []).length === 0 ? (
        <Panel>
          <Text className="font-sans text-sm text-muted text-center">{t('Aucune consultation pour le moment')}</Text>
        </Panel>
      ) : (
        <ListGroup>
          {(consultations ?? []).map((c) => (
            <ListRow key={c.id} icon={Video} title={c.reason || t('Consultation')} sub={c.dateLabel} />
          ))}
        </ListGroup>
      )}
    </Screen>
  );
}
