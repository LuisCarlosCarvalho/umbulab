/**
 * Projetos do AI Growth OS (etapas 1–3 do plano "Agency Machine → Growth OS").
 *
 * Um projeto agrupa tudo o que a equipa faz para um cliente/produto (briefing, plano, peças,
 * campanhas, aprovações e custos). É guardado em ai_missions (metadata.kind = 'project'),
 * sem tabelas novas; campanhas e oportunidades ligam-se por metadata.project_id /
 * raw_signals.project_id.
 *
 * O Diretor de Operações faz 3 perguntas de briefing antes de agir e devolve um plano
 * (agentes, ordem, entregável e custo estimado por peça). Sem IA paga, o custo é 0 e o
 * plano indica que as peças são geradas por regras.
 */

export const BRIEFING_QUESTIONS = [
  {
    key: 'offer',
    question: 'O que quer vender e para quem é?',
    hint: 'Produto ou serviço, e o cliente ideal (ex.: "websites para barbearias pequenas que só têm Instagram").',
  },
  {
    key: 'audience_channels',
    question: 'Onde estão esses clientes e por que canais quer chegar a eles?',
    hint: 'Cidade/país e canais (Instagram, Facebook, Google, e-mail, WhatsApp).',
  },
  {
    key: 'goal_budget',
    question: 'Qual é o objetivo e quanto quer gastar?',
    hint: 'Ex.: "20 contactos por mês, até 150 € em anúncios e 10 € em IA".',
  },
] as const;

export type BriefingKey = (typeof BRIEFING_QUESTIONS)[number]['key'];

export type ProjectChannel = 'meta_instagram' | 'meta_facebook' | 'google_search' | 'email' | 'whatsapp';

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

export interface ProjectPlan {
  created_at: string;
  channels: ProjectChannel[];
  objective: 'leads' | 'sales' | 'traffic' | 'awareness';
  ad_budget_cents: number | null;
  ai_budget_cents: number | null;
  ai_enabled: boolean;
  steps: ProjectPlanStep[];
  summary: string;
}

/** Custo estimado por peça quando a IA real (Gemini Flash-Lite) estiver ligada, em cêntimos. */
const AI_COST_PER_PIECE_CENTS = 2;

export function detectChannels(text: string): ProjectChannel[] {
  const t = text.toLowerCase();
  const out: ProjectChannel[] = [];
  if (/insta/.test(t)) out.push('meta_instagram');
  if (/facebook|\bfb\b|meta/.test(t)) out.push('meta_facebook');
  if (/google/.test(t)) out.push('google_search');
  if (/e-?mail|newsletter/.test(t)) out.push('email');
  if (/whats|zap/.test(t)) out.push('whatsapp');
  return out.length ? out : ['meta_instagram', 'meta_facebook', 'google_search'];
}

export function detectObjective(text: string): ProjectPlan['objective'] {
  const t = text.toLowerCase();
  if (/venda|vender|compra|faturar/.test(t)) return 'sales';
  if (/visita|tráfego|trafego|site/.test(t)) return 'traffic';
  if (/conhec|marca|notoriedade|seguidor/.test(t)) return 'awareness';
  return 'leads';
}

/**
 * Lê valores monetários do texto ("150 €", "R$ 300", "€10"). O primeiro valor é o de anúncios;
 * se o texto mencionar "IA", o valor junto dessa palavra é o teto de IA.
 */
export function detectBudgets(text: string): { ad_budget_cents: number | null; ai_budget_cents: number | null } {
  const money = /(?:€|eur|r\$|brl|\$)\s*(\d+(?:[.,]\d{1,2})?)|(\d+(?:[.,]\d{1,2})?)\s*(?:€|eur|euros?|reais|r\$|brl)/gi;
  const found: Array<{ value: number; index: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = money.exec(text))) {
    const raw = (m[1] || m[2] || '').replace(',', '.');
    const value = Math.round(Number(raw) * 100);
    if (Number.isFinite(value) && value > 0) found.push({ value, index: m.index });
  }
  if (!found.length) return { ad_budget_cents: null, ai_budget_cents: null };
  const lower = text.toLowerCase();
  const aiIdx = lower.search(/\bia\b|intelig[eê]ncia artificial|\bai\b/);
  let ai: number | null = null;
  if (aiIdx >= 0) {
    const nearest = [...found].sort((a, b) => Math.abs(a.index - aiIdx) - Math.abs(b.index - aiIdx))[0];
    ai = nearest.value;
  }
  const ad = found.find((f) => f.value !== ai)?.value ?? (ai === null ? found[0].value : null);
  return { ad_budget_cents: ad, ai_budget_cents: ai };
}

