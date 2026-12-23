import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, CheckCircle2, ChevronRight, Clock3, FileText, HelpCircle,
  LogIn, LogOut, MessageCircle, Paperclip, Plus, Search, Send, ShieldCheck,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api, { resolveSchoolPortalAssetUrl } from '../services/schoolPortalApi';
import SupportAttachmentPreview from '../components/SupportAttachmentPreview';
import PtBrGrammarSuggestion from '../components/PtBrGrammarSuggestion';
import PasswordInput from '../components/PasswordInput';
import { autoCorrectPtBr } from '../utils/ptBrAutoCorrect';

const STATUS = {
  aberto: ['Aberto', 'bg-amber-100 text-amber-800'],
  em_atendimento: ['Em atendimento', 'bg-blue-100 text-blue-800'],
  aguardando_escola: ['Aguardando sua resposta', 'bg-violet-100 text-violet-800'],
  resolvido: ['Chamado encerrado', 'bg-emerald-100 text-emerald-800'],
};
const emptyTicket = { subject: '', module: '', category: 'duvida', description: '' };
const GESTORWEB_MODULE_GROUPS = [
  { title: 'Acadêmico', modules: [
    ['academico-escola', 'Escola'], ['academico-quadro-funcional', 'Quadro Funcional'], ['academico-aluno', 'Aluno'],
    ['academico-calendario-escolar', 'Calendário Escolar'], ['academico-central-matriculas', 'Central de Matrículas'],
    ['academico-turmas', 'Turmas'], ['academico-horario-aula', 'Horário de Aula'], ['academico-censo-escolar', 'Censo Escolar'],
    ['academico-historico-escolar', 'Histórico Escolar'], ['academico-docs-relatorios', 'Docs & Relatórios'],
  ] },
  { title: 'Diário de Classe', modules: [
    ['diario-frequencia', 'Frequência'], ['diario-conteudos', 'Conteúdos'], ['diario-ocorrencias', 'Ocorrências'],
    ['diario-notas', 'Notas'], ['diario-conceitos', 'Conceitos'], ['diario-parecer-relatorio', 'Parecer/Relatório'],
  ] },
];
const errorText = (error, fallback) => error.response?.data?.message || fallback;
const dateText = (value) => value ? new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—';

