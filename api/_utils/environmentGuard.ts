/**
 * Proteção fail-closed entre ambientes (servidor / Vercel Functions, Node e Edge).
 *
 * - O ambiente vem de VERCEL_ENV (definido pela Vercel) ou de UMBULAB_DEPLOY_ENV.
 *   NODE_ENV é ignorado: Preview e testes também correm com NODE_ENV=production.
 * - Fora de produção, qualquer URL ou chave de um projeto Supabase de produção é BLOQUEADA
 *   com erro explícito (sem fallback para outra configuração).
 * - Fora de produção, integrações com efeitos reais (WhatsApp/Z-API, Resend, QStash, crons)
 *   ficam desligadas, salvo opt-in explícito UMBULAB_ALLOW_EXTERNAL_SIDE_EFFECTS=true.
 */

export const PRODUCTION_SUPABASE_REFS: readonly string[] = [
  'nelntzdujdydstvgbzsy', // projeto "umbulab" (produção atual)
  'qzjzlpilmptoojuguqas', // projeto antigo (fallback fixo removido do frontend)
];

/** ok=false traz sempre a mensagem de bloqueio em `error`. */
export type GuardCheckResult = { ok: boolean; error: string };

export type ServerDeployEnvironment = 'production' | 'preview' | 'development';

export class EnvironmentGuardError extends Error {
  readonly code = 'ENVIRONMENT_GUARD_BLOCKED';
  constructor(message: string) {
    super(message);
    this.name = 'EnvironmentGuardError';
  }
}

export function getServerDeployEnvironment(): ServerDeployEnvironment {
  const raw = process.env.VERCEL_ENV || process.env.UMBULAB_DEPLOY_ENV || '';
  return raw === 'production' || raw === 'preview' ? raw : 'development';
}

export function extractSupabaseProjectRef(url: string | undefined | null): string | null {
  if (!url) return null;
  try {
    const host = new URL(url).hostname.toLowerCase();
    const match = host.match(/^([a-z0-9]{20})\.supabase\.(co|in|net)$/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

function decodeJwtRef(key: string | undefined | null): string | null {
  if (!key || key.split('.').length !== 3) return null;
  try {
    const payload = key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = payload.padEnd(payload.length + ((4 - (payload.length % 4)) % 4), '=');
    const json = JSON.parse(atob(padded));
    return typeof json?.ref === 'string' ? json.ref : null;
  } catch {
    return null;
  }
}

export function checkSupabaseTarget(
  url: string | undefined | null,
  key?: string | undefined | null,
  env: ServerDeployEnvironment = getServerDeployEnvironment()
): GuardCheckResult {
  if (env === 'production') return { ok: true, error: '' };
  const refs = [extractSupabaseProjectRef(url), decodeJwtRef(key)];
  const hit = refs.find((ref) => ref && PRODUCTION_SUPABASE_REFS.includes(ref));
  if (hit) {
    return {
      ok: false,
      error:
        `ENVIRONMENT_GUARD_BLOCKED: ambiente "${env}" configurado com URL/credencial do Supabase de PRODUÇÃO (${hit}). ` +
        'Operação recusada. Configure SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY de um projeto de testes para este ambiente.',
    };
  }
  return { ok: true, error: '' };
}

/** Lança EnvironmentGuardError se a configuração Supabase efetiva não for permitida neste ambiente. */
export function assertSupabaseTarget(url: string | undefined | null, key?: string | undefined | null): void {
  const result = checkSupabaseTarget(url, key);
  if (!result.ok) throw new EnvironmentGuardError(result.error);
}

/** Verifica todas as variáveis Supabase do processo (URL e chaves) de uma vez. */
export function checkServerSupabaseEnvironment(): GuardCheckResult {
  const urls = [process.env.SUPABASE_URL, process.env.VITE_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_URL];
  const keys = [
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    process.env.VITE_SUPABASE_ANON_KEY,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  ];
  for (const url of urls) {
    const r = checkSupabaseTarget(url);
    if (!r.ok) return r;
  }
  for (const key of keys) {
    const r = checkSupabaseTarget(null, key);
    if (!r.ok) return r;
  }
  return { ok: true, error: '' };
}

export type SideEffectChannel = 'whatsapp_zapi' | 'email_resend' | 'qstash' | 'cron_rss';

/** Efeitos externos reais: sempre em produção; fora dela só com opt-in explícito. */
export function externalSideEffectsAllowed(channel: SideEffectChannel): boolean {
  if (getServerDeployEnvironment() === 'production') return true;
  const allowed = process.env.UMBULAB_ALLOW_EXTERNAL_SIDE_EFFECTS === 'true';
  if (!allowed) {
    console.warn(
      `[environment-guard] ${channel} desativado no ambiente "${getServerDeployEnvironment()}" (nenhum envio real efetuado).`
    );
  }
  return allowed;
}

/** Resposta JSON 503 padronizada para funções Edge (Request/Response). */
export function environmentBlockedResponse(error: string): Response {
  return new Response(JSON.stringify({ ok: false, success: false, code: 'ENVIRONMENT_GUARD_BLOCKED', error }), {
    status: 503,
    headers: { 'Content-Type': 'application/json' },
  });
}
