import { lazy, Suspense, useState } from 'react';
import { isFormulaTool } from '@brett-und-blatt/engine';
import { TypedAnswer } from '../packs/TypedAnswer';
import { answerToolComponent } from './registry';
import { loadAnswerToolSettings, mergeToolSettings } from './settings';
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
  tool,
  settings,
  formula = false,
  ...typed
}: {
  /** Formeleditor (#1893) statt des einfachen Felds, wenn die Aufgabe einen Term oder eine Formel erwartet; fällt bei einem Ladefehler zurück. */
  formula?: boolean;
  /** Werkzeug der Aufgabe, z. B. `schriftlich(minus; 532; 278)`; fehlt es, gilt das Eingabefeld. */
  tool?: string;
  settings?: AnswerToolSettings;
} & Parameters<typeof TypedAnswer>[0]) {
  // Persönliche Einstellung des Geräts (#1777): kommt in jedem Lernspiel an, ausdrücklich Übergebenes hat Vorrang.
  const personal = loadAnswerToolSettings();
  const found = answerToolComponent(tool);
  if (!found && (formula || isFormulaTool(tool))) return <FormulaAnswer {...typed} />;
  if (!found) return <TypedAnswer {...typed} />;
  const { Component, tool: parsed } = found;
  return <Component spec={tool!} tool={parsed} onSubmit={typed.onSubmit} disabled={typed.disabled} settings={mergeToolSettings(personal, settings)} />;
}
