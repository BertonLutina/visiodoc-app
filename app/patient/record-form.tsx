import { DateField } from '@/components/DateField';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft } from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { KeyboardForm } from '@/components/KeyboardForm';
import { Button, Field, SectionTitle } from '@/components/ui';
import { colors } from '@/theme/colors';
import { useAuth } from '@/contexts/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { getMedicalRecords } from '@/services/patientApi';
import {
  archiveMedicalRecord,
  createMedicalRecord,
  updateMedicalRecord,
  appendMedicalRecordAttachment,
} from '@/services/providerApi';
import {
  getAttachmentSignedUrl,
  uploadRecordAttachment,
  type PickedFile,
} from '@/services/medicalRecordAttachments';
import {
  ATTACHMENT_MIME_TYPES,
  attachmentIssue,
  attachmentIssueMessage,
  attachmentServerMessage,
} from '@/services/attachmentRules';
import { RECORD_KIND_META, RECORD_KINDS } from '@/services/medicalRecordTaxonomy';
import { currentProvider } from '@/data/mockProvider';
import type { MedicalRecordKind, MedicalRecordSeverity } from '@/types';
import { useT } from '@/i18n';

export default function RecordForm() {
  const t = useT();
  const { patientId, recordId, childId: childIdParam } = useLocalSearchParams<{
    patientId: string;
    recordId?: string;
    childId?: string;
  }>();
  // Relevé d'un enfant : child_id explicite ; sinon relevé du parent seul.
  const childId = childIdParam || undefined;
  const { user } = useAuth();
  const doctorId = user?.id ?? currentProvider.id;
  const isEdit = !!recordId;

  const { data: records, error: recordsError } = useAsync(
    () => getMedicalRecords(patientId, { childId: childId ?? null }),
    [patientId, childId],
  );
  const existing = useMemo(() => (records ?? []).find((r) => r.id === recordId), [records, recordId]);

  const [kind, setKind] = useState<MedicalRecordKind>('note');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [severity, setSeverity] = useState<MedicalRecordSeverity | undefined>(undefined);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [medicationName, setMedicationName] = useState('');
  const [dosage, setDosage] = useState('');
  const [frequency, setFrequency] = useState('');
  const [pickedFile, setPickedFile] = useState<PickedFile | null>(null);
  /**
   * Id de la ligne créée pendant CETTE session de formulaire. Sert de garde anti-doublon :
   * si la création réussit mais que l'upload de la pièce jointe échoue ensuite, un second
   * "Enregistrer" doit mettre à jour cette ligne, pas en insérer une seconde.
   */
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    if (existing && !hydrated) {
      setKind(existing.kind);
      setTitle(existing.title);
      setDescription(existing.description ?? '');
      setCategory(existing.category ?? '');
      setSeverity(existing.severity);
      setStartDate(existing.startDate ?? '');
      setEndDate(existing.endDate ?? '');
      setMedicationName(existing.metadata?.medication_name ?? '');
      setDosage(existing.metadata?.dosage ?? '');
      setFrequency(existing.metadata?.frequency ?? '');
      setHydrated(true);
    }
  }, [existing, hydrated]);

  /** Refus AVANT l'envoi (format ou plus de 10 Mo). */
  const acceptFile = (file: PickedFile, size: number | undefined) => {
    const issue = attachmentIssue(file.mimeType, size);
    setError(issue ? attachmentIssueMessage(issue) : null);
    setPickedFile(issue ? null : file);
  };

  const pickPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.7 });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    acceptFile(
      { uri: asset.uri, name: asset.fileName ?? `photo-${Date.now()}.jpg`, mimeType: asset.mimeType ?? 'image/jpeg' },
      asset.fileSize,
    );
  };

  const pickDocument = async () => {
    const result = await DocumentPicker.getDocumentAsync({ type: [...ATTACHMENT_MIME_TYPES] });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    acceptFile({ uri: asset.uri, name: asset.name, mimeType: asset.mimeType ?? 'application/pdf' }, asset.size);
  };

  const buildMetadata = (): Record<string, string> => {
    if (kind !== 'prescription') return {};
    const m: Record<string, string> = {};
    if (medicationName) m.medication_name = medicationName;
    if (dosage) m.dosage = dosage;
    if (frequency) m.frequency = frequency;
    return m;
  };

  const onSave = async () => {
    if (!title.trim()) {
      setError(t('Le titre est obligatoire.'));
      return;
    }
    if (startDate && endDate) {
      const start = new Date(startDate);
      const end = new Date(endDate);
      if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end < start) {
        setError(t('La date de fin ne peut pas précéder la date de début.'));
        return;
      }
    }
    setSaving(true);
    setError(null);
    try {
      // Une ligne déjà existante (édition) ou déjà créée par une tentative précédente
      // (échec d'upload) se met à jour — jamais un second INSERT pour le même formulaire.
      let id = recordId ?? createdId ?? undefined;
      if (id) {
        await updateMedicalRecord(
          id,
          { doctorId, patientId, kind },
          {
            kind,
            title,
            // `null` (et non `undefined`) pour qu'un champ vidé par l'utilisateur soit
            // réellement effacé en base au lieu de conserver silencieusement l'ancienne valeur.
            description: description || null,
            category: category || null,
            severity: severity ?? null,
            startDate: startDate || null,
            endDate: endDate || null,
            metadata: buildMetadata(),
          },
        );
      } else {
        const created = await createMedicalRecord({
          patientId,
          childId,
          doctorId,
          kind,
          title,
          description: description || undefined,
          category: category || undefined,
          severity,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          metadata: buildMetadata(),
        });
        id = created.id;
        setCreatedId(created.id);
      }
      if (pickedFile && id) {
        const attachment = await uploadRecordAttachment(patientId, id, pickedFile);
        await appendMedicalRecordAttachment(id, existing?.attachments ?? [], attachment);
      }
      router.back();
    } catch (e: any) {
      setError(attachmentServerMessage(e) ?? e?.message ?? t("Impossible d'enregistrer cette entrée. Réessayez."));
    } finally {
      setSaving(false);
    }
  };

  const openAttachment = async (path: string) => {
    try {
      const url = await getAttachmentSignedUrl(path);
      if (!url) return; // pas de chemin Storage (mode démo) : rien à ouvrir
      await Linking.openURL(url);
    } catch (e: any) {
      setError(e?.message ?? t("Impossible d'ouvrir cette pièce jointe."));
    }
  };

  const onArchive = () => {
    if (!recordId) return;
    Alert.alert(t('Archiver cette entrée ?'), t('Elle restera visible mais masquée par défaut.'), [
      { text: t('Annuler'), style: 'cancel' },
      {
        text: t('Archiver'),
        style: 'destructive',
        onPress: async () => {
          try {
            await archiveMedicalRecord(recordId, { doctorId, patientId, kind });
            router.back();
          } catch (e: any) {
            setError(e?.message ?? t("Impossible d'archiver cette entrée."));
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView className="flex-1 bg-bg" edges={['top']}>
      <View className="flex-row items-center px-5 pt-2 pb-2">
        <Pressable onPress={() => router.back()} className="p-1 mr-2">
          <ChevronLeft color={colors.ink} size={26} />
        </Pressable>
        <Text className="font-sans-bold text-lg text-ink">{isEdit ? t("Modifier l'entrée") : t('Nouvelle entrée')}</Text>
      </View>

      <KeyboardForm contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
        {recordsError ? (
          <View className="bg-surface border border-line rounded-3xl p-6 items-center mb-4">
            <Text className="font-sans-semibold text-ink text-center">{t('Erreur de chargement. Réessayez.')}</Text>
          </View>
        ) : null}

        <SectionTitle>{t('Type')}</SectionTitle>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-4">
          {RECORD_KINDS.map((k) => {
            const on = k === kind;
            return (
              <Pressable
                key={k}
                onPress={() => setKind(k)}
                className={`px-4 py-2 rounded-full mr-2 ${on ? 'bg-primary' : 'bg-surface border border-line'}`}
              >
                <Text className={`text-sm font-sans-semibold ${on ? 'text-white' : 'text-muted'}`}>
                  {t(RECORD_KIND_META[k].label)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Field label={t('Titre')} value={title} onChangeText={setTitle} placeholder={t('Ex: Paracétamol 1g')} />
        <Field label={t('Description')} value={description} onChangeText={setDescription} placeholder={t('Détails (optionnel)')} multiline />
        <Field label={t('Catégorie')} value={category} onChangeText={setCategory} placeholder={t('Optionnel')} />

        <Text className="text-sm font-sans-semibold text-ink mb-2">{t('Gravité (optionnel)')}</Text>
        <View className="flex-row mb-4">
          {(
            [
              { key: undefined, label: t('Aucune') },
              { key: 'mild', label: t('Légère') },
              { key: 'moderate', label: t('Modérée') },
              { key: 'severe', label: t('Sévère') },
            ] as { key: MedicalRecordSeverity | undefined; label: string }[]
          ).map((opt) => {
            const on = opt.key === severity;
            return (
              <Pressable
                key={opt.label}
                onPress={() => setSeverity(opt.key)}
                className={`px-3.5 py-2 rounded-full mr-2 ${on ? 'bg-primary' : 'bg-surface border border-line'}`}
              >
                <Text className={`text-sm font-sans-semibold ${on ? 'text-white' : 'text-muted'}`}>{opt.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {kind === 'prescription' ? (
          <>
            <SectionTitle>{t("Détails de l'ordonnance")}</SectionTitle>
            <Field label={t('Médicament')} value={medicationName} onChangeText={setMedicationName} />
            <Field label={t('Dosage')} value={dosage} onChangeText={setDosage} placeholder={t('Ex: 500mg')} />
            <Field label={t('Fréquence')} value={frequency} onChangeText={setFrequency} placeholder={t('Ex: 3x/jour')} />
          </>
        ) : null}

        <View className="flex-row">
          <DateField label={t('Date de début')} value={startDate} onChange={setStartDate} className="flex-1 mr-2" />
          <DateField label={t('Date de fin')} value={endDate} onChange={setEndDate} minimumDate={startDate ? new Date(startDate) : undefined} className="flex-1 ml-2" />
        </View>

        <SectionTitle>{t('Pièce jointe')}</SectionTitle>
        <View className="flex-row mb-4">
          <Button label={t('Photo')} variant="outline" onPress={pickPhoto} className="flex-1 mr-2" />
          <Button label={t('Choisir un fichier')} variant="outline" onPress={pickDocument} className="flex-1 ml-2" />
        </View>
        {pickedFile ? <Text className="font-sans text-sm text-muted mb-4">{t('Sélectionné :')} {pickedFile.name}</Text> : null}
        {(existing?.attachments ?? []).map((a) => (
          <Pressable key={a.path} onPress={() => openAttachment(a.path)} className="mb-1">
            <Text className="font-sans text-sm text-accent underline">📎 {a.name}</Text>
          </Pressable>
        ))}

        {error ? <Text className="font-sans-semibold text-sm text-danger mb-4">{error}</Text> : null}

        <Button label={t('Enregistrer')} onPress={onSave} loading={saving} className="mb-3" />
        {isEdit ? <Button label={t('Archiver')} variant="outline" onPress={onArchive} /> : null}
      </KeyboardForm>
    </SafeAreaView>
  );
}
