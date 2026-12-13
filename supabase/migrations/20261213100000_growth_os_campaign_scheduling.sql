-- Growth OS: agendamento de publicações por campanha (calendário comercial).
--
-- Uma linha = uma peça de conteúdo de uma campanha (ai_missions com metadata.kind = 'campaign'),
-- com plataforma, tipo, texto, material, data/hora (instante UTC + fuso IANA), estado de aprovação
-- humana e estado de agendamento. A campanha continua a ser a fonte da origem comercial
-- (oportunidade/lead/produto); opportunity_id é guardado aqui para filtros e integridade.
--
-- Segurança:
--  * Confirmar uma campanha NÃO autoriza publicação externa. Ao chegar a hora, o servidor só passa
--    a peça para 'ready_to_publish' (nunca 'published' sem confirmação real da plataforma).
--  * A transição 'scheduled' -> 'ready_to_publish' é feita por UPDATE condicional (uma única vez),
--    o que impede disparos duplicados mesmo com vários workers.
--  * RLS só para administradores verificados; o servidor usa service_role.
-- Idempotente.

CREATE TABLE IF NOT EXISTS public.ai_scheduled_publications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_mission_id uuid NOT NULL REFERENCES public.ai_missions(id) ON DELETE CASCADE,
  opportunity_id uuid REFERENCES public.ai_opportunities(id) ON DELETE SET NULL,
  piece_key text NOT NULL,
  platform text NOT NULL,
  publication_type text NOT NULL,
  title text NOT NULL,
  body_text text NOT NULL DEFAULT '',
  media_url text,
  media_kind text,
  responsible_agent text NOT NULL DEFAULT 'marketing_seo',
  timezone_name text NOT NULL DEFAULT 'Europe/Lisbon',
  scheduled_at timestamptz,
  approval_status text NOT NULL DEFAULT 'pending_approval',
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  approval_notes text,
  schedule_status text NOT NULL DEFAULT 'unscheduled',
  suggestion jsonb,
  ready_at timestamptz,
  published_at timestamptz,
  external_post_id text,
  external_url text,
  last_error text,
  dispatch_attempts integer NOT NULL DEFAULT 0,
  cancelled_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_ai_scheduled_publications_piece UNIQUE (campaign_mission_id, piece_key),
  CONSTRAINT chk_ai_scheduled_publications_platform CHECK (platform IN ('instagram', 'facebook', 'linkedin', 'tiktok', 'google_ads')),
  CONSTRAINT chk_ai_scheduled_publications_type CHECK (publication_type IN ('feed', 'story', 'reel', 'article', 'ad')),
  CONSTRAINT chk_ai_scheduled_publications_media_kind CHECK (media_kind IS NULL OR media_kind IN ('image', 'video')),
  CONSTRAINT chk_ai_scheduled_publications_media_url CHECK (media_url IS NULL OR media_url ~ '^https://'),
  CONSTRAINT chk_ai_scheduled_publications_approval CHECK (approval_status IN ('draft', 'pending_approval', 'approved', 'rejected')),
  CONSTRAINT chk_ai_scheduled_publications_schedule CHECK (schedule_status IN ('unscheduled', 'scheduled', 'ready_to_publish', 'publishing', 'published', 'failed', 'cancelled')),
  -- Só se agenda o que foi aprovado e tem data/hora.
  CONSTRAINT chk_ai_scheduled_publications_scheduled_needs_approval CHECK (
    schedule_status NOT IN ('scheduled', 'ready_to_publish', 'publishing', 'published') OR (approval_status = 'approved' AND scheduled_at IS NOT NULL)
  ),
  -- "Publicado" exige confirmação real da plataforma (identificador externo).
  CONSTRAINT chk_ai_scheduled_publications_published_needs_proof CHECK (
    schedule_status <> 'published' OR (external_post_id IS NOT NULL AND published_at IS NOT NULL)
  ),
  CONSTRAINT chk_ai_scheduled_publications_attempts CHECK (dispatch_attempts >= 0)
);

CREATE INDEX IF NOT EXISTS idx_ai_scheduled_publications_campaign ON public.ai_scheduled_publications (campaign_mission_id);
CREATE INDEX IF NOT EXISTS idx_ai_scheduled_publications_due ON public.ai_scheduled_publications (scheduled_at) WHERE schedule_status = 'scheduled';
CREATE INDEX IF NOT EXISTS idx_ai_scheduled_publications_calendar ON public.ai_scheduled_publications (scheduled_at, platform);
-- Duas publicações ativas na mesma plataforma e no mesmo instante exato são recusadas pela base de dados
-- (o servidor aplica ainda uma janela mínima entre publicações).
CREATE UNIQUE INDEX IF NOT EXISTS uq_ai_scheduled_publications_platform_slot
  ON public.ai_scheduled_publications (platform, scheduled_at)
  WHERE schedule_status IN ('scheduled', 'ready_to_publish', 'publishing');

ALTER TABLE public.ai_scheduled_publications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage ai_scheduled_publications" ON public.ai_scheduled_publications;
CREATE POLICY "Admins manage ai_scheduled_publications" ON public.ai_scheduled_publications
  FOR ALL TO authenticated USING ((SELECT public.is_verified_admin())) WITH CHECK ((SELECT public.is_verified_admin()));

REVOKE ALL ON TABLE public.ai_scheduled_publications FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ai_scheduled_publications TO authenticated;
GRANT ALL ON TABLE public.ai_scheduled_publications TO service_role;
