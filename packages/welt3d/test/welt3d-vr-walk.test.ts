import { describe, expect, it } from 'vitest';
import { DEFAULT_VR_LOCOMOTION, VrWalk, teleportAimFrom, teleportArc, vrLocomotionToggles, vrMoveWorld, type Vec3, type VrWalkBeginInput } from '../src/light';

const floor = (x: number, y: number, z: number) => y <= 0 && Math.abs(x) < 30 && Math.abs(z) < 30;

describe('Zielbogen von der Hand (#2063)', () => {
  const head = { pos: [0.1, 1.6, -0.2] as Vec3, dir: [0, 0, -1] as Vec3 };

  it('ohne Hand gilt der Kopf, wie bisher', () => {
    const a = teleportAimFrom([5, 1, 5], head, null, 0);
    expect(a.source).toBe('head');
    expect(a.origin).toEqual([5, 2.6, 5]);
    expect(a.dir).toEqual([0, 0, -1]);
  });

  it('Hand: Ursprung am Controller, Richtung vom Controller', () => {
    const hand = { pos: [0.4, 1.1, -0.5] as Vec3, dir: [0, -0.2, -1] as Vec3 };
    const a = teleportAimFrom([5, 1, 5], head, hand, 0);
    expect(a.source).toBe('hand');
    expect(a.origin[0]).toBeCloseTo(5 + 0.3);
    expect(a.origin[1]).toBeCloseTo(1 + 1.1);
    expect(a.origin[2]).toBeCloseTo(5 - 0.3);
    expect(a.dir).toEqual([0, -0.2, -1]);
  });

  it('der gedrehte Bezugsraum dreht Versatz und Richtung mit', () => {
    const hand = { pos: [0.1, 1.2, -1.2] as Vec3, dir: [0, 0, -1] as Vec3 };
    const a = teleportAimFrom([0, 0, 0], head, hand, Math.PI / 2);
    // Eine Vierteldrehung: vorn (-z) wird zu -x? rotateY(0, -1, pi/2) = (-1, 0)
    expect(a.dir[0]).toBeCloseTo(-1);
    expect(a.dir[2]).toBeCloseTo(0);
    expect(a.origin[1]).toBeCloseTo(1.2);
  });

  it('kaputte oder senkrechte Hand fällt auf den Kopf zurück', () => {
    expect(teleportAimFrom([0, 0, 0], head, { pos: [NaN, 1, 0], dir: [0, 0, -1] }, 0).source).toBe('head');
    expect(teleportAimFrom([0, 0, 0], head, { pos: [0, 1, 0], dir: [0, 1, 0] }, 0).source).toBe('head');
    expect(teleportAimFrom([0, 0, 0], head, undefined, 0).source).toBe('head');
  });

  it('der Bogen von der tieferen Hand trifft den Boden früher als der vom Kopf', () => {
    const hand = { pos: [0, 1.0, -0.4] as Vec3, dir: [0, 0, -1] as Vec3 };
    const fromHand = teleportAimFrom([0.5, 0, 0.5], head, hand, 0);
    const fromHead = teleportAimFrom([0.5, 0, 0.5], head, null, 0);
    const h = teleportArc(fromHand.origin, fromHand.dir, floor);
    const k = teleportArc(fromHead.origin, fromHead.dir, floor);
    expect(h.target).not.toBeNull();
    expect(k.target).not.toBeNull();
    expect(Math.abs(h.target![2] - 0.5)).toBeLessThan(Math.abs(k.target![2] - 0.5));
  });
});

