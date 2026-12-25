import { describe, expect, it } from 'vitest';
import { hasKenneyModel, placementBox } from '@brett-und-blatt/kenney3d/light';
import { MUTSCHELBACH_TRAVEL_TARGETS, worldEventAllowed } from '@brett-und-blatt/online';
import { annehmen, zusammensetzen, type Eintrag, type Schritt } from '@brett-und-blatt/weltbau';
import { bauSperren } from '../src/bausperren';
import { baueBiome } from '../src/biome';
import { ALLE_BIOME, BIOME } from '../src/biome/index';
import { ALLE_BAHNEN, GRUNDRISS, HOECHSTENS, LOECHER, bahn, dreh } from '../src/golf/bahnen';
import { WALDPFORTE, ZAEUNE, parkDeko, sichtBloecke } from '../src/golf/deko';
import { bewegtesTeil } from '../src/golf/netz';
import { EINGANG, GOLFPARK, PARK_START, WEGE, abschlagPlatz, bahnAn, bahnOrt, imPark, parkColliders, parkLage, parkTeile, trittplatten } from '../src/golf/park';
import { abschlagen, istGolfEreignis, kartenZeilen, nachSchlag, naechsteBahn, neueRunde, rundeFertig } from '../src/golf/runde';
import { TAKT_MAX, istSchlag, rastern, rechneSchlag, type Schlag } from '../src/golf/schlag';
import { ladeKraft } from '../src/golf/spiel';
import { bootsRunde } from '../src/boot';
import { GASTHOF_PLAETZE, gasthof } from '../src/gasthof';
import { greifHorste } from '../src/greifen';
import { Kollision } from '../src/kollision';
import { baueNebenTore } from '../src/nebenwelt/tore';
import { ORTE } from '../src/orte';
import { isValidMutschelEvent } from '../src/sozial';
import { STEMPEL_LAENDER, STEMPEL_REICHWEITE } from '../src/stempel';
import { TORE } from '../src/stadt';
import { buildWelt } from '../src/welt';
import { loese } from './golfloeser';

const welt = buildWelt();
const lage = parkLage(welt.relief.y);

describe('Minigolf-Bahnen', () => {
  for (const b of ALLE_BAHNEN) {
    it(`Bahn ${b.plan.nr} (${b.plan.name}) lässt sich in höchstens Par einlochen`, () => {
      const l = loese(b.plan.nr, b.plan.par);
      expect(l, 'kein Weg ins Loch gefunden').not.toBeNull();
      // Dieselben Zahlen ergeben noch einmal genau denselben Weg: So sehen ihn die anderen.
      for (const [i, s] of l!.schlaege.entries()) {
        const noch = rechneSchlag(JSON.parse(JSON.stringify(s)) as Schlag)!;
        expect([...noch.path]).toEqual([...l!.laeufe[i]!.path]);
        expect(noch.end).toBe(l!.laeufe[i]!.end);
      }
    }, 60_000);
  }

  it('lässt den Ball nie durch den Boden fallen: Jeder Schlag endet in Ruhe, im Loch oder im Aus', () => {
    for (const b of ALLE_BAHNEN)
      for (let i = 0; i < 24; i += 1) {
        const lauf = rechneSchlag({ bahn: b.plan.nr, von: rastern(b.abschlag), richtung: i * 170, kraft: 20 + ((i * 37) % 81), takt: i * 97 })!;
        expect(lauf.end, `Bahn ${b.plan.nr}, Schlag ${i}`).not.toBe('time');
      }
  }, 60_000);

  it('dreht Windmühle und Schieber so, dass sich der gemeinsame Takt schließt', () => {
    const teile = ALLE_BAHNEN.flatMap((b) => b.bewegt);
    expect(teile.length).toBeGreaterThanOrEqual(2);
    for (const t of teile) expect(TAKT_MAX % bewegtesTeil(t).period).toBe(0);
  });

  it('nimmt aus dem Netz nur Schläge in festen Grenzen an', () => {
    const gut: Schlag = { bahn: 1, von: rastern(bahn(1)!.abschlag), richtung: 5, kraft: 50, takt: 0 };
    expect(istSchlag(gut)).toBe(true);
    for (const schlecht of [{ bahn: 10 }, { bahn: 1.5 }, { kraft: 101 }, { kraft: 0 }, { richtung: 4096 }, { takt: -1 }, { takt: TAKT_MAX }, { von: [1e9, 0, 0] }, { von: [0, 0] }, { von: 'text' }]) expect(istSchlag({ ...gut, ...schlecht }), JSON.stringify(schlecht)).toBe(false);
    expect(isValidMutschelEvent({ type: 'golf', by: 'a', s: gut }, 'a')).toBe(true);
    expect(isValidMutschelEvent({ type: 'golf', by: 'a', s: gut }, 'b')).toBe(false);
    expect(istGolfEreignis({ type: 'golfkarte', k: [1, 2, 3, 0, 0, 0, 0, 0, 8] })).toBe(true);
    expect(istGolfEreignis({ type: 'golfkarte', k: ['Hallo', 2, 3, 0, 0, 0, 0, 0, 8] })).toBe(false);
    expect(istGolfEreignis({ type: 'golfkarte', k: [9, 0, 0, 0, 0, 0, 0, 0, 0] })).toBe(false);
    // Der Raum reicht die Ereignisse weiter.
    expect(worldEventAllowed(JSON.stringify({ k: 'e', p: { type: 'golf', by: 'a', s: gut } }), 'a', 'host', false, false)).toBe(true);
  });
});

