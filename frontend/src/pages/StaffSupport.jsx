import { useCallback, useEffect, useState } from 'react';
import { Check, ChevronRight, Clock3, Copy, ExternalLink, FileText, Inbox, Link2, MessageCircle, Paperclip, RefreshCw, Send, ShieldCheck, UserCheck, X } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';

const STATUSES = [['aberto', 'Aberto'], ['em_atendimento', 'Em atendimento'], ['aguardando_escola', 'Aguardando escola'], ['resolvido', 'Resolvido']];
const STATUS_BADGE = { aberto: 'bg-amber-100 text-amber-800', em_atendimento: 'bg-blue-100 text-blue-800', aguardando_escola: 'bg-violet-100 text-violet-800', resolvido: 'bg-emerald-100 text-emerald-800' };
const stamp = (date) => date ? new Date(date).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
const getError = (err, fallback) => err.response?.data?.message || fallback;

export default function StaffSupport() {
  const [tab, setTab] = useState('tickets');
  const [enrollments, setEnrollments] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState(null);
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [activation, setActivation] = useState(null);

  const load = useCallback(async () => {
    const [enrollmentResponse, ticketResponse] = await Promise.all([
      api.get('/school-support/staff/enrollments'),
      api.get('/school-support/staff/tickets', { params: filter ? { status: filter } : {} }),
    ]);
    setEnrollments(enrollmentResponse.data.items || []);
    setTickets(ticketResponse.data.items || []);
    setSelected((previous) => previous ? (ticketResponse.data.items || []).find((item) => item._id === previous._id) || null : null);
  }, [filter]);
  useEffect(() => { load().catch((err) => toast.error(getError(err, 'Não foi possível carregar o atendimento GestorWeb.'))); }, [load]);

  async function approve(item) {
    setBusy(true);
    try { const { data } = await api.post(`/school-support/staff/enrollments/${item._id}/approve`); setActivation(data); await load(); }
    catch (err) { toast.error(getError(err, 'Não foi possível aprovar o cadastro.')); }
    finally { setBusy(false); }
  }
  async function reject(item) {
    if (!window.confirm(`Recusar o cadastro de ${item.school?.name || item.inep}?`)) return;
    setBusy(true);
    try { await api.post(`/school-support/staff/enrollments/${item._id}/reject`); await load(); toast.success('Cadastro recusado.'); }
    catch (err) { toast.error(getError(err, 'Não foi possível recusar o cadastro.')); }
    finally { setBusy(false); }
  }
  async function copyActivation() {
    try { await navigator.clipboard.writeText(activation.code); toast.success('Código copiado. Envie pelo WhatsApp conferido.'); }
    catch { toast.error('Não foi possível copiar. Selecione e copie o código manualmente.'); }
  }
  async function copySchoolPortalLink() {
    const configuredUrl = import.meta.env.VITE_SCHOOL_PORTAL_URL?.trim();
    const portalUrl = configuredUrl || `${window.location.origin}/portal-escolas`;
    try {
      await navigator.clipboard.writeText(portalUrl);
      toast.success('Link do portal escolar copiado para compartilhar.');
    } catch {
      window.prompt('Copie o link do portal escolar:', portalUrl);
    }
  }
  async function changeStatus(status) {
    if (!selected) return;
    setBusy(true);
    try { const { data } = await api.patch(`/school-support/staff/tickets/${selected._id}/status`, { status }); setSelected(data.ticket); await load(); toast.success('Situação atualizada.'); }
    catch (err) { toast.error(getError(err, 'Não foi possível atualizar a situação.')); }
    finally { setBusy(false); }
  }
  async function sendReply(event) {
    event.preventDefault(); if (!selected || !reply.trim()) return;
    setBusy(true);
    try { const { data } = await api.post(`/school-support/staff/tickets/${selected._id}/messages`, { text: reply }); setSelected(data.ticket); setReply(''); await load(); toast.success('Resposta enviada à escola.'); }
    catch (err) { toast.error(getError(err, 'Não foi possível enviar a resposta.')); }
    finally { setBusy(false); }
  }
  async function openAttachment(file) {
    try {
      const { data } = await api.get(`/school-support/staff/tickets/${selected._id}/attachments/${file._id}`, { responseType: 'blob' });
      const url = URL.createObjectURL(data); window.open(url, '_blank', 'noopener'); setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) { toast.error(getError(err, 'Não foi possível abrir o arquivo.')); }
  }

  return <div className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="mb-1 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.14em] text-blue-700"><ShieldCheck size={14}/> Canal externo das escolas</p><h1 className="text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">Atendimento GestorWeb</h1><p className="mt-1 text-sm text-slate-500">Valide acessos escolares e responda solicitações do portal.</p></div><div className="flex flex-wrap gap-2"><a href={import.meta.env.VITE_SCHOOL_PORTAL_URL?.trim() || `${window.location.origin}/portal-escolas`} target="_blank" rel="noreferrer" className="btn-secondary"><ExternalLink size={15}/> Abrir portal escolar</a><button onClick={copySchoolPortalLink} className="btn-primary"><Link2 size={15}/> Copiar link para escolas</button><button onClick={() => load().catch((e) => toast.error(getError(e, 'Falha ao atualizar.')))} className="btn-secondary"><RefreshCw size={15}/> Atualizar</button></div></header>
    <div className="flex flex-wrap gap-2"><button onClick={() => setTab('tickets')} className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold ${tab === 'tickets' ? 'bg-blue-700 text-white' : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'}`}><Inbox size={16}/> Chamados <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px]">{tickets.length}</span></button><button onClick={() => setTab('enrollments')} className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold ${tab === 'enrollments' ? 'bg-blue-700 text-white' : 'border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'}`}><UserCheck size={16}/> Cadastros pendentes <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] text-amber-900">{enrollments.filter((item) => item.status === 'pending_review').length}</span></button></div>

    {tab === 'enrollments' && <div className="space-y-3">{enrollments.length ? enrollments.map((item) => <article key={item._id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-2"><h2 className="font-bold text-slate-900 dark:text-white">{item.school?.name || 'Escola'}</h2><span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-bold dark:bg-slate-800">INEP {item.inep}</span><span className={`rounded-full px-2 py-1 text-[10px] font-bold ${item.status === 'pending_review' ? 'bg-amber-100 text-amber-800' : item.status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'}`}>{item.status === 'pending_review' ? 'Aguardando análise' : item.status === 'active' ? 'Acesso ativo' : 'Aguardando ativação'}</span></div><p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-200">{item.fullName}{item.position ? ` · ${item.position}` : ''}</p><p className="mt-1 text-xs text-slate-500">WhatsApp: {item.phone} · Solicitado {stamp(item.createdAt)}</p>{item.status === 'pending_activation' && <p className="mt-2 text-xs text-blue-700 dark:text-blue-300">Código enviado anteriormente expira {stamp(item.activationCodeExpiresAt)}. Gere outro se necessário.</p>}</div><div className="flex gap-2">{item.status === 'pending_review' ? <><button disabled={busy} onClick={() => approve(item)} className="btn-primary"><Check size={15}/> Conferi e gerar código</button><button disabled={busy} onClick={() => reject(item)} className="btn-ghost text-rose-600"><X size={15}/> Recusar</button></> : <button disabled={busy} onClick={() => approve(item)} className="btn-secondary"><RefreshCw size={14}/>{item.status === 'active' ? 'Redefinir acesso' : 'Gerar novo código'}</button>}</div></div></article>) : <Empty title="Nenhum cadastro pendente" text="Novas solicitações de acesso das escolas aparecerão aqui."/>}</div>}

    {tab === 'tickets' && <div className="grid gap-4 xl:grid-cols-[minmax(300px,.8fr)_minmax(0,1.5fr)]"><section className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"><div className="flex items-center justify-between gap-3 border-b border-slate-100 p-4 dark:border-slate-800"><div><h2 className="text-sm font-bold">Fila de chamados</h2><p className="mt-1 text-[11px] text-slate-500">{tickets.length} chamados</p></div><select className="input h-9 w-auto min-w-32 py-1.5 text-xs" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="">Todos</option>{STATUSES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></div><div className="max-h-[70vh] overflow-y-auto">{tickets.length ? tickets.map((ticket) => <button key={ticket._id} onClick={() => setSelected(ticket)} className={`w-full border-b border-slate-100 p-4 text-left transition hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50 ${selected?._id === ticket._id ? 'bg-blue-50 dark:bg-blue-950/30' : ''}`}><div className="flex items-start justify-between gap-2"><span className="font-mono text-[10px] font-bold text-blue-700 dark:text-blue-300">{ticket.number}</span><span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${STATUS_BADGE[ticket.status]}`}>{STATUSES.find(([status]) => status === ticket.status)?.[1]}</span></div><p className="mt-1 truncate text-xs font-bold text-slate-900 dark:text-white">{ticket.subject}</p><p className="mt-1 truncate text-[10px] text-slate-500">{ticket.school?.name} · INEP {ticket.school?.inep}</p><p className="mt-1 text-[10px] text-slate-400">{ticket.module} · {stamp(ticket.updatedAt)}</p></button>) : <Empty title="Fila vazia" text="Ainda não há chamados escolares."/>}</div></section>
      <section className="min-h-[460px] overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">{selected ? <><header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 dark:border-slate-800 sm:p-5"><div><p className="font-mono text-[10px] font-bold text-blue-700 dark:text-blue-300">{selected.number} · {selected.school?.name} ({selected.school?.inep})</p><h2 className="mt-1 text-base font-bold text-slate-900 dark:text-white">{selected.subject}</h2><p className="mt-1 text-[11px] text-slate-500">{selected.module} · {selected.category} · Prioridade {selected.priority}</p></div><select aria-label="Atualizar situação" className="input h-10 w-auto min-w-44 py-1.5 text-xs" value={selected.status} disabled={busy} onChange={(e) => changeStatus(e.target.value)}>{STATUSES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></header><div className="max-h-[48vh] space-y-3 overflow-y-auto bg-slate-50/60 p-4 dark:bg-slate-950/20 sm:p-5">{(selected.messages || []).map((message) => <article key={message._id} className={`max-w-[92%] rounded-xl border p-3 ${message.authorType === 'staff' ? 'ml-auto border-blue-200 bg-blue-50 dark:border-blue-900 dark:bg-blue-950/30' : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'}`}><div className="flex flex-wrap items-center justify-between gap-2"><b className="text-xs text-slate-800 dark:text-slate-100">{message.authorName}{message.authorType === 'staff' && <span className="ml-2 rounded bg-blue-700 px-1.5 py-0.5 text-[9px] text-white">EQUIPE</span>}</b><time className="text-[10px] text-slate-500">{stamp(message.createdAt)}</time></div><p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700 dark:text-slate-200">{message.text}</p></article>)}</div>{selected.attachments?.length > 0 && <div className="flex flex-wrap gap-2 border-t border-slate-100 px-4 py-3 dark:border-slate-800">{selected.attachments.map((file) => <button key={file._id} onClick={() => openAttachment(file)} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-[11px] dark:border-slate-700"><Paperclip size={13}/>{file.name}</button>)}</div>}<form onSubmit={sendReply} className="border-t border-slate-100 p-4 dark:border-slate-800 sm:p-5"><label className="mb-2 block text-xs font-bold">Responder à escola</label><textarea className="input resize-y" rows={4} maxLength={5000} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Escreva uma resposta..." required/><div className="mt-3 flex justify-end"><button disabled={busy || !reply.trim()} className="btn-primary"><Send size={15}/>{busy ? 'Enviando...' : 'Enviar resposta'}</button></div></form></> : <div className="grid min-h-[460px] place-items-center p-6"><Empty title="Selecione um chamado" text="Escolha um chamado da fila para consultar o histórico e responder à escola."/></div>}</section></div>}

    {activation && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4" role="dialog" aria-modal="true"><section className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"><div className="mb-4 grid h-11 w-11 place-items-center rounded-xl bg-emerald-100 text-emerald-700"><MessageCircle size={20}/></div><h2 className="text-lg font-bold">Cadastro conferido</h2><p className="mt-2 text-sm leading-6 text-slate-600">Envie este código ao WhatsApp confirmado do responsável. O código é de uso único e expira em 30 minutos.</p><p className="mt-3 text-xs text-slate-500">Escola: <b>{activation.account.school?.name}</b> · {activation.phone}</p><div className="my-5 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-4"><span className="font-mono text-2xl font-extrabold tracking-[.3em] text-blue-800">{activation.code}</span><button onClick={copyActivation} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white"><Copy size={14}/> Copiar</button></div><p className="mb-4 text-[11px] text-slate-500">O código será exibido somente agora. Se fechar sem copiar, gere um novo código na lista de cadastros pendentes.</p><button onClick={() => setActivation(null)} className="w-full rounded-lg border border-slate-200 py-2.5 text-sm font-semibold">Fechar</button></section></div>}
  </div>;
}
function Empty({ title, text }) { return <div className="grid justify-items-center px-5 py-12 text-center"><span className="grid h-11 w-11 place-items-center rounded-xl bg-slate-100 text-slate-500"><FileText size={20}/></span><b className="mt-3 text-sm">{title}</b><p className="mt-1 max-w-xs text-xs leading-5 text-slate-500">{text}</p></div>; }
