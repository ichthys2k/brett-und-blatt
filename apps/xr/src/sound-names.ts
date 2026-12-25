/** Die Klänge der VR-App (#349) – eine kleine Auswahl aus dem Katalog der Web-App. */
export const XR_SOUND_NAMES = ['stein-setzen', 'stein-ziehen', 'stein-schlagen', 'stein-fallen', 'stein-heraus', 'stein-schiefer', 'steine-wenden', 'muehle', 'go-gefangene', 'schach-rochade', 'schach-umwandlung', 'gomoku-fuenf', 'dein-zug', 'sieg', 'remis-angebot', 'zeit-knapp', 'zeit-um', 'nh-jubel', 'nh-applaus', 'nh-hofnarr'] as const;
export type XrSoundName = (typeof XR_SOUND_NAMES)[number];

/**
 * Raumklang der Taverne (T1, #908, Auswahl Cornelius 28.11.2026): Dateien aus `effekte/` im
 * privaten Klang-Repo, direkt nach Dateinamen (nicht im Katalog der Web-App).
 */
export const XR_AMBIENT = {
  kaminfeuer: 'campfire_crackling.mp3',
  'kaminfeuer-nah': 'fire_roaring.mp3',
  regen: 'rain_gentle.mp3',
  uhr: 'clock_wind.mp3',
} as const;
export type XrAmbientName = keyof typeof XR_AMBIENT;
