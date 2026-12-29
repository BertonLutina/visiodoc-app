import { authErrorMessage, roleMismatchError, roleMismatchExpected, roleMismatchMessage } from './authError';

describe('role mismatch (une porte, un rôle : comme le web)', () => {
  it('carries the door role and is recognised', () => {
    expect(roleMismatchExpected(roleMismatchError('patient'))).toBe('patient');
    expect(roleMismatchExpected(roleMismatchError('provider'))).toBe('provider');
    expect(roleMismatchExpected(new Error('autre'))).toBeNull();
  });

  it('points the user to the right door and never reads as a generic failure', () => {
    expect(roleMismatchMessage('patient')).toBe("Ce compte n'est pas un compte patient. Utilise l'entrée praticien.");
    expect(roleMismatchMessage('provider')).toBe("Ce compte n'est pas un compte praticien. Utilise l'entrée patient.");
    expect(authErrorMessage(roleMismatchError('patient'))).toBe(roleMismatchMessage('patient'));
  });
});
