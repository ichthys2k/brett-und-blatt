import type { AnswerTool, SubtractionMethod } from '@brett-und-blatt/engine';
import type { ComponentType } from 'react';

/** Einstellungen, die nicht in der Aufgabe stehen, sondern die Lehrkraft oder Familie wählt (#1775). */
export interface AnswerToolSettings {
  /** Verfahren beim schriftlichen Subtrahieren; fehlt es, gilt das Standardverfahren des Werkzeugs. */
  subtractionMethod?: SubtractionMethod;
}

/** Vorgabe der Klasse bzw. des Familienrats (#1839): Verfahren und Name der Klasse, die es festlegt (für „Deine Klasse rechnet mit …“). */
export interface ClassToolDefault {
  subtractionMethod: SubtractionMethod;
  from: string;
}

/**
 * Eigenschaften eines Antwort-Werkzeugs (#1775). Das Werkzeug zeigt die Aufgabe `tool` und ruft am Ende `onSubmit` mit der Antwort als Text
 * auf – derselbe Text, den man sonst ins Eingabefeld tippte; geprüft wird er von den Spielen wie bisher (`checkTypedAnswer`).
 */
export interface AnswerToolProps {
  /** Die Aufgabe als Text, z. B. `schriftlich(minus; 532; 278)`. */
  spec: string;
  /** Die gelesene Aufgabe (`parseAnswerTool(spec)`). */
  tool: AnswerTool;
  onSubmit: (answer: string) => void;
  disabled?: boolean;
  settings?: AnswerToolSettings;
  /** `false`, wenn mehrere Werkzeuge untereinander stehen: keines holt sich beim Einbau den Fokus (Standard: das Werkzeug darf). */
  autoFocus?: boolean;
}

export type AnswerToolComponent = ComponentType<AnswerToolProps>;
