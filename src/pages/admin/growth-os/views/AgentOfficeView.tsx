import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle, BarChart3, Brain, Building2, Camera, Check, Clock, Copy, Download, Inbox, LayoutGrid, ListChecks, Loader2, MessageSquare, Mic, MicOff, Minus, Pause, Plus, RefreshCw,
  RotateCcw, RotateCw, Send, Server, Trash2, Users, X,
} from 'lucide-react';
import { showToast } from '../../../../components/ui/Toast';
import { ChatPanel } from '../office/ChatPanel';
import { Field } from '../office/Field';
import { KnowledgePanel } from '../office/KnowledgePanel';
import { MiniMarkdown } from '../office/MiniMarkdown';
import { NameField } from '../office/NameField';
import { SpendGate } from '../office/SpendGate';
import { TeamPanel } from '../office/TeamPanel';
import { ROOM_META, ROOM_ORDER } from '../office/agentsMeta';
import { approveLabel, money, nick, useOffice, when, type OfficeConfig, type OfficeMode, type OfficeOrder, type OfficeRoutine, type OfficeSpecialist, type OfficeState } from '../office/officeApi';
import type { OfficeScene } from '../office/officeScene';
import { btn, ghost, input, primary, STATUS_DOT, STATUS_TEXT } from '../office/officeUi';
import { useMic } from '../office/useMic';

type Panel = 'chat' | 'knowledge' | 'team' | 'orders' | 'inbox' | 'routines' | 'company' | 'numbers' | 'vps';
const SERVER = 'server_room';
const ORDER_TEXT: Record<OfficeOrder['status'], string> = { queued: 'Na fila', running: 'Em andamento', waiting_approval: 'Espera por você', completed: 'Concluído', failed: 'Precisa de atenção', cancelled: 'Cancelado' };
const STEP_TEXT = { waiting: 'Aguardando a vez', working: 'Trabalhando', review: 'Para aprovar', done: 'Aprovada', failed: 'Falhou' } as const;
function hasWebGL(): boolean {
  try { return Boolean(document.createElement('canvas').getContext('webgl2')); } catch { return false; }
}

