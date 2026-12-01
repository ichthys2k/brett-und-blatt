import { describe, expect, test } from 'vitest';
import { createNarrator, figureOfBot, FIGURE_LINES, HOST_LINES, readingTimeMs } from '../src/stammtisch';

/** Märchenstammtisch (#1069, F1): Erzähler aus öffentlichen Ereignissen. */
const always = () => 0;
const never = () => 0.99;

describe('Märchenstammtisch – Erzähler', () => {
  const figures = ['wolf', null, 'rotkaeppchen', 'muenchhausen'];
  const names = ['Der Wolf', 'Anna', 'Rotkäppchen', 'Baron Münchhausen'];

  test('Bot-Kennungen werden zu Figuren', () => {
    expect(figureOfBot('mst-wolf')).toBe('wolf');
    expect(figureOfBot('pokerface')).toBeNull();
    expect(figureOfBot(undefined)).toBeNull();
  });

  test('Begrüßung beim ersten Geben: Gastgeber und eine Figur, danach nicht mehr', () => {
    const n = createNarrator({ figures, names, chattiness: 'sometimes', random: always });
    const first = n.handle([{ type: 'deal', handNumber: 1 }]);
    expect(first.map((u) => u.speaker)).toEqual(['host', 0]);
    expect(first.every((u) => u.kind === 'begruessung')).toBe(true);
    expect(n.handle([{ type: 'deal', handNumber: 2 }])).toEqual([]);
  });

  test('gewöhnliche Züge nur mit Glück, All-in immer', () => {
    const n = createNarrator({ figures, names, chattiness: 'sometimes', random: never });
    expect(n.handle([{ type: 'call', seat: 0, amount: 10 }])).toEqual([]);
    const allIn = n.handle([{ type: 'allIn', seat: 2, to: 500 }]);
    expect(allIn).toHaveLength(1);
    expect(allIn[0]).toMatchObject({ speaker: 2, figure: 'rotkaeppchen', kind: 'allIn' });
  });

  test('Menschen sprechen nie, und „still“ schweigt ganz', () => {
    const n = createNarrator({ figures, names, chattiness: 'chatty', random: always });
    expect(n.handle([{ type: 'raise', seat: 1, to: 40 }])).toEqual([]);
    const quiet = createNarrator({ figures, names, chattiness: 'quiet', random: always });
    expect(quiet.handle([{ type: 'deal', handNumber: 1 }, { type: 'allIn', seat: 0, to: 9 }])).toEqual([]);
  });

  test('Ausscheiden: Figur verabschiedet sich, Gastgeber nennt den Namen', () => {
    const n = createNarrator({ figures, names, chattiness: 'sometimes', random: always });
    const lines = n.handle([{ type: 'eliminated', seats: [3] }]);
    expect(lines.map((u) => u.kind)).toEqual(['ausgeschieden', 'ausgeschieden']);
    expect(lines[1]!.text).toContain('Baron Münchhausen');
  });

  test('Showdown: Sieger jubelt, sonst ärgert sich eine Figur, die gesetzt hat', () => {
    const n = createNarrator({ figures, names, chattiness: 'sometimes', random: never });
    n.handle([{ type: 'deal', handNumber: 1 }]);
    n.handle([{ type: 'bet', seat: 3, amount: 20 }]);
    const lost = n.handle([{ type: 'handEnd', winners: [1], showdown: true }]);
    expect(lost).toMatchObject([{ speaker: 3, kind: 'verliert' }]);
    const won = n.handle([{ type: 'handEnd', winners: [0], showdown: true }]);
    expect(won).toMatchObject([{ speaker: 0, kind: 'gewinnt' }]);
  });

  test('keine Wiederholung, solange es frische Zeilen gibt', () => {
    let i = 0;
    const n = createNarrator({ figures: ['wolf'], names: ['Wolf'], chattiness: 'chatty', random: () => (i++ % 2 ? 0 : 0.1) });
    const pool = FIGURE_LINES.wolf!.erhoehen!;
    const said = Array.from({ length: pool.length }, () => n.handle([{ type: 'raise', seat: 0, to: 9 }])[0]!.text);
    expect(new Set(said).size).toBe(pool.length);
  });

  test('Gastgeber ehrt den Sieger; Lesezeit hat Grenzen', () => {
    const n = createNarrator({ figures, names, chattiness: 'sometimes', random: always });
    expect(n.finish(1)[0]!.text).toContain('Anna');
    expect(readingTimeMs('Hm.')).toBe(2500);
    expect(readingTimeMs('x'.repeat(500))).toBe(7000);
  });

  test('jede Figur hat zu jedem Zug-Anlass Zeilen, der Gastgeber zu seinen', () => {
    for (const [figure, lines] of Object.entries(FIGURE_LINES)) {
      for (const kind of ['begruessung', 'passen', 'schieben', 'mitgehen', 'erhoehen', 'allIn', 'gewinnt', 'verliert', 'ausgeschieden'] as const) {
        expect(lines[kind]?.length ?? 0, `${figure}/${kind}`).toBeGreaterThan(0);
      }
    }
    for (const kind of ['begruessung', 'blinds', 'ausgeschieden', 'sieg'] as const) expect(HOST_LINES[kind]?.length).toBeGreaterThan(0);
  });
});

