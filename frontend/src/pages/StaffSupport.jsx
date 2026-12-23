import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Archive, ArrowDownWideNarrow, BarChart3, CalendarDays, Check, CheckCircle2,
  ChevronRight, Clock3, Copy, FileText, Inbox, Link2, MessageCircle, Paperclip,
  LockKeyhole, RefreshCw, RotateCcw, Send, ShieldCheck, Trash2, UnlockKeyhole, UserCheck, X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';
import SupportAttachmentPreview from '../components/SupportAttachmentPreview';
import PtBrGrammarSuggestion from '../components/PtBrGrammarSuggestion';
import { autoCorrectPtBr } from '../utils/ptBrAutoCorrect';
import { useAuth } from '../context/AuthContext';

const COLUMNS = [
  { key: 'aberto', title: 'Em aberto', hint: 'Aguardando atendimento', icon: Inbox, color: 'amber' },
  { key: 'em_andamento', title: 'Em andamento', hint: 'Atendimento iniciado', icon: Clock3, color: 'blue' },
];
const STATUS_LABELS = {
  aberto: 'Em aberto', em_atendimento: 'Em andamento',
  aguardando_escola: 'Aguardando resposta da escola', resolvido: 'Chamado encerrado',
};
const STATUS_STYLE = {
  aberto: 'bg-amber-100 text-amber-800',
  em_atendimento: 'bg-blue-100 text-blue-800',
  aguardando_escola: 'bg-violet-100 text-violet-800',
  resolvido: 'bg-emerald-100 text-emerald-800',
};
const CATEGORY_LABEL = { duvida: 'Dúvida', problema: 'Relatar problema', solicitacao: 'Solicitação' };
const FINAL_RESPONSE_TEMPLATE = 'Realizamos os procedimentos necessários para solucionar o problema relatado. Se o problema foi resolvido, clique em “Encerrar chamado” no portal para finalizar este atendimento. Se o problema persistir ou você ainda precisar de ajuda com este caso, responda a esta mensagem antes de encerrar. Caso surja uma nova necessidade depois do encerramento, abra um novo chamado para que possamos acompanhá-la.';
const stamp = (date) => date ? new Date(date).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
const dateOnly = (date) => date ? new Date(date).toLocaleDateString('pt-BR') : '—';
const errorMessage = (err, fallback) => err.response?.data?.message || fallback;
const getQueueDate = (ticket) => new Date(ticket.messages?.[0]?.createdAt || ticket.createdAt || ticket.queueEnteredAt || 0).getTime();
const hasConversationActivity = (ticket) => Boolean(ticket.lastSchoolReplyAt || ticket.lastStaffReplyAt || (ticket.messages || []).length > 1);
const isAwaitingTechnicianReply = (ticket) => Boolean(ticket.status === 'em_atendimento' && ticket.assignedTo && ticket.lastSchoolReplyAt && (!ticket.lastStaffReplyAt || new Date(ticket.lastSchoolReplyAt) > new Date(ticket.lastStaffReplyAt)));

