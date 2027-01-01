/*
 * Zeichnet die neuen Häuser an der Brettgasse (`fachwerk/`, Testschalter `stadt=neu`): nahe Häuser einzeln und fein, alle
 * mittleren als ein Netz, alle fernen als ein zweites. Gebaut wird höchstens ein nahes Haus je Bild.
 */
import { mitWetter } from '@brett-und-blatt/kenney3d';
import { useGrafik } from '@brett-und-blatt/welt3d/grafik';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial, Vector3, DoubleSide } from 'three';
import type { Netz, Stufe } from '../fachwerk/bauen';
import { hausNetz, stehendeHaeuser, stufenJeHaus, type NeuesHaus } from '../fachwerk/brettgasse';
import type { Welt } from '../welt';
import { fachwerkAtlas } from './fachwerkAtlas';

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

/** Netze und Meshes einer Häuserliste; alles wird beim Wegräumen freigegeben. */
class Haeuser {
  readonly gruppe = new Group();
  private readonly stoff = mitWetter(new MeshStandardMaterial({ map: fachwerkAtlas(), vertexColors: true, side: DoubleSide, roughness: 1 }));
  private readonly nah: (Mesh | null)[];
  private readonly netze: [Netz[], Netz[]];
  private readonly sammel: [Mesh | null, Mesh | null] = [null, null];
  private readonly schluessel = ['', ''];
  stufen: Stufe[] = [];

  constructor(readonly liste: readonly NeuesHaus[]) {
    this.nah = liste.map(() => null);
    this.netze = [liste.map((h) => hausNetz(h, 1)), liste.map((h) => hausNetz(h, 2))];
  }

  private mesh(netze: readonly Netz[], schatten: boolean): Mesh {
    const m = new Mesh(geometrie(netze), this.stoff);
    m.castShadow = schatten;
    m.receiveShadow = true;
    this.gruppe.add(m);
    return m;
  }

  private weg(m: Mesh | null): void {
    if (!m) return;
    this.gruppe.remove(m);
    m.geometry.dispose();
  }

  zeige(soll: readonly Stufe[]): void {
    let gebaut = false;
    const ist = soll.map((s, i): Stufe => {
      if (s !== 0) return s;
      if (!this.nah[i]) {
        if (gebaut) return 1;
        gebaut = true;
        this.nah[i] = this.mesh([hausNetz(this.liste[i]!, 0)], true);
      }
      return 0;
    });
    this.nah.forEach((m, i) => m && (m.visible = ist[i] === 0));
    for (const k of [0, 1] as const) {
      const dabei = ist.flatMap((s, i) => (s === k + 1 ? [i] : []));
      const neu = dabei.join();
      if (neu === this.schluessel[k]) continue;
      this.schluessel[k] = neu;
      this.weg(this.sammel[k]);
      this.sammel[k] = dabei.length ? this.mesh(dabei.map((i) => this.netze[k][i]!), k === 0) : null;
    }
    this.stufen = ist;
  }

  dispose(): void {
    for (const m of [...this.nah, ...this.sammel]) this.weg(m);
    this.stoff.dispose();
  }
}

export function Fachwerk({ welt }: { welt: Welt }) {
  const { stufe } = useGrafik();
  const liste = useMemo(() => stehendeHaeuser(welt.teile), [welt]);
  const haeuser = useMemo(() => new Haeuser(liste), [liste]);
  useEffect(() => () => haeuser.dispose(), [haeuser]);
  const auge = useRef(new Vector3());
  useFrame(({ camera, gl }) => {
    camera.getWorldPosition(auge.current);
    // In der Brille nie mehr als die zweite Stufe: Alles wird zweimal gezeichnet.
    const grafik = gl.xr.isPresenting ? Math.min(stufe, 1) : stufe;
    haeuser.zeige(stufenJeHaus(haeuser.liste, auge.current.x, auge.current.z, grafik, haeuser.stufen));
  });
  return <primitive object={haeuser.gruppe} />;
}
