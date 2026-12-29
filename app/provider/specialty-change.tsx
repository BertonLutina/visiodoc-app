import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { FormTextInput, KeyboardForm } from '@/components/KeyboardForm';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, ChevronLeft, Plus } from 'lucide-react-native';
import { Button } from '@/components/ui';
import { colors } from '@/theme/colors';
import { useAuth } from '@/contexts/AuthContext';
import { useAsync } from '@/hooks/useAsync';
import { authErrorMessage } from '@/utils/authError';
import { specKey } from '@/services/specializationCatalog';
import {
  getMyServiceTypeId,
  listMySpecialtyRequests,
  listSpecialties,
  requestSpecialtyChange,
  specialtyRequestIssue,
  specialtyRequestIssueMessage,
  type SpecialtyChoice,
  type SpecialtyRequestStatus,
} from '@/services/specialtyChange';
import { useLanguage, useT } from '@/i18n';

export default function SpecialtyChangeScreen() {
  const t = useT();
  const { code: lang } = useLanguage();
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const { data: specialties, loading } = useAsync(() => listSpecialties(lang), [lang]);
  const { data: currentId } = useAsync(() => getMyServiceTypeId(userId), [userId]);
  const [version, setVersion] = useState(0);
  const { data: requests } = useAsync(
    () => listMySpecialtyRequests(userId, specialties ?? []),
    [userId, specialties, version],
  );
  const [query, setQuery] = useState('');
  const [choice, setChoice] = useState<SpecialtyChoice | null>(null);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const q = specKey(query);
  const results = useMemo(
    () => (specialties ?? []).filter((s) => !q || specKey(s.label).includes(q)).slice(0, 40),
    [specialties, q],
  );
  const exact = (specialties ?? []).some((s) => specKey(s.label) === q);
  const currentLabel = (specialties ?? []).find((s) => s.id === currentId)?.label;
  const statusLabel: Record<SpecialtyRequestStatus, string> = {
    pending: t('En attente'),
    approved: t('Acceptée'),
    rejected: t('Refusée'),
  };

  const onSend = async () => {
    setErrorMsg(null);
    const issue = specialtyRequestIssue(choice, currentId ?? null, requests ?? []);
    if (issue) {
      setErrorMsg(specialtyRequestIssueMessage(issue));
      return;
    }
    setSending(true);
    try {
      await requestSpecialtyChange(userId, currentId ?? null, choice as SpecialtyChoice);
      setChoice(null);
      setQuery('');
      setVersion((v) => v + 1);
    } catch (e: any) {
      setErrorMsg(authErrorMessage(e));
    } finally {
      setSending(false);
    }
  };

  const isChosen = (id: string) => !!choice && 'serviceTypeId' in choice && choice.serviceTypeId === id;

  return (
    <SafeAreaView className="flex-1 bg-bg" edges={['top', 'bottom']}>
      <View className="flex-row items-center px-5 pt-2 pb-2">
        <Pressable onPress={() => router.back()} className="p-1 mr-2">
          <ChevronLeft color={colors.ink} size={26} />
        </Pressable>
        <Text className="font-sans-bold text-lg text-ink">{t('Changer de spécialité')}</Text>
      </View>

      <KeyboardForm contentContainerStyle={{ padding: 20, paddingTop: 8 }}>
        {currentLabel ? (
          <Text className="font-sans text-sm text-muted mb-1">
            {t('Votre spécialité actuelle : {value}', { value: currentLabel })}
          </Text>
        ) : null}
        <Text className="font-sans text-sm text-muted mb-4">
          {t("Votre spécialité change seulement après validation de votre demande.")}
        </Text>

        {(requests ?? []).length > 0 ? (
          <View className="bg-surface rounded-3xl border border-line mb-5 overflow-hidden">
            <Text className="font-sans-bold text-ink px-4 pt-3">{t('Vos demandes')}</Text>
            {(requests ?? []).map((r, i) => (
              <View
                key={r.id}
                className={`flex-row items-center px-4 py-3 ${i < (requests ?? []).length - 1 ? 'border-b border-line' : ''}`}
              >
                <Text className="font-sans text-ink flex-1 mr-3" numberOfLines={2}>
                  {r.label}
                </Text>
                <Text
                  className={`font-sans-semibold text-xs ${r.status === 'approved' ? 'text-primary' : r.status === 'rejected' ? 'text-danger' : 'text-muted'}`}
                >
                  {statusLabel[r.status]}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        <FormTextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('Rechercher (ex : cardio, pédiatrie…)')}
          placeholderTextColor={colors.muted}
          autoCorrect={false}
          className="rounded-2xl px-4 py-3.5 text-base text-ink bg-surface mb-3"
          style={{ borderWidth: 1, borderColor: colors.line, fontFamily: 'Mulish_400Regular' }}
        />

        <View className="bg-surface rounded-3xl border border-line overflow-hidden">
          {query.trim() && !exact ? (
            <Pressable
              onPress={() => setChoice({ label: query.trim() })}
              className="flex-row items-center px-4 py-3.5 border-b border-line"
            >
              <Plus color={colors.accent} size={16} />
              <Text className="font-sans-semibold text-accent ml-2 flex-1" numberOfLines={1}>
                {t('Proposer « {value} » (validation admin)', { value: query.trim() })}
              </Text>
              {choice && 'label' in choice && choice.label === query.trim() ? <Check color={colors.accent} size={18} /> : null}
            </Pressable>
          ) : null}
          {results.map((s, i) => (
            <Pressable
              key={s.id}
              onPress={() => setChoice({ serviceTypeId: s.id })}
              className={`flex-row items-center px-4 py-3.5 ${i < results.length - 1 ? 'border-b border-line' : ''}`}
            >
              <Text className={`flex-1 ${isChosen(s.id) ? 'font-sans-bold text-ink' : 'font-sans text-ink'}`}>{s.label}</Text>
              {isChosen(s.id) ? <Check color={colors.accent} size={18} /> : null}
            </Pressable>
          ))}
          {!loading && results.length === 0 && !query.trim() ? (
            <Text className="font-sans text-sm text-muted px-4 py-4">{t('Aucun résultat.')}</Text>
          ) : null}
        </View>

        {errorMsg ? (
          <View className="bg-red-50 rounded-2xl px-4 py-3 mt-4">
            <Text className="font-sans-medium text-sm text-danger text-center">{errorMsg}</Text>
          </View>
        ) : null}

        <Button label={t('Envoyer la demande')} variant="accent" loading={sending} onPress={onSend} className="mt-5" />
      </KeyboardForm>
    </SafeAreaView>
  );
}
