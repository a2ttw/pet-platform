import path from 'node:path';
import fs from 'node:fs';

const envFile = path.resolve(__dirname, '../../../.env');
if (fs.existsSync(envFile)) {
  const lines = fs.readFileSync(envFile, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const match = /^([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line.trim());
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^["']|["']$/g, '');
    }
  }
}

function required(name: string, fallback: string): string {
  return process.env[name] || fallback;
}

export const config = {
  port: Number(required('PORT', '4000')),
  databaseUrl: required('DATABASE_URL', 'postgres://postgres:postgres@localhost:5434/pet_platform'),
  jwtSecret: required('JWT_SECRET', 'dev-secret-change-me'),
  accessTtl: required('JWT_ACCESS_TTL', '15m'),
  refreshTtl: required('JWT_REFRESH_TTL', '7d'),
  webBaseUrl: required('WEB_BASE_URL', 'http://localhost:3000'),
  uploadDir: path.resolve(process.cwd(), required('UPLOAD_DIR', './uploads')),
  smtpHost: required('SMTP_HOST', 'localhost'),
  smtpPort: Number(required('SMTP_PORT', '1025')),
  smtpFrom: required('SMTP_FROM', 'no-reply@pet-platform.local'),
  maxPhotoBytes: Number(required('MAX_PHOTO_BYTES', String(10 * 1024 * 1024))),
  maxDocBytes: Number(required('MAX_DOC_BYTES', String(25 * 1024 * 1024))),
};
