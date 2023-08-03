export interface Env {
  NODE_ENV: string;
  PORT: number;
  DATABASE_URL: string;
  /** When unset the API runs as a single instance with the in-memory adapter. */
  REDIS_URL?: string;
  JWT_SECRET: string;
  JWT_EXPIRES_IN: string;
  /** Comma-separated list of allowed origins. */
  CORS_ORIGIN: string;
}

export function validateEnv(raw: Record<string, unknown>): Env {
  const optional = (key: string): string | undefined => {
    const value = raw[key];
    return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
  };
  const required = (key: string): string => {
    const value = optional(key);
    if (value === undefined) throw new Error(`Missing required environment variable ${key}`);
    return value;
  };

  const port = Number(optional('PORT') ?? 3000);
  if (!Number.isInteger(port) || port < 0) throw new Error('PORT must be a non-negative integer');

  return {
    NODE_ENV: optional('NODE_ENV') ?? 'development',
    PORT: port,
    DATABASE_URL: required('DATABASE_URL'),
    REDIS_URL: optional('REDIS_URL'),
    JWT_SECRET: required('JWT_SECRET'),
    JWT_EXPIRES_IN: optional('JWT_EXPIRES_IN') ?? '7d',
    CORS_ORIGIN: optional('CORS_ORIGIN') ?? 'http://localhost:5173',
  };
}

export function parseOrigins(value: string): string[] {
  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}
