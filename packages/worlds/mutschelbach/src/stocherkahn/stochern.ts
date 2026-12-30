/*
 * Das Stochern: Man lässt die Stange neben dem Heck auf den Grund fallen, stößt sich daran ab und greift dabei Hand über
 * Hand nach oben; danach schleift die Stange hinter dem Kahn und dient als Ruder. Wer zu lange drückt, dem bleibt sie im
 * Schlamm stecken. Rein gerechnet, ohne three und DOM; der Stocherer der Rundfahrt benutzt dieselbe Rechnung.
 */
import { WASSER_Y, BETT_Y } from '../geo/hoehe';
import { KAHN, STAND_Z, imKahnOrt } from './masse';

export type Phase = 'ruht' | 'heben' | 'fallen' | 'druecken' | 'steckt' | 'ziehen';

export interface Kahn {
  x: number;
  z: number;
  /** Bugrichtung (0 = +z). */
  yaw: number;
  /** Fahrt in Bugrichtung in m/s. */
  v: number;
  phase: Phase;
  /** Sekunden in dieser Phase. */
  t: number;
  /** Wo die Stange auf dem Grund steht (nur beim Drücken und wenn sie steckt). */
  fuss: [number, number];
  /** Schräge der Stange beim Drücken (0 = senkrecht, positiv = Fuß bleibt zurück). */
  neigung: number;
  /** Zuletzt gelegtes Ruder (−1 links … 1 rechts). */
  ruder: number;
  stoesse: number;
  /** Sekunden seit dem letzten Anstoßen am Ufer. */
  rumms: number;
}

export interface Lenken {
  /** Stange einsetzen und drücken, solange gehalten. */
  stossen: boolean;
  /** −1 (links) bis 1 (rechts). */
  ruder: number;
  bremsen: boolean;
}

export const HEBEN = 0.7;
export const FALLEN = 0.45;
/** Ab hier warnt die Anzeige, ab `STECKT` hängt die Stange. */
export const WEIT = 0.72;
export const STECKT = 0.96;
export const HOECHSTTEMPO = 2.3;
/** Seite der Stange: rechts vom Heck. */
export const STANGE_QUER = -(KAHN.breite / 2 + 0.16);
/** Höhe der führenden Hand über dem Wasser und daraus die Höhe vom Grund bis zur Hand. */
export const GRIFF = KAHN.stand + 1.15;
const HAND_UEBER_GRUND = WASSER_Y + GRIFF - BETT_Y;

export function neuerKahn(x: number, z: number, yaw: number): Kahn {
  return { x, z, yaw, v: 0, phase: 'ruht', t: 0, fuss: [x, z], neigung: 0, ruder: 0, stoesse: 0, rumms: 10 };
}

/** Wasser genug für den Rumpf? */
export type Wasser = (x: number, z: number) => boolean;

/** Punkte am Rumpf (quer, längs), die frei bleiben müssen. */
const RUMPF: readonly (readonly [number, number])[] = [
  [0, KAHN.laenge / 2], [0, -KAHN.laenge / 2], [0.6, 3.2], [-0.6, 3.2], [0.6, -3.2], [-0.6, -3.2], [0.75, 0], [-0.75, 0],
];

export const passt = (wasser: Wasser, x: number, z: number, yaw: number): boolean => RUMPF.every(([q, l]) => wasser(...imKahnOrt(x, z, yaw, q, l)));

function wechsle(k: Kahn, phase: Phase): void {
  k.phase = phase;
  k.t = 0;
}

function neigung(k: Kahn): number {
  const [gx, gz] = imKahnOrt(k.x, k.z, k.yaw, STANGE_QUER, STAND_Z);
  const laengs = (gx - k.fuss[0]) * Math.sin(k.yaw) + (gz - k.fuss[1]) * Math.cos(k.yaw);
  return Math.atan2(laengs, HAND_UEBER_GRUND);
}

/** Rechnet `dt` Sekunden weiter; verändert `k`. `stroemung` in m/s in Weltrichtung. */
export function stocherSchritt(k: Kahn, l: Lenken, dt: number, wasser: Wasser, stroemung: readonly [number, number] = [0, 0]): void {
  k.t += dt;
  k.rumms += dt;
  k.ruder += (Math.max(-1, Math.min(1, l.ruder)) - k.ruder) * Math.min(1, dt * 6);
  let schub = 0;
  switch (k.phase) {
    case 'ruht':
      if (l.stossen) wechsle(k, 'fallen');
      break;
    case 'ziehen':
      if (l.stossen) wechsle(k, 'heben');
      break;
    case 'heben':
      if (k.t >= HEBEN) wechsle(k, l.stossen ? 'fallen' : 'ziehen');
      break;
    case 'fallen':
      if (k.t >= FALLEN) {
        if (!l.stossen) wechsle(k, 'ziehen');
        else {
          // Ein kleines Stück hinter der Hand aufgesetzt, so schiebt sie gleich.
          k.fuss = imKahnOrt(k.x, k.z, k.yaw, STANGE_QUER, STAND_Z - 0.45);
          k.stoesse += 1;
          wechsle(k, 'druecken');
          k.neigung = neigung(k);
        }
      }
      break;
    case 'druecken':
      k.neigung = neigung(k);
      if (!l.stossen) wechsle(k, 'ziehen');
      else if (k.neigung >= STECKT) {
        wechsle(k, 'steckt');
        k.v *= 0.55;
      } else schub = 0.95 * Math.max(0, 1 - Math.max(0, k.v) / HOECHSTTEMPO);
      break;
    case 'steckt':
      if (!l.stossen && k.t >= 0.9) wechsle(k, 'ziehen');
      break;
  }

  k.v += schub * dt;
  // Wasserwiderstand; gebremst wird, indem man die Stange nach vorn stemmt.
  const bremse = l.bremsen && (k.phase === 'ziehen' || k.phase === 'ruht') ? 0.8 : 0;
  const widerstand = (0.11 * Math.abs(k.v) + 0.07 * k.v * k.v + 0.015 + bremse) * dt;
  k.v = Math.sign(k.v) * Math.max(0, Math.abs(k.v) - widerstand);

  // Lenken: am besten mit der schleifenden Stange und etwas Fahrt; beim Drücken dreht der Kahn leicht von der Stange weg.
  const wirkung = k.phase === 'ziehen' || k.phase === 'ruht' ? 0.26 + 0.26 * Math.min(1, Math.abs(k.v)) : k.phase === 'druecken' ? 0.2 : 0.1;
  let dyaw = -k.ruder * wirkung * dt;
  if (k.phase === 'druecken') dyaw += 0.018 * dt;

  const yaw = k.yaw + dyaw;
  const x = k.x + (Math.sin(yaw) * k.v + stroemung[0]) * dt;
  const z = k.z + (Math.cos(yaw) * k.v + stroemung[1]) * dt;
  if (passt(wasser, x, z, yaw)) [k.x, k.z, k.yaw] = [x, z, yaw];
  else if (passt(wasser, x, z, k.yaw)) [k.x, k.z] = [x, z];
  else {
    // Am Ufer: kurz abprallen, drehen darf man weiter, wenn Platz ist.
    if (Math.abs(k.v) > 0.45) k.rumms = 0;
    k.v *= -0.2;
    if (passt(wasser, k.x, k.z, yaw)) k.yaw = yaw;
  }
}

/** Kürzester Winkel. */
export const winkel = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
