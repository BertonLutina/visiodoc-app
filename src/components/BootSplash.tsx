import React from 'react';
import { ActivityIndicator, ImageBackground, Text, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { BRAND_COLORS, BRAND_WORDMARK_FONT } from '@/theme/brand';

/** Mention du bas de l'écran de chargement. Volontairement NON traduite (langue inconnue à ce stade). */
export const POWERED_BY_TEXT = 'Powered by Neotech';

/** Taille du mot « VisioDoc » sous le logo (environ 2x l'ancienne taille de 28). */
export const BOOT_WORDMARK_SIZE = 56;

/** Écran de chargement JS : visuel de marque plein écran (le glyphe est au centre de l'image), mot VisioDoc, mention éditeur. */
export function BootSplash() {
  const { width, height } = useWindowDimensions();
  // En `cover`, le bas du glyphe tombe à environ 8 % de la hauteur de l'image sous le centre de l'écran.
  const belowGlyph = Math.round(Math.max(height, (width * 2778) / 1284) * 0.08) + 24;
  return (
    <ImageBackground
      source={require('../../assets/splash.png')}
      resizeMode="cover"
      // Sans taille explicite, l'image garde ses dimensions d'origine (1284 x 2778) sur le web.
      imageStyle={{ width: '100%', height: '100%' }}
      style={{ flex: 1, backgroundColor: BRAND_COLORS.dominant }}
      accessibilityLabel="VisioDoc"
    >
      <StatusBar style="light" />
      {/* Départ au centre de l'écran, puis une marge qui laisse la place au glyphe de l'image. */}
      <View style={{ position: 'absolute', top: '50%', left: 0, right: 0, marginTop: belowGlyph, alignItems: 'center', paddingHorizontal: 24 }}>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{
            maxWidth: '100%',
            fontFamily: BRAND_WORDMARK_FONT,
            fontSize: BOOT_WORDMARK_SIZE,
            color: BRAND_COLORS.wordmarkOnDark,
          }}
        >
          VisioDoc
        </Text>
        <View className="mt-6">
          <ActivityIndicator color={BRAND_COLORS.wordmarkOnDark} />
        </View>
      </View>
      <Text
        style={{ position: 'absolute', left: 0, right: 0, bottom: 32, textAlign: 'center', fontSize: 12, letterSpacing: 0.4, color: BRAND_COLORS.wordmarkOnDark }}
      >
        {POWERED_BY_TEXT}
      </Text>
    </ImageBackground>
  );
}
