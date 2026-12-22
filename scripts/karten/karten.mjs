/*
 * Was die Karten zeigen (Eingabe von `erzeugen.mjs`): Grundkarten, Ausschnitte (Namen für `karte(…)`), Flüsse, Gebirge, Meere, Städte und Tafeln.
 * Regeln: Kennungen bleiben für immer gleich. Nummern einer Tafel (Reihenfolge der Zonen) werden nie umgehängt, neue Zonen kommen ans Ende.
 * Strittige Gebiete (`DISPUTED`) werden gezeichnet (deutsche Sicht der Quelle), bekommen aber keine Kennung und keine Zone.
 */

/** ADM0_A3 der Gebiete ohne Kennung: umstritten, unbestimmt oder Pachtgebiet. */
export const DISPUTED = new Set(['KOS', 'PSX', 'TWN', 'SAH', 'FLK', 'GIB', 'IOT', 'BRI', 'BRT', 'ESB', 'WSB', 'USG', 'SGS', 'SCR', 'PGA', 'CSI', 'IOA', 'ATC', 'CLP', 'UMI']);

/** Deutsche Namen, wo die Quelle einen amtlichen Langnamen oder eine ungebräuchliche Form hat. Teile in Klammern sind beim Tippen freiwillig. */
export const NAMES = {
  CN: 'China', CY: 'Zypern', GB: 'Vereinigtes Königreich (Großbritannien)', US: 'USA (Vereinigte Staaten)', BY: 'Belarus (Weißrussland)', MD: 'Moldau (Moldawien)', CZ: 'Tschechien',
  VA: 'Vatikanstadt', CD: 'Demokratische Republik Kongo', CG: 'Republik Kongo', BA: 'Bosnien und Herzegowina', MM: 'Myanmar', AQ: 'Antarktis', 'DE-HB': 'Bremen', 'US-DC': 'Washington, D. C.',
};

const RIVER = 'ne_10m_rivers_lake_centerlines';
const EUROPE = 'ne_10m_rivers_europe';
/** Flüsse: Kennung → [Name, [Datei, Namen in der Quelle] …]. */
export const RIVERS = {
  rhein: ['Rhein', [RIVER, 'Rhein', 'Rhin', 'Rhine', 'Waal']],
  elbe: ['Elbe', [RIVER, 'Elbe']],
  donau: ['Donau', [RIVER, 'Donau', 'Danube', 'Bratul Sulina']],
  weser: ['Weser', [RIVER, 'Weser']],
  ems: ['Ems', [RIVER, 'Ems']],
  oder: ['Oder', [RIVER, 'Oder']],
  main: ['Main', [RIVER, 'Main']],
  mosel: ['Mosel', [RIVER, 'Mosel']],
  inn: ['Inn', [RIVER, 'Inn']],
  neckar: ['Neckar', [EUROPE, 'Neckar']],
  isar: ['Isar', [EUROPE, 'Isar']],
  saale: ['Saale', [EUROPE, 'Saale']],
  spree: ['Spree', [EUROPE, 'Spree']],
  loire: ['Loire', [RIVER, 'Loire']],
  seine: ['Seine', [RIVER, 'Seine']],
  rhone: ['Rhône', [RIVER, 'Rhône', 'Rhne']],
  garonne: ['Garonne', [RIVER, 'Garonne']],
  ebro: ['Ebro', [RIVER, 'Ebro']],
  tajo: ['Tajo (Tejo)', [RIVER, 'Tajo', 'Tejo']],
  po: ['Po', [RIVER, 'Po']],
  themse: ['Themse', [RIVER, 'Thames']],
  weichsel: ['Weichsel', [RIVER, 'Vistula']],
  dnepr: ['Dnepr (Dnipro)', [RIVER, 'Dnipro', 'Dnepre']],
  don: ['Don', [RIVER, 'Don']],
  wolga: ['Wolga', [RIVER, 'Volga']],
};

