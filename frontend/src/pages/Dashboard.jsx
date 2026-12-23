import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity, AlertTriangle, ArrowRight, Boxes, CalendarDays, CheckCircle2,
  ClipboardList, Loader2, Monitor, Package, RefreshCw,
  TrendingUp, Wifi, School, Hash, Headset, MessageCircle, UserCheck,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';
import { formatDate, typeLabel, STATUS_LABEL } from '../utils/format';
import { useAuth } from '../context/AuthContext';

const LAB_STATUS_LABEL = { planejado: 'Planejado', em_montagem: 'Em montagem', concluido: 'Concluído', manutencao: 'Em manutenção', desativado: 'Desativado' };
const LAB_STATUS_TONE = {
  planejado: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  em_montagem: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  concluido: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  manutencao: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
  desativado: 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
};
const COMPUTER_DOT = { active: 'bg-emerald-500', maintenance: 'bg-amber-500', defective: 'bg-rose-500', empty: 'bg-slate-300 dark:bg-slate-700' };
const RECENT_ORDER_COLUMNS = [
  { id: 'abertas', title: 'Abertas', statuses: ['aberta'] },
  { id: 'em-andamento', title: 'Em andamento', statuses: ['em_andamento', 'aguardando_peca'] },
  { id: 'finalizadas', title: 'Finalizadas', statuses: ['finalizada', 'cancelada'] },
  { id: 'entregues', title: 'Entregues', statuses: ['entregue'] },
];

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
}

