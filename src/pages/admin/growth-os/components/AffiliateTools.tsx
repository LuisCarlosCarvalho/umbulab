import React, { useState } from 'react';
import { Copy, Link2, Loader2, MousePointerClick, Plus, Trash2, Wallet } from 'lucide-react';
import type { CommerceProductRecord } from '../../../../types/growthOs';
import { importCommerceProducts, recordAffiliateCommission, updateCommerceProduct } from '../services/growthOsRuntime';
import { showToast } from '../../../../components/ui/Toast';
import { HelpTip } from '../../../../components/ui/HelpTip';

/**
 * Ferramentas de afiliado (affiliate_ecom): registo rápido de um produto, ligação rastreada
 * umbulab.com/r/<código> com contagem de cliques por canal, e registo de comissões reais
 * (entram no fluxo de caixa como receita). Nada é inventado: cliques e comissões só existem
 * quando acontecem de verdade.
 */

// As 25 plataformas e programas de afiliados (Brasil, Portugal e internacional), mais "Outra".
const PLATFORMS = [
  'Hotmart', 'Kiwify', 'Eduzz', 'Monetizze', 'Braip', 'Cakto', 'Perfect Pay',
  'Amazon Associates', 'Shopee Afiliados', 'Mercado Livre', 'Magalu', 'TikTok Shop',
  'Awin', 'Impact', 'CJ Affiliate', 'Rakuten Advertising', 'ClickBank', 'PartnerStack', 'Digistore24',
  'TradeTracker', 'Kwanko', 'Hostinger Afiliados', 'Admitad', 'FlexOffers', 'AliExpress Portals', 'Outra',
];
export const AFFILIATE_CHANNELS = [
  { key: 'instagram', label: 'Instagram' },
  { key: 'facebook', label: 'Facebook' },
  { key: 'whatsapp', label: 'WhatsApp' },
  { key: 'email', label: 'E-mail' },
  { key: 'tiktok', label: 'TikTok' },
  { key: 'youtube', label: 'YouTube' },
];

const input = 'w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-sm';
const label = 'block text-xs font-bold text-zinc-700 dark:text-zinc-300 mb-0.5';

const CHANNEL_SHORT: Record<string, string> = { instagram: 'ig', facebook: 'fb', whatsapp: 'wa', email: 'em', tiktok: 'tt', youtube: 'yt', site: 'si', campanha: 'cp', linkedin: 'li' };
/** Ligação curta pública (umbulab.com/r/<código>/ig). Em testes locais usa o endereço local. */
export const trackedLinkFor = (code: string, channel?: string, linkKey?: string) => {
  const local = typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
  const origin = local ? window.location.origin : 'https://umbulab.com';
  if (linkKey) return `${origin}/r/${code}/${CHANNEL_SHORT[channel || 'site'] || channel}/${linkKey}`;
  return `${origin}/r/${code}${channel ? `/${CHANNEL_SHORT[channel] || channel}` : ''}`;
};

const copy = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    showToast('Ligação copiada.', 'success');
  } catch {
    showToast('Não foi possível copiar. Selecione a ligação e copie à mão.', 'error');
  }
};

const money = (cents: number, cur: string) => `${(cents / 100).toFixed(2)} ${cur}`;

