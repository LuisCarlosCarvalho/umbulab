/**
 * Agendamento de publicações por campanha (calendário comercial do Growth OS).
 *
 * Regras de negócio puras (sem rede nem base de dados), usadas por api/growth-os.ts:
 *  - validação de plataforma × tipo × material, limites de texto e fuso horário IANA;
 *  - conversão "data + hora locais no fuso X" → instante UTC (sem bibliotecas);
 *  - conflitos (mesma plataforma, janela mínima entre publicações);
 *  - sugestão de horários por marketing_seo + commercial_analyst. Sem histórico real de desempenho,
 *    as sugestões são HEURÍSTICAS e dizem-no explicitamente (nunca "o melhor horário").
 *
 * Confirmar uma campanha não autoriza publicar: ao chegar a hora, a peça passa a "pronta para
 * publicação". "Publicado" só com confirmação real da plataforma (id externo).
 */

export const SCHEDULE_TABLE = 'ai_scheduled_publications';

export const PLATFORMS = ['instagram', 'facebook', 'linkedin', 'tiktok', 'google_ads'] as const;
export type Platform = (typeof PLATFORMS)[number];
export const PUBLICATION_TYPES = ['feed', 'story', 'reel', 'article', 'ad'] as const;
export type PublicationType = (typeof PUBLICATION_TYPES)[number];
export type ApprovalStatus = 'draft' | 'pending_approval' | 'approved' | 'rejected';
export type ScheduleStatus = 'unscheduled' | 'scheduled' | 'ready_to_publish' | 'publishing' | 'published' | 'failed' | 'cancelled';

export const PLATFORM_LABELS: Record<Platform, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  linkedin: 'LinkedIn',
  tiktok: 'TikTok',
  google_ads: 'Google Ads',
};
export const TYPE_LABELS: Record<PublicationType, string> = { feed: 'Feed', story: 'Story', reel: 'Reel / vídeo curto', article: 'Artigo', ad: 'Anúncio' };

/** Tipos aceites por plataforma. */
export const PLATFORM_TYPES: Record<Platform, PublicationType[]> = {
  instagram: ['feed', 'story', 'reel', 'ad'],
  facebook: ['feed', 'story', 'reel', 'ad'],
  linkedin: ['feed', 'article', 'ad'],
  tiktok: ['reel', 'ad'],
  google_ads: ['ad'],
};

/** Limites de texto por plataforma (caracteres). */
const TEXT_LIMITS: Partial<Record<Platform, number>> = { instagram: 2200, tiktok: 2200, linkedin: 3000, facebook: 5000, google_ads: 400 };
const TITLE_LIMIT = 150;
/** Intervalo mínimo entre duas publicações ativas na mesma plataforma. */
export const MIN_GAP_MINUTES = 60;
/** Antecedência mínima ao confirmar. */
export const MIN_LEAD_MINUTES = 5;
const MAX_DAYS_AHEAD = 366;

export const ACTIVE_SCHEDULE: ScheduleStatus[] = ['scheduled', 'ready_to_publish', 'publishing'];

export interface ScheduleRow {
  id: string;
  campaign_mission_id: string;
  opportunity_id: string | null;
  piece_key: string;
  platform: Platform;
  publication_type: PublicationType;
  title: string;
  body_text: string;
  media_url: string | null;
  media_kind: 'image' | 'video' | null;
  responsible_agent: string;
  timezone_name: string;
  scheduled_at: string | null;
  approval_status: ApprovalStatus;
  schedule_status: ScheduleStatus;
  suggestion: Record<string, unknown> | null;
  external_post_id?: string | null;
  published_at?: string | null;
}

export class ScheduleError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

// ---------------------------------------------------------------------------
// Fuso horário IANA
// ---------------------------------------------------------------------------

export function isValidTimeZone(tz: string): boolean {
  if (!tz || !/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$|^UTC$/.test(tz)) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz }).format(0);
    return true;
  } catch {
    return false;
  }
}

