import { cloneElement, useId, type ReactElement } from 'react';
import { HelpTip } from '../../../../components/ui/HelpTip';

/** Rótulo ligado ao campo por id: a dica é um botão e não pode ficar dentro do <label>. */
export function Field({ label, tip, children }: { label: string; tip: string; children: ReactElement<{ id?: string }> }) {
  const id = useId();
  return (
    <div className="space-y-1.5 text-xs font-semibold text-slate-300">
      <span className="flex items-center gap-1.5"><label htmlFor={id}>{label}</label> <HelpTip text={tip} /></span>
      {cloneElement(children, { id })}
    </div>
  );
}
