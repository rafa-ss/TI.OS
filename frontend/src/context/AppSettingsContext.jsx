import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api from '../services/api';
import { useTheme } from './ThemeContext';
import { useAuth } from './AuthContext';

const NAVIGATION = [
  ['/', 'Painel principal'], ['/ordens', 'Ordens de serviço'], ['/laboratorios', 'Laboratórios'],
  ['/equipamentos', 'Equipamentos'], ['/relatorios', 'Relatórios'], ['/escolas', 'Escolas'],
  ['/internet', 'Conectividade'], ['/chat', 'Central de mensagens'], ['/usuarios', 'Usuários'],
].map(([path, label], order) => ({ path, label, enabled: true, order }));

export const DEFAULT_APP_SETTINGS = {
  branding: { appName: 'CTEC · T.I.', organizationName: 'SEMEC Abaetetuba' },
  theme: 'light',
  colors: { primary: '#167569', background: '#f3f7f5', surface: '#ffffff', sidebar: '#dcece7', text: '#17221f' },
  darkColors: { primary: '#0f766e', background: '#111916', surface: '#19221e', sidebar: '#0c1411', text: '#e7efeb' },
  typography: { fontFamily: 'Inter', scale: 'normal' },
  components: { buttonShape: 'rounded', buttonStyle: 'solid', cardRadius: 'large' },
  assets: { logo: { url: '', meta: null }, favicon: { url: '', meta: null }, loginImage: { url: '', meta: null } },
  navigation: NAVIGATION,
};

export function personalAppearanceStorageKey(user) {
  const id = user?._id || user?.id || user?.email;
  return id ? `os_personal_appearance:${id}` : '';
}

export function readPersonalAppearance(user) {
  const key = personalAppearanceStorageKey(user);
  if (!key) return null;
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
}

export function writePersonalAppearance(user, appearance) {
  const key = personalAppearanceStorageKey(user);
  if (key) localStorage.setItem(key, JSON.stringify(appearance));
}

export function clearPersonalAppearance(user) {
  const key = personalAppearanceStorageKey(user);
  if (key) localStorage.removeItem(key);
}

const SettingsContext = createContext(null);
const SUPER_ADMIN_EMAIL = 'rafasantos.tec@gmail.com';
const GLOBAL_SETTINGS_CACHE_KEY = 'os_global_settings_cache:v1';

function readCachedGlobalSettings() {
  try {
    const cached = JSON.parse(localStorage.getItem(GLOBAL_SETTINGS_CACHE_KEY) || 'null');
    return cached && typeof cached === 'object' ? cached : null;
  } catch { return null; }
}

function cacheGlobalSettings(settings) {
  try { localStorage.setItem(GLOBAL_SETTINGS_CACHE_KEY, JSON.stringify(settings)); } catch { /* Storage may be unavailable or full. */ }
}

export function resolveAppAssetUrl(url) {
  if (!url || /^(https?:|data:|blob:)/i.test(url)) return url || '';
  try {
    const apiBase = new URL(api.defaults.baseURL || window.location.origin, window.location.origin);
    return new URL(url, apiBase).toString();
  } catch {
    return url;
  }
}

