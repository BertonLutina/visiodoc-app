import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, Text, View } from 'react-native';
import { FormTextInput, KeyboardForm, KeyboardSheet } from '@/components/KeyboardForm';
import { CheckCircle2, Clock, Phone, RefreshCw, Smartphone, X, XCircle } from 'lucide-react-native';
import { colors } from '@/theme/colors';
import { shadows } from '@/theme/tones';
import { Button, ErrorNote, FieldLabel, fieldBox } from '@/components/ui';
import { BigTitle, EmptyState, FilledCard, IconButton, Panel, useTone } from '@/components/layout';
import { useT } from '@/i18n';
import {
  MOBILE_WALLET_PROVIDERS,
  OPERATOR_LABELS,
  detectLocalOperator,
  initiateMobileMoneyPayment,
  resolveMobileMoneyPrefillPhone,
  startMobileMoneyStatusPolling,
  type MobileMoneyTarget,
  type MobileWalletProvider,
} from '@/services/mobileMoney';

type ModalPhase = 'input' | 'waiting' | 'expired' | 'failed' | 'review';

interface MobileMoneyModalProps {
  visible: boolean;
  target: MobileMoneyTarget | null;
  userPhone?: string | null;
  amountLabel?: string;
  onClose: () => void;
  onPaid: (txnRef: string) => void;
  onSwitchToCard?: () => void;
}

