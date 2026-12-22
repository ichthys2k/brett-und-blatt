/*
 * Eigene Aufbauten an den Portalen zu den Strategie-Welten (Refs #2161): Farbpinsel und Farbtöpfe fürs Farbenland,
 * Teamfahnen und Ofen für die Schneeball-Arena. Dafür gibt es keine Kenney-Modelle; die Bühne fasst die Grundkörper je
 * Portal zu einem Netz zusammen (ein Zeichenaufruf). Reine Daten ohne three und DOM.
 *
 * Koordinaten relativ zum Portal: `a` quer zur Öffnung (positiv: rechts, von vorn gesehen), `y` über dem Boden,
 * `d` nach vorn (zur Seite, aus der man kommt).
 */

export interface DekoTeil {
  form: 'kasten' | 'zylinder' | 'kegel' | 'kugel';
  /** Mitte `[a, y, d]` in Metern. */
  p: readonly [number, number, number];
  /** Ausdehnung `[quer, hoch, tief]` in Metern (vor der Kippung). */
  g: readonly [number, number, number];
  farbe: string;
  /** Kippung um die Tiefenachse in Grad (90: liegt quer). */
  kipp?: number;
}

export interface PortalDeko {
  teile: readonly DekoTeil[];
  /** Kästen `[a0, d0, a1, d1]`, durch die man nicht gehen kann. */
  blocker: readonly (readonly [number, number, number, number])[];
}

/** Die Farben der beiden Teams wie in den Strategie-Welten (`TEAM_INFO`). */
const BRETT = '#2f66c4';
const BLATT = '#e0701c';

const BUNT = ['#e23b3b', '#f08a1d', '#f5cd23', '#3fae49', '#2f7fd6', '#7d4bc4'] as const;

function farbenland(): PortalDeko {
  const teile: DekoTeil[] = [];
  const blocker: [number, number, number, number][] = [];
  const kasten = (p: DekoTeil['p'], g: DekoTeil['g'], farbe: string) => void teile.push({ form: 'kasten', p, g, farbe });
  const zylinder = (p: DekoTeil['p'], g: DekoTeil['g'], farbe: string) => void teile.push({ form: 'zylinder', p, g, farbe });
  // Torbogen aus bunten Klötzen: zwei Pfosten und ein Sturz, darunter Farbnasen.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i += 1) kasten([s * 2.3, 0.42 + i * 0.84, 0], [0.8, 0.84, 0.8], BUNT[(s < 0 ? i : 5 - i) % BUNT.length]!);
    blocker.push([s * 2.3 - 0.4, -0.4, s * 2.3 + 0.4, 0.4]);
  }
  for (let i = 0; i < 7; i += 1) kasten([(i - 3) * 0.77, 4.55, 0], [0.77, 0.7, 0.9], BUNT[(i + 1) % BUNT.length]!);
  [0.5, 0.25, 0.7, 0.3, 0.55].forEach((l, i) => kasten([(i - 2) * 0.72, 4.2 - l / 2, 0.36], [0.2, l, 0.12], BUNT[(i + 2) % BUNT.length]!));
  // Zwei riesige Pinsel, nach außen gelehnt: Stiel, Blechzwinge, breite helle Borsten mit Farbe an der Spitze.
  for (const [s, farbe] of [[-1, BRETT], [1, BLATT]] as const) {
    const fuss = s * 3.15;
    const kipp = -s * 13;
    const rad = (kipp * Math.PI) / 180;
    /** Ein Teil des Pinsels in `t` Metern Abstand vom Fuß entlang der gekippten Achse. */
    const stueck = (form: DekoTeil['form'], t: number, g: DekoTeil['g'], f: string) => void teile.push({ form, p: [fuss - Math.sin(rad) * t, Math.cos(rad) * t, 0], g, farbe: f, kipp });
    stueck('kugel', 0.2, [0.42, 0.5, 0.42], '#c58a4a');
    stueck('zylinder', 1.8, [0.3, 3.2, 0.3], '#c58a4a');
    stueck('zylinder', 3.45, [0.46, 0.3, 0.42], '#c58a4a');
    stueck('kasten', 3.95, [0.92, 0.72, 0.42], '#c9ced6');
    stueck('kasten', 3.72, [0.96, 0.09, 0.46], '#8d949e');
    stueck('kasten', 4.18, [0.96, 0.09, 0.46], '#8d949e');
    stueck('kasten', 4.75, [1.02, 0.9, 0.36], '#ecd7a6');
    stueck('kasten', 5.45, [1.08, 0.55, 0.4], farbe);
    for (const [q, l] of [[-0.36, 0.55], [0, 0.75], [0.36, 0.5]] as const) {
      const t = 5.7 + l / 2;
      teile.push({ form: 'kegel', p: [fuss - Math.sin(rad) * t + Math.cos(rad) * q, Math.cos(rad) * t + Math.sin(rad) * q, 0], g: [0.38, l, 0.36], farbe, kipp });
    }
    blocker.push([fuss - 0.3, -0.3, fuss + 0.3, 0.3]);
  }
  // Farbtöpfe mit Farbe bis zum Rand, eine Nase läuft vorn herunter.
  const toepfe = [
    [-3.1, 1.5, 1.15, 0.95, BRETT],
    [-4.3, 0.6, 0.95, 0.7, '#f5cd23'],
    [3.1, 1.5, 1.15, 0.95, BLATT],
    [4.3, 0.6, 0.95, 0.7, '#3fae49'],
  ] as const;
  for (const [a, d, w, h, farbe] of toepfe) {
    zylinder([a, h / 2, d], [w, h, w], '#e8e6df');
    zylinder([a, h * 0.5, d], [w + 0.04, h * 0.3, w + 0.04], farbe);
    zylinder([a, h, d], [w + 0.14, 0.1, w + 0.14], '#9aa0a8');
    zylinder([a, h + 0.06, d], [w - 0.06, 0.08, w - 0.06], farbe);
    kasten([a + 0.1, h - 0.2, d + w / 2 + 0.02], [0.2, 0.42, 0.08], farbe);
    blocker.push([a - w / 2, d - w / 2, a + w / 2, d + w / 2]);
  }
  // Eingefärbter Boden: links Team Brett, rechts Team Blatt (flach, begehbar).
  const kleckse = [
    [-1.2, 1.7, 1.9, BRETT],
    [-2.2, 2.9, 1.2, BRETT],
    [-0.5, 3.2, 0.7, BRETT],
    [-3.9, 2.6, 0.8, BRETT],
    [1.2, 1.9, 1.8, BLATT],
    [2.3, 3.0, 1.25, BLATT],
    [0.45, 3.5, 0.6, BLATT],
    [3.9, 2.5, 0.75, BLATT],
    [0.05, 2.45, 0.45, '#f5cd23'],
    [-1.7, 3.9, 0.4, '#3fae49'],
    [1.6, 4.1, 0.35, '#7d4bc4'],
  ] as const;
  kleckse.forEach(([a, d, w, farbe], i) => zylinder([a, 0.08 + i * 0.002, d], [w, 0.03, w * 0.8], farbe));
  return { teile, blocker };
}

