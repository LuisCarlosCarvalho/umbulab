/**
 * Piloto automático do AI Growth OS.
 *
 * O ops_director coordena a equipa de ponta a ponta usando SÓ as ações reais que já existem
 * (pesquisa multifonte, diagnóstico, rascunho, campanha com 7 especialistas). Cada agente
 * regista o que fez numa conversa visível, guardada no Supabase (ai_missions, kind=autopilot).
 *
 * O único ponto humano é a decisão final (aprovar/rejeitar) — nada é enviado, publicado
 * ou pago automaticamente. Sem IA paga: as mensagens dos agentes descrevem ações reais.
 */
import type { B2bLeadRecord, CampaignRecord } from '../../../../types/growthOs';
import {
  B2B_SECTOR_OPTIONS,
  callGrowthOsApi,
  decideCampaign,
  generateCampaignFromOpportunity,
  listCampaigns,
  prepareB2bOutreachDraft,
  refreshB2bDiagnosticReport,
  reviewB2bOutreachDraft,
  searchB2bCompanies,
  startB2bLeadDiagnostic,
} from './growthOsRuntime';

export type AutopilotAgent =
  | 'ops_director'
  | 'b2b_prospector'
  | 'market_intel'
  | 'commercial_analyst'
  | 'creative_director'
  | 'traffic_manager'
  | 'finance_analyst'
  | 'quality_auditor';

export const AUTOPILOT_AGENT_LABELS: Record<AutopilotAgent, { name: string; role: string; initials: string }> = {
  ops_director: { name: 'Diretor de Operações', role: 'coordena a equipa', initials: 'DO' },
  b2b_prospector: { name: 'Prospetor B2B', role: 'encontra negócios e escreve a abordagem', initials: 'PB' },
  market_intel: { name: 'Inteligência de Mercado', role: 'compara fontes', initials: 'IM' },
  commercial_analyst: { name: 'Estrategista Comercial', role: 'diagnostica e escolhe a oferta', initials: 'EC' },
  creative_director: { name: 'Direção Criativa', role: 'cria anúncios e textos', initials: 'DC' },
  traffic_manager: { name: 'Gestor de Tráfego', role: 'prepara canais e links', initials: 'GT' },
  finance_analyst: { name: 'Analista Financeiro', role: 'controla custos', initials: 'AF' },
  quality_auditor: { name: 'Auditor de Qualidade', role: 'revê tudo antes de si', initials: 'AQ' },
};

export interface AutopilotInput {
  country: 'PT' | 'BR';
  city: string;
  sector: string;
  max_leads: number;
}

export interface AutopilotLogEntry {
  at: string;
  agent: AutopilotAgent;
  text: string;
  level: 'info' | 'ok' | 'warning' | 'error';
}

export interface AutopilotItem {
  lead_id: string;
  name: string;
  campaign_code: string | null;
  campaign_id: string | null;
  decision: 'pending' | 'approved' | 'rejected';
}

export interface AutopilotRun {
  mission_id: string | null;
  code: string | null;
  input: AutopilotInput & { sector_label: string };
  status: 'running' | 'ready_for_review' | 'completed' | 'failed';
  progress: number;
  log: AutopilotLogEntry[];
  items: AutopilotItem[];
  summary: string | null;
}

export interface AutopilotRunRecord {
  id: string;
  code: string;
  title: string;
  status: string;
  progress_percent: number;
  result_summary: string | null;
  created_at: string;
  metadata: { input: AutopilotRun['input']; run_status: AutopilotRun['status']; log: AutopilotLogEntry[]; items: AutopilotItem[] };
}

export function sectorLabel(key: string): string {
  return B2B_SECTOR_OPTIONS.find((o) => o.key === key)?.label || key;
}

export async function listAutopilotRuns(): Promise<AutopilotRunRecord[]> {
  const data = await callGrowthOsApi<{ runs: AutopilotRunRecord[] }>('autopilot_list');
  return data.runs;
}

