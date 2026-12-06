import React from 'react';
import { ShieldCheck, AlertTriangle } from 'lucide-react';
import { useGrowthOsRuntime } from '../services/growthOsRuntime';

/**
 * Faixa compacta de transparência operacional: "Como funciona" em 3 passos (sempre visível,
 * o Growth OS é explicativo) ou, com o kill-switch ativo, o motivo da pausa.
 * Os indicadores numéricos passaram para os cartões do cabeçalho (GrowthOsShell).
 */
export const GrowthOsStatusBanner: React.FC = () => {
  const state = useGrowthOsRuntime();
  const isPaused = state.system_controls.pause_new_executions;

  if (isPaused) {
    return (
      <div role="region" aria-label="Estado Operacional do AI Growth OS"
        className="flex items-start gap-3 rounded-2xl border border-red-300/80 bg-red-50 p-3.5 text-red-950 dark:border-red-800/70 dark:bg-red-950/40 dark:text-red-100">
        <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
        <p className="text-sm leading-relaxed">
          <strong>Controlo de emergência ativo — novas missões pausadas.</strong> Motivo: {state.system_controls.emergency_reason}. Pode reativar o
          sistema em <strong>Relatórios</strong>.
        </p>
      </div>
    );
  }

  const steps = ['Define o objetivo ou escolhe um assistente', 'A equipa de IA prepara a proposta', 'Aguarda a sua aprovação antes de concluir'];
  return (
    <div role="region" aria-label="Como funciona o AI Growth OS"
      className="flex flex-col 2xl:flex-row 2xl:items-center gap-3 rounded-2xl border border-zinc-200 bg-white/80 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900/60">
      <p className="inline-flex shrink-0 items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-umbu-primary dark:text-umbu-neon">
        <ShieldCheck size={16} aria-hidden="true" /> Como funciona
      </p>
      <ol className="grid flex-1 grid-cols-1 md:grid-cols-3 gap-2" aria-label="Como funciona">
        {steps.map((step, idx) => (
          <li key={step} className="flex items-start gap-2 text-sm font-semibold leading-snug text-zinc-800 dark:text-zinc-200">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-umbu-primary text-xs font-bold text-white">{idx + 1}</span>
            {step}
          </li>
        ))}
      </ol>
      <p className="text-[11px] text-zinc-500 2xl:max-w-[16rem]">Nenhuma despesa, envio ou publicação externa acontece sozinha.</p>
    </div>
  );
};
