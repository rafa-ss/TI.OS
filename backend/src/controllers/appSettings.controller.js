const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const AppSettings = require('../models/AppSettings');
const { uploadFile, deleteFile } = require('../services/storage.service');

const CTEC_LOGO_URL = '/ctec-logo.png';
const BRAND_ASSETS_VERSION = 1;

const NAV_ITEMS = [
  { path: '/', label: 'Painel principal' },
  { path: '/ordens', label: 'Ordens de serviço' },
  { path: '/laboratorios', label: 'Laboratórios' },
  { path: '/equipamentos', label: 'Equipamentos' },
  { path: '/relatorios', label: 'Relatórios' },
  { path: '/escolas', label: 'Escolas' },
  { path: '/internet', label: 'Conectividade' },
  { path: '/chat', label: 'Central de mensagens' },
  { path: '/usuarios', label: 'Usuários' },
];

const DEFAULTS = {
  key: 'global',
  brandAssetsVersion: BRAND_ASSETS_VERSION,
  branding: { appName: 'CTEC · T.I.', organizationName: 'SEMEC Abaetetuba' },
  theme: 'light',
  colors: { primary: '#167569', background: '#f3f7f5', surface: '#ffffff', sidebar: '#dcece7', text: '#17221f' },
  darkColors: { primary: '#0f766e', background: '#111916', surface: '#19221e', sidebar: '#0c1411', text: '#e7efeb' },
  typography: { fontFamily: 'Inter', scale: 'normal' },
  components: { buttonShape: 'rounded', buttonStyle: 'solid', cardRadius: 'large' },
  assets: { logo: { url: CTEC_LOGO_URL, meta: null }, favicon: { url: CTEC_LOGO_URL, meta: null }, loginImage: { url: '', meta: null } },
  navigation: NAV_ITEMS.map((item, order) => ({ ...item, enabled: true, order })),
};

const enumValues = {
  theme: ['light', 'dark', 'system'],
  fontFamily: ['Inter', 'Roboto', 'Open Sans', 'Lato', 'Montserrat', 'Nunito Sans', 'Source Sans 3', 'system-ui', 'Arial', 'Georgia'],
  scale: ['compact', 'normal', 'large'],
  buttonShape: ['rounded', 'pill', 'square'],
  buttonStyle: ['solid', 'soft', 'outline'],
  cardRadius: ['small', 'medium', 'large'],
};
const HEX = /^#[0-9a-fA-F]{6}$/;

function cleanText(value, fallback, max) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || value.trim().length > max) throw new AppError('Configuração de texto inválida', 400);
  return value.trim() || fallback;
}

function sanitize(body = {}, current) {
  const next = {
    branding: {
      appName: cleanText(body.branding?.appName, current.branding.appName, 60),
      organizationName: cleanText(body.branding?.organizationName, current.branding.organizationName, 100),
    },
    theme: body.theme ?? current.theme,
    colors: { ...current.colors },
    darkColors: { ...current.darkColors },
    typography: { ...current.typography },
    components: { ...current.components },
    navigation: current.navigation.map((item) => ({ path: item.path, label: item.label, enabled: item.enabled, order: item.order })),
  };

  if (!enumValues.theme.includes(next.theme)) throw new AppError('Tema inválido', 400);
  for (const group of ['colors', 'darkColors']) {
    for (const [key, value] of Object.entries(body[group] || {})) {
      if (!Object.prototype.hasOwnProperty.call(next[group], key) || typeof value !== 'string' || !HEX.test(value)) {
        throw new AppError('Uma das cores informadas é inválida', 400);
      }
      next[group][key] = value.toLowerCase();
    }
  }
  for (const [key, value] of Object.entries(body.typography || {})) {
    if (!Object.prototype.hasOwnProperty.call(next.typography, key) || !enumValues[key]?.includes(value)) throw new AppError('Configuração de tipografia inválida', 400);
    next.typography[key] = value;
  }
  for (const [key, value] of Object.entries(body.components || {})) {
    if (!Object.prototype.hasOwnProperty.call(next.components, key) || !enumValues[key]?.includes(value)) throw new AppError('Configuração de componente inválida', 400);
    next.components[key] = value;
  }

  if (Array.isArray(body.navigation)) {
    const submitted = new Map(body.navigation.map((item) => [item.path, item]));
    next.navigation = NAV_ITEMS.map((defaults, index) => {
      const item = submitted.get(defaults.path) || {};
      return {
        path: defaults.path,
        label: cleanText(item.label, defaults.label, 50),
        enabled: typeof item.enabled === 'boolean' ? item.enabled : true,
        order: Number.isFinite(Number(item.order)) ? Math.max(0, Math.min(NAV_ITEMS.length - 1, Number(item.order))) : index,
      };
    }).sort((a, b) => a.order - b.order);
    next.navigation.forEach((item, order) => { item.order = order; });
  }
  return next;
}

