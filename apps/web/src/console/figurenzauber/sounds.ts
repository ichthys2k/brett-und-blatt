/*
 * Was in Figurenzauber wann klingt, als reine Rechnung: Ereignis → Klang und Hinweistext, Lautstärke und Richtung, die
 * Ereignisse aus zwei Sichten und die Schritte der anderen. Abgespielt und angezeigt wird in `FigurSounds.tsx`.
 *
 * Nichts davon hängt an der Rolle anderer: Berühren und Karte klingen verdeckt gleich, und die eigene Rolle hört man erst
 * bei der Auflösung (Geräte im selben Zimmer hören einander).
 */
import type { SoundName } from '@brett-und-blatt/ui';
import type { FzCue, FzEffect, FzMap, FzView, Vec3 } from '@brett-und-blatt/world-figurenzauber';

export interface SoundDef {
  sounds: readonly SoundName[];
  /** Kurzer Text am Bildschirmrand (mit Ort) bzw. im Ereignisband (ohne Ort); leer, wenn die Anzeige es schon sagt. */
  text: string;
  /** Hörweite in Metern (nur Klänge mit Ort). */
  range?: number;
  /** Mindestlautstärke: Ereignisse am Spielziel hört man überall. */
  floor?: number;
  /** Anteil an der Lautstärke. */
  level?: number;
}

export const SOUNDS = {
  touch: { sounds: ['ds-zauber'], text: 'Zauber', range: 30 },
  card: { sounds: ['drachen-angriff', 'ds-zauber'], text: 'Zauberkarte', range: 30 },
  spell: { sounds: ['ds-zauber'], text: 'Zauber', range: 30 },
  lantern: { sounds: ['nh-gold-glanz'], text: 'Laterne', range: 30 },
  figure: { sounds: ['kenney-aufprall-holz'], text: 'Verwandlung', range: 30 },
  seal: { sounds: ['punkte-sammeln'], text: 'Siegel genommen', range: 60, floor: 0.3 },
  winch: { sounds: ['kenney-aufprall-metall'], text: 'Winde besetzt', range: 60, floor: 0.3 },
  gateOpen: { sounds: ['tuer-auf'], text: 'Ein Tor geht auf', range: 60, floor: 0.45 },
  gateClose: { sounds: ['tuer-zu'], text: 'Ein Tor fällt zu', range: 60, floor: 0.3 },
  step: { sounds: ['schritt-stein'], text: 'Schritte', range: 12, level: 0.35 },
  glide: { sounds: ['fz-gleitschirm'], text: 'Gleitschirm', range: 20, level: 0.6 },
  portcullis: { sounds: ['fz-fallgatter'], text: 'Fallgatter', range: 24, level: 0.7 },
  dark: { sounds: ['tuer-zu', 'kenney-aufprall-metall'], text: 'Strom umgeschaltet: Licht aus, der Aufzug läuft!' },
  light: { sounds: ['kenney-aufprall-metall'], text: 'Das Licht ist wieder an.' },
  lift: { sounds: ['kenney-aufprall-metall'], text: 'Aufzug', range: 30, level: 0.6 },
  duct: { sounds: ['kenney-aufprall-metall'], text: 'Es scheppert im Schacht', range: 24 },
  spring: { sounds: ['kenney-landen'], text: 'Trampolin', range: 24 },
  tiles: { sounds: ['kenney-aufprall-stein'], text: 'Dachziegel klappern', range: 24 },
  secret: { sounds: ['kenney-abbauen-holz'], text: 'Etwas knarrt', range: 24 },
  unmasked: { sounds: ['stapel-fertig'], text: 'Ein Verwandler ist enttarnt!' },
  self: { sounds: ['leben-weg'], text: 'Du bist jetzt eine Holzfigur.' },
  head: { sounds: ['ansage'], text: 'Neue Runde: Verteilt euch!' },
  play: { sounds: ['los-pfiff'], text: 'Los geht’s!' },
  soon: { sounds: ['zeit-knapp'], text: 'Noch 30 Sekunden.' },
  tick: { sounds: ['countdown-tick'], text: '' },
  timeUp: { sounds: ['zeit-um'], text: 'Die Zeit ist um.' },
  over: { sounds: ['ansage'], text: 'Die Runde ist zu Ende.' },
  reveal: { sounds: ['quiz-aufloesung'], text: 'Die Rollen werden aufgedeckt.' },
  won: { sounds: ['runde-gewonnen'], text: '' },
  lost: { sounds: ['runde-verloren'], text: '' },
  pickup: { sounds: ['kenney-hud-ablegen'], text: '' },
  rejected: { sounds: ['kenney-hud-geht-nicht'], text: '' },
} as const satisfies Record<string, SoundDef>;

