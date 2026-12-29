import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Avatar, Badge, Rating } from '@/components/ui';
import { useTone } from '@/components/layout';
import { formatDoctorFee } from '@/utils/format';
import { shouldHideCommercialInfo } from '@/services/patientApi';
import { shadows } from '@/theme/tones';
import type { CountryConfig } from '@/config/countries';
import type { Doctor } from '@/types';
import { useT } from '@/i18n';

type Props = {
  doctor: Doctor;
  onPress?: () => void;
  /** Pays dont la devise doit être utilisée pour afficher le tarif (défaut : pays actif de l'app). */
  country?: CountryConfig;
  /** Session active ? Sans session (ou sans tarif), le tarif n'est pas affiché. */
  signedIn?: boolean;
};

const feeOf = ({ doctor, country, signedIn = false }: Props) =>
  shouldHideCommercialInfo(doctor.fee, signedIn) ? null : formatDoctorFee(doctor.fee, doctor.currencyCode, country);

/** Ligne : photo, spécialité, note et tarif. */
export function DoctorCard(props: Props) {
  const { doctor, onPress, signedIn = false } = props;
  const t = useT();
  const c = useTone();
  const feeText = feeOf(props);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="flex-row items-center bg-surface mb-3"
      style={[{ borderRadius: 26, padding: 14 }, shadows.card]}
    >
      <Avatar initials={doctor.initials} uri={doctor.avatarUrl} size={58} />
      <View className="flex-1 mx-3">
        <Text className="font-sans-extrabold text-ink" style={{ fontSize: 16 }}>
          Dr. {doctor.firstName} {doctor.lastName}
        </Text>
        <Text className="font-sans text-muted mt-0.5" style={{ fontSize: 13, lineHeight: 18 }}>
          {t(doctor.specialty)} · {doctor.city}
        </Text>
        {signedIn && doctor.availabilityLabel ? (
          <Text className="font-sans-semibold mt-0.5" style={{ fontSize: 12.5, color: c.main }}>{t(doctor.availabilityLabel)}</Text>
        ) : null}
      </View>
      <View className="items-end" style={{ gap: 5 }}>
        <Rating value={doctor.rating} />
        {feeText ? <Text className="font-sans-extrabold" style={{ fontSize: 14, color: c.main }}>{feeText}</Text> : null}
      </View>
    </Pressable>
  );
}

/** Carte de recommandation, deux par ligne : mêmes informations que la ligne, photo en avant. */
export function DoctorTile(props: Props) {
  const { doctor, onPress, signedIn = false } = props;
  const t = useT();
  const c = useTone();
  const feeText = feeOf(props);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="bg-surface"
      style={[{ flex: 1, minWidth: 0, borderRadius: 26, padding: 14 }, shadows.card]}
    >
      <View className="flex-row items-start justify-between">
        <Avatar initials={doctor.initials} uri={doctor.avatarUrl} size={56} />
        {signedIn && doctor.availabilityLabel ? (
          <View style={{ marginRight: -4, flexShrink: 1 }}>
            <Badge label={t(doctor.availabilityLabel)} tone={doctor.availabilityLabel === 'Dispo auj.' ? 'green' : 'amber'} />
          </View>
        ) : null}
      </View>
      <Text className="font-sans-extrabold text-ink mt-3" style={{ fontSize: 15.5, lineHeight: 20 }} numberOfLines={2}>
        Dr. {doctor.firstName} {doctor.lastName}
      </Text>
      <Text className="font-sans text-muted mt-0.5" style={{ fontSize: 13, lineHeight: 18 }} numberOfLines={2}>
        {t(doctor.specialty)}{doctor.city ? `\n${doctor.city}` : ''}
      </Text>
      <View style={{ flex: 1 }} />
      <View className="flex-row flex-wrap items-center justify-between mt-3" style={{ gap: 4 }}>
        <Rating value={doctor.rating} />
        {feeText ? <Text className="font-sans-extrabold" style={{ fontSize: 14, color: c.main }}>{feeText}</Text> : null}
      </View>
    </Pressable>
  );
}

/** Deux cartes par ligne ; une carte seule garde la moitié de la largeur. */
export function DoctorGrid({ children }: { children: React.ReactNode }) {
  const items = React.Children.toArray(children);
  const rows: React.ReactNode[][] = [];
  for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2));
  return (
    <View style={{ gap: 12 }}>
      {rows.map((r, i) => (
        <View key={i} className="flex-row" style={{ gap: 12 }}>
          {r}
          {r.length === 1 ? <View style={{ flex: 1 }} /> : null}
        </View>
      ))}
    </View>
  );
}
