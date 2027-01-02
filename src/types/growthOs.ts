/**
 * Contratos tipados canónicos do UmbuLab AI Growth OS (Fase 1B — UI Demonstrativa).
 * Todos os campos respeitam snake_case estrito conforme umbulab-agent-contract e umbulab-finance-ledger.
 */

export const GROWTH_OS_SECTION_KEYS = [
  'autopilot',
  'projects',
  'social_hub',
  'overview',
  'agents',
  'agent_office',
  'opportunities',
  'ab_campaigns',
  'campaign_calendar',
  'creative_studio',
  'tasks_approvals',
  'finance',
  'reports',
  'settings',
] as const;

export type GrowthOsSection = (typeof GROWTH_OS_SECTION_KEYS)[number];

export function isValidGrowthOsSection(value: string | null | undefined): value is GrowthOsSection {
  if (!value) return false;
  return (GROWTH_OS_SECTION_KEYS as readonly string[]).includes(value);
}

export function parseGrowthOsSection(value: string | null | undefined): GrowthOsSection {
  return isValidGrowthOsSection(value) ? value : 'autopilot';
}

export type GrowthOsCurrency = 'EUR' | 'BRL' | 'USD';

export type GrowthOsMarket = 'PT' | 'BR' | 'GLOBAL';

export type GrowthOsLocale = 'pt-PT' | 'pt-BR' | 'en-US';

export type ExecutionMode = 'browser_assisted' | 'server_async';

export type RiskLevel = 'L0' | 'L1' | 'L2';

export type DataOrigin = 'demo_fictitious';

export type AgentKey =
  | 'ops_director'
  | 'market_intel'
  | 'commercial_analyst'
  | 'marketing_seo'
  | 'creative_director'
  | 'traffic_manager'
  | 'affiliate_ecom'
  | 'b2b_prospector'
  | 'finance_analyst'
  | 'quality_auditor';

export type AgentRuntimeState = 'standby_no_backend';

export type TaskLifecycleStatus =
  | 'queued'
  | 'running'
  | 'awaiting_audit'
  | 'awaiting_approval'
  | 'paused_budget'
  | 'completed'
  | 'failed_retryable'
  | 'dead_letter';

export type AccountingRegime = 'cash_basis' | 'accrual_basis';

export type LedgerModelView = 'cashflow_subledger' | 'double_entry_preview';

export interface GrowthOsSectionMeta {
  key: GrowthOsSection;
  short_label: string;
  title: string;
  description: string;
  step_number: number;
}

export interface DemoAgentSpec {
  agent_key: AgentKey;
  display_name: string;
  role_title: string;
  department: 'Orquestração' | 'Inteligência & Comercial' | 'Marketing & Criativo' | 'Canais & B2B' | 'Finanças & Governação';
  reports_to: AgentKey | 'human_admin';
  runtime_state: AgentRuntimeState;
  planned_execution_mode: ExecutionMode;
  default_risk_level: RiskLevel;
  requires_human_approval: boolean;
  planned_runtime_skills: string[];
  responsibility_summary: string;
  is_demo_data: true;
}

export interface DemoOpportunityItem {
  opportunity_id: string;
  title: string;
  channel: 'B2B Serviços UmbuLab' | 'Afiliados Autorizados' | 'E-commerce / Produto Digital' | 'Conteúdo & SEO';
  market: GrowthOsMarket;
  currency: GrowthOsCurrency;
  estimated_ticket_cents: number;
  estimated_margin_pct: number;
  viability_label: 'Alta (Fictícia)' | 'Média (Fictícia)' | 'Em Triagem (Fictícia)';
  verified_facts_note: string;
  hypothesis_note: string;
  compliance_basis: string;
  risk_level: RiskLevel;
  is_demo_data: true;
}

export interface DemoAbCampaignItem {
  campaign_id: string;
  title: string;
  objective: string;
  market: GrowthOsMarket;
  currency: GrowthOsCurrency;
  planned_budget_cap_cents: number;
  variant_a_summary: string;
  variant_b_summary: string;
  primary_metric_label: string;
  risk_level: 'L2';
  approval_gate_note: string;
  status_label: 'Rascunho Fictício (Bloqueado)';
  is_demo_data: true;
}