export default function SchoolPortal() {
  const [screen, setScreen] = useState('login');
  const [account, setAccount] = useState(() => { try { return JSON.parse(localStorage.getItem('school_portal_account') || 'null'); } catch { return null; } });
  const [tickets, setTickets] = useState([]);
  const [selected, setSelected] = useState(null);
  const selectedTicketRef = useRef(selected);
  selectedTicketRef.current = selected;
  const [hours, setHours] = useState({ withinHours: false, message: 'Segunda a sexta-feira, das 8h às 12h e das 14h às 18h.' });
  const [branding, setBranding] = useState({ logoUrl: '', appName: 'Atendimento GestorWeb' });
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [login, setLogin] = useState({ inep: '', password: '' });
  const [enroll, setEnroll] = useState({ inep: '', initialPassword: '', fullName: '', phone: '', position: '' });
  const [activate, setActivate] = useState({ inep: '', code: '', password: '', confirm: '' });
  const [form, setForm] = useState(emptyTicket);
  const [reply, setReply] = useState('');
  const [attachment, setAttachment] = useState(null);

  async function loadTickets() {
    const { data } = await api.get('/school-support/portal/tickets');
    setTickets(data.items || []);
  }
  useEffect(() => {
    api.get('/school-support/branding').then(({ data }) => {
      const nextBranding = data.branding || {};
      setBranding({ ...nextBranding, logoUrl: resolveSchoolPortalAssetUrl(nextBranding.logoUrl) });
    }).catch(() => {});
    api.get('/school-support/hours').then(({ data }) => setHours(data)).catch(() => {});
    if (!localStorage.getItem('school_portal_token')) return;
    api.get('/school-support/portal/me').then(async ({ data }) => {
      setAccount(data.account); localStorage.setItem('school_portal_account', JSON.stringify(data.account)); setScreen('home'); await loadTickets();
    }).catch(() => { setAccount(null); localStorage.removeItem('school_portal_account'); });
  }, []);

  useEffect(() => {
    const portalAccountId = account?.id || account?._id;
    if (!portalAccountId || !localStorage.getItem('school_portal_token')) return undefined;
    let active = true;
    let controller;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    async function refreshPortalTicket(event) {
      try {
        const { data } = await api.get('/school-support/portal/tickets');
        const items = data.items || [];
        setTickets(items);
        const selectedNow = selectedTicketRef.current;
        if (selectedNow) {
          const latest = items.find((item) => item._id === selectedNow._id) || null;
          setSelected(latest);
          if (!latest && selectedNow._id === event.ticketId) setScreen((current) => current === 'detail' ? 'home' : current);
        }
      } catch { /* A temporary refresh failure is retried on the next event/reconnect. */ }
    }
    async function connect() {
      while (active) {
        controller = new AbortController();
        try {
          const token = localStorage.getItem('school_portal_token');
          if (!token) return;
          const apiRoot = String(api.defaults.baseURL || '').replace(/\/$/, '');
          const response = await fetch(`${apiRoot}/school-support/portal/events`, {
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
                if (!event.type?.startsWith('ticket.')) continue;
                if (event.type === 'ticket.updated' && event.reason === 'staff-reply') toast('A equipe respondeu ao seu chamado.', { icon: '💬' });
                if (event.type === 'ticket.updated' && event.reason === 'closure-requested') toast('A equipe solicitou sua confirmação para encerrar o chamado.', { icon: '✅' });
                if (event.type === 'ticket.updated' && event.reason === 'staff-attachment') toast('A equipe enviou um anexo no chamado.', { icon: '📎' });
                if (event.type === 'ticket.archived') toast('Um chamado foi arquivado pela equipe.', { icon: '📁' });
                void refreshPortalTicket(event);
              } catch { /* Ignore malformed event frames. */ }
            }
          }
        } catch {
          if (active && !controller.signal.aborted) await wait(2000);
        }
        if (active) await wait(400);
      }
    }
    connect();
    return () => { active = false; controller?.abort(); };
  }, [account?.id, account?._id]);

  async function signIn(event) {
    event.preventDefault(); setBusy(true);
    try {
      const { data } = await api.post('/school-support/login', login);
      localStorage.setItem('school_portal_token', data.token); localStorage.setItem('school_portal_account', JSON.stringify(data.account));
      setAccount(data.account); await loadTickets(); setScreen('home'); toast.success(`Bem-vinda(o), ${data.account.school.name}.`);
    } catch (error) { toast.error(errorText(error, 'Não foi possível entrar. Confira o INEP e a senha.')); }
    finally { setBusy(false); }
  }
  async function submitEnrollment(event) {
    event.preventDefault(); setBusy(true);
    try {
      const { data } = await api.post('/school-support/enroll', enroll);
      setEnroll({ ...enroll, initialPassword: '' }); setScreen('login');
      toast.success(data.message, { duration: 7000 });
    } catch (error) { toast.error(errorText(error, 'Não foi possível enviar o cadastro.')); }
    finally { setBusy(false); }
  }
  async function activateAccount(event) {
    event.preventDefault();
    if (activate.password !== activate.confirm) return toast.error('As senhas não coincidem.');
    setBusy(true);
    try {
      const { data } = await api.post('/school-support/activate', { inep: activate.inep, code: activate.code, password: activate.password });
      setActivate({ inep: '', code: '', password: '', confirm: '' }); setLogin({ inep: data.account.inep, password: '' }); setScreen('login'); toast.success(data.message);
    } catch (error) { toast.error(errorText(error, 'Não foi possível ativar o acesso.')); }
    finally { setBusy(false); }
  }
  function signOut() {
    localStorage.removeItem('school_portal_token'); localStorage.removeItem('school_portal_account');
    setAccount(null); setTickets([]); setSelected(null); setScreen('login');
  }
  function beginNewTicket() {
    const pendingClosure = tickets.find((ticket) => ticket.status !== 'resolvido');
    if (pendingClosure) {
      toast.error(`Já existe o chamado ${pendingClosure.number} em andamento. Aguarde a conclusão e o encerramento antes de abrir outro.`);
      return;
    }
    setSelected(null);
    setScreen('new');
  }
  async function createTicket(event) {
    event.preventDefault();
    const pendingClosure = tickets.find((ticket) => ticket.status !== 'resolvido');
    if (pendingClosure) {
      toast.error(`Já existe o chamado ${pendingClosure.number} em andamento. Aguarde a conclusão e o encerramento antes de abrir outro.`);
      setScreen('home');
      return;
    }
    const selectedModule = GESTORWEB_MODULE_GROUPS.flatMap((group) => group.modules).find(([value]) => value === form.module);
    if (!selectedModule) { toast.error('Selecione um módulo do GestorWeb.'); return; }
    setBusy(true);
    try {
      const { data } = await api.post('/school-support/portal/tickets', { ...form, module: selectedModule[0] });
      setTickets((items) => [data.ticket, ...items]); setSelected(data.ticket); setForm(emptyTicket); setScreen('detail');
      if (data.receivedOutsideHours) toast.success('Chamado registrado. A equipe o analisará no próximo horário de atendimento.', { duration: 6000 });
      else toast.success(`Chamado ${data.ticket.number} registrado.`);
    } catch (error) { toast.error(errorText(error, 'Não foi possível abrir o chamado.')); }
    finally { setBusy(false); }
  }
  async function refreshTicket(id = selected?._id) {
    await loadTickets();
    if (!id) return;
    const { data } = await api.get('/school-support/portal/tickets');
    setSelected((data.items || []).find((item) => item._id === id) || null);
  }
  async function sendReply(event) {
    event.preventDefault();
    const text = reply.trim();
    if (!selected || (!text && !attachment)) return;
    setBusy(true);
    let attachmentSent = false;
    try {
      if (attachment) {
        const body = new FormData();
        body.append('file', attachment);
        await api.post(`/school-support/portal/tickets/${selected._id}/attachments`, body);
        attachmentSent = true;
      }
      if (text) await api.post(`/school-support/portal/tickets/${selected._id}/messages`, { text });
      setReply('');
      setAttachment(null);
      await refreshTicket();
      toast.success(text && attachmentSent ? 'Mensagem e anexo enviados.' : text ? 'Resposta enviada.' : 'Anexo enviado.');
    } catch (error) {
      if (attachmentSent) {
        setAttachment(null);
        await refreshTicket().catch(() => {});
      }
      toast.error(errorText(error, 'Não foi possível enviar a mensagem.'));
    }
    finally { setBusy(false); }
  }
  async function closeTicketAsSchool() {
    if (!selected) return;
    setBusy(true);
    try {
      const { data } = await api.post(`/school-support/portal/tickets/${selected._id}/close`);
      setSelected(data.ticket);
      setReply('');
      setAttachment(null);
      await loadTickets();
      setScreen('home');
      toast.success('Chamado encerrado. Se surgir outro problema, você poderá abrir um novo chamado.');
    } catch (error) { toast.error(errorText(error, 'Não foi possível encerrar o chamado.')); }
    finally { setBusy(false); }
  }
  const pendingClosureTicket = tickets.find((ticket) => ticket.status !== 'resolvido');
  const visibleTickets = useMemo(() => tickets.filter((item) => `${item.number} ${item.subject} ${item.module}`.toLowerCase().includes(search.toLowerCase())), [tickets, search]);
  const heading = screen === 'home' ? 'Meus chamados' : screen === 'new' ? 'Novo chamado' : screen === 'detail' ? 'Detalhe do chamado' : screen === 'enroll' ? 'Solicitar acesso' : screen === 'activate' ? 'Ativar acesso' : 'Portal de Atendimento GestorWeb';
  const linkedAttachmentIds = new Set((selected?.messages || []).map((message) => message.attachmentId?.toString()).filter(Boolean));
  const closureRequested = Boolean(selected?.closureRequestedAt && selected.status !== 'resolvido');
  const looseAttachments = (selected?.attachments || []).filter((file) => !linkedAttachmentIds.has(file._id?.toString()));

  return <div data-theme="light" className="school-portal min-h-screen bg-slate-50 text-slate-900" style={{ colorScheme: 'light' }}>
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex min-h-[68px] max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <button type="button" className="flex items-center gap-3 text-left" onClick={() => account && setScreen('home')} aria-label="Início do portal">
          <span className="grid h-10 w-10 place-items-center overflow-hidden rounded-xl bg-white p-1 shadow-sm"><img src={branding.logoUrl || '/navb2.png'} alt="Logo institucional" onError={(event) => { event.currentTarget.src = '/navb2.png'; }} className="h-full w-full object-contain"/></span>
          <span><b className="block text-sm sm:text-base">{branding.appName || 'Atendimento GestorWeb'}</b><small className="text-xs text-slate-500">Portal das escolas</small></span>
        </button>
        {account ? <div className="flex items-center gap-3"><span className="hidden text-right sm:block"><b className="block max-w-56 truncate text-xs">{account.fullName}</b><small className="text-slate-500">INEP {account.inep}</small></span><button type="button" onClick={signOut} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold hover:bg-slate-50"><LogOut size={15}/> Sair</button></div> : <span className="hidden items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1.5 text-[11px] font-semibold text-blue-800 sm:inline-flex"><ShieldCheck size={14}/> Acesso exclusivo às escolas</span>}
      </div>
    </header>

    <main className="mx-auto min-h-[calc(100vh-220px)] max-w-6xl px-4 py-7 sm:px-6 sm:py-9">
      {account ? <>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><p className="mb-1 text-xs text-slate-500">Portal das escolas <span className="mx-1">›</span> {heading}</p><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{heading}</h1><p className="mt-1 text-sm text-slate-500">{account.school?.name} · INEP {account.inep}</p></div>{screen === 'home' && <button onClick={beginNewTicket} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-800"><Plus size={17}/> Novo chamado</button>}</div>
        {!hours.withinHours && <div className="mb-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><Clock3 size={18} className="mt-0.5 shrink-0"/><p><b>Fora do horário de atendimento.</b> Você pode registrar ou acompanhar chamados agora; a equipe responderá no próximo expediente. {hours.message}</p></div>}
        {screen === 'home' && pendingClosureTicket && <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"><b>Já existe um chamado em andamento.</b> Aguarde a equipe concluir o atendimento e encerre o chamado {pendingClosureTicket.number} antes de abrir outro.</div>}
        {screen === 'home' && <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 sm:p-5"><div><h2 className="font-bold">Chamados da escola</h2><p className="mt-1 text-xs text-slate-500">Acompanhe dúvidas e solicitações sobre o GestorWeb.</p></div><label className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500 sm:w-64" placeholder="Buscar chamado..." value={search} onChange={(e) => setSearch(e.target.value)}/></label></div>
          {visibleTickets.length ? <div className="divide-y divide-slate-100">{visibleTickets.map((ticket) => <button type="button" key={ticket._id} onClick={() => { setSelected(ticket); setScreen('detail'); }} className="grid w-full gap-3 px-4 py-4 text-left transition hover:bg-slate-50 sm:grid-cols-[1fr_auto] sm:items-center sm:px-5"><span className="min-w-0"><span className="flex flex-wrap items-center gap-2"><b className="text-xs text-blue-700">{ticket.number}</b><span className="truncate text-sm font-semibold">{ticket.subject}</span></span><span className="mt-1 block text-xs text-slate-500">{ticket.module} · Atualizado {dateText(ticket.updatedAt)}</span></span><span className="flex items-center gap-2"><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${STATUS[ticket.status]?.[1] || 'bg-slate-100 text-slate-700'}`}>{STATUS[ticket.status]?.[0] || ticket.status}</span><ChevronRight size={16} className="text-slate-400"/></span></button>)}</div> : <EmptyState icon={MessageCircle} title="Nenhum chamado ainda" text="Quando abrir uma solicitação, ela aparecerá nesta lista." action={<button onClick={beginNewTicket} className="mt-3 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white">Criar primeiro chamado</button>}/>}
        </div>}
        {screen === 'new' && <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"><button onClick={() => setScreen('home')} className="mb-5 inline-flex items-center gap-2 text-xs font-semibold text-blue-700"><ArrowLeft size={15}/> Voltar aos chamados</button><form onSubmit={createTicket} className="space-y-5"><div><h2 className="text-lg font-bold">Enviar uma solicitação</h2><p className="mt-1 text-xs text-slate-500">Descreva sua dúvida ou dificuldade no GestorWeb.</p></div><div className="grid gap-4 sm:grid-cols-2"><Field label="Módulo do GestorWeb"><select required className="portal-input" value={form.module} onChange={(e) => setForm((current) => ({ ...current, module: e.target.value }))}><option value="" disabled>Selecione um módulo</option>{GESTORWEB_MODULE_GROUPS.map((group) => <optgroup key={group.title} label={group.title}>{group.modules.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</optgroup>)}</select></Field><Field label="Tipo"><select className="portal-input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}><option value="duvida">Dúvida</option><option value="problema">Relatar problema</option><option value="solicitacao">Solicitação</option></select></Field><Field label="Assunto"><input required minLength={5} maxLength={180} lang="pt-BR" spellCheck={true} autoCorrect="on" autoCapitalize="sentences" className="portal-input" placeholder="Resumo do que precisa" value={form.subject} onChange={(e) => setForm({ ...form, subject: autoCorrectPtBr(e.target.value) })}/></Field></div><Field label="Descrição"><textarea required minLength={10} maxLength={5000} rows={7} lang="pt-BR" spellCheck={true} autoCorrect="on" autoCapitalize="sentences" className="portal-input resize-y" placeholder="Explique o que aconteceu e o que você precisa..." value={form.description} onChange={(e) => setForm({ ...form, description: autoCorrectPtBr(e.target.value) })}/><PtBrGrammarSuggestion text={form.description} onApply={(text) => setForm((current) => ({ ...current, description: text }))}/><small className="mt-1 block text-[11px] text-slate-500">Não inclua senhas ou dados pessoais desnecessários.</small></Field><div className="flex justify-end"><button disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"><Send size={16}/>{busy ? 'Enviando...' : 'Enviar chamado'}</button></div></form></div>}
        {screen === 'detail' && selected && <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]"><div className="space-y-4"><button onClick={() => setScreen('home')} className="inline-flex items-center gap-2 text-xs font-semibold text-blue-700"><ArrowLeft size={15}/> Meus chamados</button>{closureRequested && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4"><p className="text-sm font-bold text-emerald-950">A equipe informou que o problema foi resolvido.</p><p className="mt-1 text-xs leading-5 text-emerald-900">Se estiver tudo certo, encerre este chamado. Se ainda precisar de ajuda, responda pela conversa.</p><button type="button" disabled={busy} onClick={closeTicketAsSchool} className="mt-3 inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"><CheckCircle2 size={15}/>{busy ? 'Encerrando...' : 'Encerrar chamado'}</button></div>}<div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4"><div><p className="font-mono text-xs font-bold text-blue-700">{selected.number}</p><h2 className="mt-1 text-lg font-bold">{selected.subject}</h2></div><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${STATUS[selected.status]?.[1] || 'bg-slate-100 text-slate-700'}`}>{STATUS[selected.status]?.[0]}</span></div><div className="mt-4 space-y-4">{(selected.messages || []).map((message) => {
          const attachment = selected.attachments?.find((file) => file._id?.toString() === message.attachmentId?.toString());
          const displayText = /^Anexou o arquivo:/i.test(message.text || '') ? '' : message.text;
          const fromStaff = message.authorType === 'staff';
          return <div key={message._id} className={`flex ${fromStaff ? 'justify-end' : 'justify-start'}`}><article className={`w-full max-w-[92%] rounded-2xl border px-4 py-4 shadow-sm sm:max-w-[85%] sm:px-5 ${fromStaff ? 'border-blue-200 bg-blue-50' : 'border-slate-200 bg-white'}`}><div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-black/[.06] pb-2.5"><div className="flex flex-wrap items-center gap-2"><b className="text-sm font-bold text-slate-900">{message.authorName}</b>{fromStaff && <span className="rounded-md bg-blue-700 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-white">Equipe</span>}</div><time className="text-[11px] text-slate-500">{dateText(message.createdAt)}</time></div>{displayText && <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-slate-700 sm:text-[15px]">{displayText}</p>}{attachment && <SupportAttachmentPreview file={attachment} client={api} endpoint={`/school-support/portal/tickets/${selected._id}/attachments/${attachment._id}`}/>}</article></div>;
        })}</div>{looseAttachments.length > 0 && <div className="mt-4 border-t border-slate-100 pt-4"><h3 className="mb-2 text-xs font-bold">Anexos</h3><div className="flex flex-wrap gap-3">{looseAttachments.map((file) => <SupportAttachmentPreview key={file._id} file={file} client={api} endpoint={`/school-support/portal/tickets/${selected._id}/attachments/${file._id}`}/>)}</div></div>}</div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><form onSubmit={sendReply} className="space-y-3"><label className="block text-xs font-bold">Responder ao chamado<textarea lang="pt-BR" spellCheck={true} autoCorrect="on" autoCapitalize="sentences" className="portal-input mt-2 resize-y" rows={5} maxLength={5000} value={reply} onChange={(e) => setReply(autoCorrectPtBr(e.target.value))} placeholder="Escreva uma resposta ou informação adicional..." required/><PtBrGrammarSuggestion text={reply} onApply={setReply}/></label><div className="flex flex-wrap items-center gap-2"><label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Paperclip size={14}/> Anexar arquivo<input key={attachment?.name || 'empty'} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={(e) => setAttachment(e.target.files?.[0] || null)}/></label>{attachment && <span className="max-w-56 truncate text-[10px] text-slate-500">{attachment.name} · máximo 5 MB</span>}</div><button disabled={busy || (!reply.trim() && !attachment)} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"><Send size={14}/>{busy ? 'Enviando...' : 'Enviar'}</button></form></div></div><aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5"><h3 className="border-b border-slate-100 pb-3 text-xs font-bold uppercase tracking-wide text-slate-500">Detalhes</h3><Info label="Escola" value={account.school?.name}/><Info label="Módulo" value={selected.module}/><Info label="Categoria" value={{ duvida: 'Dúvida', problema: 'Relatar problema', solicitacao: 'Solicitação' }[selected.category]}/><Info label="Criado em" value={dateText(selected.createdAt)}/><Info label="Atualizado em" value={dateText(selected.updatedAt)}/></aside></div>}
      </> : <div className="grid min-h-[65vh] place-items-center"><div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"><div className="mb-6 text-center"><div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-blue-700 text-white"><ShieldCheck size={23}/></div><h1 className="text-2xl font-bold">{heading}</h1><p className="mt-2 text-sm text-slate-500">Acesso exclusivo de responsáveis pelas escolas.</p></div>
        {screen === 'login' && <form onSubmit={signIn} className="space-y-4"><Field label="INEP da escola"><input required inputMode="numeric" pattern="[0-9]{8}" maxLength={8} className="portal-input" placeholder="8 dígitos" value={login.inep} onChange={(e) => setLogin({ ...login, inep: e.target.value.replace(/\D/g, '').slice(0, 8) })}/></Field><Field label="Senha"><PasswordInput required className="portal-input" value={login.password} onChange={(e) => setLogin({ ...login, password: e.target.value })}/></Field><button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 py-3 text-sm font-bold text-white disabled:opacity-60"><LogIn size={16}/>{busy ? 'Entrando...' : 'Entrar no portal'}</button><div className="flex flex-wrap justify-center gap-x-4 gap-y-2 pt-2 text-xs"><button type="button" onClick={() => { setEnroll({ ...enroll, inep: login.inep }); setScreen('enroll'); }} className="font-semibold text-blue-700 hover:underline">Primeiro acesso / solicitar cadastro</button><button type="button" onClick={() => { setActivate({ ...activate, inep: login.inep }); setScreen('activate'); }} className="font-semibold text-blue-700 hover:underline">Ativar acesso</button></div></form>}
        {screen === 'enroll' && <form onSubmit={submitEnrollment} className="space-y-3"><p className="mb-3 rounded-lg bg-blue-50 p-3 text-xs leading-5 text-blue-900">O cadastro será conferido pela equipe antes da liberação. Após a aprovação, você receberá um código temporário pelo WhatsApp informado.</p><Field label="INEP"><input required inputMode="numeric" pattern="[0-9]{8}" maxLength={8} className="portal-input" value={enroll.inep} onChange={(e) => setEnroll({ ...enroll, inep: e.target.value.replace(/\D/g, '').slice(0, 8) })}/></Field><Field label="Senha inicial"><PasswordInput required className="portal-input" value={enroll.initialPassword} onChange={(e) => setEnroll({ ...enroll, initialPassword: e.target.value })}/></Field><Field label="Nome completo do responsável"><input required minLength={5} maxLength={120} className="portal-input" value={enroll.fullName} onChange={(e) => setEnroll({ ...enroll, fullName: e.target.value })}/></Field><Field label="Telefone / WhatsApp com DDD"><input required type="tel" maxLength={25} className="portal-input" placeholder="(91) 99999-9999" value={enroll.phone} onChange={(e) => setEnroll({ ...enroll, phone: e.target.value })}/></Field><Field label="Função na escola (opcional)"><input maxLength={100} className="portal-input" placeholder="Ex.: Secretária escolar" value={enroll.position} onChange={(e) => setEnroll({ ...enroll, position: e.target.value })}/></Field><button disabled={busy} className="w-full rounded-lg bg-blue-700 py-3 text-sm font-bold text-white disabled:opacity-60">{busy ? 'Enviando cadastro...' : 'Enviar para conferência'}</button><button type="button" onClick={() => setScreen('login')} className="w-full py-2 text-xs font-semibold text-blue-700">Voltar ao login</button></form>}
        {screen === 'activate' && <form onSubmit={activateAccount} className="space-y-3"><p className="mb-3 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-900">Informe o código recebido no WhatsApp. Ele é válido por 30 minutos e pode ser usado uma vez.</p><Field label="INEP"><input required inputMode="numeric" pattern="[0-9]{8}" maxLength={8} className="portal-input" value={activate.inep} onChange={(e) => setActivate({ ...activate, inep: e.target.value.replace(/\D/g, '').slice(0, 8) })}/></Field><Field label="Código de ativação"><input required inputMode="numeric" pattern="[0-9]{8}" maxLength={8} className="portal-input font-mono tracking-[.25em]" value={activate.code} onChange={(e) => setActivate({ ...activate, code: e.target.value.replace(/\D/g, '').slice(0, 8) })}/></Field><Field label="Crie sua senha (mínimo 10 caracteres)"><PasswordInput required minLength={10} maxLength={128} className="portal-input" value={activate.password} onChange={(e) => setActivate({ ...activate, password: e.target.value })}/></Field><Field label="Confirme a nova senha"><PasswordInput required minLength={10} maxLength={128} className="portal-input" value={activate.confirm} onChange={(e) => setActivate({ ...activate, confirm: e.target.value })}/></Field><button disabled={busy} className="w-full rounded-lg bg-blue-700 py-3 text-sm font-bold text-white disabled:opacity-60">{busy ? 'Ativando...' : 'Validar código e ativar'}</button><button type="button" onClick={() => setScreen('login')} className="w-full py-2 text-xs font-semibold text-blue-700">Voltar ao login</button></form>}
      </div></div>}
    </main>
    <footer className="border-t border-slate-200 bg-slate-900 text-slate-100"><div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-6"><span className="inline-flex items-center gap-2 font-semibold"><HelpCircle size={16}/> Canal de atendimento GestorWeb</span><span className="text-slate-300">{hours.message}</span></div></footer>
    <style>{`.school-portal{color-scheme:light!important;background:#f8fafc!important;color:#0f172a!important}.school-portal input,.school-portal textarea,.school-portal select{color-scheme:light!important;background-color:#fff!important;color:#0f172a!important}.school-portal input::placeholder,.school-portal textarea::placeholder{color:#94a3b8!important;opacity:1}.portal-input{display:block;width:100%;border:1px solid #cbd5e1;border-radius:.55rem;background:#fff;padding:.65rem .75rem;font-size:.875rem;color:#0f172a;outline:none}.portal-input:focus{border-color:#2563eb;box-shadow:0 0 0 3px rgb(37 99 235 / .13)}.school-portal button:focus-visible,.school-portal input:focus-visible,.school-portal textarea:focus-visible,.school-portal select:focus-visible{outline:3px solid rgb(37 99 235 / .25);outline-offset:2px}`}</style>
  </div>;
}

function Field({ label, children }) { return <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-700">{label}</span>{children}</label>; }
function Info({ label, value }) { return <div className="border-b border-slate-100 py-3 last:border-0"><p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</p><p className="mt-1 text-xs font-medium text-slate-800">{value || '—'}</p></div>; }
function EmptyState({ icon: Icon, title, text, action }) { return <div className="grid justify-items-center px-5 py-16 text-center"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-500"><Icon size={22}/></span><h3 className="mt-4 text-sm font-bold">{title}</h3><p className="mt-1 max-w-sm text-xs leading-5 text-slate-500">{text}</p>{action}</div>; }
