import type { FigureBone, FigureClip, FigureKey } from './player-figure-clips';
import type { FigureSpec } from './player-figure';

/*
 * Gangart als Persönlichkeit (#1585, Stufe B): Jede Figur geht und läuft ein wenig anders, ohne dass ein neues Feld
 * im gespeicherten Figurtext nötig wäre. Die Gangart wird aus vorhandenen Feldern abgeleitet (Statur, Frisur, Hautton
 * und optional dem Namen) und ist darum für dieselbe Figur immer dieselbe. Alles Daten und reine Funktionen.
 */

export interface FigureGait {
  id: string;
  /** Kurzer Name zum Vorlesen. */
  label: string;
  /** Tempo: 1 = wie im Clip, größer = schneller (0,85 bis 1,2). */
  tempo: number;
  /** Schrittweite und Schwung von Armen und Beinen, 1 = wie im Clip (0,8 bis 1,25). */
  swing: number;
  /** Wippen des Körpers (Hoch und Runter), 1 = wie im Clip (0,5 bis 2). */
  bob: number;
}

/** Die Gangarten; Grenzen prüft der Test. */
export const FIGURE_GAITS: readonly FigureGait[] = [
  { id: 'munter', label: 'munter', tempo: 1.1, swing: 1.1, bob: 1.1 },
  { id: 'gemuetlich', label: 'gemütlich', tempo: 0.88, swing: 0.85, bob: 0.8 },
  { id: 'huepfend', label: 'hüpfend', tempo: 1.05, swing: 1, bob: 1.8 },
  { id: 'stolz', label: 'stolz', tempo: 0.95, swing: 1.2, bob: 0.7 },
];

/** Unveränderte Gangart (für „keine Persönlichkeit“). */
export const NEUTRAL_GAIT: FigureGait = { id: 'neutral', label: 'normal', tempo: 1, swing: 1, bob: 1 };

/** FNV-1a über einen Text, nur für die stabile Auswahl. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return h >>> 0;
}

/** Leitet die Gangart deterministisch aus Statur, Frisur, Hautton und ggf. dem Namen ab; ändert den Figurtext nicht. */
export function figureGait(spec: FigureSpec, name?: string): FigureGait {
  const key = `${spec.build}|${spec.hair.form}|${spec.skin}|${name ?? ''}`;
  return FIGURE_GAITS[hash(key) % FIGURE_GAITS.length]!;
}

const SWING_BONES: readonly FigureBone[] = ['armL', 'armR', 'legL', 'legR', 'foreArmL', 'foreArmR', 'shinL', 'shinR', 'tail'];

const scaled = (key: FigureKey, f: number, axes: readonly ('rot' | 'rx' | 'ry' | 'y')[]): FigureKey => {
  const out: FigureKey = { ...key };
  for (const axis of axes) if (out[axis] !== undefined) out[axis] = out[axis]! * f;
  return out;
};

/**
 * Wendet eine Gangart auf einen Geh- oder Lauf-Clip an (erkennbar an `forward`) und liefert eine Kopie; der Clip
 * bleibt unverändert. Alle anderen Clips kommen unverändert zurück. Zeitpunkte und Ereignisse stehen als Anteil des
 * Durchlaufs und bleiben darum an der richtigen Stelle, nur `ms` ändert sich.
 */
export function applyGait(clip: FigureClip, gait: FigureGait): FigureClip {
  if (!clip.forward) return clip;
  const tracks: FigureClip['tracks'] = {};
  for (const [bone, keys] of Object.entries(clip.tracks) as [FigureBone, readonly FigureKey[]][]) {
    if (SWING_BONES.includes(bone)) tracks[bone] = keys.map((key) => scaled(key, gait.swing, ['rot', 'rx', 'ry']));
    else if (bone === 'body') tracks[bone] = keys.map((key) => scaled(key, gait.bob, ['y']));
    else tracks[bone] = keys;
  }
  return {
    ...clip,
    ms: clip.ms / gait.tempo,
    tracks,
    ...(clip.root ? { root: { x: clip.root.x * gait.swing, y: clip.root.y } } : {}),
  };
}
