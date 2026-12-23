const RolePermissions = require('../models/RolePermissions');

const SUPER_ADMIN_EMAIL = 'rafasantos.tec@gmail.com';
let cache = null;
let cacheAt = 0;
const CACHE_MS = 10_000;
const clone = (value) => JSON.parse(JSON.stringify(value));

async function getPermissions() {
  if (cache && Date.now() - cacheAt < CACHE_MS) return cache;
  const doc = await RolePermissions.findOne({ key: 'global' }).lean();
  const defaults = RolePermissions.roleDefaults();
  cache = doc?.permissions ? clone(doc.permissions) : defaults;
  for (const role of RolePermissions.ROLE_KEYS) {
    cache[role] ||= {};
    for (const module of RolePermissions.MODULES) {
      cache[role][module] ||= {};
      for (const action of RolePermissions.ACTIONS) {
        if (typeof cache[role][module][action] !== 'boolean') cache[role][module][action] = defaults[role][module][action];
      }
    }
  }
  cacheAt = Date.now();
  return cache;
}
function clearCache() { cache = null; cacheAt = 0; }
function normalizeRole(role, email) {
  return String(email || '').toLowerCase() === SUPER_ADMIN_EMAIL ? 'superadmin' : role;
}
function permissionForRequest(req) {
  const urlPath = (req.originalUrl || req.baseUrl || req.path || '').split('?')[0];
  const segments = urlPath.split('/').filter(Boolean);
  const apiIndex = segments.indexOf('api');
  const routeParts = apiIndex >= 0 ? segments.slice(apiIndex + 1) : segments.slice(1);
  if (/^v\d+$/i.test(routeParts[0] || '')) routeParts.shift();
  let module = routeParts[0] || '';
  const path = routeParts.slice(1);
  const method = req.method.toUpperCase();
  if (module === 'users' && path[0] === 'me') module = 'profile';
  else if (module === 'users' && path[0] === 'staff') module = 'staff';
  if (module === 'auth') module = 'profile';
  const moduleMap = { orders: 'orders', schools: 'schools', equipment: 'equipment', stock: 'stock', laboratories: 'laboratories', kits: 'kits', reports: 'reports', internet: 'internet', chat: 'chat', 'school-support': 'support', users: 'users', settings: 'settings', 'staff-reports': 'staffReports', notifications: 'notifications', dashboard: 'dashboard' };
  module = moduleMap[module] || module;
  let action = method === 'GET' || method === 'HEAD' ? 'access' : method === 'POST' && path.length === 0 ? 'create' : method === 'DELETE' ? 'delete' : method === 'POST' && path[0] === 'roles' ? 'manage' : method === 'POST' && path[0] !== 'me' ? 'update' : 'update';
  if (module === 'users' && path[0] === 'roles') action = 'manage';
  if (module === 'users' && path[0] === 'staff') action = 'access';
  if (module === 'orders' && path[1] === 'start') action = 'start';
  if (module === 'laboratories' && method === 'PUT' && path[1] === 'stations') action = 'update';
  if (module === 'staffReports' && path[0] === 'team-overview' || module === 'staffReports' && path[0] === 'team' && path[1] === 'pdf') action = 'manage';
  if (module === 'support' && path[0] === 'staff' && path.includes('reject')) action = 'enrollment';
  if (module === 'support' && path[0] === 'staff' && path[1] === 'tickets' && ['restore', 'permanent'].includes(path[path.length - 1])) action = 'update';
  if (module === 'support' && path[0] === 'staff' && path[1] === 'enrollments' && ['block', 'unblock'].includes(path[path.length - 1])) action = 'manage';
  if (module === 'internet' && ['address-proposal', 'address-confirmation'].includes(path[path.length - 1])) action = 'manage';
  if (module === 'equipment' && (path[0] === 'stock' && path[1] === 'check' || path[0] === 'stock' && path[1] === 'thresholds')) action = 'manage';
  return { module, action, key: `${module}.${action}` };
}
async function can(user, module, action) {
  if (!user) return false;
  const role = normalizeRole(user.role, user.email);
  if (role === 'superadmin') return true;
  const permissions = await getPermissions();
  const configured = permissions?.[role]?.[module]?.[action];
  return typeof configured === 'boolean' ? configured : false;
}
async function authorizeRequest(req, res, next) {
  try {
    const role = normalizeRole(req.user?.role, req.user?.email);
    if (role === 'superadmin') return next();
    const normalizedPath = (req.originalUrl || '').split('?')[0];
    if (req.method === 'GET' && normalizedPath.endsWith('/users/me/permissions')) return next();
    const { module, action } = permissionForRequest(req);
    // Deny-by-default for unmapped endpoints; known modules are checked centrally,
    // independently of the client UI.
    if (!module || !(await can(req.user, module, action))) {
      return res.status(403).json({ success: false, message: 'Seu perfil não tem permissão para esta ação.' });
    }
    next();
  } catch (err) { next(err); }
}
async function savePermissions(permissions, updatedBy) {
  const defaults = RolePermissions.roleDefaults();
  const result = clone(defaults);
  for (const role of RolePermissions.ROLE_KEYS) {
    for (const module of RolePermissions.MODULES) {
      for (const action of RolePermissions.ACTIONS) {
        const value = permissions?.[role]?.[module]?.[action];
        if (typeof value === 'boolean') result[role][module][action] = value;
      }
    }
  }
  await RolePermissions.findOneAndUpdate({ key: 'global' }, { $set: { permissions: result, updatedBy } }, { upsert: true, new: true, setDefaultsOnInsert: true });
  clearCache();
  return result;
}
module.exports = { SUPER_ADMIN_EMAIL, normalizeRole, permissionForRequest, getPermissions, can, authorizeRequest, savePermissions, clearCache };