export default function Dashboard() {
  const { user, hasPermission } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [today, setToday] = useState(new Date());
  const canSeeGestorWeb = hasPermission('support', 'access');

  async function load(silent = false) {
    if (silent) setRefreshing(true); else setLoading(true);
    try {
      const [nocResult, internetSummaryResult, internetListResult, gestorNotificationsResult] = await Promise.allSettled([
        api.get('/dashboard/noc'),
        api.get('/internet/summary'),
        api.get('/internet/requests', { params: { page: 1 } }),
        canSeeGestorWeb ? api.get('/school-support/staff/dashboard-notifications') : Promise.resolve({ data: null }),
      ]);
      if (nocResult.status === 'rejected') throw nocResult.reason;
      setData({
        ...nocResult.value.data.data,
        internetSummary: internetSummaryResult.status === 'fulfilled' ? internetSummaryResult.value.data : null,
        internetRecent: internetListResult.status === 'fulfilled' ? internetListResult.value.data.items || [] : [],
        gestorNotifications: canSeeGestorWeb && gestorNotificationsResult.status === 'fulfilled'
          ? gestorNotificationsResult.value.data?.notifications || null
          : null,
      });
      setError('');
    } catch (err) {
      console.error('Dashboard load error:', err?.response?.data || err.message);
      setError(err?.response?.data?.message || err.message || 'Não foi possível carregar os dados.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    load();
    const refreshTimer = setInterval(() => load(true), 60000);
    const dateTimer = setInterval(() => setToday(new Date()), 60000);
    return () => { clearInterval(refreshTimer); clearInterval(dateTimer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // GestorWeb pushes ticket/enrollment events over SSE; refresh the counters immediately.
  useEffect(() => {
    if (!canSeeGestorWeb) return undefined;
    let active = true;
    let controller;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    async function connect() {
      while (active) {
        controller = new AbortController();
        try {
          const token = localStorage.getItem('os_token');
          if (!token) { await wait(2000); continue; }
          const apiRoot = String(api.defaults.baseURL || '').replace(/\/$/, '');
          const response = await fetch(`${apiRoot}/school-support/staff/events`, {
            headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
            signal: controller.signal,
          });
          if (!response.ok || !response.body) throw new Error(`SSE ${response.status}`);
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          while (active) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const messages = buffer.split('\n\n');
            buffer = messages.pop() || '';
            for (const message of messages) {
              const dataLine = message.split('\n').find((line) => line.startsWith('data:'));
              if (!dataLine) continue;
              try {
                const event = JSON.parse(dataLine.slice(5).trim());
                if (event.type === 'ticket.created') toast('Novo chamado GestorWeb.', { icon: '📨' });
                if (event.type === 'ticket.updated' && event.reason === 'school-reply') toast('Uma escola respondeu no GestorWeb.', { icon: '💬' });
                if (event.type === 'ticket.updated' && event.reason === 'school-attachment') toast('Uma escola anexou um arquivo no GestorWeb.', { icon: '📎' });
                if (event.type === 'enrollment.created') toast('Novo cadastro escolar para revisar.', { icon: '🏫' });
                if (event.type?.startsWith('ticket.') || event.type?.startsWith('enrollment.')) loadRef.current?.(true);
              } catch { /* Ignore malformed SSE frames. */ }
            }
          }
        } catch {
          if (active && !controller.signal.aborted) await wait(3000);
        }
        if (active) await wait(500);
      }
    }
    connect();
    return () => { active = false; controller?.abort(); };
  }, [canSeeGestorWeb]);

  if (loading) return <DashboardLoading />;
  if (!data) return (
    <div className="min-h-[55vh] grid place-items-center">
      <div className="max-w-md text-center rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300"><AlertTriangle size={22} /></div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Não foi possível abrir o painel</h2>
        <p className="mt-2 text-sm text-slate-500">{error}</p>
        <button onClick={() => load()} className="btn-primary mt-5"><RefreshCw size={16} /> Tentar novamente</button>
      </div>
    </div>
  );

  const { labs, estoque, os, escolas = 0, internetSummary, internetRecent = [], gestorNotifications } = data;
  const firstName = (user?.name || 'equipe').trim().split(/\s+/)[0];

  return (
    <div className="space-y-7">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.16em] text-brand-700 dark:text-blue-300">
            <span className="h-2 w-2 rounded-full bg-brand-600" /> Visão operacional
          </p>
          <h1 className="text-[28px] sm:text-[32px] font-bold tracking-tight text-slate-950 dark:text-white">{greeting()}, {firstName}</h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">Acompanhe os atendimentos e a infraestrutura de tecnologia escolar.</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-600 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            <CalendarDays size={16} className="text-slate-400" />
            {today.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}
          </div>
          <button onClick={() => load(true)} disabled={refreshing} className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-blue-200 hover:text-brand-700 disabled:opacity-60 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} /> Atualizar
          </button>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Indicadores principais">
        <MetricCard label="O.S. abertas" value={os.abertas} note="Aguardando atendimento" icon={ClipboardList} tone="red" href="/ordens" />
        {gestorNotifications && <>
          <MetricCard label="GestorWeb · chamados" value={gestorNotifications.newTickets} note="Novos ou reabertos sem atendimento" icon={Headset} tone="purple" href="/atendimento-gestorweb?tab=tickets" />
          <MetricCard label="GestorWeb · respostas" value={gestorNotifications.schoolReplies} note="Aguardam retorno da equipe" icon={MessageCircle} tone="blue" href="/atendimento-gestorweb?tab=tickets" />
          <MetricCard label="GestorWeb · cadastros" value={gestorNotifications.pendingEnrollments} note="Aguardam conferência da equipe" icon={UserCheck} tone="orange" href="/atendimento-gestorweb?tab=enrollments" />
        </>}
      </section>

      <section className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,.8fr)]">
        <div className="dashboard-ops-panel flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <PanelHeader icon={ClipboardList} title="Ordens de serviço recentes" subtitle="Abertas, em andamento, finalizadas e entregues" href="/ordens" action="Ver todas" />
          <div className="dashboard-ops-scroll px-3 pb-4 sm:px-4">
            {os.ultimas.length === 0 ? <Empty icon={ClipboardList} text="Nenhuma ordem de serviço registrada." /> : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
                {RECENT_ORDER_COLUMNS.map((column) => {
                  const orders = os.ultimas.filter((order) => column.statuses.includes(order.status));
                  return <section key={column.id} className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 p-2 dark:border-slate-700 dark:bg-slate-800/40" aria-label={`${column.title}: ${orders.length} ordens`}>
                    <header className="mb-2 flex items-center justify-between gap-1 border-b border-slate-200 pb-2 dark:border-slate-700">
                      <h3 className="truncate text-[11px] font-bold text-slate-700 dark:text-slate-100">{column.title}</h3>
                      <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-slate-200 px-1 text-[10px] font-bold text-slate-700 dark:bg-slate-700 dark:text-slate-100">{orders.length}</span>
                    </header>
                    <div className="space-y-1.5">
                      {orders.length ? orders.map((order) => (
                        <Link key={order._id} to={`/ordens/${order._id}`} className="order-board-card group block min-w-0 rounded-lg border border-slate-200 bg-[var(--app-surface)] p-2 transition hover:border-brand-300 hover:shadow-sm dark:border-slate-700">
                          <div className="flex min-w-0 flex-wrap items-center justify-between gap-1">
                            <span className="min-w-0 truncate font-mono text-[10px] font-bold text-brand-700 dark:text-blue-300">#{order.number}</span>
                            <OrderStatus status={order.status} />
                          </div>
                          <div className="mt-1.5 flex min-w-0 flex-col gap-1 border-t border-slate-100 pt-1.5 dark:border-slate-700">
                            <span className="truncate text-[10px] font-semibold text-slate-700 dark:text-slate-200">{typeLabel(order.equipmentType) || 'Equipamento não informado'}</span>
                            <span className="text-[9px] text-slate-500">{formatDate(order.openedAt).split(' ')[0]}</span>
                          </div>
                        </Link>
                      )) : <p className="rounded-lg border border-dashed border-slate-200 px-2 py-3 text-center text-[10px] text-slate-500 dark:border-slate-700">Nenhuma O.S.</p>}
                    </div>
                  </section>;
                })}
              </div>
            )}
          </div>
        </div>


        <ConnectivityPanel summary={internetSummary} requests={internetRecent} />
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <PanelHeader icon={Monitor} title="Visão dos laboratórios" subtitle="Condição das estações por unidade" href="/laboratorios" action="Explorar mapa" />
        <div className="px-5 pb-5">
          <div className="mb-4 flex flex-wrap gap-2">
            <HealthPill color="bg-emerald-500" label="Operacional" value={labs.ativos} />
            <HealthPill color="bg-rose-500" label="Com defeito" value={labs.comDefeito} />
            <HealthPill color="bg-amber-500" label="Sem vistoria" value={labs.semVistoria} />
          </div>
          {labs.mapa.length === 0 ? <Empty icon={Monitor} text="Nenhum laboratório cadastrado." /> : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {labs.mapa.map((lab) => <LabCard key={lab._id} lab={lab} />)}
            </div>
          )}
        </div>
      </section>


    </div>
  );
}

