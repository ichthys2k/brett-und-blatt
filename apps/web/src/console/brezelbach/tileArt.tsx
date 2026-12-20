import brezelUrl from '../../assets/mutschel/mutschel.webp';

/** Gemalte Brezel für die Kacheln auf Startseite und Bibliothek (#827); die Seite selbst lädt ihre Bilder über `art.tsx`. */
export function BrezelbachTileArt() {
  return <img src={brezelUrl} alt="" decoding="async" width={96} height={96} />;
}
