import { MUTSCHELBACH_SCENE_MAX_X, MUTSCHELBACH_TRAVEL_TARGETS, WorldMotionTracker, WORLD_POSE_FLAG_TELEPORT } from '@brett-und-blatt/online';
import { describe, expect, it, vi } from 'vitest';
import { LANDSCHAFTSZIELE, LANDZIELE, STADTPLAN, blattFuer, buildWelt, karteBauen, kartenBlaetter, landzielAnkunft, standHoehe, umlandPlan } from '../src';
import { SHARED_MINES } from '../src/abbauberge';
import { baueBiome } from '../src/biome';
import { ALLE_BIOME } from '../src/biome/index';
import { Kollision } from '../src/kollision';
import { baueNebenTore } from '../src/nebenwelt';
import * as auftraege from '../src/auftragsDaten';
import { muehle } from '../src/muehle';
import { ACKER_ANKUNFT } from '../src/ruebenacker/huegel';
import { TAL } from '../src/schlitten/gondel';
import { SEE_GERETTET, SEE_SOCKEL, SEE_START } from '../src/stausee/platz';
import { SOCKEL, TURM_START } from '../src/turm/platz';
import { TerrainSource, groundField, withTerrain } from '../src/abbau';
import { tileKey, type LiveField, type MaterialId } from '@brett-und-blatt/gelaende';
import { WASSER_Y } from '../src/relief';

// Das Umland mit der alten Stadt als einer Fläche.
vi.hoisted(() => {
  Object.assign(globalThis, { location: { hash: '#/welt/mutschelbach?stadt=alt' } });
});

const welt = buildWelt();
// Alles, was die Bühne zusätzlich an Körpern aufstellt: Pflanzen, Felsen und Orte der Landschaften und die Tore.
const zier = new Kollision([...baueBiome(welt, ALLE_BIOME).blocker, ...baueNebenTore(welt).blocker]);

/** Nimmt der Raum den Sprung vom Markt an diesen Ort an? */
function raumNimmt(x: number, z: number): boolean {
  const raum = new WorldMotionTracker();
  raum.check([0, 0, 5.4], 0, 0, [], MUTSCHELBACH_TRAVEL_TARGETS);
  return raum.check([x, standHoehe(welt.relief, x, z), z], WORLD_POSE_FLAG_TELEPORT, 3000, [], MUTSCHELBACH_TRAVEL_TARGETS).ok;
}

const insideMine = ({ outline }: (typeof SHARED_MINES)[number]) => (x: number, z: number): boolean =>
  outline.reduce((within, [ax, az], n) => {
    const [bx, bz] = outline[(n + 1) % outline.length]!;
    return az > z !== bz > z && x < ax + ((bx - ax) * (z - az)) / (bz - az) ? !within : within;
  }, false);

