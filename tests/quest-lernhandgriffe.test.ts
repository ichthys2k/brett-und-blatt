/* Die Handgriffe der dritten Welle (#2452): Sätze, Wege, Planquadrate, Trennschritte, Uhrzeiten und Plätze in der Stadt. */
import { describe, expect, it } from 'vitest';
import { BELL_SENTENCE_ERRAND, CLOCK_ERRAND, POT_ERRAND, SEPARATION_ERRAND, TREASURE_ERRAND, WAY_ERRAND } from '../packages/quests/src';
import { auenOrte } from '../packages/worlds/mutschelbach/src/auenOrte';
import { auftragsBau, lageHinweis, LEERE_LAGE } from '../packages/worlds/mutschelbach/src/auftraege';
import { auftragMitId } from '../packages/worlds/mutschelbach/src/auftragsDaten';
import { imFeld } from '../packages/worlds/mutschelbach/src/feldflur';
import { feldName, felder, glockenId, laufend, lernPlaetze, PFLEGE, richtungsWort, satzText, steinId, type Lernhandgriff } from '../packages/worlds/mutschelbach/src/handgriffe2';
import { ALLEE_FLAECHE, BIBLIOTHEK_FLAECHE, BRETTGASSE_FLAECHE, LABOR_FLAECHE, LABORWEG_FLAECHE, ORTE, PORTALPLATZ_FLAECHE } from '../packages/worlds/mutschelbach/src/orte';
import { imGebiet } from '../packages/worlds/mutschelbach/src/parcours';
import { stempelStellen } from '../packages/worlds/mutschelbach/src/stempel';
import { baueWegweiser } from '../packages/worlds/mutschelbach/src/wegweiser';
import { holeSpielWelt } from '../packages/worlds/mutschelbach/src/welt';

const IDS = ['blumentoepfe', 'satzglocken', 'wegweisung', 'schatzkarte', 'trennstation', 'turmuhr'];
const art = <A extends Lernhandgriff['art']>(id: string, a: A): Extract<Lernhandgriff, { art: A }> => {
  const m = auftragMitId(id)!.mechanik;
  if (m.art !== a) throw new Error('falsche Art');
  return m as Extract<Lernhandgriff, { art: A }>;
};
const loesungen = (c: typeof POT_ERRAND): string[] => c.steps.at(-1)!.tasks!.map((t) => t.answer);

