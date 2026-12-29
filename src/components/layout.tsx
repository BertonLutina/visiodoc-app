import React, { createContext, useContext, useId } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { router } from 'expo-router';
import { ChevronLeft, ChevronRight, Search, X, type LucideIcon } from 'lucide-react-native';
import { KeyboardForm } from '@/components/KeyboardForm';
import { colors, fonts } from '@/theme/colors';
import { shadows, tones, type Tone, type ToneColors } from '@/theme/tones';
import { useT } from '@/i18n';

/* ---------- Couleur d'espace ---------- */
const ToneContext = createContext<ToneColors>(tones.patient);

export const useTone = (): ToneColors => useContext(ToneContext);

export function ToneProvider({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <ToneContext.Provider value={tones[tone]}>{children}</ToneContext.Provider>;
}

/* ---------- Fond à halo ---------- */
const svgId = (raw: string) => raw.replace(/[^a-zA-Z0-9]/g, '');

export function Halo() {
  const c = useTone();
  const id = svgId(useId());
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: c.base }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id={`${id}a`} cx="100%" cy="0%" r="100%">
            <Stop offset="0" stopColor={c.glow} stopOpacity={0.95} />
            <Stop offset="1" stopColor={c.glow} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`${id}b`} cx="0%" cy="0%" r="100%">
            <Stop offset="0" stopColor={c.glow2} stopOpacity={1} />
            <Stop offset="1" stopColor={c.glow2} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`${id}c`} cx="0%" cy="100%" r="100%">
            <Stop offset="0" stopColor={c.glow} stopOpacity={0.36} />
            <Stop offset="1" stopColor={c.glow} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        {/* Un rectangle par lueur : l'ovale suit sa taille, identique sur iOS, Android et web. */}
        <Rect x="0" y="65%" width="92%" height="35%" fill={`url(#${id}c)`} />
        <Rect x="0" y="0" width="80%" height="37%" fill={`url(#${id}b)`} />
        <Rect x="12%" y="0" width="88%" height="38%" fill={`url(#${id}a)`} />
      </Svg>
    </View>
  );
}

/* ---------- Écran ---------- */
const TAB_BAR_SPACE = 104;

/** Place à laisser sous le contenu d'un onglet (barre flottante hors iOS, barre native sur iOS). */
export function useTabBarSpace(): number {
  const insets = useSafeAreaInsets();
  return Platform.OS === 'ios' ? 32 : TAB_BAR_SPACE + insets.bottom;
}

type ScreenProps = {
  tone?: Tone;
  children: React.ReactNode;
  /** Barre du haut, fixe au-dessus du défilement. */
  header?: React.ReactNode;
  /** Boutons fixes en bas de l'écran. */
  footer?: React.ReactNode;
  /** Écran d'onglet : laisse la place de la barre flottante. */
  tabs?: boolean;
  /** Formulaire : le champ actif remonte au-dessus du clavier. */
  form?: boolean;
  /** false : l'écran gère lui-même son défilement (FlatList…). */
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  contentStyle?: StyleProp<ViewStyle>;
};

export function Screen({
  tone = 'patient',
  children,
  header,
  footer,
  tabs = false,
  form = false,
  scroll = true,
  refreshing = false,
  onRefresh,
  contentStyle,
}: ScreenProps) {
  const tabSpace = useTabBarSpace();
  const pad: ViewStyle = {
    ...{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: tabs ? tabSpace : 32, flexGrow: 1 },
    ...StyleSheet.flatten(contentStyle),
  };
  const Scroller = form ? KeyboardForm : ScrollView;
  return (
    <ToneProvider tone={tone}>
      <View style={{ flex: 1 }}>
        <Halo />
        <SafeAreaView style={{ flex: 1 }} edges={tabs ? ['top'] : ['top', 'bottom']}>
          {header ? <View style={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: 8 }}>{header}</View> : null}
          {scroll ? (
            <Scroller
              style={{ flex: 1 }}
              contentContainerStyle={pad}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              refreshControl={
                onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={tones[tone].main} colors={[tones[tone].main]} /> : undefined
              }
            >
              {children}
            </Scroller>
          ) : (
            <View style={{ flex: 1 }}>{children}</View>
          )}
          {footer ? <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: 14, gap: 10 }}>{footer}</View> : null}
        </SafeAreaView>
      </View>
    </ToneProvider>
  );
}

/* ---------- Barre du haut ---------- */
export function IconButton({
  icon: Icon,
  onPress,
  label,
  filled = false,
  disabled = false,
  size = 48,
}: {
  icon: LucideIcon;
  onPress?: () => void;
  /** Lu par les lecteurs d'écran. */
  label: string;
  filled?: boolean;
  disabled?: boolean;
  size?: number;
}) {
  const c = useTone();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[
        { width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: filled ? c.main : colors.white, opacity: disabled ? 0.5 : 1 },
        shadows.soft,
      ]}
    >
      <Icon color={filled ? colors.white : colors.ink} size={22} />
    </Pressable>
  );
}

