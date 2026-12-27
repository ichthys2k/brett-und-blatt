/* Die Aufträge in der Hochalb (#2452): Zahlen, Himmelsrichtungen und Plätze im steilen Gelände. */
import { describe, expect, it } from 'vitest';
import { CAIRN_ERRAND, ERRAND_CHAPTERS_5, SUMMIT_ERRAND, WEATHER_ERRAND } from '../packages/quests/src';
import { MUTSCHELBACH_TRAVEL_TARGETS } from '../packages/online/src';
import { AUFTRAG_REICHWEITE, GEBER, auftragsBau } from '../packages/worlds/mutschelbach/src/auftraege';
import { AUFTRAEGE, auftragMitId } from '../packages/worlds/mutschelbach/src/auftragsDaten';
import { standHoehe } from '../packages/worlds/mutschelbach/src/bruecke';
import { PLAETZE, hochalbZinnen } from '../packages/worlds/mutschelbach/src/gebirge';
import { HORST_REICHWEITE, greifHorste } from '../packages/worlds/mutschelbach/src/greifen';
import { schlittenBahn } from '../packages/worlds/mutschelbach/src/relief';
import { seedNumber } from '../packages/worlds/mutschelbach/src/rng';
import { BERG, TAL, trasse } from '../packages/worlds/mutschelbach/src/schlitten/gondel';
import { WELT_SEED } from '../packages/worlds/mutschelbach/src/spec';
import { holeSpielWelt } from '../packages/worlds/mutschelbach/src/welt';
import { FernKacheln } from '../packages/worlds/mutschelbach/src/fernKacheln';
import { ABSCHNITT } from '../packages/worlds/mutschelbach/src/physik';

const welt = holeSpielWelt();
const IDS = ERRAND_CHAPTERS_5.map((c) => c.id);
const bauten = IDS.map((id) => ({ id, daten: auftragMitId(id)!, bau: auftragsBau(welt, auftragMitId(id)!)! }));

/** Zu Fuß erreichbar: Flutfüllung in halben Metern mit dem Gehen der Welt (Hindernisse und Steigung). */
function erreichbar(von: readonly [number, number], ziele: readonly { x: number; z: number }[], weite = 60): boolean[] {
  const offen: [number, number][] = [[0, 0]];
  const gesehen = new Set(['0,0']);
  const offenZiele = ziele.map(() => false);
  while (offen.length && offenZiele.includes(false)) {
    const [i, k] = offen.shift()!;
    const [x, z] = [von[0] + i * 0.5, von[1] + k * 0.5];
    ziele.forEach((t, n) => (offenZiele[n] ||= Math.hypot(t.x - x, t.z - z) < AUFTRAG_REICHWEITE * 0.7));
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const key = `${i + a},${k + b}`;
      if (gesehen.has(key) || Math.hypot(i + a, k + b) * 0.5 > weite) continue;
      const [nx, nz] = welt.gehe(x, z, a * 0.5, b * 0.5, 0.3);
      // Bergauf ist der Schritt kürzer; stehen bleibt man nur vor Hindernissen und zu steilen Hängen.
      if (Math.hypot(nx - x, nz - z) < 0.05) continue;
      gesehen.add(key);
      offen.push([i + a, k + b]);
    }
  }
  return offenZiele;
}

