/*
 * Der Nikolaus von Brezelbach (W5, #890, Plan `docs/spiele/brezelbach-weihnacht.md` 4.2): eine Figur, die in acht Stufen
 * wächst – ein alter Bär im Gewand des heiligen Nikolaus von Myra, dem Bischof, der Kindern Gutes tat. Jede Stufe kostet
 * Brezeln (so viele Minuten der eigenen Produktion, mindestens ein Sockelpreis), gekauft wird in der Saison. Jede Stufe
 * lässt alle Gebäude **dauerhaft** mehr backen, die Endstufe zusätzlich. Gespeichert wird nur die höchste erreichte Stufe.
 */

export interface SantaStep {
  /** Stufe 1 bis 8. */
  step: number;
  id: string;
  name: string;
  emoji: string;
  /** Ein kurzer Satz zur Stufe. */
  text: string;
  /** Preis: so viele Minuten der eigenen Produktion … */
  minutes: number;
  /** … mindestens so viele Brezeln. */
  floor: number;
  /** Ertrag in Prozent, den diese Stufe dazugibt. */
  percent: number;
}

export const SANTA_STEPS: readonly SantaStep[] = [
  { step: 1, id: 'mitra', name: 'Bischofsmütze', emoji: '⛪', text: 'Ein alter Bär setzt die Bischofsmütze auf: Der Nikolaus von Mutschelland ist da.', minutes: 20, floor: 2_000, percent: 2 },
  { step: 2, id: 'mantel', name: 'Roter Mantel', emoji: '🧥', text: 'Der rote Mantel hält warm, wenn er durch den Schnee geht.', minutes: 30, floor: 10_000, percent: 2 },
  { step: 3, id: 'stab', name: 'Bischofsstab', emoji: '🪄', text: 'Der Stab mit der Krümmung erinnert daran, dass ein Hirte auf alle achtet.', minutes: 45, floor: 40_000, percent: 2 },
  { step: 4, id: 'buch', name: 'Goldenes Buch', emoji: '📖', text: 'Im goldenen Buch steht, wer im Dorf Hilfe braucht.', minutes: 60, floor: 150_000, percent: 2 },
  { step: 5, id: 'sack', name: 'Sack mit Gaben', emoji: '🎁', text: 'Nüsse, Äpfel und Mutscheln: Der Sack ist voll für die Kinder.', minutes: 90, floor: 600_000, percent: 2 },
  { step: 6, id: 'schlitten', name: 'Schlitten', emoji: '🛷', text: 'Auf dem Schlitten geht es über die Dächer von Haus zu Haus.', minutes: 120, floor: 2_500_000, percent: 2 },
  { step: 7, id: 'esel', name: 'Esel und Rentiere', emoji: '🦌', text: 'Esel und Rentiere ziehen den Schlitten durch die Winternacht.', minutes: 180, floor: 10_000_000, percent: 2 },
  { step: 8, id: 'fest', name: 'Gabenfest', emoji: '🌟', text: 'Ganz Mutschelland feiert das Gabenfest: Laternen, Lieder und Mutscheln für alle.', minutes: 240, floor: 40_000_000, percent: 10 },
];

export const SANTA_MAX = SANTA_STEPS.length;

export const santaStep = (step: number): SantaStep | undefined => SANTA_STEPS.find((s) => s.step === step);

/** Ertrag in Prozent, den der Nikolaus auf dieser Stufe insgesamt gibt (0 bis 24). */
export const santaPercent = (step: number): number => SANTA_STEPS.filter((s) => s.step <= step).reduce((sum, s) => sum + s.percent, 0);
