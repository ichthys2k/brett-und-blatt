/*
 * Probe `#/fabrik-messung?plaetze=48` (Plan „Überall bauen“, E2): so viele voll bebaute Plätze dicht nebeneinander, gezeichnet
 * wie in der Stadt (`AreaScenes` und die Schleife aus `FactoryInWorld`), auf schlichtem Boden ohne die übrige Stadt. Misst
 * Bilder je Sekunde und Speicher aus der Bauansicht und von weiter weg. Unverlinktes Werkzeug, gespeichert wird nichts.
 */
import { KACHEL, TerrainSource, WELT_SEED, baueKachel, digPlace, holeSpielWelt, seedNumber, withTerrain, type Welt } from '@brett-und-blatt/world-mutschelbach';
import type { Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BufferAttribute, BufferGeometry, Group, InterleavedBuffer, Mesh, MeshLambertMaterial, type InstancedMesh, type Object3D, type PerspectiveCamera } from 'three';
import { AreaScenes } from '../fabrikGelaende/areaScenes';
import { SKY_LIGHT, SUN_LIGHT, useLightGraphics } from '../fabrikGelaende/light';
import { Runner } from '../fabrikGelaende/runner';
import { AreaScene, VIEW } from '../fabrikGelaende/scene';
import { denseTiles, manyWorks, measureWorks, type Cost } from './many';
import { frameStats, shortAgent } from './measure';

const SETTLE_MS = 2000;
const MEASURE_MS = 5000;
/** Auf sehr langsamen Geräten wird länger gemessen, bis genug Bilder da sind. */
const MIN_FRAMES = 20;
/** Abstand und Neigung der Kamera: wie beim Öffnen des Baumodus und weit herausgezogen. */
const VIEWS = [{ name: 'Bauansicht', away: 46, tilt: 36 }, { name: 'weit', away: 170, tilt: 55 }] as const;
const NOTHING: ReadonlySet<number> = new Set();

/** Belegter Speicher des Programms in MB; nur Chrome und Edge sagen ihn. */
const heapMb = (): number | null => {
  const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
  return memory ? Math.round(memory.usedJSHeapSize / 1e6) : null;
};

/** Daten aller Netze unter `root` in MB, jeder Puffer einmal: ungefähr das, was auf der Grafikkarte liegt. */
function bufferMb(root: Object3D): number {
  const seen = new Set<ArrayBufferLike>();
  let bytes = 0;
  const add = (a: BufferAttribute | InterleavedBuffer | null | undefined) => {
    if (!a || seen.has(a.array.buffer)) return;
    seen.add(a.array.buffer);
    bytes += a.array.byteLength;
  };
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const geometry = o.geometry as BufferGeometry;
    for (const a of Object.values(geometry.attributes)) add(a as BufferAttribute);
    add(geometry.index);
    add((o as InstancedMesh).instanceMatrix);
    add((o as InstancedMesh).instanceColor);
  });
  return Math.round(bytes / 1e5) / 10;
}

/** Boden um die Plätze, so fein wie in der Fabrikprobe (`GroundScene`), aber ohne deren Muster. */
function groundOf(welt: Welt, works: Works): { root: Group; dispose(): void } {
  const source = new TerrainSource();
  source.set(works.field);
  const relief = withTerrain(welt.relief, source);
  const root = new Group();
  const material = new MeshLambertMaterial({ vertexColors: true });
  const regions = works.hills.slice(2).map((hill) => hill.area.region);
  const [x0, z0] = [Math.min(...regions.map((r) => r.tx)) * KACHEL, Math.min(...regions.map((r) => r.tz)) * KACHEL];
  const [x1, z1] = [Math.max(...regions.map((r) => r.tx + r.tw)) * KACHEL, Math.max(...regions.map((r) => r.tz + r.th)) * KACHEL];
  for (let cx = Math.floor((x0 - VIEW) / KACHEL); cx * KACHEL < x1 + VIEW; cx++) for (let cz = Math.floor((z0 - VIEW) / KACHEL); cz * KACHEL < z1 + VIEW; cz++) {
    const [mx, mz] = [(cx + 0.5) * KACHEL, (cz + 0.5) * KACHEL];
    const away = Math.hypot(Math.max(x0 - mx, 0, mx - x1), Math.max(z0 - mz, 0, mz - z1));
    if (away > VIEW) continue;
    const net = baueKachel(relief, seedNumber(WELT_SEED), cx, cz, works.field.covers(cx, cz) ? 2 : away < 90 ? 8 : 16);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(net.positions, 3));
    geometry.setAttribute('normal', new BufferAttribute(net.normals, 3));
    geometry.setAttribute('color', new BufferAttribute(net.colors, 3));
    geometry.setIndex(new BufferAttribute(net.indices, 1));
    root.add(new Mesh(geometry, material));
  }
  return {
    root,
    dispose: () => {
      for (const mesh of root.children as Mesh[]) mesh.geometry.dispose();
      material.dispose();
    },
  };
}

