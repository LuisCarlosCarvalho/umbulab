/**
 * Arte para os posts aprovados (pré-visualização antes de publicar).
 *
 * 1. creative_director (Gemini) escreve o prompt visual em inglês a partir do post aprovado e da estratégia.
 * 2. Cloudflare Workers AI (flux-1-schnell, plano gratuito) gera a imagem JPEG.
 * 3. A imagem fica no Supabase Storage (bucket público growth-os-media) para o admin ver
 *    e, se a usar, para o Instagram a ir buscar pelo link https.
 * Nada é publicado aqui: a arte só é usada quando o admin carrega em "Publicar" e confirma.
 */

export const MEDIA_BUCKET = 'growth-os-media';
export const IMAGE_MODEL = '@cf/black-forest-labs/flux-1-schnell';

export interface CloudflareCreds {
  account_id: string;
  token: string;
}

/**
 * Credencial guardada no cofre (Integrações → Cloudflare) no formato "ACCOUNT_ID:TOKEN".
 * Sem cofre, usa CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN do servidor.
 */
export function parseCloudflareSecret(raw: string | null | undefined): CloudflareCreds | null {
  const s = String(raw || '').trim();
  const i = s.indexOf(':');
  if (i > 0) {
    const account_id = s.slice(0, i).trim();
    const token = s.slice(i + 1).trim();
    if (/^[a-f0-9]{32}$/i.test(account_id) && token.length >= 20) return { account_id, token };
  }
  return null;
}

export function envCloudflareCreds(): CloudflareCreds | null {
  const account_id = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  return account_id && token ? { account_id, token } : null;
}

