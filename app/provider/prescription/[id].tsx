import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AlertTriangle, CheckCircle2, FileText, PenLine, Pill, Plus, Trash2 } from 'lucide-react-native';
import { FormTextInput } from '@/components/KeyboardForm';
import { Avatar, Button, ErrorNote } from '@/components/ui';
import { EmptyState, IconTile, ListRow, Panel, Screen, SearchField, SectionHeader, TopBar } from '@/components/layout';
import { PrescriptionStatusBadge } from '@/components/PrescriptionStatusBadge';
import { colors } from '@/theme/colors';
import { useAuth } from '@/contexts/AuthContext';
import { useT } from '@/i18n';
import {
  getWritingContext,
  lineIssue,
  PrescriptionWriteError,
  saveDraft,
  searchMedications,
  signIssue,
  signPrescription,
  type CatalogMedication,
  type DraftLine,
  type SignIssue,
  type WritingContext,
} from '@/services/prescriptionWriter';

type Line = DraftLine & { key: string };

let nextKey = 0;
const keyed = (l: DraftLine): Line => ({ ...l, key: `l${++nextKey}` });

/**
 * Ordonnance structurée du prestataire pour une consultation (adulte ou enfant) : brouillon, lignes de
 * médicaments, signature définitive. `id` = identifiant de la consultation.
 */
