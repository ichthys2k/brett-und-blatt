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
  /** Die Sitzung endete für ein Fenster am Bildschirm: danach wird „Zurück in die Brille“ angeboten. */
  returnOffer: boolean;
  listeners: Set<() => void>;
}

export function createWorldVrStore(): WorldVrStore {
  return { gl: null, baseSpace: null, presenting: false, returnOffer: false, listeners: new Set() };
}

function setReturnOffer(store: WorldVrStore, offer: boolean): void {
  if (store.returnOffer === offer) return;
  store.returnOffer = offer;
  for (const fn of store.listeners) fn();
}

/**
 * Beendet die laufende Sitzung, weil ein Fenster am Bildschirm aufgeht (in der Brille wäre es unsichtbar), und merkt
 * sich das Angebot zur Rückkehr. Ohne Sitzung passiert nichts; `then` läuft in jedem Fall (nach dem Ende).
 */
export function suspendWorldVr(store: WorldVrStore, then?: () => void): void {
  const session = store.gl?.xr.getSession();
  if (!session) {
    then?.();
    return;
  }
  setReturnOffer(store, true);
  const done = () => {
    if (then) setTimeout(then, 0);
  };
  void session.end().then(done, done);
}

/** Angebot zurücknehmen (neue Sitzung oder weggeklickt). */
export function dismissVrReturn(store: WorldVrStore): void {
  setReturnOffer(store, false);
}

/** Soll „Zurück in die Brille“ zu sehen sein? `blocked`: Es ist noch ein Fenster offen. */
export function vrReturnVisible(store: WorldVrStore, blocked: boolean): boolean {
  return store.returnOffer && !store.presenting && !blocked;
}
