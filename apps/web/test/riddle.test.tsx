import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LockChain } from '../../../packages/quests/src';

// Rätselketten (#1770): eingebaute Escape-Quest, Speicher, Editor-Hilfen und die Schloss-Oberfläche (ohne Browser gerendert).
const data = new Map<string, string>();
vi.stubGlobal('window', {
  localStorage: {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() {
      return data.size;
    },
  },
  location: { origin: 'https://spiele.example', pathname: '/' },
  addEventListener() {},
  removeEventListener() {},
});
vi.mock('../src/lib/playerPass', () => ({ passSyncSoon: () => undefined }));
vi.mock('../src/lib/chronikStore', () => ({ rememberReplay: () => undefined }));

const quests = await import('../../../packages/quests/src');
const { builtinChain, BACKSTUBE_ID, matchesAnswer, riddleTool } = await import('../src/lib/escapeQuests');
const { BUILTIN_QUESTS } = await import('../src/lib/questCatalog');
const store = await import('../src/lib/raetsel');
const { loadQuests, takeCompletedQuests } = await import('../src/lib/questStore');
const draft = await import('../src/console/quests/riddleDraft');
const { RiddlePlayer } = await import('../src/console/quests/RiddlePlayer');
const { RiddleEditor } = await import('../src/console/quests/RiddleEditor');
const { RiddlePage, readCode, chainLink } = await import('../src/console/quests/RiddlePage');
const { OpenChainList, unfinishedChains } = await import('../src/console/quests/OpenChains');
const { questChainId, questLockHref, parseQuestPage } = await import('../src/console/quests/questBook');
const { parseRoute, paths } = await import('../src/lib/router');
const { KnsCodeLock, turnCode } = await import('@brett-und-blatt/ui');

const backstube = () => builtinChain(BACKSTUBE_ID)!;

