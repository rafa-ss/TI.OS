const router = require('express').Router();
const ctrl = require('../controllers/appSettings.controller');
const upload = require('../middlewares/upload');
const { authenticate } = require('../middlewares/auth');
const AppError = require('../utils/AppError');

const SUPER_ADMIN_EMAIL = 'rafasantos.tec@gmail.com';
const requireSuperAdmin = (req, _res, next) => {
  if (String(req.user?.email || '').toLowerCase() !== SUPER_ADMIN_EMAIL) {
    return next(new AppError('Somente o Super Admin pode alterar as configurações globais.', 403));
  }
  next();
};

// Leitura pública para aplicar a marca e a aparência global. Cada usuário pode
// sobrepor localmente suas próprias cores e fontes, sem gravar nesta configuração.
router.get('/', ctrl.get);
router.use(authenticate, requireSuperAdmin);
router.put('/', ctrl.update);
router.post('/assets', upload.single('file'), ctrl.uploadAsset);
router.post('/reset', ctrl.reset);

module.exports = router;
