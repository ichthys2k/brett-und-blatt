/* Angaben zum Gerätetyp für den Benchmark: nichts, was ein einzelnes Gerät oder eine Person bezeichnet. */
import { benchText, type BenchReport } from '@brett-und-blatt/online';
import { deviceClass, shortAgent } from '../fabrikMessung/measure';

const KINDS = { phone: 'handy', tablet: 'tablet', desktop: 'rechner' } as const;

function gpuName(): string {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return 'kein WebGL 2';
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch {
    return '';
  }
}

/** Modellname (Android über die Client Hints, Fire-Tablets über ihre Kennung), sonst leer. */
async function modelName(): Promise<string> {
  const data = (navigator as Navigator & { userAgentData?: { getHighEntropyValues(hints: string[]): Promise<{ model?: string }> } }).userAgentData;
  try {
    const model = (await data?.getHighEntropyValues(['model']))?.model;
    if (model) return model;
  } catch {
    /* ohne Modell */
  }
  return /\bKF[A-Z]{2,6}\b/.exec(navigator.userAgent)?.[0] ?? '';
}

export type DeviceInfo = Pick<BenchReport, 'kind' | 'browser' | 'model' | 'gpu' | 'screen' | 'view' | 'dpr' | 'cores' | 'memory'>;

export async function deviceInfo(): Promise<DeviceInfo> {
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const silk = /\bSilk\//.test(navigator.userAgent) ? 'Silk, ' : '';
  return {
    kind: KINDS[deviceClass(navigator.maxTouchPoints, coarse, Math.min(window.screen.width, window.screen.height))],
    browser: benchText(`${silk}${shortAgent(navigator.userAgent)}`, 60),
    model: benchText(await modelName(), 40),
    gpu: benchText(gpuName(), 120),
    screen: [window.screen.width, window.screen.height],
    view: [window.innerWidth, window.innerHeight],
    dpr: Math.round((window.devicePixelRatio || 1) * 100) / 100,
    cores: navigator.hardwareConcurrency || 0,
    memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 0,
  };
}