export function runFromRecord(r: AutopilotRunRecord): AutopilotRun {
  return {
    mission_id: r.id,
    code: r.code,
    input: r.metadata.input,
    status: r.metadata.run_status,
    progress: r.progress_percent,
    log: r.metadata.log || [],
    items: r.metadata.items || [],
    summary: r.result_summary,
  };
}

async function saveRun(run: AutopilotRun): Promise<void> {
  const data = await callGrowthOsApi<{ mission_id: string; code: string }>('autopilot_save', {
    method: 'POST',
    body: {
      mission_id: run.mission_id,
      input: run.input,
      status: run.status,
      progress: run.progress,
      log: run.log,
      items: run.items,
      summary: run.summary,
    },
  });
  run.mission_id = data.mission_id;
  run.code = data.code;
}

const SOURCES = ['overture_maps', 'foursquare_os_places', 'openstreetmap'] as const;
const SOURCE_LABEL: Record<(typeof SOURCES)[number], string> = {
  overture_maps: 'Overture Maps',
  foursquare_os_places: 'Foursquare',
  openstreetmap: 'OpenStreetMap',
};

/** Prioridade comercial: pontuação, depois contacto público, depois falta de site próprio (oportunidade). */
export function pickBestLeads(leads: B2bLeadRecord[], n: number): B2bLeadRecord[] {
  const rank = (l: B2bLeadRecord) =>
    l.potential_score + (l.raw_signals.phone || l.raw_signals.email ? 15 : 0) + (l.raw_signals.website_kind && l.raw_signals.website_kind !== 'own' ? 5 : 0);
  return [...leads].sort((a, b) => rank(b) - rank(a)).slice(0, n);
}

/** Verificação automática do rascunho pelo quality_auditor (regras objetivas). */
export function auditOutreach(text: string): { passed: boolean; issues: string[] } {
  const issues: string[] = [];
  if (!/não receber mais|removemos/i.test(text)) issues.push('falta a opção de não receber mais contactos');
  if (/HTTP \d{3}|TTFB|Cabeçalhos|x-frame|ms\)/i.test(text)) issues.push('contém dados técnicos em bruto');
  if (text.length > 1400) issues.push('texto demasiado longo');
  if (/garant|100%|sem risco/i.test(text)) issues.push('promessa exagerada');
  return { passed: issues.length === 0, issues };
}

export interface AutopilotCallbacks {
  onUpdate: (run: AutopilotRun) => void;
  signal?: AbortSignal;
}

/**
 * Executa o fluxo completo. Cada passo usa as rotas reais; falhas de um lead não param os outros.
 */
