import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { GlassTabBar } from './GlassTabBar';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-blur', () => ({ BlurView: ({ children }: any) => children }));
jest.mock('@/i18n', () => ({ useT: () => (s: string) => s }));

function render(prevented = false) {
  const emit = jest.fn(() => ({ defaultPrevented: prevented }));
  const navigateToTab = jest.fn();
  const props: any = {
    state: { index: 0, routes: [{ key: 'k-home', name: 'index' }, { key: 'k-wallet', name: 'wallet' }] },
    descriptors: { 'k-home': { options: { title: 'Accueil' } }, 'k-wallet': { options: { title: 'Wallet' } } },
    emitter: { emit },
    navigateToTab,
    insets: { top: 0, bottom: 0, left: 0, right: 0 },
  };
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(<GlassTabBar {...props} />);
  });
  const tab = (label: string) => tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
  return { tabs: [tab('Accueil'), tab('Wallet')], emit, navigateToTab };
}

describe('GlassTabBar', () => {
  it('opens the pressed tab after announcing the press', () => {
    const { tabs, emit, navigateToTab } = render();
    act(() => tabs[1].props.onPress());
    expect(emit).toHaveBeenCalledWith({ type: 'tabPress', target: 'k-wallet', canPreventDefault: true });
    expect(navigateToTab).toHaveBeenCalledWith('k-wallet');
  });

  it('does not navigate on the focused tab or when the press is prevented', () => {
    const focused = render();
    act(() => focused.tabs[0].props.onPress());
    expect(focused.navigateToTab).not.toHaveBeenCalled();
    const prevented = render(true);
    act(() => prevented.tabs[1].props.onPress());
    expect(prevented.navigateToTab).not.toHaveBeenCalled();
  });
});
