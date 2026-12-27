import { TEAM_INFO, type TeamId } from '@brett-und-blatt/strategie/light';
import type { ActorKind, AimShape, StageFx } from '@brett-und-blatt/strategie/stage';
import { MARKTPLATZ, type MapSpec } from './maps';
import { FX, FX_COLORS, NEWS, SPLASH_LOOKS, THROW_LOOKS, WAVE_LOOKS } from './core';
import { HEROES, HERO_IDS, SLOTS, knightSpots, type AbilityDef } from './heroes';
import { GIANT_ABILITIES } from './snowgiant';
import { ARENA_KINDS, AREA_KINDS, WARN_AREAS } from './types';

/* Übersetzung des Rahmens für die Ansicht: Figuren, Ereignisse, Flächen, Zielhilfen und Meldungen. Reine Funktionen. */

/** Arten in der Reihenfolge von `ActorRow.kind` für die Bühne; der Helfer mit Schlitten nutzt dieselbe Figur, nur größer. */
export const ARENA_ACTOR_KINDS: readonly ActorKind[] = ARENA_KINDS.map((k) => ({
  id: k.id,
  radius: k.radius,
  height: k.height,
  bar: k.bar,
  look: k.id === 'attrappe' ? { structure: 'schneemann' } : k.id === 'schneemann' || k.id === 'teamfahne' || k.id === 'bude' || k.id === 'lager' ? { structure: k.id } : { figure: k.id === 'schlitten' ? 'baeuerchen' : k.id },
}));

/** Was die Bühne selbst nicht zeichnet, aber Ansicht und Klang brauchen. */
export type ArenaCue =
  | { kind: 'cast'; actor: number; slot: number; x: number; z: number }
  | { kind: 'dice'; x: number; z: number; pips: number[] }
  /** Ein Wurf endete früher (getroffen oder an einer Hecke): fliegendes Ding `shot` entfernen. */
  | { kind: 'stop'; shot: number; x: number; z: number };

export interface ArenaEffect {
  n: number;
  stage: StageFx[];
  cue: ArenaCue | null;
  /** Kennung des fliegenden Dings (0 = keine), passend zu `stop`. */
  shot: number;
}

const m = (v: number | undefined): number => (v ?? 0) / 10;
const teamOf = (v: number | undefined): TeamId => (v === 1 || v === 2 ? v : 0);
const color = (v: number | undefined): string => FX_COLORS[v ?? 0] ?? FX_COLORS[0];

