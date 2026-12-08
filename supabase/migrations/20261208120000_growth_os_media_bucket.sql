-- Growth OS: bucket público para as artes dos posts aprovados (pré-visualização e link https para o Instagram).
-- Só o servidor (service_role) escreve; leitura pública porque o Instagram vai buscar a imagem pelo link.
-- Idempotente.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('growth-os-media', 'growth-os-media', true, 5242880, ARRAY['image/jpeg', 'image/png'])
ON CONFLICT (id) DO UPDATE
SET public = true,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;
