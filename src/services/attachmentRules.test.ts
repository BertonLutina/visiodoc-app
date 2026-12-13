import { ATTACHMENT_MAX_BYTES, ATTACHMENT_MIME_TYPES, attachmentIssue, attachmentServerMessage } from './attachmentRules';

describe('attachmentIssue', () => {
  it('accepts exactly the six server formats', () => {
    expect([...ATTACHMENT_MIME_TYPES]).toEqual([
      'application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif',
    ]);
    for (const mime of ATTACHMENT_MIME_TYPES) expect(attachmentIssue(mime, 1000)).toBeNull();
  });
  it('rejects any other format', () => {
    expect(attachmentIssue('image/gif', 10)).toBe('format');
    expect(attachmentIssue('', 10)).toBe('format');
  });
  it('allows 10 MB and rejects one byte more', () => {
    expect(ATTACHMENT_MAX_BYTES).toBe(10 * 1024 * 1024);
    expect(attachmentIssue('application/pdf', ATTACHMENT_MAX_BYTES)).toBeNull();
    expect(attachmentIssue('application/pdf', ATTACHMENT_MAX_BYTES + 1)).toBe('size');
  });
  it('lets the server decide when the size is unknown', () => {
    expect(attachmentIssue('application/pdf', undefined)).toBeNull();
  });
});

describe('attachmentServerMessage', () => {
  it('turns Storage refusals into readable messages', () => {
    expect(attachmentServerMessage({ message: 'The object exceeded the maximum allowed size' })).toMatch(/10 Mo/);
    expect(attachmentServerMessage({ statusCode: '413' })).toMatch(/10 Mo/);
    expect(attachmentServerMessage({ message: 'mime type image/gif is not supported' })).toMatch(/Format/);
  });
  it('returns null for other errors', () => {
    expect(attachmentServerMessage({ message: 'RLS violation' })).toBeNull();
  });
});
