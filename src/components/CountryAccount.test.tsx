import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { CountryPicker } from './CountryPicker';
import { buildPatientsRow, completePhoneIdentity, patientsCountryValue } from '@/services/patientIdentity';
import { buildProfilePatch } from '@/services/profilePatch';
import { resetActiveCountriesCache } from '@/services/activeCountries';
import { setCurrentLangCode, translate } from '@/i18n/core';
import { en } from '@/i18n/locales/en';
import { ln } from '@/i18n/locales/ln';
import { sw } from '@/i18n/locales/sw';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const fs = require('fs');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const path = require('path');
const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), 'utf8');

const FULL_NAME = 'République démocratique du Congo';
const CD = { code: 'CD', name: 'Congo (RDC)', flag: 'CD', dialCode: '+243' };
const NE = { code: 'NE', name: 'Niger', flag: 'NE', dialCode: '+227' };

let mockCountries: unknown[] = [];
jest.mock('@/hooks/useActiveCountries', () => ({ useActiveCountries: () => mockCountries }));
jest.mock('@/i18n', () => ({ useT: () => (s: string, p?: Record<string, string>) => require('@/i18n/core').translate(s, p) }));
jest.mock('lucide-react-native', () => ({ ChevronDown: () => null, Search: () => null, X: () => null, Check: () => null }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }: any) => children }));

const mockFrom = jest.fn();
const mockInsert = jest.fn();
const mockUpdateEq = jest.fn();
const mockUpsert = jest.fn();
const mockCountryRow = jest.fn();
const mockProvision = jest.fn(async (..._a: unknown[]) => ({ userId: 'user-1', publicId: 'pat_x', alreadyProvisioned: false, specialtyWarning: false }));
jest.mock('@/services/provisionUser', () => ({ provisionUser: (...a: unknown[]) => mockProvision(...a) }));
jest.mock('@/lib/supabase', () => ({
  supabaseConfigured: true,
  supabase: {
    from: (...a: unknown[]) => mockFrom(...a),
    rpc: async () => ({ data: null, error: null }),
    auth: { getUser: async () => ({ data: { user: { phone: '243812345678' } }, error: null }) },
  },
}));

const mount = (value = 'CD') => {
  let r!: renderer.ReactTestRenderer;
  act(() => {
    r = renderer.create(<CountryPicker label="Visiodoc du compte" value={value} onSelect={() => {}} />);
  });
  return r;
};
const byId = (r: renderer.ReactTestRenderer, id: string) => r.root.findAll((n) => n.props.testID === id);
const textOf = (n: renderer.ReactTestInstance): string =>
  n.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('');

const identity = {
  firstName: 'Fatou',
  lastName: 'Kalala',
  gender: 'female' as const,
  dateOfBirth: '1990-06-15',
  city: 'Matadi',
  healthConsent: true,
};

beforeEach(() => {
  setCurrentLangCode('fr');
  resetActiveCountriesCache();
  [mockFrom, mockInsert, mockUpdateEq, mockUpsert, mockCountryRow].forEach((m) => m.mockReset());
  mockCountryRow.mockImplementation(async () => ({ data: { id: 'uat-id-of-chosen-country' }, error: null }));
  mockInsert.mockResolvedValue({ error: null });
  mockUpsert.mockResolvedValue({ error: null });
  mockUpdateEq.mockReturnValue({ select: async () => ({ data: [], error: null }) });
  mockFrom.mockImplementation((table: string) => {
    if (table === 'countries') {
      let code = '';
      const chain: any = { select: () => chain, eq: (_c: string, v: string) => ((code = v), chain), maybeSingle: () => mockCountryRow(code) };
      return chain;
    }
    if (table === 'users') return { update: () => ({ eq: mockUpdateEq }), insert: mockInsert };
    return { upsert: mockUpsert };
  });
});

afterEach(() => setCurrentLangCode('fr'));

describe('A: un seul pays ouvert, identité du parcours téléphone', () => {
  it('shows the greyed read-only full name', () => {
    mockCountries = [CD];
    const r = mount();
    expect(byId(r, 'country-readonly').length).toBeGreaterThan(0);
    expect(textOf(byId(r, 'country-readonly-name')[0])).toBe(FULL_NAME);
    expect(textOf(byId(r, 'country-readonly-name')[0])).not.toMatch(/^CD$|RD Congo|RDC/);
    expect(byId(r, 'country-selector-name')).toHaveLength(0);
  });

  it('the identity step of phone-login renders the picker, and the login steps do not', () => {
    const src = read('app/(auth)/phone-login.tsx');
    expect(src).toContain('<CountryPicker');
    expect(src).not.toContain("PHONE_IDENTITY_COUNTRY_CODE");
    const identityStep = src.slice(src.indexOf("step === 'identity'"));
    expect(identityStep.indexOf('<CountryPicker')).toBeGreaterThan(-1);
    expect(src.slice(0, src.indexOf("step === 'identity'"))).not.toContain('<CountryPicker');
  });
});

