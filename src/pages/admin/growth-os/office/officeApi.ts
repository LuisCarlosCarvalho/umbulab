import { useCallback, useEffect, useRef, useState } from 'react';
import { callGrowthOsApi } from '../services/growthOsRuntime';
import type { RoomStatus } from './officePlan';

export type OfficeMode = 'each_step' | 'final_only' | 'auto';
export type StepStatus = 'waiting' | 'working' | 'review' | 'done' | 'failed';
export interface OfficeStepView {
  n: number; /** Agente, a função dele e o setor onde trabalha. */ who: string; role: string; sector: string; title: string; status: StepStatus; version: number; summary: string | null; needs: string[]; error: string | null;
  started_at: string | null; finished_at: string | null; cents: number; output?: string | null; brief?: string; handoff?: string | null;
}
export interface OfficeOrder {
  id: string; code: string; title: string; text: string; status: 'queued' | 'running' | 'waiting_approval' | 'completed' | 'failed' | 'cancelled'; progress: number;
  currency: string; cents: number; cap_cents: number; created_at: string; updated_at: string; mode: OfficeMode; source: 'panel' | 'telegram' | 'routine';
  /** Setor ou agente a quem foi pedido; null = Diretor. */
  target: string | null; target_name: string | null; direct: boolean; learn: boolean;
  /** Decisões humanas exigidas (L1 conteúdo, L2 gasto) e as que já foram tomadas. */
  gates: Array<'L1' | 'L2'>; decisions: Array<{ level: 'L1' | 'L2'; decision: 'approved' | 'refused'; at: string; details: string }>; reply: string | null; next_try_at: string | null; archived: boolean; steps: OfficeStepView[];
}
export interface OfficeSpecialist {
  key: string; number: number | null; sector: string; name: string; gates: Array<'L1' | 'L2'>; input: string; steps: string[]; delivers: string; accept: string; next: string;
}
/** O plano de operações: setores, agentes e modelos de gestão. */
export interface OfficeTeam {
  sectors: Array<{ key: string; number: string | null; name: string; short: string; purpose: string; flow: string[]; rule: string; trial: { ask: string; expect: string } }>;
  specialists: OfficeSpecialist[]; templates: Array<{ key: string; title: string; text: string }>;
}
export interface OfficeAgent { key: string; name: string; number: number | null; sector: string; status: RoomStatus; order_id: string | null; doing: string | null; delivered: number }
export interface OfficeRoutine { id?: string; title: string; text: string; days: number[]; time: string; mode: OfficeMode; enabled: boolean }
export interface OfficeConfig {
  brief: { company: string; offer: string; audience: string; tone: string; avoid: string; rules: string };
  timezone: string; language: 'pt-BR' | 'pt-PT'; daily_cap_cents: number; routines: OfficeRoutine[];
  /** Nomes próprios, por chave de agente. */
  names: Record<string, string>;
}
export interface OfficeSkill { id: string; title: string; text: string; agents: string[]; enabled: boolean }
export interface OfficeNote { id: string; title: string; text: string; created_at: string }
export interface OfficeKnowledge { agents: Record<string, { style: string; brain: 'fast' | 'strong'; chat_since: string | null }>; skills: OfficeSkill[]; notes: OfficeNote[] }
/** Apresentação da empresa: uma pergunta de cada vez, sem gastar IA. As mesmas perguntas estão em public/agentes/worker.mjs. */
export const BRIEF_QUESTIONS: Array<{ field: keyof OfficeConfig['brief']; ask: string; hint: string }> = [
  { field: 'company', ask: 'Como se chama a empresa e o que ela é, numa frase?', hint: 'Exemplo: UmbuLab, agência digital que cria sites e marcas.' },
  { field: 'offer', ask: 'O que vende, e a partir de que preço?', hint: 'Só o que é verdade: os agentes usam isto como facto.' },
  { field: 'audience', ask: 'Quem são os clientes que quer atrair?', hint: 'Ramo, tamanho e cidades.' },
  { field: 'tone', ask: 'Como a marca deve falar com o cliente?', hint: 'Exemplo: próximo, claro e confiante.' },
  { field: 'avoid', ask: 'Que palavras ou promessas a equipe nunca deve usar?', hint: 'Exemplo: garantido, barato, primeiro lugar no Google.' },
  { field: 'rules', ask: 'Que regras valem sempre?', hint: 'Descontos, prazos, o que precisa passar por você.' },
];
export interface OfficeState {
  server_now: string; paused: boolean; brain: boolean; config: OfficeConfig; spent_today_cents: number;
  worker: { paired: boolean; paired_at: string | null; last_seen_at: string | null; version: string | null; telegram: boolean; online: boolean; code_expires_at: string | null };
  agents: OfficeAgent[]; orders: OfficeOrder[]; can_advance: boolean;
}

