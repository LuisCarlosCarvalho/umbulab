/** Cliente das ações de Projetos e da ligação Meta (api/growth-os.ts). */
import { callGrowthOsApi } from './growthOsRuntime';

export interface ProjectPlanStep {
  order: number;
  agent_key: string;
  title: string;
  deliverable: string;
  folder: 'briefing' | 'estrategia' | 'pecas' | 'campanhas' | 'aprovacoes' | 'custos';
  estimated_cost_cents: number;
  generation: 'rules' | 'ai';
  requires: string | null;
  status: 'done' | 'ready' | 'waiting_connection' | 'waiting_approval';
}

export interface ProjectRecord {
  id: string;
  code: string;
  title: string;
  status: string;
  progress_percent: number;
  currency_code: 'EUR' | 'BRL' | 'USD';
  result_summary: string | null;
  created_at: string;
  metadata: {
    kind: 'project';
    subject: { type: 'own' | 'lead' | 'product'; opportunity_id: string | null; title: string | null };
    briefing: { questions: Array<{ key: string; question: string; hint: string; answer: string }>; completed_at: string | null };
    plan: null | {
      channels: string[];
      objective: string;
      ad_budget_cents: number | null;
      ai_budget_cents: number | null;
      ai_enabled: boolean;
      steps: ProjectPlanStep[];
      summary: string;
    };
    budget: { ai_cap_cents: number | null; ad_budget_cents: number | null; currency: string };
    strategy?: { mission_id: string; code: string; status: 'pending_approval' | 'approved' | 'rejected'; doc: StrategyDoc; notes?: string | null };
    knowledge?: Array<{ text: string; source: string; approved_at: string }>;
    brand?: BrandKit;
  };
  campaigns: Array<{ id: string; code: string; title: string; status: string; publication_state?: string; approval: { status: string } | null; created_at: string }>;
  piece_batches?: PieceBatch[];
  pieces: Array<{ task_id: string; mission_code: string; title: string; agent: string; cost_cents: number; generator: string; created_at: string }>;
  spent_cents: number;
}

export interface MetaStatus {
  app_configured: boolean;
  redirect_uri: string;
  connection: null | {
    connected_at: string;
    expires_at: string | null;
    pages: Array<{ id: string; name: string; instagram: { id: string; username: string | null } | null }>;
    ad_accounts: Array<{ id: string; name: string; currency: string | null }>;
  };
}

export async function listProjects(): Promise<ProjectRecord[]> {
  return (await callGrowthOsApi<{ projects: ProjectRecord[] }>('project_list')).projects;
}

export async function createProject(input: { name: string; currency: string; ai_cap_cents: number | null; opportunity_id?: string | null }) {
  return callGrowthOsApi<{ project_id: string; code: string }>('project_create', { method: 'POST', body: input });
}

export async function submitBriefing(projectId: string, answers: Record<string, string>) {
  return callGrowthOsApi<{ plan: NonNullable<ProjectRecord['metadata']['plan']> }>('project_briefing', { method: 'POST', body: { project_id: projectId, answers } });
}

export async function setProjectBudget(projectId: string, aiCapCents: number | null, adBudgetCents: number | null) {
  return callGrowthOsApi('project_set_budget', { method: 'POST', body: { project_id: projectId, ai_cap_cents: aiCapCents, ad_budget_cents: adBudgetCents } });
}

export async function getMetaStatus(): Promise<MetaStatus> {
  return callGrowthOsApi<MetaStatus>('meta_status');
}

export async function startMetaConnection(returnTo: 'projects' | 'social_hub' = 'projects'): Promise<string> {
  return (await callGrowthOsApi<{ url: string }>('meta_oauth_start', { method: 'POST', body: { return_to: returnTo } })).url;
}

export interface SocialHubOverview {
  app_configured: boolean;
  redirect_uri: string;
  generated_at: string;
  connection: (NonNullable<MetaStatus['connection']> & { days_left: number | null }) | null;
  accounts: Array<{ network: 'facebook' | 'instagram'; id: string; name: string; username: string | null; picture_url: string | null; profile_url: string | null; followers: number | null; posts_count: number | null; error: string | null }>;
  posts: Array<{ network: 'facebook' | 'instagram'; account_id: string; id: string; caption: string; image_url: string | null; permalink: string | null; posted_at: string | null; likes: number | null; comments: number | null }>;
  ad_accounts: Array<{
    id: string;
    name: string;
    currency: string | null;
    status: string;
    last_7d: AdMetricsSummary | null;
    last_30d: AdMetricsSummary | null;
    campaigns: Array<{ id: string; name: string; status: string; objective: string | null; daily_budget: number | null; lifetime_budget: number | null; spend_7d: number | null; clicks_7d: number | null }>;
    error: string | null;
  }>;
}
export interface AdMetricsSummary {
  spend: number;
  impressions: number;
  reach: number;
  clicks: number;
  ctr: number | null;
  cpc: number | null;
}

export async function getSocialHubOverview(): Promise<SocialHubOverview> {
  return callGrowthOsApi<SocialHubOverview>('social_hub_overview');
}

export async function disconnectMeta(): Promise<void> {
  await callGrowthOsApi('meta_disconnect', { method: 'POST', body: {} });
}

export interface StrategyDoc {
  market: Record<string, unknown>;
  strategy: Record<string, unknown>;
  review: Record<string, unknown>;
  generated_at: string;
  mission_code: string;
  cost_cents: number;
}

