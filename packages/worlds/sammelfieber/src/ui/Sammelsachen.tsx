/*
 * Alles Bewegliche von „Sammelfieber“, was mit Sammeln zu tun hat: echte Mutscheln (achtzackige Sterne) auf dem Feld, im Flug, auf
 * dem Rücken und im Korb – zusammen ein Zeichenaufruf –, die Körbe, die Riesen-Teigkugeln, Teamringe und der Regenkegel.
 * `Erlebnis` übersetzt Ereignisse der Simulation in Wirkungen, Klänge und Vibration. Die Regeln stehen in `world.ts`.
 */
import { KenneyMerged } from '@brett-und-blatt/kenney3d';
import type { SoundName } from '@brett-und-blatt/ui';
import { EffektVorrat, ruettle } from '@brett-und-blatt/welt3d/effekte';
import type { AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { feuerNetz, hofNetz, mitGoldsaum, useSfvSchick } from './schick';
import { BufferAttribute, Color, ExtrudeGeometry, Group, InstancedMesh, MeshLambertMaterial, Object3D, Quaternion, Shape, SphereGeometry, Vector3, type Mesh } from 'three';
import { ballHere } from '../ball';
import { BALL_RADIUS, CARRY_CAP, ITEM_TOTAL, ROUND_DURATION_MS, WATER_Y, groundHeightAt, inWater, type Field } from '../field';
import { RUSH_MS, basketAt, inRush, isBotId, itemSpot, rainAt, type SammelEvent, type SammelState, type SammelTeam } from '../world';
import { announce } from '@brett-und-blatt/ui/announcer';

export const TEAM_NAMES = ['Kirsche', 'Blaubeere'] as const;
export const TEAM_COLORS = ['#d6304a', '#2f62c9'] as const;

const BROWN = new Color('#cf8a3e');
const GOLD = new Color('#ffc928');
const HOF = new Color('#ffdc6a');
const HOF_GOLD = new Color('#fff2a0');
const FEUER = new Color('#ffd86b');
const FALL_MS = 900;
const PILE_MAX = 42;
const FLY_MAX = 40;
const SLOTS = ITEM_TOTAL + 8 * CARRY_CAP + PILE_MAX * 2 + FLY_MAX;

/** Reutlinger Mutschel: achtzackiger Stern mit gewölbtem Rand. */
function mutschelGeometry(): ExtrudeGeometry {
  const shape = new Shape();
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    const r = i % 2 === 0 ? 0.4 : 0.27;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  shape.closePath();
  const geo = new ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 1, curveSegments: 1 });
  geo.translate(0, 0, -0.04);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function doughGeometry(): SphereGeometry {
  const geo = new SphereGeometry(BALL_RADIUS, 22, 14);
  const p = geo.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  const dough = new Color('#f2cf94');
  const crust = new Color('#c47a35');
  const c = new Color();
  for (let i = 0; i < p.count; i += 1) {
    // Wirbel wie bei einer Schnecke: So sieht man die Kugel rollen.
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const swirl = Math.sin(a * 3 + (p.getY(i) / BALL_RADIUS) * 4);
    c.copy(dough).lerp(crust, swirl > 0.35 ? 0.85 : 0);
    col.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new BufferAttribute(col, 3));
  return geo;
}

interface Flyer {
  from: [number, number, number];
  to: () => readonly [number, number, number];
  start: number;
  ms: number;
  gold: boolean;
  land?: () => void;
}

type PlaySound = (name: SoundName, opts?: { volume?: number; rate?: number }) => void;

/** Tonleiter fürs Einsammeln: jedes Stück im Stapel klingt höher (Dur-Dreiklang und Oktave). */
const STEPS = [1, 1.26, 1.5, 2] as const;

export class Erlebnis {
  readonly vorrat = new EffektVorrat({ ruhig: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches });
  readonly flyers: Flyer[] = [];
  /** Was die Figuren anderer Geräte tragen (aus ihren Ereignissen mitgezählt). */
  readonly carried = new Map<string, string[]>();
  private clock = 0;
  private last: { grounded: boolean; wet: boolean; vy: number; dust: number; tick: number; restlich: number; vorn: number; phase: string } | null = null;

