/**
 * Arme zum Gestikulieren in der Brille als reine Rechnung: Wo sitzt die Schulter unter dem Kopf,
 * wohin knickt der Ellbogen zwischen Schulter und Hand. Gezeichnet wird in `scene/ArmLimbs.tsx`,
 * für die eigenen Arme in der Ich-Sicht und für die Figuren der anderen.
 */
export type V3 = [number, number, number];

/** −1 = linke Hand, 1 = rechte Hand. */
export type Side = -1 | 1;

/** Schulter relativ zum Kopf: seitlich, darunter, leicht dahinter (Meter). */
export const SHOULDER = { side: 0.17, down: 0.24, back: 0.07 };
/** Kürzester Ober- bzw. Unterarm; bei ausgestreckter Hand werden beide länger, damit der Arm ankommt. */
export const MIN_SEGMENT = 0.28;

/** Achsen des Rumpfs zu einer Drehung (0 = Blick nach −z wie die Kamera). */
function axes(bodyYaw: number): { right: V3; forward: V3 } {
  return { right: [Math.cos(bodyYaw), 0, -Math.sin(bodyYaw)], forward: [-Math.sin(bodyYaw), 0, -Math.cos(bodyYaw)] };
}

export function shoulderFromHead(head: V3, bodyYaw: number, side: Side): V3 {
  const { right, forward } = axes(bodyYaw);
  const s = side * SHOULDER.side;
  return [head[0] + right[0] * s - forward[0] * SHOULDER.back, head[1] - SHOULDER.down, head[2] + right[2] * s - forward[2] * SHOULDER.back];
}

/** Ellbogen: auf halbem Weg, nach unten, außen und hinten ausgeknickt. */
export function elbowFor(shoulder: V3, hand: V3, bodyYaw: number, side: Side): V3 {
  const d: V3 = [hand[0] - shoulder[0], hand[1] - shoulder[1], hand[2] - shoulder[2]];
  const length = Math.hypot(...d);
  const dir: V3 = length > 1e-6 ? [d[0] / length, d[1] / length, d[2] / length] : [0, -1, 0];
  const segment = Math.max(MIN_SEGMENT, length * 0.52);
  const bend = Math.sqrt(Math.max(0, segment * segment - (length / 2) ** 2));
  const { right, forward } = axes(bodyYaw);
  const pole: V3 = [right[0] * side * 0.6 - forward[0] * 0.5, -1, right[2] * side * 0.6 - forward[2] * 0.5];
  // Nur den Anteil quer zum Arm nehmen; liegt die Hand genau in Knickrichtung, nach außen ausweichen.
  const across = (v: V3): V3 => {
    const dot = v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2];
    return [v[0] - dir[0] * dot, v[1] - dir[1] * dot, v[2] - dir[2] * dot];
  };
  let p = across(pole);
  if (Math.hypot(...p) < 1e-3) p = across([right[0] * side, 0, right[2] * side]);
  const k = bend / (Math.hypot(...p) || 1);
  return [shoulder[0] + d[0] / 2 + p[0] * k, shoulder[1] + d[1] / 2 + p[1] * k, shoulder[2] + d[2] / 2 + p[2] * k];
}

const SLEEVES = ['#8a2f25', '#2f5d3a', '#3a4f7a', '#7a3a5a', '#9a6a22', '#5a3b22'];

/** Ärmelfarbe je Figur (fest, damit man sich wiedererkennt). */
export function sleeveColor(figure: string | null | undefined): string {
  let h = 0;
  for (const c of figure ?? '') h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return SLEEVES[h % SLEEVES.length]!;
}
