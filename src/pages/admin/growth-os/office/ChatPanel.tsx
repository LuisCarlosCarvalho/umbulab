import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Brain, Check, ChevronDown, ChevronLeft, FileText, Loader2, MessageSquarePlus, Mic, MicOff, Paperclip, Search, Send, Volume2, VolumeX, X } from 'lucide-react';
import { showToast } from '../../../../components/ui/Toast';
import { CoordinatorSpeechController, loadVoicePreferences } from '../utils/coordinatorVoiceEngine';
import { DIRECTOR, SECTOR_KEYS, SECTOR_META, whoIs } from './agentsMeta';
import { MiniMarkdown } from './MiniMarkdown';
import { approveLabel, BRIEF_QUESTIONS, nick, when, type OfficeCall, type OfficeMode, type OfficeOrder, type OfficeState, type OfficeTeam } from './officeApi';
import { btn, ghost, input, plain, primary, STATUS_DOT, STATUS_TEXT } from './officeUi';
import { useMic } from './useMic';

const SECTORS = SECTOR_KEYS.filter((k) => k !== 's01');
const MAX_FILE = 8000;
const threadOf = (o: OfficeOrder) => (o.source === 'routine' ? null : o.target || DIRECTOR);
const splitFile = (t: string) => { const m = /\n\n\[Anexo: ([^\]\n]{1,120})\]\n[\s\S]+$/.exec(t); return m ? { text: t.slice(0, m.index), file: m[1] } : { text: t, file: null }; };
/** Só preferências deste navegador (o que já vi, modo escolhido). Os dados ficam no Supabase. */
const pref = { get: (k: string) => { try { return localStorage.getItem(`umbulab_office_${k}`); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(`umbulab_office_${k}`, v); } catch { /* sem armazenamento */ } } };

/** O que o agente tem para dizer neste momento, ou null enquanto trabalha. */
function spoken(o: OfficeOrder): string | null {
  const review = o.steps.find((s) => s.status === 'review');
  if (o.reply) return o.reply;
  if (review) return o.direct ? review.summary : `${review.title}: ${review.summary || 'pronto para a sua decisão.'}`;
  return o.status === 'completed' ? [...o.steps].reverse().find((s) => s.summary)?.summary || 'Concluído.' : null;
}

