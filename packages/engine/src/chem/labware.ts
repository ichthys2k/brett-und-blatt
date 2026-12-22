/* Laborgeräte und Gefahrenpiktogramme (#2006), selbst gezeichnet. Kein Name steht im Bild; der Alternativtext beschreibt nur die Form. */
import { ACCENT, BLUE, circle, ellipse, fmt, INK, line, path, rect } from './draw';

export interface LabDevice {
  key: string;
  name: string;
  /** Beschreibung ohne Namen, für Bildschirmleser. */
  shape: string;
  body: string;
}

const marks = (x: number, y0: number, step: number, n: number, len = 8): string => Array.from({ length: n }, (_, i) => line(x, y0 + i * step, x + (i % 5 === 0 ? len * 1.6 : len), y0 + i * step, 1.2)).join('');
const water = (d: string): string => path(d, BLUE, 0.35, 0);

/** Geräte mit fester Nummer (Platz + 1); Zeichenfläche 140 × 150. Neue kommen ans Ende. */
export const LAB_DEVICES: readonly LabDevice[] = [
  { key: 'becherglas', name: 'Becherglas', shape: 'Breites Glasgefäß mit geraden Wänden und Ausguss', body: water('M36 80 H104 V122 Q104 130 96 130 H44 Q36 130 36 122 Z') + path('M26 26 L36 34 V122 Q36 130 44 130 H96 Q104 130 104 122 V28', 'none', 1, 3) + path('M26 26 H104', 'none', 1, 3) + marks(84, 60, 12, 5) },
  { key: 'erlenmeyerkolben', name: 'Erlenmeyerkolben', shape: 'Kegelförmiges Glasgefäß mit flachem Boden und engem Hals', body: water('M42 94 L98 94 L113 122 Q116 132 106 132 H34 Q24 132 27 122 Z') + path('M58 20 V56 L27 122 Q24 132 34 132 H106 Q116 132 113 122 L82 56 V20', 'none', 1, 3) + path('M53 20 H87', 'none', 1, 4) },
  { key: 'reagenzglas', name: 'Reagenzglas', shape: 'Schmales Glasröhrchen mit rundem Boden', body: water('M58 82 H82 V120 A12 12 0 0 1 58 120 Z') + path('M58 16 V120 A12 12 0 0 0 82 120 V16', 'none', 1, 3) + path('M54 16 H86', 'none', 1, 4) },
  { key: 'messzylinder', name: 'Messzylinder', shape: 'Hohes schmales Standgefäß mit Skala, Ausguss und breitem Fuß', body: water('M56 66 H86 V126 H56 Z') + path('M48 14 L56 20 V126 H86 V14 Z', 'none', 1, 3) + path('M38 134 L46 126 H96 L104 134 Z', INK, 0.25, 3) + marks(58, 32, 9, 10, 6) },
  { key: 'gasbrenner', name: 'Gasbrenner (Bunsenbrenner)', shape: 'Senkrechtes Metallrohr auf rundem Fuß mit Schlauchanschluss und Flamme', body: path('M70 6 Q88 32 78 50 H62 Q52 32 70 6 Z', BLUE, 0.35, 2, BLUE) + path('M70 26 Q77 40 74 50 H66 Q63 40 70 26 Z', BLUE, 0.7, 0) + rect(62, 52, 16, 62, INK, 0.12, 3) + rect(58, 90, 24, 14, INK, 0.3, 2.5) + circle(70, 97, 3.5, INK, 1, 0) + path('M62 118 H30 V112 M30 118 V124', 'none', 1, 4) + path('M80 118 H96', 'none', 1, 3) + rect(96, 111, 7, 14, INK, 0.4, 2) + rect(60, 112, 20, 14, INK, 0.2, 3) + path('M36 138 Q38 126 58 126 H82 Q102 126 104 138 Z', INK, 0.25, 3) },
  { key: 'trichter', name: 'Trichter', shape: 'Kegel mit weiter Öffnung oben und dünnem Rohr unten', body: path('M22 28 H118 L78 80 V132 L62 124 V80 Z', INK, 0.08, 3) + ellipse(70, 28, 48, 8, 'none', 1, 3) },
  { key: 'pipette', name: 'Pipette (Tropfpipette)', shape: 'Dünnes Glasrohr mit Spitze unten und Gummihütchen oben', body: path('M60 40 Q54 10 70 8 Q86 10 80 40 Z', ACCENT, 0.6, 3) + path('M62 40 V104 L67 124 V136 H73 V124 L78 104 V40 Z', 'none', 1, 3) + water('M63.5 82 H76.5 V104 L72 123 V134 H68 V123 L63.5 104 Z') },
  { key: 'rundkolben', name: 'Rundkolben', shape: 'Kugelförmiges Glasgefäß mit langem engem Hals', body: water('M30.6 98 A40 40 0 0 0 109.4 98 Z') + path('M60 12 V52.5 A40 40 0 1 0 80 52.5 V12', 'none', 1, 3) + path('M55 12 H85', 'none', 1, 4) },
  { key: 'spatel', name: 'Spatel', shape: 'Dünner Metallstab, ein Ende flach, ein Ende löffelförmig', body: `<g transform="rotate(35 70 75)">${rect(66, 26, 8, 92, INK, 0.25, 2.5, INK, 2)}${path('M61 2 H79 V28 H61 Z', INK, 0.25, 2.5)}${ellipse(70, 130, 11, 18, INK, 0.25, 2.5)}${ellipse(70, 131, 6, 11, 'none', 1, 1.5)}</g>` },
  { key: 'tiegelzange', name: 'Tiegelzange', shape: 'Zange aus zwei gekreuzten Metallarmen mit Griffringen und gebogenen Spitzen', body: path('M32 118 L76 62 Q92 42 84 22 L74 12', 'none', 1, 5) + path('M108 118 L64 62 Q48 42 56 22 L66 12', 'none', 1, 5) + circle(70, 69.5, 4, INK, 1, 0) + circle(25, 127, 11, 'none', 1, 4.5) + circle(115, 127, 11, 'none', 1, 4.5) },
  { key: 'schutzbrille', name: 'Schutzbrille', shape: 'Brille mit großen Gläsern, Seitenschutz und Bügeln', body: path('M20 60 Q20 48 34 48 H106 Q120 48 120 60 V82 Q120 98 102 98 H88 Q78 98 74 86 Q70 80 66 86 Q62 98 52 98 H38 Q20 98 20 82 Z', BLUE, 0.25, 4) + path('M20 60 L8 56 M120 60 L132 56', 'none', 1, 5) + path('M34 60 L48 58 M88 60 L102 58', 'none', 1, 2) + path('M27 56 V90 M113 56 V90', 'none', 1, 1.5) },
  { key: 'dreifuss', name: 'Dreifuß mit Drahtnetz', shape: 'Metallring auf drei Beinen mit aufgelegtem Netz', body: path('M34 48 L20 134 M106 48 L120 134 M70 54 V138', 'none', 1, 4) + ellipse(70, 46, 42, 9, 'none', 1, 4) + path('M22 38 H118 M30 32 H110 M34 44 H106 M34 30 L26 44 M52 30 L48 46 M70 30 V46 M88 30 L92 46 M106 30 L114 44', 'none', 1, 1.5) },
  { key: 'stativ', name: 'Stativ mit Klemme', shape: 'Senkrechte Stange auf schwerer Platte mit seitlicher Klemme', body: rect(20, 126, 96, 12, INK, 0.35, 3) + line(40, 10, 40, 126, 5) + rect(33, 46, 14, 14, INK, 0.5, 2.5) + line(47, 53, 88, 53, 4) + path('M88 53 Q92 38 110 38 M88 53 Q92 68 110 68', 'none', 1, 4) + path('M33 53 H24 M24 48 V58', 'none', 1, 3) },
  { key: 'abdampfschale', name: 'Abdampfschale (Porzellanschale)', shape: 'Flache runde Schale mit kleinem Ausguss', body: path('M14 56 L24 62 Q34 108 56 112 H84 Q108 108 118 60 Z', INK, 0.08, 3) + path('M14 56 Q66 44 118 60', 'none', 1, 3) + path('M24 62 Q70 74 118 60', 'none', 1, 2) },
  { key: 'moerser', name: 'Mörser mit Pistill', shape: 'Dicke Schale mit einem Stößel darin', body: `<g transform="rotate(35 82 50)">${rect(76, 2, 12, 66, INK, 0.25, 3, INK, 5)}</g>` + path('M24 66 H116 Q114 112 88 118 V128 H52 V118 Q26 112 24 66 Z', INK, 0.12, 3.5) + path('M18 66 H122', 'none', 1, 4) },
  { key: 'holzklammer', name: 'Reagenzglasklammer (Holzklammer)', shape: 'Lange Klammer aus zwei Holzteilen mit Feder', body: path('M8 66 L98 58 Q104 50 112 54 L130 58 V66 Q112 62 104 70 L8 76 Z', ACCENT, 0.3, 2.5) + path('M20 96 L98 84 Q104 92 112 88 L130 84 V76 Q112 80 104 72 L20 84 Z', ACCENT, 0.3, 2.5) + path('M66 56 V92 M72 56 V92 M78 55 V91', 'none', 1, 2.5) },
  { key: 'buerette', name: 'Bürette', shape: 'Sehr langes dünnes Glasrohr mit Skala und Hahn vor der Spitze', body: water('M64 32 H76 V108 H64 Z') + path('M64 6 V108 L68 116 V142 H72 V116 L76 108 V6', 'none', 1, 2.5) + rect(56, 116, 28, 8, INK, 0.5, 2) + path('M84 112 V128', 'none', 1, 4) + marks(65, 16, 7, 13, 4) },
  { key: 'waage', name: 'Laborwaage', shape: 'Flaches Gerät mit Platte oben und Digitalanzeige', body: ellipse(70, 62, 44, 8, INK, 0.15, 3) + path('M62 70 V82 H78 V70', 'none', 1, 3) + path('M22 82 H118 L126 124 H14 Z', INK, 0.12, 3) + rect(44, 94, 52, 18, BLUE, 0.35, 2.5) + path('M54 98 V108 M64 98 V108 M74 98 V108 M84 98 V108', 'none', 1, 2) },
  { key: 'uhrglas', name: 'Uhrglas', shape: 'Flach gewölbte runde Glasscheibe', body: path('M14 66 Q70 116 126 66', 'none', 1, 3.5) + path('M14 66 Q70 48 126 66 Q70 84 14 66 Z', BLUE, 0.2, 2) },
  { key: 'scheidetrichter', name: 'Scheidetrichter', shape: 'Tropfenförmiges Glasgefäß mit Stopfen oben und Hahn unten, zwei Schichten', body: path('M36 62 A36 36 0 0 0 104 62 Z', ACCENT, 0.3, 0) + water('M43 74 H97 Q88 98 73 108 H67 Q52 98 43 74 Z') + path('M62 16 V24 Q34 32 34 54 Q36 90 66 108 V142 H74 V108 Q104 90 106 54 Q106 32 78 24 V16 Z', 'none', 1, 3) + rect(62, 6, 16, 11, INK, 0.4, 2.5) + rect(56, 112, 28, 8, INK, 0.5, 2) + path('M84 108 V124', 'none', 1, 4) },
];

