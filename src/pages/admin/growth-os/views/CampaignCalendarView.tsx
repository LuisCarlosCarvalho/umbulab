import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarCheck2,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Film,
  Image as ImageIcon,
  Lightbulb,
  List,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { showToast } from '../../../../components/ui/Toast';
import {
  COMMON_TIMEZONES,
  PLATFORM_LABELS,
  PLATFORM_TYPES,
  STATE_META,
  TYPE_LABELS,
  cancelItem,
  confirmCampaign,
  createFromCreatives,
  decideItem,
  formatInZone,
  loadSchedule,
  saveItem,
  suggestTimes,
  type ConfirmProblems,
  type ItemDraft,
  type ScheduleCampaign,
  type ScheduleDisplayState,
  type ScheduleItem,
  type SchedulePlatform,
  type ScheduleState,
} from '../services/scheduleRuntime';

const AGENT_LABEL: Record<string, string> = {
  marketing_seo: 'Marketing & SEO',
  creative_director: 'Diretor Criativo',
  traffic_manager: 'Gestor de Tráfego',
  commercial_analyst: 'Estrategista Comercial',
  b2b_prospector: 'Prospeção B2B',
  affiliate_ecom: 'Afiliados & E-commerce',
};
const PLATFORM_TONE: Record<SchedulePlatform, string> = {
  instagram: 'border-l-pink-500',
  facebook: 'border-l-blue-600',
  linkedin: 'border-l-sky-700',
  tiktok: 'border-l-zinc-900 dark:border-l-zinc-200',
  google_ads: 'border-l-emerald-600',
};
const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const BROWSER_TZ = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Lisbon';
  } catch {
    return 'Europe/Lisbon';
  }
})();

/** "AAAA-MM-DD" de um instante visto num fuso. */
function dayKey(iso: string, tz: string): string {
  const p: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(iso))) p[part.type] = part.value;
  return `${p.year}-${p.month}-${p.day}`;
}
const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const timeIn = (iso: string, tz: string) => formatInZone(iso, tz, { hour: '2-digit', minute: '2-digit' });
const mondayOf = (d: Date) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
};

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

function emptyDraft(campaign: ScheduleCampaign): ItemDraft {
  return {
    campaign_id: campaign.id,
    platform: 'instagram',
    publication_type: 'feed',
    title: '',
    body_text: '',
    media_url: '',
    media_kind: '',
    local_date: '',
    local_time: '',
    timezone_name: campaign.market === 'BR' ? 'America/Sao_Paulo' : 'Europe/Lisbon',
    responsible_agent: 'marketing_seo',
  };
}
function draftOf(item: ScheduleItem): ItemDraft {
  return {
    id: item.id,
    campaign_id: item.campaign_mission_id,
    platform: item.platform,
    publication_type: item.publication_type,
    title: item.title,
    body_text: item.body_text,
    media_url: item.media_url || '',
    media_kind: item.media_kind || '',
    local_date: item.local_date || '',
    local_time: item.local_time || '',
    timezone_name: item.timezone_name,
    responsible_agent: item.responsible_agent,
  };
}

