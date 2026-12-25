/*
 * Kulissendatei (Probe): eine kleine Welt als reine Daten, daraus Gelände, Teile und Pflanzen. Ohne three, React und DOM.
 * Längen in „Weltmetern“ (Ursprung = Tischmitte, +z zum eigenen Platz); am Tisch ist 1 m = `WELT_M` Meter. Gespeichert
 * werden Absichten (Fläche, Streuung, Reihe, Zaunlinie), nicht jedes einzelne Teil.
 */
import { hasKenneyModel, type KenneyPlacement, type KenneyRotY } from '@brett-und-blatt/kenney3d/light';

/** Meter am Tisch je Weltmeter. */
export const WELT_M = 0.03;

export type Punkt = readonly [number, number];
export type FlaechenArt = 'wiese' | 'weide' | 'acker' | 'matsch' | 'hof' | 'weizen';

export interface Ellipse {
  x: number;
  z: number;
  rx: number;
  rz: number;
}

export const WETTER = ['klar', 'schnee', 'regen', 'laub', 'funken'] as const;
export type Wetter = (typeof WETTER)[number];

export interface KulisseDoc {
  v: 1;
  id: string;
  name: string;
  himmel: { oben: string; horizont: string };
  /** Ebene Mitte, halbe Kantenlänge des Geländes, Beginn und Stärke der Krümmung (die Ferne kippt weg, so wird Himmel sichtbar). */
  gelaende: { frei: number; halb: number; kruemmungAb: number; kruemmung: number; huegel: [number, number, number, number][]; farben: Record<FlaechenArt, string> };
  flaechen: (Ellipse & { art: FlaechenArt })[];
  wege: { breite: number; punkte: Punkt[] }[];
  teich?: Ellipse;
  /** Insel im Meer: Küste bei etwa `radius` Metern, dahinter Wasser. Hügel weiter draußen werden zu Inselchen. */
  meer?: { radius: number; farbe: string };
  /** Zufällig verteilte Teile in einem Ring oder einer Ellipse, mit fester Saat. */
  streu: { modelle: string[]; anzahl: number; groesse: [number, number]; saat: number; ring?: [number, number]; in?: Ellipse }[];
  /** Feldfrüchte in Reihen. */
  reihen: { modell: string; x: number; z: number; reihen: number; je: number; dx: number; dz: number; groesse: number }[];
  /** Zäune entlang einer Linie (`laenge` = Meter je Zaunstück). */
  zaeune: { modell: string; laenge: number; hoehe: number; punkte: Punkt[] }[];
  /** Zusammengehörige Teile (Haus, Scheune): y relativ zum Boden an (x, z). */
  gruppen: { name?: string; x: number; z: number; teile: KenneyPlacement[] }[];
  tiere: { art: string; x: number; z: number; r: number; groesse: number; tempo: number; anzahl: number }[];
  muehle?: { x: number; z: number; hoehe: number };
  rauch: [number, number, number][];
  wetter?: Wetter;
  /** Grasbüschel im Wind zwischen `frei` und `bis`. */
  gras: { anzahl: number; bis: number; farbe: string };
}

