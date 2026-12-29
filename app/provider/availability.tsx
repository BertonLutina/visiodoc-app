import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, Switch, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CalendarDays, CalendarRange, Clock, Coffee } from 'lucide-react-native';
import { Button, ErrorNote } from '@/components/ui';
import { Chips, Panel, Screen, SectionHeader, Sheet, TopBar } from '@/components/layout';
import { AddLink, PickBox, TrashButton } from '@/components/PickBox';
import { SlotGrid } from '@/components/SlotGrid';
import { AvailabilityTabs } from '@/components/AvailabilityTabs';
import { MonthCalendar } from '@/components/MonthCalendar';
import { colors } from '@/theme/colors';
import { useAuth } from '@/contexts/AuthContext';
import {
  deleteOverride,
  getAvailability,
  getSchedulingSettings,
  saveAvailability,
  saveOverride,
  type AvailabilityInput,
} from '@/services/providerApi';
import { currentProvider } from '@/data/mockProvider';
import { DEFAULT_SETTINGS, type SchedulingSettings } from '@/services/availabilityEngine';
import {
  DAY_LABELS_LONG,
  MAX_PERIOD_DAYS,
  PAUSE_DURATIONS,
  TIME_OPTIONS,
  buildPeriodSlots,
  defaultPause,
  eachDateKey,
  hasOverlappingRanges,
  isPauseInside,
  jsDayToModel,
  overridesForRemovedSlots,
  pauseTimeOptions,
  segmentsAfterPause,
  slotKey,
  toDateKey,
  toMinutes,
  type Pause,
} from '@/utils/availability';
import { useT } from '@/i18n';

type Range = { start: string; end: string; pause: Pause | null };
type DayCfg = { enabled: boolean; ranges: Range[] };
type Period = { start: string; end: string };
type TimePick = { day: number; range: number; which: 'start' | 'end' | 'pause' };

const MONTH_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

const DEFAULT_DAYS: DayCfg[] = [
  { enabled: true, ranges: [{ start: '09:00', end: '17:00', pause: null }] },
  { enabled: true, ranges: [{ start: '09:00', end: '17:00', pause: null }] },
  { enabled: true, ranges: [{ start: '09:00', end: '17:00', pause: null }] },
  { enabled: true, ranges: [{ start: '09:00', end: '17:00', pause: null }] },
  { enabled: true, ranges: [{ start: '09:00', end: '17:00', pause: null }] },
  { enabled: false, ranges: [{ start: '09:00', end: '13:00', pause: null }] },
  { enabled: false, ranges: [{ start: '09:00', end: '13:00', pause: null }] },
];

function monthPeriod(now: Date): Period {
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return { start: toDateKey(start), end: toDateKey(end) };
}

function normalizePause(value: unknown): Pause | null {
  if (!value || typeof value !== 'object') return null;
  const pause = value as Pause;
  if (typeof pause.start !== 'string' || typeof pause.minutes !== 'number' || pause.minutes <= 0) return null;
  return { start: pause.start.slice(0, 5), minutes: pause.minutes };
}

function normalizeDays(value: unknown): DayCfg[] | null {
  if (!Array.isArray(value) || value.length !== 7) return null;
  return value.map((day) => {
    const raw = day as DayCfg;
    const ranges = Array.isArray(raw?.ranges)
      ? raw.ranges
          .filter((r) => r && typeof r.start === 'string' && typeof r.end === 'string')
          .map((r) => ({ start: r.start.slice(0, 5), end: r.end.slice(0, 5), pause: normalizePause(r.pause) }))
      : [];
    return {
      enabled: !!raw?.enabled,
      ranges: ranges.length ? ranges : [{ start: '09:00', end: '17:00', pause: null }],
    };
  });
}

function normalizePeriod(value: unknown): Period | null {
  if (!value || typeof value !== 'object') return null;
  const period = value as Period;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(period.start ?? '') || !/^\d{4}-\d{2}-\d{2}$/.test(period.end ?? '')) return null;
  return period.start <= period.end ? period : { start: period.end, end: period.start };
}

