/**
 * Kurze Erklärung der Auszählung am Partieende (#2381) – genau so, wie `areaScore` in `board.ts` rechnet:
 * Flächenwertung mit Steinen und umschlossenem Gebiet, tote Steine heruntergenommen, Komi für Weiß.
 */
import { BLACK, WHITE } from '../board';
import { scoreOf, type GoState } from '../rules';

const points = (n: number) => String(n).replace('.', ',');

export function explainScore(view: GoState): string[] | null {
  const reason = view.end?.reason;
  if (reason !== 'score' && reason !== 'passes') return null;
  const { black, white, owner } = scoreOf(view);
  const dead = new Set(view.dead);
  const stones = (color: number) => view.board.filter((v, p) => v === color && !dead.has(p)).length;
  const area = (color: number) => owner.filter((v) => v === color).length;
  const neutral = owner.length - area(BLACK) - area(WHITE);
  const line = (mark: string, color: number) => `${mark}: ${stones(color)} ${stones(color) === 1 ? 'Stein' : 'Steine'} + ${area(color) - stones(color)} Gebiet`;
  return [
    'Gezählt wird die Fläche: eigene Steine auf dem Brett und freie Punkte, die nur an die eigene Farbe grenzen.',
    `${line('Schwarz', BLACK)} = ${points(black)} Punkte.`,
    `${line('Weiß', WHITE)}${view.komi ? ` + ${points(view.komi)} Komi (Ausgleich fürs Anfangen von Schwarz)` : ''} = ${points(white)} Punkte.`,
    [
      neutral > 0 ? `Neutrale Punkte: ${neutral}, sie zählen für niemanden.` : '',
      dead.size > 0 ? `Tote Steine: ${dead.size}, sie wurden vor dem Zählen heruntergenommen.` : '',
      'Gefangene zählen nicht extra.',
    ]
      .filter(Boolean)
      .join(' '),
  ];
}
