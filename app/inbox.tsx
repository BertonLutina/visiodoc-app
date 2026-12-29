import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Bell, CheckCheck, FileText, Smartphone, Video } from 'lucide-react-native';
import { EmptyState, IconButton, IconTile, Panel, Screen, TopBar } from '@/components/layout';
import { colors } from '@/theme/colors';
import { useAuth } from '@/contexts/AuthContext';
import { useT, useLanguage } from '@/i18n';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  notificationRoute,
  type InAppNotification,
} from '@/services/notifications';

export default function Inbox() {
  const t = useT();
  const { locale } = useLanguage();
  const { user } = useAuth();
  const uid = user?.id;
  const role = user?.role === 'provider' ? 'provider' : 'patient';
  const accent = role === 'provider' ? colors.accent : colors.primary;

  const [items, setItems] = useState<InAppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    if (!uid) {
      setLoading(false);
      return;
    }
    try {
      setItems(await listNotifications(uid));
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [uid]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const unread = items.filter((n) => !n.read_at).length;

  const onOpen = async (n: InAppNotification) => {
    if (!n.read_at) {
      const now = new Date().toISOString();
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read_at: now } : x)));
      markNotificationRead(n.id, now).catch(() => {});
    }
    const href = notificationRoute(n.type, role, n.action_url);
    if (href) router.push(href as never);
  };

  const onMarkAll = async () => {
    if (!uid || unread === 0) return;
    const now = new Date().toISOString();
    const before = items;
    setItems((prev) => prev.map((x) => ({ ...x, read_at: x.read_at ?? now })));
    try {
      await markAllNotificationsRead(uid, now);
    } catch {
      setItems(before);
    }
  };

  const when = (iso: string) => {
    try {
      return new Date(iso).toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  return (
    <Screen
      tone={role}
      scroll={false}
      header={
        <TopBar
          title={t('Notifications')}
          right={unread > 0 ? <IconButton icon={CheckCheck} label={t('Tout marquer comme lu')} onPress={onMarkAll} /> : undefined}
        />
      }
    >
      {/* « Tout marquer comme lu » sous le titre, pour que « Notifications » tienne sur une ligne (retour de Chris, 19/11). */}
      {unread > 0 && (
        <Pressable onPress={onMarkAll} accessibilityRole="button" className="self-end px-5 justify-center" style={{ minHeight: 40 }}>
          <Text className="font-sans-bold" style={{ color: accent, fontSize: 14.5 }}>{t('Tout marquer comme lu')}</Text>
        </Pressable>
      )}

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={accent} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(n) => n.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32, flexGrow: 1 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={accent} colors={[accent]} />}
          ListEmptyComponent={
            <View className="flex-1 justify-center">
              <EmptyState
                icon={Bell}
                title={failed ? t('Impossible de charger tes notifications.') : t('Aucune notification pour le moment')}
                text={failed ? t('Tire vers le bas pour réessayer.') : t('Tes rappels et alertes apparaîtront ici.')}
              />
            </View>
          }
          renderItem={({ item: n }) => (
            <Panel onPress={() => onOpen(n)} className="flex-row mb-3" style={n.read_at ? { backgroundColor: 'rgba(255,255,255,0.7)' } : undefined}>
              <IconTile icon={iconFor(n.type)} />
              <View className="flex-1 ml-3">
                <View className="flex-row items-start">
                  <Text className={`flex-1 text-ink ${n.read_at ? 'font-sans-semibold' : 'font-sans-extrabold'}`} style={{ fontSize: 15.5, lineHeight: 20 }}>{n.title}</Text>
                  {!n.read_at ? <View className="rounded-full ml-2 mt-1.5" style={{ width: 10, height: 10, backgroundColor: colors.accent }} /> : null}
                </View>
                <Text className="font-sans text-muted mt-1" style={{ fontSize: 14, lineHeight: 20 }}>{n.message}</Text>
                <Text className="font-sans-medium text-xs text-muted mt-2">{when(n.created_at)}</Text>
              </View>
            </Panel>
          )}
        />
      )}
    </Screen>
  );
}

/** Icône selon la famille de la notification ; la cloche pour un type inconnu. */
function iconFor(type?: string | null) {
  const k = (type ?? '').toLowerCase();
  if (/pay|wallet|credit|subscription|abonn/.test(k)) return Smartphone;
  if (/prescription|record|document|result/.test(k)) return FileText;
  if (/consult|appoint|reminder|call|video/.test(k)) return Video;
  return Bell;
}
