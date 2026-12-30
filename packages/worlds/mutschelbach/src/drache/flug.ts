/*
 * Der eigene Drache: Flug mit Schwung, angelehnt an das „Skyriding“ (Drachenflug) aus World of Warcraft. Wer die Nase senkt,
 * wird schneller, wer sie hebt, tauscht Tempo gegen Höhe; waagerecht trägt der Schwung weit und klingt langsam ab. Dazu
 * sechs Ladungen „Kraft“ für Aufwind (nach oben) und Schwung (nach vorn), ein großer Wirbel mit eigener Abklingzeit und
 * Bremsen. Bei hohem Tempo („Himmelsrausch“) und dicht über dem Boden füllt sich die Kraft schneller.
 *
 * Reine Rechnung ohne three, React und DOM. Blickrichtung wie überall: 0 = +z; Neigung: positiv = Nase hoch.
 */

export const LADUNGEN = 6;
/** Höchsttempo (m/s); der Raum lässt für den Drachen bis `WORLD_DRAGON_MAX_SPEED` zu. */
export const TEMPO_MAX = 65;
/** Darunter trägt die Luft nicht mehr: Der Drache sackt durch und senkt die Nase. */
export const TEMPO_TRAGEN = 16;
/** Ab diesem Tempo füllt sich die Kraft schneller (Himmelsrausch). */
export const TEMPO_RAUSCH = 40;
/** So hoch darf geflogen werden: deutlich über den höchsten Gipfel (Mutschelhorn, 430 m). */
export const DECKE = 620;
/** So lange nach dem Abheben wird nicht gleich wieder gelandet. */
const STARTZEIT = 1.5;
/** Steiler als so (Höhe je Meter, rund 40°) kommt der Drache zu Fuß nicht hinauf. */
export const STEIGUNG_MAX = 0.84;
/** Schwere längs der Flugbahn (m/s²): etwas sanfter als echt, damit Höhe und Tempo gut spielbar sind. */
const SCHWERE = 20;
/** Widerstand: fest plus quadratisch. */
const REIBUNG = 0.4;
const LUFT = 0.0008;
/** Sinken im ruhigen Gleiten (m/s). */
const SINKEN = 0.7;
export const NEIGUNG_AUF = 1;
export const NEIGUNG_AB = -1.25;

/** Sekunden je Ladung: am Boden, im Himmelsrausch oder Tiefflug, sonst. */
const LADEN_BODEN = 1.5;
const LADEN_RAUSCH = 4;
const LADEN_LUFT = 10;
/** So dicht über dem Boden gilt es als Tiefflug. */
export const TIEFFLUG = 7;

export const WIRBEL_PAUSE = 25;
export const BREMS_PAUSE = 8;
const BREMS_DAUER = 2.5;

/** So hoch über der Unterkante liegt der Fußpunkt des Drachen mindestens in der Luft. */
const ABSTAND = 0.6;
/** Gemächliches Laufen am Boden (m/s). */
const LAUF = 12;
/** So weit sucht er beim Aufsetzen einen freien Fleck, wenn es genau unter ihm nicht geht (m). */
const AUSWEICHEN = [0, 2.5, 5] as const;

export interface Drache {
  x: number;
  y: number;
  z: number;
  /** Richtung, Neigung und Schräglage des Drachen. */
  yaw: number;
  neigung: number;
  rolle: number;
  /** Wohin gelenkt wird (Maus, Stick, Tasten). */
  zielYaw: number;
  zielNeigung: number;
  /** Tempo entlang der Blickrichtung (m/s). */
  tempo: number;
  /** Zusätzliches Steigen aus dem Aufwind (m/s), klingt ab. */
  auftrieb: number;
  luft: boolean;
  kraft: number;
  laden: number;
  wirbelPause: number;
  bremsPause: number;
  /** Restzeit des Bremsens. */
  bremst: number;
  /** Fortschritt der Rolle beim Wirbel (1 → 0). */
  wirbel: number;
  /** Zeit seit dem letzten Flügelschlag-Manöver (für die Bewegung). */
  schlag: number;
  /** Restzeit, in der nach dem Abheben nicht gelandet wird. */
  start: number;
}

export interface Lenkung {
  /** Änderung der Zielrichtung in diesem Schritt (Maus, Wischen, rechter Stick). */
  blickYaw: number;
  blickNeigung: number;
  /** Stick bzw. A/D: +1 = rechts. */
  seite: number;
  /** Stick bzw. W/S: +1 = vor (Nase runter). */
  vor: number;
  aufwind: boolean;
  schwung: boolean;
  wirbel: boolean;
  bremsen: boolean;
}

export const RUHIG: Lenkung = { blickYaw: 0, blickNeigung: 0, seite: 0, vor: 0, aufwind: false, schwung: false, wirbel: false, bremsen: false };