export function ChatPanel({ office, team, call, agent, onAgent, onOrder, onKnowledge, interview }: {
  office: OfficeState; team: OfficeTeam | null; call: OfficeCall; /** Diretor, setor ou agente. */ agent: string; onAgent: (k: string) => void; onOrder: (id: string) => void; onKnowledge: () => void; interview: boolean;
}) {
  const [list, setList] = useState<OfficeOrder[] | null>(null);
  const [since, setSince] = useState<string | null>(null);
  const [find, setFind] = useState('');
  const [text, setText] = useState('');
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<OfficeMode>(() => { const m = pref.get('mode'); return m === 'final_only' || m === 'auto' ? m : 'each_step'; });
  const [narrowList, setNarrowList] = useState(false);
  const [aloud, setAloud] = useState(false);
  const missing = BRIEF_QUESTIONS.filter((q) => !office.config.brief[q.field]);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [asking, setAsking] = useState(interview);
  const question = asking && agent === DIRECTOR ? missing.find((q) => !skipped.includes(q.field)) : undefined;
  const mic = useMic((t) => setText((v) => `${v} ${t}`.trim()));
  const end = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const said = useRef(new Set<string>());
  const voice = useMemo(() => new CoordinatorSpeechController(), []);
  useEffect(() => () => voice.stopSpeaking(), [voice]);

  const signature = office.orders.filter((o) => threadOf(o) === agent).map((o) => o.updated_at).join('|');
  const load = useCallback(async () => {
    const r = await call<{ orders: OfficeOrder[]; since: string | null }>('office_chat', { agent });
    return r;
  }, [agent, call]);
  useEffect(() => { setList(null); setFile(null); }, [agent]);
  useEffect(() => {
    let gone = false;
    load().then((r) => { if (!gone) { setList(r.orders); setSince(r.since); pref.set(`seen_${agent}`, new Date().toISOString()); } }).catch((e: Error) => { if (!gone) { setList((l) => l || []); showToast(e.message, 'error'); } });
    return () => { gone = true; };
  }, [load, signature, agent]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [list, question?.field]);

  // Com a voz ligada, lê só o que chegar a partir desse momento.
  const key = (o: OfficeOrder) => `${o.id}:${o.steps.find((s) => s.status === 'review')?.n || o.status}:${o.steps.length}`;
  useEffect(() => {
    if (!list) return;
    for (const o of list) {
      const t = spoken(o);
      if (!t || said.current.has(key(o))) continue;
      said.current.add(key(o));
      if (aloud) voice.speak(t, { ...loadVoicePreferences(), enabled: true }, key(o));
    }
  }, [list, aloud, voice]);

  const send = async () => {
    const t = text.trim();
    if (busy || (!file && t.length < (question ? 2 : 3))) return;
    setBusy(true);
    try {
      if (question) {
        await call('office_save', { config: { brief: { ...office.config.brief, [question.field]: t } } });
        if (missing.filter((q) => !skipped.includes(q.field)).length === 1) { setAsking(false); showToast('Empresa guardada. A equipe já trabalha com estes dados.', 'success'); }
      } else {
        const body = file ? `${t || 'Leia o anexo e diga-me o que fazer com ele.'}\n\n[Anexo: ${file.name.replace(/[[\]\n]/g, ' ').slice(0, 100)}]\n${file.text}` : t;
        const r = await call<{ order: OfficeOrder }>('office_create', { text: body, mode, target: agent === DIRECTOR ? null : agent });
        const to = r.order.target || DIRECTOR;
        if (to !== agent) onAgent(to); else setList((l) => [...(l || []), r.order]);
      }
      setText(''); setFile(null);
    } catch (e) { showToast((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  const pickFile = async (f: File | undefined) => {
    if (!f) return;
    if (!/\.(md|txt|csv)$/i.test(f.name)) { showToast('Anexe um arquivo de texto: .md, .txt ou .csv.', 'error'); return; }
    const t = (await f.text()).trim();
    if (!t || t.length > MAX_FILE) { showToast(t ? 'O arquivo passa de 8.000 caracteres. Divida-o em partes.' : 'O arquivo está vazio.', 'error'); return; }
    setFile({ name: f.name, text: t });
  };
  const restart = async () => { try { await call('office_new_chat', { agent }); const r = await load(); setList(r.orders); setSince(r.since); showToast('Conversa nova. O que aprendeu continua guardado.', 'success'); } catch (e) { showToast((e as Error).message, 'error'); } };

  const w = whoIs(office, agent), m = w.meta;
  const names = office.config.names;
  const called = w.own || (agent === DIRECTOR ? 'o Diretor' : w.agent ? w.role : `o setor ${m.short}`);
  const [openSector, setOpenSector] = useState<string | null>(w.sector);
  useEffect(() => { setOpenSector(w.sector); }, [w.sector]);
  const q = plain(find.trim());
  const match = (k: string) => { const x = whoIs(office, k); return plain(`${x.own} ${x.role} ${x.meta.name} ${x.meta.short}`).includes(q); };
  const sub = w.doing || (w.agent ? [w.own && w.role, agent === DIRECTOR ? 'Divide o trabalho pelos setores' : `Setor ${m.name}`].filter(Boolean).join(' · ') : `${w.team.length} agentes`);
  const example = w.agent && agent !== DIRECTOR ? null : m.example;
  const row = (k: string, inner = false) => {
    const x = whoIs(office, k);
    const mine = office.orders.filter((o) => threadOf(o) === k);
    const waiting = mine.filter((o) => o.status === 'waiting_approval' || o.status === 'failed').length;
    const fresh = k !== agent && mine.some((o) => o.status === 'completed' && o.updated_at > (pref.get(`seen_${k}`) || ''));
    return (
      <button type="button" aria-current={k === agent} onClick={() => { onAgent(k); setNarrowList(false); }} className={`flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left transition ${inner ? 'py-2 pl-4 pr-2' : 'p-2.5'} ${k === agent ? 'bg-white/10' : 'hover:bg-white/[0.06]'}`}>
        {inner ? <span className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[x.status]}`} /> : <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full ring-2" style={{ color: x.meta.color, '--tw-ring-color': x.meta.color } as React.CSSProperties}><x.meta.icon size={16} /><span className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[#081022] ${STATUS_DOT[x.status]}`} /></span>}
        <span className="min-w-0 flex-1"><span className={`block truncate font-bold text-white ${inner ? 'text-[13px]' : 'text-sm'}`}>{x.own || (x.agent && k !== DIRECTOR ? x.role : x.meta.short)}</span><span className="block truncate text-xs text-slate-400">{x.own ? `${x.role} · ` : ''}{x.doing || (k === DIRECTOR ? 'Peça aqui' : inner ? STATUS_TEXT[x.status] : `${x.team.length} agentes`)}</span></span>
        {waiting > 0 ? <span className="min-w-[18px] rounded-full bg-umbu-accent px-1 text-center text-[11px] font-extrabold text-zinc-950">{waiting}</span> : fresh ? <span className="h-2 w-2 rounded-full bg-umbu-neon" title="Resposta nova" /> : null}
      </button>
    );
  };
  const cut = since && list ? list.findIndex((o) => o.created_at >= since) : -1;

  return (
    <div className="flex h-full min-h-0">
      <div className={`${narrowList ? 'flex' : 'hidden'} w-full shrink-0 flex-col border-r border-white/10 md:flex md:w-[280px]`}>
        <div className="space-y-3 p-4 pb-2"><h3 className="text-xl font-extrabold !text-white">Conversas</h3>
          <div className="relative"><Search size={15} className="pointer-events-none absolute left-3 top-3 text-slate-500" /><input aria-label="Buscar agente ou setor" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Buscar agente" className={`${input} !py-2 !pl-9`} /></div></div>
        <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
          {match(DIRECTOR) && <li className="flex">{row(DIRECTOR)}</li>}
          {SECTORS.map((k) => {
            const people = office.agents.filter((a) => a.sector === k && match(a.key));
            if (!people.length) return null;
            const on = Boolean(q) || openSector === k;
            return (
              <li key={k}>
                <div className="flex items-center">{row(k)}<button type="button" aria-expanded={on} aria-label={`Agentes de ${SECTOR_META[k].short}`} onClick={() => setOpenSector(openSector === k ? null : k)} className="shrink-0 rounded-lg p-2.5 text-slate-400 hover:bg-white/10 hover:text-white"><ChevronDown size={15} className={`transition ${on ? 'rotate-180' : ''}`} /></button></div>
                {on && <ul className="ml-4 border-l border-white/10">{people.map((a) => <li key={a.key} className="flex">{row(a.key, true)}</li>)}</ul>}
              </li>
            );
          })}
        </ul>
      </div>

      <div className={`${narrowList ? 'hidden' : 'flex'} min-w-0 flex-1 flex-col md:flex`}>
        <div className="flex items-center gap-2 border-b border-white/10 p-3 pr-14">
          <button type="button" aria-label="Ver conversas" onClick={() => setNarrowList(true)} className="rounded-lg p-2 text-slate-300 hover:bg-white/10 md:hidden"><ChevronLeft size={18} /></button>
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-extrabold text-white">{w.called}</p><p className="truncate text-xs text-slate-400">{sub}</p></div>
          {([[aloud ? 'Desligar resposta em voz alta' : 'Ouvir respostas em voz alta', aloud ? Volume2 : VolumeX, () => { if (aloud) voice.stopSpeaking(); setAloud(!aloud); }, aloud], ['Conhecimento', Brain, onKnowledge, false], ['Nova conversa', MessageSquarePlus, () => void restart(), false]] as Array<[string, React.ElementType, () => void, boolean]>).map(([label, Icon, fn, on]) => (
            <button key={label} type="button" title={label} aria-label={label} onClick={fn} className={`rounded-lg p-2 ${on ? 'bg-umbu-neon text-zinc-950' : 'text-slate-300 hover:bg-white/10'}`}><Icon size={17} /></button>
          ))}
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
          {!list ? <div className="flex justify-center p-8"><Loader2 className="animate-spin text-slate-400" /></div> : (
            <>
              {!list.length && !question && (
                <div className="mx-auto max-w-sm space-y-3 py-8 text-center">
                  {agent === DIRECTOR ? <img src="/brand/umbulab-mascote.webp" alt="" className="mx-auto h-24 w-auto" /> : <m.icon size={34} className="mx-auto" style={{ color: m.color }} />}
                  <p className="text-sm text-slate-300">{agent === DIRECTOR ? 'Peça como numa conversa. O Diretor responde ou divide o trabalho pelos setores.' : w.agent ? team?.specialists.find((s) => s.key === agent)?.delivers || 'Fale direto com este agente.' : 'O pedido fica neste setor: os agentes dele dividem o trabalho e a revisão vem no fim.'}</p>
                  {example && <button type="button" onClick={() => setText(example)} className={`${ghost} h-auto py-2 text-left font-semibold`}>{example}</button>}
                </div>
              )}
              {list.map((o, i) => <div key={o.id} className="space-y-3">{i === cut && cut > 0 && <p className="flex items-center gap-3 text-[11px] font-bold text-slate-500 before:h-px before:flex-1 before:bg-white/10 after:h-px after:flex-1 after:bg-white/10">Nova conversa</p>}<Turn o={o} names={names} call={call} onOrder={onOrder} onChanged={(n) => setList((l) => (l || []).map((x) => (x.id === n.id ? n : x)))} /></div>)}
              {agent === DIRECTOR && !question && missing.length > 0 && <button type="button" onClick={() => { setSkipped([]); setAsking(true); }} className={`${ghost} w-full`}>Apresentar a minha empresa ({missing.length} {missing.length === 1 ? 'pergunta' : 'perguntas'})</button>}
              {question && <div className="max-w-[88%] space-y-2 rounded-2xl rounded-tl-sm bg-umbu-neon/10 p-4 ring-1 ring-umbu-neon/40"><p className="text-sm font-bold text-white">{question.ask}</p><p className="text-xs text-slate-300">{question.hint}</p><div className="flex gap-4 text-xs font-bold text-slate-400"><button type="button" onClick={() => setSkipped((s) => [...s, question.field])} className="hover:text-white">Pular</button><button type="button" onClick={() => setAsking(false)} className="hover:text-white">Responder depois</button></div></div>}
            </>
          )}
          <div ref={end} />
        </div>

        <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="space-y-2 border-t border-white/10 bg-[#0b1730] p-3">
          {file && <p className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-1.5 text-xs text-white"><FileText size={14} /><span className="min-w-0 flex-1 truncate">{file.name}</span><button type="button" aria-label="Tirar anexo" onClick={() => setFile(null)}><X size={14} /></button></p>}
          <textarea aria-label={question ? 'A sua resposta' : `Mensagem para ${called}`} rows={2} value={text} disabled={office.paused && !question} maxLength={question ? 1200 : 6000} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }} placeholder={office.paused && !question ? 'Equipe em pausa' : mic.on ? 'Ouvindo…' : question ? 'Escreva a resposta' : `Mensagem para ${called}`} className={`${input} resize-none`} />
          <div className="flex items-center gap-2">
            <input ref={picker} type="file" accept=".md,.txt,.csv" className="hidden" aria-hidden="true" tabIndex={-1} onChange={(e) => { void pickFile(e.target.files?.[0]); e.target.value = ''; }} />
            {!question && <button type="button" title="Anexar texto (.md, .txt, .csv)" aria-label="Anexar arquivo de texto" onClick={() => picker.current?.click()} className={`${ghost} !px-3`}><Paperclip size={16} /></button>}
            {mic.available && <button type="button" aria-label={mic.on ? 'Parar de ouvir' : 'Falar'} aria-pressed={mic.on} onClick={mic.toggle} className={`${btn} !px-3 ${mic.on ? 'animate-pulse bg-umbu-accent text-zinc-950' : 'bg-white/10 text-white hover:bg-white/15'}`}>{mic.on ? <MicOff size={16} /> : <Mic size={16} />}</button>}
            {!question && <select aria-label="Aprovação" value={mode} onChange={(e) => { setMode(e.target.value as OfficeMode); pref.set('mode', e.target.value); }} className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-white/15 bg-white/[0.06] px-2 text-xs font-bold text-white sm:max-w-[190px] [&>option]:text-zinc-900"><option value="each_step">Aprovo cada etapa</option><option value="final_only">Aprovo só no fim</option><option value="auto">Automático</option></select>}
            <button type="submit" aria-label="Enviar" disabled={busy || (office.paused && !question) || (!file && text.trim().length < (question ? 2 : 3))} className={`${primary} ml-auto`}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

/** Um pedido visto como conversa: a mensagem do dono e a resposta do agente, com a decisão ali mesmo. */
function Turn({ o, names, call, onOrder, onChanged }: { o: OfficeOrder; names: Record<string, string>; call: OfficeCall; onOrder: (id: string) => void; onChanged: (o: OfficeOrder) => void }) {
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mine = splitFile(o.text);
  const review = o.steps.find((s) => s.status === 'review');
  const failed = o.steps.find((s) => s.status === 'failed');
  const active = o.steps.find((s) => s.status === 'working') || (['queued', 'running'].includes(o.status) ? o.steps.find((s) => s.status === 'waiting') : undefined);
  const last = [...o.steps].reverse().find((s) => s.output);
  const body = o.reply || (review?.output ?? (o.status === 'completed' ? (o.steps.length > 2 && !o.direct ? last?.summary : last?.output) : null));
  const asks = Boolean(o.reply && review?.n === 1);
  const decide = async (decision: string) => {
    setBusy(true);
    try { onChanged((await call<{ order: OfficeOrder }>('office_decide', { id: o.id, decision, step: review?.n, version: review?.version, feedback: feedback || '' })).order); setFeedback(null); } catch (e) { showToast((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  return (
    <>
      <div className="ml-auto max-w-[85%] rounded-2xl rounded-tr-sm bg-[#0b3a94] p-3 text-sm text-white ring-1 ring-white/10"><p className="whitespace-pre-wrap break-words">{mine.text}</p>{mine.file && <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-300"><FileText size={13} /> {mine.file}</p>}<p className="mt-1 text-right text-[10px] text-slate-400">{when(o.created_at)}{o.source === 'telegram' ? ' · Telegram' : ''}</p></div>
      <div className={`max-w-[92%] space-y-3 rounded-2xl rounded-tl-sm bg-white/[0.06] p-4 ring-1 ${review ? 'ring-amber-400/60' : 'ring-white/10'}`}>
        {o.steps.length > 2 && !o.direct && <ul className="space-y-1 text-xs text-slate-300">{o.steps.slice(1).map((s) => <li key={s.n} className="flex items-center gap-2">{s.status === 'done' ? <Check size={13} className="text-emerald-400" /> : s.status === 'working' ? <Loader2 size={13} className="animate-spin text-sky-300" /> : <span className={`mx-[3px] h-1.5 w-1.5 rounded-full ${s.status === 'review' ? 'bg-amber-400' : 'bg-slate-600'}`} />}<span className="max-w-[45%] shrink-0 truncate font-bold text-white">{nick(names, s)}</span> <span className="truncate">{s.title}</span></li>)}</ul>}
        {body && <MiniMarkdown text={body} />}
        {active && <p role="status" className="flex items-center gap-2 text-sm text-slate-300"><Loader2 size={15} className="animate-spin" /> {nick(names, active)}: {active.title}…</p>}
        {failed && <p className="flex gap-2 text-sm text-amber-200"><AlertTriangle size={16} className="mt-0.5 shrink-0" /> {failed.error}</p>}
        {o.status === 'completed' && o.gates.includes('L2') && !o.decisions.some((d) => d.level === 'L2') && <p className="flex gap-2 text-sm text-amber-200"><AlertTriangle size={16} className="mt-0.5 shrink-0" /> Gasto por autorizar (L2). Abra os detalhes para decidir.</p>}
        {o.status === 'cancelled' && <p className="text-sm text-slate-400">Pedido cancelado.</p>}
        {review && (feedback !== null || asks) && <textarea aria-label={asks ? 'A sua resposta' : 'O que mudar'} autoFocus={feedback !== null} rows={2} maxLength={3000} value={feedback || ''} onChange={(e) => setFeedback(e.target.value)} placeholder={asks ? 'Responda aqui' : 'Diga o que mudar'} className={input} />}
        <div className="flex flex-wrap gap-2">
          {review && !asks && feedback === null && <button type="button" disabled={busy} onClick={() => void decide('approve')} className={primary}><Check size={16} /> {approveLabel(o)}</button>}
          {review && !asks && feedback === null && <button type="button" onClick={() => setFeedback('')} className={ghost}>Pedir ajuste</button>}
          {review && (feedback !== null || asks) && <button type="button" disabled={busy || (feedback || '').trim().length < 2} onClick={() => void decide('changes')} className={primary}>{busy && <Loader2 size={15} className="animate-spin" />} {asks ? 'Responder' : 'Enviar ajuste'}</button>}
          {failed && <button type="button" disabled={busy} onClick={() => void decide('retry')} className={primary}>Tentar de novo</button>}
          {(o.steps.length > 1 || review) && <button type="button" onClick={() => onOrder(o.id)} className="px-2 text-xs font-bold text-slate-400 hover:text-white">Ver detalhes</button>}
        </div>
      </div>
    </>
  );
}
