import React from 'react';
import { Pressable, Text, View } from 'react-native';
import type { OAuthProvider } from '@/contexts/AuthContext';
import { useT } from '@/i18n';
import { shadows } from '@/theme/tones';
import { GoogleLogo, MicrosoftLogo } from './SocialLogos';

const PROVIDERS: { id: OAuthProvider; label: string; Logo: React.ComponentType<{ size?: number }> }[] = [
  { id: 'google', label: 'Continuer avec Google', Logo: GoogleLogo },
  { id: 'azure', label: 'Continuer avec Outlook', Logo: MicrosoftLogo },
];

/** Connexions externes : logos seuls, côte à côte. Le libellé complet reste lu par les lecteurs d'écran. */
export function SocialButtons({ onPress, disabled = false }: { onPress: (provider: OAuthProvider) => void; disabled?: boolean }) {
  const t = useT();
  return (
    <View>
      <View className="flex-row items-center my-6">
        <View className="h-px bg-line flex-1" />
        <Text className="font-sans-medium text-xs text-muted mx-3">{t('ou')}</Text>
        <View className="h-px bg-line flex-1" />
      </View>
      <View testID="social-row" className="flex-row gap-3">
        {PROVIDERS.map((p) => (
          <Pressable
            key={p.id}
            onPress={() => onPress(p.id)}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={t(p.label)}
            className={`flex-1 h-14 items-center justify-center bg-surface rounded-full ${disabled ? 'opacity-50' : ''}`}
            style={shadows.soft}
          >
            <p.Logo />
          </Pressable>
        ))}
      </View>
    </View>
  );
}
