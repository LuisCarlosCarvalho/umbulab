/**
 * Planta dos agentes — dados e ações.
 *
 * Três portas de entrada, todas para o mesmo motor:
 *  - administrador (painel): office_*
 *  - programa da VPS: worker_* com chave própria (só o hash fica guardado)
 *  - ligação da VPS: worker_pair, com código de uso único criado no painel
 *
 * A VPS nunca recebe a chave do Supabase nem a da IA: só diz "avança". Cada avanço faz uma etapa, respeita o botão de
 * emergência, os agentes em pausa, o teto do pedido, o teto diário e o orçamento global.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import crypto from 'node:crypto';
import {
  BRIEF_FIELDS, KNOWLEDGE_KEY, OFFICE_CONFIG_KEY, OFFICE_KIND, OFFICE_ORDER_CAP_CENTS, PAIR_MAX_ATTEMPTS, PAIR_TTL_MS, STEP_LOCK_MS, STEP_MAX_ATTEMPTS,
  WORKER_KEY, WORKER_ONLINE_MS, WORKER_STATUS_KEY, applyLearn, dueRoutines, isClaimable, localClock, newMeta, newPairCode, newWorkerToken,
  nextStep, normalizeConfig, normalizeKnowledge, parseMention, normalizePairCode, orderStatus, parsePlan, parseStep, planSpec, planText, requestChanges, sameHash, sha256, specialistOf, calledAs, cleanName, DIRECTOR, isWho, roomOf, sectorOf, targetOf, nameProblem, stepSpec, gatesOf, isDirect,
  type ChatTurn, type GateRecord, type OfficeConfig, type OfficeKnowledge, type OfficeLearn, type OfficeMeta, type OfficeStep, type StepSpec,
} from './agentOffice.js';
import { SECTORS, TEMPLATES } from './sectors.js';
import { SPECIALISTS } from './specialists.js';
import { collectTechnicalDiagnosticEvidence } from './technicalDiagnosticCollector.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;
/** Modelo mais capaz, já validado com a chave da UmbuLab (api/_growth_os/modelRouter.ts). */
const STRONG_MODEL = 'gemini-3.6-flash';

export interface OfficeDeps {
  supabase: Db;
  runStep: (opts: {
    mission_id: string; order: number; spec: StepSpec; currency: string; cap_cents: number | null;
    spent_before_cents: () => number; shared_api_key: string | null; deadline_ms?: number; model?: string;
  }) => Promise<{ parsed: Record<string, unknown>; cents: number; model: string }>;
  budget: (currency: string) => Promise<{ id: string; available: number } | null>;
  geminiKey: () => Promise<string | null>;
  collectSite?: typeof collectTechnicalDiagnosticEvidence;
}

interface Mission {
  id: string; code: string; title: string; objective: string; status: string; currency_code: string; budget_cap_cents: number;
  spent_amount_cents: number; progress_percent: number; result_summary: string | null; created_at: string; updated_at: string; metadata: OfficeMeta;
}
const COLS = 'id, code, title, objective, status, currency_code, budget_cap_cents, spent_amount_cents, progress_percent, result_summary, created_at, updated_at, metadata';
const fail = (status: number, message: string) => Object.assign(new Error(message), { status });
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CLOSED = ['completed', 'cancelled'];

// ---------------------------------------------------------------------------
// Configuração (public.configuracoes)
// ---------------------------------------------------------------------------
async function readKey(db: Db, key: string): Promise<{ value: Record<string, unknown>; version: string | null }> {
  const { data, error } = await db.from('configuracoes').select('valor, updated_at').eq('chave', key).maybeSingle();
  if (error) throw fail(500, `Não foi possível ler a configuração: ${error.message}`);
  return { value: data?.valor && typeof data.valor === 'object' ? data.valor : {}, version: data?.updated_at || null };
}
/** Grava se ninguém tiver mexido desde a leitura. */
async function writeKey(db: Db, key: string, value: unknown, version: string | null): Promise<boolean> {
  const row = { valor: value, updated_at: new Date().toISOString() };
  if (!version) return !(await db.from('configuracoes').insert({ chave: key, ...row })).error;
  const { data, error } = await db.from('configuracoes').update(row).eq('chave', key).eq('updated_at', version).select('chave');
  return !error && Boolean(data?.length);
}
async function controls(db: Db): Promise<{ paused: boolean; pausedAgents: string[] }> {
  const { data, error } = await db.from('ai_system_controls').select('pause_new_executions, paused_agent_keys').eq('control_key', 'global').maybeSingle();
  // Sem confirmação do botão de emergência, não se executa nada.
  if (error) throw fail(503, 'Não foi possível confirmar o botão de emergência. Nada foi executado.');
  return { paused: Boolean(data?.pause_new_executions), pausedAgents: data?.paused_agent_keys || [] };
}

// ---------------------------------------------------------------------------
// Pedidos
// ---------------------------------------------------------------------------
async function getOrder(db: Db, id: unknown): Promise<Mission> {
  if (typeof id !== 'string' || !UUID.test(id)) throw fail(400, 'Pedido inválido.');
  const { data, error } = await db.from('ai_missions').select(COLS).eq('id', id).eq('metadata->>kind', OFFICE_KIND).maybeSingle();
  if (error) throw fail(500, error.message);
  if (!data) throw fail(404, 'Pedido não encontrado.');
  return data as Mission;
}
/** Grava o pedido só se continuar na versão lida; devolve a nova versão. */
async function saveOrder(db: Db, m: Mission, patch: Record<string, unknown> = {}): Promise<Mission | null> {
  const { status, progress } = orderStatus(m.metadata);
  const now = new Date().toISOString();
  const row = {
    status, progress_percent: progress, title: m.title, metadata: m.metadata, updated_at: now,
    assigned_agents: [...new Set(m.metadata.steps.map((s) => s.agent))],
    completed_at: status === 'completed' ? now : null, ...patch,
  };
  const { data, error } = await db.from('ai_missions').update(row).eq('id', m.id).eq('updated_at', m.updated_at).select(COLS).maybeSingle();
  if (error) throw fail(500, `Não foi possível guardar o pedido: ${error.message}`);
  return (data as Mission) || null;
}

