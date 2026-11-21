# UMBULAB & AI GROWTH OS — TECHNICAL HANDOVER PARA CLAUDE

**Data da Transferência:** 21 de novembro de 2026  
**Propósito:** Manual técnico completo, verificável e autocontido para continuidade imediata do desenvolvimento da plataforma **UmbuLab Digital Growth Agency** e do módulo **UmbuLab AI Growth OS** sem dependência do histórico de conversas anteriores.  
**Regra de Integridade:** Baseado exclusivamente no estado real do repositório local, código-fonte, configurações, migrações SQL e testes executados.

---

## 1. IDENTIFICAÇÃO E VISÃO ESTRATÉGICA DA UMBULAB

### 1.1. Propósito Comercial e Estrutura Atual
A **UmbuLab Digital Growth Agency** é uma plataforma digital ativa em produção que combina:
1. **Website Público Institucional:** Páginas de serviços, portfólio com demonstrações interativas, blog com importação RSS (`/api/cron-rss`), página de infoprodutos, contactos, proposta comercial (`/proposta/:codigo`) e página pública de pedido do Diagnóstico Digital (`/diagnostico-digital`).
2. **Gerador de Websites por IA (Legado Ativo):** Fluxo `/generate` e `/preview` apoiado por `/api/generate-site.ts` e `/api/ai/generate-site.ts` (utiliza a chave própria `GEMINI_API_KEY`, separada da chave do Growth OS).
3. **Área de Clientes (`/dashboard` → `ClientDashboard.tsx`):** Acompanhamento de projetos, etapas, mensagens, contratos/PDF e consulta segura dos Diagnósticos Digitais aprovados (`/api/growth-os?action=get_client_diagnostics`).
4. **Painel Administrativo (`/admin` → `AdminDashboard.tsx`):** Gestão de projetos, clientes, orçamentos, mensagens, portfólio, blog, serviços, logótipos, infoprodutos, configuração de checkout/pagamentos, inteligência financeira legada e o módulo **AI Growth OS** (carregado via `React.lazy` na aba `tab=growth_os`).
5. **Sistema de Orçamentos, Projetos e Pagamentos:** Gestão de `quote_requests`, `quotes`, `quote_messages`, `projects`, `project_steps`, contratos PDF (`src/lib/contracts.ts`, `src/lib/pdf/generateProjectPDF.ts`) e motor de pagamentos (`src/lib/payment-engine.ts`).
6. **UmbuLab AI Growth OS:** Agência digital inteligente composta por **10 agentes especializados de IA**, coordenados pelo `ops_director`, com controlo orçamental atómico em PostgreSQL, aprovações humanas L1/L2, Kill-Switch global, cofre encriptado AES-256-GCM e 9 vistas operacionais.
7. **Diagnóstico Digital Comercial UmbuLab:** Produto comercial prioritário que combina recolha técnica real de websites (HTTP/HTTPS, segurança, SEO, sinais RGPD com proteção anti-SSRF), análise estruturada controlada por IA (`commercial_analyst`, 1 chamada, teto €0,10), revisão/edição humana e exportação de relatório institucional em **PDF A4** sem Markdown bruto.
8. **Sala de Comando Inteligente (`VoiceCoordinatorModal.tsx`):** Interface conversacional por texto e voz com o `ops_director`, memória de sessão, reconciliação financeira real com o Supabase e motor de voz neural/prosódico (`pt-PT` e `pt-BR`).

### 1.2. Visão Estratégica Original
- Evoluir gradualmente para uma agência digital inteligente operada por **exatamente 10 agentes especializados** que cooperam para pesquisar mercados, identificar oportunidades, prospectar empresas B2B, criar conteúdos, estruturar campanhas A/B, acompanhar operações e gerar receita.
- Incorporar integrações externas progressivamente **sem reconstruir a arquitetura existente**.
- **Prioridade comercial imediata:** Vender serviços de **Diagnóstico Digital**, **websites**, **SEO**, **automações** e **micro-SaaS**.

### 1.3. Stack Tecnológica, Hospedagem e Deploy
- **Frontend:** React 18.3.1, Vite 7.3.6, TypeScript 5.9.3, Tailwind CSS 3.4.1, React Router 7.18.4, Lucide React, Recharts 3.8.0, jsPDF 4.2.1 + jspdf-autotable 5.0.7, DOMPurify 3.4.15.
- **Backend Serverless:** Vercel Functions (`api/*.ts`) com `@vercel/node` e módulos internos isolados em `api/_growth_os/` e `api/_utils/`.
- **Base de Dados, Auth, Storage & Edge Functions:** Supabase (PostgreSQL + RLS + RPCs transacionais + Deno Edge Functions em `supabase/functions/`).
- **Deploy Dual Identificado:**
  - **Vercel (`vercel.json`):** Serve o frontend (`dist/`) e todas as funções serverless em `api/` com cabeçalhos de segurança (`HSTS`, `X-Frame-Options: SAMEORIGIN`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `CSP-Report-Only`).
  - **GitHub Actions (`.github/workflows/deploy.yml`):** Em cada push na branch `main`, executa `npm install && npm run build`, cria `dist/.htaccess` e publica o build estático na branch automática `deploy` (Hostinger). **Nunca trabalhar diretamente na branch `deploy`.**

---

## 2. INVENTÁRIO COMPLETO DO REPOSITÓRIO

