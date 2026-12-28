import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SNAP_TURN_ANGLE,
  DEFAULT_STICK_DEADZONE,
  MAX_LOOK_PITCH,
  MIN_LOOK_PITCH,
  SnapTurner,
  applyDeadzone,
  clampStickVector,
  combineInputSources,
  createInputEdgeState,
} from '../src/light';
import { MAX_TOUCH_ACTIONS } from '../src/input/TouchSticks';
import { EMPTY_GAMEPAD_READING, readGamepadSnapshot, type GamepadLike } from '../src/input/GamepadSource';
import { WorldInputManager, type PointerElementLike } from '../src/input/WorldInputManager';
import { stickValue } from '../../../apps/xr/src/virtual-input';

const nodeFs = (
  globalThis as unknown as {
    process: {
      getBuiltinModule(name: 'node:fs'): {
        readFileSync(path: URL, encoding: 'utf8'): string;
      };
    };
  }
).process.getBuiltinModule('node:fs');

class FakeEmitter {
  private listeners = new Map<string, Set<(ev: unknown) => void>>();

  addEventListener(type: string, fn: (ev: unknown) => void): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(fn);
    this.listeners.set(type, set);
  }

  removeEventListener(type: string, fn: (ev: unknown) => void): void {
    this.listeners.get(type)?.delete(fn);
  }

  emit(type: string, ev: unknown): void {
    for (const fn of this.listeners.get(type) ?? []) {
      fn(ev);
    }
  }
}

describe('welt3d W1: Eingabe-Mathematik', () => {
  it('applyDeadzone filtert Totzone, skaliert linear und fängt NaN/Infinity ab', () => {
    expect(applyDeadzone(Number.NaN)).toBe(0);
    expect(applyDeadzone(Number.POSITIVE_INFINITY)).toBe(0);
    expect(applyDeadzone(0.1, DEFAULT_STICK_DEADZONE)).toBe(0);
    expect(applyDeadzone(-0.14, DEFAULT_STICK_DEADZONE)).toBe(0);
    expect(applyDeadzone(1, DEFAULT_STICK_DEADZONE)).toBe(1);
    expect(applyDeadzone(-1, DEFAULT_STICK_DEADZONE)).toBe(-1);
    expect(applyDeadzone(0.575, 0.15)).toBeCloseTo(0.5, 5);
    expect(applyDeadzone(0.5, 1)).toBe(0);
  });

  it('clampStickVector stimmt bei deadzone=0 exakt mit XR stickValue überein und kappt den Radius', () => {
    expect(clampStickVector(10, 0, 0)).toEqual({ x: 0, y: 0 });
    expect(clampStickVector(22, -22, 44, 0)).toEqual(stickValue(22, -22, 44));
    const clamped = clampStickVector(80, 60, 50, 0);
    expect(Math.hypot(clamped.x, clamped.y)).toBeCloseTo(1, 6);
    expect(clampStickVector(3, 4, 50, 0.2)).toEqual({ x: 0, y: 0 });
  });

  it('SnapTurner schaltet in 30°-Schritten und sperrt bis zur Rückkehr', () => {
    const turner = new SnapTurner();
    expect(turner.feed(0.7)).toBeCloseTo(-DEFAULT_SNAP_TURN_ANGLE, 6);
    expect(turner.feed(0.9)).toBe(0);
    expect(turner.feed(0.2)).toBe(0);
    expect(turner.feed(-0.8)).toBeCloseTo(DEFAULT_SNAP_TURN_ANGLE, 6);
    turner.reset();
    expect(turner.feed(0.8)).toBeCloseTo(-DEFAULT_SNAP_TURN_ANGLE, 6);
  });

  it('combineInputSources vereint Quellen, hält lookPitch in Grenzen und steuert VR-Komfort', () => {
    const s1 = combineInputSources(
      {
        keyboard: { moveX: 1, moveZ: 1, jumpHeld: true },
        pointer: { lookDeltaYaw: -0.25, lookDeltaPitch: 5 },
      },
      createInputEdgeState(),
      1 / 60,
    );
    expect(Math.hypot(s1.input.move[0], s1.input.move[1])).toBeCloseTo(1, 6);
    expect(s1.input.jumpPressed).toBe(true);
    expect(s1.lookPitch).toBe(MAX_LOOK_PITCH);

    // Gehaltene Sprungtaste löst im nächsten Tick keine neue Flanke aus.
    const s2 = combineInputSources(
      {
        keyboard: { jumpHeld: true },
        pointer: { lookDeltaPitch: -10 },
      },
      s1.edge,
      1 / 60,
    );
    expect(s2.input.jumpPressed).toBe(false);
    expect(s2.input.jumpHeld).toBe(true);
    expect(s2.lookPitch).toBe(MIN_LOOK_PITCH);

    // VR Teleport + SnapTurn = kein Komfort-Schatten, aber Teleport-Zielen ab -0.55.
    const xrTp = combineInputSources(
      {
        xr: { move: [0, -0.8], turnX: 0.7, xrMoveMode: 'teleport', xrTurnMode: 'snap', snapTurner: new SnapTurner() },
      },
      createInputEdgeState(),
      1 / 72,
    );
    expect(xrTp.teleportAiming).toBe(true);
    expect(xrTp.comfortVignette).toBe(0);
    expect(xrTp.input.move).toEqual([0, 0]);
    expect(xrTp.input.lookDelta[0]).toBeCloseTo(-DEFAULT_SNAP_TURN_ANGLE, 5);

    // Stufenloses VR-Gehen mit reducedMotion: Vignette bleibt auf 0.
    const xrReduced = combineInputSources(
      { xr: { move: [0.5, -0.5], turnX: 0.4, xrMoveMode: 'smooth', xrTurnMode: 'smooth' } },
      createInputEdgeState(),
      1 / 72,
      { reducedMotion: true },
    );
    expect(xrReduced.comfortVignette).toBe(0);
  });
});

