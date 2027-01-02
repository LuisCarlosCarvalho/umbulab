import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Maximize, Minus, Plus, Server } from 'lucide-react';
import { SECTOR_KEYS, SECTOR_META, sectorTeam, whoIs } from './agentsMeta';
import type { OfficeState } from './officeApi';
import { heightAt, MASCOT, PLAN_H, PLAN_W, ROOMS, route, SERVER, SERVER_ROOM, SPACE_KEYS, SPACES, type SpaceKey } from './officePlan';
import { STATUS_DOT, STATUS_TEXT } from './officeUi';
import { drawing } from './Portrait';
import './officeMap.css';

interface View { x: number; y: number; k: number }
type Point = [number, number];
interface Body { at: Point; home: Point; space: SpaceKey | null; spot: number; until: number; anim: Animation | null; path: Point[]; started: number; speed: number }

interface Props {
  office: OfficeState;
  /** Setor, servidor ou área comum em destaque. */
  focus: string | null;
  picked: string | null;
  /** Largura tapada pelo painel da esquerda. */
  inset: number;
  onPick: (key: string) => void;
  onSpace: (key: SpaceKey) => void;
  onReset: () => void;
  onAway: (away: Record<string, SpaceKey>) => void;
}

const BASE = 120, SPEED = 95, MAX_AWAY = 8;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const place = ([x, y]: Point) => `translate(${x}px,${y}px) scale(${(heightAt(y) / BASE).toFixed(3)}) translate(-50%,-100%)`;
const areaOf = (key: string) => (key === SERVER ? SERVER_ROOM.area : ROOMS[key]?.area || SPACES[key as SpaceKey]?.area);

