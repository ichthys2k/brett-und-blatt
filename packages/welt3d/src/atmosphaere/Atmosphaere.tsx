/*
 * Atmosphäre zeichnen (#2116, Etappe 2 des Ausbaus): Himmel, Nebel und Licht nach Tageszeit und Wetter, Regen und Schnee,
 * dazu die gesetzten Wirkungen (Schmetterlinge, Glühwürmchen, Blätter, Rauch, Licht) und ihre Klänge. Ersetzt die festen
 * Lichter einer Szene. Weltunabhängig; die Regeln stehen in `weltbau/atmosphaere`. Sparsam für Handys: nur Punkte,
 * keine echten Lampen, und nur, was in der Nähe ist.
 */
import { himmelBei, KlangPlan, mitLandschaften, STIMMUNG_STANDARD, wetterAm, type Himmel as HimmelBild, type KlangRuf, type Landschaft, type Stimmung, type Wirkung } from '@brett-und-blatt/weltbau';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Fog,
  NormalBlending,
  PointsMaterial,
  type DirectionalLight,
  type HemisphereLight,
  type Points,
} from 'three';
import { Himmel } from './Himmel';

export interface AtmosphaereProps {
  stimmung?: Stimmung | undefined;
  wirkungen?: readonly Wirkung[] | undefined;
  /** Landschaften, die Himmel, Licht und Sicht am Ort färben; Gesetztes aus dem Editor hat Vorrang. */
  landschaften?: readonly Landschaft[] | undefined;
  /** Wirkungen der Landschaft: kommen nach den gesetzten, die im Gedränge Vorrang haben. Kein Wetter. */
  zierde?: readonly Wirkung[] | undefined;
  /** Ort, um den Wetter und Wirkungen gelten (Figur bzw. Blickpunkt der Kamera). */
  fokus: () => readonly [number, number, number];
  /** Nebel bei klarer Sicht (nah, fern). */
  nebel: readonly [number, number];
  /** Ab diesem Abstand werden Wirkungen nicht gezeichnet. */
  weite?: number;
  onKlang?: (ruf: KlangRuf) => void;
  /** Anteil der gezeichneten Tropfen und Flocken (1 = alle). */
  niederschlag?: number;
  /** Wolken am Himmel (aus in Nebenwelten). */
  wolken?: boolean;
}

/** Höchstens so viele Wirkungen mit Teilchen zugleich. */
const SICHTBAR_MAX = 14;

let rund: CanvasTexture | null = null;
/** Weicher runder Punkt für alle Teilchen. */
function punktBild(): CanvasTexture {
  if (rund) return rund;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const v = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  v.addColorStop(0, 'rgba(255,255,255,1)');
  v.addColorStop(0.55, 'rgba(255,255,255,.85)');
  v.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = v;
  g.fillRect(0, 0, 64, 64);
  rund = new CanvasTexture(c);
  return rund;
}

let strich: CanvasTexture | null = null;
/** Schmaler senkrechter Strich für Regen. */
function strichBild(): CanvasTexture {
  if (strich) return strich;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const v = g.createLinearGradient(0, 0, 0, 64);
  v.addColorStop(0, 'rgba(255,255,255,0)');
  v.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = v;
  g.fillRect(29, 0, 6, 64);
  strich = new CanvasTexture(c);
  return strich;
}

/** Feste Zufallszahlen je Teilchen, damit nichts pro Bild neu gewürfelt wird. */
function streu(i: number, k: number): number {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

type Bewegung = (i: number, t: number, aus: [number, number, number]) => void;

/** Eine Punktwolke, deren Orte je Bild aus der Zeit folgen. */
function Teilchen({ anzahl, farbe, farbe2, groesse, deckung = 1, leuchtend, regen, bewege, children }: { anzahl: number; farbe: string; farbe2?: string; groesse: number; deckung?: number; leuchtend?: boolean; regen?: boolean; bewege: Bewegung; children?: ReactNode }) {
  const [geometrie, material] = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(anzahl * 3), 3));
    const farben = new Float32Array(anzahl * 3);
    const [a, b] = [new Color(farbe), new Color(farbe2 ?? farbe)];
    for (let i = 0; i < anzahl; i += 1) (streu(i, 9) < 0.5 ? a : b).toArray(farben, i * 3);
    g.setAttribute('color', new BufferAttribute(farben, 3));
    const m = new PointsMaterial({ map: regen ? strichBild() : punktBild(), size: groesse, vertexColors: true, transparent: true, opacity: deckung, depthWrite: false, blending: leuchtend ? AdditiveBlending : NormalBlending });
    return [g, m];
  }, [anzahl, farbe, farbe2, groesse, deckung, leuchtend, regen]);
  useEffect(() => () => {
    geometrie.dispose();
    material.dispose();
  }, [geometrie, material]);
  const ref = useRef<Points>(null);
  const aus = useMemo<[number, number, number]>(() => [0, 0, 0], []);
  useFrame(({ clock }) => {
    const p = geometrie.getAttribute('position') as BufferAttribute;
    const t = clock.elapsedTime;
    for (let i = 0; i < anzahl; i += 1) {
      bewege(i, t, aus);
      p.setXYZ(i, aus[0], aus[1], aus[2]);
    }
    p.needsUpdate = true;
  });
  return (
    <points ref={ref} geometry={geometrie} material={material} frustumCulled={false}>
      {children}
    </points>
  );
}

