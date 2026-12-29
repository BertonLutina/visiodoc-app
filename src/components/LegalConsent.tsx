import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Check } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { useTone } from '@/components/layout';
import { useT } from '@/i18n';
import { splitTemplate } from '@/services/legal';
import { legalDocHref, type LegalDocSlug } from '@/config/legalDocuments';

/**
 * Phrase sous « Créer mon compte » : appuyer sur le bouton vaut acceptation, aucune case (décision de Chris).
 * Les deux noms sont des liens vers les écrans de lecture internes.
 */
export function LegalNotice({ className = '' }: { className?: string }) {
  const t = useT();
  const c = useTone();
  const links: Record<string, { label: string; slug: LegalDocSlug }> = {
    cgu: { label: t('CGU'), slug: 'cgu-patient' },
    privacy: { label: t('politique de confidentialité'), slug: 'confidentialite' },
  };
  const parts = splitTemplate(t("En créant mon compte, j'accepte les {cgu} et j'ai lu la {privacy}."), ['cgu', 'privacy']);
  return (
    <Text className={`font-sans text-xs text-muted text-center leading-5 ${className}`}>
      {parts.map((p, i) =>
        p.type === 'text' ? (
          <Text key={i}>{p.text}</Text>
        ) : (
          <Text
            key={i}
            accessibilityRole="link"
            className="font-sans-bold underline"
            style={{ color: c.main }}
            onPress={() => router.push(legalDocHref(links[p.name].slug))}
          >
            {links[p.name].label}
          </Text>
        ),
      )}
    </Text>
  );
}

/** Case unique du consentement au traitement des données de santé (patient), cochée par défaut (HEALTH_CONSENT_DEFAULT). */
export function HealthConsentCheckbox({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  const t = useT();
  const c = useTone();
  return (
    <Pressable
      onPress={() => onChange(!checked)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      className="flex-row items-start mb-3 mt-1"
    >
      <View
        className="items-center justify-center mr-3"
        style={{ width: 28, height: 28, borderRadius: 9, borderWidth: checked ? 0 : 1.5, borderColor: '#CFD8D4', backgroundColor: checked ? c.main : colors.white }}
      >
        {checked ? <Check color={colors.white} size={18} strokeWidth={3} /> : null}
      </View>
      <Text className="flex-1 font-sans text-sm text-ink leading-5">
        {t("J'accepte que Visiodoc traite mes données de santé pour mes consultations.")}
      </Text>
    </Pressable>
  );
}
