// Genauere eigene Quests (#1658): Die Schlüssel der Themen, Welten und Spiele müssen zu dem passen, was beim Spielen gemeldet wird.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { contentPackCollection, encodeLearnOption, readContentPack } from '../packages/engine/src';
import { CUSTOM_DEEDS, applyQuestEvent, customQuestDef, customTaskProblem, emptyQuestState, type CustomQuest } from '../packages/quests/src';
import { learnTopics } from '../packages/ui/src/packs/learnTopics';

const data = new Map<string, string>();
vi.stubGlobal('window', { localStorage: { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) }, addEventListener() {}, removeEventListener() {} });

const { answerEventsFor, karteikastenEvent } = await import('../apps/web/src/lib/questLearning');
const { packTopic, cleanTopicName } = await import('../apps/web/src/console/quests/customTopics');
const { NO_ANSWER_REPORT } = await import('../apps/web/src/console/quests/customGames');
const { publishedWorlds } = await import('../apps/web/src/lib/worlds');

const root = resolve(__dirname, '..');
const source = (pfad: string) => ({ key: `bub:${pfad}`, group: 'Offizielle Pakete', col: contentPackCollection(readContentPack(readFileSync(join(root, 'content', `${pfad}.txt`), 'utf8'), pfad)) });
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));

const quest = (extra: Partial<CustomQuest>): CustomQuest => ({ v: 1, id: 'abc-123', tpl: 'antworten', n: 2, title: 'Fragen', by: 'teacher', ...extra });

describe('Lernthema: derselbe Schlüssel wie beim Spielen', () => {
  const topics = learnTopics([source('mathe/sek6/02-brueche-addieren-subtrahieren/fragen')], {}, null, { counts: false });
  const topic = topics[0]!;
  // So nennt die Stoffauswahl die Partie (`LearnPicker`, `officialLearn`): `topic.topic`.
  const options = { lern: encodeLearnOption({ name: topic.topic, kind: 'choice', items: topic.parts[0]!.items as never }) };

  it('eine Partie mit dem Thema im gewählten Spiel zählt, eine andere nicht', () => {
    const def = customQuestDef(quest({ topic: { name: topic.topic }, games: ['treasure-ladder'] }));
    const count = (events: ReturnType<typeof answerEventsFor>) => events.reduce((s, e) => applyQuestEvent(s, [def], e).state, emptyQuestState()).progress[def.id]?.ziel?.n ?? 0;
    const rows = [{ sure: true }, { sure: true }];
    expect(count(answerEventsFor(rows, options, 1, 'treasure-ladder'))).toBe(2);
    expect(count(answerEventsFor(rows, options, 1, 'hangman'))).toBe(0);
    expect(count(answerEventsFor(rows, options, 1))).toBe(0);
    expect(count(answerEventsFor(rows, { lern: encodeLearnOption({ name: 'Anderes', kind: 'choice', items: topic.parts[0]!.items as never }) }, 1, 'treasure-ladder'))).toBe(0);
  });

  it('ein eigenes Paket zählt im Karteikasten unter seinem Namen und in Spielen unter seinen Themen', () => {
    const own = { ...source('mathe/sek6/02-brueche-addieren-subtrahieren/fragen'), key: 'apkg:1', group: 'Anki-Paket: Mein Bruchheft' };
    const pack = packTopic(own, {});
    expect(pack).toMatchObject({ name: 'Mein Bruchheft', own: true });
    const def = customQuestDef(quest({ topic: pack }));
    for (const event of [karteikastenEvent('Mein Bruchheft', 3, 1)!, answerEventsFor([{ sure: true }], options, 1, 'hangman')[0]!]) {
      expect(applyQuestEvent(emptyQuestState(), [def], event).state.progress[def.id]?.ziel?.n).toBe(1);
    }
  });

  it('jedes mitgelieferte Thema lässt sich wählen', () => {
    const packs = files(join(root, 'content')).filter((f) => f.endsWith('.txt')).map((f) => f.slice(join(root, 'content').length + 1, -4));
    const all = learnTopics(packs.flatMap((p) => { try { return [source(p)]; } catch { return []; } }), {}, null, { counts: false }).filter((x) => !x.calm);
    expect(all.length).toBeGreaterThan(50);
    const bad = all.filter((x) => customTaskProblem({ tpl: 'antworten', n: 1, topic: { name: cleanTopicName(x.topic) } }, 'teacher') !== null);
    expect(bad.map((x) => x.topic)).toEqual([]);
  }, 60_000);
});

