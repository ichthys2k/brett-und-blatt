/*
 * Zustand der VR-Sitzung einer Welt (Renderer, Bezugsraum, Zuhörer). Nur ein Objekt ohne three-Code, damit auch Seiten, die three erst später nachladen, den Speicher anlegen und weitergeben können;
 * die Brücke zum Renderer (`WorldVrBridge`) und alles Übrige liegt in `xr/WorldVr.tsx`.
 */

/** Das, was die VR-Bausteine vom Renderer brauchen (three-`WebGLRenderer` erfüllt es), ohne three zu laden. */
export interface VrRendererLike {
  xr: {
    enabled: boolean;
    setReferenceSpaceType(type: XRReferenceSpaceType): void;
    setSession(session: XRSession): Promise<void>;
    getSession(): XRSession | null;
    getReferenceSpace(): XRReferenceSpace | XRBoundedReferenceSpace | null;
    setReferenceSpace(space: XRReferenceSpace): void;
  };
}

export interface WorldVrStore {
  gl: VrRendererLike | null;
  /** Unverschobener Bezugsraum der Sitzung (Boden), Grundlage für `applyVrRigOffset`. */
  baseSpace: XRReferenceSpace | null;
  presenting: boolean;
  listeners: Set<() => void>;
}

export function createWorldVrStore(): WorldVrStore {
  return { gl: null, baseSpace: null, presenting: false, listeners: new Set() };
}
