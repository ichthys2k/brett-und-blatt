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
