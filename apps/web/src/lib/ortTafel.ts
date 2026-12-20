import { addPiece, answerToolResult, cashierMessage, cashierWrongHint, checkTypedAnswer, formatCents, formatEuro, mathToPlain, parseAnswerTool, pileCount, pileValue, readEuroCents, standCustomer, unitsFor, type CashPile } from '@brett-und-blatt/engine';
import type { TafelKey, TafelModel, TafelRow } from '@brett-und-blatt/hud/light';
import { answerTask, blankCode, chainDone, knownParts, turnWheel, tryOpen, wrongCodeHint, type ChainRun, type LockChain } from '@brett-und-blatt/quests';
import { CUSTOMERS_PER_DAY, type StandState } from './brezelstand';

/*
 * Rätsel-Truhe und Brezelstand als Tafel in VR (Refs #1770, #1769): reine Zustandsmaschinen ohne Oberfläche. Sie bauen aus dem Stand der
 * App ein `TafelModel` (gezeichnet von `OrtTafel3D` in der VR-Sitzung) und setzen einen Strahl-Treffer (`press`) in den nächsten Stand um.
 * Gespeichert und gemeldet wird in der App (`useOrtTafel`) über dieselben Speicher und Ereignisse wie im Fenster am Bildschirm
 * (`saveRun`/`reportLockOpened`, `serveCustomer`): das Zahlenschloss über `answerTask`/`tryOpen`, die Kasse über `standCustomer` und
 * `checkTypedAnswer`. Falsche Eingaben bekommen einen freundlichen Hinweis, keine Strafe, keine Uhr, keine Fehlversuche-Zähler.
 */

// ---------------------------------------------------------------- Tasten

const key = (c: string): TafelKey => ({ id: `k:${c}`, label: c });
const row = (chars: string): TafelKey[] => [...chars].map(key);

/** Zahlentasten (Kasse, Zahlenaufgaben). */
export function numpad(): TafelKey[][] {
  return [row('789'), row('456'), row('123'), [key('0'), key(','), { id: 'k:back', label: '⌫' }, { id: 'k:ok', label: 'Prüfen', wide: 2 }]];
}

/** Zahlen und Buchstaben (Wortaufgaben): Ziffernreihe, QWERTZ mit Umlauten, unten Löschen, Leerzeichen, Prüfen. */
export function fullKeys(): TafelKey[][] {
  return [row('1234567890'), row('QWERTZUIOPÜ'), row('ASDFGHJKLÖÄ'), [...row('YXCVBNM'), key('ß'), key(','), key('-')], [{ id: 'k:back', label: '⌫', wide: 2 }, { id: 'k:space', label: 'Leerzeichen', wide: 5 }, { id: 'k:ok', label: 'Prüfen', wide: 3 }]];
}

/** Wendet eine Taste auf den Eingabetext an (höchstens 24 Zeichen). */
export function typeKey(input: string, id: string): string {
  if (id === 'k:back') return input.slice(0, -1);
  if (id === 'k:space') return input.length < 24 && input && !input.endsWith(' ') ? `${input} ` : input;
  const c = id.slice(2);
  return id.startsWith('k:') && c.length === 1 && input.length < 24 ? input + c : input;
}

// ---------------------------------------------------------------- Rätsel-Truhe

export interface RiddleUi {
  view: 'tasks' | 'lock' | 'opened';
  input: string;
  wheels: string;
  note: string | null;
  /** Das Schloss, das eben aufgegangen ist (Nummer ab 0). */
  openedIndex: number;
}

export const riddleStart = (chain: LockChain, run: ChainRun): RiddleUi => {
  const index = Math.min(run.opened, chain.locks.length - 1);
  const lock = chain.locks[index]!;
  const allKnown = knownParts(run, index, lock.tasks.length).every((p) => p !== null);
  return { view: allKnown && !chainDone(chain, run) ? 'lock' : 'tasks', input: '', wheels: blankCode(lock.kind, lock.tasks.length), note: null, openedIndex: 0 };
};

