/**
 * Einstellungen und Befehle für die Bedienung (#388): Händigkeit, Sitzen/Stehen, eingeklapptes
 * Fenster und der Draht vom Handgelenk-Menü zum Fenster über dem Tisch. Gespeichert wird im Gerät;
 * ohne Speicher gelten die Werte bis zum Neuladen.
 */
export type Handedness = 'right' | 'left';
export type Posture = 'sitting' | 'standing';

const KEYS = { hand: 'brett-und-blatt-xr-haendigkeit', posture: 'brett-und-blatt-xr-haltung', collapsed: 'brett-und-blatt-xr-fenster-zu', wrist: 'brett-und-blatt-xr-handgelenk-menue', perf: 'brett-und-blatt-xr-leistung', ambience: 'brett-und-blatt-xr-raumklang', move: 'brett-und-blatt-xr-bewegen', turn: 'brett-und-blatt-xr-drehen', vignette: 'brett-und-blatt-xr-vignette', tableTalk: 'brett-und-blatt-xr-tischgespraech', autoTidy: 'brett-und-blatt-xr-aufraeumen' } as const;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // nur bis zum Neuladen
  }
}

let handedness: Handedness = read(KEYS.hand) === 'left' ? 'left' : 'right';
let posture: Posture = read(KEYS.posture) === 'standing' ? 'standing' : 'sitting';
let collapsed = read(KEYS.collapsed) === 'zu';
let wristMenu = read(KEYS.wrist) !== 'aus';
// Leistungsanzeige (VR-Taverne T0, #907): gemerkt oder für eine Sitzung mit `?leistung=1`.
let perfShown = read(KEYS.perf) === 'an' || (typeof location !== 'undefined' && new URLSearchParams(location.search).get('leistung') === '1');
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

