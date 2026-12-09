import fs from 'node:fs';
import path from 'node:path';
import { config } from '../../config/env';
import { badRequest, conflict, unauthorized } from '../../common/errors';
import { hashPassword, hashToken, randomToken, signAccessToken, verifyPassword } from '../../common/security';
import { pool } from '../../db/pool';

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  status: string;
  role: string;
  email_confirmed_at: Date | null;
}

const USER_SELECT = `
  SELECT u.id, u.email, u.password_hash, u.name, u.status, r.name AS role, u.email_confirmed_at
  FROM "user" u JOIN role r ON r.id = u.role_id
`;

function devEmail(kind: string, email: string, token: string): void {
  const dir = path.resolve(process.cwd(), 'dev-emails');
  fs.mkdirSync(dir, { recursive: true });
  const link = `${config.webBaseUrl}/?${kind}=${token}`;
  const file = path.join(dir, `${kind}-${token}.txt`);
  fs.writeFileSync(file, `${kind} for ${email}\n${link}\n`, 'utf8');
  console.log(`[dev email] ${kind} for ${email}: ${link}`);
}

async function issueToken(userId: string, kind: string, ttlHours: number, email: string): Promise<void> {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);
  await pool.query(
    `INSERT INTO token (user_id, token_hash, expires_at) VALUES ($1, $2, $3)`,
    [userId, hashToken(token), expiresAt],
  );
  devEmail(kind, email, token);
}

async function consumeToken(token: string, userId?: string): Promise<{ user_id: string }> {
  const result = await pool.query<{ user_id: string }>(
    `SELECT user_id FROM token
      WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
      ${userId ? 'AND user_id = $2' : ''}
      LIMIT 1`,
    userId ? [hashToken(token), userId] : [hashToken(token)],
  );
  if (!result.rowCount) throw badRequest('Ссылка недействительна или истекла');
  await pool.query('UPDATE token SET used_at = now() WHERE token_hash = $1', [hashToken(token)]);
  return result.rows[0];
}

export async function register(email: string, password: string, name: string, consent: boolean) {
  if (!consent) throw badRequest('Требуется согласие на обработку персональных данных');
  const existing = await pool.query('SELECT 1 FROM "user" WHERE lower(email) = lower($1)', [email]);
  if (existing.rowCount) throw conflict('Пользователь с таким email уже существует');

  const role = await pool.query<{ id: string }>("SELECT id FROM role WHERE name = 'USER'");
  const passwordHash = await hashPassword(password);
  const created = await pool.query<{ id: string }>(
    `INSERT INTO "user" (email, role_id, password_hash, name, consent_pd_at)
     VALUES ($1, $2, $3, $4, now()) RETURNING id`,
    [email.toLowerCase(), role.rows[0].id, passwordHash, name],
  );
  await issueToken(created.rows[0].id, 'verify-email', 24, email);
  return { id: created.rows[0].id, email: email.toLowerCase() };
}

export async function verifyEmail(token: string): Promise<void> {
  const { user_id } = await consumeToken(token);
  await pool.query(
    `UPDATE "user" SET email_confirmed_at = COALESCE(email_confirmed_at, now()), status = 'ACTIVE' WHERE id = $1`,
    [user_id],
  );
}

export async function login(email: string, password: string, ip?: string, userAgent?: string) {
  const result = await pool.query<UserRow>(`${USER_SELECT} WHERE lower(u.email) = lower($1) LIMIT 1`, [email]);
  const user = result.rows[0];
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    throw unauthorized('Неверный email или пароль');
  }
  if (user.status === 'BLOCKED') throw unauthorized('Пользователь заблокирован');
  if (!user.email_confirmed_at) throw unauthorized('Email не подтверждён');

  const refreshToken = randomToken();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await pool.query(
    `INSERT INTO session (user_id, token_hash, expires_at, ip_address, user_agent)
     VALUES ($1, $2, $3, $4::inet, $5)`,
    [user.id, hashToken(refreshToken), expiresAt, ip || null, userAgent || null],
  );
  const accessToken = signAccessToken({ sub: user.id, role: user.role, status: user.status });
  return {
    accessToken,
    refreshToken,
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
  };
}

export async function refresh(refreshToken: string) {
  const result = await pool.query<{ user_id: string }>(
    `SELECT user_id FROM session WHERE token_hash = $1 AND expires_at > now() LIMIT 1`,
    [hashToken(refreshToken)],
  );
  if (!result.rowCount) throw unauthorized('Сессия недействительна или истекла');
  const user = await pool.query<UserRow>(`${USER_SELECT} WHERE u.id = $1`, [result.rows[0].user_id]);
  if (!user.rowCount || user.rows[0].status === 'BLOCKED') throw unauthorized();
  return {
    accessToken: signAccessToken({
      sub: user.rows[0].id,
      role: user.rows[0].role,
      status: user.rows[0].status,
    }),
  };
}

export async function logout(refreshToken: string): Promise<void> {
  await pool.query('DELETE FROM session WHERE token_hash = $1', [hashToken(refreshToken)]);
}

export async function forgotPassword(email: string): Promise<void> {
  const result = await pool.query<{ id: string }>('SELECT id FROM "user" WHERE lower(email) = lower($1)', [email]);
  if (result.rowCount) await issueToken(result.rows[0].id, 'reset-password', 2, email);
}

export async function resetPassword(token: string, password: string): Promise<void> {
  const { user_id } = await consumeToken(token);
  const hash = await hashPassword(password);
  await pool.query('UPDATE "user" SET password_hash = $1 WHERE id = $2', [hash, user_id]);
  await pool.query('DELETE FROM session WHERE user_id = $1', [user_id]);
}

export async function getMe(userId: string) {
  const result = await pool.query<{
    id: string;
    email: string;
    name: string;
    phone: string | null;
    about: string | null;
    status: string;
    role: string;
    email_confirmed_at: Date | null;
    region: string | null;
  }>(
    `SELECT u.id, u.email, u.name, u.phone, u.about, u.status, r.name AS role,
            u.email_confirmed_at, rg.name AS region
       FROM "user" u
       JOIN role r ON r.id = u.role_id
       LEFT JOIN region rg ON rg.id = u.region_id
      WHERE u.id = $1`,
    [userId],
  );
  if (!result.rowCount) throw unauthorized();
  return result.rows[0];
}

export async function updateMe(userId: string, name?: string, phone?: string, about?: string) {
  await pool.query(
    `UPDATE "user" SET name = COALESCE($2, name), phone = COALESCE($3, phone), about = COALESCE($4, about) WHERE id = $1`,
    [userId, name ?? null, phone ?? null, about ?? null],
  );
  return getMe(userId);
}
