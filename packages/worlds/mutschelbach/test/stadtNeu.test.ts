import { describe, expect, it } from 'vitest';
import { auftragsBau } from '../src/auftraege';
import { AUFTRAEGE, FEST_AUFTRAEGE, PFERD_AUFTRAEGE } from '../src/auftragsDaten';
import { gasthof } from '../src/gasthof';
import { ankunftVon, ORTE } from '../src/orte';
import { SPAWN } from '../src/spec';
import { SPIELORTE } from '../src/spielorte';
import { mitSpielorten, ortAnkunft, tischMitte } from '../src/spielorte/welt';
import { holeSpielWelt, type Welt } from '../src/welt';
import { Sichttabelle, zelleAn } from '../src/stadtNeu/sicht';
import { FUELLHAUS, raeume } from '../src/stadtNeu/raum';
import { mitNeuerStadt, stadtNeuAn, TORE_NEU } from '../src/stadtNeu/viertel';

const basis = holeSpielWelt();
const neu = mitNeuerStadt(basis, true);
const mitOrten = mitNeuerStadt(mitSpielorten(basis, SPIELORTE), true);

const RASTER = 0.3;
const RADIUS = 0.4;

/** Alle Stellen, die man zu Fuß vom Start aus erreicht (Raster, Stadt und etwas darüber hinaus). */
function erreichbar(welt: Welt, sperre: (x: number, z: number) => boolean = () => false): (x: number, z: number) => boolean {
  const n = Math.round(130 / RASTER);
  const at = (i: number) => (i - n / 2) * RASTER;
  const index = (x: number) => Math.round(x / RASTER + n / 2);
  const da = new Uint8Array((n + 1) * (n + 1));
  const offen = [index(SPAWN[0]), index(SPAWN[1])];
  da[offen[1]! * (n + 1) + offen[0]!] = 1;
  while (offen.length) {
    const k = offen.pop()!;
    const i = offen.pop()!;
    for (const [a, b] of [[i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]] as const) {
      if (a < 0 || b < 0 || a > n || b > n || da[b * (n + 1) + a]) continue;
      if (sperre(at(a), at(b)) || welt.kollision.blockedAt(at(a), at(b), RADIUS, welt.relief.y(at(a), at(b)) + 0.5)) continue;
      da[b * (n + 1) + a] = 1;
      offen.push(a, b);
    }
  }
  // Ein Ziel zählt, wenn eine erreichte Stelle höchstens einen halben Meter daneben liegt.
  return (x, z) => [-1, 0, 1].some((di) => [-1, 0, 1].some((dk) => da[(index(z) + dk) * (n + 1) + index(x) + di] === 1));
}

