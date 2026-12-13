import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft, Trash2 } from 'lucide-react-native';
import { Button, Card, SectionTitle } from '@/components/ui';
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

const inputClass = 'border border-line rounded-2xl bg-surface px-4 py-2.5 font-sans text-ink text-base';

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
    <View className="mt-2">
      <Text className="font-sans text-xs text-muted mb-1">{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        editable={busy === null}
        keyboardType={numeric ? 'number-pad' : 'default'}
        className={inputClass}
        placeholderTextColor={colors.muted}
        accessibilityLabel={`${label} ${line.name}`.trim()}
      />
    </View>
  );

  return (
    <SafeAreaView className="flex-1 bg-bg" edges={['top']}>
      <View className="flex-row items-center px-5 pt-2 pb-2">
        <Pressable onPress={goBack} className="p-1 mr-2" accessibilityRole="button" accessibilityLabel={t('Retour')}>
          <ChevronLeft color={colors.ink} size={26} />
        </Pressable>
        <Text className="font-sans-bold text-lg text-ink">{t('Ordonnance numérique')}</Text>
      </View>

      {loading && !ctx ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : loadError || !ctx ? (
        <View className="flex-1 items-center justify-center px-8">
          <Text className="font-sans text-ink text-center">{loadError ?? t('Consultation introuvable ou accès refusé.')}</Text>
          <Pressable onPress={load} className="mt-4 rounded-full bg-primary px-6 py-3" accessibilityRole="button">
            <Text className="text-white font-sans-bold">{t('Réessayer')}</Text>
          </Pressable>
        </View>
      ) : (
        <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 8 }} keyboardShouldPersistTaps="handled">
            <Card className="mb-3">
              <Text className="font-sans text-xs text-muted">{ctx.isChild ? t('Enfant') : t('Patient')}</Text>
              <Text className="font-sans-bold text-ink mt-0.5">
                {ctx.patientName || t('Consultation pour un enfant')}
                {ctx.age != null ? ` · ${ctx.age} ${t('ans')}` : ''}
              </Text>
              {ctx.isChild ? (
                <Text className="font-sans text-xs text-muted mt-1">
                  {ctx.weightKg != null ? t('Poids : {weight} kg', { weight: ctx.weightKg }) : t('Poids non renseigné.')}
                </Text>
              ) : null}
              <Text className={`font-sans-semibold text-sm mt-2 ${ctx.allergies === '' ? 'text-muted' : 'text-danger'}`}>
                {ctx.allergies === null
                  ? t('Allergies : information indisponible. Demandez avant de prescrire.')
                  : ctx.allergies
                    ? t('Allergies connues : {list}', { list: ctx.allergies })
                    : t('Aucune allergie renseignée.')}
              </Text>
            </Card>

            {ctx.prescription ? (
              <View className="flex-row items-center justify-between mb-3">
                <Text className="font-sans-bold text-ink">{ctx.prescription.number}</Text>
                <PrescriptionStatusBadge status={ctx.prescription.status} />
              </View>
            ) : null}

            {signed ? (
              <Text className="font-sans text-xs text-muted mb-3">{t('Ordonnance signée : elle ne peut plus être modifiée.')}</Text>
            ) : (
              <View className="mb-3">
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  editable={busy === null}
                  placeholder={t('Rechercher un médicament')}
                  placeholderTextColor={colors.muted}
                  accessibilityLabel={t('Rechercher un médicament')}
                  className={inputClass}
                />
                {results.map((m) => (
                  <Pressable
                    key={m.id}
                    accessibilityRole="button"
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
                    className="border-b border-line py-2.5 px-1"
                  >
                    <Text className="font-sans-semibold text-ink">{m.name}</Text>
                    <Text className="font-sans text-xs text-muted">{[m.activeIngredient, m.strength, m.form].filter(Boolean).join(' · ')}</Text>
                  </Pressable>
                ))}
                {query.trim() ? (
                  <Pressable accessibilityRole="button" onPress={() => addLine(emptyLine(query.trim()))} className="py-2.5 px-1">
                    <Text className="font-sans-semibold text-primary">{t('Ajouter « {name} » en saisie libre', { name: query.trim() })}</Text>
                  </Pressable>
                ) : null}
              </View>
            )}

            <SectionTitle>{t('Médicaments')}</SectionTitle>
            {lines.length === 0 ? <Text className="font-sans text-muted mb-3">{t('Aucun médicament renseigné.')}</Text> : null}
            {lines.map((line, index) =>
              signed ? (
                <Card key={line.key} className="mb-3">
                  <Text className="font-sans-bold text-ink">{`${index + 1}. ${line.name}`}</Text>
                  <Text className="font-sans text-sm text-muted mt-1">
                    {[line.dosage, line.form, line.dosePerIntake, line.frequency, line.durationDays ? t('{days} j', { days: line.durationDays }) : null, line.totalQuantity]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                  {line.instructions ? <Text className="font-sans text-sm text-ink mt-1">{line.instructions}</Text> : null}
                </Card>
              ) : (
                <Card key={line.key} className="mb-3">
                  <View className="flex-row items-center justify-between">
                    <Text className="font-sans-bold text-ink flex-1 mr-2">{`${index + 1}. ${line.name}`}</Text>
                    <Pressable
                      onPress={() => change(lines.filter((l) => l.key !== line.key))}
                      disabled={busy !== null}
                      className="p-1"
                      accessibilityRole="button"
                      accessibilityLabel={`${t('Retirer')} ${line.name}`}
                    >
                      <Trash2 color={colors.muted} size={18} />
                    </Pressable>
                  </View>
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
                  {field(line, t('Instructions'), line.instructions, (v) => edit(line.key, { instructions: v }))}
                </Card>
              ),
            )}

            {message ? (
              <Text className={`font-sans mb-3 ${message.tone === 'error' ? 'text-danger' : 'text-ink'}`} accessibilityLiveRegion="polite">
                {message.text}
              </Text>
            ) : null}

            {signed ? null : confirming ? (
              <Card className="mb-3">
                <Text className="font-sans-semibold text-ink mb-3">
                  {t("La signature est définitive. Signer l'ordonnance de {name} avec le n° d'Ordre {license} ?", {
                    name: ctx.patientName || t('enfant'),
                    license: ctx.license,
                  })}
                </Text>
                <Button label={t('Confirmer la signature')} variant="accent" onPress={onSign} loading={busy === 'sign'} disabled={busy !== null} className="mb-2" />
                <Button label={t('Annuler')} variant="outline" onPress={() => setConfirming(false)} disabled={busy !== null} />
              </Card>
            ) : (
              <>
                <Button label={t('Enregistrer le brouillon')} variant="outline" onPress={onSave} loading={busy === 'save'} disabled={busy !== null || lines.length === 0} className="mb-3" />
                <Button label={t("Signer l'ordonnance")} variant="accent" onPress={askToSign} disabled={busy !== null || lines.length === 0} />
              </>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}
