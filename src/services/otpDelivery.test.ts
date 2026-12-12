import { fetchOtpDeliveryInfo, otpIntroText, parseOtpDeliveryInfo, phoneEntryDisplay, sendCodeLabel } from './otpDelivery';
import { en } from '@/i18n/locales/en';
import { ln } from '@/i18n/locales/ln';
import { sw } from '@/i18n/locales/sw';
import { setCurrentLangCode } from '@/i18n/core';

const mockRpc = jest.fn();
const mockFrom = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabaseConfigured: true,
  supabase: {
    rpc: (...a: unknown[]) => mockRpc(...a),
    from: (...a: unknown[]) => mockFrom(...a),
  },
}));

describe('fetchOtpDeliveryInfo (MOB-1211-1 §3)', () => {
  beforeEach(() => {
    mockRpc.mockReset();
    mockFrom.mockReset();
    setCurrentLangCode('fr');
  });

  it('calls the public RPC without parameters and never reads app_config', async () => {
    mockRpc.mockResolvedValue({ data: { channel: 'labelflow_whatsapp', expiry_seconds: 300 }, error: null });
    await fetchOtpDeliveryInfo();
    expect(mockRpc).toHaveBeenCalledWith('get_public_otp_delivery_info');
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('maps WhatsApp and 300 seconds to a WhatsApp label and 5 minutes', async () => {
    mockRpc.mockResolvedValue({ data: { channel: 'labelflow_whatsapp', expiry_seconds: 300 }, error: null });
    const info = await fetchOtpDeliveryInfo();
    expect(info).toEqual({ channel: 'whatsapp', validityMinutes: 5 });
    expect(sendCodeLabel(info)).toBe('Envoyer le code par WhatsApp');
    expect(otpIntroText(info)).toBe('Vous allez recevoir le code par WhatsApp ; il est valable 5 minutes.');
  });

  it('maps twilio_sms (also when returned as a one-row array) to an SMS label', async () => {
    mockRpc.mockResolvedValue({ data: [{ channel: 'twilio_sms', expiry_seconds: 600 }], error: null });
    const info = await fetchOtpDeliveryInfo();
    expect(info).toEqual({ channel: 'sms', validityMinutes: 10 });
    expect(sendCodeLabel(info)).toBe('Envoyer le code par SMS');
  });

  it('falls back to a neutral label when the RPC fails or throws', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    expect(sendCodeLabel(await fetchOtpDeliveryInfo())).toBe('Recevoir le code');
    mockRpc.mockRejectedValue(new Error('network'));
    const info = await fetchOtpDeliveryInfo();
    expect(info).toBeNull();
    expect(otpIntroText(info)).toBe('On vous envoie un code de confirmation.');
  });

  it('ignores an unknown channel and defaults a missing duration to 5 minutes', () => {
    expect(parseOtpDeliveryInfo({ channel: 'carrier_pigeon', expiry_seconds: 300 })).toBeNull();
    expect(parseOtpDeliveryInfo({ channel: 'twilio_sms' })).toEqual({ channel: 'sms', validityMinutes: 5 });
  });
});

describe('phoneEntryDisplay (Planii Iyaipv744SxP, EJUHqREV-PBQ)', () => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const fs = require('fs');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const path = require('path');
  const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

  it('A: WhatsApp channel gives the WhatsApp sub-label and logo', () => {
    expect(phoneEntryDisplay({ channel: 'whatsapp', validityMinutes: 5 })).toEqual({
      sub: 'Code de vérification par WhatsApp',
      whatsapp: true,
    });
  });

  it('B: SMS channel gives the SMS sub-label and the phone icon', () => {
    expect(phoneEntryDisplay({ channel: 'sms', validityMinutes: 5 })).toEqual({
      sub: 'Code de vérification par SMS',
      whatsapp: false,
    });
  });

  it('C: failure (null) gives a neutral label without any channel word', () => {
    const d = phoneEntryDisplay(null);
    expect(d).toEqual({ sub: 'Recevoir un code de vérification', whatsapp: false });
    expect(d.sub).not.toMatch(/whatsapp|sms/i);
  });

  it('D: phone-login takes its channel only from the server hook and ignores any channel param', () => {
    const src = read('app/(auth)/phone-login.tsx');
    expect(src).not.toMatch(/channelParam|wantsWhatsapp/);
    expect(src).not.toMatch(/channel\??:\s*string/);
    expect(src).toContain('useOtpDeliveryInfo()');
    expect(src).toMatch(/otpInfo\?\.channel === 'whatsapp'/);
  });

  it.each(['app/(auth)/login.tsx', 'app/(auth)/login-provider.tsx'])('E: %s has no WhatsApp entry or channel param', (file) => {
    const src = read(file);
    expect(src).not.toMatch(/label:\s*'WhatsApp'/);
    expect(src).not.toMatch(/channel:\s*'whatsapp'/);
    expect(src).not.toMatch(/params\??\.|params:\s*\{ channel/);
    expect(src.match(/label:\s*'Numéro de téléphone'/g)).toHaveLength(1);
  });

  it('G: the neutral label is translated in en, ln and sw', () => {
    for (const dict of [en, ln, sw] as Record<string, string>[]) {
      expect(dict['Recevoir un code de vérification']).toBeTruthy();
      expect(dict['Code de vérification par SMS']).toBeTruthy();
      expect(dict['Code de vérification par WhatsApp']).toBeTruthy();
    }
  });
});