export function MobileMoneyModal({
  visible,
  target,
  userPhone,
  amountLabel,
  onClose,
  onPaid,
  onSwitchToCard,
}: MobileMoneyModalProps) {
  const t = useT();
  const tone = useTone();
  const [phase, setPhase] = useState<ModalPhase>('input');
  const [phone, setPhone] = useState(() => resolveMobileMoneyPrefillPhone(userPhone));
  const [operator, setOperator] = useState<MobileWalletProvider | null>(() =>
    detectLocalOperator(resolveMobileMoneyPrefillPhone(userPhone)),
  );
  const [showOperators, setShowOperators] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);
  const [txnRef, setTxnRef] = useState<string | null>(null);

  const hasEditedRef = useRef(false);
  const pollerRef = useRef<{ stop: () => void } | null>(null);
  const successHandledRef = useRef(false);

  useEffect(() => {
    if (!visible) {
      pollerRef.current?.stop();
      pollerRef.current = null;
      return;
    }
    hasEditedRef.current = false;
    successHandledRef.current = false;
    const prefilled = resolveMobileMoneyPrefillPhone(userPhone);
    setPhone(prefilled);
    setOperator(detectLocalOperator(prefilled));
    setPhase('input');
    setShowOperators(false);
    setErrorMsg(null);
    setWarningMsg(null);
    setTxnRef(null);
  }, [visible, userPhone]);

  useEffect(() => {
    return () => {
      pollerRef.current?.stop();
      pollerRef.current = null;
    };
  }, []);

  const handlePhoneChange = (val: string) => {
    hasEditedRef.current = true;
    setPhone(val);
    setErrorMsg(null);
    const detected = detectLocalOperator(val);
    if (detected) setOperator(detected);
  };

  const startPolling = (ref: string) => {
    pollerRef.current?.stop();
    pollerRef.current = startMobileMoneyStatusPolling({
      txnRef: ref,
      onPaid: (paidRef) => {
        if (successHandledRef.current) return;
        successHandledRef.current = true;
        onPaid(paidRef);
      },
      onTerminal: (terminalState) => {
        if (terminalState === 'expired') setPhase('expired');
        else if (terminalState === 'failed') setPhase('failed');
        else if (terminalState === 'review') setPhase('review');
      },
    });
  };

  const handleSubmit = async () => {
    if (!target || submitting) return;
    setErrorMsg(null);
    setWarningMsg(null);
    setSubmitting(true);

    const res = await initiateMobileMoneyPayment({
      target,
      phone,
      operator: operator ?? undefined,
    });

    setSubmitting(false);

    if (res.success && (res.alreadyPaid || res.nothingToPay)) {
      if (!successHandledRef.current) {
        successHandledRef.current = true;
        onPaid(res.txnRef ?? '');
      }
      return;
    }

    if (res.success && res.txnRef) {
      setTxnRef(res.txnRef);
      if (res.operator) setOperator(res.operator);
      setPhase('waiting');
      startPolling(res.txnRef);
      return;
    }

    if (res.operatorRequired) {
      setShowOperators(true);
    }
    if (res.providerUnreachable) {
      setWarningMsg(res.error ?? null);
    } else {
      setErrorMsg(res.error ?? t("Impossible d'initier la demande Mobile Money. Réessaie."));
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardSheet onBackdropPress={onClose} style={{ backgroundColor: '#F8FBFA', borderTopLeftRadius: 36, borderTopRightRadius: 36, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 28 }}>
        <View className="self-center rounded-full mb-4" style={{ width: 44, height: 5, backgroundColor: '#CFD8D4' }} />
        <View className="flex-row items-start justify-between mb-4">
          <BigTitle text={t('Paiement Mobile Money')} size={28} className="flex-1" />
          <IconButton icon={X} label={t('Fermer')} onPress={onClose} />
        </View>

        <KeyboardForm fill={false} keyboardSpace={false} contentContainerStyle={{ paddingHorizontal: 2, paddingBottom: 6 }}>
          {amountLabel ? (
            <FilledCard className="mb-5">
              <Text className="font-sans-extrabold text-white" style={{ fontSize: 34, letterSpacing: -1 }}>{amountLabel}</Text>
            </FilledCard>
          ) : null}

          {phase === 'input' ? (
            <>
              <FieldLabel>{t('Numéro Mobile Money (RDC)')}</FieldLabel>
              <View className="flex-row items-center px-4 mb-4" style={fieldBox}>
                <Phone color={colors.muted} size={19} />
                <Text className="font-sans-bold text-base text-ink ml-2.5 mr-2">+243</Text>
                <FormTextInput
                  value={phone}
                  onChangeText={handlePhoneChange}
                  placeholder="0854298797"
                  placeholderTextColor={colors.muted}
                  keyboardType="phone-pad"
                  className="flex-1 py-3 text-base text-ink"
                  style={{ fontFamily: 'Mulish_600SemiBold' }}
                  accessibilityLabel={t('Numéro Mobile Money (RDC)')}
                />
              </View>

              {(showOperators || operator) ? (
                <View className="mb-5">
                  <FieldLabel>{t('Opérateur Mobile Money')}</FieldLabel>
                  <View className="flex-row flex-wrap" style={{ margin: -5 }}>
                    {MOBILE_WALLET_PROVIDERS.map((op) => {
                      const selected = operator === op;
                      return (
                        <View key={op} style={{ width: '50%', padding: 5 }}>
                          <Pressable
                            onPress={() => setOperator(op)}
                            accessibilityRole="radio"
                            accessibilityState={{ selected }}
                            className="items-center justify-center bg-surface"
                            style={[{ minHeight: 58, borderRadius: 22, borderWidth: 2, borderColor: selected ? tone.main : 'transparent', paddingHorizontal: 8 }, shadows.soft]}
                          >
                            <Text className="font-sans-bold text-center" style={{ fontSize: 14, color: selected ? tone.main : colors.ink }}>
                              {OPERATOR_LABELS[op]}
                            </Text>
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              <ErrorNote>{errorMsg}</ErrorNote>
              {warningMsg ? (
                <Panel tint="warning" className="mb-3" style={{ borderRadius: 20, padding: 13 }}>
                  <Text className="font-sans-semibold text-sm" style={{ color: '#8A3A0C' }}>{warningMsg}</Text>
                </Panel>
              ) : null}

              <Button label={t('Valider le paiement')} arrow loading={submitting} onPress={handleSubmit} />
              {onSwitchToCard ? <Button label={t('Payer par carte bancaire')} variant="ghost" className="mt-1.5" onPress={onSwitchToCard} /> : null}
            </>
          ) : phase === 'waiting' ? (
            <EmptyState icon={Smartphone} title={t('Validez la demande sur votre téléphone maintenant')} text={t('Vérification automatique en cours...')}>
              <ActivityIndicator size="large" color={tone.main} />
            </EmptyState>
          ) : phase === 'expired' ? (
            <EmptyState icon={Clock} title={t('Délai dépassé')} text={t("La demande a expiré ou n'a pas été confirmée à temps.")}>
              <Button label={t('Renvoyer la demande')} icon={RefreshCw} onPress={() => setPhase('input')} />
            </EmptyState>
          ) : phase === 'failed' ? (
            <EmptyState icon={XCircle} title={t('Paiement refusé')} text={t('Le paiement Mobile Money a été refusé ou annulé.')}>
              <Button label={t('Réessayer')} onPress={() => setPhase('input')} />
            </EmptyState>
          ) : (
            <EmptyState icon={CheckCircle2} title={t('Vérification en cours')} text={t("Ne paie pas une seconde fois : ton paiement est en cours de vérification.")}>
              {txnRef ? <Text className="font-sans text-xs text-muted text-center">{txnRef}</Text> : null}
            </EmptyState>
          )}
        </KeyboardForm>
      </KeyboardSheet>
    </Modal>
  );
}