export async function generateProjectStrategy(projectId: string) {
  return callGrowthOsApi<{ code: string; cost_cents: number; spent_cents: number; doc: StrategyDoc; conversation: Array<{ agent: string; title: string; cost_cents: number; model: string }> }>(
    'project_strategy_generate',
    { method: 'POST', body: { project_id: projectId } }
  );
}

export async function decideProjectStrategy(projectId: string, decision: 'approved' | 'rejected', notes?: string) {
  return callGrowthOsApi<{ decision: string; knowledge_items: number }>('project_strategy_decide', { method: 'POST', body: { project_id: projectId, decision, notes } });
}

export interface PieceItem {
  id: string;
  type: 'post' | 'ad_meta' | 'ad_google' | 'email' | 'whatsapp';
  agent_key: string;
  channel: string;
  title: string;
  body: string;
  details: Record<string, unknown>;
  limit_issues: string[];
  audit: { ok: boolean; issues: string[] } | null;
}

export interface PieceBatch {
  id: string;
  code: string;
  status: string;
  created_at: string;
  items: PieceItem[];
  decisions: Record<string, { decision: 'approved' | 'rejected'; at: string; by: string }>;
  publications?: Record<string, Array<{ target: 'facebook' | 'instagram'; id: string; url: string | null; at: string }>>;
  art?: Record<string, PieceArt>;
  total_cents: number;
  cost_by_agent: Record<string, number>;
}

export interface PieceArt {
  versions: Array<{ url: string; description: string; prompt: string; prompt_cost_cents: number; at: string; source?: 'ai' | 'upload' | 'logo' | 'text'; slides?: Array<{ url: string; description?: string }> }>;
  chosen: number | null;
}

/** Cria (ou recria, com um pedido opcional) a arte de um post aprovado. Não publica nada. */
export async function generatePieceArt(batchId: string, pieceId: string, feedback?: string) {
  return callGrowthOsApi<{ url: string; description: string; cost_cents: number; versions: number; slides: number }>('project_piece_art', {
    method: 'POST',
    body: { batch_id: batchId, piece_id: pieceId, feedback: feedback || undefined },
  });
}

export interface BrandKit {
  logo_url?: string | null;
  colors?: string[];
  style?: string;
  logo_position?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  logo_scale?: number;
  updated_at?: string;
}

/** Guarda a identidade visual do projeto (logo, cores, estilo). */
export async function saveBrand(
  projectId: string,
  brand: { colors?: string[]; style?: string; logo_position?: BrandKit['logo_position']; logo_scale?: number; logo_base64?: string; remove_logo?: boolean }
) {
  return callGrowthOsApi<{ brand: BrandKit }>('project_brand_save', { method: 'POST', body: { project_id: projectId, ...brand } });
}

/** Envia uma arte do admin (imagem própria ou arte com a logo aplicada). Fica escolhida automaticamente. */
/** appendTo: junta a imagem como slide seguinte de um carrossel enviado pelo admin (ou com a logo). */
export async function uploadPieceArt(batchId: string, pieceId: string, imageBase64: string, source: 'upload' | 'logo' | 'text', baseIndex?: number, appendTo?: number) {
  return callGrowthOsApi<{ url: string; versions: number; chosen: number; slides?: number }>('project_piece_art_upload', {
    method: 'POST',
    body: { batch_id: batchId, piece_id: pieceId, image_base64: imageBase64, source, base_index: baseIndex, append_to: appendTo },
  });
}

/** Apaga uma versão da arte, ou só um slide dela (slide = posição no carrossel). */
export async function removePieceArt(batchId: string, pieceId: string, index: number, slide?: number) {
  return callGrowthOsApi<{ versions: number; chosen: number | null }>('project_piece_art_remove', { method: 'POST', body: { batch_id: batchId, piece_id: pieceId, index, slide } });
}

/** Escolhe a versão de arte a usar ao publicar (null = nenhuma). */
export async function choosePieceArt(batchId: string, pieceId: string, index: number | null) {
  return callGrowthOsApi<{ chosen: number | null }>('project_piece_art_choose', { method: 'POST', body: { batch_id: batchId, piece_id: pieceId, index } });
}

export async function generateProjectPieces(projectId: string) {
  return callGrowthOsApi<{ code: string; pieces: number; cost_cents: number }>('project_pieces_generate', { method: 'POST', body: { project_id: projectId } });
}

/** Edita o texto de um post (gancho, texto, chamada, hashtags, slides) antes de publicar. Sem IA, sem custo. */
export async function editPiece(batchId: string, pieceId: string, edit: { gancho?: string; body: string; cta?: string; hashtags?: string; slides?: Array<{ titulo: string; texto: string }> }) {
  return callGrowthOsApi<{ piece: unknown }>('project_piece_edit', { method: 'POST', body: { batch_id: batchId, piece_id: pieceId, ...edit } });
}

export async function decidePiece(batchId: string, pieceId: string | '*', decision: 'approved' | 'rejected') {
  return callGrowthOsApi<{ decided: number; all_decided: boolean }>('project_piece_decide', { method: 'POST', body: { batch_id: batchId, piece_id: pieceId, decision } });
}

/** Publica uma peça aprovada na Página do Facebook ou no Instagram ligados. Só com confirmação explícita. */
export async function publishPiece(batchId: string, pieceId: string, target: 'facebook' | 'instagram', imageUrl?: string) {
  return callGrowthOsApi<{ target: string; post_id: string; url: string | null }>('project_piece_publish', {
    method: 'POST',
    body: { batch_id: batchId, piece_id: pieceId, target, image_url: imageUrl, confirm: true },
  });
}