export type SoundKind = keyof typeof SOUNDS;

export const FIGUR_SOUNDS: readonly SoundName[] = [...new Set(Object.values(SOUNDS).flatMap((d) => d.sounds as readonly SoundName[]))];
/** Dauerklang beim eigenen Gleitschirmflug. */
export const GLIDE_LOOP: SoundName = 'umgebung-wind-wueste';

export interface FigurEvent {
  kind: SoundKind;
  /** Fehlt bei Ansagen ohne Ort. */
  at?: Vec3;
  /** Sekunden später, damit zusammen Passierendes nacheinander klingt. */
  delay?: number;
}

/** Bis hierher gleich laut: So klingt der eigene Zauber nicht lauter als der von nebenan. */
const NEAR = 6;
const LOUDEST = 0.8;
const FAINTEST = 0.15;

export interface Heard {
  /** 0: außer Hörweite. */
  volume: number;
  /** -1 links, 1 rechts. */
  pan: number;
  /** Winkel zur Blickrichtung (rad, im Uhrzeigersinn, 0 = vorn). */
  angle: number;
  dist: number;
}

/** Wie etwas am Ort `at` bei jemandem an `me` mit Blickrichtung `yaw` (wie die Kamera) ankommt. */
export function hear(kind: SoundKind, at: Vec3, me: Vec3, yaw: number): Heard {
  const def: SoundDef = SOUNDS[kind];
  const range = def.range ?? 30;
  const dx = at[0] - me[0];
  const dz = at[2] - me[2];
  const flat = Math.hypot(dx, dz);
  const dist = Math.hypot(flat, at[1] - me[1]);
  const ahead = -Math.sin(yaw) * dx - Math.cos(yaw) * dz;
  const right = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
  const angle = flat < 0.5 ? 0 : Math.atan2(right, ahead);
  const falloff = dist <= NEAR ? LOUDEST : dist <= range ? LOUDEST - ((LOUDEST - FAINTEST) * (dist - NEAR)) / (range - NEAR) : 0;
  const volume = Math.max(falloff, def.floor ?? 0) * (def.level ?? 1);
  // Direkt daneben bleibt es in der Mitte.
  const pan = flat < 0.5 ? 0 : (0.8 * right) / flat;
  return { volume, pan, angle, dist };
}

const DIRECTIONS = ['vorn', 'vorn rechts', 'rechts', 'hinten rechts', 'hinten', 'hinten links', 'links', 'vorn links'] as const;

/** Achtel für den Richtungsanzeiger (0 = vorn, 2 = rechts). */
export const sector = (angle: number): number => ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
export const directionName = (angle: number): string => DIRECTIONS[sector(angle)]!;
export const distanceName = (dist: number): string => (dist < 8 ? 'nah' : dist < 18 ? 'mittel' : 'fern');

/** Gesehene Wirkung bzw. nur Gehörtes. Die Verwandlung selbst folgt aus der Sicht (`viewEvents`). */
export const effectEvent = (e: FzEffect): FigurEvent => ({ kind: e.kind, at: e.from });
export const cueEvent = (c: FzCue): FigurEvent => ({ kind: c.kind === 'noise' ? (c.noise ?? 'duct') : c.kind, at: c.at });

const allRevealed = (v: FzView): boolean => v.players.length > 0 && Object.keys(v.revealed).length === v.players.length;

/** Tore im Takt stehen nicht in den Sichtwechseln: Sie folgen der Uhr (wie in `logic.ts`). */
export const timedOpen = (timer: { openMs: number; closedMs: number }, now: number): boolean => now % (timer.openMs + timer.closedMs) < timer.openMs;

