import React, { useCallback, useEffect, useState } from 'react';
import { ShoppingBag, Upload, Link2, Loader2, Send, BadgeCheck, Plug, Info } from 'lucide-react';
import type { CommerceConnector, CommerceProductRecord, CommerceStage } from '../../../../types/growthOs';
import {
  importCommerceProducts,
  listCommerceProducts,
  parseProductsCsv,
  sendProductToPlanning,
  updateCommerceProduct,
} from '../services/growthOsRuntime';
import { showToast } from '../../../../components/ui/Toast';
import { GenerateCampaignForm } from './GenerateCampaignForm';
import { AddAffiliateProductForm, AffiliateLinkBox, CommissionBox, trackedLinkFor } from './AffiliateTools';

const TEMPLATE_CSV = [
  'name;platform;product_url;model;currency;sale_price;commission_pct;supplier;supplier_cost;shipping_cost;shipping_days;destination;category;affiliation_status;demand_signal;competition_level;rating;evidence_note;affiliate_link',
  'Nome do produto;Hotmart;https://...;infoproduct_affiliate;BRL;197;50;;;;;BR;Marketing digital;affiliation_available;;;4.6;Página do produto consultada em 24/11/2026;https://go.hotmart.com/...',
  'Nome do produto;AliExpress;https://...;dropshipping;EUR;29.9;;Fornecedor X;8.5;2.1;12;PT;Casa;found;;;4.7;Preço e portes vistos na página do fornecedor em 24/11/2026;',
].join('\n');

const STAGE_ORDER: CommerceStage[] = ['found', 'affiliation_available', 'affiliation_authorized', 'ready_for_promotion', 'sale_proven'];
const MODEL_LABEL: Record<string, string> = {
  infoproduct_affiliate: 'Infoproduto / afiliado',
  dropshipping: 'Dropshipping',
  resale: 'Revenda / marketplace',
};

const fmt = (v: number | null | undefined, cur: string) => (v === null || v === undefined ? 'desconhecido' : `${v.toFixed(2)} ${cur}`);

/**
 * Produtos e Comércio Digital: só dados verificáveis. Sem catálogo público acessível sem credenciais,
 * a entrada é a importação de dados reais pelo administrador (com origem obrigatória). Conectores
 * das plataformas ficam em "Aguardando conexão" até haver credenciais autorizadas.
 */
