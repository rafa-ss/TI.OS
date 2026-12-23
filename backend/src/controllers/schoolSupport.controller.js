const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const env = require('../config/env');
const School = require('../models/School');
const User = require('../models/User');
const SchoolPortalAccount = require('../models/SchoolPortalAccount');
const SchoolSupportTicket = require('../models/SchoolSupportTicket');
const SchoolSupportAttachment = require('../models/SchoolSupportAttachment');
const AppSettings = require('../models/AppSettings');
const supportEvents = require('../services/schoolSupportEvents.service');
const { ensurePrimaryUploadDir } = require('../utils/uploadPaths');

const SUPPORT_WINDOW = 'Segunda a sexta-feira, das 8h às 12h e das 14h às 18h (horário de Brasília).';
const PRIVATE_UPLOAD_DIR = path.resolve(ensurePrimaryUploadDir(), '..', 'school-support-private');
const SAFE_FILE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
const INITIAL_PASSWORD_HASH = env.SCHOOL_PORTAL_INITIAL_PASSWORD ? bcrypt.hashSync(env.SCHOOL_PORTAL_INITIAL_PASSWORD, 10) : '';
let queueBackfillPromise = null;

async function backfillQueueTimes() {
  if (!queueBackfillPromise) {
    queueBackfillPromise = SchoolSupportTicket.find({ queueEnteredAt: { $exists: false } }).select('_id createdAt').lean().then(async (legacyTickets) => {
      if (legacyTickets.length) await SchoolSupportTicket.bulkWrite(legacyTickets.map((ticket) => ({
        updateOne: { filter: { _id: ticket._id, queueEnteredAt: { $exists: false } }, update: { $set: { queueEnteredAt: ticket.createdAt || new Date() } } },
      })));
    }).catch((error) => { queueBackfillPromise = null; throw error; });
  }
  return queueBackfillPromise;
}
const normalizePhone = (value) => String(value || '').replace(/\D/g, '');
const publicAccount = (account) => ({
  id: account._id,
  inep: account.inep,
  fullName: account.fullName,
  phone: account.phone,
  position: account.position,
  status: account.status,
  school: account.school,
});
const signSchoolToken = (account) => jwt.sign({
  sub: account._id.toString(),
  schoolId: account.school._id?.toString() || account.school.toString(),
  type: 'school_portal',
  aud: 'school-support',
  ver: account.sessionVersion || 0,
}, env.JWT_SECRET, { expiresIn: '12h' });
const safeTicket = (ticket) => {
  const value = ticket?.toObject ? ticket.toObject() : { ...ticket };
  value.attachments = (value.attachments || []).map((file) => ({ _id: file._id, name: file.name, mimeType: file.mimeType, size: file.size, createdAt: file.createdAt }));
  delete value.priority;
  delete value.closureRequestedBy;
  return value;
};
function getStaffVisibilityFilter(user) {
  if (['admin', 'superadmin'].includes(user?.role)) return { archivedAt: null };
  return { $and: [{ archivedAt: null }, { $or: [{ assignedTo: null }, { assignedTo: user._id }] }] };
}

function isReadOnlyAdmin(user) { return ['admin', 'superadmin'].includes(user?.role); }

function ensureStaffTicketVisible(ticket, user) {
  if (!user) throw new AppError('Acesso negado ao chamado.', 403);
  const assignedId = ticket.assignedTo?._id?.toString() || ticket.assignedTo?.toString() || null;
  if (isReadOnlyAdmin(user)) return;
  if (ticket.archivedAt && !assignedId) throw new AppError('Chamado não encontrado.', 404);
  if (assignedId && assignedId !== user._id.toString()) throw new AppError('Este chamado pertence a outro técnico.', 404);
}

function ensureStaffTicketEditable(ticket, user) {
  if (isReadOnlyAdmin(user)) throw new AppError('Administradores podem apenas visualizar os chamados.', 403);
  ensureStaffTicketVisible(ticket, user);
}

function ensureTechnicianAction(user) {
  if (isReadOnlyAdmin(user)) throw new AppError('Administradores podem apenas visualizar os chamados.', 403);
}

async function claimTicketForStaff(ticket, user) {
  if (ticket.assignedTo) return ticket;
  const claimed = await SchoolSupportTicket.findOneAndUpdate(
    { _id: ticket._id, archivedAt: null, status: ticket.status, $or: [{ assignedTo: null }, { assignedTo: { $exists: false } }] },
    { $set: { assignedTo: user._id } },
    { new: true }
  ).populate('school', 'name inep municipio');
  if (!claimed) throw new AppError('Outro profissional já assumiu este chamado. Atualize a fila.', 409);
  return claimed;
}

