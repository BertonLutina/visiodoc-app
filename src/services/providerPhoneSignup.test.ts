jest.mock('@/lib/supabase', () => ({ supabase: {}, supabaseConfigured: true }));
const mockProvision = jest.fn();
jest.mock('@/services/provisionUser', () => ({ provisionUser: (...a: unknown[]) => mockProvision(...a) }));
jest.mock('@/services/activeCountries', () => ({ FALLBACK_COUNTRY_CODE: 'CD', resolveCountryId: jest.fn(async () => 'country-uuid') }));
jest.mock('@/services/specializationCatalog', () => ({
  ...jest.requireActual('@/services/specializationCatalog'),
  getServiceTypeCatalog: jest.fn(async () => [{ id: 'st-card', label: 'Cardiologie' }]),
}));

import { completeProviderPhoneProfile, needsProviderIdentity, providerPhoneIdentityIssue } from './providerPhoneSignup';

const ok = {
  firstName: 'Amara',
  lastName: 'Diallo',
  gender: 'female' as const,
  city: 'Kinshasa',
  specialization: 'Cardiologie',
  licenseNumber: 'SN-MG-2019-0042',
  countryCode: 'CD',
};

describe('création du praticien par téléphone', () => {
  beforeEach(() => mockProvision.mockReset());

  it('détecte un praticien sans ligne users (nom vide)', () => {
    expect(needsProviderIdentity({ role: 'provider', lastName: '' })).toBe(true);
    expect(needsProviderIdentity({ role: 'provider', lastName: 'Diallo' })).toBe(false);
    expect(needsProviderIdentity({ role: 'patient', lastName: '' })).toBe(false);
    expect(needsProviderIdentity(null)).toBe(false);
  });

  it('valide avant tout appel réseau', () => {
    expect(providerPhoneIdentityIssue(ok)).toBeNull();
    expect(providerPhoneIdentityIssue({ ...ok, lastName: '' })).toBeTruthy();
    expect(providerPhoneIdentityIssue({ ...ok, gender: null })).toBeTruthy();
    expect(providerPhoneIdentityIssue({ ...ok, city: '  ' })).toBeTruthy();
    expect(providerPhoneIdentityIssue({ ...ok, specialization: ' ' })).toBeTruthy();
    expect(providerPhoneIdentityIssue({ ...ok, licenseNumber: 'A' })).toBeTruthy();
    expect(providerPhoneIdentityIssue({ ...ok, licenseNumber: 'AB#12' })).toBeTruthy();
  });

  it('appelle provision-user avec le rôle provider, le pays lu en base et la spécialité résolue', async () => {
    mockProvision.mockResolvedValue({ userId: 'u', publicId: 'prv_1', alreadyProvisioned: false, specialtyWarning: true });
    const r = await completeProviderPhoneProfile(ok);
    expect(r).toEqual({ specialtyWarning: true });
    expect(mockProvision).toHaveBeenCalledWith(
      expect.objectContaining({ role: 'provider', countryId: 'country-uuid', serviceTypeId: 'st-card', licenseNumber: 'SN-MG-2019-0042' }),
    );
  });

  it("n'appelle rien si la saisie est invalide", async () => {
    await expect(completeProviderPhoneProfile({ ...ok, licenseNumber: '' })).rejects.toThrow();
    expect(mockProvision).not.toHaveBeenCalled();
  });
});