describe('welt3d W1: GamepadSource & WorldInputManager', () => {
  it('readGamepadSnapshot liest Sticks, D-Pad und A/B/X/Y/LB/RB korrekt aus', () => {
    expect(readGamepadSnapshot(null)).toEqual(EMPTY_GAMEPAD_READING);
    const pad: GamepadLike = {
      connected: true,
      axes: [0.575, 0, -0.575, -1],
      buttons: Array.from({ length: 16 }, (_, i) => ({
        pressed: i === 0 || i === 2 || i === 5,
        value: i === 0 || i === 2 || i === 5 ? 1 : 0,
      })),
    };
    const r = readGamepadSnapshot(pad, 0.15);
    expect(r.connected).toBe(true);
    expect(r.moveX).toBeCloseTo(0.5, 4);
    expect(r.moveZ).toBe(0);
    expect(r.lookX).toBeCloseTo(-0.5, 4);
    expect(r.lookY).toBeCloseTo(1, 5);
    expect(r.jumpHeld).toBe(true);
    expect(r.primaryHeld).toBe(true);
    expect(r.nextToolHeld).toBe(true);
    expect(r.secondaryHeld).toBe(false);

    const dpadPad: GamepadLike = {
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === 12 || i === 15 })),
    };
    const dr = readGamepadSnapshot(dpadPad, 0.15);
    expect(Math.hypot(dr.moveX, dr.moveZ)).toBeCloseTo(1, 6);
    expect(dr.moveX).toBeGreaterThan(0.7);
    expect(dr.moveZ).toBeGreaterThan(0.7);
  });

  it('WorldInputManager verarbeitet Tastatur, Maus, Touch, Gamepad, WebXR und Eingabefelder', () => {
    const win = new FakeEmitter();
    const elEmitter = new FakeEmitter();
    const el: PointerElementLike = {
      addEventListener: elEmitter.addEventListener.bind(elEmitter),
      removeEventListener: elEmitter.removeEventListener.bind(elEmitter),
      ownerDocument: { pointerLockElement: null, defaultView: win },
    };

    const toolSteps: number[] = [];
    let rbDown = false;
    const manager = new WorldInputManager({
      gamepadProvider: () => ({ ...EMPTY_GAMEPAD_READING, connected: true, nextToolHeld: rbDown }),
      onToolStep: (d) => toolSteps.push(d),
    });
    manager.attach(el, win);

    // Eingabe im Textfeld wird ignoriert.
    win.emit('keydown', { code: 'KeyW', target: { tagName: 'INPUT' } });
    expect(manager.sample(1 / 60).input.move).toEqual([0, 0]);

    // Normale Tastatur + kurzer Rechtsklick + Touch-Sprung.
    win.emit('keydown', { code: 'KeyW', target: null, repeat: false });
    win.emit('keydown', { code: 'Space', target: null, repeat: false });
    win.emit('keyup', { code: 'Space' });
    manager.setTouchButton('primary', true);
    manager.setTouchButton('primary', false);
    elEmitter.emit('pointerdown', { button: 2, pointerId: 1, clientX: 100, clientY: 100, movementX: 0, movementY: 0 });
    elEmitter.emit('pointermove', { button: 2, pointerId: 1, clientX: 110, clientY: 100, movementX: 25, movementY: 0 });
    elEmitter.emit('pointerup', { button: 2, pointerId: 1, clientX: 110, clientY: 100, movementX: 0, movementY: 0 });
    rbDown = true;

    const frame1 = manager.sample(1 / 60, {
      inputSources: [{ handedness: 'left', gamepad: { axes: [0, 0, 0, -0.8], buttons: [] } }],
    });
    expect(frame1.input.move[1]).toBeGreaterThan(0.9);
    expect(frame1.input.jumpPressed).toBe(true);
    expect(frame1.input.primaryPressed).toBe(true);
    expect(frame1.input.lookDelta[0]).toBeCloseTo(-0.1, 5);
    expect(frame1.teleportAiming).toBe(true);
    expect(toolSteps).toEqual([1]);

    // Blur löscht gehaltene Tasten.
    win.emit('blur', {});
    const frame2 = manager.sample(1 / 60);
    expect(frame2.input.move).toEqual([0, 0]);
    expect(frame2.input.jumpPressed).toBe(false);
    manager.detach();
  });

  it('Touch-Steuerung hält max. 3 große Aktionsknöpfe (>= 52 px) und w3d-Präfix ein', () => {
    expect(MAX_TOUCH_ACTIONS).toBe(3);
    const tsx = nodeFs.readFileSync(new URL('../src/input/TouchSticks.tsx', import.meta.url), 'utf8');
    expect(tsx).toContain('.slice(0, MAX_TOUCH_ACTIONS)');
    const css = nodeFs.readFileSync(new URL('../src/input/touch-controls.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.w3d-touch-btn\b[\s\S]*min-width:\s*5[6-9]px/);
    expect(css).toMatch(/\.w3d-touch-btn\b[\s\S]*min-height:\s*5[6-9]px/);
    expect(css).toMatch(/\.w3d-touch-btn\b[\s\S]*touch-action:\s*none/);
    for (const [, cls] of css.matchAll(/\.([a-zA-Z][\w-]*)/g)) {
      expect(cls).toMatch(/^w3d-/);
    }
    const resetSpy = vi.fn();
    const m = new WorldInputManager({ onResetView: resetSpy });
    m.reset();
    expect(resetSpy).not.toHaveBeenCalled();
  });

  it('dreht mit Komma und Punkt, Q und E bleiben frei', () => {
    const win = new FakeEmitter();
    const manager = new WorldInputManager({});
    manager.attach(new FakeEmitter() as unknown as PointerElementLike, win);
    for (const code of ['KeyQ', 'KeyE']) {
      win.emit('keydown', { code, target: null, repeat: false });
      expect(manager.sample(0.5).input.lookYaw).toBe(0);
      win.emit('keyup', { code, target: null });
    }
    win.emit('keydown', { code: 'Comma', target: null, repeat: false });
    const left = manager.sample(0.5).input.lookYaw;
    expect(left).not.toBe(0);
    win.emit('keyup', { code: 'Comma', target: null });
    win.emit('keydown', { code: 'Period', target: null, repeat: false });
    expect(Math.abs(manager.sample(0.5).input.lookYaw)).toBeLessThan(Math.abs(left));
  });

  it('verwirft riesige movementX-Sprünge beim Einrasten des Maus-Fangs', () => {
    const win = new FakeEmitter();
    const elEmitter = new FakeEmitter();
    const el: PointerElementLike = {
      addEventListener: elEmitter.addEventListener.bind(elEmitter),
      removeEventListener: elEmitter.removeEventListener.bind(elEmitter),
      ownerDocument: { pointerLockElement: null, defaultView: win },
    };
    el.ownerDocument!.pointerLockElement = el;
    const manager = new WorldInputManager({});
    manager.attach(el, win);
    elEmitter.emit('pointermove', { button: 0, pointerId: 1, clientX: 0, clientY: 0, movementX: 5000, movementY: -4000 });
    expect(manager.sample(1 / 60).input.lookDelta).toEqual([0, 0]);
    elEmitter.emit('pointermove', { button: 0, pointerId: 1, clientX: 0, clientY: 0, movementX: 10, movementY: 0 });
    expect(manager.sample(1 / 60).input.lookDelta[0]).not.toBe(0);
  });

  it('recenterPitch: nach dem Anschlag nach oben lässt sich weiter nach oben lenken', () => {
    const win = new FakeEmitter();
    const el = new FakeEmitter();
    const doc: { pointerLockElement: unknown; defaultView: FakeEmitter } = { pointerLockElement: null, defaultView: win };
    const ziel = { addEventListener: el.addEventListener.bind(el), removeEventListener: el.removeEventListener.bind(el), ownerDocument: doc } as unknown as PointerElementLike;
    doc.pointerLockElement = ziel;
    const manager = new WorldInputManager({});
    manager.attach(ziel, win);
    const hoch = () => {
      el.emit('pointermove', { button: 0, pointerId: 1, clientX: 0, clientY: 0, movementX: 0, movementY: -200 });
      return manager.sample(1 / 60).input.lookDelta[1];
    };
    for (let i = 0; i < 20; i += 1) hoch();
    expect(hoch()).toBe(0);
    manager.recenterPitch();
    expect(hoch()).toBeGreaterThan(0);
  });
});

