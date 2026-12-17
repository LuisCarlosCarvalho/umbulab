/**
 * Vídeos do SEO de Gestão: aceita só https de YouTube, Vimeo ou ficheiros de vídeo (.mp4/.webm/.mov).
 * Devolve o endereço para incorporar na página (iframe sem cookies no YouTube) ou null se não for aceite.
 */
export type VideoEmbed = { kind: 'youtube' | 'vimeo' | 'file'; src: string; thumb: string | null };

export function parseVideoUrl(raw: string): VideoEmbed | null {
  let u: URL;
  try {
    u = new URL(String(raw || '').trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'https:') return null;
  const host = u.hostname.toLowerCase().replace(/^www\.|^m\./, '');
  let yt: string | null = null;
  if (host === 'youtu.be') yt = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    yt = u.searchParams.get('v') || (u.pathname.match(/^\/(?:embed|shorts|live)\/([^/?#]+)/)?.[1] ?? null);
  }
  if (yt && /^[A-Za-z0-9_-]{6,20}$/.test(yt)) {
    return { kind: 'youtube', src: `https://www.youtube-nocookie.com/embed/${yt}?rel=0`, thumb: `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` };
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const id = u.pathname.match(/(\d{6,12})/)?.[1];
    if (id) return { kind: 'vimeo', src: `https://player.vimeo.com/video/${id}`, thumb: null };
  }
  if (/\.(mp4|webm|mov)$/i.test(u.pathname)) return { kind: 'file', src: u.toString(), thumb: null };
  return null;
}