describe('Schnellreise ins Land (#2366)', () => {
  it('führt zu allen neuen Landschaften und vor beide Tore', () => {
    expect(LANDZIELE.map((z) => z.id)).toEqual(['betzingen', 'pfullingen', 'metzingen', 'eningen', 'wannweil', 'rommelsbach', 'sondelfingen', 'ohmenhausen', 'goenningen', 'altenburg', 'mittelstadt', 'lichtenstein', 'hohbuch', 'orschelhagen', 'oferdingen', 'sickenhausen', 'degerschlacht', 'reicheneck', 'bronnweiler', 'glems', 'echaz-auen', 'buchenwald', 'sonnensteine', 'streuobstwiese', 'achalm', 'schieferberg', 'kalkberg', 'steinberg', 'erzberg', 'tuebingen', 'pfaeffingen', 'entringen', 'roseck', 'poltringen', 'reusten', 'altingen', 'breitenholz', 'albpass', 'savanne', 'bambusberge', 'regenwald', 'wueste', 'tor-hoehlen', 'tor-miniatur']);
  });

  it('jedes Ziel steht frei auf festem Boden, und der Raum nimmt den Sprung an', () => {
    for (const { id } of LANDZIELE) {
      const a = landzielAnkunft(welt, id);
      expect(a, id).not.toBeNull();
      const { x, z, yaw } = a!;
      expect(x, id).toBeLessThan(MUTSCHELBACH_SCENE_MAX_X);
      expect(welt.kollision.blockedAt(x, z, 0.4, standHoehe(welt.relief, x, z)), id).toBe(false);
      expect(zier.blocked(x, z, 0.5), id).toBe(false);
      expect(welt.relief.steigung(x, z), id).toBeLessThan(0.45);
      expect(Number.isFinite(yaw), id).toBe(true);
      expect(raumNimmt(x, z), id).toBe(true);
    }
  });

  it('auch jeder Ausweichplatz ist gut und angemeldet', () => {
    for (const z of LANDSCHAFTSZIELE) {
      for (const [x, zz] of z.plaetze) {
        expect(welt.kollision.blockedAt(x, zz, 0.4, standHoehe(welt.relief, x, zz)) || zier.blocked(x, zz, 0.5), `${z.id} ${x}/${zz}`).toBe(false);
        expect(raumNimmt(x, zz), `${z.id} ${x}/${zz}`).toBe(true);
      }
    }
  });

  it('weicht aus, wenn dort gebaut wurde, und bleibt im Umkreis des Raums', () => {
    for (const z of LANDSCHAFTSZIELE.filter((l) => l.blatt === 'umland')) {
      const [px, pz] = z.plaetze[0]!;
      const verbaut = (plaetze: readonly (readonly [number, number])[], halb: number) => ({
        ...welt,
        kollision: new Kollision([...welt.blocker, ...plaetze.map(([x, y]) => ({ x0: x - halb, z0: y - halb, x1: x + halb, z1: y + halb, from: 'biom' as const }))]),
      });
      // Nur der erste Platz verbaut: der nächste.
      const zweiter = landzielAnkunft(verbaut([[px, pz]], 1), z.id)!;
      expect([zweiter.x, zweiter.z], z.id).toEqual(z.plaetze[1]);
      // Alle Plätze selbst verbaut: knapp daneben.
      const bebaut = verbaut(z.plaetze, 1);
      const daneben = landzielAnkunft(bebaut, z.id)!;
      expect(bebaut.kollision.blocked(daneben.x, daneben.z, 0.4), z.id).toBe(false);
      expect(raumNimmt(daneben.x, daneben.z), z.id).toBe(true);
      // Alles großflächig verbaut: kein Ziel statt eines unsicheren.
      expect(landzielAnkunft(verbaut(z.plaetze, 30), z.id), z.id).toBeNull();
    }
  });

  it('der Raum kennt auch die Spielplätze und Aufträge aus dem Weltmenü', () => {
    const orte: [string, number, number][] = [
      ['stausee', SEE_START.x, SEE_START.z],
      ['gerettet', SEE_GERETTET.x, SEE_GERETTET.z],
      ['turmplatz', TURM_START.x, TURM_START.z],
      ['ruebenacker', ACKER_ANKUNFT.x, ACKER_ANKUNFT.z],
      ['gondel', TAL[0] - 6, TAL[1] - 4],
      ...SEE_SOCKEL.map(([x, z], i): [string, number, number] => [`seesockel ${i}`, x, z]),
      ...SOCKEL.map(([x, z], i): [string, number, number] => [`turmsockel ${i}`, x, z]),
    ];
    const m = muehle(welt)!.ankunft;
    orte.push(['muehle', m[0], m[1]]);
    for (const liste of Object.values(auftraege)) {
      if (!Array.isArray(liste)) continue;
      for (const a of liste as { id?: string; ankunft?: readonly number[] }[]) if (a?.ankunft) orte.push([`auftrag ${a.id}`, a.ankunft[0]!, a.ankunft[1]!]);
    }
    expect(orte.length).toBeGreaterThan(60);
    for (const [name, x, z] of orte) expect(raumNimmt(x, z), name).toBe(true);
  });

  it('meidet Gruben: keine Ankunft im Wasser, am Steilhang oder tief unten', () => {
    const [px, pz] = LANDSCHAFTSZIELE.find((z) => z.id === 'streuobstwiese')!.plaetze[0]!;
    const grund = groundField(welt.relief);
    const mitGrube = (tiefe: number, r: number) => {
      const loch = (i: number, j: number) => Math.hypot(i * 2 - px, j * 2 - pz) <= r;
      const feld: LiveField = {
        covers: (tx, tz) => tileKey(tx, tz) === tileKey(Math.floor(px / 64), Math.floor(pz / 64)),
        cm: (i, j) => grund.cm(i, j) - (loch(i, j) ? tiefe : 0),
        surface: (i, j) => (loch(i, j) ? { material: 2 as MaterialId, loose: false } : null),
        revision: () => 1,
      };
      const source = new TerrainSource();
      source.set(feld);
      return { ...welt, relief: withTerrain(welt.relief, source) };
    };
    // Flach abgetragen: Der gewohnte Platz bleibt.
    expect(landzielAnkunft(mitGrube(40, 12), 'streuobstwiese')).toMatchObject({ x: px, z: pz });
    for (const tiefe of [600, 2000]) {
      const w = mitGrube(tiefe, 12);
      const a = landzielAnkunft(w, 'streuobstwiese')!;
      expect(Math.hypot(a.x - px, a.z - pz)).toBeGreaterThan(5);
      expect(w.relief.y(a.x, a.z)).toBeGreaterThan(WASSER_Y);
      expect(raumNimmt(a.x, a.z)).toBe(true);
    }
  });

  it('kommt an den Abbaubergen am Fuß an, wo niemand graben kann, mit Blick zum Berg', () => {
    for (const mine of SHARED_MINES) {
      const inside = insideMine(mine);
      const ziel = LANDSCHAFTSZIELE.find((z) => z.id === mine.id)!;
      expect(ziel.name).toBe(mine.name);
      for (const [x, z] of ziel.plaetze) expect(inside(x, z), `${mine.id} ${x}/${z}`).toBe(false);
      const { x, z, yaw } = landzielAnkunft(welt, mine.id)!;
      expect([20, 40, 60].some((m) => inside(x - Math.sin(yaw) * m, z - Math.cos(yaw) * m)), mine.id).toBe(true);
    }
  });

  it('kennt keine fremden Kennungen', () => {
    expect(landzielAnkunft(welt, 'nirgends')).toBeNull();
  });
});

