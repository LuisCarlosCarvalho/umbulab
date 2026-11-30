import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Copy, Loader2, Mail, MessageSquareText, Play, RotateCcw, ShieldCheck, XCircle } from 'lucide-react';
import type { B2bLeadRecord } from '../../../../types/growthOs';
import { B2B_SECTOR_OPTIONS, listB2bLeadBase } from '../services/growthOsRuntime';
import {
  AUTOPILOT_AGENT_LABELS,
  decideAutopilotItem,
  listAutopilotRuns,
  runAutopilot,
  runFromRecord,
  type AutopilotRun,
  type AutopilotRunRecord,
} from '../services/autopilotRuntime';
import { mailtoLink, whatsappLink, whatsappNumber } from '../utils/contactLinks';
import { showToast } from '../../../../components/ui/Toast';

const inputCls =
  'w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2.5 text-base text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-umbu-primary';

const LEVEL_CLS: Record<string, string> = {
  ok: 'border-emerald-300/70 dark:border-emerald-800/70',
  warning: 'border-amber-300/70 dark:border-amber-800/70',
  error: 'border-red-300/70 dark:border-red-800/70',
  info: 'border-zinc-200 dark:border-zinc-800',
};

const StepHeader: React.FC<{ n: number; title: string; active: boolean; done: boolean }> = ({ n, title, active, done }) => (
  <div className={`flex items-center gap-2 ${active || done ? '' : 'opacity-50'}`}>
    <span className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-extrabold ${done ? 'bg-emerald-600 text-white' : active ? 'bg-umbu-primary text-white' : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600'}`}>
      {done ? '✓' : n}
    </span>
    <h3 className="text-lg font-extrabold text-zinc-900 dark:text-white">{title}</h3>
  </div>
);

/** Ecrã "Piloto automático": 3 passos simples para quem nunca usou o sistema. */
const AutopilotView: React.FC = () => {
  const [country, setCountry] = useState<'PT' | 'BR'>('PT');
  const [city, setCity] = useState('');
  const [sector, setSector] = useState('beauty');
  const [maxLeads, setMaxLeads] = useState(5);
  const [run, setRun] = useState<AutopilotRun | null>(null);
  const [running, setRunning] = useState(false);
  const [history, setHistory] = useState<AutopilotRunRecord[]>([]);
  const [leads, setLeads] = useState<Record<string, B2bLeadRecord>>({});
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [deciding, setDeciding] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const feedEnd = useRef<HTMLDivElement | null>(null);

  const loadHistory = useCallback(async () => {
    try {
      setHistory(await listAutopilotRuns());
    } catch {
      setHistory([]);
    }
  }, []);

  const loadLeads = useCallback(async (ids: string[]) => {
    if (!ids.length) return;
    const base = await listB2bLeadBase();
    setLeads(Object.fromEntries(base.leads.filter((l) => ids.includes(l.id)).map((l) => [l.id, l])));
  }, []);

  useEffect(() => {
    void loadHistory();
    return () => abortRef.current?.abort();
  }, [loadHistory]);

  useEffect(() => {
    feedEnd.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [run?.log.length]);

  const start = async () => {
    if (city.trim().length < 2) {
      showToast('Escreva o nome da cidade.', 'error');
      return;
    }
    abortRef.current = new AbortController();
    setRunning(true);
    setLeads({});
    setEdits({});
    try {
      const final = await runAutopilot(
        { country, city: city.trim(), sector, max_leads: maxLeads },
        { onUpdate: (r) => setRun(r), signal: abortRef.current.signal }
      );
      setRun(final);
      await loadLeads(final.items.map((i) => i.lead_id));
      void loadHistory();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setRunning(false);
    }
  };

  const openRun = async (r: AutopilotRunRecord) => {
    const loaded = runFromRecord(r);
    setRun(loaded);
    setEdits({});
    await loadLeads(loaded.items.map((i) => i.lead_id));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const decide = async (leadId: string, decision: 'approved' | 'rejected') => {
    if (!run) return;
    setDeciding(leadId);
    try {
      const next = await decideAutopilotItem(run, leadId, decision, edits[leadId]);
      setRun(next);
      await loadLeads(next.items.map((i) => i.lead_id));
      showToast(decision === 'approved' ? 'Aprovado. Nada foi enviado nem publicado.' : 'Rejeitado.', 'success');
      void loadHistory();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setDeciding(null);
    }
  };

  const approveAll = async () => {
    if (!run) return;
    let current = run;
    try {
      // Sequencial: cada decisão grava a execução atualizada antes da seguinte.
      for (const it of run.items.filter((i) => i.decision === 'pending' && i.campaign_code)) {
        setDeciding(it.lead_id);
        current = await decideAutopilotItem(current, it.lead_id, 'approved', edits[it.lead_id]);
        setRun(current);
      }
      showToast('Todos aprovados. Nada foi enviado nem publicado.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setDeciding(null);
      await loadLeads(current.items.map((i) => i.lead_id));
      void loadHistory();
    }
  };

  const stage = !run ? 1 : run.status === 'running' ? 2 : 3;
  const pending = useMemo(() => (run ? run.items.filter((i) => i.decision === 'pending' && i.campaign_code).length : 0), [run]);

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-emerald-300/60 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/20 p-4 sm:p-5 space-y-2">
        <h2 className="text-xl font-extrabold text-zinc-900 dark:text-white">Piloto automático — comece aqui</h2>
        <p className="text-sm text-zinc-700 dark:text-zinc-300">
          Diga que tipo de clientes procura e onde. A equipa de agentes faz o resto sozinha: procura os negócios, escolhe os melhores, analisa a presença
          online de cada um, escreve a mensagem de contacto e monta a campanha. No fim, só tem de dizer <strong>sim</strong> ou <strong>não</strong>.
        </p>
        <p className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
          <ShieldCheck size={14} aria-hidden="true" /> Nada é enviado, publicado ou pago sem a sua aprovação. Os agentes trabalham com regras automáticas e dados reais, sem IA paga.
        </p>
      </section>

      {/* Passo 1 */}
      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm p-5 sm:p-6 space-y-3">
        <StepHeader n={1} title="O que procura?" active={stage === 1} done={stage > 1} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-sm font-bold">País</span>
            <select className={inputCls} value={country} disabled={running} onChange={(e) => setCountry(e.target.value as 'PT' | 'BR')}>
              <option value="PT">Portugal</option>
              <option value="BR">Brasil</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-sm font-bold">Cidade</span>
            <input className={inputCls} value={city} disabled={running} placeholder={country === 'BR' ? 'ex.: Vitória da Conquista' : 'ex.: Aveiro'} onChange={(e) => setCity(e.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="text-sm font-bold">Tipo de negócio</span>
            <select className={inputCls} value={sector} disabled={running} onChange={(e) => setSector(e.target.value)}>
              {B2B_SECTOR_OPTIONS.map((o) => (
                <option key={o.key} value={o.key}>{o.label}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-sm font-bold">Quantos negócios quer trabalhar agora?</span>
            <select className={inputCls} value={maxLeads} disabled={running} onChange={(e) => setMaxLeads(Number(e.target.value))}>
              {[3, 5, 10].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={running} onClick={() => void start()} className="inline-flex items-center gap-2 rounded-xl bg-umbu-primary px-5 py-3 text-base font-extrabold text-white disabled:opacity-60">
            {running ? <Loader2 size={18} className="animate-spin" /> : <Play size={18} />} {running ? 'A equipa está a trabalhar…' : 'Começar'}
          </button>
          {running && (
            <button type="button" onClick={() => abortRef.current?.abort()} className="rounded-xl border border-zinc-300 dark:border-zinc-700 px-4 py-3 text-sm font-bold">
              Parar
            </button>
          )}
          {run && !running && (
            <button type="button" onClick={() => setRun(null)} className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 px-4 py-3 text-sm font-bold">
              <RotateCcw size={15} /> Nova pesquisa
            </button>
          )}
        </div>
        <p className="text-xs text-zinc-500">Demora normalmente entre 30 segundos e 2 minutos. Pode acompanhar a conversa da equipa no passo 2.</p>
      </section>

      {/* Passo 2 */}
      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm p-5 sm:p-6 space-y-3">
        <StepHeader n={2} title="A equipa trabalha por si" active={stage === 2} done={stage > 2} />
        {!run ? (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">Quando carregar em "Começar", verá aqui o que cada especialista está a fazer, em tempo real.</p>
        ) : (
          <>
            <div className="h-2 w-full rounded-full bg-zinc-200 dark:bg-zinc-800" role="progressbar" aria-valuenow={run.progress} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-2 rounded-full bg-umbu-primary transition-all" style={{ width: `${run.progress}%` }} />
            </div>
            <p className="text-xs text-zinc-500">{run.code ? `${run.code} • ` : ''}{run.progress}% • registo das ações reais de cada agente</p>
            <ol className="max-h-[28rem] overflow-y-auto space-y-2 pr-1">
              {run.log.map((e, i) => {
                const a = AUTOPILOT_AGENT_LABELS[e.agent] || { name: e.agent, role: '', initials: '?' };
                return (
                  <li key={`${e.at}-${i}`} className={`flex gap-2 rounded-xl border p-2 text-sm ${LEVEL_CLS[e.level]}`}>
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-[11px] font-bold text-white dark:bg-zinc-100 dark:text-zinc-900" aria-hidden="true">
                      {a.initials}
                    </span>
                    <div>
                      <p className="text-xs font-bold text-zinc-900 dark:text-white">
                        {a.name} <span className="font-normal text-zinc-500">• {a.role}</span>
                      </p>
                      <p className="text-zinc-700 dark:text-zinc-300">{e.text}</p>
                    </div>
                  </li>
                );
              })}
              <div ref={feedEnd} />
            </ol>
          </>
        )}
      </section>

      {/* Passo 3 */}
      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm p-5 sm:p-6 space-y-3">
        <StepHeader n={3} title="Reveja e decida" active={stage === 3} done={run?.status === 'completed'} />
        {stage < 3 ? (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">Aqui aparecem os negócios prontos. Para cada um verá o diagnóstico e a mensagem, e decide com um clique.</p>
        ) : (
          <>
            <p className="text-sm text-zinc-700 dark:text-zinc-300">{run?.summary}</p>
            {pending > 1 && (
              <button type="button" disabled={Boolean(deciding)} onClick={() => void approveAll()} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-60">
                <CheckCircle2 size={16} /> Aprovar todos ({pending})
              </button>
            )}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {run?.items.map((it) => {
                const lead = leads[it.lead_id];
                const s = lead?.raw_signals;
                const text = edits[it.lead_id] ?? s?.outreach?.text ?? '';
                const wa = s ? whatsappNumber(s.phone, s.country) : null;
                const subject = s?.website_kind === 'own' ? `Diagnóstico Digital gratuito — ${it.name}` : `Website próprio para ${it.name}`;
                return (
                  <article key={it.lead_id} className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 space-y-2 text-sm">
                    <header className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-extrabold text-zinc-900 dark:text-white">{it.name}</h4>
                        <p className="text-xs text-zinc-500">{s?.address || ''}</p>
                      </div>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${it.decision === 'approved' ? 'bg-emerald-100 text-emerald-800' : it.decision === 'rejected' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>
                        {it.decision === 'approved' ? 'Aprovado' : it.decision === 'rejected' ? 'Rejeitado' : 'À espera da sua decisão'}
                      </span>
                    </header>
                    {s?.diagnostic_report && (
                      <div className="rounded-lg bg-sky-50 dark:bg-sky-950/30 p-2 text-xs">
                        <p className="font-bold">Porquê este negócio: {s.diagnostic_report.headline}</p>
                        <ul className="mt-1 list-disc pl-4 space-y-0.5">
                          {s.diagnostic_report.findings.filter((f) => f.level !== 'info').slice(0, 3).map((f) => (
                            <li key={f.text}>{f.text}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {s?.outreach ? (
                      <label className="block space-y-1">
                        <span className="text-xs font-bold">Mensagem (pode editar antes de aprovar)</span>
                        <textarea rows={8} value={text} readOnly={it.decision !== 'pending'} onChange={(e) => setEdits((d) => ({ ...d, [it.lead_id]: e.target.value }))}
                          className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 p-2 text-xs" />
                      </label>
                    ) : (
                      <p className="text-xs text-amber-700">Sem mensagem (houve um erro neste negócio; veja o passo 2).</p>
                    )}
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">
                      {it.campaign_code ? <>Campanha <strong>{it.campaign_code}</strong> pronta (anúncios, links e orçamento em "Campanhas A/B").</> : 'Sem campanha.'}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {it.decision === 'pending' && it.campaign_code && (
                        <>
                          <button type="button" disabled={deciding === it.lead_id} onClick={() => void decide(it.lead_id, 'approved')} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-60">
                            {deciding === it.lead_id ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Aprovar
                          </button>
                          <button type="button" disabled={deciding === it.lead_id} onClick={() => void decide(it.lead_id, 'rejected')} className="inline-flex items-center gap-1.5 rounded-lg border border-red-400 px-3 py-2 text-xs font-bold text-red-700 dark:text-red-300 disabled:opacity-60">
                            <XCircle size={14} /> Rejeitar
                          </button>
                        </>
                      )}
                      {it.decision === 'approved' && s && (
                        <>
                          <button type="button" onClick={() => void navigator.clipboard.writeText(text).then(() => showToast('Texto copiado.', 'success'))} className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-xs font-bold">
                            <Copy size={14} /> Copiar mensagem
                          </button>
                          {s.email && (
                            <a href={mailtoLink(s.email, subject, text)} className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-2 text-xs font-bold text-white">
                              <Mail size={14} /> Enviar pelo meu e-mail
                            </a>
                          )}
                          {wa && (
                            <a href={whatsappLink(wa, text)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white">
                              <MessageSquareText size={14} /> Enviar pelo meu WhatsApp
                            </a>
                          )}
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
            <p className="flex items-center gap-1.5 text-xs text-zinc-500">
              <ShieldCheck size={14} aria-hidden="true" /> Aprovar não envia nada. Depois de aprovar, os botões abrem o seu próprio e-mail ou WhatsApp com o texto pronto.
            </p>
          </>
        )}
      </section>

      {history.length > 0 && (
        <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm p-5 sm:p-6 space-y-2">
          <h3 className="font-extrabold text-zinc-900 dark:text-white">Execuções anteriores</h3>
          <ul className="space-y-1.5 text-sm">
            {history.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 px-3 py-2">
                <span>
                  <strong>{h.code}</strong> • {h.title.replace('Piloto automático — ', '')} • {new Date(h.created_at).toLocaleString('pt-PT')}
                  <span className="ml-2 text-xs text-zinc-500">
                    {h.metadata.run_status === 'ready_for_review' ? 'à espera da sua decisão' : h.metadata.run_status === 'completed' ? 'concluída' : h.metadata.run_status === 'failed' ? 'sem resultados' : 'em curso / interrompida'}
                  </span>
                </span>
                <button type="button" disabled={running} onClick={() => void openRun(h)} className="text-xs font-bold text-umbu-primary underline disabled:opacity-50">
                  Abrir
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

export default AutopilotView;