/** Die Quelle führt die Werra unter dem Namen Weser: südlich dieser Breite (Hann. Münden) endet die Weser. */
export const RIVER_SOUTH = { weser: 51.41 };

/** Gebirge aus der Quelle: Kennung → [Name, Name der Region in der Quelle (Feld NAME) …]. */
export const RANGES = {
  alpen: ['Alpen', 'ALPS'],
  pyrenaeen: ['Pyrenäen', 'PYRENEES'],
  karpaten: ['Karpaten', 'CARPATHIAN MOUNTAINS', 'Transylvanian Alps', 'Tatra Mts.'],
  apennin: ['Apennin', 'APPENNINI', 'Calabria'],
  skanden: ['Skandinavisches Gebirge (Skanden)', 'KJØLEN MOUNTAINS', 'Hardanger-vidda'],
  dinariden: ['Dinarisches Gebirge (Dinariden)', 'Dinaric Alps'],
  balkangebirge: ['Balkangebirge (Balkan)', 'Balkan Mts.'],
  kaukasus: ['Kaukasus (Großer Kaukasus)', 'CAUCASUS MTS.'],
  ural: ['Ural', 'URAL MOUNTAINS'],
  zentralmassiv: ['Zentralmassiv', 'Massif Central'],
  vogesen: ['Vogesen', 'Vosges'],
  jura: ['Jura', 'Jura'],
};

/**
 * Deutsche Mittelgebirge fehlen in Natural Earth oder sind dort sehr grob: eigene Ellipsen
 * [Name, Länge°, Breite°, halbe Länge km, halbe Breite km, Drehung in Grad gegen Osten (gegen den Uhrzeigersinn)].
 */
export const HILLS = {
  harz: ['Harz', 10.75, 51.73, 47, 17, -20],
  schwarzwald: ['Schwarzwald', 8.17, 48.2, 72, 20, 78],
  schwaebischealb: ['Schwäbische Alb', 9.5, 48.42, 92, 17, 32],
  thueringerwald: ['Thüringer Wald', 10.73, 50.67, 48, 12, -42],
  erzgebirge: ['Erzgebirge', 13.05, 50.57, 68, 18, 24],
  eifel: ['Eifel', 6.7, 50.33, 42, 30, 25],
  hunsrueck: ['Hunsrück', 7.2, 49.83, 46, 15, 28],
  bayerischerwald: ['Bayerischer Wald', 13.05, 48.98, 62, 15, -36],
  sauerland: ['Sauerland', 8.1, 51.22, 38, 26, 10],
  rhoen: ['Rhön', 10.0, 50.52, 24, 18, 70],
  teutoburgerwald: ['Teutoburger Wald', 8.3, 52.08, 54, 8, -34],
};

/** Alpen auf der Deutschlandkarte: Der Umriss der Quelle reicht zu weit ins Alpenvorland, darum ein eigener Nordrand. */
export const ALPS_NORTH = [[7.2, 46.6], [8.5, 47.05], [9.0, 47.2], [9.6, 47.35], [9.78, 47.52], [10.2, 47.56], [10.7, 47.6], [11.4, 47.67], [11.85, 47.73], [12.2, 47.77], [12.6, 47.79], [12.9, 47.75], [13.1, 47.77], [13.8, 47.92], [14.4, 47.9], [16, 47.85], [16, 45], [7.2, 45]];

