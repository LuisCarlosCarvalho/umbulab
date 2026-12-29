/**
 * Cena 3D da Home (V2) — "Da semente ao crescimento digital".
 *
 * 1. A origem      — dois umbus em estúdio: pele com veios, pintas e pequenas imperfeições; luz de recorte e sombra.
 * 2. A semente     — o fruto abre-se ao meio (polpa e caroço), o caroço desce para a terra e nascem raízes orgânicas.
 * 3. A estratégia  — as raízes escurecem e acendem-se por dentro em linhas finas: a rede de dados, SEO, IA e automação.
 * 4. A construção  — das pontas da rede nascem as interfaces dos serviços da UmbuLab.
 * 5. O crescimento — as interfaces juntam-se num portátil e num telemóvel; o mascote aparece ao lado.
 *
 * Tudo é gerado em código (geometria e texturas desenhadas em canvas): sem modelos nem imagens de terceiros.
 * render(p) é determinístico: o mesmo progresso p (0..1) dá sempre o mesmo quadro, em qualquer direção.
 */
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  FogExp2,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  PointLight,
  Points,
  PointsMaterial,
  RepeatWrapping,
  Scene,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  SpotLight,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TextureLoader,
  TubeGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createCinematicTimeline, range, smoothstep } from './cinematicTimeline';

/* Cores oficiais, usadas com contenção. Nunca vermelho. */
const BLUE = '#002776';
const NAVY = '#061533';
const GREEN = '#009C3B';
const YELLOW = '#FFDF00';

export interface UmbuSceneOptions {
  mobile: boolean;
  mascotUrl?: string;
  logoUrl?: string;
}

export interface UmbuSceneHandle {
  render: (p: number) => void;
  resize: (w: number, h: number) => void;
  dispose: () => void;
}

/* ------------------------------------------------------------------ utilitários */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new CanvasTexture(c);
  if (srgb) t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

const SERIF = "'Instrument Serif', Georgia, serif";
const SANS = "'Inter Tight', 'Plus Jakarta Sans', system-ui, sans-serif";

/** Ruído suave e barato (somas de senos): forma orgânica do fruto sem bibliotecas extra. */
function organic(x: number, y: number, z: number) {
  return (
    Math.sin(x * 3.1 + 1.7) * Math.sin(y * 2.3 + 0.4) * Math.sin(z * 2.9 + 2.2) * 0.5 +
    Math.sin(x * 5.3 + 0.3) * Math.sin(y * 4.7 + 1.1) * Math.sin(z * 5.1 + 0.8) * 0.25 +
    Math.sin(x * 9.7 + 2.9) * Math.sin(y * 8.9 + 0.2) * Math.sin(z * 9.3 + 1.9) * 0.1
  );
}

/* ------------------------------------------------------------------ texturas do umbu */
/** Repete o desenho uma largura para cada lado: o que sai por uma margem entra pela outra, sem emenda. */
function wrapX(ctx: CanvasRenderingContext2D, w: number, draw: () => void) {
  for (const dx of [-w, 0, w]) {
    ctx.save();
    ctx.translate(dx, 0);
    draw();
    ctx.restore();
  }
}

