import React, { Suspense, lazy, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Activity, Bot, Building2, CheckCircle2, Loader2, Mic, Plug, Rocket, Sparkles } from 'lucide-react';
import {
  GrowthOsCurrency,
  GrowthOsSection,
  isValidGrowthOsSection,
  parseGrowthOsSection,
} from '../../../types/growthOs';
import { GROWTH_OS_SECTIONS_META } from './mockPreviewData';
import { GrowthOsStatusBanner } from './components/GrowthOsStatusBanner';
import { GrowthOsSubNav } from './components/GrowthOsSubNav';
import { VoiceCoordinatorModal } from './components/VoiceCoordinatorModal';
import {
  createAndExecuteMission,
  hydrateGrowthOsFromBackend,
  useGrowthOsRuntime,
} from './services/growthOsRuntime';
import { showToast } from '../../../components/ui/Toast';

const OverviewView = lazy(() => import('./views/OverviewView'));
const AgentsTeamView = lazy(() => import('./views/AgentsTeamView'));
const AgentOfficeView = lazy(() => import('./views/AgentOfficeView'));
const AutopilotView = lazy(() => import('./views/AutopilotView'));
const ProjectsView = lazy(() => import('./views/ProjectsView'));
const SocialHubView = lazy(() => import('./views/SocialHubView'));
const OpportunityRadarView = lazy(() => import('./views/OpportunityRadarView'));
const AbCampaignsView = lazy(() => import('./views/AbCampaignsView'));
const CampaignCalendarView = lazy(() => import('./views/CampaignCalendarView'));
const CreativeStudioView = lazy(() => import('./views/CreativeStudioView'));
const TasksApprovalsView = lazy(() => import('./views/TasksApprovalsView'));
const FinanceLedgerView = lazy(() => import('./views/FinanceLedgerView'));
const ReportsPerformanceView = lazy(() => import('./views/ReportsPerformanceView'));
const IntegrationsSettingsView = lazy(() => import('./views/IntegrationsSettingsView'));

interface GrowthOsShellProps {
  onOpenExistingAdminTab?: (tab: 'financial_intelligence' | 'checkout_config') => void;
  onNavigateAdminTab?: (tab: 'financial_intelligence' | 'checkout_config') => void;
}

const CURRENCY_OPTIONS: GrowthOsCurrency[] = ['EUR', 'BRL', 'USD'];

