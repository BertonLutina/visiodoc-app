import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type KeyboardEvent,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

/**
 * Défilement de formulaire qui reste utilisable clavier ouvert.
 * Le contenu gagne un espace égal au clavier, et le champ actif est ramené
 * au-dessus de celui-ci — y compris le bas d'un textarea qui grandit.
 */

const GAP = 20;

type Measurable = {
  measureInWindow: (cb: (x: number, y: number, width: number, height: number) => void) => void;
};

type ScrollHandle = Measurable & {
  scrollTo: (options: { x?: number; y?: number; animated?: boolean }) => void;
};

const noop = () => {};
const RevealContext = createContext<() => void>(noop);

export function useScrollFieldIntoView(): () => void {
  return useContext(RevealContext);
}

function keyboardOverlap(e: KeyboardEvent): number {
  const screenH = Dimensions.get('screen').height;
  const fromTop = screenH - e.endCoordinates.screenY;
  const fromHeight = e.endCoordinates.height;
  if (fromTop > 0 && fromTop < screenH * 0.75) return fromTop;
  return Math.max(0, fromHeight);
}

export function useKeyboardOverlap(): number {
  const [overlap, setOverlap] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillChangeFrame' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, (e) => setOverlap(keyboardOverlap(e)));
    const hide = Keyboard.addListener(hideEvent, () => setOverlap(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return overlap;
}

function focusedInput(): Measurable | null {
  const state = TextInput.State as { currentlyFocusedInput?: () => Measurable | null };
  const input = state.currentlyFocusedInput?.() ?? null;
  if (input && typeof input.measureInWindow === 'function') return input;
  return null;
}

type KeyboardFormProps = React.ComponentProps<typeof ScrollView> & {
  children: React.ReactNode;
  /**
   * Ajoute l'espace du clavier en bas du contenu.
   * À laisser actif sur un écran plein. Le passer à false quand un ancêtre
   * (feuille modale) a déjà remonté la vue au-dessus du clavier.
   */
  keyboardSpace?: boolean;
  /** false : la feuille se taille sur son contenu et rétrécit si le clavier la limite. */
  fill?: boolean;
};

export function KeyboardForm({
  children,
  contentContainerStyle,
  style,
  onScroll,
  onContentSizeChange,
  onScrollBeginDrag,
  onScrollEndDrag,
  keyboardShouldPersistTaps = 'handled',
  keyboardSpace = true,
  fill = true,
  ...rest
}: KeyboardFormProps) {
  const scrollRef = useRef<ScrollHandle | null>(null);
  const scrollY = useRef(0);
  const dragging = useRef(false);
  const overlap = useKeyboardOverlap();
  const overlapRef = useRef(0);
  overlapRef.current = overlap;

  const reveal = useCallback(() => {
    if (dragging.current || overlapRef.current <= 0) return;
    const input = focusedInput();
    const scroll = scrollRef.current;
    if (!input || !scroll || typeof scroll.measureInWindow !== 'function') return;

    input.measureInWindow((_ix, iy, _iw, ih) => {
      scroll.measureInWindow((_sx, sy, _sw, sh) => {
        const screenH = Dimensions.get('screen').height;
        const keyboardTop = screenH - overlapRef.current;
        const visibleBottom = Math.min(sy + sh, keyboardTop) - GAP;
        const delta = iy + ih - visibleBottom;
        if (delta > 8) {
          scroll.scrollTo({ y: Math.max(0, scrollY.current + delta), animated: true });
        }
      });
    });
  }, []);

  const revealSoon = useCallback(() => {
    reveal();
    setTimeout(reveal, 60);
    setTimeout(reveal, 280);
  }, [reveal]);

  useEffect(() => {
    if (overlap <= 0) return;
    reveal();
    const early = setTimeout(reveal, 60);
    const late = setTimeout(reveal, 280);
    return () => {
      clearTimeout(early);
      clearTimeout(late);
    };
  }, [overlap, reveal]);

  const flat = StyleSheet.flatten(contentContainerStyle) ?? {};
  const basePad = typeof flat.paddingBottom === 'number' ? flat.paddingBottom : 0;
  const keyboardPad = keyboardSpace && overlap > 0 ? overlap + GAP : 0;

  const frame = fill
    ? ({ flex: 1, minHeight: 0 } as const)
    : ({ flexShrink: 1, minHeight: 0 } as const);

  return (
    <RevealContext.Provider value={revealSoon}>
      <View style={frame}>
        <ScrollView
          ref={scrollRef as never}
          keyboardShouldPersistTaps={keyboardShouldPersistTaps}
          style={[frame, style]}
          contentContainerStyle={[contentContainerStyle, { paddingBottom: basePad + keyboardPad }]}
          scrollEventThrottle={16}
          onScroll={(e) => {
            scrollY.current = e.nativeEvent.contentOffset.y;
            onScroll?.(e);
          }}
          onScrollBeginDrag={(e) => {
            dragging.current = true;
            onScrollBeginDrag?.(e);
          }}
          onScrollEndDrag={(e) => {
            dragging.current = false;
            onScrollEndDrag?.(e);
          }}
          onContentSizeChange={(w, h) => {
            onContentSizeChange?.(w, h);
            if (overlapRef.current > 0) requestAnimationFrame(reveal);
          }}
          {...rest}
        >
          {children}
        </ScrollView>
      </View>
    </RevealContext.Provider>
  );
}

type FormTextInputProps = TextInputProps & { className?: string };

/** TextInput qui se fait défiler au-dessus du clavier quand il est dans un KeyboardForm. */
export function FormTextInput({
  onFocus,
  onContentSizeChange,
  multiline,
  scrollEnabled,
  textAlignVertical,
  ...rest
}: FormTextInputProps) {
  const reveal = useScrollFieldIntoView();
  return (
    <TextInput
      {...rest}
      multiline={multiline}
      scrollEnabled={scrollEnabled ?? (multiline ? false : undefined)}
      textAlignVertical={textAlignVertical ?? (multiline ? 'top' : undefined)}
      onFocus={(e) => {
        onFocus?.(e);
        reveal();
      }}
      onContentSizeChange={(e) => {
        onContentSizeChange?.(e);
        if (multiline) reveal();
      }}
    />
  );
}

type KeyboardSheetProps = {
  children: React.ReactNode;
  onBackdropPress?: () => void;
  className?: string;
  style?: StyleProp<ViewStyle>;
  /** Occupe toute la place au-dessus du clavier, pour qu'un formulaire long puisse défiler. */
  pin?: boolean;
};

/** Feuille basse remontée au-dessus du clavier, le contenu interne pouvant défiler. */
export function KeyboardSheet({ children, onBackdropPress, className, style, pin = false }: KeyboardSheetProps) {
  const overlap = useKeyboardOverlap();
  const screenH = Dimensions.get('screen').height;
  const aboveKeyboard = Math.max(280, screenH - overlap - 12);
  const maxH = overlap > 0 ? aboveKeyboard : Math.round(screenH * 0.92);

  return (
    <View style={{ flex: 1, justifyContent: 'flex-end', paddingBottom: overlap }}>
      <Pressable
        onPress={onBackdropPress}
        style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.4)' }]}
      />
      <View
        style={[{ maxHeight: maxH, width: '100%' }, pin ? { height: maxH } : null, style]}
        className={className}
      >
        {children}
      </View>
    </View>
  );
}