/** Pele do umbu (mapa equirretangular): verde-amarelado, veios em rede mais escuros, pintas claras e manchas. */
function skinTextures(seed: number) {
  const W = 2048;
  const H = 1024;
  const r = rng(seed);
  const veins: Array<Array<[number, number]>> = [];
  for (let i = 0; i < 70; i++) {
    const pts: Array<[number, number]> = [];
    let x = r() * W;
    const amp = 14 + r() * 40;
    const f = 0.006 + r() * 0.016;
    const ph = r() * 6.28;
    for (let y = -10; y <= H + 10; y += 8) {
      x += (r() - 0.5) * 7;
      pts.push([x + Math.sin(y * f + ph) * amp, y]);
    }
    veins.push(pts);
  }
  const speck = Array.from({ length: 2600 }, () => [r() * W, r() * H, 0.6 + r() * 1.8, r()]);
  const blotch = Array.from({ length: 900 }, () => [r() * W, r() * H, 20 + r() * 110, r()]);
  const marks = Array.from({ length: 9 }, () => [r() * W, 120 + r() * (H - 240), 2 + r() * 5]);

  const drawVeins = (ctx: CanvasRenderingContext2D, color: (a: number) => string, wMul: number) => {
    veins.forEach((pts, i) => {
      ctx.strokeStyle = color(0.08 + (i % 5) * 0.035);
      ctx.lineWidth = (0.7 + (i % 4) * 0.6) * wMul;
      ctx.beginPath();
      pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
      // ligações curtas entre veios: o desenho em rede visível no fruto real
      if (i % 2 === 0) {
        for (let k = 6; k < pts.length - 6; k += 11) {
          const [x, y] = pts[k];
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.quadraticCurveTo(x + 14, y + 10, x + 26 + (k % 3) * 8, y + 4);
          ctx.stroke();
        }
      }
    });
  };

  const map = canvasTexture(W, H, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#7fa431');
    g.addColorStop(0.45, '#97bc3a');
    g.addColorStop(1, '#86ab33');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    for (const [bx, y, rad, t] of blotch) {
      const c = t > 0.6 ? `rgba(196,214,92,${0.1 + t * 0.14})` : `rgba(62,104,26,${0.1 + t * 0.16})`;
      // cada mancha repete-se do outro lado só quando toca a margem (mesma ordem de sobreposição nos dois lados)
      for (const x of [bx, bx - W, bx + W]) {
        if (x + rad < 0 || x - rad > W) continue;
        const rg = ctx.createRadialGradient(x, y, 0, x, y, rad);
        rg.addColorStop(0, c);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    }
    wrapX(ctx, W, () => drawVeins(ctx, (a) => `rgba(64,104,30,${a})`, 1));
    wrapX(ctx, W, () => drawVeins(ctx, (a) => `rgba(214,230,140,${a * 0.35})`, 0.4));
    for (const [x, y, rad, t] of speck) {
      ctx.fillStyle = `rgba(226,236,170,${0.22 + t * 0.35})`;
      ctx.beginPath();
      ctx.ellipse(x, y, rad, rad * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const [x, y, rad] of marks) {
      ctx.fillStyle = 'rgba(110,92,48,0.55)';
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    // polos um pouco mais escuros (zona do pedúnculo e da base)
    const top = ctx.createLinearGradient(0, 0, 0, 120);
    top.addColorStop(0, 'rgba(70,96,30,0.55)');
    top.addColorStop(1, 'rgba(70,96,30,0)');
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, W, 120);
    const bot = ctx.createLinearGradient(0, H, 0, H - 90);
    bot.addColorStop(0, 'rgba(120,140,50,0.4)');
    bot.addColorStop(1, 'rgba(120,140,50,0)');
    ctx.fillStyle = bot;
    ctx.fillRect(0, H - 90, W, 90);
  });

  const bump = canvasTexture(
    1024,
    512,
    (ctx) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, 1024, 512);
      ctx.save();
      ctx.scale(0.5, 0.5);
      wrapX(ctx, W, () => drawVeins(ctx, (a) => `rgba(40,40,40,${a + 0.2})`, 1.4));
      for (const [x, y, rad] of speck) {
        ctx.fillStyle = 'rgba(200,200,200,0.7)';
        ctx.beginPath();
        ctx.arc(x, y, rad * 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },
    false,
  );

  const rough = canvasTexture(
    512,
    256,
    (ctx) => {
      ctx.fillStyle = 'rgb(118,118,118)';
      ctx.fillRect(0, 0, 512, 256);
      const r2 = rng(seed + 3);
      for (let i = 0; i < 260; i++) {
        const rx = r2() * 512;
        const y = r2() * 256;
        const rad = 6 + r2() * 30;
        const v = r2() > 0.5 ? 160 : 90;
        for (const x of [rx, rx - 512, rx + 512]) {
          if (x + rad < 0 || x - rad > 512) continue;
          const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
          g.addColorStop(0, `rgba(${v},${v},${v},0.5)`);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        }
      }
    },
    false,
  );
  // sem isto, a filtragem e o relevo voltam a marcar a junção da textura
  map.wrapS = bump.wrapS = rough.wrapS = RepeatWrapping;
  return { map, bump, rough };
}

/** Face cortada: polpa clara e translúcida, casca fina, fibras radiais e o caroço ao centro. */
function fleshTexture() {
  return canvasTexture(1024, 1024, (ctx, w) => {
    const c = w / 2;
    const r = rng(17);
    const g = ctx.createRadialGradient(c, c, 0, c, c, c);
    g.addColorStop(0, '#f2f1cf');
    g.addColorStop(0.32, '#e6edbb');
    g.addColorStop(0.78, '#cfe08e');
    g.addColorStop(0.9, '#b9d06a');
    g.addColorStop(0.95, '#7ea43a');
    g.addColorStop(1, '#4f7a24');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
    for (let i = 0; i < 520; i++) {
      const a = r() * Math.PI * 2;
      const r0 = c * (0.3 + r() * 0.2);
      const r1 = c * (0.7 + r() * 0.22);
      ctx.strokeStyle = `rgba(255,255,236,${0.05 + r() * 0.09})`;
      ctx.lineWidth = 0.8 + r() * 1.4;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
      ctx.lineTo(c + Math.cos(a + 0.02) * r1, c + Math.sin(a + 0.02) * r1);
      ctx.stroke();
    }
    for (let i = 0; i < 900; i++) {
      const a = r() * Math.PI * 2;
      const d = c * (0.35 + r() * 0.55);
      ctx.fillStyle = `rgba(255,255,240,${0.12 + r() * 0.25})`;
      ctx.beginPath();
      ctx.arc(c + Math.cos(a) * d, c + Math.sin(a) * d, 0.8 + r() * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    const s = ctx.createRadialGradient(c, c, 0, c, c, c * 0.34);
    s.addColorStop(0, 'rgba(214,196,150,0.85)');
    s.addColorStop(0.75, 'rgba(226,214,170,0.55)');
    s.addColorStop(1, 'rgba(230,236,190,0)');
    ctx.fillStyle = s;
    ctx.fillRect(0, 0, w, w);
  });
}

function seedTexture() {
  return canvasTexture(1024, 512, (ctx, w, h) => {
    const r = rng(23);
    ctx.fillStyle = '#a88d5f';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const x = r() * w;
      const y = r() * h;
      ctx.strokeStyle = r() > 0.5 ? 'rgba(98,74,42,0.45)' : 'rgba(214,194,150,0.4)';
      ctx.lineWidth = 0.6 + r() * 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (r() - 0.5) * 10, y + 10 + r() * 30);
      ctx.stroke();
    }
  });
}

function soilTexture() {
  const t = canvasTexture(1024, 1024, (ctx, w, h) => {
    const r = rng(31);
    ctx.fillStyle = '#1f150d';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const v = 20 + r() * 50;
      ctx.fillStyle = `rgba(${v + 18},${v + 6},${v - 8},${0.25 + r() * 0.5})`;
      ctx.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 3);
    }
    for (let i = 0; i < 160; i++) {
      const x = r() * w;
      const y = r() * h;
      const rx = 3 + r() * 12;
      const g = ctx.createRadialGradient(x - rx * 0.3, y - rx * 0.3, 0, x, y, rx);
      g.addColorStop(0, 'rgba(120,104,84,0.9)');
      g.addColorStop(1, 'rgba(40,30,20,0.9)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, rx * (0.6 + r() * 0.3), r() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(3, 3);
  return t;
}

function leafTexture() {
  return canvasTexture(512, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, '#2f6a22');
    g.addColorStop(1, '#4c8c2e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(190,220,140,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
    ctx.lineWidth = 1.2;
    for (let x = 30; x < w; x += 34) {
      ctx.beginPath();
      ctx.moveTo(x, h / 2);
      ctx.quadraticCurveTo(x + 20, h / 2 - 40, x + 50, 10);
      ctx.moveTo(x, h / 2);
      ctx.quadraticCurveTo(x + 20, h / 2 + 40, x + 50, h - 10);
      ctx.stroke();
    }
  });
}

function softDot(inner: string) {
  return canvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, inner);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
}

/* ------------------------------------------------------------------ interfaces dos serviços */
type UiDraw = (c: CanvasRenderingContext2D, w: number, h: number) => void;

function uiCard(title: string, kicker: string, body: UiDraw) {
  return canvasTexture(1200, 760, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, 'rgba(14,34,78,0.97)');
    g.addColorStop(1, 'rgba(6,21,51,0.97)');
    c.fillStyle = g;
    rr(c, 0, 0, w, h, 44);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.14)';
    c.lineWidth = 3;
    rr(c, 1.5, 1.5, w - 3, h - 3, 43);
    c.stroke();
    c.fillStyle = 'rgba(255,223,0,0.9)';
    c.font = `600 30px ${SANS}`;
    c.fillText(kicker.toUpperCase(), 64, 92);
    c.fillStyle = '#ffffff';
    c.font = `400 72px ${SERIF}`;
    c.fillText(title, 64, 172);
    body(c, w, h);
  });
}

const muted = 'rgba(255,255,255,0.62)';
function bar(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  c.fillStyle = color;
  rr(c, x, y, w, h, h / 2);
  c.fill();
}

