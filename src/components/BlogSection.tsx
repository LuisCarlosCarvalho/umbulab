import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { BlogPost } from '../types';
import { ArrowRight } from 'lucide-react';

export function BlogSection() {
  const navigate = useNavigate();
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [isBlogActive, setIsBlogActive] = useState(true);

  useEffect(() => {
    async function loadLatestPosts() {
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

        if (active) {
          const { data } = await supabase
            .from('blog_posts')
            .select('*')
            .eq('status', 'published')
            .order('published_at', { ascending: false })
            .limit(3);
          
          setPosts(data || []);
        }
      } catch (error) {
        console.error('Error loading blog posts:', error);
      } finally {
        setLoading(false);
      }
    }
    loadLatestPosts();
  }, []);

  if (loading) {
    return (
      <section className="font-tight bg-white px-5 sm:px-7 py-24">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="animate-pulse">
              <div className="aspect-[16/10] bg-[#002776]/10" />
              <div className="h-6 bg-[#002776]/10 w-3/4 mt-5" />
              <div className="h-4 bg-[#002776]/10 w-1/2 mt-3" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (!isBlogActive || posts.length === 0) return null;

  return (
    <section className="font-tight bg-white text-[#0A1F44] px-5 sm:px-7 py-24">
      <div className="flex items-baseline justify-between gap-6 mb-5 text-[13px]">
        <p>(Blog) Conteúdos recentes</p>
        <button
          type="button"
          onClick={() => navigate('/blog')}
          className="inline-flex items-center gap-1 text-[#002776] hover:text-[#009C3B] transition-colors"
        >
          Ver todos os artigos <ArrowRight size={13} />
        </button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-x-6 gap-y-12 border-t border-[#002776] pt-6">
        {posts.map((post) => (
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
            <p className="text-[13px] text-[#009C3B] font-semibold">
              {new Date(post.published_at).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long' })}
            </p>
            <h3 className="font-display !font-normal !text-[#002776] text-3xl leading-tight tracking-normal group-hover:!text-[#009C3B] transition-colors">
              {post.title}
            </h3>
            {post.excerpt ? (
              <p className="text-[15px] leading-relaxed text-[#3A4A66] line-clamp-2">{post.excerpt}</p>
            ) : null}
          </button>
        ))}
      </div>
    </section>
  );
}