export interface DemoCreativeAssetItem {
  asset_id: string;
  title: string;
  format: 'Copy Landing Page' | 'Storyboard Vídeo Curto' | 'Criativo Estático Social' | 'Sequência B2B Consultiva';
  locale: GrowthOsLocale;
  target_channel: string;
  brand_tokens_used: string[];
  brief_summary: string;
  compliance_check_note: string;
  risk_level: 'L1' | 'L2';
  status_label: 'Modelo Fictício (Não Publicado)';
  is_demo_data: true;
}

export interface DemoApprovalTaskItem {
  task_id: string;
  mission_title: string;
  agent_key: AgentKey;
  skill_key: string;
  execution_mode: ExecutionMode;
  lifecycle_status: TaskLifecycleStatus;
  risk_level: RiskLevel;
  requires_human_approval: boolean;
  currency: GrowthOsCurrency;
  budget_allowance_cents: number;
  auditor_verdict_label: string;
  finance_verdict_label: string;
  impact_summary: string;
  is_demo_data: true;
}

export interface DemoCashflowEntry {
  entry_id: string;
  description: string;
  direction: 'inflow' | 'outflow';
  category: string;
  currency: GrowthOsCurrency;
  amount_cents: number;
  competence_date: string;
  cash_date: string | null;
  settlement_state: 'planned_demo' | 'settled_demo';
  immutable_rule_note: string;
  is_demo_data: true;
}

export interface DemoDoubleEntryJournal {
  journal_entry_id: string;
  description: string;
  currency: GrowthOsCurrency;
  entry_date: string;
  lines: {
    line_id: string;
    account_code: string;
    account_name: string;
    debit_cents: number;
    credit_cents: number;
  }[];
  is_demo_data: true;
}

export interface DemoBudgetEnvelope {
  budget_id: string;
  scope_label: string;
  currency: GrowthOsCurrency;
  limit_cents: number;
  reserved_cents: number;
  settled_cents: number;
  hard_stop: boolean;
  is_demo_data: true;
}

export interface DemoPerformanceChannelRow {
  channel_id: string;
  channel_label: string;
  market: GrowthOsMarket;
  native_currency: GrowthOsCurrency;
  demo_attributed_revenue_cents: number;
  demo_direct_cost_cents: number;
  demo_ai_cost_usd_cents: number;
  demo_share_pct: number;
  note: string;
  is_demo_data: true;
}

export interface DemoIntegrationItem {
  integration_key: string;
  name: string;
  category: 'Core Existente' | 'IA & Orquestração (Futuro)' | 'Canais & Mensagens (Futuro)';
  connection_state_label: 'Não Conectado ao Growth OS (Fase 1B)';
  auth_boundary_note: string;
  server_env_var_reference: string;
  phase_planned: string;
  is_demo_data: true;
}

// =============================================================================
// FASE 3 — CONTRATOS OPERACIONAIS REAIS (MULTIAGENTE, INTEGRAÇÕES, MISSÕES E FINOPS)
// =============================================================================

export type OperationalExecutionStatus =
  | 'queued'
  | 'running'
  | 'awaiting_approval'
  | 'approved'
  | 'rejected'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type AgentOperationalStatus =
  | 'idle'
  | 'running'
  | 'awaiting_approval'
  | 'paused'
  | 'error';

export type AgentAutonomyMode =
  | 'read_only'
  | 'draft_only'
  | 'approval_required'
  | 'auto_low_risk';

export type AdapterMode = 'live_api' | 'live_provider_api' | 'sandbox_test_adapter';

export type ApprovalLevelCode = 'L0_auto' | 'L1_content_ops' | 'L2_financial_admin';

export type IntegrationCategoryKey =
  | 'ai_llm'
  | 'search_market'
  | 'payments_commerce'
  | 'ads_social'
  | 'messaging_email'
  | 'automation_infra';

export type IntegrationConnectionStatus =
  | 'connected'
  | 'configured_pending_test'
  | 'planned'
  | 'disabled'
  | 'error';

