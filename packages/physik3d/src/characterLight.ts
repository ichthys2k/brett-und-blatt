/**
 * Rapier-freie Jump'n'Run- & Plattform-Mathematik für Echtzeit-Welten (#1611, W2 #1614):
 * Coyote Time (120 ms), Jump Buffering (120 ms), variable Sprunghöhe, bewegte Plattformen
 * und kinderfreundliche Sensor-Regeln (Rücksprung zum Checkpoint statt Schaden/Tod).
 * Oberflächen (#1760, M1): Eis (`friction`), Förderband (`conveyor`), Trampolin (`bounce`), Rutsche (`slide`)
 * und Windzonen (Sensor `wind`) wirken über `CharacterEnvironment` rein rechnerisch, ohne Rapier.
 * Wand-Mechaniken (#1761, M2): Wandrutschen, Wandsprung (mit Steuersperre, Wand-Coyote, Sprungpuffer, Ketten) und
 * Wandlauf (Zeitbudget, Kontakt-Assist). Die Wand kommt als `CharacterEnvironment.wall` (Normale und Tags) aus der
 * Physik; die Logik hier bleibt rein und deterministisch.
 * Hecht, Kante und Leiter (#1762, M3): Aktionsknopf `actionPressed` löst einen Hechtsprung/Dash aus (Abklingzeit, danach
 * kurze Erholung, Zustand `dive` meldet den aktiven Hecht auch für den Stoß in M4). Fallend greift die Figur eine Kante
 * (`CharacterEnvironment.ledge` aus der Physik; Zustand `ledge`: hängen, dann Hochziehen in fester Schrittzahl) und
 * klettert in Leiter-Zonen (`CharacterEnvironment.ladder`, Steuerung über `climbAxis`, ohne Schwerkraft).
 * Schwimmen, Tauchen, Gleiten, Fliegen (#1823): Wasserzone (`CharacterEnvironment.water`, Oberflächenhöhe) -> `swim`
 * (an der Oberfläche, Sprung hüpft heraus) und `dive` (unter Wasser: Auftrieb, Dämpfung, Luftvorrat nur als Wert);
 * Gleiter-Zone (`env.glide`): in der Luft mit gehaltener Sprungtaste fallend gleiten (`glide`); Auftriebszone
 * (`env.fly`): schweben und fliegen (`fly`). Alles rein rechnerisch, ohne Rapier; ohne diese Umgebungsfelder
 * bleibt die Bewegung unverändert (Läufe bleiben wiederholbar).
 * Ducken, Kriechen, Rolle, Doppelsprung, Hangeln (#1831): Eingabe `crouchHeld` (am Boden gehalten = Ducken, bewegt =
 * Kriechen, kurz vor der Landung oder im Sprint = Rolle von 700 ms), Doppelsprung als Fähigkeit (`env.doubleJump`,
 * Standard aus) und seitliches Hangeln am Kantenhang (`LedgeMotion.shimmy`). Die Zustände `crouch` und `doubleJump`
 * fehlen, solange nichts davon gilt; ohne die neuen Eingabe- und Umgebungsfelder bleibt jeder Lauf unverändert.
 */
import type { Vec3 } from './colliders';

export const COYOTE_TIME_MS = 120;
export const JUMP_BUFFER_MS = 120;

/** Fester Simulationsschritt (60 Hz, #1759 M0): Grundlage für wiederholbare Bewegung. */
export const FIXED_STEP = 1 / 60;
/** Höchstzahl fester Schritte je Bild; mehr Rückstand wird verworfen (kein Spiral-of-Death). */
export const MAX_STEPS_PER_FRAME = 5;

/**
 * Füllt den Zeit-Akkumulator mit der Bilddauer und liefert, wie viele feste Schritte nun zu rechnen sind.
 * Höchstens `MAX_STEPS_PER_FRAME`; bleibt dann noch Rückstand, wird er verworfen. Rein und deterministisch.
 */
export function advanceFixedSteps(accumulator: number, frameDt: number): { accumulator: number; steps: number } {
  const acc0 = Number.isFinite(accumulator) && accumulator > 0 ? accumulator : 0;
  const frame = Number.isFinite(frameDt) && frameDt > 0 ? Math.min(frameDt, 0.25) : 0;
  let acc = acc0 + frame;
  let steps = 0;
  while (acc + 1e-9 >= FIXED_STEP && steps < MAX_STEPS_PER_FRAME) {
    acc -= FIXED_STEP;
    steps += 1;
  }
  if (acc < 0) acc = 0;
  if (acc + 1e-9 >= FIXED_STEP) acc = 0; // Rückstand verwerfen
  return { accumulator: acc, steps };
}

/** Größter Weg (m) eines festen Schritts, der noch als Bewegung gilt; mehr ist ein Sprung (Teleport, Rücksetzen). */
export const BLEND_MAX_STEP = 1;

/**
 * Lage fürs Bild zwischen den letzten beiden festen Schritten. Die Physik rechnet mit 60 Hz, der Bildschirm nicht: Je Bild fallen
 * sonst 0, 1 oder 2 Schritte an, und die Figur zittert. `rest` ist der noch nicht verrechnete Anteil des Akkumulators (s).
 */
export function blendStep(
  previous: readonly [number, number, number],
  current: readonly [number, number, number],
  rest: number,
): [number, number, number] {
  const dx = current[0] - previous[0];
  const dy = current[1] - previous[1];
  const dz = current[2] - previous[2];
  if (Math.hypot(dx, dy, dz) > BLEND_MAX_STEP) return [current[0], current[1], current[2]];
  const a = Math.max(0, Math.min(1, rest / FIXED_STEP));
  return [previous[0] + dx * a, previous[1] + dy * a, previous[2] + dz * a];
}

/** Profil „präzise“ (Standard): hohe Schwerkraft, starke Luftkontrolle, wenig Trägheit. */
const PRECISE_CONFIG = {
  radius: 0.28,
  halfHeight: 0.42,
  walkSpeed: 4.2,
  sprintSpeed: 6.5,
  groundAccel: 36,
  groundDecel: 32,
  airAccel: 18,
  airDecel: 4,
  gravity: 24,
  maxFallSpeed: 28,
  jumpSpeed: 9.2,
  jumpCutMultiplier: 0.5,
  springBoostSpeed: 14.5,
  coyoteTimeMs: COYOTE_TIME_MS,
  jumpBufferMs: JUMP_BUFFER_MS,
  autostepMaxHeight: 0.35,
  autostepMinWidth: 0.22,
  maxSlopeClimbAngle: (48 * Math.PI) / 180,
  minSlopeSlideAngle: (52 * Math.PI) / 180,
  /** Rutschen (Oberfläche `slide`): Hangabtrieb wirkt ab dieser Neigung (rad). */
  slideMinAngle: (12 * Math.PI) / 180,
  /** Trampolin: Sprungtaste gedrückt gibt diesen Faktor auf die Absprunggeschwindigkeit. */
  bounceHeldFactor: 1.3,
  /** Trampolin: Mindest-Aufprallgeschwindigkeit (m/s), damit es federt (kein Dauerzittern im Stand). */
  bounceMinImpact: 1.5,
  /** Wandrutschen: Fallgeschwindigkeit an der Wand höchstens dieser Anteil von `maxFallSpeed`. */
  wallSlideFactor: 0.35,
  /** Wandsprung: waagerechter Abstoß entlang der Wandnormale (m/s) und Aufwärtsimpuls (m/s). */
  wallJumpSpeed: 6.5,
  wallJumpUpSpeed: 8.8,
  /** Steuersperre nach dem Wandsprung (ms): die Eingabe lenkt nicht, damit man abgestoßen wird. */
  wallJumpLockMs: 150,
  /** Wand-Coyote (ms): so lange nach dem Wandkontakt geht der Wandsprung noch. */
  wallCoyoteMs: 100,
  /** Wandlauf: Zeitbudget (ms) je Luftphase, Steiggeschwindigkeit zu Beginn (m/s, nimmt mit dem Budget ab). */
  wallRunBudgetMs: 1200,
  wallRunUpSpeed: 4.5,
  /** Wandlauf: leichter Druck gegen die Wand (m/s), damit der Kontakt hält (Kontakt-Assist). */
  wallRunStickSpeed: 1.2,
  /** Hecht (#1762): waagerechtes Tempo (m/s) und Dauer (ms) der Hechtphase, in der die Steuerung gesperrt ist. */
  diveSpeed: 10,
  diveActiveMs: 250,
  /** Hecht am Boden: Aufwärtsimpuls (m/s); in der Luft hebt er die Aufwärtsgeschwindigkeit mindestens auf diesen Wert. */
  diveGroundUpSpeed: 4.2,
  diveAirUpSpeed: 2,
  /** Abklingzeit (ms) ab Beginn des Hechts, bis der nächste möglich ist. */
  diveCooldownMs: 600,
  /** Erholung (ms) nach der Hechtphase: die Steuerung wirkt nur mit diesem Anteil. */
  diveRecoverMs: 200,
  diveRecoverControl: 0.25,
  /** Stolpern (#1763, M4): so viel Steuerung bleibt in der Stolperphase (Anteil der Beschleunigung); Sprung und Hecht sind gesperrt. */
  staggerControl: 0.3,
  /** Kante greifen: Kantenoberkante muss `ledgeMinReach` bis `ledgeMaxReach` (m) über den Füßen liegen (Hüfte bis Hand über dem Kopf). */
  ledgeMinReach: 0.4,
  ledgeMaxReach: 1.3,
  /** Greifen nur beim Fallen: Aufwärtsgeschwindigkeit höchstens so hoch (m/s). */
  ledgeMaxRiseSpeed: 0.5,
  /** Hängen: Fußpunkt liegt so tief (m) unter der Kantenoberkante, Abstand der Kapselachse zur Wand (m). */
  ledgeHangDrop: 1.2,
  ledgeHangGap: 0.06,
  /** Einrasttempo beim Greifen (m/s). */
  ledgeSnapSpeed: 12,
  /** Hängen: frühestens nach so vielen Schritten lässt die Rückwärtssteuerung los; nach `ledgeAutoSteps` zieht sich die Figur selbst hoch. */
  ledgeMinHangSteps: 6,
  ledgeAutoSteps: 30,
  /** Hochziehen: feste Dauer in Schritten (24 = 0,4 s). */
  ledgeMantleSteps: 24,
  /** Nach Loslassen oder Hochziehen: so lange (ms) wird keine Kante gegriffen. */
  ledgeRegrabMs: 400,
  /** Leiter: Steiggeschwindigkeit (m/s), Mindestausschlag zum Anfassen, Absprung (nach oben, von der Leiter weg) und Sperre (ms). */
  ladderSpeed: 3,
  ladderAttachAxis: 0.5,
  ladderJumpUpSpeed: 6.5,
  ladderJumpOutSpeed: 3.5,
  ladderRegrabMs: 300,
  /** Oben aus der Leiter heraus: kleiner Hüpfer auf die Kante (nach oben und zur Wand hin, m/s). */
  ladderTopHopUpSpeed: 5,
  ladderTopHopInSpeed: 2,
  /** Wasser (#1823): ab dieser Tiefe (m, Wasserspiegel über den Füßen) schwimmt die Figur, flacher watet sie normal. */
  waterWadeDepth: 0.45,
  /** Schwimmen: Füße schweben so tief (m) unter dem Spiegel; tiefer als `waterDiveDepth` ist es Tauchen (Rückkehr erst über `waterSurfaceDepth`). */
  waterFloatDepth: 1,
  waterDiveDepth: 1.25,
  waterSurfaceDepth: 1.05,
  /** Waagerechtes Tempo (m/s) beim Schwimmen, Schwimmen mit Sprint und Tauchen; Beschleunigung und Dämpfung (m/s²). */
  waterSwimSpeed: 2.6,
  waterSprintSpeed: 3.6,
  waterDiveSwimSpeed: 2.2,
  waterAccel: 12,
  waterDrag: 8,
  /** Senkrecht: Beschleunigung (m/s²), stärkere Bremsung beim Eintauchen mit Tempo, Federkraft zur Schwimmhöhe, höchste Auftauchgeschwindigkeit an der Oberfläche, Tempo beim Auf-/Abtauchen, sanfter Auftrieb beim Tauchen (alles m/s). */
  waterVerticalAccel: 14,
  waterImpactAccel: 60,
  waterBuoyGain: 6,
  waterRiseSpeed: 1.5,
  waterVerticalSpeed: 2.2,
  waterBuoyancySpeed: 0.5,
  /** Hüpfen aus dem Wasser (Sprung an der Oberfläche, m/s) und Sperre (ms), in der das Wasser nicht wieder fängt. */
  waterJumpSpeed: 9,
  waterRegrabMs: 350,
  /** Luftvorrat beim Tauchen (ms) und Auffüllen über Wasser (Vielfaches der Echtzeit). Nur ein Wert, ohne Folgen. */
  airMaxMs: 20000,
  airRefillFactor: 4,
  /** Gleiten: Sinkgeschwindigkeit (m/s), Bremse (m/s²), Vorwärtstempo mit und ohne Lenken (m/s), Beschleunigung (m/s²). */
  glideFallSpeed: 2.2,
  glideBrake: 40,
  glideSpeed: 6.5,
  glideMinSpeed: 3.5,
  glideAccel: 8,
  /**
   * Gleitschirm (`env.paraglider`): Er öffnet sich bei gehaltener Sprungtaste, sobald man fällt und mindestens so viele
   * Meter über dem Boden ist, und bleibt offen, solange die Taste gehalten wird. Loslassen klappt ihn ein (freier Fall),
   * erneutes Halten in genug Höhe öffnet ihn wieder. Sinken, Bremse (m/s²), Tempo mit und ohne Lenken, Beschleunigung.
   */
  paragliderMinHeight: 5,
  paragliderFallSpeed: 2.6,
  paragliderBrake: 70,
  paragliderSpeed: 9,
  paragliderMinSpeed: 5,
  paragliderAccel: 6,
  /** Fliegen in Auftriebszonen: Tempo (m/s), Beschleunigung und Dämpfung (m/s²), Steigen (Sprung gehalten), langsames Sinken, Sinkflug (Steuerung zurück) (m/s), senkrechte Beschleunigung (m/s²). */
  flySpeed: 5.5,
  flyAccel: 10,
  flyDrag: 3,
  flyUpSpeed: 4,
  flySinkSpeed: 1.2,
  flyDownSpeed: 3,
  flyVerticalAccel: 14,
  /** Ducken (#1831): Tempo (m/s) in Hockstellung (auch Kriechen) und halbe Höhe des Mittelstücks der Kapsel (Gesamthöhe 0,8 m statt 1,4 m). */
  crouchSpeed: 2,
  crouchHalfHeight: 0.12,
  /** Rolle: Dauer (ms), Tempo zu Beginn und am Ende (m/s), Mindesttempo für die Sprint-Rolle und Puffer (ms): Duck-Taste so kurz vor der Landung gehalten löst die Rolle aus. */
  rollMs: 700,
  rollSpeed: 7,
  rollEndSpeed: 3,
  rollMinSpeed: 4.8,
  rollBufferMs: 200,
  /** Doppelsprung (nur mit `env.doubleJump`): Absprunggeschwindigkeit (m/s) und Dauer (ms) der Doppelsprung-Bewegung. */
  doubleJumpSpeed: 8.2,
  doubleJumpClipMs: 600,
  /** Hangeln: Tempo (m/s) seitlich an der Kante. */
  ledgeShimmySpeed: 1.6,
  snapToGroundDistance: 0.25,
  controllerOffset: 0.01,
} as const;

