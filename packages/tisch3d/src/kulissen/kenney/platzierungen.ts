/*
 * Kenney-Dekor für die 3D-Kulissen (K3 #1851): Platzierungen von Teilen aus bereits übernommenen Kenney-Paketen (CC0,
 * `@brett-und-blatt/kenney3d`), die zusätzlich zu den bisherigen Requisiten in Wirtsstube und Marktplatz stehen. Rein,
 * ohne three und DOM. Koordinaten wie in der jeweiligen Kulisse (Ursprung Tischmitte, Tischplatte bei y = 0, +z zum
 * eigenen Platz, vor dem Skalieren mit dem Maßstab der Umgebung). Spielfiguren, Karten, Würfel und Greifen bleiben unberührt;
 * die Kulisse hält den freien Kreis um das Spielfeld (Marktplatz `MARKET_FREE_RADIUS`) und die Gasse zur Kamera frei.
 * Aus mit `?kenneykulisse=0` oder gespeichert `0` unter `brett-und-blatt:kenneykulisse`.
 */
import type { KenneyPlacement } from '@brett-und-blatt/kenney3d/light';

export const KENNEY_KULISSE_KEY = 'brett-und-blatt:kenneykulisse';

/** Standard aus (Cornelius, 20.12.2026: „original“); an mit `?kenneykulisse=1` (auch im Hash) oder gespeichertem `1`/`an`. */
export function kenneyKulisseAn(loc: { search: string; hash: string } | undefined, stored?: string | null): boolean {
  const pick = (s: string): string | null => {
    const i = s.indexOf('?');
    return i < 0 ? null : new URLSearchParams(s.slice(i)).get('kenneykulisse');
  };
  const v = (loc ? (pick(loc.search) ?? pick(loc.hash)) : null) ?? stored ?? null;
  return v === '1' || v === 'an';
}

/** Schalter für die laufende Seite (Browser); ohne Fenster aus. */
export function kenneyKulisseAktiv(): boolean {
  if (typeof window === 'undefined') return false;
  let stored: string | null = null;
  try {
    stored = window.localStorage?.getItem(KENNEY_KULISSE_KEY) ?? null;
  } catch {
    stored = null;
  }
  return kenneyKulisseAn(window.location, stored);
}

const PLATFORMER = 'platformer-kit';
const TOWN = 'fantasy-town-kit';
const CASTLE = 'castle-kit';

/** Raum der Wirtsstube in Metern (wie `Wirtsstube.tsx`): Boden, Wände, Decke. */
export const WIRTSSTUBE_RAUM = { floor: -0.75, wallX: 2.1, wallZBack: -2.0, wallZFront: 2.4, ceiling: 1.6 } as const;

/** Fässer, Kisten, Hocker, Banner, Laternen und ein Karren in den Ecken der Wirtsstube. */
export const WIRTSSTUBE_KENNEY: readonly KenneyPlacement[] = (() => {
  const F = WIRTSSTUBE_RAUM.floor;
  const out: KenneyPlacement[] = [
    // hintere rechte Ecke: Kistenstapel und Fass
    { kit: PLATFORMER, model: 'crate-strong', pos: [1.72, F, -1.62], scale: 1.1 },
    { kit: PLATFORMER, model: 'crate', pos: [1.74, F + 0.66, -1.6], rotY: 90, scale: 1.1 },
    { kit: PLATFORMER, model: 'barrel', pos: [1.35, F, -1.72], scale: 1.2 },
    // hintere linke Ecke: Fass und Truhe
    { kit: PLATFORMER, model: 'barrel', pos: [-1.78, F, -1.68], scale: 1.1 },
    { kit: PLATFORMER, model: 'chest', pos: [-1.78, F, -1.1], rotY: 90, scale: 1.1 },
    // Hocker am Kamin
    { kit: TOWN, model: 'stall-stool', pos: [1.3, F, -1.3], scale: 1.5 },
    { kit: TOWN, model: 'stall-stool', pos: [-0.95, F, -1.2], scale: 1.5 },
    // vordere Ecken: Karren, Kisten, Laternenpfähle (nur niedrig, damit der Blick frei bleibt)
    { kit: TOWN, model: 'cart', pos: [1.35, F, 1.95], rotY: 90, scale: 0.9 },
    { kit: PLATFORMER, model: 'crate', pos: [-1.8, F, 2.0], rotY: 270, scale: 1.2 },
    { kit: PLATFORMER, model: 'barrel', pos: [-1.55, F, 2.05], scale: 1.2 },
    { kit: TOWN, model: 'lantern', pos: [1.9, F, 2.15], scale: 0.8 },
    { kit: TOWN, model: 'lantern', pos: [-1.95, F, 1.55], scale: 0.8 },
    // Banner über dem Kamin (Rückwand, Blickrichtung +z: Drehung 90°, Platte steht 0,4 vor der Position)
    { kit: TOWN, model: 'banner-red', pos: [-0.5, F + 1.3, -1.58], rotY: 90 },
    { kit: TOWN, model: 'banner-green', pos: [0.5, F + 1.3, -1.58], rotY: 90 },
    // Wimpel an der linken Wand über den Fässern (Blickrichtung +x), Banner rechts (Blickrichtung -x)
    { kit: TOWN, model: 'banner-green', pos: [-2.48, F + 1.2, 1.7] },
    { kit: TOWN, model: 'banner-red', pos: [2.48, F + 1.2, 1.7], rotY: 180 },
  ];
  return out;
})();

