import { useState, useEffect } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { Lock, Mail, Loader2, Eye, EyeOff, ShieldCheck, MonitorCog, ClipboardList, Wifi } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useAppSettings } from '../context/AppSettingsContext';
import { useTheme } from '../context/ThemeContext';

const REMEMBER_KEY = 'os_remember_email';

export default function Login() {
  const { user, login } = useAuth();
  const { settings } = useAppSettings();
  const { theme } = useTheme();
  const palette = theme === 'dark' ? settings.darkColors : settings.colors;
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [remember, setRemember] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    const savedEmail = localStorage.getItem(REMEMBER_KEY);
    if (savedEmail) { setEmail(savedEmail); setRemember(true); }
  }, []);

  if (user) return <Navigate to="/" replace />;

  async function onSubmit(event) {
    event.preventDefault();
    setLoading(true);
    try {
      await login(email, password);
      if (remember) localStorage.setItem(REMEMBER_KEY, email);
      else localStorage.removeItem(REMEMBER_KEY);
      toast.success('Bem-vindo(a)!');
      navigate('/');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Falha no login', { duration: 4500 });
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen lg:grid lg:grid-cols-[minmax(400px,.92fr)_1.08fr]" style={{ backgroundColor: palette.background }}>
      <section className="relative hidden min-h-screen overflow-hidden bg-[var(--sidebar-bg)] px-12 py-10 text-[var(--app-text)] lg:flex lg:flex-col xl:px-16">
        {settings.assets?.loginImage?.url && <div className="absolute inset-0 bg-cover bg-center opacity-[.16]" style={{ backgroundImage: `url(${JSON.stringify(settings.assets.loginImage.url)})` }} />}
        <div className="absolute inset-0 opacity-[.11]" style={{ backgroundImage: 'linear-gradient(rgb(var(--brand-400) / .28) 1px, transparent 1px), linear-gradient(90deg, rgb(var(--brand-400) / .28) 1px, transparent 1px)', backgroundSize: '54px 54px' }} />
        <div className="absolute -right-28 top-[18%] h-96 w-96 rounded-full bg-blue-600/20 blur-[110px]" />
        <div className="absolute -left-24 bottom-[-8%] h-80 w-80 rounded-full bg-blue-400/10 blur-[100px]" />
        <div className="relative z-10 flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center overflow-hidden rounded-xl bg-white p-1.5 shadow-lg shadow-slate-900/20"><img src={settings.assets?.logo?.url || '/navb2.png'} alt={settings.branding?.appName || 'CTEC'} className="h-full w-full object-contain" /></div>
          <div><p className="text-[15px] font-bold tracking-wide">{settings.branding?.appName || 'CTEC · T.I.'}</p><p className="mt-0.5 text-[11px] text-slate-400">{settings.branding?.organizationName || 'SEMEC Abaetetuba'}</p></div>
        </div>

        <div className="relative z-10 my-auto max-w-xl py-16">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-blue-300/15 bg-blue-300/[.07] px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[.14em] text-brand-700 dark:text-brand-300"><ShieldCheck size={14} /> Plataforma institucional</div>
          <h1 className="text-4xl font-bold leading-[1.12] tracking-tight xl:text-[48px]">Tecnologia que mantém a rede escolar em movimento.</h1>
          <p className="mt-5 max-w-lg text-[15px] leading-7 text-slate-300">Um espaço centralizado para acompanhar solicitações, equipamentos e a infraestrutura das unidades escolares.</p>
          <div className="mt-10 grid max-w-lg grid-cols-3 gap-3">
            <Feature icon={ClipboardList} label="Ordens de serviço" />
            <Feature icon={MonitorCog} label="Equipamentos" />
            <Feature icon={Wifi} label="Conectividade" />
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-slate-200 pt-5 text-[11px] text-slate-500 dark:border-slate-800">
          <span>Coordenação de Tecnologia Educacional</span><span>Acesso seguro</span>
        </div>
      </section>

      <section className="flex min-h-screen flex-col px-5 py-6 sm:px-10 lg:px-12 xl:px-20">
        <div className="flex items-center gap-2.5 lg:hidden">
          <div className="grid h-10 w-10 place-items-center overflow-hidden rounded-xl bg-white p-1 shadow-sm ring-1 ring-slate-200"><img src={settings.assets?.logo?.url || '/navb2.png'} alt={settings.branding?.appName || 'CTEC'} className="h-full w-full object-contain" /></div>
          <div><p className="text-sm font-bold text-slate-900 dark:text-white">{settings.branding?.appName || 'CTEC · T.I.'}</p><p className="text-[10px] text-slate-500">{settings.branding?.organizationName || 'SEMEC Abaetetuba'}</p></div>
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          <form onSubmit={onSubmit} autoComplete="off" className="w-full max-w-[420px]">
            <div className="mb-8 hidden h-[72px] w-[72px] items-center justify-center rounded-2xl bg-blue-50 text-brand-700 dark:bg-blue-500/10 dark:text-blue-300 lg:flex"><ShieldCheck size={32} strokeWidth={1.7} /></div>
            <p className="text-[11px] font-bold uppercase tracking-[.16em] text-brand-700 dark:text-blue-300">Acesso da equipe</p>
            <h2 className="mt-2 text-[30px] font-bold tracking-tight text-slate-950 dark:text-white">Entre na sua conta</h2>
            <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">Use suas credenciais institucionais para acessar o sistema de suporte.</p>

            <div className="mt-8 space-y-5">
              <div>
                <label htmlFor="login-email" className="mb-2 block text-xs font-semibold text-slate-700 dark:text-slate-300">E-mail</label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
                  <input id="login-email" type="email" required autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} className="input h-12 rounded-xl pl-11" placeholder="nome@instituicao.gov.br" />
                </div>
              </div>
              <div>
                <label htmlFor="login-password" className="mb-2 block text-xs font-semibold text-slate-700 dark:text-slate-300">Senha</label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
                  <input id="login-password" type={showPassword ? 'text' : 'password'} required autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="input h-12 rounded-xl pl-11 pr-12" placeholder="Digite sua senha" />
                  <button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'} className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200">
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>
            </div>

            <label className="mt-5 flex cursor-pointer select-none items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
              <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500/40" />
              Lembrar meu e-mail neste computador
            </label>

            <button type="submit" disabled={loading} className="btn-primary mt-7 h-12 w-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600">
              {loading ? <><Loader2 className="animate-spin" size={18} /> Validando acesso...</> : 'Entrar no sistema'}
            </button>

            <div className="mt-6 flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-[11px] leading-5 text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              <ShieldCheck size={15} className="mt-0.5 shrink-0 text-brand-600" /><span>Ambiente restrito a profissionais autorizados da equipe de Tecnologia da SEMEC.</span>
            </div>
          </form>
        </div>

        <footer className="flex items-center justify-between border-t border-slate-100 py-4 text-[10px] text-slate-400 dark:border-slate-800">
          <span>{settings.branding?.organizationName || 'SEMEC Abaetetuba'}</span><span>© {new Date().getFullYear()}</span>
        </footer>
      </section>
    </main>
  );
}

function Feature({ icon: Icon, label }) {
  return <div className="min-h-[86px] rounded-xl border border-slate-200 bg-[var(--app-surface)] p-3.5 dark:border-slate-700"><Icon size={17} className="text-brand-600 dark:text-brand-300" /><p className="mt-3 text-[10px] font-medium leading-4 text-slate-700 dark:text-slate-300">{label}</p></div>;
}
