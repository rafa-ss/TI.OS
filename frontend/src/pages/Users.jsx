import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Search, ShieldCheck, Save, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';
import { TableSkeleton } from '../components/Loading';
import Pagination from '../components/Pagination';
import Modal from '../components/Modal';
import PasswordInput from '../components/PasswordInput';
import { ROLE_LABEL } from '../utils/format';
import { useAuth } from '../context/AuthContext';

const ROLES = ['atendente', 'tecnico', 'admin'];
const ROLE_ORDER = ['atendente', 'tecnico', 'admin', 'superadmin'];
const MODULE_LABEL = {
  dashboard: 'Painel principal', orders: 'Ordens de serviço', schools: 'Escolas', equipment: 'Equipamentos',
  stock: 'Estoque', laboratories: 'Laboratórios', kits: 'Kits', reports: 'Relatórios', internet: 'Conectividade',
  chat: 'Central de mensagens', support: 'Atendimento GestorWeb', users: 'Usuários', settings: 'Configurações',
  staffReports: 'Relatórios da equipe', notifications: 'Notificações', profile: 'Perfil pessoal', staff: 'Lista da equipe',
};
const ACTION_LABEL = { access: 'Acessar / consultar', create: 'Criar', update: 'Alterar', delete: 'Excluir', manage: 'Administrar', start: 'Iniciar atendimento', inventory: 'Editar inventário', enrollment: 'Gerenciar matrículas' };
const ROOT_EMAIL = 'rafasantos.tec@gmail.com';
const isRoot = (user) => user?.email?.toLowerCase() === ROOT_EMAIL || user?.role === 'superadmin';

export default function Users() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ q: '', role: '', page: 1, limit: 10 });
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [permissions, setPermissions] = useState(null);
  const [permissionLoading, setPermissionLoading] = useState(false);
  const [savingPermissions, setSavingPermissions] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== ''));
      const { data } = await api.get('/users', { params });
      setItems(data.items); setPagination(data.pagination);
    } catch (err) { toast.error(err.response?.data?.message || 'Não foi possível carregar usuários'); }
    finally { setLoading(false); }
  }, [filters]);

  const loadPermissions = useCallback(async () => {
    if (!isRoot(user)) return;
    setPermissionLoading(true);
    try {
      const { data } = await api.get('/users/roles/permissions');
      setPermissions(data);
    } catch (err) { toast.error(err.response?.data?.message || 'Não foi possível carregar permissões'); }
    finally { setPermissionLoading(false); }
  }, [user]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadPermissions(); }, [loadPermissions]);

  async function remove(id) {
    if (!confirm('Remover usuário?')) return;
    try { await api.delete(`/users/${id}`); toast.success('Usuário removido'); load(); }
    catch (err) { toast.error(err.response?.data?.message || 'Não foi possível remover'); }
  }

  function setPermission(role, module, action, value) {
    setPermissions((current) => ({ ...current, permissions: {
      ...current.permissions,
      [role]: { ...current.permissions[role], [module]: { ...current.permissions[role]?.[module], [action]: value } },
    } }));
  }

  async function savePermissions() {
    setSavingPermissions(true);
    try {
      const { data } = await api.put('/users/roles/permissions', { permissions: permissions.permissions });
      setPermissions((current) => ({ ...current, permissions: data.permissions }));
      toast.success('Permissões dos perfis atualizadas no servidor.');
    } catch (err) { toast.error(err.response?.data?.message || 'Não foi possível salvar permissões'); }
    finally { setSavingPermissions(false); }
  }

  const profileNames = { atendente: 'Atendente', tecnico: 'Técnico', admin: 'Administrador', superadmin: 'Super Admin' };
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Usuários e perfis</h1>
          <p className="text-sm text-slate-500">Hierarquia: Atendente → Técnico → Administrador → Super Admin.</p>
        </div>
        <button onClick={() => { setEditing(null); setOpen(true); }} className="btn-primary"><Plus size={16}/> Novo usuário</button>
      </div>

      {isRoot(user) && <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
          <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"><ShieldCheck size={19}/></span><div><h2 className="font-bold">Permissões por perfil</h2><p className="text-xs text-slate-500">Defina acesso e ações por módulo. As permissões também são verificadas pela API.</p></div></div>
          <button onClick={savePermissions} disabled={!permissions || savingPermissions} className="btn-primary"><Save size={15}/>{savingPermissions ? 'Salvando…' : 'Salvar permissões'}</button>
        </div>
        {permissionLoading || !permissions ? <div className="p-6 text-sm text-slate-500">Carregando matriz de permissões…</div> : <>
          <div className="overflow-x-auto">
            <table className="table-modern min-w-[850px]">
              <thead><tr><th>Módulo / ação</th>{ROLE_ORDER.map((role) => <th key={role} className="text-center">{profileNames[role]}</th>)}</tr></thead>
              <tbody>{permissions.modules.map((module) => <tr key={module}>
                <td className="font-semibold">{MODULE_LABEL[module] || module}</td>
                {ROLE_ORDER.map((role) => <td key={role} className="text-center">
                  {role === 'superadmin' ? <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">Sempre permitido</span> : <div className="flex flex-wrap justify-center gap-x-3 gap-y-1">{permissions.actions.map((action) => <label key={action} className="inline-flex items-center gap-1 text-[10px] text-slate-600 dark:text-slate-300" title={`${MODULE_LABEL[module]} — ${ACTION_LABEL[action]}`}><input type="checkbox" checked={permissions.permissions?.[role]?.[module]?.[action] === true} onChange={(event) => setPermission(role, module, action, event.target.checked)} className="h-3.5 w-3.5 rounded border-slate-300 text-brand-600 focus:ring-brand-500/30"/><span>{ACTION_LABEL[action]}</span></label>)}</div>}
                </td>)}
              </tr>)}</tbody>
            </table>
          </div>
          <p className="border-t border-slate-200 px-4 py-3 text-xs text-slate-500 dark:border-slate-800">A conta <strong>{ROOT_EMAIL}</strong> é o único Super Admin e não pode ser atribuída a outro usuário. Mudanças de permissão valem imediatamente no backend.</p>
        </>}
      </section>}

      <div className="card p-4 grid md:grid-cols-3 gap-3">
        <div className="md:col-span-2 relative"><Search size={16} className="absolute left-3 top-2.5 text-slate-400"/><input className="input pl-9" placeholder="Nome ou e-mail" value={filters.q} onChange={e => setFilters(f => ({ ...f, q: e.target.value, page: 1 }))}/></div>
        <select className="input" value={filters.role} onChange={e => setFilters(f => ({ ...f, role: e.target.value, page: 1 }))}><option value="">Todos os perfis</option>{ROLE_ORDER.map(r => <option key={r} value={r}>{profileNames[r]}</option>)}</select>
      </div>

      <div className="card overflow-hidden">
        {loading ? <TableSkeleton/> : <div className="overflow-x-auto"><table className="table-modern"><thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Status</th><th></th></tr></thead><tbody>
          {items.map((entry) => <tr key={entry._id}><td className="font-medium">{entry.name}</td><td>{entry.email}</td><td>{ROLE_LABEL[entry.role] || profileNames[entry.role] || entry.role}</td><td>{entry.active ? <span className="badge bg-emerald-100 text-emerald-700">Ativo</span> : <span className="badge bg-slate-200 text-slate-600">Inativo</span>}</td><td className="flex justify-end gap-1"><button onClick={() => { setEditing(entry); setOpen(true); }} className="btn-ghost p-1.5" title="Editar"><Pencil size={16}/></button>{entry.email?.toLowerCase() !== ROOT_EMAIL && <button onClick={() => remove(entry._id)} className="btn-ghost p-1.5 text-rose-500" title="Remover"><Trash2 size={16}/></button>}</td></tr>)}
        </tbody></table></div>}
        <Pagination page={pagination.page} totalPages={pagination.totalPages} onChange={page => setFilters(f => ({ ...f, page }))}/>
      </div>
      <UserForm open={open} onClose={() => setOpen(false)} user={editing} onSaved={() => { setOpen(false); load(); }}/>
    </div>
  );
}

