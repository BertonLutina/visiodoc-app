import React, { useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as WebBrowser from 'expo-web-browser';
import { CheckCircle2, ChevronLeft, CircleDashed, XCircle } from 'lucide-react-native';
import { Button } from '@/components/ui';
import { colors } from '@/theme/colors';
import { appLocale, useT } from '@/i18n';
import { useAuth } from '@/contexts/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import {
  DocumentUploadError,
  VALIDATION_EMAIL,
  getProviderDocumentUrl,
  listProviderOnboardingDocuments,
  receivedCount,
  uploadProviderDocument,
  type DocumentType,
  type OnboardingDocument,
  type PickedDocument,
} from '@/services/providerDocuments';
import { docsWhatsappMessage, sendProviderDocsWhatsapp } from '@/services/providerDocsWhatsapp';

const LABELS: Record<DocumentType, string> = {
  identity: 'Pièce d’identité',
  diploma: 'Preuve du diplôme',
  order_registration: 'Preuve d’inscription à l’Ordre des Médecins',
};
const HINTS: Partial<Record<DocumentType, string>> = {
  identity: 'Une au choix : passeport, carte nationale d’identité (recto et verso), permis de conduire ou carte d’électeur RDC.',
};

function StatusPill({ doc }: { doc: OnboardingDocument }) {
  const t = useT();
  if (doc.status === 'received') {
    const date = doc.receivedAt ? new Date(doc.receivedAt).toLocaleDateString(appLocale(), { day: 'numeric', month: 'long', year: 'numeric' }) : '';
    return (
      <View className="flex-row items-center">
        <CheckCircle2 color={colors.primary} size={16} />
        <Text className="font-sans-semibold text-sm text-primary ml-1.5">{date ? t('Reçu le {date}', { date }) : t('Reçu')}</Text>
      </View>
    );
  }
  if (doc.status === 'refused') {
    return (
      <View>
        <View className="flex-row items-center">
          <XCircle color={colors.danger} size={16} />
          <Text className="font-sans-semibold text-sm text-danger ml-1.5">{t('Refusé')}</Text>
        </View>
        {doc.refusalReason ? <Text className="font-sans text-sm text-danger mt-1">{doc.refusalReason}</Text> : null}
      </View>
    );
  }
  return (
    <View className="flex-row items-center">
      <CircleDashed color={colors.muted} size={16} />
      <Text className="font-sans-semibold text-sm text-muted ml-1.5">{t('Manquant')}</Text>
    </View>
  );
}

