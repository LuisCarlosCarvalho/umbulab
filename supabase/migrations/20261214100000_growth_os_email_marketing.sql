-- =============================================================================
-- UmbuLab AI Growth OS — E-mail marketing (manual e a partir dos leads B2B)
-- Aditiva e idempotente: só cria tabelas novas; não altera nem apaga estruturas existentes.
--
-- ai_email_messages     — uma mensagem por destinatário, com pré-visualização, aprovação humana
--                         obrigatória e estado de envio real (nunca "sent" sem prova do fornecedor).
-- ai_email_suppressions — lista de exclusão (pedidos de remoção, devoluções, queixas).
-- ai_email_settings     — remetente, morada e limite diário (linha única "global").
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.ai_email_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  mode text NOT NULL CHECK (mode IN ('manual', 'lead')),
  opportunity_id uuid REFERENCES public.ai_opportunities(id) ON DELETE SET NULL,
  batch_id text,
  to_email text NOT NULL CHECK (to_email = lower(to_email) AND to_email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  to_name text,
  company_name text,
  sector_key text,
  language text NOT NULL DEFAULT 'pt-PT' CHECK (language IN ('pt-PT', 'pt-BR')),
  subject text NOT NULL CHECK (char_length(subject) BETWEEN 1 AND 200),
  body_format text NOT NULL CHECK (body_format IN ('text', 'html')),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 200000),
  generated_by_agent text,
  generation text NOT NULL DEFAULT 'manual' CHECK (generation IN ('manual', 'template_sector')),
  approval_status text NOT NULL DEFAULT 'pending_approval'
    CHECK (approval_status IN ('pending_approval', 'approved', 'rejected')),
  send_status text NOT NULL DEFAULT 'not_sent'
    CHECK (send_status IN ('not_sent', 'sending', 'sent', 'simulated', 'failed', 'cancelled')),
  approved_by text,
  approved_at timestamptz,
  review_note text,
  provider text,
  provider_message_id text,
  sent_at timestamptz,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error text,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- Só se envia o que foi aprovado; "sent" exige a prova do fornecedor.
  CONSTRAINT ai_email_messages_send_requires_approval
    CHECK (send_status NOT IN ('sending', 'sent', 'simulated') OR approval_status = 'approved'),
  CONSTRAINT ai_email_messages_sent_requires_proof
    CHECK (send_status <> 'sent' OR (provider_message_id IS NOT NULL AND sent_at IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_ai_email_messages_status ON public.ai_email_messages (approval_status, send_status);
CREATE INDEX IF NOT EXISTS idx_ai_email_messages_opportunity ON public.ai_email_messages (opportunity_id);
CREATE INDEX IF NOT EXISTS idx_ai_email_messages_sent_at ON public.ai_email_messages (sent_at);
-- No máximo uma mensagem por destinatário à espera de envio: evita duplicar e-mails para o mesmo lead.
CREATE UNIQUE INDEX IF NOT EXISTS uq_ai_email_messages_open_per_recipient
  ON public.ai_email_messages (to_email, mode)
  WHERE send_status IN ('not_sent', 'sending', 'failed') AND approval_status <> 'rejected' AND mode = 'lead';

CREATE TABLE IF NOT EXISTS public.ai_email_suppressions (
  email text PRIMARY KEY CHECK (email = lower(email)),
  reason text NOT NULL CHECK (reason IN ('unsubscribed', 'bounced', 'complaint', 'manual')),
  source text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ai_email_settings (
  id text PRIMARY KEY DEFAULT 'global' CHECK (id = 'global'),
  from_name text NOT NULL DEFAULT 'UmbuLab',
  from_email text,
  reply_to text,
  postal_address text,
  daily_limit integer NOT NULL DEFAULT 30 CHECK (daily_limit BETWEEN 1 AND 500),
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.ai_email_settings (id) VALUES ('global') ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.ai_email_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_email_suppressions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_email_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage ai_email_messages" ON public.ai_email_messages;
CREATE POLICY "Admins manage ai_email_messages" ON public.ai_email_messages
  FOR ALL TO authenticated USING (public.is_verified_admin()) WITH CHECK (public.is_verified_admin());
DROP POLICY IF EXISTS "Admins manage ai_email_suppressions" ON public.ai_email_suppressions;
CREATE POLICY "Admins manage ai_email_suppressions" ON public.ai_email_suppressions
  FOR ALL TO authenticated USING (public.is_verified_admin()) WITH CHECK (public.is_verified_admin());
DROP POLICY IF EXISTS "Admins manage ai_email_settings" ON public.ai_email_settings;
CREATE POLICY "Admins manage ai_email_settings" ON public.ai_email_settings
  FOR ALL TO authenticated USING (public.is_verified_admin()) WITH CHECK (public.is_verified_admin());

REVOKE ALL ON public.ai_email_messages, public.ai_email_suppressions, public.ai_email_settings FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_email_messages, public.ai_email_suppressions, public.ai_email_settings TO authenticated;
GRANT ALL ON public.ai_email_messages, public.ai_email_suppressions, public.ai_email_settings TO service_role;
