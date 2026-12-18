import { checkWrittenStep, errorRuleLabel, type WrittenCell, type WrittenComma, type WrittenLayout, type WrittenPlace } from '@brett-und-blatt/engine';

/*
 * Zustand und Regeln des schriftlichen Rechnens auf Karopapier (#1776), ohne Oberfläche: Die Komponente `WrittenCalc` zeichnet nur, was
 * hier berechnet wird. So lässt sich alles ohne Browser prüfen (`packages/ui/test/written-calc.test.tsx`).
 *
 * Drei Modi:
 * - `watch` (Zuschauen): `step` zählt die gezeigten Schritte; „Weiter“ zeigt den nächsten samt Sprechtext.
 * - `guided` (Geführt): `step` ist der aktuelle Schritt, `entry` die Eingabe dafür; richtig geht es weiter, falsch kommt ein Hinweis.
 * - `free` (Allein): `values` hält, was in den Kästchen steht; „Prüfen“ markiert die erste falsche Stelle, „Abgeben“ gibt die
 *   Ergebniszeile ab – auch ein falsches Ergebnis, damit es als falsch ankommt.
 * Verborgene Lösungen (`given: false`) stehen erst nach ihrem Schritt in der Anzeige.
 */

export type WrittenMode = 'watch' | 'guided' | 'free';

export const WRITTEN_MODES: readonly { value: WrittenMode; label: string }[] = [
  { value: 'watch', label: 'Zuschauen' },
  { value: 'guided', label: 'Geführt' },
  { value: 'free', label: 'Allein' },
];

export interface CalcFeedback {
  /** Das Kästchen, um das es geht. */
  cellId: string;
  /** `wrong` (falsche Eingabe), `missing` (noch leer, nur beim Prüfen). */
  kind: 'wrong' | 'missing';
  /** Fehlerkennung aus `errors.ts`, wenn der Fehler erkennbar war. */
  error?: string;
}

export interface CalcState {
  /** Zuschauen: Zahl der gezeigten Schritte. Geführt: Nummer des aktuellen Schritts (`steps.length` = fertig). Allein: ungenutzt. */
  step: number;
  /** Geführt: die Eingabe für den aktuellen Schritt. */
  entry: string;
  /** Allein: Inhalt je Kästchen (Kennung → Text). */
  values: Readonly<Record<string, string>>;
  /** Allein: das gewählte Kästchen. */
  selected: string | null;
  feedback: CalcFeedback | null;
  /** Allein: wurde schon geprüft? (Hinweise erst danach.) */
  checked: boolean;
}

export function initialCalcState(layout: WrittenLayout, mode: WrittenMode): CalcState {
  return { step: 0, entry: '', values: {}, selected: mode === 'free' ? (stepCells(layout)[0]?.id ?? null) : null, feedback: null, checked: false };
}

/** Die Zellen, in die etwas geschrieben wird (ohne Zeichen, die von selbst erscheinen), in Reihenfolge der Schritte. */
export function stepCells(layout: WrittenLayout): WrittenCell[] {
  const byId = new Map(layout.cells.map((c) => [c.id, c]));
  return layout.steps.map((s) => byId.get(s.cellId)!);
}

const stepOfCell = (layout: WrittenLayout, cellId: string): number => layout.steps.findIndex((s) => s.cellId === cellId);

/** Ist der Schritt `index` schon erledigt (seine Zelle zeigt ihren Inhalt)? */
export function stepDone(layout: WrittenLayout, state: CalcState, mode: WrittenMode, index: number): boolean {
  if (mode === 'free') return (state.values[layout.steps[index]!.cellId] ?? '') !== '';
  return index < state.step;
}

export interface CellView {
  cell: WrittenCell;
  /** Soll die Zelle gezeichnet werden? (Verborgenes und Zukünftiges nicht.) */
  visible: boolean;
  /** Angezeigter Text; bei verborgenen Lösungen leer, solange der Schritt nicht erledigt ist. */
  text: string;
  /** Ein Platz, in den geschrieben wird (leer oder in Arbeit). */
  slot: boolean;
  /** Der aktuelle Schritt (Geführt, Zuschauen) bzw. das gewählte Kästchen (Allein). */
  current: boolean;
  struck: boolean;
  /** Nur Allein nach dem Prüfen: das Kästchen mit dem ersten Fehler. */
  marked: boolean;
}