/** Liest ein Ereignis aus `ArenaFrame.fx`. Jede Nummer nur einmal abspielen (siehe `freshFx`). */
export function readFx(row: readonly number[]): ArenaEffect {
  const [n = 0, code = -1, ...p] = row;
  const out: ArenaEffect = { n, stage: [], cue: null, shot: 0 };
  switch (code) {
    case FX.throw:
      out.shot = p[8] ?? 0;
      out.stage.push({ kind: 'throw', look: THROW_LOOKS[p[0] ?? 0] ?? 'schnee', x: m(p[1]), z: m(p[2]), tx: m(p[3]), tz: m(p[4]), seconds: Math.max(0.05, (p[5] ?? 30) / 100), team: teamOf(p[6]), size: m(p[7]) });
      break;
    case FX.splash:
      out.stage.push({ kind: 'splash', x: m(p[0]), z: m(p[1]), r: m(p[2]), team: teamOf(p[3]), look: SPLASH_LOOKS[p[4] ?? 0] ?? 'schnee' });
      break;
    case FX.ring:
      out.stage.push({ kind: 'ring', x: m(p[0]), z: m(p[1]), r: m(p[2]), seconds: m(p[3]), color: color(p[4]) });
      break;
    case FX.wave:
      out.stage.push({ kind: 'wave', look: WAVE_LOOKS[p[0] ?? 0] ?? 'wasser', x: m(p[1]), z: m(p[2]), tx: m(p[3]), tz: m(p[4]), width: m(p[5]), seconds: m(p[6]) });
      break;
    case FX.hearts:
      out.stage.push({ kind: 'hearts', x: m(p[0]), z: m(p[1]), r: m(p[2]) });
      break;
    case FX.confetti:
      out.stage.push({ kind: 'confetti', x: m(p[0]), z: m(p[1]), r: m(p[2]) });
      break;
    case FX.sparkle:
      out.stage.push({ kind: 'sparkle', x: m(p[0]), z: m(p[1]), color: color(p[2]) });
      break;
    case FX.dice: {
      const pips = [p[2] ?? 1, ...(p[3] ? [p[3]] : [])];
      out.cue = { kind: 'dice', x: m(p[0]), z: m(p[1]), pips };
      out.stage.push({ kind: 'float', x: m(p[0]), z: m(p[1]), text: pips.join(' + '), color: '#ffffff' });
      break;
    }
    case FX.cast:
      out.cue = { kind: 'cast', actor: p[0] ?? 0, slot: p[1] ?? 0, x: m(p[2]), z: m(p[3]) };
      break;
    case FX.float:
      out.stage.push({ kind: 'float', x: m(p[0]), z: m(p[1]), text: 'Kling!', color: '#ffe27a' });
      break;
    case FX.stop:
      out.cue = { kind: 'stop', shot: p[0] ?? 0, x: m(p[1]), z: m(p[2]) };
      break;
    default:
      break;
  }
  return out;
}

/** Noch nicht abgespielte Zeilen; die höchste gesehene Nummer merkt sich der Aufrufer in `seen.last` (je Runde neu). */
export function freshRows(rows: readonly (readonly number[])[], seen: { last: number }): (readonly number[])[] {
  const fresh = rows.filter((r) => r[0]! > seen.last);
  for (const r of fresh) seen.last = Math.max(seen.last, r[0]!);
  return fresh;
}

export interface ArenaAreaView {
  kind: (typeof AREA_KINDS)[number];
  x: number;
  z: number;
  r: number;
  left: number;
  team: 1 | 2;
  /** Nur Eisrutsche: Ende der Bahn. */
  x2: number | null;
  z2: number | null;
  /** Ankündigung, der man noch ausweichen kann. */
  warn: boolean;
}
export function readArea(row: readonly number[]): ArenaAreaView {
  const kind = AREA_KINDS[row[0]!] ?? 'platscher';
  return { kind, x: m(row[1]), z: m(row[2]), r: m(row[3]), left: m(row[4]), team: row[5] === 2 ? 2 : 1, x2: row.length > 6 ? m(row[6]) : null, z2: row.length > 7 ? m(row[7]) : null, warn: WARN_AREAS.includes(kind) };
}

