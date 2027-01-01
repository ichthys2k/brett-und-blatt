/*
 * Zeichnet die neuen Häuser der neuen Stadt (`fachwerk/`, Testschalter `stadt=neu`). Mittlere und ferne Stufe liegen je
 * Rasterzelle als feste Netze bereit; beim Laufen wird nur ihr Index umgeschrieben, nichts neu gebaut. Nahe Häuser sind
 * eigene feine Netze, höchstens eines entsteht je Bild, die zuletzt gebrauchten bleiben liegen. Verdeckte Häuser fallen
 * über das Sichtsieb weg.
 */
import { mitWetter, type KenneySieve } from '@brett-und-blatt/kenney3d';
import { useGrafik } from '@brett-und-blatt/welt3d/grafik';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { BufferGeometry, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Uint32BufferAttribute } from 'three';
import type { Netz, Stufe } from '../fachwerk/bauen';
import { hausNetz, REICHWEITE, stehendeHaeuser, stufenJeHaus, type NeuesHaus } from '../fachwerk/brettgasse';
import type { Welt } from '../welt';
import { fachwerkAtlas } from './fachwerkAtlas';

/** Kantenlänge der Zellen in Metern: wenige Zeichenaufrufe, und außer Sicht fällt eine ganze Zelle weg. */
const ZELLE = 48;

export function geometrie(netze: readonly Netz[]): BufferGeometry {
  const g = new BufferGeometry();
  const lege = (name: string, teil: 'p' | 'n' | 'c' | 't', breite: number) => {
    const alle = new Float32Array(netze.reduce((s, n) => s + n[teil].length, 0));
    let i = 0;
    for (const n of netze) {
      alle.set(n[teil], i);
      i += n[teil].length;
    }
    g.setAttribute(name, new Float32BufferAttribute(alle, breite));
  };
  lege('position', 'p', 3);
  lege('normal', 'n', 3);
  lege('color', 'c', 3);
  lege('uv', 't', 2);
  g.computeBoundingSphere();
  return g;
}

type Box = [number, number, number, number, number, number];

/** Ein Sammelnetz (mittel oder fern) einer Zelle: je Haus ein Stück, gezeichnet wird, was im Index steht. */
interface Sammel {
  mesh: Mesh;
  stuecke: { haus: number; von: number; anzahl: number }[];
  /** Zuletzt in den Index geschriebene Häuser. */
  stand: string;
}

class Haeuser {
  readonly gruppe = new Group();
  private readonly stoff = mitWetter(new MeshStandardMaterial({ map: fachwerkAtlas(), vertexColors: true, side: DoubleSide, roughness: 1 }));
  private readonly sammel: [Sammel[], Sammel[]] = [[], []];
  private readonly nah = new Map<number, Mesh>();
  readonly boxen: Box[] = [];
  stufen: Stufe[] = [];

  constructor(readonly liste: readonly NeuesHaus[]) {
    this.gruppe.name = 'stadt-haeuser';
    const zellen = new Map<string, number[]>();
    liste.forEach((h, i) => {
      const key = `${Math.floor(h.x / ZELLE)},${Math.floor(h.z / ZELLE)}`;
      const z = zellen.get(key);
      if (z) z.push(i);
      else zellen.set(key, [i]);
    });
    for (const haeuser of zellen.values()) {
      for (const k of [0, 1] as const) {
        const netze = haeuser.map((i) => hausNetz(liste[i]!, k === 0 ? 1 : 2));
        let von = 0;
        const stuecke = haeuser.map((haus, j) => {
          const anzahl = netze[j]!.p.length / 3;
          const s = { haus, von, anzahl };
          von += anzahl;
          if (k === 0) this.boxen[haus] = kasten(netze[j]!);
          return s;
        });
        const geo = geometrie(netze);
        geo.setIndex(new Uint32BufferAttribute(new Uint32Array(von), 1));
        const mesh = this.mesh(geo, k === 0);
        mesh.visible = false;
        this.sammel[k].push({ mesh, stuecke, stand: '' });
      }
    }
  }

  private mesh(geo: BufferGeometry, schatten: boolean): Mesh {
    const m = new Mesh(geo, this.stoff);
    m.matrixAutoUpdate = false;
    m.castShadow = schatten;
    m.receiveShadow = true;
    this.gruppe.add(m);
    return m;
  }