/** Was jede Zelle jetzt zeigt. Verborgene Lösungen (`given: false`) stehen nicht in der Anzeige, bevor ihr Schritt getan ist. */
export function cellViews(layout: WrittenLayout, state: CalcState, mode: WrittenMode): CellView[] {
  const struck = new Set<string>();
  layout.steps.forEach((s, i) => {
    if (stepDone(layout, state, mode, i)) for (const id of s.strikes ?? []) struck.add(id);
  });
  const currentId = mode === 'free' ? state.selected : mode === 'guided' ? layout.steps[state.step]?.cellId : layout.steps[state.step - 1]?.cellId;
  return layout.cells.map((cell): CellView => {
    const base = { cell, struck: struck.has(cell.id), marked: mode !== 'watch' && state.feedback?.cellId === cell.id };
    if (cell.given) return { ...base, visible: true, text: cell.text, slot: false, current: false };
    if (cell.auto) {
      const shown = cell.step !== undefined && stepDone(layout, state, mode, cell.step);
      return { ...base, visible: shown, text: shown ? cell.text : '', slot: false, current: false };
    }
    const i = cell.step ?? stepOfCell(layout, cell.id);
    const done = stepDone(layout, state, mode, i);
    if (mode === 'free') return { ...base, visible: true, text: state.values[cell.id] ?? '', slot: true, current: cell.id === currentId };
    if (done) return { ...base, visible: true, text: cell.text, slot: false, current: mode === 'watch' && cell.id === currentId };
    if (mode === 'guided' && cell.id === currentId) return { ...base, visible: true, text: state.entry, slot: true, current: true };
    return { ...base, visible: false, text: '', slot: false, current: false };
  });
}

/** Striche, die jetzt zu sehen sind (die ohne `step` von Anfang an, die anderen nach ihrem Schritt). */
export function visibleLines(layout: WrittenLayout, state: CalcState, mode: WrittenMode) {
  return layout.lines.filter((l) => l.step === undefined || stepDone(layout, state, mode, l.step));
}

/** Kommas der Dezimalzahlen, die jetzt zu sehen sind (die ohne `step` von Anfang an, die anderen nach ihrem Schritt). */
export function visibleCommas(layout: WrittenLayout, state: CalcState, mode: WrittenMode): WrittenComma[] {
  return layout.commas.filter((c) => c.step === undefined || stepDone(layout, state, mode, c.step));
}

/** Wie viele Zeichen passen in das Kästchen des Schritts? Kleine Notizen („10“) zwei, sonst eins. */
export function maxLength(layout: WrittenLayout, cell: WrittenCell): number {
  const i = stepOfCell(layout, cell.id);
  return Math.max(cell.text.length, i >= 0 ? layout.steps[i]!.expected.length : 1, cell.small ? 2 : 1);
}

/** Erwartet der Schritt das Zeichen „R“ (Rest)? Dann zeigt der Ziffernblock die Taste R. */
export function expectsRemainder(layout: WrittenLayout): boolean {
  return layout.steps.some((s) => s.expected.toUpperCase() === 'R');
}

/** Erwartet ein Schritt ein Komma (Division mit Dezimalzahlen)? Dann zeigt der Ziffernblock die Taste „,“. */
export function expectsComma(layout: WrittenLayout): boolean {
  return layout.steps.some((s) => s.expected === ',');
}

const isDigit = (key: string): boolean => /^\d$/.test(key);

/** Eine Taste (Ziffer oder „R“) drücken. */
export function pressKey(layout: WrittenLayout, state: CalcState, mode: WrittenMode, rawKey: string): CalcState {
  const key = rawKey === '.' ? ',' : rawKey.toUpperCase();
  if (mode === 'watch' || (!isDigit(key) && key !== 'R' && !(key === ',' && expectsComma(layout)))) return state;
  if (mode === 'guided') {
    const step = layout.steps[state.step];
    if (!step) return state;
    const cell = stepCells(layout)[state.step]!;
    const max = maxLength(layout, cell);
    const entry = state.feedback ? key : state.entry.length >= max ? key : state.entry + key;
    const cleared = { ...state, feedback: null };
    // Die letzte erwartete Stelle ist da: gleich prüfen, ohne dass das Kind noch „OK“ drücken muss.
    return entry.length >= step.expected.length ? judge(layout, { ...cleared, entry }) : { ...cleared, entry };
  }
  const cell = state.selected ? layout.cells.find((c) => c.id === state.selected) : undefined;
  if (!cell) return state;
  const max = maxLength(layout, cell);
  const cur = state.values[cell.id] ?? '';
  const next = cur.length >= max || (key === 'R') ? key : cur + key;
  return { ...state, values: { ...state.values, [cell.id]: next }, feedback: null, checked: state.checked };
}

/** Die letzte Eingabe zurücknehmen. */
export function eraseKey(layout: WrittenLayout, state: CalcState, mode: WrittenMode): CalcState {
  if (mode === 'guided') return { ...state, entry: state.entry.slice(0, -1), feedback: null };
  if (mode !== 'free' || !state.selected) return state;
  const rest = (state.values[state.selected] ?? '').slice(0, -1);
  const values = { ...state.values };
  if (rest) values[state.selected] = rest;
  else delete values[state.selected];
  return { ...state, values, feedback: null };
}

