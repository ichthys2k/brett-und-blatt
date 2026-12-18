import { beforeEach, describe, expect, it, vi } from 'vitest';

// Lernereignis answerCorrect (Q4.1, #1667): richtige Antworten aus dem Lernbericht zählen im eigenen Pass.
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

const { answerEventsFor, countLearnAnswers, countKarteikastenAnswer, karteikastenEvent, learnAnswerTargets } = await import('../apps/web/src/lib/questLearning');
const { BUILTIN_QUESTS } = await import('../apps/web/src/lib/questCatalog');
const { QUESTS_KEY, loadQuests, takeCompletedQuests } = await import('../apps/web/src/lib/questStore');
const { createPassBook } = await import('../apps/web/src/lib/passes');
const { applyQuestEvent, emptyQuestState, mergeQuestStates, questContractChecks, sanitizeQuestState, topicKey } = await import('../packages/quests/src');
const { encodeLearnOption, quizLearningReport, redactLearnOption } = await import('../packages/engine/src');
type QuestDef = import('../packages/quests/src').QuestDef;

const memoryBook = () =>
  createPassBook({ get: (k) => data.get(k) ?? null, set: (k, v) => void data.set(k, v), remove: (k) => void data.delete(k), keys: () => [...data.keys()] });
const lernOption = (name: string) =>
  encodeLearnOption({ name, kind: 'choice', items: [{ kind: 'choice', id: 'a', question: 'Frage?', correct: 'ja', wrong: ['nein', 'vielleicht'] }] } as never);
const sure = (n: number, wrong = 0) => [...Array(n).fill({ sure: true }), ...Array(wrong).fill({ sure: false })] as { sure: boolean }[];
const mia = { kind: 'human' as const, name: 'Mia' };
const bot = { kind: 'bot' as const, name: 'Computer', level: 'easy' as const };
const own = () => takeCompletedQuests().filter((id) => id.startsWith('lernen:'));
const byId = (id: string) => BUILTIN_QUESTS.find((q) => q.id === id)!;