describe('Die verschlossene Backstube', () => {
  it('ist eine gültige Kette ohne Druck mit drei Schlössern aus Paketaufgaben und einem Wortschloss', () => {
    const chain = backstube();
    expect(chain).not.toBeNull();
    for (const check of quests.chainContractChecks([chain])) check.run();
    expect(chain.locks.map((l) => l.kind)).toEqual(['zahl', 'zahl', 'wort']);
    expect(chain.locks.map((l) => l.tasks.length)).toEqual([3, 4, 4]);
    expect(quests.lockCode(chain.locks[2]!)).toBe('BROT');
    // Die Zahlen kommen aus festen Seeds: dieselbe Kette bei jedem Aufruf.
    expect(JSON.stringify(builtinChain(BACKSTUBE_ID))).toBe(JSON.stringify(chain));
    expect(builtinChain('gibt-es-nicht')).toBeNull();
  });

  it('lässt sich mit den richtigen Antworten Schloss für Schloss öffnen; zählt als Quest und wird nie bestraft', () => {
    const chain = backstube();
    let run = quests.emptyRun();
    let state = quests.emptyQuestState();
    const def = BUILTIN_QUESTS.find((q) => q.id === 'raetsel:backstube')!;
    expect(quests.questView(def, state, 1).status).toBe('open');
    for (const [i, lock] of chain.locks.entries()) {
      // Falsche Antwort: freundlich abgelehnt, nichts ändert sich.
      const miss = quests.answerTask(chain, run, i, 0, 'xyz', matchesAnswer);
      expect(miss.part).toBeNull();
      expect(miss.run).toBe(run);
      for (const [j, task] of lock.tasks.entries()) run = quests.answerTask(chain, run, i, j, task.answer!, matchesAnswer).run;
      const code = quests.lockCode(lock)!;
      expect(quests.tryOpen(chain, run, code.replace(/./, (c) => (c === '0' ? '1' : '0'))).opened).toBe(false);
      run = quests.tryOpen(chain, run, code).run;
      state = quests.applyQuestEvent(state, BUILTIN_QUESTS, { kind: 'lockOpened', at: 10 + i, chainId: chain.id, lock: i + 1 }).state;
    }
    expect(quests.chainDone(chain, run)).toBe(true);
    expect(quests.questView(def, state, 100).status).toBe('done');
    expect(def.rewardChoice).toBe(true);
    expect(def.rewards).toHaveLength(3);
  });

  it('gibt nur den vier Aufgaben der Vorratskammer das Werkzeug „Schriftlich rechnen“, passend zur Lösung', () => {
    const chain = backstube();
    chain.locks[1]!.tasks.forEach((task, j) => {
      const tool = riddleTool(chain, 1, j)!;
      const [, a, b] = /^schriftlich\(plus; (\d+); (\d+)\)$/.exec(tool)!;
      expect(String(Number(a) + Number(b))).toBe(task.answer);
    });
    for (const i of [0, 2]) chain.locks[i]!.tasks.forEach((_, j) => expect(riddleTool(chain, i, j)).toBeUndefined());
    expect(riddleTool({ ...chain, author: { by: 'family', label: 'Mama' } }, 1, 0)).toBeUndefined();
  });

  it('zeigt in der Vorratskammer vier Rechenblätter statt Eingabefelder', () => {
    data.clear();
    store.resetRaetselCache();
    store.saveRun(backstube(), { opened: 1, parts: {} });
    const html = renderToStaticMarkup(createElement(RiddlePlayer, { chain: backstube(), onBack: () => undefined }));
    expect(html).toContain('Die Vorratskammer');
    expect(html.match(/kns-riddle-tool/g)).toHaveLength(4);
    expect(html).not.toContain('class="kns-input"');
    data.clear();
    store.resetRaetselCache();
  });

  it('nimmt gleichwertige Schreibweisen an (Wortschloss: Huhn, Henne; Zahl mit Leerzeichen)', () => {
    const chain = backstube();
    const word = chain.locks[2]!;
    expect(quests.checkTaskAnswer(word.tasks[2]!, 'henne', chain.id, matchesAnswer)).toBe(true);
    expect(quests.checkTaskAnswer(word.tasks[0]!, ' 3 ', chain.id, matchesAnswer)).toBe(true);
    expect(quests.checkTaskAnswer(word.tasks[0]!, '4', chain.id, matchesAnswer)).toBe(false);
  });
});

describe('Speicher auf dem Gerät', () => {
  beforeEach(() => {
    data.clear();
    store.resetRaetselCache();
    takeCompletedQuests();
  });
  const mine = (): LockChain => ({
    id: 'r-abc123',
    title: 'Eigenes Rätsel',
    author: { by: 'family', label: 'Mama und Papa' },
    locks: [
      {
        kind: 'zahl',
        title: 'Truhe',
        tasks: [
          { prompt: '2 + 2', answer: '4', part: '4' },
          { prompt: '3 + 3', answer: '6', part: '6' },
          { prompt: '4 + 4', answer: '8', part: '8' },
        ],
      },
    ],
  });

  it('speichert Ketten, lehnt Unbrauchbares ab, löscht samt Stand', () => {
    expect(store.saveChain(mine())).toBe(true);
    expect(store.saveChain({ ...mine(), id: 'r-bad', title: '' })).toBe(false);
    expect(store.loadChains().map((c) => c.id)).toEqual(['r-abc123']);
    const chain = store.loadChains()[0]!;
    store.saveRun(chain, { opened: 1, parts: { '0:0': '4' } });
    store.resetRaetselCache();
    expect(store.runOf(store.loadChains()[0]!).opened).toBe(1);
    store.restartRun(chain);
    expect(store.runOf(chain)).toEqual(quests.emptyRun());
    store.deleteChain('r-abc123');
    expect(store.loadChains()).toEqual([]);
  });

  it('öffnet einen geteilten Link: nur Prüfsummen, spielbar, nicht doppelt gespeichert', () => {
    const code = quests.encodeChain(mine())!;
    const opened = store.importChain(code)!;
    expect(opened.locks[0]!.tasks[0]!.answer).toBeUndefined();
    expect(store.importChain(code)).toEqual(opened);
    expect(store.loadChains()).toHaveLength(1);
    expect(store.importChain('1~müll')).toBeNull();
    expect(readCode(`https://x.example/#/questbuch?seite=raetsel&kette=${encodeURIComponent(code)}`)).toBe(code);
    expect(readCode(code)).toBe(code);
    expect(readCode('hallo')).toBeNull();
    expect(chainLink(mine())).toContain(`kette=${encodeURIComponent(code)}`);
  });

  it('meldet ein geöffnetes Schloss als Ereignis (nur eingebaute Quests zählen es)', () => {
    store.reportLockOpened(BACKSTUBE_ID, 1, 5000);
    expect(loadQuests().progress['raetsel:backstube']?.['schloss-1']?.n).toBe(1);
    store.reportLockOpened(BACKSTUBE_ID, 3, 5001);
    // Reihenfolge: das dritte zählt erst nach dem zweiten.
    expect(loadQuests().progress['raetsel:backstube']?.['schloss-3']).toBeUndefined();
    store.reportLockOpened(BACKSTUBE_ID, 2, 5002);
    store.reportLockOpened(BACKSTUBE_ID, 3, 5003);
    expect(loadQuests().done['raetsel:backstube']).toBe(5003);
    expect(takeCompletedQuests()).toEqual(['raetsel:backstube']);
  });
});

