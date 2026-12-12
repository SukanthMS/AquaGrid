import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const DEV_ACCESS_FALLBACK = 'dev_access_secret_fallback_change_me';
const DEV_REFRESH_FALLBACK = 'dev_refresh_secret_fallback_change_me';

export const parseDurationMs = (value, fallbackMs) => {
  if (!value || typeof value !== 'string') return fallbackMs;
  const match = value.trim().match(/^(\d+)(ms|s|m|h|d)$/i);
  if (!match) return fallbackMs;
  const num = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers = { ms: 1, s: 1000, m: 60000, h: 3600000, d: 86400000 };
  return num * (multipliers[unit] || 1000);
};

const nodeEnv = process.env.NODE_ENV || 'development';
const jwtAccessSecret = process.env.JWT_ACCESS_SECRET || DEV_ACCESS_FALLBACK;
const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET || DEV_REFRESH_FALLBACK;

if (nodeEnv === 'production') {
  if (!process.env.MONGODB_URI) {
    throw new Error('[AquaGrid Config Error] MONGODB_URI must be set in production.');
  }
  if (
    !process.env.JWT_ACCESS_SECRET ||
    jwtAccessSecret === DEV_ACCESS_FALLBACK ||
    jwtAccessSecret.length < 32
  ) {
    throw new Error('[AquaGrid Config Error] JWT_ACCESS_SECRET must be at least 32 characters and not a default fallback in production.');
  }
  if (
    !process.env.JWT_REFRESH_SECRET ||
    jwtRefreshSecret === DEV_REFRESH_FALLBACK ||
    jwtRefreshSecret.length < 32
  ) {
    throw new Error('[AquaGrid Config Error] JWT_REFRESH_SECRET must be at least 32 characters and not a default fallback in production.');
  }
}

const jwtAccessExpiresIn = process.env.JWT_ACCESS_EXPIRES_IN || '15m';
const jwtRefreshExpiresIn = process.env.JWT_REFRESH_EXPIRES_IN || '7d';

export const env = {
  NODE_ENV: nodeEnv,
  PORT: parseInt(process.env.PORT || '5000', 10),
  CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:5173',
  MONGODB_URI: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/aquagrid',
  JWT_ACCESS_SECRET: jwtAccessSecret,
  JWT_REFRESH_SECRET: jwtRefreshSecret,
  JWT_ACCESS_EXPIRES_IN: jwtAccessExpiresIn,
  JWT_REFRESH_EXPIRES_IN: jwtRefreshExpiresIn,
  JWT_ACCESS_TTL_MS: parseDurationMs(jwtAccessExpiresIn, 15 * 60 * 1000),
  JWT_REFRESH_TTL_MS: parseDurationMs(jwtRefreshExpiresIn, 7 * 24 * 60 * 60 * 1000),
  COOKIE_SECURE:
    process.env.COOKIE_SECURE !== undefined
      ? process.env.COOKIE_SECURE === 'true'
      : nodeEnv === 'production',
  MAX_FILE_SIZE_MB: parseInt(process.env.MAX_FILE_SIZE_MB || '5', 10),
  RATE_LIMIT_WINDOW_MS: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10),
  RATE_LIMIT_MAX: parseInt(process.env.RATE_LIMIT_MAX || '500', 10),
  SMTP_HOST: process.env.SMTP_HOST || '',
  SMTP_PORT: parseInt(process.env.SMTP_PORT || '587', 10),
  SMTP_USER: process.env.SMTP_USER || '',
  SMTP_PASS: process.env.SMTP_PASS || '',
  SMTP_FROM: process.env.SMTP_FROM || '',
  TRUST_PROXY: process.env.TRUST_PROXY !== undefined ? process.env.TRUST_PROXY : '1',
};
