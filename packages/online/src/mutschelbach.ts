/**
 * Öffentliche Instanzen der Stadt (Paket D2, #2161): Mutschelbach ist die öffentliche Hauptlobby. Wie zuvor das Dorf
 * (`dorf.ts`) und die Taverne (`tavern.ts`) gibt es feste, reservierte Raumcodes („Mutschelbach 1“ … „Mutschelbach 7“);
 * wer eintritt, bekommt die erste Instanz mit freiem Platz. Fremde sehen die gewählten Namen, es gibt keine Sprache,
 * nur Melden und Ausblenden. Der Raum ist serverseitig derselbe Raumtyp wie das frühere öffentliche Dorf
 * (`Room.makeDorf`, `RoomMessage.dorf`): öffentlicher Welt-Raum mit 64 Plätzen, `voiceOff: 'public'`, `Room.moderated()`.
 * Die Dorf-Codes bleiben reserviert (`isDorfCode`), damit alte Räume nicht kollidieren; das Dorf selbst ist nur noch
 * ein Experiment mit privaten Räumen.
 */
import { ROOM_EMOJIS } from './codes';
import { DORF_CAPACITY, isDorfCode } from './dorf';
import { isTavernCode } from './tavern';

/**
 * Schalter für den öffentlichen Einstieg: Mit `false` startet die Stadt immer allein und bietet nur „Raum öffnen“ an
 * (Notbremse, falls die Schutzfunktionen der Bühne nicht rechtzeitig fertig sind). Standard: an.
 */
export const MUTSCHELBACH_PUBLIC = true;

/**
 * Der Boden des Stausees als Raster: Wer mit anderen Türme baut, springt vom Rand auf seinen Sockel (`SEE_SOCKEL`). 8 m Abstand,
 * also liegt jeder Sockel höchstens 5,7 m neben einem Punkt.
 */
const stauseeBoden = (x: number, y: number, z: number): (readonly [number, number, number])[] =>
  [-32, -24, -16, -8, 0, 8, 16, 24, 32].flatMap((dx) => [-24, -16, -8, 0, 8, 16, 24].map((dz) => [x + dx, y, z + dz] as const));

/**
 * Feste Reiseziele der Stadt (#2251): Schnellreise je Stadtteil (der Markt ist auch der Start). Raum und Empfänger lassen
 * Sprünge dorthin zu, sonst blieben Reisende für die anderen unsichtbar. Muss zu `SCHNELLREISE` und `LANDZIELE` der Welt
 * passen (Tests dort); neue Fernreisen (Ballon, ferne Länder) kommen hier dazu.
 */
