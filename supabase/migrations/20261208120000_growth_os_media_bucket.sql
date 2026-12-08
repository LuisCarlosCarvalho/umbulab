-- Growth OS: bucket público para as artes dos posts aprovados (pré-visualização e link https para o Instagram).
-- Só o servidor (service_role) escreve; leitura pública porque o Instagram vai buscar a imagem pelo link.
-- Idempotente.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('growth-os-media', 'growth-os-media', true, 5242880, ARRAY['image/jpeg', 'image/png'])
ON CONFLICT (id) DO UPDATE
SET public = true,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Catálogo da integração Cloudflare Workers AI (credencial fica cifrada em ai_integration_secrets,
-- guardada pelo admin em Integrações). Não altera linhas existentes.
INSERT INTO public.ai_integrations (
  provider_key, display_name, category, status, auth_mode, env_var_name,
  has_saved_secret, base_url, rate_limit_per_min, monthly_cap_cents, currency_code, is_active
) VALUES (
  'cloudflare_ai', 'Cloudflare Workers AI (artes dos posts)', 'ai_llm', 'not_configured', 'api_key', 'CLOUDFLARE_API_TOKEN',
  false, 'https://api.cloudflare.com/client/v4', 30, 0, 'USD', true
)
ON CONFLICT (provider_key) DO NOTHING;
