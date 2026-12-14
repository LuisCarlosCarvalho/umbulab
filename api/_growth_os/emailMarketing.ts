/**
 * E-mail marketing do AI Growth OS.
 *
 * - Recolha de contactos públicos: só o website que a própria empresa publica (fontes abertas),
 *   com a proteção anti-SSRF do Diagnóstico Digital, limite de bytes e no máximo 3 páginas por lead.
 *   Nomes de pessoas só quando o site os publica em dados estruturados (schema.org); nada é inventado.
 * - Modelos por setor sem IA paga: texto factual + proposta adequada ao ramo e à presença online.
 * - Renderização única (pré-visualização = e-mail enviado), com identificação do remetente e
 *   ligação de remoção (RGPD / LGPD) em todas as mensagens.
 * - Envio pela API da Resend só em produção (ou com opt-in explícito); fora disso fica "simulado".
 */
import crypto from 'node:crypto';
import { validatePublicHttpsUrlAgainstSsrf, type DnsLookupFn } from './technicalDiagnosticCollector.js';

export const EMAIL_SECTOR_LABELS: Record<string, string> = {
  health_dental: 'clínicas e consultórios',
  restaurants: 'restaurantes e cafés',
  bakery_pastry: 'padarias e pastelarias',
  beauty: 'barbearias, cabeleireiros e estética',
  grocery: 'mercearias e minimercados',
  local_services: 'serviços de bairro',
  hotels: 'alojamento',
  automotive: 'oficinas e comércio automóvel',
  fitness: 'ginásios e estúdios de fitness',
  professional: 'serviços profissionais',
  retail: 'comércio local',
  construction: 'construção e ofícios',
};

