import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Text } from 'react-native';

const mockGetPatients = jest.fn();

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }: any) => children }));
jest.mock('lucide-react-native', () => ({ Search: () => null }));
jest.mock('@/components/ui', () => ({ Avatar: () => null, Card: ({ children }: any) => children }));
jest.mock('@/i18n', () => ({ useT: () => (s: string) => s }));
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'prov-1' } }) }));
jest.mock('@/services/providerApi', () => ({ getPatients: (...a: any[]) => mockGetPatients(...a) }));
jest.mock('@/services/registration', () => ({ genderLabel: () => '' }));

async function renderScreen() {
  const Patients = require('../../app/(provider)/patients').default;
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(<Patients />);
  });
  return tree.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''));
}

describe('provider patients screen', () => {
  beforeEach(() => jest.clearAllMocks());

  it('says there is no patient yet instead of staying blank', async () => {
    mockGetPatients.mockResolvedValue([]);
    expect(await renderScreen()).toContain('Aucun patient pour le moment');
  });

  it('reports a loading failure rather than an empty list', async () => {
    mockGetPatients.mockRejectedValue(new Error('offline'));
    const texts = await renderScreen();
    expect(texts).toContain('Erreur de chargement. Réessayez.');
    expect(texts).not.toContain('Aucun patient pour le moment');
  });

  it('says nothing about an empty list while patients are still loading', async () => {
    mockGetPatients.mockReturnValue(new Promise(() => {}));
    expect(await renderScreen()).not.toContain('Aucun patient pour le moment');
  });
});
