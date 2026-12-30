/*
 * Echazwerk (#2577): Bauansicht der Baufläche in Pfullingen, unverlinkt unter `#/echazwerk`. Eine Probe mit laufender
 * Beispielfabrik, in der man baut (Bedienung als Daten in `bedienung.ts`). Prüf-Parameter: `fabrik=gross` (voller Werkort, nie
 * gesichert), `technik=1` (Messwerte). Mit `?stufe=1` die erste Spielstufe: eigener Stand, leere Fläche, Anleitung bis
 * 6 Mutscheln je Minute (`stufe.ts`). Ohne Stufe drei Speicherplätze (`Platzwahl.tsx`).
 */
import { BUILDINGS } from '@brett-und-blatt/fabrik';
import { GrafikRegler, useGrafikDpr } from '@brett-und-blatt/welt3d/grafik';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { MathUtils, Vector3, type PerspectiveCamera } from 'three';
import { MapControls } from 'three/examples/jsm/controls/MapControls.js';
import { navigate, paths } from '../../lib/router';
import { ConsoleFrame } from '../ConsoleFrame';
import { BauZeiger, SCHIEBT, type LupenOrt } from './BauZeiger';
import { Bauleiste } from './Bauleiste';
import { Bauer } from './bauer';
import { HINWEISE_CONTROLLER, ZEIGER } from './bedienung';
import { FabrikInWelt } from './FabrikInWelt';
import { BAHNHOF_X } from './bahnform';
import { BAUFLAECHEN } from '@brett-und-blatt/world-mutschelbach';
import { FLAECHE, GLEIS_Z_AB } from './flaeche';
import { Lupe } from './Lupe';
import { ENG_AB, StufenAnzeige, frageNeu } from './StufenAnzeige';
import { StufenBuehne } from './StufenBuehne';
import { Traeger } from './Traeger';
import { auftrag } from './auftrag';
import { FALTEN_AB, bauten, epoche } from './stufe';
import { gemerkterPlatz, merkePlatz } from './platzMerker';
import { PLAETZE, platzName, type Hinweis, type Platz, type Speicherplatz } from '@brett-und-blatt/fabrik-gelaende/echazwerk/protokoll';
import { Platzwahl } from './Platzwahl';
import { Rueckkehrer } from './Rueckkehrer';
import type { FabrikSzene } from './szene';
import { WEIT, baueUmgebung, type Umgebung } from './umgebung';
import type { KameraGriff } from './steuerung';
import { holeWerk, type Werk } from './werk';
import { BAHNSTUFE, ENINGEN, PFULLINGEN, SPEC, bauplatz, ortName, stufenSpec, type BauSpec } from '@brett-und-blatt/fabrik-gelaende/echazwerk/zug';
import { Leuchten } from '@brett-und-blatt/welt3d/leuchten';
import './echazwerk.css';

const FOV = 45;
const HIMMEL = '#cfe6ee';
/** Mitte der Beispielfabrik in der Welt. */
const BLICK = new Vector3(FLAECHE.x0 + 64, 0, FLAECHE.z0 + 27);
/** Die Stufe beginnt nah an einem leeren Stück Wiese: Abstand hoch bzw. quer in Metern. */
const BLICK_STUFE = new Vector3(FLAECHE.x0 + 64, 0, FLAECHE.z0 + 30);
const NAH_STUFE = [40, 30] as const;

const HINWEISE: Record<Hinweis, string> = {
  fremd: 'Das Echazwerk ist schon in einem anderen Fenster offen. Hier wird nichts gespeichert.',
  neuer: 'Dein Stand stammt aus einer neueren Fassung. Er bleibt erhalten, hier wird nichts gespeichert.',
  kaputt: 'Dein Stand lässt sich nicht lesen. Er bleibt liegen, hier wird nichts gespeichert.',
  speicher: 'Dieses Gerät speichert gerade nicht. Das Echazwerk läuft trotzdem.',
};

function parameter(): URLSearchParams {
  return new URLSearchParams(window.location.hash.split('?')[1] ?? '');
}