/** O que um website bem feito resolve, por ramo (linguagem simples, sem números inventados). */
const SECTOR_VALUE: Record<string, { br: string; pt: string }> = {
  health_dental: {
    br: 'Para clínicas e consultórios, o que mais pesa é o paciente conseguir marcar consulta rápido: agenda online ou botão de WhatsApp, especialidades bem explicadas e avaliações visíveis no Google.',
    pt: 'Para clínicas e consultórios, o que mais pesa é o paciente conseguir marcar consulta depressa: agendamento online ou botão de WhatsApp, especialidades bem explicadas e avaliações visíveis no Google.',
  },
  restaurants: {
    br: 'Para restaurantes e cafés, o cliente decide em segundos: cardápio atualizado no celular, fotos dos pratos, horário, reservas ou pedidos pelo WhatsApp e boa posição no Google Maps.',
    pt: 'Para restaurantes e cafés, o cliente decide em segundos: menu atualizado no telemóvel, fotografias dos pratos, horário, reservas ou encomendas por WhatsApp e boa posição no Google Maps.',
  },
  bakery_pastry: {
    br: 'Para padarias e confeitarias, encomendas de bolos e salgados para festas são uma fonte de receita que um site simples com catálogo e pedido pelo WhatsApp ajuda a multiplicar.',
    pt: 'Para padarias e pastelarias, as encomendas de bolos e salgados para festas são uma fonte de receita que um site simples com catálogo e pedido por WhatsApp ajuda a multiplicar.',
  },
  beauty: {
    br: 'Para barbearias e salões, a agenda cheia depende de facilitar o agendamento: horários online, lista de serviços com preços, fotos dos trabalhos e avaliações no Google.',
    pt: 'Para barbearias e salões, a agenda cheia depende de facilitar a marcação: horários online, lista de serviços com preços, fotografias dos trabalhos e avaliações no Google.',
  },
  grocery: {
    br: 'Para mercearias e minimercados, aparecer na busca "perto de mim" e aceitar pedidos pelo WhatsApp com entrega no bairro traz clientes novos sem depender de aplicativos com comissão.',
    pt: 'Para mercearias e minimercados, aparecer na pesquisa "perto de mim" e aceitar encomendas por WhatsApp com entrega no bairro traz clientes novos sem depender de aplicações com comissão.',
  },
  local_services: {
    br: 'Para serviços de bairro, quem procura no Google quer saber rápido o horário, os preços e como falar com vocês; um site claro e o perfil do Google bem cuidado resolvem isso.',
    pt: 'Para serviços de bairro, quem pesquisa no Google quer saber depressa o horário, os preços e como vos contactar; um site claro e o perfil do Google bem cuidado resolvem isso.',
  },
  hotels: {
    br: 'Para hospedagem, cada reserva direta pelo próprio site evita a comissão das plataformas; fotos boas, disponibilidade e um botão de reserva simples fazem a diferença.',
    pt: 'Para alojamento, cada reserva direta pelo próprio site evita a comissão das plataformas; boas fotografias, disponibilidade e um botão de reserva simples fazem a diferença.',
  },
  automotive: {
    br: 'Para oficinas e lojas de automóveis, o cliente procura confiança: serviços explicados, orçamento rápido pelo WhatsApp, avaliações e localização fácil no Google Maps.',
    pt: 'Para oficinas e comércio automóvel, o cliente procura confiança: serviços explicados, orçamento rápido por WhatsApp, avaliações e localização fácil no Google Maps.',
  },
  fitness: {
    br: 'Para academias e estúdios, uma página com planos, horários das aulas e aula experimental com inscrição online transforma visitas em alunos.',
    pt: 'Para ginásios e estúdios, uma página com planos, horários das aulas e aula experimental com inscrição online transforma visitas em alunos.',
  },
  professional: {
    br: 'Para escritórios e serviços profissionais, a credibilidade online pesa na escolha: áreas de atuação claras, equipe apresentada e um formulário de contato que chega direto a vocês.',
    pt: 'Para escritórios e serviços profissionais, a credibilidade online pesa na escolha: áreas de atuação claras, equipa apresentada e um formulário de contacto que chega diretamente a vós.',
  },
  retail: {
    br: 'Para lojas de bairro, mostrar os produtos online, aparecer no Google Maps e receber pedidos pelo WhatsApp ou numa loja virtual simples alarga a clientela para além de quem passa na porta.',
    pt: 'Para lojas de bairro, mostrar os produtos online, aparecer no Google Maps e receber pedidos por WhatsApp ou numa loja online simples alarga a clientela para além de quem passa à porta.',
  },
  construction: {
    br: 'Para construção e ofícios, um portfólio de obras com fotos, a área de atendimento e um pedido de orçamento fácil geram contatos mais qualificados.',
    pt: 'Para construção e ofícios, um portefólio de obras com fotografias, a zona de atuação e um pedido de orçamento fácil geram contactos mais qualificados.',
  },
};

export interface LeadEmailInput {
  name: string;
  sector_key: string | null;
  city: string | null;
  website: string | null;
  website_kind: 'own' | 'social_only' | 'aggregator' | 'not_identified';
  contact_name: string | null;
  service_fit: string | null;
  outreach_points: string[];
  language: 'pt-PT' | 'pt-BR';
}

