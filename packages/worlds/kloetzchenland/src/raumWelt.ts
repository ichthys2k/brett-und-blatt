import type { VoxelGeneratorVersion } from '@brett-und-blatt/welt3d/light';

/*
 * Eigene Welt und Raum (#2230): Welche Welt zeigt ein Gerät, wenn es einen Raum betritt, und darf es sie in den eigenen Speicher
 * schreiben? Reine Regeln ohne React und DOM. Leitplanke: Die gespeicherte Welt eines Geräts wird nie durch die Welt eines
 * fremden Raums ersetzt, und ein Raum, in dem schon gebaut wurde, bekommt nie nachträglich ein anderes Gelände.
 */

export interface RoomEntry {
  /** Die Welt lief schon allein und kommt mit in den Raum (sonst: Raum direkt über seinen Link geöffnet). */
  carried: boolean;
  /** Generator-Version der gerade gezeigten Welt. */
  gen: VoxelGeneratorVersion;
  /** Generator-Version der auf diesem Gerät gespeicherten Welt; `null` = es gibt keine. */
  stored: VoxelGeneratorVersion | null;
  host: boolean;
  /** Der Raum entstand aus der gespeicherten Welt dieses Geräts (Merkzettel `rememberRoomOfWorld`). */
  remembered: boolean;
  /** `RoomMessage.worldGen === 3`. */
  deep: boolean;
  /** `RoomMessage.worldFlat`: hier steht schon etwas, das nicht in einer tiefen Welt gebaut wurde. */
  flat: boolean;
}

export interface RoomWorld {
  /** Der Raum ist die eigene Welt (wird gemerkt). */
  mine: boolean;
  /** Änderungen als Raumleitung in den Speicher des Geräts schreiben. */
  save: boolean;
  /** `keep` = weiter zeigen, `stored` = gespeicherte Welt laden, `fresh` = Startlandschaft (danach kommt der Stand des Raums). */
  show: 'keep' | 'stored' | 'fresh';
}

export function worldForRoom(e: RoomEntry): RoomWorld {
  const own = e.carried ? e.gen : e.stored;
  const fits = (gen: VoxelGeneratorVersion): boolean => (gen === 3 ? !e.flat : !e.deep);
  // Leerer Raum = gerade aus dieser Welt geöffnet; in einem bebauten Raum zählt nur der Merkzettel.
  if (own !== null && e.host && fits(own) && (e.remembered || (e.carried && !e.deep && !e.flat))) return { mine: true, save: true, show: e.carried ? 'keep' : 'stored' };
  return { mine: false, save: e.stored === null, show: e.carried || !fits(e.gen) ? 'fresh' : 'keep' };
}