/** Schiebt, dreht und zoomt; mit einem Werkzeug in der Hand gehören Finger und linke Maustaste dem Bauen (`ZEIGER`). */
function BauKamera({ bauen, stufe, nord, griff, onSelbst }: { bauen: boolean; stufe: boolean; nord: number; griff: React.RefObject<KameraGriff | null>; onSelbst: () => void }) {
  const { camera, gl } = useThree();
  const steuer = useRef<MapControls | null>(null);
  /** Punkt, der im Bild bleiben soll, und Ausschlag des rechten Sticks. */
  const folgt = useRef<Vector3 | null>(null);
  const stick = useRef({ x: 0, y: 0 });
  /** Flug zum Bahnhof und zurück: Blickpunkt und Lage der Kamera dazu; `vorher` merkt sich den Bauplatz. */
  const flug = useRef<{ ziel: Vector3; weg: Vector3 } | null>(null);
  const vorher = useRef<{ ziel: Vector3; weg: Vector3 } | null>(null);
  useEffect(() => {
    const cam = camera as PerspectiveCamera;
    const hoch = cam.aspect < 1;
    const neigung = MathUtils.degToRad(hoch ? 48 : 42);
    const abstand = stufe ? NAH_STUFE[hoch ? 0 : 1] : hoch ? 78 : 66;
    // Die Stufe schaut gerade, damit „rechts“ auf dem Steuerkreuz auch rechts ist.
    const dreh = stufe ? 0 : MathUtils.degToRad(-24);
    const blick = stufe ? BLICK_STUFE : BLICK;
    cam.position.set(blick.x + Math.sin(dreh) * Math.cos(neigung) * abstand, Math.sin(neigung) * abstand, blick.z + Math.cos(dreh) * Math.cos(neigung) * abstand);
    const c = new MapControls(cam, gl.domElement);
    c.target.copy(blick);
    c.enableDamping = true;
    c.dampingFactor = 0.12;
    c.minDistance = 8;
    c.maxDistance = hoch ? 330 : 190;
    c.minPolarAngle = MathUtils.degToRad(12);
    c.maxPolarAngle = MathUtils.degToRad(72);
    c.update();
    // Wer selbst schiebt oder dreht, bricht den Flug ab.
    const selbst = (): void => {
      flug.current = null;
      onSelbst();
    };
    c.addEventListener('start', selbst);
    steuer.current = c;
    griff.current = {
      zoome: (faktor) => {
        const weg = cam.position.clone().sub(c.target);
        cam.position.copy(c.target).add(weg.setLength(MathUtils.clamp(weg.length() * faktor, c.minDistance, c.maxDistance)));
      },
      bahnhof: (hin) => {
        folgt.current = null;
        const hoch = cam.aspect < 1;
        const lage = (grad: number, abstand: number): Vector3 => new Vector3(0, Math.sin(MathUtils.degToRad(grad)), Math.cos(MathUtils.degToRad(grad))).multiplyScalar(abstand);
        if (hin) {
          vorher.current = { ziel: c.target.clone(), weg: cam.position.clone().sub(c.target) };
          // Flacher als beim Bauen, damit man hinter dem Bahnhof das Dorf und die Berge sieht.
          flug.current = { ziel: new Vector3(FLAECHE.x0 + BAHNHOF_X, 0, FLAECHE.z0 + GLEIS_Z_AB - 3), weg: lage(36, hoch ? 56 : 36) };
        } else flug.current = vorher.current ?? { ziel: BLICK_STUFE.clone(), weg: lage(48, NAH_STUFE[hoch ? 0 : 1]) };
      },
      mitte: () => [c.target.x - FLAECHE.x0, c.target.z - FLAECHE.z0],
      viertel: () => Math.round(c.getAzimuthalAngle() / (Math.PI / 2)),
      folge: (x, y) => void (folgt.current = new Vector3(FLAECHE.x0 + x, 0, FLAECHE.z0 + y)),
      schiebe: (x, y) => {
        stick.current = { x, y };
        if (x || y) folgt.current = null;
      },
    };
    // Prüfhaken für Bilder und Messungen: Ziel auf der Fläche, Abstand, Neigung und Drehung in Grad.
    const w = window as unknown as { __echazwerkBlick?: (x: number, z: number, abstand: number, neigung: number, dreh?: number) => void };
    w.__echazwerkBlick = (x, z, a, n, d = -24) => {
      const [ne, dr] = [MathUtils.degToRad(n), MathUtils.degToRad(d)];
      c.target.set(FLAECHE.x0 + x, 0, FLAECHE.z0 + z);
      cam.position.set(c.target.x + Math.sin(dr) * Math.cos(ne) * a, Math.sin(ne) * a, c.target.z + Math.cos(dr) * Math.cos(ne) * a);
      c.update();
    };
    return () => {
      delete w.__echazwerkBlick;
      c.dispose();
      steuer.current = null;
      griff.current = null;
    };
  }, [camera, gl, griff, stufe, onSelbst]);
  useEffect(() => {
    const c = steuer.current;
    if (!c) return;
    const { mouseButtons, touches } = ZEIGER[bauen ? 'bauen' : 'schauen'];
    c.mouseButtons = { ...mouseButtons };
    c.touches = { ...touches };
  }, [bauen, camera, gl]);
  useFrame((_, dt) => {
    const c = steuer.current;
    if (!c) return;
    // Rechter Stick: in Blickrichtung schieben, aus der Ferne schneller.
    const { x: sx, y: sy } = stick.current;
    if (sx || sy) {
      const w = c.getAzimuthalAngle();
      const weit = c.getDistance() * Math.min(dt, 0.1);
      c.target.x += (sx * Math.cos(w) + sy * Math.sin(w)) * weit;
      c.target.z += (sy * Math.cos(w) - sx * Math.sin(w)) * weit;
      camera.position.x += (sx * Math.cos(w) + sy * Math.sin(w)) * weit;
      camera.position.z += (sy * Math.cos(w) - sx * Math.sin(w)) * weit;
    }
    // Der Zeiger von Controller und Pfeiltasten bleibt im mittleren Teil des Bilds, über der Werkzeugleiste.
    if (folgt.current) {
      const n = folgt.current.clone().project(camera);
      if (Math.abs(n.x) > 0.6 || n.y > 0.6 || n.y < -0.35) {
        const anteil = Math.min(1, dt * 5);
        const [dx, dz] = [(folgt.current.x - c.target.x) * anteil, (folgt.current.z - c.target.z) * anteil];
        c.target.set(c.target.x + dx, 0, c.target.z + dz);
        camera.position.x += dx;
        camera.position.z += dz;
      }
    }
    const f = flug.current;
    if (f) {
      const anteil = Math.min(1, dt * 4);
      const weg = camera.position.clone().sub(c.target).lerp(f.weg, anteil);
      c.target.lerp(f.ziel, anteil);
      camera.position.copy(c.target).add(weg);
      if (c.target.distanceTo(f.ziel) < 0.1 && weg.distanceTo(f.weg) < 0.1) flug.current = null;
    }
    c.update();
    // Die Ansicht bleibt über der Fläche (nach Norden bis zum Gleis); die Kamera wandert um dasselbe Stück mit.
    const [x, z] = [MathUtils.clamp(c.target.x, FLAECHE.x0, FLAECHE.x1), MathUtils.clamp(c.target.z, FLAECHE.z0 - nord, FLAECHE.z1)];
    camera.position.x += x - c.target.x;
    camera.position.z += z - c.target.z;
    c.target.set(x, 0, z);
  }, -1);
  return null;
}

