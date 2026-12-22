import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  ImageIcon,
  Link2,
  Palette,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  Stamp,
  Type,
  Unlink,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import type { B2bLeadRecord, CommerceProductRecord } from '../../../../types/growthOs';
import { listB2bLeadBase, listCommerceProducts } from '../services/growthOsRuntime';
import {
  choosePieceArt,
  removePieceArt,
  createProject,
  decidePiece,
  generatePieceArt,
  generateProjectPieces,
  publishPiece,
  decideProjectStrategy,
  generateProjectStrategy,
  disconnectMeta,
  getMetaStatus,
  listProjects,
  setProjectBudget,
  startMetaConnection,
  submitBriefing,
  type MetaStatus,
  saveBrand,
  uploadPieceArt,
  editPiece,
  type BrandKit,
  type PieceArt,
  type PieceItem,
  type ProjectRecord,
} from '../services/projectsRuntime';
import { HelpTip } from '../../../../components/ui/HelpTip';
import { composeWithLogo, composeWithText, fileToJpegDataUrl, logoFileToPngDataUrl } from '../services/imageTools';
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

type StepKey = 'briefing' | 'plano' | 'estrategia' | 'pecas' | 'campanhas' | 'custos';

const card = 'rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm';
const inputCls =
  'w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-umbu-primary';
const money = (cents: number | null | undefined, cur: string) =>
  cents == null ? '—' : `${(cents / 100).toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${cur}`;
const asText = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : String(v));
const asList = (v: unknown): unknown[] => (Array.isArray(v) ? v : v ? [v] : []);