describe('welt3d: gefangene Maus auf der Zeichenfläche in der Bühne', () => {
  const setup = () => {
    const win = new FakeEmitter();
    const stage = new FakeEmitter();
    const canvas = {};
    const doc = { pointerLockElement: canvas as unknown, defaultView: win };
    const manager = new WorldInputManager({});
    manager.attach(
      {
        addEventListener: stage.addEventListener.bind(stage),
        removeEventListener: stage.removeEventListener.bind(stage),
        ownerDocument: doc,
        contains: (n: unknown) => n === canvas,
      } as unknown as PointerElementLike,
      win,
    );
    const ev = (button: number, movementX = 0) => ({ button, pointerId: 1, clientX: 0, clientY: 0, movementX, movementY: 0 });
    return { manager, stage, ev };
  };

  it('dreht den Blick ohne gedrückte Taste und wirft auch beim Schwenken', () => {
    const { manager, stage, ev } = setup();
    stage.emit('pointermove', ev(-1, 30));
    expect(manager.sample(1 / 60).input.lookDelta[0]).not.toBe(0);
    stage.emit('pointerdown', ev(0));
    stage.emit('pointermove', ev(-1, 40));
    stage.emit('pointerup', ev(0));
    expect(manager.sample(1 / 60).input.primaryPressed).toBe(true);
  });

  it('zählt ein Loslassen ohne gesehenes Drücken nicht als Klick', () => {
    const { manager, stage, ev } = setup();
    stage.emit('pointerup', ev(0));
    expect(manager.sample(1 / 60).input.primaryPressed).toBe(false);
  });
});

