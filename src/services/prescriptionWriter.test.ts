const NOW = new Date('2026-12-05T23:30:00Z');

const line = (over: Record<string, unknown> = {}) => ({
  name: 'Paracétamol',
  dosage: '500 mg',
  frequency: '3x/jour',
  durationDays: 5,
  instructions: '',
  ...over,
});

type Result = { data?: any; error?: any };

/** Faux client : chaque appel `from(table)` consomme le résultat suivant de la table, et trace ses méthodes. */
function mockDb(results: Record<string, Result[]>) {
  const ops: { table: string; method: string; args: any[] }[] = [];
  const invoke = jest.fn(async () => ({ data: null, error: null }));
  const from = jest.fn((table: string) => {
    const result = results[table]?.shift() ?? { data: null, error: null };
    const q: any = { then: (ok: any, ko: any) => Promise.resolve({ error: null, ...result }).then(ok, ko) };
    for (const m of ['select', 'insert', 'update', 'delete', 'eq', 'or', 'not', 'order', 'limit', 'single', 'maybeSingle']) {
      q[m] = (...args: any[]) => {
        ops.push({ table, method: m, args });
        return q;
      };
    }
    return q;
  });
  jest.doMock('@/lib/supabase', () => ({ supabase: { from, functions: { invoke } }, supabaseConfigured: true }));
  jest.doMock('expo-crypto', () => ({
    getRandomBytesAsync: async (n: number) => Uint8Array.from({ length: n }, (_, i) => i),
    digestStringAsync: async (_alg: string, input: string) => (input === '000102030405060708090a0b0c0d0e0f' ? 'b'.repeat(64) : 'wrong'),
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  }));
  const of = (table: string, method: string) => ops.filter((o) => o.table === table && o.method === method).map((o) => o.args);
  return { ops, of, invoke };
}

const svc = () => require('./prescriptionWriter');

beforeEach(() => jest.resetModules());
afterEach(() => {
  jest.dontMock('@/lib/supabase');
  jest.dontMock('expo-crypto');
});

describe('prescription writing rules', () => {
  it('numbers a prescription like the web: RX-YYYYMMDD-NNNN (UTC)', () => {
    mockDb({});
    const { newPrescriptionNumber } = svc();
    expect(newPrescriptionNumber(NOW, () => 0)).toBe('RX-20261205-1000');
    expect(newPrescriptionNumber(NOW, () => 0.9999999)).toBe('RX-20261205-9999');
  });

  it('requires a licence, at least one medicine and a name on every line before signing', () => {
    mockDb({});
    const { signIssue } = svc();
    expect(signIssue('  ', [line()])).toBe('license');
    expect(signIssue('CNOM-1', [])).toBe('empty');
    expect(signIssue('CNOM-1', [line({ name: ' ' })])).toBe('name');
    expect(signIssue('CNOM-1', [line({ durationDays: 0 })])).toBe('duration');
    expect(signIssue('CNOM-1', [line({ durationDays: 2.5 })])).toBe('duration');
    expect(signIssue('CNOM-1', [line({ durationDays: null })])).toBeNull();
  });
});

describe('saveDraft', () => {
  it('creates a draft for the consultation, then writes its lines in order', async () => {
    const db = mockDb({ prescriptions: [{ data: { id: 'rx-1' } }] });
    const id = await svc().saveDraft({
      consultationId: 'c-1', patientId: 'p-1', doctorId: 'd-1', prescriptionId: null,
      lines: [line(), line({ name: ' Zinc ', dosage: ' ', durationDays: null })],
    });

    expect(id).toBe('rx-1');
    const [inserted] = db.of('prescriptions', 'insert')[0];
    expect(inserted).toMatchObject({ consultation_id: 'c-1', patient_id: 'p-1', doctor_id: 'd-1', status: 'draft' });
    expect(inserted.prescription_number).toMatch(/^RX-\d{8}-\d{4}$/);
    const [rows] = db.of('prescription_items', 'insert')[0];
    expect(rows.map((r: any) => [r.prescription_id, r.medication_name, r.dosage, r.duration_days, r.sort_order, r.route])).toEqual([
      ['rx-1', 'Paracétamol', '500 mg', 5, 1, 'orale'],
      ['rx-1', 'Zinc', null, null, 2, 'orale'],
    ]);
  });

  it('reuses an existing draft instead of creating a second one', async () => {
    const db = mockDb({});
    await svc().saveDraft({ consultationId: 'c-1', patientId: 'p-1', doctorId: 'd-1', prescriptionId: 'rx-9', lines: [line()] });
    expect(db.of('prescriptions', 'insert')).toHaveLength(0);
    expect(db.of('prescription_items', 'eq')).toContainEqual(['prescription_id', 'rx-9']);
  });

  it('does not insert new lines when the old ones could not be removed', async () => {
    const db = mockDb({ prescription_items: [{ error: { message: 'boom' } }] });
    await expect(
      svc().saveDraft({ consultationId: 'c-1', patientId: 'p-1', doctorId: 'd-1', prescriptionId: 'rx-9', lines: [line()] }),
    ).rejects.toMatchObject({ kind: 'unavailable' });
    expect(db.of('prescription_items', 'insert')).toHaveLength(0);
  });

  it('explains that the patient must already have been consulted', async () => {
    mockDb({ prescriptions: [{ data: null, error: { code: '42501', message: 'new row violates row-level security policy for table "prescriptions"' } }] });
    await expect(
      svc().saveDraft({ consultationId: 'c-1', patientId: 'p-1', doctorId: 'd-1', prescriptionId: null, lines: [line()] }),
    ).rejects.toMatchObject({ kind: 'patient_not_consulted' });
  });
});

