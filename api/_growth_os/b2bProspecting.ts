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

export type LeadSourceKey = 'openstreetmap' | 'overture_maps' | 'foursquare_os_places';

export interface LeadSourceRecord {
  source: LeadSourceKey;
  ref: string;
  url: string | null;
  fetched_at: string;
  license: string;
  confidence: number | null;
}

export interface B2bCompanyLead {
  source: LeadSourceKey;
  /** Todas as fontes onde a empresa foi encontrada (após deduplicação multifonte). */
  sources?: LeadSourceRecord[];
  /** Tipo de presença web observada: própria, só redes sociais, agregador ou não identificada. */
  website_kind?: 'own' | 'social_only' | 'aggregator' | 'not_identified';
  social?: string | null;
  opportunity_tags?: string[];
  source_ref: string; // ex.: node/1364747231 ou overture:<id>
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
  bakery_pastry: { label: 'Padarias e pastelarias', filters: ['["shop"~"^(bakery|pastry|confectionery)$"]'] },
  beauty: { label: 'Barbearias, cabeleireiros e estética', filters: ['["shop"~"^(hairdresser|beauty|cosmetics|barber)$"]'] },
  grocery: { label: 'Mercearias e minimercados', filters: ['["shop"~"^(convenience|supermarket|greengrocer|butcher|deli|general|frozen_food)$"]'] },
  local_services: { label: 'Serviços de bairro (lavandarias, óticas, floristas, pet)', filters: ['["shop"~"^(laundry|dry_cleaning|tailor|optician|florist|pet|copyshop|photo|shoe_repair)$"]', '["amenity"="veterinary"]'] },
  hotels: { label: 'Alojamento (hotéis, guest houses)', filters: ['["tourism"~"^(hotel|guest_house|hostel|apartment)$"]'] },
  automotive: { label: 'Automóvel (oficinas, stands)', filters: ['["shop"~"^(car_repair|car|tyres|car_parts)$"]'] },
  fitness: { label: 'Ginásios e fitness', filters: ['["leisure"~"^(fitness_centre|sports_centre)$"]'] },
  professional: { label: 'Serviços profissionais (advogados, contabilistas, imobiliárias)', filters: ['["office"~"^(lawyer|accountant|estate_agent|insurance|architect)$"]'] },
  retail: { label: 'Comércio local (lojas)', filters: ['["shop"]["shop"!~"^(vacant|kiosk)$"]'] },
  construction: { label: 'Construção e ofícios', filters: ['["craft"]', '["office"~"^(construction_company)$"]'] },
};

const USER_AGENT = 'UmbuLab-GrowthOS/0.2 (prospecao B2B; https://umbulab.com)';
const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';
// Instâncias públicas listadas na wiki do OpenStreetMap (Overpass API → Public instances).
// A da VK (maps.mail.ru) vem primeiro: em dezembro de 2026 respondia em ~12 s quando a principal levava 40 s ou mais.
const OVERPASS_ENDPOINTS = [
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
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
  bakery_pastry: [{ key: 'shop', values: ['bakery', 'pastry', 'confectionery'] }],
  beauty: [{ key: 'shop', values: ['hairdresser', 'beauty', 'cosmetics', 'barber'] }],
  grocery: [{ key: 'shop', values: ['convenience', 'supermarket', 'greengrocer', 'butcher', 'deli', 'general', 'frozen_food'] }],
  local_services: [
    { key: 'shop', values: ['laundry', 'dry_cleaning', 'tailor', 'optician', 'florist', 'pet', 'copyshop', 'photo', 'shoe_repair'] },
    { key: 'amenity', values: ['veterinary'] },
  ],
  hotels: [{ key: 'tourism', values: ['hotel', 'guest_house', 'hostel', 'apartment'] }],
  automotive: [{ key: 'shop', values: ['car_repair', 'car', 'tyres', 'car_parts'] }],
  fitness: [{ key: 'leisure', values: ['fitness_centre', 'sports_centre'] }],
  professional: [{ key: 'office', values: ['lawyer', 'accountant', 'estate_agent', 'insurance', 'architect'] }],
  retail: [{ key: 'shop', exclude: ['vacant', 'kiosk'] }],
  construction: [{ key: 'craft' }, { key: 'office', values: ['construction_company'] }],
};

