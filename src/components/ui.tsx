import React from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  Text,
  TextInputProps,
  View,
  ViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { AlertCircle, ArrowRight, Check, Eye, EyeOff, Star, type LucideIcon } from 'lucide-react-native';
import { FormTextInput } from '@/components/KeyboardForm';
import { BigTitle, useTone } from '@/components/layout';
import { colors, fonts } from '@/theme/colors';
import { shadows } from '@/theme/tones';
import { useT } from '@/i18n';

/* ---------- ScreenTitle (deux graisses : début fin, suite en gras) ---------- */
export function ScreenTitle({
  children,
  className = '',
  center = false,
  lightWords = 1,
}: {
  children: string;
  className?: string;
  center?: boolean;
  lightWords?: number;
}) {
  return <BigTitle text={children} center={center} lightWords={lightWords} size={32} className={className} />;
}

/* ---------- Eyebrow (petit tag pill) ---------- */
export function Eyebrow({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  const c = useTone();
  return (
    <View className={`self-start rounded-full px-3 py-1.5 ${className}`} style={{ backgroundColor: c.soft }}>
      <Text className="font-sans-extrabold text-xs" style={{ color: c.main }}>{children}</Text>
    </View>
  );
}

/* ---------- Card ---------- */
export function Card({ className = '', children, style, ...rest }: ViewProps & { className?: string }) {
  return (
    <View className={`bg-surface p-4 ${className}`} style={[{ borderRadius: 26 }, shadows.card, style]} {...rest}>
      {children}
    </View>
  );
}

/* ---------- Message d'erreur ---------- */
export function ErrorNote({ children, className = 'mb-3' }: { children?: React.ReactNode; className?: string }) {
  if (!children) return null;
  return (
    <View className={`flex-row items-center px-4 py-3 ${className}`} style={{ backgroundColor: '#FDECEC', borderRadius: 20 }} accessibilityRole="alert">
      <AlertCircle color={colors.danger} size={18} />
      <Text className="flex-1 ml-2.5 font-sans-semibold text-sm" style={{ color: '#B42318' }}>{children}</Text>
    </View>
  );
}

/* ---------- Button ---------- */
type ButtonProps = {
  label: string;
  onPress?: () => void;
  /** primary et accent prennent la couleur de l'espace (vert patient, orange praticien). */
  variant?: 'primary' | 'accent' | 'soft' | 'outline' | 'ghost' | 'danger' | 'white';
  loading?: boolean;
  disabled?: boolean;
  className?: string;
  icon?: LucideIcon;
  /** Pastille avec flèche : l'action principale de l'écran. */
  arrow?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  className = '',
  icon: Icon,
  arrow = false,
  small = false,
  style,
  testID,
}: ButtonProps) {
  const c = useTone();
  const skin = {
    primary: { bg: c.main, fg: colors.white },
    accent: { bg: c.main, fg: colors.white },
    soft: { bg: c.soft, fg: c.main },
    outline: { bg: colors.white, fg: c.main },
    ghost: { bg: 'transparent', fg: colors.body },
    danger: { bg: colors.white, fg: '#C22020' },
    white: { bg: colors.white, fg: c.main },
  }[variant];

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      className={`flex-row items-center justify-center ${className}`}
      style={[
        {
          minHeight: small ? 46 : 58,
          borderRadius: 999,
          backgroundColor: skin.bg,
          paddingVertical: 8,
          paddingLeft: arrow ? 60 : small ? 14 : 20,
          paddingRight: arrow ? 60 : small ? 14 : 20,
          borderWidth: variant === 'outline' ? 1.5 : 0,
          borderColor: c.outline,
          opacity: disabled ? 0.5 : 1,
        },
        variant === 'danger' ? shadows.soft : null,
        style,
      ]}
      android_ripple={{ color: 'rgba(255,255,255,0.18)' }}
    >
      {loading ? (
        <ActivityIndicator color={skin.fg} />
      ) : (
        <>
          {Icon ? <Icon color={skin.fg} size={small ? 17 : 20} /> : null}
          <Text
            className="font-sans-extrabold text-center"
            style={{ color: skin.fg, fontSize: small ? 14.5 : 16.5, marginLeft: Icon ? 9 : 0, flexShrink: 1 }}
          >
            {label}
          </Text>
          {arrow ? (
            <View
              style={{ position: 'absolute', right: 7, width: 44, height: 44, borderRadius: 22, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' }}
            >
              <ArrowRight color={c.main} size={20} />
            </View>
          ) : null}
        </>
      )}
    </Pressable>
  );
}

/* ---------- Avatar (photo, sinon initiales) ---------- */
export function Avatar({
  initials,
  size = 52,
  tone = 'primary',
  uri,
}: {
  initials: string;
  size?: number;
  /** clay : praticien ; light / primary : couleur de l'espace. */
  tone?: 'primary' | 'light' | 'clay';
  /** Photo de profil ; sans elle (ou si elle ne charge pas), les initiales s'affichent. */
  uri?: string | null;
}) {
  const c = useTone();
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => setFailed(false), [uri]);
  const bg = tone === 'clay' ? colors.accentLight : c.soft;
  const fg = tone === 'clay' ? colors.accent : c.main;
  if (uri && !failed) {
    return (
      <Image
        source={{ uri }}
        onError={() => setFailed(true)}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg }}
        accessibilityIgnoresInvertColors
      />
    );
  }
  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg }}
      className="items-center justify-center"
    >
      <Text style={{ color: fg, fontSize: size * 0.34, fontFamily: fonts.sansExtrabold }}>{initials}</Text>
    </View>
  );
}