/** Partes da data/hora de um instante, vistas num fuso. */
export function zonedParts(instantMs: number, tz: string): { year: number; month: number; day: number; hour: number; minute: number; weekday: number } {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
  });
  const p: Record<string, string> = {};
  for (const part of fmt.formatToParts(new Date(instantMs))) p[part.type] = part.value;
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
  return { year: Number(p.year), month: Number(p.month), day: Number(p.day), hour: Number(p.hour) % 24, minute: Number(p.minute), weekday: wd };
}

function offsetMs(instantMs: number, tz: string): number {
  const z = zonedParts(instantMs, tz);
  const asUtc = Date.UTC(z.year, z.month - 1, z.day, z.hour, z.minute);
  return asUtc - Math.floor(instantMs / 60000) * 60000;
}

/** "2026-12-16" + "12:30" no fuso tz → instante UTC. Recusa horas inexistentes (mudança de hora). */
export function zonedLocalToUtc(localDate: string, localTime: string, tz: string): Date {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDate || '');
  const tm = /^(\d{2}):(\d{2})$/.exec(localTime || '');
  if (!dm) throw new ScheduleError('Data inválida: use o formato AAAA-MM-DD.');
  if (!tm) throw new ScheduleError('Hora inválida: use o formato HH:MM.');
  if (!isValidTimeZone(tz)) throw new ScheduleError(`Fuso horário inválido: "${tz}". Use um nome IANA, por exemplo Europe/Lisbon ou America/Sao_Paulo.`);
  const [y, mo, d, h, mi] = [Number(dm[1]), Number(dm[2]), Number(dm[3]), Number(tm[1]), Number(tm[2])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) throw new ScheduleError('Data ou hora fora do intervalo válido.');
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  let t = guess - offsetMs(guess, tz);
  const off2 = offsetMs(t, tz);
  if (guess - off2 !== t) t = guess - off2;
  const back = zonedParts(t, tz);
  if (back.year !== y || back.month !== mo || back.day !== d || back.hour !== h || back.minute !== mi) {
    throw new ScheduleError(`A hora ${localTime} de ${localDate} não existe em ${tz} (mudança de hora). Escolha outra hora.`);
  }
  return new Date(t);
}

export function utcToLocal(iso: string, tz: string): { local_date: string; local_time: string } {
  const z = zonedParts(new Date(iso).getTime(), tz);
  const pad = (n: number) => String(n).padStart(2, '0');
  return { local_date: `${z.year}-${pad(z.month)}-${pad(z.day)}`, local_time: `${pad(z.hour)}:${pad(z.minute)}` };
}

export function defaultTimeZone(market: string | null | undefined): string {
  return market === 'BR' ? 'America/Sao_Paulo' : 'Europe/Lisbon';
}

// ---------------------------------------------------------------------------
// Validação de uma peça
// ---------------------------------------------------------------------------

export interface ItemInput {
  platform: Platform;
  publication_type: PublicationType;
  title: string;
  body_text: string;
  media_url: string | null;
  media_kind: 'image' | 'video' | null;
  timezone_name: string;
  scheduled_at: string | null; // ISO UTC
}

const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;
const VIDEO_EXT = /\.(mp4|mov|m4v|webm)$/i;