export type CharacterPhysicsConfig = {
  -readonly [K in keyof typeof PRECISE_CONFIG]: number;
};

export type CharacterProfileId = 'precise' | 'soft';

/** Profil „weich“: weniger Luftkontrolle, mehr Trägheit und Nachrutschen am Boden. */
const SOFT_CONFIG: CharacterPhysicsConfig = {
  ...PRECISE_CONFIG,
  groundAccel: 14,
  groundDecel: 9,
  airAccel: 7,
  airDecel: 1.5,
};

/** Wählbare Bewegungsprofile; `precise` ist der Standard und entspricht `DEFAULT_CHARACTER_CONFIG`. */
export const CHARACTER_PROFILES: Readonly<Record<CharacterProfileId, CharacterPhysicsConfig>> = {
  precise: { ...PRECISE_CONFIG },
  soft: SOFT_CONFIG,
};

export const DEFAULT_CHARACTER_PROFILE: CharacterProfileId = 'precise';

/** Liest eine Profilkennung aus Leveldaten; Unbekanntes ergibt das Standardprofil. */
export function parseCharacterProfile(value: unknown): CharacterProfileId {
  return value === 'soft' || value === 'precise' ? value : DEFAULT_CHARACTER_PROFILE;
}

/** Vollständige Konfiguration eines Profils (Kopie, frei anpassbar). */
export function characterConfigFor(profile: CharacterProfileId | undefined): CharacterPhysicsConfig {
  return { ...CHARACTER_PROFILES[parseCharacterProfile(profile)] };
}

/** Standardkonfiguration = Profil `precise`. */
export const DEFAULT_CHARACTER_CONFIG = PRECISE_CONFIG;

/** Reibungsfaktor für Eis (Faktor auf Boden-Beschleunigen und -Bremsen). */
export const ICE_FRICTION = 0.15;
/** Förderband und Rutsche: größte erlaubte Bandgeschwindigkeit (m/s) bzw. Hangabtrieb-Faktor. */
export const SURFACE_CONVEYOR_MAX = 12;
export const SURFACE_SLIDE_MAX = 4;

/**
 * Oberflächen-Eigenschaften eines Colliders (Materialtags, #1760). Alle Felder sind optional;
 * ohne Angabe verhält sich der Boden wie bisher.
 */
export interface SurfaceProps {
  /** Faktor auf Boden-Beschleunigung und -Bremsen (1 = normal, Eis ≈ 0,15). */
  friction?: number;
  /** Förderband: Zielgeschwindigkeit `[vx, vz]` (m/s), die zur Bewegung addiert wird, solange die Figur darauf steht. */
  conveyor?: readonly [number, number];
  /** Trampolin: Absprunggeschwindigkeit (m/s) beim Aufprall von oben. */
  bounce?: number;
  /** Rutsche: Faktor auf den Hangabtrieb (1 = Erdanziehung entlang der Neigung), ab `slideMinAngle`. */
  slide?: number;
}

/** Wandkontakt der Figur im letzten Schritt (aus Kontaktnormalen oder Shape-Cast, Normale mit |y| < 0,3). */
export interface WallContact {
  /** Waagerechte Normale der Wand, zeigt von der Wand weg zur Figur. */
  normal: Vec3;
  /** Tag `wallRun`: an dieser Wand ist Wandlauf erlaubt. */
  run?: boolean;
  /** Tag `noWallJump`: an dieser Wand gibt es weder Rutschen noch Wandsprung noch Wandlauf. */
  noJump?: boolean;
  /** Tag `noLedge`: an dieser Wand wird keine Kante gegriffen. */
  noLedge?: boolean;
}

/** Wandkontakt zählt nur bei fast senkrechter Fläche (|ny| unter dieser Schwelle). */
export const WALL_MAX_NORMAL_Y = 0.3;

/** Macht aus einer Kontaktnormalen einen Wandkontakt; `null`, wenn die Fläche keine Wand ist. */
export function wallContactFromNormal(normal: Vec3, tags: { run?: boolean; noJump?: boolean; noLedge?: boolean } = {}): WallContact | null {
  const len = Math.hypot(normal[0], normal[1], normal[2]);
  if (!(len > 1e-6) || Math.abs(normal[1] / len) >= WALL_MAX_NORMAL_Y) return null;
  const h = Math.hypot(normal[0], normal[2]);
  if (h < 1e-6) return null;
  return {
    normal: [normal[0] / h, 0, normal[2] / h],
    ...(tags.run ? { run: true } : {}),
    ...(tags.noJump ? { noJump: true } : {}),
    ...(tags.noLedge ? { noLedge: true } : {}),
  };
}

/** Was der Boden unter der Figur und die Luft um sie herum im nächsten Schritt bewirken. */
export interface CharacterEnvironment {
  /** Oberfläche des Bodens, auf dem die Figur im letzten Schritt stand (`null` in der Luft). */
  surface?: SurfaceProps | null;
  /** Normale des Bodens (für Hangabtrieb). */
  groundNormal?: Vec3 | null;
  /** Summe der Windbeschleunigungen (m/s²) aller Zonen, in denen die Figur steht. */
  wind?: Vec3 | null;
  /** Wand, an der die Figur im letzten Schritt (in der Luft) anlag (`null`/fehlt = keine). */
  wall?: WallContact | null;
  /** Greifbare Kante vor der Figur (nur in der Luft und fallend ermittelt; `null`/fehlt = keine). */
  ledge?: LedgeContact | null;
  /** Leiter-Zone, in der die Figur steht (`null`/fehlt = keine). */
  ladder?: LadderContact | null;
  /** Wasserzone, in der die Figur steht (`null`/fehlt = keine; #1823). */
  water?: WaterContact | null;
  /** Gleiter erlaubt (Gleitzone oder Fähigkeit); gleiten nur in der Luft mit gehaltener Sprungtaste (#1823). */
  glide?: boolean | null;
  /** Gleitschirm dabei: Höhe der Füße über dem Boden in Metern (`Infinity` = nichts darunter); fehlt oder `null` = kein Schirm. */
  paraglider?: number | null;
  /** Auftriebszone (Aufwind-Röhre, Wolkenreich): schweben und fliegen (#1823). */
  fly?: boolean | null;
  /** Doppelsprung erlaubt (Fähigkeit, Standard aus; #1831): ein zweiter Sprung in der Luft je Luftphase. */
  doubleJump?: boolean | null;
  /** Über der geduckten Figur ist kein Platz zum Aufstehen (aus der Physik, #1831): sie bleibt geduckt. */
  lowCeiling?: boolean | null;
}

