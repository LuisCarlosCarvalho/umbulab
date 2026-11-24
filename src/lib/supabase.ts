import { createClient } from '@supabase/supabase-js';
import { assertSupabaseTargetAllowed, EnvironmentGuardError, getDeployEnvironment } from './environmentGuard';

// Fail-closed: sem ligação de reserva fixa no código e sem Supabase de produção fora de produção.
function resolveSupabaseConfig(): { url: string; key: string } {
  try {
    return assertSupabaseTargetAllowed(
      import.meta.env.VITE_SUPABASE_URL,
      import.meta.env.VITE_SUPABASE_ANON_KEY
    );
  } catch (err) {
    const message = err instanceof EnvironmentGuardError ? err.message : String(err);
    console.error(`[UmbuLab] ${message}`);
    if (typeof document !== 'undefined') {
      document.body.innerHTML = '';
      const box = document.createElement('div');
      box.setAttribute('role', 'alert');
      box.style.cssText =
        'max-width:640px;margin:15vh auto;padding:24px;font-family:system-ui,sans-serif;border:2px solid #b91c1c;border-radius:12px;background:#fef2f2;color:#7f1d1d';
      box.innerHTML = '<h1 style="margin:0 0 8px;font-size:20px">Ambiente bloqueado por segurança</h1>';
      const p = document.createElement('p');
      p.textContent = message;
      const env = document.createElement('p');
      env.style.cssText = 'font-size:12px;opacity:.8';
      env.textContent = `Ambiente de deploy: ${getDeployEnvironment()}`;
      box.append(p, env);
      document.body.appendChild(box);
    }
    throw err;
  }
}

const { url: supabaseUrl, key: supabaseAnonKey } = resolveSupabaseConfig();

const fetchWithRetry = async (url: RequestInfo | URL, options?: RequestInit): Promise<Response> => {
  const MAX_RETRIES = 1; // Unico retry para evitar loops infinitos
  const TIMEOUT_MS = 5000; // 5 segundos de limite absoluto

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);
    
    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      
      if (!response.ok && response.status >= 500 && attempt < MAX_RETRIES) {
        console.warn(`[Supabase Fetch] Falha na tentativa ${attempt + 1}. Status API: ${response.status}. Retentativa rápida...`);
        await new Promise(res => setTimeout(res, 500 * (attempt + 1))); 
        continue;
      }
      return response;
    } catch (error: any) {
      clearTimeout(timeoutId);
      if (attempt < MAX_RETRIES) {
        console.warn(`[Supabase Fetch] Falha na tentativa ${attempt + 1}. Erro de Rede: ${error?.message || 'Timeout'}. Tentando novamente...`);
        await new Promise(res => setTimeout(res, 500 * (attempt + 1)));
        continue;
      }
      console.error(`[Supabase Fetch] Falha definitiva.`);
      throw error;
    }
  }
  throw new Error('Timeout de conexão excedido');
};

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  },
  global: {
    fetch: fetchWithRetry // Injeta nossa armadura de conexão
  }
});

export * from '../types';
