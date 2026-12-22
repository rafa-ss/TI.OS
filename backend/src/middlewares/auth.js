const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const User = require('../models/User');
const permissionsService = require('../services/permissions.service');

async function authenticate(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw new AppError('Token não enviado', 401);

    const decoded = jwt.verify(token, env.JWT_SECRET);
    if (decoded.type === 'school_portal' || decoded.aud === 'school-support') throw new AppError('Use o portal de atendimento escolar.', 403);
    const user = await User.findById(decoded.sub);
    if (!user || !user.active) throw new AppError('Usuário inválido ou inativo', 401);

    // A conta designada é a única Super Admin. Promove automaticamente a conta
    // existente sem exigir migração manual e impede privilégios por token antigo.
    const normalizedEmail = String(user.email || '').toLowerCase();
    if (normalizedEmail === permissionsService.SUPER_ADMIN_EMAIL && user.role !== 'superadmin') {
      user.role = 'superadmin';
      await user.save();
    }
    if (normalizedEmail !== permissionsService.SUPER_ADMIN_EMAIL && user.role === 'superadmin') {
      user.role = 'admin';
      await user.save();
    }

    req.user = user;
    req.token = token;
    return permissionsService.authorizeRequest(req, _res, next);
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      return next(new AppError('Token inválido ou expirado', 401));
    }
    next(err);
  }
}

/**
 * Middleware RBAC. Aceita lista de roles.
 * Ex.: authorize('admin'), authorize('admin','tecnico')
 */
function authorize(..._legacyRoles) {
  // A decisão central já foi tomada por authorizeRequest em authenticate().
  // Mantido para compatibilidade com a declaração das rotas existentes.
  return (req, _res, next) => {
    if (!req.user) return next(new AppError('Não autenticado', 401));
    next();
  };
}

module.exports = { authenticate, authorize };
