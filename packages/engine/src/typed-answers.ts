import { checkTypedAnswer, checkTypedChoice, isNumberAnswer, type TypedChoice } from './math/answer';
import { TEXT_TOLERANCE_OPTION, textToleranceOf, type TextTolerance } from './math/textAnswer';
import { isComparisonOptions } from './math/rational';
import { fitsAnswerMode } from './anki/learnItems';
import { mathToPlain } from './anki/math';
import { characterToolLanguage } from './lang/characters';
import type { QuestionStem } from './question-stem';
import type { BotLevel, Options, OptionSpec } from './types';

/*
 * Getippte Antworten und Antwort-Werkzeuge in Quizspielen (#2216, Etappe 2): Option, Prüfung, Sicht und Zeitzuschlag an einer Stelle,
 * damit alle Quizspiele und die Quiz-Hülle dasselbe tun. Rein und deterministisch.
 * Achtung Sicht: Beim Tippen verraten die Antworten die Lösung – solange die Frage offen ist, gehören weder `options` noch `correct`,
 * `info`, `aliases` oder `traps` in eine Sicht (`redactTypedQuestion`).
 */

/** Höchstlänge einer getippten Antwort (#1129). */
export const TYPED_MAX = 40;

/** Die Option „Antworten“ (#1129): wählen oder tippen. */
export const ANSWER_MODE_OPTION = {
  id: 'antworten',
  label: 'Antworten',
  description: 'Tippen: Die Antwort wird eingegeben statt aus vier Möglichkeiten gewählt; gleichwertige Schreibweisen zählen (0,75 = 3/4).',
  choices: [
    { value: 'waehlen', label: 'Wählen (A–D)' },
    { value: 'tippen', label: 'Tippen' },
  ],
  default: 'waehlen',
} as const;

/** Dritte Antwortart „gemischt“: je Aufgabe ihr Antwort-Werkzeug, ohne Werkzeug Auswahlknöpfe. Nur, wo ein Spiel sie anbietet. */
export const MIXED_ANSWERS = 'gemischt';

/** Option „Tippfehler“, nur sichtbar, wenn getippt wird (#2010). */
export function tolerantOption() {
  return { ...TEXT_TOLERANCE_OPTION, choices: [...TEXT_TOLERANCE_OPTION.choices], when: { antworten: ['tippen', MIXED_ANSWERS] } };
}

/** Beide Optionen für ein Quizspiel; `note` ergänzt die Erklärung (z. B. „Nur bei eigenem Lernstoff.“). */
export function answerModeOptions(note?: string, mixed = false): OptionSpec[] {
  const choices: { value: string; label: string }[] = [...ANSWER_MODE_OPTION.choices];
  const texts: string[] = [ANSWER_MODE_OPTION.description];
  if (mixed) {
    choices.splice(1, 0, { value: MIXED_ANSWERS, label: 'Gemischt' });
    texts.push('Gemischt: Gehört zur Aufgabe ein Werkzeug (etwa Zahlenstrahl oder Waage), benutzt du es, sonst wählst du aus.');
  }
  if (note) texts.push(note);
  return [{ ...ANSWER_MODE_OPTION, choices, description: texts.join(' ') }, tolerantOption()];
}

/**
 * Wird diese Aufgabe bei „gemischt“ eingegeben? Nur mit eigenem Werkzeug und nur, wenn sich die Lösung eingeben lässt.
 */
export function typedWhenMixed(item: { correct: string; tool?: string; aliases?: readonly string[]; long?: boolean }): boolean {
  return !!item.tool && canTypeAnswer(item);
}

/** Die optionalen Felder im Spielstand; alte Stände haben keines davon. */
export interface TypedSetting {
  typed?: boolean;
  textLevel?: TextTolerance;
}

export function typedSettingOf(options: Options): TypedSetting {
  return options[ANSWER_MODE_OPTION.id] === 'tippen' ? { typed: true, textLevel: textToleranceOf(options.tippfehler) } : {};
}

/** Was eine Frage zum Tippen zusätzlich zu Text und Bild braucht. */
export type TypedFields = Pick<QuestionStem, 'tool' | 'form' | 'hint' | 'typing' | 'strict' | 'aliases'>;

export function typedFieldsOf(stem: TypedFields): TypedFields {
  return {
    ...(stem.tool ? { tool: stem.tool } : {}),
    ...(stem.form ? { form: stem.form } : {}),
    ...(stem.hint ? { hint: stem.hint } : {}),
    ...(stem.typing ? { typing: stem.typing } : {}),
    ...(stem.strict ? { strict: true } : {}),
    ...(stem.aliases?.length ? { aliases: stem.aliases } : {}),
  };
}

/** Ein erlaubter getippter Text (kurz und nicht leer). */
export const isTypedText = (text: unknown): text is string => typeof text === 'string' && text.trim().length > 0 && text.length <= TYPED_MAX;

