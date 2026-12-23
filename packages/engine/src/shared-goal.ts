import type { OptionSpec, Result, SeatId } from './types';

/*
 * Gemeinsame Wertung (#2346): Statt der Rangliste spielt die ganze Klasse auf ein gemeinsames Ziel hin, wie beim Turmbau.
 * Ziel ist ein Anteil in Prozent; was gezählt wird, legt jedes Spiel fest. Standard bleibt die Rangliste.
 */

export const SCORING_OPTION_ID = 'scoring';
export const SHARED_TARGET_OPTION_ID = 'classGoal';

/** Die zwei Optionen; `counted` sagt in einem Satz, was beim gemeinsamen Ziel zählt. */
export function sharedGoalOptions(counted: string): OptionSpec[] {
  return [
    {
      id: SCORING_OPTION_ID,
      label: 'Wertung',
      description: `Gemeinsames Klassenziel: alle gewinnen oder verlieren zusammen. ${counted}`,
      choices: [
        { value: 'ranking', label: 'Rangliste' },
        { value: 'shared', label: 'Gemeinsames Klassenziel' },
      ],
      default: 'ranking',
    },
    {
      id: SHARED_TARGET_OPTION_ID,
      label: 'Klassenziel',
      choices: ['40', '60', '80'].map((value) => ({ value, label: `${value} %` })),
      default: '60',
      when: { [SCORING_OPTION_ID]: ['shared'] },
    },
  ];
}

/** Das Ziel in Prozent, oder `undefined` bei der Rangliste. */
export function sharedTargetOf(options: Record<string, string>): number | undefined {
  if (options[SCORING_OPTION_ID] !== 'shared') return undefined;
  const target = Number(options[SHARED_TARGET_OPTION_ID]);
  return [40, 60, 80].includes(target) ? target : 60;
}

/** Erreichter Anteil in ganzen Prozent (abgerundet, damit „erreicht“ nie durch Runden entsteht). */
export function sharedPercent(done: number, max: number): number {
  return max > 0 ? Math.max(0, Math.min(100, Math.floor((done / max) * 100))) : 0;
}

/** Ergebnis einer gemeinsamen Wertung: alle Plätze gewinnen oder niemand. */
export function sharedResult(done: number, max: number, target: number, winners: SeatId[]): Result {
  const percent = sharedPercent(done, max);
  return percent >= target
    ? { kind: 'win', winners, reason: `Klassenziel erreicht: ${percent} % (Ziel ${target} %)` }
    : { kind: 'loss', reason: `Klassenziel knapp verfehlt: ${percent} % (Ziel ${target} %)` };
}
