import { DIRECTOR, SECTOR_META, whoIs } from './agentsMeta';
import type { OfficeState } from './officeApi';
import { STATUS_DOT, STATUS_TEXT } from './officeUi';

/** Desenho do agente: `-r` é o retrato, `-p` o corpo inteiro pequeno da planta, sem sufixo o grande. */
export const drawing = (key: string, size: 'face' | 'small' | 'full' = 'full') => `/agentes/equipe/${key}${size === 'face' ? '-r' : size === 'small' ? '-p' : ''}.webp`;

/** Rosto do agente, ou o símbolo do setor quando a chave é de um setor. */
export function Face({ office, who, size = 40, dot = true }: { office: OfficeState; who: string; size?: number; dot?: boolean }) {
  const w = whoIs(office, who), key = w.agent ? w.key : w.sector === 's01' ? DIRECTOR : null;
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center rounded-full ring-2" style={{ width: size, height: size, color: w.meta.color, background: `${w.meta.color}22`, '--tw-ring-color': w.meta.color } as React.CSSProperties}>
      {key ? <img src={drawing(key, 'face')} alt="" width={size} height={size} loading="lazy" className="h-full w-full rounded-full object-cover" /> : <w.meta.icon size={Math.round(size * 0.45)} aria-hidden="true" />}
      {dot && <span title={STATUS_TEXT[w.status]} className={`absolute -right-0.5 -top-0.5 rounded-full ring-2 ring-[#081022] ${size > 36 ? 'h-3 w-3' : 'h-2.5 w-2.5'} ${STATUS_DOT[w.status]}`} />}
    </span>
  );
}

/** Cartão com o agente de corpo inteiro. */
export function AgentCard({ office, who, onPick }: { office: OfficeState; who: string; onPick: (key: string) => void }) {
  const w = whoIs(office, who), n = w.agent?.number;
  return (
    <button type="button" onClick={() => onPick(who)} className="group flex h-full w-full flex-col rounded-2xl bg-[#11203c] p-3 text-left ring-1 ring-white/10 transition hover:ring-2 focus:outline-none focus-visible:ring-2" style={{ '--tw-ring-color': w.meta.color } as React.CSSProperties}>
      <span className="flex w-full items-center justify-between text-[11px] font-bold" style={{ color: w.meta.color }}><span>{n ? `#${String(n).padStart(2, '0')}` : SECTOR_META[w.sector].short}</span><span title={STATUS_TEXT[w.status]} className={`h-2.5 w-2.5 rounded-full ${STATUS_DOT[w.status]}`} /></span>
      <img src={drawing(who, 'small')} alt="" loading="lazy" className={`mx-auto mt-1 h-44 w-auto max-w-full object-contain transition group-hover:scale-105 ${w.status === 'paused' ? 'opacity-50 grayscale' : ''}`} />
      <span className="mt-2 block text-sm font-bold leading-snug text-white">{w.called}</span>
      <span className="mt-0.5 block text-xs text-slate-400">{w.doing || (w.own ? w.role : STATUS_TEXT[w.status])}</span>
    </button>
  );
}