/** Normaliza e valida o que o admin escreveu. Lança ScheduleError com mensagem clara. */
export function normalizeItemInput(raw: Record<string, unknown>, fallbackTz: string): ItemInput {
  const platform = String(raw.platform || '') as Platform;
  if (!PLATFORMS.includes(platform)) throw new ScheduleError(`Plataforma não suportada. Escolha: ${PLATFORMS.map((p) => PLATFORM_LABELS[p]).join(', ')}.`);
  const type = String(raw.publication_type || '') as PublicationType;
  if (!PUBLICATION_TYPES.includes(type)) throw new ScheduleError('Tipo de publicação inválido (feed, story, reel, artigo ou anúncio).');
  if (!PLATFORM_TYPES[platform].includes(type)) {
    throw new ScheduleError(`${PLATFORM_LABELS[platform]} não aceita "${TYPE_LABELS[type]}". Tipos possíveis: ${PLATFORM_TYPES[platform].map((t) => TYPE_LABELS[t]).join(', ')}.`);
  }
  const title = String(raw.title || '').trim();
  if (title.length < 2) throw new ScheduleError('Dê um título à publicação.');
  if (title.length > TITLE_LIMIT) throw new ScheduleError(`Título com ${title.length} caracteres (máximo ${TITLE_LIMIT}).`);
  const body = String(raw.body_text ?? '').replace(/\r\n/g, '\n').trim();
  const limit = TEXT_LIMITS[platform];
  if (limit && body.length > limit) throw new ScheduleError(`Texto com ${body.length} caracteres: ${PLATFORM_LABELS[platform]} aceita até ${limit}.`);

  let mediaUrl: string | null = String(raw.media_url || '').trim() || null;
  let mediaKind: 'image' | 'video' | null = null;
  if (mediaUrl) {
    let u: URL;
    try {
      u = new URL(mediaUrl);
    } catch {
      throw new ScheduleError('O link do material não é um endereço válido.');
    }
    if (u.protocol !== 'https:' && !(process.env.VERCEL_ENV === 'development' && /^(127\.0\.0\.1|localhost)$/.test(u.hostname))) {
      throw new ScheduleError('O material tem de estar num endereço https (as plataformas vão buscá-lo pelo link).');
    }
    if (u.username || u.password) throw new ScheduleError('O link do material não pode conter credenciais.');
    const declared = raw.media_kind === 'video' ? 'video' : raw.media_kind === 'image' ? 'image' : null;
    mediaKind = declared || (VIDEO_EXT.test(u.pathname) ? 'video' : IMAGE_EXT.test(u.pathname) ? 'image' : null);
    if (!mediaKind) throw new ScheduleError('Não foi possível saber se o material é imagem ou vídeo: use um link .jpg/.png/.webp ou .mp4/.mov, ou indique o tipo.');
    mediaUrl = u.toString();
  }

  const tz = String(raw.timezone_name || fallbackTz).trim();
  if (!isValidTimeZone(tz)) throw new ScheduleError(`Fuso horário inválido: "${tz}". Use um nome IANA, por exemplo Europe/Lisbon ou America/Sao_Paulo.`);

  let scheduledAt: string | null = null;
  const localDate = String(raw.local_date || '').trim();
  const localTime = String(raw.local_time || '').trim();
  if (localDate || localTime) {
    if (!localDate || !localTime) throw new ScheduleError('Indique a data e a hora da publicação (ou deixe ambas em branco).');
    scheduledAt = zonedLocalToUtc(localDate, localTime, tz).toISOString();
  }
  return { platform, publication_type: type, title, body_text: body, media_url: mediaUrl, media_kind: mediaKind, timezone_name: tz, scheduled_at: scheduledAt };
}

/** Material obrigatório por plataforma/tipo. Devolve o problema ou null. */
export function mediaRequirementIssue(platform: Platform, type: PublicationType, mediaUrl: string | null, mediaKind: string | null): string | null {
  if (type === 'reel' && (!mediaUrl || mediaKind !== 'video')) return `${TYPE_LABELS.reel} precisa de um vídeo.`;
  if (type === 'story' && !mediaUrl) return 'Uma story precisa de imagem ou vídeo.';
  if (platform === 'instagram' && !mediaUrl) return 'O Instagram não publica só texto: falta a imagem ou o vídeo.';
  if (platform === 'tiktok' && (!mediaUrl || mediaKind !== 'video')) return 'O TikTok precisa de um vídeo.';
  if (type === 'ad' && platform !== 'google_ads' && !mediaUrl) return `O anúncio no ${PLATFORM_LABELS[platform]} precisa de um criativo (imagem ou vídeo).`;
  return null;
}

