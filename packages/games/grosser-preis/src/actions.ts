/*
 * Aktionsfelder (#2297, Etappe 5): kleine Spiele ohne Handys der Kinder, nach den „Minispielen“ der früheren App. Reine Daten und
 * Logik; die Begriffe dazu stehen in `actionWords.ts` und kommen nie in den Spielstand (sie liest nur die Oberfläche der Leitung).
 * Weggelassen: „Der längste Atem“ (Luft anhalten bis zum Abbruch) und das Bibel-Quiz (braucht eigene Rätsel; eigenes Spiel).
 */
import { compileTemplate, instantiate, type Rng } from '@brett-und-blatt/engine';

export interface ActionInfo {
  title: string;
  material: string;
  text: string;
  /** Countdown in Sekunden; 0: Stoppuhr, die je Team angehalten werden kann. */
  seconds: number;
}

export interface BuiltinAction extends ActionInfo {
  /** Nummer des Minispiels in der früheren App (`minigameId`). */
  id: number;
  /** Kopfrechnen: Die Aufgaben stehen an der Wand. */
  math?: true;
}

/** Eigene Aktion einer Tafel. */
export interface CustomAction {
  title: string;
  text: string;
  seconds: number;
}

/** Wert eines Felds: Nummer einer eingebauten oder eine eigene Aktion. */
export type BoardAction = number | CustomAction;

export const ACTION_TITLE_MAX = 60;
export const ACTION_TEXT_MAX = 300;
export const ACTION_SECONDS_MAX = 600;

export const ACTIONS: readonly BuiltinAction[] = [
  { id: 1, title: 'Flaschen-Flip', seconds: 120, material: 'Eine 0,5-l-Plastikflasche, halb voll und fest verschlossen', text: 'Jedes Team schickt eine Person nach vorn. Auf „Los“ versuchen alle, die Flasche so zu werfen, dass sie stehen bleibt. Jeder geglückte Wurf gibt einen Strich.' },
  { id: 2, title: 'Pantomime-Sprint', seconds: 180, material: 'Begriffe von der Leitung', text: 'Eine Person je Team stellt dem eigenen Team Begriff für Begriff pantomimisch dar. Ohne Worte und Geräusche! Jeder erratene Begriff gibt einen Strich.' },
  { id: 3, title: 'Kartenhaus-Statik', seconds: 300, material: 'Ein Kartenspiel je Team', text: 'Jedes Team baut ein möglichst hohes und stabiles Kartenhaus. Fällt es um, beginnt es neu. Am Ende zählt die Höhe.' },
  { id: 4, title: 'Schere-Stein-Papier-Staffel', seconds: 120, material: 'Kein Material', text: 'Die Teams stellen sich in Reihen auf, die Ersten spielen gegeneinander. Wer verliert, geht ans Ende der eigenen Reihe; wer gewinnt, fordert die erste Person eines anderen Teams. Welches Team arbeitet sich am schnellsten durch?' },
  { id: 5, title: 'Montagsmaler', seconds: 240, material: 'Tafel oder Whiteboard und Stifte', text: 'Eine Person zeichnet an der Tafel, ihr Team rät. Zahlen und Buchstaben sind tabu! Jeder erratene Begriff gibt einen Strich.' },
  { id: 6, title: 'Wörterkette', seconds: 180, material: 'Kein Material', text: 'Die Leitung nennt ein Wort, z. B. „Hausboot“. Das nächste Team bildet sofort ein Wort mit dem letzten Buchstaben, z. B. „Tür“. Wer länger als 3 Sekunden zögert, verliert die Runde.' },
  { id: 7, title: 'Kopfrechen-Duell', seconds: 120, material: 'Die Aufgaben stehen an der Wand', text: 'Die Teams rechnen abwechselnd im Kopf. Jedes richtige Ergebnis gibt einen Strich.', math: true },
  { id: 8, title: 'ABC-Liste', seconds: 180, material: 'Ein Blatt Papier und ein Stift je Team', text: 'Die Leitung nennt ein Thema. Jedes Team sucht zu möglichst vielen Buchstaben des Alphabets einen passenden Begriff. Die meisten gültigen Wörter gewinnen.' },
  { id: 9, title: 'Papierflieger-Weitwurf', seconds: 240, material: 'Ein DIN-A4-Blatt je Team', text: 'Jedes Team faltet gemeinsam einen Papierflieger. Danach fliegen sie von einer Linie aus in eine freie Richtung, nie auf Personen. Der weiteste Flug gewinnt.' },
  { id: 10, title: 'Rückwärts buchstabieren', seconds: 180, material: 'Wörter von der Leitung', text: 'Je Team tritt jemand freiwillig an. Die Leitung nennt ein Wort, das rückwärts buchstabiert wird. Jedes fehlerfreie Wort gibt einen Strich.' },
  { id: 11, title: 'Blindes Zeichnen', seconds: 240, material: 'Tafel und Stift', text: 'Eine Person zeichnet mit geschlossenen Augen an der Tafel. Ihr Team ruft Anweisungen („weiter links“, „ein Kreis“), ohne den Begriff zu nennen. Jedes erkannte Bild gibt einen Strich.' },
  { id: 12, title: 'Wer bin ich?', seconds: 300, material: 'Zettel und Stift', text: 'Eine Person je Team hält sich einen Zettel mit einer Figur oder Persönlichkeit über den Kopf, ohne ihn zu lesen, und stellt Ja-Nein-Fragen. Wer es zuerst errät, gewinnt.' },
  { id: 13, title: 'Stille Post extrem', seconds: 120, material: 'Sätze von der Leitung', text: 'Ein Satz wird der ersten Person jedes Teams leise gesagt und flüsternd weitergegeben. Das Team, dessen Satz am Ende dem Original am nächsten kommt, gewinnt.' },
  { id: 15, title: 'Lippenlesen', seconds: 180, material: 'Begriffe von der Leitung', text: 'Eine Person hält sich mit den eigenen Händen die Ohren zu. Ihr Team spricht langsam und stumm Begriffe vor, die von den Lippen abgelesen werden. Jeder erkannte Begriff gibt einen Strich.' },
  { id: 16, title: 'Stadt, Land, Fluss (Blitzrunde)', seconds: 180, material: 'Papier und Stift', text: 'Die Leitung nennt einen Buchstaben und fünf Kategorien. Das Team, das zuerst alle fünf ausgefüllt hat, ruft „Stopp“.' },
  { id: 17, title: 'Galgenmännchen', seconds: 240, material: 'Tafel und Stift', text: 'Die Teams raten abwechselnd Buchstaben eines gesuchten Worts. Wer das ganze Wort weiß, hebt die Hand. Liegt das Team falsch, setzt es in dieser Runde aus.' },
];