describe('welt3d #1762 M3: Aktionsknopf', () => {
  const setup = (gamepad: () => ReturnType<typeof readGamepadSnapshot> = () => EMPTY_GAMEPAD_READING) => {
    const win = new FakeEmitter();
    const elEmitter = new FakeEmitter();
    const el: PointerElementLike = {
      addEventListener: elEmitter.addEventListener.bind(elEmitter),
      removeEventListener: elEmitter.removeEventListener.bind(elEmitter),
      ownerDocument: { pointerLockElement: null, defaultView: win },
    };
    const manager = new WorldInputManager({ gamepadProvider: gamepad });
    manager.attach(el, win);
    return { win, manager };
  };

  it('Tastatur: X und C sind der Aktionsknopf (Flanke), E, Shift, F und R behalten ihre Belegung', () => {
    const { win, manager } = setup();
    win.emit('keydown', { code: 'KeyX', target: null, repeat: false });
    const a = manager.sample(1 / 60).input;
    expect(a.actionPressed).toBe(true);
    expect(a.primaryPressed).toBe(false);
    // gehalten ergibt keine zweite Flanke
    expect(manager.sample(1 / 60).input.actionPressed).toBe(false);
    win.emit('keyup', { code: 'KeyX' });
    win.emit('keydown', { code: 'KeyC', target: null, repeat: false });
    expect(manager.sample(1 / 60).input.actionPressed).toBe(true);
    win.emit('keyup', { code: 'KeyC' });
    // Bestehende Tasten lösen keinen Hecht aus.
    for (const code of ['KeyE', 'ShiftLeft', 'KeyF', 'KeyR', 'Space', 'Enter']) {
      win.emit('keydown', { code, target: null, repeat: false });
      expect(manager.sample(1 / 60).input.actionPressed).toBe(false);
      win.emit('keyup', { code });
    }
    // Im Textfeld nicht.
    win.emit('keydown', { code: 'KeyX', target: { tagName: 'INPUT' }, repeat: false });
    expect(manager.sample(1 / 60).input.actionPressed).toBe(false);
    manager.detach();
  });

  it('Tastatur: eigene Hecht-Tasten (H5 #1808) – mit nur X bleibt C frei für den HUD-Modus', () => {
    const win = new FakeEmitter();
    const elEmitter = new FakeEmitter();
    const el: PointerElementLike = {
      addEventListener: elEmitter.addEventListener.bind(elEmitter),
      removeEventListener: elEmitter.removeEventListener.bind(elEmitter),
      ownerDocument: { pointerLockElement: null, defaultView: win },
    };
    const manager = new WorldInputManager({ gamepadProvider: () => EMPTY_GAMEPAD_READING, hechtKeys: ['KeyX'] });
    manager.attach(el, win);
    win.emit('keydown', { code: 'KeyC', target: null, repeat: false });
    expect(manager.sample(1 / 60).input.actionPressed).toBe(false);
    win.emit('keyup', { code: 'KeyC' });
    win.emit('keydown', { code: 'KeyX', target: null, repeat: false });
    expect(manager.sample(1 / 60).input.actionPressed).toBe(true);
    manager.detach();
  });

  it('Touch: Knopf „action“ gibt genau eine Flanke je Druck; zurückgesetzt nach reset()', () => {
    const { manager } = setup();
    manager.setTouchButton('action', true);
    expect(manager.sample(1 / 60).input.actionPressed).toBe(true);
    expect(manager.sample(1 / 60).input.actionPressed).toBe(false); // gehalten
    manager.setTouchButton('action', false);
    manager.setTouchButton('action', true);
    manager.reset();
    expect(manager.sample(1 / 60).input.actionPressed).toBe(false);
  });

  it('Gamepad: X (Taste 2) ist der Aktionsknopf, A springt weiter, Y/Trigger sprinten weiter', () => {
    const pad = (pressed: number[]): GamepadLike => ({
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i) })),
    });
    expect(readGamepadSnapshot(pad([2])).actionHeld).toBe(true);
    expect(readGamepadSnapshot(pad([0])).actionHeld).toBe(false);
    expect(readGamepadSnapshot(pad([3])).actionHeld).toBe(false);
    expect(readGamepadSnapshot(pad([3])).sprintHeld).toBe(true);
    expect(EMPTY_GAMEPAD_READING.actionHeld).toBe(false);

    let held = false;
    const { manager } = setup(() => ({ ...EMPTY_GAMEPAD_READING, connected: true, actionHeld: held }));
    expect(manager.sample(1 / 60).input.actionPressed).toBe(false);
    held = true;
    expect(manager.sample(1 / 60).input.actionPressed).toBe(true);
    expect(manager.sample(1 / 60).input.actionPressed).toBe(false);
    held = false;
    manager.sample(1 / 60);
    held = true;
    expect(manager.sample(1 / 60).input.actionPressed).toBe(true);
  });

  it('combineInputSources: Aktion aus allen Quellen, Rand bleibt im Kantenzustand', () => {
    const a = combineInputSources({ gamepad: { actionHeld: true } }, createInputEdgeState(), 1 / 60);
    expect(a.input.actionPressed).toBe(true);
    expect(a.edge.actionHeld).toBe(true);
    const b = combineInputSources({ gamepad: { actionHeld: true } }, a.edge, 1 / 60);
    expect(b.input.actionPressed).toBe(false);
    expect(combineInputSources({}, createInputEdgeState(), 1 / 60).input.actionPressed).toBe(false);
  });

  it('Touch-Steuerung kennt den Knopf „action“ und bleibt bei höchstens 3 Knöpfen', () => {
    const tsx = nodeFs.readFileSync(new URL('../src/input/TouchSticks.tsx', import.meta.url), 'utf8');
    expect(tsx).toContain("'action'");
    expect(MAX_TOUCH_ACTIONS).toBe(3);
  });
});