/** E-mail personalizado por ramo e por presença online. Só usa factos do lead; sem métricas inventadas. */
export function buildLeadEmail(lead: LeadEmailInput): { subject: string; body: string } {
  const br = lead.language === 'pt-BR';
  const first = lead.contact_name ? lead.contact_name.trim().split(/\s+/)[0] : null;
  const greeting = first ? (br ? `Olá, ${first}, tudo bem?` : `Olá ${first},`) : br ? 'Olá, tudo bem?' : 'Bom dia,';
  const value = SECTOR_VALUE[lead.sector_key || ''] || {
    br: 'Um site próprio, rápido e otimizado para buscas locais ajuda a aparecer no Google Maps e a receber contatos diretos.',
    pt: 'Um website próprio, rápido e otimizado para pesquisas locais ajuda a aparecer no Google Maps e a receber contactos diretos.',
  };
  const points = lead.outreach_points.filter(Boolean).slice(0, 3);
  const joined = points.length <= 1 ? points.join('') : `${points.slice(0, -1).join('; ')} e ${points[points.length - 1]}`;

  const lines: string[] = [greeting, ''];
  lines.push(br
    ? `Sou da UmbuLab, uma agência digital que ajuda ${EMAIL_SECTOR_LABELS[lead.sector_key || ''] || 'negócios locais'}${lead.city ? ` da região de ${lead.city}` : ''} a conseguir mais clientes pela internet.`
    : `Sou da UmbuLab, uma agência digital que ajuda ${EMAIL_SECTOR_LABELS[lead.sector_key || ''] || 'negócios locais'}${lead.city ? ` da zona de ${lead.city}` : ''} a conseguir mais clientes pela internet.`);
  lines.push('');
  if (points.length) {
    lines.push(br ? `Analisei a presença online da ${lead.name} e reparei que ${joined}.` : `Analisámos a presença online de ${lead.name} e reparámos que ${joined}.`);
  } else if (lead.website_kind === 'own' && lead.website) {
    lines.push(br
      ? `Vi o site ${lead.website} e posso preparar um Diagnóstico Digital gratuito, com medições reais de velocidade, segurança e SEO.`
      : `Vimos o website ${lead.website} e podemos preparar um Diagnóstico Digital gratuito, com medições reais de velocidade, segurança e SEO.`);
  } else if (lead.website_kind === 'social_only') {
    lines.push(br
      ? `Vi que a ${lead.name} está nas redes sociais, mas não encontrei um site próprio nas fontes públicas que consultei.`
      : `Vimos que ${lead.name} está nas redes sociais, mas não encontrámos um website próprio nas fontes públicas que consultámos.`);
  } else {
    lines.push(br
      ? `Não encontrei um site próprio da ${lead.name} nas fontes públicas que consultei.`
      : `Não encontrámos um website próprio de ${lead.name} nas fontes públicas que consultámos.`);
  }
  lines.push('', br ? value.br : value.pt, '');
  const offer = lead.website_kind === 'own'
    ? (lead.service_fit && !/cria[cç][aã]o de (web)?site/i.test(lead.service_fit) ? lead.service_fit : br ? 'melhorias no site e SEO local' : 'melhorias no website e SEO local')
    : br ? 'um site próprio integrado com o WhatsApp e o Google Maps' : 'um website próprio integrado com o WhatsApp e o Google Maps';
  lines.push(br
    ? `Proposta: ${offer}, com preço fixo, prazo em contrato e sem mensalidades escondidas.`
    : `Proposta: ${offer}, com preço fixo, prazo em contrato e sem mensalidades escondidas.`);
  lines.push(br ? 'Faz sentido conversarmos 15 minutos esta semana? Pode responder a este e-mail.' : 'Faz sentido falarmos 15 minutos esta semana? Pode responder a este e-mail.');
  lines.push('', br ? 'Um abraço,' : 'Com os melhores cumprimentos,', 'Equipe UmbuLab'.replace('Equipe', br ? 'Equipe' : 'Equipa'));

  const subject = lead.website_kind === 'own'
    ? (br ? `${lead.name}: diagnóstico gratuito do seu site` : `${lead.name}: diagnóstico gratuito do vosso website`)
    : (br ? `${lead.name}: mais clientes pelo Google e WhatsApp` : `${lead.name}: mais clientes pelo Google e WhatsApp`);
  return { subject: subject.slice(0, 200), body: lines.join('\n') };
}

// ---------------------------------------------------------------------------
// Validação, sanitização e renderização
// ---------------------------------------------------------------------------

