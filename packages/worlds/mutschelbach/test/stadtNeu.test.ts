import { describe, expect, it } from 'vitest';
import { MUTSCHELBACH_TRAVEL_TARGETS } from '../../../online/src/mutschelbach';
import { auftragsBau } from '../src/auftraege';
import { feldHoehe, freieParzellen, PARZELLEN } from '../src/feldflur';
import { AUFTRAEGE, FEST_AUFTRAEGE, PFERD_AUFTRAEGE } from '../src/auftragsDaten';
import { gasthof } from '../src/gasthof';
import { ankunftVon, ORTE } from '../src/orte';
import { SPAWN } from '../src/spec';
import { SPIELORTE } from '../src/spielorte';
import { mitSpielorten, ortAnkunft, tischMitte } from '../src/spielorte/welt';
import { holeSpielWelt, type Welt } from '../src/welt';
import { Sichttabelle, zelleAn } from '../src/stadtNeu/sicht';
import { FUELLHAUS, raeume } from '../src/stadtNeu/raum';
import { freizuhalten, mitNeuerStadt, stadtNeuAn, TORE_NEU } from '../src/stadtNeu/viertel';
import { NEUE_HAEUSER } from '../src/stadtNeu/haeuser';
import { inDerStrasse, laengsBlick, SPREUERHOF } from '../src/stadtNeu/spreuerhof';
import { glockenOrt } from '../src/glocke';
import { neuerBoden } from '../src/stadtNeu/boden';
import { hausNetz } from '../src/stadtNeu/hausNetz';
import { inMauer, KIRCHBERG, NEUE_TORE, QUARTIERE, viertelName } from '../src/stadtNeu/plan';
import { TOR_PFOSTEN } from '../src/stadtNeu/pfosten';
import { ohneNeueStadt } from '../src/stadtNeu/an';
import { kartenEintraege } from '../src/karte/namen';
import { TOR_MASSE, bauTor, bauZeiger, deutscheZeit } from '../src/tor/bauen';
import { mauerFlaechen, NEUE_GEBIETE, neueViertelEintraege } from '../src/stadtNeu/karte';

const basis = holeSpielWelt();
const neu = mitNeuerStadt(basis, true);
const mitOrten = mitNeuerStadt(mitSpielorten(basis, SPIELORTE), true);

const RASTER = 0.3;
/** Der Boden in der Mauer ist unter dem Schalter eben: Höhen zählen beim Vergleich nicht. */
const ohneHoehe = (wert: unknown): string => JSON.stringify(wert, (k, v) => (k === 'y' ? undefined : v));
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

describe('Stadt neu: Feldflur vor der Südmauer', () => {
  it('hat alle 64 Parzellen frei, auch wo das Gelände nach Süden ansteigt', () => {
    expect(freieParzellen(neu)).toHaveLength(64);
    for (const p of PARZELLEN) expect(Math.abs(feldHoehe(neu, p.x, p.z))).toBeLessThan(5);
  });
});

