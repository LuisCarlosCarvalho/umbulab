/**
 * Motor de Síntese de Voz (TTS) Profissional & Controlador de Prosódia — Sala de Comando UmbuLab
 *
 * Funcionalidades:
 * 1. Classificação honesta de vozes disponíveis no navegador:
 *    - Distingue Vozes Neurais / Online Naturais (ex.: Microsoft Raquel/Duarte/Francisca/Antonio Online Natural,
 *      Google Cloud/Chrome WaveNet, Apple Enhanced/Premium) de Vozes Locais SAPI5 Padrão (Não-Neurais).
 * 2. Seleção entre Português Europeu (pt-PT) e Português do Brasil (pt-BR).
 * 3. Seleção entre perfil de voz Masculina ou Feminina (ou voz específica disponível).
 * 4. Normalização fonética e prosódica (prepareTextForNaturalSpeech):
 *    - Converte identificadores snake_case, valores monetários (€0,10, €5,00, µUSD), siglas e bullets
 *      em frases naturais com pausas e entoação adequadas.
 * 5. Controlo estrito de sessão de fala (utteranceToken):
 *    - Impede sobreposição ou leitura duplicada.
 *    - Suporta interrupção imediata (stopSpeaking) e mudança de voz/velocidade em tempo real.
 */

export type VoiceLocaleOption = 'pt-PT' | 'pt-BR';
export type VoiceGenderOption = 'female' | 'male';

export interface VoiceOptionDescriptor {
  voice_uri: string;
  name: string;
  lang: string;
  normalized_locale: VoiceLocaleOption;
  inferred_gender: VoiceGenderOption;
  quality_tier: 'neural_natural' | 'enhanced' | 'standard_local';
  quality_label: string;
  is_local_service: boolean;
}

export interface CoordinatorVoicePreferences {
  enabled: boolean;
  locale: VoiceLocaleOption;
  preferred_gender: VoiceGenderOption;
  selected_voice_uri: string | null;
  rate: number; // 0.85 a 1.25
  pitch: number; // 0.90 a 1.10
}

export const DEFAULT_VOICE_PREFERENCES: CoordinatorVoicePreferences = {
  enabled: true,
  locale: 'pt-PT',
  preferred_gender: 'male',
  selected_voice_uri: null,
  rate: 1.0,
  pitch: 1.0,
};

const VOICE_PREFS_STORAGE_KEY = 'umbulab_coordinator_voice_prefs_v1';

const MALE_VOICE_NAME_PATTERNS = [
  /\bduarte\b/i,
  /\bantonio\b/i,
  /\bantónio\b/i,
  /\bdaniel\b/i,
  /\bjoaquim\b/i,
  /\bfelipe\b/i,
  /\bcristiano\b/i,
  /\bricardo\b/i,
  /\btiago\b/i,
  /\bmale\b/i,
  /\bmasculin[oa]\b/i,
];

const FEMALE_VOICE_NAME_PATTERNS = [
  /\braquel\b/i,
  /\bfrancisca\b/i,
  /\bthalita\b/i,
  /\bhelia\b/i,
  /\bhélia\b/i,
  /\bmaria\b/i,
  /\bjoana\b/i,
  /\bluciana\b/i,
  /\bines\b/i,
  /\binês\b/i,
  /\bcatarina\b/i,
  /\bfernanda\b/i,
  /\bvitória\b/i,
  /\bvitoria\b/i,
  /\bfemale\b/i,
  /\bfeminin[oa]\b/i,
];

export function inferVoiceGender(voiceName: string): VoiceGenderOption {
  for (const pat of MALE_VOICE_NAME_PATTERNS) {
    if (pat.test(voiceName)) return 'male';
  }
  for (const pat of FEMALE_VOICE_NAME_PATTERNS) {
    if (pat.test(voiceName)) return 'female';
  }
  return 'female';
}

export function classifyVoiceQuality(
  voiceName: string,
  localService: boolean
): {
  quality_tier: VoiceOptionDescriptor['quality_tier'];
  quality_label: string;
} {
  const lower = voiceName.toLowerCase();
  if (
    lower.includes('natural') ||
    lower.includes('neural') ||
    lower.includes('wavenet') ||
    (lower.includes('online') && lower.includes('microsoft'))
  ) {
    return {
      quality_tier: 'neural_natural',
      quality_label: 'Neural / Online Natural (Alta Qualidade)',
    };
  }
  if (
    lower.includes('premium') ||
    lower.includes('enhanced') ||
    lower.includes('google português') ||
    lower.includes('google portugues') ||
    !localService
  ) {
    return {
      quality_tier: 'enhanced',
      quality_label: 'Voz Cloud / Aprimorada',
    };
  }
  return {
    quality_tier: 'standard_local',
    quality_label: 'Voz Local do Sistema (Padrão Não-Neural)',
  };
}