function ConnectivityPanel({ summary, requests }) {
  const byStatus = summary?.byStatus || [];
  const count = (status) => byStatus.find((item) => item._id === status)?.count || 0;
  const received = count('recebida');
  const verified = count('verificada');
  const forwarded = count('encaminhada');
  const total = received + verified + forwarded;
  const issueLabels = { sem_internet: 'Sem internet', lenta_instavel: 'Lenta ou instável', local_especifico: 'Local específico', outro: 'Outro' };
  const statusLabels = { recebida: 'Recebida', verificada: 'Verificada', encaminhada: 'Encaminhada' };
  const statusTones = {
    recebida: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300',
    verificada: 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300',
    encaminhada: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
  };
  return <div className="dashboard-ops-panel flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
    <PanelHeader icon={Wifi} title="Conectividade escolar" subtitle={received + verified ? `${received + verified} solicitação(ões) aguardando encaminhamento` : 'Solicitações de internet das escolas'} href="/internet" action="Abrir módulo" />
    <div className="dashboard-ops-scroll px-5 pb-5">
      <div className="grid grid-cols-3 gap-2">
        {[
          ['Recebidas', received, 'text-amber-600 dark:text-amber-300'],
          ['Verificadas', verified, 'text-blue-600 dark:text-blue-300'],
          ['Encaminhadas', forwarded, 'text-emerald-600 dark:text-emerald-300'],
        ].map(([label, value, tone]) => <div key={label} className="rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-slate-800/60"><p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</p><p className={`mt-1 text-xl font-bold ${tone}`}>{value}</p></div>)}
      </div>
      {requests.length ? <div className="mt-3 space-y-2">
        {requests.slice(0, 3).map((item) => <Link key={item._id} to="/internet" className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 transition hover:border-brand-300 dark:border-slate-800">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-blue-50 text-brand-700 dark:bg-blue-500/10 dark:text-blue-300"><Wifi size={16}/></div>
          <div className="min-w-0 flex-1"><p className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">{item.schoolName || 'Unidade escolar'}</p><p className="mt-0.5 truncate text-[10px] text-slate-500">{issueLabels[item.issueType] || 'Solicitação de conectividade'} · {formatDate(item.createdAt).split(' ')[0]}</p></div>
          <span className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-bold ${statusTones[item.status] || 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>{statusLabels[item.status] || item.status}</span>
        </Link>)}
      </div> : <Empty icon={Wifi} text={total ? 'Nenhuma solicitação recente.' : 'Ainda não há solicitações de conectividade.'} />}
    </div>
  </div>;
}

function MetricCard({ label, value, note, icon: Icon, tone, href }) {
  const tones = {
    blue: {
      icon: 'bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-300',
      value: 'text-blue-700 dark:text-blue-300',
      border: 'hover:border-blue-300 dark:hover:border-blue-800',
    },
    red: {
      icon: 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300',
      value: 'text-rose-700 dark:text-rose-300',
      border: 'hover:border-rose-300 dark:hover:border-rose-800',
    },
    green: {
      icon: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
      value: 'text-emerald-700 dark:text-emerald-300',
      border: 'hover:border-emerald-300 dark:hover:border-emerald-800',
    },
    yellow: {
      icon: 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300',
      value: 'text-amber-700 dark:text-amber-300',
      border: 'hover:border-amber-300 dark:hover:border-amber-800',
    },
    purple: {
      icon: 'bg-violet-50 text-violet-700 dark:bg-violet-500/10 dark:text-violet-300',
      value: 'text-violet-700 dark:text-violet-300',
      border: 'hover:border-violet-300 dark:hover:border-violet-800',
    },
    orange: {
      icon: 'bg-orange-50 text-orange-700 dark:bg-orange-500/10 dark:text-orange-300',
      value: 'text-orange-700 dark:text-orange-300',
      border: 'hover:border-orange-300 dark:hover:border-orange-800',
    },
  };
  const colors = tones[tone] || tones.blue;
  return <Link to={href} className={`group rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 ${colors.border}`}>
    <div className="flex items-start justify-between gap-3"><div><p className="text-[12px] font-semibold text-slate-500 dark:text-slate-400">{label}</p><p className={`mt-2 text-[30px] leading-none font-bold tracking-tight ${colors.value}`}>{value ?? 0}</p></div><div className={`grid h-10 w-10 place-items-center rounded-xl ${colors.icon}`}><Icon size={19} /></div></div>
    <p className="mt-4 border-t border-slate-100 pt-3 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">{note}</p>
  </Link>;
}

function PanelHeader({ icon: Icon, title, subtitle, href, action }) {
  return <div className="flex items-center justify-between gap-3 px-5 py-4 sm:px-6">
    <div className="flex items-center gap-3 min-w-0"><div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blue-50 text-brand-700 dark:bg-blue-500/10 dark:text-blue-300"><Icon size={17} /></div><div className="min-w-0"><h3 className="truncate text-sm font-bold text-slate-900 dark:text-white">{title}</h3><p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">{subtitle}</p></div></div>
    <Link to={href} className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-brand-700 hover:text-brand-800 dark:text-blue-300">{action}<ArrowRight size={14} /></Link>
  </div>;
}

function OrderStatus({ status }) {
  const text = STATUS_LABEL[status] || status || '—';
  const color = status === 'aberta' ? 'open' : ['finalizada', 'cancelada'].includes(status) ? 'finalized' : status === 'entregue' ? 'delivered' : 'progress';
  return <span className="order-status-pill inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-1 text-[9px] font-bold leading-none" data-status-color={color}>{text}</span>;
}

function HealthPill({ color, label, value }) {
  const tint = color.includes('emerald')
    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/35 dark:text-emerald-200'
    : color.includes('rose')
      ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/35 dark:text-rose-200'
      : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/35 dark:text-amber-200';
  return <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-semibold ${tint}`}><span className={`h-2 w-2 rounded-full ${color}`} />{label}<b className="font-extrabold">{value ?? 0}</b></span>;
}

function LabCard({ lab }) {
  const total = Number(lab.total) || 0;
  let active = Number(lab.active) || 0;
  const maintenance = Number(lab.maintenance) || 0;
  const defective = Number(lab.defective) || 0;
  if (total > 0 && active + maintenance + defective === 0) active = total;
  const used = Math.min(active + maintenance + defective, total);
  const empty = Math.max(0, total - used);
  const cells = [
    ...Array(Math.min(active, total)).fill('active'),
    ...Array(maintenance).fill('maintenance'),
    ...Array(defective).fill('defective'),
    ...Array(empty).fill('empty'),
  ].slice(0, total);
  const status = lab.status || 'planejado';

  return <Link to={`/laboratorios/${lab._id}`} className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200 border-t-4 border-t-emerald-500 bg-white text-left shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg dark:border-slate-700 dark:bg-slate-900">
    <div className="p-4 pb-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"><Monitor size={16}/></span><h3 className="truncate font-bold text-slate-900 dark:text-white">{lab.name}</h3></div>
          <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400" title={lab.school || ''}>{lab.school || '—'}</p>
        </div>
        {lab.deliveryTermNumber && <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-800 dark:bg-amber-900/40 dark:text-amber-200"><Hash size={9}/>{lab.deliveryTermNumber}</span>}
      </div>
    </div>

    <div className="px-4">
      <div className="min-h-[58px] rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
        {total === 0 ? <p className="py-3 text-center text-[11px] text-slate-400">Nenhum computador cadastrado</p> : (
          <div className="grid gap-1.5" style={{ gridTemplateColumns: 'repeat(auto-fill, 26px)' }}>
            {cells.map((state, index) => <span key={index} title={{ active: 'Funcionando', maintenance: 'Em manutenção', defective: 'Defeito', empty: 'Vazio' }[state]} className={`aspect-square rounded-md ${COMPUTER_DOT[state]}`} />)}
          </div>
        )}
      </div>
    </div>

    <div className="grid grid-cols-4 gap-1 px-4 py-3 text-center">
      <LabCounter label="Total" value={total} dot="bg-blue-500" className="text-blue-700 dark:text-blue-300"/>
      <LabCounter label="Ativos" value={active} dot="bg-emerald-500" className="text-emerald-600"/>
      <LabCounter label="Manut." value={maintenance} dot="bg-amber-500" className="text-amber-600"/>
      <LabCounter label="Defeito" value={defective} dot="bg-rose-500" className="text-rose-600"/>
    </div>

    <div className="mt-auto flex items-center justify-between border-t border-slate-100 px-4 py-2.5 dark:border-slate-800">
      <span className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400"><CalendarDays size={12}/>{lab.lastInspectionAt ? `Vistoria: ${formatDate(lab.lastInspectionAt).split(' ')[0]}` : 'Sem vistoria'}</span>
      <span className={`badge ${LAB_STATUS_TONE[status] || LAB_STATUS_TONE.planejado}`}>{LAB_STATUS_LABEL[status] || status}</span>
    </div>
  </Link>;
}

function LabCounter({ label, value, dot, className = '' }) {
  return <div>
    <div className={`flex items-center justify-center gap-1 text-lg font-bold ${className}`}>{dot && <span className={`h-2 w-2 rounded-full ${dot}`}/>} {value}</div>
    <div className="text-[10px] uppercase tracking-wide text-slate-400">{label}</div>
  </div>;
}

function Empty({ icon: Icon, text }) {
  return <div className="flex min-h-36 flex-col items-center justify-center px-5 py-8 text-center"><div className="grid h-11 w-11 place-items-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800"><Icon size={21} /></div><p className="mt-3 text-xs font-medium text-slate-500 dark:text-slate-400">{text}</p></div>;
}

function DashboardLoading() {
  return <div className="animate-pulse space-y-7"><div className="space-y-2"><div className="h-3 w-28 rounded bg-slate-200 dark:bg-slate-800"/><div className="h-8 w-64 rounded bg-slate-200 dark:bg-slate-800"/><div className="h-4 w-80 max-w-full rounded bg-slate-200 dark:bg-slate-800"/></div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[1,2,3,4].map((key) => <div key={key} className="h-32 rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />)}</div><div className="grid gap-5 2xl:grid-cols-[1.65fr_.85fr]"><div className="h-96 rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"/><div className="h-96 rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"/></div><div className="flex items-center justify-center text-xs text-slate-400"><Loader2 size={15} className="mr-2 animate-spin"/> Carregando painel…</div></div>;
}
