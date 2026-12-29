import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { ArrowRight, Search } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { BlogCover } from '../components/blog/BlogCover';
import { BLOG_LIST_COLUMNS, BLOG_TOPICS, blogTopic, foldText, formatBlogDate, type BlogListItem } from '../lib/blogTopics';
import { BrandPageHero, BrandNotice } from '../components/brand/BrandPageHero';

const PAGE_SIZE = 9;

export function BlogPage() {
  const navigate = useNavigate();
  const [posts, setPosts] = useState<BlogListItem[]>([]);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [params, setParams] = useSearchParams();
  const topic = params.get('tema') || '';
  const query = params.get('q') || '';
  const [loading, setLoading] = useState(true);
  const [errorStatus, setErrorStatus] = useState(false);
  const [isBlogActive, setIsBlogActive] = useState<boolean | null>(null);

  useEffect(() => {
    async function loadAllPosts() {
      // Limite de 10s para não deixar o visitante esperando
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
          .select(BLOG_LIST_COLUMNS)
          .eq('status', 'published')
          .order('published_at', { ascending: false })
          .limit(300)
          .abortSignal(controller.signal);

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
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const setFilter = (key: 'tema' | 'q', value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true, preventScrollReset: true });
    setVisible(PAGE_SIZE);
  };

  const topics = useMemo(() => {
    const count = new Map<string, number>();
    posts.forEach((p) => count.set(blogTopic(p).key, (count.get(blogTopic(p).key) || 0) + 1));
    // A IA é o tema central do blog: aparece primeiro.
    return BLOG_TOPICS.filter((t) => count.has(t.key)).sort((a, b) => Number(b.key === 'ia') - Number(a.key === 'ia'));
  }, [posts]);

  const filtered = useMemo(() => {
    const terms = foldText(query).split(/\s+/).filter(Boolean);
    return posts.filter((p) => {
      if (topic && blogTopic(p).key !== topic) return false;
      const text = foldText(`${p.title} ${p.excerpt || ''}`);
      return terms.every((t) => text.includes(t));
    });
  }, [posts, topic, query]);

  // O destaque só aparece na vista completa; com filtros, todos os resultados ficam na grelha.
  const filtering = Boolean(topic || query.trim());
  const featured = filtering ? null : filtered[0];
  const rest = featured ? filtered.slice(1) : filtered;

  return (
    <div className="font-tight bg-white text-[#0A1F44] overflow-hidden">
      <Helmet>
        <title>Blog de inteligência artificial e tecnologia para negócios | UmbuLab</title>
        <meta name="description" content="As notícias de inteligência artificial e tecnologia que importam para o seu negócio, explicadas em português claro e com as fontes." />
        <link rel="canonical" href="https://www.umbulab.com/blog" />
      </Helmet>
      <BrandPageHero
        labels={['(Blog)', 'Brasil ↔ Portugal', <>Inteligência Artificial<br />Tecnologia · Marketing</>, <>(Conteúdos da<br />equipe UmbuLab)</>]}
        title="Ideias que"
        highlight="fazem crescer."
        subtitle="O que acontece em inteligência artificial e tecnologia, e o que isso muda para o seu negócio."
      />

      <section className="px-5 sm:px-7 pt-16 pb-24">
        {isBlogActive === false ? (
          <BrandNotice
            title="Blog temporariamente inativo"
            text="Esta seção está temporariamente indisponível. Volte mais tarde!"
            actionLabel="Voltar ao início"
            onAction={() => navigate('/')}
          />
        ) : errorStatus ? (
          <BrandNotice
            title="Algo deu errado"
            text="Não foi possível carregar os artigos. Verifique a sua conexão com a internet."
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
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 mb-12">
              <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por tema">
                {[{ key: '', label: 'Todos' }, ...topics].map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    aria-pressed={topic === t.key}
                    onClick={() => setFilter('tema', t.key)}
                    className={`px-4 py-2.5 text-[14px] border border-[#002776] transition-colors ${
                      topic === t.key ? 'bg-[#002776] text-white' : 'text-[#002776] hover:bg-[#002776]/10'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 border-b border-[#002776] pb-2 w-full lg:w-72">
                <Search size={16} className="text-[#002776] shrink-0" aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setFilter('q', e.target.value)}
                  placeholder="Pesquisar no blog"
                  aria-label="Pesquisar no blog"
                  className="w-full bg-transparent outline-none text-[16px] text-[#0A1F44] placeholder:text-[#3A4A66]"
                />
              </label>
            </div>

            {featured ? (
              <Link
                to={`/blog/${featured.slug}`}
                className="group grid grid-cols-1 lg:grid-cols-2 gap-8 border-t border-[#002776] pt-6 mb-20"
              >
                <div className="overflow-hidden aspect-[16/10] bg-[#002776]/10">
                  <BlogCover post={featured} eager />
                </div>
                <div className="flex flex-col gap-5">
                  <p className="text-[13px] text-[#007A2E] font-semibold">
                    {blogTopic(featured).label} · {formatBlogDate(featured.published_at)}
                  </p>
                  <h2 className="font-display !font-normal !text-[#002776] text-[clamp(2.2rem,4.2vw,4rem)] leading-[1] tracking-[-0.015em] group-hover:!text-[#007A2E] transition-colors">
                    {featured.title}
                  </h2>
                  {featured.excerpt ? <p className="text-lg leading-relaxed text-[#3A4A66] line-clamp-4">{featured.excerpt}</p> : null}
                  <span className="mt-auto inline-flex items-center gap-2 self-start border-b border-current pb-1 text-[14px] font-semibold text-[#002776]">
                    Ler artigo <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" />
                  </span>
                </div>
              </Link>
            ) : null}

            {filtering ? (
              <p className="mb-5 text-[14px] text-[#3A4A66]" aria-live="polite">
                {filtered.length === 1 ? '1 artigo encontrado' : `${filtered.length} artigos encontrados`}
              </p>
            ) : null}

            {filtering && !filtered.length ? (
              <BrandNotice
                title="Nenhum artigo encontrado"
                text="Tente outra palavra ou veja todos os temas."
                actionLabel="Ver todos os artigos"
                onAction={() => setParams({}, { replace: true })}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-12 border-t border-[#002776] pt-6">
                {rest.slice(0, visible).map((post) => (
                  <Link key={post.id} to={`/blog/${post.slug}`} className="group flex flex-col gap-4">
                    <div className="overflow-hidden aspect-[16/10] bg-[#002776]/10">
                      <BlogCover post={post} />
                    </div>
                    <p className="text-[13px] text-[#007A2E] font-semibold">
                      {blogTopic(post).label} · {formatBlogDate(post.published_at)}
                    </p>
                    <h3 className="font-display !font-normal !text-[#002776] text-3xl leading-tight tracking-normal group-hover:!text-[#007A2E] transition-colors">
                      {post.title}
                    </h3>
                    {post.excerpt ? <p className="text-[15px] leading-relaxed text-[#3A4A66] line-clamp-3">{post.excerpt}</p> : null}
                  </Link>
                ))}
              </div>
            )}

            {rest.length > visible ? (
              <button
                type="button"
                onClick={() => setVisible((v) => v + PAGE_SIZE)}
                className="mt-14 mx-auto flex items-center gap-2 px-6 py-3.5 bg-[#002776] text-white font-semibold text-[15px] hover:bg-[#001E5C] transition-colors"
              >
                Mostrar mais artigos
              </button>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