async function createOrder(deps: OfficeDeps, cfg: OfficeConfig, input: { text: unknown; mode?: unknown; target?: unknown; source: OfficeMeta['source']; userId?: string | null; dedupe?: string; routine_id?: string; title?: string }): Promise<Mission> {
  const said = parseMention(str(input.text, 16_000), cfg.names);
  const order = said.text;
  const target = said.who ?? input.target;
  if (order.length < 3) throw fail(400, 'Escreva o que precisa da equipa.');
  if ((await controls(deps.supabase)).paused) throw fail(423, 'A IA está em pausa geral (botão de emergência). Nenhum pedido foi criado.');
  let currency = 'EUR';
  for (const c of ['EUR', 'BRL', 'USD']) {
    const b = await deps.budget(c);
    if (b) { currency = c; if (b.available >= OFFICE_ORDER_CAP_CENTS) break; }
  }
  const now = new Date();
  const suffix = input.dedupe ? sha256(input.dedupe).slice(0, 12).toUpperCase() : `${now.getTime().toString(36)}${crypto.randomBytes(2).toString('hex')}`.toUpperCase();
  const code = `PED-${now.getUTCFullYear()}-${suffix}`;
  const { data, error } = await deps.supabase
    .from('ai_missions')
    .insert({
      code, title: (input.title || order.replace(/\s+/g, ' ')).slice(0, 90), objective: order, status: 'queued', mission_type: 'custom_request',
      assigned_agents: ['ops_director'], budget_cap_cents: OFFICE_ORDER_CAP_CENTS, currency_code: currency, created_by: input.userId || null,
      started_at: now.toISOString(), updated_at: now.toISOString(),
      metadata: newMeta({ text: order, mode: input.mode, source: input.source, target, language: cfg.language, routine_id: input.routine_id }),
    })
    .select(COLS)
    .single();
  if (error?.code === '23505') {
    const { data: same } = await deps.supabase.from('ai_missions').select(COLS).eq('code', code).maybeSingle();
    if (same) return same as Mission;
  }
  if (error || !data) throw fail(500, `Não foi possível criar o pedido: ${error?.message}`);
  return data as Mission;
}

async function taskIds(db: Db, missionIds: string[]): Promise<string[]> {
  if (!missionIds.length) return [];
  const { data } = await db.from('ai_tasks').select('id').in('mission_id', missionIds);
  return ((data || []) as Array<{ id: string }>).map((t) => t.id);
}
async function spentCents(db: Db, missionIds: string[], sinceIso?: string): Promise<number> {
  const ids = await taskIds(db, missionIds);
  let total = 0;
  for (let i = 0; i < ids.length; i += 100) {
    let q = db.from('ai_task_runs').select('estimated_cost_cents').in('task_id', ids.slice(i, i + 100));
    if (sinceIso) q = q.gte('created_at', sinceIso);
    const { data, error } = await q;
    if (error) throw fail(503, 'Não foi possível confirmar o gasto de hoje. Nada foi executado.');
    for (const r of (data || []) as Array<{ estimated_cost_cents: number }>) total += Number(r.estimated_cost_cents || 0);
  }
  return total;
}
/** Gasto da planta nas últimas 24 horas. */
async function spentToday(db: Db, nowMs: number): Promise<number> {
  const since = new Date(nowMs - 86_400_000).toISOString();
  const { data, error } = await db.from('ai_missions').select('id').eq('metadata->>kind', OFFICE_KIND).gte('updated_at', since).limit(300);
  if (error) throw fail(503, 'Não foi possível confirmar o gasto de hoje. Nada foi executado.');
  return spentCents(db, ((data || []) as Array<{ id: string }>).map((m) => m.id), since);
}

/** Dados reais para cada especialidade. Só leitura; nunca contactos pessoais. Uma fonte em falta não pára o trabalho. */
async function gatherFacts(deps: OfficeDeps, step: OfficeStep, meta: OfficeMeta): Promise<string[]> {
  const db = deps.supabase;
  const facts: string[] = [];
  const jobs: Array<Promise<void>> = [];
  const room = roomOf(step.specialist);
  if (meta.url && ['s02', 's03', 's04', 's05', 'sala', 's09', 's10', 's13'].includes(room)) {
    jobs.push((async () => {
      const e = await (deps.collectSite || collectTechnicalDiagnosticEvidence)(meta.url as string);
      if (e.collection_status === 'unavailable') { facts.push(`O site ${meta.url} não pôde ser lido: ${e.unavailability_reason || 'sem resposta'}.`); return; }
      const s = e.sanitized_page_signals;
      facts.push(`Site analisado agora: ${e.final_url} (HTTP ${e.http_status}, ${e.response_time_ms} ms)`);
      if (s) facts.push(`Título: ${s.title_text || 'sem título'}`, `Descrição: ${s.meta_description_text || 'sem descrição'}`, `Título principal: ${s.first_h1_text || 'sem H1'}`, `Formulários: ${s.forms_count}; WhatsApp: ${s.has_whatsapp_cta ? 'sim' : 'não'}; política de privacidade: ${s.has_privacy_policy_link ? 'sim' : 'não'}`);
      for (const m of e.metrics.slice(0, 14)) facts.push(`${m.label}: ${m.measured_value}`);
    })());
  }
  if (['commercial_analyst', 'marketing_seo'].includes(step.agent)) {
    jobs.push((async () => {
      const { data } = await db.from('services').select('*').limit(12);
      for (const s of (data || []) as Array<Record<string, unknown>>) facts.push(`Serviço da agência: ${str(s.name || s.title, 90)}${s.description ? ` — ${str(s.description, 160)}` : ''}`);
    })());
  }
  const wantsLeads = step.agent === 'b2b_prospector', wantsProducts = step.agent === 'affiliate_ecom';
  if (wantsLeads || wantsProducts) {
    jobs.push((async () => {
      const { data } = await db.from('ai_opportunities').select('title, potential_score, status, raw_signals').eq('raw_signals->>kind', wantsLeads ? 'b2b_company' : 'commerce_product').order('potential_score', { ascending: false }).limit(15);
      for (const o of (data || []) as Array<{ title: string; potential_score: number; raw_signals: Record<string, unknown> }>) {
        const s = o.raw_signals || {};
        facts.push(wantsLeads
          ? `Empresa na base: ${str(s.name, 90) || o.title} (${str(s.category, 60) || 'setor a confirmar'}, ${str(s.city, 60)} ${str(s.country, 30)}); site: ${str(s.website, 120) || 'não encontrado'}; pontuação ${o.potential_score}`
          : `Produto na base: ${str(o.title, 120)}${s.platform ? ` (${str(s.platform, 40)})` : ''}; preço: ${s.sale_price ?? s.price ?? 'não indicado'} ${str(s.currency, 5)}; pontuação ${o.potential_score}`);
      }
      if (!data?.length) facts.push(wantsLeads ? 'Ainda não há empresas guardadas no Radar de Oportunidades.' : 'Ainda não há produtos guardados no Radar de Oportunidades.');
    })());
  }
  if (step.agent === 'finance_analyst') {
    jobs.push((async () => {
      const [{ data: b }, { data: c }] = await Promise.all([
        db.from('fin_budgets').select('scope_id, currency_code, allocated_amount_cents, spent_amount_cents, reserved_amount_cents').eq('is_active', true).limit(6),
        db.from('fin_cashflow_entries').select('entry_type, status, amount_cents, currency_code, category').gte('created_at', new Date(Date.now() - 90 * 86_400_000).toISOString()).limit(1000),
      ]);
      for (const x of b || []) facts.push(`Orçamento de IA ${x.scope_id} (${x.currency_code}): limite ${(x.allocated_amount_cents / 100).toFixed(2)}, gasto ${(x.spent_amount_cents / 100).toFixed(2)}, reservado ${(x.reserved_amount_cents / 100).toFixed(2)}`);
      const sums = new Map<string, number>();
      for (const x of c || []) { const k = `${x.entry_type === 'income' ? 'Entradas' : 'Saídas'} ${x.status === 'settled' ? 'liquidadas' : x.status === 'pending' ? 'pendentes' : 'canceladas'} nos últimos 90 dias (${x.currency_code}), ${x.category}`; sums.set(k, (sums.get(k) || 0) + Number(x.amount_cents)); }
      for (const [k, v] of [...sums].slice(0, 20)) facts.push(`${k}: ${(v / 100).toFixed(2)}`);
    })());
  }
  await Promise.race([
    Promise.all(jobs.map((j) => j.catch((e: Error) => console.warn('[planta] dados indisponíveis:', e.message)))),
    new Promise((r) => setTimeout(r, 9_000)),
  ]);
  return [...facts];
}