export default function AgentOfficeView({ onClose }: { onClose: () => void }) {
  const { office, error, notice, call, refresh } = useOffice();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [chatWith, setChatWith] = useState('ops_director');
  const [interview, setInterview] = useState(false);
  const [teach, setTeach] = useState<string | null>(null);
  const [agentKey, setAgentKey] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [composer, setComposer] = useState<{ target: string | null; specialist?: OfficeSpecialist } | null>(null);
  const [flat, setFlat] = useState(() => window.innerWidth < 768 || !hasWebGL());
  const [sceneReady, setSceneReady] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<OfficeScene | null>(null);
  const labels = useRef(new Map<string, HTMLElement>());
  const root = useRef<HTMLDivElement>(null);

  const pick = useCallback((key: string | null) => {
    setOrderId(null);
    setComposer(null);
    if (key === SERVER) { setAgentKey(null); setPanel('vps'); } else { setPanel(null); setAgentKey(key); }
    scene.current?.focus(key);
  }, []);
  const openPanel = (p: Panel) => { setAgentKey(null); setOrderId(null); setComposer(null); setPanel(panel === p ? null : p); scene.current?.focus(p === 'vps' && panel !== p ? SERVER : null); };
  const openChat = (key: string, ask = false) => { setAgentKey(null); setOrderId(null); setComposer(null); setChatWith(key); setInterview(ask); setPanel('chat'); };
  const openTeach = (key: string | null) => { setAgentKey(null); setTeach(key); setPanel('knowledge'); };
  const openOrder = useCallback((id: string) => { setComposer(null); setOrderId(id); }, []);

  useEffect(() => {
    const html = document.documentElement;
    const prev = [document.body.style.overflow, html.style.overflow];
    const before = document.activeElement as HTMLElement | null;
    document.body.style.overflow = html.style.overflow = 'hidden';
    root.current?.focus();
    return () => { [document.body.style.overflow, html.style.overflow] = prev; before?.focus?.(); };
  }, []);

  // A cena 3D só é carregada quando é mesmo usada.
  useEffect(() => {
    if (flat || !canvas.current || !host.current) return;
    let gone = false;
    const el = canvas.current, box = host.current;
    Promise.all([import('../office/officeScene'), document.fonts?.ready])
      .then(([m]) => {
        if (gone) return;
        scene.current = m.createOfficeScene(el, box, {
          rooms: ROOM_ORDER.map((key) => ({ key, label: ROOM_META[key].short, color: ROOM_META[key].color })),
          centerKey: 'ops_director', serverKey: SERVER, mascotUrl: '/brand/umbulab-mascote.webp', logoUrl: '/brand/umbulab-logo-dark.png',
          reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
          onPick: pick,
          onLayout: (key, x, y, s, visible) => {
            const n = labels.current.get(key);
            if (!n) return;
            n.style.transform = `translate(-50%,-50%) translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${s.toFixed(3)})`;
            n.style.visibility = visible ? 'visible' : 'hidden';
          },
        });
        setSceneReady(true);
      })
      .catch((e) => { console.warn('[planta] 3D indisponível:', e); if (!gone) setFlat(true); });
    return () => { gone = true; scene.current?.dispose(); scene.current = null; setSceneReady(false); };
  }, [flat, pick]);

  useEffect(() => {
    if (!office || !sceneReady) return;
    for (const a of office.agents) scene.current?.setStatus(a.key, a.status);
    scene.current?.setStatus(SERVER, office.worker.online ? 'free' : 'paused');
  }, [office, sceneReady]);

  const names = office?.config.names || {};
  const waiting = useMemo(() => office?.orders.filter((o) => o.status === 'waiting_approval' || o.status === 'failed') || [], [office]);
  const live = useMemo(() => office?.orders.filter((o) => !['completed', 'cancelled'].includes(o.status)) || [], [office]);
  const current = office?.orders.find((o) => o.id === orderId) || live.find((o) => o.status === 'running') || live[0] || null;
  const agent = office?.agents.find((a) => a.key === agentKey) || null;

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    if (composer) setComposer(null);
    else if (orderId) setOrderId(null);
    else if (panel || agentKey) { setPanel(null); setAgentKey(null); scene.current?.focus(null); }
    else onClose();
  };

  const rail: Array<[Panel, string, React.ElementType, number?]> = [
    ['chat', 'Conversas', MessageSquare], ['team', 'Equipe', Users], ['orders', 'Pedidos', ListChecks, live.length], ['knowledge', 'Saber', Brain], ['routines', 'Rotinas', Clock], ['company', 'Empresa', Building2],
    ['numbers', 'Números', BarChart3], ['vps', 'VPS 24 h', Server], ['inbox', 'Caixa', Inbox, waiting.length],
  ];

  return createPortal(
    <div ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Planta dos agentes" onKeyDown={onKey}
      className="fixed inset-0 z-[10000] flex flex-col overflow-hidden bg-[#050a14] text-slate-200 outline-none">
      {/* Barra do pedido atual */}
      <header className="relative z-20 flex items-center gap-3 border-b border-white/10 bg-[#081022]/95 px-3 py-2 sm:px-4">
        <img src="/brand/umbulab-logo-dark.png" alt="UmbuLab" className="h-7 w-auto shrink-0 sm:h-8" />
        <div className="hidden min-w-0 flex-1 items-center gap-3 overflow-hidden md:flex">
          {current ? (
            <>
              <button type="button" onClick={() => openOrder(current.id)} className="max-w-[220px] shrink-0 truncate rounded-lg px-2 py-1 text-left text-sm font-extrabold text-white hover:bg-white/10" title={current.title}>{current.title}</button>
              <ol className="flex min-w-0 items-center gap-1.5 overflow-x-auto py-0.5 [scrollbar-width:none]">
                {current.steps.map((s) => (
                  <li key={s.n}>
                    <button type="button" onClick={() => openOrder(current.id)} className={`flex items-center gap-2 whitespace-nowrap rounded-xl px-2.5 py-1 text-left ring-1 ${s.status === 'review' ? 'bg-amber-400/15 ring-amber-400/50' : s.status === 'working' ? 'bg-sky-400/15 ring-sky-400/50' : s.status === 'done' ? 'bg-emerald-400/10 ring-emerald-400/30' : 'bg-white/[0.04] ring-white/10'}`}>
                      <span className="text-xs font-extrabold text-white">{s.status === 'done' ? <Check size={14} className="text-emerald-400" /> : s.n}</span>
                      <span><span className="block text-xs font-bold text-white">{nick(names, s.agent, s.specialist_key) || ROOM_META[s.agent]?.short}</span><span className="block text-[10px] text-slate-400">{STEP_TEXT[s.status]}</span></span>
                    </button>
                  </li>
                ))}
              </ol>
            </>
          ) : <p className="text-sm text-slate-400">Nenhum pedido em andamento. Escreva ao Diretor ou crie um novo pedido.</p>}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <button type="button" onClick={() => setComposer({ target: null })} className={`${btn} bg-white text-zinc-900 hover:bg-slate-200`}><Plus size={16} /> <span className="hidden sm:inline">Novo pedido</span></button>
          <button type="button" onClick={onClose} aria-label="Fechar a planta" className={`${ghost} !px-3`}><X size={18} /></button>
        </div>
      </header>

      {(office?.paused || notice || error) && (
        <p role="status" className="relative z-20 flex items-center justify-center gap-2 bg-amber-400 px-4 py-1.5 text-center text-xs font-bold text-zinc-950">
          <AlertTriangle size={14} className="shrink-0" /> {error || (office?.paused ? 'A IA está em pausa geral. A equipa só volta a trabalhar quando a pausa for retirada no AI Growth OS.' : notice)}
        </p>
      )}

      <div className="relative flex min-h-0 flex-1 flex-col-reverse md:flex-row">
        <nav aria-label="Áreas da planta" className="relative z-20 flex shrink-0 justify-between gap-1 overflow-x-auto border-t border-white/10 bg-[#081022]/95 p-1.5 md:w-[84px] md:flex-col md:justify-start md:border-r md:border-t-0 md:p-2">
          {rail.map(([key, label, Icon, badge]) => (
            <button key={key} type="button" aria-pressed={panel === key} onClick={() => { setInterview(false); setTeach(null); openPanel(key); }}
              className={`relative flex min-w-[48px] flex-col items-center gap-1 rounded-xl px-1 py-2 text-[10px] font-bold transition ${key === 'inbox' ? 'md:mt-auto' : ''} ${panel === key ? 'bg-umbu-neon/15 text-umbu-neon' : 'text-slate-400 hover:bg-white/10 hover:text-white'}`}>
              <Icon size={19} aria-hidden="true" /> {label}
              {Boolean(badge) && <span className="absolute right-1.5 top-1 min-w-[16px] rounded-full bg-umbu-accent px-1 text-center text-[10px] font-extrabold text-zinc-950">{badge}</span>}
            </button>
          ))}
        </nav>

        <div ref={host} className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
          {flat ? (
            <FlatPlan office={office} onPick={pick} start={office && <StartCard office={office} onVps={() => openPanel('vps')} onChat={(ask) => openChat('ops_director', ask)} />} />
          ) : (
            <>
              <canvas ref={canvas} className="absolute inset-0 h-full w-full touch-none" aria-hidden="true" />
              {!sceneReady && <div className="absolute inset-0 flex items-center justify-center gap-3 text-sm font-semibold text-slate-400"><Loader2 className="animate-spin" /> Abrindo a planta…</div>}
              <div className="pointer-events-none absolute inset-0 overflow-hidden">
                {[...(office?.agents || []).map((a) => ({ key: a.key, own: names[a.key] || '', name: a.name, status: a.status as keyof typeof STATUS_TEXT, doing: a.doing })), ...(office ? [{ key: SERVER, own: '', name: 'VPS 24 h', status: (office.worker.online ? 'free' : 'paused') as keyof typeof STATUS_TEXT, doing: office.worker.online ? 'Ligada' : office.worker.paired ? 'Sem sinal' : 'Por instalar' }] : [])].map((a) => {
                  const Icon = ROOM_META[a.key]?.icon || Server;
                  const color = ROOM_META[a.key]?.color || '#7DD3FC';
                  return (
                    <button key={a.key} type="button" ref={(n) => { if (n) labels.current.set(a.key, n); else labels.current.delete(a.key); }} onClick={() => pick(a.key)}
                      aria-label={`${a.own ? `${a.own}, ` : ''}${a.name}: ${a.key === SERVER ? a.doing : STATUS_TEXT[a.status]}`}
                      style={{ visibility: 'hidden' }} className="group pointer-events-auto absolute left-0 top-0 flex flex-col items-center focus:outline-none">
                      <span className="relative flex h-11 w-11 items-center justify-center rounded-full bg-[#081022] shadow-lg ring-2 transition group-hover:scale-110 group-focus-visible:ring-white" style={{ color, '--tw-ring-color': color } as React.CSSProperties}>
                        <Icon size={20} />
                        <span className={`absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-full ring-2 ring-[#081022] ${STATUS_DOT[a.status]}`} />
                      </span>
                      {a.own && <span className="mt-1 max-w-[150px] truncate rounded-full bg-[#081022]/90 px-2.5 py-0.5 text-xs font-extrabold text-white">{a.own}</span>}
                      {(a.status === 'working' || a.status === 'review') && <span className="mt-1 max-w-[150px] truncate rounded-full bg-[#081022]/90 px-2 py-0.5 text-[10px] font-bold text-white">{a.status === 'review' ? 'Espera por você' : a.doing}</span>}
                    </button>
                  );
                })}
              </div>
              <div className="absolute bottom-24 right-3 z-10 flex flex-col gap-1.5 lg:bottom-4" role="group" aria-label="Câmera">
                {([['Aproximar', Plus, () => scene.current?.zoom(1)], ['Afastar', Minus, () => scene.current?.zoom(-1)], ['Girar à esquerda', RotateCcw, () => scene.current?.rotate(-1)], ['Girar à direita', RotateCw, () => scene.current?.rotate(1)], ['Ver tudo', Camera, () => scene.current?.focus(null)]] as Array<[string, React.ElementType, () => void]>).map(([label, Icon, fn]) => (
                  <button key={label} type="button" title={label} aria-label={label} onClick={fn} className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#081022]/90 text-slate-300 ring-1 ring-white/10 hover:bg-white/15 hover:text-white"><Icon size={17} /></button>
                ))}
              </div>
            </>
          )}
          <button type="button" onClick={() => setFlat((v) => !v)} className="absolute right-3 top-3 z-10 flex items-center gap-1.5 rounded-xl bg-[#081022]/90 px-3 py-2 text-xs font-bold text-slate-300 ring-1 ring-white/10 hover:text-white"><LayoutGrid size={14} /> {flat ? 'Ver em 3D' : 'Ver em lista'}</button>

          {!flat && office && !panel && !agent && !orderId && <div className="absolute left-3 top-3 z-10 hidden w-[300px] md:block"><StartCard office={office} onVps={() => openPanel('vps')} onChat={(ask) => openChat('ops_director', ask)} /></div>}

          {panel !== 'chat' && <DirectorBar call={call} paused={Boolean(office?.paused)} onCreated={(o) => openChat(o.target || 'ops_director')} />}

          {/* Painel da esquerda */}
          {(panel || agent) && office && (
            <aside className={`absolute inset-0 z-20 border-r border-white/10 bg-[#081022] md:right-auto ${panel === 'chat' ? 'overflow-hidden md:w-[min(820px,100%)]' : 'overflow-y-auto p-5 md:w-[380px]'}`}>
              <button type="button" aria-label="Fechar painel" onClick={() => { setPanel(null); setAgentKey(null); scene.current?.focus(null); }} className="absolute right-3 top-3 z-10 rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"><X size={18} /></button>
              {panel === 'chat' && <ChatPanel office={office} call={call} agent={chatWith} onAgent={setChatWith} onOrder={openOrder} onKnowledge={() => openTeach(chatWith)} interview={interview} />}
              {panel === 'knowledge' && <KnowledgePanel key={teach || ''} call={call} agent={teach} />}
              {agent && <AgentPanel names={names} call={call} agent={agent} orders={office.orders} onOrder={openOrder} onChat={() => openChat(agent.key)} onTeach={() => openTeach(agent.key)} onAsk={() => setComposer({ target: agent.key })} team={<TeamPanel names={names} key={agent.key} agents={office.agents} call={call} only={agent.key} onAsk={(s) => setComposer({ target: null, specialist: s })} />} />}
              {panel === 'team' && <TeamPanel names={names} agents={office.agents} call={call} onAgent={pick} onAsk={(x) => setComposer({ target: null, specialist: x })} />}
              {panel === 'orders' && <OrdersPanel orders={office.orders} onOrder={openOrder} />}
              {panel === 'inbox' && <div className="space-y-3"><Title title="Caixa" sub="O que só anda com a sua decisão." /><OrderList orders={waiting} onOrder={openOrder} empty="Nada à sua espera." /></div>}
              {panel === 'routines' && <RoutinesPanel office={office} call={call} />}
              {panel === 'company' && <CompanyPanel office={office} call={call} />}
              {panel === 'numbers' && <NumbersPanel office={office} />}
              {panel === 'vps' && <VpsPanel office={office} call={call} refresh={refresh} />}
            </aside>
          )}
          {orderId && <OrderDrawer names={names} key={orderId} id={orderId} summary={office?.orders.find((o) => o.id === orderId)} call={call} onClose={() => setOrderId(null)} />}
        </div>
      </div>
      {composer && <Composer names={names} target={composer.target} specialist={composer.specialist} call={call} onClose={() => setComposer(null)} onCreated={(id) => { setComposer(null); setPanel(null); setAgentKey(null); openOrder(id); }} />}
    </div>,
    document.body
  );
}

