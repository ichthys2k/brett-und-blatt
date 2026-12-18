import { BUB_QUIZ_FIELDS, BUB_TERM_FIELDS } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { aiBlockOf, applyAiBlock, DEFAULT_AI_SETTINGS, maskKey, mergeAiBlocks, modelOf, parseAiSettings, sanitizeAiBlock, withProvider } from '../src/lib/ai/aiKeys';
import { AI_KIND_SPECS, AI_LEARN_KINDS, AI_MAX_CARDS, cardSummary, learnPrompt, learnSchema, parseLearnCards } from '../src/lib/ai/learnGen';
import { AI_PROVIDER_INFO, aiErrorText, googleRequest, googleText, openaiRequest, openaiText, validModel } from '../src/lib/ai/providers';

describe('KI-Lernkarten: Schema und Anweisung (#1053)', () => {
  it('jede Lernart hat ein strenges Schema mit allen Schlüsseln als Pflicht', () => {
    for (const kind of AI_LEARN_KINDS) {
      const schema = learnSchema(kind) as { additionalProperties: boolean; properties: { cards: { items: { required: string[]; additionalProperties: boolean; properties: Record<string, unknown> } } } };
      const items = schema.properties.cards.items;
      expect(schema.additionalProperties).toBe(false);
      expect(items.additionalProperties).toBe(false);
      expect(items.required.sort()).toEqual(Object.keys(items.properties).sort());
      // Jeder Schlüssel mit Feld gehört zum Notiztyp
      for (const k of AI_KIND_SPECS[kind].keys) if (k.field) expect(AI_KIND_SPECS[kind].fields).toContain(k.field);
    }
  });
  it('die Anweisung nennt Thema, Stufe und Anzahl, begrenzt die Anzahl', () => {
    const { system, user } = learnPrompt({ kind: 'choice', topic: 'Photosynthese', level: 'Klasse 7', count: 99 });
    expect(system).toMatch(/Erfinde nichts/);
    expect(user).toContain('„Photosynthese“');
    expect(user).toContain('Klasse 7');
    expect(user).toContain(`Erstelle ${AI_MAX_CARDS} Quizfragen`);
    expect(learnPrompt({ kind: 'pair', topic: 'x', level: '', count: 0 }).user).toMatch(/^Erstelle 1 Paare zum Thema „x“\./);
  });
});

describe('KI-Lernkarten: Antwort einlesen (#1053)', () => {
  it('Quizfragen landen in den richtigen Feldern, HTML wird entschärft', () => {
    const json = JSON.stringify({
      cards: [{ frage: 'Was braucht <b>Pflanze</b>?', richtig: 'Licht', falsch1: 'Salz', falsch2: 'Sand', falsch3: 'Öl', erklaerung: '', quelle: '', stufe: '2' }],
    });
    const { cards, skipped } = parseLearnCards('choice', json);
    expect(skipped).toBe(0);
    expect(cards).toHaveLength(1);
    const card = cards[0]!;
    expect(card).toHaveLength(BUB_QUIZ_FIELDS.length);
    expect(card[BUB_QUIZ_FIELDS.indexOf('Frage')]).toBe('Was braucht &lt;b&gt;Pflanze&lt;/b&gt;?');
    expect(card[BUB_QUIZ_FIELDS.indexOf('Falsch 3')]).toBe('Öl');
    expect(card[BUB_QUIZ_FIELDS.indexOf('Stufe')]).toBe('2');
    expect(card[BUB_QUIZ_FIELDS.indexOf('Bild')]).toBe('');
    expect(cardSummary('choice', card).detail).toBe('✓ Licht · ✗ Salz · ✗ Sand · ✗ Öl');
  });
  it('Listen werden mit <br> verbunden, Zahlen geprüft, Doppelte und Unvollständige verworfen', () => {
    const terms = parseLearnCards(
      'term',
      JSON.stringify({
        cards: [
          { begriff: 'Zelle', erklaerung: 'kleinste Einheit', tabuwoerter: ['Bio', 'klein'], hinweise: ['Baustein'], auch_richtig: '' },
          { begriff: 'zelle', erklaerung: 'doppelt', tabuwoerter: [], hinweise: [], auch_richtig: '' },
          { begriff: 'Kern', erklaerung: '', tabuwoerter: ['a'], hinweise: ['b'], auch_richtig: '' },
        ],
      }),
    );
    expect(terms.cards).toHaveLength(1);
    expect(terms.skipped).toBe(2);
    expect(terms.cards[0]![BUB_TERM_FIELDS.indexOf('Tabuwörter')]).toBe('Bio<br>klein');
    const events = parseLearnCards('event', JSON.stringify({ cards: [{ ereignis: 'A', jahr: '-44', reihe: '', erklaerung: '', quelle: '' }, { ereignis: 'B', jahr: 'um 1500', reihe: '', erklaerung: '', quelle: '' }] }));
    expect(events.cards.map((c) => c[1])).toEqual(['-44']);
    expect(events.skipped).toBe(1);
    const pairs = parseLearnCards('pair', JSON.stringify({ cards: [{ vorderseite: 'Hund', rueckseite: 'dog' }] }));
    expect(pairs.cards).toEqual([['Hund', 'dog']]);
  });
  it('kaputte Antworten werfen einen deutschen Fehler', () => {
    expect(() => parseLearnCards('choice', 'kein json')).toThrow(/lesbare/);
    expect(() => parseLearnCards('choice', '{"karten":[]}')).toThrow(/Format/);
  });
});

