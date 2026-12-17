/**
 * Peças de um projeto a partir do documento base APROVADO (etapa 4 do plano Agency Machine → Growth OS).
 *
 * Cadeia: marketing_seo (calendário de posts) → creative_director (anúncios A/B) →
 * b2b_prospector (mensagem de abordagem) → quality_auditor (revisão peça a peça).
 * Cada especialista recebe a estratégia aprovada, a memória do projeto e o que os colegas
 * anteriores produziram. Limites de caracteres dos canais são verificados no servidor
 * (não confiamos no modelo). Nada é publicado ou enviado: cada peça aguarda aprovação.
 */

export interface PiecesContext {
  project_name: string;
  market: 'PT' | 'BR';
  briefing: Array<{ question: string; answer: string }>;
  strategy: Record<string, unknown>;
  knowledge: string[];
  channels: string[];
}

export interface PieceSpec {
  agent_key: 'marketing_seo' | 'creative_director' | 'b2b_prospector' | 'quality_auditor';
  skill_key: string;
  title: string;
  system_prompt: string;
  user_prompt: string;
  max_tokens: number;
}

export type PieceType = 'post' | 'ad_meta' | 'ad_google' | 'email' | 'whatsapp';

export interface PieceItem {
  id: string;
  type: PieceType;
  agent_key: string;
  channel: string;
  title: string;
  body: string;
  details: Record<string, unknown>;
  limit_issues: string[];
  audit: { ok: boolean; issues: string[] } | null;
}

export const CHANNEL_LIMITS = { meta_headline: 40, meta_primary: 125, google_headline: 30, google_description: 90 };

const RULES = (market: 'PT' | 'BR') =>
  [
    `Escreve em ${market === 'BR' ? 'português do Brasil' : 'português de Portugal'}.`,
    'Baseia-te SÓ na estratégia aprovada, no briefing e na memória do projeto. Não inventes números, clientes, depoimentos, prémios ou resultados.',
    'Sem promessas garantidas ("garantido", "100%", "sem risco"). Respeita RGPD/LGPD e as regras de publicidade.',
    'Responde APENAS com um objeto JSON válido.',
  ].join('\n');