export interface RawBrowserVoiceLike {
  voiceURI: string;
  name: string;
  lang: string;
  localService?: boolean;
}

export function catalogPortugueseVoices(
  rawVoices: RawBrowserVoiceLike[]
): VoiceOptionDescriptor[] {
  const ptVoices = rawVoices.filter((v) =>
    /^pt([-_][a-zA-Z]{2})?$/i.test(String(v.lang || '').trim())
  );

  const descriptors: VoiceOptionDescriptor[] = ptVoices.map((v) => {
    const cleanLang = String(v.lang || 'pt-PT').replace('_', '-');
    const isBr = /pt-br/i.test(cleanLang) || /brazil|brasil/i.test(v.name);
    const normalizedLocale: VoiceLocaleOption = isBr ? 'pt-BR' : 'pt-PT';
    const gender = inferVoiceGender(v.name);
    const quality = classifyVoiceQuality(v.name, Boolean(v.localService));

    return {
      voice_uri: v.voiceURI || v.name,
      name: v.name,
      lang: cleanLang,
      normalized_locale: normalizedLocale,
      inferred_gender: gender,
      quality_tier: quality.quality_tier,
      quality_label: quality.quality_label,
      is_local_service: Boolean(v.localService),
    };
  });

  const tierScore = (tier: VoiceOptionDescriptor['quality_tier']): number => {
    if (tier === 'neural_natural') return 3;
    if (tier === 'enhanced') return 2;
    return 1;
  };

  return descriptors.sort((a, b) => tierScore(b.quality_tier) - tierScore(a.quality_tier));
}

export function selectBestVoiceForPreferences(
  catalog: VoiceOptionDescriptor[],
  prefs: Pick<CoordinatorVoicePreferences, 'locale' | 'preferred_gender' | 'selected_voice_uri'>
): VoiceOptionDescriptor | null {
  if (catalog.length === 0) return null;

  if (prefs.selected_voice_uri) {
    const exact = catalog.find((v) => v.voice_uri === prefs.selected_voice_uri);
    if (exact) return exact;
  }

  // 1. Filtrar pelo idioma escolhido (pt-PT ou pt-BR)
  const sameLocale = catalog.filter((v) => v.normalized_locale === prefs.locale);
  const pool = sameLocale.length > 0 ? sameLocale : catalog;

  // 2. Priorizar voz Neural/Natural (ex.: Microsoft Online Natural no Edge) do género pedido,
  //    e só depois vozes cloud/aprimoradas (ex.: Google no Chrome), que soam menos humanas.
  const naturalWithGender = pool.find((v) => v.quality_tier === 'neural_natural' && v.inferred_gender === prefs.preferred_gender);
  if (naturalWithGender) return naturalWithGender;
  const anyNatural = pool.find((v) => v.quality_tier === 'neural_natural');
  if (anyNatural) return anyNatural;
  const neuralWithGender = pool.find((v) => v.quality_tier === 'enhanced' && v.inferred_gender === prefs.preferred_gender);
  if (neuralWithGender) return neuralWithGender;

  // 3. Priorizar qualquer voz Neural/Natural no idioma pedido (melhor qualidade que voz local robótica)
  const anyNeuralInLocale = pool.find(
    (v) => v.quality_tier === 'neural_natural' || v.quality_tier === 'enhanced'
  );
  if (anyNeuralInLocale) return anyNeuralInLocale;

  // 4. Voz local do género pedido
  const localWithGender = pool.find((v) => v.inferred_gender === prefs.preferred_gender);
  if (localWithGender) return localWithGender;

  return pool[0];
}

/**
 * Aviso quando só há voz robótica do sistema: o Microsoft Edge oferece gratuitamente vozes
 * neurais naturais (pt-BR Francisca/Antonio/Thalita, pt-PT Raquel/Duarte) através da mesma API do browser.
 */
export function naturalVoiceHint(voice: { quality_tier: string } | null | undefined): string | null {
  if (voice && voice.quality_tier === 'neural_natural') return null;
  return 'Esta voz é a do sistema e soa artificial. Para uma voz natural gratuita, abra o painel no Microsoft Edge (vozes neurais Francisca/Antonio em pt-BR e Raquel/Duarte em pt-PT).';
}

