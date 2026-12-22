import { useEffect, useState, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Plus, Search, Filter, FileDown, FileText, Archive, AlertCircle, ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import EmptyState from '../components/EmptyState';
import { STATUS_LABEL } from '../utils/format';
import OrderFormModal from './OrderFormModal';
import MigrateOrderModal from './MigrateOrderModal';

const STATUS_OPTIONS = [
  { v: '', l: 'Todos status' },
  { v: 'aberta', l: 'Aberta' },
  { v: 'em_andamento', l: 'Em andamento' },
  { v: 'aguardando_peca', l: 'Aguardando peça' },
  { v: 'finalizada', l: 'Finalizada' },
  { v: 'entregue', l: 'Entregue' },
  { v: 'cancelada', l: 'Cancelada' },
];

const PRIORITY_OPTIONS = [
  { v: '', l: 'Todas prioridades' },
  { v: 'baixa', l: 'Baixa' },
  { v: 'media', l: 'Média' },
  { v: 'alta', l: 'Alta' },
  { v: 'urgente', l: 'Urgente' },
];

export default function Orders() {
  const { hasRole, hasPermission } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [items, setItems] = useState([]);
  const [openCount, setOpenCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [openForm, setOpenForm] = useState(false);
  const [migrateOpen, setMigrateOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  // Inicializa os filtros a partir da URL — assim a navegação vinda do dashboard
  // já abre com o filtro aplicado.
  const [filters, setFilters] = useState(() => ({
    q: searchParams.get('q') || '',
    status: searchParams.get('status') || '',
    priority: searchParams.get('priority') || '',
    late: searchParams.get('late') || '',
  }));

  // Sempre que os filtros mudam, sincroniza a URL (para refresh / share)
  useEffect(() => {
    const next = {};
    Object.entries(filters).forEach(([k, v]) => {
      if (v !== '' && v !== undefined && !(k === 'page' && v === 1) && k !== 'limit') {
        next[k] = String(v);
      }
    });
    setSearchParams(next, { replace: true });
  }, [filters, setSearchParams]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== ''));
      const [firstPage, abertas] = await Promise.all([
        api.get('/orders', { params: { ...params, limit: 100, page: 1 } }),
        // busca total de abertas (sem aplicar filtros locais)
        api.get('/orders', { params: { status: 'aberta', limit: 1, page: 1 } }),
      ]);
      const totalPages = firstPage.data.pagination?.totalPages || 1;
      const remainingPages = await Promise.all(
        Array.from({ length: Math.max(0, totalPages - 1) }, (_, index) =>
          api.get('/orders', { params: { ...params, limit: 100, page: index + 2 } })
        )
      );
      setItems([
        ...(firstPage.data.items || []),
        ...remainingPages.flatMap((response) => response.data.items || []),
      ]);
      setOpenCount(abertas.data.pagination?.total || 0);
    } finally { setLoading(false); }
  }, [filters]);

  useEffect(() => { load(); }, [load]);

  function exportFile(type) {
    const params = new URLSearchParams(
      Object.entries(filters).filter(([, v]) => v !== '')
    ).toString();
    const url = `${api.defaults.baseURL}/reports/orders/${type}?${params}`;
    const token = localStorage.getItem('os_token');
    fetch(url, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.blob())
      .then(b => {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(b);
        link.download = `ordens-${Date.now()}.${type === 'excel' ? 'xlsx' : 'pdf'}`;
        link.click();
      });
  }

  // Sub-titulo dinâmico baseado no filtro vindo do dashboard
  const filterLabel = (() => {
    if (filters.late === 'true') return ' · atrasadas';
    if (filters.status) {
      const opt = STATUS_OPTIONS.find(o => o.v === filters.status);
      return opt ? ` · ${opt.l}` : '';
    }
    return '';
  })();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Ordens de Serviço<span className="text-brand-600">{filterLabel}</span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {hasRole('tecnico') && !hasRole('admin')
              ? 'Você vê as O.S. abertas (livres para pegar) e as que você iniciou.'
              : hasRole('atendente')
                ? 'Você pode abrir O.S. e registrar a entrega quando um técnico finalizar.'
                : 'Acompanhe, abra e atualize chamados.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          <button className="btn-secondary" onClick={() => exportFile('excel')}><FileDown size={16}/> Excel</button>
          <button className="btn-secondary" onClick={() => exportFile('pdf')}><FileText size={16}/> PDF</button>
          {hasPermission('orders', 'manage') && (
            <button className="btn-secondary"
              onClick={() => setMigrateOpen(true)}
              title="Importar O.S. de sistema anterior"
            >
              <Archive size={16}/> Importar O.S.
            </button>
          )}
          {hasPermission('orders', 'create') && <button className="btn-primary" onClick={() => { setEditing(null); setOpenForm(true); }}>
            <Plus size={16}/> Nova O.S.
          </button>}
        </div>
      </div>

      {/* Banner de O.S. aguardando atendimento */}
      {openCount > 0 && filters.status !== 'aberta' && (
        <button
          onClick={() => setFilters(f => ({ ...f, status: 'aberta' }))}
          className="w-full card p-4 border-l-4 border-l-pref-vermelho-500 bg-pref-vermelho-50 dark:bg-pref-vermelho-900/15 hover:bg-pref-vermelho-100 dark:hover:bg-pref-vermelho-900/25 transition flex items-center gap-3 text-left"
        >
          <div className="w-10 h-10 rounded-full bg-pref-vermelho-500 text-white flex items-center justify-center shrink-0 animate-pulse">
            <AlertCircle size={18}/>
          </div>
          <div className="flex-1">
            <p className="font-semibold text-pref-vermelho-700 dark:text-pref-vermelho-200">
              {openCount === 1
                ? '1 ordem de serviço aguardando atendimento'
                : `${openCount} ordens de serviço aguardando atendimento`}
            </p>
            <p className="text-xs text-pref-vermelho-600 dark:text-pref-vermelho-300">
              {hasPermission('orders', 'start')
                ? 'Clique para visualizar e iniciar o atendimento'
                : 'Aguardando técnico iniciar o atendimento'}
            </p>
          </div>
          <ArrowRight size={20} className="text-pref-vermelho-500 shrink-0"/>
        </button>
      )}

      {openCount === 0 && (
        <div className="card p-3 bg-emerald-50/60 dark:bg-emerald-900/10 border-l-4 border-l-emerald-500 flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
            ✓
          </div>
          <p className="text-sm text-emerald-700 dark:text-emerald-300 font-medium">
            Nenhuma ordem aguardando atendimento no momento.
          </p>
        </div>
      )}

      <div className="card p-4">
        <div className="grid md:grid-cols-5 gap-3">
          <div className="md:col-span-2 relative">
            <Search size={16} className="absolute left-3 top-2.5 text-slate-400" />
            <input
              placeholder="Buscar nº, solicitante, problema, INEP, patrimônio..."
              className="input pl-9"
              value={filters.q}
              onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
            />
          </div>
          <select className="input" value={filters.status} onChange={(e) => setFilters(f => ({ ...f, status: e.target.value }))}>
            {STATUS_OPTIONS.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
          </select>
          <select className="input" value={filters.priority} onChange={(e) => setFilters(f => ({ ...f, priority: e.target.value }))}>
            {PRIORITY_OPTIONS.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
          </select>
          <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <input
              type="checkbox" className="rounded"
              checked={filters.late === 'true'}
              onChange={(e) => setFilters(f => ({ ...f, late: e.target.checked ? 'true' : '' }))}
            />
            <Filter size={14}/> Apenas atrasadas
          </label>
        </div>
        {(filters.status || filters.priority || filters.late === 'true' || filters.q) && (
          <button
            onClick={() => setFilters({ q: '', status: '', priority: '', late: '' })}
            className="mt-3 text-xs text-brand-600 hover:underline"
          >
            ✕ Limpar filtros
          </button>
        )}
      </div>

      {loading ? (
        <div className="orders-board grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Carregando ordens">
          {[0, 1, 2, 3].map((column) => (
            <section key={column} className="card orders-board-column flex flex-col p-3 sm:p-4">
              <div className="skeleton mb-3 h-5 w-2/3" />
              <div className="orders-board-list space-y-2">
                {[0, 1, 2].map((row) => <div key={row} className="skeleton h-[72px] w-full" />)}
              </div>
            </section>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="card p-5"><EmptyState title="Nenhuma O.S. encontrada" description="Tente ajustar os filtros ou criar uma nova ordem." /></div>
      ) : (
        <div className="orders-board grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Ordens agrupadas por status">
          {[
            { id: 'em_andamento', title: 'Em andamento', statuses: ['em_andamento', 'aguardando_peca'] },
            { id: 'aberta', title: 'Abertas', statuses: ['aberta'] },
            { id: 'finalizada', title: 'Finalizadas', statuses: ['finalizada', 'cancelada'] },
            { id: 'entregue', title: 'Entregues', statuses: ['entregue'] },
          ].map((column) => {
            const orders = items.filter((order) => column.statuses.includes(order.status));
            return (
              <section key={column.id} className="card orders-board-column flex min-w-0 flex-col overflow-hidden p-3 sm:p-4" aria-labelledby={`orders-column-${column.id}`}>
                <header className="mb-3 flex items-center justify-between gap-2 border-b border-[var(--app-border)] pb-3">
                  <h2 id={`orders-column-${column.id}`} className="truncate text-sm font-bold text-slate-800 dark:text-slate-100">{column.title}</h2>
                  <span className="inline-flex min-w-7 shrink-0 items-center justify-center rounded-full bg-brand-100 px-2 py-0.5 text-xs font-bold text-brand-700 dark:bg-brand-900/30 dark:text-brand-300">{orders.length}</span>
                </header>
                <div className="orders-board-list space-y-2">
                  {orders.length ? orders.map((order) => (
                    <button
                      key={order._id}
                      type="button"
                      onClick={() => navigate(`/ordens/${order._id}`)}
                      aria-label={`Ordem ${order.number}, ${order.equipmentType || 'equipamento não informado'}, status ${STATUS_LABEL[order.status] || order.status}`}
                      className="order-board-card group w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] p-3 text-left transition hover:border-brand-300 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-bold text-brand-700 dark:text-brand-300">{order.number}</span>
                        <span className="order-status-pill inline-flex shrink-0 items-center rounded-full border px-2.5 py-1 text-[10px] font-bold leading-none" data-status-color={order.status === 'aberta' ? 'open' : ['finalizada', 'cancelada'].includes(order.status) ? 'finalized' : order.status === 'entregue' ? 'delivered' : 'progress'}>
                          {STATUS_LABEL[order.status] || order.status}
                        </span>
                      </div>
                      <p className="mt-2 truncate text-xs font-medium text-slate-700 dark:text-slate-200" title={order.equipmentType || 'Equipamento não informado'}>
                        {order.equipmentType || 'Equipamento não informado'}
                      </p>
                    </button>
                  )) : (
                    <div className="rounded-xl border border-dashed border-[var(--app-border)] px-3 py-5 text-center text-xs text-slate-400">Nenhuma ordem</div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}


      <OrderFormModal
        open={openForm}
        onClose={() => setOpenForm(false)}
        order={editing}
        onSaved={() => { setOpenForm(false); load(); }}
      />

      <MigrateOrderModal
        open={migrateOpen}
        onClose={() => setMigrateOpen(false)}
        onSaved={() => { setMigrateOpen(false); load(); }}
      />
    </div>
  );
}
