/**
 * Cena 3D da Home — "Da semente ao site".
 *
 * Um umbu (o fruto da marca) cai na terra, cria raízes de luz (dados e estratégia), o tronco sobe e as
 * folhas transformam-se nas camadas de um site, que se arrumam até formar a página final.
 * Tudo é geometria procedural (sem modelos externos): carrega rápido e não depende de licenças de terceiros.
 *
 * Controlo determinístico: render(p) desenha SEMPRE o mesmo quadro para o mesmo p (0..1), em qualquer direção.
 * Sem animações automáticas em paralelo: só se desenha quando o progresso muda.
 */
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Fog,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  RepeatWrapping,
  Scene,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  Texture,
  TextureLoader,
  TubeGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import { createCinematicTimeline, range, smoothstep } from './cinematicTimeline';

/* Cores oficiais (Home): azul Brasil, verde, amarelo, verde do umbu. Nunca vermelho. */
const BLUE = '#002776';
const NAVY = '#0A1F44';
const GREEN = '#009C3B';
const YELLOW = '#FFDF00';
const UMBU = '#8CC63F';

export interface UmbuSceneOptions {
  mobile: boolean;
  mascotUrl?: string;
}

export interface UmbuSceneHandle {
  render: (p: number) => void;
  resize: (w: number, h: number) => void;
  dispose: () => void;
}

/** Gerador pseudo-aleatório com semente: as raízes são sempre iguais (quadros reproduzíveis). */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/* ------------------------------------------------------------------ texturas desenhadas em canvas */
function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

const SERIF = "'Instrument Serif', Georgia, serif";
const SANS = "'Inter Tight', 'Plus Jakarta Sans', system-ui, sans-serif";

/** Camadas do site que nasce da árvore. Conteúdo genérico da própria UmbuLab, sem métricas inventadas. */
function panelTextures() {
  const header = canvasTexture(1024, 120, (c) => {
    c.fillStyle = '#ffffff';
    roundRect(c, 0, 0, 1024, 120, 28);
    c.fill();
    c.fillStyle = UMBU;
    c.beginPath();
    c.arc(70, 60, 26, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = NAVY;
    c.font = `700 44px ${SANS}`;
    c.fillText('Umbu', 112, 76);
    c.fillStyle = GREEN;
    c.fillText('Lab', 222, 76);
    c.fillStyle = '#3A4A66';
    c.font = `500 28px ${SANS}`;
    ['Serviços', 'Portfólio', 'Contato'].forEach((t, i) => c.fillText(t, 560 + i * 150, 72));
  });
  const hero = canvasTexture(1024, 560, (c) => {
    const g = c.createLinearGradient(0, 0, 1024, 560);
    g.addColorStop(0, BLUE);
    g.addColorStop(1, '#00379e');
    c.fillStyle = g;
    roundRect(c, 0, 0, 1024, 560, 34);
    c.fill();
    c.strokeStyle = 'rgba(255,223,0,0.55)';
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(700, 0);
    c.lineTo(1024, 320);
    c.stroke();
    c.fillStyle = '#ffffff';
    c.font = `400 104px ${SERIF}`;
    c.fillText('O seu negócio,', 64, 220);
    c.fillStyle = YELLOW;
    c.font = `italic 400 104px ${SERIF}`;
    c.fillText('com raízes.', 64, 330);
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.font = `400 30px ${SANS}`;
    c.fillText('Site rápido, encontrado no Google e feito para vender.', 64, 400);
    c.fillStyle = YELLOW;
    roundRect(c, 64, 446, 300, 72, 12);
    c.fill();
    c.fillStyle = BLUE;
    c.font = `700 30px ${SANS}`;
    c.fillText('Pedir proposta →', 92, 493);
  });
  const card = (title: string, line: string, accent: string) =>
    canvasTexture(512, 400, (c) => {
      c.fillStyle = '#ffffff';
      roundRect(c, 0, 0, 512, 400, 30);
      c.fill();
      c.fillStyle = accent;
      roundRect(c, 40, 44, 72, 72, 18);
      c.fill();
      c.fillStyle = NAVY;
      c.font = `400 64px ${SERIF}`;
      c.fillText(title, 40, 200);
      c.fillStyle = '#3A4A66';
      c.font = `400 28px ${SANS}`;
      c.fillText(line, 40, 252);
      c.fillStyle = 'rgba(10,31,68,0.12)';
      roundRect(c, 40, 300, 300, 16, 8);
      c.fill();
      roundRect(c, 40, 334, 220, 16, 8);
      c.fill();
    });
  const footer = canvasTexture(1024, 150, (c) => {
    c.fillStyle = YELLOW;
    roundRect(c, 0, 0, 1024, 150, 28);
    c.fill();
    c.fillStyle = BLUE;
    c.font = `italic 400 76px ${SERIF}`;
    c.fillText('Vamos conversar →', 56, 100);
  });
  return {
    header,
    hero,
    cards: [card('Sites', 'Rápidos e responsivos', GREEN), card('SEO', 'Encontrado no Google', BLUE), card('Tráfego', 'Google e Meta Ads', YELLOW)],
    footer,
  };
}

function chipTexture(label: string, bg: string, fg: string) {
  return canvasTexture(384, 120, (c) => {
    c.fillStyle = bg;
    roundRect(c, 0, 0, 384, 120, 60);
    c.fill();
    c.fillStyle = fg;
    c.font = `600 46px ${SANS}`;
    c.textAlign = 'center';
    c.fillText(label, 192, 76);
  });
}

function glowTexture(inner: string, outer: string) {
  return canvasTexture(256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
  });
}

