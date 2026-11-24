/**
 * Proteção fail-closed entre ambientes (frontend).
 *
 * Regra: só um build de PRODUÇÃO pode ligar-se ao Supabase de produção.
 * Qualquer outro ambiente (Preview da Vercel, `npm run dev`, build local, testes) que aponte
 * para um projeto Supabase de produção é BLOQUEADO de forma explícita — sem fallback.
 *
 * O ambiente de deploy é decidido no momento do build (vite.config.ts → __UMBULAB_DEPLOY_ENV__),
 * nunca por NODE_ENV/MODE: um build de Preview também corre em modo "production" e lê
 * o `.env.production` versionado.
 */

/** Refs de projetos Supabase que contêm dados reais. São públicas (já vão no bundle do site). */
export const PRODUCTION_SUPABASE_REFS: readonly string[] = [
  'nelntzdujdydstvgbzsy', // projeto "umbulab" (produção atual)
  'qzjzlpilmptoojuguqas', // projeto antigo usado como fallback fixo no código até nov/2026
];

export type DeployEnvironment = 'production' | 'preview' | 'development' | 'local';

export class EnvironmentGuardError extends Error {
  readonly code = 'ENVIRONMENT_GUARD_BLOCKED';
  constructor(message: string) {
    super(message);
    this.name = 'EnvironmentGuardError';
  }
}

export function getDeployEnvironment(): DeployEnvironment {
  const raw = typeof __UMBULAB_DEPLOY_ENV__ === 'string' ? __UMBULAB_DEPLOY_ENV__ : 'local';
  return raw === 'production' || raw === 'preview' || raw === 'development' ? raw : 'local';
}

export function isProductionDeploy(): boolean {
  return getDeployEnvironment() === 'production';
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
    const json = JSON.parse(atob(payload.padEnd(payload.length + ((4 - (payload.length % 4)) % 4), '=')));
    return typeof json?.ref === 'string' ? json.ref : null;
  } catch {
    return null;
  }
}

/**
 * Valida a configuração Supabase efetiva. Lança EnvironmentGuardError em vez de devolver
 * uma configuração alternativa.
 */
export function assertSupabaseTargetAllowed(
  url: string | undefined | null,
  key: string | undefined | null,
  env: DeployEnvironment = getDeployEnvironment()
): { url: string; key: string } {
  if (!url || !key) {
    throw new EnvironmentGuardError(
      `Configuração Supabase em falta (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) no ambiente "${env}". ` +
        'A aplicação não usa ligações de reserva.'
    );
  }
  if (env === 'production') return { url, key };

  const urlRef = extractSupabaseProjectRef(url);
  const keyRef = decodeJwtRef(key);
  const hit = [urlRef, keyRef].find((ref) => ref && PRODUCTION_SUPABASE_REFS.includes(ref));
  if (hit) {
    throw new EnvironmentGuardError(
      `Ambiente "${env}" bloqueado: está configurado para o Supabase de PRODUÇÃO (${hit}). ` +
        'Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY de um projeto de testes ' +
        '(ex.: Supabase local http://127.0.0.1:54321) nas variáveis deste ambiente.'
    );
  }
  return { url, key };
}

/** Envio de e-mails/mensagens a partir do browser só em produção. */
export function externalSideEffectsAllowedInBrowser(): boolean {
  return isProductionDeploy();
}
