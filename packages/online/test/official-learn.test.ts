import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildTopicCatalog, contentPackCollection, decodeLearnOption, decodeLearnRef, encodeLearnOption, encodeLearnRef, inlineBotRunner, learnOptionSpec, readContentPack, resolveOptions, type AnyGameModule, type LearnTopicRef } from '@brett-und-blatt/engine';
import { gameModule as ticTacToe } from '@brett-und-blatt/game-tic-tac-toe';
import { beforeEach, describe, expect, it } from 'vitest';
import { createOfficialLearn, OFFICIAL_LEARN_TTL_MS, PROTOCOL_VERSION, Room, type RoomDeps, type RoomMessage, type RoomSnapshot, type ServerMessage } from '../src';

/*
 * Mitgelieferter Lernstoff an öffentlichen Tischen (docs/jugendschutz.md): Der Browser nennt nur das Thema, den Stoff setzt der Server
 * ein. Eigener Stoff bleibt an privaten Tischen.
 */

const CONTENT = fileURLToPath(new URL('../../../content', import.meta.url));
const PACKS = ['mathe/sek6/02-brueche-addieren-subtrahieren/fragen', 'mathe/sek6/02-brueche-addieren-subtrahieren/paare'];
const text = (path: string) => readFileSync(resolve(CONTENT, `${path}.txt`), 'utf8');
const catalog = buildTopicCatalog(PACKS.map((path) => ({ key: `bub:${path}`, group: '', col: contentPackCollection(readContentPack(text(path), path)) })));
const TOPIC = catalog[0]!.key;
const REF: LearnTopicRef = { topic: TOPIC, kind: 'choice', display: { images: 'files' } };

const loaded: string[] = [];
const files = async (file: string) => {
  loaded.push(file);
  return file === 'themen.json' ? JSON.stringify(catalog) : text(file.replace(/\.txt$/, ''));
};

const game = { ...ticTacToe, info: { ...ticTacToe.info, id: 'lernspiel' }, options: [...ticTacToe.options, { id: 'antworten', label: 'Antworten', choices: [{ value: 'auswahl', label: 'Auswahl' }, { value: 'tippen', label: 'Tippen' }], default: 'auswahl', privateOnly: true }, learnOptionSpec(['choice'], 4)] } as AnyGameModule;
const modules = new Map<string, AnyGameModule>([game, ticTacToe as AnyGameModule].map((m) => [m.info.id, m]));
const OWN = encodeLearnOption({ name: 'Eigenes', kind: 'choice', items: [1, 2, 3, 4].map((i) => ({ kind: 'choice' as const, id: `n-${i}`, question: `Frage ${i}`, correct: 'ja', wrong: ['nein'] })) });

const inbox = new Map<string, ServerMessage[]>();
beforeEach(() => {
  inbox.clear();
  loaded.length = 0;
});
const depsWith = (load = files): RoomDeps => ({
  now: () => 1_000_000,
  findGame: (id) => modules.get(id),
  botRunner: inlineBotRunner([...modules.values()], { timeBudgetMs: 5 }),
  randomSeed: () => 'STARTWERT',
  send: (c, m) => void inbox.set(c, [...(inbox.get(c) ?? []), JSON.parse(JSON.stringify(m)) as ServerMessage]),
  close: () => undefined,
  officialLearn: createOfficialLearn({ load, now: () => 0 }),
});
const settle = () => new Promise((done) => setTimeout(done, 60));
function join(room: Room, id: string) {
  room.connect(id);
  const send = (m: Record<string, unknown>) => room.receive(id, JSON.stringify(m));
  const last = <T extends ServerMessage['type']>(type: T) => [...(inbox.get(id) ?? [])].reverse().find((m) => m.type === type) as Extract<ServerMessage, { type: T }> | undefined;
  send({ type: 'hello', protocol: PROTOCOL_VERSION, token: `token-${id}-0123456789`, name: id, avatar: '🦊' });
  return { send, last, room: () => last('room') as RoomMessage };
}
const pick = (value: string) => ({ type: 'setOption', id: 'lern', value });

async function publicRoom(deps = depsWith()) {
  const room = new Room('🦊🍎🚀🎈', deps, true);
  const anna = join(room, 'anna');
  anna.send({ type: 'setGame', gameId: 'lernspiel' });
  return { room, anna, deps };
}

