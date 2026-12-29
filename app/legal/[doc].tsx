import React from 'react';
import { Text } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { Globe } from 'lucide-react-native';
import { toneForRole } from '@/theme/tones';
import { Button } from '@/components/ui';
import { BigTitle, Panel, Screen, TopBar } from '@/components/layout';
import { useAuth } from '@/contexts/AuthContext';
import { useT } from '@/i18n';
import { getLegalDocument, legalDocumentBody } from '@/config/legalDocuments';
import { legalUrl } from '@/services/legal';
import { LegalText } from '@/components/LegalText';

/** Lecture d'un texte juridique dans l'application ; en cours de finalisation, renvoie vers le site. */
export default function LegalDocScreen() {
  const t = useT();
  const { user } = useAuth();
  const { doc } = useLocalSearchParams<{ doc?: string }>();
  const document = getLegalDocument(doc);
  const body = document ? legalDocumentBody(document) : null;
  const webUrl = legalUrl(document?.webPage ?? 'mentions');

  const title = document ? t(document.titre) : t('Informations légales');

  return (
    <Screen
      tone={toneForRole(user?.role)}
      header={<TopBar title={t('Informations légales')} />}
      footer={!body ? <Button label={t('Consulter la version du site')} variant="outline" icon={Globe} onPress={() => WebBrowser.openBrowserAsync(webUrl)} /> : undefined}
    >
      <Panel style={{ flexGrow: 1, padding: 22 }}>
        <BigTitle text={title} size={27} className="mb-2" />
        {document ? (
          <Text className="font-sans-semibold text-xs text-muted mb-4">
            {document.date ? `${document.version} · ${document.date}` : document.version}
          </Text>
        ) : null}
        {body ? (
          <LegalText text={body} />
        ) : (
          <Text className="font-sans text-base text-ink leading-6">
            {t('Document en cours de finalisation. La version en vigueur reste consultable sur le site.')}
          </Text>
        )}
      </Panel>
    </Screen>
  );
}