export async function runAutopilot(input: AutopilotInput, cb: AutopilotCallbacks): Promise<AutopilotRun> {
  const run: AutopilotRun = {
    mission_id: null,
    code: null,
    input: { ...input, sector_label: sectorLabel(input.sector) },
    status: 'running',
    progress: 0,
    log: [],
    items: [],
    summary: null,
  };
  const say = (agent: AutopilotAgent, text: string, level: AutopilotLogEntry['level'] = 'info') => {
    run.log.push({ at: new Date().toISOString(), agent, text, level });
    cb.onUpdate({ ...run, log: [...run.log], items: [...run.items] });
  };
  const step = async (progress: number) => {
    run.progress = progress;
    cb.onUpdate({ ...run, log: [...run.log], items: [...run.items] });
    try {
      await saveRun(run);
    } catch {
      /* o registo é secundário: a execução continua mesmo que a gravação do histórico falhe */
    }
  };
  const aborted = () => cb.signal?.aborted;
  const label = run.input.sector_label.toLowerCase();

  say('ops_director', `Pedido recebido: encontrar até ${input.max_leads} negócios de "${label}" em ${input.city}. Vou distribuir o trabalho pela equipa e só volto a falar consigo quando houver algo para aprovar.`);
  await saveRun(run); // cria o registo (respeita o kill-switch)

  // 1. Pesquisa multifonte
  say('b2b_prospector', `Vou pesquisar em 3 fontes de dados abertos ao mesmo tempo (${SOURCES.map((s) => SOURCE_LABEL[s]).join(', ')}).`);
  const byId = new Map<string, B2bLeadRecord>();
  const results = await Promise.allSettled(
    SOURCES.map((source) =>
      searchB2bCompanies({ country: input.country, city: input.city, radius_km: 5, sector: input.sector, max_results: 20, service: 'website' }, { source, signal: cb.signal })
    )
  );
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') {
      r.value.leads.forEach((l) => byId.set(l.id, l));
      say('market_intel', `${SOURCE_LABEL[SOURCES[i]]}: ${r.value.leads.length} negócios encontrados.`, r.value.leads.length ? 'ok' : 'info');
    } else {
      say('market_intel', `${SOURCE_LABEL[SOURCES[i]]} não respondeu (${(r.reason as Error)?.message?.slice(0, 120) || 'erro'}). Continuo com as outras fontes.`, 'warning');
    }
  });
  if (aborted()) throw new Error('Execução cancelada.');
  const all = [...byId.values()];
  if (!all.length) {
    run.status = 'failed';
    run.summary = 'Nenhum negócio encontrado nas fontes para este pedido.';
    say('ops_director', 'Não encontrei negócios com estes critérios. Experimente outra cidade ou outro tipo de negócio.', 'error');
    await step(100);
    return run;
  }
  await step(20);

  // 2. Seleção
  const chosen = pickBestLeads(all, input.max_leads);
  const noSite = chosen.filter((l) => !l.raw_signals.website || (l.raw_signals.website_kind && l.raw_signals.website_kind !== 'own')).length;
  say(
    'commercial_analyst',
    `De ${all.length} negócios, escolhi os ${chosen.length} com mais potencial: ${chosen.map((l) => l.raw_signals.name).join(', ')}. ${noSite} não têm website próprio (oportunidade direta) e ${chosen.filter((l) => l.raw_signals.phone || l.raw_signals.email).length} têm contacto público.`,
    'ok'
  );
  run.items = chosen.map((l) => ({ lead_id: l.id, name: l.raw_signals.name, campaign_code: null, campaign_id: null, decision: 'pending' }));
  await step(30);

  // 3-5. Para cada negócio: diagnóstico → mensagem → campanha
  const per = 60 / chosen.length;
  for (let i = 0; i < chosen.length; i++) {
    if (aborted()) throw new Error('Execução cancelada.');
    let lead = chosen[i];
    const s = lead.raw_signals;
    const name = s.name;
    try {
      if (!s.diagnostic_report) {
        if (s.website && (s.website_kind || 'own') === 'own' && !s.diagnostic_mission_code) {
          say('commercial_analyst', `${name}: tem website próprio, vou medir velocidade, segurança, telemóvel e SEO.`);
          lead = (await startB2bLeadDiagnostic(lead)).lead;
        } else {
          lead = await refreshB2bDiagnosticReport(lead.id);
        }
      }
      const rep = lead.raw_signals.diagnostic_report;
      say('commercial_analyst', `${name}: ${rep?.headline || 'diagnóstico concluído.'}`, 'ok');

      if (!lead.raw_signals.outreach || lead.raw_signals.outreach.status === 'rejected') {
        lead = await prepareB2bOutreachDraft(lead.id);
      }
      const audit = auditOutreach(lead.raw_signals.outreach?.text || '');
      say('b2b_prospector', `${name}: mensagem de abordagem escrita com base no diagnóstico.`);
      say('quality_auditor', audit.passed ? `${name}: mensagem revista, sem problemas (tem opção de recusa, sem promessas exageradas, sem dados técnicos em bruto).` : `${name}: mensagem precisa de atenção: ${audit.issues.join('; ')}.`, audit.passed ? 'ok' : 'warning');

      let code = lead.raw_signals.campaign_codes?.slice(-1)[0] || null;
      if (!code) {
        const g = await generateCampaignFromOpportunity(lead.id, {
          channels: ['meta_instagram', 'meta_facebook', 'google_search', 'email'],
          objective: 'leads',
          monthly_budget_cents: 0,
          landing_url: 'https://umbulab.com/diagnostico-digital',
          image_urls: [],
        });
        code = g.code;
        say('creative_director', `${name}: campanha ${code} criada com anúncios A/B para Instagram, Facebook e Google e um e-mail.`, 'ok');
        say('traffic_manager', `${name}: links com UTM preparados por canal. Conectores Meta/Google ficam "aguarda conexão": nada é publicado.`);
      } else {
        say('creative_director', `${name}: já tinha a campanha ${code}; reaproveito-a.`);
      }
      run.items[i] = { ...run.items[i], campaign_code: code };
    } catch (err) {
      say('ops_director', `${name}: não consegui concluir (${err instanceof Error ? err.message.slice(0, 160) : String(err)}). Sigo com os restantes.`, 'error');
    }
    await step(Math.round(30 + per * (i + 1)));
  }

  // Ligar campanhas aos itens (id + resultado do auditor da campanha)
  try {
    const campaigns: CampaignRecord[] = await listCampaigns();
    run.items = run.items.map((it) => {
      const c = campaigns.find((x) => x.code === it.campaign_code);
      return c ? { ...it, campaign_id: c.id } : it;
    });
    const failedQa = campaigns.filter((c) => run.items.some((it) => it.campaign_code === c.code) && c.steps?.some((st) => st.assigned_agent === 'quality_auditor' && (st.output_payload as { passed?: boolean })?.passed === false));
    say('quality_auditor', failedQa.length ? `${failedQa.length} campanha(s) com pontos a corrigir: ${failedQa.map((c) => c.code).join(', ')}.` : 'Todas as campanhas passaram a verificação de qualidade (limites de caracteres, UTMs, avisos legais).', failedQa.length ? 'warning' : 'ok');
  } catch {
    /* sem impacto na execução */
  }
  say('finance_analyst', 'Orçamento de anúncios: 0 (nada ativado). Nenhuma despesa foi feita sem a sua autorização.');

  const ready = run.items.filter((it) => it.campaign_code).length;
  run.status = ready ? 'ready_for_review' : 'failed';
  run.summary = `${ready} de ${run.items.length} negócios com diagnóstico, mensagem e campanha prontos para a sua decisão.`;
  say('ops_director', ready ? `Trabalho concluído. ${run.summary} Reveja abaixo e carregue em "Aprovar" ou "Rejeitar".` : 'Não foi possível preparar nenhum negócio. Veja os erros acima.', ready ? 'ok' : 'error');
  await step(100);
  return run;
}