describe('Stadt neu: Wirtshausviertel', () => {
  it('die neue Stadt ist Standard, nur `stadt=alt` lässt die Welt dieselbe', () => {
    expect(stadtNeuAn('')).toBe(true);
    expect(stadtNeuAn('#/welt/mutschelbach?allein=1')).toBe(true);
    expect(stadtNeuAn('#/welt/mutschelbach?allein=1&stadt=neu')).toBe(true);
    expect(stadtNeuAn('#/welt/mutschelbach?stadt=alte')).toBe(true);
    expect(stadtNeuAn('#/welt/mutschelbach?stadt=alt')).toBe(false);
    expect(stadtNeuAn('#/welt/mutschelbach?allein=1&stadt=alt&pferd=0')).toBe(false);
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
      ...(basis.wegweiser ?? []).filter((s) => Math.abs(s.x) < 57 && Math.abs(s.z) < 57).map((s) => [`schild-${s.id}`, ...(s.boden ?? [s.x, s.z + 1])] as [string, number, number]),
    ];
    const vorher = erreichbar(mitSpielorten(basis, SPIELORTE));
    const nachher = erreichbar(mitOrten);
    expect(ziele.filter(([, x, z]) => vorher(x, z) && !nachher(x, z)).map(([id]) => id)).toEqual([]);
    expect(ziele.filter(([id]) => id.startsWith('tisch-') || id === 'spielort-wirtshaus').every(([, x, z]) => nachher(x, z))).toBe(true);
  });

  it('die Spreuerhofstraße: auch schräg angesteuert kommt man durch und bleibt nirgends hängen', () => {
    const { mitte, z0, z1 } = SPREUERHOF;
    for (const [x, winkel] of [[mitte, 0], [mitte - 0.15, 0.2], [mitte + 0.15, -0.2], [mitte, 0.15], [mitte, -0.15], [mitte - 0.8, 0.6], [mitte + 0.8, -0.6]] as const) {
      // Nach Norden hinein und wieder zurück nach Süden.
      for (const [start, richtung, fertig] of [[z1 + 0.6, -1, (z: number) => z < z0 - 0.4], [z0 - 0.6, 1, (z: number) => z > z1 + 0.4]] as const) {
        let p: [number, number] = [x, start];
        for (let i = 0; i < 400 && !fertig(p[1]); i += 1) p = mitOrten.gehe(p[0], p[1], Math.sin(winkel) * 0.07, richtung * Math.cos(winkel) * 0.07, RADIUS);
        expect(fertig(p[1]), `x=${x} winkel=${winkel} richtung=${richtung} bei ${p}`).toBe(true);
      }
    }
    // Quer zur Straße geschaut, dreht sich die Kamera zurück in die Längsrichtung.
    let yaw = Math.PI / 2 + 0.2;
    for (let i = 0; i < 120; i += 1) yaw = laengsBlick(yaw, 1 / 60);
    expect(yaw).toBeCloseTo(Math.PI, 3);
    expect(inDerStrasse(mitte, (z0 + z1) / 2)).toBe(true);
    expect(mitOrten.wegweiser?.some((t) => t.text === 'Spreuerhofstraße')).toBe(true);
    expect(mitOrten.teile.some((t) => t.from === 'brettgasse-haeuser' && t.model === 'wall-wood-block')).toBe(true);
  });

  it('die Gasse ist nur durch die zwei Torhäuser und die Spreuerhofstraße zu betreten', () => {
    const innen = ankunftVon('tisch-karten-1')!;
    expect(erreichbar(mitOrten)(...innen)).toBe(true);
    const tore = TORE_NEU.filter((t) => t.x === -4.2 || t.x === -53.8);
    const zu = erreichbar(mitOrten, (x, z) => tore.some((t) => Math.abs(x - t.x) < 0.7 && z > t.von - 0.5 && z < t.bis + 0.5) || (Math.abs(x - SPREUERHOF.mitte) < 0.6 && z > SPREUERHOF.z0 && z < SPREUERHOF.z1));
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
    // „Ernte“ liegt auf der neuen Ostmauer: Zwei Beete rücken um etwa einen Meter zur Seite.
    // „Stadtpost“: Ohne die Marktstände liegen zwei Briefe wieder auf ihrem Wunschplatz.
    const post = auftragsBau(neu, AUFTRAEGE.find((a) => a.id === 'stadtpost')!)!.stationen;
    for (const id of ['dachsin', 'kauz']) expect(post[id]?.z, id).toBe(10.8);
    for (const d of [...AUFTRAEGE, ...FEST_AUFTRAEGE, ...PFERD_AUFTRAEGE].filter((a) => a.id !== 'ernte' && a.id !== 'stadtpost')) expect(ohneHoehe(auftragsBau(neu, d)), d.id).toBe(ohneHoehe(auftragsBau(basis, d)));
  });

  it('Sichttabelle: in der Gasse fällt Verdecktes weg, Hohes und Nahes bleibt, von oben alles', () => {
    const t = new Sichttabelle(neu.teile, neu.zeilenHaeuser);
    const z = zelleAn(-31, 2, -27.5)!;
    expect(z.h).toBe(2.5);
    expect(zelleAn(-31, 5, -27.5)!.h).toBe(5.8);
    expect(zelleAn(-31, 20, -27.5)).toBeNull();
    expect(zelleAn(130, 2, 0)).toBeNull();
    // Niedriges weit hinter der Südzeile ist verdeckt, ein hoher Turm dort nicht.
    expect(t.verdeckt(z, [-34, 0, 15, -30, 1, 19])).toBe(true);
    expect(t.verdeckt(z, [-34, 0, 15, -30, 40, 19])).toBe(false);
    // Unter den Torstürzen sieht man durch: Die Wand dahinter bleibt.
    expect(t.verdeckt(zelleAn(-16, 2.3, -23)!, [-54.1, 0, -39.5, -53.5, 6.2, -24.2])).toBe(false);
    // Durch die Spreuerhofstraße gesehen bleibt auch Fernes dahinter.
    const vor = zelleAn(SPREUERHOF.mitte, 2, SPREUERHOF.z1 + 3)!;
    expect(t.verdeckt(vor, [SPREUERHOF.mitte - 0.5, 0, -52, SPREUERHOF.mitte + 0.5, 1, -51])).toBe(false);
    // Die Gasse selbst bleibt.
    expect(t.verdeckt(z, [-48, 0, -29, -44, 1, -26])).toBe(false);
  });
});

