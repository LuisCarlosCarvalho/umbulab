/**
 * Ligação oficial à Meta (Facebook + Instagram) por OAuth.
 *
 * - O admin carrega em "Ligar Instagram/Facebook", faz login na janela da Meta e autoriza.
 *   Nunca pedimos utilizador/senha: só recebemos um "code" que trocamos por tokens no servidor.
 * - Os tokens (utilizador de longa duração + tokens das Páginas) ficam cifrados em
 *   ai_integration_secrets (provider_key 'meta_ads'); o browser só vê nomes de páginas/contas.
 * - Publicar ou criar campanhas continua a exigir a aprovação do admin (fluxo de aprovação existente).
 *
 * Configuração (variáveis de ambiente do servidor): META_APP_ID, META_APP_SECRET,
 * opcional META_REDIRECT_URI (por defeito: <origem>/api/meta-callback).
 */
import crypto from 'node:crypto';

const GRAPH = 'https://graph.facebook.com/v20.0';

export const META_SCOPES = [
  'pages_show_list',
  'pages_read_engagement',
  'pages_manage_posts',
  'instagram_basic',
  'instagram_content_publish',
  'business_management',
  'ads_read',
  'ads_management',
];

export function metaAppConfigured(): boolean {
  return Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET);
}

function stateKey(): Buffer {
  const raw = process.env.GROWTH_OS_MASTER_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!raw) throw new Error('Chave do servidor em falta para assinar o pedido de ligação.');
  return crypto.createHash('sha256').update(`meta-oauth-state:${raw}`).digest();
}