/** Formulário curto para registar um produto de afiliado que o Luis encontrou numa plataforma. */
export const AddAffiliateProductForm: React.FC<{ onAdded: () => void }> = ({ onAdded }) => {
  const empty = { name: '', platform: 'Hotmart', product_url: '', affiliate_link: '', sale_price: '', currency: 'BRL', commission_pct: '', category: '', destination: 'BR', evidence_note: '' };
  const [f, setF] = useState(empty);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const today = new Date().toLocaleDateString('pt-PT');
      const r = await importCommerceProducts(
        [{ ...f, model: 'infoproduct_affiliate', affiliation_status: f.affiliate_link ? 'affiliation_authorized' : 'affiliation_available', evidence_note: f.evidence_note || `Página do produto consultada em ${today}` }],
        `Registo manual — ${f.platform} em ${today}`
      );
      if (r.rejected.length) {
        showToast(r.rejected[0].error.replace(/^Linha 1: /, ''), 'error');
        return;
      }
      showToast(f.affiliate_link ? 'Produto guardado com a sua ligação rastreada.' : 'Produto guardado. Falta colar o seu link de afiliado.', 'success');
      setF({ ...empty, platform: f.platform, currency: f.currency, destination: f.destination });
      onAdded();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/20 p-3 space-y-2" aria-labelledby="add-affiliate-title">
      <h4 id="add-affiliate-title" className="text-sm font-extrabold text-zinc-900 dark:text-white flex items-center gap-1.5"><Plus size={14} /> Adicionar produto de afiliado</h4>
      <p className="text-xs text-zinc-600 dark:text-zinc-400">Encontrou um produto numa plataforma e já se afiliou? Cole aqui os dados. A comissão é calculada e a UmbuLab cria uma ligação rastreada para divulgar.</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div className="sm:col-span-2"><label className={label} htmlFor="af-name">Nome do produto * <HelpTip text="O nome do produto tal como aparece na plataforma. Ex.: Curso de Hambúrguer Artesanal." /></label><input id="af-name" required minLength={3} className={input} value={f.name} onChange={set('name')} /></div>
        <div><label className={label} htmlFor="af-platform">Plataforma * <HelpTip text="Onde se afiliou ao produto (Hotmart, Kiwify, Amazon…). Se não estiver na lista, escolha Outra." /></label>
          <select id="af-platform" className={input} value={f.platform} onChange={set('platform')}>{PLATFORMS.map((p) => <option key={p}>{p}</option>)}</select></div>
        <div><label className={label} htmlFor="af-category">Categoria <HelpTip text="O tema do produto, para organizar e escolher o público. Ex.: Culinária, Finanças, Saúde." /></label><input id="af-category" className={input} placeholder="ex.: Marketing digital, Saúde" value={f.category} onChange={set('category')} /></div>
        <div className="sm:col-span-2"><label className={label} htmlFor="af-url">Página do produto (https) * <HelpTip text="O endereço público onde o produto é vendido. Na Hotmart: o link da Página do Produto (go.hotmart.com/…?dp=1) ou a página do marketplace." /></label><input id="af-url" required type="url" className={input} placeholder="https://..." value={f.product_url} onChange={set('product_url')} /></div>
        <div className="sm:col-span-2"><label className={label} htmlFor="af-link">O seu link de afiliado (https) <HelpTip text="O link que identifica a comissão como sua. Na Hotmart, na página de links do produto: Página de Vendas → Copiar link (go.hotmart.com/…). Não use o Encurtar link: a UmbuLab cria o link curto." /></label><input id="af-link" type="url" className={input} placeholder="Copie da plataforma (ex.: o seu hotlink da Hotmart)" value={f.affiliate_link} onChange={set('affiliate_link')} /></div>
        <div><label className={label} htmlFor="af-price">Preço ao cliente <HelpTip text="O preço que o cliente paga, só o número. Ex.: 197. Serve para calcular a sua comissão por venda." /></label><input id="af-price" inputMode="decimal" className={input} placeholder="ex.: 197" value={f.sale_price} onChange={set('sale_price')} /></div>
        <div><label className={label} htmlFor="af-cur">Moeda <HelpTip text="A moeda do preço: BRL (reais), EUR (euros) ou USD (dólares)." /></label>
          <select id="af-cur" className={input} value={f.currency} onChange={set('currency')}><option>BRL</option><option>EUR</option><option>USD</option></select></div>
        <div><label className={label} htmlFor="af-pct">Comissão (%) <HelpTip text="A percentagem que recebe por venda, indicada na página de afiliação do produto. Ex.: 50." /></label><input id="af-pct" inputMode="decimal" className={input} placeholder="ex.: 50" value={f.commission_pct} onChange={set('commission_pct')} /></div>
        <div><label className={label} htmlFor="af-dest">Público <HelpTip text="O país das pessoas a quem vai divulgar. Muda a língua dos textos (português do Brasil ou de Portugal)." /></label>
          <select id="af-dest" className={input} value={f.destination} onChange={set('destination')}><option value="BR">Brasil</option><option value="PT">Portugal</option></select></div>
      </div>
      <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 rounded-lg bg-umbu-primary px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">
        {saving ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />} Guardar produto
      </button>
    </form>
  );
};