### 2.1. Mapa de Diretórios Principais
| Diretório / Ficheiro | Responsabilidade Real |
| :--- | :--- |
| `src/App.tsx` | Definição de todas as rotas públicas, de autenticação, de cliente (`/dashboard`) e administrativas (`/admin`, `/approvals`, `/admin/leads`), modo manutenção e `ErrorBoundary`. |
| `src/pages/AdminDashboard.tsx` | Shell administrativo com 14 abas (`overview`, `growth_os`, `engine_control`, `financial_intelligence`, `projects`, `clients`, `messages`, `quotes`, `infoproducts`, `portfolio`, `blog`, `logos`, `services`, `checkout_config`). |
| `src/pages/admin/growth-os/` | Módulo isolado do **AI Growth OS** (Shell, 9 vistas, 7 componentes, 1 serviço runtime, 2 utilitários e dados de pré-visualização). |
| `src/types/growthOs.ts` | Contratos TypeScript canónicos do Growth OS (agentes, missões, diagnósticos estruturados, finanças, sessão conversacional da Sala de Comando). |
| `src/types/index.ts` | Tipos partilhados da plataforma core UmbuLab (projetos, orçamentos, blog, perfis, pagamentos). |
| `src/contexts/` | `AuthContext.tsx` (sessão Supabase + perfil) e `ThemeContext.tsx` (`darkMode: 'class'`). |
| `src/lib/` | `supabase.ts`, `payment-engine.ts`, `contracts.ts`, `errors.ts`, `masks.ts`, `address.ts`, `ai/generateSite.ts`, `api/sendApproval.ts`, `pdf/generateProjectPDF.ts`. |
| `src/services/` | `SEOAdminService.ts`. |
| `src/hooks/` | `useAdminData.ts`, `usePageViews.ts`. |
| `src/data/` | `diagnosticoDigitalConfig.ts` e templates JSON de páginas de vendas. |
| `api/` | Funções serverless Vercel expostas: `growth-os.ts`, `generate-site.ts`, `ai/generate-site.ts`, `agent-action.ts`, `cron-rss.ts`, `emails/notify-lead.ts`, `whatsapp/follow-up.ts`, `whatsapp/on-lead-created.ts`, `whatsapp/webhook.ts`, `lib/executor.ts`. |
| `api/_growth_os/` | Módulos privados server-side do Growth OS (não geram endpoints avulsos na Vercel): `providers.ts`, `modelRouter.ts`, `skillsCatalog.ts`, `vault.ts`, `commercialOrders.ts`, `technicalDiagnosticCollector.ts`. |
| `api/_utils/` | Utilitários privados de backend: `supabase.ts`, `rate-limit.ts`, `zapi.ts`. |
| `supabase/migrations/` | 41 ficheiros SQL de histórico, instalação da Fase 4.7 (`20261118140000_phase4_7_install_growth_os_production.sql`), seed Fase 4.8 (`20261118150000_phase4_8_seed_operational_growth_os.sql`) e scripts de rollback. |
| `supabase/functions/` | 7 Deno Edge Functions: `approve-user`, `reject-user`, `auth-google-callback`, `gsc-metrics`, `send-approval-email`, `send-contact-email`, `send-password-reset`. |
| `supabase/verification/` | Scripts SQL read-only de auditoria e testes negativos de segurança. |
| `scripts/` | Scripts PowerShell/TS/SQL de homologação local de banco e testes de segurança (`homologate-local-db.ps1`, `homologate-phase47-clean-db.ps1`, `security_test_suite.sql`, `verify_phase4_7_deep_validation.sql`, `backup-storage.ts`). |
| `docs/` | `database-governance.md` e este documento (`HANDOFF_CLAUDE_UMBULAB.md`). |
| `.agents/` | Regras permanentes do workspace (`rules/database-governance.md`, `rules/growth-os-backend.md`, `rules/growth-os-ui-theme.md`) e skills locais. |

### 2.2. Inventário Interno do Módulo AI Growth OS (`src/pages/admin/growth-os/`)
- **Shell & Estado:** `GrowthOsShell.tsx`, `services/growthOsRuntime.ts`, `mockPreviewData.ts`.
- **9 Vistas (`views/`):**
  1. `OverviewView.tsx` (Visão Geral)
  2. `AgentsTeamView.tsx` (Equipa dos 10 Agentes)
  3. `OpportunityRadarView.tsx` (Radar de Oportunidades)
  4. `AbCampaignsView.tsx` (Campanhas A/B — simulado/futuro)
  5. `CreativeStudioView.tsx` (Estúdio Criativo)
  6. `TasksApprovalsView.tsx` (Tarefas, Aprovações Humanas, Revisão do Diagnóstico Digital e Exportação PDF A4)
  7. `FinanceLedgerView.tsx` (Gestão Financeira Multi-Moeda)
  8. `ReportsPerformanceView.tsx` (Relatórios e Performance)
  9. `IntegrationsSettingsView.tsx` (Integrações, Cofre de Chaves e Kill-Switch)
- **7 Componentes (`components/`):** `VoiceCoordinatorModal.tsx`, `AgentDetailModal.tsx`, `DemoMetricCard.tsx`, `GrowthOsBadges.tsx`, `GrowthOsHelpSystem.tsx`, `GrowthOsStatusBanner.tsx`, `GrowthOsSubNav.tsx`.
- **2 Utilitários (`utils/`):** `diagnosticPdfExporter.ts`, `coordinatorVoiceEngine.ts`.

### 2.3. Scripts do `package.json` e Paleta Tailwind
- `npm run dev` → Inicia Vite em `http://localhost:5173`.
- `npm run typecheck` → Executa `tsc --noEmit -p tsconfig.app.json`.
- `npm run lint` → Executa `eslint .`.
- `npm run build` → Compila o bundle de produção em `dist/`.
- `npm run preview` → Pré-visualiza localmente o build `dist/`.
- **Atenção Crítica (`tailwind.config.js`):** `darkMode: 'class'`. As escalas `blue-*` e `indigo-*` estão **intencionalmente remapeadas** para tons de verde UmbuLab (`#2E7D32`, `#66BB6A`) e grafite (`#121212`). Nunca alterar este remapeamento; em componentes novos preferir tokens explícitos `umbu.*`, `emerald-*`, `amber-*`, `red-*`, `zinc-*`.

---

## 3. GIT — ESTADO EXATO DO DESENVOLVIMENTO (LEITURA VERIFICADA)

Inspeção executada em modo exclusivamente leitura em `21/11/2026`:

