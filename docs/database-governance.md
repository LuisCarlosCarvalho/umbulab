# Governação e Padrão de Nomenclatura de Base de Dados — UmbuLab & AI Growth OS

**Versão:** 1.0.0  
**Estado:** Ativo / Normativo  
**Âmbito:** PostgreSQL (Supabase), Funções RPC, Endpoints Backend (`api/`) e Contratos TypeScript (`src/types/`)

---

## 1. Princípios Fundamentais e Preservação de Produção

1. **Banco de produção intocado:** É estritamente proibido renomear, mover, unificar ou eliminar tabelas, colunas, constraints, políticas RLS ou funções existentes em produção.
2. **Proibição de consolidação prematura:** Não criar *views* bidirecionais (`INSTEAD OF` triggers) nem tentar unificar tabelas legadas duplicadas (`projetos` vs `projects`, `mensagens` vs `messages`, `aprovacoes_usuario` vs `user_approvals`, `configuracoes`) sem auditoria prévia autorizada de dados reais, políticas RLS e dependências em `src/` e `api/`.
3. **Preservação de contratos e assinaturas RPC:** As assinaturas das funções SQL/RPC em produção (`public.is_verified_admin`, `public.reserve_ai_budget`, `public.settle_ai_budget`, `public.check_rate_limit`, `public.increment_site_views`, entre outras) fazem parte do contrato público do sistema. **Nunca renomear funções ou parâmetros por motivos estéticos.**
4. **Manutenção do schema `public` com prefixos modulares:** Todas as tabelas de aplicação permanecem no schema `public` (evitando complexidade de permissões PostgREST), organizadas logicamente através dos prefixos de domínio:
   - `ai_*` — Orquestração de agentes, missões, tarefas, aprovações, oportunidades, integrações e controlo de sistema do AI Growth OS.
   - `fin_*` — Orçamentos, reservas atómicas concorrentes, fluxo de caixa operacional e livro-razão de partidas dobradas.
   - `core_*` — Novas entidades transversais de negócio da plataforma UmbuLab.
   - `audit_*` — Novas tabelas dedicadas a trilhas de conformidade, segurança e auditoria.

---

## 2. Regras Obrigatórias de Modelação e Tipos

### 2.1. Chaves Primárias (UUID vs. Chaves Naturais)
- **Entidades gerais de negócio e transacionais:** Usar `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`.
- **Exceção explícita para chaves naturais e idempotência:** **Não exigir UUID universalmente** quando o domínio possuir uma chave natural canónica, determinística ou de idempotência mais apropriada. Exemplos reais em produção que devem ser preservados e seguidos em casos análogos:
  - `public.processed_worker_messages` → `message_id text PRIMARY KEY` (identificador de mensagem anti-replay QStash/Webhook).
  - `public.ai_system_controls` → `control_key text PRIMARY KEY DEFAULT 'global'` (chave única de configuração global).
  - `public.ai_integration_secrets` → `provider_key text PRIMARY KEY REFERENCES public.ai_integrations(provider_key)` (relação 1:1 por fornecedor).

### 2.2. Valores Monetários, Unidades, Moedas e Conversão
- **Proibido misturar unidades sem explicitação:** Nunca misturar cêntimos (`_cents`), micros (`_micros`) ou `NUMERIC` na mesma operação sem explicitar unidade, moeda ISO (`'EUR' | 'BRL' | 'USD'`) e regra determinística de conversão:
  1. **Armazenamento Contabilístico e Orçamental (`BIGINT` em cêntimos):** Todas as colunas financeiras em tabelas SQL (`fin_budgets`, `fin_budget_reservations`, `fin_cashflow_entries`, `fin_journal_lines`, `ai_missions`, `ai_agents`, `ai_integrations`, `ai_opportunities`, `ai_task_runs`) devem usar inteiros `bigint` com sufixo explícito `_cents` ($1\text{ EUR} = 100\text{ cents}$) acompanhados de `currency_code text NOT NULL CHECK (currency_code IN ('EUR', 'BRL', 'USD'))`.
  2. **Telemetria Granular de Tokens LLM (`_usd_micros`):** O custo unitário de chamadas a modelos de IA em `api/_growth_os/` é calculado em micros de dólar (`raw_cost_usd_micros`, onde $1\text{ USD} = 1\,000\,000\text{ \mu USD}$).
  3. **Regra de Conversão Documentada (`micros` → `cents`):** Ao converter `raw_cost_usd_micros` para `estimated_cost_cents` ou liquidação orçamental na moeda do envelope (`EUR`, `BRL` ou `USD`), aplicar taxa cambial explícita e arredondamento inteiro seguro (ex.: para chamadas reais com custo positivo inferior a 1 cêntimo, registar explicitamente os `_usd_micros` na telemetria da execução e aplicar a política definida de arredondamento/teto na liquidação em cêntimos).
  4. **Proibição de `FLOAT`/`REAL`:** Nunca usar tipos de vírgula flutuante inexatos para valores monetários.