describe('Runde', () => {
  it('zählt Schläge, Aus und die Höchstzahl', () => {
    let r = abschlagen(neueRunde(), 3);
    r = nachSchlag(r, 'rest', [0, 0.2, 2]).runde;
    expect([r.schlaege, r.ball]).toEqual([1, rastern([0, 0.2, 2])]);
    const aus = nachSchlag(r, 'out', [9, 9, 9]);
    expect(aus.ausgang).toEqual({ art: 'aus', schlaege: 3 });
    expect(aus.runde.ball).toEqual(r.ball);
    const drin = nachSchlag(aus.runde, 'cup', [0, 0, 0]);
    expect(drin.ausgang).toEqual({ art: 'loch', schlaege: 4 });
    expect(drin.runde.karte[2]).toBe(4);
    expect(drin.runde.bahn).toBeNull();
    let lang = abschlagen(neueRunde(), 1);
    let n = 0;
    while (lang.bahn !== null) {
      lang = nachSchlag(lang, 'rest', [0, 0.2, 1]).runde;
      n += 1;
    }
    expect([n, lang.karte[0]]).toEqual([HOECHSTENS, HOECHSTENS]);
  });

  it('führt durch alle Bahnen und nennt keine Rangfolge', () => {
    expect(naechsteBahn([1, 0, 1, 1, 1, 1, 1, 1, 1], 9)).toBe(2);
    expect(naechsteBahn(new Array(LOECHER).fill(2), 4)).toBeNull();
    expect(rundeFertig(new Array(LOECHER).fill(2))).toBe(true);
    const k = [1, 1, 1, 1, 1, 1, 1, 1, 1];
    expect(kartenZeilen([{ id: '1', name: 'Zoe', karte: k }, { id: '2', name: 'Ada', karte: k.map(() => 8) }, { id: '3', name: 'Du', karte: k, ich: true }]).map((z) => z.name)).toEqual(['Du', 'Ada', 'Zoe']);
  });

  it('lädt pendelnd auf', () => {
    expect([ladeKraft(0.6), ladeKraft(1.2), ladeKraft(1.8)]).toEqual([50, 100, 50]);
  });
});