const StateBadge: React.FC<{ state: ScheduleDisplayState; small?: boolean }> = ({ state, small }) => (
  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-bold ${small ? 'text-[10px]' : 'text-[11px]'} ${STATE_META[state].tone}`}>
    <span className={`h-1.5 w-1.5 rounded-full ${STATE_META[state].dot}`} aria-hidden="true" />
    {STATE_META[state].label}
  </span>
);

/**
 * Calendário comercial: campanhas → publicações com data/hora → sugestões dos agentes →
 * aprovação → "Confirmar campanha" → acompanhamento. Dados 100% do Supabase (via servidor).
 */
export const CampaignCalendarView: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState<ScheduleState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'month' | 'week' | 'list'>(() => (typeof window !== 'undefined' && window.innerWidth < 768 ? 'list' : 'month'));
  const [cursor, setCursor] = useState(() => new Date());
  const [platformFilter, setPlatformFilter] = useState<'all' | SchedulePlatform>('all');
  const [stateFilter, setStateFilter] = useState<'all' | 'pending' | 'approved' | 'scheduled' | 'ready'>('all');
  const [displayTz, setDisplayTz] = useState(BROWSER_TZ);
  const [editor, setEditor] = useState<ItemDraft | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [problems, setProblems] = useState<ConfirmProblems | null>(null);
  const [confirmation, setConfirmation] = useState<{ code: string; confirmed_at: string; count: number } | null>(null);

  const campaignParam = searchParams.get('campaign') || 'all';
  const setCampaignFilter = (value: string) =>
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value === 'all') next.delete('campaign');
      else next.set('campaign', value);
      return next;
    });

  const refresh = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const s = await loadSchedule();
      setData(s);
      setError(null);
      if (s.ready_now > 0) showToast(`${s.ready_now} publicação(ões) chegaram à hora e estão prontas para publicação (nada foi publicado).`, 'info');
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    // O servidor trata das horas que chegam sempre que o calendário é lido (e o worker no backend);
    // esta atualização só mantém o ecrã em dia enquanto está aberto.
    const t = window.setInterval(() => void refresh(true), 60000);
    return () => window.clearInterval(t);
  }, [refresh]);

  const campaigns = data?.campaigns || [];
  const campaign = campaigns.find((c) => c.id === campaignParam || c.code === campaignParam) || null;
  const items = useMemo(() => {
    const matchState = (i: ScheduleItem) =>
      stateFilter === 'all' ||
      (stateFilter === 'pending' && (i.display_state === 'pending_approval' || i.display_state === 'draft' || i.display_state === 'rejected')) ||
      (stateFilter === 'approved' && i.display_state === 'approved') ||
      (stateFilter === 'scheduled' && i.display_state === 'scheduled') ||
      (stateFilter === 'ready' && i.display_state === 'ready_to_publish');
    return (data?.items || []).filter(
      (i) => (!campaign || i.campaign_mission_id === campaign.id) && (platformFilter === 'all' || i.platform === platformFilter) && matchState(i)
    );
  }, [data, campaign, platformFilter, stateFilter]);
  const campaignOf = (id: string) => campaigns.find((c) => c.id === id);
  const detail = (data?.items || []).find((i) => i.id === detailId) || null;
  const dated = items.filter((i) => i.scheduled_at);
  const undated = items.filter((i) => !i.scheduled_at && i.display_state !== 'cancelled');

  const byDay = useMemo(() => {
    const m = new Map<string, ScheduleItem[]>();
    for (const i of dated) {
      const k = dayKey(i.scheduled_at!, displayTz);
      m.set(k, [...(m.get(k) || []), i]);
    }
    for (const list of m.values()) list.sort((a, b) => String(a.scheduled_at).localeCompare(String(b.scheduled_at)));
    return m;
  }, [dated, displayTz]);

  const counts = useMemo(() => {
    const mine = (data?.items || []).filter((i) => !campaign || i.campaign_mission_id === campaign.id);
    const c: Partial<Record<ScheduleDisplayState, number>> = {};
    for (const i of mine) c[i.display_state] = (c[i.display_state] || 0) + 1;
    return c;
  }, [data, campaign]);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      showToast(errMsg(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  const doCreateFromCreatives = () =>
    campaign &&
    run('creatives', async () => {
      const r = await createFromCreatives(campaign.id);
      showToast(r.created ? `${r.created} publicação(ões) preparadas a partir dos criativos, à espera de aprovação.` : 'As publicações dos criativos já tinham sido preparadas.', 'success');
      await refresh(true);
    });

  const doSuggest = () =>
    campaign &&
    run('suggest', async () => {
      const r = await suggestTimes(campaign.id);
      const n = Object.keys(r.suggestions).length;
      showToast(n ? `${n} sugestão(ões) de horário. São heurísticas: reveja e aceite ou altere.` : 'Não foi encontrado nenhum horário livre nos próximos dias.', n ? 'success' : 'info');
      if (n && r.without_slot.length) showToast(`${r.without_slot.length} publicação(ões) sem horário livre nas próximas 4 semanas: defina a data à mão.`, 'info');
      await refresh(true);
    });

  const doConfirm = () =>
    campaign &&
    run('confirm', async () => {
      setProblems(null);
      setConfirmation(null);
      try {
        const r = await confirmCampaign(campaign.id);
        setConfirmation({ code: r.code, confirmed_at: r.confirmed_at, count: r.items.length });
        showToast(`Campanha ${r.code} confirmada: ${r.items.length} publicações agendadas no servidor. Nada foi publicado.`, 'success');
        await refresh(true);
      } catch (e) {
        const details = (e as { details?: Partial<ConfirmProblems> }).details;
        if (details?.item_issues || details?.campaign_issues) {
          setProblems({ campaign_issues: details.campaign_issues || [], item_issues: details.item_issues || [] });
        }
        throw e;
      }
    });

  const acceptSuggestion = (item: ScheduleItem) =>
    item.suggestion &&
    run(`accept-${item.id}`, async () => {
      const s = item.suggestion!;
      const r = await saveItem({ ...draftOf(item), local_date: s.local_date, local_time: s.local_time, timezone_name: s.timezone_name });
      r.warnings.forEach((w) => showToast(w, 'info'));
      showToast('Horário sugerido aplicado.', 'success');
      await refresh(true);
    });

  const decide = (item: ScheduleItem, decision: 'approved' | 'rejected' | 'submit') =>
    run(`decide-${item.id}`, async () => {
      await decideItem(item.id, decision);
      showToast(decision === 'approved' ? 'Peça aprovada (aprovar não publica).' : decision === 'rejected' ? 'Peça rejeitada.' : 'Peça submetida para aprovação.', 'success');
      await refresh(true);
    });

  const cancel = (item: ScheduleItem) =>
    run(`cancel-${item.id}`, async () => {
      if (!window.confirm(`Cancelar o agendamento de "${item.title}"?`)) return;
      await cancelItem(item.id, 'Cancelado pelo administrador no calendário.');
      showToast('Agendamento cancelado.', 'success');
      await refresh(true);
    });

  const approveAllPending = () =>
    campaign &&
    run('approve-all', async () => {
      const pending = (data?.items || []).filter((i) => i.campaign_mission_id === campaign.id && i.display_state === 'pending_approval');
      for (const i of pending) await decideItem(i.id, 'approved');
      showToast(`${pending.length} peça(s) aprovadas.`, 'success');
      await refresh(true);
    });

  // ----- grelhas -----
  const monthStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const gridStart = mondayOf(monthStart);
  const monthDays = Array.from({ length: 42 }, (_, i) => new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i));
  const weekStart = mondayOf(cursor);
  const weekDays = Array.from({ length: 7 }, (_, i) => new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + i));
  const todayKey = keyOf(new Date());
  const shift = (dir: number) =>
    setCursor((c) => (mode === 'week' ? new Date(c.getFullYear(), c.getMonth(), c.getDate() + dir * 7) : new Date(c.getFullYear(), c.getMonth() + dir, 1)));
  const periodLabel =
    mode === 'week'
      ? `${weekDays[0].toLocaleDateString('pt-PT', { day: '2-digit', month: 'short' })} – ${weekDays[6].toLocaleDateString('pt-PT', { day: '2-digit', month: 'short', year: 'numeric' })}`
      : cursor.toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' });

  const Chip: React.FC<{ item: ScheduleItem; compact?: boolean }> = ({ item, compact }) => (
    <button
      type="button"
      onClick={() => setDetailId(item.id)}
      className={`w-full text-left rounded-md border border-zinc-200 dark:border-zinc-700 border-l-4 ${PLATFORM_TONE[item.platform]} bg-white dark:bg-zinc-900 px-1.5 py-1 hover:shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-umbu-primary ${item.display_state === 'cancelled' ? 'opacity-50' : ''}`}
      title={`${item.title} — ${STATE_META[item.display_state].label}`}
    >
      <span className="flex items-center gap-1 text-[10px] font-bold text-zinc-700 dark:text-zinc-300">
        <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${STATE_META[item.display_state].dot}`} aria-hidden="true" />
        {timeIn(item.scheduled_at!, displayTz)} · {PLATFORM_LABELS[item.platform]}
      </span>
      {!compact && <span className="block truncate text-[11px] text-zinc-900 dark:text-zinc-100">{item.title}</span>}
    </button>
  );

  return (
    <div className="space-y-4">
      {/* Como funciona */}
      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-umbu-cardLight dark:bg-umbu-cardDark p-4 sm:p-5 space-y-3">
        <h3 className="text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white flex items-center gap-2">
          <CalendarDays size={18} className="text-umbu-primary dark:text-umbu-secondary" aria-hidden="true" /> Calendário de campanhas
        </h3>
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/60 p-3 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
          <p className="font-bold text-zinc-900 dark:text-white mb-1">Como funciona:</p>
          <ol className="list-decimal pl-5 space-y-0.5">
            <li>Gere uma campanha a partir de um lead ou produto em <strong>Oportunidades</strong> e aprove o pacote em <strong>Campanhas A/B</strong>.</li>
            <li>Escolha a campanha abaixo e prepare as publicações a partir dos criativos, ou crie as suas (plataforma, tipo, texto, imagem/vídeo, data, hora e fuso).</li>
            <li>Peça horários aos agentes: <strong>Marketing & SEO</strong> e <strong>Estrategista Comercial</strong> sugerem dia e hora. Sem histórico real, as sugestões são heurísticas e dizem-no.</li>
            <li>Reveja e aprove cada peça. Depois carregue em <strong>Confirmar campanha</strong>: o servidor valida tudo e guarda o agendamento.</li>
            <li>Quando chega a hora, a peça fica <strong>Pronta para publicação</strong>. Nada é publicado nas redes sem uma integração oficial autorizada por si.</li>
          </ol>
        </div>
        {data?.kill_switch && (
          <p role="alert" className="flex items-start gap-2 rounded-xl border border-amber-400 bg-amber-50 dark:bg-amber-950/40 p-3 text-xs font-semibold text-amber-900 dark:text-amber-200">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" /> Controlo de Emergência ativo: nenhuma peça muda de estado e não é possível confirmar campanhas até ser desligado.
          </p>
        )}
      </section>

      {/* Campanha e ações */}
      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto] gap-3 items-end">
          <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
            Campanha
            <select
              value={campaign?.id || 'all'}
              onChange={(e) => {
                setCampaignFilter(e.target.value);
                setProblems(null);
                setConfirmation(null);
              }}
              className="mt-1 w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100"
            >
              <option value="all">Todas as campanhas ({campaigns.length})</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.title.replace(/^Campanha — /, '')}
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => void refresh()} className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-xs font-bold">
            {loading ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} Atualizar
          </button>
        </div>

        {error && <p role="alert" className="text-xs font-semibold text-orange-700 dark:text-orange-300">Não foi possível carregar o calendário: {error}</p>}
        {!loading && !campaigns.length && !error && (
          <p className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 p-4 text-sm text-zinc-600 dark:text-zinc-400">
            Ainda não há campanhas. Gere a primeira em Oportunidades → lead ou produto → "Gerar campanha completa".
          </p>
        )}

        {campaign && (
          <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-extrabold text-sm text-zinc-900 dark:text-white">
                  {campaign.title} <span className="text-xs font-normal text-zinc-500">({campaign.code})</span>
                </p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  Origem: {campaign.campaign_kind === 'lead' ? 'lead da prospeção' : 'produto importado'} — <strong>{campaign.opportunity_title || 'oportunidade'}</strong> • objetivo {campaign.objective} • mercado {campaign.market}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                <span className={`rounded-full px-2 py-0.5 ${campaign.approval_status === 'approved' ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200' : 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'}`}>
                  Pacote: {campaign.approval_status === 'approved' ? 'aprovado' : campaign.approval_status === 'rejected' ? 'rejeitado' : 'aguarda aprovação'}
                </span>
                <span className={`rounded-full px-2 py-0.5 ${campaign.schedule ? 'bg-blue-100 text-blue-900 dark:bg-blue-950/60 dark:text-blue-200' : 'bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200'}`}>
                  {campaign.schedule ? `Confirmada em ${new Date(campaign.schedule.confirmed_at).toLocaleString('pt-PT')}` : 'Agendamento por confirmar'}
                </span>
              </div>
            </div>
            {campaign.approval_status !== 'approved' && (
              <p className="text-xs text-amber-800 dark:text-amber-300">
                Para confirmar, aprove primeiro o pacote da campanha em{' '}
                <button
                  type="button"
                  className="underline font-bold"
                  onClick={() =>
                    setSearchParams((prev) => {
                      const n = new URLSearchParams(prev);
                      n.set('section', 'ab_campaigns');
                      n.set('campaign', campaign.code);
                      return n;
                    })
                  }
                >
                  Campanhas A/B
                </button>
                .
              </p>
            )}
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {(Object.keys(STATE_META) as ScheduleDisplayState[])
                .filter((s) => counts[s])
                .map((s) => (
                  <span key={s} className={`rounded-full px-2 py-0.5 font-bold ${STATE_META[s].tone}`}>
                    {STATE_META[s].label}: {counts[s]}
                  </span>
                ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!!busy} onClick={() => void doCreateFromCreatives()} className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-xs font-bold disabled:opacity-50">
                {busy === 'creatives' ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} Preparar publicações dos criativos
              </button>
              <button type="button" disabled={!!busy} onClick={() => setEditor(emptyDraft(campaign))} className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-xs font-bold disabled:opacity-50">
                <Plus size={13} /> Nova publicação
              </button>
              <button type="button" disabled={!!busy} onClick={() => void doSuggest()} className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/60 bg-sky-600/10 px-3 py-2 text-xs font-bold text-sky-900 dark:text-sky-200 disabled:opacity-50">
                {busy === 'suggest' ? <Loader2 size={13} className="animate-spin" /> : <Lightbulb size={13} />} Sugerir horários (agentes)
              </button>
              {(counts.pending_approval || 0) > 0 && (
                <button type="button" disabled={!!busy} onClick={() => void approveAllPending()} className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600/60 px-3 py-2 text-xs font-bold text-emerald-800 dark:text-emerald-300 disabled:opacity-50">
                  {busy === 'approve-all' ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />} Aprovar as {counts.pending_approval} pendentes
                </button>
              )}
              <button type="button" disabled={!!busy || data?.kill_switch} onClick={() => void doConfirm()} className="inline-flex items-center gap-1.5 rounded-lg bg-umbu-primary px-4 py-2 text-xs font-extrabold text-white shadow disabled:opacity-50">
                {busy === 'confirm' ? <Loader2 size={13} className="animate-spin" /> : <CalendarCheck2 size={14} />} Confirmar campanha
              </button>
            </div>
            <p className="text-[11px] text-zinc-500 flex items-center gap-1">
              <ShieldCheck size={12} aria-hidden="true" /> Confirmar guarda o agendamento no servidor. Não publica nem autoriza publicações automáticas nas redes.
            </p>

            {confirmation && (
              <div role="status" className="rounded-xl border border-emerald-500/60 bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs text-emerald-900 dark:text-emerald-200">
                <p className="font-extrabold">Confirmado pelo servidor — {confirmation.code}</p>
                <p>
                  {confirmation.count} publicações agendadas e guardadas no Supabase em {new Date(confirmation.confirmed_at).toLocaleString('pt-PT')}. Publicações externas: 0.
                </p>
              </div>
            )}
            {problems && (
              <div role="alert" className="rounded-xl border border-amber-500/70 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-950 dark:text-amber-100 space-y-1.5">
                <p className="font-extrabold flex items-center gap-1">
                  <AlertTriangle size={13} /> Ainda não dá para confirmar. Resolva estes pontos:
                </p>
                <ul className="list-disc pl-5 space-y-0.5">
                  {problems.campaign_issues.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                  {problems.item_issues.map((p) => (
                    <li key={p.id}>
                      <button type="button" className="underline font-bold" onClick={() => setDetailId(p.id)}>
                        {p.title}
                      </button>
                      : {p.issues.join(' ')}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Filtros e modo */}
      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-end gap-2 justify-between">
          <div className="flex flex-wrap gap-2">
            <label className="text-[11px] font-bold text-zinc-600 dark:text-zinc-400">
              Plataforma
              <select value={platformFilter} onChange={(e) => setPlatformFilter(e.target.value as 'all' | SchedulePlatform)} className="mt-0.5 block rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2 py-1.5 text-xs">
                <option value="all">Todas</option>
                {(Object.keys(PLATFORM_LABELS) as SchedulePlatform[]).map((p) => (
                  <option key={p} value={p}>
                    {PLATFORM_LABELS[p]}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[11px] font-bold text-zinc-600 dark:text-zinc-400">
              Estado
              <select value={stateFilter} onChange={(e) => setStateFilter(e.target.value as typeof stateFilter)} className="mt-0.5 block rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2 py-1.5 text-xs">
                <option value="all">Todos</option>
                <option value="pending">Pendentes de aprovação</option>
                <option value="approved">Aprovados (por confirmar)</option>
                <option value="scheduled">Agendados</option>
                <option value="ready">Prontos para publicação</option>
              </select>
            </label>
            <label className="text-[11px] font-bold text-zinc-600 dark:text-zinc-400">
              Ver horas no fuso
              <select value={displayTz} onChange={(e) => setDisplayTz(e.target.value)} className="mt-0.5 block rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2 py-1.5 text-xs">
                {[...new Set([BROWSER_TZ, ...COMMON_TIMEZONES])].map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex items-center gap-1 rounded-xl border border-zinc-300 dark:border-zinc-700 p-1" role="group" aria-label="Modo de visualização">
            {(
              [
                ['month', 'Mês', CalendarDays],
                ['week', 'Semana', CalendarDays],
                ['list', 'Lista', List],
              ] as const
            ).map(([k, label, Icon]) => (
              <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold ${mode === k ? 'bg-zinc-900 text-white dark:bg-umbu-neon dark:text-zinc-950' : 'text-zinc-600 dark:text-zinc-300'}`}>
                <Icon size={12} /> {label}
              </button>
            ))}
          </div>
        </div>

        {undated.length > 0 && (
          <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 p-2.5 space-y-1.5">
            <p className="text-xs font-bold text-zinc-800 dark:text-zinc-200">Sem data ({undated.length}) — defina a hora ou peça sugestões</p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-1.5">
              {undated.map((i) => (
                <li key={i.id}>
                  <button type="button" onClick={() => setDetailId(i.id)} className={`w-full text-left rounded-lg border border-zinc-200 dark:border-zinc-700 border-l-4 ${PLATFORM_TONE[i.platform]} px-2 py-1.5 bg-white dark:bg-zinc-950`}>
                    <span className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-bold text-zinc-600 dark:text-zinc-400">
                        {PLATFORM_LABELS[i.platform]} · {TYPE_LABELS[i.publication_type]}
                      </span>
                      <StateBadge state={i.display_state} small />
                    </span>
                    <span className="block truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">{i.title}</span>
                    {i.suggestion && (
                      <span className="block text-[11px] text-sky-800 dark:text-sky-300">
                        Sugestão: {formatInZone(i.suggestion.scheduled_at, i.suggestion.timezone_name)} ({i.suggestion.timezone_name})
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {mode !== 'list' && (
          <div className="flex items-center justify-between">
            <button type="button" onClick={() => shift(-1)} className="rounded-lg border border-zinc-300 dark:border-zinc-700 p-1.5" aria-label="Período anterior">
              <ChevronLeft size={16} />
            </button>
            <p className="text-sm font-extrabold text-zinc-900 dark:text-white capitalize">{periodLabel}</p>
            <div className="flex gap-1">
              <button type="button" onClick={() => setCursor(new Date())} className="rounded-lg border border-zinc-300 dark:border-zinc-700 px-2 py-1 text-xs font-bold">
                Hoje
              </button>
              <button type="button" onClick={() => shift(1)} className="rounded-lg border border-zinc-300 dark:border-zinc-700 p-1.5" aria-label="Período seguinte">
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}

        {mode === 'month' && (
          <div className="grid grid-cols-7 gap-px rounded-xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-200 dark:bg-zinc-800">
            {WEEKDAYS.map((w) => (
              <div key={w} className="bg-zinc-50 dark:bg-zinc-950 px-1 py-1 text-center text-[10px] font-extrabold uppercase text-zinc-500">
                {w}
              </div>
            ))}
            {monthDays.map((d) => {
              const k = keyOf(d);
              const list = byDay.get(k) || [];
              const inMonth = d.getMonth() === cursor.getMonth();
              return (
                <div key={k} className={`min-h-[64px] sm:min-h-[96px] p-1 space-y-1 ${inMonth ? 'bg-white dark:bg-zinc-900' : 'bg-zinc-50 dark:bg-zinc-950 opacity-60'}`}>
                  <p className={`text-[11px] font-bold ${k === todayKey ? 'inline-flex h-5 w-5 items-center justify-center rounded-full bg-umbu-primary text-white' : 'text-zinc-500'}`}>{d.getDate()}</p>
                  <div className="hidden sm:block space-y-1">
                    {list.slice(0, 3).map((i) => (
                      <Chip key={i.id} item={i} />
                    ))}
                    {list.length > 3 && (
                      <button type="button" onClick={() => { setCursor(d); setMode('week'); }} className="text-[10px] font-bold text-umbu-primary underline">
                        +{list.length - 3} mais
                      </button>
                    )}
                  </div>
                  {list.length > 0 && (
                    <button type="button" onClick={() => { setCursor(d); setMode('week'); }} className="sm:hidden flex flex-wrap gap-0.5" aria-label={`${list.length} publicações neste dia`}>
                      {list.map((i) => (
                        <span key={i.id} className={`h-2 w-2 rounded-full ${STATE_META[i.display_state].dot}`} />
                      ))}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {mode === 'week' && (
          <div className="grid grid-cols-1 md:grid-cols-7 gap-2">
            {weekDays.map((d) => {
              const k = keyOf(d);
              const list = byDay.get(k) || [];
              return (
                <div key={k} className={`rounded-xl border p-2 space-y-1.5 ${k === todayKey ? 'border-umbu-primary' : 'border-zinc-200 dark:border-zinc-800'}`}>
                  <p className="text-xs font-extrabold text-zinc-800 dark:text-zinc-200 capitalize">{d.toLocaleDateString('pt-PT', { weekday: 'short', day: '2-digit', month: '2-digit' })}</p>
                  {list.length ? list.map((i) => <Chip key={i.id} item={i} />) : <p className="text-[11px] text-zinc-400">—</p>}
                </div>
              );
            })}
          </div>
        )}

        {mode === 'list' && (
          <ul className="space-y-1.5" aria-label="Publicações por data">
            {!dated.length && <li className="text-xs text-zinc-500">Nenhuma publicação com data neste filtro.</li>}
            {dated.map((i) => (
              <li key={i.id}>
                <button type="button" onClick={() => setDetailId(i.id)} className={`w-full text-left rounded-xl border border-zinc-200 dark:border-zinc-800 border-l-4 ${PLATFORM_TONE[i.platform]} bg-white dark:bg-zinc-950 p-2.5 grid grid-cols-1 sm:grid-cols-[150px_1fr_auto] gap-1 sm:gap-3 items-center`}>
                  <span className="text-xs font-extrabold text-zinc-900 dark:text-white">{formatInZone(i.scheduled_at!, displayTz)}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">{i.title}</span>
                    <span className="block text-[11px] text-zinc-500">
                      {PLATFORM_LABELS[i.platform]} · {TYPE_LABELS[i.publication_type]} · {campaignOf(i.campaign_mission_id)?.code} · {AGENT_LABEL[i.responsible_agent] || i.responsible_agent} · hora local {i.local_time} {i.timezone_name}
                    </span>
                  </span>
                  <StateBadge state={i.display_state} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {detail && (
        <DetailPanel
          item={detail}
          campaign={campaignOf(detail.campaign_mission_id) || null}
          busy={busy}
          onClose={() => setDetailId(null)}
          onEdit={() => {
            setEditor(draftOf(detail));
            setDetailId(null);
          }}
          onAccept={() => void acceptSuggestion(detail)}
          onDecide={(d) => void decide(detail, d)}
          onCancel={() => void cancel(detail)}
        />
      )}

      {editor && (
        <EditorModal
          draft={editor}
          campaigns={campaigns}
          onClose={() => setEditor(null)}
          onSaved={async (item, warnings) => {
            setEditor(null);
            warnings.forEach((w) => showToast(w, 'info'));
            showToast(`"${item.title}" guardada (${STATE_META[item.display_state].label}).`, 'success');
            await refresh(true);
            setDetailId(item.id);
          }}
        />
      )}
    </div>
  );
};

const Modal: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({ title, onClose, children }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
  <div className="fixed inset-0 z-[1000] flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
    <div className="w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white dark:bg-zinc-900 p-4 sm:p-5 shadow-2xl space-y-3" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-start justify-between gap-2">
        <h4 className="font-extrabold text-zinc-900 dark:text-white">{title}</h4>
        <button type="button" onClick={onClose} className="rounded-lg p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800" aria-label="Fechar">
          <X size={18} />
        </button>
      </div>
      {children}
    </div>
  </div>
  );
};

const DetailPanel: React.FC<{
  item: ScheduleItem;
  campaign: ScheduleCampaign | null;
  busy: string | null;
  onClose: () => void;
  onEdit: () => void;
  onAccept: () => void;
  onDecide: (d: 'approved' | 'rejected' | 'submit') => void;
  onCancel: () => void;
}> = ({ item, campaign, busy, onClose, onEdit, onAccept, onDecide, onCancel }) => {
  const locked = ['publishing', 'published', 'cancelled'].includes(item.display_state);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(item.body_text);
      showToast('Texto copiado.', 'success');
    } catch {
      showToast('Não foi possível copiar.', 'error');
    }
  };
  return (
    <Modal title={item.title} onClose={onClose}>
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <StateBadge state={item.display_state} />
        <span className="rounded-full bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 font-bold">
          {PLATFORM_LABELS[item.platform]} · {TYPE_LABELS[item.publication_type]}
        </span>
        <span className="rounded-full bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5">Responsável: {AGENT_LABEL[item.responsible_agent] || item.responsible_agent}</span>
        {campaign && <span className="rounded-full bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5">{campaign.code} • {campaign.opportunity_title}</span>}
      </div>
      <p className="text-sm text-zinc-800 dark:text-zinc-200">
        <strong>Data:</strong>{' '}
        {item.scheduled_at ? `${formatInZone(item.scheduled_at, item.timezone_name, { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })} (${item.timezone_name})` : 'por definir'}
      </p>
      {item.display_state === 'ready_to_publish' && (
        <p className="rounded-lg border border-yellow-400 bg-yellow-50 dark:bg-yellow-950/40 p-2 text-xs text-yellow-950 dark:text-yellow-100">
          A hora chegou ({item.ready_at ? new Date(item.ready_at).toLocaleString('pt-PT') : ''}). Esta peça está pronta para publicação, mas <strong>não foi publicada</strong>: não há integração automática autorizada. Pode copiar o texto e o material e publicar manualmente.
        </p>
      )}
      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-2.5 text-sm whitespace-pre-line text-zinc-800 dark:text-zinc-200 max-h-56 overflow-y-auto">{item.body_text || <em className="text-zinc-400">Sem texto</em>}</div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <button type="button" onClick={() => void copy()} className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 dark:border-zinc-700 px-2 py-1 font-bold">
          <Copy size={12} /> Copiar texto
        </button>
        {item.media_url ? (
          <a href={item.media_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline font-bold">
            {item.media_kind === 'video' ? <Film size={12} /> : <ImageIcon size={12} />} Abrir material ({item.media_kind === 'video' ? 'vídeo' : 'imagem'})
          </a>
        ) : (
          <span className="text-zinc-500">Sem imagem/vídeo associado.</span>
        )}
      </div>
      {item.media_url && item.media_kind === 'image' && <img src={item.media_url} alt="Material da publicação" className="max-h-48 rounded-lg border border-zinc-200 dark:border-zinc-800" />}

      {item.suggestion && !locked && (
        <div className="rounded-lg border border-sky-400/60 bg-sky-50 dark:bg-sky-950/30 p-2.5 text-xs space-y-1">
          <p className="font-extrabold text-sky-950 dark:text-sky-100 flex items-center gap-1">
            <Lightbulb size={13} /> Sugestão: {formatInZone(item.suggestion.scheduled_at, item.suggestion.timezone_name, { weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} ({item.suggestion.timezone_name})
          </p>
          <p className="text-sky-900 dark:text-sky-200">{item.suggestion.label}</p>
          <ul className="space-y-0.5">
            {item.suggestion.rationale.map((r) => (
              <li key={r.agent_key}>
                <strong>{AGENT_LABEL[r.agent_key]}:</strong> {r.text}
              </li>
            ))}
          </ul>
          <button type="button" disabled={!!busy} onClick={onAccept} className="mt-1 inline-flex items-center gap-1 rounded-lg bg-sky-700 px-2.5 py-1 font-bold text-white disabled:opacity-50">
            <CheckCircle2 size={12} /> Aceitar este horário
          </button>
        </div>
      )}
      {item.approval_notes && <p className="text-xs text-zinc-500">Nota: {item.approval_notes}</p>}

      {!locked && (
        <div className="flex flex-wrap gap-2 pt-1">
          <button type="button" disabled={!!busy} onClick={onEdit} className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-1.5 text-xs font-bold">
            <Pencil size={12} /> Editar / mudar data
          </button>
          {(item.approval_status === 'pending_approval' || item.approval_status === 'draft') && (
            <button type="button" disabled={!!busy} onClick={() => onDecide('approved')} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">
              <CheckCircle2 size={12} /> Aprovar (não publica)
            </button>
          )}
          {item.approval_status !== 'rejected' && (
            <button type="button" disabled={!!busy} onClick={() => onDecide('rejected')} className="inline-flex items-center gap-1 rounded-lg border border-zinc-400 px-3 py-1.5 text-xs font-bold">
              <XCircle size={12} /> Rejeitar
            </button>
          )}
          {(item.approval_status === 'draft' || item.approval_status === 'rejected') && (
            <button type="button" disabled={!!busy} onClick={() => onDecide('submit')} className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-bold">
              <Send size={12} /> Submeter para aprovação
            </button>
          )}
          <button type="button" disabled={!!busy} onClick={onCancel} className="inline-flex items-center gap-1 rounded-lg border border-orange-400 px-3 py-1.5 text-xs font-bold text-orange-800 dark:text-orange-300">
            <X size={12} /> Cancelar agendamento
          </button>
        </div>
      )}
    </Modal>
  );
};

const EditorModal: React.FC<{
  draft: ItemDraft;
  campaigns: ScheduleCampaign[];
  onClose: () => void;
  onSaved: (item: ScheduleItem, warnings: string[]) => Promise<void>;
}> = ({ draft: initial, campaigns, onClose, onSaved }) => {
  const [d, setD] = useState<ItemDraft>(initial);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = <K extends keyof ItemDraft>(k: K, v: ItemDraft[K]) => setD((x) => ({ ...x, [k]: v }));
  const types = PLATFORM_TYPES[d.platform];
  const camp = campaigns.find((c) => c.id === d.campaign_id);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErr(null);
    try {
      const r = await saveItem(d);
      await onSaved(r.item, r.warnings);
    } catch (ex) {
      setErr(errMsg(ex));
    } finally {
      setSaving(false);
    }
  };
  const input = 'mt-1 w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-2.5 py-2 text-sm text-zinc-900 dark:text-zinc-100';
  return (
    <Modal title={d.id ? 'Editar publicação' : `Nova publicação${camp ? ` — ${camp.code}` : ''}`} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
            Plataforma
            <select
              className={input}
              value={d.platform}
              onChange={(e) => {
                const p = e.target.value as SchedulePlatform;
                setD((x) => ({ ...x, platform: p, publication_type: PLATFORM_TYPES[p].includes(x.publication_type) ? x.publication_type : PLATFORM_TYPES[p][0] }));
              }}
            >
              {(Object.keys(PLATFORM_LABELS) as SchedulePlatform[]).map((p) => (
                <option key={p} value={p}>
                  {PLATFORM_LABELS[p]}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
            Tipo
            <select className={input} value={d.publication_type} onChange={(e) => set('publication_type', e.target.value as ItemDraft['publication_type'])}>
              {types.map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
          Título
          <input className={input} value={d.title} maxLength={150} onChange={(e) => set('title', e.target.value)} required />
        </label>
        <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
          Texto <span className="font-normal text-zinc-500">({d.body_text.length} caracteres)</span>
          <textarea className={`${input} min-h-[120px]`} value={d.body_text} onChange={(e) => set('body_text', e.target.value)} />
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px] gap-3">
          <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
            Imagem ou vídeo (link https)
            <input className={input} value={d.media_url} placeholder="https://…/imagem.jpg ou …/video.mp4" onChange={(e) => set('media_url', e.target.value)} />
          </label>
          <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
            Tipo de material
            <select className={input} value={d.media_kind} onChange={(e) => set('media_kind', e.target.value as ItemDraft['media_kind'])}>
              <option value="">Detetar</option>
              <option value="image">Imagem</option>
              <option value="video">Vídeo</option>
            </select>
          </label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
            Data
            <input type="date" className={input} value={d.local_date} onChange={(e) => set('local_date', e.target.value)} />
          </label>
          <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
            Hora
            <input type="time" className={input} value={d.local_time} onChange={(e) => set('local_time', e.target.value)} />
          </label>
          <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
            Fuso horário (IANA)
            <input className={input} list="schedule-timezones" value={d.timezone_name} onChange={(e) => set('timezone_name', e.target.value)} />
            <datalist id="schedule-timezones">
              {COMMON_TIMEZONES.map((tz) => (
                <option key={tz} value={tz} />
              ))}
            </datalist>
          </label>
        </div>
        <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
          Agente responsável
          <select className={input} value={d.responsible_agent} onChange={(e) => set('responsible_agent', e.target.value)}>
            {Object.entries(AGENT_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {d.id && <p className="text-[11px] text-zinc-500">Mudar o conteúdo de uma peça aprovada devolve-a à aprovação. Mudar só a data/hora mantém a aprovação.</p>}
        {err && (
          <p role="alert" className="rounded-lg border border-orange-400 bg-orange-50 dark:bg-orange-950/40 p-2 text-xs font-semibold text-orange-900 dark:text-orange-200">
            {err}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-xs font-bold">
            Fechar
          </button>
          <button type="submit" disabled={saving} className="inline-flex items-center gap-1 rounded-lg bg-umbu-primary px-4 py-2 text-xs font-extrabold text-white disabled:opacity-50">
            {saving && <Loader2 size={12} className="animate-spin" />} Guardar
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default CampaignCalendarView;