describe('KI-Anbieter (#1053)', () => {
  const call = { model: 'gemini-3.5-flash-lite', key: 'schluessel', system: 'S', user: 'U', schema: { type: 'object' } };
  it('Google: Modell in der Adresse, Schlüssel im Kopf, Schema im Antwortformat', () => {
    const req = googleRequest(call);
    expect(req.url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent');
    expect(req.headers['x-goog-api-key']).toBe('schluessel');
    const body = JSON.parse(req.body);
    expect(body.generationConfig).toEqual({ responseMimeType: 'application/json', responseJsonSchema: { type: 'object' } });
    expect(googleText({ candidates: [{ content: { parts: [{ text: 'gedacht', thought: true }, { text: '{"cards":[]}' }] } }] })).toBe('{"cards":[]}');
    expect(googleText({ candidates: [] })).toBeNull();
  });
  it('OpenAI: strikte JSON-Ausgabe, Ablehnung ergibt null', () => {
    const body = JSON.parse(openaiRequest({ ...call, model: 'gpt-5-nano' }).body);
    expect(body.response_format.json_schema.strict).toBe(true);
    expect(body.messages[0]).toEqual({ role: 'system', content: 'S' });
    expect(openaiText({ choices: [{ message: { content: '{"cards":[]}' } }] })).toBe('{"cards":[]}');
    expect(openaiText({ choices: [{ message: { content: null, refusal: 'nein' } }] })).toBeNull();
  });
  it('Fehlertexte, Modellnamen, Schlüsselmuster', () => {
    expect(aiErrorText(401)).toMatch(/Schlüssel/);
    expect(aiErrorText(429)).toMatch(/Guthaben/);
    expect(aiErrorText(undefined)).toMatch(/Verbindung/);
    expect(aiErrorText(undefined, 'openai')).toMatch(/Schlüssel/);
    expect(validModel('claude-haiku-5-5')).toBe(true);
    expect(validModel('../x')).toBe(false);
    expect(AI_PROVIDER_INFO.anthropic.keyPattern.test('sk-ant-api03-' + 'a'.repeat(40))).toBe(true);
    expect(AI_PROVIDER_INFO.openai.keyPattern.test('falsch')).toBe(false);
  });
});

describe('KI-Schlüssel auf dem Gerät (#1053)', () => {
  it('liest tolerant und kennt eigene Modelle', () => {
    expect(parseAiSettings(null).provider).toBe('anthropic');
    expect(parseAiSettings('kaputt').keys).toEqual({});
    const s = parseAiSettings(JSON.stringify({ provider: 'google', keys: { google: 'abc', fremd: 'x' }, models: { google: 'gemini-x', openai: 'böse/../' } }));
    expect(s).toEqual({ provider: 'google', keys: { google: 'abc' }, models: { google: 'gemini-x' }, at: {}, sync: true });
    expect(modelOf(s, 'google')).toBe('gemini-x');
    expect(modelOf(s, 'openai')).toBe('gpt-5-nano');
    expect(maskKey('sk-ant-api03-abcdefghijklmnop')).toBe('sk-ant-…mnop');
  });
});

describe('KI-Schlüssel im Spielerpass (#1053)', () => {
  const a = withProvider(DEFAULT_AI_SETTINGS, 'anthropic', { key: 'sk-ant-eins' }, 1000);
  it('nur Geändertes wandert mit, Löschen als leerer Eintrag', () => {
    expect(aiBlockOf(DEFAULT_AI_SETTINGS)).toEqual({});
    expect(aiBlockOf(a)).toEqual({ anthropic: { key: 'sk-ant-eins', model: '', at: 1000 } });
    const deleted = withProvider(a, 'anthropic', { key: '' }, 2000);
    expect(aiBlockOf(deleted)).toEqual({ anthropic: { key: '', model: '', at: 2000 } });
    expect(aiBlockOf({ ...a, sync: false })).toEqual({});
  });
  it('je Anbieter gewinnt die jüngere Änderung, auch das Löschen', () => {
    const remote = { anthropic: { key: '', model: '', at: 3000 }, openai: { key: 'sk-zwei', model: 'gpt-x', at: 500 } };
    const merged = mergeAiBlocks(remote, aiBlockOf(a));
    expect(merged.anthropic).toEqual({ key: '', model: '', at: 3000 });
    const applied = applyAiBlock(a, merged);
    expect(applied.keys).toEqual({ openai: 'sk-zwei' });
    expect(applied.models).toEqual({ openai: 'gpt-x' });
    expect(applied.provider).toBe('anthropic');
    // Ältere Einträge ändern nichts, ohne „mitnehmen“ wird nichts übernommen
    expect(applyAiBlock(a, { anthropic: { key: 'alt', model: '', at: 10 } }).keys.anthropic).toBe('sk-ant-eins');
    expect(applyAiBlock({ ...a, sync: false }, merged)).toEqual({ ...a, sync: false });
  });
  it('fremde Daten werden bereinigt', () => {
    expect(sanitizeAiBlock({ anthropic: { key: 5, at: 1 }, google: { key: 'k', model: '../x', at: 7 }, fremd: { key: 'x', at: 1 } })).toEqual({ google: { key: 'k', model: '', at: 7 } });
    expect(sanitizeAiBlock(null)).toEqual({});
  });
});

import { fitSize, jpegHasMetadata, reencodeTypeOf } from '../src/lib/ai/aiImage';

describe('Foto als Vorlage (#1054)', () => {
  it('verkleinert auf höchstens 1600 Pixel, vergrößert nie', () => {
    expect(fitSize(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(fitSize(3000, 4000)).toEqual({ width: 1200, height: 1600 });
    expect(fitSize(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fitSize(0, 10)).toEqual({ width: 0, height: 0 });
  });
  it('erkennt EXIF, XMP, IPTC und Kommentare vor den Bilddaten', () => {
    const seg = (marker: number, payload: number[]) => [0xff, marker, 0, payload.length + 2, ...payload];
    const jpeg = (...segments: number[][]) => new Uint8Array([0xff, 0xd8, ...segments.flat(), 0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9]);
    const exif = [0x45, 0x78, 0x69, 0x66, 0, 0]; // „Exif\0\0“
    expect(jpegHasMetadata(jpeg(seg(0xe0, [1, 2, 3])))).toBe(false); // nur JFIF
    expect(jpegHasMetadata(jpeg(seg(0xe0, [1]), seg(0xe1, exif)))).toBe(true);
    expect(jpegHasMetadata(jpeg(seg(0xed, [1])))).toBe(true);
    expect(jpegHasMetadata(jpeg(seg(0xfe, [65])))).toBe(true);
    expect(jpegHasMetadata(new Uint8Array([1, 2, 3]))).toBe(false);
  });
  it('die Anweisung bezieht sich aufs Bild, das Thema ist dann freiwillig', () => {
    expect(learnPrompt({ kind: 'choice', topic: '', level: '', count: 10, image: true }).user).toMatch(/^Erstelle 10 Quizfragen zum Inhalt des beigefügten Bildes\.\nDas Bild zeigt/);
    expect(learnPrompt({ kind: 'term', topic: 'Zelle', level: '', count: 10, image: true }).user).toContain('(Thema: „Zelle“)');
  });
  it('alle Anbieter bekommen das Bild vor dem Text', () => {
    const call = { model: 'm1', key: 'k', system: 'S', user: 'U', schema: {}, image: { mediaType: 'image/jpeg' as const, data: 'QUJD' } };
    expect(JSON.parse(googleRequest(call).body).contents[0].parts).toEqual([{ inlineData: { mimeType: 'image/jpeg', data: 'QUJD' } }, { text: 'U' }]);
    expect(JSON.parse(openaiRequest(call).body).messages[1].content).toEqual([
      { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,QUJD' } },
      { type: 'text', text: 'U' },
    ]);
    expect(JSON.parse(googleRequest({ ...call, image: undefined }).body).contents[0].parts).toEqual([{ text: 'U' }]);
  });
});

describe('Fotos in Notizen (WEB-S-4)', () => {
  it('kodiert Standbilder neu, lässt GIF und Ton unberührt', () => {
    expect(reencodeTypeOf('Tafel.JPG')).toBe('image/jpeg');
    expect(reencodeTypeOf('a.png')).toBe('image/png');
    expect(reencodeTypeOf('a.webp')).toBe('image/webp');
    expect(reencodeTypeOf('a.gif')).toBeNull();
    expect(reencodeTypeOf('a.mp3')).toBeNull();
  });
});