function Scene({ welt, runner, onLine, onDone }: { welt: Welt; runner: Runner; onLine: (line: string) => void; onDone: () => void }) {
  const light = useLightGraphics();
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const phone = useMemo(() => matchMedia('(pointer: coarse)').matches, []);
  const made = useMemo(() => {
    const models = { crane: new Group(), hopper: new Group() };
    return {
      areas: new AreaScenes(runner.works, (area) => new AreaScene(runner.works.hills[area]!, models, undefined, light)),
      ground: groundOf(welt, runner.works),
    };
  }, [welt, runner, light]);
  useEffect(() => () => {
    made.areas.dispose();
    made.ground.dispose();
  }, [made]);
  const centre = useMemo(() => {
    const plots = runner.works.hills.slice(2).map((hill) => hill.area);
    const x = plots.reduce((sum, a) => sum + a.corner.x + a.side / 2, 0) / plots.length;
    const z = plots.reduce((sum, a) => sum + a.corner.z + a.side / 2, 0) / plots.length;
    return { x, y: runner.works.heightAt(x, z), z };
  }, [runner]);
  const run = useRef({ view: 0, since: 0, last: 0, times: [] as number[], cpu: [] as number[], calls: 0, triangles: 0, done: false });

  useFrame(({ gl }) => {
    const r = run.current;
    if (r.done) return;
    const now = performance.now();
    const dt = r.last ? now - r.last : 0;
    r.last = now;
    const view = VIEWS[r.view]!;
    const tilt = (view.tilt * Math.PI) / 180;
    camera.position.set(centre.x, centre.y + view.away * Math.sin(tilt), centre.z + view.away * Math.cos(tilt));
    camera.lookAt(centre.x, centre.y, centre.z);

    const before = made.areas.drawn.size;
    made.areas.follow(camera.position.x, camera.position.z);
    const { works } = runner;
    const tick = runner.frame(dt / 1000, works.hills.map((_, i) => made.areas.drawn.get(i)?.near ?? NOTHING));
    camera.updateMatrixWorld();
    const most = phone ? 1500 : 3000;
    for (const [i, area] of made.areas.drawn) {
      area.setBuild(works.hills[i]!.bau);
      area.show(camera, size.height, tick, runner.runs[i] ?? null, runner.pulses[i] ?? null, most / Math.max(2, made.areas.drawn.size), false);
    }
    // Erst messen, wenn alle Plätze in Sicht stehen.
    if (made.areas.drawn.size !== before || !r.since) {
      r.since = now;
      return;
    }
    if (now - r.since < SETTLE_MS) return;
    r.calls = Math.max(r.calls, gl.info.render.calls);
    r.triangles = Math.max(r.triangles, gl.info.render.triangles);
    r.times.push(dt);
    r.cpu.push(performance.now() - now);
    if (now - r.since < SETTLE_MS + MEASURE_MS || r.times.length < MIN_FRAMES) return;
    const stats = frameStats(r.times, r.calls, r.triangles);
    const drawn = [...made.areas.drawn.keys()].filter((i) => i >= 2).length;
    const cpu = r.cpu.sort((a, b) => a - b)[Math.floor(r.cpu.length / 2)]!;
    onLine(`${view.name}: ${drawn} eigene Plätze gezeichnet, ${stats.fps.toFixed(1)} Bilder/s, 95-%-Bildzeit ${stats.p95.toFixed(1)} ms, Fabrik je Bild ${cpu.toFixed(1)} ms (ohne Zeichnen), ${stats.drawCalls} Zeichenaufrufe, ${stats.triangles} Dreiecke`);
    onLine(`${view.name}: Speicher ${heapMb() ?? '?'} MB, Netzdaten ${bufferMb(made.areas.root)} MB, ${gl.info.memory.geometries} Geometrien, ${gl.info.memory.textures} Texturen`);
    Object.assign(r, { view: r.view + 1, since: 0, times: [], cpu: [], calls: 0, triangles: 0 });
    if (r.view === VIEWS.length) {
      r.done = true;
      onDone();
    }
  });

  return (
    <>
      <color attach="background" args={['#bcd4e6']} />
      <hemisphereLight args={[SKY_LIGHT.sky, SKY_LIGHT.ground, SKY_LIGHT.intensity]} />
      <directionalLight position={SUN_LIGHT.position} color={SUN_LIGHT.color} intensity={SUN_LIGHT.intensity} />
      <primitive object={made.ground.root} />
      <primitive object={made.areas.root} />
    </>
  );
}