/** Geführt: die Eingabe prüfen. Richtig: nächster Schritt; falsch: Hinweis, Eingabe leer, nochmal. */
function judge(layout: WrittenLayout, state: CalcState): CalcState {
  const res = checkWrittenStep(layout, state.step, state.entry);
  if (res.ok) return { ...state, step: state.step + 1, entry: '', feedback: null };
  return { ...state, entry: '', feedback: { cellId: layout.steps[state.step]!.cellId, kind: 'wrong', ...(res.error ? { error: res.error } : {}) } };
}

/** „OK“ bzw. Eingabetaste: Geführt prüft die Eingabe, Allein springt zum nächsten leeren Kästchen, Zuschauen zeigt den nächsten Schritt. */
export function confirmKey(layout: WrittenLayout, state: CalcState, mode: WrittenMode): CalcState {
  if (mode === 'watch') return state.step < layout.steps.length ? { ...state, step: state.step + 1 } : state;
  if (mode === 'guided') return state.step < layout.steps.length ? judge(layout, state) : state;
  const cells = stepCells(layout);
  const from = state.selected ? cells.findIndex((c) => c.id === state.selected) : -1;
  const order = [...cells.slice(from + 1), ...cells.slice(0, Math.max(0, from))];
  const next = order.find((c) => !(state.values[c.id] ?? '')) ?? order[0];
  return next ? { ...state, selected: next.id } : state;
}

/** Zuschauen: einen Schritt zurück. */
export function backStep(state: CalcState): CalcState {
  return { ...state, step: Math.max(0, state.step - 1) };
}

/** Allein: ein Kästchen wählen. */
export function selectCell(layout: WrittenLayout, state: CalcState, id: string): CalcState {
  return stepOfCell(layout, id) >= 0 ? { ...state, selected: id } : state;
}

/** Allein: das nächste Kästchen in Richtung der Schritte oder zurück. */
export function moveSelection(layout: WrittenLayout, state: CalcState, delta: 1 | -1): CalcState {
  const cells = stepCells(layout);
  const i = cells.findIndex((c) => c.id === state.selected);
  const next = cells[(i + delta + cells.length) % cells.length];
  return next ? { ...state, selected: next.id } : state;
}

/** Allein: prüfen. Markiert das erste falsche Kästchen (Reihenfolge der Schritte); sind alle richtig, bleibt `feedback` leer. */
export function checkAll(layout: WrittenLayout, state: CalcState): CalcState {
  for (let i = 0; i < layout.steps.length; i++) {
    const step = layout.steps[i]!;
    const typed = state.values[step.cellId] ?? '';
    const res = checkWrittenStep(layout, i, typed);
    if (!res.ok) return { ...state, checked: true, selected: step.cellId, feedback: { cellId: step.cellId, kind: typed ? 'wrong' : 'missing', ...(res.error ? { error: res.error } : {}) } };
  }
  return { ...state, checked: true, feedback: null };
}

/** Sind alle Kästchen richtig ausgefüllt? */
export function allCorrect(layout: WrittenLayout, state: CalcState): boolean {
  return layout.steps.every((s, i) => checkWrittenStep(layout, i, state.values[s.cellId] ?? '').ok);
}

/** Allein: Was das Kind in der Ergebniszeile geschrieben hat, als Antworttext („163“, „16,15“, „105 R 4“); leer, wenn noch nichts dasteht. */
export function writtenAnswer(layout: WrittenLayout, values: Readonly<Record<string, string>>): string {
  const byCol = (cells: WrittenCell[]) => cells.sort((a, b) => a.col - b.col).map((c) => values[c.id] ?? '').join('');
  const stripZeros = (digits: string) => digits.replace(/^0+(?=\d)/, '');
  const of = (...roles: WrittenCell['role'][]) => layout.cells.filter((c) => !c.given && roles.includes(c.role) && c.step !== undefined && !c.auto);
  if (layout.task.op === 'div') {
    const quotient = stripZeros(byCol(of('quotient', 'comma')));
    const letterId = layout.steps.find((st) => st.expected.toUpperCase() === 'R')?.cellId;
    const rest = byCol(of('remainder'));
    const hasR = letterId ? (values[letterId] ?? '').toUpperCase() === 'R' : false;
    return [quotient, hasR || rest ? 'R' : '', rest].filter(Boolean).join(' ');
  }
  const cells = of('result').sort((a, b) => a.col - b.col);
  const digits = cells.map((c) => values[c.id] ?? '');
  const resultCommas = layout.commas.filter((c) => c.result);
  if (layout.task.op === 'mul' && resultCommas.length > 0) {
    // Multiplikation: Das Komma setzt die Zahl der Nachkommastellen, die das Kind geschrieben hat.
    const placesId = layout.steps.find((st) => st.kind === 'places')?.cellId;
    const places = Number(placesId ? (values[placesId] ?? '') : '');
    const all = digits.join('');
    if (!all) return '';
    if (!Number.isInteger(places) || places <= 0) return stripZeros(all);
    const padded = all.padStart(places + 1, '0');
    return `${padded.slice(0, padded.length - places)},${padded.slice(padded.length - places)}`;
  }
  // Addition und Subtraktion: Das Komma steht an der vorgegebenen Stelle (unter den Kommas der Zahlen).
  const out = cells.map((c, i) => `${digits[i]}${resultCommas.some((k) => k.col === c.col) && digits[i] ? ',' : ''}`).join('');
  return stripZeros(out);
}