export const ORDER_TEXT: Record<OfficeOrder['status'], string> = { queued: 'Na fila', running: 'Em andamento', waiting_approval: 'Espera por você', completed: 'Concluído', failed: 'Precisa de atenção', cancelled: 'Cancelado' };
/** Como se chama quem faz a etapa: o nome que o dono deu, ou a função. */
export const nick = (names: Record<string, string>, s: Pick<OfficeStepView, 'who' | 'role'>): string => names[s.who] || s.role;

/** A última decisão de um pedido com peças é a revisão L1 do conteúdo. */
export const approveLabel = (o: OfficeOrder) => { const r = o.steps.find((s) => s.status === 'review'); return o.learn ? 'Guardar' : r && r.n > 1 && r.n === o.steps.length && o.gates.includes('L1') ? 'Aprovar conteúdo (L1)' : 'Aprovar'; };

/** Estado da planta. Com a VPS desligada, o painel aberto faz avançar a equipa (uma etapa de cada vez). */
export function useOffice() {
  const [office, setOffice] = useState<OfficeState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const alive = useRef(true);
  const advancing = useRef(false);
  /** Ignora respostas antigas que cheguem depois de uma mais recente. */
  const stamp = useRef('');
  const apply = useCallback((o: OfficeState | undefined) => {
    if (!o || !alive.current || o.server_now < stamp.current) return;
    stamp.current = o.server_now;
    setOffice(o);
    setError(null);
  }, []);

  const call = useCallback(async <T,>(action: string, body: Record<string, unknown> = {}): Promise<T> => {
    const r = await callGrowthOsApi<T>(action, { method: 'POST', body });
    apply((r as { office?: OfficeState }).office);
    return r;
  }, [apply]);

  const refresh = useCallback(async () => {
    try {
      apply((await callGrowthOsApi<{ office: OfficeState }>('office_state')).office);
    } catch (e) {
      if (alive.current) setError((e as Error).message);
    }
  }, [apply]);

  useEffect(() => {
    alive.current = true;
    void refresh();
    const t = setInterval(() => { if (!document.hidden) void refresh(); }, 5000);
    return () => { alive.current = false; clearInterval(t); };
  }, [refresh]);

  useEffect(() => {
    if (!office?.can_advance || office.worker.online || advancing.current) return;
    advancing.current = true;
    // Mostra logo quem começou a trabalhar, sem esperar pela atualização de 5 em 5 segundos.
    setTimeout(() => { if (alive.current && advancing.current) void refresh(); }, 1200);
    call<{ office: OfficeState; result: { did: string; message?: string } }>('office_advance')
      .then((r) => { if (alive.current) setNotice(r.result.did === 'daily_cap' ? r.result.message || 'Limite diário atingido.' : null); })
      .catch((e: Error) => { if (alive.current) setNotice(e.message); })
      .finally(() => { advancing.current = false; });
  }, [office, call, refresh]);

  return { office, error, notice, call, refresh };
}

export type OfficeCall = ReturnType<typeof useOffice>['call'];

export const money = (cents: number, currency: string) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: currency || 'EUR' }).format(cents / 100);
export const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
/** Guarda um texto como ficheiro .md no computador de quem está a ver. */
export function saveText(title: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
  Object.assign(document.createElement('a'), { href: url, download: `${title.replace(/[^\p{L}\p{N} -]/gu, '').trim().slice(0, 60) || 'entrega'}.md` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