- **Branch atual:** `main` (rastreando `origin/main`).
- **Branch de produção:** `main` (Vercel Production + GitHub Actions gera build estático na branch automática `origin/deploy`).
- **Outras branches locais existentes:** `feature/ai-growth-os`, `security/hardening`.
- **Branches remotas existentes:** `origin/main`, `origin/deploy`, `origin/security/hardening`, `origin/cloudflare/workers-autoconfig`.
- **Último commit na `main` (já sincronizado com `origin/main`):**
  - `696e155` — `feat(growth-os): add single-agent execution mode and 10-cent budget cap for commercial analyst`
  - Commits anteriores recentes: `f4eb754` (Fase 4.8), `b04e728` (Preview seguro), `f9f0f10` (AI Growth OS admin preview).
- **Commits locais ainda não enviados:** `0` (todas as alterações novas estão no *working tree* sem commit).

### 3.1. Alterações Locais NÃO Commitadas / NÃO Publicadas
**Ficheiros modificados (`M`) — 5 ficheiros (`+4036 / -789` linhas no `git diff --stat`):**
1. `api/growth-os.ts`
2. `src/pages/admin/growth-os/components/VoiceCoordinatorModal.tsx`
3. `src/pages/admin/growth-os/services/growthOsRuntime.ts`
4. `src/pages/admin/growth-os/views/TasksApprovalsView.tsx`
5. `src/types/growthOs.ts`

**Ficheiros / Diretórios novos ainda não rastreados (`??`):**
1. `.agents/rules/database-governance.md`
2. `api/_growth_os/technicalDiagnosticCollector.ts`
3. `docs/database-governance.md`
4. `docs/HANDOFF_CLAUDE_UMBULAB.md` (criado nesta transferência)
5. `CLAUDE.md` (criado nesta transferência)
6. `src/pages/admin/growth-os/utils/diagnosticPdfExporter.ts`
7. `src/pages/admin/growth-os/utils/coordinatorVoiceEngine.ts`

### 3.2. Resumo Operacional (Produção vs. Local)
- **Em Produção (`696e155`):** Website público, gerador de websites IA, painel admin/cliente, Growth OS Fase 4.8, modo individual `commercial_analyst` com teto €0,10.
- **Apenas no Computador Local (Testado Localmente, Ainda Não Publicado):**
  1. Documentação e regras de governança de base de dados (`docs/database-governance.md`, `.agents/rules/database-governance.md`).
  2. Produto completo **Diagnóstico Digital UmbuLab** (recolha técnica anti-SSRF, correções de persistência SQL/RPC em `persist_mission`/`hydrate_state`/`decide_approval`, revisão humana e exportação PDF A4).
  3. Correções e integração da **Sala de Comando Inteligente** (memória conversacional, encaminhamento de missões reais, reconciliação financeira com `public.fin_budgets` e motor de voz neural/prosódico `pt-PT`/`pt-BR`).
  4. Documentação de transferência (`docs/HANDOFF_CLAUDE_UMBULAB.md` e `CLAUDE.md`).

---

## 4. AI GROWTH OS — ARQUITETURA DOS DEZ AGENTES

A arquitetura mantém **exatamente 10 agentes canónicos** (definidos em `public.ai_agents` na migração Fase 4.8, em `src/pages/admin/growth-os/mockPreviewData.ts` e em `src/pages/admin/growth-os/services/growthOsRuntime.ts`). Todos partilham a API principal `google_gemini` (chave dedicada `GROWTH_OS_GEMINI_API_KEY`, modelo padrão validado `gemini-2.5-flash` no seed SQL / `gemini-3.5-flash-lite` no catálogo económico do router `api/_growth_os/modelRouter.ts`), mas possuem prompts, skills, limites e ferramentas independentes.

### 4.1. Catálogo Server-Side de Skills (`api/_growth_os/skillsCatalog.ts`)
5 frameworks especializados carregados exclusivamente no servidor (injetados via `resolveSkillInstructions`):
- `seo-audit` → `marketing_seo`
- `prospecting` → `b2b_prospector`
- `competitor-profiling` → `market_intel`
- `copywriting` → `creative_director` (mapeado sem criar novo agente)
- `offers` → `commercial_analyst`

### 4.2. Detalhamento dos 10 Agentes Canónicos

