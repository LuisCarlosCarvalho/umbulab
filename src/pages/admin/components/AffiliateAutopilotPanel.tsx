import { useState } from 'react';
import { Check, Copy, ExternalLink, Loader2, Rocket, Sparkles, X } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { HelpTip } from '../../../components/ui/HelpTip';
import { callGrowthOsApi } from '../growth-os/services/growthOsRuntime';

type AutopilotResult = {
  ok: true;
  generation: 'ai' | 'template';
  ai_cost_cents: number;
  currency: string;
  notes: string[];
  mission_code: string | null;
  product: { id: string; name: string; platform: string; affiliate_code: string; tracked_links: Record<string, string> };
  page: { id: string; public_code: string; status: string; url: string; title: string; image_url: string | null };
  social_posts: Array<{ channel: string; text: string; link: string; text_with_link: string }>;
  source: { title: string | null; price: number | null; currency: string | null; image_url: string | null; readable: boolean };
};

const CHANNEL_LABEL: Record<string, string> = { instagram: 'Instagram', facebook: 'Facebook', whatsapp: 'WhatsApp' };

/**
 * Piloto de afiliados no SEO de Gestão: o Luis cola o link da página do produto e o seu link de afiliado.
 * Os agentes leem a página pública e criam o produto, a página de venda e os posts. Nunca pede senhas.
 */
/** "Nome | link" por linha → outros links do produto. Linhas sem link https são ignoradas. */
function parseExtraLinks(text: string): Array<{ label: string; url: string }> {
  return text
    .split(/\r?\n/)
    .map((line) => {
      const m = line.match(/^(.*?)[|\t]\s*(https:\/\/\S+)\s*$/) || line.match(/^(.*?)\s+(https:\/\/\S+)\s*$/);
      return m ? { label: m[1].replace(/[|:\s-]+$/, '').trim(), url: m[2] } : null;
    })
    .filter((x): x is { label: string; url: string } => Boolean(x && x.label.length >= 2));
}

