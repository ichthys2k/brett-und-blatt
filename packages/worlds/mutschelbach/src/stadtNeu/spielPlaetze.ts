/*
 * Die Spieltisch-Plätze der neuen Stadt (`stadt=neu`, #2577), über die sieben Viertel verteilt; der Markt bleibt frei.
 * Reine Daten ohne Importe (auch `schauplaetze.ts` liest sie). Was auf den Tischen steht: `spielorte/stadt.ts`.
 */

/** Plätze der alten Stadt, die es mit `stadt=neu` nicht mehr gibt. */
export const ALTE_STADTPLAETZE: readonly string[] = ['marktplatz', 'kirchplatz', 'rathaus', 'bibliothek', 'schulhof', 'gartenwiese'];

/** Halbe Seite jedes Platzes (Meter). */
export const STADTPLATZ_HALB = 4;

const p = (id: string, name: string, x: number, z: number, spiel: string) => ({ id: `stadt-${id}`, name, x, z, halb: STADTPLATZ_HALB, spiele: [spiel] as readonly string[] });

export const STADT_PLAETZE = [
  // Gelehrtenhof: Schul- und Wissensspiele.
  p('rechenmauer', 'Rechenhof', -58, 44, 'number-wall'),
  p('teiler', 'Teilertisch', -54, 59, 'factor-grid'),
  p('klasse', 'Klassentisch', -50, 74, 'einer-gegen-alle'),
  p('wortsalat', 'Lesegarten', -86, 66, 'word-salad'),
  p('wortgitter', 'Schreibgarten', -92, 90, 'scrabble'),
  // Abenteuerviertel.
  p('teamstaffel', 'Staffelplatz', 79, 95, 'team-relay'),
  p('preis', 'Preisbühne', 92, 21, 'grosser-preis'),
  // Torviertel.
  p('mehrheit', 'Torforum', 22, 108, 'majority'),
  p('mutschel', 'Mutschelrunde am Tor', -12, 108, 'mutscheltag'),
  // Kirchberg: am Fuß der Kuppe.
  p('bibelquiz', 'Bibelgarten am Kirchberg', 36, -46, 'bible-quiz'),
  // Brettgasse: Biergarten für die Kartenspiele.
  p('schafkopf', 'Biergarten: Schafkopftisch', -92, -22, 'schafkopf'),
  p('binokel', 'Biergarten: Binokeltisch', -92, 4, 'binokel'),
  p('tischpartie', 'Biergarten: Stammtisch', -69, 9, 'table-match'),
  // Spielgärten.
  p('tictactoe', 'Kreidewiese', -69, -82, 'tic-tac-toe'),
  p('maulwurf', 'Maulwurfswiese', -78, -97, 'mole-tunnels'),
];