/** Bildzeiten, Zeichenaufrufe und Dreiecke; schreibt zweimal je Sekunde in das Feld. */
function Messung({ werk, szene, feld }: { werk: Werk; szene: React.RefObject<FabrikSzene | null>; feld: React.RefObject<HTMLPreElement | null> }) {
  const m = useRef({ zeiten: [] as number[], seit: 0 });
  useFrame(({ gl }, dt) => {
    const r = m.current;
    r.zeiten.push(dt * 1000);
    r.seit += dt;
    if (r.seit < 0.5 || !feld.current) return;
    r.seit = 0;
    const letzte = (r.zeiten = r.zeiten.slice(-120));
    const sortiert = [...letzte].sort((a, b) => a - b);
    const { puls, umbauMs } = werk.stand;
    const z = szene.current?.zaehler;
    const werte = {
      bilder: Math.round(1000 / (letzte.reduce((a, b) => a + b, 0) / letzte.length)),
      p95: Math.round(sortiert[Math.floor(sortiert.length * 0.95)]! * 10) / 10,
      aufrufe: gl.info.render.calls,
      dreiecke: gl.info.render.triangles,
      stuecke: z ? `${z.nah} nah, ${z.mittel} mittel, ${z.fern} fern` : '',
      warenImBild: z?.waren ?? 0,
      warenGesamt: puls?.waren ?? 0,
      geliefert: puls?.geliefert ?? 0,
      msJeSpielsekunde: Math.round((puls?.msJeSekunde ?? 0) * 100) / 100,
      laengsterBlockMs: Math.round((puls?.laengster ?? 0) * 100) / 100,
      umbauMs: umbauMs === null ? null : Math.round(umbauMs),
    };
    feld.current.textContent = Object.entries(werte).map(([k, v]) => `${k}: ${v}`).join('\n');
    feld.current.dataset.werte = JSON.stringify(werte);
  });
  return null;
}

