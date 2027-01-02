import { ArrowLeft, Brain, ChevronRight, FlaskConical, MessageSquare, Send } from 'lucide-react';
import { whoIs } from './agentsMeta';
import { OrderList, Part, Title } from './bits';
import { NameField } from './NameField';
import type { OfficeCall, OfficeOrder, OfficeState, OfficeTeam } from './officeApi';
import { ghost, primary, STATUS_DOT, STATUS_TEXT } from './officeUi';

interface Props {
  office: OfficeState; team: OfficeTeam | null; who: string; call: OfficeCall;
  onPick: (key: string) => void; onChat: (key: string) => void; onTeach: (key: string) => void; onAsk: (key: string, text?: string) => void; onOrder: (id: string) => void;
}

/** O que se vê ao entrar numa sala (um setor) ou ao escolher um dos seus agentes. */
export function SectorPanel({ office, team, who, call, onPick, onChat, onTeach, onAsk, onOrder }: Props) {
  const w = whoIs(office, who), names = office.config.names, Icon = w.meta.icon;
  const sector = team?.sectors.find((s) => s.key === w.sector), person = team?.specialists.find((s) => s.key === who);
  const isAgent = Boolean(w.agent);
  const mine = (o: OfficeOrder) => o.target === who || o.steps.some((s) => s.status !== 'waiting' && (isAgent ? s.who === who : s.sector === w.sector));
  return (
    <div className="space-y-5">
      {isAgent && w.sector !== 's01' && <button type="button" onClick={() => onPick(w.sector)} className="flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-white"><ArrowLeft size={14} /> Setor {w.meta.name}</button>}
      <span className="flex h-14 w-14 items-center justify-center rounded-full ring-2" style={{ color: w.meta.color, '--tw-ring-color': w.meta.color } as React.CSSProperties}><Icon size={26} /></span>
      <Title title={w.called} sub={isAgent ? [w.own && w.role, person?.delivers].filter(Boolean).join('. ') : sector?.purpose || ''} />
      <p className="flex items-center gap-2 text-sm font-bold text-white"><span className={`h-2.5 w-2.5 shrink-0 rounded-full ${STATUS_DOT[w.status]}`} /> {STATUS_TEXT[w.status]}{w.doing ? `: ${w.doing}` : ''}</p>
      <div className="space-y-2">
        <button type="button" onClick={() => onAsk(who)} className={`${primary} w-full`}><Send size={16} /> {isAgent ? 'Pedir a este agente' : 'Pedir ao setor'}</button>
        <div className="flex gap-2"><button type="button" onClick={() => onChat(who)} className={`${ghost} flex-1`}><MessageSquare size={15} /> Conversar</button><button type="button" onClick={() => onTeach(who)} className={`${ghost} flex-1`}><Brain size={15} /> Ensinar</button></div>
      </div>

      {!isAgent && (
        <section className="space-y-2"><h4 className="text-xs font-bold !text-slate-400">{w.team.length} agentes neste setor</h4>
          <ul className="overflow-hidden rounded-2xl bg-white/[0.05] ring-1 ring-white/10">{w.team.map((a) => (
            <li key={a.key} className="border-b border-white/10 last:border-0"><button type="button" onClick={() => onPick(a.key)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-white/[0.06]">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${STATUS_DOT[a.status]}`} title={STATUS_TEXT[a.status]} />
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-white">{names[a.key] || a.name}</span><span className="block truncate text-xs text-slate-400">{names[a.key] ? `${a.name} · ` : ''}{a.doing || STATUS_TEXT[a.status]}</span></span>
              <ChevronRight size={16} className="shrink-0 text-slate-500" /></button></li>
          ))}</ul></section>
      )}
      {isAgent && <NameField label="Nome do agente" key={who} id={who} names={names} call={call} />}

      {isAgent && person && <>
        <Part title="O que precisa receber">{person.input}</Part>
        <Part title="Como trabalha"><ol className="list-decimal space-y-1.5 pl-5">{person.steps.map((s) => <li key={s}>{s}</li>)}</ol></Part>
        <Part title="Critério de aceite">{person.accept}</Part>
        <Part title="Passa o trabalho a">{person.next}</Part>
        {person.gates.length > 0 && <Part title="Decisão sua">{person.gates.includes('L2') ? 'L1 para o conteúdo e L2 para qualquer gasto, com parecer financeiro antes.' : 'L1: você revê o conteúdo antes de usar.'}</Part>}
      </>}
      {!isAgent && sector && <>
        <Part title="Como o setor trabalha"><ol className="mt-1 flex flex-wrap items-center gap-1.5">{sector.flow.map((f, i) => <li key={f} className="flex items-center gap-1.5 text-xs font-semibold text-white">{i > 0 && <ChevronRight size={13} className="text-slate-500" aria-hidden="true" />}<span className="rounded-lg bg-white/10 px-2.5 py-1.5">{f}</span></li>)}</ol></Part>
        <Part title="Regra do setor">{sector.rule}</Part>
        <section className="space-y-2 rounded-2xl bg-white/[0.05] p-4 ring-1 ring-white/10"><h4 className="flex items-center gap-2 text-sm font-bold !text-white"><FlaskConical size={16} /> Ensaio do setor</h4>
          <p className="text-sm text-slate-300">{sector.trial.ask}</p><p className="text-xs text-slate-400"><b className="text-slate-300">Deve responder:</b> {sector.trial.expect}</p>
          <button type="button" onClick={() => onAsk(who, sector.trial.ask)} className={`${ghost} w-full`}>Fazer o ensaio</button></section>
      </>}
      <section className="space-y-2"><h4 className="text-xs font-bold !text-slate-400">Trabalhos recentes</h4><OrderList orders={office.orders.filter(mine)} onOrder={onOrder} empty="Ainda sem entregas." /></section>
    </div>
  );
}

