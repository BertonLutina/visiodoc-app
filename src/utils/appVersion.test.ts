import { compareVersions, evaluateMinVersion, parseVersion, safeStoreUrl } from './appVersion';

describe('parseVersion / compareVersions', () => {
  it('lit 1.2.3, v1.2 et ignore les suffixes', () => {
    expect(parseVersion('1.2.3')).toEqual([1, 2, 3]);
    expect(parseVersion('v1.2')).toEqual([1, 2, 0]);
    expect(parseVersion('2.0.0-beta.1')).toEqual([2, 0, 0]);
  });
  it('illisible ou absent : null', () => {
    for (const v of ['', 'abc', null, undefined, 5]) expect(parseVersion(v)).toBeNull();
  });
  it('compare numériquement, pas en texte (1.10.0 > 1.9.0)', () => {
    expect(compareVersions('1.10.0', '1.9.0')).toBeGreaterThan(0);
    expect(compareVersions('1.0.0', '1.0.1')).toBeLessThan(0);
    expect(compareVersions('1.0', '1.0.0')).toBe(0);
  });
});

describe('evaluateMinVersion', () => {
  const payload = { ios: '1.2.0', android: '2.0.0', ios_store_url: 'https://apps.apple.com/app/id1', android_store_url: 'https://play.google.com/store/apps/details?id=com.visiodoc.app' };
  it('bloque sous le seuil, avec le lien de la bonne boutique', () => {
    expect(evaluateMinVersion(payload, 'ios', '1.1.9')).toEqual({ required: true, storeUrl: 'https://apps.apple.com/app/id1' });
    expect(evaluateMinVersion(payload, 'android', '1.9.9').storeUrl).toContain('play.google.com');
  });
  it('ne bloque pas à la version minimale ni au-dessus', () => {
    expect(evaluateMinVersion(payload, 'ios', '1.2.0').required).toBe(false);
    expect(evaluateMinVersion(payload, 'ios', '3.0.0').required).toBe(false);
  });
  it('seuil 0.0.0 : jamais de blocage', () => {
    expect(evaluateMinVersion({ ios: '0.0.0', android: '0.0.0' }, 'ios', '1.0.0').required).toBe(false);
  });
  it('charge illisible, plateforme web, version locale inconnue : jamais de blocage', () => {
    expect(evaluateMinVersion(null, 'ios', '1.0.0').required).toBe(false);
    expect(evaluateMinVersion('x', 'ios', '1.0.0').required).toBe(false);
    expect(evaluateMinVersion(payload, 'web', '0.0.1').required).toBe(false);
    expect(evaluateMinVersion(payload, 'ios', null).required).toBe(false);
    expect(evaluateMinVersion({ ios: 'n/a' }, 'ios', '1.0.0').required).toBe(false);
  });
  it('lien de boutique : https uniquement', () => {
    expect(safeStoreUrl('https://x.test/a')).toBe('https://x.test/a');
    for (const bad of ['javascript:alert(1)', 'http://x.test', 'market://details?id=a', '', null, 'https://a b']) {
      expect(safeStoreUrl(bad)).toBeNull();
    }
  });
});