/** Registo em Tarefas e Aprovações, para a decisão final aparecer também nesse ecrã. */
async function syncApproval(db: Db, m: Mission, state: 'pending' | 'approved' | 'cancelled', userId: string | null, notes = ''): Promise<void> {
  const now = new Date().toISOString();
  if (state === 'pending') {
    const { data } = await db.from('ai_approvals').select('id').eq('entity_type', 'mission').eq('entity_id', m.id).eq('status', 'pending').limit(1);
    if (data?.length) return;
    const last = m.metadata.steps[m.metadata.steps.length - 1];
    const { error } = await db.from('ai_approvals').insert({
      entity_type: 'mission', entity_id: m.id, requested_by_agent: last.agent, action_summary: `Entrega pronta: ${m.title}`.slice(0, 300),
      proposed_payload: { kind: OFFICE_KIND, mission_code: m.code, summary: last.summary, gates: gatesOf(m.metadata.steps) }, risk_level: 'low', status: 'pending',
    });
    if (error) console.warn('[planta] aprovação não registada:', error.message);
    return;
  }
  await db.from('ai_approvals').update({ status: state, decided_by: userId, decided_at: now, decision_notes: notes.slice(0, 500) }).eq('entity_type', 'mission').eq('entity_id', m.id).eq('status', 'pending');
}

// ---------------------------------------------------------------------------
// Conversas e conhecimento
// ---------------------------------------------------------------------------
const readKnowledge = async (db: Db): Promise<OfficeKnowledge> => normalizeKnowledge((await readKey(db, KNOWLEDGE_KEY)).value);
/** Altera uma chave partindo sempre do valor mais recente; se alguém gravar ao mesmo tempo, volta a ler. */
async function changeKey<T>(db: Db, key: string, read: (v: unknown) => T, change: (v: T) => T): Promise<T> {
  for (let i = 0; i < 4; i++) {
    const cur = await readKey(db, key);
    const next = change(read(cur.value));
    if (await writeKey(db, key, next, cur.version)) return next;
  }
  throw fail(409, 'A configuração mudou entretanto. Tente de novo.');
}
async function saveLearn(db: Db, learn: OfficeLearn): Promise<void> {
  if (learn.type === 'company') await changeKey(db, OFFICE_CONFIG_KEY, normalizeConfig, (c) => normalizeConfig({ ...c, brief: { ...c.brief, ...learn.fields } }));
  else await changeKey(db, KNOWLEDGE_KEY, normalizeKnowledge, (k) => applyLearn(k, learn));
}
/** Uma conversa é a lista de pedidos feitos a esse setor ou agente; a do Diretor são os pedidos sem destino escolhido. */
async function threadOrders(db: Db, target: string | null, since: string | null, limit: number, before?: string): Promise<Mission[]> {
  let q = db.from('ai_missions').select(COLS).eq('metadata->>kind', OFFICE_KIND).neq('metadata->>source', 'routine');
  q = target ? q.eq('metadata->>target', target) : q.is('metadata->>target', null);
  if (since) q = q.gte('created_at', since);
  if (before) q = q.lt('created_at', before);
  const { data, error } = await q.order('created_at', { ascending: false }).limit(limit);
  if (error) throw fail(500, error.message);
  return ((data || []) as Mission[]).reverse();
}
async function chatHistory(db: Db, m: Mission, know: OfficeKnowledge): Promise<ChatTurn[]> {
  if (m.metadata.source === 'routine') return [];
  const target = m.metadata.target;
  const past = await threadOrders(db, target, know.agents[target || DIRECTOR]?.chat_since || null, 5, m.created_at);
  return past.filter((o) => o.status !== 'cancelled').map((o) => {
    const last = [...o.metadata.steps].reverse().find((s) => s.output);
    return { owner: o.objective.slice(0, 500), agent: (o.metadata.reply || (isDirect(o.metadata) && last?.output) || last?.summary || 'sem resposta').slice(0, 1200) };
  });
}

// ---------------------------------------------------------------------------
// Motor: um avanço = uma etapa
// ---------------------------------------------------------------------------
export type AdvanceResult = { did: 'step' | 'failed' | 'idle' | 'paused' | 'daily_cap'; order_id?: string; agent?: string; message?: string };