/** Categorias Overture (basic_category / taxonomy.primary) aceites por setor. */
const OVERTURE_SECTOR_RULES: Record<string, { basic?: string[]; taxonomy?: RegExp; exclude?: RegExp }> = {
  health_dental: { basic: ['dental_clinic', 'doctors_office', 'health_care', 'specialized_health_care', 'diagnostics_imaging_or_lab_service', 'vision_or_eye_care_clinic', 'physical_therapy', 'behavioral_or_mental_health_clinic'], taxonomy: /(dentist|dental|doctor|clinic|physio|optometr|osteopath|psycholog|podiatr|chiropract)/ },
  restaurants: { basic: ['restaurant', 'cafe', 'coffee_shop', 'bar', 'fast_food_restaurant', 'casual_eatery', 'pub', 'food_and_drink'], taxonomy: /(restaurant|cafe|coffee|bar$|tapas|pizza|burger|snack|eatery)/, exclude: /(bakery|pastry|patisserie|cake|cupcake|candy|ice_cream|dessert|confection)/ },
  bakery_pastry: { taxonomy: /(bakery|pastry|patisserie|confectioner|cake|candy_store|ice_cream|dessert)/ },
  beauty: { basic: ['personal_or_beauty_service', 'personal_care_and_beauty_store'], taxonomy: /(barber|hair|beauty|nail|spa|tattoo|makeup|esthetic|waxing|massage)/ },
  hotels: { basic: ['hotel', 'accommodation', 'lodging'], taxonomy: /(hotel|hostel|guest_house|bed_and_breakfast|inn|motel|apartment|resort)/ },
  automotive: { basic: ['automotive_service', 'vehicle_parts_store', 'auto_dealer', 'vehicle_service'], taxonomy: /(auto|tire|tyre|car_wash|motorcycle|vehicle)/ },
  fitness: { basic: ['gym', 'fitness_studio', 'sport_or_fitness_facility'], taxonomy: /(gym|fitness|yoga|pilates|crossfit|martial_arts|dance_studio)/ },
  professional: { basic: ['real_estate_service', 'financial_service', 'professional_service', 'legal_service'], taxonomy: /(lawyer|attorney|account|real_estate|insurance|architect|notary|consult)/ },
  retail: { basic: ['fashion_and_apparel_store', 'shopping', 'electronics_store', 'hardware_home_and_garden_store', 'animal_and_pet_store', 'personal_care_and_beauty_store', 'specialty_store', 'sporting_goods_store'], taxonomy: /(store|shop|boutique)/ },
  grocery: { basic: ['food_and_beverage_store', 'convenience_store', 'grocery_store', 'supermarket'], taxonomy: /(grocery|supermarket|convenience|butcher|produce|deli|fish_market|liquor)/ },
  local_services: { basic: ['laundry_service', 'printing_service', 'home_service', 'animal_or_pet_service', 'technical_service', 'media_service'], taxonomy: /(laundr|dry_clean|tailor|optic|florist|pet|vet|print|photo|repair|cleaning|locksmith)/ },
  construction: { basic: ['building_or_construction_service'], taxonomy: /(construction|contractor|plumb|electric|carpent|roof|paint)/ },
};

export function overtureSectorCategory(sectorKey: string, basic: string | null, taxonomy: string | null): string | null {
  const rule = OVERTURE_SECTOR_RULES[sectorKey];
  if (!rule) return null;
  if (taxonomy && rule.exclude?.test(taxonomy)) return null;
  if (basic && rule.basic?.includes(basic)) return taxonomy || basic;
  if (taxonomy && rule.taxonomy?.test(taxonomy)) return taxonomy;
  return null;
}

const SOCIAL_HOSTS = /(^|\.)(facebook\.com|fb\.com|instagram\.com|linktr\.ee|wa\.me|whatsapp\.com|tiktok\.com|twitter\.com|x\.com|linkedin\.com)$/;
const AGGREGATOR_HOSTS = /(^|\.)(booking\.com|ubereats\.com|glovoapp\.com|thefork\.(pt|com)|zomato\.com|ifood\.com\.br|tripadvisor\.|google\.com|business\.site|farmaciasportuguesas\.pt|goo\.gl|maps\.app\.goo\.gl|treatwell\.|fresha\.com|doctoralia\.)/;