/** Wasserzone (Sensor `trigger_water_*`, #1823): `surfaceY` ist die Höhe des Wasserspiegels (Welt-y). */
export interface WaterContact {
  surfaceY: number;
}

/**
 * Greifbare Kante (#1762, M3): Die Physik hat vor der Figur eine Wand mit begehbarer Oberseite gefunden.
 * Reine Entscheidung (Höhenfenster, Fallen, Sperre) fällt in `stepCharacterVelocity`.
 */
export interface LedgeContact {
  /** Waagerechte Wandnormale, zeigt von der Wand zur Figur. */
  normal: Vec3;
  /** Höhe der begehbaren Oberseite (Welt-y). */
  top: number;
  /** Abstand der Kapselachse zur Wandfläche (m, waagerecht). */
  dist: number;
}

/** Leiter-Zone (Sensor `trigger_ladder_*`): `normal` zeigt waagerecht von der Leiterwand weg (fehlt = Seil/Ranke ohne Wand). */
export interface LadderContact {
  normal?: Vec3;
}

/** Begrenzt Oberflächenwerte auf sinnvolle Bereiche; Unbrauchbares entfällt. */
export function sanitizeSurface(surface: SurfaceProps | null | undefined): SurfaceProps | null {
  if (!surface) return null;
  const out: SurfaceProps = {};
  if (typeof surface.friction === 'number' && Number.isFinite(surface.friction)) {
    out.friction = Math.max(0, Math.min(2, surface.friction));
  }
  const c = surface.conveyor;
  if (c && Number.isFinite(c[0]) && Number.isFinite(c[1])) {
    out.conveyor = [
      Math.max(-SURFACE_CONVEYOR_MAX, Math.min(SURFACE_CONVEYOR_MAX, c[0])),
      Math.max(-SURFACE_CONVEYOR_MAX, Math.min(SURFACE_CONVEYOR_MAX, c[1])),
    ];
  }
  if (typeof surface.bounce === 'number' && Number.isFinite(surface.bounce) && surface.bounce > 0) {
    out.bounce = Math.min(30, surface.bounce);
  }
  if (typeof surface.slide === 'number' && Number.isFinite(surface.slide) && surface.slide > 0) {
    out.slide = Math.min(SURFACE_SLIDE_MAX, surface.slide);
  }
  return Object.keys(out).length > 0 ? out : null;
}

/**
 * Hangabtrieb (waagerechter Anteil der Erdanziehung entlang der Bodenneigung) in m/s².
 * `normal` ist die nach oben zeigende Bodennormale; unter `minAngle` (rad) ist er 0.
 */
export function slopeSlideAccel(normal: Vec3, gravity: number, factor: number, minAngle: number): [number, number] {
  const len = Math.hypot(normal[0], normal[1], normal[2]);
  if (len < 1e-6 || !(factor > 0)) return [0, 0];
  const nx = normal[0] / len;
  const ny = normal[1] / len;
  const nz = normal[2] / len;
  if (ny <= 0 || Math.acos(Math.min(1, ny)) < minAngle) return [0, 0];
  return [gravity * ny * nx * factor, gravity * ny * nz * factor];
}

export type WorldSensorKind = 'goal' | 'checkpoint' | 'spring' | 'hazard' | 'gate' | 'collectible' | 'trigger' | 'wind' | 'ladder' | 'water' | 'glide' | 'fly';

export interface WorldSensorSpec {
  id: string;
  kind: WorldSensorKind;
  position: Vec3;
  half: Vec3;
  yaw?: number;
  tag?: string;
  boost?: number;
  /** Nur `kind: 'wind'`: Beschleunigung (m/s²), die im Volumen auf die Figur wirkt (Sensor löst kein Ereignis aus). */
  wind?: Vec3;
  /** Nur `kind: 'ladder'`: waagerechte Richtung von der Leiterwand weg (für Absprung und Hüpfer oben). */
  normal?: Vec3;
}

export interface WorldSensorEvent {
  sensorId: string;
  kind: WorldSensorKind;
  tag?: string;
  action?: 'respawn' | 'boost' | 'checkpoint' | 'trigger';
}

export interface WorldPlatformSpec {
  id: string;
  size: Vec3;
  start: Vec3;
  end: Vec3;
  speed: number;
  pauseSec?: number;
  phase?: number;
  /** Oberfläche der Plattform (z. B. Förderband); wirkt nur, solange die Figur darauf steht. */
  surface?: SurfaceProps;
  /** Eigene Lage als Funktion der gemeinsamen Zeit (Sekunden); ersetzt dann Hin-und-her (Schalter-Türen und Aufzüge, #2109). */
  positionAt?: (elapsedSec: number) => Vec3;
}

/** Wand-Tags eines Colliders (#1761): `run` = Wandlauf erlaubt, `noJump` = kein Rutschen, Wandsprung oder Wandlauf. */
export interface WallTags {
  run?: boolean;
  noJump?: boolean;
  /** Tag `noLedge`: an dieser Wand wird keine Kante gegriffen (#1762). */
  noLedge?: boolean;
}

export type WorldStaticColliderSpec =
  | { kind: 'cuboid'; id: string; position: Vec3; half: Vec3; yaw?: number; surface?: SurfaceProps; wall?: WallTags }
  | { kind: 'trimesh'; id: string; vertices: Float32Array; indices: Uint32Array; position?: Vec3; surface?: SurfaceProps; wall?: WallTags }
  /**
   * Höhenfeld (gewellter Boden, z. B. Mutschelland): `heights[ix + iz * (nx + 1)]` ist die Höhe (Welt-y) am Punkt
   * `(x0 + ix * step, z0 + iz * step)`; das Feld hat `nx × nz` Zellen. Ein einziger Collider, auch für ein ganzes Land.
   */
  | { kind: 'heightfield'; id: string; nx: number; nz: number; step: number; x0: number; z0: number; heights: Float32Array; surface?: SurfaceProps; wall?: WallTags };

export interface CharacterMoveInput {
  moveX: number;
  moveZ: number;
  jumpHeld: boolean;
  jumpPressed: boolean;
  sprintHeld?: boolean;
  /** Faktor auf Geh- und Renntempo, etwa auf festen Wegen; fehlt er, gilt 1. Ducken, Hecht und Schwimmen bleiben. */
  speedScale?: number;
  /** Flanke des Aktionsknopfes (#1762): Hecht, an der Kante/Leiter Loslassen. */
  actionPressed?: boolean;
  /** Senkrechte Steuerung für Leitern (-1 = zurück/ab, 1 = vor/auf), unabhängig von der Kamera (Stick vor/zurück). */
  climbAxis?: number;
  /** Duck-Taste gehalten (#1831): am Boden Ducken/Kriechen, im Sprint oder kurz vor der Landung die Rolle. Nicht Teil der Lauf-Aufzeichnung. */
  crouchHeld?: boolean;
}

export type WallMode = 'none' | 'slide' | 'run';

/** Zustand der Wand-Mechaniken (#1761). */
export interface WallMotion {
  /** Normale der zuletzt berührten Wand (von der Wand weg). */
  normal: Vec3;
  run: boolean;
  noJump: boolean;
  /** Restzeit (ms), in der ein Wandsprung noch möglich ist. */
  coyoteMs: number;
  /** Restzeit (ms) der Steuersperre nach einem Wandsprung. */
  lockMs: number;
  /** Verbleibendes Wandlauf-Budget (ms). */
  runMs: number;
  mode: WallMode;
}

export function createWallMotion(runBudgetMs: number = PRECISE_CONFIG.wallRunBudgetMs): WallMotion {
  return { normal: [0, 0, 0], run: false, noJump: false, coyoteMs: 0, lockMs: 0, runMs: runBudgetMs, mode: 'none' };
}

/** Hecht-Zustand (#1762, M3); `active` meldet einen laufenden Hecht (Basis für den Stoß in M4). */
export interface DiveMotion {
  /** `true`, solange die Hechtphase läuft (Steuerung gesperrt, Tempo fest). */
  active: boolean;
  /** Restzeit (ms) der Hechtphase. */
  activeMs: number;
  /** Restzeit (ms) der Erholung nach dem Hecht (eingeschränkte Steuerung). */
  recoverMs: number;
  /** Restzeit (ms) bis zum nächsten möglichen Hecht. */
  cooldownMs: number;
  /** Waagerechte Richtung des (letzten) Hechts bzw. Blickrichtung für den nächsten, normiert. */
  dir: [number, number];
}

export function createDiveMotion(): DiveMotion {
  return { active: false, activeMs: 0, recoverMs: 0, cooldownMs: 0, dir: [0, 1] };
}

/**
 * Stolpern nach einem Stoß (#1763, M4). Kein Schaden: nur kurz eingeschränkte Steuerung (`staggerMs`), danach eine
 * Erholung (`recoverMs`) mit voller Steuerung, in der kein weiterer Stoß wirkt (Unverwundbarkeit).
 */
export interface StaggerMotion {
  /** Restzeit (ms) der Stolperphase (Steuerung stark eingeschränkt). */
  staggerMs: number;
  /** Restzeit (ms) der Erholung (volle Steuerung, aber noch immun gegen Stöße). */
  recoverMs: number;
}

export function createStaggerMotion(): StaggerMotion {
  return { staggerMs: 0, recoverMs: 0 };
}

/** `true`, solange die Figur stolpert (Steuerung eingeschränkt). */
export function isStaggered(state: Pick<CharacterMotionState, 'stagger'>): boolean {
  return (state.stagger?.staggerMs ?? 0) > 0;
}

/** `true` in Stolperphase und Erholung: weitere Stöße wirken nicht. */
export function isPushImmune(state: Pick<CharacterMotionState, 'stagger'>): boolean {
  return (state.stagger?.staggerMs ?? 0) > 0 || (state.stagger?.recoverMs ?? 0) > 0;
}

/** Lässt die Stolperzeiten um `dtMs` ablaufen; `undefined`, wenn nichts mehr läuft (Feld entfällt dann). */
export function tickStagger(stagger: StaggerMotion | undefined, dtMs: number): StaggerMotion | undefined {
  if (!stagger) return undefined;
  let { staggerMs, recoverMs } = stagger;
  if (staggerMs > 0) {
    staggerMs = Math.max(0, staggerMs - dtMs);
    if (staggerMs < 1e-6) {
      staggerMs = 0;
    }
  } else {
    recoverMs = Math.max(0, recoverMs - dtMs);
  }
  if (staggerMs <= 0 && recoverMs <= 0) return undefined;
  return { staggerMs, recoverMs };
}

export type LedgeMode = 'none' | 'hang' | 'mantle';

/** Kanten-Zustand (#1762, M3): Hängen und Hochziehen in fester Schrittzahl. */
export interface LedgeMotion {
  mode: LedgeMode;
  /** Wandnormale (von der Wand weg). */
  normal: Vec3;
  /** Fußpunkt beim Hängen. */
  anchor: Vec3;
  /** Fußpunkt zu Beginn des Hochziehens und am Ende (auf der Kante). */
  from: Vec3;
  land: Vec3;
  /** Schritte im aktuellen Modus (Hängen bzw. Hochziehen). */
  steps: number;
  /** Restzeit (ms), in der keine Kante gegriffen wird. */
  cooldownMs: number;
  /** Hangeln (#1831): Tempo (m/s, vorzeichenbehaftet) entlang der Kante; fehlt, solange die Figur nicht seitlich hangelt. */
  shimmy?: number;
}

