import { generatePatientPublicId } from './publicId';

describe('generatePatientPublicId', () => {
  it('returns pat_ followed by 10 lowercase alphanumerics', () => {
    for (let i = 0; i < 20; i++) expect(generatePatientPublicId()).toMatch(/^pat_[a-z0-9]{10}$/);
  });
  it('is deterministic with a fixed random source', () => {
    expect(generatePatientPublicId(() => 0)).toBe('pat_aaaaaaaaaa');
  });
});
