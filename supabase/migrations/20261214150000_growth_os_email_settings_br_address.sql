-- E-mail marketing: morada própria para o Brasil no rodapé dos e-mails.
-- postal_address continua a ser a morada de Portugal; postal_address_br é usada nos e-mails em pt-BR.
-- Idempotente e só aditiva: não altera dados existentes.
ALTER TABLE public.ai_email_settings ADD COLUMN IF NOT EXISTS postal_address_br text;
