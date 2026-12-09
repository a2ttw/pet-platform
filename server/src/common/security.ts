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