export function createLedgeMotion(): LedgeMotion {
  return { mode: 'none', normal: [0, 0, 0], anchor: [0, 0, 0], from: [0, 0, 0], land: [0, 0, 0], steps: 0, cooldownMs: 0 };
}

/** Leiter-Zustand (#1762, M3). */
export interface LadderMotion {
  /** `true`, solange die Figur an der Leiter hängt (keine Schwerkraft). */
  active: boolean;
  /** Richtung von der Leiterwand weg (waagerecht, kann `[0,0,0]` sein). */
  normal: Vec3;
  /** Restzeit (ms), in der die Leiter nicht wieder angefasst wird (nach Absprung/Loslassen). */
  cooldownMs: number;
}

export function createLadderMotion(): LadderMotion {
  return { active: false, normal: [0, 0, 0], cooldownMs: 0 };
}

/** Schwimm-Zustand (#1823): an der Oberfläche (`swim`) oder unter Wasser (`dive`; nicht der Hecht `DiveMotion`). */
export type SwimMode = 'none' | 'swim' | 'dive';

export interface SwimMotion {
  mode: SwimMode;
  /** Luftvorrat (ms, 0 bis `airMaxMs`); sinkt unter Wasser, füllt sich darüber. Nur ein Wert, keine Folgen für die Figur. */
  airMs: number;
  /** Restzeit (ms), in der das Wasser nach dem Herausspringen nicht wieder fängt. */
  cooldownMs: number;
}

/** Gleit-Zustand (#1823): `glide` = gleiten mit gehaltener Sprungtaste, `fly` = fliegen in einer Auftriebszone. */
export type GlideMode = 'none' | 'glide' | 'fly';

export interface GlideMotion {
  mode: GlideMode;
  /** Der Gleitschirm ist offen (nur mit `mode: 'glide'`). */
  chute?: boolean;
}

/**
 * Ducken, Kriechen und Rolle (#1831). `ducking` meldet die niedrige Haltung (Ducken, Kriechen, Rolle; die Kapsel ist
 * dann niedriger), `rollMs` die Restzeit der Rolle, `rollDir` ihre Richtung, `rollBufferMs` den Puffer: Duck-Taste in
 * der Luft gehalten löst bei der Landung eine Rolle aus. Das Feld fehlt, solange nichts davon gilt.
 */
export interface CrouchMotion {
  ducking: boolean;
  rollMs: number;
  rollDir: [number, number];
  rollBufferMs: number;
}

/** Doppelsprung (#1831): `used` = in dieser Luftphase schon gesprungen, `ms` = Restzeit der Doppelsprung-Bewegung. Fehlt am Boden und ohne Doppelsprung. */
export interface DoubleJumpMotion {
  used: boolean;
  ms: number;
}

/** `true`, wenn die Figur geduckt ist (Ducken, Kriechen oder Rolle). */
export function isDucking(state: Pick<CharacterMotionState, 'crouch'>): boolean {
  return state.crouch?.ducking === true;
}

/** `true`, solange eine Rolle läuft. */
export function isRolling(state: Pick<CharacterMotionState, 'crouch'>): boolean {
  return (state.crouch?.rollMs ?? 0) > 0;
}

/** `true`, wenn die Figur seitlich an der Kante hangelt. */
export function isShimmying(state: Pick<CharacterMotionState, 'ledge'>): boolean {
  return state.ledge?.mode === 'hang' && Math.abs(state.ledge.shimmy ?? 0) > 0;
}

/** `true`, wenn die Figur schwimmt (an der Oberfläche) oder taucht. */
export function isInWater(state: Pick<CharacterMotionState, 'swim'>): boolean {
  return !!state.swim && state.swim.mode !== 'none';
}

/** `true`, wenn der Gleitschirm jetzt offen ist: schon offen, oder die Figur ist hoch genug über dem Boden. */
function canopyOpens(prev: Pick<CharacterMotionState, 'glide'>, height: number | null | undefined, cfg: Pick<CharacterPhysicsConfig, 'paragliderMinHeight'>): boolean {
  return height !== null && height !== undefined && (prev.glide?.chute === true || height >= cfg.paragliderMinHeight);
}

/** `true`, wenn die Figur gleitet oder fliegt. */
export function isGliding(state: Pick<CharacterMotionState, 'glide'>): boolean {
  return !!state.glide && state.glide.mode !== 'none';
}

/** `true`, wenn die Figur gerade hechtet (Hechtphase läuft). */
export function isDiving(state: Pick<CharacterMotionState, 'dive'>): boolean {
  return state.dive?.active === true;
}

/** `true`, wenn die Figur an einer Kante hängt oder sich hochzieht. */
export function isOnLedge(state: Pick<CharacterMotionState, 'ledge'>): boolean {
  return !!state.ledge && state.ledge.mode !== 'none';
}

export interface CharacterMotionState {
  /** Fußpunkt der Figur im Weltkoordinatensystem. */
  pos: Vec3;
  vel: Vec3;
  grounded: boolean;
  coyoteMs: number;
  jumpBufferMs: number;
  jumpCutApplied: boolean;
  checkpoint: Vec3;
  standingPlatformId: string | null;
  /** Wand-Mechaniken (Rutschen, Wandsprung, Wandlauf); fehlt bei älteren Zuständen. */
  wall?: WallMotion;
  /** Hecht (#1762); fehlt bei älteren Zuständen. */
  dive?: DiveMotion;
  /** Kante (#1762); fehlt bei älteren Zuständen. */
  ledge?: LedgeMotion;
  /** Leiter (#1762); fehlt bei älteren Zuständen. */
  ladder?: LadderMotion;
  /** Stolpern nach einem Stoß (#1763); fehlt, solange die Figur nicht gestoßen wurde. */
  stagger?: StaggerMotion;
  /** Schwimmen und Tauchen (#1823); fehlt, solange die Figur nicht im Wasser war. */
  swim?: SwimMotion;
  /** Gleiten und Fliegen (#1823); fehlt, solange die Figur weder gleitet noch fliegt. */
  glide?: GlideMotion;
  /** Ducken, Kriechen, Rolle (#1831); fehlt, solange die Duck-Taste nie gedrückt wurde und keine Rolle läuft. */
  crouch?: CrouchMotion;
  /** Doppelsprung (#1831); fehlt am Boden und solange der Doppelsprung nicht erlaubt oder genutzt ist. */
  doubleJump?: DoubleJumpMotion;
}

const finite = (n: number | undefined, fallback = 0): number => (typeof n === 'number' && Number.isFinite(n) ? n : fallback);

function approach(current: number, target: number, maxDelta: number): number {
  if (current < target) return Math.min(target, current + maxDelta);
  if (current > target) return Math.max(target, current - maxDelta);
  return target;
}

export function createCharacterMotionState(spawn: Vec3 = [0, 0, 0]): CharacterMotionState {
  const s: Vec3 = [finite(spawn[0]), finite(spawn[1]), finite(spawn[2])];
  return {
    pos: [...s],
    vel: [0, 0, 0],
    grounded: false,
    coyoteMs: 0,
    jumpBufferMs: 0,
    jumpCutApplied: false,
    checkpoint: [...s],
    standingPlatformId: null,
    wall: createWallMotion(),
    dive: createDiveMotion(),
    ledge: createLedgeMotion(),
    ladder: createLadderMotion(),
  };
}

const normalize2 = (x: number, z: number): [number, number] | null => {
  const l = Math.hypot(x, z);
  return l > 1e-6 ? [x / l, z / l] : null;
};

/** Fußpunkt beim Hochziehen nach `steps` von `total` Schritten: erst senkrecht an der Wand hoch (60 %), dann auf die Kante. */
export function mantlePosition(ledge: Pick<LedgeMotion, 'from' | 'land'>, steps: number, total: number): Vec3 {
  const p = Math.max(0, Math.min(1, total > 0 ? steps / total : 1));
  const rise = Math.min(1, p / 0.6);
  const over = Math.max(0, Math.min(1, (p - 0.6) / 0.4));
  const { from, land } = ledge;
  return [from[0] + (land[0] - from[0]) * over, from[1] + (land[1] - from[1]) * rise, from[2] + (land[2] - from[2]) * over];
}

/** Legt Hang-Punkt und Landepunkt für eine gegriffene Kante fest (Fußpunkte). */
function planLedge(pos: Vec3, contact: LedgeContact, cfg: CharacterPhysicsConfig): LedgeMotion {
  const n = normalize2(contact.normal[0], contact.normal[2]) ?? [0, 1];
  const toWall = contact.dist - (cfg.radius + cfg.ledgeHangGap);
  const anchor: Vec3 = [pos[0] - n[0] * toWall, contact.top - cfg.ledgeHangDrop, pos[2] - n[1] * toWall];
  // Wandfläche liegt `dist` von der Achse entfernt; gelandet wird `radius + 0,2` hinter der Kante.
  const inward = contact.dist + cfg.radius + 0.2;
  const land: Vec3 = [pos[0] - n[0] * inward, contact.top + 0.03, pos[2] - n[1] * inward];
  return { mode: 'hang', normal: [n[0], 0, n[1]], anchor, from: [...anchor], land, steps: 0, cooldownMs: 0 };
}

/** Ergebnis eines festen Schritts der Bewegungsrechnung (vor der Kollisionsauflösung). */
export interface CharacterStepResult {
  state: CharacterMotionState;
  desiredDelta: Vec3;
  jumped: boolean;
  wallJumped: boolean;
  /** Ein Hecht hat in diesem Schritt begonnen (die Figur verlässt dabei ggf. den Boden). */
  dived: boolean;
  rideDelta: Vec3;
  /** Ein Doppelsprung hat in diesem Schritt begonnen (`jumped` ist dann ebenfalls gesetzt; #1831). */
  doubleJumped?: boolean;
}

const clamp1 = (n: number): number => Math.max(-1, Math.min(1, n));

/** Setzt die Hecht-Zeiten ohne aktiven Hecht fort (Abklingzeit und Erholung laufen weiter). */
function idleDive(dive: DiveMotion | undefined, dtMs: number): DiveMotion {
  const d = dive ?? createDiveMotion();
  return { active: false, activeMs: 0, recoverMs: Math.max(0, d.recoverMs - dtMs), cooldownMs: Math.max(0, d.cooldownMs - dtMs), dir: d.dir };
}

function clampLen(v: Vec3, max: number): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]);
  if (l <= max || l < 1e-9) return v;
  const k = max / l;
  return [v[0] * k, v[1] * k, v[2] * k];
}

const sub3 = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/**
 * Kante und Leiter (#1762, M3): Hängen, Hochziehen, Greifen, Leiter anfassen/steigen/verlassen.
 * Liefert `null`, wenn die Figur weder hängt noch klettert noch greift; dann läuft die normale Bewegung.
 */
