/**
 * Motor de campanhas comerciais (Bloco D) — cadeia de especialistas com passagem estruturada de resultados.
 *
 * ops_director → commercial_analyst → marketing_seo → creative_director → traffic_manager → finance_analyst → quality_auditor
 *
 * Geração por regras a partir de DADOS REAIS da oportunidade (lead da prospeção ou produto importado):
 * sem chamadas pagas, sem inventar problemas, preços, vendas ou métricas. Tudo o que não é conhecido
 * fica marcado como "a confirmar". Nada é publicado ou enviado: o pacote termina em aprovação humana.
 */

export type CampaignChannel = 'meta_facebook' | 'meta_instagram' | 'google_search' | 'email' | 'whatsapp';
export type CampaignObjective = 'leads' | 'sales' | 'traffic' | 'awareness';

export interface CampaignOptions {
  market: 'PT' | 'BR';
  channels: CampaignChannel[];
  objective: CampaignObjective;
  monthly_budget_cents: number; // orçamento PREVISTO de anúncios (não é gasto)
  currency: 'EUR' | 'BRL' | 'USD';
  landing_url: string;
  image_urls: string[];
}

export interface AgentStep<T = Record<string, unknown>> {
  agent_key: string;
  task_key: string;
  title: string;
  input_summary: string;
  output: T;
  sources_used: string[];
  duration_ms: number;
}

export const CHANNEL_LABELS: Record<CampaignChannel, string> = {
  meta_facebook: 'Facebook (Meta Ads)',
  meta_instagram: 'Instagram (Meta Ads)',
  google_search: 'Google Ads (Pesquisa)',
  email: 'E-mail comercial',
  whatsapp: 'WhatsApp (mensagem 1-a-1)',
};

export const AD_CONNECTORS = [
  { key: 'meta_business', label: 'Meta Business (Facebook/Instagram)', channels: ['meta_facebook', 'meta_instagram'], status: 'awaiting_connection', requirement: 'Conta Meta Business + app com permissões ads_management/pages_manage_posts e token aprovado.' },
  { key: 'google_ads', label: 'Google Ads', channels: ['google_search'], status: 'awaiting_connection', requirement: 'Conta Google Ads + developer token aprovado + OAuth da conta.' },
  { key: 'whatsapp_business', label: 'WhatsApp Business (canal oficial)', channels: ['whatsapp'], status: 'awaiting_connection', requirement: 'WhatsApp Business Platform (Cloud API) com número verificado e modelos aprovados.' },
  { key: 'email_resend', label: 'E-mail (Resend)', channels: ['email'], status: 'disabled_outside_production', requirement: 'Envio só em produção, com aprovação e opt-out (RGPD/LGPD).' },
] as const;