export function zufall(saat: number): () => number {
  let a = saat >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const glatt = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

export const inEllipse = (e: Ellipse, x: number, z: number, rand = 0): boolean => ((x - e.x) / (e.rx + rand)) ** 2 + ((z - e.z) / (e.rz + rand)) ** 2 <= 1;

export function wegAbstand(punkte: readonly Punkt[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 1; i < punkte.length; i += 1) {
    const [ax, az] = punkte[i - 1]!;
    const [bx, bz] = punkte[i]!;
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

/** Wasserspiegel einer Insel (Weltmeter, vor dem Wegkippen der Ferne). */
export const MEER_Y = -0.7;

/** Küstenlinie: leicht gebuchtet statt kreisrund. */
export const kueste = (radius: number, x: number, z: number): number => {
  const w = Math.atan2(z, x);
  return radius + 2.4 * Math.sin(w * 3 + 0.6) + 1.3 * Math.sin(w * 5 + 2);
};

/** So weit kippt die Ferne an dieser Stelle weg. */
export const senke = (doc: KulisseDoc, x: number, z: number): number => doc.gelaende.kruemmung * Math.max(0, Math.hypot(x, z) - doc.gelaende.kruemmungAb) ** 2;

/** Liegt die Stelle unter Wasser (oder an der Wasserkante)? */
export const nass = (doc: KulisseDoc, x: number, z: number): boolean => !!doc.meer && hoehe(doc, x, z) + senke(doc, x, z) < MEER_Y + 0.25;

/** Bodenhöhe: eben um das Brett, Hügel außen, Teich vertieft, die Ferne kippt weg. */
export function hoehe(doc: KulisseDoc, x: number, z: number): number {
  const g = doc.gelaende;
  const d = Math.hypot(x, z);
  let h = 0;
  for (const [hx, hz, r, hh] of g.huegel) {
    const t = 1 - Math.hypot(x - hx, z - hz) / r;
    if (t > 0) h += hh * glatt(t);
  }
  h *= glatt((d - g.frei) / 8);
  if (doc.meer) h -= 2 * glatt((d - kueste(doc.meer.radius, x, z) + 3) / 6);
  if (doc.teich) {
    const e = Math.hypot((x - doc.teich.x) / doc.teich.rx, (z - doc.teich.z) / doc.teich.rz);
    h -= 1.1 * glatt((1.25 - e) / 0.5);
  }
  return h - senke(doc, x, z);
}

export function bodenArt(doc: KulisseDoc, x: number, z: number): FlaechenArt {
  if (doc.wege.some((w) => wegAbstand(w.punkte, x, z) <= w.breite / 2)) return 'hof';
  for (let i = doc.flaechen.length - 1; i >= 0; i -= 1) if (inEllipse(doc.flaechen[i]!, x, z)) return doc.flaechen[i]!.art;
  return 'wiese';
}

export interface Netz {
  positions: Float32Array;
  /** sRGB je Eckpunkt, 0 … 1. */
  farben: Float32Array;
  normalen: Float32Array;
}

/** Weiches Geländenetz: Farbe und Normale je Gitterpunkt, damit keine einzelnen Dreiecke zu sehen sind. Kante `zelle` Meter. */
export function gelaendeNetz(doc: KulisseDoc, zelle = 1.25): Netz {
  const halb = doc.gelaende.halb;
  const n = Math.ceil((halb * 2) / zelle);
  interface Ecke {
    p: [number, number, number];
    f: [number, number, number];
    n: [number, number, number];
  }
  const ecken: Ecke[] = [];
  const e = zelle / 2;
  for (let i = 0; i <= n; i += 1) {
    for (let j = 0; j <= n; j += 1) {
      // Leicht verschobene Eckpunkte brechen das Raster auf.
      const r = zufall(i * 7919 + j * 104729);
      const x = -halb + i * zelle + (r() - 0.5) * zelle * 0.5;
      const z = -halb + j * zelle + (r() - 0.5) * zelle * 0.5;
      const hex = doc.gelaende.farben[bodenArt(doc, x, z)];
      // Um das Brett ruhig, außen etwas lebhafter.
      const k = 1 + (r() - 0.5) * (Math.hypot(x, z) < doc.gelaende.frei ? 0.04 : 0.1);
      const f = [1, 3, 5].map((o) => Math.min(1, (parseInt(hex.slice(o, o + 2), 16) / 255) * k)) as [number, number, number];
      const nx = hoehe(doc, x - e, z) - hoehe(doc, x + e, z);
      const nz = hoehe(doc, x, z - e) - hoehe(doc, x, z + e);
      const l = Math.hypot(nx, 2 * e, nz);
      ecken.push({ p: [x, hoehe(doc, x, z), z], f, n: [nx / l, (2 * e) / l, nz / l] });
    }
  }
  const pos: number[] = [];
  const col: number[] = [];
  const nor: number[] = [];
  const dreieck = (a: Ecke, b: Ecke, c: Ecke) => {
    if (Math.hypot((a.p[0] + b.p[0] + c.p[0]) / 3, (a.p[2] + b.p[2] + c.p[2]) / 3) > halb) return;
    for (const v of [a, b, c]) {
      pos.push(...v.p);
      col.push(...v.f);
      nor.push(...v.n);
    }
  };
  const ecke = (i: number, j: number): Ecke => ecken[i * (n + 1) + j]!;
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      dreieck(ecke(i, j), ecke(i + 1, j + 1), ecke(i + 1, j));
      dreieck(ecke(i, j), ecke(i, j + 1), ecke(i + 1, j + 1));
    }
  }
  return { positions: new Float32Array(pos), farben: new Float32Array(col), normalen: new Float32Array(nor) };
}

const teil = (name: string): { kit: string; model: string } => {
  const [kit, model] = name.split('/') as [string, string];
  return { kit, model };
};

/** Frei für Gestreutes: nicht am Brett, nicht im Teich, auf Weg, Acker oder Hof. */
function frei(doc: KulisseDoc, x: number, z: number): boolean {
  if (Math.hypot(x, z) < doc.gelaende.frei) return false;
  if (doc.teich && inEllipse(doc.teich, x, z, 1)) return false;
  if (nass(doc, x, z)) return false;
  return bodenArt(doc, x, z) === 'wiese' || bodenArt(doc, x, z) === 'weide';
}

/** So weit ragen Furchen über den Boden (Weltmeter). */
export const FURCHEN_HOEHE = 0.08;

/** Alle festen Teile der Kulisse als Kenney-Platzierungen. */
export function platzierungen(doc: KulisseDoc): KenneyPlacement[] {
  const out: KenneyPlacement[] = [];
  const setze = (name: string, x: number, z: number, scale: number | [number, number, number], rotY: KenneyRotY) => out.push({ ...teil(name), pos: [x, hoehe(doc, x, z), z], rotY, scale });
  for (const s of doc.streu) {
    const rnd = zufall(s.saat);
    let gesetzt = 0;
    for (let versuch = 0; versuch < s.anzahl * 8 && gesetzt < s.anzahl; versuch += 1) {
      let x: number;
      let z: number;
      if (s.in) {
        const w = rnd() * Math.PI * 2;
        const r = Math.sqrt(rnd());
        x = s.in.x + Math.cos(w) * r * s.in.rx;
        z = s.in.z + Math.sin(w) * r * s.in.rz;
      } else {
        const [a, b] = s.ring!;
        const w = rnd() * Math.PI * 2;
        const r = Math.sqrt(a * a + rnd() * (b * b - a * a));
        x = Math.cos(w) * r;
        z = Math.sin(w) * r;
      }
      const groesse = s.groesse[0] + rnd() * (s.groesse[1] - s.groesse[0]);
      const name = s.modelle[Math.floor(rnd() * s.modelle.length)]!;
      const rot = (Math.floor(rnd() * 4) * 90) as KenneyRotY;
      // Vorn (zum eigenen Platz) bleibt alles niedrig, damit nichts das Brett verdeckt.
      if (!frei(doc, x, z) || (z > 8 && Math.abs(x) < 26 && groesse > 2.5 && name.includes('/tree'))) continue;
      setze(name, x, z, groesse, rot);
      gesetzt += 1;
    }
  }
  for (const r of doc.reihen) {
    const rnd = zufall(r.x * 31 + r.z);
    // Furchen-Kacheln sind flach und ihre Oberseite liegt genau auf der Setzhöhe: ohne Abstand flimmern sie mit dem Boden.
    // Sie liegen außerdem gleich groß und gleich gedreht, sonst überlappen sie sich und flimmern untereinander.
    const flach = r.modell.includes('/crops_dirt');
    for (let i = 0; i < r.reihen; i += 1) {
      for (let j = 0; j < r.je; j += 1) {
        if (flach) {
          setze(r.modell, r.x + j * r.dx, r.z + i * r.dz, r.groesse, 0);
          const t = out[out.length - 1]!;
          out[out.length - 1] = { ...t, pos: [t.pos[0], t.pos[1] + FURCHEN_HOEHE, t.pos[2]] };
        } else setze(r.modell, r.x + j * r.dx + (rnd() - 0.5) * 0.4, r.z + i * r.dz, r.groesse * (0.85 + rnd() * 0.3), (Math.floor(rnd() * 4) * 90) as KenneyRotY);
      }
    }
  }
  for (const z of doc.zaeune) {
    for (let i = 1; i < z.punkte.length; i += 1) {
      const [ax, az] = z.punkte[i - 1]!;
      const [bx, bz] = z.punkte[i]!;
      // Nur achsparallele Strecken (die Teile drehen nur in rechten Winkeln).
      const quer = Math.abs(bx - ax) >= Math.abs(bz - az);
      const lang = quer ? Math.abs(bx - ax) : Math.abs(bz - az);
      const stueck = Math.max(1, Math.round(lang / z.laenge));
      for (let k = 0; k < stueck; k += 1) {
        const t = (k + 0.5) / stueck;
        // nature-kit: Zaunstücke liegen längs x.
        setze(z.modell, ax + (bx - ax) * t, az + (bz - az) * t, [lang / stueck, z.hoehe, z.hoehe], quer ? 0 : 90);
      }
    }
  }
  for (const g of doc.gruppen) {
    // Schiffe und Stege schwimmen: über Wasser zählt der Wasserspiegel statt des Grunds.
    const y = doc.meer ? Math.max(hoehe(doc, g.x, g.z), MEER_Y - senke(doc, g.x, g.z)) : hoehe(doc, g.x, g.z);
    for (const t of g.teile) out.push({ ...t, pos: [g.x + t.pos[0], y + t.pos[1], g.z + t.pos[2]] });
  }
  return out.filter(hasKenneyModel);
}