async function getOrCreate() {
  try {
    const settings = await AppSettings.findOneAndUpdate(
      { key: 'global' },
      { $setOnInsert: DEFAULTS },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    if ((settings.brandAssetsVersion || 0) < BRAND_ASSETS_VERSION) {
      const migratedAssets = await AppSettings.findOneAndUpdate(
        {
          key: 'global',
          $or: [
            { brandAssetsVersion: { $exists: false } },
            { brandAssetsVersion: { $lt: BRAND_ASSETS_VERSION } },
          ],
        },
        {
          $set: {
            brandAssetsVersion: BRAND_ASSETS_VERSION,
            'assets.logo.url': CTEC_LOGO_URL,
            'assets.logo.meta': null,
            'assets.favicon.url': CTEC_LOGO_URL,
            'assets.favicon.meta': null,
          },
        },
        { new: true }
      );
      if (migratedAssets) return migratedAssets;
      const latestSettings = await AppSettings.findOne({ key: 'global' });
      if (latestSettings) return latestSettings;
    }
    // Migra apenas a paleta padrão antiga; configurações personalizadas são preservadas.
    if (settings.colors?.primary?.toLowerCase() === '#2563eb' && settings.colors?.background?.toLowerCase() === '#f4f7fb') {
      return AppSettings.findOneAndUpdate(
        { key: 'global', 'colors.primary': '#2563eb', 'colors.background': '#f4f7fb' },
        { $set: { colors: DEFAULTS.colors, darkColors: DEFAULTS.darkColors } },
        { new: true }
      );
    }
    const sidebarMigrations = {
      '#1c2b28': '#dcece7', '#202b35': '#e3e8ee', '#2b202a': '#eee4ec',
      '#30231e': '#f1e3dd', '#263022': '#e6ecd9', '#222c34': '#e2eaf0',
      // Tons escuros e neutros dos presets anteriores, atualizados para tintas coordenadas.
      '#0b1425': '#eaf0f7', '#0a1930': '#e8eef5', '#111827': '#e3e8ee',
      '#09251f': '#e8f1ed', '#0a2028': '#e0f0f2', '#1b1230': '#f0ebf5',
      '#eaf1ee': '#dcece7', '#edf0f3': '#e3e8ee', '#f2edf2': '#eee4ec',
      '#f6eee9': '#f1e3dd', '#eff2e8': '#e6ecd9', '#edf1f4': '#e2eaf0',
      '#e5eff2': '#e0f0f2', '#e7eef5': '#dce8f2', '#f4edde': '#f0e5cd', '#f4e9ec': '#f0dfe3',
    };
    const nextSidebar = sidebarMigrations[settings.colors?.sidebar?.toLowerCase()];
    if (nextSidebar) {
      return AppSettings.findOneAndUpdate(
        { key: 'global', 'colors.sidebar': settings.colors.sidebar },
        { $set: { 'colors.sidebar': nextSidebar } },
        { new: true }
      );
    }
    return settings;
  } catch (error) {
    if (error.code === 11000) return AppSettings.findOne({ key: 'global' });
    throw error;
  }
}

function publicSettings(document) {
  const value = document.toObject ? document.toObject() : document;
  delete value.key;
  delete value.brandAssetsVersion;
  delete value.updatedBy;
  delete value.__v;
  for (const asset of Object.values(value.assets || {})) if (asset) delete asset.meta;
  return value;
}

exports.get = asyncHandler(async (_req, res) => {
  const settings = await getOrCreate();
  res.json({ success: true, settings: publicSettings(settings) });
});

exports.update = asyncHandler(async (req, res) => {
  const current = await getOrCreate();
  const next = sanitize(req.body || {}, current);
  const settings = await AppSettings.findOneAndUpdate(
    { key: 'global' },
    { $set: { ...next, updatedBy: req.user._id } },
    { new: true, runValidators: true }
  );
  res.json({ success: true, settings: publicSettings(settings) });
});

exports.uploadAsset = asyncHandler(async (req, res) => {
  const kind = req.body.kind;
  if (!['logo', 'favicon', 'loginImage'].includes(kind)) throw new AppError('Tipo de imagem inválido', 400);
  if (!req.file) throw new AppError('Selecione uma imagem para enviar', 400);
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(req.file.mimetype)) throw new AppError('Use uma imagem PNG, JPG, WEBP ou GIF', 400);
  if (req.file.size > 3 * 1024 * 1024) throw new AppError('A imagem deve ter no máximo 3 MB', 400);

  const current = await getOrCreate();
  const previousMeta = current.assets?.[kind]?.meta;
  const extensionByMime = { 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif' };
  req.file.originalname = `${kind}${extensionByMime[req.file.mimetype]}`;
  const uploaded = await uploadFile(req.file, 'app-settings');
  const settings = await AppSettings.findOneAndUpdate(
    { key: 'global' },
    { $set: { [`assets.${kind}`]: { url: uploaded.url, meta: uploaded }, updatedBy: req.user._id } },
    { new: true, runValidators: true }
  );
  if (previousMeta) await deleteFile(previousMeta);
  res.json({ success: true, settings: publicSettings(settings) });
});

exports.reset = asyncHandler(async (req, res) => {
  const current = await getOrCreate();
  const oldAssets = Object.values(current.assets || {}).map((asset) => asset?.meta).filter(Boolean);
  const settings = await AppSettings.findOneAndUpdate(
    { key: 'global' },
    { $set: { ...DEFAULTS, updatedBy: req.user._id } },
    { new: true, runValidators: true }
  );
  await Promise.all(oldAssets.map((asset) => deleteFile(asset)));
  res.json({ success: true, settings: publicSettings(settings) });
});