describe('welt3d #1804 H1: Mausrad blättert durch die Leiste', () => {
  const setup = (onToolStep?: (d: -1 | 1) => void) => {
    const win = new FakeEmitter();
    const elEmitter = new FakeEmitter();
    const el: PointerElementLike = {
      addEventListener: elEmitter.addEventListener.bind(elEmitter),
      removeEventListener: elEmitter.removeEventListener.bind(elEmitter),
      ownerDocument: { pointerLockElement: null, defaultView: win },
    };
    const manager = new WorldInputManager(onToolStep ? { onToolStep } : {});
    manager.attach(el, win);
    return elEmitter;
  };
  const wheel = (deltaY: number, deltaMode = 0) => ({ deltaY, deltaMode, preventDefault: vi.fn() });

  it('eine Raste ergibt einen Schritt, Touchpad-Krümel sammeln sich, schnelle Folgen werden gedrosselt', () => {
    vi.useFakeTimers();
    try {
      const steps: number[] = [];
      const el = setup((d) => steps.push(d));
      el.emit('wheel', wheel(100));
      expect(steps).toEqual([1]);
      el.emit('wheel', wheel(-100));
      expect(steps).toEqual([1]);
      vi.advanceTimersByTime(200);
      el.emit('wheel', wheel(-10));
      el.emit('wheel', wheel(-10));
      expect(steps).toEqual([1]);
      el.emit('wheel', wheel(-30));
      expect(steps).toEqual([1, -1]);
      vi.advanceTimersByTime(200);
      el.emit('wheel', wheel(3, 1));
      expect(steps).toEqual([1, -1, 1]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('ohne onToolStep bleibt das Rad dem Browser (kein preventDefault)', () => {
    const el = setup();
    const ev = wheel(100);
    el.emit('wheel', ev);
    expect(ev.preventDefault).not.toHaveBeenCalled();
  });
});

describe('welt3d #1831: Duck-Taste', () => {
  const setup = (gamepad: () => ReturnType<typeof readGamepadSnapshot> = () => EMPTY_GAMEPAD_READING) => {
    const win = new FakeEmitter();
    const elEmitter = new FakeEmitter();
    const el: PointerElementLike = {
      addEventListener: elEmitter.addEventListener.bind(elEmitter),
      removeEventListener: elEmitter.removeEventListener.bind(elEmitter),
      ownerDocument: { pointerLockElement: null, defaultView: win },
    };
    const manager = new WorldInputManager({ gamepadProvider: gamepad });
    manager.attach(el, win);
    return { win, manager };
  };

  it('Tastatur: Z gedrückt halten ist die Duck-Taste; Kamera (V), Aktion (X/C), Sprint und Sprung bleiben unberührt', () => {
    const { win, manager } = setup();
    expect(manager.sample(1 / 60).input.crouchHeld).toBe(false);
    win.emit('keydown', { code: 'KeyZ', target: null, repeat: false });
    const a = manager.sample(1 / 60).input;
    expect(a.crouchHeld).toBe(true);
    expect(a.actionPressed).toBe(false);
    expect(a.jumpPressed).toBe(false);
    expect(manager.sample(1 / 60).input.crouchHeld).toBe(true); // gehalten
    win.emit('keyup', { code: 'KeyZ' });
    expect(manager.sample(1 / 60).input.crouchHeld).toBe(false);
    for (const code of ['KeyV', 'KeyX', 'KeyC', 'ShiftLeft', 'Space', 'KeyE', 'KeyF', 'KeyR']) {
      win.emit('keydown', { code, target: null, repeat: false });
      expect(manager.sample(1 / 60).input.crouchHeld).toBe(false);
      win.emit('keyup', { code });
    }
    win.emit('keydown', { code: 'KeyZ', target: { tagName: 'INPUT' }, repeat: false });
    expect(manager.sample(1 / 60).input.crouchHeld).toBe(false);
    manager.detach();
  });

  it('Touch: Knopf „crouch“ wird gehalten und nach reset() gelöst', () => {
    const { manager } = setup();
    manager.setTouchButton('crouch', true);
    expect(manager.sample(1 / 60).input.crouchHeld).toBe(true);
    expect(manager.sample(1 / 60).input.crouchHeld).toBe(true);
    manager.setTouchButton('crouch', false);
    expect(manager.sample(1 / 60).input.crouchHeld).toBe(false);
    manager.setTouchButton('crouch', true);
    manager.reset();
    expect(manager.sample(1 / 60).input.crouchHeld).toBe(false);
  });

  it('Gamepad: B (Taste 1) duckt, sonst nichts (R3 gehört der Konsole)', () => {
    const pad = (pressed: number[]): GamepadLike => ({
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i) })),
    });
    expect(readGamepadSnapshot(pad([1])).crouchHeld).toBe(true);
    for (const b of [0, 2, 3, 10, 11]) expect(readGamepadSnapshot(pad([b])).crouchHeld).toBe(false);
    expect(EMPTY_GAMEPAD_READING.crouchHeld).toBe(false);
    let held = false;
    const { manager } = setup(() => ({ ...EMPTY_GAMEPAD_READING, connected: true, crouchHeld: held }));
    expect(manager.sample(1 / 60).input.crouchHeld).toBe(false);
    held = true;
    expect(manager.sample(1 / 60).input.crouchHeld).toBe(true);
  });

  it('eigene Gamepad-Leser ohne das Feld ducken nie; combineInputSources führt alle Quellen zusammen', () => {
    const { manager } = setup(() => ({ ...EMPTY_GAMEPAD_READING, connected: true }));
    expect(manager.sample(1 / 60).input.crouchHeld).toBe(false);
    expect(combineInputSources({}, createInputEdgeState(), 1 / 60).input.crouchHeld).toBe(false);
    expect(combineInputSources({ touch: { crouchHeld: true } }, createInputEdgeState(), 1 / 60).input.crouchHeld).toBe(true);
    expect(combineInputSources({ gamepad: { crouchHeld: true } }, createInputEdgeState(), 1 / 60).input.crouchHeld).toBe(true);
  });

  it('Touch-Steuerung kennt den Knopf „crouch“ und bleibt bei höchstens 3 Knöpfen', () => {
    const tsx = nodeFs.readFileSync(new URL('../src/input/TouchSticks.tsx', import.meta.url), 'utf8');
    expect(tsx).toContain("'crouch'");
    expect(tsx).toContain('MAX_TOUCH_ACTIONS = 3');
  });
});

