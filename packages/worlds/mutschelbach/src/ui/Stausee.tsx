/*
 * Zeichnet den Stausee (`../stausee/`): Asphaltwände, Krone mit Mauer und Zaun, Einlaufturm mit Brücke, Sendemast,
 * Infotafel, Wald ringsum und während einer Runde das Wasser, die Türme und die Mitspieler. Wasserstand und Höhen
 * stehen in `lageRef`; danach richtet sich auch die eigene Figur.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, InstancedMesh, Mesh, MeshLambertMaterial, Object3D, SRGBColorSpace } from 'three';
import { AUSSEN, FUSS, GRUND_Y, INNEN, KRONE_Y, RAMPE, SEE, rampenY, seePunkt, seewegAbstand } from '../stausee/form';
import { ACHALM } from '../geografie';
import { landwegDistance } from '../kranz';
import { BRUECKE, EINLAUF, MAST, SEE_PLAETZE, SEE_SOCKEL, SEE_TAFEL, STOCK_H } from '../stausee/platz';
import { netz, type Teil } from './netz';

/** Weiter weg wird nichts gezeichnet, ebenso wenig deutlich hinter dem Nebel (Brille, sparsam). */
const SICHTWEITE = 700;
const SEGMENTE = 96;
const HOECHSTE = 24;
const BAEUME = 700;

export interface SeeLage {
  aktiv: boolean;
  /** Eigener Platz; `null`: nur zuschauen. */
  ich: number | null;
  /** Steht die eigene Figur noch auf ihrem Turm (nicht nass, nicht gerettet)? */
  reitet: boolean;
  ziel: number[];
  ist: number[];
  /** Wer schon nass ist (für die Figuren). */
  nass: boolean[];
  /** Wasserstand in Stockwerken laut Spiel und angezeigt. */
  wasser: number;
  wasserIst: number;
}

export const neueSeeLage = (): SeeLage => ({ aktiv: false, ich: 0, reitet: false, ziel: [], ist: [], nass: [], wasser: -3, wasserIst: -3 });

export const seeFarbe = (platz: number): string => `hsl(${Math.round((platz * 137.508 + 20) % 360)}, 70%, 48%)`;

type Punkt = readonly [number, number, number];

/** Band zwischen zwei Ringen (je ein Punkt pro Winkel). */
function band(a: (w: number) => Punkt, b: (w: number) => Punkt, von = 0, bis = Math.PI * 2, n = SEGMENTE): BufferGeometry {
  const pos: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const w0 = von + ((bis - von) * i) / n;
    const w1 = von + ((bis - von) * (i + 1)) / n;
    const [p, q, r, s] = [a(w0), a(w1), b(w1), b(w0)];
    pos.push(...p, ...r, ...q, ...p, ...s, ...r);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}

const ring = (d: number, y: number) => (w: number): Punkt => {
  const [x, z] = seePunkt(w, d);
  return [x, y, z];
};

const rampe = (d: number) => (w: number): Punkt => {
  const [x, z] = seePunkt(w, d);
  return [x, (rampenY((w * 180) / Math.PI) ?? GRUND_Y) + 0.15, z];
};

/** Innerer Fuß der Wand: in der Auffahrt ihre äußere Kante samt Höhe. */
const wandFuss = (w: number): Punkt => ((w * 180) / Math.PI >= RAMPE.von && (w * 180) / Math.PI <= RAMPE.bis ? rampe(FUSS + RAMPE.breite)(w) : ring(FUSS, GRUND_Y)(w));

/** Wie weit die Wand in Höhe `y` vom Umriss entfernt ist. */
const wandAbstand = (y: number) => FUSS + ((INNEN - FUSS) * (y - GRUND_Y)) / (KRONE_Y - GRUND_Y);

