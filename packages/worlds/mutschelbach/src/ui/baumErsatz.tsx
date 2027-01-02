/*
 * Comic-Bäume statt der Kenney-Bäume (`baum/kenney.ts`). `BaumMerged` ist `KenneyMerged` mit diesem Ersatz: In der Ferne
 * stecken einfache runde Formen im selben Netz wie bisher das Modell. Nahe und mittlere Bäume zeichnet `NaheBaeume` mit
 * feinen Formen, je Art und Stufe ein `InstancedMesh`; das Netz lässt sie solange im Kreis um die Kamera aus (`loch`).
 * Schwache Geräte bekommen nur die festen Formen mit höchstens so vielen Dreiecken wie vorher. `baum=alt` lässt alles beim Alten.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshStandardMaterial, type Group, type Mesh, type Object3D } from 'three';
import { KENNEY_WIND, KenneyMerged, BODEN_WETTER, placementMatrix, type KenneyErsatz, type KenneyMergedProps, type KenneyPlacement } from '@brett-und-blatt/kenney3d';
import { fingerGeraet, useDetailStufe } from '@brett-und-blatt/welt3d/boden';
import { sparGeraet, useGrafik } from '@brett-und-blatt/welt3d/grafik';
import { geteilteForm, type Art, type Guete } from '../baum/form';
import { baumArt, baumTeil, einpassen, laubFarbe } from '../baum/kenney';
import { NEUE_BAEUME, stufungFuer } from '../baum/wahl';
import { wildSource } from '../wildwald';
import { neuesLoch } from './baumStoff';
import { baumStoff } from './Trauf';

/** So viele Dreiecke hat ein Baum im Netz höchstens, wenn nahe Bäume feiner gezeichnet werden. */
const FERN_DREIECKE = 56;

/** Ein Baum, wie er nah gezeichnet wird. */
interface Nah {
  x: number;
  z: number;
  art: Art;
  matrix: Matrix4;
  farbe: Color;
}

const loch = neuesLoch();
/** Die gebauten Netze, deren Bäume nah fein gezeichnet werden. */
const gruppen = new Set<Group>();
let stand = 0;

function nahBaum(p: KenneyPlacement, art: Art): Nah {
  return { x: p.pos[0], z: p.pos[2], art, matrix: placementMatrix(p).multiply(einpassen(p, art)), farbe: laubFarbe(p, art) };
}

const MIT_LOCH: KenneyErsatz = {
  id: 'baum-loch',
  loch,
  teil: (p, dreiecke) => {
    const art = baumArt(p);
    return art && { ...baumTeil(p, art, Math.min(dreiecke, FERN_DREIECKE)), merke: nahBaum(p, art) };
  },
  gebaut: (group) => {
    gruppen.add(group);
    stand += 1;
    return () => {
      gruppen.delete(group);
      stand += 1;
    };
  },
};

/** Nur feste Formen, nie teurer als das Modell. */
export const FESTE_BAEUME: KenneyErsatz = {
  id: 'baum-fest',
  teil: (p, dreiecke) => {
    const art = baumArt(p);
    return art && baumTeil(p, art, dreiecke);
  },
};

/** Wie `KenneyMerged`, Bäume als Comic-Bäume. `fern`: ohne feine Formen aus der Nähe (andere Szenen, Kulissen). */
export function BaumMerged({ fern = false, ...props }: KenneyMergedProps & { fern?: boolean }) {
  const detail = useDetailStufe();
  const fest = fern || sparGeraet() || detail === 'schlicht';
  return <KenneyMerged {...props} ersatz={NEUE_BAEUME ? (fest ? FESTE_BAEUME : MIT_LOCH) : undefined} />;
}

