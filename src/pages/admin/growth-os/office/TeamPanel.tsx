import { useState } from 'react';
import { ChevronDown, Loader2, Search } from 'lucide-react';
import { SECTOR_KEYS, SECTOR_META, whoIs } from './agentsMeta';
import { Title } from './bits';
import type { OfficeState, OfficeTeam } from './officeApi';
import { ghost, input, plain, STATUS_DOT, STATUS_TEXT } from './officeUi';

/** A equipe por setores, cada um com os seus agentes. */
export function TeamPanel({ office, team, onPick }: { office: OfficeState; team: OfficeTeam | null; onPick: (key: string) => void }) {
  const [find, setFind] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const names = office.config.names, q = plain(find.trim());
  const hit = (key: string, sector: string, name: string) => plain(`${names[key] || ''} ${name} ${SECTOR_META[sector].name} ${SECTOR_META[sector].short} ${key} ${team?.specialists.find((s) => s.key === key)?.delivers || ''}`).includes(q);
  const groups = SECTOR_KEYS.map((k) => ({ k, mine: office.agents.filter((a) => a.sector === k && hit(a.key, k, a.name)) })).filter((g) => g.mine.length);
  return (
    <div className="space-y-3">
      <Title title="Equipe" sub={`${SECTOR_KEYS.length} setores e ${office.agents.length} agentes. Fale com o Diretor, com um setor ou com um agente.`} />
      <div className="relative"><Search size={15} className="pointer-events-none absolute left-3 top-3.5 text-slate-500" /><input aria-label="Buscar agente ou setor" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Buscar por nome ou função" className={`${input} !pl-9`} /></div>
      {!team && <div className="flex justify-center p-2"><Loader2 className="animate-spin text-slate-400" /></div>}
      {!groups.length && <p className="rounded-2xl bg-white/[0.04] p-4 text-sm text-slate-400">Nenhum agente com essas palavras.</p>}
      {groups.map(({ k, mine }) => {
        const w = whoIs(office, k), on = Boolean(q) || open === k;
        return (
          <section key={k} className="rounded-2xl bg-white/[0.05] ring-1 ring-white/10">
            <div className="flex items-center gap-3 p-3">
              <button type="button" onClick={() => onPick(k)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full ring-2" style={{ color: w.meta.color, '--tw-ring-color': w.meta.color } as React.CSSProperties}><w.meta.icon size={18} /><span className={`absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full ring-2 ring-[#081022] ${STATUS_DOT[w.status]}`} title={STATUS_TEXT[w.status]} /></span>
                <span className="min-w-0"><span className="block text-sm font-bold text-white">{w.meta.name}</span><span className="block truncate text-xs text-slate-400">{w.doing || `${w.team.length} ${w.team.length === 1 ? 'agente' : 'agentes'}`}</span></span>
              </button>
              <button type="button" aria-expanded={on} aria-label={`Agentes de ${w.meta.name}`} onClick={() => setOpen(open === k ? null : k)} className={`${ghost} !px-3`}><ChevronDown size={16} className={`transition ${on ? 'rotate-180' : ''}`} /></button>
            </div>
            {on && <ul className="border-t border-white/10">{mine.map((a) => <li key={a.key}><button type="button" onClick={() => onPick(a.key)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-white/[0.06]"><span className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[a.status]}`} /><span className="min-w-0"><span className="block text-sm font-semibold text-white">{names[a.key] || a.name}</span><span className="block truncate text-xs text-slate-400">{names[a.key] ? `${a.name} · ` : ''}{team?.specialists.find((s) => s.key === a.key)?.delivers}</span></span></button></li>)}</ul>}
          </section>
        );
      })}
    </div>
  );
}
