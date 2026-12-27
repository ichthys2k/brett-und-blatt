import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FENCE_POSTS, HOLE_FIELDS, MEADOW, TRACK_LENGTH, hillField, holesOpen } from '@brett-und-blatt/game-turnip-patch';
import { FUSS_R, HOEHE, KUPPE_R, MITTE, RUEBENACKER, TISCH, basisHoehe, feldXZ, hasenOrt, huegelNetz, huegelY, profil } from '../ruebenacker/huegel';
import { FALL_MS, FARBEN, HUEPF_MS, type Partie } from '../ruebenacker/partie';
import { ruesteSaum } from '@brett-und-blatt/figur3d/effekte';

/*
 * Der Rübenhügel in der Welt: Alles Feste ist ein Netz mit Eckfarben, was sich bewegt oder öfter vorkommt, ist
 * instanziert. So bleiben es rund zehn Zeichenaufrufe, gezeichnet nur in der Nähe (in der Brille noch knapper).
 */

const SICHT = 130;
const SICHT_VR = 14;
const HASEN_MAX = 18;
const UP = new THREE.Vector3(0, 1, 0);
/** Holztor zum Königsgarten, an der Seite zur Stadt. */
const TOR = [TISCH.x - 5.5, TISCH.z - 3] as const;

function teil(g: THREE.BufferGeometry, farbe: string, pos: [number, number, number] = [0, 0, 0], dreh: [number, number, number] = [0, 0, 0], mass: [number, number, number] = [1, 1, 1]): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  out.deleteAttribute('uv');
  out.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...dreh)), new THREE.Vector3(...mass)));
  const c = new THREE.Color(farbe);
  const n = out.getAttribute('position').count;
  const farben = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) farben.set([c.r, c.g, c.b], i * 3);
  out.setAttribute('color', new THREE.BufferAttribute(farben, 3));
  return out;
}
const quader = (b: number, h: number, t: number): THREE.BufferGeometry => new THREE.BoxGeometry(b, h, t);
const kugel = (r: number): THREE.BufferGeometry => new THREE.SphereGeometry(r, 10, 8);
const eins = (teile: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(teile)!;

/** Neigung des Hangs an `(x, z)`, als Drehung eines flach liegenden Teils. */
function hang(x: number, z: number): THREE.Quaternion {
  const [dx, dz] = [x - MITTE.x, z - MITTE.z];
  const r = Math.hypot(dx, dz);
  const steil = r > KUPPE_R && r < FUSS_R ? HOEHE / (FUSS_R - KUPPE_R) : 0;
  return new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3((steil * dx) / (r || 1), 1, (steil * dz) / (r || 1)).normalize());
}