/** Wind wie bei den Netzen und Schnee auf der Krone, für die instanzierten Bäume. */
function mitWindUndSchnee(m: MeshStandardMaterial): MeshStandardMaterial {
  const vorher = m.onBeforeCompile.bind(m);
  const schluessel = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (shader, renderer) => {
    vorher(shader, renderer);
    Object.assign(shader.uniforms, KENNEY_WIND, { uSchneeDecke: BODEN_WETTER.uSchneeDecke, uWetterAn: BODEN_WETTER.uWetterAn });
    shader.vertexShader = `uniform vec2 uWind;\nuniform float uWindZeit;\n${shader.vertexShader}`.replace(
      '#include <project_vertex>',
      `{
  float welle = sin(uWindZeit * 2.1 - dot(instanceMatrix[3].xz, vec2(0.31, 0.23)));
  vec2 w = uWind * (0.7 + 0.45 * welle) * 0.03 * max(0.0, position.y + 1.4);
  transformed.x += dot(w, normalize(instanceMatrix[0].xz));
  transformed.z += dot(w, normalize(instanceMatrix[2].xz));
}
#include <project_vertex>`,
    );
    shader.fragmentShader = `uniform float uSchneeDecke;\nuniform float uWetterAn;\n${shader.fragmentShader}`.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
  if (uWetterAn > 0.0 && uSchneeDecke > 0.0) {
    float oben = smoothstep(0.45, 0.75, inverseTransformDirection(normal, viewMatrix).y);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.87, 0.93), oben * smoothstep(0.0, 0.7, uSchneeDecke) * 0.75);
  }`,
    );
  };
  m.customProgramCacheKey = () => `${schluessel()}|wind-schnee`;
  return m;
}

const ARTEN = ['buche', 'fichte', 'schirm'] as const;
/** Höchstens so viele je Art, nah und mittel. */
const PLATZ = [700, 2200] as const;
/** So weit (Meter) muss die Kamera gewandert sein, bis neu ausgewählt wird. */
const SCHRITT = 3;

const zuSehen = (o: Object3D | null): boolean => {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
};

class Feld {
  /** Je Art nah, dann je Art mittel. */
  readonly netze: readonly InstancedMesh[];
  private readonly zahl = new Array<number>(6).fill(0);
  private guete: Guete | null = null;
  private x = Infinity;
  private z = Infinity;
  private merkmal = '';

  constructor(private readonly stoffe: readonly MeshStandardMaterial[]) {
    this.netze = [0, 1].flatMap((stufe) =>
      ARTEN.map((art) => {
        const m = new InstancedMesh(geteilteForm(art, stufe ? 'mittel' : 'nah', 'normal'), stoffe[stufe]!, PLATZ[stufe]!);
        m.instanceColor = new InstancedBufferAttribute(new Float32Array(PLATZ[stufe]! * 3), 3);
        m.instanceMatrix.setUsage(DynamicDrawUsage);
        m.count = 0;
        m.visible = false;
        m.frustumCulled = false;
        m.matrixAutoUpdate = false;
        m.userData.keinSchattenwurf = true;
        m.raycast = () => {};
        return m;
      }),
    );
  }

  pruefe(x: number, z: number, guete: Guete, nah: number, mittel: number): void {
    if (guete !== this.guete) {
      this.guete = guete;
      this.netze.forEach((m, n) => (m.geometry = geteilteForm(ARTEN[n % 3]!, n < 3 ? 'nah' : 'mittel', guete)));
      this.x = Infinity;
    }
    // Welche Netze gerade sichtbar sind (Sichtweite je Zelle), gehört zum Stand.
    let sichtbar = 0;
    for (const g of gruppen) if (zuSehen(g)) for (const c of g.children) if (c.visible) sichtbar += 1;
    const merkmal = `${stand}|${wildSource.version}|${sichtbar}|${nah}|${mittel}`;
    if (merkmal === this.merkmal && Math.hypot(x - this.x, z - this.z) < SCHRITT) return;
    this.merkmal = merkmal;
    this.x = Math.fround(x);
    this.z = Math.fround(z);
    loch.uLochMitte.value.set(this.x, this.z);
    loch.uLochWeit.value = mittel;
    this.fuelle(nah * nah, mittel * mittel);
  }

  private fuelle(nah2: number, weit2: number): void {
    const { zahl, x, z } = this;
    zahl.fill(0);
    for (const g of gruppen) {
      if (!zuSehen(g)) continue;
      for (const zelle of g.children as Mesh[]) {
        const baeume = zelle.geometry.userData.ersatz as Nah[] | undefined;
        if (!baeume || !zelle.visible) continue;
        for (const b of baeume) {
          const d2 = (b.x - x) ** 2 + (b.z - z) ** 2;
          if (d2 >= weit2 || wildSource.has(b.x, b.z)) continue;
          const stufe = d2 < nah2 ? 0 : 1;
          const n = stufe * 3 + ARTEN.indexOf(b.art);
          const k = zahl[n]!;
          if (k >= PLATZ[stufe]) continue;
          b.matrix.toArray(this.netze[n]!.instanceMatrix.array, k * 16);
          b.farbe.toArray(this.netze[n]!.instanceColor!.array, k * 3);
          zahl[n] = k + 1;
        }
      }
    }
    this.netze.forEach((m, n) => {
      m.count = zahl[n]!;
      m.visible = m.count > 0;
      if (!m.visible) return;
      m.instanceMatrix.clearUpdateRanges();
      m.instanceMatrix.addUpdateRange(0, m.count * 16);
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor!.clearUpdateRanges();
      m.instanceColor!.addUpdateRange(0, m.count * 3);
      m.instanceColor!.needsUpdate = true;
    });
  }

  dispose(): void {
    for (const m of this.netze) m.dispose();
    for (const s of this.stoffe) s.dispose();
    loch.uLochWeit.value = 0;
  }
}

/** Zeichnet die nahen Bäume aller `BaumMerged` fein; einmal in der Bühne. */
export function NaheBaeume() {
  const detail = useDetailStufe();
  const { weite } = useGrafik();
  const spar = sparGeraet() || detail === 'schlicht';
  const feld = useMemo(
    () => (NEUE_BAEUME && !spar ? new Feld([mitWindUndSchnee(baumStoff(undefined, { muster: true })), mitWindUndSchnee(baumStoff())]) : null),
    [spar],
  );
  useEffect(() => () => feld?.dispose(), [feld]);
  const takt = useRef(0);
  useFrame(({ camera, gl }) => {
    takt.current = (takt.current + 1) % 4;
    if (!feld || takt.current !== 3) return;
    // In der Brille bleiben die festen Formen.
    if (gl.xr.isPresenting) {
      loch.uLochWeit.value = 0;
      for (const m of feld.netze) m.visible = false;
      return;
    }
    const { guete, nah, mittel } = stufungFuer(false, fingerGeraet(), weite);
    feld.pruefe(camera.position.x, camera.position.z, guete, nah, mittel);
  });
  return (
    <>
      {feld?.netze.map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
    </>
  );
}
