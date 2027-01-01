/*
 * Aufräumen im Stadtkern (`stadt=neu`, #2577): Zierde ohne Zweck kommt weg, damit der Markt offen und lesbar ist.
 * Alles mit Aufgabe bleibt: Brunnenschale, Turniertafel, Schwarzes Brett, Rathaus, Wegweiser, Tische und Portale.
 * Rein, ohne three und DOM.
 */
import type { Blocker, WeltTeil } from '../spec';

/** Halbe Seite des Stadtkerns in Metern, um den Brunnen. */
export const KERN = 30;

export const imKern = (x: number, z: number): boolean => Math.max(Math.abs(x), Math.abs(z)) <= KERN;

/** Von den sechzehn Marktständen bleiben zwei an den Südecken (dort spielt der Markttag). */
const bleibtStand = (x: number, z: number): boolean => Math.abs(Math.abs(x) - 7.2) < 0.1 && Math.abs(z - 9) < 0.1;

/** Steht ein Teil oder Hindernis mit dieser Herkunft bei `(x, z)` in der neuen Stadt nicht mehr? `model` fehlt bei Hindernissen. */
export function entfaellt(from: string, x: number, z: number, model?: string): boolean {
  // Säule, Münze und Fahnen im Brunnen verdeckten beim Beitritt die eigene Figur.
  if (from === 'maximilianbrunnen') return true;
  // Marktstände; die vier Laternen an den Platzecken und der Brunnen bleiben.
  if (from === 'markt') return (model === undefined ? Math.hypot(x, z) > 2 : model.startsWith('stall-')) && !bleibtStand(x, z);
  // Straßenschmuck (Laternen, Bänke, Bäume, Straßenfahnen, Karren, Räder, Steine) und die Allee-Zierde.
  if (from === 'schmuck') return imKern(x, z);
  if (from === 'allee') return imKern(x, z) && (model === undefined || model === 'lantern' || model === 'tree');
  // Fahnen am Wirtshaustor und die beiden Banner an der Rathausfront.
  if (from === 'viertel-wirtshaus-schmuck') return true;
  return from === 'rathaus' && model === 'banner-red';
}

export const teilEntfaellt = (t: WeltTeil): boolean => entfaellt(t.from, t.pos[0], t.pos[2], t.model);
export const hindernisEntfaellt = (b: Blocker): boolean => entfaellt(b.from, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2);