/** Hügel, Spiralweg, Beete, Tor und Kartentisch in einem Netz. */
function festes(y: (x: number, z: number) => number, basis: number): THREE.BufferGeometry {
  const netz = huegelNetz(basis);
  const hg = new THREE.BufferGeometry();
  hg.setAttribute('position', new THREE.BufferAttribute(netz.vertices, 3));
  hg.setIndex(new THREE.BufferAttribute(netz.indices, 1));
  const h = hg.toNonIndexed();
  h.computeVertexNormals();
  const pos = h.getAttribute('position');
  const farben = new Float32Array(pos.count * 3);
  const gruen = [new THREE.Color('#79a84a'), new THREE.Color('#6f9d43')];
  for (let i = 0; i < pos.count; i += 1) {
    const c = gruen[Math.floor(i / 6) % 2]!;
    farben.set([c.r, c.g, c.b], i * 3);
  }
  h.setAttribute('color', new THREE.BufferAttribute(farben, 3));
  const teile: THREE.BufferGeometry[] = [h];

  // Der Weg: ein Band durch alle Felder, vom Kartentisch bis zur Rübe.
  const punkte: [number, number][] = [[TISCH.x + 2, TISCH.z - 1.5], ...Array.from({ length: TRACK_LENGTH }, (_, i) => feldXZ(i + 1))];
  const kurve = new THREE.CatmullRomCurve3(punkte.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  // Am Rand läuft der Hügel als flache Böschung aus; der Weg folgt ihr.
  const boeschung = (x: number, z: number) => {
    const u = (Math.hypot(x - MITTE.x, z - MITTE.z) - FUSS_R) / 1.6;
    return u >= 0 && u <= 1 ? basis - 0.55 * u : -Infinity;
  };
  const boden = (x: number, z: number) => Math.max(y(x, z), huegelY(basis, x, z), boeschung(x, z)) + 0.12;
  const band: number[] = [];
  const n = 600;
  let vorher: [number, number, number][] | null = null;
  for (let i = 0; i <= n; i += 1) {
    const p = kurve.getPoint(i / n);
    const t = kurve.getTangent(i / n);
    const q: [number, number, number][] = [-1, 1].map((s) => {
      const [x, z] = [p.x - t.z * s * 0.8, p.z + t.x * s * 0.8];
      return [x, boden(x, z), z];
    });
    if (vorher) band.push(...vorher[0]!, ...vorher[1]!, ...q[0]!, ...vorher[1]!, ...q[1]!, ...q[0]!);
    vorher = q;
  }
  const weg = new THREE.BufferGeometry();
  weg.setAttribute('position', new THREE.Float32BufferAttribute(band, 3));
  weg.computeVertexNormals();
  const braun = new THREE.Color('#a97f4f');
  weg.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: band.length }, (_, i) => [braun.r, braun.g, braun.b][i % 3]!), 3));
  teile.push(weg);

  // Gemüsebeete rund um den Fuß.
  for (const [wx, wz] of [[-1, -1], [1, -1], [-1, 0.55], [1, 0.55]] as const) {
    const [bx, bz] = [MITTE.x + wx * 17.5, MITTE.z + wz * 17.5];
    const by = y(bx, bz);
    teile.push(teil(quader(4.4, 0.25, 3), '#6b4a2f', [bx, by + 0.1, bz]));
    for (let i = 0; i < 8; i += 1) teile.push(teil(new THREE.ConeGeometry(0.28, 0.6, 6), i % 2 ? '#3f8a3a' : '#57a344', [bx - 1.6 + (i % 4) * 1.06, by + 0.45, bz - 0.6 + Math.floor(i / 4) * 1.2]));
  }
  // Tor zum Königsgarten, zur Stadtmauer hin.
  const [tx, tz] = TOR;
  for (const s of [-1, 1]) teile.push(teil(quader(0.4, 3.4, 0.4), '#7a5230', [tx + s * 2.2, y(tx, tz) + 1.7, tz]));
  teile.push(teil(quader(5.2, 0.35, 0.45), '#8d6339', [tx, y(tx, tz) + 3.45, tz]));
  // Kartentisch mit Stapel.
  const ty = y(TISCH.x, TISCH.z);
  teile.push(teil(quader(2.2, 0.15, 1.4), '#8d6339', [TISCH.x, ty + 0.95, TISCH.z]));
  for (const sx of [-0.95, 0.95]) for (const sz of [-0.55, 0.55]) teile.push(teil(quader(0.14, 0.9, 0.14), '#6b4a2f', [TISCH.x + sx, ty + 0.45, TISCH.z + sz]));
  teile.push(teil(quader(0.55, 0.18, 0.8), '#c9433a', [TISCH.x - 0.5, ty + 1.12, TISCH.z]));
  return eins(teile);
}

function ruebe(): THREE.BufferGeometry {
  const profilLinie = [[0, 0], [0.5, 0.35], [1.35, 1.1], [1.65, 1.9], [1.45, 2.6], [0.7, 3], [0, 3.05]].map(([r, h]) => new THREE.Vector2(r, h));
  const blaetter = [0, 1, 2, 3, 4].map((i) => {
    const w = (i / 5) * Math.PI * 2;
    return teil(new THREE.ConeGeometry(0.42, 2.2, 6), i % 2 ? '#3f8a3a' : '#57a344', [Math.cos(w) * 0.55, 3.8, Math.sin(w) * 0.55], [Math.sin(w) * 0.45, 0, -Math.cos(w) * 0.45]);
  });
  // Helle Streifen, damit man das Drehen sieht.
  const streifen = [0, 1, 2].map((i) => teil(quader(0.16, 1.1, 0.16), '#f3e3ea', [Math.cos(i * 2.1) * 1.5, 1.7, Math.sin(i * 2.1) * 1.5]));
  return eins([teil(new THREE.LatheGeometry(profilLinie.slice(0, 4), 18), '#efe6da'), teil(new THREE.LatheGeometry(profilLinie.slice(3), 18), '#9a4f86'), ...blaetter, ...streifen]);
}

