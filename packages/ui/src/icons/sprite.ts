/*
 * Sprite der kleinen Symbole (Klasse S/W, #1512/#1514): 24er-Raster, `currentColor`, Strich 1,75 px, Gold nur als Zweitfarbe.
 * Neue Symbole nur hier eintragen (innerer Teil des SVG) und im Katalog (`catalog.ts`) benennen.
 */
export const SPRITE: Record<string, string> = {
  pokal: '<path d="M7 4h10v5a5 5 0 0 1-10 0z" fill="var(--bub-icon-gold,#c9962b)" stroke="none" opacity=".85"/><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4.5v1.5A3 3 0 0 0 7.5 10.5M17 6h2.5v1.5a3 3 0 0 1-3 3"/><path d="M12 14v4M8.5 20h7M9.5 18h5"/>',
  sanduhr: '<path d="M8 4h8v3.5L12 12l-4-4.5z" fill="var(--bub-icon-gold,#c9962b)" stroke="none" opacity=".85"/><path d="M6 3.5h12M6 20.5h12M8 3.5v4L12 12l-4 4.5v4M16 3.5v4L12 12l4 4.5v4"/>',
  schluessel: '<circle cx="8" cy="9" r="4.5" fill="var(--bub-icon-gold,#c9962b)" stroke="none" opacity=".85"/><circle cx="8" cy="9" r="4.5"/><path d="M11.2 12.2 20 21M16 17l2.5-2.5M18.5 19.5 21 17"/>',
  papierkorb: '<path d="M6.5 8h11l-1 12.5h-9z" fill="var(--bub-icon-gold,#c9962b)" stroke="none" opacity=".4"/><path d="M4 7h16M9.5 7V4.5h5V7M6.5 8l1 12.5h9l1-12.5M10 11v6M14 11v6"/>',
  schloss: '<rect x="5" y="10.5" width="14" height="10" rx="2" fill="var(--bub-icon-gold,#c9962b)" stroke="none" opacity=".85"/><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v3"/>',
  glocke: '<path d="M6 17c1-1.2 1.5-3 1.5-5.5a4.5 4.5 0 0 1 9 0c0 2.5.5 4.3 1.5 5.5z" fill="var(--bub-icon-gold,#c9962b)" stroke="none" opacity=".85"/><path d="M6 17c1-1.2 1.5-3 1.5-5.5a4.5 4.5 0 0 1 9 0c0 2.5.5 4.3 1.5 5.5zM12 4.5V3M10 20a2 2 0 0 0 4 0"/>',
  urkunde: '<path d="M7 4h11v13H9.5z" fill="var(--bub-icon-gold,#c9962b)" stroke="none" opacity=".4"/><path d="M7 4h11a1 1 0 0 1 1 1v12.5a2.5 2.5 0 0 1-2.5 2.5H6.5A2.5 2.5 0 0 0 9 17.5V6a2 2 0 0 0-2-2 2 2 0 0 0-2 2v1.5H9M12 9h4.5M12 12.5h4.5"/>',
  buch: '<path d="M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5z" fill="var(--bub-icon-gold,#c9962b)" stroke="none" opacity=".4"/><path d="M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5v13"/>',
  haken: '<circle cx="12" cy="12" r="9" fill="var(--bub-icon-gold,#c9962b)" stroke="none" opacity=".4"/><circle cx="12" cy="12" r="9"/><path d="m7.5 12.5 3 3 6-6.5"/>',
  warnung: '<path d="M12 4 21 19.5H3z" fill="var(--bub-icon-gold,#c9962b)" stroke="none" opacity=".5"/><path d="M12 4 21 19.5H3zM12 10v4.5M12 17v.2"/>',
  plus: '<circle cx="12" cy="12" r="9" fill="var(--bub-icon-gold,#c9962b)" stroke="none" opacity=".4"/><circle cx="12" cy="12" r="9"/><path d="M12 7.5v9M7.5 12h9"/>',
  lautsprecher: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="var(--bub-icon-gold,#c9962b)" stroke="none" opacity=".85"/><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  wuerfel: '<rect x="4" y="4" width="16" height="16" rx="3.5" fill="var(--bub-icon-gold,#c9962b)" stroke="none" opacity=".4"/><rect x="4" y="4" width="16" height="16" rx="3.5"/><path d="M8.5 8.5v.2M15.5 8.5v.2M12 12v.2M8.5 15.5v.2M15.5 15.5v.2"/>',
  schild: '<path d="M12 3.5 19 6v6c0 4-3 7-7 8.5C8 19 5 16 5 12V6z" fill="var(--bub-icon-gold,#c9962b)" stroke="none" opacity=".85"/><path d="M12 3.5 19 6v6c0 4-3 7-7 8.5C8 19 5 16 5 12V6zM12 3.5v17"/>',
  stern: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.7 1-5.9-4.3-4.1 5.9-.8z" fill="var(--bub-icon-gold,#c9962b)" stroke="none" opacity=".85"/><path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.7 1-5.9-4.3-4.1 5.9-.8z"/>',
  flamme: '<path d="M12 3c.5 3 4.5 5 4.5 10a4.5 4.5 0 0 1-9 0c0-2 1-3.2 2-4 0 1.2.6 2 1.3 2.2C10.5 8.5 11 5.5 12 3z" fill="var(--bub-icon-gold,#c9962b)" stroke="none" opacity=".85"/><path d="M12 3c.5 3 4.5 5 4.5 10a4.5 4.5 0 0 1-9 0c0-2 1-3.2 2-4 0 1.2.6 2 1.3 2.2C10.5 8.5 11 5.5 12 3z"/>',
  besen: '<path d="M10 13.5l4.5 4.5-3.5 3-6.5-1.5z" fill="var(--bub-icon-gold,#c9962b)" stroke="none" opacity=".85"/><path d="M20 4l-9.5 9.5M10 13.5l4.5 4.5-3.5 3-6.5-1.5zM8 15.5l3 3"/>',
  stecknadel: '<path d="M9 3.5h6l-1 6 3 3.5H7l3-3.5z" fill="var(--bub-icon-gold,#c9962b)" stroke="none" opacity=".85"/><path d="M9 3.5h6l-1 6 3 3.5H7l3-3.5zM12 13v7.5"/>',
  kette: '<path d="M10 14l4-4M8.5 11.5l-2.2 2.2a3.5 3.5 0 0 0 5 5l2.2-2.2M15.5 12.5l2.2-2.2a3.5 3.5 0 0 0-5-5L10.5 7.5"/>',
  zahnrad: '<circle cx="12" cy="12" r="6" fill="var(--bub-icon-gold,#c9962b)" stroke="none" opacity=".4"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
};
