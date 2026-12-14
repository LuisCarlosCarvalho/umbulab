/** Cliente do E-mail marketing (ações email_* de api/growth-os.ts). Tudo é persistido no Supabase. */
import { callGrowthOsApi } from '../growth-os/services/growthOsRuntime';

export type EmailApproval = 'pending_approval' | 'approved' | 'rejected';
export type EmailSendStatus = 'not_sent' | 'sending' | 'sent' | 'simulated' | 'failed' | 'cancelled';

export interface EmailMessage {
  id: string;
  code: string;
  mode: 'manual' | 'lead';
  opportunity_id: string | null;
  batch_id: string | null;
  to_email: string;
  to_name: string | null;
  company_name: string | null;
  sector_key: string | null;
  language: 'pt-PT' | 'pt-BR';
  subject: string;
  body_format: 'text' | 'html';
  body: string;
  generated_by_agent: string | null;
  generation: 'manual' | 'template_sector';
  approval_status: EmailApproval;
  send_status: EmailSendStatus;
  approved_by: string | null;
  approved_at: string | null;
  provider_message_id: string | null;
  sent_at: string | null;
  attempts: number;
  last_error: string | null;
  created_at: string;
  updated_at: string;
  preview_html: string;
}

export interface EmailSettings {
  from_name: string;
  from_email: string | null;
  reply_to: string | null;
  postal_address: string | null;
  postal_address_br: string | null;
  daily_limit: number;
}

export interface EmailOverview {
  settings: EmailSettings;
  sending: {
    environment: string;
    real_sending_enabled: boolean;
    resend_configured: boolean;
    resend_key_hint: string | null;
    resend_last_check: string | null;
    sender_configured: boolean;
    sent_today: number;
    daily_limit: number;
    mode_note: string;
  };
  messages: EmailMessage[];
  suppressions: Array<{ email: string; reason: string; created_at: string }>;
}

export interface EmailLead {
  id: string;
  name: string;
  sector_key: string | null;
  category: string | null;
  city: string | null;
  country: string | null;
  website: string | null;
  website_kind: 'own' | 'social_only' | 'aggregator' | 'not_identified';
  phone: string | null;
  email: string | null;
  emails_found: string[];
  contact_name: string | null;
  contact_role: string | null;
  contact_source: string | null;
  enrichment: { at: string; status: string; note: string; pages_checked: string[] } | null;
  score: number;
  status: string;
  suppressed: boolean;
  last_message: { id: string; code: string; approval_status: EmailApproval; send_status: EmailSendStatus; created_at: string } | null;
}

export const SECTOR_LABELS: Record<string, string> = {
  health_dental: 'Clínicas e dentistas',
  restaurants: 'Restauração',
  bakery_pastry: 'Padarias e pastelarias',
  beauty: 'Barbearias e estética',
  grocery: 'Mercearias',
  local_services: 'Serviços de bairro',
  hotels: 'Alojamento',
  automotive: 'Automóvel',
  fitness: 'Ginásios',
  professional: 'Serviços profissionais',
  retail: 'Comércio local',
  construction: 'Construção e ofícios',
};

export const SEND_LABELS: Record<EmailSendStatus, string> = {
  not_sent: 'Por enviar',
  sending: 'A enviar',
  sent: 'Enviado',
  simulated: 'Simulado (teste)',
  failed: 'Falhou',
  cancelled: 'Cancelado',
};
export const APPROVAL_LABELS: Record<EmailApproval, string> = {
  pending_approval: 'À espera de aprovação',
  approved: 'Aprovado',
  rejected: 'Rejeitado',
};

export const getEmailOverview = () => callGrowthOsApi<EmailOverview>('email_overview');
export const saveResendKey = (apiKey: string) =>
  callGrowthOsApi<{ key_hint: string; message: string; domain_status: string | null }>('email_resend_key_save', { method: 'POST', body: { api_key: apiKey } });
export const sendTestEmail = (toEmail: string) =>
  callGrowthOsApi<{ simulated: boolean; message: string }>('email_send_test', { method: 'POST', body: { to_email: toEmail } });
export const getEmailLeads = async () => (await callGrowthOsApi<{ leads: EmailLead[] }>('email_leads')).leads;
export const saveEmailSettings = (s: EmailSettings) => callGrowthOsApi<{ settings: EmailSettings }>('email_settings_save', { method: 'POST', body: s });
export const renderEmailPreview = (input: { subject: string; body: string; body_format: 'text' | 'html'; language: 'pt-PT' | 'pt-BR'; to_email?: string }) =>
  callGrowthOsApi<{ html: string; text: string }>('email_render_preview', { method: 'POST', body: input });
export const saveEmail = (input: { id?: string; to?: string; subject: string; body: string; body_format: 'text' | 'html'; language: 'pt-PT' | 'pt-BR'; opportunity_id?: string | null }) =>
  callGrowthOsApi<{ messages: EmailMessage[]; excluded?: string[] }>('email_save', { method: 'POST', body: input });
export const generateLeadEmails = (opportunityIds: string[], language?: 'pt-PT' | 'pt-BR') =>
  callGrowthOsApi<{ batch_id: string; created: EmailMessage[]; skipped: Array<{ id: string; name: string; reason: string }> }>('email_generate_for_leads', {
    method: 'POST',
    body: { opportunity_ids: opportunityIds, language },
  });
export const enrichLeads = (opportunityIds: string[]) =>
  callGrowthOsApi<{ results: Array<{ id: string; status: string; note: string; email?: string | null; contact_name?: string | null }> }>('email_enrich_leads', {
    method: 'POST',
    body: { opportunity_ids: opportunityIds },
  });
export const updateLeadContact = (input: { opportunity_id: string; email?: string | null; contact_name?: string | null }) =>
  callGrowthOsApi<{ ok: true }>('email_update_contact', { method: 'POST', body: input });
export const decideEmails = (ids: string[], decision: 'approved' | 'rejected', note?: string) =>
  callGrowthOsApi<{ updated: number }>('email_decide', { method: 'POST', body: { ids, decision, note } });
export const cancelEmails = (ids: string[]) => callGrowthOsApi<{ cancelled: number }>('email_cancel', { method: 'POST', body: { ids } });
export const suppressEmail = (email: string) => callGrowthOsApi<{ ok: true }>('email_suppress', { method: 'POST', body: { email } });
export const sendEmails = (ids: string[]) =>
  callGrowthOsApi<{ real_sending: boolean; results: Array<{ id: string; code?: string; to?: string; status: string; note: string }> }>('email_send', {
    method: 'POST',
    body: { ids },
  });

/** Corre o enriquecimento em lotes de 5 (limite do servidor), devolvendo o progresso. */
export async function enrichLeadsInBatches(ids: string[], onProgress?: (done: number, total: number) => void) {
  const out: Array<{ id: string; status: string; note: string; email?: string | null }> = [];
  for (let i = 0; i < ids.length; i += 5) {
    const r = await enrichLeads(ids.slice(i, i + 5));
    out.push(...r.results);
    onProgress?.(Math.min(ids.length, i + 5), ids.length);
  }
  return out;
}
