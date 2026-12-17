import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../config/env';

export const hashToken = (token: string): string => crypto.createHash('sha256').update(token).digest('hex');

export const randomToken = (): string => crypto.randomBytes(32).toString('hex');

export const hashPassword = (password: string): Promise<string> => bcrypt.hash(password, 12);

export const verifyPassword = (password: string, hash: string): Promise<boolean> => bcrypt.compare(password, hash);

export interface AccessPayload {
  sub: string;
  role: string;
  status: string;
}

export const signAccessToken = (payload: AccessPayload): string =>
  jwt.sign(payload, config.jwtSecret, {
    expiresIn: config.accessTtl as unknown as jwt.SignOptions['expiresIn'],
  });

export const verifyAccessToken = (token: string): AccessPayload =>
  jwt.verify(token, config.jwtSecret) as AccessPayload;

/** Короткоживущий токен только для просмотра одного файла (открытие в новой вкладке). */
export interface FileTokenPayload extends AccessPayload {
  purpose: 'file';
  fileId: string;
}

export const signFileToken = (payload: FileTokenPayload): string =>
  jwt.sign(payload, config.jwtSecret, { expiresIn: '10m' });

export const verifyFileToken = (token: string): FileTokenPayload => {
  const payload = jwt.verify(token, config.jwtSecret) as FileTokenPayload;
  if (payload.purpose !== 'file' || !payload.fileId) throw new Error('Не тот тип токена');
  return payload;
};

/** Браузер не может передать Bearer-заголовок в WebSocket — используем отдельный короткий токен. */
export interface WsTokenPayload extends AccessPayload {
  purpose: 'ws';
}

export const signWsToken = (payload: AccessPayload): string =>
  jwt.sign({ ...payload, purpose: 'ws' }, config.jwtSecret, { expiresIn: '1h' });

export const verifyWsToken = (token: string): WsTokenPayload => {
  const payload = jwt.verify(token, config.jwtSecret) as WsTokenPayload;
  if (payload.purpose !== 'ws') throw new Error('Не тот тип токена');
  return payload;
};
