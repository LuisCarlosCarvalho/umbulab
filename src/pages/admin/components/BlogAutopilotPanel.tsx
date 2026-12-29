import { useCallback, useEffect, useState } from 'react';
import { Archive, Loader2, Newspaper, Power, Sparkles } from 'lucide-react';
import type { BlogPost } from '../../../types';
import { supabase } from '../../../lib/supabase';
import { isImportedPost } from '../../../lib/blogTopics';
import { HelpTip } from '../../../components/ui/HelpTip';
import { showToast } from '../../../components/ui/Toast';
import { callGrowthOsApi } from '../growth-os/services/growthOsRuntime';

interface AutopilotRun {
  at: string;
  status: 'published' | 'draft' | 'failed';
  title: string | null;
  slug: string | null;
  sources: string[];
  cost_cents: number;
  currency: string;
  note: string | null;
}

interface Autopilot {
  enabled: boolean;
  interval_days: number;
  mode: 'publish' | 'review';
  last_success_at: string | null;
  last_error: string | null;
  next_run_at: string | null;
  running: boolean;
  sources: string[];
  cap_cents: number;
  history: AutopilotRun[];
}

const STATUS: Record<AutopilotRun['status'], { label: string; className: string }> = {
  published: { label: 'Publicado', className: 'bg-green-100 text-green-800' },
  draft: { label: 'Rascunho', className: 'bg-amber-100 text-amber-800' },
  failed: { label: 'Não gerado', className: 'bg-gray-200 text-gray-700' },
};
const money = (cents: number, currency: string) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency });
const when = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Blog automático: um artigo original sobre IA e tecnologia a cada N dias, com as fontes. */
export function BlogAutopilotPanel({ posts, onChanged }: { posts: BlogPost[]; onChanged: () => void }) {
  const [data, setData] = useState<Autopilot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'save' | 'run' | 'archive' | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await callGrowthOsApi<{ autopilot: Autopilot }>('blog_status');
      setData(r.autopilot);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const save = async (patch: Partial<Pick<Autopilot, 'enabled' | 'interval_days' | 'mode'>>, message: string) => {
    setBusy('save');
    try {
      const r = await callGrowthOsApi<{ autopilot: Autopilot }>('blog_save', { method: 'POST', body: patch });
      setData(r.autopilot);
      showToast(message, 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const runNow = async () => {
    setBusy('run');
    try {
      const r = await callGrowthOsApi<{ run: AutopilotRun; autopilot: Autopilot }>('blog_run_now', { method: 'POST', body: {} });
      setData(r.autopilot);
      showToast(r.run.status === 'published' ? 'Artigo publicado!' : 'Artigo criado como rascunho. Reveja antes de publicar.', 'success');
      onChanged();
    } catch (err) {
      showToast((err as Error).message, 'error');
      load();
    } finally {
      setBusy(null);
    }
  };

  const imported = posts.filter((p) => p.status === 'published' && isImportedPost(p));
  const archiveImported = async () => {
    if (!confirm(`Tirar do ar ${imported.length} artigos copiados de outros sites? Eles passam a rascunho e podem ser publicados de novo.`)) return;
    setBusy('archive');
    try {
      const { data: rows, error: e } = await supabase
        .from('blog_posts')
        .update({ status: 'draft', updated_at: new Date().toISOString() })
        .in('id', imported.map((p) => p.id))
        .select('id');
      if (e) throw e;
      showToast(`${rows?.length || 0} artigos passaram a rascunho.`, 'success');
      onChanged();
    } catch (err) {
      showToast(`Não foi possível tirar os artigos do ar: ${(err as Error).message}`, 'error');
    } finally {
      setBusy(null);
    }
  };

  const field = 'w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-gray-900 disabled:opacity-60';

  return (
    <section className="bg-white rounded-2xl border border-gray-100 p-6 mb-8 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-green-50 flex items-center justify-center text-green-700 shrink-0">
            <Newspaper size={20} />
          </div>
          <div>
            <h3 className="text-lg font-bold text-gray-900">Blog automático</h3>
            <p className="text-sm text-gray-500">Escolhe a melhor notícia de IA e tecnologia e escreve um artigo próprio, com as fontes.</p>
          </div>
        </div>
        {data && (
          <button
            type="button"
            onClick={() => save({ enabled: !data.enabled }, data.enabled ? 'Blog automático desligado.' : 'Blog automático ligado!')}
            disabled={busy !== null}
            aria-pressed={data.enabled}
            className={`px-5 py-3 rounded-xl font-bold flex items-center justify-center gap-2 border transition-colors disabled:opacity-60 ${
              data.enabled ? 'bg-green-50 text-green-800 border-green-200 hover:bg-green-100' : 'bg-gray-900 !text-white border-gray-900 hover:bg-gray-800'
            }`}
          >
            <Power size={18} /> {data.enabled ? 'Ligado (clique para desligar)' : 'Ligar blog automático'}
          </button>
        )}
      </div>

      {error && (
        <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-4">
          {error}{' '}
          <button type="button" onClick={load} className="font-bold underline">
            Tentar de novo
          </button>
        </p>
      )}
      {!data && !error && <Loader2 className="animate-spin text-gray-400" size={20} aria-label="A carregar" />}

      {data && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div>
              <label htmlFor="blog-interval" className="block text-sm font-semibold mb-2 text-gray-700">
                Frequência <HelpTip text="De quantos em quantos dias sai um artigo novo. O sistema verifica uma vez por dia, de manhã." />
              </label>
              <select id="blog-interval" value={data.interval_days} disabled={busy !== null} onChange={(e) => save({ interval_days: Number(e.target.value) }, 'Frequência guardada.')} className={field}>
                <option value={1}>Todos os dias</option>
                <option value={2}>A cada 2 dias</option>
                <option value={3}>A cada 3 dias</option>
                <option value={7}>Uma vez por semana</option>
              </select>
            </div>
            <div>
              <label htmlFor="blog-mode" className="block text-sm font-semibold mb-2 text-gray-700">
                Publicação <HelpTip text="Publicar sozinho: o artigo vai direto para o site se passar na revisão automática. Rever antes: fica em rascunho até você publicar." />
              </label>
              <select id="blog-mode" value={data.mode} disabled={busy !== null} onChange={(e) => save({ mode: e.target.value as Autopilot['mode'] }, 'Modo guardado.')} className={field}>
                <option value="publish">Publicar sozinho</option>
                <option value="review">Rever antes de publicar</option>
              </select>
            </div>
            <button
              type="button"
              onClick={runNow}
              disabled={busy !== null || data.running}
              className="px-5 py-3 bg-blue-600 !text-white rounded-xl font-bold hover:bg-blue-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {busy === 'run' || data.running ? <Loader2 className="animate-spin" size={18} /> : <Sparkles size={18} />}
              {busy === 'run' || data.running ? 'Preparando (até 1 minuto)' : 'Criar artigo agora'}
            </button>
          </div>

          <p className="mt-4 text-sm text-gray-600">
            {data.enabled && data.next_run_at ? `Próximo artigo previsto: ${new Date(data.next_run_at).toLocaleDateString('pt-BR')}. ` : 'Desligado: nada é criado sozinho. '}
            Cada artigo gasta no máximo {(data.cap_cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} do orçamento de IA.
          </p>
          <p className="mt-1 text-xs text-gray-500">Fontes: {data.sources.join(', ')}.</p>

          {imported.length > 0 && (
            <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-amber-50 border border-amber-200 p-4">
              <p className="text-sm text-amber-900">
                {imported.length} artigos no ar foram copiados de outros sites pelo importador antigo. Isso prejudica a posição do site no Google e pode violar direitos autorais.
              </p>
              <button
                type="button"
                onClick={archiveImported}
                disabled={busy !== null}
                className="shrink-0 px-4 py-2 rounded-lg border border-amber-300 bg-white text-amber-900 text-sm font-bold flex items-center justify-center gap-2 hover:bg-amber-100 disabled:opacity-60"
              >
                {busy === 'archive' ? <Loader2 className="animate-spin" size={16} /> : <Archive size={16} />} Passar a rascunho
              </button>
            </div>
          )}

          {data.history.length > 0 && (
            <div className="mt-6">
              <h4 className="text-sm font-bold text-gray-900 mb-2">Últimos artigos</h4>
              <ul className="divide-y divide-gray-100 border-t border-gray-100">
                {data.history.slice(0, 6).map((r) => (
                  <li key={r.at} className="py-3 flex flex-col sm:flex-row sm:items-start gap-x-4 gap-y-1 text-sm">
                    <span className="text-gray-500 shrink-0 w-28">{when(r.at)}</span>
                    <span className={`shrink-0 self-start px-2 py-0.5 rounded-full text-xs font-bold ${STATUS[r.status].className}`}>{STATUS[r.status].label}</span>
                    <span className="flex-1 min-w-0 text-gray-800">
                      {r.title && r.status === 'published' ? (
                        <a href={`/blog/${r.slug}`} target="_blank" rel="noopener noreferrer" className="font-semibold hover:underline">
                          {r.title}
                        </a>
                      ) : (
                        r.title && <span className="font-semibold">{r.title}</span>
                      )}
                      {r.sources.length > 0 && <span className="text-gray-500"> · {r.sources.join(', ')}</span>}
                      {r.note && <span className="block text-gray-500">{r.note}</span>}
                    </span>
                    <span className="text-gray-500 shrink-0">{money(r.cost_cents, r.currency)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
