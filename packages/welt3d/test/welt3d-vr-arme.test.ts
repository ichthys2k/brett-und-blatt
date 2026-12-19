import { describe, expect, it } from 'vitest';
import { VR_ARM_DIMS, armFromGrip, rotateByQuat, segmentPose, shoulderOf, solveArm, vrArmDims, vrArmLook, type Vec3 } from '../src/light';

const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const IDENT = [0, 0, 0, 1] as const;

describe('VR-Arme: Schulter und Zwei-Knochen-Rechnung', () => {
  it('Schultern liegen unter dem Kopf, links und rechts getrennt, Blick nach -z', () => {
    const head: Vec3 = [1, 1.7, 2];
    const r = shoulderOf(head, 0, 'right');
    const l = shoulderOf(head, 0, 'left');
    expect(r[0]).toBeGreaterThan(head[0]);
    expect(l[0]).toBeLessThan(head[0]);
    expect(r[1]).toBeLessThan(head[1]);
    expect(dist(r, l)).toBeCloseTo(0.38, 6);
    // Um 90° gedreht (Blick nach -x): rechts ist vom Blick aus -z.
    const r90 = shoulderOf(head, Math.PI / 2, 'right');
    expect(r90[2]).toBeLessThan(head[2] - 0.1);
  });

  it('Ellbogen hält beide Armlängen genau ein', () => {
    const shoulder: Vec3 = [0, 1.5, 0];
    for (const wrist of [[0.1, 1.2, -0.35], [0.3, 1.45, -0.4], [0, 1.0, -0.1], [-0.2, 1.3, -0.3]] as Vec3[]) {
      const s = solveArm(shoulder, wrist, 0.27, 0.25, [0, -1, 0.3]);
      expect(dist(shoulder, s.elbow)).toBeCloseTo(s.upper, 5);
      expect(dist(s.elbow, wrist)).toBeCloseTo(s.lower, 5);
    }
  });

  it('Ellbogen weicht in Richtung des Hinweises aus', () => {
    const s = solveArm([0, 1.5, 0], [0, 1.5, -0.4], 0.27, 0.25, [0, -1, 0]);
    expect(s.elbow[1]).toBeLessThan(1.5);
    const up = solveArm([0, 1.5, 0], [0, 1.5, -0.4], 0.27, 0.25, [0, 1, 0]);
    expect(up.elbow[1]).toBeGreaterThan(1.5);
  });

  it('streckt sich, statt zu reißen, wenn die Hand zu weit weg ist', () => {
    const wrist: Vec3 = [0, 1.5, -2];
    const s = solveArm([0, 1.5, 0], wrist, 0.27, 0.25, [0, -1, 0]);
    expect(s.upper + s.lower).toBeGreaterThanOrEqual(2 * 0.999);
    expect(dist([0, 1.5, 0], s.elbow) + dist(s.elbow, wrist)).toBeCloseTo(s.upper + s.lower, 4);
    for (const v of s.elbow) expect(Number.isFinite(v)).toBe(true);
  });

  it('Hand genau an der Schulter oder senkrecht darunter bleibt endlich', () => {
    for (const wrist of [[0, 1.5, 0], [0, 1.0, 0], [0, 2.0, 0]] as Vec3[]) {
      const s = solveArm([0, 1.5, 0], wrist, 0.27, 0.25, [0, -1, 0]);
      for (const v of s.elbow) expect(Number.isFinite(v)).toBe(true);
    }
  });
});

describe('VR-Arme: Arm aus der Controller-Lage', () => {
  it('Handgelenk liegt hinter dem Griff, entgegen der Zeigerichtung', () => {
    const arm = armFromGrip([0, 1.7, 0], 0, 'right', { pos: [0.25, 1.2, -0.35], quat: IDENT });
    expect(arm.handDir).toEqual([0, 0, -1]);
    expect(arm.wrist[2]).toBeCloseTo(-0.35 + VR_ARM_DIMS.wristBack, 6);
    expect(arm.hand).toEqual([0.25, 1.2, -0.35]);
    expect(dist(arm.shoulder, arm.elbow)).toBeCloseTo(arm.upper, 5);
    expect(dist(arm.elbow, arm.wrist)).toBeCloseTo(arm.lower, 5);
  });

  it('Ellbogen hängt unterhalb der Verbindung Schulter–Handgelenk', () => {
    const arm = armFromGrip([0, 1.7, 0], 0, 'left', { pos: [-0.2, 1.3, -0.3], quat: IDENT });
    const mid = (arm.shoulder[1] + arm.wrist[1]) / 2;
    expect(arm.elbow[1]).toBeLessThan(mid);
    // Linker Arm: Ellbogen eher links als die Mitte.
    expect(arm.elbow[0]).toBeLessThan((arm.shoulder[0] + arm.wrist[0]) / 2);
  });

  it('Statur skaliert die Maße', () => {
    expect(vrArmDims('kind')).toEqual(VR_ARM_DIMS);
    expect(vrArmDims('klein').upper).toBeLessThan(VR_ARM_DIMS.upper);
    expect(vrArmDims('gross').upper).toBeGreaterThan(VR_ARM_DIMS.upper);
    expect(vrArmDims(undefined)).toEqual(VR_ARM_DIMS);
  });
});

describe('VR-Arme: Hilfen und Farben', () => {
  it('rotateByQuat dreht -z um 90° um y nach -x', () => {
    const h = Math.SQRT1_2;
    const v = rotateByQuat([0, 0, -1], [0, h, 0, h]);
    expect(v[0]).toBeCloseTo(-1, 6);
    expect(v[2]).toBeCloseTo(0, 6);
  });

  it('segmentPose: Mitte, Richtung, Länge', () => {
    const s = segmentPose([0, 0, 0], [0, 0, -2]);
    expect(s.center).toEqual([0, 0, -1]);
    expect(s.length).toBe(2);
    expect(s.dir).toEqual([0, 0, -1]);
    expect(segmentPose([1, 1, 1], [1, 1, 1]).length).toBe(0);
  });

  it('kurze Ärmel zeigen Haut am Unterarm, lange den Stoff', () => {
    expect(vrArmLook('#f6c9a2', 'tshirt', '#3b82d8')).toEqual({ skin: '#f6c9a2', upper: '#3b82d8', lower: '#f6c9a2' });
    expect(vrArmLook('#f6c9a2', 'pulli', '#3b82d8').lower).toBe('#3b82d8');
  });
});
