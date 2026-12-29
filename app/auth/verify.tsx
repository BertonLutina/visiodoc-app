import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { XCircle } from 'lucide-react-native';
import { Button } from '@/components/ui';
import { BigTitle, Ring, Screen } from '@/components/layout';
import { BrandGlyph } from '@/components/BrandGlyph';
import { colors } from '@/theme/colors';
import { MagicLinkError, magicLinkErrorMessage, parseMagicLinkToken } from '@/services/magicLink';
import { providerHomeHref } from '@/services/accessPolicy';
import { useAuth } from '@/contexts/AuthContext';
import { useT } from '@/i18n';
import type { User } from '@/types';

/**
 * Cible du lien reçu par e-mail : `https://app.visiodoc.online/auth/verify?token=<64 hex>` (lien
 * universel / App Link) ou `visiodoc://auth/verify?token=…`. Le jeton est à usage unique : une seule
 * requête part par jeton, même si l'écran est monté deux fois (le second montage attend la même).
 */
const attempts = new Map<string, Promise<User>>();

export default function VerifyMagicLink() {
  const t = useT();
  const { verifyMagicLink, initializing } = useAuth();
  const { token } = useLocalSearchParams<{ token?: string | string[] }>();
  const [error, setError] = useState<string | null>(null);

  const parsed = parseMagicLinkToken(token);

  useEffect(() => {
    // Démarrage à froid par le lien : on attend la fin de la restauration de session, sinon elle pourrait
    // réécrire l'utilisateur d'une ancienne session par-dessus celui du lien.
    if (initializing) return;
    if (!parsed) {
      setError(magicLinkErrorMessage(new MagicLinkError('invalid_link', 'invalid token')));
      return;
    }
    let active = true;
    setError(null);
    let attempt = attempts.get(parsed);
    if (!attempt) {
      attempt = verifyMagicLink(parsed);
      attempts.set(parsed, attempt);
      // Un échec (réseau…) laisse la possibilité de rouvrir le lien ; un jeton déjà utilisé est refusé par le serveur.
      attempt.catch(() => attempts.delete(parsed));
    }
    attempt.then(
      (u) => {
        if (active) router.replace(u ? providerHomeHref(u) : '/(patient)');
      },
      (e) => {
        if (active) setError(magicLinkErrorMessage(e));
      },
    );
    return () => {
      active = false;
    };
  }, [parsed, initializing]);

  return (
    <Screen contentStyle={{ justifyContent: 'center' }}>
      <View className="items-center mb-8">
        <Ring value={error ? 100 : 68} size={190} stroke={12} color={error ? colors.danger : undefined} track={error ? '#FDECEC' : undefined}>
          {error ? <XCircle color={colors.danger} size={64} /> : <BrandGlyph size={76} color={colors.primary} cameraColor={colors.white} />}
        </Ring>
      </View>
      {error ? (
        <>
          <BigTitle center text={t('Erreur de connexion')} sub={error} size={30} className="mb-7" />
          <Button label={t('Demander un nouveau lien')} arrow onPress={() => router.replace('/(auth)/magic-link')} />
          <Button label={t('Retour à la connexion')} variant="ghost" className="mt-2" onPress={() => router.replace('/(auth)/login')} />
        </>
      ) : (
        <>
          <BigTitle center text={t('Vérification en cours…')} sub={t('Un instant, nous vérifions votre lien de connexion.')} size={30} className="mb-6" />
          <ActivityIndicator color={colors.primary} />
        </>
      )}
    </Screen>
  );
}
