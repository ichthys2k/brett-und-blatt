/*
 * „Das Fest“ (#2452): Zahlen nachgerechnet, ohne Voraussetzung spielbar, jede Vorbereitung in der Stadt frei und in der
 * Logik durchspielbar. Die Vertragsprüfungen der Kapitel laufen in quest-geschichten.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { FEST_CHAPTER, chapterDone, completeStep, deedDone, doStoryDeed, emptyStoryFacts, openSteps, solveStoryTask, type StoryFacts } from '../packages/quests/src';
import { AUFTRAG_REICHWEITE, LEERE_LAGE, auftragsBau, auftragsTeile, auftragsTun, fuhre, type AuftragsAktion, type Lage } from '../packages/worlds/mutschelbach/src/auftraege';
import { AUFTRAEGE, FEST_AUFTRAEGE, auftragMitId } from '../packages/worlds/mutschelbach/src/auftragsDaten';
import { GREIF_STATIONEN } from '../packages/worlds/mutschelbach/src/greifen';
import { ORTE } from '../packages/worlds/mutschelbach/src/orte';
import { markt } from '../packages/worlds/mutschelbach/src/markt';
import { passt, satzText } from '../packages/worlds/mutschelbach/src/handgriffe2';
import { holeSpielWelt } from '../packages/worlds/mutschelbach/src/welt';
import { FEST_ORTE, FEST_PLAN, festBild, festStand } from '../apps/web/src/lib/festWelt';

const solveAll = (s: StoryFacts, step: string): StoryFacts => FEST_CHAPTER.steps.find((x) => x.id === step)!.tasks!.reduce((acc, t) => solveStoryTask(FEST_CHAPTER, acc, step, t.id, t.answer, 5).state, s);
const taten = FEST_CHAPTER.steps.filter((s) => s.deed);

describe('Das Fest', () => {
  const welt = holeSpielWelt();

  it('hat keine Voraussetzung: Der erste Schritt ist von Anfang an offen', () => {
    expect(openSteps(FEST_CHAPTER, emptyStoryFacts(), 1).map((s) => s.id)).toEqual(['auftrag']);
    expect(Object.keys(FEST_PLAN.station).sort()).toEqual(FEST_CHAPTER.steps.map((s) => s.id).sort());
  });

  it('die vier Vorbereitungen sind zugleich offen und passen zu ihren Orten', () => {
    const s = completeStep(FEST_CHAPTER, emptyStoryFacts(), 'auftrag', 1);
    expect(openSteps(FEST_CHAPTER, s, 1).map((x) => x.id)).toEqual(['buehne', 'saecke', 'spruch', 'froschpfad']);
    expect(FEST_AUFTRAEGE.map((a) => a.id)).toEqual(FEST_ORTE.map(([, id]) => id));
    for (const [stelle, id] of FEST_ORTE) {
      const step = taten.find((x) => FEST_PLAN.station[x.id] === stelle)!;
      expect([...step.deed!.parts].sort(), id).toEqual([...auftragsTeile(auftragMitId(id)!)].sort());
      expect(festStand(s, stelle, 1).tat, id).toEqual([]);
    }
  });

  it('die Zahlen der Wiederholung und des Finales stimmen', () => {
    const loesung = (step: string) => FEST_CHAPTER.steps.find((s) => s.id === step)!.tasks!.map((t) => t.answer);
    expect(1 - 5 / 8).toBe(3 / 8);
    expect([4, 8, 12, 16, 20].find((n) => n % 10 === 0)).toBe(20);
    expect(loesung('frage-muehle')).toEqual(['3/8', '20']);
    expect(Math.max(0.65, 0.7, 0.605)).toBe(0.7);
    expect((320 - 320 / 4) / 100).toBe(2.4);
    expect(loesung('frage-markt')).toEqual(['0,7', '2,40']);
    expect((8 * 3) / 4).toBe(6);
    expect(3 * 5 + 30).toBe(45);
    expect(loesung('feier')).toEqual(['6', '45']);
  });

  it('die Rechnungen auf den Säckchen und die Stämme der Bühne stimmen', () => {
    const werfen = auftragMitId('fest')!.mechanik;
    if (werfen.art !== 'werfen') throw new Error('falsche Art');
    const rechne = (r: string): number => {
      const [a, op, b] = r.split(' ');
      const [x, y] = [a!, b!].map((n) => Number(n.replace(',', '.')));
      return op === '+' ? x! + y! : op === '−' ? x! - y! : op === '·' ? x! * y! : x! / y!;
    };
    for (const r of werfen.runden) expect(r.koerbe[r.richtig], r.rechnung).toBeCloseTo(rechne(r.rechnung), 9);
    const laden = auftragMitId('fest-biber')!.mechanik;
    if (laden.art !== 'laden') throw new Error('falsche Art');
    for (const d of laden.dinge) {
      const [z, n] = d.schild!.replace(' m', '').split('/').map(Number);
      expect((z! / n!) * 8, d.name).toBe(d.wert);
    }
    expect(laden.fuhren.map((f) => f.wert / 8)).toEqual([1.125, 1.625]);
  });

  it('die Glockensätze lassen sich läuten', () => {
    const m = auftragMitId('fest-eule')!.mechanik;
    if (m.art !== 'satz') throw new Error('falsche Art');
    const saetze = m.runden.map((r) => {
      const folge = [...r.anfang, ...[0, 1, 2, 3].filter((i) => !r.anfang.includes(i))];
      const gelaeutet: string[] = [];
      for (const i of folge) {
        expect(passt(r, gelaeutet, i), r.teil).toBe(true);
        gelaeutet.push(`glocke${i}`);
      }
      return satzText(r, gelaeutet);
    });
    expect(saetze).toEqual(['Heute Abend tanzen die Gäste auf dem Platz.', 'Läutet zum Fest die Glocke laut?', 'Die Laternen trägt zum Brunnen Emmi.']);
  });

  it('alle Stellen stehen am Wunschplatz, frei und abseits der anderen Orte', () => {
    const fremd = [...AUFTRAEGE.flatMap((a) => Object.values(auftragsBau(welt, a)!.stationen)), ...Object.values(markt(welt)!.stationen)];
    const eigene: { wo: string; x: number; z: number }[] = [];
    for (const daten of FEST_AUFTRAEGE) {
      const bau = auftragsBau(welt, daten);
      expect(bau, daten.id).not.toBeNull();
      expect([bau!.stationen.geber!.x, bau!.stationen.geber!.z], daten.id).toEqual([...daten.geber.platz]);
      for (const [id, s] of Object.entries(bau!.stationen)) {
        const wo = `${daten.id}/${id}`;
        expect(welt.kollision.blockedAt(s.x, s.z, 0.45, s.y), wo).toBe(false);
        for (const a of [...eigene, ...fremd.map((f) => ({ ...f, wo: 'anderer Ort' }))]) expect(Math.hypot(a.x - s.x, a.z - s.z), `${wo} und ${a.wo}`).toBeGreaterThan(AUFTRAG_REICHWEITE);
        eigene.push({ wo, x: s.x, z: s.z });
      }
    }
  });

  it('die Stellen halten Abstand zum Greifenhorst der Stadt und zu den Portalen', () => {
    const horst = GREIF_STATIONEN.find((g) => g.id === 'stadt')!.plaetze;
    for (const daten of FEST_AUFTRAEGE) {
      for (const [id, s] of Object.entries(auftragsBau(welt, daten)!.stationen)) {
        for (const [x, z] of horst) expect(Math.hypot(s.x - x!, s.z - z!), `${daten.id}/${id}`).toBeGreaterThan(6);
        for (const o of ORTE) expect(Math.hypot(s.x - o.x, s.z - o.z), `${daten.id}/${id} und ${o.id}`).toBeGreaterThan(5);
      }
    }
  });

  /** Die Tat eines Ortes in der Logik der Welt. */
  function spiele(id: string, state: StoryFacts): StoryFacts {
    const daten = auftragMitId(id)!;
    const step = taten.find((s) => FEST_PLAN.station[s.id] === FEST_ORTE.find(([, i]) => i === id)![0])!;
    const bau = auftragsBau(welt, daten)!;
    let lage: Lage = LEERE_LAGE;
    const tu = (aktion: AuftragsAktion) => {
      const r = auftragsTun(daten, new Set(deedDone(FEST_CHAPTER, state, step)), lage, aktion, bau.stationen);
      lage = r.lage;
      if (r.teil) state = doStoryDeed(FEST_CHAPTER, state, step.id, r.teil, 5);
      return r;
    };
    const m = daten.mechanik;
    if (m.art === 'werfen') {
      for (const r of m.runden) {
        while ((lage.wahl ?? 0) % 3 !== r.richtig) tu({ art: 'weiter' });
        expect(tu({ art: 'werfen' }).teil).toBe(r.teil);
      }
    } else if (m.art === 'laden') {
      for (const dinge of [['fuenfachtel', 'halb'], ['dreiviertel', 'halb', 'dreiachtel']]) {
        expect(fuhre(daten, new Set(deedDone(FEST_CHAPTER, state, step)))).not.toBeNull();
        for (const ding of dinge) {
          tu({ art: 'nehmen', ding });
          tu({ art: 'ablegen', ziel: m.ziel.id });
        }
        expect(lage).toEqual(LEERE_LAGE);
      }
    } else if (m.art === 'satz') {
      for (const r of m.runden) for (const i of [...r.anfang, ...[0, 1, 2, 3].filter((x) => !r.anfang.includes(x))]) tu({ art: 'laeuten', glocke: `glocke${i}` });
    } else if (m.art === 'sortieren') {
      for (const d of m.dinge) {
        tu({ art: 'nehmen', ding: d.id });
        expect(tu({ art: 'ablegen', ziel: m.ziele.find((z) => z.id !== d.ziel)!.id }).teil).toBeUndefined();
        expect(tu({ art: 'ablegen', ziel: d.ziel }).teil).toBe(d.id);
      }
    }
    expect(deedDone(FEST_CHAPTER, state, step).sort(), id).toEqual([...step.deed!.parts].sort());
    return state;
  }

  it.each(['laternen', 'kraenze'] as const)('lässt sich ganz durchspielen (%s), mit sichtbarer Folge', (schmuck) => {
    let s = completeStep(FEST_CHAPTER, emptyStoryFacts(), 'auftrag', 1);
    expect(festBild(s)).toEqual({ buehne: false, schmuck: null, gefeiert: false });
    // Eine andere Reihenfolge als im Kapitel.
    for (const [id, frage] of [['fest-igel', 'frage-auen'], ['fest', 'frage-markt'], ['fest-eule', 'frage-glocke'], ['fest-biber', 'frage-muehle']] as const) {
      expect(openSteps(FEST_CHAPTER, s, 5).some((x) => x.id === 'schmuck')).toBe(false);
      s = solveAll(spiele(id, s), frage);
    }
    s = completeStep(FEST_CHAPTER, s, 'schmuck', 6, schmuck);
    s = solveAll(s, 'feier');
    expect(chapterDone(FEST_CHAPTER, s)).toBe(true);
    expect(festBild(s)).toEqual({ buehne: true, schmuck, gefeiert: true });
  });
});