function UserForm({ open, onClose, user, onSaved }) {
  const rootAccount = user?.email?.toLowerCase() === ROOT_EMAIL;
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'atendente', active: true, phone: '' });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    setForm(user ? { name: user.name, email: user.email, role: user.role === 'superadmin' ? 'admin' : user.role, active: user.active, phone: user.phone || '', password: '' } : { name: '', email: '', password: '', role: 'atendente', active: true, phone: '' });
  }, [open, user]);

  async function submit(event) {
    event.preventDefault(); setSaving(true);
    try {
      const payload = { ...form };
      if (user && !payload.password) delete payload.password;
      if (rootAccount) { delete payload.email; delete payload.role; }
      if (user) await api.put(`/users/${user._id}`, payload);
      else await api.post('/users', payload);
      toast.success('Usuário salvo'); onSaved?.();
    } catch (err) { toast.error(err.response?.data?.message || 'Não foi possível salvar'); }
    finally { setSaving(false); }
  }

  return <Modal open={open} onClose={onClose} title={user ? 'Editar usuário' : 'Novo usuário'} footer={<><button onClick={onClose} className="btn-secondary">Cancelar</button><button onClick={submit} disabled={saving} className="btn-primary">{saving ? <Loader2 size={15} className="animate-spin"/> : null}Salvar</button></>}>
    <form onSubmit={submit} className="grid md:grid-cols-2 gap-3">
      <div><label className="label">Nome *</label><input required className="input" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}/></div>
      <div><label className="label">E-mail *</label><input type="email" required disabled={rootAccount} className="input disabled:opacity-60" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })}/></div>
      <div><label className="label">{user ? 'Nova senha (opcional)' : 'Senha *'}</label><PasswordInput required={!user} minLength={6} className="input" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })}/></div>
      <div><label className="label">Perfil *</label>{rootAccount ? <input disabled className="input" value="Super Admin"/> : <select className="input" value={form.role} onChange={e => setForm({ ...form, role: e.target.value })}>{ROLES.map(role => <option key={role} value={role}>{ROLE_LABEL[role]}</option>)}</select>}{rootAccount && <p className="mt-1 text-[11px] text-blue-700">Perfil exclusivo desta conta.</p>}</div>
      <div><label className="label">Telefone</label><input className="input" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })}/></div>
      <div className="mt-7 flex items-center gap-2"><input id="active" type="checkbox" disabled={rootAccount} checked={form.active} onChange={e => setForm({ ...form, active: e.target.checked })}/><label htmlFor="active" className="text-sm">Ativo</label></div>
    </form>
  </Modal>;
}
