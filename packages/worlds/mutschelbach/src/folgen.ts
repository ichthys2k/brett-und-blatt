/*
 * Jemandem folgen: Die eigene Figur läuft oder fliegt von selbst hinter einer ausgewählten Person her. Gemerkt wird ihre
 * Spur, damit der Weg um Häuser und Berge herum derselbe ist wie ihrer. Reine Rechnung ohne three, React und DOM;
 * nichts wird gespeichert oder gesendet.
 */
import type { Drache, Umgebung } from './drache/flug';

export type Punkt = readonly [number, number, number];

/** Was wir von der Person wissen, der wir folgen. */
export interface Vorbild {
  pos: Punkt;
  yaw: number;
  /** Fliegt (Drache, Greif, Gleitschirm). */
  luft: boolean;
  /** Sitzt auf dem eigenen Drachen, auch am Boden. */
  drache: boolean;
}

export interface Spur {
  punkte: Punkt[];
  /** Wo das Vorbild zuletzt gesehen wurde. */
  vorbild: Punkt | null;
  /** So lange geht es zu Fuß nicht voran (Sekunden). */
  haengt: number;
  /** Kürzester Restweg bisher, um Festhängen zu erkennen. */
  rest: number;
}

/** So dicht hinter dem Vorbild bleibt die Figur stehen (m). */
export const ABSTAND_FUSS = 3;
/** Abstand im Flug entlang der Spur (m). */
export const ABSTAND_FLUG = 11;
/** Weiter als so geht es nicht zu Fuß, sondern mit dem Drachen. */
export const DRACHE_AB = 70;
/** Näher als so wird wieder abgestiegen, wenn das Vorbild zu Fuß ist. */
export const ABSTEIGEN_BIS = 14;
/** Weiter weg als so wird gesprungen wie bei einer Schnellreise. */
export const SPRUNG_AB = 500;
/** So weit kommt niemand zwischen zwei Lagen: Dann war es eine Schnellreise. */
const VERSETZT = 40;
/** Höchsttempo beim Hinterherfliegen (m/s), unter der Grenze des Raums. */
export const TEMPO_FOLGEN = 70;
/** Ab diesem Stillstand springt die Figur, ab dem nächsten wird sie versetzt (Sekunden). */
export const HAENGT_SPRINGEN = 0.8;
export const HAENGT_VERSETZEN = 3.5;

const abstand = (a: Punkt, b: Punkt): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const eben = (a: Punkt, b: Punkt): number => Math.hypot(a[0] - b[0], a[2] - b[2]);
const winkel = (n: number): number => Math.atan2(Math.sin(n), Math.cos(n));

export const neueSpur = (): Spur => ({ punkte: [], vorbild: null, haengt: 0, rest: Infinity });

/** Merkt sich die Lage des Vorbilds. `true`: Es ist versetzt worden, die alte Spur gilt nicht mehr. */
export function merke(spur: Spur, pos: Punkt): boolean {
  const vorher = spur.vorbild;
  spur.vorbild = [pos[0], pos[1], pos[2]];
  if (vorher && eben(vorher, pos) > VERSETZT) {
    spur.punkte = [];
    spur.rest = Infinity;
    return true;
  }
  const letzter = spur.punkte.at(-1);
  if (!letzter || abstand(letzter, pos) >= 0.8) spur.punkte.push(spur.vorbild);
  // Sehr lange Spuren werden vorn abgeschnitten.
  if (spur.punkte.length > 2000) spur.punkte.splice(0, spur.punkte.length - 2000);
  return false;
}

/** Restweg von `ich` über die Spur bis zum Vorbild. */
export function restweg(spur: Spur, ich: Punkt): number {
  let ort = ich;
  let weg = 0;
  for (const p of spur.punkte) {
    weg += abstand(ort, p);
    ort = p;
  }
  return spur.vorbild ? weg + abstand(ort, spur.vorbild) : weg;
}

/** Streicht Punkte, die schon erreicht sind; bei Abkürzungen alle davor. */
function kuerze(spur: Spur, ich: Punkt, nah: number): void {
  for (let i = spur.punkte.length - 1; i >= 0; i -= 1) {
    const p = spur.punkte[i]!;
    if (eben(ich, p) <= nah && Math.abs(ich[1] - p[1]) < 2.5) {
      spur.punkte.splice(0, i + 1);
      return;
    }
  }
}

export interface Schritt {
  /** Richtung in der Welt (Länge höchstens 1). */
  x: number;
  z: number;
  rennen: boolean;
  springen: boolean;
  /** Angekommen: hinter dem Vorbild stehen bleiben. */
  da: boolean;
  /** Seit so lange kein Fortschritt: versetzen. */
  versetzen: Punkt | null;
}

/** Ein Schritt zu Fuß. */
export function gehe(spur: Spur, ich: Punkt, dt: number): Schritt {
  const still: Schritt = { x: 0, z: 0, rennen: false, springen: false, da: true, versetzen: null };
  const ziel = spur.vorbild;
  if (!ziel) return still;
  if (eben(ich, ziel) <= ABSTAND_FUSS && Math.abs(ich[1] - ziel[1]) < 2) {
    spur.punkte = [];
    spur.haengt = 0;
    spur.rest = Infinity;
    return still;
  }
  kuerze(spur, ich, 1.1);
  const p = spur.punkte[0] ?? ziel;
  const dx = p[0] - ich[0];
  const dz = p[2] - ich[2];
  const d = Math.hypot(dx, dz) || 1;
  const rest = restweg(spur, ich);
  if (rest < spur.rest - 0.4) {
    spur.rest = rest;
    spur.haengt = 0;
  } else spur.haengt += dt;
  const versetzen = spur.haengt >= HAENGT_VERSETZEN ? (spur.punkte[Math.min(spur.punkte.length - 1, 6)] ?? ziel) : null;
  if (versetzen) {
    spur.haengt = 0;
    spur.rest = Infinity;
  }
  return {
    x: dx / d,
    z: dz / d,
    rennen: rest > 6,
    springen: (p[1] - ich[1] > 0.6 && d < 2.5) || spur.haengt > HAENGT_SPRINGEN,
    da: false,
    versetzen,
  };
}