function tafelBild(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const g = c.getContext('2d')!;
  g.fillStyle = '#35566b';
  g.fillRect(0, 0, 512, 384);
  g.fillStyle = '#f4f1ea';
  g.fillRect(16, 16, 480, 352);
  g.fillStyle = '#22333f';
  g.textAlign = 'center';
  g.font = 'bold 52px system-ui, sans-serif';
  g.fillText('Stausee Glems', 256, 90);
  g.font = '30px system-ui, sans-serif';
  ['Das Becken läuft voll.', 'Rechne, baue deinen Turm', 'und rette dich auf die Krone!', 'Vorbild: 900 000 m³ Wasser'].forEach((t, i) => g.fillText(t, 256, 160 + i * 52));
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

export function Stausee({ y, lageRef, nebelEnde }: { y: (x: number, z: number) => number; lageRef: RefObject<SeeLage>; nebelEnde: number }) {
  const gruppe = useRef<Group>(null);
  const wasser = useRef<Mesh>(null);
  const bauten = useMemo(() => {
    // Der Grund als Fächer zur Mitte.
    const boden = band(() => [SEE.x, GRUND_Y + 0.12, SEE.z], ring(FUSS, GRUND_Y + 0.12));
    const wand = band(wandFuss, ring(INNEN, KRONE_Y + 0.15));
    const marken = [6, 12, 18].map((s) => {
      const h = GRUND_Y + s * STOCK_H;
      return band(ring(wandAbstand(h) - 0.12, h), ring(wandAbstand(h + 0.25) - 0.12, h + 0.25));
    });
    const krone = band(ring(INNEN, KRONE_Y + 0.15), ring(AUSSEN, KRONE_Y + 0.15));
    const bahn = band(rampe(FUSS), rampe(FUSS + RAMPE.breite), (RAMPE.von * Math.PI) / 180, (RAMPE.bis * Math.PI) / 180, 32);
    // Die Stirnseite der Auffahrt zum Becken hin.
    const stuetze = band(ring(FUSS, GRUND_Y), rampe(FUSS), (RAMPE.von * Math.PI) / 180, (RAMPE.bis * Math.PI) / 180, 32);
    const mauer = band(ring(INNEN + 0.3, KRONE_Y), ring(INNEN + 0.3, KRONE_Y + 0.6));
    const gelaender = band(ring(INNEN + 0.3, KRONE_Y + 1), ring(INNEN + 0.3, KRONE_Y + 1.1));
    const teile: Teil[] = [];
    for (let grad = 0; grad < 360; grad += 3) {
      const [x, z] = seePunkt((grad * Math.PI) / 180, INNEN + 0.3);
      teile.push([new BoxGeometry(0.1, 0.55, 0.1), '#5c646b', [x, KRONE_Y + 0.85, z]]);
    }
    // Brücke: Deck und Geländer.
    const [ax, az] = BRUECKE.von;
    const [bx, bz] = BRUECKE.bis;
    const lang = Math.hypot(bx - ax, bz - az);
    const dreh = -Math.atan2(bz - az, bx - ax);
    const mitte: Punkt = [(ax + bx) / 2, KRONE_Y, (az + bz) / 2];
    teile.push([new BoxGeometry(lang, 0.4, BRUECKE.breite), '#8f969d', [mitte[0], KRONE_Y - 0.05, mitte[2]], [0, dreh, 0]]);
    for (const s of [-1, 1]) {
      const [dx, dz] = [(-(bz - az) / lang) * s * (BRUECKE.breite / 2), ((bx - ax) / lang) * s * (BRUECKE.breite / 2)];
      teile.push([new BoxGeometry(lang, 0.12, 0.12), '#4d555c', [mitte[0] + dx, KRONE_Y + 1.1, mitte[2] + dz], [0, dreh, 0]]);
    }
    // Einlaufturm: unten vom Wasser dunkel, oben weiß mit Fensterschlitzen.
    const turmH = EINLAUF.oben - GRUND_Y;
    teile.push([new CylinderGeometry(EINLAUF.r + 0.08, EINLAUF.r + 0.08, 6, 24), '#9a9484', [EINLAUF.x, GRUND_Y + 3, EINLAUF.z]]);
    teile.push([new CylinderGeometry(EINLAUF.r, EINLAUF.r, turmH, 24), '#f1eee6', [EINLAUF.x, GRUND_Y + turmH / 2, EINLAUF.z]]);
    for (let k = -2; k <= 2; k += 1) {
      const a = 0.9 + k * 0.32;
      teile.push([new BoxGeometry(0.4, 2.2, 0.3), '#333333', [EINLAUF.x + Math.sin(a) * EINLAUF.r, EINLAUF.oben - 4, EINLAUF.z + Math.cos(a) * EINLAUF.r], [0, a, 0]]);
    }
    // Sendemast.
    const fuss = y(MAST.x, MAST.z);
    for (let h = 0; h < MAST.h; h += 3) {
      const b = 4 * (1 - h / (MAST.h * 1.25));
      teile.push([new BoxGeometry(b, 0.25, b), h % 12 < 6 ? '#c9473a' : '#e8e8e8', [MAST.x, fuss + h, MAST.z]]);
    }
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) teile.push([new BoxGeometry(0.2, MAST.h, 0.2), '#777777', [MAST.x + dx, fuss + MAST.h / 2, MAST.z + dz]]);
    // Pfosten der Tafel.
    const ty = y(SEE_TAFEL.x, SEE_TAFEL.z);
    for (const dx of [-1.1, 1.1]) teile.push([new BoxGeometry(0.18, 1.4, 0.18), '#35566b', [SEE_TAFEL.x + dx, ty + 0.7, SEE_TAFEL.z]]);
    teile.push([new BoxGeometry(2.5, 1.9, 0.14), '#35566b', [SEE_TAFEL.x, ty + 1.95, SEE_TAFEL.z]]);
    return { boden, wand, marken, krone, bahn, stuetze, mauer, gelaender, klein: netz(teile) };
  }, [y]);
  const baeume = useMemo(() => {
    const mesh = new InstancedMesh(new ConeGeometry(2.6, 8, 6), new MeshLambertMaterial(), BAEUME);
    const o = new Object3D();
    const farbe = new Color();
    let saat = 7;
    const zufall = () => (saat = (saat * 16807) % 2147483647) / 2147483647;
    let n = 0;
    while (n < BAEUME) {
      const w = zufall() * Math.PI * 2;
      const [x, z] = seePunkt(w, AUSSEN + 34 + zufall() * 90);
      // Nach Norden zum Weg bleibt eine Schneise.
      if (Math.abs(x - SEE.x) < 14 && z < SEE.z) continue;
      // Oststraße, Wanderweg und Achalm bleiben frei.
      if (landwegDistance(x, z) < 7 || seewegAbstand(x, z) < 5 || Math.hypot(x - ACHALM.x, z - ACHALM.z) < 130) continue;
      const s = 0.6 + zufall() * 0.8;
      o.position.set(x, y(x, z) + 4 * s - 0.3, z);
      o.scale.setScalar(s);
      o.updateMatrix();
      mesh.setMatrixAt(n, o.matrix);
      mesh.setColorAt(n, farbe.set(['#2f5d36', '#3f7040', '#5a8a3c'][n % 3]!));
      n += 1;
    }
    return mesh;
  }, [y]);
  const flaeche = useMemo(() => new BufferGeometry(), []);
  const bloecke = useMemo(() => {
    const mesh = new InstancedMesh(new BoxGeometry(1.8, STOCK_H * 0.94, 1.8), new MeshLambertMaterial(), SEE_PLAETZE * HOECHSTE);
    // Die Punktfarben müssen vor dem ersten Zeichnen angelegt sein.
    mesh.setColorAt(0, new Color('#ffffff'));
    mesh.count = 0;
    mesh.frustumCulled = false;
    return mesh;
  }, []);
  // Die anderen als einfache Klötzchen-Figuren: 31 volle Figuren wären für ein Handy zu viel.
  const figuren = useMemo(() => {
    const g = netz([
      [new BoxGeometry(0.7, 0.8, 0.45), '#ffffff', [0, 0.85, 0]],
      [new BoxGeometry(0.55, 0.55, 0.55), '#ffd9b0', [0, 1.55, 0]],
      [new BoxGeometry(0.22, 0.45, 0.3), '#555a70', [-0.2, 0.22, 0]],
      [new BoxGeometry(0.22, 0.45, 0.3), '#555a70', [0.2, 0.22, 0]],
    ]);
    const mesh = new InstancedMesh(g, new MeshLambertMaterial({ vertexColors: true }), SEE_PLAETZE);
    mesh.setColorAt(0, new Color('#ffffff'));
    mesh.count = 0;
    mesh.frustumCulled = false;
    return mesh;
  }, []);
  const bild = useMemo(tafelBild, []);
  /** Je Platz: zwei Töne für die Stockwerke und einer für die Figur. */
  const farben = useMemo(
    () => Array.from({ length: SEE_PLAETZE }, (_, p) => [new Color(seeFarbe(p)).offsetHSL(0, -0.25, 0.14), new Color(seeFarbe(p)).offsetHSL(0, -0.25, 0.2), new Color(seeFarbe(p)).lerp(new Color('#ffffff'), 0.25)] as const),
    [],
  );
  const hilfe = useMemo(() => new Object3D(), []);
  useEffect(
    () => () => {
      for (const g of [bauten.boden, bauten.wand, ...bauten.marken, bauten.krone, bauten.bahn, bauten.stuetze, bauten.mauer, bauten.gelaender, bauten.klein, flaeche]) g.dispose();
      for (const m of [baeume, bloecke, figuren]) {
        m.geometry.dispose();
        (m.material as MeshLambertMaterial).dispose();
      }
      bild.dispose();
    },
    [bauten, baeume, bloecke, figuren, flaeche, bild],
  );
  useLayoutEffect(() => {
    for (const m of [baeume]) if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [bloecke, figuren, baeume]);
  const stand = useRef(Number.NaN);

  useFrame(({ camera, clock }, dtRaw) => {
    const nah = Math.hypot(camera.position.x - SEE.x, camera.position.z - SEE.z) < Math.min(SICHTWEITE, nebelEnde + 100);
    if (gruppe.current) gruppe.current.visible = nah;
    const lage = lageRef.current;
    const dt = Math.min(dtRaw, 0.05);
    // Wasser: gleitet dem Spielstand nach.
    lage.wasserIst += (lage.wasser - lage.wasserIst) * Math.min(1, dt * 1.5);
    const h = Math.min(HOECHSTE, lage.wasserIst) * STOCK_H;
    const nass = lage.aktiv && h > 0.02;
    if (wasser.current) wasser.current.visible = nass;
    if (nass) {
      if (!(Math.abs(h - stand.current) < 0.05)) {
        stand.current = h;
        const g = band(() => [SEE.x, GRUND_Y + h, SEE.z], ring(wandAbstand(GRUND_Y + h) - 0.05, GRUND_Y + h));
        flaeche.setAttribute('position', g.getAttribute('position'));
        flaeche.setAttribute('normal', g.getAttribute('normal'));
        flaeche.computeBoundingSphere();
        g.dispose();
      }
      if (wasser.current) wasser.current.position.y = Math.sin(clock.elapsedTime * 1.6) * 0.04;
    }
    let n = 0;
    let koepfe = 0;
    for (let p = 0; p < SEE_PLAETZE; p += 1) {
      const da = lage.aktiv && p < lage.ziel.length;
      const ziel = da ? lage.ziel[p]! : 0;
      const ist = lage.ist[p] ?? 0;
      lage.ist[p] = Math.abs(ziel - ist) <= 2 * dt ? ziel : ist + Math.sign(ziel - ist) * 2 * dt;
      const hoch = lage.ist[p]!;
      const [x, z] = SEE_SOCKEL[p]!;
      for (let i = 0; i < Math.ceil(hoch - 1e-6); i += 1) {
        const oben = Math.min(hoch, i + 1);
        hilfe.position.set(x, GRUND_Y + oben * STOCK_H - STOCK_H / 2, z);
        hilfe.updateMatrix();
        bloecke.setMatrixAt(n, hilfe.matrix);
        bloecke.setColorAt(n, farben[p]![i % 2]!);
        n += 1;
      }
      // Die eigene Figur zeichnet die Welt selbst; wer nass ist, verschwindet vom Turm.
      if (da && p !== lage.ich && !lage.nass[p]) {
        hilfe.position.set(x, GRUND_Y + hoch * STOCK_H, z);
        hilfe.updateMatrix();
        figuren.setMatrixAt(koepfe, hilfe.matrix);
        figuren.setColorAt(koepfe, farben[p]![2]!);
        koepfe += 1;
      }
    }
    bloecke.count = n;
    bloecke.instanceMatrix.needsUpdate = true;
    if (bloecke.instanceColor) bloecke.instanceColor.needsUpdate = true;
    figuren.count = koepfe;
    figuren.instanceMatrix.needsUpdate = true;
    if (figuren.instanceColor) figuren.instanceColor.needsUpdate = true;
  });

  const flach = (g: BufferGeometry, farbe: string) => (
    <mesh geometry={g}>
      <meshLambertMaterial color={farbe} side={DoubleSide} flatShading />
    </mesh>
  );
  return (
    <group ref={gruppe}>
      {flach(bauten.boden, '#55595c')}
      {flach(bauten.wand, '#77736c')}
      {bauten.marken.map((g, i) => (
        <mesh key={i} geometry={g}>
          <meshLambertMaterial color="#d8d2c4" side={DoubleSide} />
        </mesh>
      ))}
      {flach(bauten.krone, '#b9b4a8')}
      {flach(bauten.bahn, '#8a857c')}
      {flach(bauten.stuetze, '#6a665f')}
      {flach(bauten.mauer, '#e2e0d8')}
      {flach(bauten.gelaender, '#5c646b')}
      <mesh geometry={bauten.klein}>
        <meshLambertMaterial vertexColors />
      </mesh>
      <mesh position={[SEE_TAFEL.x, y(SEE_TAFEL.x, SEE_TAFEL.z) + 1.95, SEE_TAFEL.z - 0.09]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[2.4, 1.8]} />
        <meshBasicMaterial map={bild} />
      </mesh>
      <mesh ref={wasser} geometry={flaeche} visible={false}>
        <meshLambertMaterial color="#2f9d98" transparent opacity={0.82} side={DoubleSide} />
      </mesh>
      <primitive object={baeume} />
      <primitive object={bloecke} />
      <primitive object={figuren} />
    </group>
  );
}
