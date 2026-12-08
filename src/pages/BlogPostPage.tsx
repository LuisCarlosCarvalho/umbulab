import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Share2, ArrowRight } from 'lucide-react';
import DOMPurify from 'dompurify';
import { supabase } from '../lib/supabase';
import { BlogPost } from '../types';
import { BrandNotice } from '../components/brand/BrandPageHero';

// Configuração segura do DOMPurify para preservar HTML legítimo de templates mas barrar XSS
const sanitizeConfig = {
  FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form'],
  FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onmouseout', 'onkeydown', 'onkeyup'],
};

export function BlogPostPage() {
  const navigate = useNavigate();
  const [post, setPost] = useState<BlogPost | null>(null);
  const [loading, setLoading] = useState(true);
  const [isBlogActive, setIsBlogActive] = useState<boolean | null>(null);

  useEffect(() => {
    async function loadPost() {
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
          return;
        }

        // Get slug from URL
        const slug = window.location.pathname.split('/').pop();
        if (!slug) return;

        const { data, error } = await supabase
          .from('blog_posts')
          .select('*')
          .eq('slug', slug)
          .eq('status', 'published')
          .single();

        if (error) throw error;
        setPost(data);
      } catch (error) {
        console.error('Error loading blog post:', error);
      } finally {
        setLoading(false);
      }
    }
    loadPost();
    window.scrollTo(0, 0);
  }, []);

  if (loading) {
    return (
      <div className="-mt-16 pt-32 pb-24 min-h-screen bg-white flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#002776]"></div>
      </div>
    );
  }

  if (isBlogActive === false || !post) {
    return (
      <div className="-mt-16 pt-36 pb-24 min-h-screen bg-white px-5 sm:px-7">
        {isBlogActive === false ? (
          <BrandNotice
            title="Blog temporariamente inativo"
            text="Esta secção está temporariamente indisponível. Volte mais tarde!"
            actionLabel="Voltar ao início"
            onAction={() => navigate('/')}
          />
        ) : (
          <BrandNotice
            title="Artigo não encontrado"
            text="O artigo que procura pode ter sido removido ou o link está incorreto."
            actionLabel="Ver todos os artigos"
            onAction={() => navigate('/blog')}
          />
        )}
      </div>
    );
  }

  // Calculate reading time (rough estimate)
  const wordsPerMinute = 200;
  const noOfWords = post.content.split(/\s/g).length;
  const minutes = Math.ceil(noOfWords / wordsPerMinute);

  return (
    <article className="font-tight bg-white text-[#0A1F44] min-h-screen">
      {/* Cabeçalho azul */}
      <header className="relative -mt-16 bg-[#002776] text-white overflow-hidden px-5 sm:px-7 pt-32 pb-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-40 top-16 w-[460px] h-[460px] rotate-45 border-2 border-[#FFDF00]/55"
          style={{ background: 'linear-gradient(135deg, rgba(0,156,59,0.35), rgba(0,156,59,0) 70%)' }}
        />
        <div className="relative max-w-5xl flex flex-col gap-8">
          <button
            type="button"
            onClick={() => navigate('/blog')}
            className="self-start inline-flex items-center gap-1 text-[13px] text-white/85 hover:text-[#FFDF00] transition-colors group"
          >
            <ChevronLeft size={16} className="group-hover:-translate-x-1 transition-transform" />
            Voltar ao blog
          </button>
          <div className="flex flex-wrap gap-6 text-[13px] text-white/85">
            <span>{new Date(post.published_at).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}</span>
            <span>{minutes} min de leitura</span>
          </div>
          <h1 className="font-display !font-normal !text-white text-[clamp(2.6rem,6.5vw,6rem)] leading-[0.95] tracking-[-0.025em]">
            {post.title}
          </h1>
          <div className="flex items-center justify-between gap-6 border-t border-white/50 pt-5">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 bg-[#FFDF00] text-[#002776] flex items-center justify-center font-display text-xl">U</span>
              <div className="text-[13px]">
                <p className="font-semibold">Equipa UmbuLab</p>
                <p className="text-white/75">Especialistas em estratégia digital</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.share({
                  title: post.title,
                  url: window.location.href
                }).catch(() => {
                  navigator.clipboard.writeText(window.location.href);
                  alert('Link do artigo copiado!');
                });
              }}
              className="inline-flex items-center gap-2 border border-white/60 px-4 py-2 text-[13px] hover:bg-white hover:text-[#002776] transition-colors"
              title="Partilhar"
            >
              <Share2 size={16} /> Partilhar
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-5 sm:px-7 py-16">
        {post.featured_image_url ? (
          <div className="aspect-video w-full overflow-hidden mb-14 bg-[#002776]/10">
            <img src={post.featured_image_url} alt={post.title} className="w-full h-full object-cover" />
          </div>
        ) : null}

        <div
          className="blog-content text-[18px] leading-[1.75] text-[#26364F]"
          dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(post.content.replace(/\n/g, '<br />'), sanitizeConfig) }}
        />

        <footer className="mt-20 border-t border-[#002776] pt-10 flex flex-col sm:flex-row sm:items-end justify-between gap-8">
          <div className="flex flex-col gap-2">
            <h4 className="font-display !font-normal !text-[#002776] text-4xl tracking-normal">Gostou deste artigo?</h4>
            <p className="text-[#3A4A66] max-w-md">Partilhe com quem também quer fazer o negócio crescer.</p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/blog')}
            className="inline-flex items-center gap-2 px-6 py-3.5 bg-[#002776] text-white font-semibold text-[15px] hover:bg-[#001E5C] transition-colors"
          >
            Explorar mais artigos <ArrowRight size={16} />
          </button>
        </footer>
      </div>

      <style>{`
        .blog-content h2 { font-family: 'Instrument Serif', Georgia, serif; font-weight: 400; font-size: 2.6rem; line-height: 1.05; color: #002776; margin-top: 3rem; margin-bottom: 1.25rem; }
        .blog-content h3 { font-family: 'Instrument Serif', Georgia, serif; font-weight: 400; font-size: 2rem; color: #002776; margin-top: 2.5rem; margin-bottom: 1rem; }
        .blog-content p { margin-bottom: 1.5rem; }
        .blog-content a { color: #002776; text-decoration: underline; text-underline-offset: 3px; }
        .blog-content a:hover { color: #009C3B; }
        .blog-content ul { list-style-type: disc; margin-left: 1.5rem; margin-bottom: 1.5rem; }
        .blog-content ol { list-style-type: decimal; margin-left: 1.5rem; margin-bottom: 1.5rem; }
        .blog-content li { margin-bottom: 0.5rem; }
        .blog-content li::marker { color: #009C3B; }
        .blog-content strong { color: #0A1F44; font-weight: 700; }
        .blog-content img { max-width: 100%; height: auto; margin: 2rem 0; }
        .blog-content blockquote { font-family: 'Instrument Serif', Georgia, serif; border-left: 4px solid #009C3B; font-style: italic; font-size: 1.6rem; line-height: 1.3; color: #002776; margin: 3rem 0; background: #FFF8CC; padding: 1.75rem 2rem; }
      `}</style>
    </article>
  );
}