describe('Minigolf-Park in der Stadtwelt', () => {
  const teile = parkTeile(lage, welt.relief.y);
  const trifft = (b: { x0: number; z0: number; x1: number; z1: number }) => b.x0 < GOLFPARK.x1 && b.x1 > GOLFPARK.x0 && b.z0 < GOLFPARK.z1 && b.z1 > GOLFPARK.z0;

  it('steht ganz auf seiner geschützten Fläche und nutzt nur bekannte Modelle', () => {
    for (const t of teile) {
      expect(hasKenneyModel(t), t.model).toBe(true);
      const b = placementBox(t);
      if (t.kit === 'nature-kit') continue; // Baumkronen dürfen überhängen.
      expect(imPark((b.min[0] + b.max[0]) / 2, (b.min[2] + b.max[2]) / 2), t.model).toBe(true);
      expect(b.min[0] >= GOLFPARK.x0 && b.max[0] <= GOLFPARK.x1 && b.min[2] >= GOLFPARK.z0 && b.max[2] <= GOLFPARK.z1, `${t.model} ${t.pos.join()}`).toBe(true);
    }
  });

  it('liegt auf freiem Land: nichts Erzeugtes, kein Tor, kein Ort, kein Horst, kein Weg darunter', () => {
    for (const t of welt.teile) {
      const b = placementBox(t);
      if (/hex|grass|floor|ground/.test(t.model)) continue;
      expect(trifft({ x0: b.min[0], z0: b.min[2], x1: b.max[0], z1: b.max[2] }), `${t.kit}/${t.model} ${t.pos.join()}`).toBe(false);
    }
    const biome = baueBiome(welt, BIOME);
    for (const b of [...welt.blocker, ...biome.blocker, ...baueNebenTore(welt).blocker]) expect(trifft(b), JSON.stringify(b)).toBe(false);
    for (const t of [...biome.gross, ...biome.klein]) expect(imPark(t.pos[0], t.pos[2]), t.model).toBe(false);
    for (const p of [...ORTE, ...TORE, ...greifHorste(welt)]) expect(imPark(p.x, p.z, 2)).toBe(false);
    expect(ALLE_BIOME.length).toBeGreaterThan(0);
    for (const s of bauSperren().filter((r) => r.name !== 'Minigolf-Park')) expect(trifft(s), s.name).toBe(false);
  });

  it('berührt weder Gasthof noch Boot noch Stempelstellen, auch nicht deren Ausweichplätze', () => {
    // Verbaut man einen Platz nach dem anderen, kommt jeder Ausweichplatz des Gasthofs einmal dran.
    let w = welt;
    let plaetze = 0;
    for (let g = gasthof(w); g; g = gasthof(w)) {
      plaetze += 1;
      for (const b of g.blocker) expect(trifft(b), JSON.stringify(b)).toBe(false);
      for (const t of g.teile) {
        const b = placementBox(t);
        expect(trifft({ x0: b.min[0], z0: b.min[2], x1: b.max[0], z1: b.max[2] }), `${t.model} ${t.pos.join()}`).toBe(false);
      }
      for (const p of [g.tafel, ...g.gaeste]) expect(imPark(p.x, p.z, 3)).toBe(false);
      const blocker = [...w.blocker, { x0: g.x - 3, z0: g.z - 5, x1: g.x + 9, z1: g.z + 5, from: 'editor', y0: g.y - 1, y1: g.y + 6 }];
      const teile = [...w.teile, { kit: 'fantasy-town-kit', model: 'wall-block', pos: [g.x, g.y, g.z] as [number, number, number], scale: [6, 6, 6] as [number, number, number], from: 'editor' }];
      w = { ...w, blocker, teile, kollision: new Kollision(blocker) };
    }
    expect(plaetze).toBe(GASTHOF_PLAETZE.length);
    for (const l of STEMPEL_LAENDER) for (const [x, z] of l.plaetze) expect(imPark(x, z, STEMPEL_REICHWEITE), l.id).toBe(false);
    for (const steg of [true, false]) {
      const runde = bootsRunde(welt, steg)!;
      for (const [x, z] of [...runde.punkte, [runde.steg[0], runde.steg[2]] as const]) expect(imPark(x, z, 5), `${x},${z}`).toBe(false);
    }
  });

  it('hält die Bahnen auseinander, damit niemand im Weg steht', () => {
    const boxen = ALLE_BAHNEN.map((b) => {
      const [x, z] = bahnOrt(b);
      return { nr: b.plan.nr, x0: x + b.box[0], z0: z + b.box[1], x1: x + b.box[2], z1: z + b.box[3] };
    });
    for (const a of boxen) for (const b of boxen) if (a.nr < b.nr) expect(a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0, `Bahn ${a.nr} und ${b.nr}`).toBe(false);
  });

  it('hat jeden Abschlag frei erreichbar, mit angemeldetem Reiseziel', () => {
    const hart = parkColliders(lage, welt.relief.y).flatMap((c) => (c.kind === 'cuboid' ? [c] : []));
    for (let nr = 1; nr <= LOECHER; nr += 1) {
      const p = nr === 1 ? PARK_START : abschlagPlatz(nr);
      expect(bahnAn(p.x, p.z)).toBe(nr);
      expect(welt.kollision.blockedAt(p.x, p.z, 0.4, welt.relief.y(p.x, p.z) + 0.5)).toBe(false);
      for (const c of hart) expect(Math.abs(c.position[0] - p.x) < c.half[0] + 0.3 && Math.abs(c.position[2] - p.z) < c.half[2] + 0.3, `${nr} in ${c.id}`).toBe(false);
      const y = welt.relief.y(p.x, p.z);
      expect(MUTSCHELBACH_TRAVEL_TARGETS.some((t) => Math.hypot(t[0] - p.x, t[1] - y, t[2] - p.z) < 5), `Reiseziel ${nr}`).toBe(true);
    }
    // Das Tor ist offen: Die Mitte bleibt frei.
    for (const c of hart) expect(Math.abs(c.position[0] - EINGANG.x) < c.half[0] && Math.abs(c.position[2] - EINGANG.z) < c.half[2] + 0.5, c.id).toBe(false);
    for (const t of trittplatten(welt.relief.y)) expect(t.z).toBeLessThan(-63.6);
  });
});

