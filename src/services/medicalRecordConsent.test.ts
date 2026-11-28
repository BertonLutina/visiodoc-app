import { consentState, mapConsentRows } from './medicalRecordConsent';

const NOW = new Date('2026-11-28T12:00:00Z').getTime();

describe('consentState', () => {
  it('accordé sans expiration', () => {
    expect(consentState({ consent_status: 'granted' }, NOW)).toBe('granted');
  });
  it('accordé mais expiré par la date', () => {
    expect(consentState({ consent_status: 'granted', expires_at: '2026-11-01T00:00:00Z' }, NOW)).toBe('expired');
  });
  it('accordé et pas encore expiré', () => {
    expect(consentState({ consent_status: 'granted', expires_at: '2026-12-31T00:00:00Z' }, NOW)).toBe('granted');
  });
  it('révoqué et expiré gardent leur statut', () => {
    expect(consentState({ consent_status: 'revoked' }, NOW)).toBe('revoked');
    expect(consentState({ consent_status: 'expired' }, NOW)).toBe('expired');
  });
  it('statut inconnu vaut en attente', () => {
    expect(consentState({ consent_status: 'x' }, NOW)).toBe('pending');
  });
});

describe('mapConsentRows', () => {
  it('trie les accès accordés en premier et nomme les praticiens', () => {
    const rows = [
      { id: '1', doctor_id: 'a', consent_status: 'revoked' },
      { id: '2', doctor_id: 'b', consent_status: 'granted', granted_at: '2026-11-10T00:00:00Z' },
      { id: '3', doctor_id: 'c', consent_status: 'granted', granted_at: '2026-11-20T00:00:00Z' },
    ];
    const out = mapConsentRows(rows, { b: 'Dr Kasa' }, 'Praticien', NOW);
    expect(out.map((r) => r.doctorId)).toEqual(['c', 'b', 'a']);
    expect(out[1].doctorName).toBe('Dr Kasa');
    expect(out[0].doctorName).toBe('Praticien');
  });
  it('ignore les lignes sans praticien et une réponse invalide', () => {
    expect(mapConsentRows([{ id: 'x' }], {}, 'P', NOW)).toEqual([]);
    expect(mapConsentRows(null, {}, 'P', NOW)).toEqual([]);
  });
});
