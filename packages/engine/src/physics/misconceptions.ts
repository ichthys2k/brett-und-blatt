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
    explanation: 'Energie bleibt insgesamt erhalten. Sie wird nur umgewandelt und weitergegeben; bei Reibung bleibt ein Teil als thermische Energie in der Umgebung, die man kaum noch nutzen kann.',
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
    explanation: 'Ein Magnet zieht nur Eisen, Nickel, Cobalt und viele ihrer Legierungen an. Aluminium, Kupfer oder Gold spürt er nicht.',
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
    explanation: 'Gleichförmig bedeutet, dass die Geschwindigkeit gleich groß bleibt: In gleichen Zeiten werden gleiche Strecken zurückgelegt. Auch auf einer geraden Bahn kann ein Körper schneller oder langsamer werden.',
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
  // Physik: Klasse 7 (#1859, Pakete ph7-01 bis ph7-08)
  'beobachtung-erklaerung': {
    label: 'Eine Erklärung („weil …“) ist schon eine Beobachtung',
    explanation: 'Eine Beobachtung hält nur fest, was man wahrnimmt oder misst. Das „Warum“ ist eine Erklärung oder Deutung.',
    topic: 'Naturwissenschaftlich arbeiten',
    grade: 7,
  },
  'hypothese-ist-ergebnis': {
    label: 'Eine Hypothese ist ein schon feststehendes Ergebnis',
    explanation: 'Eine Hypothese ist eine Vermutung vor dem Versuch. Erst das Experiment zeigt, ob sie bestätigt oder widerlegt wird.',
    topic: 'Naturwissenschaftlich arbeiten',
    grade: 7,
  },
  'bestaetigung-beweis': {
    label: 'Ein passender Versuch beweist die Hypothese für alle Zeit',
    explanation: 'Ein passender Versuch stützt eine Hypothese nur. Ein einziger gut durchgeführter Versuch, der nicht passt, kann sie dagegen widerlegen.',
    topic: 'Naturwissenschaftlich arbeiten',
    grade: 7,
  },
  'variablen-mehrere-geaendert': {
    label: 'Man darf mehrere Größen gleichzeitig ändern',
    explanation: 'Ändert man mehrere Größen auf einmal, weiß man nicht, welche die Wirkung hat. Man ändert nur eine und hält die übrigen gleich.',
    topic: 'Naturwissenschaftlich arbeiten',
    grade: 7,
  },
  'messwert-ist-wahrer-wert': {
    label: 'Ein einzelner Messwert ist der wahre Wert',
    explanation: 'Jede Messung hat kleine zufällige Abweichungen. Mehrere Messungen und ihr Mittelwert sind verlässlicher.',
    topic: 'Naturwissenschaftlich arbeiten',
    grade: 7,
  },
  'ausreisser-weglassen': {
    label: 'Auffällige Messwerte darf man einfach weglassen',
    explanation: 'Ein auffälliger Wert kann ein Fehler sein, aber auch Echtes zeigen. Man prüft ihn und misst nach; streichen darf man ihn nur mit einem erkannten Grund (etwa einem Ablesefehler) und vermerkt das.',
    topic: 'Naturwissenschaftlich arbeiten',
    grade: 7,
  },
  'je-desto-gleich-proportional': {
    label: 'Jeder Je-desto-Satz bedeutet „doppelt so viel, doppelt so groß“',
    explanation: 'Ein Je-desto-Satz nennt nur die Richtung der Änderung. Ob der Zusammenhang proportional ist, zeigt erst eine Messreihe.',
    topic: 'Naturwissenschaftlich arbeiten',
    grade: 7,
  },
  'messpunkte-zickzack': {
    label: 'Messpunkte verbindet man mit einem Zickzack durch jeden Punkt',
    explanation: 'Messpunkte schwanken leicht. Eine Ausgleichslinie zeigt den Zusammenhang dahinter.',
    topic: 'Naturwissenschaftlich arbeiten',
    grade: 7,
  },
  'modell-realitaet': {
    label: 'Ein Modell ist ein Abbild der Wirklichkeit',
    explanation: 'Ein Modell ist eine vereinfachte Vorstellung, die bestimmte Eigenschaften erklärt. Es hat Grenzen und ist nicht die Wirklichkeit selbst.',
    topic: 'Naturwissenschaftlich arbeiten',
    grade: 7,
  },
  'zahl-ist-groesse': {
    label: 'Eine Größe besteht nur aus der Zahl',
    explanation: 'Eine Größe hat immer Maßzahl und Einheit. Ohne Einheit ist nicht klar, was die Zahl bedeutet (23 °C, 23 K oder 23 °F).',
    topic: 'Größen und Einheiten',
    grade: 7,
  },
  'einheit-gleich-groesse': {
    label: 'Einheit und Größe verwechselt',
    explanation: 'Die Größe (zum Beispiel Länge) ist die messbare Eigenschaft, die Einheit (zum Beispiel Meter) das Vergleichsmaß. „Die Länge beträgt 5 m“ ist richtig, „Meter ist die Länge“ nicht.',
    topic: 'Größen und Einheiten',
    grade: 7,
  },
  'milli-ist-groesser': {
    label: 'Vorsatz milli für ein Vielfaches gehalten',
    explanation: 'Milli bedeutet ein Tausendstel, also 10⁻³. Ein Millimeter ist kleiner als ein Meter. Das Tausendfache heißt kilo.',
    topic: 'Größen und Einheiten',
    grade: 7,
  },
  'maszahl-groesser-groesse-groesser': {
    label: 'Größere Maßzahl für größere Größe gehalten',
    explanation: 'Die Maßzahl allein sagt nichts über die Größe: Sie hängt von der Einheit ab. 200 cm und 2 m sind dieselbe Länge. Zum Vergleichen muss man in dieselbe Einheit umrechnen.',
    topic: 'Größen und Einheiten',
    grade: 7,
  },
  'liter-gleich-kilogramm': {
    label: 'Liter für eine Einheit der Masse gehalten, 1 l immer 1 kg',
    explanation: 'Das Liter misst ein Volumen. Nur bei Wasser hat 1 l ungefähr die Masse 1 kg; bei anderen Stoffen hat 1 l eine andere Masse.',
    topic: 'Größen und Einheiten',
    grade: 7,
  },
  'messwert-exakt': {
    label: 'Ein sorgfältig gemessener Wert ist exakt',
    explanation: 'Jede Messung hat eine Unsicherheit, weil Messgerät und Ablesen nur endlich genau sind. Sorgfalt verkleinert sie, beseitigt sie aber nie ganz.',
    topic: 'Messen und Genauigkeit',
    grade: 7,
  },
  'stellen-gleich-genauigkeit': {
    label: 'Mehr angegebene Stellen bedeuten ein genaueres Ergebnis',
    explanation: 'Die Genauigkeit legt das Messgerät fest, nicht die Zahl der Stellen. Mehr Stellen als die Skala erlaubt täuschen eine Genauigkeit vor, die es nicht gibt.',
    topic: 'Messen und Genauigkeit',
    grade: 7,
  },
  'messbereich-gleich-genauigkeit': {
    label: 'Messbereich mit Genauigkeit verwechselt',
    explanation: 'Der Messbereich nennt kleinsten und größten messbaren Wert. Die Genauigkeit sagt, wie fein das Gerät anzeigt (Skalenteil). Beides ist unabhängig.',
    topic: 'Messen und Genauigkeit',
    grade: 7,
  },
  'schall-ist-luftstrom': {
    label: 'Schall ist Luft, die von der Quelle zum Ohr strömt',
    explanation: 'Beim Schall wird eine Schwingung weitergegeben. Die Luftteilchen schwingen nur um ihren Platz hin und her und strömen nicht von der Quelle zum Ohr.',
    topic: 'Schall',
    grade: 7,
  },
  'schall-schneller-in-luft': {
    label: 'Schall ist in Luft am schnellsten',
    explanation: 'In festen Stoffen ist Schall am schnellsten, weil die Teilchen dicht beieinander liegen und die Schwingung schnell weitergeben. In Gasen ist er am langsamsten.',
    topic: 'Schall',
    grade: 7,
  },
  'schall-so-schnell-wie-licht': {
    label: 'Schall und Licht breiten sich gleich schnell aus',
    explanation: 'Licht ist rund eine Million Mal so schnell wie Schall. Deshalb sieht man den Blitz zuerst und hört den Donner erst später.',
    topic: 'Schall',
    grade: 7,
  },
  'lauter-schall-schneller': {
    label: 'Lauter Schall ist schneller als leiser Schall',
    explanation: 'Die Schallgeschwindigkeit hängt vom Stoff und seiner Temperatur ab, nicht von der Lautstärke. Laute und leise Töne sind gleich schnell unterwegs.',
    topic: 'Schall',
    grade: 7,
  },
  'hoerschaden-heilt-von-selbst': {
    label: 'Hörschäden verschwinden nach einer Pause immer von selbst',
    explanation: 'Zu laute Geräusche können Sinneszellen im Ohr dauerhaft zerstören. Sie wachsen nicht nach, deshalb sind Hörschäden oft bleibend.',
    topic: 'Schall',
    grade: 7,
  },
  'gewoehnung-schuetzt-gehoer': {
    label: 'Wer sich an Lärm gewöhnt, nimmt keinen Schaden mehr',
    explanation: 'Das Gehör nimmt auch dann Schaden, wenn man den Lärm nicht mehr als störend empfindet. Gewöhnung schützt nicht.',
    topic: 'Schall',
    grade: 7,
  },
  'amplitude-ganz': {
    label: 'Die Amplitude ist der ganze Weg zwischen den beiden äußersten Punkten',
    explanation: 'Die Amplitude ist die größte Auslenkung aus der Ruhelage, also nur der Weg von der Mitte bis zu einem äußersten Punkt. Der ganze Weg zwischen beiden äußersten Punkten ist doppelt so groß.',
    topic: 'Schwingungen',
    grade: 7,
  },
  'frequenz-gleich-dauer': {
    label: 'Die Frequenz ist die Dauer einer Schwingung',
    explanation: 'Die Frequenz gibt an, wie viele Schwingungen in einer Sekunde stattfinden. Die Dauer einer einzelnen Schwingung heißt Periodendauer; beide sind Kehrwerte voneinander.',
    topic: 'Schwingungen',
    grade: 7,
  },
  'amplitude-aendert-tonhoehe': {
    label: 'Eine größere Amplitude macht den Ton höher',
    explanation: 'Die Tonhöhe hängt nur von der Frequenz ab. Eine größere Amplitude macht den Ton lauter, aber nicht höher.',
    topic: 'Schwingungen',
    grade: 7,
  },
  'hoher-ton-langsame-schwingung': {
    label: 'Hohe Töne entstehen durch langsame Schwingungen',
    explanation: 'Je höher ein Ton, desto größer ist seine Frequenz, der Körper schwingt also schneller hin und her.',
    topic: 'Schwingungen',
    grade: 7,
  },
  'ultraschall-zu-leise': {
    label: 'Ultraschall ist unhörbar, weil er zu leise ist',
    explanation: 'Ultraschall liegt in der Frequenz oberhalb des Hörbereichs. Auch sehr lauter Ultraschall bleibt für das menschliche Ohr unhörbar.',
    topic: 'Schwingungen',
    grade: 7,
  },
  'pendel-masse-aendert-periode': {
    label: 'Eine schwerere Pendelkugel schwingt langsamer',
    explanation: 'Bei kleinen Ausschlägen hängt die Periodendauer eines Fadenpendels nicht von der Masse ab, sondern von der Fadenlänge.',
    topic: 'Schwingungen',
    grade: 7,
  },
  'amplitude-aendert-periode': {
    label: 'Je weiter das Pendel ausgelenkt wird, desto länger dauert eine Schwingung',
    explanation: 'Bei kleinen Winkeln ist die Periodendauer eines Fadenpendels unabhängig von der Amplitude: Ein größerer Weg wird mit größerer Geschwindigkeit durchlaufen.',
    topic: 'Schwingungen',
    grade: 7,
  },
  'schmelz-menge': {
    label: 'Die Schmelztemperatur von Eis hängt von der Eismenge ab',
    explanation: 'Eis schmilzt bei normalem Luftdruck bei 0 °C, egal wie viel Eis es ist. Solange Eis und Wasser zusammen vorliegen, bleibt die Temperatur bei 0 °C.',
    topic: 'Wärmelehre',
    grade: 7,
  },
  'siede-menge': {
    label: 'Die Siedetemperatur hängt von der Wassermenge ab',
    explanation: 'Die Siedetemperatur ist bei gegebenem Luftdruck eine Eigenschaft des Stoffes. Eine größere Menge Wasser braucht nur länger, bis sie 100 °C erreicht.',
    topic: 'Wärmelehre',
    grade: 7,
  },
  'sieden-weiter-heisser': {
    label: 'Siedendes Wasser wird bei weiterem Heizen immer heißer',
    explanation: 'Während des Siedens bleibt die Temperatur bei normalem Luftdruck bei 100 °C. Die zugeführte Energie lässt das Wasser verdampfen.',
    topic: 'Wärmelehre',
    grade: 7,
  },
  'schmelz-temperatur-steigt': {
    label: 'Beim Schmelzen steigt die Temperatur des Eises weiter an',
    explanation: 'Während das Eis schmilzt, bleibt die Temperatur bei 0 °C. Die zugeführte Energie wird zum Schmelzen gebraucht, erst danach steigt die Temperatur des Wassers.',
    topic: 'Wärmelehre',
    grade: 7,
  },
  'fuehlen-ist-messen': {
    label: 'Was sich kälter anfühlt, hat die niedrigere Temperatur',
    explanation: 'Körper, die lange im selben Raum liegen, haben dieselbe Temperatur. Metall fühlt sich kälter an, weil es die Wärme der Hand besser ableitet.',
    topic: 'Wärmelehre',
    grade: 7,
  },
  'thermometer-sofort': {
    label: 'Ein Thermometer zeigt sofort die richtige Temperatur an',
    explanation: 'Ein Thermometer zeigt seine eigene Temperatur an. Erst wenn sie sich an die des gemessenen Körpers angeglichen hat, ist der Wert richtig.',
    topic: 'Wärmelehre',
    grade: 7,
  },
  'skala-ungleichmaessig': {
    label: 'Die Skala eines Thermometers kann beliebig geteilt werden',
    explanation: 'Die Skala ist zwischen den Fixpunkten in gleiche Teile geteilt, damit gleiche Temperaturunterschiede gleich langen Strecken entsprechen und sich Werte zuverlässig ablesen lassen.',
    topic: 'Wärmelehre',
    grade: 7,
  },
  'feststoff-keine-ausdehnung': {
    label: 'Feste Stoffe dehnen sich bei Erwärmung nicht aus',
    explanation: 'Auch feste Stoffe werden bei Erwärmung größer, nur viel weniger als Flüssigkeiten und Gase. Deshalb brauchen Brücken und Schienen Dehnungsfugen.',
    topic: 'Wärmelehre',
    grade: 7,
  },
  'null-grad-keine-waerme': {
    label: 'Bei 0 °C hat ein Körper keine thermische Energie mehr',
    explanation: '0 °C ist nur der Nullpunkt der Celsiusskala (Schmelztemperatur von Eis). Auch Eis von 0 °C enthält thermische Energie.',
    topic: 'Wärmelehre',
    grade: 7,
  },
  'energie-erzeugt': {
    label: 'Kraftwerke und Geräte erzeugen Energie',
    explanation: 'Energie entsteht nicht aus dem Nichts. Ein Kraftwerk wandelt eine vorhandene Energieform (z. B. Bewegungs- oder chemische Energie) in elektrische Energie um.',
    topic: 'Energie',
    grade: 7,
  },
  'kraft-gleich-energie': {
    label: 'Kraft und Energie sind dasselbe',
    explanation: 'Kraft und Energie sind verschiedene Größen. Eine Kraft wirkt zwischen Körpern und verformt sie oder ändert ihre Bewegung; Energie ist gespeichert und lässt sich übertragen und umwandeln.',
    topic: 'Energie',
    grade: 7,
  },
  'energie-ist-stoff': {
    label: 'Energie ist ein Stoff, der in Körpern steckt und aufgebraucht wird',
    explanation: 'Energie ist kein Stoff, sondern eine Größe, die beschreibt, was ein System bewirken kann. Sie wird gespeichert und übertragen, ohne dass sie weniger wird.',
    topic: 'Energie',
    grade: 7,
  },
  'ruhe-keine-energie': {
    label: 'Ruhende Körper haben keine Energie',
    explanation: 'Auch ein ruhender Körper kann Energie speichern, etwa Lageenergie in der Höhe oder thermische Energie, weil seine Teilchen sich bewegen.',
    topic: 'Energie',
    grade: 7,
  },
  'strahlung-braucht-luft': {
    label: 'Wärmestrahlung braucht Luft oder einen Stoff',
    explanation: 'Wärmestrahlung braucht keinen Stoff und läuft auch durch den leeren Raum. Deshalb erreicht uns die Wärme der Sonne.',
    topic: 'Wärmelehre',
    grade: 7,
  },
  'metall-kaelter': {
    label: 'Metall hat eine niedrigere Temperatur als Holz',
    explanation: 'Beide haben im selben Raum dieselbe Temperatur. Metall leitet die Wärme der Hand besser weg und fühlt sich deshalb kälter an.',
    topic: 'Wärmelehre',
    grade: 7,
  },
  'daemmung-haelt-kaelte-draussen': {
    label: 'Wärmedämmung hält die Kälte draußen',
    explanation: 'Es strömt keine Kälte ins Haus. Energie fließt von warm nach kalt, und die Dämmung bremst diesen Wärmestrom nach außen.',
    topic: 'Energie',
    grade: 7,
  },
  'waerme-steigt-auf': {
    label: 'Wärme selbst ist leicht und steigt auf',
    explanation: 'Aufsteigen kann nur erwärmte Luft oder Flüssigkeit: Sie dehnt sich aus, und ein Liter davon ist leichter als ein Liter der kälteren Umgebung. Wärme ist kein Stoff, der selbst steigt.',
    topic: 'Wärmelehre',
    grade: 7,
  },
  'dunkel-reflektiert-strahlung': {
    label: 'Dunkle Flächen werfen Strahlung zurück',
    explanation: 'Dunkle Flächen nehmen Wärmestrahlung besser auf, helle werfen mehr zurück. Darum wird ein dunkles Auto in der Sonne heißer.',
    topic: 'Wärmelehre',
    grade: 7,
  },
  'dauerkipp-lueftet-gut': {
    label: 'Dauerhaft gekippte Fenster lüften besonders gut',
    explanation: 'Beim Dauerkippen wird die Luft nur langsam getauscht, dafür kühlen Wände und Fensterrahmen dauernd aus. Stoßlüften tauscht die Luft schnell und lässt die Wände warm.',
    topic: 'Energie',
    grade: 7,
  },
  'gluehlampe-effizient': {
    label: 'Eine Glühlampe wandelt die Energie fast ganz in Licht um',
    explanation: 'Bei einer Glühlampe wird nur ein kleiner Teil der zugeführten Energie zu Licht, der größte Teil geht als Wärme an die Umgebung.',
    topic: 'Energie',
    grade: 7,
  },
  'energie-wird-erzeugt': {
    label: 'Geräte oder der Körper erzeugen Energie neu',
    explanation: 'Energie wird nicht erzeugt, sondern aus einer Form in eine andere umgewandelt und übertragen. Dafür muss sie dem Gerät oder dem Körper zugeführt werden.',
    topic: 'Energie',
    grade: 7,
  },
  'standby-verbraucht-nichts': {
    label: 'Ein Gerät im Stand-by verbraucht keine Energie',
    explanation: 'Im Stand-by bleibt ein Teil des Geräts in Bereitschaft und nimmt dafür dauernd Energie auf. Sie ist klein, summiert sich aber über viele Geräte und ein ganzes Jahr.',
    topic: 'Energie',
    grade: 7,
  },
  'einschalten-kostet-mehr': {
    label: 'Das Einschalten einer Lampe kostet mehr Energie, als sie für kurze Zeit brennen zu lassen',
    explanation: 'Der Einschaltvorgang braucht nur sehr wenig Energie. Wer eine Lampe auch nur kurz ausschaltet, spart in aller Regel Energie.',
    topic: 'Energie',
    grade: 7,
  },
  'thermostat-heizt-schneller': {
    label: 'Ein höher gedrehtes Heizkörperthermostat heizt schneller',
    explanation: 'Das Thermostat legt nur die Zieltemperatur fest. Solange der Raum kalt ist, ist das Ventil ohnehin offen, er wird also nicht schneller warm; eine höhere Zieltemperatur braucht insgesamt mehr Energie.',
    topic: 'Energie',
    grade: 7,
  },
  'kochen-hoeher-heisser': {
    label: 'Mit mehr Heizenergie wird kochendes Wasser heißer',
    explanation: 'Kochendes Wasser bleibt bei normalem Luftdruck bei etwa 100 °C. Die zusätzliche Energie lässt es nur schneller verdampfen und geht in die Umgebung.',
    topic: 'Energie',
    grade: 7,
  },
  'massnahme-einzig-richtig': {
    label: 'Eine einzelne Maßnahme oder ein einzelnes Merkmal entscheidet allein',
    explanation: 'Meist wirken mehrere Maßnahmen zusammen. Zur Bewertung wägt man Nutzen, Kosten und Nebenwirkungen ab.',
    topic: 'Energie',
    grade: 7,
  },
  // Klasse 8 (Pakete ph8-01 bis ph8-11)
  'kraft-besitz': {
    label: 'Ein Körper hat oder besitzt Kraft',
    explanation: 'Eine Kraft ist keine Eigenschaft eines Körpers, die er mitbringt oder verbraucht. Sie wirkt zwischen zwei Körpern, zum Beispiel wenn der Fuß den Ball trifft.',
    topic: 'Kräfte und ihre Wirkungen',
    grade: 8,
  },
  'kraft-nur-bewegung': {
    label: 'Kräfte gibt es nur, wenn sich etwas bewegt',
    explanation: 'Auch ein ruhender Körper erfährt Kräfte, etwa die Gewichtskraft. Er bleibt in Ruhe, wenn sich die Wirkungen der Kräfte ausgleichen.',
    topic: 'Kräfte und ihre Wirkungen',
    grade: 8,
  },
  'kraft-nur-lebewesen': {
    label: 'Nur Lebewesen können Kräfte ausüben',
    explanation: 'Auch leblose Körper üben Kräfte aus: Ein Tisch stützt ein Buch, eine gespannte Feder zieht zurück.',
    topic: 'Kräfte und ihre Wirkungen',
    grade: 8,
  },
  'hooke-unbegrenzt': {
    label: 'Die Dehnung einer Feder bleibt für jede Kraft proportional',
    explanation: 'Proportional zur Kraft ist die Dehnung nur innerhalb der Elastizitätsgrenze. Bei zu großer Kraft bleibt die Feder verformt und das Hooke\'sche Gesetz gilt nicht mehr.',
    topic: 'Kräfte und ihre Wirkungen',
    grade: 8,
  },
  'verformung-immer-elastisch': {
    label: 'Jede Verformung geht nach dem Ende der Kraft von selbst zurück',
    explanation: 'Das gilt nur für elastische Verformungen, etwa bei einer Feder. Bei plastischer Verformung, etwa von Knete, bleibt die neue Form bestehen.',
    topic: 'Kräfte und ihre Wirkungen',
    grade: 8,
  },
  'gewichtskraft-ueberall-gleich': {
    label: 'Die Gewichtskraft eines Körpers ist überall gleich groß',
    explanation: 'Die Gewichtskraft hängt vom Ortsfaktor ab: Auf dem Mond ist er kleiner als auf der Erde, deshalb ist auch die Gewichtskraft kleiner. Nur die Masse bleibt gleich.',
    topic: 'Kräfte',
    grade: 8,
  },
  'waage-misst-masse': {
    label: 'Eine Waage misst die Masse direkt, ohne eine Kraft zu messen',
    explanation: 'Eine Personen- oder Küchenwaage misst die Kraft, die auf sie wirkt, und zeigt sie als Masse in kg an, umgerechnet mit dem Ortsfaktor der Erde. Auf einem anderen Himmelskörper wäre die Anzeige falsch.',
    topic: 'Kräfte',
    grade: 8,
  },
  'ortsfaktor-einheit-verwechselt': {
    label: 'Der Ortsfaktor wird mit einer falschen Einheit angegeben (N, kg oder m/s)',
    explanation: 'Der Ortsfaktor ist die Gewichtskraft je Kilogramm und hat die Einheit N/kg. Er ist weder eine Kraft (N) noch eine Masse (kg) noch eine Geschwindigkeit (m/s).',
    topic: 'Kräfte',
    grade: 8,
  },
  'bewegung-braucht-kraft': {
    label: 'Für eine Bewegung ist immer eine Kraft in Bewegungsrichtung nötig',
    explanation: 'Eine gleichförmige Bewegung braucht keine resultierende Kraft. Kräfte sind nur nötig, um den Bewegungszustand zu ändern oder bremsende Kräfte wie Reibung auszugleichen.',
    topic: 'Trägheit und Newtons Prinzipien',
    grade: 8,
  },
  'ruhe-keine-kraft': {
    label: 'Auf ruhende Körper wirkt keine Kraft',
    explanation: 'Auf ruhende Körper wirken oft mehrere Kräfte, die sich aber aufheben, zum Beispiel Gewichtskraft und Kraft der Unterlage. Die resultierende Kraft ist null.',
    topic: 'Trägheit und Newtons Prinzipien',
    grade: 8,
  },
  'reibung-keine-kraft': {
    label: 'Reibung ist keine Kraft, sondern nur ein Hindernis',
    explanation: 'Reibung ist eine Kraft, die an der Berührfläche angreift und der Bewegung entgegenwirkt. Sie ändert den Bewegungszustand wie jede andere Kraft.',
    topic: 'Trägheit und Newtons Prinzipien',
    grade: 8,
  },
  'gegenkraft-hebt-auf': {
    label: 'Kraft und Gegenkraft heben sich auf, deshalb kann sich nichts bewegen',
    explanation: 'Kraft und Gegenkraft greifen an verschiedenen Körpern an und können sich daher nicht aufheben. Für die Bewegung eines Körpers zählen nur die Kräfte, die auf ihn wirken.',
    topic: 'Trägheit und Newtons Prinzipien',
    grade: 8,
  },
  'nur-aktiver-uebt-kraft-aus': {
    label: 'Nur der Körper, der aktiv drückt oder zieht, übt eine Kraft aus',
    explanation: 'Kräfte treten immer paarweise auf. Auch der scheinbar passive Körper übt eine gleich große, entgegengesetzte Kraft auf den aktiven aus.',
    topic: 'Trägheit und Newtons Prinzipien',
    grade: 8,
  },
  'kraft-auf-falschen-koerper': {
    label: 'Eine Kraft beschleunigt den Körper, der sie ausübt',
    explanation: 'Eine Kraft ändert den Bewegungszustand des Körpers, auf den sie wirkt. Die eigene Kraft wirkt auf den anderen Körper; beschleunigt wird man durch dessen Gegenkraft.',
    topic: 'Trägheit und Newtons Prinzipien',
    grade: 8,
  },
  'kraft-in-bewegungsrichtung': {
    label: 'Ein fliegender Körper muss eine Kraft in Bewegungsrichtung spüren',
    explanation: 'Nach dem Abwurf wirkt keine Wurfkraft mehr. Die Aufwärtsbewegung ist ein Rest des Bewegungszustands, und nur die Gewichtskraft (und Luftwiderstand) wirken weiter.',
    topic: 'Trägheit und Newtons Prinzipien',
    grade: 8,
  },
  'gleichgewicht-ist-ruhe': {
    label: 'Kräftegleichgewicht bedeutet, dass der Körper ruht',
    explanation: 'Im Kräftegleichgewicht ist die resultierende Kraft null. Der Körper ruht dann oder bewegt sich gleichförmig geradeaus.',
    topic: 'Kräfte zusammensetzen',
    grade: 8,
  },
  'gleichgewicht-keine-kraefte': {
    label: 'Im Kräftegleichgewicht wirken keine Kräfte',
    explanation: 'Im Gleichgewicht wirken durchaus Kräfte, sie heben sich aber in ihrer Wirkung auf. Die Resultierende ist null.',
    topic: 'Kräfte zusammensetzen',
    grade: 8,
  },
  'bewegung-braucht-ueberschuss': {
    label: 'Für eine gleichförmige Bewegung muss die Antriebskraft größer sein als die Widerstandskräfte',
    explanation: 'Bei gleichbleibender Geschwindigkeit auf gerader Bahn ist die resultierende Kraft null: Antriebskraft und Widerstandskräfte sind gleich groß.',
    topic: 'Kräfte zusammensetzen',
    grade: 8,
  },
  'nur-groessere-kraft-zaehlt': {
    label: 'Nur die größere von zwei Kräften zählt',
    explanation: 'Beide Kräfte tragen bei: Gleich gerichtete werden addiert, entgegengesetzte subtrahiert. Die kleinere Kraft schwächt die größere ab, wirkt aber mit.',
    topic: 'Kräfte zusammensetzen',
    grade: 8,
  },
  'richtung-egal-beim-zusammensetzen': {
    label: 'Beim Zusammensetzen von Kräften spielt die Richtung keine Rolle',
    explanation: 'Eine Kraft hat Betrag und Richtung. Gleich gerichtete Kräfte addieren sich, entgegengesetzte subtrahieren sich.',
    topic: 'Kräfte zusammensetzen',
    grade: 8,
  },
  'reibung-vergessen': {
    label: 'Die Reibung wird bei den wirkenden Kräften übersehen',
    explanation: 'Reibung ist eine Kraft, die der Bewegung entgegenwirkt. Bei gleichbleibender Geschwindigkeit ist sie genauso groß wie die Zugkraft.',
    topic: 'Kräfte zusammensetzen',
    grade: 8,
  },
  'schatten-abstand-quelle-vertauscht': {
    label: 'Der Schatten wird größer, wenn die Lichtquelle weiter vom Gegenstand entfernt ist',
    explanation: 'Je näher die Lichtquelle am Gegenstand steht, desto weiter fächert sich das Licht auf und desto größer ist der Schatten auf einem Schirm. Eine weit entfernte Quelle wie die Sonne erzeugt einen Schatten, der fast so groß ist wie der Gegenstand.',
    topic: 'Licht und Schatten',
    grade: 8,
  },
  'halbschatten-ganz-dunkel': {
    label: 'Der Halbschatten ist ein vollständig dunkles Gebiet, nur kleiner',
    explanation: 'Im Halbschatten sieht man noch einen Teil der Lichtquelle, deshalb gelangt dort etwas Licht hin. Er ist heller als der Kernschatten.',
    topic: 'Licht und Schatten',
    grade: 8,
  },
  'finsternis-vertauscht': {
    label: 'Bei der Sonnenfinsternis steht die Erde zwischen Sonne und Mond (bzw. die Mondphasen der Finsternisse sind vertauscht)',
    explanation: 'Bei einer Sonnenfinsternis steht der Mond zwischen Sonne und Erde (Neumond). Bei einer Mondfinsternis liegt die Erde etwa zwischen Sonne und Mond und der Mond tritt in den Erdschatten (Vollmond).',
    topic: 'Licht und Schatten',
    grade: 8,
  },
  'lochkamera-bild-aufrecht': {
    label: 'Das Bild einer Lochkamera steht aufrecht',
    explanation: 'Die Lichtstrahlen laufen geradlinig durch das Loch und kreuzen sich dort. Strahlen von oben treffen unten auf den Schirm und umgekehrt: Das Bild steht auf dem Kopf.',
    topic: 'Licht und Schatten',
    grade: 8,
  },
  'brechung-zur-flaeche': {
    label: 'Der Strahl wird beim Eintritt in Wasser zur Oberfläche hin gebrochen',
    explanation: 'Beim Übergang von Luft in Wasser wird der Strahl zum Lot hin gebrochen, er verläuft also steiler und von der Oberfläche weg.',
    topic: 'Brechung und Sammellinse',
    grade: 8,
  },
  'brechung-immer-zum-lot': {
    label: 'Das Licht wird bei jedem Stoffwechsel zum Lot hin gebrochen',
    explanation: 'Nur beim Übergang in einen Stoff wie Wasser oder Glas wird der Strahl zum Lot hin gebrochen. Beim Austritt in Luft wird er vom Lot weg gebrochen.',
    topic: 'Brechung und Sammellinse',
    grade: 8,
  },
  'brechung-ohne-knick': {
    label: 'Das Licht läuft ohne Richtungsänderung vom einen Stoff in den anderen',
    explanation: 'Beim schrägen Auftreffen auf eine Grenzfläche zwischen durchsichtigen Stoffen ändert das Licht seine Richtung. Nur bei senkrechtem Einfall bleibt sie gleich.',
    topic: 'Brechung und Sammellinse',
    grade: 8,
  },
  'brechung-gegenstand-veraendert': {
    label: 'Durch die Brechung verändert sich der Gegenstand selbst',
    explanation: 'Der Gegenstand bleibt unverändert. Nur der Lichtweg zum Auge knickt an der Grenzfläche ab, deshalb wirkt der Gegenstand verschoben oder geknickt.',
    topic: 'Brechung und Sammellinse',
    grade: 8,
  },
  'scheintiefe-tiefer': {
    label: 'Gegenstände unter Wasser erscheinen tiefer, als sie liegen',
    explanation: 'Von oben betrachtet erscheinen Gegenstände unter Wasser höher, als sie liegen, weil die Strahlen an der Oberfläche vom Lot weg gebrochen werden.',
    topic: 'Brechung und Sammellinse',
    grade: 8,
  },
  'scheintiefe-ort-stimmt': {
    label: 'Ein Gegenstand unter Wasser liegt genau dort, wo man ihn sieht',
    explanation: 'Wegen der Brechung scheint ein Gegenstand höher zu liegen, als er wirklich liegt. Man muss unterhalb des gesehenen Bildes zielen.',
    topic: 'Brechung und Sammellinse',
    grade: 8,
  },
  'brennpunkt-linsenmitte': {
    label: 'Der Brennpunkt ist die Mitte der Linse',
    explanation: 'Der Brennpunkt liegt auf der Achse im Abstand der Brennweite hinter der Linse. Dort treffen sich parallel einfallende Strahlen.',
    topic: 'Brechung und Sammellinse',
    grade: 8,
  },
  'linsenbild-aufrecht': {
    label: 'Das Bild einer Sammellinse auf dem Schirm steht aufrecht',
    explanation: 'Das auf einem Schirm aufgefangene Bild einer Sammellinse steht umgekehrt. Nur das scheinbare Bild einer Lupe ist aufrecht.',
    topic: 'Brechung und Sammellinse',
    grade: 8,
  },
  'linse-abdecken-halbbild': {
    label: 'Bei halb abgedeckter Linse ist nur die Hälfte des Bildes zu sehen',
    explanation: 'Jeder Punkt des Gegenstands sendet Licht durch die ganze Linse. Deckt man einen Teil ab, bleibt das Bild vollständig, wird aber lichtschwächer.',
    topic: 'Brechung und Sammellinse',
    grade: 8,
  },
  'bild-im-brennpunkt': {
    label: 'Das Bild einer Sammellinse entsteht immer im Brennpunkt',
    explanation: 'Nur bei sehr weit entfernten Gegenständen liegt das Bild im Brennpunkt. Sonst liegt es weiter hinten, dort wo sich die Strahlen treffen.',
    topic: 'Brechung und Sammellinse',
    grade: 8,
  },
  'prisma-faerbt': {
    label: 'Das Prisma färbt das weiße Licht ein',
    explanation: 'Weißes Licht enthält schon alle Spektralfarben. Das Prisma trennt sie, weil jede Farbe unterschiedlich stark gebrochen wird. Es fügt keine Farbe hinzu.',
    topic: 'Farben und Spektrum',
    grade: 8,
  },
  'weisses-licht-einfarbig': {
    label: 'Weißes Licht ist eine einzige, einfache Lichtfarbe',
    explanation: 'Weißes Licht ist eine Mischung vieler Lichtfarben. Mit einem Prisma lässt es sich in das Spektrum zerlegen.',
    topic: 'Farben und Spektrum',
    grade: 8,
  },
  'prisma-rot': {
    label: 'Rotes Licht wird im Prisma am stärksten gebrochen',
    explanation: 'Violettes Licht wird am stärksten gebrochen, rotes am schwächsten. Die Reihenfolge der Spektralfarben steht daher von Rot nach Violett.',
    topic: 'Farben und Spektrum',
    grade: 8,
  },
  'uv-sichtbar': {
    label: 'Ultraviolette Strahlung kann man mit dem Auge sehen',
    explanation: 'Ultraviolette Strahlung liegt jenseits des violetten Endes des sichtbaren Lichts. Das Auge nimmt sie nicht wahr, sie kann aber Haut und Augen schädigen.',
    topic: 'Farben und Spektrum',
    grade: 8,
  },
  'malfarben-mischung': {
    label: 'Mischt man farbiges Licht, wird es dunkler wie bei Wasserfarben',
    explanation: 'Beim Mischen von Licht addieren sich die Lichtanteile, die Mischung wird heller. Rotes und grünes Licht ergeben Gelb, rotes, grünes und blaues Licht zusammen Weiß. Malfarben werden dunkler, weil sie mehr Licht absorbieren.',
    topic: 'Farben und Spektrum',
    grade: 8,
  },
  'filter-faerbt': {
    label: 'Ein Farbfilter färbt weißes Licht ein, statt Farben herauszunehmen',
    explanation: 'Ein Filter erzeugt kein farbiges Licht. Er lässt Licht seiner Farbe durch und absorbiert die übrigen Anteile. Ist die Farbe im Licht nicht enthalten, kommt kaum etwas durch.',
    topic: 'Farben und Spektrum',
    grade: 8,
  },
  'koerper-eigenleuchten': {
    label: 'Ein farbiger Gegenstand sendet selbst Licht in seiner Farbe aus',
    explanation: 'Ein nicht leuchtender Gegenstand wirft nur Licht zurück, das auf ihn fällt. Seine Farbe entsteht dadurch, welche Lichtfarben er zurückwirft und welche er absorbiert.',
    topic: 'Farben und Spektrum',
    grade: 8,
  },
  'koerperfarbe-fest': {
    label: 'Ein Gegenstand hat in jedem Licht dieselbe Farbe',
    explanation: 'Die Farbe, die wir sehen, hängt vom Licht ab. Ein roter Gegenstand wirft nur rotes Licht zurück. Fehlt Rot im Licht, erscheint er dunkel.',
    topic: 'Farben und Spektrum',
    grade: 8,
  },
  'gleiche-pole-ziehen-an': {
    label: 'Gleichnamige Magnetpole ziehen sich an',
    explanation: 'Gleichnamige Pole (Nord und Nord oder Süd und Süd) stoßen sich ab. Nur ungleichnamige Pole ziehen sich an.',
    topic: 'Magnetismus',
    grade: 8,
  },
  'monopol': {
    label: 'Beim Teilen eines Magneten entsteht ein einzelner Nord- und ein einzelner Südpol',
    explanation: 'Einzelne Pole gibt es nicht. Jedes Bruchstück eines Magneten ist wieder ein vollständiger Magnet mit Nord- und Südpol.',
    topic: 'Magnetismus',
    grade: 8,
  },
  'nordpol-staerker': {
    label: 'Der Nordpol eines Magneten ist stärker als der Südpol',
    explanation: 'Nordpol und Südpol eines Magneten sind gleich stark. Die Namen beschreiben nur die Art des Pols und die Richtung, in die eine Magnetnadel zeigt.',
    topic: 'Magnetismus',
    grade: 8,
  },
  'eisen-ist-magnet': {
    label: 'Jedes Stück Eisen ist von sich aus ein Magnet',
    explanation: 'Eisen ist ferromagnetisch, aber nur dann ein Magnet, wenn seine Elementarmagnete ausgerichtet sind. Ein neuer Nagel ist normalerweise unmagnetisch.',
    topic: 'Magnetismus',
    grade: 8,
  },
  'magnetkraft-nur-kontakt': {
    label: 'Ein Magnet wirkt nur, wenn er den Körper berührt',
    explanation: 'Die Magnetkraft wirkt über einen Abstand und auch durch Stoffe wie Papier, Holz oder Kunststoff hindurch, weil der Magnet ein Magnetfeld im Raum um sich hat.',
    topic: 'Magnetismus',
    grade: 8,
  },
  'feld-nur-am-pol': {
    label: 'Ein Magnetfeld gibt es nur direkt an den Polen',
    explanation: 'Das Magnetfeld erfüllt den ganzen Raum um einen Magneten. Es ist an den Polen am stärksten und nimmt mit dem Abstand ab, ohne an einer Stelle plötzlich zu enden.',
    topic: 'Magnetismus',
    grade: 8,
  },
  'feldlinien-real': {
    label: 'Feldlinien sind wirkliche Fäden oder Bahnen, die ein Magnet aussendet',
    explanation: 'Feldlinien sind ein Modell, mit dem man die Richtung und Stärke des Magnetfeldes zeichnet. Es gibt sie nicht als Gegenstände. Eisenfeilspäne richten sich nach dem Feld aus und machen das Bild sichtbar.',
    topic: 'Magnetismus',
    grade: 8,
  },
  'kompass-nordpol-nordpol': {
    label: 'Das Nordende der Kompassnadel zeigt zum magnetischen Nordpol der Erde',
    explanation: 'Im geografischen Norden liegt magnetisch ein Südpol der Erde. Das Nordende der Nadel wird als Nordpol von diesem Südpol angezogen, denn ungleichnamige Pole ziehen sich an.',
    topic: 'Magnetismus',
    grade: 8,
  },
  'erdfeld-immer-staerker': {
    label: 'Das Erdmagnetfeld ist an jedem Ort stärker als das eines Magneten in der Nähe',
    explanation: 'Das Erdfeld ist schwach. Nahe an einem Magneten ist dessen Feld viel stärker und lenkt eine Kompassnadel ab.',
    topic: 'Magnetismus',
    grade: 8,
  },
  'elementarmagnete-neu': {
    label: 'Elementarmagnete entstehen erst beim Magnetisieren',
    explanation: 'Die Elementarmagnete sind im ferromagnetischen Stoff schon vorhanden. Beim Magnetisieren werden sie nur ausgerichtet.',
    topic: 'Magnetismus',
    grade: 8,
  },
  'magnet-gibt-magnetismus-ab': {
    label: 'Beim Magnetisieren gibt der Magnet einen Teil seiner Magnetkraft ab und wird schwächer',
    explanation: 'Beim Magnetisieren werden die schon vorhandenen Elementarmagnete des Körpers ausgerichtet. Der Magnet gibt dabei keine Pole ab und verliert nichts Wesentliches.',
    topic: 'Magnetismus',
    grade: 8,
  },
  'dauermagnet-ewig': {
    label: 'Ein Dauermagnet behält seine Wirkung für immer, was auch geschieht',
    explanation: 'Starkes Erhitzen oder heftige Schläge bringen die Elementarmagnete in Unordnung. Dann verliert auch ein Dauermagnet seine Wirkung.',
    topic: 'Magnetismus',
    grade: 8,
  },
  'bremsweg-proportional': {
    label: 'Verdoppelt sich die Geschwindigkeit, verdoppelt sich auch der Bremsweg',
    explanation: 'Der Bremsweg wächst stärker als die Geschwindigkeit: Bei doppelter Geschwindigkeit ist er mehr als doppelt so lang.',
    topic: 'Bewegung und Kräfte',
    grade: 8,
  },
  'gurt-nur-bei-hohem-tempo': {
    label: 'Bei langsamer Fahrt braucht man keinen Gurt',
    explanation: 'Auch bei geringer Geschwindigkeit behält der Körper beim Aufprall seine Bewegung bei und trifft hart auf Teile des Autos. Der Gurt bremst ihn mit dem Auto ab.',
    topic: 'Bewegung und Kräfte',
    grade: 8,
  },
  'reaktionsweg-haengt-von-strasse-ab': {
    label: 'Auf nasser Straße wird der Reaktionsweg länger',
    explanation: 'Der Reaktionsweg hängt nur von Geschwindigkeit und Reaktionszeit ab. Nässe verlängert den Bremsweg, weil die Reifen weniger Halt haben.',
    topic: 'Bewegung und Kräfte',
    grade: 8,
  },
  'bremsen-stoppt-sofort': {
    label: 'Wer bremst, steht sofort still',
    explanation: 'Die Bremskraft verringert die Geschwindigkeit nur allmählich. Das Fahrzeug legt bis zum Stillstand noch den Bremsweg zurück.',
    topic: 'Bewegung und Kräfte',
    grade: 8,
  },
  'reaktionszeit-konstant': {
    label: 'Die Reaktionszeit ist bei jedem Menschen immer gleich',
    explanation: 'Die Reaktionszeit ist von Mensch zu Mensch und von Situation zu Situation verschieden. Müdigkeit, Ablenkung und Alkohol verlängern sie.',
    topic: 'Bewegung und Kräfte',
    grade: 8,
  },
  'maschine-arbeit': {
    label: 'Einfache Maschinen sparen Arbeit',
    explanation: 'Eine einfache Maschine verteilt die Arbeit nur um: kleinere Kraft auf längerem Weg. Ohne Reibung bleibt die Arbeit gleich, sie wird nie kleiner.',
    topic: 'Einfache Maschinen',
    grade: 8,
  },
  'feste-rolle-spart-kraft': {
    label: 'Eine feste Rolle spart Kraft',
    explanation: 'Eine feste Rolle ändert nur die Richtung der Kraft. Die nötige Kraft ist so groß wie die Gewichtskraft der Last.',
    topic: 'Einfache Maschinen',
    grade: 8,
  },
  'rolle-verdoppelt-kraft': {
    label: 'Eine Rolle verdoppelt die Kraft',
    explanation: 'Eine lose Rolle verdoppelt nicht die Kraft, sondern halbiert (ideal) die nötige Zugkraft; dafür wird der Seilweg doppelt so lang.',
    topic: 'Einfache Maschinen',
    grade: 8,
  },
  'hebelarm-ganze-laenge': {
    label: 'Der Hebelarm ist die ganze Länge der Stange',
    explanation: 'Hebelarme werden von der Drehachse bis zum Angriffspunkt der jeweiligen Kraft gemessen, nicht über die ganze Stange.',
    topic: 'Einfache Maschinen',
    grade: 8,
  },
  'hebel-nur-gewicht': {
    label: 'Das Gleichgewicht am Hebel hängt nur vom Gewicht ab',
    explanation: 'Beim Hebel zählt nicht nur die Kraft, sondern auch ihr Abstand zur Drehachse: Eine kleinere Kraft kann mit einem längeren Hebelarm eine größere Kraft ausgleichen.',
    topic: 'Einfache Maschinen',
    grade: 8,
  },
  'lastarm-lang-spart-kraft': {
    label: 'Ein langer Lastarm spart Kraft',
    explanation: 'Kraft spart man mit einem langen Kraftarm und kurzem Lastarm; ein langer Lastarm verlangt mehr Kraft.',
    topic: 'Einfache Maschinen',
    grade: 8,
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
