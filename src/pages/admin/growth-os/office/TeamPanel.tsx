import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ChevronDown, Loader2, Search, Send } from 'lucide-react';
import { ROOM_META, ROOM_ORDER } from './agentsMeta';
import { NameField } from './NameField';
import { FIXED, nick, type OfficeAgent, type OfficeCall, type OfficeSpecialist } from './officeApi';
import { ghost, input, primary, STATUS_DOT, STATUS_TEXT } from './officeUi';

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** A equipe: dez agentes e, dentro de cada um, os seus especialistas. */
export function TeamPanel({ agents, names, call, only, onAgent, onAsk }: { agents: OfficeAgent[]; names: Record<string, string>; call: OfficeCall; only?: string; onAgent?: (k: string) => void; onAsk: (s: OfficeSpecialist) => void }) {
  const [list, setList] = useState<OfficeSpecialist[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [find, setFind] = useState('');
  const [open, setOpen] = useState<string | null>(only || null);
  const [view, setView] = useState<OfficeSpecialist | null>(null);
  useEffect(() => {
    let gone = false;
    call<{ specialists: OfficeSpecialist[] }>('office_team').then((r) => { if (!gone) setList(r.specialists); }).catch((e: Error) => { if (!gone) setError(e.message); });
    return () => { gone = true; };
  }, [call]);
  const shown = useMemo(() => (list || []).filter((s) => plain(`${nick(names, s.agent, s.key) || ''} ${names[s.agent] || ''} ${s.name} ${s.sector} ${s.delivers} ${s.key}`).includes(plain(find.trim()))), [list, find, names]);

  if (view) {
    return (
      <div className="space-y-4">
        <button type="button" onClick={() => setView(null)} className="flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-white"><ArrowLeft size={14} /> Voltar à equipe</button>
        <div className="pr-10"><h3 className="text-xl font-extrabold !text-white">{nick(names, view.agent, view.key) || view.name}</h3><p className="mt-1 text-sm text-slate-400">{nick(names, view.agent, view.key) ? `${view.name} · ` : ''}{view.sector}{view.number ? ` · perfil ${String(view.number).padStart(2, '0')}` : ''} · trabalha com {ROOM_META[view.agent].short}</p></div>
        {!FIXED.includes(view.key) && <button type="button" onClick={() => onAsk(view)} className={`${primary} w-full`}><Send size={16} /> Pedir a este especialista</button>}
        {!FIXED.includes(view.key) && <NameField label="Nome do especialista" key={view.key} id={view.key} names={names} call={call} />}
        <Part title="O que entrega">{view.delivers}</Part>
        <Part title="O que precisa receber">{view.input}</Part>
        <section><h4 className="text-xs font-bold !text-slate-400">Como trabalha</h4><ol className="mt-1 list-decimal space-y-1.5 pl-5 text-sm text-slate-200">{view.steps.map((s) => <li key={s}>{s}</li>)}</ol></section>
        <Part title="Critério de aceite">{view.accept}</Part>
        {view.gates.length > 0 && <Part title="Decisão sua">{view.gates.includes('L2') ? 'L1 para o conteúdo e L2 para qualquer gasto, com parecer financeiro antes.' : 'L1: você revê o conteúdo antes de usar.'}</Part>}
      </div>
    );
  }
  const keys = only ? [only] : ['ops_director', ...ROOM_ORDER];
  return (
    <div className="space-y-3">
      {!only && <div className="pr-10"><h3 className="text-xl font-extrabold !text-white">Equipe</h3><p className="mt-1 text-sm text-slate-400">Dez agentes{list ? ` e ${list.length} especialistas` : ''}. O Diretor escolhe quem faz cada parte.</p></div>}
      {!only && <div className="relative"><Search size={15} className="pointer-events-none absolute left-3 top-3.5 text-slate-500" /><input aria-label="Buscar especialista" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Buscar por nome ou função" className={`${input} !pl-9`} /></div>}
      {error && <p className="text-sm text-amber-200">{error}</p>}
      {!list && !error && <div className="flex justify-center p-4"><Loader2 className="animate-spin text-slate-400" /></div>}
      {list && !shown.length && <p className="rounded-2xl bg-white/[0.04] p-4 text-sm text-slate-400">Nenhum especialista com essas palavras.</p>}
      {list && keys.map((k) => {
        const a = agents.find((x) => x.key === k), m = ROOM_META[k], mine = shown.filter((s) => s.agent === k);
        if (!a || !mine.length) return null;
        const on = Boolean(find.trim()) || open === k;
        return (
          <section key={k} className="rounded-2xl bg-white/[0.05] ring-1 ring-white/10">
            {!only && <div className="flex items-center gap-3 p-3">
              <button type="button" onClick={() => onAgent?.(k)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full ring-2" style={{ color: m.color, '--tw-ring-color': m.color } as React.CSSProperties}><m.icon size={18} /><span className={`absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full ring-2 ring-[#081022] ${STATUS_DOT[a.status]}`} title={STATUS_TEXT[a.status]} /></span>
                <span className="min-w-0"><span className="block text-sm font-bold text-white">{names[k] || a.name}</span><span className="block truncate text-xs text-slate-400">{names[k] ? `${a.name} · ` : ''}{a.doing || `${mine.length} ${mine.length === 1 ? 'especialista' : 'especialistas'}`}</span></span>
              </button>
              <button type="button" aria-expanded={on} aria-label={`Especialistas de ${m.short}`} onClick={() => setOpen(open === k ? null : k)} className={`${ghost} !min-h-[40px] !px-3`}><ChevronDown size={16} className={`transition ${on ? 'rotate-180' : ''}`} /></button>
            </div>}
            {on && <ul className={only ? '' : 'border-t border-white/10'}>{mine.map((s) => <li key={s.key}><button type="button" onClick={() => setView(s)} className="block w-full px-4 py-2.5 text-left hover:bg-white/[0.06]"><span className="block text-sm font-semibold text-white">{nick(names, s.agent, s.key) || s.name}</span><span className="block truncate text-xs text-slate-400">{nick(names, s.agent, s.key) ? `${s.name} · ` : ''}{s.delivers}</span></button></li>)}</ul>}
          </section>
        );
      })}
    </div>
  );
}
function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return <section><h4 className="text-xs font-bold !text-slate-400">{title}</h4><p className="mt-1 text-sm text-slate-200">{children}</p></section>;
}
