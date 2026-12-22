const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const ctrl = require('../controllers/schoolSupport.controller');
const { authenticate, authorize } = require('../middlewares/auth');
const { authenticateSchoolPortal } = require('../middlewares/schoolPortalAuth');
const upload = require('../middlewares/schoolSupportUpload');

const enrollmentLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' } });
const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.' } });

// Rotas públicas do portal escolar: autenticação e cadastros isolados das contas internas.
router.get('/hours', ctrl.hours);
router.post('/enroll', enrollmentLimit, ctrl.enroll);
router.post('/activate', authLimit, ctrl.activate);
router.post('/login', authLimit, ctrl.login);
router.use('/portal', authenticateSchoolPortal);
router.get('/portal/me', ctrl.me);
router.get('/portal/tickets', ctrl.schoolTickets);
router.post('/portal/tickets', ctrl.schoolCreateTicket);
router.post('/portal/tickets/:id/messages', ctrl.schoolAddMessage);
router.post('/portal/tickets/:id/attachments', upload.single('file'), ctrl.addAttachment);
router.get('/portal/tickets/:id/attachments/:fileId', ctrl.getAttachment);

// Área de atendimento interno para triagem, validação e resposta às escolas.
router.use('/staff', authenticate, authorize('admin', 'tecnico', 'atendente'));
router.get('/staff/enrollments', ctrl.staffEnrollments);
router.post('/staff/enrollments/:id/approve', ctrl.staffApproveEnrollment);
router.post('/staff/enrollments/:id/reject', authorize('admin', 'tecnico'), ctrl.staffRejectEnrollment);
router.get('/staff/tickets', ctrl.staffTickets);
router.post('/staff/tickets/:id/messages', ctrl.staffAddMessage);
router.patch('/staff/tickets/:id/status', ctrl.staffUpdateStatus);
router.post('/staff/tickets/:id/attachments', upload.single('file'), ctrl.addAttachment);
router.get('/staff/tickets/:id/attachments/:fileId', ctrl.getAttachment);

module.exports = router;
