/*
 * Belegung der Bauansicht als Daten: Wer die Steuerung ändern will, ändert sie hier. Was jede Handlung tut, steht in
 * `Bauleiste.tsx` (`useTue`) und `steuerung.ts`. Belegung nach dem Gesamtplan, Abschnitt „Gesten und Tasten“.
 */
import type { Dir } from '@brett-und-blatt/fabrik';
import type { InputIntent, InputSourceMode, PromptItem } from '@brett-und-blatt/ui';
import { MOUSE, TOUCH } from 'three';

export type Handlung =
  | { art: 'schritt'; dir: Dir }
  /** Feld benutzen: Bahn anfangen und bauen, Haus setzen, abreißen, drehen, nachsehen. */
  | { art: 'benutzen' }
  /** Angefangenes verwerfen, sonst zwischen Feld und Werkzeugleiste wechseln. */
  | { art: 'abbrechen' }
  | { art: 'abreissen' }
  | { art: 'drehen' }
  /** Rahmen ziehen und als Bauplan kopieren. */
  | { art: 'kopieren' }
  /** Rahmen ziehen und falten; schnelle Bahn. */
  | { art: 'falten' }
  | { art: 'schnell' }
  | { art: 'zurueck' }
  | { art: 'vor' }
  | { art: 'zoom'; faktor: number }
  | { art: 'werkzeug'; nummer: number };

/** Tasten. Pfeile, Enter und Esc kommen über `ABSICHTEN`. */
export const TASTEN: readonly { taste: string; strg?: true; handlung: Handlung }[] = [
  { taste: 'z', strg: true, handlung: { art: 'zurueck' } },
  { taste: 'y', strg: true, handlung: { art: 'vor' } },
  { taste: 'Delete', handlung: { art: 'abreissen' } },
  { taste: 'r', handlung: { art: 'drehen' } },
  { taste: 'k', handlung: { art: 'kopieren' } },
  { taste: 'f', handlung: { art: 'falten' } },
  { taste: 'b', handlung: { art: 'schnell' } },
  { taste: '+', handlung: { art: 'zoom', faktor: 0.8 } },
  { taste: '-', handlung: { art: 'zoom', faktor: 1.25 } },
  ...[0, 1, 2, 3, 4, 5].map((nummer) => ({ taste: String(nummer + 1), handlung: { art: 'werkzeug' as const, nummer } })),
];

/** Maus und Finger je nachdem, ob ein Werkzeug in der Hand ist. `null`: Die Geste gehört dem Werkzeug. */
export const ZEIGER = {
  schauen: { mouseButtons: { LEFT: MOUSE.PAN, MIDDLE: MOUSE.ROTATE, RIGHT: MOUSE.ROTATE }, touches: { ONE: TOUCH.PAN, TWO: TOUCH.DOLLY_ROTATE } },
  bauen: { mouseButtons: { LEFT: null, MIDDLE: MOUSE.ROTATE, RIGHT: MOUSE.PAN }, touches: { ONE: null, TWO: TOUCH.DOLLY_PAN } },
} as const;

/**
 * Controller, solange der Zeiger auf dem Feld steht: Steuerkreuz oder linker Stick, A, B, X, Y, LB, RB, LT und RT. Der rechte
 * Stick schiebt die Ansicht. Von der Tastatur kommen nur die Pfeile, Enter und Esc. Steuerkreuz und A genügen für alles.
 */
export const ABSICHTEN: Partial<Record<InputIntent, Handlung>> = {
  up: { art: 'schritt', dir: 3 },
  right: { art: 'schritt', dir: 0 },
  down: { art: 'schritt', dir: 1 },
  left: { art: 'schritt', dir: 2 },
  confirm: { art: 'benutzen' },
  cancel: { art: 'abbrechen' },
  inspect: { art: 'abreissen' },
  secondary: { art: 'drehen' },
  zonePrev: { art: 'zurueck' },
  zoneNext: { art: 'vor' },
  scrollUp: { art: 'zoom', faktor: 1.15 },
  scrollDown: { art: 'zoom', faktor: 0.87 },
};

