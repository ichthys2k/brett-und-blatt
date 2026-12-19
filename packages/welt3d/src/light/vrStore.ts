/*
 * Zustand der VR-Sitzung einer Welt (Renderer, Bezugsraum, Zuhörer). Nur ein Objekt ohne three-Code (die Typen werden beim
 * Übersetzen entfernt), damit auch Seiten, die three erst später nachladen, den Speicher anlegen und weitergeben können;
 * die Brücke zum Renderer (`WorldVrBridge`) und alles Übrige liegt in `xr/WorldVr.tsx`.
 */
import type { WebGLRenderer } from 'three';

export interface WorldVrStore {
  gl: WebGLRenderer | null;
  /** Unverschobener Bezugsraum der Sitzung (Boden), Grundlage für `applyVrRigOffset`. */
  baseSpace: XRReferenceSpace | null;
  presenting: boolean;
  listeners: Set<() => void>;
}

export function createWorldVrStore(): WorldVrStore {
  return { gl: null, baseSpace: null, presenting: false, listeners: new Set() };
}