function serviceTextures() {
  const diag = uiCard('Diagnóstico Digital', 'Análise do site', (c, w) => {
    c.fillStyle = 'rgba(255,255,255,0.08)';
    rr(c, 64, 214, w - 128, 74, 37);
    c.fill();
    c.fillStyle = muted;
    c.font = `400 32px ${SANS}`;
    c.fillText('oseusite.com', 100, 262);
    ['Desempenho', 'SEO', 'Acessibilidade'].forEach((l, i) => {
      const cx = 200 + i * 340;
      const cy = 470;
      c.lineWidth = 18;
      c.strokeStyle = 'rgba(255,255,255,0.1)';
      c.beginPath();
      c.arc(cx, cy, 92, 0, Math.PI * 2);
      c.stroke();
      c.strokeStyle = i === 1 ? YELLOW : '#2fbf62';
      c.lineCap = 'round';
      c.beginPath();
      c.arc(cx, cy, 92, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (0.62 + i * 0.1));
      c.stroke();
      c.fillStyle = '#ffffff';
      c.font = `500 30px ${SANS}`;
      c.textAlign = 'center';
      c.fillText(l, cx, cy + 150);
      c.textAlign = 'left';
    });
  });
  const seo = uiCard('SEO', 'Ser encontrado', (c, w) => {
    c.fillStyle = 'rgba(255,255,255,0.08)';
    rr(c, 64, 214, w - 128, 74, 37);
    c.fill();
    c.fillStyle = muted;
    c.font = `400 30px ${SANS}`;
    c.fillText('O que o seu cliente pesquisa', 100, 262);
    for (let i = 0; i < 4; i++) {
      const y = 330 + i * 98;
      if (i === 0) {
        c.fillStyle = 'rgba(0,156,59,0.22)';
        rr(c, 64, y - 14, w - 128, 86, 18);
        c.fill();
        c.fillStyle = '#ffffff';
        c.font = `600 30px ${SANS}`;
        c.fillText('O seu negócio', 96, y + 22);
        c.fillStyle = '#7fe0a2';
        c.font = `400 24px ${SANS}`;
        c.fillText('primeiro resultado, no momento certo', 96, y + 56);
      } else {
        bar(c, 96, y + 8, 420 - i * 40, 18, 'rgba(255,255,255,0.22)');
        bar(c, 96, y + 40, 620 - i * 60, 14, 'rgba(255,255,255,0.1)');
      }
    }
  });
  const ads = uiCard('Tráfego pago', 'Google Ads · Meta Ads', (c, w) => {
    const g = c.createLinearGradient(64, 230, 560, 640);
    g.addColorStop(0, '#0a3d91');
    g.addColorStop(1, '#0d6b34');
    c.fillStyle = g;
    rr(c, 64, 230, 500, 420, 28);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.font = `500 24px ${SANS}`;
    c.fillText('Patrocinado', 96, 280);
    c.font = `400 52px ${SERIF}`;
    c.fillStyle = '#ffffff';
    c.fillText('O seu anúncio,', 96, 540);
    c.fillStyle = YELLOW;
    c.fillText('à pessoa certa.', 96, 600);
    c.fillStyle = muted;
    c.font = `400 28px ${SANS}`;
    c.fillText('Orçamento', 620, 300);
    bar(c, 620, 330, w - 690, 16, 'rgba(255,255,255,0.12)');
    bar(c, 620, 330, (w - 690) * 0.58, 16, '#2fbf62');
    c.fillText('Contactos', 620, 430);
    for (let i = 0; i < 7; i++) {
      const hh = 40 + i * 22 + (i % 2) * 18;
      c.fillStyle = i === 6 ? YELLOW : 'rgba(255,255,255,0.28)';
      rr(c, 620 + i * 66, 640 - hh, 40, hh, 8);
      c.fill();
    }
  });
  const ai = uiCard('Agentes de IA', 'Automação', (c, w) => {
    const bubble = (x: number, y: number, bw: number, text: string[], mine: boolean) => {
      c.fillStyle = mine ? 'rgba(255,255,255,0.1)' : 'rgba(0,156,59,0.28)';
      rr(c, x, y, bw, 40 + text.length * 44, 28);
      c.fill();
      c.fillStyle = '#ffffff';
      c.font = `400 30px ${SANS}`;
      text.forEach((t, i) => c.fillText(t, x + 32, y + 62 + i * 44));
    };
    bubble(w - 640, 220, 576, ['Quero mais clientes em Lisboa.'], true);
    bubble(64, 350, 720, ['Preparei um plano: SEO local,', 'Google Ads e uma página nova.', 'Aprova?'], false);
    c.fillStyle = YELLOW;
    rr(c, 64, 590, 220, 64, 32);
    c.fill();
    c.fillStyle = BLUE;
    c.font = `600 28px ${SANS}`;
    c.fillText('Aprovar', 120, 632);
  });
  const brand = uiCard('Branding', 'Identidade', (c) => {
    [BLUE, GREEN, YELLOW, '#ffffff'].forEach((col, i) => {
      c.fillStyle = col;
      rr(c, 64 + i * 150, 240, 120, 120, 24);
      c.fill();
    });
    c.fillStyle = '#ffffff';
    c.font = `400 190px ${SERIF}`;
    c.fillText('Aa', 680, 400);
    c.fillStyle = muted;
    c.font = `400 30px ${SANS}`;
    c.fillText('Logótipo, cores, tipografia e manual de marca.', 64, 480);
    bar(c, 64, 540, 700, 16, 'rgba(255,255,255,0.14)');
    bar(c, 64, 580, 520, 16, 'rgba(255,255,255,0.1)');
  });
  return [diag, seo, ads, ai, brand];
}

/** Ecrã final do portátil: painel de crescimento com a marca UmbuLab (sem números inventados). */
function dashboardTexture(logo: HTMLImageElement | null) {
  return canvasTexture(1600, 1000, (c, w, h) => {
    c.fillStyle = '#071a3d';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#0a2350';
    c.fillRect(0, 0, 300, h);
    if (logo) {
      const lw = 220;
      c.drawImage(logo, 40, 46, lw, lw * (logo.height / logo.width));
    }
    ['Visão geral', 'Contactos', 'Campanhas', 'SEO', 'Agentes'].forEach((t, i) => {
      if (i === 0) {
        c.fillStyle = 'rgba(255,223,0,0.14)';
        rr(c, 24, 190 + i * 74, 252, 56, 14);
        c.fill();
      }
      c.fillStyle = i === 0 ? YELLOW : 'rgba(255,255,255,0.7)';
      c.font = `500 26px ${SANS}`;
      c.fillText(t, 52, 227 + i * 74);
    });
    c.fillStyle = '#ffffff';
    c.font = `400 64px ${SERIF}`;
    c.fillText('O seu crescimento', 360, 120);
    c.fillStyle = 'rgba(255,255,255,0.6)';
    c.font = `400 26px ${SANS}`;
    c.fillText('Visitas, contactos e pedidos de proposta, mês a mês.', 362, 166);
    const x0 = 360;
    const y0 = 220;
    const cw = w - x0 - 60;
    const ch = 430;
    c.fillStyle = 'rgba(255,255,255,0.04)';
    rr(c, x0, y0, cw, ch, 24);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.07)';
    c.lineWidth = 2;
    for (let i = 1; i < 4; i++) {
      c.beginPath();
      c.moveTo(x0 + 30, y0 + (ch / 4) * i);
      c.lineTo(x0 + cw - 30, y0 + (ch / 4) * i);
      c.stroke();
    }
    const pts = [0.18, 0.22, 0.2, 0.31, 0.36, 0.34, 0.47, 0.55, 0.6, 0.72, 0.8, 0.9].map((v, i, a) => [x0 + 40 + (i * (cw - 80)) / (a.length - 1), y0 + ch - 30 - v * (ch - 80)]);
    const fill = c.createLinearGradient(0, y0, 0, y0 + ch);
    fill.addColorStop(0, 'rgba(47,191,98,0.35)');
    fill.addColorStop(1, 'rgba(47,191,98,0)');
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(pts[0][0], y0 + ch - 20);
    pts.forEach(([x, y]) => c.lineTo(x, y));
    c.lineTo(pts[pts.length - 1][0], y0 + ch - 20);
    c.fill();
    c.strokeStyle = '#2fbf62';
    c.lineWidth = 6;
    c.lineJoin = 'round';
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
    const [lx, ly] = pts[pts.length - 1];
    c.fillStyle = YELLOW;
    c.beginPath();
    c.arc(lx, ly, 13, 0, Math.PI * 2);
    c.fill();
    ['Visitas', 'Contactos', 'Pedidos de proposta'].forEach((t, i) => {
      const x = x0 + i * ((cw + 24) / 3);
      const bw = (cw - 48) / 3;
      c.fillStyle = 'rgba(255,255,255,0.05)';
      rr(c, x, 690, bw, 250, 22);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.65)';
      c.font = `500 26px ${SANS}`;
      c.fillText(t, x + 30, 744);
      c.strokeStyle = i === 2 ? YELLOW : '#2fbf62';
      c.lineWidth = 5;
      c.beginPath();
      for (let k = 0; k < 8; k++) {
        const px = x + 30 + k * ((bw - 60) / 7);
        const py = 900 - (k * 12 + ((k * 37 + i * 11) % 23));
        if (k) c.lineTo(px, py);
        else c.moveTo(px, py);
      }
      c.stroke();
      c.fillStyle = i === 2 ? YELLOW : '#2fbf62';
      c.font = `600 30px ${SANS}`;
      c.fillText('↑', x + bw - 56, 746);
    });
  });
}