describe('Schmuck des Parks', () => {
  const y = welt.relief.y;
  const deko = parkDeko(y);
  /** Grundflächen aller Bahnteile in der Welt (genauer als die Box der ganzen Bahn). */
  const kacheln = ALLE_BAHNEN.flatMap((b) => {
    const [ox, oz] = bahnOrt(b);
    return b.teile.map((t) => {
      const g = GRUNDRISS[t.model] ?? [-0.5, -0.5, 0.5, 0.5];
      const [ax, az] = dreh(t.rot, g[0] * t.scale[0], g[1] * t.scale[2]);
      const [bx, bz] = dreh(t.rot, g[2] * t.scale[0], g[3] * t.scale[2]);
      return { nr: b.plan.nr, hoch: t.model.startsWith('spline'), x0: ox + t.pos[0] + Math.min(ax, bx), z0: oz + t.pos[2] + Math.min(az, bz), x1: ox + t.pos[0] + Math.max(ax, bx), z1: oz + t.pos[2] + Math.max(az, bz) };
    });
  });
  const boxen = deko.teile.map((t) => ({ t, b: placementBox(t) }));
  const abstand = (b: { min: readonly number[]; max: readonly number[] }, x: number, z: number) => Math.hypot(Math.max(b.min[0]! - x, 0, x - b.max[0]!), Math.max(b.min[2]! - z, 0, z - b.max[2]!));

  it('nutzt nur bekannte Modelle und bleibt samt Überhang auf der geschützten Fläche', () => {
    expect(deko.teile.length).toBeGreaterThan(250);
    for (const { t, b } of boxen) {
      expect(hasKenneyModel(t), t.model).toBe(true);
      expect(b.min[0] >= GOLFPARK.x0 && b.max[0] <= GOLFPARK.x1 && b.min[2] >= GOLFPARK.z0 && b.max[2] <= GOLFPARK.z1, `${t.model} ${t.pos.join()}`).toBe(true);
    }
    for (const [x, , z] of [...deko.lichter.map((l) => l.pos), ...deko.ketten.flat()]) expect(imPark(x, z), `${x},${z}`).toBe(true);
    for (const r of ZAEUNE) expect(imPark(r.x0, r.z0) && imPark(r.x1, r.z1), r.id).toBe(true);
  });

  it('lässt jede Bahn frei: nichts steht auf ihr, Festes hält Platz zum Gehen', () => {
    for (const { t, b } of boxen)
      for (const k of kacheln) {
        // Unter der Hohen Brücke läuft der Bach durch, Ufersteine und Seerosen bleiben flach.
        if (k.hoch && b.max[1] < 0.5) continue;
        const rand = t.fest ? 0.75 : 0.05;
        expect(b.min[0] < k.x1 + rand && b.max[0] > k.x0 - rand && b.min[2] < k.z1 + rand && b.max[2] > k.z0 - rand, `Bahn ${k.nr}: ${t.model} ${t.pos.map((v) => v.toFixed(1)).join()}`).toBe(false);
      }
  });

  it('lässt Wege, Abschläge und Bahnschilder frei', () => {
    for (const { t, b } of boxen) {
      if (b.max[1] < 0.45 && !t.fest) continue; // Flaches am Boden (Bach, Steine).
      if (b.min[1] > 2.2) continue;
      for (const p of trittplatten(y)) expect(abstand(b, p.x, p.z), `Weg ${p.x.toFixed(1)},${p.z.toFixed(1)}: ${t.model} ${t.pos.map((v) => v.toFixed(1)).join()}`).toBeGreaterThan(t.fest ? 0.85 : 0.55);
      for (let nr = 1; nr <= LOECHER; nr += 1) {
        const p = nr === 1 ? PARK_START : abschlagPlatz(nr);
        expect(abstand(b, p.x, p.z), `Abschlag ${nr}: ${t.model}`).toBeGreaterThan(t.fest ? 1 : 0.6);
        const g = bahn(nr)!;
        const [ox, oz] = bahnOrt(g);
        const [sx, sz] = dreh(g.plan.blick, 2.45, 0.6);
        // Das Brett ist etwa 2,5 m breit, quer zur Laufrichtung.
        const [qx, qz] = dreh(g.plan.blick, 1.26, 0);
        for (const q of [-1, 0, 1]) expect(abstand(b, ox + sx + qx * q, oz + sz + qz * q), `Schild ${nr}: ${t.model} ${t.pos.map((v) => v.toFixed(1)).join()}`).toBeGreaterThan(0.12);
      }
    }
  });

  it('sperrt niemanden ein: vom Tor und von der Waldpforte aus ist jeder Abschlag und jeder Weg zu Fuß erreichbar', () => {
    const hart = parkColliders(lage, y, deko).flatMap((c) => (c.kind === 'cuboid' ? [c] : []));
    const S = 0.25;
    const frei = (x: number, z: number) => {
      const boden = y(x, z);
      // Über Bahnen steigt man (Bande 0,3 m); Quader zählen nur in Körperhöhe.
      return !hart.some((c) => c.position[1] - c.half[1] < boden + 1.5 && c.position[1] + c.half[1] > boden + 0.35 && Math.abs(c.position[0] - x) < c.half[0] + 0.32 && Math.abs(c.position[2] - z) < c.half[2] + 0.32);
    };
    const key = (i: number, k: number) => i * 1000 + k;
    const gesehen = new Set<number>();
    const [i0, k0] = [Math.round(-4 / S), Math.round(EINGANG.z / S)];
    const liste: [number, number][] = [[i0, k0]];
    gesehen.add(key(i0, k0));
    // Ohne Sprung und nur durch die Öffnungen: Außerhalb des Parks geht die Suche nicht weiter.
    while (liste.length) {
      const [i, k] = liste.pop()!;
      for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const [a, b] = [i + di, k + dk];
        const [x, z] = [a * S, b * S];
        if (gesehen.has(key(a, b)) || x > -4 || !(imPark(x, z) || (x > GOLFPARK.x1 - 0.1 && Math.abs(z - EINGANG.z) < 2)) || !frei(x, z)) continue;
        gesehen.add(key(a, b));
        liste.push([a, b]);
      }
    }
    const da = (x: number, z: number) => gesehen.has(key(Math.round(x / S), Math.round(z / S)));
    for (let nr = 1; nr <= LOECHER; nr += 1) {
      const p = nr === 1 ? PARK_START : abschlagPlatz(nr);
      expect(da(p.x, p.z), `Abschlag ${nr}`).toBe(true);
    }
    expect(da(WALDPFORTE.x, WALDPFORTE.z), 'Waldpforte').toBe(true);
    for (const weg of WEGE) for (const [x, z] of weg) if (imPark(x, z) && z > -105) expect(da(x, z), `Weg ${x},${z}`).toBe(true);
  });

  it('nimmt der Kamera nur dort Platz, wo sie sonst in einem Turm oder Haus stünde', () => {
    const zu = sichtBloecke(deko);
    expect(zu(-28.7, -73.8, 1.5)).toBe(true);
    // Hinter jedem Abschlag bleiben der Ballkamera mindestens zwei Meter.
    for (const b of ALLE_BAHNEN) {
      const [x, z] = bahnOrt(b);
      const [dx, dz] = dreh(b.plan.blick, 0, 1);
      for (let h = 0.5; h <= 2.5; h += 0.5) expect(zu(x - dx * h, z - dz * h, y(x, z) + 0.35 + h * 0.45), `Bahn ${b.plan.nr} bei ${h} m`).toBe(false);
    }
  });
});