export interface Umgebung {
  /** Unterkante in der Luft: Gelände, Wasser und Dächer. */
  unter: (x: number, z: number) => number;
  /** Boden zum Aufsetzen und Laufen. */
  boden: (x: number, z: number) => number;
  /** Darf hier gelandet bzw. gelaufen werden? (Nicht im Wasser oder in Mauern.) */
  frei: (x: number, z: number) => boolean;
  /** Steigung des Geländes (Höhe je Meter) an dieser Stelle. */
  hang: (x: number, z: number) => number;
  /** Begehbare Welt: |x| und |z| höchstens so groß. */
  grenze: number;
  /** So weit reicht sie nach Süden (z), wenn weiter als `grenze`. */
  sued?: number;
  /** Der nächste Punkt innerhalb der natürlichen Ränder der Welt. */
  rand?: (x: number, z: number) => [number, number];
}

export type Ereignis = 'abgehoben' | 'gelandet' | 'aufwind' | 'schwung' | 'wirbel' | 'bremsen' | 'leer' | 'rempler' | 'rand';

export function neuerDrache(x: number, y: number, z: number, yaw: number, luft = false): Drache {
  return { x, y, z, yaw, neigung: 0, rolle: 0, zielYaw: yaw, zielNeigung: 0, tempo: luft ? 24 : 0, auftrieb: 0, luft, kraft: LADUNGEN, laden: 0, wirbelPause: 0, bremsPause: 0, bremst: 0, wirbel: 0, schlag: 10, start: 0 };
}

const klemm = (n: number, a: number, b: number): number => Math.max(a, Math.min(b, n));
const winkel = (n: number): number => Math.atan2(Math.sin(n), Math.cos(n));

export const rausch = (d: Drache): boolean => d.luft && d.tempo >= TEMPO_RAUSCH;

/** Wie steil das Gelände in diese Richtung über den Drachen hinaus ansteigt (höchstens 80 m voraus). */
function anstieg(u: Umgebung, d: Drache, yaw: number): number {
  return Math.max(...[10, 25, 50, 80].map((w) => (u.boden(d.x + Math.sin(yaw) * w, d.z + Math.cos(yaw) * w) - d.y) / w));
}

