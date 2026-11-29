import { mathCardLabel } from './rules';
import type { CardFace, UnoCard, UnoOptions, UnoState } from './types';

export type UnoStateLike = {
  options?: Partial<UnoOptions>;
  side?: 'light' | 'dark';
};

/**
 * Liefert eine dynamische Funktionsbeschreibung für eine Eins!-Karte
 * unter Berücksichtigung von Hausregeln (wie 7-0 Handtausch, Mathe-Karten etc.).
 */
export function unoCardDescription(
  cardOrFace: UnoCard | CardFace | string,
  state?: UnoStateLike,
): string {
  const text = describeFace(cardOrFace, state);
  const side = state?.side ?? 'light';
  const face =
    typeof cardOrFace === 'string' ? null : 'front' in cardOrFace ? (side === 'dark' && cardOrFace.back ? cardOrFace.back : cardOrFace.front) : cardOrFace;
  // Glücksrad (#1039): Spin-Karten lassen danach am Rad drehen.
  return face?.spin ? `${text} · Spin-Karte: danach am Glücksrad drehen` : text;
}

function describeFace(
  cardOrFace: UnoCard | CardFace | string,
  state?: UnoStateLike,
): string {
  const options = state?.options ?? {};
  const side = state?.side ?? 'light';

  let face: CardFace;
  let cardId: string | undefined;

  if (typeof cardOrFace === 'string') {
    face = { color: 'wild', type: cardOrFace as CardFace['type'] };
  } else if ('front' in cardOrFace) {
    cardId = cardOrFace.id;
    face = side === 'dark' && cardOrFace.back ? cardOrFace.back : cardOrFace.front;
  } else {
    face = cardOrFace;
  }

  const { type } = face;

  // Sonderregeln nach Typ
  switch (type) {
    case 'skip':
      return 'Aussetzen: Nächster Spieler setzt aus';
    case 'skipAll':
      return 'Alle aussetzen: Alle anderen Spieler setzen aus';
    case 'reverse':
      return 'Richtungswechsel: Spielrichtung dreht sich um';
    case 'draw1':
      return 'Zieh 1: Nächster Spieler zieht 1 Karte';
    case 'draw2':
      return 'Zieh 2: Nächster Spieler zieht 2 Karten';
    case 'wildDraw4':
      return 'Farbwahl & Zieh 4: Farbe wünschen, nächster zieht 4 Karten';
    case 'wildReverseDraw4':
      return 'Farbwahl & Richtungswechsel: Nächster zieht 4 Karten';
    case 'flipDraw5':
      return 'Farbwahl & Zieh 5: Auf dunkle Seite drehen & nächster zieht 5 Karten';
    case 'draw4':
      return 'Zieh 4: Nächster Spieler zieht 4 Karten';
    case 'discardAll':
      return 'Alle abwerfen: Alle Karten dieser Farbe von der Hand mit ablegen';
    case 'wildDraw6':
      return 'Farbwahl & Zieh 6: Farbe wünschen, nächster zieht 6 Karten';
    case 'wildDraw10':
      return 'Farbwahl & Zieh 10: Farbe wünschen, nächster zieht 10 Karten';
    case 'flip':
      return 'Flip: Alle Karten auf die andere Seite drehen';
    case 'roulette':
      return 'Farbroulette: Nächster wählt eine Farbe und zieht, bis sie kommt';
    case 'wildSwap':
      return 'Farbwahl & Handtausch: Farbe wünschen & Handkarten mit einem Spieler tauschen';
    case 'wildTargetDraw2':
      return 'Farbwahl & Zielspieler: Gewählter Spieler zieht 2 Karten';
    case 'wild':
      return 'Farbe frei wählen';
    case 'hit2':
      return 'Drück 2 Mal: Nächster Spieler drückt zweimal auf den Werfer';
    case 'tradeHands':
      return 'Handtausch: Handkarten mit einem Spieler deiner Wahl tauschen';
    case 'wildAllHit':
      return 'Farbwahl & Alle drücken: Alle anderen drücken einmal auf den Werfer';
    case 'wildHitFire':
      return 'Farbwahl & Dauerfeuer: Nächster drückt, bis Karten kommen, und setzt aus';
    case '7':
      if (options.sevenZero === 'on') {
        return '7: Handkarten mit einem beliebigen Mitspieler tauschen';
      }
      break;
    case '0':
      if (options.sevenZero === 'on') {
        return '0: Alle Spieler geben ihre Handkarten in Spielrichtung weiter';
      }
      break;
  }

  // Zahlenkarten (inkl. Mathe-Modus falls aktiv)
  if (options.mathLabels === 'on' && cardId) {
    const expr = mathCardLabel(type, cardId);
    if (expr) {
      return `Zahlenkarte ${type} (Aufgabe: ${expr})`;
    }
  }

  return `Zahlenkarte ${type}`;
}
