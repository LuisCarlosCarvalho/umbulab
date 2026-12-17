import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  CalendarDays,
  ExternalLink,
  Facebook,
  Heart,
  Instagram,
  Link2,
  Loader2,
  MessageCircle,
  Megaphone,
  RefreshCw,
  ShieldCheck,
  Unlink,
  Users,
} from 'lucide-react';
import { disconnectMeta, getSocialHubOverview, startMetaConnection, type AdMetricsSummary, type SocialHubOverview } from '../services/projectsRuntime';
import { showToast } from '../../../../components/ui/Toast';
import { HelpTip } from '../../../../components/ui/HelpTip';

const card = 'rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900';
const fmtInt = (n: number | null | undefined) => (n == null ? '—' : new Intl.NumberFormat('pt-PT').format(n));
const fmtMoney = (n: number | null | undefined, cur: string | null) =>
  n == null ? '—' : new Intl.NumberFormat('pt-PT', { style: 'currency', currency: cur || 'EUR', maximumFractionDigits: 2 }).format(n);
const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-PT', { day: '2-digit', month: 'short' }) : '');

/** Redes que ainda não têm ligação: o que é preciso para as ligar pela via oficial. */
const OTHER_NETWORKS = [
  { name: 'TikTok', need: 'App aprovada na TikTok for Developers (Content Posting API). Até à auditoria da TikTok, os posts só podem ficar privados.' },
  { name: 'YouTube', need: 'Projeto na Google Cloud com a YouTube Data API e login Google do canal.' },
  { name: 'Google Ads', need: 'Conta Google Ads, token de programador aprovado e login Google. Permite ver gasto e resultados das campanhas.' },
  { name: 'LinkedIn', need: 'App na LinkedIn Developers com acesso de publicação na Página da empresa.' },
  { name: 'Pinterest', need: 'App na Pinterest Developers e login da conta empresarial.' },
];

const Kpi: React.FC<{ label: string; value: string; hint?: string }> = ({ label, value, hint }) => (
  <div className="rounded-xl bg-zinc-50 dark:bg-zinc-800/60 px-3 py-2">
    <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1">
      {label}
      {hint && <HelpTip text={hint} />}
    </p>
    <p className="text-lg font-extrabold text-zinc-900 dark:text-white">{value}</p>
  </div>
);

const AdKpis: React.FC<{ m: AdMetricsSummary | null; currency: string | null }> = ({ m, currency }) => (
  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
    <Kpi label="Gasto" value={fmtMoney(m?.spend, currency)} />
    <Kpi label="Alcance" value={fmtInt(m?.reach)} hint="Pessoas diferentes que viram os anúncios." />
    <Kpi label="Impressões" value={fmtInt(m?.impressions)} hint="Quantas vezes os anúncios foram mostrados." />
    <Kpi label="Cliques" value={fmtInt(m?.clicks)} />
    <Kpi label="CPC" value={m?.cpc != null ? fmtMoney(m.cpc, currency) : '—'} hint="Custo por clique: gasto ÷ cliques. Quanto mais baixo, melhor." />
  </div>
);