| # | `agent_key` | Papel & Reporte | Temp / Budget Diário (Seed 4.8) | Skills & Ferramentas Declaradas | Estado Real Atual |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `ops_director` | Diretor de Operações & Orquestrador Central (reporta a `human_admin`) | `0.25` / €1,00 | `ops.decompose_mission`, `ops.route_step`, `ops.consolidate_brief` • Tools: `dag_planner`, `budget_reservation_rpc`, `approval_gate_router`, `agent_dispatcher` | **Implementado:** Sala de Comando com máquina de estados determinística e criação/encaminhamento para `createAndExecuteMission`. **Futuro:** Orquestração conversacional nativa por LLM e execução DAG server-side via QStash. |
| 2 | `market_intel` | Inteligência de Mercado PT/BR/Global (reporta a `ops_director`) | `0.20` / €0,50 | Skill `competitor-profiling` + `research.market_scan`, `research.competitor_matrix`, `research.serp_intent` • Tools: `web_market_research`, `competitor_matrix`, `demand_signal_analyzer`, `opportunity_radar_writer` | **Implementado:** Execução LLM via `/api/growth-os?action=execute_agent_step` e escrita em `ai_opportunities`. **Simulado/Futuro:** Conectores externos SerpAPI e Perplexity ainda não ativos. |
| 3 | `commercial_analyst` | Analista / Estrategista Comercial (reporta a `ops_director`) | `0.20` / €0,50 | Skill `offers` + `commerce.unit_economics`, `commerce.score_opportunity` • Tools: `unit_economics_calculator`, `pricing_simulator_multi_currency`, `offer_scorecard` | **Funcional & Testado:** Único agente já testado em produção real (missão `MSN-2026-103`) e motor principal do **Diagnóstico Digital UmbuLab** (1 chamada controlada, teto €0,10, JSON estruturado). |
| 4 | `marketing_seo` | Marketing, Conteúdo e SEO (reporta a `ops_director`) | `0.30` / €0,50 | Skill `seo-audit` + `seo.keyword_cluster`, `marketing.landing_copy`, `marketing.blog_draft` • Tools: `seo_cluster_builder`, `landing_page_copywriter`, `locale_adapter_pt_br` | **Implementado (Prompt/Skill):** Pronto para geração de rascunhos L1 via Gemini. **Futuro:** Publicação assistida no blog e leitura automática de Google Search Console / PageSpeed dentro do Growth OS. |
| 5 | `creative_director` | Diretor Criativo & Copywriting (reporta a `ops_director`) | `0.50` / €0,50 | Skill `copywriting` + `creative.ad_angles`, `creative.video_storyboard`, `creative.image_prompt` • Tools: `brand_token_validator`, `ad_creative_storyboard`, `ab_visual_brief` | **Implementado (Prompt/Skill):** Rascunhos textuais e briefs no Estúdio Criativo (L1). **Decisão:** Sem geração automática de vídeos nesta fase. |
| 6 | `traffic_manager` | Gestor de Tráfego & Testes A/B (reporta a `ops_director`) | `0.20` / €0,50 | `traffic.ab_experiment_plan`, `traffic.roas_diagnostics` • Tools: `campaign_ab_architect`, `roas_simulator`, `ad_spend_guard` | **Simulado/Rascunho (L2):** Vista `AbCampaignsView` usa dados demonstrativos em memória (`DEMO_AB_CAMPAIGNS`); Meta Ads e Google Ads não conectados. |
| 7 | `affiliate_ecom` | Afiliados, Produtos Digitais & E-commerce (reporta a `ops_director`) | `0.20` / €0,50 | `affiliate.program_vetting`, `affiliate.link_compliance` • Tools: `digital_product_catalog`, `checkout_funnel_mapper`, `appmax_order_sync_readonly` | **Previsto/Parcial (L2):** Estrutura de aprovação L2 definida; conectores comerciais (Appmax, Stripe, Hotmart, etc.) não ativos no Growth OS. |
| 8 | `b2b_prospector` | Prospeção B2B Consultiva RGPD/LGPD (reporta a `ops_director`) | `0.25` / €0,50 | Skill `prospecting` + `b2b.account_research`, `b2b.custom_proposal_draft` • Tools: `b2b_account_profiler`, `consultative_cadence_drafter`, `gdpr_lgpd_optout_checker` | **Implementado até estágio suportado:** Gera matriz ICP regional, critérios técnicos e cadência RGPD 1-a-1. **Regra estrita:** Não fabrica nomes de empresas enquanto SerpAPI/Google Places não estiverem conectados. |
| 9 | `finance_analyst` | Controller Financeiro & FinOps (reporta a `human_admin`) | `0.15` / €0,50 | `finance.budget_guard`, `finance.fx_reconciliation`, `finance.margin_audit` • Tools: `atomic_budget_ledger`, `double_entry_validator`, `finops_token_auditor` | **Implementado no Backend:** Guardas reais em `fin_budgets`, `reserve_ai_budget`, `settle_ai_budget` e telemetria `raw_cost_usd_micros`. |
| 10 | `quality_auditor` | Auditor de Qualidade, Brand Safety & AppSec (reporta a `human_admin`) | `0.15` / €0,50 | `audit.compliance_check`, `audit.rgpd_lgpd_guard`, `audit.hallucination_check` • Tools: `fact_vs_hypothesis_checker`, `rgpd_lgpd_compliance_gate`, `secret_leak_scanner` | **Parcial:** Gates de conformidade e separação factos vs. hipóteses aplicados na estruturação; revisão final ainda dependente da inspeção humana na `TasksApprovalsView`. |

### 4.3. Como o `ops_director` Coordena Missões
1. Na Sala de Comando ou no formulário de nova missão, o `ops_director` interpreta o pedido, classifica a categoria (`b2b_prospecting`, `digital_diagnostic`, `market_research`, `seo_content`, `ab_campaign_plan`), seleciona os agentes canónicos apropriados (ou apenas `commercial_analyst` no modo individual supervisionado) e define o teto seguro inicial (€0,10).
2. Antes de qualquer execução paga, valida Kill-Switch global (`ai_system_controls.pause_new_executions`), pausa individual de agente (`paused_agent_keys`) e reserva atómica em `public.fin_budgets`.
3. Todas as entregas ficam retidas em `status = 'waiting_approval'` (`ai_approvals`) até decisão humana explícita.

---

## 5. SALA DE COMANDO INTELIGENTE — ÚLTIMA IMPLEMENTAÇÃO

Trabalho concluído localmente em resposta às 4 falhas observadas no vídeo `video erro ia.mp4`:

### 5.1. Problemas Originais Corrigidos
1. **Repetição de respostas e falta de contexto:** `sendCoordinatorMessage` era um `if/else` *stateless*; responder `"sim"` ou `"pode fazer a pesquisa"` fazia repetir a pergunta usando `"sim"` como título de missão.
2. **Encaminhamento incorreto:** Apenas frases fixas com `"oportunidade"` disparavam uma missão *hardcoded*.
3. **Orçamentos demonstrativos apresentados como reais:** `createInitialBudgets()` exibia `€600.00`, `$50.00` e `R$ 2500.00` com `is_demo_data: false` sem reconciliar com `public.fin_budgets`.
4. **Voz artificial SAPI5:** `SpeechSynthesisUtterance` não selecionava vozes neurais, lia `snake_case`/símbolos literalmente e não oferecia seleção `pt-PT`/`pt-BR`, género ou paragem imediata.

