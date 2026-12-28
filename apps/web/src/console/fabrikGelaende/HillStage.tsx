/* Bühne der Fabrik im Gelände: Kamera, Zeiger auf dem Hang, Geisterbild und Messwerte. */
import { BUILDING, BUILDINGS, heightOf } from '@brett-und-blatt/fabrik';
import { BODEN_GRAS_URL, BODEN_KALK_URL, BODEN_LEHM_URL, BODEN_SCHOTTER_URL, HOLZTRICHTER_URL, TRETRADKRAN_URL } from '@brett-und-blatt/fabrik/modelle';
import { heightAt } from '@brett-und-blatt/gelaende';
import { KenneyParts, type KenneyPlacement } from '@brett-und-blatt/kenney3d';
import { useSchlichterBoden } from '@brett-und-blatt/welt3d/boden';
import { useGrafik } from '@brett-und-blatt/welt3d/grafik';
import type { Welt } from '@brett-und-blatt/world-mutschelbach';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { BoxGeometry, Color, ConeGeometry, InstancedMesh, MathUtils, Matrix4, Mesh, MeshBasicMaterial, Raycaster, RepeatWrapping, SRGBColorSpace, TextureLoader, Vector2, Vector3, type PerspectiveCamera } from 'three';
import { MapControls } from 'three/examples/jsm/controls/MapControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { SCHIEBT } from '../echazwerk/BauZeiger';
import type { KameraGriff } from '../echazwerk/steuerung';
import type { Bauer } from '../echazwerk/bauer';
import { ZEIGER } from '../echazwerk/bedienung';
import { SecondMeter, type Second } from '../abbauProbe/measure';
import { BED_Y } from './belts';
import { CORNER, SIDE } from './hill';
import type { Runner } from './runner';
import { HillScene } from './scene';

/** Ein Finger, der sich weniger bewegt, tippt. */
const TAP_PX = 10;
const START = { x: 52, y: 50 } as const;

export interface StageProps {
  runner: Runner;
  welt: Welt;
  bauer: Bauer;
  /** Ebnen in der Hand: Antippen macht Platz statt nachzusehen. */
  levelling: boolean;
  onLevel: (cell: number) => void;
  /** Controller und Tastatur greifen darüber auf die Kamera. */
  griff: RefObject<KameraGriff | null>;
  /** Mit Controller oder Tasten zeigt ein Pfeil, wo der Zeiger steht. */
  marker: boolean;
  onMeasure?: ((second: Second & { counts: HillScene['counts'] }) => void) | undefined;
}

export function HillStage(props: StageProps) {
  const { runner, welt, bauer, onMeasure } = props;
  const [crane, hopper] = useLoader(GLTFLoader, [TRETRADKRAN_URL, HOLZTRICHTER_URL]);
  const { sparsam } = useGrafik();
  const plain = useSchlichterBoden();
  const [gras, kalk, lehm, schotter] = useLoader(TextureLoader, [BODEN_GRAS_URL, BODEN_KALK_URL, BODEN_LEHM_URL, BODEN_SCHOTTER_URL]);
  const textures = useMemo(() => {
    for (const texture of [gras!, kalk!, lehm!, schotter!]) {
      texture.wrapS = texture.wrapT = RepeatWrapping;
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = 4;
      texture.needsUpdate = true;
    }
    return { gras: gras!, kalk: kalk!, lehm: lehm!, schotter: schotter! };
  }, [gras, kalk, lehm, schotter]);
  const phone = useMemo(() => matchMedia('(pointer: coarse)').matches, []);
  const still = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const most = sparsam ? 600 : phone ? 1500 : 3000;
  const [scene, setScene] = useState<HillScene | null>(null);
  const size = useThree((s) => s.size);
  useEffect(() => {
    const made = new HillScene(runner.hill, welt, { crane: crane!.scene, hopper: hopper!.scene }, plain ? undefined : textures);
    setScene(made);
    return () => {
      setScene(null);
      made.dispose();
    };
  }, [runner, welt, crane, hopper, plain, textures]);

  const building = props.levelling || !SCHIEBT.has(bauer.werkzeug.art);
  useEffect(() => scene?.showGrid(building), [scene, building]);

  const meter = useMemo(() => new SecondMeter(), []);
  useFrame(({ camera, gl }, dt) => {
    if (!scene) return;
    // Die Zahlen von `gl.info` gelten noch dem vorigen Bild.
    const { calls, triangles } = gl.info.render;
    const tick = runner.frame(dt, scene.near);
    const start = performance.now();
    scene.setBuild(runner.hill.bau);
    camera.updateMatrixWorld();
    scene.show(camera as PerspectiveCamera, size.height, tick, runner.run, runner.pulse, most, still);
    const second = meter.add(dt * 1000, runner.compute + performance.now() - start, triangles, calls);
    if (second) onMeasure?.({ ...second, counts: scene.counts });
  });

  return (
    <>
      <HillCamera runner={runner} building={building} griff={props.griff} />
      <Pointer {...props} />
      {scene && <primitive object={scene.root} />}
      <Rocks runner={runner} />
    </>
  );
}