function phoneTexture() {
  return canvasTexture(540, 1100, (c, w, h) => {
    c.fillStyle = '#071a3d';
    c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,0.5)';
    c.font = `500 26px ${SANS}`;
    c.fillText('09:41', 40, 60);
    c.fillStyle = '#ffffff';
    c.font = `400 58px ${SERIF}`;
    c.fillText('Hoje', 40, 170);
    const card = (y: number, title: string, sub: string, accent: string) => {
      c.fillStyle = 'rgba(255,255,255,0.08)';
      rr(c, 30, y, w - 60, 170, 28);
      c.fill();
      c.fillStyle = accent;
      c.beginPath();
      c.arc(90, y + 85, 30, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#ffffff';
      c.font = `600 28px ${SANS}`;
      c.fillText(title, 140, y + 74);
      c.fillStyle = 'rgba(255,255,255,0.6)';
      c.font = `400 24px ${SANS}`;
      c.fillText(sub, 140, y + 114);
    };
    card(230, 'Novo contacto', 'pelo formulário do site', '#2fbf62');
    card(430, 'Pedido de proposta', 'via Google Ads', YELLOW);
    card(630, 'Mensagem', 'WhatsApp da página', '#2fbf62');
    c.fillStyle = 'rgba(255,255,255,0.25)';
    rr(c, w / 2 - 80, h - 40, 160, 8, 4);
    c.fill();
  });
}

/* ------------------------------------------------------------------ geometria */
/** Esfera deformada (ligeiramente achatada, irregular). */
function umbuGeometry(segW: number, segH: number, seed: number) {
  const geo = new SphereGeometry(1, segW, segH);
  const pos = geo.attributes.position as BufferAttribute;
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = organic(v.x + seed, v.y, v.z - seed);
    // achatado nos polos, com uma covinha onde nasce o pedúnculo
    const pole = Math.pow(Math.max(0, v.y), 12);
    const s = 1 + n * 0.035 - pole * 0.07;
    v.set(v.x * s * 1.02, v.y * s * 0.9, v.z * s * 0.98);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  // a primeira e a última coluna são o mesmo sítio do fruto: partilham a normal para a luz não marcar a junção
  const nor = geo.attributes.normal as BufferAttribute;
  const n2 = new Vector3();
  for (let row = 0; row <= segH; row++) {
    const a = row * (segW + 1);
    const b = a + segW;
    v.fromBufferAttribute(nor, a).add(n2.fromBufferAttribute(nor, b)).normalize();
    nor.setXYZ(a, v.x, v.y, v.z);
    nor.setXYZ(b, v.x, v.y, v.z);
  }
  return geo;
}

/** Divide uma geometria pelo plano x = 0 em duas metades com as mesmas normais (sem costura visível). */
function splitByX(geo: BufferGeometry) {
  const src = geo.toNonIndexed();
  const pos = src.attributes.position.array as Float32Array;
  const nor = src.attributes.normal.array as Float32Array;
  const uv = src.attributes.uv.array as Float32Array;
  const parts = [
    { p: [] as number[], n: [] as number[], u: [] as number[] },
    { p: [] as number[], n: [] as number[], u: [] as number[] },
  ];
  for (let t = 0; t < pos.length / 9; t++) {
    const cx = pos[t * 9] + pos[t * 9 + 3] + pos[t * 9 + 6];
    const part = parts[cx >= 0 ? 0 : 1];
    for (let k = 0; k < 9; k++) {
      part.p.push(pos[t * 9 + k]);
      part.n.push(nor[t * 9 + k]);
    }
    for (let k = 0; k < 6; k++) part.u.push(uv[t * 6 + k]);
  }
  src.dispose();
  return parts.map(({ p, n, u }) => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new Float32BufferAttribute(n, 3));
    g.setAttribute('uv', new Float32BufferAttribute(u, 2));
    return g;
  });
}

/** Tubo afunilado (da base para a ponta), para raízes orgânicas. */
function taperedTube(curve: CatmullRomCurve3, tubular: number, radial: number, r0: number, r1: number) {
  const geo = new TubeGeometry(curve, tubular, 1, radial, false);
  const pos = geo.attributes.position as BufferAttribute;
  const c = new Vector3();
  const v = new Vector3();
  for (let i = 0; i <= tubular; i++) {
    const t = i / tubular;
    curve.getPointAt(t, c);
    const rad = r0 + (r1 - r0) * Math.pow(t, 0.7);
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j;
      v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(rad).add(c);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  return geo;
}

function leafGeometry() {
  const s = new Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(0.18, 0.16, 0.62, 0.17, 0.85, 0);
  s.bezierCurveTo(0.62, -0.16, 0.18, -0.15, 0, 0);
  const g = new ShapeGeometry(s, 24);
  const pos = g.attributes.position as BufferAttribute;
  const uv = g.attributes.uv as BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    pos.setZ(i, x * (0.85 - x) * 0.35 + Math.abs(y) * 0.12); // arco: as pontas pousam no chão
    uv.setXY(i, x / 0.85, y / 0.36 + 0.5);
  }
  g.computeVertexNormals();
  return g;
}

