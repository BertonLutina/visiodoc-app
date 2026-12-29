import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Switch,
  Text,
  View,
} from 'react-native';
import { CalendarDays, CalendarOff, CalendarRange, Clock, Info, Plus, X } from 'lucide-react-native';
import { KeyboardForm, KeyboardSheet } from '@/components/KeyboardForm';
import { Button, ErrorNote, Field, FieldLabel } from '@/components/ui';
import { BigTitle, Chips, EmptyState, IconButton, IconTile, Panel, Screen, TopBar } from '@/components/layout';
import { AddLink, PickBox, TrashButton } from '@/components/PickBox';
import { SlotGrid } from '@/components/SlotGrid';
import { AvailabilityTabs } from '@/components/AvailabilityTabs';
import { MonthCalendar } from '@/components/MonthCalendar';
import { colors } from '@/theme/colors';
import { useAuth } from '@/contexts/AuthContext';
import { currentProvider } from '@/data/mockProvider';
import { useAsync } from '@/hooks/useAsync';
import {
  deleteOverrides,
  getOverrides,
  saveOverride,
  saveUnavailableDates,
  type OverrideInput,
} from '@/services/providerApi';
import { TIME_OPTIONS, hasOverlappingRanges, toDateKey, toMinutes } from '@/utils/availability';
import { MAX_EXCEPTION_DAYS, groupExceptions, periodDates, type ExceptionEntry } from '@/utils/exceptions';
import { appLocale, useT } from '@/i18n';
import type { DayStatus } from '@/services/availabilityEngine';

type Range = { start: string; end: string };
type Mode = 'day' | 'period';
type TimePick = { range: number; which: 'start' | 'end' };

const DEFAULT_RANGES: Range[] = [{ start: '09:00', end: '17:00' }];

