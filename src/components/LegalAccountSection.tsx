import React, { useState } from 'react';
import { ActivityIndicator, Alert } from 'react-native';
import { router } from 'expo-router';
import { Download, FileText, Shield, ShieldOff, Trash2 } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { ListGroup, ListRow, SectionHeader } from '@/components/layout';
import { useAuth } from '@/contexts/AuthContext';
import { useT } from '@/i18n';
import {
  exportMyData,
  requestAccountDeletion,
  shareExport,
  withdrawHealthConsent,
} from '@/services/legal';
import { legalDocHref, type LegalDocSlug } from '@/config/legalDocuments';

export const SUPPORT_EMAIL = 'support@visiodoc.app';

/**
 * Infos légales (écrans de lecture internes) + droits sur les données (MOB-1811-6) :
 * export, demande de suppression (traitée par l'équipe sous 30 jours, rien n'est effacé tout de suite) et,
 * pour un patient, retrait du consentement santé (sans déconnexion).
 */
export function LegalAccountSection() {
  const t = useT();
  const { user } = useAuth();
  const [busy, setBusy] = useState<'export' | 'delete' | 'withdraw' | null>(null);

  const rows: { icon: typeof FileText; label: string; slug: LegalDocSlug }[] = [
    { icon: FileText, label: "Conditions d'utilisation", slug: 'cgu-patient' },
    { icon: Shield, label: 'Confidentialité', slug: 'confidentialite' },
    { icon: FileText, label: 'Mentions légales', slug: 'mentions' },
  ];

  const run = async (kind: 'export' | 'delete' | 'withdraw', task: () => Promise<void>) => {
    setBusy(kind);
    try {
      await task();
    } catch (e: any) {
      Alert.alert(t('Une erreur est survenue. Réessaie.'), e?.message ?? '');
    } finally {
      setBusy(null);
    }
  };

  const doExport = () =>
    run('export', async () => {
      await shareExport(await exportMyData());
    });

  const askDelete = () =>
    Alert.alert(
      t('Demander la suppression de mon compte'),
      t(
        "Votre demande sera traitée par notre équipe sous 30 jours. Rien n'est effacé tout de suite : votre compte reste utilisable jusqu'au traitement de la demande.",
      ),
      [
        { text: t('Annuler'), style: 'cancel' },
        {
          text: t('Envoyer la demande'),
          style: 'destructive',
          onPress: () =>
            run('delete', async () => {
              const outcome = await requestAccountDeletion();
              Alert.alert(
                outcome === 'already_pending'
                  ? t('Une demande est déjà en cours.')
                  : t('Demande envoyée. Elle sera traitée sous 30 jours.'),
              );
            }),
        },
      ],
    );

  const askWithdraw = () =>
    Alert.alert(
      t('Retirer mon consentement santé'),
      t(
        "Visiodoc ne pourra plus traiter vos données de santé pour vos consultations. Vous pourrez rester connecté, mais prendre ou suivre une consultation peut devenir impossible tant que vous n'aurez pas donné de nouveau votre consentement.",
      ),
      [
        { text: t('Annuler'), style: 'cancel' },
        {
          text: t('Retirer'),
          style: 'destructive',
          onPress: () =>
            run('withdraw', async () => {
              const count = await withdrawHealthConsent();
              Alert.alert(count > 0 ? t('Votre consentement santé a été retiré.') : t('Aucun consentement santé actif à retirer.'));
            }),
        },
      ],
    );

  const actions = [
    { key: 'export' as const, icon: Download, label: 'Exporter mes données', onPress: doExport, danger: false },
    ...(user?.role === 'patient'
      ? [{ key: 'withdraw' as const, icon: ShieldOff, label: 'Retirer mon consentement santé', onPress: askWithdraw, danger: false }]
      : []),
    { key: 'delete' as const, icon: Trash2, label: 'Demander la suppression de mon compte', onPress: askDelete, danger: true },
  ];

  return (
    <>
      <SectionHeader title={t('Informations légales')} />
      <ListGroup>
        {rows.map((r) => (
          <ListRow key={r.slug} icon={r.icon} title={t(r.label)} onPress={() => router.push(legalDocHref(r.slug))} />
        ))}
        {actions.map((a) => (
          <ListRow
            key={a.key}
            icon={a.icon}
            title={t(a.label)}
            danger={a.danger}
            disabled={busy !== null}
            onPress={a.onPress}
            right={busy === a.key ? <ActivityIndicator color={colors.muted} /> : undefined}
          />
        ))}
      </ListGroup>
    </>
  );
}