describe('VrWalk (#2063)', () => {
  const base = (over: Partial<VrWalkBeginInput> = {}): VrWalkBeginInput => ({
    active: true,
    session: true,
    settings: { move: 'smooth', turn: 'snap', vignette: true },
    dt: 0.016,
    sample: { lookYaw: 0, lookDeltaX: 0, comfortVignette: 0, teleportAiming: false },
    feet: [0, 0.5, 0],
    canTeleport: true,
    solidAt: floor,
    reducedMotion: false,
    ...over,
  });

  it('ohne Sitzung oder ohne Ich-Ansicht passiert nichts', () => {
    const w = new VrWalk();
    expect(w.begin(base({ session: false }))).toMatchObject({ inEgo: false, comfort: null, teleportTo: null });
    expect(w.begin(base({ active: false }))).toMatchObject({ inEgo: false, comfort: null });
  });

  it('Kopfdrehung kommt zur Blickrichtung dazu, sobald der Kopf bekannt ist', () => {
    const w = new VrWalk();
    expect(w.begin(base()).viewYaw).toBe(0);
    w.end({ active: true, session: true, feet: [0, 0.5, 0], rigYaw: 0, head: { pos: [0, 1.6, 0], dir: [-1, 0, 0] } }, () => true);
    // Blick nach -x: Gierwinkel pi/2.
    expect(w.begin(base()).viewYaw).toBeCloseTo(Math.PI / 2);
  });

  it('Teleport: Zielen merkt das Ziel, Loslassen springt, Hand ist der Ursprung', () => {
    const w = new VrWalk();
    w.end({ active: true, session: true, feet: [0, 1, 0], rigYaw: 0, head: { pos: [0, 1.6, 0], dir: [0, 0, -1] } }, () => true);
    const aiming = base({
      settings: { move: 'teleport', turn: 'snap', vignette: true },
      sample: { lookYaw: 0, lookDeltaX: 0, comfortVignette: 0, teleportAiming: true },
      feet: [0, 1, 0],
      aimHand: { pos: [0.3, 1.2, -0.3], dir: [0, 0, -1] },
    });
    const r1 = w.begin(aiming);
    expect(r1.teleportTo).toBeNull();
    expect(r1.aim?.target).not.toBeNull();
    const target = r1.aim!.target!;
    const r2 = w.begin({ ...aiming, sample: { ...aiming.sample, teleportAiming: false } });
    expect(r2.teleportTo).toEqual(target);
    expect(r2.comfort).toBeGreaterThan(0.5);
  });

  it('kein Teleport, wenn die Bühne ihn verbietet (z. B. Zeitläufe)', () => {
    const w = new VrWalk();
    w.end({ active: true, session: true, feet: [0, 1, 0], rigYaw: 0, head: { pos: [0, 1.6, 0], dir: [0, 0, -1] } }, () => true);
    const s = base({ settings: { move: 'teleport', turn: 'snap', vignette: true }, canTeleport: false, sample: { lookYaw: 0, lookDeltaX: 0, comfortVignette: 0, teleportAiming: true } });
    expect(w.begin(s).aim).toBeNull();
    expect(w.begin({ ...s, sample: { ...s.sample, teleportAiming: false } }).teleportTo).toBeNull();
  });

  it('end setzt den Bezugsraum nur in der Ich-Ansicht und merkt sich den Winkel', () => {
    const w = new VrWalk();
    let applied = 0;
    w.end({ active: false, session: true, feet: [1, 0, 1], rigYaw: 0, head: { pos: [0, 1.6, 0], dir: [0, 0, -1] } }, () => (applied += 1, true));
    expect(applied).toBe(0);
    expect(w.lastHead).toBeNull();
    w.end({ active: true, session: true, feet: [1, 0, 1], rigYaw: 0.4, head: { pos: [0, 1.6, 0], dir: [0, 0, -1] } }, () => (applied += 1, true));
    expect(applied).toBe(1);
    expect(w.headDirWorld()).not.toBeNull();
  });

  it('Schritt-Drehung löst einen Stoß der Abdunklung aus', () => {
    const w = new VrWalk();
    w.begin(base());
    const r = w.begin(base({ sample: { lookYaw: 0.5, lookDeltaX: 0.5, comfortVignette: 0, teleportAiming: false } }));
    expect(r.comfort).toBeGreaterThan(0.5);
    expect(w.begin(base({ settings: { move: 'smooth', turn: 'snap', vignette: false }, sample: { lookYaw: 1, lookDeltaX: 0.5, comfortVignette: 1, teleportAiming: false } })).comfort).toBe(0);
  });
});

describe('Bewegung in Blickrichtung (#2063)', () => {
  it('vorwärts folgt dem Blick, Stick-Länge wird auf 1 gekappt', () => {
    expect(vrMoveWorld([0, 1], 0)).toEqual({ x: 0, z: -1 });
    const left = vrMoveWorld([0, 1], Math.PI / 2);
    expect(left.x).toBeCloseTo(-1);
    expect(left.z).toBeCloseTo(0);
    const diag = vrMoveWorld([1, 1], 0);
    expect(Math.hypot(diag.x, diag.z)).toBeCloseTo(1);
    expect(vrMoveWorld([NaN, 0], 1)).toEqual({ x: 0, z: 0 });
  });
});

describe('Schalter für die Weltmenüs (#2063)', () => {
  it('Ich-Ansicht aus: nur der Schalter selbst; an: Arme, Teleport, Drehen, Abdunklung', () => {
    const set = () => {};
    expect(vrLocomotionToggles({ ...DEFAULT_VR_LOCOMOTION, view: 'diorama' }, set).map((i) => i.id)).toEqual(['vr-ego']);
    expect(vrLocomotionToggles(DEFAULT_VR_LOCOMOTION, set).map((i) => i.id)).toEqual(['vr-ego', 'vr-arme', 'vr-teleport', 'vr-weich', 'vr-abdunkeln']);
  });

  it('ohne Teleport (Läufe mit Zeitnahme) entfällt der Schalter; Schalter schreiben in die Einstellung', () => {
    const patches: object[] = [];
    const items = vrLocomotionToggles(DEFAULT_VR_LOCOMOTION, (p) => patches.push(p), { noTeleport: true });
    expect(items.some((i) => i.id === 'vr-teleport')).toBe(false);
    items.find((i) => i.id === 'vr-weich')!.onToggle(true);
    items.find((i) => i.id === 'vr-ego')!.onToggle(false);
    expect(patches).toEqual([{ turn: 'smooth' }, { view: 'diorama' }]);
  });

  it('ohne eigenen Schalter für die Ansicht (nur Ich-Ansicht) erscheinen die übrigen immer', () => {
    expect(vrLocomotionToggles({ ...DEFAULT_VR_LOCOMOTION, view: 'diorama' }, () => {}, { noView: true, noTeleport: true }).map((i) => i.id)).toEqual(['vr-arme', 'vr-weich', 'vr-abdunkeln']);
  });
});
