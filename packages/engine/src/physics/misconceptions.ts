/*
 * Fehlvorstellungs-Katalog Physik (#1859): typische Schülervorstellungen, die in der Physikdidaktik als hartnäckig gelten, mit
 * Kennung, Kurztext (die falsche Vorstellung selbst, so wie ein Kind sie sagen würde), fachlich richtiger Erklärung, Thema und Klasse.
 *
 * Verwendung: Eine feste Auswahlfrage (Notiztyp „Quizfrage“) ordnet einer Falschantwort mit dem Schlagwort
 * `fehlvorstellung::<n>::<kennung>` eine Kennung aus diesem Katalog zu (`n` = Nummer des Feldes „Falsch n“, siehe `trapTagsOf` in
 * `packages/engine/src/anki/learnItems.ts`); der Notiztyp bleibt unverändert. Wählt jemand diese Falschantwort,
 * zählt die Auswertung sie wie einen Rechenfehler (`ChoiceItem.traps`, `trapOfAnswer`, „Typische Fehler“ im Lernen-Hub) und die
 * Oberfläche kann nach der Antwort `misconceptionHint` zeigen. Die Kennungen sind außerdem Fehlerregeln (`ERROR_RULES` nimmt sie auf,
 * `errorRuleLabel` kennt ihren Namen).
 *
 * Alle Texte sind in eigenen Worten geschrieben und nennen keine Schulbuchtexte. Die Vorstellungen sind aus der allgemeinen
 * Physikdidaktik bekannt (Schülervorstellungen zu Stromkreis, Wärme, Kraft, Licht und Schall); eine Einzelbelegung je Eintrag steht
 * noch aus und ist vor dem Einsatz im Unterricht fachlich zu prüfen.
 */

export interface Misconception {
  /** Kurztext: die falsche Vorstellung als Aussage („Strom wird im Lämpchen verbraucht“). */
  label: string;
  /** Fachlich richtige Erklärung in ein, zwei Sätzen, wird nach der falschen Antwort gezeigt. */
  explanation: string;
  /** Thema, wie es die Physik-Lernpakete nennen. */
  topic: string;
  /** Klasse (7–10), in der das Thema nach Bildungsplan vorkommt (Vorschlag der Aufteilung, siehe `docs/spiele/physik-lehrplan-bw.md`). */
  grade: number;
}