export interface OperationalAgentConfig {
  agent_key: AgentKey;
  display_name: string;
  role_title: string;
  department: DemoAgentSpec['department'];
  reports_to: AgentKey | 'human_admin';
  status: AgentOperationalStatus;
  execution_mode: AgentAutonomyMode;
  default_risk_level: RiskLevel;
  requires_human_approval: boolean;
  preferred_provider: string;
  preferred_model: string;
  temperature: number;
  max_tokens: number;
  daily_budget_cents: number;
  daily_consumed_cents: number;
  currency: GrowthOsCurrency;
  allowed_tools: string[];
  runtime_skills: string[];
  responsibility_summary: string;
  system_prompt: string;
  last_run_at: string | null;
  total_runs_count: number;
  updated_at: string;
}

export interface OperationalIntegrationRecord {
  provider_key: string;
  display_name: string;
  category: IntegrationCategoryKey;
  category_label: string;
  status: IntegrationConnectionStatus;
  auth_mode: 'api_key' | 'oauth2' | 'webhook_hmac' | 'service_role';
  env_var_name: string;
  has_saved_secret: boolean;
  key_hint: string | null;
  base_url: string;
  webhook_url: string;
  rate_limit_per_min: number;
  monthly_cap_cents: number;
  currency: GrowthOsCurrency;
  is_active: boolean;
  last_tested_at: string | null;
  last_test_status: 'ok' | 'warning' | 'error' | null;
  last_test_message: string | null;
  documentation_note: string;
  updated_at: string;
  /**
   * Prontidão confirmada pelo backend (Supabase + servidor). Ausente quando o estado
   * ainda não foi verificado no servidor nesta sessão — nesse caso nada é considerado ligado.
   */
  readiness?: IntegrationReadiness | null;
}

/** Etapas de prontidão de uma integração, calculadas no servidor (sem nunca expor credenciais). */
export interface IntegrationReadiness {
  provider_key: string;
  source: 'backend';
  verified_at: string;
  /** 1. Existe registo em public.ai_integrations. */
  registered: boolean;
  is_active: boolean;
  /** 2. Há credencial disponível no servidor (cofre encriptado ou variável de ambiente). */
  credential_configured: boolean;
  credential_source: 'encrypted_vault' | 'server_env' | 'none';
  /** 3. Último teste de ligação feito no servidor e gravado no Supabase. */
  connection_test_status: 'ok' | 'warning' | 'error' | null;
  connection_tested_at: string | null;
  connection_test_message: string | null;
  /** 4. Última geração real (execução live_api com sucesso) registada em ai_task_runs. */
  generation_validated_at: string | null;
  /** Resumo: só "generation_validated" ou "connection_ok" permitem execuções reais. */
  stage:
    | 'not_registered'
    | 'disabled'
    | 'no_credential'
    | 'credential_untested'
    | 'connection_failed'
    | 'connection_ok'
    | 'generation_validated';
}

export interface OperationalTaskRecord {
  task_id: string;
  mission_id: string;
  step_order: number;
  title: string;
  assigned_agent_key: AgentKey;
  skill_key: string;
  status: OperationalExecutionStatus;
  execution_mode: AgentAutonomyMode;
  risk_level: RiskLevel;
  requires_approval: boolean;
  approval_level: ApprovalLevelCode;
  estimated_cost_cents: number;
  actual_cost_cents: number;
  currency: GrowthOsCurrency;
  input_summary: string;
  output_summary: string;
  structured_output: Record<string, unknown>;
  auditor_verdict: string;
  finance_verdict: string;
  started_at: string | null;
  completed_at: string | null;
}

export interface OperationalTaskRunRecord {
  run_id: string;
  task_id: string;
  mission_id: string;
  mission_title: string;
  agent_key: AgentKey;
  skill_key: string;
  correlation_id: string;
  idempotency_key: string;
  execution_mode: AgentAutonomyMode;
  adapter_mode: AdapterMode;
  status: OperationalExecutionStatus;
  model_provider: string;
  model_name: string;
  prompt_tokens: number;
  completion_tokens: number;
  raw_cost_usd_micros: number;
  cost_source: 'measured' | 'estimated' | 'hybrid';
  latency_ms: number;
  sanitized_input: Record<string, unknown>;
  sanitized_output: Record<string, unknown>;
  audit_notes: string;
  error_message: string | null;
  created_at: string;
}

