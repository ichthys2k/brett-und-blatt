import { standCustomer, formatCents } from '@brett-und-blatt/engine';
import { emptyRun, sealChain, type LockChain } from '@brett-und-blatt/quests';
import { describe, expect, it } from 'vitest';
import { smallestTarget, tafelLayout, angularSize, TAFEL_DISTANCE, XR_MIN_TARGET_DEG } from '@brett-und-blatt/hud/light';
import { riddleModel, riddlePress, riddleStart, standModel, standPress, standStart, typeKey } from '../src/lib/ortTafel';

const chain: LockChain = sealChain({
  id: 'probe',
  title: 'Probe',
  text: 'Zwei Schlösser',
  author: { by: 'game', label: 'Test' },
  locks: [
    { kind: 'zahl', title: 'Eins', text: '', tasks: [{ prompt: '2 + 3', answer: '5', part: '5' }, { prompt: '4 · 4', answer: '16', part: '6' }, { prompt: '9 − 2', answer: '7', part: '7' }] },
    { kind: 'wort', title: 'Zwei', text: '', tasks: [{ prompt: 'Welches Tier macht muh?', answer: 'Kuh', part: 'K' }, { prompt: '1 + 1', answer: '2', part: 'U' }, { prompt: '3 + 3', answer: '6', part: 'H' }] },
  ],
});
const press = (c: LockChain, run: ReturnType<typeof emptyRun>, ui: ReturnType<typeof riddleStart>, ids: string[]) => {
  let state = { ui, run, opened: null as number | null, close: false };
  const opened: number[] = [];
  for (const id of ids) {
    state = riddlePress(c, state.run, state.ui, id);
    if (state.opened !== null) opened.push(state.opened);
  }
  return { ...state, openedAll: opened };
};
const typed = (s: string) => [...s].map((c) => `k:${c}`);

describe('Rätsel-Truhe als Tafel (Refs #1770)', () => {
  it('Aufgaben, Schloss einstellen, öffnen: wie im Fenster, bis zum Schluss', () => {
    let run = emptyRun();
    let ui = riddleStart(chain, run);
    expect(ui.view).toBe('tasks');
    // falsche Antwort: freundlicher Hinweis, nichts passiert
    let s = press(chain, run, ui, [...typed('4'), 'k:ok']);
    expect(s.ui.note).toMatch(/Noch nicht/);
    expect(s.run).toBe(run);
    // die drei Aufgaben des ersten Schlosses
    s = press(chain, run, riddleStart(chain, run), [...typed('5'), 'k:ok', ...typed('16'), 'k:ok', ...typed('7'), 'k:ok']);
    expect(s.ui.view).toBe('lock');
    ({ run, ui } = s);
    // falscher Code, dann richtiger Code 567
    s = press(chain, run, ui, ['open']);
    expect(s.opened).toBeNull();
    expect(s.ui.note).toBeTruthy();
    s = press(chain, run, ui, ['w:0:up', 'w:0:up', 'w:0:up', 'w:0:up', 'w:0:up', 'w:1:up', 'w:1:up', 'w:1:up', 'w:1:up', 'w:1:up', 'w:1:up', 'w:2:down', 'w:2:down', 'w:2:down', 'open']);
    expect(s.openedAll).toEqual([1]);
    expect(s.run.opened).toBe(1);
    expect(s.ui.view).toBe('opened');
    s = press(chain, s.run, s.ui, ['next']);
    expect(s.ui.view).toBe('tasks');
    expect(riddleModel(chain, s.run, s.ui).rows.some((r) => r.kind === 'keys')).toBe(true);
  });

  it('Wortaufgabe bekommt Buchstabentasten, Zahlenaufgabe nur Zahlen', () => {
    const run = { ...emptyRun(), opened: 1 };
    const word = riddleModel(chain, run, riddleStart(chain, run));
    const keys = word.rows.find((r) => r.kind === 'keys');
    expect(keys && keys.kind === 'keys' && keys.keys.flat().some((k) => k.label === 'Q')).toBe(true);
    const num = riddleModel(chain, emptyRun(), riddleStart(chain, emptyRun()));
    const nk = num.rows.find((r) => r.kind === 'keys');
    expect(nk && nk.kind === 'keys' && nk.keys.flat().some((k) => k.label === 'Q')).toBe(false);
  });

  it('alle Tafeln sind bedienbar groß und haben nie Zeitdruck im Text', () => {
    for (const m of [riddleModel(chain, emptyRun(), riddleStart(chain, emptyRun())), riddleModel(chain, { ...emptyRun(), opened: 1 }, riddleStart(chain, { ...emptyRun(), opened: 1 }))]) {
      expect(angularSize(smallestTarget(tafelLayout(m)), TAFEL_DISTANCE.max)).toBeGreaterThanOrEqual(XR_MIN_TARGET_DEG);
    }
    expect(typeKey('1', 'k:back')).toBe('');
    expect(typeKey('a'.repeat(30), 'k:b').length).toBe(30);
  });
});

describe('Mutschelstand als Tafel (Refs #1769)', () => {
  it('Summe, Wechselgeld aus Münzen und Scheinen, danke, nächster Kunde', () => {
    const state = { round: 0, served: 0 };
    const c = standCustomer(1, 0);
    let ui = standStart();
    let step = standPress(state, ui, 'k:ok');
    expect(step.ui.note).toBeTruthy();
    for (const ch of formatCents(c.total + 1)) ui = standPress(state, ui, `k:${ch}`).ui;
    step = standPress(state, ui, 'k:ok');
    expect(step.ui.step).toBe('sum');
    ui = standStart();
    for (const ch of formatCents(c.total)) ui = standPress(state, ui, `k:${ch}`).ui;
    ui = standPress(state, ui, 'k:ok').ui;
    expect(ui.step).toBe('change');
    // falsch: nur ein Cent
    ui = standPress(state, ui, 'u:1').ui;
    step = standPress(state, ui, 'give');
    expect(step.ui.step).toBe('change');
    expect(step.ui.note).toBeTruthy();
    ui = standPress(state, step.ui, 'clear').ui;
    // richtig: das Wechselgeld mit 1-Cent-Stücken und 5-€-Scheinen zusammenlegen (über größte Stücke)
    let rest = c.paid - c.total;
    for (const u of [5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5, 2, 1]) {
      while (rest >= u) {
        ui = standPress(state, ui, `u:${u}`).ui;
        rest -= u;
      }
    }
    ui = standPress(state, ui, 'give').ui;
    expect(ui.step).toBe('thanks');
    expect(standPress(state, ui, 'next').serve).toBe(true);
    const m = standModel(state, ui);
    expect(m.rows.some((r) => r.kind === 'buttons')).toBe(true);
  });

  it('die Kasse mit Münzen und Scheinen bleibt groß genug bedienbar', () => {
    const state = { round: 0, served: 0 };
    const ui = { ...standStart(), step: 'change' as const };
    expect(angularSize(smallestTarget(tafelLayout(standModel(state, ui))), TAFEL_DISTANCE.max)).toBeGreaterThanOrEqual(XR_MIN_TARGET_DEG);
  });

  it('nach fünf Kunden: Feierabend mit freiwilligem neuen Tag', () => {
    const state = { round: 0, served: 5 };
    expect(JSON.stringify(standModel(state, standStart()))).toContain('newday');
    expect(standPress(state, standStart(), 'newday').newDay).toBe(true);
  });
});