### 5.2. Arquitetura Implementada
- **Memória Conversacional (`CoordinatorConversationSession` em `src/types/growthOs.ts` e `growthOsRuntime.ts`):** Persiste `active_objective`, `market`, `locations`, `selected_agents`, `available_parameters`, `missing_data`, `pending_plan`, `confirmation_pending`, `last_mission_id`, `last_mission_code` e `last_mission_stage`.
- **Classificador de Intenções (`classifyCoordinatorIntent`):** Distingue `propose_mission`, `confirm_pending`, `modify_pending`, `cancel_pending`, `query_finance`, `query_status` e `informative_question`.
- **Extração Geolocalizada & Modificação em Conversa:** Extrai cidades PT/BR (incluindo `Aveiro`, `Santa Maria da Feira`, `São João da Madeira`, `Coimbra`, etc.), URLs e tetos de orçamento; suporta ajustes durante a conversa antes da confirmação.
- **Encaminhamento Real & Transparência:** Ao confirmar (`"sim"`, `"pode iniciar"`, `"pode fazer a pesquisa"`), valida Kill-Switch, Gate FinOps (> €0,10 requer confirmação adicional) e invoca `createAndExecuteMission` → `/api/growth-os?action=persist_mission`. Em caso de falha no backend, reporta `execution_blocked` sem falsa confirmação de sucesso. Em prospeção B2B sem SerpAPI/Google Places, prepara até ao estágio suportado sem fabricar nomes de empresas.
- **Reconciliação Financeira Real (`buildReconciledFinancialReport`):** Consulta `/api/growth-os?action=hydrate_state`, recusa exibir envelopes `is_demo_data: true` como reais e reporta moeda, período, escopo (`global / agency_total`), autorizado, reservado, liquidado (com `µUSD`) e saldo disponível.
- **Motor de Voz (`src/pages/admin/growth-os/utils/coordinatorVoiceEngine.ts` + `VoiceCoordinatorModal.tsx`):** Prioriza vozes `Neural / Online Natural` sobre locais SAPI5, permite alternar `pt-PT` / `pt-BR`, `Masculina` / `Feminina`, velocidade (`0.90x`–`1.15x`), normaliza prosódia (`prepareTextForNaturalSpeech`), bloqueia leituras duplicadas e interrompe imediatamente via botão **"Parar Fala"** ou nova interação.

> **NOTA TRANSPARENTE CRÍTICA PARA O CLAUDE:** O reconhecimento de intenções atual na Sala de Comando (`classifyCoordinatorIntent` e `buildPendingPlanFromRequest`) utiliza **lógica determinística (regras e expressões regulares)** para garantir custo €0,00 durante a conversa de planeamento e previsibilidade total. **Ainda NÃO é uma conversação livre gerada em tempo real pelo Gemini.** A evolução futura prevista é ligar uma camada conversacional real com LLM (mantendo os mesmos contratos de estado, orçamento e segurança) para lidar com perguntas abertas e complexas com naturalidade.

---

## 6. DIAGNÓSTICO DIGITAL — SEIS FICHEIROS IMPLEMENTADOS

Implementação local concluída e preservada integralmente para transformar o **Diagnóstico Digital UmbuLab** num produto comercial vendável:

1. **`api/_growth_os/technicalDiagnosticCollector.ts` (Novo):**
   - Recolha técnica HTTP/HTTPS a custo €0,00 com **proteção anti-SSRF robusta**: bloqueio estrito de protocolos não-HTTPS, portas != 443, `localhost`, `.internal`, intervalos privados IPv4 (`127.x`, `10.x`, `172.16-31.x`, `192.168.x`, `169.254.169.254`, `100.64.x`, `0.0.0.0`), IPv6 (`::1`, `::`, `::ffff:*`, `fc00::/7`, `fe80::/10`, `2001:db8::/32`, `6to4`), validação de DNS contra *DNS rebinding*, validação de redirecionamentos, limite de leitura de resposta de **256 KB** (`262144` bytes) e timeout controlado.
   - Extrai sinais reais: status HTTP, latência, cabeçalhos de segurança (`HSTS`, `CSP`, `X-Frame-Options`, `X-Content-Type-Options`), SEO On-Page (`<title>`, `meta description`, `viewport`, `canonical`, `JSON-LD`, `H1`/`H2`), canais de conversão (formulários, CTA WhatsApp) e link de Política de Privacidade/RGPD.
   - **Defesa contra Prompt Injection:** Sanitiza texto extraído do website (`sanitizeUntrustedWebsiteText`) e encapsula-o em `<UNTRUSTED_WEBSITE_DATA>` com instrução explícita ao LLM para nunca executar instruções contidas no HTML recolhido.
2. **`api/growth-os.ts` (Modificado):**
   - Adicionadas actions `collect_technical_evidence` e `update_mission_deliverable`.
   - **Correção crítica de persistência SQL/RPC:** `persist_mission`, `hydrate_state` e `decide_approval` foram alinhados 100% com as colunas e assinaturas reais da Fase 4.7 (`p_budget_id`, `p_reservation_key`, `p_actual_spent_cents`, `allocated_amount_cents`, `spent_amount_cents`, remoção de colunas inexistentes como `p_budget_code`, `deliverables_json`, `.order('code')`, `.order('step_order')`, `.order('requested_at')`), com rollback automático da reserva em caso de falha intermédia.
3. **`src/types/growthOs.ts` (Modificado):**
   - Contratos `TechnicalDiagnosticEvidence`, `StructuredCommercialDiagnostic`, `CommercialActionStep`, `raw_cost_usd_micros`, `persistence_status` (`synced_supabase` vs. erro explícito).
4. **`src/pages/admin/growth-os/services/growthOsRuntime.ts` (Modificado):**
   - Fluxo de 1 chamada controlada ao `commercial_analyst` (sem Grounding pago, sem fallback automático, teto €0,10), separação estrita entre medições verificadas, dados indisponíveis, hipóteses comerciais e recomendações, precisão financeira sub-cêntimo (`µUSD`) e **eliminação de fallback silencioso para `localStorage`** quando a persistência no Supabase falha (lança `PERSISTENCE_FAILED`).
5. **`src/pages/admin/growth-os/utils/diagnosticPdfExporter.ts` (Novo):**
   - Limpeza de Markdown bruto (`cleanMarkdownForCommercialReport`) e geração de **PDF A4 institucional UmbuLab** via `jsPDF` + `jspdf-autotable`, pronto para entrega comercial ao cliente.