/** A sede ilustrada: cada agente na sua sala. Arrastar move, a roda ou dois dedos aproximam. */
export function OfficeMap({ office, focus, picked, inset, onPick, onSpace, onReset, onAway }: Props) {
  const host = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null);
  const view = useRef<View>({ x: 0, y: 0, k: 0 }), frame = useRef(0), free = useRef(true);
  const people = useRef(new Map<string, HTMLElement>()), bodies = useRef(new Map<string, Body>());
  const [sharp, setSharp] = useState(false);
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);

  // ---------------------------------------------------------------- câmara
  const paint = useCallback((v: View) => {
    const el = host.current, s = stage.current;
    if (!el || !s) return;
    const W = el.clientWidth, H = el.clientHeight, w = PLAN_W * v.k, h = PLAN_H * v.k, pad = 90;
    // Nunca deixa a planta fugir da tela.
    v.x = w < W ? clamp(v.x, -pad, W - w + pad) : clamp(v.x, W - w - pad, pad + inset);
    v.y = h < H ? clamp(v.y, -pad, H - h + pad) : clamp(v.y, H - h - pad, pad);
    view.current = v;
    s.style.transform = `translate(${v.x}px,${v.y}px) scale(${v.k})`;
    s.style.setProperty('--inv', String(1 / v.k));
  }, [inset]);
  const fit = useCallback((): View => {
    const W = host.current?.clientWidth || 1, H = host.current?.clientHeight || 1;
    // No celular a planta enche a altura e corre para os lados; no computador vê-se inteira.
    const k = W < 768 ? (H * 0.84) / PLAN_H : Math.min((W - 16) / PLAN_W, (H - 84) / PLAN_H);
    return { k, x: (W - PLAN_W * k) / 2, y: W < 768 ? H * 0.085 : Math.max(8, (H - 76 - PLAN_H * k) / 2) };
  }, []);
  const fly = useCallback((to: View) => {
    cancelAnimationFrame(frame.current);
    if (still || !view.current.k) { paint({ ...to }); return; }
    const from = { ...view.current }, t0 = performance.now();
    const step = (t: number) => {
      const p = clamp((t - t0) / 650, 0, 1), e = 1 - (1 - p) ** 3;
      paint({ x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, k: from.k + (to.k - from.k) * e });
      if (p < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }, [paint, still]);
  const aim = useCallback((): View => {
    const r = focus && areaOf(focus), el = host.current;
    if (!r || !el) return fit();
    const W = el.clientWidth - inset, H = el.clientHeight - 90, [x, y, w, h] = r;
    const k = clamp(Math.min((W * 0.84) / w, (H * 0.74) / (h + 30)), fit().k, 3.2);
    return { k, x: inset + W / 2 - (x + w / 2) * k, y: H / 2 - (y + h / 2) * k };
  }, [fit, focus, inset]);
  useEffect(() => { free.current = false; fly(aim()); }, [aim, fly]);
  useLayoutEffect(() => {
    if (!host.current) return;
    const o = new ResizeObserver(() => { if (!free.current) { cancelAnimationFrame(frame.current); paint(aim()); } });
    o.observe(host.current);
    return () => o.disconnect();
  }, [aim, paint]);
  const zoomAt = useCallback((f: number, px?: number, py?: number, smooth = false) => {
    const el = host.current;
    if (!el) return;
    const v = view.current, k = clamp(v.k * f, Math.min(fit().k, el.clientWidth / PLAN_W) * 0.9, 4), cx = px ?? inset + (el.clientWidth - inset) / 2, cy = py ?? el.clientHeight / 2;
    const to = { k, x: cx - ((cx - v.x) / v.k) * k, y: cy - ((cy - v.y) / v.k) * k };
    free.current = true;
    if (smooth) fly(to); else { cancelAnimationFrame(frame.current); paint(to); }
  }, [fit, fly, inset, paint]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const pts = new Map<number, Point>();
    let moved = 0;
    const at = (e: MouseEvent): Point => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoomAt(Math.exp(-clamp(e.deltaY, -120, 120) * 0.0022), ...at(e)); };
    const down = (e: PointerEvent) => { if (e.button) return; if (!pts.size) moved = 0; pts.set(e.pointerId, at(e)); };
    const move = (e: PointerEvent) => {
      const old = pts.get(e.pointerId);
      if (!old) return;
      const now = at(e), other = [...pts].find(([id]) => id !== e.pointerId)?.[1];
      moved += Math.hypot(now[0] - old[0], now[1] - old[1]);
      if (moved < 6) return;
      pts.set(e.pointerId, now);
      if (!el.hasPointerCapture(e.pointerId)) el.setPointerCapture(e.pointerId);
      free.current = true;
      cancelAnimationFrame(frame.current);
      const v = view.current;
      if (other) {
        const d0 = Math.hypot(old[0] - other[0], old[1] - other[1]), d1 = Math.hypot(now[0] - other[0], now[1] - other[1]);
        zoomAt(d1 / Math.max(1, d0), (now[0] + other[0]) / 2, (now[1] + other[1]) / 2);
      } else paint({ k: v.k, x: v.x + now[0] - old[0], y: v.y + now[1] - old[1] });
    };
    const up = (e: PointerEvent) => { pts.delete(e.pointerId); };
    // Arrastar não pode abrir a sala que estava debaixo do dedo.
    const click = (e: MouseEvent) => { if (moved >= 6 && e.detail) { e.stopPropagation(); e.preventDefault(); } moved = 0; };
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('click', click, true);
    // Com o teclado, a planta vai até à etiqueta escolhida; o navegador não pode deslocar a moldura.
    const unscroll = () => { el.scrollLeft = 0; el.scrollTop = 0; };
    const reach = (e: FocusEvent) => {
      unscroll();
      const t = e.target as HTMLElement, r = t.getBoundingClientRect(), h = el.getBoundingClientRect();
      if (!stage.current?.contains(t) || !t.matches(':focus-visible') || (r.left > h.left + inset && r.right < h.right && r.top > h.top && r.bottom < h.bottom)) return;
      const v = view.current;
      free.current = true;
      fly({ k: v.k, x: v.x + h.left + inset + (h.width - inset) / 2 - (r.left + r.width / 2), y: v.y + h.top + h.height / 2 - (r.top + r.height / 2) });
    };
    el.addEventListener('scroll', unscroll); el.addEventListener('focusin', reach);
    return () => { el.removeEventListener('wheel', wheel); el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); el.removeEventListener('click', click, true); el.removeEventListener('scroll', unscroll); el.removeEventListener('focusin', reach); cancelAnimationFrame(frame.current); };
  }, [fly, inset, paint, zoomAt]);

  // ---------------------------------------------------------------- pessoas
  const seats = useMemo(() => {
    const m = new Map<string, Point>();
    for (const k of SECTOR_KEYS) sectorTeam(office, k).forEach((a, i) => { const s = ROOMS[k].seats; m.set(a.key, s[i % s.length]); });
    return m;
  }, [office]);
  const now = useRef({ office, focus, onAway });
  now.current = { office, focus, onAway };

  const walk = useCallback((key: string, path: Point[], speed = SPEED) => {
    const el = people.current.get(key), b = bodies.current.get(key);
    if (!el || !b) return;
    b.anim?.cancel();
    const end = path[path.length - 1];
    const lens = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1])), total = lens.reduce((a, c) => a + c, 0);
    b.at = end;
    el.style.transform = place(end);
    if (still || total < 2) { el.style.zIndex = String(Math.round(end[1])); return; }
    let sum = 0;
    const offsets = [0, ...lens.map((l) => (sum += l) / total)];
    const duration = (total / speed) * 1000;
    b.path = path; b.speed = speed; b.started = performance.now();
    el.style.zIndex = String(Math.round(Math.max(...path.map((p) => p[1]))));
    el.classList.add('is-walking');
    b.anim = el.animate(path.map((p, i) => ({ transform: place(p), offset: Math.min(1, offsets[i]) })), { duration, easing: 'linear' });
    b.anim.onfinish = () => { b.anim = null; el.classList.remove('is-walking'); el.style.zIndex = String(Math.round(end[1])); };
  }, [still]);
  /** Onde a pessoa está agora, mesmo a meio do caminho, e o que já percorreu. */
  const whereIs = useCallback((b: Body): Point[] => {
    if (!b.anim) return [b.at];
    let left = ((performance.now() - b.started) / 1000) * b.speed;
    const done: Point[] = [b.path[0]];
    for (let i = 1; i < b.path.length; i++) {
      const a = b.path[i - 1], p = b.path[i], l = Math.hypot(p[0] - a[0], p[1] - a[1]);
      if (left < l) { const t = left / l; return [...done, [a[0] + (p[0] - a[0]) * t, a[1] + (p[1] - a[1]) * t]]; }
      left -= l; done.push(p);
    }
    return [b.at];
  }, []);
  const tell = useCallback(() => {
    const away: Record<string, SpaceKey> = {};
    for (const [k, b] of bodies.current) if (b.space) away[k] = b.space;
    now.current.onAway(away);
  }, []);
  const goHome = useCallback((key: string, hurry = false) => {
    const b = bodies.current.get(key);
    if (!b?.space) return;
    const walked = whereIs(b);
    const back = b.anim ? walked.reverse() : route(b.home, b.space, b.at).reverse();
    b.space = null;
    walk(key, back, hurry ? SPEED * 5 : SPEED);
  }, [walk, whereIs]);
  /** Só passeia quem não tem trabalho, e nunca quem está na sala que se está a ver. */
  const mayRest = useCallback((key: string) => {
    const a = now.current.office.agents.find((x) => x.key === key);
    return Boolean(a && a.status === 'free' && a.sector !== 's01' && a.sector !== now.current.focus);
  }, []);
  const rest = useCallback((instant: boolean) => {
    const all = [...bodies.current], away = all.filter(([, b]) => b.space);
    if (away.length >= MAX_AWAY) return false;
    const spots = SPACE_KEYS.flatMap((s) => SPACES[s].spots.map((_, i) => [s, i] as const)).filter(([s, i]) => !away.some(([, b]) => b.space === s && b.spot === i));
    const sectorAway = (key: string) => { const sec = now.current.office.agents.find((a) => a.key === key)?.sector; return away.some(([k]) => now.current.office.agents.find((a) => a.key === k)?.sector === sec); };
    // De cada setor sai uma pessoa de cada vez: a sala nunca fica vazia.
    const can = all.filter(([k, b]) => !b.space && !b.anim && mayRest(k) && !sectorAway(k));
    if (!spots.length || !can.length) return false;
    const [key, b] = can[Math.floor(Math.random() * can.length)], [space, spot] = spots[Math.floor(Math.random() * spots.length)], to = SPACES[space].spots[spot];
    b.space = space; b.spot = spot; b.until = Date.now() + 45_000 + Math.random() * 45_000;
    walk(key, instant ? [to] : route(b.home, space, to));
    return true;
  }, [mayRest, walk]);

  useLayoutEffect(() => {
    for (const [key, home] of seats) {
      const b = bodies.current.get(key);
      if (b) { b.home = home; continue; }
      bodies.current.set(key, { at: home, home, space: null, spot: 0, until: 0, anim: null, path: [home], started: 0, speed: SPEED });
      walk(key, [home]);
    }
  }, [seats, walk]);
  useEffect(() => {
    if (still) return;
    for (let i = 0; i < 6; i++) rest(true);
    tell();
    const id = window.setInterval(() => {
      if (document.hidden) return;
      const due = [...bodies.current].find(([, b]) => b.space && !b.anim && b.until < Date.now());
      if (due) goHome(due[0]); else if (!rest(false)) return;
      tell();
    }, 7000);
    return () => window.clearInterval(id);
  }, [goHome, rest, still, tell]);
  // Quem recebe trabalho, ou é da sala aberta, volta à sua mesa.
  useEffect(() => {
    const back = [...bodies.current].filter(([k, b]) => b.space && !mayRest(k));
    back.forEach(([k]) => goHome(k, true));
    if (back.length) tell();
  }, [office, focus, goHome, mayRest, tell]);

  const names = office.config.names, vps = office.worker.online, lit = focus && areaOf(focus);
  return (
    <div ref={host} className="office-map absolute inset-0 touch-none select-none overflow-hidden" data-testid="planta" data-focus={focus ? '' : undefined}>
      <div ref={stage} className="absolute left-0 top-0 origin-top-left" style={{ width: PLAN_W, height: PLAN_H }}>
        <img src="/agentes/planta/sede-m.webp" alt="" draggable={false} className="absolute inset-0 h-full w-full" />
        <img src="/agentes/planta/sede.webp" alt="Sede virtual da UmbuLab vista de cima, com as salas dos setores em volta de um umbuzeiro" draggable={false} onLoad={() => setSharp(true)} className={`absolute inset-0 h-full w-full transition-opacity duration-500 ${sharp ? '' : 'opacity-0'}`} />
        <i className="office-glow office-glow-tree" /><i className="office-glow office-glow-arcade" /><i className="office-glow office-glow-cafe" />
        {/* As luzes dos servidores acendem quando a VPS está mesmo ligada. */}
        <i className={vps ? 'office-racks is-on' : 'office-racks'} />

        {/* Tocar no chão de uma sala abre-a. Para teclado e leitor de tela há as etiquetas. */}
        {SECTOR_KEYS.map((k) => { const [x, y, w, h] = ROOMS[k].area; return <div key={k} aria-hidden="true" onClick={() => onPick(k)} className="office-room" style={{ left: x, top: y, width: w, height: h, '--c': SECTOR_META[k].color } as React.CSSProperties} />; })}
        {SPACE_KEYS.map((k) => { const [x, y, w, h] = SPACES[k].area; return <div key={k} aria-hidden="true" onClick={() => onSpace(k)} className="office-room" style={{ left: x, top: y, width: w, height: h, '--c': SPACES[k].color } as React.CSSProperties} />; })}
        {lit && <i aria-hidden="true" className="office-spot" style={{ left: lit[0] - 6, top: lit[1] - 6, width: lit[2] + 12, height: lit[3] + 12 }} />}

        <button type="button" tabIndex={-1} onClick={() => onSpace('recepcao')} aria-label="Mascote da UmbuLab na recepção" className="office-person" style={{ transform: place(MASCOT), zIndex: MASCOT[1] }}><span className="office-body" style={{ animationDelay: '-1.3s' }}><img src="/brand/umbulab-mascote.webp" alt="" draggable={false} /></span></button>

        {office.agents.map((a, i) => {
          const near = focus === a.sector && a.sector !== 's01', called = names[a.key] || a.name, busy = a.status === 'working' || a.status === 'review';
          return (
            <button key={a.key} type="button" data-agent={a.key} tabIndex={near ? 0 : -1} ref={(n) => { if (n) people.current.set(a.key, n); else people.current.delete(a.key); }} onClick={() => onPick(a.key)}
              aria-label={`${called}: ${STATUS_TEXT[a.status]}`} className={`office-person is-${a.status} ${near ? 'is-near' : ''} ${picked === a.key ? 'is-picked' : ''}`} style={{ '--c': SECTOR_META[a.sector].color } as React.CSSProperties}>
              <span className="office-body" style={{ animationDelay: `${-(i % 9) * 0.43}s` }}><img src={drawing(a.key, 'small')} alt="" draggable={false} /></span>
              {busy && <span className="office-bubble">{a.status === 'review' ? '!' : <><i /><i /><i /></>}</span>}
              <span className="office-name"><span className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[a.status]}`} /><span className="truncate">{called}</span></span>
            </button>
          );
        })}

        {SECTOR_KEYS.map((k) => {
          const w = whoIs(office, k), [x, y] = ROOMS[k].label, busy = w.status === 'working' || w.status === 'review';
          return <button key={k} type="button" onClick={() => onPick(k)} aria-label={`${k === 's01' && names['ul-operacoes'] ? `${names['ul-operacoes']}, ` : ''}${w.role}: ${STATUS_TEXT[w.status]}`} className={`office-label ${focus === k ? 'is-on' : ''}`} style={{ left: x, top: y, '--c': w.meta.color } as React.CSSProperties}>
            <span className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[w.status]}`} />{k === 's01' ? names['ul-operacoes'] || 'Operações' : w.meta.short}{busy && <em>{w.status === 'review' ? 'Espera por você' : w.doing || 'Trabalhando'}</em>}</button>;
        })}
        <button type="button" onClick={() => onPick(SERVER)} aria-label={`VPS 24 h: ${vps ? 'Ligada' : office.worker.paired ? 'Sem sinal' : 'Por instalar'}`} className={`office-label ${focus === SERVER ? 'is-on' : ''}`} style={{ left: SERVER_ROOM.label[0], top: SERVER_ROOM.label[1], '--c': '#7DD3FC' } as React.CSSProperties}><Server size={12} /> VPS {vps ? 'ligada' : office.worker.paired ? 'sem sinal' : 'por instalar'}</button>
        {SPACE_KEYS.map((k) => <button key={k} type="button" onClick={() => onSpace(k)} className={`office-label is-space ${focus === k ? 'is-on' : ''}`} style={{ left: SPACES[k].label[0], top: SPACES[k].label[1], '--c': SPACES[k].color } as React.CSSProperties}>{SPACES[k].name}</button>)}
      </div>

      <div className="absolute bottom-24 right-3 z-10 flex flex-col gap-1.5 lg:bottom-4" role="group" aria-label="Câmera">
        {([['Aproximar', Plus, () => zoomAt(1.45, undefined, undefined, true)], ['Afastar', Minus, () => zoomAt(1 / 1.45, undefined, undefined, true)], ['Ver tudo', Maximize, () => { onReset(); free.current = false; fly(fit()); }]] as Array<[string, React.ElementType, () => void]>).map(([label, Icon, fn]) => (
          <button key={label} type="button" title={label} aria-label={label} onClick={fn} className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#081022]/90 text-slate-300 ring-1 ring-white/10 hover:bg-[#15233f] hover:text-white"><Icon size={17} /></button>
        ))}
      </div>
    </div>
  );
}