/** Zu Fuß über die ganze neue Stadt und etwas davor: Hindernisse und zu steile Stufen zählen. */
function weit(welt: Welt): (x: number, z: number) => boolean {
  const [x0, z0, breit, hoch] = [-140, -135, 320, 270];
  const s = 0.35;
  const [nx, nz] = [Math.round(breit / s), Math.round(hoch / s)];
  const da = new Uint8Array((nx + 1) * (nz + 1));
  const ix = (x: number) => Math.round((x - x0) / s);
  const iz = (z: number) => Math.round((z - z0) / s);
  const offen = [ix(SPAWN[0]), iz(SPAWN[1])];
  da[offen[1]! * (nx + 1) + offen[0]!] = 1;
  while (offen.length) {
    const k = offen.pop()!;
    const i = offen.pop()!;
    const hier = welt.relief.y(x0 + i * s, z0 + k * s);
    for (const [a, b] of [[i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]] as const) {
      if (a < 0 || b < 0 || a > nx || b > nz || da[b * (nx + 1) + a]) continue;
      const [x, z] = [x0 + a * s, z0 + b * s];
      const y = welt.relief.y(x, z);
      if (y - hier > s || welt.kollision.blockedAt(x, z, RADIUS, y + 0.5)) continue;
      da[b * (nx + 1) + a] = 1;
      offen.push(a, b);
    }
  }
  return (x, z) => [-1, 0, 1].some((di) => [-1, 0, 1].some((dk) => da[(iz(z) + dk) * (nx + 1) + ix(x) + di] === 1));
}

