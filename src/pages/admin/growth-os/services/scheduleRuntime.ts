/** Cliente do calendário de campanhas (ações schedule_* de api/growth-os.ts). Tudo é persistido no Supabase. */
import { callGrowthOsApi } from './growthOsRuntime';

export type SchedulePlatform = 'instagram' | 'facebook' | 'linkedin' | 'tiktok' | 'google_ads';
export type SchedulePublicationType = 'feed' | 'story' | 'reel' | 'article' | 'ad';
export type ScheduleDisplayState =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'scheduled'
  | 'ready_to_publish'
  | 'publishing'
  | 'published'
  | 'failed'
  | 'cancelled';

export const PLATFORM_LABELS: Record<SchedulePlatform, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  linkedin: 'LinkedIn',
  tiktok: 'TikTok',
  google_ads: 'Google Ads',
};
export const TYPE_LABELS: Record<SchedulePublicationType, string> = { feed: 'Feed', story: 'Story', reel: 'Reel / vídeo curto', article: 'Artigo', ad: 'Anúncio' };
export const PLATFORM_TYPES: Record<SchedulePlatform, SchedulePublicationType[]> = {
  instagram: ['feed', 'story', 'reel', 'ad'],
  facebook: ['feed', 'story', 'reel', 'ad'],
  linkedin: ['feed', 'article', 'ad'],
  tiktok: ['reel', 'ad'],
  google_ads: ['ad'],
};