const LIMITS = { meta_headline: 40, meta_primary: 125, google_headline: 30, google_description: 90 };
const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`);
const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 40);

export function buildUtmUrl(base: string, p: { source: string; medium: string; campaign: string; content?: string }): string {
  const u = new URL(base);
  u.searchParams.set('utm_source', p.source);
  u.searchParams.set('utm_medium', p.medium);
  u.searchParams.set('utm_campaign', p.campaign);
  if (p.content) u.searchParams.set('utm_content', p.content);
  return u.toString();
}

export function validateOptions(raw: Record<string, unknown>): CampaignOptions {
  const market = raw.market === 'BR' ? 'BR' : 'PT';
  const allowed: CampaignChannel[] = ['meta_facebook', 'meta_instagram', 'google_search', 'email', 'whatsapp'];
  const channels = (Array.isArray(raw.channels) ? raw.channels : []).filter((c): c is CampaignChannel => allowed.includes(c as CampaignChannel));
  const objective = (['leads', 'sales', 'traffic', 'awareness'] as const).includes(raw.objective as CampaignObjective) ? (raw.objective as CampaignObjective) : 'leads';
  const budget = Math.max(0, Math.min(10_000_00, Math.round(Number(raw.monthly_budget_cents) || 0)));
  let landing = String(raw.landing_url || '').trim() || 'https://umbulab.com/diagnostico-digital';
  try {
    const u = new URL(landing);
    if (u.protocol !== 'https:') throw new Error('https');
    landing = u.toString();
  } catch {
    throw new Error('URL de destino inválido: use um endereço https.');
  }
  const images = (Array.isArray(raw.image_urls) ? raw.image_urls : [])
    .map((x) => String(x).trim())
    .filter(Boolean)
    .slice(0, 6);
  for (const img of images) {
    let ok = false;
    try {
      const u = new URL(img);
      ok = u.protocol === 'https:' && /\.(png|jpe?g|webp)$/i.test(u.pathname);
    } catch {
      ok = false;
    }
    if (!ok) throw new Error(`Imagem inválida (${img}): use URLs https de ficheiros .png, .jpg ou .webp.`);
  }
  return {
    market,
    channels: channels.length ? channels : ['meta_instagram', 'meta_facebook', 'google_search'],
    objective,
    monthly_budget_cents: budget,
    currency: raw.currency === 'BRL' ? 'BRL' : raw.currency === 'USD' ? 'USD' : market === 'BR' ? 'BRL' : 'EUR',
    landing_url: landing,
    image_urls: images,
  };
}

/** Categorias das fontes (OSM/Overture/Foursquare, em inglês) → português para os textos comerciais. */
const CATEGORY_PT: Array<[RegExp, string, string]> = [
  [/barber/, 'barbearia', 'barbearia'],
  [/hair|hairdresser/, 'cabeleireiro', 'salão de cabeleireiro'],
  [/nail/, 'salão de unhas', 'esmalteria'],
  [/beauty|esthetic|cosmetic|spa/, 'centro de estética', 'salão de beleza'],
  [/tattoo/, 'estúdio de tatuagem', 'estúdio de tatuagem'],
  [/bakery|pastry|patisserie|cake|confection/, 'pastelaria/padaria', 'padaria'],
  [/ice_cream|ice cream|gelato/, 'gelataria', 'sorveteria'],
  [/coffee|cafe|café/, 'café', 'cafeteria'],
  [/bar$|pub|hookah|lounge/, 'bar', 'bar'],
  [/fast_food|burger|snack|lanchonete/, 'snack-bar', 'lanchonete'],
  [/pizza/, 'pizzaria', 'pizzaria'],
  [/steakhouse|churrasc|barbecue/, 'churrasqueira', 'churrascaria'],
  [/restaurant|eatery|dining/, 'restaurante', 'restaurante'],
  [/grocery|supermarket|convenience|mini/, 'mercearia', 'mercadinho'],
  [/butcher/, 'talho', 'açougue'],
  [/dentist|dental/, 'clínica dentária', 'consultório odontológico'],
  [/doctor|clinic|medical|physician/, 'clínica', 'clínica'],
  [/physio|physical/, 'fisioterapia', 'fisioterapia'],
  [/optic|optometr/, 'ótica', 'ótica'],
  [/gym|fitness|crossfit/, 'ginásio', 'academia'],
  [/car_repair|automotive|auto|tire|tyre/, 'oficina', 'oficina mecânica'],
  [/laundr|dry_clean/, 'lavandaria', 'lavanderia'],
  [/florist/, 'florista', 'floricultura'],
  [/pet|veterinar/, 'clínica/loja de animais', 'pet shop'],
  [/hotel|guest|hostel|lodging/, 'alojamento', 'pousada'],
  [/real_estate|estate_agent/, 'imobiliária', 'imobiliária'],
  [/lawyer|legal/, 'escritório de advogados', 'escritório de advocacia'],
  [/account/, 'contabilista', 'escritório de contabilidade'],
];
export function categoryPt(raw: string | null | undefined, market: 'PT' | 'BR'): string {
  const k = String(raw || '').toLowerCase();
  const hit = CATEGORY_PT.find(([re]) => re.test(k));
  return hit ? (market === 'PT' ? hit[1] : hit[2]) : market === 'PT' ? 'negócio local' : 'negócio local';
}

const money = (cents: number, cur: string) => `${(cents / 100).toFixed(2).replace('.', ',')} ${cur}`;

/** Cadeia de especialistas para uma EMPRESA real encontrada na prospeção. */
export function buildLeadCampaign(lead: Record<string, any>, opts: CampaignOptions) {
  const steps: AgentStep[] = [];
  const t = () => Date.now();
  const facts: string[] = [];
  const name = String(lead.name || 'Empresa');
  const city = lead.city || lead.search_params?.city || null;
  const sectorLabel = categoryPt(lead.category, opts.market);
  const kind = lead.website_kind || (lead.website ? 'own' : 'not_identified');
  const tags: string[] = Array.isArray(lead.opportunity_tags) ? lead.opportunity_tags : [];
  const pt = opts.market === 'PT';
  if (lead.website) facts.push(`Website publicado na fonte: ${lead.website}`);
  if (kind === 'not_identified') facts.push('Website não identificado nas fontes consultadas (a confirmar).');
  if (kind === 'social_only') facts.push('Presença web apenas em redes sociais.');
  if (kind === 'aggregator') facts.push('Página principal numa plataforma de terceiros.');
  if (lead.phone || lead.email) facts.push('Contacto comercial público disponível.');
  if (lead.diagnostic_summary) facts.push(`Diagnóstico Digital: ${String(lead.diagnostic_summary).slice(0, 220)}`);
  if (lead.cnpj_validation?.situacao_cadastral) facts.push(`CNPJ ${lead.cnpj_validation.cnpj} — ${lead.cnpj_validation.situacao_cadastral}`);
  const sources = (lead.sources || [{ source: lead.source }]).map((s: { source: string }) => s.source);

  // 1. commercial_analyst — serviço e proposta de valor (só com evidências)
  let s0 = t();
  const service =
    kind === 'own' ? (lead.diagnostic_summary ? 'Otimização do website + SEO local' : 'Diagnóstico Digital + SEO local')
    : kind === 'aggregator' ? 'Website próprio com reservas/pedidos diretos'
    : 'Website profissional + Perfil Google otimizado';
  const valueProp =
    kind === 'own'
      ? `Tornar o website de ${name} mais rápido, seguro e visível nas pesquisas locais${city ? ` em ${city}` : ''}, com medições antes e depois.`
      : `${pt ? 'Um website próprio' : 'Um site próprio'} para ${name}${tags.find((x) => /agendamento|marca|reserva|pedido|encomenda|catálogo/i.test(x)) ? ` com ${tags.find((x) => /agendamento|marca|reserva|pedido|encomenda|catálogo/i.test(x))!.toLowerCase()}` : ''}, ${pt ? 'fácil de encontrar' : 'fácil de achar'} no Google${city ? ` por quem procura ${sectorLabel} em ${city}` : ''}.`;
  const whatsappDraft = pt
    ? `Bom dia! Sou da UmbuLab, uma agência digital${city ? ` que trabalha com negócios de ${city}` : ''}. ${kind === 'own' ? `Vimos o website de ${name} e podemos enviar-lhe um Diagnóstico Digital gratuito, com medições reais.` : `Não encontrámos um website de ${name} nas fontes públicas que consultámos. Podemos mostrar-lhe, sem custos, como ${sectorLabel === 'negócio local' ? 'o seu negócio' : `uma ${sectorLabel}`} pode atrair mais clientes pelo Google.`} Faz sentido?`
    : `Olá! Sou da UmbuLab, uma agência digital${city ? ` que trabalha com negócios de ${city}` : ''}. ${kind === 'own' ? `Vi o site da ${name} e posso te enviar um Diagnóstico Digital gratuito, com medições reais.` : `Não encontrei um site da ${name} nas fontes públicas que consultei. Posso te mostrar, sem custo, como ${sectorLabel === 'negócio local' ? 'seu negócio' : `uma ${sectorLabel}`} pode atrair mais clientes pelo Google.`} Faz sentido?`;
  steps.push({
    agent_key: 'commercial_analyst',
    task_key: 'offer_value_proposition',
    title: 'Serviço a vender e proposta de valor',
    input_summary: `Lead ${name} (${sectorLabel}${city ? `, ${city}` : ''}); presença web: ${kind}; fontes: ${sources.join(', ')}`,
    output: {
      service,
      value_proposition: valueProp,
      evidence_used: facts,
      opportunity_tags: tags,
      unknowns: ['Faturação e orçamento do cliente', 'Existência de website não listado nas fontes', 'Concorrência direta na rua/bairro'],
      proposal: {
        to: name,
        scope: kind === 'own'
          ? ['Diagnóstico técnico completo (desempenho, segurança, SEO)', 'Plano de correções priorizado', 'Otimização do Perfil Google e SEO local']
          : ['Website rápido e responsivo (até 5 páginas)', tags[1] ? `${tags[1]}` : 'Formulário de contacto e WhatsApp', 'Perfil Google otimizado e SEO local'],
        investment: 'A definir após conversa (preço fixo em contrato).',
        timeline: 'A definir no briefing.',
      },
    },
    sources_used: sources,
    duration_ms: t() - s0,
  });

  // 2. marketing_seo — estratégia de conteúdo e palavras-chave locais
  s0 = t();
  const kw = [
    `${sectorLabel.toLowerCase()}${city ? ` ${city}` : ''}`,
    pt ? `criação de sites${city ? ` ${city}` : ''}` : `criação de site${city ? ` ${city}` : ''}`,
    `website para ${sectorLabel.toLowerCase()}`,
    `seo local${city ? ` ${city}` : ''}`,
  ];
  steps.push({
    agent_key: 'marketing_seo',
    task_key: 'content_strategy',
    title: 'Estratégia de conteúdo e SEO local',
    input_summary: `Serviço: ${service}; setor ${sectorLabel}; mercado ${opts.market}`,
    output: {
      keywords_to_validate: kw,
      note: 'Volumes de pesquisa desconhecidos: validar no Google Keyword Planner antes de investir.',
      content_pillars: ['Casos antes/depois (com autorização)', `Dicas de presença online para ${sectorLabel.toLowerCase()}`, 'Diagnóstico Digital gratuito como oferta de entrada'],
    },
    sources_used: ['proposta do commercial_analyst'],
    duration_ms: t() - s0,
  });

  // 3. creative_director — textos (sem afirmações não verificadas)
  s0 = t();
  const campaignSlug = slug(`${sectorLabel}-${city || opts.market}`);
  const headlines = [
    clip(pt ? `Website para ${sectorLabel}` : `Site para ${sectorLabel}`, LIMITS.meta_headline),
    clip(pt ? 'Mais clientes a encontrar o seu negócio' : 'Mais clientes encontrando seu negócio', LIMITS.meta_headline),
    clip('Diagnóstico Digital gratuito', LIMITS.meta_headline),
  ];
  const primaryA = clip(
    pt
      ? `Os seus clientes procuram no Google${city ? ` em ${city}` : ''}. Mostramos-lhe, sem custos, como está a sua presença online.`
      : `Seus clientes procuram no Google${city ? ` em ${city}` : ''}. Mostramos, sem custo, como está sua presença online.`,
    LIMITS.meta_primary
  );
  const primaryB = clip(
    pt
      ? `Site rápido, contacto por WhatsApp e presença no Google para ${sectorLabel}. Preço fixo, prazo em contrato.`
      : `Site rápido, contato por WhatsApp e presença no Google para ${sectorLabel}. Preço fixo e prazo em contrato.`,
    LIMITS.meta_primary
  );
  const cta = opts.objective === 'leads' ? (pt ? 'Pedir diagnóstico gratuito' : 'Pedir diagnóstico grátis') : 'Saber mais';
  const emailText = [
    pt ? 'Bom dia,' : 'Olá, tudo bem?',
    '',
    pt ? `Sou da UmbuLab. ${valueProp}` : `Sou da UmbuLab. ${valueProp}`,
    ...facts.filter((f) => !f.startsWith('CNPJ')).slice(0, 2).map((f) => `• ${f}`),
    '',
    `Proposta: ${service}, com preço fixo e prazo em contrato.`,
    pt ? 'Podemos falar 15 minutos esta semana?' : 'Podemos conversar 15 minutos essa semana?',
    '',
    pt
      ? 'Se não quiser receber mais contactos, responda "não" e removemos o seu registo.'
      : 'Se não quiser receber mais contatos, responda "não" e removemos seu cadastro.',
  ].join('\n');
  steps.push({
    agent_key: 'creative_director',
    task_key: 'creatives',
    title: 'Criativos: anúncios, posts e mensagens',
    input_summary: `Proposta de valor + palavras-chave + canais ${opts.channels.join(', ')}`,
    output: {
      ab_variants: [
        { variant: 'A', angle: 'Diagnóstico gratuito', headline: headlines[2], primary_text: primaryA, cta },
        { variant: 'B', angle: 'Website com preço fixo', headline: headlines[0], primary_text: primaryB, cta },
      ],
      google_ads: {
        headlines: [clip(`Sites para ${sectorLabel}`, LIMITS.google_headline), clip('Diagnóstico Digital Grátis', LIMITS.google_headline), clip(`Preço Fixo${city ? ` em ${city}` : ''}`, LIMITS.google_headline)],
        descriptions: [clip(`Website rápido, SEO local e WhatsApp para ${sectorLabel.toLowerCase()}. Preço fixo e prazo em contrato.`, LIMITS.google_description)],
      },
      social_post: `${headlines[1]}\n\n${primaryA}\n\n👉 ${cta}`,
      email_draft: emailText,
      whatsapp_draft: whatsappDraft,
      images: opts.image_urls.length ? opts.image_urls : [],
      images_note: opts.image_urls.length ? 'Imagens fornecidas e validadas (https, formato de imagem).' : 'Sem imagens anexadas: usar imagens próprias da UmbuLab (não usar fotos do cliente sem autorização).',
    },
    sources_used: ['commercial_analyst', 'marketing_seo'],
    duration_ms: t() - s0,
  });

  return finishChain(steps, opts, {
    kind: 'lead',
    title: `Campanha — ${name}`,
    campaign_slug: campaignSlug,
    audience: {
      description: `Donos de ${sectorLabel.toLowerCase()} e pequenos negócios${city ? ` em ${city} e arredores` : ''}`,
      region: city ? `${city} (+15 km)` : opts.market,
      interests_to_validate: ['Pequenas empresas', 'Empreendedorismo', sectorLabel],
    },
    max_cpa_cents: null,
  });
}

/** Cadeia de especialistas para um PRODUTO importado (infoproduto/afiliado ou dropshipping). */
export function buildProductCampaign(product: Record<string, any>, opts: CampaignOptions) {
  const steps: AgentStep[] = [];
  const t = () => Date.now();
  const name = String(product.name);
  const econ = product.scoring?.economics || {};
  const pt = opts.market === 'PT';
  const isAffiliate = product.model === 'infoproduct_affiliate';
  const priceTxt = product.sale_price != null ? `${String(product.sale_price).replace('.', ',')} ${product.currency}` : 'preço a confirmar';

  let s0 = t();
  steps.push({
    agent_key: 'commercial_analyst',
    task_key: 'offer_value_proposition',
    title: 'Viabilidade e proposta de valor',
    input_summary: `${name} (${product.platform}, ${product.model}); preço ${priceTxt}; fonte: ${product.provenance?.source_label || 'importação'}`,
    output: {
      offer: isAffiliate ? `Promoção como afiliado de "${name}"` : `Venda de "${name}" (${product.model === 'dropshipping' ? 'dropshipping' : 'revenda'})`,
      price_on_source: priceTxt,
      unit_profit: econ.unit_profit ?? null,
      margin_or_commission_pct: econ.margin_pct ?? null,
      economics_confidence: econ.confidence || 'unknown',
      stage: product.stage,
      warnings: [
        ...(econ.unit_profit == null ? ['Lucro por venda desconhecido: não é possível definir CPA máximo com segurança.'] : []),
        ...(product.stage === 'found' ? ['Afiliação/revenda ainda não autorizada: não divulgar antes de confirmar.'] : []),
      ],
    },
    sources_used: [product.platform, 'importação com proveniência'],
    duration_ms: t() - s0,
  });

  s0 = t();
  steps.push({
    agent_key: 'marketing_seo',
    task_key: 'content_strategy',
    title: 'Estratégia de conteúdo',
    input_summary: `Categoria ${product.category || 'desconhecida'}; mercado ${opts.market}`,
    output: {
      keywords_to_validate: [name.toLowerCase(), `${product.category || 'produto'} ${pt ? 'portugal' : 'brasil'}`, `melhor ${product.category || 'produto'}`],
      note: 'Procura e concorrência por confirmar com dados reais antes de investir.',
      angles: isAffiliate ? ['Transformação/resultado prometido pelo produtor (sem exagerar)', 'Prova social oficial do produtor', 'Garantia oficial da plataforma'] : ['Utilidade no dia a dia', 'Preço', 'Entrega para ' + (pt ? 'Portugal' : 'Brasil')],
    },
    sources_used: ['commercial_analyst'],
    duration_ms: t() - s0,
  });

  s0 = t();
  const disclosure = isAffiliate ? (pt ? 'Link de afiliado.' : '#publi — link de afiliado.') : pt ? '#publicidade' : '#publi';
  const cta = opts.objective === 'sales' ? (pt ? 'Comprar agora' : 'Comprar agora') : 'Saber mais';
  const shippingTxt = product.shipping_days ? `Entrega estimada em ~${product.shipping_days} dias.` : '';
  steps.push({
    agent_key: 'creative_director',
    task_key: 'creatives',
    title: 'Criativos: títulos, copy e variações A/B',
    input_summary: `Proposta + ângulos + canais ${opts.channels.join(', ')}`,
    output: {
      ab_variants: [
        { variant: 'A', angle: 'Benefício', headline: clip(name, LIMITS.meta_headline), primary_text: clip(`${name}: ${product.category ? `para quem procura ${String(product.category).toLowerCase()}` : 'veja os detalhes'}. ${shippingTxt} ${disclosure}`.replace(/\s+/g, ' ').trim(), LIMITS.meta_primary), cta },
        { variant: 'B', angle: 'Preço', headline: clip(`${name} por ${priceTxt}`, LIMITS.meta_headline), primary_text: clip(`Preço indicado na loja de origem: ${priceTxt}. ${disclosure}`, LIMITS.meta_primary), cta },
      ],
      google_ads: {
        headlines: [clip(name, LIMITS.google_headline), clip(`Por ${priceTxt}`, LIMITS.google_headline)],
        descriptions: [clip(`${name}. ${shippingTxt} Veja condições na página oficial.`, LIMITS.google_description)],
      },
      social_post: `${name}\n\n${product.category ? `Categoria: ${product.category}\n` : ''}Preço na origem: ${priceTxt}\n\n${disclosure}`,
      images: opts.image_urls,
      images_note: opts.image_urls.length ? 'Imagens fornecidas e validadas (https, formato de imagem). Confirmar direitos de uso.' : 'Sem imagens: usar apenas imagens oficiais autorizadas pelo produtor/fornecedor.',
    },
    sources_used: ['commercial_analyst', 'marketing_seo'],
    duration_ms: t() - s0,
  });

  return finishChain(steps, opts, {
    kind: 'product',
    title: `Campanha — ${name}`,
    campaign_slug: slug(name),
    audience: {
      description: `Público ${pt ? 'em Portugal' : 'no Brasil'} interessado em ${product.category || 'esta categoria'}`,
      region: pt ? 'Portugal' : 'Brasil',
      interests_to_validate: [product.category || 'categoria do produto'],
    },
    max_cpa_cents: econ.unit_profit != null ? Math.max(0, Math.round(econ.unit_profit * 100 * 0.7)) : null,
  });
}

/** traffic_manager → finance_analyst → quality_auditor (comum aos dois tipos). */
function finishChain(
  steps: AgentStep[],
  opts: CampaignOptions,
  meta: { kind: 'lead' | 'product'; title: string; campaign_slug: string; audience: Record<string, unknown>; max_cpa_cents: number | null }
) {
  const t = () => Date.now();
  const creatives = steps.find((s) => s.agent_key === 'creative_director')!.output as Record<string, any>;

  let s0 = t();
  const channelPlans = opts.channels.map((ch) => {
    const medium = ch === 'google_search' ? 'cpc' : ch === 'email' ? 'email' : ch === 'whatsapp' ? 'whatsapp' : 'paid_social';
    const source = ch === 'meta_facebook' ? 'facebook' : ch === 'meta_instagram' ? 'instagram' : ch === 'google_search' ? 'google' : ch;
    return {
      channel: ch,
      label: CHANNEL_LABELS[ch],
      utm_urls: (creatives.ab_variants as Array<{ variant: string }>).map((v) => ({
        variant: v.variant,
        url: buildUtmUrl(opts.landing_url, { source, medium, campaign: meta.campaign_slug, content: `variante-${v.variant.toLowerCase()}` }),
      })),
      connector: AD_CONNECTORS.find((c) => (c.channels as readonly string[]).includes(ch)) || null,
    };
  });
  const paid = opts.channels.filter((c) => c.startsWith('meta_') || c === 'google_search');
  const split = paid.length ? Math.floor(opts.monthly_budget_cents / paid.length) : 0;
  steps.push({
    agent_key: 'traffic_manager',
    task_key: 'campaign_structure',
    title: 'Estrutura da campanha, públicos e UTMs',
    input_summary: `Objetivo ${opts.objective}; canais ${opts.channels.join(', ')}; orçamento previsto ${money(opts.monthly_budget_cents, opts.currency)}/mês`,
    output: {
      objective: opts.objective,
      audience: meta.audience,
      channels: channelPlans,
      budget_split: paid.map((c) => ({ channel: c, monthly_cents: split })),
      ab_test: 'Testar variantes A e B com o mesmo orçamento durante 7 dias e manter a de menor custo por resultado.',
      publication: 'Não publicado: conectores de anúncios aguardam conexão e aprovação.',
    },
    sources_used: ['creative_director'],
    duration_ms: t() - s0,
  });

  s0 = t();
  const financeFlags: string[] = [];
  if (opts.monthly_budget_cents > 0) financeFlags.push('Orçamento de anúncios é PREVISTO: requer aprovação explícita antes de qualquer ativação.');
  if (meta.kind === 'product' && meta.max_cpa_cents == null) financeFlags.push('Sem lucro por venda conhecido: CPA máximo indefinido — não investir até confirmar.');
  steps.push({
    agent_key: 'finance_analyst',
    task_key: 'budget_check',
    title: 'Custos, limites e margem',
    input_summary: `Orçamento previsto ${money(opts.monthly_budget_cents, opts.currency)}/mês`,
    output: {
      planned_ad_budget_cents: opts.monthly_budget_cents,
      currency: opts.currency,
      ai_cost_cents: 0,
      max_cpa_cents: meta.max_cpa_cents,
      max_cpa_rule: meta.max_cpa_cents != null ? 'CPA máximo = 70% do lucro por venda (margem de segurança de 30%).' : null,
      flags: financeFlags,
      spend_activated: false,
    },
    sources_used: ['traffic_manager', 'commercial_analyst'],
    duration_ms: t() - s0,
  });

  s0 = t();
  const checks: Array<{ check: string; ok: boolean; detail: string }> = [];
  for (const v of creatives.ab_variants as Array<{ variant: string; headline: string; primary_text: string }>) {
    checks.push({ check: `Título variante ${v.variant} ≤ ${LIMITS.meta_headline}`, ok: v.headline.length <= LIMITS.meta_headline, detail: `${v.headline.length} caracteres` });
    checks.push({ check: `Texto variante ${v.variant} ≤ ${LIMITS.meta_primary}`, ok: v.primary_text.length <= LIMITS.meta_primary, detail: `${v.primary_text.length} caracteres` });
  }
  for (const h of (creatives.google_ads?.headlines || []) as string[]) checks.push({ check: `Título Google ≤ ${LIMITS.google_headline}`, ok: h.length <= LIMITS.google_headline, detail: h });
  checks.push({ check: 'URL de destino https com UTMs', ok: channelPlans.every((c) => c.utm_urls.every((u) => u.url.startsWith('https://') && u.url.includes('utm_campaign='))), detail: opts.landing_url });
  checks.push({ check: 'Sem envio nem publicação automáticos', ok: true, detail: 'Pacote em rascunho até aprovação humana.' });
  if (meta.kind === 'lead') checks.push({ check: 'Mensagens com opção de recusa (RGPD/LGPD)', ok: /removemos/.test(String(creatives.email_draft || '')), detail: 'opt-out no e-mail' });
  if (meta.kind === 'product') checks.push({ check: 'Divulgação identificada como publicidade/afiliado', ok: (creatives.ab_variants as Array<{ primary_text: string }>).every((v) => /#publi|publicidade|afiliado/i.test(v.primary_text)), detail: 'aviso nos textos' });
  steps.push({
    agent_key: 'quality_auditor',
    task_key: 'quality_check',
    title: 'Verificação de qualidade e conformidade',
    input_summary: 'Pacote completo dos especialistas',
    output: { checks, passed: checks.every((c) => c.ok), note: 'Afirmações limitadas a factos registados nas fontes; dados desconhecidos ficam "a confirmar".' },
    sources_used: steps.map((s) => s.agent_key),
    duration_ms: t() - s0,
  });

  return {
    title: meta.title,
    kind: meta.kind,
    campaign_slug: meta.campaign_slug,
    options: opts,
    steps,
    summary_for_voice: '',
  };
}

/** Resumo falado pelo Diretor de Operações (texto natural, sem códigos nem Markdown). */
export function buildVoiceSummary(c: { title: string; steps: AgentStep[]; options: CampaignOptions }, status: string): string {
  const agents = c.steps.map((s) => s.agent_key);
  const names: Record<string, string> = {
    ops_director: 'o diretor de operações',
    commercial_analyst: 'o estrategista comercial',
    marketing_seo: 'a especialista de SEO',
    creative_director: 'o diretor criativo',
    traffic_manager: 'o gestor de tráfego',
    finance_analyst: 'o analista financeiro',
    quality_auditor: 'o auditor de qualidade',
  };
  const quality = c.steps.find((s) => s.agent_key === 'quality_auditor')?.output as { passed?: boolean } | undefined;
  const stateText = status === 'approved' ? 'Foi aprovada e está pronta, mas não foi publicada.' : status === 'rejected' ? 'Foi rejeitada e pode ser refeita.' : 'Está à espera da sua aprovação. Nada foi enviado nem publicado.';
  return `${c.title.replace('Campanha — ', 'A campanha para ')}. Trabalharam ${agents.length} especialistas: ${agents.map((a) => names[a] || a).join(', ')}. Canais previstos: ${c.options.channels.map((ch) => CHANNEL_LABELS[ch]).join(', ')}. A verificação de qualidade ${quality?.passed ? 'passou' : 'encontrou pontos a corrigir'}. ${stateText}`;
}
