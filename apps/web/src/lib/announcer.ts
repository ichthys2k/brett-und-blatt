import { createAnnouncer, registerAnnouncer } from '@brett-und-blatt/ui/announcer';
import { music } from './music';
import { getSoundSettings, sound } from './sound';
import { noteSpoken } from './voiceReview';

/*
 * Ansager der 3D-Spiele: spielt „klaenge/ansager/…“ ab, mit eigenem Schalter und eigener Lautstärke (Einstellungen → Ton).
 * Wahlweise frech („klaenge/ansager-frech/…“, gleiche Dateinamen); fehlt dort eine Datei, spricht die normale Fassung.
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
      const { announcerStyle, announcerVolume } = getSoundSettings();
      const options = { volume: announcerVolume ?? 1 };
      let folder = 'ansager-frech';
      let seconds = announcerStyle === 'frech' ? await sound.playFile(`${folder}/${file}`, options) : 0;
      if (seconds === 0) seconds = await sound.playFile(`${(folder = 'ansager')}/${file}`, options);
      const name = file.replace(/\.mp3$/, '');
      if (seconds > 0) noteSpoken('ansager', name.replace(/_\d$/, '').replaceAll('_', ' '), [`${folder}/${name}`]);
      if (seconds > 0) {
        if (release) clearTimeout(release);
        music.setDucked(true);
        release = setTimeout(() => music.setDucked(false), seconds * 1000 + 400);
      }
      return seconds;
    },
  }),
);