export const MUTSCHELBACH_TRAVEL_TARGETS: readonly (readonly [number, number, number])[] = [
  [0, 0, 5.4],
  [-17, 0, -27.6],
  [33.6, 0, 21],
  [-27, 0, 9],
  [33, 0, -5.5],
  // Start des Glockenlaufs (Parcours im Kirchviertel; mit `stadt=neu` vor der östlichen Mauer).
  [17, 0, -21],
  [129, 0, -21],
  // Neue Stadt (`stadt=neu`): Kirchberg (oben auf der 4 m hohen Kuppe), Gelehrtenhof und Torviertel. Ohne den Schalter
  // liegen die Punkte als freies Land vor der alten Mauer.
  [54, 4, -65],
  [-68, 0, 68],
  [6, 0, 80],
  // Minigolf-Park vor dem Nordtor (#2112): Eingang und die Abschläge der Bahnen 2 bis 9.
  [-11.3, 0, -69],
  [-25.3, 0, -69],
  [-37.3, 0, -69],
  [-57, 0, -67.3],
  [-58.7, 0, -81],
  [-26.7, 0.1, -81],
  [-9.3, 0.3, -93],
  [-27.3, 0.4, -99],
  [-58, 0.4, -103.7],
  // Nebenwelten (#2258): Ankunft in den Albhöhlen und der Miniaturwelt und zurück vor die Tore (samt Ausweichplätzen).
  [3600, 0, 18],
  [3600, 0, 623],
  [-72.4, 0.7, 566],
  [-90.4, 1.1, 590],
  [-214.6, 1.6, 718],
  [152, 0.6, 124.6],
  [170, 0.8, 137.6],
  [130, 0.4, 143.6],
  // Gestüt Marbach auf der Alb: „Zum Gestüt“ und Ankunft zur Reitstunde (`pferd/marbach.ts` der Welt).
  [718, 71.7, 699],
  [730, 71.6, 677],
  // Land rund um die Stadt (#2366, `reiseziele.ts` der Welt): Echaz-Auen, Buchenwald, Sonnensteine, Streuobstwiese und
  // Achalm mit Ausweichplätzen, dann Albpass und Savanne (und unten Bambusberge, Regenwald und Wüste). Die Tore der Nebenwelten stehen oben.
  [-10, 6.6, 236],
  [10, 6.7, 240],
  [-30, 5.1, 224],
  [-222, 0.8, -170],
  [-240, 0.6, -164],
  [-196, 1.3, -146],
  [-224, 9, 136],
  [-214, 9.6, 130],
  [-236, 8.2, 142],
  [132, 1.6, 80],
  [112, 0.7, 84],
  [148, 2, 72],
  [380, 11.1, -163],
  [402, 15.7, -159],
  [364, 9, -159],
  [-192, 96.6, 1212],
  [-178, 3.5, 1718],
  // Dieselben beiden in der neuen Landschaft; die alten bleiben für Geräte mit älterem Stand.
  [-192, 90.8, 1610],
  [-178, 3.4, 1948],
  // Donautal: Die Alb läuft jetzt sanft zur Donau aus.
  [-192, 10.1, 1610],
  // Am Fuß der vier Abbauberge (Schieferberg, Kalkberg, Steinberg, Erzberg), je mit Ausweichplätzen.
  [-660, 3.4, -76],
  [-648, 2.3, -76],
  [-653, 3, -84],
  [440, 1.2, 326],
  [426, 1.3, 323],
  [454, 1.1, 323],
  [928, 7, -876],
  [936, 6, -876],
  [928, 7.4, -868],
  [-1344, 8.3, 772],
  [-1336, 6, 772],
  [-1341, 9, 782],
  // Tübinger Altstadt unter dem Schlossberg, mit Ausweichplätzen.
  [-1052, 7.4, -902],
  [-1060, 7, -888],
  [-1042, 8.1, -896],
  // Ammerauen: Pfäffingen (Dorfplatz) und Entringen (am Wohnhügel), mit Ausweichplätzen.
  [-1563, 3, -1609],
  [-1570, 3, -1607],
  [-1559, 3, -1616],
  [-1592, 4, -1740],
  [-1584, 4, -1742],
  [-1600, 4.2, -1745],
  // Schloss Roseck (im Schlosshof).
  [-1432, 17, -1539],
  [-1428, 17, -1539],
  [-1436, 17, -1539],
  // Die vier Teilorte: Poltringen, Reusten, Altingen, Breitenholz.
  [-1752, 2, -1676],
  [-1756, 2, -1679],
  [-1749, 2, -1672],
  [-1862, 3, -1832],
  [-1856, 3, -1832],
  [-1866, 3, -1828],
  [-1795, 3, -1994],
  [-1798, 3, -1990],
  [-1791, 3, -1998],
  [-1590, 3, -1897],
  [-1586, 3, -1894],
  [-1588, 3, -1903],
  // Bambusberge (#2385) im Westen: beim Rastplatz oberhalb der Westschlucht.
  [-1272, 39.9, -240],
  // Regenwald (#2392) im Norden: am Forscherlager hinter dem Eingang.
  [36, 10, -1344],
  // Wüste (#2402) im Osten: vor dem Westtor der Karawanserei.
  [1428, 4, -162],
  // Die Kleinstädte Betzingen, Pfullingen und Metzingen (`ortschaften.ts` der Welt), je mit Ausweichplätzen.
  [-420, 0, -64],
  [-426, 0, -67],
  [-414, 0, -67],
  [170, 0, 381],
  [164, 0, 378],
  [176, 0, 378],
  [595, 0, -566],
  [589, 0, -569],
  [601, 0, -569],
  // Die zehn Dörfer (`ortschaften.ts` der Welt), je mit Ausweichplätzen.
  [505, 0, 153],
  [501, 0, 151],
  [508, 0, 149],
  [-630, 0, -212],
  [-634, 0, -214],
  [-627, 0, -216],
  [-95, 0, -556],
  [-99, 0, -558],
  [-92, 0, -560],
  [130, 0, -387],
  [126, 0, -389],
  [133, 0, -391],
  [-617, 0, 178],
  [-621, 0, 176],
  [-614, 0, 174],
  [-501, 0, 737],
  [-505, 0, 735],
  [-498, 0, 733],
  [-290, 0, -607],
  [-294, 0, -609],
  [-287, 0, -611],
  [170, 0, -822],
  [166, 0, -824],
  [173, 0, -826],
  [290, 0, 948],
  [286, 0, 946],
  [293, 0, 944],
  [-395, 0, 173],
  [-399, 0, 171],
  [-392, 0, 169],
  // Die sieben Weiler.
  [-89, 0, -437],
  [-93, 0, -439],
  [-86, 0, -441],
  [-68, 0, -761],
  [-72, 0, -763],
  [-65, 0, -765],
  [-280, 0, -542],
  [-284, 0, -544],
  [-277, 0, -546],
  [-336, 0, -417],
  [-340, 0, -419],
  [-333, 0, -421],
  [151, 0, -635],
  [147, 0, -637],
  [154, 0, -639],
  [-650, 0, 513],
  [-654, 0, 511],
  [-647, 0, 509],
  [770, 0, -167],
  [766, 0, -169],
  [773, 0, -171],
  // Aufträge in den Dörfern (#2452, gestaffelt und übers Land verteilt), soweit nicht schon bei ihrem Dorf dabei.
  [599, 0, -582],
  [283, 0, 940],
  [770, 0, -160],
  [-274, 0, -598],
  // Aufträge in der Hochalb (#2452): Talstation, Passhöhe, Gipfel, Almwiesen und Gletscherkar (`auftragsDaten.ts`).
  [-1018, 14, 934],
  [-1012, 14, 966],
  [-1196, 125, 1416],
  [-1556, 401, 1360],
  [-1370, 110, 1772],
  [-1852, 185, 1176],
  // Seilbahn auf das Mutschelhorn, Turmplatz (Tafel und Sockel), Königsgarten und Mühle an der Echaz.
  [-974, 13.7, 962],
  [73.5, 0, 3],
  [83, 0.1, 0],
  [85, 0.1, -5.5],
  [85, 0.1, 5.5],
  [90.5, 0.2, -8],
  [90.5, 0.2, 8],
  [94, 0.3, 0],
  [193.5, 1.7, 189.6],
  [109, 0.2, 278.6],
  // Stausee Glems: Infotafel, Platz der Geretteten und Boden; erst die frühere Lage im Tal, dann die auf der Alb.
  [613.4, 20, -258.1],
  [559.8, 20, -235.4],
  ...stauseeBoden(615, 0.8, -212),
  [868.4, 82, -26.1],
  [814.8, 82, -3.4],
  ...stauseeBoden(870, 62.8, 20),
  // Aufträge in und um die Stadt (`auftragsDaten.ts`).
  [110, 0.5, 257],
  [-15, 0, -10],
  [50, 3.8, 263],
  [-9, 0, 6],
  [-70, 3.6, 236],
  [36, 5.7, 262],
  [128, 0.4, 66],
  [-10, 6.9, 244],
  // Etwas neben dem Auftrag „Spuren“, weil dort der Greifenhorst steht.
  [-226.5, 0.7, -162],
  [114, 0.3, 62],
  [68, 0, 30],
  [-20, 4.6, 260],
  [-68, 0, -14],
  [70, 0, 38],
  [64, 0, -52],
  [-72, 0, 8],
  [-68, 0, 44],
  [-69, 0, -27],
  [13, 0, -68],
  [66, 0, -5],
  [-62, 0, -11],
  [76, 0, 1],
  [-14, 0, 26],
  [-21, 0, 15],
  [-34, 0, 29],
  [-43, 0, 43.5],
];

