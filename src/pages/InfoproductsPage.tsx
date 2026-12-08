import { useState, useEffect } from 'react';
import { ArrowRight, Link as LinkIcon } from 'lucide-react';
import { BrandPageHero, BrandNotice } from '../components/brand/BrandPageHero';
import { supabase, MarketingProduct } from '../lib/supabase';
import { Link, useNavigate } from 'react-router-dom';
import { showToast } from '../components/ui/Toast';
import { LazyImage } from '../components/ui/LazyImage';

// Global SWR Cache for standard data fetching
let globalInfoproductsCache: MarketingProduct[] | null = null;

export function InfoproductsPage() {
  const navigate = useNavigate();
  const [products, setProducts] = useState<MarketingProduct[]>(globalInfoproductsCache || []);
  const [loading, setLoading] = useState(!globalInfoproductsCache);
  const [errorStatus, setErrorStatus] = useState(false);
  const [isSeoGestaoActive, setIsSeoGestaoActive] = useState<boolean | null>(null);

  useEffect(() => {
    let mounted = true;
    const controller = new AbortController();
    
    // Safety fallback: if cache exists, we drop the loading lock immediately
    if (globalInfoproductsCache) {
      setLoading(false);
    }

    const loadProducts = async () => {
      try {
        const { data: settingsData } = await supabase
          .from('configuracoes')
          .select('valor')
          .eq('chave', 'seo_gestao_settings')
          .single();
        
        const active = settingsData?.valor && typeof settingsData.valor === 'object' && 'is_active' in settingsData.valor
          ? !!settingsData.valor.is_active
          : true;
        
        if (mounted) {
          setIsSeoGestaoActive(active);
        }

        if (!active) {
          if (mounted) setLoading(false);
          return;
        }

        const { data, error } = await supabase
          .from('marketing_products')
          .select('*')
          .abortSignal(controller.signal)
          .eq('status', 'active')
          .order('created_at', { ascending: false });

        if (error) throw error;
        
        if (mounted) {
          setProducts(data || []);
          globalInfoproductsCache = data || [];
        }
      } catch (error: any) {
        if (error.name === 'AbortError') return;
        console.error('[Infoproducts] Error loading products:', error);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    loadProducts();

    const timeout = setTimeout(() => {
      if (mounted) {
        setLoading((current) => {
          if (current) {
            console.warn('[Infoproducts] Timeout de 30s atingido.');
            setErrorStatus(true);
            return false;
          }
          return current;
        });
      }
    }, 30000);

    return () => {
      mounted = false;
      controller.abort();
      clearTimeout(timeout);
    };
  }, []);

  const copyToClipboard = (code: string) => {
    const url = `${window.location.origin}/${code}`;
    navigator.clipboard.writeText(url);
    showToast('Link copiado com sucesso!', 'success');
  };

  return (
    <div className="font-tight bg-white text-[#0A1F44] overflow-hidden">
      <BrandPageHero
        labels={['(SEO de Gestão)', 'Brasil ↔ Portugal', <>Soluções<br />prontas</>, <>(SEO e gestão<br />digital)</>]}
        title="SEO que"
        highlight="trabalha por si."
        subtitle="Soluções completas de SEO e gestão digital para impulsionar a sua presença online e os seus resultados."
      />

      <section className="px-5 sm:px-7 pt-16 pb-24">
        <div className="flex items-baseline justify-between gap-6 mb-5 text-[13px]">
          <p>(01) Soluções</p>
          {!loading && !errorStatus && isSeoGestaoActive !== false ? <p className="opacity-70">({products.length})</p> : null}
        </div>

        {isSeoGestaoActive === false ? (
          <BrandNotice
            title="Temporariamente inativo"
            text="O SEO de Gestão está temporariamente indisponível. Volte mais tarde!"
            actionLabel="Voltar ao início"
            onAction={() => navigate('/')}
          />
        ) : errorStatus ? (
          <BrandNotice
            title="Erro de ligação"
            text="Os dados demoraram muito a responder. Pode ser uma falha de rede ou do servidor. Tente novamente daqui a pouco."
            actionLabel="Tentar novamente"
            onAction={() => window.location.reload()}
          />
        ) : loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 border-t border-[#002776] pt-6">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="animate-pulse">
                <div className="aspect-video bg-[#002776]/10" />
                <div className="h-7 bg-[#002776]/10 w-3/4 mt-5" />
                <div className="h-4 bg-[#002776]/10 w-1/2 mt-3" />
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <BrandNotice
            title="Novidades a caminho"
            text="Estamos a preparar novas soluções de SEO e gestão para si. Fique atento!"
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-14 border-t border-[#002776] pt-6">
            {products.map((product) => {
              const cover = product.image_urls && product.image_urls.length > 0 ? product.image_urls[0] : product.image_url;
              return (
                <article key={product.id} className="group flex flex-col gap-4">
                  <div className="relative aspect-video overflow-hidden bg-[#002776]/10">
                    {cover ? (
                      <LazyImage
                        src={cover}
                        alt={product.title}
                        wrapperClassName="w-full h-full"
                        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-[#002776]">
                        <span className="font-display text-6xl text-[#FFDF00]">✺</span>
                      </div>
                    )}
                    <span className="absolute left-0 top-0 bg-[#FFDF00] text-[#002776] text-[12px] font-mono px-3 py-1.5">
                      #{product.public_code}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        copyToClipboard(product.public_code);
                      }}
                      className="absolute right-3 top-3 bg-white/90 text-[#002776] p-2 hover:bg-[#002776] hover:text-white transition-colors"
                      title="Copiar link"
                      aria-label="Copiar link"
                    >
                      <LinkIcon size={16} />
                    </button>
                  </div>
                  <h3 className="font-display !font-normal !text-[#002776] text-3xl leading-tight tracking-normal line-clamp-2">
                    {product.title}
                  </h3>
                  {product.subtitle && (
                    <p className="font-display italic text-xl text-[#009C3B]">{product.subtitle}</p>
                  )}
                  <p className="text-[15px] leading-relaxed text-[#3A4A66] line-clamp-3 flex-grow">{product.description}</p>
                  <Link
                    to={`/${product.public_code}`}
                    className="self-start inline-flex items-center gap-2 px-6 py-3.5 bg-[#002776] text-white font-semibold text-[15px] hover:bg-[#001E5C] transition-colors"
                  >
                    Ver detalhes <ArrowRight size={16} />
                  </Link>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* CTA — amarelo */}
      <section className="bg-[#FFDF00] text-[#002776] px-5 sm:px-7 pt-14 pb-14 flex flex-col gap-10">
        <div className="flex items-baseline justify-between gap-6 text-[13px]">
          <p>(02) Solução personalizada</p>
          <p className="text-right">Estratégia exclusiva</p>
        </div>
        <Link
          to="/contact?service=infoproducts"
          className="font-display text-[clamp(3.2rem,10vw,9rem)] leading-[0.88] tracking-[-0.04em] hover:opacity-80 transition-opacity"
        >
          Falar com
          <br />
          <em>um consultor →</em>
        </Link>
        <p className="border-t border-[#002776] pt-5 text-lg max-w-2xl">
          A nossa equipa de SEO e gestão digital cria uma estratégia exclusiva para o seu negócio.
        </p>
      </section>
    </div>
  );
}
