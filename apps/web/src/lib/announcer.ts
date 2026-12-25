import { createAnnouncer, registerAnnouncer } from '@brett-und-blatt/ui/announcer';
import { music } from './music';
import { getSoundSettings, sound } from './sound';

/*
 * Ansager der 3D-Spiele: spielt „klaenge/ansager/…“ ab, mit eigenem Schalter und eigener Lautstärke (Einstellungen → Ton).
 * Die Effekte-Lautstärke gilt mit; sind die Effekte aus, schweigt auch der Ansager. Solange er spricht, ist die Musik leiser.
 */
let release: ReturnType<typeof setTimeout> | null = null;

registerAnnouncer(
  createAnnouncer({
    enabled: () => {
      const s = getSoundSettings();
      return !s.announcerOff && !s.effectsOff && (s.announcerVolume ?? 0) > 0 && !document.hidden;
    },
    play: async (file) => {
      const seconds = await sound.playFile(`ansager/${file}`, { volume: getSoundSettings().announcerVolume ?? 1 });
      if (seconds > 0) {
        if (release) clearTimeout(release);
        music.setDucked(true);
        release = setTimeout(() => music.setDucked(false), seconds * 1000 + 400);
      }
      return seconds;
    },
  }),
);
