/**
 * Amostrador determinístico de keyframes numéricos (adaptado de assets/cinematic-timeline.mjs da skill
 * UmbuLab Creative Web). O mesmo progresso p devolve sempre o mesmo estado, em qualquer direção de scroll.
 */
export type TimelineState = Record<string, number>;

export function createCinematicTimeline<T extends TimelineState>(keyframes: Array<{ at: number; state: T }>) {
  if (keyframes.length < 2) throw new TypeError('São precisos pelo menos dois keyframes.');
  const keys = Object.keys(keyframes[0].state) as Array<keyof T>;
  let previous = -1;
  for (const [i, f] of keyframes.entries()) {
    if (!Number.isFinite(f.at) || f.at <= previous || (i === 0 && f.at !== 0) || (i === keyframes.length - 1 && f.at !== 1)) {
      throw new RangeError('O progresso dos keyframes tem de crescer de 0 a 1.');
    }
    previous = f.at;
  }
  return function sample(progress: number): T {
    const p = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
    const upper = keyframes.findIndex((f) => f.at >= p);
    if (upper <= 0) return { ...keyframes[0].state };
    const a = keyframes[upper - 1];
    const b = keyframes[upper];
    // Interpolação suavizada dentro de cada segmento: a câmara chega e sai dos keyframes sem solavancos.
    const t = smoothstep((p - a.at) / (b.at - a.at));
    const out = {} as T;
    for (const k of keys) (out as TimelineState)[k as string] = a.state[k] + (b.state[k] - a.state[k]) * t;
    return out;
  };
}

export function smoothstep(t: number) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

/** Progresso local de um intervalo [a, b] dentro de p (0 antes, 1 depois). */
export function range(p: number, a: number, b: number) {
  return Math.max(0, Math.min(1, (p - a) / (b - a)));
}
