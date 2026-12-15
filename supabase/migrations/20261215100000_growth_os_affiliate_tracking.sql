-- Afiliados: registo dos cliques nas ligações rastreadas da UmbuLab (umbulab.com/r/<código>).
-- Cada clique guarda só o produto, o canal e o domínio de origem. Não guarda IP nem dados pessoais.
-- Idempotente: pode ser executada mais de uma vez.

CREATE TABLE IF NOT EXISTS public.ai_affiliate_clicks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  opportunity_id uuid NOT NULL REFERENCES public.ai_opportunities(id) ON DELETE CASCADE,
  channel text NOT NULL DEFAULT 'direto' CHECK (char_length(channel) BETWEEN 1 AND 40),
  referrer_host text CHECK (referrer_host IS NULL OR char_length(referrer_host) <= 120),
  clicked_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_affiliate_clicks_opportunity
  ON public.ai_affiliate_clicks (opportunity_id, clicked_at DESC);

-- Procura rápida do produto pelo código curto da ligação rastreada.
CREATE INDEX IF NOT EXISTS idx_ai_opportunities_affiliate_code
  ON public.ai_opportunities ((raw_signals->>'affiliate_code'))
  WHERE raw_signals->>'affiliate_code' IS NOT NULL;

ALTER TABLE public.ai_affiliate_clicks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins read ai_affiliate_clicks" ON public.ai_affiliate_clicks;
CREATE POLICY "Admins read ai_affiliate_clicks" ON public.ai_affiliate_clicks
  FOR SELECT TO authenticated USING (public.is_verified_admin());

REVOKE ALL ON public.ai_affiliate_clicks FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.ai_affiliate_clicks FROM authenticated;
GRANT SELECT ON public.ai_affiliate_clicks TO authenticated;
GRANT ALL ON public.ai_affiliate_clicks TO service_role;
