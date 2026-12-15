import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight, Loader2, Megaphone } from 'lucide-react';
import type { CampaignChannelKey, CampaignOptionsInput, CampaignRecord } from '../../../../types/growthOs';
import { generateCampaignFromOpportunity, listCampaigns } from '../services/growthOsRuntime';

const PUBLICATION_LABEL: Record<string, { label: string; tone: string }> = {
  draft_pending_approval: { label: 'Aguarda aprovação', tone: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  approved_not_published: { label: 'Aprovada (não publicada)', tone: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  rejected: { label: 'Rejeitada', tone: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300' },
};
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
  /** URL de destino sugerido (ex.: ligação rastreada do afiliado). */
  defaultLandingUrl?: string;
  defaultChannels?: CampaignChannelKey[];
  existingCodes?: string[];
  projectId?: string | null;
  onGenerated?: (code: string) => void;
}> = ({ opportunityId, kind, defaultLandingUrl, defaultChannels, existingCodes = [], projectId, onGenerated }) => {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [opts, setOpts] = useState<CampaignOptionsInput>({
    channels: defaultChannels || (kind === 'lead' ? ['meta_instagram', 'meta_facebook', 'google_search', 'email'] : ['meta_instagram', 'meta_facebook', 'google_search']),
    objective: kind === 'lead' ? 'leads' : 'sales',
    monthly_budget_cents: 0,
    landing_url: defaultLandingUrl || (kind === 'lead' ? 'https://umbulab.com/diagnostico-digital' : ''),
    image_urls: [],
  });
  const [imagesText, setImagesText] = useState('');
  const [linked, setLinked] = useState<CampaignRecord[]>([]);
  const [, setSearchParams] = useSearchParams();
  const codesKey = existingCodes.join(',');

  // Campanhas já geradas para esta oportunidade (estado real no Supabase).
  useEffect(() => {
    if (!codesKey) {
      setLinked([]);
      return;
    }
    let alive = true;
    listCampaigns()
      .then((all) => alive && setLinked(all.filter((c) => c.metadata.opportunity_id === opportunityId)))
      .catch(() => alive && setLinked([]));
    return () => {
      alive = false;
    };
  }, [codesKey, opportunityId]);

  const openCampaign = (code: string) =>
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', 'growth_os');
      next.set('section', 'ab_campaigns');
      next.set('campaign', code);
      return next;
    });

  const submit = async () => {
    setBusy(true);
    try {
      const r = await generateCampaignFromOpportunity(opportunityId, {
        ...opts,
        image_urls: imagesText.split(/\s+/).map((s) => s.trim()).filter(Boolean),
      }, projectId);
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
        <button type="button" onClick={() => setOpen((v) => !v)} className="rounded-lg bg-violet-600 px-2.5 py-1 font-bold text-white">
          {open ? 'Fechar' : existingCodes.length ? 'Gerar nova versão' : 'Gerar campanha completa'}
        </button>
      </div>
      <p className="text-zinc-600 dark:text-zinc-400">
        Como funciona: o Diretor de Operações coordena 6 especialistas que preparam a proposta, os anúncios A/B, os links com UTM, o orçamento e a verificação de qualidade, só com dados reais. A campanha fica a aguardar a sua aprovação em "Campanhas A/B"; nada é publicado.
      </p>
      {linked.length > 0 && (
        <ul className="space-y-1">
          {linked.map((c) => {
            const st = PUBLICATION_LABEL[c.metadata.publication_state] || { label: c.status, tone: 'bg-zinc-200 text-zinc-700' };
            return (
              <li key={c.id} className="flex items-center justify-between gap-2 flex-wrap rounded-lg bg-violet-50 dark:bg-violet-950/30 px-2 py-1">
                <span>
                  <strong>{c.code}</strong> • {new Date(c.created_at).toLocaleDateString('pt-PT')}{' '}
                  <span className={`ml-1 rounded-full px-2 py-0.5 font-bold ${st.tone}`}>{st.label}</span>
                </span>
                <button type="button" onClick={() => openCampaign(c.code)} className="inline-flex items-center gap-1 font-bold text-violet-700 dark:text-violet-300 underline">
                  {c.metadata.publication_state === 'draft_pending_approval' ? 'Rever e aprovar' : 'Ver campanha'} <ArrowRight size={12} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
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
