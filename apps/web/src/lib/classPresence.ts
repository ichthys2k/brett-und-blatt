import { petCodeOf } from '@brett-und-blatt/engine';
import { classAct } from './classes';
import { currentFigure } from './figureStore';
import { featureOn, loadFeatures } from './features';

/*
 * Passtier der Klasse melden (#1771, Schalter `stillarbeit-klassentiere`): Ist der Schalter für die Klasse an, meldet das Gerät eines
 * Mitglieds dem Server sein Passtier (Art, Fell, Muster als kurzer Text, siehe `petCodeOf`) und damit, dass es gerade da ist. Kein
 * Name, nichts von der übrigen Figur. Ist der Schalter aus, wird nichts gesendet. Höchstens alle 30 Minuten je Klasse (und sofort,
 * wenn sich das Tier ändert).
 */

const EVERY_MS = 30 * 60_000;
const sent = new Map<string, { at: number; pet: string | null }>();

export async function reportPresence(code: string): Promise<void> {
  await loadFeatures();
  if (!featureOn('stillarbeit-klassentiere', code)) return;
  const pet = petCodeOf(currentFigure());
  const before = sent.get(code);
  if (before && before.pet === pet && Date.now() - before.at < EVERY_MS) return;
  sent.set(code, { at: Date.now(), pet });
  await classAct(code, 'seen', { pet });
}