export default function ProviderDocuments() {
  const t = useT();
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const { data, loading, error, refresh: reload } = useAsync(() => listProviderOnboardingDocuments(userId), [userId]);
  const [busy, setBusy] = useState<DocumentType | null>(null);
  const [errors, setErrors] = useState<Partial<Record<DocumentType, string>>>({});
  const [whatsapp, setWhatsapp] = useState<string | null>(null);

  const send = async (type: DocumentType, file: PickedDocument) => {
    setBusy(type);
    setErrors((e) => ({ ...e, [type]: undefined }));
    try {
      await uploadProviderDocument(type, file);
      await reload();
    } catch (e) {
      setErrors((prev) => ({ ...prev, [type]: e instanceof DocumentUploadError ? e.message : t('Une erreur est survenue. Réessaie.') }));
    } finally {
      // Pièce d'identité : aucune copie ne reste sur l'appareil après l'envoi (réussi ou non).
      FileSystem.deleteAsync(file.uri, { idempotent: true }).catch(() => {});
      setBusy(null);
    }
  };

  const takePhoto = async (type: DocumentType) => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(t('Autorise l’appareil photo pour photographier ton document.'));
      return;
    }
    // Aucune copie dans la galerie : la photo reste dans le cache de l'app (supprimée après l'envoi).
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (result.canceled || !result.assets[0]) return;
    const a = result.assets[0];
    await send(type, { uri: a.uri, name: a.fileName ?? `document-${Date.now()}.jpg`, mimeType: a.mimeType ?? 'image/jpeg', size: a.fileSize ?? null });
  };

  const pickFile = async (type: DocumentType) => {
    const result = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/jpeg', 'image/png'], copyToCacheDirectory: true });
    if (result.canceled || !result.assets[0]) return;
    const a = result.assets[0];
    await send(type, { uri: a.uri, name: a.name, mimeType: a.mimeType ?? 'application/octet-stream', size: a.size ?? null });
  };

  const view = async (type: DocumentType) => {
    try {
      await WebBrowser.openBrowserAsync(await getProviderDocumentUrl(type));
    } catch {
      setErrors((e) => ({ ...e, [type]: t('Une erreur est survenue. Réessaie.') }));
    }
  };

  const askWhatsapp = async () => {
    setWhatsapp(null);
    setWhatsapp(docsWhatsappMessage(await sendProviderDocsWhatsapp()));
  };

  const docs = data ?? [];
  return (
    <SafeAreaView className="flex-1 bg-bg" edges={['top']}>
      <View className="flex-row items-center px-5 pt-2 pb-3">
        <Pressable onPress={() => router.back()} hitSlop={10} className="mr-2">
          <ChevronLeft color={colors.ink} size={26} />
        </Pressable>
        <Text className="font-serif-bold text-2xl text-ink">{t('Mon dossier')}</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
        <Text className="font-sans text-base text-muted mb-1">
          {t('Pour valider ton compte, nous avons besoin de ces documents.')}
        </Text>
        {data ? (
          <Text className="font-sans-bold text-ink mb-4" accessibilityLiveRegion="polite">
            {t('{count} sur 3 reçu', { count: receivedCount(docs) })}
          </Text>
        ) : null}

        {loading && !data ? <ActivityIndicator color={colors.primary} className="my-6" /> : null}
        {error && !data ? (
          <View className="my-4">
            <Text className="font-sans text-danger mb-3">{t('Impossible de charger tes documents. Réessaie.')}</Text>
            <Button label={t('Réessayer')} variant="outline" onPress={reload} />
          </View>
        ) : null}

        {docs.map((doc) => (
          <View key={doc.documentType} className="bg-surface rounded-3xl border border-line p-4 mb-3">
            <Text className="font-sans-bold text-ink text-base mb-1">{t(LABELS[doc.documentType])}</Text>
            {HINTS[doc.documentType] ? <Text className="font-sans text-xs text-muted mb-2">{t(HINTS[doc.documentType]!)}</Text> : null}
            <StatusPill doc={doc} />
            {errors[doc.documentType] ? (
              <Text className="font-sans-semibold text-sm text-danger mt-2" accessibilityRole="alert">{errors[doc.documentType]}</Text>
            ) : null}
            {busy === doc.documentType ? (
              <ActivityIndicator color={colors.primary} className="mt-3" />
            ) : (
              <View className="mt-3">
                <View className="flex-row">
                  <Button label={t('Prendre une photo')} variant="outline" onPress={() => takePhoto(doc.documentType)} className="flex-1 mr-2" />
                  <Button label={t('Choisir un fichier')} variant="outline" onPress={() => pickFile(doc.documentType)} className="flex-1 ml-2" />
                </View>
                {doc.status === 'received' ? (
                  <Pressable onPress={() => view(doc.documentType)} className="mt-3">
                    <Text className="font-sans-semibold text-sm text-primary underline">{t('Voir le document envoyé')}</Text>
                  </Pressable>
                ) : null}
              </View>
            )}
          </View>
        ))}

        <Text className="font-sans text-xs text-muted mt-2">{t('PDF, JPEG ou PNG, 5 Mo maximum. Les photos ne sont pas enregistrées dans ta galerie.')}</Text>

        <Pressable onPress={askWhatsapp} className="mt-5">
          <Text className="font-sans-semibold text-sm text-primary underline">{t('Recevoir la liste sur WhatsApp')}</Text>
        </Pressable>
        {whatsapp ? <Text className="font-sans text-sm text-muted mt-2" accessibilityLiveRegion="polite">{whatsapp}</Text> : null}

        <Pressable
          onPress={() => Linking.openURL(`mailto:${VALIDATION_EMAIL}?subject=${encodeURIComponent(`Documents de ${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim())}`)}
          className="mt-4"
        >
          <Text className="font-sans text-sm text-muted">
            {t('Une question ? Écris-nous à')} <Text className="text-primary underline">{VALIDATION_EMAIL}</Text>
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
