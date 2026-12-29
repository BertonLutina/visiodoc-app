import { toE164 } from './phone';

describe('toE164 (local or international input -> +<dial><national>)', () => {
  it('converts a local number with a leading 0', () => {
    expect(toE164('0899999999', '+243')).toBe('+243899999999');
  });

  it('converts a local number without the leading 0', () => {
    expect(toE164('899999999', '+243')).toBe('+243899999999');
  });

  it('drops spaces and separators of a +international number without double-prefixing', () => {
    expect(toE164('+243 899 999 999', '+243')).toBe('+243899999999');
    expect(toE164('+243 81 234 5678', '+243')).toBe('+243812345678');
    expect(toE164('+243-899-999-999', '+243')).toBe('+243899999999');
  });

  it('converts a 00-prefixed international number without double-prefixing', () => {
    expect(toE164('00243899999999', '+243')).toBe('+243899999999');
  });

  it('leaves a number already in E.164 unchanged', () => {
    expect(toE164('+243899999999', '+243')).toBe('+243899999999');
    expect(toE164('+227 90 12 34 56', '+243')).toBe('+22790123456');
  });

  it("uses the chosen country's dial code (Niger)", () => {
    expect(toE164('90 12 34 56', '+227')).toBe('+22790123456');
  });

  it('returns undefined for empty, blank or digit-less input', () => {
    expect(toE164('', '+243')).toBeUndefined();
    expect(toE164('   ', '+243')).toBeUndefined();
    expect(toE164(undefined, '+243')).toBeUndefined();
    expect(toE164('+', '+243')).toBeUndefined();
    expect(toE164('abc', '+243')).toBeUndefined();
  });
});

describe('toE164 literal cases (final review)', () => {
  it.each([
    ['+243 899 999 999', '+243899999999'],
    ['+243-899-999-999', '+243899999999'],
    ['0899999999', '+243899999999'],
    ['899999999', '+243899999999'],
    ['00243899999999', '+243899999999'],
    ['243899999999', '+243899999999'],
    ['243 899 999 999', '+243899999999'],
  ])('%s -> %s (never a doubled country code)', (input, expected) => {
    expect(toE164(input, '+243')).toBe(expected);
  });

  it('treats digits already starting with the Niger code (8-digit numbers) as international', () => {
    expect(toE164('22790123456', '+227')).toBe('+22790123456');
  });

  it('still prefixes a local number that merely starts with the dial digits but is too short', () => {
    expect(toE164('243123456', '+243')).toBe('+243243123456');
  });

  it("returns undefined (invalid marker) for zeros only, not '+'", () => {
    expect(toE164('000', '+243')).toBeUndefined();
    expect(toE164('00', '+243')).toBeUndefined();
    expect(toE164('0', '+243')).toBeUndefined();
  });
});


describe('toE164 with a world dialling code (Belgium, Portugal, France)', () => {
  it('converts a Belgian national number with +32', () => {
    expect(toE164('0475 12 34 56', '+32')).toBe('+32475123456');
    expect(toE164('475123456', '+32')).toBe('+32475123456');
  });
  it('does not double-prefix a Belgian number typed with its code', () => {
    expect(toE164('32475123456', '+32')).toBe('+32475123456');
    expect(toE164('+32475123456', '+243')).toBe('+32475123456');
    expect(toE164('0032475123456', '+243')).toBe('+32475123456');
  });
});

import { isValidE164, mapInvalidPhoneError, phoneIssue } from './phone';

describe('isValidE164 (même règle que le serveur : E.164 valide pour son pays)', () => {
  it('accepts real numbers', () => {
    expect(isValidE164('+243812345678')).toBe(true);
    expect(isValidE164('+32475123456')).toBe(true);
    expect(isValidE164('+22790123456')).toBe(true);
  });
  it('refuses placeholders, wrong length and missing +', () => {
    expect(isValidE164('+2430000000000')).toBe(false);
    expect(isValidE164('+24381234')).toBe(false);
    expect(isValidE164('812345678')).toBe(false);
    expect(isValidE164('')).toBe(false);
    expect(isValidE164(undefined)).toBe(false);
  });
});

describe('phoneIssue', () => {
  it('is null for an empty (optional) or valid number', () => {
    expect(phoneIssue('')).toBeNull();
    expect(phoneIssue(undefined)).toBeNull();
    expect(phoneIssue('+243812345678')).toBeNull();
  });
  it('gives the clear message for an invalid number', () => {
    expect(phoneIssue('+2431')).toBe('Numéro invalide pour ce pays. Vérifie l’indicatif et le numéro.');
  });
});

describe('mapInvalidPhoneError', () => {
  const message = 'Numéro invalide pour ce pays. Vérifie l’indicatif et le numéro.';
  it('maps Postgres 22023, the function code and the message text', () => {
    expect((mapInvalidPhoneError({ code: '22023', message: 'x' }) as Error).message).toBe(message);
    expect((mapInvalidPhoneError({ code: 'INVALID_PHONE_FORMAT' }) as Error).message).toBe(message);
    expect((mapInvalidPhoneError({ message: 'INVALID_PHONE_FORMAT: phone' }) as Error).message).toBe(message);
  });
  it('leaves other errors untouched', () => {
    const other = { code: '23505', message: 'dup' };
    expect(mapInvalidPhoneError(other)).toBe(other);
  });
});