export function riddleModel(chain: LockChain, run: ChainRun, ui: RiddleUi): TafelModel {
  const close = { kind: 'buttons', buttons: [{ id: 'close', label: 'Schließen', tone: 'quiet' }] } as const satisfies TafelRow;
  if (chainDone(chain, run) && ui.view !== 'opened') {
    return { id: 'raetsel', title: 'Rätsel-Truhe', rows: [{ kind: 'text', text: 'Alle Schlösser sind offen!', tone: 'good' }, { kind: 'text', text: 'Die Truhe ist aufgegangen. Nimm die Mutschel heraus.', tone: 'muted' }, close] };
  }
  const index = ui.view === 'opened' ? ui.openedIndex : Math.min(run.opened, chain.locks.length - 1);
  const lock = chain.locks[index]!;
  const head = `Schloss ${index + 1} von ${chain.locks.length}: ${lock.title}`;
  if (ui.view === 'opened') {
    return {
      id: 'raetsel',
      title: 'Rätsel-Truhe',
      rows: [{ kind: 'text', text: `Schloss ${index + 1} ist offen!`, tone: 'good', size: 'title' }, { kind: 'wheels', id: 'w', symbols: [...ui.wheels], open: true }, { kind: 'buttons', buttons: [{ id: 'next', label: index + 1 < chain.locks.length ? 'Weiter' : 'Fertig', tone: 'primary' }] }, close],
    };
  }
  const parts = knownParts(run, index, lock.tasks.length);
  const slip = parts.map((p) => p ?? '·').join(' ');
  const rows: TafelRow[] = [{ kind: 'text', text: head, tone: 'accent' }];
  if (ui.view === 'tasks') {
    const j = parts.findIndex((p) => p === null);
    const task = lock.tasks[Math.max(0, j)]!;
    rows.push({ kind: 'text', text: `Aufgabe ${Math.max(0, j) + 1} von ${lock.tasks.length}: ${mathToPlain(task.prompt)}` });
    rows.push({ kind: 'text', text: `Gemerkt: ${slip}`, tone: 'muted', size: 'small' });
    if (ui.note) rows.push({ kind: 'text', text: ui.note, tone: 'hint', size: 'small' });
    rows.push({ kind: 'field', label: 'Antwort:', value: ui.input });
    rows.push({ kind: 'keys', keys: lock.kind === 'zahl' || (task.answer !== undefined && /^[\d\s,.\-|]+$/.test(task.answer)) ? numpad() : fullKeys() });
    rows.push({ kind: 'buttons', buttons: [{ id: 'tolock', label: 'Zum Schloss', tone: parts.some((p) => p !== null) ? 'quiet' : 'quiet' }, close.buttons[0]] });
  } else {
    rows.push({ kind: 'text', text: `Stelle den Code ein. Deine Ziffern: ${slip}`, tone: 'muted' });
    if (ui.note) rows.push({ kind: 'text', text: ui.note, tone: 'hint', size: 'small' });
    rows.push({ kind: 'wheels', id: 'w', symbols: [...ui.wheels] });
    rows.push({ kind: 'buttons', buttons: [{ id: 'open', label: 'Öffnen', tone: 'primary' }, { id: 'totasks', label: 'Zu den Aufgaben' }, close.buttons[0]] });
  }
  return { id: 'raetsel', title: 'Rätsel-Truhe', rows };
}

export interface RiddleStep {
  ui: RiddleUi;
  run: ChainRun;
  /** Nummer (ab 1) des Schlosses, das jetzt aufgegangen ist, sonst `null`. */
  opened: number | null;
  close: boolean;
}

