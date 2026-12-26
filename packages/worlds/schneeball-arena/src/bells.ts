import { laneAt, laneProgress, lineLength, type Lane } from './arena';
import { addBuff, fxSplash, gap, news, shove, soak } from './core';
import type { EventRules } from './events';
import { mapOf } from './maps';
import { TUNE } from './tuning';
import type { ArenaState, Unit } from './types';
import { BELL_SPOTS } from './yards';

/*
 * Lawinenglocken: In Abständen läuten zwei Glocken. Wer in ihrer Nähe steht und niemanden von den anderen dabei hat,
 * übernimmt sie; sie bleibt bei dem Team, bis die anderen sie holen. Beide zusammen füllen den Balken schnell, eine allein
 * langsam. Ist er voll, rollen Schneelawinen die Wege entlang: je Team so groß wie sein Anteil am Balken. Lawinen schieben
 * und machen nass, mehr nicht.
 */

export interface Slide {
  team: 1 | 2;
  lane: Lane;
  /** Meter auf dem Weg ab dem eigenen Haus. */
  p: number;
  /** Ende der Fahrt (m). */
  end: number;
  /** Anteil am Balken (0–1): So groß ist sie. */
  k: number;
  /** Noch so lange Vorwarnung (s). */
  wait: number;
  /** Wen sie schon erwischt hat. */
  hits: number[];
}

export interface Bells {
  /** Je Glocke: wem sie gehört (0 niemandem). */
  owner: [0 | 1 | 2, 0 | 1 | 2];
  /** Je Glocke: Übernahme von −1 (Blatt) bis 1 (Brett). */
  pull: [number, number];
  /** Balkenanteile in Prozent. */
  fill: [number, number];
  slides: Slide[];
}

export const freshBells = (): Bells => ({ owner: [0, 0], pull: [0, 0], fill: [0, 0], slides: [] });

export const slideRadius = (k: number): number => TUNE.bells.rMin + (TUNE.bells.rMax - TUNE.bells.rMin) * k;

/** Ort und Fahrtrichtung einer Lawine. */
export function slideAt(s: ArenaState, slide: Slide): { x: number; z: number; dx: number; dz: number } {
  const lanes = mapOf(s).lanes;
  const len = lineLength(lanes[slide.lane]!);
  const at = (p: number) => laneAt(slide.lane, slide.team === 1 ? p : len - p, lanes);
  const [x, z] = at(slide.p);
  const [nx, nz] = at(slide.p + 0.6);
  const l = Math.hypot(nx - x, nz - z) || 1;
  return { x, z, dx: (nx - x) / l, dz: (nz - z) / l };
}

/** Wer läutet: Übernahme und Balken für einen Schritt. */
function ring(s: ArenaState, dt: number): void {
  const bells = s.bells!;
  const T = TUNE.bells;
  BELL_SPOTS.forEach(([x, z], i) => {
    const near = [0, 0];
    for (const h of s.heroes) if (h.wet <= 0 && !h.leap && gap(h, { x, z }) <= T.reach) near[h.team - 1]! += 1;
    const [one, two] = near as [number, number];
    if (one && two) return;
    const owner = bells.owner[i]!;
    let pull = bells.pull[i]!;
    if (one || two) pull = Math.max(-1, Math.min(1, pull + ((one ? 1 : -1) * dt * (Math.max(one, two) > 1 ? 1.5 : 1)) / T.capture));
    else {
      // Allein gelassen schwingt sie zum Besitzer zurück.
      const home = owner === 1 ? 1 : owner === 2 ? -1 : 0;
      pull += Math.max(-dt / T.capture, Math.min(dt / T.capture, home - pull));
    }
    bells.pull[i] = pull;
    const next = pull >= 1 ? 1 : pull <= -1 ? 2 : (owner === 1 && pull <= 0) || (owner === 2 && pull >= 0) ? 0 : owner;
    if (next === owner) return;
    bells.owner[i] = next;
    if (next) news(s, 'glocke', next, i);
  });
  const held = [bells.owner.filter((o) => o === 1).length, bells.owner.filter((o) => o === 2).length];
  for (const t of [0, 1] as const) {
    const rate = held[t] === 2 ? T.both : held[t] === 1 ? (held[1 - t] === 1 ? T.split : T.one) : 0;
    bells.fill[t] += rate * dt;
  }
}