function WirkungBild({ w, nacht }: { w: Wirkung; nacht: boolean }) {
  const [x, y, z] = w.p;
  const R = w.r;
  const bewege = useMemo<Bewegung>(() => {
    const ring = (i: number): [number, number] => {
      const a = streu(i, 1) * Math.PI * 2;
      const d = Math.sqrt(streu(i, 2)) * R;
      return [Math.cos(a) * d, Math.sin(a) * d];
    };
    if (w.a === 'schmetterlinge')
      return (i, t, o) => {
        const [dx, dz] = ring(i);
        const s = 0.5 + streu(i, 3);
        o[0] = x + dx + Math.sin(t * s + i) * 1.2;
        o[1] = y + 0.5 + streu(i, 4) * 1.4 + Math.sin(t * 7 * s + i) * 0.12 + Math.sin(t * s * 0.7) * 0.4;
        o[2] = z + dz + Math.cos(t * s * 0.8 + i * 2) * 1.2;
      };
    if (w.a === 'gluehwuermchen')
      return (i, t, o) => {
        const [dx, dz] = ring(i);
        o[0] = x + dx + Math.sin(t * 0.4 + i) * 0.8;
        // Zwischendurch „aus“: unter den Boden gesteckt.
        o[1] = Math.sin(t * (0.5 + streu(i, 5)) + i * 3) > -0.35 ? y + 0.4 + streu(i, 4) * 1.8 + Math.sin(t * 0.7 + i) * 0.3 : y - 40;
        o[2] = z + dz + Math.cos(t * 0.3 + i * 2) * 0.8;
      };
    if (w.a === 'blaetter')
      return (i, t, o) => {
        const [dx, dz] = ring(i);
        const fall = (t * (0.35 + streu(i, 3) * 0.3) + streu(i, 4) * 5) % 5;
        o[0] = x + dx + Math.sin(t + i) * 0.5 + fall * 0.25;
        o[1] = y + 5 - fall;
        o[2] = z + dz + Math.cos(t * 0.8 + i) * 0.5;
      };
    // Rauch: steigt, wird breiter und treibt leicht ab.
    return (i, t, o) => {
      const h = (t * 0.6 + streu(i, 4) * 5) % 5;
      const a = streu(i, 1) * Math.PI * 2;
      const d = streu(i, 2) * R * (0.25 + h * 0.25);
      o[0] = x + Math.cos(a) * d + h * 0.3;
      o[1] = y + h;
      o[2] = z + Math.sin(a) * d;
    };
  }, [w.a, x, y, z, R]);

  if (w.a === 'schmetterlinge') return <Teilchen anzahl={Math.round(6 + R)} farbe="#f6a832" farbe2="#f4f1ff" groesse={0.38} bewege={bewege} />;
  if (w.a === 'gluehwuermchen') return <Teilchen anzahl={Math.round(10 + R * 2)} farbe="#eaff7a" groesse={0.3} leuchtend bewege={bewege} />;
  if (w.a === 'blaetter') return <Teilchen anzahl={Math.round(12 + R * 2)} farbe="#d9822b" farbe2="#b8b03a" groesse={0.3} bewege={bewege} />;
  if (w.a === 'rauch') return <Teilchen anzahl={22} farbe="#b9b4ad" groesse={0.7 * Math.sqrt(R)} deckung={0.45} bewege={bewege} />;
  if (w.a === 'licht') return <Schein x={x} y={y} z={z} r={R} stark={nacht ? 1 : 0.45} />;
  return null;
}