describe('Handgriffe der Lern-Aufträge', () => {
  it('Pflanzen: jede braucht ein anderes Mittel', () => {
    const m = art('blumentoepfe', 'pflegen');
    expect(m.toepfe.map((t) => t.mittel)).toEqual(PFLEGE.map((_, i) => i));
    expect(loesungen(POT_ERRAND)).toEqual(['co2', 'wurzel', 'lang']);
  });

  it('Satzglocken: die fertigen Sätze sind richtig gebaut', () => {
    const m = art('satzglocken', 'satz');
    const satz = (nr: number, folge: number[]) => satzText(m.runden[nr]!, folge.map(glockenId));
    expect(satz(0, [1, 3, 2, 0])).toBe('Am Abend bringt der Hund den Ball.');
    expect(satz(1, [2, 0, 3, 1])).toBe('Den Kuchen backt Oma am Sonntag.');
    expect(satz(2, [3, 0, 1, 2])).toBe('Spielt die Katze im Garten mit dem Knäuel?');
    for (const r of m.runden) expect(new Set(r.anfang).size).toBe(r.anfang.length);
    expect(loesungen(BELL_SENTENCE_ERRAND)).toEqual(['verb', 'umstell', 'b']);
  });

  it('Wege: jede Strecke bleibt auf dem Pflaster und endet an verschiedenen Steinen', () => {
    const m = art('wegweisung', 'weg');
    const erledigt = new Set<string>();
    const enden: string[] = [];
    for (const s of m.strecken) {
      const l = laufend(m, erledigt)!;
      expect(l.strecke).toBe(s);
      for (const p of l.punkte) {
        expect(p.feld[0]).toBeGreaterThanOrEqual(0);
        expect(p.feld[0]).toBeLessThan(m.spalten);
        expect(p.feld[1]).toBeGreaterThanOrEqual(0);
        expect(p.feld[1]).toBeLessThan(m.zeilen);
      }
      enden.push(steinId(l.punkte.at(-1)!.feld));
      erledigt.add(s.teil);
    }
    expect(enden).toEqual(['stein0_1', 'stein2_0', 'stein2_2']);
    // Die Anweisung steht erst da, wenn man am Stein war.
    expect(lageHinweis(auftragMitId('wegweisung')!, LEERE_LAGE, new Set())).toBeNull();
    expect(lageHinweis(auftragMitId('wegweisung')!, { ...LEERE_LAGE, schritt: 2 }, new Set())).toBe('To the bakery: Turn left.');
    expect(loesungen(WAY_ERRAND)).toEqual(['gerade', 'left', 'east']);
  });

  it('Schatz: Karte und Planquadrate passen zusammen', () => {
    const m = art('schatzkarte', 'graben');
    expect(m.schaetze.map((s) => feldName(s.feld))).toEqual(['B2', 'D3', 'A1']);
    const [a, b, c] = m.schaetze.map((s) => s.feld);
    expect([b![0] - a![0], b![1] - a![1]]).toEqual([2, 1]);
    expect([c![0] - b![0], c![1] - b![1]]).toEqual([-3, -2]);
    expect(richtungsWort([0, 0], [1, 1])).toBe('Süden und nach Osten');
    expect(felder(m)).toHaveLength(25);
    expect(loesungen(TREASURE_ERRAND)).toEqual(['b4', 'nordost', 'osten']);
  });

  it('Trennen: die Voraussetzungen lassen sich immer erfüllen', () => {
    const m = art('trennstation', 'trennen');
    const fertig = new Set<string>();
    for (const s of m.schritte) {
      expect(s.braucht.every((t) => fertig.has(t)), s.teil).toBe(true);
      fertig.add(s.teil);
    }
    expect(loesungen(SEPARATION_ERRAND)).toEqual(['eisen', 'geloest', 'eindampfen']);
  });

  it('Uhr: die englischen Zeiten sind richtig übersetzt', () => {
    expect(art('turmuhr', 'uhr').zeiten.map((z) => [z.stunde, z.minute])).toEqual([[7, 30], [3, 15], [8, 45], [5, 50]]);
    for (const z of art('turmuhr', 'uhr').zeiten) expect(z.minute % 5).toBe(0);
    expect(loesungen(CLOCK_ERRAND)).toEqual(['a', 'b', 'c']);
  });

  it('die Stellen stehen am Wunschplatz, frei von allem Vorhandenen', () => {
    const welt = holeSpielWelt();
    const vorhanden: [string, number, number][] = [
      ...baueWegweiser(welt, welt.relief.y).blocker.map((b): [string, number, number] => ['Wegweiser', (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2]),
      ...auenOrte(welt).orte.map((o): [string, number, number] => [o.id, o.x, o.z]),
      ...stempelStellen(welt).map((s): [string, number, number] => ['Stempel', s.x, s.z]),
    ];
    const viertel = [BRETTGASSE_FLAECHE, ALLEE_FLAECHE, LABORWEG_FLAECHE, PORTALPLATZ_FLAECHE, LABOR_FLAECHE, BIBLIOTHEK_FLAECHE];
    for (const id of IDS) {
      const daten = auftragMitId(id)!;
      const bau = auftragsBau(welt, daten)!;
      const soll = [...lernPlaetze(daten.mechanik as Lernhandgriff), daten.geber.platz];
      const ist = Object.values(bau.stationen).map((s) => `${s.x}/${s.z}`);
      for (const [x, z] of soll) expect(ist, id).toContain(`${x}/${z}`);
      for (const [station, s] of Object.entries(bau.stationen)) {
        expect(imFeld(s.x, s.z), `${id}/${station}`).toBe(false);
        expect(imGebiet(s.x, s.z), `${id}/${station} im Glockenlauf`).toBe(false);
        // Weder an einem Portal oder Ort noch in einem Stadtviertel.
        for (const o of ORTE) expect(Math.hypot(s.x - o.x, s.z - o.z), `${id}/${station} bei ${o.id}`).toBeGreaterThan(6);
        for (const f of viertel) expect(s.x > f.x0 && s.x < f.x1 && s.z > f.z0 && s.z < f.z1, `${id}/${station} im Viertel`).toBe(false);
        for (const t of welt.teile) if (t.from !== 'strassen') expect(Math.abs(t.pos[0] - s.x) < 1.5 && Math.abs(t.pos[2] - s.z) < 1.5, `${id}/${station} in ${t.from}`).toBe(false);
        for (const [was, x, z] of vorhanden) expect(Math.hypot(s.x - x, s.z - z), `${id}/${station} bei ${was}`).toBeGreaterThan(7);
      }
    }
  });
});
