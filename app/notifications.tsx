import React, { useEffect, useState } from 'react';
import { Switch, Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Calendar, FileText, Gift, type LucideIcon } from 'lucide-react-native';
import { ListRow, Panel, Screen, TopBar } from '@/components/layout';
import { useAuth } from '@/contexts/AuthContext';
import { colors } from '@/theme/colors';
import { toneForRole, tones } from '@/theme/tones';
import { useT } from '@/i18n';

const STORAGE_KEY = 'visiodoc.notifications';

type Prefs = {
  appointments: boolean;
  results: boolean;
  promotions: boolean;
};

const DEFAULT_PREFS: Prefs = { appointments: true, results: true, promotions: false };

const ITEMS: { key: keyof Prefs; icon: LucideIcon; label: string; desc: string }[] = [
  { key: 'appointments', icon: Calendar, label: 'Rappels de rendez-vous', desc: 'Avant chaque consultation programmée' },
  { key: 'results', icon: FileText, label: 'Résultats & ordonnances', desc: 'Quand un document est ajouté à votre dossier' },
  { key: 'promotions', icon: Gift, label: 'Promotions & nouveautés', desc: 'Offres et actualités VisioDoc' },
];

export default function NotificationsSettings() {
  const t = useT();
  const { user } = useAuth();
  const tone = toneForRole(user?.role);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((raw) => {
      if (raw) {
        try {
          setPrefs({ ...DEFAULT_PREFS, ...JSON.parse(raw) });
        } catch {
          /* ignore */
        }
      }
    });
  }, []);

  const toggle = (key: keyof Prefs) => {
    setPrefs((p) => {
      const next = { ...p, [key]: !p[key] };
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  return (
    <Screen tone={tone} header={<TopBar title={t('Notifications')} />}>
      {ITEMS.map((it) => (
        <Panel key={it.key} className="mb-3" style={{ paddingVertical: 5 }}>
          <ListRow
            icon={it.icon}
            title={t(it.label)}
            sub={t(it.desc)}
            right={
              <Switch
                value={prefs[it.key]}
                onValueChange={() => toggle(it.key)}
                accessibilityLabel={t(it.label)}
                trackColor={{ false: '#CFD8D4', true: tones[tone].main }}
                thumbColor={colors.white}
                ios_backgroundColor="#CFD8D4"
              />
            }
          />
        </Panel>
      ))}
      <Text className="font-sans text-muted mt-3 text-center" style={{ fontSize: 13.5 }}>
        {t('Vos préférences sont enregistrées sur cet appareil.')}
      </Text>
    </Screen>
  );
}