export function BackButton({ onPress }: { onPress?: () => void }) {
  const t = useT();
  return <IconButton icon={ChevronLeft} label={t('Retour')} onPress={onPress ?? (() => router.back())} />;
}

export function TopBar({ title, right, onBack }: { title?: string; right?: React.ReactNode; onBack?: () => void }) {
  return (
    <View className="flex-row items-center">
      <BackButton onPress={onBack} />
      <Text className="flex-1 text-center font-sans-extrabold text-ink mx-2" style={{ fontSize: 18 }} numberOfLines={2} accessibilityRole="header">
        {title}
      </Text>
      {right ?? <View style={{ width: 48 }} />}
    </View>
  );
}

/* ---------- Grand titre à deux graisses ---------- */
/** Coupe un titre déjà traduit : `lightWords` premiers mots en fin, le reste en gras. */
export function splitTitle(text: string, lightWords = 1): [string, string] {
  const words = text.trim().split(/\s+/);
  const n = Math.min(lightWords, words.length - 1);
  return [words.slice(0, n).join(' '), words.slice(n).join(' ')];
}

export function BigTitle({
  text,
  lightWords = 1,
  light,
  bold,
  sub,
  size = 34,
  center = false,
  color = colors.ink,
  className = 'mb-5',
}: {
  /** Titre entier, coupé automatiquement ; sinon fournir `light` et `bold`. */
  text?: string;
  lightWords?: number;
  light?: string;
  bold?: string;
  sub?: string;
  size?: number;
  center?: boolean;
  color?: string;
  className?: string;
}) {
  const [l, b] = text !== undefined ? splitTitle(text, lightWords) : [light ?? '', bold ?? ''];
  const align = center ? 'center' : 'left';
  return (
    <View className={className}>
      <Text accessibilityRole="header" style={{ fontSize: size, lineHeight: size * 1.16, letterSpacing: -0.8, color, textAlign: align }}>
        {l ? <Text style={{ fontFamily: fonts.sansLight }}>{l}{'\n'}</Text> : null}
        <Text style={{ fontFamily: fonts.sansExtrabold }}>{b}</Text>
      </Text>
      {sub ? (
        <Text className="font-sans text-muted mt-2.5" style={{ fontSize: 16, lineHeight: 23, textAlign: align }}>
          {sub}
        </Text>
      ) : null}
    </View>
  );
}

export function SectionHeader({ title, action, onAction, className = 'mt-6 mb-3' }: { title: string; action?: string; onAction?: () => void; className?: string }) {
  const c = useTone();
  return (
    <View className={`flex-row items-center justify-between ${className}`}>
      <Text className="font-sans-extrabold text-ink flex-1" style={{ fontSize: 18 }} accessibilityRole="header">
        {title}
      </Text>
      {action ? (
        <Pressable onPress={onAction} hitSlop={12} accessibilityRole="button">
          <Text className="font-sans-bold" style={{ color: c.main, fontSize: 14.5 }}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/* ---------- Pastille d'icône ---------- */
export function IconTile({
  icon: Icon,
  size = 46,
  color,
  bg,
  danger = false,
}: {
  icon: LucideIcon;
  size?: number;
  color?: string;
  bg?: string;
  danger?: boolean;
}) {
  const c = useTone();
  return (
    <View
      style={{ width: size, height: size, borderRadius: size * 0.35, backgroundColor: bg ?? (danger ? '#FDECEC' : c.soft), alignItems: 'center', justifyContent: 'center' }}
    >
      <Icon color={color ?? (danger ? '#C22020' : c.main)} size={size * 0.48} />
    </View>
  );
}

/* ---------- Carte blanche ---------- */
export function Panel({
  children,
  onPress,
  className = '',
  style,
  tint,
  accessibilityLabel,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  className?: string;
  style?: StyleProp<ViewStyle>;
  /** soft : couleur d'espace ; warning : à faire ; danger : allergie, erreur. */
  tint?: 'soft' | 'warning' | 'danger';
  accessibilityLabel?: string;
}) {
  const c = useTone();
  const bg = tint === 'soft' ? c.soft : tint === 'warning' ? '#FFF4E5' : tint === 'danger' ? '#FDECEC' : colors.white;
  const box: StyleProp<ViewStyle> = [{ backgroundColor: bg, borderRadius: 26, padding: 16 }, tint ? null : shadows.card, style];
  if (!onPress) return <View className={className} style={box}>{children}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} className={className} style={box}>
      {children}
    </Pressable>
  );
}

/** Carte pleine en dégradé (prochaine consultation, solde, forfait choisi). */
export function FilledCard({
  children,
  className = '',
  style,
  onPress,
}: {
  children: React.ReactNode;
  className?: string;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
}) {
  const c = useTone();
  const id = svgId(useId());
  const Box: any = onPress ? Pressable : View;
  return (
    <Box
      onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      className={className}
      style={[{ borderRadius: 28, backgroundColor: c.main }, shadows.float, style]}
    >
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 28, overflow: 'hidden' }]}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={c.main} />
              <Stop offset="1" stopColor={c.dark} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill={`url(#${id})`} />
        </Svg>
      </View>
      <View style={{ padding: 18 }}>{children}</View>
    </Box>
  );
}

