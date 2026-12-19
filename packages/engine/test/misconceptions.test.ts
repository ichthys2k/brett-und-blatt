import { describe, expect, it } from 'vitest';
import {
  BUB_QUIZ_FIELDS,
  contentPackCollection,
  ERROR_RULES,
  errorRuleLabel,
  learnItemsOf,
  learnPackFromText,
  learnPackToText,
  MISCONCEPTION_IDS,
  MISCONCEPTIONS,
  misconceptionHint,
  misconceptionOf,
  readContentPack,
  trapOfAnswer,
  trapTagsOf,
  type ChoiceItem,
} from '../src';

/* Fehlvorstellungs-Katalog (#1859): Katalog, Feld „Fehlvorstellungen“ der Quizfrage und Auswertung wie bei Rechenfehlern. */

const HEAD = '#separator:tab\n#html:true\n#notetype:Brett & Blatt: Quizfrage\n#deck:Brett & Blatt::Test\n';
const quiz = (columns: string[], rows: string[][]): string => `${HEAD}#columns:guid\t${columns.join('\t')}\n#guid column:1\n${rows.map((r) => r.join('\t')).join('\n')}\n`;

describe('Katalog der Fehlvorstellungen', () => {
  it('hat mindestens 25 Einträge mit Kennung, Kurztext, Erklärung, Thema und Klasse 5–13', () => {
    expect(MISCONCEPTION_IDS.length).toBeGreaterThanOrEqual(25);
    for (const id of MISCONCEPTION_IDS) {
      const m = MISCONCEPTIONS[id]!;
      expect(id, id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(m.label.trim().length, `${id}: Kurztext`).toBeGreaterThan(10);
      expect(m.explanation.trim().length, `${id}: Erklärung`).toBeGreaterThan(40);
      expect(m.explanation, `${id}: Erklärung ist keine bloße Wiederholung des Kurztexts`).not.toBe(m.label);
      expect(m.topic.trim(), `${id}: Thema`).not.toBe('');
      expect(m.grade, `${id}: Klasse`).toBeGreaterThanOrEqual(5);
      expect(m.grade, `${id}: Klasse`).toBeLessThanOrEqual(13);
    }
  });

  it('enthält die geforderten Beispiele', () => {
    for (const id of ['strom-verbraucht', 'kaelte-stroemt', 'masse-gleich-gewicht', 'schwerer-faellt-schneller', 'ohne-kraft-stillstand', 'sehstrahlen', 'mond-eigenlicht', 'mondphasen-erdschatten', 'schall-im-vakuum', 'spannung-verbraucht', 'energie-geht-verloren', 'schatten-ist-etwas']) {
      expect(misconceptionOf(id), id).toBeDefined();
    }
    expect(misconceptionOf('gibt-es-nicht')).toBeUndefined();
    expect(misconceptionOf('constructor')).toBeUndefined();
  });

  it('jede Kennung ist zugleich Fehlerregel mit Namen (Fehlerauswertung des Lernen-Hubs)', () => {
    for (const id of MISCONCEPTION_IDS) {
      expect(ERROR_RULES[id], id).toBeDefined();
      expect(ERROR_RULES[id]!.topics).toContain('Physik');
      expect(errorRuleLabel(id)).toBe(MISCONCEPTIONS[id]!.label);
    }
  });

  it('der Hinweistext nennt Vorstellung und Erklärung; Rechenfehler haben keinen', () => {
    expect(misconceptionHint('strom-verbraucht')).toContain('Strom wird im Verbraucher verbraucht');
    expect(misconceptionHint('strom-verbraucht')).toContain(MISCONCEPTIONS['strom-verbraucht']!.explanation);
    expect(misconceptionHint('nenner-addiert')).toBe('');
    expect(misconceptionHint('-')).toBe('');
  });
});

describe('Schlagwörter „fehlvorstellung::<n>::<kennung>“ der Quizfrage', () => {
  it('der Notiztyp Quizfrage bleibt unverändert', () => {
    expect(BUB_QUIZ_FIELDS).toHaveLength(11);
    expect(BUB_QUIZ_FIELDS.at(-1)).toBe('Kategorie');
  });

  it('trapTagsOf liest Kennungen je Falschantwort, alles andere zählt als „-“', () => {
    expect(trapTagsOf(['fach::physik', 'fehlvorstellung::1::strom-verbraucht', 'fehlvorstellung::3::kaelte-stroemt'])).toEqual(['strom-verbraucht', '-', 'kaelte-stroemt']);
    expect(trapTagsOf(['Fehlvorstellung::2::Strom-Verbraucht'])).toEqual(['-', 'strom-verbraucht', '-']);
    expect(trapTagsOf([])).toEqual(['-', '-', '-']);
    expect(trapTagsOf(['fehlvorstellung::4::x', 'fehlvorstellung::1::kein gültiger Name', 'fehlvorstellung::x_y'])).toEqual(['-', '-', '-']);
  });

  const row = (guid: string, tags = ''): string[] => [guid, 'Frage?', 'Richtig', 'A', 'B', 'C', '', '', '', '', '', '', tags];
  const columns = [...BUB_QUIZ_FIELDS, 'Tags'] as string[];
  const file = (rows: string[][]): string => `${quiz(columns, rows).replace('#guid column:1\n', '#guid column:1\n#tags column:13\n')}`;

  it('Dateien ohne die Schlagwörter lesen sich wie bisher (keine Fehlerkennungen)', () => {
    const text = file([row('bub:test:1', 'fach::physik')]);
    const [item] = learnItemsOf(contentPackCollection(readContentPack(text, 'alt'))) as ChoiceItem[];
    expect(item!.wrong).toEqual(['A', 'B', 'C']);
    expect(item!.traps).toBeUndefined();
    expect(learnPackToText(learnPackFromText(text))).toBe(text);
  });

  it('die Kennungen werden den Falschantworten zugeordnet und zählen wie Rechenfehler', () => {
    const text = file([row('bub:test:2', 'fehlvorstellung::1::strom-verbraucht fehlvorstellung::3::spannung-verbraucht')]);
    const [item] = learnItemsOf(contentPackCollection(readContentPack(text, 'neu'))) as ChoiceItem[];
    expect(item!.wrong).toEqual(['A', 'B', 'C']);
    expect(item!.traps).toEqual(['strom-verbraucht', '-', 'spannung-verbraucht']);
    expect(trapOfAnswer(item!, 'A')).toBe('strom-verbraucht');
    expect(trapOfAnswer(item!, 'B')).toBeUndefined();
    expect(trapOfAnswer(item!, 'C')).toBe('spannung-verbraucht');
    expect(trapOfAnswer(item!, 'Richtig')).toBeUndefined();
    expect(learnPackToText(learnPackFromText(text))).toBe(text);
  });

  it('eine leere oder doppelte Falschantwort verschiebt die Kennungen nicht', () => {
    const text = file([['bub:test:3', 'Frage?', 'Richtig', '', 'B', 'B', '', '', '', '', '', '', 'fehlvorstellung::1::kaelte-stroemt fehlvorstellung::2::strom-verbraucht fehlvorstellung::3::spannung-verbraucht']]);
    const [item] = learnItemsOf(contentPackCollection(readContentPack(text, 'luecke'))) as ChoiceItem[];
    expect(item!.wrong).toEqual(['B']);
    expect(item!.traps).toEqual(['strom-verbraucht']);
  });

  it('die mitgelieferten Fragen verweisen nur auf Kennungen des Katalogs', async () => {
    const files = import.meta.glob<string>('../../../content/physik/fehlvorstellungen.txt', { eager: true, import: 'default' });
    const text = Object.values(files)[0]!;
    const items = learnItemsOf(contentPackCollection(readContentPack(text, 'fehlvorstellungen'))) as ChoiceItem[];
    expect(items.length).toBeGreaterThanOrEqual(8);
    const used = new Set<string>();
    for (const item of items) {
      expect(item.traps, item.id).toBeDefined();
      expect(item.traps!.length, item.id).toBe(item.wrong.length);
      for (const trap of item.traps!) if (trap !== '-') {
        expect(misconceptionOf(trap), `${item.id}: ${trap}`).toBeDefined();
        used.add(trap);
      }
    }
    expect(used.size).toBeGreaterThanOrEqual(8);
  });
});
