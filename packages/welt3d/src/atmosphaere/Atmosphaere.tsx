/*
 * Atmosphäre zeichnen (#2116, Etappe 2 des Ausbaus): Himmel, Nebel und Licht nach Tageszeit und Wetter, Regen und Schnee,
 * dazu die gesetzten Wirkungen (Schmetterlinge, Glühwürmchen, Blätter, Rauch, Licht) und ihre Klänge. Ersetzt die festen
 * Lichter einer Szene. Weltunabhängig; die Regeln stehen in `weltbau/atmosphaere`. Sparsam für Handys: nur Punkte,
 * keine echten Lampen, und nur, was in der Nähe ist.
 */
import { himmelBei, KlangPlan, landWetterAm, schneeErlaubt, mitLandschaften, mitWetter, STIMMUNG_STANDARD, wetterAm, dunst, landschaftsAnteil, wetterleuchten, donnerAm, windAm, type Himmel as HimmelBild, type KlangRuf, type Landschaft, type LandWetter, type Stimmung, type Wirkung } from '@brett-und-blatt/weltbau';
import { BODEN_WETTER, KENNEY_WIND, WETTER_AB_STUFE } from '@brett-und-blatt/kenney3d';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Fog,
  NeutralToneMapping,
  NormalBlending,
  PointsMaterial,
  type DirectionalLight,
  type Group,
  type HemisphereLight,
  type Points,
} from 'three';
import { useGrafik } from '../grafik';
import { strahlenGewaehlt, WALDLICHT } from '../leuchten/strahlen';
import { HIMMEL_SPIEGEL, himmelLicht } from '../stoffe/himmel';
import { Himmel } from './Himmel';
import { Lichtbahnen } from './Lichtbahnen';
import { nachtlicht } from './nachtlicht';
import { Niederschlag, treibgutFarbe } from './Niederschlag';
import { Sonnenschatten } from './Sonnenschatten';
import { TAGESLICHT } from './tageslicht';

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
  /** Eigenes Wetter außerhalb der Landschaften (Stadt); Landeswetter gilt nur ohne festgelegte `stimmung`. */
  grundWetter?: LandWetter | undefined;
  /** Echte Sonnenschatten um den Fokus (nur hohe Grafikstufen). */
  schatten?: boolean;
  /** Wie dicht hier Bäume stehen (0…1), für Lichtstrahlen außerhalb der Landschaften mit `lichtbahnen`. */
  walddichte?: ((x: number, z: number) => number) | undefined;
}

/** Dunst am Blickpunkt (0…1) für Bodennebel und Nebelmeer; `Atmosphaere` schreibt ihn. */
export const DUNST = { uDunst: { value: 0 } };

/** Höchstens so viele Wirkungen mit Teilchen zugleich. */
const SICHTBAR_MAX = 14;

/** Was das Wetter mit dem Boden macht (#2438); die Werte selbst liegen beim Baukasten (`kenney3d`, `wetter.ts`). */
export { BODEN_WETTER };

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

/** Feste Zufallszahlen je Teilchen, damit nichts pro Bild neu gewürfelt wird. */
function streu(i: number, k: number): number {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

type Bewegung = (i: number, t: number, aus: [number, number, number]) => void;

/** Eine Punktwolke, deren Orte je Bild aus der Zeit folgen. */
function Teilchen({ anzahl, farbe, farbe2, groesse, deckung = 1, leuchtend, bewege, children }: { anzahl: number; farbe: string; farbe2?: string; groesse: number; deckung?: number; leuchtend?: boolean; bewege: Bewegung; children?: ReactNode }) {
  const [geometrie, material] = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(anzahl * 3), 3));
    const farben = new Float32Array(anzahl * 3);
    const [a, b] = [new Color(farbe), new Color(farbe2 ?? farbe)];
    for (let i = 0; i < anzahl; i += 1) (streu(i, 9) < 0.5 ? a : b).toArray(farben, i * 3);
    g.setAttribute('color', new BufferAttribute(farben, 3));
    const m = new PointsMaterial({ map: punktBild(), size: groesse, vertexColors: true, transparent: true, opacity: deckung, depthWrite: false, blending: leuchtend ? AdditiveBlending : NormalBlending });
    if (leuchtend) m.userData.glut = 3;
    return [g, m];
  }, [anzahl, farbe, farbe2, groesse, deckung, leuchtend]);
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
        <spriteMaterial userData={{ glut: 2.2 }} map={punktBild()} color="#ffd27a" transparent opacity={0.75 * stark} depthWrite={false} blending={AdditiveBlending} />
      </sprite>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
        <planeGeometry args={[r * 2, r * 2]} />
        <meshBasicMaterial map={punktBild()} color="#ffbd55" transparent opacity={0.55 * stark} depthWrite={false} blending={AdditiveBlending} />
      </mesh>
    </group>
  );
}