function applySchoolReplyState(ticket, updatedAt) {
  ticket.lastSchoolReplyAt = updatedAt;
  if (ticket.status === 'resolvido') {
    ticket.status = 'aberto';
    ticket.queueEnteredAt = updatedAt;
    ticket.assignedTo = null;
  } else if (ticket.status === 'aguardando_escola' || (ticket.status === 'aberto' && ticket.assignedTo)) {
    if (ticket.assignedTo) ticket.status = 'em_atendimento';
    else { ticket.status = 'aberto'; ticket.queueEnteredAt = updatedAt; }
  }
  ticket.resolvedAt = null;
  ticket.resolvedBy = null;
  ticket.attachmentsPurgedAt = null;
  ticket.closureRequestedAt = null;
  ticket.closureRequestedBy = null;
}

function publishTicketToSchool(ticket, type = 'ticket.updated', reason = '') {
  const schoolId = ticket.school?._id?.toString() || ticket.school?.toString();
  if (!schoolId) return;
  supportEvents.publishToSchool(schoolId, {
    type, ticketId: ticket._id.toString(), number: ticket.number,
    status: ticket.status, reason, updatedAt: new Date().toISOString(),
  });
}

function publishEnrollmentChange(account, type = 'enrollment.updated') {
  const school = account.school && typeof account.school === 'object' ? account.school : null;
  supportEvents.publishToStaff({
    type, accountId: account._id.toString(), status: account.status,
    school: school ? { name: school.name, inep: school.inep } : undefined,
    updatedAt: new Date().toISOString(),
  });
}

const GESTORWEB_MODULE_LABELS = Object.freeze({
  'academico-escola': 'Escola', 'academico-quadro-funcional': 'Quadro Funcional',
  'academico-aluno': 'Aluno', 'academico-calendario-escolar': 'Calendário Escolar',
  'academico-central-matriculas': 'Central de Matrículas', 'academico-turmas': 'Turmas',
  'academico-horario-aula': 'Horário de Aula', 'academico-censo-escolar': 'Censo Escolar',
  'academico-historico-escolar': 'Histórico Escolar', 'academico-docs-relatorios': 'Docs & Relatórios',
  'diario-frequencia': 'Frequência', 'diario-conteudos': 'Conteúdos',
  'diario-ocorrencias': 'Ocorrências', 'diario-notas': 'Notas',
  'diario-conceitos': 'Conceitos', 'diario-parecer-relatorio': 'Parecer/Relatório',
});

function setEventStreamHeaders(res) {
  res.status(200);
  res.set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  if (typeof res.flushHeaders === 'function') res.flushHeaders();
}

exports.enroll = asyncHandler(async (req, res) => {
  const inep = String(req.body.inep || '').trim();
  const initialPassword = String(req.body.initialPassword || '');
  const fullName = String(req.body.fullName || '').trim();
  const phone = normalizePhone(req.body.phone);
  const position = String(req.body.position || '').trim().slice(0, 100);
  if (!env.SCHOOL_PORTAL_INITIAL_PASSWORD) throw new AppError('O primeiro acesso escolar ainda não foi habilitado pela equipe.', 503);
  if (!/^\d{8}$/.test(inep) || initialPassword.length < 1) throw new AppError('Informe o INEP e a senha inicial.', 400);
  const passOk = await bcrypt.compare(initialPassword, INITIAL_PASSWORD_HASH);
  if (!passOk) throw new AppError('INEP ou senha inicial inválidos.', 401);
  if (fullName.length < 5 || fullName.length > 120) throw new AppError('Informe o nome completo do responsável.', 400);
  if (phone.length < 10 || phone.length > 15) throw new AppError('Informe um telefone/WhatsApp válido com DDD.', 400);

  const school = await School.findOne({ inep }).select('_id inep name municipio situacao');
  if (!school || !/^ativa$/i.test(school.situacao || '')) throw new AppError('INEP ou senha inicial inválidos.', 401);
  const existing = await SchoolPortalAccount.findOne({ school: school._id });
  if (existing) {
    if (existing.status === 'pending_review') throw new AppError('Já existe um cadastro desta escola aguardando análise.', 409);
    if (existing.status === 'pending_activation') throw new AppError('O cadastro já foi aprovado. A equipe deve reenviar o código de ativação.', 409);
    if (existing.status === 'active') throw new AppError('Esta escola já possui acesso. Fale com a equipe para redefinir a senha ou trocar o responsável.', 409);
    throw new AppError('Há um cadastro anterior desta escola. Entre em contato com a equipe para regularizar o acesso.', 409);
  }
  try {
    const account = await SchoolPortalAccount.create({ school: school._id, inep, fullName, phone, position, status: 'pending_review' });
    supportEvents.publishToStaff({ type: 'enrollment.created', accountId: account._id.toString(), status: account.status, school: { name: school.name, inep: school.inep }, createdAt: account.createdAt });
    res.status(201).json({ success: true, message: 'Cadastro enviado para conferência. A equipe entrará em contato pelo WhatsApp informado.', account: publicAccount({ ...account.toObject(), school }) });
  } catch (error) {
    if (error.code === 11000) throw new AppError('Já existe uma solicitação de acesso para este INEP.', 409);
    throw error;
  }
});