describe('Karte des Umlands (#2366)', () => {
  const tore = baueNebenTore(welt).tore;
  it('zeigt außerhalb der Stadt das Umland mit allen Landschaften und Toren', () => {
    expect(blattFuer(0, 0).id).toBe('stadt');
    expect(blattFuer(-222, -170, tore).id).toBe('umland');
    expect(blattFuer(-178, 2118, tore).id).toBe('fern');
    const plan = umlandPlan(tore);
    expect(plan.gebiete.map((g) => g.name)).toEqual(['Echaz-Auen', 'Buchenwald', 'Sonnensteine', 'Streuobstwiese', 'Achalm', 'Betzingen', 'Pfullingen', 'Metzingen', 'Eningen', 'Wannweil', 'Rommelsbach', 'Sondelfingen', 'Ohmenhausen', 'Gönningen', 'Altenburg', 'Mittelstadt', 'Lichtenstein', 'Hohbuch', 'Orschel-Hagen', 'Oferdingen', 'Sickenhausen', 'Degerschlacht', 'Reicheneck', 'Bronnweiler', 'Glems', 'Stadt', 'Minigolf-Park', 'Königsgarten']);
    expect(plan.orte.map((o) => o.id)).toEqual(['tor-hoehlen', 'tor-miniatur']);
    const g = plan.grenzen;
    for (const a of plan.gebiete) expect(a.x0 >= g.minX && a.x1 <= g.maxX && a.z0 >= g.minZ && a.z1 <= g.maxZ, a.name).toBe(true);
    for (const t of tore) expect(t.x > g.minX && t.x < g.maxX && t.z > g.minZ && t.z < g.maxZ, t.welt).toBe(true);
  });
  it('lässt auf einem fremden Blatt die eigene Figur weg', () => {
    expect(karteBauen([0, 0], [], [], umlandPlan(tore)).at(-1)?.kind).toBe('self');
    expect(karteBauen([-178, 2118], [], [], STADTPLAN).at(-1)?.kind).toBe('self');
    expect(karteBauen([0, 0], [], [], kartenBlaetter(0, 0).at(-1)!).some((p) => p.kind === 'self')).toBe(false);
  });
});