describe('Verweis auf ein mitgeliefertes Thema', () => {
  it('hin und zurück; alles andere ist keiner', () => {
    for (const ref of [REF, { topic: TOPIC, kind: 'pair', display: {} }, { topic: TOPIC, kind: 'term', display: { images: true, emojis: true } }] as LearnTopicRef[]) expect(decodeLearnRef(encodeLearnRef(ref))).toEqual(ref);
    for (const bad of ['', '{"thema":', OWN, '{"thema":"x","k":"choice"}', '{"thema":"thema:a","k":"unsinn"}', `{"thema":"thema:${'x'.repeat(300)}","k":"choice"}`]) expect(decodeLearnRef(bad)).toBeNull();
  });

  it('gilt nie selbst als Stoff', () => {
    expect(decodeLearnOption(encodeLearnRef(REF))).toBeNull();
    expect(resolveOptions(game, { lern: encodeLearnRef(REF) }).lern).toBe('');
  });
});

describe('Stoff vom Server', () => {
  it('leitet die Einträge aus den eigenen Paketen ab und merkt sich das Thema', async () => {
    const read = createOfficialLearn({ load: files, now: () => 0 });
    const value = decodeLearnOption(await read(REF, 'a'))!;
    expect(value).toMatchObject({ name: catalog[0]!.topic, kind: 'choice' });
    expect(value.items.length).toBeGreaterThan(15);
    expect(await read(REF, 'a')).toBe(await read(REF, 'a'));
    expect(await read(REF, 'b')).not.toBe(await read(REF, 'a'));
    expect(loaded).toEqual(['themen.json', ...PACKS.map((p) => `${p}.txt`)]);
  });

  it('kennt nur Themen aus dem Verzeichnis und liest keine anderen Pfade', async () => {
    const read = createOfficialLearn({ load: files, now: () => 0 });
    expect(await read({ ...REF, topic: 'thema:Mathe|6|gibt es nicht' }, 'a')).toBeNull();
    const odd = createOfficialLearn({ load: async (f) => (f === 'themen.json' ? JSON.stringify([{ ...catalog[0], packs: ['../geheim'] }]) : files(f)), now: () => 0 });
    expect(await odd(REF, 'a')).toBeNull();
    expect(loaded).toEqual(['themen.json']);
  });

  it('merkt sich Fehlschläge nicht und liest das Verzeichnis nach einer Weile neu', async () => {
    let fail = true;
    let now = 0;
    const read = createOfficialLearn({ load: async (f) => (fail ? Promise.reject(new Error('weg')) : files(f)), now: () => now });
    await expect(read(REF, 'a')).rejects.toThrow('weg');
    fail = false;
    expect(await read(REF, 'a')).not.toBeNull();
    now = OFFICIAL_LEARN_TTL_MS;
    await read(REF, 'a');
    expect(loaded.filter((f) => f === 'themen.json')).toHaveLength(2);
  });
});