function stepClimb(
  prev: CharacterMotionState,
  input: CharacterMoveInput,
  env: CharacterEnvironment,
  cfg: CharacterPhysicsConfig,
  safeDt: number,
  mx: number,
  mz: number,
): CharacterStepResult | null {
  const dtMs = safeDt * 1000;
  const ledgePrev = prev.ledge ?? createLedgeMotion();
  const ladderPrev = prev.ladder ?? createLadderMotion();
  const axis = clamp1(finite(input.climbAxis));
  const action = !!input.actionPressed;
  const jumpBufferMs = input.jumpPressed ? cfg.jumpBufferMs : Math.max(0, prev.jumpBufferMs - dtMs);
  const ledgeCool = Math.max(0, ledgePrev.cooldownMs - dtMs);
  const ladderCool = Math.max(0, ladderPrev.cooldownMs - dtMs);
  const dive = idleDive(prev.dive, dtMs);

  const out = (patch: Partial<CharacterMotionState>, delta: Vec3, jumped = false): CharacterStepResult => {
    const state: CharacterMotionState = {
      ...prev,
      pos: [...prev.pos],
      vel: [0, 0, 0],
      checkpoint: [...prev.checkpoint],
      jumpBufferMs,
      dive,
      ledge: { ...createLedgeMotion(), cooldownMs: ledgeCool },
      ladder: { ...createLadderMotion(), cooldownMs: ladderCool },
      ...patch,
    };
    // Schwimmen und Gleiten enden an Kante und Leiter; die Sperrzeit und der Luftvorrat laufen weiter.
    const swim = idleSwim(prev.swim, dtMs, cfg);
    if (swim) state.swim = swim;
    else delete state.swim;
    delete state.glide;
    // Kante und Leiter beenden Ducken, Rolle und Doppelsprung (ein neuer Griff gibt den Doppelsprung wieder frei).
    delete state.crouch;
    delete state.doubleJump;
    return { state, desiredDelta: delta, jumped, wallJumped: false, dived: false, rideDelta: [0, 0, 0] };
  };
  const airborne = { grounded: false, coyoteMs: 0, standingPlatformId: null } as const;

  // 1. An der Kante hängen oder sich hochziehen.
  if (ledgePrev.mode === 'hang') {
    // Hangeln (#1831): seitlicher Stick entlang der Kante verschiebt Haltepunkt und Landepunkt, solange die Physik hier
    // noch eine Kante meldet (`env.ledge`). Währenddessen zählt die Hängezeit nicht (kein Hochziehen von selbst).
    const tx = -ledgePrev.normal[2];
    const tz = ledgePrev.normal[0];
    const lateral = mx * tx + mz * tz;
    const shimmySign = env.ledge && Math.abs(lateral) > 0.3 ? Math.sign(lateral) : 0;
    const shimmySpeed = shimmySign * Math.min(1, Math.abs(lateral)) * cfg.ledgeShimmySpeed;
    const steps = shimmySign !== 0 ? ledgePrev.steps : ledgePrev.steps + 1;
    const away = mx * ledgePrev.normal[0] + mz * ledgePrev.normal[2];
    if (action || (steps >= cfg.ledgeMinHangSteps && away > 0.5)) {
      // Loslassen (Aktion oder Rückwärtssteuerung): fallen lassen, kurze Greifsperre.
      return out({ ...airborne, jumpBufferMs: 0, ledge: { ...createLedgeMotion(), cooldownMs: cfg.ledgeRegrabMs } }, [0, 0, 0]);
    }
    if (jumpBufferMs > 0 || steps >= cfg.ledgeAutoSteps) {
      const mantle: LedgeMotion = { ...ledgePrev, mode: 'mantle', from: [...prev.pos], steps: 1, cooldownMs: 0 };
      delete mantle.shimmy;
      const target = mantlePosition(mantle, 1, cfg.ledgeMantleSteps);
      return out({ ...airborne, jumpBufferMs: 0, ledge: mantle }, sub3(target, prev.pos));
    }
    if (shimmySign !== 0) {
      const shift = shimmySpeed * safeDt;
      const move = (p: Vec3): Vec3 => [p[0] + tx * shift, p[1], p[2] + tz * shift];
      const ledge: LedgeMotion = { ...ledgePrev, steps, anchor: move(ledgePrev.anchor), land: move(ledgePrev.land), shimmy: shimmySpeed };
      return out({ ...airborne, ledge }, clampLen(sub3(ledge.anchor, prev.pos), cfg.ledgeSnapSpeed * safeDt));
    }
    const hold: LedgeMotion = { ...ledgePrev, steps };
    delete hold.shimmy;
    const delta = clampLen(sub3(ledgePrev.anchor, prev.pos), cfg.ledgeSnapSpeed * safeDt);
    return out({ ...airborne, ledge: hold }, delta);
  }
  if (ledgePrev.mode === 'mantle') {
    const steps = ledgePrev.steps + 1;
    const target = mantlePosition(ledgePrev, steps, cfg.ledgeMantleSteps);
    const done = steps >= cfg.ledgeMantleSteps;
    return out(
      { ...airborne, jumpBufferMs: 0, ledge: done ? { ...createLedgeMotion(), cooldownMs: cfg.ledgeRegrabMs } : { ...ledgePrev, steps } },
      sub3(target, prev.pos),
    );
  }

  // 2. Leiter anfassen (Zone, Steuerung vor/zurück) und an ihr klettern.
  let ladder: LadderMotion | null = ladderPrev.active ? ladderPrev : null;
  if (!ladder && env.ladder && ladderCool <= 0 && !input.jumpPressed && (axis >= cfg.ladderAttachAxis || (!prev.grounded && axis <= -cfg.ladderAttachAxis))) {
    const n = env.ladder.normal ? normalize2(env.ladder.normal[0], env.ladder.normal[2]) : null;
    ladder = { active: true, normal: n ? [n[0], 0, n[1]] : [0, 0, 0], cooldownMs: 0 };
  }
  if (ladder) {
    const n = ladder.normal;
    const off = { ...createLadderMotion(), cooldownMs: cfg.ladderRegrabMs };
    if (jumpBufferMs > 0) {
      // Absprung: kleiner Satz von der Leiter weg und nach oben.
      const vel: Vec3 = [n[0] * cfg.ladderJumpOutSpeed, cfg.ladderJumpUpSpeed - cfg.gravity * safeDt, n[2] * cfg.ladderJumpOutSpeed];
      return out({ vel, ...airborne, jumpBufferMs: 0, jumpCutApplied: false, ladder: off }, [vel[0] * safeDt, vel[1] * safeDt, vel[2] * safeDt], true);
    }
    if (action) return out({ ...airborne, ladder: off }, [0, 0, 0]);
    if (!env.ladder) {
      // Zone verlassen: oben mit einem Hüpfer auf die Kante, sonst einfach fallen.
      if (axis > 0.1) {
        const vel: Vec3 = [-n[0] * cfg.ladderTopHopInSpeed, cfg.ladderTopHopUpSpeed - cfg.gravity * safeDt, -n[2] * cfg.ladderTopHopInSpeed];
        return out({ vel, ...airborne, jumpCutApplied: true, ladder: { ...createLadderMotion(), cooldownMs: cfg.ladderRegrabMs } }, [vel[0] * safeDt, vel[1] * safeDt, vel[2] * safeDt]);
      }
      return out({ ...airborne, ladder: off }, [0, 0, 0]);
    }
    if (!(prev.grounded && axis < -0.1)) {
      const vy = Math.abs(axis) < 0.15 ? 0 : axis * cfg.ladderSpeed;
      const stay = prev.grounded && vy <= 0;
      return out(
        { vel: [0, vy, 0], grounded: stay, coyoteMs: 0, standingPlatformId: stay ? prev.standingPlatformId : null, jumpBufferMs: 0, jumpCutApplied: true, ladder: { ...ladder, cooldownMs: 0 } },
        [0, vy * safeDt, 0],
      );
    }
    // Unten angekommen und weiter nach unten gesteuert: absteigen und normal weiterlaufen.
  }

  // 3. Kante greifen: fallend, Kante im Höhenfenster, nicht von der Wand weg gesteuert.
  const contact = env.ledge;
  if (contact && !prev.grounded && ledgeCool <= 0 && prev.swim?.mode !== 'dive' && prev.vel[1] <= cfg.ledgeMaxRiseSpeed && Number.isFinite(contact.top) && Number.isFinite(contact.dist)) {
    const reach = contact.top - prev.pos[1];
    const away = mx * contact.normal[0] + mz * contact.normal[2];
    if (reach >= cfg.ledgeMinReach && reach <= cfg.ledgeMaxReach && away < 0.3) {
      const plan = planLedge(prev.pos, contact, cfg);
      const delta = clampLen(sub3(plan.anchor, prev.pos), cfg.ledgeSnapSpeed * safeDt);
      return out({ ...airborne, ledge: plan }, delta);
    }
  }
  return null;
}

/** Setzt Sperrzeit und Luftvorrat außerhalb des Wassers fort; `undefined`, wenn nichts mehr läuft (Feld entfällt dann). */
function idleSwim(swim: SwimMotion | undefined, dtMs: number, cfg: CharacterPhysicsConfig): SwimMotion | undefined {
  if (!swim) return undefined;
  const airMs = Math.min(cfg.airMaxMs, finite(swim.airMs, cfg.airMaxMs) + dtMs * cfg.airRefillFactor);
  const cooldownMs = Math.max(0, swim.cooldownMs - dtMs);
  if (cooldownMs <= 0 && airMs >= cfg.airMaxMs) return undefined;
  return { mode: 'none', airMs, cooldownMs };
}

/**
 * Schwimmen und Tauchen (#1823): In einer Wasserzone, die tiefer als `waterWadeDepth` reicht, hat die Figur keine
 * Schwerkraft. `swim`: Füße schweben `waterFloatDepth` unter dem Spiegel (Feder), Stick bewegt, Rückwärts-Stick
 * (`climbAxis` < 0) sinkt, Sprung hüpft heraus. `dive` (tiefer als `waterDiveDepth`): Sprungtaste oder Stick vor steigt,
 * Stick zurück sinkt, sonst trägt ein sanfter Auftrieb; Bewegung wird gedämpft. Liefert `null` außerhalb des Wassers.
 */
