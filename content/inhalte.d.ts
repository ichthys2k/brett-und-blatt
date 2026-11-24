/*
 * Inhaltsdateien im Format von Anki-Text (`content/**\/*.txt`, #792) kommen als Zeichenkette ins Programm: in Vite und Vitest über
 * das Plugin `ankiText` (`apps/web/ankitext.ts`), im Spieleserver über die eingebaute Regel von Wrangler für `**\/*.txt`.
 * Gelesen werden sie mit den Lesern aus `packages/engine/src/anki/contentPacks.ts`.
 */
declare module '*.txt' {
  const text: string;
  export default text;
}