export const builtinAction = (id: number): BuiltinAction | undefined => ACTIONS.find((action) => action.id === id);

/** Titel, Material, Regeln und Zeit eines Felds. */
export function actionInfo(action: BoardAction): ActionInfo & { math?: true; id?: number } {
  if (typeof action !== 'number') return { ...action, material: '' };
  return builtinAction(action) ?? { title: 'Unbekannte Aktion', material: '', text: '', seconds: 0 };
}

export const secondsText = (seconds: number): string => (seconds === 0 ? 'Stoppuhr' : seconds % 60 === 0 ? `${seconds / 60} min` : `${seconds} s`);

export interface MathTask {
  prompt: string;
  /** In Sichten ohne Leitung leer. */
  answer: string;
}

export const MATH_LEVELS = ['leicht', 'mittel', 'schwer'] as const;
export const MATH_TASKS = 20;

/** Je Stufe Vorlagen der Mathe-Engine: [Aufgabe, Variablen, Lösung, Bedingungen]. */
const TEMPLATES: readonly (readonly (readonly [string, string, string, string?])[])[] = [
  [
    ['{a} + {b}', 'a: 2..20; b: 2..20', 'a + b'],
    ['{a} - {b}', 'a: 5..20; b: 2..15', 'a - b', 'a > b'],
    ['{a} · {b}', 'a: 2..5; b: 2..10', 'a * b'],
    ['{p} : {a}', 'a: 2..5; q: 2..10; p = a * q', 'q'],
  ],
  [
    ['{a} + {b}', 'a: 25..90; b: 15..90', 'a + b'],
    ['{a} - {b}', 'a: 50..150; b: 15..90', 'a - b', 'a > b'],
    ['{a} · {b}', 'a: 3..9; b: 4..12', 'a * b'],
    ['{p} : {a}', 'a: 3..9; q: 4..12; p = a * q', 'q'],
  ],
  [
    ['{a} · {b}', 'a: 11..25; b: 3..12', 'a * b'],
    ['{a} · {b} + {c}', 'a: 3..9; b: 4..12; c: 5..40', 'a * b + c'],
    ['{a} · x + {b} = {c} – wie groß ist x?', 'a: 2..9; x: 2..12; b: 1..20; c = a * x + b', 'x'],
    ['{a} · x - {b} = {c} – wie groß ist x?', 'a: 3..9; x: 4..12; b: 1..10; c = a * x - b', 'x'],
  ],
];

/** Kopfrechenaufgaben je Stufe, aus dem Seed-Rng. */
export function mathTasks(rng: Rng): MathTask[][] {
  return TEMPLATES.map((level) => {
    const compiled = level.map(([prompt, variables, solution, conditions]) => compileTemplate({ prompt, variables, solution, ...(conditions ? { conditions } : {}) }));
    return Array.from({ length: MATH_TASKS }, (_, i) => {
      const task = instantiate(compiled[i % compiled.length]!, rng);
      return { prompt: task?.prompt ?? '1 + 1', answer: task?.answer ?? '2' };
    });
  });
}
