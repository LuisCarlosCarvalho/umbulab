# CLAUDE.md — Guia de Entrada do Repositório UmbuLab & AI Growth OS

Este ficheiro orienta o **Claude** (e qualquer agente de engenharia) ao iniciar trabalho neste repositório.

## 1. Leitura Obrigatória Antes de Qualquer Ação
1. **[docs/HANDOFF_CLAUDE_UMBULAB.md](docs/HANDOFF_CLAUDE_UMBULAB.md)** — Documento central de transferência técnica (arquitetura completa, estado exato do Git, 10 agentes do AI Growth OS, Diagnóstico Digital, Sala de Comando, matriz de integrações e próximos passos).
2. **[AGENTS.md](AGENTS.md)** — Diretrizes permanentes do projeto (preservação da produção, segurança AppSec, RGPD/LGPD, fluxo faseado e comunicação obrigatória em português).
3. **[docs/database-governance.md](docs/database-governance.md)** — Padrão normativo de base de dados (`ai_`, `fin_`, `core_`, `audit_`), inventário das 15 tabelas reais do Growth OS, RPCs imutáveis e tabelas legadas a preservar.
4. **Regras técnicas específicas em `.agents/rules/`:**
   - `.agents/rules/database-governance.md`
   - `.agents/rules/growth-os-backend.md`
   - `.agents/rules/growth-os-ui-theme.md`

## 2. Regras Invioláveis de Trabalho
- **Idioma:** Comunicar sempre em **português**.
- **Preservação absoluta:** A UmbuLab está em produção. Nunca reconstruir a aplicação, nunca alterar contratos/tabelas de produção sem autorização e nunca trabalhar diretamente na branch automática `deploy`.
- **Segurança & FinOps:** Nunca expor segredos no frontend (`src/`), nunca desativar o Kill-Switch global nem executar chamadas pagas de IA, migrações SQL, `git push`, `merge` ou `deploy` sem autorização expressa do utilizador.
- **Paleta Tailwind:** Não alterar o remapeamento intencional de `blue-*`/`indigo-*` em `tailwind.config.js`; suportar sempre tema claro e escuro (`darkMode: 'class'`).

## 3. Primeira Tarefa Recomendada ao Assumir o Projeto
1. Ler `docs/HANDOFF_CLAUDE_UMBULAB.md` na íntegra.
2. Verificar o estado atual do workspace em modo somente leitura (`git status -sb` e `git diff --stat`), preservando todas as alterações locais do **Diagnóstico Digital** e da **Sala de Comando Inteligente**.
3. Propor ao utilizador o plano para criação de branch dedicada e publicação conjunta em **Vercel Preview** (sem executar operações destrutivas nem publicar sem autorização).
