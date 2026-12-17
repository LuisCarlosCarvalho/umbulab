import { parseVideoUrl } from '../lib/videoEmbed';

/** Vídeo em destaque na página do produto (YouTube sem cookies, Vimeo ou ficheiro). */
export function ProductVideo({ url, title }: { url: string; title: string }) {
  const v = parseVideoUrl(url);
  if (!v) return null;
  return (
    <div className="aspect-video w-full overflow-hidden rounded-2xl bg-black shadow-lg">
      {v.kind === 'file' ? (
        <video src={v.src} controls playsInline preload="metadata" className="h-full w-full" title={title} />
      ) : (
        <iframe
          src={v.src}
          title={title}
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          className="h-full w-full border-0"
        />
      )}
    </div>
  );
}
