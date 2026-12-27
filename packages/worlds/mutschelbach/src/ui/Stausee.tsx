/*
 * Zeichnet den Stausee (`../stausee/`): Asphaltwände, Krone mit Mauer und Zaun, Einlaufturm mit Brücke, Sendemast,
 * Infotafel, Wald ringsum und während einer Runde das Wasser, die Türme und die Mitspieler. Wasserstand und Höhen
 * stehen in `lageRef`; danach richtet sich auch die eigene Figur.
 */
import { HIMMEL_SPIEGEL } from '@brett-und-blatt/welt3d/stoffe';
import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, Object3D, RingGeometry, SRGBColorSpace } from 'three';
import { AUSSEN, FUSS, GRUND_Y, INNEN, KRONE_Y, RAMPE, SEE, rampenY, seePunkt, seewegAbstand } from '../stausee/form';
import { ACHALM } from '../geografie';
import { landwegDistance } from '../kranz';
import { BRUECKE, EINLAUF, MAST, SEE_PLAETZE, SEE_SOCKEL, SEE_TAFEL, STOCK_H } from '../stausee/platz';
import { inOrtschaft } from '../ortschaften';
import { netz, type Teil } from './netz';
import { BETON_M, betonBild, latteBild, pegelY, seeWasserStoff, wandStoff } from './stauseeStoffe';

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

/**
 * Band zwischen zwei Ringen (je ein Punkt pro Winkel) mit geteilten Ecken, damit es glatt schattiert. Die Betonplatten
 * laufen bei Wänden entlang und quer (`eben`: stattdessen von oben aufgelegt).
 */
