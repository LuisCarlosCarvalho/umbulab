import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { BlogPost } from '../types';
import { BrandPageHero, BrandNotice } from '../components/brand/BrandPageHero';

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' });

export function BlogPage() {
  const navigate = useNavigate();
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorStatus, setErrorStatus] = useState(false);
  const [isBlogActive, setIsBlogActive] = useState<boolean | null>(null);

  useEffect(() => {
    async function loadAllPosts() {
      // Timeout de 10s para não deixar o visitante à espera
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);

      try {
        const { data: settingsData } = await supabase
          .from('configuracoes')
          .select('valor')
          .eq('chave', 'blog_settings')
          .single();

        const active = settingsData?.valor && typeof settingsData.valor === 'object' && 'is_active' in settingsData.valor
          ? !!settingsData.valor.is_active
          : true;

        setIsBlogActive(active);

        if (!active) {
          setLoading(false);
          clearTimeout(timeoutId);
          return;
        }

        const { data, error } = await supabase
          .from('blog_posts')
          .select('*')
          .eq('status', 'published')
          .order('published_at', { ascending: false });

        if (error) throw error;

        setPosts(data || []);
      } catch (error) {
        console.error('[Blog] Erro ao carregar posts:', error);
        setErrorStatus(true);
      } finally {
        clearTimeout(timeoutId);
        setLoading(false);
      }
    }

    loadAllPosts();
    window.scrollTo(0, 0);
  }, []);

  const [featured, ...rest] = posts;

  return (
    <div className="font-tight bg-white text-[#0A1F44] overflow-hidden">
      <BrandPageHero
        labels={['(Blog)', 'Brasil ↔ Portugal', <>Tecnologia · Design<br />Performance</>, <>(Conteúdos da<br />equipa UmbuLab)</>]}
        title="Ideias que"
        highlight="fazem crescer."
        subtitle="Conteúdos sobre tecnologia, design e performance digital."
      />

      <section className="px-5 sm:px-7 pt-16 pb-24">
        {isBlogActive === false ? (
          <BrandNotice
            title="Blog temporariamente inativo"
            text="Esta secção está temporariamente indisponível. Volte mais tarde!"
            actionLabel="Voltar ao início"
            onAction={() => navigate('/')}
          />
        ) : errorStatus ? (
          <BrandNotice
            title="Algo correu mal"
            text="Não conseguimos ligar ao servidor. Verifique a sua ligação à internet."
            actionLabel="Tentar novamente"
            onAction={() => window.location.reload()}
          />
        ) : loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="animate-pulse">
                <div className="aspect-[16/10] bg-[#002776]/10" />
                <div className="h-6 bg-[#002776]/10 w-3/4 mt-5" />
                <div className="h-4 bg-[#002776]/10 w-1/2 mt-3" />
              </div>
            ))}
          </div>
        ) : posts.length === 0 ? (
          <BrandNotice title="Ainda sem artigos" text="Nenhum artigo disponível no momento." />
        ) : (
          <>
            {/* Destaque */}
            <div className="flex items-baseline justify-between gap-6 mb-5 text-[13px]">
              <p>(01) Mais recente</p>
              <p className="opacity-70">({posts.length} artigos)</p>
            </div>
            <button
              type="button"
              onClick={() => navigate(`/blog/${featured.slug}`)}
              className="group w-full text-left grid grid-cols-1 lg:grid-cols-2 gap-8 border-t border-[#002776] pt-6 mb-24"
            >
              <div className="overflow-hidden aspect-[16/10] bg-[#002776]/10">
                {featured.featured_image_url ? (
                  <img
                    src={featured.featured_image_url}
                    alt={featured.title}
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                ) : null}
              </div>
              <div className="flex flex-col gap-5">
                <p className="text-[13px] text-[#009C3B] font-semibold">{formatDate(featured.published_at)}</p>
                <h2 className="font-display !font-normal !text-[#002776] text-[clamp(2.4rem,4.6vw,4.4rem)] leading-[0.98] tracking-[-0.015em] group-hover:!text-[#009C3B] transition-colors">
                  {featured.title}
                </h2>
                {featured.excerpt ? (
                  <p className="text-lg leading-relaxed text-[#3A4A66] line-clamp-4">{featured.excerpt}</p>
                ) : null}
                <span className="mt-auto inline-flex items-center gap-2 self-start border-b border-current pb-1 text-[14px] font-semibold text-[#002776]">
                  Ler artigo <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" />
                </span>
              </div>
            </button>

            {rest.length > 0 && (
              <>
                <div className="flex items-baseline justify-between gap-6 mb-5 text-[13px]">
                  <p>(02) Todos os artigos</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-12 border-t border-[#002776] pt-6">
                  {rest.map((post) => (
                    <button
                      key={post.id}
                      type="button"
                      onClick={() => navigate(`/blog/${post.slug}`)}
                      className="group text-left flex flex-col gap-4"
                    >
                      <div className="overflow-hidden aspect-[16/10] bg-[#002776]/10">
                        {post.featured_image_url ? (
                          <img
                            src={post.featured_image_url}
                            alt={post.title}
                            loading="lazy"
                            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                          />
                        ) : null}
                      </div>
                      <p className="text-[13px] text-[#009C3B] font-semibold">{formatDate(post.published_at)}</p>
                      <h3 className="font-display !font-normal !text-[#002776] text-3xl leading-tight tracking-normal group-hover:!text-[#009C3B] transition-colors">
                        {post.title}
                      </h3>
                      {post.excerpt ? (
                        <p className="text-[15px] leading-relaxed text-[#3A4A66] line-clamp-3">{post.excerpt}</p>
                      ) : null}
                      <span className="inline-flex items-center gap-1 text-[13px] text-[#002776]">
                        Ler artigo <ArrowRight size={13} className="transition-transform group-hover:translate-x-1" />
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}
