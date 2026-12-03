/**
 * Bewegen in der Taverne (VR-Taverne T2, #909) für alle Plattformen:
 * - Brille: linker Stick Teleport (Bogen, Zielring) oder stufenlos gehen, rechter Stick drehen
 *   (30°-Schritte oder stufenlos, immer um den Kopf), echtes Herumgehen; Vignette beim stufenlosen
 *   Bewegen, Abblenden, wenn der Kopf in einer Wand oder einem Möbel steckt. Nicht in Mixed Reality.
 * - Browser: Ich-Sicht; WASD/Pfeiltasten, Q/E drehen, rechte Maustaste halten zum Umsehen,
 *   R = zurück zum Platz, Klick bzw. Tippen auf den Boden = hingehen; Gamepad (linker Stick gehen,
 *   rechter umsehen); Handy über die Bildschirm-Sticks (`virtualInput`).
 * Rechnung in `locomotion.ts`, Standpunkt der Brille in `xr-origin.ts`.
 */
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useXR } from '@react-three/xr';
import { useEffect, useMemo, useRef } from 'react';
import { BackSide, BufferAttribute, BufferGeometry, Line, LineBasicMaterial, Mesh, Quaternion, ShaderMaterial, SphereGeometry, Vector3, type Group } from 'three';
import { EYE_SEATED, EYE_STANDING, SEAT_VIEW, SnapTurner, TURN_SPEED, blocked, deadzone, resolve, step, teleportArc, teleportOk, turnAbout } from '../locomotion';
import { getMoveMode, getPosture, getTurnMode, goHome, homeSpot, isVignetteOn, onGoHome, onSitDown, type SitTarget } from '../ui-state';
import { seatedView } from '../seating';
import { originToWorld, xrOrigin } from '../xr-origin';
import { virtualInput } from '../virtual-input';
import { pulse } from '../haptics';
import { presence } from '../presence';
import { ROOM } from '../world';

/** Gemeinsamer Zustand für Vignette und Abblenden (0…1), gesetzt von den Steuerungen. */
const comfort = { vignette: 0, fade: 0 };

const ARC_POINTS = 70;

/**
 * Brille: setzt den `XROrigin` (Grundlage `base` aus Ausrichtung und Tischhöhe plus eigenem Gehen und
 * Drehen) und wertet die Sticks aus.
 */