/** Ein Lichtschein ohne echte Lampe: leuchtender Punkt oben, weicher Fleck am Boden. */
function Schein({ x, y, z, r, stark }: { x: number; y: number; z: number; r: number; stark: number }) {
  return (
    <group position={[x, y, z]}>
      <sprite position={[0, 1.6, 0]} scale={[r * 0.7, r * 0.7, 1]}>
        <spriteMaterial map={punktBild()} color="#ffd27a" transparent opacity={0.75 * stark} depthWrite={false} blending={AdditiveBlending} />
      </sprite>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
        <planeGeometry args={[r * 2, r * 2]} />
        <meshBasicMaterial map={punktBild()} color="#ffbd55" transparent opacity={0.55 * stark} depthWrite={false} blending={AdditiveBlending} />
      </mesh>
    </group>
  );
}

/** Regen als schräge Striche (ein Zeichenaufruf); `bewege` liefert das untere Ende jedes Tropfens. */
function Regenstriche({ anzahl, bewege }: { anzahl: number; bewege: Bewegung }) {
  const { geometrie, orte } = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(anzahl * 6), 3));
    return { geometrie: g, orte: [0, 0, 0] as [number, number, number] };
  }, [anzahl]);
  useEffect(() => () => geometrie.dispose(), [geometrie]);
  useFrame(({ clock }) => {
    const puffer = geometrie.getAttribute('position') as BufferAttribute;
    for (let i = 0; i < anzahl; i += 1) {
      bewege(i, clock.elapsedTime, orte);
      puffer.setXYZ(i * 2, orte[0], orte[1], orte[2]);
      puffer.setXYZ(i * 2 + 1, orte[0] + 0.07, orte[1] + 0.6, orte[2] + 0.02);
    }
    puffer.needsUpdate = true;
  });
  return (
    <lineSegments geometry={geometrie} frustumCulled={false}>
      <lineBasicMaterial color="#cfe0f8" transparent opacity={0.55} depthWrite={false} />
    </lineSegments>
  );
}

/** Regen oder Schnee in einem Kasten um den Blickpunkt; die Tropfen bleiben am Ort, der Kasten wandert mit. */
function Niederschlag({ schnee, fokus, staerke }: { schnee: boolean; fokus: AtmosphaereProps['fokus']; staerke: number }) {
  const KANTE = 36;
  const HOCH = 18;
  const bewege = useMemo<Bewegung>(
    () => (i, t, o) => {
      const [fx, fy, fz] = fokus();
      const v = schnee ? 1.1 + streu(i, 3) * 0.6 : 13 + streu(i, 3) * 4;
      const wickle = (ort: number, mitte: number) => mitte + ((((ort - mitte) % KANTE) + KANTE * 1.5) % KANTE) - KANTE / 2;
      o[0] = wickle(streu(i, 1) * KANTE + (schnee ? Math.sin(t * 0.8 + i) * 0.7 : 0), fx);
      o[1] = fy - 2 + HOCH - ((t * v + streu(i, 2) * HOCH) % HOCH);
      o[2] = wickle(streu(i, 4) * KANTE, fz);
    },
    [schnee, fokus],
  );
  const anzahl = Math.round((schnee ? 700 : 900) * staerke);
  if (anzahl < 20) return null;
  return schnee ? <Teilchen anzahl={anzahl} farbe="#ffffff" groesse={0.16} bewege={bewege} /> : <Regenstriche anzahl={Math.round(anzahl * 1.8)} bewege={bewege} />;
}

