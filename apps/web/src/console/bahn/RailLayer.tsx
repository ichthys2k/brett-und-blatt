/*
 * Die Bahn in der offenen Welt (D7): Gleise, Gelände und Züge, beim Abstecken dazu die Kamera von oben und das Antippen.
 * Liegt neben der Fabrik in derselben Zeichenfläche und liest deren laufenden Stand.
 */
import { absenkung, kruemme } from '@brett-und-blatt/welt3d/kruemmung';
import type { TrainMessage } from '@brett-und-blatt/fabrik';
import { terrainSource } from '@brett-und-blatt/world-mutschelbach';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { Raycaster, Vector2, Vector3 } from 'three';
import type { Runner } from '../fabrikGelaende/runner';
import type { RailStore } from './railStore';
import { joined, preview } from './railAim';
import type { RailEarth } from './railEarth';
import { arrowsAt } from './railGuide';
import { RailZeiger } from './RailZeiger';
import { CAR, arrowMeshes, disposeGroup, ghostMeshes, pegMeshes, railMeshes, trainMeshes } from './railScene';
import { TRAIN, earthwork, placeAt, planRail, survey } from './railModel';
import { heightAt, type LiveField } from '@brett-und-blatt/gelaende';

/** So weit darf der Finger wandern und es bleibt ein Antippen (Pixel). */
const TAP = 10;

/** `shown`: Der Boden samt Erdprofilen, wenn daneben gegraben wird; dann zeigt ihn die Welt schon selbst. */
export function RailLayer({ runner, store, feet, shown, earth = null }: { runner: Runner; store: RailStore; feet: () => { x: number; z: number } | null; shown?: LiveField | undefined; earth?: RailEarth | null }) {
  const { rails, plans, editing, planning, figur, pegs, chosen, camera: view, surface, radius, grade } = useSyncExternalStore(store.subscribe, store.get);
  const aim = useSyncExternalStore(store.aim.subscribe, store.aim.get);
  const surveys = useMemo(() => rails.map((rail) => survey(runner.works, rail.track)), [runner, rails]);
  const field = useMemo(() => shown ?? earthwork(runner.works.field, surveys), [runner, surveys, shown]);
  const ground = useMemo(() => (x: number, z: number) => heightAt(field, x, z), [field]);

  // Nach der Fabrik gesetzt (sie ist das Geschwister davor) und ihr Feld beim Verlassen zurückgegeben.
  useEffect(() => {
    if (shown) return undefined;
    terrainSource.set(field);
    return () => terrainSource.set(runner.works.field);
  }, [runner, field, shown]);

  const tracks = useMemo(() => surveys.map((s) => (s.line ? railMeshes(s.line, ground) : null)), [surveys, ground]);
  useEffect(() => () => tracks.forEach((t) => t && disposeGroup(t)), [tracks]);
  const ghosts = useMemo(() => plans.map((plan) => {
    const { line } = survey(runner.works, plan.track);
    return line ? ghostMeshes(line) : null;
  }), [runner, plans]);
  useEffect(() => () => ghosts.forEach((g) => g && disposeGroup(g)), [ghosts]);
  const trains = useMemo(() => rails.map(() => trainMeshes()), [rails]);
  useEffect(() => () => trains.forEach((t) => t.cars.forEach(disposeGroup)), [trains]);
  const posts = useMemo(() => (planning ? pegMeshes(pegs, ground, chosen) : null), [planning, pegs, ground, chosen]);
  useEffect(() => () => (posts ? disposeGroup(posts) : undefined), [posts]);

  const marked = useMemo(() => (planning ? arrowsAt(runner.works, planRail(runner.works, pegs)).map((ref) => runner.works.centre(ref)) : null), [runner, planning, pegs]);
  const arrows = useMemo(() => marked && arrowMeshes(marked, ground), [marked, ground]);
  useEffect(() => () => (arrows ? disposeGroup(arrows) : undefined), [arrows]);

  // Die Strecke bis zum Zeiger: blau passt sie, rot nicht. Fertig geplant zeigt sie ihren Verlauf samt Bögen.
  const pull = useMemo(() => {
    if (!planning) return null;
    const options = { radius, grade, earth: earth?.ordering ? earth : null, instead: plans[editing]?.track };
    const seen = aim && preview(runner.works, pegs, store.pegAt(aim.x, aim.z), options);
    if (seen) return seen.plan.survey.line ? ghostMeshes(seen.plan.survey.line, seen.fits ? '#8fd3ff' : '#ff5a3c') : null;
    const plan = planRail(runner.works, pegs, options);
    return joined(plan) && plan.problems.length === 0 && plan.survey.line ? ghostMeshes(plan.survey.line) : null;
  }, [runner, store, planning, aim, pegs, radius, grade, earth, plans, editing]);
  useEffect(() => () => (pull ? disposeGroup(pull) : undefined), [pull]);

  useFrame(() => {
    const { works } = runner;
    const tick = works.hills[0]!.site.tick;
    rails.forEach((rail, n) => {
      const train = trains[n]!;
      const line = surveys[n]!.line;
      const owner = works.hills[rail.line.area]?.site;
      const route = owner?.routes.get(rail.line.id);
      const running = !!owner && !!line && !!route && !route.closed && route.vehicle === TRAIN;
      for (const car of train.cars) car.visible = running;
      if (!running) return;
      const message = works.factory.sites.flatMap((s): TrainMessage[] => [...s.inbox, ...s.outbox, ...s.waiting])
        .find((m) => m.owner === owner.id && m.route === rail.line.id);
      // Ohne Fahrt steht der Zug am Start; hinwärts beladen, zurück leer und rückwärts geschoben.
      let done = 0;
      let ware = -1;
      let out = true;
      if (message) {
        out = message.kind === 'cargo';
        done = Math.max(0, Math.min(1, (tick - message.depart) / Math.max(1, message.arrive - message.depart)));
        ware = out ? message.ware : -1;
      }
      const length = CAR * (train.cars.length - 1);
      const head = (out ? done : 1 - done) * Math.max(0, line.length - length) + length;
      train.load(ware);
      train.cars.forEach((car, i) => {
        const p = placeAt(line, head - i * CAR);
        car.position.set(p.x, p.y + 0.22, p.z);
        car.rotation.set(0, p.heading, p.pitch, 'YZX');
      });
    });
  });

  return (
    <>
      {tracks.map((t, i) => t && <primitive key={i} object={t} />)}
      {ghosts.map((g, i) => g && i !== editing && <primitive key={`plan-${i}`} object={g} />)}
      {trains.flatMap((t, n) => t.cars.map((car, i) => <primitive key={`${n}-${i}`} object={car} />))}
      {pull && <primitive object={pull} />}
      {posts && <primitive object={posts} />}
      {arrows && <primitive object={arrows} />}
      {planning && figur && <RailZeiger works={runner.works} field={field} arrows={marked ?? []} feet={feet} store={store} />}
      {planning && !figur && <PlanCamera view={view} surface={surface} ground={ground} last={pegs.at(-1)} onTap={store.tap} onAim={store.aim.set} onLook={store.look} onPan={store.pan} onZoom={store.zoom} />}
    </>
  );
}