/** Liegt das Vorbild in der Luft weit voraus, springt der Drache ein Stück entlang der Spur nach. */
export function aufholen(spur: Spur, d: Drache, ab = 200, bis = 50): boolean {
  if (restweg(spur, [d.x, d.y, d.z]) <= ab) return false;
  while (spur.punkte.length > 1 && restweg(spur, spur.punkte[0]!) > bis) spur.punkte.shift();
  const p = spur.punkte.shift();
  if (!p) return false;
  [d.x, d.y, d.z] = p;
  return true;
}

/**
 * Fliegt `dt` Sekunden hinter dem Vorbild her und ändert den Drachen `d`: in der Luft entlang der Spur mit Abstand, sonst
 * daneben landen. `true`, wenn er in diesem Schritt aufgesetzt hat.
 */
export function fliege(spur: Spur, d: Drache, vorbild: Vorbild, u: Umgebung, dt: number): boolean {
  if (dt <= 0) return false;
  const ich: Punkt = [d.x, d.y, d.z];
  const nahEben = eben(ich, vorbild.pos);
  const soll = vorbild.luft ? ABSTAND_FLUG : ABSTAND_FUSS + 1.5;
  kuerze(spur, ich, Math.max(3, d.tempo * dt * 2));
  const rest = restweg(spur, ich);
  const boden = u.boden(d.x, d.z);
  const warLuft = d.luft;
  d.wirbel = Math.max(0, d.wirbel - dt / 0.7);
  d.schlag += dt;
  d.auftrieb = 0;
  d.bremst = 0;

  // Gelandet wird, sobald das Vorbild am Boden und nah ist.
  if (!vorbild.luft && nahEben <= soll + 2 && d.y - boden < 3) {
    d.luft = false;
    d.y = boden;
    d.tempo = 0;
    d.neigung = 0;
    d.zielNeigung = 0;
    d.rolle *= Math.exp(-dt * 8);
    d.zielYaw = d.yaw;
    return warLuft;
  }

  const hoch = vorbild.luft || d.luft || nahEben > DRACHE_AB / 2;
  // Höchstens so schnell, dass der Abstand nicht überschossen wird; am Boden gemächlich.
  const tempo = Math.min(hoch ? TEMPO_FOLGEN : 12, Math.max(0, rest - soll) * 1.6);
  let weg = tempo * dt;
  let x = d.x;
  let y = d.y;
  let z = d.z;
  const ziele = [...spur.punkte, vorbild.pos];
  for (const p of ziele) {
    if (weg <= 0) break;
    const l = Math.hypot(p[0] - x, p[1] - y, p[2] - z);
    if (l < 1e-6) continue;
    const t = Math.min(1, weg / l);
    x += (p[0] - x) * t;
    y += (p[1] - y) * t;
    z += (p[2] - z) * t;
    weg -= l * t;
  }
  const dx = x - d.x;
  const dz = z - d.z;
  const flach = Math.hypot(dx, dz);
  const richtung = flach > 0.02 ? Math.atan2(dx, dz) : vorbild.luft ? vorbild.yaw : d.yaw;
  const dreh = winkel(richtung - d.yaw) * (1 - Math.exp(-dt * 6));
  d.yaw += dreh;
  d.zielYaw = d.yaw;
  d.rolle += (Math.max(-0.85, Math.min(0.85, (-dreh / dt) * 0.45)) - d.rolle) * (1 - Math.exp(-dt * 5));

  const altY = d.y;
  d.luft = vorbild.luft || (warLuft && d.y - boden > 0.1) || (hoch && !vorbild.luft && nahEben > soll + 2);
  d.x = x;
  d.z = z;
  const unter = u.boden(x, z);
  if (!d.luft) {
    d.y = unter;
  } else {
    // Ein Stück über Gelände und Dächern bleiben; auf dem letzten Stück vor der Landung hinabsinken.
    const reise = !vorbild.luft && nahEben > 25 ? 8 : 0.6;
    const mindestens = Math.max(u.unter(x, z), unter) + reise;
    const gewollt = !vorbild.luft && nahEben <= 25 ? Math.max(unter, y - 10 * dt) : y;
    const ziel = Math.max(gewollt, !vorbild.luft && nahEben <= 25 ? unter : mindestens);
    // Weich steigen statt an der Bergflanke zu springen.
    d.y = ziel > d.y ? Math.max(Math.min(ziel, d.y + 40 * dt), Math.max(u.unter(x, z), unter) + 0.6) : ziel;
    if (!warLuft) {
      d.y = Math.max(d.y, unter + 2);
      d.schlag = 0;
    }
  }
  d.tempo = tempo;
  const steig = (d.y - altY) / dt;
  d.neigung = d.luft ? Math.max(-1, Math.min(1, Math.atan2(steig, Math.max(tempo, 8)))) : 0;
  d.zielNeigung = d.neigung;
  if (d.luft && steig > 6 && d.schlag > 1.4) d.schlag = 0;
  return warLuft && !d.luft;
}
