import React, { useEffect, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { AlertTriangle, HeartPulse, Pill } from 'lucide-react-native';
import { Avatar, Badge, Button, ErrorNote, Field, FieldLabel } from '@/components/ui';
import { Chips, Panel, Screen, SectionHeader, TopBar } from '@/components/layout';
import { useAuth } from '@/contexts/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import {
  calculateChildAge,
  childErrorMessage,
  getChild,
  grantChildRecordConsent,
  listChildDoctorAccess,
  revokeChildRecordConsent,
  updateChildHealthProfile,
} from '@/services/childrenApi';
import { CHILD_BLOOD_TYPES } from '@/types/children';
import { useT } from '@/i18n';

/**
 * Fiche d'un enfant côté parent : profil santé (update_child_health_profile, les quatre champs) et accès des médecins
 * au dossier de l'enfant (retirer / rétablir par fonction, jamais d'écriture directe).
 */
export default function ChildDetail() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const childReq = useAsync(() => getChild(id), [id]);
  const accessReq = useAsync(() => (user?.id ? listChildDoctorAccess(id, user.id) : Promise.resolve([])), [id, user?.id]);
  const child = childReq.data;

  const [allergies, setAllergies] = useState('');
  const [chronic, setChronic] = useState('');
  const [meds, setMeds] = useState('');
  const [blood, setBlood] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busyDoctor, setBusyDoctor] = useState<string | null>(null);

  useEffect(() => {
    if (!child) return;
    setAllergies(child.allergies ?? '');
    setChronic(child.chronicConditions ?? '');
    setMeds(child.currentMedications ?? '');
    setBlood(child.bloodType ?? '');
  }, [child]);

  const saveProfile = async () => {
    setSaving(true);
    setMessage(null);
    try {
      await updateChildHealthProfile(id, {
        allergies: allergies,
        chronicConditions: chronic,
        currentMedications: meds,
        bloodType: blood,
      });
      setMessage(t('Profil santé enregistré.'));
      childReq.reload();
    } catch (e) {
      setMessage(childErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const changeAccess = async (doctorId: string, revoke: boolean) => {
    setBusyDoctor(doctorId);
    try {
      if (revoke) await revokeChildRecordConsent(id, doctorId);
      else await grantChildRecordConsent(id, doctorId, null);
      accessReq.reload();
    } catch (e) {
      Alert.alert(t('Accès au dossier'), childErrorMessage(e));
    } finally {
      setBusyDoctor(null);
    }
  };

  const confirmRevoke = (doctorId: string) =>
    Alert.alert(t('Retirer l\'accès'), t("Ce médecin ne pourra plus lire le dossier de l'enfant. Vous pourrez le rétablir à tout moment."), [
      { text: t('Annuler'), style: 'cancel' },
      { text: t("Retirer l'accès"), style: 'destructive', onPress: () => void changeAccess(doctorId, true) },
    ]);

  const age = child ? calculateChildAge(child.dateOfBirth) : null;

  return (
    <Screen form header={<TopBar title={child ? child.firstName : t('Enfant')} />}>
      {childReq.error ? <ErrorNote className="mb-4">{t('Erreur de chargement. Réessayez.')}</ErrorNote> : null}
      {child ? (
        <View className="flex-row items-center mt-1">
          <Avatar initials={`${child.firstName.charAt(0)}${child.lastName.charAt(0)}`.toUpperCase() || '?'} size={76} />
          <View className="flex-1 ml-4">
            <Text className="font-sans-extrabold text-ink" style={{ fontSize: 21 }}>{child.firstName} {child.lastName}</Text>
            <Text className="font-sans text-muted mt-0.5" style={{ fontSize: 14.5 }}>{age !== null ? `${age} ${t('ans')}` : t('Âge inconnu')}</Text>
          </View>
        </View>
      ) : null}

      <SectionHeader title={t('Profil santé')} />
      <Field label={t('Allergies')} icon={AlertTriangle} value={allergies} onChangeText={setAllergies} multiline maxLength={1000} style={{ minHeight: 60 }} />
      <Field label={t('Maladies chroniques')} icon={HeartPulse} value={chronic} onChangeText={setChronic} multiline maxLength={1000} style={{ minHeight: 60 }} />
      <Field label={t('Traitements en cours')} icon={Pill} value={meds} onChangeText={setMeds} multiline maxLength={1000} style={{ minHeight: 60 }} />
      <FieldLabel>{t('Groupe sanguin')}</FieldLabel>
      <Chips wrap items={CHILD_BLOOD_TYPES.map((b) => ({ key: b as string, label: b }))} value={blood} onChange={(b) => setBlood(blood === b ? '' : b)} className="mb-5" />
      {message ? <Text className="font-sans-semibold text-sm text-ink mb-3">{message}</Text> : null}
      <Button label={t('Enregistrer')} onPress={saveProfile} loading={saving} disabled={saving || !child} />

      <SectionHeader title={t('Médecins ayant accès au dossier')} className="mt-8 mb-3" />
      {accessReq.error ? <ErrorNote>{t('Erreur de chargement. Réessayez.')}</ErrorNote> : null}
      {!accessReq.loading && !accessReq.error && (accessReq.data ?? []).length === 0 ? (
        <Panel>
          <Text className="font-sans text-sm text-muted">{t("Aucun médecin n'a encore consulté cet enfant.")}</Text>
        </Panel>
      ) : null}
      {(accessReq.data ?? []).map((d) => (
        <Panel key={d.doctorId} className="mb-3">
          <View className="flex-row items-center">
            <Avatar initials={`${d.firstName.charAt(0)}${d.lastName.charAt(0)}`.toUpperCase()} />
            <View className="flex-1 mx-3">
              <Text className="font-sans-bold text-ink" style={{ fontSize: 16 }}>Dr. {d.firstName} {d.lastName}</Text>
              {d.specialization ? <Text className="font-sans text-muted mt-0.5" style={{ fontSize: 13 }}>{d.specialization}</Text> : null}
            </View>
            <Badge label={d.revoked ? t('Accès retiré') : t('Accès actif')} tone={d.revoked ? 'slate' : 'green'} />
          </View>
          <Button
            label={d.revoked ? t("Rétablir l'accès") : t("Retirer l'accès")}
            variant="outline"
            small
            className="mt-3.5"
            disabled={busyDoctor === d.doctorId}
            loading={busyDoctor === d.doctorId}
            onPress={() => (d.revoked ? void changeAccess(d.doctorId, false) : confirmRevoke(d.doctorId))}
          />
        </Panel>
      ))}
    </Screen>
  );
}
