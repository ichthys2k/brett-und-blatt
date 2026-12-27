/* Die Handgriffe der zweiten Welle (#2452): Zahlen, Flugbahnen, Lichtwege und Plätze in der Stadt. */
import { describe, expect, it } from 'vitest';
import { BAG_ERRAND, MIRROR_ERRAND, PRIME_ERRAND, SCALE_ERRAND, SHEEP_ERRAND, STONE_ERRAND } from '../packages/quests/src';
import { auenOrte } from '../packages/worlds/mutschelbach/src/auenOrte';
import { auftragsBau } from '../packages/worlds/mutschelbach/src/auftraege';
import { auftragMitId } from '../packages/worlds/mutschelbach/src/auftragsDaten';
import { imFeld } from '../packages/worlds/mutschelbach/src/feldflur';
import { gatterFuer, HAND_HOEHE, KORB_HOEHE, KORB_ORTE, strahl, wurfBahn, zellenOrt, type Handgriff } from '../packages/worlds/mutschelbach/src/handgriffe';
import { stempelStellen } from '../packages/worlds/mutschelbach/src/stempel';
import { baueWegweiser } from '../packages/worlds/mutschelbach/src/wegweiser';
import { holeSpielWelt } from '../packages/worlds/mutschelbach/src/welt';

const art = <A extends Handgriff['art']>(id: string, a: A): Extract<Handgriff, { art: A }> => {
  const m = auftragMitId(id)!.mechanik;
  if (m.art !== a) throw new Error('falsche Art');
  return m as Extract<Handgriff, { art: A }>;
};

const teiler = (n: number): number => Array.from({ length: n }, (_, i) => i + 1).filter((t) => n % t === 0).length;
const loesungen = (c: typeof BAG_ERRAND): string[] => c.steps.at(-1)!.tasks!.map((t) => t.answer);

