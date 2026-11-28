import {
  PRO_PROJECT_REF,
  UAT_PROJECT_REF,
  expectedProjectRef,
  projectRefFromKey,
  projectRefFromUrl,
  supabaseTargetProblem,
} from './supabaseTarget';

const UAT_URL = `https://${UAT_PROJECT_REF}.supabase.co`;
const PRO_URL = `https://${PRO_PROJECT_REF}.supabase.co`;

/** Fausse clé JWT de test (en-tête et signature factices), portant seulement un `ref`. */
const fakeKey = (ref: string): string => {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${b64({ alg: 'none' })}.${b64({ role: 'anon', ref })}.fake-signature`;
};

describe('supabaseTarget', () => {
  it('attend UAT pour development et uat, Pro pour production', () => {
    expect(expectedProjectRef('development')).toBe(UAT_PROJECT_REF);
    expect(expectedProjectRef('uat')).toBe(UAT_PROJECT_REF);
    expect(expectedProjectRef('production')).toBe(PRO_PROJECT_REF);
  });

  it("extrait la référence de l'URL et de la clé, sinon null", () => {
    expect(projectRefFromUrl(`${UAT_URL}/`)).toBe(UAT_PROJECT_REF);
    expect(projectRefFromUrl('https://example.com')).toBeNull();
    expect(projectRefFromUrl(undefined)).toBeNull();
    expect(projectRefFromKey(fakeKey(PRO_PROJECT_REF))).toBe(PRO_PROJECT_REF);
    expect(projectRefFromKey('sb_publishable_abc')).toBeNull();
    expect(projectRefFromKey('a.b.c')).toBeNull();
    expect(projectRefFromKey(undefined)).toBeNull();
  });

  it('cohérent : null pour chaque couple environnement / projet', () => {
    expect(supabaseTargetProblem({ url: UAT_URL, anonKey: fakeKey(UAT_PROJECT_REF), appEnv: 'development' })).toBeNull();
    expect(supabaseTargetProblem({ url: UAT_URL, anonKey: fakeKey(UAT_PROJECT_REF), appEnv: 'uat' })).toBeNull();
    expect(supabaseTargetProblem({ url: PRO_URL, anonKey: fakeKey(PRO_PROJECT_REF), appEnv: 'production' })).toBeNull();
  });

  it("URL absente : rien à signaler ici (configurationProblem s'en charge)", () => {
    expect(supabaseTargetProblem({ appEnv: 'production' })).toBeNull();
  });

  it('uat avec URL Pro : bloquant', () => {
    const problem = supabaseTargetProblem({ url: PRO_URL, appEnv: 'uat' });
    expect(problem?.blocking).toBe(true);
    expect(problem?.message).toContain(PRO_PROJECT_REF);
    expect(problem?.message).toContain(UAT_PROJECT_REF);
  });

  it('development avec URL Pro : bloquant', () => {
    expect(supabaseTargetProblem({ url: PRO_URL, appEnv: 'development' })?.blocking).toBe(true);
  });

  it('production avec URL UAT : journal seul, non bloquant', () => {
    const problem = supabaseTargetProblem({ url: UAT_URL, appEnv: 'production' });
    expect(problem).not.toBeNull();
    expect(problem?.blocking).toBe(false);
  });

  it("clé d'un autre projet que l'URL : incohérence, sans jamais citer la clé", () => {
    const key = fakeKey(UAT_PROJECT_REF);
    const problem = supabaseTargetProblem({ url: PRO_URL, anonKey: key, appEnv: 'production' });
    expect(problem?.blocking).toBe(false);
    expect(problem?.message).not.toContain(key);
  });

  it("URL qui n'est pas un projet Supabase : incohérence", () => {
    expect(supabaseTargetProblem({ url: 'https://example.com', appEnv: 'uat' })?.blocking).toBe(true);
  });
});
