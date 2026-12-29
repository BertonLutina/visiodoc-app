import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Check, Clock, Plus, Stethoscope } from 'lucide-react-native';
import { Badge, Button, ErrorNote } from '@/components/ui';
import { IconTile, ListGroup, ListRow, Panel, Screen, SearchField, SectionHeader, TopBar } from '@/components/layout';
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
    <Screen form tone="provider" header={<TopBar title={t('Changer de spécialité')} />}>
      <Panel className="mb-4 flex-row items-center">
        <IconTile icon={Stethoscope} />
        <View className="flex-1 ml-3">
          {currentLabel ? (
            <Text className="font-sans-extrabold text-ink mb-1" style={{ fontSize: 15.5, lineHeight: 21 }}>{t('Votre spécialité actuelle : {value}', { value: currentLabel })}</Text>
          ) : null}
          <Text className="font-sans text-muted" style={{ fontSize: 13.5, lineHeight: 19 }}>{t("Votre spécialité change seulement après validation de votre demande.")}</Text>
        </View>
      </Panel>

      <SearchField
        value={query}
        onChangeText={setQuery}
        placeholder={t('Rechercher (ex : cardio, pédiatrie…)')}
        accessibilityLabel={t('Rechercher (ex : cardio, pédiatrie…)')}
      />

      <Panel style={{ paddingVertical: 4 }}>
        {query.trim() && !exact ? (
          <Pressable onPress={() => setChoice({ label: query.trim() })} accessibilityRole="button" className="flex-row items-center" style={{ minHeight: 56, borderBottomWidth: 1, borderBottomColor: colors.hairline }}>
            <Plus color={colors.accent} size={18} />
            <Text className="flex-1 font-sans-bold text-accent ml-2" numberOfLines={2}>{t('Proposer « {value} » (validation admin)', { value: query.trim() })}</Text>
            {choice && 'label' in choice && choice.label === query.trim() ? <Check color={colors.accent} size={20} /> : null}
          </Pressable>
        ) : null}
        {results.map((s, i) => (
          <Pressable
            key={s.id}
            onPress={() => setChoice({ serviceTypeId: s.id })}
            accessibilityRole="radio"
            accessibilityState={{ selected: isChosen(s.id) }}
            className="flex-row items-center"
            style={{ minHeight: 54, borderBottomWidth: i < results.length - 1 ? 1 : 0, borderBottomColor: colors.hairline }}
          >
            <Text className={`flex-1 text-ink ${isChosen(s.id) ? 'font-sans-extrabold' : 'font-sans-medium'}`} style={{ fontSize: 15.5 }}>{s.label}</Text>
            {isChosen(s.id) ? <Check color={colors.accent} size={20} /> : null}
          </Pressable>
        ))}
        {!loading && results.length === 0 && !query.trim() ? <Text className="font-sans text-sm text-muted py-4">{t('Aucun résultat.')}</Text> : null}
      </Panel>

      <ErrorNote className="mt-4">{errorMsg}</ErrorNote>
      <Button label={t('Envoyer la demande')} arrow loading={sending} onPress={onSend} className="mt-5" />

      {(requests ?? []).length > 0 ? (
        <>
          <SectionHeader title={t('Vos demandes')} className="mt-7 mb-3" />
          <ListGroup>
            {(requests ?? []).map((r) => (
              <ListRow
                key={r.id}
                icon={Clock}
                title={r.label}
                right={<Badge label={statusLabel[r.status]} tone={r.status === 'approved' ? 'green' : r.status === 'rejected' ? 'red' : 'amber'} />}
              />
            ))}
          </ListGroup>
        </>
      ) : null}
    </Screen>
  );
}