/** Conflitos com outras publicações ativas na mesma plataforma (janela mínima). */
export function conflictsFor(item: Pick<ScheduleRow, 'id' | 'platform' | 'scheduled_at'>, others: Array<Pick<ScheduleRow, 'id' | 'platform' | 'scheduled_at' | 'title' | 'schedule_status'>>, gapMinutes = MIN_GAP_MINUTES) {
  if (!item.scheduled_at) return [];
  const t = new Date(item.scheduled_at).getTime();
  return others.filter(
    (o) => o.id !== item.id && o.platform === item.platform && o.scheduled_at && Math.abs(new Date(o.scheduled_at).getTime() - t) < gapMinutes * 60000
  );
}

/** Tudo o que impede a confirmação de uma peça. */
export function confirmIssues(
  item: ScheduleRow,
  others: ScheduleRow[],
  nowMs: number
): string[] {
  const issues: string[] = [];
  if (!PLATFORM_TYPES[item.platform]?.includes(item.publication_type)) issues.push(`${PLATFORM_LABELS[item.platform] || item.platform} não aceita "${item.publication_type}".`);
  if (!item.title?.trim()) issues.push('Falta o título.');
  if (!item.body_text?.trim()) issues.push('Falta o texto.');
  const media = mediaRequirementIssue(item.platform, item.publication_type, item.media_url, item.media_kind);
  if (media) issues.push(media);
  if (!isValidTimeZone(item.timezone_name)) issues.push(`Fuso horário inválido (${item.timezone_name}).`);
  if (!item.scheduled_at) issues.push('Falta a data e a hora.');
  else if (item.schedule_status === 'unscheduled' || item.schedule_status === 'scheduled') {
    const t = new Date(item.scheduled_at).getTime();
    if (t < nowMs + MIN_LEAD_MINUTES * 60000) issues.push(`A data/hora já passou ou está a menos de ${MIN_LEAD_MINUTES} minutos.`);
    if (t > nowMs + MAX_DAYS_AHEAD * 86400000) issues.push('A data está a mais de um ano de distância.');
  }
  if (item.approval_status === 'rejected') issues.push('Peça rejeitada: edite-a e volte a submeter, ou cancele-a.');
  else if (item.approval_status !== 'approved') issues.push('Falta a aprovação humana desta peça.');
  const clash = conflictsFor(item, others.filter((o) => o.schedule_status !== 'cancelled' && (ACTIVE_SCHEDULE.includes(o.schedule_status) || o.campaign_mission_id === item.campaign_mission_id)));
  if (clash.length) {
    issues.push(
      `Conflito no ${PLATFORM_LABELS[item.platform]}: menos de ${MIN_GAP_MINUTES} min de "${clash[0].title}"${clash.length > 1 ? ` e mais ${clash.length - 1}` : ''}.`
    );
  }
  return issues;
}

/** Estado legível de uma peça (combina aprovação e agendamento). */
export function displayState(item: Pick<ScheduleRow, 'approval_status' | 'schedule_status'>): string {
  switch (item.schedule_status) {
    case 'cancelled':
      return 'cancelled';
    case 'published':
      return 'published';
    case 'failed':
      return 'failed';
    case 'publishing':
      return 'publishing';
    case 'ready_to_publish':
      return 'ready_to_publish';
    case 'scheduled':
      return 'scheduled';
    default:
      return item.approval_status === 'approved' ? 'approved' : item.approval_status === 'rejected' ? 'rejected' : item.approval_status === 'draft' ? 'draft' : 'pending_approval';
  }
}

// ---------------------------------------------------------------------------
// Sugestão de horários (marketing_seo + commercial_analyst)
// ---------------------------------------------------------------------------

export interface SuggestionContext {
  market: 'PT' | 'BR';
  campaign_kind: 'lead' | 'product';
  sector: string | null; // rótulo em português (ex.: "barbearia")
  city: string | null;
  objective: 'leads' | 'sales' | 'traffic' | 'awareness';
  history: { published_same_platform: number; with_metrics: number };
}