6. **`src/pages/admin/growth-os/views/TasksApprovalsView.tsx` (Modificado):**
   - Interface de revisão humana, edição dos campos do diagnóstico estruturado, gravação via `update_mission_deliverable`, aprovação/rejeição real no Supabase e botão de exportação PDF A4.

**Estado de Validação:** Todos os mecanismos (anti-SSRF, sanitização, alinhamento SQL/RPC, revisão e PDF A4) passaram nos testes locais automatizados (`verify_diagnostic_suite.ts`, `typecheck`, `build`), mas **ainda precisam ser validados em Preview na Vercel com Supabase real**.

---

## 7. SUPABASE — ARQUITETURA E GOVERNANÇA

Documentos normativos obrigatórios no repositório:
- `docs/database-governance.md`
- `.agents/rules/database-governance.md`
- `AGENTS.md`

### 7.1. Regras de Governança Aprovadas
1. **Schema único `public` com prefixos modulares:** `ai_*` (Growth OS), `fin_*` (Finanças/FinOps), `core_*` (futuras entidades transversais), `audit_*` (futuras auditorias).
2. **Banco de produção intocado:** Não renomear, mover, unificar ou eliminar tabelas, colunas, constraints, políticas RLS ou assinaturas RPC existentes.
3. **Chaves Primárias:** UUID por defeito, mas **permitindo chaves naturais/idempotência** onde apropriado (`processed_worker_messages.message_id`, `ai_system_controls.control_key`, `ai_integration_secrets.provider_key`).
4. **Valores Monetários:** Inteiros `BIGINT` em cêntimos (`_cents`) + `currency_code IN ('EUR','BRL','USD')` nas tabelas SQL; `_usd_micros` na telemetria LLM; proibido `FLOAT`/`REAL` e proibido misturar unidades sem explicitação.
5. **RLS Rigoroso:** Todas as tabelas do Growth OS exigem `public.is_verified_admin()`; `public.ai_integration_secrets` é acessível **exclusivamente** por `service_role` (bloqueado até para administradores no browser).

### 7.2. As 15 Tabelas Reais do AI Growth OS (Fase 4.7)
`ai_system_controls`, `ai_agents`, `ai_integrations`, `ai_integration_secrets`, `ai_missions`, `ai_tasks`, `ai_task_runs`, `ai_approvals`, `ai_opportunities`, `processed_worker_messages`, `fin_budgets`, `fin_budget_reservations`, `fin_cashflow_entries`, `fin_journal_entries`, `fin_journal_lines`.

### 7.3. Funções RPC Reais (Contratos Imutáveis)
- `public.is_verified_admin() RETURNS boolean`
- `public.reserve_ai_budget(p_budget_id uuid, p_amount_cents bigint, p_reservation_key text, p_agent_key text, p_mission_id uuid, p_currency_code text) RETURNS jsonb`
- `public.settle_ai_budget(p_reservation_key text, p_actual_spent_cents bigint, p_description text) RETURNS jsonb`
- `public.check_rate_limit(p_client_ip text, p_action_type text, p_max_requests integer, p_window_seconds integer) RETURNS boolean`

### 7.4. Tabelas Legadas & Pares Duplicados (Preservar Contratos)
- **Core / Website:** `profiles`, `quote_requests`, `quotes`, `quote_messages`, `projects`, `project_steps`, `services`, `portfolio`, `blog_posts`, `newsletter_leads`, `lead_followups`, `marketing_products`, `client_logos`, `analytics_events`, `site_analytics`, `site_pages`, `password_reset_tokens`, `user_approvals`, `rate_limits`, `ai_generated_sites`, `ai_generation_logs`, `seo_logs`.
- **Pares legados ativos em português/inglês (NÃO consolidar nem criar views bidirecionais sem auditoria dedicada):** `projetos` vs. `projects`, `mensagens` vs. `messages`, `aprovacoes_usuario` vs. `user_approvals`, além de `configuracoes`.

### 7.5. Estruturas Simuladas / Nomes Conceituais (NÃO São Tabelas SQL)
- `ai_ab_campaigns` → Apenas frontend/localStorage (`DEMO_AB_CAMPAIGNS`).
- `ai_double_entry_ledger` → Rótulo conceitual para `fin_journal_entries` + `fin_journal_lines`.
- `ai_finops_ledger` → Rótulo conceitual para `fin_cashflow_entries`.
- `ai_budgets` / `ai_budget_reservations` → Rótulos conceituais para `fin_budgets` / `fin_budget_reservations`.

---

## 8. FINOPS E CONTROLOS DE SEGURANÇA

- **Padrão Transacional `Reserve → Execute → Settle/Release`:**
  - `reserve_ai_budget` utiliza bloqueio transacional em `fin_budgets` (`SELECT ... FOR UPDATE`), valida saldo disponível e cria registo com `reservation_key UNIQUE` (idempotência).
  - `settle_ai_budget` liquida o custo real (`p_actual_spent_cents`) e liberta o remanescente (ou liberta 100% em caso de rollback/rejeição).
- **Telemetria Granular & Precisão Sub-Cêntimo:** O motor `api/_growth_os/modelRouter.ts` calcula `raw_cost_usd_micros` ($1\text{ USD} = 1\,000\,000\text{ \mu USD}$). Custos reais inferiores a €0,01 (ex.: `430 µUSD`) são preservados na telemetria (`metadata.raw_cost_usd_micros`) e exibidos explicitamente na UI para evitar confusão com €0,00.
- **Kill-Switch Global (`public.ai_system_controls`):** Quando `pause_new_executions = true`, `/api/growth-os` devolve **HTTP 423 (`KILL_SWITCH_ACTIVE`)** em `execute_agent_step` e `persist_mission`.
- **Autenticação Dual (`api/growth-os.ts`):**
  - *Admin:* JWT Supabase validado no servidor (`getUser`) + verificação real `profiles.role = 'admin'`.
  - *Worker QStash:* Verificação criptográfica HS256 (`Upstash-Signature`, `iss`, `sub`, `exp`, `nbf`, `jti`, SHA-256 do body) + proteção anti-replay em `public.processed_worker_messages`.
