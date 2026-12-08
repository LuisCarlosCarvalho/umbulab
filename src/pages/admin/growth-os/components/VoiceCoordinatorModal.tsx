import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Square,
  Send,
  Bot,
  Rocket,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Sliders,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import {
  sendCoordinatorMessage,
  resetCoordinatorSession,
  useGrowthOsRuntime,
} from '../services/growthOsRuntime';
import {
  CoordinatorSpeechController,
  loadVoicePreferences,
  saveVoicePreferences,
  selectBestVoiceForPreferences,
  type CoordinatorVoicePreferences,
  type VoiceOptionDescriptor,
  type VoiceLocaleOption,
  type VoiceGenderOption,
} from '../utils/coordinatorVoiceEngine';
import type { GrowthOsSection, CoordinatorLifecycleStage } from '../../../../types/growthOs';
import { showToast } from '../../../../components/ui/Toast';

interface VoiceCoordinatorModalProps {
  onClose: () => void;
  onNavigateSection?: (section: GrowthOsSection) => void;
}

const LIFECYCLE_BADGE_MAP: Record<
  CoordinatorLifecycleStage,
  { label: string; className: string }
> = {
  idle: {
    label: 'Sessão Pronta',
    className:
      'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
  },
  plan_prepared: {
    label: 'Plano Preparado',
    className:
      'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
  },
  awaiting_confirmation: {
    label: 'A Aguardar Confirmação ("Sim")',
    className:
      'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  },
  persisted_draft: {
    label: 'Rascunho de Missão Preparado',
    className:
      'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
  },
  mission_authorized: {
    label: 'Missão Autorizada',
    className:
      'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  mission_running: {
    label: 'Missão em Execução',
    className:
      'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
  },
  awaiting_human_approval: {
    label: 'Persistida no Supabase • Aguarda Aprovação Humana',
    className:
      'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  mission_completed: {
    label: 'Missão Concluída',
    className:
      'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  execution_blocked: {
    label: 'Execução / Persistência Bloqueada',
    className:
      'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300',
  },
  cancelled: {
    label: 'Plano Cancelado',
    className:
      'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-400',
  },
};

export const VoiceCoordinatorModal: React.FC<VoiceCoordinatorModalProps> = ({
  onClose,
  onNavigateSection,
}) => {
  const state = useGrowthOsRuntime();
  const [inputText, setInputText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [sending, setSending] = useState(false);
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);
  const [voicePrefs, setVoicePrefs] = useState<CoordinatorVoicePreferences>(() =>
    loadVoicePreferences()
  );
  const [availableVoices, setAvailableVoices] = useState<VoiceOptionDescriptor[]>([]);

  const recognitionRef = useRef<any>(null);
  const speechControllerRef = useRef<CoordinatorSpeechController | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new CoordinatorSpeechController(undefined, (speaking) => {
      setIsSpeaking(speaking);
    });
    speechControllerRef.current = controller;

    const refreshVoices = () => {
      const voices = controller.getAvailablePortugueseVoices();
      setAvailableVoices(voices);
    };

    refreshVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = refreshVoices;
    }

    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      controller.stopSpeaking();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.onvoiceschanged = null;
      }
    };
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [state.coordinator_messages.length]);

  const updatePreferences = (patch: Partial<CoordinatorVoicePreferences>) => {
    setVoicePrefs((prev) => {
      const next: CoordinatorVoicePreferences = { ...prev, ...patch };
      saveVoicePreferences(next);
      if (patch.enabled === false) {
        speechControllerRef.current?.stopSpeaking();
      }
      return next;
    });
  };

  const handleStopSpeaking = () => {
    speechControllerRef.current?.stopSpeaking();
  };

  const activeVoiceDescriptor = selectBestVoiceForPreferences(availableVoices, voicePrefs);
  const voicesInSelectedLocale = availableVoices.filter(
    (v) => v.normalized_locale === voicePrefs.locale
  );
  const voicePoolForDropdown =
    voicesInSelectedLocale.length > 0 ? voicesInSelectedLocale : availableVoices;

  const handleToggleMic = () => {
    // Interromper fala do coordenador ao abrir microfone para evitar eco
    speechControllerRef.current?.stopSpeaking();

    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setIsListening(false);
      return;
    }

    const SpeechRecognitionAPI =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognitionAPI) {
      showToast(
        'O seu navegador atual não suporta reconhecimento de voz nativo. Utilize o campo de texto abaixo.',
        'info'
      );
      return;
    }

    const recognition = new SpeechRecognitionAPI();
    recognition.lang = voicePrefs.locale;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);
    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const handleSend = async (customPrompt?: string) => {
    const textToSend = (customPrompt ?? inputText).trim();
    if (!textToSend || sending) return;

    // Interromper imediatamente qualquer fala em curso ao enviar nova instrução
    speechControllerRef.current?.stopSpeaking();

    setSending(true);
    if (!customPrompt) setInputText('');

    try {
      const reply = await sendCoordinatorMessage(textToSend);
      speechControllerRef.current?.speak(
        reply.spoken_text || reply.text,
        voicePrefs,
        reply.message_id
      );

      if (reply.created_mission_id) {
        if (reply.persistence_verified) {
          showToast(
            `Missão ${reply.created_mission_code || ''} persistida no Supabase e retida para Aprovação Humana!`,
            'success'
          );
        } else {
          showToast(
            `Rascunho de missão ${reply.created_mission_code || ''} preparado na Sala de Comando.`,
            'info'
          );
        }
      } else if (reply.error_code === 'KILL_SWITCH_ACTIVE') {
        showToast(
          'Execução bloqueada pelo Kill-Switch Global ativo. O plano permanece guardado na sessão.',
          'info'
        );
      } else if (reply.error_code) {
        showToast(
          'Falha na execução ou persistência da missão. Verifique o motivo reportado na Sala de Comando.',
          'error'
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao comunicar com o Coordenador';
      showToast(msg, 'error');
    } finally {
      setSending(false);
    }
  };

  const session = state.coordinator_session;
  const pendingPlan = session?.pending_plan;
  const isConfirmationPending = Boolean(session?.confirmation_pending && pendingPlan);
  const currentStage: CoordinatorLifecycleStage =
    session?.last_mission_stage || (isConfirmationPending ? 'awaiting_confirmation' : 'idle');
  const stageBadge = LIFECYCLE_BADGE_MAP[currentStage] || LIFECYCLE_BADGE_MAP.idle;

  return (
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="voice-coordinator-title"
    >
      <div className="flex h-[calc(100dvh-2rem)] max-h-[900px] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
        {/* Cabeçalho */}
        <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 bg-zinc-50 px-6 py-3.5 dark:border-zinc-800 dark:bg-zinc-950/60">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
              <Bot className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="voice-coordinator-title"
                  className="text-base font-bold text-zinc-900 dark:text-white"
                >
                  Sala de Comando Inteligente — Diretor de Operações (ops_director)
                </h2>
                <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                  Memória Conversacional Ativa
                </span>
                <span
                  className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${stageBadge.className}`}
                >
                  {stageBadge.label}
                </span>
              </div>
              <p className="hidden md:block text-xs text-zinc-500 dark:text-zinc-400">
                Planeie missões B2B, Diagnósticos Digitais e pesquisas de mercado com continuidade conversacional, orçamento reconciliado com o Supabase e aprovação humana.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isSpeaking && (
              <button
                type="button"
                onClick={handleStopSpeaking}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300"
                title="Interromper imediatamente a fala do Coordenador"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>Parar Fala</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowVoiceSettings((v) => !v)}
              aria-expanded={showVoiceSettings}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              title="Mostrar ou esconder as definições de voz"
            >
              <Sliders className="h-4 w-4" />
              <span className="hidden sm:inline">{showVoiceSettings ? "Fechar ajustes" : "Ajustar voz"}</span>
            </button>
            <button
              type="button"
              onClick={() => updatePreferences({ enabled: !voicePrefs.enabled })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              title="Ativar ou silenciar resposta falada do Coordenador"
            >
              {voicePrefs.enabled ? (
                <Volume2 className="h-4 w-4 text-blue-600" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
              <span>{voicePrefs.enabled ? 'Voz Ativa' : 'Silenciado'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                handleStopSpeaking();
                onClose();
              }}
              className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-200/60 dark:text-zinc-400 dark:hover:bg-zinc-800"
              aria-label="Fechar sala do coordenador"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Barra de Configuração de Voz (Idioma pt-PT/pt-BR, Género, Qualidade Neural/Local e Velocidade) */}
        {showVoiceSettings && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50/90 px-6 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900/80">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 font-semibold text-zinc-600 dark:text-zinc-300">
              <Sliders className="h-3.5 w-3.5 text-blue-600" />
              Voz:
            </span>

            {/* Seletor Idioma pt-PT vs pt-BR */}
            <select
              aria-label="Selecionar idioma da voz"
              value={voicePrefs.locale}
              onChange={(e) =>
                updatePreferences({
                  locale: e.target.value as VoiceLocaleOption,
                  selected_voice_uri: null,
                })
              }
              className="rounded-lg border border-zinc-300 bg-white px-2 py-1 text-xs font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
            >
              <option value="pt-PT">Português (Portugal • pt-PT)</option>
              <option value="pt-BR">Português (Brasil • pt-BR)</option>
            </select>

            {/* Seletor Perfil Masculina vs Feminina */}
            <select
              aria-label="Selecionar perfil de voz masculina ou feminina"
              value={voicePrefs.preferred_gender}
              onChange={(e) =>
                updatePreferences({
                  preferred_gender: e.target.value as VoiceGenderOption,
                  selected_voice_uri: null,
                })
              }
              className="rounded-lg border border-zinc-300 bg-white px-2 py-1 text-xs font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
            >
              <option value="male">Perfil: Voz Masculina</option>
              <option value="female">Perfil: Voz Feminina</option>
            </select>

            {/* Seletor explícito de voz do navegador quando disponível */}
            {voicePoolForDropdown.length > 0 && (
              <select
                aria-label="Selecionar motor de voz específico"
                value={activeVoiceDescriptor?.voice_uri || ''}
                onChange={(e) =>
                  updatePreferences({
                    selected_voice_uri: e.target.value || null,
                  })
                }
                className="max-w-[230px] truncate rounded-lg border border-zinc-300 bg-white px-2 py-1 text-xs font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              >
                {voicePoolForDropdown.map((v) => (
                  <option key={v.voice_uri} value={v.voice_uri}>
                    {v.name} ({v.quality_tier === 'neural_natural' ? 'Neural' : v.quality_tier === 'enhanced' ? 'Cloud' : 'Local'})
                  </option>
                ))}
              </select>
            )}

            {/* Seletor Velocidade */}
            <select
              aria-label="Selecionar velocidade da fala"
              value={String(voicePrefs.rate)}
              onChange={(e) => updatePreferences({ rate: parseFloat(e.target.value) || 1.0 })}
              className="rounded-lg border border-zinc-300 bg-white px-2 py-1 text-xs font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
            >
              <option value="0.9">Velocidade: 0.90x (Pausada)</option>
              <option value="1">Velocidade: 1.00x (Natural)</option>
              <option value="1.08">Velocidade: 1.08x (Fluida)</option>
              <option value="1.15">Velocidade: 1.15x (Dinâmica)</option>
            </select>
          </div>

          {/* Indicador Honesto da Qualidade de Voz ativa */}
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-blue-600" />
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
              {activeVoiceDescriptor
                ? `${activeVoiceDescriptor.quality_label}`
                : 'Motor TTS Nativo do Navegador (Prosódia Normalizada)'}
            </span>
          </div>
        </div>
        )}

        {/* Painel de Continuidade Conversacional / Plano Pendente */}
        {pendingPlan && (
          <div
            className={`flex max-h-[38%] shrink-0 flex-wrap items-center justify-between gap-3 overflow-y-auto border-b px-6 py-2.5 text-xs ${
              isConfirmationPending
                ? 'border-amber-200 bg-amber-50/90 text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200'
                : 'border-zinc-200 bg-zinc-100/70 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300'
            }`}
          >
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2 font-bold">
                <span>Plano em Contexto: {pendingPlan.title}</span>
                <span className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[11px] text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                  Teto: {(pendingPlan.budget_cap_cents / 100).toFixed(2).replace('.', ',')}{' '}
                  {pendingPlan.currency}
                </span>
                {pendingPlan.locations.length > 0 && (
                  <span className="rounded bg-blue-100/80 px-1.5 py-0.5 text-[11px] font-semibold text-blue-900 dark:bg-blue-950 dark:text-blue-300">
                    Localidades: {pendingPlan.locations.join(', ')}
                  </span>
                )}
              </div>
              {pendingPlan.objective ? (
                <p className="text-[12px] leading-snug">
                  <span className="font-semibold">Objetivo:</span> {pendingPlan.objective}
                </p>
              ) : null}
              {pendingPlan.supported_stage_note ? (
                <p className="text-[11px] opacity-85">
                  <span className="font-semibold">O que acontece ao confirmar:</span> {pendingPlan.supported_stage_note}
                </p>
              ) : null}
              <p className="text-[11px] opacity-85">
                Especialistas ({pendingPlan.selected_agents.length}):{' '}
                {pendingPlan.selected_agents.join(', ')}
                {pendingPlan.missing_dependencies.length > 0 &&
                  ` • Nota: ${pendingPlan.missing_dependencies[0]}`}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {isConfirmationPending && (
                <>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => handleSend('Sim, pode iniciar')}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Confirmar Plano ("Sim")
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => handleSend('Não, cancela')}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                  >
                    <XCircle className="h-3.5 w-3.5 text-red-500" />
                    Cancelar
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  resetCoordinatorSession();
                  showToast('Contexto de planeamento da Sala de Comando reiniciado.', 'info');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 bg-white px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                title="Limpar plano em memória e iniciar novo contexto"
              >
                <RotateCcw className="h-3 w-3" />
                Limpar Contexto
              </button>
            </div>
          </div>
        )}

        {/* Atalhos Rápidos de Comando (escondidos enquanto há um plano em contexto, para dar espaço à conversa) */}
        {!pendingPlan && (
        <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 bg-zinc-100/60 px-6 py-2 dark:border-zinc-800 dark:bg-zinc-950/40">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Atalhos Operacionais:
          </span>
          <button
            type="button"
            disabled={sending}
            onClick={() =>
              handleSend(
                'Preciso identificar empresas nas cidades de Aveiro, Santa Maria da Feira e São João da Madeira que precisam de websites'
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Rocket className="h-3.5 w-3.5" />
            Prospeção B2B (Aveiro, Feira e S. João da Madeira)
          </button>
          <button
            type="button"
            disabled={sending}
            onClick={() =>
              handleSend('Qual é o estado atual dos 10 agentes e das aprovações pendentes?')
            }
            className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            Relatório da Equipa
          </button>
          <button
            type="button"
            disabled={sending}
            onClick={() =>
              handleSend('Qual é o saldo disponível nos envelopes de orçamento EUR, BRL e USD?')
            }
            className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            Consultar Orçamento Real (Supabase)
          </button>
        </div>
        )}

        {/* Histórico de Conversa com o Coordenador */}
        <div className="min-h-[160px] flex-1 space-y-4 overflow-y-auto p-6">
          {state.coordinator_messages.map((msg) => {
            const isAdmin = msg.sender === 'admin';
            const msgStageBadge = msg.lifecycle_stage
              ? LIFECYCLE_BADGE_MAP[msg.lifecycle_stage]
              : null;

            return (
              <div
                key={msg.message_id}
                className={`flex flex-col ${isAdmin ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl p-4 text-sm leading-relaxed ${
                    isAdmin
                      ? 'bg-blue-600 text-white'
                      : 'border border-zinc-200 bg-zinc-50 text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950/80 dark:text-zinc-100'
                  }`}
                >
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-3 text-[11px] font-semibold opacity-85">
                    <div className="flex items-center gap-2">
                      <span>{msg.speaker_label}</span>
                      {!isAdmin && msgStageBadge && (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${msgStageBadge.className}`}
                        >
                          {msgStageBadge.label}
                        </span>
                      )}
                    </div>
                    <span className="font-mono">
                      {new Date(msg.timestamp).toLocaleTimeString('pt-PT', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>

                  <p className="whitespace-pre-line">{msg.text}</p>

                  {msg.error_code && (
                    <div className="mt-2.5 flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50/80 px-2.5 py-1.5 text-xs font-semibold text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>Código Operacional: {msg.error_code}</span>
                    </div>
                  )}

                  {msg.created_mission_id && onNavigateSection && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-zinc-200/50 pt-2.5 dark:border-zinc-800">
                      <button
                        type="button"
                        onClick={() => {
                          handleStopSpeaking();
                          onNavigateSection('tasks_approvals');
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Abrir Missão {msg.created_mission_code || ''} em Tarefas e Aprovações
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          <div ref={chatEndRef} />
        </div>

        {/* Barra de Entrada por Voz / Texto */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="shrink-0 border-t border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950/60"
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleToggleMic}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-all ${
                isListening
                  ? 'animate-pulse border-red-500 bg-red-600 text-white shadow-lg'
                  : 'border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200'
              }`}
              title={
                isListening
                  ? 'Parar gravação de voz'
                  : `Falar com o Coordenador por microfone (${voicePrefs.locale})`
              }
            >
              {isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
            </button>

            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                isListening
                  ? `A ouvir a sua voz (${voicePrefs.locale})... fale agora`
                  : isConfirmationPending
                    ? 'Responda "sim" para confirmar o plano, peça alterações ou diga "não, cancela"...'
                    : 'Descreva um objetivo comercial, cidades B2B ou faça uma pergunta ao Diretor de Operações...'
              }
              className="h-11 flex-1 rounded-xl border border-zinc-300 bg-white px-4 text-sm text-zinc-900 focus:border-blue-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
            />

            <button
              type="submit"
              disabled={sending || !inputText.trim()}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-blue-600 px-5 text-xs font-bold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span>{sending ? 'A processar...' : 'Enviar'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};