export interface OperationalApprovalRecord {
  approval_id: string;
  task_id: string;
  mission_id: string;
  mission_title: string;
  title: string;
  requested_by_agent_key: AgentKey;
  approval_level: ApprovalLevelCode;
  risk_level: RiskLevel;
  category:
    | 'campaign_launch'
    | 'budget_allocation'
    | 'b2b_outreach'
    | 'affiliate_offer'
    | 'content_publish'
    | 'mission_deliverable'
    | 'ab_campaign_activation'
    | 'creative_asset';
  status: OperationalExecutionStatus;
  estimated_impact: string;
  financial_impact_cents: number;
  currency: GrowthOsCurrency;
  diff_summary: string;
  deliverable_preview: Record<string, unknown>;
  auditor_notes: string;
  decision_notes: string | null;
  decided_by_email: string | null;
  requested_at: string;
  decided_at: string | null;
}

export type TechnicalMeasurementStatus =
  | 'verified_ok'
  | 'verified_warning'
  | 'verified_critical'
  | 'unavailable';

export interface TechnicalEvidenceMetric {
  metric_key: string;
  category:
    | 'infrastructure_performance'
    | 'security_headers'
    | 'seo_onpage_mobile'
    | 'conversion_rgpd';
  label: string;
  status: TechnicalMeasurementStatus;
  measured_value: string;
  benchmark_note: string;
}

export interface TechnicalDiagnosticEvidence {
  inspected_url: string;
  final_url: string;
  collected_at: string;
  collection_status: 'verified_live' | 'partial_or_blocked' | 'unavailable';
  http_status: number | null;
  response_time_ms: number | null;
  redirect_hops: number;
  https_verified: boolean;
  response_bytes_read: number;
  technical_health_score: number | null;
  metrics: TechnicalEvidenceMetric[];
  sanitized_page_signals: {
    title_text: string | null;
    title_length: number;
    meta_description_text: string | null;
    meta_description_length: number;
    has_viewport_meta: boolean;
    h1_count: number;
    first_h1_text: string | null;
    h2_count: number;
    canonical_url: string | null;
    has_opengraph: boolean;
    has_json_ld_schema: boolean;
    has_whatsapp_cta: boolean;
    has_phone_cta: boolean;
    forms_count: number;
    has_privacy_policy_link: boolean;
    has_cookie_consent_signal: boolean;
  } | null;
  security_headers: {
    strict_transport_security: boolean;
    content_security_policy: boolean;
    x_frame_options: boolean;
    x_content_type_options: boolean;
    referrer_policy: boolean;
  } | null;
  unavailability_reason: string | null;
}

export interface CommercialActionStep {
  step_number: number;
  horizon_label: string;
  title: string;
  description: string;
  expected_operational_impact: string;
}

export interface StructuredCommercialDiagnostic {
  client_company: string;
  client_sector: string;
  inspected_url: string | null;
  maturity_score: number;
  maturity_level_label: string;
  executive_summary: string;
  verified_measurements: string[];
  unavailable_data_notes: string[];
  commercial_hypotheses: string[];
  strategic_recommendations: string[];
  action_plan: CommercialActionStep[];
  proposed_umbulab_service: {
    service_name: string;
    scope_summary: string;
    suggested_investment_note: string;
    delivery_timeline_note: string;
  };
  human_review: {
    reviewed_by_admin: boolean;
    reviewer_email: string | null;
    reviewed_at: string | null;
    editorial_notes: string | null;
  };
}

export interface OperationalMissionDeliverable {
  deliverable_id: string;
  title: string;
  produced_by_agent: AgentKey;
  category: 'research_matrix' | 'viability_scorecard' | 'positioning_copy' | 'quality_audit' | 'executive_plan';
  summary: string;
  verified_facts: string[];
  unavailable_data?: string[];
  hypotheses: string[];
  recommendations: string[];
  technical_evidence?: TechnicalDiagnosticEvidence | null;
  structured_diagnostic?: StructuredCommercialDiagnostic | null;
}

export interface OperationalMissionRecord {
  mission_id: string;
  code: string;
  title: string;
  objective: string;
  coordinator_agent_key: AgentKey;
  status: OperationalExecutionStatus;
  priority: 'low' | 'medium' | 'high' | 'critical';
  execution_mode: AgentAutonomyMode;
  adapter_mode: AdapterMode;
  market: GrowthOsMarket;
  budget_cap_cents: number;
  budget_reserved_cents: number;
  budget_used_cents: number;
  raw_cost_usd_micros?: number;
  currency: GrowthOsCurrency;
  reservation_id: string | null;
  target_url?: string | null;
  client_company?: string | null;
  persistence_status?: 'synced_supabase' | 'local_only' | 'sync_error';
  persistence_error?: string | null;
  consolidated_summary: string | null;
  deliverables: OperationalMissionDeliverable[];
  tasks: OperationalTaskRecord[];
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  is_demo_data: boolean;
}

