import { ORDER_TEXT, when, type OfficeOrder } from './officeApi';

export function Title({ title, sub }: { title: string; sub: string }) {
  return <div className="pr-10"><h3 className="text-xl font-extrabold !text-white">{title}</h3><p className="mt-1 text-sm text-slate-400">{sub}</p></div>;
}
export function Part({ title, children }: { title: string; children: React.ReactNode }) {
  return <section><h4 className="text-xs font-bold !text-slate-400">{title}</h4><div className="mt-1 text-sm text-slate-200">{children}</div></section>;
}
export function OrderList({ orders, onOrder, empty }: { orders: OfficeOrder[]; onOrder: (id: string) => void; empty: string }) {
  if (!orders.length) return <p className="rounded-2xl bg-white/[0.04] p-4 text-sm text-slate-400">{empty}</p>;
  return (
    <ul className="space-y-2">
      {orders.map((o) => (
        <li key={o.id}>
          <button type="button" onClick={() => onOrder(o.id)} className="w-full rounded-2xl bg-white/[0.05] p-3 text-left ring-1 ring-white/10 hover:bg-white/10">
            <span className="flex items-start justify-between gap-2"><span className="text-sm font-bold text-white">{o.title}</span><span className={`shrink-0 text-[11px] font-bold ${o.status === 'waiting_approval' || o.status === 'failed' ? 'text-amber-300' : o.status === 'completed' ? 'text-emerald-300' : 'text-slate-400'}`}>{ORDER_TEXT[o.status]}</span></span>
            <span className="mt-2 block h-1 overflow-hidden rounded-full bg-white/10"><span className="block h-full bg-umbu-neon" style={{ width: `${o.progress}%` }} /></span>
            <span className="mt-1.5 block text-[11px] text-slate-500">{when(o.created_at)}{o.target_name ? ` · ${o.target_name}` : ''}{o.source === 'telegram' ? ' · pelo Telegram' : o.source === 'routine' ? ' · rotina' : ''}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
