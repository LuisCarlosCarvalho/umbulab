
import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { supabase, MarketingProduct } from '../lib/supabase';
import { ExternalLink, ArrowLeft, ShoppingCart, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { ProductVideo } from '../components/ProductVideo';
import { ProductGallery } from '../components/ProductGallery';

export function ProductDetailsPage() {
  const { public_code } = useParams();
  const [product, setProduct] = useState<MarketingProduct | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [isSeoGestaoActive, setIsSeoGestaoActive] = useState<boolean | null>(null);

  useEffect(() => {
    async function loadProduct() {
      if (!public_code) return;

      try {
        const { data: settingsData } = await supabase
          .from('configuracoes')
          .select('valor')
          .eq('chave', 'seo_gestao_settings')
          .single();
        
        const active = settingsData?.valor && typeof settingsData.valor === 'object' && 'is_active' in settingsData.valor
          ? !!settingsData.valor.is_active
          : true;
        
        setIsSeoGestaoActive(active);

        if (!active) {
          setLoading(false);
          return;
        }

        const { data, error } = await supabase
          .from('marketing_products')
          .select('*')
          .eq('public_code', public_code)
          .eq('status', 'active')
          .maybeSingle();

        if (error) throw error;
        
        if (!data) {
          setError(true);
        } else {
          setProduct(data);
        }
      } catch (err) {
        console.error('Error loading product:', err);
        setError(true);
      } finally {
        setLoading(false);
      }
    }

    loadProduct();
  }, [public_code]);

  if (isSeoGestaoActive === false) {
    return (
      <div className="pt-32 pb-24 min-h-screen bg-transparent flex flex-col justify-center items-center text-center px-4 dot-pattern">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,_rgba(46,125,50,0.1),_transparent_50%)] pointer-events-none" />
        <div className="max-w-md bg-white dark:bg-[#121212] p-10 rounded-3xl border border-black/5 dark:border-white/5 relative z-10 shadow-2xl animate-in fade-in slide-in-from-bottom-4 duration-700">
          <AlertTriangle className="mx-auto text-amber-500 mb-6" size={56} />
          <h3 className="text-2xl font-bold text-zinc-900 dark:text-white mb-2">SEO de Gestão Temporariamente Inativo</h3>
          <p className="text-zinc-600 dark:text-neutral-400 mb-8">Esta funcionalidade está temporariamente indisponível. Volte mais tarde!</p>
          <Link 
            to="/"
            className="btn btn-primary w-full justify-center"
          >
            Voltar para o Início
          </Link>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="flex-grow flex items-center justify-center px-4">
        <div className="text-center max-w-md mx-auto">
          <ShoppingCart size={64} className="mx-auto text-gray-400 mb-6" />
          <h1 className="text-3xl font-bold text-gray-900 mb-4">Produto não encontrado</h1>
          <p className="text-gray-600 mb-8">
            O produto que você está procurando não está disponível ou o link está incorreto.
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 bg-blue-600 text-zinc-900 dark:text-white px-6 py-3 rounded-lg font-semibold hover:bg-blue-700 transition"
          >
            <ArrowLeft size={20} />
            Voltar ao Início
          </Link>
        </div>
      </div>
    );
  }

  const benefits = (product.copy_metadata?.benefits || []).filter(Boolean).slice(0, 8);
  const faq = (product.copy_metadata?.faq || []).filter((q) => q?.question && q?.answer).slice(0, 8);
  const affiliate = product.technical_attributes?.affiliate as { platform?: string; disclosure?: boolean } | undefined;
  // Ficha técnica: só os campos simples e úteis ao visitante (sem dados internos).
  const specs = Object.entries(product.technical_attributes || {}).filter(
    ([k, v]) => !['affiliate', 'ean', 'model', 'preco_na_fonte'].includes(k) && v != null && v !== '' && typeof v !== 'object',
  );
  const cleanTitle = product.title.replace(/\s*[|–-]\s*UmbuLab\s*$/i, '');

  return (
    <main className="flex-grow pt-24 pb-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        <Link
          to="/infoproducts"
          className="inline-flex items-center gap-2 text-gray-600 hover:text-blue-600 mb-8 transition-colors"
        >
          <ArrowLeft size={20} />
          Voltar para SEO de Gestão
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
          {/* Image Section: no telemóvel fica depois do título, para o título aparecer logo */}
          <div className="order-2 w-full space-y-6 lg:order-1 lg:sticky lg:top-24">
            {(product.video_urls || []).slice(0, 1).map((v) => (
              <ProductVideo key={v} url={v} title={product.title} />
            ))}
            <ProductGallery 
              images={product.image_urls && product.image_urls.length > 0 
                ? product.image_urls 
                : product.image_url 
                  ? [product.image_url] 
                  : []
              } 
              title={product.title} 
            />
            {(product.video_urls || []).slice(1).map((v) => (
              <ProductVideo key={v} url={v} title={product.title} />
            ))}
          </div>

          {/* Content Section */}
          <div className="order-1 space-y-8 lg:order-2">
            <div>
              <span className="inline-block px-4 py-1.5 bg-blue-100 text-blue-800 font-semibold rounded-full text-sm mb-4">
                {product.subtitle || 'Oferta Especial'}
              </span>
              <h1 className="text-3xl sm:text-5xl font-bold text-gray-900 dark:text-white leading-tight mb-6">
                {cleanTitle}
              </h1>
              <div className="prose prose-lg text-gray-600 dark:text-gray-300 max-w-none">
                <p className="whitespace-pre-wrap">{product.description}</p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-4 pt-4 border-t border-gray-100">
              {product.cta_url && (
                <a
                  href={product.cta_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 bg-blue-600 text-white text-center px-8 py-4 rounded-xl font-bold text-lg hover:bg-blue-700 transition-all shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 flex items-center justify-center gap-2"
                >
                  {product.cta_label || 'Comprar Agora'}
                  <ExternalLink size={20} />
                </a>
              )}
            </div>
            
            {benefits.length > 0 && (
              <div>
                <h2 className="mb-3 text-lg font-bold text-gray-900 dark:text-white">O que inclui</h2>
                <ul className="space-y-2">
                  {benefits.map((b) => (
                    <li key={b} className="flex items-start gap-2 text-gray-700 dark:text-gray-300">
                      <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-600" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {specs.length > 0 && (
              <div>
                <h2 className="mb-3 text-lg font-bold text-gray-900 dark:text-white">Ficha técnica</h2>
                <dl className="divide-y divide-gray-100 rounded-xl border border-gray-100 dark:divide-zinc-800 dark:border-zinc-800">
                  {specs.map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-4 px-4 py-2.5 text-sm">
                      <dt className="font-medium text-gray-500 dark:text-gray-400">{k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())}</dt>
                      <dd className="text-right text-gray-900 dark:text-gray-100">{String(v)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}

            {faq.length > 0 && (
              <div>
                <h2 className="mb-3 text-lg font-bold text-gray-900 dark:text-white">Perguntas frequentes</h2>
                <div className="space-y-2">
                  {faq.map((q) => (
                    <details key={q.question} className="group rounded-xl border border-gray-100 px-4 py-3 dark:border-zinc-800">
                      <summary className="cursor-pointer list-none font-semibold text-gray-900 dark:text-white">{q.question}</summary>
                      <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">{q.answer}</p>
                    </details>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-gray-50 rounded-xl p-6 border border-gray-100 dark:bg-zinc-900 dark:border-zinc-800">
              <p className="text-sm text-gray-500 dark:text-gray-400 text-center">
                {affiliate
                  ? `Compra, pagamento e acesso feitos na ${affiliate.platform || 'plataforma do produtor'}.${
                      // O aviso de afiliado já vem no texto da página: não o repetir aqui.
                      /link de afiliado/i.test(product.description || '') ? '' : ' Este é um link de afiliado: se comprar por ele, a UmbuLab pode receber uma comissão, sem custo extra.'
                    }`
                  : 'Pagamento seguro • Acesso imediato'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