describe('welt3d H2 (#1805): Controller-Belegung mit HUD und Fenster', () => {
  const padWith = (pressed: readonly number[]): GamepadLike => ({
    connected: true,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })),
  });

  it('mit HUD: RT benutzt, LT ist sekundär, B duckt nur, L3 sprintet, X hechtet nur, Y nicht mehr', () => {
    const hud = { hud: true } as const;
    expect(readGamepadSnapshot(padWith([7]), 0.15, hud)).toMatchObject({ primaryHeld: true, sprintHeld: false });
    expect(readGamepadSnapshot(padWith([6]), 0.15, hud)).toMatchObject({ secondaryHeld: true, sprintHeld: false });
    expect(readGamepadSnapshot(padWith([10]), 0.15, hud).sprintHeld).toBe(true);
    expect(readGamepadSnapshot(padWith([3]), 0.15, hud).sprintHeld).toBe(false);
    // B ist mit HUD nur noch Ducken, nicht mehr Setzen (einheitliche Belegung #1964); LT zählt nicht, solange die Welt etwas zu benutzen anbietet.
    expect(readGamepadSnapshot(padWith([1]), 0.15, hud)).toMatchObject({ secondaryHeld: false, crouchHeld: true });
    expect(readGamepadSnapshot(padWith([6]), 0.15, { hud: true, ltContext: true }).secondaryHeld).toBe(false);
    // X ist mit HUD nur der Hecht (#1822), nicht mehr zugleich Benutzen.
    expect(readGamepadSnapshot(padWith([2]), 0.15, hud)).toMatchObject({ actionHeld: true, primaryHeld: false });
    // Ohne HUD bleibt alles wie bisher (Brezelbach 3D, Sammelfieber).
    expect(readGamepadSnapshot(padWith([3]), 0.15).sprintHeld).toBe(true);
    expect(readGamepadSnapshot(padWith([7]), 0.15)).toMatchObject({ primaryHeld: false, sprintHeld: true });
    expect(readGamepadSnapshot(padWith([2]), 0.15)).toMatchObject({ actionHeld: true, primaryHeld: true });
  });

  it("Steuerkreuz bewegt die Figur nur ohne `dpad: 'hud'`", () => {
    expect(readGamepadSnapshot(padWith([12]), 0.15, { hud: true, dpad: 'hud' }).moveZ).toBe(0);
    // `gamepadActionButton` (#1824) bleibt neben der HUD-Belegung wählbar; Standard ist X.
    expect(readGamepadSnapshot(padWith([11]), 0.15, {}, 11)).toMatchObject({ actionHeld: true, primaryHeld: false });
    expect(readGamepadSnapshot(padWith([2]), 0.15, {}, 11)).toMatchObject({ actionHeld: false, primaryHeld: true });
    expect(readGamepadSnapshot(padWith([12]), 0.15, { hud: true, dpad: 'move' }).moveZ).toBe(1);
    expect(readGamepadSnapshot(padWith([15]), 0.15).moveX).toBe(1);
  });

  it('setSuspended: Fenster offen hält alles an, eine beim Schließen gehaltene Taste zählt nicht als Druck', () => {
    let reading = { ...EMPTY_GAMEPAD_READING, connected: true };
    const manager = new WorldInputManager({ gamepadProvider: () => reading });
    reading = { ...reading, moveZ: 1, secondaryHeld: true };
    manager.setSuspended(true);
    expect(manager.isSuspended()).toBe(true);
    let input = manager.sample(1 / 60).input;
    expect(input.move).toEqual([0, 0]);
    expect(input.secondaryPressed).toBe(false);
    // B schließt das Fenster und ist noch gedrückt: kein Setzen.
    manager.setSuspended(false);
    input = manager.sample(1 / 60).input;
    expect(input.secondaryPressed).toBe(false);
    expect(input.move[1]).toBeGreaterThan(0);
    reading = { ...reading, secondaryHeld: false };
    manager.sample(1 / 60);
    reading = { ...reading, secondaryHeld: true };
    expect(manager.sample(1 / 60).input.secondaryPressed).toBe(true);
  });
});

