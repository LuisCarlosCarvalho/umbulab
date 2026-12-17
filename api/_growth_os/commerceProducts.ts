/**
 * Comércio digital (affiliate_ecom + commercial_analyst): infoprodutos, afiliados e dropshipping.
 *
 * Fontes: nesta fase nenhuma plataforma oferece catálogo público sem credenciais
 * (Mercado Livre API → 403 sem app; Hotmart/Kiwify → só dados do próprio produtor;
 * AliExpress/Amazon/Shopee → programas de afiliados com chave). Por isso a entrada real é a
 * IMPORTAÇÃO ESTRUTURADA de dados fornecidos pelo administrador, com proveniência obrigatória.
 *
 * Regras: nada é inventado. Campos não fornecidos ficam "desconhecidos" e não pontuam.
 * Estimativas (impostos, taxas) são identificadas como tal.
 */

export type ProductModel = 'infoproduct_affiliate' | 'dropshipping' | 'resale';
export type CommerceStage = 'found' | 'affiliation_available' | 'affiliation_authorized' | 'ready_for_promotion' | 'sale_proven';
export type Destination = 'PT' | 'BR';

export const COMMERCE_STAGE_LABELS: Record<CommerceStage, string> = {
  found: 'Produto encontrado',
  affiliation_available: 'Permite afiliação',
  affiliation_authorized: 'Afiliação autorizada',
  ready_for_promotion: 'Preparado para divulgação',
  sale_proven: 'Venda comprovada',
};

export const COMMERCE_CONNECTORS = [
  { key: 'hotmart', label: 'Hotmart', model: 'infoproduct_affiliate', status: 'awaiting_connection', requirement: 'Conta Hotmart + credenciais da API de desenvolvedor (dá acesso aos produtos/vendas da sua conta, não ao marketplace inteiro).' },
  { key: 'kiwify', label: 'Kiwify', model: 'infoproduct_affiliate', status: 'awaiting_connection', requirement: 'Conta Kiwify + chave de API (vendas e produtos da sua conta).' },
  { key: 'mercado_livre', label: 'Mercado Livre', model: 'resale', status: 'awaiting_connection', requirement: 'Aplicação registada no Mercado Livre Developers (OAuth). A pesquisa pública da API responde 403 sem autenticação.' },
  { key: 'aliexpress', label: 'AliExpress (Portals / Dropshipping)', model: 'dropshipping', status: 'awaiting_connection', requirement: 'Conta AliExpress Portals ou Open Platform (app key + secret).' },
  { key: 'amazon', label: 'Amazon Associates (PA-API)', model: 'resale', status: 'awaiting_connection', requirement: 'Conta Amazon Associates aprovada com vendas qualificadas para obter chaves PA-API.' },
  { key: 'shopee', label: 'Shopee Afiliados', model: 'resale', status: 'awaiting_connection', requirement: 'Conta no programa de afiliados Shopee (acesso via portal/credenciais do programa).' },
  { key: 'temu', label: 'Temu', model: 'dropshipping', status: 'awaiting_connection', requirement: 'Sem API pública de catálogo para dropshipping; apenas programa de afiliados com conta.' },
] as const;

export interface CommerceProductInput {
  name: string;
  platform: string;
  product_url: string;
  model: ProductModel;
  currency: 'EUR' | 'BRL' | 'USD';
  sale_price: number | null; // preço ao cliente final verificado na fonte
  commission_pct?: number | null; // infoprodutos/afiliados
  supplier?: string | null; // dropshipping/revenda
  supplier_cost?: number | null;
  shipping_cost?: number | null;
  shipping_days?: number | null;
  destination?: Destination;
  category?: string | null;
  affiliation_status?: CommerceStage;
  demand_signal?: number | null; // 0–100, só se o admin tiver evidência (ex.: tendências, ranking)
  competition_level?: number | null; // 0–100 (100 = muita concorrência)
  rating?: number | null; // 0–5 reputação na fonte
  evidence_note?: string | null; // de onde veio o dado (ex.: "página do produto consultada em 24/11")
  affiliate_link?: string | null; // o link de afiliado do próprio Luis (hotlink), para onde a ligação rastreada redireciona
  affiliate_links?: ExtraAffiliateLink[]; // outros links de divulgação do mesmo produto
}

export interface ScoringWeights {
  demand: number;
  commission_margin: number;
  competition: number;
  quality: number;
  audience_fit: number;
  acquisition_cost: number;
  operational_risk: number;
}

export const DEFAULT_WEIGHTS: ScoringWeights = {
  demand: 25,
  commission_margin: 25,
  competition: 15,
  quality: 15,
  audience_fit: 10,
  acquisition_cost: 5,
  operational_risk: 5,
};

export class CommerceValidationError extends Error {}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

