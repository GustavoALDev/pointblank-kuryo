import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function resolveBrevoApiKey(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) {
    return '';
  }
  if (trimmed.startsWith('xkeysib-')) {
    return trimmed;
  }
  try {
    const decoded = Buffer.from(trimmed, 'base64').toString('utf8').trim();
    const parsed = JSON.parse(decoded) as { api_key?: unknown };
    if (typeof parsed?.api_key === 'string' && parsed.api_key.trim()) {
      return parsed.api_key.trim();
    }
  } catch {
    // Não é um token base64 JSON da Brevo MCP; segue com o valor original.
  }
  return trimmed;
}

export function parseFromAddress(fromAddress: string): { name?: string; email: string } {
  const trimmed = fromAddress.trim();
  const match = /^(.*?)\s*<([^<>@\s]+@[^<>@\s]+)>$/.exec(trimmed);
  if (match) {
    const cleanName = match[1].trim().replace(/^["']|["']$/g, '');
    return cleanName ? { name: cleanName, email: match[2].trim() } : { email: match[2].trim() };
  }
  return { email: trimmed };
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly driver: string;
  private readonly fromAddress: string;
  private readonly transporter: Transporter | null;
  private readonly brevoApiKey: string;

  constructor(private readonly config: ConfigService) {
    this.driver = this.config.get<string>('MAIL_DRIVER', 'console').toLowerCase();
    this.fromAddress = this.config.get<string>(
      'MAIL_FROM',
      'Point Blank Kuryo <no-reply@example.com>',
    );
    this.brevoApiKey = resolveBrevoApiKey(this.config.get<string>('BREVO_API_KEY', ''));

    const host = this.config.get<string>('SMTP_HOST', '').trim();
    if (this.driver === 'brevo' && this.brevoApiKey) {
      this.transporter = null;
      this.logger.log('Envio de e-mails ativo via API HTTP da Brevo.');
    } else if (this.driver === 'smtp' && host) {
      this.transporter = nodemailer.createTransport({
        host,
        port: Number(this.config.get<string>('SMTP_PORT', '587')),
        secure: this.config.get<string>('SMTP_SECURE', 'false') === 'true',
        auth: {
          user: this.config.get<string>('SMTP_USER', ''),
          pass: this.config.get<string>('SMTP_PASS', ''),
        },
      });
      this.logger.log(`SMTP ativo via ${host}`);
    } else {
      this.transporter = null;
      this.logger.warn(
        'MAIL_DRIVER em modo console (sem Brevo/SMTP configurado): links serão exibidos apenas no log.',
      );
    }
  }

  async sendEmailVerification(to: string, username: string, verifyUrl: string): Promise<void> {
    const safeUser = escapeHtml(username);
    const safeUrl = escapeHtml(verifyUrl);
    const subject = 'Point Blank Kuryo — Confirme seu e-mail';
    const text = [
      `Olá, ${username}!`,
      '',
      'Sua conta no Point Blank Kuryo foi criada.',
      'Confirme seu e-mail clicando no link abaixo (válido por 24 horas):',
      verifyUrl,
      '',
      'A confirmação de e-mail é necessária caso você precise redefinir ou alterar sua senha no futuro.',
    ].join('\n');

    const html = this.renderLayout(
      'Confirme seu e-mail',
      `Olá, <strong>${safeUser}</strong>! Sua conta no <strong>Point Blank Kuryo</strong> foi criada.`,
      'Para ativar a recuperação e troca de senha pelo seu e-mail, clique no botão abaixo (válido por 24 horas):',
      'Confirmar meu e-mail',
      safeUrl,
      'Se você não solicitou este cadastro, basta ignorar este e-mail.',
    );

    await this.dispatch(to, subject, text, html, verifyUrl);
  }

  async sendPasswordReset(to: string, username: string, resetUrl: string): Promise<void> {
    const safeUser = escapeHtml(username);
    const safeUrl = escapeHtml(resetUrl);
    const subject = 'Point Blank Kuryo — Redefinir senha';
    const text = [
      `Olá, ${username}!`,
      '',
      'Recebemos uma solicitação para trocar a senha da sua conta no Point Blank Kuryo.',
      'Use o link abaixo para definir uma nova senha (válido por 30 minutos):',
      resetUrl,
      '',
      'Se você não pediu essa alteração, ignore este e-mail.',
    ].join('\n');

    const html = this.renderLayout(
      'Trocar / Configurar Senha',
      `Olá, <strong>${safeUser}</strong>! Recebemos um pedido para redefinir a senha da sua conta.`,
      'Clique no botão abaixo para escolher uma nova senha (o link expira em 30 minutos):',
      'Configurar nova senha',
      safeUrl,
      'Se você não solicitou a troca de senha, ignore esta mensagem — sua senha atual continua valendo.',
    );

    await this.dispatch(to, subject, text, html, resetUrl);
  }

  private async dispatch(
    to: string,
    subject: string,
    text: string,
    html: string,
    actionUrl: string,
  ): Promise<void> {
    if (this.driver === 'brevo' && this.brevoApiKey) {
      const sender = parseFromAddress(this.fromAddress);
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          'api-key': this.brevoApiKey,
        },
        body: JSON.stringify({
          sender,
          to: [{ email: to }],
          subject,
          htmlContent: html,
          textContent: text,
        }),
      });

      if (!response.ok) {
        const bodyText = await response.text().catch(() => '');
        throw new Error(`Brevo HTTP ${response.status}: ${bodyText.slice(0, 200)}`);
      }
      return;
    }

    if (!this.transporter) {
      this.logger.log(`[DEV MAIL] Para: ${to} | Assunto: ${subject} | Link: ${actionUrl}`);
      return;
    }

    await this.transporter.sendMail({
      from: this.fromAddress,
      to,
      subject,
      text,
      html,
    });
  }

  private renderLayout(
    title: string,
    introHtml: string,
    bodyHtml: string,
    ctaLabel: string,
    ctaUrl: string,
    footerText: string,
  ): string {
    return `
      <div style="margin:0;padding:32px 16px;background:#090b10;font-family:Arial,Helvetica,sans-serif;color:#e5e7eb;">
        <div style="max-width:540px;margin:0 auto;background:#121620;border:1px solid #262c3a;border-radius:12px;overflow:hidden;">
          <div style="height:4px;background:#e11d2e;"></div>
          <div style="padding:28px;">
            <div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#f87171;font-weight:700;margin-bottom:8px;">
              POINT BLANK KURYO
            </div>
            <h1 style="margin:0 0 16px;font-size:22px;color:#ffffff;">${escapeHtml(title)}</h1>
            <p style="margin:0 0 12px;font-size:15px;line-height:1.55;color:#d1d5db;">${introHtml}</p>
            <p style="margin:0 0 24px;font-size:15px;line-height:1.55;color:#d1d5db;">${bodyHtml}</p>
            <div style="margin:0 0 24px;">
              <a href="${ctaUrl}" style="display:inline-block;padding:12px 22px;background:#e11d2e;color:#ffffff;text-decoration:none;font-weight:700;border-radius:8px;font-size:14px;">
                ${escapeHtml(ctaLabel)}
              </a>
            </div>
            <p style="margin:0 0 8px;font-size:12px;color:#9ca3af;word-break:break-all;">
              Se o botão não abrir, copie e cole este link no navegador:<br />${ctaUrl}
            </p>
            <hr style="border:none;border-top:1px solid #232836;margin:20px 0;" />
            <p style="margin:0;font-size:12px;color:#9ca3af;">${escapeHtml(footerText)}</p>
          </div>
        </div>
      </div>
    `;
  }
}