function arena(): PortalDeko {
  const teile: DekoTeil[] = [];
  const kasten = (p: DekoTeil['p'], g: DekoTeil['g'], farbe: string, kipp?: number) => void teile.push({ form: 'kasten', p, g, farbe, ...(kipp ? { kipp } : {}) });
  const zylinder = (p: DekoTeil['p'], g: DekoTeil['g'], farbe: string) => void teile.push({ form: 'zylinder', p, g, farbe });
  const karo = (a: number, y: number, d: number, m: number) => kasten([a, y, d], [m * 0.75, m * 0.75, 0.04], '#ffffff', 45);
  /** Ein schräges Blatt mit Mittelrippe und Stiel. */
  const blatt = (a: number, y: number, d: number, m: number, seite: 1 | -1) => {
    teile.push({ form: 'kugel', p: [a, y, d], g: [m * 0.68, m * 1.2, 0.08], farbe: '#ffffff', kipp: -45 });
    kasten([a - m * 0.12, y - m * 0.12, d + seite * 0.045], [0.06, m * 1.25, 0.02], BLATT, -45);
  };
  // Teamfahnen auf den beiden Türmen und als Banner an ihrer Front: Brett mit Karo, Blatt mit Blatt.
  for (const [s, farbe] of [[-1, BRETT], [1, BLATT]] as const) {
    const a = s * 2.9;
    zylinder([a, 5.4, 0], [0.16, 3.6, 0.16], '#6b4a2b');
    teile.push({ form: 'kugel', p: [a, 7.28, 0], g: [0.3, 0.3, 0.3], farbe: '#ffd21f' });
    kasten([a + s * 0.86, 6.55, 0], [1.56, 1.1, 0.08], farbe);
    kasten([a, 2.35, 0.86], [1.0, 2.0, 0.08], farbe);
    kasten([a, 3.4, 0.86], [1.2, 0.12, 0.14], '#6b4a2b');
    for (const [za, zy, zd, m] of [[a + s * 0.86, 6.55, 0.06, 0.55], [a, 2.45, 0.92, 0.6]] as const) {
      if (s < 0) karo(za, zy, zd, m);
      else blatt(za, zy, zd, m, 1);
      // Rückseite der Fahne.
      if (zd < 0.5) {
        if (s < 0) karo(za, zy, -zd, m);
        else blatt(za, zy, -zd, m, -1);
      }
    }
  }
  // Teamfarbene Sockel unter den Schneemännern (die Schneemänner sind Kenney-Modelle).
  for (const [a, d, farbe] of SCHNEEMAENNER) zylinder([a, 0.09, d], [1.5, 0.14, 1.5], farbe < 0 ? BRETT : BLATT);
  // Schneebahn zum Tor mit Mittellinie.
  kasten([0, 0.07, 2.2], [3.4, 0.03, 4.0], '#f4f8ff');
  kasten([0, 0.09, 2.2], [0.14, 0.02, 4.0], '#e8414f');
  // Ofen zum Trocknen: gemauerter Kasten mit glühendem Loch und Schornstein.
  const o = 5.0;
  kasten([o, 0.6, -0.2], [1.3, 1.2, 1.1], '#a4533c');
  kasten([o, 1.28, -0.2], [1.5, 0.16, 1.3], '#6d6f76');
  kasten([o, 0.5, 0.36], [0.72, 0.62, 0.06], '#2b1d18');
  kasten([o, 0.4, 0.4], [0.5, 0.3, 0.04], '#ff8a1f');
  kasten([o, 0.6, 0.41], [0.22, 0.2, 0.04], '#ffd21f');
  zylinder([o + 0.3, 1.9, -0.4], [0.34, 1.1, 0.34], '#55585f');
  return { teile, blocker: [[o - 0.65, -0.75, o + 0.65, 0.35]] };
}

/** Plätze der Schneemänner an der Arena `[a, d, Team]`: je zwei auf jeder Seite, wie auf den Wegen im Spiel. */
export const SCHNEEMAENNER: readonly (readonly [number, number, -1 | 1])[] = [
  [-3.9, 1.7, -1],
  [-2.7, 3.6, -1],
  [3.9, 1.7, 1],
  [2.7, 3.6, 1],
];

export const PORTAL_DEKO: Readonly<Record<string, PortalDeko>> = {
  farbenland: farbenland(),
  'schneeball-arena': arena(),
};
