import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  FileSearch,
  Globe,
  Loader2,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
  XCircle,
  MessageSquareText,
  Clock,
  RefreshCw,
  X,
  History,
  Mail,
  Copy,
} from 'lucide-react';
import type { B2bLeadRecord, B2bSearchHistoryItem, B2bSearchInput, B2bSearchResponse } from '../../../../types/growthOs';
import {
  B2B_SECTOR_OPTIONS,
  listB2bLeadBase,
  markB2bLeadContacted,
  refreshB2bDiagnosticReport,
  prepareB2bOutreachDraft,
  reviewB2bOutreachDraft,
  searchB2bCompanies,
  startB2bLeadDiagnostic,
  validateB2bLeadCnpj,
} from '../services/growthOsRuntime';
import { showToast } from '../../../../components/ui/Toast';
import { GenerateCampaignForm } from './GenerateCampaignForm';

const SERVICE_OPTIONS = [
  { key: 'website', label: 'Criação de website' },
  { key: 'seo', label: 'SEO local' },
  { key: 'diagnostic', label: 'Diagnóstico Digital' },
  { key: 'branding', label: 'Branding' },
  { key: 'automation', label: 'Automação / WhatsApp' },
];

const STAGE_LABELS: Record<string, { label: string; tone: string }> = {
  identified: { label: 'Identificado', tone: 'bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200' },
  diagnostic_ready: { label: 'Diagnóstico feito', tone: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300' },
  outreach_draft: { label: 'Rascunho por aprovar', tone: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  ready_to_contact: { label: 'Aprovado — não enviado', tone: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  contacted: { label: 'Contactado', tone: 'bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300' },
};

const inputCls =
  'w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-umbu-primary';

/**
 * Prospeção B2B real: pesquisa empresas no OpenStreetMap (fonte pública), grava os leads no
 * Supabase, qualifica com sinais observados e encaminha para Diagnóstico Digital e rascunho de
 * abordagem — sempre com aprovação humana e sem envio automático.
 */
export const B2bProspectingPanel: React.FC = () => {
  const [form, setForm] = useState<B2bSearchInput>({
    country: 'PT',
    region: 'Aveiro',
    city: 'Aveiro',
    radius_km: 5,
    sector: 'health_dental',
    max_results: 15,
    service: 'website',
  });
  const [searching, setSearching] = useState(false);
  const [leads, setLeads] = useState<B2bLeadRecord[]>([]);
  const [history, setHistory] = useState<B2bSearchHistoryItem[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [current, setCurrent] = useState<B2bSearchResponse | null>(null);
  const [sourcesOn, setSourcesOn] = useState<{ overture_maps: boolean; foursquare_os_places: boolean; openstreetmap: boolean }>({ overture_maps: true, foursquare_os_places: true, openstreetmap: true });
  const [sourceStatus, setSourceStatus] = useState<Record<string, { state: 'running' | 'done' | 'error'; detail: string }>>({});
  const [currentError, setCurrentError] = useState<string | null>(null);
  const [view, setView] = useState<'current' | 'base'>('current');
  const [elapsed, setElapsed] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const [busyLead, setBusyLead] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftEdits, setDraftEdits] = useState<Record<string, string>>({});

  const refresh = useCallback(async () => {
    try {
      const base = await listB2bLeadBase();
      setLeads(base.leads);
      setHistory(base.searches);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const replaceLead = (updated: B2bLeadRecord) => {
    setLeads((prev) => prev.map((l) => (l.id === updated.id ? { ...l, ...updated } : l)));
    setCurrent((prev) => (prev ? { ...prev, leads: prev.leads.map((l) => (l.id === updated.id ? { ...l, ...updated } : l)) } : prev));
  };

  useEffect(() => {
    if (!searching) return;
    const started = Date.now();
    setElapsed(0);
    const id = window.setInterval(() => setElapsed(Math.round((Date.now() - started) / 1000)), 500);
    return () => window.clearInterval(id);
  }, [searching]);

  const runSearch = async (forceRefresh: boolean) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setSearching(true);
    setCurrentError(null);
    setView('current');
    const chosen = (['overture_maps', 'foursquare_os_places', 'openstreetmap'] as const).filter((k) => sourcesOn[k]);
    if (!chosen.length) {
      setSearching(false);
      setCurrentError('Escolha pelo menos uma fonte.');
      return;
    }
    setCurrent(null);
    setSelectedId(null);
    setSourceStatus(Object.fromEntries(chosen.map((k) => [k, { state: 'running', detail: 'a consultar…' }])));
    const merge = (r: B2bSearchResponse) =>
      setCurrent((prev) => {
        if (!prev) return r;
        const byId = new Map(prev.leads.map((l) => [l.id, l]));
        for (const l of r.leads) byId.set(l.id, l);
        const leadsMerged = Array.from(byId.values())
          .sort((a, b) => b.potential_score - a.potential_score)
          .slice(0, form.max_results);
        return { ...prev, leads: leadsMerged, timing: { ...prev.timing, total_ms: Math.max(prev.timing.total_ms, r.timing.total_ms) } };
      });
    try {
      await Promise.all(
        chosen.map(async (src) => {
          try {
            const r = await searchB2bCompanies(form, { signal: controller.signal, forceRefresh, source: src });
            merge(r);
            setSourceStatus((st) => ({
              ...st,
              [src]: {
                state: 'done',
                detail: `${r.leads.length} empresas • ${r.cache === 'none' ? `${(r.timing.total_ms / 1000).toFixed(1)} s${r.timing.overpass_endpoint ? ` (${r.timing.overpass_endpoint})` : ''}` : `em cache (${r.timing.total_ms} ms)`}`,
              },
            }));
          } catch (err) {
            setSourceStatus((st) => ({ ...st, [src]: { state: 'error', detail: err instanceof Error ? err.message : String(err) } }));
          }
        })
      );
      await refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setCurrentError(msg);
      if (!controller.signal.aborted) showToast(msg, 'error');
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setSearching(false);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(false);
  };

  const cancelSearch = () => {
    abortRef.current?.abort();
    setCurrentError('Pesquisa cancelada por si. Nenhum resultado parcial foi guardado.');
  };

  const runAction = async (leadId: string, fn: () => Promise<B2bLeadRecord | { lead: B2bLeadRecord }>, okMsg: string) => {
    setBusyLead(leadId);
    try {
      const out = await fn();
      replaceLead('lead' in out ? out.lead : out);
      showToast(okMsg, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusyLead(null);
    }
  };

  const selected = current?.leads.find((l) => l.id === selectedId) || leads.find((l) => l.id === selectedId) || null;
  const sectorLabel = (key?: string) => B2B_SECTOR_OPTIONS.find((o) => o.key === key)?.label || key || '—';

  return (
    <section
      aria-labelledby="b2b-prospecting-title"
      className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-umbu-cardLight dark:bg-umbu-cardDark p-4 sm:p-5 space-y-4"
    >
      <div className="space-y-2">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 id="b2b-prospecting-title" className="text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white flex items-center gap-2">
            <Building2 size={18} className="text-umbu-primary dark:text-umbu-secondary" aria-hidden="true" />
            Prospeção B2B Real
          </h3>
          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            Dados reais • OpenStreetMap
          </span>
          <span className="rounded-full bg-zinc-200 px-2.5 py-0.5 text-xs font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
            Agente: b2b_prospector
          </span>
        </div>
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/60 p-3 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
          <p className="font-bold text-zinc-900 dark:text-white mb-1">Como funciona:</p>
          <ol className="list-decimal pl-5 space-y-0.5">
            <li>Escolhe a região, o setor e o serviço que quer vender. O sistema pesquisa empresas reais no OpenStreetMap (fonte pública e gratuita).</li>
            <li>Cada empresa fica guardada no Supabase com a fonte, a data da consulta e uma pontuação explicada — só com sinais observados.</li>
            <li>Se a empresa tiver website, pode enviá-la para o Diagnóstico Digital (commercial_analyst, teto €0,10).</li>
            <li>O b2b_prospector prepara um rascunho de abordagem com factos verificados. Nada é enviado: o rascunho aguarda a sua aprovação.</li>
          </ol>
          <p className="mt-1.5 text-xs opacity-80">
            Não inventamos contactos nem websites. "Sem website no OpenStreetMap" não prova que a empresa não tenha site — confirme antes de contactar (RGPD/LGPD).
          </p>
        </div>
      </div>

      <form onSubmit={handleSearch} className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-2 items-end" aria-label="Pesquisa de empresas">
        <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400 space-y-1">
          <span>País</span>
          <select className={inputCls} value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value as 'PT' | 'BR' })}>
            <option value="PT">Portugal</option>
            <option value="BR">Brasil</option>
          </select>
        </label>
        <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400 space-y-1">
          <span>Distrito / Estado</span>
          <input className={inputCls} value={form.region || ''} onChange={(e) => setForm({ ...form, region: e.target.value })} />
        </label>
        <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400 space-y-1">
          <span>Cidade</span>
          <input className={inputCls} required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
        </label>
        <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400 space-y-1">
          <span>Raio (km)</span>
          <input className={inputCls} type="number" min={1} max={25} value={form.radius_km} onChange={(e) => setForm({ ...form, radius_km: Number(e.target.value) })} />
        </label>
        <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400 space-y-1 col-span-2 md:col-span-2 xl:col-span-2">
          <span>Setor</span>
          <select className={inputCls} value={form.sector} onChange={(e) => setForm({ ...form, sector: e.target.value })}>
            {B2B_SECTOR_OPTIONS.map((s) => (
              <option key={s.key} value={s.key}>{s.label}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400 space-y-1">
          <span>Serviço a oferecer</span>
          <select className={inputCls} value={form.service} onChange={(e) => setForm({ ...form, service: e.target.value })}>
            {SERVICE_OPTIONS.map((s) => (
              <option key={s.key} value={s.key}>{s.label}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-bold text-zinc-600 dark:text-zinc-400 space-y-1">
          <span>Máx. resultados</span>
          <input className={inputCls} type="number" min={1} max={50} value={form.max_results} onChange={(e) => setForm({ ...form, max_results: Number(e.target.value) })} />
        </label>
        <fieldset className="col-span-2 md:col-span-4 xl:col-span-8 flex flex-wrap gap-3 text-xs text-zinc-700 dark:text-zinc-300">
          <legend className="font-bold text-zinc-600 dark:text-zinc-400 mb-1">Fontes (consultadas em paralelo)</legend>
          <label className="inline-flex items-center gap-1.5">
            <input type="checkbox" checked={sourcesOn.overture_maps} onChange={(e) => setSourcesOn({ ...sourcesOn, overture_maps: e.target.checked })} />
            Overture Maps (negócios locais, rápido após a 1.ª pesquisa na região)
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input type="checkbox" checked={sourcesOn.foursquare_os_places} onChange={(e) => setSourcesOn({ ...sourcesOn, foursquare_os_places: e.target.checked })} />
            Foursquare (negócios locais com data de atualização, rápido após a 1.ª pesquisa)
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input type="checkbox" checked={sourcesOn.openstreetmap} onChange={(e) => setSourcesOn({ ...sourcesOn, openstreetmap: e.target.checked })} />
            OpenStreetMap (servidores públicos, 20–45 s)
          </label>
        </fieldset>
        <div className="col-span-2 md:col-span-4 xl:col-span-8 flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={searching}
            className="flex-1 min-w-[220px] inline-flex items-center justify-center gap-2 rounded-xl bg-umbu-primary px-4 py-2.5 text-sm font-bold text-white hover:opacity-95 disabled:opacity-60"
          >
            {searching ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
            {searching ? `A pesquisar nas fontes selecionadas… ${elapsed} s` : 'Pesquisar empresas reais'}
          </button>
          {searching && (
            <button
              type="button"
              onClick={cancelSearch}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-400 px-4 py-2.5 text-sm font-bold text-red-700 dark:text-red-300"
            >
              <X size={16} /> Cancelar
            </button>
          )}
        </div>
        {searching && (
          <p className="col-span-2 md:col-span-4 xl:col-span-8 text-xs text-zinc-600 dark:text-zinc-400" role="status">
            Pesquisas novas dependem dos servidores públicos do OpenStreetMap (normalmente 20–45 s). Uma pesquisa idêntica nas últimas 24 h abre em menos de 1 s.
          </p>
        )}
      </form>

      {loadError && (
        <p role="alert" className="rounded-lg border border-red-300 bg-red-50 p-2 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
          Não foi possível carregar os leads do Supabase: {loadError}
        </p>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
        <div className="xl:col-span-3 space-y-2">
          <div role="tablist" aria-label="Resultados e base de leads" className="flex flex-wrap gap-1 rounded-xl border border-zinc-200 dark:border-zinc-800 p-1 bg-white/60 dark:bg-zinc-900/50">
            <button type="button" role="tab" aria-selected={view === 'current'} onClick={() => setView('current')}
              className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-bold ${view === 'current' ? 'bg-umbu-primary text-white' : 'text-zinc-700 dark:text-zinc-300'}`}>
              Resultados desta pesquisa ({current?.leads.length ?? 0})
            </button>
            <button type="button" role="tab" aria-selected={view === 'base'} onClick={() => setView('base')}
              className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-bold ${view === 'base' ? 'bg-umbu-primary text-white' : 'text-zinc-700 dark:text-zinc-300'}`}>
              Base de leads ({leads.length})
            </button>
          </div>

          {view === 'current' && (
            <div className="space-y-2">
              {currentError && (
                <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                  {currentError}
                </p>
              )}
              {!current && !currentError && (
                <p className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 p-4 text-sm text-zinc-600 dark:text-zinc-400">
                  Ainda não fez nenhuma pesquisa nesta sessão. Os resultados aparecem aqui — apenas os da pesquisa atual. As pesquisas anteriores estão em "Base de leads".
                </p>
              )}
              {Object.keys(sourceStatus).length > 0 && (
                <ul className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-2 text-xs space-y-1" aria-label="Progresso por fonte">
                  {Object.entries(sourceStatus).map(([k, v]) => (
                    <li key={k} className="flex items-start gap-1.5">
                      {v.state === 'running' ? <Loader2 size={12} className="animate-spin mt-0.5" /> : v.state === 'done' ? <CheckCircle2 size={12} className="text-emerald-600 mt-0.5" /> : <XCircle size={12} className="text-red-600 mt-0.5" />}
                      <span><strong>{k === 'overture_maps' ? 'Overture Maps' : k === 'foursquare_os_places' ? 'Foursquare' : 'OpenStreetMap'}:</strong> {v.detail}</span>
                    </li>
                  ))}
                </ul>
              )}
              {searching && !current && <SearchProgressBar sourceStatus={sourceStatus} searching={searching} />}
              {current && (
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/60 p-3 text-xs text-zinc-700 dark:text-zinc-300 space-y-1">
                  <p className="font-bold text-zinc-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                    <Clock size={13} aria-hidden="true" />
                    {current.cache === 'none'
                      ? `Consulta nova à fonte: ${(current.timing.total_ms / 1000).toFixed(1)} s`
                      : `Resultado guardado (pesquisa idêntica nas últimas 24 h): ${current.timing.total_ms} ms`}
                  </p>
                  <SearchProgressBar sourceStatus={sourceStatus} searching={searching} />
                  <p>
                    <strong>Filtros:</strong> {current.params.country === 'PT' ? 'Portugal' : 'Brasil'} • {current.params.region || '—'} • {current.params.city} • raio {current.params.radius_km} km • {sectorLabel(current.params.sector)} • máx. {current.params.max_results}
                  </p>
                  {current.center && (
                    <p><strong>Centro da pesquisa:</strong> {current.center.display_name} ({current.center.lat.toFixed(4)}, {current.center.lon.toFixed(4)})</p>
                  )}
                  {current.stats && (
                    <p>
                      <strong>Validação no servidor:</strong> {current.stats.returned_by_source} devolvidos pela fonte → {current.stats.excluded_other_sector} fora do setor, {current.stats.excluded_outside_radius} fora do raio, {current.stats.excluded_duplicates} repetidos excluídos → {current.stats.kept} apresentados.
                    </p>
                  )}
                  <p>
                    <strong>Pesquisa:</strong> B2B-Umbulab{current.searched_at ? ` em ${new Date(current.searched_at).toLocaleString('pt-PT')}` : ''}
                  </p>
                  {current.cache !== 'none' && (
                    <button type="button" onClick={() => void runSearch(true)} disabled={searching}
                      className="mt-1 inline-flex items-center gap-1 rounded-lg border border-zinc-300 dark:border-zinc-700 px-2 py-1 font-bold disabled:opacity-50">
                      <RefreshCw size={12} /> Atualizar da fonte
                    </button>
                  )}
                </div>
              )}
              {current && current.leads.length === 0 && (
                <p className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 p-4 text-sm text-zinc-600 dark:text-zinc-400">
                  A fonte não tem empresas deste setor dentro do raio indicado. Nenhum resultado foi inventado — experimente aumentar o raio.
                </p>
              )}
            </div>
          )}

          {view === 'base' && (
            <div className="space-y-2">
              {history.length > 0 && (
                <details className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-2 text-xs">
                  <summary className="cursor-pointer font-bold text-zinc-900 dark:text-white inline-flex items-center gap-1.5">
                    <History size={13} aria-hidden="true" /> Histórico das pesquisas ({history.length})
                  </summary>
                  <ul className="mt-2 space-y-1 text-zinc-700 dark:text-zinc-300">
                    {history.map((h) => (
                      <li key={h.search_id}>
                        <strong>{h.search_id}</strong> — {new Date(h.at).toLocaleString('pt-PT')} • {h.params?.city} ({h.params?.radius_km} km) • {sectorLabel(h.params?.sector)} • {h.stats?.kept ?? h.leads} empresas
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {leads.length === 0 && !loadError && (
                <p className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 p-4 text-sm text-zinc-600 dark:text-zinc-400">
                  Ainda não há leads guardados. Faça a primeira pesquisa acima: os resultados são empresas reais, não exemplos.
                </p>
              )}
              <p className="text-[11px] text-zinc-500">Todas as empresas guardadas em pesquisas anteriores, ordenadas por pontuação. Nenhum lead é apagado.</p>
            </div>
          )}

          <ul className="space-y-2 max-h-[560px] overflow-y-auto pr-1">
            {(view === 'current' ? current?.leads || [] : leads).map((lead) => {
              const s = lead.raw_signals;
              const stage = STAGE_LABELS[s.pipeline_stage || 'identified'];
              return (
                <li key={lead.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(lead.id)}
                    aria-pressed={selectedId === lead.id}
                    className={`w-full text-left rounded-xl border p-3 transition-colors ${
                      selectedId === lead.id
                        ? 'border-umbu-primary bg-emerald-50/70 dark:bg-emerald-950/30'
                        : 'border-zinc-200 dark:border-zinc-800 hover:border-umbu-primary/60 bg-white/60 dark:bg-zinc-900/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-zinc-900 dark:text-white truncate">{s.name}</p>
                        <p className="text-xs text-zinc-600 dark:text-zinc-400 flex items-center gap-1 flex-wrap">
                          <span>{s.category}</span>
                          <span aria-hidden="true">•</span>
                          <MapPin size={11} aria-hidden="true" />
                          <span>{s.city || 'localidade não publicada'} • {s.distance_km} km do centro</span>
                        </p>
                      </div>
                      <span className="shrink-0 rounded-lg bg-zinc-900 px-2 py-1 text-xs font-extrabold text-white dark:bg-white dark:text-zinc-900" title="Pontuação de qualificação (0–100)">
                        {lead.potential_score}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                      <span className={`rounded-full px-2 py-0.5 ${stage.tone}`}>{stage.label}</span>
                      <span className={`rounded-full px-2 py-0.5 ${s.website_kind === 'own' || (!s.website_kind && s.website) ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'}`}>
                        {s.website_kind === 'social_only' ? 'Só redes sociais' : s.website_kind === 'aggregator' ? 'Página de agregador' : s.website ? 'Tem website' : 'Website não identificado'}
                      </span>
                      <span className="rounded-full px-2 py-0.5 bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                        {(s.sources?.map((x) => (x.source === 'overture_maps' ? 'Overture' : x.source === 'foursquare_os_places' ? 'Foursquare' : 'OSM')) || [s.source === 'overture_maps' ? 'Overture' : s.source === 'foursquare_os_places' ? 'Foursquare' : 'OSM']).filter((v, i, a) => a.indexOf(v) === i).join(' + ')}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 ${s.phone || s.email ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'}`}>
                        {s.phone || s.email ? 'Contacto público' : 'Sem contacto na fonte'}
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="xl:col-span-2" aria-live="polite">
          {!selected ? (
            <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 p-4 text-sm text-zinc-600 dark:text-zinc-400 h-full">
              Selecione um lead para ver a fonte, a qualificação explicada e as próximas ações.
            </div>
          ) : (
            <LeadDetail
              lead={selected}
              busy={busyLead === selected.id}
              draftText={draftEdits[selected.id] ?? selected.raw_signals.outreach?.text ?? ''}
              onDraftChange={(t) => setDraftEdits((d) => ({ ...d, [selected.id]: t }))}
              onDiagnostic={() =>
                runAction(selected.id, () => startB2bLeadDiagnostic(selected), 'Diagnóstico Digital concluído e ligado ao lead (veja em Tarefas & Aprovações).')
              }
              onRefreshDiagnostic={() =>
                runAction(selected.id, () => refreshB2bDiagnosticReport(selected.id), 'Resumo do diagnóstico atualizado.')
              }
              onPrepare={() => {
                setDraftEdits((d) => {
                  const next = { ...d };
                  delete next[selected.id];
                  return next;
                });
                void runAction(selected.id, () => prepareB2bOutreachDraft(selected.id), 'Rascunho de abordagem preparado. Aguarda a sua aprovação.');
              }}
              onMarkContacted={(channel, note) =>
                runAction(selected.id, () => markB2bLeadContacted(selected.id, channel, note || undefined), 'Contacto registado. Nada foi enviado pela plataforma.')
              }
              onCampaignGenerated={(code) => {
                replaceLead({ ...selected, raw_signals: { ...selected.raw_signals, campaign_codes: [...(selected.raw_signals.campaign_codes || []), code] } });
                void refresh();
              }}
              onValidateCnpj={(cnpj) =>
                runAction(selected.id, () => validateB2bLeadCnpj(selected.id, cnpj), 'CNPJ validado na BrasilAPI e guardado no lead.')
              }
              onReview={(decision) =>
                runAction(
                  selected.id,
                  () => reviewB2bOutreachDraft(selected.id, decision, draftEdits[selected.id]),
                  decision === 'approved' ? 'Rascunho aprovado. Nada foi enviado.' : 'Rascunho rejeitado.'
                )
              }
            />
          )}
        </div>
      </div>

      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
        Dados de empresas © <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a> (ODbL) © <a className="underline" href="https://overturemaps.org" target="_blank" rel="noreferrer">Overture Maps Foundation</a> (CDLA-Permissive-2.0) e © <a className="underline" href="https://opensource.foursquare.com/os-places/" target="_blank" rel="noreferrer">Foursquare</a> (Apache-2.0). Consultas só de leitura, sem custos.
      </p>
    </section>
  );
};

/** Barra de progresso da pesquisa: avança à medida que cada fonte termina (concluída ou com falha). */
const SearchProgressBar: React.FC<{
  sourceStatus: Record<string, { state: 'running' | 'done' | 'error'; detail: string }>;
  searching: boolean;
}> = ({ sourceStatus, searching }) => {
  const states = Object.values(sourceStatus);
  const total = states.length || 1;
  const finished = states.filter((s) => s.state !== 'running').length;
  const failed = states.filter((s) => s.state === 'error').length;
  const pct = searching ? Math.max(8, Math.round((finished / total) * 100)) : 100;
  const label = searching
    ? `A pesquisar… ${finished} de ${total} fontes concluídas`
    : failed
      ? `Pesquisa concluída (${total - failed} de ${total} fontes responderam)`
      : 'Pesquisa concluída';
  return (
    <div className="space-y-1">
      <div className="h-2 w-full rounded-full bg-zinc-200 dark:bg-zinc-800" role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className={`h-2 rounded-full transition-all duration-500 ${searching ? 'bg-umbu-primary animate-pulse' : failed ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="text-[11px] text-zinc-500">{label}</p>
    </div>
  );
};

const CONTACT_CHANNELS: Array<{ key: 'email' | 'whatsapp' | 'phone' | 'in_person'; label: string }> = [
  { key: 'email', label: 'E-mail' },
  { key: 'whatsapp', label: 'WhatsApp' },
  { key: 'phone', label: 'Telefone' },
  { key: 'in_person', label: 'Presencial' },
];

const FINDING_STYLE: Record<string, { icon: string; cls: string }> = {
  ok: { icon: '✓', cls: 'text-emerald-700 dark:text-emerald-300' },
  warning: { icon: '!', cls: 'text-amber-700 dark:text-amber-300' },
  critical: { icon: '✕', cls: 'text-red-700 dark:text-red-300' },
  info: { icon: 'i', cls: 'text-zinc-600 dark:text-zinc-400' },
};

/** Número só com dígitos e indicativo, para abrir o WhatsApp do próprio administrador (wa.me). */
function whatsappNumber(phone: string | null, country: 'PT' | 'BR'): string | null {
  if (!phone) return null;
  const d = phone.replace(/\D/g, '');
  if (!d) return null;
  if (phone.trim().startsWith('+')) return d;
  if (d.startsWith('00')) return d.slice(2);
  if (country === 'PT' && d.length === 9) return `351${d}`;
  if (country === 'BR' && (d.length === 10 || d.length === 11)) return `55${d}`;
  return d;
}

const FlowSteps: React.FC<{ s: B2bLeadRecord['raw_signals'] }> = ({ s }) => {
  const steps = [
    { label: 'Diagnóstico', done: Boolean(s.diagnostic_report) },
    { label: 'Rascunho', done: Boolean(s.outreach) },
    { label: 'Aprovação', done: s.outreach?.status === 'approved_not_sent' },
    { label: 'Contacto', done: Boolean(s.outreach?.contacted) },
    { label: 'Campanha', done: Boolean(s.campaign_codes && s.campaign_codes.length) },
  ];
  return (
    <ol className="flex flex-wrap gap-1 text-[11px]" aria-label="Etapas do lead">
      {steps.map((st, i) => (
        <li key={st.label} className={`rounded-full px-2 py-0.5 font-bold ${st.done ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'}`}>
          {st.done ? '✓' : `${i + 1}.`} {st.label}
        </li>
      ))}
    </ol>
  );
};

const LeadDetail: React.FC<{
  lead: B2bLeadRecord;
  busy: boolean;
  draftText: string;
  onDraftChange: (t: string) => void;
  onDiagnostic: () => void;
  onRefreshDiagnostic: () => void;
  onPrepare: () => void;
  onReview: (d: 'approved' | 'rejected') => void;
  onMarkContacted: (channel: 'email' | 'whatsapp' | 'phone' | 'in_person', note: string) => void;
  onValidateCnpj: (cnpj: string) => void;
  onCampaignGenerated: (code: string) => void;
}> = ({ lead, busy, draftText, onDraftChange, onDiagnostic, onRefreshDiagnostic, onPrepare, onReview, onMarkContacted, onValidateCnpj, onCampaignGenerated }) => {
  const s = lead.raw_signals;
  const [cnpjInput, setCnpjInput] = useState(s.cnpj_validation?.cnpj || '');
  const [contactChannel, setContactChannel] = useState<'email' | 'whatsapp' | 'phone' | 'in_person'>(s.email ? 'email' : 'whatsapp');
  const [contactNote, setContactNote] = useState('');
  const sources = s.sources && s.sources.length ? s.sources : [{ source: s.source, ref: s.source_ref, url: s.source_url, fetched_at: s.fetched_at, license: 'ODbL-1.0', confidence: null }];
  const confidences = sources.map((x) => x.confidence).filter((x): x is number => x != null);
  const bestConfidence = confidences.length ? Math.max(...confidences) : null;
  const lastFetched = sources.map((x) => x.fetched_at).filter(Boolean).sort().pop() || s.fetched_at;
  const presence = s.website_kind || (s.website ? 'own' : 'not_identified');
  const report = s.diagnostic_report;
  const approved = s.outreach?.status === 'approved_not_sent';
  const contacted = s.outreach?.contacted;
  const channelLabel = (k?: string) => CONTACT_CHANNELS.find((c) => c.key === k)?.label || k || '';
  const subject = presence === 'own' ? `Diagnóstico Digital gratuito — ${s.name}` : s.country === 'BR' ? `Site próprio para ${s.name}` : `Website próprio para ${s.name}`;
  const wa = whatsappNumber(s.phone, s.country);

  const copyDraft = async () => {
    try {
      await navigator.clipboard.writeText(draftText);
      showToast('Texto copiado.', 'success');
    } catch {
      showToast('Não foi possível copiar automaticamente. Selecione o texto e copie.', 'error');
    }
  };

  return (
    <article className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/60 p-4 space-y-3 text-sm">
      <header className="space-y-1.5">
        <h4 className="font-extrabold text-zinc-900 dark:text-white">{s.name}</h4>
        <p className="text-xs text-zinc-600 dark:text-zinc-400">{s.address || 'Morada não publicada na fonte'}</p>
        <FlowSteps s={s} />
      </header>

      <dl className="grid grid-cols-1 gap-1.5 text-xs">
        <div className="flex items-center gap-1.5">
          <Globe size={13} aria-hidden="true" />
          <dt className="sr-only">Website</dt>
          <dd>{s.website ? <a className="underline text-sky-700 dark:text-sky-300" href={s.website} target="_blank" rel="noreferrer">{s.website}</a> : 'Sem website nas fontes consultadas'}</dd>
        </div>
        <div className="flex items-center gap-1.5">
          <Phone size={13} aria-hidden="true" />
          <dt className="sr-only">Telefone</dt>
          <dd>{s.phone || 'Sem telefone publicado'}</dd>
        </div>
        {s.email && (
          <div className="flex items-center gap-1.5">
            <Mail size={13} aria-hidden="true" />
            <dt className="sr-only">E-mail</dt>
            <dd><a className="underline text-sky-700 dark:text-sky-300" href={`mailto:${s.email}`}>{s.email}</a></dd>
          </div>
        )}
        <div className="flex items-center gap-1.5" title={`Fontes: ${sources.map((x) => (x.source === 'overture_maps' ? 'Overture Maps' : x.source === 'foursquare_os_places' ? 'Foursquare' : 'OpenStreetMap')).join(', ')}`}>
          <ShieldCheck size={13} aria-hidden="true" />
          <dt className="sr-only">Confiança dos dados</dt>
          <dd>
            {bestConfidence != null ? `Confiança ${Math.round(bestConfidence * 100)}%` : 'Confiança não indicada'} • {new Date(lastFetched).toLocaleDateString('pt-PT')}
            {sources.length > 1 ? ` • confirmado em ${sources.length} fontes` : ''}
          </dd>
        </div>
      </dl>

      <div>
        <p className="text-xs font-bold text-zinc-900 dark:text-white">Qualificação {lead.potential_score}/100 — {s.qualification.service_fit}</p>
        <ul className="mt-1 list-disc pl-5 text-xs text-zinc-700 dark:text-zinc-300 space-y-0.5">
          {s.qualification.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
        {s.country === 'BR' && (
          <div className="mt-2 rounded-lg border border-zinc-200 dark:border-zinc-800 p-2 space-y-1.5 text-xs">
            <p className="font-bold text-zinc-900 dark:text-white">Validação da empresa (CNPJ)</p>
            {s.cnpj_validation ? (
              <div className="space-y-0.5">
                <p><strong>{s.cnpj_validation.razao_social}</strong>{s.cnpj_validation.nome_fantasia ? ` (${s.cnpj_validation.nome_fantasia})` : ''} — situação: <strong>{s.cnpj_validation.situacao_cadastral || 'desconhecida'}</strong></p>
                <p>{s.cnpj_validation.cnae_principal || 'CNAE desconhecido'} • porte {s.cnpj_validation.porte || '—'}{s.cnpj_validation.opcao_pelo_mei ? ' • MEI' : ''} • desde {s.cnpj_validation.data_inicio_atividade || '—'} • {s.cnpj_validation.municipio}/{s.cnpj_validation.uf}</p>
                <p className={s.cnpj_validation.city_matches_lead ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}>{s.cnpj_validation.note}</p>
                <p className="text-[11px] text-zinc-500">Fonte: {s.cnpj_validation.source}, {new Date(s.cnpj_validation.validated_at).toLocaleString('pt-PT')}. Dados de sócios não são guardados.</p>
              </div>
            ) : (
              <p className="text-zinc-600 dark:text-zinc-400">Se encontrar o CNPJ (site, nota fiscal, Google), valide-o aqui para confirmar razão social, situação e atividade.</p>
            )}
            <div className="flex gap-1.5">
              <input value={cnpjInput} onChange={(e) => setCnpjInput(e.target.value)} placeholder="00.000.000/0000-00" inputMode="numeric"
                className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1" />
              <button type="button" disabled={busy || cnpjInput.replace(/\D/g, '').length !== 14} onClick={() => onValidateCnpj(cnpjInput)}
                className="rounded-lg border border-zinc-300 dark:border-zinc-700 px-2 py-1 font-bold disabled:opacity-50">
                Validar CNPJ
              </button>
            </div>
          </div>
        )}
        {s.opportunity_tags && s.opportunity_tags.length > 0 && (
          <p className="mt-1.5 text-xs"><strong>Oportunidades UmbuLab:</strong> {s.opportunity_tags.join(' • ')}</p>
        )}
        <p className="mt-1.5 text-xs"><strong>Próxima ação:</strong> {s.next_action}</p>
      </div>

      {/* 1. Diagnóstico */}
      <section className="rounded-lg border border-sky-300/60 dark:border-sky-900/60 p-2 space-y-2 text-xs">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <p className="font-bold text-zinc-900 dark:text-white inline-flex items-center gap-1.5"><FileSearch size={13} aria-hidden="true" /> 1. Diagnóstico Digital</p>
          {presence === 'own' ? (
            <button type="button" disabled={busy || Boolean(s.diagnostic_mission_code)} onClick={onDiagnostic}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/50 bg-sky-600/10 px-2.5 py-1 font-bold text-sky-800 dark:text-sky-200 disabled:opacity-60">
              {busy ? <Loader2 size={13} className="animate-spin" /> : <FileSearch size={13} />}
              {s.diagnostic_mission_code ? `Feito (${s.diagnostic_mission_code})` : 'Medir o website'}
            </button>
          ) : (
            <button type="button" disabled={busy} onClick={onRefreshDiagnostic}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/50 bg-sky-600/10 px-2.5 py-1 font-bold text-sky-800 dark:text-sky-200 disabled:opacity-60">
              {busy ? <Loader2 size={13} className="animate-spin" /> : <FileSearch size={13} />}
              {report ? 'Atualizar avaliação' : 'Avaliar presença digital'}
            </button>
          )}
        </div>
        <p className="text-zinc-600 dark:text-zinc-400">
          {presence === 'own'
            ? 'Como funciona: medimos o website real (velocidade, HTTPS, telemóvel, SEO, botões de contacto) e traduzimos as medições em pontos simples para usar na abordagem.'
            : 'Como funciona: sem website próprio não há site para medir. Avaliamos a presença pública (fontes, contactos, redes sociais) e mostramos a oportunidade, sem custos.'}
        </p>
        {report ? (
          <div className="rounded-lg bg-sky-50 dark:bg-sky-950/30 p-2 space-y-1.5 text-sky-950 dark:text-sky-100">
            <p className="font-bold">{report.headline}</p>
            <ul className="space-y-0.5">
              {report.findings.map((f) => (
                <li key={f.text} className={`flex gap-1.5 ${FINDING_STYLE[f.level].cls}`}>
                  <span aria-hidden="true" className="font-bold w-3 shrink-0 text-center">{FINDING_STYLE[f.level].icon}</span>
                  <span>{f.text}</span>
                </li>
              ))}
            </ul>
            {report.opportunities.length > 0 && <p><strong>O que propor:</strong> {report.opportunities.join(' • ')}</p>}
            <p className="text-[11px] text-zinc-500">
              {report.basis === 'technical_evidence' ? `Baseado em medições reais${report.collected_at ? ` de ${new Date(report.collected_at).toLocaleString('pt-PT')}` : ''}` : 'Baseado nos dados públicos do lead'}
              {report.mission_code ? ` • missão ${report.mission_code} (relatório completo em Diagnóstico Digital)` : ''}.
            </p>
          </div>
        ) : s.diagnostic_summary ? (
          <div className="rounded-lg bg-sky-50 dark:bg-sky-950/30 p-2 space-y-1.5">
            <p className="text-zinc-700 dark:text-zinc-300">Este diagnóstico foi feito antes do resumo legível existir.</p>
            <button type="button" disabled={busy} onClick={onRefreshDiagnostic} className="rounded-lg bg-sky-700 px-2.5 py-1 font-bold text-white disabled:opacity-60">
              Gerar resumo legível
            </button>
          </div>
        ) : null}
      </section>

      {/* 2-3. Abordagem e contacto */}
      <section className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-2 space-y-2 text-xs">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <p className="font-bold text-zinc-900 dark:text-white inline-flex items-center gap-1.5"><MessageSquareText size={13} aria-hidden="true" /> 2. Abordagem comercial</p>
          <button type="button" disabled={busy} onClick={onPrepare}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-2.5 py-1 font-bold text-zinc-800 dark:text-zinc-200 disabled:opacity-50">
            <MessageSquareText size={13} />
            {s.outreach ? 'Refazer rascunho' : 'Preparar rascunho'}
          </button>
        </div>
        <p className="text-zinc-600 dark:text-zinc-400">
          Como funciona: o Prospetor B2B escreve a mensagem só com factos do diagnóstico. Pode editar o texto, aprovar ou rejeitar. Depois de aprovado, copie ou abra no seu e-mail/WhatsApp e envie você mesmo; a plataforma não envia nada.
        </p>
        {s.outreach && (
          <div className="space-y-2">
            <label className="block font-bold text-zinc-900 dark:text-white" htmlFor={`draft-${lead.id}`}>
              Rascunho ({s.outreach.language}) —{' '}
              {contacted
                ? `contactado por ${channelLabel(contacted.channel)} em ${new Date(contacted.at).toLocaleDateString('pt-PT')}`
                : approved
                  ? 'aprovado, pronto a enviar manualmente'
                  : s.outreach.status === 'rejected'
                    ? 'rejeitado'
                    : 'a aguardar aprovação'}
            </label>
            <textarea
              id={`draft-${lead.id}`}
              rows={11}
              value={draftText}
              readOnly={approved}
              onChange={(e) => onDraftChange(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-2 text-xs text-zinc-900 dark:text-zinc-100"
            />
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void copyDraft()} className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-1.5 font-bold">
                <Copy size={13} /> Copiar texto
              </button>
              {!approved && (
                <>
                  <button type="button" disabled={busy} onClick={() => onReview('approved')} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white disabled:opacity-50">
                    <CheckCircle2 size={13} /> Aprovar (não envia)
                  </button>
                  <button type="button" disabled={busy} onClick={() => onReview('rejected')} className="inline-flex items-center gap-1.5 rounded-lg border border-red-400 px-3 py-1.5 font-bold text-red-700 dark:text-red-300 disabled:opacity-50">
                    <XCircle size={13} /> Rejeitar
                  </button>
                </>
              )}
              {approved && s.email && (
                <a className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-1.5 font-bold text-white"
                  href={`mailto:${s.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(draftText)}`}>
                  <Mail size={13} /> Abrir no meu e-mail
                </a>
              )}
              {approved && wa && (
                <a className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 font-bold text-white"
                  href={`https://wa.me/${wa}?text=${encodeURIComponent(draftText)}`} target="_blank" rel="noreferrer">
                  <MessageSquareText size={13} /> Abrir no meu WhatsApp
                </a>
              )}
            </div>
            {approved && (
              <div className="rounded-lg border border-emerald-300/60 dark:border-emerald-900/60 p-2 space-y-1.5">
                <p className="font-bold text-zinc-900 dark:text-white">3. Registar o contacto</p>
                {contacted ? (
                  <p className="text-emerald-700 dark:text-emerald-300">
                    Contacto registado: {channelLabel(contacted.channel)}, {new Date(contacted.at).toLocaleString('pt-PT')}
                    {contacted.note ? ` — ${contacted.note}` : ''}.
                  </p>
                ) : (
                  <>
                    <p className="text-zinc-600 dark:text-zinc-400">Depois de enviar a mensagem você mesmo, registe aqui para o lead avançar no funil.</p>
                    <div className="flex flex-wrap gap-1.5">
                      <select value={contactChannel} onChange={(e) => setContactChannel(e.target.value as typeof contactChannel)} aria-label="Canal do contacto"
                        className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1">
                        {CONTACT_CHANNELS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                      </select>
                      <input value={contactNote} onChange={(e) => setContactNote(e.target.value)} placeholder="Nota (opcional)" maxLength={300} aria-label="Nota do contacto"
                        className="flex-1 min-w-[8rem] rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1" />
                      <button type="button" disabled={busy} onClick={() => onMarkContacted(contactChannel, contactNote)}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1 font-bold text-white disabled:opacity-50">
                        Marcar como contactado
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
            <p className="flex items-center gap-1 text-[11px] text-zinc-500">
              <ShieldCheck size={12} aria-hidden="true" /> A plataforma não envia mensagens. Os botões abrem o seu próprio e-mail ou WhatsApp com o texto aprovado.
            </p>
          </div>
        )}
      </section>

      {/* 4. Campanha */}
      <GenerateCampaignForm opportunityId={lead.id} kind="lead" existingCodes={s.campaign_codes || []} onGenerated={onCampaignGenerated} />
    </article>
  );
};

export default B2bProspectingPanel;