export default function ProviderPrescriptionScreen() {
  const t = useT();
  const { user } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const consultationId = typeof id === 'string' ? id : '';
  const uid = user?.id ?? '';

  const [ctx, setCtx] = useState<WritingContext | null>(null);
  const [prescriptionId, setPrescriptionId] = useState<string | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'save' | 'sign' | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CatalogMedication[]>([]);

  const errorText = (e: unknown) =>
    e instanceof PrescriptionWriteError ? e.message : t('Opération impossible pour le moment. Vérifie ta connexion et réessaie.');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const c = await getWritingContext(consultationId, uid);
      setCtx(c);
      setPrescriptionId(c.prescription?.id ?? null);
      setLines((c.prescription?.lines ?? []).map(keyed));
    } catch (e) {
      setLoadError(errorText(e));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consultationId, uid]);

  useEffect(() => {
    if (consultationId && uid) load();
    else setLoading(false);
  }, [consultationId, uid, load]);

  useEffect(() => {
    let live = true;
    if (!query.trim()) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      const found = await searchMedications(query);
      if (live) setResults(found);
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query]);

  const signed = Boolean(ctx?.prescription && ctx.prescription.status !== 'draft');

  const change = (next: Line[]) => {
    setLines(next);
    setConfirming(false);
    setMessage(null);
  };

  const addLine = (line: DraftLine) => {
    change([...lines, keyed(line)]);
    setQuery('');
    setResults([]);
  };

  const emptyLine = (name: string): DraftLine => ({ name, dosage: '', frequency: '', durationDays: null, instructions: '' });

  const edit = (key: string, patch: Partial<DraftLine>) => change(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const issueText = (issue: SignIssue) =>
    ({
      license: t("Impossible de signer : votre numéro d'Ordre (licence médicale) n'est pas renseigné dans votre profil."),
      empty: t('Veuillez ajouter au moins un médicament avant de signer.'),
      name: t('Chaque ligne doit avoir un nom de médicament.'),
      duration: t('La durée doit être un nombre entier de jours.'),
    })[issue];

  const persist = async (): Promise<string> => {
    const saved = await saveDraft({ consultationId, patientId: ctx!.patientId, doctorId: uid, prescriptionId, lines });
    setPrescriptionId(saved);
    return saved;
  };

  const onSave = async () => {
    const issue = lineIssue(lines);
    if (issue) return setMessage({ text: issueText(issue), tone: 'error' });
    setBusy('save');
    setMessage(null);
    try {
      await persist();
      setMessage({ text: t('Brouillon enregistré.'), tone: 'ok' });
    } catch (e) {
      setMessage({ text: errorText(e), tone: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const askToSign = () => {
    const issue = signIssue(ctx!.license, lines);
    if (issue) return setMessage({ text: issueText(issue), tone: 'error' });
    setMessage(null);
    setConfirming(true);
  };

  const onSign = async () => {
    setBusy('sign');
    setMessage(null);
    try {
      const saved = await persist();
      await signPrescription({ prescriptionId: saved, doctorId: uid, license: ctx!.license });
      setConfirming(false);
      await load();
      setMessage({ text: t('Ordonnance signée. Le patient est prévenu.'), tone: 'ok' });
    } catch (e) {
      setConfirming(false);
      setMessage({ text: errorText(e), tone: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const field = (line: Line, label: string, value: string, onChange: (v: string) => void, numeric = false) => (
    <View className="flex-1">
      <Text className="font-sans-semibold text-xs text-muted mb-1.5 ml-1">{label}</Text>
      <FormTextInput
        value={value}
        onChangeText={onChange}
        editable={busy === null}
        keyboardType={numeric ? 'number-pad' : 'default'}
        className="font-sans-bold text-ink"
        style={{ minHeight: 48, borderRadius: 16, paddingHorizontal: 13, fontSize: 15, backgroundColor: '#FFF7F0' }}
        placeholderTextColor={colors.muted}
        accessibilityLabel={`${label} ${line.name}`.trim()}
      />
    </View>
  );

  const header = <TopBar title={t('Ordonnance numérique')} onBack={goBack} />;
  if (loadError || !ctx) {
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

  const patientSub = [
    ctx.isChild ? t('Enfant') : t('Patient'),
    ctx.age != null ? `${ctx.age} ${t('ans')}` : null,
    ctx.isChild ? (ctx.weightKg != null ? t('Poids : {weight} kg', { weight: ctx.weightKg }) : t('Poids non renseigné.')) : null,
  ].filter(Boolean).join(' · ');
  const initials = (ctx.patientName ?? '').split(/\s+/).map((w) => w.charAt(0)).slice(0, 2).join('').toUpperCase() || '?';
  const noAllergy = ctx.allergies === '';

  return (
    <Screen form tone="provider" header={header}>
      <Panel className="mb-4">
        <View className="flex-row items-center">
          <Avatar initials={initials} size={56} />
          <View className="flex-1 ml-3">
            <Text className="font-sans-extrabold text-ink" style={{ fontSize: 17 }}>{ctx.patientName || t('Consultation pour un enfant')}</Text>
            <Text className="font-sans text-muted mt-0.5" style={{ fontSize: 13.5 }}>{patientSub}</Text>
          </View>
        </View>
        <View className="flex-row items-center mt-3.5 px-3.5 py-3" style={{ borderRadius: 18, backgroundColor: noAllergy ? '#EDF1EF' : '#FDECEC' }}>
          <AlertTriangle color={noAllergy ? colors.muted : '#B42318'} size={19} />
          <Text className="flex-1 font-sans-bold ml-2.5" style={{ color: noAllergy ? colors.body : '#B42318', fontSize: 14, lineHeight: 20 }}>
            {ctx.allergies === null
              ? t('Allergies : information indisponible. Demandez avant de prescrire.')
              : ctx.allergies
                ? t('Allergies connues : {list}', { list: ctx.allergies })
                : t('Aucune allergie renseignée.')}
          </Text>
        </View>
      </Panel>

      {ctx.prescription ? (
        <View className="flex-row items-center justify-between mb-3 px-1">
          <Text className="font-sans-bold text-ink">{ctx.prescription.number}</Text>
          <PrescriptionStatusBadge status={ctx.prescription.status} />
        </View>
      ) : null}

      {signed ? (
        <Text className="font-sans text-sm text-muted mb-3">{t('Ordonnance signée : elle ne peut plus être modifiée.')}</Text>
      ) : (
        <View className="mb-1">
          <SearchField
            className="mb-2"
            value={query}
            onChangeText={setQuery}
            editable={busy === null}
            placeholder={t('Rechercher un médicament')}
            accessibilityLabel={t('Rechercher un médicament')}
          />
          {query.trim() ? (
            <Panel style={{ paddingVertical: 4 }}>
              {results.map((m) => (
                <ListRow
                  key={m.id}
                  icon={Pill}
                  title={m.name}
                  sub={[m.activeIngredient, m.strength, m.form].filter(Boolean).join(' · ')}
                  right={<Plus color={colors.accent} size={20} />}
                  divider
                  onPress={() =>
                    addLine({
                      ...emptyLine(m.name),
                      dosage: m.strength ?? '',
                      medicationId: m.id,
                      activeIngredient: m.activeIngredient,
                      form: m.form,
                      route: m.route,
                    })
                  }
                />
              ))}
              <Pressable accessibilityRole="button" onPress={() => addLine(emptyLine(query.trim()))} className="justify-center px-1" style={{ minHeight: 52 }}>
                <Text className="font-sans-bold text-accent">{t('Ajouter « {name} » en saisie libre', { name: query.trim() })}</Text>
              </Pressable>
            </Panel>
          ) : null}
        </View>
      )}

      <SectionHeader title={t('Médicaments')} className="mt-4 mb-3" />
      {lines.length === 0 ? <Text className="font-sans text-muted mb-4">{t('Aucun médicament renseigné.')}</Text> : null}
      {lines.map((line, index) => (
        <Panel key={line.key} className="mb-3">
          <View className="flex-row items-center">
            <IconTile icon={Pill} />
            <View className="flex-1 mx-3">
              <Text className="font-sans-extrabold text-ink" style={{ fontSize: 16 }}>{`${index + 1}. ${line.name}`}</Text>
              {signed ? (
                <Text className="font-sans text-sm text-muted mt-0.5">
                  {[line.dosage, line.form, line.dosePerIntake, line.frequency, line.durationDays ? t('{days} j', { days: line.durationDays }) : null, line.totalQuantity]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              ) : line.form ? (
                <Text className="font-sans text-sm text-muted mt-0.5">{line.form}</Text>
              ) : null}
            </View>
            {signed ? null : (
              <Pressable
                onPress={() => change(lines.filter((l) => l.key !== line.key))}
                disabled={busy !== null}
                hitSlop={6}
                className="items-center justify-center"
                style={{ width: 44, height: 44 }}
                accessibilityRole="button"
                accessibilityLabel={`${t('Retirer')} ${line.name}`}
              >
                <Trash2 color="#C22020" size={20} />
              </Pressable>
            )}
          </View>
          {signed ? (
            line.instructions ? <Text className="font-sans-medium text-sm text-ink mt-2.5">{line.instructions}</Text> : null
          ) : (
            <>
              <View className="flex-row mt-3.5" style={{ gap: 9 }}>
                {field(line, t('Dosage'), line.dosage, (v) => edit(line.key, { dosage: v }))}
                {field(line, t('Fréquence'), line.frequency, (v) => edit(line.key, { frequency: v }))}
                {field(
                  line,
                  t('Durée (jours)'),
                  line.durationDays === null ? '' : String(line.durationDays),
                  (v) => {
                    const digits = v.replace(/\D/g, '').slice(0, 4);
                    edit(line.key, { durationDays: digits ? Number(digits) : null });
                  },
                  true,
                )}
              </View>
              <View className="flex-row mt-3">{field(line, t('Instructions'), line.instructions, (v) => edit(line.key, { instructions: v }))}</View>
            </>
          )}
        </Panel>
      ))}

      {message?.tone === 'error' ? <ErrorNote>{message.text}</ErrorNote> : null}
      {message?.tone === 'ok' ? (
        <View className="flex-row items-center justify-center my-3" accessibilityLiveRegion="polite">
          <CheckCircle2 color={colors.primary} size={19} />
          <Text className="font-sans-bold text-primary ml-2">{message.text}</Text>
        </View>
      ) : null}

      {signed ? null : confirming ? (
        <Panel className="mt-1">
          <Text className="font-sans-bold text-ink mb-4" style={{ fontSize: 15.5, lineHeight: 23 }}>
            {t("La signature est définitive. Signer l'ordonnance de {name} avec le n° d'Ordre {license} ?", {
              name: ctx.patientName || t('enfant'),
              license: ctx.license,
            })}
          </Text>
          <Button label={t('Confirmer la signature')} icon={PenLine} onPress={onSign} loading={busy === 'sign'} disabled={busy !== null} className="mb-2.5" />
          <Button label={t('Annuler')} variant="outline" onPress={() => setConfirming(false)} disabled={busy !== null} />
        </Panel>
      ) : (
        <View className="mt-1" style={{ gap: 10 }}>
          <Button label={t('Enregistrer le brouillon')} variant="outline" onPress={onSave} loading={busy === 'save'} disabled={busy !== null || lines.length === 0} />
          <Button label={t("Signer l'ordonnance")} arrow onPress={askToSign} disabled={busy !== null || lines.length === 0} />
        </View>
      )}
    </Screen>
  );
}
