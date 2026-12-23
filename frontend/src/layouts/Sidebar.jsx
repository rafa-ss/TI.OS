import { Link, NavLink } from 'react-router-dom';
import {
  LayoutDashboard, ClipboardList, MonitorSmartphone, Package, School, Users,
  BarChart3, MessageCircle, Wifi, X, ChevronRight, SlidersHorizontal, LogIn, LogOut, Headset,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useAppSettings } from '../context/AppSettingsContext';
import { ROLE_LABEL } from '../utils/format';

const groups = [
  {
    label: 'VISÃO GERAL',
    items: [
      { to: '/', label: 'Painel principal', icon: LayoutDashboard, roles: ['admin', 'tecnico', 'atendente'] },
    ],
  },
  {
    label: 'OPERAÇÃO',
    items: [
      { to: '/ordens', label: 'Ordens de serviço', icon: ClipboardList, roles: ['admin', 'tecnico', 'atendente'] },
      { to: '/laboratorios', label: 'Laboratórios', icon: MonitorSmartphone, roles: ['admin', 'tecnico'] },
      { to: '/equipamentos', label: 'Equipamentos', icon: Package, roles: ['admin', 'tecnico'] },
      { to: '/relatorios', label: 'Relatórios', icon: BarChart3, roles: ['admin', 'tecnico'] },
      { to: '/atendimento-gestorweb', label: 'Atendimento GestorWeb', icon: Headset, roles: ['admin', 'tecnico', 'atendente'] },
    ],
  },
  {
    label: 'REDE ESCOLAR',
    items: [
      { to: '/escolas', label: 'Escolas', icon: School, roles: ['admin', 'tecnico', 'atendente'] },
      { to: '/internet', label: 'Conectividade', icon: Wifi, roles: ['admin', 'tecnico', 'atendente'] },
      { to: '/chat', label: 'Central de mensagens', icon: MessageCircle, roles: ['admin', 'tecnico', 'atendente'] },
    ],
  },
  {
    label: 'ADMINISTRAÇÃO',
    items: [
      { to: '/usuarios', label: 'Usuários', icon: Users, roles: ['admin'] },
      { to: '/configuracoes', label: 'Personalização', icon: SlidersHorizontal, roles: ['admin', 'tecnico', 'atendente'], fixed: true },
    ],
  },
];

