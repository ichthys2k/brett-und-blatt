/*
 * Aufträge in der Stadt (#2452): Geschichte und Welt passen zusammen, Zahlen stimmen, Taten zählen erst nach der Tat, und
 * jeder Auftrag ist in der erzeugten Stadt und in der Logik durchspielbar.
 */
import { describe, expect, it } from 'vitest';
import {
  ERRAND_CHAPTERS,
  FLOUR_ERRAND,
  chapterDone,
  completeStep,
  deedDone,
  deedFact,
  doStoryDeed,
  emptyStoryFacts,
  mergeStoryFacts,
  openSteps,
  solveStoryTask,
  stepFact,
  type StoryFacts,
} from '../packages/quests/src';
import { AUFTRAG_REICHWEITE, GEBER, LEERE_LAGE, auftragsBau, auftragsStationAn, auftragsTafel, auftragsTeile, auftragsTun, aktiveStellen, fuhre, peilung, type AuftragsAktion, type Lage } from '../packages/worlds/mutschelbach/src/auftraege';
import { AUFTRAEGE, auftragMitId } from '../packages/worlds/mutschelbach/src/auftragsDaten';
import { holeSpielWelt } from '../packages/worlds/mutschelbach/src/welt';
import { AUFTRAG_PLAENE, auftragStand } from '../apps/web/src/lib/auftragWelt';

/** Gewicht eines Schilds in Kilogramm. */
const kg = (schild: string): number => {
  const [, zahl, einheit] = /^([\d ,]+) (g|kg|t)$/.exec(schild)!;
  const n = Number(zahl!.replace(/ /g, '').replace(',', '.'));
  return einheit === 'g' ? n / 1000 : einheit === 't' ? n * 1000 : n;
};

const teilmengen = <T,>(liste: readonly T[]): T[][] => liste.reduce<T[][]>((alle, x) => [...alle, ...alle.map((m) => [...m, x])], [[]]);

