/** Die letzte Aktion (#2313) als deutsche Zeile; Farben und Radfelder stehen im Spielstand als Kennungen. */
import { UNO_COLOR_NAMES } from '../describe';
import type { SpinField, UnoState } from '../types';

const SPIN_NAMES: Record<SpinField, string> = {
  colorDraw: 'Ziehen',
  wildColorDraw: 'Joker ziehen',
  colorDiscard: 'Farbe abwerfen',
  swapHands: 'Handtausch',
  doubleSpin: 'Doppel-Dreh',
};

export function lastActionText(
  action: NonNullable<UnoState['lastAction']>,
  nameOf: (seat: number) => string,
  cardName: string | null,
): string {
  let text = action.text
    .replace(/\b(red|yellow|green|blue|orange|teal|purple|pink)\b/g, (color) => UNO_COLOR_NAMES[color as keyof typeof UNO_COLOR_NAMES])
    .replace(/Glücksrad: (\w+)/, (all, field: string) => (field in SPIN_NAMES ? `Glücksrad: ${SPIN_NAMES[field as SpinField]}` : all))
    .replace(/Spieler (\d+)/, (_, n: string) => nameOf(Number(n) - 1));
  if (cardName) text = text.replace(/^(Karte|Jump-In) gelegt$/, (_, kind: string) => (kind === 'Karte' ? `${cardName} gelegt` : `${cardName} reingeworfen`));
  if (action.target !== undefined && action.text === 'Hände getauscht') text = `Hände mit ${nameOf(action.target)} getauscht`;
  return `${nameOf(action.player)}: ${text}`;
}
