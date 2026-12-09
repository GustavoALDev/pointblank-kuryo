import { BadRequestException, ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { PoolClient } from 'pg';
import { AuthService } from './auth.service';
import { DatabaseService } from '../database/database.service';
import { MailService } from '../mail/mail.service';
import { sha256Hex } from './password.util';

describe('AuthService', () => {
  let queryMock: jest.Mock;
  let clientQueryMock: jest.Mock;
  let transactionMock: jest.Mock;
  let dbMock: DatabaseService;
  let mailMock: jest.Mocked<Pick<MailService, 'sendEmailVerification' | 'sendPasswordReset'>>;
  let service: AuthService;

  beforeEach(() => {
    queryMock = jest.fn();
    clientQueryMock = jest.fn();
    transactionMock = jest.fn(async (fn: (client: PoolClient) => Promise<unknown>) =>
      fn({ query: clientQueryMock } as unknown as PoolClient),
    );
    dbMock = {
      query: queryMock,
      transaction: transactionMock,
    } as unknown as DatabaseService;
    mailMock = {
      sendEmailVerification: jest.fn().mockResolvedValue(undefined),
      sendPasswordReset: jest.fn().mockResolvedValue(undefined),
    };
    const config = new ConfigService({ APP_WEB_URL: 'https://kuryo.vercel.app' });
    service = new AuthService(
      dbMock,
      mailMock as unknown as MailService,
      config,
    );
  });

  it('rejects registration when passwords do not match', async () => {
    await expect(
      service.register({
        username: 'Player1',
        email: 'player1@example.com',
        password: 'Password123',
        confirmPassword: 'Password456',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(dbMock.transaction).not.toHaveBeenCalled();
  });

  it('rejects registration when username already exists', async () => {
    clientQueryMock.mockResolvedValueOnce({ rows: [{ player_id: '1' }] });

    await expect(
      service.register({
        username: 'admin',
        email: 'novo@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects registration when email already exists', async () => {
    clientQueryMock
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ player_id: '1' }] });

    await expect(
      service.register({
        username: 'Player1',
        email: 'admin@kuryo.local',
        password: 'Password123',
        confirmPassword: 'Password123',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('creates player, meta, verify token and sends confirmation email', async () => {
    clientQueryMock
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ player_id: '42' }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    const res = await service.register({
      username: 'KuryoPlayer',
      email: 'KuryoPlayer@Example.com',
      password: 'Password123',
      confirmPassword: 'Password123',
    });

    expect(res.emailSent).toBe(true);
    expect(res.username).toBe('KuryoPlayer');
    expect(res.email).toBe('kuryoplayer@example.com');
    expect(mailMock.sendEmailVerification).toHaveBeenCalledTimes(1);
    const [sentTo, sentUser, sentUrl] = mailMock.sendEmailVerification.mock.calls[0];
    expect(sentTo).toBe('kuryoplayer@example.com');
    expect(sentUser).toBe('KuryoPlayer');
    expect(sentUrl).toContain('/verify-email?token=');
  });

  it('verifies a valid email token', async () => {
    const raw = 'abc123token';
    clientQueryMock
      .mockResolvedValueOnce({
        rows: [
          {
            id: '7',
            player_id: '42',
            expires_at: new Date(Date.now() + 60_000).toISOString(),
            used_at: null,
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    const res = await service.verifyEmail({ token: raw });
    expect(res.message).toContain('confirmado com sucesso');
    expect(clientQueryMock.mock.calls[0][1]).toEqual([sha256Hex(raw)]);
  });

  it('rejects expired email token', async () => {
    clientQueryMock.mockResolvedValueOnce({
      rows: [
        {
          id: '7',
          player_id: '42',
          expires_at: new Date(Date.now() - 60_000).toISOString(),
          used_at: null,
        },
      ],
    });

    await expect(service.verifyEmail({ token: 'expired' })).rejects.toThrow(BadRequestException);
  });

  it('blocks forgotPassword when email is not yet confirmed', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [{ player_id: '42', email_verified: false, login: 'KuryoPlayer' }],
    });

    await expect(
      service.forgotPassword({ email: 'kuryoplayer@example.com' }),
    ).rejects.toThrow(BadRequestException);
    expect(mailMock.sendPasswordReset).not.toHaveBeenCalled();
  });

  it('sends password reset link when email is verified', async () => {
    queryMock.mockResolvedValueOnce({
      rows: [{ player_id: '42', email_verified: true, login: 'KuryoPlayer' }],
    });
    clientQueryMock.mockResolvedValue({ rows: [] });

    const res = await service.forgotPassword({ email: 'kuryoplayer@example.com' });
    expect(res.message).toContain('enviamos um link');
    expect(mailMock.sendPasswordReset).toHaveBeenCalledTimes(1);
    expect(mailMock.sendPasswordReset.mock.calls[0][2]).toContain('/reset-password?token=');
  });

  it('resets password, rotates game token, and marks token used', async () => {
    clientQueryMock
      .mockResolvedValueOnce({
        rows: [
          {
            id: '9',
            player_id: '42',
            expires_at: new Date(Date.now() + 60_000).toISOString(),
            used_at: null,
            email_verified: true,
          },
        ],
      })
      .mockResolvedValue({ rows: [] });

    const res = await service.resetPassword({
      token: 'validreset',
      password: 'NewPassword123',
      confirmPassword: 'NewPassword123',
    });

    expect(res.message).toContain('Senha atualizada');
    expect(clientQueryMock).toHaveBeenCalledTimes(4);
    expect(clientQueryMock.mock.calls[2][0]).toContain('UPDATE public.players');
  });
});
