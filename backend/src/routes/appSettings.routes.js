const router = require('express').Router();
const ctrl = require('../controllers/appSettings.controller');
const upload = require('../middlewares/upload');
const { authenticate, authorize } = require('../middlewares/auth');

// Só preferências públicas de apresentação são retornadas por esta rota; a leitura
// pública permite aplicar marca e tema também na tela de login. Alterações só por admin.
router.get('/', ctrl.get);
router.use(authenticate, authorize('admin'));
router.put('/', ctrl.update);
router.post('/assets', upload.single('file'), ctrl.uploadAsset);
router.post('/reset', ctrl.reset);

module.exports = router;
