/*
 * Lage des Orts-Panels in den HUD-Zonen (Lobby-HUD, #2161): Das Panel sitzt unten in der Mitte, weicht aber den Zonen am unteren
 * Rand aus (Touch-Stick, Daumenknöpfe, Tastenleiste). Passt es zwischen die Zonen, bleibt es unten; sonst steht es darüber.
 * Reine Rechnung ohne DOM.
 */

export interface Zone {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PanelLage {
  left: number;
  width: number;
  /** Abstand der Unterkante des Panels zum unteren Bühnenrand. */
  bottom: number;
}

const RAND = 12;
/** Schmalste brauchbare Breite des Panels. */
export const PANEL_MIN_BREITE = 300;
export const PANEL_MAX_BREITE = 440;

/** Zonen im unteren Drittel der Bühne, die das Panel nicht überdecken darf. */
function unten(zonen: readonly (Zone | undefined)[], hoehe: number): Zone[] {
  return zonen.filter((z): z is Zone => !!z && z.y + z.height / 2 > hoehe * 0.6);
}

export function panelLage(breite: number, hoehe: number, zonen: readonly (Zone | undefined)[]): PanelLage {
  const list = unten(zonen, hoehe);
  const voll = Math.min(PANEL_MAX_BREITE, breite - 2 * RAND);
  if (list.length === 0) return { left: (breite - voll) / 2, width: voll, bottom: RAND };
  // Freie Spanne in der Mitte zwischen den linken und rechten Zonen.
  let links = RAND;
  let rechts = breite - RAND;
  for (const z of list) {
    if (z.x + z.width / 2 < breite / 2) links = Math.max(links, z.x + z.width + 8);
    else rechts = Math.min(rechts, z.x - 8);
  }
  if (rechts - links >= PANEL_MIN_BREITE) {
    const w = Math.min(PANEL_MAX_BREITE, rechts - links);
    return { left: links + (rechts - links - w) / 2, width: w, bottom: RAND };
  }
  // Zu eng: über die Zonen setzen.
  const oben = Math.min(...list.map((z) => z.y));
  return { left: (breite - voll) / 2, width: voll, bottom: Math.max(RAND, hoehe - oben + 8) };
}