export interface Suggestion {
  local_date: string;
  local_time: string;
  timezone_name: string;
  scheduled_at: string;
  basis: 'heuristic' | 'history';
  label: string;
  rationale: Array<{ agent_key: 'marketing_seo' | 'commercial_analyst'; text: string }>;
  generated_at: string;
}

type Window = { days: number[]; times: string[] }; // days: 0=domingo … 6=sábado

function sectorGroup(sector: string | null): 'food' | 'beauty' | 'fitness' | 'retail' | 'professional' | 'other' {
  const s = (sector || '').toLowerCase();
  if (/restaurante|café|cafeteria|pizzaria|padaria|pastelaria|snack|lanchonete|bar\b|churrasc|gelataria|sorveteria|talho|açougue/.test(s)) return 'food';
  if (/barbearia|cabeleireiro|estética|beleza|unhas|esmalteria|tatuagem/.test(s)) return 'beauty';
  if (/ginásio|academia|fitness/.test(s)) return 'fitness';
  if (/mercearia|mercadinho|loja|florista|floricultura|ótica|lavandaria|lavanderia|pet/.test(s)) return 'retail';
  if (/clínica|consultório|dent|fisioterapia|advoga|contabil|imobili/.test(s)) return 'professional';
  return 'other';
}

/** Janelas heurísticas. Devolve a janela e as explicações dos dois especialistas. */
export function heuristicWindow(platform: Platform, type: PublicationType, ctx: SuggestionContext): { window: Window; seo: string; commercial: string } {
  const group = sectorGroup(ctx.sector);
  const sectorTxt = ctx.sector && ctx.sector !== 'negócio local' ? ctx.sector : 'pequenos negócios';
  let seo: string;
  let window: Window;
  if (type === 'ad') {
    window = { days: [1, 2, 3], times: ['09:00', '10:30', '14:00'] };
    seo = 'Anúncios ficam ativos de forma contínua: arrancar entre segunda e quarta dá dias úteis completos para a fase de aprendizagem da plataforma antes do fim de semana.';
  } else if (platform === 'linkedin') {
    window = { days: [2, 3, 4], times: ['08:30', '12:15'] };
    seo = 'LinkedIn é uma rede profissional: dias úteis, início da manhã ou hora de almoço.';
  } else if (type === 'story') {
    window = { days: [1, 2, 3, 4, 5], times: ['08:30', '12:30'] };
    seo = 'Stories são vistas em pausas curtas: início da manhã e hora de almoço.';
  } else if (type === 'reel' || platform === 'tiktok') {
    window = { days: [2, 4, 5], times: ['19:00', '20:30'] };
    seo = 'Vídeo curto tende a ter mais consumo ao fim do dia, depois do trabalho.';
  } else if (platform === 'facebook') {
    window = { days: [2, 3, 4], times: ['10:00', '13:00'] };
    seo = 'Facebook: meio da manhã e hora de almoço em dias úteis.';
  } else {
    window = { days: [2, 3, 4], times: ['12:00', '19:30'] };
    seo = 'Instagram (feed): hora de almoço e início da noite em dias úteis.';
  }

  let commercial: string;
  if (ctx.campaign_kind === 'lead' && type !== 'ad') {
    // Público = donos de negócios: evitar as horas de maior movimento do próprio negócio.
    if (group === 'food') {
      window = { days: [1, 2, 3, 4], times: ['15:30', '10:00'] };
      commercial = `O público são donos de ${sectorTxt}: evitar as horas de almoço e jantar, quando estão a servir; o intervalo da tarde e o meio da manhã são mais calmos.`;
    } else if (group === 'beauty') {
      window = { days: [1, 2], times: ['10:00', '14:30'] };
      commercial = `Donos de ${sectorTxt} costumam ter agenda cheia de quinta a sábado: início da semana é mais provável de ser visto com atenção.`;
    } else if (group === 'fitness') {
      window = { days: [1, 2, 3, 4], times: ['10:30', '14:30'] };
      commercial = `Ginásios têm picos ao início da manhã e ao fim do dia: o meio do dia é mais calmo para os donos.`;
    } else if (group === 'retail') {
      window = { days: [1, 2, 3], times: ['08:30', '14:00'] };
      commercial = `Comércio local: antes da abertura ou no início da tarde, fora das horas de mais clientes.`;
    } else {
      window = { days: [2, 3, 4], times: ['09:30', '12:30'] };
      commercial = `Venda a empresas (${sectorTxt}): dias úteis, em horário de expediente.`;
    }
  } else if (ctx.objective === 'sales') {
    window = { days: [4, 5, 6], times: window.times };
    commercial = 'Objetivo vendas: quinta a sábado, mais perto do fim de semana e do dia de pagamento de muitos clientes.';
  } else if (ctx.objective === 'awareness') {
    window = { days: window.days, times: [...window.times].sort().reverse() };
    commercial = 'Objetivo notoriedade: dar prioridade ao horário de fim de dia, com mais tempo de consumo.';
  } else {
    commercial = ctx.objective === 'leads' ? 'Objetivo contactos: dias úteis, quando a pessoa pode responder logo.' : 'Objetivo tráfego: dias úteis.';
  }
  if (ctx.city) commercial += ` Horas no fuso de ${ctx.city}.`;
  return { window, seo, commercial };
}

