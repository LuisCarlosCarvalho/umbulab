# Planta dos agentes e VPS

- **Motor:** `api/_growth_os/agentOffice.ts` (regras puras) e `agentOfficeRoutes.ts` (dados e ações `office_*` / `worker_*`, ligadas em `api/growth-os.ts`).
- **Dados:** sem migração. Um pedido é uma linha de `ai_missions` com `metadata.kind = 'office_order'`; execuções em `ai_tasks` / `ai_task_runs`; decisão final em `ai_approvals`. Configuração em `configuracoes`: `agents_office`, `agents_knowledge` (skills, notas, jeito e modelo de cada agente), `agents_worker` (só hashes), `agents_worker_status`.
- **Conversas:** cada conversa é a lista de pedidos desse agente (`metadata.target_agent`; vazio = Diretor). Os últimos 5 entram no contexto; `chat_since` marca uma conversa nova. Ensinar por conversa (`metadata.learn`) só grava depois da aprovação.
- **Modos:** `each_step`, `final_only` e `auto` (conclui sem aprovação; continua sem publicar nem enviar).
- **Limites:** 0,20 por pedido, teto diário configurável, orçamento global, kill-switch e agentes em pausa. Nada é publicado ou enviado.
- **Painel:** `src/pages/admin/growth-os/views/AgentOfficeView.tsx` e `office/` (cena three.js carregada sob demanda; lista no celular ou sem WebGL).
- **VPS:** `public/agentes/` (`instalar.sh`, `umbulab.sh`, `worker.mjs`, `manual.html`). A VPS guarda só a sua chave revogável e a do bot do Telegram. Sem VPS, o painel aberto faz avançar os pedidos.
- **Versão do programa:** subir `VERSION` em `worker.mjs` a cada alteração; as VPS atualizam-no às 4:17 (`umbulab _noite`, com regresso à versão anterior se não arrancar). Mudanças em `instalar.sh` ou `umbulab.sh` só chegam com `umbulab atualizar`.