describe('Quest answerCorrect aus Lernstoff (#1667)', () => {
  beforeEach(() => {
    data.clear();
    takeCompletedQuests();
  });

  it('die Lern-Quests bestehen die Vertragsprüfungen und tragen keinen Druck', () => {
    const defs = BUILTIN_QUESTS.filter((q) => q.id.startsWith('lernen:'));
    expect(defs.map((q) => q.id)).toEqual(['lernen:richtige-antworten', 'lernen:themen', 'lernen:25-antworten', 'lernen:5-themen', 'lernen:karteikasten']);
    for (const check of questContractChecks(defs)) check.run();
    expect(byId('lernen:themen').goals[0]!.distinct).toBe('topic');
  });

  it('topicKey: nur Kleinbuchstaben, Ziffern, Bindestriche; Umlaute übersetzt; Name nie im Schlüssel', () => {
    expect(topicKey('Mathe 6::01 Brüche')).toBe('mathe-6-01-bruche'.replace('bruche', 'brueche'));
    expect(topicKey('  !!! ')).toBeNull();
    expect(topicKey('x'.repeat(100))!.length).toBe(40);
    expect(topicKey('Straße')).toBe('strasse');
  });

  it('richtige Antworten einer Partie mit Lernstoff werden gezählt, falsche nicht', () => {
    const events = answerEventsFor(sure(3, 2), { lern: lernOption('Hauptstädte') }, 10);
    expect(events).toHaveLength(3);
    expect(events[0]).toEqual({ kind: 'answerCorrect', at: 10, topic: 'hauptstaedte' });
    expect(answerEventsFor(sure(0, 4), { lern: lernOption('Hauptstädte') }, 10)).toEqual([]);
  });

  it('ohne Lernstoff (kein lern) zählt nichts, auch wenn das Spiel „sicher“ meldet', () => {
    expect(answerEventsFor(sure(5), {}, 10)).toEqual([]);
    expect(answerEventsFor(sure(5), { lern: '' }, 10)).toEqual([]);
    expect(answerEventsFor(sure(5), undefined, 10)).toEqual([]);
  });

  it('online reicht die Kurzform der Option (Name, Art, Anzahl) für das Thema', () => {
    const short = redactLearnOption(lernOption('Bruchrechnen'));
    expect(answerEventsFor(sure(1), { lern: short }, 1)[0]).toMatchObject({ topic: 'bruchrechnen' });
  });

  it('der Lernbericht der Quiz-Hülle liefert genau die richtigen Antworten des Platzes', () => {
    const view = { quiz: { results: [{ row: 'r1', seat: 0, right: true }, { row: 'r2', seat: 0, right: false }, { row: 'r3', seat: 1, right: true }, { row: 'r4', seat: 0, right: true }] } };
    const rows = quizLearningReport(view as never, 0);
    expect(answerEventsFor(rows, { lern: lernOption('Kapitel') }, 1)).toHaveLength(2);
  });

  it('Zähler und Themen-Schlüssel landen im Quest-Stand, Stoff und Name nie', () => {
    countLearnAnswers({ seats: [mia, bot], options: { lern: lernOption('Geheimes Paket') }, report: () => sure(4, 1), at: 100 });
    const raw = data.get(QUESTS_KEY)!;
    const state = sanitizeQuestState(JSON.parse(raw));
    expect(state.progress['lernen:richtige-antworten']).toEqual({ antworten: { n: 4 } });
    expect(state.progress['lernen:themen']).toEqual({ themen: { n: 1, seen: ['geheimes-paket'] } });
    expect(raw).not.toContain('Geheimes');
    expect(raw).not.toContain('Frage?');
  });

  it('zehn richtige Antworten schließen die Quest ab, über mehrere Partien', () => {
    countLearnAnswers({ seats: [mia, bot], options: { lern: lernOption('A') }, report: () => sure(6), at: 1 });
    expect(own()).toEqual([]);
    countLearnAnswers({ seats: [mia, bot], options: { lern: lernOption('A') }, report: () => sure(6), at: 2 });
    expect(own()).toEqual(['lernen:richtige-antworten']);
    expect(loadQuests().done['lernen:richtige-antworten']).toBe(2);
  });

  it('drei Themen: dasselbe Thema zählt nur einmal, ein drittes schließt ab', () => {
    const play = (name: string, at: number) => countLearnAnswers({ seats: [mia, bot], options: { lern: lernOption(name) }, report: () => sure(2), at });
    play('Eins', 1);
    play('Eins', 2);
    play('Zwei', 3);
    expect(loadQuests().progress['lernen:themen']!.themen).toEqual({ n: 2, seen: ['eins', 'zwei'] });
    expect(own()).toEqual([]);
    play('Drei', 4);
    expect(own()).toContain('lernen:themen');
  });

  it('ein Gast zählt nicht', () => {
    memoryBook().createNew({ name: '', avatar: '', hasCode: false }, { guest: true });
    countLearnAnswers({ seats: [mia, bot], options: { lern: lernOption('A') }, report: () => sure(12), at: 1 });
    expect(data.get(QUESTS_KEY)).toBeUndefined();
  });

  it('Zuordnung der Plätze: online nur der eigene, nicht im Turnier und nicht als Zuschauer', () => {
    const seats = [mia, bot, { kind: 'human' as const, name: 'Lena' }];
    expect(learnAnswerTargets(seats, { yourSeat: 2, tournament: false })).toEqual([{ seat: 2, passId: null }]);
    expect(learnAnswerTargets(seats, { yourSeat: 2, tournament: true })).toEqual([]);
    expect(learnAnswerTargets(seats, { yourSeat: null, tournament: false })).toEqual([]);
  });

  it('am Gerät: Plätze mit Pass zählen für ihren Pass, vom freien Namen nur der erste (aktiver Pass), Bots nie', () => {
    const seats = [{ ...mia, passId: 'p1' }, bot, { kind: 'human' as const, name: 'Lena' }, { kind: 'human' as const, name: 'Tom' }, { kind: 'human' as const, name: 'Uli', passId: 'p2' }];
    expect(learnAnswerTargets(seats)).toEqual([
      { seat: 0, passId: 'p1' },
      { seat: 2, passId: null },
      { seat: 4, passId: 'p2' },
    ]);
  });

  it('Hot-Seat: der Pass mit Platz zählt seine eigenen richtigen Antworten, nicht die des anderen', () => {
    const book = memoryBook();
    const a = book.touch({ name: 'Mia', avatar: '🦊', hasCode: true })!;
    const b = book.createNew({ name: 'Lena', avatar: '🐸', hasCode: true })!;
    book.switchTo(a, { name: 'Mia', avatar: '🦊', hasCode: true });
    const seats = [{ ...mia, passId: a }, { kind: 'human' as const, name: 'Lena', passId: b }];
    countLearnAnswers({ seats, options: { lern: lernOption('T') }, report: (seat) => (seat === 0 ? sure(5) : sure(1)), at: 1 });
    expect(loadQuests().progress['lernen:richtige-antworten']).toEqual({ antworten: { n: 5 } });
    const other = sanitizeQuestState(JSON.parse(data.get(`brett-und-blatt:pass:${b}:${QUESTS_KEY}`)!));
    expect(other.progress['lernen:richtige-antworten']).toEqual({ antworten: { n: 1 } });
  });

  it('Ereignis ohne Thema zählt bei distinct topic nicht, bei der Zahl-Quest schon', () => {
    const defs = BUILTIN_QUESTS.filter((q) => q.id.startsWith('lernen:')) as QuestDef[];
    const { state } = applyQuestEvent(emptyQuestState(), defs, { kind: 'answerCorrect', at: 1 });
    expect(state.progress['lernen:richtige-antworten']).toEqual({ antworten: { n: 1 } });
    expect(state.progress['lernen:themen']).toBeUndefined();
  });

  it('Zusammenführen zweier Geräte: Themen werden vereinigt, der Zähler zählt alle verschiedenen', () => {
    const defs = BUILTIN_QUESTS.filter((q) => q.id === 'lernen:themen');
    const ev = (topic: string) => ({ kind: 'answerCorrect' as const, at: 1, topic });
    const a = applyQuestEvent(applyQuestEvent(emptyQuestState(), defs, ev('eins')).state, defs, ev('zwei')).state;
    const b = applyQuestEvent(emptyQuestState(), defs, ev('drei')).state;
    const merged = mergeQuestStates(a, b);
    expect(merged.progress['lernen:themen']!.themen).toEqual({ n: 3, seen: ['drei', 'eins', 'zwei'] });
    expect(mergeQuestStates(b, a)).toEqual(merged);
    // Mit dem nächsten Ereignis ist die Quest (3 Themen) fertig, auch wenn kein Gerät allein drei hatte.
    expect(applyQuestEvent(merged, defs, ev('eins')).completed).toEqual(['lernen:themen']);
  });

  it('Karteikasten (#1656): nur gewusste Karten zählen, mit Themen-Schlüssel, ohne Stoff', () => {
    expect(karteikastenEvent('Mathe 6::01 Brüche', 1, 5)).toBeNull();
    const ev = karteikastenEvent('Mathe 6::01 Brüche', 3, 5)!;
    expect(ev).toEqual({ kind: 'answerCorrect', at: 5, packId: 'karteikasten', topic: topicKey('Mathe 6::01 Brüche') });
    for (let i = 0; i < 12; i++) countKarteikastenAnswer('Mathe 6::01 Brüche', 2, 10 + i);
    countKarteikastenAnswer('Mathe 6::01 Brüche', 1, 99);
    const state = loadQuests();
    expect(state.progress['lernen:karteikasten']).toEqual({ karten: { n: 10 } });
    expect(state.done['lernen:karteikasten']).toBeDefined();
    // Karteikasten-Karten zählen auch für die allgemeinen Antwort-Quests.
    expect(state.done['lernen:richtige-antworten']).toBeDefined();
  });

  it('Karteikasten (#1656): ein Gast zählt nichts', () => {
    memoryBook().createNew({ name: '', avatar: '', hasCode: false }, { guest: true });
    countKarteikastenAnswer('A', 3, 1);
    expect(data.get(QUESTS_KEY)).toBeUndefined();
  });
});