/** Bringt eine Lichtfarbe auf die Helligkeit von Weiß, ohne ihren Ton zu ändern. */
function gleichHell(c: Color): void {
  c.multiplyScalar(1 / (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b));
}

export function Atmosphaere({ stimmung, wirkungen, landschaften, zierde, fokus, nebel, weite = 90, onKlang, niederschlag = 1, wolken = true, grundWetter, schatten = false, walddichte }: AtmosphaereProps) {
  const scene = useThree((s) => s.scene);
  const grafik = useGrafik();
  const tonOben = useMemo(() => new Color(), []);
  const tonUnten = useMemo(() => new Color(), []);
  const tonSonne = useMemo(() => new Color(), []);
  const bogen = useRef(0);
  const gl = useThree((s) => s.gl);
  // Am Handy auch auf hoher Stufe keine Lichtbahnen: viele durchsichtige Flächen kosten dort zu viel.
  const amFinger = useMemo(() => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches, []);
  const wald = useRef({ staerke: 0, sonne: [0, 1, 0] as [number, number, number] });
  const ruhig = useMemo(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const hemi = useRef<HemisphereLight>(null);
  const sonne = useRef<DirectionalLight>(null);
  const lichtTraeger = useRef<Group>(null);
  const farbe = useMemo(() => new Color('#bfe3f2'), []);
  const fog = useMemo(() => new Fog('#bfe3f2', 100, 1000), []);
  useEffect(() => {
    const [alteFarbe, alterNebel] = [scene.background, scene.fog];
    scene.background = farbe;
    scene.fog = fog;
    return () => {
      scene.background = alteFarbe;
      scene.fog = alterNebel;
      BODEN_WETTER.uNass.value = BODEN_WETTER.uSchneeDecke.value = BODEN_WETTER.uWolkenSchatten.value = BODEN_WETTER.uWetterAn.value = 0;
      KENNEY_WIND.uWind.value.set(0, 0);
      DUNST.uDunst.value = 0;
      WALDLICHT.wald = 0;
    };
  }, [scene, farbe, fog]);

  const [nah, setNah] = useState<readonly Wirkung[]>([]);
  const [regen, setRegen] = useState({ regen: 0, schnee: 0, sand: 0, grau: 0, nacht: false, treib: '', teufel: false });
  const fern = useRef({ front: [0, 0] as [number, number], leuchten: [1, 0, 0] as [number, number, number], schnuppen: 0 });
  const plan = useMemo(() => new KlangPlan(), []);
  const gegrollt = useRef(-1);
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
    let h = landschaften ? mitLandschaften(basis, landschaften, x, z, wetter) : basis;
    // Ohne Festlegung im Editor bringt jedes Land sein eigenes Wetter mit.
    const land = stimmung ? null : landWetterAm(landschaften ?? [], grundWetter, x, z, jetzt);
    if (land) h = mitWetter(h, land);
    const regenDa = Math.max(wetter.regen, land?.regen ?? 0);
    const schneeDa = Math.max(wetter.schnee, land?.schnee ?? 0);
    const sandDa = land?.sand ?? 0;
    const grauDa = Math.min(1, Math.max(wetter.wolken, land?.wolken ?? 0, wetter.nebel, sandDa));
    // Weich überblenden, damit beim Betreten eines Regengebiets nichts springt.
    bild.current = h;
    // Boden: wird rasch nass und trocknet langsam; Schnee bleibt etwas liegen.
    const nachziehen = (u: { value: number }, ziel: number, auf: number, ab: number) => {
      u.value += (ziel - u.value) * (erstes.current ? 1 : Math.min(1, dt * (ziel > u.value ? auf : ab)));
    };
    BODEN_WETTER.uWetterAn.value = grafik.stufe >= WETTER_AB_STUFE && !gl.xr.isPresenting ? 1 : 0;
    nachziehen(BODEN_WETTER.uNass, Math.max(wetter.regen, land?.regen ?? 0), 0.25, 0.03);
    nachziehen(BODEN_WETTER.uSchneeDecke, Math.max(wetter.schnee, land?.schnee ?? 0), 0.08, 0.02);
    // In warmen Ländern bleibt auch kein Schnee von unterwegs liegen.
    if (!stimmung) BODEN_WETTER.uSchneeDecke.value = Math.min(BODEN_WETTER.uSchneeDecke.value, Math.max(wetter.schnee, schneeErlaubt(landschaften ?? [], x, z)));
    const bewoelkt = Math.max(wetter.wolken, land?.wolken ?? 0);
    // Schatten nur bei Sonne: unter geschlossener Decke gibt es keine.
    nachziehen(BODEN_WETTER.uWolkenSchatten, wolken ? h.tag * Math.min(1, h.wolkig) * (1 - bewoelkt) : 0, 1, 1);
    // Wind: Pflanzen und Fahnen wiegen sich, Regen steht schräg, Wolken und ihre Schatten ziehen in seine Richtung.
    const wind = windAm({ wolken: bewoelkt, regen: regenDa, schnee: schneeDa, nebel: wetter.nebel, sand: sandDa }, jetzt);
    const staerke = ruhig ? 0 : wind.staerke;
    KENNEY_WIND.uWind.value.set(Math.cos(wind.richtung) * staerke, Math.sin(wind.richtung) * staerke);
    KENNEY_WIND.uWindZeit.value += ruhig ? 0 : Math.min(dt, 0.1);
    BODEN_WETTER.uWolkenZug.value.addScaledVector(KENNEY_WIND.uWind.value, Math.min(dt, 0.1));
    const k = erstes.current ? 1 : Math.min(1, dt * 1.5);
    erstes.current = false;
    ziel.setRGB(h.farbe[0] / 255, h.farbe[1] / 255, h.farbe[2] / 255, 'srgb');
    farbe.lerp(ziel, k);
    fog.color.copy(farbe);
    BODEN_WETTER.uHimmelFarbe.value.copy(farbe);
    // Für spiegelnde Stoffe (Wasser): derselbe Himmel wie in der Kuppel.
    HIMMEL_SPIEGEL.uHimmelHorizont.value.copy(farbe);
    HIMMEL_SPIEGEL.uHimmelZenit.value.fromArray(h.zenit);
    HIMMEL_SPIEGEL.uHimmelGrau.value = grauDa;
    HIMMEL_SPIEGEL.uSonnenSchein.value.setRGB(h.schein[0] / 255, h.schein[1] / 255, h.schein[2] / 255, 'srgb');
    HIMMEL_SPIEGEL.uSonnenOrt.value.fromArray(h.sonnenOrt);
    HIMMEL_SPIEGEL.uMondOrt.value.fromArray(h.mondOrt);
    HIMMEL_SPIEGEL.uMondGlanz.value = Math.min(1, h.sterne) * (1 - grauDa);
    HIMMEL_SPIEGEL.uHimmelLicht.value = himmelLicht(farbe);
    // Fern am Horizont: die Regenfront vor dem Schauer (das Landeswetter steht vorher fest) und Wetterleuchten.
    const spaeter = stimmung ? 0 : landWetterAm(landschaften ?? [], grundWetter, x, z, jetzt + 100_000).regen;
    const naht = wolken ? Math.max(0, spaeter - regenDa) : 0;
    fern.current.front = [-Math.cos(wind.richtung) * naht, -Math.sin(wind.richtung) * naht];
    const blitz = wetterleuchten(jetzt);
    const gewittrig = wolken && schneeDa === 0 ? Math.max(naht, regenDa) * (0.45 + 0.55 * Math.min(1, h.nacht + 1 - h.tag)) : 0;
    fern.current.leuchten = [Math.cos(blitz.richtung), Math.sin(blitz.richtung), blitz.staerke * Math.min(1, gewittrig * 1.5)];
    fern.current.schnuppen = wolken ? Math.min(1, h.sterne) * (1 - grauDa) : 0;
    fog.near += (nebel[0] * h.sicht * h.sicht - fog.near) * k;
    fog.far += (nebel[1] * h.sicht - fog.far) * k;
    // Lichtfarben folgen der Tageszeit: mittags wie gehabt, morgens und abends golden, nachts bläulich.
    const nachtAnteil = Math.min(1, h.nacht);
    const daemmer = Math.max(0, 1 - h.tag - nachtAnteil) * (1 - grauDa);
    TAGESLICHT.nacht = nachtAnteil;
    TAGESLICHT.daemmer = daemmer;
    tonSonne.set('#ffffff').lerp(ziel.setRGB(h.schein[0] / 255, h.schein[1] / 255, h.schein[2] / 255, 'srgb'), daemmer * 0.6).lerp(ziel.set('#9db4ff'), nachtAnteil);
    tonOben.set('#ffffff').lerp(ziel.set('#d8ccf4'), daemmer).lerp(ziel.set('#8fa0e0'), nachtAnteil);
    // Nur der Farbton ändert sich, nicht die Helligkeit: Abend und Nacht bleiben so lesbar wie bisher.
    gleichHell(tonSonne);
    gleichHell(tonOben);
    tonUnten.set('#8fa77a').lerp(ziel.set('#a8836a'), daemmer).lerp(ziel.set('#3a4468'), nachtAnteil);
    const mondschein = gl.toneMapping === NeutralToneMapping ? nachtlicht(nachtAnteil, tonSonne, tonOben, tonUnten) : 1;
    if (hemi.current) {
      hemi.current.intensity += (h.hemi * mondschein - hemi.current.intensity) * k;
      hemi.current.color.lerp(tonOben, k);
      hemi.current.groundColor.lerp(tonUnten, k);
    }
    if (sonne.current) {
      sonne.current.intensity += (h.sonne * (1 + 0.15 * daemmer) * mondschein - sonne.current.intensity) * k;
      sonne.current.color.lerp(tonSonne, k);
      // Die Schatten an den Flächen wandern mit Sonne und Mond.
      const [sx, sy, sz] = h.sonnenOrt[1] > 0 ? h.sonnenOrt : h.mondOrt;
      sonne.current.position.set(sx * 250, Math.max(1.2, sy) * 250, sz * 250);
    }
    const imWald = (landschaften ?? []).reduce((m, l) => (l.lichtbahnen ? Math.max(m, landschaftsAnteil(l, x, z)) : m), 0);
    const [wx, wy, wz] = h.sonnenOrt;
    wald.current.staerke = imWald * h.tag * (1 - grauDa) * (wy > 0.1 ? 1 : 0);
    wald.current.sonne = [wx, Math.max(0.5, wy), wz];
    const strahlenWald = wolken ? Math.max(imWald, walddichte?.(x, z) ?? 0) * Math.max(0, 1 - h.nacht) * (1 - grauDa) * (wy > 0.1 ? 1 : 0) : 0;
    WALDLICHT.wald += (strahlenWald - WALDLICHT.wald) * k;
    // Dunst: Länder mit trockenem Sandwetter bleiben klar.
    const trocken = (landschaften ?? []).reduce((m, l) => (l.wetter?.sand ? Math.max(m, landschaftsAnteil(l, x, z)) : m), 0);
    const duenst = wolken ? dunst({ nebel: Math.max(wetter.nebel, land?.nebel ?? 0), daemmer, nacht: nachtAnteil, nass: BODEN_WETTER.uNass.value, sand: Math.max(sandDa, trocken), schnee: schneeDa }) : 0;
    DUNST.uDunst.value += (duenst - DUNST.uDunst.value) * k;
    const bogenZiel = h.sonnenOrt[1] > 0.05 && regenDa < 0.5 ? Math.min(1, BODEN_WETTER.uNass.value * 2) * (1 - grauDa) : 0;
    bogen.current += (bogenZiel - bogen.current) * k;

    if (onKlang) for (const ruf of plan.step(jetzt, x, z, regenDa > 0.5 ? { ...s, wetter: 'regen' } : s, zierde ? [...(wirkungen ?? []), ...zierde] : wirkungen, Math.random)) onKlang(ruf);
    // Fernes Grollen, einige Sekunden nach dem Wetterleuchten.
    const donner = onKlang && gewittrig > 0.25 ? donnerAm(jetzt) : null;
    if (donner && donner.fenster !== gegrollt.current && jetzt >= donner.ab && jetzt < donner.ab + 1500) {
      gegrollt.current = donner.fenster;
      onKlang!({ name: donner.name, volume: 0.45 * Math.min(1, gewittrig * 1.5) });
    }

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
    const land0 = (landschaften ?? []).find((l) => (l.treibgut || l.staubteufel) && landschaftsAnteil(l, x, z) > 0.5);
    const neu = { treib: land0?.treibgut ?? '', teufel: !!land0?.staubteufel && regenDa === 0 && sandDa === 0 && !nacht, regen: stufe(regenDa), schnee: stufe(schneeDa), sand: stufe(sandDa), grau: stufe(Math.min(1, regenDa + schneeDa * 0.6 + wetter.wolken * 0.4 + (land?.wolken ?? 0) * 0.3)), nacht };
    setRegen((alt) => ((Object.keys(neu) as (keyof typeof neu)[]).every((key) => alt[key] === neu[key]) ? alt : neu));
  });

  return (
    <>
      <hemisphereLight ref={hemi} args={['#ffffff', '#8fa77a', 1.0]} />
      <group ref={lichtTraeger}>
        <directionalLight ref={sonne} position={[120, 220, 80]} intensity={1.9} />
      </group>
      {schatten && <Sonnenschatten sonne={sonne} traeger={lichtTraeger} fokus={fokus} />}
      {/* Die schlichten Bänder nur, wenn die Strahlen der Nachbearbeitung mit `?strahlen=0` abgeschaltet sind. */}
      {wolken && grafik.stufe >= 3 && !amFinger && !strahlenGewaehlt() && (
        <Lichtbahnen
          fokus={fokus}
          lies={(s) => {
            s.set(...wald.current.sonne).normalize();
            return gl.xr.isPresenting ? 0 : wald.current.staerke;
          }}
        />
      )}
      <Himmel
        lies={(stand) => {
          stand.horizont.copy(farbe);
          stand.grau = regen.grau;
          stand.wolken = wolken ? 1 : 0;
          const h = bild.current;
          if (!h || !wolken) return;
          stand.zenit.fromArray(h.zenit);
          stand.schein.setRGB(h.schein[0] / 255, h.schein[1] / 255, h.schein[2] / 255, 'srgb');
          stand.sterne = h.sterne;
          stand.sonne.fromArray(h.sonnenOrt);
          stand.mond.fromArray(h.mondOrt);
          // Nachts nur dünne Wolken, damit die Sterne zu sehen sind.
          stand.wolken = 1 - 0.55 * Math.min(1, h.sterne);
          stand.dichte = h.wolkig;
          stand.voll = grafik.stufe >= 3;
          stand.fein = grafik.stufe >= 4;
          stand.bogen = bogen.current;
          stand.front = fern.current.front;
          stand.leuchten = fern.current.leuchten;
          stand.schnuppen = fern.current.schnuppen;
          stand.zug = [BODEN_WETTER.uWolkenZug.value.x, BODEN_WETTER.uWolkenZug.value.y];
        }}
      />
      {nah.map((w) => (
        <WirkungBild key={`${w.id}:${w.a}:${w.r}`} w={w} nacht={regen.nacht} />
      ))}
      {wolken && !ruhig && regen.regen === 0 && regen.schnee === 0 && regen.sand === 0 && (
        <Niederschlag art="laub" fokus={fokus} staerke={niederschlag} farbe={regen.treib || treibgutFarbe(new Date().getMonth())} />
      )}
      {wolken && !ruhig && regen.teufel && <Niederschlag art="teufel" fokus={fokus} staerke={niederschlag} />}
      {regen.regen > 0 && <Niederschlag art="regen" fokus={fokus} staerke={regen.regen * niederschlag} />}
      {regen.schnee > 0 && <Niederschlag art="schnee" fokus={fokus} staerke={regen.schnee * niederschlag} />}
      {regen.sand > 0 && <Niederschlag art="sand" fokus={fokus} staerke={regen.sand * niederschlag} />}
    </>
  );
}
