/*
 * Leichter Teil des Würfeltischs (#811) ohne three.js: Sets, W100-Aufteilung, WebGL-Prüfung, Schütteln.
 * Die Web-App lädt nur diesen Teil sofort; `DiceTable` (mit three.js) kommt erst über `React.lazy`.
 */

export { DICE_SETS, diceSet, type DiceSet, type DiceSetId } from './sets';
export { requestShakePermission, shakeSupported, useShake } from './shake';

/** Würfelarten mit eigenem Körper; alle anderen Seitenzahlen werden eine beschriftete Kugel. */
export const SHAPED_SIDES = [2, 3, 4, 6, 8, 10, 12, 20] as const;

let webglSupport: boolean | undefined;

/** WebGL verfügbar? (Sonst zeigt die Oberfläche die Zahlen ohne 3D.) Geprüft wird nur einmal: Jede Probe kostet einen der wenigen WebGL-Kontexte des Browsers. */
export function canUseWebGL(): boolean {
  if (webglSupport !== undefined) return webglSupport;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    webglSupport = !!gl;
    // Den Probe-Kontext gleich wieder freigeben.
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webglSupport = false;
  }
  return webglSupport;
}

/** Ein W100-Wurf als Zehner- und Einerwürfel (Werte 1–10 der beiden W10; 100 = „00“ + „0“). */
export function percentDice(value: number): { tens: number; ones: number } {
  const v = ((Math.round(value) % 100) + 100) % 100;
  const tens = Math.floor(v / 10);
  const ones = v % 10;
  return { tens: tens === 0 ? 10 : tens, ones: ones === 0 ? 10 : ones };
}