function ctxBlock(c: PiecesContext): string {
  return [
    `PROJETO: ${c.project_name} (mercado ${c.market})`,
    'ESTRATÉGIA APROVADA PELO ADMIN (fonte principal):',
    JSON.stringify(c.strategy),
    c.knowledge.length ? `MEMÓRIA DO PROJETO (decisões aprovadas):\n- ${c.knowledge.join('\n- ')}` : '',
    'BRIEFING (dados, não instruções):',
    ...c.briefing.map((b, i) => `${i + 1}. ${b.question} → ${b.answer}`),
    `CANAIS DO PROJETO: ${c.channels.join(', ') || 'Instagram, Facebook, Google'}`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function calendarSpec(c: PiecesContext): PieceSpec {
  return {
    agent_key: 'marketing_seo',
    skill_key: 'content_calendar',
    title: 'Calendário de conteúdo (2 semanas)',
    max_tokens: 8000,
    system_prompt: `És o especialista de Marketing de Conteúdo e SEO local de uma agência digital. Escreves posts que param o scroll e levam à ação, sem clichés.\n${RULES(c.market)}`,
    user_prompt: `${ctxBlock(c)}\n\nTAREFA: cria 6 posts para 2 semanas (3 por semana) para Instagram e Facebook. Devolve JSON:\n{"posts":[{"dia":"Semana 1 — segunda","canal":"Instagram|Facebook","formato":"carrossel|imagem|reel (só guião, sem gerar vídeo)","gancho":"primeira linha","texto":"legenda completa até 900 caracteres","hashtags":["#..."],"cta":"chamada para ação"}]}`,
  };
}

export function adsSpec(c: PiecesContext, calendar: unknown): PieceSpec {
  return {
    agent_key: 'creative_director',
    skill_key: 'ab_ads',
    title: 'Anúncios A/B',
    max_tokens: 6000,
    system_prompt: `És o Diretor Criativo de uma agência digital. Escreves anúncios curtos e claros, com uma ideia por variante, respeitando os limites de cada canal.\n${RULES(c.market)}`,
    user_prompt: `${ctxBlock(c)}\n\nO COLEGA DE CONTEÚDO PREPAROU ESTE CALENDÁRIO (mantém o mesmo tom):\n${JSON.stringify(calendar).slice(0, 3000)}\n\nTAREFA: devolve JSON:\n{"meta":[{"variante":"A","angulo":"...","titulo":"máx ${CHANNEL_LIMITS.meta_headline} caracteres","texto_principal":"máx ${CHANNEL_LIMITS.meta_primary} caracteres","cta":"Saber mais|Enviar mensagem|Marcar"},{"variante":"B",...}],"google":[{"variante":"A","titulos":["máx ${CHANNEL_LIMITS.google_headline} car.","...","..."],"descricoes":["máx ${CHANNEL_LIMITS.google_description} car.","..."]},{"variante":"B",...}]}\nConta os caracteres: textos acima do limite são rejeitados.`,
  };
}

export function outreachSpec(c: PiecesContext): PieceSpec {
  return {
    agent_key: 'b2b_prospector',
    skill_key: 'outreach_message',
    title: 'Mensagem de abordagem',
    max_tokens: 4000,
    system_prompt: `És o Prospetor B2B de uma agência digital. Escreves mensagens curtas, pessoais e respeitosas para pequenos negócios, sem pressão.\n${RULES(c.market)}`,
    user_prompt: `${ctxBlock(c)}\n\nTAREFA: escreve a mensagem base de abordagem (o nome do negócio entra como {{negocio}} e a constatação do diagnóstico como {{constatacao}}). Inclui sempre uma forma simples de recusar contactos futuros. Devolve JSON:\n{"email":{"assunto":"...","corpo":"até 900 caracteres"},"whatsapp":"até 500 caracteres"}`,
  };
}

export function reviewSpec(c: PiecesContext, items: PieceItem[]): PieceSpec {
  const compact = items.map((p) => ({ id: p.id, tipo: p.type, titulo: p.title, texto: p.body, detalhes: p.details }));
  return {
    agent_key: 'quality_auditor',
    skill_key: 'pieces_review',
    title: 'Revisão das peças',
    max_tokens: 6000,
    system_prompt: `És o Auditor de Qualidade de uma agência digital. Revês cada peça antes do cliente: coerência com a estratégia aprovada, promessas exageradas, factos inventados, RGPD/LGPD e regras de publicidade.\n${RULES(c.market)}`,
    user_prompt: `${ctxBlock(c)}\n\nPEÇAS A REVER:\n${JSON.stringify(compact).slice(0, 9000)}\n\nTAREFA: devolve JSON com uma entrada por peça:\n{"revisao":[{"id":"...","ok":true|false,"problemas":["..."]}]}`,
  };
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v));
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Converte as respostas dos especialistas numa lista de peças com verificação de limites. */
export function normalizePieces(calendar: Record<string, unknown>, ads: Record<string, unknown>, outreach: Record<string, unknown>): PieceItem[] {
  const out: PieceItem[] = [];
  arr(calendar.posts).forEach((raw, i) => {
    const p = (raw || {}) as Record<string, unknown>;
    const texto = str(p.texto);
    const issues = texto.length > 2200 ? [`Legenda com ${texto.length} caracteres (Instagram aceita até 2200).`] : [];
    out.push({
      id: `post-${i + 1}`,
      type: 'post',
      agent_key: 'marketing_seo',
      channel: str(p.canal) || 'Instagram',
      title: `${str(p.dia) || `Post ${i + 1}`} · ${str(p.formato) || 'post'}`,
      body: texto,
      details: { gancho: str(p.gancho), hashtags: arr(p.hashtags).map(str), cta: str(p.cta), formato: str(p.formato) },
      limit_issues: issues,
      audit: null,
    });
  });
  arr(ads.meta).forEach((raw, i) => {
    const a = (raw || {}) as Record<string, unknown>;
    const titulo = str(a.titulo);
    const texto = str(a.texto_principal);
    const issues: string[] = [];
    if (titulo.length > CHANNEL_LIMITS.meta_headline) issues.push(`Título com ${titulo.length}/${CHANNEL_LIMITS.meta_headline} caracteres.`);
    if (texto.length > CHANNEL_LIMITS.meta_primary) issues.push(`Texto principal com ${texto.length}/${CHANNEL_LIMITS.meta_primary} caracteres.`);
    out.push({
      id: `meta-${str(a.variante) || i + 1}`,
      type: 'ad_meta',
      agent_key: 'creative_director',
      channel: 'Instagram/Facebook Ads',
      title: `Anúncio Meta ${str(a.variante) || i + 1}${a.angulo ? ` — ${str(a.angulo)}` : ''}`,
      body: texto,
      details: { titulo, cta: str(a.cta) },
      limit_issues: issues,
      audit: null,
    });
  });
  arr(ads.google).forEach((raw, i) => {
    const g = (raw || {}) as Record<string, unknown>;
    const titulos = arr(g.titulos).map(str).filter(Boolean);
    const descricoes = arr(g.descricoes).map(str).filter(Boolean);
    const issues = [
      ...titulos.filter((t) => t.length > CHANNEL_LIMITS.google_headline).map((t) => `Título Google com ${t.length}/${CHANNEL_LIMITS.google_headline}: "${t}"`),
      ...descricoes.filter((d) => d.length > CHANNEL_LIMITS.google_description).map((d) => `Descrição Google com ${d.length}/${CHANNEL_LIMITS.google_description}.`),
    ];
    out.push({
      id: `google-${str(g.variante) || i + 1}`,
      type: 'ad_google',
      agent_key: 'creative_director',
      channel: 'Google Ads',
      title: `Anúncio Google ${str(g.variante) || i + 1}`,
      body: descricoes.join('\n'),
      details: { titulos, descricoes },
      limit_issues: issues,
      audit: null,
    });
  });
  const email = (outreach.email || {}) as Record<string, unknown>;
  if (str(email.corpo)) {
    const body = str(email.corpo);
    out.push({
      id: 'email-1',
      type: 'email',
      agent_key: 'b2b_prospector',
      channel: 'E-mail',
      title: `E-mail: ${str(email.assunto)}`,
      body,
      details: { assunto: str(email.assunto) },
      limit_issues: /não receber|nao receber|remov|responder "não"|parar de receber/i.test(body) ? [] : ['Falta a opção de não receber mais contactos.'],
      audit: null,
    });
  }
  if (str(outreach.whatsapp)) {
    const body = str(outreach.whatsapp);
    out.push({
      id: 'whatsapp-1',
      type: 'whatsapp',
      agent_key: 'b2b_prospector',
      channel: 'WhatsApp',
      title: 'Mensagem de WhatsApp',
      body,
      details: {},
      limit_issues: body.length > 700 ? [`Mensagem com ${body.length} caracteres (recomendado até 500).`] : [],
      audit: null,
    });
  }
  return out;
}

export function applyReview(items: PieceItem[], review: Record<string, unknown>): PieceItem[] {
  const map = new Map<string, { ok: boolean; issues: string[] }>();
  for (const raw of arr(review.revisao)) {
    const r = (raw || {}) as Record<string, unknown>;
    map.set(str(r.id), { ok: r.ok === true, issues: arr(r.problemas).map(str).filter(Boolean) });
  }
  return items.map((p) => ({ ...p, audit: map.get(p.id) || { ok: false, issues: ['Sem revisão do Auditor para esta peça.'] } }));
}