exports.activate = asyncHandler(async (req, res) => {
  const inep = String(req.body.inep || '').trim();
  const code = String(req.body.code || '').trim();
  const password = String(req.body.password || '');
  if (!/^\d{8}$/.test(inep) || !/^\d{8}$/.test(code)) throw new AppError('Confira o INEP e o código de ativação.', 400);
  if (password.length < 10 || password.length > 128) throw new AppError('A nova senha deve ter entre 10 e 128 caracteres.', 400);
  const account = await SchoolPortalAccount.findOne({ inep }).select('+activationCodeHash');
  if (!account || account.status !== 'pending_activation' || !account.activationCodeHash) throw new AppError('Não há ativação pendente para este INEP.', 400);
  if (!account.activationCodeExpiresAt || account.activationCodeExpiresAt < new Date()) throw new AppError('O código expirou. Solicite um novo à equipe.', 400);
  if (account.activationAttempts >= 5) throw new AppError('Limite de tentativas atingido. Solicite um novo código à equipe.', 429);
  account.activationAttempts += 1;
  const valid = await account.compareActivationCode(code);
  if (!valid) {
    await account.save();
    throw new AppError('Código inválido.', 400);
  }
  account.password = password;
  account.status = 'active';
  account.activationCodeHash = '';
  account.activationCodeExpiresAt = null;
  account.activationAttempts = 0;
  await account.save();
  const full = await SchoolPortalAccount.findById(account._id).populate('school', 'name inep municipio');
  res.json({ success: true, message: 'Acesso ativado. Entre com seu INEP e a nova senha.' , account: publicAccount(full) });
});

exports.login = asyncHandler(async (req, res) => {
  const inep = String(req.body.inep || '').trim();
  const password = String(req.body.password || '');
  const account = await SchoolPortalAccount.findOne({ inep, status: 'active' }).select('+password').populate('school', 'name inep municipio');
  if (!account || !account.password || !(await account.comparePassword(password))) throw new AppError('INEP ou senha inválidos.', 401);
  account.lastLoginAt = new Date();
  await account.save();
  res.json({ success: true, token: signSchoolToken(account), account: publicAccount(account) });
});

exports.me = asyncHandler(async (req, res) => res.json({ success: true, account: publicAccount(req.schoolAccount) }));

exports.schoolTickets = asyncHandler(async (req, res) => {
  const items = await SchoolSupportTicket.find({ school: req.schoolAccount.school._id, archivedAt: null })
    .select('-attachments.path')
    .sort({ updatedAt: -1 }).limit(100).lean();
  res.json({ success: true, items: items.map(safeTicket) });
});