export function XRLocomotion({ base, originRef }: { base: [number, number, number]; originRef: React.RefObject<Group | null> }) {
  const { gl, camera } = useThree();
  const mode = useXR((s) => s.mode);
  const mixed = mode === 'immersive-ar';
  const walk = useRef({ dx: 0, dz: 0, yaw: 0, aiming: false, target: null as [number, number] | null, ok: false, seat: null as SitTarget | null, sitAt: null as SitTarget | null });
  const snap = useRef(new SnapTurner());
  const tmp = useMemo(() => ({ head: new Vector3(), dir: new Vector3(), q: new Quaternion(), oq: new Quaternion() }), []);
  const arc = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(ARC_POINTS * 3), 3));
    const line = new Line(g, new LineBasicMaterial({ color: '#7ad97a', transparent: true, opacity: 0.9, depthTest: false }));
    line.renderOrder = 20;
    line.frustumCulled = false;
    line.visible = false;
    return line;
  }, []);
  const ring = useRef<Mesh>(null);
  useEffect(() => () => {
    arc.geometry.dispose();
    (arc.material as LineBasicMaterial).dispose();
  }, [arc]);

  // Zurück zum Platz – als Zuschauer (#1122) an den Zuschauerplatz, sonst an den eigenen Platz.
  const reset = () => {
    const h = homeSpot();
    Object.assign(walk.current, { dx: h ? h.x - SEAT_VIEW.x : 0, dz: h ? h.z - SEAT_VIEW.z : 0, yaw: h ? h.yaw - SEAT_VIEW.yaw : 0, aiming: false, target: null, seat: null, sitAt: null });
  };
  useEffect(() => {
    if (homeSpot()) reset();
    return onGoHome(reset);
  }, []);
  // Hinsetzen (T3): im nächsten Bild Kopf über die Sitzfläche und Blick wie der Platz (siehe useFrame).
  useEffect(() => onSitDown((seat) => {
    walk.current.sitAt = seat;
  }), []);
  useEffect(() => {
    // Neu ausrichten (Meta-Taste) und Ende der Sitzung: zurück an den Platz.
    const onEnd = () => reset();
    gl.xr.addEventListener('sessionend', onEnd);
    let space: XRReferenceSpace | null = null;
    const onStart = () => {
      space = gl.xr.getReferenceSpace();
      space?.addEventListener('reset', onEnd);
    };
    gl.xr.addEventListener('sessionstart', onStart);
    return () => {
      gl.xr.removeEventListener('sessionend', onEnd);
      gl.xr.removeEventListener('sessionstart', onStart);
      space?.removeEventListener('reset', onEnd);
    };
  }, [gl]);

  useFrame((_, dt) => {
    const w = walk.current;
    const session = gl.xr.getSession();
    const active = Boolean(session) && !mixed;
    if (!active && (w.dx || w.dz || w.yaw) && !homeSpot()) reset();
    // Standpunkt setzen
    xrOrigin.x = base[0] + w.dx;
    xrOrigin.y = base[1];
    xrOrigin.z = base[2] + w.dz;
    xrOrigin.yaw = w.yaw;
    const o = originRef.current;
    if (o) {
      o.position.set(xrOrigin.x, xrOrigin.y, xrOrigin.z);
      o.rotation.set(0, w.yaw, 0);
      o.updateMatrixWorld();
    }
    comfort.vignette = 0;
    // Für den Avatar (T4): am eigenen Platz in Sitzhaltung oder auf einem Platz in der Taverne.
    if (session) presence.seated = Boolean(w.seat) || (!mixed && w.dx === 0 && w.dz === 0 && getPosture() === 'sitting');
    if (!active || !session) {
      comfort.fade = 0;
      arc.visible = false;
      if (ring.current) ring.current.visible = false;
      return;
    }
    const step_ = Math.min(dt, 0.1);
    camera.getWorldPosition(tmp.head);
    camera.getWorldDirection(tmp.dir);
    const headYaw = Math.atan2(-tmp.dir.x, -tmp.dir.z);
    let move = { x: 0, y: 0 };
    let turn = 0;
    let leftIndex = -1;
    session.inputSources.forEach((source, i) => {
      const axes = source.gamepad?.axes;
      if (!axes || axes.length < 4) return;
      if (source.handedness === 'left') {
        move = { x: deadzone(axes[2] ?? 0), y: deadzone(axes[3] ?? 0) };
        leftIndex = i;
      } else if (source.handedness === 'right') turn = deadzone(axes[2] ?? 0);
    });
    // Drehen um den Kopf
    // Hinsetzen: erst so drehen, dass man wie der Platz schaut, dann den Kopf über die Sitzfläche schieben.
    if (w.sitAt) {
      const seat = w.sitAt;
      w.sitAt = null;
      const turned = turnAbout({ x: xrOrigin.x, z: xrOrigin.z, yaw: w.yaw }, { x: tmp.head.x, z: tmp.head.z }, seat.yaw - headYaw);
      w.dx = turned.x - base[0] + (seat.at[0] - tmp.head.x);
      w.dz = turned.z - base[2] + (seat.at[2] - tmp.head.z);
      w.yaw = turned.yaw;
      w.seat = seat;
      pulse('select');
      return;
    }
    // Aufstehen: linker Stick nach hinten; man tritt einen halben Meter zurück.
    if (w.seat && move.y > 0.7) {
      const back = step(tmp.head.x, tmp.head.z, headYaw, { forward: -1, side: 0 }, 0.5 / 1.4);
      w.dx += back[0] - tmp.head.x;
      w.dz += back[1] - tmp.head.z;
      w.seat = null;
      move = { x: 0, y: 0 };
    }
    let delta = 0;
    if (getTurnMode() === 'snap') delta = snap.current.feed(turn);
    else if (turn) {
      delta = -turn * TURN_SPEED * step_;
      comfort.vignette = Math.max(comfort.vignette, Math.min(1, Math.abs(turn)));
    }
    if (delta) {
      const turned = turnAbout({ x: xrOrigin.x, z: xrOrigin.z, yaw: w.yaw }, { x: tmp.head.x, z: tmp.head.z }, delta);
      w.dx = turned.x - base[0];
      w.dz = turned.z - base[2];
      w.yaw = turned.yaw;
    }
    if (getMoveMode() === 'smooth') {
      arc.visible = false;
      if (ring.current) ring.current.visible = false;
      if (move.x || move.y) {
        w.seat = null;
        const [nx, nz] = step(tmp.head.x, tmp.head.z, headYaw, { forward: -move.y, side: move.x }, step_);
        w.dx += nx - tmp.head.x;
        w.dz += nz - tmp.head.z;
        comfort.vignette = Math.max(comfort.vignette, Math.min(1, Math.hypot(move.x, move.y)));
      }
    } else {
      // Teleport: Stick nach vorn zielt, Loslassen springt.
      const aiming = move.y < -0.55;
      if (aiming && leftIndex >= 0) {
        const c = gl.xr.getController(leftIndex);
        const from = originToWorld(c.position);
        tmp.oq.setFromAxisAngle(new Vector3(0, 1, 0), w.yaw).multiply(c.quaternion);
        const d = new Vector3(0, 0, -1).applyQuaternion(tmp.oq);
        const result = teleportArc(from, [d.x, d.y, d.z]);
        w.target = result.target;
        w.ok = teleportOk(result.target, [tmp.head.x, tmp.head.z]);
        const pos = arc.geometry.attributes.position as BufferAttribute;
        for (let i = 0; i < ARC_POINTS; i += 1) {
          const p = result.points[Math.min(i, result.points.length - 1)]!;
          pos.setXYZ(i, p[0], p[1], p[2]);
        }
        pos.needsUpdate = true;
        arc.visible = true;
        (arc.material as LineBasicMaterial).color.set(w.ok ? '#7ad97a' : '#d96a5a');
        if (ring.current) {
          ring.current.visible = Boolean(w.target);
          if (w.target) ring.current.position.set(w.target[0], 0.01, w.target[1]);
          ((ring.current.material as unknown) as { color: { set: (c: string) => void } }).color.set(w.ok ? '#7ad97a' : '#d96a5a');
        }
        w.aiming = true;
      } else {
        if (w.aiming && w.ok && w.target) {
          w.seat = null;
          w.dx += w.target[0] - tmp.head.x;
          w.dz += w.target[1] - tmp.head.z;
          pulse('select');
        }
        w.aiming = false;
        arc.visible = false;
        if (ring.current) ring.current.visible = false;
      }
    }
    // Kopf in Wand oder Möbel (echtes Gehen): abblenden.
    const inside = Math.abs(tmp.head.x) > ROOM.halfX - 0.05 || Math.abs(tmp.head.z) > ROOM.halfZ - 0.05 || (!w.seat && tmp.head.y < 1.0 && blocked(tmp.head.x, tmp.head.z, 0.05));
    comfort.fade += ((inside ? 1 : 0) - comfort.fade) * Math.min(1, step_ * 8);
    if (!isVignetteOn()) comfort.vignette = 0;
  });

  return (
    <>
      <primitive object={arc} />
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={20}>
        <ringGeometry args={[0.18, 0.24, 32]} />
        <meshBasicMaterial color="#7ad97a" transparent opacity={0.85} depthTest={false} />
      </mesh>
      <ComfortShade />
    </>
  );
}

