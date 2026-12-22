const mongoose = require('mongoose');

const navigationSchema = new mongoose.Schema({
  path: { type: String, required: true },
  label: { type: String, required: true, trim: true, maxlength: 50 },
  enabled: { type: Boolean, default: true },
  order: { type: Number, default: 0 },
}, { _id: false });

const assetSchema = new mongoose.Schema({
  url: { type: String, default: '' },
  meta: { type: mongoose.Schema.Types.Mixed, default: null },
}, { _id: false });

const appSettingsSchema = new mongoose.Schema({
  key: { type: String, unique: true, default: 'global', index: true },
  brandAssetsVersion: { type: Number, default: 0 },
  branding: {
    appName: { type: String, default: 'CTEC · T.I.', trim: true, maxlength: 60 },
    organizationName: { type: String, default: 'SEMEC Abaetetuba', trim: true, maxlength: 100 },
  },
  theme: { type: String, enum: ['light', 'dark', 'system'], default: 'light' },
  colors: {
    primary: { type: String, default: '#167569' },
    background: { type: String, default: '#f3f7f5' },
    surface: { type: String, default: '#ffffff' },
    sidebar: { type: String, default: '#dcece7' },
    text: { type: String, default: '#17221f' },
  },
  darkColors: {
    primary: { type: String, default: '#0f766e' },
    background: { type: String, default: '#111916' },
    surface: { type: String, default: '#19221e' },
    sidebar: { type: String, default: '#0c1411' },
    text: { type: String, default: '#e7efeb' },
  },
  typography: {
    fontFamily: { type: String, enum: ['Inter', 'Roboto', 'Open Sans', 'Lato', 'Montserrat', 'Nunito Sans', 'Source Sans 3', 'system-ui', 'Arial', 'Georgia'], default: 'Inter' },
    scale: { type: String, enum: ['compact', 'normal', 'large'], default: 'normal' },
  },
  components: {
    buttonShape: { type: String, enum: ['rounded', 'pill', 'square'], default: 'rounded' },
    buttonStyle: { type: String, enum: ['solid', 'soft', 'outline'], default: 'solid' },
    cardRadius: { type: String, enum: ['small', 'medium', 'large'], default: 'large' },
  },
  assets: {
    logo: { type: assetSchema, default: () => ({}) },
    favicon: { type: assetSchema, default: () => ({}) },
    loginImage: { type: assetSchema, default: () => ({}) },
  },
  navigation: { type: [navigationSchema], default: [] },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true, minimize: false });

module.exports = mongoose.model('AppSettings', appSettingsSchema);