describe('Stadt neu: Mauer, Viertel und Kirchberg', () => {
  const da = weit(mitOrten);
  const vorher = weit(mitSpielorten(basis, SPIELORTE));

  it('alle sieben Viertel, alle Tore und die Reiseziele sind zu Fuß erreichbar', () => {
    for (const q of QUARTIERE) expect(da(q.ziel[0], q.ziel[1]), q.id).toBe(true);
    const davor = { n: [0, -6], s: [0, 6], o: [6, 0], w: [-6, 0] } as const;
    for (const t of NEUE_TORE) expect(da(t.x + davor[t.seite][0], t.z + davor[t.seite][1]), t.id).toBe(true);
    const ziele = MUTSCHELBACH_TRAVEL_TARGETS.filter(([x, , z]) => x > -125 && x < 170 && Math.abs(z) < 125);
    expect(ziele.filter(([x, , z]) => vorher(x, z) && !da(x, z))).toEqual([]);
  });

  it('die Marienkirche und die alte Mauer sind weg, der Kirchberg ist leer', () => {
    for (const from of ['marienkirche', 'stadtmauer']) expect(neu.teile.some((t) => t.from === from), from).toBe(false);
    const { x0, x1, z0, z1, hoch } = KIRCHBERG;
    expect(neu.blocker.filter((q) => q.x0 < x1 - 0.5 && q.x1 > x0 + 0.5 && q.z0 < z1 - 0.5 && q.z1 > z0 + 0.5)).toEqual([]);
    expect(neu.relief.y((x0 + x1) / 2, (z0 + z1) / 2)).toBe(hoch);
  });

  it('innerhalb der Mauer ist der Boden eben, außen weit weg unverändert', () => {
    const boden = neuerBoden(basis.relief);
    expect(boden.y(-100, 80)).toBe(0);
    expect(inMauer(-100, 80)).toBe(true);
    expect(boden.y(-400, 300)).toBe(basis.relief.y(-400, 300));
  });

  it('die Zeilenhäuser sind sparsam: keine Kenney-Teile, je Haus unter 200 Dreiecke, fest als Hindernis', () => {
    const haeuser = neu.zeilenHaeuser!;
    // Ob die Liste in `haeuser.ts` noch zum Plan passt, prüft `stadtNeuHaeuser.test.ts`.
    expect(haeuser).toBe(NEUE_HAEUSER);
    expect(haeuser.length).toBeGreaterThan(40);
    haeuser.forEach((h, i) => {
      expect(hausNetz(h, i).p.length / 9).toBeLessThan(200);
      expect(neu.kollision.blockedAt(h.cx, h.cz, RADIUS, 0.5)).toBe(true);
    });
    expect(neu.teile.filter((t) => t.from === 'stadtneu-zeile' && t.model !== 'wall')).toEqual([]);
  });

  it('Wegweiser ziehen an die neuen Tore, und die Ortsanzeige kennt die neuen Viertel', () => {
    for (const [id, [x, z]] of Object.entries(TOR_PFOSTEN)) {
      const stand = mitOrten.wegweiser!.find((s) => s.id === `pfosten-${id}-0`)!.boden!;
      expect(Math.hypot(stand[0] - x, stand[1] - z), id).toBeLessThan(8);
      expect(mitOrten.wegweiser!.filter((s) => s.id === `pfosten-${id}-0`)).toHaveLength(1);
    }
    for (const q of QUARTIERE) expect(viertelName(q.ziel[0], q.ziel[1]), q.id).toBe(q.name);
    expect(viertelName(300, 0)).toBeNull();
  });

  it('die Glockengeschichte findet ihre Stellen am Glockenturm', () => {
    expect(glockenOrt(neu)?.stationen.turm).toEqual(glockenOrt(basis)?.stationen.turm);
    expect(neu.teile.some((t) => t.from === 'stadtneu-glockenturm')).toBe(true);
  });

  it('auf dem Gerät wird in der neuen Stadt nicht gegraben', () => {
    const ort = { mayChange: (_x: number, _z: number) => true };
    expect(ohneNeueStadt(ort, 2, false)).toBe(ort);
    expect(ohneNeueStadt(ort, 2, true).mayChange(10, 10)).toBe(false);
    expect(ohneNeueStadt(ort, 2, true).mayChange(400, 10)).toBe(true);
  });
});