describe('Öffentlicher Tisch', () => {
  it('spielt mit einem mitgelieferten Thema und bleibt gelistet', async () => {
    const { room, anna } = await publicRoom();
    anna.send(pick(encodeLearnRef(REF)));
    anna.send({ type: 'setSeat', index: 1, seat: { bot: 'easy' } });
    // Solange der Stoff lädt, beginnt keine Partie.
    anna.send({ type: 'start' });
    expect(anna.last('error')?.message).toContain('noch geladen');
    await settle();
    expect(anna.room()).toMatchObject({ officialLearn: ['lern'], noOwnTexts: 'public', lobby: { isPublic: true } });
    // An die Browser geht nur die Kurzform.
    expect(JSON.parse(anna.room().lobby.options.lern!)).toEqual({ n: catalog[0]!.topic, k: 'choice', c: expect.any(Number) });
    const stored = room.snapshot().lobby.options.lern!;
    expect(decodeLearnOption(stored)!.items.length).toBeGreaterThan(15);
    // Privat und wieder öffentlich geht.
    anna.send({ type: 'setPublic', isPublic: false });
    anna.send({ type: 'setPublic', isPublic: true });
    expect(anna.room().lobby.isPublic).toBe(true);
    anna.send({ type: 'setSeat', index: 1, seat: 'open' });
    expect(room.publicListing()).not.toBeNull();
    anna.send({ type: 'setSeat', index: 1, seat: { bot: 'easy' } });
    anna.send({ type: 'start' });
    expect(anna.room().phase).toBe('playing');
  });

  it('nimmt eigenen Stoff weiter nicht an, auch nicht den abgeschriebenen Text eines Pakets', async () => {
    const { room, anna, deps } = await publicRoom();
    const copied = (await deps.officialLearn!(REF, 'x'))!;
    for (const value of [OWN, copied]) {
      anna.send(pick(value));
      expect(anna.last('error')?.message).toContain('nur an privaten Tischen');
      expect(room.snapshot().lobby.options.lern).toBe('');
    }
    // Privat gesetzt, bleibt der Tisch damit privat – auch wenn vorher mitgelieferter Stoff stand.
    anna.send(pick(encodeLearnRef(REF)));
    await settle();
    anna.send({ type: 'setPublic', isPublic: false });
    anna.send(pick(OWN));
    expect(anna.room().officialLearn).toBeUndefined();
    anna.send({ type: 'setPublic', isPublic: true });
    expect(anna.room().lobby.isPublic).toBe(false);
  });

  it('eigener Stoff während des Ladens gewinnt; mitgelieferter hebt getippte Antworten nicht auf', async () => {
    const { room, anna } = await publicRoom();
    anna.send({ type: 'setPublic', isPublic: false });
    anna.send(pick(encodeLearnRef(REF)));
    anna.send(pick(OWN));
    await settle();
    expect(room.snapshot().lobby.options.lern).toBe(OWN);
    anna.send(pick(encodeLearnRef(REF)));
    await settle();
    anna.send({ type: 'setOption', id: 'antworten', value: 'tippen' });
    anna.send({ type: 'setPublic', isPublic: true });
    expect(anna.room().lobby.isPublic).toBe(false);
  });

  it('ein anderes Spiel verwirft Stoff und laufendes Laden', async () => {
    const { room, anna } = await publicRoom();
    anna.send(pick(encodeLearnRef(REF)));
    anna.send({ type: 'setGame', gameId: 'tic-tac-toe' });
    await settle();
    expect(room.snapshot().officialLearn).toBeUndefined();
    expect(room.snapshot().lobby.options.lern).toBeUndefined();
  });

  it('nur die Raumleitung wählt; ein Fehler beim Laden ändert nichts', async () => {
    const { room, anna } = await publicRoom(depsWith(async () => Promise.reject(new Error('weg'))));
    const ben = join(room, 'ben');
    ben.send(pick(encodeLearnRef(REF)));
    expect(ben.last('error')).toMatchObject({ code: 'notAllowed' });
    anna.send(pick(encodeLearnRef(REF)));
    await settle();
    expect(anna.last('error')?.message).toContain('nicht laden');
    expect(room.snapshot().lobby.options.lern).toBe('');
  });

  it('lehnt Themen und Lernarten ab, die nicht passen', async () => {
    const { room, anna } = await publicRoom();
    for (const ref of [{ ...REF, topic: 'thema:Mathe|6|gibt es nicht' }, { ...REF, kind: 'pair' as const }]) {
      anna.send(pick(encodeLearnRef(ref)));
      await settle();
      expect(anna.last('error')?.message).toContain('passt nicht');
      expect(room.snapshot().lobby.options.lern).toBe('');
    }
  });
});

describe('Unter Fremden und nach dem Aufwachen', () => {
  it('geht am Tisch der Stadt', async () => {
    const room = new Room('🦊🍎🚀🎈', depsWith(), true);
    room.makeTable();
    const anna = join(room, 'anna');
    anna.send({ type: 'setGame', gameId: 'lernspiel' });
    anna.send(pick(encodeLearnRef(REF)));
    await settle();
    expect(anna.room()).toMatchObject({ noOwnTexts: 'always', officialLearn: ['lern'] });
  });

  it('übersteht das Speichern; ohne Vermerk gilt der Stoff als eigener', async () => {
    const { room, anna, deps } = await publicRoom();
    anna.send(pick(encodeLearnRef(REF)));
    await settle();
    const snapshot = JSON.parse(JSON.stringify(room.snapshot())) as RoomSnapshot;
    expect(snapshot.officialLearn).toEqual(['lern']);
    expect(Room.restore(snapshot, deps).snapshot()).toMatchObject({ officialLearn: ['lern'], lobby: { isPublic: true, options: { lern: snapshot.lobby.options.lern } } });
    const { officialLearn: _none, ...old } = snapshot;
    expect(Room.restore(old, deps).snapshot().lobby.isPublic).toBe(false);
    // Unter Fremden bleibt mitgelieferter Stoff stehen, wenn etwas anderes weichen muss.
    const typed = { ...snapshot, table: true as const, lobby: { ...snapshot.lobby, options: { ...snapshot.lobby.options, antworten: 'tippen' } } };
    expect(Room.restore(typed, deps).snapshot().lobby.options).toMatchObject({ antworten: 'auswahl', lern: snapshot.lobby.options.lern });
  });
});
