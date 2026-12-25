/*
 * Stempelbilder (#1802): je Land ein gezeichneter Rundstempel in der Landesfarbe, als SVG-Bildadresse fürs Sammelbuch.
 * Eigene Zeichnungen ohne Schrift; rein, ohne DOM.
 */

/** Motiv je Land im Feld 64 × 64; Linien und Flächen in der Farbe des Stempels (`currentColor` gibt es im Bild nicht). */
const MOTIVE: Readonly<Record<string, string>> = {
  // Wellen
  'echaz-auen': '<path fill="none" d="M15 26q4.5-5 9 0t9 0t9 0t7 0M15 35q4.5-5 9 0t9 0t9 0t7 0M15 44q4.5-5 9 0t9 0t9 0t7 0"/>',
  // Laubbaum
  buchenwald: '<path d="M32 13c-9 0-15 7-13 14c-4 3-2 12 6 12h14c8 0 10-9 6-12c2-7-4-14-13-14z"/><path fill="none" d="M32 39v12M25 51h14"/>',
  // Sonne über Steinen
  sonnensteine: '<circle cx="32" cy="24" r="7"/><path fill="none" d="M32 11v3M19 24h3M42 24h3M23 15l2 2M41 15l-2 2"/><path d="M16 50l6-12l8 4l4 8zM34 50l5-10l7 2l4 8z"/>',
  // Apfel
  streuobstwiese: '<path d="M32 24c-4-4-15-3-14 9c1 10 8 19 14 15c6 4 13-5 14-15c1-12-10-13-14-9z"/><path fill="none" d="M32 24c0-5 1-8 4-10"/><path d="M36 17c3-4 8-4 10-3c-2 4-6 5-10 3z"/>',
  // Berg mit Turm
  achalm: '<path d="M11 49l19-25h4l19 25z"/><path d="M28 24v-10h2v3h1.5v-3h1v3h1.5v-3h2v10z"/>',
  // Schirmakazie
  savanne: '<path d="M14 27c2-8 10-12 18-10c8-3 17 2 18 10z"/><path fill="none" d="M32 27v22M32 36l-8-9M32 34l8-7M18 49h28"/>',
  // Bambus
  bambusberge: '<path fill="none" d="M24 13v38M38 16v35M20 25h8M20 38h8M34 29h8M34 41h8"/><path d="M24 20c6-6 11-5 13-4c-3 5-8 6-13 4zM38 34c6-5 10-3 12-1c-4 4-8 4-12 1z"/>',
  // großes Blatt
  regenwald: '<path d="M17 47c-2-19 12-33 32-32c2 20-12 34-32 32z"/><path fill="none" stroke="#fbf6ea" d="M20 44l23-23M28 36h-8M34 30h-9M34 30l0 9M41 23l0 9"/><path fill="none" d="M17 47l-4 4"/>',
  // Kaktus und Düne
  wueste: '<path fill="none" stroke-width="7" d="M32 45V17M32 34h-9v-9M32 30h9v-10"/><path d="M11 52c8-9 17-9 24-3c6-5 13-4 18 3z"/>',
};

/** Die Bildadresse des Stempels; `null`, wenn es zu der Kennung kein Motiv gibt. */
export function stempelBild(id: string, farbe: string): string | null {
  const motiv = MOTIVE[id];
  if (!motiv) return null;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#fbf6ea" stroke="${farbe}" stroke-width="3"/><circle cx="32" cy="32" r="25.5" fill="none" stroke="${farbe}" stroke-width="1.2" stroke-dasharray="2.5 2.5"/><g transform="translate(32 32) scale(.82) translate(-32 -32)" fill="${farbe}" stroke="${farbe}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${motiv}</g></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
