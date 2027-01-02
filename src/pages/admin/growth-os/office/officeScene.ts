/**
 * Cena 3D da planta dos agentes (three.js, carregada só quando a planta abre).
 *
 * Nove salas à volta do palco do Diretor, mais a sala de servidores que mostra o estado da VPS.
 * A cena só desenha: textos e botões são HTML por cima, posicionados por `onLayout`.
 */
import {
  ACESFilmicToneMapping, AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, CircleGeometry, Color,
  CylinderGeometry, DirectionalLight, DoubleSide, Fog, Group, HemisphereLight, IcosahedronGeometry, InstancedMesh, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Points, PointsMaterial, QuadraticBezierCurve3,
  Raycaster, RingGeometry, Scene, SphereGeometry, SRGBColorSpace, TextureLoader, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget, HalfFloatType,
  type BufferGeometry as Geo, type Material, type Texture,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export type RoomStatus = 'free' | 'working' | 'review' | 'paused';
export interface SceneRoom {
  /** Quem trabalha na sala: uma mesa para cada um. */
  people?: string[]; key: string; label: string; color: string }
export interface OfficeSceneOptions {
  rooms: SceneRoom[]; // 13 salas, pela ordem dos lugares
  centerKey: string;
  serverKey: string;
  mascotUrl: string;
  logoUrl: string;
  reducedMotion: boolean;
  onPick: (key: string | null) => void;
  onLayout: (key: string, x: number, y: number, scale: number, visible: boolean) => void;
}
export interface OfficeScene {
  setStatus: (key: string, status: RoomStatus) => void;
  /** Estado de uma pessoa: só quem trabalha se mexe. */
  setPerson: (key: string, status: RoomStatus) => void;
  focus: (key: string | null) => void;
  zoom: (dir: 1 | -1) => void;
  rotate: (dir: 1 | -1) => void;
  dispose: () => void;
}

const SIZE = 7;
const H = 3.1;
/** Lugares: 5 atrás, 3 ao lado do palco, 5 à frente + servidores. */
const SLOTS: Array<[number, number]> = [[-17.6, -9.6], [-8.8, -9.6], [0, -9.6], [8.8, -9.6], [17.6, -9.6], [-17.6, 0], [-8.8, 0], [8.8, 0], [-17.6, 9.6], [-8.8, 9.6], [0, 9.6], [8.8, 9.6], [17.6, 9.6], [17.6, 0]];
/** Mesas por número de agentes: [x, z] e escala. */
const SEATS: Record<number, { s: number; at: Array<[number, number]> }> = {
  1: { s: 1, at: [[0, -0.6]] }, 2: { s: 1, at: [[-1.6, -0.6], [1.6, -0.6]] }, 3: { s: 0.92, at: [[-1.6, -1.1], [1.6, -1.1], [-1.6, 1.5]] },
  4: { s: 0.92, at: [[-1.6, -1.1], [1.6, -1.1], [-1.6, 1.5], [1.6, 1.5]] }, 6: { s: 0.8, at: [[-2.15, -1.1], [0, -1.1], [2.15, -1.1], [-2.15, 1.4], [0, 1.4], [2.15, 1.4]] },
};
const HOME_POS = new Vector3(11, 35, 35);
const HOME_TARGET = new Vector3(-1.2, 0, 1.6);

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): CanvasTexture {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  draw(el.getContext('2d') as CanvasRenderingContext2D);
  const t = new CanvasTexture(el);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Ecrãs: gráficos, texto ou peças, conforme a sala. */
function screenTexture(color: string, variant: number): CanvasTexture {
  return canvasTexture(256, 160, (c) => {
    c.fillStyle = '#07101f';
    c.fillRect(0, 0, 256, 160);
    c.fillStyle = color;
    c.globalAlpha = 0.9;
    c.fillRect(14, 12, 74, 8);
    c.globalAlpha = 0.55;
    if (variant % 3 === 0) for (let i = 0; i < 9; i++) c.fillRect(16 + i * 25, 144 - (24 + ((i * 37 + variant * 19) % 80)), 15, 24 + ((i * 37 + variant * 19) % 80));
    else if (variant % 3 === 1) for (let i = 0; i < 8; i++) c.fillRect(14, 36 + i * 14, 90 + ((i * 53 + variant * 31) % 130), 6);
    else for (let i = 0; i < 6; i++) c.fillRect(14 + (i % 3) * 78, 34 + Math.floor(i / 3) * 58, 70, 50);
    c.globalAlpha = 1;
    c.strokeStyle = '#ffffff';
    c.lineWidth = 3;
    c.beginPath();
    for (let i = 0; i < 9; i++) c.lineTo(14 + i * 28, 118 - ((i * 29 + variant * 41) % 62));
    if (variant % 3 === 0) c.stroke();
  });
}

function signTexture(label: string, color: string): CanvasTexture {
  return canvasTexture(1024, 256, (c) => {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    let size = 120;
    const font = () => `800 ${size}px "Plus Jakarta Sans", "Inter Tight", system-ui, sans-serif`;
    c.font = font();
    while (c.measureText(label).width > 960 && size > 50) { size -= 4; c.font = font(); }
    c.shadowColor = color;
    c.shadowBlur = 34;
    c.fillStyle = color;
    c.fillText(label, 512, 128);
    c.shadowBlur = 0;
    c.fillStyle = 'rgba(255,255,255,.88)';
    c.fillText(label, 512, 128);
  });
}

export function createOfficeScene(canvas: HTMLCanvasElement, host: HTMLElement, opts: OfficeSceneOptions): OfficeScene {
  const renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new Scene();
  scene.background = new Color('#050a14');
  scene.fog = new Fog('#050a14', 58, 112);
  const pmrem = new PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.32;

  const camera = new PerspectiveCamera(32, 1, 1, 200);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = 1.18;
  controls.minDistance = 13;
  controls.maxDistance = 84;
  controls.target.copy(HOME_TARGET);

  scene.add(new HemisphereLight('#b9d4ff', '#0a1220', 0.55));
  const sun = new DirectionalLight('#fff1d6', 1.9);
  sun.position.set(-16, 30, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 25, bottom: -25, near: 4, far: 80 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);

  const trash: Array<{ dispose: () => void }> = [env, pmrem];
  const keep = <T extends { dispose: () => void }>(x: T): T => { trash.push(x); return x; };
  const geo = {
    floor: keep(new RoundedBoxGeometry(SIZE, 0.28, SIZE, 3, 0.12)),
    slat: keep(new BoxGeometry(0.15, H, 0.1)),
    wall: keep(new BoxGeometry(SIZE, H, 0.08)),
    glass: keep(new BoxGeometry(0.06, 1, 1)),
    top: keep(new RoundedBoxGeometry(2.3, 0.1, 1.05, 2, 0.04)),
    leg: keep(new BoxGeometry(0.08, 0.72, 0.9)),
    monitor: keep(new RoundedBoxGeometry(0.98, 0.62, 0.05, 2, 0.02)),
    screen: keep(new PlaneGeometry(0.9, 0.54)),
    stand: keep(new BoxGeometry(0.08, 0.24, 0.08)),
    seat: keep(new RoundedBoxGeometry(0.66, 0.12, 0.62, 2, 0.05)),
    back: keep(new RoundedBoxGeometry(0.64, 0.8, 0.1, 2, 0.05)),
    post: keep(new CylinderGeometry(0.05, 0.05, 0.42, 8)),
    body: keep(new CapsuleGeometry(0.25, 0.42, 6, 14)),
    head: keep(new SphereGeometry(0.2, 20, 16)),
    pot: keep(new CylinderGeometry(0.26, 0.19, 0.42, 16)),
    leaf: keep(new IcosahedronGeometry(0.3, 1)),
    sofa: keep(new RoundedBoxGeometry(2, 0.44, 0.8, 3, 0.12)),
    sofaBack: keep(new RoundedBoxGeometry(2, 0.62, 0.22, 3, 0.1)),
    table: keep(new CylinderGeometry(0.5, 0.5, 0.07, 28)),
    sign: keep(new PlaneGeometry(6, 1.5)),
    hit: keep(new BoxGeometry(SIZE, H, SIZE)),
  };
  const std = (color: string, roughness = 0.6, metalness = 0) => keep(new MeshStandardMaterial({ color, roughness, metalness }));
  const mat = {
    floor: std('#1b2434', 0.42, 0.1), wood: std('#8a5f3c', 0.62), wallBack: std('#2a1d14', 0.8), desk: std('#d9c3a3', 0.5), dark: std('#151b27', 0.45, 0.4),
    chair: std('#2b3547', 0.7), pot: std('#e8e4dc', 0.7), leaf: std('#2f7d3b', 0.8), skinA: std('#e0ac85', 0.7), skinB: std('#8d5a3c', 0.7), skinC: std('#c68863', 0.7), sofa: std('#33425c', 0.85),
    glass: keep(new MeshStandardMaterial({ color: '#a9d4ff', roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.11, depthWrite: false, side: DoubleSide })),
  };
  const shadowed = (m: Mesh, cast = true) => { m.castShadow = cast; m.receiveShadow = true; return m; };
  const mesh = (g: Geo, m: Material, x: number, y: number, z: number, parent: Object3D, cast = true) => {
    const o = shadowed(new Mesh(g, m), cast);
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };

  // Chão geral: pedra escura com juntas discretas.
  const tiles = keep(canvasTexture(512, 512, (c) => {
    c.fillStyle = '#0b1322';
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(160,190,235,${Math.random() * 0.035})`; c.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 22, 1); }
    c.strokeStyle = 'rgba(120,160,220,.16)';
    c.lineWidth = 2;
    c.strokeRect(0, 0, 512, 512);
  }));
  tiles.wrapS = tiles.wrapT = 1000;
  tiles.repeat.set(62, 62);
  const ground = new Mesh(keep(new PlaneGeometry(260, 260)), keep(new MeshStandardMaterial({ map: tiles, color: '#8fa3c4', roughness: 0.55, metalness: 0.1, envMapIntensity: 0.35 })));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  interface Room { key: string; anchor: Vector3; center: Vector3; color: Color; neon: MeshBasicMaterial; screens: Array<{ m: MeshBasicMaterial; seat: number }>; sign: MeshBasicMaterial; people: Array<{ key: string; o: Object3D; anchor: Vector3; status: RoomStatus }>; status: RoomStatus; level: number; stream?: { curve: QuadraticBezierCurve3; points: Points; mat: PointsMaterial; offsets: number[] } }
  const rooms = new Map<string, Room>();
  const hits: Mesh[] = [];
  const slatCount = Math.floor(SIZE / 0.28);
  const slats = new InstancedMesh(geo.slat, mat.wood, slatCount * SLOTS.length);
  slats.castShadow = slats.receiveShadow = true;
  scene.add(slats);
  const dummy = new Object3D();

  function person(parent: Object3D, x: number, z: number, rotY: number, shirt: Material, skin: Material): Object3D {
    const g = new Group();
    mesh(geo.body, shirt, 0, 0.98, 0, g);
    mesh(geo.head, skin, 0, 1.56, 0, g);
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    parent.add(g);
    return g;
  }
  function desk(parent: Object3D, x: number, z: number, screens: MeshBasicMaterial[]): void {
    const g = new Group();
    g.position.set(x, 0.14, z);
    parent.add(g);
    mesh(geo.top, mat.desk, 0, 0.76, 0, g);
    mesh(geo.leg, mat.dark, -1.05, 0.38, 0, g);
    mesh(geo.leg, mat.dark, 1.05, 0.38, 0, g);
    screens.forEach((s, i) => {
      const mx = (i - (screens.length - 1) / 2) * 1.05;
      mesh(geo.stand, mat.dark, mx, 0.92, 0.22, g);
      // O ecrã fica virado para a câmara, para se ver a equipa a trabalhar.
      const m = mesh(geo.monitor, mat.dark, mx, 1.28, 0.22, g);
      m.rotation.x = -0.06;
      const p = new Mesh(geo.screen, s);
      p.position.set(0, 0, 0.032);
      m.add(p);
    });
  }
  function chair(parent: Object3D, x: number, z: number): void {
    mesh(geo.post, mat.dark, x, 0.36, z, parent);
    mesh(geo.seat, mat.chair, x, 0.6, z, parent);
    mesh(geo.back, mat.chair, x, 1.04, z - 0.32, parent);
  }
  function plant(parent: Object3D, x: number, z: number, s = 1): void {
    const g = new Group();
    g.position.set(x, 0.14, z);
    g.scale.setScalar(s);
    parent.add(g);
    mesh(geo.pot, mat.pot, 0, 0.21, 0, g);
    [[0, 0.72, 0, 1], [0.2, 0.95, 0.06, 0.8], [-0.18, 1, -0.08, 0.85], [0.02, 1.22, 0.04, 0.7]].forEach(([a, b, c, k]) => mesh(geo.leaf, mat.leaf, a, b, c, g).scale.setScalar(k));
  }

  const all: SceneRoom[] = [...opts.rooms, { key: opts.serverKey, label: 'Servidor 24 h', color: '#7DD3FC' }];
  all.forEach((def, idx) => {
    const [x, z] = SLOTS[idx];
    const server = def.key === opts.serverKey;
    const g = new Group();
    g.position.set(x, 0, z);
    scene.add(g);
    const color = new Color(def.color);
    mesh(geo.floor, mat.floor, 0, 0, 0, g, false);

    // Parede do fundo em ripas de madeira, com o nome da sala em néon.
    mesh(geo.wall, mat.wallBack, 0, H / 2 + 0.14, -SIZE / 2 + 0.06, g);
    for (let i = 0; i < slatCount; i++) {
      dummy.position.set(x - SIZE / 2 + 0.18 + i * 0.28, H / 2 + 0.14, z - SIZE / 2 + 0.15);
      dummy.updateMatrix();
      slats.setMatrixAt(idx * slatCount + i, dummy.matrix);
    }
    const sign = keep(new MeshBasicMaterial({ map: keep(signTexture(def.label, def.color)), transparent: true, depthWrite: false }));
    const s = new Mesh(geo.sign, sign);
    s.position.set(0, 2.25, -SIZE / 2 + 0.24);
    g.add(s);

    // Vidros laterais e frente baixa.
    for (const side of [-1, 1]) {
      const w = new Mesh(geo.glass, mat.glass);
      w.scale.set(1, H * 0.72, SIZE - 0.2);
      w.position.set((side * (SIZE - 0.1)) / 2, (H * 0.72) / 2 + 0.14, 0);
      g.add(w);
    }
    for (const side of [-1, 1]) {
      const w = new Mesh(geo.glass, mat.glass);
      w.scale.set(1, 0.9, 2.3);
      w.rotation.y = Math.PI / 2;
      w.position.set(side * 2.25, 0.59, SIZE / 2 - 0.08);
      g.add(w);
    }

    // Contorno de néon: muda com o estado da sala.
    const neon = keep(new MeshBasicMaterial({ color, toneMapped: false }));
    const bar = keep(new BoxGeometry(SIZE, 0.05, 0.05));
    for (const [bx, by, bz, ry] of [[0, 0.17, SIZE / 2, 0], [0, 0.17, -SIZE / 2, 0], [SIZE / 2, 0.17, 0, Math.PI / 2], [-SIZE / 2, 0.17, 0, Math.PI / 2], [0, H + 0.16, -SIZE / 2 + 0.1, 0]]) {
      const b = new Mesh(bar, neon);
      b.position.set(bx, by, bz);
      b.rotation.y = ry;
      g.add(b);
    }

    const screens: Room['screens'] = [];
    const newScreen = (seat = -1) => { const m = keep(new MeshBasicMaterial({ map: keep(screenTexture(def.color, idx * 3 + screens.length)) })); screens.push({ m, seat }); return m; };
    const people: Room['people'] = [];
    if (server) {
      const rack = keep(new RoundedBoxGeometry(1.2, 2.3, 0.9, 2, 0.05));
      const led = keep(new PlaneGeometry(1, 0.1));
      for (let i = 0; i < 4; i++) {
        const rx = -2.25 + i * 1.5;
        mesh(rack, mat.dark, rx, 1.3, -2.1, g);
        for (let k = 0; k < 7; k++) { const l = new Mesh(led, newScreen()); l.position.set(rx, 0.55 + k * 0.27, -1.64); g.add(l); }
      }
      desk(g, 0, 1, [newScreen(), newScreen()]);
      chair(g, 0, 0.05);
    } else {
      const shirt = keep(new MeshStandardMaterial({ color: color.clone().lerp(new Color('#101827'), 0.35), roughness: 0.75 }));
      const skins = [mat.skinA, mat.skinB, mat.skinC];
      const staff = def.people || [], count = staff.length;
      const plan = SEATS[count] || SEATS[count > 4 ? 6 : 4];
      staff.slice(0, plan.at.length).forEach((who, i) => {
        const [dx, dz] = plan.at[i];
        const seat = new Group();
        seat.position.set(dx, 0, dz);
        seat.scale.setScalar(plan.s);
        g.add(seat);
        desk(seat, 0, 0, count > 2 ? [newScreen(i)] : [newScreen(i), newScreen(i)]);
        chair(seat, 0, -0.95);
        people.push({ key: who, o: person(seat, 0, -0.9, 0, shirt, skins[(idx + i) % 3]), anchor: new Vector3(x + dx, 2.2 * plan.s, z + dz - 0.9), status: 'free' });
      });
      if (count <= 2) {
        mesh(geo.sofa, mat.sofa, -1.5, 0.4, 2.3, g);
        mesh(geo.sofaBack, mat.sofa, -1.5, 0.78, 2.65, g);
        mesh(geo.table, mat.desk, 0.6, 0.5, 2, g);
      } else if (count === 3) {
        mesh(geo.table, mat.desk, 1.5, 0.86, 1.6, g).scale.setScalar(1.3);
        mesh(geo.post, mat.dark, 1.5, 0.5, 1.6, g).scale.set(1.4, 1.7, 1.4);
      }
      if (count < 6) plant(g, 2.95, 2.85, 0.95);
      plant(g, -3, -2.85, 0.8);
    }
    const hit = new Mesh(geo.hit, keep(new MeshBasicMaterial({ visible: false })));
    hit.position.set(0, H / 2, 0);
    hit.userData.key = def.key;
    g.add(hit);
    hits.push(hit);
    rooms.set(def.key, { key: def.key, anchor: new Vector3(x, 4.55, z - SIZE / 2), center: new Vector3(x, 0.6, z), color, neon, screens, sign, people, status: 'free', level: 1 });
  });

  // Palco central do Diretor.
  const stage = new Group();
  scene.add(stage);
  const marble = keep(canvasTexture(1024, 1024, (c) => {
    c.fillStyle = '#c9d2e0';
    c.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 26; i++) {
      c.strokeStyle = `rgba(90,110,145,${0.08 + Math.random() * 0.16})`;
      c.lineWidth = 1 + Math.random() * 4;
      c.beginPath();
      let px = Math.random() * 1024, py = Math.random() * 1024;
      c.moveTo(px, py);
      for (let k = 0; k < 7; k++) c.quadraticCurveTo(px + (Math.random() - 0.5) * 200, py + (Math.random() - 0.5) * 200, (px += (Math.random() - 0.3) * 260), (py += (Math.random() - 0.3) * 260));
      c.stroke();
    }
  }));
  const step = (r: number, y: number, h: number, m: Material) => mesh(keep(new CylinderGeometry(r, r, h, 72)), m, 0, y, 0, stage);
  step(5, 0.12, 0.24, mat.dark);
  step(4.5, 0.36, 0.26, keep(new MeshStandardMaterial({ map: marble, roughness: 0.22, metalness: 0.05 })));
  const gold = keep(new MeshBasicMaterial({ color: '#FFDF00', toneMapped: false }));
  const green = keep(new MeshBasicMaterial({ color: '#00C04B', toneMapped: false }));
  for (const [r, m, y] of [[5.02, green, 0.26], [4.52, gold, 0.5]] as Array<[number, MeshBasicMaterial, number]>) {
    const ring = new Mesh(keep(new RingGeometry(r - 0.06, r + 0.02, 96)), m);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = y;
    stage.add(ring);
  }
  const loader = new TextureLoader();
  let disposed = false;
  const billboards: Mesh[] = [];
  function picture(url: string, height: number, place: (m: Mesh) => void): void {
    loader.load(url, (t: Texture) => {
      if (disposed) { t.dispose(); return; }
      keep(t).colorSpace = SRGBColorSpace;
      t.anisotropy = 8;
      const img = t.image as HTMLImageElement;
      const m = new Mesh(keep(new PlaneGeometry((height * img.width) / img.height, height)), keep(new MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.05, toneMapped: false })));
      place(m);
      stage.add(m);
      dirty = 3;
    });
  }
  picture(opts.mascotUrl, 3.9, (m) => { m.position.set(0, 2.42, 0.1); billboards.push(m); });
  // Secretária curva do Diretor, com o logotipo à frente.
  const counter = mesh(keep(new CylinderGeometry(2.5, 2.5, 0.95, 48, 1, true, -0.72, 1.44)), keep(new MeshStandardMaterial({ color: '#0d2a57', roughness: 0.35, metalness: 0.2, side: DoubleSide })), 0, 0.97, 0.2, stage);
  counter.castShadow = true;
  mesh(keep(new RingGeometry(2.1, 2.6, 48, 1, -Math.PI / 2 - 0.74, 1.48)), mat.desk, 0, 1.46, 0.2, stage).rotation.x = -Math.PI / 2;
  (mat.desk as MeshStandardMaterial).side = DoubleSide;
  picture(opts.logoUrl, 0.62, (m) => m.position.set(0, 0.98, 2.74));
  const centerHit = new Mesh(keep(new CylinderGeometry(4.6, 4.6, 4.4, 24)), keep(new MeshBasicMaterial({ visible: false })));
  centerHit.position.y = 2.2;
  centerHit.userData.key = opts.centerKey;
  stage.add(centerHit);
  hits.push(centerHit);
  rooms.set(opts.centerKey, { key: opts.centerKey, anchor: new Vector3(0, 5.3, 0), center: new Vector3(0, 1.2, 0), color: new Color('#FFDF00'), neon: gold, screens: [], sign: green, people: [], status: 'free', level: 1 });

  // Fluxos de luz no chão entre cada sala e o Diretor.
  const dot = keep(canvasTexture(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,.5)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  }));
  const PER = 46;
  for (const room of rooms.values()) {
    if (room.key === opts.centerKey) continue;
    const from = room.center.clone().setY(0.22);
    const dir = from.clone().setY(0).normalize();
    // Sai pela face da sala virada ao palco.
    from.x -= Math.sign(Math.round(from.x)) * (Math.abs(room.center.z) < 1 ? SIZE / 2 : 1.2);
    from.z -= Math.sign(Math.round(from.z)) * (SIZE / 2);
    const to = dir.multiplyScalar(5.05).setY(0.3);
    const mid = new Vector3((from.x + to.x) / 2 + (to.z - from.z) * 0.12, 0.24, from.z * 0.62 + to.z * 0.38);
    const curve = new QuadraticBezierCurve3(from, mid, to);
    const g = keep(new BufferGeometry());
    g.setAttribute('position', new BufferAttribute(new Float32Array(PER * 3), 3));
    const m = keep(new PointsMaterial({ color: room.color, map: dot, size: 0.34, transparent: true, opacity: 0.4, depthWrite: false, blending: AdditiveBlending, toneMapped: false }));
    const points = new Points(g, m);
    points.frustumCulled = false;
    scene.add(points);
    room.stream = { curve, points, mat: m, offsets: Array.from({ length: PER }, (_, i) => i / PER + Math.random() * 0.012) };
  }
  // Halo do palco.
  const halo = new Mesh(keep(new CircleGeometry(8.4, 48)), keep(new MeshBasicMaterial({ map: dot, color: '#1f6fd6', transparent: true, opacity: 0.32, depthWrite: false, blending: AdditiveBlending })));
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.03;
  scene.add(halo);

  // Pós-processamento: só um brilho contido no néon.
  const target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new Vector2(4, 4), 0.55, 0.6, 0.86);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ------------------------------------------------------------------ câmara
  let fit = 1;
  let goal: { pos: Vector3; target: Vector3 } | null = null;
  let touched = false;
  let focused: string | null = null;
  const home = () => ({ pos: HOME_TARGET.clone().add(HOME_POS.clone().sub(HOME_TARGET).multiplyScalar(fit)), target: HOME_TARGET.clone() });
  controls.addEventListener('start', () => { goal = null; touched = true; });

  let width = 1, height = 1, dirty = 3;
  let dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  function resize(): void {
    width = Math.max(1, host.clientWidth);
    height = Math.max(1, host.clientHeight);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    composer.setPixelRatio(dpr);
    composer.setSize(width, height);
    bloom.resolution.set(width / 2, height / 2);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    fit = Math.min(1.75, Math.max(1.16, 1.95 / camera.aspect));
    if (!touched && !goal) { const h = home(); camera.position.copy(h.pos); controls.target.copy(h.target); }
    dirty = 3;
  }
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();
  renderer.shadowMap.needsUpdate = true;

  // ------------------------------------------------------------------ cliques
  const ray = new Raycaster();
  const ndc = new Vector2();
  const at = (e: PointerEvent): string | null => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return (ray.intersectObjects(hits, false)[0]?.object.userData.key as string) || null;
  };
  let down: [number, number] | null = null;
  const onDown = (e: PointerEvent) => { down = [e.clientX, e.clientY]; };
  const onUp = (e: PointerEvent) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) opts.onPick(at(e)); down = null; };
  const onMove = (e: PointerEvent) => { if (!down && e.pointerType === 'mouse') canvas.style.cursor = at(e) ? 'pointer' : 'grab'; };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointermove', onMove);

  // ------------------------------------------------------------------ ciclo
  const LEVEL: Record<RoomStatus, number> = { free: 0.72, working: 1.55, review: 1.15, paused: 0.1 };
  const AMBER = new Color('#FFB300');
  const v = new Vector3();
  const c = new Color();
  const clockStart = performance.now();
  let raf = 0, last = clockStart, slow = 0;
  function frame(now: number): void {
    raf = requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    // Placa lenta: baixa a resolução em vez de engasgar.
    if (now - last > 42) slow++; else slow = Math.max(0, slow - 0.5);
    if (slow > 50 && dpr > 0.9) { dpr = Math.max(0.85, dpr * 0.75); slow = 0; resize(); }
    last = now;
    const t = opts.reducedMotion ? 0 : (now - clockStart) / 1000;
    if (goal) {
      const k = opts.reducedMotion ? 1 : 1 - Math.exp(-dt * 4.2);
      camera.position.lerp(goal.pos, k);
      controls.target.lerp(goal.target, k);
      if (camera.position.distanceTo(goal.pos) < 0.02) goal = null;
      dirty = 2;
    }
    if (controls.update()) dirty = 2;

    for (const room of rooms.values()) {
      const pulse = room.status === 'working' ? 0.18 * Math.sin(t * 4) : room.status === 'review' ? 0.28 * Math.sin(t * 2.2) : 0;
      const want = LEVEL[room.status] + pulse;
      if (Math.abs(room.level - want) > 0.004) dirty = Math.max(dirty, 1);
      room.level += (want - room.level) * (opts.reducedMotion ? 1 : Math.min(1, dt * 6));
      const center = room.key === opts.centerKey;
      room.neon.color.copy(room.status === 'review' ? AMBER : room.color).multiplyScalar(room.level * 1.25);
      if (!center) room.sign.color.setScalar(Math.min(1.25, 0.25 + room.level * 0.75));
      room.screens.forEach(({ m: s, seat }, i) => {
        const at = room.people[seat]?.status || room.status;
        const flick = at === 'working' ? 0.16 * Math.sin(t * 7 + i * 2.1) : 0;
        s.color.copy(c.setScalar(Math.max(0.04, Math.min(1.5, (at === 'working' ? 1.35 : Math.min(room.level, 0.8)) * 0.9 + flick))));
      });
      room.people.forEach((p, i) => {
        const on = p.status === 'working';
        p.o.visible = p.status !== 'paused';
        p.o.position.y = on ? Math.abs(Math.sin(t * 5 + i * 1.7)) * 0.05 : 0;
        p.o.rotation.x = on ? 0.1 + Math.sin(t * 5 + i) * 0.04 : 0.02;
      });
      const st = room.stream;
      if (st) {
        const busy = room.status === 'working' || room.status === 'review';
        const speed = busy ? 0.26 : 0.045;
        const pos = st.points.geometry.getAttribute('position') as BufferAttribute;
        for (let i = 0; i < PER; i++) {
          if (!opts.reducedMotion) st.offsets[i] = (st.offsets[i] + dt * speed) % 1;
          st.curve.getPoint(st.offsets[i], v);
          pos.setXYZ(i, v.x + Math.sin(i * 2.4) * 0.16, v.y + (busy ? Math.abs(Math.sin(i * 1.3 + t * 2)) * 0.22 : 0.02), v.z + Math.cos(i * 3.1) * 0.16);
        }
        pos.needsUpdate = true;
        st.mat.opacity = room.status === 'paused' ? 0.1 : busy ? 1 : 0.7;
        st.mat.size = busy ? 0.62 : 0.4;
      }
    }
    for (const b of billboards) b.rotation.y = Math.atan2(camera.position.x, camera.position.z) * 0.85;
    if (opts.reducedMotion && dirty <= 0) return;
    dirty--;
    composer.render();
    const place = (key: string, anchor: Vector3, show: boolean) => {
      v.copy(anchor).project(camera);
      const dist = camera.position.distanceTo(anchor);
      opts.onLayout(key, ((v.x + 1) / 2) * width, ((1 - v.y) / 2) * height, Math.min(1.15, Math.max(0.72, 46 / dist)), show && v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15);
    };
    for (const room of rooms.values()) {
      place(room.key, room.anchor, true);
      for (const p of room.people) place(p.key, p.anchor, focused === room.key);
    }
  }
  raf = requestAnimationFrame(frame);

  return {
    setStatus: (key, status) => { const r = rooms.get(key); if (r && r.status !== status) { r.status = status; dirty = 30; } },
    setPerson: (key, status) => { for (const r of rooms.values()) for (const p of r.people) if (p.key === key && p.status !== status) { p.status = status; dirty = 30; } },
    focus: (key) => {
      const r = key ? rooms.get(key) : null;
      touched = Boolean(r);
      focused = r ? r.key : null;
      if (!r) { goal = home(); return; }
      const tgt = r.center.clone().setY(1.2);
      goal = { target: tgt, pos: tgt.clone().add(new Vector3(7, 9.5, 15).multiplyScalar(r.key === opts.centerKey ? 1.25 : 1)) };
    },
    zoom: (dir) => {
      touched = true;
      const d = camera.position.clone().sub(controls.target);
      d.setLength(Math.min(controls.maxDistance, Math.max(controls.minDistance, d.length() * (dir > 0 ? 0.78 : 1.28))));
      goal = { target: controls.target.clone(), pos: controls.target.clone().add(d) };
    },
    rotate: (dir) => {
      touched = true;
      const d = camera.position.clone().sub(controls.target).applyAxisAngle(new Vector3(0, 1, 0), (dir * Math.PI) / 6);
      goal = { target: controls.target.clone(), pos: controls.target.clone().add(d) };
    },
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointermove', onMove);
      controls.dispose();
      slats.dispose();
      trash.forEach((x) => x.dispose());
      bloom.dispose();
      composer.dispose();
      target.dispose();
      renderer.dispose();
    },
  };
}
