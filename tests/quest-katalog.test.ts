import { beforeEach, describe, expect, it, vi } from 'vitest';
import { shopTier } from '../packages/engine/src/player-figure-shop';

// Die zwölf eingebauten Quests (Q2.1, #1664): Vertragsprüfungen, echte Spiele und je Quest eine Partie durch den Recorder.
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
  addEventListener() {},
  removeEventListener() {},
});
vi.mock('../apps/web/src/lib/playerPass', () => ({ passSyncSoon: () => undefined }));
vi.mock('../apps/web/src/lib/chronikStore', () => ({ rememberReplay: () => undefined }));

const { BUILTIN_QUESTS } = await import('../apps/web/src/lib/questCatalog');
const { rowsFor, saveRows } = await import('../apps/web/src/lib/passRecorder');
const { loadQuests, takeCompletedQuests } = await import('../apps/web/src/lib/questStore');
const { questContractChecks, questView } = await import('../packages/quests/src');
const { CATEGORIES } = await import('../apps/web/src/lib/rubriken');
const { RESIDENTS } = await import('../packages/brezelbach/src');
const { gameInfos } = await import('../apps/web/src/lib/modules');

type Seats = Parameters<typeof rowsFor>[0]['seats'];
const mia = { kind: 'human' as const, name: 'Mia' };
const lena = { kind: 'human' as const, name: 'Lena' };
const bot = (level: 'easy' | 'medium' | 'hard') => ({ kind: 'bot' as const, name: 'Computer', level });
let n = 0;
let clock = 1_000_000;
/** Schickt eine Partie durch den echten Recorder. */
function play(gameId: string, seats: Seats, winners: number[] | 'draw', online = false): void {
  n += 1;
  clock += 1000;
  const result = winners === 'draw' ? ({ kind: 'draw' } as const) : ({ kind: 'win', winners } as const);
  saveRows(rowsFor({ gameId, sessionId: `s${n}`, result, seats, endedAt: clock, durationMs: 1000, ...(online ? { online: { yourSeat: 0, tournament: false } } : {}) }), seats);
}
const status = (id: string) => questView(BUILTIN_QUESTS.find((q) => q.id === id)!, loadQuests(), clock + 1).status;
const doneIds = () => Object.keys(loadQuests().done).sort();