/** Valida uma linha importada. Exige URL https real da fonte e preço numérico quando indicado. */
export function validateProductRow(raw: Record<string, unknown>, index: number): CommerceProductInput {
  const where = `Linha ${index + 1}`;
  const name = String(raw.name || raw.nome || '').trim();
  if (name.length < 3) throw new CommerceValidationError(`${where}: nome do produto em falta.`);
  const url = String(raw.product_url || raw.url || '').trim();
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new CommerceValidationError(`${where}: URL do produto inválido (é obrigatório para manter a proveniência).`);
  }
  if (parsed.protocol !== 'https:') throw new CommerceValidationError(`${where}: o URL tem de ser https.`);
  const model = (['infoproduct_affiliate', 'dropshipping', 'resale'] as const).includes(raw.model as ProductModel)
    ? (raw.model as ProductModel)
    : null;
  if (!model) throw new CommerceValidationError(`${where}: modelo deve ser infoproduct_affiliate, dropshipping ou resale.`);
  const currency = String(raw.currency || raw.moeda || '').toUpperCase();
  if (!['EUR', 'BRL', 'USD'].includes(currency)) throw new CommerceValidationError(`${where}: moeda deve ser EUR, BRL ou USD.`);
  const salePrice = num(raw.sale_price ?? raw.preco);
  if (salePrice !== null && (salePrice <= 0 || salePrice > 1_000_000)) throw new CommerceValidationError(`${where}: preço fora do intervalo.`);
  const commission = num(raw.commission_pct);
  if (commission !== null && (commission < 0 || commission > 100)) throw new CommerceValidationError(`${where}: comissão (%) entre 0 e 100.`);
  const stage = (Object.keys(COMMERCE_STAGE_LABELS) as CommerceStage[]).includes(raw.affiliation_status as CommerceStage)
    ? (raw.affiliation_status as CommerceStage)
    : 'found';
  if (stage === 'sale_proven') {
    throw new CommerceValidationError(`${where}: "venda comprovada" não pode ser importada — só é marcada com evidência de venda real.`);
  }
  const clamp100 = (v: number | null) => (v === null ? null : Math.max(0, Math.min(100, v)));
  return {
    name: name.slice(0, 160),
    platform: String(raw.platform || raw.plataforma || parsed.hostname).slice(0, 60),
    product_url: parsed.href,
    model,
    currency: currency as 'EUR' | 'BRL' | 'USD',
    sale_price: salePrice,
    commission_pct: commission,
    supplier: raw.supplier ? String(raw.supplier).slice(0, 120) : null,
    supplier_cost: num(raw.supplier_cost),
    shipping_cost: num(raw.shipping_cost),
    shipping_days: num(raw.shipping_days),
    destination: raw.destination === 'BR' ? 'BR' : 'PT',
    category: raw.category ? String(raw.category).slice(0, 80) : null,
    affiliation_status: stage,
    demand_signal: clamp100(num(raw.demand_signal)),
    competition_level: clamp100(num(raw.competition_level)),
    rating: (() => {
      const r = num(raw.rating);
      return r === null ? null : Math.max(0, Math.min(5, r));
    })(),
    evidence_note: raw.evidence_note ? String(raw.evidence_note).slice(0, 300) : null,
    affiliate_link: validateAffiliateLink(raw.affiliate_link, where),
  };
}

/** Link de afiliado: opcional, mas quando existe tem de ser https (é para lá que o cliente é enviado). */
export function validateAffiliateLink(value: unknown, where = 'Link de afiliado'): string | null {
  const v = String(value ?? '').trim();
  if (!v) return null;
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    throw new CommerceValidationError(`${where}: link de afiliado inválido.`);
  }
  if (u.protocol !== 'https:') throw new CommerceValidationError(`${where}: o link de afiliado tem de ser https.`);
  if (v.length > 1000) throw new CommerceValidationError(`${where}: link de afiliado demasiado longo.`);
  return u.href;
}