export interface OperationalOpportunityRecord {
  opportunity_id: string;
  mission_id: string | null;
  title: string;
  channel: DemoOpportunityItem['channel'] | 'Produto Digital / Serviços B2B' | string;
  market: GrowthOsMarket;
  currency: GrowthOsCurrency;
  estimated_ticket_cents: number;
  estimated_margin_pct: number;
  confidence_score: number;
  intent_score: number;
  roi_potential_score: number;
  viability_label: string;
  verified_facts_note: string;
  hypothesis_note: string;
  compliance_basis: string;
  recommended_action: string;
  discovered_by_agent: AgentKey;
  status: 'new' | 'analyzing' | 'validated' | 'converted_to_mission' | 'discarded';
  risk_level: RiskLevel;
  is_demo_data: boolean;
  created_at: string;
}

export interface OperationalBudgetEnvelope {
  budget_id: string;
  code: string;
  scope_label: string;
  scope_type?: string;
  scope_id?: string;
  period_start?: string;
  period_end?: string;
  currency: GrowthOsCurrency;
  limit_cents: number;
  reserved_cents: number;
  settled_cents: number;
  confirmed_external_cents?: number;
  alert_threshold_pct: number;
  hard_stop: boolean;
  notes?: string;
  is_demo_data: boolean;
  updated_at: string;
}

export interface OperationalCashflowEntry {
  entry_id: string;
  description: string;
  direction: 'inflow' | 'outflow';
  category: string;
  counterparty: string;
  currency: GrowthOsCurrency;
  amount_cents: number;
  competence_date: string;
  cash_date: string | null;
  settlement_state: 'projected' | 'pending' | 'settled' | 'reversed';
  linked_mission_id: string | null;
  reversed_from_id: string | null;
  reference_doc?: string | null;
  is_simulated_settlement?: boolean;
  immutable_rule_note: string;
  is_demo_data: boolean;
}

export interface OperationalSystemControls {
  pause_new_executions: boolean;
  paused_agent_keys: AgentKey[];
  default_adapter_mode: 'auto' | AdapterMode;
  emergency_reason: string | null;
  persistence_driver: 'supabase_backend' | 'local_operational_store';
  updated_at: string;
}

export type CoordinatorIntentType =
  | 'propose_mission'
  | 'confirm_pending'
  | 'cancel_pending'
  | 'modify_pending'
  | 'query_finance'
  | 'query_status'
  | 'informative_question';

export type CoordinatorMissionCategory =
  | 'b2b_prospecting'
  | 'digital_diagnostic'
  | 'market_research'
  | 'seo_content'
  | 'ab_campaign_plan';

export type CoordinatorLifecycleStage =
  | 'idle'
  | 'plan_prepared'
  | 'awaiting_confirmation'
  | 'persisted_draft'
  | 'mission_authorized'
  | 'mission_running'
  | 'execution_blocked'
  | 'mission_completed'
  | 'awaiting_human_approval'
  | 'cancelled';

export interface CoordinatorPendingPlan {
  plan_id: string;
  category: CoordinatorMissionCategory;
  category_label: string;
  title: string;
  objective: string;
  market: GrowthOsMarket;
  locations: string[];
  target_url: string | null;
  client_company: string | null;
  /** Setor B2B (chave OSM) inferido do pedido original do administrador. */
  b2b_sector?: string;
  selected_agents: AgentKey[];
  currency: GrowthOsCurrency;
  budget_cap_cents: number;
  execution_mode: AgentAutonomyMode;
  missing_dependencies: string[];
  can_execute_live_external_lookup: boolean;
  supported_stage_note: string;
  requires_additional_financial_authorization: boolean;
  financial_authorization_granted: boolean;
  lifecycle_stage: CoordinatorLifecycleStage;
  created_at: string;
  updated_at: string;
}