describe('Märchenstammtisch – Stimmen', () => {
  test('jede Figur und der Gastgeber haben eine Stimme', async () => {
    const { FIGURE_VOICES, FIGURES } = await import('../src/stammtisch');
    for (const figure of Object.keys(FIGURES)) expect(FIGURE_VOICES[figure]?.voiceId, figure).toBeTruthy();
  });

  test('Aufnahme-Pfade sind fest; Regieanweisungen und Platzhalter haben keine Aufnahme', async () => {
    const { lineAudioFile, spokenText, voiceLines } = await import('../src/stammtisch');
    expect(lineAudioFile('wolf', 'Haps!')).toBe(lineAudioFile('wolf', 'Haps!'));
    expect(lineAudioFile('wolf', 'Haps!')).toMatch(/^stammtisch\/wolf-[0-9a-f]{8}\.mp3$/);
    expect(lineAudioFile('seehas', '*wackelt mit dr Nas*')).toBeNull();
    expect(lineAudioFile('ruebezahl', '{name} gewinnt.')).toBeNull();
    expect(spokenText('Alles. *Ohra nauf*')).toBe('Alles.');
    const lines = voiceLines();
    expect(new Set(lines.map((l) => l.file)).size).toBe(lines.length);
  });
});

describe('Märchenstammtisch – Gespräche (F2)', () => {
  test('Gespräche sind stimmig: bekannte Figuren, Sprecher am Tisch, Fäden lückenlos ab 1', async () => {
    const { CONVERSATIONS, FIGURES, THREADS } = await import('../src/stammtisch');
    expect(new Set(CONVERSATIONS.map((c) => c.id)).size).toBe(CONVERSATIONS.length);
    for (const c of CONVERSATIONS) {
      for (const f of c.figures) expect(FIGURES[f], `${c.id}: ${f}`).toBeDefined();
      for (const line of c.lines) {
        expect(line.who === 'host' || c.figures.includes(line.who), `${c.id}: ${line.who}`).toBe(true);
        expect(line.text.includes('{'), c.id).toBe(false);
      }
      expect(c.lines.length).toBeGreaterThanOrEqual(3);
    }
    for (const thread of Object.keys(THREADS)) {
      const steps = CONVERSATIONS.filter((c) => c.thread === thread).map((c) => c.step).sort();
      expect(steps, thread).toEqual(steps.map((_, i) => i + 1));
    }
  });

  test('erst der nächste Schritt eines Fadens, dann einzelne Gespräche; nichts doppelt am Abend', async () => {
    const { pickConversation } = await import('../src/stammtisch');
    const first = () => 0;
    expect(pickConversation(['rotkaeppchen', 'wolf'], {}, new Set(), first)?.id).toBe('grossmutter-1');
    expect(pickConversation(['rotkaeppchen', 'wolf'], { grossmutter: 2 }, new Set(), first)?.id).toBe('grossmutter-3');
    expect(pickConversation(['wolf', 'schulz'], {}, new Set(), first)?.id).toBe('wolf-schulz');
    expect(pickConversation(['wolf', 'schulz'], {}, new Set(['wolf-schulz']), first)).toBeNull();
    expect(pickConversation(['rotkaeppchen', 'wolf'], { grossmutter: 4 }, new Set(), first)).toBeNull();
    expect(pickConversation(['seehas'], {}, new Set(), first)).toBeNull();
  });

  test('Gesprächszeilen brauchen Aufnahmen', async () => {
    const { CONVERSATIONS, voiceLines, lineAudioFile, speakerFigure } = await import('../src/stammtisch');
    const files = new Set(voiceLines().map((l) => l.file));
    for (const c of CONVERSATIONS) for (const line of c.lines) {
      const file = lineAudioFile(speakerFigure(line.who), line.text);
      if (file) expect(files.has(file), file).toBe(true);
    }
  });
});

