import { describe, expect, it } from 'vitest';
import { canUseNativeFullscreen, currentFullscreenElement } from '../src/fullscreen';

describe('3D-Vollbildmodus (useFullscreen3D-Helfer)', () => {
  it('erkennt fehlende oder vorhandene native Fullscreen-Unterstützung inkl. WebKit-Präfix', () => {
    expect(canUseNativeFullscreen(null)).toBe(false);
    expect(canUseNativeFullscreen({} as HTMLElement)).toBe(false);
    expect(canUseNativeFullscreen({ requestFullscreen: () => Promise.resolve() } as unknown as HTMLElement)).toBe(true);
    expect(canUseNativeFullscreen({ webkitRequestFullscreen: () => undefined } as unknown as HTMLElement)).toBe(true);
  });

  it('liest das aktive Fullscreen-Element aus Standard- und WebKit-Eigenschaft', () => {
    const el = { id: 'table' } as unknown as Element;
    expect(currentFullscreenElement(undefined)).toBeNull();
    expect(currentFullscreenElement({ fullscreenElement: null } as unknown as Document)).toBeNull();
    expect(currentFullscreenElement({ fullscreenElement: el } as unknown as Document)).toBe(el);
    expect(currentFullscreenElement({ fullscreenElement: null, webkitFullscreenElement: el } as unknown as Document)).toBe(el);
  });
});