function band(a: (w: number) => Punkt, b: (w: number) => Punkt, von = 0, bis = Math.PI * 2, n = SEGMENTE, eben = false): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  let lang = 0;
  let vorher: Punkt | null = null;
  for (let i = 0; i <= n; i += 1) {
    const w = von + ((bis - von) * i) / n;
    const [p, q] = [a(w), b(w)];
    if (vorher) lang += Math.hypot(q[0] - vorher[0], q[2] - vorher[2]);
    vorher = q;
    pos.push(...p, ...q);
    if (eben) uv.push(p[0] / BETON_M, p[2] / BETON_M, q[0] / BETON_M, q[2] / BETON_M);
    else uv.push(lang / BETON_M, 0, lang / BETON_M, Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) / BETON_M);
    if (i < n) {
      const k = i * 2;
      index.push(k, k + 3, k + 2, k, k + 1, k + 3);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Wasserfläche in Höhe `y`: Mitte, ein Ring 3 m vor dem Ufer und das Ufer; `ufer` ist der Abstand dorthin. */
function wasserNetz(y: number): BufferGeometry {
  const ufer = wandAbstand(y) - 0.05;
  const pos: number[] = [];
  const rand: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= SEGMENTE; i += 1) {
    const w = (i / SEGMENTE) * Math.PI * 2;
    for (const [d, r] of [[null, 14], [ufer - 3, 3], [ufer, 0]] as const) {
      const [x, z] = d === null ? [SEE.x, SEE.z] : seePunkt(w, d);
      pos.push(x, y, z);
      rand.push(r);
    }
    if (i < SEGMENTE) {
      const k = i * 3;
      index.push(k, k + 4, k + 1, k + 1, k + 4, k + 5, k + 1, k + 5, k + 2);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('ufer', new BufferAttribute(new Float32Array(rand), 1));
  g.setIndex(index);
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

/** `schlicht` („Sparsam“ und Brille): das einfache Wasser ohne Himmelsspiegelung. */
export function Stausee({ y, lageRef, nebelEnde, schlicht }: { y: (x: number, z: number) => number; lageRef: RefObject<SeeLage>; nebelEnde: number; schlicht: boolean }) {
  const gruppe = useRef<Group>(null);
  const wasser = useRef<Mesh>(null);
  const bauten = useMemo(() => {
    // Der Grund als Fächer zur Mitte.
    const boden = band(() => [SEE.x, GRUND_Y + 0.12, SEE.z], ring(FUSS, GRUND_Y + 0.12), 0, Math.PI * 2, SEGMENTE, true);
    const wand = band(wandFuss, ring(INNEN, KRONE_Y + 0.15));
    const marken = [6, 12, 18].map((s) => {
      const h = GRUND_Y + s * STOCK_H;
      return band(ring(wandAbstand(h) - 0.12, h), ring(wandAbstand(h + 0.18) - 0.12, h + 0.18));
    });
    const krone = band(ring(INNEN, KRONE_Y + 0.15), ring(AUSSEN, KRONE_Y + 0.15), 0, Math.PI * 2, SEGMENTE, true);
    const bahn = band(rampe(FUSS), rampe(FUSS + RAMPE.breite), (RAMPE.von * Math.PI) / 180, (RAMPE.bis * Math.PI) / 180, 32, true);
    // Die Stirnseite der Auffahrt zum Becken hin.
    const stuetze = band(ring(FUSS, GRUND_Y), rampe(FUSS), (RAMPE.von * Math.PI) / 180, (RAMPE.bis * Math.PI) / 180, 32);
    const mauer = band(ring(INNEN + 0.3, KRONE_Y), ring(INNEN + 0.3, KRONE_Y + 0.6));
    // Abdeckstein auf der Mauer und eine dunkle Sockelfuge rund um die Sohle.
    const sims = band(ring(INNEN + 0.02, KRONE_Y + 0.62), ring(INNEN + 0.58, KRONE_Y + 0.62), 0, Math.PI * 2, SEGMENTE, true);
    const sockel = band(wandFuss, (w) => {
      const [x, y0, z] = wandFuss(w);
      return [x + (SEE.x - x) * 0.012, y0 + 0.2, z + (SEE.z - z) * 0.012];
    });
    // Zwei Pegellatten an der Wand, gegenüber und rechts vom eigenen Turm.
    const latten = [255, 345].map((grad) => {
      const w = (grad * Math.PI) / 180;
      const g = band(ring(wandAbstand(GRUND_Y) - 0.2, GRUND_Y), ring(wandAbstand(KRONE_Y) - 0.2, KRONE_Y), w - 0.035, w + 0.035, 1);
      g.setAttribute('uv', new BufferAttribute(new Float32Array([1, 0, 1, 1, 0, 0, 0, 1]), 2));
      return g;
    });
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
    return { boden, wand, marken, krone, bahn, stuetze, mauer, sims, sockel, latten, gelaender, klein: netz(teile) };
  }, [y]);
  const baeume = useMemo(() => {
    const tanne = netz([
      [new CylinderGeometry(0.35, 0.45, 2.4, 4, 1, true), '#8a6a52', [0, -2.8, 0]],
      [new ConeGeometry(2.8, 5, 6, 1, true), '#d6d6d6', [0, 0, 0]],
      [new ConeGeometry(2, 4.4, 6, 1, true), '#ffffff', [0, 2.4, 0]],
    ]);
    const mesh = new InstancedMesh(tanne, new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }), BAEUME);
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
      // Glems, seine Wege und die freien Streifen bleiben baumfrei.
      if (inOrtschaft(x, z, 6)) continue;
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
  const flaeche = useMemo(() => wasserNetz(GRUND_Y), []);
  /** Stoffe: Beton und Latte teilen sich den Wasserstand für den nassen Rand. */
  const stoff = useMemo(() => {
    const pegel = { value: -1000 };
    const zeit = { value: 0 };
    const helle = { value: 1 };
    const beton = betonBild();
    const latte = latteBild();
    const wand = wandStoff(beton, '#c4c2bb', pegel);
    const boden = wandStoff(beton, '#a8a69c', pegel, false);
    const krone = wandStoff(beton, '#e4dfd2', pegel, false);
    const bahn = wandStoff(beton, '#aaa59a', pegel);
    const stirn = wandStoff(beton, '#a9a59c', pegel);
    const mauer = wandStoff(beton, '#f2eee2', pegel);
    const latten = wandStoff(latte, '#ffffff', pegel);
    const alle = [wand, boden, krone, bahn, stirn, mauer, latten];
    return {
      pegel, zeit, helle, wand, boden, krone, bahn, stirn, mauer, latten,
      dispose: () => {
        for (const m of alle) m.dispose();
        beton.dispose();
        latte.dispose();
      },
    };
  }, []);
  useEffect(() => () => stoff.dispose(), [stoff]);
  const wasserStoff = useMemo(() => seeWasserStoff(stoff.zeit, stoff.helle, !schlicht), [stoff, schlicht]);
  useEffect(() => () => wasserStoff.dispose(), [wasserStoff]);
  const ruhig = useMemo(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  /** Schaumkranz um jeden Turm, der noch aus dem Wasser ragt. */
  const schaum = useMemo(() => {
    const g = new RingGeometry(1.3, 1.8, 4, 1, Math.PI / 4);
    g.rotateX(-Math.PI / 2);
    const mesh = new InstancedMesh(g, new MeshBasicMaterial({ color: '#f4fdff', transparent: true, opacity: 0.6, depthWrite: false }), SEE_PLAETZE);
    mesh.renderOrder = 2;
    mesh.count = 0;
    mesh.frustumCulled = false;
    return mesh;
  }, []);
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
      for (const g of [bauten.boden, bauten.wand, ...bauten.marken, bauten.krone, bauten.bahn, bauten.stuetze, bauten.mauer, bauten.sims, bauten.sockel, ...bauten.latten, bauten.gelaender, bauten.klein, flaeche]) g.dispose();
      for (const m of [baeume, bloecke, figuren, schaum]) {
        m.geometry.dispose();
        (m.material as MeshLambertMaterial).dispose();
      }
      bild.dispose();
    },
    [bauten, baeume, bloecke, figuren, schaum, flaeche, bild],
  );
  useLayoutEffect(() => {
    for (const m of [baeume]) if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [bloecke, figuren, baeume]);
  const stand = useRef(Number.NaN);

  useFrame(({ camera, clock, scene }, dtRaw) => {
    const nah = Math.hypot(camera.position.x - SEE.x, camera.position.z - SEE.z) < Math.min(SICHTWEITE, nebelEnde + 100);
    if (gruppe.current) gruppe.current.visible = nah;
    const lage = lageRef.current;
    const dt = Math.min(dtRaw, 0.05);
    // Wasser: gleitet dem Spielstand nach.
    lage.wasserIst += (lage.wasser - lage.wasserIst) * Math.min(1, dt * 1.5);
    const h = Math.min(HOECHSTE, lage.wasserIst) * STOCK_H;
    const nass = lage.aktiv && h > 0.02;
    stoff.pegel.value = nass ? pegelY(Math.min(HOECHSTE, lage.wasserIst)) : -1000;
    // Das feine Wasser steht still, wenn das Gerät weniger Bewegung wünscht.
    if (schlicht || !ruhig) stoff.zeit.value += dt;
    // Das Wasser leuchtet selbst; abends und nachts wird es mit dem Himmel dunkler.
    const himmel = scene.fog?.color;
    stoff.helle.value = himmel ? Math.min(1, 0.4 + (himmel.r + himmel.g + himmel.b) / 3) : 1;
    // Der Schaum um die Türme wird mit dem Himmel dunkler.
    (schaum.material as MeshBasicMaterial).color.set('#f4fdff').multiplyScalar(schlicht ? 1 : HIMMEL_SPIEGEL.uHimmelLicht.value);
    if (wasser.current) wasser.current.visible = nass;
    if (nass) {
      if (!(Math.abs(h - stand.current) < 0.05)) {
        stand.current = h;
        // Nie unter dem Beton der Sohle (12 cm über dem Grund; die Wellen heben und senken um 4 cm).
        const g = wasserNetz(GRUND_Y + Math.max(h, 0.2));
        flaeche.setAttribute('position', g.getAttribute('position'));
        flaeche.computeBoundingSphere();
        g.dispose();
      }
      if (wasser.current) wasser.current.position.y = Math.sin(clock.elapsedTime * 1.6) * 0.04;
    }
    let n = 0;
    let koepfe = 0;
    let kraenze = 0;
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
      if (nass && hoch * STOCK_H > h) {
        hilfe.position.set(x, GRUND_Y + h + 0.06, z);
        hilfe.scale.setScalar(1 + Math.sin(clock.elapsedTime * 2.2 + p) * 0.05);
        hilfe.updateMatrix();
        hilfe.scale.setScalar(1);
        schaum.setMatrixAt(kraenze, hilfe.matrix);
        kraenze += 1;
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
    schaum.count = kraenze;
    schaum.instanceMatrix.needsUpdate = true;
    bloecke.count = n;
    bloecke.instanceMatrix.needsUpdate = true;
    if (bloecke.instanceColor) bloecke.instanceColor.needsUpdate = true;
    figuren.count = koepfe;
    figuren.instanceMatrix.needsUpdate = true;
    if (figuren.instanceColor) figuren.instanceColor.needsUpdate = true;
  });

  return (
    <group ref={gruppe}>
      <mesh geometry={bauten.boden} material={stoff.boden} />
      <mesh geometry={bauten.wand} material={stoff.wand} />
      {bauten.marken.map((g, i) => (
        <mesh key={i} geometry={g}>
          <meshLambertMaterial color="#e0a526" side={DoubleSide} />
        </mesh>
      ))}
      <mesh geometry={bauten.krone} material={stoff.krone} />
      <mesh geometry={bauten.bahn} material={stoff.bahn} />
      <mesh geometry={bauten.stuetze} material={stoff.stirn} />
      <mesh geometry={bauten.mauer} material={stoff.mauer} />
      <mesh geometry={bauten.sims} material={stoff.mauer} />
      <mesh geometry={bauten.sockel}>
        <meshLambertMaterial color="#4f4c44" side={DoubleSide} />
      </mesh>
      {bauten.latten.map((g, i) => (
        <mesh key={i} geometry={g} material={stoff.latten} />
      ))}
      <mesh geometry={bauten.gelaender}>
        <meshLambertMaterial color="#5c646b" side={DoubleSide} />
      </mesh>
      <mesh geometry={bauten.klein}>
        <meshLambertMaterial vertexColors />
      </mesh>
      <mesh position={[SEE_TAFEL.x, y(SEE_TAFEL.x, SEE_TAFEL.z) + 1.95, SEE_TAFEL.z - 0.09]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[2.4, 1.8]} />
        <meshBasicMaterial map={bild} />
      </mesh>
      <mesh ref={wasser} geometry={flaeche} material={wasserStoff} visible={false} />
      <primitive object={schaum} />
      <primitive object={baeume} />
      <primitive object={bloecke} />
      <primitive object={figuren} />
    </group>
  );
}
