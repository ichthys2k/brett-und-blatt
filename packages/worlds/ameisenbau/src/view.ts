import type { TeamId } from '@brett-und-blatt/strategie/light';
import type { ActorKind, StageFx } from '@brett-und-blatt/strategie/stage';
import { ACTOR_KINDS, FIND_CRUMBS, ROOMS, ROOM_KINDS, SOURCES, UNITS, UNIT_KINDS, type AntActorKind, type RoomKind, type SourceKind, type UnitKind } from './data';
import { FX, NEWS } from './state';

/* Übersetzung des Rahmens für die Ansicht: Arten, Wirkungen und Meldungen. Reine Funktionen. */

const SHAPE: Readonly<Record<Exclude<AntActorKind, UnitKind | RoomKind | SourceKind>, [radius: number, height: number]>> = { koenigin: [1.3, 2], platz: [1.2, 0.3], erde: [1.45, 1.35], stein: [1.45, 1.5] };
const isUnit = (k: AntActorKind): k is UnitKind => (UNIT_KINDS as readonly string[]).includes(k);
const isRoom = (k: AntActorKind): k is RoomKind => (ROOM_KINDS as readonly string[]).includes(k);
const isSource = (k: AntActorKind): k is SourceKind => k === 'kruemel' || k === 'beere';

/** Arten in der Reihenfolge von `ActorRow.kind`. */
export const ANT_ACTOR_KINDS: ActorKind[] = ACTOR_KINDS.map((id): ActorKind => {
  if (isUnit(id)) return { id, look: { figure: id === 'arbeiterin' ? 'ameise' : 'waechterin' }, radius: UNITS[id].r, height: UNITS[id].height + 0.4, bar: 'hurt' };
  if (isRoom(id)) return { id, look: { structure: id }, radius: 1.25, height: ROOMS[id].height, bar: 'hurt' };
  if (isSource(id)) return { id, look: { structure: id }, radius: SOURCES[id].r, height: SOURCES[id].height, bar: 'never' };
  const [radius, height] = SHAPE[id];
  return { id, look: { structure: id }, radius, height, bar: 'never' };
});

export const kindOf = (code: number): AntActorKind => ACTOR_KINDS[code] ?? 'stein';
export const unitOf = (code: number): UnitKind | null => (isUnit(kindOf(code)) ? (kindOf(code) as UnitKind) : null);
export const roomOf = (code: number): RoomKind | null => (isRoom(kindOf(code)) ? (kindOf(code) as RoomKind) : null);
export const sourceOf = (code: number): SourceKind | null => (isSource(kindOf(code)) ? (kindOf(code) as SourceKind) : null);
export function actorLabel(code: number): string {
  const k = kindOf(code);
  if (isUnit(k)) return UNITS[k].name;
  if (isRoom(k)) return ROOMS[k].name;
  if (isSource(k)) return SOURCES[k].name;
  return { koenigin: 'Königin', platz: 'Freier Raum', erde: 'Erde', stein: 'Stein' }[k];
}

const m = (v: number | undefined): number => (v ?? 0) / 10;
const teamOf = (v: number | undefined): TeamId => (v === 1 || v === 2 ? v : 0);

/** Liest eine Wirkung aus `AntFrame.fx`. */
export function readFx(row: readonly number[], team: TeamId): StageFx[] {
  const [, code = -1, px, pz, a, b, c] = row;
  const [x, z] = [m(px), m(pz)];
  switch (code) {
    case FX.tropfen:
      return [{ kind: 'throw', look: 'wasser', x, z, tx: m(a), tz: m(b), seconds: 0.3, team: teamOf(c), size: 0.7 }];
    case FX.graben:
      return [{ kind: 'sparkle', x, z, color: '#c89a68' }];
    case FX.frei:
      return [{ kind: 'ring', x, z, r: 1.6, seconds: 0.5, color: '#e6c48e' }];
    case FX.fund:
      return [{ kind: 'float', x, z, text: `Samen +${FIND_CRUMBS}`, color: '#ffe08a' }];
    case FX.abgabe:
      // Nur die eigenen Gutschriften als Zahl.
      return a === team ? [{ kind: 'float', x, z, text: `+${b ?? 0}`, color: '#ffe08a' }] : [];
    case FX.fertig:
      return [{ kind: 'confetti', x, z, r: 1.4 }];
    case FX.trocken:
      return [{ kind: 'sparkle', x, z, color: '#ffd76a' }];
    case FX.schlupf:
      return [{ kind: 'ring', x, z, r: 0.8, seconds: 0.4, color: '#ffffff' }];
    default:
      return [];
  }
}

export interface AntNews {
  text: string;
  tone: 'info' | 'warn' | 'good';
  at: { x: number; z: number } | null;
}
/** Meldung in Worten aus `AntFrame.m`. */
export function readNews(row: readonly number[], team: TeamId): AntNews {
  const [, code = -1, px, pz, extra = 0] = row;
  const at = { x: m(px), z: m(pz) };
  switch (code) {
    case NEWS.nass:
      return { text: 'Eure Ameisen werden nass gespritzt!', tone: 'warn', at };
    case NEWS.fund:
      return { text: `Ein vergrabener Samen: ${extra} Krümel!`, tone: 'good', at };
    case NEWS.kammer:
      return { text: `${ROOMS[ROOM_KINDS[extra] ?? 'kinderstube'].name} fertig.`, tone: 'good', at };
    case NEWS.platz:
      return { text: 'Kein Platz mehr. Richtet eine Kinderstube ein.', tone: 'warn', at: null };
    case NEWS.wege:
      return { text: 'Dahin führt noch kein Gang. Grabt zuerst den Block davor.', tone: 'info', at };
    case NEWS.minute:
      return { text: 'Letzte Minute!', tone: 'info', at: null };
    case NEWS.nachwuchs:
      return { text: `${UNITS[extra === 1 ? 'waechterin' : 'arbeiterin'].name} geschlüpft.`, tone: 'info', at };
    case NEWS.vorn:
      return extra === team ? { text: 'Euer Vorrat ist fast voll!', tone: 'good', at: null } : { text: 'Der Vorrat des anderen Volks ist fast voll.', tone: 'warn', at: null };
    case NEWS.vorrat:
      return { text: 'Dafür fehlen noch Krümel.', tone: 'info', at: null };
    default:
      return { text: '', tone: 'info', at: null };
  }
}

/** Noch nicht abgespielte Zeilen; die höchste gesehene Nummer merkt sich der Aufrufer. */
export function freshRows(rows: readonly (readonly number[])[], seen: { last: number }): (readonly number[])[] {
  const fresh = rows.filter((r) => r[0]! > seen.last);
  for (const r of fresh) seen.last = Math.max(seen.last, r[0]!);
  return fresh;
}