type Call = ReturnType<typeof useOffice>['call'];

/** Primeiros passos, com o estado real de cada um. Desaparece quando está tudo feito. */
function StartCard({ office, onVps, onChat }: { office: OfficeState; onVps: () => void; onChat: (ask: boolean) => void }) {
  const KEY = 'umbulab_office_start_hidden';
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } });
  const b = office.config.brief, w = office.worker;
  const rows: Array<[string, boolean, string, (() => void) | null]> = [
    ['Ligar a VPS', w.online, w.online ? 'Ligada. Os agentes trabalham 24 h.' : w.code_expires_at ? 'À espera que a VPS use a linha…' : w.paired ? 'Instalada, mas sem sinal.' : 'Uma linha colada no terminal.', onVps],
    ['Cérebro da equipe', office.brain, office.brain ? 'Google Gemini ligado.' : 'Falta a chave do Gemini no Growth OS.', null],
    ['Apresentar a empresa', Boolean(b.company && b.offer && b.audience), 'O Diretor pergunta uma coisa de cada vez.', () => onChat(true)],
    ['Fazer o primeiro pedido', office.orders.length > 0, 'Escreva como numa conversa.', () => onChat(false)],
  ];
  const done = rows.filter((r) => r[1]).length;
  if (hidden || done === rows.length) return null;
  return (
    <section aria-label="Comece aqui" className="rounded-2xl bg-[#0b1730]/95 p-4 shadow-2xl ring-1 ring-white/15">
      <div className="flex items-start justify-between"><div><h3 className="text-base font-extrabold !text-white">Comece aqui</h3><p className="text-xs text-slate-400">{done} de {rows.length} prontos</p></div><button type="button" aria-label="Esconder primeiros passos" onClick={() => { setHidden(true); try { localStorage.setItem(KEY, '1'); } catch { /* sem armazenamento */ } }} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10"><X size={15} /></button></div>
      <ol className="mt-3 space-y-1">
        {rows.map(([title, ok, sub, go]) => <li key={title}><button type="button" disabled={ok || !go} onClick={go || undefined} className="flex w-full items-start gap-3 rounded-xl p-2 text-left enabled:hover:bg-white/10"><span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${ok ? 'bg-emerald-400 text-zinc-950' : 'ring-2 ring-slate-500'}`}>{ok && <Check size={13} />}</span><span><span className={`block text-sm font-bold ${ok ? 'text-slate-400' : 'text-white'}`}>{title}</span><span className="block text-xs text-slate-400">{sub}</span></span></button></li>)}
      </ol>
    </section>
  );
}

function OrdersPanel({ orders, onOrder }: { orders: OfficeOrder[]; onOrder: (id: string) => void }) {
  const [tab, setTab] = useState<'live' | 'done'>('live');
  const [find, setFind] = useState('');
  const list = orders.filter((o) => (tab === 'done') === ['completed', 'cancelled'].includes(o.status) && `${o.title} ${o.text}`.toLowerCase().includes(find.toLowerCase()));
  return (
    <div className="space-y-3">
      <Title title="Pedidos" sub="O que a equipe está fazendo e o que já entregou." />
      <div role="tablist" className="grid grid-cols-2 gap-1 rounded-xl bg-white/[0.06] p-1">{([['live', 'Em andamento'], ['done', 'Entregas']] as const).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-lg py-2 text-sm font-bold ${tab === k ? 'bg-umbu-neon text-zinc-950' : 'text-slate-300 hover:text-white'}`}>{l}</button>)}</div>
      {orders.length > 5 && <input aria-label="Buscar pedido" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Buscar pedido" className={input} />}
      <OrderList orders={list} onOrder={onOrder} empty={tab === 'done' ? 'Ainda não há entregas.' : 'Nada em andamento. Escreva ao Diretor.'} />
    </div>
  );
}
function download(o: OfficeOrder) {
  const text = [`# ${o.title}`, ...o.steps.filter((s) => s.output).map((s) => `## ${s.title} (${ROOM_META[s.agent]?.short})\n\n${s.output}`)].join('\n\n');
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `${o.title.replace(/[^\p{L}\p{N} -]/gu, '').trim().slice(0, 60) || 'entrega'}.md` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const fail = (e: unknown) => showToast((e as Error).message, 'error');

function Title({ title, sub }: { title: string; sub: string }) {
  return <div className="pr-10"><h3 className="text-xl font-extrabold !text-white">{title}</h3><p className="mt-1 text-sm text-slate-400">{sub}</p></div>;
}

/** Versão em lista: celular, sem WebGL ou por escolha. */
function FlatPlan({ office, onPick, start }: { office: OfficeState | null; onPick: (k: string) => void; start: React.ReactNode }) {
  if (!office) return <div className="flex h-full items-center justify-center gap-3 text-sm text-slate-400"><Loader2 className="animate-spin" /> Abrindo a planta…</div>;
  return (
    <div className="h-full overflow-y-auto p-3 pb-32 pt-14 sm:p-6 sm:pb-32 sm:pt-16">
      <div className="mx-auto mb-3 max-w-5xl">{start}</div>
      <div className="mx-auto grid max-w-5xl grid-cols-2 gap-3 lg:grid-cols-3">
        {['ops_director', ...ROOM_ORDER].map((k) => {
          const a = office.agents.find((x) => x.key === k);
          const m = ROOM_META[k];
          if (!a) return null;
          return (
            <button key={k} type="button" onClick={() => onPick(k)} className={`rounded-2xl border bg-white/[0.04] p-4 text-left transition hover:bg-white/[0.08] ${k === 'ops_director' ? 'col-span-2 flex items-center gap-4 lg:col-span-3' : ''}`} style={{ borderColor: `${m.color}55` }}>
              {k === 'ops_director' ? <img src="/brand/umbulab-mascote.webp" alt="" className="h-20 w-auto" /> : <m.icon size={22} style={{ color: m.color }} />}
              <span className="block min-w-0">
                <span className="mt-2 block text-sm font-extrabold text-white">{office.config.names[k] || a.name}</span>
                {office.config.names[k] && <span className="block truncate text-xs text-slate-300">{a.name}</span>}
                <span className="mt-1 flex items-center gap-1.5 text-xs text-slate-400"><span className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[a.status]}`} /><span className="truncate">{a.doing || STATUS_TEXT[a.status]}</span></span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function AgentPanel({ names, call, agent, orders, onOrder, onAsk, onChat, onTeach, team }: { names: Record<string, string>; call: Call; team: React.ReactNode; onChat: () => void; onTeach: () => void; agent: OfficeState['agents'][number]; orders: OfficeOrder[]; onOrder: (id: string) => void; onAsk: () => void }) {
  const m = ROOM_META[agent.key];
  const mine = orders.filter((o) => o.steps.some((s) => s.agent === agent.key && s.status !== 'waiting'));
  return (
    <div className="space-y-5">
      <span className="flex h-14 w-14 items-center justify-center rounded-full ring-2" style={{ color: m.color, '--tw-ring-color': m.color } as React.CSSProperties}><m.icon size={26} /></span>
      <Title title={names[agent.key] || agent.name} sub={`${names[agent.key] ? `${agent.name}. ` : ''}${agent.does[0].toUpperCase()}${agent.does.slice(1)}.`} />
      <p className="flex items-center gap-2 text-sm font-bold text-white"><span className={`h-2.5 w-2.5 rounded-full ${STATUS_DOT[agent.status]}`} /> {STATUS_TEXT[agent.status]}{agent.doing ? `: ${agent.doing}` : ''}</p>
      <div className="space-y-2">
        {agent.key !== 'quality_auditor' && <button type="button" onClick={onChat} className={`${primary} w-full`}><MessageSquare size={16} /> Conversar</button>}
        <div className="flex gap-2">{agent.key !== 'quality_auditor' && <button type="button" onClick={onAsk} className={`${ghost} flex-1`}><Send size={15} /> Novo pedido</button>}<button type="button" onClick={onTeach} className={`${ghost} flex-1`}><Brain size={15} /> Ensinar</button></div>
      </div>
      <NameField label="Nome do agente" key={agent.key} id={agent.key} names={names} call={call} />
      <div className="space-y-2"><h4 className="text-xs font-bold uppercase tracking-wide !text-slate-400">Especialistas</h4>{team}</div>
      <div className="space-y-2"><h4 className="text-xs font-bold uppercase tracking-wide !text-slate-400">Trabalhos recentes</h4><OrderList orders={mine} onOrder={onOrder} empty="Ainda sem entregas." /></div>
    </div>
  );
}

function OrderList({ orders, onOrder, empty }: { orders: OfficeOrder[]; onOrder: (id: string) => void; empty: string }) {
  if (!orders.length) return <p className="rounded-2xl bg-white/[0.04] p-4 text-sm text-slate-400">{empty}</p>;
  return (
    <ul className="space-y-2">
      {orders.map((o) => (
        <li key={o.id}>
          <button type="button" onClick={() => onOrder(o.id)} className="w-full rounded-2xl bg-white/[0.05] p-3 text-left ring-1 ring-white/10 hover:bg-white/10">
            <span className="flex items-start justify-between gap-2"><span className="text-sm font-bold text-white">{o.title}</span><span className={`shrink-0 text-[11px] font-bold ${o.status === 'waiting_approval' || o.status === 'failed' ? 'text-amber-300' : o.status === 'completed' ? 'text-emerald-300' : 'text-slate-400'}`}>{ORDER_TEXT[o.status]}</span></span>
            <span className="mt-2 block h-1 overflow-hidden rounded-full bg-white/10"><span className="block h-full bg-umbu-neon" style={{ width: `${o.progress}%` }} /></span>
            <span className="mt-1.5 block text-[11px] text-slate-500">{when(o.created_at)}{o.source === 'telegram' ? ' · pelo Telegram' : o.source === 'routine' ? ' · rotina' : ''}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Conversa com o Diretor, sempre à mão. */
function DirectorBar({ call, paused, onCreated }: { call: Call; paused: boolean; onCreated: (o: OfficeOrder) => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const mic = useMic((t) => setText((v) => `${v} ${t}`.trim()));
  const send = async () => {
    if (text.trim().length < 3 || busy) return;
    setBusy(true);
    try { const r = await call<{ order: OfficeOrder; office: OfficeState }>('office_create', { text, mode: 'each_step' }); setText(''); onCreated(r.order); } catch (e) { fail(e); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="absolute inset-x-3 bottom-3 z-10 mx-auto flex max-w-xl items-center gap-2 rounded-2xl bg-[#0b1730]/95 p-2 shadow-2xl ring-1 ring-white/15">
      <img src="/brand/umbulab-mascote.webp" alt="" className="hidden h-10 w-auto sm:block" />
      <input aria-label="Mensagem para o Diretor" value={text} onChange={(e) => setText(e.target.value)} disabled={paused} maxLength={6000} placeholder={paused ? 'Equipe em pausa' : mic.on ? 'Ouvindo…' : 'Diga ao Diretor o que precisa'} className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm text-white placeholder:text-slate-400 focus:outline-none" />
      {mic.available && <button type="button" aria-label={mic.on ? 'Parar de ouvir' : 'Falar'} aria-pressed={mic.on} onClick={mic.toggle} className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${mic.on ? 'animate-pulse bg-umbu-accent text-zinc-950' : 'bg-white/10 text-white hover:bg-white/15'}`}>{mic.on ? <MicOff size={17} /> : <Mic size={17} />}</button>}
      <button type="submit" aria-label="Enviar" disabled={busy || paused || text.trim().length < 3} className={`${primary} !px-3`}>{busy ? <Loader2 size={17} className="animate-spin" /> : <Send size={17} />}</button>
    </form>
  );
}

function ModePicker({ mode, onChange }: { mode: OfficeMode; onChange: (m: OfficeMode) => void }) {
  return (
    <div className="grid gap-2" role="radiogroup" aria-label="Aprovação">
      {([['each_step', 'Aprovo cada etapa', 'A equipe para e mostra cada entrega.'], ['final_only', 'Aprovo só no fim', 'A equipe trabalha sozinha e você decide no final.'], ['auto', 'Automático', 'Pesquisas e análises terminam sozinhas. Textos, artes e campanhas esperam a sua revisão.']] as const).map(([k, t, d]) => (
        <button key={k} type="button" role="radio" aria-checked={mode === k} onClick={() => onChange(k)} className={`rounded-xl p-3 text-left ring-1 ${mode === k ? 'bg-umbu-neon/15 ring-umbu-neon' : 'bg-white/[0.04] ring-white/10 hover:bg-white/10'}`}><span className="block text-sm font-bold text-white">{t}</span><span className="block text-xs font-normal text-slate-400">{d}</span></button>
      ))}
    </div>
  );
}

function Composer({ names, target, specialist, call, onClose, onCreated }: { names: Record<string, string>; target: string | null; specialist?: OfficeSpecialist; call: Call; onClose: () => void; onCreated: (id: string) => void }) {
  const t = target === 'ops_director' ? null : target;
  const [f, setF] = useState({ what: '', client: '', url: '', refs: '' });
  const [mode, setMode] = useState<OfficeMode>('each_step');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((v) => ({ ...v, [k]: e.target.value }));
  const send = async () => {
    setBusy(true);
    const text = [f.what.trim(), f.client.trim() && `Cliente ou negócio: ${f.client.trim()}`, f.url.trim() && `Site: ${/^https?:/i.test(f.url.trim()) ? f.url.trim() : `https://${f.url.trim()}`}`, f.refs.trim() && `Referências e concorrentes: ${f.refs.trim()}`].filter(Boolean).join('\n');
    try { onCreated((await call<{ order: OfficeOrder; office: OfficeState }>('office_create', { text, mode, target: t, specialist: specialist?.key })).order.id); } catch (e) { fail(e); setBusy(false); }
  };
  return (
    <div className="absolute inset-0 z-40 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form aria-label="Novo pedido" onSubmit={(e) => { e.preventDefault(); void send(); }} className="max-h-full w-full max-w-xl space-y-4 overflow-y-auto rounded-t-3xl bg-[#0b1730] p-6 ring-1 ring-white/15 sm:rounded-3xl">
        <div className="flex items-start justify-between"><Title title={specialist ? (names[specialist.key] ? `Pedido para ${names[specialist.key]}` : 'Pedido ao especialista') : t ? `Pedido para ${names[t] || ROOM_META[t].short}` : 'Novo pedido'} sub={specialist ? `${specialist.name}. ${specialist.delivers}` : t ? 'Vai direto para este agente, sem passar pelo Diretor.' : 'O Diretor monta o plano e chama os agentes certos.'} /><button type="button" aria-label="Fechar" onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-white/10"><X size={18} /></button></div>
        <Field label="O que precisa?" tip="Diga o resultado que quer receber, para quem é e onde vai usar. Quanto mais concreto, melhor a entrega."><textarea autoFocus required minLength={3} maxLength={4000} rows={4} value={f.what} onChange={set('what')} className={input} placeholder={specialist ? specialist.input : ROOM_META[t || 'ops_director'].example} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Cliente ou negócio (opcional)" tip="Nome, ramo e cidade do cliente. Deixe vazio se o pedido é para a própria UmbuLab."><input maxLength={300} value={f.client} onChange={set('client')} className={input} placeholder="Clínica Sorriso, São Paulo" /></Field>
          <Field label="Site (opcional)" tip="Endereço do site do cliente. O agente de Mercado abre o site e usa os dados reais."><input maxLength={300} value={f.url} onChange={set('url')} className={input} placeholder="https://" /></Field>
        </div>
        <Field label="Referências e concorrentes (opcional)" tip="Concorrentes, estilos de que gosta ou o que não quer ver."><input maxLength={800} value={f.refs} onChange={set('refs')} className={input} /></Field>
        <ModePicker mode={mode} onChange={setMode} />
        <p className="text-xs text-slate-500">Nada é publicado nem enviado. Cada pedido gasta no máximo 0,20 do orçamento de IA.</p>
        <button type="submit" disabled={busy || f.what.trim().length < 3} className={`${primary} w-full`}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Entregar à equipe</button>
      </form>
    </div>
  );
}

function OrderDrawer({ names, id, summary, call, onClose }: { names: Record<string, string>; id: string; summary?: OfficeOrder; call: Call; onClose: () => void }) {
  const [order, setOrder] = useState<OfficeOrder | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const version = summary ? `${summary.updated_at}` : '';
  useEffect(() => {
    let gone = false;
    call<{ order: OfficeOrder }>('office_order', { id }).then((r) => { if (!gone) setOrder(r.order); }).catch((e) => { if (!gone) fail(e); });
    return () => { gone = true; };
  }, [id, version, call]);
  const review = order?.steps.find((s) => s.status === 'review');
  const shown = open ?? review?.n ?? [...(order?.steps || [])].reverse().find((s) => s.output)?.n ?? null;
  // Mostra logo a entrega que espera decisão, sem obrigar a procurá-la.
  const reviewRef = useRef<HTMLElement>(null);
  const reviewKey = review ? `${review.n}:${review.version}` : '';
  useEffect(() => { if (reviewKey) reviewRef.current?.scrollIntoView({ block: 'start' }); }, [reviewKey]);
  const question = Boolean(order?.reply && review?.n === 1);
  const closed = order && ['completed', 'cancelled'].includes(order.status);

  const decide = async (decision: string) => {
    if (!order) return;
    setBusy(true);
    try {
      const r = await call<{ order: OfficeOrder; office: OfficeState }>('office_decide', { id, decision, step: review?.n, version: review?.version, feedback });
      if (decision === 'archive') { onClose(); return; }
      setOrder(r.order); setFeedback(''); setOpen(null); setConfirmCancel(false);
    } catch (e) { fail(e); } finally { setBusy(false); }
  };

  return (
    <aside aria-label="Pedido" className="absolute inset-0 z-30 flex flex-col border-l border-white/10 bg-[#081022] md:left-auto md:w-[480px]">
      <div className="flex items-start justify-between gap-3 border-b border-white/10 p-5">
        <div className="min-w-0"><h3 className="text-lg font-extrabold !text-white">{order?.title || summary?.title || 'Pedido'}</h3>
          {order && <p className="mt-1 text-xs text-slate-400">{ORDER_TEXT[order.status]} · {when(order.created_at)} · {money(order.cents, order.currency)} de {money(order.cap_cents, order.currency)}</p>}</div>
        <button type="button" aria-label="Fechar pedido" onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"><X size={18} /></button>
      </div>
      {!order ? <div className="flex flex-1 items-center justify-center"><Loader2 className="animate-spin text-slate-400" /></div> : (
        <>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5">
            <details className="rounded-2xl bg-white/[0.04] p-3 text-sm text-slate-300"><summary className="cursor-pointer font-bold text-white">O seu pedido</summary><p className="mt-2 whitespace-pre-wrap">{order.text}</p></details>
            {order.steps.map((s) => {
              const m = ROOM_META[s.agent];
              const isOpen = shown === s.n;
              return (
                <section key={s.n} ref={s.status === 'review' ? reviewRef : undefined} className={`rounded-2xl ring-1 ${s.status === 'review' ? 'ring-amber-400/60' : 'ring-white/10'} bg-white/[0.04]`}>
                  <button type="button" aria-expanded={isOpen} disabled={!s.output && !s.error} onClick={() => setOpen(isOpen ? 0 : s.n)} className="flex w-full items-center gap-3 p-3 text-left">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full ring-2" style={{ color: m.color, '--tw-ring-color': m.color } as React.CSSProperties}>{s.status === 'working' ? <Loader2 size={16} className="animate-spin" /> : <m.icon size={16} />}</span>
                    <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-white">{s.title}</span><span className="block text-xs text-slate-400">{[nick(names, s.agent, s.specialist_key), s.specialist || m.short].filter(Boolean).join(' · ')} · {STEP_TEXT[s.status]}{s.version > 1 ? ` · versão ${s.version}` : ''}</span></span>
                  </button>
                  {isOpen && (s.output || s.error) && (
                    <div className="space-y-3 border-t border-white/10 p-4">
                      {s.error && <p className="flex gap-2 rounded-xl bg-amber-400/15 p-3 text-sm text-amber-200"><AlertTriangle size={16} className="mt-0.5 shrink-0" /> {s.error}</p>}
                      {s.needs.length > 0 && !(question && s.n === 1) && <div className="rounded-xl bg-amber-400/10 p-3 text-sm text-amber-100"><p className="font-bold">Para você confirmar</p><ul className="mt-1 list-disc space-y-1 pl-5">{s.needs.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
                      {s.handoff && <div className="rounded-xl bg-sky-400/10 p-3 text-sm text-sky-100"><p className="font-bold">Passagem ao próximo</p><p className="mt-1">{s.handoff}</p></div>}
                      {s.output && <><MiniMarkdown text={s.output} /><button type="button" onClick={() => { navigator.clipboard.writeText(s.output || '').then(() => showToast('Texto copiado.', 'success'), () => showToast('Não foi possível copiar.', 'error')); }} className="flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-white"><Copy size={13} /> Copiar texto</button></>}
                    </div>
                  )}
                </section>
              );
            })}
            <SpendGate order={order} call={call} onChanged={setOrder} />
            {order.next_try_at && <p className="text-xs text-amber-200">Uma tentativa falhou. A equipe tenta de novo às {new Date(order.next_try_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.</p>}
          </div>
          <div className="space-y-3 border-t border-white/10 bg-[#0b1730] p-4">
            {review && (
              <>
                <Field label={question ? 'A sua resposta' : 'Ajuste ou nota (opcional para aprovar)'} tip={question ? 'Responda ao Diretor para ele montar o plano.' : 'Para pedir ajuste, diga o que mudar. Se aprovar com texto, a nota segue para o próximo agente.'}>
                  <textarea rows={2} maxLength={3000} value={feedback} onChange={(e) => setFeedback(e.target.value)} className={input} /></Field>
                <div className="flex gap-2">
                  <button type="button" disabled={busy || feedback.trim().length < 3} onClick={() => void decide('changes')} className={`${question ? primary : ghost} flex-1`}>{question ? 'Responder' : 'Pedir ajuste'}</button>
                  {!question && <button type="button" disabled={busy} onClick={() => void decide('approve')} className={`${primary} flex-1`}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} {approveLabel(order)}</button>}
                </div>
              </>
            )}
            {order.status === 'failed' && <button type="button" disabled={busy} onClick={() => void decide('retry')} className={`${primary} w-full`}><RefreshCw size={16} /> Tentar de novo</button>}
            {order.steps.some((s) => s.output) && <button type="button" onClick={() => download(order)} className={`${ghost} w-full`}><Download size={16} /> Baixar tudo (.md)</button>}
            {closed ? <button type="button" disabled={busy} onClick={() => void decide('archive')} className={`${ghost} w-full`}>Arquivar</button>
              : confirmCancel ? <div className="flex gap-2"><button type="button" onClick={() => setConfirmCancel(false)} className={`${ghost} flex-1`}>Manter</button><button type="button" disabled={busy} onClick={() => void decide('cancel')} className={`${btn} flex-1 bg-amber-400 text-zinc-950`}>Sim, cancelar</button></div>
              : <button type="button" onClick={() => setConfirmCancel(true)} className="w-full text-xs font-bold text-slate-500 hover:text-slate-200">Cancelar pedido</button>}
          </div>
        </>
      )}
    </aside>
  );
}

function useSave(call: Call) {
  const [busy, setBusy] = useState(false);
  const save = async (config: Partial<OfficeConfig>) => { setBusy(true); try { await call('office_save', { config }); showToast('Guardado.', 'success'); return true; } catch (e) { fail(e); return false; } finally { setBusy(false); } };
  return { busy, save };
}

function CompanyPanel({ office, call }: { office: OfficeState; call: Call }) {
  const [b, setB] = useState(office.config.brief);
  const [lang, setLang] = useState(office.config.language);
  const [tz, setTz] = useState(office.config.timezone);
  const [cap, setCap] = useState((office.config.daily_cap_cents / 100).toFixed(2).replace('.', ','));
  const { busy, save } = useSave(call);
  const rows: Array<[keyof typeof b, string, string, string, number]> = [
    ['company', 'Empresa', 'Nome e o que é, numa frase.', 'UmbuLab, agência digital', 1],
    ['offer', 'O que vende', 'Serviços, faixas de preço e o que está incluído. Só o que é verdade: os agentes usam isto como facto.', 'Sites, lojas, identidade visual…', 3],
    ['audience', 'Para quem', 'Ramo, tamanho e cidades dos clientes que quer atrair.', 'Clínicas, restaurantes e lojas no Brasil e em Portugal', 2],
    ['tone', 'Tom de voz', 'Como a marca fala com o cliente.', 'Próximo, claro e confiante', 1],
    ['avoid', 'Palavras a evitar', 'Termos, promessas ou assuntos proibidos.', 'garantido, barato, revolucionário', 1],
    ['rules', 'Regras da equipe', 'Limites que valem sempre: descontos, prazos, o que nunca prometer.', 'Prazo mínimo de 7 dias. Nunca prometer primeiro lugar no Google.', 3],
  ];
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save({ brief: b, language: lang, timezone: tz, daily_cap_cents: Math.round(Number(cap.replace(',', '.')) * 100) || undefined } as Partial<OfficeConfig>); }}>
      <Title title="Empresa" sub="Todos os agentes leem isto antes de trabalhar." />
      {rows.map(([k, label, tip, ph, n]) => <Field key={k} label={label} tip={tip}>{n > 1 ? <textarea rows={n} value={b[k]} onChange={(e) => setB({ ...b, [k]: e.target.value })} className={input} placeholder={ph} /> : <input value={b[k]} onChange={(e) => setB({ ...b, [k]: e.target.value })} className={input} placeholder={ph} />}</Field>)}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Idioma" tip="Língua em que os agentes escrevem."><select value={lang} onChange={(e) => setLang(e.target.value as 'pt-BR' | 'pt-PT')} className={`${input} [&>option]:text-zinc-900`}><option value="pt-BR">Português (Brasil)</option><option value="pt-PT">Português (Portugal)</option></select></Field>
        <Field label="Fuso horário" tip="Usado nas rotinas e no resumo da manhã."><select value={tz} onChange={(e) => setTz(e.target.value)} className={`${input} [&>option]:text-zinc-900`}>{[...new Set([tz, 'America/Sao_Paulo', 'Europe/Lisbon', 'America/Manaus', 'America/Recife'])].map((z) => <option key={z} value={z}>{z.split('/').pop()?.replace('_', ' ')}</option>)}</select></Field>
      </div>
      <Field label="Limite de gasto por dia" tip="Quando a equipe chega a este valor de IA em 24 horas, para até o dia seguinte. Entre 0,05 e 10,00."><input inputMode="decimal" value={cap} onChange={(e) => setCap(e.target.value)} className={input} /></Field>
      <button type="submit" disabled={busy} className={`${primary} w-full`}>{busy && <Loader2 size={16} className="animate-spin" />} Guardar</button>
    </form>
  );
}

const DAYS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
const DAY_NAMES = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];
function RoutinesPanel({ office, call }: { office: OfficeState; call: Call }) {
  const { busy, save } = useSave(call);
  const list = office.config.routines;
  const [edit, setEdit] = useState<OfficeRoutine | null>(null);
  const blank: OfficeRoutine = { title: '', text: '', days: [1], time: '08:00', mode: 'final_only', enabled: true };
  if (edit) return (
    <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if (await save({ routines: edit.id ? list.map((r) => (r.id === edit.id ? edit : r)) : [...list, edit] })) setEdit(null); }}>
      <Title title={edit.id ? 'Editar rotina' : 'Nova rotina'} sub="Um pedido que a equipe repete sozinha." />
      <Field label="Nome" tip="Como a rotina aparece na lista."><input required maxLength={80} value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} className={input} placeholder="Ideias de posts da semana" /></Field>
      <Field label="Pedido" tip="Escreva como escreveria ao Diretor. É repetido tal e qual."><textarea required minLength={5} maxLength={1500} rows={4} value={edit.text} onChange={(e) => setEdit({ ...edit, text: e.target.value })} className={input} placeholder="Proponha 5 ideias de posts para a UmbuLab." /></Field>
      <fieldset><legend className="mb-1.5 text-xs font-semibold text-slate-300">Dias</legend><div className="flex gap-1.5">{DAYS.map((d, i) => { const on = edit.days.includes(i + 1); return <button key={i} type="button" aria-label={DAY_NAMES[i]} aria-pressed={on} onClick={() => setEdit({ ...edit, days: on ? edit.days.filter((x) => x !== i + 1) : [...edit.days, i + 1] })} className={`h-10 flex-1 rounded-lg text-sm font-bold ${on ? 'bg-umbu-neon text-zinc-950' : 'bg-white/10 text-slate-300'}`}>{d}</button>; })}</div></fieldset>
      <Field label="Hora" tip={`No fuso ${office.config.timezone}.`}><input type="time" required value={edit.time} onChange={(e) => setEdit({ ...edit, time: e.target.value })} className={`${input} [color-scheme:dark]`} /></Field>
      <ModePicker mode={edit.mode} onChange={(mode) => setEdit({ ...edit, mode })} />
      <div className="flex gap-2"><button type="button" onClick={() => setEdit(null)} className={`${ghost} flex-1`}>Voltar</button><button type="submit" disabled={busy || !edit.days.length} className={`${primary} flex-1`}>Guardar</button></div>
    </form>
  );
  return (
    <div className="space-y-3">
      <Title title="Rotinas" sub="Pedidos que a equipe faz sozinha, no dia e na hora que escolher." />
      {!office.worker.online && <p className="rounded-xl bg-amber-400/10 p-3 text-sm text-amber-100">As rotinas precisam da VPS ligada. Sem ela, só correm com a planta aberta.</p>}
      {list.map((r) => (
        <div key={r.id} className="rounded-2xl bg-white/[0.05] p-3 ring-1 ring-white/10">
          <div className="flex items-start justify-between gap-2"><div><p className="text-sm font-bold text-white">{r.title}</p><p className="text-xs text-slate-400">{r.days.length === 7 ? 'todos os dias' : r.days.map((d) => DAY_NAMES[d - 1]).join(', ')} às {r.time}</p></div>
            <button type="button" role="switch" aria-checked={r.enabled} aria-label={`${r.title}: ${r.enabled ? 'ligada' : 'desligada'}`} disabled={busy} onClick={() => void save({ routines: list.map((x) => (x.id === r.id ? { ...x, enabled: !x.enabled } : x)) })} className={`h-6 w-11 shrink-0 rounded-full p-0.5 transition ${r.enabled ? 'bg-umbu-neon' : 'bg-white/20'}`}><span className={`block h-5 w-5 rounded-full bg-white transition ${r.enabled ? 'translate-x-5' : ''}`} /></button></div>
          <div className="mt-2 flex gap-3 text-xs font-bold text-slate-400"><button type="button" onClick={() => setEdit(r)} className="hover:text-white">Editar</button><button type="button" disabled={busy} onClick={() => void save({ routines: list.filter((x) => x.id !== r.id) })} className="flex items-center gap-1 hover:text-white"><Trash2 size={12} /> Apagar</button></div>
        </div>
      ))}
      {list.length < 12 && <button type="button" onClick={() => setEdit(blank)} className={`${list.length ? ghost : primary} w-full`}><Plus size={16} /> Nova rotina</button>}
    </div>
  );
}

