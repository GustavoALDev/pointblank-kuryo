import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from '../database/database.service';
import { MailService } from '../mail/mail.service';
import {
  generateGameToken,
  generateOpaqueToken,
  hashPassword,
  legacyPbMd5,
  sha256Hex,
} from './password.util';
import { RegisterDto } from './dto/register.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { ResendVerificationDto } from './dto/resend-verification.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';

export interface RegisterResult {
  message: string;
  emailSent: boolean;
  username: string;
  email: string;
}

export interface MessageResult {
  message: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly appWebUrl: string;

  constructor(
    private readonly db: DatabaseService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {
    this.appWebUrl = this.config
      .get<string>('APP_WEB_URL', 'http://localhost:4200')
      .replace(/\/+$/, '');
  }

  async register(dto: RegisterDto): Promise<RegisterResult> {
    const username = dto.username.trim();
    const loginLower = username.toLowerCase();
    const emailLower = dto.email.trim().toLowerCase();

    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException('A senha e a confirmação de senha não coincidem.');
    }

    const passwordHash = await hashPassword(dto.password);
    const md5Password = legacyPbMd5(dto.password);
    const gameToken = generateGameToken();
    const rawVerifyToken = generateOpaqueToken(32);
    const verifyTokenHash = sha256Hex(rawVerifyToken);

    await this.db.transaction(async (client) => {
      const existingLogin = await client.query<{ player_id: string }>(
        `SELECT player_id FROM public.players WHERE LOWER(login) = $1 LIMIT 1`,
        [loginLower],
      );
      if (existingLogin.rows.length > 0) {
        throw new ConflictException('Este nome de usuário já está em uso.');
      }

      const existingEmail = await client.query<{ player_id: string }>(
        `SELECT player_id FROM public.players WHERE LOWER(email) = $1
         UNION ALL
         SELECT player_id FROM public.web_account_meta WHERE email_lower = $1
         LIMIT 1`,
        [emailLower],
      );
      if (existingEmail.rows.length > 0) {
        throw new ConflictException('Este e-mail já está cadastrado.');
      }

      const inserted = await client.query<{ player_id: string }>(
        `INSERT INTO public.players (login, password, email, token, register_date)
         VALUES ($1, $2, $3, $4, NOW())
         RETURNING player_id`,
        [username, md5Password, emailLower, gameToken],
      );
      const playerId = Number(inserted.rows[0].player_id);

      await client.query(
        `INSERT INTO public.web_account_meta
           (player_id, login_lower, email_lower, password_hash, email_verified)
         VALUES ($1, $2, $3, $4, FALSE)`,
        [playerId, loginLower, emailLower, passwordHash],
      );

      await client.query(
        `INSERT INTO public.web_account_tokens
           (player_id, purpose, token_hash, expires_at)
         VALUES ($1, 'EMAIL_VERIFY', $2, NOW() + INTERVAL '24 hours')`,
        [playerId, verifyTokenHash],
      );
    });

    const verifyUrl = `${this.appWebUrl}/verify-email?token=${encodeURIComponent(rawVerifyToken)}`;
    let emailSent = true;
    try {
      await this.mail.sendEmailVerification(emailLower, username, verifyUrl);
    } catch (err) {
      emailSent = false;
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Falha ao enviar e-mail de confirmação para ${emailLower}: ${msg}`);
    }

    return {
      message: emailSent
        ? 'Conta criada! Enviamos um link de confirmação para o seu e-mail para habilitar a troca/configuração de senha.'
        : 'Conta criada, mas não foi possível enviar o e-mail agora. Tente reenviar a confirmação em instantes.',
      emailSent,
      username,
      email: emailLower,
    };
  }

  async verifyEmail(dto: VerifyEmailDto): Promise<MessageResult> {
    const tokenHash = sha256Hex(dto.token.trim());

    await this.db.transaction(async (client) => {
      const res = await client.query<{
        id: string;
        player_id: string;
        expires_at: Date | string;
        used_at: Date | string | null;
      }>(
        `SELECT id, player_id, expires_at, used_at
         FROM public.web_account_tokens
         WHERE token_hash = $1 AND purpose = 'EMAIL_VERIFY'
         FOR UPDATE`,
        [tokenHash],
      );

      if (res.rows.length === 0) {
        throw new BadRequestException('Link de confirmação inválido.');
      }

      const row = res.rows[0];
      if (row.used_at) {
        throw new BadRequestException('Este link de confirmação já foi utilizado.');
      }
      if (new Date(row.expires_at).getTime() <= Date.now()) {
        throw new BadRequestException(
          'Este link de confirmação expirou. Solicite um novo reenvio.',
        );
      }

      await client.query(
        `UPDATE public.web_account_tokens SET used_at = NOW() WHERE id = $1`,
        [row.id],
      );

      await client.query(
        `UPDATE public.web_account_meta
         SET email_verified = TRUE,
             email_verified_at = COALESCE(email_verified_at, NOW()),
             updated_at = NOW()
         WHERE player_id = $1`,
        [row.player_id],
      );
    });

    return {
      message:
        'E-mail confirmado com sucesso! Agora você já pode configurar ou trocar sua senha por e-mail quando precisar.',
    };
  }

  async resendVerification(dto: ResendVerificationDto): Promise<MessageResult> {
    const emailLower = dto.email.trim().toLowerCase();

    const lookup = await this.db.query<{
      player_id: string;
      email_verified: boolean;
      login: string;
    }>(
      `SELECT m.player_id, m.email_verified, p.login
       FROM public.web_account_meta m
       JOIN public.players p ON p.player_id = m.player_id
       WHERE m.email_lower = $1
       LIMIT 1`,
      [emailLower],
    );

    if (lookup.rows.length > 0 && !lookup.rows[0].email_verified) {
      const account = lookup.rows[0];
      const rawVerifyToken = generateOpaqueToken(32);
      const verifyTokenHash = sha256Hex(rawVerifyToken);

      await this.db.transaction(async (client) => {
        await client.query(
          `UPDATE public.web_account_tokens
           SET used_at = NOW()
           WHERE player_id = $1 AND purpose = 'EMAIL_VERIFY' AND used_at IS NULL`,
          [account.player_id],
        );

        await client.query(
          `INSERT INTO public.web_account_tokens
             (player_id, purpose, token_hash, expires_at)
           VALUES ($1, 'EMAIL_VERIFY', $2, NOW() + INTERVAL '24 hours')`,
          [account.player_id, verifyTokenHash],
        );
      });

      const verifyUrl = `${this.appWebUrl}/verify-email?token=${encodeURIComponent(rawVerifyToken)}`;
      await this.mail.sendEmailVerification(emailLower, account.login, verifyUrl);
    }

    return {
      message:
        'Se o e-mail estiver cadastrado e ainda não confirmado, enviamos um novo link de confirmação.',
    };
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<MessageResult> {
    const emailLower = dto.email.trim().toLowerCase();

    const lookup = await this.db.query<{
      player_id: string;
      email_verified: boolean;
      login: string;
    }>(
      `SELECT m.player_id, m.email_verified, p.login
       FROM public.web_account_meta m
       JOIN public.players p ON p.player_id = m.player_id
       WHERE m.email_lower = $1
       LIMIT 1`,
      [emailLower],
    );

    if (lookup.rows.length > 0) {
      const account = lookup.rows[0];
      if (!account.email_verified) {
        throw new BadRequestException(
          'Este e-mail ainda não foi confirmado. Confirme seu e-mail primeiro para poder alterar sua senha.',
        );
      }

      const rawResetToken = generateOpaqueToken(32);
      const resetTokenHash = sha256Hex(rawResetToken);

      await this.db.transaction(async (client) => {
        await client.query(
          `UPDATE public.web_account_tokens
           SET used_at = NOW()
           WHERE player_id = $1 AND purpose = 'PASSWORD_RESET' AND used_at IS NULL`,
          [account.player_id],
        );

        await client.query(
          `INSERT INTO public.web_account_tokens
             (player_id, purpose, token_hash, expires_at)
           VALUES ($1, 'PASSWORD_RESET', $2, NOW() + INTERVAL '30 minutes')`,
          [account.player_id, resetTokenHash],
        );
      });

      const resetUrl = `${this.appWebUrl}/reset-password?token=${encodeURIComponent(rawResetToken)}`;
      await this.mail.sendPasswordReset(emailLower, account.login, resetUrl);
    }

    return {
      message:
        'Se o e-mail estiver cadastrado e confirmado, enviamos um link para configurar sua nova senha.',
    };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<MessageResult> {
    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException('A nova senha e a confirmação de senha não coincidem.');
    }

    const tokenHash = sha256Hex(dto.token.trim());
    const newPasswordHash = await hashPassword(dto.password);
    const newMd5Password = legacyPbMd5(dto.password);
    const rotatedGameToken = generateGameToken();

    await this.db.transaction(async (client) => {
      const res = await client.query<{
        id: string;
        player_id: string;
        expires_at: Date | string;
        used_at: Date | string | null;
        email_verified: boolean;
      }>(
        `SELECT t.id, t.player_id, t.expires_at, t.used_at, m.email_verified
         FROM public.web_account_tokens t
         JOIN public.web_account_meta m ON m.player_id = t.player_id
         WHERE t.token_hash = $1 AND t.purpose = 'PASSWORD_RESET'
         FOR UPDATE`,
        [tokenHash],
      );

      if (res.rows.length === 0) {
        throw new BadRequestException('Link de redefinição inválido.');
      }

      const row = res.rows[0];
      if (!row.email_verified) {
        throw new BadRequestException('Confirme seu e-mail antes de redefinir a senha.');
      }
      if (row.used_at) {
        throw new BadRequestException('Este link de redefinição já foi utilizado.');
      }
      if (new Date(row.expires_at).getTime() <= Date.now()) {
        throw new BadRequestException(
          'Este link de redefinição expirou. Solicite uma nova alteração de senha.',
        );
      }

      await client.query(
        `UPDATE public.web_account_meta
         SET password_hash = $1, updated_at = NOW()
         WHERE player_id = $2`,
        [newPasswordHash, row.player_id],
      );

      await client.query(
        `UPDATE public.players
         SET password = $1, token = $2
         WHERE player_id = $3`,
        [newMd5Password, rotatedGameToken, row.player_id],
      );

      await client.query(
        `UPDATE public.web_account_tokens SET used_at = NOW() WHERE id = $1`,
        [row.id],
      );
    });

    return {
      message: 'Senha atualizada com sucesso!',
    };
  }
}