### 2.3. Convenções de Identificadores SQL (Para Novos Objetos)
- **Idioma e formato:** Inglês técnico em `snake_case` minúsculo (`[a-z0-9_]`).
- **Chaves estrangeiras (colunas):** `<entidade_singular>_id` (ou `<entidade_singular>_key` quando referencia chave natural `text`).
- **Timestamps:** `TIMESTAMPTZ NOT NULL DEFAULT now()` com sufixo `_at` (`created_at`, `updated_at`, `started_at`, `completed_at`, `settled_at`, `decided_at`, `expires_at`).
- **Booleanos:** Prefixo semântico claro (`is_active`, `has_saved_secret`, `pause_new_executions`).
- **Índices:** `idx_<tabela>_<coluna_ou_escopo>`.
- **Constraints:** `chk_<tabela>_<regra>`, `fk_<tabela>_<destino>`, `uq_<tabela>_<colunas>`.
- **Triggers:** `trg_<tabela>_<acao>`.
- **Ficheiros de Migração:** `supabase/migrations/YYYYMMDDHHMMSS_<fase_e_descricao_curta>.sql`.

---

## 3. Classificação Oficial: Tabelas Reais vs. Estruturas Simuladas vs. Recursos Futuros

Para evitar ambiguidades em relatórios técnicos, auditorias e código, todo o objeto de dados deve ser classificado rigorosamente numa das três categorias abaixo:

### 3.1. Tabelas Reais Instaladas no PostgreSQL (`schema public`)

#### A. Módulo AI Growth OS & FinOps (Fase 4.7 — 15 Tabelas Reais)
| Tabela SQL Real | Chave Primária | Finalidade Real |
| :--- | :--- | :--- |
| `public.ai_system_controls` | `control_key text` | Kill-Switch global (`pause_new_executions`), pausa por agente e modo padrão |
| `public.ai_agents` | `id uuid` (`agent_key UNIQUE`) | Catálogo e configuração dos 10 agentes especialistas |
| `public.ai_integrations` | `id uuid` (`provider_key UNIQUE`) | Estado público das integrações externas e limites de rate/cap |
| `public.ai_integration_secrets` | `provider_key text` | Cofre isolado server-side (`service_role` apenas) com segredos AES-256-GCM |
| `public.ai_missions` | `id uuid` (`code UNIQUE`) | Missões operacionais e comerciais (ex.: `MSN-2026-103`) |
| `public.ai_tasks` | `id uuid` | Etapas/tarefas associadas a uma missão (`mission_id`) |
| `public.ai_task_runs` | `id uuid` | Execuções de LLM com contagem de tokens, duração e custo estimado |
| `public.ai_approvals` | `id uuid` | Fila de aprovações humanas (*Human-in-the-Loop*) |
| `public.ai_opportunities` | `id uuid` | Oportunidades de mercado e negócio identificadas |
| `public.processed_worker_messages` | `message_id text` | Registo anti-replay e idempotência de workers QStash e webhooks |
| `public.fin_budgets` | `id uuid` | Envelopes de orçamento por escopo (`global`, `agent`, `mission`, `client`) |
| `public.fin_budget_reservations` | `id uuid` (`reservation_key UNIQUE`) | Reservas atómicas de saldo (`active`, `settled`, `released`, `expired`) |
| `public.fin_cashflow_entries` | `id uuid` | Lançamentos de fluxo de caixa operacional (`income`, `expense`) |
| `public.fin_journal_entries` | `id uuid` | Cabeçalho do diário contabilístico de partidas dobradas |
| `public.fin_journal_lines` | `id uuid` | Linhas de débito (`debit_cents`) e crédito (`credit_cents`) |