describe('Aufträge in der Stadt', () => {
  const welt = holeSpielWelt();

  it('jedes Kapitel hat seinen Ort in der Welt mit denselben Teilen', () => {
    expect(AUFTRAEGE.map((a) => a.id)).toEqual(ERRAND_CHAPTERS.map((c) => c.id));
    for (const c of ERRAND_CHAPTERS) {
      const taten = c.steps.filter((s) => s.deed);
      expect(taten).toHaveLength(1);
      expect([...taten[0]!.deed!.parts].sort()).toEqual([...auftragsTeile(auftragMitId(c.id)!)].sort());
      expect(c.steps.length).toBeGreaterThanOrEqual(3);
      expect(c.steps.length).toBeLessThanOrEqual(5);
    }
  });

  it('die Gewichte der Säcke stimmen und beide Fuhren sind möglich', () => {
    const m = auftragMitId('mehlsaecke')!.mechanik;
    if (m.art !== 'laden') throw new Error('falsche Art');
    for (const d of m.dinge) expect(kg(d.schild!), d.name).toBe(d.kg);
    for (const f of m.fuhren) {
      const passend = teilmengen(m.dinge).filter((t) => t.reduce((a, d) => a + d.kg, 0) === f.kg && (!f.saecke || t.length === f.saecke));
      expect(passend.length, f.teil).toBeGreaterThan(0);
    }
    expect(m.fuhren.map((f) => f.kg)).toEqual([75, 100]);
    // Die Lageraufgaben nachgerechnet.
    expect(200 / 25).toBe(8);
    expect(100 - 45 - 30).toBe(25);
    expect(FLOUR_ERRAND.steps.at(-1)!.tasks!.map((t) => t.answer)).toEqual(['8', '25']);
  });

  it('die Briefkästen stehen in ihrer Himmelsrichtung', () => {
    const bau = auftragsBau(welt, auftragMitId('stadtpost')!)!;
    const grad = { Norden: 0, Nordosten: 45, Osten: 90, Südosten: 135, Süden: 180, Südwesten: 225, Westen: 270, Nordwesten: 315 } as const;
    const m = bau.daten.mechanik;
    if (m.art !== 'sortieren') throw new Error('falsche Art');
    for (const z of m.ziele) {
      const s = bau.stationen[z.id]!;
      const abweichung = Math.abs(((peilung(s.x, s.z) - grad[z.richtung as keyof typeof grad] + 540) % 360) - 180);
      expect(abweichung, z.richtung).toBeLessThanOrEqual(10);
    }
    // Der Auftragstext nennt die Richtung des richtigen Kastens.
    for (const d of m.dinge) expect(d.text).toContain(`im ${m.ziele.find((z) => z.id === d.ziel)!.richtung} vom`);
  });

  it('alle Stellen stehen in der Stadt, frei und erreichbar, ohne sich zu überdecken', () => {
    const alle: { wo: string; x: number; z: number }[] = [];
    for (const daten of AUFTRAEGE) {
      const bau = auftragsBau(welt, daten);
      expect(bau, daten.id).not.toBeNull();
      for (const [id, s] of Object.entries(bau!.stationen)) {
        expect(welt.kollision.blockedAt(s.x, s.z, 0.45, s.y), `${daten.id}/${id}`).toBe(false);
        for (const a of alle) expect(Math.hypot(a.x - s.x, a.z - s.z), `${daten.id}/${id} und ${a.wo}`).toBeGreaterThan(AUFTRAG_REICHWEITE);
        alle.push({ wo: `${daten.id}/${id}`, x: s.x, z: s.z });
        expect(auftragsStationAn(bau!, aktiveStellen(daten, new Set(), LEERE_LAGE), s.x, s.z), `${daten.id}/${id}`).toBe(id);
      }
    }
  });

  it('eine verbaute Stadt führt zu keinem Ort statt zu einem halben', () => {
    const verbaut = { ...welt, kollision: { blockedAt: () => true } as unknown as typeof welt.kollision };
    for (const daten of AUFTRAEGE) expect(auftragsBau(verbaut, daten)).toBeNull();
  });

  it('die Tat zählt erst nach der Tat, je Teil ein Fakt, ohne „Weiter“', () => {
    let s = completeStep(FLOUR_ERRAND, emptyStoryFacts(), 'auftrag', 1);
    expect(openSteps(FLOUR_ERRAND, s, 1).map((x) => x.id)).toEqual(['laden']);
    const laden = FLOUR_ERRAND.steps[1]!;
    expect(completeStep(FLOUR_ERRAND, s, 'laden', 2)).toBe(s);
    expect(doStoryDeed(FLOUR_ERRAND, s, 'laden', 'unfug', 2)).toBe(s);
    s = doStoryDeed(FLOUR_ERRAND, s, 'laden', 'fuhre2', 2);
    expect(deedDone(FLOUR_ERRAND, s, laden)).toEqual(['fuhre2']);
    expect(Object.keys(s.facts)).toContain(deedFact('mehlsaecke', 'laden', 'fuhre2'));
    expect(s.facts[stepFact('mehlsaecke', 'laden')]).toBeUndefined();
    expect(doStoryDeed(FLOUR_ERRAND, s, 'laden', 'fuhre2', 3)).toBe(s);
    s = doStoryDeed(FLOUR_ERRAND, s, 'laden', 'fuhre1', 4);
    expect(s.facts[stepFact('mehlsaecke', 'laden')]).toBe(4);
    // Vor dem Auftrag zählt nichts.
    expect(doStoryDeed(FLOUR_ERRAND, emptyStoryFacts(), 'laden', 'fuhre1', 1)).toEqual(emptyStoryFacts());
  });

  it('halbe Taten von zwei Geräten ergeben keine Sackgasse', () => {
    const start = completeStep(FLOUR_ERRAND, emptyStoryFacts(), 'auftrag', 1);
    const s = mergeStoryFacts(doStoryDeed(FLOUR_ERRAND, start, 'laden', 'fuhre1', 2), doStoryDeed(FLOUR_ERRAND, start, 'laden', 'fuhre2', 3));
    const plan = AUFTRAG_PLAENE[0]!;
    expect(auftragStand(plan, s, 4)).toMatchObject({ tat: null, zeichen: true });
    expect(openSteps(FLOUR_ERRAND, completeStep(FLOUR_ERRAND, s, 'laden', 4), 4).map((x) => x.id)).toEqual(['lager']);
  });

  /** Spielt die Tat eines Auftrags in der Logik der Welt, samt falschem Ablegen. */
  function spiele(id: string, state: StoryFacts): StoryFacts {
    const daten = auftragMitId(id)!;
    const chapter = ERRAND_CHAPTERS.find((c) => c.id === id)!;
    const step = chapter.steps.find((s) => s.deed)!;
    let lage: Lage = LEERE_LAGE;
    const tu = (aktion: AuftragsAktion) => {
      const erledigt = new Set(deedDone(chapter, state, step));
      const r = auftragsTun(daten, erledigt, lage, aktion);
      lage = r.lage;
      if (r.teil) state = doStoryDeed(chapter, state, step.id, r.teil, 5);
      return r;
    };
    const m = daten.mechanik;
    if (m.art === 'laden') {
      for (const [teil, saecke] of [['fuhre1', [45, 30]], ['fuhre2', [45, 30, 15, 10]]] as const) {
        expect(fuhre(daten, new Set(deedDone(chapter, state, step)))?.teil).toBe(teil);
        for (const n of saecke) {
          tu({ art: 'nehmen', ding: `sack${n}` });
          tu({ art: 'ablegen', ziel: 'karren' });
        }
        expect(lage).toEqual(LEERE_LAGE);
      }
    } else if (m.art === 'sortieren') {
      for (const d of m.dinge) {
        tu({ art: 'nehmen', ding: d.id });
        const falsch = m.ziele.find((z) => z.id !== d.ziel)!;
        const r = tu({ art: 'ablegen', ziel: falsch.id });
        expect(r.teil).toBeUndefined();
        expect(r.lage.traegt).toBe(d.id);
        expect(r.meldung).toBeTruthy();
        tu({ art: 'zuruecklegen' });
        expect(lage.traegt).toBeNull();
        tu({ art: 'nehmen', ding: d.id });
        expect(tu({ art: 'ablegen', ziel: d.ziel }).teil).toBe(d.id);
      }
    } else {
      for (const f of m.funde) {
        expect(tu({ art: 'zaehlen', fund: f.id, alsBallen: f.art !== 'ballen' }).teil).toBeUndefined();
        expect(!!tu({ art: 'zaehlen', fund: f.id, alsBallen: true }).teil).toBe(f.art === 'ballen');
      }
      expect(auftragsTafel(daten, new Set(deedDone(chapter, state, step)), lage, 'ballen1')).toBeNull();
    }
    return state;
  }

  it('zu viel auf dem Karren lässt sich wieder abladen', () => {
    const daten = auftragMitId('mehlsaecke')!;
    let lage: Lage = { traegt: 'sack45', karren: ['sack45', 'sack10'].slice(1) };
    lage = auftragsTun(daten, new Set(), { traegt: 'sack45', karren: ['sack30', 'sack25'] }, { art: 'ablegen', ziel: 'karren' }).lage;
    expect(lage.karren).toHaveLength(3);
    lage = auftragsTun(daten, new Set(), lage, { art: 'abladen' }).lage;
    expect(lage).toEqual({ traegt: 'sack45', karren: ['sack30', 'sack25'] });
  });

  it('jeder Auftrag lässt sich ganz durchspielen', () => {
    for (const chapter of ERRAND_CHAPTERS) {
      let s = completeStep(chapter, emptyStoryFacts(), 'auftrag', 1);
      s = spiele(chapter.id, s);
      const finale = openSteps(chapter, s, 6)[0]!;
      expect(finale.kind, chapter.id).toBe('finale');
      for (const t of finale.tasks!) s = solveStoryTask(chapter, s, finale.id, t.id, t.answer, 7).state;
      expect(chapterDone(chapter, s), chapter.id).toBe(true);
    }
    expect(GEBER).toBe('geber');
  });
});