/** Felsbrocken am Rand des Vorkommens, damit man es von weitem findet. */
function Rocks({ runner }: { runner: Runner }) {
  const placements = useMemo(() => {
    const { field } = runner.hill;
    return [[37.5, 21, 4.6], [39, 25.5, 3.2], [63.5, 22, 4.2], [64.5, 27, 5], [48, 19.4, 3.6], [57, 18.8, 4.8]].map(([x, y, scale], i): KenneyPlacement => ({
      kit: 'survival-kit', model: 'resource-stone-large', pos: [CORNER.x + x!, heightAt(field, CORNER.x + x!, CORNER.z + y!) - 0.1, CORNER.z + y!], rotY: i * 73, scale: scale!,
    }));
  }, [runner]);
  return <KenneyParts placements={placements} />;
}

/** Schiebt, dreht und zoomt wie im Echazwerk; der Blickpunkt liegt immer auf dem Hang. */
function HillCamera({ runner, building, griff }: { runner: Runner; building: boolean; griff: StageProps['griff'] }) {
  const { camera, gl } = useThree();
  const controls = useRef<MapControls | null>(null);
  /** Punkt, der im Bild bleiben soll, und Ausschlag des rechten Sticks. */
  const followed = useRef<Vector3 | null>(null);
  const stick = useRef({ x: 0, y: 0 });
  const { field } = runner.hill;
  useEffect(() => {
    const cam = camera as PerspectiveCamera;
    const tall = cam.aspect < 1;
    const c = new MapControls(cam, gl.domElement);
    const look = (x: number, y: number, away: number, tilt: number, turn: number): void => {
      const [t, r] = [MathUtils.degToRad(tilt), MathUtils.degToRad(turn)];
      c.target.set(CORNER.x + x, heightAt(field, CORNER.x + x, CORNER.z + y), CORNER.z + y);
      cam.position.set(Math.sin(r) * Math.cos(t), Math.sin(t), Math.cos(r) * Math.cos(t)).multiplyScalar(away).add(c.target);
      c.update();
    };
    c.enableDamping = true;
    c.dampingFactor = 0.12;
    c.minDistance = 8;
    c.maxDistance = tall ? 240 : 170;
    c.minPolarAngle = MathUtils.degToRad(12);
    c.maxPolarAngle = MathUtils.degToRad(74);
    look(START.x, START.y, tall ? 58 : 46, tall ? 44 : 36, -28);
    controls.current = c;
    // Wer selbst schiebt, dem folgt die Kamera nicht mehr.
    const own = (): void => void (followed.current = null);
    c.addEventListener('start', own);
    griff.current = {
      zoome: (factor) => {
        const away = cam.position.clone().sub(c.target);
        cam.position.copy(c.target).add(away.setLength(MathUtils.clamp(away.length() * factor, c.minDistance, c.maxDistance)));
      },
      // Am Hang gibt es keinen Bahnhof.
      bahnhof: () => {},
      mitte: () => [c.target.x - CORNER.x, c.target.z - CORNER.z],
      viertel: () => Math.round(c.getAzimuthalAngle() / (Math.PI / 2)),
      folge: (x, y) => void (followed.current = new Vector3(CORNER.x + x, heightAt(field, CORNER.x + x, CORNER.z + y), CORNER.z + y)),
      schiebe: (x, y) => {
        stick.current = { x, y };
        if (x || y) followed.current = null;
      },
    };
    // Prüfhaken für Bilder und Messungen: Ziel in Feldern, Abstand, Neigung und Drehung in Grad.
    const w = window as unknown as { __hillLook?: typeof look };
    w.__hillLook = look;
    return () => {
      delete w.__hillLook;
      c.dispose();
      controls.current = null;
      griff.current = null;
    };
  }, [camera, gl, field, griff]);
  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const { mouseButtons, touches } = ZEIGER[building ? 'bauen' : 'schauen'];
    c.mouseButtons = { ...mouseButtons };
    c.touches = { ...touches };
  }, [building, camera, gl]);
  useFrame((_, dt) => {
    const c = controls.current;
    if (!c) return;
    const shift = (dx: number, dz: number): void => {
      c.target.x += dx;
      c.target.z += dz;
      camera.position.x += dx;
      camera.position.z += dz;
    };
    // Rechter Stick: in Blickrichtung schieben, aus der Ferne schneller.
    const { x: sx, y: sy } = stick.current;
    if (sx || sy) {
      const turn = c.getAzimuthalAngle();
      const far = c.getDistance() * Math.min(dt, 0.1);
      shift((sx * Math.cos(turn) + sy * Math.sin(turn)) * far, (sy * Math.cos(turn) - sx * Math.sin(turn)) * far);
    }
    // Der Zeiger bleibt im mittleren Teil des Bilds, über der Werkzeugleiste.
    if (followed.current) {
      const seen = followed.current.clone().project(camera);
      if (Math.abs(seen.x) > 0.55 || seen.y > 0.4 || seen.y < -0.2) {
        const part = Math.min(1, dt * 5);
        shift((followed.current.x - c.target.x) * part, (followed.current.z - c.target.z) * part);
      }
    }
    c.update();
    const [x, z] = [MathUtils.clamp(c.target.x, CORNER.x, CORNER.x + SIDE), MathUtils.clamp(c.target.z, CORNER.z, CORNER.z + SIDE)];
    const by = new Vector3(x, heightAt(field, x, z), z).sub(c.target);
    c.target.add(by);
    camera.position.add(by);
    // Nie durch einen Hang hindurch.
    const floor = heightAt(field, camera.position.x, camera.position.z) + 2;
    if (camera.position.y < floor) camera.position.y = floor;
  }, -1);
  return null;
}