export async function advanceOffice(deps: OfficeDeps, startMs = Date.now()): Promise<AdvanceResult> {
  const db = deps.supabase;
  const ctl = await controls(db);
  if (ctl.paused) return { did: 'paused' };
  const cfgRow = await readKey(db, OFFICE_CONFIG_KEY);
  const cfg = normalizeConfig(cfgRow.value);

  // Rotinas: marca primeiro (com trinco) e só depois cria o pedido, para nunca correr duas vezes no mesmo dia.
  const due = dueRoutines(cfg, startMs)[0];
  if (due) {
    due.last_run_day = localClock(startMs, cfg.timezone).day;
    if (await writeKey(db, OFFICE_CONFIG_KEY, cfg, cfgRow.version)) {
      await createOrder(deps, cfg, { text: due.text, title: due.title, mode: due.mode, source: 'routine', routine_id: due.id, dedupe: `rotina:${due.id}:${due.last_run_day}` });
    }
  }

  const { data: open, error } = await db.from('ai_missions').select(COLS).eq('metadata->>kind', OFFICE_KIND).in('status', ['queued', 'running']).order('created_at', { ascending: true }).limit(25);
  if (error) throw fail(500, error.message);
  const candidate = ((open || []) as Mission[]).find((m) => isClaimable(m.metadata, startMs, ctl.pausedAgents));
  if (!candidate) return { did: 'idle' };

  const cap = cfg.daily_cap_cents;
  if ((await spentToday(db, startMs)) >= cap) return { did: 'daily_cap', message: `Limite diário da equipa atingido (${(cap / 100).toFixed(2)} ${candidate.currency_code}).` };

  const step = nextStep(candidate.metadata) as OfficeStep;
  Object.assign(step, { status: 'working', attempts: step.attempts + 1, started_at: new Date(startMs).toISOString(), finished_at: null, error: null });
  candidate.metadata.lock_until = new Date(startMs + STEP_LOCK_MS).toISOString();
  candidate.metadata.next_try_at = null;
  const claimed = await saveOrder(db, candidate);
  if (!claimed) return { did: 'idle' }; // outro processo ficou com esta etapa
  const m = claimed;
  const meta = m.metadata;
  const cur = meta.steps.find((s) => s.n === step.n) as OfficeStep;

  try {
    if (cur.attempts > STEP_MAX_ATTEMPTS) throw fail(504, 'A etapa não terminou a tempo várias vezes.');
    const today = localClock(startMs, cfg.timezone).day;
    const before = await spentCents(db, [m.id]);
    const facts = cur.n === 1 ? [] : await gatherFacts(deps, cur, meta);
    const know = await readKnowledge(db);
    const chat = cur.n === 1 || isDirect(meta) ? await chatHistory(db, m, know) : [];
    const spec = cur.n === 1 ? planSpec(m.objective, meta, cfg, today, know, chat) : stepSpec(cur, m.objective, meta, cfg, facts, today, know, chat);
    const r = await deps.runStep({
      mission_id: m.id, order: cur.n, spec, currency: m.currency_code, cap_cents: m.budget_cap_cents,
      spent_before_cents: () => before, shared_api_key: await deps.geminiKey(), deadline_ms: startMs + 52_000, model: [cur.specialist, roomOf(cur.specialist)].some((k) => know.agents[k]?.brain === 'strong') ? STRONG_MODEL : undefined,
    });
    cur.cents += r.cents;
    let holds = meta.mode === 'each_step';
    if (cur.n === 1) {
      const plan = parsePlan(r.parsed, m.objective, meta);
      m.title = plan.title;
      meta.steps = [cur, ...plan.steps];
      meta.reply = plan.kind === 'answer' || plan.kind === 'question' ? plan.reply : null;
      meta.learn = plan.learn || null;
      if (plan.learn) cur.title = 'Guardar no conhecimento da equipe';
      cur.output = planText(plan, cfg.names);
      cur.summary = plan.reply.slice(0, 400);
      cur.needs = plan.kind === 'question' ? [plan.reply.slice(0, 1200)] : [];
      // Guardar algo novo muda o trabalho daqui em diante: pede sempre um sim. Numa conversa direta não há plano a aprovar.
      holds = plan.kind === 'question' || plan.kind === 'learn' || (plan.kind === 'plan' && holds && !isDirect(meta));
    } else {
      const d = parseStep(r.parsed);
      Object.assign(cur, { output: d.output, summary: d.summary, needs: d.needs, handoff: d.handoff });
      // Em automático, só conclui sozinho o trabalho interno: peças e gastos esperam sempre por uma pessoa (L1 e L2).
      if (cur.n === meta.steps.length) holds = meta.mode !== 'auto' || gatesOf(meta.steps).length > 0;
    }
    Object.assign(cur, { status: holds ? 'review' : 'done', version: cur.version + 1, attempts: 0, feedback: null, finished_at: new Date().toISOString() });
    meta.lock_until = null;
    const saved = await saveOrder(db, m, { spent_amount_cents: before + r.cents, result_summary: cur.summary });
    // O texto completo já está no pedido: a tarefa guarda só o resumo (o painel antigo carrega todas as tarefas).
    await db.from('ai_tasks').update({ output_payload: { summary: cur.summary } }).eq('mission_id', m.id).eq('task_key', `${String(cur.n).padStart(2, '0')}_${spec.skill_key}`);
    if (!saved) return { did: 'idle' }; // cancelado entretanto
    if (cur.status === 'review' && cur.n > 1 && cur.n === meta.steps.length) await syncApproval(db, saved, 'pending', null);
    return { did: 'step', order_id: m.id, agent: cur.agent };
  } catch (err) {
    const e = err as Error & { status?: number };
    const final = cur.attempts >= STEP_MAX_ATTEMPTS || e.status === 402;
    Object.assign(cur, { status: final ? 'failed' : 'waiting', error: e.message.slice(0, 400) });
    meta.lock_until = null;
    meta.next_try_at = final ? null : new Date(Date.now() + 30_000 * 2 ** (cur.attempts - 1)).toISOString();
    await saveOrder(db, m, { spent_amount_cents: await spentCents(db, [m.id]).catch(() => m.spent_amount_cents), error_message: e.message.slice(0, 400) });
    return { did: 'failed', order_id: m.id, agent: cur.agent, message: e.message };
  }
}