export const STATE_META: Record<ScheduleDisplayState, { label: string; tone: string; dot: string }> = {
  draft: { label: 'Rascunho', tone: 'bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200', dot: 'bg-zinc-400' },
  pending_approval: { label: 'Aguardando aprovação', tone: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200', dot: 'bg-amber-400' },
  approved: { label: 'Aprovado', tone: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200', dot: 'bg-emerald-500' },
  rejected: { label: 'Rejeitado — editar', tone: 'bg-zinc-300 text-zinc-900 dark:bg-zinc-700 dark:text-zinc-100', dot: 'bg-zinc-600' },
  scheduled: { label: 'Agendado', tone: 'bg-blue-100 text-blue-900 dark:bg-blue-950/60 dark:text-blue-200', dot: 'bg-blue-600' },
  ready_to_publish: { label: 'Pronto para publicação', tone: 'bg-yellow-200 text-yellow-950 dark:bg-yellow-900/60 dark:text-yellow-100', dot: 'bg-yellow-400' },
  publishing: { label: 'Publicando', tone: 'bg-sky-100 text-sky-900 dark:bg-sky-950/60 dark:text-sky-200', dot: 'bg-sky-500' },
  published: { label: 'Publicado', tone: 'bg-green-600 text-white', dot: 'bg-green-700' },
  failed: { label: 'Falhou', tone: 'bg-orange-100 text-orange-900 dark:bg-orange-950/60 dark:text-orange-200', dot: 'bg-orange-500' },
  cancelled: { label: 'Cancelado', tone: 'bg-zinc-100 text-zinc-500 line-through dark:bg-zinc-900 dark:text-zinc-500', dot: 'bg-zinc-300' },
};

export interface ScheduleSuggestion {
  local_date: string;
  local_time: string;
  timezone_name: string;
  scheduled_at: string;
  basis: 'heuristic' | 'history';
  label: string;
  rationale: Array<{ agent_key: 'marketing_seo' | 'commercial_analyst'; text: string }>;
  generated_at: string;
}

export interface ScheduleItem {
  id: string;
  campaign_mission_id: string;
  opportunity_id: string | null;
  piece_key: string;
  platform: SchedulePlatform;
  publication_type: SchedulePublicationType;
  title: string;
  body_text: string;
  media_url: string | null;
  media_kind: 'image' | 'video' | null;
  responsible_agent: string;
  timezone_name: string;
  scheduled_at: string | null;
  local_date: string | null;
  local_time: string | null;
  approval_status: 'draft' | 'pending_approval' | 'approved' | 'rejected';
  approved_at: string | null;
  approval_notes: string | null;
  schedule_status: string;
  display_state: ScheduleDisplayState;
  suggestion: ScheduleSuggestion | null;
  ready_at: string | null;
  published_at: string | null;
  external_url: string | null;
  last_error: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ScheduleCampaign {
  id: string;
  code: string;
  title: string;
  status: string;
  created_at: string;
  opportunity_id: string | null;
  opportunity_title: string | null;
  campaign_kind: 'lead' | 'product';
  channels: string[];
  objective: string;
  market: 'PT' | 'BR';
  approval_status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  schedule: null | {
    status: 'confirmed';
    confirmed_at: string;
    confirmed_by: string;
    items_total: number;
    first_at: string | null;
    last_at: string | null;
    auto_publish_authorized: boolean;
    note: string;
  };
}

export interface ScheduleState {
  server_now: string;
  kill_switch: boolean;
  ready_now: number;
  campaigns: ScheduleCampaign[];
  items: ScheduleItem[];
}

export interface ItemDraft {
  id?: string;
  campaign_id: string;
  platform: SchedulePlatform;
  publication_type: SchedulePublicationType;
  title: string;
  body_text: string;
  media_url: string;
  media_kind: '' | 'image' | 'video';
  local_date: string;
  local_time: string;
  timezone_name: string;
  responsible_agent: string;
}

export interface ConfirmProblems {
  campaign_issues: string[];
  item_issues: Array<{ id: string; title: string; issues: string[] }>;
}

export const loadSchedule = () => callGrowthOsApi<ScheduleState & { ok: true }>('schedule_list');

export const createFromCreatives = (campaignId: string) =>
  callGrowthOsApi<{ created: number; already_existing: number }>('schedule_from_creatives', { method: 'POST', body: { campaign_id: campaignId } });

export const saveItem = (draft: ItemDraft) =>
  callGrowthOsApi<{ item: ScheduleItem; warnings: string[] }>('schedule_item_save', {
    method: 'POST',
    body: { ...draft, media_url: draft.media_url || null, media_kind: draft.media_kind || null },
  });

export const decideItem = (id: string, decision: 'approved' | 'rejected' | 'submit', notes?: string) =>
  callGrowthOsApi<{ item: ScheduleItem }>('schedule_item_decide', { method: 'POST', body: { id, decision, notes } });

export const cancelItem = (id: string, reason?: string) => callGrowthOsApi<{ item: ScheduleItem }>('schedule_item_cancel', { method: 'POST', body: { id, reason } });

export const suggestTimes = (campaignId: string, itemIds?: string[]) =>
  callGrowthOsApi<{ suggestions: Record<string, ScheduleSuggestion>; without_slot: string[] }>('schedule_suggest', { method: 'POST', body: { campaign_id: campaignId, item_ids: itemIds } });

export const confirmCampaign = (campaignId: string) =>
  callGrowthOsApi<{ code: string; confirmed_at: string; newly_scheduled: number; items: ScheduleItem[]; external_publications: number }>('schedule_campaign_confirm', {
    method: 'POST',
    body: { campaign_id: campaignId },
  });

export const COMMON_TIMEZONES = ['Europe/Lisbon', 'Atlantic/Madeira', 'Atlantic/Azores', 'America/Sao_Paulo', 'America/Bahia', 'America/Fortaleza', 'America/Recife', 'America/Manaus', 'America/Cuiaba', 'America/Belem', 'America/Rio_Branco', 'Europe/London', 'Europe/Madrid', 'UTC'];

/** Data/hora de um instante num fuso, para mostrar. */
export function formatInZone(iso: string, tz: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }): string {
  try {
    return new Intl.DateTimeFormat('pt-PT', { ...opts, timeZone: tz }).format(new Date(iso));
  } catch {
    return new Date(iso).toLocaleString('pt-PT');
  }
}