/** Tastenleiste am unteren Rand, solange ein Controller benutzt wird. */
export const HINWEISE_CONTROLLER: readonly PromptItem[] = [
  { key: 'A', label: 'Benutzen' },
  { key: 'B', label: 'Werkzeuge' },
  { key: 'X', label: 'Abreißen' },
  { key: 'Y', label: 'Drehen' },
  { key: 'LB/RB', label: 'Zurück/Vor' },
  { key: 'LT/RT', label: 'Zoom' },
];

/** Hilfesätze je Eingabe, wo sie sich unterscheiden. */
export const HILFE: Record<InputSourceMode, { bahn: string; weiter: string; ende: string; drehen: string; abreissen: string; tragen: string; esel: string; rahmen: string; ecke: string; plan: string; falten: string; entfalten: string; gegenueber: string; schnell: string }> = {
  pointer: {
    bahn: 'Zieh eine Bahn oder tippe Anfang und Ende an.', weiter: 'Der Anfang steht. Wohin soll die Bahn?', ende: 'So bauen? Tippe noch einmal auf das Ende.',
    drehen: 'Tippe auf ein Bahnfeld, es dreht sich ein Stück weiter.', abreissen: 'Tippe an oder wische über alles, was weg soll.',
    tragen: 'Tippe auf den Acker, um Korn zu holen.',
    esel: 'Tippe auf das Haus, an dem der Esel holen soll.',
    rahmen: 'Zieh einen Rahmen um das, was du kopieren willst.',
    ecke: 'Eine Ecke steht. Tippe auf die Ecke gegenüber.',
    plan: 'Zieh den Plan an seinen Platz oder tippe dorthin. Dann „Bauen“.',
    falten: 'Zieh einen Rahmen um Werkstätten, die zusammen laufen. Ein gefaltetes Haus tippst du an, dann geht es wieder auf.',
    entfalten: 'Antippen faltet es wieder auf.',
    gegenueber: 'Tippe auf die Ecke gegenüber, dann wird daraus ein Haus.',
    schnell: 'Tippe auf eine Bahn, dann wird sie doppelt so schnell. Oder zieh eine neue.',
  },
  gamepad: {
    bahn: 'A setzt den Anfang der Bahn.', weiter: 'Zieh die Bahn mit dem Steuerkreuz.', ende: 'Mit A bauen, mit B verwerfen.',
    drehen: 'A dreht das Bahnfeld ein Stück weiter.', abreissen: 'A reißt ab, was hier steht.',
    tragen: 'A holt oder bringt Waren an diesem Haus.',
    esel: 'A wählt das Haus, an dem der Esel holen soll.',
    rahmen: 'A setzt die erste Ecke des Rahmens.',
    ecke: 'Geh mit dem Steuerkreuz zur Ecke gegenüber, dann A.',
    plan: 'Schieb den Plan mit dem Steuerkreuz. A führt zu „Bauen“, B verwirft.',
    falten: 'A setzt die erste Ecke um Werkstätten, die zusammen laufen. Auf einem gefalteten Haus klappt A es auf.',
    entfalten: 'A faltet es wieder auf.',
    gegenueber: 'A faltet sie zu einem Haus.',
    schnell: 'A macht diese Bahn doppelt so schnell. Auf freier Wiese beginnt A eine neue.',
  },
  keyboard: {
    bahn: 'Enter setzt den Anfang der Bahn.', weiter: 'Zieh die Bahn mit den Pfeiltasten.', ende: 'Mit Enter bauen, mit Esc verwerfen.',
    drehen: 'Enter dreht das Bahnfeld ein Stück weiter.', abreissen: 'Enter reißt ab, was hier steht.',
    tragen: 'Enter holt oder bringt Waren an diesem Haus.',
    esel: 'Enter wählt das Haus, an dem der Esel holen soll.',
    rahmen: 'Enter setzt die erste Ecke des Rahmens.',
    ecke: 'Geh mit den Pfeiltasten zur Ecke gegenüber, dann Enter.',
    plan: 'Schieb den Plan mit den Pfeiltasten. Enter führt zu „Bauen“, Esc verwirft.',
    falten: 'Enter setzt die erste Ecke um Werkstätten, die zusammen laufen. Auf einem gefalteten Haus klappt Enter es auf.',
    entfalten: 'Enter faltet es wieder auf.',
    gegenueber: 'Enter faltet sie zu einem Haus.',
    schnell: 'Enter macht diese Bahn doppelt so schnell. Auf freier Wiese beginnt Enter eine neue.',
  },
};