export const CommerceProductsPanel: React.FC = () => {
  const [products, setProducts] = useState<CommerceProductRecord[]>([]);
  const [connectors, setConnectors] = useState<CommerceConnector[]>([]);
  const [stages, setStages] = useState<Record<string, string>>({});
  const [csvText, setCsvText] = useState('');
  const [sourceLabel, setSourceLabel] = useState('');
  const [importing, setImporting] = useState(false);
  const [rejected, setRejected] = useState<Array<{ line: number; error: string }>>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const data = await listCommerceProducts();
      setProducts(data.products);
      setConnectors(data.connectors);
      setStages(data.stages);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleFile = async (file: File) => {
    setCsvText(await file.text());
    if (!sourceLabel) setSourceLabel(`Ficheiro ${file.name}`);
  };

  const handleImport = async () => {
    const rows = csvText.trim().startsWith('[') ? (JSON.parse(csvText) as Array<Record<string, unknown>>) : parseProductsCsv(csvText);
    if (!rows.length) {
      showToast('Nenhuma linha encontrada. Use o modelo CSV (com cabeçalho).', 'error');
      return;
    }
    setImporting(true);
    try {
      const r = await importCommerceProducts(rows, sourceLabel);
      setRejected(r.rejected);
      await refresh();
      showToast(`${r.imported} produtos importados${r.rejected.length ? `, ${r.rejected.length} linhas rejeitadas` : ''}.`, r.rejected.length ? 'info' : 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setImporting(false);
    }
  };

  const selected = products.find((p) => p.id === selectedId) || null;

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      await refresh();
      showToast(ok, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="commerce-title" className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-umbu-cardLight dark:bg-umbu-cardDark p-4 sm:p-5 space-y-4">
      <div className="space-y-2">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 id="commerce-title" className="text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white flex items-center gap-2">
            <ShoppingBag size={18} className="text-umbu-primary dark:text-umbu-secondary" aria-hidden="true" />
            Infoprodutos, Afiliados e Dropshipping
          </h3>
          <span className="rounded-full bg-zinc-200 px-2.5 py-0.5 text-xs font-bold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">Agentes: affiliate_ecom + commercial_analyst</span>
        </div>
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/60 p-3 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
          <p className="font-bold text-zinc-900 dark:text-white mb-1">Como funciona:</p>
          <ol className="list-decimal pl-5 space-y-0.5">
            <li>Afilie-se ao produto na plataforma (Hotmart, Kiwify, Amazon…) e registe-o em "Adicionar produto de afiliado" com o seu link de afiliado. Para muitos produtos, use a importação CSV.</li>
            <li>A UmbuLab cria uma ligação rastreada (umbulab.com/r/…) por canal: divulgue-a nas campanhas, posts e e-mails e veja quantos cliques cada canal traz.</li>
            <li>O sistema calcula a comissão ou a margem (com impostos PT/BR estimados e identificados) e uma pontuação explicada. Dados em falta ficam "desconhecidos" e não pontuam.</li>
            <li>Gere a campanha do produto e, quando a plataforma confirmar uma venda, registe a comissão: entra no fluxo de caixa da Controladoria.</li>
          </ol>
        </div>
      </div>

      <AddAffiliateProductForm onAdded={() => void refresh()} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <details className="space-y-2">
          <summary className="cursor-pointer text-sm font-extrabold text-zinc-900 dark:text-white inline-flex items-center gap-1.5"><Upload size={14} /> Importar vários produtos (CSV ou JSON)</summary>
          <input
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm"
            placeholder='Origem dos dados (obrigatório), ex.: "Marketplace Hotmart consultado em 24/11"'
            value={sourceLabel}
            onChange={(e) => setSourceLabel(e.target.value)}
          />
          <textarea
            rows={6}
            className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-2 font-mono text-[11px]"
            placeholder="Cole aqui o CSV (com cabeçalho) ou JSON…"
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-1.5 text-xs font-bold cursor-pointer">
              <Upload size={13} /> Escolher ficheiro
              <input type="file" accept=".csv,.json,text/csv,application/json" className="sr-only" onChange={(e) => e.target.files?.[0] && void handleFile(e.target.files[0])} />
            </label>
            <a
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-1.5 text-xs font-bold"
              href={`data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE_CSV)}`}
              download="modelo-produtos-umbulab.csv"
            >
              Descarregar modelo CSV
            </a>
            <button type="button" disabled={importing || !csvText.trim()} onClick={handleImport} className="inline-flex items-center gap-1.5 rounded-lg bg-umbu-primary px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">
              {importing ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />} Importar e analisar
            </button>
          </div>
          {rejected.length > 0 && (
            <ul role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200 space-y-0.5">
              {rejected.map((r) => <li key={r.line}>{r.error}</li>)}
            </ul>
          )}
        </details>

        <div className="space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-900 dark:text-white flex items-center gap-1.5"><Plug size={14} /> Conectores das plataformas</h4>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
            {connectors.map((c) => (
              <li key={c.key} className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-2" title={c.requirement}>
                <p className="font-bold text-zinc-900 dark:text-white">{c.label}</p>
                <p className="text-amber-700 dark:text-amber-300 font-semibold">Aguardando conexão</p>
                <p className="text-[11px] text-zinc-600 dark:text-zinc-400">{c.requirement}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {error && <p role="alert" className="text-xs text-red-700 dark:text-red-300">Não foi possível carregar os produtos: {error}</p>}

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
        <div className="xl:col-span-3 space-y-2">
          <h4 className="text-sm font-extrabold text-zinc-900 dark:text-white">Produtos analisados ({products.length})</h4>
          {products.length === 0 && (
            <p className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 p-4 text-sm text-zinc-600 dark:text-zinc-400">
              Ainda não há produtos. Nenhum produto fictício é mostrado aqui: importe dados reais que encontrou nas plataformas.
            </p>
          )}
          <ul className="space-y-2 max-h-[480px] overflow-y-auto pr-1">
            {products.map((p) => {
              const s = p.raw_signals;
              const econ = s.scoring?.economics;
              return (
                <li key={p.id}>
                  <button type="button" onClick={() => setSelectedId(p.id)} aria-pressed={selectedId === p.id}
                    className={`w-full text-left rounded-xl border p-3 ${selectedId === p.id ? 'border-umbu-primary bg-emerald-50/70 dark:bg-emerald-950/30' : 'border-zinc-200 dark:border-zinc-800 bg-white/60 dark:bg-zinc-900/50'}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-zinc-900 dark:text-white truncate">{s.name}</p>
                        <p className="text-xs text-zinc-600 dark:text-zinc-400">{s.platform} • {MODEL_LABEL[s.model]} • {s.category || 'sem categoria'}</p>
                      </div>
                      <span className="shrink-0 rounded-lg bg-zinc-900 px-2 py-1 text-xs font-extrabold text-white dark:bg-white dark:text-zinc-900" title={`Cobertura de dados ${s.scoring?.coverage_pct}%`}>
                        {s.scoring?.score ?? '—'}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                      <span className="rounded-full px-2 py-0.5 bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">{stages[s.stage] || s.stage}</span>
                      <span className="rounded-full px-2 py-0.5 bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">Preço: {fmt(s.sale_price, s.currency)}</span>
                      <span className="rounded-full px-2 py-0.5 bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                        {econ?.kind === 'commission' ? 'Comissão' : 'Lucro/un.'}: {fmt(econ?.unit_profit, s.currency)}{econ?.margin_pct != null ? ` (${econ.margin_pct}%)` : ''}
                      </span>
                      {s.affiliate_code ? (
                        <span className="rounded-full px-2 py-0.5 bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300">{p.click_stats?.total || 0} {p.click_stats?.total === 1 ? "clique" : "cliques"}</span>
                      ) : (
                        <span className="rounded-full px-2 py-0.5 bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">Sem link de afiliado</span>
                      )}
                      {(s.commissions?.length || 0) > 0 && (
                        <span className="rounded-full px-2 py-0.5 bg-emerald-600 text-white">{s.commissions!.length} {s.commissions!.length === 1 ? 'venda' : 'vendas'}</span>
                      )}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="xl:col-span-2" aria-live="polite">
          {!selected ? (
            <div className="rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 p-4 text-sm text-zinc-600 dark:text-zinc-400">
              Selecione um produto para ver a origem, a análise de viabilidade e as próximas ações.
            </div>
          ) : (
            <ProductDetail product={selected} stages={stages} busy={busy}
              onStage={(stage, evidence) => act(() => updateCommerceProduct(selected.id, { stage, sale_evidence: evidence }), 'Estado atualizado.')}
              onPlanning={() => act(() => sendProductToPlanning(selected), 'Encaminhado para planeamento comercial e criativo (veja em Tarefas & Aprovações).')}
              onCampaignGenerated={() => void refresh()}
            />
          )}
        </div>
      </div>
    </section>
  );
};

const ProductDetail: React.FC<{
  product: CommerceProductRecord;
  stages: Record<string, string>;
  busy: boolean;
  onStage: (s: CommerceStage, evidence?: string) => void;
  onPlanning: () => void;
  onCampaignGenerated: () => void;
}> = ({ product, stages, busy, onStage, onPlanning, onCampaignGenerated }) => {
  const s = product.raw_signals;
  const econ = s.scoring?.economics;
  const [evidence, setEvidence] = useState('');
  return (
    <article className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/60 p-4 space-y-3 text-sm">
      <header>
        <h4 className="font-extrabold text-zinc-900 dark:text-white">{s.name}</h4>
        <a href={s.product_url} target="_blank" rel="noreferrer" className="text-xs underline text-sky-700 dark:text-sky-300 inline-flex items-center gap-1"><Link2 size={12} /> {s.product_url}</a>
      </header>
      <p className="text-xs text-zinc-600 dark:text-zinc-400 flex items-start gap-1">
        <Info size={12} className="mt-0.5 shrink-0" />
        Origem: {s.provenance.source_label} — importado em {new Date(s.provenance.imported_at).toLocaleString('pt-PT')} por {s.provenance.imported_by}.{s.evidence_note ? ` Evidência: ${s.evidence_note}` : ''}
      </p>
      <div className="text-xs space-y-1">
        <p><strong>Preço na fonte:</strong> {fmt(s.sale_price, s.currency)} • <strong>{econ?.kind === 'commission' ? 'Comissão por venda' : 'Lucro estimado/unidade'}:</strong> {fmt(econ?.unit_profit, s.currency)} {econ?.margin_pct != null ? `(${econ.margin_pct}%)` : ''} • confiança: {econ?.confidence}</p>
        {s.model !== 'infoproduct_affiliate' && (
          <p><strong>Fornecedor:</strong> {s.supplier || 'desconhecido'} • custo {fmt(s.supplier_cost, s.currency)} • portes {fmt(s.shipping_cost, s.currency)} • entrega {s.shipping_days ?? '?'} dias para {s.destination}</p>
        )}
        <ul className="list-disc pl-5 text-zinc-600 dark:text-zinc-400">{econ?.notes.map((n) => <li key={n}>{n}</li>)}</ul>
      </div>
      <div>
        <p className="text-xs font-bold text-zinc-900 dark:text-white">Pontuação {s.scoring?.score ?? '—'}/100 (dados disponíveis em {s.scoring?.coverage_pct}% do peso)</p>
        <ul className="mt-1 text-xs space-y-0.5">
          {s.scoring?.parts.map((p) => (
            <li key={p.criterion} className={p.value === null ? 'text-zinc-500' : 'text-zinc-700 dark:text-zinc-300'}>
              <strong>{p.label}</strong> (peso {p.weight}): {p.value === null ? 'desconhecido' : `${Math.round(p.value)}/100`} — {p.explanation}
            </li>
          ))}
        </ul>
      </div>
      <div className="space-y-1.5">
        <p className="text-xs font-bold text-zinc-900 dark:text-white">Estado comercial</p>
        <div className="flex flex-wrap gap-1.5">
          {STAGE_ORDER.filter((st) => st !== 'sale_proven').map((st) => (
            <button key={st} type="button" disabled={busy || s.stage === st} onClick={() => onStage(st)}
              className={`rounded-lg px-2 py-1 text-[11px] font-bold border ${s.stage === st ? 'bg-umbu-primary text-white border-umbu-primary' : 'border-zinc-300 dark:border-zinc-700'}`}>
              {stages[st] || st}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5">
          <input className="flex-1 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-xs" placeholder="Evidência de venda (nº encomenda / relatório)" value={evidence} onChange={(e) => setEvidence(e.target.value)} />
          <button type="button" disabled={busy || evidence.trim().length < 6} onClick={() => onStage('sale_proven', evidence)} className="inline-flex items-center gap-1 rounded-lg border border-emerald-500 px-2 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 disabled:opacity-50">
            <BadgeCheck size={12} /> Venda comprovada
          </button>
        </div>
      </div>
      <AffiliateLinkBox key={`${product.id}-${s.affiliate_link || ''}`} product={product} onSaved={onCampaignGenerated} />
      <CommissionBox key={`${product.id}-c`} product={product} onSaved={onCampaignGenerated} />
      <GenerateCampaignForm key={`${product.id}-${s.affiliate_code || ''}`} opportunityId={product.id} kind="product" defaultLandingUrl={s.affiliate_code && s.affiliate_link ? trackedLinkFor(s.affiliate_code, 'campanha') : undefined} existingCodes={s.campaign_codes || []} onGenerated={onCampaignGenerated} />
      <button type="button" disabled={busy || Boolean(s.planning_mission_code)} onClick={onPlanning}
        className="inline-flex items-center gap-1.5 rounded-lg bg-umbu-primary px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">
        {busy ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
        {s.planning_mission_code ? `Em planeamento: ${s.planning_mission_code}` : 'Encaminhar para planeamento comercial e criativo'}
      </button>
    </article>
  );
};

export default CommerceProductsPanel;
