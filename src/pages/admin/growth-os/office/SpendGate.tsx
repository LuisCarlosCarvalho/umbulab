import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { showToast } from '../../../../components/ui/Toast';
import { Field } from './Field';
import { when, type OfficeCall, type OfficeOrder } from './officeApi';
import { ghost, input, primary } from './officeUi';

/** Decisão L2: autorizar, ou não, o gasto de um pedido já revisto. Só regista; nada é ligado a partir daqui. */
export function SpendGate({ order, call, onChanged }: { order: OfficeOrder; call: OfficeCall; onChanged: (o: OfficeOrder) => void }) {
  const last = [...order.decisions].reverse().find((d) => d.level === 'L2');
  const [form, setForm] = useState(false);
  const [f, setF] = useState({ account: '', period: '', currency: order.currency || 'EUR', cap: '' });
  const [busy, setBusy] = useState(false);
  if (order.status !== 'completed' || !order.gates.includes('L2')) return null;
  const opinion = order.steps.some((s) => s.agent === 'finance_analyst' && s.status === 'done');
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((v) => ({ ...v, [k]: e.target.value }));
  const send = async (decision: 'approved' | 'refused') => {
    setBusy(true);
    try { onChanged((await call<{ order: OfficeOrder }>('office_spend', { id: order.id, decision, ...f, cap: Number(f.cap.replace(',', '.')) })).order); setForm(false); } catch (e) { showToast((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  return (
    <section aria-label="Autorização de gasto" className="space-y-3 rounded-2xl bg-amber-400/10 p-4 ring-1 ring-amber-400/40">
      <div><h4 className="text-sm font-extrabold !text-white">L2 · Autorização de gasto</h4>
        <p className="mt-1 text-xs text-slate-300">{last ? `${last.decision === 'approved' ? 'Autorizado' : 'Não autorizado'} em ${when(last.at)}${last.details ? `: ${last.details}` : ''}.` : 'Pendente. Nenhum anúncio pode ser ligado sem esta decisão.'}</p></div>
      {!opinion ? <p className="text-xs text-amber-100">Falta o parecer financeiro. Peça a campanha ao Diretor, que o inclui no plano.</p> : form ? (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void send('approved'); }}>
          <Field label="Conta e canal" tip="Onde o dinheiro vai ser gasto, por exemplo Meta Ads da UmbuLab."><input required minLength={2} maxLength={120} value={f.account} onChange={set('account')} className={input} /></Field>
          <Field label="Período" tip="Datas em que a autorização vale."><input required minLength={2} maxLength={120} value={f.period} onChange={set('period')} placeholder="10 a 17 de janeiro" className={input} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Teto" tip="Valor máximo para todo o período."><input required inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" value={f.cap} onChange={set('cap')} placeholder="100" className={input} /></Field>
            <Field label="Moeda" tip="A moeda da conta de anúncios."><select value={f.currency} onChange={set('currency')} className={`${input} [&>option]:text-zinc-900`}>{['EUR', 'BRL', 'USD'].map((c) => <option key={c}>{c}</option>)}</select></Field>
          </div>
          <p className="text-xs text-slate-400">Fica o registro da sua decisão. Ligar o anúncio continua a ser feito por você.</p>
          <div className="flex gap-2"><button type="button" onClick={() => setForm(false)} className={`${ghost} flex-1`}>Voltar</button><button type="submit" disabled={busy} className={`${primary} flex-1`}>{busy && <Loader2 size={15} className="animate-spin" />} Autorizar</button></div>
        </form>
      ) : <div className="flex gap-2"><button type="button" disabled={busy} onClick={() => void send('refused')} className={`${ghost} flex-1`}>Não autorizar</button><button type="button" onClick={() => setForm(true)} className={`${primary} flex-1`}>{last ? 'Nova autorização' : 'Autorizar gasto'}</button></div>}
    </section>
  );
}
