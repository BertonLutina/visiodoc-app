import { netAmount, parseFeePercent } from './providerFee';

describe('netAmount', () => {
  // Même formule que le serveur (migration 20261029233000) : net = brut × (1 − frais).
  it('deducts the platform fee from the tariff', () => {
    expect(netAmount(25000, 0.04)).toBe(24000);
    expect(netAmount(10, 0.015)).toBe(9.85);
  });
  it('is unknown when either value is missing', () => {
    expect(netAmount(null, 0.04)).toBeNull();
    expect(netAmount(25000, null)).toBeNull();
  });
});

describe('parseFeePercent', () => {
  it('accepts a fraction, as a number or a decimal string', () => {
    expect(parseFeePercent(0.04)).toBe(0.04);
    expect(parseFeePercent('0.2')).toBe(0.2);
  });
  it('refuses anything that is not a fraction below 1', () => {
    for (const v of [null, undefined, '', 'abc', -0.1, 1, 4]) expect(parseFeePercent(v)).toBeNull();
  });
});