describe('Welten: nur Ereignisse, die die Welt meldet', () => {
  // Wo jedes Ereignis entsteht; die Zeile dort muss es wörtlich melden.
  const REPORTS: Record<string, [file: string, needle: string]> = {
    'kloetzchenland/mined': ['packages/worlds/kloetzchenland/src/ui/WorldStage.tsx', "gameEventName('mined'"],
    'kloetzchenland/placed': ['packages/worlds/kloetzchenland/src/ui/WorldStage.tsx', "onGameEvent?.('placed')"],
    'kloetzchenland/crafted': ['packages/worlds/kloetzchenland/src/ui/WorldStage.tsx', "gameEventName('crafted'"],
    'gipfelhuepfer/star': ['packages/worlds/gipfelhuepfer/src/ui/WorldStage.tsx', "onGameEvent?.('star')"],
    'gipfelhuepfer/checkpoint': ['packages/worlds/gipfelhuepfer/src/ui/WorldStage.tsx', "onGameEvent?.('checkpoint')"],
    'gipfelhuepfer/goal': ['packages/worlds/gipfelhuepfer/src/ui/WorldStage.tsx', "onGameEvent?.('goal')"],
    'mutschelbach/auftrag': ['apps/web/src/lib/weltbauAnbindung.ts', "countWorldEvent('mutschelbach', 'auftrag')"],
    'mutschelbach/tisch': ['apps/web/src/console/welten/ConsoleWorld.tsx', "countWorldEvent(w, 'tisch')"],
    'brezelbach-3d/built': ['packages/worlds/brezelbach-3d/src/ui/WorldStage.tsx', "onGameEvent?.('built')"],
    'dorf/tisch': ['apps/web/src/lib/stadtTische.ts', "[worldId, 'dorf']"],
    'sammelfieber/delivered': ['packages/worlds/sammelfieber/src/ui/WorldStage.tsx', "onGameEvent?.('delivered')"],
    'farbenland/runde': ['packages/worlds/farbenland/src/ui/FarbenlandView.tsx', "onGameEvent?.('runde')"],
    'schneeball-arena/round': ['packages/worlds/schneeball-arena/src/ui/index.tsx', "gameEvent.current?.('round')"],
    'schneegestoeber/round': ['packages/worlds/schneegestoeber/src/ui/index.tsx', "gameEvent.current?.('round')"],
  };

  it('jede Tat hat eine Stelle, die sie meldet, in einer veröffentlichten Welt mit diesem Namen', () => {
    expect(Object.keys(REPORTS).sort()).toEqual(CUSTOM_DEEDS.map((d) => d.id).sort());
    for (const deed of CUSTOM_DEEDS) {
      const [file, needle] = REPORTS[deed.id]!;
      expect(readFileSync(join(root, file), 'utf8'), deed.id).toContain(needle);
      expect(publishedWorlds.find((w) => w.id === deed.worldId)?.name, deed.id).toBe(deed.world);
    }
  });
});

describe('Spiele für Fragen-Aufgaben', () => {
  it('ausgenommen sind genau die, die Lernstoff nehmen, aber nichts zurückmelden', () => {
    const games = join(root, 'packages/games');
    const silent = readdirSync(games).filter((id) => {
      const meta = readFileSync(join(games, id, 'src/meta.ts'), 'utf8');
      return /^\s*learn:/m.test(meta) && !files(join(games, id, 'src/ui')).some((f) => /\blearning\b/.test(readFileSync(f, 'utf8')));
    });
    expect(silent.sort()).toEqual([...NO_ANSWER_REPORT].sort());
  });
});