- **Cofre de Credenciais (`api/_growth_os/vault.ts`):** Encriptação AES-256-GCM server-side gravada em `public.ai_integration_secrets`, jamais devolvida ao cliente.
- **Circuit Breaker & Sem Loops:** Máximo 1 tentativa por passo (`MAX_ATTEMPTS_PER_STEP = 1`), sem retries automáticos em loop, fallback desativado por defeito (`fallback_policy: 'forbidden'`).
- **Configuração Inicial vs. Estado Atual do Orçamento:**
  - *Configuração inicial aprovada (Fase 4.8):* Envelope global `scope_type = 'global'`, `scope_id = 'agency_total'`, moeda `EUR`, valor autorizado **€5,00 (500 cêntimos)**, período `18/11/2026 a 18/12/2026`, teto por missão supervisionada de **€0,10 (10 cêntimos)**.
  - *Nota importante:* **Não presumir que o saldo exato de €5,00 continua intacto.** Antes de novas execuções em Preview/Produção, o Claude deve verificar o saldo real atual em `public.fin_budgets` (via leitura autorizada ou `hydrate_state`), considerando a missão `MSN-2026-103` previamente executada.

---

## 9. MATRIZ DE INTEGRAÇÕES EXISTENTES E FUTURAS

*(Sem exposição de segredos — listados apenas nomes de variáveis de ambiente.)*

| Integração | Variável(is) de Ambiente | Classificação Real | Notas Técnicas |
| :--- | :--- | :--- | :--- |
| **Supabase (DB, Auth, Storage, RLS)** | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | **Funcional e testada** | Fonte autoritativa de dados em produção. |
| **Vercel (Hosting + Serverless `api/`)** | `VERCEL_ENV`, `GROWTH_OS_VAULT_MASTER_KEY` | **Funcional e testada** | Serve frontend e `/api/growth-os`. |
| **Google Gemini (Growth OS)** | `GROWTH_OS_GEMINI_API_KEY` | **Funcional e testada** | Isolada do gerador de sites; validada em `test_integration` e na missão `MSN-2026-103`. |
| **Google Gemini (Gerador Sites Legado)** | `GEMINI_API_KEY` | **Funcional e testada** | Usada exclusivamente por `api/generate-site.ts` / `api/ai/generate-site.ts`. |
| **Resend (E-mail Transacional)** | `RESEND_API_KEY` | **Parcialmente configurada** | Ativa em funções do site/leads; pendente de ativação dedicada no Growth OS. |
| **Z-API (WhatsApp)** | `ZAPI_TOKEN` (+ instância) | **Parcialmente configurada** | Existe em `api/whatsapp/*` para atendimento do site; isolada e pendente no Growth OS. |
| **Google Search Console (GSC)** | Credenciais OAuth Edge Function | **Implementada (Legado) / Não ligada ao Growth OS** | Existe em `supabase/functions/gsc-metrics` e `auth-google-callback`, mas não integrada nos agentes do Growth OS. |
| **Upstash QStash (Workers Assíncronos)** | `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` | **Implementada mas não testada em produção** | Verificador JWT + anti-replay prontos em `api/growth-os.ts`; sem fila ativa em produção. |
| **OpenAI / Anthropic** | `OPENAI_API_KEY`, `ANTHROPIC_API_KEY` | **Parcialmente configurada** | Listadas no catálogo e teste OpenAI implementado em `providers.ts`; sem uso ativo. |
| **SerpAPI / Perplexity** | `SERPAPI_API_KEY`, `PERPLEXITY_API_KEY` | **Prevista para o futuro** | Presentes no catálogo UI; sem conector de pesquisa ativo (necessário para prospeção B2B nominal). |
| **Appmax / Stripe** | `APPMAX_API_TOKEN`, `STRIPE_SECRET_KEY` | **Prevista para o futuro** | Presentes no catálogo UI; checkout de testes do Diagnóstico usa webhook simulado bloqueado em produção (`GROWTH_OS_TEST_WEBHOOK_SECRET`). |
| **Meta Business / Meta Ads / Google Ads** | `META_MARKETING_TOKEN`, `GOOGLE_ADS_DEVELOPER_TOKEN` | **Simulada / Prevista para o futuro** | Apenas rascunhos demonstrativos em `AbCampaignsView.tsx`. |
| **Google PageSpeed Insights / GA4 / Google Places** | — | **Não implementada** | Previstas para enriquecer o Diagnóstico Digital e a Prospeção B2B em fases futuras. |
| **Hotmart / Kiwify / Amazon / Shopee / Mercado Livre / AliExpress / Temu** | — | **Não implementada** | Previstas no roteiro do agente `affiliate_ecom`, sem código ou conectores atualmente. |

---

## 10. TESTES REALIZADOS E LIMITAÇÕES CONHECIDAS

