import React, { useState } from 'react';
import { Loader2, Megaphone } from 'lucide-react';
import type { CampaignChannelKey, CampaignOptionsInput } from '../../../../types/growthOs';
import { generateCampaignFromOpportunity } from '../services/growthOsRuntime';
import { showToast } from '../../../../components/ui/Toast';

const CHANNELS: Array<{ key: CampaignChannelKey; label: string }> = [
  { key: 'meta_instagram', label: 'Instagram' },
  { key: 'meta_facebook', label: 'Facebook' },
  { key: 'google_search', label: 'Google Ads' },
  { key: 'email', label: 'E-mail' },
  { key: 'whatsapp', label: 'WhatsApp' },
];

/**
 * Gera um pacote de campanha completo a partir de uma oportunidade real (lead ou produto):
 * a cadeia de especialistas corre no servidor, fica guardada no Supabase e aguarda aprovação.
 * Não envia mensagens, não publica e não ativa despesas.
 */
export const GenerateCampaignForm: React.FC<{
  opportunityId: string;
  kind: 'lead' | 'product';
  defaultChannels?: CampaignChannelKey[];
  existingCodes?: string[];
  onGenerated?: (code: string) => void;
}> = ({ opportunityId, kind, defaultChannels, existingCodes = [], onGenerated }) => {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [opts, setOpts] = useState<CampaignOptionsInput>({
    channels: defaultChannels || (kind === 'lead' ? ['meta_instagram', 'meta_facebook', 'google_search', 'email'] : ['meta_instagram', 'meta_facebook', 'google_search']),
    objective: kind === 'lead' ? 'leads' : 'sales',
    monthly_budget_cents: 0,
    landing_url: kind === 'lead' ? 'https://umbulab.com/diagnostico-digital' : '',
    image_urls: [],
  });
  const [imagesText, setImagesText] = useState('');

  const submit = async () => {
    setBusy(true);
    try {
      const r = await generateCampaignFromOpportunity(opportunityId, {
        ...opts,
        image_urls: imagesText.split(/\s+/).map((s) => s.trim()).filter(Boolean),
      });
      showToast(`Campanha ${r.code} gerada por ${r.steps} especialistas e guardada. Aguarda a sua aprovação em "Campanhas A/B".`, 'success');
      setOpen(false);
      onGenerated?.(r.code);
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-lg border border-violet-300/60 dark:border-violet-900/60 p-2 space-y-2 text-xs">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="font-bold text-zinc-900 dark:text-white inline-flex items-center gap-1.5">
          <Megaphone size={13} aria-hidden="true" /> Campanha comercial
        </p>
        {existingCodes.length > 0 && <span className="text-zinc-600 dark:text-zinc-400">Já gerada: {existingCodes.join(', ')}</span>}
        <button type="button" onClick={() => setOpen((v) => !v)} className="rounded-lg bg-violet-600 px-2.5 py-1 font-bold text-white">
          {open ? 'Fechar' : existingCodes.length ? 'Gerar nova versão' : 'Gerar campanha completa'}
        </button>
      </div>
      {open && (
        <div className="space-y-2">
          <p className="text-zinc-600 dark:text-zinc-400">
            Os especialistas preparam proposta de valor, conteúdos, criativos A/B, estrutura com UTMs, verificação financeira e de qualidade — usando só dados reais desta oportunidade. Nada é enviado nem publicado.
          </p>
          <fieldset className="flex flex-wrap gap-2">
            <legend className="font-bold mb-1">Canais</legend>
            {CHANNELS.map((c) => (
              <label key={c.key} className="inline-flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={opts.channels.includes(c.key)}
                  onChange={(e) => setOpts({ ...opts, channels: e.target.checked ? [...opts.channels, c.key] : opts.channels.filter((x) => x !== c.key) })}
                />
                {c.label}
              </label>
            ))}
          </fieldset>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className="space-y-0.5">
              <span className="font-bold">Objetivo</span>
              <select className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1" value={opts.objective} onChange={(e) => setOpts({ ...opts, objective: e.target.value as CampaignOptionsInput['objective'] })}>
                <option value="leads">Gerar contactos (leads)</option>
                <option value="sales">Vendas</option>
                <option value="traffic">Tráfego para o site</option>
                <option value="awareness">Notoriedade</option>
              </select>
            </label>
            <label className="space-y-0.5">
              <span className="font-bold">Orçamento previsto de anúncios / mês</span>
              <input type="number" min={0} step={1} className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1"
                value={opts.monthly_budget_cents / 100} onChange={(e) => setOpts({ ...opts, monthly_budget_cents: Math.round(Number(e.target.value) * 100) })} />
            </label>
            <label className="space-y-0.5 sm:col-span-2">
              <span className="font-bold">Página de destino (https)</span>
              <input className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1" placeholder="https://..." value={opts.landing_url} onChange={(e) => setOpts({ ...opts, landing_url: e.target.value })} />
            </label>
            <label className="space-y-0.5 sm:col-span-2">
              <span className="font-bold">Imagens (URLs https .png/.jpg/.webp, separadas por espaço) — opcional</span>
              <input className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1" value={imagesText} onChange={(e) => setImagesText(e.target.value)} />
            </label>
          </div>
          <button type="button" disabled={busy || !opts.channels.length} onClick={submit} className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 font-bold text-white disabled:opacity-50">
            {busy ? <Loader2 size={13} className="animate-spin" /> : <Megaphone size={13} />} Gerar e guardar para aprovação
          </button>
        </div>
      )}
    </div>
  );
};

export default GenerateCampaignForm;