/** Ein Treffer auf der Rätsel-Tafel. */
export function riddlePress(chain: LockChain, run: ChainRun, ui: RiddleUi, id: string, matches?: (input: string, answer: string) => boolean): RiddleStep {
  const same: RiddleStep = { ui, run, opened: null, close: false };
  if (id === 'close') return { ...same, close: true };
  if (ui.view === 'opened') return id === 'next' ? { ...same, ui: riddleStart(chain, run) } : same;
  const index = Math.min(run.opened, chain.locks.length - 1);
  const lock = chain.locks[index]!;
  if (ui.view === 'tasks') {
    const parts = knownParts(run, index, lock.tasks.length);
    if (id === 'tolock') return { ...same, ui: { ...ui, view: 'lock', note: null } };
    if (id === 'k:ok') {
      const j = parts.findIndex((p) => p === null);
      if (j < 0 || !ui.input.trim()) return same;
      const result = answerTask(chain, run, index, j, ui.input, matches);
      if (result.part === null) return { ...same, ui: { ...ui, note: 'Noch nicht ganz. Rechne in Ruhe nach und probiere es noch einmal.' } };
      const next = knownParts(result.run, index, lock.tasks.length);
      return { ...same, run: result.run, ui: { ...ui, input: '', note: null, view: next.every((p) => p !== null) ? 'lock' : 'tasks' } };
    }
    if (id.startsWith('k:')) return { ...same, ui: { ...ui, input: typeKey(ui.input, id), note: null } };
    return same;
  }
  // Schloss
  if (id === 'totasks') return { ...same, ui: { ...ui, view: 'tasks', note: null } };
  const wheel = /^w:(\d+):(up|down)$/.exec(id);
  if (wheel) {
    const at = Number(wheel[1]);
    const chars = [...ui.wheels];
    if (at >= chars.length) return same;
    chars[at] = turnWheel(lock.kind, chars[at]!, wheel[2] === 'up' ? 1 : -1);
    return { ...same, ui: { ...ui, wheels: chars.join(''), note: null } };
  }
  if (id === 'open') {
    const result = tryOpen(chain, run, ui.wheels);
    if (!result.opened) {
      const solved = knownParts(run, index, lock.tasks.length).filter((p) => p !== null).length;
      return { ...same, ui: { ...ui, note: wrongCodeHint(solved, lock.tasks.length) } };
    }
    return { ui: { ...ui, view: 'opened', openedIndex: index, note: null }, run: result.run, opened: index + 1, close: false };
  }
  return same;
}

// ---------------------------------------------------------------- Brezelstand

export interface StandUi {
  step: 'sum' | 'change' | 'thanks';
  input: string;
  pile: CashPile;
  /** Reihenfolge der gelegten Stücke (für „Zurück“). */
  order: number[];
  note: string | null;
}

export const standStart = (): StandUi => ({ step: 'sum', input: '', pile: {}, order: [], note: null });

export function standModel(state: StandState, ui: StandUi): TafelModel {
  const close = { id: 'close', label: 'Schließen', tone: 'quiet' as const };
  if (state.served >= CUSTOMERS_PER_DAY) {
    return { id: 'kasse', title: 'Mutschelstand', rows: [{ kind: 'text', text: 'Feierabend! Alle Kundinnen und Kunden sind bedient.', tone: 'good', size: 'title' }, { kind: 'text', text: 'Du kannst einen neuen Tag beginnen, wenn du magst.', tone: 'muted' }, { kind: 'buttons', buttons: [{ id: 'newday', label: 'Neuer Tag', tone: 'primary' }, close] }] };
  }
  const customer = standCustomer(state.served + 1, state.round);
  const rows: TafelRow[] = [{ kind: 'text', text: `Kunde ${state.served + 1} von ${CUSTOMERS_PER_DAY}: ${customer.name} kauft`, tone: 'accent' }];
  rows.push({ kind: 'text', text: customer.wares.map((w) => `${w.name} ${formatEuro(w.cents)}`).join(' · ') });
  if (ui.step !== 'sum') rows.push({ kind: 'text', text: `Summe ${formatEuro(customer.total)}. ${customer.name} zahlt ${formatEuro(customer.paid)}.`, tone: 'muted' });
  if (ui.note) rows.push({ kind: 'text', text: ui.note, tone: 'hint', size: 'small' });
  if (ui.step === 'sum') {
    rows.push({ kind: 'text', text: 'Wie viel kostet alles zusammen?', tone: 'muted', size: 'small' });
    rows.push({ kind: 'field', label: 'Summe in Euro:', value: ui.input });
    rows.push({ kind: 'keys', keys: numpad() });
    rows.push({ kind: 'buttons', buttons: [close] });
  } else if (ui.step === 'change') {
    const tool = parseAnswerTool(customer.tool);
    if (tool?.kind === 'kasse') {
      rows.push({ kind: 'text', text: cashierMessage(tool.task, ui.pile), tone: 'muted', size: 'small' });
      const units = unitsFor(tool.task);
      const coins = units.filter((u) => u.kind === 'coin');
      const notes = units.filter((u) => u.kind === 'note');
      rows.push({ kind: 'chips', chips: coins.map((u) => ({ id: `u:${u.cents}`, label: u.label })) });
      rows.push({ kind: 'chips', chips: notes.map((u) => ({ id: `u:${u.cents}`, label: u.label, tone: 'primary' as const })) });
      rows.push({ kind: 'text', text: `Herausgegeben: ${pileCount(ui.pile)} Stück, zusammen ${formatEuro(pileValue(ui.pile))}`, tone: 'normal' });
    }
    rows.push({ kind: 'buttons', buttons: [{ id: 'give', label: 'Herausgeben', tone: 'primary', disabled: pileCount(ui.pile) === 0 }, { id: 'undo', label: 'Zurück', disabled: ui.order.length === 0 }, { id: 'clear', label: 'Leeren', disabled: ui.order.length === 0 }, close] });
  } else {
    rows.push({ kind: 'text', text: `Danke, ${customer.name} bedankt sich! Das Wechselgeld war ${formatEuro(customer.paid - customer.total)}.`, tone: 'good' });
    rows.push({ kind: 'buttons', buttons: [{ id: 'next', label: state.served + 1 >= CUSTOMERS_PER_DAY ? 'Tag abschließen' : 'Nächste Kundschaft', tone: 'primary' }, close] });
  }
  return { id: 'kasse', title: 'Mutschelstand', rows };
}

