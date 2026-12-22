/* Musik-Bausteine (#2006): Musiklehre, Notenbilder, Hörbeispiele und Formate für Aufgabenvorlagen. */
export * as musicTheory from './theory';
export { isMusicFigureName, MUSIC_FIGURES, type SoundNote } from './figures';
export { BLACK_KEYS, keyName, keyPlace, WHITE_KEYS, type KeyTask } from './keyTool';
export { frequencyOfKey } from './theory';
export { isKeyName, isMusicFormat, musicAnswerForm, MUSIC_FORMATS, type MusicFormat } from './formats';