/** Die Antwort, die am Ende abgegeben wird: Geführt und Zuschauen das richtige Ergebnis, Allein die Ergebniszeile des Kindes. */
export function submitText(layout: WrittenLayout, state: CalcState, mode: WrittenMode): string {
  return mode === 'free' ? writtenAnswer(layout, state.values) : layout.result;
}

/** Ist Geführt bzw. Zuschauen durch? */
export function isFinished(layout: WrittenLayout, state: CalcState, mode: WrittenMode): boolean {
  return mode !== 'free' && state.step >= layout.steps.length;
}

const PLACE_NAMES: Record<WrittenPlace, string> = { E: 'Einer', Z: 'Zehner', H: 'Hunderter', T: 'Tausender', ZT: 'Zehntausender', HT: 'Hunderttausender', M: 'Millionen', ZM: 'Zehnmillionen', HM: 'Hundertmillionen', d1: 'Zehntel', d2: 'Hundertstel', d3: 'Tausendstel', d4: 'Zehntausendstel' };
const ROLE_NAMES: Record<WrittenCell['role'], string> = {
  digit: 'Ziffer',
  operator: 'Zeichen',
  equals: 'Gleichheitszeichen',
  carry: 'Übertrag',
  regroup: 'Notiz zum Entbündeln',
  result: 'Ergebnis',
  partial: 'Teilprodukt',
  quotient: 'Ergebnis',
  product: 'Produkt',
  difference: 'Differenz',
  'bring-down': 'Heruntergeholte Ziffer',
  remainder: 'Rest',
  comma: 'Komma',
  places: 'Anzahl der Stellen',
};

/** Name des Kästchens für Screenreader, z. B. „Zehner, Ergebnis“ (ohne Stelle: „Teilprodukt, Zeile 2“). */
export function cellLabel(layout: WrittenLayout, cell: WrittenCell): string {
  const step = layout.steps.find((s) => s.cellId === cell.id);
  const role = ROLE_NAMES[cell.role];
  return step?.place ? `${PLACE_NAMES[step.place]}, ${role}` : `${role}, Zeile ${cell.row + 1}`;
}

const HINTS: Record<string, string> = {
  'entbuendelung-vergessen': 'Beim Entbündeln wird die Stelle vorne um 1 kleiner, und die 10 kommt zu der Stelle dahinter.',
  'kleine-von-grosser': 'Du darfst nicht einfach die kleinere von der größeren Ziffer abziehen. Entbünde oder erweitere.',
  'uebertrag-vergessen': 'Denk an den Übertrag.',
  'einmaleins-fehler': 'Schau noch einmal im Einmaleins nach.',
  'null-im-quotienten': 'Passt der Teiler nicht hinein, schreibst du eine 0 ins Ergebnis.',
  'rest-zu-gross': 'Der Rest muss kleiner sein als der Teiler.',
  'nachkommastellen-gezaehlt': 'Zähle die Nachkommastellen beider Zahlen zusammen: Jede Stelle hinter dem Komma zählt, bei beiden Faktoren.',
  'komma-vergessen': 'Das Komma darf nicht fehlen: Zähle die Nachkommastellen beider Zahlen.',
  'komma-nicht-verschoben': 'Der Teiler soll eine ganze Zahl werden: Schiebe das Komma in beiden Zahlen nach rechts.',
  'komma-nur-einmal-verschoben': 'Schiebe das Komma so oft, bis der Teiler eine ganze Zahl ist – in beiden Zahlen gleich weit.',
};

/** Der Hinweis zu einer Rückmeldung, kindgerecht; bei unbekannter Fehlerart mit dem Namen aus `errors.ts`. */
export function feedbackText(feedback: CalcFeedback): string {
  if (feedback.kind === 'missing') return 'Hier fehlt noch etwas.';
  if (!feedback.error) return 'Das stimmt noch nicht. Versuch es noch einmal.';
  return `Das stimmt noch nicht. ${HINTS[feedback.error] ?? `Fehlerart: ${errorRuleLabel(feedback.error)}.`}`;
}