const SHADE_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const SHADE_FRAGMENT = /* glsl */ `
uniform float uVignette;
uniform float uFade;
varying vec3 vDir;
void main() {
  float forward = -vDir.z;
  float edge = 1.0 - smoothstep(0.55, 0.9, forward);
  float a = max(edge * uVignette * 0.92, uFade);
  gl_FragColor = vec4(0.0, 0.0, 0.0, a);
}`;

/** Dunkle Kugel um den Kopf: Rand dunkel beim stufenlosen Bewegen (Vignette), ganz dunkel in Wänden. */
function ComfortShade() {
  const camera = useThree((s) => s.camera);
  const mesh = useMemo(() => {
    const m = new Mesh(
      new SphereGeometry(0.3, 24, 16),
      new ShaderMaterial({ uniforms: { uVignette: { value: 0 }, uFade: { value: 0 } }, vertexShader: SHADE_VERTEX, fragmentShader: SHADE_FRAGMENT, transparent: true, depthTest: false, depthWrite: false, side: BackSide }),
    );
    m.renderOrder = 100;
    m.frustumCulled = false;
    return m;
  }, []);
  useEffect(() => () => {
    mesh.geometry.dispose();
    (mesh.material as ShaderMaterial).dispose();
  }, [mesh]);
  const smooth = useRef(0);
  useFrame((_, dt) => {
    smooth.current += (comfort.vignette - smooth.current) * Math.min(1, dt * 6);
    const mat = mesh.material as ShaderMaterial;
    mat.uniforms.uVignette!.value = smooth.current;
    mat.uniforms.uFade!.value = comfort.fade;
    mesh.visible = smooth.current > 0.01 || comfort.fade > 0.01;
    camera.getWorldPosition(mesh.position);
    camera.getWorldQuaternion(mesh.quaternion);
  });
  return <primitive object={mesh} />;
}