/** Marktplatz-Boden: Radius der Scheibe und Maßstab der Kenney-Teile (Modelle sind etwa 1 m groß, die Szene etwa 0,8 m breit). */
export const MARKTPLATZ_RAUM = { radius: 0.78, freeRadius: 0.34, y: -0.01 } as const;

/**
 * Marktplatz: Lattenzaun als Hufeisen an Rück- und Seitenrand, Kistenstapel, Karren, Marktstände und Wimpel am Rand.
 * Alles klein (Maßstab 0,1 bis 0,18) und außerhalb des freien Kreises; die Gasse vorn (|x| < 0,32, z > 0,40) bleibt leer.
 */
export const MARKTPLATZ_KENNEY: readonly KenneyPlacement[] = (() => {
  const Y = MARKTPLATZ_RAUM.y;
  const out: KenneyPlacement[] = [];
  const fence = 0.1;
  // Zaun hinten: x von -0.30 bis 0.30 in Schritten von 0,1
  for (let i = 0; i < 6; i += 1) out.push({ kit: PLATFORMER, model: 'fence-low-straight', pos: [-0.25 + i * 0.1, Y, -0.72], scale: fence });
  // Zäune links und rechts
  for (let i = 0; i < 5; i += 1) {
    const z = -0.2 + i * 0.1;
    out.push({ kit: PLATFORMER, model: 'fence-low-straight', pos: [-0.7, Y, z], rotY: 90, scale: fence });
    out.push({ kit: PLATFORMER, model: 'fence-low-straight', pos: [0.7, Y, z], rotY: 270, scale: fence });
  }
  out.push(
    // Kistenstapel und Fässer
    { kit: PLATFORMER, model: 'crate-strong', pos: [-0.63, Y, -0.3], scale: 0.1 },
    { kit: PLATFORMER, model: 'crate', pos: [-0.63, Y + 0.06, -0.3], rotY: 90, scale: 0.1 },
    { kit: PLATFORMER, model: 'barrel', pos: [0.62, Y, -0.28], scale: 0.12 },
    { kit: PLATFORMER, model: 'barrel', pos: [0.62, Y, 0.3], scale: 0.1 },
    // Karren neben den vorderen Häusern
    { kit: TOWN, model: 'cart', pos: [-0.62, Y, 0.34], rotY: 90, scale: 0.1 },
    // Marktstände am Rand
    { kit: TOWN, model: 'stall-red', pos: [-0.66, Y, 0.02], rotY: 90, scale: 0.13 },
    { kit: TOWN, model: 'stall-green', pos: [0.66, Y, -0.02], rotY: 270, scale: 0.13 },
    // Wimpelstangen an den hinteren Ecken, Laternenpfähle seitlich vorn
    { kit: CASTLE, model: 'flag-pennant', pos: [-0.5, Y, -0.46], scale: 0.2 },
    { kit: CASTLE, model: 'flag-pennant', pos: [0.5, Y, -0.46], rotY: 180, scale: 0.2 },
    { kit: TOWN, model: 'lantern', pos: [-0.6, Y, 0.5], scale: 0.1 },
    { kit: TOWN, model: 'lantern', pos: [0.6, Y, 0.5], scale: 0.1 },
  );
  return out;
})();

/** Kulisse (Kennung) → Kenney-Teile; Kulissen ohne Eintrag bleiben unverändert. */
export const KENNEY_KULISSEN: Readonly<Record<string, readonly KenneyPlacement[]>> = {
  wirtsstube: WIRTSSTUBE_KENNEY,
  marktplatz: MARKTPLATZ_KENNEY,
};
