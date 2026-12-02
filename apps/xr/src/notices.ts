/**
 * Anschlagtafel und Regal in der Taverne (VR-Taverne T10, #917): reine Rechnung für die Wandtafeln.
 * Die Anschlagtafel zeigt offene Runden (`GET /rooms/open`), ein Klick führt hinein. Das Regal hält
 * die Spielanleitungen (`howToPlay` aus den Steckbriefen) zum Blättern bereit.
 */
import type { OpenRoomListing } from '@brett-und-blatt/online';
import { ROOM_EMOJIS } from '@brett-und-blatt/online';
import type { Vec3 } from './world';
import { FURNISHINGS, ROOM } from './world';

/** Anschlagtafel an der linken Wand zwischen Kamin und Bank, Blick in den Raum (+x). */
export const NOTICE_BOARD = { position: [-ROOM.halfX + 0.03, 1.45, -0.45] as Vec3, yaw: Math.PI / 2, width: 0.9, height: 0.75 };

/** Regal an der Rückwand; die Anleitungen schweben davor. */
const SHELF = FURNISHINGS.find((f) => f.model === 'regal')!;
export const SHELF_SPOT = { position: [SHELF.position[0], 1.25, SHELF.position[2] + 0.32] as Vec3, yaw: SHELF.yaw };

/** So viele Runden passen auf die Tafel. */
export const NOTICE_MAX = 5;

/** Eine Zeile der Anschlagtafel. */
export interface Notice {
  code: string;
  label: string;
  /** Die Partie läuft schon: Antippen heißt zuschauen (#1122). */
  watch: boolean;
}

/**
 * Runden für die Tafel, ohne Turnier-Ausschreibungen und ohne den eigenen Raum: erst die mit
 * freiem Platz (neueste zuerst), dann laufende Partien zum Zuschauen (#1122), auch volle.
 */
export function noticeEntries(rooms: readonly OpenRoomListing[], ownCode: string | null, max = NOTICE_MAX): Notice[] {
  const candidates = rooms.filter((r) => !r.tournament && r.code !== ownCode && (r.running || r.filledSeats < r.totalSeats));
  const open = candidates.filter((r) => !r.running).sort((a, b) => b.updatedAt - a.updatedAt);
  const running = candidates.filter((r) => r.running).sort((a, b) => b.updatedAt - a.updatedAt);
  return [...open, ...running].slice(0, max).map((r) =>
    r.running
      ? { code: r.code, watch: true, label: `👀 ${r.gameEmoji} ${r.gameName} · ${r.hostAvatar} ${r.hostName} · läuft` }
      : { code: r.code, watch: false, label: `${r.gameEmoji} ${r.gameName} · ${r.hostAvatar} ${r.hostName} · ${r.filledSeats}/${r.totalSeats}` },
  );
}

/** Ist das ein Raumcode aus vier Emojis des Vorrats (Daten vom Server nie ungeprüft in die Adresse)? */
export function isListingCode(code: string): boolean {
  const parts = [...code];
  return parts.length === 4 && parts.every((p) => (ROOM_EMOJIS as readonly string[]).includes(p));
}

/** Text in Zeilen mit höchstens `max` Zeichen umbrechen (an Wortgrenzen; überlange Wörter werden geteilt). */
export function wrapText(text: string, max: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    let w = word;
    while (w.length > max) {
      if (line) {
        lines.push(line);
        line = '';
      }
      lines.push(w.slice(0, max));
      w = w.slice(max);
    }
    if (!line) line = w;
    else if (line.length + 1 + w.length <= max) line += ` ${w}`;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Eine Anleitung in Seiten zu je `rows` Zeilen; jeder Absatz beginnt neu, Seiten werden möglichst gefüllt. */
export function bookPages(paragraphs: readonly string[], max = 46, rows = 9): string[][] {
  const pages: string[][] = [];
  let page: string[] = [];
  for (const p of paragraphs) {
    const lines = wrapText(p, max);
    // Absatz passt nicht mehr ganz auf die Seite: neue Seite (außer er ist länger als eine Seite).
    if (page.length > 0 && page.length + 1 + lines.length > rows) {
      pages.push(page);
      page = [];
    }
    if (page.length > 0) page.push('');
    for (const l of lines) {
      if (page.length >= rows) {
        pages.push(page);
        page = [];
      }
      page.push(l);
    }
  }
  if (page.length) pages.push(page);
  return pages.length ? pages : [['(Keine Anleitung)']];
}