export function Atmosphaere({ stimmung, wirkungen, landschaften, zierde, fokus, nebel, weite = 90, onKlang, niederschlag = 1, wolken = true }: AtmosphaereProps) {
  const scene = useThree((s) => s.scene);
  const hemi = useRef<HemisphereLight>(null);
  const sonne = useRef<DirectionalLight>(null);
  const farbe = useMemo(() => new Color('#bfe3f2'), []);
  const fog = useMemo(() => new Fog('#bfe3f2', 100, 1000), []);
  useEffect(() => {
    const [alteFarbe, alterNebel] = [scene.background, scene.fog];
    scene.background = farbe;
    scene.fog = fog;
    return () => {
      scene.background = alteFarbe;
      scene.fog = alterNebel;
    };
  }, [scene, farbe, fog]);

  const [nah, setNah] = useState<readonly Wirkung[]>([]);
  const [regen, setRegen] = useState({ regen: 0, schnee: 0, nacht: false });
  const plan = useMemo(() => new KlangPlan(), []);
  const takt = useRef({ pruef: 0, ids: '' });
  const ziel = useMemo(() => new Color(), []);
  const erstes = useRef(true);
  const bild = useRef<HimmelBild | null>(null);
  const liste = useRef(wirkungen);
  const zusatz = useRef(zierde);
  if (liste.current !== wirkungen || zusatz.current !== zierde) {
    liste.current = wirkungen;
    zusatz.current = zierde;
    takt.current.pruef = 0;
  }

  useFrame((_, dt) => {
    const [x, , z] = fokus();
    const jetzt = Date.now();
    const s = stimmung ?? STIMMUNG_STANDARD;
    const wetter = wetterAm(s, wirkungen, x, z);
    const basis = himmelBei(s.zeit, wetter, jetzt);
    const h = landschaften ? mitLandschaften(basis, landschaften, x, z, wetter) : basis;
    // Weich überblenden, damit beim Betreten eines Regengebiets nichts springt.
    bild.current = h;
    const k = erstes.current ? 1 : Math.min(1, dt * 1.5);
    erstes.current = false;
    ziel.setRGB(h.farbe[0] / 255, h.farbe[1] / 255, h.farbe[2] / 255, 'srgb');
    farbe.lerp(ziel, k);
    fog.color.copy(farbe);
    fog.near += (nebel[0] * h.sicht * h.sicht - fog.near) * k;
    fog.far += (nebel[1] * h.sicht - fog.far) * k;
    if (hemi.current) hemi.current.intensity += (h.hemi - hemi.current.intensity) * k;
    if (sonne.current) sonne.current.intensity += (h.sonne - sonne.current.intensity) * k;

    if (onKlang) for (const ruf of plan.step(jetzt, x, z, s, zierde ? [...(wirkungen ?? []), ...zierde] : wirkungen, Math.random)) onKlang(ruf);

    if (jetzt < takt.current.pruef) return;
    takt.current.pruef = jetzt + 500;
    const nahe = (l: readonly Wirkung[]) =>
      l
        .map((w) => ({ w, d: Math.hypot(w.p[0] - x, w.p[2] - z) - w.r }))
        .filter((e) => e.d < weite && ['schmetterlinge', 'gluehwuermchen', 'blaetter', 'rauch', 'licht'].includes(e.w.a))
        .sort((a, b) => a.d - b.d)
        .map((e) => e.w);
    const sichtbar = [...nahe(wirkungen ?? []), ...nahe(zierde ?? [])].slice(0, SICHTBAR_MAX);
    const ids = sichtbar.map((w) => `${w.id}:${w.a}:${w.r}:${w.p.join(',')}`).join('|');
    if (ids !== takt.current.ids) {
      takt.current.ids = ids;
      setNah(sichtbar);
    }
    const stufe = (v: number) => Math.round(v * 4) / 4;
    // Nacht ist eine Frage der Uhr, nicht einer dunklen Landschaft.
    const nacht = basis.hemi < 0.75;
    setRegen((alt) => (alt.regen === stufe(wetter.regen) && alt.schnee === stufe(wetter.schnee) && alt.nacht === nacht ? alt : { regen: stufe(wetter.regen), schnee: stufe(wetter.schnee), nacht }));
  });

  return (
    <>
      <hemisphereLight ref={hemi} args={['#ffffff', '#8fa77a', 1.0]} />
      <directionalLight ref={sonne} position={[120, 220, 80]} intensity={1.9} />
      <Himmel
        lies={(stand) => {
          stand.horizont.copy(farbe);
          stand.grau = Math.min(1, regen.regen + regen.schnee * 0.6);
          stand.wolken = wolken ? 1 : 0;
          const h = bild.current;
          if (!h || !wolken) return;
          stand.zenit.fromArray(h.zenit);
          stand.schein.setRGB(h.schein[0] / 255, h.schein[1] / 255, h.schein[2] / 255, 'srgb');
          stand.sterne = h.sterne;
          stand.sonne.fromArray(h.sonnenOrt);
          stand.mond.fromArray(h.mondOrt);
          // Nachts nur dünne Wolken, damit die Sterne zu sehen sind.
          stand.wolken = 1 - 0.55 * h.sterne;
        }}
      />
      {nah.map((w) => (
        <WirkungBild key={`${w.id}:${w.a}:${w.r}`} w={w} nacht={regen.nacht} />
      ))}
      {regen.regen > 0 && <Niederschlag schnee={false} fokus={fokus} staerke={regen.regen * niederschlag} />}
      {regen.schnee > 0 && <Niederschlag schnee fokus={fokus} staerke={regen.schnee * niederschlag} />}
    </>
  );
}
