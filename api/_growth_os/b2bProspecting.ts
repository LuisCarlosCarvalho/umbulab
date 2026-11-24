/**
 * Prospeção B2B com fonte pública e gratuita: OpenStreetMap (Nominatim + Overpass API).
 *
 * - Só leitura, sem custos, sem scraping de sites de terceiros.
 * - Dados © OpenStreetMap contributors, licença ODbL (atribuição obrigatória na interface).
 * - Respeita a política de utilização: User-Agent identificável, poucos pedidos, limite de resultados.
 * - Não inventa contactos nem websites: só devolve o que está publicado no OSM, com a data da consulta.
 * - A qualificação usa apenas sinais observados na fonte e explica cada ponto.
 */

export type B2bCountry = 'PT' | 'BR';

export interface B2bSearchParams {
  country: B2bCountry;
  region?: string;
  city: string;
  radius_km: number;
  sector: string;
  max_results: number;
  service: string;
}

export interface B2bCompanyLead {
  source: 'openstreetmap';
  source_ref: string; // ex.: node/1364747231
  source_url: string;
  fetched_at: string;
  name: string;
  category: string;
  sector_key: string;
  city: string | null;
  address: string | null;
  lat: number;
  lon: number;
  distance_km: number;
  website: string | null;
  phone: string | null;
  email: string | null;
  evidence: string[];
  qualification: {
    score: number;
    reasons: string[];
    service_fit: string;
  };
  next_action: string;
}

/** Setores suportados → filtros OSM (tags reais do OpenStreetMap). */
export const B2B_SECTORS: Record<string, { label: string; filters: string[] }> = {
  health_dental: { label: 'Clínicas e dentistas', filters: ['["amenity"~"^(dentist|clinic|doctors)$"]'] },
  restaurants: { label: 'Restauração (restaurantes, cafés)', filters: ['["amenity"~"^(restaurant|cafe|bar|fast_food)$"]'] },
  beauty: { label: 'Beleza e estética', filters: ['["shop"~"^(hairdresser|beauty|cosmetics)$"]'] },
  hotels: { label: 'Alojamento (hotéis, guest houses)', filters: ['["tourism"~"^(hotel|guest_house|hostel|apartment)$"]'] },
  automotive: { label: 'Automóvel (oficinas, stands)', filters: ['["shop"~"^(car_repair|car|tyres|car_parts)$"]'] },
  fitness: { label: 'Ginásios e fitness', filters: ['["leisure"~"^(fitness_centre|sports_centre)$"]'] },
  professional: { label: 'Serviços profissionais (advogados, contabilistas, imobiliárias)', filters: ['["office"~"^(lawyer|accountant|estate_agent|insurance|architect)$"]'] },
  retail: { label: 'Comércio local (lojas)', filters: ['["shop"]["shop"!~"^(vacant|kiosk)$"]'] },
  construction: { label: 'Construção e ofícios', filters: ['["craft"]', '["office"~"^(construction_company)$"]'] },
};

const USER_AGENT = 'UmbuLab-GrowthOS/0.2 (prospecao B2B; https://umbulab.com)';
const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
// Instância principal + espelhos públicos listados na wiki do OpenStreetMap (Overpass API → Public instances).
const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

export class B2bSourceError extends Error {
  constructor(message: string, readonly code: 'GEOCODE_NOT_FOUND' | 'SOURCE_UNAVAILABLE' | 'INVALID_PARAMS' | 'CANCELLED') {
    super(message);
  }
}

