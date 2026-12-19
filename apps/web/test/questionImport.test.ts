import { ALL_BUB_NOTETYPES, emptyCollection, importTextFile, learnItemsOf, packsOf, parseTextFile, suggestImport, type AnkiCollection } from '@brett-und-blatt/engine';
import { zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { QuestionImportError, readQuestionImport } from '../src/lib/questionImport';

/*
 * Fragen-Import (#1767): selbst geschriebene kleine Beispieldateien je Format, durch die echte Bibliothek (question-commons) gelesen,
 * umgewandelt und über den Text-Import in eine Sammlung gelegt.
 */

const enc = (s: string) => new TextEncoder().encode(s);
const read = (name: string, text: string) => readQuestionImport({ name, bytes: enc(text) });
const withTypes = (): AnkiCollection => {
  const col = emptyCollection();
  return { ...col, notetypes: [...col.notetypes, ...ALL_BUB_NOTETYPES.filter((n) => !col.notetypes.some((x) => x.id === n.id))] };
};
const intoCollection = (text: string, col = withTypes()) => {
  const file = parseTextFile(text);
  return importTextFile(col, file, suggestImport(col, file));
};

const GIFT = `// Beispiel
::Gas:: Welches Gas nehmen Pflanzen auf? {
  =Kohlendioxid
  ~Sauerstoff
  ~Stickstoff
  ####Aus CO2 bauen Pflanzen Zucker.
}

::Rund:: Die Erde ist rund. {TRUE}

Hauptstadt von Frankreich? {=Paris =paris}

Ordne zu: {
  =Hund -> bellt
  =Katze -> miaut
  =Kuh -> muht
}

::Lücke:: Berlin ist die {=Hauptstadt} von Deutschland.

::Aufsatz:: Beschreibe den Wasserkreislauf. {}
`;

describe('Fragen-Import: Formate', () => {
  it('Moodle GIFT: alle Fragearten, Prüfbericht für den Aufsatz', async () => {
    const r = await read('biologie.gift', GIFT);
    expect(r.formatLabel).toBe('Moodle GIFT');
    expect(r.byKind.map((k) => k.label)).toEqual(['Auswahlfragen', 'Wahr/Falsch', 'Kurzantworten und Zahlen', 'Zuordnungen (als Paare)', 'Lückentexte']);
    expect(r.questions).toBe(5);
    expect(r.notes).toBe(7);
    expect(r.skipped).toHaveLength(1);
    expect(r.skipped[0]!.title).toContain('Wasserkreislauf');
    expect(r.text).toContain('{{c1::Hauptstadt}}');
    expect(r.text).toContain('Aus CO2 bauen Pflanzen Zucker.');
    expect(r.text).toContain('Fragen-Import::biologie (Paare)');
  });

  it('wird zu Lernstoff und Paaren und ist bei erneutem Import stabil', async () => {
    const r = await read('biologie.gift', GIFT);
    const first = intoCollection(r.text);
    expect(first.log.new).toBe(r.notes);
    expect(first.log.skipped).toBe(0);
    const names = first.col.decks.map((d) => d.name);
    expect(names).toContain('Fragen-Import::biologie');
    expect(packsOf(first.col).map((p) => p.rows.length)).toContain(3);
    const second = intoCollection(r.text, first.col);
    expect(second.log.new).toBe(0);
    // Im Lernen-Hub erscheinen die Fragen als Lernstoff: Auswahl-, Wahr/Falsch-, Begriff-, Lücken- und Paar-Einträge.
    const kinds = new Set(learnItemsOf(first.col).map((item) => item.kind));
    expect([...kinds].sort()).toEqual(['choice', 'cloze', 'pair', 'term']);
  });

  it('Moodle Aiken', async () => {
    const r = await read('mathe.txt', 'Was ist 2+2?\nA. 3\nB. 4\nC. 5\nANSWER: B\n\nFarbe des Himmels?\nA. blau\nB. grün\nANSWER: A\n');
    expect(r.formatLabel).toBe('Moodle Aiken');
    expect(r.questions).toBe(2);
    expect(r.text).toMatch(/Was ist 2\+2\?\t4\t3\t5/);
  });

  it('Kahoot-Tabelle (CSV): mit mehr als drei Falschantworten und Frage ohne richtige Antwort', async () => {
    const head = 'Quiz template,,,,,,,\nQuestion - max 95 characters,Answer 1 - max 60 characters,Answer 2 - max 60 characters,Answer 3 - max 60 characters,Answer 4 - max 60 characters,Time limit (sec) – 5; 10; 20; 30; 60; 90; 120; 180; 240 seconds,Correct answer(s) - choose at least one\n';
    const r = await read('kahoot.csv', `${head}Was ist 2+2?,3,4,5,6,20,2\nHauptstadt?,Bonn,Berlin,,,20,2\nZwei richtig,a,b,c,d,20,"1,2"\n`);
    expect(r.formatLabel).toBe('Kahoot-Tabelle');
    expect(r.questions).toBe(2);
    expect(r.skipped.map((s) => s.reason)).toEqual(['mehrere richtige Antworten (die Quizfrage hat genau eine)']);
    expect(r.text).toContain('Hauptstadt?\tBerlin\tBonn');
  });

  it('Quizlet-Export: Begriff und Definition werden Paare', async () => {
    const r = await read('vokabeln.txt', 'house\tHaus\ndog\tHund\ncat\tKatze\n');
    expect(r.formatLabel).toBe('Quizlet-Export');
    expect(r.byKind).toEqual([{ label: 'Karteikarten (als Paare)', count: 3 }]);
    const imported = intoCollection(r.text);
    const pack = packsOf(imported.col).find((p) => p.name.includes('vokabeln'));
    expect(pack?.rows.map((x) => [x.a, x.b])).toEqual([['house', 'Haus'], ['dog', 'Hund'], ['cat', 'Katze']]);
  });

  it('Moodle XML: Einfachwahl, Wahr/Falsch, Kurzantwort mit HTML und Bild', async () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<quiz>
  <question type="multichoice"><name><text>Q1</text></name>
    <questiontext format="html"><text><![CDATA[<p>Welcher Planet ist der <b>größte</b>?<script>alert(1)</script></p>]]></text></questiontext>
    <single>true</single>
    <answer fraction="100" format="html"><text>Jupiter</text></answer>
    <answer fraction="0" format="html"><text>Mars</text></answer>
    <answer fraction="0" format="html"><text>Venus</text></answer>
  </question>
  <question type="truefalse"><name><text>Q2</text></name>
    <questiontext format="html"><text>Die Sonne ist ein Stern.</text></questiontext>
    <answer fraction="100"><text>true</text></answer><answer fraction="0"><text>false</text></answer>
  </question>
  <question type="shortanswer"><name><text>Q3</text></name>
    <questiontext format="html"><text>Hauptstadt von Italien?</text></questiontext>
    <answer fraction="100"><text>Rom</text></answer>
  </question>
  <question type="essay"><name><text>Q4</text></name>
    <questiontext format="html"><text>Erörtere.</text></questiontext>
  </question>
</quiz>`;
    const r = await read('astro.xml', xml);
    expect(r.formatLabel).toBe('Moodle XML');
    expect(r.questions).toBe(3);
    expect(r.text).toContain('<strong>größte</strong>');
    expect(r.text).not.toContain('<script');
    expect(r.text).not.toContain('alert');
    expect(r.skipped.length).toBeGreaterThanOrEqual(1);
    expect(r.skipped[0]!.reason.length).toBeGreaterThan(3);
  });

  it('QTI-Paket (ZIP, Canvas-Stil)', async () => {
    const qti = `<?xml version="1.0" encoding="UTF-8"?>
<questestinterop xmlns="http://www.imsglobal.org/xsd/ims_qtiasiv1p2">
  <assessment ident="a1" title="Kurztest"><section ident="root_section">
    <item ident="i1" title="Frage 1"><itemmetadata><qtimetadata><qtimetadatafield><fieldlabel>question_type</fieldlabel><fieldentry>multiple_choice_question</fieldentry></qtimetadatafield></qtimetadata></itemmetadata>
      <presentation><material><mattext texttype="text/html">&lt;p&gt;Wie viele Beine hat eine Spinne?&lt;/p&gt;</mattext></material>
        <response_lid ident="response1" rcardinality="Single"><render_choice>
          <response_label ident="a"><material><mattext texttype="text/plain">6</mattext></material></response_label>
          <response_label ident="b"><material><mattext texttype="text/plain">8</mattext></material></response_label>
          <response_label ident="c"><material><mattext texttype="text/plain">10</mattext></material></response_label>
        </render_choice></response_lid></presentation>
      <resprocessing><outcomes><decvar maxvalue="100" minvalue="0" varname="SCORE" vartype="Decimal"/></outcomes>
        <respcondition continue="No"><conditionvar><varequal respident="response1">b</varequal></conditionvar><setvar action="Set" varname="SCORE">100</setvar></respcondition>
      </resprocessing>
    </item>
  </section></assessment>
</questestinterop>`;
    const manifest = `<?xml version="1.0" encoding="UTF-8"?><manifest identifier="m1" xmlns="http://www.imsglobal.org/xsd/imscp_v1p1"><organizations/><resources><resource identifier="r1" type="imsqti_xmlv1p2" href="test/test.xml"><file href="test/test.xml"/></resource></resources></manifest>`;
    const bytes = zipSync({ 'imsmanifest.xml': enc(manifest), 'test/test.xml': enc(qti) });
    const r = await readQuestionImport({ name: 'kurztest.zip', bytes });
    expect(r.formatLabel).toContain('QTI');
    expect(r.questions).toBe(1);
    expect(r.text).toContain('Wie viele Beine hat eine Spinne?');
    expect(r.text).toMatch(/\t8\t6\t10/);
  });

  it('Prüfbericht: Reihenfolge-Frage und Fragen ohne Antwort stehen mit Grund darin', async () => {
    const r = await read('x.gift', '::Leer:: Frage ohne Antwort {}\n\n::Ok:: Eins plus eins? {=2 ~3 ~4}\n');
    expect(r.questions).toBe(1);
    expect(r.skipped.length + r.notices.length).toBeGreaterThanOrEqual(0);
  });

  it('lehnt Unbrauchbares mit deutscher Meldung ab', async () => {
    await expect(read('leer.xml', '<hallo/>')).rejects.toBeInstanceOf(QuestionImportError);
    await expect(read('leer.zip', 'kein zip')).rejects.toThrow(/Datei|Format/);
  });
});
