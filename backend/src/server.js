const mongoose = require('mongoose');
const app = require('./app');
const env = require('./config/env');
const logger = require('./utils/logger');
const { connectDatabase } = require('./config/database');
const User = require('./models/User');
const SUPER_ADMIN_EMAIL = 'rafasantos.tec@gmail.com';
const { ensureAdmin, ensureDefaultKits, syncTermCounters, syncAllStations, backfillOrderDueDates } = require('./utils/seed');
const { run: renumberTerms } = require('./utils/renumberTerms2026');
const { startSchoolSupportRetention } = require('./services/schoolSupportRetention.service');

async function ensureSuperAdmin() {
  // Normaliza qualquer concessão antiga e promove a conta predefinida sem
  // depender de um novo login. Nunca cria uma conta nem altera a senha.
  await User.updateMany(
    { role: 'superadmin', email: { $ne: SUPER_ADMIN_EMAIL } },
    { $set: { role: 'admin' } }
  );
  let account = await User.findOne({ email: SUPER_ADMIN_EMAIL });
  if (!account) {
    const candidates = await User.find({}).select('_id email').lean();
    const match = candidates.find((item) => String(item.email || '').trim().toLowerCase() === SUPER_ADMIN_EMAIL);
    if (match) account = await User.findById(match._id);
  }
  if (!account) {
    logger.warn(`[rbac] conta Super Admin não encontrada: ${SUPER_ADMIN_EMAIL}`);
    return;
  }
  if (!account.active) {
    logger.warn(`[rbac] conta Super Admin está inativa: ${SUPER_ADMIN_EMAIL}`);
  }
  if (account.email !== SUPER_ADMIN_EMAIL || account.role !== 'superadmin') {
    account.email = SUPER_ADMIN_EMAIL;
    account.role = 'superadmin';
    await account.save();
    logger.info(`[rbac] Super Admin configurado: ${SUPER_ADMIN_EMAIL}`);
  }
}

async function bootstrap() {
  // Inicia o HTTP imediatamente — não trava sem Mongo
  app.listen(env.PORT, () => {
    logger.info(`🚀 API rodando em http://localhost:${env.PORT}${env.API_PREFIX}`);
    logger.info(`Ambiente: ${env.NODE_ENV}`);
  });

  // Conexão com o banco e seed do admin em background
  await connectDatabase();

  if (mongoose.connection.readyState === 1) {
    startSchoolSupportRetention();
    try {
      await ensureAdmin();
      await ensureSuperAdmin();
      await ensureDefaultKits();

      // Recontagem/renumeração automática dos Termos de Entrega por ANO DE
      // MONTAGEM (assemblyDate → createdAt). Corrige termos com ano/sequência
      // errados e mantém a numeração compacta (01/AAAA, 02/AAAA...).
      // Pode ser desativada via DISABLE_TERM_RENUMBER=true no .env.
      if (env.DISABLE_TERM_RENUMBER !== true) {
        try {
          const result = await renumberTerms(
            { apply: true, years: null },
            { log: () => {} } // silencioso (sem poluir o boot)
          );
          if (result.applied && result.changes?.length) {
            logger.info(`[boot] Termos de entrega renumerados: ${result.changes.length} corrigido(s) de ${result.total}.`);
          } else {
            logger.info(`[boot] Termos de entrega: numeração já consistente (${result.total} termo(s)).`);
          }
        } catch (e) {
          logger.warn(`[boot] Falha na renumeração de termos: ${e.message}`);
        }
      }

      await syncTermCounters();
      await syncAllStations();
      await backfillOrderDueDates();
    } catch (err) {
      logger.warn(`[seed] não foi possível garantir admin/kits/contadores: ${err.message}`);
    }
  } else {
    logger.warn('[boot] API no ar, mas MongoDB indisponível — configure MONGODB_URI no .env');
  }
}

bootstrap();

process.on('unhandledRejection', (reason) => {
  logger.error(`UnhandledRejection: ${reason}`);
});

process.on('uncaughtException', (err) => {
  logger.error(`UncaughtException: ${err.message}`);
});