/** "state" assinado (HMAC) com o utilizador e validade de 10 minutos: protege contra CSRF no regresso da Meta. */
export function signOAuthState(userId: string, returnTo: string): string {
  const payload = Buffer.from(JSON.stringify({ u: userId, r: returnTo, e: Date.now() + 10 * 60 * 1000, n: crypto.randomBytes(8).toString('hex') })).toString('base64url');
  const sig = crypto.createHmac('sha256', stateKey()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyOAuthState(state: string): { userId: string; returnTo: string } {
  const [payload, sig] = String(state || '').split('.');
  if (!payload || !sig) throw new Error('Pedido de ligação inválido.');
  const expected = crypto.createHmac('sha256', stateKey()).update(payload).digest('base64url');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) throw new Error('Assinatura do pedido de ligação inválida.');
  const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { u: string; r: string; e: number };
  if (Date.now() > data.e) throw new Error('O pedido de ligação expirou. Tente de novo.');
  return { userId: data.u, returnTo: data.r };
}

export function buildMetaAuthUrl(state: string, redirectUri: string): string {
  const u = new URL('https://www.facebook.com/v20.0/dialog/oauth');
  u.searchParams.set('client_id', String(process.env.META_APP_ID));
  u.searchParams.set('redirect_uri', redirectUri);
  u.searchParams.set('state', state);
  u.searchParams.set('response_type', 'code');
  // Apps novas usam "Login do Facebook para empresas": as permissões vêm da configuração (config_id),
  // não do parâmetro scope. Sem META_CONFIG_ID, mantém o pedido clássico por scope.
  if (process.env.META_CONFIG_ID) {
    u.searchParams.set('config_id', String(process.env.META_CONFIG_ID));
    u.searchParams.set('override_default_response_type', 'true');
  } else {
    u.searchParams.set('scope', META_SCOPES.join(','));
  }
  return u.toString();
}

async function graph<T>(path: string, params: Record<string, string>): Promise<T> {
  const u = new URL(GRAPH + path);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const r = await fetch(u, { signal: AbortSignal.timeout(15000) });
  const j = (await r.json()) as T & { error?: { message?: string } };
  if (!r.ok || j.error) throw new Error(`Meta: ${j.error?.message || `HTTP ${r.status}`}`);
  return j;
}

export interface MetaConnection {
  connected_at: string;
  user_token: string;
  user_token_expires_at: string | null;
  pages: Array<{ id: string; name: string; access_token: string; instagram: { id: string; username: string | null } | null }>;
  ad_accounts: Array<{ id: string; name: string; currency: string | null }>;
}

/** Troca o "code" por tokens, obtém o token de longa duração, as Páginas, as contas Instagram e as contas de anúncios. */
export async function completeMetaOAuth(code: string, redirectUri: string): Promise<MetaConnection> {
  const appId = String(process.env.META_APP_ID);
  const secret = String(process.env.META_APP_SECRET);
  const short = await graph<{ access_token: string; expires_in?: number }>('/oauth/access_token', { client_id: appId, client_secret: secret, redirect_uri: redirectUri, code });
  // Configurações com "token de usuário do sistema" já devolvem um token que não expira e não aceitam a troca
  // por token de longa duração: nesse caso mantém-se o token recebido.
  let long: { access_token: string; expires_in?: number } = short;
  try {
    long = await graph<{ access_token: string; expires_in?: number }>('/oauth/access_token', {
      grant_type: 'fb_exchange_token',
      client_id: appId,
      client_secret: secret,
      fb_exchange_token: short.access_token,
    });
  } catch {
    long = short;
  }
  const pages = await graph<{ data: Array<{ id: string; name: string; access_token: string; instagram_business_account?: { id: string; username?: string } }> }>('/me/accounts', {
    fields: 'id,name,access_token,instagram_business_account{id,username}',
    access_token: long.access_token,
  });
  let adAccounts: MetaConnection['ad_accounts'] = [];
  try {
    const ads = await graph<{ data: Array<{ id: string; name: string; currency?: string }> }>('/me/adaccounts', { fields: 'id,name,currency', access_token: long.access_token });
    adAccounts = ads.data.map((a) => ({ id: a.id, name: a.name, currency: a.currency || null }));
  } catch {
    adAccounts = []; // sem permissão de anúncios: a ligação de publicação orgânica continua válida
  }
  return {
    connected_at: new Date().toISOString(),
    user_token: long.access_token,
    user_token_expires_at: long.expires_in ? new Date(Date.now() + long.expires_in * 1000).toISOString() : null,
    pages: pages.data.map((p) => ({
      id: p.id,
      name: p.name,
      access_token: p.access_token,
      instagram: p.instagram_business_account ? { id: p.instagram_business_account.id, username: p.instagram_business_account.username || null } : null,
    })),
    ad_accounts: adAccounts,
  };
}

/** Resumo sem tokens, para mostrar no painel. */
export function publicMetaSummary(c: MetaConnection) {
  return {
    connected_at: c.connected_at,
    expires_at: c.user_token_expires_at,
    pages: c.pages.map((p) => ({ id: p.id, name: p.name, instagram: p.instagram })),
    ad_accounts: c.ad_accounts,
  };
}

/* ------------------------------------------------------------------------- */
/* Publicação (só chamada depois de aprovação e clique explícito do admin)    */
/* ------------------------------------------------------------------------- */

async function graphPost<T>(path: string, params: Record<string, string>): Promise<T> {
  const body = new URLSearchParams(params);
  const r = await fetch(GRAPH + path, { method: 'POST', body, signal: AbortSignal.timeout(30000) });
  const j = (await r.json()) as T & { error?: { message?: string } };
  if (!r.ok || j.error) throw new Error(`Meta: ${j.error?.message || `HTTP ${r.status}`}`);
  return j;
}

export async function publishToFacebookPage(conn: MetaConnection, pageId: string, message: string, imageUrl?: string | null): Promise<{ id: string; url: string }> {
  const page = conn.pages.find((p) => p.id === pageId) || conn.pages[0];
  if (!page) throw new Error('Nenhuma Página do Facebook ligada.');
  // Com arte escolhida publica como foto (legenda = texto); sem arte, só texto no feed.
  const r = imageUrl
    ? await graphPost<{ id: string; post_id?: string }>(`/${page.id}/photos`, { url: imageUrl, caption: message, access_token: page.access_token })
    : await graphPost<{ id: string; post_id?: string }>(`/${page.id}/feed`, { message, access_token: page.access_token });
  const postId = r.post_id || r.id;
  return { id: postId, url: `https://www.facebook.com/${postId}` };
}

/** Instagram exige imagem pública (https, JPEG) por post: cria o contentor e publica-o. */
export async function publishToInstagram(conn: MetaConnection, imageUrl: string, caption: string): Promise<{ id: string; url: string | null }> {
  const page = conn.pages.find((p) => p.instagram);
  if (!page?.instagram) throw new Error('Nenhuma conta de Instagram profissional ligada a uma Página.');
  const igId = page.instagram.id;
  const container = await graphPost<{ id: string }>(`/${igId}/media`, { image_url: imageUrl, caption, access_token: page.access_token });
  await waitIgContainer(container.id, page.access_token);
  return publishIgContainer(igId, container.id, page.access_token);
}

/** O contentor pode demorar alguns segundos a processar a imagem. */
async function waitIgContainer(id: string, token: string) {
  for (let i = 0; i < 10; i++) {
    const st = await graph<{ status_code?: string }>(`/${id}`, { fields: 'status_code', access_token: token });
    if (!st.status_code || st.status_code === 'FINISHED') return;
    if (st.status_code === 'ERROR') throw new Error('Meta: a imagem não pôde ser processada (use um link https direto para um JPEG).');
    await new Promise((r) => setTimeout(r, 2000));
  }
}

async function publishIgContainer(igId: string, containerId: string, token: string): Promise<{ id: string; url: string | null }> {
  const pub = await graphPost<{ id: string }>(`/${igId}/media_publish`, { creation_id: containerId, access_token: token });
  let url: string | null = null;
  try {
    url = (await graph<{ permalink?: string }>(`/${pub.id}`, { fields: 'permalink', access_token: token })).permalink || null;
  } catch {
    url = null;
  }
  return { id: pub.id, url };
}

/** Carrossel no Instagram: um contentor por imagem (2 a 10, JPEG https), depois o contentor do carrossel com a legenda. */
export async function publishCarouselToInstagram(conn: MetaConnection, imageUrls: string[], caption: string): Promise<{ id: string; url: string | null }> {
  const page = conn.pages.find((p) => p.instagram);
  if (!page?.instagram) throw new Error('Nenhuma conta de Instagram profissional ligada a uma Página.');
  if (imageUrls.length < 2 || imageUrls.length > 10) throw new Error('Um carrossel do Instagram tem de 2 a 10 imagens.');
  const igId = page.instagram.id;
  const children = await Promise.all(
    imageUrls.map((u) => graphPost<{ id: string }>(`/${igId}/media`, { image_url: u, is_carousel_item: 'true', access_token: page.access_token })),
  );
  for (const c of children) await waitIgContainer(c.id, page.access_token);
  const container = await graphPost<{ id: string }>(`/${igId}/media`, { media_type: 'CAROUSEL', children: children.map((c) => c.id).join(','), caption, access_token: page.access_token });
  await waitIgContainer(container.id, page.access_token);
  return publishIgContainer(igId, container.id, page.access_token);
}

/** Várias fotos num só post da Página: envia cada foto sem a publicar e junta-as ao post com o texto. */
export async function publishAlbumToFacebookPage(conn: MetaConnection, pageId: string, message: string, imageUrls: string[]): Promise<{ id: string; url: string }> {
  const page = conn.pages.find((p) => p.id === pageId) || conn.pages[0];
  if (!page) throw new Error('Nenhuma Página do Facebook ligada.');
  const photos = await Promise.all(imageUrls.map((u) => graphPost<{ id: string }>(`/${page.id}/photos`, { url: u, published: 'false', access_token: page.access_token })));
  const params: Record<string, string> = { message, access_token: page.access_token };
  photos.forEach((p, i) => {
    params[`attached_media[${i}]`] = JSON.stringify({ media_fbid: p.id });
  });
  const r = await graphPost<{ id: string }>(`/${page.id}/feed`, params);
  return { id: r.id, url: `https://www.facebook.com/${r.id}` };
}

/* ------------------------------------------------------------------------- */
/* Central de redes sociais: leitura de contas, publicações e anúncios        */
/* (só leitura: não publica, não cria nem altera campanhas, não gasta dinheiro) */
/* ------------------------------------------------------------------------- */

export interface SocialHubAccount {
  network: 'facebook' | 'instagram';
  id: string;
  name: string;
  username: string | null;
  picture_url: string | null;
  profile_url: string | null;
  followers: number | null;
  posts_count: number | null;
  error: string | null;
}

export interface SocialHubPost {
  network: 'facebook' | 'instagram';
  account_id: string;
  id: string;
  caption: string;
  image_url: string | null;
  permalink: string | null;
  posted_at: string | null;
  likes: number | null;
  comments: number | null;
}

export interface AdMetrics {
  spend: number;
  impressions: number;
  reach: number;
  clicks: number;
  ctr: number | null;
  cpc: number | null;
}

export interface SocialHubAdAccount {
  id: string;
  name: string;
  currency: string | null;
  status: string;
  last_7d: AdMetrics | null;
  last_30d: AdMetrics | null;
  campaigns: Array<{
    id: string;
    name: string;
    status: string;
    objective: string | null;
    daily_budget: number | null;
    lifetime_budget: number | null;
    spend_7d: number | null;
    clicks_7d: number | null;
  }>;
  error: string | null;
}

const AD_ACCOUNT_STATUS: Record<number, string> = { 1: 'ativa', 2: 'desativada', 3: 'pagamento pendente', 7: 'em revisão de risco', 8: 'pendente de liquidação', 9: 'em período de carência', 100: 'encerramento pendente', 101: 'encerrada' };
const CAMPAIGN_STATUS: Record<string, string> = { ACTIVE: 'ativa', PAUSED: 'pausada', DELETED: 'eliminada', ARCHIVED: 'arquivada', IN_PROCESS: 'em processamento', WITH_ISSUES: 'com problemas', CAMPAIGN_PAUSED: 'pausada', ADSET_PAUSED: 'conjunto pausado', PENDING_REVIEW: 'em revisão', DISAPPROVED: 'reprovada' };

const num = (v: unknown): number | null => {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const errText = (e: unknown) => String((e as Error)?.message || e).replace(/access_token=[^&\s]+/g, 'access_token=***').slice(0, 200);

function toMetrics(row: Record<string, unknown> | undefined): AdMetrics | null {
  if (!row) return { spend: 0, impressions: 0, reach: 0, clicks: 0, ctr: null, cpc: null };
  return {
    spend: num(row.spend) ?? 0,
    impressions: num(row.impressions) ?? 0,
    reach: num(row.reach) ?? 0,
    clicks: num(row.clicks) ?? 0,
    ctr: num(row.ctr),
    cpc: num(row.cpc),
  };
}

/** Lê o estado de cada conta ligada. Uma conta com erro não impede as outras de aparecerem. */
export async function fetchSocialHubOverview(conn: MetaConnection): Promise<{ accounts: SocialHubAccount[]; posts: SocialHubPost[]; ad_accounts: SocialHubAdAccount[] }> {
  const accounts: SocialHubAccount[] = [];
  const posts: SocialHubPost[] = [];

  await Promise.all(
    conn.pages.map(async (p) => {
      try {
        const pg = await graph<{ name?: string; fan_count?: number; followers_count?: number; link?: string; picture?: { data?: { url?: string } } }>(`/${p.id}`, {
          fields: 'name,fan_count,followers_count,link,picture{url}',
          access_token: p.access_token,
        });
        accounts.push({ network: 'facebook', id: p.id, name: pg.name || p.name, username: null, picture_url: pg.picture?.data?.url || null, profile_url: pg.link || `https://www.facebook.com/${p.id}`, followers: num(pg.followers_count ?? pg.fan_count), posts_count: null, error: null });
        try {
          const feed = await graph<{ data: Array<{ id: string; message?: string; full_picture?: string; permalink_url?: string; created_time?: string; reactions?: { summary?: { total_count?: number } }; comments?: { summary?: { total_count?: number } } }> }>(`/${p.id}/posts`, {
            fields: 'id,message,full_picture,permalink_url,created_time,reactions.summary(true).limit(0),comments.summary(true).limit(0)',
            limit: '6',
            access_token: p.access_token,
          });
          for (const x of feed.data || []) {
            posts.push({ network: 'facebook', account_id: p.id, id: x.id, caption: String(x.message || '').slice(0, 300), image_url: x.full_picture || null, permalink: x.permalink_url || null, posted_at: x.created_time || null, likes: num(x.reactions?.summary?.total_count), comments: num(x.comments?.summary?.total_count) });
          }
        } catch {
          /* sem permissão de leitura do feed: a conta continua visível */
        }
      } catch (e) {
        accounts.push({ network: 'facebook', id: p.id, name: p.name, username: null, picture_url: null, profile_url: `https://www.facebook.com/${p.id}`, followers: null, posts_count: null, error: errText(e) });
      }

      if (!p.instagram) return;
      const ig = p.instagram;
      try {
        const acc = await graph<{ username?: string; name?: string; followers_count?: number; media_count?: number; profile_picture_url?: string }>(`/${ig.id}`, {
          fields: 'username,name,followers_count,media_count,profile_picture_url',
          access_token: p.access_token,
        });
        const username = acc.username || ig.username;
        accounts.push({ network: 'instagram', id: ig.id, name: acc.name || username || 'Instagram', username: username || null, picture_url: acc.profile_picture_url || null, profile_url: username ? `https://www.instagram.com/${username}/` : null, followers: num(acc.followers_count), posts_count: num(acc.media_count), error: null });
        try {
          const media = await graph<{ data: Array<{ id: string; caption?: string; media_type?: string; media_url?: string; thumbnail_url?: string; permalink?: string; timestamp?: string; like_count?: number; comments_count?: number }> }>(`/${ig.id}/media`, {
            fields: 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count',
            limit: '6',
            access_token: p.access_token,
          });
          for (const m of media.data || []) {
            posts.push({ network: 'instagram', account_id: ig.id, id: m.id, caption: String(m.caption || '').slice(0, 300), image_url: m.media_type === 'VIDEO' ? m.thumbnail_url || null : m.media_url || null, permalink: m.permalink || null, posted_at: m.timestamp || null, likes: num(m.like_count), comments: num(m.comments_count) });
          }
        } catch {
          /* sem leitura de publicações */
        }
      } catch (e) {
        accounts.push({ network: 'instagram', id: ig.id, name: ig.username || 'Instagram', username: ig.username, picture_url: null, profile_url: ig.username ? `https://www.instagram.com/${ig.username}/` : null, followers: null, posts_count: null, error: errText(e) });
      }
    })
  );

  const ad_accounts: SocialHubAdAccount[] = await Promise.all(
    conn.ad_accounts.map(async (a) => {
      const base: SocialHubAdAccount = { id: a.id, name: a.name, currency: a.currency, status: 'desconhecido', last_7d: null, last_30d: null, campaigns: [], error: null };
      try {
        const info = await graph<{ name?: string; currency?: string; account_status?: number }>(`/${a.id}`, { fields: 'name,currency,account_status', access_token: conn.user_token });
        base.name = info.name || a.name;
        base.currency = info.currency || a.currency;
        base.status = AD_ACCOUNT_STATUS[Number(info.account_status)] || 'desconhecido';
        const [i7, i30] = await Promise.all(
          ['last_7d', 'last_30d'].map((preset) =>
            graph<{ data: Array<Record<string, unknown>> }>(`/${a.id}/insights`, { fields: 'spend,impressions,reach,clicks,ctr,cpc', date_preset: preset, access_token: conn.user_token })
          )
        );
        base.last_7d = toMetrics(i7.data?.[0]);
        base.last_30d = toMetrics(i30.data?.[0]);
        const camps = await graph<{ data: Array<{ id: string; name: string; effective_status?: string; status?: string; objective?: string; daily_budget?: string; lifetime_budget?: string; insights?: { data?: Array<Record<string, unknown>> } }> }>(`/${a.id}/campaigns`, {
          fields: 'id,name,status,effective_status,objective,daily_budget,lifetime_budget,insights.date_preset(last_7d){spend,clicks}',
          limit: '25',
          access_token: conn.user_token,
        });
        base.campaigns = (camps.data || []).map((c) => ({
          id: c.id,
          name: c.name,
          status: CAMPAIGN_STATUS[String(c.effective_status || c.status)] || String(c.effective_status || c.status || '').toLowerCase(),
          objective: c.objective || null,
          // A Meta devolve os orçamentos em cêntimos da moeda da conta.
          daily_budget: c.daily_budget != null ? Number(c.daily_budget) / 100 : null,
          lifetime_budget: c.lifetime_budget != null ? Number(c.lifetime_budget) / 100 : null,
          spend_7d: num(c.insights?.data?.[0]?.spend) ?? 0,
          clicks_7d: num(c.insights?.data?.[0]?.clicks) ?? 0,
        }));
      } catch (e) {
        base.error = errText(e);
      }
      return base;
    })
  );

  posts.sort((x, y) => String(y.posted_at || '').localeCompare(String(x.posted_at || '')));
  return { accounts, posts: posts.slice(0, 12), ad_accounts };
}