/**
 * Transforma texto técnico da Sala de Comando num guião falado natural, fluido e com pausas adequadas.
 */
export function prepareTextForNaturalSpeech(
  rawText: string,
  locale: VoiceLocaleOption = 'pt-PT'
): string {
  if (!rawText) return '';

  let text = String(rawText)
    // Remover blocos de código e formatação markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    // Substituir identificadores snake_case de agentes por nomes humanos
    .replace(/\bops_director\b/gi, 'Diretor de Operações')
    .replace(/\bcommercial_analyst\b/gi, 'Estrategista Comercial')
    .replace(/\bmarket_intel\b/gi, 'Inteligência de Mercado')
    .replace(/\bb2b_prospector\b/gi, 'Especialista de Prospeção B2B')
    .replace(/\bmarketing_seo\b/gi, 'Especialista de Conteúdo e S E O')
    .replace(/\bcreative_director\b/gi, 'Diretor Criativo')
    .replace(/\btraffic_manager\b/gi, 'Gestor de Tráfego')
    .replace(/\baffiliate_ecom\b/gi, 'Especialista de Afiliados e E-commerce')
    .replace(/\bfinance_analyst\b/gi, 'Controller Financeiro')
    .replace(/\bquality_auditor\b/gi, 'Auditor de Qualidade')
    // Substituir termos técnicos de base de dados
    .replace(/\bfin_budgets\b/gi, 'tabela de orçamentos')
    .replace(/\bai_missions\b/gi, 'registo de missões')
    .replace(/\bglobal\s*\/\s*agency_total\b/gi, 'global da agência')
    // Normalizar moedas e valores frequentes para leitura fluida
    .replace(/€\s*0[.,]10\b/g, locale === 'pt-BR' ? '10 centavos de euro' : '10 cêntimos de euro')
    .replace(/0[.,]10\s*EUR\b/gi, locale === 'pt-BR' ? '10 centavos de euro' : '10 cêntimos de euro')
    .replace(/€\s*5[.,]00\b/g, '5 euros')
    .replace(/5[.,]00\s*EUR\b/gi, '5 euros')
    .replace(/€\s*4[.,]90\b/g, locale === 'pt-BR' ? '4 euros e 90 centavos' : '4 euros e 90 cêntimos')
    .replace(/4[.,]90\s*EUR\b/gi, locale === 'pt-BR' ? '4 euros e 90 centavos' : '4 euros e 90 cêntimos')
    .replace(/€\s*0[.,]00\b/g, 'zero euros')
    .replace(/0[.,]00\s*EUR\b/gi, 'zero euros')
    .replace(/€\s*(\d+)[.,](\d{2})\b/g, (_, euros, cents) =>
      cents === '00'
        ? `${euros} euros`
        : `${euros} euros e ${Number(cents)} ${locale === 'pt-BR' ? 'centavos' : 'cêntimos'}`
    )
    .replace(/(\d+)\s*µUSD\b/gi, '$1 micro-dólares')
    // Transformar marcadores de lista e separadores em pausas de pontuação natural
    .replace(/^\s*[-•*]\s+/gm, '. ')
    .replace(/\s*\|\s*/g, '. ')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\n+/g, '. ')
    .replace(/\.{2,}/g, '.')
    .replace(/\s*\.\s*\.\s*/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();

  if (text.startsWith('.')) {
    text = text.slice(1).trim();
  }
  return text;
}

export function loadVoicePreferences(): CoordinatorVoicePreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_VOICE_PREFERENCES };
  try {
    const raw = window.localStorage.getItem(VOICE_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_VOICE_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<CoordinatorVoicePreferences>;
    return {
      enabled: parsed.enabled !== undefined ? Boolean(parsed.enabled) : true,
      locale: parsed.locale === 'pt-BR' ? 'pt-BR' : 'pt-PT',
      preferred_gender: parsed.preferred_gender === 'female' ? 'female' : 'male',
      selected_voice_uri: parsed.selected_voice_uri || null,
      rate:
        typeof parsed.rate === 'number' && parsed.rate >= 0.75 && parsed.rate <= 1.35
          ? parsed.rate
          : 1.0,
      pitch:
        typeof parsed.pitch === 'number' && parsed.pitch >= 0.8 && parsed.pitch <= 1.2
          ? parsed.pitch
          : 1.0,
    };
  } catch {
    return { ...DEFAULT_VOICE_PREFERENCES };
  }
}