#### B. Funções RPC Reais do AI Growth OS & Segurança (Contratos Imutáveis)
- `public.is_verified_admin() RETURNS boolean`
- `public.reserve_ai_budget(p_budget_id uuid, p_amount_cents bigint, p_reservation_key text, p_agent_key text, p_mission_id uuid, p_currency_code text) RETURNS jsonb`
- `public.settle_ai_budget(p_reservation_key text, p_actual_spent_cents bigint, p_description text) RETURNS jsonb`
- `public.check_rate_limit(p_client_ip text, p_action_type text, p_max_requests integer, p_window_seconds integer) RETURNS boolean`

#### C. Tabelas Reais do Core UmbuLab e Gerador Legado (Preservação Integral)
- **Negócio & Website:** `profiles`, `quote_requests`, `quotes`, `quote_messages`, `projects`, `project_steps`, `services`, `portfolio`, `blog_posts`, `newsletter_leads`, `lead_followups`, `marketing_products`, `client_logos`, `analytics_events`, `site_analytics`, `site_pages`, `password_reset_tokens`, `user_approvals`, `rate_limits`.
- **Gerador de Websites IA Legado:** `ai_generated_sites`, `ai_generation_logs`, `seo_logs`.
- **Tabelas Legadas em Português (Ativas em Produção — Não Renomear):** `projetos`, `mensagens`, `aprovacoes_usuario`, `configuracoes`.

---

### 3.2. Estruturas Simuladas / Nomes Conceituais (NÃO São Tabelas PostgreSQL)

Os identificadores abaixo **não existem como tabelas no PostgreSQL** e nunca devem ser referenciados em queries SQL:

| Nome Citado / Interface | Natureza Real | Onde Reside ou Tabela Real Equivalente |
| :--- | :--- | :--- |
| `ai_ab_campaigns` | **Simulado em Frontend / Recurso Futuro** | Existe apenas em memória/localStorage (`OperationalAbCampaignRecord` / `DEMO_AB_CAMPAIGNS` em `src/pages/admin/growth-os/`). |
| `ai_double_entry_ledger` | **Rótulo Conceitual** | Corresponde às tabelas reais `public.fin_journal_entries` + `public.fin_journal_lines`. |
| `ai_finops_ledger` | **Rótulo Conceitual** | Corresponde à tabela real `public.fin_cashflow_entries`. |
| `ai_budgets` | **Rótulo Conceitual** | Corresponde à tabela real `public.fin_budgets`. |
| `ai_budget_reservations` | **Rótulo Conceitual** | Corresponde à tabela real `public.fin_budget_reservations`. |

---

## 4. Checklist de Conformidade para Futuras Implementações

Antes de submeter qualquer alteração que envolva dados ou persistência:
1. [ ] A alteração respeita as tabelas e colunas reais de `20261118140000_phase4_7_install_growth_os_production.sql` sem exigir migrações desnecessárias?
2. [ ] Todos os valores monetários explicitam unidade (`_cents` ou `_usd_micros`), moeda (`currency_code`) e regra de conversão?
3. [ ] As assinaturas RPC existentes (`reserve_ai_budget`, `settle_ai_budget`, `is_verified_admin`) foram preservadas sem alterações estéticas?
4. [ ] Caso seja criada uma nova tabela (mediante aprovação prévia), utiliza prefixo modular (`ai_`, `fin_`, `core_`, `audit_`), chave primária adequada (UUID ou chave natural de idempotência) e RLS ativo com `is_verified_admin()`?