describe('signPrescription', () => {
  it('signs the draft with the hash of a random token, logs the event and notifies the patient', async () => {
    const db = mockDb({ prescriptions: [{ data: [{ id: 'rx-1' }] }] });
    await svc().signPrescription({ prescriptionId: 'rx-1', doctorId: 'd-1', license: ' CNOM-1 ' });

    const [update] = db.of('prescriptions', 'update')[0];
    expect(update).toMatchObject({ status: 'signed', signed_by: 'd-1', doctor_license_snapshot: 'CNOM-1', qr_token_hash: 'b'.repeat(64) });
    expect(db.of('prescriptions', 'eq')).toEqual(expect.arrayContaining([['id', 'rx-1'], ['doctor_id', 'd-1'], ['status', 'draft']]));
    expect(db.of('prescription_events', 'insert')[0][0]).toMatchObject({ prescription_id: 'rx-1', actor_id: 'd-1', event_type: 'signed' });
    expect(db.invoke).toHaveBeenCalledWith('notify-prescription-issued', { body: { prescriptionId: 'rx-1' } });
  });

  it('explains that a provider who is not validated cannot sign, and does not notify', async () => {
    const db = mockDb({ prescriptions: [{ data: null, error: { code: '42501', message: "Signature interdite : le prestataire n'est pas encore validé" } }] });
    await expect(svc().signPrescription({ prescriptionId: 'rx-1', doctorId: 'd-1', license: 'CNOM-1' })).rejects.toMatchObject({
      kind: 'provider_not_validated',
    });
    expect(db.invoke).not.toHaveBeenCalled();
  });

  it('reports a conflict when no draft was updated (already signed elsewhere)', async () => {
    const db = mockDb({ prescriptions: [{ data: [] }] });
    await expect(svc().signPrescription({ prescriptionId: 'rx-1', doctorId: 'd-1', license: 'CNOM-1' })).rejects.toMatchObject({ kind: 'conflict' });
    expect(db.invoke).not.toHaveBeenCalled();
  });

  it('stays signed when the notification fails', async () => {
    const db = mockDb({ prescriptions: [{ data: [{ id: 'rx-1' }] }] });
    db.invoke.mockRejectedValueOnce(new Error('offline'));
    await expect(svc().signPrescription({ prescriptionId: 'rx-1', doctorId: 'd-1', license: 'CNOM-1' })).resolves.toBeUndefined();
  });
});

describe('getWritingContext', () => {
  const consultation = (over: Record<string, unknown> = {}) => ({
    id: 'c-1',
    patient_id: 'p-1',
    child_id: null,
    patient: { first_name: 'Marie', last_name: 'Ilunga', date_of_birth: '1990-01-01', allergies: 'Pénicilline' },
    child: null,
    ...over,
  });

  it('loads the adult patient, the licence and the latest prescription of the consultation', async () => {
    mockDb({
      consultations: [{ data: consultation() }],
      healthcare_professionals: [{ data: { license_number: 'CNOM-1' } }],
      prescriptions: [{ data: { id: 'rx-1', status: 'draft', prescription_number: 'RX-1', prescription_items: [
        { medication_name: 'B', sort_order: 2 }, { medication_name: 'A', sort_order: 1, duration_days: 3 },
      ] } }],
    });
    const ctx = await svc().getWritingContext('c-1', 'd-1');
    expect(ctx).toMatchObject({ patientId: 'p-1', patientName: 'Marie Ilunga', isChild: false, allergies: 'Pénicilline', weightKg: null, license: 'CNOM-1' });
    expect(ctx.prescription).toMatchObject({ id: 'rx-1', status: 'draft', number: 'RX-1' });
    expect(ctx.prescription.lines.map((l: any) => [l.name, l.durationDays])).toEqual([['A', 3], ['B', null]]);
  });

  it("shows the child's name, allergies and known weight rather than the parent's", async () => {
    mockDb({
      consultations: [{ data: consultation({ child_id: 'k-1', child: { first_name: 'Léa', last_name: 'Ilunga', date_of_birth: '2020-01-01', allergies: null } }) }],
      patient_child_measurements: [{ data: { weight_kg: '18.5' } }],
    });
    const ctx = await svc().getWritingContext('c-1', 'd-1');
    expect(ctx).toMatchObject({ patientName: 'Léa Ilunga', isChild: true, allergies: '', weightKg: 18.5, license: '', prescription: null });
  });

  it('reports allergies as unknown, never as none, when the child record cannot be read', async () => {
    mockDb({ consultations: [{ data: consultation({ child_id: 'k-1' }) }] });
    const ctx = await svc().getWritingContext('c-1', 'd-1');
    expect(ctx).toMatchObject({ isChild: true, patientName: '', allergies: null, age: null });
  });
});
