import { describe, expect, it } from 'vitest';
import {
  DEFAULT_VR_LOCOMOTION,
  IDLE_TELEPORT,
  VR_SNAP_PULSE,
  combineInputSources,
  createInputEdgeState,
  decayVrPulse,
  isTeleportAim,
  normalizeVrLocomotion,
  parseVrLocomotion,
  rotateY,
  serializeVrLocomotion,
  SnapTurner,
  stepTeleport,
  teleportArc,
  vrComfortLevel,
  vrRigOffset,
  yawOfDirection,
  type Vec3,
} from '../src/light';

/** Wendet die Umkehrung des Bezugsraum-Versatzes an: lokal -> Welt. */
function toWorld(offset: ReturnType<typeof vrRigOffset>, local: Vec3, yaw: number): Vec3 {
  const [x, z] = rotateY(local[0] - offset.position[0], local[2] - offset.position[2], yaw);
  return [x, local[1] - offset.position[1], z];
}

describe('Gehen in VR (#1974): Einstellungen', () => {
  it('Standard: Gleiten, Schrittdrehen, Abdunklung, Ich-Ansicht', () => {
    expect(DEFAULT_VR_LOCOMOTION).toEqual({ move: 'smooth', turn: 'snap', vignette: true, view: 'ego', arms: true });
    expect(parseVrLocomotion(null)).toEqual(DEFAULT_VR_LOCOMOTION);
    expect(parseVrLocomotion('kaputt{')).toEqual(DEFAULT_VR_LOCOMOTION);
  });

  it('liest und schreibt Wahlen, Unbekanntes fällt auf den Standard', () => {
    const s = { move: 'teleport', turn: 'smooth', vignette: false, view: 'diorama', arms: false } as const;
    expect(parseVrLocomotion(serializeVrLocomotion(s))).toEqual(s);
    expect(normalizeVrLocomotion({ move: 'fliegen', turn: 5, vignette: 'ja', view: null })).toEqual(DEFAULT_VR_LOCOMOTION);
    expect(normalizeVrLocomotion(42)).toEqual(DEFAULT_VR_LOCOMOTION);
  });
});

describe('Gehen in VR: Lage des Spielbereichs', () => {
  it('setzt den Kopf über die Füße der Figur, egal wie gedreht', () => {
    for (const yaw of [0, 0.5, Math.PI / 2, -2.4, Math.PI]) {
      const feet: Vec3 = [12.5, 7, -3.5];
      const off = vrRigOffset(feet, [0.3, -0.2], yaw);
      const head = toWorld(off, [0.3, 0, -0.2], yaw);
      expect(head[0]).toBeCloseTo(12.5, 6);
      expect(head[1]).toBeCloseTo(7, 6);
      expect(head[2]).toBeCloseTo(-3.5, 6);
    }
  });

  it('Drehung um den Kopf: ein Punkt 1 m vor dem Kopf wandert mit dem Blick', () => {
    const feet: Vec3 = [0, 0, 0];
    const off = vrRigOffset(feet, [0, 0], Math.PI / 2);
    // Lokal 1 m vor dem Kopf (-z) liegt nach 90° Linksdrehung bei -x.
    const p = toWorld(off, [0, 0, -1], Math.PI / 2);
    expect(p[0]).toBeCloseTo(-1, 6);
    expect(p[2]).toBeCloseTo(0, 6);
    expect(off.orientation[1]).toBeCloseTo(-Math.sin(Math.PI / 4), 6);
  });

  it('Blickrichtung zu Gierwinkel entspricht lookYaw (nach vorn -z = 0)', () => {
    expect(yawOfDirection([0, 0, -1])).toBeCloseTo(0, 9);
    expect(yawOfDirection([-1, 0, 0])).toBeCloseTo(Math.PI / 2, 9);
    expect(yawOfDirection([1, 0, 0])).toBeCloseTo(-Math.PI / 2, 9);
  });

  it('unendliche Werte stürzen nicht ab', () => {
    const off = vrRigOffset([0, 0, 0], [Number.NaN, 1], Number.NaN);
    expect(off.position.every(Number.isFinite)).toBe(true);
  });
});

