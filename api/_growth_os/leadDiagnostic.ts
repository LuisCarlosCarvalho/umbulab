/**
 * Resumo legível do Diagnóstico Digital de um lead (b2b_prospector + commercial_analyst).
 *
 * Converte a evidência técnica real recolhida pela missão de diagnóstico (HTTP, cabeçalhos,
 * sinais da página) e os dados públicos do lead em constatações em linguagem simples.
 * Não chama IA nem rede: só interpreta medições já guardadas no Supabase.
 * Se o endereço publicado é uma rede social ou agregador (ex.: Linktree), as medições
 * pertencem a essa plataforma e NÃO são apresentadas como problemas do negócio.
 */
import { classifyWebsite } from './b2bProspecting.js';

export type FindingLevel = 'ok' | 'warning' | 'critical' | 'info';

export interface LeadDiagnosticFinding {
  level: FindingLevel;
  text: string;
}

export interface LeadDiagnosticReport {
  mission_code: string | null;
  generated_at: string;
  basis: 'technical_evidence' | 'public_presence';
  inspected_url: string | null;
  presence_kind: 'own' | 'social_only' | 'aggregator' | 'not_identified';
  platform_label: string | null;
  technical_score: number | null;
  collected_at: string | null;
  headline: string;
  findings: LeadDiagnosticFinding[];
  opportunities: string[];
  /** Frases curtas, dirigidas ao cliente, para usar no rascunho de abordagem. */
  outreach_points: string[];
}

interface LeadFacts {
  name: string;
  website: string | null;
  phone: string | null;
  email: string | null;
  social?: string | null;
  country: 'PT' | 'BR';
  opportunity_tags?: string[];
}

const PLATFORM_LABELS: Array<[RegExp, string]> = [
  [/linktr\.ee$/, 'Linktree'],
  [/instagram\.com$/, 'Instagram'],
  [/(facebook|fb)\.com$/, 'Facebook'],
  [/(wa\.me|whatsapp\.com)$/, 'WhatsApp'],
  [/tiktok\.com$/, 'TikTok'],
  [/linkedin\.com$/, 'LinkedIn'],
  [/(twitter|x)\.com$/, 'X/Twitter'],
  [/business\.site$/, 'Google Business Site'],
  [/(booking|ubereats|glovoapp|thefork|zomato|ifood|tripadvisor|treatwell|fresha|doctoralia)\./, 'plataforma de terceiros'],
];

function platformLabel(url: string | null): string | null {
  if (!url) return null;
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
    for (const [re, label] of PLATFORM_LABELS) if (re.test(host)) return label;
    return null;
  } catch {
    return null;
  }
}

const seconds = (ms: number) => (ms / 1000).toLocaleString('pt-PT', { maximumFractionDigits: 1 });

/** Evidência técnica gravada na missão (metadata.deliverables[].technical_evidence). */
export function extractTechnicalEvidence(missionMetadata: unknown): Record<string, any> | null {
  const deliverables = (missionMetadata as any)?.deliverables;
  if (!Array.isArray(deliverables)) return null;
  for (const d of deliverables) {
    if (d && typeof d === 'object' && d.technical_evidence && typeof d.technical_evidence === 'object') return d.technical_evidence;
  }
  return null;
}

