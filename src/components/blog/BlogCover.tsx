import { useState } from 'react';
import { blogCoverUrl, blogTopic } from '../../lib/blogTopics';

const PALETTES = [
  { bg: '#002776', a: '#009C3B', b: '#FFDF00', text: '#FFFFFF' },
  { bg: '#009C3B', a: '#002776', b: '#FFDF00', text: '#FFFFFF' },
  { bg: '#FFDF00', a: '#009C3B', b: '#002776', text: '#002776' },
  { bg: '#E8EEF9', a: '#002776', b: '#009C3B', text: '#002776' },
];

/** Capa do artigo: a imagem, ou uma composição com as cores da marca quando não há imagem (ou ela falha). */
export function BlogCover({ post, eager = false }: { post: { title: string; slug: string; excerpt?: string | null; featured_image_url?: string | null }; eager?: boolean }) {
  const [failed, setFailed] = useState(false);
  const url = blogCoverUrl(post.featured_image_url);
  if (url && !failed) {
    return (
      <img
        src={url}
        alt=""
        loading={eager ? 'eager' : 'lazy'}
        onError={() => setFailed(true)}
        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
      />
    );
  }
  let h = 0;
  for (const ch of post.slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const p = PALETTES[h % PALETTES.length];
  const x = 60 + (h % 30);
  return (
    <div className="relative w-full h-full overflow-hidden" style={{ background: p.bg }} aria-hidden="true">
      <svg viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full">
        {h % 3 === 0 ? (
          <>
            <circle cx={x + 40} cy="50" r="46" fill={p.a} />
            <circle cx={x + 40} cy="50" r="22" fill={p.b} />
          </>
        ) : h % 3 === 1 ? (
          <>
            <rect x={x + 5} y="-20" width="70" height="70" transform={`rotate(45 ${x + 40} 15)`} fill={p.a} />
            <rect x={x + 30} y="40" width="46" height="46" transform={`rotate(45 ${x + 53} 63)`} fill={p.b} />
          </>
        ) : (
          <>
            <path d={`M${x} 100 A60 60 0 0 1 ${x + 60} 40 H170 V100 Z`} fill={p.a} />
            <circle cx={x + 62} cy="28" r="13" fill={p.b} />
          </>
        )}
      </svg>
      <span className="absolute left-5 bottom-4 font-display text-3xl leading-none max-w-[45%]" style={{ color: p.text }}>
        {blogTopic(post).label}
      </span>
    </div>
  );
}
