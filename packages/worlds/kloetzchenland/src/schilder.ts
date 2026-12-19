/*
 * Schilder von Klötzchenland (Welten-Ausbau 3.W2, Teil 2). Reine Daten und Rechnung ohne three, React und DOM.
 *
 * Ein Schild zeigt nie Freitext, sondern einen Textbaustein aus dieser festen Liste (Jugendschutz, `docs/jugendschutz.md`,
 * CLAUDE.md „Soziale Funktionen“: Fremde sehen nur feste Bausteine, nie frei beschriftbare Objekte). Im Block steht nur eine
 * Zahl, der Zustand `meta` (0..255, schon Teil des Delta-Formats): 0 = unbeschriftet, n = Baustein n − 1. Im Netz, im Speicher und
 * auf dem Server reist also nur diese Zahl; angezeigt wird ausschließlich Text aus diesem Katalog. Eine Zahl außerhalb der Liste
 * (alter oder fremder Client) zeigt ein leeres Schild. Neue Bausteine nur hinten anhängen, nie umsortieren oder löschen, sonst
 * ändert sich der Text gespeicherter Schilder; höchstens 64 (eine Zahl bleibt im Bereich eines Bytes mit viel Luft).
 */

export interface SchildGruppe {
  id: string;
  label: string;
  /** Texte der Gruppe (höchstens 8, damit sie in ein Auswahlrad passen). */
  texte: readonly string[];
}

/** Bausteine nach Gruppen; die Reihenfolge ergibt die Zustandszahl (Gruppe für Gruppe). */
export const SCHILD_GRUPPEN: readonly SchildGruppe[] = [
  { id: 'wege', label: 'Wege', texte: ['Willkommen!', 'Zum Dorf', 'Zum Wald', 'Zum See', 'Zum Berg', 'Zur Höhle', 'Zum Spielplatz', 'Zum Garten'] },
  { id: 'orte', label: 'Orte', texte: ['Mein Haus', 'Unser Haus', 'Bauplatz', 'Werkstatt', 'Aussichtsplatz', 'Rastplatz', 'Brücke', 'Turm'] },
  { id: 'hinweise', label: 'Hinweise', texte: ['Bitte klopfen', 'Hier wird gebaut', 'Vorsicht, Stufe', 'Vorsicht, Wasser', 'Leise bitte', 'Platz für alle', 'Mitspielen erlaubt', 'Bitte nichts abbauen'] },
  { id: 'richtung', label: 'Richtung', texte: ['Geradeaus', 'Links', 'Rechts', 'Hinauf', 'Hinab', 'Hier entlang', 'Zurück'] },
  { id: 'gruesse', label: 'Grüße', texte: ['Hallo!', 'Viel Spaß!', 'Danke!', 'Schön hier', 'Gute Reise', 'Bis bald!'] },
];

/** Alle Bausteine in Zustandsreihenfolge. */
export const SCHILD_TEXTE: readonly string[] = SCHILD_GRUPPEN.flatMap((g) => g.texte);

/** Höchstzahl der Bausteine; die Liste darf wachsen, aber nie über diese Grenze. */
export const SCHILD_MAX_TEXTE = 64;

/** Name des unbeschrifteten Schilds. */
export const SCHILD_LEER = 'Leeres Schild';

/** Der Baustein zum Zustand, oder `null` (leeres Schild, auch bei einer Zahl außerhalb der Liste). */
export function schildText(meta: number): string | null {
  return Number.isInteger(meta) && meta >= 1 && meta <= SCHILD_TEXTE.length ? SCHILD_TEXTE[meta - 1]! : null;
}

/** Ob der Zustand zu einem Baustein der Liste gehört oder 0 (leer) ist. */
export function isSchildMeta(meta: number): boolean {
  return Number.isInteger(meta) && meta >= 0 && meta <= SCHILD_TEXTE.length;
}

/** Zustand zu einem Baustein (`null`, wenn er nicht in der Liste steht – Freitext gibt es nicht). */
export function schildMetaOf(text: string): number | null {
  const i = SCHILD_TEXTE.indexOf(text);
  return i < 0 ? null : i + 1;
}

/** Schaltet reihum zum nächsten Baustein; nach dem letzten kommt das leere Schild, danach der erste. Ungültiges beginnt vorn. */
export function nextSchildMeta(meta: number): number {
  if (!isSchildMeta(meta)) return 1;
  return meta >= SCHILD_TEXTE.length ? 0 : meta + 1;
}

/** Springt zum Anfang der nächsten Gruppe (schneller durch die Liste); nach der letzten Gruppe kommt das leere Schild. */
export function nextSchildGruppeMeta(meta: number): number {
  if (!isSchildMeta(meta)) return 1;
  let start = 1;
  for (const g of SCHILD_GRUPPEN) {
    const end = start + g.texte.length;
    if (meta >= start && meta < end) return end > SCHILD_TEXTE.length ? 0 : end;
    start = end;
  }
  return 1; // vom leeren Schild zum ersten Baustein
}

/** Kurzer Text fürs Ereignisband beim Blick auf ein Schild. */
export function schildLabel(meta: number): string {
  const t = schildText(meta);
  return t ? `Schild „${t}“: nächster Text` : 'Schild: Text wählen';
}