/**
 * Sugere data/hora para cada peça, nos próximos 14 dias, sem conflitos com o que já está agendado
 * e espalhando as peças da mesma plataforma por dias diferentes.
 */
export function suggestSchedule(
  items: Array<Pick<ScheduleRow, 'id' | 'platform' | 'publication_type' | 'timezone_name'>>,
  existing: Array<Pick<ScheduleRow, 'id' | 'platform' | 'scheduled_at' | 'title' | 'schedule_status'>>,
  ctx: SuggestionContext,
  nowMs: number
): Record<string, Suggestion> {
  const out: Record<string, Suggestion> = {};
  const taken: Array<Pick<ScheduleRow, 'id' | 'platform' | 'scheduled_at' | 'title' | 'schedule_status'>> = existing.filter((e) => ACTIVE_SCHEDULE.includes(e.schedule_status));
  const usedDays = new Set<string>();
  const historyNote =
    ctx.history.with_metrics > 0
      ? ''
      : ctx.history.published_same_platform > 0
        ? ` Há ${ctx.history.published_same_platform} publicação(ões) anterior(es) nesta plataforma, mas sem métricas de desempenho registadas.`
        : ' Ainda não há histórico de desempenho desta conta.';
  for (const item of items) {
    const tz = isValidTimeZone(item.timezone_name) ? item.timezone_name : defaultTimeZone(ctx.market);
    const { window, seo, commercial } = heuristicWindow(item.platform, item.publication_type, ctx);
    let chosen: { date: string; time: string; iso: string } | null = null;
    const start = zonedParts(nowMs, tz);
    for (let dayOffset = 1; dayOffset <= 28 && !chosen; dayOffset++) {
      const probe = new Date(Date.UTC(start.year, start.month - 1, start.day + dayOffset, 12));
      const y = probe.getUTCFullYear();
      const m = String(probe.getUTCMonth() + 1).padStart(2, '0');
      const d = String(probe.getUTCDate()).padStart(2, '0');
      const date = `${y}-${m}-${d}`;
      if (!window.days.includes(probe.getUTCDay())) continue;
      if (usedDays.has(`${item.platform}|${date}`)) continue;
      for (const time of window.times) {
        let iso: string;
        try {
          iso = zonedLocalToUtc(date, time, tz).toISOString();
        } catch {
          continue;
        }
        if (new Date(iso).getTime() < nowMs + 2 * 3600000) continue;
        if (conflictsFor({ id: item.id, platform: item.platform, scheduled_at: iso }, taken).length) continue;
        chosen = { date, time, iso };
        break;
      }
    }
    if (!chosen) continue;
    usedDays.add(`${item.platform}|${chosen.date}`);
    taken.push({ id: item.id, platform: item.platform, scheduled_at: chosen.iso, title: 'sugestão', schedule_status: 'scheduled' });
    out[item.id] = {
      local_date: chosen.date,
      local_time: chosen.time,
      timezone_name: tz,
      scheduled_at: chosen.iso,
      basis: 'heuristic',
      label: `Recomendação heurística — sem dados reais de desempenho.${historyNote}`,
      rationale: [
        { agent_key: 'marketing_seo', text: seo },
        { agent_key: 'commercial_analyst', text: commercial },
      ],
      generated_at: new Date(nowMs).toISOString(),
    };
  }
  return out;
}