/** Link de afiliado + ligação rastreada por canal + cliques. */
export const AffiliateLinkBox: React.FC<{ product: CommerceProductRecord; onSaved: () => void }> = ({ product, onSaved }) => {
  const s = product.raw_signals;
  const stats = product.click_stats;
  const [link, setLink] = useState(s.affiliate_link || '');
  const [saving, setSaving] = useState(false);
  const changed = link.trim() !== (s.affiliate_link || '');

  const save = async () => {
    setSaving(true);
    try {
      await updateCommerceProduct(product.id, { affiliate_link: link.trim() });
      showToast(link.trim() ? 'Link de afiliado guardado.' : 'Link de afiliado removido.', 'success');
      onSaved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 space-y-2" aria-labelledby={`aff-link-${product.id}`}>
      <h5 id={`aff-link-${product.id}`} className="text-xs font-extrabold text-zinc-900 dark:text-white flex items-center gap-1"><Link2 size={12} /> Link de afiliado <HelpTip text="Cole o seu link de afiliado da plataforma e clique em Guardar. Depois copie as ligações curtas da UmbuLab de cada canal para divulgar: elas contam os cliques." /></h5>
      <div className="flex gap-1.5">
        <input aria-label="O seu link de afiliado" type="url" className="flex-1 min-w-0 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-xs" placeholder="Cole o seu link de afiliado (https)" value={link} onChange={(e) => setLink(e.target.value)} />
        <button type="button" disabled={saving || !changed} onClick={save} className="rounded-lg bg-umbu-primary px-2.5 py-1 text-[11px] font-bold text-white disabled:opacity-50">
          {saving ? <Loader2 size={12} className="animate-spin" /> : 'Guardar'}
        </button>
      </div>
      {s.affiliate_link && s.affiliate_code ? (
        <>
          <p className="text-[11px] text-zinc-600 dark:text-zinc-400">Divulgue estas ligações em vez do link da plataforma: levam o cliente ao seu link de afiliado e contam os cliques de cada canal.</p>
          <ul className="space-y-1">
            {AFFILIATE_CHANNELS.map((c) => {
              const url = trackedLinkFor(s.affiliate_code!, c.key);
              return (
                <li key={c.key} className="flex items-center gap-1.5 text-[11px]">
                  <span className="w-16 shrink-0 font-bold text-zinc-700 dark:text-zinc-300">{c.label}</span>
                  <code className="flex-1 min-w-0 truncate rounded bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5">{url}</code>
                  <span className="w-10 shrink-0 text-right text-zinc-500" title="Cliques neste canal">{stats?.by_channel[c.key] || 0}</span>
                  <button type="button" onClick={() => void copy(url)} aria-label={`Copiar ligação para ${c.label}`} className="rounded border border-zinc-300 dark:border-zinc-700 p-1"><Copy size={11} /></button>
                </li>
              );
            })}
          </ul>
          <p className="text-[11px] font-semibold text-zinc-800 dark:text-zinc-200 flex items-center gap-1">
            <MousePointerClick size={12} /> {stats?.total || 0} {stats?.total === 1 ? "clique" : "cliques"} no total • {stats?.last_7d || 0} nos últimos 7 dias
            {stats?.last_click_at ? ` • último em ${new Date(stats.last_click_at).toLocaleString('pt-PT')}` : ''}
          </p>
          <p className="text-[11px] text-zinc-500">Pré-visualizações automáticas (WhatsApp, Facebook, robôs) não contam como cliques. As vendas confirma-as na plataforma.</p>
        </>
      ) : null}
      {s.affiliate_link ? <ExtraLinksBox product={product} onSaved={onSaved} /> : null}
      {s.affiliate_link ? null : (
        <p className="text-[11px] text-amber-700 dark:text-amber-300">Ainda sem link de afiliado. Afilie-se ao produto na plataforma, copie o seu link e cole-o aqui para receber a ligação rastreada.</p>
      )}
    </section>
  );
};

/** Outros links de divulgação do produto (como na Hotmart: aula grátis, mini curso…), cada um com ligação curta própria. */
const ExtraLinksBox: React.FC<{ product: CommerceProductRecord; onSaved: () => void }> = ({ product, onSaved }) => {
  const s = product.raw_signals;
  const saved = s.affiliate_links || [];
  const byLink = product.click_stats?.by_link || {};
  const [rows, setRows] = useState<Array<{ key?: string; label: string; url: string }>>(saved);
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const [channel, setChannel] = useState('instagram');
  const [saving, setSaving] = useState(false);
  const changed = JSON.stringify(rows.map((r) => [r.label, r.url])) !== JSON.stringify(saved.map((r) => [r.label, r.url]));

  const add = () => {
    if (label.trim().length < 2 || !url.trim().startsWith('https://')) {
      showToast('Escreva o nome do link e cole o link https da plataforma.', 'error');
      return;
    }
    setRows([...rows, { label: label.trim(), url: url.trim() }]);
    setLabel('');
    setUrl('');
  };
  const save = async () => {
    setSaving(true);
    try {
      const p = await updateCommerceProduct(product.id, { affiliate_links: rows });
      setRows(p.raw_signals.affiliate_links || []);
      showToast('Outros links guardados.', 'success');
      onSaved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-2 border-t border-zinc-200 dark:border-zinc-800 pt-2 space-y-1.5">
      <h6 className="text-[11px] font-extrabold text-zinc-900 dark:text-white flex items-center gap-1">
        Outros links de divulgação ({rows.length})
        <HelpTip text="Alguns produtos têm mais links além da Página de Vendas: aula grátis, mini curso, página de captura… Na Hotmart estão em Links de divulgação → Links para afiliados. Copie o nome e o link de cada um (go.hotmart.com/…?ap=…) e adicione-o aqui. Cada um ganha a sua ligação curta umbulab.com e os cliques são contados." />
      </h6>
      {rows.length > 0 && (
        <label className="flex items-center gap-1.5 text-[11px] text-zinc-600 dark:text-zinc-400">
          Ligação curta para
          <select value={channel} onChange={(e) => setChannel(e.target.value)} className="rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-1 py-0.5 text-[11px]">
            {AFFILIATE_CHANNELS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </select>
        </label>
      )}
      <ul className="space-y-1">
        {rows.map((r, i) => {
          const short = r.key && s.affiliate_code ? trackedLinkFor(s.affiliate_code, channel, r.key) : null;
          return (
            <li key={r.key || r.url} className="rounded border border-zinc-200 dark:border-zinc-800 p-1.5 text-[11px] space-y-0.5">
              <div className="flex items-center gap-1.5">
                <span className="flex-1 min-w-0 font-bold text-zinc-800 dark:text-zinc-200 truncate" title={r.url}>{r.label}</span>
                {r.key && <span className="shrink-0 text-zinc-500" title="Cliques neste link">{byLink[r.key] || 0} cliques</span>}
                <button type="button" onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label={`Remover ${r.label}`} className="rounded border border-zinc-300 dark:border-zinc-700 p-1 text-red-600"><Trash2 size={11} /></button>
              </div>
              {short ? (
                <div className="flex items-center gap-1.5">
                  <code className="flex-1 min-w-0 truncate rounded bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5">{short}</code>
                  <button type="button" onClick={() => void copy(short)} aria-label={`Copiar ligação de ${r.label}`} className="rounded border border-zinc-300 dark:border-zinc-700 p-1"><Copy size={11} /></button>
                </div>
              ) : (
                <p className="text-amber-700 dark:text-amber-300">Guarde para receber a ligação curta.</p>
              )}
            </li>
          );
        })}
      </ul>
      <div className="grid grid-cols-1 gap-1">
        <input aria-label="Nome do outro link" className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-xs" placeholder="Nome (ex.: Aula grátis: 6 formas de gerar dinheiro)" value={label} onChange={(e) => setLabel(e.target.value)} />
        <div className="flex gap-1.5">
          <input aria-label="Link do outro link" type="url" className="flex-1 min-w-0 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-xs" placeholder="https://go.hotmart.com/…?ap=…" value={url} onChange={(e) => setUrl(e.target.value)} />
          <button type="button" onClick={add} className="rounded-lg border border-zinc-300 dark:border-zinc-700 px-2 py-1 text-[11px] font-bold flex items-center gap-1"><Plus size={11} /> Adicionar</button>
        </div>
      </div>
      {changed && (
        <button type="button" disabled={saving} onClick={save} className="rounded-lg bg-umbu-primary px-2.5 py-1 text-[11px] font-bold text-white disabled:opacity-50">
          {saving ? <Loader2 size={12} className="animate-spin" /> : 'Guardar outros links'}
        </button>
      )}
    </div>
  );
};

/** Comissões reais: cada registo entra no fluxo de caixa (Controladoria) como receita a receber ou recebida. */
export const CommissionBox: React.FC<{ product: CommerceProductRecord; onSaved: () => void }> = ({ product, onSaved }) => {
  const s = product.raw_signals;
  const list = s.commissions || [];
  const [amount, setAmount] = useState(s.scoring?.economics?.kind === 'commission' && s.scoring.economics.unit_profit ? String(s.scoring.economics.unit_profit) : '');
  const [evidence, setEvidence] = useState('');
  const [status, setStatus] = useState<'pending' | 'settled'>('pending');
  const [saving, setSaving] = useState(false);
  const totals = list.reduce<Record<string, number>>((t, c) => ({ ...t, [c.currency]: (t[c.currency] || 0) + c.amount_cents }), {});

  const save = async () => {
    setSaving(true);
    try {
      await recordAffiliateCommission(product.id, { amount: Number(amount.replace(',', '.')), currency: s.currency, evidence, status });
      showToast('Comissão registada no fluxo de caixa.', 'success');
      setEvidence('');
      onSaved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-lg border border-zinc-200 dark:border-zinc-800 p-3 space-y-2" aria-labelledby={`aff-com-${product.id}`}>
      <h5 id={`aff-com-${product.id}`} className="text-xs font-extrabold text-zinc-900 dark:text-white flex items-center gap-1"><Wallet size={12} /> Comissões recebidas <HelpTip text="Quando a plataforma confirmar uma venda, escreva o valor da comissão, se já recebeu, e o número da venda. Entra no fluxo de caixa da Controladoria." /></h5>
      {list.length > 0 ? (
        <>
          <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
            {list.length} {list.length === 1 ? 'venda' : 'vendas'} • total {Object.entries(totals).map(([cur, c]) => money(c, cur)).join(' + ')}
          </p>
          <ul className="max-h-32 overflow-y-auto space-y-0.5 text-[11px] text-zinc-700 dark:text-zinc-300">
            {list.map((c) => (
              <li key={c.cashflow_entry_id}>
                {new Date(c.recorded_at).toLocaleDateString('pt-PT')} — {money(c.amount_cents, c.currency)} ({c.status === 'settled' ? 'recebida' : 'a receber'}) — {c.evidence}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-[11px] text-zinc-500">Ainda sem vendas. Quando a plataforma confirmar uma venda, registe-a aqui com o número da venda.</p>
      )}
      <div className="grid grid-cols-2 gap-1.5">
        <input aria-label={`Valor da comissão em ${s.currency}`} inputMode="decimal" className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-xs" placeholder={`Valor (${s.currency})`} value={amount} onChange={(e) => setAmount(e.target.value)} />
        <select aria-label="Estado do pagamento" className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-xs" value={status} onChange={(e) => setStatus(e.target.value as 'pending' | 'settled')}>
          <option value="pending">A receber</option>
          <option value="settled">Já recebida</option>
        </select>
        <input aria-label="Evidência da venda" className="col-span-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-xs" placeholder="Nº da venda ou relatório da plataforma (obrigatório)" value={evidence} onChange={(e) => setEvidence(e.target.value)} />
      </div>
      <button type="button" disabled={saving || evidence.trim().length < 6 || !(Number(amount.replace(',', '.')) > 0)} onClick={save} className="inline-flex items-center gap-1 rounded-lg border border-emerald-500 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 disabled:opacity-50">
        {saving ? <Loader2 size={12} className="animate-spin" /> : <Wallet size={12} />} Registar comissão
      </button>
    </section>
  );
};