/** Decisão humana final: aplica-se à mensagem e à campanha do negócio. Nada é enviado nem publicado. */
export async function decideAutopilotItem(
  run: AutopilotRun,
  leadId: string,
  decision: 'approved' | 'rejected',
  editedText?: string
): Promise<AutopilotRun> {
  const item = run.items.find((i) => i.lead_id === leadId);
  if (!item) throw new Error('Negócio não encontrado nesta execução.');
  await reviewB2bOutreachDraft(leadId, decision, editedText);
  if (item.campaign_id) {
    try {
      await decideCampaign(item.campaign_id, decision, 'Decisão no Piloto automático');
    } catch (err) {
      // Campanha já decidida antes: mantém-se a decisão anterior.
      if (!/já|decid/i.test(err instanceof Error ? err.message : '')) throw err;
    }
  }
  const items = run.items.map((i) => (i.lead_id === leadId ? { ...i, decision } : i));
  const done = items.every((i) => i.decision !== 'pending' || !i.campaign_code);
  const next: AutopilotRun = {
    ...run,
    items,
    status: done ? 'completed' : run.status,
    log: [
      ...run.log,
      {
        at: new Date().toISOString(),
        agent: 'ops_director',
        text: `${item.name}: ${decision === 'approved' ? 'aprovado por si. Mensagem e campanha prontas a usar; nada foi enviado nem publicado.' : 'rejeitado por si.'}`,
        level: decision === 'approved' ? 'ok' : 'info',
      },
    ],
  };
  await saveRun(next);
  return next;
}
