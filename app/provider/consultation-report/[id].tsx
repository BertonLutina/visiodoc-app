import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { CheckCircle2, FileText, Mic, Pill } from 'lucide-react-native';
import { Avatar, Badge, Button, ErrorNote, Field } from '@/components/ui';
import { EmptyState, ListRow, Panel, Screen, TopBar } from '@/components/layout';
import { colors } from '@/theme/colors';
import { useAuth } from '@/contexts/AuthContext';
import { useT } from '@/i18n';
import { canWriteReport } from '@/utils/canStart';
import {
  ConsultationReportError,
  endConsultation,
  getConsultationReport,
  saveConsultationReport,
  type ConsultationReport,
  type ReportFields,
} from '@/services/consultationReport';

const fullName = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`.trim();

/**
 * Rapport du prestataire (palier 1) : notes, diagnostic et prescription en TEXTE LIBRE (colonnes `consultations.notes`,
 * `diagnosis`, `prescription`, comme le web). Saisie possible pendant ou après l'appel, sans limite de temps.
 * L'ordonnance structurée a son propre écran (`provider/prescription/[id]`). Les contenus ne sont jamais journalisés.
 */
export default function ConsultationReportScreen() {
  const t = useT();
  const { user } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const consultationId = typeof id === 'string' ? id : '';
  const uid = user?.id ?? '';

  const [report, setReport] = useState<ConsultationReport | null>(null);
  const [fields, setFields] = useState<ReportFields>({ notes: '', diagnosis: '', prescription: '' });
  const saved = useRef<ReportFields>({ notes: '', diagnosis: '', prescription: '' });
  const updatedAt = useRef<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'save' | 'end' | null>(null);
  const [message, setMessage] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null);
  const [conflict, setConflict] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setConflict(false);
    setMessage(null);
    try {
      const r = await getConsultationReport(consultationId, uid);
      const f = { notes: r.notes, diagnosis: r.diagnosis, prescription: r.prescription };
      setReport(r);
      setFields(f);
      saved.current = f;
      updatedAt.current = r.updatedAt;
    } catch (e) {
      setLoadError(e instanceof ConsultationReportError ? e.message : t('Opération impossible pour le moment. Vérifie ta connexion et réessaie.'));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consultationId, uid]);

  useEffect(() => {
    if (consultationId && uid) load();
    else setLoading(false);
  }, [consultationId, uid, load]);

  const editable = report ? canWriteReport(report.status) : false;

  const dirty =
    fields.notes !== saved.current.notes ||
    fields.diagnosis !== saved.current.diagnosis ||
    fields.prescription !== saved.current.prescription;

  const fail = (e: unknown) => {
    if (e instanceof ConsultationReportError) {
      setConflict(e.kind === 'conflict');
      setMessage({ text: e.message, tone: 'error' });
    } else {
      setMessage({ text: t('Opération impossible pour le moment. Vérifie ta connexion et réessaie.'), tone: 'error' });
    }
  };

  /** Retourne true si le rapport est à jour côté serveur. */
  const save = async (): Promise<boolean> => {
    try {
      const r = await saveConsultationReport(consultationId, uid, fields, updatedAt.current);
      updatedAt.current = r.updatedAt;
      saved.current = fields;
      return true;
    } catch (e) {
      fail(e);
      return false;
    }
  };

  const onSave = async () => {
    setBusy('save');
    setMessage(null);
    setConflict(false);
    if (await save()) {
      const hh = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setMessage({ text: t('Enregistré à {time}', { time: hh }), tone: 'ok' });
    }
    setBusy(null);
  };

  const onEnd = async () => {
    setBusy('end');
    setMessage(null);
    setConflict(false);
    try {
      if (dirty && !(await save())) return;
      const r = await endConsultation(consultationId, uid);
      updatedAt.current = r.updatedAt;
      setReport((prev) => (prev ? { ...prev, status: 'completed' } : prev));
      setMessage({ text: t('Consultation terminée.'), tone: 'ok' });
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const renderField = (label: string, field: keyof ReportFields) => (
    <Field
      label={label}
      value={fields[field]}
      onChangeText={(v) => setFields((p) => ({ ...p, [field]: v }))}
      multiline
      textAlignVertical="top"
      editable={busy === null && editable}
      style={{ minHeight: field === 'notes' ? 140 : 100 }}
      accessibilityLabel={label}
      autoCorrect
    />
  );

  const childLine = (() => {
    if (!report?.isChild) return null;
    if (!report.child) return t('Consultation pour un enfant');
    const age = report.child.age != null ? t('enfant, {age} ans', { age: report.child.age }) : t('enfant');
    return `${fullName(report.child)} (${age})`;
  })();

  const header = <TopBar title={t('Rapport de consultation')} onBack={goBack} />;
  if (loading || loadError || !report) {
    return (
      <Screen tone="provider" header={header} contentStyle={{ justifyContent: 'center' }}>
        {loading ? (
          <ActivityIndicator color={colors.accent} />
        ) : (
          <EmptyState icon={FileText} title={loadError ?? t('Consultation introuvable ou accès refusé.')}>
            <Button label={t('Réessayer')} onPress={load} />
          </EmptyState>
        )}
      </Screen>
    );
  }

  const person = report.isChild && report.child ? report.child : report.patient;
  return (
    <Screen form tone="provider" header={header}>
      <Panel className="mb-5 flex-row items-center">
        <Avatar initials={`${person.firstName.charAt(0)}${person.lastName.charAt(0)}`.toUpperCase() || '?'} size={56} />
        <View className="flex-1 mx-3">
          <Text className="font-sans-extrabold text-ink" style={{ fontSize: 17 }}>{report.isChild ? childLine : fullName(report.patient)}</Text>
          <Text className="font-sans text-muted mt-0.5" style={{ fontSize: 13.5 }}>
            {report.isChild
              ? t('Représentant : {name}', { name: fullName(report.patient) })
              : `${t('Patient')}${report.patient.age != null ? ` · ${report.patient.age} ${t('ans')}` : ''}`}
          </Text>
        </View>
        {report.status === 'completed' ? <Badge label={t('Terminée')} /> : report.status === 'in_progress' ? <Badge label={t('En cours')} tone="amber" /> : null}
      </Panel>

      {renderField(t('Notes'), 'notes')}
      {renderField(t('Diagnostic'), 'diagnosis')}
      {renderField(t('Prescription (texte libre)'), 'prescription')}

      {editable ? (
        <View className="flex-row items-center mb-4 ml-1">
          <Mic color={colors.accent} size={17} />
          <Text className="flex-1 font-sans-medium text-muted ml-2" style={{ fontSize: 13.5 }}>{t('Astuce : utilise le micro du clavier pour dicter')}</Text>
        </View>
      ) : (
        <Panel tint="warning" className="mb-4">
          <Text className="font-sans-semibold text-sm leading-5" style={{ color: '#8A3A0C' }}>
            {t("Le rapport n'est disponible que si le patient s'est connecté (consultation en cours ou terminée).")}
          </Text>
        </Panel>
      )}

      {editable ? (
        <Panel className="mb-4" style={{ paddingVertical: 4 }}>
          <ListRow
            icon={Pill}
            title={t('Ordonnance numérique')}
            disabled={busy !== null}
            onPress={() => router.push({ pathname: '/provider/prescription/[id]', params: { id: consultationId } })}
          />
        </Panel>
      ) : null}

      {message?.tone === 'error' ? <ErrorNote>{message.text}</ErrorNote> : null}
      {message?.tone === 'ok' ? (
        <View className="flex-row items-center justify-center mb-3" accessibilityLiveRegion="polite">
          <CheckCircle2 color={colors.primary} size={19} />
          <Text className="font-sans-bold text-primary ml-2">{message.text}</Text>
        </View>
      ) : null}

      {!editable ? null : conflict ? (
        <Button label={t('Recharger')} variant="outline" onPress={load} className="mb-3" />
      ) : (
        <Button
          label={t('Enregistrer')}
          variant={report.status === 'in_progress' ? 'outline' : 'primary'}
          onPress={onSave}
          loading={busy === 'save'}
          disabled={busy !== null || !dirty}
          className="mb-3"
        />
      )}
      {report.status === 'in_progress' ? (
        <Button label={t('Terminer la consultation')} arrow onPress={onEnd} loading={busy === 'end'} disabled={busy !== null || conflict} />
      ) : null}
    </Screen>
  );
}
