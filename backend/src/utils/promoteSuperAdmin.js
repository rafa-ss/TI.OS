const mongoose = require('mongoose');
const env = require('../config/env');
const User = require('../models/User');

const EMAIL = 'rafasantos.tec@gmail.com';

async function run() {
  if (!env.MONGODB_URI) throw new Error('MONGODB_URI não está configurada.');
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  console.log(`Banco MongoDB conectado: ${mongoose.connection.name}`);

  let account = await User.findOne({ email: EMAIL });
  if (!account) {
    const candidates = await User.find({}).select('_id email').lean();
    const match = candidates.find((item) => String(item.email || '').trim().toLowerCase() === EMAIL);
    if (match) account = await User.findById(match._id);
  }
  if (!account) throw new Error(`Conta ${EMAIL} não encontrada no banco "${mongoose.connection.name}". Confira se MONGODB_URI aponta para o banco onde essa conta está cadastrada.`);

  // Mantém uma única conta Super Admin e não altera dados de acesso nem senha.
  await User.updateMany(
    { role: 'superadmin', email: { $ne: EMAIL } },
    { $set: { role: 'admin' } }
  );
  if (account.email !== EMAIL || account.role !== 'superadmin') {
    account.email = EMAIL;
    account.role = 'superadmin';
    await account.save();
  }

  const verified = await User.findOne({ email: EMAIL }).select('name email role active');
  console.log(`Conta verificada: ${verified.email} | perfil=${verified.role} | ativa=${verified.active}`);
}

run()
  .catch((error) => {
    console.error(`Falha ao promover Super Admin: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
  });