/** Meere: Kennung → [Name, Namen in der Quelle …]. */
export const SEAS = {
  nordsee: ['Nordsee', 'North Sea'],
  ostsee: ['Ostsee', 'Baltic Sea', 'Gulf of Bothnia', 'Gulf of Finland'],
  aermelkanal: ['Ärmelkanal', 'English Channel'],
  biskaya: ['Golf von Biskaya (Biskaya)', 'Bay of Biscay'],
  nordmeer: ['Europäisches Nordmeer', 'Norwegian Sea'],
  barentssee: ['Barentssee', 'Barents Sea'],
  schwarzesmeer: ['Schwarzes Meer', 'Black Sea'],
  kaspischesmeer: ['Kaspisches Meer', 'Caspian Sea'],
  adria: ['Adria (Adriatisches Meer)', 'Adriatic Sea'],
  aegaeis: ['Ägäis (Ägäisches Meer)', 'Aegean Sea'],
  tyrrhenischesmeer: ['Tyrrhenisches Meer', 'Tyrrhenian Sea'],
  irischesee: ['Irische See', 'Irish Sea'],
  atlantik: ['Atlantik (Atlantischer Ozean)', 'North Atlantic Ocean', 'South Atlantic Ocean'],
  pazifik: ['Pazifik (Pazifischer Ozean)', 'North Pacific Ocean', 'South Pacific Ocean'],
  indik: ['Indischer Ozean (Indik)', 'INDIAN OCEAN'],
};
// Das Mittelmeer (`mittelmeer`) setzt `erzeugen.mjs` aus den Teilmeeren der Quelle zusammen.

/** Städte: Kennung → [Name, NAME in der Quelle, ADM0_A3]. */
export const CITIES_DE = {
  berlin: ['Berlin', 'Berlin'], hamburg: ['Hamburg', 'Hamburg'], muenchen: ['München', 'Munich'], koeln: ['Köln', 'Cologne'], frankfurt: ['Frankfurt am Main', 'Frankfurt'],
  stuttgart: ['Stuttgart', 'Stuttgart'], leipzig: ['Leipzig', 'Leipzig'], dresden: ['Dresden', 'Dresden'], hannover: ['Hannover', 'Hanover'], bremen: ['Bremen', 'Bremen'],
  nuernberg: ['Nürnberg', 'Nürnberg'], rostock: ['Rostock', 'Rostock'], freiburg: ['Freiburg im Breisgau', 'Freiburg'], kiel: ['Kiel', 'Kiel'], schwerin: ['Schwerin', 'Schwerin'],
  magdeburg: ['Magdeburg', 'Magdeburg'], potsdam: ['Potsdam', 'Potsdam'], erfurt: ['Erfurt', 'Erfurt'], duesseldorf: ['Düsseldorf', 'Düsseldorf'], mainz: ['Mainz', 'Mainz'],
  wiesbaden: ['Wiesbaden', 'Wiesbaden'], saarbruecken: ['Saarbrücken', 'Saarbrücken'], dortmund: ['Dortmund', 'Dortmund'],
};
/** Hauptstädte Europas: Kennung → [Name, ISO-Code des Staates]; die Lage kommt aus der Quelle (Hauptstadt des Staates). */
export const CAPITALS = {
  reykjavik: ['Reykjavík', 'IS'], oslo: ['Oslo', 'NO'], stockholm: ['Stockholm', 'SE'], helsinki: ['Helsinki', 'FI'], kopenhagen: ['Kopenhagen', 'DK'], tallinn: ['Tallinn', 'EE'], riga: ['Riga', 'LV'],
  vilnius: ['Vilnius', 'LT'], dublin: ['Dublin', 'IE'], london: ['London', 'GB'], paris: ['Paris', 'FR'], bruessel: ['Brüssel', 'BE'], amsterdam: ['Amsterdam', 'NL'], luxemburg: ['Luxemburg', 'LU'],
  berlin: ['Berlin', 'DE'], bern: ['Bern', 'CH'], wien: ['Wien', 'AT'], prag: ['Prag', 'CZ'], warschau: ['Warschau', 'PL'], bratislava: ['Bratislava', 'SK'], budapest: ['Budapest', 'HU'],
  ljubljana: ['Ljubljana', 'SI'], zagreb: ['Zagreb', 'HR'], sarajevo: ['Sarajevo', 'BA'], belgrad: ['Belgrad', 'RS'], podgorica: ['Podgorica', 'ME'], tirana: ['Tirana', 'AL'], skopje: ['Skopje', 'MK'],
  sofia: ['Sofia', 'BG'], bukarest: ['Bukarest', 'RO'], athen: ['Athen', 'GR'], rom: ['Rom', 'IT'], madrid: ['Madrid', 'ES'], lissabon: ['Lissabon', 'PT'], valletta: ['Valletta', 'MT'],
  minsk: ['Minsk', 'BY'], kiew: ['Kiew (Kyjiw)', 'UA'], chisinau: ['Chișinău (Kischinau)', 'MD'], moskau: ['Moskau', 'RU'], nikosia: ['Nikosia', 'CY'], ankara: ['Ankara', 'TR'],
};
/** Städte der Britischen Inseln (Hauptstädte der Landesteile und große Städte). */
export const CITIES_GB = {
  london: ['London', 'London', 'ENG'], edinburgh: ['Edinburgh', 'Edinburgh', 'SCT'], cardiff: ['Cardiff', 'Cardiff', 'WLS'], belfast: ['Belfast', 'Belfast', 'NIR'], dublin: ['Dublin', 'Dublin', 'IRL'],
  manchester: ['Manchester', 'Manchester', 'ENG'], birmingham: ['Birmingham', 'Birmingham', 'ENG'], liverpool: ['Liverpool', 'Liverpool', 'ENG'], glasgow: ['Glasgow', 'Glasgow', 'SCT'],
};