function formatDateLabel(key: string, translate: (s: string) => string) {
  const [y, m, d] = key.split('-').map(Number);
  return `${d} ${translate(MONTH_SHORT[m - 1])} ${y}`;
}

function formatSlotDay(key: string, translate: (s: string) => string) {
  const [y, m, d] = key.split('-').map(Number);
  const weekday = DAY_LABELS_LONG[jsDayToModel(new Date(y, m - 1, d).getDay())];
  return `${translate(weekday)} ${d} ${translate(MONTH_SHORT[m - 1])}`;
}

export default function Availability() {
  const t = useT();
  const { user } = useAuth();
  const uid = user?.id ?? currentProvider.id;
  const storeKey = `visiodoc.availability.${uid}`;

  const [days, setDays] = useState<DayCfg[]>(DEFAULT_DAYS);
  const [period, setPeriod] = useState<Period>(() => monthPeriod(new Date()));
  const [excluded, setExcluded] = useState<string[]>([]);
  const [exclusionDates, setExclusionDates] = useState<string[]>([]);
  const [settings, setSettings] = useState<SchedulingSettings>(DEFAULT_SETTINGS);
  const [picking, setPicking] = useState<TimePick | null>(null);
  const [datePicker, setDatePicker] = useState<'start' | 'end' | null>(null);
  const [calendar, setCalendar] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  });
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  // Même période, deux façons de la saisir : deux champs de date ou un calendrier en ligne.
  const [calendarView, setCalendarView] = useState(false);
  const [activeField, setActiveField] = useState<'start' | 'end'>('start');

  const bounds = useMemo(() => {
    const min = new Date();
    min.setFullYear(min.getFullYear() - 1, 0, 1);
    const max = new Date();
    max.setFullYear(max.getFullYear() + 2, 11, 31);
    return { min, max };
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      let hasLocalDays = false;
      let hasLocalPeriod = false;
      const raw = await AsyncStorage.getItem(storeKey);
      if (active && raw) {
        try {
          const saved = JSON.parse(raw);
          const localDays = normalizeDays(saved.days);
          const localPeriod = normalizePeriod(saved.period);
          if (localDays) {
            hasLocalDays = true;
            setDays(localDays);
          }
          if (localPeriod) {
            hasLocalPeriod = true;
            setPeriod(localPeriod);
          }
          if (Array.isArray(saved.excluded)) setExcluded(saved.excluded.filter((k: unknown) => typeof k === 'string'));
          if (Array.isArray(saved.exclusionDates)) {
            setExclusionDates(saved.exclusionDates.filter((k: unknown) => typeof k === 'string'));
          }
        } catch {
          /* ignore */
        }
      }
      try {
        const remote = await getAvailability(uid);
        if (!active) return;
        if (!hasLocalDays && remote.length) {
          const next = DEFAULT_DAYS.map((d) => ({ ...d, enabled: false, ranges: [] as Range[] }));
          for (const r of remote) {
            if (!next[r.dayOfWeek]) continue;
            next[r.dayOfWeek].enabled = true;
            next[r.dayOfWeek].ranges.push({
              start: r.startTime?.slice(0, 5),
              end: r.endTime?.slice(0, 5),
              pause: null,
            });
          }
          for (const d of next) if (d.ranges.length === 0) d.ranges = [{ start: '09:00', end: '17:00', pause: null }];
          setDays(next);
        }
        if (!hasLocalPeriod) {
          const from = remote.find((r) => r.validFrom)?.validFrom;
          const to = remote.find((r) => r.validTo)?.validTo;
          const remotePeriod = normalizePeriod(from && to ? { start: from, end: to } : null);
          if (remotePeriod) setPeriod(remotePeriod);
        }
      } catch {
        /* lecture serveur indisponible → on garde le local */
      }
      try {
        const remoteSettings = await getSchedulingSettings(uid);
        if (active) setSettings(remoteSettings);
      } catch {
        /* durée par défaut */
      }
    })();
    return () => {
      active = false;
    };
  }, [uid, storeKey]);

  const periodTooLong = eachDateKey(period.start, period.end).length > MAX_PERIOD_DAYS;

  const preview = useMemo(() => {
    if (periodTooLong) return [];
    return buildPeriodSlots({
      periodStart: period.start,
      periodEnd: period.end,
      days: days.map((d) => ({
        enabled: d.enabled,
        ranges: d.ranges.filter((r) => !r.pause || isPauseInside(r, r.pause)),
      })),
      durationMinutes: settings.appointmentDurationMinutes,
      intervalMinutes: settings.slotIntervalMinutes,
    });
  }, [days, period.start, period.end, periodTooLong, settings.appointmentDurationMinutes, settings.slotIntervalMinutes]);

  const excludedSet = useMemo(() => new Set(excluded), [excluded]);
  const removedCount = preview.filter((s) => excludedSet.has(slotKey(s.date, s.start))).length;
  const groups = useMemo(() => {
    const map = new Map<string, typeof preview>();
    for (const slot of preview) {
      const list = map.get(slot.date) ?? [];
      list.push(slot);
      map.set(slot.date, list);
    }
    return [...map.entries()];
  }, [preview]);

  const setDay = (i: number, patch: Partial<DayCfg>) =>
    setDays((d) => d.map((x, idx) => (idx === i ? { ...x, ...patch } : x)));

  const setRange = (day: number, range: number, patch: Partial<Range>) =>
    setDays((d) =>
      d.map((x, idx) =>
        idx === day ? { ...x, ranges: x.ranges.map((r, ri) => (ri === range ? { ...r, ...patch } : r)) } : x,
      ),
    );

  const addRange = (day: number) =>
    setDays((d) =>
      d.map((x, idx) =>
        idx === day ? { ...x, ranges: [...x.ranges, { start: '14:00', end: '17:00', pause: null }] } : x,
      ),
    );

  const removeRange = (day: number, range: number) =>
    setDays((d) =>
      d.map((x, idx) => (idx === day ? { ...x, ranges: x.ranges.filter((_, ri) => ri !== range) } : x)),
    );

  const addPause = (day: number, range: number) => {
    const current = days[day].ranges[range];
    const pause = defaultPause(current);
    if (!pause) {
      Alert.alert(
        t('Heure de pause'),
        t("{day} : cette plage est trop courte pour une pause.", { day: t(DAY_LABELS_LONG[day]) }),
      );
      return;
    }
    setRange(day, range, { pause });
  };

  const onPickTime = (time: string) => {
    if (!picking) return;
    const r = days[picking.day].ranges[picking.range];
    if (picking.which === 'pause') {
      setRange(picking.day, picking.range, { pause: { start: time, minutes: r.pause?.minutes ?? 30 } });
    } else if (picking.which === 'start') {
      const end = toMinutes(time) >= toMinutes(r.end) ? TIME_OPTIONS[Math.min(TIME_OPTIONS.indexOf(time) + 2, TIME_OPTIONS.length - 1)] : r.end;
      setRange(picking.day, picking.range, { start: time, end });
    } else {
      setRange(picking.day, picking.range, { end: time });
    }
    setPicking(null);
  };

  const openDatePicker = (which: 'start' | 'end') => {
    const key = which === 'start' ? period.start : period.end;
    const [year, month] = key.split('-').map(Number);
    setCalendar({ year, month });
    setDatePicker(which);
  };

  const onPickDate = (key: string) => {
    setPeriod((current) => {
      const next = datePicker === 'start' ? { ...current, start: key } : { ...current, end: key };
      return next.start <= next.end ? next : { start: next.end, end: next.start };
    });
    setDatePicker(null);
  };

  const onToggleCalendarView = (on: boolean) => {
    setCalendarView(on);
    if (on) {
      const [year, month] = period.start.split('-').map(Number);
      setCalendar({ year, month });
      setActiveField('start');
    }
  };

  const onCalendarSelect = (key: string) => {
    setPeriod((current) => {
      const next = activeField === 'start' ? { ...current, start: key } : { ...current, end: key };
      return next.start <= next.end ? next : { start: next.end, end: next.start };
    });
    setActiveField((f) => (f === 'start' ? 'end' : 'start'));
  };

  const periodRangeKeys = useMemo(
    () => (calendarView && !periodTooLong ? new Set(eachDateKey(period.start, period.end)) : new Set<string>()),
    [calendarView, periodTooLong, period.start, period.end],
  );

  const toggleSlot = (key: string) =>
    setExcluded((current) => (current.includes(key) ? current.filter((k) => k !== key) : [...current, key]));

  const onSave = async () => {
    const dayWithOverlap = days.findIndex((d) => d.enabled && hasOverlappingRanges(d.ranges));
    if (dayWithOverlap !== -1) {
      Alert.alert(
        t('Plages qui se chevauchent'),
        t("{day} : corrigez les horaires avant d'enregistrer, deux plages ne peuvent pas se chevaucher.", {
          day: t(DAY_LABELS_LONG[dayWithOverlap]),
        }),
      );
      return;
    }
    const dayWithPause = days.findIndex(
      (d) => d.enabled && d.ranges.some((r) => r.pause && !isPauseInside(r, r.pause)),
    );
    if (dayWithPause !== -1) {
      Alert.alert(
        t('Heure de pause'),
        t("{day} : la pause doit rester à l'intérieur de la plage.", { day: t(DAY_LABELS_LONG[dayWithPause]) }),
      );
      return;
    }
    if (period.start > period.end) {
      Alert.alert(t('La date de fin est avant la date de début.'));
      return;
    }
    if (periodTooLong) {
      Alert.alert(t('La période ne peut pas dépasser 3 mois.'));
      return;
    }

    setStatus('saving');
    const ranges: AvailabilityInput[] = days.flatMap((d, i) =>
      d.enabled
        ? d.ranges.flatMap((r) =>
            segmentsAfterPause(r).map((segment) => ({
              dayOfWeek: i,
              startTime: segment.start,
              endTime: segment.end,
            })),
          )
        : [],
    );
    const overrides = overridesForRemovedSlots(preview, excludedSet);
    const nextExclusionDates = overrides.map((o) => o.date);
    const draft = { days, period, excluded, exclusionDates };
    await AsyncStorage.setItem(storeKey, JSON.stringify(draft));
    try {
      const { periodSynced } = await saveAvailability(uid, ranges, { validFrom: period.start, validTo: period.end });
      for (const override of overrides) await saveOverride(uid, override);
      for (const date of exclusionDates) {
        if (!nextExclusionDates.includes(date)) await deleteOverride(uid, date);
      }
      setExclusionDates(nextExclusionDates);
      await AsyncStorage.setItem(storeKey, JSON.stringify({ ...draft, exclusionDates: nextExclusionDates }));
      if (!periodSynced) {
        Alert.alert(
          t('Période'),
          t("Les horaires sont enregistrés, mais la période n'a pas pu être envoyée. Les patients peuvent voir ces horaires au-delà des dates choisies."),
        );
      }
      setStatus('saved');
    } catch (e: any) {
      Alert.alert(
        t('Échec de la synchronisation'),
        `${t("Vos disponibilités affichées aux patients n'ont peut-être pas été mises à jour.")} ${e?.message ?? t('Réessayez.')}`,
      );
      setStatus('error');
    }
    setTimeout(() => setStatus((current) => (current === 'saving' ? current : 'idle')), 3500);
  };

  const pickingRange = picking ? days[picking.day]?.ranges[picking.range] : null;

  const timeOptions = (picking?.which === 'pause' && pickingRange
    ? pauseTimeOptions(pickingRange)
    : TIME_OPTIONS.filter((opt) => !picking || !pickingRange || picking.which !== 'end' || toMinutes(opt) > toMinutes(pickingRange.start)));
  const pickedTime = !pickingRange
    ? undefined
    : picking?.which === 'start'
      ? pickingRange.start
      : picking?.which === 'end'
        ? pickingRange.end
        : pickingRange.pause?.start;

  return (
    <Screen tone="provider" header={<TopBar title={t('Mes disponibilités')} />}>
      <AvailabilityTabs active="weekly" />

      <Text className="font-sans text-muted mb-5" style={{ fontSize: 14.5, lineHeight: 21 }}>
        {t('Définissez la période, puis les horaires de chaque jour. Indiquez l\'heure et la durée de pause dans chaque plage.')}
      </Text>

      <Chips
        items={[
          { key: 'fields', label: t('Période'), icon: CalendarRange },
          { key: 'calendar', label: t('Calendrier'), icon: CalendarDays },
        ]}
        value={calendarView ? 'calendar' : 'fields'}
        onChange={(k) => onToggleCalendarView(k === 'calendar')}
        className="mb-2"
      />
      <Panel>
        <View className="flex-row" style={{ gap: 10 }}>
          {(['start', 'end'] as const).map((field) => (
            <PickBox
              key={field}
              label={field === 'start' ? t('Du') : t('Au')}
              value={formatDateLabel(field === 'start' ? period.start : period.end, t)}
              active={calendarView && activeField === field}
              onPress={() => (calendarView ? setActiveField(field) : openDatePicker(field))}
            />
          ))}
        </View>
        {calendarView ? (
          <View className="mt-4">
            <MonthCalendar
              year={calendar.year}
              month={calendar.month}
              monthStatus={{}}
              selectedDate={activeField === 'start' ? period.start : period.end}
              onSelectDate={onCalendarSelect}
              onChangeMonth={(year, month) => setCalendar({ year, month })}
              minDate={bounds.min}
              maxDate={bounds.max}
              alwaysSelectable
              configuredDates={periodRangeKeys}
            />
          </View>
        ) : null}
        <Text className="font-sans text-muted mt-3" style={{ fontSize: 13, lineHeight: 19 }}>
          {t('Ces horaires se répètent chaque semaine entre ces deux dates.')}
        </Text>
      </Panel>

      <SectionHeader title={t('Jours de la semaine')} />
      {days.map((d, i) => (
        <Panel key={i} className="mb-3" style={d.enabled ? undefined : { backgroundColor: 'rgba(255,255,255,0.7)' }}>
          <View className="flex-row items-center justify-between">
            <Text className={`font-sans-extrabold ${d.enabled ? 'text-ink' : 'text-muted'}`} style={{ fontSize: 17 }}>{t(DAY_LABELS_LONG[i])}</Text>
            <Switch
              value={d.enabled}
              onValueChange={(v) => setDay(i, { enabled: v })}
              accessibilityLabel={t(DAY_LABELS_LONG[i])}
              trackColor={{ false: '#CFD8D4', true: colors.accent }}
                thumbColor={colors.white}
                ios_backgroundColor="#CFD8D4"
            />
          </View>
          {d.enabled ? (
            <View className="mt-3.5">
              {d.ranges.map((r, ri) => (
                <View key={ri} className="mb-3">
                  <View className="flex-row items-center">
                    <PickBox icon={Clock} value={r.start} onPress={() => setPicking({ day: i, range: ri, which: 'start' })} />
                    <Text className="font-sans-semibold text-muted mx-2.5">{t('à')}</Text>
                    <PickBox icon={Clock} value={r.end} onPress={() => setPicking({ day: i, range: ri, which: 'end' })} />
                    {d.ranges.length > 1 ? <TrashButton label={t('Supprimer')} onPress={() => removeRange(i, ri)} /> : null}
                  </View>
                  {r.pause ? (
                    <View className="mt-3 pt-3" style={{ borderTopWidth: 1, borderTopColor: colors.hairline }}>
                      <View className="flex-row items-center justify-between mb-2.5">
                        <View className="flex-row items-center">
                          <Coffee color={colors.accent} size={18} />
                          <Text className="font-sans-bold text-ink ml-2" style={{ fontSize: 14.5 }}>{t('Heure de pause')}</Text>
                        </View>
                        <Pressable onPress={() => setRange(i, ri, { pause: null })} hitSlop={12} accessibilityRole="button">
                          <Text className="font-sans-bold text-danger" style={{ fontSize: 13.5 }}>{t('Retirer la pause')}</Text>
                        </Pressable>
                      </View>
                      <View className="flex-row">
                        <PickBox icon={Clock} value={r.pause.start} onPress={() => setPicking({ day: i, range: ri, which: 'pause' })} />
                      </View>
                      <Text className="font-sans-semibold text-muted mt-3 mb-2" style={{ fontSize: 13 }}>{t('Durée de la pause')}</Text>
                      <Chips
                        wrap
                        compact
                        items={PAUSE_DURATIONS.map((m) => ({ key: String(m), label: `${m} ${t('min')}` }))}
                        value={String(r.pause.minutes)}
                        onChange={(m) => setRange(i, ri, { pause: { start: r.pause!.start, minutes: Number(m) } })}
                        className="mb-1"
                      />
                      {!isPauseInside(r, r.pause) ? (
                        <Text className="font-sans-semibold text-xs text-danger mt-1">{t('La pause doit rester à l\'intérieur de la plage.')}</Text>
                      ) : null}
                    </View>
                  ) : (
                    <AddLink label={t('Ajouter une pause')} onPress={() => addPause(i, ri)} />
                  )}
                </View>
              ))}
              <AddLink label={t('Ajouter une plage')} onPress={() => addRange(i)} />
            </View>
          ) : null}
        </Panel>
      ))}

      <SectionHeader title={t('Créneaux proposés')} className="mt-5 mb-1" />
      <Text className="font-sans text-muted mb-3" style={{ fontSize: 14, lineHeight: 20 }}>
        {t('Touchez un créneau pour le retirer. Les patients ne pourront pas le réserver.')}
      </Text>
      {removedCount > 0 ? <Text className="font-sans-bold text-sm text-accent mb-3">{t('{count} retirés', { count: removedCount })}</Text> : null}
      {periodTooLong ? (
        <ErrorNote>{t('La période ne peut pas dépasser 3 mois.')}</ErrorNote>
      ) : groups.length === 0 ? (
        <Panel className="mb-3">
          <Text className="font-sans text-sm text-muted text-center">{t('Aucun créneau sur cette période.')}</Text>
        </Panel>
      ) : (
        groups.map(([date, daySlots]) => (
          <Panel key={date} className="mb-3">
            <Text className="font-sans-extrabold text-ink mb-3" style={{ fontSize: 15.5 }}>{formatSlotDay(date, t)}</Text>
            <SlotGrid
              slots={daySlots.map((slot) => {
                const key = slotKey(slot.date, slot.start);
                return { key, label: slot.start, state: excludedSet.has(key) ? 'blocked' : 'free' };
              })}
              onPress={toggleSlot}
            />
          </Panel>
        ))
      )}

      {status === 'saved' ? (
        <View className="px-4 py-3.5 mt-1 mb-3" style={{ backgroundColor: '#E1F5EE', borderRadius: 20 }}>
          <Text className="font-sans-bold text-sm text-primary text-center">{t('✓ Disponibilités enregistrées')}</Text>
        </View>
      ) : status === 'error' ? (
        <ErrorNote>{t("Échec de l'enregistrement en ligne. Vos patients voient peut-être encore l'ancien planning — réessayez.")}</ErrorNote>
      ) : null}

      <Button label={t('Enregistrer mes disponibilités')} arrow loading={status === 'saving'} onPress={onSave} className="mt-2" />

      <Sheet
        scroll
        visible={!!picking}
        onClose={() => setPicking(null)}
        title={picking?.which === 'start' ? t('Heure de début') : picking?.which === 'end' ? t('Heure de fin') : t('Heure de pause')}
      >
        <SlotGrid slots={timeOptions.map((opt) => ({ key: opt, label: opt, state: opt === pickedTime ? 'on' : 'free' }))} onPress={onPickTime} />
      </Sheet>

      <Sheet visible={!!datePicker} onClose={() => setDatePicker(null)} title={datePicker === 'start' ? t('Date de début') : t('Date de fin')}>
        <MonthCalendar
          year={calendar.year}
          month={calendar.month}
          monthStatus={{}}
          selectedDate={datePicker === 'start' ? period.start : period.end}
          onSelectDate={onPickDate}
          onChangeMonth={(year, month) => setCalendar({ year, month })}
          minDate={bounds.min}
          maxDate={bounds.max}
          alwaysSelectable
        />
      </Sheet>
    </Screen>
  );
}
