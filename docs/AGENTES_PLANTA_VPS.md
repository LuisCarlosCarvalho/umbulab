# Planta dos agentes e VPS

- **Motor:** `api/_growth_os/agentOffice.ts` (regras puras) e `agentOfficeRoutes.ts` (dados e ações `office_*` / `worker_*`, ligadas em `api/growth-os.ts`).
- **Dados:** sem migração. Um pedido é uma linha de `ai_missions` com `metadata.kind = 'office_order'`; execuções em `ai_tasks` / `ai_task_runs`; decisão final em `ai_approvals`. Configuração em `configuracoes`: `agents_office`, `agents_knowledge` (skills, notas, jeito e modelo de cada agente), `agents_worker` (só hashes), `agents_worker_status`.
- **Conversas:** cada conversa é a lista de pedidos desse agente (`metadata.target_agent`; vazio = Diretor). Os últimos 5 entram no contexto; `chat_since` marca uma conversa nova. Ensinar por conversa (`metadata.learn`) só grava depois da aprovação.
- **Modos:** `each_step`, `final_only` e `auto` (conclui sem aprovação; continua sem publicar nem enviar).
- **Limites:** 0,20 por pedido, teto diário configurável, orçamento global, kill-switch e agentes em pausa. Nada é publicado ou enviado.
- **Painel:** `src/pages/admin/growth-os/views/AgentOfficeView.tsx` e `office/` (cena three.js carregada sob demanda; lista no celular ou sem WebGL).
- **VPS:** `public/agentes/` (`instalar.sh`, `umbulab.sh`, `worker.mjs`, `manual.html`). A VPS guarda só a sua chave revogável e a do bot do Telegram. Sem VPS, o painel aberto faz avançar os pedidos.
- **Versão do programa:** subir `VERSION` em `worker.mjs` a cada alteração; as VPS atualizam-no às 4:17 (`umbulab _noite`, com regresso à versão anterior se não arrancar). Mudanças em `instalar.sh` ou `umbulab.sh` só chegam com `umbulab atualizar`.

## Especialistas e decisões L1/L2 (plano de operações, janeiro de 2027)

- `api/_growth_os/specialists.ts` guarda os 42 especialistas: 38 dos 13 setores e 4 da sala Designer de Criação (ATLAS, IRIS, NEXUS, VECTOR). O texto vem dos pacotes escritos pelo dono.
- Continuam a existir **dez agentes canónicos**. Um especialista é um perfil de trabalho de um deles; orçamento, pausa e telemetria são os do agente. As equipas técnicas (back-end, front-end, aplicativos, servidores) trabalham com o Diretor; a segurança defensiva, com o Auditor.
- O Diretor escolhe especialistas por chave. O mesmo agente pode entrar várias vezes com especialistas diferentes. `@iris` ou `@seo-pt` falam direto com um deles.
- **L1 (conteúdo):** qualquer pedido com peças pára na última entrega, também no modo automático.
- **L2 (gasto):** só no painel, só com o pedido concluído e com o parecer de Finanças, que entra sozinho no plano. Guarda conta, período, moeda e teto. Não liga anúncios.
- O Telegram pode aprovar L1. Não pode autorizar L2.
- Os especialistas não têm pesquisa na internet, terminal nem arquivos neste motor: marcam esses pontos como "não executado".

## Nomes próprios

O dono pode dar um nome a cada agente e especialista (`office_name`, guardado em `agents_office.names`). O nome aparece na planta, na equipe, nas conversas e no Telegram, e serve para chamar: `@Ana uma capa para o blog`. Não muda a função, as chaves canónicas nem as regras. Nomes repetidos, ou iguais ao atalho de outro agente, são recusados. O perfil de Operações usa o nome do Diretor e o de Auditoria usa o do Auditor.