function parseHex(hex) {
  const match = /^#([0-9a-f]{6})$/i.exec(hex || '');
  if (!match) return [37, 99, 235];
  return [parseInt(match[1].slice(0, 2), 16), parseInt(match[1].slice(2, 4), 16), parseInt(match[1].slice(4, 6), 16)];
}
function mix(color, target, amount) { return color.map((channel, index) => Math.round(channel * (1 - amount) + target[index] * amount)); }
function rgb(color) { return color.join(' '); }
function luminance(color) {
  const [red, green, blue] = color.map((channel) => {
    const value = channel / 255;
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  });
  return .2126 * red + .7152 * green + .0722 * blue;
}
function relativeLuminance(hex) { return luminance(parseHex(hex)); }
function contrastRatio(foreground, background) {
  const lighter = Math.max(luminance(foreground), luminance(background));
  const darker = Math.min(luminance(foreground), luminance(background));
  return (lighter + .05) / (darker + .05);
}
function ensureContrast(foreground, backgrounds, minimum = 4.5) {
  const surfaces = Array.isArray(backgrounds[0]) ? backgrounds : [backgrounds];
  const readable = (color) => surfaces.every((surface) => contrastRatio(color, surface) >= minimum);
  if (readable(foreground)) return foreground;
  const black = [0, 0, 0];
  const white = [255, 255, 255];
  const weakestContrast = (color) => Math.min(...surfaces.map((surface) => contrastRatio(color, surface)));
  const target = weakestContrast(black) > weakestContrast(white) ? black : white;
  for (let step = 1; step <= 100; step += 1) {
    const candidate = mix(foreground, target, step / 100);
    if (readable(candidate)) return candidate;
  }
  return target;
}
function isLightColor(hex) { return relativeLuminance(hex) > .55; }
function brandShades(hex) {
  const color = parseHex(hex);
  return {
    50: mix(color, [255, 255, 255], .94), 100: mix(color, [255, 255, 255], .86),
    200: mix(color, [255, 255, 255], .70), 300: mix(color, [255, 255, 255], .50),
    400: mix(color, [255, 255, 255], .27), 500: mix(color, [255, 255, 255], .10),
    600: color, 700: mix(color, [0, 0, 0], .14), 800: mix(color, [0, 0, 0], .27), 900: mix(color, [0, 0, 0], .43), 950: mix(color, [0, 0, 0], .58),
  };
}
function resolveTheme(theme) {
  if (theme !== 'system') return theme;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function AppSettingsProvider({ children }) {
  const [cachedGlobalSettings] = useState(readCachedGlobalSettings);
  const [settings, setSettingsState] = useState(() => cachedGlobalSettings || DEFAULT_APP_SETTINGS);
  const [globalSettings, setGlobalSettings] = useState(() => cachedGlobalSettings || DEFAULT_APP_SETTINGS);
  const [settingsLoaded, setSettingsLoaded] = useState(() => Boolean(cachedGlobalSettings));
  const [loading, setLoading] = useState(() => !cachedGlobalSettings);
  const { user, loading: authLoading } = useAuth();
  const { setPlatformTheme, theme } = useTheme();

  const normalizeSettings = useCallback((next) => ({
    ...DEFAULT_APP_SETTINGS, ...next,
    branding: { ...DEFAULT_APP_SETTINGS.branding, ...next?.branding },
    colors: { ...DEFAULT_APP_SETTINGS.colors, ...next?.colors },
    darkColors: { ...DEFAULT_APP_SETTINGS.darkColors, ...next?.darkColors },
    typography: { ...DEFAULT_APP_SETTINGS.typography, ...next?.typography },
    components: { ...DEFAULT_APP_SETTINGS.components, ...next?.components },
    assets: Object.fromEntries(Object.entries({ ...DEFAULT_APP_SETTINGS.assets, ...next?.assets }).map(([key, asset]) => [key, { ...asset, url: resolveAppAssetUrl(asset?.url) }])),
    navigation: Array.isArray(next?.navigation) ? next.navigation : DEFAULT_APP_SETTINGS.navigation,
  }), []);

  const setSettings = useCallback((next) => {
    setSettingsState(normalizeSettings(next));
  }, [normalizeSettings]);

  useEffect(() => {
    let live = true;
    api.get('/settings').then(({ data }) => {
      if (!live) return;
      const freshSettings = normalizeSettings({ ...DEFAULT_APP_SETTINGS, ...data.settings });
      cacheGlobalSettings(freshSettings);
      setGlobalSettings(freshSettings);
    }).catch((error) => {
      console.warn('Não foi possível carregar as preferências visuais da aplicação.', error?.message);
      if (live) setGlobalSettings(DEFAULT_APP_SETTINGS);
    }).finally(() => { if (live) setSettingsLoaded(true); });
    return () => { live = false; };
  }, [normalizeSettings]);

  // Only Super Admin uses and edits the global appearance. Every other account
  // gets its own local colors/fonts overlay, without changing shared settings.
  useEffect(() => {
    if (!settingsLoaded || authLoading) return;
    let effective = normalizeSettings(globalSettings);
    const isSuperAdmin = user?.role === 'superadmin' || user?.email?.toLowerCase() === SUPER_ADMIN_EMAIL;
    if (user && !isSuperAdmin) {
      const personal = readPersonalAppearance(user);
      if (personal) {
        const validColors = (base, candidate) => Object.fromEntries(Object.entries(candidate || {}).filter(([key, value]) =>
          Object.prototype.hasOwnProperty.call(base, key) && typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
        ));
        const fontFamilies = ['Inter', 'Roboto', 'Open Sans', 'Lato', 'Montserrat', 'Nunito Sans', 'Source Sans 3', 'system-ui', 'Arial', 'Georgia'];
        const scales = ['compact', 'normal', 'large'];
        effective = normalizeSettings({
          ...globalSettings,
          colors: { ...globalSettings.colors, ...validColors(globalSettings.colors, personal.colors) },
          darkColors: { ...globalSettings.darkColors, ...validColors(globalSettings.darkColors, personal.darkColors) },
          typography: {
            ...globalSettings.typography,
            ...(fontFamilies.includes(personal.typography?.fontFamily) ? { fontFamily: personal.typography.fontFamily } : {}),
            ...(scales.includes(personal.typography?.scale) ? { scale: personal.typography.scale } : {}),
          },
        });
      }
    }
    setSettingsState(effective);
    if (!localStorage.getItem('os_theme_override')) setPlatformTheme(resolveTheme(globalSettings.theme));
    setLoading(false);
  }, [settingsLoaded, authLoading, user?._id, user?.id, user?.email, user?.role, globalSettings, normalizeSettings, setPlatformTheme]);

  useEffect(() => {
    const logoUrl = settings.assets?.logo?.url;
    if (!logoUrl) return;
    let preload = document.querySelector('link[data-app-logo-preload]');
    if (!preload) {
      preload = document.createElement('link');
      preload.rel = 'preload';
      preload.as = 'image';
      preload.fetchPriority = 'high';
      preload.dataset.appLogoPreload = 'true';
      document.head.appendChild(preload);
    }
    preload.href = logoUrl;
  }, [settings.assets?.logo?.url]);

  useEffect(() => {
    const root = document.documentElement;
    const darkMode = theme === 'dark';
    const colors = darkMode ? settings.darkColors : settings.colors;
    const { typography, components, assets } = settings;
    const shades = brandShades(colors.primary);
    Object.entries(shades).forEach(([level, value]) => root.style.setProperty(`--brand-${level}`, rgb(value)));
    root.style.setProperty('--brand-on-primary', relativeLuminance(colors.primary) > .18 ? '16 32 39' : '255 255 255');
    const background = parseHex(colors.background);
    const surface = parseHex(colors.surface);
    const mutedSurface = mix(background, surface, .58);
    const textSurfaces = [background, surface, mutedSurface];
    // Keep user-selected typography colors, but guarantee readable contrast on the app's main surfaces.
    const text = ensureContrast(parseHex(colors.text), textSurfaces, 4.5);
    const softSurface = mix(background, text, .035);
    const borderColor = mix(surface, text, .12);
    const mutedText = ensureContrast(mix(text, background, .30), textSurfaces, 4.5);
    const subtleText = ensureContrast(mix(text, background, .52), textSurfaces, 4.5);
    root.style.setProperty('--app-bg', `rgb(${rgb(background)})`);
    root.style.setProperty('--app-surface', `rgb(${rgb(surface)})`);
    root.style.setProperty('--app-muted-surface', `rgb(${rgb(mutedSurface)})`);
    root.style.setProperty('--app-soft-surface', `rgb(${rgb(softSurface)})`);
    root.style.setProperty('--app-border', `rgb(${rgb(borderColor)})`);
    root.style.setProperty('--app-muted-text', `rgb(${rgb(mutedText)})`);
    root.style.setProperty('--app-subtle-text', `rgb(${rgb(subtleText)})`);
    const neutralScale = darkMode ? {
      50: mutedSurface, 100: softSurface, 200: borderColor,
      300: mix(borderColor, text, .42), 400: subtleText, 500: mutedText,
      600: mix(text, background, .18), 700: mix(text, background, .08),
      800: mutedSurface, 900: surface, 950: background,
    } : {
      50: mutedSurface, 100: softSurface, 200: borderColor,
      300: mix(borderColor, text, .28), 400: subtleText, 500: mutedText,
      600: mix(text, background, .18), 700: mix(text, background, .10),
      800: mix(text, background, .05), 900: background, 950: text,
    };
    Object.entries(neutralScale).forEach(([shade, value]) => root.style.setProperty(`--ui-slate-${shade}`, rgb(value)));
    root.style.setProperty('--sidebar-bg', colors.sidebar);
    root.style.setProperty('--app-text', `rgb(${rgb(text)})`);
    root.style.setProperty('--app-font-family', typography.fontFamily === 'system-ui' ? 'system-ui, sans-serif' : `${JSON.stringify(typography.fontFamily)}, system-ui, sans-serif`);
    root.style.setProperty('--font-scale', ({ compact: '.94', normal: '1', large: '1.08' })[typography.scale] || '1');
    root.style.setProperty('--root-font-size', ({ compact: '15px', normal: '16px', large: '17.28px' })[typography.scale] || '16px');
    root.style.setProperty('--card-radius', ({ small: '12px', medium: '16px', large: '22px' })[components.cardRadius] || '22px');
    root.dataset.sidebarTone = isLightColor(colors.sidebar) ? 'light' : 'dark';
    root.dataset.buttonShape = components.buttonShape;
    root.dataset.buttonStyle = components.buttonStyle;
    root.dataset.cardRadius = components.cardRadius;

    const favicon = document.querySelector('link[rel="icon"]');
    if (favicon) {
      const configuredFavicon = assets?.favicon?.url === '/ctec-logo.png' ? '' : assets?.favicon?.url;
      favicon.href = assets?.logo?.url || configuredFavicon || '/navb2.png';
      const extension = (favicon.href.split('?')[0].split('.').pop() || '').toLowerCase();
      favicon.type = ({ png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' })[extension] || 'image/png';
    }
    if (settings.branding?.appName) document.title = settings.branding.appName;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.content = colors.sidebar;
  }, [settings, theme]);

  useEffect(() => {
    if (!localStorage.getItem('os_theme_override')) setPlatformTheme(resolveTheme(settings.theme));
  }, [settings.theme, setPlatformTheme]);

  return <SettingsContext.Provider value={{ settings, globalSettings, setSettings, loading }}>{children}</SettingsContext.Provider>;
}

export const useAppSettings = () => {
  const context = useContext(SettingsContext);
  if (!context) throw new Error('useAppSettings deve ser usado dentro de AppSettingsProvider');
  return context;
};
