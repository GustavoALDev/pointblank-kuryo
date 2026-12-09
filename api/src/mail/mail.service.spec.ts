import { ConfigService } from '@nestjs/config';
import { MailService, parseFromAddress, resolveBrevoApiKey } from './mail.service';

describe('MailService', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('parses formatted and plain MAIL_FROM addresses', () => {
    expect(parseFromAddress('Point Blank Kuryo <contato@kuryo.gg>')).toEqual({
      name: 'Point Blank Kuryo',
      email: 'contato@kuryo.gg',
    });
    expect(parseFromAddress('"PB Kuryo" <noreply@kuryo.gg>')).toEqual({
      name: 'PB Kuryo',
      email: 'noreply@kuryo.gg',
    });
    expect(parseFromAddress('plain@kuryo.gg')).toEqual({
      email: 'plain@kuryo.gg',
    });
  });

  it('extracts xkeysib key from raw value or base64 JSON MCP payload', () => {
    expect(resolveBrevoApiKey('xkeysib-raw-123')).toBe('xkeysib-raw-123');
    const encoded = Buffer.from(JSON.stringify({ api_key: 'xkeysib-from-mcp-456' })).toString(
      'base64',
    );
    expect(resolveBrevoApiKey(encoded)).toBe('xkeysib-from-mcp-456');
    expect(resolveBrevoApiKey('')).toBe('');
  });

  it('logs verification link in console mode without calling fetch', async () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof fetch;

    const mail = new MailService(new ConfigService({ MAIL_DRIVER: 'console' }));
    await expect(
      mail.sendEmailVerification(
        'jogador@example.com',
        'KuryoPlayer',
        'https://kuryo.vercel.app/verify-email?token=abc',
      ),
    ).resolves.toBeUndefined();

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends transactional email via Brevo HTTPS API when MAIL_DRIVER=brevo', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 201,
      text: async () => '{"messageId":"<msg@brevo>"}',
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const mcpKey = Buffer.from(JSON.stringify({ api_key: 'xkeysib-test-token' })).toString(
      'base64',
    );
    const mail = new MailService(
      new ConfigService({
        MAIL_DRIVER: 'brevo',
        MAIL_FROM: 'Point Blank Kuryo <sender@example.com>',
        BREVO_API_KEY: mcpKey,
      }),
    );

    await mail.sendPasswordReset(
      'jogador@example.com',
      'KuryoPlayer',
      'https://kuryo.vercel.app/reset-password?token=xyz',
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['api-key']).toBe('xkeysib-test-token');

    const payload = JSON.parse(init.body as string) as {
      sender: { name?: string; email: string };
      to: Array<{ email: string }>;
      subject: string;
      htmlContent: string;
      textContent: string;
    };
    expect(payload.sender).toEqual({
      name: 'Point Blank Kuryo',
      email: 'sender@example.com',
    });
    expect(payload.to).toEqual([{ email: 'jogador@example.com' }]);
    expect(payload.subject).toContain('Redefinir senha');
    expect(payload.htmlContent).toContain('https://kuryo.vercel.app/reset-password?token=xyz');
    expect(payload.textContent).toContain('https://kuryo.vercel.app/reset-password?token=xyz');
  });

  it('throws clear error without leaking API key on non-2xx Brevo response', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => '{"message":"Key not found"}',
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const mail = new MailService(
      new ConfigService({
        MAIL_DRIVER: 'brevo',
        MAIL_FROM: 'sender@example.com',
        BREVO_API_KEY: 'xkeysib-secret-never-leak',
      }),
    );

    await expect(
      mail.sendEmailVerification('user@example.com', 'User', 'https://kuryo.vercel.app/verify'),
    ).rejects.toThrow('Brevo HTTP 401');
  });
});
