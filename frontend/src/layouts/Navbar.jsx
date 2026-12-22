import { Menu, Moon, Sun, LogOut, User, ChevronDown } from 'lucide-react';
import { useState, useRef, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import NotificationsDropdown from '../components/NotificationsDropdown';
import Avatar from '../components/Avatar';
import { ROLE_LABEL } from '../utils/format';
import { useAppSettings } from '../context/AppSettingsContext';

const PAGE_TITLES = [
  ['/', 'Painel principal'], ['/ordens', 'Ordens de serviço'], ['/laboratorios', 'Laboratórios'],
  ['/equipamentos', 'Equipamentos'], ['/relatorios', 'Relatórios'], ['/escolas', 'Escolas'],
  ['/internet', 'Conectividade escolar'], ['/chat', 'Central de mensagens'], ['/usuarios', 'Usuários'], ['/configuracoes', 'Configurações'],
  ['/perfil', 'Meu perfil'],
];

export default function Navbar({ onMenu }) {
  const { theme, toggle } = useTheme();
  const { user, logout } = useAuth();
  const { settings } = useAppSettings();
  const navigate = useNavigate();
  const location = useLocation();
  const [menu, setMenu] = useState(false);
  const ref = useRef(null);
  const pageTitle = PAGE_TITLES.find(([path]) => path === '/' ? location.pathname === '/' : location.pathname.startsWith(path))?.[1] || 'CTEC';

  useEffect(() => {
    function onClick(event) { if (ref.current && !ref.current.contains(event.target)) setMenu(false); }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  return (
    <header className="sticky top-0 z-20 h-[68px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800">
      <div className="h-full px-4 sm:px-6 xl:px-9 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button aria-label="Abrir menu" className="lg:hidden p-2 -ml-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800" onClick={onMenu}>
            <Menu size={21} />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[10px] uppercase tracking-[.16em] text-slate-400 font-bold">
              <span className="hidden sm:inline">{settings.branding?.appName || 'CTEC · T.I.'}</span><span className="hidden sm:inline text-slate-300">/</span><span>{settings.branding?.organizationName || 'SEMEC ABAETETUBA'}</span>
            </div>
            <h1 className="text-base sm:text-[17px] font-bold text-slate-900 dark:text-white leading-tight mt-0.5 truncate">{pageTitle}</h1>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <NotificationsDropdown />
          <button aria-label={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'} onClick={toggle}
            className="w-10 h-10 grid place-items-center rounded-xl text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition">
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>

          <div className="relative ml-1 pl-2 border-l border-slate-200 dark:border-slate-700" ref={ref}>
            <button aria-expanded={menu} onClick={() => setMenu((open) => !open)}
              className="flex items-center gap-2.5 pl-1 pr-1.5 py-1 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition">
              <Avatar src={user?.avatarUrl} name={user?.name} role={user?.role} size={36} />
              <div className="hidden sm:block text-left max-w-[150px]">
                <p className="text-[12px] font-semibold text-slate-800 dark:text-slate-100 leading-tight truncate">{user?.name}</p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">{ROLE_LABEL[user?.role]}</p>
              </div>
              <ChevronDown size={15} className="hidden sm:block text-slate-400" />
            </button>
            {menu && (
              <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl shadow-slate-900/10 z-30 overflow-hidden">
                <div className="px-4 py-4 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 flex items-center gap-3">
                  <Avatar src={user?.avatarUrl} name={user?.name} role={user?.role} size={42} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">{user?.name}</p>
                    <p className="text-xs text-slate-500 truncate mt-0.5">{user?.email}</p>
                  </div>
                </div>
                <button onClick={() => { setMenu(false); navigate('/perfil'); }} className="w-full flex items-center gap-3 px-4 py-3 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800">
                  <User size={16} className="text-slate-400" /> Meu perfil
                </button>
                <button onClick={logout} className="w-full flex items-center gap-3 px-4 py-3 text-sm text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/20 border-t border-slate-100 dark:border-slate-800">
                  <LogOut size={16} /> Sair do sistema
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
