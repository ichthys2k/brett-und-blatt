/*
 * Beispiele der Demoseite „Lernwerkzeuge“ (`#/werkzeuge`): je Antwort-Werkzeug fertige Aufrufe zum Ausprobieren, Beispielbilder, Vorlagen
 * für Aufgaben mit neuen Zahlen. Reine Daten; `apps/web/test/lernwerkzeugeDemo.test.ts` prüft, dass jeder Aufruf und jedes Bild gültig ist.
 */

export interface ToolPreset {
  id: string;
  label: string;
  /** Aufruf, wie ihn eine Aufgabenvorlage im Feld „Werkzeug“ schreibt. */
  spec: string;
}

export interface ToolGroup {
  id: string;
  icon: string;
  title: string;
  /** Was das Werkzeug dem Kind abnimmt, in einem Satz. */
  about: string;
  presets: ToolPreset[];
}

export const TOOL_GROUPS: readonly ToolGroup[] = [
  {
    id: 'schriftlich',
    icon: '✏️',
    title: 'Schriftlich rechnen',
    about: 'Untereinander rechnen mit Stellenwerten, Überträgen und Entbündeln; das Verfahren der Subtraktion wählt die Klasse oder das Kind.',
    presets: [
      { id: 'plus', label: 'Addieren', spec: 'schriftlich(plus; 345; 278)' },
      { id: 'minus', label: 'Subtrahieren', spec: 'schriftlich(minus; 532; 278)' },
      { id: 'mal', label: 'Multiplizieren', spec: 'schriftlich(mal; 23; 14)' },
      { id: 'geteilt', label: 'Dividieren mit Rest', spec: 'schriftlich(geteilt; 756; 6)' },
      { id: 'dezimal', label: 'Dezimalzahlen addieren', spec: 'schriftlich(plus; 3,75; 12,4)' },
      { id: 'dezimal-geteilt', label: 'Division bis zum Ende', spec: 'schriftlich(geteilt-dezimal; 7; 4)' },
    ],
  },
  {
    id: 'zahlenraum',
    icon: '🔢',
    title: 'Stellenwerte und Zahlenstrahl',
    about: 'Zahlen mit Plättchen legen und bündeln, Zahlen auf dem Zahlenstrahl einordnen und runden.',
    presets: [
      { id: 'legen', label: 'Zahl legen', spec: 'stellenwert(legen; 347)' },
      { id: 'buendeln', label: 'Plättchen bündeln', spec: 'stellenwert(buendeln; 0; 1; 12; 5)' },
      { id: 'einordnen', label: 'Auf dem Zahlenstrahl einordnen', spec: 'zahlenstrahl(einordnen; 0; 100; 10; 70)' },
      { id: 'runden', label: 'Runden', spec: 'zahlenstrahl(runden; 0; 100; 10; 67)' },
    ],
  },
  {
    id: 'malkreuz',
    icon: '✖️',
    title: 'Malkreuz',
    about: 'Halbschriftliche Multiplikation: erst die Teilprodukte, dann die Summe.',
    presets: [
      { id: 'zwei', label: '23 · 14', spec: 'malkreuz(23; 14)' },
      { id: 'drei', label: '125 · 12', spec: 'malkreuz(125; 12)' },
    ],
  },
  {
    id: 'waage',
    icon: '⚖️',
    title: 'Waage (Gleichungen lösen)',
    about: 'Gleichungen durch gleiche Umformungen auf beiden Seiten lösen, Schritt für Schritt.',
    presets: [
      { id: 'einfach', label: '2x + 3 = x + 5', spec: 'waage(2; 3; 1; 5)' },
      { id: 'klammer', label: 'Mit Klammer: 2(x + 3) = 14', spec: 'waage(klammer; 2; 3; 14)' },
      { id: 'negativ', label: 'Mit negativen Zahlen', spec: 'waage(3; -4; 1; 8)' },
    ],
  },
  {
    id: 'kacheln',
    icon: '🟦',
    title: 'Algebra-Kacheln',
    about: 'Terme mit Kacheln legen: zusammenfassen, ausmultiplizieren als Rechteck, Gleichungen und quadratische Terme.',
    presets: [
      { id: 'zusammenfassen', label: 'Zusammenfassen', spec: 'kacheln(zusammenfassen; 2; 3; -1; 1; 1)' },
      { id: 'ausmultiplizieren', label: 'Ausmultiplizieren (x + 2)(x + 3)', spec: 'kacheln(ausmultiplizieren; 2; 3; 1)' },
      { id: 'vorzahlen', label: 'Mit Vorzahlen', spec: 'kacheln(ausmultiplizieren; 2; -1; 3; -2; 1)' },
      { id: 'gleichung', label: 'Gleichung', spec: 'kacheln(gleichung; 3; 1; 1; 5)' },
      { id: 'quadratisch', label: 'Mit x²', spec: 'kacheln(quadratisch; 1; 2; 3; 2; -1; 1; 2)' },
    ],
  },
  {
    id: 'umformen',
    icon: '🔁',
    title: 'Termumformen',
    about: 'Zeile für Zeile umformen: Der Rechner prüft jeden Schritt und nennt, was als Nächstes fehlt.',
    presets: [
      { id: 'zusammenfassen', label: 'Zusammenfassen', spec: 'umformen(zusammenfassen; 2; 3; -1; 1; 1)' },
      { id: 'gleichung', label: 'Gleichung lösen', spec: 'umformen(gleichung; 3; 1; 0; 7)' },
    ],
  },
  {
    id: 'graphen',
    icon: '📈',
    title: 'Graphen zeichnen',
    about: 'Punkte im Koordinatengitter setzen: Gerade, Parabel, Betrags- und Wurzelfunktion. Mit Finger, Pfeiltasten oder Steuerkreuz.',
    presets: [
      { id: 'gerade', label: 'Gerade y = 2x − 1', spec: 'gerade(2; -1)' },
      { id: 'gerade-bruch', label: 'Gerade mit Bruch y = ½x + 1', spec: 'gerade(1/2; 1)' },
      { id: 'parabel', label: 'Parabel y = (x − 2)² − 1', spec: 'parabel(1; 2; -1)' },
      { id: 'betrag', label: 'Betragsfunktion y = −|x − 1| + 2', spec: 'betrag(-1; 1; 2)' },
      { id: 'wurzel', label: 'Wurzelfunktion y = 2√(x + 1)', spec: 'wurzel(2; -1; 0)' },
    ],
  },
  {
    id: 'kasse',
    icon: '🛒',
    title: 'Kasse (Wechselgeld)',
    about: 'Wechselgeld mit Münzen und Scheinen herausgeben; der Betrag wird mit Komma abgegeben.',
    presets: [
      { id: 'klein', label: '3,45 € mit 5 € bezahlt', spec: 'kasse(345; 500)' },
      { id: 'gross', label: '17,80 € mit 20 € bezahlt', spec: 'kasse(1780; 2000)' },
    ],
  },
  {
    id: 'zone',
    icon: '🎯',
    title: 'Bild-Hotspot',
    about: 'Auf einer Zeichnung die gesuchte Zone antippen (Pflanzenzelle, Tierzelle …); die Antwort ist die Nummer der Zone.',
    presets: [
      { id: 'pflanzenzelle', label: 'Pflanzenzelle', spec: 'zone(pflanzenzelle)' },
      { id: 'tierzelle', label: 'Tierzelle', spec: 'zone(tierzelle)' },
      { id: 'periodensystem', label: 'Periodensystem', spec: 'zone(psekurz)' },
    ],
  },
  {
    id: 'taste',
    icon: '♪',
    title: 'Taste antippen',
    about: 'Eine Oktave Klaviertasten: Taste wählen, hören, abgeben. Mit Finger, Pfeiltasten oder Steuerkreuz.',
    presets: [
      { id: 'e', label: 'e', spec: 'taste(e1)' },
      { id: 'fis', label: 'fis', spec: 'taste(fis1)' },
      { id: 'b', label: 'b', spec: 'taste(b1)' },
    ],
  },
  {
    id: 'satz',
    icon: 'Aa',
    title: 'Im Satz markieren',
    about: 'Wörter und Satzteile antippen, Kommas setzen, Bausteine ordnen. Mit Finger, Pfeiltasten oder Steuerkreuz.',
    presets: [
      { id: 'wort', label: 'Ein Wort: das Verb', spec: 'satz(wort; -; Der|alte|Hund|bellt|laut.)' },
      { id: 'woerter', label: 'Alle Adjektive', spec: 'satz(woerter; -; Der|alte|Hund|bellt|laut.)' },
      { id: 'spanne', label: 'Das Subjekt', spec: 'satz(spanne; -; Am|Abend|bellt|der|alte|Hund.)' },
      { id: 'komma', label: 'Kommas setzen', spec: 'satz(komma; -; Ich|hoffe|dass|du|kommst|wenn|es|regnet.)' },
      { id: 'ordnen', label: 'Satz bauen', spec: 'satz(ordnen; .; mit dem Rad|sind|Gestern|gefahren|wir)' },
    ],
  },
  {
    id: 'gleichung',
    icon: 'H₂O',
    title: 'Reaktionsgleichung ausgleichen',
    about: 'Vor jedem Stoff die Koeffizienten einstellen, auf Wunsch die Atome beider Seiten zählen.',
    presets: [
      { id: 'wasser', label: 'Wasserstoff und Sauerstoff', spec: 'gleichung(1)' },
      { id: 'magnesium', label: 'Magnesium und Sauerstoff', spec: 'gleichung(2)' },
    ],
  },
];

