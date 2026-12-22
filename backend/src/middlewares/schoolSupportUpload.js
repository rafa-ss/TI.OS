const multer = require('multer');
const AppError = require('../utils/AppError');

const allowed = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
module.exports = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => allowed.has(file.mimetype)
    ? cb(null, true)
    : cb(new AppError('Envie imagem JPG, PNG, WEBP ou PDF.', 400)),
});