/** F3: Marotten, Lieblingsstücke, Kakao. */
describe('Märchenstammtisch – Marotten und Lieblingsstücke', () => {
  test('jede Figur außer dem Gastgeber hat Marotten und ein Lieblingsstück', async () => {
    const { FIGURES, FIGURE_TELLS, TREASURES } = await import('../src/stammtisch');
    for (const figure of Object.keys(FIGURES).filter((f) => f !== 'ruebezahl')) {
      const tells = FIGURE_TELLS[figure];
      expect(tells, figure).toBeDefined();
      expect(tells!.strong.length * tells!.weak.length, figure).toBeGreaterThan(0);
      for (const g of [...tells!.strong, ...tells!.weak]) expect(g, figure).toMatch(/^\*[^*]+\*$/);
      expect(TREASURES.filter((t) => t.figure === figure), figure).toHaveLength(1);
    }
    expect(new Set(TREASURES.map((t) => t.id)).size).toBe(TREASURES.length);
  });

  test('Marotte folgt der Stärke, außer beim Täuschen; in der Mitte keine', async () => {
    const { FIGURE_TELLS, pickTell } = await import('../src/stammtisch');
    const honest = () => 0;
    const liar = () => 0.9;
    expect(FIGURE_TELLS.wolf!.strong).toContain(pickTell('wolf', 0.9, honest));
    expect(FIGURE_TELLS.wolf!.weak).toContain(pickTell('wolf', 0.1, honest));
    expect(FIGURE_TELLS.wolf!.weak).toContain(pickTell('wolf', 0.9, liar));
    expect(pickTell('wolf', 0.5, honest)).toBeNull();
    expect(pickTell('ruebezahl', 0.9, honest)).toBeNull();
    // Etwa 75 % ehrlich.
    let seed = 1;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    let truthful = 0;
    for (let i = 0; i < 2000; i++) if (FIGURE_TELLS.kater!.strong.includes(pickTell('kater', 0.95, rnd)!)) truthful++;
    expect(truthful / 2000).toBeGreaterThan(0.7);
    expect(truthful / 2000).toBeLessThan(0.8);
  });

  test('Gesten werden aus dem Text gelöst', async () => {
    const { chatParts } = await import('../src/stammtisch');
    expect(chatParts('*schnuppert* So, so.')).toEqual([
      { text: 'schnuppert', gesture: true },
      { text: ' So, so.', gesture: false },
    ]);
    expect(chatParts('Ohne Geste')).toEqual([{ text: 'Ohne Geste', gesture: false }]);
  });

  test('Kakao macht den Erzähler gesprächiger', () => {
    let boosted = false;
    const sometimes = () => 0.4;
    const narrator = createNarrator({ figures: ['wolf'], names: ['Der Wolf'], chattiness: 'sometimes', random: sometimes, boosted: () => boosted });
    narrator.handle([{ type: 'deal' }]);
    expect(narrator.handle([{ type: 'call', seat: 0 }])).toHaveLength(0);
    boosted = true;
    expect(narrator.handle([{ type: 'call', seat: 0 }])).toHaveLength(1);
  });
});

