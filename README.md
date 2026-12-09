# Point Blank Kuryo — Portal de Contas

Portal leve em **Angular + NestJS** para cadastro de jogadores, confirmação de e-mail e troca/redefinição de senha conectado ao PostgreSQL `pb_kuryo` (sem painel administrativo).

## Estrutura

- `api/`: Backend NestJS (PostgreSQL `pg`, Nodemailer SMTP, rate limiting, `helmet`, validação DTO e hash `scrypt` + MD5 legado compatível com `public.players`).
- `web/`: Frontend Angular standalone pronto para Vercel (telas de **Criar Conta**, **Confirmar E-mail**, **Trocar/Redefinir Senha**).

## Banco de dados (`pb_kuryo`)

O servidor executa automaticamente na inicialização (ou manualmente via `api/sql/001_web_auth_tables.sql`) a criação das duas tabelas auxiliares sem alterar a estrutura usada pelo emulador:
- `public.web_account_meta`
- `public.web_account_tokens`

## Configuração de ambiente (`api/.env`)

Copie `api/.env.example` para `api/.env` e ajuste os dados do PostgreSQL e do envio de e-mail.

### Provedores de e-mail suportados via SMTP

1. **Brevo (recomendado para começar grátis sem domínio próprio)**
   - Crie uma conta gratuita (300 e-mails/dia), valide seu e-mail remetente e gere uma chave SMTP em **SMTP & API**.
   - `MAIL_DRIVER=smtp`, `SMTP_HOST=smtp-relay.brevo.com`, `SMTP_PORT=587`, `SMTP_SECURE=false`
2. **Gmail com Senha de App**
   - Ative 2FA na conta Google, gere uma **Senha de app** e use `smtp.gmail.com:587`.
3. **Resend (quando tiver domínio próprio)**
   - `SMTP_HOST=smtp.resend.com`, `SMTP_PORT=587`, `SMTP_USER=resend`, `SMTP_PASS=re_...`
4. **Modo desenvolvimento (`MAIL_DRIVER=console`)**
   - Não envia e-mails reais; imprime o link de confirmação / redefinição diretamente no console da API.

## Rodando localmente

```powershell
# 1. Instalar dependências
npm --prefix api install
npm --prefix web install

# 2. Configurar api/.env a partir de api/.env.example
# 3. Subir API (porta 3000) e Angular com proxy (porta 4200)
npm --prefix api run start:dev
npm --prefix web start
```

## Testes e Builds

```powershell
npm --prefix api test
npm --prefix api run build
npm --prefix web run build
```

## Deploy previsto

- **Frontend (`web/`):** Vercel (`Root Directory: web`, `web/vercel.json` já configurado para rotas SPA; atualize `web/src/environments/environment.prod.ts` com a URL pública da API).
- **Backend (`api/`):** VM `pb-private-server` conectando direto no PostgreSQL local (`127.0.0.1:5432`, banco `pb_kuryo`) atrás de Nginx/Caddy com HTTPS.