export const onUiStateChange = (fn: () => void): (() => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const getHandedness = (): Handedness => handedness;
export function setHandedness(next: Handedness): void {
  handedness = next;
  write(KEYS.hand, next);
  notify();
}
/** Haltehand (Fächer, Handgelenk-Menü): die Hand, die nicht schreibt. */
export const holdingHand = (): 'left' | 'right' => (handedness === 'right' ? 'left' : 'right');

export const getPosture = (): Posture => posture;
export function setPosture(next: Posture): void {
  posture = next;
  write(KEYS.posture, next);
  notify();
}
/** Voreinstellung der Tischhöhe: Im Stehen liegt der Tisch etwas höher (zusätzlich zur Handeinstellung). */
export const POSTURE_LIFT: Record<Posture, number> = { sitting: 0, standing: 0.15 };

export const isCollapsed = (): boolean => collapsed;
export function setCollapsed(next: boolean): void {
  collapsed = next;
  write(KEYS.collapsed, next ? 'zu' : 'auf');
  notify();
}

/** Handgelenk-Menü (#388): abschaltbar; dann bleibt nur das Fenster über dem Tisch. */
export const isWristMenuOn = (): boolean => wristMenu;
export function setWristMenu(next: boolean): void {
  wristMenu = next;
  write(KEYS.wrist, next ? 'an' : 'aus');
  notify();
}

let ambience = read(KEYS.ambience) !== 'aus';
let moveMode: MoveMode = read(KEYS.move) === 'stufenlos' ? 'smooth' : 'teleport';
let turnMode: TurnMode = read(KEYS.turn) === 'stufenlos' ? 'smooth' : 'snap';
let vignette = read(KEYS.vignette) !== 'aus';
let tableTalk = read(KEYS.tableTalk) === 'an';
let autoTidy = read(KEYS.autoTidy) !== 'aus';

/** Umgeworfene Figuren nach einer Ruhepause von selbst aufräumen (T7, #914). Standard an. */
export const isAutoTidy = (): boolean => autoTidy;
export function setAutoTidy(next: boolean): void {
  autoTidy = next;
  write(KEYS.autoTidy, next ? 'an' : 'aus');
  notify();
}

/** Tischgespräch (T6, #913): Stimmen von anderen Tischen nur als Murmeln. Standard aus (ganzer Raum). */
export const isTableTalk = (): boolean => tableTalk;
export function setTableTalk(next: boolean): void {
  tableTalk = next;
  write(KEYS.tableTalk, next ? 'an' : 'aus');
  notify();
}

/** Bewegen in der Brille (T2, #909): Teleport (Standard, verträglich) oder stufenlos gehen. */
export type MoveMode = 'teleport' | 'smooth';
/** Drehen mit dem rechten Stick: in 30°-Schritten (Standard) oder stufenlos. */
export type TurnMode = 'snap' | 'smooth';
export const getMoveMode = (): MoveMode => moveMode;
export function setMoveMode(next: MoveMode): void {
  moveMode = next;
  write(KEYS.move, next === 'smooth' ? 'stufenlos' : 'teleport');
  notify();
}
export const getTurnMode = (): TurnMode => turnMode;
export function setTurnMode(next: TurnMode): void {
  turnMode = next;
  write(KEYS.turn, next === 'smooth' ? 'stufenlos' : 'schritte');
  notify();
}
/** Komfort-Vignette beim stufenlosen Gehen und Drehen (dunkler Rand gegen Übelkeit). */
export const isVignetteOn = (): boolean => vignette;
export function setVignette(next: boolean): void {
  vignette = next;
  write(KEYS.vignette, next ? 'an' : 'aus');
  notify();
}

// Einstieg mit den Tasten: beim ersten Betreten der Brille einmal, danach nur noch aus dem Menü.
const INTRO_KEY = 'brett-und-blatt-xr-einstieg';
let introSeen = read(INTRO_KEY) === 'gesehen';
let introOpen = false;
/** Steht die Tafel mit den Tasten? `inSession`: läuft gerade eine Brillen-Sitzung? */
export const isIntroShown = (inSession: boolean): boolean => introOpen || (inSession && !introSeen);
export function openIntro(): void {
  introOpen = true;
  notify();
}
export function closeIntro(): void {
  introOpen = false;
  introSeen = true;
  write(INTRO_KEY, 'gesehen');
  notify();
}

/** Befehl „zurück zum Platz“ (Brille und Browser), von Fenster oder Taste ausgelöst. */
const homeListeners = new Set<() => void>();
export const onGoHome = (fn: () => void): (() => void) => {
  homeListeners.add(fn);
  return () => homeListeners.delete(fn);
};
export const goHome = (): void => homeListeners.forEach((fn) => fn());

/** Wohin „zurück zum Platz“ führt: null = eigener Platz am Spieltisch, sonst der Zuschauerplatz (#1122). */
export interface HomeSpot {
  x: number;
  z: number;
  eye: number;
  yaw: number;
  pitch: number;
}
let home: HomeSpot | null = null;
export const homeSpot = (): HomeSpot | null => home;
// Für Probe und Messung im Browser lesbar (nur der Zuschauerplatz).
if (typeof window !== 'undefined') (window as unknown as { __xrZuschauerplatz?: () => HomeSpot | null }).__xrZuschauerplatz = homeSpot;
/**
 * Zuschauerplatz setzen oder aufheben. Wer gerade zum Zuschauer wird (oder wieder einen Platz hat),
 * wird dorthin gebracht; ändert sich nur die Lücke (andere kommen dazu), bleibt man, wo man ist.
 */
export function setHomeSpot(next: HomeSpot | null): void {
  const same = next === null ? home === null : home !== null && home.x === next.x && home.z === next.z && home.yaw === next.yaw;
  if (same) return;
  const changedRole = (home === null) !== (next === null);
  home = next;
  notify();
  if (changedRole) goHome();
}

/** Raumklang der Taverne (Kaminfeuer, Regen, Uhr; T1 #908), Standard an. */
export const isAmbienceOn = (): boolean => ambience;
export function setAmbience(next: boolean): void {
  ambience = next;
  write(KEYS.ambience, next ? 'an' : 'aus');
  notify();
}

/** Leistungsanzeige (Bilder/s, Dreiecke, Zeichenaufrufe, Lichter) über dem Fenster. */
export const isPerfShown = (): boolean => perfShown;
export function setPerfShown(next: boolean): void {
  perfShown = next;
  write(KEYS.perf, next ? 'an' : 'aus');
  notify();
}

/** Befehl des Handgelenk-Menüs an das Fenster: Seite öffnen oder Aufgeben vorbereiten. */
export type PanelCommand = 'phrases' | 'voice' | 'view' | 'resign';
const commandListeners = new Set<(command: PanelCommand) => void>();
export const onPanelCommand = (fn: (command: PanelCommand) => void): (() => void) => {
  commandListeners.add(fn);
  return () => commandListeners.delete(fn);
};
export const sendPanelCommand = (command: PanelCommand): void => commandListeners.forEach((fn) => fn(command));

/** Seite der Wahlknöpfe: bei der schreibenden Hand (Rechtshänder rechts), in Metern von der Tischmitte. */
export const choiceOffset = (): number => (handedness === 'right' ? 0.25 : -0.25);

/**
 * Handflächen-Normale aus Handgelenk und den Grundgelenken von Zeige- und kleinem Finger (Handtracking).
 * Rechte Hand mit Fläche nach unten: Zeigefinger links, kleiner Finger rechts → Kreuzprodukt zeigt nach unten,
 * also aus der Handfläche heraus; bei der linken Hand dreht sich das Vorzeichen.
 */
export function palmNormal(wrist: [number, number, number], indexBase: [number, number, number], pinkyBase: [number, number, number], hand: 'left' | 'right'): [number, number, number] {
  const a = [indexBase[0] - wrist[0], indexBase[1] - wrist[1], indexBase[2] - wrist[2]];
  const b = [pinkyBase[0] - wrist[0], pinkyBase[1] - wrist[1], pinkyBase[2] - wrist[2]];
  const c: [number, number, number] = [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
  const sign = hand === 'right' ? 1 : -1;
  return [c[0] * sign, c[1] * sign, c[2] * sign];
}

/** Blickt man auf die Innenseite des Handgelenks? `up` zeigt von der Handfläche weg (Controller-Oberseite). */
export function facesHead(hand: [number, number, number], up: [number, number, number], head: [number, number, number], minDot = 0.6): boolean {
  return facingDot(hand, up, head) > minDot;
}

/** Kosinus zwischen der Richtung „aus der Handfläche heraus“ und der Richtung von der Hand zum Kopf. */
export function facingDot(hand: [number, number, number], up: [number, number, number], head: [number, number, number]): number {
  const to = [head[0] - hand[0], head[1] - hand[1], head[2] - hand[2]] as const;
  const length = Math.hypot(...to) || 1;
  const upLength = Math.hypot(...up) || 1;
  return (to[0] * up[0] + to[1] * up[1] + to[2] * up[2]) / (length * upLength);
}

/** Hinsetzen auf einen Platz (T3, #910): Szene meldet, Brille und Browser setzen den Blick dorthin. */
export interface SitTarget {
  id: string;
  at: [number, number, number];
  yaw: number;
  height: number;
  kind: string;
}
const sitListeners = new Set<(seat: SitTarget) => void>();
export const onSitDown = (fn: (seat: SitTarget) => void): (() => void) => {
  sitListeners.add(fn);
  return () => sitListeners.delete(fn);
};
export const sitDown = (seat: SitTarget): void => sitListeners.forEach((fn) => fn(seat));
