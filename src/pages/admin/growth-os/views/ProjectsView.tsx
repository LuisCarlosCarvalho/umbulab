import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, FolderOpen, Link2, Loader2, Plus, ShieldCheck, Unlink, Wallet } from 'lucide-react';
import type { B2bLeadRecord, CommerceProductRecord } from '../../../../types/growthOs';
import { listB2bLeadBase, listCommerceProducts } from '../services/growthOsRuntime';
import {
  createProject,
  decideProjectStrategy,
  generateProjectStrategy,
  disconnectMeta,
  getMetaStatus,
  listProjects,
  setProjectBudget,
  startMetaConnection,
  submitBriefing,
  type MetaStatus,
  type ProjectRecord,
} from '../services/projectsRuntime';
import { GenerateCampaignForm } from '../components/GenerateCampaignForm';
import { showToast } from '../../../../components/ui/Toast';

const AGENT_NAMES: Record<string, string> = {
  ops_director: 'Diretor de Operações',
  market_intel: 'Inteligência de Mercado',
  commercial_analyst: 'Estrategista Comercial',
  marketing_seo: 'Marketing e SEO',
  creative_director: 'Direção Criativa',
  traffic_manager: 'Gestor de Tráfego',
  affiliate_ecom: 'Afiliados e E-commerce',
  b2b_prospector: 'Prospetor B2B',
  finance_analyst: 'Analista Financeiro',
  quality_auditor: 'Auditor de Qualidade',
};

const FOLDERS = [
  { key: 'briefing', label: 'Briefing' },
  { key: 'plano', label: 'Plano' },
  { key: 'estrategia', label: 'Estratégia' },
  { key: 'pecas', label: 'Peças' },
  { key: 'campanhas', label: 'Campanhas' },
  { key: 'custos', label: 'Custos' },
] as const;
type FolderKey = (typeof FOLDERS)[number]['key'];

const card = 'rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm p-5 sm:p-6';
const inputCls = 'w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-umbu-primary';
const money = (cents: number | null | undefined, cur: string) => (cents == null ? '—' : `${(cents / 100).toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`);