  constructor(private readonly play: PlaySound) {}

  reset(): void {
    this.flyers.length = 0;
    this.carried.clear();
    this.last = null;
  }

  private fly(f: Omit<Flyer, 'start'>, delay = 0): void {
    if (this.flyers.length < FLY_MAX) this.flyers.push({ ...f, start: this.clock + delay });
  }

  /** Ereignis der eigenen Simulation oder eines anderen Geräts; `poseOf` liefert die Stelle der Figur `by`. */
  event(ev: SammelEvent, field: Field, state: SammelState, me: string, poseOf: (id: string) => readonly [number, number, number] | null): void {
    if (!('by' in ev)) return;
    const mine = ev.by === me;
    const at = poseOf(ev.by);
    if (!mine && !isBotId(ev.by)) {
      const list = this.carried.get(ev.by) ?? [];
      if (ev.type === 'pickup') this.carried.set(ev.by, [...list, ev.itemId].slice(-CARRY_CAP));
      if (ev.type === 'deliver') this.carried.set(ev.by, []);
      if (ev.type === 'drop') this.carried.set(ev.by, list.filter((id) => id !== ev.itemId));
    }
    if (ev.type === 'pickup') {
      const it = field.items[Number(ev.itemId.slice(1))];
      if (!it || !at) return;
      const gold = it.kind === 'gold';
      this.fly({ from: [it.x, (it.y ?? 0) + 0.5, it.z], to: () => poseOf(ev.by) ?? at, ms: 190, gold });
      if (mine) {
        const n = state.players.find((p) => p.id === 'p0')?.carry.length ?? 1;
        this.play('punkte-sammeln', { rate: STEPS[Math.min(STEPS.length, Math.max(1, n)) - 1]!, volume: gold ? 1 : 0.8 });
        this.vorrat.funken([it.x, (it.y ?? 0) + 0.6, it.z], { staerke: gold ? 1.6 : 0.8 });
        ruettle('tipp');
      }
    } else if (ev.type === 'deliver') {
      const team = ev.team ?? 0;
      const [bx, bz] = basketAt(field, state.mode, team, state.elapsedMs);
      const from = at ?? [bx, 0, bz];
      for (let i = 0; i < ev.count; i += 1) {
        this.fly(
          {
            from: [from[0], from[1] + 1.2 + i * 0.16, from[2]],
            to: () => [bx, 1.3, bz],
            ms: 380,
            gold: false,
            ...(mine ? { land: () => this.play('kenney-hud-ablegen', { volume: 0.7, rate: STEPS[Math.min(3, i)]! }) } : {}),
          },
          i * 90,
        );
      }
      if (mine) {
        const series = ev.series ?? 1;
        this.play('stapel-fertig', { rate: 1 + Math.min(4, series - 1) * 0.08 });
        announce(series > 1 ? 'serie' : 'geliefert');
        this.vorrat.konfetti([bx, 1.4, bz], 14 + Math.min(4, series) * 14);
        if (ev.count >= CARRY_CAP) ruettle('stoss');
      } else this.vorrat.funken([bx, 1.4, bz], { staerke: 0.8 });
    } else if (ev.type === 'goal') {
      const [bx, bz] = basketAt(field, state.mode, ev.team, state.elapsedMs);
      this.vorrat.konfetti([bx, 1.2, bz], 110);
      this.vorrat.staub([bx, 0.3, bz], { staerke: 2 });
      this.vorrat.stoss(0.16);
      this.play('kenney-jingle-ziel');
      ruettle('jubel');
    } else if (ev.type === 'stumble') {
      if (at) this.vorrat.staub(at, { staerke: 1.4 });
      if (mine) {
        this.vorrat.stoss(0.12);
        this.play('parcours-stups');
        announce('hoppla');
        ruettle('wumms');
      }
    } else if (ev.type === 'bounce' && mine) {
      this.play('kenney-aufprall-weich', { rate: 1.4 });
      if (at) this.vorrat.staub(at, { farbe: 0xfbf5e6 });
      ruettle('stoss');
    } else if (ev.type === 'finish') {
      const me0 = poseOf(me);
      if (me0) this.vorrat.konfetti([me0[0], me0[1] + 1, me0[2]], 120);
    }
  }