  /** Baut höchstens ein fehlendes nahes Haus und legt die am längsten ungebrauchten weg. */
  private baueNah(soll: readonly Stufe[], behalten: number): void {
    const fehlt = soll.findIndex((s, i) => s === 0 && !this.nah.has(i));
    if (fehlt < 0) return;
    this.nah.set(fehlt, this.mesh(geometrie([hausNetz(this.liste[fehlt]!, 0)]), true));
    for (const [i, m] of this.nah) {
      if (this.nah.size <= behalten) break;
      if (soll[i] === 0) continue;
      this.gruppe.remove(m);
      m.geometry.dispose();
      this.nah.delete(i);
    }
  }

  zeige(soll: readonly Stufe[], verdeckt: readonly boolean[], behalten: number): void {
    this.baueNah(soll, behalten);
    // Bis ein nahes Haus gebaut ist, steht an seiner Stelle die mittlere Stufe.
    const ist = soll.map((s, i): Stufe => (s === 0 && !this.nah.has(i) ? 1 : s));
    // Über eine Kopie: Neu eingereiht (zuletzt gebraucht) liefe eine Map sonst endlos weiter.
    for (const [i, m] of Array.from(this.nah)) {
      m.visible = ist[i] === 0 && !verdeckt[i];
      if (ist[i] === 0) {
        this.nah.delete(i);
        this.nah.set(i, m);
      }
    }
    for (const k of [0, 1] as const) {
      for (const s of this.sammel[k]) {
        let stand = '';
        for (const t of s.stuecke) stand += ist[t.haus] === k + 1 && !verdeckt[t.haus] ? '1' : '0';
        if (stand === s.stand) continue;
        s.stand = stand;
        const index = s.mesh.geometry.getIndex()!;
        const array = index.array as Uint32Array;
        let n = 0;
        s.stuecke.forEach((t, j) => {
          if (stand[j] !== '1') return;
          for (let i = 0; i < t.anzahl; i += 1) array[n + i] = t.von + i;
          n += t.anzahl;
        });
        s.mesh.geometry.setDrawRange(0, n);
        index.needsUpdate = true;
        s.mesh.visible = n > 0;
      }
    }
    this.stufen = ist;
  }

  dispose(): void {
    for (const m of this.gruppe.children) (m as Mesh).geometry.dispose();
    this.gruppe.clear();
    this.stoff.dispose();
  }
}

function kasten(n: Netz): Box {
  const box: Box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n.p.length; i += 1) {
    const a = i % 3;
    box[a] = Math.min(box[a]!, n.p[i]!);
    box[a + 3] = Math.max(box[a + 3]!, n.p[i]!);
  }
  return box;
}

export function Fachwerk({ welt, sieb, state }: { welt: Welt; sieb?: KenneySieve | undefined; state: RefObject<{ pos: readonly [number, number, number] } | null> }) {
  const { stufe } = useGrafik();
  const liste = useMemo(() => stehendeHaeuser(welt.teile, welt.zeilenHaeuser), [welt]);
  const haeuser = useMemo(() => new Haeuser(liste), [liste]);
  useEffect(() => () => haeuser.dispose(), [haeuser]);
  /** Zuletzt gerechnet: Ort, Grafikstufe, Sieb. Nur bei Bewegung wird neu gerechnet. */
  const zuletzt = useRef<{ haeuser: Haeuser | null; x: number; z: number; grafik: number; version: number; soll: Stufe[]; verdeckt: boolean[] }>({ haeuser: null, x: 0, z: 0, grafik: -1, version: -1, soll: [], verdeckt: [] });
  useFrame(({ gl }) => {
    const pos = state.current?.pos;
    if (!pos) return;
    // In der Brille nie mehr als die zweite Stufe: Alles wird zweimal gezeichnet.
    const grafik = gl.xr.isPresenting ? Math.min(stufe, 1) : stufe;
    const z = zuletzt.current;
    const version = sieb?.version ?? -1;
    if (z.haeuser !== haeuser || z.grafik !== grafik || Math.hypot(pos[0] - z.x, pos[2] - z.z) > 0.75) {
      z.soll = stufenJeHaus(haeuser.liste, pos[0], pos[2], grafik, haeuser.stufen);
      z.x = pos[0];
      z.z = pos[2];
      z.grafik = grafik;
      z.version = -2;
    }
    if (z.version !== version || z.haeuser !== haeuser) {
      z.verdeckt = haeuser.boxen.map((b) => sieb?.hidden(b) ?? false);
      z.version = version;
    }
    z.haeuser = haeuser;
    haeuser.zeige(z.soll, z.verdeckt, (REICHWEITE[grafik] ?? REICHWEITE[1]).hoechstens + 8);
  });
  return <primitive object={haeuser.gruppe} />;
}