const BLACK = '#111111';
const b = (d: string, width = 0, fill = BLACK): string => path(d, fill, 1, width, BLACK);
const dot = (x: number, y: number, r: number, fill = BLACK): string => circle(x, y, r, fill, 1, 0);

/** Flamme mit Fuß bei (x, y), Höhe etwa 46 · k. */
const flame = (x: number, y: number, k: number): string => {
  const p = (dx: number, dy: number) => `${fmt(x + dx * k)} ${fmt(y + dy * k)}`;
  return (
    b(`M${p(-6, 0)} C${p(-24, -8)} ${p(-20, -24)} ${p(-13, -32)} C${p(-12, -26)} ${p(-9, -24)} ${p(-7, -24)} C${p(-10, -36)} ${p(-2, -44)} ${p(5, -50)} C${p(3, -38)} ${p(12, -36)} ${p(13, -24)} C${p(16, -26)} ${p(17, -29)} ${p(16, -33)} C${p(25, -20)} ${p(22, -6)} ${p(6, 0)} Z`) +
    path(`M${p(-3, -1)} C${p(-13, -8)} ${p(-7, -18)} ${p(1, -26)} C${p(1, -18)} ${p(8, -16)} ${p(8, -9)} C${p(8, -5)} ${p(6, -2)} ${p(3, -1)} Z`, '#ffffff', 1, 0)
  );
};

