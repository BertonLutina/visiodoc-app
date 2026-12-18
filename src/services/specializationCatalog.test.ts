const { specKey, specCode, mergeCatalog, suggestSpecializations } = require('./specializationCatalog');

describe('specialization catalog', () => {
  it('normalizes keys like the database', () => {
    expect(specKey('  Pédiatrie ')).toBe('pediatrie');
  });
  it('builds a stable code', () => {
    expect(specCode('Médecine du sport')).toBe('MEDECINE_DU_SPORT');
  });
  it('merges without duplicates, accent-insensitive', () => {
    expect(mergeCatalog(['Pédiatrie', 'Cardiologie'], ['pediatrie', 'Zoothérapie'])).toEqual([
      'Cardiologie',
      'Pédiatrie',
      'Zoothérapie',
    ]);
  });
  it('returns only labels missing from the official list', async () => {
    const out = await suggestSpecializations('u1', ['Cardiologie', 'Rolfing'], ['Cardiologie']);
    expect(out).toEqual(['Rolfing']);
  });
});

describe('official catalogue source (service_types.label is dropped on Pro)', () => {
  const load = (tables: Record<string, { data: any; error: any }>) => {
    jest.resetModules();
    jest.doMock('@/lib/supabase', () => ({
      supabaseConfigured: true,
      supabase: {
        from: (name: string) => {
          const result = tables[name] ?? { data: null, error: { message: 'unknown table' } };
          const chain: any = { select: () => chain, eq: () => chain, order: () => chain, then: (r: any) => r(result) };
          return chain;
        },
      },
    }));
    return require('./specializationCatalog');
  };
  afterEach(() => jest.dontMock('@/lib/supabase'));

  it('reads specialties(id, labels) first', async () => {
    const { getServiceTypeCatalog } = load({
      specialties: { data: [{ id: 'a1', labels: { fr: 'Cardiologie' } }], error: null },
    });
    await expect(getServiceTypeCatalog()).resolves.toEqual([{ id: 'a1', label: 'Cardiologie' }]);
  });

  it('falls back to service_types when specialties is unreadable', async () => {
    const { getServiceTypeCatalog } = load({
      specialties: { data: null, error: { message: 'denied' } },
      service_types: { data: [{ id: 'b2', label: 'Pédiatrie' }], error: null },
    });
    await expect(getServiceTypeCatalog()).resolves.toEqual([{ id: 'b2', label: 'Pédiatrie' }]);
  });

  it('returns the embedded list when nothing is readable (never crashes)', async () => {
    const { getApprovedSpecializations } = load({
      specialties: { data: null, error: { message: 'x' } },
      service_types: { data: null, error: { message: 'column label does not exist' } },
    });
    const list = await getApprovedSpecializations();
    expect(list.length).toBeGreaterThan(0);
  });
});
