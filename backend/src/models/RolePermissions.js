const mongoose = require('mongoose');

const MODULES = ['dashboard', 'orders', 'schools', 'equipment', 'stock', 'laboratories', 'kits', 'reports', 'internet', 'chat', 'support', 'users', 'settings', 'staffReports', 'notifications', 'profile', 'staff'];
const ACTIONS = ['access', 'create', 'update', 'delete', 'manage', 'start', 'inventory', 'enrollment'];
const ROLE_KEYS = ['atendente', 'tecnico', 'admin'];
const ALL = Object.fromEntries(MODULES.map((module) => [module, Object.fromEntries(ACTIONS.map((action) => [action, false]))]));
function roleDefaults() {
  const result = Object.fromEntries(ROLE_KEYS.map((role) => [role, JSON.parse(JSON.stringify(ALL))]));
  const set = (role, modules, actions) => modules.forEach((module) => actions.forEach((action) => { result[role][module][action] = true; }));
  const common = ['dashboard', 'orders', 'schools', 'internet', 'chat', 'support', 'notifications', 'profile', 'settings'];
  set('atendente', common, ['access']);
  set('tecnico', ['staff'], ['access']);
  set('admin', ['staff'], ['access']);
  set('admin', ['profile'], ['access', 'update', 'create', 'delete']);
  set('atendente', ['orders', 'support', 'internet', 'chat', 'staffReports'], ['create', 'update', 'access']);
  set('atendente', ['orders'], ['delete']);
  set('tecnico', [...common, 'equipment', 'stock', 'laboratories', 'kits', 'reports', 'staffReports'], ['access']);
  set('tecnico', ['orders', 'support', 'internet', 'chat', 'equipment', 'stock', 'laboratories', 'kits', 'staffReports'], ['create', 'update']);
  set('tecnico', ['orders'], ['start']);
  set('tecnico', ['support'], ['enrollment']);
  set('admin', MODULES.filter((m) => m !== 'profile'), ACTIONS);
  set('admin', ['profile', 'notifications'], ['access', 'update', 'create', 'delete']);
  set('atendente', ['notifications'], ['access', 'update']);
  set('atendente', ['profile'], ['access', 'update', 'create', 'delete']);
  set('tecnico', ['notifications'], ['access', 'update']);
  set('tecnico', ['profile'], ['access', 'update', 'create', 'delete']);
  return result;
}
const schema = new mongoose.Schema({
  key: { type: String, unique: true, default: 'global' },
  permissions: { type: mongoose.Schema.Types.Mixed, default: roleDefaults },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true, minimize: false });
schema.statics.MODULES = MODULES;
schema.statics.ACTIONS = ACTIONS;
schema.statics.ROLE_KEYS = ROLE_KEYS;
schema.statics.roleDefaults = roleDefaults;
module.exports = mongoose.model('RolePermissions', schema);