export function ConsoleEchazwerk({ stufe = false }: { stufe?: boolean }) {
  const [fest, technik] = useMemo((): [Platz | null, boolean] => {
    const p = parameter();
    return [stufe ? 'stufe' : p.get('fabrik') === 'gross' ? 'gross' : null, p.get('technik') === '1'];
  }, [stufe]);
  const [gewaehlt, setGewaehlt] = useState<Speicherplatz>(gemerkterPlatz);
  const [platzwahl, setPlatzwahl] = useState(false);
  const platz = fest ?? gewaehlt;
  const freierPlatz = PLAETZE.find((p) => p === platz);
  const werk = useMemo(() => holeWerk(platz), [platz]);
  const stand = useSyncExternalStore(werk.abonniere, () => werk.stand);
  const begruesst = useCallback(() => werk.begruesst(), [werk]);
  const dpr = useGrafikDpr();
  const szene = useRef<FabrikSzene | null>(null);
  const merkeSzene = useCallback((s: FabrikSzene | null) => void (szene.current = s), []);
  const feld = useRef<HTMLPreElement>(null);
  const griff = useRef<KameraGriff | null>(null);
  /** Wohin die Figur in der Stufe läuft, in Feldern. */
  const ziel = useRef<{ x: number; z: number }>({ x: 64, z: 34 });
  const nummer = stand.stufe?.epoche ?? 1;
  /** Der Werkort, dessen Bau gerade da ist. */
  const ort = stand.bau?.ort ?? PFULLINGEN;
  const spec: BauSpec = useMemo(() => (stufe ? stufenSpec(nummer, ort) : SPEC), [stufe, nummer, ort]);
  const bretter = stand.stufe?.bretter ?? 0;
  const bauer = useMemo(() => {
    /** Vor das Haus, damit die Figur und was sie trägt nicht darin verschwinden. */
    const laufeZu = (feld: number, breit = 1, tief = 1): void => void (ziel.current = { x: (feld % SPEC.width) + breit / 2, z: Math.floor(feld / SPEC.width) + tief + 1.4 });
    const neu: Bauer = new Bauer(
      (zug) => {
        werk.baue(zug);
        if (stufe && zug.art === 'haus') {
          laufeZu(zug.feld, 2, 2);
          // Ein Haus je Wahl: sonst steht unter dem Zeiger gleich „kein Platz“.
          neu.nimm({ art: 'schauen' });
        }
      },
      (feld) => {
        const bau = werk.stand.bau;
        const plot = bau && bauplatz(bau, SPEC);
        const haus = plot?.buildings.get(plot.owner[feld]!);
        if (haus) laufeZu(haus.at, haus.type.width, haus.type.height);
        else laufeZu(feld);
        werk.trage(feld);
      },
      !stufe,
      (von, nach) => werk.esel(von, nach),
    );
    neu.mitte = () => griff.current?.mitte() ?? [64, 34];
    return neu;
  }, [werk, stufe]);
  useEffect(() => bauer.setzeHand(stand.stufe?.hand ?? null), [bauer, stand.stufe]);
  const belegt = useMemo(() => (stand.bau ? stand.bau.gebaeude.filter((b) => BUILDINGS[b.type]!.kind === 'machine').length : 0), [stand.bau]);
  useEffect(() => bauer.setzeVoll(stand.puls?.voll ?? []), [bauer, stand.puls]);
  const anleitung = useMemo(() => (stufe && stand.stufe && stand.bau ? auftrag(stand.stufe, stand.bau.gebaeude) : null), [stufe, stand.stufe, stand.bau]);
  useEffect(() => bauer.setzeHelfer(stand.stufe?.helfer ?? []), [bauer, stand.stufe]);
  useEffect(() => bauer.setzeAngetrieben(stand.stufe?.angetrieben ?? []), [bauer, stand.stufe]);
  useSyncExternalStore(bauer.abonniere, () => bauer.stand);
  useEffect(() => {
    if (stufe) bauer.weichen = nummer >= 2;
    if (stand.bau) bauer.setzePlot(bauplatz(stand.bau, spec, bretter));
  }, [bauer, stand.bau, spec, bretter, stufe, nummer]);
  useEffect(() => {
    if (stand.abgelehnt) bauer.melde(stand.abgelehnt.grund);
  }, [bauer, stand.abgelehnt]);
  const [lupe, setLupe] = useState<LupenOrt | null>(null);
  const [umgebung, setUmgebung] = useState<Umgebung | null>(null);
  useEffect(() => {
    // Erst die Fabrik zeigen, dann die Landschaft bauen.
    let gebaut: Umgebung | null = null;
    const id = window.setTimeout(() => {
      gebaut = baueUmgebung(ort === ENINGEN ? BAUFLAECHEN.eningen : FLAECHE);
      setUmgebung(gebaut);
    }, 30);
    return () => {
      window.clearTimeout(id);
      setUmgebung(null);
      gebaut?.dispose();
    };
  }, [ort]);
  // Angefangenes gehört zum alten Werkort.
  useEffect(() => void bauer.verwirf(), [bauer, ort]);
  const [amBahnhof, setAmBahnhof] = useState(false);
  const vomBahnhof = useCallback(() => setAmBahnhof(false), []);
  const fliege = useCallback((hin: boolean) => {
    griff.current?.bahnhof(hin);
    setAmBahnhof(hin);
  }, []);
  // Am neuen Ort geht es auf dem Bauplatz weiter.
  const ortVorher = useRef(ort);
  useEffect(() => {
    if (ortVorher.current === ort) return;
    ortVorher.current = ort;
    if (amBahnhof) fliege(false);
  }, [ort, amBahnhof, fliege]);
  // Beginnt Stufe 7, zeigt die Ansicht zuerst den neuen Bahnhof.
  const nummerVorher = useRef(nummer);
  useEffect(() => {
    if (nummerVorher.current === BAHNSTUFE - 1 && nummer === BAHNSTUFE) fliege(true);
    nummerVorher.current = nummer;
  }, [nummer, fliege]);

  return (
    <ConsoleFrame tab={null} prompts={HINWEISE_CONTROLLER}>
      <div className="ezw" data-echazwerk={stand.bau ? 'laeuft' : 'laedt'}>
        <Canvas camera={{ fov: FOV, near: 0.5, far: 1400 }} dpr={dpr} gl={{ antialias: true, powerPreference: 'high-performance' }}>
          <GrafikRegler />
          <Leuchten />
          <color attach="background" args={[HIMMEL]} />
          <fog attach="fog" args={[HIMMEL, WEIT * 0.6, WEIT * 1.15]} />
          <hemisphereLight args={['#ffffff', '#7d8a5c', 2]} />
          <directionalLight position={[-60, 90, 40]} intensity={2.1} color="#fff1d6" />
          <BauKamera bauen={!SCHIEBT.has(bauer.werkzeug.art)} stufe={stufe} nord={stand.stufe?.stadt ? 2 - GLEIS_Z_AB : 0} griff={griff} onSelbst={vomBahnhof} />
          {stufe && <Traeger ziel={ziel} werk={werk} />}
          {stufe && <StufenBuehne werk={werk} />}
          {umgebung && <primitive object={umgebung.root} />}
          <FabrikInWelt key={platz} werk={werk} onSzene={merkeSzene} />
          <BauZeiger bauer={bauer} werk={werk} onLupe={setLupe} />
          {technik && <Messung werk={werk} szene={szene} feld={feld} />}
        </Canvas>
        <div className="ezw-oben">
          <button type="button" className="ezw-knopf" onClick={() => navigate(paths.menu)}>← Menü</button>
          {freierPlatz && <button type="button" className="ezw-knopf" aria-haspopup="dialog" onClick={() => setPlatzwahl(true)}>{platzName(freierPlatz)}</button>}
          <span className="ezw-schild" role="status">
            {!stand.bau ? 'Die Fabrik wird geladen …' : bauer.text ?? (stand.hinweis ? HINWEISE[stand.hinweis] : stufe ? `Stufe ${nummer}: ${epoche(nummer).name}${nummer >= BAHNSTUFE ? `, ${ortName(ort)}` : ''}` : belegt >= spec.maxMachines * ENG_AB ? `Es wird voll: ${belegt} von ${spec.maxMachines} Quellen und Werkstätten. Mit „Mehr“ und „Falten“ wird wieder Platz.` : `Echazwerk Pfullingen, ${stand.puls?.geliefert ?? 0} Waren geliefert`)}
          </span>
          {anleitung && <StufenAnzeige werk={werk} stufe={stand.stufe!} auftrag={anleitung} belegt={belegt} grenze={spec.maxMachines} />}
          {stand.rueckkehr && <Rueckkehrer rueckkehr={stand.rueckkehr} onZu={begruesst} />}
        </div>
        {technik && <pre ref={feld} className="ezw-technik" data-testid="echazwerk-technik" />}
        {lupe && stand.bau && <Lupe ort={lupe} bau={stand.bau} vorschau={bauer.vorschau} breite={window.innerWidth} />}
        <Bauleiste bauer={bauer} werk={werk} griff={griff} stufe={stufe ? { bauten: bauten(nummer, ort), ankommend: stand.stufe?.stadt?.orte.filter((o) => o.ort !== ort && o.ware >= 0).map((o) => o.ware), naechstes: anleitung?.bau ?? null, esel: nummer >= 2 && ort === PFULLINGEN, bauplaene: Boolean(epoche(nummer).bauplaene), falten: nummer >= FALTEN_AB, neu: () => void (stand.stufe && frageNeu(stand.stufe, werk)) } : undefined}>
          {freierPlatz && <button type="button" className="ezw-knopf" data-haupt="" onClick={() => navigate(paths.echazwerkZuFuss)}>Zu Fuß</button>}
          {stand.stufe?.stadt && <button type="button" className="ezw-knopf" data-haupt="" data-testid="echazwerk-bahnhof" onClick={() => fliege(!amBahnhof)}>{amBahnhof ? 'Bauplatz' : 'Bahnhof'}</button>}
        </Bauleiste>
        {platzwahl && freierPlatz && createPortal(
          <Platzwahl
            platz={freierPlatz}
            werk={werk}
            onZu={() => setPlatzwahl(false)}
            onWahl={(neu) => {
              merkePlatz(neu);
              setGewaehlt(neu);
              setPlatzwahl(false);
            }}
          />,
          document.body,
        )}
      </div>
    </ConsoleFrame>
  );
}