export const GrowthOsShell: React.FC<GrowthOsShellProps> = ({
  onOpenExistingAdminTab,
  onNavigateAdminTab,
}) => {
  const handleAdminTab = (tab: 'financial_intelligence' | 'checkout_config') => {
    onOpenExistingAdminTab?.(tab);
    onNavigateAdminTab?.(tab);
  };
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedCurrency, setSelectedCurrency] = useState<GrowthOsCurrency>('EUR');
  const [showVoiceCoordinator, setShowVoiceCoordinator] = useState(false);
  const [launchingProof, setLaunchingProof] = useState(false);
  const state = useGrowthOsRuntime();

  const rawSection = searchParams.get('section');
  const activeSection: GrowthOsSection = parseGrowthOsSection(rawSection);

  useEffect(() => {
    void hydrateGrowthOsFromBackend();
  }, []);

  useEffect(() => {
    if (!isValidGrowthOsSection(rawSection)) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('tab', 'growth_os');
          next.set('section', 'autopilot');
          return next;
        },
        { replace: true }
      );
    }
  }, [rawSection, setSearchParams]);

  const handleSelectSection = (nextSection: GrowthOsSection) => {
    if (nextSection === activeSection && rawSection === nextSection) return;
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', 'growth_os');
      next.set('section', nextSection);
      return next;
    });
  };

  const handleQuickLaunchProofMission = async () => {
    if (launchingProof) return;
    setLaunchingProof(true);
    try {
      const mission = await createAndExecuteMission({
        title: 'Pesquisar oportunidades de produtos digitais para a UmbuLab',
        objective:
          'Pesquisar e selecionar 3 oportunidades de produtos digitais B2B/SaaS para Portugal e Brasil, calcular viabilidade comercial e margem em EUR/BRL, redigir proposta de valor bilingue e submeter a revisão de qualidade.',
        market: selectedCurrency === 'BRL' ? 'BR' : 'PT',
        currency: selectedCurrency,
        budget_cap_cents: selectedCurrency === 'BRL' ? 4500 : 1500,
        priority: 'high',
        execution_mode: 'approval_required',
      });
      showToast(
        `Missão "${mission.code}" concluída pela equipa! Veja o resultado em Tarefas e Aprovações.`,
        'success'
      );
      handleSelectSection('tasks_approvals');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao executar missão';
      showToast(msg, 'error');
    } finally {
      setLaunchingProof(false);
    }
  };

  const currentMeta =
    GROWTH_OS_SECTIONS_META.find((s) => s.key === activeSection) || GROWTH_OS_SECTIONS_META[0];

  const configuredAgentsCount = state.agents.filter((a) => a.status !== 'paused').length;
  const connectedProviderKeys = new Set(
    state.integrations.filter((i) => i.status === 'connected').map((i) => i.provider_key)
  );
  const readyRealAgentsCount = state.agents.filter(
    (a) => a.status !== 'paused' && connectedProviderKeys.has(a.preferred_provider)
  ).length;
  const isPaused = state.system_controls.pause_new_executions;
  const pendingApprovalsCount = state.approvals.filter((a) => a.status === 'awaiting_approval').length;
  const liveMissionsCount = state.missions.filter((m) => m.adapter_mode === 'live_provider_api').length;
  const connectedIntegrationsCount = state.integrations.filter((i) => i.status === 'connected').length;

  return (
    <div className="rounded-3xl bg-umbu-light dark:bg-umbu-dark text-zinc-900 dark:text-zinc-100 p-2 sm:p-4 lg:p-5 space-y-5 transition-colors duration-200">
      {/* Cabeçalho do módulo: título da área, estado e ações rápidas */}
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-zinc-950 via-zinc-900 to-emerald-950 p-5 sm:p-7 text-white shadow-xl ring-1 ring-white/10">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-umbu-neon/20 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 left-1/3 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl" />

        <div className="relative flex flex-col xl:flex-row xl:items-start justify-between gap-5">
          <div className="space-y-2 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-extrabold uppercase tracking-widest text-umbu-neon ring-1 ring-white/15">
                <Sparkles size={13} aria-hidden="true" /> UmbuLab AI Growth OS
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ring-1 ${
                  isPaused
                    ? 'bg-red-500/15 text-red-200 ring-red-400/30'
                    : readyRealAgentsCount > 0
                      ? 'bg-emerald-500/15 text-emerald-200 ring-emerald-400/30'
                      : 'bg-amber-500/15 text-amber-200 ring-amber-400/30'
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${isPaused ? 'bg-red-400' : readyRealAgentsCount > 0 ? 'bg-emerald-400' : 'bg-amber-400'}`} aria-hidden="true" />
                {isPaused ? 'Pausado (kill-switch)' : readyRealAgentsCount > 0 ? `${readyRealAgentsCount} agentes com IA real` : 'Modo de testes • IA paga desligada'}
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight !text-white">{currentMeta.title}</h2>
            <p className="max-w-3xl text-sm leading-relaxed text-zinc-300">{currentMeta.description}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 xl:justify-end xl:max-w-md">
            <button
              type="button"
              onClick={() => handleSelectSection('agent_office')}
              className="inline-flex items-center gap-2 rounded-xl bg-umbu-neon px-4 py-2.5 text-sm font-extrabold text-zinc-950 shadow-sm transition hover:brightness-110"
            >
              <Building2 className="h-4 w-4" /> Planta dos agentes
            </button>
            <button
              type="button"
              onClick={() => setShowVoiceCoordinator(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-zinc-900 shadow-sm transition hover:bg-zinc-100"
            >
              <Mic className="h-4 w-4" /> Falar com o Diretor
            </button>
            <button
              type="button"
              disabled={launchingProof}
              onClick={handleQuickLaunchProofMission}
              className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-bold text-white ring-1 ring-white/20 transition hover:bg-white/15 disabled:opacity-50"
            >
              <Rocket className="h-4 w-4" /> {launchingProof ? 'A executar…' : 'Missão de teste'}
            </button>
            <div className="flex items-center gap-1 rounded-xl bg-white/10 p-1 ring-1 ring-white/15" role="group" aria-label="Moeda">
              {CURRENCY_OPTIONS.map((curr) => (
                <button
                  key={curr}
                  type="button"
                  aria-pressed={selectedCurrency === curr}
                  onClick={() => setSelectedCurrency(curr)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-extrabold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-umbu-neon ${
                    selectedCurrency === curr ? 'bg-umbu-neon text-zinc-950' : 'text-zinc-200 hover:bg-white/10'
                  }`}
                >
                  {curr}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Indicadores reais (Supabase) */}
        <div className="relative mt-6 grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { icon: Bot, label: 'Agentes ativos', value: `${configuredAgentsCount}/10`, hint: 'equipa disponível' },
            { icon: Activity, label: 'Missões', value: String(state.missions.length), hint: `${liveMissionsCount} com IA real • ${state.missions.length - liveMissionsCount} por regras/testes` },
            { icon: CheckCircle2, label: 'Aprovações pendentes', value: String(pendingApprovalsCount), hint: pendingApprovalsCount ? 'à espera da sua decisão' : 'nada pendente', onClick: () => handleSelectSection('tasks_approvals') },
            { icon: Plug, label: 'Integrações ligadas', value: `${connectedIntegrationsCount}/${state.integrations.length || 13}`, hint: 'testadas no servidor', onClick: () => handleSelectSection('settings') },
          ].map((kpi) => {
            const Icon = kpi.icon;
            const body = (
              <>
                <p className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-umbu-neon"><Icon size={15} aria-hidden="true" /></span>
                  {kpi.label}
                </p>
                <p className="mt-2 text-2xl font-extrabold tracking-tight !text-white">{kpi.value}</p>
                <p className="text-[11px] text-zinc-400">{kpi.hint}</p>
              </>
            );
            return kpi.onClick ? (
              <button key={kpi.label} type="button" onClick={kpi.onClick}
                className="rounded-2xl bg-white/[0.06] p-4 text-left ring-1 ring-white/10 backdrop-blur transition hover:bg-white/[0.1] focus:outline-none focus-visible:ring-2 focus-visible:ring-umbu-neon">
                {body}
              </button>
            ) : (
              <div key={kpi.label} className="rounded-2xl bg-white/[0.06] p-4 ring-1 ring-white/10 backdrop-blur">{body}</div>
            );
          })}
        </div>
      </header>

      {/* Transparência operacional: como funciona / kill-switch */}
      <GrowthOsStatusBanner />

      {/* Sub-navegação acessível das 9 áreas */}
      <GrowthOsSubNav
        sections={GROWTH_OS_SECTIONS_META}
        activeSection={activeSection}
        onSelectSection={handleSelectSection}
      />

      {/* Painel ativo carregado via React.lazy */}
      <section
        id={`growth-os-panel-${activeSection}`}
        role="tabpanel"
        aria-labelledby={`growth-os-tab-${activeSection}`}
        tabIndex={0}
        className="focus:outline-none min-h-[360px] min-w-0"
      >
        <Suspense
          fallback={
            <div className="flex flex-col items-center justify-center py-16">
              <Loader2 className="h-8 w-8 text-umbu-primary animate-spin mb-3" aria-hidden="true" />
              <p className="text-sm font-semibold text-zinc-600 dark:text-zinc-400">
                A carregar área {currentMeta.short_label}...
              </p>
            </div>
          }
        >
          {activeSection === 'overview' && (
            <OverviewView
              selectedCurrency={selectedCurrency}
              onNavigateSection={handleSelectSection}
            />
          )}
          {activeSection === 'autopilot' && <AutopilotView />}
          {activeSection === 'projects' && <ProjectsView />}
          {activeSection === 'social_hub' && <SocialHubView />}
          {activeSection === 'agents' && <AgentsTeamView />}
          {activeSection === 'agent_office' && <AgentOfficeView onClose={() => handleSelectSection('autopilot')} />}
          {activeSection === 'opportunities' && (
            <OpportunityRadarView onNavigateSection={handleSelectSection} />
          )}
          {activeSection === 'ab_campaigns' && <AbCampaignsView />}
          {activeSection === 'campaign_calendar' && <CampaignCalendarView />}
          {activeSection === 'creative_studio' && <CreativeStudioView />}
          {activeSection === 'tasks_approvals' && <TasksApprovalsView />}
          {activeSection === 'finance' && (
            <FinanceLedgerView
              selectedCurrency={selectedCurrency}
              onNavigateAdminTab={handleAdminTab}
            />
          )}
          {activeSection === 'reports' && <ReportsPerformanceView />}
          {activeSection === 'settings' && <IntegrationsSettingsView />}
        </Suspense>
      </section>

      {showVoiceCoordinator && (
        <VoiceCoordinatorModal
          onClose={() => setShowVoiceCoordinator(false)}
          onNavigateSection={handleSelectSection}
        />
      )}
    </div>
  );
};

export default GrowthOsShell;