/** F4: Mäxle. */
describe('Märchenstammtisch – Mäxle', () => {
  test('jede Figur hat Mäxle-Zeilen für alle Anlässe', async () => {
    const { FIGURES, MAEXLE_LINES, MAEXLE_HOST_LINES } = await import('../src/stammtisch');
    for (const figure of Object.keys(FIGURES).filter((f) => f !== 'ruebezahl')) {
      for (const kind of ['begruessung', 'ansage', 'maexle', 'glauben', 'zweifeln', 'erwischt', 'ehrlich', 'ausgeschieden'] as const) {
        expect(MAEXLE_LINES[figure]?.[kind]?.length, `${figure} ${kind}`).toBeGreaterThan(0);
      }
    }
    for (const kind of ['begruessung', 'ausgeschieden', 'pause', 'sieg'] as const) expect(MAEXLE_HOST_LINES[kind]?.length, kind).toBeGreaterThan(0);
  });

  test('der Erzähler kennt die Mäxle-Ereignisse', () => {
    const narrator = createNarrator({ figures: ['wolf', null, 'rotkaeppchen'], names: ['Der Wolf', 'Ada', 'Rotkäppchen'], chattiness: 'chatty', random: always, game: 'maexle' });
    narrator.handle([{ type: 'deal' }]);
    expect(narrator.handle([{ type: 'announced', seat: 0, value: 21, blind: false }])[0]?.kind).toBe('maexle');
    expect(narrator.handle([{ type: 'doubted', seat: 2 }])[0]?.kind).toBe('zweifeln');
    const caught = narrator.handle([{ type: 'revealed', dice: [3, 1], announcement: { seat: 0, value: 21, blind: false }, challenger: 2, truthful: false, loser: 0, amount: 1, believedMaexle: false }]);
    expect(caught[0]).toMatchObject({ speaker: 0, kind: 'erwischt' });
    expect(narrator.handle([{ type: 'believed', seat: 2 }])[0]?.kind).toBe('glauben');
  });

  test('wer beim Aufdecken gewinnt, wirft den Verlierer hinaus', async () => {
    const { eliminations } = await import('../src/stammtisch');
    const reveal = { type: 'revealed', dice: [3, 1], announcement: { seat: 0, value: 21, blind: false }, challenger: 1, truthful: false, loser: 0, amount: 1, believedMaexle: false };
    expect(eliminations('maexle', [reveal, { type: 'out', seat: 0 }])).toMatchObject({ out: [0], by: [1] });
    const truthful = { ...reveal, truthful: true, loser: 1 };
    expect(eliminations('maexle', [truthful, { type: 'out', seat: 1 }])).toMatchObject({ out: [1], by: [0] });
    expect(eliminations('poker', [{ type: 'handEnd', winners: [2] }, { type: 'eliminated', seats: [1] }])).toMatchObject({ out: [1], by: [2] });
  });
});