export interface StandStep {
  ui: StandUi;
  /** Der Kunde ist fertig bedient: Stand fortschreiben und melden (`serveCustomer`). */
  serve: boolean;
  newDay: boolean;
  close: boolean;
}

export function standPress(state: StandState, ui: StandUi, id: string): StandStep {
  const same: StandStep = { ui, serve: false, newDay: false, close: false };
  if (id === 'close') return { ...same, close: true };
  if (id === 'newday') return { ...same, ui: standStart(), newDay: true };
  if (state.served >= CUSTOMERS_PER_DAY) return same;
  const customer = standCustomer(state.served + 1, state.round);
  if (ui.step === 'sum') {
    if (id === 'k:ok') {
      const cents = readEuroCents(ui.input);
      if (cents === customer.total) return { ...same, ui: { ...ui, step: 'change', note: null } };
      return { ...same, ui: { ...ui, note: cents === null ? 'Das ist keine Summe. Schreibe sie mit Komma, zum Beispiel 3,50.' : 'Noch nicht ganz. Rechne die Preise noch einmal zusammen.' } };
    }
    if (id.startsWith('k:')) return { ...same, ui: { ...ui, input: typeKey(ui.input, id).replace(/[^0-9,]/g, ''), note: null } };
    return same;
  }
  if (ui.step === 'change') {
    const tool = parseAnswerTool(customer.tool);
    if (!tool || tool.kind !== 'kasse') return same;
    const unit = /^u:(\d+)$/.exec(id);
    if (unit) {
      const cents = Number(unit[1]);
      const pile = addPiece(ui.pile, cents, 1);
      return pile === ui.pile ? same : { ...same, ui: { ...ui, pile, order: [...ui.order, cents], note: null } };
    }
    if (id === 'undo' && ui.order.length > 0) {
      const last = ui.order[ui.order.length - 1]!;
      return { ...same, ui: { ...ui, pile: addPiece(ui.pile, last, -1), order: ui.order.slice(0, -1), note: null } };
    }
    if (id === 'clear') return { ...same, ui: { ...ui, pile: {}, order: [], note: null } };
    if (id === 'give' && pileCount(ui.pile) > 0) {
      const given = formatCents(pileValue(ui.pile));
      if (checkTypedAnswer(given, answerToolResult(tool), false)) return { ...same, ui: { ...ui, step: 'thanks', note: null } };
      return { ...same, ui: { ...ui, note: cashierWrongHint(tool.task, pileValue(ui.pile)) } };
    }
    return same;
  }
  if (id === 'next') return { ...same, ui: standStart(), serve: true };
  return same;
}
