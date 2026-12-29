import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, Coins, Globe, X } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { ListGroup, ListRow, SectionHeader } from '@/components/layout';
import { getCountry } from '@/config/countries';
import { useAuth } from '@/contexts/AuthContext';
import { isTranslatedLanguage, languageOptions, useLanguage, useT } from '@/i18n';

/**
 * Préférences « Langue » (modifiable, appliquée à toute l'app) et « Devise » (pilotée par le
 * pays du profil). Partagé entre le profil patient (vert) et le profil médecin (orange).
 */
export function PreferencesSection({ tone = 'primary' }: { tone?: 'primary' | 'accent' }) {
  const { user, updateProfile } = useAuth();
  const { language, setLanguage } = useLanguage();
  const t = useT();
  const [open, setOpen] = useState(false);
  const country = getCountry(user?.countryCode ?? 'CD');
  const options = languageOptions(country.languages);
  const tint = tone === 'accent' ? colors.accent : colors.primary;

  const choose = async (lang: string) => {
    setOpen(false);
    if (lang === language) return;
    setLanguage(lang); // effet immédiat dans toute l'app
    try {
      await updateProfile({ preferredLanguage: lang }); // mémorisé sur le compte
    } catch {
      /* la langue reste appliquée sur cet appareil ; elle sera re-synchronisée au prochain choix */
    }
  };

  return (
    <>
      <SectionHeader title={t('Préférences')} />
      <ListGroup>
        <ListRow icon={Globe} title={t('Langue')} value={language} onPress={() => setOpen(true)} />
        <ListRow icon={Coins} title={t('Devise')} value={`${country.currency.symbol} · ${country.currency.code}`} />
      </ListGroup>

      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <SafeAreaView className="flex-1 bg-bg" edges={['top', 'bottom']}>
          <View className="flex-row items-center justify-between px-5 pt-2 pb-3">
            <Text className="font-sans-extrabold text-2xl text-ink">{t('Choisir une langue')}</Text>
            <Pressable onPress={() => setOpen(false)} hitSlop={10} className="p-1">
              <X color={colors.ink} size={24} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24 }}>
            {options.map((lang, i) => {
              const active = lang.toLowerCase() === language.toLowerCase();
              const translated = isTranslatedLanguage(lang);
              return (
                <Pressable
                  key={lang}
                  onPress={() => choose(lang)}
                  className={`flex-row items-center py-3.5 ${i < options.length - 1 ? 'border-b border-line' : ''}`}
                >
                  <View className="flex-1">
                    <Text className="text-base text-ink font-sans-medium">{lang}</Text>
                    {!translated ? (
                      <Text className="font-sans text-xs text-muted mt-0.5">
                        {t('Interface en français pour le moment')}
                      </Text>
                    ) : null}
                  </View>
                  {active ? <Check color={tint} size={20} strokeWidth={3} /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}
