import { lazy, Suspense, useState } from 'react';
import { characterToolLanguage, isFormulaTool } from '@brett-und-blatt/engine';
import { TypedAnswer } from '../packs/TypedAnswer';
import { CharacterInput } from './zeichen/CharacterInput';
import { answerToolComponent } from './registry';
import { loadAnswerToolSettings, mergeToolSettings } from './settings';
import { GIVE_UP_ANSWER, HintBar } from './hints';
import type { AnswerToolSettings } from './types';

/**
 * Die Antwort-Eingabe einer Lernaufgabe (#1775): das Werkzeug der Aufgabe (z. B. schriftlich rechnen), wenn sie eines nennt und es
 * angemeldet ist, sonst das gewohnte Eingabefeld `TypedAnswer` mit unveränderten Eigenschaften. `onSubmit` bekommt in beiden Fällen
 * die Antwort als Text.
 */
const FormulaInputLazy = lazy(() => import('./formel/FormulaInput').then((m) => ({ default: m.FormulaInput })));

/** Formeleditor mit Rückfall auf das einfache Feld, solange er lädt oder wenn er nicht lädt. */
function FormulaAnswer(typed: Parameters<typeof TypedAnswer>[0]) {
  const [broken, setBroken] = useState(false);
  if (broken) return <TypedAnswer {...typed} />;
  return (
    <Suspense fallback={<TypedAnswer {...typed} />}>
      <FormulaInputLazy onSubmit={typed.onSubmit} disabled={typed.disabled} label={typed.label} onUnavailable={() => setBroken(true)} />
    </Suspense>
  );
}

export function AnswerInput({
  form,
  hint,
  giveUp = false,
  tool,
  settings,
  formula = false,
  autoFocus,
  ...typed
}: {
  /** Formeleditor (#1893) statt des einfachen Felds, wenn die Aufgabe einen Term oder eine Formel erwartet; fällt bei einem Ladefehler zurück. */
  formula?: boolean;
  /** Antwortform in Worten (Hinweisstufe 1); mit ihr erscheinen „Tipp“ und „Aufgeben“. */
  form?: string;
  /** Hinweis zum Ansatz (Hinweisstufe 2, ein Satz ohne Lösung); er erscheint nach dem Tipp zur Antwortform. */
  hint?: string;
  /** „Aufgeben“-Knopf zeigen (die Antwort „?“ zählt als falsch, die Rückmeldung zeigt die Lösung). */
  giveUp?: boolean;
  /** Werkzeug der Aufgabe, z. B. `schriftlich(minus; 532; 278)`; fehlt es, gilt das Eingabefeld. */
  tool?: string;
  settings?: AnswerToolSettings;
  /** An das Werkzeug: `false`, wenn mehrere untereinander stehen (sonst zöge das letzte den Fokus an sich). */
  autoFocus?: boolean;
} & Parameters<typeof TypedAnswer>[0]) {
  const input = renderInput();
  if (!giveUp && form === undefined && hint === undefined) return input;
  return (
    <>
      {input}
      <HintBar form={form} hint={hint} disabled={typed.disabled} onGiveUp={() => typed.onSubmit(GIVE_UP_ANSWER)} />
    </>
  );
  function renderInput() {
    const personal = loadAnswerToolSettings();
    // Wörter mit Sonderzeichen (#2006): Textfeld mit Zeichenleiste statt Ziffernblock
    const language = characterToolLanguage(tool);
    if (language) return <CharacterInput language={language} onSubmit={typed.onSubmit} disabled={typed.disabled} maxLength={typed.maxLength} label={typed.label} />;
    const found = answerToolComponent(tool);
    if (!found && (formula || isFormulaTool(tool))) return <FormulaAnswer {...typed} />;
    if (!found) return <TypedAnswer {...typed} />;
    const { Component, tool: parsed } = found;
    return <Component spec={tool!} tool={parsed} onSubmit={typed.onSubmit} disabled={typed.disabled} settings={mergeToolSettings(personal, settings)} autoFocus={autoFocus} />;
  }
}