/** Hand (Seitenansicht) mit Vertiefung, für die Ätzwirkung. */
export const GHS: readonly { name: string; shape: string; body: string }[] = [
  {
    name: 'Explodierende Bombe',
    shape: 'eine zerplatzende Kugel mit wegfliegenden Splittern',
    body: b('M52 84 A19 19 0 0 1 60 64 L66 70 L69 60 L76 68 L85 63 L83 72 A19 19 0 1 1 52 84 Z') + line(57, 58, 44, 40, 3.5, BLACK) + line(69, 54, 69, 32, 3.5, BLACK) + line(82, 57, 94, 38, 3.5, BLACK) + line(90, 66, 110, 58, 3.5, BLACK) + b('M36 50 l7 2 l-4 6 Z M54 30 l7 -3 l1 8 Z M80 28 l8 1 l-5 6 Z M104 44 l7 4 l-7 4 Z M34 66 l9 0 l-4 7 Z M100 72 l9 2 l-6 6 Z M44 74 l6 -2 l-2 7 Z') + line(48, 62, 40, 57, 3, BLACK),
  },
  { name: 'Flamme', shape: 'eine Flamme über einer Linie', body: flame(70, 92, 1.15) + line(46, 98, 94, 98, 5, BLACK) },
  { name: 'Flamme über einem Kreis', shape: 'ein Ring mit einer Flamme darüber', body: circle(70, 87, 14, 'none', 1, 6, BLACK) + flame(70, 74, 0.85) + line(46, 107, 94, 107, 5, BLACK) },
  { name: 'Gasflasche', shape: 'eine liegende Gasflasche', body: `<g transform="rotate(-25 70 72)">${b('M34 62 H86 Q98 62 100 69 H108 V77 H100 Q98 84 86 84 H34 Q30 84 30 80 V66 Q30 62 34 62 Z')}${path('M38 67 H84', 'none', 1, 2.5, '#ffffff')}</g>` },
  {
    name: 'Ätzwirkung',
    shape: 'zwei Reagenzgläser, aus denen es auf eine Platte und auf eine Hand tropft, beide werden zerfressen',
    body:
      `<g transform="rotate(68 50 45)">${rect(45, 28, 10, 32, '#ffffff', 1, 2.5, BLACK, 5)}${rect(46.5, 44, 7, 14, BLACK, 1, 0, BLACK, 3)}</g>` +
      `<g transform="rotate(-68 91 45)">${rect(86, 28, 10, 32, '#ffffff', 1, 2.5, BLACK, 5)}${rect(87.5, 44, 7, 14, BLACK, 1, 0, BLACK, 3)}</g>` +
      dot(37, 58, 2.6) + dot(37, 67, 2.6) + dot(37, 76, 2.6) + dot(105, 58, 2.6) + dot(105, 67, 2.6) + dot(104, 76, 2.6) +
      b('M24 82 H31 Q33 90 38 88 Q42 90 44 82 H62 V90 H24 Z') +
      b('M72 88 Q84 78 96 82 Q98 90 103 88 Q107 90 110 83 L118 84 V93 H94 Q82 100 72 95 Z') +
      path('M35 80 Q31 75 34 71 M42 80 Q45 75 42 71 M99 80 Q96 75 98 71 M109 80 Q112 75 110 71', 'none', 1, 1.8, BLACK),
  },
  {
    name: 'Totenkopf mit gekreuzten Knochen',
    shape: 'ein Totenkopf mit gekreuzten Knochen',
    body:
      line(44, 84, 96, 106, 6, BLACK) + line(96, 84, 44, 106, 6, BLACK) + [[42, 81], [40, 87], [98, 81], [100, 87], [42, 109], [40, 103], [98, 109], [100, 103]].map(([x, y]) => dot(x!, y!, 4.2)).join('') +
      b('M70 34 C48 34 44 52 47 64 C48 70 55 70 56 74 L57 85 Q70 91 83 85 L84 74 C85 70 92 70 93 64 C96 52 92 34 70 34 Z') +
      ellipse(60, 61, 6.5, 6, '#ffffff', 1, 0) + ellipse(80, 61, 6.5, 6, '#ffffff', 1, 0) + path('M70 66 L66 74 H74 Z', '#ffffff', 1, 0) + path('M63 79 V86 M70 80 V88 M77 79 V86', 'none', 1, 2, '#ffffff'),
  },
  { name: 'Ausrufezeichen', shape: 'ein dickes Ausrufezeichen', body: b('M62 36 Q62 30 70 30 Q78 30 78 36 L75 80 Q74 84 70 84 Q66 84 65 80 Z') + dot(70, 97, 8) },
  {
    name: 'Gesundheitsgefahr',
    shape: 'der Oberkörper eines Menschen mit einem hellen Stern in der Brust',
    body: circle(70, 40, 11, BLACK, 1, 0) + b('M63 50 H77 L79 56 Q98 58 100 74 L102 104 H38 L40 74 Q42 58 61 56 Z') + path('M70 60 L74 72 L86 66 L79 77 L92 83 L78 85 L82 98 L71 89 L62 100 L63 86 L48 86 L61 78 L52 67 L66 73 Z', '#ffffff', 1, 0),
  },
  {
    name: 'Umwelt',
    shape: 'ein kahler Baum am Wasser, davor ein toter Fisch',
    body:
      path('M56 88 V44 M56 62 L43 48 M56 54 L68 40 M49 55 L41 56 M63 46 L70 48 M56 72 L66 62', 'none', 1, 4, BLACK) +
      b('M28 88 H66 Q74 84 80 90 Q72 96 78 102 H42 Z') +
      path('M80 96 Q92 80 108 88 L117 82 L115 97 L106 93 Q92 104 80 96 Z', '#ffffff', 1, 2.5, BLACK) + path('M85 90 l5 5 m0 -5 l-5 5', 'none', 1, 1.8, BLACK) +
      path('M72 106 Q84 100 94 105 T112 102', 'none', 1, 3, BLACK),
  },
];

/** Piktogramm in der roten Raute auf weißem Grund. */
export const ghsBody = (nr: number): string => path('M70 6 L134 70 L70 134 L6 70 Z', '#ffffff', 1, 7, '#d0021b') + `<g transform="translate(7 7) scale(0.9)">${GHS[nr - 1]!.body}</g>`;