describe('Bauschutz des Parks', () => {
  const sperren = bauSperren();
  const [x, z] = [-30, -80];
  const teil = (px: number, pz: number, solid: boolean): Eintrag => ({ id: 'a-n1', gruppe: 'a-g1', kit: 'car-kit', model: 'ambulance', pos: [px, 0, pz], rotY: 0, ...(solid ? { solid: true } : {}) }) as unknown as Eintrag;
  const setze = (stand: ReadonlyMap<string, Eintrag>, k: string, v: Eintrag | null) => annehmen(new Map(stand), [{ k, alt: stand.get(k) ?? null, v }] as Schritt[], false, sperren);

  it('nimmt im Park nichts Neues an, daneben schon', () => {
    for (const solid of [true, false]) {
      expect(setze(new Map(), 't:a-n1', teil(x, z, solid)).geaendert, `fest: ${solid}`).toEqual([]);
      expect(setze(new Map(), 't:a-n1', teil(x, z - 60, solid)).geaendert, `daneben, fest: ${solid}`).toEqual(['t:a-n1']);
    }
  });

  it('lässt den gespeicherten Stand der Stadt unberührt und Wegnehmen immer zu', () => {
    // Stünde dort schon etwas (vor dem Park gebaut), bleibt es gespeichert, bis jemand es wegnimmt.
    const alt = new Map<string, Eintrag>([['t:a-n1', teil(x, z, true)], ['t:b-n1', teil(120, 40, true)]]);
    const vorher = JSON.stringify(zusammensetzen(alt, 'mutschelbach', 'x'));
    const r = setze(alt, 't:c-n1', teil(x + 3, z, true));
    expect(r.geaendert).toEqual([]);
    expect(JSON.stringify(zusammensetzen(r.stand, 'mutschelbach', 'x'))).toBe(vorher);
    expect(setze(alt, 't:a-n1', null).geaendert).toEqual(['t:a-n1']);
  });
});