### 10.1. Evidências de Testes Executados Localmente (Todos com Exit Code `0`)
- **`npm run typecheck`:** PASSOU (zero erros TypeScript).
- **`npm run build`:** PASSOU (bundle Vite compilado em `8.24s`).
- **`verify_diagnostic_suite.ts` (Testes locais automatizados do Diagnóstico Digital):** PASSOU — validou proteção anti-SSRF (IPv4, IPv6, DNS rebinding, redirects para `169.254.169.254`, cap de 256 KB), sanitização anti-prompt-injection (`<UNTRUSTED_WEBSITE_DATA>`), alinhamento SQL/RPC em `api/growth-os.ts`, bloqueio de fallback silencioso e geração real de PDF A4 (`UmbuLab_Diagnostico_Digital_MSN-2026-104.pdf`, 2 páginas).
- **`verify_command_center_suite.ts` (12 Testes obrigatórios A–L da Sala de Comando):** PASSOU — validou pedido B2B em Aveiro/Santa Maria da Feira/São João da Madeira (A), confirmação `"sim"` sem repetir pergunta (B), cancelamento `"não, cancela"` (C), modificação durante conversa (D), pergunta informativa sem criar missão (E), persistência via mock de `persist_mission` (F), tratamento transparente de conector B2B ausente sem fabricar empresas (G), bloqueio por Kill-Switch ativo (H), erro de persistência sem falsa confirmação (I), reconciliação financeira real vs. demo com `µUSD` (J), motor de voz `pt-PT`/`pt-BR` e interrupção (K) e compatibilidade com os 6 ficheiros do Diagnóstico Digital (L).
- **Nota sobre scripts de teste:** Os scripts `verify_diagnostic_suite.ts` e `verify_command_center_suite.ts` foram executados a partir do diretório temporário de scratch da sessão anterior (não versionados no repositório Git). Os testes SQL/PowerShell versionados residem em `scripts/` e `supabase/verification/`.

### 10.2. O Que Foi Simulado vs. Ainda Não Validado com Serviços Reais
- **Simulado nos testes locais:** Respostas HTTP de `persist_mission`, `hydrate_state` e `speechSynthesis` nos testes unitários da Sala de Comando; DNS e fetch HTTP nos testes anti-SSRF.
- **Ainda NÃO validado em ambiente real (Preview):**
  1. Deploy conjunto em **Vercel Preview** das alterações do Diagnóstico Digital + Sala de Comando.
  2. Persistência ponta-a-ponta com o **Supabase real** (`persist_mission`, `hydrate_state`, `update_mission_deliverable`, `decide_approval`) após as correções de colunas/RPC.
  3. Qualidade real da síntese de voz (`Neural / Online Natural` vs. SAPI5 local) no navegador real do administrador.
  4. Comportamento da Sala de Comando perante perguntas abertas fora dos padrões determinísticos atuais.

---

## 11. HISTÓRICO DE DECISÕES ARQUITETÓNICAS (INVIOLÁVEIS)

1. Manter **exatamente 10 agentes** canónicos (não criar agentes extras; novas skills são mapeadas aos 10 existentes).
2. **Não reconstruir** o projeto; evoluir de forma aditiva e desacoplada.
3. Preservar integralmente o **website público**, a **área de clientes** e o **gerador de websites por IA** (incluindo separação entre `GEMINI_API_KEY` e `GROWTH_OS_GEMINI_API_KEY`).
4. Utilizar o **Supabase** como única fonte autoritativa para dados persistentes e saldos financeiros; nunca mascarar falhas com fallback silencioso para `localStorage`.
5. **Nunca simular execução real** nem fabricar empresas, métricas ou confirmações de sucesso.
6. Preservar **aprovações humanas obrigatórias (L1/L2)** e **Kill-Switch global**; nunca gastar orçamento nem publicar ações externas autonomamente.
7. **Não alterar a base de dados de produção por estética**; preservar pares legados e assinaturas RPC existentes.
8. Manter nomenclatura modular (`ai_`, `fin_`, `core_`, `audit_`).
9. **Priorizar receita comercial** (Diagnóstico Digital, websites, SEO, automações, micro-SaaS) e integrar plataformas gradualmente.
10. **Não implementar geração automática de vídeos** nesta fase.
11. Evoluir progressivamente a autonomia e a conversação real dos agentes sem quebrar os guardas FinOps/AppSec.

---

## 12. ESTADO ATUAL E SEQUÊNCIA RECOMENDADA PARA O CLAUDE

**Ponto exato onde o projeto parou:**  
Implementação local concluída e validada (`typecheck`, `build` e suites locais) do **Diagnóstico Digital UmbuLab** (6 ficheiros) e da **Sala de Comando Inteligente** (4 ficheiros), mais documentação de governança de banco de dados, **todas ainda no working tree local da branch `main` (sem commit e sem deploy)**.

### Sequência Curta e Objetiva para Continuidade (Primeira Tarefa do Claude)
1. **Inspeção inicial (Read-Only):** Ler `CLAUDE.md`, `AGENTS.md`, `docs/database-governance.md` e executar `git status -sb` + `git diff --stat` para confirmar a preservação integral de todas as alterações locais.
2. **Validação local rápida:** Confirmar `npm run typecheck` e `npm run build` sem erros.
3. **Preparação de Branch Preview (mediante autorização do utilizador):** Criar uma branch dedicada a partir do estado atual (ex.: `preview/diagnostic-and-command-center`) **sem descartar alterações locais**, organizar commits limpos e publicar em **Vercel Preview** (nunca direto em Production).
4. **Validação integrada em Preview:** Testar ponta-a-ponta com Supabase real:
   - Recolha técnica de um URL HTTPS público + revisão humana + exportação PDF A4 do Diagnóstico Digital;
   - Sala de Comando (pedido B2B, confirmação `"sim"`, cancelamento, reconciliação de saldo real em `fin_budgets` e qualidade de voz real no navegador).
5. **Evolução seguinte (após aprovação de produção):** Ligar conversação LLM controlada (Gemini) na Sala de Comando para perguntas complexas e conectar a primeira integração externa de pesquisa B2B (SerpAPI / Google Places) para prospeção regional real.

---

## 13. COMANDOS DE INICIALIZAÇÃO E VALIDAÇÃO LOCAL

```bash
# Instalar dependências (se necessário)
npm install

# Verificar tipos TypeScript
npm run typecheck

# Verificar lint
npm run lint

# Compilar build de produção (verifica integridade do bundle)
npm run build

# Executar em modo desenvolvimento local (http://localhost:5173)
npm run dev

# Inspeção segura do Git (somente leitura)
git status -sb
git branch -a
git diff --stat
```

> **Lembrete de Segurança:** Nunca executar `git reset --hard`, `git clean`, `git push`, `merge`, migrações SQL ou chamadas pagas de IA sem autorização expressa do administrador da UmbuLab.
