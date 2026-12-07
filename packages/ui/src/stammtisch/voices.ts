import { CONVERSATIONS } from './conversations';
import { FIGURE_LINES, HOST_LINES } from './lines';
import { MAEXLE_HOST_LINES, MAEXLE_LINES } from './lines-maexle';
import { SKAT_HOST_LINES, SKAT_LINES } from './lines-skat';

/**
 * Stimmen des Märchenstammtischs (#1069): je Figur eine Bibliotheksstimme von ElevenLabs (Wahl Cornelius,
 * 30.11./1.12.2026, siehe `docs/spiele/maerchenstammtisch-probe.md`) und ggf. eine Regieanweisung für die Mundart.
 * Die Aufnahmen liegen im privaten Klang-Repo unter `stammtisch/` und werden erst beim Sprechen geladen.
 */
export const FIGURE_VOICES: Readonly<Record<string, { voiceId: string; direction?: string }>> = {
  ruebezahl: { voiceId: '8TMmdpPgqHKvDOGYP2lN' },
  rotkaeppchen: { voiceId: 'QNDh5mDABxDpT3PEzjST' },
  wolf: { voiceId: 'LvlM6UD7pLIgPGDeuuxU' },
  muenchhausen: { voiceId: 'JTpoNHy6INFLV7b5DDwt' },
  rumpelstilzchen: { voiceId: '2HDQZbLZn0MJCgru92h7' },
  schulz: { voiceId: 'ROTehqG6xSCK20XmBR4P', direction: '[in breitem Allgäuer Schwäbisch]' },
  seehas: { voiceId: 'DsJNFaZXbVnwO9Nycgo3', direction: '[gemütlich, in Oberschwäbisch vom Bodensee]' },
  // F2 (Wahl Cornelius, 1.12.2026): Albert, Kassandra Weiss, Frankie Slim, Victor Voss, Wolf Spencer.
  eulenspiegel: { voiceId: 'f2yUVfK5jdm78zlpcZ8C', direction: '[verschmitzt]' },
  frauholle: { voiceId: 'KFcKSkKkWqMVhCbLkuvh', direction: '[gemütlich, mütterlich]' },
  kater: { voiceId: 'eWmswbut7I70CIuRsFwP', direction: '[schmeichelnd, höfisch]' },
  mephisto: { voiceId: 'BxoyaO1xuQUNkP2tJIrR', direction: '[elegant, spöttisch]' },
  faust: { voiceId: '2OcnG4mH3jIMtWz3vKus', direction: '[grüblerisch]' },
};

/** Figur hinter einem Sprecher eines Gesprächs: `host` ist Rübezahl. */
export const speakerFigure = (who: string): string => (who === 'host' ? 'ruebezahl' : who);

/** Was gesprochen wird: Regieanweisungen in Sternchen (`*schnuppert*`) fallen weg. Leer = nichts zu sagen. */
export function spokenText(text: string): string {
  return text.replace(/\*[^*]*\*/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Kurzer, fester Schlüssel einer Zeile (FNV-1a, 32 Bit, hexadezimal). */
export function lineKey(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/**
 * Pfad der Aufnahme im Klang-Ordner, z. B. `stammtisch/wolf-1a2b3c4d.mp3`; `null` für Zeilen ohne Aufnahme
 * (nur Regieanweisung oder mit Platzhalter wie `{name}`, den man nicht vorab sprechen kann).
 */
export function lineAudioFile(figure: string, text: string): string | null {
  if (text.includes('{') || spokenText(text) === '') return null;
  return `stammtisch/${figure}-${lineKey(text)}.mp3`;
}

/** Alle Zeilen, die eine Aufnahme brauchen (für das Erzeugen im Klang-Repo). */
export function voiceLines(): { figure: string; text: string; spoken: string; file: string }[] {
  const out: { figure: string; text: string; spoken: string; file: string }[] = [];
  const add = (figure: string, lines: Partial<Record<string, readonly string[]>>) => {
    for (const pool of Object.values(lines)) {
      for (const text of pool ?? []) {
        const file = lineAudioFile(figure, text);
        if (file && !out.some((l) => l.file === file)) out.push({ figure, text, spoken: spokenText(text), file });
      }
    }
  };
  add('ruebezahl', HOST_LINES);
  for (const [figure, lines] of Object.entries(FIGURE_LINES)) add(figure, lines);
  add('ruebezahl', MAEXLE_HOST_LINES);
  for (const [figure, lines] of Object.entries(MAEXLE_LINES)) add(figure, lines);
  add('ruebezahl', SKAT_HOST_LINES);
  for (const [figure, lines] of Object.entries(SKAT_LINES)) add(figure, lines);
  for (const conversation of CONVERSATIONS) {
    for (const line of conversation.lines) add(speakerFigure(line.who), { gespraech: [line.text] });
  }
  return out;
}
