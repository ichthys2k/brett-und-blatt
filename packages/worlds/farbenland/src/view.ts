import { FOG_UNKNOWN, axisWorld, halfOf, insideCell, type TeamId } from '@brett-und-blatt/strategie/light';
import type { ActorKind, StageFx } from '@brett-und-blatt/strategie/stage';
import { BUILDINGS, NO_BUILD_NEAR_HOME, UNITS, UPGRADE_DEFS } from './data';
import type { Land } from './land';
import { ACTOR_KINDS, BUILDING_KINDS, LAND_FX, LAND_NEWS, RESOURCE_KINDS, UNIT_KINDS, UPGRADES, type BuildingKind, type LandActorKind } from './types';

/* Übersetzung des Rahmens für die Ansicht: Figuren, Wirkungen, Meldungen und Bauplätze. Reine Funktionen. */

const look = (k: LandActorKind): Pick<ActorKind, 'look' | 'radius' | 'height'> => {
  if ((UNIT_KINDS as readonly string[]).includes(k)) {
    const u = UNITS[k as keyof typeof UNITS];
    return { look: { figure: k as keyof typeof UNITS }, radius: u.r, height: u.height };
  }
  if ((BUILDING_KINDS as readonly string[]).includes(k)) {
    const b = BUILDINGS[k as BuildingKind];
    return { look: { structure: k as BuildingKind }, radius: b.cells / 2, height: b.height };
  }
  return { look: { structure: k as (typeof RESOURCE_KINDS)[number] }, radius: 0.6, height: k === 'baum' ? 2.2 : 1 };
};

/** Arten in der Reihenfolge von `ActorRow.kind`. */
export const LAND_ACTOR_KINDS: ActorKind[] = ACTOR_KINDS.map((id) => ({ id, ...look(id), bar: (RESOURCE_KINDS as readonly string[]).includes(id) ? 'never' : 'hurt' }));

const m = (v: number | undefined): number => (v ?? 0) / 10;
const teamOf = (v: number | undefined): TeamId => (v === 1 || v === 2 ? v : 0);

/** Liest eine Wirkung aus `LandFrame.fx`; jede Nummer nur einmal abspielen (`freshRows`). */
export function readLandFx(row: readonly number[]): StageFx[] {
  const [, code = -1, ...p] = row;
  switch (code) {
    case LAND_FX.wurf:
      return [{ kind: 'throw', look: 'wasser', x: m(p[0]), z: m(p[1]), tx: m(p[2]), tz: m(p[3]), seconds: Math.max(0.05, (p[4] ?? 40) / 100), team: teamOf(p[5]), size: m(p[6]) }];
    case LAND_FX.platsch:
      return [{ kind: 'splash', x: m(p[0]), z: m(p[1]), r: m(p[2]), team: teamOf(p[3]), look: 'wasser' }];
    case LAND_FX.farbe:
      return [{ kind: 'splash', x: m(p[0]), z: m(p[1]), r: m(p[2]), team: teamOf(p[3]), look: 'farbe' }];
    case LAND_FX.sprung:
      return [
        { kind: 'splash', x: m(p[0]), z: m(p[1]), r: 0.6, team: teamOf(p[4]), look: 'farbe' },
        { kind: 'ring', x: m(p[2]), z: m(p[3]), r: 1.2, seconds: 0.5, color: '#ffffff' },
      ];
    case LAND_FX.regen: {
      const [x, z, r, seconds] = [m(p[0]), m(p[1]), m(p[2]), m(p[3])];
      const team = teamOf(p[4]);
      const drops: StageFx[] = [{ kind: 'ring', x, z, r, seconds, color: team === 2 ? '#f29a4b' : '#5f93e6' }];
      for (let k = 0; k < 9; k += 1) {
        const a = k * 2.4;
        const d = r * Math.sqrt((k + 0.5) / 9) * 0.85;
        const tx = x + Math.cos(a) * d;
        const tz = z + Math.sin(a) * d;
        drops.push({ kind: 'throw', look: 'pinsel', x: tx, z: tz - 0.4, tx, tz, seconds: 0.5 + (k / 9) * Math.max(0.5, seconds - 0.5), team, size: 0.7 });
      }
      return drops;
    }
    case LAND_FX.fertig:
      return [
        { kind: 'confetti', x: m(p[0]), z: m(p[1]), r: 2 },
        { kind: 'splash', x: m(p[0]), z: m(p[1]), r: 2.2, team: teamOf(p[2]), look: 'farbe' },
      ];
    case LAND_FX.trocken:
      return [{ kind: 'sparkle', x: m(p[0]), z: m(p[1]), color: '#ffd76a' }];
    default:
      return [];
  }
}

