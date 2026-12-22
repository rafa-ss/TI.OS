const jwt = require('jsonwebtoken');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const SchoolPortalAccount = require('../models/SchoolPortalAccount');

async function authenticateSchoolPortal(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw new AppError('Entre no portal da escola para continuar.', 401);
    const decoded = jwt.verify(token, env.JWT_SECRET);
    if (decoded.type !== 'school_portal' || decoded.aud !== 'school-support') throw new AppError('Token inválido para este portal.', 401);
    const account = await SchoolPortalAccount.findById(decoded.sub).populate('school', 'name inep municipio situacao');
    if (!account || account.status !== 'active') throw new AppError('Acesso escolar inativo.', 401);
    if (decoded.ver !== undefined && decoded.ver !== (account.sessionVersion || 0)) throw new AppError('Sessão encerrada. Entre novamente.', 401);
    req.schoolAccount = account;
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') return next(new AppError('Sessão expirada. Entre novamente.', 401));
    next(error);
  }
}

module.exports = { authenticateSchoolPortal };
