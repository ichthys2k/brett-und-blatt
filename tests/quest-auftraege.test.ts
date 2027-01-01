/*
 * Aufträge in der Stadt (#2452): Geschichte und Welt passen zusammen, Zahlen stimmen, Taten zählen erst nach der Tat, und
 * jeder Auftrag ist in der erzeugten Stadt und in der Logik durchspielbar.
 */
import { describe, expect, it } from 'vitest';
import {
  BEAVER_ERRAND,
  ERRAND_CHAPTERS,
  FERRY_ERRAND,
  FLOUR_ERRAND,
  HARVEST_ERRAND,
  MESSAGE_ERRAND,
  SURVEY_ERRAND,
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
import { AUFTRAG_REICHWEITE, GEBER, LEERE_LAGE, auftragsBau, auftragsStationAn, auftragsTafel, auftragsTeile, auftragsTun, aktiveStellen, abrechnung, externerTeil, fuhre, messung, meterText, peilung, type AuftragsAktion, type Lage } from '../packages/worlds/mutschelbach/src/auftraege';
import { GEWICHTE, gatterFuer, strahl } from '../packages/worlds/mutschelbach/src/handgriffe';
import { THERMO_START } from '../packages/worlds/mutschelbach/src/handgriffe3';
import { feldName, felder, glockenId, laufend, PFLEGE, steinId, UHR_WAHL } from '../packages/worlds/mutschelbach/src/handgriffe2';
import { AUFTRAEGE, auftragMitId } from '../packages/worlds/mutschelbach/src/auftragsDaten';
import { ECHAZ } from '../packages/worlds/mutschelbach/src/geografie';
import { BOXEN, RASTPLAETZE } from '../packages/worlds/mutschelbach/src/parcours';
import { PARCOURS_VERSATZ } from '../packages/worlds/mutschelbach/src/stadtNeu/an';
import { mitNeuerStadt } from '../packages/worlds/mutschelbach/src/stadtNeu/viertel';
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
    expect(ERRAND_CHAPTERS).toHaveLength(30);
  });

  it('die Gewichte der Säcke stimmen und beide Fuhren sind möglich', () => {
    const m = auftragMitId('mehlsaecke')!.mechanik;
    if (m.art !== 'laden') throw new Error('falsche Art');
    for (const d of m.dinge) expect(kg(d.schild!), d.name).toBe(d.wert);
    for (const f of m.fuhren) {
      const passend = teilmengen(m.dinge).filter((t) => t.reduce((a, d) => a + d.wert, 0) === f.wert && (!f.anzahl || t.length === f.anzahl));
      expect(passend.length, f.teil).toBeGreaterThan(0);
    }
    expect(m.fuhren.map((f) => f.wert)).toEqual([75, 100]);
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
    const bau = auftragsBau(welt, daten)!;
    const tu = (aktion: AuftragsAktion) => {
      const erledigt = new Set(deedDone(chapter, state, step));
      const r = auftragsTun(daten, erledigt, lage, aktion, bau.stationen);
      lage = r.lage;
      if (r.teil) state = doStoryDeed(chapter, state, step.id, r.teil, 5);
      return r;
    };
    const m = daten.mechanik;
    if (m.art === 'laden') {
      const plan = id === 'holzbiber'
        ? ([['stueck1', ['halb', 'viertel', 'achtel', 'achtel']], ['stueck2', ['dreiviertel', 'fuenfachtel', 'achtel']]] as const)
        : ([['fuhre1', ['sack45', 'sack30']], ['fuhre2', ['sack45', 'sack30', 'sack15', 'sack10']]] as const);
      // Ein Ding liegt nur einmal da: die erste Holzfuhre ohne Doppelte.
      const fuhren = id === 'holzbiber' ? ([['stueck1', ['halb', 'dreiachtel', 'achtel']], plan[1]!] as const) : plan;
      for (const [teil, dinge] of fuhren) {
        expect(fuhre(daten, new Set(deedDone(chapter, state, step)))?.teil).toBe(teil);
        for (const ding of dinge) {
          tu({ art: 'nehmen', ding });
          tu({ art: 'ablegen', ziel: m.ziel.id });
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
    } else if (m.art === 'bestimmen') {
      for (const e of m.extern ?? []) {
        const r = externerTeil(daten, new Set(deedDone(chapter, state, step)), { art: e.ausloeser })!;
        state = doStoryDeed(chapter, state, step.id, r.teil, 5);
      }
      for (const f of m.funde) {
        const falsch = f.antworten.findIndex((a) => !a.richtig);
        const r = tu({ art: 'bestimmen', fund: f.id, wahl: falsch });
        expect(r.teil).toBeUndefined();
        expect(r.meldung).toBeTruthy();
        expect(tu({ art: 'bestimmen', fund: f.id, wahl: f.antworten.findIndex((a) => a.richtig) }).teil).toBe(f.teil);
      }
    } else if (m.art === 'reihenfolge') {
      expect(tu({ art: 'eintragen', station: m.stationen.at(-1)!.id }).teil).toBeUndefined();
      for (const o of m.stationen) expect(tu({ art: 'eintragen', station: o.id }).teil).toBe(o.teil);
    } else if (m.art === 'messen') {
      for (const s of m.strecken) {
        const e = messung(bau, s.teil);
        const richtig = e.wahl.indexOf(e.cm);
        expect(tu({ art: 'messen', strecke: s.teil, wahl: richtig }).teil, 'ohne Zählen').toBeUndefined();
        tu({ art: 'losgehen', strecke: s.teil });
        expect(tu({ art: 'messen', strecke: s.teil, wahl: (richtig + 1) % 3 }).teil).toBeUndefined();
        expect(tu({ art: 'messen', strecke: s.teil, wahl: richtig }).teil).toBe(s.teil);
      }
    } else if (m.art === 'ernte') {
      const { wahl, kg: summe } = abrechnung(m);
      expect(tu({ art: 'wiegen', wahl: wahl.indexOf(summe) }).teil, 'vor der Ernte').toBeUndefined();
      for (const b of m.beete) {
        expect(tu({ art: 'ernten', beet: b.id }).teil).toBeUndefined();
        tu({ art: 'saeen', beet: b.id });
        expect(tu({ art: 'ernten', beet: b.id }).teil).toBeUndefined();
        tu({ art: 'giessen', beet: b.id });
        expect(tu({ art: 'ernten', beet: b.id }).teil).toBe(b.teil);
      }
      expect(tu({ art: 'wiegen', wahl: wahl.findIndex((w) => w !== summe) }).teil).toBeUndefined();
      expect(tu({ art: 'wiegen', wahl: wahl.indexOf(summe) }).teil).toBe(m.teil);
    } else if (m.art === 'extern') {
      m.teile.forEach((_, i) => {
        const r = externerTeil(daten, new Set(deedDone(chapter, state, step)), { art: m.ausloeser, index: i + 1 })!;
        state = doStoryDeed(chapter, state, step.id, r.teil, 5);
      });
    } else if (m.art === 'werfen') {
      for (const r of m.runden) {
        tu({ art: 'weiter' });
        while ((lage.wahl ?? 0) % 3 === r.richtig) tu({ art: 'weiter' });
        const daneben = tu({ art: 'werfen' });
        expect(daneben.teil).toBeUndefined();
        expect(daneben.meldung).toContain('wieder heraus');
        while ((lage.wahl ?? 0) % 3 !== r.richtig) tu({ art: 'weiter' });
        expect(tu({ art: 'werfen' }).teil).toBe(r.teil);
      }
    } else if (m.art === 'angeln') {
      // Erst alles falsch machen, dann richtig: Jede Primzahl kommt wieder.
      for (let i = 0; i < m.fische.length; i += 1) {
        tu({ art: 'auswerfen' });
        expect(tu({ art: 'fang', behalten: !m.fische[lage.fisch!]!.teil }).teil).toBeUndefined();
      }
      for (let i = 0; i < 2 * m.fische.length && deedDone(chapter, state, step).length < step.deed!.parts.length; i += 1) {
        tu({ art: 'auswerfen' });
        const f = m.fische[lage.fisch!]!;
        expect(tu({ art: 'fang', behalten: !!f.teil }).teil).toBe(f.teil);
      }
    } else if (m.art === 'wiegen') {
      const auflegen = (g: number) => {
        while (GEWICHTE[(lage.wahl ?? 0) % (GEWICHTE.length + 1)] !== g) tu({ art: 'weiter' });
        tu({ art: 'auflegen' });
      };
      for (const r of m.runden) {
        // Zu viel und wieder herunter.
        auflegen(500);
        auflegen(500);
        auflegen(500);
        auflegen(500);
        while ((lage.gewichte ?? []).length) {
          while ((lage.wahl ?? 0) % (GEWICHTE.length + 1) !== GEWICHTE.length) tu({ art: 'weiter' });
          tu({ art: 'auflegen' });
        }
        expect(tu({ art: 'antworten' }).teil, 'ohne Gleichgewicht').toBeUndefined();
        let rest = r.pakete * r.paket + r.dazu;
        for (const g of GEWICHTE) for (; rest >= g; rest -= g) auflegen(g);
        expect(rest).toBe(0);
        const falsch = r.wahl.findIndex((w) => w !== r.paket);
        while ((lage.wahl ?? 0) % r.wahl.length !== falsch) tu({ art: 'weiter' });
        const nein = tu({ art: 'antworten' });
        expect(nein.teil).toBeUndefined();
        expect(nein.meldung).toBeTruthy();
        while (r.wahl[(lage.wahl ?? 0) % r.wahl.length] !== r.paket) tu({ art: 'weiter' });
        expect(tu({ art: 'antworten' }).teil).toBe(r.teil);
      }
    } else if (m.art === 'trittsteine') {
      expect(tu({ art: 'betreten', station: 's120' }).teil).toBeUndefined();
      for (const stein of [...m.steine].sort((a, b) => a.wert - b.wert)) expect(tu({ art: 'betreten', station: stein.teil }).teil).toBe(stein.teil);
    } else if (m.art === 'spiegel') {
      for (const f of m.fenster) {
        const alle = m.spiegel.map((x) => x.id);
        const ziel = teilmengen(alle).find((t) => strahl(m, t).trifft === f.teil)!;
        const jetzt = lage.gedreht ?? [];
        let teil: string | undefined;
        for (const id of alle.filter((a) => ziel.includes(a) !== jetzt.includes(a))) teil = tu({ art: 'drehen', spiegel: id }).teil ?? teil;
        expect(deedDone(chapter, state, step), f.teil).toContain(f.teil);
      }
    } else if (m.art === 'huetten') {
      for (const t of m.tiere) {
        tu({ art: 'nehmen', ding: t.teil });
        const falsch = tu({ art: 'betreten', station: m.gatter.find((g) => g.id !== gatterFuer(m, t.zahl))!.id });
        expect(falsch.teil).toBeUndefined();
        expect(falsch.lage.traegt).toBe(t.teil);
        expect(falsch.meldung).toContain('nicht durch');
        expect(tu({ art: 'betreten', station: gatterFuer(m, t.zahl)! }).teil).toBe(t.teil);
      }
    } else if (m.art === 'pflegen') {
      for (const t of m.toepfe) {
        while ((lage.wahl ?? 0) % PFLEGE.length === t.mittel) tu({ art: 'weiter' });
        const nein = tu({ art: 'pflegen', topf: t.teil });
        expect(nein.teil).toBeUndefined();
        expect(nein.meldung).toBeTruthy();
        while ((lage.wahl ?? 0) % PFLEGE.length !== t.mittel) tu({ art: 'weiter' });
        expect(tu({ art: 'pflegen', topf: t.teil }).teil).toBe(t.teil);
      }
    } else if (m.art === 'stapeln') {
      for (const r of m.runden) {
        // Zu früh: Hinweis, nichts liegt.
        const kleinster = r.steine.map((x) => x.mm).indexOf(Math.min(...r.steine.map((x) => x.mm)));
        expect(tu({ art: 'stapeln', stein: kleinster }).meldung).toContain('breiterer');
        expect(lage.gestapelt ?? []).toEqual([]);
        const folge = r.steine.map((_, i) => i).sort((a, b) => r.steine[b]!.mm - r.steine[a]!.mm);
        let teil: string | undefined;
        for (const stein of folge) teil = tu({ art: 'stapeln', stein }).teil;
        expect(teil).toBe(r.teil);
      }
    } else if (m.art === 'peilen') {
      for (const r of m.runden) {
        while ((lage.wahl ?? 0) % 8 === r.richtung) tu({ art: 'weiter' });
        const nein = tu({ art: 'peilen' });
        expect(nein.teil).toBeUndefined();
        expect(nein.meldung).toBe(r.hinweis);
        while ((lage.wahl ?? 0) % 8 !== r.richtung) tu({ art: 'weiter' });
        expect(tu({ art: 'peilen' }).teil).toBe(r.teil);
      }
    } else if (m.art === 'thermo') {
      for (const p of m.posten) {
        const nimm = (nr: number) => {
          while ((lage.wahl ?? 0) % 3 !== nr) tu({ art: 'weiter' });
          return tu({ art: 'temperieren', posten: p.teil });
        };
        expect(nimm(2).meldung).toMatch(/Noch zu (warm|kalt)/);
        for (let i = 0; i < 40 && (lage.grad ?? THERMO_START) !== p.grad; i += 1) nimm((lage.grad ?? THERMO_START) < p.grad ? 0 : 1);
        expect(nimm(2).teil).toBe(p.teil);
      }
    } else if (m.art === 'satz') {
      for (const r of m.runden) {
        const falsch = [0, 1, 2, 3].find((i) => i !== r.anfang[0])!;
        expect(tu({ art: 'laeuten', glocke: glockenId(falsch) }).meldung).toContain('passt');
        const folge = [...r.anfang, ...[0, 1, 2, 3].filter((i) => !r.anfang.includes(i))];
        let teil: string | undefined;
        for (const i of folge) teil = tu({ art: 'laeuten', glocke: glockenId(i) }).teil;
        expect(teil).toBe(r.teil);
      }
    } else if (m.art === 'weg') {
      for (const st of m.strecken) {
        const l = laufend(m, new Set(deedDone(chapter, state, step)))!;
        tu({ art: 'betreten', station: steinId(l.punkte[0]!.feld) });
        let teil: string | undefined;
        for (const p of l.punkte.slice(1)) teil = tu({ art: 'betreten', station: steinId(p.feld) }).teil;
        expect(teil).toBe(st.teil);
      }
    } else if (m.art === 'graben') {
      for (const z of m.schaetze) {
        const daneben = felder(m).find((f) => feldName(f) !== feldName(z.feld))!;
        const nein = tu({ art: 'graben', feld: feldName(daneben) });
        expect(nein.teil).toBeUndefined();
        expect(nein.meldung).toContain('weiter nach');
        expect(tu({ art: 'graben', feld: feldName(z.feld) }).teil).toBe(z.teil);
      }
    } else if (m.art === 'trennen') {
      const nimm = (nr: number) => {
        while ((lage.wahl ?? 0) % m.schritte.length !== nr) tu({ art: 'weiter' });
        return tu({ art: 'trennen' });
      };
      // Zu früh: Hinweis, nichts passiert.
      expect(nimm(3).meldung).toBeTruthy();
      expect(nimm(4).teil).toBeUndefined();
      for (const [i, t] of m.schritte.entries()) expect(nimm(i).teil).toBe(t.teil);
    } else if (m.art === 'uhr') {
      const nimm = (nr: number) => {
        while ((lage.wahl ?? 0) % UHR_WAHL.length !== nr) tu({ art: 'weiter' });
        return tu({ art: 'stellen' });
      };
      for (const z of m.zeiten) {
        if (lage.uhr?.stunde !== z.stunde || lage.uhr?.minute !== z.minute) expect(nimm(2).teil).toBeUndefined();
        while ((lage.uhr?.minute ?? 0) !== z.minute) nimm(0);
        while ((lage.uhr?.stunde ?? 12) !== z.stunde) nimm(1);
        expect(nimm(2).teil).toBe(z.teil);
      }
    } else if (m.art === 'suchen') {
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

  it('Brüche: Stämme und Dammstücke stimmen, beide Stücke sind legbar', () => {
    const m = auftragMitId('holzbiber')!.mechanik;
    if (m.art !== 'laden') throw new Error('falsche Art');
    for (const d of m.dinge) {
      const [zaehler, nenner] = d.schild!.replace(' m', '').split('/').map(Number);
      expect((zaehler! / nenner!) * 8, d.name).toBe(d.wert);
      expect(meterText(d.wert)).toBe(d.schild);
    }
    for (const f of m.fuhren) {
      expect(teilmengen(m.dinge).filter((t) => t.reduce((a, d) => a + d.wert, 0) === f.wert && (!f.anzahl || t.length === f.anzahl)).length, f.teil).toBeGreaterThan(0);
    }
    expect(m.fuhren.map((f) => meterText(f.wert))).toEqual(['1 m', '1 1/2 m']);
    const tasks = BEAVER_ERRAND.steps.at(-1)!.tasks!;
    expect(tasks.map((t) => t.answer)).toEqual(['6', '3/4', 'neunachtel']);
    expect(1.5 / 0.25).toBe(6);
    expect(0.5 + 0.25).toBe(3 / 4);
    expect(3 / 4 + 3 / 8).toBe(9 / 8);
  });

  it('Fähre, Maßstab, Ernte und Spuren rechnen richtig', () => {
    expect(60 + 40 + 90).toBe(190);
    expect(60 / 30).toBe(2);
    expect(30 + 20 + 45).toBe(95);
    expect(FERRY_ERRAND.steps.at(-1)!.tasks!.map((t) => t.answer)).toEqual(['190', '2', 'b']);
    expect([30 * 0.5, 4.5 * 2, 24 / 2]).toEqual([15, 9, 12]);
    expect(SURVEY_ERRAND.steps.at(-1)!.tasks!.map((t) => t.answer)).toEqual(['15', '9', '12']);
    const bau = auftragsBau(welt, auftragMitId('schrittmass')!)!;
    for (const [teil, meter] of [['strecke1', 12], ['strecke2', 18], ['strecke3', 24]] as const) {
      const e = messung(bau, teil);
      expect(e, teil).toMatchObject({ meter, schritte: meter * 2, cm: meter / 2 });
      expect(new Set(e.wahl).size).toBe(3);
    }
    const ernte = auftragMitId('ernte')!.mechanik;
    if (ernte.art !== 'ernte') throw new Error('falsche Art');
    expect(abrechnung(ernte).kg).toBe(6.2);
    expect(new Set(abrechnung(ernte).wahl).size).toBe(3);
    expect(Math.round((7.5 - 6.2) * 10) / 10).toBe(1.3);
    expect(HARVEST_ERRAND.steps.at(-1)!.tasks!.map((t) => t.answer)).toEqual(['3', '1,3', '12,4']);
    expect(1.25 + 1.75).toBe(3);
    const spuren = auftragMitId('spuren')!.mechanik;
    if (spuren.art !== 'bestimmen') throw new Error('falsche Art');
    expect(spuren.funde.map((f) => f.antworten.find((a) => a.richtig)!.label)).toEqual(['Reh', 'Wildschwein', 'Fuchs', 'Dachs', 'Feldhase']);
    for (const f of spuren.funde) expect(f.antworten.filter((a) => a.richtig)).toHaveLength(1);
  });

  it('die Orte an der Echaz folgen dem Fluss von der Quelle zur Mündung', () => {
    const m = auftragMitId('echazweg')!.mechanik;
    if (m.art !== 'reihenfolge') throw new Error('falsche Art');
    expect(m.stationen.map((s) => s.id)).toEqual(['lichtenstein', 'pfullingen', 'reutlingen', 'wannweil', 'muendung']);
    const bau = auftragsBau(welt, auftragMitId('echazweg')!)!;
    // Jede Tafel liegt in der Nähe der Echaz, in der Reihenfolge ihrer Lage am Fluss (Abstand entlang der Linie).
    const entlang = (x: number, z: number): number => {
      let best = { d: Infinity, s: 0 };
      let weg = 0;
      for (let i = 1; i < ECHAZ.length; i += 1) {
        const [ax, az] = ECHAZ[i - 1]!;
        const [bx, bz] = ECHAZ[i]!;
        const len = Math.hypot(bx - ax, bz - az);
        const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / len ** 2));
        const d = Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t);
        if (d < best.d) best = { d, s: weg + t * len };
        weg += len;
      }
      return best.s;
    };
    const lagen = m.stationen.map((o) => entlang(bau.stationen[o.id]!.x, bau.stationen[o.id]!.z));
    expect(lagen).toEqual([...lagen].sort((a, b) => a - b));
  });

  it('Boot, Glockenlauf und Minigolf melden nur ihre Teile, je einmal', () => {
    const boot = auftragMitId('faehrdienst')!;
    expect(externerTeil(boot, new Set(), { art: 'boot' })?.teil).toBe('fahrt');
    expect(externerTeil(boot, new Set(['fahrt']), { art: 'boot' })).toBeNull();
    expect(externerTeil(boot, new Set(), { art: 'rast', index: 1 })).toBeNull();
    const brief = auftragMitId('botschaft')!;
    const m = brief.mechanik;
    if (m.art !== 'extern') throw new Error('falsche Art');
    expect(m.buchstaben).toBe('BELL');
    expect(m.teile).toHaveLength(RASTPLAETZE.length - 1);
    expect(externerTeil(brief, new Set(), { art: 'rast', index: 3 })).toMatchObject({ teil: 'rast3', meldung: expect.stringContaining('„L“') });
    const winkel = auftragMitId('winkelbahn')!;
    expect(externerTeil(winkel, new Set(), { art: 'bahn' })?.teil).toBe('bahn');
    expect(externerTeil(winkel, new Set(['bahn']), { art: 'bahn' })).toBeNull();
    // Die Winkel-Schilder sind eindeutig.
    if (winkel.mechanik.art !== 'bestimmen') throw new Error('falsche Art');
    expect(winkel.mechanik.funde.map((f) => f.antworten.find((a) => a.richtig)!.label)).toEqual(['45°', '90°', '135°']);
  });

  it('Botschaft: dieselben vier Buchstaben gibt es zu ebener Erde, ohne Parcours und ohne neue Fakten', () => {
    const daten = auftragMitId('botschaft')!;
    const m = daten.mechanik;
    if (m.art !== 'extern') throw new Error('falsche Art');
    // In der neuen Stadt steht alles um `PARCOURS_VERSATZ` versetzt vor der östlichen Mauer.
    const stadt = mitNeuerStadt(welt, true);
    const [vx] = PARCOURS_VERSATZ;
    const bau = auftragsBau(stadt, daten)!;
    expect(m.boden!.map((b) => b.teil)).toEqual(m.teile);
    // Zu Fuß von der Person aus erreichbar: Flutfüllung im halben Meter über ebenen Boden, ohne Stufe und ohne Sprung.
    const start = bau.stationen[GEBER]!;
    const offen: [number, number][] = [[0, 0]];
    const gesehen = new Set(['0,0']);
    const punkt = ([i, k]: [number, number]) => [start.x + i * 0.5, start.z + k * 0.5] as const;
    // Die Körper des Parcours stehen nicht in der Kollision der Stadt, zählen hier aber mit.
    const imParcours = (x: number, z: number) => BOXEN.some((b) => b.y0 < 1.6 && x > b.x0 - 0.3 && x < b.x1 + 0.3 && z > b.z0 - 0.3 && z < b.z1 + 0.3);
    while (offen.length) {
      const [i, k] = offen.pop()!;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const n: [number, number] = [i + a, k + b];
        const [x, z] = punkt(n);
        if (gesehen.has(`${n}`) || x < 8 + vx || x > 30 + vx || z < -46 || z > -12 || stadt.kollision.blockedAt(x, z, 0.3, 0) || imParcours(x, z)) continue;
        gesehen.add(`${n}`);
        offen.push(n);
      }
    }
    for (const b of m.boden!) {
      const ziel = bau.stationen[b.id]!;
      expect([...gesehen].some((g) => { const [x, z] = punkt(g.split(',').map(Number) as [number, number]); return Math.hypot(x - ziel.x, z - ziel.z) < AUFTRAG_REICHWEITE; }), b.id).toBe(true);
    }
    for (const b of m.boden!) expect(bau.stationen[b.id]!.y, b.id).toBeLessThan(0.3);
    // Die Plätze sind frei, nichts muss ausweichen.
    for (const b of m.boden!) expect([bau.stationen[b.id]!.x, bau.stationen[b.id]!.z], b.id).toEqual([...b.platz]);
    let lage = LEERE_LAGE;
    let s = completeStep(MESSAGE_ERRAND, emptyStoryFacts(), 'auftrag', 1);
    // Gemischt: den zweiten Buchstaben vom Parcours, die anderen vom Boden, in beliebiger Reihenfolge.
    s = doStoryDeed(MESSAGE_ERRAND, s, 'tat', externerTeil(daten, new Set(), { art: 'rast', index: 2 })!.teil, 2);
    const erledigt = () => new Set(deedDone(MESSAGE_ERRAND, s, MESSAGE_ERRAND.steps[1]!));
    expect(aktiveStellen(daten, erledigt(), lage)).toEqual(['boden1', 'boden3', 'boden4']);
    for (const id of ['boden4', 'boden1', 'boden3']) {
      const tafel = auftragsTafel(daten, erledigt(), lage, id)!;
      const r = auftragsTun(daten, erledigt(), lage, tafel.knoepfe[0]!.aktion);
      expect(r.meldung).toContain('eingesammelt');
      lage = r.lage;
      s = doStoryDeed(MESSAGE_ERRAND, s, 'tat', r.teil!, 3);
    }
    expect(aktiveStellen(daten, erledigt(), lage)).toEqual([]);
    expect(lage).toEqual(LEERE_LAGE);
    expect(auftragsTun(daten, erledigt(), lage, { art: 'einsammeln', station: 'boden1' }).teil).toBeUndefined();
    for (const teil of m.teile) expect(s.facts[deedFact('botschaft', 'tat', teil)], teil).toBeDefined();
    expect(openSteps(MESSAGE_ERRAND, s, 4).map((x) => x.kind)).toEqual(['finale']);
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