function stepWater(
  prev: CharacterMotionState,
  input: CharacterMoveInput,
  env: CharacterEnvironment,
  cfg: CharacterPhysicsConfig,
  safeDt: number,
  mx: number,
  mz: number,
): CharacterStepResult | null {
  const water = env.water;
  if (!water || !Number.isFinite(water.surfaceY)) return null;
  const dtMs = safeDt * 1000;
  const swimPrev = prev.swim;
  if (Math.max(0, (swimPrev?.cooldownMs ?? 0) - dtMs) > 0) return null;
  const depth = water.surfaceY - prev.pos[1];
  if (depth < cfg.waterWadeDepth) return null;

  const prevMode = swimPrev?.mode ?? 'none';
  const mode: 'swim' | 'dive' = prevMode === 'dive' ? (depth < cfg.waterSurfaceDepth ? 'swim' : 'dive') : depth > cfg.waterDiveDepth ? 'dive' : 'swim';
  const axis = clamp1(finite(input.climbAxis));
  const wantUp = !!input.jumpHeld || axis > 0.3;
  const wantDown = axis < -0.3 && !wantUp;
  const hasMove = Math.hypot(mx, mz) > 0.01;
  const pvx = finite(prev.vel[0]);
  const pvy = finite(prev.vel[1]);
  const pvz = finite(prev.vel[2]);

  const hop = mode === 'swim' && !!input.jumpPressed;
  const baseSpeed = mode === 'dive' ? cfg.waterDiveSwimSpeed : input.sprintHeld ? cfg.waterSprintSpeed : cfg.waterSwimSpeed;
  const hAccel = (hasMove ? cfg.waterAccel : cfg.waterDrag) * safeDt;
  const vx = approach(pvx, mx * baseSpeed, hAccel);
  const vz = approach(pvz, mz * baseSpeed, hAccel);

  let vy: number;
  if (hop) {
    vy = cfg.waterJumpSpeed - cfg.gravity * safeDt;
  } else {
    let target: number;
    if (mode === 'swim') {
      target = wantDown
        ? -cfg.waterVerticalSpeed
        : Math.max(-cfg.waterRiseSpeed, Math.min(cfg.waterRiseSpeed, (water.surfaceY - cfg.waterFloatDepth - prev.pos[1]) * cfg.waterBuoyGain));
    } else {
      target = wantUp ? cfg.waterVerticalSpeed : wantDown ? -cfg.waterVerticalSpeed : cfg.waterBuoyancySpeed;
    }
    vy = approach(pvy, target, (Math.abs(pvy) > 3 ? cfg.waterImpactAccel : cfg.waterVerticalAccel) * safeDt);
  }

  const airPrev = finite(swimPrev?.airMs, cfg.airMaxMs);
  const airMs = mode === 'dive' ? Math.max(0, airPrev - dtMs) : Math.min(cfg.airMaxMs, airPrev + dtMs * cfg.airRefillFactor);
  const swim: SwimMotion = hop ? { mode: 'none', airMs, cooldownMs: cfg.waterRegrabMs } : { mode, airMs, cooldownMs: 0 };
  const vel: Vec3 = [vx, vy, vz];
  const state: CharacterMotionState = {
    ...prev,
    pos: [...prev.pos],
    vel,
    grounded: false,
    coyoteMs: 0,
    jumpBufferMs: 0,
    jumpCutApplied: !hop,
    checkpoint: [...prev.checkpoint],
    standingPlatformId: null,
    wall: createWallMotion(cfg.wallRunBudgetMs),
    dive: idleDive(prev.dive, dtMs),
    ledge: { ...createLedgeMotion(), cooldownMs: Math.max(0, (prev.ledge?.cooldownMs ?? 0) - dtMs) },
    ladder: { ...createLadderMotion(), cooldownMs: Math.max(0, (prev.ladder?.cooldownMs ?? 0) - dtMs) },
    swim,
  };
  delete state.glide;
  delete state.crouch;
  delete state.doubleJump;
  return { state, desiredDelta: [vx * safeDt, vy * safeDt, vz * safeDt], jumped: hop, wallJumped: false, dived: false, rideDelta: [0, 0, 0] };
}

/** Zwischenergebnis von Ducken, Kriechen und Rolle für einen Schritt (#1831). */
interface CrouchStep {
  ducking: boolean;
  rollMs: number;
  rollDir: [number, number];
  rollBufferMs: number;
}

/**
 * Ducken, Kriechen und Rolle (#1831), Entscheidung für einen Schritt. `null`, solange die Duck-Taste nie gedrückt wurde
 * (dann bleibt alles unverändert). Ducken nur am Boden, solange die Taste gehalten wird; die Rolle beginnt im Sprint
 * (Taste frisch gedrückt, Tempo ab `rollMinSpeed`) oder bei der Landung, wenn die Taste kurz davor in der Luft gehalten
 * wurde (Puffer `rollBufferMs`, nur in Bewegung). Unter einer niedrigen Decke (`env.lowCeiling`) bleibt die Figur geduckt.
 */
function planCrouch(
  prev: CharacterMotionState,
  input: CharacterMoveInput,
  env: CharacterEnvironment,
  cfg: CharacterPhysicsConfig,
  dtMs: number,
  moveDir: [number, number] | null,
  held: boolean,
): CrouchStep | null {
  const c = prev.crouch;
  if (!held && !c) return null;
  const grounded = prev.grounded;
  const vx = finite(prev.vel[0]);
  const vz = finite(prev.vel[2]);
  const hSpeed = Math.hypot(vx, vz);
  let rollMs = grounded ? Math.max(0, (c?.rollMs ?? 0) - dtMs) : 0;
  if (rollMs < 1e-6) rollMs = 0;
  let rollDir: [number, number] = c ? [c.rollDir[0], c.rollDir[1]] : [0, 1];
  let rollBufferMs = grounded ? (c?.rollBufferMs ?? 0) : held ? cfg.rollBufferMs : Math.max(0, (c?.rollBufferMs ?? 0) - dtMs);
  // Gegen eine Wand gerollt (kaum noch Tempo): die Rolle endet.
  if (rollMs > 0 && cfg.rollMs - rollMs > 100 && hSpeed < 1.5) rollMs = 0;
  if (grounded && rollMs <= 0) {
    const moving = moveDir !== null || hSpeed >= 1;
    const fromAir = rollBufferMs > 0 && moving;
    const sprintRoll = held && !!input.sprintHeld && hSpeed >= cfg.rollMinSpeed && !c?.ducking;
    if (fromAir || sprintRoll) {
      rollMs = cfg.rollMs;
      rollDir = moveDir ?? normalize2(vx, vz) ?? [prev.dive?.dir[0] ?? 0, prev.dive?.dir[1] ?? 1];
    }
  }
  if (grounded) rollBufferMs = 0;
  let ducking = rollMs > 0 || (held && grounded);
  if (!ducking && c?.ducking && env.lowCeiling) ducking = true;
  if (!ducking && rollMs <= 0 && rollBufferMs <= 0) return null;
  return { ducking, rollMs, rollDir, rollBufferMs };
}

/**
 * Berechnet die Zielgeschwindigkeit inkl. Coyote Time, Jump Buffering, variabler Sprunghöhe und Luftkontrolle.
 * Seit M3 (#1762) auch Hecht (`actionPressed`), Kante (hängen, hochziehen) und Leiter (`climbAxis`).
 */
