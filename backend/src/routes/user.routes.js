const router = require('express').Router();
const ctrl = require('../controllers/user.controller');
const validate = require('../middlewares/validate');
const { authenticate, authorize } = require('../middlewares/auth');
const upload = require('../middlewares/upload');
const { createUserSchema, updateUserSchema } = require('../validations/user.validation');

router.use(authenticate);

// === Próprio perfil e permissões efetivas ===
router.get('/me/permissions', ctrl.getMyPermissions);
router.put('/me/profile', ctrl.updateMyProfile);
router.post('/me/avatar', upload.single('file'), ctrl.uploadMyAvatar);
router.delete('/me/avatar', ctrl.removeMyAvatar);
router.put('/me/password', ctrl.changeMyPassword);

// === Lista enxuta da equipe (admin + técnico) — para seleção em formulários ===
router.get('/staff', authorize('admin', 'tecnico'), ctrl.staff);

// Configuração das permissões por perfil é exclusiva do Super Admin.
const requireSuperAdmin = (req, _res, next) => {
  if (String(req.user?.email || '').toLowerCase() !== 'rafasantos.tec@gmail.com') {
    const AppError = require('../utils/AppError');
    return next(new AppError('Somente o Super Admin pode configurar permissões por perfil.', 403));
  }
  next();
};
router.get('/roles/permissions', requireSuperAdmin, ctrl.getRolePermissions);
router.put('/roles/permissions', requireSuperAdmin, ctrl.updateRolePermissions);

// === Gestão de usuários (admin) ===
router.get('/', authorize('admin'), ctrl.list);
router.get('/:id', authorize('admin'), ctrl.get);
router.post('/', authorize('admin'), validate({ body: createUserSchema }), ctrl.create);
router.put('/:id', authorize('admin'), validate({ body: updateUserSchema }), ctrl.update);
router.delete('/:id', authorize('admin'), ctrl.remove);

module.exports = router;
