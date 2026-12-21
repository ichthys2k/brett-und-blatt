/*
 * Greifen zwischen Freunden (Movement-Reste #2064, Vorhaben #1758): Form der Ereignisse auf dem Draht.
 * Gilt für jede Welt; die Spielregeln (Einladung, Zustimmung, Abstand, Ablauf) stehen in
 * `packages/welt3d/src/light/playerGrab.ts` und `grabLink.ts`. Der Server prüft nur Form, Absender, Umkreis, Rate und
 * dass es nie in einer öffentlichen Welt (Dorf, Taverne, offener Raum) durchgeht.
 *
 * Jugendschutz (`docs/jugendschutz.md`, Abschnitt Greifen): nur feste Bausteine, kein Text; immer an genau eine Person
 * gerichtet; ohne Zustimmung geschieht nichts.
 */

/** Ereignisart auf dem Draht: `{ k:'e', p:{ type:'grab', op, by, to } }`. */
export const GRAB_EVENT_TYPE = 'grab';
/** `invite` = Einladung zum Mitnehmen, `ja`/`nein` = Antwort, `los` = Loslassen bzw. Ende (von beiden Seiten). */
export const GRAB_OPS = ['invite', 'ja', 'nein', 'los'] as const;
export type GrabOp = (typeof GRAB_OPS)[number];
/** So nah müssen beide für eine Einladung sein (Blöcke, entspricht `GRAB_REACH` der Welten). */
export const GRAB_INVITE_RADIUS = 2.5;

export const isGrabOp = (v: unknown): v is GrabOp => typeof v === 'string' && (GRAB_OPS as readonly string[]).includes(v);

const isMemberId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 48;

/** Form eines Greif-Ereignisses (schon als Objekt gelesen): gerichtet, Absender stimmt, nur feste Felder. */
export function grabEventValid(e: Record<string, unknown>, senderId: string, directed: boolean): boolean {
  if (e.type !== GRAB_EVENT_TYPE || !isGrabOp(e.op)) return false;
  if (!directed || e.by !== senderId || !isMemberId(e.to) || e.to === senderId) return false;
  // Nichts außer den festen Feldern (Schlüssel prüfen, damit niemand Text einschmuggelt).
  return Object.keys(e).every((k) => k === 'type' || k === 'op' || k === 'by' || k === 'to' || k === 'v');
}

/** Welche Greif-Operation steckt im Draht (`{k:'e', p:{type:'grab'}}`)? `null` bei allem anderen, `'bad'` bei unbekannter Operation. */
export function grabKindOf(payload: string): GrabOp | 'bad' | null {
  if (!payload.includes('"grab"')) return null;
  try {
    const wire = JSON.parse(payload) as { k?: unknown; p?: { type?: unknown; op?: unknown } } | null;
    if (!wire || wire.k !== 'e' || !wire.p || typeof wire.p !== 'object') return null;
    if (wire.p.type !== GRAB_EVENT_TYPE) return null;
    return isGrabOp(wire.p.op) ? wire.p.op : 'bad';
  } catch {
    return null;
  }
}