/** Classifica a presença web publicada na fonte, sem a tratar como prova de inexistência de site. */
export function classifyWebsite(url: string | null): 'own' | 'social_only' | 'aggregator' | 'not_identified' {
  if (!url) return 'not_identified';
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (SOCIAL_HOSTS.test(host)) return 'social_only';
    if (AGGREGATOR_HOSTS.test(host)) return 'aggregator';
    return 'own';
  } catch {
    return 'not_identified';
  }
}

const OPPORTUNITY_BY_SECTOR: Record<string, string[]> = {
  restaurants: ['Pedidos online / menu digital', 'SEO local (Google Maps)'],
  bakery_pastry: ['Encomendas online', 'SEO local (Google Maps)'],
  beauty: ['Agendamento online', 'SEO local (Google Maps)'],
  health_dental: ['Marcações online', 'SEO local (Google Maps)'],
  fitness: ['Inscrições e horários online', 'SEO local'],
  automotive: ['Marcações online', 'SEO local (Google Maps)'],
  grocery: ['Catálogo / encomendas online', 'Google Business Profile'],
  retail: ['Catálogo / e-commerce', 'SEO local'],
  hotels: ['Reservas diretas (sem comissão de agregadores)', 'SEO local'],
  professional: ['Website de serviços + pedidos de orçamento', 'SEO local'],
  local_services: ['Website de serviços + pedidos de orçamento', 'SEO local'],
  construction: ['Portfólio de obras + pedidos de orçamento', 'SEO local'],
};

/**
 * Pontuação de oportunidade comercial para pequenos negócios locais, com base só em evidências
 * observadas nas fontes (multifonte). Cada ponto é explicado.
 */