describe('Dauerlauf auf der Num-Taste', () => {
  function aufbau(options: ConstructorParameters<typeof WorldInputManager>[0] = {}) {
    const handlers = new Map<string, (e: unknown) => void>();
    const target = {
      addEventListener: (type: string, fn: (e: unknown) => void) => void handlers.set(type, fn),
      removeEventListener: () => {},
    };
    const manager = new WorldInputManager({ gamepadProvider: () => EMPTY_GAMEPAD_READING, ...options });
    manager.attach(target as never, target as never);
    const press = (code: string) => handlers.get('keydown')!({ code, repeat: false, target: null });
    const release = (code: string) => handlers.get('keyup')!({ code });
    const vor = () => manager.sample(0.016).input.move[1];
    return { manager, press, release, vor };
  }

  it('läuft von selbst vorwärts und hört mit Num wieder auf', () => {
    const t = aufbau();
    t.press('NumLock');
    expect(t.vor()).toBe(1);
    expect(t.vor()).toBe(1);
    t.press('NumLock');
    expect(t.vor()).toBe(0);
  });

  it('rennt dabei, ohne dass Umschalt gehalten wird', () => {
    const t = aufbau();
    const rennt = () => t.manager.sample(0.016).input.sprintHeld;
    expect(rennt()).toBe(false);
    t.press('NumLock');
    expect(rennt()).toBe(true);
    t.press('NumLock');
    expect(rennt()).toBe(false);
  });

  it('übernimmt eine gehaltene Vorwärtstaste und endet erst bei neuem Druck', () => {
    const t = aufbau();
    t.press('KeyW');
    t.press('NumLock');
    t.release('KeyW');
    expect(t.vor()).toBe(1);
    t.press('KeyS');
    t.release('KeyS');
    expect(t.vor()).toBe(0);
  });

  it('läuft bei offenem Fenster weiter und endet beim Blick-Neustart', () => {
    const t = aufbau();
    t.press('NumLock');
    t.manager.setSuspended(true);
    expect(t.vor()).toBe(1);
    t.manager.setSuspended(false);
    t.manager.setLookAngles(0, 0);
    expect(t.vor()).toBe(0);
  });
});