export function validateB2bSearchParams(raw: Record<string, unknown>): B2bSearchParams {
  const country = raw.country === 'BR' ? 'BR' : raw.country === 'PT' ? 'PT' : null;
  const city = String(raw.city || '').trim().slice(0, 80);
  const sector = String(raw.sector || '');
  if (!country) throw new B2bSourceError('País inválido: use PT ou BR.', 'INVALID_PARAMS');
  if (city.length < 2) throw new B2bSourceError('Indique a cidade.', 'INVALID_PARAMS');
  if (!B2B_SECTORS[sector]) throw new B2bSourceError(`Setor não suportado: ${sector}.`, 'INVALID_PARAMS');
  const radius = Math.min(25, Math.max(1, Number(raw.radius_km) || 5));
  const max = Math.min(50, Math.max(1, Math.floor(Number(raw.max_results) || 20)));
  return {
    country,
    region: String(raw.region || '').trim().slice(0, 80) || undefined,
    city,
    radius_km: radius,
    sector,
    max_results: max,
    service: String(raw.service || 'website').slice(0, 60),
  };
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function normalizeWebsite(raw: string | undefined): string | null {
  if (!raw) return null;
  const v = raw.trim().split(/[;\s]/)[0];
  if (!v) return null;
  const withProto = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withProto);
    return u.hostname.includes('.') ? u.href : null;
  } catch {
    return null;
  }
}

const SERVICE_LABELS: Record<string, string> = {
  website: 'Criação de website',
  seo: 'SEO local',
  branding: 'Branding',
  automation: 'Automação / WhatsApp',
  diagnostic: 'Diagnóstico Digital',
};

/** Qualificação transparente: só sinais observados na fonte, cada ponto explicado. */
export function qualifyLead(tags: Record<string, string>, service: string, website: string | null, distanceKm: number, radiusKm: number) {
  const reasons: string[] = [];
  let score = 40;
  const hasPhone = Boolean(tags.phone || tags['contact:phone']);
  const hasEmail = Boolean(tags.email || tags['contact:email']);
  const hasAddress = Boolean(tags['addr:street']);
  const hasSocial = Object.keys(tags).some((k) => /^contact:(facebook|instagram)$/.test(k));

  if (!website) {
    if (service === 'website' || service === 'seo') score += 25;
    reasons.push('Sem website registado no OpenStreetMap (não prova que não exista; confirmar antes do contacto).');
  } else {
    if (service === 'diagnostic' || service === 'seo') score += 15;
    reasons.push('Website publicado no OpenStreetMap: elegível para Diagnóstico Digital técnico.');
  }
  if (hasPhone || hasEmail) {
    score += 15;
    reasons.push('Contacto comercial público disponível na fonte.');
  } else {
    reasons.push('Sem contacto comercial publicado na fonte.');
  }
  if (hasSocial) {
    score += 5;
    reasons.push('Redes sociais registadas: presença digital ativa observada.');
  }
  if (!hasAddress) {
    score -= 5;
    reasons.push('Morada incompleta na fonte (qualidade de dados mais baixa).');
  }
  if (tags.opening_hours) score += 5;
  const proximity = Math.round((1 - Math.min(1, distanceKm / radiusKm)) * 10);
  score += proximity;
  reasons.push(`A ${distanceKm.toFixed(1)} km do centro da pesquisa.`);

  return {
    score: Math.max(0, Math.min(100, score)),
    reasons,
    service_fit: SERVICE_LABELS[service] || service,
  };
}

/** Tags OSM aceites por setor: validação no servidor depois da Overpass (o filtro não depende só da consulta). */
const SECTOR_TAG_RULES: Record<string, Array<{ key: string; values?: string[]; exclude?: string[] }>> = {
  health_dental: [{ key: 'amenity', values: ['dentist', 'clinic', 'doctors'] }],
  restaurants: [{ key: 'amenity', values: ['restaurant', 'cafe', 'bar', 'fast_food'] }],
  beauty: [{ key: 'shop', values: ['hairdresser', 'beauty', 'cosmetics'] }],
  hotels: [{ key: 'tourism', values: ['hotel', 'guest_house', 'hostel', 'apartment'] }],
  automotive: [{ key: 'shop', values: ['car_repair', 'car', 'tyres', 'car_parts'] }],
  fitness: [{ key: 'leisure', values: ['fitness_centre', 'sports_centre'] }],
  professional: [{ key: 'office', values: ['lawyer', 'accountant', 'estate_agent', 'insurance', 'architect'] }],
  retail: [{ key: 'shop', exclude: ['vacant', 'kiosk'] }],
  construction: [{ key: 'craft' }, { key: 'office', values: ['construction_company'] }],
};

