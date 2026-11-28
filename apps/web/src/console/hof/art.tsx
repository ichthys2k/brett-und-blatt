/** Gemalte Bilder des Hofs (#988, H6): Pflanzen und Stationen; wo ein Bild fehlt, bleibt das Emoji. */
const FILES = import.meta.glob<string>('../../assets/hof/*.webp', { eager: true, query: '?url', import: 'default' });

const urlOf = (id: string): string | undefined => FILES[`../../assets/hof/${id}.webp`];

/** Das Bild zu `id` (Pflanze oder Station) oder, ohne Bild, das Emoji. */
export function HofArt({ id, emoji }: { id: string; emoji: string }) {
  const url = urlOf(id);
  if (!url) return <span aria-hidden="true">{emoji}</span>;
  return <img className="hof-art" src={url} alt="" aria-hidden="true" width={48} height={48} loading="lazy" draggable={false} />;
}