  /** Einmal je Bild: Staub beim Laufen und Landen, Spritzer am Wasser, Flüge ausklingen lassen. */
  frame(dt: number, state: SammelState): void {
    this.clock += dt * 1000;
    for (let i = this.flyers.length - 1; i >= 0; i -= 1) {
      const f = this.flyers[i]!;
      if (this.clock < f.start + f.ms) continue;
      f.land?.();
      this.flyers.splice(i, 1);
    }
    const p = state.players.find((q) => q.id === 'p0');
    if (!p) return;
    const wet = inWater(p.pos[1]);
    const was = this.last;
    if (was && wet && !was.wet) {
      this.vorrat.spritzer([p.pos[0], WATER_Y, p.pos[2]]);
      this.play('wasser-platschen', { volume: 0.5 });
    }
    if (was && p.grounded && !was.grounded && was.vy < -4 && !wet) {
      this.vorrat.staub(p.pos, { staerke: Math.min(1.8, -was.vy / 7) });
      this.play('kenney-landen', { volume: 0.35 });
    }
    let dust = (was?.dust ?? 0) + (p.grounded ? Math.hypot(p.vel[0], p.vel[2]) * dt : 0);
    if (dust > 1.5) {
      dust = 0;
      if (wet) this.vorrat.spritzer([p.pos[0], WATER_Y, p.pos[2]]);
      else if (Math.hypot(p.vel[0], p.vel[2]) > 6) this.vorrat.staub(p.pos, { staerke: 0.5 });
    }
    // Die letzten fünf Sekunden ticken.
    const left = Math.ceil((180_000 - state.elapsedMs) / 1000);
    if (was && left !== was.tick && left <= 5 && left > 0 && state.phase === 'play') this.play('countdown-tick');
    const restlich = (ROUND_DURATION_MS - state.elapsedMs) / 1000;
    // Wer im Wettstreit vorn liegt: 1 das eigene Team, -1 das andere, 0 Gleichstand.
    const vorn = state.mode === 'teams' ? Math.sign(state.scores[p.team]! - state.scores[1 - p.team]!) : 0;
    if (was && state.phase === 'play') {
      if (inRush(state.elapsedMs) && was.restlich > RUSH_MS / 1000) announce('goldenerEndspurt');
      else if (was.restlich > 10 && restlich <= 10) announce('sekunden10');
      if (vorn > 0 && was.vorn <= 0) announce('fuehrung');
      else if (vorn < 0 && was.vorn > 0) announce('ueberholt');
    }
    if (was?.phase === 'play' && state.phase === 'done') {
      if (state.mode === 'teams') announce(vorn > 0 ? 'gewonnen' : vorn < 0 ? 'verloren' : 'unentschieden');
      else announce(state.stars > 0 ? 'gewonnen' : 'verloren');
    }
    this.last = { grounded: p.grounded, wet, vy: p.vel[1], dust, tick: left, restlich, vorn, phase: state.phase };
  }

  now(): number {
    return this.clock;
  }
}

export interface FigureView {
  id: string;
  pos: readonly [number, number, number];
  yaw: number;
  team: SammelTeam;
  /** Kennungen der getragenen Stücke; bei fernen Bots nur eine Anzahl. */
  carry: readonly string[] | number;
}

const CART = [{ kit: 'fantasy-town-kit', model: 'cart', pos: [0, 0, 0] as [number, number, number], scale: 2.1 }];
const flagAt = (color: string) => [{ kit: 'minigolf-kit', model: `flag-large-${color}`, pos: [1.7, 0, -1.7] as [number, number, number], scale: 3 }, ...CART];
const CART_COOP = flagAt('green');
const CART_TEAM = [flagAt('red'), flagAt('blue')] as const;
const FEUER_TEAM = TEAM_COLORS.map((c) => new Color(c)) as unknown as readonly [Color, Color];