/** Teste de ligação leve (lista 1 modelo; não gera imagem nem gasta quota). */
export async function testCloudflareCreds(creds: CloudflareCreds): Promise<{ ok: boolean; status: number; message: string }> {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(creds.account_id)}/ai/models/search?per_page=1`, {
    headers: { Authorization: `Bearer ${creds.token}` },
  });
  const j = (await r.json().catch(() => null)) as { success?: boolean; errors?: Array<{ message?: string }> } | null;
  if (r.ok && j?.success) return { ok: true, status: r.status, message: 'Ligação à Cloudflare Workers AI confirmada (token com permissão Workers AI).' };
  return { ok: false, status: r.status, message: `Cloudflare recusou: ${j?.errors?.[0]?.message || `HTTP ${r.status}`}. Confirme o Account ID e a permissão "Workers AI: Editar" do token.` };
}

export interface ArtPieceInput {
  project_name: string;
  market: 'PT' | 'BR';
  strategy: Record<string, unknown>;
  piece: { title: string; body: string; details: Record<string, unknown> };
  feedback?: string;
  brand?: BrandKit | null;
}

/** Identidade visual do projeto (metadata.brand). A logo é aplicada por cima da arte, nunca desenhada pela IA. */
export interface BrandKit {
  logo_url?: string | null;
  logo_path?: string | null;
  colors?: string[];
  style?: string;
  logo_position?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  logo_scale?: number;
  updated_at?: string;
}

export function sanitizeBrand(input: Record<string, unknown>, previous: BrandKit | null | undefined): BrandKit {
  const colors = Array.isArray(input.colors)
    ? (input.colors as unknown[]).map((c) => String(c).trim()).filter((c) => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 4)
    : previous?.colors || [];
  const pos = String(input.logo_position || previous?.logo_position || 'bottom-right');
  const scaleRaw = Number(input.logo_scale ?? previous?.logo_scale ?? 0.18);
  return {
    logo_url: previous?.logo_url || null,
    logo_path: previous?.logo_path || null,
    colors,
    style: typeof input.style === 'string' ? input.style.trim().slice(0, 300) : previous?.style || '',
    logo_position: (['top-left', 'top-right', 'bottom-left', 'bottom-right'].includes(pos) ? pos : 'bottom-right') as BrandKit['logo_position'],
    logo_scale: Number.isFinite(scaleRaw) ? Math.min(0.35, Math.max(0.08, scaleRaw)) : 0.18,
  };
}

/** Valida uma imagem enviada em base64 pelos bytes (não pela extensão). Só JPEG/PNG; SVG recusado. */
export function decodeImagePayload(dataUrlOrBase64: string, maxBytes: number): { buf: Buffer; mime: 'image/jpeg' | 'image/png'; ext: 'jpg' | 'png' } {
  const b64 = String(dataUrlOrBase64 || '').replace(/^data:[^;]+;base64,/, '');
  const buf = Buffer.from(b64, 'base64');
  if (buf.length < 200) throw Object.assign(new Error('Imagem vazia ou inválida.'), { status: 400 });
  if (buf.length > maxBytes) throw Object.assign(new Error(`Imagem demasiado grande (máx. ${Math.round(maxBytes / 1024 / 1024)} MB).`), { status: 413 });
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { buf, mime: 'image/jpeg', ext: 'jpg' };
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return { buf, mime: 'image/png', ext: 'png' };
  throw Object.assign(new Error('Formato não suportado: envie JPEG ou PNG.'), { status: 415 });
}

export function artPromptSpec(c: ArtPieceInput) {
  const d = c.piece.details || {};
  return {
    agent_key: 'creative_director' as const,
    skill_key: 'post_art_prompt',
    title: 'Direção de arte do post',
    max_tokens: 3000,
    timeout_ms: 25000,
    system_prompt:
      'És o Diretor Criativo de uma agência digital. Defines a imagem de um post de Instagram/Facebook para um gerador de imagens. ' +
      'A imagem NÃO pode ter texto, letras, números, logótipos nem marcas (o texto vai na legenda). ' +
      'O gerador escreve letras ilegíveis em tudo o que tenha texto: evita ecrãs ligados, telemóveis com apps, sites, cartazes, menus, livros, embalagens e placas. ' +
      'Prefere cenas com pessoas, mãos, ambientes, produtos sem rótulo ou objetos simbólicos; se precisar de um ecrã, que esteja desligado ou desfocado. ' +
      'Nada de pessoas famosas, produtos de marcas reais ou promessas visuais enganosas. Estilo fotográfico realista e profissional, salvo se o post pedir outra coisa. ' +
      'Responde APENAS com um objeto JSON válido.',
    user_prompt:
      `PROJETO: ${c.project_name} (mercado ${c.market === 'BR' ? 'Brasil' : 'Portugal'})\n` +
      `ESTRATÉGIA APROVADA (resumo): ${JSON.stringify(c.strategy).slice(0, 1500)}\n\n` +
      `POST APROVADO:\nTítulo: ${c.piece.title}\nGancho: ${typeof d.gancho === 'string' ? d.gancho : ''}\nFormato: ${typeof d.formato === 'string' ? d.formato : 'imagem'}\nTexto: ${c.piece.body.slice(0, 900)}\n` +
      (c.brand && ((c.brand.colors || []).length || c.brand.style)
        ? `\nIDENTIDADE VISUAL DA EMPRESA (respeita sempre): cores ${(c.brand.colors || []).join(', ') || 'livres'}; estilo: ${c.brand.style || 'profissional'}. Usa estas cores no ambiente, na luz, na roupa ou nos objetos.${c.brand.logo_url ? ` Deixa o canto ${c.brand.logo_position || 'bottom-right'} da imagem limpo e calmo: a logo real será colocada aí depois.` : ''}\n`
        : '') +
      (c.feedback ? `\nPEDIDO DO ADMIN PARA ESTA NOVA VERSÃO: ${c.feedback.slice(0, 300)}\n` : '') +
      '\nTAREFA: devolve JSON:\n{"prompt_en":"descrição visual em inglês, 40 a 90 palavras: cena, sujeito, luz, enquadramento, cores; termina com: no text, no letters, no logos","descricao_pt":"uma frase a explicar ao admin o que a imagem mostra"}',
  };
}

export const CAROUSEL_SLIDES = 4;
export const CAROUSEL_MAX_SLIDES = 10;

/** Post em carrossel? Vê o formato nos detalhes e, nos lotes antigos, no título ("Semana 1 — segunda · carrossel"). */
export function isCarouselPiece(piece: { title?: string; details?: Record<string, unknown> }): boolean {
  const f = typeof piece.details?.formato === 'string' ? piece.details.formato : '';
  return /carross?el|carousel/i.test(f || piece.title || '');
}

/** Igual à direção de arte do post, mas pede uma série de imagens que se leem em sequência. */
export function carouselArtPromptSpec(c: ArtPieceInput, slidesWanted?: number) {
  const base = artPromptSpec(c);
  const plan = (Array.isArray(c.piece.details?.slides) ? (c.piece.details.slides as Array<{ titulo?: string; texto?: string }>) : []).slice(0, CAROUSEL_MAX_SLIDES);
  const slides = slidesWanted || (plan.length >= 2 ? Math.min(plan.length, 6) : CAROUSEL_SLIDES);
  const planText = plan.length >= 2 ? `\nPLANO DOS SLIDES (uma imagem por slide, pela mesma ordem; o texto entra depois por cima ou na legenda, a imagem não tem letras):\n${plan.map((p, i) => `${i + 1}. ${String(p.titulo || '')} ${String(p.texto || '')}`.trim()).join('\n')}\n` : '';
  return {
    ...base,
    skill_key: 'carousel_art_prompt',
    title: 'Direção de arte do carrossel',
    max_tokens: 4000,
    timeout_ms: 30000,
    user_prompt:
      base.user_prompt.replace(/\nTAREFA:[\s\S]*$/, '') +
      planText +
      `\nESTE POST É UM CARROSSEL: cria ${slides} imagens que se leem em sequência. O slide 1 prende a atenção, os do meio desenvolvem a ideia e o último convida à ação. Todas com o mesmo estilo, a mesma luz e as mesmas cores, para parecerem da mesma série, mas cada uma com uma cena diferente.\n` +
      `\nTAREFA: devolve JSON:\n{"slides":[{"prompt_en":"descrição visual em inglês, 40 a 90 palavras: cena, sujeito, luz, enquadramento, cores; termina com: no text, no letters, no logos","descricao_pt":"uma frase a explicar ao admin o que este slide mostra"}]}\nDevolve exatamente ${slides} slides.`,
  };
}

/** Slides utilizáveis devolvidos pela IA (máx. 10). */
export function parseCarouselSlides(parsed: Record<string, unknown>): Array<{ prompt_en: string; descricao_pt: string }> {
  const raw = Array.isArray(parsed.slides) ? parsed.slides : [];
  return raw
    .map((s) => (s && typeof s === 'object' ? (s as Record<string, unknown>) : {}))
    .map((s) => ({ prompt_en: typeof s.prompt_en === 'string' ? s.prompt_en.trim() : '', descricao_pt: typeof s.descricao_pt === 'string' ? s.descricao_pt.trim() : '' }))
    .filter((s) => s.prompt_en.length >= 20)
    .slice(0, CAROUSEL_MAX_SLIDES);
}

/** Garante a regra "sem texto" mesmo que o modelo se esqueça. */
export function finalImagePrompt(promptEn: string): string {
  const base = promptEn.replace(/\s+/g, ' ').trim().slice(0, 1200);
  const guard = 'No text, no letters, no words, no logos, no watermark, no signage, no readable screens.';
  return /no readable screens/i.test(base) ? base : `${base.replace(/\.?\s*$/, '')}. ${guard}`;
}

/** Gera a imagem na Cloudflare. Devolve o JPEG em bytes. */
export async function generateCloudflareImage(creds: CloudflareCreds, prompt: string, timeoutMs = 45000): Promise<Buffer> {
  const account = creds.account_id;
  const token = creds.token;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/ai/run/${IMAGE_MODEL}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, steps: 6 }),
      signal: ctrl.signal,
    });
    const json = (await r.json().catch(() => null)) as { success?: boolean; result?: { image?: string }; errors?: Array<{ message?: string }> } | null;
    if (!r.ok || !json?.result?.image) {
      const msg = json?.errors?.[0]?.message || `HTTP ${r.status}`;
      throw Object.assign(new Error(`Gerador de imagens falhou: ${msg}`), { status: r.status === 429 ? 429 : 502 });
    }
    const buf = Buffer.from(json.result.image, 'base64');
    if (buf.length < 1000) throw Object.assign(new Error('Gerador de imagens devolveu uma imagem vazia.'), { status: 502 });
    return buf;
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw Object.assign(new Error('Gerador de imagens demorou demasiado. Tente de novo.'), { status: 504 });
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