/** Bilder zum Ansehen: Bezeichnung und Aufruf (wie im Feld „Bild“ der Vorlage). */
export const FIGURE_EXAMPLES: readonly { label: string; call: string }[] = [
  // Musik (#2006): mit Abspielknopf
  { label: 'Noten', call: 'noten(violin; c1; fis1; b1; e2)' },
  { label: 'Rhythmus', call: 'takt(4; 4; viertel; achtel; achtel; halbe)' },
  { label: 'Tonleiter', call: 'tonleiter(d1; dur; violin; 1)' },
  { label: 'Akkord', call: 'akkord(c1; dur; 1)' },
  { label: 'Kadenz', call: 'kadenz(c1; dur; funktionen)' },
  { label: 'Klaviatur', call: 'klaviatur(c1; e1; g1)' },
  { label: 'Quintenzirkel', call: 'quintenzirkel(2; durname)' },
  { label: 'Hörbeispiel', call: 'hoeren(akkord(a1; moll))' },
  { label: 'Zehnerfeld', call: 'zehnerfeld(7)' },
  { label: 'Hunderterfeld', call: 'hunderterfeld(37)' },
  { label: 'Würfel', call: 'wuerfel(3; 5)' },
  { label: 'Uhr', call: 'uhr(3; 45)' },
  { label: 'Geld', call: 'geld(12.35)' },
  { label: 'Zahlenstrahl', call: 'zahlenstrahl(0; 100; 10; 70)' },
  { label: 'Säulendiagramm', call: 'saeulen(4; 7; 3; 9)' },
  { label: 'Strichliste', call: 'strichliste(13)' },
  { label: 'Winkel', call: 'winkel(60)' },
  { label: 'Rechteck', call: 'rechteck(6; 4)' },
  { label: 'Bruchkreis', call: 'bruchkreis(3; 8)' },
  { label: 'Bruchstreifen', call: 'bruchstreifen(2; 5)' },
  { label: 'Stellenwerttafel', call: 'stellenwerttafel(4072)' },
  { label: 'Würfelbau', call: 'wuerfelbau(2; 1; 2; 3; 1)' },
  { label: 'Quaderbau', call: 'quaderbau(3; 2; 2)' },
  { label: 'Koordinatensystem', call: 'koordinaten(-5; 5; -5; 5; 1; 2; -3; 4)' },
  { label: 'Dreieck', call: 'dreieck(5; 6; 7)' },
  { label: 'Kreis', call: 'kreis(3; 0)' },
  { label: 'Geradenkreuzung', call: 'geradenkreuzung(50; 1)' },
  { label: 'Würfelnetz', call: 'wuerfelnetz(3)' },
  { label: 'Quader', call: 'quader(4; 3; 2)' },
  { label: 'Kreisdiagramm', call: 'kreisdiagramm(30; 20; 50)' },
  { label: 'Liniendiagramm', call: 'liniendiagramm(2; 4; 3; 6; 5)' },
  { label: 'Baumdiagramm', call: 'baum(3; 2; 2; 1)' },
  { label: 'Zylinder', call: 'zylinder(2; 5)' },
  { label: 'Kugel', call: 'kugel(3)' },
  { label: 'Histogramm', call: 'histogramm(0; 10; 3; 7; 5; 2)' },
  { label: 'Boxplot', call: 'boxplot(2; 4; 6; 8; 11)' },
  { label: 'Binomialverteilung', call: 'binomial(10; 0.5; 0; 10)' },
];

