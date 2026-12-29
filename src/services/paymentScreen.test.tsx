import React from 'react';
import renderer, { act } from 'react-test-renderer';

jest.mock('expo-router', () => ({
  router: { back: jest.fn() },
  useLocalSearchParams: () => ({ txnRef: 'txn-1' }),
  // expo-router 58 : l'événement `beforeRemove` n'existe plus, l'écran ne doit pas en dépendre.
  useNavigation: () => ({
    addListener: (name: string) => {
      if (name === 'beforeRemove') throw new Error('beforeRemove removed in expo-router 58');
      return () => {};
    },
  }),
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: any) => children,
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'pat-1', role: 'patient' } }) }));
jest.mock('react-native-webview', () => ({ WebView: () => null }));
jest.mock('@/i18n', () => ({ useT: () => (s: string) => s }));
jest.mock('@/services/paymentWidget', () => ({
  settlePaymentWidget: jest.fn(),
  getPendingPaymentWidget: () => ({ config: { redirectUrl: 'visiodoc://r' }, request: { txnRef: 'txn-1' } }),
  buildInlineCheckoutHtml: () => '<html></html>',
  parseWidgetMessage: () => ({ kind: 'ignore' }),
  widgetOriginWhitelist: () => ['https://*'],
  isRedirectUrl: () => false,
}));

describe('payment screen', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('reports a dismissed payment when the screen is closed without a widget answer', () => {
    const PaymentScreen = require('../../app/payment').default;
    const { settlePaymentWidget } = require('@/services/paymentWidget');
    let tree!: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(<PaymentScreen />);
    });
    expect(settlePaymentWidget).not.toHaveBeenCalled();
    act(() => tree.unmount());
    act(() => {
      jest.runAllTimers();
    });
    expect(settlePaymentWidget).toHaveBeenCalledWith('txn-1', { kind: 'dismissed', reason: 'user_left' });
  });
});