/** Hase, etwa hüfthoch; Fell und Halstuch getrennt, weil nur das Tuch die Farbe des Platzes trägt. */
function hasenForm(): { fell: THREE.BufferGeometry; tuch: THREE.BufferGeometry } {
  const fell = eins([
    teil(kugel(0.34), '#e9ddc9', [0, 0.38, -0.05], [0, 0, 0], [0.95, 1, 1.15]),
    teil(kugel(0.24), '#f1e8d8', [0, 0.82, 0.18]),
    ...[-0.11, 0.11].map((x) => teil(kugel(0.1), '#f1e8d8', [x, 1.22, 0.12], [-0.15, 0, -x], [0.65, 2.7, 0.45])),
    ...[-0.09, 0.09].map((x) => teil(kugel(0.04), '#2b1b10', [x, 0.88, 0.39])),
    teil(kugel(0.05), '#d77a7a', [0, 0.79, 0.42]),
    teil(kugel(0.13), '#fbf7ee', [0, 0.36, -0.47]),
    ...[-0.18, 0.18].map((x) => teil(kugel(0.12), '#e9ddc9', [x, 0.09, 0.2], [0, 0, 0], [0.8, 0.7, 1.6])),
  ]);
  const tuch = eins([teil(new THREE.TorusGeometry(0.2, 0.07, 6, 14), '#ffffff', [0, 0.62, 0.11], [Math.PI / 2 + 0.3, 0, 0]), teil(new THREE.ConeGeometry(0.11, 0.24, 4), '#ffffff', [0, 0.52, 0.34], [Math.PI, 0, 0])]);
  return { fell, tuch };
}

function schild(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f4e4bd';
  g.fillRect(0, 0, 512, 96);
  g.fillStyle = '#4a2c14';
  g.font = '700 52px system-ui';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 52);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function kartenBild(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 176;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff8e6';
  g.fillRect(0, 0, 128, 176);
  g.strokeStyle = '#c9433a';
  g.lineWidth = 10;
  g.strokeRect(6, 6, 116, 164);
  g.fillStyle = '#4a2c14';
  g.font = '700 96px system-ui';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 64, 94);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

interface Props {
  partie: Partie | null;
  hoehe: (x: number, z: number) => number;
  figur: RefObject<{ pos: [number, number, number] }>;
  vr: boolean;
  onNah: (nah: boolean) => void;
  /** Weit weggelaufen: Die Partie endet. */
  onWeg: () => void;
  /** Hase antippen (nur, wenn ein Mensch ziehen darf). */
  onHase?: ((hare: number) => void) | undefined;
}