function soilTexture() {
  return canvasTexture(512, 512, (c) => {
    c.fillStyle = '#0d2a1c';
    c.fillRect(0, 0, 512, 512);
    c.strokeStyle = 'rgba(140,198,63,0.18)';
    c.lineWidth = 2;
    for (let i = 0; i <= 512; i += 32) {
      c.beginPath();
      c.moveTo(i, 0);
      c.lineTo(i, 512);
      c.stroke();
      c.beginPath();
      c.moveTo(0, i);
      c.lineTo(512, i);
      c.stroke();
    }
  });
}

/* ------------------------------------------------------------------ cena */
export async function createUmbuScene(canvas: HTMLCanvasElement, opts: UmbuSceneOptions): Promise<UmbuSceneHandle> {
  // Fontes das texturas: esperar que estejam prontas para não desenhar com a fonte de recurso.
  try {
    await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]);
  } catch {
    /* segue com a fonte do sistema */
  }

  const renderer = new WebGLRenderer({ canvas, antialias: !opts.mobile, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.mobile ? 1.25 : 1.75));
  renderer.outputColorSpace = SRGBColorSpace;

  const scene = new Scene();
  const sky = new Color(BLUE);
  const underground = new Color('#04140f');
  const clear = new Color();
  scene.fog = new Fog(BLUE, 14, 34);

  const camera = new PerspectiveCamera(opts.mobile ? 58 : 42, 1, 0.1, 120);

  /* Luz: céu azul + sol amarelo + brilho verde das raízes. */
  const hemi = new HemisphereLight('#bcd3ff', '#0d2a1c', 1.1);
  scene.add(hemi);
  const sun = new DirectionalLight('#fff4c2', 2.4);
  sun.position.set(-6, 10, 8);
  scene.add(sun);
  const rootLight = new PointLight(UMBU, 0, 14, 1.6);
  rootLight.position.set(0, -3, 1.5);
  scene.add(rootLight);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(x: T) => {
    disposables.push(x);
    return x;
  };

  /* Sol ao fundo (disco com brilho). */
  const sunGlow = new Sprite(track(new SpriteMaterial({ map: track(glowTexture('rgba(255,223,0,0.95)', 'rgba(255,223,0,0)')), depthWrite: false, fog: false })));
  sunGlow.position.set(-7, 6.5, -18);
  sunGlow.scale.setScalar(13);
  scene.add(sunGlow);

  /* Estrelas/partículas: dão profundidade ao céu e ao subsolo quando a câmara se move. */
  const starCount = opts.mobile ? 260 : 600;
  const rand = rng(7);
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    starPos[i * 3] = (rand() - 0.5) * 50;
    starPos[i * 3 + 1] = -12 + rand() * 30;
    starPos[i * 3 + 2] = -20 + rand() * 26;
  }
  const starGeo = track(new BufferGeometry());
  starGeo.setAttribute('position', new BufferAttribute(starPos, 3));
  const starMat = track(new PointsMaterial({ color: YELLOW, size: opts.mobile ? 0.06 : 0.05, transparent: true, opacity: 0.7, depthWrite: false, blending: AdditiveBlending }));
  scene.add(new Points(starGeo, starMat));

  /* Chão: superfície vista de cima (grelha clara) e por baixo (terra com grelha de dados). */
  const groundMat = track(new MeshBasicMaterial({ map: track(soilTexture()), side: DoubleSide, transparent: true, opacity: 0.92 }));
  (groundMat.map as Texture).repeat.set(6, 6);
  (groundMat.map as Texture).wrapS = (groundMat.map as Texture).wrapT = RepeatWrapping;
  const ground = new Mesh(track(new PlaneGeometry(60, 60)), groundMat);
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  /* Horizonte: uma faixa verde (o sertão) que separa céu e terra no plano aberto. */
  const horizon = new Mesh(track(new PlaneGeometry(80, 6)), track(new MeshBasicMaterial({ color: GREEN, transparent: true, opacity: 0.55, fog: true })));
  horizon.position.set(0, 0.4, -22);
  scene.add(horizon);

  /* O umbu: esfera com folhas, como no logótipo. */
  const fruit = new Group();
  const fruitBody = new Mesh(track(new SphereGeometry(1, 64, 48)), track(new MeshStandardMaterial({ color: UMBU, roughness: 0.42, metalness: 0.05, emissive: '#1d3a08', emissiveIntensity: 0.25 })));
  fruit.add(fruitBody);
  const stem = new Mesh(track(new CylinderGeometry(0.05, 0.07, 0.42, 12)), track(new MeshStandardMaterial({ color: '#6b4a22', roughness: 0.8 })));
  stem.position.y = 1.08;
  fruit.add(stem);
  const leafShape = new Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.42, 0.18, 0.9, 0);
  leafShape.quadraticCurveTo(0.42, -0.2, 0, 0);
  const leafGeo = track(new ShapeGeometry(leafShape, 16));
  const leafMat = track(new MeshStandardMaterial({ color: '#3f9b2e', roughness: 0.55, side: DoubleSide }));
  const leafA = new Mesh(leafGeo, leafMat);
  leafA.position.set(0.02, 1.25, 0);
  leafA.rotation.set(0.3, 0.2, 0.55);
  const leafB = new Mesh(leafGeo, leafMat);
  leafB.position.set(-0.02, 1.22, 0);
  leafB.rotation.set(-0.2, -0.3, Math.PI - 0.5);
  fruit.add(leafA, leafB);
  scene.add(fruit);

  /* Raízes de luz: ramificações que descem e se abrem como uma rede (diagnóstico, dados, SEO). */
  const roots: Array<{ mesh: Mesh; total: number; start: number; node: Mesh }> = [];
  const rootRand = rng(42);
  const rootCount = opts.mobile ? 18 : 34;
  const rootMatA = track(new MeshBasicMaterial({ color: YELLOW, transparent: true, opacity: 0.95, blending: AdditiveBlending, depthWrite: false }));
  const rootMatB = track(new MeshBasicMaterial({ color: UMBU, transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false }));
  const nodeGeo = track(new SphereGeometry(0.09, 12, 10));
  const nodeMat = track(new MeshBasicMaterial({ color: '#ffffff' }));
  for (let i = 0; i < rootCount; i++) {
    const ang = (i / rootCount) * Math.PI * 2 + rootRand() * 0.4;
    const reach = 2.2 + rootRand() * 4.2;
    const depth = 2.5 + rootRand() * 5.5;
    const pts: Vector3[] = [new Vector3(0, -0.05, 0)];
    const segs = 5;
    for (let s = 1; s <= segs; s++) {
      const t = s / segs;
      const wob = (rootRand() - 0.5) * 0.9;
      pts.push(new Vector3(Math.cos(ang + wob * 0.4) * reach * t, -depth * Math.pow(t, 0.8), Math.sin(ang + wob * 0.4) * reach * t * 0.8));
    }
    const curve = new CatmullRomCurve3(pts);
    const geo = track(new TubeGeometry(curve, 48, 0.025 + rootRand() * 0.03, 6, false));
    const total = geo.index ? geo.index.count : 0;
    geo.setDrawRange(0, 0);
    const mesh = new Mesh(geo, i % 3 === 0 ? rootMatA : rootMatB);
    const node = new Mesh(nodeGeo, nodeMat);
    node.position.copy(pts[pts.length - 1]);
    node.scale.setScalar(0);
    scene.add(mesh, node);
    roots.push({ mesh, total, start: rootRand() * 0.35, node });
  }

  /* Tronco de luz: as raízes juntam-se e sobem até ao site. */
  const trunkCurve = new CatmullRomCurve3([new Vector3(0, -2.5, 0), new Vector3(0.15, 0, 0), new Vector3(-0.1, 2.0, 0), new Vector3(0, 3.6, 0)]);
  const trunkGeo = track(new TubeGeometry(trunkCurve, 64, 0.16, 12, false));
  const trunkTotal = trunkGeo.index ? trunkGeo.index.count : 0;
  trunkGeo.setDrawRange(0, 0);
  const trunkMat = track(new MeshStandardMaterial({ color: GREEN, emissive: GREEN, emissiveIntensity: 0.9, roughness: 0.4, transparent: true }));
  const trunk = new Mesh(trunkGeo, trunkMat);
  scene.add(trunk);

  /* O site: camadas que vêm espalhadas (folhas) e se arrumam numa página; depois juntam-se num ecrã. */
  const tex = panelTextures();
  Object.values(tex)
    .flat()
    .forEach((t) => track(t as Texture));
  type Panel = { mesh: Mesh; from: Vector3; to: Vector3; fromRot: Vector3; depth: number };
  const panels: Panel[] = [];
  const site = new Group();
  site.position.set(0, 5.2, 0);
  scene.add(site);
  const panelRand = rng(99);
  const addPanel = (t: Texture, w: number, h: number, to: Vector3, depth: number) => {
    const mat = track(new MeshBasicMaterial({ map: t, transparent: true, side: DoubleSide, toneMapped: false }));
    const mesh = new Mesh(track(new PlaneGeometry(w, h)), mat);
    const from = new Vector3((panelRand() - 0.5) * 9, -4.5 + panelRand() * 3, (panelRand() - 0.5) * 5);
    const fromRot = new Vector3((panelRand() - 0.5) * 2.4, (panelRand() - 0.5) * 2.4, (panelRand() - 0.5) * 1.6);
    site.add(mesh);
    panels.push({ mesh, from, to, fromRot, depth });
  };
  const W = 6.4;
  addPanel(tex.header, W, W * (120 / 1024), new Vector3(0, 2.05, 0), 2);
  addPanel(tex.hero, W, W * (560 / 1024), new Vector3(0, 0.15, 0), 1);
  const cw = (W - 0.3) / 3;
  tex.cards.forEach((t, i) => addPanel(t, cw, cw * (400 / 512), new Vector3(-W / 2 + cw / 2 + i * (cw + 0.15), -2.4, 0), 3 + i * 0.5));
  addPanel(tex.footer, W, W * (150 / 1024), new Vector3(0, -3.75, 0), 4.5);

  /* Fundo do "ecrã" final: aparece quando as camadas se juntam. */
  const frame = new Mesh(track(new PlaneGeometry(W + 0.5, 6.9)), track(new MeshBasicMaterial({ color: '#f4f7fb', transparent: true, opacity: 0, side: DoubleSide })));
  frame.position.set(0, -0.8, -0.05);
  site.add(frame);

  /* Etiquetas que orbitam o site no capítulo do crescimento. */
  const chips = [
    { t: chipTexture('SEO', GREEN, '#ffffff'), pos: new Vector3(-3.5, 2.4, 1.2) },
    { t: chipTexture('Google Ads', '#ffffff', BLUE), pos: new Vector3(3.9, 0.6, 1.6) },
    { t: chipTexture('Meta Ads', YELLOW, BLUE), pos: new Vector3(-3.4, -3.1, 2.0) },
    { t: chipTexture('IA', BLUE, YELLOW), pos: new Vector3(3.8, -2.6, 1.0) },
  ].map(({ t, pos }) => {
    track(t);
    const mat = track(new SpriteMaterial({ map: t, transparent: true, opacity: 0, depthWrite: false }));
    const s = new Sprite(mat);
    s.scale.set(1.9, 0.6, 1);
    s.position.copy(pos);
    site.add(s);
    return { s, mat, pos };
  });

  /* Mascote da UmbuLab: aparece no fim a acenar ao visitante (plano 2D integrado na cena). */
  let mascot: Sprite | null = null;
  let mascotMat: SpriteMaterial | null = null;
  if (opts.mascotUrl) {
    try {
      const mt = track(await new TextureLoader().loadAsync(opts.mascotUrl));
      mt.colorSpace = SRGBColorSpace;
      mascotMat = track(new SpriteMaterial({ map: mt, transparent: true, opacity: 0, depthWrite: false }));
      mascot = new Sprite(mascotMat);
      mascot.scale.set(1.7, 1.7 * (1046 / 732), 1);
      site.add(mascot);
    } catch {
      mascot = null; // a cena funciona sem o mascote
    }
  }

  /* Câmara: keyframes do storyboard (ver comentário no componente CinematicStory). */
  const desktopCam = createCinematicTimeline([
    { at: 0, state: { x: -1.6, y: 2.6, z: 11, tx: -1.2, ty: 2.0, tz: 0 } },
    { at: 0.16, state: { x: 0.4, y: 1.4, z: 7.5, tx: 0, ty: 0.2, tz: 0 } },
    { at: 0.3, state: { x: 1.4, y: -2.4, z: 7.6, tx: 0, ty: -3.4, tz: 0 } },
    { at: 0.46, state: { x: -2.6, y: -2.6, z: 7.4, tx: 0, ty: 0.8, tz: 0 } },
    { at: 0.62, state: { x: -5.0, y: 4.0, z: 10.6, tx: 0, ty: 4.4, tz: 0 } },
    { at: 0.8, state: { x: 4.2, y: 6.0, z: 11.8, tx: 0, ty: 4.4, tz: 0 } },
    { at: 1, state: { x: 0.6, y: 4.6, z: 12.6, tx: 0, ty: 4.4, tz: 0 } },
  ]);
  const mobileCam = createCinematicTimeline([
    { at: 0, state: { x: 0, y: 3.4, z: 11.5, tx: 0, ty: 3.2, tz: 0 } },
    { at: 0.16, state: { x: 0.2, y: 1.6, z: 8.5, tx: 0, ty: 0.6, tz: 0 } },
    { at: 0.3, state: { x: 0.6, y: -2.4, z: 9.5, tx: 0, ty: -3.2, tz: 0 } },
    { at: 0.46, state: { x: -2.4, y: -0.6, z: 8.8, tx: 0, ty: 1.0, tz: 0 } },
    { at: 0.62, state: { x: -3.8, y: 5.0, z: 14.5, tx: 0, ty: 4.6, tz: 0 } },
    { at: 0.8, state: { x: 3.6, y: 6.0, z: 15, tx: 0, ty: 4.6, tz: 0 } },
    { at: 1, state: { x: 0, y: 4.6, z: 16.5, tx: 0, ty: 4.4, tz: 0 } },
  ]);
  const camAt = opts.mobile ? mobileCam : desktopCam;
  const tmp = new Vector3();

  let width = 1;
  let height = 1;
  const resize = (w: number, h: number) => {
    width = Math.max(1, w);
    height = Math.max(1, h);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };

  const render = (pRaw: number) => {
    const p = Math.max(0, Math.min(1, pRaw));
    const cam = camAt(p);
    const dx = opts.mobile ? 0 : 2.4;
    const dy = opts.mobile ? 2.3 : 0;
    camera.position.set(cam.x - dx, cam.y - dy, cam.z);
    camera.lookAt(cam.tx - dx, cam.ty - dy, cam.tz);

    // Céu → subsolo → céu: a cor de fundo e o nevoeiro acompanham a câmara.
    const below = smoothstep(range(cam.y, 0.6, -1.4));
    clear.copy(sky).lerp(underground, below);
    renderer.setClearColor(clear, 1);
    (scene.fog as Fog).color.copy(clear);
    groundMat.opacity = 0.92 - 0.35 * below;
    sunGlow.material.opacity = 1 - below;
    horizon.material.opacity = 0.55 * (1 - below);
    starMat.opacity = 0.35 + 0.45 * below;

    // 1) O umbu flutua no céu, cai e enterra-se como semente (0 → 0.22).
    const fall = smoothstep(range(p, 0.03, 0.15));
    const sink = smoothstep(range(p, 0.13, 0.21));
    fruit.position.set((opts.mobile ? 0 : 0.6) * (1 - fall), (opts.mobile ? 4.4 : 2.4) * (1 - fall) + 1.0 * (1 - sink) * fall - 1.1 * sink, 0);
    fruit.rotation.set(0.25 * fall, -0.6 + 2.4 * p, 0.12 * (1 - fall));
    fruit.scale.setScalar(Math.max(0.0001, (opts.mobile ? 1.15 : 1.35) * (1 - 0.82 * sink)));
    fruit.visible = sink < 0.999;

    // 2) Raízes de luz (0.2 → 0.44); 3) tronco sobe (0.38 → 0.56).
    const rootP = range(p, 0.14, 0.36);
    rootLight.intensity = 6 * smoothstep(range(p, 0.13, 0.25)) * (1 - 0.6 * smoothstep(range(p, 0.6, 0.75)));
    for (const r of roots) {
      const local = smoothstep(range(rootP, r.start, Math.min(1, r.start + 0.65)));
      const n = Math.floor((r.total * local) / 3) * 3;
      (r.mesh.geometry as BufferGeometry).setDrawRange(0, n);
      r.node.scale.setScalar(local * 0.6);
    }
    const trunkP = smoothstep(range(p, 0.3, 0.5));
    trunkGeo.setDrawRange(0, Math.floor((trunkTotal * trunkP) / 3) * 3);

    // 4) As folhas viram camadas do site e arrumam-se (0.46 → 0.7), com profundidade explodida.
    const build = smoothstep(range(p, 0.42, 0.66));
    // 5) No fim as camadas juntam-se num único ecrã (0.82 → 0.97).
    const collapse = smoothstep(range(p, 0.82, 0.97));
    for (const pn of panels) {
      const explode = pn.depth * 0.55 * (1 - collapse);
      tmp.copy(pn.from).lerp(pn.to, build);
      // + pn.depth * 0.012: separação mínima entre camadas para não haver cintilação quando se juntam.
      pn.mesh.position.set(tmp.x, tmp.y, tmp.z + explode * build + pn.depth * 0.012);
      pn.mesh.rotation.set(pn.fromRot.x * (1 - build), pn.fromRot.y * (1 - build) + 0.12 * (1 - collapse) * build, pn.fromRot.z * (1 - build));
      const s = 0.25 + 0.75 * smoothstep(range(p, 0.4, 0.56));
      pn.mesh.scale.setScalar(s);
      (pn.mesh.material as MeshBasicMaterial).opacity = smoothstep(range(p, 0.4, 0.5));
    }
    (frame.material as MeshBasicMaterial).opacity = collapse;
    // O tronco recolhe-se para trás do ecrã final: não atravessa o site pronto.
    trunkMat.opacity = 1 - collapse;
    trunk.visible = collapse < 0.99;
    site.rotation.y = -0.18 * (1 - collapse) * build;

    const chipP = smoothstep(range(p, 0.62, 0.74)) * (1 - smoothstep(range(p, 0.84, 0.94)));
    chips.forEach(({ s, mat, pos }, i) => {
      mat.opacity = chipP;
      s.position.set(pos.x * (0.6 + 0.4 * chipP), pos.y + Math.sin(p * 9 + i) * 0.12, pos.z);
    });

    if (mascot && mascotMat) {
      const m = smoothstep(range(p, 0.86, 0.98));
      mascotMat.opacity = m;
      mascot.position.set(3.1, -3.4 + 0.5 * m, 1.6);
      if (opts.mobile) mascot.position.set(2.5, 2.2 + 0.4 * m, 1.4);
    }

    renderer.render(scene, camera);
  };

  const dispose = () => {
    for (const d of disposables) d.dispose();
    renderer.dispose();
  };

  return { render, resize, dispose };
}