const SocialHubView: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<SocialHubOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState<'last_7d' | 'last_30d'>('last_7d');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await getSocialHubOverview());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const r = params.get('meta');
    if (r === 'connected') showToast('Contas da Meta ligadas. Nada é publicado nem gasto sem a sua aprovação.', 'success');
    else if (r) showToast(`Ligação Meta não concluída (${r})${params.get('meta_detail') ? `: ${params.get('meta_detail')}` : ''}`, 'error');
    if (r) {
      const n = new URLSearchParams(params);
      n.delete('meta');
      n.delete('meta_detail');
      setParams(n, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  const connect = async () => {
    setBusy(true);
    try {
      window.location.href = await startMetaConnection('social_hub');
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
      setBusy(false);
    }
  };
  const disconnect = async () => {
    if (!window.confirm('Desligar as contas da Meta? Deixa de ver os dados aqui e de publicar pelo sistema até voltar a ligar.')) return;
    setBusy(true);
    try {
      await disconnectMeta();
      showToast('Contas da Meta desligadas.', 'success');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const conn = data?.connection;
  const totals = useMemo(() => {
    const accs = data?.accounts || [];
    return {
      followers: accs.reduce((t, a) => t + (a.followers || 0), 0),
      fb: accs.filter((a) => a.network === 'facebook').length,
      ig: accs.filter((a) => a.network === 'instagram').length,
    };
  }, [data]);

  if (loading && !data) {
    return (
      <div className="flex items-center gap-2 text-sm text-zinc-500 p-6">
        <Loader2 size={16} className="animate-spin" /> A ler as contas ligadas…
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Estado da ligação */}
      <section className={`${card} p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-zinc-500">Contas ligadas</p>
            <p className="flex items-center gap-1.5 text-base font-bold text-zinc-900 dark:text-white">
              <span className={`h-2.5 w-2.5 rounded-full ${conn ? 'bg-emerald-500' : 'bg-zinc-300 dark:bg-zinc-600'}`} aria-hidden="true" />
              {conn
                ? `Meta ligada: ${totals.fb} Página(s) do Facebook, ${totals.ig} Instagram, ${conn.ad_accounts.length} conta(s) de anúncios`
                : 'Facebook e Instagram ainda não estão ligados'}
            </p>
            {conn && (
              <p className="text-xs text-zinc-500">
                Ligada em {new Date(conn.connected_at).toLocaleDateString('pt-PT')}
                {conn.days_left != null && ` • a autorização termina em ${conn.days_left} dia(s)`}
                {data?.generated_at && ` • dados de ${new Date(data.generated_at).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}`}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {conn && (
              <button type="button" disabled={loading} onClick={() => void load()} className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-1.5 text-xs font-bold disabled:opacity-50">
                {loading ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} Atualizar
              </button>
            )}
            <button
              type="button"
              disabled={busy || !data?.app_configured}
              onClick={() => void connect()}
              title={data?.app_configured ? 'Abre a janela oficial da Meta para escolher as Páginas, o Instagram e as contas de anúncios.' : 'Falta configurar a app da Meta no servidor (ver abaixo).'}
              className="inline-flex items-center gap-1 rounded-lg bg-[#1877F2] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
            >
              {busy ? <Loader2 size={13} className="animate-spin" /> : <Link2 size={13} />} {conn ? 'Religar / adicionar contas' : 'Ligar Facebook e Instagram'}
            </button>
            {conn && (
              <button type="button" disabled={busy} onClick={() => void disconnect()} className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/40 disabled:opacity-50">
                <Unlink size={13} /> Desligar
              </button>
            )}
          </div>
        </div>
        {conn && conn.days_left != null && conn.days_left <= 10 && (
          <p className="mt-3 flex items-center gap-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
            <AlertTriangle size={14} /> A autorização da Meta está quase a terminar. Clique em "Religar" para a renovar por mais 60 dias.
          </p>
        )}
        <p className="mt-3 flex items-start gap-1.5 text-xs text-zinc-500">
          <ShieldCheck size={14} className="shrink-0 mt-0.5 text-emerald-600" />
          O login é feito na janela oficial da Meta: o sistema nunca vê nem guarda a sua senha. As autorizações ficam cifradas no servidor. Esta central só lê dados: publicar continua a passar pela aprovação no Calendário, e criar ou alterar anúncios não é feito pelo sistema.
        </p>
        {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
      </section>

      {/* Configuração em falta */}
      {data && !data.app_configured && (
        <section className={`${card} p-4 space-y-2 border-amber-300 dark:border-amber-700`}>
          <h3 className="text-sm font-extrabold text-zinc-900 dark:text-white flex items-center gap-1.5">
            <AlertTriangle size={15} className="text-amber-600" /> Falta ligar a app da Meta ao site (feito uma vez)
          </h3>
          <ol className="list-decimal pl-5 text-xs text-zinc-700 dark:text-zinc-300 space-y-1">
            <li>Em developers.facebook.com, crie uma app do tipo "Empresa" e adicione o produto "Login do Facebook para empresas".</li>
            <li>
              Em "URIs de redirecionamento OAuth válidos", cole: <code className="rounded bg-zinc-100 dark:bg-zinc-800 px-1">{data.redirect_uri}</code>
            </li>
            <li>Na Vercel, em Settings → Environment Variables, crie META_APP_ID e META_APP_SECRET com os valores da app e volte a publicar o site.</li>
            <li>Volte a esta página e clique em "Ligar Facebook e Instagram".</li>
          </ol>
          <p className="text-xs text-zinc-500">O Instagram tem de ser profissional (Empresa ou Criador) e estar ligado a uma Página do Facebook.</p>
        </section>
      )}

      {conn && (
        <>
          {/* Contas */}
          <section className="space-y-2">
            <h3 className="text-sm font-extrabold text-zinc-900 dark:text-white flex items-center gap-1.5">
              <Users size={15} /> Contas ({data?.accounts.length || 0}) • {fmtInt(totals.followers)} seguidores no total
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {(data?.accounts || []).map((a) => (
                <div key={`${a.network}-${a.id}`} className={`${card} p-3 flex items-center gap-3`}>
                  {a.picture_url ? (
                    <img src={a.picture_url} alt="" className="h-11 w-11 rounded-full object-cover" />
                  ) : (
                    <div className="h-11 w-11 rounded-full bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center">
                      {a.network === 'instagram' ? <Instagram size={18} /> : <Facebook size={18} />}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1 text-sm font-bold text-zinc-900 dark:text-white truncate">
                      {a.network === 'instagram' ? <Instagram size={13} className="text-pink-600 shrink-0" /> : <Facebook size={13} className="text-[#1877F2] shrink-0" />}
                      <span className="truncate">{a.username ? `@${a.username}` : a.name}</span>
                    </p>
                    {a.error ? (
                      <p className="text-[11px] text-red-600 truncate" title={a.error}>Não foi possível ler: {a.error}</p>
                    ) : (
                      <p className="text-xs text-zinc-500">
                        {fmtInt(a.followers)} seguidores{a.posts_count != null ? ` • ${fmtInt(a.posts_count)} publicações` : ''}
                      </p>
                    )}
                  </div>
                  {a.profile_url && (
                    <a href={a.profile_url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${a.name}`} className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200">
                      <ExternalLink size={15} />
                    </a>
                  )}
                </div>
              ))}
              {(data?.accounts || []).length === 0 && <p className="text-xs text-zinc-500">A Meta não devolveu Páginas. Ao religar, escolha as Páginas e o Instagram na janela da Meta.</p>}
            </div>
          </section>

          {/* Últimas publicações */}
          <section className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-zinc-900 dark:text-white flex items-center gap-1.5">
                <BarChart3 size={15} /> Últimas publicações
              </h3>
              <a href="/admin?tab=growth_os&section=campaign_calendar" className="inline-flex items-center gap-1 text-xs font-bold text-umbu-primary hover:underline">
                <CalendarDays size={13} /> Agendar e aprovar publicações no Calendário
              </a>
            </div>
            {(data?.posts || []).length ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {(data?.posts || []).map((p) => (
                  <a key={p.id} href={p.permalink || '#'} target="_blank" rel="noopener noreferrer" className={`${card} overflow-hidden hover:shadow-md transition-shadow`}>
                    <div className="aspect-square bg-zinc-100 dark:bg-zinc-800">
                      {p.image_url ? <img src={p.image_url} alt="" className="h-full w-full object-cover" loading="lazy" /> : <p className="p-2 text-[11px] text-zinc-500 line-clamp-6">{p.caption}</p>}
                    </div>
                    <div className="p-2 space-y-0.5">
                      <p className="flex items-center gap-1 text-[10px] font-bold text-zinc-500">
                        {p.network === 'instagram' ? <Instagram size={11} /> : <Facebook size={11} />} {fmtDate(p.posted_at)}
                      </p>
                      <p className="flex items-center gap-2 text-[11px] text-zinc-700 dark:text-zinc-300">
                        <span className="flex items-center gap-0.5"><Heart size={11} /> {fmtInt(p.likes)}</span>
                        <span className="flex items-center gap-0.5"><MessageCircle size={11} /> {fmtInt(p.comments)}</span>
                      </p>
                    </div>
                  </a>
                ))}
              </div>
            ) : (
              <p className="text-xs text-zinc-500">Ainda não há publicações para mostrar.</p>
            )}
          </section>

          {/* Tráfego pago */}
          <section className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-zinc-900 dark:text-white flex items-center gap-1.5">
                <Megaphone size={15} /> Tráfego pago (Meta Ads)
                <HelpTip text="Gasto e resultados lidos diretamente das suas contas de anúncios da Meta. O sistema não cria, não altera e não pausa campanhas: isso continua a ser feito por si no Gestor de Anúncios." />
              </h3>
              <div className="inline-flex rounded-lg border border-zinc-300 dark:border-zinc-700 p-0.5 text-xs font-bold">
                {(['last_7d', 'last_30d'] as const).map((k) => (
                  <button key={k} type="button" onClick={() => setPeriod(k)} className={`rounded-md px-2.5 py-1 ${period === k ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900' : 'text-zinc-600 dark:text-zinc-400'}`}>
                    {k === 'last_7d' ? 'Últimos 7 dias' : 'Últimos 30 dias'}
                  </button>
                ))}
              </div>
            </div>
            {(data?.ad_accounts || []).length === 0 && (
              <p className="text-xs text-zinc-500">Nenhuma conta de anúncios ligada. Ao religar, autorize também as contas de anúncios na janela da Meta.</p>
            )}
            {(data?.ad_accounts || []).map((a) => (
              <div key={a.id} className={`${card} p-4 space-y-3`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-zinc-900 dark:text-white">
                    {a.name} <span className="text-xs font-normal text-zinc-500">• {a.status} • {a.currency || '—'}</span>
                  </p>
                  <a href={`https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${a.id.replace(/^act_/, '')}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-bold text-[#1877F2] hover:underline">
                    Abrir no Gestor de Anúncios <ExternalLink size={12} />
                  </a>
                </div>
                {a.error ? (
                  <p className="text-xs text-red-600">Não foi possível ler esta conta: {a.error}</p>
                ) : (
                  <>
                    <AdKpis m={period === 'last_7d' ? a.last_7d : a.last_30d} currency={a.currency} />
                    {a.campaigns.length > 0 ? (
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="text-left text-zinc-500">
                              <th className="py-1 pr-2 font-bold">Campanha</th>
                              <th className="py-1 pr-2 font-bold">Estado</th>
                              <th className="py-1 pr-2 font-bold">Orçamento</th>
                              <th className="py-1 pr-2 font-bold text-right">Gasto 7 dias</th>
                              <th className="py-1 font-bold text-right">Cliques 7 dias</th>
                            </tr>
                          </thead>
                          <tbody>
                            {a.campaigns.map((c) => (
                              <tr key={c.id} className="border-t border-zinc-100 dark:border-zinc-800">
                                <td className="py-1.5 pr-2 font-semibold text-zinc-800 dark:text-zinc-200">{c.name}</td>
                                <td className="py-1.5 pr-2">
                                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${c.status === 'ativa' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200' : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'}`}>{c.status}</span>
                                </td>
                                <td className="py-1.5 pr-2 text-zinc-600 dark:text-zinc-400">
                                  {c.daily_budget != null ? `${fmtMoney(c.daily_budget, a.currency)}/dia` : c.lifetime_budget != null ? `${fmtMoney(c.lifetime_budget, a.currency)} total` : '—'}
                                </td>
                                <td className="py-1.5 pr-2 text-right">{fmtMoney(c.spend_7d, a.currency)}</td>
                                <td className="py-1.5 text-right">{fmtInt(c.clicks_7d)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-xs text-zinc-500">Ainda não há campanhas nesta conta.</p>
                    )}
                  </>
                )}
              </div>
            ))}
          </section>
        </>
      )}

      {/* Outras redes */}
      <section className="space-y-2">
        <h3 className="text-sm font-extrabold text-zinc-900 dark:text-white">Outras redes (por ligar)</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {OTHER_NETWORKS.map((n) => (
            <div key={n.name} className={`${card} p-3`}>
              <p className="flex items-center gap-1.5 text-sm font-bold text-zinc-900 dark:text-white">
                <span className="h-2 w-2 rounded-full bg-zinc-300 dark:bg-zinc-600" aria-hidden="true" /> {n.name}
              </p>
              <p className="text-xs text-zinc-500 mt-1">{n.need}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

export default SocialHubView;
