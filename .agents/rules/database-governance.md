---
trigger: model_decision
description: "Aplicar sempre ao ler, criar, rever ou editar SQL, queries Supabase, migrações, funções RPC ou relatórios técnicos que referenciem tabelas do banco de dados UmbuLab. Define o padrão oficial de nomenclatura (ai_, fin_, core_, audit_) e as 6 regras de governação aprovadas."
---

# Governação e Padrão de Nomenclatura de Base de Dados — UmbuLab

Consulte a referência técnica completa em `docs/database-governance.md`. Em todas as tarefas que envolvam base de dados, APIs ou relatórios técnicos, cumpra obrigatoriamente estas 6 regras:

1. **Unidades Monetárias, Moeda e Conversão Explícitas:**
   - Nunca misturar valores monetários em cêntimos (`_cents`), micros (`_usd_micros`) ou `NUMERIC` sem explicitar a unidade, a moeda (`EUR`, `BRL`, `USD`) e a fórmula determinística de conversão.
   - No PostgreSQL, montantes financeiros e orçamentais usam `BIGINT` em cêntimos (`_cents`) com `currency_code`. Na telemetria granular de chamadas LLM, usa-se `raw_cost_usd_micros` ($1\text{ USD} = 1\,000\,000\text{ \mu USD}$), convertendo explicitamente para cêntimos ao liquidar reservas.
2. **Chaves Primárias (UUID vs. Chaves Naturais):**
   - Usar `id uuid PRIMARY KEY DEFAULT gen_random_uuid()` para entidades gerais, mas **não exigir UUID universalmente** quando existir uma chave natural ou de idempotência mais apropriada (ex.: `message_id text PRIMARY KEY` em `processed_worker_messages`, `control_key text PRIMARY KEY` em `ai_system_controls`, `provider_key text PRIMARY KEY` em `ai_integration_secrets`).
3. **Preservação Estrita de Assinaturas RPC e Contratos:**
   - Preservar integralmente as assinaturas RPC e contratos existentes (`public.is_verified_admin`, `public.reserve_ai_budget`, `public.settle_ai_budget`, `public.check_rate_limit`). Proibido renomear funções ou parâmetros por estética.
4. **Distinção Clara entre Tabelas Reais, Estruturas Simuladas e Recursos Futuros:**
   - **Tabelas Reais Growth OS/FinOps (15):** `ai_system_controls`, `ai_agents`, `ai_integrations`, `ai_integration_secrets`, `ai_missions`, `ai_tasks`, `ai_task_runs`, `ai_approvals`, `ai_opportunities`, `processed_worker_messages`, `fin_budgets`, `fin_budget_reservations`, `fin_cashflow_entries`, `fin_journal_entries`, `fin_journal_lines`.
   - **Não são tabelas SQL:** `ai_ab_campaigns` (estrutura simulada/recurso futuro no frontend), `ai_double_entry_ledger` (nome conceitual de `fin_journal_entries` + `fin_journal_lines`), `ai_finops_ledger` (nome conceitual de `fin_cashflow_entries`), `ai_budgets` (`fin_budgets`) e `ai_budget_reservations` (`fin_budget_reservations`).
5. **Proibição de Views Bidirecionais ou Consolidação Prematura:**
   - Não criar views bidirecionais nem unificar tabelas legadas (`projetos`/`projects`, `mensagens`/`messages`, `aprovacoes_usuario`/`user_approvals`, `configuracoes`) sem análise prévia autorizada de dados, RLS e dependências.
6. **Banco de Produção Intocado:**
   - Não renomear, mover, unificar ou eliminar tabelas, nem executar alterações no banco de produção sem autorização expressa. Novas tabelas aprovadas devem manter-se no schema `public` com os prefixos `ai_`, `fin_`, `core_` ou `audit_`.