describe('Editor-Hilfen', () => {
  it('neue Kette, Stellen, Teil aus der Lösung, Art ändern', () => {
    let chain = draft.emptyChain('teacher', 'r-xyz999');
    expect(chain.locks[0]!.tasks).toHaveLength(3);
    expect(draft.draftProblem(chain)).toMatch(/Titel/);
    chain = draft.setAnswer(chain, 0, 0, '1 234');
    expect(chain.locks[0]!.tasks[0]!.part).toBe('4');
    // Ein schon gesetzter Teil bleibt.
    chain = draft.setTask(chain, 0, 0, { part: '9' });
    chain = draft.setAnswer(chain, 0, 0, '77');
    expect(chain.locks[0]!.tasks[0]!.part).toBe('9');
    expect(draft.cleanPart('wort', 'ab')).toBe('B');
    expect(draft.cleanPart('zahl', 'ab')).toBe('');
    expect(draft.cleanPart('zahl', '57')).toBe('7');
    chain = draft.setKind(chain, 0, 'wort');
    expect(chain.locks[0]!.tasks[0]!.part).toBe('');
    expect(draft.resizeTasks(chain, 0, -1).locks[0]!.tasks).toHaveLength(3);
    for (let i = 0; i < 5; i++) chain = draft.resizeTasks(chain, 0, 1);
    expect(chain.locks[0]!.tasks).toHaveLength(6);
    for (let i = 0; i < 6; i++) chain = draft.addLock(chain);
    expect(chain.locks).toHaveLength(5);
    expect(draft.removeLock(chain, 1).locks).toHaveLength(4);
    expect(draft.removeLock(draft.emptyChain(), 0).locks).toHaveLength(1);
  });

  it('eine ausgefüllte Kette ist speicherbar und teilbar', () => {
    let chain = draft.emptyChain('teacher', 'r-ok1234');
    chain = { ...chain, title: 'Klassenrätsel', author: { by: 'teacher', label: 'Frau Meier' } };
    chain = draft.setLock(chain, 0, { title: 'Das Schloss' });
    for (let j = 0; j < 3; j++) {
      chain = draft.setTask(chain, 0, j, { prompt: `Aufgabe ${j}` });
      chain = draft.setAnswer(chain, 0, j, String(j + 5));
    }
    expect(draft.draftProblem(chain)).toBeNull();
    expect(draft.codePreview(chain.locks[0]!)).toBe('567');
    expect(quests.decodeChain(quests.encodeChain(chain)!)?.title).toBe('Klassenrätsel');
    expect(draft.newChainId(() => 0.5)).toMatch(/^r-[0-9a-z]{6}$/);
  });
});