/**
 * Flugbahnen der Greifenreisen (#2409) als Stützpunkte `[x, z]` je Verbindung. Nur nahe diesen Linien lässt der Raum (und
 * jeder Empfänger) das Flugtempo einer Pose mit Flug-Merkmal zu. Muss zu `greifLinien()` der Welt passen (Test
 * `greifen.test.ts`).
 */
export const MUTSCHELBACH_FLIGHT_PATHS: readonly (readonly (readonly [number, number])[])[] = [
  [[-28, 33], [-10, 110], [14, 230.5]],
  [[-28, 33], [-110, -70], [-222, -165]],
  [[-28, 33], [-120, 75], [-217, 139]],
  [[-28, 33], [55, 60], [124.5, 92]],
  [[124.5, 92], [230, 30], [300, -100], [390, -175]],
  [[14, 230.5], [120, 100], [260, -90], [390, -175]],
  [[-222, -165], [-270, -20], [-217, 139]],
  [[-217, 139], [-110, 205], [14, 230.5]],
  [[14, 230.5], [-60, 420], [-150, 640], [-200, 860], [-234, 1070], [-200, 1190], [-200, 1480], [-166, 1724]],
  [[-222, -165], [-320, -262], [-420, -345], [-600, -300], [-790, -250], [-960, -240], [-1270, -230]],
  [[-28, 33], [0, -430], [-110, -690], [40, -1000], [25, -1352]],
  [[-222, -165], [-140, -200], [-50, -300], [0, -440], [-110, -690], [40, -1000], [25, -1352]],
  [[124.5, 92], [280, -20], [700, -290], [1010, -250], [1419, -149]],
  [[390, -175], [470, -230], [700, -290], [1010, -250], [1419, -149]],
  [[25, -1352], [400, -1370], [800, -1340], [1040, -1240], [1174, -1174], [1310, -980], [1410, -700], [1440, -420], [1419, -149]],
  [[1419, -149], [1450, 200], [1410, 600], [1310, 940], [1174, 1174], [950, 1380], [600, 1550], [200, 1660], [-166, 1724]],
  [[-166, 1724], [-500, 1690], [-800, 1560], [-1030, 1350], [-1174, 1174], [-1300, 900], [-1370, 550], [-1360, 150], [-1270, -230]],
  [[-1270, -230], [-1330, -550], [-1270, -900], [-1174, -1174], [-1000, -1300], [-750, -1380], [-380, -1400], [25, -1352]],
  [[14, 230.5], [-60, 420], [-150, 640], [-450, 800], [-800, 920], [-1100, 1100], [-1350, 1300], [-1529, 1347]],
  [[-1270, -230], [-1360, 150], [-1370, 550], [-1340, 900], [-1450, 1150], [-1529, 1347]],
  [[-166, 1724], [-500, 1690], [-900, 1600], [-1350, 1500], [-1529, 1347]],
  [[14, 230.5], [75, 170], [124.5, 92]],
  // Neue Landschaft: Die Savanne liegt weiter südlich, unter dem Rand der Alb.
  [[14, 230.5], [-60, 420], [-150, 640], [-200, 860], [-234, 1070], [-200, 1190], [-200, 1480], [-166, 1954]],
  [[1419, -149], [1450, 200], [1410, 600], [1310, 940], [1174, 1174], [950, 1380], [600, 1550], [200, 1660], [-166, 1954]],
  [[-166, 1954], [-500, 1690], [-800, 1560], [-1030, 1350], [-1174, 1174], [-1300, 900], [-1370, 550], [-1360, 150], [-1270, -230]],
  [[-166, 1954], [-500, 1690], [-900, 1600], [-1350, 1500], [-1529, 1347]],
  // Städte, Dörfer, Abbauberge und Ausflugsziele (30.12.2026).
  [[-28, 33], [-200, -20], [-387.5, -15]],
  [[-1038, -915], [-750, -1080], [-380, -1330], [25, -1352]],
  [[744, 672], [950, 550], [1200, 250], [1419, -149]],
  [[390, -175], [430, 80], [414, 312]],
  [[-217, 139], [-320, 60], [-387.5, -15]],
  [[-222, -165], [-90, -230], [-20, -520], [216, -808]],
  [[124.5, 92], [260, 200], [414, 312]],
  [[281, 989.5], [50, 930], [-230, 850], [-454.5, 756]],
  [[-1270, -230], [-1420, 250], [-1323.5, 756.5]],
  [[-1038, -915], [-900, -560], [-740, -280], [-636, -66]],
  [[1419, -149], [1150, -80], [886, -24]],
  [[-387.5, -15], [-510, -55], [-636, -66]],
  [[-222, -165], [-330, -110], [-387.5, -15]],
  [[-636, -66], [-800, -180], [-1050, -230], [-1270, -230]],
  [[-636, -66], [-420, 60], [-217, 139]],
  [[-387.5, -15], [-600, -250], [-850, -600], [-1038, -915]],
  [[-1270, -230], [-1200, -560], [-1038, -915]],
  [[-1038, -915], [-1300, -1180], [-1500, -1500], [-1566, -1727.5]],
  [[-1566, -1727.5], [-1100, -1650], [-500, -1480], [25, -1352]],
  [[-28, 33], [0, -430], [80, -650], [216, -808]],
  [[216, -808], [120, -1080], [25, -1352]],
  [[216, -808], [380, -680], [571.5, -514]],
  [[571.5, -514], [500, -360], [390, -175]],
  [[571.5, -514], [750, -650], [936, -852]],
  [[936, -852], [1180, -700], [1360, -430], [1419, -149]],
  [[571.5, -514], [760, -300], [886, -24]],
  [[390, -175], [650, -100], [886, -24]],
  [[886, -24], [650, 150], [414, 312]],
  [[14, 230.5], [110, 320], [226.5, 422.5]],
  [[124.5, 92], [180, 240], [226.5, 422.5]],
  [[226.5, 422.5], [320, 350], [414, 312]],
  [[226.5, 422.5], [160, 600], [220, 820], [281, 989.5]],
  [[226.5, 422.5], [0, 560], [-250, 700], [-454.5, 756]],
  [[-217, 139], [-380, 420], [-454.5, 756]],
  [[281, 989.5], [100, 1300], [-100, 1600], [-166, 1954]],
  [[281, 989.5], [500, 850], [744, 672]],
  [[414, 312], [600, 500], [744, 672]],
  [[-454.5, 756], [-850, 780], [-1323.5, 756.5]],
  [[-1323.5, 756.5], [-1450, 1000], [-1529, 1347]],
  [[-166, 1954], [-180, 2300], [-200, 2660]],
  [[281, 989.5], [380, 1400], [250, 2000], [0, 2400], [-200, 2660]],
];