describe('Stadt neu: Karten und Portalplatz', () => {
  it('die Karten zeigen die sieben Viertel und den Mauerring mit offenen Toren', () => {
    const namen = neueViertelEintraege(kartenEintraege(neu)).filter((e) => e.art === 'viertel').map((e) => e.name);
    expect(namen).toEqual(QUARTIERE.map((q) => q.name));
    const in_ = (x: number, z: number, name: string) => NEUE_GEBIETE.some((g) => g.name === name && x >= g.x0 && x <= g.x1 && z >= g.z0 && z <= g.z1);
    for (const q of QUARTIERE) expect(in_(q.ziel[0], q.ziel[1], q.name), q.id).toBe(true);
    const mauer = mauerFlaechen().filter((g) => g.name === 'Stadtmauer');
    for (const t of NEUE_TORE) expect(mauer.some((g) => t.x >= g.x0 && t.x <= g.x1 && t.z >= g.z0 && t.z <= g.z1), t.id).toBe(false);
    expect(mauer.some((g) => g.x0 <= -115 && g.x1 >= -115 && g.z0 <= 0 && g.z1 >= 0)).toBe(true);
  });

  /** Trifft die Sichtlinie in Augenhöhe auf etwas Festes? */
  const verdeckt = (ax: number, az: number, bx: number, bz: number): boolean => {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.2);
    return Array.from({ length: n + 1 }, (_, i) => i / n).some((t) => mitOrten.kollision.blockedAt(ax + (bx - ax) * t, az + (bz - az) * t, 0.01, 2.4));
  };

  it('am Portalplatz sieht man nicht gerade durch die unterbrochenen Zeilen', () => {
    for (let x = 16; x <= 27; x += 0.5) expect(verdeckt(x, 16, x, 75), `nach Süden bei x=${x}`).toBe(true);
    // Von West nach Ost, bis auf den Weg zum Ostbahnhof.
    for (let z = 16; z <= 56; z += 0.5) if (z < 40 || z > 46) expect(verdeckt(20, z, 68, z), `nach Osten bei z=${z}`).toBe(true);
  });

  it('die Riegel sperren nichts ab: Portale, Wege und Tore bleiben erreichbar', () => {
    const da = weit(mitOrten);
    for (const o of ORTE.filter((q) => q.art === 'portal' && inMauer(q.x, q.z))) expect(da(...ankunftVon(o.id)!), o.id).toBe(true);
    for (const [x, z] of [[62, 12], [62, 43], [68, 28], [56, 28], [20, 53], [20, 64], [6, 64], [9.5, 57.5], [62, 66], [112, 43]] as const) expect(da(x, z), `${x},${z}`).toBe(true);
  });
});

describe('Stadt neu: Tübinger Tor', () => {
  const tor = NEUE_TORE.find((t) => t.id === 'tuebinger-tor')!;
  const zu = (dx: number, y = 0.5) => neu.kollision.blockedAt(tor.x + dx, tor.z, RADIUS, y);

  it('ist ein eigenes Bauwerk mit drei offenen Durchgängen zwischen festen Pfeilern', () => {
    expect(neu.teile.some((t) => t.from === tor.id)).toBe(false);
    for (const dx of [0, -TOR_MASSE.tuerMitte, TOR_MASSE.tuerMitte]) expect(zu(dx), `${dx}`).toBe(false);
    for (const dx of [-3.6, 3.6, -5.4, 5.4, -9.9, 9.9]) expect(zu(dx), `${dx}`).toBe(true);
    // Über dem Durchgang hängt der Turm: Davor bleibt die Kamera.
    expect(zu(0, 8)).toBe(true);
  });

  it('bleibt sparsam und über dem Boden', () => {
    const netz = bauTor(tor.x, tor.z);
    expect(netz.dreiecke).toBeLessThan(14_000);
    expect(netz.p.every(Number.isFinite)).toBe(true);
    expect(Math.min(...netz.p.filter((_, i) => i % 3 === 1))).toBeGreaterThan(-0.1);
  });

  it('die Uhren gehen nach deutscher Zeit, auch in der Sommerzeit', () => {
    expect(deutscheZeit(Date.UTC(2027, 0, 1, 15, 32))).toEqual({ stunde: 16, minute: 32 });
    expect(deutscheZeit(Date.UTC(2027, 6, 1, 22, 5))).toEqual({ stunde: 0, minute: 5 });
  });

  it('die Zeiger drehen sich mit der Zeit und bleiben an den Zifferblättern', () => {
    const drei = bauZeiger(0, 0, 3, 0);
    expect(drei.p).not.toEqual(bauZeiger(0, 0, 9, 30).p);
    expect(drei.p.every(Number.isFinite)).toBe(true);
    for (let i = 0; i < drei.p.length; i += 3) {
      expect(Math.abs(drei.p[i]!)).toBeLessThanOrEqual(1.35);
      expect(Math.abs(Math.abs(drei.p[i + 2]!) - TOR_MASSE.turmT)).toBeLessThanOrEqual(0.3);
    }
  });
});
