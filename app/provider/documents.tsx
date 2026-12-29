import React, { useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as WebBrowser from 'expo-web-browser';
import { Camera, Check, Eye, FileText, MessageCircle, Upload } from 'lucide-react-native';
import { Badge, Button, ErrorNote } from '@/components/ui';
import { IconTile, Panel, Ring, Screen, TopBar } from '@/components/layout';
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

function StatusBadge({ doc }: { doc: OnboardingDocument }) {
  const t = useT();
  if (doc.status === 'received') return <Badge label={t('Reçu')} />;
  if (doc.status === 'refused') return <Badge label={t('Refusé')} tone="red" />;
  return <Badge label={t('Manquant')} tone="amber" />;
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
  const count = receivedCount(docs);
  return (
    <Screen tone="provider" header={<TopBar title={t('Mon dossier')} />}>
      <Panel className="mb-3 flex-row items-center">
        <Ring value={data ? (count / 3) * 100 : 0} size={92}>
          <Text className="font-sans-extrabold text-ink" style={{ fontSize: 18 }}>{data ? `${count} / 3` : '—'}</Text>
        </Ring>
        <View className="flex-1 ml-4">
          {data ? (
            <Text className="font-sans-extrabold text-ink" style={{ fontSize: 17 }} accessibilityLiveRegion="polite">{t('{count} sur 3 reçu', { count })}</Text>
          ) : null}
          <Text className="font-sans text-muted mt-1" style={{ fontSize: 14, lineHeight: 20 }}>{t('Pour valider ton compte, nous avons besoin de ces documents.')}</Text>
        </View>
      </Panel>

      {loading && !data ? <ActivityIndicator color={colors.accent} style={{ marginVertical: 24 }} /> : null}
      {error && !data ? (
        <View className="my-3">
          <ErrorNote>{t('Impossible de charger tes documents. Réessaie.')}</ErrorNote>
          <Button label={t('Réessayer')} variant="outline" onPress={reload} />
        </View>
      ) : null}

      {docs.map((doc) => {
        const received = doc.status === 'received';
        const date = received && doc.receivedAt ? new Date(doc.receivedAt).toLocaleDateString(appLocale(), { day: 'numeric', month: 'long', year: 'numeric' }) : '';
        return (
          <Panel key={doc.documentType} className="mb-3">
            <View className="flex-row items-center">
              <IconTile icon={received ? Check : FileText} color={received ? colors.primary : undefined} bg={received ? '#E1F5EE' : undefined} danger={doc.status === 'refused'} />
              <View className="flex-1 mx-3">
                <Text className="font-sans-extrabold text-ink" style={{ fontSize: 15.5, lineHeight: 20 }}>{t(LABELS[doc.documentType])}</Text>
                {date ? <Text className="font-sans text-muted mt-0.5" style={{ fontSize: 13 }}>{t('Reçu le {date}', { date })}</Text> : null}
              </View>
              <View><StatusBadge doc={doc} /></View>
            </View>
            {HINTS[doc.documentType] ? <Text className="font-sans text-muted mt-3" style={{ fontSize: 13, lineHeight: 19 }}>{t(HINTS[doc.documentType]!)}</Text> : null}
            {doc.status === 'refused' && doc.refusalReason ? <Text className="font-sans-semibold text-sm text-danger mt-2">{doc.refusalReason}</Text> : null}
            {errors[doc.documentType] ? <ErrorNote className="mt-3">{errors[doc.documentType]}</ErrorNote> : null}
            {busy === doc.documentType ? (
              <ActivityIndicator color={colors.accent} className="mt-4" />
            ) : (
              <>
                <View className="mt-3.5" style={{ gap: 9 }}>
                  <Button small icon={Camera} label={t('Prendre une photo')} variant={received ? 'outline' : 'primary'} onPress={() => takePhoto(doc.documentType)} />
                  <Button small icon={Upload} label={t('Choisir un fichier')} variant="outline" onPress={() => pickFile(doc.documentType)} />
                </View>
                {received ? <Button small variant="ghost" icon={Eye} label={t('Voir le document envoyé')} onPress={() => view(doc.documentType)} className="mt-1" /> : null}
              </>
            )}
          </Panel>
        );
      })}

      <Text className="font-sans text-muted mt-1 mb-4" style={{ fontSize: 13, lineHeight: 19 }}>{t('PDF, JPEG ou PNG, 5 Mo maximum. Les photos ne sont pas enregistrées dans ta galerie.')}</Text>

      <Button label={t('Recevoir la liste sur WhatsApp')} variant="outline" icon={MessageCircle} onPress={askWhatsapp} />
      {whatsapp ? <Text className="font-sans-semibold text-sm text-ink text-center mt-3" accessibilityLiveRegion="polite">{whatsapp}</Text> : null}

      <Pressable
        onPress={() => Linking.openURL(`mailto:${VALIDATION_EMAIL}?subject=${encodeURIComponent(`Documents de ${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim())}`)}
        accessibilityRole="link"
        className="mt-3 items-center justify-center"
        style={{ minHeight: 48 }}
      >
        <Text className="font-sans text-sm text-muted text-center">
          {t('Une question ? Écris-nous à')} <Text className="font-sans-bold text-accent">{VALIDATION_EMAIL}</Text>
        </Text>
      </Pressable>
    </Screen>
  );
}
