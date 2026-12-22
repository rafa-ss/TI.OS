import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import {
  ArrowDown, ArrowUp, Check, CircleHelp, ImagePlus,
  LayoutDashboard, Loader2, Palette, RotateCcw, Save, Settings2, ShieldCheck,
  SlidersHorizontal, Type, UploadCloud, X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';
import { useAppSettings, DEFAULT_APP_SETTINGS, resolveAppAssetUrl, writePersonalAppearance, clearPersonalAppearance } from '../context/AppSettingsContext';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';

const sections = [
  { id: 'geral', label: 'Geral e tema', description: 'Nome, organização e tema padrão', icon: Settings2 },
  { id: 'aparencia', label: 'Cores', description: 'Paleta visual da aplicação', icon: Palette },
  { id: 'tipografia', label: 'Fontes', description: 'Família e escala de leitura', icon: Type },
  { id: 'componentes', label: 'Botões e cartões', description: 'Forma e estilo dos componentes', icon: SlidersHorizontal },
  { id: 'identidade', label: 'Logos e imagens', description: 'Arquivos de identidade visual', icon: ImagePlus },
  { id: 'navegacao', label: 'Navegação', description: 'Rótulos, ordem e itens do menu', icon: LayoutDashboard },
];
const colorLabels = {
  primary: ['Cor principal', 'Links, destaques e ações principais'],
  background: ['Fundo da aplicação', 'Área de trabalho e páginas'],
  surface: ['Superfícies', 'Cartões, campos e painéis'],
  sidebar: ['Menu lateral', 'Fundo da navegação principal'],
  text: ['Texto principal', 'Cor-base dos textos na aplicação'],
};
const THEME_PRESETS = [
  { id: 'tecnologia', name: 'Tecnologia', note: 'Ciano, grafite e contraste de interface', colors: { primary: '#087e8b', background: '#f0f6f8', surface: '#ffffff', sidebar: '#e0f0f2', text: '#142a30' }, darkColors: { primary: '#27b6c2', background: '#0b141b', surface: '#14212a', sidebar: '#071a21', text: '#e8f2f4' } },
  { id: 'floresta', name: 'Floresta', note: 'Verde profundo e tranquilo', colors: { primary: '#167569', background: '#f3f7f5', surface: '#ffffff', sidebar: '#dcece7', text: '#17221f' }, darkColors: { primary: '#0f766e', background: '#111916', surface: '#19221e', sidebar: '#0b1c18', text: '#e7efeb' } },
  { id: 'grafite', name: 'Grafite', note: 'Neutro, discreto e executivo', colors: { primary: '#475569', background: '#f4f6f8', surface: '#ffffff', sidebar: '#e3e8ee', text: '#18212a' }, darkColors: { primary: '#475569', background: '#10151b', surface: '#1a222b', sidebar: '#10161e', text: '#e9eef3' } },
  { id: 'ameixa', name: 'Ameixa', note: 'Sofisticado com acento violeta', colors: { primary: '#743a63', background: '#f7f3f6', surface: '#ffffff', sidebar: '#eee4ec', text: '#241d23' }, darkColors: { primary: '#743a63', background: '#171218', surface: '#241b25', sidebar: '#1a1019', text: '#f0e8ef' } },
  { id: 'terracota', name: 'Terracota', note: 'Calor sutil e boa legibilidade', colors: { primary: '#9a4b35', background: '#faf5f2', surface: '#ffffff', sidebar: '#f1e3dd', text: '#281f1c' }, darkColors: { primary: '#8f402c', background: '#191310', surface: '#251b16', sidebar: '#1d130f', text: '#f3e8e2' } },
  { id: 'oliva', name: 'Oliva', note: 'Natural, equilibrado e sereno', colors: { primary: '#526b36', background: '#f5f7f1', surface: '#ffffff', sidebar: '#e6ecd9', text: '#202719' }, darkColors: { primary: '#526b36', background: '#141811', surface: '#20271a', sidebar: '#13190d', text: '#edf1e6' } },
  { id: 'ardosia', name: 'Ardósia', note: 'Sóbrio e contemporâneo', colors: { primary: '#536273', background: '#f4f6f7', surface: '#ffffff', sidebar: '#e2eaf0', text: '#1b242b' }, darkColors: { primary: '#536273', background: '#11161a', surface: '#1b2329', sidebar: '#0e161c', text: '#e9eef1' } },
  { id: 'oceano', name: 'Oceano', note: 'Azul mineral e organizado', colors: { primary: '#2b5c8a', background: '#f2f6fa', surface: '#ffffff', sidebar: '#dce8f2', text: '#192737' }, darkColors: { primary: '#4d8fc4', background: '#101923', surface: '#1a2733', sidebar: '#0b1722', text: '#e8f0f6' } },
  { id: 'ambar', name: 'Âmbar', note: 'Dourado discreto e acolhedor', colors: { primary: '#a4620b', background: '#fbf7ef', surface: '#ffffff', sidebar: '#f0e5cd', text: '#2c2519' }, darkColors: { primary: '#c18428', background: '#19160f', surface: '#262116', sidebar: '#1c170a', text: '#f3eddf' } },
  { id: 'coral', name: 'Coral', note: 'Acento vivo em uma base suave', colors: { primary: '#b54557', background: '#faf3f4', surface: '#ffffff', sidebar: '#f0dfe3', text: '#2d1d21' }, darkColors: { primary: '#bd5365', background: '#191215', surface: '#271b20', sidebar: '#1a0f13', text: '#f4e9eb' } },
];
const FONT_OPTIONS = [
  ['Inter', 'Inter · moderna e equilibrada'], ['Roboto', 'Roboto · familiar e legível'],
  ['Open Sans', 'Open Sans · neutra e acessível'], ['Lato', 'Lato · leve e humana'],
  ['Montserrat', 'Montserrat · títulos marcantes'], ['Nunito Sans', 'Nunito Sans · arredondada'],
  ['Source Sans 3', 'Source Sans 3 · leitura confortável'], ['system-ui', 'Sistema · nativa do dispositivo'],
  ['Arial', 'Arial · clássica'], ['Georgia', 'Georgia · serifada'],
];
const FONT_PRESETS = [
  { id: 'inter', name: 'Interface equilibrada', note: 'Moderna e versátil', family: 'Inter', scale: 'normal' },
  { id: 'open-sans', name: 'Leitura confortável', note: 'Clara em textos longos', family: 'Open Sans', scale: 'normal' },
  { id: 'roboto', name: 'Compacta e objetiva', note: 'Boa densidade de informação', family: 'Roboto', scale: 'compact' },
  { id: 'montserrat', name: 'Títulos marcantes', note: 'Mais personalidade visual', family: 'Montserrat', scale: 'normal' },
  { id: 'nunito', name: 'Acolhedora', note: 'Formas mais suaves', family: 'Nunito Sans', scale: 'normal' },
];
const assetLabels = {
  logo: { title: 'Logotipo da aplicação', note: 'Usado no menu lateral e no acesso.', accept: 'image/png,image/jpeg,image/webp', recommended: 'PNG ou WEBP · até 3 MB' },
  favicon: { title: 'Ícone do navegador', note: 'Pequeno ícone exibido na aba do navegador.', accept: 'image/png,image/jpeg,image/webp,image/gif', recommended: 'Imagem quadrada · até 3 MB' },
  loginImage: { title: 'Imagem da tela de acesso', note: 'Imagem de fundo opcional no painel institucional do login.', accept: 'image/png,image/jpeg,image/webp', recommended: 'Paisagem · até 3 MB' },
};

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function blendHex(color, target, amount) {
  const a = color.match(/[\da-f]{2}/gi)?.map((part) => parseInt(part, 16)) || [22, 117, 105];
  const b = target.match(/[\da-f]{2}/gi)?.map((part) => parseInt(part, 16)) || [255, 255, 255];
  return `#${a.map((channel, index) => Math.round(channel * (1 - amount) + b[index] * amount).toString(16).padStart(2, '0')).join('')}`;
}
function settingsError(error, fallback) {
  if (error.response?.status === 404) return 'A API não encontrou a rota de configurações. Atualize os arquivos do backend e reinicie o servidor da API.';
  return error.response?.data?.message || fallback;
}
function navigationGroup(path) {
  if (path === '/') return 'Visão geral';
  if (['/ordens', '/laboratorios', '/equipamentos', '/relatorios'].includes(path)) return 'Operação';
  if (['/escolas', '/internet', '/chat'].includes(path)) return 'Rede escolar';
  return 'Administração';
}

export default function Settings() {
  const { section = 'geral' } = useParams();
  const { settings, globalSettings, setSettings, loading } = useAppSettings();
  const { setPlatformTheme } = useTheme();
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'superadmin' || user?.email?.toLowerCase() === 'rafasantos.tec@gmail.com';
  const visibleSections = isSuperAdmin ? sections : sections.filter((item) => ['aparencia', 'tipografia'].includes(item.id));
  const [draft, setDraft] = useState(() => clone(settings));
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState('');
  const savedRef = useRef(clone(settings));
  const fileInputs = useRef({});

  useEffect(() => {
    if (!loading) {
      const snapshot = clone(settings);
      setDraft(snapshot);
      savedRef.current = snapshot;
    }
    // Hydrate after the account's global and personal appearance preferences are ready.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, user?._id, user?.id]);

  const active = visibleSections.find((item) => item.id === section);
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(savedRef.current), [draft]);

  if (!active) return <Navigate to={isSuperAdmin ? '/configuracoes/geral' : '/configuracoes/aparencia'} replace />;
  if (loading) return <div className="grid min-h-[45vh] place-items-center text-sm text-slate-500"><span className="inline-flex items-center gap-2"><Loader2 size={17} className="animate-spin" /> Carregando configurações…</span></div>;

  function update(next) {
    setDraft(next);
    setSettings(next); // pré-visualização ao vivo na aplicação
  }
  function setValue(group, key, value) {
    const next = clone(draft);
    next[group][key] = value;
    if (group === 'colors' && key === 'primary') next.colors.sidebar = blendHex(value, '#ffffff', .88);
    if (group === 'darkColors' && key === 'primary') next.darkColors.sidebar = blendHex(value, '#000000', .82);
    update(next);
  }
  function setGroup(group, values) {
    const next = clone(draft);
    next[group] = { ...next[group], ...values };
    update(next);
  }
  function setGroups(groups) {
    const next = clone(draft);
    Object.entries(groups).forEach(([group, values]) => { next[group] = { ...next[group], ...values }; });
    update(next);
  }
  function setRoot(key, value) {
    const next = clone(draft);
    next[key] = value;
    update(next);
    if (key === 'theme') {
      const resolved = value === 'system' ? (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : value;
      setPlatformTheme(resolved);
    }
  }

  async function save() {
    setSaving(true);
    try {
      if (!isSuperAdmin) {
        writePersonalAppearance(user, {
          colors: draft.colors,
          darkColors: draft.darkColors,
          typography: draft.typography,
        });
        const next = clone(draft);
        update(next);
        savedRef.current = clone(next);
        toast.success('Suas cores e fontes foram salvas neste navegador para sua conta.');
        return;
      }
      const { data } = await api.put('/settings', draft);
      const next = { ...draft, ...data.settings, assets: draft.assets };
      update(next);
      savedRef.current = clone(next);
      toast.success('Configurações salvas para toda a aplicação.');
    } catch (error) {
      toast.error(settingsError(error, 'Não foi possível salvar as configurações.'), { id: 'settings-api-error' });
    } finally { setSaving(false); }
  }

  function useSystemAppearance() {
    if (!user || isSuperAdmin) return;
    clearPersonalAppearance(user);
    const next = {
      ...draft,
      colors: clone(globalSettings.colors),
      darkColors: clone(globalSettings.darkColors),
      typography: clone(globalSettings.typography),
    };
    update(next);
    savedRef.current = clone(next);
    toast.success('A aparência padrão do sistema foi restaurada para seu perfil.');
  }

  function discard() {
    const snapshot = clone(savedRef.current);
    setDraft(snapshot);
    setSettings(snapshot);
    const resolved = snapshot.theme === 'system' ? (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : snapshot.theme;
    setPlatformTheme(resolved);
  }

  async function reset() {
    if (!window.confirm('Restaurar todas as configurações visuais para os valores padrão?')) return;
    setSaving(true);
    try {
      const { data } = await api.post('/settings/reset');
      const next = { ...DEFAULT_APP_SETTINGS, ...data.settings };
      update(next);
      savedRef.current = clone(next);
      setPlatformTheme(next.theme === 'system' ? (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : next.theme);
      toast.success('Configurações padrão restauradas.');
    } catch (error) {
      toast.error(settingsError(error, 'Não foi possível restaurar as configurações.'), { id: 'settings-api-error' });
    } finally { setSaving(false); }
  }

  async function uploadAsset(kind, file) {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
      toast.error('Use uma imagem PNG, JPG, WEBP ou GIF.');
      return;
    }
    if (file.size > 3 * 1024 * 1024) { toast.error('A imagem deve ter no máximo 3 MB.'); return; }
    setUploading(kind);
    const form = new FormData();
    form.append('kind', kind);
    form.append('file', file);
    try {
      // Deixe o navegador incluir o boundary do multipart; não definir Content-Type manualmente.
      const { data } = await api.post('/settings/assets', form);
      const uploadedAsset = { ...data.settings.assets[kind], url: resolveAppAssetUrl(data.settings.assets[kind]?.url) };
      const next = { ...draft, assets: { ...draft.assets, [kind]: uploadedAsset } };
      const persisted = { ...savedRef.current, assets: { ...savedRef.current.assets, [kind]: uploadedAsset } };
      savedRef.current = persisted;
      update(next);
      toast.success('Imagem enviada e aplicada.');
    } catch (error) {
      toast.error(settingsError(error, 'Falha ao enviar a imagem.'), { id: 'settings-api-error' });
    } finally {
      setUploading('');
      if (fileInputs.current[kind]) fileInputs.current[kind].value = '';
    }
  }

  function reorderNavigation(path, direction) {
    const items = [...draft.navigation].sort((a, b) => a.order - b.order);
    const index = items.findIndex((item) => item.path === path);
    const target = index + direction;
    if (target < 0 || target >= items.length || navigationGroup(items[index].path) !== navigationGroup(items[target].path)) return;
    [items[index], items[target]] = [items[target], items[index]];
    const next = clone(draft);
    next.navigation = items.map((item, order) => ({ ...item, order }));
    update(next);
  }

  const ActiveIcon = active.icon;

  return (
    <div className="space-y-6 pb-24">
      <header>
        <div className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.15em] text-brand-700 dark:text-blue-300"><ShieldCheck size={14} /> {isSuperAdmin ? 'Super Admin · configurações globais' : 'Preferências pessoais'}</div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-white">{isSuperAdmin ? 'Configurações' : 'Cores e fontes'}</h1>
        <p className="mt-1.5 max-w-2xl text-sm text-slate-500 dark:text-slate-400">{isSuperAdmin ? 'Personalize a aparência e o menu da aplicação. As alterações são globais e somente o Super Admin pode editá-las.' : 'Ajuste cores e fontes para sua conta neste dispositivo. Suas escolhas não alteram a aparência dos outros usuários.'}</p>
      </header>

      <nav className="flex w-full gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm dark:border-slate-800 dark:bg-slate-900" aria-label="Subpáginas de configuração">
        {visibleSections.map((item) => {
          const Icon = item.icon;
          const selected = item.id === section;
          return <Link key={item.id} to={`/configuracoes/${item.id}`} aria-current={selected ? 'page' : undefined}
            style={selected ? { backgroundColor: 'rgb(var(--brand-600))', color: 'rgb(var(--brand-on-primary))' } : undefined}
            className={`inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition sm:px-4 ${selected ? 'shadow-sm' : 'text-slate-500 hover:bg-brand-50 hover:text-brand-700 dark:text-slate-400 dark:hover:bg-brand-900/30 dark:hover:text-brand-300'}`}>
            <Icon size={15} /><span>{item.label}</span>
          </Link>;
        })}
      </nav>

      <section className="w-full rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4 sm:px-7 dark:border-slate-800">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-brand-700 dark:bg-blue-500/10 dark:text-blue-300"><ActiveIcon size={18} /></div>
          <div className="min-w-0"><h3 className="text-sm font-bold text-slate-900 dark:text-white">{active.label}</h3><p className="mt-0.5 text-[11px] text-slate-500">{active.description}</p></div>
          <span className="ml-auto hidden items-center gap-1.5 text-[10px] font-medium text-emerald-700 sm:inline-flex dark:text-emerald-400"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Prévia ao vivo</span>
        </div>
        <div className="p-5 sm:p-7 xl:p-8">
          {section === 'geral' && <GeneralSection draft={draft} setRoot={setRoot} setValue={setValue} />}
          {section === 'aparencia' && <ColorsSection draft={draft} setValue={setValue} setGroups={setGroups} />}
          {section === 'tipografia' && <TypographySection draft={draft} setValue={setValue} setGroup={setGroup} />}
          {section === 'componentes' && <ComponentsSection draft={draft} setValue={setValue} />}
          {section === 'identidade' && <AssetsSection draft={draft} uploading={uploading} uploadAsset={uploadAsset} fileInputs={fileInputs} />}
          {section === 'navegacao' && <NavigationSection draft={draft} setRoot={setRoot} reorderNavigation={reorderNavigation} />}
        </div>
      </section>

      <div className="fixed bottom-0 left-0 right-0 z-20 border-t border-slate-200 bg-[var(--app-surface)] px-4 py-3 backdrop-blur-lg dark:border-slate-800 dark:bg-[var(--app-bg)] lg:left-[264px] sm:px-7">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3">
          <div className="hidden items-center gap-2 text-xs sm:flex">{dirty ? <><span className="h-2 w-2 rounded-full bg-amber-500" /><span className="font-semibold text-slate-600 dark:text-slate-300">Alterações não salvas</span></> : <><Check size={15} className="text-emerald-600" /><span className="text-slate-500">Configurações salvas</span></>}</div>
          <div className="ml-auto flex items-center gap-2">
            {isSuperAdmin
              ? <button onClick={reset} disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-xl px-3 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50 dark:hover:bg-slate-800 dark:hover:text-brand-300"><RotateCcw size={14} /><span className="hidden sm:inline">Restaurar padrão</span></button>
              : <button onClick={useSystemAppearance} disabled={saving || !dirty} className="inline-flex h-10 items-center gap-2 rounded-xl px-3 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50 dark:hover:bg-slate-800 dark:hover:text-brand-300"><RotateCcw size={14} /><span className="hidden sm:inline">Usar padrão do sistema</span></button>}
            {dirty && <button onClick={discard} disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"><X size={14} /> Descartar</button>}
            <button onClick={save} disabled={!dirty || saving} className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-600 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50">{saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} {isSuperAdmin ? 'Salvar alterações' : 'Salvar minhas preferências'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function GeneralSection({ draft, setRoot, setValue }) {
  return <div className="max-w-2xl space-y-6">
    <div className="grid gap-5 sm:grid-cols-2"><TextField label="Nome da aplicação" value={draft.branding.appName} maxLength={60} onChange={(value) => setValue('branding', 'appName', value)} /><TextField label="Órgão ou organização" value={draft.branding.organizationName} maxLength={100} onChange={(value) => setValue('branding', 'organizationName', value)} /></div>
    <div><SelectField label="Tema padrão da aplicação" value={draft.theme} onChange={(value) => setRoot('theme', value)} options={[['light', 'Claro'], ['dark', 'Escuro'], ['system', 'Seguir o dispositivo']]} /><p className="mt-2 text-[11px] leading-5 text-slate-500">Define o padrão inicial para quem não escolheu uma preferência pessoal. O usuário também pode alternar o tema pelo cabeçalho.</p></div>
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40"><div className="flex gap-3"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-brand-600 dark:text-blue-300" /><div><p className="text-xs font-bold text-slate-800 dark:text-slate-100">Acesso administrativo</p><p className="mt-1 text-[11px] leading-5 text-slate-500">Somente a conta Super Admin pode abrir esta área ou salvar configurações globais. As alterações são compartilhadas com toda a equipe.</p></div></div></div>
  </div>;
}

function ColorsSection({ draft, setValue, setGroups }) {
  const { theme, setPlatformTheme } = useTheme();
  const [mode, setMode] = useState(theme === 'dark' ? 'dark' : 'light');
  useEffect(() => setMode(theme === 'dark' ? 'dark' : 'light'), [theme]);
  const activeColors = mode === 'dark' ? draft.darkColors : draft.colors;
  const activeGroup = mode === 'dark' ? 'darkColors' : 'colors';
  const selectedPreset = THEME_PRESETS.find((preset) =>
    Object.entries(preset.colors).every(([key, value]) => draft.colors[key]?.toLowerCase() === value)
    && Object.entries(preset.darkColors).every(([key, value]) => draft.darkColors[key]?.toLowerCase() === value)
  );

  function chooseMode(nextMode) {
    setMode(nextMode);
    setPlatformTheme(nextMode);
  }

  return <div className="space-y-7">
    <div>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div><h4 className="text-sm font-bold text-slate-900 dark:text-white">Paletas completas</h4><p className="mt-1 text-xs text-slate-500">Cada opção inclui valores coordenados para o tema claro e o escuro.</p></div>
        <div className="inline-flex w-fit rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800" role="group" aria-label="Visualizar modo de cor">
          {[['light', 'Claro'], ['dark', 'Escuro']].map(([value, label]) => <button key={value} type="button" onClick={() => chooseMode(value)} aria-pressed={mode === value} className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${mode === value ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-slate-900' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-brand-300'}`}>{label}</button>)}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {THEME_PRESETS.map((preset) => {
          const light = preset.colors;
          const dark = preset.darkColors;
          return <button key={preset.id} type="button" aria-pressed={selectedPreset?.id === preset.id} onClick={() => setGroups({ colors: light, darkColors: dark })} className={`rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md ${selectedPreset?.id === preset.id ? 'border-brand-500 ring-2 ring-brand-500/15' : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'}`}>
            <div className="flex items-start justify-between gap-2"><div><p className="text-xs font-bold text-slate-900 dark:text-white">{preset.name}</p><p className="mt-1 text-[10px] text-slate-500">{preset.note}</p></div>{selectedPreset?.id === preset.id && <Check size={16} className="shrink-0 text-brand-600" />}</div>
            <PaletteSample label="Claro" palette={light} /><PaletteSample label="Escuro" palette={dark} />
          </button>;
        })}
      </div>
    </div>

    <div className="border-t border-slate-100 pt-6 dark:border-slate-800">
      <div className="mb-4"><h4 className="text-sm font-bold text-slate-900 dark:text-white">Ajustar tema {mode === 'dark' ? 'escuro' : 'claro'}</h4><p className="mt-1 text-xs text-slate-500">O modo selecionado também controla a prévia da aplicação. As alterações do outro modo ficam preservadas.</p></div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{Object.entries(colorLabels).map(([key, [label, note]]) => <ColorField key={`${activeGroup}-${key}`} label={label} note={note} value={activeColors[key]} onChange={(value) => setValue(activeGroup, key, value)} />)}</div>
    </div>
  </div>;
}

function PaletteSample({ label, palette }) {
  return <div className="mt-3 flex items-center gap-2"><span className="w-11 shrink-0 text-[9px] font-semibold uppercase tracking-wide text-slate-400">{label}</span><div className="flex h-5 flex-1 overflow-hidden rounded-md border border-black/5"><span className="flex-1" style={{ background: palette.primary }} /><span className="flex-1" style={{ background: palette.sidebar }} /><span className="flex-1" style={{ background: palette.background }} /><span className="flex-1" style={{ background: palette.surface }} /></div></div>;
}

function TypographySection({ draft, setValue, setGroup }) {
  const selectedPreset = FONT_PRESETS.find((preset) => preset.family === draft.typography.fontFamily && preset.scale === draft.typography.scale);
  return <div className="space-y-7">
    <div>
      <div className="mb-4"><h4 className="text-sm font-bold text-slate-900 dark:text-white">Combinações prontas</h4><p className="mt-1 text-xs text-slate-500">Selecione um perfil tipográfico ou personalize as opções abaixo.</p></div>
      <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">{FONT_PRESETS.map((preset) => <button key={preset.id} type="button" aria-pressed={selectedPreset?.id === preset.id} onClick={() => setGroup('typography', { fontFamily: preset.family, scale: preset.scale })} className={`rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md ${selectedPreset?.id === preset.id ? 'border-brand-500 bg-blue-50/50 ring-2 ring-brand-500/15 dark:bg-blue-950/20' : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'}`}>
        <div className="flex items-start justify-between gap-2"><div><p className="text-xs font-bold text-slate-900 dark:text-white">{preset.name}</p><p className="mt-1 text-[10px] text-slate-500">{preset.note}</p></div>{selectedPreset?.id === preset.id && <Check size={15} className="shrink-0 text-brand-600" />}</div>
        <p className="mt-4 truncate text-lg font-semibold text-slate-700 dark:text-slate-200" style={{ fontFamily: `${JSON.stringify(preset.family)}, sans-serif` }}>Tecnologia educacional</p>
        <p className="mt-1 text-[10px] text-slate-400">Aa Bb Cc · 0123456789</p>
      </button>)}</div>
    </div>
    <div className="grid max-w-3xl gap-5 border-t border-slate-100 pt-6 sm:grid-cols-2 dark:border-slate-800">
      <SelectField label="Família tipográfica" value={draft.typography.fontFamily} onChange={(value) => setValue('typography', 'fontFamily', value)} options={FONT_OPTIONS} />
      <SelectField label="Escala geral" value={draft.typography.scale} onChange={(value) => setValue('typography', 'scale', value)} options={[['compact', 'Compacta'], ['normal', 'Padrão'], ['large', 'Ampliada']]} />
    </div>
    <p className="text-[11px] leading-5 text-slate-500">Inter, Roboto, Open Sans, Lato, Montserrat, Nunito Sans e Source Sans 3 são carregadas quando houver conexão; Sistema, Arial e Georgia usam fontes locais.</p>
  </div>;
}

function ComponentsSection({ draft, setValue }) {
  return <div className="max-w-2xl space-y-6"><div className="grid gap-5 sm:grid-cols-2"><SelectField label="Formato dos botões" value={draft.components.buttonShape} onChange={(value) => setValue('components', 'buttonShape', value)} options={[['rounded', 'Arredondado'], ['pill', 'Pílula'], ['square', 'Mais reto']]} /><SelectField label="Estilo do botão principal" value={draft.components.buttonStyle} onChange={(value) => setValue('components', 'buttonStyle', value)} options={[['solid', 'Sólido'], ['soft', 'Suave'], ['outline', 'Contornado']]} /><SelectField label="Arredondamento dos cartões" value={draft.components.cardRadius} onChange={(value) => setValue('components', 'cardRadius', value)} options={[['small', 'Discreto'], ['medium', 'Médio'], ['large', 'Amplo']]} /></div><div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 dark:border-slate-800 dark:bg-slate-800/40"><p className="mb-4 text-[10px] font-bold uppercase tracking-wider text-slate-400">Prévia dos componentes</p><div className="flex flex-wrap items-center gap-3"><button className="btn-primary">Ação principal</button><button className="btn-secondary">Ação secundária</button></div><div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900"><p className="text-xs font-bold text-slate-800 dark:text-slate-100">Cartão de exemplo</p><p className="mt-1 text-[11px] text-slate-500">Os estilos selecionados aparecem aqui em tempo real.</p></div></div></div>;
}

function AssetsSection({ draft, uploading, uploadAsset, fileInputs }) {
  return <div className="space-y-4">{Object.entries(assetLabels).map(([kind, meta]) => {
    const asset = draft.assets?.[kind];
    const pending = uploading === kind;
    return <div key={kind} className="flex flex-col gap-4 rounded-2xl border border-slate-200 p-4 sm:flex-row sm:items-center dark:border-slate-800"><div className="grid h-20 w-28 shrink-0 place-items-center overflow-hidden rounded-xl border border-dashed border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/60">{asset?.url ? <img src={asset.url} alt={meta.title} className="h-full w-full object-contain p-2" /> : <ImagePlus size={24} className="text-slate-400" />}</div><div className="min-w-0 flex-1"><p className="text-sm font-bold text-slate-800 dark:text-slate-100">{meta.title}</p><p className="mt-1 text-xs text-slate-500">{meta.note}</p><p className="mt-1 text-[10px] text-slate-400">{meta.recommended}</p>{asset?.url && <p className="mt-1 truncate text-[10px] text-emerald-700 dark:text-emerald-400">Imagem personalizada aplicada</p>}</div><div className="flex shrink-0 items-center gap-2"><input ref={(element) => { fileInputs.current[kind] = element; }} type="file" accept={meta.accept} className="hidden" onChange={(event) => uploadAsset(kind, event.target.files?.[0])} /><button type="button" onClick={() => fileInputs.current[kind]?.click()} disabled={pending} className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">{pending ? <Loader2 size={14} className="animate-spin" /> : <UploadCloud size={14} />} {asset?.url ? 'Substituir' : 'Enviar imagem'}</button></div></div>;
  })}<p className="flex items-start gap-2 pt-1 text-[10px] leading-5 text-slate-500"><CircleHelp size={13} className="mt-0.5 shrink-0" />Arquivos PNG, JPG, WEBP ou GIF, até 3 MB. O upload da imagem é aplicado imediatamente; as outras opções da página ainda precisam ser salvas.</p></div>;
}

function NavigationSection({ draft, setRoot, reorderNavigation }) {
  const items = [...draft.navigation].sort((a, b) => a.order - b.order);
  return <div><p className="mb-4 max-w-2xl text-xs leading-5 text-slate-500">Ative ou oculte itens e ajuste seus nomes e ordem. O sistema ainda respeita as permissões próprias de cada perfil; esta configuração não concede acessos adicionais.</p><div className="space-y-4">{items.map((item, index) => {
    const group = navigationGroup(item.path);
    const samePrevious = index > 0 && navigationGroup(items[index - 1].path) === group;
    const sameNext = index < items.length - 1 && navigationGroup(items[index + 1].path) === group;
    return <div key={item.path}>{!samePrevious && <p className="mb-2 mt-3 text-[10px] font-bold uppercase tracking-[.13em] text-slate-400">{group}</p>}<div className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800"><label className="flex min-w-0 flex-1 items-center gap-3"><input type="checkbox" checked={item.enabled} onChange={(event) => setRoot('navigation', items.map((entry) => entry.path === item.path ? { ...entry, enabled: event.target.checked } : entry))} className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500/30" /><span className="w-32 shrink-0 truncate text-[10px] font-semibold text-slate-400">{item.path === '/' ? '/painel' : item.path}</span><input aria-label={`Nome no menu para ${item.path}`} value={item.label} maxLength={50} onChange={(event) => setRoot('navigation', items.map((entry) => entry.path === item.path ? { ...entry, label: event.target.value } : entry))} className="input h-9 min-w-0 flex-1 py-1.5 text-xs" /></label><button aria-label="Mover para cima" onClick={() => reorderNavigation(item.path, -1)} disabled={!samePrevious} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"><ArrowUp size={15} /></button><button aria-label="Mover para baixo" onClick={() => reorderNavigation(item.path, 1)} disabled={!sameNext} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"><ArrowDown size={15} /></button></div></div>;
  })}</div><p className="mt-4 text-[10px] text-slate-400">A ordem pode ser ajustada dentro de cada seção. Suas preferências pessoais ficam disponíveis para você; as configurações globais são exclusivas do Super Admin.</p></div>;
}

function TextField({ label, value, maxLength, onChange }) {
  return <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">{label}</span><input className="input h-11" value={value || ''} maxLength={maxLength} onChange={(event) => onChange(event.target.value)} /></label>;
}
function SelectField({ label, value, options, onChange }) {
  return <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">{label}</span><select className="input h-11" value={value} onChange={(event) => onChange(event.target.value)}>{options.map(([option, text]) => <option key={option} value={option}>{text}</option>)}</select></label>;
}
function ColorField({ label, note, value, onChange }) {
  const [hex, setHex] = useState(value);
  useEffect(() => setHex(value), [value]);
  function updateHex(next) {
    setHex(next);
    if (/^#[0-9a-f]{6}$/i.test(next)) onChange(next);
  }
  return <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800"><div className="flex items-center gap-3"><input type="color" aria-label={label} value={value} onChange={(event) => { setHex(event.target.value); onChange(event.target.value); }} className="h-10 w-12 cursor-pointer rounded-lg border-0 bg-transparent p-0" /><div className="min-w-0 flex-1"><p className="text-xs font-bold text-slate-800 dark:text-slate-100">{label}</p><p className="mt-0.5 text-[10px] text-slate-500">{note}</p></div><input aria-label={`Código hexadecimal ${label}`} value={hex} maxLength={7} onChange={(event) => updateHex(event.target.value)} onBlur={() => { if (!/^#[0-9a-f]{6}$/i.test(hex)) setHex(value); }} className="w-[82px] rounded-md border border-slate-200 bg-slate-50 px-2 py-1.5 font-mono text-[10px] font-bold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300" /></div></div>;
}
