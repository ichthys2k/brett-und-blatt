/*
 * Dekorschicht der Voxel-Bühne (K4 #1851): Eine Ausprägung (`KloetzchenVariant.decor`) kann feste Kenney-Modelle über die
 * Voxel-Welt legen und die Blöcke darunter unsichtbar machen (`VoxelHideBox`); Kollision, Tische, Portale und Orte
 * bleiben Voxel. Standard aus (Cornelius, 20.12.2026: „original“), an mit `?kenneydorf=1`, gespeichert `1` unter
 * `brett-und-blatt:kenneydorf` oder dem Schalter „Kenney-Optik“ in den Welt-Einstellungen.
 */

export const DEKOR_SWITCH_KEY = 'brett-und-blatt:kenneydorf';

export function dekorEnabled(loc: { search: string; hash: string } | undefined, stored?: string | null): boolean {
  const pick = (s: string): string | null => {
    const i = s.indexOf('?');
    return i < 0 ? null : new URLSearchParams(s.slice(i)).get('kenneydorf');
  };
  const v = (loc ? (pick(loc.search) ?? pick(loc.hash)) : null) ?? stored ?? null;
  return v === '1' || v === 'an';
}
