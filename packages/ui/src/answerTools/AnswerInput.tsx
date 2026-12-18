import { TypedAnswer } from '../packs/TypedAnswer';
import { answerToolComponent } from './registry';
import { loadAnswerToolSettings, mergeToolSettings } from './settings';
import type { AnswerToolSettings } from './types';

/**
 * Die Antwort-Eingabe einer Lernaufgabe (#1775): das Werkzeug der Aufgabe (z. B. schriftlich rechnen), wenn sie eines nennt und es
 * angemeldet ist, sonst das gewohnte Eingabefeld `TypedAnswer` mit unveränderten Eigenschaften. `onSubmit` bekommt in beiden Fällen
 * die Antwort als Text.
 */
export function AnswerInput({
  tool,
  settings,
  ...typed
}: {
  /** Werkzeug der Aufgabe, z. B. `schriftlich(minus; 532; 278)`; fehlt es, gilt das Eingabefeld. */
  tool?: string;
  settings?: AnswerToolSettings;
} & Parameters<typeof TypedAnswer>[0]) {
  // Persönliche Einstellung des Geräts (#1777): kommt in jedem Lernspiel an, ausdrücklich Übergebenes hat Vorrang.
  const personal = loadAnswerToolSettings();
  const found = answerToolComponent(tool);
  if (!found) return <TypedAnswer {...typed} />;
  const { Component, tool: parsed } = found;
  return <Component spec={tool!} tool={parsed} onSubmit={typed.onSubmit} disabled={typed.disabled} settings={mergeToolSettings(personal, settings)} />;
}