/* ---------- Badge ---------- */
const badgeTones: Record<string, [string, string]> = {
  green: ['#E1F5EE', '#0F6E56'],
  amber: ['#FFF1DA', '#8A4B08'],
  clay: ['#FFF0E4', '#9A3412'],
  slate: ['#EDF1EF', '#4B5A55'],
  red: ['#FDE7E7', '#B42318'],
};

export function Badge({ label, tone = 'green' }: { label: string; tone?: keyof typeof badgeTones }) {
  const [bg, fg] = badgeTones[tone];
  return (
    <View className="rounded-full self-start" style={{ backgroundColor: bg, paddingHorizontal: 11, paddingVertical: 5 }}>
      <Text className="font-sans-extrabold" style={{ color: fg, fontSize: 12 }}>{label}</Text>
    </View>
  );
}

/* ---------- Libellé de champ ---------- */
export function FieldLabel({ children }: { children: React.ReactNode }) {
  return <Text className="font-sans-bold text-ink mb-2 ml-1.5" style={{ fontSize: 14 }}>{children}</Text>;
}

/** Habillage commun des champs (texte, date, liste, téléphone). */
export const fieldBox = {
  minHeight: 56,
  borderRadius: 20,
  borderWidth: 1.5,
  borderColor: 'transparent',
  backgroundColor: colors.white,
  ...shadows.soft,
} as const;

/* ---------- Field (input avec label + validation) ---------- */
export function Field({
  label,
  error,
  valid,
  hint,
  secureTextEntry,
  className = '',
  style,
  icon: Icon,
  ...rest
}: TextInputProps & { label?: string; error?: string; valid?: boolean; hint?: string; className?: string; icon?: LucideIcon }) {
  const isPassword = !!secureTextEntry;
  const [show, setShow] = React.useState(false);
  const t = useT();
  const hasTrailing = isPassword || valid || (!!error && !isPassword);
  const multiline = !!rest.multiline;
  return (
    <View className={`mb-4 ${className}`} style={{ minWidth: 0 }}>
      {label ? <FieldLabel>{label}</FieldLabel> : null}
      <View className={`flex-row ${multiline ? 'items-start' : 'items-center'}`}>
        <FormTextInput
          placeholderTextColor={colors.muted}
          secureTextEntry={isPassword ? !show : undefined}
          className="flex-1 text-ink"
          style={[
            fieldBox,
            {
              minWidth: 0,
              borderColor: error ? colors.danger : 'transparent',
              fontFamily: fonts.sansMedium,
              fontSize: 16,
              paddingVertical: 14,
              paddingLeft: Icon ? 47 : 17,
              paddingRight: hasTrailing ? 48 : 17,
            },
            multiline ? { minHeight: 120, paddingTop: 16 } : null,
            style,
          ]}
          {...rest}
        />
        {Icon ? (
          <View pointerEvents="none" className="absolute" style={{ left: 16, top: multiline ? 18 : undefined }}>
            <Icon color={colors.muted} size={20} />
          </View>
        ) : null}
        {isPassword ? (
          <Pressable
            onPress={() => setShow((s) => !s)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={show ? t('Masquer le mot de passe') : t('Afficher le mot de passe')}
            className="absolute right-3.5 p-1"
          >
            {show ? (
              <EyeOff color={colors.muted} size={20} />
            ) : (
              <Eye color={colors.muted} size={20} />
            )}
          </Pressable>
        ) : valid ? (
          <View className="absolute right-3.5">
            <View className="w-6 h-6 rounded-full bg-success items-center justify-center">
              <Check color={colors.white} size={14} strokeWidth={3} />
            </View>
          </View>
        ) : error ? (
          <View className="absolute right-3.5">
            <AlertCircle color={colors.danger} size={20} />
          </View>
        ) : null}
      </View>
      {error ? (
        <Text className="text-xs font-sans-semibold text-danger mt-1.5 ml-1.5">{error}</Text>
      ) : hint ? (
        <Text className="text-xs font-sans text-muted mt-1.5 ml-1.5">{hint}</Text>
      ) : null}
    </View>
  );
}

/* ---------- SectionTitle ---------- */
export function SectionTitle({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <Text className={`font-sans-extrabold text-ink mb-3 mt-3 ${className}`} style={{ fontSize: 18 }}>{children}</Text>;
}

/* ---------- Note ---------- */
export function Rating({ value, size = 14.5, suffix }: { value: number; size?: number; suffix?: string }) {
  return (
    <View className="flex-row items-center" accessible accessibilityLabel={`${value.toFixed(1)} / 5`}>
      <Star color={colors.star} fill={colors.star} size={size + 1} />
      <Text className="font-sans-bold text-ink ml-1" style={{ fontSize: size }}>{value.toFixed(1)}</Text>
      {suffix ? <Text className="font-sans text-muted ml-1" style={{ fontSize: size }}>{suffix}</Text> : null}
    </View>
  );
}

export function Stars({ rating }: { rating: number }) {
  return (
    <Text style={{ color: colors.star }} className="text-sm font-sans-semibold">
      {'★'.repeat(Math.round(rating))}
      <Text className="text-muted font-sans"> {rating.toFixed(1)}</Text>
    </Text>
  );
}