/* ---------- Listes ---------- */
export function ListRow({
  icon,
  left,
  title,
  sub,
  value,
  right,
  onPress,
  danger = false,
  disabled = false,
  divider = false,
}: {
  icon?: LucideIcon;
  /** Remplace la pastille d'icône (avatar…). */
  left?: React.ReactNode;
  title: string;
  sub?: string | null;
  value?: string;
  right?: React.ReactNode;
  onPress?: () => void;
  danger?: boolean;
  disabled?: boolean;
  divider?: boolean;
}) {
  const body = (
    <>
      {left ?? (icon ? <IconTile icon={icon} danger={danger} /> : null)}
      <View className="flex-1 mx-3">
        <Text className={`font-sans-bold ${danger ? 'text-danger' : 'text-ink'}`} style={{ fontSize: 16 }}>{title}</Text>
        {sub ? <Text className="font-sans text-muted mt-0.5" style={{ fontSize: 13, lineHeight: 18 }}>{sub}</Text> : null}
      </View>
      {value ? <Text className="font-sans-medium text-muted mr-1.5" style={{ fontSize: 14 }}>{value}</Text> : null}
      {right !== undefined ? <View>{right}</View> : onPress ? <ChevronRight color={colors.faint} size={20} /> : null}
    </>
  );
  const box: ViewStyle = { minHeight: 70, paddingVertical: 11, borderBottomWidth: divider ? 1 : 0, borderBottomColor: colors.hairline, opacity: disabled ? 0.55 : 1 };
  return onPress ? (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" className="flex-row items-center" style={box}>
      {body}
    </Pressable>
  ) : (
    <View className="flex-row items-center" style={box}>{body}</View>
  );
}