/* ------------------------------------------------------------------ cena */
export async function createUmbuScene(canvas: HTMLCanvasElement, opts: UmbuSceneOptions): Promise<UmbuSceneHandle> {
  try {
    await Promise.race([
      Promise.all([document.fonts.load(`400 64px ${SERIF}`), document.fonts.load(`500 30px ${SANS}`), document.fonts.load(`600 30px ${SANS}`)]),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
  } catch {
    /* fonte do sistema */
  }
  const loadImage = (url?: string) =>
    new Promise<HTMLImageElement | null>((resolve) => {
      if (!url) return resolve(null);
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = url;
    });
  const logoImg = await loadImage(opts.logoUrl);

  const mobile = opts.mobile;
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 1.75));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(x: T) => {
    disposables.push(x);
    return x;
  };

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.22).texture;
  pmrem.dispose();
  track(env);
  scene.environment = env;
  scene.environmentIntensity = 0.32;
  const bg = new Color(NAVY);
  scene.background = bg;
  const fog = new FogExp2(NAVY, 0.035);
  scene.fog = fog;

  const camera = new PerspectiveCamera(mobile ? 40 : 32, 1, 0.05, 120);

  /* Luz de estúdio: chave quente, recorte frio por trás, preenchimento suave. */
  scene.add(new HemisphereLight('#cfe0ff', '#1b1408', 0.35));
  const key = new DirectionalLight('#fff1d6', 2.6);
  key.castShadow = true;
  key.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 24 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.0004;
  key.shadow.radius = 6;
  scene.add(key, key.target);
  const rim = new SpotLight('#9fd0ff', 40, 18, 0.6, 0.8, 1.5);
  scene.add(rim, rim.target);
  const warm = new PointLight('#ffcf7a', 0, 14, 1.4);
  scene.add(warm);

  /* Estúdio: chão escuro que recebe a sombra e um halo amarelo muito suave atrás do fruto. */
  const floorFade = track(softDot('rgba(255,255,255,1)'));
  const floor = new Mesh(track(new PlaneGeometry(22, 22)), track(new MeshStandardMaterial({ color: '#0b1d42', roughness: 0.6, alphaMap: floorFade, transparent: true })));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const halo = new Sprite(track(new SpriteMaterial({ map: track(softDot('rgba(255,214,90,0.32)')), depthWrite: false, transparent: true, fog: false })));
  halo.position.set(0.6, 1.4, -6);
  halo.scale.setScalar(6);
  scene.add(halo);

  /* Bokeh: pontos desfocados no fundo, para dar profundidade de campo sem pós-processamento pesado. */
  const bokehTex = track(softDot('rgba(255,236,170,0.9)'));
  const bokeh: Sprite[] = [];
  const br = rng(5);
  for (let i = 0; i < (mobile ? 10 : 18); i++) {
    const m = track(new SpriteMaterial({ map: bokehTex, transparent: true, opacity: 0.3, depthWrite: false, fog: false, blending: AdditiveBlending }));
    const s = new Sprite(m);
    s.position.set((br() - 0.5) * 14, 0.6 + br() * 4, -6 - br() * 6);
    s.scale.setScalar(0.25 + br() * 0.6);
    scene.add(s);
    bokeh.push(s);
  }

  /* ---------------- 1. Os umbus ---------------- */
  const skin = skinTextures(11);
  [skin.map, skin.bump, skin.rough].forEach((t) => track(t));
  const skinMat = track(
    new MeshPhysicalMaterial({
      map: skin.map,
      bumpMap: skin.bump,
      bumpScale: 0.55,
      roughnessMap: skin.rough,
      roughness: 0.5,
      clearcoat: 0.22,
      clearcoatRoughness: 0.5,
      sheen: 0.12,
      sheenColor: new Color('#e9f4b0'),
      sheenRoughness: 0.6,
    }),
  );
  const fullGeo = umbuGeometry(160, 120, 0.3);
  const halves = splitByX(fullGeo).map((g) => track(g));
  fullGeo.dispose();

  const R = 0.95;
  const fruit = new Group();
  fruit.position.set(0, R * 0.9, 0);
  scene.add(fruit);
  const fleshMat = track(new MeshPhysicalMaterial({ map: track(fleshTexture()), roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.15, emissive: new Color('#a9bf6a'), emissiveIntensity: 0.12, side: DoubleSide }));
  const capGeo = track(new CircleGeometry(0.985, 96));
  const caps: Mesh[] = [];
  const halfGroups = halves.map((g, i) => {
    const grp = new Group();
    const m = new Mesh(g, skinMat);
    m.castShadow = true;
    grp.add(m);
    const cap = new Mesh(capGeo, fleshMat);
    cap.scale.set(0.96, 0.86, 0.94);
    caps.push(cap);
    cap.rotation.y = i === 0 ? -Math.PI / 2 : Math.PI / 2;
    grp.add(cap);
    grp.scale.setScalar(R);
    fruit.add(grp);
    return grp;
  });
  // pedúnculo e cicatriz na base
  const stem = new Mesh(track(new CylinderGeometry(0.014, 0.03, 0.1, 10)), track(new MeshStandardMaterial({ color: '#4a3a22', roughness: 0.9 })));
  stem.position.set(0.01, 0.865, 0);
  stem.rotation.z = 0.25;
  halfGroups[0].add(stem);
  const scar = new Mesh(track(new CircleGeometry(0.06, 24)), track(new MeshStandardMaterial({ color: '#7a6a3a', roughness: 0.9 })));
  scar.rotation.x = Math.PI / 2;
  scar.position.set(0.01, -0.895, 0);
  halfGroups[0].add(scar);

  // caroço (no centro do fruto; só se vê quando o fruto abre)
  const seedTex = track(seedTexture());
  const seed = new Mesh(track(umbuGeometry(64, 48, 4.2)), track(new MeshPhysicalMaterial({ map: seedTex, bumpMap: seedTex, bumpScale: 2.5, roughness: 0.75, clearcoat: 0.35, clearcoatRoughness: 0.3 })));
  seed.scale.set(0.3, 0.36, 0.26);
  seed.castShadow = true;
  fruit.add(seed);

  // segundo umbu, atrás e mais pequeno: composição em grupo, como no fruto real
  const fruit2 = new Mesh(track(umbuGeometry(96, 72, 1.7)), skinMat);
  fruit2.castShadow = true;
  fruit2.scale.setScalar(0.78);
  fruit2.rotation.set(0.3, 1.2, -0.2);
  scene.add(fruit2);

  // folhas soltas no chão
  const leafMat = track(new MeshStandardMaterial({ map: track(leafTexture()), roughness: 0.8, side: DoubleSide, envMapIntensity: 0.3 }));
  const leafGeo = track(leafGeometry());
  const leaves = new Group();
  [
    [1.05, 0.05, -0.15, -0.7, 0.75],
    [1.25, 0.05, -0.45, -0.25, 0.6],
  ].forEach(([x, y, z, ry, s]) => {
    const l = new Mesh(leafGeo, leafMat);
    l.rotation.set(-Math.PI / 2 + 0.08, 0, ry);
    l.position.set(x, y, z);
    l.scale.setScalar(s);
    l.castShadow = true;
    l.receiveShadow = true;
    leaves.add(l);
  });
  scene.add(leaves);

  /* ---------------- 2. Terra e raízes ---------------- */
  const SOIL_Y = -0.2;
  const soilMat = track(new MeshBasicMaterial({ map: track(soilTexture()), color: '#7a6552', transparent: true, opacity: 0 }));
  const soilBack = new Mesh(track(new PlaneGeometry(40, 30)), soilMat);
  soilBack.position.set(0, -8, -6);
  scene.add(soilBack);

  const dustTex = track(softDot('rgba(255,255,255,1)'));
  const dustCount = mobile ? 260 : 520;
  const dustPos = new Float32Array(dustCount * 3);
  const dr = rng(77);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (dr() - 0.5) * 16;
    dustPos[i * 3 + 1] = -0.5 - dr() * 12;
    dustPos[i * 3 + 2] = -5 + dr() * 9;
  }
  const dustGeo = track(new BufferGeometry());
  dustGeo.setAttribute('position', new BufferAttribute(dustPos, 3));
  const dustMat = track(new PointsMaterial({ map: dustTex, color: '#c9a46a', size: mobile ? 0.06 : 0.045, transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending }));
  scene.add(new Points(dustGeo, dustMat));

  type Root = { mesh: Mesh; segs: number; radial: number; start: number; dur: number; curve: CatmullRomCurve3; line: Mesh; tip: Vector3; depth: number };
  const roots: Root[] = [];
  const rootTex = track(seedTexture());
  rootTex.wrapS = rootTex.wrapT = RepeatWrapping;
  rootTex.repeat.set(1, 6);
  const rootMat = track(new MeshStandardMaterial({ color: '#d9c19a', map: rootTex, bumpMap: rootTex, bumpScale: 1.2, roughness: 0.85, transparent: true }));
  const lineMat = track(new MeshBasicMaterial({ color: '#6dffa6', transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }));
  const ROOT_ORIGIN = new Vector3(0, SOIL_Y - 0.55, 0);
  const rr3 = rng(99);
  const maxRoots = mobile ? 26 : 46;
  const grow = (from: Vector3, dir: Vector3, len: number, rad: number, start: number, depth: number) => {
    if (roots.length >= maxRoots) return;
    const pts = [from.clone()];
    const d = dir.clone().normalize();
    const p = from.clone();
    const steps = 7;
    for (let i = 0; i < steps; i++) {
      d.x += (rr3() - 0.5) * 0.5;
      d.z += (rr3() - 0.5) * 0.4;
      d.y -= 0.18; // gravidade: as raízes procuram a profundidade
      d.normalize();
      p.addScaledVector(d, len / steps);
      pts.push(p.clone());
    }
    const curve = new CatmullRomCurve3(pts);
    const segs = 40;
    const radial = 8;
    const geo = track(taperedTube(curve, segs, radial, rad, rad * 0.12));
    geo.setDrawRange(0, 0);
    const mesh = new Mesh(geo, rootMat);
    scene.add(mesh);
    const lg = track(taperedTube(curve, segs, 4, rad * 0.32 + 0.006, 0.004));
    lg.setDrawRange(0, 0);
    const line = new Mesh(lg, lineMat);
    scene.add(line);
    const dur = 0.45 + depth * 0.08;
    roots.push({ mesh, segs, radial, start, dur, curve, line, tip: pts[pts.length - 1], depth });
    if (depth < 3) {
      const kids = depth === 0 ? 4 : 2;
      for (let k = 0; k < kids; k++) {
        const t = 0.3 + rr3() * 0.55;
        const at = curve.getPointAt(t);
        const nd = curve.getTangentAt(t).clone();
        nd.x += (rr3() - 0.5) * 2.2;
        nd.z += (rr3() - 0.5) * 1.6;
        grow(at, nd, len * (0.55 + rr3() * 0.2), rad * 0.5, start + t * dur, depth + 1);
      }
    }
  };
  [new Vector3(0, -1, 0), new Vector3(0.9, -1, 0.3), new Vector3(-0.9, -1, -0.2)].forEach((dir, i) => grow(ROOT_ORIGIN, dir, i === 0 ? 4.2 : 3.4, i === 0 ? 0.075 : 0.055, i * 0.05, 0));
  const maxEnd = Math.max(...roots.map((r) => r.start + r.dur));

  /* ---------------- 3. Rede digital ---------------- */
  const tips = roots.filter((r) => r.depth >= 2).map((r) => r.tip);
  const nodeMat = track(new SpriteMaterial({ map: track(softDot('rgba(255,236,140,1)')), transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending }));
  const nodes = tips.map((t) => {
    const n = new Sprite(nodeMat);
    n.position.copy(t);
    scene.add(n);
    return n;
  });
  const linkPos: number[] = [];
  tips.forEach((a, i) => {
    tips
      .map((b, j) => ({ j, d: a.distanceTo(b) }))
      .filter((x) => x.j !== i)
      .sort((x, y) => x.d - y.d)
      .slice(0, 2)
      .forEach(({ j }) => linkPos.push(a.x, a.y, a.z, tips[j].x, tips[j].y, tips[j].z));
  });
  const linkGeo = track(new BufferGeometry());
  linkGeo.setAttribute('position', new Float32BufferAttribute(linkPos, 3));
  const linkMat = track(new LineBasicMaterial({ color: '#fff1a6', transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }));
  scene.add(new LineSegments(linkGeo, linkMat));
  // impulsos de dados ao longo das raízes (posição calculada a partir de p: determinístico)
  const pulseCount = Math.min(roots.length, mobile ? 18 : 34);
  const pulsePos = new Float32Array(pulseCount * 3);
  const pulseGeo = track(new BufferGeometry());
  pulseGeo.setAttribute('position', new BufferAttribute(pulsePos, 3));
  const pulseMat = track(new PointsMaterial({ map: dustTex, color: YELLOW, size: mobile ? 0.16 : 0.12, transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending }));
  scene.add(new Points(pulseGeo, pulseMat));

  const C = tips.reduce((a, t) => a.add(t), new Vector3()).multiplyScalar(1 / Math.max(1, tips.length));

  /* ---------------- 4. Interfaces dos serviços ---------------- */
  const NET_Y = C.y + 1.1;
  const cardTex = serviceTextures();
  cardTex.forEach((t) => track(t));
  const CW = 2.3;
  const cardGeo = track(new PlaneGeometry(CW, CW * (760 / 1200)));
  const cards = cardTex.map((t, i) => {
    const mat = track(new MeshBasicMaterial({ map: t, transparent: true, opacity: 0, toneMapped: false, depthWrite: false, side: DoubleSide }));
    const m = new Mesh(cardGeo, mat);
    const a = (i - 2) * (mobile ? 0.5 : 0.52);
    const to = mobile
      ? new Vector3(Math.sin(a) * 3.2, NET_Y + 0.95 - Math.abs(i - 2) * 0.25 + (i % 2) * 0.9, -Math.cos(a) * 3.2 + 3.2)
      : new Vector3(C.x + 1.25 + Math.sin(a) * 2.2, NET_Y + (i % 2 ? 0.75 : -0.45), C.z - Math.cos(a) * 2.6 + 2.0 - Math.abs(i - 2) * 0.3);
    const from = tips[(i * 7) % tips.length].clone();
    scene.add(m);
    return { m, mat, to, from, a };
  });

  /* ---------------- 5. Portátil, telemóvel e mascote ---------------- */
  const FLOOR2 = -6.2;
  const floor2Mat = track(new MeshStandardMaterial({ color: '#0a1d44', roughness: 0.3, metalness: 0.2, transparent: true, opacity: 0 }));
  const floor2 = new Mesh(track(new PlaneGeometry(40, 40)), floor2Mat);
  floor2.rotation.x = -Math.PI / 2;
  floor2.position.y = FLOOR2;
  floor2.receiveShadow = true;
  scene.add(floor2);

  const device = new Group();
  device.scale.setScalar(0.82);
  scene.add(device);
  const alu = track(new MeshStandardMaterial({ color: '#c3cad6', metalness: 0.85, roughness: 0.32 }));
  const dark = track(new MeshStandardMaterial({ color: '#0b0f18', metalness: 0.4, roughness: 0.4 }));
  const base = new Mesh(track(new RoundedBoxGeometry(3.4, 0.1, 2.3, 4, 0.05)), alu);
  base.position.y = 0.05;
  base.castShadow = true;
  base.receiveShadow = true;
  device.add(base);
  const kb = new Mesh(track(new PlaneGeometry(2.9, 1.0)), dark);
  kb.rotation.x = -Math.PI / 2;
  kb.position.set(0, 0.101, 0.05);
  device.add(kb);
  const lid = new Group();
  lid.position.set(0, 0.1, -1.12);
  device.add(lid);
  const lidBody = new Mesh(track(new RoundedBoxGeometry(3.4, 2.15, 0.07, 4, 0.03)), alu);
  lidBody.position.set(0, 1.075, 0);
  lidBody.castShadow = true;
  lid.add(lidBody);
  const bezel = new Mesh(track(new PlaneGeometry(3.3, 2.06)), dark);
  bezel.position.set(0, 1.075, 0.036);
  lid.add(bezel);
  const screenMat = track(new MeshBasicMaterial({ map: track(dashboardTexture(logoImg)), toneMapped: false, transparent: true, opacity: 0 }));
  const screen = new Mesh(track(new PlaneGeometry(3.12, 1.95)), screenMat);
  screen.position.set(0, 1.09, 0.038);
  lid.add(screen);

  const phone = new Group();
  const phoneBody = new Mesh(track(new RoundedBoxGeometry(0.78, 1.6, 0.07, 6, 0.1)), dark);
  phoneBody.castShadow = true;
  phone.add(phoneBody);
  const phoneScreenMat = track(new MeshBasicMaterial({ map: track(phoneTexture()), toneMapped: false, transparent: true, opacity: 0 }));
  const phoneScreen = new Mesh(track(new PlaneGeometry(0.7, 1.43)), phoneScreenMat);
  phoneScreen.position.z = 0.037;
  phone.add(phoneScreen);
  phone.rotation.set(-0.08, -0.45, 0);
  device.add(phone);

  let mascot: Sprite | null = null;
  let mascotMat: SpriteMaterial | null = null;
  const shadowMat = track(new MeshBasicMaterial({ map: track(softDot('rgba(0,0,0,0.75)')), transparent: true, opacity: 0, depthWrite: false }));
  const contactShadow = new Mesh(track(new PlaneGeometry(1.2, 0.5)), shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  scene.add(contactShadow);
  if (opts.mascotUrl) {
    try {
      const mt = track(await new TextureLoader().loadAsync(opts.mascotUrl));
      mt.colorSpace = SRGBColorSpace;
      mascotMat = track(new SpriteMaterial({ map: mt, transparent: true, opacity: 0, depthWrite: false }));
      mascot = new Sprite(mascotMat);
      const h = 1.55;
      mascot.scale.set(h * (732 / 1046), h, 1);
      mascot.center.set(0.5, 0);
      scene.add(mascot);
    } catch {
      mascot = null;
    }
  }

  /* ---------------- câmara ---------------- */
  // x, y, z da câmara; tx, ty, tz do ponto para onde olha.
  const desktopCam = createCinematicTimeline([
    { at: 0, state: { x: 0.6, y: 1.7, z: 6.6, tx: 0.1, ty: 0.85, tz: 0 } },
    { at: 0.1, state: { x: 1.2, y: 1.5, z: 5.6, tx: 0, ty: 0.85, tz: 0 } },
    { at: 0.2, state: { x: 2.1, y: 1.8, z: 6.4, tx: 0.3, ty: 0.8, tz: 0 } },
    { at: 0.3, state: { x: 0.6, y: -0.9, z: 4.4, tx: 0, ty: -1.2, tz: 0 } },
    { at: 0.42, state: { x: -1.4, y: -2.2, z: 7.0, tx: 0, ty: -2.4, tz: 0 } },
    { at: 0.56, state: { x: C.x + 1.4, y: C.y + 1.2, z: C.z + 8.6, tx: C.x, ty: C.y + 0.6, tz: C.z } },
    { at: 0.7, state: { x: C.x + 0.4, y: NET_Y + 0.2, z: C.z + 7.6, tx: C.x + 0.9, ty: NET_Y + 0.1, tz: C.z + 1 } },
    { at: 0.84, state: { x: 1.8, y: -3.6, z: 8.0, tx: 0, ty: -4.4, tz: 0 } },
    { at: 1, state: { x: 1.0, y: -3.6, z: 9.4, tx: 0.35, ty: -5.15, tz: 0 } },
  ]);
  const mobileCam = createCinematicTimeline([
    { at: 0, state: { x: 0.2, y: 1.9, z: 7.4, tx: 0.4, ty: 0.85, tz: 0 } },
    { at: 0.1, state: { x: 0.8, y: 1.7, z: 6.6, tx: 0.2, ty: 0.8, tz: 0 } },
    { at: 0.2, state: { x: 1.4, y: 1.7, z: 6.8, tx: 0.2, ty: 0.8, tz: 0 } },
    { at: 0.3, state: { x: 0.3, y: -0.9, z: 5.6, tx: 0, ty: -1.4, tz: 0 } },
    { at: 0.42, state: { x: -0.8, y: -2.4, z: 8.6, tx: 0, ty: -2.6, tz: 0 } },
    { at: 0.56, state: { x: C.x + 0.8, y: C.y + 1.2, z: C.z + 11, tx: C.x, ty: C.y + 0.8, tz: C.z } },
    { at: 0.7, state: { x: C.x, y: NET_Y + 0.6, z: C.z + 10, tx: C.x, ty: NET_Y + 0.4, tz: C.z + 1 } },
    { at: 0.84, state: { x: 0.8, y: -3.6, z: 10.5, tx: 0.3, ty: -4.6, tz: 0 } },
    { at: 1, state: { x: 0.6, y: -3.9, z: 10.2, tx: 0.5, ty: -5.1, tz: 0 } },
  ]);
  const camAt = mobile ? mobileCam : desktopCam;
  // Enquadramento: no desktop o assunto fica à direita do texto; no telemóvel, na metade de cima do ecrã.
  const DX = mobile ? 0 : 1.3;
  const DY = mobile ? 0.7 : 0;

  const bgStops: Array<[number, Color]> = [
    [0, new Color('#081a3e')],
    [0.2, new Color('#081a3e')],
    [0.3, new Color('#140e09')],
    [0.44, new Color('#100c08')],
    [0.58, new Color('#04102a')],
    [0.82, new Color('#061533')],
    [1, new Color('#081d45')],
  ];
  const bgAt = (p: number, out: Color) => {
    for (let i = 1; i < bgStops.length; i++) {
      if (p <= bgStops[i][0]) {
        const [a0, c0] = bgStops[i - 1];
        const [a1, c1] = bgStops[i];
        return out.copy(c0).lerp(c1, smoothstep((p - a0) / (a1 - a0)));
      }
    }
    return out.copy(bgStops[bgStops.length - 1][1]);
  };

  const resize = (w: number, h: number) => {
    renderer.setSize(Math.max(1, w), Math.max(1, h), false);
    camera.aspect = Math.max(1, w) / Math.max(1, h);
    camera.updateProjectionMatrix();
  };

  const tmp = new Vector3();
  const rootBrown = new Color('#d9c19a');
  const rootDark = new Color('#0d2236');
  const screenPos = new Vector3(0, FLOOR2 + 1.0, -0.9);

  const render = (pRaw: number) => {
    const p = Math.max(0, Math.min(1, pRaw));
    const cam = camAt(p);
    // no fim, um pouco mais de folga para o mascote não encostar ao texto
    const dx = mobile ? DX : DX + 0.35 * smoothstep(range(p, 0.86, 1));
    camera.position.set(cam.x - dx, cam.y - DY, cam.z);
    camera.lookAt(cam.tx - dx, cam.ty - DY, cam.tz);

    bgAt(p, bg);
    fog.color.copy(bg);
    fog.density = 0.035 + 0.05 * smoothstep(range(p, 0.24, 0.32)) * (1 - smoothstep(range(p, 0.5, 0.6)));

    // ---- 1. estúdio
    const studio = 1 - smoothstep(range(p, 0.22, 0.3));
    floor.visible = camera.position.y > 0.05 && studio > 0.01;
    halo.material.opacity = studio;
    bokeh.forEach((b) => (b.material.opacity = studio * 0.3));
    fruit2.visible = studio > 0.01;
    fruit2.position.set(1.55 + 1.4 * smoothstep(range(p, 0.08, 0.22)), 0.78 * 0.9, -1.5);
    leaves.visible = studio > 0.01;
    fruit.rotation.y = -0.5 - 0.6 * smoothstep(range(p, 0, 0.16));
    const late = p > 0.6;
    key.intensity = late ? 3.2 : 2.6 * (0.35 + 0.65 * studio);
    key.position.set(-4, (late ? FLOOR2 : 0) + 7, 5);
    key.target.position.set(0, late ? FLOOR2 : 0, 0);
    rim.intensity = late ? 30 * smoothstep(range(p, 0.84, 1)) : 40 * studio;
    rim.position.set(3.5, (late ? FLOOR2 : 0) + 3.5, -4.5);
    rim.target.position.set(0, (late ? FLOOR2 : 0) + 0.8, 0);

    // ---- 2. o fruto abre-se e o caroço desce à terra
    const open = smoothstep(range(p, 0.12, 0.22));
    const away = smoothstep(range(p, 0.21, 0.3));
    halfGroups[0].position.set(0.55 * open + 1.2 * away, 0.9 * away, 0.15 * open - 1.4 * away);
    halfGroups[0].rotation.set(0, 1.15 * open, -0.4 * away);
    halfGroups[1].position.set(-0.55 * open + 0.6 * away, 1.2 * away, 0.15 * open - 2.2 * away);
    halfGroups[1].rotation.set(0, -1.15 * open, 0.4 * away);
    halfGroups.forEach((g) => (g.visible = away < 0.999));
    caps.forEach((c) => (c.visible = open > 0.002));
    const descend = smoothstep(range(p, 0.22, 0.32));
    seed.position.set(0, (ROOT_ORIGIN.y + 0.15 - fruit.position.y) * descend, 0);
    seed.rotation.set(0.4 * descend, p * 3, 0);
    seed.visible = open > 0.02 && p < 0.62;
    warm.intensity = 9 * smoothstep(range(p, 0.22, 0.3)) * (1 - smoothstep(range(p, 0.48, 0.58)));
    warm.position.set(-1.6, SOIL_Y - 1.6, 2.6);

    const soil = smoothstep(range(p, 0.24, 0.32)) * (1 - smoothstep(range(p, 0.5, 0.62)));
    soilMat.opacity = soil;
    soilBack.visible = soil > 0.001;
    const dig = smoothstep(range(p, 0.44, 0.56)); // transformação digital
    dustMat.opacity = 0.5 * smoothstep(range(p, 0.24, 0.32)) * (1 - smoothstep(range(p, 0.78, 0.86)));
    dustMat.color.setRGB(0.79 - 0.6 * dig, 0.64 + 0.2 * dig, 0.42 + 0.2 * dig);

    // raízes: crescem entre 0.28 e 0.5; escurecem e ganham linhas de luz finas na transformação digital
    const gp = range(p, 0.28, 0.5) * maxEnd;
    const rootFade = 1 - smoothstep(range(p, 0.74, 0.84));
    roots.forEach((r) => {
      const local = Math.max(0, Math.min(1, (gp - r.start) / r.dur));
      const seg = Math.floor(r.segs * local);
      (r.mesh.geometry as BufferGeometry).setDrawRange(0, seg * r.radial * 6);
      r.mesh.visible = seg > 0 && rootFade > 0.01;
      (r.line.geometry as BufferGeometry).setDrawRange(0, seg * 4 * 6);
      r.line.visible = seg > 0 && dig > 0.01;
    });
    rootMat.color.copy(rootBrown).lerp(rootDark, dig);
    rootMat.roughness = 0.82 - 0.3 * dig;
    rootMat.opacity = rootFade;
    lineMat.opacity = 1.0 * dig * (1 - smoothstep(range(p, 0.76, 0.86)));

    // ---- 3. rede
    const net = smoothstep(range(p, 0.5, 0.6)) * (1 - smoothstep(range(p, 0.74, 0.84)));
    nodeMat.opacity = net;
    nodes.forEach((n, i) => n.scale.setScalar(0.08 + net * (0.16 + (i % 3) * 0.06)));
    linkMat.opacity = 0.75 * smoothstep(range(p, 0.54, 0.64)) * (1 - smoothstep(range(p, 0.74, 0.84)));
    pulseMat.opacity = dig * (1 - smoothstep(range(p, 0.76, 0.86)));
    for (let i = 0; i < pulseCount; i++) {
      const r = roots[(i * 5) % roots.length];
      const t = ((((p - 0.44) * 4 + i * 0.137) % 1) + 1) % 1;
      r.curve.getPointAt(t, tmp);
      pulsePos[i * 3] = tmp.x;
      pulsePos[i * 3 + 1] = tmp.y;
      pulsePos[i * 3 + 2] = tmp.z;
    }
    pulseGeo.attributes.position.needsUpdate = true;

    // ---- 4. interfaces: nascem nas pontas da rede (0.6–0.74) e juntam-se no ecrã (0.84–0.94)
    const gather = smoothstep(range(p, 0.8, 0.9));
    cards.forEach((c, i) => {
      const e = smoothstep(range(p, 0.6 + i * 0.015, 0.72 + i * 0.015));
      c.m.position.copy(c.from).lerp(c.to, e);
      c.m.position.y += Math.sin(p * 6 + i) * 0.04 * e;
      c.m.position.lerp(screenPos, gather);
      c.m.scale.setScalar((0.15 + 0.85 * e) * (1 - 0.75 * gather));
      c.m.rotation.set(0, -c.a * 0.9 * (1 - gather), 0);
      c.mat.opacity = e * (1 - smoothstep(range(p, 0.84, 0.9)));
      c.m.visible = c.mat.opacity > 0.01;
      c.m.renderOrder = 10 + i;
    });

    // ---- 5. crescimento: portátil, telemóvel e mascote
    const dev = smoothstep(range(p, 0.78, 0.88));
    device.visible = dev > 0.001;
    floor2.visible = dev > 0.001;
    floor2Mat.opacity = dev;
    device.position.set(0, FLOOR2 - 0.6 * (1 - dev), 0);
    lid.rotation.x = -1.35 * (1 - smoothstep(range(p, 0.82, 0.92))) - 0.22;
    screenMat.opacity = smoothstep(range(p, 0.88, 0.96));
    phoneScreenMat.opacity = smoothstep(range(p, 0.9, 0.98));
    phone.position.set(2.25, 0.82 + 0.5 * (1 - smoothstep(range(p, 0.86, 0.96))), 0.45);
    if (mascot && mascotMat) {
      const m = smoothstep(range(p, 0.92, 1));
      mascotMat.opacity = m;
      mascot.position.set(mobile ? -1.75 : -1.85, FLOOR2 + 0.02, 0.9);
      mascot.visible = m > 0.01;
      contactShadow.position.set(mascot.position.x, FLOOR2 + 0.01, 0.92);
      shadowMat.opacity = 0.55 * m;
    }

    renderer.render(scene, camera);
  };

  const dispose = () => {
    for (const d of disposables) d.dispose();
    renderer.dispose();
  };

  return { render, resize, dispose };
}