export default function Sidebar({ open, onClose }) {
  const { user, logout, hasPermission } = useAuth();
  const { settings } = useAppSettings();
  const isSuperAdmin = user?.role === 'superadmin' || user?.email?.toLowerCase() === 'rafasantos.tec@gmail.com';
  const permissionModules = { '/': 'dashboard', '/ordens': 'orders', '/laboratorios': 'laboratories', '/equipamentos': 'equipment', '/relatorios': 'reports', '/atendimento-gestorweb': 'support', '/escolas': 'schools', '/internet': 'internet', '/chat': 'chat', '/usuarios': 'users', '/configuracoes': 'settings' };
  const visibleGroups = groups
    .map((group) => ({ ...group, label: group.label === 'ADMINISTRAÇÃO' && !isSuperAdmin ? 'PREFERÊNCIAS' : group.label, items: group.items
      .filter((item) => hasPermission(permissionModules[item.to] || 'dashboard', 'access'))
      .map((item) => {
        if (item.fixed) return { ...item, label: isSuperAdmin ? 'Configurações' : 'Personalização', order: 1000 };
        const preference = settings.navigation?.find((entry) => entry.path === item.to);
        return { ...item, label: preference?.label || item.label, enabled: preference?.enabled !== false, order: preference?.order ?? 0 };
      })
      .filter((item) => item.enabled !== false)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)) }))
    .filter((group) => group.items.length > 0);

  return (
    <>
      {open && <button aria-label="Fechar menu" className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px] z-30 lg:hidden" onClick={onClose} />}
      <aside className={`fixed lg:sticky lg:top-0 z-40 left-0 h-screen w-[280px] lg:w-[252px] shrink-0
        app-sidebar bg-[var(--sidebar-bg)] text-white border-r border-white/[0.07] flex flex-col
        transition-transform duration-300 ease-out ${open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        shadow-2xl shadow-slate-950/20 lg:shadow-none overflow-y-auto`}>
        <div className="h-[72px] px-5 flex items-center gap-3 border-b border-white/[0.08] shrink-0">
          <div className="w-11 h-11 rounded-xl overflow-hidden bg-white p-1 shadow-lg shadow-blue-950/30 shrink-0">
            <img src={settings.assets?.logo?.url || '/navb2.png'} alt={settings.branding?.appName || 'CTEC'} fetchPriority="high" decoding="async" onError={(event) => { if (!event.currentTarget.dataset.fallback) { event.currentTarget.dataset.fallback = 'true'; event.currentTarget.src = '/navb2.png'; } }} className="w-full h-full object-contain" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-bold tracking-wide leading-5 truncate">{settings.branding?.appName || 'CTEC · T.I.'}</p>
            <p className="text-[11px] text-slate-400 mt-0.5 truncate">{settings.branding?.organizationName || 'SEMEC Abaetetuba'}</p>
          </div>
          <button aria-label="Fechar menu" className="lg:hidden p-2 rounded-lg text-slate-400 hover:text-brand-700 hover:bg-white/10" onClick={onClose}>
            <X size={19} />
          </button>
        </div>

        <nav className="flex-1 px-4 py-6 space-y-7" aria-label="Navegação principal">
          {visibleGroups.map((group) => (
            <div key={group.label}>
              <p className="px-3 mb-2 text-[10px] font-bold tracking-[.16em] text-slate-500">{group.label}</p>
              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      onClick={onClose}
                      className={({ isActive }) => `group flex items-center gap-3 px-3 h-11 rounded-xl text-[13px] font-medium transition-all duration-150
                        ${isActive
                          ? 'bg-brand-600 text-white shadow-lg shadow-blue-950/35'
                          : 'text-slate-300 hover:text-brand-700 hover:bg-white/[0.07]'}`}
                      style={({ isActive }) => isActive ? { backgroundColor: 'rgb(var(--brand-600))' } : undefined}
                    >
                      {({ isActive }) => <>
                        <Icon size={18} strokeWidth={isActive ? 2.2 : 1.8} className={isActive ? 'text-white' : 'text-slate-400 group-hover:text-brand-600'} />
                        <span className="flex-1">{item.label}</span>
                        {isActive && <ChevronRight size={15} className="text-blue-200" />}
                      </>}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="mt-auto border-t border-white/[0.08] p-4">
          {user ? <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-[var(--app-border)] bg-[var(--app-soft-surface)] px-3 py-3">
            <Link to="/perfil" onClick={onClose} aria-label="Editar meu perfil" title="Editar meu perfil" className="group/profile min-w-0 flex-1 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50">
              <p className="truncate text-xs font-semibold transition group-hover/profile:text-brand-700 group-hover/profile:underline dark:group-hover/profile:text-brand-300">{user.name}</p>
              <p className="mt-0.5 truncate text-[10px] text-slate-400 transition group-hover/profile:text-brand-700 dark:group-hover/profile:text-brand-300">{ROLE_LABEL[user.role] || 'Membro da equipe'}</p>
            </Link>
            <button type="button" onClick={logout} aria-label="Sair da conta" title="Sair da conta" className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-[11px] font-semibold text-slate-300 transition hover:bg-rose-500/10 hover:text-rose-300">
              <LogOut size={15} /> Sair
            </button>
          </div> : <Link to="/login" onClick={onClose} className="flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-white/[0.07]">
            <LogIn size={16} /> Entrar
          </Link>}
        </div>
      </aside>
    </>
  );
}