describe('B: plusieurs pays ouverts', () => {
  it('renders the active selector, no read-only box', () => {
    mockCountries = [CD, NE];
    const r = mount();
    expect(byId(r, 'country-readonly')).toHaveLength(0);
    expect(r.root.findAll((n) => n.props.accessibilityRole === 'button' && typeof n.props.onPress === 'function').length).toBeGreaterThan(0);
    expect(textOf(byId(r, 'country-selector-name')[0])).toBe(FULL_NAME);
  });
});

describe('C: aucun pays', () => {
  it('renders nothing and does not throw', () => {
    mockCountries = [];
    let r!: renderer.ReactTestRenderer;
    expect(() => {
      act(() => {
        r = renderer.create(<CountryPicker label="Visiodoc du compte" value="CD" onSelect={() => {}} />);
      });
    }).not.toThrow();
    expect(r.toJSON()).toBeNull();
  });
});

describe('D: patient par téléphone, pays choisi, pas de CD en dur', () => {
  it('users insert gets the DB id of the chosen country; patients row derives its country from it', async () => {
    mockUpdateEq
      .mockReturnValueOnce({ select: async () => ({ data: [], error: null }) })
      .mockReturnValueOnce({ select: async () => ({ data: [{ id: 'user-1' }], error: null }) });
    await completePhoneIdentity('user-1', { ...identity, countryCode: 'NE' });
    expect(mockCountryRow).toHaveBeenCalledWith('NE');
    expect(mockInsert).not.toHaveBeenCalled();
    expect(mockProvision.mock.calls[0][0]).toMatchObject({ role: 'patient', countryId: 'uat-id-of-chosen-country' });
    expect(JSON.stringify(mockProvision.mock.calls[0][0])).not.toMatch(/5845fc2a|602311ca/);
    expect(mockUpsert.mock.calls[0][0].country).toBe('NE');
  });

  it('RDC keeps the DB value patients.country = RDC, via an explicit map', async () => {
    expect(patientsCountryValue('CD')).toBe('RDC');
    expect(buildPatientsRow('u', { ...identity, countryCode: 'CD' }).country).toBe('RDC');
    mockUpdateEq.mockReturnValue({ select: async () => ({ data: [{ id: 'user-1' }], error: null }) });
    await completePhoneIdentity('user-1', { ...identity, countryCode: 'CD' });
    expect(mockCountryRow).toHaveBeenCalledWith('CD');
  });

  it('no config UUID is used for any DB write', () => {
    for (const f of ['src/contexts/AuthContext.tsx', 'src/services/registration.ts', 'src/services/patientIdentity.ts']) {
      expect(read(f)).not.toMatch(/COUNTRIES\.CD\.id|COUNTRIES\[[^\]]+\]\??\.id/);
    }
  });
});

describe('E: inscriptions e-mail patient et praticien', () => {
  it.each([['app/(auth)/register.tsx'], ['app/(auth)/register-provider.tsx']])('%s shows the picker', (f) => {
    expect(read(f)).toContain('<CountryPicker');
  });

  it('with one open country the picker shows the same greyed full name', () => {
    mockCountries = [CD];
    expect(textOf(byId(mount(), 'country-readonly-name')[0])).toBe(FULL_NAME);
  });
});

describe('F: changement de pays du profil', () => {
  it('sends the DB country id, not the config UUID', async () => {
    const patch = await buildProfilePatch({ firstName: 'A', countryCode: 'CD' });
    expect(patch).toEqual({ first_name: 'A', country_id: 'uat-id-of-chosen-country' });
    expect(JSON.stringify(patch)).not.toContain('5845fc2a');
  });

  it('leaves the country untouched when the DB id cannot be read', async () => {
    mockCountryRow.mockResolvedValue({ data: null, error: { message: 'down' } });
    expect(await buildProfilePatch({ countryCode: 'CD' })).toEqual({});
  });
});

describe('G: traductions du nom complet et du libellé', () => {
  it.each([
    ['en', en, 'Democratic Republic of the Congo'],
    ['ln', ln, 'Republíki ya Kongó Demokratíki'],
    ['sw', sw, 'Jamhuri ya Kidemokrasia ya Kongo'],
  ])('%s', (code, dict, expected) => {
    expect(dict[FULL_NAME]).toBe(expected);
    expect(dict['Visiodoc du compte']).toBeTruthy();
    setCurrentLangCode(code as 'en');
    expect(translate(FULL_NAME)).toBe(expected);
  });

  it('read-only box is translated in english', () => {
    setCurrentLangCode('en');
    mockCountries = [CD];
    expect(textOf(byId(mount(), 'country-readonly-name')[0])).toBe('Democratic Republic of the Congo');
  });
});