/** Ligação oficial das redes sociais (Meta). Nunca pede utilizador/senha: login na janela da Meta. */
const SocialConnectionsCard: React.FC = () => {
  const [status, setStatus] = useState<MetaStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [params] = useSearchParams();

  const load = useCallback(async () => {
    try {
      setStatus(await getMetaStatus());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void load();
    const r = params.get('meta');
    if (r === 'connected') showToast('Instagram/Facebook ligados. Nada é publicado sem a sua aprovação.', 'success');
    else if (r && r !== 'connected') showToast(`Ligação Meta não concluída (${r})${params.get('meta_detail') ? `: ${params.get('meta_detail')}` : ''}`, 'error');
  }, [load, params]);

  const connect = async () => {
    setBusy(true);
    try {
      window.location.href = await startMetaConnection();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };

  const disconnect = async () => {
    setBusy(true);
    try {
      await disconnectMeta();
      await load();
      showToast('Ligação Meta removida.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const conn = status?.connection;
  return (
    <section className={`${card} space-y-3`} aria-labelledby="social-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="social-title" className="text-lg font-extrabold text-zinc-900 dark:text-white">Redes sociais ligadas</h3>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Como funciona: carrega em "Ligar", faz login na janela oficial da Meta e escolhe as Páginas e contas Instagram. Nunca escrevemos a sua senha. Os
            agentes só publicam ou criam campanhas depois da sua aprovação.
          </p>
        </div>
        {conn ? (
          <button type="button" disabled={busy} onClick={() => void disconnect()} className="inline-flex items-center gap-1.5 rounded-xl border border-red-300 px-3 py-2 text-sm font-bold text-red-700 dark:text-red-300 disabled:opacity-50">
            <Unlink size={15} /> Desligar
          </button>
        ) : (
          <button type="button" disabled={busy} onClick={() => void connect()} className="inline-flex items-center gap-1.5 rounded-xl bg-[#1877F2] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Link2 size={15} />} Ligar Instagram/Facebook
          </button>
        )}
      </div>
      {error && <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">{error}</p>}
      {status && !status.app_configured && !conn && (
        <div className="rounded-xl bg-zinc-50 dark:bg-zinc-800/50 p-3 text-sm text-zinc-700 dark:text-zinc-300 space-y-1">
          <p className="font-bold">A aguardar a configuração da app Meta</p>
          <ol className="list-decimal pl-5 space-y-0.5">
            <li>Na sua app em developers.facebook.com → Definições → Básico, copie o <strong>App ID</strong> e o <strong>App Secret</strong>.</li>
            <li>Coloque-os nas variáveis de ambiente do servidor como <code>META_APP_ID</code> e <code>META_APP_SECRET</code> (nunca no chat).</li>
            <li>Em "Facebook Login" → Definições, adicione este URL de redirecionamento: <code className="break-all">{status.redirect_uri}</code></li>
            <li>Volte aqui e carregue em "Ligar Instagram/Facebook".</li>
          </ol>
        </div>
      )}
      {conn && (
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
          {conn.pages.map((p) => (
            <li key={p.id} className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3">
              <p className="font-bold text-zinc-900 dark:text-white">{p.name}</p>
              <p className="text-zinc-600 dark:text-zinc-400">Facebook ✓ {p.instagram ? `• Instagram @${p.instagram.username || p.instagram.id} ✓` : '• sem Instagram Business ligado'}</p>
            </li>
          ))}
          {conn.pages.length === 0 && <li className="text-zinc-600">Ligado, mas sem Páginas autorizadas.</li>}
          <li className="sm:col-span-2 text-xs text-zinc-500">
            Contas de anúncios: {conn.ad_accounts.length ? conn.ad_accounts.map((a) => a.name).join(', ') : 'nenhuma autorizada'} • ligado em {new Date(conn.connected_at).toLocaleString('pt-PT')}
            {conn.expires_at ? ` • renovar até ${new Date(conn.expires_at).toLocaleDateString('pt-PT')}` : ''}
          </li>
        </ul>
      )}
    </section>
  );
};

const NewProjectForm: React.FC<{ onCreated: (id: string) => void }> = ({ onCreated }) => {
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState('EUR');
  const [cap, setCap] = useState('10');
  const [subjectId, setSubjectId] = useState('');
  const [options, setOptions] = useState<Array<{ id: string; label: string }>>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      const [leads, products] = await Promise.allSettled([listB2bLeadBase(), listCommerceProducts()]);
      const opts: Array<{ id: string; label: string }> = [];
      if (leads.status === 'fulfilled') leads.value.leads.slice(0, 200).forEach((l: B2bLeadRecord) => opts.push({ id: l.id, label: `Lead: ${l.raw_signals.name}${l.raw_signals.city ? ` (${l.raw_signals.city})` : ''}` }));
      if (products.status === 'fulfilled') products.value.products.forEach((p: CommerceProductRecord) => opts.push({ id: p.id, label: `Produto: ${p.title}` }));
      setOptions(opts);
    })();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const capCents = cap.trim() === '' ? null : Math.round(Number(cap.replace(',', '.')) * 100);
      const r = await createProject({ name, currency, ai_cap_cents: capCents, opportunity_id: subjectId || null });
      showToast(`Projeto ${r.code} criado. Responda às 3 perguntas do Diretor.`, 'success');
      setName('');
      setSubjectId('');
      onCreated(r.project_id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-2 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 p-3">
      <p className="text-sm font-bold text-zinc-900 dark:text-white">Novo projeto</p>
      <input className={inputCls} placeholder="Nome (ex.: UmbuLab — Diagnóstico Digital)" value={name} onChange={(e) => setName(e.target.value)} aria-label="Nome do projeto" />
      <select className={inputCls} value={subjectId} onChange={(e) => setSubjectId(e.target.value)} aria-label="Ligar a um lead ou produto">
        <option value="">Projeto próprio (sem lead/produto)</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>{o.label}</option>
        ))}
      </select>
      <div className="grid grid-cols-2 gap-2">
        <select className={inputCls} value={currency} onChange={(e) => setCurrency(e.target.value)} aria-label="Moeda">
          <option value="EUR">EUR</option>
          <option value="BRL">BRL</option>
          <option value="USD">USD</option>
        </select>
        <input className={inputCls} inputMode="decimal" value={cap} onChange={(e) => setCap(e.target.value)} aria-label="Teto de IA do projeto" placeholder="Teto de IA" />
      </div>
      <p className="text-[11px] text-zinc-500">Teto de IA = quanto este projeto pode gastar em IA. Nenhuma peça avança se ultrapassar.</p>
      <button type="submit" disabled={busy || name.trim().length < 2} className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-umbu-primary px-3 py-2 text-sm font-bold text-white disabled:opacity-50">
        {busy ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} Criar projeto
      </button>
    </form>
  );
};


const FIELD_LABELS: Record<string, string> = {
  grande_ideia: 'Grande ideia', promessa: 'Promessa', mecanismo_unico: 'Mecanismo único', publico: 'Público', dores: 'Dores', objecoes: 'Objeções e respostas',
  oferta: 'Oferta', mensagens_chave: 'Mensagens-chave', provas_necessarias: 'Provas a recolher', mercado: 'Mercado', tipos_de_concorrentes: 'Tipos de concorrentes',
  como_os_concorrentes_vendem: 'Como os concorrentes vendem', lacunas_e_oportunidades: 'Lacunas e oportunidades', riscos: 'Riscos', o_que_pesquisar_a_seguir: 'Pesquisar a seguir',
  aprovado_para_o_admin: 'Pronto para aprovação', pontos_fortes: 'Pontos fortes', correcoes_necessarias: 'Correções necessárias', factos_a_confirmar: 'Factos a confirmar',
  riscos_legais: 'Riscos legais', quem: 'Quem', situacao_atual: 'Situação atual', desejo: 'Desejo', nome: 'Nome', entregaveis: 'Entregáveis', preco: 'Preço',
  bonus_ou_garantia: 'Bónus ou garantia', objecao: 'Objeção', resposta: 'Resposta',
};

const Value: React.FC<{ v: unknown }> = ({ v }) => {
  if (v === null || v === undefined || v === '') return <span className="text-zinc-400">—</span>;
  if (typeof v === 'boolean') return <span>{v ? 'Sim' : 'Não'}</span>;
  if (typeof v === 'string' || typeof v === 'number') return <span>{String(v)}</span>;
  if (Array.isArray(v))
    return (
      <ul className="list-disc pl-5 space-y-0.5">
        {v.map((x, i) => (
          <li key={i}><Value v={x} /></li>
        ))}
      </ul>
    );
  return (
    <dl className="space-y-0.5">
      {Object.entries(v as Record<string, unknown>).map(([k, x]) => (
        <div key={k}><dt className="inline font-semibold">{FIELD_LABELS[k] || k}: </dt><dd className="inline"><Value v={x} /></dd></div>
      ))}
    </dl>
  );
};

const DocSection: React.FC<{ title: string; agent: string; data: Record<string, unknown> }> = ({ title, agent, data }) => (
  <section className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 space-y-2">
    <p className="text-sm font-extrabold text-zinc-900 dark:text-white">{title} <span className="font-normal text-zinc-500">• {AGENT_NAMES[agent]}</span></p>
    {Object.entries(data).map(([k, v]) => (
      <div key={k} className="text-sm">
        <p className="text-xs font-bold uppercase tracking-wide text-zinc-500">{FIELD_LABELS[k] || k}</p>
        <div className="text-zinc-800 dark:text-zinc-200"><Value v={v} /></div>
      </div>
    ))}
  </section>
);

/** Pasta Estratégia: 3 especialistas com IA real escrevem e revêem o documento base; o admin aprova. */
const StrategyFolder: React.FC<{ project: ProjectRecord; onChanged: () => void }> = ({ project, onChanged }) => {
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState('');
  const st = project.metadata.strategy;
  const cur = project.currency_code;
  const ready = Boolean(project.metadata.briefing.completed_at);

  const generate = async () => {
    setBusy(true);
    try {
      const r = await generateProjectStrategy(project.id);
      showToast(`Documento base ${r.code} escrito por 3 especialistas. Custo real: ${money(r.cost_cents, cur)}.`, 'success');
      onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };
  const decide = async (d: 'approved' | 'rejected') => {
    setBusy(true);
    try {
      await decideProjectStrategy(project.id, d, notes);
      showToast(d === 'approved' ? 'Aprovado. Passa a orientar todas as peças deste projeto.' : 'Rejeitado. Pode gerar uma nova versão.', 'success');
      onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Como funciona: a Inteligência de Mercado lê o mercado a partir do briefing; o Estrategista Comercial escreve o documento base (grande ideia, promessa,
        mecanismo, público, dores, objeções, oferta) lendo esse trabalho; o Auditor de Qualidade revê antes de si. Usa IA real (Gemini) e o custo de cada
        etapa conta para o teto do projeto.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy || !ready} onClick={() => void generate()} className="inline-flex items-center gap-1.5 rounded-xl bg-umbu-primary px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
          {busy ? <Loader2 size={15} className="animate-spin" /> : <ArrowRight size={15} />} {st ? 'Gerar nova versão' : 'Gerar documento base com IA'}
        </button>
        {!ready && <span className="text-xs text-amber-700">Responda primeiro ao briefing.</span>}
        {busy && <span className="text-xs text-zinc-500">Os 3 especialistas estão a trabalhar (cerca de 20–60 s)…</span>}
      </div>
      {st && (
        <>
          <p className="text-xs text-zinc-500">
            {st.code} • {new Date(st.doc.generated_at).toLocaleString('pt-PT')} • custo real {money(st.doc.cost_cents, cur)} (arredondado para cima ao cêntimo) •{' '}
            <strong>{st.status === 'approved' ? 'Aprovado' : st.status === 'rejected' ? 'Rejeitado' : 'À espera da sua aprovação'}</strong>
          </p>
          <DocSection title="1. Leitura de mercado" agent="market_intel" data={st.doc.market} />
          <DocSection title="2. Documento base da estratégia" agent="commercial_analyst" data={st.doc.strategy} />
          <DocSection title="3. Revisão" agent="quality_auditor" data={st.doc.review} />
          {st.status === 'pending_approval' && (
            <div className="flex flex-wrap items-center gap-2">
              <input className={inputCls + ' max-w-md'} placeholder="Nota (opcional)" value={notes} onChange={(e) => setNotes(e.target.value)} aria-label="Nota da decisão" />
              <button type="button" disabled={busy} onClick={() => void decide('approved')} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"><CheckCircle2 size={15} /> Aprovar</button>
              <button type="button" disabled={busy} onClick={() => void decide('rejected')} className="rounded-xl border border-red-400 px-4 py-2 text-sm font-bold text-red-700 dark:text-red-300 disabled:opacity-50">Rejeitar</button>
            </div>
          )}
          {(project.metadata.knowledge || []).length > 0 && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 p-3 text-sm">
              <p className="font-bold text-emerald-900 dark:text-emerald-200">Memória do projeto (o que aprovou e todos os agentes passam a seguir)</p>
              <ul className="list-disc pl-5">
                {(project.metadata.knowledge || []).map((k, i) => (
                  <li key={i}>{k.text}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
};

const ProjectDetail: React.FC<{ project: ProjectRecord; onChanged: () => void }> = ({ project, onChanged }) => {
  const m = project.metadata;
  const [folder, setFolder] = useState<FolderKey>(m.briefing.completed_at ? 'plano' : 'briefing');
  const [answers, setAnswers] = useState<Record<string, string>>(Object.fromEntries(m.briefing.questions.map((q) => [q.key, q.answer || ''])));
  const [busy, setBusy] = useState(false);
  const [capInput, setCapInput] = useState(m.budget.ai_cap_cents == null ? '' : String(m.budget.ai_cap_cents / 100));
  const [adInput, setAdInput] = useState(m.budget.ad_budget_cents == null ? '' : String(m.budget.ad_budget_cents / 100));
  const [, setSearchParams] = useSearchParams();
  const cur = project.currency_code;
  const cap = m.budget.ai_cap_cents;
  const pct = cap ? Math.min(100, Math.round((project.spent_cents / cap) * 100)) : 0;

  const sendBriefing = async () => {
    setBusy(true);
    try {
      await submitBriefing(project.id, answers);
      showToast('O Diretor de Operações preparou o plano do projeto.', 'success');
      setFolder('plano');
      onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const saveBudget = async () => {
    setBusy(true);
    try {
      const toC = (v: string) => (v.trim() === '' ? null : Math.round(Number(v.replace(',', '.')) * 100));
      await setProjectBudget(project.id, toC(capInput), toC(adInput));
      showToast('Orçamento do projeto guardado.', 'success');
      onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className={`${card} space-y-4`}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-umbu-primary dark:text-umbu-neon">{project.code}</p>
          <h3 className="text-xl font-extrabold text-zinc-900 dark:text-white">{project.title}</h3>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {m.subject.type === 'own' ? 'Projeto próprio' : `${m.subject.type === 'lead' ? 'Lead' : 'Produto'}: ${m.subject.title}`} • {project.result_summary}
          </p>
        </div>
        <div className="min-w-[12rem]">
          <p className="flex items-center gap-1.5 text-xs font-bold text-zinc-700 dark:text-zinc-300"><Wallet size={14} /> IA gasta: {money(project.spent_cents, cur)} de {cap == null ? 'sem teto' : money(cap, cur)}</p>
          <div className="mt-1 h-2 w-full rounded-full bg-zinc-200 dark:bg-zinc-800" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className={`h-2 rounded-full ${pct >= 90 ? 'bg-red-500' : pct >= 70 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${Math.max(pct, 2)}%` }} />
          </div>
        </div>
      </header>

      <nav className="flex flex-wrap gap-1 rounded-xl bg-zinc-100 dark:bg-zinc-800/60 p-1" aria-label="Pastas do projeto">
        {FOLDERS.map((f) => (
          <button key={f.key} type="button" onClick={() => setFolder(f.key)} aria-pressed={folder === f.key}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold ${folder === f.key ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-900 dark:text-white' : 'text-zinc-600 dark:text-zinc-400'}`}>
            <FolderOpen size={14} /> {f.label}
          </button>
        ))}
      </nav>

      {folder === 'briefing' && (
        <div className="space-y-3">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">Como funciona: antes de qualquer trabalho, o Diretor de Operações faz 3 perguntas, como uma agência faria. Com as respostas, monta o plano da equipa.</p>
          {m.briefing.questions.map((q, i) => (
            <label key={q.key} className="block space-y-1">
              <span className="text-sm font-bold text-zinc-900 dark:text-white">{i + 1}. {q.question}</span>
              <textarea rows={2} className={inputCls} placeholder={q.hint} value={answers[q.key] || ''} onChange={(e) => setAnswers((a) => ({ ...a, [q.key]: e.target.value }))} />
            </label>
          ))}
          <button type="button" disabled={busy} onClick={() => void sendBriefing()} className="inline-flex items-center gap-1.5 rounded-xl bg-umbu-primary px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
            {busy ? <Loader2 size={15} className="animate-spin" /> : <ArrowRight size={15} />} {m.briefing.completed_at ? 'Atualizar plano' : 'Enviar ao Diretor'}
          </button>
        </div>
      )}

      {folder === 'plano' && (
        m.plan ? (
          <div className="space-y-3">
            <p className="text-sm text-zinc-700 dark:text-zinc-300">{m.plan.summary}</p>
            <ol className="space-y-2">
              {m.plan.steps.map((s) => (
                <li key={s.order} className="flex gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3">
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${s.status === 'done' ? 'bg-emerald-600 text-white' : 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'}`}>{s.status === 'done' ? '✓' : s.order}</span>
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-bold text-zinc-900 dark:text-white">{s.title} <span className="font-normal text-zinc-500">• {AGENT_NAMES[s.agent_key] || s.agent_key}</span></p>
                    <p className="text-zinc-600 dark:text-zinc-400">{s.deliverable}</p>
                    <p className="text-xs text-zinc-500">
                      {s.generation === 'ai' ? 'IA real' : 'Regras automáticas'} • custo estimado {money(s.estimated_cost_cents, cur)}
                      {s.requires ? <span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">Precisa: {s.requires}</span> : null}
                      {s.status === 'waiting_approval' ? <span className="ml-1 rounded-full bg-sky-100 px-2 py-0.5 font-bold text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">Só com a sua aprovação</span> : null}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">O plano aparece depois de responder ao briefing.</p>
        )
      )}

      {folder === 'estrategia' && <StrategyFolder project={project} onChanged={onChanged} />}

      {folder === 'pecas' && (
        project.pieces.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-zinc-500"><th className="py-1 pr-2">Peça</th><th className="pr-2">Especialista</th><th className="pr-2">Campanha</th><th className="pr-2">Gerado por</th><th className="text-right">Custo</th></tr></thead>
              <tbody>
                {project.pieces.map((p) => (
                  <tr key={p.task_id} className="border-t border-zinc-100 dark:border-zinc-800">
                    <td className="py-1.5 pr-2 font-semibold text-zinc-900 dark:text-white">{p.title}</td>
                    <td className="pr-2">{AGENT_NAMES[p.agent] || p.agent}</td>
                    <td className="pr-2">{p.mission_code}</td>
                    <td className="pr-2 text-xs text-zinc-500">{p.generator}</td>
                    <td className="text-right tabular-nums">{money(p.cost_cents, cur)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">Ainda sem peças. As peças aparecem aqui, com o custo de cada uma, quando a equipa gerar a campanha do projeto.</p>
        )
      )}

      {folder === 'campanhas' && (
        <div className="space-y-3">
          {project.campaigns.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 text-sm">
              <span><strong>{c.code}</strong> • {c.title}</span>
              <span className="flex items-center gap-2">
                <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-bold dark:bg-zinc-800">{c.publication_state === 'approved_not_published' ? 'Aprovada (não publicada)' : c.publication_state === 'rejected' ? 'Rejeitada' : 'Aguarda aprovação'}</span>
                <button type="button" className="text-xs font-bold text-umbu-primary underline" onClick={() => setSearchParams((prev) => { const n = new URLSearchParams(prev); n.set('section', 'ab_campaigns'); n.set('campaign', c.code); return n; })}>Abrir</button>
              </span>
            </div>
          ))}
          {m.subject.opportunity_id ? (
            <GenerateCampaignForm opportunityId={m.subject.opportunity_id} kind={m.subject.type === 'product' ? 'product' : 'lead'} projectId={project.id} onGenerated={() => onChanged()} />
          ) : (
            <p className="rounded-xl bg-zinc-50 dark:bg-zinc-800/50 p-3 text-sm text-zinc-600 dark:text-zinc-400">
              Este é um projeto próprio. A geração automática de campanhas usa dados de um lead ou produto real: crie o projeto ligado a um lead ou produto. A campanha de projetos próprios chega com a IA real (documento base da estratégia).
            </p>
          )}
        </div>
      )}

      {folder === 'custos' && (
        <div className="space-y-3 text-sm">
          <p className="text-zinc-600 dark:text-zinc-400">Regra de gastos: cada peça mostra quanto custou. Uma nova peça só avança se couber no teto de IA do projeto. O orçamento de anúncios só é usado depois da sua aprovação e da ligação Meta.</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="rounded-xl bg-zinc-50 dark:bg-zinc-800/50 p-3"><p className="text-xs text-zinc-500">IA gasta</p><p className="text-lg font-extrabold">{money(project.spent_cents, cur)}</p></div>
            <div className="rounded-xl bg-zinc-50 dark:bg-zinc-800/50 p-3"><p className="text-xs text-zinc-500">Teto de IA</p><p className="text-lg font-extrabold">{cap == null ? 'sem teto' : money(cap, cur)}</p></div>
            <div className="rounded-xl bg-zinc-50 dark:bg-zinc-800/50 p-3"><p className="text-xs text-zinc-500">Anúncios (previsto)</p><p className="text-lg font-extrabold">{money(m.budget.ad_budget_cents, cur)}</p><p className="text-[11px] text-zinc-500">gasto real: 0 (nada ativado)</p></div>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="space-y-1"><span className="text-xs font-bold">Teto de IA ({cur})</span><input className={inputCls} inputMode="decimal" value={capInput} onChange={(e) => setCapInput(e.target.value)} /></label>
            <label className="space-y-1"><span className="text-xs font-bold">Anúncios / mês ({cur})</span><input className={inputCls} inputMode="decimal" value={adInput} onChange={(e) => setAdInput(e.target.value)} /></label>
            <button type="button" disabled={busy} onClick={() => void saveBudget()} className="rounded-xl bg-umbu-primary px-4 py-2 text-sm font-bold text-white disabled:opacity-50">Guardar</button>
          </div>
        </div>
      )}
    </article>
  );
};

/** Vista "Projetos": cada cliente/produto com as suas pastas, plano da equipa e custos. */
const ProjectsView: React.FC = () => {
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const refresh = useCallback(async (select?: string) => {
    try {
      const list = await listProjects();
      setProjects(list);
      setError(null);
      setSelectedId((cur) => select || cur || list[0]?.id || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const selected = useMemo(() => projects.find((p) => p.id === selectedId) || null, [projects, selectedId]);

  return (
    <div className="space-y-5">
      <section className={`${card} space-y-2`}>
        <h2 className="text-xl font-extrabold text-zinc-900 dark:text-white">Projetos</h2>
        <p className="text-sm text-zinc-700 dark:text-zinc-300">
          Como funciona: cada cliente ou produto é um projeto. O Diretor de Operações começa pelo briefing (3 perguntas), monta o plano da equipa e cada
          especialista guarda o seu trabalho na pasta certa. Vê o custo de cada peça e aprova antes de qualquer publicação.
        </p>
        <p className="flex items-center gap-1.5 text-xs text-zinc-500"><ShieldCheck size={14} /> Nada é publicado, enviado ou pago sem a sua aprovação. O kill-switch continua ativo para tudo.</p>
      </section>

      <SocialConnectionsCard />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <aside className="space-y-3">
          <NewProjectForm onCreated={(id) => void refresh(id)} />
          {loading && <p className="text-sm text-zinc-500"><Loader2 size={14} className="inline animate-spin" /> A carregar…</p>}
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <ul className="space-y-2">
            {projects.map((p) => {
              const cap = p.metadata.budget.ai_cap_cents;
              return (
                <li key={p.id}>
                  <button type="button" onClick={() => setSelectedId(p.id)} aria-pressed={selectedId === p.id}
                    className={`w-full rounded-xl border p-3 text-left ${selectedId === p.id ? 'border-umbu-primary bg-emerald-50/70 dark:bg-emerald-950/30' : 'border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900'}`}>
                    <p className="text-sm font-bold text-zinc-900 dark:text-white">{p.title}</p>
                    <p className="text-xs text-zinc-500">
                      {p.code} • {p.metadata.briefing.completed_at ? <><CheckCircle2 size={11} className="inline" /> briefing feito</> : 'briefing por fazer'} • {p.campaigns.length} campanha(s) • IA {money(p.spent_cents, p.currency_code)}
                      {cap != null ? ` / ${money(cap, p.currency_code)}` : ''}
                    </p>
                  </button>
                </li>
              );
            })}
            {!loading && !projects.length && <li className="text-sm text-zinc-500">Ainda não há projetos. Crie o primeiro acima.</li>}
          </ul>
        </aside>
        <div className="xl:col-span-2">
          {selected ? <ProjectDetail key={selected.id} project={selected} onChanged={() => void refresh()} /> : <p className={`${card} text-sm text-zinc-500`}>Selecione ou crie um projeto.</p>}
        </div>
      </div>
    </div>
  );
};

export default ProjectsView;
