const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabaseConfigured: true, supabase: { rpc: (...a: unknown[]) => mockRpc(...a) } }));

import { accessLogKey, logMedicalRecordAccess } from './medicalRecordAccessLog';

const input = { patientId: 'p1', medicalRecordIds: ['r2', 'r1', 'r1'], childId: null as string | null };

describe('logMedicalRecordAccess', () => {
  beforeEach(() => {
    mockRpc.mockReset();
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  it('makes ONE rpc call with every displayed record, channel "mobile" and no practitioner id', async () => {
    mockRpc.mockResolvedValue({ error: null });
    await expect(logMedicalRecordAccess(input)).resolves.toBe('logged');
    expect(mockRpc).toHaveBeenCalledTimes(1);
    expect(mockRpc).toHaveBeenCalledWith('log_medical_record_access', {
      p_patient_id: 'p1',
      p_medical_record_ids: ['r2', 'r1'],
      p_child_id: null,
      p_channel: 'mobile',
    });
  });

  it("sends the child's id for a child's record", async () => {
    mockRpc.mockResolvedValue({ error: null });
    await logMedicalRecordAccess({ ...input, childId: 'c9' });
    expect(mockRpc.mock.calls[0][1].p_child_id).toBe('c9');
  });

  it('does not call the server when no record is displayed', async () => {
    await expect(logMedicalRecordAccess({ ...input, medicalRecordIds: [] })).resolves.toBe('skipped');
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('never throws: 42501, missing function, other error and network failure are all non blocking', async () => {
    mockRpc.mockResolvedValueOnce({ error: { code: '42501' } });
    await expect(logMedicalRecordAccess(input)).resolves.toBe('denied');
    mockRpc.mockResolvedValueOnce({ error: { code: 'PGRST202' } });
    await expect(logMedicalRecordAccess(input)).resolves.toBe('unavailable');
    mockRpc.mockResolvedValueOnce({ error: { code: 'XX000' } });
    await expect(logMedicalRecordAccess(input)).resolves.toBe('failed');
    mockRpc.mockRejectedValueOnce(new Error('network'));
    await expect(logMedicalRecordAccess(input)).resolves.toBe('failed');
    expect(mockRpc).toHaveBeenCalledTimes(4); // aucun nouvel essai après 42501
  });
});

describe('accessLogKey', () => {
  it('is the same for the same opening whatever the order, and differs for another child', () => {
    expect(accessLogKey(input)).toBe(accessLogKey({ ...input, medicalRecordIds: ['r1', 'r2'] }));
    expect(accessLogKey(input)).not.toBe(accessLogKey({ ...input, childId: 'c9' }));
  });
});
