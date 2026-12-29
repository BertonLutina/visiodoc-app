import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Check, Plus, Stethoscope, X } from 'lucide-react-native';
import { Button, ErrorNote } from '@/components/ui';
import { BigTitle, FilledCard, Panel, Screen, SearchField, TopBar } from '@/components/layout';
import { colors } from '@/theme/colors';
import { useAuth } from '@/contexts/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { getMySpecializations, saveMySpecializations } from '@/services/providerApi';
import { dedupeSpecializations } from '@/services/specializations';
import {
  getApprovedSpecializations,
  specKey,
  suggestSpecializations,
} from '@/services/specializationCatalog';
import { SPECIALIZATIONS } from '@/config/specializations';
import { authErrorMessage } from '@/utils/authError';
import { useT } from '@/i18n';

const norm = specKey;

export default function SpecializationsScreen() {
  const t = useT();
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const { data, loading } = useAsync(() => getMySpecializations(userId), [userId]);
  const { data: catalogData } = useAsync(getApprovedSpecializations, []);
  const catalog = catalogData ?? SPECIALIZATIONS;
  const catalogKeys = useMemo(() => new Set(catalog.map(norm)), [catalog]);
  // « En attente » : hors liste officielle (proposé, pas encore accepté par l'administrateur).
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (data) setSelected(data);
  }, [data]);

  const q = norm(query);
  const results = useMemo(() => {
    const list = q ? catalog.filter((s) => norm(s).includes(q)) : catalog;
    return list.slice(0, 40);
  }, [q, catalog]);
  const isSelected = (s: string) => selected.some((x) => norm(x) === norm(s));
  const exact = catalogKeys.has(q);

  const toggle = (s: string) => {
    setErrorMsg(null);
    const value = s.trim();
    if (!value) return;
    if (isSelected(value)) setSelected([]);
    else setSelected(dedupeSpecializations([value]));
  };

  const onSave = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const saved = await saveMySpecializations(userId, selected);
      await suggestSpecializations(userId, saved, catalog);
      router.back();
    } catch (e: any) {
      setErrorMsg(e?.userFacing ? e.message : authErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen form tone="provider" header={<TopBar title={t('Spécialisation')} />}>
      <BigTitle text={t('Choisissez votre spécialisation.').replace(/\.$/, '')} lightWords={2} size={30} />

      {selected.map((s) => {
        const waiting = !catalogKeys.has(norm(s));
        return (
          <FilledCard key={s} className="mb-3" onPress={() => toggle(s)}>
            <View className="flex-row items-center">
              <Stethoscope color={colors.white} size={26} />
              <View className="flex-1 mx-3.5">
                <Text className="font-sans-extrabold text-white" style={{ fontSize: 18 }}>{s}</Text>
                {waiting ? <Text className="font-sans-semibold text-white mt-0.5" style={{ fontSize: 13 }}>{t('en attente')}</Text> : null}
              </View>
              <X color={colors.white} size={20} />
            </View>
          </FilledCard>
        );
      })}
      {!loading && selected.some((s) => !catalogKeys.has(norm(s))) ? (
        <Text className="font-sans text-muted mb-3" style={{ fontSize: 13, lineHeight: 19 }}>
          {t("La spécialisation « en attente » reste visible sur votre profil mais ne rejoint la liste officielle qu'après validation par l'administrateur.")}
        </Text>
      ) : null}
      {!loading && selected.length === 0 ? <Text className="font-sans text-sm text-muted mb-3">{t('Aucune spécialisation sélectionnée.')}</Text> : null}

      <SearchField
        value={query}
        onChangeText={setQuery}
        placeholder={t('Rechercher (ex : cardio, pédiatrie…)')}
        accessibilityLabel={t('Rechercher (ex : cardio, pédiatrie…)')}
      />

      <Panel style={{ paddingVertical: 4 }}>
        {query.trim() && !exact && !isSelected(query.trim()) ? (
          <Pressable onPress={() => {
            toggle(query.trim());
            setQuery('');
          }} accessibilityRole="button" className="flex-row items-center" style={{ minHeight: 56, borderBottomWidth: 1, borderBottomColor: colors.hairline }}>
            <Plus color={colors.accent} size={18} />
            <Text className="flex-1 font-sans-bold text-accent ml-2" numberOfLines={2}>{t('Proposer « {value} » (validation admin)', { value: query.trim() })}</Text>
          </Pressable>
        ) : null}
        {results.map((s, i) => {
          const on = isSelected(s);
          return (
            <Pressable
              key={s}
              onPress={() => toggle(s)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              className="flex-row items-center"
              style={{ minHeight: 54, borderBottomWidth: i < results.length - 1 ? 1 : 0, borderBottomColor: colors.hairline }}
            >
              <Text className={`flex-1 text-ink ${on ? 'font-sans-extrabold' : 'font-sans-medium'}`} style={{ fontSize: 15.5 }}>{s}</Text>
              {on ? <Check color={colors.accent} size={20} /> : null}
            </Pressable>
          );
        })}
        {results.length === 0 ? <Text className="font-sans text-sm text-muted py-4">{t('Aucun résultat.')}</Text> : null}
      </Panel>

      <ErrorNote className="mt-4">{errorMsg}</ErrorNote>
      <Button label={t('Enregistrer')} arrow loading={saving} onPress={onSave} className="mt-5" />
      <Button label={t('Demander un changement de spécialité')} variant="ghost" onPress={() => router.push('/provider/specialty-change')} className="mt-2" />
    </Screen>
  );
}