/** L2: só o administrador, no painel, com o parecer de Finanças feito. Fica o registo; nenhum anúncio é ligado por aqui. */
async function decideSpend(db: Db, body: Record<string, unknown>, userId: string | null): Promise<Mission> {
  const m = await getOrder(db, body.id);
  const meta = m.metadata;
  if (m.status !== 'completed' || !gatesOf(meta.steps).includes('L2')) throw fail(409, 'Este pedido não tem gasto à espera de autorização.');
  if (!meta.steps.some((s) => s.specialist === 'ul-financas' && s.status === 'done')) throw fail(409, 'Falta o parecer financeiro. Peça a campanha ao Diretor para ele o incluir.');
  const approve = body.decision === 'approved';
  if (!approve && body.decision !== 'refused') throw fail(400, 'Decisão desconhecida.');
  const cap = Number(body.cap), currency = str(body.currency, 3).toUpperCase(), account = str(body.account, 120), period = str(body.period, 120);
  if (approve && (!Number.isFinite(cap) || cap <= 0 || cap > 1_000_000 || !['EUR', 'BRL', 'USD'].includes(currency) || account.length < 2 || period.length < 2)) throw fail(400, 'Preencha conta, período, moeda e teto.');
  const record: GateRecord = { level: 'L2', decision: approve ? 'approved' : 'refused', at: new Date().toISOString(), by: userId, via: 'panel', details: approve ? `${account}; ${period}; teto ${cap.toFixed(2)} ${currency}` : str(body.note, 300) };
  meta.gates = [...(meta.gates || []), record].slice(-20);
  const { data } = await db.from('ai_missions').update({ metadata: meta, updated_at: new Date().toISOString() }).eq('id', m.id).eq('updated_at', m.updated_at).select(COLS).maybeSingle();
  if (!data) throw fail(409, 'O pedido mudou entretanto. Veja a versão mais recente.');
  return data as Mission;
}

async function decideOrder(deps: OfficeDeps, body: Record<string, unknown>, userId: string | null): Promise<Mission> {
  const db = deps.supabase;
  const m = await getOrder(db, body.id);
  const meta = m.metadata;
  const decision = String(body.decision || '');
  if (decision === 'archive') {
    if (!CLOSED.includes(m.status) && m.status !== 'failed') throw fail(409, 'Só é possível arquivar pedidos terminados.');
    meta.archived = true;
    const { data } = await db.from('ai_missions').update({ metadata: meta }).eq('id', m.id).eq('updated_at', m.updated_at).select(COLS).maybeSingle();
    if (!data) throw fail(409, 'O pedido mudou entretanto. Veja a versão mais recente.');
    return data as Mission;
  }
  if (CLOSED.includes(m.status)) throw fail(409, 'Este pedido já está fechado.');
  if (decision === 'cancel') {
    meta.lock_until = null;
    const saved = await saveOrder(db, m, { status: 'cancelled', completed_at: new Date().toISOString() });
    if (!saved) throw fail(409, 'O pedido mudou entretanto. Tente de novo.');
    await syncApproval(db, saved, 'cancelled', userId, 'Pedido cancelado.');
    return saved;
  }
  if (decision === 'retry') {
    const s = meta.steps.find((x) => x.status === 'failed');
    if (!s) throw fail(409, 'Não há nenhuma etapa falhada.');
    Object.assign(s, { status: 'waiting', attempts: 0, error: null });
    meta.next_try_at = null;
    // Quem carrega em "tentar de novo" aceita mais um teto igual ao inicial, nunca mais do que isso.
    const saved = await saveOrder(db, m, { error_message: null, budget_cap_cents: Math.max(m.budget_cap_cents, Math.min(m.spent_amount_cents + OFFICE_ORDER_CAP_CENTS, OFFICE_ORDER_CAP_CENTS * 3)) });
    if (!saved) throw fail(409, 'O pedido mudou entretanto. Tente de novo.');
    return saved;
  }
  if (decision !== 'approve' && decision !== 'changes') throw fail(400, 'Decisão desconhecida.');
  const s = meta.steps.find((x) => x.status === 'review');
  // A versão evita aprovar uma entrega diferente da que a pessoa leu (botão antigo do Telegram, duas janelas abertas).
  if (!s || s.n !== Number(body.step) || s.version !== Number(body.version)) throw fail(409, 'Esta entrega já foi decidida ou foi substituída por outra versão.');
  const feedback = str(body.feedback, 3000);
  if (decision === 'changes') {
    if (feedback.length < 3) throw fail(400, 'Diga o que quer mudar.');
    requestChanges(meta, s.n, feedback);
  } else {
    if (meta.reply && s.n === 1) throw fail(400, 'O Diretor precisa de uma resposta para continuar. Escreva-a e envie.');
    if (feedback && s.n < meta.steps.length) meta.steps[s.n].feedback = null;
    if (meta.learn && s.n === 1) await saveLearn(db, meta.learn);
    s.status = 'done';
    if (s.n > 1 && s.n === meta.steps.length && gatesOf(meta.steps).includes('L1')) meta.gates = [...(meta.gates || []), { level: 'L1', decision: 'approved', at: new Date().toISOString(), by: userId, via: userId ? 'panel' : 'telegram', details: `versão ${s.version}${feedback ? `; ${feedback.slice(0, 200)}` : ''}` } as GateRecord].slice(-20);
    if (feedback) {
      const next = meta.steps.find((x) => x.n === s.n + 1);
      if (next) next.brief = `${next.brief}\nNota do dono: ${feedback}`.slice(0, 2500);
    }
  }
  const saved = await saveOrder(db, m);
  if (!saved) throw fail(409, 'O pedido mudou entretanto. Veja a versão mais recente.');
  if (s.n === meta.steps.length || decision === 'changes') await syncApproval(db, saved, decision === 'approve' ? 'approved' : 'cancelled', userId, feedback);
  return saved;
}

