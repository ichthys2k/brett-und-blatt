import { VOXEL_MIN_LIGHT, VOXEL_MIN_LIGHT_BRIGHT } from '@brett-und-blatt/welt3d/light';

/*
 * Schalter für das Licht je Voxel (Welten-Ausbau 3.A, #1842). Seit 19.12.2026 standardmäßig an; aus mit `?licht=0` oder gespeichert `0`. Früher:
 * an mit `?licht=1` (Adresse oder Hash) oder gespeichert `1` unter `brett-und-blatt:licht`.
 * „Nacht heller“ (Welt-Einstellungen) hebt die Untergrenze der Helligkeit an; gespeichert je Gerät.
 */

export const LIGHT_SWITCH_KEY = 'brett-und-blatt:licht';
export const NIGHT_BRIGHTER_KEY = 'brett-und-blatt:nacht-heller';

export function lightEnabled(loc: { search: string; hash: string } | undefined, stored?: string | null): boolean {
  const pick = (s: string): string | null => {
    const i = s.indexOf('?');
    return i < 0 ? null : new URLSearchParams(s.slice(i)).get('licht');
  };
  const v = (loc ? (pick(loc.search) ?? pick(loc.hash)) : null) ?? stored ?? null;
  return v !== '0' && v !== 'aus';
}

/** Untergrenze der Helligkeit für den Shader: nie dunkler als 0,22, mit „Nacht heller“ 0,4. */
export function minLightOf(nightBrighter: boolean): number {
  return nightBrighter ? VOXEL_MIN_LIGHT_BRIGHT : VOXEL_MIN_LIGHT;
}
