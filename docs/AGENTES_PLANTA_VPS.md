# Planta dos agentes e VPS

- **Motor:** `api/_growth_os/agentOffice.ts` (regras puras) e `agentOfficeRoutes.ts` (dados e ações `office_*` / `worker_*`, ligadas em `api/growth-os.ts`).
- **Dados:** sem migração. Um pedido é uma linha de `ai_missions` com `metadata.kind = 'office_order'`; execuções em `ai_tasks` / `ai_task_runs`; decisão final em `ai_approvals`. Configuração em `configuracoes`: `agents_office`, `agents_knowledge` (skills, notas, jeito e modelo de cada agente), `agents_worker` (só hashes), `agents_worker_status`.
- **Conversas:** cada conversa é a lista de pedidos desse setor ou agente (`metadata.target`; vazio = Diretor). Os últimos 5 entram no contexto; `chat_since` marca uma conversa nova. Ensinar por conversa (`metadata.learn`) só grava depois da aprovação.
- **Modos:** `each_step`, `final_only` e `auto` (conclui sem aprovação; continua sem publicar nem enviar).
- **Limites:** 0,20 por pedido, teto diário configurável, orçamento global, kill-switch e agentes em pausa. Nada é publicado ou enviado.
- **Painel:** `src/pages/admin/growth-os/views/AgentOfficeView.tsx` e `office/` (`OfficeMap.tsx`: planta ilustrada pelo dono, com os 42 desenhos; `officePlan.ts` guarda a posição de cada sala e mesa em pixels da imagem; a lista é opcional). As imagens estão em `public/agentes/planta` e `public/agentes/equipe` (`-p` corpo pequeno, `-r` retrato). Os passeios pelas áreas comuns são ilustrativos: só saem da mesa agentes sem trabalho. As conversas de ambiente (`officeTalk.ts`) também são ilustrativas e não usam IA; já o balão "Entrega: …" só aparece quando uma etapa real fica pronta. O botão "Pausar os agentes" para tudo.
- **VPS:** `public/agentes/` (`instalar.sh`, `umbulab.sh`, `worker.mjs`, `manual.html`). A VPS guarda só a sua chave revogável e a do bot do Telegram. Sem VPS, o painel aberto faz avançar os pedidos.
- **Versão do programa:** subir `VERSION` em `worker.mjs` a cada alteração; as VPS atualizam-no às 4:17 (`umbulab _noite`, com regresso à versão anterior se não arrancar). Mudanças em `instalar.sh` ou `umbulab.sh` só chegam com `umbulab atualizar`.

## Setores, agentes e decisões L1/L2 (plano de operações, janeiro de 2027)

- `api/_growth_os/sectors.ts` guarda os 14 setores (13 do plano e a sala Designer de Criação): sequência de trabalho, regra, ensaio e os 7 modelos de gestão. `specialists.ts` guarda os 42 agentes e o setor de cada um. O texto vem dos pacotes escritos pelo dono.
- Cada setor é uma sala da planta e cada agente tem estado, conversa, nome, jeito, modelo de IA e pedidos próprios. O setor 01 é o palco do Diretor.
- Um pedido vai para o Diretor (`metadata.target` vazio), para um setor (`s08`: só os agentes dele, com auditoria no fim) ou para um agente (`ul-api`: conversa direta, sem auditoria). `@back-end`, `@iris` ou o nome próprio fazem o mesmo na conversa.
- As dez chaves canónicas do AI Growth OS continuam iguais e são a **conta** de cada agente (campo `agent`): orçamento, pausa e telemetria. Pausar uma conta pausa todos os agentes que a usam.
- O que se ensina a um setor (skill, jeito) vale para todos os agentes dele.
- **L1 (conteúdo):** qualquer pedido com peças pára na última entrega, também no modo automático.
- **L2 (gasto):** só no painel, só com o pedido concluído e com o parecer de Finanças, que entra sozinho no plano. Guarda conta, período, moeda e teto. Não liga anúncios.
- O Telegram pode aprovar L1. Não pode autorizar L2.
- Os agentes não têm pesquisa na internet, terminal nem arquivos neste motor: marcam esses pontos como "não executado".

## Nomes próprios

O dono pode dar um nome a cada agente (`office_name`, guardado em `agents_office.names`). O nome aparece na planta, na equipe, nas conversas e no Telegram, e serve para chamar: `@Ana uma capa para o blog`. Não muda a função, as chaves canónicas nem as regras. Nomes repetidos, ou iguais ao atalho de outro agente, são recusados.
