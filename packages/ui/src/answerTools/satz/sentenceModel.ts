import { gapLabel, rangeLabel, sentenceTargets, type SentenceMode, type SentenceTask } from '@brett-und-blatt/engine';

/* Auswahl im Satz (#2006): reine Rechnung zur Oberfläche `SentenceTool`. */

export const SENTENCE_TITLES: Readonly<Record<SentenceMode, string>> = {
  wort: 'Tippe das gesuchte Wort an.',
  woerter: 'Tippe alle gesuchten Wörter an.',
  spanne: 'Tippe das erste und das letzte Wort des gesuchten Teils an (bei nur einem Wort genügt dieses).',
  komma: 'Tippe die Lücken an, in die ein Komma gehört. Fehlt keines, gib den Satz so ab.',
  stelle: 'Tippe die Lücke an, in der das Komma fehlt.',
  ordnen: 'Tippe die Bausteine in der richtigen Reihenfolge an. Noch einmal tippen nimmt einen Baustein zurück.',
};

/** Höchstens ein Ziel gewählt: Ein zweites Tippen darauf gibt ab. */
export const singleChoice = (mode: SentenceMode): boolean => mode === 'wort' || mode === 'stelle';

/** Die Auswahl nach einem Tippen auf `target`. */
export function tapSentence(mode: SentenceMode, chosen: readonly number[], target: number): number[] {
  if (singleChoice(mode)) return [target];
  if (mode === 'spanne') {
    // Ein Wort, dann das Ende; ein drittes Tippen beginnt neu, noch einmal auf dasselbe Wort hebt auf.
    if (chosen.length !== 1) return [target];
    return chosen[0] === target ? [] : [Math.min(chosen[0]!, target), Math.max(chosen[0]!, target)];
  }
  const without = chosen.filter((c) => c !== target);
  if (without.length < chosen.length) return without;
  return mode === 'ordnen' ? [...chosen, target] : [...chosen, target].sort((a, b) => a - b);
}

/** Gehört das Wort zur Auswahl (bei `spanne` auch die Wörter dazwischen)? */
export const isChosen = (mode: SentenceMode, chosen: readonly number[], i: number): boolean =>
  mode === 'spanne' && chosen.length === 2 ? i >= chosen[0]! && i <= chosen[1]! : chosen.includes(i);

/** Lässt sich so abgeben? Bei Kommas auch ohne Auswahl („kein Komma“). */
export const canSubmit = (mode: SentenceMode, chosen: readonly number[]): boolean => mode === 'komma' || chosen.length >= (mode === 'ordnen' ? 2 : 1);

/** Beschriftung eines Ziels für Bildschirmleser. */
export function targetLabel(task: SentenceTask, i: number, chosen: readonly number[]): string {
  if (task.mode === 'komma') return `${chosen.includes(i) ? 'Komma gesetzt' : 'Komma setzen'} ${gapLabel(task.tokens, i)}`;
  if (task.mode === 'stelle') return `Komma fehlt ${gapLabel(task.tokens, i)}`;
  if (task.mode === 'ordnen') return `Baustein „${task.tokens[i]!.text}“${chosen.includes(i) ? `, Platz ${chosen.indexOf(i) + 1}` : ''}`;
  return `Wort ${rangeLabel(task.tokens, [i, i])}`;
}

/** Meldung unter der Aufgabe. */
export function sentenceMessage(task: SentenceTask, chosen: readonly number[]): string {
  if (chosen.length === 0) return SENTENCE_TITLES[task.mode];
  switch (task.mode) {
    case 'wort':
      return `Gewählt: „${rangeLabel(task.tokens, [chosen[0]!, chosen[0]!]).replace(/„|“/g, '')}“. Noch einmal tippen oder „Abgeben“.`;
    case 'stelle':
      return `Komma ${gapLabel(task.tokens, chosen[0]!)}? Noch einmal tippen oder „Abgeben“.`;
    case 'spanne':
      return chosen.length === 1 ? 'Ein Wort gewählt. Reicht der Teil weiter, tippe sein letztes Wort an; sonst „Abgeben“.' : 'Teil gewählt. „Abgeben“ oder neu beginnen.';
    case 'komma':
      return `${chosen.length === 1 ? 'Ein Komma' : `${chosen.length} Kommas`} gesetzt.`;
    case 'woerter':
      return `${chosen.length === 1 ? 'Ein Wort' : `${chosen.length} Wörter`} gewählt.`;
    case 'ordnen': {
      const left = task.tokens.length - chosen.length;
      return left === 0 ? 'Alle Bausteine liegen. „Abgeben“ oder ändern.' : `Noch ${left === 1 ? 'ein Baustein' : `${left} Bausteine`} übrig.`;
    }
  }
}

/** Nächstes Ziel in der Reihe (Pfeiltasten links/rechts), am Rand null. */
export function nextTarget(task: SentenceTask, from: number, by: 1 | -1): number | null {
  const targets = sentenceTargets(task);
  return targets[targets.indexOf(from) + by] ?? null;
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Nächstes Ziel in der Zeile darüber bzw. darunter, dort das waagerecht nächste; null am Rand. */
export function targetInRow(boxes: ReadonlyMap<number, Box>, from: number, by: 1 | -1): number | null {
  const me = boxes.get(from);
  if (!me) return null;
  const mid = (b: Box): number => b.top + b.height / 2;
  const others = [...boxes].filter(([, b]) => (mid(b) - mid(me)) * by > me.height / 2);
  if (!others.length) return null;
  const row = Math.min(...others.map(([, b]) => (mid(b) - mid(me)) * by));
  const x = me.left + me.width / 2;
  const inRow = others.filter(([, b]) => (mid(b) - mid(me)) * by < row + me.height / 2);
  return inRow.sort(([, a], [, b]) => Math.abs(a.left + a.width / 2 - x) - Math.abs(b.left + b.width / 2 - x))[0]![0];
}

// ---------------------------------------------------------------- eigene Antwort für die Rückmeldung

/** Die letzten Abgaben auf diesem Gerät (Aufruf → Auswahl): Im Spielstand steht nur, ob es stimmte. Nur für die Rückmeldung je Stelle. */
const given = new Map<string, number[]>();

export function rememberSentence(spec: string, chosen: readonly number[]): void {
  given.delete(spec);
  given.set(spec, [...chosen]);
  if (given.size > 20) given.delete(given.keys().next().value as string);
}
export const givenSentence = (spec: string): readonly number[] | null => given.get(spec) ?? null;
