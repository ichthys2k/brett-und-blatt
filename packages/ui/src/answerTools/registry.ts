import { parseAnswerTool, type AnswerTool } from '@brett-und-blatt/engine';
import type { AnswerToolComponent } from './types';

/*
 * Register der Antwort-Werkzeuge (#1775): Jedes Werkzeug (`AnswerTool['kind']`) meldet seine Oberfläche mit `registerAnswerTool` an, z. B.
 * „Schriftlich rechnen“ (#1776). Ohne Anmeldung zeigt `AnswerInput` das gewohnte Eingabefeld.
 */

const registry = new Map<AnswerTool['kind'], AnswerToolComponent>();

/** Meldet die Oberfläche eines Werkzeugs an (eine zweite Anmeldung ersetzt die erste). */
export function registerAnswerTool(kind: AnswerTool['kind'], component: AnswerToolComponent): void {
  registry.set(kind, component);
}

/** Nimmt eine Anmeldung zurück (für Tests); gibt zurück, ob es sie gab. */
export function unregisterAnswerTool(kind: AnswerTool['kind']): boolean {
  return registry.delete(kind);
}

/** Die Oberfläche zu einer Aufgabe mit Werkzeug samt gelesener Aufgabe; null, wenn die Angabe ungültig oder das Werkzeug nicht angemeldet ist. */
export function answerToolComponent(spec: string | undefined): { Component: AnswerToolComponent; tool: AnswerTool } | null {
  if (!spec) return null;
  const tool = parseAnswerTool(spec);
  const Component = tool ? registry.get(tool.kind) : undefined;
  return tool && Component ? { Component, tool } : null;
}