const EMAIL_RE = /^[a-z0-9._%+'-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$/;

export function normalizeEmail(raw: unknown): string | null {
  const v = String(raw ?? '').trim().toLowerCase().replace(/^mailto:/, '').split('?')[0];
  if (v.length > 254 || !EMAIL_RE.test(v)) return null;
  return v;
}

/** Endereços que não pertencem ao negócio (plataformas, exemplos, ficheiros) não servem para contacto. */
const JUNK_EMAIL = /(@(example|exemplo|domain|dominio|email|sentry|sentry-next|wixpress|wix|godaddy|mysite|seusite|yoursite|test)\.)|(\.(png|jpe?g|gif|webp|svg|css|js)$)|^(noreply|no-reply|nao-responda|naoresponda|donotreply|postmaster|abuse|webmaster)@/;

export function isUsableBusinessEmail(email: string): boolean {
  return !JUNK_EMAIL.test(email);
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** Remove o que nunca deve ir num e-mail (scripts, formulários, iframes, eventos, javascript:). */
export function sanitizeEmailHtml(html: string): string {
  return html
    .replace(/<\s*(script|iframe|object|embed|form|frame|frameset|applet|base|meta\s+http-equiv)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|iframe|object|embed|form|input|button|textarea|select|frame|frameset|applet|base|link)\b[^>]*\/?>/gi, '')
    .replace(/<meta[^>]+http-equiv[^>]*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src|action)\s*=\s*("|')\s*(javascript|vbscript|data:text\/html)[^"']*\2/gi, '$1="#"');
}

function linkify(escaped: string): string {
  return escaped.replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, '<a href="$1" style="color:#2e7d32;">$1</a>');
}

export function textToHtmlParagraphs(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px 0;">${linkify(escapeHtml(p)).replace(/\n/g, '<br>')}</p>`)
    .join('\n');
}

export function htmlToText(html: string): string {
  return html
    .replace(/<\s*(style|head)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\s*\/\s*(p|div|h[1-6]|li|tr|table)\s*>/gi, '\n')
    .replace(/<a\s[^>]*href=("|')([^"']+)\1[^>]*>([\s\S]*?)<\/a>/gi, (_m, _q, href, label) => `${label.replace(/<[^>]+>/g, '')} (${href})`)
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export interface EmailSettings {
  from_name: string;
  from_email: string | null;
  reply_to: string | null;
  /** Morada de Portugal (e-mails em pt-PT). */
  postal_address: string | null;
  /** Morada do Brasil (e-mails em pt-BR). */
  postal_address_br: string | null;
  daily_limit: number;
}

/** Morada do rodapé conforme o país do e-mail; se faltar a do país, usa a outra. */
export function footerAddress(settings: EmailSettings, language: 'pt-PT' | 'pt-BR'): string | null {
  return language === 'pt-BR' ? settings.postal_address_br || settings.postal_address : settings.postal_address || settings.postal_address_br;
}

export interface RenderInput {
  subject: string;
  body_format: 'text' | 'html';
  body: string;
  language: 'pt-PT' | 'pt-BR';
  to_email: string;
  settings: EmailSettings;
  unsubscribe_url: string;
  /** lead: contacto comercial publicado pela empresa; manual: endereço indicado pelo administrador. */
  mode?: 'lead' | 'manual';
}

function footerHtml(input: RenderInput): string {
  const br = input.language === 'pt-BR';
  const sender = escapeHtml(input.settings.from_name || 'UmbuLab');
  const addr = footerAddress(input.settings, input.language);
  const address = addr ? ` · ${escapeHtml(addr)}` : '';
  const why = input.mode === 'lead'
    ? br
      ? `Você recebeu este e-mail porque o endereço ${escapeHtml(input.to_email)} está publicado como contato comercial da empresa.`
      : `Recebeu este e-mail porque o endereço ${escapeHtml(input.to_email)} está publicado como contacto comercial da empresa.`
    : br
      ? `Este e-mail foi enviado pela UmbuLab para ${escapeHtml(input.to_email)}.`
      : `Este e-mail foi enviado pela UmbuLab para ${escapeHtml(input.to_email)}.`;
  const unsub = br ? 'Não quero receber mais e-mails' : 'Não quero receber mais e-mails';
  return `<div style="margin-top:28px;padding-top:16px;border-top:1px solid #e5e7eb;font-size:12px;line-height:1.5;color:#6b7280;">
${sender} — umbulab.com${address}<br>${why}<br>
<a href="${escapeHtml(input.unsubscribe_url)}" style="color:#6b7280;text-decoration:underline;">${unsub}</a>
</div>`;
}

/** Contactos comerciais da UmbuLab mostrados em todos os e-mails (telefone do país + WhatsApp por link). */
export const UMBULAB_CONTACTS = {
  phone: { 'pt-PT': { display: '+351 928 485 483', tel: '+351928485483' }, 'pt-BR': { display: '+55 77 99809-2910', tel: '+5577998092910' } },
  whatsappNumber: '351928485483',
  whatsappText: { 'pt-PT': 'Olá! Recebi o vosso e-mail da UmbuLab e gostaria de saber mais.', 'pt-BR': 'Olá! Recebi o e-mail da UmbuLab e gostaria de saber mais.' },
} as const;

export function whatsappLink(language: 'pt-PT' | 'pt-BR'): string {
  return `https://wa.me/${UMBULAB_CONTACTS.whatsappNumber}?text=${encodeURIComponent(UMBULAB_CONTACTS.whatsappText[language])}`;
}

function contactBlockHtml(language: 'pt-PT' | 'pt-BR'): string {
  const phone = UMBULAB_CONTACTS.phone[language];
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:24px;"><tr>
<td style="padding-right:10px;"><a href="${escapeHtml(whatsappLink(language))}" style="display:inline-block;background:#25d366;color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:bold;text-decoration:none;padding:10px 18px;border-radius:8px;">Falar no WhatsApp</a></td>
<td style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#374151;">ou ligue <a href="tel:${phone.tel}" style="color:#2e7d32;text-decoration:none;font-weight:bold;">${phone.display}</a></td>
</tr></table>`;
}

/** HTML final enviado (e mostrado na pré-visualização) + versão em texto simples. */
export function renderEmail(input: RenderInput): { html: string; text: string } {
  // Os modelos ricos já trazem o botão de WhatsApp; não repetir.
  const hasOwnContact = /wa\.me\//i.test(input.body);
  const footer = (hasOwnContact ? '' : contactBlockHtml(input.language)) + footerHtml(input);
  const br = input.language === 'pt-BR';
  let html: string;
  if (input.body_format === 'html') {
    const clean = sanitizeEmailHtml(input.body);
    if (/<\s*\/\s*body\s*>/i.test(clean)) {
      html = clean.replace(/<\s*\/\s*body\s*>/i, `<div style="max-width:600px;margin:0 auto;padding:0 24px 24px;font-family:Arial,Helvetica,sans-serif;">${footer}</div></body>`);
    } else {
      html = `<!DOCTYPE html><html lang="${br ? 'pt-BR' : 'pt-PT'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(input.subject)}</title></head>
<body style="margin:0;padding:0;background:#f3f4f6;"><div style="max-width:600px;margin:0 auto;padding:24px;background:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#111827;">${clean}${footer}</div></body></html>`;
    }
  } else {
    html = `<!DOCTYPE html><html lang="${br ? 'pt-BR' : 'pt-PT'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(input.subject)}</title></head>
<body style="margin:0;padding:0;background:#f0f3ef;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0f3ef;"><tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden;">
<tr><td style="padding:22px 28px;border-bottom:4px solid #103d30;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:27px;font-weight:bold;letter-spacing:-1.2px;color:#134c38;">Umbu<span style="color:#478a42;">Lab</span><span style="color:#e4b83a;">.</span></td><td align="right" style="font-family:Arial,Helvetica,sans-serif;font-size:11px;letter-spacing:1px;font-weight:bold;color:#567062;">SOLUÇÕES DIGITAIS</td></tr></table></td></tr>
<tr><td style="padding:28px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.7;color:#20352c;">
${textToHtmlParagraphs(input.body)}
${footer}
</td></tr></table></td></tr></table></body></html>`;
  }
  const text = `${input.body_format === 'html' ? htmlToText(sanitizeEmailHtml(input.body)) : input.body.trim()}\n\nWhatsApp: ${whatsappLink(input.language)}\n${br ? 'Telefone' : 'Telefone'}: ${UMBULAB_CONTACTS.phone[input.language].display}\n\n--\n${input.settings.from_name || 'UmbuLab'} — umbulab.com${footerAddress(input.settings, input.language) ? ` · ${footerAddress(input.settings, input.language)}` : ''}\n${br ? 'Para não receber mais e-mails' : 'Para não receber mais e-mails'}: ${input.unsubscribe_url}`;
  return { html, text };
}

// ---------------------------------------------------------------------------
// Remoção (unsubscribe) assinada
// ---------------------------------------------------------------------------

function unsubscribeSecret(): string {
  const base = process.env.EMAIL_UNSUBSCRIBE_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!base) throw new Error('Segredo de remoção indisponível no servidor.');
  // Derivado: o segredo original nunca aparece nas ligações.
  return crypto.createHash('sha256').update(`umbulab-unsubscribe:${base}`).digest('hex');
}

export function unsubscribeToken(email: string): string {
  return crypto.createHmac('sha256', unsubscribeSecret()).update(email.toLowerCase()).digest('base64url').slice(0, 32);
}

export function verifyUnsubscribeToken(email: string, token: string): boolean {
  const expected = unsubscribeToken(email);
  const a = Buffer.from(expected);
  const b = Buffer.from(String(token || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function buildUnsubscribeUrl(origin: string, email: string): string {
  const e = Buffer.from(email.toLowerCase()).toString('base64url');
  return `${origin.replace(/\/$/, '')}/api/growth-os?action=email_unsubscribe&e=${e}&t=${unsubscribeToken(email)}`;
}

export function decodeUnsubscribeEmail(e: string): string | null {
  try {
    return normalizeEmail(Buffer.from(String(e || ''), 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Recolha de contactos no website público do lead
// ---------------------------------------------------------------------------

const MAX_PAGE_BYTES = 400_000;
const PAGE_TIMEOUT_MS = 8_000;

async function readUpTo(resp: Response, max: number): Promise<string> {
  if (!resp.body) return (await resp.text()).slice(0, max);
  const reader = resp.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < max) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    total += value.byteLength;
  }
  try {
    await reader.cancel();
  } catch {
    /* ignorar */
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8').slice(0, max);
}

/** GET de uma página pública com validação anti-SSRF em cada salto (máx. 3 redirecionamentos). */
export async function fetchPublicPage(
  url: string,
  fetchFn: typeof fetch = fetch,
  dnsLookup?: DnsLookupFn
): Promise<{ ok: true; url: string; html: string } | { ok: false; error: string }> {
  let current = url;
  for (let hop = 0; hop <= 3; hop++) {
    const check = await validatePublicHttpsUrlAgainstSsrf(current, dnsLookup);
    if (!check.ok || !check.normalizedUrl) return { ok: false, error: check.error || 'URL bloqueado.' };
    let resp: Response;
    try {
      resp = await fetchFn(check.normalizedUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: AbortSignal.timeout(PAGE_TIMEOUT_MS),
        headers: {
          'User-Agent': 'UmbuLab-GrowthOS/0.3 (contactos publicos; +https://umbulab.com)',
          Accept: 'text/html,application/xhtml+xml;q=0.9',
          'Accept-Language': 'pt-PT,pt-BR;q=0.9,pt;q=0.8',
        },
      });
    } catch {
      return { ok: false, error: 'O site não respondeu a tempo.' };
    }
    if ([301, 302, 303, 307, 308].includes(resp.status)) {
      const loc = resp.headers.get('location');
      if (!loc) return { ok: false, error: `Redirecionamento sem destino (HTTP ${resp.status}).` };
      try {
        current = new URL(loc, check.normalizedUrl).toString();
      } catch {
        return { ok: false, error: 'Redirecionamento inválido.' };
      }
      continue;
    }
    if (!resp.ok) return { ok: false, error: `HTTP ${resp.status}` };
    const type = resp.headers.get('content-type') || '';
    if (type && !/html|xml|text\/plain/i.test(type)) return { ok: false, error: 'A página não é HTML.' };
    return { ok: true, url: check.normalizedUrl, html: await readUpTo(resp, MAX_PAGE_BYTES) };
  }
  return { ok: false, error: 'Demasiados redirecionamentos.' };
}

function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_m, d) => String.fromCharCode(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&commat;|&#64;/gi, '@')
    .replace(/&period;/gi, '.')
    .replace(/&amp;/g, '&');
}

export interface ExtractedContacts {
  emails: string[];
  person_names: Array<{ name: string; role: string | null }>;
  contact_links: string[];
}

/** E-mails publicados (mailto e texto), nomes de pessoas em JSON-LD e ligações para páginas de contacto. */
export function extractContactsFromHtml(html: string, pageUrl: string): ExtractedContacts {
  const decoded = decodeEntities(html);
  const emails = new Set<string>();
  for (const m of decoded.matchAll(/mailto:([^"'?\s>]+)/gi)) {
    const e = normalizeEmail(decodeURIComponent(m[1]));
    if (e && isUsableBusinessEmail(e)) emails.add(e);
  }
  const visible = decoded.replace(/<\s*(script|style)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, ' ').replace(/<[^>]+>/g, ' ');
  for (const m of visible.matchAll(/[a-z0-9._%+'-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,24}/gi)) {
    const e = normalizeEmail(m[0]);
    if (e && isUsableBusinessEmail(e)) emails.add(e);
  }
  // Pessoas só a partir de dados estruturados que o próprio site publica.
  const people: Array<{ name: string; role: string | null }> = [];
  for (const m of decoded.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const walk = (node: unknown, role: string | null) => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) return node.forEach((n) => walk(n, role));
        const o = node as Record<string, unknown>;
        const type = Array.isArray(o['@type']) ? (o['@type'] as string[]).join(',') : String(o['@type'] || '');
        if (/Person/i.test(type) && typeof o.name === 'string' && o.name.trim().length >= 3 && o.name.length <= 80) {
          people.push({ name: o.name.trim(), role: typeof o.jobTitle === 'string' ? o.jobTitle.slice(0, 60) : role });
        }
        if (typeof o.email === 'string') {
          const e = normalizeEmail(o.email);
          if (e && isUsableBusinessEmail(e)) emails.add(e);
        }
        for (const [k, v] of Object.entries(o)) {
          if (k === '@context') continue;
          walk(v, k === 'founder' ? 'Fundador(a)' : k === 'employee' ? 'Equipa' : k === 'contactPoint' ? 'Contacto' : role);
        }
      };
      walk(JSON.parse(m[1].trim()), null);
    } catch {
      /* JSON-LD inválido: ignorar */
    }
  }
  const links = new Set<string>();
  let base: URL | null = null;
  try {
    base = new URL(pageUrl);
  } catch {
    base = null;
  }
  for (const m of decoded.matchAll(/<a\s[^>]*href=("|')([^"']+)\1[^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = m[2];
    const label = m[3].replace(/<[^>]+>/g, ' ');
    if (!/contat|contact|fale|sobre|about|quem-somos|equipe|equipa/i.test(`${href} ${label}`)) continue;
    try {
      const u = new URL(href, base || undefined);
      if (base && u.hostname.replace(/^www\./, '') === base.hostname.replace(/^www\./, '') && u.protocol === 'https:') {
        u.hash = '';
        links.add(u.toString());
      }
    } catch {
      /* ignorar */
    }
  }
  return { emails: Array.from(emails).slice(0, 10), person_names: people.slice(0, 5), contact_links: Array.from(links).slice(0, 4) };
}

export interface EnrichmentResult {
  status: 'found' | 'not_found' | 'unavailable';
  emails: string[];
  contact_name: string | null;
  contact_role: string | null;
  pages_checked: string[];
  note: string;
}

/** Visita a página inicial e até 2 páginas de contacto do próprio domínio. */
export async function enrichContactsFromWebsite(
  website: string,
  fetchFn: typeof fetch = fetch,
  dnsLookup?: DnsLookupFn
): Promise<EnrichmentResult> {
  const pages: string[] = [];
  const home = await fetchPublicPage(website, fetchFn, dnsLookup);
  if (!home.ok) return { status: 'unavailable', emails: [], contact_name: null, contact_role: null, pages_checked: [], note: `Site indisponível: ${home.error}` };
  pages.push(home.url);
  const found = extractContactsFromHtml(home.html, home.url);
  const emails = new Set(found.emails);
  const people = [...found.person_names];
  const candidates = found.contact_links.length
    ? found.contact_links
    : ['/contato', '/contacto', '/contact'].map((p) => new URL(p, home.url).toString());
  for (const link of candidates.slice(0, 2)) {
    if (emails.size >= 3) break;
    const page = await fetchPublicPage(link, fetchFn, dnsLookup);
    if (!page.ok) continue;
    pages.push(page.url);
    const more = extractContactsFromHtml(page.html, page.url);
    more.emails.forEach((e) => emails.add(e));
    people.push(...more.person_names);
  }
  // Preferir o e-mail do próprio domínio do site.
  const host = (() => {
    try {
      return new URL(home.url).hostname.replace(/^www\./, '');
    } catch {
      return '';
    }
  })();
  const sorted = Array.from(emails).sort((a, b) => Number(b.endsWith(`@${host}`)) - Number(a.endsWith(`@${host}`)));
  const person = people[0] || null;
  return {
    status: sorted.length ? 'found' : 'not_found',
    emails: sorted.slice(0, 5),
    contact_name: person?.name || null,
    contact_role: person?.role || null,
    pages_checked: pages,
    note: sorted.length
      ? `E-mail publicado no próprio site (${pages.length} página${pages.length > 1 ? 's' : ''} verificada${pages.length > 1 ? 's' : ''}).`
      : `Nenhum e-mail publicado nas ${pages.length} página(s) verificadas.`,
  };
}

// ---------------------------------------------------------------------------
// Envio (Resend)
// ---------------------------------------------------------------------------

export interface SendResult {
  ok: boolean;
  provider_message_id: string | null;
  error: string | null;
  retryable: boolean;
}

export async function sendViaResend(
  apiKey: string,
  msg: { id: string; from: string; reply_to: string | null; to: string; subject: string; html: string; text: string; unsubscribe_url: string },
  fetchFn: typeof fetch = fetch
): Promise<SendResult> {
  try {
    const resp = await fetchFn('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        // Repetir o pedido com a mesma chave nunca gera um segundo e-mail.
        'Idempotency-Key': `umbulab-email-${msg.id}`,
      },
      body: JSON.stringify({
        from: msg.from,
        to: [msg.to],
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
        ...(msg.reply_to ? { reply_to: msg.reply_to } : {}),
        headers: {
          'List-Unsubscribe': `<${msg.unsubscribe_url}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await resp.json().catch(() => ({}))) as { id?: string; message?: string; name?: string };
    if (resp.ok && json.id) return { ok: true, provider_message_id: json.id, error: null, retryable: false };
    return {
      ok: false,
      provider_message_id: null,
      error: `Resend HTTP ${resp.status}: ${String(json.message || json.name || 'erro desconhecido').slice(0, 240)}`,
      retryable: resp.status === 429 || resp.status >= 500,
    };
  } catch (err) {
    return { ok: false, provider_message_id: null, error: `Sem resposta da Resend: ${err instanceof Error ? err.message : String(err)}`.slice(0, 240), retryable: true };
  }
}
