import type { AnyGameModule, Options, OptionSpec } from './types';

/*
 * Schnelleingabe (#2346): eigene Wörter beim Aufbau eintippen, eines je Zeile.
 *
 * Jugendschutz (docs/jugendschutz.md): Freitext darf Fremden nie gezeigt werden. Die Option ist deshalb `privateOnly` – der Raum
 * lehnt sie in öffentlichen, Tavernen-, Dorf- und Turnierräumen ab und lässt einen Raum damit nicht öffentlich listen. Sie ist
 * geheim (`redact`: an die Clients geht nur die Anzahl) und lebt nur im Raum bzw. auf diesem Gerät.
 */

export const OWN_WORDS_OPTION_ID = 'ownWords';
/** Höchstens so viele Zeilen zählen. */
export const OWN_WORDS_MAX = 100;
const TEXT_MAX = 6_000;

/** Die Zeilen der Eingabe, bereinigt und ohne Doppelte; zu lange Zeilen fallen weg. */
export function parseOwnWords(value: unknown, maxLength = 40): string[] {
  if (typeof value !== 'string' || value.startsWith('{"c":')) return [];
  const seen = new Set<string>();
  const words: string[] = [];
  for (const line of value.split('\n')) {
    // Steuer- und unsichtbare Zeichen raus, Leerraum zusammengezogen.
    const word = line.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim();
    const key = word.toLocaleLowerCase('de');
    if (!word || word.length > maxLength || seen.has(key)) continue;
    seen.add(key);
    words.push(word);
    if (words.length >= OWN_WORDS_MAX) break;
  }
  return words;
}

/** Anzahl aus dem Wert oder seiner verdeckten Kurzform. */
export function ownWordsCount(value: unknown, words: NonNullable<OptionSpec['words']>): number {
  if (typeof value !== 'string' || !value) return 0;
  if (value.startsWith('{"c":')) return Number(/^\{"c":(\d+)\}$/.exec(value)?.[1] ?? 0);
  return words.count(value);
}

export function ownWordsOptionSpec(spec: { min: number; label?: string; hint: string; maxLength?: number; count?: (value: string) => number }): OptionSpec {
  const count = spec.count ?? ((value: string) => parseOwnWords(value, spec.maxLength).length);
  return {
    id: OWN_WORDS_OPTION_ID,
    label: spec.label ?? 'Eigene Wörter',
    hidden: true,
    privateOnly: true,
    words: { min: spec.min, hint: spec.hint, count },
    pattern: '[\\s\\S]*',
    maxLength: TEXT_MAX,
    validate: (value) => value === '' || count(value) >= spec.min,
    redact: (value) => `{"c":${count(value)}}`,
    choices: [{ value: '', label: 'keine' }],
    default: '',
  };
}

/** Sind Angaben gesetzt, die nur in private Räume gehören? `official`: Optionen mit mitgeliefertem Stoff, den der Server selbst eingesetzt hat. */
export function hasPrivateOptions(module: AnyGameModule | undefined, options: Options, official: readonly string[] = []): boolean {
  return !!module?.options.some((spec) => spec.privateOnly && !(spec.officialLearn && official.includes(spec.id)) && options[spec.id] !== undefined && options[spec.id] !== spec.default);
}

/** Gehört dieses Spiel mit diesen Einstellungen an einen privaten Tisch (`GameInfo.freeText` oder `OptionSpec.privateOnly`)? */
export function needsPrivateTable(module: AnyGameModule | undefined, options: Options, official: readonly string[] = []): boolean {
  return module?.info.freeText === true || hasPrivateOptions(module, options, official);
}

/** Die Optionen ohne alles, was nur in private Räume gehört (öffentliche Turniere). */
export function withoutPrivateOptions(module: AnyGameModule, options: Options): Options {
  return Object.fromEntries(Object.entries(options).filter(([id]) => !module.options.some((spec) => spec.id === id && spec.privateOnly)));
}