const parseKey = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export default function AvailabilityExceptions() {
  const t = useT();
  const { user } = useAuth();
  const uid = user?.id ?? currentProvider.id;
  const today = useMemo(() => new Date(), []);
  const todayKey = toDateKey(today);

  const { data: overrides, loading, error: loadError, reload } = useAsync(() => getOverrides(uid), [uid]);

  // Formulaire
  const [formOpen, setFormOpen] = useState(false);
  const [mode, setMode] = useState<Mode>('day');
  const [startDate, setStartDate] = useState<string | null>(null);
  const [endDate, setEndDate] = useState<string | null>(null);
  const [activeField, setActiveField] = useState<'start' | 'end'>('start');
  const [reason, setReason] = useState('');
  const [allDay, setAllDay] = useState(true);
  const [ranges, setRanges] = useState<Range[]>(DEFAULT_RANGES);
  const [picking, setPicking] = useState<TimePick | null>(null);
  const [calendar, setCalendar] = useState({ year: today.getFullYear(), month: today.getMonth() + 1 });
  const [saving, setSaving] = useState(false);

  const entries = useMemo(
    () => groupExceptions(overrides ?? []).filter((e) => e.end >= todayKey),
    [overrides, todayKey],
  );

  const maxDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3650);
    return d;
  }, []);

  const formatDay = (key: string, withYear = true) =>
    parseKey(key).toLocaleDateString(appLocale(), {
      day: 'numeric',
      month: 'long',
      ...(withYear ? { year: 'numeric' as const } : {}),
    });

  const entryTitle = (e: ExceptionEntry) =>
    e.start === e.end ? formatDay(e.start) : `${formatDay(e.start, false)} → ${formatDay(e.end)}`;

  const resetForm = () => {
    setMode('day');
    setStartDate(null);
    setEndDate(null);
    setActiveField('start');
    setReason('');
    setAllDay(true);
    setRanges(DEFAULT_RANGES);
    setPicking(null);
    setCalendar({ year: today.getFullYear(), month: today.getMonth() + 1 });
  };

  const openNew = () => {
    resetForm();
    setFormOpen(true);
  };

  /** Une date seule (jour indisponible ou horaires modifiés) se rouvre pour modification. */
  const openEdit = (e: ExceptionEntry) => {
    if (e.dates.length !== 1) return;
    resetForm();
    setStartDate(e.start);
    setReason(e.reason ?? '');
    setAllDay(e.kind === 'unavailable');
    if (e.kind === 'custom' && e.ranges.length) {
      setRanges(e.ranges.map((r) => ({ start: r.startTime, end: r.endTime })));
    }
    const d = parseKey(e.start);
    setCalendar({ year: d.getFullYear(), month: d.getMonth() + 1 });
    setFormOpen(true);
  };

  const closeForm = () => {
    if (saving) return;
    setFormOpen(false);
    setPicking(null);
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setEndDate(null);
    setActiveField('start');
    if (next === 'period') setAllDay(true);
  };

  const onSelectDate = (key: string) => {
    if (mode === 'day') {
      setStartDate(key);
      return;
    }
    if (activeField === 'start') {
      setStartDate(key);
      if (endDate && endDate < key) setEndDate(null);
      setActiveField('end');
    } else {
      if (startDate && key < startDate) {
        setEndDate(startDate);
        setStartDate(key);
      } else {
        setEndDate(key);
      }
    }
  };

  const rangeKeys = useMemo(() => {
    if (mode !== 'period' || !startDate || !endDate) return new Set<string>();
    return new Set(periodDates(startDate, endDate));
  }, [mode, startDate, endDate]);

  const calendarStatus = useMemo(() => {
    const m: Record<string, DayStatus> = {};
    for (const o of overrides ?? []) m[o.date] = o.isAvailable ? 'available' : 'unavailable';
    return m;
  }, [overrides]);

  const selectedKey = mode === 'day' ? startDate : activeField === 'start' ? startDate : endDate;
  const periodCount = startDate && endDate ? periodDates(startDate, endDate).length : 0;
  const canSave = mode === 'day' ? !!startDate : !!startDate && !!endDate;

  const addRange = () => setRanges((r) => [...r, { start: '14:00', end: '17:00' }]);
  const removeRange = (i: number) => setRanges((r) => r.filter((_, ri) => ri !== i));
  const setRange = (i: number, patch: Partial<Range>) =>
    setRanges((r) => r.map((x, ri) => (ri === i ? { ...x, ...patch } : x)));

  const onPickTime = (time: string) => {
    if (!picking) return;
    const r = ranges[picking.range];
    if (picking.which === 'start') {
      const end =
        toMinutes(time) >= toMinutes(r.end)
          ? TIME_OPTIONS[Math.min(TIME_OPTIONS.indexOf(time) + 2, TIME_OPTIONS.length - 1)]
          : r.end;
      setRange(picking.range, { start: time, end });
    } else {
      setRange(picking.range, { end: time });
    }
    setPicking(null);
  };

  const onSave = async () => {
    if (!startDate || saving) return;
    setSaving(true);
    try {
      if (mode === 'period') {
        if (!endDate) return;
        const dates = periodDates(startDate, endDate);
        if (dates.length === 0) {
          Alert.alert(t('Période invalide'), t('La période ne peut pas dépasser un an.'));
          return;
        }
        await saveUnavailableDates(uid, dates, reason);
      } else if (allDay) {
        await saveUnavailableDates(uid, [startDate], reason);
      } else {
        if (hasOverlappingRanges(ranges)) {
          Alert.alert(
            t('Plages qui se chevauchent'),
            t('Corrigez les horaires : deux plages ne peuvent pas se chevaucher.'),
          );
          return;
        }
        const input: OverrideInput = {
          date: startDate,
          isAvailable: true,
          ranges: ranges.map((r) => ({ startTime: r.start, endTime: r.end })),
        };
        await saveOverride(uid, input);
      }
      reload();
      setFormOpen(false);
    } catch (e: any) {
      Alert.alert(t('Erreur'), e?.message ?? t("Impossible d'enregistrer cette exception."));
    } finally {
      setSaving(false);
    }
  };

  const onDelete = (e: ExceptionEntry) => {
    Alert.alert(t('Supprimer cette exception ?'), entryTitle(e), [
      { text: t('Annuler'), style: 'cancel' },
      {
        text: t('Supprimer'),
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteOverrides(uid, e.dates);
            reload();
          } catch (err: any) {
            Alert.alert(t('Erreur'), err?.message ?? t('Impossible de supprimer cette exception.'));
          }
        },
      },
    ]);
  };

  const pickingRange = picking ? ranges[picking.range] : null;

  const timeOptions = picking && pickingRange
    ? TIME_OPTIONS.filter((opt) => (picking.which === 'end' ? toMinutes(opt) > toMinutes(pickingRange.start) : true))
    : [];
  const pickedTime = picking?.which === 'start' ? pickingRange?.start : pickingRange?.end;

  return (
    <Screen
      tone="provider"
      header={<TopBar title={t('Mes disponibilités')} />}
      footer={<Button label={t('Ajouter une exception')} icon={Plus} onPress={openNew} />}
    >
      <AvailabilityTabs active="overrides" />
      <BigTitle
        text={t('Exceptions & Congés')}
        sub={t('Marquez vos congés, vacances ou périodes d\'indisponibilité. Les exceptions ont priorité sur vos horaires hebdomadaires.')}
        size={30}
      />

      {loadError ? (
        <View className="mb-4">
          <ErrorNote>{`${t('Impossible de charger vos exceptions.')} ${loadError}`}</ErrorNote>
          <Button label={t('Réessayer')} variant="outline" onPress={reload} />
        </View>
      ) : null}

      {loading && !overrides ? (
        <Text className="font-sans text-sm text-muted text-center py-8">{t('Chargement…')}</Text>
      ) : entries.length === 0 && !loadError ? (
        <EmptyState icon={CalendarOff} title={t('Aucune exception configurée')} />
      ) : (
        entries.map((e) => {
          const sub = [
            e.dates.length > 1 ? t('{count} jours', { count: e.dates.length }) : null,
            e.kind === 'custom' ? `${t('Horaires modifiés')} · ${e.ranges.map((r) => `${r.startTime}–${r.endTime}`).join(', ')}` : null,
            e.reason,
          ].filter(Boolean).join(' · ');
          return (
            <Panel key={e.start} className="mb-3 flex-row items-center" style={{ paddingRight: 8 }}>
              <Pressable
                onPress={() => openEdit(e)}
                disabled={e.dates.length !== 1}
                accessibilityRole={e.dates.length === 1 ? 'button' : undefined}
                className="flex-1 flex-row items-center"
              >
                <IconTile icon={e.kind === 'custom' ? Clock : CalendarOff} />
                <View className="flex-1 ml-3">
                  <Text className="font-sans-extrabold text-ink" style={{ fontSize: 15.5, lineHeight: 21 }}>{entryTitle(e)}</Text>
                  {sub ? <Text className="font-sans text-muted mt-0.5" style={{ fontSize: 13.5, lineHeight: 19 }}>{sub}</Text> : null}
                </View>
              </Pressable>
              <TrashButton label={t('Supprimer')} onPress={() => onDelete(e)} />
            </Panel>
          );
        })
      )}

      <Panel tint="soft" className="mt-1 flex-row items-start">
        <Info color={colors.accent} size={19} />
        <View className="flex-1 ml-3">
          <Text className="font-sans-extrabold text-ink" style={{ fontSize: 14.5 }}>{t('Conseil')}</Text>
          <Text className="font-sans text-ink mt-1" style={{ fontSize: 13.5, lineHeight: 20 }}>{t('Les exceptions ont priorité sur les horaires hebdomadaires.')}</Text>
        </View>
      </Panel>

      <Modal visible={formOpen} animationType="slide" transparent onRequestClose={picking ? () => setPicking(null) : closeForm}>
        <KeyboardSheet onBackdropPress={closeForm} pin style={{ backgroundColor: '#FCF9F6', borderTopLeftRadius: 36, borderTopRightRadius: 36, overflow: 'hidden' }}>
          <View className="self-center rounded-full mt-3 mb-2" style={{ width: 44, height: 5, backgroundColor: '#CFD8D4' }} />
          <View className="flex-row items-center justify-between px-5 pb-3">
            <Text className="flex-1 font-sans-extrabold text-ink" style={{ fontSize: 22 }} accessibilityRole="header">
              {picking ? (picking.which === 'start' ? t('Heure de début') : t('Heure de fin')) : t('Ajouter une exception')}
            </Text>
            <IconButton icon={X} size={44} label={t('Fermer')} onPress={picking ? () => setPicking(null) : closeForm} />
          </View>

          {picking && pickingRange ? (
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 34 }}>
              <SlotGrid slots={timeOptions.map((opt) => ({ key: opt, label: opt, state: opt === pickedTime ? 'on' : 'free' }))} onPress={onPickTime} />
            </ScrollView>
          ) : (
            <>
              <KeyboardForm fill keyboardSpace={false} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16 }}>
                <FieldLabel>{t("Type d'indisponibilité")}</FieldLabel>
                <Chips
                  items={[
                    { key: 'day', label: t('Un jour'), icon: CalendarDays },
                    { key: 'period', label: t('Une période'), icon: CalendarRange },
                  ]}
                  value={mode}
                  onChange={switchMode}
                />

                <View className="flex-row mb-3" style={{ gap: 10 }}>
                  {mode === 'period' ? (
                    (['start', 'end'] as const).map((field) => {
                      const value = field === 'start' ? startDate : endDate;
                      return (
                        <PickBox
                          key={field}
                          label={field === 'start' ? t('Du') : t('Au')}
                          value={value ? formatDay(value) : t('Choisir une date')}
                          active={activeField === field}
                          onPress={() => setActiveField(field)}
                        />
                      );
                    })
                  ) : (
                    <Text className="font-sans-bold text-ink ml-1.5">
                      {t('Date')} *{startDate ? ` · ${formatDay(startDate)}` : ''}
                    </Text>
                  )}
                </View>

                <Panel>
                  <MonthCalendar
                    year={calendar.year}
                    month={calendar.month}
                    monthStatus={calendarStatus}
                    selectedDate={selectedKey}
                    onSelectDate={onSelectDate}
                    onChangeMonth={(year, month) => setCalendar({ year, month })}
                    minDate={today}
                    maxDate={maxDate}
                    alwaysSelectable
                    configuredDates={mode === 'period' ? rangeKeys : undefined}
                  />
                </Panel>

                {mode === 'period' && periodCount > 0 ? (
                  <Text className="font-sans-extrabold text-sm text-accent mt-3 ml-1.5">{t('{count} jours', { count: periodCount })}</Text>
                ) : null}
                {mode === 'period' && startDate && endDate && periodCount === 0 ? (
                  <Text className="font-sans-semibold text-xs text-danger mt-3 ml-1.5">{t('La période ne peut pas dépasser un an.')}</Text>
                ) : null}

                {mode === 'day' ? (
                  <Panel className="mt-4">
                    <View className="flex-row items-center justify-between">
                      <Text className="flex-1 font-sans-bold text-ink mr-3" style={{ fontSize: 15 }}>{t('Indisponible toute la journée')}</Text>
                      <Switch
                        value={allDay}
                        onValueChange={setAllDay}
                        accessibilityLabel={t('Indisponible toute la journée')}
                        trackColor={{ false: '#CFD8D4', true: colors.accent }}
                        thumbColor={colors.white}
                        ios_backgroundColor="#CFD8D4"
                      />
                    </View>
                    {!allDay ? (
                      <View className="mt-3">
                        <Text className="font-sans text-muted mb-3" style={{ fontSize: 13 }}>{t('Horaires de ce jour (à la place de votre planning habituel)')}</Text>
                        {ranges.map((r, ri) => (
                          <View key={ri} className="flex-row items-center mb-2.5">
                            <PickBox icon={Clock} value={r.start} onPress={() => setPicking({ range: ri, which: 'start' })} />
                            <Text className="font-sans-semibold text-muted mx-2.5">{t('à')}</Text>
                            <PickBox icon={Clock} value={r.end} onPress={() => setPicking({ range: ri, which: 'end' })} />
                            {ranges.length > 1 ? <TrashButton label={t('Supprimer')} onPress={() => removeRange(ri)} /> : null}
                          </View>
                        ))}
                        <AddLink label={t('Ajouter une plage')} onPress={addRange} />
                      </View>
                    ) : null}
                  </Panel>
                ) : null}

                {mode === 'period' || allDay ? (
                  <Field
                    className="mt-5"
                    label={t('Raison')}
                    value={reason}
                    onChangeText={setReason}
                    placeholder={t('Ex: Congé, Formation, Vacances...')}
                    multiline
                    maxLength={200}
                    style={{ minHeight: 84, textAlignVertical: 'top' }}
                  />
                ) : null}
              </KeyboardForm>

              <View className="px-5 pt-3 pb-8" style={{ gap: 8, borderTopWidth: 1, borderTopColor: colors.hairline }}>
                <Button label={mode === 'day' && !allDay ? t('Enregistrer') : t("Ajouter l'indisponibilité")} onPress={onSave} loading={saving} disabled={!canSave} />
                <Button label={t('Annuler')} variant="ghost" small onPress={closeForm} disabled={saving} />
              </View>
            </>
          )}
        </KeyboardSheet>
      </Modal>
    </Screen>
  );
}
