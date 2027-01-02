import { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { showToast } from '../../../../components/ui/Toast';
import { Field } from './Field';
import type { OfficeCall } from './officeApi';
import { ghost, input } from './officeUi';

/** Nome próprio de um agente ou especialista. Vazio volta a mostrar só a função. */
export function NameField({ id, label, names, call }: { id: string; label: string; names: Record<string, string>; call: OfficeCall }) {
  const saved = names[id] || '';
  const [v, setV] = useState(saved);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await call('office_name', { key: id, name: v.trim() }); showToast(v.trim() ? 'Nome guardado.' : 'Nome retirado.', 'success'); } catch (e) { showToast((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="flex items-end gap-2">
      <div className="min-w-0 flex-1"><Field label={label} tip="O nome que você quer dar a este agente. Aparece na planta e nas conversas, e serve para o chamar: @nome e o pedido. Deixe vazio para mostrar só a função."><input maxLength={30} value={v} onChange={(e) => setV(e.target.value)} placeholder="Ex.: Ana" className={input} /></Field></div>
      <button type="submit" aria-label={`Guardar ${label.toLowerCase()}`} disabled={busy || v.trim() === saved} className={`${ghost} !px-3`}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}</button>
    </form>
  );
}