/** Tastenzustand im Browser (ohne Eingaben in Textfeldern). */
function useKeys() {
  const keys = useRef(new Set<string>());
  useEffect(() => {
    const typing = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      return Boolean(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable));
    };
    const down = (e: KeyboardEvent) => {
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      // R sofort auslösen: Ein kurzer Druck kann zwischen zwei Bildern liegen.
      if (e.code === 'KeyR' && !e.repeat) goHome();
      else keys.current.add(e.code);
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.code);
    const blur = () => keys.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);
  return keys;
}

/** Ich-Sicht im Browser (Rechner, Handy, Gamepad); aus, solange die Brille läuft oder `?blick=` gesetzt ist. */
export function DesktopLocomotion() {
  const { camera, gl } = useThree();
  const keys = useKeys();
  const view = useRef({ x: SEAT_VIEW.x, z: SEAT_VIEW.z, eye: SEAT_VIEW.eye, yaw: SEAT_VIEW.yaw, pitch: SEAT_VIEW.pitch, moved: false, target: null as [number, number] | null, seatEye: null as number | null });
  const fixed = useMemo(() => new URLSearchParams(window.location.search).has('blick'), []);
  useEffect(() => {
    // Als Zuschauer (#1122) stehend am Zuschauerplatz, sonst sitzend am eigenen Platz.
    const toHome = () => {
      const h = homeSpot();
      if (h) Object.assign(view.current, { x: h.x, z: h.z, yaw: h.yaw, pitch: h.pitch, moved: true, target: null, seatEye: null });
      else Object.assign(view.current, { x: SEAT_VIEW.x, z: SEAT_VIEW.z, yaw: SEAT_VIEW.yaw, pitch: SEAT_VIEW.pitch, moved: false, target: null, seatEye: null });
    };
    // Schon Zuschauer, bevor die Ich-Sicht da war: gleich dorthin.
    if (homeSpot()) toHome();
    return onGoHome(toHome);
  }, []);
  // Hinsetzen (T3): Blick vom Platz, Augen über der Sitzfläche; Gehen steht wieder auf.
  useEffect(
    () =>
      onSitDown((seat) => {
        const v = seatedView({ ...seat, kind: seat.kind as 'stuhl' });
        Object.assign(view.current, { x: v.x, z: v.z, yaw: v.yaw, pitch: v.pitch, moved: true, target: null, seatEye: v.eye });
      }),
    [],
  );
  // Umsehen mit gehaltener rechter Maustaste
  useEffect(() => {
    const el = gl.domElement;
    let dragging = false;
    const down = (e: PointerEvent) => {
      if (e.button === 2) {
        dragging = true;
        el.setPointerCapture(e.pointerId);
      }
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      const v = view.current;
      v.yaw -= e.movementX * 0.004;
      v.pitch = Math.max(-1.3, Math.min(1.2, v.pitch - e.movementY * 0.004));
    };
    const up = (e: PointerEvent) => {
      if (e.button === 2) dragging = false;
    };
    const menu = (e: Event) => e.preventDefault();
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('contextmenu', menu);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('contextmenu', menu);
    };
  }, [gl]);

  useFrame((_, dt) => {
    if (fixed || gl.xr.isPresenting) return;
    const v = view.current;
    const k = keys.current;
    const t = Math.min(dt, 0.1);
    let forward = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    let side = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
    let turn = (k.has('KeyQ') || k.has('ArrowLeft') ? 1 : 0) - (k.has('KeyE') || k.has('ArrowRight') ? 1 : 0);
    let lookY = 0;
    // Bildschirm-Sticks (Handy)
    forward += -virtualInput.move.y;
    side += virtualInput.move.x;
    turn += -virtualInput.look.x;
    lookY += -virtualInput.look.y;
    // Gamepad (Steam Deck, Fernseher, Handy mit Controller)
    const pad = navigator.getGamepads?.().find((g) => g && g.connected);
    if (pad) {
      forward += -deadzone(pad.axes[1] ?? 0);
      side += deadzone(pad.axes[0] ?? 0);
      turn += -deadzone(pad.axes[2] ?? 0);
      lookY += -deadzone(pad.axes[3] ?? 0);
    }
    if (turn) v.yaw += turn * TURN_SPEED * t;
    if (lookY) v.pitch = Math.max(-1.3, Math.min(1.2, v.pitch + lookY * 1.2 * t));
    if (forward || side) {
      v.target = null;
      v.seatEye = null;
      [v.x, v.z] = step(v.x, v.z, v.yaw, { forward, side }, t);
      v.moved = true;
    } else if (v.target) {
      // Hingehen zum angeklickten Punkt
      const dx = v.target[0] - v.x;
      const dz = v.target[1] - v.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.05) v.target = null;
      else {
        const want = Math.atan2(-dx, -dz);
        let diff = want - v.yaw;
        while (diff > Math.PI) diff -= 2 * Math.PI;
        while (diff < -Math.PI) diff += 2 * Math.PI;
        v.yaw += diff * Math.min(1, t * 4);
        const before: [number, number] = [v.x, v.z];
        [v.x, v.z] = step(v.x, v.z, want, { forward: Math.min(1, d / 0.4), side: 0 }, t);
        if (Math.hypot(v.x - before[0], v.z - before[1]) < 1e-4) v.target = null; // festgelaufen
      }
      v.moved = true;
    }
    const eye = v.seatEye ?? (v.moved ? EYE_STANDING : EYE_SEATED);
    presence.seated = v.seatEye !== null || !v.moved;
    v.eye += (eye - v.eye) * Math.min(1, t * 3);
    camera.position.set(v.x, v.eye, v.z);
    camera.rotation.set(v.pitch, v.yaw, 0, 'YXZ');
  });

  // Boden zum Anklicken: nur, wenn er das vorderste getroffene Ding ist (Klicks aufs Brett laufen nicht los).
  const floor = useRef<Mesh>(null);
  const onFloor = (e: ThreeEvent<MouseEvent>) => {
    if (fixed || gl.xr.isPresenting || e.button !== 0 || e.delta > 6) return;
    if (e.intersections[0]?.object !== floor.current) return;
    const [x, z] = resolve(e.point.x, e.point.z);
    view.current.target = [x, z];
    view.current.seatEye = null;
    // Aus dem Sitz heraus erst neben den Stuhl treten (sonst steckt man im Stuhl fest).
    [view.current.x, view.current.z] = resolve(view.current.x, view.current.z);
  };
  return (
    <mesh ref={floor} visible={false} position={[0, 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]} onClick={onFloor}>
      <planeGeometry args={[ROOM.halfX * 2, ROOM.halfZ * 2]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
  );
}