describe('Aufträge in der Hochalb', () => {
  it('die Längen der Steinmännchen sind richtig umgerechnet und eindeutig', () => {
    const m = auftragMitId('steinmaennchen')!.mechanik;
    if (m.art !== 'stapeln') throw new Error('falsche Art');
    const mm = (text: string): number => {
      if (text === '1 m 2 cm') return 1020;
      const [, z, e] = /^([\d,/]+) (m|dm|cm|mm)$/.exec(text)!;
      const [a, b] = z!.split('/');
      const zahl = b ? Number(a) / Number(b) : Number(z!.replace(',', '.'));
      return Math.round(zahl * { m: 1000, dm: 100, cm: 10, mm: 1 }[e as 'm']);
    };
    for (const r of m.runden) {
      for (const s of r.steine) expect(mm(s.text), s.text).toBe(s.mm);
      expect(new Set(r.steine.map((s) => s.mm)).size).toBe(r.steine.length);
    }
    expect(130 - 10).toBe(120);
    expect((12 / 100) * 500).toBe(60);
    expect([20 / 200, 30 / 300, 15 / 100].indexOf(0.15)).toBe(2);
    expect(CAIRN_ERRAND.steps.at(-1)!.tasks!.map((t) => t.answer)).toEqual(['120', '60', 'c']);
  });

  it('das Fernrohr zeigt wirklich zu Stadt und Gipfeln', () => {
    const { daten, bau } = bauten.find((b) => b.id === 'gipfelblick')!;
    const m = daten.mechanik;
    if (m.art !== 'peilen') throw new Error('falsche Art');
    const p = bau.stationen[m.fernrohr.id]!;
    for (const r of m.runden) {
      const grad = ((Math.atan2(r.schau[0] - p.x, -(r.schau[1] - p.z)) * 180) / Math.PI + 360) % 360;
      expect(Math.abs(((grad - r.richtung * 45 + 540) % 360) - 180), r.teil).toBeLessThan(22.5);
    }
    expect(m.runden.map((r) => r.richtung)).toEqual([1, 3, 5]);
    expect(SUMMIT_ERRAND.steps.at(-1)!.tasks!.map((t) => t.answer)).toEqual(['westen', 'sueden', 'sw']);
  });

  it('die Temperaturen folgen der Faustregel', () => {
    const m = auftragMitId('wetterfrosch')!.mechanik;
    if (m.art !== 'thermo') throw new Error('falsche Art');
    for (const p of m.posten) expect(p.grad, p.teil).toBe(20 - ((p.hoehe - 500) / 1000) * 6);
    expect(20 - 3.5 * 6).toBe(-1);
    expect(2 * 6).toBe(12);
    expect(WEATHER_ERRAND.steps.at(-1)!.tasks!.map((t) => t.answer)).toEqual(['minus', '12', 'kalt']);
  });

  it('jede Stelle steht am Wunschplatz, eben und frei von Gondel, Schlittenbahn, Horst und Fels', () => {
    const bahn = schlittenBahn();
    const stuetzen = trasse(welt.relief.y).punkte;
    const horste = greifHorste(welt);
    expect(horste.map((h) => h.id)).toContain('mutschelhorn');
    const zinnen = hochalbZinnen(seedNumber(WELT_SEED), welt.relief.y, 66);
    const alle: { wer: string; x: number; z: number }[] = [];
    for (const { id, daten, bau } of bauten) {
      for (const [station, s] of Object.entries(bau.stationen)) {
        const wer = `${id}/${station}`;
        // Auch der Saum um die kleine Bergstation ist noch flach.
        expect(PLAETZE.some((p) => Math.hypot(p.x - s.x, p.z - s.z) <= p.r * 1.5), `${wer} auf keinem ebenen Platz`).toBe(true);
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          expect(Math.abs(standHoehe(welt.relief, s.x + dx, s.z + dz) - s.y), `${wer} steil`).toBeLessThan(0.6);
        }
        expect(Math.min(...bahn.punkte.map((q) => Math.hypot(q.x - s.x, q.z - s.z))), `${wer} an der Schlittenbahn`).toBeGreaterThan(10);
        // Am Gipfel reicht der Schneewall der Bahn rund 12 m weit und würde Stelle und Kamera zudecken.
        if (s.y > 390) expect(Math.min(...bahn.punkte.map((q) => Math.hypot(q.x - s.x, q.z - s.z))), `${wer} im Schneewall`).toBeGreaterThan(13.5);
        for (const [gx, gz] of [TAL, BERG]) expect(Math.hypot(s.x - gx, s.z - gz), `${wer} an der Gondel`).toBeGreaterThan(16);
        for (const q of stuetzen) expect(Math.hypot(s.x - q.x, s.z - q.z), `${wer} an einer Stütze`).toBeGreaterThan(6);
        for (const h of horste) expect(Math.hypot(s.x - h.x, s.z - h.z), `${wer} am Horst`).toBeGreaterThan(HORST_REICHWEITE + AUFTRAG_REICHWEITE + 1);
        for (const z of zinnen) expect(Math.hypot(s.x - z.x, s.z - z.z), `${wer} im Fels`).toBeGreaterThan(z.breite / 2 + 2);
        for (const t of welt.teile) expect(Math.abs(t.pos[0] - s.x) < 1.2 && Math.abs(t.pos[2] - s.z) < 1.2 && Math.abs(t.pos[1] - s.y) < 2.5, `${wer} in ${t.from}`).toBe(false);
        // Auch kein anderer Auftrag steht darauf.
        for (const a of alle) if (!a.wer.startsWith(`${id}/`)) expect(Math.hypot(a.x - s.x, a.z - s.z), `${wer} bei ${a.wer}`).toBeGreaterThan(3.5);
        alle.push({ wer, x: s.x, z: s.z });
      }
      const geber = bau.stationen[GEBER]!;
      expect([geber.x, geber.z], id).toEqual([...daten.geber.platz]);
    }
    for (const { id, daten, bau } of bauten) {
      const m = daten.mechanik;
      const soll = m.art === 'stapeln' ? [...m.bloecke, m.turm.platz] : m.art === 'peilen' ? [m.fernrohr.platz] : m.art === 'thermo' ? m.posten.map((p) => p.platz) : m.art === 'sortieren' ? [...m.dinge, ...m.ziele].map((d) => d.platz) : m.art === 'bestimmen' ? m.funde.map((f) => f.platz) : [];
      const ist = Object.values(bau.stationen).map((s) => `${s.x}/${s.z}`);
      for (const [x, z] of soll) expect(ist, id).toContain(`${x}/${z}`);
    }
  });

  it('kein Felsbrocken der Streuung verdeckt eine Stelle', () => {
    const kacheln = new FernKacheln(welt);
    for (const { id, daten, bau } of bauten) {
      const punkte = [
        { wer: `${id}/ankunft`, x: daten.ankunft[0], z: daten.ankunft[1] },
        ...Object.entries(bau.stationen).map(([wer, s]) => ({ wer: `${id}/${wer}`, x: s.x, z: s.z })),
      ];
      for (const { wer, x, z } of punkte) {
        for (const a of [-1, 0, 1]) {
          for (const b of [-1, 0, 1]) {
            const k = kacheln.at(Math.floor(x / ABSCHNITT) + a, Math.floor(z / ABSCHNITT) + b);
            for (const t of [...(k?.gross ?? []), ...(k?.klein ?? [])]) {
              if (!/^(rock|stone)_/.test(t.model)) continue;
              const groesse = typeof t.scale === 'number' ? t.scale : 1;
              expect(Math.hypot(t.pos[0] - x, t.pos[2] - z), `${wer} unter ${t.model}`).toBeGreaterThan(groesse * 0.8 + 1);
            }
          }
        }
      }
    }
  });

  it('von der Ankunft aus sind alle Stellen zu Fuß erreichbar', () => {
    for (const { id, daten, bau } of bauten) {
      const [x, z] = daten.ankunft;
      expect(welt.kollision.blockedAt(x, z, 0.4, welt.relief.y(x, z)), id).toBe(false);
      const stellen = Object.entries(bau.stationen);
      // Die drei Messstellen liegen weit auseinander: Jede wird einzeln von ihrem Ankunftsort aus geprüft.
      if (daten.mechanik.art === 'thermo') continue;
      const ok = erreichbar([x, z], stellen.map(([, s]) => s));
      expect(stellen.filter((_, i) => !ok[i]).map(([n]) => n), id).toEqual([]);
    }
  });

  it('Messstellen: von Talstation und Bergstation der Gondel und auf den Wegen zur Passhöhe', () => {
    const { bau } = bauten.find((b) => b.id === 'wetterfrosch')!;
    // Vor den Gondelstationen steigt man aus.
    expect(erreichbar([TAL[0] - 6, TAL[1] - 4], [bau.stationen['mess-tal']!, bau.stationen[GEBER]!], 70)).toEqual([true, true]);
    expect(erreichbar([BERG[0] - 6, BERG[1] - 4], [bau.stationen['mess-gipfel']!], 70)).toEqual([true]);
    const pass = PLAETZE.find((p) => p.name === 'Passhöhe')!;
    expect(erreichbar([pass.x, pass.z], [bau.stationen['mess-pass']!])).toEqual([true]);
  });

  it('die Schnellreise nimmt auch ein gemeinsamer Raum an', () => {
    for (const { daten } of bauten) {
      const [x, z] = daten.ankunft;
      const y = welt.relief.y(x, z);
      expect(MUTSCHELBACH_TRAVEL_TARGETS.some((t) => Math.hypot(t[0] - x, t[1] - y, t[2] - z) < 6), daten.id).toBe(true);
    }
    expect(AUFTRAEGE.length).toBeGreaterThanOrEqual(30);
  });
});