/** So nah (Pixel) am letzten Pflock greift ein Finger die Strecke, statt die Karte zu schieben. */
const GRAB = 44;

/** Blick von schräg oben; Ziehen schiebt, Rad und zwei Finger zoomen, Antippen setzt einen Pflock. Die Strecke folgt der Maus oder dem Finger, der am letzten Pflock zieht. */
function PlanCamera({ view, surface, ground, last, onTap, onAim, onLook, onPan, onZoom }: {
  view: { x: number; z: number; height: number } | null;
  surface: HTMLElement | null;
  ground: (x: number, z: number) => number;
  last: { x: number; z: number; up: number } | undefined;
  onTap: (x: number, z: number) => void;
  onAim: (at: { x: number; z: number } | null) => void;
  onLook: (x: number, z: number) => void;
  onPan: (dx: number, dz: number) => void;
  onZoom: (factor: number) => void;
}) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  // Über Refs, damit ein Schieben die laufende Geste nicht abreißt.
  const now = useRef({ view, last });
  now.current = { view, last };
  const ready = view !== null;
  // Nach der Kamera der Welt, wie beim Bauen (`HillCamera`).
  useFrame(() => {
    if (!view) {
      onLook(camera.position.x, camera.position.z);
      return;
    }
    const y = ground(view.x, view.z);
    camera.position.set(view.x, y + view.height, view.z + view.height * 0.55);
    camera.lookAt(view.x, y, view.z);
    camera.updateMatrixWorld();
  }, -0.9);

  useEffect(() => {
    if (!surface || !ready) return undefined;
    const fingers = new Map<number, { x: number; y: number }>();
    let moved = 0;
    let pulling = false;
    const ray = new Raycaster();
    /** Schnitt des Sehstrahls mit dem Boden: in Schritten hinab, dann halbieren. */
    const hit = (cx: number, cy: number): { x: number; z: number } | null => {
      const r = gl.domElement.getBoundingClientRect();
      ray.setFromCamera(new Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera);
      const { origin: o, direction: d } = ray.ray;
      // Gezielt wird auf den Boden, wie er zu sehen ist (Weltkrümmung).
      const seen = (x: number, z: number): number => ground(x, z) - absenkung(x, z, o);
      let low = 0;
      for (let t = 2; t < 2000; t += 2) {
        if (o.y + d.y * t <= seen(o.x + d.x * t, o.z + d.z * t)) {
          let [a, b] = [low, t];
          for (let n = 0; n < 8; n++) {
            const mid = (a + b) / 2;
            if (o.y + d.y * mid <= seen(o.x + d.x * mid, o.z + d.z * mid)) b = mid;
            else a = mid;
          }
          return { x: o.x + d.x * b, z: o.z + d.z * b };
        }
        low = t;
      }
      return null;
    };
    const onPeg = (cx: number, cy: number): boolean => {
      const peg = now.current.last;
      if (!peg) return false;
      const r = gl.domElement.getBoundingClientRect();
      const at = kruemme(new Vector3(peg.x, ground(peg.x, peg.z) + peg.up + 0.6, peg.z), camera.position).project(camera);
      return Math.hypot(r.left + ((at.x + 1) / 2) * r.width - cx, r.top + ((1 - at.y) / 2) * r.height - cy) <= GRAB;
    };
    const down = (e: PointerEvent): void => {
      surface.setPointerCapture(e.pointerId);
      pulling = fingers.size === 0 && onPeg(e.clientX, e.clientY);
      if (fingers.size === 0) moved = 0;
      else moved = TAP + 1;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    };
    const move = (e: PointerEvent): void => {
      const was = fingers.get(e.pointerId);
      // Ohne gedrückte Taste schwebt nur die Maus (oder ein Stift) über dem Boden.
      if (!was) return void (e.pointerType !== 'touch' && onAim(hit(e.clientX, e.clientY)));
      const to = { x: e.clientX, y: e.clientY };
      const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
      fingers.set(e.pointerId, to);
      moved += Math.hypot(to.x - was.x, to.y - was.y);
      if (other) {
        const [a, b] = [Math.hypot(was.x - other.x, was.y - other.y), Math.hypot(to.x - other.x, to.y - other.y)];
        if (a > 0 && b > 0) onZoom(a / b);
      } else if (moved > TAP && pulling) {
        onAim(hit(to.x, to.y));
      } else if (moved > TAP) {
        const metres = ((now.current.view?.height ?? 0) * 1.4) / Math.max(1, surface.clientHeight);
        onPan(-(to.x - was.x) * metres, -(to.y - was.y) * metres);
      }
    };
    const up = (e: PointerEvent): void => {
      if (!fingers.delete(e.pointerId) || fingers.size > 0 || (moved > TAP && !pulling) || e.type !== 'pointerup') return;
      const at = hit(e.clientX, e.clientY);
      if (at) onTap(at.x, at.z);
    };
    const leave = (e: PointerEvent): void => {
      if (e.pointerType !== 'touch') onAim(null);
    };
    const wheel = (e: WheelEvent): void => {
      e.preventDefault();
      onZoom(e.deltaY > 0 ? 1.12 : 1 / 1.12);
    };
    surface.addEventListener('pointerdown', down);
    surface.addEventListener('pointermove', move);
    surface.addEventListener('pointerup', up);
    surface.addEventListener('pointercancel', up);
    surface.addEventListener('wheel', wheel, { passive: false });
    surface.addEventListener('pointerleave', leave);
    return () => {
      surface.removeEventListener('pointerdown', down);
      surface.removeEventListener('pointermove', move);
      surface.removeEventListener('pointerup', up);
      surface.removeEventListener('pointercancel', up);
      surface.removeEventListener('wheel', wheel);
      surface.removeEventListener('pointerleave', leave);
    };
  }, [surface, camera, gl, ground, ready, onTap, onAim, onPan, onZoom]);
  return null;
}