export function stepCharacterVelocity(
  prev: CharacterMotionState,
  input: CharacterMoveInput,
  dt: number,
  config: Partial<CharacterPhysicsConfig> = {},
  env: CharacterEnvironment = {},
): CharacterStepResult {
  const cfg = { ...DEFAULT_CHARACTER_CONFIG, ...config };
  const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
  const dtMs = safeDt * 1000;

  let mx = Math.max(-1, Math.min(1, finite(input.moveX)));
  let mz = Math.max(-1, Math.min(1, finite(input.moveZ)));
  const moveLen = Math.hypot(mx, mz);
  if (moveLen > 1) {
    mx /= moveLen;
    mz /= moveLen;
  }

  // Stolpern (#1763): Zeiten ablaufen lassen; in der Stolperphase sind Sprung und Hecht gesperrt.
  const stagger = tickStagger(prev.stagger, dtMs);
  const staggered = (stagger?.staggerMs ?? 0) > 0;
  if (staggered && (input.jumpPressed || input.actionPressed)) input = { ...input, jumpPressed: false, actionPressed: false };

  const climbing = stepClimb(prev, input, env, cfg, safeDt, mx, mz);
  if (climbing) return stagger ? { ...climbing, state: { ...climbing.state, stagger } } : climbing;

  // Schwimmen und Tauchen (#1823): in einer Wasserzone gelten eigene Regeln statt Schwerkraft und Sprung.
  const swimming = stepWater(prev, input, env, cfg, safeDt, mx, mz);
  if (swimming) {
    if (stagger) swimming.state.stagger = stagger;
    else delete swimming.state.stagger;
    return swimming;
  }

  // Ducken, Kriechen und Rolle (#1831): ohne Duck-Taste und ohne früheren Zustand entfällt alles.
  const crouchStep = planCrouch(prev, input, env, cfg, dtMs, normalize2(mx, mz), !!input.crouchHeld && !staggered);
  const rolling = (crouchStep?.rollMs ?? 0) > 0;

  // Hecht (#1762): Zeiten fortschreiben. Die Hechtphase endet in einer Erholung mit eingeschränkter Steuerung.
  const divePrev = prev.dive ?? createDiveMotion();
  const dive: DiveMotion = { ...divePrev, dir: [...divePrev.dir], cooldownMs: Math.max(0, divePrev.cooldownMs - dtMs) };
  if (divePrev.activeMs > 0) {
    dive.activeMs = Math.max(0, divePrev.activeMs - dtMs);
    if (dive.activeMs < 1e-6) {
      dive.activeMs = 0;
      dive.recoverMs = cfg.diveRecoverMs;
    }
  } else {
    dive.recoverMs = Math.max(0, divePrev.recoverMs - dtMs);
  }
  const recovering = dive.activeMs <= 0 && dive.recoverMs > 0;

  const speedScale = Number.isFinite(input.speedScale) ? Math.max(0.5, Math.min(1.5, input.speedScale!)) : 1;
  const maxSpeed = crouchStep?.ducking && !rolling ? cfg.crouchSpeed : (input.sprintHeld && !staggered ? cfg.sprintSpeed : cfg.walkSpeed) * speedScale;
  const hasMove = moveLen > 0.01;
  if (hasMove) {
    const f = normalize2(mx, mz);
    if (f) dive.dir = f;
  }
  const surface = prev.grounded ? sanitizeSurface(env.surface) : null;
  const friction = surface?.friction ?? 1;
  const baseAccel = prev.grounded ? (hasMove ? cfg.groundAccel : cfg.groundDecel) * friction : hasMove ? cfg.airAccel : cfg.airDecel;
  const accel = (recovering ? baseAccel * cfg.diveRecoverControl : baseAccel) * (staggered ? cfg.staggerControl : 1);

  // Wand-Mechaniken (#1761): Zustand fortschreiben und Wandkontakt aufnehmen.
  const wallPrev = prev.wall ?? createWallMotion(cfg.wallRunBudgetMs);
  const wall: WallMotion = { ...wallPrev, lockMs: Math.max(0, wallPrev.lockMs - dtMs), mode: 'none' };
  // Steuersperre nach dem Wandsprung: die Eingabe lenkt nicht, der Abstoß bleibt erhalten.
  const locked = wallPrev.lockMs > 0 && !prev.grounded;
  if (prev.grounded) {
    wall.runMs = cfg.wallRunBudgetMs;
    wall.coyoteMs = 0;
    wall.lockMs = 0;
  } else if (env.wall && Number.isFinite(env.wall.normal[0]) && Number.isFinite(env.wall.normal[2])) {
    const nlen = Math.hypot(env.wall.normal[0], env.wall.normal[2]);
    if (nlen > 1e-6) {
      wall.normal = [env.wall.normal[0] / nlen, 0, env.wall.normal[2] / nlen];
      wall.noJump = !!env.wall.noJump;
      wall.run = !!env.wall.run && !wall.noJump;
      wall.coyoteMs = wall.noJump ? 0 : cfg.wallCoyoteMs;
    }
  } else {
    wall.coyoteMs = Math.max(0, wall.coyoteMs - dtMs);
  }

  let vx = locked ? finite(prev.vel[0]) : approach(finite(prev.vel[0]), mx * maxSpeed, accel * safeDt);
  let vz = locked ? finite(prev.vel[2]) : approach(finite(prev.vel[2]), mz * maxSpeed, accel * safeDt);

  // Rolle: feste Richtung, Tempo fällt von `rollSpeed` auf `rollEndSpeed`; die Steuerung lenkt nicht.
  if (crouchStep && rolling) {
    const p = 1 - crouchStep.rollMs / cfg.rollMs;
    const speed = cfg.rollSpeed + (cfg.rollEndSpeed - cfg.rollSpeed) * Math.max(0, Math.min(1, p));
    vx = crouchStep.rollDir[0] * speed;
    vz = crouchStep.rollDir[1] * speed;
  }

  // Rutsche: Hangabtrieb entlang der Neigung.
  if (surface?.slide && env.groundNormal) {
    const [ax, az] = slopeSlideAccel(env.groundNormal, cfg.gravity, surface.slide, cfg.slideMinAngle);
    vx += ax * safeDt;
    vz += az * safeDt;
  }
  // Wind wirkt als Beschleunigung im Volumen. Am Boden hält die Bodenbremse (`groundDecel`, 32 m/s²) dagegen:
  // ein spürbarer Schub am Boden braucht deutlich mehr (Richtwert 40 m/s²), in der Luft genügen 5–15.
  const wind = env.wind;
  if (wind) {
    vx += finite(wind[0]) * safeDt;
    vz += finite(wind[2]) * safeDt;
  }

  let coyoteMs = prev.grounded ? cfg.coyoteTimeMs : Math.max(0, prev.coyoteMs - dtMs);
  let jumpBufferMs = input.jumpPressed ? cfg.jumpBufferMs : Math.max(0, prev.jumpBufferMs - dtMs);
  let vy = finite(prev.vel[1]);
  let grounded = prev.grounded;
  let jumpCutApplied = prev.jumpCutApplied;
  let standingPlatformId = prev.standingPlatformId;
  let jumped = false;
  let wallJumped = false;
  let dived = false;
  let doubleJumped = false;
  // Doppelsprung (#1831): am Boden frei, in der Luft läuft die Restzeit der Bewegung ab.
  const djPrev = prev.doubleJump;
  const djUsedPrev = prev.grounded ? false : (djPrev?.used ?? false);
  const djMsPrev = prev.grounded ? 0 : Math.max(0, (djPrev?.ms ?? 0) - dtMs);

  // Hecht beginnen: Aktionsflanke, Abklingzeit vorbei, kein Hecht läuft.
  if (input.actionPressed && dive.cooldownMs <= 0 && dive.activeMs <= 0) {
    if (!hasMove) {
      const f = normalize2(finite(prev.vel[0]), finite(prev.vel[2]));
      if (f && Math.hypot(prev.vel[0], prev.vel[2]) > 0.5) dive.dir = f;
    }
    dive.activeMs = cfg.diveActiveMs;
    dive.recoverMs = 0;
    dive.cooldownMs = cfg.diveCooldownMs;
    dived = true;
    vy = grounded || coyoteMs > 0 ? cfg.diveGroundUpSpeed : Math.max(vy, cfg.diveAirUpSpeed);
    grounded = false;
    coyoteMs = 0;
    jumpBufferMs = 0;
    jumpCutApplied = true;
    standingPlatformId = null;
  }
  dive.active = dive.activeMs > 0;
  if (dive.active) {
    // Hechtphase: Tempo und Richtung fest, die Steuerung lenkt nicht.
    vx = dive.dir[0] * cfg.diveSpeed;
    vz = dive.dir[1] * cfg.diveSpeed;
  }

  if (jumpBufferMs > 0 && (grounded || coyoteMs > 0)) {
    vy = cfg.jumpSpeed;
    grounded = false;
    coyoteMs = 0;
    jumpBufferMs = 0;
    jumpCutApplied = false;
    standingPlatformId = null;
    jumped = true;
    // Vom Förderband abgesprungen: Bandtempo bleibt als Schwung erhalten.
    if (surface?.conveyor) {
      vx += surface.conveyor[0];
      vz += surface.conveyor[1];
    }
  } else if (jumpBufferMs > 0 && !grounded && coyoteMs <= 0 && wall.coyoteMs > 0 && !wall.noJump) {
    // Wandsprung: Abstoß entlang der Wandnormale plus Aufwärtsimpuls, kurze Steuersperre.
    vx = wall.normal[0] * cfg.wallJumpSpeed;
    vz = wall.normal[2] * cfg.wallJumpSpeed;
    vy = cfg.wallJumpUpSpeed;
    wall.coyoteMs = 0;
    wall.lockMs = cfg.wallJumpLockMs;
    jumpBufferMs = 0;
    jumpCutApplied = false;
    wallJumped = true;
    // Ein Wandsprung beendet den Hecht.
    if (dive.active) {
      dive.active = false;
      dive.activeMs = 0;
      dive.recoverMs = cfg.diveRecoverMs;
    }
  } else if (env.doubleJump && input.jumpPressed && !grounded && coyoteMs <= 0 && !djUsedPrev && !dive.active) {
    // Doppelsprung: ein zweiter Sprung in der Luft, nur als Fähigkeit; Wandsprung und Bodensprung gehen vor.
    vy = cfg.doubleJumpSpeed;
    jumpBufferMs = 0;
    jumpCutApplied = false;
    jumped = true;
    doubleJumped = true;
  } else if (!input.jumpHeld && vy > 0 && !jumpCutApplied) {
    vy *= cfg.jumpCutMultiplier;
    jumpCutApplied = true;
  }

  // Gleiten und Fliegen (#1823): nur in der Luft, nicht im Hecht, nicht nach Sprung oder Wandsprung dieses Schritts.
  let glideMode: GlideMode = 'none';
  let chute = false;
  const airFree = !grounded && !jumped && !wallJumped && !dive.active;
  if (airFree && env.fly) {
    glideMode = 'fly';
    const flyAxis = clamp1(finite(input.climbAxis));
    vx = approach(finite(prev.vel[0]), mx * cfg.flySpeed, (hasMove ? cfg.flyAccel : cfg.flyDrag) * safeDt);
    vz = approach(finite(prev.vel[2]), mz * cfg.flySpeed, (hasMove ? cfg.flyAccel : cfg.flyDrag) * safeDt);
    const target = input.jumpHeld ? cfg.flyUpSpeed : flyAxis < -0.3 ? -cfg.flyDownSpeed : -cfg.flySinkSpeed;
    vy = approach(vy, target, cfg.flyVerticalAccel * safeDt);
    jumpCutApplied = true;
  } else if (airFree && input.jumpHeld && vy <= 0 && !(wall.coyoteMs > 0 && !wall.noJump) && (env.glide || canopyOpens(prev, env.paraglider, cfg))) {
    glideMode = 'glide';
    chute = canopyOpens(prev, env.paraglider, cfg);
    // Steuerung nach vorn: gelenkt wird mit dem Stick, ohne Stick trägt die Figur in Blickrichtung weiter.
    const heading = hasMove ? ([mx, mz] as [number, number]) : dive.dir;
    const speed = hasMove ? (chute ? cfg.paragliderSpeed : cfg.glideSpeed) * Math.min(1, moveLen) : chute ? cfg.paragliderMinSpeed : cfg.glideMinSpeed;
    const accel = chute ? cfg.paragliderAccel : cfg.glideAccel;
    const hLen = Math.hypot(heading[0], heading[1]) || 1;
    vx = approach(finite(prev.vel[0]), (heading[0] / hLen) * speed, accel * safeDt);
    vz = approach(finite(prev.vel[2]), (heading[1] / hLen) * speed, accel * safeDt);
    jumpCutApplied = true;
  }

  if (glideMode === 'fly') {
    // Schwebend: keine Schwerkraft, `vy` folgt der Steuerung.
  } else {
    if (wind) vy += finite(wind[1]) * safeDt;
    vy = Math.max(-cfg.maxFallSpeed, vy - cfg.gravity * safeDt);
    const sink = chute ? cfg.paragliderFallSpeed : cfg.glideFallSpeed;
    if (glideMode === 'glide' && vy < -sink) vy = approach(vy, -sink, (chute ? cfg.paragliderBrake : cfg.glideBrake) * safeDt);
  }

  // Wandrutschen und Wandlauf: nur in der Luft, nahe an der Wand und gegen sie gesteuert.
  if (!grounded && !wallJumped && !locked && wall.coyoteMs > 0 && !wall.noJump && !dive.active && glideMode === 'none') {
    const towardWall = -(mx * wall.normal[0] + mz * wall.normal[2]);
    if (towardWall > 0.3) {
      if (wall.run && wall.runMs > 0) {
        wall.runMs = Math.max(0, wall.runMs - dtMs);
        vy = Math.max(vy, cfg.wallRunUpSpeed * (wall.runMs / cfg.wallRunBudgetMs));
        // Kontakt-Assist: leichter Druck gegen die Wand, damit der Kontakt hält.
        const vn = vx * wall.normal[0] + vz * wall.normal[2];
        if (vn > -cfg.wallRunStickSpeed) {
          vx -= (vn + cfg.wallRunStickSpeed) * wall.normal[0];
          vz -= (vn + cfg.wallRunStickSpeed) * wall.normal[2];
        }
        wall.mode = 'run';
      } else if (vy < 0) {
        vy = Math.max(vy, -cfg.maxFallSpeed * cfg.wallSlideFactor);
        wall.mode = 'slide';
      }
    }
  }

  // Förderband: Bandtempo wird zur Bewegung addiert, die Steuerung bleibt voll (nicht in `vel`).
  const rideDelta: Vec3 =
    surface?.conveyor && grounded && !jumped ? [surface.conveyor[0] * safeDt, 0, surface.conveyor[1] * safeDt] : [0, 0, 0];

  const desiredDelta: Vec3 = [vx * safeDt, vy * safeDt, vz * safeDt];
  const idleSwimState = idleSwim(prev.swim, dtMs, cfg);
  // Ducken, Kriechen, Rolle: Sprung, Hecht und Wandsprung beenden die Rolle und das Ducken (außer unter einer Decke).
  let crouchOut: CrouchMotion | undefined;
  if (crouchStep) {
    const launch = jumped || dived || wallJumped;
    const ducking = launch ? !!env.lowCeiling && crouchStep.ducking : crouchStep.ducking;
    const rollMs = launch ? 0 : crouchStep.rollMs;
    if (ducking || rollMs > 0 || crouchStep.rollBufferMs > 0) {
      crouchOut = { ducking, rollMs, rollDir: crouchStep.rollDir, rollBufferMs: crouchStep.rollBufferMs };
    }
  }
  const djUsed = doubleJumped || djUsedPrev;
  const djMs = doubleJumped ? cfg.doubleJumpClipMs : djMsPrev;
  return {
    state: {
      pos: [...prev.pos],
      vel: [vx, vy, vz],
      grounded,
      coyoteMs,
      jumpBufferMs,
      jumpCutApplied,
      checkpoint: [...prev.checkpoint],
      standingPlatformId,
      wall,
      dive,
      ledge: { ...createLedgeMotion(), cooldownMs: Math.max(0, (prev.ledge?.cooldownMs ?? 0) - dtMs) },
      ladder: { ...createLadderMotion(), cooldownMs: Math.max(0, (prev.ladder?.cooldownMs ?? 0) - dtMs) },
      ...(stagger ? { stagger } : {}),
      ...(idleSwimState ? { swim: idleSwimState } : {}),
      ...(glideMode !== 'none' ? { glide: { mode: glideMode, ...(chute ? { chute: true } : {}) } } : {}),
      ...(crouchOut ? { crouch: crouchOut } : {}),
      ...(djUsed || djMs > 0 ? { doubleJump: { used: djUsed, ms: djMs } } : {}),
    },
    desiredDelta,
    jumped,
    wallJumped,
    dived,
    rideDelta,
    ...(doubleJumped ? { doubleJumped: true } : {}),
  };
}

