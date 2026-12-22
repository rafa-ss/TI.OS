/** @type {import('tailwindcss').Config} */
const shades = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
// Fixed baseline palette from the original app. Theme colors are applied explicitly
// to buttons/navigation via CSS, never to semantic information and icons.
const themePalette = {
  50: '#eff5ff', 100: '#dbe7ff', 200: '#b6cdff', 300: '#85a8ff',
  400: '#587fff', 500: '#1e40af', 600: '#1e3a8a', 700: '#1c3478',
  800: '#172c63', 900: '#0f1e44', 950: '#0a1433',
};
const neutralPalette = Object.fromEntries(shades.map((shade) => [shade, `rgb(var(--ui-slate-${shade}) / <alpha-value>)`]));

// Semantic palettes remain fixed; only the CSS tokens used for controls/navigation follow the selected theme.
const prefPalettes = {
  'pref-azul': { 50: '#eff5ff', 100: '#dbe7ff', 200: '#b6cdff', 300: '#85a8ff', 400: '#587fff', 500: '#1e40af', 600: '#1e3a8a', 700: '#1c3478', 800: '#172c63', 900: '#0f1e44' },
  'pref-vermelho': { 50: '#fef2f2', 100: '#fee2e2', 200: '#fecaca', 300: '#fca5a5', 400: '#f87171', 500: '#e11d2c', 600: '#c81527', 700: '#a01021', 800: '#7e0a1a', 900: '#5b0613' },
  'pref-amarelo': { 50: '#fffbeb', 100: '#fef3c7', 200: '#fde68a', 300: '#fcd34d', 400: '#fbbf24', 500: '#f59e0b', 600: '#d97706', 700: '#b45309', 800: '#92400e', 900: '#78350f' },
  'pref-verde': { 50: '#f0fdf4', 100: '#dcfce7', 200: '#bbf7d0', 300: '#86efac', 400: '#4ade80', 500: '#22c55e', 600: '#16a34a', 700: '#15803d', 800: '#166534', 900: '#14532d' },
};

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  safelist: [
    // gerados dinamicamente nos StatCards
    'bg-brand-50','bg-brand-100','bg-brand-200','bg-brand-300','bg-brand-400','bg-brand-500','bg-brand-600','bg-brand-700','bg-brand-800','bg-brand-900','bg-brand-950',
    'text-brand-50','text-brand-100','text-brand-200','text-brand-300','text-brand-400','text-brand-500','text-brand-600','text-brand-700','text-brand-800','text-brand-900','text-brand-950',
    'dark:bg-brand-900/30','dark:text-brand-300',
    'bg-pref-azul-100','text-pref-azul-700','dark:bg-pref-azul-900/30','dark:text-pref-azul-300',
    'bg-pref-vermelho-100','text-pref-vermelho-700','dark:bg-pref-vermelho-900/30','dark:text-pref-vermelho-300',
    'bg-pref-amarelo-100','text-pref-amarelo-700','dark:bg-pref-amarelo-900/30','dark:text-pref-amarelo-300',
    'bg-pref-verde-100','text-pref-verde-700','dark:bg-pref-verde-900/30','dark:text-pref-verde-300',
    'bg-sky-100','text-sky-700','dark:bg-sky-900/30','dark:text-sky-300',
    'bg-emerald-100','text-emerald-700','dark:bg-emerald-900/30','dark:text-emerald-300',
    'bg-amber-100','text-amber-700','dark:bg-amber-900/30','dark:text-amber-300',
    'bg-rose-100','text-rose-700','dark:bg-rose-900/30','dark:text-rose-300',
    'bg-indigo-100','text-indigo-700','dark:bg-indigo-900/30','dark:text-indigo-300',
    'bg-teal-100','text-teal-700','dark:bg-teal-900/30','dark:text-teal-300',
    'bg-violet-100','text-violet-700','dark:bg-violet-900/30','dark:text-violet-300',
    'bg-blue-100','text-blue-700','dark:bg-blue-900/30','dark:text-blue-300',
    'bg-orange-100','text-orange-700','dark:bg-orange-900/30','dark:text-orange-300',
    // variantes extras usadas no Dashboard NOC (MiniStat / pulse)
    'bg-sky-500','bg-emerald-500','bg-amber-500','bg-rose-500','bg-indigo-500','bg-orange-500',
    'bg-sky-50/40','bg-emerald-50/40','bg-amber-50/40','bg-rose-50/40','bg-indigo-50/40','bg-orange-50/40',
    'dark:bg-sky-900/10','dark:bg-emerald-900/10','dark:bg-amber-900/10','dark:bg-rose-900/10','dark:bg-indigo-900/10','dark:bg-orange-900/10',
  ],
  theme: {
    extend: {
      colors: {
        brand: themePalette,
        ...prefPalettes,
        'on-primary': 'rgb(var(--brand-on-primary) / <alpha-value>)',
        slate: neutralPalette,
        gray: neutralPalette,
        zinc: neutralPalette,
        neutral: neutralPalette,
        stone: neutralPalette,
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'Avenir', 'Helvetica', 'Arial', 'sans-serif'],
      },
      boxShadow: {
        sm: '0 1px 2px 0 rgb(var(--ui-slate-900) / .05)',
        DEFAULT: '0 1px 3px 0 rgb(var(--ui-slate-900) / .10), 0 1px 2px -1px rgb(var(--ui-slate-900) / .10)',
        md: '0 4px 6px -1px rgb(var(--ui-slate-900) / .10), 0 2px 4px -2px rgb(var(--ui-slate-900) / .10)',
        lg: '0 10px 15px -3px rgb(var(--ui-slate-900) / .12), 0 4px 6px -4px rgb(var(--ui-slate-900) / .10)',
        xl: '0 20px 25px -5px rgb(var(--ui-slate-900) / .14), 0 8px 10px -6px rgb(var(--ui-slate-900) / .10)',
        '2xl': '0 25px 50px -12px rgb(var(--ui-slate-900) / .22)',
        inner: 'inset 0 2px 4px 0 rgb(var(--ui-slate-900) / .06)',
        soft: '0 8px 28px -14px rgb(var(--ui-slate-900) / .20)',
      },
    },
  },
  plugins: [],
};
