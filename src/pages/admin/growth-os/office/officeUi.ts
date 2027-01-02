/** Estilos e textos partilhados pelas telas da planta. */
export const STATUS_TEXT = { free: 'Disponível', working: 'Trabalhando', review: 'Espera por você', paused: 'Em pausa' } as const;
export const STATUS_DOT = { free: 'bg-emerald-400', working: 'bg-sky-400 animate-pulse', review: 'bg-amber-400 animate-pulse', paused: 'bg-slate-500' } as const;
export const input = 'w-full rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-umbu-neon focus:outline-none';
export const btn = 'inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-umbu-neon';
export const primary = `${btn} bg-umbu-neon text-zinc-950 hover:brightness-110`;
export const ghost = `${btn} bg-white/10 text-white hover:bg-white/15`;
/** Para procurar sem ligar a acentos nem maiúsculas. */
export const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
