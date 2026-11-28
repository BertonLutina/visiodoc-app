const mockInvoke = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { functions: { invoke: (...a: unknown[]) => mockInvoke(...a) } } }));

import {
  docsWhatsappKind,
  docsWhatsappMessage,
  resetProviderDocsCalls,
  sendProviderDocsOnce,
  sendProviderDocsWhatsapp,
} from './providerDocsWhatsapp';

const httpError = (status: number, body: unknown = {}) => ({ context: { status, json: async () => body } });

beforeEach(() => {
  mockInvoke.mockReset();
  resetProviderDocsCalls();
});

describe('docsWhatsappKind', () => {
  it('sent: true => sent', () => expect(docsWhatsappKind(200, { ok: true, sent: true })).toBe('sent'));
  it.each(['phone_not_verified', 'already_sent_recently', 'template_not_configured'])('reason %s', (reason) => {
    expect(docsWhatsappKind(200, { ok: true, sent: false, reason })).toBe(reason);
  });
  it('raison inconnue ou corps vide => unknown, jamais une erreur', () => {
    expect(docsWhatsappKind(200, { ok: true, sent: false, reason: 'autre' })).toBe('unknown');
    expect(docsWhatsappKind(200, null)).toBe('unknown');
  });
  it('429 => rate_limited ; 401/403 => unauthorized ; 405/500 => unknown', () => {
    expect(docsWhatsappKind(429, {})).toBe('rate_limited');
    expect(docsWhatsappKind(401, {})).toBe('unauthorized');
    expect(docsWhatsappKind(403, {})).toBe('unauthorized');
    expect(docsWhatsappKind(405, {})).toBe('unknown');
    expect(docsWhatsappKind(500, {})).toBe('unknown');
  });
});

describe('sendProviderDocsWhatsapp', () => {
  it('appelle la fonction SANS corps et ne lève jamais', async () => {
    mockInvoke.mockResolvedValue({ data: { ok: true, sent: true }, error: null });
    await expect(sendProviderDocsWhatsapp()).resolves.toBe('sent');
    expect(mockInvoke).toHaveBeenCalledWith('send-provider-docs-whatsapp');
  });
  it('traduit une erreur HTTP 429 sans lever', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: httpError(429) });
    await expect(sendProviderDocsWhatsapp()).resolves.toBe('rate_limited');
  });
  it('réseau coupé : unknown, sans lever', async () => {
    mockInvoke.mockRejectedValue(new Error('network'));
    await expect(sendProviderDocsWhatsapp()).resolves.toBe('unknown');
  });
});

describe('sendProviderDocsOnce', () => {
  it('un seul appel par prestataire', async () => {
    mockInvoke.mockResolvedValue({ data: { ok: true, sent: false, reason: 'phone_not_verified' }, error: null });
    sendProviderDocsOnce('u1');
    sendProviderDocsOnce('u1');
    sendProviderDocsOnce('u2');
    await Promise.resolve();
    expect(mockInvoke).toHaveBeenCalledTimes(2);
  });
  it('id vide : aucun appel', () => {
    sendProviderDocsOnce('');
    expect(mockInvoke).not.toHaveBeenCalled();
  });
});

describe('docsWhatsappMessage', () => {
  it('ne contient jamais de numéro de téléphone', () => {
    for (const k of ['sent', 'already_sent_recently', 'phone_not_verified', 'template_not_configured', 'rate_limited', 'unknown'] as const) {
      expect(docsWhatsappMessage(k)).not.toMatch(/\+?\d{6,}/);
    }
  });
});