export interface CoordinatorConversationSession {
  session_id: string;
  active_objective: string | null;
  market: GrowthOsMarket;
  locations: string[];
  selected_agents: AgentKey[];
  available_parameters: Record<string, string>;
  missing_data: string[];
  pending_plan: CoordinatorPendingPlan | null;
  confirmation_pending: boolean;
  last_mission_id: string | null;
  last_mission_code: string | null;
  last_mission_stage: CoordinatorLifecycleStage;
  updated_at: string;
}

export interface CoordinatorConversationMessage {
  message_id: string;
  sender: 'admin' | 'ops_director' | 'specialist_agent';
  agent_key: AgentKey;
  speaker_label: string;
  text: string;
  spoken_text?: string;
  intent_classified?: CoordinatorIntentType;
  lifecycle_stage?: CoordinatorLifecycleStage;
  pending_plan_snapshot?: CoordinatorPendingPlan | null;
  suggested_mission_title?: string;
  created_mission_id?: string;
  created_mission_code?: string;
  persistence_verified?: boolean;
  error_code?: string | null;
  timestamp: string;
}

export interface OperationalAbCampaignRecord {
  campaign_id: string;
  title: string;
  objective: string;
  target_audience: string;
  channel: string;
  market: GrowthOsMarket;
  currency: GrowthOsCurrency;
  planned_budget_cap_cents: number;
  period_days?: number;
  duration_days: number;
  variant_a_summary: string;
  variant_b_summary: string;
  primary_metric_label: string;
  risk_level: RiskLevel;
  status_label: string;
  approval_gate_note: string;
  is_draft_without_external_api: boolean;
  is_demo_data: boolean;
  created_at: string;
}

export interface OperationalCreativeAssetRecord {
  asset_id: string;
  title: string;
  content_type: string;
  objective: string;
  target_audience: string;
  target_channel: string;
  locale: GrowthOsLocale;
  tone: string;
  product_service?: string;
  format?: string;
  cta_label?: string;
  call_to_action: string;
  generated_text: string;
  brand_tokens_used?: string[];
  brief_summary?: string;
  compliance_check_note: string;
  risk_level: RiskLevel;
  status_label:
    | 'Rascunho Editável'
    | 'Enviado para Aprovação'
    | 'Aprovado'
    | 'Modelo Fictício (Não Publicado)'
    | 'draft'
    | 'awaiting_approval'
    | 'approved';
  adapter_mode?: AdapterMode;
  is_demo_data: boolean;
  created_at: string;
}

export interface GrowthOsOperationalState {
  system_controls: OperationalSystemControls;
  onboarding_dismissed?: boolean;
  agents: OperationalAgentConfig[];
  integrations: OperationalIntegrationRecord[];
  missions: OperationalMissionRecord[];
  task_runs: OperationalTaskRunRecord[];
  approvals: OperationalApprovalRecord[];
  opportunities: OperationalOpportunityRecord[];
  ab_campaigns: OperationalAbCampaignRecord[];
  creative_assets: OperationalCreativeAssetRecord[];
  budgets: OperationalBudgetEnvelope[];
  cashflow_entries: OperationalCashflowEntry[];
  journal_entries: DemoDoubleEntryJournal[];
  coordinator_messages: CoordinatorConversationMessage[];
  coordinator_session?: CoordinatorConversationSession;
}



// =============================================================================
// PROSPEÇÃO B2B (b2b_prospector) — leads reais persistidos em public.ai_opportunities
// =============================================================================

