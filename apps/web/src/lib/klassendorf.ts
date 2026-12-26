import type { ClassView, RoomMessage } from '@brett-und-blatt/online';
import { paths } from './router';

/*
 * Klassendorf (D5 #1906), reine Logik ohne Oberfläche: das geschlossene Dorf einer Klasse. Es ist ein privater Welt-Raum
 * (`createRoom({ klassendorf: true })`), dessen Raumcode nur in der Klassenansicht steht (Mechanik der Klassenräume #151,
 * Eintrag mit `dorf`). Die Leitung der Klasse ist zugleich Raumleitung; nur sie darf „Ruhe bitte“, Tische für die Klasse
 * öffnen, die Turnierbühne nutzen und das Dorf schließen. Es gibt keine Daten je Kind, keinen Sprachchat und keinen Freitext.
 */

/** Merkzettel (nur diese Sitzung): die Leitung hat den Raum angelegt, der Eintrag in der Klasse folgt, sobald sie Raumleitung ist. */
export const KLASSENDORF_PENDING_KEY = 'brett-und-blatt:klassendorf-offen';

export interface VillagePending {
  room: string;
  classCode: string;
}

export function rememberVillage(pending: VillagePending, storage: Pick<Storage, 'setItem'> | null = globalThis.sessionStorage ?? null): void {
  try {
    storage?.setItem(KLASSENDORF_PENDING_KEY, JSON.stringify(pending));
  } catch {
    /* ohne Speicher bleibt der Raum offen, steht aber nicht in der Klasse */
  }
}

export function readPendingVillage(storage: Pick<Storage, 'getItem'> | null = globalThis.sessionStorage ?? null): VillagePending | null {
  try {
    const raw = storage?.getItem(KLASSENDORF_PENDING_KEY);
    const v = raw ? (JSON.parse(raw) as Partial<VillagePending>) : null;
    return v && typeof v.room === 'string' && typeof v.classCode === 'string' ? { room: v.room, classCode: v.classCode } : null;
  } catch {
    return null;
  }
}

export function clearPendingVillage(storage: Pick<Storage, 'removeItem'> | null = globalThis.sessionStorage ?? null): void {
  try {
    storage?.removeItem(KLASSENDORF_PENDING_KEY);
  } catch {
    /* egal */
  }
}

type ViewRooms = Pick<ClassView, 'rooms'>;

/** Der Eintrag des Klassendorfs in der Klassenansicht (höchstens einer). */
export const villageEntry = (view: ViewRooms | null | undefined) => view?.rooms.find((r) => r.dorf === true) ?? null;

/** Die Tische der Klasse (alle Räume außer dem Dorf) für das Schwarze Brett. */
export const classTables = (view: ViewRooms | null | undefined) => (view?.rooms ?? []).filter((r) => r.dorf !== true);

/**
 * Darf diese Person ins Klassendorf `code`? Nur Mitglieder (`view.me`) der Klasse, in deren Liste das Dorf steht, oder die
 * Leitung, die es gerade anlegt (`pending`). Alles andere ist ein fremder Raumcode.
 */
export function mayEnterVillage(view: Pick<ClassView, 'me' | 'rooms'> | null | undefined, code: string, pending: VillagePending | null = null): boolean {
  if (!view?.me) return false;
  return view.rooms.some((r) => r.dorf === true && r.code === code) || pending?.room === code;
}

export interface VillageTools {
  /** Mitglied der Klasse, in der das Dorf steht. */
  member: boolean;
  /** Leitung der Klasse und zugleich Raumleitung dieses Raums: nur sie bekommt die Werkzeuge. */
  tools: boolean;
}

export function villageTools(view: Pick<ClassView, 'me' | 'lead'> | null | undefined, room: Pick<RoomMessage, 'hostId'> | null | undefined, you: string | null | undefined): VillageTools {
  const member = Boolean(view?.me);
  return { member, tools: member && view?.lead === true && Boolean(you) && room?.hostId === you };
}

/** Die Turnier-Oberfläche der Klasse (Turniere und Spieleabend); nur die Leitung bekommt den Link. */
export const turnierLink = (tools: VillageTools): string | null => (tools.tools ? paths.tournaments : null);

/** Text am Rand des Dorfs für „Ruhe bitte“ (Banner für alle, solange sie an ist). */
export const QUIET_TEXT = 'Ruhe bitte: Die Leitung hat Schnellsätze, Emotes und Gesten für alle ausgeschaltet.';
