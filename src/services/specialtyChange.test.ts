import {
  buildRequestRow,
  mapRequests,
  mapSpecialties,
  specialtyLabel,
  specialtyRequestIssue,
  type SpecialtyRequest,
} from './specialtyChange';

const pendingReq: SpecialtyRequest = { id: 'r1', status: 'pending', label: 'X', isProposal: false, createdAt: null };
const doneReq: SpecialtyRequest = { ...pendingReq, id: 'r2', status: 'approved' };

describe('specialtyLabel / mapSpecialties', () => {
  it('prend la langue demandée, sinon le français', () => {
    expect(specialtyLabel({ fr: 'Cardiologie', en: 'Cardiology' }, 'en')).toBe('Cardiology');
    expect(specialtyLabel({ fr: 'Cardiologie' }, 'sw')).toBe('Cardiologie');
    expect(specialtyLabel(null, 'fr')).toBe('');
  });
  it('trie et ignore les lignes sans libellé', () => {
    const out = mapSpecialties(
      [
        { id: 'b', labels: { fr: 'Pédiatrie' } },
        { id: 'a', labels: { fr: 'Cardiologie' } },
        { id: 'c', labels: {} },
      ],
      'fr',
    );
    expect(out.map((s) => s.id)).toEqual(['a', 'b']);
  });
});

describe('specialtyRequestIssue', () => {
  it('refuse une demande vide, identique à l\'actuelle, trop longue ou en double', () => {
    expect(specialtyRequestIssue(null, 'a', [])).toBe('EMPTY');
    expect(specialtyRequestIssue({ label: '  ' }, 'a', [])).toBe('EMPTY');
    expect(specialtyRequestIssue({ serviceTypeId: 'a' }, 'a', [])).toBe('SAME_AS_CURRENT');
    expect(specialtyRequestIssue({ label: 'x'.repeat(81) }, 'a', [])).toBe('TOO_LONG');
    expect(specialtyRequestIssue({ serviceTypeId: 'b' }, 'a', [pendingReq])).toBe('ALREADY_PENDING');
  });
  it('accepte un choix valide, même avec une ancienne demande traitée', () => {
    expect(specialtyRequestIssue({ serviceTypeId: 'b' }, 'a', [doneReq])).toBeNull();
    expect(specialtyRequestIssue({ label: 'Médecine du sport' }, null, [])).toBeNull();
  });
});

describe('buildRequestRow', () => {
  it('spécialité du catalogue : requested_service_type_id, pas de libellé', () => {
    expect(buildRequestRow('p1', 'a', { serviceTypeId: 'b' })).toEqual({
      provider_id: 'p1',
      current_service_type_id: 'a',
      requested_service_type_id: 'b',
      status: 'pending',
    });
  });
  it('proposition libre : requested_label sans requested_service_type_id', () => {
    const row = buildRequestRow('p1', null, { label: ' Médecine du sport ' });
    expect(row).toEqual({
      provider_id: 'p1',
      current_service_type_id: null,
      requested_label: 'Médecine du sport',
      status: 'pending',
    });
    expect('requested_service_type_id' in row).toBe(false);
  });
});

describe('mapRequests', () => {
  it('résout le libellé du catalogue et marque les propositions', () => {
    const out = mapRequests(
      [
        { id: '1', status: 'approved', requested_service_type_id: 'b', created_at: '2026-11-01T00:00:00Z' },
        { id: '2', status: 'rejected', requested_label: 'Nouvelle', requested_service_type_id: null },
        { id: '3', status: 'weird', requested_service_type_id: 'zz' },
      ],
      [{ id: 'b', label: 'Pédiatrie' }],
    );
    expect(out[0]).toMatchObject({ label: 'Pédiatrie', status: 'approved', isProposal: false });
    expect(out[1]).toMatchObject({ label: 'Nouvelle', status: 'rejected', isProposal: true });
    expect(out[2].status).toBe('pending');
  });
});