/** F4b: Skat. */
describe('Märchenstammtisch – Skat', () => {
  test('jede Figur hat Skat-Zeilen für alle Anlässe', async () => {
    const { FIGURES, SKAT_LINES, SKAT_HOST_LINES } = await import('../src/stammtisch');
    for (const figure of Object.keys(FIGURES).filter((f) => f !== 'ruebezahl')) {
      for (const kind of ['begruessung', 'reizen', 'halten', 'weg', 'skat', 'hand', 'spiel', 'stich', 'gewonnen', 'verloren'] as const) {
        expect(SKAT_LINES[figure]?.[kind]?.length, `${figure} ${kind}`).toBeGreaterThan(0);
      }
    }
    for (const kind of ['begruessung', 'pause', 'sieg'] as const) expect(SKAT_HOST_LINES[kind]?.length, kind).toBeGreaterThan(0);
  });

  test('der Erzähler kennt die Skat-Ereignisse', () => {
    const narrator = createNarrator({ figures: ['faust', null, 'mephisto'], names: ['Doktor Faust', 'Ada', 'Mephisto'], chattiness: 'chatty', random: always, game: 'skat' });
    narrator.handle([{ type: 'deal' }]);
    expect(narrator.handle([{ type: 'announced', seat: 0, call: 'bid' }])[0]?.kind).toBe('reizen');
    expect(narrator.handle([{ type: 'announced', seat: 2, call: 'hold' }])[0]?.kind).toBe('halten');
    expect(narrator.handle([{ type: 'announced', seat: 0, call: 'pass' }])[0]?.kind).toBe('weg');
    expect(narrator.handle([{ type: 'announced', seat: 2, call: 'declare' }])[0]?.kind).toBe('spiel');
    expect(narrator.handle([{ type: 'trickTaken', winner: 2 }])[0]?.kind).toBe('stich');
    expect(narrator.handle([{ type: 'dealEnd', declarer: 2, won: false }])[0]).toMatchObject({ speaker: 2, kind: 'verloren' });
    expect(narrator.handle([{ type: 'announced', seat: 1, call: 'bid' }])).toHaveLength(0);
  });
});

describe('Märchenstammtisch – Gespräche je Spiel', () => {
  test('Gespräche über den Pot laufen nur beim Poker', async () => {
    const { pickConversation } = await import('../src/stammtisch');
    const first = () => 0;
    expect(pickConversation(['faust', 'mephisto'], { vertrag: 1 }, new Set(), first, 'poker')?.id).toBe('vertrag-2');
    expect(pickConversation(['faust', 'mephisto'], { vertrag: 1 }, new Set(), first, 'maexle')?.id).not.toBe('vertrag-2');
    expect(pickConversation(['frauholle', 'rotkaeppchen'], {}, new Set(), first, 'maexle')).toBeNull();
    expect(pickConversation(['frauholle', 'rotkaeppchen'], {}, new Set(), first, 'skat')?.id).toBe('frauholle-rotkaeppchen');
  });
});

/** F6: Geheimnis des Gastgebers und Räume. */
describe('Märchenstammtisch – Geheimnis und Räume', () => {
  test('Siege öffnen Räume und lüften am Ende den Namen', async () => {
    const { ROOMS, SECRET_STEPS, hostName, secretStepAt, secretStepsReached, unlockedRooms, winsToNextStep } = await import('../src/stammtisch');
    expect(unlockedRooms(0)).toEqual(['keller']);
    expect(hostName(0)).toBe('Der Gastgeber');
    expect(winsToNextStep(0)).toBe(1);
    expect(secretStepAt(1)?.room).toBe('maerchenwald');
    expect(secretStepAt(2)).toBeNull();
    expect(unlockedRooms(6)).toEqual(['keller', 'maerchenwald', 'hexenkueche', 'kyffhaeuser']);
    expect(secretStepsReached(10)).toBe(4);
    expect(hostName(14)).toBe('Der Gastgeber');
    expect(hostName(15)).toBe('Rübezahl');
    expect(winsToNextStep(15)).toBeNull();
    // Jeder Raum außer dem Keller hat genau einen Schritt.
    expect(ROOMS.filter((r) => r.id !== 'keller').map((r) => SECRET_STEPS.filter((s) => s.room === r.id).length)).toEqual([1, 1, 1, 1]);
  });
});
