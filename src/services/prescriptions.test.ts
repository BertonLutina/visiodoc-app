const HASH = 'a'.repeat(64);
const NOW = Date.parse('2026-12-05T12:00:00Z');

describe('prescription rules', () => {
  const rules = () => require('./prescriptions');

  it('marks a deliverable prescription past its expiry as expired', () => {
    const { effectiveStatus } = rules();
    expect(effectiveStatus('signed', '2026-12-05T11:59:59Z', NOW)).toBe('expired');
    expect(effectiveStatus('issued', '2026-12-06T00:00:00Z', NOW)).toBe('issued');
    expect(effectiveStatus('dispensed', '2026-01-01T00:00:00Z', NOW)).toBe('dispensed');
    expect(effectiveStatus('n_importe_quoi', null, NOW)).toBe('draft');
  });

  it('builds the verification URL only for a deliverable prescription with a valid hash', () => {
    const { prescriptionQrUrl } = rules();
    expect(prescriptionQrUrl('signed', HASH)).toBe(`https://visiodoc.cd/?verify_rx=${HASH}`);
    expect(prescriptionQrUrl('partially_dispensed', HASH)).not.toBeNull();
    for (const s of ['draft', 'dispensed', 'cancelled', 'expired']) expect(prescriptionQrUrl(s, HASH)).toBeNull();
    expect(prescriptionQrUrl('signed', null)).toBeNull();
    expect(prescriptionQrUrl('signed', 'abc&x=1')).toBeNull();
  });
});

describe('getMyPrescriptions', () => {
  beforeEach(() => jest.resetModules());
  afterEach(() => jest.dontMock('@/lib/supabase'));

  function mockDb(rows: any[], doctors: any[], error: any = null) {
    const calls: Record<string, any[]> = {};
    const from = jest.fn((table: string) => {
      const result = table === 'prescriptions' ? { data: error ? null : rows, error } : { data: doctors, error: null };
      const q: any = { then: (ok: any, ko: any) => Promise.resolve(result).then(ok, ko) };
      for (const m of ['select', 'eq', 'in', 'order']) {
        q[m] = jest.fn((...a: any[]) => {
          (calls[`${table}.${m}`] ??= []).push(a);
          return q;
        });
      }
      return q;
    });
    jest.doMock('@/lib/supabase', () => ({ supabase: { from }, supabaseConfigured: true }));
    return calls;
  }

  const row = {
    id: 'rx-1',
    prescription_number: 'RX-001',
    status: 'signed',
    prescribed_at: '2026-12-01T09:00:00Z',
    expires_at: null,
    qr_token_hash: HASH,
    doctor_id: 'doc-1',
    consultation: { child_id: 'kid-1' },
    prescription_items: [
      { id: 'b', medication_name: 'Zinc', dosage: '20 mg', sort_order: 2, duration_days: null },
      { id: 'a', medication_name: 'Paracétamol', dosage: '500 mg', sort_order: 1, duration_days: 5, frequency: '3x/jour' },
    ],
  };

  it('reads only the signed-in patient rows and the doctor through provider_identity', async () => {
    const calls = mockDb([row], [{ id: 'doc-1', first_name: 'Jean', last_name: 'Kabasele' }]);
    const { getMyPrescriptions } = require('./prescriptions');
    const [rx] = await getMyPrescriptions('pat-1', NOW);

    expect(calls['prescriptions.eq']).toContainEqual(['patient_id', 'pat-1']);
    expect(calls['provider_identity.in']).toContainEqual(['id', ['doc-1']]);
    expect(rx).toMatchObject({ number: 'RX-001', status: 'signed', childId: 'kid-1', doctorName: 'Jean Kabasele' });
    expect(rx.qrUrl).toContain(HASH);
    expect(rx.items.map((i: any) => i.name)).toEqual(['Paracétamol', 'Zinc']);
    expect(rx.items[0]).toMatchObject({ dosage: '500 mg', frequency: '3x/jour', durationDays: 5 });
  });

  it('propagates a read error', async () => {
    mockDb([], [], { message: 'boom' });
    const { getMyPrescriptions } = require('./prescriptions');
    await expect(getMyPrescriptions('pat-1')).rejects.toMatchObject({ message: 'boom' });
  });

  it('shows a demo prescription without a backend', async () => {
    jest.doMock('@/lib/supabase', () => ({ supabase: null, supabaseConfigured: false }));
    const { getMyPrescriptions } = require('./prescriptions');
    const [demo] = await getMyPrescriptions('pat-1');
    expect(demo.number).toBe('RX-DEMO-001');
    expect(demo.qrUrl).toContain('?verify_rx=');
    expect(demo.items.length).toBeGreaterThan(0);
  });
});