function NumbersPanel({ office }: { office: OfficeState }) {
  const done = office.orders.filter((o) => o.status === 'completed').length;
  const cur = office.orders[0]?.currency || 'EUR';
  const total = office.orders.reduce((n, o) => n + o.cents, 0);
  const max = Math.max(1, ...office.agents.map((a) => a.delivered));
  return (
    <div className="space-y-5">
      <Title title="Números" sub="Com base nos pedidos recentes desta planta." />
      <div className="grid grid-cols-2 gap-2">{[['Concluídos', String(done)], ['Em andamento', String(office.orders.filter((o) => ['queued', 'running'].includes(o.status)).length)], ['Gasto em 24 h', `${money(office.spent_today_cents, cur)} de ${money(office.config.daily_cap_cents, cur)}`], ['Gasto nestes pedidos', money(total, cur)]].map(([l, v]) => <div key={l} className="rounded-2xl bg-white/[0.05] p-3 ring-1 ring-white/10"><p className="text-xs text-slate-400">{l}</p><p className="mt-1 text-lg font-extrabold text-white">{v}</p></div>)}</div>
      <div className="space-y-2"><h4 className="text-xs font-bold uppercase tracking-wide !text-slate-400">Entregas por agente</h4>{office.agents.map((a) => <div key={a.key} className="grid grid-cols-[110px_1fr_24px] items-center gap-2 text-xs"><span className="truncate text-slate-300">{office.config.names[a.key] || ROOM_META[a.key].short}</span><span className="h-2 rounded-full bg-white/10"><span className="block h-full rounded-full bg-umbu-neon" style={{ width: `${(a.delivered / max) * 100}%` }} /></span><span className="text-right font-bold text-white">{a.delivered}</span></div>)}</div>
    </div>
  );
}