/** Código curto da ligação rastreada (umbulab.com/r/<código>): 8 caracteres sem ambiguidades. */
export function newAffiliateCode(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(8);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

/** Canal indicado na ligação (?c=instagram). Valores fora do formato contam como "direto". */
/** Abreviaturas dos canais nas ligações curtas (umbulab.com/r/<código>/ig). */
export const CHANNEL_ALIASES: Record<string, string> = {
  ig: 'instagram', fb: 'facebook', wa: 'whatsapp', em: 'email', tt: 'tiktok', yt: 'youtube', si: 'site', cp: 'campanha', li: 'linkedin',
};
const ALIAS_BY_CHANNEL: Record<string, string> = Object.fromEntries(Object.entries(CHANNEL_ALIASES).map(([k, v]) => [v, k]));
/** Abreviatura do canal para a ligação curta (canais sem abreviatura ficam com o nome). */
export function shortChannel(channel: string): string {
  return ALIAS_BY_CHANNEL[channel] || channel;
}
/** Ligação curta pública: https://umbulab.com/r/<código>[/<canal>]. */
export function shortAffiliateLink(code: string, channel?: string, origin = 'https://umbulab.com', linkKey?: string | null): string {
  if (linkKey) return `${origin}/r/${code}/${shortChannel(channel || 'direto')}/${linkKey}`;
  return `${origin}/r/${code}${channel ? `/${shortChannel(channel)}` : ''}`;
}

/** Outros links de divulgação do mesmo produto (aula grátis, mini curso…): cada um com nome e ligação curta própria. */
export interface ExtraAffiliateLink {
  key: string;
  label: string;
  url: string;
}

const LINK_KEY_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
export function validateExtraAffiliateLinks(value: unknown, previous: ExtraAffiliateLink[] = []): ExtraAffiliateLink[] {
  if (!Array.isArray(value)) throw new CommerceValidationError('Outros links: formato inválido.');
  if (value.length > 12) throw new CommerceValidationError('Outros links: no máximo 12 por produto.');
  const out: ExtraAffiliateLink[] = [];
  for (const [i, raw] of value.entries()) {
    const item = (raw || {}) as Record<string, unknown>;
    const label = String(item.label ?? '').replace(/\s+/g, ' ').trim().slice(0, 90);
    if (label.length < 2) throw new CommerceValidationError(`Outros links, linha ${i + 1}: falta o nome do link.`);
    const url = validateAffiliateLink(item.url, `Outros links, "${label}"`);
    if (!url) throw new CommerceValidationError(`Outros links, "${label}": falta o link.`);
    // Mantém o código curto de um link que já existia (as ligações já divulgadas continuam a funcionar).
    const kept = previous.find((p) => p.url === url || (typeof item.key === 'string' && p.key === item.key));
    let key = kept?.key || '';
    while (!key || out.some((o) => o.key === key)) {
      key = Array.from({ length: 4 }, () => LINK_KEY_ALPHABET[Math.floor(Math.random() * LINK_KEY_ALPHABET.length)]).join('');
    }
    if (out.some((o) => o.url === url)) continue;
    out.push({ key, label, url });
  }
  return out;
}

export function normalizeClickChannel(value: unknown): string {
  const v = String(value ?? '').trim().toLowerCase();
  if (CHANNEL_ALIASES[v]) return CHANNEL_ALIASES[v];
  return /^[a-z0-9_-]{1,40}$/.test(v) ? v : 'direto';
}

const BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|discord|skype|linkedinbot|embedly|headless/i;
/** Pré-visualizações de links (WhatsApp, Facebook, robôs) não contam como cliques. */
export function isBotUserAgent(ua: unknown): boolean {
  return BOT_UA.test(String(ua ?? ''));
}

/**
 * Margem por unidade (dropshipping/revenda) ou comissão (afiliado). Impostos são ESTIMATIVAS
 * genéricas identificadas como tal — confirmar com contabilista.
 */
export function computeEconomics(p: CommerceProductInput, opts?: { platform_fee_pct?: number; payment_fee_pct?: number }) {
  const notes: string[] = [];
  if (p.model === 'infoproduct_affiliate') {
    if (p.sale_price === null || p.commission_pct === null || p.commission_pct === undefined) {
      return { kind: 'commission' as const, unit_profit: null, margin_pct: null, confidence: 'unknown' as const, notes: ['Preço ou comissão desconhecidos: comissão por venda não calculada.'] };
    }
    const unit = Math.round(p.sale_price * (p.commission_pct / 100) * 100) / 100;
    return { kind: 'commission' as const, unit_profit: unit, margin_pct: p.commission_pct, confidence: 'from_source' as const, notes: ['Comissão por venda = preço × % de comissão indicados na fonte.'] };
  }
  if (p.sale_price === null || p.supplier_cost === null || p.supplier_cost === undefined) {
    return { kind: 'margin' as const, unit_profit: null, margin_pct: null, confidence: 'unknown' as const, notes: ['Preço de venda ou custo do fornecedor desconhecidos: margem não calculada.'] };
  }
  const platformFee = (opts?.platform_fee_pct ?? 0) / 100;
  const paymentFee = (opts?.payment_fee_pct ?? 3) / 100;
  const shipping = p.shipping_cost ?? 0;
  if (p.shipping_cost === null || p.shipping_cost === undefined) notes.push('Portes desconhecidos: considerados 0 (margem otimista).');
  let importTaxes = 0;
  if (p.model === 'dropshipping') {
    if (p.destination === 'PT') {
      // UE: IVA de importação de 23% sobre (custo + portes) — regime IOSS; direitos aduaneiros ignorados < 150 €.
      importTaxes = (p.supplier_cost + shipping) * 0.23;
      notes.push('Estimativa PT/UE: IVA 23% sobre custo + portes (IOSS). Confirmar com contabilista.');
    } else {
      // BR: Remessa Conforme — imposto de importação 20% (≤ US$50) + ICMS ~17% (estimativa).
      importTaxes = (p.supplier_cost + shipping) * (1.2 * 1.17 - 1);
      notes.push('Estimativa BR: imposto de importação 20% + ICMS ~17% (Remessa Conforme ≤ US$50). Confirmar.');
    }
  }
  const fees = p.sale_price * (platformFee + paymentFee);
  notes.push(`Taxas: plataforma ${(platformFee * 100).toFixed(1)}% + pagamento ${(paymentFee * 100).toFixed(1)}% sobre o preço de venda.`);
  const unit = Math.round((p.sale_price - p.supplier_cost - shipping - importTaxes - fees) * 100) / 100;
  const marginPct = Math.round((unit / p.sale_price) * 1000) / 10;
  const allKnown = p.shipping_cost !== null && p.shipping_cost !== undefined;
  return { kind: 'margin' as const, unit_profit: unit, margin_pct: marginPct, confidence: allKnown ? ('estimate' as const) : ('low' as const), notes };
}

/** Pontuação transparente: só critérios com dados entram; pesos renormalizados; cada parcela explicada. */
export function scoreProduct(p: CommerceProductInput, weights: ScoringWeights = DEFAULT_WEIGHTS) {
  const econ = computeEconomics(p);
  const parts: Array<{ criterion: keyof ScoringWeights; label: string; value: number | null; weight: number; explanation: string }> = [
    { criterion: 'demand', label: 'Procura observada', value: p.demand_signal ?? null, weight: weights.demand, explanation: p.demand_signal == null ? 'Desconhecida (sem evidência fornecida).' : `Sinal de procura ${p.demand_signal}/100 indicado com evidência.` },
    {
      criterion: 'commission_margin',
      label: 'Comissão / margem',
      value: econ.margin_pct === null ? null : Math.max(0, Math.min(100, econ.margin_pct * 2)),
      weight: weights.commission_margin,
      explanation: econ.margin_pct === null ? 'Desconhecida.' : `${econ.kind === 'commission' ? 'Comissão' : 'Margem estimada'} de ${econ.margin_pct}% (50% ou mais = pontuação máxima).`,
    },
    { criterion: 'competition', label: 'Concorrência', value: p.competition_level == null ? null : 100 - p.competition_level, weight: weights.competition, explanation: p.competition_level == null ? 'Desconhecida.' : `Concorrência ${p.competition_level}/100 (menos concorrência pontua mais).` },
    { criterion: 'quality', label: 'Qualidade e reputação', value: p.rating == null ? null : (p.rating / 5) * 100, weight: weights.quality, explanation: p.rating == null ? 'Sem avaliação na fonte.' : `Avaliação ${p.rating}/5 na fonte.` },
    { criterion: 'audience_fit', label: 'Adequação ao público', value: p.destination ? 70 : null, weight: weights.audience_fit, explanation: 'Mercado de destino definido (PT/BR); afinar após briefing do público.' },
    { criterion: 'acquisition_cost', label: 'Custo de aquisição estimado', value: econ.unit_profit === null ? null : Math.max(0, Math.min(100, econ.unit_profit * 4)), weight: weights.acquisition_cost, explanation: econ.unit_profit === null ? 'Desconhecido.' : `Lucro por unidade ${econ.unit_profit} ${p.currency} cobre o custo de aquisição (25 ou mais = máximo).` },
    { criterion: 'operational_risk', label: 'Risco operacional', value: p.model === 'infoproduct_affiliate' ? 85 : p.shipping_days == null ? null : Math.max(0, 100 - p.shipping_days * 4), weight: weights.operational_risk, explanation: p.model === 'infoproduct_affiliate' ? 'Produto digital: sem stock nem logística.' : p.shipping_days == null ? 'Prazo de entrega desconhecido.' : `Entrega em ~${p.shipping_days} dias (prazos longos aumentam o risco).` },
  ];
  const known = parts.filter((x) => x.value !== null && x.weight > 0);
  const totalWeight = known.reduce((a, x) => a + x.weight, 0);
  const score = totalWeight > 0 ? Math.round(known.reduce((a, x) => a + (x.value as number) * x.weight, 0) / totalWeight) : null;
  const coverage = Math.round((known.reduce((a, x) => a + x.weight, 0) / Math.max(1, parts.reduce((a, x) => a + x.weight, 0))) * 100);
  return { score, coverage_pct: coverage, parts, economics: econ };
}
