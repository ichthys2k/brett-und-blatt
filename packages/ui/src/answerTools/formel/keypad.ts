/*
 * Tastaturseiten des Formeleditors (#1893): reine Daten, damit Tests prüfen können, dass jede Taste etwas Lesbares einfügt.
 * `insert` ist LaTeX für MathLive (`#@` = Auswahl, `#?` = leeres Feld, in das man weitertippt); `command` ist ein Editor-Befehl.
 * Dezimalkomma ist `{,}`, damit kein Leerzeichen dahinter entsteht.
 */
export type FormulaKey = { id: string; label: string; aria: string; insert?: string; command?: string; wide?: boolean; accent?: boolean };

const digit = (d: string): FormulaKey => ({ id: d, label: d, aria: d, insert: d });

export const KEY_BACKSPACE: FormulaKey = { id: 'back', label: '⌫', aria: 'Zeichen löschen', command: 'deleteBackward' };
export const KEY_LEFT: FormulaKey = { id: 'left', label: '◀', aria: 'Cursor nach links', command: 'moveToPreviousChar' };
export const KEY_RIGHT: FormulaKey = { id: 'right', label: '▶', aria: 'Cursor nach rechts', command: 'moveToNextChar' };

export const FORMULA_PAGES = ['zahlen', 'algebra'] as const;
export type FormulaPage = (typeof FORMULA_PAGES)[number];

export const PAGE_LABELS: Readonly<Record<FormulaPage, string>> = { zahlen: 'Zahlen', algebra: 'Algebra' };

/** Vier Spalten je Seite. */
export const KEYPAD: Readonly<Record<FormulaPage, readonly FormulaKey[]>> = {
  zahlen: [
    digit('7'), digit('8'), digit('9'), KEY_BACKSPACE,
    digit('4'), digit('5'), digit('6'), { id: 'frac', label: 'a⁄b', aria: 'Bruch', insert: '\\frac{#@}{#?}', accent: true },
    digit('1'), digit('2'), digit('3'), { id: 'times', label: '·', aria: 'mal', insert: '\\cdot ' },
    digit('0'), { id: 'comma', label: ',', aria: 'Komma', insert: '{,}' }, { id: 'minus', label: '−', aria: 'minus', insert: '-' }, { id: 'plus', label: '+', aria: 'plus', insert: '+' },
    { id: 'div', label: ':', aria: 'geteilt', insert: ':' }, { id: 'percent', label: '%', aria: 'Prozent', insert: '\\%' }, KEY_LEFT, KEY_RIGHT,
  ],
  algebra: [
    { id: 'x', label: 'x', aria: 'x', insert: 'x' }, { id: 'y', label: 'y', aria: 'y', insert: 'y' }, { id: 'a', label: 'a', aria: 'a', insert: 'a' }, KEY_BACKSPACE,
    { id: 'b', label: 'b', aria: 'b', insert: 'b' }, { id: 'n', label: 'n', aria: 'n', insert: 'n' }, { id: 'sq', label: 'x²', aria: 'hoch 2', insert: '^{2}', accent: true }, { id: 'pow', label: 'xⁿ', aria: 'Hochzahl', insert: '^{#?}', accent: true },
    { id: 'frac', label: 'a⁄b', aria: 'Bruch', insert: '\\frac{#@}{#?}', accent: true }, { id: 'sqrt', label: '√', aria: 'Wurzel', insert: '\\sqrt{#?}', accent: true }, { id: 'open', label: '(', aria: 'Klammer auf', insert: '(' }, { id: 'close', label: ')', aria: 'Klammer zu', insert: ')' },
    { id: 'plus', label: '+', aria: 'plus', insert: '+' }, { id: 'minus', label: '−', aria: 'minus', insert: '-' }, { id: 'times', label: '·', aria: 'mal', insert: '\\cdot ' }, { id: 'eq', label: '=', aria: 'gleich', insert: '=' },
    digit('0'), digit('1'), digit('2'), { id: 'comma', label: ',', aria: 'Komma', insert: '{,}' },
    digit('3'), digit('4'), KEY_LEFT, KEY_RIGHT,
  ],
};
