import React from 'react';
import { Text } from 'react-native';
import renderer, { act } from 'react-test-renderer';
import { SocialButtons } from './SocialButtons';

jest.mock('@/i18n', () => ({ useT: () => (s: string) => s }));

function render(disabled = false) {
  const onPress = jest.fn();
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(<SocialButtons onPress={onPress} disabled={disabled} />);
  });
  const button = (label: string) =>
    tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
  const texts = tree.root.findAllByType(Text).map((n) => n.props.children);
  return { tree, button, texts, onPress };
}

describe('SocialButtons', () => {
  it('shows only the logos, without any "Continuer avec" wording', () => {
    const { texts } = render();
    expect(texts).toEqual(['ou']);
  });

  it('draws the official Google and Microsoft marks in their brand colours', () => {
    const { tree } = render();
    const colours = (id: string) => {
      const logo = tree.root.findAll((n) => n.props.testID === id)[0];
      return [...new Set(logo.findAll((n) => typeof n.props.fill === 'string' && n.props.fill.startsWith('#')).map((n) => n.props.fill))].sort();
    };
    expect(colours('logo-google')).toEqual(['#34A853', '#4285F4', '#EA4335', '#FBBC05']);
    expect(colours('logo-azure')).toEqual(['#00A4EF', '#7FBA00', '#F25022', '#FFB900']);
  });

  it('keeps a spoken label on each logo and starts the matching sign-in', () => {
    const { button, onPress } = render();
    act(() => button('Continuer avec Google').props.onPress());
    act(() => button('Continuer avec Outlook').props.onPress());
    expect(onPress.mock.calls).toEqual([['google'], ['azure']]);
  });

  it('places the two buttons on one row', () => {
    const { tree } = render();
    expect(tree.root.findAll((n) => n.props.testID === 'social-row')[0].props.className).toContain('flex-row');
  });

  it('disables both buttons while a sign-in is running', () => {
    const { button } = render(true);
    expect(button('Continuer avec Google').props.disabled).toBe(true);
    expect(button('Continuer avec Outlook').props.disabled).toBe(true);
  });
});
