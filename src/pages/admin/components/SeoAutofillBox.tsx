import { useState } from 'react';
import { Loader2, Sparkles, ChevronDown, ChevronUp } from 'lucide-react';
import type { MarketingProduct } from '../../../types';
import { callGrowthOsApi } from '../growth-os/services/growthOsRuntime';
import { HelpTip } from '../../../components/ui/HelpTip';

type AutofillResponse = {
  ok: true;
  preview: Partial<MarketingProduct>;
  generation: 'ai' | 'template';
  ai_cost_cents: number;
  currency: string;
  notes: string[];
};

/**
 * "Preencher com IA" dentro do formulário do SEO de Gestão: lê a página pública do produto e
 * os agentes preenchem os 6 passos. Nada é gravado até o admin clicar em guardar no formulário.
 */
export function SeoAutofillBox({ onFill, startOpen }: { onFill: (data: Partial<MarketingProduct>) => void; startOpen: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const [productUrl, setProductUrl] = useState('');
  const [affiliateLink, setAffiliateLink] = useState('');
  const [destination, setDestination] = useState<'BR' | 'PT'>('BR');
  const [price, setPrice] = useState('');
  const [commission, setCommission] = useState('');
  const [name, setName] = useState('');
  const [needName, setNeedName] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<AutofillResponse | null>(null);

  const run = async () => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const r = await callGrowthOsApi<AutofillResponse>('affiliate_autopilot_run', {
        method: 'POST',
        body: {
          preview_only: true,
          product_url: productUrl.trim(),
          affiliate_link: affiliateLink.trim() || undefined,
          destination,
          sale_price: price.trim() || undefined,
          commission_pct: commission.trim() || undefined,
          name: name.trim() || undefined,
        },
      });
      onFill(r.preview);
      setDone(r);
      setNeedName(false);
    } catch (err) {
      const msg = (err as Error).message || 'Erro ao preencher.';
      if (/nome do produto/i.test(msg)) setNeedName(true);
      setError(msg);
    } finally {
      setBusy(false);
    }
  };

  const canRun = productUrl.trim().startsWith('https://') && (!affiliateLink.trim() || affiliateLink.trim().startsWith('https://')) && !busy && (!needName || name.trim().length >= 3);
  const field = 'w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm';
  const lbl = 'flex items-center gap-1 text-xs font-bold text-gray-700 mb-1';

  return (
    <div className="mb-6 rounded-2xl border border-orange-200 bg-orange-50/70">
      <button type="button" onClick={() => setOpen(!open)} className="w-full flex items-center justify-between px-5 py-3 text-left">
        <span className="flex items-center gap-2 font-bold text-orange-900">
          <Sparkles size={18} /> Preencher com IA a partir do link do produto
        </span>
        {open ? <ChevronUp size={18} className="text-orange-700" /> : <ChevronDown size={18} className="text-orange-700" />}
      </button>
      {open && (
        <div className="px-5 pb-5 space-y-3">
          <p className="text-xs text-orange-900">
            Cole o link do produto e clique em Preencher. Os agentes leem a página pública e preenchem os 6 passos. Reveja cada passo e só depois guarde. Nunca peço utilizador nem senha.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="block">
              <span className={lbl}>
                Link da página do produto *
                <HelpTip text="O endereço público onde o produto é vendido. Na Hotmart, na página de links do produto: Página do Produto → Copiar link (go.hotmart.com/…?dp=1)." />
              </span>
              <input value={productUrl} onChange={(e) => setProductUrl(e.target.value)} placeholder="https://..." className={field} />
            </label>
            <label className="block">
              <span className={lbl}>
                Link de afiliado (se for de afiliado)
                <HelpTip text="Se vende como afiliado: o link da Página de Vendas (go.hotmart.com/… sem ?dp nem ?ap). O botão de compra passa a usar o link curto da UmbuLab e os cliques são contados. Se o produto for seu, deixe vazio." />
              </span>
              <input value={affiliateLink} onChange={(e) => setAffiliateLink(e.target.value)} placeholder="https://go.hotmart.com/..." className={field} />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <label className="block">
              <span className={lbl}>
                País do público
                <HelpTip text="O país das pessoas a quem vai divulgar. Os textos saem em português do Brasil ou de Portugal." />
              </span>
              <select value={destination} onChange={(e) => setDestination(e.target.value as 'BR' | 'PT')} className={field}>
                <option value="BR">Brasil</option>
                <option value="PT">Portugal</option>
              </select>
            </label>
            <label className="block">
              <span className={lbl}>
                Preço
                <HelpTip text="O preço que o cliente paga, só o número (ex.: 197). A Hotmart não mostra o preço na página pública." />
              </span>
              <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="ex.: 197" className={field} />
            </label>
            <label className="block">
              <span className={lbl}>
                Comissão (%)
                <HelpTip text="Só para produtos de afiliado: a percentagem que recebe por venda (ex.: 40)." />
              </span>
              <input value={commission} onChange={(e) => setCommission(e.target.value)} inputMode="decimal" placeholder="ex.: 40" className={field} />
            </label>
          </div>
          {needName && (
            <label className="block">
              <span className={lbl}>
                Nome do produto *
                <HelpTip text="Não consegui ler o nome na página. Escreva-o tal como aparece na plataforma." />
              </span>
              <input value={name} onChange={(e) => setName(e.target.value)} className={field} />
            </label>
          )}
          {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
          {done && (
            <div className="text-sm text-green-800 bg-green-50 border border-green-200 rounded-lg px-3 py-2 space-y-1">
              <p className="font-semibold">
                Formulário preenchido{done.generation === 'ai' ? ` pelos agentes (custo ${(done.ai_cost_cents / 100).toFixed(2)} ${done.currency})` : ' com os dados da página (sem IA, custo zero)'}. Reveja os 6 passos e guarde.
              </p>
              {done.notes.map((n) => (
                <p key={n} className="text-xs text-amber-800">• {n}</p>
              ))}
            </div>
          )}
          <button
            type="button"
            disabled={!canRun}
            onClick={run}
            className="bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-semibold px-4 py-2 rounded-lg flex items-center gap-2 text-sm"
          >
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
            {busy ? 'Os agentes estão a preencher…' : 'Preencher com IA'}
          </button>
        </div>
      )}
    </div>
  );
}