/**
 * Grundkarten: Projektion, Vereinfachung in Kilometern, kleinste gezeichnete Insel in km², `grid` km je Rastereinheit.
 * Ausschnitte: `corners` sind Punkte (Länge, Breite), die gerade noch im Bild liegen.
 */
export const BASES = {
  deutschland: {
    project: ['laea', 10.4, 51.2], tolerance: 0.9, island: 12, grid: 0.5, layer: 'laender',
    views: { deutschland: { title: 'Deutschland', corners: [[5.6, 51], [15.3, 51], [10.4, 55.15], [10.4, 47.1]] } },
  },
  europa: {
    project: ['laea', 13, 52], tolerance: 6, island: 400, grid: 2.5, layer: 'staaten',
    views: {
      europa: { title: 'Europa', corners: [[-24.5, 64.5], [-10, 36], [42, 50], [25, 34.6], [26, 71.4]] },
      europaural: { title: 'Europa bis zum Ural', corners: [[-24.5, 64.5], [-10, 36], [50, 40], [25, 34.6], [26, 71.4], [55, 62]] },
      nachbarn: { title: 'Deutschland und seine Nachbarn', corners: [[-2, 48], [23.5, 51], [10, 57.8], [10, 43.8]] },
      nordeuropa: { title: 'Nordeuropa', corners: [[-24.5, 64.5], [32, 62.5], [26, 71.4], [15, 53.9], [27.5, 54]] },
      westeuropa: { title: 'Westeuropa', corners: [[-10.8, 52], [9.5, 48], [0, 59], [3, 41.6]] },
      mitteleuropa: { title: 'Mitteleuropa', corners: [[5, 50], [24.3, 50], [15, 55.4], [15, 44.8]] },
      suedeuropa: { title: 'Südeuropa', corners: [[-10, 37], [29, 37], [10, 47.4], [15, 34.6]] },
      italien: { title: 'Italien und Umgebung', corners: [[5.5, 45], [19.5, 41], [12, 48], [14.5, 35.4]] },
      suedosteuropa: { title: 'Südosteuropa', corners: [[13, 45], [30, 44], [20, 48.6], [23, 34.6]] },
      osteuropa: { title: 'Osteuropa', corners: [[19, 52], [50, 52], [35, 62], [35, 43.8]] },
      frankreich: { title: 'Frankreich und seine Nachbarn', corners: [[-7.5, 48], [13, 46], [3, 53.8], [3, 39.6]] },
    },
  },
  britischeinseln: {
    project: ['laea', -4.5, 54.5], tolerance: 1.8, island: 25, grid: 0.6, layer: 'britisch',
    views: { britischeinseln: { title: 'Britische Inseln', corners: [[-11, 54], [2.2, 52.5], [-4, 60.95], [-4, 49.6]] } },
  },
  usa: {
    project: ['laea', -96, 38], tolerance: 6, island: 300, grid: 3, layer: 'usa',
    views: { usa: { title: 'USA', corners: [[-125, 48.5], [-125, 40], [-66.5, 45], [-96, 50], [-97, 20.5], [-168.5, 60]] } },
  },
  welt: {
    project: ['equalEarth', 11], tolerance: 28, island: 4000, grid: 9, layer: 'welt',
    views: { welt: { title: 'Welt', corners: [[-168.9, 0], [190.9, 0], [11, 89.9], [11, -89.9]] } },
  },
  afrika: {
    project: ['laea', 18, 2], tolerance: 12, island: 900, grid: 4, layer: 'staaten',
    views: { afrika: { title: 'Afrika', corners: [[-19, 15], [53, 10], [10, 38.2], [20, -36]] } },
  },
  asien: {
    project: ['laea', 90, 32], tolerance: 18, island: 2500, grid: 6, layer: 'staaten',
    views: { asien: { title: 'Asien', corners: [[25.5, 40], [34, 28], [143, 36], [147, 44], [100, 62], [115, -11.5]] } },
  },
  nordamerika: {
    project: ['laea', -95, 42], tolerance: 18, island: 2500, grid: 6, layer: 'staaten',
    views: {
      nordamerika: { title: 'Nordamerika', corners: [[-166, 62], [-52, 50], [-85, 76], [-85, 6.8]] },
      mittelamerika: { title: 'Mittelamerika und Karibik', corners: [[-108, 20], [-59.5, 16], [-85, 28.5], [-80, 6.5]] },
    },
  },
  suedamerika: {
    project: ['laea', -60, -20], tolerance: 14, island: 2000, grid: 5, layer: 'staaten',
    views: { suedamerika: { title: 'Südamerika', corners: [[-82.5, -5], [-34, -7], [-72, 13], [-68, -56]] } },
  },
};

