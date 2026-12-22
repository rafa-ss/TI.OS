require('dotenv').config();

const NODE_ENV = process.env.NODE_ENV || 'development';
if (NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET deve estar definido em produção.');
}
if (NODE_ENV === 'production' && process.env.JWT_SECRET.length < 32) {
  console.warn('JWT_SECRET tem menos de 32 caracteres; configure um segredo aleatório mais forte.');
}
const DEFAULT_CORS_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'https://ti-os-lql6.vercel.app',
];
const configuredCorsOrigins = String(process.env.CORS_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
const CORS_ORIGIN = [...new Set([...configuredCorsOrigins, ...DEFAULT_CORS_ORIGINS])];

const env = {
  NODE_ENV,
  PORT: parseInt(process.env.PORT || '5000', 10),
  API_PREFIX: process.env.API_PREFIX || '/api/v1',
  CORS_ORIGIN,

  MONGODB_URI: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/os_abaetetuba',

  JWT_SECRET: process.env.JWT_SECRET || 'change-me',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '1d',
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',

  SUPABASE_URL: process.env.SUPABASE_URL || '',
  SUPABASE_SERVICE_KEY: process.env.SUPABASE_SERVICE_KEY || '',
  SUPABASE_BUCKET: process.env.SUPABASE_BUCKET || 'os-files',
  // Senha provisória compartilhada apenas para solicitar o primeiro cadastro escolar; configure explicitamente no ambiente.
  SCHOOL_PORTAL_INITIAL_PASSWORD: process.env.SCHOOL_PORTAL_INITIAL_PASSWORD || '',

  UPLOAD_MAX_SIZE_MB: parseInt(process.env.UPLOAD_MAX_SIZE_MB || '10', 10),
  UPLOAD_LOCAL_DIR: process.env.UPLOAD_LOCAL_DIR || 'uploads',

  RATE_LIMIT_WINDOW_MS: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10),
  RATE_LIMIT_MAX: parseInt(process.env.RATE_LIMIT_MAX || '300', 10),

 // Quando 'true', NÃO renumera os Termos de Entrega na inicialização.
 DISABLE_TERM_RENUMBER: String(process.env.DISABLE_TERM_RENUMBER || '').toLowerCase() === 'true',

 SEED_ADMIN_NAME: process.env.SEED_ADMIN_NAME || 'Administrador',
 SEED_ADMIN_EMAIL: process.env.SEED_ADMIN_EMAIL || 'admin@semec.abaetetuba.pa.gov.br',
 SEED_ADMIN_PASSWORD: process.env.SEED_ADMIN_PASSWORD || '',
};

module.exports = env;