describe('Gehen in VR: Teleport', () => {
  // Ebene aus festen Blöcken bei y <= 0 (Oberkante bei 1 = Stehhöhe 1).
  const ground = (_x: number, y: number) => y <= 0;

  it('Blick geradeaus: Bogen landet vor den Füßen und gibt ein Ziel', () => {
    const aim = teleportArc([0.5, 2.6, 0.5], [0, 0, -1], ground);
    expect(aim.target).not.toBeNull();
    expect(aim.target![1]).toBe(1);
    expect(aim.target![2]).toBeLessThan(-1);
    expect(aim.points.length).toBeGreaterThan(3);
    expect(aim.points[aim.points.length - 1]).toEqual(aim.target);
  });

  it('steiler Blick nach unten wird begrenzt, das Ziel bleibt in Reichweite', () => {
    const aim = teleportArc([0.5, 2.6, 0.5], [0, -1, -0.01], ground);
    expect(aim.target).not.toBeNull();
    expect(Math.hypot(aim.target![0] - 0.5, aim.target![2] - 0.5)).toBeLessThan(14);
  });

  it('kein Ziel bei zu geringer Kopffreiheit oder ohne Boden oder senkrechtem Blick', () => {
    const lowCeiling = (x: number, y: number, z: number) => ground(x, y) || y === 2 || (z < -1 && y >= 2);
    expect(teleportArc([0.5, 1.9, 0.5], [0, 0, -1], lowCeiling).target).toBeNull();
    expect(teleportArc([0.5, 2.6, 0.5], [0, 0, -1], () => false).target).toBeNull();
    expect(teleportArc([0.5, 2.6, 0.5], [0, -1, 0], ground).target).toBeNull();
  });

  it('zu weit entfernt gilt nicht', () => {
    const aim = teleportArc([0.5, 2.6, 0.5], [0, 0.35, -1], ground, { maxDistance: 2 });
    expect(aim.target).toBeNull();
  });

  it('Auslösen erst beim Loslassen, mit dem letzten gültigen Ziel', () => {
    let st = { ...IDLE_TELEPORT };
    const zielA: Vec3 = [3.5, 1, 2.5];
    let r = stepTeleport(st, true, zielA);
    expect(r.commit).toBeNull();
    st = r.state;
    r = stepTeleport(st, true, null); // Zielstrahl ins Leere: kein Ziel mehr
    expect(r.commit).toBeNull();
    st = r.state;
    r = stepTeleport(st, false, null);
    expect(r.commit).toBeNull(); // ungültig losgelassen: nichts passiert
    st = r.state;
    st = stepTeleport(st, true, zielA).state;
    r = stepTeleport(st, false, null);
    expect(r.commit).toEqual(zielA);
    expect(r.state).toEqual(IDLE_TELEPORT);
    // Danach kein zweiter Sprung.
    expect(stepTeleport(r.state, false, null).commit).toBeNull();
  });

  it('Zielschwelle wie in der Eingabe', () => {
    expect(isTeleportAim(-0.9)).toBe(true);
    expect(isTeleportAim(-0.3)).toBe(false);
    expect(isTeleportAim(Number.NaN)).toBe(false);
  });

  it('Eingabe: Teleport-Modus gleitet nicht, Gleit-Modus schon', () => {
    const edge = createInputEdgeState();
    const tp = combineInputSources({ xr: { move: [0, -0.9], turnX: 0, xrMoveMode: 'teleport' } }, edge, 1 / 60);
    expect(tp.teleportAiming).toBe(true);
    expect(tp.input.move).toEqual([0, 0]);
    const sm = combineInputSources({ xr: { move: [0, -0.9], turnX: 0, xrMoveMode: 'smooth' } }, edge, 1 / 60);
    expect(sm.teleportAiming).toBe(false);
    expect(sm.input.move[1]).toBeCloseTo(0.9, 6);
    expect(sm.comfortVignette).toBeGreaterThan(0.5);
  });
});

describe('Gehen in VR: Komfort-Abdunklung', () => {
  const base = { settings: { vignette: true }, inputLevel: 0, snapYaw: 0, teleported: false, reducedMotion: false };

  it('Ruhe: keine Abdunklung', () => {
    expect(vrComfortLevel(base, 0)).toEqual({ level: 0, pulse: 0 });
  });

  it('Gleiten dunkelt je nach Ausschlag ab', () => {
    const half = vrComfortLevel({ ...base, inputLevel: 0.5 }, 0).level;
    const full = vrComfortLevel({ ...base, inputLevel: 1 }, 0).level;
    expect(half).toBeGreaterThan(0);
    expect(full).toBeGreaterThan(half);
    expect(full).toBeLessThan(1);
  });

  it('Schrittdrehen und Teleport geben einen Stoß, der abklingt', () => {
    const snap = vrComfortLevel({ ...base, snapYaw: Math.PI / 6 }, 0);
    expect(snap.level).toBeCloseTo(VR_SNAP_PULSE, 6);
    const tp = vrComfortLevel({ ...base, teleported: true }, 0);
    expect(tp.pulse).toBeCloseTo(VR_SNAP_PULSE, 6);
    let pulse = snap.pulse;
    for (let i = 0; i < 60; i += 1) pulse = decayVrPulse(pulse, 1 / 60);
    expect(pulse).toBe(0);
    expect(vrComfortLevel(base, pulse).level).toBe(0);
  });

  it('aus oder reduzierte Bewegung: nie abdunkeln', () => {
    expect(vrComfortLevel({ ...base, settings: { vignette: false }, inputLevel: 1, snapYaw: 1 }, 1)).toEqual({ level: 0, pulse: 0 });
    expect(vrComfortLevel({ ...base, reducedMotion: true, inputLevel: 1, teleported: true }, 1)).toEqual({ level: 0, pulse: 0 });
  });

  it('Schritt-Drehung der Eingabe löst den Stoß aus', () => {
    const turner = new SnapTurner();
    const r = combineInputSources({ xr: { move: [0, 0], turnX: 0.9, xrTurnMode: 'snap', snapTurner: turner } }, createInputEdgeState(), 1 / 60);
    const snapYaw = r.input.lookDelta[0];
    expect(Math.abs(snapYaw)).toBeGreaterThan(0.4);
    expect(vrComfortLevel({ ...base, snapYaw }, 0).level).toBeCloseTo(VR_SNAP_PULSE, 6);
  });
});
