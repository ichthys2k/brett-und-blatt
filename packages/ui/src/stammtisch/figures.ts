/**
 * Figuren des Märchenstammtischs (#1069): Name am Platz. Die Kennung ist zugleich der Teil hinter `mst-` in der
 * Bot-Kennung und im Porträt (`portraits/mst-<id>.webp`). Die Spielstile stehen im jeweiligen Spiel (Poker:
 * `STAMMTISCH_STYLES`), die Zeilen in `lines.ts`.
 */
export const FIGURES: Readonly<Record<string, { name: string }>> = {
  ruebezahl: { name: 'Rübezahl' },
  muenchhausen: { name: 'Baron Münchhausen' },
  rotkaeppchen: { name: 'Rotkäppchen' },
  wolf: { name: 'Der Wolf' },
  rumpelstilzchen: { name: 'Rumpelstilzchen' },
  schulz: { name: 'Herr Schulz' },
  seehas: { name: 'Der Seehas' },
  eulenspiegel: { name: 'Till Eulenspiegel' },
  frauholle: { name: 'Frau Holle' },
  kater: { name: 'Der gestiefelte Kater' },
  mephisto: { name: 'Mephisto' },
  faust: { name: 'Doktor Faust' },
};

/** Name der Figur zu einer Bot-Kennung (`mst-wolf` → „Der Wolf“) oder `null`. */
export function figureName(botId: string | undefined | null): string | null {
  return botId && botId.startsWith('mst-') ? (FIGURES[botId.slice(4)]?.name ?? null) : null;
}