describe('Eingebaute Quests (#1664)', () => {
  for (const check of questContractChecks(BUILTIN_QUESTS)) it(check.name, check.run);

  it('es sind vierzig (vier für neuere Welten; drei aus Q2 dazu: Bot-Stufen und Turnier; zwölf aus Q2.1, fünf aus Q4.1 und #1656, drei aus Q5.1, vier aus Q5.3, eine Rätselkette aus #1770, der Mutschelstand aus #1769, die Stillarbeits-Wiese aus #1771, eine aus #1841, zwei aus #1846 samt zwei Begrüßungen, eine aus G5 #1970), alle eingebaut', () => {
    expect(BUILTIN_QUESTS).toHaveLength(40);
    // Q2 (#1654) verlangt mindestens zwanzig; gezählt werden ausdrücklich alle eingebauten, auch Welten, Bewohner, Rätsel und Stand.
    expect(BUILTIN_QUESTS.length).toBeGreaterThanOrEqual(20);
    expect(BUILTIN_QUESTS.every((q) => q.source === 'builtin' && !q.binding)).toBe(true);
  });

  it('alle genannten Spiele gibt es wirklich und Rubriken haben genug für drei verschiedene', () => {
    const known = new Set(gameInfos.map((g) => g.id));
    for (const quest of BUILTIN_QUESTS) {
      for (const goal of quest.goals) {
        if (goal.match.kind !== 'gameFinished') continue;
        const ids = goal.match.gameIds ?? [];
        for (const id of ids) expect(known.has(id), `${quest.id}: ${id}`).toBe(true);
        if (goal.distinct && ids.length > 0) expect(ids.length).toBeGreaterThanOrEqual(goal.target);
      }
    }
    for (const c of CATEGORIES) expect(c.gameIds.length).toBeGreaterThanOrEqual(3);
  });

  it('Auftraggeber sind Bewohner von Mutschelbach', () => {
    const names = new Set(RESIDENTS.map((r) => r.name));
    for (const quest of BUILTIN_QUESTS) expect(names.has(quest.giver ?? ''), `${quest.id}: ${quest.giver}`).toBe(true);
  });

  it('Belohnungen: Auswahl von Figurenteilen (Q2.2) oder eine feste Backzeit (Q2.3), keine Fenster (nichts verfällt)', () => {
    for (const quest of BUILTIN_QUESTS) {
      if (quest.rewards) {
        const bewohner = quest.goals.some((g) => g.match.kind === 'worldEvent' && g.match.name.startsWith('npc:'));
        if (bewohner) continue; // eigene Regeln, siehe unten
        if (quest.rewardChoice) expect(quest.rewards.every((r) => r.kind === 'figurePart')).toBe(true);
        else expect(quest.rewards.map((r) => r.kind)).toEqual(['backzeit']);
      }
      expect(quest.window).toBeUndefined();
    }
  });

  it('Welt- und Lern-Quests (Q5.3, #1656): Belohnung nur als Wahl dreier verschiedener Teile der Stufe schlicht, die sonst keine Quest vergibt', () => {
    const all = BUILTIN_QUESTS.flatMap((q) => (q.rewards ?? []).flatMap((r) => (r.kind === 'figurePart' ? [r.part] : [])));
    expect(new Set(all).size).toBe(all.length);
    for (const quest of BUILTIN_QUESTS.filter((q) => (q.id.startsWith('welt:') || q.id.startsWith('lernen:')) && q.rewards && !q.goals.some((g) => g.match.kind === 'worldEvent' && g.match.name.startsWith('npc:')))) {
      expect(quest.rewardChoice).toBe(true);
      expect(quest.rewards).toHaveLength(3);
      for (const r of quest.rewards!) {
        const [slot, form] = (r.kind === 'figurePart' ? r.part : '').split(':');
        expect(shopTier(slot!, form!), `${quest.id}: ${slot}:${form}`).toBe('schlicht');
      }
    }
  });

  it('Bewohner im Klötzchenland (#1846): je Auftrag eine Quest mit dem Ereignis `npc:<bewohner>:<auftrag>`, Auftraggeber stimmt', async () => {
    const { BEWOHNER, bewohnerEventName } = await import('../packages/worlds/kloetzchenland/src/bewohner');
    for (const b of BEWOHNER) {
      const quest = BUILTIN_QUESTS.find((q) => q.id === b.task.questId);
      expect(quest, b.id).toBeDefined();
      expect(quest!.giver).toBe(b.name);
      const goal = quest!.goals[0]!;
      expect(goal.match).toEqual({ kind: 'worldEvent', worldId: 'kloetzchenland', name: bewohnerEventName(b, b.task) });
      // Das Ansprechen (`npc:<id>`) zählt nicht schon als Abgabe.
      expect(bewohnerEventName(b)).not.toBe(goal.match.kind === 'worldEvent' ? goal.match.name : '');
    }
  });

  it('Bewohner-Quests (3.G): Wahl aus Backzeit, Laden-Teil und Stempel; die Begrüßung gibt einen Stempel; kein Zufall, nur Vorhandenes', () => {
    const all = BUILTIN_QUESTS.flatMap((q) => (q.rewards ?? []).flatMap((r) => (r.kind === 'figurePart' ? [r.part] : [])));
    expect(new Set(all).size).toBe(all.length);
    const bewohner = BUILTIN_QUESTS.filter((q) => q.goals.some((g) => g.match.kind === 'worldEvent' && g.match.name.startsWith('npc:')));
    expect(bewohner.map((q) => q.id).sort()).toEqual(['welt:kloetzchenland:baeckerin', 'welt:kloetzchenland:biber', 'welt:kloetzchenland:biber-hallo', 'welt:kloetzchenland:gans-hallo']);
    for (const quest of bewohner) {
      if (quest.rewardChoice) {
        expect(quest.rewards!.map((r) => r.kind).sort()).toEqual(['backzeit', 'figurePart', 'stamp']);
        for (const r of quest.rewards!) {
          if (r.kind !== 'figurePart') continue;
          const [slot, form] = r.part.split(':');
          expect(['schlicht', 'schoen']).toContain(shopTier(slot!, form!));
        }
      } else {
        expect(quest.rewards!.map((r) => r.kind)).toEqual(['stamp']);
      }
    }
  });

  describe('je Quest eine Partie durch den Recorder', () => {
    beforeEach(() => {
      data.clear();
      takeCompletedQuests();
    });

    it('erste Partie (auch eine Niederlage, auch ein Unentschieden)', () => {
      play('chess', [mia, bot('easy')], [1]);
      expect(status('erstes-mal:partie')).toBe('done');
      expect(doneIds()).toEqual(['erstes-mal:partie']);
      expect(takeCompletedQuests()).toEqual(['erstes-mal:partie']);
    });

    it('erster Sieg: erst nach der ersten Partie; derselbe Sieg zählt gleich mit', () => {
      play('chess', [mia, bot('easy')], [0]);
      expect(doneIds()).toEqual(['erstes-mal:partie', 'erstes-mal:sieg']);
    });

    it('Bot-Stufen und Turnier (Q2): mittel zählt ab mittel, der Sieg über schwer wartet auf die erste Partie gegen schwer', () => {
      play('chess', [mia, bot('easy')], [0]);
      expect(status('erstes-mal:mittel')).toBe('open');
      play('chess', [mia, bot('medium')], [1]);
      expect(status('erstes-mal:mittel')).toBe('done');
      expect(status('erstes-mal:bezwinger')).toBe('locked');
      play('chess', [mia, bot('hard')], [1]);
      expect(status('erstes-mal:schwer')).toBe('done');
      expect(status('erstes-mal:bezwinger')).toBe('open');
      play('chess', [mia, bot('hard')], [0]);
      expect(status('erstes-mal:bezwinger')).toBe('done');
    });

    it('Turnier: nur Partien im Turnier zählen', () => {
      play('chess', [mia, lena], [0], true);
      expect(status('erstes-mal:turnier')).toBe('open');
      n += 1;
      clock += 1000;
      saveRows(rowsFor({ gameId: 'chess', sessionId: `s${n}`, result: { kind: 'win', winners: [0] }, seats: [mia, lena], endedAt: clock, durationMs: 1000, online: { yourSeat: 0, tournament: true } }), [mia, lena]);
      expect(status('erstes-mal:turnier')).toBe('done');
    });

    it('erste Online-Partie, auch als Niederlage; Hot-Seat zählt dafür nicht', () => {
      play('chess', [mia, lena], [0]);
      expect(status('erstes-mal:online')).toBe('open');
      play('chess', [mia, lena], [1], true);
      expect(status('erstes-mal:online')).toBe('done');
    });

    it('Bot-Stufe schwer: leicht und mittel zählen nicht', () => {
      play('chess', [mia, bot('easy')], [0]);
      play('chess', [mia, bot('medium')], [0]);
      expect(status('erstes-mal:schwer')).toBe('open');
      play('chess', [mia, bot('hard')], [1]);
      expect(status('erstes-mal:schwer')).toBe('done');
    });

    for (const category of CATEGORIES) {
      const id = { board: 'rubrik:brett', cards: 'rubrik:karten', family: 'rubrik:familie', math: 'rubrik:mathe' }[category.id];
      it(`Rubrik ${category.id}: drei verschiedene Spiele, dasselbe Spiel zählt einmal, fremde Rubrik nicht`, () => {
        const [a, b, c] = category.gameIds as [string, string, string];
        const other = CATEGORIES.find((x) => x.id !== category.id)!.gameIds[0]!;
        play(a, [mia, bot('easy')], [0]);
        play(a, [mia, bot('easy')], [0]);
        play(other, [mia, bot('easy')], [0]);
        play(b, [mia, bot('easy')], [1]);
        expect(status(id)).toBe('open');
        expect(loadQuests().progress[id]!.spiele!.n).toBe(2);
        play(c, [mia, bot('easy')], 'draw');
        expect(status(id)).toBe('done');
      });
    }

    it('zu zweit am Tisch, dann drei verschiedene Spiele (frühestens danach)', () => {
      play('chess', [mia, lena], [0]);
      expect(doneIds()).toContain('mit-menschen:zu-zweit');
      expect(status('mit-menschen:abwechslung')).toBe('open');
      play('chess', [mia, lena], [0]);
      play('checkers', [mia, lena], [1]);
      expect(status('mit-menschen:abwechslung')).toBe('open');
      play('mill', [mia, lena], [0]);
      expect(status('mit-menschen:abwechslung')).toBe('done');
    });

    it('Freunde im Netz: wartet auf die erste Online-Partie (die dann gleich mitzählt), dann drei verschiedene Spiele', () => {
      expect(status('mit-menschen:online-vielfalt')).toBe('locked');
      play('chess', [mia, lena], [0], true);
      expect(status('mit-menschen:online-vielfalt')).toBe('open');
      play('chess', [mia, lena], [0], true);
      play('checkers', [mia, lena], [0], true);
      expect(status('mit-menschen:online-vielfalt')).toBe('open');
      play('mill', [mia, lena], [0], true);
      expect(status('mit-menschen:online-vielfalt')).toBe('done');
    });

    it('Gemeinsam gewinnen: nur Siege gegen Menschen, nicht gegen Bots', () => {
      play('chess', [mia, bot('hard')], [0]);
      play('chess', [mia, lena], [1]);
      expect(status('mit-menschen:sieg')).toBe('open');
      play('chess', [mia, lena], [0]);
      expect(status('mit-menschen:sieg')).toBe('done');
    });
  });
});