/** Lässt sich die Lösung überhaupt eintippen? Ohne Werkzeug muss sie (oder eine Alternative) in das Antwortfeld passen. */
export function canTypeAnswer(item: { correct: string; tool?: string; aliases?: readonly string[]; long?: boolean }): boolean {
  if (item.long) return false;
  if (item.tool && !characterToolLanguage(item.tool)) return true;
  return [item.correct, ...(item.aliases ?? [])].some((answer) => isTypedText(mathToPlain(answer).trim()));
}

/**
 * Die Einträge, die zur Antwortart passen; beim Tippen ohne solche, deren Lösung länger als `TYPED_MAX` oder ein Satz ist (`long`) –
 * niemand könnte sie richtig beantworten. Bleiben weniger als `min` übrig, kommen auch sie mit.
 */
export function itemsForAnswerMode<I extends { correct: string; tool?: string; aliases?: readonly string[]; long?: boolean }>(items: readonly I[], typed: boolean | undefined, min: number): I[] {
  const fitting = items.filter((item) => fitsAnswerMode(item, typed));
  if (!typed) return fitting;
  const typable = fitting.filter(canTypeAnswer);
  return typable.length >= min ? typable : fitting;
}

/** Welche der Antworten meint ein getippter Text (gleichwertig)? −1: keine. */
export function typedOption(question: Pick<TypedChoice, 'options' | 'typing'>, text: string, textLevel?: TextTolerance): number {
  return question.options.findIndex((o) => checkTypedAnswer(text, o, false, undefined, question.typing ?? textLevel, question.options.filter((r) => r !== o)));
}

/** Prüft einen getippten Text: richtig?, und welche Antwort er meint (bei richtig die Lösung, sonst die gleichwertige falsche oder −1). */
export function checkTyped(text: string, question: TypedChoice, textLevel?: TextTolerance): { right: boolean; option: number } {
  const right = checkTypedChoice(text, question, textLevel);
  if (right) return { right, option: question.correct };
  const option = typedOption(question, text, textLevel);
  return { right, option: option === question.correct ? -1 : option };
}

/** Hinweise für die Tastatur, ohne die Lösung zu verraten: Vergleichszeichen, Zahl oder reine Wörter (dann ohne Ziffernblock). */
export function typedQuestionFlags(question: { options: readonly string[]; correct: number; numeric?: boolean; words?: boolean }): { signs: boolean; numeric: boolean; words?: boolean } {
  const solution = question.options[question.correct] ?? '';
  const signs = isComparisonOptions([...question.options]);
  const numeric = question.numeric ?? isNumberAnswer(solution);
  const words = question.words ?? (!signs && !numeric && solution !== '' && !/[\d²³½¼¾]/.test(mathToPlain(solution)));
  return { signs, numeric, ...(words ? { words } : {}) };
}

/** Eine offene Frage für die Sicht beim Tippen: ohne Antworten, Lösung, Erklärung, Alternativen und Fehlerregeln. */
export function redactTypedQuestion<Q extends { options: readonly string[]; correct: number }>(question: Q): Q & { options: string[]; correct: number; signs: boolean; numeric: boolean; words?: boolean } {
  const { info: _info, aliases: _aliases, traps: _traps, strict: _strict, typing: _typing, ...rest } = question as Q & Record<string, unknown>;
  return { ...(rest as unknown as Q), ...typedQuestionFlags(question), options: [], correct: -1 };
}

/** Wie oft ein Bot je Stufe die Antwort weiß (er sieht die Lösung nicht; die Regeln würfeln, Zug `quizBot`). */
export const QUIZ_BOT_KNOWS: Readonly<Record<BotLevel, number>> = { easy: 0.5, medium: 0.7, hard: 0.9 };

// ---------------------------------------------------------------- Zeit

/**
 * Zeitzuschlag für getippte Antworten in Spielen mit Uhr, Buzzer oder Strömung: schriftlich rechnen dreimal so lange,
 * andere Werkzeuge doppelt, reines Tippen (auch mit Sonderzeichen-Leiste) anderthalbmal. Beim Wählen 1.
 */
export function answerTimeFactor(tool: string | undefined, typed: boolean): number {
  if (!typed) return 1;
  if (!tool || characterToolLanguage(tool)) return 1.5;
  return tool.startsWith('schriftlich(') || tool.startsWith('formen(') ? 3 : 2;
}

/** Mittlerer Zeitzuschlag eines Fragenvorrats, für Spiele, deren Uhr nicht je Frage läuft. */
export function poolTimeFactor(tools: readonly (string | undefined)[], typed: boolean): number {
  if (!typed || tools.length === 0) return answerTimeFactor(undefined, typed);
  const sum = tools.reduce((total, tool) => total + answerTimeFactor(tool, true), 0);
  return Math.round((sum / tools.length) * 10) / 10;
}