// ---------------------------------------------------------------------------
// Vistas
// ---------------------------------------------------------------------------
function orderView(m: Mission, full: boolean) {
  const meta = m.metadata;
  return {
    id: m.id, code: m.code, title: m.title, text: full ? m.objective : m.objective.slice(0, 240), status: m.status, progress: m.progress_percent,
    currency: m.currency_code, cents: m.spent_amount_cents, cap_cents: m.budget_cap_cents, created_at: m.created_at, updated_at: m.updated_at,
    mode: meta.mode, source: meta.source, target: meta.target, direct: isDirect(meta), target_name: meta.target ? specialistOf(meta.target)?.name || sectorOf(meta.target)?.name || null : null, gates: meta.steps.length > 1 ? gatesOf(meta.steps) : [], decisions: (meta.gates || []).map(({ level, decision, at, details }) => ({ level, decision, at, details })), learn: Boolean(meta.learn), reply: meta.reply, next_try_at: meta.next_try_at, archived: meta.archived,
    steps: meta.steps.map((s) => ({
      n: s.n, agent: s.agent, who: s.specialist, role: specialistOf(s.specialist)?.name || '', sector: roomOf(s.specialist), title: s.title, status: CLOSED.includes(m.status) && s.status !== 'done' ? (m.status === 'completed' ? 'done' : 'waiting') : s.status,
      version: s.version, summary: s.summary, needs: s.needs, error: s.error, started_at: s.started_at, finished_at: s.finished_at, cents: s.cents,
      ...(full ? { output: s.output, brief: s.brief, handoff: s.handoff || null } : {}),
    })),
  };
}
async function recentOrders(db: Db, limit: number): Promise<Mission[]> {
  const [{ data: open, error }, { data: last }] = await Promise.all([
    db.from('ai_missions').select(COLS).eq('metadata->>kind', OFFICE_KIND).in('status', ['queued', 'running', 'waiting_approval', 'failed']).eq('metadata->>archived', 'false').order('created_at', { ascending: false }).limit(50),
    db.from('ai_missions').select(COLS).eq('metadata->>kind', OFFICE_KIND).in('status', CLOSED).eq('metadata->>archived', 'false').order('created_at', { ascending: false }).limit(limit),
  ]);
  if (error) throw fail(500, error.message);
  return [...(open || []), ...(last || [])].sort((a: Mission, b: Mission) => b.created_at.localeCompare(a.created_at));
}
function workerView(w: Record<string, unknown>, st: Record<string, unknown>, nowMs: number) {
  const seen = str(st.last_seen_at, 40) || null;
  return {
    paired: Boolean(w.token_hash), paired_at: w.paired_at || null, last_seen_at: seen, version: st.version || null, telegram: Boolean(st.telegram),
    online: Boolean(w.token_hash && seen && nowMs - Date.parse(seen) < WORKER_ONLINE_MS),
    code_expires_at: w.code_hash && Date.parse(String(w.code_expires_at)) > nowMs ? w.code_expires_at : null,
  };
}
/** Diz se há chave de IA, sem decifrar o cofre a cada consulta do painel. */
let brainSeen = { at: 0, on: false };
async function brainOn(deps: OfficeDeps, nowMs: number): Promise<boolean> {
  if (nowMs - brainSeen.at > 60_000) brainSeen = { at: nowMs, on: Boolean((await deps.geminiKey().catch(() => null)) || process.env.GROWTH_OS_GEMINI_API_KEY?.trim()) };
  return brainSeen.on;
}
async function officeState(deps: OfficeDeps, nowMs: number) {
  const db = deps.supabase;
  const [orders, ctl, cfg, w, st, { data: agents }, today, brain] = await Promise.all([
    recentOrders(db, 20), controls(db), readKey(db, OFFICE_CONFIG_KEY), readKey(db, WORKER_KEY), readKey(db, WORKER_STATUS_KEY),
    db.from('ai_agents').select('agent_key, status'), spentToday(db, nowMs), brainOn(deps, nowMs),
  ]);
  const rows = (agents || []) as Array<{ agent_key: string; status: string }>;
  const active = orders.filter((m) => !CLOSED.includes(m.status) && m.status !== 'failed');
  const config = normalizeConfig(cfg.value);
  return {
    server_now: new Date(nowMs).toISOString(), paused: ctl.paused, brain, config, spent_today_cents: today, worker: workerView(w.value, st.value, nowMs),
    agents: SPECIALISTS.map(({ key, name, number, sector, agent }) => {
      const row = rows.find((r) => r.agent_key === agent);
      const mine = active.flatMap((m) => m.metadata.steps.filter((s) => s.specialist === key).map((s) => ({ s, m })));
      const working = mine.find((x) => x.s.status === 'working');
      const review = mine.find((x) => x.s.status === 'review');
      return {
        key, name, number, sector,
        status: ctl.paused || ctl.pausedAgents.includes(agent) || row?.status === 'paused' ? 'paused' : working ? 'working' : review ? 'review' : 'free',
        order_id: (working || review)?.m.id || null, doing: (working || review)?.s.title || null,
        delivered: orders.reduce((n, m) => n + m.metadata.steps.filter((s) => s.specialist === key && s.status === 'done').length, 0),
      };
    }),
    orders: orders.map((m) => orderView(m, false)),
    can_advance: !ctl.paused && active.some((m) => isClaimable(m.metadata, nowMs, ctl.pausedAgents)),
  };
}

// ---------------------------------------------------------------------------
// Programa da VPS
// ---------------------------------------------------------------------------
/** Sala onde a VPS entrega o aviso: a de quem recebeu o pedido; num pedido geral, a do setor da etapa, e a revisão final na do Diretor. */
const placeOf = (m: Mission, s: OfficeStep | null): string => (m.metadata.target ? sectorOf(m.metadata.target)?.key || roomOf(m.metadata.target) : s && s.n > 1 && s.n < m.metadata.steps.length ? roomOf(s.specialist) : 's01');
const WORKER_ACTIONS = ['worker_tick', 'worker_message', 'worker_decide', 'worker_order', 'worker_digest', 'worker_pause', 'worker_brief', 'worker_new_chat'];
export const isWorkerAction = (a: string) => a === 'worker_pair' || WORKER_ACTIONS.includes(a);