/**
 * So weit nach Osten nimmt die Stadt Posen an: Die Nebenwelten liegen jenseits von `WORLD_NET_RADIUS`, damit Geräte mit
 * altem Stand Reisende am Tor warten sehen, statt sie an falscher Stelle zu zeichnen.
 */
export const MUTSCHELBACH_SCENE_MAX_X = 3700;

/** Höchstzahl je Instanz (gleich dem früheren Dorf). */
export const MUTSCHELBACH_CAPACITY = DORF_CAPACITY;
/** So viele öffentliche Instanzen gibt es höchstens. */
export const MUTSCHELBACH_COUNT = 7;

/**
 * Reservierte Raumcodes: je zwei Paare gleicher Emojis („🐶🐶🍎🍎“ = Mutschelbach 1). Tavernen und Dorf nutzen vier
 * gleiche Emojis, die Muster überschneiden sich also nie. Zufällige Raumcodes meiden sie (`isMutschelbachCode`).
 */
export const MUTSCHELBACH_CODES: readonly string[] = Array.from({ length: MUTSCHELBACH_COUNT }, (_, i) => ROOM_EMOJIS[i]!.repeat(2) + ROOM_EMOJIS[i + 8]!.repeat(2));

export const isMutschelbachCode = (code: string): boolean => MUTSCHELBACH_CODES.includes(code);