/** Wo der Strahl den Hang trifft, in Metern der Welt. Geht in Schritten und halbiert den letzten. */
export function hitGround(field: Parameters<typeof heightAt>[0], from: Vector3, dir: Vector3, reach = 500): Vector3 | null {
  const at = new Vector3();
  const above = (t: number): number => {
    at.copy(dir).multiplyScalar(t).add(from);
    return at.y - heightAt(field, at.x, at.z);
  };
  let low = 0;
  for (let t = 1; t < reach; t += Math.max(0.5, above(t) * 0.4)) {
    if (above(t) > 0) {
      low = t;
      continue;
    }
    let high = t;
    for (let i = 0; i < 12; i++) {
      const mid = (low + high) / 2;
      if (above(mid) > 0) low = mid;
      else high = mid;
    }
    above(high);
    return at.clone();
  }
  return null;
}

/** Finger und Maus auf dem Hang, dazu das Geisterbild. */
function Pointer({ runner, bauer, levelling, onLevel, marker }: StageProps) {
  const { camera, gl } = useThree();
  const ghost = useRef<InstancedMesh>(null);
  const latest = useRef({ levelling, onLevel });
  latest.current = { levelling, onLevel };
  useEffect(() => {
    const el = gl.domElement;
    const ray = new Raycaster();
    const fingers = new Set<number>();
    let leads: number | null = null;
    let from: [number, number] = [0, 0];
    let moved = false;
    const spot = (e: PointerEvent, inside = false): { x: number; y: number; cell: number } | null => {
      const r = el.getBoundingClientRect();
      ray.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
      const hit = hitGround(runner.hill.field, ray.ray.origin, ray.ray.direction);
      if (!hit) return null;
      let [x, y] = [hit.x - CORNER.x, hit.z - CORNER.z];
      if (!inside && (x < 0 || y < 0 || x >= SIDE || y >= SIDE)) return null;
      [x, y] = [MathUtils.clamp(x, 0, SIDE - 0.01), MathUtils.clamp(y, 0, SIDE - 0.01)];
      return { x, y, cell: Math.floor(y) * SIDE + Math.floor(x) };
    };
    const pans = (): boolean => latest.current.levelling || SCHIEBT.has(bauer.werkzeug.art);
    const tap = (cell: number): void => {
      if (latest.current.levelling) latest.current.onLevel(cell);
      else bauer.melde(runner.hill.explain(cell));
    };
    const down = (e: PointerEvent): void => {
      if (e.pointerType === 'touch') fingers.add(e.pointerId);
      if (fingers.size > 1) {
        bauer.merkeZweiFinger();
        if (leads !== null) bauer.brich();
        leads = null;
        return;
      }
      const s = e.button === 0 ? spot(e) : null;
      if (!s) return;
      leads = e.pointerId;
      from = [e.clientX, e.clientY];
      moved = false;
      if (!pans()) bauer.druecke(s.cell);
    };
    const move = (e: PointerEvent): void => {
      if (leads === null) {
        if (e.pointerType === 'mouse' && e.buttons === 0 && e.target === el) bauer.setzeZeiger(spot(e)?.cell ?? null);
        return;
      }
      if (e.pointerId !== leads) return;
      if (Math.hypot(e.clientX - from[0], e.clientY - from[1]) > TAP_PX) moved = true;
      if (!moved || pans()) return;
      const s = spot(e, true);
      if (s) bauer.ziehe(s.cell, s.x, s.y);
    };
    const up = (e: PointerEvent): void => {
      fingers.delete(e.pointerId);
      if (e.pointerId !== leads) return;
      leads = null;
      const s = spot(e, true);
      if (!s) return void bauer.brich();
      if (!pans()) bauer.lasseLos(s.cell);
      else if (!moved) tap(s.cell);
      if (e.pointerType === 'touch') bauer.setzeZeiger(null);
    };
    const cancel = (e: PointerEvent): void => {
      fingers.delete(e.pointerId);
      if (e.pointerId !== leads) return;
      leads = null;
      bauer.brich();
    };
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
    };
  }, [camera, gl, bauer, runner]);

  const [form, stuff] = useMemo(() => [new BoxGeometry(0.92, 1, 0.92).translate(0, 0.5, 0), new MeshBasicMaterial({ transparent: true, opacity: 0.62, depthWrite: false })], []);
  useEffect(() => () => {
    form.dispose();
    stuff.dispose();
  }, [form, stuff]);
  const drawn = useRef(-1);
  const pin = useMemo(() => {
    const made = new Mesh(new ConeGeometry(0.45, 1.1, 4).rotateX(Math.PI), new MeshBasicMaterial({ color: '#21d4fd' }));
    made.visible = false;
    return made;
  }, []);
  useEffect(() => () => {
    pin.geometry.dispose();
    pin.material.dispose();
  }, [pin]);
  useFrame(() => {
    const at = bauer.zeiger;
    pin.visible = marker && at !== null;
    // Über den Häusern, damit man ihn auch dahinter sieht.
    if (at !== null) pin.position.set(CORNER.x + (at % SIDE) + 0.5, heightOf(runner.hill.site, at) / 100 + 4, CORNER.z + Math.floor(at / SIDE) + 0.5);
    const mesh = ghost.current;
    if (!mesh || drawn.current === bauer.stand) return;
    drawn.current = bauer.stand;
    const { hill } = runner;
    const m = new Matrix4();
    let n = 0;
    const box = (cell: number, bottom: number, tall: number, color: string): void => {
      if (n >= MAX_GHOST) return;
      mesh.setMatrixAt(n, m.makeScale(1, tall, 1).setPosition((cell % SIDE) + 0.5, bottom, Math.floor(cell / SIDE) + 0.5));
      mesh.setColorAt(n++, new Color(color));
    };
    const { bahn, haeuser, falsch, weg, anfang, zeiger } = bauer.vorschau;
    const on = (cell: number): number => heightOf(hill.site, cell) / 100 + BED_Y;
    for (const c of bahn) box(c.at, on(c.at) + (c.bridge ? 0.5 : 0), 0.18, '#35d07f');
    for (const cell of falsch) box(cell, on(cell), 0.2, '#ff4b3a');
    for (const cell of weg) box(cell, on(cell), 0.3, '#ff9a2e');
    if (anfang !== null) box(anfang, on(anfang), 0.35, '#ffe14d');
    for (const h of haeuser) {
      const place = h.geht && zeiger !== null && bauer.werkzeug.art === 'haus' ? hill.foresee(h.type, zeiger, bauer.werkzeug.ware) : null;
      const good = h.geht && typeof place !== 'string';
      const { width, height } = BUILDINGS[h.type]!;
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const cell = h.at + y * SIDE + x;
        box(cell, place && typeof place !== 'string' ? place.level / 100 : on(cell), h.type === BUILDING.quarry ? 2.4 : 1.5, good ? '#35d07f' : '#ff4b3a');
      }
    }
    if (zeiger !== null && haeuser.length === 0) box(zeiger, on(zeiger), 0.08, '#ffe14d');
    mesh.count = n;
    mesh.visible = n > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={ghost} args={[form, stuff, MAX_GHOST]} position={[CORNER.x, 0, CORNER.z]} frustumCulled={false} visible={false} />
      <primitive object={pin} />
    </>
  );
}

const MAX_GHOST = 600;
