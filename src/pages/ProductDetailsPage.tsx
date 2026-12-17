
import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { supabase, MarketingProduct } from '../lib/supabase';
import { ExternalLink, ArrowLeft, ShoppingCart, AlertTriangle } from 'lucide-react';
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
          {/* Image Section */}
          <div className="w-full space-y-6">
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
          <div className="space-y-8">
            <div>
              <span className="inline-block px-4 py-1.5 bg-blue-100 text-blue-800 font-semibold rounded-full text-sm mb-4">
                {product.subtitle || 'Oferta Especial'}
              </span>
              <h1 className="text-4xl sm:text-5xl font-bold text-gray-900 leading-tight mb-6">
                {product.title}
              </h1>
              <div className="prose prose-lg text-gray-600 max-w-none">
                <p className="whitespace-pre-wrap">{product.description}</p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-4 pt-4 border-t border-gray-100">
              {product.cta_url && (
                <a
                  href={product.cta_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 bg-blue-600 text-zinc-900 dark:text-white text-center px-8 py-4 rounded-xl font-bold text-lg hover:bg-blue-700 transition-all shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 flex items-center justify-center gap-2"
                >
                  {product.cta_label || 'Comprar Agora'}
                  <ExternalLink size={20} />
                </a>
              )}
            </div>
            
            <div className="bg-gray-50 rounded-xl p-6 border border-gray-100">
              <p className="text-sm text-gray-500 text-center">
                Pagamento seguro • Acesso imediato • Suporte dedicado
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