async function pairWorker(db: Db, code: unknown): Promise<string> {
  const given = normalizePairCode(code);
  const { value: w, version } = await readKey(db, WORKER_KEY);
  const bad = () => fail(403, 'Código inválido ou expirado. Crie um novo no painel, em Planta dos agentes > VPS.');
  if (given.length !== 10 || !w.code_hash || !version || !(Date.parse(String(w.code_expires_at)) > Date.now())) throw bad();
  const attempts = Number(w.code_attempts || 0) + 1;
  if (!sameHash(w.code_hash, sha256(given))) {
    await writeKey(db, WORKER_KEY, attempts >= PAIR_MAX_ATTEMPTS ? { ...w, code_hash: null, code_expires_at: null, code_attempts: 0 } : { ...w, code_attempts: attempts }, version);
    throw bad();
  }
  const token = newWorkerToken();
  if (!(await writeKey(db, WORKER_KEY, { token_hash: sha256(token), paired_at: new Date().toISOString(), code_hash: null, code_expires_at: null, code_attempts: 0 }, version))) throw bad();
  return token;
}

/** Recomeça a conversa: o que ficou para trás continua guardado, mas o agente deixa de o ter em conta. */
async function newChat(db: Db, agent: unknown): Promise<OfficeKnowledge> {
  const key = isWho(agent) ? agent : DIRECTOR;
  return changeKey(db, KNOWLEDGE_KEY, normalizeKnowledge, (k) => normalizeKnowledge({ ...k, agents: { ...k.agents, [key]: { ...k.agents[key], chat_since: new Date().toISOString() } } }));
}

export async function handleWorkerAction(action: string, req: VercelRequest, res: VercelResponse, deps: OfficeDeps | null): Promise<unknown> {
  if (!deps) return res.status(503).json({ ok: false, error: 'Supabase service_role não configurado.' });
  const db = deps.supabase;
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Método não permitido.' });
  try {
    if (action === 'worker_pair') return res.status(200).json({ ok: true, token: await pairWorker(db, body.code) });

    const token = /^Bearer (uw_[\w-]{43})$/.exec(String(req.headers.authorization || ''))?.[1];
    const { value: w } = token ? await readKey(db, WORKER_KEY) : { value: {} as Record<string, unknown> };
    if (!token || !sameHash(w.token_hash, sha256(token))) return res.status(401).json({ ok: false, error: 'Chave da VPS inválida ou revogada.' });
    const cfg = async () => normalizeConfig((await readKey(db, OFFICE_CONFIG_KEY)).value);

    if (action === 'worker_tick') {
      const { error } = await db.from('configuracoes').upsert({ chave: WORKER_STATUS_KEY, valor: { last_seen_at: new Date().toISOString(), version: str(body.version, 20), telegram: body.telegram === true }, updated_at: new Date().toISOString() });
      if (error) console.warn('[planta] sinal da VPS não guardado:', error.message);
      const r = await advanceOffice(deps);
      const [orders, c] = await Promise.all([recentOrders(db, 15), cfg()]);
      const note = (m: Mission, s: OfficeStep) => ({
        id: m.id, title: m.title, source: m.metadata.source, step: s.n, version: s.version, place: placeOf(m, s), agent_name: calledAs(c.names, s.specialist), step_title: s.title,
        summary: s.summary, needs: s.needs, final: s.n > 1 && s.n === m.metadata.steps.length, question: s.n === 1 && Boolean(m.metadata.reply), error: s.error,
      });
      const pick = (status: string) => orders.filter((m) => !CLOSED.includes(m.status)).flatMap((m) => m.metadata.steps.filter((s) => s.status === status).map((s) => note(m, s)));
      return res.status(200).json({
        ok: true, ...r, timezone: c.timezone, next_ms: r.did === 'step' ? 1_000 : r.did === 'idle' || r.did === 'failed' ? 20_000 : 60_000,
        review: pick('review'), failed: pick('failed'),
        // Trabalho concluído em automático: a VPS leva a entrega ao dono, sem pedir decisão.
        finished: orders.filter((m) => m.status === 'completed' && !m.metadata.reply && m.metadata.mode === 'auto' && m.metadata.source !== 'panel' && Date.parse(m.updated_at) > Date.now() - 86_400_000)
          .map((m) => ({ id: m.id, title: m.title, place: placeOf(m, null) })),
        answers: orders.filter((m) => m.status === 'completed' && m.metadata.reply).map((m) => ({ id: m.id, source: m.metadata.source, reply: m.metadata.reply })),
      });
    }
    if (action === 'worker_message') {
      const m = await createOrder(deps, await cfg(), { text: body.text, target: body.target, mode: body.mode, source: 'telegram', dedupe: str(body.dedupe, 80) ? `tg:${str(body.dedupe, 80)}` : undefined });
      return res.status(200).json({ ok: true, order: { id: m.id, title: m.title } });
    }
    if (action === 'worker_decide') {
      if (!['approve', 'changes', 'cancel', 'retry'].includes(String(body.decision))) throw fail(400, 'Decisão desconhecida.');
      return res.status(200).json({ ok: true, order: orderView(await decideOrder(deps, body, null), false) });
    }
    if (action === 'worker_brief') {
      const field = BRIEF_FIELDS.find((f) => f === body.field);
      if (!field || str(body.value, 1200).length < 2) throw fail(400, 'Resposta em falta.');
      await saveLearn(db, { type: 'company', fields: { [field]: str(body.value, 1200) } });
      return res.status(200).json({ ok: true });
    }
    if (action === 'worker_new_chat') { await newChat(db, body.agent); return res.status(200).json({ ok: true }); }
    if (action === 'worker_order') return res.status(200).json({ ok: true, order: orderView(await getOrder(db, body.id), true) });
    if (action === 'worker_digest') {
      const s = await officeState(deps, Date.now());
      const since = Date.now() - 86_400_000;
      const open = s.orders.filter((o) => !CLOSED.includes(o.status));
      return res.status(200).json({
        ok: true, paused: s.paused, spent_cents: s.spent_today_cents, daily_cap_cents: s.config.daily_cap_cents, currency: s.orders[0]?.currency || 'EUR',
        done: s.orders.filter((o) => o.status === 'completed' && Date.parse(o.updated_at) > since).map((o) => o.title),
        waiting: open.filter((o) => o.status === 'waiting_approval').map((o) => o.title), failed: open.filter((o) => o.status === 'failed').map((o) => o.title),
        working: open.filter((o) => o.status === 'queued' || o.status === 'running').map((o) => o.title),
        sectors: SECTORS.map((x) => {
          const team = s.agents.filter((a) => a.sector === x.key), busy = team.filter((a) => a.doing);
          return { name: x.short, paused: team.every((a) => a.status === 'paused'), agents: team.length, busy: busy.map((a) => `${calledAs(s.config.names, a.key)}: ${a.doing}`) };
        }),
      });
    }
    // Parar é sempre seguro, por isso a VPS pode fazê-lo. Voltar a ligar só no painel.
    const { error } = await db.from('ai_system_controls').update({ pause_new_executions: true, emergency_reason: 'Parado pelo Telegram', updated_at: new Date().toISOString() }).eq('control_key', 'global');
    if (error) throw fail(500, error.message);
    return res.status(200).json({ ok: true, paused: true });
  } catch (err) {
    return res.status((err as { status?: number }).status || 500).json({ ok: false, error: (err as Error).message });
  }
}