/** Groupe de lignes dans une même carte ; le trait est posé entre les lignes, jamais après la dernière. */
export function ListGroup({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  const rows = React.Children.toArray(children).filter(React.isValidElement) as React.ReactElement<{ divider?: boolean }>[];
  return (
    <Panel className={className} style={{ paddingVertical: 4 }}>
      {rows.map((r, i) => React.cloneElement(r, { divider: i < rows.length - 1 }))}
    </Panel>
  );
}

/* ---------- Raccourcis en grille ---------- */
export type QuickAction = { key?: string; icon: LucideIcon; label: string; onPress?: () => void; active?: boolean; disabled?: boolean };

export function QuickActions({ items, columns = 3, className = '' }: { items: QuickAction[]; columns?: number; className?: string }) {
  const c = useTone();
  return (
    <View className={className}>
    <View className="flex-row flex-wrap" style={{ margin: -5 }}>
      {items.map((a) => (
        <View key={a.key ?? a.label} style={{ width: `${100 / columns}%`, padding: 5 }}>
          <Pressable
            onPress={a.onPress}
            disabled={a.disabled}
            accessibilityRole="button"
            accessibilityState={{ selected: !!a.active, disabled: !!a.disabled }}
            className="items-center justify-center"
            style={[
              { minHeight: 84, borderRadius: 22, paddingVertical: 13, paddingHorizontal: 4, gap: 7, backgroundColor: a.active ? c.main : colors.white, opacity: a.disabled ? 0.5 : 1 },
              shadows.card,
            ]}
          >
            <a.icon color={a.active ? colors.white : c.main} size={24} />
            <Text className="font-sans-bold text-center" style={{ fontSize: 13, color: a.active ? colors.white : colors.body }} numberOfLines={2}>
              {a.label}
            </Text>
          </Pressable>
        </View>
      ))}
    </View>
    </View>
  );
}

/* ---------- Filtres ---------- */
export type ChipItem<K extends string> = { key: K; label: string; icon?: LucideIcon; disabled?: boolean };

export function Chips<K extends string>({
  items,
  value,
  onChange,
  wrap = false,
  compact = false,
  className = 'mb-4',
}: {
  items: ChipItem<K>[];
  value: K | null;
  onChange: (key: K) => void;
  wrap?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const c = useTone();
  const chips = items.map((it) => {
    const on = it.key === value;
    return (
      <Pressable
        key={it.key}
        onPress={() => onChange(it.key)}
        disabled={it.disabled}
        accessibilityRole="button"
        accessibilityState={{ selected: on, disabled: !!it.disabled }}
        className="flex-row items-center"
        style={[
          { minHeight: 44, borderRadius: 999, paddingHorizontal: compact ? 13 : 17, backgroundColor: on ? c.main : colors.white, gap: 7, opacity: it.disabled ? 0.45 : 1 },
          on ? null : shadows.soft,
        ]}
      >
        {it.icon ? <it.icon color={on ? colors.white : c.main} size={17} /> : null}
        <Text className="font-sans-bold" style={{ color: on ? colors.white : colors.body, fontSize: compact ? 13 : 14.5 }}>{it.label}</Text>
      </Pressable>
    );
  });
  if (wrap) return <View className={`flex-row flex-wrap ${className}`} style={{ gap: 8 }}>{chips}</View>;
  return (
    // Les filtres glissent jusqu'aux bords de l'écran (marge de 20 compensée) ; l'espace vertical garde l'ombre visible.
    <View className={className} style={{ marginHorizontal: -20 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingHorizontal: 20, paddingVertical: 4 }}>
        {chips}
      </ScrollView>
    </View>
  );
}

/* ---------- Recherche ---------- */
export function SearchField({ className = 'mb-4', ...rest }: TextInputProps & { className?: string }) {
  return (
    <View className={`flex-row items-center bg-surface ${className}`} style={[{ borderRadius: 22, minHeight: 56, paddingHorizontal: 17 }, shadows.card]}>
      <Search color={colors.muted} size={21} />
      <TextInput
        placeholderTextColor={colors.muted}
        autoCorrect={false}
        className="flex-1 ml-2.5 py-3 text-ink"
        style={{ fontFamily: fonts.sans, fontSize: 16 }}
        {...rest}
      />
    </View>
  );
}

/* ---------- Anneau de progression ---------- */
export function Ring({
  value,
  size = 84,
  stroke = 9,
  color,
  track,
  children,
}: {
  /** De 0 à 100. */
  value: number;
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  children?: React.ReactNode;
}) {
  const c = useTone();
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track ?? c.soft} strokeWidth={stroke} />
        {pct > 0 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color ?? c.main}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${(length * pct) / 100} ${length}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ) : null}
      </Svg>
      {children}
    </View>
  );
}

/* ---------- État vide ---------- */
export function EmptyState({ icon: Icon, title, text, children }: { icon: LucideIcon; title: string; text?: string; children?: React.ReactNode }) {
  const c = useTone();
  return (
    <View className="items-center px-4 py-10">
      <Ring value={0} size={104} track={c.soft}>
        <Icon color={c.main} size={38} />
      </Ring>
      <Text className="font-sans-extrabold text-ink text-center mt-5" style={{ fontSize: 18 }}>{title}</Text>
      {text ? <Text className="font-sans text-muted text-center mt-2" style={{ fontSize: 14.5, lineHeight: 21 }}>{text}</Text> : null}
      {children ? <View className="mt-5 self-stretch">{children}</View> : null}
    </View>
  );
}

/* ---------- Feuille basse ---------- */
/** À placer DANS un `Screen`, pour hériter de la couleur d'espace. */
export function Sheet({ visible, onClose, title, children, scroll = false }: { visible: boolean; onClose: () => void; title: string; children: React.ReactNode; scroll?: boolean }) {
  const t = useT();
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable onPress={onClose} accessibilityLabel={t('Fermer')} style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(11,42,34,0.5)' }]} />
        <View style={{ backgroundColor: '#F8FBFA', borderTopLeftRadius: 36, borderTopRightRadius: 36, paddingHorizontal: 20, paddingTop: 12, paddingBottom: scroll ? 0 : 34, maxHeight: '82%' }}>
          <View className="self-center rounded-full mb-3" style={{ width: 44, height: 5, backgroundColor: '#CFD8D4' }} />
          <View className="flex-row items-center justify-between mb-4">
            <Text className="flex-1 font-sans-extrabold text-ink" style={{ fontSize: 22 }} accessibilityRole="header">{title}</Text>
            <IconButton icon={X} label={t('Fermer')} onPress={onClose} size={44} />
          </View>
          {scroll ? <ScrollView contentContainerStyle={{ paddingBottom: 34 }} showsVerticalScrollIndicator={false}>{children}</ScrollView> : children}
        </View>
      </View>
    </Modal>
  );
}
