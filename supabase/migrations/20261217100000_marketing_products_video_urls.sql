-- SEO de Gestão: vídeos do produto (YouTube, Vimeo ou ficheiro .mp4/.webm por https).
-- Aditiva e idempotente: não altera dados existentes. Os vídeos aparecem em destaque na página pública.
ALTER TABLE public.marketing_products
  ADD COLUMN IF NOT EXISTS video_urls text[] NOT NULL DEFAULT '{}';

COMMENT ON COLUMN public.marketing_products.video_urls IS
  'Vídeos do produto (https: YouTube, Vimeo ou ficheiro de vídeo). O primeiro aparece em destaque na página pública.';