export const MISCONCEPTIONS: Readonly<Record<string, Misconception>> = {
  // Elektrizitätslehre
  'strom-verbraucht': {
    label: 'Strom wird im Verbraucher verbraucht',
    explanation: 'Im unverzweigten Stromkreis ist die Stromstärke überall gleich groß: Die Ladungsträger fließen weiter und kehren zur Quelle zurück. Verbraucht wird nicht der Strom, sondern Energie, die das Gerät umwandelt.',
    topic: 'Elektrizitätslehre',
    grade: 9,
  },
  'spannung-verbraucht': {
    label: 'Spannung fließt durch die Leitung und wird verbraucht',
    explanation: 'Spannung fließt nicht, sie liegt zwischen zwei Punkten an. Sie gibt an, wie viel Energie je Ladung an dieser Stelle umgesetzt werden kann.',
    topic: 'Elektrizitätslehre',
    grade: 9,
  },
  'parallel-widerstand-groesser': {
    label: 'Zwei Widerstände parallel ergeben einen größeren Gesamtwiderstand',
    explanation: 'Bei Parallelschaltung gibt es mehr Wege für den Strom. Der Gesamtwiderstand ist deshalb kleiner als jeder einzelne Widerstand.',
    topic: 'Elektrizitätslehre',
    grade: 9,
  },
  'stromquelle-konstanter-strom': {
    label: 'Eine Batterie liefert immer denselben Strom',
    explanation: 'Eine Batterie hält ungefähr eine feste Spannung bereit. Wie groß der Strom ist, bestimmt der Widerstand des angeschlossenen Stromkreises.',
    topic: 'Elektrizitätslehre',
    grade: 9,
  },
  // Wärme und Energie
  'kaelte-stroemt': {
    label: 'Kälte strömt vom Eiswürfel in die Hand',
    explanation: 'Es gibt nur den Transport von Energie, und zwar immer vom wärmeren zum kälteren Körper. Die Hand wird kalt, weil sie Energie an das Eis abgibt.',
    topic: 'Wärmelehre',
    grade: 7,
  },
  'waerme-gleich-temperatur': {
    label: 'Wärme und Temperatur sind dasselbe',
    explanation: 'Die Temperatur beschreibt den Zustand eines Körpers. Wärme ist die Energie, die wegen eines Temperaturunterschieds von einem Körper auf den anderen übergeht.',
    topic: 'Wärmelehre',
    grade: 7,
  },
  'pullover-erzeugt-waerme': {
    label: 'Ein dicker Pullover erzeugt Wärme',
    explanation: 'Der Pullover dämmt: Er bremst den Wärmestrom vom Körper nach außen, weil die eingeschlossene Luft schlecht leitet. Die Wärme stammt vom Körper, nicht vom Stoff.',
    topic: 'Wärmelehre',
    grade: 7,
  },
  'energie-geht-verloren': {
    label: 'Energie geht verloren oder wird verbraucht',
    explanation: 'Energie bleibt insgesamt erhalten. Sie wird nur umgewandelt und weitergegeben; bei Reibung bleibt ein Teil als Wärme in der Umgebung, die man kaum noch nutzen kann.',
    topic: 'Energie',
    grade: 7,
  },
  'leistung-gleich-energie': {
    label: 'Leistung und Energie sind dasselbe (eine Kilowattstunde ist eine Leistung)',
    explanation: 'Leistung ist Energie je Zeit (in Watt). Eine Kilowattstunde ist eine Energie: Sie entspricht einer Leistung von einem Kilowatt über eine Stunde.',
    topic: 'Energie',
    grade: 9,
  },
  'schwere-koerper-sinken': {
    label: 'Schwere Körper sinken im Wasser, leichte schwimmen',
    explanation: 'Ob ein Körper schwimmt, hängt von seiner Dichte im Vergleich zum Wasser ab, nicht von seiner Masse. Ein riesiges Schiff aus Stahl schwimmt, eine kleine Stahlkugel sinkt.',
    topic: 'Dichte',
    grade: 9,
  },
  // Mechanik
  'masse-gleich-gewicht': {
    label: 'Masse und Gewicht sind dasselbe',
    explanation: 'Die Masse (in kg) gibt an, wie viel Stoff ein Körper hat, und ist überall gleich. Die Gewichtskraft (in N) hängt vom Ortsfaktor ab: F_G = m · g.',
    topic: 'Kräfte',
    grade: 7,
  },
  'masse-aendert-sich-mond': {
    label: 'Auf dem Mond hat ein Körper weniger Masse',
    explanation: 'Die Masse bleibt gleich, nur die Gewichtskraft ist auf dem Mond kleiner, weil der Ortsfaktor dort kleiner ist.',
    topic: 'Kräfte',
    grade: 8,
  },
  'schwerer-faellt-schneller': {
    label: 'Schwerere Körper fallen schneller',
    explanation: 'Ohne Luftwiderstand fallen alle Körper gleich schnell, denn die größere Gewichtskraft trifft auf eine ebenso größere Trägheit. Eine Feder fällt in Luft nur wegen des Luftwiderstands langsamer.',
    topic: 'Bewegung und Kräfte',
    grade: 8,
  },
  'ohne-kraft-stillstand': {
    label: 'Ohne Kraft kommt jeder bewegte Körper zum Stillstand',
    explanation: 'Ein Körper bleibt in Ruhe oder bewegt sich gleichförmig geradeaus, solange keine Kraft wirkt. Reibung ist eine Kraft, die ihn bremst; ohne sie würde er nicht langsamer.',
    topic: 'Bewegung und Kräfte',
    grade: 8,
  },
  'traegheit-ist-kraft': {
    label: 'Trägheit ist eine Kraft, die den Körper nach vorn schiebt',
    explanation: 'Trägheit ist die Eigenschaft eines Körpers, seinen Bewegungszustand beizubehalten. Sie ist keine Kraft: Beim Bremsen im Auto bewegen sich Insassen nur weiter, weil keine Kraft sie mitbremst.',
    topic: 'Bewegung und Kräfte',
    grade: 8,
  },
  'groesserer-uebt-mehr-kraft-aus': {
    label: 'Beim Zusammenstoß übt der größere Körper die größere Kraft aus',
    explanation: 'Beide Körper üben beim Zusammenstoß gleich große, entgegengesetzte Kräfte aufeinander aus (Wechselwirkung). Unterschiedlich sind die Wirkungen, weil die Massen verschieden sind.',
    topic: 'Bewegung und Kräfte',
    grade: 8,
  },
  'geschwindigkeit-gleich-beschleunigung': {
    label: 'Hohe Geschwindigkeit bedeutet große Beschleunigung',
    explanation: 'Die Geschwindigkeit sagt, wie schnell man ist, die Beschleunigung, wie schnell sie sich ändert. Ein Zug mit gleichbleibend hoher Geschwindigkeit beschleunigt nicht.',
    topic: 'Bewegung und Kräfte',
    grade: 7,
  },
  // Optik
  sehstrahlen: {
    label: 'Beim Sehen gehen Strahlen vom Auge zum Gegenstand',
    explanation: 'Wir sehen, weil Licht vom Gegenstand ins Auge gelangt. Das Licht geht von einer Lichtquelle oder einem beleuchteten Körper aus, das Auge empfängt es nur.',
    topic: 'Optik',
    grade: 8,
  },
  'mond-eigenlicht': {
    label: 'Der Mond leuchtet selbst',
    explanation: 'Der Mond ist keine Lichtquelle: Wir sehen ihn, weil er Sonnenlicht in Richtung Erde zurückwirft.',
    topic: 'Optik',
    grade: 8,
  },
  'mondphasen-erdschatten': {
    label: 'Die Mondphasen entstehen, weil der Schatten der Erde auf den Mond fällt',
    explanation: 'Die Phasen zeigen, wie viel vom beleuchteten Teil des Mondes wir von der Erde aus sehen; der Mond wird immer zur Hälfte von der Sonne beschienen. Der Erdschatten spielt nur bei einer Mondfinsternis eine Rolle.',
    topic: 'Optik',
    grade: 8,
  },
  'schatten-ist-etwas': {
    label: 'Ein Schatten ist ein dunkler Stoff oder gehört zum Körper',
    explanation: 'Ein Schatten ist ein Raumgebiet hinter dem Körper, in das kein Licht der Quelle gelangt, weil der Körper es abschirmt.',
    topic: 'Optik',
    grade: 8,
  },
  'licht-ohne-laufzeit': {
    label: 'Licht ist sofort überall, es braucht keine Zeit',
    explanation: 'Licht breitet sich zwar sehr schnell, aber endlich schnell aus (rund 300 000 km/s). Für das Licht von der Sonne zur Erde braucht es etwa acht Minuten.',
    topic: 'Optik',
    grade: 8,
  },
  // Akustik und Magnetismus
  'schall-im-vakuum': {
    label: 'Schall breitet sich auch im luftleeren Raum aus',
    explanation: 'Schall braucht einen Stoff, in dem sich Schwingungen weitergeben (Luft, Wasser, Metall). Im Vakuum gibt es nichts, was schwingen könnte, also auch keinen Schall.',
    topic: 'Schall',
    grade: 7,
  },
  'laut-gleich-hoch': {
    label: 'Ein lauter Ton ist ein hoher Ton',
    explanation: 'Die Lautstärke hängt von der Amplitude der Schwingung ab, die Tonhöhe von der Frequenz. Ein Bass kann sehr laut sein, ein Piepton sehr leise.',
    topic: 'Schall',
    grade: 7,
  },
  'magnet-zieht-alle-metalle': {
    label: 'Ein Magnet zieht alle Metalle an',
    explanation: 'Ein Magnet zieht nur Eisen, Nickel, Kobalt und ihre Legierungen an. Aluminium, Kupfer oder Gold spürt er nicht.',
    topic: 'Magnetismus',
    grade: 8,
  },
  // Physik: Bewegung und Geschwindigkeit (#1859, Paket ph7-09)
  'st-horizontal-gleichmaessig': {
    label: 'Eine waagerechte Linie im Weg-Zeit-Diagramm heißt: gleichmäßig schnell oder besonders schnell',
    explanation: 'Im Weg-Zeit-Diagramm steht auf der waagerechten Achse die Zeit. Bleibt der Ort bei laufender Zeit gleich, ruht der Körper und seine Geschwindigkeit ist null.',
    topic: 'Bewegung und Kräfte',
    grade: 7,
  },
  'st-steigung-als-hoehe': {
    label: 'Im Weg-Zeit-Diagramm ist der Körper mit dem höheren Punkt schneller',
    explanation: 'Die Geschwindigkeit ist die Steigung der Linie, also der Weg je Zeit. Die Höhe eines Punktes sagt nur, wie weit der Körper zu diesem Zeitpunkt vom Start entfernt ist.',
    topic: 'Bewegung und Kräfte',
    grade: 7,
  },
  'st-diagramm-ist-bahn': {
    label: 'Das Weg-Zeit-Diagramm zeigt die Form der Bahn',
    explanation: 'Das Diagramm zeigt den Ort in Abhängigkeit von der Zeit, nicht den Weg im Raum. Ein Knick bedeutet eine geänderte Geschwindigkeit, nicht eine Kurve oder einen Hügel.',
    topic: 'Bewegung und Kräfte',
    grade: 7,
  },
  'mittel-der-geschwindigkeiten': {
    label: 'Die mittlere Geschwindigkeit ist der Mittelwert der Einzelgeschwindigkeiten',
    explanation: 'Die mittlere Geschwindigkeit ist die gesamte Strecke geteilt durch die gesamte Zeit. Wer länger mit kleiner Geschwindigkeit fährt, trägt entsprechend mehr zum Mittel bei.',
    topic: 'Bewegung und Kräfte',
    grade: 7,
  },
  'gleichfoermig-gleich-geradlinig': {
    label: 'Gleichförmig heißt nur, dass der Körper geradeaus fährt',
    explanation: 'Gleichförmig bedeutet, dass die Geschwindigkeit nach Betrag und Richtung gleich bleibt: In gleichen Zeiten werden gleiche Strecken zurückgelegt. Auch auf einer geraden Bahn kann ein Körper schneller oder langsamer werden.',
    topic: 'Bewegung und Kräfte',
    grade: 7,
  },
  'strecke-gleich-ortsaenderung': {
    label: 'Kehrt ein Körper zum Start zurück, hat er keine Strecke zurückgelegt',
    explanation: 'Die Strecke ist die Länge des tatsächlich gefahrenen Weges. Ob Start und Ziel zusammenfallen, spielt dafür keine Rolle.',
    topic: 'Bewegung und Kräfte',
    grade: 7,
  },
  'reaktionsweg-gleich-bremsweg': {
    label: 'Der Anhalteweg ist nur der Bremsweg',
    explanation: 'Bevor die Bremse wirkt, vergeht die Reaktionszeit, in der das Fahrzeug ungebremst weiterfährt. Der Anhalteweg ist die Summe aus Reaktionsweg und Bremsweg.',
    topic: 'Bewegung und Kräfte',
    grade: 7,
  },
  'zahl-groesser-schneller': {
    label: 'Die größere Zahl bedeutet die größere Geschwindigkeit, egal in welcher Einheit',
    explanation: 'Geschwindigkeiten kann man nur vergleichen, wenn sie in derselben Einheit angegeben sind. Erst nach dem Umrechnen zeigt die größere Zahl die größere Geschwindigkeit.',
    topic: 'Bewegung und Kräfte',
    grade: 7,
  },
  // Physik: Licht und Reflexion (#1859, Paket ph8-05)
  'lichtstrahl-sichtbar': {
    label: 'Ein Lichtstrahl ist ein sichtbarer Faden aus Licht',
    explanation: 'Ein Lichtstrahl ist ein Modell: eine gedachte gerade Linie, die die Ausbreitungsrichtung des Lichts angibt. Seitlich sehen wir Licht nur, wenn etwas es ins Auge streut, etwa Staub in der Luft.',
    topic: 'Optik',
    grade: 8,
  },
  'licht-hoert-auf': {
    label: 'Licht hört nach einer gewissen Strecke auf',
    explanation: 'Licht breitet sich ohne Hindernis immer weiter aus. Mit wachsender Entfernung verteilt es sich nur auf eine größere Fläche und wirkt deshalb schwächer.',
    topic: 'Optik',
    grade: 8,
  },
  'licht-verbraucht': {
    label: 'Licht wird beim Auftreffen auf einen Körper verbraucht',
    explanation: 'Trifft Licht auf einen Körper, wird es durchgelassen, zurückgeworfen oder aufgenommen. Das aufgenommene Licht ist nicht verschwunden: Seine Energie wird in Wärme umgewandelt und erwärmt den Körper.',
    topic: 'Optik',
    grade: 8,
  },
  'reflexion-nur-glatt': {
    label: 'Nur glatte Flächen wie Spiegel werfen Licht zurück',
    explanation: 'Jede Fläche wirft einen Teil des Lichts zurück. An rauen Flächen steht die Oberfläche im Kleinen in viele Richtungen geneigt, das Licht wird gestreut. An glatten Flächen wird es gerichtet reflektiert.',
    topic: 'Optik',
    grade: 8,
  },
  'winkel-zum-lot': {
    label: 'Der Einfallswinkel wird zur Spiegelfläche gemessen',
    explanation: 'Einfalls- und Reflexionswinkel werden immer zum Lot gemessen, der Senkrechten auf der Spiegelfläche im Auftreffpunkt. Zur Fläche gemessen ergäbe sich der Ergänzungswinkel zu 90 Grad.',
    topic: 'Optik',
    grade: 8,
  },
  'spiegelbild-auf-spiegel': {
    label: 'Das Spiegelbild liegt auf der Spiegelfläche oder lässt sich dahinter auffangen',
    explanation: 'Beim ebenen Spiegel scheint das Bild so weit hinter dem Spiegel zu liegen, wie der Gegenstand davor steht. Dort kommt aber kein Licht an: Das Bild ist scheinbar und lässt sich nicht auf einem Schirm auffangen.',
    topic: 'Optik',
    grade: 8,
  },
  'spiegel-links-rechts': {
    label: 'Ein Spiegel vertauscht links und rechts',
    explanation: 'Ein ebener Spiegel kehrt nur die Richtung senkrecht zur Spiegelfläche um, also vorn und hinten. Links und rechts erscheinen vertauscht, weil wir uns zum Vergleich gedanklich umdrehen.',
    topic: 'Optik',
    grade: 8,
  },
  // Physik: Reihen- und Parallelschaltung (#1859, Paket ph9-03)
  'erste-lampe-heller': {
    label: 'In einer Reihenschaltung leuchtet die erste Lampe heller',
    explanation: 'In der Reihenschaltung fließt durch alle Lampen derselbe Strom. Gleiche Lampen leuchten deshalb gleich hell, die Stromstärke nimmt entlang des Kreises nicht ab.',
    topic: 'Elektrizitätslehre',
    grade: 9,
  },
  'parallel-spannung-addiert': {
    label: 'In der Parallelschaltung addieren sich die Spannungen der Zweige',
    explanation: 'Alle Zweige einer Parallelschaltung liegen an denselben beiden Punkten. An jedem Zweig liegt deshalb die volle Spannung der Quelle, sie verdoppelt sich nicht.',
    topic: 'Elektrizitätslehre',
    grade: 9,
  },
  'parallel-spannung-teilt': {
    label: 'In der Parallelschaltung teilt sich die Spannung auf die Zweige auf',
    explanation: 'In der Parallelschaltung liegt an jedem Zweig die volle Quellenspannung. Aufgeteilt wird nicht die Spannung, sondern der Strom.',
    topic: 'Elektrizitätslehre',
    grade: 9,
  },
  'reihe-spannung-gleich': {
    label: 'In der Reihenschaltung liegt an jeder Lampe die volle Spannung der Quelle',
    explanation: 'In der Reihenschaltung teilt sich die Quellenspannung auf die Lampen auf. Die Teilspannungen ergeben zusammen die Quellenspannung, bei gleichen Lampen bekommt jede denselben Anteil.',
    topic: 'Elektrizitätslehre',
    grade: 9,
  },
  'reihe-ausfall-heller': {
    label: 'Fällt in der Reihenschaltung eine Lampe aus, leuchtet die andere heller',
    explanation: 'Die Reihenschaltung hat nur einen Stromweg. Fehlt eine Lampe, ist der Stromkreis unterbrochen und die andere Lampe erlischt.',
    topic: 'Elektrizitätslehre',
    grade: 9,
  },
  'reihe-ausfall-weiter': {
    label: 'Fällt in der Reihenschaltung eine Lampe aus, leuchtet die andere unverändert weiter',
    explanation: 'Die Reihenschaltung hat nur einen Stromweg. Fehlt eine Lampe, ist der Stromkreis unterbrochen und es fließt nirgends Strom.',
    topic: 'Elektrizitätslehre',
    grade: 9,
  },
  'parallel-ausfall-erlischt': {
    label: 'Fällt in der Parallelschaltung eine Lampe aus, erlischt die andere auch',
    explanation: 'Jeder Zweig bildet mit der Quelle einen eigenen geschlossenen Stromkreis. Fällt ein Zweig aus, bleibt der andere geschlossen und die Lampe leuchtet unverändert.',
    topic: 'Elektrizitätslehre',
    grade: 9,
  },
  'wohnung-in-reihe': {
    label: 'Die Geräte im Haushalt sind in Reihe geschaltet',
    explanation: 'Haushaltsgeräte hängen parallel an der Netzspannung. So bekommt jedes Gerät die volle Spannung und lässt sich unabhängig von den anderen ein- und ausschalten.',
    topic: 'Elektrizitätslehre',
    grade: 9,
  },
  'messgeraet-falsch': {
    label: 'Ein Amperemeter kann man beliebig, auch parallel zur Lampe, einbauen',
    explanation: 'Ein Amperemeter muss vom gesamten zu messenden Strom durchflossen werden und kommt deshalb in Reihe. Parallel zur Lampe überbrückt es sie wegen seines sehr kleinen Widerstands.',
    topic: 'Elektrizitätslehre',
    grade: 9,
  },
  'voltmeter-in-reihe': {
    label: 'Ein Voltmeter wird in Reihe zum Bauteil geschaltet',
    explanation: 'Die Spannung liegt zwischen zwei Punkten an. Das Voltmeter wird deshalb parallel zum Bauteil an dessen beide Anschlüsse gelegt und hat einen sehr großen Widerstand.',
    topic: 'Elektrizitätslehre',
    grade: 9,
  },
  'spannung-fliesst': {
    label: 'Die Spannung fließt durch die Leitung',
    explanation: 'Fließen kann nur der Strom, also bewegte Ladungsträger. Die Spannung liegt zwischen zwei Punkten an und gibt an, wie stark die Quelle die Ladungsträger antreibt.',
    topic: 'Elektrizitätslehre',
    grade: 9,
  },
  'strom-gleich-spannung': {
    label: 'Strom und Spannung sind dasselbe',
    explanation: 'Strom ist die Bewegung der Ladungsträger durch ein Bauteil, Spannung ist der Antrieb zwischen zwei Punkten. Sie haben verschiedene Einheiten, Ampere und Volt.',
    topic: 'Elektrizitätslehre',
    grade: 9,
  },
  'strom-teilt-gleich': {
    label: 'Bei einer Verzweigung teilt sich der Strom stets zu gleichen Teilen auf',
    explanation: 'Am Knoten ist die Summe der zufließenden Ströme gleich der Summe der abfließenden Ströme. Wie sie sich aufteilen, hängt von den Widerständen der Zweige ab.',
    topic: 'Elektrizitätslehre',
    grade: 9,
  },
  'parallel-strom-gleich': {
    label: 'Durch jeden Zweig einer Verzweigung fließt der volle Strom der Zuleitung',
    explanation: 'Der Strom der Zuleitung teilt sich auf die Zweige auf. Die Ströme der Zweige ergeben zusammen den Strom der Zuleitung (Knotenregel).',
    topic: 'Elektrizitätslehre',
    grade: 9,
  },
  'batterie-strom-vorrat': {
    label: 'Eine Batterie enthält einen Vorrat an Strom, der verbraucht wird',
    explanation: 'Die Ladungsträger sind schon im Leiter und kreisen. Die Batterie treibt sie an, wie eine Pumpe das Wasser im Kreislauf. Aufgebraucht wird ihr Energievorrat, nicht der Strom.',
    topic: 'Elektrizitätslehre',
    grade: 9,
  },
};

/** Alle Kennungen des Katalogs. */
export const MISCONCEPTION_IDS: readonly string[] = Object.keys(MISCONCEPTIONS);

/** Der Katalogeintrag zu einer Kennung, sonst `undefined`. */
export const misconceptionOf = (id: string): Misconception | undefined => (Object.hasOwn(MISCONCEPTIONS, id) ? MISCONCEPTIONS[id] : undefined);

/**
 * Text, den die Oberfläche nach einer falschen Antwort zeigt („Das ist eine verbreitete Vorstellung: … Richtig ist: …“); leer, wenn die
 * Kennung keine Fehlvorstellung ist (z. B. eine Rechenfehlerregel).
 */
export function misconceptionHint(id: string): string {
  const m = misconceptionOf(id);
  return m ? `Verbreitete Vorstellung: „${m.label}“. ${m.explanation}` : '';
}