// ---------------------------------------------------------------------------
// Peças a partir dos criativos da campanha (creative_director)
// ---------------------------------------------------------------------------

export interface DraftPiece {
  piece_key: string;
  platform: Platform;
  publication_type: PublicationType;
  title: string;
  body_text: string;
  media_url: string | null;
  media_kind: 'image' | 'video' | null;
  responsible_agent: string;
}

export function piecesFromCreatives(creatives: Record<string, any>, channels: string[]): DraftPiece[] {
  const out: DraftPiece[] = [];
  const img = Array.isArray(creatives.images) && creatives.images[0] ? String(creatives.images[0]) : null;
  const imgKind = img ? (VIDEO_EXT.test(img) ? 'video' : 'image') : null;
  const post = String(creatives.social_post || '').trim();
  const firstLine = (s: string) => s.split('\n').find((l) => l.trim())?.trim().slice(0, 120) || 'Publicação';
  if (post && channels.includes('meta_instagram')) {
    out.push({ piece_key: 'cr-instagram-feed', platform: 'instagram', publication_type: 'feed', title: `Post Instagram — ${firstLine(post)}`, body_text: post, media_url: img, media_kind: imgKind, responsible_agent: 'marketing_seo' });
  }
  if (post && channels.includes('meta_facebook')) {
    out.push({ piece_key: 'cr-facebook-feed', platform: 'facebook', publication_type: 'feed', title: `Post Facebook — ${firstLine(post)}`, body_text: post, media_url: img, media_kind: imgKind, responsible_agent: 'marketing_seo' });
  }
  const metaChannel = channels.includes('meta_facebook') ? 'facebook' : channels.includes('meta_instagram') ? 'instagram' : null;
  if (metaChannel) {
    for (const v of (Array.isArray(creatives.ab_variants) ? creatives.ab_variants : []).slice(0, 2)) {
      out.push({
        piece_key: `cr-meta-ad-${String(v.variant || 'x').toLowerCase()}`,
        platform: metaChannel,
        publication_type: 'ad',
        title: `Anúncio Meta ${v.variant} — ${String(v.headline || '').slice(0, 100)}`,
        body_text: [v.primary_text, v.cta ? `CTA: ${v.cta}` : ''].filter(Boolean).join('\n'),
        media_url: img,
        media_kind: imgKind,
        responsible_agent: 'creative_director',
      });
    }
  }
  if (channels.includes('google_search') && creatives.google_ads) {
    const g = creatives.google_ads as { headlines?: string[]; descriptions?: string[] };
    out.push({
      piece_key: 'cr-google-ad',
      platform: 'google_ads',
      publication_type: 'ad',
      title: `Anúncio Google — ${(g.headlines || [])[0] || 'Pesquisa'}`,
      body_text: [`Títulos: ${(g.headlines || []).join(' | ')}`, `Descrições: ${(g.descriptions || []).join(' | ')}`].join('\n'),
      media_url: null,
      media_kind: null,
      responsible_agent: 'creative_director',
    });
  }
  return out;
}
