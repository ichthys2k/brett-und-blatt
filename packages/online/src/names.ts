import { BLOCKED_WORD_PARTS, cleanCrest, cleanPlayerFigure, parseCrest, parsePlayerFigure, simplifyForFilter } from '@brett-und-blatt/engine';
import { AVATARS, frameField } from './protocol';

export const MAX_NAME_LENGTH = 16;

/**
 * Bereinigt einen Spitznamen: Steuerzeichen raus, Leerraum zusammenfassen,
 * höchstens 16 Zeichen. Gibt null zurück, wenn nichts übrig bleibt oder der Name
 * unpassend ist.
 */
/** Zusätzlich nur für Namen (#2210): Wortstämme aus dem Klassenchat-Filter, die als Schild über einer Figur nichts verloren haben. */
const NAME_ONLY_BLOCKED: readonly string[] = ['scheis', 'vollidiot', 'depp', 'trottel', 'behindert', 'kacke', 'verpiss'];

export function cleanName(raw: string, maxLength = MAX_NAME_LENGTH): string | null {
  const name = Array.from(raw.normalize('NFC').replace(/[\p{C}]/gu, '').replace(/\s+/g, ' ').trim())
    .slice(0, maxLength)
    .join('')
    .trim();
  if (name.length === 0) return null;
  // Die Liste unpassender Wortteile teilen sich Spitznamen und Wortspiele (engine/words.ts).
  const simple = simplifyForFilter(name);
  if (BLOCKED_WORD_PARTS.some((word) => simple.includes(word))) return null;
  return name;
}

/** Ab so vielen Ziffern in Folge sieht ein Name nach Telefonnummer, Geburtsjahr samt Tag oder Hausnummer aus (SRV-B-15). */
export const NAME_MAX_DIGIT_RUN = 4;

/**
 * Spitzname einer Person (Raum, Taverne, Dorf, Brett): wie `cleanName`, lehnt aber Ziffernfolgen ab 4 Stellen ab,
 * damit keine Telefonnummern oder Geburtsdaten als „Name“ vor Fremden stehen. Für Namen von Turnieren, Klassen
 * oder Paketen gilt weiter `cleanName`.
 */
export function cleanPersonName(raw: string, maxLength = MAX_NAME_LENGTH): string | null {
  const name = cleanName(raw, maxLength);
  if (!name) return null;
  const simple = simplifyForFilter(name);
  if (NAME_ONLY_BLOCKED.some((word) => simple.includes(word))) return null;
  // Auch mit Leerzeichen, Punkten oder Strichen zwischen den Ziffern (0 1 7 6 …) zählt die Folge.
  // Geprüft wird auch in anderen Schreibweisen (vollbreit, hochgestellt, andere Schriften).
  const digits = name.normalize('NFKC').replace(/[\s.\-/()]+/g, '');
  return new RegExp(`\\p{Nd}{${NAME_MAX_DIGIT_RUN},}`, 'u').test(digits) ? null : name;
}

export function cleanAvatar(raw: string): string {
  return (AVATARS as readonly string[]).includes(raw) ? raw : AVATARS[0];
}

/**
 * Das Wappen aus einer Nachricht: nur eine gültige Beschreibung in Normalform, und nur, wenn die Person es im Raum
 * zeigen will (`raum:1`). Alles andere wird verworfen; der Raum zeichnet und speichert nie fremden Text.
 */
export function crestField(raw: unknown): { crest?: string } {
  const clean = cleanCrest(raw);
  return clean && parseCrest(clean)?.inRoom ? { crest: clean } : {};
}

/** Setzt oder löscht das Wappen eines Mitglieds (fehlt es in der Nachricht, will die Person keins zeigen). */
export function setCrest(member: { crest?: string }, raw: unknown): void {
  const field = crestField(raw);
  if (field.crest) member.crest = field.crest;
  else delete member.crest;
}

/**
 * Die Spielfigur aus einer Nachricht (#1587): nur eine gültige Beschreibung in Normalform (höchstens 400 Zeichen) und
 * nur, wenn die Person sie im Raum zeigen will (`raum:1`) oder als Profilbild gewählt hat (`bild:figur`). Wie beim
 * Wappen speichert und zeigt der Raum nie fremden Text.
 */
export function figureField(raw: unknown): { figure?: string } {
  const clean = cleanPlayerFigure(raw);
  const spec = clean ? parsePlayerFigure(clean) : null;
  return clean && (spec?.inRoom || spec?.asPicture) ? { figure: clean } : {};
}

/** Setzt oder löscht die Spielfigur eines Mitglieds (fehlt sie in der Nachricht, will die Person keine zeigen). */
export function setFigure(member: { figure?: string }, raw: unknown): void {
  const field = figureField(raw);
  if (field.figure) member.figure = field.figure;
  else delete member.figure;
}

/** Setzt oder löscht den Rahmen eines Mitglieds (fehlt er in der Nachricht, gilt kein Rahmen). */
export function setFrame(member: { frame?: string }, raw: unknown): void {
  const field = frameField(raw);
  if (field.frame) member.frame = field.frame;
  else delete member.frame;
}

/** Ersatz für Name und Bild in Turnieren und Serien, wenn jemand seinen Pass überall löscht; die Ergebnisse bleiben. */
export const DELETED_PASS_NAME = 'Gelöschter Pass';
export const DELETED_PASS_AVATAR = '👤';