export function Sammelsachen({
  field,
  mode,
  stateRef,
  erlebnis,
  figures,
  selfRef,
  vr,
}: {
  field: Field;
  mode: SammelState['mode'];
  stateRef: RefObject<SammelState>;
  erlebnis: Erlebnis;
  /** Alle Figuren dieses Bildes (eigene, Bots, andere Geräte). */
  figures: () => readonly FigureView[];
  selfRef: RefObject<AvatarPoseRefState>;
  vr: boolean;
}) {
  const schick = useSfvSchick(vr);
  const parts = useMemo(() => {
    const teig = new MeshLambertMaterial({ emissive: '#7a4a12', emissiveIntensity: 0.35 });
    const mutscheln = new InstancedMesh(mutschelGeometry(), schick ? mitGoldsaum(teig) : teig, SLOTS);
    mutscheln.frustumCulled = false;
    mutscheln.name = 'sfv-mutscheln';
    mutscheln.setColorAt(0, BROWN);
    const balls = new InstancedMesh(doughGeometry(), new MeshLambertMaterial({ vertexColors: true }), 2);
    balls.frustumCulled = false;
    balls.name = 'sfv-kugeln';
    // Lichthöfe unter den Stücken und Leuchtfeuer um die Körbe.
    const extra = schick ? { hoefe: hofNetz(), feuer: feuerNetz() } : null;
    const hoefe = extra ? new InstancedMesh(extra.hoefe.geo, extra.hoefe.mat, ITEM_TOTAL) : null;
    const feuer = extra ? new InstancedMesh(extra.feuer.geo, extra.feuer.mat, 2) : null;
    for (const m of [hoefe, feuer]) {
      if (!m) continue;
      m.frustumCulled = false;
      m.setColorAt(0, GOLD);
      m.count = 0;
    }
    if (hoefe) hoefe.name = 'sfv-hoefe';
    if (feuer) feuer.name = 'sfv-korbfeuer';
    return { mutscheln, balls, hoefe, feuer, spin: [new Quaternion(), new Quaternion()], seen: [new Vector3(), new Vector3()] };
  }, [schick]);
  useEffect(
    () => () => {
      for (const m of [parts.mutscheln, parts.balls, parts.hoefe, parts.feuer]) {
        if (!m) continue;
        m.geometry.dispose();
        (m.material as MeshLambertMaterial).dispose();
        m.dispose();
      }
    },
    [parts],
  );
  const help = useMemo(() => ({ o: new Object3D(), q: new Quaternion(), axis: new Vector3(), yaw: new Quaternion() }), []);
  const carts = useRef<(Group | null)[]>([]);
  const rings = useRef<(InstancedMesh | null)[]>([]);
  const cone = useRef<Mesh>(null);
  const arrow = useRef<Mesh>(null);

  useFrame(({ clock }) => {
    const state = stateRef.current;
    const t = clock.elapsedTime;
    const { o, q, axis } = help;
    const mesh = parts.mutscheln;
    let n = 0;
    const put = (x: number, y: number, z: number, gold: boolean, scale = 1, tilt = 0, turn = 0): void => {
      if (n >= SLOTS) return;
      o.position.set(x, y, z);
      o.rotation.set(tilt, turn, 0);
      o.scale.setScalar(scale * (gold ? 1.18 : 1));
      o.updateMatrix();
      mesh.setMatrixAt(n, o.matrix);
      mesh.setColorAt(n, gold ? GOLD : BROWN);
      n += 1;
    };
    const rush = state.phase === 'play' && inRush(state.elapsedMs);
    // Auf dem Feld: schräg gestellt, sanft kreisend; Regen fällt kurz vor seiner Zeit vom Himmel.
    let hof = 0;
    state.items.forEach((st, i) => {
      const it = field.items[i];
      if (!it) return;
      const falls = !st.alive && it.fallsAtMs !== undefined && it.fallsAtMs - state.elapsedMs < FALL_MS && it.fallsAtMs > state.elapsedMs;
      if (!st.alive && !falls) return;
      const spot = itemSpot(field, st);
      if (!spot) return;
      const drop = falls ? ((it.fallsAtMs! - state.elapsedMs) / FALL_MS) * 13 : 0;
      const y = Math.max(spot.y, WATER_Y) + 0.62 + Math.sin(t * 2.6 + spot.x) * 0.09 + drop;
      put(spot.x, y, spot.z, it.kind === 'gold' || rush, 1, 0.95, t * 1.6 + spot.z);
      if (parts.hoefe && st.alive && hof < ITEM_TOTAL && spot.y >= WATER_Y) {
        const gold = it.kind === 'gold' || rush;
        o.position.set(spot.x, spot.y + 0.1, spot.z);
        o.rotation.set(0, 0, 0);
        o.scale.setScalar((gold ? 0.85 : 0.62) * (1 + Math.sin(t * 3 + i) * 0.08));
        o.updateMatrix();
        parts.hoefe.setMatrixAt(hof, o.matrix);
        parts.hoefe.setColorAt(hof, gold ? HOF_GOLD : HOF);
        hof += 1;
      }
    });
    if (parts.hoefe) {
      parts.hoefe.count = hof;
      parts.hoefe.instanceMatrix.needsUpdate = true;
      if (parts.hoefe.instanceColor) parts.hoefe.instanceColor.needsUpdate = true;
    }
    const all = figures();
    for (const f of all) {
      const count = typeof f.carry === 'number' ? f.carry : f.carry.length;
      for (let i = 0; i < count; i += 1) {
        const id = typeof f.carry === 'number' ? null : f.carry[i]!;
        const gold = id ? field.items[Number(id.slice(1))]?.kind === 'gold' : false;
        put(f.pos[0] - Math.sin(f.yaw) * 0.42, f.pos[1] + 0.95 + i * 0.2, f.pos[2] - Math.cos(f.yaw) * 0.42, gold, 0.82, Math.sin(t * 5 + i) * 0.05, f.yaw + i * 0.4);
      }
    }
    const now = erlebnis.now();
    for (const f of erlebnis.flyers) {
      const k = Math.max(0, Math.min(1, (now - f.start) / f.ms));
      if (now < f.start) continue;
      const to = f.to();
      put(f.from[0] + (to[0] - f.from[0]) * k, f.from[1] + (to[1] - f.from[1]) * k + Math.sin(k * Math.PI) * 1.1, f.from[2] + (to[2] - f.from[2]) * k, f.gold, 0.9, k * 5, k * 4);
    }
    // Die Körbe werden sichtbar voller.
    for (const team of mode === 'teams' ? ([0, 1] as const) : ([0] as const)) {
      const [bx, bz] = basketAt(field, mode, team, state.elapsedMs);
      const cart = carts.current[team];
      if (cart) {
        const dx = bx - cart.position.x;
        const dz = bz - cart.position.z;
        if (Math.hypot(dx, dz) > 0.004 && Math.hypot(dx, dz) < 1) cart.rotation.y = Math.atan2(dx, dz);
        cart.position.set(bx, 0.04, bz);
      }
      if (parts.feuer) {
        const puls = 1 + Math.sin(t * 2.4 + team * Math.PI) * 0.05;
        o.position.set(bx, 0.06, bz);
        o.rotation.set(0, 0, 0);
        o.scale.set(2.1 * puls, 1, 2.1 * puls);
        o.updateMatrix();
        parts.feuer.setMatrixAt(team, o.matrix);
        parts.feuer.setColorAt(team, mode === 'teams' ? FEUER_TEAM[team] : FEUER);
        parts.feuer.count = mode === 'teams' ? 2 : 1;
        parts.feuer.instanceMatrix.needsUpdate = true;
        if (parts.feuer.instanceColor) parts.feuer.instanceColor.needsUpdate = true;
      }
      const score = mode === 'teams' ? state.scores[team] : state.teamScore;
      const fill = Math.min(PILE_MAX, Math.ceil(score / 4));
      const yaw = cart?.rotation.y ?? 0;
      for (let i = 0; i < fill; i += 1) {
        const layer = Math.floor(i / 7);
        const a = i * 2.4 + layer;
        const r = i % 7 === 0 ? 0 : 0.62 - layer * 0.07;
        const lx = Math.cos(a) * r * 0.75;
        const lz = Math.sin(a) * r * 1.25;
        put(bx + lx * Math.cos(yaw) + lz * Math.sin(yaw), 1 + layer * 0.17, bz - lx * Math.sin(yaw) + lz * Math.cos(yaw), i % 5 === 4, 0.85, Math.sin(i) * 0.25, a);
      }
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

    // Riesen-Teigkugeln: Drehung aus dem zurückgelegten Weg.
    let visible = 0;
    state.balls.forEach((b, i) => {
      const seen = parts.seen[i]!;
      const spin = parts.spin[i]!;
      const dx = b.p[0] - seen.x;
      const dz = b.p[2] - seen.z;
      const way = Math.hypot(dx, dz);
      if (way > 1e-4 && way < 1.5) spin.premultiply(q.setFromAxisAngle(axis.set(dz / way, 0, -dx / way), way / BALL_RADIUS));
      seen.set(b.p[0], b.p[1], b.p[2]);
      if (!ballHere(b, state.elapsedMs)) return;
      o.position.copy(seen);
      o.quaternion.copy(spin);
      o.scale.setScalar(1);
      o.updateMatrix();
      parts.balls.setMatrixAt(visible, o.matrix);
      visible += 1;
    });
    parts.balls.count = visible;
    parts.balls.visible = visible > 0;
    parts.balls.instanceMatrix.needsUpdate = true;

    // Teamringe unter den Figuren: rund für Kirsche, eckig für Blaubeere.
    for (const team of [0, 1] as const) {
      const ring = rings.current[team];
      if (!ring) continue;
      let k = 0;
      for (const f of all) {
        if (f.team !== team) continue;
        const g = groundHeightAt(field, f.pos[0], f.pos[2], f.pos[1] + 0.2);
        o.position.set(f.pos[0], g + 0.07, f.pos[2]);
        o.rotation.set(-Math.PI / 2, 0, team === 1 ? Math.PI / 4 : 0);
        o.scale.setScalar(1);
        o.updateMatrix();
        ring.setMatrixAt(k, o.matrix);
        k += 1;
      }
      ring.count = k;
      ring.visible = mode === 'teams' && k > 0;
      ring.instanceMatrix.needsUpdate = true;
    }
    if (cone.current) {
      const at = state.waiting ? null : rainAt(field, state.elapsedMs);
      cone.current.visible = at !== null;
      if (at) {
        cone.current.position.set(at[0], 6.5, at[1]);
        cone.current.rotation.y = t * 0.4;
      }
    }
    if (arrow.current) {
      const p = selfRef.current.pos;
      arrow.current.position.set(p[0], p[1] + 2.75 + Math.sin(t * 4) * 0.08, p[2]);
      arrow.current.rotation.y = t * 1.5;
      arrow.current.visible = !vr;
    }
  });

  return (
    <group name="sfv-sammelsachen">
      {parts.hoefe && <primitive object={parts.hoefe} />}
      {parts.feuer && <primitive object={parts.feuer} />}
      <primitive object={parts.mutscheln} />
      <primitive object={parts.balls} />
      {(mode === 'teams' ? CART_TEAM : [CART_COOP]).map((cart, i) => (
        <group
          key={`${mode}-${i}`}
          ref={(g) => {
            carts.current[i] = g;
          }}
        >
          <KenneyMerged placements={cart} />
        </group>
      ))}
      {([0, 1] as const).map((team) => (
        <instancedMesh
          key={team}
          ref={(m) => {
            rings.current[team] = m;
          }}
          args={[undefined, undefined, 8]}
          frustumCulled={false}
          visible={false}
        >
          <ringGeometry args={[0.5, 0.72, team === 0 ? 24 : 4]} />
          <meshBasicMaterial color={TEAM_COLORS[team]} />
        </instancedMesh>
      ))}
      <mesh ref={cone} visible={false}>
        <coneGeometry args={[5.4, 13, 20, 1, true]} />
        <meshBasicMaterial color="#ffe08a" transparent opacity={0.22} depthWrite={false} side={2} />
      </mesh>
      {/* Pfeil über der eigenen Figur: bleibt auch hinter Bäumen und Hügeln zu sehen. */}
      <mesh ref={arrow} rotation={[Math.PI, 0, 0]} renderOrder={5}>
        <coneGeometry args={[0.2, 0.36, 4]} />
        <meshBasicMaterial color="#ffd21f" depthTest={false} transparent />
      </mesh>
    </group>
  );
}