export default function StaffSupport() {
  const { ticketId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const isAdmin = ['admin', 'superadmin'].includes(user?.role);
  const ticketIdRef = useRef(ticketId);
  ticketIdRef.current = ticketId;
  const [tab, setTab] = useState(() => ['tickets', 'resolved', 'enrollments'].includes(searchParams.get('tab')) ? searchParams.get('tab') : 'tickets');
  const [enrollments, setEnrollments] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [archivedTickets, setArchivedTickets] = useState([]);
  const [selected, setSelected] = useState(null);
  const [reply, setReply] = useState('');
  const [requestsSchoolClosure, setRequestsSchoolClosure] = useState(false);
  const [staffAttachment, setStaffAttachment] = useState(null);
  const [busy, setBusy] = useState(false);
  const [activation, setActivation] = useState(null);
  const [search, setSearch] = useState('');
  const [report, setReport] = useState(null);
  const [reportFrom, setReportFrom] = useState(() => new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10));
  const [reportTo, setReportTo] = useState(() => new Date().toISOString().slice(0, 10));
  const loadRef = useRef(null);

  const load = useCallback(async () => {
    const requests = [
      api.get('/school-support/staff/enrollments'),
      api.get('/school-support/staff/tickets'),
      api.get('/school-support/staff/archived-tickets'),
    ];
    const [enrollmentResponse, ticketResponse, archivedResponse] = await Promise.all(requests);
    const nextTickets = ticketResponse.data.items || [];
    setEnrollments(enrollmentResponse.data.items || []);
    setTickets(nextTickets);
    setArchivedTickets(archivedResponse?.data.items || []);
    setSelected((previous) => previous ? nextTickets.find((item) => item._id === previous._id) || null : null);
  }, []);
  loadRef.current = load;

  useEffect(() => {
    load().catch((err) => toast.error(errorMessage(err, 'Não foi possível carregar o atendimento GestorWeb.')));
  }, [load]);

  useEffect(() => {
    if (!ticketId) { setSelected(null); return undefined; }
    let active = true;
    setSelected(null);
    api.get(`/school-support/staff/tickets/${ticketId}`)
      .then(({ data }) => { if (active) setSelected(data.ticket); })
      .catch((err) => {
        if (!active) return;
        toast.error(errorMessage(err, 'Este chamado não está disponível para seu perfil.'));
        navigate('/atendimento-gestorweb', { replace: true });
      });
    return () => { active = false; };
  }, [ticketId, navigate]);

  // Server-Sent Events keep the technician board current without manual refresh.
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    async function connect() {
      while (active && !controller.signal.aborted) {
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
          while (active && !controller.signal.aborted) {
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
                if (event.type === 'ticket.created') toast('Novo chamado entrou na fila.', { icon: '📨' });
                if (event.type === 'ticket.updated' && event.reason === 'school-reply') toast('Uma escola respondeu a um chamado.', { icon: '💬' });
                if (event.type === 'ticket.updated' && event.reason === 'school-attachment') toast('Uma escola anexou um arquivo ao chamado.', { icon: '📎' });
                if (event.type === 'enrollment.created') toast('Novo cadastro escolar aguardando análise.', { icon: '🏫' });
                if (event.type === 'ticket.removed' && event.ticketId === ticketIdRef.current) {
                  toast('Este chamado foi assumido por outro profissional.');
                  navigate('/atendimento-gestorweb', { replace: true });
                }
                if (['ticket.archived', 'ticket.permanently_deleted'].includes(event.type) && event.ticketId === ticketIdRef.current) {
                  toast(event.type === 'ticket.archived' ? 'Este chamado foi movido para excluídos.' : 'Este chamado foi apagado permanentemente.');
                  navigate('/atendimento-gestorweb', { replace: true });
                }
                if (event.type?.startsWith('ticket.') || event.type?.startsWith('enrollment.')) loadRef.current?.().catch(() => {});
              } catch { /* Ignore malformed event frames and keep the stream alive. */ }
            }
          }
        } catch (err) {
          if (!controller.signal.aborted) await wait(2500);
        }
      }
    }
    connect();
    return () => { active = false; controller.abort(); };
  }, []);

  async function loadReport() {
    setBusy(true);
    try {
      const { data } = await api.get('/school-support/staff/reports', { params: { from: reportFrom, to: reportTo } });
      setReport(data.report);
    } catch (err) { toast.error(errorMessage(err, 'Não foi possível gerar o relatório.')); }
    finally { setBusy(false); }
  }
  useEffect(() => { if (tab === 'reports' && !report) loadReport(); }, [tab]);

  async function approve(item) {
    setBusy(true);
    try {
      const { data } = await api.post(`/school-support/staff/enrollments/${item._id}/approve`);
      const digits = String(data.phone || '').replace(/\D/g, '');
      const whatsappPhone = digits.startsWith('55') ? digits : `55${digits}`;
      const portalUrl = import.meta.env.VITE_SCHOOL_PORTAL_URL?.trim() || `${window.location.origin}/portal-escolas`;
      const message = [
        `Olá, ${data.account.fullName}!`,
        `O cadastro de acesso da escola ${data.account.school?.name || ''} (INEP ${data.account.inep}) foi conferido pela equipe.`,
        `Seu código de ativação é: ${data.code}`,
        `O código é de uso único e expira em ${data.expiresInMinutes} minutos.`,
        `Acesse ${portalUrl}, escolha “Ativar acesso” e informe o INEP e o código para criar sua senha pessoal.`,
        'Por segurança, não compartilhe este código com outras pessoas.',
      ].join('\n');
      const whatsappUrl = new URL(`https://wa.me/${whatsappPhone}`);
      whatsappUrl.searchParams.set('text', message);
      setActivation({ ...data, whatsappUrl: whatsappUrl.toString(), message });
      await load();
    }
    catch (err) { toast.error(errorMessage(err, 'Não foi possível aprovar o cadastro.')); }
    finally { setBusy(false); }
  }
  async function reject(item) {
    if (!window.confirm(`Recusar o cadastro de ${item.school?.name || item.inep}?`)) return;
    setBusy(true);
    try { await api.post(`/school-support/staff/enrollments/${item._id}/reject`); await load(); toast.success('Cadastro recusado.'); }
    catch (err) { toast.error(errorMessage(err, 'Não foi possível recusar o cadastro.')); }
    finally { setBusy(false); }
  }
  async function toggleEnrollmentBlock(item) {
    if (!isAdmin) return;
    const blocking = item.status !== 'blocked';
    const prompt = blocking
      ? `Bloquear o acesso da escola ${item.school?.name || item.inep}? A sessão atual será encerrada.`
      : `Desbloquear o acesso da escola ${item.school?.name || item.inep}?`;
    if (!window.confirm(prompt)) return;
    setBusy(true);
    try {
      await api.post(`/school-support/staff/enrollments/${item._id}/${blocking ? 'block' : 'unblock'}`);
      await load();
      toast.success(blocking ? 'Acesso escolar bloqueado.' : 'Acesso escolar desbloqueado.');
    } catch (err) { toast.error(errorMessage(err, 'Não foi possível atualizar o bloqueio do acesso.')); }
    finally { setBusy(false); }
  }
  async function deleteEnrollment(item) {
    if (!isAdmin) return;
    const confirmText = `Excluir o cadastro de ${item.school?.name || item.inep} (${item.inep})? O acesso será removido, mas os chamados e seus históricos serão preservados.`;
    if (!window.confirm(confirmText)) return;
    setBusy(true);
    try {
      await api.delete(`/school-support/staff/enrollments/${item._id}`);
      await load();
      toast.success('Cadastro de acesso excluído; histórico dos chamados preservado.');
    } catch (err) { toast.error(errorMessage(err, 'Não foi possível excluir o cadastro.')); }
    finally { setBusy(false); }
  }
  async function copyActivationMessage() {
    try { await navigator.clipboard.writeText(activation.message); toast.success('Mensagem de ativação copiada.'); }
    catch { window.prompt('Copie a mensagem para enviar ao responsável:', activation.message); }
  }
  async function copySchoolPortalLink() {
    const portalUrl = import.meta.env.VITE_SCHOOL_PORTAL_URL?.trim() || `${window.location.origin}/portal-escolas`;
    try { await navigator.clipboard.writeText(portalUrl); toast.success('Link do portal escolar copiado.'); }
    catch { window.prompt('Copie o link do portal escolar:', portalUrl); }
  }
  async function changeStatus(ticket, status) {
    setBusy(true);
    try {
      const { data } = await api.patch(`/school-support/staff/tickets/${ticket._id}/status`, { status });
      setSelected(data.ticket);
      await load();
      toast.success(`Chamado movido para ${STATUS_LABELS[status]}.`);
      if (status === 'resolvido' && ticketId === ticket._id) {
        setReply('');
        setRequestsSchoolClosure(false);
        setStaffAttachment(null);
        navigate('/atendimento-gestorweb', { replace: true });
      }
    } catch (err) {
      toast.error(errorMessage(err, 'Não foi possível atualizar a situação.'));
      if (err.response?.status === 409) await load().catch(() => {});
    }
    finally { setBusy(false); }
  }
  async function archiveTicket(ticket) {
    if (!window.confirm(`Mover o chamado ${ticket.number} para Excluídos? Somente você, como técnico responsável, poderá restaurá-lo.`)) return;
    setBusy(true);
    try {
      await api.post(`/school-support/staff/tickets/${ticket._id}/archive`);
      if (ticketId === ticket._id) navigate('/atendimento-gestorweb');
      await load();
      toast.success('Chamado movido para Excluídos.');
    } catch (err) { toast.error(errorMessage(err, 'Não foi possível mover o chamado para Excluídos.')); }
    finally { setBusy(false); }
  }
  async function restoreTicket(ticket) {
    setBusy(true);
    try { await api.post(`/school-support/staff/tickets/${ticket._id}/restore`); await load(); toast.success('Chamado restaurado para a fila.'); }
    catch (err) { toast.error(errorMessage(err, 'Não foi possível restaurar o chamado.')); }
    finally { setBusy(false); }
  }
  async function permanentlyDeleteTicket(ticket) {
    const confirmed = window.confirm(`APAGAR PERMANENTEMENTE o chamado ${ticket.number}? Mensagens e anexos serão removidos e não poderão ser recuperados.`);
    if (!confirmed) return;
    setBusy(true);
    try { await api.delete(`/school-support/staff/tickets/${ticket._id}/permanent`); await load(); toast.success('Chamado apagado permanentemente.'); }
    catch (err) { toast.error(errorMessage(err, 'Não foi possível apagar o chamado.')); }
    finally { setBusy(false); }
  }

  async function sendReply(event) {
    event.preventDefault();
    const text = reply.trim();
    if (!selected || (!text && !staffAttachment)) return;
    setBusy(true);
    let attachmentSent = false;
    try {
      if (staffAttachment) {
        const body = new FormData();
        body.append('file', staffAttachment);
        const { data } = await api.post(`/school-support/staff/tickets/${selected._id}/attachments`, body);
        setSelected(data.ticket);
        attachmentSent = true;
      }
      if (text) {
        const { data } = await api.post(`/school-support/staff/tickets/${selected._id}/messages`, { text, requestSchoolClosure: requestsSchoolClosure });
        setSelected(data.ticket);
      }
      setReply('');
      setRequestsSchoolClosure(false);
      setStaffAttachment(null);
      await load();
      toast.success(text && attachmentSent ? 'Mensagem e anexo enviados à escola.' : text ? 'Resposta enviada à escola.' : 'Anexo enviado à escola.');
    } catch (err) {
      if (attachmentSent) setStaffAttachment(null);
      toast.error(errorMessage(err, 'Não foi possível enviar a mensagem.'));
      if (attachmentSent) await load().catch(() => {});
    }
    finally { setBusy(false); }
  }

  function exportReport() {
    if (!report) return;
    const rows = [
      ['Escola', 'INEP', 'Chamados'],
      ...report.bySchool.map((item) => [item.school || '', item.inep || '', item.count]),
      [], ['Indicador', 'Quantidade'], ['Total', report.total],
      ['Em aberto', report.byStatus.aberto], ['Em andamento', report.byStatus.em_atendimento],
      ['Aguardando resposta da escola', report.byStatus.aguardando_escola], ['Chamados encerrados', report.byStatus.resolvido],
      ['Tempo médio para resolução (horas)', report.averageResolutionHours],
    ];
    const csv = rows.map((row) => row.map((value) => `"${String(value ?? '').replaceAll('"', '""')}"`).join(';')).join('\r\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob); const link = document.createElement('a');
    link.href = url; link.download = `relatorio-atendimento-gestorweb-${reportFrom}-${reportTo}.csv`;
    document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
  }

  const filteredTickets = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return tickets;
    return tickets.filter((ticket) => `${ticket.number} ${ticket.subject} ${ticket.module} ${ticket.school?.name} ${ticket.school?.inep}`.toLowerCase().includes(term));
  }, [tickets, search]);
  const grouped = useMemo(() => {
    const open = filteredTickets.filter((ticket) => ticket.status === 'aberto' && !hasConversationActivity(ticket)).sort((a, b) => getQueueDate(a) - getQueueDate(b));
    const working = filteredTickets.filter((ticket) => ['em_atendimento', 'aguardando_escola'].includes(ticket.status) || (ticket.status === 'aberto' && hasConversationActivity(ticket))).sort((a, b) => getQueueDate(a) - getQueueDate(b));
    const resolved = filteredTickets.filter((ticket) => ticket.status === 'resolvido').sort((a, b) => new Date(b.resolvedAt || b.updatedAt) - new Date(a.resolvedAt || a.updatedAt));
    return { aberto: open, em_andamento: working, resolvido: resolved };
  }, [filteredTickets]);
  const pendingCount = enrollments.filter((item) => item.status === 'pending_review').length;

  if (ticketId) return <TicketDetailPage
    ticket={selected} busy={busy} readOnly={isAdmin} reply={reply} setReply={setReply} requestsSchoolClosure={requestsSchoolClosure} setRequestsSchoolClosure={setRequestsSchoolClosure} staffAttachment={staffAttachment} setStaffAttachment={setStaffAttachment}
    onStatus={(status) => selected && changeStatus(selected, status)}
    onStart={() => selected && changeStatus(selected, 'em_atendimento')}
    onCloseTicket={() => selected && changeStatus(selected, 'resolvido')}
    onCloseConversation={() => { setReply(''); setRequestsSchoolClosure(false); setStaffAttachment(null); setSelected(null); navigate('/atendimento-gestorweb'); toast.success('Conversa fechada.'); }}
    onReply={sendReply}
    onArchive={() => selected && archiveTicket(selected)}
  />;

  return <div className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div><p className="mb-1 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.14em] text-blue-700"><ShieldCheck size={14}/> Canal externo das escolas</p><h1 className="text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">Atendimento GestorWeb</h1><p className="mt-1 text-sm text-slate-500">Fila por ordem de chegada, validação de acessos e relatórios.</p></div>
      <div className="flex flex-wrap gap-2">
        <button onClick={copySchoolPortalLink} className="btn-secondary"><Link2 size={15}/> Copiar link para escolas</button>
        <button onClick={() => setTab('reports')} className="btn-primary"><BarChart3 size={15}/> Relatórios</button>
        <button onClick={() => load().catch((err) => toast.error(errorMessage(err, 'Falha ao atualizar.')))} className="btn-secondary"><RefreshCw size={15}/> Atualizar</button>
      </div>
    </header>

    <nav className="flex flex-wrap gap-2" aria-label="Seções de atendimento">
      <TabButton active={tab === 'tickets'} onClick={() => setTab('tickets')} icon={Inbox} label="Fila de chamados" count={tickets.filter((ticket) => ticket.status !== 'resolvido').length}/>
      <TabButton active={tab === 'resolved'} onClick={() => setTab('resolved')} icon={CheckCircle2} label="Chamados encerrados" count={grouped.resolvido.length}/>
      <TabButton active={tab === 'enrollments'} onClick={() => setTab('enrollments')} icon={UserCheck} label="Cadastros pendentes" count={pendingCount}/>
      <TabButton active={tab === 'archive'} onClick={() => setTab('archive')} icon={Archive} label="Excluídos" count={archivedTickets.length}/>
    </nav>

    {tab === 'tickets' && <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"><ArrowDownWideNarrow size={20}/></span><div><b className="text-sm">Atendimento por ordem de chegada</b><p className="mt-0.5 text-xs text-slate-500">O chamado aberto mais antigo fica destacado como próximo.</p></div></div>
        <label className="w-full sm:w-72"><span className="sr-only">Buscar chamados</span><input className="input" placeholder="Buscar por assunto, escola ou INEP..." value={search} onChange={(event) => setSearch(event.target.value)}/></label>
      </div>
      <div className="grid items-start gap-4 md:grid-cols-2">
        {COLUMNS.map((column) => {
          const Icon = column.icon; const items = grouped[column.key] || [];
          return <section key={column.key} className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-900/70">
            <header className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"><div className="flex items-center gap-2"><span className={`grid h-8 w-8 place-items-center rounded-lg ${column.color === 'amber' ? 'bg-amber-100 text-amber-800' : column.color === 'blue' ? 'bg-blue-100 text-blue-800' : 'bg-emerald-100 text-emerald-800'}`}><Icon size={16}/></span><div><h2 className="text-sm font-bold">{column.title}</h2><p className="text-[10px] text-slate-500">{column.hint}</p></div></div><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">{items.length}</span></header>
            <div className="max-h-[68vh] min-h-32 space-y-3 overflow-y-auto p-3">
              {items.length ? items.map((ticket, index) => <TicketCard key={ticket._id} ticket={ticket} readOnly={isAdmin} columnKey={column.key} next={column.key === 'aberto' && index === 0} onOpen={() => { setSelected(ticket); navigate(`/atendimento-gestorweb/chamados/${ticket._id}`); }} onStart={() => changeStatus(ticket, 'em_atendimento')} onArchive={() => archiveTicket(ticket)} busy={busy}/>) : <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 px-4 py-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900/50">{column.key === 'aberto' ? 'Nenhum chamado novo aguardando.' : column.key === 'em_andamento' ? 'Nenhum atendimento em andamento.' : 'Ainda não há chamados resolvidos.'}</div>}
            </div>
          </section>;
        })}
      </div>
    </>}

    {tab === 'resolved' && <section className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div><h2 className="text-lg font-bold text-slate-900 dark:text-white">Chamados encerrados</h2><p className="mt-1 text-xs text-slate-500">Os chamados concluídos ficam separados da fila ativa.</p></div>
        <label className="w-full sm:w-72"><span className="sr-only">Buscar chamados resolvidos</span><input className="input" placeholder="Buscar nos chamados resolvidos..." value={search} onChange={(event) => setSearch(event.target.value)}/></label>
      </header>
      {grouped.resolvido.length ? <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">{grouped.resolvido.map((ticket) => <TicketCard key={ticket._id} ticket={ticket} readOnly={isAdmin} columnKey="resolved" next={false} onOpen={() => { setSelected(ticket); navigate(`/atendimento-gestorweb/chamados/${ticket._id}`); }} onStart={() => {}} onArchive={() => archiveTicket(ticket)} busy={busy}/>)}</div> : <div className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"><Empty title="Nenhum chamado encerrado" text={search ? 'Não encontramos chamados encerrados com essa busca.' : 'Chamados encerrados aparecerão aqui.'}/></div>}
    </section>}

    {tab === 'enrollments' && <div className="space-y-3">{enrollments.filter((item) => item.status !== 'rejected').length ? enrollments.filter((item) => item.status !== 'rejected').map((item) => {
      const statusLabel = item.status === 'pending_review' ? 'Aguardando análise' : item.status === 'pending_activation' ? 'Aguardando ativação' : item.status === 'active' ? 'Acesso ativo' : 'Acesso bloqueado';
      const statusClass = item.status === 'pending_review' ? 'bg-amber-100 text-amber-800' : item.status === 'active' ? 'bg-emerald-100 text-emerald-800' : item.status === 'blocked' ? 'bg-rose-100 text-rose-800' : 'bg-blue-100 text-blue-800';
      return <article key={item._id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-2"><h2 className="font-bold text-slate-900 dark:text-white">{item.school?.name || 'Escola'}</h2><span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold dark:bg-slate-800">INEP {item.inep}</span><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${statusClass}`}>{statusLabel}</span></div><p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-200">{item.fullName}{item.position ? ` · ${item.position}` : ''}</p><p className="mt-1 text-xs text-slate-500">WhatsApp: {item.phone} · Solicitado {stamp(item.createdAt)}</p>{item.status === 'pending_activation' && <p className="mt-2 text-xs text-blue-700 dark:text-blue-300">Código emitido anteriormente expira {stamp(item.activationCodeExpiresAt)}. Gere outro se necessário.</p>}{item.status === 'blocked' && <p className="mt-2 text-xs text-rose-700 dark:text-rose-300">Acesso bloqueado pela equipe. O responsável não consegue entrar nem ativar a conta.</p>}</div><div className="flex flex-wrap gap-2">{item.status === 'blocked' ? null : item.status === 'pending_review' ? <><button disabled={busy} onClick={() => approve(item)} className="btn-primary"><Check size={15}/> Conferi e gerar código</button><button disabled={busy} onClick={() => reject(item)} className="btn-ghost text-rose-600"><X size={15}/> Recusar</button></> : <button disabled={busy} onClick={() => approve(item)} className="btn-secondary"><RefreshCw size={14}/>{item.status === 'active' ? 'Redefinir acesso' : 'Gerar novo código'}</button>}{isAdmin && <><button disabled={busy} onClick={() => toggleEnrollmentBlock(item)} className={item.status === 'blocked' ? 'btn-secondary' : 'btn-ghost text-rose-700 dark:text-rose-300'}>{item.status === 'blocked' ? <><UnlockKeyhole size={15}/> Desbloquear</> : <><LockKeyhole size={15}/> Bloquear acesso</>}</button><button disabled={busy} onClick={() => deleteEnrollment(item)} className="btn-ghost text-rose-700 dark:text-rose-300"><Trash2 size={15}/> Excluir cadastro</button></>}</div></div></article>;
    }) : <Empty title="Nenhum cadastro escolar" text="Novas solicitações de acesso das escolas aparecerão aqui."/>}</div>}

    {tab === 'archive' && <section className="space-y-4"><div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100"><b>Chamados excluídos ficam guardados.</b> Administradores podem consultar o histórico; somente o técnico responsável pode restaurar ou apagar o chamado.</div>{archivedTickets.length ? archivedTickets.map((ticket) => <article key={ticket._id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-4"><button onClick={() => navigate(`/atendimento-gestorweb/chamados/${ticket._id}`)} className="min-w-0 flex-1 text-left"><span className="font-mono text-[10px] font-bold text-blue-700 dark:text-blue-300">{ticket.number}</span><h2 className="mt-1 truncate text-sm font-bold text-slate-900 dark:text-white">{ticket.subject}</h2><p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{ticket.school?.name} · INEP {ticket.school?.inep}</p><p className="mt-1 text-[10px] text-slate-500">Movido para excluídos {stamp(ticket.archivedAt)}{ticket.archivedBy?.name ? ` por ${ticket.archivedBy.name}` : ''}</p></button><div className="flex flex-wrap gap-2"><button disabled={busy} onClick={() => navigate(`/atendimento-gestorweb/chamados/${ticket._id}`)} className="btn-secondary">Ver histórico</button>{!isAdmin && <><button disabled={busy} onClick={() => restoreTicket(ticket)} className="btn-secondary"><RotateCcw size={15}/> Restaurar</button><button disabled={busy} onClick={() => permanentlyDeleteTicket(ticket)} className="btn-danger"><Trash2 size={15}/> Apagar definitivamente</button></>}</div></div></article>) : <Empty title="Nenhum chamado excluído" text="Chamados que você arquivar aparecerão aqui."/>}</section>}

    {tab === 'reports' && <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-bold">Relatório de atendimento</h2><p className="mt-1 text-xs text-slate-500">Chamados recebidos por período, situação e escola.</p></div><button disabled={!report} onClick={exportReport} className="btn-secondary"><FileText size={15}/> Exportar CSV</button></div>
      <div className="flex flex-wrap items-end gap-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60"><label className="text-xs font-semibold">De<input type="date" className="input mt-1" value={reportFrom} onChange={(e) => setReportFrom(e.target.value)}/></label><label className="text-xs font-semibold">Até<input type="date" className="input mt-1" value={reportTo} onChange={(e) => setReportTo(e.target.value)}/></label><button disabled={busy} onClick={loadReport} className="btn-primary"><CalendarDays size={15}/>{busy ? 'Gerando...' : 'Atualizar relatório'}</button></div>
      {report ? <><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5"><Metric label="Total recebido" value={report.total}/><Metric label="Em aberto" value={report.byStatus.aberto}/><Metric label="Em andamento" value={report.byStatus.em_atendimento + report.byStatus.aguardando_escola}/><Metric label="Chamado encerrado" value={report.byStatus.resolvido}/><Metric label="Média até resolução" value={`${report.averageResolutionHours} h`}/></div><div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800"><div className="border-b border-slate-200 p-4 dark:border-slate-800"><h3 className="text-sm font-bold">Chamados por escola</h3><p className="mt-1 text-xs text-slate-500">Até 20 escolas com mais solicitações no período.</p></div>{report.bySchool.length ? <div className="overflow-x-auto"><table className="table-modern"><thead><tr><th>Escola</th><th>INEP</th><th>Chamados</th></tr></thead><tbody>{report.bySchool.map((item) => <tr key={item.inep || item.school}><td>{item.school || 'Escola não identificada'}</td><td>{item.inep || '—'}</td><td>{item.count}</td></tr>)}</tbody></table></div> : <p className="p-5 text-sm text-slate-500">Nenhum chamado no período escolhido.</p>}</div></> : <div className="py-10 text-center text-sm text-slate-500">{busy ? 'Carregando relatório...' : 'Selecione o período e gere o relatório.'}</div>}
    </section>}

    {activation && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4" role="dialog" aria-modal="true" aria-labelledby="activation-send-title"><section className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900"><div className="mb-4 grid h-11 w-11 place-items-center rounded-xl bg-emerald-100 text-emerald-700"><MessageCircle size={20}/></div><h2 id="activation-send-title" className="text-lg font-bold">Cadastro conferido — código pronto</h2><p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">A mensagem será aberta no WhatsApp já preenchida. Confira o destinatário e toque em <b>Enviar</b> no WhatsApp; o sistema não consegue confirmar se a mensagem foi enviada.</p><div className="my-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-700 dark:bg-slate-800"><p><b>Escola:</b> {activation.account.school?.name} · INEP {activation.account.inep}</p><p className="mt-1"><b>Responsável:</b> {activation.account.fullName}</p><p className="mt-1"><b>WhatsApp:</b> {activation.phone}</p><p className="mt-2 text-amber-800 dark:text-amber-300">O código expira em {activation.expiresInMinutes} minutos e só pode ser usado uma vez.</p></div><div className="flex flex-wrap gap-2"><a href={activation.whatsappUrl} target="_blank" rel="noopener noreferrer" onClick={() => toast('Confira o número e envie a mensagem pelo WhatsApp.', { icon: '💬' })} className="btn-primary flex-1 justify-center"><MessageCircle size={16}/> Abrir WhatsApp e enviar</a><button onClick={copyActivationMessage} className="btn-secondary"><Copy size={15}/> Copiar mensagem</button></div><p className="mt-3 text-[11px] leading-5 text-slate-500">Se o WhatsApp não abrir, copie a mensagem e cole na conversa do número confirmado. O código não é mostrado nesta tela.</p><button onClick={() => setActivation(null)} className="mt-4 w-full rounded-lg border border-slate-200 py-2.5 text-sm font-semibold dark:border-slate-700">Fechar</button></section></div>}
  </div>;
}

function TicketCard({ ticket, readOnly, columnKey, next, onOpen, onStart, onArchive, busy }) {
  const reopened = columnKey === 'em_andamento' && ticket.status === 'aberto';
  const awaitingTechnician = isAwaitingTechnicianReply(ticket);
  const canStart = ticket.status === 'aberto' && (next || reopened);
  return <article className={`rounded-xl border bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:bg-slate-950/40 ${next ? 'border-amber-400 ring-2 ring-amber-200 dark:ring-amber-900/50' : 'border-slate-200 dark:border-slate-700'}`}>
    <button onClick={onOpen} className="block w-full text-left"><div className="flex items-start justify-between gap-2"><span className="font-mono text-[10px] font-bold text-blue-700 dark:text-blue-300">{ticket.number}</span>{next ? <span className="rounded-full bg-amber-100 px-2 py-1 text-[9px] font-extrabold uppercase tracking-wide text-amber-900">Próximo atendimento</span> : <span className={`rounded-full px-2 py-1 text-[9px] font-bold ${reopened || awaitingTechnician ? 'bg-violet-100 text-violet-800' : STATUS_STYLE[ticket.status]}`}>{awaitingTechnician ? 'Aguardando resposta do técnico' : reopened ? 'Retorno recebido' : STATUS_LABELS[ticket.status]}</span>}</div><h3 className="mt-2 line-clamp-2 text-sm font-bold text-slate-900 dark:text-white">{ticket.subject}</h3><p className="mt-2 truncate text-xs font-medium text-slate-700 dark:text-slate-200">{ticket.school?.name || 'Escola'} <span className="text-slate-400">· INEP {ticket.school?.inep || '—'}</span></p><p className="mt-2 flex items-center gap-1.5 text-[10px] text-slate-500"><Clock3 size={12}/> Chegou {stamp(ticket.createdAt)}</p><p className="mt-1 truncate text-[10px] text-slate-500">{ticket.module}{ticket.assignedTo?.name ? ` · ${ticket.assignedTo.name}` : ''}</p>{ticket.attachments?.length > 0 && <p className="mt-2 inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-800 dark:bg-blue-950/40 dark:text-blue-200"><Paperclip size={11}/>{ticket.attachments.length} anexo(s)</p>}{(ticket.status === 'aguardando_escola' || awaitingTechnician) && <p className={`mt-2 rounded-lg px-2.5 py-1.5 text-[10px] font-semibold ${awaitingTechnician ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/40 dark:text-blue-200' : 'bg-violet-50 text-violet-800 dark:bg-violet-950/40 dark:text-violet-200'}`}>{awaitingTechnician ? 'Aguardando resposta do técnico' : 'Aguardando resposta da escola'}</p>}</button>
    <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800"><button onClick={onOpen} className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 dark:text-blue-300">Ver chamado <ChevronRight size={14}/></button><div className="flex items-center gap-2">{!readOnly && <><button title="Mover para excluídos" aria-label={`Mover ${ticket.number} para excluídos`} disabled={busy} onClick={onArchive} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2 py-1.5 text-[10px] font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/30"><Archive size={13}/> Excluir</button>{canStart && <button onClick={onStart} className="rounded-lg bg-blue-700 px-2.5 py-1.5 text-[10px] font-bold text-white hover:bg-blue-800">Iniciar atendimento</button>}</>}</div></div>
  </article>;
}

function TicketDetailPage({ ticket, busy, readOnly, reply, setReply, requestsSchoolClosure, setRequestsSchoolClosure, staffAttachment, setStaffAttachment, onStatus, onStart, onCloseTicket, onCloseConversation, onReply, onArchive }) {
  if (!ticket) return <div className="mx-auto grid min-h-[55vh] max-w-3xl place-items-center rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900"><div><div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-blue-700 border-t-transparent"/><p className="text-sm font-semibold">Carregando o atendimento...</p></div></div>;
  const linkedAttachmentIds = new Set((ticket.messages || []).map((message) => message.attachmentId?.toString()).filter(Boolean));
  const looseAttachments = (ticket.attachments || []).filter((file) => !linkedAttachmentIds.has(file._id?.toString()));

  return <div className="mx-auto max-w-7xl space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
      <div className="min-w-0"><div className="mb-2 flex flex-wrap items-center gap-2"><span className="font-mono text-xs font-bold text-blue-700 dark:text-blue-300">{ticket.number}</span><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${ticket.archivedAt ? 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-100' : STATUS_STYLE[ticket.status]}`}>{ticket.archivedAt ? 'Excluído' : STATUS_LABELS[ticket.status]}</span></div><h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">{ticket.subject}</h1><p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{ticket.school?.name || 'Escola'} <span className="mx-1 text-slate-400">·</span> INEP {ticket.school?.inep || '—'}</p></div>
      {readOnly ? <span className={`rounded-full px-3 py-2 text-xs font-bold ${ticket.archivedAt ? 'bg-slate-200 text-slate-700' : STATUS_STYLE[ticket.status]}`}>{ticket.archivedAt ? 'Excluído' : STATUS_LABELS[ticket.status]} · somente leitura</span> : <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto"><label className="sr-only" htmlFor="support-ticket-status">Situação do chamado</label><select id="support-ticket-status" className="input min-w-48" value={ticket.status} disabled={busy || Boolean(ticket.archivedAt)} onChange={(event) => onStatus(event.target.value)}><option value="aberto">Em aberto</option><option value="em_atendimento">Em andamento</option><option value="aguardando_escola">Aguardando resposta da escola</option><option value="resolvido">Resolvido</option></select>{!ticket.archivedAt && ticket.status === 'aberto' && <button disabled={busy} onClick={onStart} className="btn-primary whitespace-nowrap"><Clock3 size={15}/> Iniciar atendimento</button>}{!ticket.archivedAt && <button disabled={busy} onClick={onArchive} className="btn-secondary whitespace-nowrap"><Archive size={15}/> Mover para excluídos</button>}</div>}
    </header>
    {ticket.archivedAt && <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100"><b>Este chamado está guardado em Excluídos.</b> O histórico e os anexos permanecem preservados; somente o técnico responsável pode restaurar ou apagar permanentemente.</div>}

    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
      <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800 sm:px-6"><h2 className="text-base font-bold text-slate-900 dark:text-white">Conversa do atendimento</h2><p className="mt-1 text-xs text-slate-500">Histórico das mensagens entre a escola e a equipe.</p></div>
        <div className="space-y-5 bg-slate-50/70 px-4 py-5 dark:bg-slate-950/20 sm:px-6 sm:py-7">{(ticket.messages || []).map((message) => {
          const fromStaff = message.authorType === 'staff';
          const attachment = ticket.attachments?.find((file) => file._id?.toString() === message.attachmentId?.toString());
          const displayText = /^Anexou o arquivo:/i.test(message.text || '') ? '' : message.text;
          return <div key={message._id} className={`flex ${fromStaff ? 'justify-end' : 'justify-start'}`}><article className={`w-full max-w-[92%] rounded-2xl border px-4 py-4 shadow-sm sm:max-w-[85%] sm:px-5 ${fromStaff ? 'border-blue-200 bg-blue-50 dark:border-blue-900 dark:bg-blue-950/40' : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'}`}><div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-black/[.06] pb-2.5 dark:border-white/[.08]"><div className="flex flex-wrap items-center gap-2"><b className="text-sm font-bold text-slate-900 dark:text-white">{message.authorName}</b>{fromStaff && <span className="rounded-md bg-blue-700 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-white">Equipe</span>}</div><time className="text-[11px] text-slate-500">{stamp(message.createdAt)}</time></div>{displayText && <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-slate-700 dark:text-slate-200 sm:text-[15px]">{displayText}</p>}{attachment && <SupportAttachmentPreview file={attachment} client={api} endpoint={`/school-support/staff/tickets/${ticket._id}/attachments/${attachment._id}`}/>}</article></div>;
        })}</div>
        {looseAttachments.length > 0 && <div className="border-t border-slate-100 px-5 py-4 dark:border-slate-800 sm:px-6"><h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">Anexos</h3><div className="flex flex-wrap gap-3">{looseAttachments.map((file) => <SupportAttachmentPreview key={file._id} file={file} client={api} endpoint={`/school-support/staff/tickets/${ticket._id}/attachments/${file._id}`}/>)}</div></div>}
        {ticket.status === 'resolvido' && ticket.resolvedBy === 'school' ? !readOnly && !ticket.archivedAt && <div className="sticky bottom-2 z-10 border-t border-emerald-100 bg-white/95 p-4 shadow-[0_-8px_24px_rgba(15,23,42,.06)] backdrop-blur dark:border-emerald-900/50 dark:bg-slate-900/95 sm:p-5"><p className="mb-3 text-sm text-emerald-800 dark:text-emerald-300">A escola encerrou este chamado. Feche a conversa para voltar à área de atendimento GestorWeb.</p><button type="button" disabled={busy} onClick={onCloseConversation} className="btn-primary w-full justify-center"><CheckCircle2 size={16}/>{busy ? 'Fechando...' : 'Fechar conversa'}</button></div> : !readOnly && !ticket.archivedAt && <form onSubmit={onReply} className="sticky bottom-2 z-10 border-t border-slate-100 bg-white/95 p-4 shadow-[0_-8px_24px_rgba(15,23,42,.06)] backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 sm:p-5"><label className="mb-2 block text-sm font-bold text-slate-800 dark:text-slate-100" htmlFor="support-reply">Responder à escola</label><textarea id="support-reply" lang="pt-BR" spellCheck={true} autoCorrect="on" autoCapitalize="sentences" className="input resize-y text-sm leading-6" rows={4} maxLength={5000} value={reply} onChange={(event) => { const value = autoCorrectPtBr(event.target.value); setReply(value); if (!value.trim()) setRequestsSchoolClosure(false); }} placeholder="Escreva uma resposta clara para a escola..."/><PtBrGrammarSuggestion text={reply} onApply={setReply}/><div className="mt-3 flex flex-wrap items-center gap-2"><label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"><Paperclip size={14}/> Anexar arquivo<input key={staffAttachment?.name || 'empty'} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={(event) => setStaffAttachment(event.target.files?.[0] || null)}/></label>{staffAttachment && <span className="max-w-56 truncate text-[11px] text-slate-500">{staffAttachment.name}</span>}<button type="button" disabled={busy} onClick={() => { if (reply.trim() && !window.confirm('Substituir o texto atual pela mensagem final pronta?')) return; setReply(FINAL_RESPONSE_TEMPLATE); setRequestsSchoolClosure(true); }} className="btn-secondary"><MessageCircle size={14}/> Mensagem final</button></div><div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="text-[11px] text-slate-500">A mensagem e o anexo serão registrados no histórico do chamado.</p><button disabled={busy || (!reply.trim() && !staffAttachment)} className="btn-primary px-5"><Send size={15}/>{busy ? 'Enviando...' : 'Enviar'}</button></div></form>}
      </section>

      <aside className="space-y-4 xl:sticky xl:top-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"><h2 className="text-sm font-bold text-slate-900 dark:text-white">Resumo do chamado</h2><div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800"><DetailInfo label="Escola" value={ticket.school?.name}/><DetailInfo label="INEP" value={ticket.school?.inep}/><DetailInfo label="Módulo" value={ticket.module}/><DetailInfo label="Tipo" value={CATEGORY_LABEL[ticket.category] || ticket.category}/><DetailInfo label="Recebido" value={stamp(ticket.createdAt)}/><DetailInfo label="Última atualização" value={stamp(ticket.updatedAt)}/></div></section>
        <section className="rounded-2xl border border-blue-100 bg-blue-50/70 p-5 dark:border-blue-900/60 dark:bg-blue-950/20"><div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white"><Clock3 size={16} className="text-blue-700 dark:text-blue-300"/> Responsável pelo atendimento</div><p className="mt-2 text-sm text-slate-700 dark:text-slate-200">{ticket.assignedTo?.name || (ticket.status === 'aberto' ? 'Ainda não assumido' : 'Equipe de atendimento')}</p>{ticket.queueEnteredAt && <p className="mt-2 text-[11px] text-slate-500">Na fila desde {stamp(ticket.queueEnteredAt)}</p>}</section>
        {!readOnly && <button onClick={onCloseTicket} disabled={busy || Boolean(ticket.archivedAt) || ticket.status === 'resolvido'} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 dark:disabled:bg-slate-700 dark:disabled:text-slate-300"><CheckCircle2 size={17}/>{ticket.status === 'resolvido' ? 'Chamado encerrado' : 'Encerrar chamado'}</button>}
      </aside>
    </div>
  </div>;
}

function DetailInfo({ label, value }) { return <div className="py-3"><p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</p><p className="mt-1 break-words text-sm font-medium text-slate-800 dark:text-slate-200">{value || '—'}</p></div>; }

function TabButton({ active, onClick, icon: Icon, label, count }) { return <button type="button" onClick={onClick} aria-pressed={active} className={active ? 'btn-primary' : 'btn-secondary'}><Icon size={16}/>{label}{count !== undefined && <span className="rounded-full px-2 py-0.5 text-[10px]" style={active ? { backgroundColor: 'color-mix(in srgb, rgb(var(--brand-on-primary)) 20%, transparent)' } : { backgroundColor: 'var(--app-muted-surface)', color: 'var(--app-muted-text)' }}>{count}</span>}</button>; }
function Metric({ label, value }) { return <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50"><p className="text-[11px] font-semibold text-slate-500">{label}</p><p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">{value}</p></div>; }
function Empty({ title, text }) { return <div className="grid justify-items-center px-5 py-12 text-center"><span className="grid h-11 w-11 place-items-center rounded-xl bg-slate-100 text-slate-500"><FileText size={20}/></span><b className="mt-3 text-sm">{title}</b><p className="mt-1 max-w-xs text-xs leading-5 text-slate-500">{text}</p></div>; }