exports.schoolCreateTicket = asyncHandler(async (req, res) => {
  const subject = String(req.body.subject || '').trim();
  const submittedModule = String(req.body.module || '').trim();
  const moduleName = GESTORWEB_MODULE_LABELS[submittedModule] || submittedModule;
  const description = String(req.body.description || '').trim();
  const category = ['duvida', 'problema', 'solicitacao'].includes(req.body.category) ? req.body.category : 'duvida';
  if (subject.length < 5 || subject.length > 180) throw new AppError('O assunto deve ter de 5 a 180 caracteres.', 400);
  if (!moduleName || moduleName.length > 120) throw new AppError('Selecione ou informe o módulo do GestorWeb.', 400);
  if (description.length < 10 || description.length > 5000) throw new AppError('A descrição deve ter de 10 a 5000 caracteres.', 400);
  const pendingClosure = await SchoolSupportTicket.findOne({
    school: req.schoolAccount.school._id,
    status: { $ne: 'resolvido' },
  }).select('number').lean();
  if (pendingClosure) throw new AppError(`O chamado ${pendingClosure.number} ainda está em andamento e precisa ser encerrado antes de abrir outro chamado.`, 409);
  const number = `GW-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const ticket = await SchoolSupportTicket.create({
    number, school: req.schoolAccount.school._id, account: req.schoolAccount._id,
    subject, module: moduleName, category, status: 'aberto', queueEnteredAt: new Date(),
    messages: [{ authorType: 'school', authorName: req.schoolAccount.fullName, text: description }],
  });
  const school = req.schoolAccount.school;
  supportEvents.publishToStaff({ type: 'ticket.created', ticketId: ticket._id, number: ticket.number, subject: ticket.subject, school: { name: school.name, inep: school.inep }, status: ticket.status, assignedTo: ticket.assignedTo, createdAt: ticket.createdAt });
  res.status(201).json({ success: true, ticket: safeTicket(ticket), receivedOutsideHours: !isWithinSupportHours() });
});

exports.schoolAddMessage = asyncHandler(async (req, res) => {
  const text = String(req.body.text || '').trim();
  if (text.length < 1 || text.length > 5000) throw new AppError('A mensagem deve ter de 1 a 5000 caracteres.', 400);
  const ticket = await SchoolSupportTicket.findOne({ _id: req.params.id, school: req.schoolAccount.school._id, archivedAt: null });
  if (!ticket) throw new AppError('Chamado não encontrado.', 404);
  ticket.messages.push({ authorType: 'school', authorName: req.schoolAccount.fullName, text });
  applySchoolReplyState(ticket, new Date());
  await ticket.save();
  supportEvents.publishToStaff({ type: 'ticket.updated', ticketId: ticket._id, number: ticket.number, status: ticket.status, assignedTo: ticket.assignedTo, reason: 'school-reply' });
  res.json({ success: true, ticket: safeTicket(ticket) });
});

exports.schoolCloseTicket = asyncHandler(async (req, res) => {
  const ticket = await SchoolSupportTicket.findOne({ _id: req.params.id, school: req.schoolAccount.school._id, archivedAt: null });
  if (!ticket) throw new AppError('Chamado não encontrado.', 404);
  if (ticket.status === 'resolvido') throw new AppError('Este chamado já foi encerrado.', 409);
  if (!ticket.closureRequestedAt) throw new AppError('A equipe ainda não solicitou o encerramento deste chamado.', 409);

  ticket.status = 'resolvido';
  ticket.resolvedAt = new Date();
  ticket.resolvedBy = 'school';
  ticket.closureRequestedAt = null;
  ticket.closureRequestedBy = null;
  await ticket.save();
  supportEvents.publishToStaff({ type: 'ticket.updated', ticketId: ticket._id, number: ticket.number, status: ticket.status, assignedTo: ticket.assignedTo, reason: 'school-closed' });
  publishTicketToSchool(ticket, 'ticket.updated', 'school-closed');
  res.json({ success: true, message: 'Chamado encerrado pela escola.', ticket: safeTicket(ticket) });
});

exports.staffDashboardNotifications = asyncHandler(async (req, res) => {
  const visibleTickets = getStaffVisibilityFilter(req.user);
  const [newTickets, schoolReplies, pendingEnrollments] = await Promise.all([
    SchoolSupportTicket.countDocuments({ ...visibleTickets, status: 'aberto', lastSchoolReplyAt: null, lastStaffReplyAt: null }),
    SchoolSupportTicket.countDocuments({
      ...visibleTickets,
      lastSchoolReplyAt: { $ne: null },
      $or: [
        { lastStaffReplyAt: null },
        { $expr: { $gt: ['$lastSchoolReplyAt', '$lastStaffReplyAt'] } },
      ],
    }),
    SchoolPortalAccount.countDocuments({ status: 'pending_review' }),
  ]);
  res.json({ success: true, notifications: { newTickets, schoolReplies, pendingEnrollments } });
});

exports.staffEnrollments = asyncHandler(async (_req, res) => {
  const items = await SchoolPortalAccount.find({ status: { $in: ['pending_review', 'pending_activation', 'active', 'blocked'] } })
    .populate('school', 'name inep municipio situacao')
    .populate('reviewedBy', 'name')
    .sort({ createdAt: 1 }).lean();
  res.json({ success: true, items: items.map(safeTicket) });
});

exports.staffApproveEnrollment = asyncHandler(async (req, res) => {
  const account = await SchoolPortalAccount.findById(req.params.id).populate('school', 'name inep municipio');
  if (!account || !['pending_review', 'pending_activation', 'active'].includes(account.status)) throw new AppError('Cadastro ou acesso não encontrado.', 404);
  const code = String(crypto.randomInt(10000000, 100000000));
  account.sessionVersion = (account.sessionVersion || 0) + 1;
  account.status = 'pending_activation';
  account.activationCodeHash = code;
  account.activationCodeExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
  account.activationAttempts = 0;
  account.reviewedBy = req.user._id;
  account.reviewedAt = new Date();
  await account.save();
  publishEnrollmentChange(account);
  res.json({ success: true, code, expiresInMinutes: 30, phone: account.phone, account: publicAccount(account), message: 'Envie o código ao WhatsApp conferido. Ele expira em 30 minutos e pode ser usado uma única vez.' });
});

exports.staffRejectEnrollment = asyncHandler(async (req, res) => {
  const account = await SchoolPortalAccount.findById(req.params.id);
  if (!account || !['pending_review', 'pending_activation'].includes(account.status)) throw new AppError('Cadastro pendente não encontrado.', 404);
  account.status = 'rejected';
  account.activationCodeHash = '';
  account.activationCodeExpiresAt = null;
  account.reviewedBy = req.user._id;
  account.reviewedAt = new Date();
  await account.save();
  publishEnrollmentChange(account);
  res.json({ success: true, message: 'Cadastro recusado.' });
});

exports.staffBlockEnrollment = asyncHandler(async (req, res) => {
  const account = await SchoolPortalAccount.findById(req.params.id).populate('school', 'name inep municipio');
  if (!account || !['pending_review', 'pending_activation', 'active'].includes(account.status)) throw new AppError('Cadastro não encontrado ou não pode ser bloqueado.', 404);
  account.blockedFromStatus = account.status;
  account.status = 'blocked';
  account.sessionVersion = (account.sessionVersion || 0) + 1;
  account.activationCodeHash = '';
  account.activationCodeExpiresAt = null;
  account.activationAttempts = 0;
  account.reviewedBy = req.user._id;
  account.reviewedAt = new Date();
  await account.save();
  publishEnrollmentChange(account);
  res.json({ success: true, message: 'Acesso escolar bloqueado. As sessões atuais foram encerradas.', account: publicAccount(account) });
});

exports.staffUnblockEnrollment = asyncHandler(async (req, res) => {
  const account = await SchoolPortalAccount.findById(req.params.id).populate('school', 'name inep municipio');
  if (!account || account.status !== 'blocked') throw new AppError('Cadastro bloqueado não encontrado.', 404);
  account.status = account.blockedFromStatus || 'pending_review';
  account.blockedFromStatus = null;
  account.sessionVersion = (account.sessionVersion || 0) + 1;
  account.reviewedBy = req.user._id;
  account.reviewedAt = new Date();
  await account.save();
  publishEnrollmentChange(account);
  res.json({ success: true, message: 'Acesso desbloqueado. O responsável precisará entrar novamente.', account: publicAccount(account) });
});

exports.staffDeleteEnrollment = asyncHandler(async (req, res) => {
  const account = await SchoolPortalAccount.findById(req.params.id);
  if (!account) throw new AppError('Cadastro não encontrado.', 404);
  await SchoolPortalAccount.deleteOne({ _id: account._id });
  publishEnrollmentChange(account, 'enrollment.deleted');
  res.json({ success: true, message: 'Cadastro de acesso removido. O histórico dos chamados da escola foi preservado.' });
});

exports.staffTickets = asyncHandler(async (req, res) => {
  await backfillQueueTimes();
  const filter = {};
  if (req.query.status && ['aberto', 'em_atendimento', 'aguardando_escola', 'resolvido'].includes(req.query.status)) filter.status = req.query.status;
  const visibility = getStaffVisibilityFilter(req.user);
  const query = Object.keys(visibility).length && Object.keys(filter).length ? { $and: [visibility, filter] } : { ...visibility, ...filter };
  const items = await SchoolSupportTicket.find(query).populate('school', 'name inep municipio').populate('assignedTo', 'name').sort({ queueEnteredAt: 1, createdAt: 1 }).limit(500).lean();
  res.json({ success: true, items: items.map(safeTicket) });
});

exports.staffTicketDetail = asyncHandler(async (req, res) => {
  const ticket = await SchoolSupportTicket.findById(req.params.id)
    .populate('school', 'name inep municipio')
    .populate('assignedTo', 'name')
    .populate('archivedBy', 'name');
  if (!ticket) throw new AppError('Chamado não encontrado.', 404);
  ensureStaffTicketVisible(ticket, req.user);
  res.json({ success: true, ticket: safeTicket(ticket) });
});

exports.staffArchiveTicket = asyncHandler(async (req, res) => {
  let ticket = await SchoolSupportTicket.findById(req.params.id).populate('school', 'name inep municipio');
  if (!ticket || ticket.archivedAt) throw new AppError('Chamado não encontrado na fila ativa.', 404);
  ensureStaffTicketEditable(ticket, req.user);
  ticket = await claimTicketForStaff(ticket, req.user);
  ticket.archivedAt = new Date();
  ticket.archivedBy = req.user._id;
  await ticket.save();
  supportEvents.publishToStaff({ type: 'ticket.archived', ticketId: ticket._id, number: ticket.number, status: ticket.status, assignedTo: ticket.assignedTo, reason: 'staff-archive' });
  publishTicketToSchool(ticket, 'ticket.archived', 'staff-archive');
  res.json({ success: true, message: 'Chamado movido para excluídos.', ticket: safeTicket(ticket) });
});

exports.staffArchivedTickets = asyncHandler(async (req, res) => {
  const filter = isReadOnlyAdmin(req.user)
    ? { archivedAt: { $ne: null } }
    : { archivedAt: { $ne: null }, assignedTo: req.user._id };
  const items = await SchoolSupportTicket.find(filter)
    .populate('school', 'name inep municipio')
    .populate('assignedTo', 'name')
    .populate('archivedBy', 'name')
    .sort({ archivedAt: -1 }).limit(500).lean();
  res.json({ success: true, items: items.map(safeTicket) });
});

exports.staffRestoreTicket = asyncHandler(async (req, res) => {
  const ticket = await SchoolSupportTicket.findById(req.params.id).populate('school', 'name inep municipio');
  if (!ticket || !ticket.archivedAt) throw new AppError('Chamado não encontrado em excluídos.', 404);
  ensureTechnicianAction(req.user);
  ensureStaffTicketEditable(ticket, req.user);
  ticket.archivedAt = null;
  ticket.archivedBy = null;
  if (ticket.status === 'aberto') ticket.queueEnteredAt = new Date();
  await ticket.save();
  await ticket.populate('assignedTo', 'name');
  supportEvents.publishToStaff({ type: 'ticket.restored', ticketId: ticket._id, number: ticket.number, status: ticket.status, assignedTo: ticket.assignedTo, reason: 'technician-restore' });
  publishTicketToSchool(ticket, 'ticket.restored', 'technician-restore');
  res.json({ success: true, message: 'Chamado restaurado.', ticket: safeTicket(ticket) });
});

exports.staffPermanentlyDeleteTicket = asyncHandler(async (req, res) => {
  const ticket = await SchoolSupportTicket.findById(req.params.id);
  if (!ticket || !ticket.archivedAt) throw new AppError('Somente chamados em excluídos podem ser apagados permanentemente.', 404);
  ensureTechnicianAction(req.user);
  ensureStaffTicketEditable(ticket, req.user);
  const privateRoot = `${path.resolve(PRIVATE_UPLOAD_DIR)}${path.sep}`;
  for (const attachment of ticket.attachments || []) {
    if (attachment.storage !== 'local' || !attachment.path) continue;
    const resolved = path.resolve(attachment.path);
    if (resolved.startsWith(privateRoot) && fs.existsSync(resolved)) {
      try { fs.unlinkSync(resolved); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
  }
  const event = { type: 'ticket.permanently_deleted', ticketId: ticket._id, number: ticket.number, status: ticket.status, assignedTo: ticket.assignedTo, reason: 'admin-permanent-delete' };
  const storedAttachmentIds = (ticket.attachments || []).filter((attachment) => attachment.storage === 'database').map((attachment) => attachment.path);
  await SchoolSupportTicket.deleteOne({ _id: ticket._id, archivedAt: { $ne: null } });
  if (storedAttachmentIds.length) await SchoolSupportAttachment.deleteMany({ _id: { $in: storedAttachmentIds }, ticket: ticket._id });
  supportEvents.publishToStaff(event);
  res.json({ success: true, message: 'Chamado e seus anexos foram apagados permanentemente.' });
});

exports.staffAddMessage = asyncHandler(async (req, res) => {
  const text = String(req.body.text || '').trim();
  if (!text || text.length > 5000) throw new AppError('A resposta deve ter de 1 a 5000 caracteres.', 400);
  const requestsClosure = req.body.requestSchoolClosure === true;
  let ticket = await SchoolSupportTicket.findById(req.params.id).populate('school', 'name inep municipio');
  if (!ticket) throw new AppError('Chamado não encontrado.', 404);
  ensureStaffTicketEditable(ticket, req.user);
  if (ticket.archivedAt) throw new AppError('Restaure o chamado antes de enviar uma resposta.', 409);
  if (requestsClosure && ticket.status === 'resolvido') throw new AppError('Reabra o chamado antes de solicitar o encerramento pela escola.', 409);
  ticket = await claimTicketForStaff(ticket, req.user);
  const author = await User.findById(req.user._id).select('name');
  ticket.messages.push({ authorType: 'staff', authorName: author?.name || 'Equipe de atendimento', staffUser: req.user._id, requestsClosure, text });
  ticket.lastStaffReplyAt = new Date();
  if (requestsClosure) {
    ticket.closureRequestedAt = new Date();
    ticket.closureRequestedBy = req.user._id;
  } else {
    ticket.closureRequestedAt = null;
    ticket.closureRequestedBy = null;
  }
  if (ticket.status !== 'resolvido') ticket.status = 'aguardando_escola';
  await ticket.save();
  supportEvents.publishToStaff({ type: 'ticket.updated', ticketId: ticket._id, number: ticket.number, status: ticket.status, assignedTo: ticket.assignedTo, reason: requestsClosure ? 'closure-requested' : 'staff-reply' });
  publishTicketToSchool(ticket, 'ticket.updated', requestsClosure ? 'closure-requested' : 'staff-reply');
  res.json({ success: true, ticket: safeTicket(ticket) });
});

exports.staffUpdateStatus = asyncHandler(async (req, res) => {
  const status = String(req.body.status || '');
  if (!['aberto', 'em_atendimento', 'aguardando_escola', 'resolvido'].includes(status)) throw new AppError('Situação inválida.', 400);
  let ticket = await SchoolSupportTicket.findById(req.params.id).populate('school', 'name inep municipio');
  if (!ticket) throw new AppError('Chamado não encontrado.', 404);
  ensureStaffTicketEditable(ticket, req.user);
  if (ticket.archivedAt) throw new AppError('Restaure o chamado antes de alterar sua situação.', 409);

  if (status === 'aberto' && ticket.assignedTo) {
    throw new AppError('O chamado pertence ao técnico responsável e não pode voltar à fila antes de ser encerrado.', 409);
  }

  // Claim any unassigned active call atomically; after assignment, only its owner can change it.
  if (status === 'em_atendimento' && !ticket.assignedTo) {
    const claimed = await SchoolSupportTicket.findOneAndUpdate(
      { _id: ticket._id, status: ticket.status, archivedAt: null, $or: [{ assignedTo: null }, { assignedTo: { $exists: false } }] },
      { $set: { status: 'em_atendimento', assignedTo: req.user._id, resolvedAt: null, resolvedBy: null, closureRequestedAt: null, closureRequestedBy: null } },
      { new: true }
    ).populate('school', 'name inep municipio').populate('assignedTo', 'name');
    if (!claimed) throw new AppError('Outro profissional já assumiu este chamado. Atualize a fila.', 409);
    ticket = claimed;
  } else {
    if (status === 'aguardando_escola' && ticket.status === 'aberto') {
      throw new AppError('Inicie o atendimento antes de aguardar uma resposta da escola.', 400);
    }
    if (status === 'aberto' && ticket.status !== 'aberto') ticket.queueEnteredAt = new Date();
    const wasResolved = ticket.status === 'resolvido';
    ticket.status = status;
    ticket.resolvedAt = status === 'resolvido' ? (wasResolved ? (ticket.resolvedAt || new Date()) : new Date()) : null;
    ticket.resolvedBy = status === 'resolvido' ? 'staff' : null;
    ticket.closureRequestedAt = null;
    ticket.closureRequestedBy = null;
    if (status !== 'resolvido') ticket.attachmentsPurgedAt = null;
    if (status === 'em_atendimento' && !ticket.assignedTo) ticket.assignedTo = req.user._id;
    if (status === 'aberto') ticket.assignedTo = null;
    await ticket.save();
    await ticket.populate('assignedTo', 'name');
  }

  supportEvents.publishToStaff({ type: 'ticket.updated', ticketId: ticket._id, number: ticket.number, status: ticket.status, assignedTo: ticket.assignedTo, reason: 'status' });
  publishTicketToSchool(ticket, 'ticket.updated', 'status');
  res.json({ success: true, ticket: safeTicket(ticket) });
});

async function findAuthorizedAttachment(req) {
  const filter = { _id: req.params.id };
  if (req.schoolAccount) filter.school = req.schoolAccount.school._id;
  if (req.schoolAccount) filter.archivedAt = null;
  const ticket = await SchoolSupportTicket.findOne(filter);
  if (!ticket) throw new AppError('Chamado não encontrado.', 404);
  if (req.user) ensureStaffTicketVisible(ticket, req.user);
  const attachment = ticket.attachments.id(req.params.fileId);
  if (!attachment) throw new AppError('Arquivo não encontrado.', 404);
  return attachment;
}

exports.addAttachment = asyncHandler(async (req, res) => {
  if (!req.file || !SAFE_FILE_TYPES.has(req.file.mimetype)) throw new AppError('Envie imagem JPG, PNG, WEBP ou PDF.', 400);
  const filter = { _id: req.params.id, archivedAt: null };
  if (req.schoolAccount) filter.school = req.schoolAccount.school._id;
  let ticket = await SchoolSupportTicket.findOne(filter);
  if (!ticket) throw new AppError('Chamado não encontrado.', 404);
  if (req.user) ensureStaffTicketEditable(ticket, req.user);
  if (ticket.attachmentsPurgePending) throw new AppError('Os anexos expirados deste chamado estão sendo removidos. Tente novamente em instantes.', 409);
  if (req.user) {
    if (ticket.status === 'resolvido') throw new AppError('Reabra o chamado antes de enviar um novo anexo.', 409);
    ticket = await claimTicketForStaff(ticket, req.user);
  }
  if (ticket.attachments.length >= 10) throw new AppError('Limite de 10 anexos por chamado atingido.', 400);
  const attachmentName = path.basename(req.file.originalname).slice(0, 180);
  const storedAttachment = await SchoolSupportAttachment.create({
    ticket: ticket._id, name: attachmentName, mimeType: req.file.mimetype,
    size: req.file.size, data: req.file.buffer,
  });
  ticket.attachments.push({ name: attachmentName, path: storedAttachment._id.toString(), mimeType: req.file.mimetype, size: req.file.size, storage: 'database' });
  const ticketAttachment = ticket.attachments[ticket.attachments.length - 1];
  const uploadedAt = new Date();
  if (req.schoolAccount) {
    ticket.messages.push({ authorType: 'school', authorName: req.schoolAccount.fullName, attachmentId: ticketAttachment._id, text: `Anexou o arquivo: ${attachmentName}` });
    applySchoolReplyState(ticket, uploadedAt);
  } else {
    ticket.messages.push({ authorType: 'staff', authorName: req.user?.name || 'Equipe de atendimento', staffUser: req.user?._id || null, attachmentId: ticketAttachment._id, text: `Anexou o arquivo: ${attachmentName}` });
    ticket.lastStaffReplyAt = uploadedAt;
    ticket.closureRequestedAt = null;
    ticket.closureRequestedBy = null;
    if (ticket.status !== 'resolvido') ticket.status = 'aguardando_escola';
  }
  try { await ticket.save(); }
  catch (error) {
    await SchoolSupportAttachment.deleteOne({ _id: storedAttachment._id, ticket: ticket._id });
    throw error;
  }
  const attachmentReason = req.schoolAccount ? 'school-attachment' : 'staff-attachment';
  supportEvents.publishToStaff({ type: 'ticket.updated', ticketId: ticket._id, number: ticket.number, status: ticket.status, assignedTo: ticket.assignedTo, reason: attachmentReason });
  publishTicketToSchool(ticket, 'ticket.updated', attachmentReason);
  res.status(201).json({ success: true, ticket: safeTicket(ticket) });
});

exports.getAttachment = asyncHandler(async (req, res) => {
  const file = await findAuthorizedAttachment(req);
  res.setHeader('Content-Type', file.mimeType || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(file.name || 'anexo')}`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (file.storage === 'database') {
    const stored = await SchoolSupportAttachment.findOne({ _id: file.path, ticket: req.params.id }).select('+data');
    if (!stored?.data) throw new AppError('Arquivo indisponível.', 404);
    res.setHeader('Content-Length', String(stored.size));
    return res.send(stored.data);
  }
  if (!fs.existsSync(file.path)) throw new AppError('Arquivo indisponível.', 404);
  return res.sendFile(file.path);
});