/**
 * Trampolin: Beim Aufprall von oben (`impactSpeed` = Fallgeschwindigkeit vor der Landung, m/s) auf eine
 * Oberfläche mit `bounce` springt die Figur ab; mit gedrückter Sprungtaste höher. Sonst unverändert.
 */
export function applyBounce(
  state: CharacterMotionState,
  surface: SurfaceProps | null | undefined,
  impactSpeed: number,
  jumpHeld: boolean,
  config: Partial<CharacterPhysicsConfig> = {},
): { state: CharacterMotionState; bounced: boolean } {
  const cfg = { ...DEFAULT_CHARACTER_CONFIG, ...config };
  const s = sanitizeSurface(surface);
  if (!s?.bounce || !state.grounded || !(impactSpeed >= cfg.bounceMinImpact)) return { state, bounced: false };
  const vy = jumpHeld ? s.bounce * cfg.bounceHeldFactor : s.bounce;
  return {
    state: {
      ...state,
      vel: [state.vel[0], vy, state.vel[2]],
      grounded: false,
      coyoteMs: 0,
      jumpCutApplied: true,
      standingPlatformId: null,
    },
    bounced: true,
  };
}

/** Gleicht die berechnete Geschwindigkeit nach der Rapier-Kollisionsauflösung ab. */
export function finishCharacterMotion(
  preState: CharacterMotionState,
  actualPos: Vec3,
  actualDelta: Vec3,
  computedGrounded: boolean,
  jumped: boolean,
  dt: number,
  standingPlatformId: string | null = null,
  coyoteTimeMs = COYOTE_TIME_MS,
  platformDelta: Vec3 = [0, 0, 0],
): CharacterMotionState {
  const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0;
  let [vx, vy, vz] = preState.vel;

  if (computedGrounded && !jumped && vy <= 0) {
    vy = 0;
  } else if (safeDt > 0 && vy > 0.5 && actualDelta[1] - platformDelta[1] < vy * safeDt * 0.25) {
    // Deckenkontakt: Aufwärtsbewegung beenden.
    vy = 0;
  }

  const climbingStepOrSlope = safeDt > 0 && actualDelta[1] - platformDelta[1] > 1e-3;
  if (safeDt > 0 && !climbingStepOrSlope) {
    const expX = vx * safeDt;
    const actX = actualDelta[0] - platformDelta[0];
    if (Math.abs(expX) > 1e-4 && Math.abs(actX) < Math.abs(expX) * 0.25 && Math.sign(actX || 0) !== Math.sign(expX) * -1) {
      vx = Math.abs(actX) < 1e-5 ? 0 : actX / safeDt;
    } else if (Math.abs(expX) > 1e-4 && Math.abs(actX) < 1e-5) {
      vx = 0;
    }

    const expZ = vz * safeDt;
    const actZ = actualDelta[2] - platformDelta[2];
    if (Math.abs(expZ) > 1e-4 && Math.abs(actZ) < Math.abs(expZ) * 0.25 && Math.sign(actZ || 0) !== Math.sign(expZ) * -1) {
      vz = Math.abs(actZ) < 1e-5 ? 0 : actZ / safeDt;
    } else if (Math.abs(expZ) > 1e-4 && Math.abs(actZ) < 1e-5) {
      vz = 0;
    }
  }

  // Hecht: an einer Wand angestoßen (kaum noch Tempo) endet die Hechtphase.
  let dive = preState.dive;
  if (dive?.active && Math.hypot(vx, vz) < PRECISE_CONFIG.diveSpeed * 0.5) {
    dive = { ...dive, active: false, activeMs: 0, recoverMs: PRECISE_CONFIG.diveRecoverMs };
  }
  // Hängen und Hochziehen führt die Rechnung selbst (kein Boden, keine Eigengeschwindigkeit).
  if (isOnLedge(preState)) {
    // Hangeln (#1831): Stößt die Figur seitlich an, folgt der Haltepunkt ihr (sonst liefe er davon).
    let ledge = preState.ledge;
    if (ledge && ledge.mode === 'hang' && ledge.shimmy) {
      const shift = (actualPos[0] - ledge.anchor[0]) * -ledge.normal[2] + (actualPos[2] - ledge.anchor[2]) * ledge.normal[0];
      const tx = -ledge.normal[2] * shift;
      const tz = ledge.normal[0] * shift;
      ledge = {
        ...ledge,
        anchor: [ledge.anchor[0] + tx, ledge.anchor[1], ledge.anchor[2] + tz],
        land: [ledge.land[0] + tx, ledge.land[1], ledge.land[2] + tz],
      };
    }
    return {
      ...preState,
      ...(ledge ? { ledge } : {}),
      pos: [actualPos[0], actualPos[1], actualPos[2]],
      vel: [0, 0, 0],
      grounded: false,
      coyoteMs: 0,
      standingPlatformId: null,
    };
  }
  // An der Leiter bestimmt die Steuerung die Höhe: steigend ist die Figur nie am Boden.
  const ladderUp = !!preState.ladder?.active && preState.vel[1] > 0.05;
  const grounded = jumped ? false : ladderUp ? false : computedGrounded;
  return {
    pos: [actualPos[0], actualPos[1], actualPos[2]],
    vel: [vx, vy, vz],
    grounded,
    coyoteMs: grounded ? coyoteTimeMs : preState.coyoteMs,
    jumpBufferMs: preState.jumpBufferMs,
    jumpCutApplied: grounded ? false : preState.jumpCutApplied,
    checkpoint: [...preState.checkpoint],
    standingPlatformId: grounded ? standingPlatformId : null,
    ...(preState.wall ? { wall: preState.wall } : {}),
    ...(dive ? { dive } : {}),
    ...(preState.ledge ? { ledge: preState.ledge } : {}),
    ...(preState.ladder ? { ladder: preState.ladder } : {}),
    ...(preState.stagger ? { stagger: preState.stagger } : {}),
    ...(preState.swim ? { swim: preState.swim } : {}),
    ...(preState.glide ? { glide: preState.glide } : {}),
    ...(preState.crouch ? { crouch: preState.crouch } : {}),
    ...(preState.doubleJump ? { doubleJump: preState.doubleJump } : {}),
  };
}

/** Deterministische Hin-und-her-Bewegung einer bewegten Plattform zwischen `start` und `end`. */
export function sampleMovingPlatform(spec: WorldPlatformSpec, elapsedSec: number): Vec3 {
  if (spec.positionAt) return spec.positionAt(finite(elapsedSec, 0));
  const dx = spec.end[0] - spec.start[0];
  const dy = spec.end[1] - spec.start[1];
  const dz = spec.end[2] - spec.start[2];
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-6 || !Number.isFinite(spec.speed) || spec.speed <= 0) {
    return [spec.start[0], spec.start[1], spec.start[2]];
  }
  const travelTime = dist / spec.speed;
  const pause = Math.max(0, finite(spec.pauseSec, 0));
  const halfCycle = travelTime + pause;
  const fullCycle = 2 * halfCycle;
  const rawTime = finite(elapsedSec, 0) + finite(spec.phase, 0) * fullCycle;
  const t = ((rawTime % fullCycle) + fullCycle) % fullCycle;

  let u = 0;
  if (t < travelTime) {
    u = t / travelTime;
  } else if (t < halfCycle) {
    u = 1;
  } else if (t < halfCycle + travelTime) {
    u = 1 - (t - halfCycle) / travelTime;
  } else {
    u = 0;
  }

  return [spec.start[0] + dx * u, spec.start[1] + dy * u, spec.start[2] + dz * u];
}

/** Wertet einen Sensor-Treffer nach Kinderregeln aus (kein Schaden/Tod, Rücksprung zum Checkpoint). */
export function applySensorOutcome(
  state: CharacterMotionState,
  sensor: Pick<WorldSensorSpec, 'id' | 'kind' | 'position' | 'tag' | 'boost'>,
  config: Partial<CharacterPhysicsConfig> = {},
): { state: CharacterMotionState; event: WorldSensorEvent } {
  const cfg = { ...DEFAULT_CHARACTER_CONFIG, ...config };
  const baseEvent = {
    sensorId: sensor.id,
    kind: sensor.kind,
    ...(sensor.tag ? { tag: sensor.tag } : {}),
  };

  switch (sensor.kind) {
    case 'checkpoint':
      return {
        state: {
          ...state,
          checkpoint: [sensor.position[0], sensor.position[1], sensor.position[2]],
        },
        event: { ...baseEvent, action: 'checkpoint' },
      };

    case 'spring':
      return {
        state: {
          ...state,
          vel: [state.vel[0], finite(sensor.boost, cfg.springBoostSpeed), state.vel[2]],
          grounded: false,
          coyoteMs: 0,
          jumpCutApplied: true,
          standingPlatformId: null,
        },
        event: { ...baseEvent, action: 'boost' },
      };

    case 'hazard': {
      const respawned: CharacterMotionState = {
          ...state,
          pos: [state.checkpoint[0], state.checkpoint[1], state.checkpoint[2]],
          vel: [0, 0, 0],
          grounded: false,
          coyoteMs: 0,
          jumpBufferMs: 0,
          jumpCutApplied: false,
          standingPlatformId: null,
          wall: createWallMotion(cfg.wallRunBudgetMs),
          dive: createDiveMotion(),
          ledge: createLedgeMotion(),
          ladder: createLadderMotion(),
      };
      delete respawned.swim;
      delete respawned.glide;
      delete respawned.crouch;
      delete respawned.doubleJump;
      return { state: respawned, event: { ...baseEvent, action: 'respawn' } };
    }

    default:
      return {
        state,
        event: { ...baseEvent, action: 'trigger' },
      };
  }
}