export function qualifyLocalBusiness(input: {
  sector: string;
  service: string;
  website: string | null;
  website_kind: 'own' | 'social_only' | 'aggregator' | 'not_identified';
  has_contact: boolean;
  has_social: boolean;
  has_address: boolean;
  sources_count: number;
  source_confidence: number | null;
  distance_km: number;
  radius_km: number;
}) {
  const reasons: string[] = [];
  const tags = [...(OPPORTUNITY_BY_SECTOR[input.sector] || ['SEO local'])];
  let score = 35;
  if (input.website_kind === 'not_identified') {
    score += input.service === 'website' || input.service === 'seo' ? 25 : 15;
    reasons.push('Website não identificado nas fontes consultadas (não prova que não exista — confirmar antes do contacto).');
    tags.unshift('Website próprio');
  } else if (input.website_kind === 'social_only') {
    score += 20;
    reasons.push('Presença web limitada a redes sociais (sem website próprio identificado).');
    tags.unshift('Website próprio');
  } else if (input.website_kind === 'aggregator') {
    score += 12;
    reasons.push('Usa uma plataforma de terceiros/agregador como página principal.');
    tags.unshift('Website próprio');
  } else {
    score += input.service === 'diagnostic' || input.service === 'seo' ? 15 : 8;
    reasons.push('Website próprio publicado: elegível para Diagnóstico Digital técnico (problemas só após medição).');
  }
  if (input.has_contact) {
    score += 12;
    reasons.push('Contacto comercial público disponível na fonte.');
    tags.push('WhatsApp / automação de respostas');
  } else {
    reasons.push('Sem contacto comercial publicado nas fontes.');
  }
  if (input.has_social) {
    score += 4;
    reasons.push('Redes sociais registadas: negócio ativo online.');
  }
  if (input.sources_count > 1) {
    score += 5;
    reasons.push(`Encontrado em ${input.sources_count} fontes independentes (maior confiança).`);
  }
  if (input.source_confidence !== null && input.source_confidence < 0.6) {
    score -= 8;
    reasons.push(`Confiança baixa na fonte (${Math.round(input.source_confidence * 100)}%).`);
  }
  if (!input.has_address) score -= 4;
  score += Math.round((1 - Math.min(1, input.distance_km / input.radius_km)) * 8);
  reasons.push(`A ${input.distance_km.toFixed(1)} km do centro da pesquisa.`);
  return {
    score: Math.max(0, Math.min(100, score)),
    reasons,
    service_fit: SERVICE_LABELS[input.service] || input.service,
    opportunity_tags: Array.from(new Set(tags)).slice(0, 5),
  };
}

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
  const cacheKey = `v2|${params.country}|${q.toLowerCase()}`;
  const hit = geocodeCache.get(cacheKey);
  if (hit && hit.expires > Date.now()) return { ...hit.value, cached: true };

  const url = `${NOMINATIM_URL}?q=${encodeURIComponent(q)}&format=jsonv2&limit=5&countrycodes=${params.country.toLowerCase()}`;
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
  const data = (await resp.json()) as Array<{ lat: string; lon: string; display_name: string; addresstype?: string }>;
  if (!data?.length) throw new B2bSourceError(`Localidade não encontrada: ${q}. Verifique a cidade e o distrito.`, 'GEOCODE_NOT_FOUND');
  // Preferir o núcleo urbano (cidade/vila/bairro) ao centroide do município, que pode ficar a vários km
  // da cidade (ex.: Vitória da Conquista: município -15,07 vs cidade -14,86).
  const urban = data.find((d) => ['city', 'town', 'village', 'suburb', 'quarter', 'neighbourhood', 'city_district'].includes(String(d.addresstype)));
  const best = urban || data[0];
  const value = { lat: Number(best.lat), lon: Number(best.lon), display_name: best.display_name };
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

  // Uma tentativa por instância pública, por ordem, sem esperas nem ciclos; orçamento total de 52 s
  // (a função da Vercel termina aos 60 s).
  type OverpassJson = {
    elements?: Array<{ type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }>;
    remark?: string;
  };
  let json: OverpassJson | null = null;
  let usedEndpoint: string | null = null;
  const failures: string[] = [];
  const deadline = Date.now() + 52_000;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    const remaining = deadline - Date.now();
    if (remaining < 5_000) break;
    if (signal?.aborted) throw new B2bSourceError('Pesquisa cancelada pelo utilizador.', 'CANCELLED');
    try {
      const timeout = AbortSignal.timeout(Math.min(30_000, remaining));
      const attempt = await fetchFn(endpoint, {
        method: 'POST',
        headers: { 'User-Agent': USER_AGENT, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      if (attempt.ok) {
        // Algumas instâncias respondem 200 com XML/HTML (erro, limite ou manutenção) em vez de JSON:
        // nesse caso passamos à instância seguinte em vez de falhar a pesquisa inteira.
        const text = await attempt.text();
        let parsed: OverpassJson | null = null;
        try {
          parsed = JSON.parse(text) as OverpassJson;
        } catch {
          parsed = null;
        }
        const host = new URL(endpoint).hostname;
        if (!parsed || !Array.isArray(parsed.elements)) {
          const hint = /rate_limited|Too Many/i.test(text) ? 'limite de pedidos' : /timed? ?out|timeout/i.test(text) ? 'consulta demasiado longa' : 'resposta não é JSON';
          failures.push(`${host}: ${hint}`);
          continue;
        }
        if (parsed.remark && /runtime error|timed out|out of memory/i.test(parsed.remark) && parsed.elements.length === 0) {
          failures.push(`${host}: ${/timed out/i.test(parsed.remark) ? 'consulta demasiado longa' : 'erro no servidor'}`);
          continue;
        }
        json = parsed;
        usedEndpoint = host;
        break;
      }
      failures.push(`${new URL(endpoint).hostname}: HTTP ${attempt.status}${attempt.status === 502 || attempt.status === 504 ? ' (servidor sobrecarregado)' : ''}`);
    } catch {
      if (signal?.aborted) throw new B2bSourceError('Pesquisa cancelada pelo utilizador.', 'CANCELLED');
      failures.push(`${new URL(endpoint).hostname}: sem resposta a tempo`);
    }
  }
  if (!json) {
    throw new B2bSourceError(
      `Os servidores públicos do OpenStreetMap estão sobrecarregados neste momento (${failures.join('; ')}). Tente novamente dentro de alguns minutos — nenhum resultado foi inventado.`,
      'SOURCE_UNAVAILABLE'
    );
  }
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
    const address = [tags['addr:street'], tags['addr:housenumber'], tags['addr:postcode'], tags['addr:city']].filter(Boolean).join(', ');
    const social = tags['contact:facebook'] || tags['contact:instagram'] || null;
    const websiteKind = classifyWebsite(website);
    const q = qualifyLocalBusiness({
      sector: params.sector,
      service: params.service,
      website,
      website_kind: websiteKind,
      has_contact: Boolean(tags.phone || tags['contact:phone'] || tags.email || tags['contact:email']),
      has_social: Boolean(social),
      has_address: Boolean(tags['addr:street']),
      sources_count: 1,
      source_confidence: null,
      distance_km: distance,
      radius_km: params.radius_km,
    });
    const qualification = { score: q.score, reasons: q.reasons, service_fit: q.service_fit };

    leads.push({
      source: 'openstreetmap',
      sources: [{ source: 'openstreetmap', ref: `${el.type}/${el.id}`, url: `https://www.openstreetmap.org/${el.type}/${el.id}`, fetched_at: fetchedAt, license: 'ODbL-1.0', confidence: null }],
      website_kind: websiteKind,
      social,
      opportunity_tags: q.opportunity_tags,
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
      next_action: nextActionFor(websiteKind),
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
  /** Constatações em linguagem simples vindas do resumo do diagnóstico (leadDiagnostic.ts). */
  outreach_points?: string[];
  presence_kind?: 'own' | 'social_only' | 'aggregator' | 'not_identified';
  language: 'pt-PT' | 'pt-BR';
}): string {
  const br = lead.language === 'pt-BR';
  const presence = lead.presence_kind || classifyWebsite(lead.website);
  const points = (lead.outreach_points || []).filter(Boolean).slice(0, 3);
  const joined = points.length <= 1 ? points.join('') : `${points.slice(0, -1).join('; ')} e ${points[points.length - 1]}`;
  const lines = [
    br ? 'Olá, tudo bem?' : 'Bom dia,',
    '',
    `Sou da UmbuLab, uma agência digital que trabalha com negócios${lead.city ? ` da região de ${lead.city}` : ''}.`,
  ];
  if (points.length) {
    lines.push(br
      ? `Analisei a presença online de ${lead.name} e reparei que ${joined}.`
      : `Analisámos a presença online de ${lead.name} e reparámos que ${joined}.`);
  } else if (presence === 'own' && lead.website) {
    lines.push(br
      ? `Vi o site ${lead.website} e gostaria de partilhar um Diagnóstico Digital gratuito, com medições reais de velocidade, segurança e SEO.`
      : `Vimos o website ${lead.website} e gostaríamos de partilhar um Diagnóstico Digital gratuito, com medições reais de velocidade, segurança e SEO.`);
  } else {
    lines.push(br
      ? `Não encontrei um site de ${lead.name} nas fontes públicas que consultei.`
      : `Não encontrámos um website de ${lead.name} nas fontes públicas que consultámos.`);
  }
  if (presence === 'own') {
    lines.push(br
      ? 'Preparei um relatório curto com estes e outros pontos medidos e posso enviá-lo sem custo nem compromisso.'
      : 'Preparámos um relatório curto com estes e outros pontos medidos e podemos enviá-lo sem custos nem compromisso.');
  } else {
    lines.push(br
      ? 'Um site próprio, rápido e otimizado para buscas locais ajuda a aparecer no Google Maps e a receber contatos diretos, sem depender só das redes sociais.'
      : 'Um website próprio, rápido e otimizado para pesquisas locais ajuda a aparecer no Google Maps e a receber contactos diretos, sem depender só das redes sociais.');
  }
  lines.push(
    '',
    `Proposta: ${presence === 'own' || !/diagn/i.test(lead.service_fit) ? lead.service_fit : br ? 'site próprio integrado com as redes sociais e o WhatsApp' : 'website próprio integrado com as redes sociais e o WhatsApp'}, com preço fixo e prazo em contrato.`,
    br ? 'Faz sentido conversarmos 15 minutos esta semana?' : 'Faz sentido falarmos 15 minutos esta semana?',
    '',
    br
      ? 'Se preferir não receber mais contatos da UmbuLab, é só responder "não" e removemos seu registro.'
      : 'Se preferir não receber mais contactos da UmbuLab, basta responder "não" e removemos o vosso registo.',
    'Equipa UmbuLab — umbulab.com'
  );
  return lines.join('\n');
}

export function nextActionFor(kind: 'own' | 'social_only' | 'aggregator' | 'not_identified'): string {
  if (kind === 'own') return 'Executar Diagnóstico Digital do website e preparar abordagem personalizada.';
  if (kind === 'social_only') return 'Confirmar presença online e propor website próprio integrado com as redes sociais.';
  if (kind === 'aggregator') return 'Propor website próprio com reservas/pedidos diretos (sem comissões de agregadores).';
  return 'Confirmar presença online (pesquisa manual) e preparar proposta de website.';
}

/**
 * Pesquisa na fonte complementar Overture Maps (dados abertos, cache regional local).
 * Mesmo centro (Nominatim), mesmo raio, mesmo setor e mesmo limite que a pesquisa OSM.
 */
export async function searchCompaniesInOverture(
  params: B2bSearchParams,
  signal?: AbortSignal
): Promise<OsmSearchResult & { from_memory_cache: boolean; regional_cache: boolean }> {
  const { getOverturePlaces } = await import('./overturePlaces.js');
  const t0 = Date.now();
  const center = await geocodeCity(params, fetch, signal);
  const tGeo = Date.now();
  const res = await getOverturePlaces(center, params.radius_km, signal);
  const fetchedAt = new Date().toISOString();
  const stats = { returned_by_source: res.places.length, excluded_outside_radius: 0, excluded_other_sector: 0, excluded_duplicates: 0, kept: 0 };
  const seen = new Set<string>();
  const leads: B2bCompanyLead[] = [];
  for (const p of res.places) {
    const category = overtureSectorCategory(params.sector, p.basic_category, p.taxonomy);
    if (!category) {
      stats.excluded_other_sector++;
      continue;
    }
    const distance = haversineKm(center.lat, center.lon, p.lat, p.lon);
    if (distance > params.radius_km) {
      stats.excluded_outside_radius++;
      continue;
    }
    const key = `${p.name.toLowerCase()}|${p.lat.toFixed(4)}|${p.lon.toFixed(4)}`;
    if (seen.has(key)) {
      stats.excluded_duplicates++;
      continue;
    }
    seen.add(key);
    const website = normalizeWebsite(p.website || undefined);
    const websiteKind = classifyWebsite(website);
    const q = qualifyLocalBusiness({
      sector: params.sector,
      service: params.service,
      website,
      website_kind: websiteKind,
      has_contact: Boolean(p.phone || p.email),
      has_social: Boolean(p.social),
      has_address: Boolean(p.freeform),
      sources_count: 1,
      source_confidence: p.confidence,
      distance_km: distance,
      radius_km: params.radius_km,
    });
    const exploreUrl = `https://explore.overturemaps.org/#17/${p.lat.toFixed(5)}/${p.lon.toFixed(5)}`;
    leads.push({
      source: 'overture_maps',
      sources: [{ source: 'overture_maps', ref: `overture:${p.id}`, url: exploreUrl, fetched_at: fetchedAt, license: p.license || 'CDLA-Permissive-2.0', confidence: Math.round(p.confidence * 100) / 100 }],
      website_kind: websiteKind,
      social: p.social,
      opportunity_tags: q.opportunity_tags,
      source_ref: `overture:${p.id}`,
      source_url: exploreUrl,
      fetched_at: fetchedAt,
      name: p.name.slice(0, 140),
      category,
      sector_key: params.sector,
      city: p.locality,
      address: [p.freeform, p.postcode, p.locality].filter(Boolean).join(', ') || null,
      lat: p.lat,
      lon: p.lon,
      distance_km: Math.round(distance * 10) / 10,
      website,
      phone: p.phone,
      email: p.email,
      evidence: [
        `Registo Overture Maps (${p.dataset || 'fonte agregada'}; licença ${p.license || 'CDLA-Permissive-2.0'}; confiança ${Math.round(p.confidence * 100)}%) com categoria "${category}".`,
        website ? `Website publicado: ${website}` : 'Nenhum website no registo Overture.',
        ...(p.social ? [`Rede social publicada: ${p.social}`] : []),
      ],
      qualification: { score: q.score, reasons: q.reasons, service_fit: q.service_fit },
      next_action: nextActionFor(websiteKind),
    });
  }
  leads.sort((a, b) => b.qualification.score - a.qualification.score || a.distance_km - b.distance_km);
  const kept = leads.slice(0, params.max_results);
  stats.kept = kept.length;
  return {
    center: { lat: center.lat, lon: center.lon, display_name: center.display_name },
    leads: kept,
    source_note: 'Dados © Overture Maps Foundation (CDLA-Permissive-2.0; registos derivados do OSM sob ODbL). Leitura regional dos ficheiros abertos, sem custos.',
    stats,
    timing: { geocode_ms: tGeo - t0, overpass_ms: res.fetch_ms + res.query_ms, total_ms: Date.now() - t0, geocode_cached: center.cached, overpass_endpoint: res.cached ? `cache regional (${res.region_file})` : `S3 Overture (nova região: ${res.region_file})` },
    from_memory_cache: false,
    regional_cache: res.cached,
  };
}

/** Nome normalizado para deduplicação entre fontes (sem acentos, pontuação e palavras genéricas). */
export function normalizeBusinessName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(lda|ltda|unipessoal|sa|me|eireli|cafe|restaurante|pastelaria|barbearia|cabeleireiro)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export { haversineKm };

/** Categorias Foursquare (fsq_category_labels, ex.: "Dining and Drinking > Restaurant > ...") por setor. */
const FSQ_SECTOR_RULES: Record<string, { include: RegExp; exclude?: RegExp }> = {
  restaurants: { include: /dining and drinking > (restaurant|bar|café|cafe|coffee|fast food|snack|pub|tapas|juice|brewery|steakhouse|pizzeria)/, exclude: /(bakery|pastry|dessert|cupcake|donut|ice cream|candy|patisserie)/ },
  bakery_pastry: { include: /(bakery|pastry|dessert|cupcake|donut|ice cream|candy|patisserie|confection)/ },
  beauty: { include: /(barber|hair|salon|beauty|nail|\bspa\b|tattoo|cosmetic|waxing|massage)/, exclude: /(dining and drinking|event space)/ },
  grocery: { include: /(grocery|supermarket|convenience|butcher|farmers market|deli|fruit|produce|liquor|food and beverage retail)/ },
  health_dental: { include: /(dentist|dental|doctor|physician|medical center|clinic|physical therap|optometr|chiropract|psycholog|podiatr)/ },
  hotels: { include: /(hotel|hostel|bed and breakfast|motel|lodging|guest house|\binn\b|resort)/, exclude: /dining and drinking/ },
  automotive: { include: /(automotive|auto |car dealership|car wash|tire|motorcycle|car repair|auto workshop)/ },
  fitness: { include: /(gym|fitness|yoga|pilates|martial arts|dance studio|crossfit)/ },
  professional: { include: /(lawyer|legal service|accountant|real estate|insurance|architect|notary)/ },
  retail: { include: /^retail >/, exclude: /(grocery|supermarket|convenience|butcher)/ },
  local_services: { include: /(laundry|dry clean|tailor|optic|florist|pet service|pet store|veterinar|print|photograph|repair|locksmith|cleaning)/ },
  construction: { include: /(construction|contractor|plumb|electrician|carpent|roof|painter)/ },
};

export function foursquareSectorCategory(sectorKey: string, labels: string[]): string | null {
  const rule = FSQ_SECTOR_RULES[sectorKey];
  if (!rule || !labels.length) return null;
  const joined = labels.join(' | ').toLowerCase();
  if (rule.exclude?.test(joined)) return null;
  if (!rule.include.test(joined)) return null;
  const first = labels[0].split('>').pop()?.trim();
  return first || labels[0];
}

/** Pesquisa na 3.ª fonte (Foursquare OS Places), mesmo centro, raio, setor e limite. */
export async function searchCompaniesInFoursquare(
  params: B2bSearchParams,
  signal?: AbortSignal
): Promise<OsmSearchResult & { from_memory_cache: boolean; regional_cache: boolean }> {
  const { getFoursquarePlaces } = await import('./foursquarePlaces.js');
  const t0 = Date.now();
  const center = await geocodeCity(params, fetch, signal);
  const tGeo = Date.now();
  const res = await getFoursquarePlaces(center, params.radius_km, signal);
  const fetchedAt = new Date().toISOString();
  const stats = { returned_by_source: res.places.length, excluded_outside_radius: 0, excluded_other_sector: 0, excluded_duplicates: 0, kept: 0 };
  const seen = new Set<string>();
  const leads: B2bCompanyLead[] = [];
  for (const p of res.places) {
    const category = foursquareSectorCategory(params.sector, p.labels);
    if (!category) {
      stats.excluded_other_sector++;
      continue;
    }
    const distance = haversineKm(center.lat, center.lon, p.lat, p.lon);
    if (distance > params.radius_km) {
      stats.excluded_outside_radius++;
      continue;
    }
    const key = `${p.name.toLowerCase()}|${p.lat.toFixed(4)}|${p.lon.toFixed(4)}`;
    if (seen.has(key)) {
      stats.excluded_duplicates++;
      continue;
    }
    seen.add(key);
    const website = normalizeWebsite(p.website || undefined);
    const websiteKind = classifyWebsite(website);
    const social = p.instagram ? `https://www.instagram.com/${p.instagram.replace(/^@/, '')}` : p.facebook_id ? `https://www.facebook.com/${p.facebook_id}` : null;
    // Registos não atualizados há mais de 3 anos têm confiança mais baixa.
    const refreshedYears = p.date_refreshed ? (Date.now() - Date.parse(p.date_refreshed)) / (365 * 24 * 3600 * 1000) : null;
    const confidence = refreshedYears === null ? 0.6 : refreshedYears > 3 ? 0.5 : refreshedYears > 1 ? 0.7 : 0.85;
    const q = qualifyLocalBusiness({
      sector: params.sector,
      service: params.service,
      website,
      website_kind: websiteKind,
      has_contact: Boolean(p.phone || p.email),
      has_social: Boolean(social),
      has_address: Boolean(p.address),
      sources_count: 1,
      source_confidence: confidence,
      distance_km: distance,
      radius_km: params.radius_km,
    });
    const url = `https://foursquare.com/v/${encodeURIComponent(p.id)}`;
    leads.push({
      source: 'foursquare_os_places',
      sources: [{ source: 'foursquare_os_places', ref: `fsq:${p.id}`, url, fetched_at: fetchedAt, license: 'Apache-2.0', confidence }],
      website_kind: websiteKind,
      social,
      opportunity_tags: q.opportunity_tags,
      source_ref: `fsq:${p.id}`,
      source_url: url,
      fetched_at: fetchedAt,
      name: p.name.slice(0, 140),
      category,
      sector_key: params.sector,
      city: p.locality,
      address: [p.address, p.postcode, p.locality].filter(Boolean).join(', ') || null,
      lat: p.lat,
      lon: p.lon,
      distance_km: Math.round(distance * 10) / 10,
      website,
      phone: p.phone,
      email: p.email,
      evidence: [
        `Registo Foursquare OS Places (Apache-2.0) "${p.labels[0] || category}"${p.date_refreshed ? `, atualizado em ${p.date_refreshed}` : ''}.`,
        website ? `Website publicado: ${website}` : 'Nenhum website no registo Foursquare.',
        ...(social ? [`Rede social publicada: ${social}`] : []),
      ],
      qualification: { score: q.score, reasons: q.reasons, service_fit: q.service_fit },
      next_action: nextActionFor(websiteKind),
    });
  }
  leads.sort((a, b) => b.qualification.score - a.qualification.score || a.distance_km - b.distance_km);
  const kept = leads.slice(0, params.max_results);
  stats.kept = kept.length;
  return {
    center: { lat: center.lat, lon: center.lon, display_name: center.display_name },
    leads: kept,
    source_note: 'Dados © Foursquare (Foursquare Open Source Places, Apache-2.0). Leitura regional autenticada no Hugging Face, sem custos.',
    stats,
    timing: { geocode_ms: tGeo - t0, overpass_ms: res.fetch_ms + res.query_ms, total_ms: Date.now() - t0, geocode_cached: center.cached, overpass_endpoint: res.cached ? `cache regional (${res.region_file})` : `Hugging Face (nova região: ${res.region_file})` },
    from_memory_cache: false,
    regional_cache: res.cached,
  };
}