function isWithinSupportHours(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  if (['Sat', 'Sun'].includes(values.weekday)) return false;
  const minutes = Number(values.hour) * 60 + Number(values.minute);
  return (minutes >= 480 && minutes < 720) || (minutes >= 840 && minutes < 1080);
}

exports.hours = asyncHandler(async (_req, res) => res.json({ success: true, withinHours: isWithinSupportHours(), message: SUPPORT_WINDOW, timezone: 'America/Sao_Paulo' }));
exports.branding = asyncHandler(async (_req, res) => {
  const settings = await AppSettings.findOne({ key: 'global' }).select('branding.appName assets.logo.url').lean();
  const configuredLogo = settings?.assets?.logo?.url || '';
  const logoUrl = configuredLogo === '/ctec-logo.png' ? '' : configuredLogo;
  res.set('Cache-Control', 'no-store');
  res.json({ success: true, branding: { appName: settings?.branding?.appName || 'Atendimento GestorWeb', logoUrl } });
});
exports.staffEvents = (req, res) => {
  setEventStreamHeaders(res);
  supportEvents.addStaffClient(res, req.user);
};

exports.schoolPortalEvents = (req, res) => {
  setEventStreamHeaders(res);
  const schoolId = req.schoolAccount.school?._id || req.schoolAccount.school;
  supportEvents.addSchoolClient(res, schoolId);
};

