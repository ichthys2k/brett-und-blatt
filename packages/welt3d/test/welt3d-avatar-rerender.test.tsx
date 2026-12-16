import { DEFAULT_FIGURE } from '@brett-und-blatt/engine';
import { Group } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { AvatarPoseRefState } from '../src/avatar/AvatarRig3D';

const hookStats = {
  stateCalls: 0,
  frameCallback: null as ((state: unknown, dt: number) => void) | null,
  containerGroup: new Group(),
  cleanup: null as (() => void) | null,
};

let refCallCount = 0;

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>();
  return {
    ...actual,
    useState: (...args: unknown[]) => {
      hookStats.stateCalls += 1;
      return (actual.useState as (...a: unknown[]) => unknown)(...args);
    },
    useReducer: (...args: unknown[]) => {
      hookStats.stateCalls += 1;
      return (actual.useReducer as (...a: unknown[]) => unknown)(...args);
    },
    useRef: <T,>(initial: T) => {
      const idx = refCallCount;
      refCallCount += 1;
      return { current: idx === 0 && initial === null ? hookStats.containerGroup : initial };
    },
    useEffect: (effect: () => void | (() => void)) => {
      const res = effect();
      if (typeof res === 'function') hookStats.cleanup = res;
    },
  };
});

vi.mock('@react-three/fiber', () => ({
  useFrame: (cb: (state: unknown, dt: number) => void) => {
    hookStats.frameCallback = cb;
  },
}));

describe('welt3d W1: AvatarRig3D 0-Rerender-Garantie', () => {
  it('führt in useFrame über 120 Bilder null React-State-Aufrufe aus', async () => {
    const { AvatarRig3D } = await import('../src/avatar/AvatarRig3D');

    let renderCount = 0;
    const poseRef: { current: AvatarPoseRefState | null } = {
      current: { pos: [0, 0, 0], vel: [0, 0, 0], yaw: 0, grounded: true, action: null },
    };

    const renderOnce = () => {
      renderCount += 1;
      return AvatarRig3D({ spec: DEFAULT_FIGURE, poseRef, seed: 11 });
    };

    renderOnce();
    expect(renderCount).toBe(1);
    expect(hookStats.stateCalls).toBe(0);
    expect(hookStats.frameCallback).not.toBeNull();
    expect(hookStats.containerGroup.children.length).toBeGreaterThanOrEqual(1);

    for (let i = 0; i < 120; i += 1) {
      poseRef.current = {
        pos: [i * 0.04, 0, 0],
        vel: [2.8, 0, 0],
        yaw: Math.PI / 2,
        grounded: true,
        action: i === 20 ? 'winken' : null,
      };
      hookStats.frameCallback!({}, 1 / 60);
    }

    expect(renderCount).toBe(1);
    expect(hookStats.stateCalls).toBe(0);

    hookStats.cleanup?.();
    expect(hookStats.containerGroup.children.length).toBe(0);
  });
});