describe('Stadt neu: Wirtshausviertel', () => {
  it('ohne Schalter bleibt die Welt dieselbe', () => {
    expect(stadtNeuAn('#/welt/mutschelbach?allein=1')).toBe(false);
    expect(stadtNeuAn('#/welt/mutschelbach?stadt=neue')).toBe(false);
    expect(stadtNeuAn('#/welt/mutschelbach?allein=1&stadt=neu')).toBe(true);
    expect(mitNeuerStadt(basis, false)).toBe(basis);
  });

  it('nimmt nur Füllhäuser weg und versetzt nur die Brettgasse', () => {
    const geraeumt = raeume(basis);
    const bleibt = basis.teile.filter((t) => !FUELLHAUS.test(t.from) && t.from !== 'brettgasse-haeuser' && t.from !== 'schachturm');
    const da = new Set(geraeumt.teile.map((t) => JSON.stringify(t)));
    expect(bleibt.filter((t) => !da.has(JSON.stringify(t)))).toEqual([]);
    expect(geraeumt.teile.filter((t) => FUELLHAUS.test(t.from)).every((t) => /^(tree|hedge)/.test(t.model))).toBe(true);
    expect(geraeumt.teile.filter((t) => t.from === 'brettgasse-haeuser').length).toBe(basis.teile.filter((t) => t.from === 'brettgasse-haeuser').length);
    // Fremde Herkunft (etwa von Spielern Gebautes) bleibt, auch an derselben Stelle wie ein Füllhaus.
    const haus = basis.teile.find((t) => FUELLHAUS.test(t.from))!;
    const eigen = { ...haus, from: 'eigenes' };
    expect(raeume({ ...basis, teile: [...basis.teile, eigen] }).teile).toContain(eigen);
  });

  it('alle Orte der Stadt bleiben zu Fuß erreichbar, soweit sie es vorher waren', () => {
    const ziele: [string, number, number][] = [
      ...ORTE.filter((o) => Math.abs(o.x) < 60 && Math.abs(o.z) < 60).map((o) => [o.id, ...ankunftVon(o.id)!] as [string, number, number]),
      ...SPIELORTE.filter((o) => Math.abs(tischMitte(o).x) < 60 && Math.abs(tischMitte(o).z) < 60).map((o) => [`spielort-${o.id}`, ortAnkunft(o).x, ortAnkunft(o).z] as [string, number, number]),
      ...[...AUFTRAEGE, ...FEST_AUFTRAEGE, ...PFERD_AUFTRAEGE].filter((d) => d.id !== 'botschaft').map((d) => [`geber-${d.id}`, d.geber.platz[0], d.geber.platz[1] + 1] as [string, number, number]).filter(([, x, z]) => Math.abs(x) < 57 && Math.abs(z) < 57),
      ...(basis.wegweiser ?? []).filter((s) => Math.abs(s.x) < 57 && Math.abs(s.z) < 57).map((s) => [`schild-${s.id}`, s.x, s.z + 1] as [string, number, number]),
    ];
    const vorher = erreichbar(mitSpielorten(basis, SPIELORTE));
    const nachher = erreichbar(mitOrten);
    expect(ziele.filter(([, x, z]) => vorher(x, z) && !nachher(x, z)).map(([id]) => id)).toEqual([]);
    expect(ziele.filter(([id]) => id.startsWith('tisch-') || id === 'spielort-wirtshaus').every(([, x, z]) => nachher(x, z))).toBe(true);
  });

  it('die Gasse ist nur durch die zwei Torhäuser zu betreten', () => {
    const innen = ankunftVon('tisch-karten-1')!;
    expect(erreichbar(mitOrten)(...innen)).toBe(true);
    const tore = TORE_NEU.filter((t) => t.x === -4.2 || t.x === -53.8);
    const zu = erreichbar(mitOrten, (x, z) => tore.some((t) => Math.abs(x - t.x) < 0.7 && z > t.von - 0.5 && z < t.bis + 0.5));
    expect(zu(...innen)).toBe(false);
  });

  it('die Durchgänge sind geknickt: keine gerade Sicht quer zu den Toren', () => {
    for (const [aussen, innen] of [[TORE_NEU[0]!, TORE_NEU[1]!], [TORE_NEU[2]!, TORE_NEU[3]!]]) {
      // Die innere Wand deckt die ganze Öffnung des äußeren Tors.
      expect(innen!.bis).toBeLessThanOrEqual(aussen!.von);
      expect(innen!.z1).toBeGreaterThanOrEqual(aussen!.bis);
    }
  });

  it('gebaute Orte der Geschichten und Aufträge bleiben, wo sie sind', () => {
    expect(gasthof(neu)?.x).toBe(gasthof(basis)?.x);
    expect(gasthof(neu)?.z).toBe(gasthof(basis)?.z);
    for (const d of [...AUFTRAEGE, ...FEST_AUFTRAEGE, ...PFERD_AUFTRAEGE]) expect(JSON.stringify(auftragsBau(neu, d)), d.id).toBe(JSON.stringify(auftragsBau(basis, d)));
  });

  it('Sichttabelle: in der Gasse fällt Verdecktes weg, Hohes und Nahes bleibt, von oben alles', () => {
    const t = new Sichttabelle(neu.teile);
    const z = zelleAn(-31, 2, -27.5)!;
    expect(z.h).toBe(2.5);
    expect(zelleAn(-31, 5, -27.5)!.h).toBe(5.8);
    expect(zelleAn(-31, 20, -27.5)).toBeNull();
    expect(zelleAn(0, 2, 0)).toBeNull();
    // Niedriges weit hinter der Südzeile ist verdeckt, ein hoher Turm dort nicht.
    expect(t.verdeckt(z, [-34, 0, 15, -30, 1, 19])).toBe(true);
    expect(t.verdeckt(z, [-34, 0, 15, -30, 40, 19])).toBe(false);
    // Unter den Torstürzen sieht man durch: Die Wand dahinter bleibt.
    expect(t.verdeckt(zelleAn(-16, 2.3, -23)!, [-54.1, 0, -39.5, -53.5, 6.2, -24.2])).toBe(false);
    // Die Gasse selbst bleibt.
    expect(t.verdeckt(z, [-48, 0, -29, -44, 1, -26])).toBe(false);
  });
});