/** Aufgaben mit neuen Zahlen: Vorlage wie in den Mathe-Paketen (Felder der Aufgabenvorlage). */
export interface DemoTemplate {
  id: string;
  label: string;
  prompt: string;
  variables: string;
  solution: string;
  format?: string;
  conditions?: string;
  errors?: string;
  figure?: string;
  tool?: string;
  /** Antwortform und Hinweis (Hinweisstufen 1 und 2 beim Tippen). */
  form?: string;
  hint?: string;
}

export const DEMO_TEMPLATES: readonly DemoTemplate[] = [
  {
    id: 'note-lesen',
    label: 'Noten lesen (Musik)',
    prompt: 'Wie heißt diese Note?',
    variables: 's: 0..11\nv: -1|0|0|1\nt = versetzt(s; v)',
    solution: 't',
    format: 'musik:ton',
    errors: 'schluessel-verwechselt = andererschluessel(t; 1)\nterz-daneben = t + 2\nvorzeichen-uebersehen = stammton(t)',
    figure: 'noten(violin; t)',
    form: 'als deutscher Tonname, z. B. fis oder es',
    hint: 'Der Violinschlüssel umkreist die Linie von g.',
  },
  {
    id: 'bruch',
    label: 'Brüche addieren (Eingabe als Bruch)',
    prompt: '\\(\\frac{{a}}{{n}} + \\frac{{b}}{{n}}\\) = ?',
    variables: 'a: 1..5\nn: 6..12\nb: 1..5',
    solution: '(a + b) / n',
    format: 'bruch!',
    conditions: 'a + b < n',
    errors: 'nenner-addiert = (a + b) / (n + n)',
    form: 'als gekürzter Bruch',
    hint: 'Gleichnamige Brüche: Die Zähler werden addiert, der Nenner bleibt. Dann kürzen.',
  },
  {
    id: 'prozent',
    label: 'Prozent (Eingabe als Dezimalzahl)',
    prompt: 'Wie viel sind {p} % von {g} €?',
    variables: 'p: 10|20|25|50\ng: 40..200 step 20',
    solution: 'p * g / 100',
    format: 'geld',
    errors: 'grundwert-vertauscht = g / p',
    form: 'in Euro mit Komma',
    hint: 'Ein Prozent ist der hundertste Teil: erst durch 100, dann mal p.',
  },
  {
    id: 'uhr',
    label: 'Uhr ablesen (mit Bild)',
    prompt: 'Wie viele Minuten sind es von der Uhrzeit bis zur nächsten vollen Stunde?',
    variables: 'h: 1..11\nm: 5..55 step 5',
    solution: '60 - m',
    figure: 'uhr(h; m)',
    errors: 'zeit-dezimal = m',
    hint: 'Eine Stunde hat 60 Minuten. Wie viele fehlen noch?',
  },
  {
    id: 'schriftlich',
    label: 'Schriftlich subtrahieren (mit Werkzeug)',
    prompt: '{a} − {b} =',
    variables: 'a: 300..900\nb: 120..290',
    solution: 'a - b',
    tool: 'schriftlich(minus; a; b)',
  },
  {
    id: 'gerade',
    label: 'Gerade zeichnen (mit Werkzeug)',
    prompt: 'Zeichne die Gerade y = {m}x + {b}. Welche Steigung hat sie?',
    variables: 'm: 1..3\nb: 1..3',
    solution: 'm',
    tool: 'gerade(m; b)',
    errors: 'koordinaten-vertauscht = b',
    hint: 'Die Zahl vor dem x ist die Steigung: so viel geht es nach oben, wenn du einen Schritt nach rechts gehst.',
  },
];