export interface B2bLeadSignals {
  kind: 'b2b_company';
  source: 'openstreetmap' | 'overture_maps' | 'foursquare_os_places';
  sources?: Array<{ source: 'openstreetmap' | 'overture_maps' | 'foursquare_os_places'; ref: string; url: string | null; fetched_at: string; license: string; confidence: number | null }>;
  website_kind?: 'own' | 'social_only' | 'aggregator' | 'not_identified';
  social?: string | null;
  opportunity_tags?: string[];
  campaign_codes?: string[];
  cnpj_validation?: {
    cnpj: string;
    razao_social: string | null;
    nome_fantasia: string | null;
    situacao_cadastral: string | null;
    data_inicio_atividade: string | null;
    cnae_principal: string | null;
    porte: string | null;
    opcao_pelo_simples: boolean | null;
    opcao_pelo_mei: boolean | null;
    municipio: string | null;
    uf: string | null;
    source: string;
    validated_at: string;
    city_matches_lead: boolean;
    note: string;
  };
  source_ref: string;
  source_url: string;
  fetched_at: string;
  name: string;
  category: string;
  sector_key: string;
  city: string | null;
  address: string | null;
  lat: number;
  lon: number;
  distance_km: number;
  website: string | null;
  phone: string | null;
  email: string | null;
  evidence: string[];
  qualification: { score: number; reasons: string[]; service_fit: string };
  next_action: string;
  country: 'PT' | 'BR';
  service: string;
  search_id: string;
  pipeline_stage?: 'identified' | 'diagnostic_ready' | 'outreach_draft' | 'ready_to_contact' | 'contacted';
  diagnostic_mission_code?: string;
  diagnostic_summary?: string;
  diagnostic_report?: B2bLeadDiagnosticReport;
  outreach?: {
    text: string;
    language: 'pt-PT' | 'pt-BR';
    status: 'draft_pending_approval' | 'approved_not_sent' | 'rejected';
    prepared_by_agent: 'b2b_prospector';
    prepared_at: string;
    generation: 'template_factual' | 'llm';
    sent: false;
    reviewed_by?: string;
    reviewed_at?: string;
    contacted?: { channel: 'email' | 'whatsapp' | 'phone' | 'in_person'; at: string; by: string; note: string | null; manual: true };
  };
}

/** Resumo legível do Diagnóstico Digital de um lead (api/_growth_os/leadDiagnostic.ts). */
export interface B2bLeadDiagnosticReport {
  mission_code: string | null;
  generated_at: string;
  basis: 'technical_evidence' | 'public_presence';
  inspected_url: string | null;
  presence_kind: 'own' | 'social_only' | 'aggregator' | 'not_identified';
  platform_label: string | null;
  technical_score: number | null;
  collected_at: string | null;
  headline: string;
  findings: Array<{ level: 'ok' | 'warning' | 'critical' | 'info'; text: string }>;
  opportunities: string[];
  outreach_points: string[];
}

export interface B2bLeadRecord {
  id: string;
  title: string;
  status: 'identified' | 'evaluating' | 'approved_for_action' | 'in_execution' | 'archived' | 'discarded';
  potential_score: number;
  raw_signals: B2bLeadSignals;
  created_at: string;
  updated_at?: string;
  duplicate?: boolean;
}

export interface B2bSearchInput {
  country: 'PT' | 'BR';
  region?: string;
  city: string;
  radius_km: number;
  sector: string;
  max_results: number;
  service: string;
}

export interface B2bSearchStats {
  returned_by_source: number;
  excluded_outside_radius: number;
  excluded_other_sector: number;
  excluded_duplicates: number;
  kept: number;
}

export interface B2bSearchResponse {
  source?: 'openstreetmap' | 'overture_maps' | 'foursquare_os_places';
  cache: 'none' | 'memory' | 'supabase';
  search_id: string | null;
  searched_at: string | null;
  center: { lat: number; lon: number; display_name: string } | null;
  stats: B2bSearchStats | null;
  params: B2bSearchInput;
  source_note: string;
  timing: { total_ms: number; geocode_ms?: number; overpass_ms?: number; persist_ms?: number; geocode_cached?: boolean; overpass_endpoint?: string | null };
  leads: B2bLeadRecord[];
}

export interface B2bSearchHistoryItem {
  search_id: string;
  at: string;
  params: B2bSearchInput | null;
  stats: B2bSearchStats | null;
  leads: number;
}

// =============================================================================
// COMÉRCIO DIGITAL (affiliate_ecom) — produtos importados com proveniência (ai_opportunities)
// =============================================================================

export type CommerceStage = 'found' | 'affiliation_available' | 'affiliation_authorized' | 'ready_for_promotion' | 'sale_proven';

export interface CommerceScoringPart {
  criterion: string;
  label: string;
  value: number | null;
  weight: number;
  explanation: string;
}