export function Ruebenacker({ partie, hoehe, figur, vr, onNah, onWeg, onHase }: Props) {
  const basis = useMemo(() => basisHoehe(hoehe), [hoehe]);
  const gruppe = useRef<THREE.Group>(null);
  const ruebeRef = useRef<THREE.Mesh>(null);
  const fell = useRef<THREE.InstancedMesh>(null);
  const tuch = useRef<THREE.InstancedMesh>(null);
  const platten = useRef<THREE.InstancedMesh>(null);
  const deckel = useRef<THREE.InstancedMesh>(null);
  const extra = useRef<THREE.InstancedMesh>(null);
  const [sichtbar, setSichtbar] = useState(false);
  const nah = useRef(false);
  const uhr = useRef({ zug: -1, seit: 0 });
  const klappe = useRef<number[]>(HOLE_FIELDS.map(() => 0));

  const formen = useMemo(() => {
    const hase = hasenForm();
    return {
      fest: festes(hoehe, basis),
      ruebe: ruebe(),
      ...hase,
      platte: teil(new THREE.CylinderGeometry(1.05, 1.05, 0.12, 14), '#ffffff'),
      // Falltür mit Scharnier an der Kante.
      deckel: eins([teil(new THREE.CylinderGeometry(0.95, 0.95, 0.1, 14), '#a8763f', [0, 0, 0.95]), teil(quader(1.5, 0.04, 0.16), '#6b4a2f', [0, 0.07, 0.95])]),
      // Maulwurfshügel und Zaunpfahl teilen sich ein Netz: Pfahl ist der schmal und hoch gezogene Kegel.
      kegel: teil(new THREE.ConeGeometry(1, 1, 10), '#ffffff'),
    };
  }, [hoehe, basis]);
  useEffect(() => () => Object.values(formen).forEach((g) => g.dispose()), [formen]);
  const stoff = useMemo(() => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), []);
  // Die Hasen bekommen den Kantensaum der Figuren, Platten und Zaun nicht.
  const hasenStoff = useMemo(() => {
    const s = stoff.clone();
    ruesteSaum(s);
    return s;
  }, [stoff]);
  const name = useMemo(() => schild('Königsgarten'), []);
  const karte = partie?.stand.discard.at(-1);
  const bild = useMemo(() => (karte === undefined ? null : kartenBild(karte === 'turn' ? '↻' : karte === 'mole' ? 'M' : String(karte))), [karte]);
  useEffect(() => () => bild?.dispose(), [bild]);

  // Trittplatten: liegen fest, die Farbe zeigt Löcher, Ziele und Zaunpfähle.
  useLayoutEffect(() => {
    const m = platten.current;
    if (!m) return;
    const o = new THREE.Object3D();
    const offen: readonly number[] = partie ? holesOpen(partie.stand) : [];
    const farbe = new THREE.Color();
    for (let f = 1; f <= TRACK_LENGTH; f += 1) {
      const [x, z] = feldXZ(f);
      o.position.set(x, huegelY(basis, x, z) + 0.08, z);
      o.quaternion.copy(hang(x, z));
      o.updateMatrix();
      m.setMatrixAt(f - 1, o.matrix);
      const loch = (HOLE_FIELDS as readonly number[]).includes(f);
      m.setColorAt(f - 1, farbe.set(offen.includes(f) ? '#1a0f08' : loch && partie?.stand.variant !== 'mole' ? '#8a6238' : '#e2cfa4'));
    }
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [partie, basis, sichtbar]);

  // Maulwurfshügel (jetzt und als Nächstes) und Zaunpfähle.
  useLayoutEffect(() => {
    const m = extra.current;
    if (!m) return;
    const o = new THREE.Object3D();
    const farbe = new THREE.Color();
    let i = 0;
    const setze = (field: number, breit: number, hoch: number, ton: string, seite = 0) => {
      const [x, z] = feldXZ(field);
      const w = Math.atan2(z - MITTE.z, x - MITTE.x);
      const [px, pz] = [x + Math.cos(w) * seite, z + Math.sin(w) * seite];
      o.position.set(px, huegelY(basis, px, pz) + hoch / 2, pz);
      o.scale.set(breit, hoch, breit);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, farbe.set(ton));
      i += 1;
    };
    if (partie?.stand.variant === 'mole') {
      setze(hillField(partie.stand), 1, 0.9, '#6b4a2f');
      setze(hillField(partie.stand, 1), 0.6, 0.45, '#a98a68');
      for (const post of FENCE_POSTS) if (post !== MEADOW) setze(post, 0.16, 1.3, '#7a5230', 1.4);
    }
    m.count = i;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [partie, basis, sichtbar]);

  useFrame(({ clock }, dt) => {
    const [px, , pz] = figur.current.pos;
    const weite = Math.hypot(Math.max(RUEBENACKER.x0 - px, 0, px - RUEBENACKER.x1), Math.max(RUEBENACKER.z0 - pz, 0, pz - RUEBENACKER.z1));
    const sieht = weite < (vr ? SICHT_VR : SICHT);
    if (sieht !== sichtbar) setSichtbar(sieht);
    if (gruppe.current) gruppe.current.visible = sieht;
    const jetztNah = Math.hypot(px - TISCH.x, pz - TISCH.z) < 3.5;
    if (jetztNah !== nah.current) {
      nah.current = jetztNah;
      onNah(jetztNah);
    }
    if (partie && weite > 25) onWeg();
    if (!sieht) return;

    const zug = partie?.zug ?? -1;
    if (uhr.current.zug !== zug) uhr.current = { zug, seit: clock.elapsedTime };
    const ms = (clock.elapsedTime - uhr.current.seit) * 1000;

    const r = ruebeRef.current;
    if (r) {
      const soll = ((partie?.stand.turned ?? 0) * Math.PI) / 6;
      r.rotation.y += (soll - r.rotation.y) * Math.min(1, dt * 2.5);
    }
    const d = deckel.current;
    if (d) {
      const offen: readonly number[] = partie ? holesOpen(partie.stand) : [];
      const o = new THREE.Object3D();
      HOLE_FIELDS.forEach((f, i) => {
        klappe.current[i]! += ((offen.includes(f) ? 1 : 0) - klappe.current[i]!) * Math.min(1, dt * 5);
        const [x, z] = feldXZ(f);
        const aus = Math.atan2(x - MITTE.x, z - MITTE.z);
        const q = hang(x, z).multiply(new THREE.Quaternion().setFromAxisAngle(UP, aus));
        // Scharnier an der inneren Kante; offen steht der Deckel fast senkrecht.
        o.position.set(x - Math.sin(aus) * 0.95, huegelY(basis, x - Math.sin(aus) * 0.95, z - Math.cos(aus) * 0.95) + 0.17, z - Math.cos(aus) * 0.95);
        o.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -klappe.current[i]! * 1.75));
        o.scale.setScalar(partie?.stand.variant === 'mole' ? 0.001 : 1);
        o.updateMatrix();
        d.setMatrixAt(i, o.matrix);
      });
      d.instanceMatrix.needsUpdate = true;
    }

    const [f, t] = [fell.current, tuch.current];
    if (!f || !t) return;
    const o = new THREE.Object3D();
    const farbe = new THREE.Color();
    let n = 0;
    // Ohne Partie sitzen ein paar Hasen auf der Wiese.
    const hasen = partie?.stand.hares ?? [[MEADOW, MEADOW], [MEADOW, MEADOW], [MEADOW, MEADOW]];
    hasen.forEach((list, seat) =>
      list.forEach((feld, hare) => {
        if (n >= HASEN_MAX) return;
        const lauf = partie?.laeufe.find((l) => l.seat === seat && l.hare === hare);
        let [x, y, z] = hasenOrt(feld, seat, hare, basis, hoehe);
        let ziel: [number, number] | null = null;
        if (lauf) {
          const huepfen = (lauf.felder.length - 1) * HUEPF_MS;
          if (ms < huepfen) {
            const i = Math.floor(ms / HUEPF_MS);
            const u = (ms % HUEPF_MS) / HUEPF_MS;
            const a = hasenOrt(lauf.felder[i]!, seat, hare, basis, hoehe);
            const b = hasenOrt(lauf.felder[i + 1]!, seat, hare, basis, hoehe);
            [x, y, z] = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u + Math.sin(u * Math.PI) * 1.1, a[2] + (b[2] - a[2]) * u];
            ziel = [b[0] - a[0], b[2] - a[2]];
          } else if (lauf.fall !== undefined && ms < huepfen + FALL_MS) {
            const u = (ms - huepfen) / FALL_MS;
            const von = hasenOrt(lauf.felder.at(-1)!, seat, hare, basis, hoehe);
            // Erst hinunter ins Loch, dann am Ziel wieder herauf.
            if (u < 0.5) [x, y, z] = [von[0], von[1] - u * 3.6, von[2]];
            else y -= (1 - u) * 3.6;
          }
        }
        o.position.set(x, y + (lauf ? 0.05 : Math.max(0, Math.sin(clock.elapsedTime * 1.7 + seat * 2 + hare * 5) - 0.97) * 2), z);
        o.rotation.set(0, ziel ? Math.atan2(ziel[0], ziel[1]) : Math.atan2(TISCH.x - x, TISCH.z - z), 0);
        o.scale.setScalar(1.25);
        o.updateMatrix();
        f.setMatrixAt(n, o.matrix);
        t.setMatrixAt(n, o.matrix);
        t.setColorAt(n, farbe.set(FARBEN[seat % FARBEN.length]!.farbe));
        f.userData[n] = { seat, hare };
        n += 1;
      }),
    );
    f.count = t.count = n;
    f.instanceMatrix.needsUpdate = true;
    t.instanceMatrix.needsUpdate = true;
    if (t.instanceColor) t.instanceColor.needsUpdate = true;
    f.boundingSphere = null;
  });

  const ty = hoehe(TISCH.x, TISCH.z);
  return (
    <group ref={gruppe} visible={false}>
      {sichtbar && (
        <>
          <mesh geometry={formen.fest} material={stoff} />
          <mesh ref={ruebeRef} geometry={formen.ruebe} material={stoff} position={[MITTE.x, basis + HOEHE, MITTE.z]} />
          <instancedMesh ref={platten} args={[formen.platte, stoff, TRACK_LENGTH]} frustumCulled={false} />
          <instancedMesh ref={deckel} args={[formen.deckel, stoff, HOLE_FIELDS.length]} frustumCulled={false} />
          <instancedMesh ref={extra} args={[formen.kegel, stoff, 5]} frustumCulled={false} />
          <instancedMesh
            ref={fell}
            args={[formen.fell, hasenStoff, HASEN_MAX]}
            frustumCulled={false}
            onClick={(e) => {
              const wer = e.instanceId === undefined ? null : (fell.current?.userData[e.instanceId] as { seat: number; hare: number } | undefined);
              if (wer && partie && wer.seat === partie.stand.turn) onHase?.(wer.hare);
            }}
          />
          <instancedMesh ref={tuch} args={[formen.tuch, hasenStoff, HASEN_MAX]} frustumCulled={false} />
          <mesh position={[TOR[0], hoehe(...TOR) + 3, TOR[1] + 0.25]}>
            <planeGeometry args={[4, 0.75]} />
            <meshBasicMaterial map={name} />
          </mesh>
          {bild && (
            <mesh position={[TISCH.x + 0.4, ty + 2.5, TISCH.z]}>
              <planeGeometry args={[0.9, 1.24]} />
              <meshBasicMaterial map={bild} side={THREE.DoubleSide} />
            </mesh>
          )}
        </>
      )}
    </group>
  );
}
