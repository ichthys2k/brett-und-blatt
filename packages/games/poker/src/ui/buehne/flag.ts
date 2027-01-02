/** Poker-Bühne (Figuren in 3D): vorerst nur hinter dem Testlink `?buehne=1`, gemerkt für diesen Browser-Tab. */
import { canUseWebGL } from '@brett-und-blatt/figur3d/light';

export const STAGE_KEY = 'brett-und-blatt:poker-buehne';

export function stageOn(): boolean {
  try {
    return sessionStorage.getItem(STAGE_KEY) === '1' && canUseWebGL();
  } catch {
    return false;
  }
}
