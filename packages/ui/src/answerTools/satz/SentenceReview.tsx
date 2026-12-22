import { Fragment } from 'react';
import { parseAnswerTool, reviewSentence, sentenceSolution, type PlaceState } from '@brett-und-blatt/engine';
import { givenSentence } from './sentenceModel';

/*
 * Rückmeldung je Stelle nach einer Antwort mit dem Werkzeug `satz(…)`: der Satz mit richtig gewählten (✓), falsch gewählten (✗) und übersehenen (○)
 * Stellen. Die eigene Auswahl kennt nur dieses Gerät; hat sie jemand anders gegeben, zeigt der Satz nur die Lösung. Die Erklärung je Stelle steht
 * im Erklärungstext der Frage.
 */

const SIGN: Readonly<Record<PlaceState, string>> = { right: '✓', wrong: '✗', missed: '○' };
const SPOKEN: Readonly<Record<PlaceState, string>> = { right: 'richtig', wrong: 'falsch', missed: 'übersehen' };

export function SentenceReview({ spec, correct }: { spec: string | undefined; correct: string }) {
  const tool = spec ? parseAnswerTool(spec) : null;
  if (tool?.kind !== 'satz') return null;
  const { task } = tool;
  const solution = sentenceSolution(task, correct);
  if (!solution) return null;
  const chosen = givenSentence(spec!);
  const states = reviewSentence(task, correct, chosen);
  const mark = (state: PlaceState) => (
    <span className="bub-sz-sign" role="img" aria-label={SPOKEN[state]}>
      {SIGN[state]}
    </span>
  );
  const gap = task.mode === 'komma' || task.mode === 'stelle';
  // Beim Ordnen die eigene Reihenfolge mit ✓ und ✗ je Platz; ohne eigene Antwort die richtige.
  const order = task.mode === 'ordnen' ? (chosen ?? solution) : null;
  const items = order ? order.map((i) => task.tokens[i]!) : task.tokens;
  return (
    <span className="bub-sz-review" role="group" aria-label="Rückmeldung zum Satz">
      {items.map((t, i) => {
        const state = states.get(i);
        const comma = gap && (solution.includes(i) || state === 'wrong');
        return (
          <Fragment key={i}>
            {i > 0 && t.space ? ' ' : ''}
            {gap || !state ? t.text : <span className="bub-sz-seen" data-state={state}>{t.text}{mark(state)}</span>}
            {comma && state && <span className="bub-sz-seen" data-state={state}>,{mark(state)}</span>}
          </Fragment>
        );
      })}
    </span>
  );
}