describe('Oberfläche', () => {
  it('Code-Schloss: ein Rädchen je Stelle, Knöpfe mit Namen, offen/zu', () => {
    const html = renderToStaticMarkup(createElement(KnsCodeLock, { kind: 'zahl', value: '297', onChange: () => undefined, label: 'Zahlenschloss' }));
    expect(html.match(/kns-lock-wheel/g)).toHaveLength(3);
    expect(html.match(/<button/g)).toHaveLength(6);
    expect(html).toContain('aria-label="Rädchen 2 hochdrehen"');
    expect(html).toContain('aria-label="2: 9"');
    expect(html).toContain('data-open="false"');
    expect(html).toContain('kns-padlock');
    const open = renderToStaticMarkup(createElement(KnsCodeLock, { kind: 'wort', value: 'BROT', onChange: () => undefined, label: 'Wortschloss', open: true }));
    expect(open).toContain('data-open="true"');
    expect(open).toContain('kns-lock-sparks');
    expect(open.match(/disabled=""/g)).toHaveLength(8);
  });

  it('Code-Schloss: falscher Versuch rüttelt, ohne die Lösung zu nennen', () => {
    const html = renderToStaticMarkup(createElement(KnsCodeLock, { kind: 'zahl', value: '297', onChange: () => undefined, label: 'Zahlenschloss', wrong: 1 }));
    expect(html).toContain('data-wrong="true"');
    expect(html).not.toMatch(/aria-label="[^"]*297/);
  });

  it('turnCode dreht ein Rädchen und lässt die anderen', () => {
    expect(turnCode('zahl', '297', 1, 1)).toBe('207');
    expect(turnCode('zahl', '297', 0, -3)).toBe('997');
    expect(turnCode('wort', 'AZA', 1, 1)).toBe('AAA');
    expect(turnCode('wort', 'ABC', 0, 1)).toBe('BBC');
    expect(turnCode('zahl', '123', 7, 1)).toBe('123');
  });

  it('Spieler: Titel, Fortschritt, Aufgaben mit Eingabe und Prüfen, Rädchen, Öffnen', () => {
    data.clear();
    store.resetRaetselCache();
    const html = renderToStaticMarkup(createElement(RiddlePlayer, { chain: backstube(), onBack: () => undefined }));
    expect(html).toContain('Die verschlossene Backstube');
    expect(html).toContain('Bäckerin Gans');
    expect(html).toContain('0 von 3 Schlössern offen');
    expect(html).toContain('Schloss 1 von 3');
    expect(html).toContain('Die Hintertür');
    expect(html.match(/>Prüfen</g)).toHaveLength(3);
    expect(html).toContain('Schloss öffnen');
    expect(html).toContain('Rädchen 3 hochdrehen');
    expect(html).not.toContain('Von vorn');
  });

  it('Spieler mit geteilter Kette zeigt „von …“ und bietet Teilen und Bearbeiten', () => {
    const chain: LockChain = { id: 'r-zz', title: 'Mathe-Rätsel', author: { by: 'teacher', label: 'Frau Meier' }, locks: [{ kind: 'zahl', title: 'Tür', tasks: [1, 2, 3].map((n) => ({ prompt: `${n} + 1`, answer: String(n + 1), part: String(n + 1) })) }] };
    const html = renderToStaticMarkup(createElement(RiddlePlayer, { chain, onBack: () => undefined, onShare: () => undefined, onEdit: () => undefined }));
    expect(html).toContain('von Frau Meier');
    expect(html).toContain('Link und QR-Code');
    expect(html).toContain('Bearbeiten');
  });

  it('Editor: Felder für Titel, Schloss, Aufgabe, Lösung, Teil; Speichern gesperrt bis alles stimmt', () => {
    const html = renderToStaticMarkup(createElement(RiddleEditor, { initial: draft.emptyChain('family', 'r-e1'), onSave: () => undefined, onCancel: () => undefined, onTry: () => undefined }));
    expect(html).toContain('Titel');
    expect(html).toContain('Aufgabe 3');
    expect(html).toContain('Lösung 1');
    expect(html).toContain('Ziffer 2 des Codes');
    expect(html).toContain('kein echter Schutz');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Speichern</);
    expect(html).toContain('Gib der Kette einen Titel');
  });

  it('Seite Rätsel: eingebaute Quest, eigene Liste, Link öffnen', () => {
    data.clear();
    store.resetRaetselCache();
    const html = renderToStaticMarkup(createElement(RiddlePage, {}));
    expect(html).toContain('Die verschlossene Backstube');
    expect(html).toContain('Escape-Quest');
    expect(html).toContain('Neues Rätsel bauen');
    expect(html).toContain('Rätsel per Link öffnen');
  });
});