/** Devolve a categoria OSM que coloca a entidade no setor pedido, ou null se não pertencer ao setor. */
export function sectorCategoryFor(sectorKey: string, tags: Record<string, string>): string | null {
  for (const rule of SECTOR_TAG_RULES[sectorKey] || []) {
    const value = tags[rule.key];
    if (!value) continue;
    if (rule.values && !rule.values.includes(value)) continue;
    if (rule.exclude && rule.exclude.includes(value)) continue;
    return value;
  }
  return null;
}

// Cache em memória por instância do servidor (TTL definido). A cache persistente das pesquisas
// é feita no Supabase (leads com search_key e fetched_at) pela rota da API.
const GEOCODE_TTL_MS = 24 * 60 * 60 * 1000;
const SEARCH_TTL_MS = 15 * 60 * 1000;
const geocodeCache = new Map<string, { value: { lat: number; lon: number; display_name: string }; expires: number }>();
const searchCache = new Map<string, { value: OsmSearchResult; expires: number }>();

export function buildSearchKey(params: B2bSearchParams): string {
  const norm = (s?: string) => (s || '').trim().toLowerCase().normalize('NFC');
  return [params.country, norm(params.region), norm(params.city), params.radius_km, params.sector, params.max_results].join('|');
}

export interface OsmSearchResult {
  center: { lat: number; lon: number; display_name: string };
  leads: B2bCompanyLead[];
  source_note: string;
  stats: {
    returned_by_source: number;
    excluded_outside_radius: number;
    excluded_other_sector: number;
    excluded_duplicates: number;
    kept: number;
  };
  timing: { geocode_ms: number; overpass_ms: number; total_ms: number; geocode_cached: boolean; overpass_endpoint: string | null };
}

export async function geocodeCity(
  params: B2bSearchParams,
  fetchFn: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<{ lat: number; lon: number; display_name: string; cached: boolean }> {
  // A cidade é o centro; o distrito/estado só desambigua (ex.: cidades com o mesmo nome noutro distrito).
  const q = [params.city, params.region, params.country === 'PT' ? 'Portugal' : 'Brasil'].filter(Boolean).join(', ');
  const cacheKey = `${params.country}|${q.toLowerCase()}`;
  const hit = geocodeCache.get(cacheKey);
  if (hit && hit.expires > Date.now()) return { ...hit.value, cached: true };

  const url = `${NOMINATIM_URL}?q=${encodeURIComponent(q)}&format=jsonv2&limit=1&countrycodes=${params.country.toLowerCase()}`;
  let resp: Response;
  try {
    resp = await fetchFn(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000),
    });
  } catch (err) {
    if (signal?.aborted) throw new B2bSourceError('Pesquisa cancelada pelo utilizador.', 'CANCELLED');
    throw new B2bSourceError(`Serviço de localização (Nominatim) indisponível: ${(err as Error).message}`, 'SOURCE_UNAVAILABLE');
  }
  if (!resp.ok) throw new B2bSourceError(`Serviço de localização (Nominatim) respondeu HTTP ${resp.status}.`, 'SOURCE_UNAVAILABLE');
  const data = (await resp.json()) as Array<{ lat: string; lon: string; display_name: string }>;
  if (!data?.length) throw new B2bSourceError(`Localidade não encontrada: ${q}. Verifique a cidade e o distrito.`, 'GEOCODE_NOT_FOUND');
  const value = { lat: Number(data[0].lat), lon: Number(data[0].lon), display_name: data[0].display_name };
  geocodeCache.set(cacheKey, { value, expires: Date.now() + GEOCODE_TTL_MS });
  return { ...value, cached: false };
}