export interface CommerceProductSignals {
  kind: 'commerce_product';
  name: string;
  platform: string;
  product_url: string;
  model: 'infoproduct_affiliate' | 'dropshipping' | 'resale';
  currency: 'EUR' | 'BRL' | 'USD';
  sale_price: number | null;
  commission_pct?: number | null;
  supplier?: string | null;
  supplier_cost?: number | null;
  shipping_cost?: number | null;
  shipping_days?: number | null;
  destination?: 'PT' | 'BR';
  category?: string | null;
  stage: CommerceStage;
  demand_signal?: number | null;
  competition_level?: number | null;
  rating?: number | null;
  evidence_note?: string | null;
  provenance: { source: 'user_import'; source_label: string; import_id: string; imported_at: string; imported_by: string };
  scoring: {
    score: number | null;
    coverage_pct: number;
    parts: CommerceScoringPart[];
    economics: { kind: 'commission' | 'margin'; unit_profit: number | null; margin_pct: number | null; confidence: string; notes: string[] };
    weights: Record<string, number>;
    computed_at: string;
  };
  planning_mission_code?: string;
  campaign_codes?: string[];
  sale_evidence?: { text: string; recorded_by: string; recorded_at: string };
  /** Link de afiliado do próprio Luis; a ligação rastreada umbulab.com/r/<affiliate_code> redireciona para ele. */
  affiliate_link?: string | null;
  affiliate_code?: string;
  /** Outros links de divulgação do produto (aula grátis, mini curso…), cada um com ligação curta umbulab.com/r/<código>/<canal>/<key>. */
  affiliate_links?: Array<{ key: string; label: string; url: string }>;
  commissions?: AffiliateCommission[];
}

export interface AffiliateCommission {
  cashflow_entry_id: string;
  amount_cents: number;
  currency: 'EUR' | 'BRL' | 'USD';
  status: 'pending' | 'settled';
  evidence: string;
  recorded_at: string;
  recorded_by: string;
}

export interface AffiliateClickStats {
  total: number;
  last_7d: number;
  by_channel: Record<string, number>;
  /** Cliques por link: "main" = link principal; os outros pela key. */
  by_link?: Record<string, number>;
  last_click_at: string | null;
}

export interface CommerceProductRecord {
  id: string;
  title: string;
  status: string;
  potential_score: number;
  raw_signals: CommerceProductSignals;
  created_at: string;
  updated_at?: string;
  click_stats?: AffiliateClickStats;
}

export interface CommerceConnector {
  key: string;
  label: string;
  model: string;
  status: 'awaiting_connection';
  requirement: string;
}

// =============================================================================
// CAMPANHAS (Bloco D) — pacotes persistidos em ai_missions/ai_tasks/ai_approvals
// =============================================================================

export type CampaignChannelKey = 'meta_facebook' | 'meta_instagram' | 'google_search' | 'email' | 'whatsapp';

export interface CampaignOptionsInput {
  channels: CampaignChannelKey[];
  objective: 'leads' | 'sales' | 'traffic' | 'awareness';
  monthly_budget_cents: number;
  landing_url?: string;
  image_urls?: string[];
  market?: 'PT' | 'BR';
}

export interface CampaignStepRecord {
  id: string;
  mission_id: string;
  task_key: string;
  title: string;
  description: string;
  assigned_agent: string;
  status: string;
  input_payload: { input_summary?: string; sources_used?: string[]; generation?: string };
  output_payload: Record<string, any> | null;
}

export interface CampaignRecord {
  id: string;
  code: string;
  title: string;
  objective: string;
  status: string;
  assigned_agents: string[];
  currency_code: string;
  result_summary: string | null;
  created_at: string;
  updated_at: string;
  metadata: {
    kind: 'campaign';
    campaign_kind: 'lead' | 'product';
    opportunity_id: string;
    opportunity_title: string;
    options: { market: 'PT' | 'BR'; channels: CampaignChannelKey[]; objective: string; monthly_budget_cents: number; currency: string; landing_url: string; image_urls: string[] };
    generation: string;
    generation_note: string;
    publication_state: 'draft_pending_approval' | 'approved_not_published' | 'rejected';
    connectors: Array<{ key: string; label: string; channels: string[]; status: string; requirement: string }>;
    results: { impressions: number | null; clicks: number | null; leads: number | null; sales: number | null; note: string };
    decision?: { decision: string; notes: string | null; by: string; at: string };
  };
  steps: CampaignStepRecord[];
  approval: { id: string; status: 'pending' | 'approved' | 'rejected' | 'cancelled'; action_summary: string; risk_level: string; decision_notes: string | null; decided_at: string | null } | null;
  voice_summary: string;
}