const EU12 = ['NO', 'SE', 'FI', 'GB', 'FR', 'ES', 'DE', 'PL', 'IT', 'UA', 'RO', 'RU', 'TR', 'IS', 'GR', 'BY'];
/**
 * Bildzonen-Tafeln: Name der Figur → Ausschnitt, Titel, Klasse, Inhaltsdatei, Kennung der Notiz, Zonen in fester Reihenfolge (= Nummern).
 * `theme`: laender | staaten | fluesse | gebirge | meere | staedte | erdteile. `hull`: Trefferzone als Hülle um alle Inseln.
 */
export const BOARDS = {
  kartedeutschland: { view: 'deutschland', theme: 'staaten', title: 'Deutschland: Bundesländer', klasse: 5, id: 'laender', level: 2, zones: ['BW', 'BY', 'BE', 'BB', 'HB', 'HH', 'HE', 'MV', 'NI', 'NW', 'RP', 'SL', 'SN', 'ST', 'SH', 'TH'], info: 'Deutschland hat 16 Bundesländer. Berlin, Hamburg und Bremen sind Stadtstaaten; zu Bremen gehört auch Bremerhaven.' },
  kartedeutschlandstaedte: { view: 'deutschland', theme: 'staedte', title: 'Deutschland: große Städte', klasse: 5, id: 'staedte', level: 2, zones: ['berlin', 'hamburg', 'muenchen', 'koeln', 'frankfurt', 'stuttgart', 'leipzig', 'dresden', 'hannover', 'bremen', 'nuernberg', 'rostock'], info: 'Berlin, Hamburg, München und Köln haben mehr als eine Million Einwohner.' },
  kartedeutschlandhauptstaedte: { view: 'deutschland', theme: 'staedte', title: 'Deutschland: Landeshauptstädte', klasse: 5, id: 'hauptstaedte', level: 3, zones: ['stuttgart', 'muenchen', 'potsdam', 'bremen', 'schwerin', 'hannover', 'duesseldorf', 'mainz', 'saarbruecken', 'dresden', 'magdeburg', 'kiel', 'erfurt'], info: 'Wiesbaden (Hessen) liegt direkt gegenüber von Mainz am Rhein und fehlt darum auf dieser Karte. Berlin und Hamburg sind selbst Bundesländer.' },
  kartedeutschlandfluesse: { view: 'deutschland', theme: 'fluesse', title: 'Deutschland: Flüsse', klasse: 5, id: 'fluesse', level: 3, zones: ['rhein', 'elbe', 'donau', 'weser', 'ems', 'oder', 'main', 'mosel', 'neckar', 'inn', 'isar', 'saale', 'spree'], info: 'Neckar, Main und Mosel münden in den Rhein, Isar und Inn in die Donau, die Saale in die Elbe.' },
  kartedeutschlandgebirge: { view: 'deutschland', theme: 'gebirge', title: 'Deutschland: Gebirge', klasse: 5, id: 'gebirge', level: 3, zones: ['alpen', 'schwarzwald', 'schwaebischealb', 'bayerischerwald', 'erzgebirge', 'thueringerwald', 'harz', 'rhoen', 'eifel', 'hunsrueck', 'sauerland', 'teutoburgerwald'], info: 'Die Alpen sind ein Hochgebirge, alle anderen hier sind Mittelgebirge. Die Umrisse sind vereinfacht.' },
  kartenachbarn: { view: 'nachbarn', theme: 'staaten', title: 'Deutschland und seine Nachbarstaaten', klasse: 5, id: 'staaten', level: 2, zones: ['DE', 'DK', 'PL', 'CZ', 'AT', 'CH', 'FR', 'LU', 'BE', 'NL'], info: 'Deutschland hat neun Nachbarstaaten.' },
  karteeuropa: { view: 'europa', theme: 'staaten', title: 'Europa: große Staaten', klasse: 6, id: 'staaten', level: 2, zones: EU12, info: 'Russland und die Türkei liegen teils in Europa, teils in Asien.' },
  karteeuropahauptstaedte: { view: 'europa', theme: 'staedte', title: 'Europa: Hauptstädte', klasse: 6, id: 'hauptstaedte', level: 3, zones: ['london', 'paris', 'madrid', 'lissabon', 'rom', 'berlin', 'wien', 'warschau', 'athen', 'stockholm', 'kiew', 'moskau', 'dublin', 'bukarest'] },
  karteeuropafluesse: { view: 'europa', theme: 'fluesse', title: 'Europa: Flüsse', klasse: 6, id: 'fluesse', level: 3, zones: ['rhein', 'donau', 'elbe', 'loire', 'rhone', 'ebro', 'tajo', 'po', 'weichsel', 'dnepr', 'wolga', 'themse'], info: 'Die Wolga ist der längste Fluss Europas, danach folgt die Donau.' },
  karteeuropagebirge: { view: 'europaural', theme: 'gebirge', title: 'Europa: Gebirge', klasse: 6, id: 'gebirge', level: 3, zones: ['alpen', 'pyrenaeen', 'karpaten', 'apennin', 'skanden', 'dinariden', 'balkangebirge', 'kaukasus', 'ural'], info: 'Ural und Kaukasus gelten als Grenze zwischen Europa und Asien.' },
  karteeuropameere: { view: 'europaural', theme: 'meere', title: 'Europa: Meere', klasse: 6, id: 'meere', level: 2, zones: ['atlantik', 'nordsee', 'ostsee', 'mittelmeer', 'schwarzesmeer', 'nordmeer', 'adria', 'biskaya', 'barentssee', 'kaspischesmeer'], info: 'Das Kaspische Meer ist ein See ohne Abfluss zum Weltmeer. Die Adria ist ein Teil des Mittelmeers.' },
  kartenordeuropa: { view: 'nordeuropa', theme: 'staaten', title: 'Nordeuropa: Staaten', klasse: 6, id: 'staaten', level: 2, zones: ['IS', 'NO', 'SE', 'FI', 'DK', 'EE', 'LV', 'LT'], info: 'Estland, Lettland und Litauen heißen zusammen die baltischen Staaten.' },
  kartewesteuropa: { view: 'westeuropa', theme: 'staaten', title: 'Westeuropa: Staaten', klasse: 6, id: 'staaten', level: 2, zones: ['IE', 'GB', 'FR', 'BE', 'NL', 'LU', 'MC'], info: 'Belgien, die Niederlande und Luxemburg heißen zusammen Benelux-Staaten.' },
  kartemitteleuropa: { view: 'mitteleuropa', theme: 'staaten', title: 'Mitteleuropa: Staaten', klasse: 6, id: 'staaten', level: 2, zones: ['DE', 'PL', 'CZ', 'SK', 'AT', 'HU', 'CH', 'LI', 'SI'] },
  kartesuedeuropa: { view: 'suedeuropa', theme: 'staaten', title: 'Südeuropa: Staaten', klasse: 6, id: 'staaten', level: 3, zones: ['PT', 'ES', 'AD', 'IT', 'MT', 'GR'], info: 'Andorra liegt in den Pyrenäen zwischen Frankreich und Spanien, Malta ist ein Inselstaat.' },
  karteitalien: { view: 'italien', theme: 'staaten', title: 'Italien und Umgebung: Staaten', klasse: 6, id: 'staaten', level: 4, zones: ['IT', 'SM', 'VA', 'MT', 'SI', 'CH', 'HR', 'AT'], info: 'San Marino und die Vatikanstadt liegen ganz in Italien.' },
  kartesuedosteuropa: { view: 'suedosteuropa', theme: 'staaten', title: 'Südosteuropa: Staaten', klasse: 6, id: 'staaten', level: 4, zones: ['SI', 'HR', 'BA', 'RS', 'ME', 'AL', 'MK', 'BG', 'RO', 'GR'] },
  karteosteuropa: { view: 'osteuropa', theme: 'staaten', title: 'Osteuropa: Staaten', klasse: 6, id: 'staaten', level: 3, zones: ['EE', 'LV', 'LT', 'BY', 'UA', 'MD', 'RU'] },
  kartenordeuropahauptstaedte: { view: 'nordeuropa', theme: 'staedte', title: 'Nordeuropa: Hauptstädte', klasse: 6, id: 'hauptstaedte', level: 3, zones: ['reykjavik', 'oslo', 'stockholm', 'helsinki', 'kopenhagen', 'riga', 'vilnius'], info: 'Tallinn, die Hauptstadt Estlands, liegt gegenüber von Helsinki am Finnischen Meerbusen und fehlt darum auf dieser Karte.' },
  kartemitteleuropahauptstaedte: { view: 'mitteleuropa', theme: 'staedte', title: 'Mitteleuropa: Hauptstädte', klasse: 6, id: 'hauptstaedte', level: 3, zones: ['berlin', 'warschau', 'prag', 'wien', 'bratislava', 'budapest', 'bern', 'ljubljana'], info: 'Wien und Bratislava liegen nur etwa 55 Kilometer auseinander, beide an der Donau.' },
  kartesuedosteuropahauptstaedte: { view: 'suedosteuropa', theme: 'staedte', title: 'Südosteuropa: Hauptstädte', klasse: 6, id: 'hauptstaedte', level: 4, zones: ['ljubljana', 'zagreb', 'sarajevo', 'belgrad', 'podgorica', 'tirana', 'skopje', 'sofia', 'bukarest', 'athen'] },
  kartebritischeinseln: { view: 'britischeinseln', theme: 'staaten', title: 'Britische Inseln: Länder', klasse: 6, id: 'laender', level: 2, zones: ['ENG', 'SCT', 'WLS', 'NIR', 'IRL'], info: 'England, Schottland, Wales und Nordirland bilden das Vereinigte Königreich. Irland ist ein eigener Staat.' },
  kartebritischeinselnstaedte: { view: 'britischeinseln', theme: 'staedte', title: 'Britische Inseln: Städte', klasse: 6, id: 'staedte', level: 3, zones: ['london', 'edinburgh', 'cardiff', 'belfast', 'dublin', 'manchester'] },
  kartefrankreich: { view: 'frankreich', theme: 'staaten', title: 'Frankreich und seine Nachbarn', klasse: 6, id: 'staaten', level: 2, zones: ['FR', 'ES', 'AD', 'IT', 'MC', 'CH', 'DE', 'LU', 'BE', 'GB'], info: 'Großbritannien ist Nachbar über den Ärmelkanal, die übrigen Staaten haben eine Landgrenze mit Frankreich.' },
  kartewelt: { view: 'welt', theme: 'erdteile', title: 'Welt: Kontinente und Ozeane', klasse: 5, id: 'erdteile', level: 1, zones: ['europa', 'asien', 'afrika', 'nordamerika', 'suedamerika', 'australien', 'antarktis', 'atlantik', 'pazifik', 'indik'], info: 'Der Pazifik ist der größte Ozean, Asien der größte Kontinent. Europa und Asien trennt der Ural.' },
  karteweltstaaten: { view: 'welt', theme: 'staaten', title: 'Welt: große Staaten', klasse: 7, id: 'staaten', level: 2, zones: ['CA', 'US', 'BR', 'AR', 'RU', 'CN', 'IN', 'AU', 'ZA', 'DZ'], info: 'Russland, Kanada, die USA, China und Brasilien sind die fünf größten Staaten der Erde nach Fläche.' },
  karteafrika: { view: 'afrika', theme: 'staaten', title: 'Afrika: Staaten', klasse: 7, id: 'staaten', level: 3, zones: ['EG', 'DZ', 'LY', 'SD', 'ET', 'KE', 'TZ', 'CD', 'NG', 'ZA', 'NA', 'MG', 'ML', 'AO', 'SO', 'TD'] },
  karteasien: { view: 'asien', theme: 'staaten', title: 'Asien: Staaten', klasse: 7, id: 'staaten', level: 3, hull: ['ID', 'JP', 'PH'], zones: ['CN', 'IN', 'JP', 'ID', 'TR', 'SA', 'IR', 'PK', 'KZ', 'MN', 'TH', 'PH', 'IQ', 'BD'] },
  kartenordamerika: { view: 'nordamerika', theme: 'staaten', title: 'Nord- und Mittelamerika: Länder', klasse: 7, id: 'laender', level: 2, zones: ['CA', 'US', 'MX', 'GL', 'CU', 'GT', 'PA'], info: 'Grönland gehört politisch zu Dänemark, geographisch zu Nordamerika.' },
  kartesuedamerika: { view: 'suedamerika', theme: 'staaten', title: 'Südamerika: Staaten', klasse: 7, id: 'staaten', level: 3, zones: ['BR', 'AR', 'CL', 'PE', 'CO', 'VE', 'BO', 'EC', 'PY', 'UY', 'GY', 'SR'] },
  karteusa: { view: 'usa', theme: 'staaten', title: 'USA: Bundesstaaten', klasse: 7, id: 'bundesstaaten', level: 3, zones: ['CA', 'TX', 'FL', 'NY', 'WA', 'AK', 'HI', 'IL', 'CO', 'GA', 'MT', 'AZ'], info: 'Die USA haben 50 Bundesstaaten. Alaska und Hawaii liegen abseits und sind unten links in eigenem Maßstab gezeichnet.' },
};