/** Was sich zwischen zwei Sichten hörbar geändert hat. Die erste Sicht (auch nach dem Neuladen) bleibt still. */
export function viewEvents(prev: FzView | null, next: FzView, map: FzMap): FigurEvent[] {
  if (!prev || next.phase === 'waiting') return [];
  if (prev.round !== next.round || prev.phase === 'waiting') return next.phase === 'head' ? [{ kind: 'head' }] : [];
  const out: FigurEvent[] = [];
  if (prev.phase === 'head' && next.phase === 'play') out.push({ kind: 'play' });
  if (next.phase === 'play' && !prev.dark !== !next.dark) out.push({ kind: next.dark ? 'dark' : 'light' });
  // Zeitschalter und Trittplatten: hörbar an der Tür.
  for (const d of map.doors ?? []) {
    const open = next.doors.includes(d.id);
    if (!d.timer && next.phase === 'play' && open !== prev.doors.includes(d.id)) out.push({ kind: open ? 'gateOpen' : 'gateClose', at: [d.box.x, d.box.y, d.box.z] });
  }
  const before = new Map(prev.players.map((p) => [p.id, p.state]));
  for (const p of next.players) {
    if (before.get(p.id) !== 'alive') continue;
    if (p.state === 'unmasked') out.push({ kind: 'unmasked' });
    if (p.state !== 'figure' || !p.pos) continue;
    out.push(p.id === next.you.id ? { kind: 'self', delay: 0.35 } : { kind: 'figure', at: p.pos, delay: 0.35 });
  }
  for (const s of map.seals) if (next.seals.includes(s.id) && !prev.seals.includes(s.id)) out.push({ kind: 'seal', at: s.pos });
  for (const w of map.winches ?? []) {
    if (next.winches.find((v) => v.id === w.id)?.held && !prev.winches.find((v) => v.id === w.id)?.held) out.push({ kind: 'winch', at: w.pos });
  }
  if (next.phase === 'play' && next.gateOpen !== prev.gateOpen) out.push({ kind: next.gateOpen ? 'gateOpen' : 'gateClose', at: map.exit.pos });
  if (next.phase !== 'end' || !next.ending) return out;
  if (prev.phase !== 'end') out.push({ kind: next.ending.reason === 'time' ? 'timeUp' : 'over', delay: 0.8 });
  if (allRevealed(next) && !allRevealed(prev)) {
    out.push({ kind: 'reveal', delay: 2 });
    // Gewonnen oder verloren erst jetzt: Vorher verriete es, auf welcher Seite man steht.
    if (next.you.role) out.push({ kind: (next.you.role === 'verwandler' ? 'zauber' : 'gaeste') === next.ending.winner ? 'won' : 'lost', delay: 3.6 });
  }
  return out;
}

/** Restzeit der Runde: Warnung bei 30 s, in den letzten 10 s ein Ticken je Sekunde. */
export function timeEvent(before: number | null, left: number): FigurEvent | null {
  if (before === null || left >= before || left <= 0) return null;
  if (before > 30_000 && left <= 30_000) return { kind: 'soon' };
  return left <= 10_000 && Math.ceil(left / 1000) < Math.ceil(before / 1000) ? { kind: 'tick' } : null;
}

/** Schrittlänge in Metern. */
const STRIDE = 1.7;
/** Ducken und Kriechen sind lautlos, in der Luft und an Wänden gibt es keine Schritte. */
const SILENT = /^(ducken|kriechen|gleiten|fliegen|springen|fallen|klettern|haengen|schwimmen)/;

export interface Walker {
  pos: Vec3;
  walked: number;
  gliding: boolean;
}

/** Führt eine andere Figur nach; liefert, was von ihr gerade zu hören ist. */
export function walkEvent(walkers: Map<string, Walker>, id: string, pos: Vec3, clip: string): 'step' | 'glide' | null {
  const gliding = clip === 'gleiten';
  const w = walkers.get(id);
  if (!w) {
    walkers.set(id, { pos: [...pos], walked: 0, gliding });
    return null;
  }
  const flat = Math.hypot(pos[0] - w.pos[0], pos[2] - w.pos[2]);
  const rise = Math.abs(pos[1] - w.pos[1]);
  w.pos = [...pos];
  const opened = gliding && !w.gliding;
  w.gliding = gliding;
  if (opened) return 'glide';
  // Sprünge (neue Runde, Korrektur) und Leitern zählen nicht.
  if (SILENT.test(clip) || flat > 3 || rise > flat + 0.05) {
    w.walked = 0;
    return null;
  }
  w.walked += flat;
  if (w.walked < STRIDE) return null;
  w.walked = 0;
  return 'step';
}