const accusative: Readonly<Record<BuildingKind, string>> = { haus: 'das Haus', huette: 'eine Hütte', muehle: 'eine Farbmühle', werkstatt: 'eine Werkstatt', brunnen: 'einen Brunnen', burg: 'eine Burg' };
const nominative: Readonly<Record<BuildingKind, string>> = { ...accusative, brunnen: 'ein Brunnen' };
const big = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

export interface LandNews {
  text: string;
  tone: 'info' | 'warn' | 'good';
  x: number;
  z: number;
}

/** Meldung in Worten aus `LandFrame.m`; `team` = eigenes Team (für „Vorsprung“). */
export function landNews(row: readonly number[], team: TeamId = 0): LandNews {
  const [, code = -1, px, pz, extra = 0] = row;
  const at = { x: m(px), z: m(pz) };
  const b = BUILDING_KINDS[extra] ?? 'huette';
  switch (code) {
    case LAND_NEWS.figuren:
      return { text: 'Eure Figuren werden nass gemacht!', tone: 'warn', ...at };
    case LAND_NEWS.gebaeude:
      return { text: `${big(nominative[b])} von euch wird umgefärbt!`, tone: 'warn', ...at };
    case LAND_NEWS.verloren:
      return { text: `${big(nominative[b])} hat die Farbe gewechselt.`, tone: 'warn', ...at };
    case LAND_NEWS.gewonnen:
      return { text: `Ihr habt ${accusative[b]} umgefärbt!`, tone: 'good', ...at };
    case LAND_NEWS.gebaut:
      return { text: `${BUILDINGS[b].name} fertig.`, tone: 'good', ...at };
    case LAND_NEWS.figur:
      return { text: `${UNITS[UNIT_KINDS[extra] ?? 'bauer'].name} ist bereit.`, tone: 'info', ...at };
    case LAND_NEWS.besser:
      return { text: `${UPGRADE_DEFS[UPGRADES[extra] ?? 'pinsel'].name}: fertig!`, tone: 'good', ...at };
    case LAND_NEWS.plaetze:
      return { text: 'Kein Platz mehr frei. Baut eine Hütte.', tone: 'warn', ...at };
    case LAND_NEWS.vorrat:
      return { text: extra === 1 ? 'Dafür fehlt noch Holz.' : 'Dafür fehlt noch Farbe.', tone: 'info', ...at };
    case LAND_NEWS.leer:
      return { text: extra === 1 ? 'Hier stehen keine Bäume mehr.' : 'Hier blühen keine Farbblumen mehr.', tone: 'info', ...at };
    case LAND_NEWS.minute:
      return { text: 'Letzte Minute! Jedes Feld zählt.', tone: 'info', ...at };
    case LAND_NEWS.vorsprung:
      return extra === team ? { text: 'Euer Team hat 70 Prozent der Fläche. Haltet sie!', tone: 'good', ...at } : { text: 'Das andere Team hat 70 Prozent der Fläche. Färbt schnell um!', tone: 'warn', ...at };
    case LAND_NEWS.bauplatz:
      return { text: 'Hier ist kein Platz zum Bauen.', tone: 'info', ...at };
    default:
      return { text: '', tone: 'info', ...at };
  }
}

/** Noch nicht abgespielte Zeilen; die höchste gesehene Nummer merkt sich der Aufrufer in `seen.last` (je Runde neu). */
export function freshRows(rows: readonly (readonly number[])[], seen: { last: number }): (readonly number[])[] {
  const fresh = rows.filter((r) => r[0]! > seen.last);
  for (const r of fresh) seen.last = Math.max(seen.last, r[0]!);
  return fresh;
}

