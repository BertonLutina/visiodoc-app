const mockInvoke = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: { functions: { invoke: (...a: unknown[]) => mockInvoke(...a) } },
  supabaseConfigured: true,
}));

import {
  buildProvisionBody,
  civilityFor,
  provisionErrorMessage,
  provisionUser,
  ProvisionUserError,
} from './provisionUser';

const httpError = (status: number, body: unknown) => ({ context: { status, json: async () => body } });

const patient = {
  role: 'patient' as const,
  countryId: 'c-1',
  firstName: ' Marie ',
  lastName: 'Konaté',
  gender: 'female' as const,
  dateOfBirth: '1990-01-02',
  city: 'Kinshasa',
};

describe('provision-user', () => {
  beforeEach(() => mockInvoke.mockReset());

  it('civilité déduite du genre', () => {
    expect(civilityFor('male')).toBe('M');
    expect(civilityFor('female')).toBe('Mme');
  });

  it("n'envoie jamais les champs calculés par le serveur", () => {
    const body = buildProvisionBody({ ...patient, specialization: 'x' } as any);
    for (const k of ['id', 'email', 'phone', 'public_id', 'publicId', 'is_active', 'doctor_status', 'specialization', 'licenseNumber']) {
      expect(body).not.toHaveProperty(k);
    }
    expect(body).toMatchObject({ role: 'patient', firstName: 'Marie', civility: 'Mme', gender: 'female', countryId: 'c-1' });
  });

  it('praticien : spécialité, serviceTypeId et licence ; champs vides omis', () => {
    const body = buildProvisionBody({
      role: 'provider',
      firstName: 'A',
      lastName: 'B',
      gender: 'male',
      city: 'Goma',
      specialization: 'Cardiologie',
      serviceTypeId: 'st-1',
      licenseNumber: ' SN-12 ',
      postNom: ' ',
    });
    expect(body).toMatchObject({ role: 'provider', civility: 'M', specialization: 'Cardiologie', serviceTypeId: 'st-1', licenseNumber: 'SN-12', countryId: null });
    expect(body).not.toHaveProperty('postNom');
    expect(body).not.toHaveProperty('dateOfBirth');
  });

  it('succès : renvoie userId, publicId et avertissement de spécialité', async () => {
    mockInvoke.mockResolvedValue({ data: { success: true, userId: 'u1', publicId: 'prv_ab', specialtyWarning: true }, error: null });
    const r = await provisionUser({ ...patient, role: 'provider', specialization: 'X', licenseNumber: 'AB-1' });
    expect(mockInvoke).toHaveBeenCalledWith('provision-user', expect.objectContaining({ body: expect.objectContaining({ role: 'provider' }) }));
    expect(r).toEqual({ userId: 'u1', publicId: 'prv_ab', alreadyProvisioned: false, specialtyWarning: true });
  });

  it('idempotent : alreadyProvisioned', async () => {
    mockInvoke.mockResolvedValue({ data: { success: true, userId: 'u1', publicId: 'pat_x', alreadyProvisioned: true }, error: null });
    expect((await provisionUser(patient)).alreadyProvisioned).toBe(true);
  });

  it.each([
    [400, 'INVALID_PHONE_FORMAT'],
    [400, 'INCOMPLETE_IDENTITY'],
    [400, 'INVALID_LICENSE_NUMBER'],
    [400, 'COUNTRY_NOT_OPEN'],
    [409, 'PHONE_TAKEN'],
    [409, 'EMAIL_TAKEN'],
    [409, 'ROLE_MISMATCH'],
    [429, 'RATE_LIMITED'],
    [401, 'UNAUTHORIZED'],
  ])('erreur %s %s : code conservé, message lisible', async (status, code) => {
    mockInvoke.mockResolvedValue({ data: null, error: httpError(status, { code, error: 'msg serveur' }) });
    const err = await provisionUser(patient).catch((e) => e);
    expect(err).toBeInstanceOf(ProvisionUserError);
    expect(err.code).toBe(code);
    expect(err.status).toBe(status);
    expect(err.message.length).toBeGreaterThan(5);
  });

  it('ROLE_MISMATCH reprend le message du serveur (quelle porte utiliser)', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: httpError(409, { code: 'ROLE_MISMATCH', error: 'Aucun compte praticien pour ce numéro' }) });
    const err = await provisionUser(patient).catch((e) => e);
    expect(err.message).toBe('Aucun compte praticien pour ce numéro');
  });

  it('401 / 429 sans code : déduits du statut ; autre : message générique', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: httpError(429, null) });
    expect((await provisionUser(patient).catch((e) => e)).code).toBe('RATE_LIMITED');
    mockInvoke.mockResolvedValue({ data: null, error: httpError(500, { error: 'boom' }) });
    const err = await provisionUser(patient).catch((e) => e);
    expect(err.code).toBe('UNKNOWN');
    expect(err.message).toBe(provisionErrorMessage('UNKNOWN'));
  });
});
