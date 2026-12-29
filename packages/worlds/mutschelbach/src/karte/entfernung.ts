/** Eine Entfernung in Worten. Eigene Datei, damit Rechnendes am Server keine Karte lädt. */
export const entfernung = (m: number): string => (m < 1000 ? `${Math.round(m / 5) * 5} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`);