/** Code gehört zu einem öffentlichen Raum der Plattform (Taverne, altes Dorf, Stadt) und wird nicht zufällig vergeben. */
export const isReservedRoomCode = (code: string): boolean => isTavernCode(code) || isDorfCode(code) || isMutschelbachCode(code);

/** Nummer der Instanz (1 …) zu einem Code, sonst null. */
export function mutschelbachNumber(code: string): number | null {
  const i = MUTSCHELBACH_CODES.indexOf(code);
  return i < 0 ? null : i + 1;
}

/** Anzeigename einer Instanz: „Mutschelbach 2“. */
export const mutschelbachLabel = (number: number): string => `Mutschelbach ${number}`;

/** Füllstand einer Instanz. */
export interface MutschelbachInstance {
  code: string;
  number: number;
  /** Wie viele gerade da sind. */
  count: number;
  capacity: number;
}

/** Füllstand als Text: „Mutschelbach 1 · 12/64“. */
export const mutschelbachFill = (i: Pick<MutschelbachInstance, 'number' | 'count' | 'capacity'>): string => `${mutschelbachLabel(i.number)} · ${i.count}/${i.capacity}`;

/**
 * Wählt die Instanz zum Betreten: die erste mit freiem Platz (Lücken werden zuerst gefüllt), sonst null, wenn alle
 * voll sind. `counts[i]` ist die Besetzung von „Mutschelbach i+1“ (0 oder fehlend = leer).
 */
export function pickMutschelbach(counts: readonly (number | null | undefined)[], capacity = MUTSCHELBACH_CAPACITY): number | null {
  for (let i = 0; i < MUTSCHELBACH_COUNT; i++) {
    if ((counts[i] ?? 0) < capacity) return i + 1;
  }
  return null;
}

/** Die Instanzen mit Füllstand aus den Besetzungszahlen. */
export function mutschelbachInstances(counts: readonly (number | null | undefined)[], capacity = MUTSCHELBACH_CAPACITY): MutschelbachInstance[] {
  return MUTSCHELBACH_CODES.map((code, i) => ({ code, number: i + 1, count: counts[i] ?? 0, capacity }));
}
