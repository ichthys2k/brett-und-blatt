/*
 * Begriffe zu den Aktionsfeldern, nur für die Leitung: Auswahl aus den Listen der früheren App, ohne Marken, fremde Figuren und
 * Heikles. Sie stehen nie im Spielstand; nur die Oberfläche der Leitung zeigt sie, eine Zeile nach der anderen.
 */
const split = (text: string): string[] => text.split('|');

const PANTOMIME = split(
  'Elefant|Giraffe|Pinguin|Känguru|Krokodil|Schmetterling|Frosch|Adler|Schildkröte|Eichhörnchen|Katze streicheln|Hund an der Leine führen|Zähne putzen|Haare föhnen|Schuhe binden|Aufstehen|Schnarchen|Niesen|Spaghetti essen|Zitrone essen|Kaugummiblase machen|Pfannkuchen wenden|Zwiebeln schneiden|Fenster putzen|Rasen mähen|Schnee schippen|Regenschirm aufspannen|Feuerwehrmann|Zahnarzt|Friseur|Koch|Dirigent|Clown|Zauberer|Astronaut|Bäcker|Gärtner|Briefträger|Fußball spielen|Tennis spielen|Seilspringen|Schwimmen|Skifahren|Klettern|Angeln|Bogenschießen|Reiten|Gitarre spielen|Klavier spielen|Schlagzeug spielen|Achterbahn fahren|Riesenrad fahren|Schneemann bauen|Sandburg bauen|Luftballon aufblasen|Tafel putzen|Sich melden|Hausaufgaben vergessen|Roboter|Ritter|Pirat|Einhorn',
);
const DRAWING = split(
  'Haus|Baum|Sonne|Regenbogen|Schneeflocke|Vulkan|Insel|Leuchtturm|Windmühle|Brücke|Zelt|Pyramide|Fahrrad|Traktor|Segelboot|U-Boot|Rakete|Heißluftballon|Zug|Hubschrauber|Hund|Katze|Elefant|Giraffe|Schnecke|Spinne|Eule|Delfin|Igel|Krake|Pizza|Eiswaffel|Brezel|Geburtstagstorte|Banane|Ananas|Wassermelone|Brille|Regenschirm|Rucksack|Schlüssel|Schere|Gießkanne|Lupe|Sanduhr|Kompass|Anker|Schatzkarte|Krone|Zauberhut|Gitarre|Trommel|Teddybär|Luftballon|Würfel|Kaktus|Sonnenblume|Fliegenpilz|Schneemann|Drachen',
);
const CHAIN = split(
  'Hausboot|Ampel|Baumhaus|Brunnen|Dschungel|Eisberg|Feder|Garten|Glas|Honig|Insel|Kamel|Laterne|Mond|Nebel|Ofen|Palme|Rakete|Stern|Tisch|Ufer|Vogel|Wald|Zelt|Apfel|Brief|Dach|Fenster|Leuchtturm|Schlüssel',
);
const ABC = split(
  'Tiere im Dschungel|Dinge im Klassenzimmer|Lieblingsessen|Dinge, die rot sind|Hobbys|Dinge, die man im Urlaub macht|Berufe|Dinge, die laut sind|Dinge, die fliegen können|Länder der Erde|Städte in Deutschland|Dinge im Kühlschrank|Sportarten|Dinge am Strand|Fahrzeuge|Obst und Gemüse|Dinge aus Holz|Dinge im Wald|Flüsse und Meere|Dinge im Winter|Tiere auf dem Bauernhof|Tiere im Meer|Schulsachen|Dinge, die rund sind|Möbel|Musikinstrumente|Pflanzen und Blumen|Dinge beim Zelten|Werkzeuge|Fabelwesen',
);
const SPELLING = split(
  'Schifffahrt|Schmetterling|Kühlschrank|Rhythmus|Bibliothek|Dinosaurier|Hubschrauber|Taschenrechner|Zylinder|Nachtigall|Astronaut|Vokabeln|Sauerstoff|Wissenschaft|Mathematik|Regenbogen|Eichhörnchen|Geburtstag|Leuchtturm|Schildkröte',
);
const BLIND = DRAWING.slice(0, 30);
const WHO = split(
  'Rotkäppchen|Schneewittchen|Aschenputtel|Der gestiefelte Kater|Rumpelstilzchen|Hänsel|Frau Holle|Der Froschkönig|Robin Hood|Till Eulenspiegel|Albert Einstein|Marie Curie|Wolfgang Amadeus Mozart|Johannes Gutenberg|Christoph Kolumbus|Leonardo da Vinci|Florence Nightingale|Johann Wolfgang von Goethe|Ludwig van Beethoven|Galileo Galilei|Ein Ritter|Eine Königin|Ein Pirat|Eine Astronautin|Der Weihnachtsmann|Der Osterhase',
);
const POST = split(
  'Der schielende Flamingo isst scharfe Chips auf einem rosa Einhorn.|Der Hausmeister tanzt heute um den Kopierer im Lehrerzimmer.|Oma fährt im Schlafanzug mit dem Roller durch die Gemüseabteilung.|Zwei kichernde Clowns werfen bunte Bälle zu kleinen Kängurus.|Ein rosa Elefant fliegt mit dem Hubschrauber zum Nordpol, um Eis zu essen.|Der schläfrige Hund bellt den grinsenden Postboten im gestreiften Pyjama an.|Sieben schnelle Schnecken schleichen samstags still zum Schwimmbad.|Eine müde Eule bestellt um Mitternacht drei Brezeln mit extra Salz.|Der kleine Drache niest und backt dabei aus Versehen einen Apfelkuchen.|Fünf fröhliche Pinguine suchen ihre gelben Gummistiefel unter dem Sofa.',
);
const LIPS = split(
  'Schmetterling|Kaugummi|Wassermelone|Hubschrauber|Pfannkuchen|Regenbogen|Schokolade|Elefant|Fahrrad|Marmelade|Kühlschrank|Gummibärchen|Sonnenblume|Popcorn|Banane|Erdbeereis|Pinguin|Apfelsaft|Bibliothek|Klassenfahrt',
);
const CITY = split(
  'Schulfach|Pizzabelag|Etwas Klebriges|Grund zum Zuspätkommen|Dinge im Kühlschrank|Etwas Rotes|Dinge im Klassenzimmer|Superkraft|Essen in der Mensa|Hobby|Gegenstand im Rucksack|Etwas Lautes|Tier im Zoo|Etwas Kaltes|Musikinstrument|Dinge aus Holz|Das fliegt|Das schmilzt|Beruf|Sportart|Süßigkeit|Grund zum Feiern|Etwas Rundes|Das glänzt|Kleidungsstück|Dinge im Wald',
);
const HANGMAN = split('Rhythmus|Zylinder|Xylofon|Symphonie|Philosophie|Gymnastik|Chrysantheme|Yacht|Ressource|Vakuum|Dschungel|Enzyklopädie|Röntgen|Atmosphäre|Labyrinth');

/** Begriffe je Aktion (Nummer in `ACTIONS`). */
export const ACTION_WORDS: Readonly<Record<number, { label: string; words: readonly string[] }>> = {
  2: { label: 'Begriffe', words: PANTOMIME },
  5: { label: 'Begriffe', words: DRAWING },
  6: { label: 'Startwörter', words: CHAIN },
  8: { label: 'Themen', words: ABC },
  10: { label: 'Wörter', words: SPELLING },
  11: { label: 'Begriffe', words: BLIND },
  12: { label: 'Figuren und Persönlichkeiten', words: WHO },
  13: { label: 'Sätze', words: POST },
  15: { label: 'Begriffe', words: LIPS },
  16: { label: 'Kategorien (fünf nennen, dazu einen Buchstaben)', words: CITY },
  17: { label: 'Gesuchte Wörter', words: HANGMAN },
};