function CopyLine({ text }: { text: string }) {
  return (
    <div className="flex items-center gap-2 rounded-xl bg-black/40 p-2 ring-1 ring-white/10">
      <code className="min-w-0 flex-1 break-all px-1 text-xs text-emerald-200">{text}</code>
      <button type="button" aria-label="Copiar" onClick={() => { navigator.clipboard.writeText(text).then(() => showToast('Copiado.', 'success'), () => showToast('Não foi possível copiar.', 'error')); }} className="shrink-0 rounded-lg bg-white/10 p-2 text-white hover:bg-white/20"><Copy size={15} /></button>
    </div>
  );
}

function VpsPanel({ office, call, refresh }: { office: OfficeState; call: Call; refresh: () => Promise<void> }) {
  const w = office.worker;
  const [code, setCode] = useState<{ code: string; expires_at: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);
  const site = /^(localhost|127\.)/.test(window.location.hostname) ? 'https://www.umbulab.com' : window.location.origin;
  const act = async (action: string) => {
    setBusy(true);
    try {
      const r = await call<{ code?: string; expires_at?: string; office?: OfficeState }>(action);
      if (r.code && r.expires_at) setCode({ code: r.code, expires_at: r.expires_at });
      else { setCode(null); setConfirmOff(false); await refresh(); }
    } catch (e) { fail(e); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-5">
      <Title title="VPS 24 h" sub="O programa na sua VPS faz a equipe trabalhar com o computador desligado e fala com você por aqui ou pelo Telegram." />
      <div className={`rounded-2xl p-4 ring-1 ${w.online ? 'bg-emerald-400/10 ring-emerald-400/40' : 'bg-white/[0.05] ring-white/10'}`}>
        <p className="flex items-center gap-2 text-sm font-extrabold text-white"><span className={`h-2.5 w-2.5 rounded-full ${w.online ? 'bg-emerald-400' : 'bg-slate-500'}`} /> {w.online ? 'Ligada e trabalhando' : w.paired ? 'Instalada, mas sem sinal' : 'Ainda não instalada'}</p>
        <p className="mt-1 text-xs text-slate-400">{w.paired ? `Último sinal: ${when(w.last_seen_at) || 'nenhum'} · Telegram ${w.telegram ? 'ligado' : 'por ligar'}${w.version ? ` · versão ${w.version}` : ''}` : 'Até lá, a equipe trabalha enquanto esta tela estiver aberta.'}</p>
        {w.paired && !w.online && <p className="mt-2 text-xs text-amber-200">No terminal da VPS, escreva <code>umbulab reparar</code>.</p>}
      </div>
      <ol className="space-y-4 text-sm text-slate-300">
        <li><p className="font-bold text-white">1. Abra o terminal da VPS</p><p className="mt-1">No painel da sua hospedagem, procure "Terminal" ou "Console". Funciona em Ubuntu e Debian, mesmo que a VPS já tenha outros programas.</p></li>
        <li><p className="mb-2 font-bold text-white">2. Cole esta linha no terminal</p>
          {code ? <><CopyLine text={`curl -fsSL ${site}/agentes/instalar.sh | sudo bash -s -- ${code.code}`} /><p className="mt-2 text-xs text-amber-200">Vale até às {new Date(code.expires_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} e só funciona uma vez.</p></>
            : <button type="button" disabled={busy} onClick={() => void act('office_pair_code')} className={`${primary} w-full`}>{busy && <Loader2 size={16} className="animate-spin" />} {w.paired ? 'Criar linha para reinstalar' : 'Criar a minha linha de instalação'}</button>}</li>
        <li><p className="font-bold text-white">3. Espere o "Pronto"</p><p className="mt-1">O instalador não faz perguntas. Demora entre 1 e 5 minutos e esta tela muda sozinha para "Ligada".</p>{code && !w.online && <p role="status" className="mt-2 flex items-center gap-2 text-xs font-bold text-sky-300"><Loader2 size={14} className="animate-spin" /> À espera da VPS…</p>}{w.online && <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">{office.agents.map((a) => <li key={a.key} className="flex items-center gap-1.5"><span className={`h-2 w-2 rounded-full ${STATUS_DOT[a.status]}`} />{ROOM_META[a.key].short}</li>)}</ul>}</li>
        <li><p className="font-bold text-white">4. Opcional: falar pelo Telegram</p><p className="mt-1">No <a href="https://t.me/BotFather" target="_blank" rel="noreferrer" className="font-bold text-umbu-neon underline">@BotFather</a>, envie <code>/newbot</code> e guarde a chave. No terminal da VPS, escreva <code>umbulab telegram</code>, cole a chave e abra o link no celular.</p></li>
        <li><p className="font-bold text-white">5. Opcional: um tópico para cada agente</p><p className="mt-1">Crie um grupo no Telegram, ative os Tópicos, adicione o bot como administrador com "Gerenciar tópicos" e envie <code>/grupo</code>.</p></li>
      </ol>
      <a href="/agentes/manual.html" target="_blank" rel="noreferrer" className={`${ghost} w-full`}>Abrir o manual completo</a>
      <p className="text-xs text-slate-500">A VPS não recebe a chave da IA nem do banco de dados. Só guarda a sua própria chave, que pode cancelar aqui.</p>
      {w.paired && (confirmOff ? <div className="flex gap-2"><button type="button" onClick={() => setConfirmOff(false)} className={`${ghost} flex-1`}>Manter</button><button type="button" disabled={busy} onClick={() => void act('office_unpair')} className={`${btn} flex-1 bg-amber-400 text-zinc-950`}>Sim, desligar</button></div>
        : <button type="button" onClick={() => setConfirmOff(true)} className="flex w-full items-center justify-center gap-1.5 text-xs font-bold text-slate-500 hover:text-white"><Pause size={12} /> Desligar esta VPS</button>)}
    </div>
  );
}