const costLine = (c: Cost): string => `${c.plots} Plätze, ${c.houses} Häuser: Fabrik ${c.plantChars} Zeichen (Werkort ${c.chars}), Laden ${c.loadMs.toFixed(0)} ms, Takt ${c.tickMs.toFixed(2)} ms (95 %: ${c.tickP95Ms.toFixed(2)} ms), Sichern ${c.saveMs.toFixed(0)} ms (ohne Ablage)`;

export default function ManyPlots({ count }: { count: number }) {
  const [lines, setLines] = useState<string[]>([]);
  const [state, setState] = useState<{ welt: Welt; runner: Runner } | null>(null);
  const [done, setDone] = useState(false);
  const add = useMemo(() => (line: string) => setLines((all) => [...all, line]), []);
  useEffect(() => {
    // Erst den Hinweis zeigen, dann rechnen: Der Aufbau hält die Seite eine Weile an.
    const timer = window.setTimeout(() => {
      try {
        const welt = holeSpielWelt();
        const ground = digPlace(welt.relief.abbau ? { ...welt, relief: welt.relief.abbau.grund } : welt);
        const empty = heapMb();
        const works = manyWorks(ground, denseTiles(ground, count));
        const cost = measureWorks(ground, works);
        add(`Browser: ${shortAgent(navigator.userAgent)}, Fenster ${window.innerWidth} × ${window.innerHeight}, Speicher vor dem Aufbau ${empty ?? '?'} MB`);
        add(costLine(cost));
        setState({ welt, runner: new Runner(works) });
      } catch (error) {
        console.error(error);
        add(`Abgebrochen: ${error instanceof Error ? error.message : String(error)}`);
        setDone(true);
      }
    }, 100);
    return () => window.clearTimeout(timer);
  }, [count, add]);

  return (
    <div className="fbm-overlay">
      <div className="fbm-stage">
        {state && !done && (
          <Canvas dpr={Math.min(window.devicePixelRatio || 1, 2)} camera={{ fov: 45, near: 1, far: 2000 }} gl={{ antialias: true, powerPreference: 'high-performance' }}>
            <Scene welt={state.welt} runner={state.runner} onLine={add} onDone={() => setDone(true)} />
          </Canvas>
        )}
      </div>
      <pre className="fbm-report" role="status" data-done={done}>
        {`${done ? 'Fertig.' : `${count} Plätze werden gebaut und gemessen …`}\n${lines.join('\n')}`}
      </pre>
    </div>
  );
}
