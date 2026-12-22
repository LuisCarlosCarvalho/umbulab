/**
 * Ferramentas de imagem no navegador (sem bibliotecas nativas no servidor):
 * - converter a imagem do admin para JPEG (o Instagram só aceita JPEG) e reduzir o tamanho;
 * - preparar a logo;
 * - aplicar a logo da empresa por cima da arte (canto e tamanho definidos na identidade visual).
 */

export type LogoPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

function loadImage(src: string, crossOrigin = true): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não foi possível abrir a imagem.'));
    img.src = src;
  });
}

async function fileToImage(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    return await loadImage(url, false);
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}

function canvasFor(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('O navegador não permitiu processar a imagem.');
  return { c, ctx };
}

/** Imagem do admin → JPEG até `maxSide` px (fundo branco para PNG transparente). */
export async function fileToJpegDataUrl(file: File, maxSide = 1440): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Envie uma imagem JPEG, PNG ou WEBP.');
  if (file.size > 15 * 1024 * 1024) throw new Error('Imagem demasiado grande (máx. 15 MB).');
  const img = await fileToImage(file);
  const ratio = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * ratio);
  const h = Math.round(img.naturalHeight * ratio);
  const { c, ctx } = canvasFor(w, h);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return c.toDataURL('image/jpeg', 0.9);
}

/** Logo → PNG até 800 px (mantém a transparência). */
export async function logoFileToPngDataUrl(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Envie a logo em PNG (de preferência com fundo transparente) ou JPEG.');
  if (file.size > 10 * 1024 * 1024) throw new Error('Logo demasiado grande (máx. 10 MB).');
  const img = await fileToImage(file);
  const ratio = Math.min(1, 800 / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * ratio);
  const h = Math.round(img.naturalHeight * ratio);
  const { c, ctx } = canvasFor(w, h);
  ctx.drawImage(img, 0, 0, w, h);
  return c.toDataURL('image/png');
}

/** Aplica a logo sobre a arte e devolve um JPEG pronto a publicar. */
export async function composeWithLogo(imageUrl: string, logoUrl: string, position: LogoPosition = 'bottom-right', scale = 0.18): Promise<string> {
  const [img, logo] = await Promise.all([loadImage(imageUrl), loadImage(logoUrl)]);
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const { c, ctx } = canvasFor(W, H);
  ctx.drawImage(img, 0, 0, W, H);
  const lw = Math.round(W * scale);
  const lh = Math.round((logo.naturalHeight / logo.naturalWidth) * lw);
  const m = Math.round(W * 0.04);
  const x = position.endsWith('left') ? m : W - lw - m;
  const y = position.startsWith('top') ? m : H - lh - m;
  ctx.drawImage(logo, x, y, lw, lh);
  return c.toDataURL('image/jpeg', 0.92);
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width <= maxWidth || !line) line = next;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const cut = lines.slice(0, maxLines);
    cut[maxLines - 1] = cut[maxLines - 1].replace(/[\s,.;:!?-]*$/, '') + '…';
    return cut;
  }
  return lines;
}

export interface SlideText {
  title: string;
  text?: string;
  /** Posição no carrossel (1, 2…) e total, para o indicador "1/5". */
  index?: number;
  total?: number;
  /** Cor de destaque da marca (hex). */
  accent?: string;
  /** Logo a pôr no canto superior esquerdo, sobre uma pastilha que garante contraste. */
  logoUrl?: string;
  /** Pastilha clara (logo de texto escuro) ou escura (logo de texto branco). */
  logoBackdrop?: 'light' | 'dark';
}

/**
 * Escreve o título (e o texto curto) do slide sobre a arte: faixa escura em degradê em baixo,
 * título em negrito branco, barra de destaque na cor da marca e indicador "1/5" no canto.
 * Tudo no navegador; devolve um JPEG pronto a publicar.
 */
export async function composeWithText(imageUrl: string, slide: SlideText): Promise<string> {
  const img = await loadImage(imageUrl);
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const { c, ctx } = canvasFor(W, H);
  ctx.drawImage(img, 0, 0, W, H);
  if (document.fonts?.load) await document.fonts.load(`800 ${Math.round(W * 0.06)}px Poppins`).catch(() => undefined);
  const font = "Poppins, 'Plus Jakarta Sans', system-ui, sans-serif";
  const pad = Math.round(W * 0.07);
  const maxW = W - pad * 2;
  const titleSize = Math.round(W * 0.066);
  const textSize = Math.round(W * 0.036);
  ctx.font = `800 ${titleSize}px ${font}`;
  const titleLines = slide.title.trim() ? wrapLines(ctx, slide.title, maxW, 3) : [];
  ctx.font = `500 ${textSize}px ${font}`;
  const textLines = titleLines.length && slide.text ? wrapLines(ctx, slide.text, maxW, 3) : [];
  const titleH = titleLines.length * titleSize * 1.15;
  const textH = textLines.length ? textLines.length * textSize * 1.35 + textSize * 0.6 : 0;
  const block = titleH + textH + pad * 0.35;
  const top = H - pad - block;
  if (titleLines.length) {
    const g = ctx.createLinearGradient(0, Math.max(0, top - H * 0.22), 0, H);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.35, 'rgba(0,0,0,0.55)');
    g.addColorStop(1, 'rgba(0,0,0,0.88)');
    ctx.fillStyle = g;
    ctx.fillRect(0, Math.max(0, top - H * 0.22), W, H);
    const accent = /^#[0-9a-f]{6}$/i.test(slide.accent || '') ? (slide.accent as string) : '#22c55e';
    ctx.fillStyle = accent;
    ctx.fillRect(pad, top - Math.round(W * 0.012), Math.round(W * 0.12), Math.max(4, Math.round(W * 0.008)));
    ctx.textBaseline = 'top';
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = Math.round(W * 0.01);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${titleSize}px ${font}`;
    let y = top + pad * 0.25;
    for (const l of titleLines) {
      ctx.fillText(l, pad, y);
      y += titleSize * 1.15;
    }
    if (textLines.length) {
      y += textSize * 0.6;
      ctx.font = `500 ${textSize}px ${font}`;
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      for (const l of textLines) {
        ctx.fillText(l, pad, y);
        y += textSize * 1.35;
      }
    }
  }
  if (slide.logoUrl) {
    const logo = await loadImage(slide.logoUrl).catch(() => null);
    if (logo) {
      ctx.shadowBlur = 0;
      const lw = Math.round(W * 0.26);
      const lh = Math.round((logo.naturalHeight / logo.naturalWidth) * lw);
      const px = Math.round(W * 0.022);
      const x = pad * 0.7;
      const y = pad * 0.7;
      ctx.fillStyle = slide.logoBackdrop === 'light' ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.5)';
      ctx.beginPath();
      ctx.roundRect(x, y, lw + px * 2, lh + px * 2, Math.round(W * 0.02));
      ctx.fill();
      ctx.drawImage(logo, x + px, y + px, lw, lh);
    }
  }
  if (slide.index && slide.total && slide.total > 1) {
    ctx.shadowBlur = 0;
    const label = `${slide.index}/${slide.total}`;
    const s = Math.round(W * 0.03);
    ctx.font = `700 ${s}px ${font}`;
    const lw = ctx.measureText(label).width + s * 1.2;
    const lh = s * 1.8;
    const x = W - pad - lw;
    const yy = pad * 0.7;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.roundRect(x, yy, lw, lh, lh / 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + s * 0.6, yy + lh / 2);
  }
  return c.toDataURL('image/jpeg', 0.92);
}