export function AffiliateAutopilotPanel({ onCreated }: { onCreated: () => void }) {
  const [open, setOpen] = useState(false);
  const [productUrl, setProductUrl] = useState('');
  const [affiliateLink, setAffiliateLink] = useState('');
  const [extraLinks, setExtraLinks] = useState('');
  const [destination, setDestination] = useState<'BR' | 'PT'>('BR');
  const [commission, setCommission] = useState('');
  const [price, setPrice] = useState('');
  const [name, setName] = useState('');
  const [needName, setNeedName] = useState(false);
  const [publishMode, setPublishMode] = useState<'review' | 'auto'>('review');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AutopilotResult | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);

  const run = async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const r = await callGrowthOsApi<AutopilotResult>('affiliate_autopilot_run', {
        method: 'POST',
        body: {
          product_url: productUrl.trim(),
          affiliate_link: affiliateLink.trim(),
          extra_links: parseExtraLinks(extraLinks),
          destination,
          commission_pct: commission.trim() || undefined,
          sale_price: price.trim() || undefined,
          name: name.trim() || undefined,
          publish_mode: publishMode,
        },
      });
      setResult(r);
      setNeedName(false);
      onCreated();
    } catch (err) {
      const msg = (err as Error).message || 'Erro ao criar a página.';
      if (/nome do produto/i.test(msg)) setNeedName(true);
      setError(msg);
    } finally {
      setBusy(false);
    }
  };

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      setError('Não foi possível copiar. Selecione o texto e copie à mão.');
    }
  };

  const publishNow = async () => {
    if (!result) return;
    setPublishing(true);
    const { error: e } = await supabase.from('marketing_products').update({ status: 'active', updated_at: new Date().toISOString() }).eq('id', result.page.id);
    setPublishing(false);
    if (e) {
      setError(`Não foi possível publicar: ${e.message}`);
      return;
    }
    setResult({ ...result, page: { ...result.page, status: 'active' } });
    onCreated();
  };

  const reset = () => {
    setResult(null);
    setProductUrl('');
    setAffiliateLink('');
    setExtraLinks('');
    setCommission('');
    setPrice('');
    setName('');
    setNeedName(false);
    setError(null);
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full mb-6 border-2 border-dashed border-orange-300 bg-orange-50 hover:bg-orange-100 text-orange-800 rounded-xl p-4 flex items-center gap-3 text-left transition-colors"
      >
        <Sparkles className="shrink-0" size={22} />
        <span>
          <span className="block font-bold">Criar página a partir de um link de afiliado</span>
          <span className="block text-sm text-orange-700">Cole o link do produto (Hotmart, Kiwify…) e o seu link de afiliado. Os agentes preenchem tudo.</span>
        </span>
      </button>
    );
  }

  const canRun = productUrl.trim().startsWith('https://') && affiliateLink.trim().startsWith('https://') && !busy && (!needName || name.trim().length >= 3);

  return (
    <div className="mb-6 border border-orange-200 bg-white rounded-xl shadow-sm">
      <div className="flex items-center justify-between px-5 py-3 border-b border-orange-100 bg-orange-50 rounded-t-xl">
        <h3 className="font-bold text-orange-900 flex items-center gap-2">
          <Sparkles size={18} /> Piloto de afiliados
        </h3>
        <button type="button" onClick={() => setOpen(false)} className="text-orange-700 hover:text-orange-900" aria-label="Fechar">
          <X size={18} />
        </button>
      </div>

      {!result && (
        <div className="p-5 space-y-4">
          <label className="block">
            <span className="block text-sm font-semibold text-gray-800">1. Link da página do produto <HelpTip text="Na Hotmart, na página de links do produto: Página do Produto → Copiar link (go.hotmart.com/…?dp=1). Também serve o endereço da página do produto no marketplace. Os agentes leem daqui o nome, a descrição e a imagem." /></span>
            <span className="block text-xs text-gray-500 mb-1">A página pública de venda (ex.: a página do produto na Hotmart).</span>
            <input value={productUrl} onChange={(e) => setProductUrl(e.target.value)} placeholder="https://hotmart.com/pt-br/marketplace/produtos/..." className="w-full border rounded-lg px-3 py-2 text-sm" />
          </label>
          <label className="block">
            <span className="block text-sm font-semibold text-gray-800">2. O seu link de afiliado <HelpTip text="Na Hotmart, na página de links do produto: Página de Vendas → Copiar link (go.hotmart.com/… sem ?dp nem ?ap). É o link que dá a comissão a si. Não use o Encurtar link: a UmbuLab cria o link curto umbulab.com/r/…" /></span>
            <span className="block text-xs text-gray-500 mb-1">Copiado da plataforma depois de se afiliar (ex.: https://go.hotmart.com/...).</span>
            <input value={affiliateLink} onChange={(e) => setAffiliateLink(e.target.value)} placeholder="https://go.hotmart.com/..." className="w-full border rounded-lg px-3 py-2 text-sm" />
          </label>
          <label className="block">
            <span className="block text-sm font-semibold text-gray-800">Outros links do produto (opcional) <HelpTip text="Se o produto tiver mais links de divulgação (aula grátis, mini curso…), na Hotmart em Links de divulgação → Links para afiliados, cole um por linha no formato: Nome | link. Ex.: Aula grátis: 6 formas de gerar dinheiro | https://go.hotmart.com/…?ap=55e6. Cada um ganha a sua ligação curta umbulab.com." /></span>
            <textarea value={extraLinks} onChange={(e) => setExtraLinks(e.target.value)} rows={3} placeholder={'Aula grátis: 6 formas de gerar dinheiro | https://go.hotmart.com/...?ap=55e6\nMini curso em 5 aulas | https://go.hotmart.com/...?ap=86e9'} className="w-full border rounded-lg px-3 py-2 text-xs font-mono" />
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="block">
              <span className="block text-sm font-semibold text-gray-800">País do público <HelpTip text="O país das pessoas a quem vai divulgar. Os textos saem em português do Brasil ou de Portugal." /></span>
              <select value={destination} onChange={(e) => setDestination(e.target.value as 'BR' | 'PT')} className="w-full border rounded-lg px-3 py-2 text-sm">
                <option value="BR">Brasil</option>
                <option value="PT">Portugal</option>
              </select>
            </label>
            <label className="block">
              <span className="block text-sm font-semibold text-gray-800">Preço (opcional) <HelpTip text="O preço que o cliente paga, só o número (ex.: 197). A Hotmart não mostra o preço na página pública, por isso escreva-o aqui para calcular a comissão." /></span>
              <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="ex.: 197" className="w-full border rounded-lg px-3 py-2 text-sm" />
            </label>
            <label className="block">
              <span className="block text-sm font-semibold text-gray-800">Comissão (%) <HelpTip text="A percentagem que recebe por venda, indicada na página de afiliação do produto (ex.: 40)." /></span>
              <input value={commission} onChange={(e) => setCommission(e.target.value)} inputMode="decimal" placeholder="ex.: 50" className="w-full border rounded-lg px-3 py-2 text-sm" />
            </label>
            <label className="block">
              <span className="block text-sm font-semibold text-gray-800">Depois de criar <HelpTip text="Guardar para eu rever: a página fica em rascunho até clicar em Publicar agora. Publicar logo: fica visível no site assim que é criada." /></span>
              <select value={publishMode} onChange={(e) => setPublishMode(e.target.value as 'review' | 'auto')} className="w-full border rounded-lg px-3 py-2 text-sm">
                <option value="review">Guardar para eu rever</option>
                <option value="auto">Publicar logo</option>
              </select>
            </label>
          </div>
          {needName && (
            <label className="block">
              <span className="block text-sm font-semibold text-gray-800">Nome do produto <HelpTip text="Escreva o nome tal como aparece na plataforma. Só é pedido quando a página do produto não deixa ler o nome." /></span>
              <span className="block text-xs text-gray-500 mb-1">Não consegui ler o nome nessa página. Escreva-o aqui.</span>
              <input value={name} onChange={(e) => setName(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm" />
            </label>
          )}
          <p className="text-xs text-gray-500">
            Não peço utilizador nem senha da plataforma. Leio só a página pública do produto. A página leva sempre o aviso de link de afiliado. Custo de IA: alguns cêntimos, registado no orçamento.
          </p>
          {error && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
          <button
            type="button"
            disabled={!canRun}
            onClick={run}
            className="bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-semibold px-4 py-2 rounded-lg flex items-center gap-2"
          >
            {busy ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={18} />}
            {busy ? 'Os agentes estão a criar a página…' : 'Criar página automaticamente'}
          </button>
        </div>
      )}

      {result && (
        <div className="p-5 space-y-4">
          <div className="flex gap-4 items-start">
            {result.page.image_url && <img src={result.page.image_url} alt="" className="w-24 h-24 object-cover rounded-lg border" />}
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-wide text-gray-500">{result.product.platform}</p>
              <p className="font-bold text-gray-900">{result.page.title}</p>
              <p className="text-sm text-gray-600 font-mono break-all">/{result.page.public_code}</p>
              <p className={`inline-block mt-1 text-xs font-semibold px-2 py-0.5 rounded ${result.page.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}`}>
                {result.page.status === 'active' ? 'Publicada' : 'Rascunho para rever'}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {result.generation === 'ai' ? `Texto escrito pelos agentes (custo ${(result.ai_cost_cents / 100).toFixed(2)} ${result.currency}).` : 'Página básica sem IA (custo zero).'}
                {result.source.price != null ? ` Preço lido na página: ${result.source.price} ${result.source.currency || ''}.` : ''}
              </p>
            </div>
          </div>
          {result.notes.length > 0 && (
            <ul className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 list-disc list-inside">
              {result.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            {result.page.status === 'active' && (
              <a href={`/${result.page.public_code}`} target="_blank" rel="noreferrer" className="border px-3 py-2 rounded-lg text-sm flex items-center gap-1 hover:bg-gray-50">
                <ExternalLink size={16} /> Ver a página
              </a>
            )}
            {result.page.status !== 'active' && (
              <button type="button" onClick={publishNow} disabled={publishing} className="bg-green-600 hover:bg-green-700 text-white px-3 py-2 rounded-lg text-sm flex items-center gap-1 disabled:opacity-50">
                {publishing ? <Loader2 size={16} className="animate-spin" /> : <Rocket size={16} />} Publicar agora
              </button>
            )}
            <button type="button" onClick={reset} className="border px-3 py-2 rounded-lg text-sm hover:bg-gray-50">
              Criar outra
            </button>
          </div>
          {result.page.status !== 'active' && <p className="text-xs text-gray-500">O rascunho ainda não está visível no site. Reveja-o no botão de editar da lista abaixo e depois clique em Publicar agora.</p>}

          {result.social_posts.length > 0 && (
            <div>
              <p className="text-sm font-semibold text-gray-800 mb-2">Posts prontos (cada um com a sua ligação rastreada) <HelpTip text="Clique em Copiar e cole na rede indicada. Cada post tem a ligação curta do seu canal, para saber de onde vêm os cliques." /></p>
              <div className="space-y-2">
                {result.social_posts.map((p, i) => (
                  <div key={`${p.channel}-${i}`} className="border rounded-lg p-3 bg-gray-50">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-bold text-gray-700">{CHANNEL_LABEL[p.channel] || p.channel}</span>
                      <button type="button" onClick={() => copy(`p${i}`, p.text_with_link)} className="text-xs flex items-center gap-1 text-blue-700 hover:underline">
                        {copied === `p${i}` ? <Check size={14} /> : <Copy size={14} />} {copied === `p${i}` ? 'Copiado' : 'Copiar'}
                      </button>
                    </div>
                    <p className="text-sm text-gray-800 whitespace-pre-line">{p.text_with_link}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
          <p className="text-xs text-gray-500">
            O produto também ficou em Growth OS → Oportunidades, com os cliques por canal e o registo de comissões.{result.mission_code ? ` Missão ${result.mission_code}.` : ''}
          </p>
        </div>
      )}
    </div>
  );
}