// ---------------------------------------------------------------------------
// Painel (administrador)
// ---------------------------------------------------------------------------
export async function handleOfficeAction(action: string, req: VercelRequest, res: VercelResponse, deps: OfficeDeps | null, userId: string | null): Promise<unknown> {
  if (!deps) return res.status(503).json({ ok: false, error: 'Supabase service_role não configurado.' });
  const db = deps.supabase;
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const state = async () => officeState(deps, Date.now());
  try {
    if (action === 'office_state') return res.status(200).json({ ok: true, office: await state() });
    if (action === 'office_order') return res.status(200).json({ ok: true, order: orderView(await getOrder(db, req.query.id || body.id), true) });
    if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Método não permitido.' });
    if (action === 'office_create') {
      const cfg = normalizeConfig((await readKey(db, OFFICE_CONFIG_KEY)).value);
      const m = await createOrder(deps, cfg, { text: body.text, mode: body.mode, target: body.target, source: 'panel', userId });
      return res.status(200).json({ ok: true, order: orderView(m, true), office: await state() });
    }
    // Enquanto a VPS não está ligada, o painel aberto faz avançar a equipa.
    if (action === 'office_advance') return res.status(200).json({ ok: true, result: await advanceOffice(deps), office: await state() });
    if (action === 'office_decide') {
      const m = await decideOrder(deps, body, userId);
      return res.status(200).json({ ok: true, order: orderView(m, true), office: await state() });
    }
    if (action === 'office_team') return res.status(200).json({ ok: true, sectors: SECTORS, specialists: SPECIALISTS, templates: TEMPLATES });
    if (action === 'office_spend') {
      const m = await decideSpend(db, body, userId);
      return res.status(200).json({ ok: true, order: orderView(m, true), office: await state() });
    }
    if (action === 'office_chat') {
      if (!isWho(body.agent)) throw fail(400, 'Agente desconhecido.');
      const [know, list] = await Promise.all([readKnowledge(db), threadOrders(db, targetOf(body.agent), null, 20)]);
      return res.status(200).json({ ok: true, since: know.agents[body.agent]?.chat_since || null, orders: list.map((m) => orderView(m, true)) });
    }
    if (action === 'office_new_chat') { await newChat(db, body.agent); return res.status(200).json({ ok: true }); }
    if (action === 'office_knowledge') {
      if (!body.patch) { const cur = await readKey(db, KNOWLEDGE_KEY); return res.status(200).json({ ok: true, knowledge: normalizeKnowledge(cur.value), version: cur.version }); }
      const cur = await readKey(db, KNOWLEDGE_KEY);
      if ((cur.version || '') !== str(body.version, 60)) throw fail(409, 'O conhecimento mudou entretanto. Feche e abra este painel para ver a versão atual.');
      const next = normalizeKnowledge({ ...normalizeKnowledge(cur.value), ...(body.patch as Record<string, unknown>) });
      if (!(await writeKey(db, KNOWLEDGE_KEY, next, cur.version))) throw fail(409, 'O conhecimento mudou entretanto. Tente de novo.');
      return res.status(200).json({ ok: true, knowledge: next, version: (await readKey(db, KNOWLEDGE_KEY)).version });
    }
    if (action === 'office_name') {
      const who = specialistOf(body.key)?.key;
      if (!who) throw fail(400, 'Agente desconhecido.');
      const cur = await readKey(db, OFFICE_CONFIG_KEY);
      const next = normalizeConfig(cur.value);
      const name = cleanName(body.name);
      if (!name && str(body.name, 60)) throw fail(400, 'Escreva um nome com pelo menos duas letras.');
      const problem = nameProblem(next.names, who, name);
      if (problem) throw fail(400, problem);
      if (name) next.names[who] = name; else delete next.names[who];
      if (!(await writeKey(db, OFFICE_CONFIG_KEY, next, cur.version))) throw fail(409, 'A configuração mudou entretanto. Tente guardar de novo.');
      return res.status(200).json({ ok: true, office: await state() });
    }
    if (action === 'office_save') {
      const cur = await readKey(db, OFFICE_CONFIG_KEY);
      const old = normalizeConfig(cur.value);
      const next = normalizeConfig({ ...old, ...(body.config && typeof body.config === 'object' ? body.config : {}) });
      for (const r of next.routines) r.last_run_day = old.routines.find((x) => x.id === r.id)?.last_run_day || null;
      if (!(await writeKey(db, OFFICE_CONFIG_KEY, next, cur.version))) throw fail(409, 'A configuração mudou entretanto. Tente guardar de novo.');
      return res.status(200).json({ ok: true, office: await state() });
    }
    if (action === 'office_pair_code') {
      const { value: w, version } = await readKey(db, WORKER_KEY);
      const code = newPairCode();
      const expires = new Date(Date.now() + PAIR_TTL_MS).toISOString();
      // A VPS atual continua ligada até o código novo ser usado.
      if (!(await writeKey(db, WORKER_KEY, { ...w, code_hash: sha256(normalizePairCode(code)), code_expires_at: expires, code_attempts: 0 }, version))) throw fail(409, 'Tente de novo.');
      return res.status(200).json({ ok: true, code, expires_at: expires });
    }
    if (action === 'office_unpair') {
      const { version } = await readKey(db, WORKER_KEY);
      if (version && !(await writeKey(db, WORKER_KEY, {}, version))) throw fail(409, 'Tente de novo.');
      return res.status(200).json({ ok: true, office: await state() });
    }
    return res.status(400).json({ ok: false, error: 'Ação desconhecida.' });
  } catch (err) {
    return res.status((err as { status?: number }).status || 500).json({ ok: false, error: (err as Error).message });
  }
}
