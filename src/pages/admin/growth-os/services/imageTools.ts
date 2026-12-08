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