/** Meldung in Worten; `null`, wenn sie dieses Team nicht als Text braucht. `heroes` = `ArenaFrame.heroes`. */
export function newsText(row: readonly number[], heroes: readonly (readonly number[])[], own: number, map: MapSpec = MARKTPLATZ): string | null {
  const [, kind = 0, team = 0, a = 0] = row;
  const who = HEROES[HERO_IDS[heroes.find((h) => h[0] === a)?.[1] ?? 0]!].short;
  const name = team === 1 || team === 2 ? TEAM_INFO[team].name : '';
  switch (NEWS[kind]) {
    case 'schneemann':
      return `Ein Schneemann von ${name} ist geschmolzen (${map.laneNames[map.snowmen[a]?.lane ?? 0]}).`;
    case 'heldNass':
      return a === own ? 'Du bist nass und läufst zum Ofen.' : `${who} (${name}) ist nass und trocknet am Ofen.`;
    case 'lager':
      return 'Das Waldlager hat gute Laune und verteilt Kekse.';
    case 'tauwetter':
      return 'Tauwetter! Schneemänner und Fahnen tauen jetzt schneller.';
    case 'stufe':
      return a === own ? 'Neue Stufe erreicht!' : null;
    case 'teamfahneOffen':
      return `Der Weg zur Fahne von ${name} ist frei.`;
    case 'kugelKommt':
      return 'Die große Schneekugel kommt in die Gasse!';
    case 'kugelLos':
      return 'Los! Stellt euch an die Kugel und rollt sie zu den anderen.';
    case 'kugelTrifft':
      return a >= 0 ? `Die Kugel von ${name} hat einen Schneemann umgerollt!` : `Die Kugel von ${name} ist an der Fahne angekommen!`;
    case 'riese':
      return `${name} hat gebacken: Riesen-Mutschelmänner laufen los!`;
    case 'glockenKommen':
      return 'Gleich läuten die beiden Glocken!';
    case 'glockenLos':
      return 'Die Glocken läuten! Holt euch beide.';
    case 'glocke':
      return `${name} läutet die ${a === 0 ? 'obere' : 'untere'} Glocke.`;
    case 'lawine':
      return 'Die Glocken sind verklungen: Schneelawinen rollen los!';
    case 'feuer':
      return 'Gleich brennen die beiden Feuerschalen!';
    case 'feuerLos':
      return 'Die Feuerschalen brennen: Haltet beide zugleich!';
    case 'feuerschale':
      return `${name} hat die ${a === 0 ? 'obere' : 'untere'} Feuerschale.`;
    case 'mantel':
      return a === own ? 'Du bist der Schneeriese! Stapf los zu den anderen.' : `${who} (${name}) ist jetzt ein Schneeriese!`;
    case 'riesenEnde':
      return a === 1 ? `Der Schneeriese von ${name} ist nass genug: Der Mantel fällt.` : `Der Schneeriese von ${name} ist wieder klein.`;
    default:
      return null;
  }
}

/** Zielhilfe einer Fähigkeit vom Punkt (x, z) der Figur zum Zeiger (tx, tz). */
export function aimShapes(def: AbilityDef, x: number, z: number, tx: number, tz: number): AimShape[] {
  const d = Math.hypot(tx - x, tz - z);
  const k = d > 0.01 ? 1 / d : 0;
  const [dx, dz] = k ? [(tx - x) * k, (tz - z) * k] : [0, 1];
  const range: AimShape = { kind: 'range', x, z, r: def.range };
  switch (def.aim) {
    case 'selbst':
      return def.size > 1.5 ? [{ kind: 'circle', x, z, r: def.size, ok: true }] : [];
    case 'freund':
      return [range];
    case 'linie':
      return [{ kind: 'line', x, z, tx: x + dx * def.range, tz: z + dz * def.range, width: def.size, ok: true }];
    case 'kegel':
      return [{ kind: 'cone', x, z, yaw: Math.atan2(dx, dz), r: def.range, half: def.size, ok: true }];
    case 'punkt': {
      const far = Math.min(d, def.range);
      let [px, pz] = [x + dx * far, z + dz * far];
      if (def.name === HEROES.roessel.abilities.q.name) [px, pz] = knightSpots(x, z).sort((a, b) => Math.hypot(a[0] - tx, a[1] - tz) - Math.hypot(b[0] - tx, b[1] - tz))[0]!;
      return [range, { kind: 'circle', x: px, z: pz, r: def.size, ok: true }];
    }
  }
}

/** Was die eigene Figur gerade kann: im Riesenmantel nur die beiden Riesen-Fähigkeiten. */
export const abilitiesFor = (own: { hero: number; giant?: readonly number[] }): readonly AbilityDef[] => (own.giant ? GIANT_ABILITIES : abilitiesOf(own.hero));
/** Fähigkeiten einer Figur in der Reihenfolge Q, W, E, R. */
export const abilitiesOf = (hero: number): AbilityDef[] => SLOTS.map((k) => HEROES[HERO_IDS[hero]!].abilities[k]);