/** Legt die Mitte eines Gebäudes aufs Raster: gerade Kantenlängen auf Feldgrenzen, ungerade auf Feldmitten. */
export function snapBuilding(kind: BuildingKind, x: number, z: number): [number, number] {
  const half = BUILDINGS[kind].cells % 2 === 0 ? 0 : 0.5;
  // `+ 0` macht aus −0 eine 0.
  return [Math.round(x - half) + half + 0, Math.round(z - half) + half + 0];
}

/** Felder eines Gebäudes (Nummern im Raster), `ring` weitet um so viele Felder; `null`, wenn etwas außerhalb liegt. */
export function buildingCells(land: Pick<Land, 'map'>, kind: BuildingKind, x: number, z: number, ring = 0): number[] | null {
  const c = BUILDINGS[kind].cells;
  const h = halfOf(land.map);
  const x0 = Math.round(x + h - c / 2) - ring;
  const z0 = Math.round(z + h - c / 2) - ring;
  const out: number[] = [];
  for (let dz = 0; dz < c + ring * 2; dz += 1) {
    for (let dx = 0; dx < c + ring * 2; dx += 1) {
      if (!insideCell(land.map, x0 + dx, z0 + dz)) return null;
      out.push((z0 + dz) * land.map.size + x0 + dx);
    }
  }
  return out;
}

/**
 * Darf hier gebaut werden? Alle Felder und ein Ring von einem Feld müssen frei sein (so wird nie etwas eingesperrt) und schon
 * gesehen, dazu Abstand zum fremden Haus. `blockedDynamic` = belegte Felder samt Gebäuden und Rohstoffen (die Ansicht baut sie
 * mit `blockedFromRows`), `fog` = Sicht des Teams in voller Auflösung oder in halber (32 × 32, wie `LandFrame.f`).
 */
export function canPlace(land: Land, kind: BuildingKind, x: number, z: number, blockedDynamic: Uint8Array, fog: Uint8Array | null, team: 1 | 2): boolean {
  if (kind === 'haus') return false;
  const [sx, sz] = snapBuilding(kind, x, z);
  const cells = buildingCells(land, kind, sx, sz, 1);
  if (!cells) return false;
  const [hx, hz] = land.homes[team === 1 ? 2 : 1];
  if (Math.hypot(sx - hx, sz - hz) < NO_BUILD_NEAR_HOME) return false;
  const n = land.map.size;
  const half = fog !== null && fog.length < n * n;
  for (const i of cells) {
    if (blockedDynamic[i]) return false;
    if (fog && fog[half ? (Math.floor(i / n) >> 1) * (n >> 1) + ((i % n) >> 1) : i] === FOG_UNKNOWN) return false;
  }
  return true;
}

/** Belegte Felder aus Sicht des Teams: Landschaft (ohne erschöpfte Rohstoffe) und alle gezeigten Gebäude und Rohstoffe. */
export function blockedFromRows(land: Land, rows: Iterable<{ kind: number; x: number; z: number }>, into = new Uint8Array(land.map.size ** 2)): Uint8Array {
  for (let i = 0; i < into.length; i += 1) into[i] = land.paintable[i] ? 0 : 1;
  const n = land.map.size;
  const h = halfOf(land.map);
  for (const r of rows) {
    const k = ACTOR_KINDS[r.kind];
    if (!k) continue;
    if ((RESOURCE_KINDS as readonly string[]).includes(k)) into[Math.floor(r.z + h) * n + Math.floor(r.x + h)] = 1;
    else if ((BUILDING_KINDS as readonly string[]).includes(k)) for (const i of buildingCells(land, k as BuildingKind, r.x, r.z) ?? []) into[i] = 1;
  }
  return into;
}

/** Mitte des Felds `i` in Metern. */
export const cellCentre = (land: Pick<Land, 'map'>, i: number): [number, number] => [axisWorld(land.map, i % land.map.size), axisWorld(land.map, Math.floor(i / land.map.size))];