function abheben(d: Drache, u: Umgebung, aus: Ereignis[]): void {
  // Vor einer Bergflanke stößt er sich talwärts ab, statt am Hang zu schrammen.
  if (anstieg(u, d, d.yaw) > 0.25) {
    for (const dreh of [0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
      if (anstieg(u, d, d.yaw + dreh) <= 0.25) {
        d.yaw += dreh;
        d.zielYaw = d.yaw;
        break;
      }
    }
  }
  d.luft = true;
  d.tempo = Math.max(d.tempo, 32);
  d.auftrieb = 30;
  d.start = STARTZEIT;
  d.zielNeigung = 0.25;
  d.neigung = 0.25;
  d.schlag = 0;
  aus.push('abgehoben');
}

function kraefte(d: Drache, l: Lenkung, aus: Ereignis[]): void {
  if (l.aufwind) {
    if (d.kraft >= 1) {
      d.kraft -= 1;
      d.auftrieb = Math.max(d.auftrieb, 0) + 18;
      d.tempo = Math.min(TEMPO_MAX, d.tempo + 3);
      d.schlag = 0;
      aus.push('aufwind');
    } else aus.push('leer');
  }
  if (l.schwung) {
    if (d.kraft >= 1) {
      d.kraft -= 1;
      d.tempo = Math.min(TEMPO_MAX, d.tempo + 17);
      d.schlag = 0;
      aus.push('schwung');
    } else aus.push('leer');
  }
  if (l.wirbel && d.wirbelPause <= 0) {
    d.tempo = Math.min(TEMPO_MAX, d.tempo + 28);
    d.wirbelPause = WIRBEL_PAUSE;
    d.wirbel = 1;
    d.schlag = 0;
    aus.push('wirbel');
  }
  if (l.bremsen && d.bremsPause <= 0) {
    d.tempo *= 0.4;
    d.auftrieb = Math.max(d.auftrieb * 0.4, 0);
    d.bremst = BREMS_DAUER;
    d.bremsPause = BREMS_PAUSE;
    d.schlag = 0;
    aus.push('bremsen');
  }
}

function lenke(d: Drache, l: Lenkung, dt: number): void {
  d.zielYaw += l.blickYaw - l.seite * 1.9 * dt;
  // Die Zielrichtung läuft dem Drachen höchstens ein Stück voraus.
  d.zielYaw = d.yaw + klemm(winkel(d.zielYaw - d.yaw), -1.3, 1.3);
  d.zielNeigung = klemm(d.zielNeigung + l.blickNeigung - l.vor * 1.4 * dt, NEIGUNG_AB, NEIGUNG_AUF);
}

/** Zu Fuß nicht hinauf: eine Stufe oder Wand voraus, oder ein Hang, der steiler ist als `STEIGUNG_MAX` (auch schräg nicht). */
function zuSteil(u: Umgebung, d: Drache, x: number, z: number, richtung: number): boolean {
  const hier = d.y;
  if (u.boden(x + Math.sin(richtung) * 2, z + Math.cos(richtung) * 2) - hier > 2 * STEIGUNG_MAX) return true;
  const ziel = u.boden(x, z);
  if (ziel - hier > 1.2) return true;
  return ziel > hier + 1e-3 && u.hang(x, z) > STEIGUNG_MAX;
}

function amBoden(d: Drache, l: Lenkung, u: Umgebung, dt: number, aus: Ereignis[]): void {
  d.zielYaw += l.blickYaw;
  d.zielNeigung = 0;
  d.neigung = 0;
  d.rolle *= Math.exp(-dt * 8);
  const staerke = Math.min(1, Math.hypot(l.seite, l.vor));
  if (staerke > 0.1) {
    // Relativ zur Blickrichtung laufen, der Drache dreht sich dorthin.
    const richtung = d.zielYaw + Math.atan2(-l.seite, l.vor);
    d.yaw += winkel(richtung - d.yaw) * (1 - Math.exp(-dt * 8));
    d.tempo = LAUF * staerke;
    const x = klemm(d.x + Math.sin(richtung) * d.tempo * dt, -u.grenze, u.grenze);
    const z = klemm(d.z + Math.cos(richtung) * d.tempo * dt, -u.grenze, u.sued ?? u.grenze);
    const drinnen = u.rand?.(x, z) ?? [x, z];
    if (drinnen[0] === x && drinnen[1] === z && u.frei(x, z) && !zuSteil(u, d, x, z, richtung)) {
      d.x = x;
      d.z = z;
    } else d.tempo = 0;
  } else d.tempo = 0;
  d.y = u.boden(d.x, d.z);
  if (l.aufwind) abheben(d, u, aus);
}

/**
 * Wo er aufsetzen kann: unter sich oder dicht daneben auf freiem Boden auf etwa gleicher Höhe. Steil hinab geflogen,
 * setzt er nicht in einen Hang, auf dem er nicht laufen könnte.
 */
function landestelle(d: Drache, u: Umgebung): [number, number] | null {
  const hoch = u.boden(d.x, d.z);
  for (const weit of AUSWEICHEN) {
    for (let i = 0; i < (weit ? 8 : 1); i += 1) {
      const w = d.yaw + (i * Math.PI) / 4;
      const [x, z] = [d.x + Math.sin(w) * weit, d.z + Math.cos(w) * weit];
      const [rx, rz] = u.rand?.(x, z) ?? [x, z];
      if (rx !== x || rz !== z || Math.abs(x) > u.grenze || z < -u.grenze || z > (u.sued ?? u.grenze)) continue;
      if (u.frei(x, z) && u.hang(x, z) <= STEIGUNG_MAX && Math.abs(u.boden(x, z) - hoch) < 2.5) return [x, z];
    }
  }
  return null;
}

function inDerLuft(d: Drache, l: Lenkung, u: Umgebung, dt: number, aus: Ereignis[]): void {
  lenke(d, l, dt);
  kraefte(d, l, aus);

  const wende = 2.4 - (d.tempo / TEMPO_MAX) * 1.2;
  const dreh = klemm(winkel(d.zielYaw - d.yaw) * 4, -wende, wende);
  d.yaw += dreh * dt;
  d.neigung += klemm((d.zielNeigung - d.neigung) * 5, -2.2, 2.2) * dt;
  d.rolle += (klemm(-dreh * 0.45 * Math.min(1, d.tempo / 30), -0.85, 0.85) - d.rolle) * (1 - Math.exp(-dt * 5));

  // Höhe gegen Tempo: hinab schneller, hinauf langsamer.
  d.tempo += -SCHWERE * Math.sin(d.neigung) * dt - (REIBUNG + LUFT * d.tempo * d.tempo + Math.abs(dreh) * 1.2) * dt;
  d.tempo = klemm(d.tempo, d.bremst > 0 ? 4 : 8, TEMPO_MAX);
  let sinken = SINKEN;
  if (d.bremst > 0) sinken = 0.3;
  else if (d.tempo < TEMPO_TRAGEN) {
    const fehlt = TEMPO_TRAGEN - d.tempo;
    sinken += fehlt * 0.8;
    d.zielNeigung = Math.max(NEIGUNG_AB, Math.min(d.zielNeigung, d.zielNeigung - fehlt * 0.08 * dt));
  }

  const flach = Math.cos(d.neigung) * d.tempo;
  const altY = d.y;
  d.x += Math.sin(d.yaw) * flach * dt;
  d.z += Math.cos(d.yaw) * flach * dt;
  d.y += (Math.sin(d.neigung) * d.tempo + d.auftrieb - sinken) * dt;
  d.auftrieb *= Math.exp(-dt * 1.6);
  if (d.auftrieb < 0.2) d.auftrieb = 0;
  if (d.y > DECKE) {
    d.y = DECKE;
    d.neigung = Math.min(d.neigung, 0);
    d.zielNeigung = Math.min(d.zielNeigung, 0);
  }
  const sued = u.sued ?? u.grenze;
  if (Math.abs(d.x) > u.grenze || d.z < -u.grenze || d.z > sued) {
    d.x = klemm(d.x, -u.grenze, u.grenze);
    d.z = klemm(d.z, -u.grenze, sued);
    // Am Rand der Welt kehrt der Drache um.
    d.zielYaw = Math.atan2(-d.x, -d.z);
    d.yaw += winkel(d.zielYaw - d.yaw) * Math.min(1, dt * 6);
  }
  const [rx, rz] = u.rand?.(d.x, d.z) ?? [d.x, d.z];
  if (rx !== d.x || rz !== d.z) {
    // An Schlucht, Tafelbergen, Sandsturm und See dreht der Wind ihn um.
    d.zielYaw = Math.atan2(rx - d.x, rz - d.z);
    d.yaw = d.zielYaw;
    d.x = rx;
    d.z = rz;
    aus.push('rand');
  }

  const boden = u.boden(d.x, d.z);
  const sinkt = d.y < altY || d.neigung < 0;
  // Wer den Boden berührt, setzt auf. Nur wer im Himmelsrausch flach darüberstreift, fliegt weiter.
  const aufsetzen = d.neigung < -0.05 || d.tempo < TEMPO_RAUSCH;
  const stelle = d.start <= 0 && sinkt && aufsetzen && d.y <= boden + ABSTAND ? landestelle(d, u) : null;
  if (stelle) {
    d.luft = false;
    [d.x, d.z] = stelle;
    d.y = u.boden(d.x, d.z);
    d.rolle = 0;
    d.wirbel = 0;
    d.tempo = 0;
    d.auftrieb = 0;
    d.neigung = 0;
    d.zielNeigung = 0;
    d.bremst = 0;
    aus.push('gelandet');
    return;
  }
  const unter = Math.max(u.unter(d.x, d.z), boden) + ABSTAND;
  if (d.y < unter) {
    const stufe = unter - d.y;
    d.y = unter;
    // Flach über den Boden streifen kostet wenig, gegen eine Wand oder steil hinein deutlich mehr.
    if (stufe > 4 || d.neigung < -0.5) {
      d.tempo *= 0.65;
      d.auftrieb = Math.max(d.auftrieb, 8);
      aus.push('rempler');
    }
    d.neigung = Math.max(d.neigung, 0);
    d.zielNeigung = Math.max(d.zielNeigung, 0);
  }
}

/** Fliegt `dt` Sekunden weiter und meldet, was dabei passiert ist. */
export function schritt(d: Drache, l: Lenkung, u: Umgebung, dt: number): Ereignis[] {
  const aus: Ereignis[] = [];
  const teile = Math.max(1, Math.ceil(dt / (1 / 60)));
  const h = dt / teile;
  // Blickbewegung verteilt, Tastendrücke nur im ersten Teilschritt.
  const stetig: Lenkung = { ...l, blickYaw: l.blickYaw / teile, blickNeigung: l.blickNeigung / teile, aufwind: false, schwung: false, wirbel: false, bremsen: false };
  const erst: Lenkung = { ...stetig, aufwind: l.aufwind, schwung: l.schwung, wirbel: l.wirbel, bremsen: l.bremsen };
  for (let i = 0; i < teile; i += 1) {
    const e = i === 0 ? erst : stetig;
    if (d.luft) inDerLuft(d, e, u, h, aus);
    else amBoden(d, e, u, h, aus);
    d.wirbelPause = Math.max(0, d.wirbelPause - h);
    d.bremsPause = Math.max(0, d.bremsPause - h);
    d.bremst = Math.max(0, d.bremst - h);
    d.start = Math.max(0, d.start - h);
    d.wirbel = Math.max(0, d.wirbel - h / 0.7);
    d.schlag += h;
    if (d.kraft < LADUNGEN) {
      const dauer = !d.luft ? LADEN_BODEN : d.tempo >= TEMPO_RAUSCH || (d.tempo > 24 && d.y - u.boden(d.x, d.z) < TIEFFLUG) ? LADEN_RAUSCH : LADEN_LUFT;
      d.laden += h / dauer;
      if (d.laden >= 1) {
        d.laden = 0;
        d.kraft += 1;
      }
    } else d.laden = 0;
  }
  return aus;
}
