/*
 * Weltkrümmung (Testlink `kruemmung=…`): reine Rechnung ohne three. Die Welt bleibt flach, beim Zeichnen sinkt
 * alles mit dem Abstand zur Kamera ab wie auf einer Kugel mit Radius R: um d² / (2R). `k` ist 1 / (2R), 0 = aus.
 */

export const KRUEMMUNG_STUFEN = [
  { id: 'aus', name: 'Aus', radius: 0 },
  { id: 'leicht', name: 'Leicht', radius: 6000 },
  { id: 'mittel', name: 'Mittel', radius: 2500 },
  { id: 'stark', name: 'Stark', radius: 1000 },
  { id: 'kugel', name: 'Kugel', radius: 400 },
] as const;

export type KruemmungStufe = (typeof KRUEMMUNG_STUFEN)[number]['id'];

/** So krumm ist Mutschelbach ohne Testlink. */
export const KRUEMMUNG_STANDARD: KruemmungStufe = 'mittel';

/**
 * Welche Stärke gilt: ohne Testlink die Standardstärke, aber nur auf starken Geräten (Grafikstufe 2 und höher; Fire-Tablets
 * und schwache Handys bleiben darunter). Mit Testlink gilt die Wahl auf der Tafel auf jedem Gerät. In der Brille nie.
 */
export function wirksameStufe(wahl: KruemmungStufe, testlink: boolean, grafikStufe: number, brille: boolean): KruemmungStufe {
  return brille || (!testlink && grafikStufe < 2) ? 'aus' : wahl;
}

export const kVon = (stufe: KruemmungStufe): number => {
  const r = KRUEMMUNG_STUFEN.find((s) => s.id === stufe)!.radius;
  return r === 0 ? 0 : 1 / (2 * r);
};

/** Stufe aus der Adresse (`kruemmung=stark` oder `=3`); ohne Testlink `null`, ohne Wert „mittel“. */
export function stufeAusAdresse(adresse: string): KruemmungStufe | null {
  const treffer = /[?&]kruemmung(?:=([a-z0-9]*))?(?=[&#]|$)/.exec(adresse);
  if (!treffer) return null;
  const wert = treffer[1] ?? '';
  return KRUEMMUNG_STUFEN.find((s, i) => s.id === wert || String(i) === wert)?.id ?? 'mittel';
}

/**
 * Liegt eine Kugel (Mitte, Radius) ganz hinter dem Horizont? `hoehe` ist die Kamerahöhe über dem tiefsten Boden,
 * `abstand` der waagrechte Abstand zur Mitte, `spitze` die Höhe ihres höchsten Punkts über dem tiefsten Boden.
 * Hohe Dinge bleiben länger sichtbar, und von weit oben rückt der Horizont weg.
 */
export function hinterHorizont(k: number, hoehe: number, abstand: number, radius: number, spitze: number): boolean {
  if (k <= 0 || hoehe < 1) return false;
  return abstand - radius > (Math.sqrt(hoehe / k) + Math.sqrt(Math.max(0, spitze) / k)) * 1.05;
}