exports.staffReport = asyncHandler(async (req, res) => {
  const match = getStaffVisibilityFilter(req.user);
  if (req.query.from || req.query.to) {
    match.createdAt = {};
    if (req.query.from) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(req.query.from))) throw new AppError('Data inicial inválida.', 400);
      const from = new Date(`${req.query.from}T00:00:00-03:00`);
      if (Number.isNaN(from.getTime())) throw new AppError('Data inicial inválida.', 400);
      match.createdAt.$gte = from;
    }
    if (req.query.to) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(req.query.to))) throw new AppError('Data final inválida.', 400);
      const to = new Date(`${req.query.to}T23:59:59.999-03:00`);
      if (Number.isNaN(to.getTime())) throw new AppError('Data final inválida.', 400);
      match.createdAt.$lte = to;
    }
    if (match.createdAt.$gte && match.createdAt.$lte && match.createdAt.$gte > match.createdAt.$lte) throw new AppError('O período informado é inválido.', 400);
  }
  const [total, byStatus, bySchool, resolution] = await Promise.all([
    SchoolSupportTicket.countDocuments(match),
    SchoolSupportTicket.aggregate([{ $match: match }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    SchoolSupportTicket.aggregate([
      { $match: match }, { $group: { _id: '$school', count: { $sum: 1 } } },
      { $sort: { count: -1 } }, { $limit: 20 },
      { $lookup: { from: 'schools', localField: '_id', foreignField: '_id', as: 'school' } },
      { $unwind: { path: '$school', preserveNullAndEmptyArrays: true } },
      { $project: { _id: 0, school: '$school.name', inep: '$school.inep', count: 1 } },
    ]),
    SchoolSupportTicket.aggregate([
      { $match: { ...match, status: 'resolvido', resolvedAt: { $ne: null } } },
      { $project: { durationHours: { $divide: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 3600000] } } },
      { $group: { _id: null, averageHours: { $avg: '$durationHours' } } },
    ]),
  ]);
  const statusCounts = { aberto: 0, em_atendimento: 0, aguardando_escola: 0, resolvido: 0 };
  byStatus.forEach(({ _id, count }) => { if (Object.hasOwn(statusCounts, _id)) statusCounts[_id] = count; });
  res.json({ success: true, report: {
    total, byStatus: statusCounts, bySchool,
    averageResolutionHours: Math.round((resolution[0]?.averageHours || 0) * 10) / 10,
    generatedAt: new Date().toISOString(),
  } });
});
exports.isWithinSupportHours = isWithinSupportHours;