export function saveVoicePreferences(prefs: CoordinatorVoicePreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VOICE_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export interface SpeechSynthAdapter {
  getVoices: () => RawBrowserVoiceLike[];
  cancel: () => void;
  speak: (utterance: {
    text: string;
    lang: string;
    rate: number;
    pitch: number;
    voiceURI: string | null;
    onend?: () => void;
    onerror?: () => void;
  }) => void;
}

export class CoordinatorSpeechController {
  private activeSessionToken = 0;
  private isCurrentlySpeaking = false;
  private lastSpokenMessageId: string | null = null;
  private adapter: SpeechSynthAdapter | null;
  private onStateChange?: (speaking: boolean) => void;

  constructor(adapter?: SpeechSynthAdapter | null, onStateChange?: (speaking: boolean) => void) {
    this.adapter = adapter ?? this.createDefaultBrowserAdapter();
    this.onStateChange = onStateChange;
  }

  private createDefaultBrowserAdapter(): SpeechSynthAdapter | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    return {
      getVoices: () => window.speechSynthesis.getVoices(),
      cancel: () => window.speechSynthesis.cancel(),
      speak: (u) => {
        const utterance = new SpeechSynthesisUtterance(u.text);
        utterance.lang = u.lang;
        utterance.rate = u.rate;
        utterance.pitch = u.pitch;
        if (u.voiceURI) {
          const matched = window.speechSynthesis
            .getVoices()
            .find((v) => v.voiceURI === u.voiceURI || v.name === u.voiceURI);
          if (matched) {
            utterance.voice = matched;
          }
        }
        utterance.onend = () => u.onend?.();
        utterance.onerror = () => u.onerror?.();
        window.speechSynthesis.speak(utterance);
      },
    };
  }

  public getAvailablePortugueseVoices(): VoiceOptionDescriptor[] {
    if (!this.adapter) return [];
    return catalogPortugueseVoices(this.adapter.getVoices());
  }

  public isSpeaking(): boolean {
    return this.isCurrentlySpeaking;
  }

  public getActiveSessionToken(): number {
    return this.activeSessionToken;
  }

  public stopSpeaking(): void {
    this.activeSessionToken += 1;
    this.isCurrentlySpeaking = false;
    try {
      this.adapter?.cancel();
    } catch {
      // ignore
    }
    this.onStateChange?.(false);
  }

  public speak(
    rawText: string,
    prefs: CoordinatorVoicePreferences,
    messageId?: string
  ): {
    spoken: boolean;
    normalizedText: string;
    selectedVoice: VoiceOptionDescriptor | null;
    reason?: string;
  } {
    if (!prefs.enabled) {
      this.stopSpeaking();
      return { spoken: false, normalizedText: '', selectedVoice: null, reason: 'VOICE_DISABLED' };
    }

    if (!this.adapter) {
      return { spoken: false, normalizedText: '', selectedVoice: null, reason: 'TTS_UNAVAILABLE' };
    }

    // Impedir leitura duplicada da mesma mensagem
    if (messageId && this.lastSpokenMessageId === messageId && this.isCurrentlySpeaking) {
      return {
        spoken: false,
        normalizedText: '',
        selectedVoice: null,
        reason: 'DUPLICATE_MESSAGE_SKIPPED',
      };
    }

    // Interromper imediatamente qualquer fala anterior antes de iniciar a nova
    this.stopSpeaking();
    const currentToken = this.activeSessionToken;

    const normalizedText = prepareTextForNaturalSpeech(rawText, prefs.locale);
    if (!normalizedText) {
      return { spoken: false, normalizedText: '', selectedVoice: null, reason: 'EMPTY_TEXT' };
    }

    const catalog = this.getAvailablePortugueseVoices();
    const selectedVoice = selectBestVoiceForPreferences(catalog, prefs);

    this.isCurrentlySpeaking = true;
    if (messageId) {
      this.lastSpokenMessageId = messageId;
    }
    this.onStateChange?.(true);

    this.adapter.speak({
      text: normalizedText,
      lang: selectedVoice?.lang || prefs.locale,
      rate: prefs.rate,
      pitch: prefs.pitch,
      voiceURI: selectedVoice?.voice_uri || null,
      onend: () => {
        if (this.activeSessionToken === currentToken) {
          this.isCurrentlySpeaking = false;
          this.onStateChange?.(false);
        }
      },
      onerror: () => {
        if (this.activeSessionToken === currentToken) {
          this.isCurrentlySpeaking = false;
          this.onStateChange?.(false);
        }
      },
    });

    return {
      spoken: true,
      normalizedText,
      selectedVoice,
    };
  }
}