/** Pesquisa de empresas: cache em memória (15 min) → Overpass com fallback sequencial e tempo total limitado. */
export async function searchCompaniesInOsm(
  params: B2bSearchParams,
  fetchFn: typeof fetch = fetch,
  signal?: AbortSignal
): Promise<OsmSearchResult & { from_memory_cache: boolean }> {
  const key = buildSearchKey(params);
  const cached = searchCache.get(key);
  if (cached && cached.expires > Date.now()) return { ...cached.value, from_memory_cache: true };

  const t0 = Date.now();
  const center = await geocodeCity(params, fetchFn, signal);
  const tGeo = Date.now();
  const radiusM = Math.round(params.radius_km * 1000);
  const sector = B2B_SECTORS[params.sector];
  const clauses = sector.filters.map((f) => `nwr["name"]${f}(around:${radiusM},${center.lat},${center.lon});`).join('');
  // Pedimos mais elementos do que o máximo para poder excluir fora do setor/raio e manter o limite pedido.
  const query = `[out:json][timeout:25];(${clauses});out center tags ${Math.min(150, params.max_results * 4)};`;

  // Uma tentativa por instância pública, por ordem, sem esperas nem ciclos; orçamento total de 75 s.
  let resp: Response | null = null;
  let usedEndpoint: string | null = null;
  const failures: string[] = [];
  const deadline = Date.now() + 75_000;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    const remaining = deadline - Date.now();
    if (remaining < 5_000) break;
    if (signal?.aborted) throw new B2bSourceError('Pesquisa cancelada pelo utilizador.', 'CANCELLED');
    try {
      const timeout = AbortSignal.timeout(Math.min(40_000, remaining));
      const attempt = await fetchFn(endpoint, {
        method: 'POST',
        headers: { 'User-Agent': USER_AGENT, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      if (attempt.ok) {
        resp = attempt;
        usedEndpoint = new URL(endpoint).hostname;
        break;
      }
      failures.push(`${new URL(endpoint).hostname}: HTTP ${attempt.status}${attempt.status === 502 || attempt.status === 504 ? ' (servidor sobrecarregado)' : ''}`);
    } catch (err) {
      if (signal?.aborted) throw new B2bSourceError('Pesquisa cancelada pelo utilizador.', 'CANCELLED');
      failures.push(`${new URL(endpoint).hostname}: sem resposta a tempo`);
    }
  }
  if (!resp) {
    throw new B2bSourceError(
      `Os servidores públicos do OpenStreetMap estão sobrecarregados neste momento (${failures.join('; ')}). Tente novamente dentro de alguns minutos — nenhum resultado foi inventado.`,
      'SOURCE_UNAVAILABLE'
    );
  }
  const json = (await resp.json()) as {
    elements?: Array<{ type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }>;
  };
  const tOverpass = Date.now();

  const fetchedAt = new Date().toISOString();
  const seen = new Set<string>();
  const leads: B2bCompanyLead[] = [];
  const stats = { returned_by_source: json.elements?.length || 0, excluded_outside_radius: 0, excluded_other_sector: 0, excluded_duplicates: 0, kept: 0 };
  for (const el of json.elements || []) {
    const tags = el.tags || {};
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (!tags.name || lat === undefined || lon === undefined) continue;

    // Validação no servidor: setor e raio são verificados aqui, independentemente da consulta.
    const category = sectorCategoryFor(params.sector, tags);
    if (!category) {
      stats.excluded_other_sector++;
      continue;
    }
    const distance = haversineKm(center.lat, center.lon, lat, lon);
    if (distance > params.radius_km) {
      stats.excluded_outside_radius++;
      continue;
    }
    const key = `${tags.name.toLowerCase()}|${tags['addr:street'] || ''}`;
    if (seen.has(key)) {
      stats.excluded_duplicates++;
      continue;
    }
    seen.add(key);

    const website = normalizeWebsite(tags.website || tags['contact:website'] || tags.url);
    const otherClassification = [tags.tourism, tags.shop, tags.office].filter((v) => v && v !== category);
    const evidence: string[] = [
      `Registo OpenStreetMap ${el.type}/${el.id} com categoria "${category}"${otherClassification.length ? ` (também: ${otherClassification.join(', ')})` : ''}.`,
      website ? `Website publicado: ${website}` : 'Nenhum website no registo OSM.',
    ];
    if (tags.opening_hours) evidence.push(`Horário publicado: ${tags.opening_hours}`);
    const qualification = qualifyLead(tags, params.service, website, distance, params.radius_km);
    const address = [tags['addr:street'], tags['addr:housenumber'], tags['addr:postcode'], tags['addr:city']].filter(Boolean).join(', ');

    leads.push({
      source: 'openstreetmap',
      source_ref: `${el.type}/${el.id}`,
      source_url: `https://www.openstreetmap.org/${el.type}/${el.id}`,
      fetched_at: fetchedAt,
      name: tags.name.slice(0, 140),
      category,
      sector_key: params.sector,
      // Localidade da morada publicada; sem morada, fica indicada a cidade do centro da pesquisa.
      city: tags['addr:city'] || null,
      address: address || null,
      lat,
      lon,
      distance_km: Math.round(distance * 10) / 10,
      website,
      phone: tags.phone || tags['contact:phone'] || null,
      email: tags.email || tags['contact:email'] || null,
      evidence,
      qualification,
      next_action: website
        ? 'Executar Diagnóstico Digital do website e preparar abordagem personalizada.'
        : 'Confirmar presença online (pesquisa manual) e preparar proposta de website.',
    });
  }

  // Os filtros já foram aplicados; a pontuação só ordena o que passou. Limite máximo respeitado.
  leads.sort((a, b) => b.qualification.score - a.qualification.score || a.distance_km - b.distance_km);
  const kept = leads.slice(0, params.max_results);
  stats.kept = kept.length;
  const result: OsmSearchResult = {
    center: { lat: center.lat, lon: center.lon, display_name: center.display_name },
    leads: kept,
    source_note: 'Dados © OpenStreetMap contributors (ODbL). Consulta pública só de leitura via Nominatim/Overpass.',
    stats,
    timing: {
      geocode_ms: tGeo - t0,
      overpass_ms: tOverpass - tGeo,
      total_ms: Date.now() - t0,
      geocode_cached: center.cached,
      overpass_endpoint: usedEndpoint,
    },
  };
  searchCache.set(key, { value: result, expires: Date.now() + SEARCH_TTL_MS });
  return { ...result, from_memory_cache: false };
}

/**
 * Rascunho de abordagem comercial (b2b_prospector) baseado só em factos registados.
 * Fica sempre em "rascunho a aguardar aprovação humana" — nunca é enviado automaticamente.
 */
export function buildOutreachDraft(lead: {
  name: string;
  city: string | null;
  website: string | null;
  service_fit: string;
  diagnostic_summary?: string | null;
  language: 'pt-PT' | 'pt-BR';
}): string {
  const greeting = lead.language === 'pt-BR' ? 'Olá, tudo bem?' : 'Bom dia,';
  const you = lead.language === 'pt-BR' ? 'vocês' : 'a vossa equipa';
  const lines = [
    greeting,
    '',
    `Sou da UmbuLab, uma agência digital que trabalha com negócios${lead.city ? ` da região de ${lead.city}` : ''}.`,
  ];
  // Só factos medidos: remove notas internas sobre o modo de execução antes de citar o diagnóstico.
  const facts = (lead.diagnostic_summary || '').replace(/^Medições técnicas reais \([^)]*\)\.\s*/, '').trim();
  if (lead.website && facts) {
    lines.push(
      `Fizemos uma análise técnica pública do website ${lead.website}. Alguns dados medidos: ${facts}`,
      `Gostaríamos de partilhar consigo o relatório completo do Diagnóstico Digital, sem custos.`
    );
  } else if (lead.website) {
    lines.push(`Vimos o website ${lead.website} e gostaríamos de partilhar com ${you} um Diagnóstico Digital gratuito, com medições reais de desempenho, segurança e SEO.`);
  } else {
    lines.push(`Não encontrámos um website associado a ${lead.name} nas fontes públicas que consultámos. Se fizer sentido, podemos mostrar como um site rápido e otimizado para pesquisas locais ajuda a trazer novos clientes.`);
  }
  lines.push(
    '',
    `Proposta: ${lead.service_fit}, com preço fixo e prazo em contrato.`,
    'Faz sentido marcarmos 15 minutos esta semana?',
    '',
    'Se preferir não receber mais contactos da UmbuLab, basta responder "não" e removemos o vosso registo.',
    'Equipa UmbuLab — umbulab.com'
  );
  return lines.join('\n');
}
