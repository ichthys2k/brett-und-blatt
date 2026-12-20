import type { SoundName } from '@brett-und-blatt/ui';
import { sound } from './sound';

/** Art eines Aufpralls am 3D-Tisch (gleiche Werte wie `ImpactKind` in physik3d und `TableImpactKind` in tisch3d). */
export type ImpactKind = 'wood' | 'stone' | 'metal' | 'soft' | 'dice' | 'card' | 'chip';

/** Klang je Aufprallart; ohne Angabe oder bei Unbekanntem der Steinklang. */
export function impactSoundFor(kind?: ImpactKind): SoundName {
  switch (kind) {
    case 'wood':
      return 'kenney-aufprall-holz';
    case 'metal':
      return 'kenney-aufprall-metall';
    case 'soft':
      return 'kenney-aufprall-weich';
    case 'dice':
      return 'kenney-wuerfel-werfen';
    case 'card':
      return 'kenney-karte-legen';
    case 'chip':
      return 'kenney-chips-setzen';
    default:
      return 'kenney-aufprall-stein';
  }
}

/** Mindestabstand zweier Aufprallklänge in Millisekunden (viele Steine fallen gleichzeitig). */
export const IMPACT_GAP_MS = 80;

/** Erlaubt höchstens einen Klang je `gapMs`; `now` ist testbar. */
export function makeImpactGate(gapMs = IMPACT_GAP_MS): (now: number) => boolean {
  let last = -Infinity;
  return (now) => {
    if (now - last < gapMs) return false;
    last = now;
    return true;
  };
}

const gate = makeImpactGate();

/** Spielt den Aufprallklang (gedrosselt) über den App-Spieler. */
export function playImpact(kind?: ImpactKind): void {
  if (!gate(performance.now())) return;
  sound.play(impactSoundFor(kind));
}