export function buildProjectPlan(
  answers: Record<BriefingKey, string>,
  opts: { ai_enabled: boolean; meta_connected: boolean; has_subject: boolean }
): ProjectPlan {
  const channels = detectChannels(`${answers.audience_channels} ${answers.offer}`);
  const objective = detectObjective(answers.goal_budget);
  const budgets = detectBudgets(answers.goal_budget);
  const cost = opts.ai_enabled ? AI_COST_PER_PIECE_CENTS : 0;
  const gen: ProjectPlanStep['generation'] = opts.ai_enabled ? 'ai' : 'rules';
  const usesMeta = channels.some((c) => c.startsWith('meta_'));

  const steps: ProjectPlanStep[] = [
    { order: 1, agent_key: 'ops_director', title: 'Briefing e plano', deliverable: 'Respostas às 3 perguntas e este plano', folder: 'briefing', estimated_cost_cents: 0, generation: 'rules', requires: null, status: 'done' },
    {
      order: 2,
      agent_key: 'market_intel',
      title: 'Pesquisa de mercado e concorrentes',
      deliverable: opts.has_subject ? 'Diagnóstico do lead/produto e concorrentes locais' : 'Concorrentes, páginas e anúncios validados',
      folder: 'estrategia',
      estimated_cost_cents: cost,
      generation: gen,
      requires: opts.has_subject ? null : 'Meta Ad Library (token Meta) para ler anúncios de concorrentes',
      status: opts.has_subject ? 'ready' : 'waiting_connection',
    },
    { order: 3, agent_key: 'commercial_analyst', title: 'Documento base da estratégia', deliverable: 'Grande ideia, promessa, mecanismo, público, dores, objeções e oferta', folder: 'estrategia', estimated_cost_cents: cost, generation: gen, requires: null, status: 'ready' },
    { order: 4, agent_key: 'quality_auditor', title: 'Revisão do documento base', deliverable: 'Segunda opinião antes da sua aprovação', folder: 'aprovacoes', estimated_cost_cents: 0, generation: 'rules', requires: null, status: 'ready' },
    { order: 5, agent_key: 'marketing_seo', title: 'Conteúdo e calendário', deliverable: 'Posts para as redes e palavras-chave locais', folder: 'pecas', estimated_cost_cents: cost, generation: gen, requires: null, status: 'ready' },
    { order: 6, agent_key: 'creative_director', title: 'Anúncios A/B e artes', deliverable: 'Variações A/B com limites de cada canal', folder: 'pecas', estimated_cost_cents: cost, generation: gen, requires: null, status: 'ready' },
    {
      order: 7,
      agent_key: 'traffic_manager',
      title: 'Campanha dentro do orçamento',
      deliverable: 'Estrutura, UTMs e divisão do orçamento (subir → testar → validar → escalar)',
      folder: 'campanhas',
      estimated_cost_cents: 0,
      generation: 'rules',
      requires: usesMeta && !opts.meta_connected ? 'Ligação Instagram/Facebook para publicar depois da aprovação' : null,
      status: 'ready',
    },
    { order: 8, agent_key: 'finance_analyst', title: 'Controlo de custos', deliverable: 'Custo por peça e saldo do orçamento do projeto', folder: 'custos', estimated_cost_cents: 0, generation: 'rules', requires: null, status: 'ready' },
    { order: 9, agent_key: 'ops_director', title: 'Aprovação do admin e publicação', deliverable: 'Nada vai para o ar sem a sua aprovação', folder: 'aprovacoes', estimated_cost_cents: 0, generation: 'rules', requires: null, status: 'waiting_approval' },
  ];

  const totalCost = steps.reduce((s, x) => s + x.estimated_cost_cents, 0);
  const summary = `Plano com ${steps.length} etapas e ${new Set(steps.map((s) => s.agent_key)).size} especialistas. ${
    opts.ai_enabled ? `Custo estimado de IA: ${(totalCost / 100).toFixed(2)} por ciclo de peças.` : 'Peças geradas por regras (IA paga desligada): custo de IA 0.'
  }${budgets.ad_budget_cents ? ` Orçamento de anúncios indicado: ${(budgets.ad_budget_cents / 100).toFixed(2)}.` : ''}`;

  return {
    created_at: new Date().toISOString(),
    channels,
    objective,
    ad_budget_cents: budgets.ad_budget_cents,
    ai_budget_cents: budgets.ai_budget_cents,
    ai_enabled: opts.ai_enabled,
    steps,
    summary,
  };
}

/**
 * Regra de gastos: uma nova peça só avança se o custo estimado couber no orçamento de IA do projeto.
 * Devolve null se pode avançar, ou a explicação do bloqueio.
 */
export function checkProjectBudget(spentCents: number, capCents: number | null, nextCostCents: number): string | null {
  if (capCents === null || capCents === undefined) return null;
  if (spentCents + nextCostCents > capCents) {
    return `BUDGET_EXCEEDED: esta peça custaria ${(nextCostCents / 100).toFixed(2)} e o projeto já gastou ${(spentCents / 100).toFixed(2)} de ${(capCents / 100).toFixed(2)}.`;
  }
  return null;
}
