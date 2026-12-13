import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, Copy, Loader2, Megaphone, Plug, RefreshCw, Square, Volume2, XCircle } from 'lucide-react';
import type { CampaignRecord } from '../../../../types/growthOs';
import { decideCampaign, listCampaigns } from '../services/growthOsRuntime';
import { CoordinatorSpeechController, loadVoicePreferences, naturalVoiceHint } from '../utils/coordinatorVoiceEngine';
import { showToast } from '../../../../components/ui/Toast';

const AGENT_LABEL: Record<string, string> = {
  ops_director: 'Diretor de Operações',
  commercial_analyst: 'Estrategista Comercial',
  marketing_seo: 'Marketing & SEO',
  creative_director: 'Diretor Criativo',
  traffic_manager: 'Gestor de Tráfego',
  finance_analyst: 'Analista Financeiro',
  quality_auditor: 'Auditor de Qualidade',
};
const CHANNEL_LABEL: Record<string, string> = {
  meta_facebook: 'Facebook',
  meta_instagram: 'Instagram',
  google_search: 'Google Ads',
  email: 'E-mail',
  whatsapp: 'WhatsApp',
};
const STATE_LABEL: Record<string, { label: string; tone: string }> = {
  pending: { label: 'Aguarda aprovação', tone: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  approved: { label: 'Aprovada — não publicada', tone: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  rejected: { label: 'Rejeitada', tone: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300' },
};

const copyText = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    showToast('Copiado.', 'success');
  } catch {
    showToast('Não foi possível copiar.', 'error');
  }
};

/**
 * Campanhas reais geradas a partir de oportunidades (leads da prospeção ou produtos importados).
 * Tudo vem do Supabase: etapas de cada especialista, aprovação e estado de publicação.
 */
export const CampaignsPanel: React.FC = () => {
  const [campaigns, setCampaigns] = useState<CampaignRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const [voiceInfo, setVoiceInfo] = useState<string | null>(null);
  const speechRef = useRef<CoordinatorSpeechController | null>(null);

  const [searchParams, setSearchParams] = useSearchParams();
  const requestedCode = searchParams.get('campaign');

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listCampaigns();
      setCampaigns(list);
      setError(null);
      // Abre a campanha pedida pelo atalho do lead/produto (?campaign=CMP-...), senão a mais recente.
      const requested = requestedCode ? list.find((c) => c.code === requestedCode) : null;
      setSelectedId((cur) => requested?.id || cur || list[0]?.id || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [requestedCode]);

  useEffect(() => {
    void refresh();
    return () => speechRef.current?.stopSpeaking();
  }, [refresh]);

  const selected = campaigns.find((c) => c.id === selectedId) || null;
  const state = (c: CampaignRecord) => (c.approval?.status === 'approved' ? 'approved' : c.approval?.status === 'rejected' ? 'rejected' : 'pending');

  const decide = async (decision: 'approved' | 'rejected') => {
    if (!selected) return;
    setBusy(true);
    try {
      await decideCampaign(selected.id, decision, notes);
      setNotes('');
      await refresh();
      showToast(decision === 'approved' ? 'Campanha aprovada. Nada foi publicado nem enviado.' : 'Campanha rejeitada.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const speak = () => {
    if (!selected) return;
    if (!speechRef.current) speechRef.current = new CoordinatorSpeechController(undefined, (s) => setSpeaking(s));
    // Fala no português do mercado da campanha (pt-BR para Brasil, pt-PT para Portugal).
    const prefs = { ...loadVoicePreferences(), enabled: true, locale: selected.metadata.options.market === 'BR' ? ('pt-BR' as const) : ('pt-PT' as const) };
    const r = speechRef.current.speak(selected.voice_summary, prefs, `campaign-${selected.id}-${Date.now()}`);
    setVoiceInfo(
      r.spoken
        ? `Voz ativa: ${r.selectedVoice ? `${r.selectedVoice.name} (${r.selectedVoice.quality_label})` : 'voz do sistema'} • ${prefs.locale}${naturalVoiceHint(r.selectedVoice) ? ` — ${naturalVoiceHint(r.selectedVoice)}` : ''}`
        : `Não foi possível falar: ${r.reason}`
    );
  };

  return (
    <section aria-labelledby="campaigns-title" className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-umbu-cardLight dark:bg-umbu-cardDark p-4 sm:p-5 space-y-4">
      <div className="space-y-2">
        <div className="flex items-center gap-2 flex-wrap justify-between">
          <h3 id="campaigns-title" className="text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white flex items-center gap-2">
            <Megaphone size={18} className="text-umbu-primary dark:text-umbu-secondary" aria-hidden="true" />
            Campanhas reais ({campaigns.length})
          </h3>
          <button type="button" onClick={() => void refresh()} className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 dark:border-zinc-700 px-2 py-1 text-xs font-bold">
            <RefreshCw size={12} /> Atualizar
          </button>
        </div>
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/60 p-3 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
          <p className="font-bold text-zinc-900 dark:text-white mb-1">Como funciona:</p>
          <ol className="list-decimal pl-5 space-y-0.5">
            <li>Em Oportunidades, abra um lead da prospeção ou um produto importado e clique em "Gerar campanha completa".</li>
            <li>O Diretor de Operações coordena os especialistas necessários; cada um entrega o seu resultado ao seguinte e tudo fica guardado no Supabase.</li>
            <li>Aqui revê proposta, textos A/B, canais, UTMs, custos e a verificação de qualidade, e aprova ou rejeita.</li>
            <li>Aprovar não publica nem envia nada: os conectores Meta/Google aguardam conexão e a ativação de despesa exige nova autorização.</li>
          </ol>
        </div>
      </div>

      {error && <p role="alert" className="text-xs text-red-700 dark:text-red-300">Não foi possível carregar as campanhas: {error}</p>}
      {loading && !campaigns.length && <p className="text-xs text-zinc-500 inline-flex items-center gap-1"><Loader2 size={12} className="animate-spin" /> A carregar…</p>}
      {!loading && !campaigns.length && !error && (
        <p className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 p-4 text-sm text-zinc-600 dark:text-zinc-400">
          Ainda não há campanhas. Gere a primeira a partir de um lead ou produto em Oportunidades.
        </p>
      )}

      {campaigns.length > 0 && (
        <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
          <ul className="xl:col-span-2 space-y-2 max-h-[640px] overflow-y-auto pr-1" aria-label="Lista de campanhas">
            {campaigns.map((c) => {
              const st = STATE_LABEL[state(c)];
              return (
                <li key={c.id}>
                  <button type="button" onClick={() => setSelectedId(c.id)} aria-pressed={selectedId === c.id}
                    className={`w-full text-left rounded-xl border p-3 ${selectedId === c.id ? 'border-umbu-primary bg-emerald-50/70 dark:bg-emerald-950/30' : 'border-zinc-200 dark:border-zinc-800 bg-white/60 dark:bg-zinc-900/50'}`}>
                    <p className="font-bold text-sm text-zinc-900 dark:text-white truncate">{c.title}</p>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">{c.code} • {c.metadata.campaign_kind === 'lead' ? 'Lead da prospeção' : 'Produto importado'} • {new Date(c.created_at).toLocaleString('pt-PT')}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                      <span className={`rounded-full px-2 py-0.5 ${st.tone}`}>{st.label}</span>
                      <span className="rounded-full px-2 py-0.5 bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">{c.metadata.options.channels.map((ch) => CHANNEL_LABEL[ch] || ch).join(' • ')}</span>
                      <span className="rounded-full px-2 py-0.5 bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">{c.steps.length} especialistas</span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>

          {selected && (
            <article className="xl:col-span-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/60 p-4 space-y-3 text-sm" aria-live="polite">
              <header className="space-y-1">
                <h4 className="font-extrabold text-zinc-900 dark:text-white">{selected.title} <span className="text-xs font-normal text-zinc-500">({selected.code})</span></h4>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">{selected.objective}</p>
                <p className="text-xs">
                  <strong>Objetivo:</strong> {selected.metadata.options.objective} • <strong>Orçamento previsto:</strong> {(selected.metadata.options.monthly_budget_cents / 100).toFixed(2)} {selected.metadata.options.currency}/mês (não ativado) • <strong>Custo IA:</strong> 0
                </p>
                <p className="text-[11px] text-zinc-500">{selected.metadata.generation_note}</p>
              </header>

              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={speak} className="inline-flex items-center gap-1 rounded-lg border border-sky-500/50 bg-sky-600/10 px-2.5 py-1 text-xs font-bold text-sky-800 dark:text-sky-200">
                  <Volume2 size={13} /> Diretor explica a campanha
                </button>
                {speaking && (
                  <button type="button" onClick={() => speechRef.current?.stopSpeaking()} className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 dark:border-zinc-700 px-2.5 py-1 text-xs font-bold">
                    <Square size={12} /> Parar fala
                  </button>
                )}
                {voiceInfo && <span className="text-[11px] text-zinc-500">{voiceInfo}</span>}
              </div>

              <ol className="space-y-2" aria-label="Especialistas e resultados">
                {selected.steps.map((s, i) => (
                  <li key={s.id} className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-2.5">
                    <p className="text-xs font-bold text-zinc-900 dark:text-white">
                      {i + 1}. {AGENT_LABEL[s.assigned_agent] || s.assigned_agent} — {s.title}
                    </p>
                    <p className="text-[11px] text-zinc-500">Entrada: {s.input_payload?.input_summary || s.description} • Fontes: {(s.input_payload?.sources_used || []).join(', ') || '—'}</p>
                    <StepOutput agent={s.assigned_agent} output={s.output_payload || {}} />
                  </li>
                ))}
              </ol>

              <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-2.5 text-xs space-y-1">
                <p className="font-bold text-zinc-900 dark:text-white inline-flex items-center gap-1.5"><Plug size={13} /> Publicação e resultados</p>
                <ul className="space-y-0.5">
                  {selected.metadata.connectors.map((c) => (
                    <li key={c.key}><strong>{c.label}:</strong> {c.status === 'awaiting_connection' ? 'aguarda conexão' : 'desligado fora de produção'} — {c.requirement}</li>
                  ))}
                </ul>
                <p><strong>Resultados reais:</strong> {selected.metadata.results.note}</p>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-bold text-zinc-900 dark:text-white">
                  Aprovação humana — {STATE_LABEL[state(selected)].label}
                  {selected.approval?.decision_notes ? ` (nota: ${selected.approval.decision_notes})` : ''}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setSearchParams((prev) => {
                      const n = new URLSearchParams(prev);
                      n.set('section', 'campaign_calendar');
                      n.set('campaign', selected.id);
                      return n;
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-umbu-primary/60 px-3 py-1.5 text-xs font-bold text-umbu-primary dark:text-umbu-neon"
                >
                  Agendar publicações no calendário →
                </button>
                {state(selected) === 'pending' && (
                  <>
                    <input className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-xs" placeholder="Nota da decisão (opcional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
                    <div className="flex gap-2">
                      <button type="button" disabled={busy} onClick={() => void decide('approved')} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">
                        <CheckCircle2 size={13} /> Aprovar (não publica)
                      </button>
                      <button type="button" disabled={busy} onClick={() => void decide('rejected')} className="inline-flex items-center gap-1.5 rounded-lg border border-red-400 px-3 py-1.5 text-xs font-bold text-red-700 dark:text-red-300 disabled:opacity-50">
                        <XCircle size={13} /> Rejeitar
                      </button>
                    </div>
                  </>
                )}
              </div>
            </article>
          )}
        </div>
      )}
    </section>
  );
};

const StepOutput: React.FC<{ agent: string; output: Record<string, any> }> = ({ agent, output }) => {
  if (agent === 'ops_director') {
    return <p className="text-xs mt-1">Plano: {(output.plan || []).map((a: string) => AGENT_LABEL[a] || a).join(' → ')}. {output.reason} {output.external_actions}</p>;
  }
  if (agent === 'commercial_analyst') {
    return (
      <div className="text-xs mt-1 space-y-0.5">
        {output.service && <p><strong>Serviço:</strong> {output.service}</p>}
        {output.offer && <p><strong>Oferta:</strong> {output.offer} • preço na origem: {output.price_on_source} • lucro/venda: {output.unit_profit ?? 'desconhecido'}</p>}
        {output.value_proposition && <p><strong>Proposta de valor:</strong> {output.value_proposition}</p>}
        {output.evidence_used?.length > 0 && <p><strong>Evidências usadas:</strong> {output.evidence_used.join(' | ')}</p>}
        {output.proposal && <p><strong>Proposta para {output.proposal.to}:</strong> {output.proposal.scope.join('; ')}. Investimento: {output.proposal.investment}</p>}
        {output.warnings?.length > 0 && <p className="text-amber-700 dark:text-amber-300">{output.warnings.join(' ')}</p>}
        {output.unknowns?.length > 0 && <p className="text-zinc-500">A confirmar: {output.unknowns.join(', ')}</p>}
      </div>
    );
  }
  if (agent === 'marketing_seo') {
    return <p className="text-xs mt-1"><strong>Palavras-chave a validar:</strong> {(output.keywords_to_validate || []).join(', ')}. {output.note}</p>;
  }
  if (agent === 'creative_director') {
    return (
      <div className="text-xs mt-1 space-y-1">
        {(output.ab_variants || []).map((v: any) => (
          <div key={v.variant} className="rounded border border-zinc-200 dark:border-zinc-800 p-1.5">
            <p><strong>Variante {v.variant}</strong> ({v.angle}) — <em>{v.headline}</em></p>
            <p>{v.primary_text}</p>
            <p>CTA: {v.cta}</p>
          </div>
        ))}
        {output.google_ads && <p><strong>Google:</strong> {output.google_ads.headlines.join(' | ')} — {output.google_ads.descriptions.join(' ')}</p>}
        {output.email_draft && (
          <p className="flex items-center gap-1"><strong>E-mail (rascunho):</strong> <button type="button" className="underline inline-flex items-center gap-0.5" onClick={() => void copyText(output.email_draft)}><Copy size={11} /> copiar</button></p>
        )}
        {output.whatsapp_draft && <p><strong>WhatsApp (rascunho):</strong> {output.whatsapp_draft}</p>}
        {output.social_post && <p className="whitespace-pre-line"><strong>Post:</strong> {output.social_post}</p>}
        <p className="text-zinc-500">{output.images_note}</p>
        {(output.images || []).map((u: string) => <img key={u} src={u} alt="Criativo anexado" className="h-20 rounded border border-zinc-200 dark:border-zinc-800" />)}
      </div>
    );
  }
  if (agent === 'traffic_manager') {
    return (
      <div className="text-xs mt-1 space-y-0.5">
        <p><strong>Público:</strong> {output.audience?.description} • região {output.audience?.region}</p>
        {(output.channels || []).map((c: any) => (
          <p key={c.channel}><strong>{c.label}:</strong> {c.utm_urls.map((u: any) => <a key={u.variant} href={u.url} target="_blank" rel="noreferrer" className="underline mr-2">UTM {u.variant}</a>)}</p>
        ))}
        <p>{output.ab_test}</p>
        <p className="text-zinc-500">{output.publication}</p>
      </div>
    );
  }
  if (agent === 'finance_analyst') {
    return (
      <p className="text-xs mt-1">
        Orçamento previsto {(output.planned_ad_budget_cents / 100).toFixed(2)} {output.currency}/mês • custo IA {output.ai_cost_cents} • CPA máximo {output.max_cpa_cents != null ? `${(output.max_cpa_cents / 100).toFixed(2)} ${output.currency}` : 'indefinido'} • despesa ativada: {output.spend_activated ? 'sim' : 'não'}. {(output.flags || []).join(' ')}
      </p>
    );
  }
  if (agent === 'quality_auditor') {
    return (
      <ul className="text-xs mt-1 space-y-0.5">
        {(output.checks || []).map((c: any) => (
          <li key={c.check} className={c.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}>{c.ok ? '✓' : '✗'} {c.check} — {c.detail}</li>
        ))}
      </ul>
    );
  }
  return null;
};

export default CampaignsPanel;