describe('Verbindung zum Quest-Buch und zur Adresse', () => {
  it('„Offen“ zeigt nur unfertige gespeicherte Ketten; der Link öffnet die Kette', () => {
    data.clear();
    store.resetRaetselCache();
    const tasks = [1, 2, 3].map((n) => ({ prompt: `${n} + 1`, answer: String(n + 1), part: String(n + 1) }));
    const lock = { kind: 'zahl' as const, title: 'Tür', tasks };
    const chain: LockChain = { id: 'r-offen1', title: 'Dachboden', author: { by: 'teacher', label: 'Frau Meier' }, locks: [lock, lock, lock] };
    const solved: LockChain = { ...chain, id: 'r-fertig', title: 'Keller' };
    store.saveChain(chain);
    store.saveChain(solved);
    store.saveRun(chain, { opened: 1, parts: {} });
    store.saveRun(solved, { opened: 3, parts: {} });
    const html = renderToStaticMarkup(createElement(OpenChainList, { chains: unfinishedChains(store.loadChains()) }));
    expect(html).toContain('Dachboden');
    expect(html).toContain('von Frau Meier');
    expect(html).toContain('1 von 3 Schlössern offen');
    expect(html).not.toContain('Keller');
    expect(html).toContain(`href="${paths.riddle(chain.id).replace('&', '&amp;')}"`);
    const page = renderToStaticMarkup(createElement(RiddlePage, { chain: chain.id }));
    expect(page).toContain('Dachboden');
    expect(page).toContain('Schloss 2 von 3');
    expect(page).not.toContain('Neues Rätsel bauen');
    expect(renderToStaticMarkup(createElement(OpenChainList, { chains: [] }))).toBe('');
    data.clear();
    store.resetRaetselCache();
  });

  it('die Backstube-Quest führt zu den Schlössern, nur solange sie offen ist', () => {
    const def = BUILTIN_QUESTS.find((q) => q.id === 'raetsel:backstube')!;
    expect(questChainId(def)).toBe(BACKSTUBE_ID);
    const view = quests.questView(def, quests.emptyQuestState(), 1);
    expect(questLockHref({ def, view })).toBe(paths.riddle(BACKSTUBE_ID));
    expect(questLockHref({ def, view: { ...view, status: 'done' } })).toBeNull();
  });

  it('Adresse: Seite Rätsel mit Kette; ohne Seite gilt Rätsel; große Ketten werden gekürzt', () => {
    expect(parseQuestPage('raetsel')).toBe('raetsel');
    expect(parseRoute(paths.riddle(BACKSTUBE_ID))).toEqual({ name: 'quests', tab: 'raetsel', chain: BACKSTUBE_ID });
    expect(parseRoute('#/questbuch?kette=backstube')).toEqual({ name: 'quests', tab: 'raetsel', chain: 'backstube' });
    expect(parseRoute('#/questbuch?seite=done')).toEqual({ name: 'quests', tab: 'done' });
    expect(parseRoute('#/questbuch')).toEqual({ name: 'quests' });
    const route = parseRoute(`#/questbuch?kette=${'a'.repeat(5000)}`);
    expect(route.name === 'quests' && route.chain?.length).toBe(2500);
  });
});
