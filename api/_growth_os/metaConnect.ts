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
  // O contentor pode demorar alguns segundos a processar a imagem.
  for (let i = 0; i < 10; i++) {
    const st = await graph<{ status_code?: string }>(`/${container.id}`, { fields: 'status_code', access_token: page.access_token });
    if (!st.status_code || st.status_code === 'FINISHED') break;
    if (st.status_code === 'ERROR') throw new Error('Meta: a imagem não pôde ser processada (use um link https direto para um JPEG).');
    await new Promise((r) => setTimeout(r, 2000));
  }
  const pub = await graphPost<{ id: string }>(`/${igId}/media_publish`, { creation_id: container.id, access_token: page.access_token });
  let url: string | null = null;
  try {
    url = (await graph<{ permalink?: string }>(`/${pub.id}`, { fields: 'permalink', access_token: page.access_token })).permalink || null;
  } catch {
    url = null;
  }
  return { id: pub.id, url };
}