/* -------------------------------------------------------------------------- */
/* Redes sociais: chip compacto + painel que abre só quando é preciso          */
/* -------------------------------------------------------------------------- */
const SocialConnectionChip: React.FC = () => {
  const [status, setStatus] = useState<MetaStatus | null>(null);
  const [open, setOpen] = useState(false);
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
    else if (r) showToast(`Ligação Meta não concluída (${r})${params.get('meta_detail') ? `: ${params.get('meta_detail')}` : ''}`, 'error');
  }, [load, params]);

  const connect = async () => {
    setBusy(true);
    try {
      window.location.href = await startMetaConnection();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setOpen(true);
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
    <div className={`${card} p-4 space-y-3`}>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wider text-zinc-500">Redes sociais</p>
          <p className="flex items-center gap-1.5 text-sm font-semibold text-zinc-900 dark:text-white">
            <span className={`h-2 w-2 rounded-full ${conn ? 'bg-emerald-500' : 'bg-zinc-300 dark:bg-zinc-600'}`} aria-hidden="true" />
            {conn ? `${conn.pages.length} página(s) ligada(s)` : 'Instagram/Facebook não ligados'}
          </p>
        </div>
        {conn ? (
          <button type="button" disabled={busy} onClick={() => void disconnect()} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/40 disabled:opacity-50">
            <Unlink size={13} /> Desligar
          </button>
        ) : (
          <button type="button" disabled={busy} onClick={() => void connect()} className="inline-flex items-center gap-1 rounded-lg bg-[#1877F2] px-2.5 py-1.5 text-xs font-bold text-white disabled:opacity-50">
            {busy ? <Loader2 size={13} className="animate-spin" /> : <Link2 size={13} />} Ligar
          </button>
        )}
      </div>
      {conn && (
        <ul className="space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
          {conn.pages.map((p) => (
            <li key={p.id}>
              {p.name}
              {p.instagram ? ` · @${p.instagram.username || p.instagram.id}` : ''}
            </li>
          ))}
        </ul>
      )}
      {!conn && (
        <button type="button" onClick={() => setOpen((v) => !v)} className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-600 underline dark:text-zinc-400">
          Como funciona <ChevronDown size={12} className={open ? 'rotate-180' : ''} />
        </button>
      )}
      {open && !conn && (
        <div className="rounded-xl bg-zinc-50 dark:bg-zinc-800/50 p-3 text-xs text-zinc-700 dark:text-zinc-300 space-y-1.5">
          <p>Carrega em "Ligar", faz login na janela oficial da Meta e escolhe as Páginas e contas Instagram. Nunca escrevemos a sua senha. Os agentes só publicam depois da sua aprovação.</p>
          {error && <p className="font-semibold text-amber-800 dark:text-amber-300">{error}</p>}
          {status && !status.app_configured && (
            <ol className="list-decimal pl-4 space-y-0.5">
              <li>Na app em developers.facebook.com, copie o App ID e o App Secret.</li>
              <li>Coloque-os no servidor como META_APP_ID e META_APP_SECRET (nunca no chat).</li>
              <li>
                Em Facebook Login, adicione o URL de redirecionamento: <code className="break-all">{status.redirect_uri}</code>
              </li>
            </ol>
          )}
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Novo projeto (abre só quando o admin carrega no botão)                      */
/* -------------------------------------------------------------------------- */
const NewProjectForm: React.FC<{ onCreated: (id: string) => void; onCancel: () => void }> = ({ onCreated, onCancel }) => {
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
      if (leads.status === 'fulfilled')
        leads.value.leads.slice(0, 200).forEach((l: B2bLeadRecord) => opts.push({ id: l.id, label: `Lead: ${l.raw_signals.name}${l.raw_signals.city ? ` (${l.raw_signals.city})` : ''}` }));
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
      onCreated(r.project_id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className={`${card} p-4 space-y-2.5`}>
      <div className="flex items-center justify-between">
        <p className="text-sm font-extrabold text-zinc-900 dark:text-white">Novo projeto</p>
        <button type="button" onClick={onCancel} aria-label="Fechar" className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">
          <X size={15} />
        </button>
      </div>
      <label className="block space-y-1">
        <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Nome</span>
        <input className={inputCls} placeholder="ex.: UmbuLab — Diagnóstico Digital" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="block space-y-1">
        <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Para quem é</span>
        <select className={inputCls} value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
          <option value="">Projeto próprio</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="block space-y-1">
          <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Moeda</span>
          <select className={inputCls} value={currency} onChange={(e) => setCurrency(e.target.value)}>
            <option value="EUR">EUR</option>
            <option value="BRL">BRL</option>
            <option value="USD">USD</option>
          </select>
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">Teto de IA</span>
          <input className={inputCls} inputMode="decimal" value={cap} onChange={(e) => setCap(e.target.value)} />
        </label>
      </div>
      <button type="submit" disabled={busy || name.trim().length < 2} className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-umbu-primary px-3 py-2 text-sm font-bold text-white disabled:opacity-50">
        {busy ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} Criar projeto
      </button>
    </form>
  );
};

/* -------------------------------------------------------------------------- */
/* Etapas do projeto: barra de progresso clicável (substitui as "pastas")      */
/* -------------------------------------------------------------------------- */
function stepState(p: ProjectRecord): Record<StepKey, 'done' | 'current' | 'attention' | 'todo'> {
  const m = p.metadata;
  const briefed = Boolean(m.briefing.completed_at);
  const strat = m.strategy?.status;
  return {
    briefing: briefed ? 'done' : 'current',
    plano: m.plan ? 'done' : 'todo',
    estrategia: strat === 'approved' ? 'done' : strat === 'pending_approval' ? 'attention' : briefed ? 'current' : 'todo',
    pecas: (() => {
      const b = (p.piece_batches || [])[0];
      if (!b) return strat === 'approved' ? 'current' : 'todo';
      return b.items.some((it) => !b.decisions[it.id]) ? 'attention' : 'done';
    })(),
    campanhas: p.campaigns.some((c) => c.publication_state === 'draft_pending_approval') ? 'attention' : p.campaigns.length ? 'done' : 'todo',
    custos: 'todo',
  };
}

const STEPS: Array<{ key: StepKey; label: string; hint: string }> = [
  { key: 'briefing', label: 'Briefing', hint: '3 perguntas' },
  { key: 'plano', label: 'Plano', hint: 'quem faz o quê' },
  { key: 'estrategia', label: 'Estratégia', hint: 'documento base' },
  { key: 'pecas', label: 'Peças', hint: 'o que foi produzido' },
  { key: 'campanhas', label: 'Campanhas', hint: 'para aprovar' },
  { key: 'custos', label: 'Custos', hint: 'orçamento' },
];

const Stepper: React.FC<{ project: ProjectRecord; active: StepKey; onSelect: (k: StepKey) => void }> = ({ project, active, onSelect }) => {
  const st = stepState(project);
  return (
    <nav aria-label="Etapas do projeto" className="grid grid-cols-2 sm:grid-cols-3 2xl:grid-cols-6 gap-1.5">
      {STEPS.map((s, i) => {
        const state = st[s.key];
        const isActive = active === s.key;
        return (
          <button
            key={s.key}
            type="button"
            onClick={() => onSelect(s.key)}
            aria-current={isActive ? 'step' : undefined}
            className={`group rounded-xl border px-3 py-2 text-left transition ${
              isActive
                ? 'border-zinc-900 bg-zinc-900 text-white dark:border-umbu-neon dark:bg-umbu-neon dark:text-zinc-950'
                : 'border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900'
            }`}
          >
            <span className="flex items-center gap-1.5 text-xs font-bold">
              {state === 'done' ? (
                <CheckCircle2 size={14} className={isActive ? '' : 'text-emerald-600'} />
              ) : state === 'attention' ? (
                <Clock size={14} className={isActive ? '' : 'text-amber-600'} />
              ) : (
                <Circle size={14} className={isActive ? '' : 'text-zinc-400'} />
              )}
              {i + 1}. {s.label}
            </span>
            <span className={`block text-[11px] ${isActive ? 'opacity-80' : 'text-zinc-500'}`}>{state === 'attention' ? 'espera por si' : s.hint}</span>
          </button>
        );
      })}
    </nav>
  );
};

/* -------------------------------------------------------------------------- */
/* Estratégia: documento base legível em cartões                               */
/* -------------------------------------------------------------------------- */
const Field: React.FC<{ label: string; children: React.ReactNode; className?: string }> = ({ label, children, className = '' }) => (
  <div className={`rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 ${className}`}>
    <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">{label}</p>
    <div className="mt-1 text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">{children}</div>
  </div>
);

const Bullets: React.FC<{ items: unknown[] }> = ({ items }) =>
  items.length ? (
    <ul className="space-y-1">
      {items.map((x, i) => (
        <li key={i} className="flex gap-2">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-umbu-primary" aria-hidden="true" />
          <span>{typeof x === 'string' ? x : JSON.stringify(x)}</span>
        </li>
      ))}
    </ul>
  ) : (
    <span className="text-zinc-400">—</span>
  );

const StrategyFolder: React.FC<{ project: ProjectRecord; onChanged: () => void }> = ({ project, onChanged }) => {
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState('');
  const strat = project.metadata.strategy;
  const cur = project.currency_code;
  const ready = Boolean(project.metadata.briefing.completed_at);
  const s = (strat?.doc.strategy || {}) as Record<string, any>;
  const market = (strat?.doc.market || {}) as Record<string, any>;
  const review = (strat?.doc.review || {}) as Record<string, any>;

  const generate = async () => {
    setBusy(true);
    try {
      const r = await generateProjectStrategy(project.id);
      showToast(`Documento base ${r.code} pronto. Custo real: ${money(r.cost_cents, cur)}.`, 'success');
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

  if (!strat) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700 p-8 text-center">
        <Sparkles className="text-umbu-primary" />
        <p className="max-w-lg text-sm text-zinc-600 dark:text-zinc-400">
          Três especialistas trabalham em cadeia: a Inteligência de Mercado lê o mercado, o Estrategista Comercial escreve o documento base e o Auditor de
          Qualidade revê. Demora cerca de 5 segundos e custa alguns cêntimos.
        </p>
        <button type="button" disabled={busy || !ready} onClick={() => void generate()} className="inline-flex items-center gap-1.5 rounded-xl bg-umbu-primary px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />} Gerar documento base
        </button>
        {!ready && <p className="text-xs text-amber-700">Responda primeiro ao briefing.</p>}
      </div>
    );
  }

  const objections = asList(s.objecoes) as Array<{ objecao?: string; resposta?: string }>;
  const offer = (s.oferta || {}) as Record<string, unknown>;
  const audience = (s.publico || {}) as Record<string, unknown>;
  const statusLabel = strat.status === 'approved' ? 'Aprovado' : strat.status === 'rejected' ? 'Rejeitado' : 'À espera da sua aprovação';
  const statusTone =
    strat.status === 'approved'
      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
      : strat.status === 'rejected'
        ? 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
        : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300';

  return (
    <div className="space-y-4">
      {/* Cabeçalho do documento */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
          <span className={`rounded-full px-2.5 py-1 font-bold ${statusTone}`}>{statusLabel}</span>
          <span>{strat.code}</span>
          <span>· {new Date(strat.doc.generated_at).toLocaleString('pt-PT')}</span>
          <span>· custo {money(strat.doc.cost_cents, cur)}</span>
        </div>
        <button type="button" disabled={busy} onClick={() => void generate()} className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 px-3 py-1.5 text-xs font-bold disabled:opacity-50">
          {busy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} Gerar nova versão
        </button>
      </div>

      {/* Decisão */}
      {strat.status === 'pending_approval' && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-950/60">
          <p className="mr-auto text-sm font-bold text-amber-900 dark:text-amber-200">Aprova este documento base?</p>
          <input className={`${inputCls} max-w-xs`} placeholder="Nota (opcional)" value={notes} onChange={(e) => setNotes(e.target.value)} aria-label="Nota da decisão" />
          <button type="button" disabled={busy} onClick={() => void decide('approved')} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
            <CheckCircle2 size={15} /> Aprovar
          </button>
          <button type="button" disabled={busy} onClick={() => void decide('rejected')} className="rounded-xl border border-red-400 bg-white px-4 py-2 text-sm font-bold text-red-700 dark:bg-transparent dark:text-red-300 disabled:opacity-50">
            Rejeitar
          </button>
        </div>
      )}

      {/* Grande ideia em destaque */}
      <div className="rounded-2xl bg-gradient-to-br from-zinc-950 to-emerald-950 p-5 text-white">
        <p className="text-[11px] font-bold uppercase tracking-widest text-umbu-neon">Grande ideia</p>
        <p className="mt-1 text-lg font-extrabold leading-snug !text-white">{asText(s.grande_ideia)}</p>
        <p className="mt-3 text-[11px] font-bold uppercase tracking-widest text-zinc-400">Promessa</p>
        <p className="text-sm text-zinc-200">{asText(s.promessa)}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <Field label="Mecanismo único">{asText(s.mecanismo_unico)}</Field>
        <Field label="Público">
          <p><strong>Quem:</strong> {asText(audience.quem)}</p>
          <p><strong>Hoje:</strong> {asText(audience.situacao_atual)}</p>
          <p><strong>Quer:</strong> {asText(audience.desejo)}</p>
        </Field>
        <Field label="Dores">
          <Bullets items={asList(s.dores)} />
        </Field>
        <Field label="Oferta">
          <p className="font-semibold">{asText(offer.nome)}</p>
          <Bullets items={asList(offer.entregaveis)} />
          <p className="mt-1 text-xs text-zinc-500">Preço: {asText(offer.preco)} · Garantia/bónus: {asText(offer.bonus_ou_garantia)}</p>
        </Field>
      </div>

      <Field label="Objeções e respostas">
        <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {objections.map((o, i) => (
            <div key={i} className="py-2 first:pt-0 last:pb-0">
              <p className="font-semibold">“{asText(o.objecao)}”</p>
              <p className="text-zinc-600 dark:text-zinc-400">{asText(o.resposta)}</p>
            </div>
          ))}
          {!objections.length && <span className="text-zinc-400">—</span>}
        </div>
      </Field>

      <Field label="Mensagens para anúncios">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {asList(s.mensagens_chave).map((m, i) => (
            <p key={i} className="rounded-lg bg-zinc-50 dark:bg-zinc-800/60 p-2.5">{String(m)}</p>
          ))}
        </div>
      </Field>

      {/* Revisão e mercado (secundários, fechados por defeito) */}
      <details className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4" open={review.aprovado_para_o_admin === false}>
        <summary className="cursor-pointer text-sm font-bold text-zinc-900 dark:text-white">
          Revisão do Auditor de Qualidade —{' '}
          <span className={review.aprovado_para_o_admin ? 'text-emerald-700' : 'text-amber-700'}>
            {review.aprovado_para_o_admin ? 'sem bloqueios' : `${asList(review.correcoes_necessarias).length} ponto(s) a corrigir`}
          </span>
        </summary>
        <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
          <Field label="Correções sugeridas"><Bullets items={asList(review.correcoes_necessarias)} /></Field>
          <Field label="Factos a confirmar"><Bullets items={asList(review.factos_a_confirmar)} /></Field>
          <Field label="Pontos fortes"><Bullets items={asList(review.pontos_fortes)} /></Field>
          <Field label="Riscos legais"><Bullets items={asList(review.riscos_legais)} /></Field>
        </div>
      </details>
      <details className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4">
        <summary className="cursor-pointer text-sm font-bold text-zinc-900 dark:text-white">Leitura de mercado (Inteligência de Mercado)</summary>
        <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
          <Field label="Mercado" className="md:col-span-2">{asText(market.mercado)}</Field>
          <Field label="Lacunas e oportunidades"><Bullets items={asList(market.lacunas_e_oportunidades)} /></Field>
          <Field label="Como os concorrentes vendem"><Bullets items={asList(market.como_os_concorrentes_vendem)} /></Field>
          <Field label="Riscos"><Bullets items={asList(market.riscos)} /></Field>
          <Field label="Pesquisar a seguir"><Bullets items={asList(market.o_que_pesquisar_a_seguir)} /></Field>
        </div>
      </details>


      {(project.metadata.knowledge || []).length > 0 && (
        <Field label="Memória do projeto — o que aprovou e os agentes passam a seguir" className="bg-emerald-50/60 dark:bg-emerald-950/20">
          <Bullets items={(project.metadata.knowledge || []).map((k) => k.text)} />
        </Field>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Peças: geradas a partir da estratégia aprovada, revistas e aprovadas uma a uma */
/* -------------------------------------------------------------------------- */
const PIECE_GROUPS: Array<{ type: PieceItem['type'][]; label: string; agent: string }> = [
  { type: ['post'], label: 'Calendário de conteúdo', agent: 'marketing_seo' },
  { type: ['ad_meta', 'ad_google'], label: 'Anúncios A/B', agent: 'creative_director' },
  { type: ['email', 'whatsapp'], label: 'Mensagem de abordagem', agent: 'b2b_prospector' },
];

/** Arte do post: criar com IA, enviar a sua própria imagem, aplicar a logo, ver e escolher a que vai ser publicada. */
const ArtPanel: React.FC<{
  batchId: string;
  pieceId: string;
  art?: PieceArt;
  brand?: BrandKit;
  currency: string;
  disabled: boolean;
  carousel?: boolean;
  /** Textos a escrever sobre a imagem: um por slide (ou o gancho, num post de imagem única). */
  overlay?: Array<{ title: string; text?: string }>;
  onChanged: () => void;
}> = ({
  batchId,
  pieceId,
  art,
  brand,
  currency,
  overlay = [],
  disabled,
  carousel = false,
  onChanged,
}) => {
  const versions = art?.versions || [];
  const [view, setView] = useState<number>(art?.chosen ?? versions.length - 1);
  const [slide, setSlide] = useState(0);
  useEffect(() => setSlide(0), [view]);
  const [working, setWorking] = useState<null | 'ai' | 'upload' | 'logo' | 'text' | 'choose'>(null);
  const [feedback, setFeedback] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    setView(art?.chosen ?? (art?.versions.length || 0) - 1);
  }, [art?.chosen, art?.versions.length]);
  const aiCount = versions.filter((x) => !x.source || x.source === 'ai').length;
  const full = versions.length >= 12;

  const run = async (kind: 'ai' | 'upload' | 'logo' | 'text' | 'choose', fn: () => Promise<void>) => {
    setWorking(kind);
    try {
      await fn();
      onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setWorking(null);
    }
  };
  const create = () =>
    run('ai', async () => {
      const r = await generatePieceArt(batchId, pieceId, feedback.trim() || undefined);
      setFeedback('');
      showToast(
        r.slides > 1
          ? `Carrossel com ${r.slides} imagens pronto. Custo da direção de arte: ${money(r.cost_cents, currency)} (imagens gratuitas).`
          : `Arte pronta. Custo da direção de arte: ${money(r.cost_cents, currency)} (imagem gratuita).`,
        'success',
      );
    });
  // Num carrossel pode enviar várias imagens de uma vez: a primeira cria a versão, as outras juntam-se como slides.
  const upload = (files: File[]) =>
    run('upload', async () => {
      const list = files.slice(0, carousel ? 10 : 1);
      let target: number | undefined;
      for (const file of list) {
        const dataUrl = await fileToJpegDataUrl(file);
        const r = await uploadPieceArt(batchId, pieceId, dataUrl, 'upload', undefined, target);
        target = r.chosen;
      }
      showToast(list.length > 1 ? `Carrossel com ${list.length} imagens guardado e escolhido para este post.` : 'A sua imagem foi guardada e escolhida para este post.', 'success');
    });
  const applyLogo = (index: number) =>
    run('logo', async () => {
      if (!brand?.logo_url) throw new Error('Carregue primeiro a logo em "Identidade visual da empresa".');
      const src = versions[index].slides?.length ? versions[index].slides!.map((x) => x.url) : [versions[index].url];
      let target: number | undefined;
      for (const url of src) {
        const dataUrl = await composeWithLogo(url, brand.logo_url, brand.logo_position || 'bottom-right', brand.logo_scale || 0.18);
        const r = await uploadPieceArt(batchId, pieceId, dataUrl, 'logo', index, target);
        target = r.chosen;
      }
      showToast(src.length > 1 ? `Logo aplicada nas ${src.length} imagens do carrossel. A nova versão ficou escolhida.` : 'Logo aplicada. A nova versão ficou escolhida para publicar.', 'success');
    });
  // Escreve o título de cada slide (e o texto curto) sobre a imagem, no navegador. Cria uma versão nova e escolhe-a.
  const applyText = (index: number) =>
    run('text', async () => {
      if (!overlay.length) throw new Error('Este post não tem textos para escrever na imagem.');
      const src = versions[index].slides?.length ? versions[index].slides!.map((x) => x.url) : [versions[index].url];
      const accent = brand?.colors?.find((c) => /^#[0-9a-f]{6}$/i.test(c));
      let target: number | undefined;
      for (let i = 0; i < src.length; i++) {
        const o = i < overlay.length ? overlay[i] : { title: '', text: '' };
        const dataUrl = await composeWithText(src[i], {
          title: o.title,
          text: o.text,
          index: i + 1,
          total: src.length,
          accent,
          // A logo da empresa do projeto; sem ela, a da UmbuLab (versão de texto branco).
          logoUrl: brand?.logo_url || '/brand/umbulab-logo-dark.png',
          logoBackdrop: brand?.logo_url ? 'light' : 'dark',
        });
        const r = await uploadPieceArt(batchId, pieceId, dataUrl, 'text', index, target);
        target = r.chosen;
      }
      showToast(src.length > 1 ? `Textos escritos nas ${src.length} imagens do carrossel. A nova versão ficou escolhida.` : 'Texto escrito na imagem. A nova versão ficou escolhida para publicar.', 'success');
    });
  const choose = (index: number | null) => run('choose', () => choosePieceArt(batchId, pieceId, index).then(() => undefined));
  const remove = (index: number, slideIndex?: number) => {
    const what = slideIndex !== undefined ? `o slide ${slideIndex + 1} deste carrossel` : `a versão ${index + 1} da arte`;
    if (!window.confirm(`Apagar ${what}?`)) return;
    void run('choose', async () => {
      await removePieceArt(batchId, pieceId, index, slideIndex);
      if (slideIndex !== undefined) setSlide(Math.max(0, slideIndex - 1));
      else setView(Math.max(0, index - 1));
      showToast(slideIndex !== undefined ? 'Slide apagado.' : 'Versão apagada.', 'success');
    });
  };

  const fileInput = (
    <input
      ref={fileRef}
      type="file"
      accept="image/jpeg,image/png,image/webp"
      multiple={carousel}
      className="hidden"
      onChange={(e) => {
        const files = Array.from(e.target.files || []);
        e.target.value = '';
        if (files.length) void upload(files);
      }}
    />
  );
  const uploadButton = (
    <button
      type="button"
      disabled={disabled || !!working || full}
      onClick={() => fileRef.current?.click()}
      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-bold text-zinc-700 dark:border-zinc-700 dark:text-zinc-300 disabled:opacity-50"
    >
      {working === 'upload' ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />} {carousel ? 'Enviar minhas imagens' : 'Enviar minha imagem'}
    </button>
  );

  if (!versions.length) {
    return (
      <div className="space-y-2 rounded-lg bg-zinc-50 p-2.5 dark:bg-zinc-900/60">
        {fileInput}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={disabled || !!working}
            onClick={() => void create()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-umbu-primary px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
          >
            {working === 'ai' ? <Loader2 size={13} className="animate-spin" /> : <ImageIcon size={13} />} {carousel ? 'Criar carrossel com IA' : 'Criar arte com IA'}
          </button>
          {uploadButton}
        </div>
        <p className="text-[11px] text-zinc-500">
          {working === 'ai'
            ? carousel
              ? 'A Direção Criativa está a desenhar as imagens do carrossel (20 a 50 s)…'
              : 'A Direção Criativa está a desenhar a imagem (10 a 30 s)…'
            : carousel
              ? 'Este post é um carrossel: a IA cria 4 imagens em sequência (nas cores da sua marca, sem texto), ou envie as suas (até 10). Vê sempre antes de publicar.'
              : 'Crie a arte com IA (nas cores da sua marca, sem texto) ou envie uma imagem sua já pronta. Vê sempre antes de publicar.'}
        </p>
      </div>
    );
  }

  const idx = Math.min(Math.max(view, 0), versions.length - 1);
  const v = versions[idx];
  const slides = v.slides && v.slides.length > 1 ? v.slides : null;
  const sIdx = slides ? Math.min(slide, slides.length - 1) : 0;
  const shown = slides ? slides[sIdx] : v;
  const isChosen = art?.chosen === idx;
  const localOnly = /\/\/(127\.0\.0\.1|localhost)[:/]/.test(v.url);
  const sourceLabel = (v.source === 'upload' ? 'Imagem sua' : v.source === 'logo' ? 'Com logo' : 'IA') + (slides ? ` · carrossel ${slides.length}` : '');
  return (
    <div className="space-y-2">
      {fileInput}
      <div className="relative overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900">
        <img src={shown.url} alt={shown.description || v.description || 'Arte do post'} className="aspect-square w-full object-contain" loading="lazy" />
        {slides && (
          <>
            <button
              type="button"
              aria-label="Slide anterior"
              disabled={sIdx === 0}
              onClick={() => setSlide(sIdx - 1)}
              className="absolute left-1.5 top-1/2 -translate-y-1/2 rounded-full bg-black/55 p-1 text-white disabled:opacity-30"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              aria-label="Slide seguinte"
              disabled={sIdx === slides.length - 1}
              onClick={() => setSlide(sIdx + 1)}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full bg-black/55 p-1 text-white disabled:opacity-30"
            >
              <ChevronRight size={16} />
            </button>
            <span className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-bold text-white">
              {sIdx + 1}/{slides.length}
            </span>
          </>
        )}
        <div className="absolute left-2 top-2 flex gap-1">
          {isChosen && <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white">✓ Arte escolhida</span>}
          <span className="rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-bold text-white">{sourceLabel}</span>
        </div>
        {working && working !== 'choose' && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-xs font-bold text-white">
            <Loader2 size={16} className="mr-1.5 animate-spin" />
            {working === 'logo' ? 'A aplicar a logo…' : working === 'upload' ? 'A enviar a sua imagem…' : 'A criar nova versão…'}
          </div>
        )}
      </div>
      {slides && (
        <div className="flex flex-wrap gap-1.5 pr-1.5 pt-1.5">
          {slides.map((x, i) => (
            <div key={x.url} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setSlide(i)}
                className={`h-9 w-9 overflow-hidden rounded border-2 ${i === sIdx ? 'border-umbu-primary' : 'border-transparent opacity-70 hover:opacity-100'}`}
                title={x.description || `Slide ${i + 1}`}
              >
                <img src={x.url} alt={`Slide ${i + 1}`} className="h-full w-full object-cover" />
              </button>
              <button
                type="button"
                disabled={!!working}
                onClick={() => remove(idx, i)}
                aria-label={`Apagar slide ${i + 1}`}
                title="Apagar este slide"
                className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-white shadow disabled:opacity-50"
              >
                <X size={10} />
              </button>
            </div>
          ))}
        </div>
      )}
      {(slides ? shown.description || v.description : v.description) && <p className="text-[11px] text-zinc-500">{slides ? shown.description || v.description : v.description}</p>}
      {versions.length > 1 && (
        <div className="flex gap-1.5 overflow-x-auto pr-1.5 pt-1.5">
          {versions.map((x, i) => (
            <div key={x.url} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setView(i)}
              className={`h-12 w-12 shrink-0 overflow-hidden rounded-md border-2 ${i === idx ? 'border-umbu-primary' : 'border-transparent opacity-70 hover:opacity-100'}`}
              title={`Versão ${i + 1}${x.slides && x.slides.length > 1 ? ` (carrossel de ${x.slides.length})` : ''}${art?.chosen === i ? ' (escolhida)' : ''}`}
            >
              <img src={x.url} alt={`Versão ${i + 1}`} className="h-full w-full object-cover" />
            </button>
              <button
                type="button"
                disabled={!!working}
                onClick={() => remove(i)}
                aria-label={`Apagar versão ${i + 1}`}
                title="Apagar esta versão"
                className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-white shadow disabled:opacity-50"
              >
                <X size={10} />
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-1.5">
        {isChosen ? (
          <button type="button" disabled={!!working} onClick={() => void choose(null)} className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-bold text-zinc-700 dark:border-zinc-700 dark:text-zinc-300 disabled:opacity-50">
            Não usar esta arte
          </button>
        ) : (
          <button type="button" disabled={!!working} onClick={() => void choose(idx)} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">
            Usar esta arte
          </button>
        )}
        {v.source !== 'logo' && v.source !== 'text' && (
          <button
            type="button"
            disabled={disabled || !!working || full || !brand?.logo_url}
            onClick={() => void applyLogo(idx)}
            className="inline-flex items-center gap-1 rounded-lg border border-umbu-primary px-3 py-1.5 text-xs font-bold text-umbu-primary disabled:opacity-50 dark:border-umbu-neon dark:text-umbu-neon"
            title={brand?.logo_url ? 'Coloca a logo da empresa por cima desta imagem (nova versão)' : 'Carregue a logo em "Identidade visual da empresa"'}
          >
            <Stamp size={12} /> Aplicar logo
          </button>
        )}
        {v.source !== 'text' && v.source !== 'logo' && overlay.length > 0 && (
          <button
            type="button"
            disabled={disabled || !!working || full}
            onClick={() => void applyText(idx)}
            className="inline-flex items-center gap-1 rounded-lg border border-umbu-primary px-3 py-1.5 text-xs font-bold text-umbu-primary disabled:opacity-50 dark:border-umbu-neon dark:text-umbu-neon"
            title={carousel ? 'Escreve o título e o texto de cada slide por cima das imagens, com a logo no canto (nova versão).' : 'Escreve o gancho do post por cima da imagem, com a logo no canto (nova versão).'}
          >
            {working === 'text' ? <Loader2 size={12} className="animate-spin" /> : <Type size={12} />} Escrever textos na imagem
          </button>
        )}
        {uploadButton}
      </div>
      <div className="flex flex-wrap gap-1.5">
        <input
          className="min-w-0 flex-1 basis-full rounded-lg border border-zinc-300 px-2 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
          placeholder="Pedido para a próxima arte da IA (opcional), ex.: mais clara, sem pessoas"
          value={feedback}
          maxLength={300}
          onChange={(e) => setFeedback(e.target.value)}
        />
        <button
          type="button"
          disabled={disabled || !!working || aiCount >= 6 || full}
          onClick={() => void create()}
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-bold text-zinc-700 dark:border-zinc-700 dark:text-zinc-300 disabled:opacity-50"
          title={aiCount >= 6 ? 'Limite de 6 artes da IA por post' : undefined}
        >
          <Sparkles size={12} /> {carousel ? 'Gerar outro carrossel com IA' : 'Gerar outra com IA'}
        </button>
      </div>
      {!brand?.logo_url && <p className="text-[11px] text-zinc-500">Dica: carregue a logo em "Identidade visual da empresa" (no topo das peças) para a aplicar nas artes.</p>}
      {localOnly && <p className="text-[11px] text-amber-700 dark:text-amber-300">Teste local: a imagem só fica acessível ao Instagram/Facebook quando o sistema estiver em produção.</p>}
    </div>
  );
};

/** Identidade visual do projeto: logo, cores e estilo. A IA usa as cores e o estilo; a logo é aplicada por cima da arte. */
const BrandPanel: React.FC<{ project: ProjectRecord; onChanged: () => void }> = ({ project, onChanged }) => {
  const brand = project.metadata.brand || {};
  const [open, setOpen] = useState(!brand.logo_url && !(brand.colors || []).length);
  const [colors, setColors] = useState<string[]>(brand.colors?.length ? brand.colors : ['#0f766e']);
  const [style, setStyle] = useState(brand.style || '');
  const [position, setPosition] = useState<NonNullable<BrandKit['logo_position']>>(brand.logo_position || 'bottom-right');
  const [scale, setScale] = useState(brand.logo_scale || 0.18);
  const [logoData, setLogoData] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const logoRef = useRef<HTMLInputElement>(null);
  const preview = logoData || brand.logo_url || null;

  const save = async (removeLogo = false) => {
    setSaving(true);
    try {
      await saveBrand(project.id, { colors, style, logo_position: position, logo_scale: scale, logo_base64: removeLogo ? undefined : logoData || undefined, remove_logo: removeLogo });
      setLogoData(null);
      showToast(removeLogo ? 'Logo removida.' : 'Identidade visual guardada. As próximas artes da IA já usam estas cores.', 'success');
      onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-xl border border-zinc-200 dark:border-zinc-800">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center gap-3 p-3 text-left">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-zinc-200 bg-white dark:border-zinc-700">
          {brand.logo_url ? <img src={brand.logo_url} alt="Logo" className="max-h-full max-w-full object-contain" /> : <Palette size={18} className="text-zinc-400" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-extrabold text-zinc-900 dark:text-white">Identidade visual da empresa</p>
          <p className="text-xs text-zinc-500">
            {brand.logo_url || (brand.colors || []).length ? 'Logo e cores aplicadas às artes dos posts.' : 'Carregue a logo e as cores para as artes terem a cara da empresa.'}
          </p>
        </div>
        <div className="flex gap-1">
          {(brand.colors || []).map((c) => (
            <span key={c} className="h-5 w-5 rounded-full border border-white shadow" style={{ backgroundColor: c }} />
          ))}
        </div>
        <ChevronDown size={16} className={`shrink-0 text-zinc-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="grid gap-4 border-t border-zinc-100 p-4 dark:border-zinc-800 md:grid-cols-[180px_1fr]">
          <div className="space-y-2">
            <div className="flex aspect-square items-center justify-center overflow-hidden rounded-lg border border-dashed border-zinc-300 bg-[repeating-conic-gradient(#f4f4f5_0_25%,#fff_0_50%)] bg-[length:16px_16px] p-3 dark:border-zinc-700">
              {preview ? <img src={preview} alt="Logo" className="max-h-full max-w-full object-contain" /> : <span className="text-xs text-zinc-400">Sem logo</span>}
            </div>
            <input
              ref={logoRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                try {
                  setLogoData(await logoFileToPngDataUrl(f));
                } catch (err) {
                  showToast(err instanceof Error ? err.message : String(err), 'error');
                }
              }}
            />
            <button type="button" onClick={() => logoRef.current?.click()} className="w-full rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-bold text-zinc-700 dark:border-zinc-700 dark:text-zinc-300">
              {preview ? 'Trocar logo' : 'Carregar logo'}
            </button>
            {brand.logo_url && !logoData && (
              <button type="button" disabled={saving} onClick={() => void save(true)} className="w-full text-[11px] font-semibold text-zinc-500 hover:text-red-600">
                Remover logo
              </button>
            )}
            <p className="text-[11px] text-zinc-500">PNG com fundo transparente fica melhor.</p>
          </div>
          <div className="space-y-3">
            <div>
              <p className="mb-1 text-xs font-bold text-zinc-700 dark:text-zinc-300">Cores da marca (até 4)</p>
              <div className="flex flex-wrap items-center gap-2">
                {colors.map((c, i) => (
                  <div key={i} className="flex items-center gap-1 rounded-lg border border-zinc-200 px-1.5 py-1 dark:border-zinc-700">
                    <input type="color" value={c} onChange={(e) => setColors(colors.map((x, j) => (j === i ? e.target.value : x)))} className="h-6 w-8 cursor-pointer border-0 bg-transparent p-0" />
                    <span className="font-mono text-[11px] text-zinc-600 dark:text-zinc-400">{c}</span>
                    {colors.length > 1 && (
                      <button type="button" onClick={() => setColors(colors.filter((_, j) => j !== i))} className="text-zinc-400 hover:text-red-600" aria-label="Remover cor">
                        <X size={12} />
                      </button>
                    )}
                  </div>
                ))}
                {colors.length < 4 && (
                  <button type="button" onClick={() => setColors([...colors, '#f59e0b'])} className="rounded-lg border border-dashed border-zinc-300 px-2 py-1 text-xs font-bold text-zinc-500 dark:border-zinc-700">
                    + cor
                  </button>
                )}
              </div>
            </div>
            <div>
              <p className="mb-1 text-xs font-bold text-zinc-700 dark:text-zinc-300">Estilo das imagens</p>
              <input
                className="w-full rounded-lg border border-zinc-300 px-2 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                placeholder="ex.: moderno e luminoso, tons de madeira, pessoas reais da região, nada de luxo"
                value={style}
                maxLength={300}
                onChange={(e) => setStyle(e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                Posição da logo
                <select
                  value={position}
                  onChange={(e) => setPosition(e.target.value as NonNullable<BrandKit['logo_position']>)}
                  className="mt-1 w-full rounded-lg border border-zinc-300 px-2 py-1.5 text-xs font-normal dark:border-zinc-700 dark:bg-zinc-900"
                >
                  <option value="bottom-right">Canto inferior direito</option>
                  <option value="bottom-left">Canto inferior esquerdo</option>
                  <option value="top-right">Canto superior direito</option>
                  <option value="top-left">Canto superior esquerdo</option>
                </select>
              </label>
              <label className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                Tamanho da logo ({Math.round(scale * 100)}% da largura)
                <input type="range" min={0.08} max={0.35} step={0.01} value={scale} onChange={(e) => setScale(Number(e.target.value))} className="mt-2 w-full" />
              </label>
            </div>
            <p className="text-[11px] text-zinc-500">
              Como funciona: a IA usa as cores e o estilo ao criar cada arte e deixa um canto livre. A logo verdadeira é colocada por cima com o botão "Aplicar logo"
              (a IA não desenha logos, porque sairiam deformadas).
            </p>
            <button
              type="button"
              disabled={saving}
              onClick={() => void save()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-umbu-primary px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
            >
              {saving ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />} Guardar identidade visual
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

/** Editor do texto de um post: o admin corrige o que a IA escreveu antes de aprovar ou publicar. */
const PieceEditor: React.FC<{ batchId: string; piece: PieceItem; onClose: () => void; onSaved: () => void }> = ({ batchId, piece, onClose, onSaved }) => {
  const d = piece.details as Record<string, unknown>;
  const [gancho, setGancho] = useState(typeof d.gancho === 'string' ? d.gancho : '');
  const [body, setBody] = useState(piece.body);
  const [cta, setCta] = useState(typeof d.cta === 'string' ? d.cta : '');
  const [tags, setTags] = useState(Array.isArray(d.hashtags) ? (d.hashtags as string[]).join(' ') : '');
  const [slides, setSlides] = useState<Array<{ titulo: string; texto: string }>>(
    Array.isArray(d.slides) ? (d.slides as Array<{ titulo?: string; texto?: string }>).map((x) => ({ titulo: String(x.titulo || ''), texto: String(x.texto || '') })) : [],
  );
  const [saving, setSaving] = useState(false);
  const input = 'w-full rounded-lg border border-zinc-300 px-2 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900';
  const label = 'mb-0.5 flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-zinc-500';
  const save = async () => {
    setSaving(true);
    try {
      await editPiece(batchId, piece.id, { gancho, body, cta, hashtags: tags, slides: slides.length ? slides : undefined });
      showToast('Texto do post guardado.', 'success');
      onSaved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="mt-2 space-y-2 rounded-lg border border-umbu-primary/40 bg-white p-3 dark:border-umbu-neon/40 dark:bg-zinc-950">
      <div>
        <label className={label} htmlFor={`ed-g-${piece.id}`}>
          Gancho (1.ª frase) <HelpTip text="A primeira frase do post: é o que aparece antes do 'ver mais'. Curta e concreta, para fazer parar quem está a ver." />
        </label>
        <input id={`ed-g-${piece.id}`} className={input} value={gancho} maxLength={220} onChange={(e) => setGancho(e.target.value)} />
      </div>
      <div>
        <label className={label} htmlFor={`ed-b-${piece.id}`}>
          Texto <HelpTip text="O corpo do post. Ao publicar, o link de afiliado e o aviso de comissão são juntados automaticamente no fim: não precisa de os escrever." />
        </label>
        <textarea id={`ed-b-${piece.id}`} className={input} rows={5} value={body} maxLength={2000} onChange={(e) => setBody(e.target.value)} />
        <p className="text-right text-[11px] text-zinc-500">{body.length}/2000</p>
      </div>
      <div>
        <label className={label} htmlFor={`ed-c-${piece.id}`}>
          Chamada para ação <HelpTip text="O que quer que a pessoa faça a seguir. Num produto de afiliado, prefira 'Veja o programa completo no link' a 'Envie uma mensagem'." />
        </label>
        <input id={`ed-c-${piece.id}`} className={input} value={cta} maxLength={200} onChange={(e) => setCta(e.target.value)} />
      </div>
      <div>
        <label className={label} htmlFor={`ed-h-${piece.id}`}>
          Hashtags <HelpTip text="Separadas por espaço. O # é acrescentado se faltar. Máximo 15; 3 a 5 relevantes funcionam melhor." />
        </label>
        <input id={`ed-h-${piece.id}`} className={input} value={tags} onChange={(e) => setTags(e.target.value)} />
      </div>
      {slides.length > 0 && (
        <div className="space-y-1.5">
          <p className={label}>
            Slides do carrossel <HelpTip text="Título (curto, vai em letra grande na imagem) e texto de apoio de cada slide. Depois de mudar, use 'Escrever textos na imagem' para gerar a nova versão." />
          </p>
          {slides.map((sl, i) => (
            <div key={i} className="grid gap-1 sm:grid-cols-[1fr_1.4fr]">
              <input
                aria-label={`Título do slide ${i + 1}`}
                className={input}
                value={sl.titulo}
                maxLength={90}
                placeholder={`Slide ${i + 1}: título`}
                onChange={(e) => setSlides(slides.map((x, j) => (j === i ? { ...x, titulo: e.target.value } : x)))}
              />
              <input
                aria-label={`Texto do slide ${i + 1}`}
                className={input}
                value={sl.texto}
                maxLength={160}
                placeholder="Texto de apoio"
                onChange={(e) => setSlides(slides.map((x, j) => (j === i ? { ...x, texto: e.target.value } : x)))}
              />
            </div>
          ))}
        </div>
      )}
      <div className="flex gap-1.5">
        <button type="button" disabled={saving} onClick={() => void save()} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">
          {saving && <Loader2 size={12} className="animate-spin" />} Guardar texto
        </button>
        <button type="button" disabled={saving} onClick={onClose} className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-bold text-zinc-700 dark:border-zinc-700 dark:text-zinc-300">
          Cancelar
        </button>
      </div>
    </div>
  );
};

const PieceCard: React.FC<{
  piece: PieceItem;
  decision?: 'approved' | 'rejected';
  busy: boolean;
  onDecide: (d: 'approved' | 'rejected') => void;
  published?: Array<{ target: 'facebook' | 'instagram'; url: string | null; at: string }>;
  canPublish?: boolean;
  onPublish?: (target: 'facebook' | 'instagram', imageUrl?: string) => void;
  batchId?: string;
  art?: PieceArt;
  brand?: BrandKit;
  currency?: string;
  onChanged?: () => void;
}> = ({ piece, decision, busy, onDecide, published = [], canPublish = false, onPublish, batchId, art, brand, currency = 'EUR', onChanged }) => {
  const d = piece.details as Record<string, unknown>;
  const [editing, setEditing] = useState(false);
  const [igImage, setIgImage] = useState('');
  const [showIg, setShowIg] = useState(false);
  const chosenArt = art && art.chosen != null ? art.versions[art.chosen] : undefined;
  const isCarousel = /carross?el|carousel/i.test(String(d.formato || '') || piece.title);
  const artTag = chosenArt ? (chosenArt.slides && chosenArt.slides.length > 1 ? ` (carrossel de ${chosenArt.slides.length})` : ' (com arte)') : '';
  // Em teste local a arte fica em 127.0.0.1: a Meta não a consegue ir buscar.
  const artLocal = Boolean(chosenArt && /\/\/(127\.0\.0\.1|localhost)[:/]/.test(chosenArt.url));
  const issues = [...piece.limit_issues, ...(piece.audit && !piece.audit.ok ? piece.audit.issues : [])];
  const copy = async () => {
    const slideText = Array.isArray(d.slides) ? (d.slides as Array<{ titulo?: string; texto?: string }>).map((sl, i) => `Slide ${i + 1}: ${sl.titulo || ''}${sl.texto ? ` — ${sl.texto}` : ''}`).join('\n') : '';
    const text = [d.titulo, d.gancho, piece.body, Array.isArray(d.hashtags) ? (d.hashtags as string[]).join(' ') : '', d.cta, slideText].filter(Boolean).join('\n\n');
    try {
      await navigator.clipboard.writeText(String(text));
      showToast('Texto copiado.', 'success');
    } catch {
      showToast('Não foi possível copiar.', 'error');
    }
  };
  return (
    <div
      className={`flex flex-col rounded-xl border p-4 ${
        decision === 'approved'
          ? 'border-emerald-300 bg-emerald-50/50 dark:border-emerald-900 dark:bg-emerald-950/20'
          : decision === 'rejected'
            ? 'border-zinc-200 opacity-60 dark:border-zinc-800'
            : 'border-zinc-200 dark:border-zinc-800'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">{piece.channel}</p>
          <p className="text-sm font-bold text-zinc-900 dark:text-white">{piece.title}</p>
        </div>
        {piece.audit && (
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${issues.length ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'}`}>
            {issues.length ? 'Rever' : 'Auditor OK'}
          </span>
        )}
      </div>
      <div className="mt-2 flex-1 space-y-2 text-sm text-zinc-800 dark:text-zinc-200">
        {typeof d.titulo === 'string' && d.titulo && (
          <p className="font-semibold">
            {d.titulo} <span className="text-[11px] font-normal text-zinc-500">({String(d.titulo).length}/40)</span>
          </p>
        )}
        {typeof d.gancho === 'string' && d.gancho && <p className="font-semibold">{d.gancho}</p>}
        {piece.type === 'ad_google' ? (
          <div className="space-y-1">
            {((d.titulos as string[]) || []).map((t, i) => (
              <p key={i} className="font-semibold text-sky-800 dark:text-sky-300">
                {t} <span className="text-[11px] font-normal text-zinc-500">({t.length}/30)</span>
              </p>
            ))}
            {((d.descricoes as string[]) || []).map((t, i) => (
              <p key={i}>
                {t} <span className="text-[11px] text-zinc-500">({t.length}/90)</span>
              </p>
            ))}
          </div>
        ) : (
          <p className="whitespace-pre-line">
            {piece.body}
            {piece.type === 'ad_meta' && <span className="text-[11px] text-zinc-500"> ({piece.body.length}/125)</span>}
          </p>
        )}
        {Array.isArray(d.hashtags) && (d.hashtags as string[]).length > 0 && <p className="text-xs text-sky-700 dark:text-sky-300">{(d.hashtags as string[]).join(' ')}</p>}
        {typeof d.cta === 'string' && d.cta && <p className="text-xs font-semibold text-umbu-primary dark:text-umbu-neon">Chamada: {d.cta}</p>}
        {(typeof d.pilar === 'string' && d.pilar) || (typeof d.tipo_gancho === 'string' && d.tipo_gancho) ? (
          <p className="text-[11px] text-zinc-500">
            {d.pilar ? `Pilar: ${String(d.pilar)}` : ''}
            {d.pilar && d.tipo_gancho ? ' · ' : ''}
            {d.tipo_gancho ? `Gancho: ${String(d.tipo_gancho)}` : ''}
          </p>
        ) : null}
        {Array.isArray(d.slides) && (d.slides as Array<{ titulo?: string; texto?: string }>).length > 0 && (
          <div className="rounded-lg bg-zinc-50 p-2 dark:bg-zinc-900/60">
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-zinc-500">
              Texto dos slides{typeof d.estrutura === 'string' && d.estrutura ? ` · ${d.estrutura}` : ''}
            </p>
            <ol className="space-y-0.5 text-xs">
              {(d.slides as Array<{ titulo?: string; texto?: string }>).map((sl, i) => (
                <li key={i}>
                  <span className="font-semibold">{i + 1}. {sl.titulo}</span>
                  {sl.texto ? <span className="text-zinc-600 dark:text-zinc-400"> {sl.texto}</span> : null}
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
      {editing && batchId && onChanged && (
        <PieceEditor
          batchId={batchId}
          piece={piece}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            onChanged();
          }}
        />
      )}
      {issues.length > 0 && !editing && (
        <ul className="mt-2 space-y-0.5 rounded-lg bg-amber-50 p-2 text-[11px] text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          {issues.map((x, i) => (
            <li key={i}>• {x}</li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {decision ? (
          <span className={`text-xs font-bold ${decision === 'approved' ? 'text-emerald-700 dark:text-emerald-300' : 'text-zinc-500'}`}>{decision === 'approved' ? '✓ Aprovada' : 'Rejeitada'}</span>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={() => onDecide('approved')} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">
              Aprovar
            </button>
            <button type="button" disabled={busy} onClick={() => onDecide('rejected')} className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-bold text-zinc-700 dark:border-zinc-700 dark:text-zinc-300 disabled:opacity-50">
              Rejeitar
            </button>
          </>
        )}
        {piece.type === 'post' && batchId && onChanged && published.length === 0 && !editing && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setEditing(true)}
            title="Mudar o gancho, o texto, a chamada, as hashtags ou os slides antes de publicar. Não gasta IA."
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-bold text-zinc-700 dark:border-zinc-700 dark:text-zinc-300 disabled:opacity-50"
          >
            Editar texto
          </button>
        )}
        <button type="button" onClick={() => void copy()} className="ml-auto rounded-lg px-2 py-1 text-xs font-semibold text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800">
          Copiar
        </button>
      </div>
      {decision === 'approved' && piece.type === 'post' && (
        <div className="mt-3 space-y-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
          {published.map((p, i) => (
            <p key={i} className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              ✓ Publicado no {p.target === 'facebook' ? 'Facebook' : 'Instagram'} em {new Date(p.at).toLocaleString('pt-PT')}{' '}
              {p.url && (
                <a href={p.url} target="_blank" rel="noreferrer" className="underline">
                  ver post
                </a>
              )}
            </p>
          ))}
          {batchId && onChanged && (
            <ArtPanel
              batchId={batchId}
              pieceId={piece.id}
              art={art}
              brand={brand}
              currency={currency}
              disabled={busy}
              carousel={isCarousel}
              overlay={
                Array.isArray(d.slides) && (d.slides as unknown[]).length
                  ? (d.slides as Array<{ titulo?: string; texto?: string }>).map((x) => ({ title: String(x.titulo || ''), text: String(x.texto || '') })).filter((x) => x.title)
                  : typeof d.gancho === 'string' && d.gancho
                    ? [{ title: d.gancho }]
                    : []
              }
              onChanged={onChanged}
            />
          )}
          {canPublish ? (
            <>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" disabled={busy || artLocal} onClick={() => onPublish?.('facebook')} className="rounded-lg bg-[#1877F2] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">
                  Publicar no Facebook{artTag}
                </button>
                <button
                  type="button"
                  disabled={busy || artLocal}
                  onClick={() => (chosenArt ? onPublish?.('instagram') : setShowIg((v) => !v))}
                  className="rounded-lg bg-gradient-to-r from-fuchsia-600 to-orange-500 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                >
                  Publicar no Instagram{artTag}
                </button>
              </div>
              {showIg && !chosenArt && (
                <div className="flex flex-wrap gap-1.5">
                  <input
                    className="min-w-0 flex-1 rounded-lg border border-zinc-300 px-2 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                    placeholder="Link https da imagem (JPEG)"
                    value={igImage}
                    onChange={(e) => setIgImage(e.target.value)}
                  />
                  <button type="button" disabled={busy || !igImage.startsWith('https://')} onClick={() => onPublish?.('instagram', igImage)} className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">
                    Publicar
                  </button>
                </div>
              )}
              {artLocal && (
                <p className="rounded-lg bg-amber-50 p-2 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                  Esta arte está só no seu computador (teste local) e a Meta não a consegue ler. Com imagem, a publicação funciona em produção. Para testar
                  agora, clique em "Não usar esta arte" e publique só o texto no Facebook.
                </p>
              )}
              <p className="text-[11px] text-zinc-500">
                Publica de verdade na sua conta, depois de confirmar. O Instagram exige uma imagem: escolha uma arte acima ou cole o link de uma imagem sua.
              </p>
            </>
          ) : (
            <p className="text-[11px] text-zinc-500">Ligue o Instagram/Facebook (coluna da esquerda) para publicar esta peça.</p>
          )}
        </div>
      )}
    </div>
  );
};

const PiecesFolder: React.FC<{ project: ProjectRecord; onChanged: () => void }> = ({ project, onChanged }) => {
  const [busy, setBusy] = useState(false);
  const cur = project.currency_code;
  const approved = project.metadata.strategy?.status === 'approved';
  const batch = (project.piece_batches || [])[0];
  const [metaConnected, setMetaConnected] = useState(false);
  const [metaLabel, setMetaLabel] = useState('');

  useEffect(() => {
    void getMetaStatus()
      .then((s) => {
        setMetaConnected(Boolean(s.connection));
        const p = s.connection?.pages[0];
        setMetaLabel(p ? `${p.name}${p.instagram?.username ? ` / @${p.instagram.username}` : ''}` : '');
      })
      .catch(() => setMetaConnected(false));
  }, []);

  const publish = async (pieceId: string, target: 'facebook' | 'instagram', imageUrl?: string) => {
    if (!batch) return;
    const where = target === 'facebook' ? `na Página do Facebook (${metaLabel})` : `no Instagram (${metaLabel})`;
    if (!window.confirm(`Publicar esta peça ${where}? A publicação é pública e imediata.`)) return;
    setBusy(true);
    try {
      const r = await publishPiece(batch.id, pieceId, target, imageUrl);
      showToast(`Publicado no ${target === 'facebook' ? 'Facebook' : 'Instagram'}.${r.url ? ' Link guardado na peça.' : ''}`, 'success');
      onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const generate = async () => {
    setBusy(true);
    try {
      const r = await generateProjectPieces(project.id);
      showToast(`${r.pieces} peças prontas (${r.code}). Custo real: ${money(r.cost_cents, cur)}.`, 'success');
      onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };
  const decide = async (pieceId: string | '*', d: 'approved' | 'rejected') => {
    if (!batch) return;
    setBusy(true);
    try {
      await decidePiece(batch.id, pieceId, d);
      onChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!batch) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700 p-8 text-center">
        <Sparkles className="text-umbu-primary" />
        <p className="max-w-lg text-sm text-zinc-600 dark:text-zinc-400">
          A partir da estratégia aprovada, o Marketing e SEO cria o calendário de posts, a Direção Criativa escreve os anúncios A/B, o Prospetor B2B escreve a
          mensagem de abordagem e o Auditor revê cada peça. Nada é publicado: aprova peça a peça.
        </p>
        <button type="button" disabled={busy || !approved} onClick={() => void generate()} className="inline-flex items-center gap-1.5 rounded-xl bg-umbu-primary px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />} Gerar peças
        </button>
        {busy && <p className="text-xs text-zinc-500">4 especialistas a trabalhar (cerca de 20–40 s)…</p>}
        {!approved && <p className="text-xs text-amber-700">Aprove primeiro o documento base na etapa Estratégia.</p>}
      </div>
    );
  }

  const pending = batch.items.filter((p) => !batch.decisions[p.id]).length;
  const approvedCount = batch.items.filter((p) => batch.decisions[p.id]?.decision === 'approved').length;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-zinc-500">
          {batch.code} · {new Date(batch.created_at).toLocaleString('pt-PT')} · custo {money(batch.total_cents, cur)} · {approvedCount} aprovada(s), {pending} por decidir
        </p>
        <div className="flex gap-2">
          {pending > 0 && (
            <button type="button" disabled={busy} onClick={() => void decide('*', 'approved')} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">
              <CheckCircle2 size={13} /> Aprovar todas
            </button>
          )}
          <button type="button" disabled={busy || !approved} onClick={() => void generate()} className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 dark:border-zinc-700 px-3 py-1.5 text-xs font-bold disabled:opacity-50">
            {busy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} Gerar novas peças
          </button>
        </div>
      </div>

      <BrandPanel project={project} onChanged={onChanged} />

      {PIECE_GROUPS.map((g) => {
        const items = batch.items.filter((p) => g.type.includes(p.type));
        if (!items.length) return null;
        return (
          <section key={g.label} className="space-y-2">
            <h4 className="flex items-baseline gap-2 text-sm font-extrabold text-zinc-900 dark:text-white">
              {g.label}
              <span className="text-xs font-normal text-zinc-500">
                {AGENT_NAMES[g.agent]} · {money(batch.cost_by_agent[g.agent] || 0, cur)}
              </span>
            </h4>
            <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-3">
              {items.map((p) => (
                <PieceCard
                  key={p.id}
                  piece={p}
                  decision={batch.decisions[p.id]?.decision}
                  busy={busy}
                  onDecide={(d) => void decide(p.id, d)}
                  published={batch.publications?.[p.id] || []}
                  canPublish={metaConnected}
                  onPublish={(t, img) => void publish(p.id, t, img)}
                  batchId={batch.id}
                  art={batch.art?.[p.id]}
                  brand={project.metadata.brand}
                  currency={cur}
                  onChanged={onChanged}
                />
              ))}
            </div>
          </section>
        );
      })}

      <details className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-4">
        <summary className="cursor-pointer text-sm font-bold text-zinc-900 dark:text-white">Registo de trabalho dos agentes (custo de cada etapa)</summary>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-zinc-500">
                <th className="py-1 pr-2">Etapa</th>
                <th className="pr-2">Especialista</th>
                <th className="pr-2">Lote</th>
                <th className="text-right">Custo</th>
              </tr>
            </thead>
            <tbody>
              {project.pieces.map((p) => (
                <tr key={p.task_id} className="border-t border-zinc-100 dark:border-zinc-800">
                  <td className="py-1.5 pr-2">{p.title}</td>
                  <td className="pr-2">{AGENT_NAMES[p.agent] || p.agent}</td>
                  <td className="pr-2 text-xs text-zinc-500">{p.mission_code}</td>
                  <td className="text-right tabular-nums">{money(p.cost_cents, cur)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Detalhe do projeto                                                          */
/* -------------------------------------------------------------------------- */
const ProjectDetail: React.FC<{ project: ProjectRecord; onChanged: () => void }> = ({ project, onChanged }) => {
  const m = project.metadata;
  const [step, setStep] = useState<StepKey>(m.strategy ? 'estrategia' : m.briefing.completed_at ? 'estrategia' : 'briefing');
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
      setStep('plano');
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
    <article className={`${card} p-5 sm:p-6 space-y-5`}>
      {/* Cabeçalho */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wider text-umbu-primary dark:text-umbu-neon">{project.code}</p>
          <h3 className="text-2xl font-extrabold tracking-tight text-zinc-900 dark:text-white">{project.title}</h3>
          <p className="text-sm text-zinc-500">{m.subject.type === 'own' ? 'Projeto próprio' : `${m.subject.type === 'lead' ? 'Lead' : 'Produto'}: ${m.subject.title}`}</p>
        </div>
        <div className="w-full sm:w-64">
          <div className="flex items-center justify-between text-xs font-bold text-zinc-700 dark:text-zinc-300">
            <span className="flex items-center gap-1"><Wallet size={13} /> IA gasta</span>
            <span>
              {money(project.spent_cents, cur)} / {cap == null ? 'sem teto' : money(cap, cur)}
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full rounded-full bg-zinc-100 dark:bg-zinc-800" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className={`h-2 rounded-full ${pct >= 90 ? 'bg-red-500' : pct >= 70 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${Math.max(pct, 2)}%` }} />
          </div>
        </div>
      </header>

      <Stepper project={project} active={step} onSelect={setStep} />

      {step === 'briefing' && (
        <div className="space-y-4">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">Antes de qualquer trabalho, o Diretor de Operações faz 3 perguntas, como uma agência faria.</p>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {m.briefing.questions.map((q, i) => (
              <label key={q.key} className="block space-y-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3">
                <span className="text-sm font-bold text-zinc-900 dark:text-white">
                  {i + 1}. {q.question}
                </span>
                <textarea rows={4} className={inputCls} placeholder={q.hint} value={answers[q.key] || ''} onChange={(e) => setAnswers((a) => ({ ...a, [q.key]: e.target.value }))} />
              </label>
            ))}
          </div>
          <button type="button" disabled={busy} onClick={() => void sendBriefing()} className="inline-flex items-center gap-1.5 rounded-xl bg-umbu-primary px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">
            {busy ? <Loader2 size={15} className="animate-spin" /> : <ArrowRight size={15} />} {m.briefing.completed_at ? 'Atualizar plano' : 'Enviar ao Diretor'}
          </button>
        </div>
      )}

      {step === 'plano' &&
        (m.plan ? (
          <div className="space-y-3">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">{m.plan.summary}</p>
            <ol className="grid grid-cols-1 lg:grid-cols-3 gap-3">
              {m.plan.steps.map((s) => (
                <li key={s.order} className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-3">
                  <p className="flex items-center gap-2 text-sm font-bold text-zinc-900 dark:text-white">
                    <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[11px] ${s.status === 'done' ? 'bg-emerald-600 text-white' : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'}`}>
                      {s.status === 'done' ? '✓' : s.order}
                    </span>
                    {s.title}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-umbu-primary dark:text-umbu-neon">{AGENT_NAMES[s.agent_key] || s.agent_key}</p>
                  <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{s.deliverable}</p>
                  {(s.requires || s.status === 'waiting_approval') && (
                    <p className="mt-2 rounded-lg bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                      {s.requires ? `Precisa: ${s.requires}` : 'Só com a sua aprovação'}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <p className="text-sm text-zinc-500">O plano aparece depois de responder ao briefing.</p>
        ))}

      {step === 'estrategia' && <StrategyFolder project={project} onChanged={onChanged} />}

      {step === 'pecas' && <PiecesFolder project={project} onChanged={onChanged} />}

      {step === 'campanhas' && (
        <div className="space-y-3">
          {project.campaigns.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 p-3 text-sm">
              <span>
                <strong>{c.code}</strong> · {c.title}
              </span>
              <span className="flex items-center gap-2">
                <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-bold dark:bg-zinc-800">
                  {c.publication_state === 'approved_not_published' ? 'Aprovada (não publicada)' : c.publication_state === 'rejected' ? 'Rejeitada' : 'Aguarda aprovação'}
                </span>
                <button
                  type="button"
                  className="text-xs font-bold text-umbu-primary underline"
                  onClick={() =>
                    setSearchParams((prev) => {
                      const n = new URLSearchParams(prev);
                      n.set('section', 'ab_campaigns');
                      n.set('campaign', c.code);
                      return n;
                    })
                  }
                >
                  Abrir
                </button>
              </span>
            </div>
          ))}
          {m.subject.opportunity_id ? (
            <GenerateCampaignForm opportunityId={m.subject.opportunity_id} kind={m.subject.type === 'product' ? 'product' : 'lead'} projectId={project.id} onGenerated={() => onChanged()} />
          ) : (
            <p className="rounded-xl bg-zinc-50 dark:bg-zinc-800/50 p-3 text-sm text-zinc-600 dark:text-zinc-400">
              Projeto próprio: as campanhas passam a sair do documento base aprovado (próxima etapa). Para projetos ligados a um lead ou produto, a campanha já pode
              ser gerada aqui.
            </p>
          )}
        </div>
      )}

      {step === 'custos' && (
        <div className="space-y-4 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="IA gasta">
              <p className="text-xl font-extrabold">{money(project.spent_cents, cur)}</p>
            </Field>
            <Field label="Teto de IA">
              <p className="text-xl font-extrabold">{cap == null ? 'sem teto' : money(cap, cur)}</p>
            </Field>
            <Field label="Anúncios (previsto / gasto)">
              <p className="text-xl font-extrabold">{money(m.budget.ad_budget_cents, cur)}</p>
              <p className="text-xs text-zinc-500">gasto real: 0 (nada ativado)</p>
            </Field>
          </div>
          <p className="text-zinc-600 dark:text-zinc-400">Cada peça mostra quanto custou. Uma nova peça só avança se couber no teto de IA; os anúncios só gastam depois da sua aprovação.</p>
          <div className="flex flex-wrap items-end gap-2">
            <label className="space-y-1">
              <span className="text-xs font-bold">Teto de IA ({cur})</span>
              <input className={inputCls} inputMode="decimal" value={capInput} onChange={(e) => setCapInput(e.target.value)} />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-bold">Anúncios / mês ({cur})</span>
              <input className={inputCls} inputMode="decimal" value={adInput} onChange={(e) => setAdInput(e.target.value)} />
            </label>
            <button type="button" disabled={busy} onClick={() => void saveBudget()} className="rounded-xl bg-umbu-primary px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
              Guardar
            </button>
          </div>
        </div>
      )}
    </article>
  );
};


/** Resumo do projeto selecionado (coluna esquerda): próxima ação, gastos e memória. */
const ProjectSummary: React.FC<{ project: ProjectRecord }> = ({ project }) => {
  const st = stepState(project);
  const m = project.metadata;
  const next =
    st.briefing !== 'done'
      ? 'Responder às 3 perguntas do briefing'
      : st.estrategia === 'attention'
        ? 'Aprovar ou rejeitar o documento base'
        : st.estrategia !== 'done'
          ? 'Gerar o documento base da estratégia'
          : st.pecas === 'attention'
            ? 'Aprovar as peças geradas'
          : st.pecas === 'current'
            ? 'Gerar as peças a partir da estratégia'
          : st.campanhas === 'attention'
            ? 'Aprovar a campanha pendente'
            : 'Produzir as peças a partir da estratégia aprovada';
  const done = Object.values(st).filter((x) => x === 'done').length;
  return (
    <div className={`${card} p-4 space-y-3`}>
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-zinc-500">Próxima ação</p>
        <p className="text-sm font-semibold text-zinc-900 dark:text-white">{next}</p>
      </div>
      <div>
        <div className="flex justify-between text-xs text-zinc-500"><span>Etapas concluídas</span><span>{done}/6</span></div>
        <div className="mt-1 h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800"><div className="h-1.5 rounded-full bg-umbu-primary" style={{ width: `${Math.round((done / 6) * 100)}%` }} /></div>
      </div>
      <dl className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-lg bg-zinc-50 dark:bg-zinc-800/50 p-2"><dt className="text-zinc-500">Peças</dt><dd className="text-base font-extrabold">{(project.piece_batches || [])[0]?.items.length ?? 0}</dd></div>
        <div className="rounded-lg bg-zinc-50 dark:bg-zinc-800/50 p-2"><dt className="text-zinc-500">Campanhas</dt><dd className="text-base font-extrabold">{project.campaigns.length}</dd></div>
      </dl>
      {(m.knowledge || []).length > 0 && (
        <p className="text-xs text-emerald-700 dark:text-emerald-300">{(m.knowledge || []).length} decisões guardadas na memória do projeto</p>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Vista principal                                                             */
/* -------------------------------------------------------------------------- */
const ProjectsView: React.FC = () => {
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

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
    <div className="grid grid-cols-1 xl:grid-cols-[18rem_minmax(0,1fr)] gap-5 items-start">
      <aside className="space-y-3 xl:sticky xl:top-24">
        {creating ? (
          <NewProjectForm
            onCancel={() => setCreating(false)}
            onCreated={(id) => {
              setCreating(false);
              void refresh(id);
            }}
          />
        ) : (
          <button type="button" onClick={() => setCreating(true)} className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-umbu-primary px-3 py-2.5 text-sm font-bold text-white">
            <Plus size={15} /> Novo projeto
          </button>
        )}

        <div className={`${card} p-2`}>
          <p className="px-2 pb-1 pt-1 text-xs font-bold uppercase tracking-wider text-zinc-500">Projetos</p>
          {loading && (
            <p className="px-2 py-2 text-sm text-zinc-500">
              <Loader2 size={14} className="inline animate-spin" /> A carregar…
            </p>
          )}
          {error && <p role="alert" className="px-2 text-sm text-red-700">{error}</p>}
          <ul className="space-y-1">
            {projects.map((p) => {
              const st = stepState(p);
              const waiting = st.estrategia === 'attention' || st.campanhas === 'attention';
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    aria-pressed={selectedId === p.id}
                    className={`w-full rounded-xl px-3 py-2.5 text-left transition ${selectedId === p.id ? 'bg-zinc-900 text-white dark:bg-umbu-neon dark:text-zinc-950' : 'hover:bg-zinc-100 dark:hover:bg-zinc-800'}`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-bold">{p.title}</span>
                      {waiting && <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500" title="Espera pela sua decisão" />}
                    </span>
                    <span className={`block text-[11px] ${selectedId === p.id ? 'opacity-75' : 'text-zinc-500'}`}>
                      {p.code} · IA {money(p.spent_cents, p.currency_code)}
                    </span>
                  </button>
                </li>
              );
            })}
            {!loading && !projects.length && <li className="px-2 py-2 text-sm text-zinc-500">Ainda não há projetos.</li>}
          </ul>
        </div>

        {selected && <ProjectSummary project={selected} />}

        <SocialConnectionChip />

        <p className="flex items-start gap-1.5 px-1 text-[11px] text-zinc-500">
          <ShieldCheck size={13} className="mt-0.5 shrink-0" /> Nada é publicado, enviado ou pago sem a sua aprovação.
        </p>
      </aside>

      <div className="min-w-0">
        {selected ? (
          <ProjectDetail key={selected.id} project={selected} onChanged={() => void refresh()} />
        ) : (
          <div className={`${card} flex flex-col items-center gap-2 p-10 text-center`}>
            <Sparkles className="text-umbu-primary" />
            <p className="text-sm text-zinc-600 dark:text-zinc-400">Crie o primeiro projeto: um cliente, um produto ou a própria UmbuLab.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default ProjectsView;
