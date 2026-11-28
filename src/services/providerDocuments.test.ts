const mockRpc = jest.fn();
const mockInvoke = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => mockRpc(...a), functions: { invoke: (...a: unknown[]) => mockInvoke(...a) } } }));

import {
  classifyUploadError,
  getProviderDocumentUrl,
  listProviderOnboardingDocuments,
  normalizeDocuments,
  precheckDocument,
  receivedCount,
  uploadProviderDocument,
} from './providerDocuments';

beforeEach(() => {
  mockRpc.mockReset();
  mockInvoke.mockReset();
});

describe('normalizeDocuments', () => {
  it('toujours 3 lignes dans l’ordre identity, diploma, order_registration', () => {
    const docs = normalizeDocuments([{ document_type: 'order_registration', status: 'received', received_at: '2026-11-20T10:00:00Z' }]);
    expect(docs.map((d) => d.documentType)).toEqual(['identity', 'diploma', 'order_registration']);
    expect(docs.map((d) => d.status)).toEqual(['missing', 'missing', 'received']);
    expect(receivedCount(docs)).toBe(1);
  });
  it('ligne absente, statut inconnu ou charge illisible = manquant', () => {
    expect(normalizeDocuments(null).every((d) => d.status === 'missing')).toBe(true);
    expect(normalizeDocuments([{ document_type: 'identity', status: 'weird' }])[0].status).toBe('missing');
  });
  it('le motif n’apparaît que pour un refus', () => {
    const docs = normalizeDocuments([
      { document_type: 'identity', status: 'refused', refusal_reason: 'Illisible' },
      { document_type: 'diploma', status: 'received', refusal_reason: 'ancien' },
    ]);
    expect(docs[0].refusalReason).toBe('Illisible');
    expect(docs[1].refusalReason).toBeNull();
  });
});

describe('precheckDocument', () => {
  it('refuse vide, trop gros, mauvais type ; accepte PDF/JPEG/PNG ≤ 5 Mo', () => {
    expect(precheckDocument({ uri: 'f', name: 'a.pdf', mimeType: 'application/pdf', size: 0 })).toBe('FILE_EMPTY');
    expect(precheckDocument({ uri: 'f', name: 'a.pdf', mimeType: 'application/pdf', size: 5 * 1024 * 1024 + 1 })).toBe('FILE_TOO_LARGE');
    expect(precheckDocument({ uri: 'f', name: 'a.gif', mimeType: 'image/gif', size: 10 })).toBe('UNSUPPORTED_FILE_TYPE');
    expect(precheckDocument({ uri: 'f', name: 'a.png', mimeType: 'image/png', size: 5 * 1024 * 1024 })).toBeNull();
    expect(precheckDocument({ uri: 'f', name: 'a.jpg', mimeType: 'image/jpeg' })).toBeNull();
  });
});

describe('classifyUploadError', () => {
  it('429, 404 et codes serveur', () => {
    expect(classifyUploadError(429, {}).code).toBe('RATE_LIMITED');
    expect(classifyUploadError(404, {}).code).toBe('NOT_AVAILABLE');
    expect(classifyUploadError(400, { code: 'IMAGE_RESOLUTION_TOO_LOW', error: 'Image trop petite (200×200 px, minimum 400×400 px).' }).message).toContain('200×200');
    expect(classifyUploadError(400, { code: 'SECURITY_SCAN_REJECTED' }).code).toBe('SECURITY_SCAN_REJECTED');
    expect(classifyUploadError(500, { code: 'whatever' }).code).toBe('UNKNOWN');
  });
});

describe('listProviderOnboardingDocuments', () => {
  it('appelle la RPC avec p_provider', async () => {
    mockRpc.mockResolvedValue({ data: [{ document_type: 'identity', status: 'received' }], error: null });
    const docs = await listProviderOnboardingDocuments('u1');
    expect(mockRpc).toHaveBeenCalledWith('list_provider_onboarding_documents', { p_provider: 'u1' });
    expect(docs[0].status).toBe('received');
  });
  it('propage une erreur serveur', async () => {
    mockRpc.mockResolvedValue({ data: null, error: new Error('boom') });
    await expect(listProviderOnboardingDocuments('u1')).rejects.toThrow('boom');
  });
});

describe('uploadProviderDocument', () => {
  const file = { uri: 'file:///tmp/a.jpg', name: 'a.jpg', mimeType: 'image/jpeg', size: 1000 };
  it('envoie un multipart sans providerId (le serveur prend l’utilisateur)', async () => {
    mockInvoke.mockResolvedValue({ data: { ok: true }, error: null });
    await uploadProviderDocument('identity', file);
    const [name, opts] = mockInvoke.mock.calls[0];
    expect(name).toBe('upload-provider-document');
    const form = opts.body as FormData;
    expect(form.get('documentType')).toBe('identity');
    expect(form.get('providerId')).toBeNull();
  });
  it('refuse sans appeler le serveur un fichier non conforme', async () => {
    await expect(uploadProviderDocument('identity', { ...file, mimeType: 'image/gif' })).rejects.toMatchObject({ code: 'UNSUPPORTED_FILE_TYPE' });
    expect(mockInvoke).not.toHaveBeenCalled();
  });
  it('traduit une erreur HTTP du serveur', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: { context: { status: 400, json: async () => ({ code: 'FILE_TOO_LARGE' }) } } });
    await expect(uploadProviderDocument('diploma', file)).rejects.toMatchObject({ code: 'FILE_TOO_LARGE' });
  });
});

describe('getProviderDocumentUrl', () => {
  it('renvoie un lien https, rejette tout autre schéma', async () => {
    mockInvoke.mockResolvedValue({ data: { signedUrl: 'https://x.test/doc?t=1' }, error: null });
    await expect(getProviderDocumentUrl('identity')).resolves.toBe('https://x.test/doc?t=1');
    mockInvoke.mockResolvedValue({ data: { signedUrl: 'javascript:alert(1)' }, error: null });
    await expect(getProviderDocumentUrl('identity')).rejects.toThrow();
  });
});