describe('Handgriffe der Aufträge', () => {
  it('Werfen: jede Rechnung stimmt, der richtige Korb ist eindeutig', () => {
    const m = art('saeckchen', 'werfen');
    const erg = [6 * 7, 3 + 4 * 5, (3 + 4) * 5, 48 / 6 + 2, 20 - 4 * 3];
    expect(m.runden.map((r) => r.koerbe[r.richtig])).toEqual(erg);
    for (const r of m.runden) expect(new Set(r.koerbe).size).toBe(3);
    expect(loesungen(BAG_ERRAND)).toEqual([String(2 + 3 * 4), String((10 - 4) / 2)]);
  });

  it('Werfen: die Flugbahn endet in jedem Korb', () => {
    for (const [dx, dz] of KORB_ORTE) {
      const bahn = wurfBahn([0, HAND_HOEHE, -0.4], [dx, KORB_HOEHE, dz]);
      const [x, y, z] = bahn.at(-1)!;
      expect(Math.hypot(x - dx, z - dz)).toBeLessThan(0.3);
      expect(Math.abs(y - KORB_HOEHE)).toBeLessThan(0.3);
      expect(Math.max(...bahn.map((p) => p[1]))).toBeGreaterThan(HAND_HOEHE);
    }
  });

  it('Angeln: Fische mit Teil sind genau die Primzahlen', () => {
    const m = art('primfische', 'angeln');
    for (const f of m.fische) {
      expect(!!f.teil, String(f.zahl)).toBe(teiler(f.zahl) === 2);
      const gleich = /^\d+ = (\d+) · (\d+)$/.exec(f.warum);
      if (gleich) expect(Number(gleich[1]) * Number(gleich[2])).toBe(f.zahl);
    }
    expect(loesungen(PRIME_ERRAND)).toEqual(['2', '41']);
    expect([teiler(1), teiler(2), teiler(39), teiler(41), teiler(49)]).toEqual([1, 2, 4, 2, 3]);
  });

  it('Waage: jede Aufgabe ist mit den Gewichten lösbar', () => {
    for (const r of art('paketwaage', 'wiegen').runden) {
      expect((r.pakete * r.paket + r.dazu) % 50).toBe(0);
      expect(r.wahl).toContain(r.paket);
      expect(new Set(r.wahl).size).toBe(3);
    }
    expect(loesungen(SCALE_ERRAND)).toEqual([String(24 / 3), String(400 - 150), String((17 - 5) / 2)]);
  });

  it('Steine: Aufschrift und Wert passen, alle verschieden', () => {
    const m = art('zahlensteine', 'trittsteine');
    for (const s of m.steine) {
      const [z, n] = s.schild.replace(',', '.').split('/').map(Number);
      expect(n ? z! / n : z, s.schild).toBe(s.wert);
    }
    expect(new Set(m.steine.map((s) => s.wert)).size).toBe(m.steine.length);
    expect(loesungen(STONE_ERRAND)).toEqual(['a', '0,75', 'b']);
  });

  it('Spiegel: am Anfang dunkel, jede Laterne ist erreichbar, das Licht läuft nur rechtwinklig', () => {
    const m = art('lichtspiegel', 'spiegel');
    expect(strahl(m).trifft).toBeNull();
    const ids = m.spiegel.map((s) => s.id);
    const alle = ids.reduce<string[][]>((l, x) => [...l, ...l.map((t) => [...t, x])], [[]]);
    for (const f of m.fenster) expect(alle.some((t) => strahl(m, t).trifft === f.teil), f.teil).toBe(true);
    for (const t of alle) {
      const { weg } = strahl(m, t);
      expect(weg.length).toBeLessThan(20);
      weg.slice(1).forEach(([c, r], i) => expect(Math.abs(c - weg[i]![0]) + Math.abs(r - weg[i]![1])).toBe(1));
    }
    expect(loesungen(MIRROR_ERRAND)).toEqual(['gerade', '90', '30']);
  });

  it('Schafe: jedes passt in genau ein Gatter', () => {
    const m = art('schafgatter', 'huetten');
    for (const t of m.tiere) {
      expect(m.gatter.filter((g) => t.zahl % g.teiler === 0), String(t.zahl)).toHaveLength(1);
      expect(gatterFuer(m, t.zahl)).not.toBeNull();
      expect(t.teil).toBe(`schaf${t.zahl}`);
    }
    expect([111 % 3, 502 % 5, 520 % 5, 253 % 5]).toEqual([0, 2, 0, 3]);
    expect(loesungen(SHEEP_ERRAND)).toEqual(['ja', '520', '0']);
  });

  it('die Stellen stehen genau am Wunschplatz, nichts muss ausweichen', () => {
    const welt = holeSpielWelt();
    const soll: [string, [string, readonly [number, number]][]][] = [];
    const werfen = art('saeckchen', 'werfen');
    soll.push(['saeckchen', [['linie', werfen.linie.platz]]]);
    soll.push(['paketwaage', [['balken', art('paketwaage', 'wiegen').waage.platz]]]);
    soll.push(['zahlensteine', art('zahlensteine', 'trittsteine').steine.map((s) => [s.teil, s.platz])]);
    const sp = art('lichtspiegel', 'spiegel');
    soll.push(['lichtspiegel', sp.spiegel.map((s) => [s.id, zellenOrt(sp.ursprung, sp.zelle, s.zelle)])]);
    const h = art('schafgatter', 'huetten');
    soll.push(['schafgatter', [...h.tiere.map((t): [string, readonly [number, number]] => [t.teil, t.platz]), ...h.gatter.map((g): [string, readonly [number, number]] => [g.id, g.platz])]]);
    for (const [id, stellen] of soll) {
      const daten = auftragMitId(id)!;
      const bau = auftragsBau(welt, daten)!;
      for (const [station, [x, z]] of [...stellen, ['geber', daten.geber.platz] as const]) {
        expect([bau.stationen[station]!.x, bau.stationen[station]!.z], `${id}/${station}`).toEqual([x, z]);
      }
    }
    expect(auftragsBau(welt, auftragMitId('primfische')!)).not.toBeNull();
  });

  it('nichts Vorhandenes wird zugestellt: Abstand zu Wegweisern, Auen-Orten, Stempeln und Feldflur', () => {
    const welt = holeSpielWelt();
    const vorhanden: [string, number, number][] = [
      ...baueWegweiser(welt, welt.relief.y).blocker.map((b): [string, number, number] => ['Wegweiser', (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2]),
      ...auenOrte(welt).orte.map((o): [string, number, number] => [o.id, o.x, o.z]),
      ...stempelStellen(welt).map((s): [string, number, number] => ['Stempel', s.x, s.z]),
    ];
    for (const id of ['saeckchen', 'primfische', 'paketwaage', 'zahlensteine', 'lichtspiegel', 'schafgatter']) {
      for (const [station, s] of Object.entries(auftragsBau(welt, auftragMitId(id)!)!.stationen)) {
        expect(imFeld(s.x, s.z), `${id}/${station}`).toBe(false);
        for (const [was, x, z] of vorhanden) expect(Math.hypot(s.x - x, s.z - z), `${id}/${station} bei ${was}`).toBeGreaterThan(7);
      }
    }
  });
});
