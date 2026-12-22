import { encodeLearnOption, type LearnItem } from '../anki/learnItems';
import type { LearnKind, Options } from '../types';

/*
 * Probestoff für die Vertragsprüfungen (#793): künstliche Lerneinträge je Lernart als Wert der verborgenen Option `lern`, damit jedes
 * Spiel mit `GameInfo.learn` auch mit fremdem Stoff geprüft wird (`ContractOptions.extraOptionSets`).
 */

function item(kind: LearnKind, i: number): LearnItem {
  const id = `n-${(0x100000 + i).toString(16)}`;
  const level = 1 + (i % 5);
  switch (kind) {
    case 'pair':
      return { kind, id, a: `Frage ${i}`, b: `Antwort ${i}` };
    case 'choice':
      return { kind, id, question: `Probefrage ${i}?`, correct: `Richtig ${i}`, wrong: [`Falsch ${i}a`, `Falsch ${i}b`, `Falsch ${i}c`], info: `Erklärung ${i}`, level, category: `Thema ${i % 6}` };
    case 'estimate':
      return { kind, id, question: `Wie viel ist ${i} mal 7?`, value: i * 7, unit: 'Stück', min: 0, max: Math.max(10, i * 14) };
    case 'event':
      return { kind, id, event: `Ereignis ${i}`, year: 1000 + i * 37, series: `Reihe ${Math.floor(i / 6)}` };
    case 'term':
      // Nur Buchstaben, damit auch Galgenmännchen die Begriffe nimmt.
      return { kind, id, term: `Begriff${'ABCDEFGHIJ'[i % 10]}${'KLMNOPQRST'[Math.floor(i / 10) % 10]}`, explanation: `Erklärung ${i}`, taboo: [`Tabu${i}`], hints: [`Hinweis ${i}`] };
    case 'profile':
      return { kind, id, name: `Karte ${i}`, values: [{ label: 'Wert', value: i, unit: '', higherWins: true }] };
    case 'poll':
      return { kind, id, question: `Umfrage ${i}?`, answers: ['Ja', 'Nein', 'Vielleicht'] };
    case 'cloze':
      return { kind, id, text: `Lücke {{c1::Wort${i}}} im Satz.`, gaps: [{ n: 1, answer: `Wort${i}` }] };
    case 'task':
      return { kind, id, prompt: `{a} + ${i}`, variables: 'a: 1..20', solution: `a + ${i}`, level, category: 'Rechnen' };
    case 'hotspot':
      return { kind, id, board: 'tierzelle', occlusion: '', labels: ['Zellmembran', 'Zellplasma', 'Zellkern', 'Mitochondrium'], level };
    case 'sentence':
      return { kind, id, text: '[Der]{Art} [Hund]{N} [bellt]{V} [laut]{Adj}.', task: 'wortart', level };
  }
}

/** Optionen mit `count` Probe-Einträgen der Lernart `kind` in der Option `lern`. */
export function sampleLearnOptions(kind: LearnKind, count: number, extra: Options = {}): Options {
  return { ...extra, lern: encodeLearnOption({ name: 'Probestoff', kind, items: Array.from({ length: count }, (_, i) => item(kind, i)) as never }) };
}