export function buildLeadDiagnosticReport(lead: LeadFacts, evidence: Record<string, any> | null, missionCode: string | null): LeadDiagnosticReport {
  const presence = classifyWebsite(lead.website);
  const platform = platformLabel(lead.website);
  const br = lead.country === 'BR';
  const findings: LeadDiagnosticFinding[] = [];
  const outreach: string[] = [];
  const opportunities = new Set<string>(lead.opportunity_tags || []);

  const contactPublic = Boolean(lead.phone || lead.email);
  const contactFinding: LeadDiagnosticFinding = contactPublic
    ? { level: 'ok', text: `Contacto público disponível (${[lead.phone ? 'telefone' : null, lead.email ? 'e-mail' : null].filter(Boolean).join(' e ')}).` }
    : { level: 'warning', text: 'Sem telefone nem e-mail publicados nas fontes consultadas: clientes têm dificuldade em contactar.' };

  // 1) Sem site próprio: diagnóstico de presença (as medições de plataformas de terceiros não são do negócio).
  if (presence !== 'own') {
    if (presence === 'not_identified') {
      findings.push({ level: 'critical', text: 'Não foi encontrado website nas fontes públicas consultadas.' });
      outreach.push(br
        ? 'não encontrei um site próprio nas fontes públicas que consultei'
        : 'não encontrámos um website próprio nas fontes públicas que consultámos');
    } else {
      const where = platform || (presence === 'aggregator' ? 'plataforma de terceiros' : 'rede social');
      findings.push({
        level: 'warning',
        text: `O endereço publicado é uma página ${where}, não um website próprio. Quem pesquisa no Google chega a essa página e não a um site da marca.`,
      });
      if (presence === 'aggregator') findings.push({ level: 'info', text: 'Pedidos ou reservas por agregadores costumam pagar comissão por cada venda.' });
      outreach.push(br
        ? `hoje o link principal leva para ${where === 'Linktree' ? 'um Linktree' : `uma página no ${where}`}, sem um site próprio`
        : `atualmente o link principal aponta para ${where === 'Linktree' ? 'um Linktree' : `uma página ${where}`}, sem website próprio`);
      if (evidence?.response_time_ms != null) {
        findings.push({ level: 'info', text: `A página ${where} respondeu em ${seconds(Number(evidence.response_time_ms))} s (medição da plataforma, não do negócio).` });
      }
    }
    findings.push(contactFinding);
    if (lead.social) findings.push({ level: 'ok', text: 'Tem redes sociais ativas: já existe público para levar a um site próprio.' });
    opportunities.add('Website próprio');
    opportunities.add('SEO local (Google Maps)');
    const headline = presence === 'not_identified'
      ? 'Sem website identificado: oportunidade clara de website próprio com SEO local.'
      : `Presença digital dependente de ${platform || 'plataformas de terceiros'}: oportunidade de website próprio.`;
    return {
      mission_code: missionCode,
      generated_at: new Date().toISOString(),
      basis: 'public_presence',
      inspected_url: lead.website,
      presence_kind: presence,
      platform_label: platform,
      technical_score: null,
      collected_at: evidence?.collected_at || null,
      headline,
      findings,
      opportunities: [...opportunities],
      outreach_points: outreach,
    };
  }

  // 2) Site próprio sem evidência técnica (diagnóstico ainda não feito ou falhou).
  if (!evidence || evidence.collection_status === 'unavailable') {
    findings.push({
      level: 'info',
      text: evidence?.unavailability_reason
        ? `Não foi possível medir o site: ${String(evidence.unavailability_reason).slice(0, 160)}`
        : 'Website próprio identificado; ainda sem medições técnicas.',
    });
    findings.push(contactFinding);
    return {
      mission_code: missionCode,
      generated_at: new Date().toISOString(),
      basis: 'public_presence',
      inspected_url: lead.website,
      presence_kind: presence,
      platform_label: null,
      technical_score: null,
      collected_at: evidence?.collected_at || null,
      headline: 'Website próprio identificado. Faça o Diagnóstico Digital para medir desempenho, SEO e conversão.',
      findings,
      opportunities: [...opportunities],
      outreach_points: [],
    };
  }

  // 3) Site próprio com medições reais.
  const ms = evidence.response_time_ms != null ? Number(evidence.response_time_ms) : null;
  if (ms != null) {
    if (ms <= 800) findings.push({ level: 'ok', text: `Responde rapidamente (${seconds(ms)} s até começar a carregar).` });
    else if (ms <= 1800) findings.push({ level: 'warning', text: `Demora ${seconds(ms)} s a começar a carregar (recomendado: menos de 0,8 s).` });
    else {
      findings.push({ level: 'critical', text: `Demora ${seconds(ms)} s a começar a carregar (recomendado: menos de 0,8 s). Em telemóvel, muitos visitantes desistem antes.` });
      outreach.push(`o site demora cerca de ${seconds(ms)} s a começar a carregar`);
      opportunities.add('Otimização de velocidade');
    }
  }
  if (evidence.https_verified) findings.push({ level: 'ok', text: 'Ligação segura (HTTPS) ativa.' });
  else {
    findings.push({ level: 'critical', text: 'Sem ligação segura (HTTPS): os navegadores mostram "Não seguro".' });
    outreach.push('o navegador mostra o site como "Não seguro" (sem HTTPS)');
  }

  const p = evidence.sanitized_page_signals as Record<string, any> | null;
  if (p) {
    if (!p.has_viewport_meta) {
      findings.push({ level: 'critical', text: 'A página não está preparada para telemóvel (falta a configuração de ecrã móvel).' });
      outreach.push(br ? 'o site não está adaptado para celular' : 'o site não está adaptado a telemóvel');
      opportunities.add('Website responsivo');
    } else findings.push({ level: 'ok', text: br ? 'Preparada para celular.' : 'Preparada para telemóvel.' });
    if (!p.title_length) findings.push({ level: 'critical', text: 'Sem título de página para o Google.' });
    else if (p.title_length < 20 || p.title_length > 65) findings.push({ level: 'warning', text: `Título da página com ${p.title_length} caracteres (ideal: 30 a 60).` });
    if (!p.meta_description_length) {
      findings.push({ level: 'warning', text: 'Sem descrição para os resultados do Google (meta description).' });
      outreach.push('falta a descrição que aparece nos resultados do Google');
      opportunities.add('SEO local (Google Maps)');
    }
    if (!p.h1_count) findings.push({ level: 'warning', text: 'Sem título principal (H1) na página.' });
    if (!p.has_json_ld_schema) {
      findings.push({ level: 'warning', text: 'Sem dados estruturados (morada, horário, contacto) que o Google usa nos resultados locais.' });
      opportunities.add('SEO local (Google Maps)');
    }
    if (!p.has_whatsapp_cta && !p.has_phone_cta) {
      findings.push({ level: 'warning', text: 'Sem botão de WhatsApp ou telefone visível para o cliente contactar num toque.' });
      outreach.push('não há um botão de WhatsApp ou telefone para o cliente contactar num toque');
      opportunities.add('WhatsApp / automação de respostas');
    } else findings.push({ level: 'ok', text: 'Tem botão de contacto (WhatsApp ou telefone).' });
    if (!br && !p.has_privacy_policy_link) findings.push({ level: 'warning', text: 'Sem ligação visível para a política de privacidade (RGPD).' });
    if (br && !p.has_privacy_policy_link) findings.push({ level: 'warning', text: 'Sem link visível para a política de privacidade (LGPD).' });
  }
  const h = evidence.security_headers as Record<string, boolean> | null;
  if (h) {
    const active = Object.values(h).filter(Boolean).length;
    const total = Object.keys(h).length || 5;
    findings.push({ level: active >= 4 ? 'ok' : active >= 2 ? 'warning' : 'critical', text: `Proteções de segurança do servidor: ${active} de ${total} ativas.` });
  }
  findings.push(contactFinding);

  const score = evidence.technical_health_score != null ? Number(evidence.technical_health_score) : null;
  const problems = findings.filter((f) => f.level === 'critical' || f.level === 'warning').length;
  const strengths = findings.filter((f) => f.level === 'ok').length;
  const headline = problems === 0
    ? `Site em bom estado técnico${score != null ? ` (${score}/100)` : ''}. Oportunidade está em tráfego e conversão.`
    : `${problems} ponto(s) a melhorar e ${strengths} ponto(s) forte(s)${score != null ? ` — saúde técnica ${score}/100` : ''}.`;

  return {
    mission_code: missionCode,
    generated_at: new Date().toISOString(),
    basis: 'technical_evidence',
    inspected_url: evidence.final_url || evidence.inspected_url || lead.website,
    presence_kind: presence,
    platform_label: null,
    technical_score: score,
    collected_at: evidence.collected_at || null,
    headline,
    findings,
    opportunities: [...opportunities],
    outreach_points: outreach.slice(0, 3),
  };
}

/** Texto curto (até 600 caracteres) guardado em raw_signals.diagnostic_summary. */
export function reportToSummary(r: LeadDiagnosticReport): string {
  const issues = r.findings.filter((f) => f.level === 'critical' || f.level === 'warning').slice(0, 3).map((f) => f.text);
  return [r.headline, ...issues].join(' ').slice(0, 600);
}