export const BELL_RULES: EventRules<ArenaState> = {
  announce(s) {
    Object.assign(s.bells!, { owner: [0, 0], pull: [0, 0], fill: [0, 0] });
    news(s, 'glockenKommen', 0);
  },
  start(s) {
    news(s, 'glockenLos', 0);
  },
  step(s, phase, dt) {
    if (phase !== 2) return null;
    ring(s, dt);
    const [a, b] = s.bells!.fill;
    if (a + b < 100) return null;
    // Genau gleich: abwechselnd nach Schritt.
    return a > b || (a === b && s.tick % 2 === 0) ? 1 : 2;
  },
  reward(s, winner) {
    const bells = s.bells!;
    const total = bells.fill[0] + bells.fill[1] || 1;
    const T = TUNE.bells;
    mapOf(s).lanes.forEach((line, lane) => {
      for (const team of [1, 2] as const) {
        const k = bells.fill[team - 1]! / total;
        if (k <= 0.02) continue;
        const start = Math.max(0, lineLength(line) / 2 - 9);
        bells.slides.push({ team, lane: lane as Lane, p: start, end: start + T.way * (0.5 + 0.5 * k), k, wait: T.warn, hits: [] });
      }
    });
    Object.assign(bells, { owner: [0, 0], pull: [0, 0], fill: [0, 0] });
    news(s, 'lawine', winner);
  },
};

/** Fährt eine Lawine weiter; `false`, wenn sie ausgelaufen ist. */
function slideStep(s: ArenaState, slide: Slide, dt: number): boolean {
  const T = TUNE.bells;
  if (slide.wait > 0) {
    slide.wait -= dt;
    return true;
  }
  slide.p += T.speed * dt;
  const at = slideAt(s, slide);
  const r = slideRadius(slide.k);
  const foes: Unit[] = [...s.heroes.filter((h) => h.wet <= 0 && !h.leap), ...s.helpers.filter((u) => u.dry > 0)];
  for (const u of foes) {
    if (u.team === slide.team || slide.hits.includes(u.id) || gap(u, at) > r + u.r) continue;
    slide.hits.push(u.id);
    addBuff(u, 'langsam', 1.5, 0.35);
    shove(s, u, at.dx, at.dz, T.push * slide.k);
    soak(s, u, T.splash * slide.k, null, true);
  }
  const map = mapOf(s);
  const len = lineLength(map.lanes[slide.lane]!);
  const along = (x: number, z: number): number => {
    const q = laneProgress(slide.lane, x, z, map.lanes).s;
    return slide.team === 1 ? q : len - q;
  };
  // Am vordersten Schneemann der anderen bricht sie; steht keiner mehr, an der Fahne.
  const snowman = s.snowmen.find((f) => f.team !== slide.team && f.dry > 0 && map.snowmen[f.spot]!.lane === slide.lane);
  const target = snowman ?? s.banners[slide.team === 1 ? 1 : 0]!;
  if (slide.p >= along(target.x, target.z) - 0.5) {
    const share = (snowman ? T.snowman : T.banner) * slide.k;
    fxSplash(s, target.x, target.z, r, slide.team, 0);
    soak(s, target, (share * target.max * (100 + target.guard)) / 100, null, false);
    return false;
  }
  return slide.p < slide.end;
}

export function stepSlides(s: ArenaState, dt: number): void {
  const bells = s.bells!;
  if (bells.slides.length === 0) return;
  // Abwechselnd vor- und rückwärts, damit keine Seite zuerst dran ist.
  const list = s.tick % 2 ? bells.slides : [...bells.slides].reverse();
  const gone = new Set(list.filter((slide) => !slideStep(s, slide, dt)));
  if (gone.size) bells.slides = bells.slides.filter((slide) => !gone.has(slide));
}
