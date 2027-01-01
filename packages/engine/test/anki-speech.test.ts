import { describe, expect, it } from 'vitest';
import { decimalToWords, fractionToWords, mathToSpeech, numberToWords, ordinalToWords, speechBlocks, texToPlain } from '../src';

describe('Sprechtext für den Vorleser (#1432)', () => {
  it('Zahlwörter', () => {
    expect(numberToWords(0)).toBe('null');
    expect(numberToWords(1)).toBe('eins');
    expect(numberToWords(1, 'ein')).toBe('ein');
    expect(numberToWords(21)).toBe('einundzwanzig');
    expect(numberToWords(48)).toBe('achtundvierzig');
    expect(numberToWords(101)).toBe('hunderteins');
    expect(numberToWords(120)).toBe('hundertzwanzig');
    expect(numberToWords(1000)).toBe('tausend');
    expect(numberToWords(1001)).toBe('tausend und eins');
    expect(numberToWords(1100)).toBe('tausendeinhundert');
    expect(numberToWords(1102)).toBe('tausendeinhundertzwei');
    expect(numberToWords(1132)).toBe('tausendeinhundertzweiunddreißig');
    expect(numberToWords(1230)).toBe('tausendzweihundertdreißig');
    expect(numberToWords(21000)).toBe('einundzwanzigtausend');
    expect(numberToWords(85100)).toBe('fünfundachtzigtausendeinhundert');
    expect(numberToWords(1000132)).toBe('eine Million einhundertzweiunddreißig');
    expect(numberToWords(340085)).toBe('dreihundertvierzigtausend und fünfundachtzig');
    expect(numberToWords(1000000)).toBe('eine Million');
    expect(numberToWords(2500000)).toBe('zwei Millionen fünfhunderttausend');
    expect(numberToWords(-7)).toBe('minus sieben');
  });

  it('Brüche, Dezimalzahlen und Ordnungszahlen', () => {
    expect(fractionToWords(1, 2)).toBe('ein Halb');
    expect(fractionToWords(3, 2)).toBe('drei Halbe');
    expect(fractionToWords(1, 3)).toBe('ein Drittel');
    expect(fractionToWords(3, 4)).toBe('drei Viertel');
    expect(fractionToWords(1, 5)).toBe('ein Fünftel');
    expect(fractionToWords(2, 7)).toBe('zwei Siebtel');
    expect(fractionToWords(7, 8)).toBe('sieben Achtel');
    expect(fractionToWords(5, 16)).toBe('fünf Sechzehntel');
    expect(fractionToWords(3, 20)).toBe('drei Zwanzigstel');
    expect(fractionToWords(1, 100)).toBe('ein Hundertstel');
    expect(fractionToWords(-2, 3)).toBe('minus zwei Drittel');
    expect(decimalToWords('3,25')).toBe('drei Komma zwei fünf');
    expect(ordinalToWords(1)).toBe('erste');
    expect(ordinalToWords(3, 'en')).toBe('dritten');
    expect(ordinalToWords(20)).toBe('zwanzigste');
  });

  it('Abkürzungen und Bruchzeichen', () => {
    expect(mathToSpeech('z. B. ein Schuhkarton')).toBe('zum Beispiel ein Schuhkarton');
    expect(mathToSpeech('z.B. drei bzw. vier usw.')).toBe('zum Beispiel drei beziehungsweise vier und so weiter');
    expect(mathToSpeech('ca. fünf Minuten, d. h. dreihundert Sekunden')).toBe('circa fünf Minuten, das heißt dreihundert Sekunden');
    expect(mathToSpeech('A ist gleich ½ mal a mal c')).toBe('A ist gleich ein Halb mal a mal c');
    expect(mathToSpeech('⅔ plus ¼')).toBe('zwei Drittel plus ein Viertel');
  });

  it('Formeln aus dem Lernstoff', () => {
    const cases: [string, string][] = [
      ['\\(\\frac{3}{4}\\) + \\(\\frac{1}{8}\\) = \\(\\frac{7}{8}\\)', 'drei Viertel plus ein Achtel ist gleich sieben Achtel'],
      ['\\(2\\frac{3}{5}\\) als Bruch.', 'zwei und drei Fünftel als Bruch.'],
      ['\\(\\frac{x+1}{2}\\)', 'x plus eins, geteilt durch zwei'],
      ['\\(0,\\overline{3}\\)', 'null Komma Periode drei'],
      ['\\(\\overline{AB}\\) ist 3 cm lang.', 'Strecke A B ist drei Zentimeter lang.'],
      ['\\(\\left(n-2\\right)\\cdot 180^\\circ\\)', 'Klammer auf, n minus zwei, Klammer zu, mal hundertachtzig Grad'],
      ['\\(7^2\\) und x² + 10^3', 'sieben hoch zwei und x hoch zwei plus zehn hoch drei'],
      ['\\(L = \\{0\\}\\)', 'L ist gleich die Menge null'],
    ];
    for (const [input, speech] of cases) expect(mathToSpeech(input), input).toBe(speech);
  });

  it('das Zeichen ÷ heißt immer „geteilt durch“', () => {
    expect(mathToSpeech('24 ÷ 2 = ?')).toBe('vierundzwanzig geteilt durch zwei ist gleich?');
    expect(mathToSpeech('÷ 3')).toBe('geteilt durch drei');
    expect(mathToSpeech('8 ÷ □')).toBe('acht geteilt durch Lücke');
  });

  it('Vektoren', () => {
    const cases: [string, string][] = [
      ['\\(\\begin{pmatrix} 1 \\\\ -2 \\\\ 3 \\end{pmatrix}\\)', 'Vektor eins, minus zwei, drei'],
      ['\\(\\begin{pmatrix} 2 \\\\ t \\\\ 4 \\end{pmatrix}\\)', 'Vektor zwei, t, vier'],
      ['\\(\\vec{AB}\\) und \\(\\vec{0}\\) und \\(\\vec{a}\\)', 'Vektor A B und Nullvektor und Vektor a'],
      ['\\(\\vec{AB} = \\begin{pmatrix} 3 \\\\ 4 \\end{pmatrix}\\)', 'Vektor A B ist gleich Vektor drei, vier'],
      ['\\(|\\vec{v}|\\) und \\(|v|\\)', 'Betrag von Vektor v und Betrag von v'],
    ];
    for (const [input, speech] of cases) expect(mathToSpeech(input), input).toBe(speech);
    expect(texToPlain('\\begin{pmatrix} 1 \\\\ -2 \\\\ 3 \\end{pmatrix}')).toBe('(1 | -2 | 3)');
    expect(texToPlain('\\vec{AB}')).toBe('AB');
    expect(mathToSpeech('\\(A(1|b|3)\\)')).not.toContain('Betrag');
  });

  it('Vektorprodukt, Skalarprodukt, Pfeil-Vektor (Kursstufe)', () => {
    const cases: [string, string][] = [
      ['\\(\\vec{a} \\times \\vec{b}\\)', 'Vektor a Kreuz Vektor b'],
      ['\\(2 \\times 3\\)', 'zwei mal drei'],
      ['\\(\\vec{a} \\circ \\vec{b}\\)', 'Vektor a mal Vektor b'],
      ['\\(\\overrightarrow{AB}\\)', 'Vektor A B'],
    ];
    for (const [input, speech] of cases) expect(mathToSpeech(input), input).toBe(speech);
  });

  it('Integral, Grenzwert, Zahlbereiche und Mengen', () => {
    const cases: [string, string][] = [
      ['\\(\\int_a^b f(x)\\,dx\\)', 'Integral von a bis b f(x) d x'],
      ['\\(\\int_{0}^{2} x\\,dx\\)', 'Integral von null bis zwei x d x'],
      ['\\(\\int f(x)\\,dx\\)', 'Integral f(x) d x'],
      ['\\(\\lim_{x\\to\\infty} f(x)\\)', 'Limes für x gegen unendlich f(x)'],
      ['\\(x \\to -\\infty\\) und \\(\\pm 2\\)', 'x gegen minus unendlich und plus minus zwei'],
      ['x → ∞', 'x gegen unendlich'],
      ['\\(\\mathbb{R}\\setminus\\{0\\}\\)', 'die reellen Zahlen ohne die Menge null'],
      ['\\(\\{x \\mid x>2\\}\\)', 'die Menge x mit x größer als zwei'],
      ['\\(A \\cap B\\)', 'A geschnitten mit B'],
      ['\\(P(A \\mid B)\\)', 'P(A unter der Bedingung B)'],
    ];
    for (const [input, speech] of cases) expect(mathToSpeech(input), input).toBe(speech);
  });

  it('Griechische Buchstaben und Winkelfunktionen', () => {
    expect(mathToSpeech('\\(\\cos \\varphi\\) und \\(\\sin\\alpha\\)')).toBe('Kosinus phi und Sinus alpha');
    expect(mathToSpeech('\\(\\mu\\) und \\(\\sigma\\) und μ und σ')).toBe('mü und sigma und mü und sigma');
  });

  it('Ableitungsstrich, Indizes, Betrag und „t“ nach Zahlen', () => {
    const cases: [string, string][] = [
      ["\\(f'(x)\\)", 'f Strich von x'],
      ["\\(f''(x)\\)", 'f zwei Strich von x'],
      ["\\(u'v\\)", 'u Strich v'],
      ['\\(P_A(B)\\)', 'P A von B'],
      ['\\(P_{\\text{krank}}(T)\\)', 'P krank von T'],
      ['\\(e^{-0{,}5t}\\)', 'e hoch minus null Komma fünf t'],
      ['\\(2t\\)', 'zwei t'],
      ['\\(|x-2|\\)', 'Betrag von x minus zwei'],
      ['\\(|2x+1| + 3\\)', 'Betrag von zwei x plus eins, plus drei'],
    ];
    for (const [input, speech] of cases) expect(mathToSpeech(input), input).toBe(speech);
    expect(mathToSpeech("\\((e^x)' = e^{kx}\\)")).toBe('(e hoch x) Strich ist gleich e hoch kx');
    expect(mathToSpeech('x³/3 und \\(e^{\\ln(a)}\\)')).toBe('x hoch drei geteilt durch drei und e hoch ln(a)');
    expect(mathToSpeech('2 t und 5 m')).toBe('zwei Tonnen und fünf Meter');
    expect(mathToSpeech('\\(A(1|2x|3)\\)')).not.toContain('Betrag');
  });

  it('Rechenzeichen, Lücken und Klammern', () => {
    expect(mathToSpeech('6 · _ = 48')).toBe('sechs mal Lücke ist gleich achtundvierzig');
    expect(mathToSpeech('68 : 7 = _ Rest 5. Welche Zahl gehört in die Lücke?')).toBe('achtundsechzig geteilt durch sieben ist gleich Lücke Rest fünf. Welche Zahl gehört in die Lücke?');
    expect(mathToSpeech('Rechne: 12 : 0,1 = 120')).toBe('Rechne: zwölf geteilt durch null Komma eins ist gleich hundertzwanzig');
    expect(mathToSpeech('(a + b) · c')).toBe('Klammer auf, a plus b, Klammer zu, mal c');
    expect(mathToSpeech('Berechne (12 − 4) : 2.')).toBe('Berechne, Klammer auf, zwölf minus vier, Klammer zu, geteilt durch zwei.');
    expect(mathToSpeech('3 · (2 + 5)')).toBe('drei mal, Klammer auf, zwei plus fünf, Klammer zu');
    expect(mathToSpeech('−5 und 3 − 5 und 7 - 2 und d - x')).toBe('minus fünf und drei minus fünf und sieben minus zwei und d minus x');
    expect(mathToSpeech('9 → 8 (eins) → 7 (zwei)')).toBe('neun, dann acht (eins), dann sieben (zwei)');
    expect(mathToSpeech('kgV(n; m) <= 24')).toBe('kgV(n; m) ist kleiner oder gleich vierundzwanzig');
    expect(mathToSpeech('Man schreibt dafür das Zeichen <.')).toBe('Man schreibt dafür das Zeichen kleiner als.');
    expect(mathToSpeech('c · h / 2')).toBe('c mal h geteilt durch zwei');
  });

  it('Große Zahlen, Geld, Uhrzeiten, Einheiten', () => {
    expect(mathToSpeech('Was ergibt 300 000 + 40 000 + 80 + 5?')).toBe('Was ergibt dreihunderttausend plus vierzigtausend plus achtzig plus fünf?');
    expect(mathToSpeech('also 1 102,50 €')).toBe('also tausendeinhundertzwei Euro fünfzig');
    expect(mathToSpeech('Wie viel Cent sind 3,05 €? 305 ct')).toBe('Wie viel Cent sind drei Euro fünf? dreihundertfünf Cent');
    expect(mathToSpeech('0,25 € und 1,00 € und 2 € 50 ct')).toBe('fünfundzwanzig Cent und ein Euro und zwei Euro fünfzig Cent');
    expect(mathToSpeech('Ist ein 10-€-Schein mehr wert als zehn 1-€-Münzen?')).toBe('Ist ein Zehn-Euro-Schein mehr wert als zehn Eins-Euro-Münzen?');
    expect(mathToSpeech('Halb vier ist 15:30 Uhr, um 7:05 Uhr und um 1 Uhr.')).toBe('Halb vier ist fünfzehn Uhr dreißig, um sieben Uhr fünf und um ein Uhr.');
    expect(mathToSpeech('5 cm² und 1 m und 1 h und 2 h und 2,5 kg und 25 %')).toBe('fünf Quadratzentimeter und ein Meter und eine Stunde und zwei Stunden und zwei Komma fünf Kilogramm und fünfundzwanzig Prozent');
    expect(mathToSpeech('Es ist −15 °C. Wie viel Draht braucht man (in cm)?')).toBe('Es ist minus fünfzehn Grad Celsius. Wie viel Draht braucht man (in Zentimeter)?');
    expect(mathToSpeech('Wie viele ml sind \\(\\frac{1}{2}\\) l? \\(\\frac{3}{4}\\) kg und \\(\\frac{1}{2}\\) h')).toBe('Wie viele Milliliter sind ein halber Liter? drei Viertel Kilogramm und eine halbe Stunde');
    expect(mathToSpeech('5 ½ kg und 6 ½ kg')).toBe('fünfeinhalb Kilogramm und sechseinhalb Kilogramm');
    expect(mathToSpeech('\\(\\frac{1}{2}\\) kg sind 500 g')).toBe('ein halbes Kilogramm sind fünfhundert Gramm');
    expect(mathToSpeech('Wie viele \\(\\text{cm}^3\\) sind 1 m³?')).toBe('Wie viele Kubikzentimeter sind ein Kubikmeter?');
    expect(mathToSpeech('im Verhältnis 1 : 4, Maßstab 1 : 100')).toBe('im Verhältnis eins zu vier, Maßstab eins zu hundert');
    expect(mathToSpeech('\\(\\frac{1}{4}\\) h und \\(\\frac{3}{4}\\) h')).toBe('ein Viertel Stunde und drei Viertel Stunden');
    expect(mathToSpeech('Sirup und Wasser werden im Verhältnis 1 : 4 gemischt.')).toBe('Sirup und Wasser werden im Verhältnis eins zu vier gemischt.');
  });

  it('Ordnungszahlen, Planquadrate, Koordinaten, Mengen, Lückentext', () => {
    expect(mathToSpeech('C4 ist die 3. Spalte von links. Im 2. Jahr')).toBe('C vier ist die dritte Spalte von links. Im zweiten Jahr');
    expect(mathToSpeech('A(1|3) und (0|0)')).toBe('A mit x eins und y drei und Punkt mit x null und y null');
    expect(mathToSpeech('In welchem Quadranten liegt der Punkt (−3|2)? II')).toBe('In welchem Quadranten liegt der Punkt mit x minus drei und y zwei? zwei');
    expect(mathToSpeech('T(12) = {1, 2, 3, 4, 6, 12}')).toBe('T von zwölf ist gleich die Menge eins, zwei, drei, vier, sechs, zwölf');
    expect(mathToSpeech('Die Zahl {{c1::0}} bedeutet {{c2::nichts::Hinweis}}.')).toBe('Die Zahl null bedeutet nichts.');
  });
});

/** Alle Texte der Mathe-Pakete: Im Sprechtext bleiben keine Ziffern, Formelbefehle oder Rechenzeichen stehen. */
const TEXTS = import.meta.glob<string>('../../../content/mathe/**/*.txt', { eager: true, import: 'default' });
describe('Sprechtext für alle Mathe-Pakete (#1432)', async () => {
  const { fieldText } = await import('../src');
  it('enthält keine Ziffern und Zeichen mehr', () => {
    const left: string[] = [];
    let count = 0;
    for (const [path, source] of Object.entries(TEXTS)) {
      const lines = source.split('\n');
      const columns = (lines.find((l) => l.startsWith('#columns:')) ?? '').slice(9).split('\t');
      // Nur, was Kinder hören: bei Vorlagen die ausgerechneten Beispiele, nicht Variablen, Bedingungen und Fehlerregeln
      const spoken = new Set(path.includes('vorlagen') ? ['Beispiel', 'Beispiel-Lösung', 'Erklärung'] : columns.filter((c) => !['guid', 'Stapel', 'Tags', 'Bild', 'Quelle', 'Tabuwörter', 'Stufe', 'Schwierigkeit', 'Kategorie', 'Beispiel-Bild', 'Werkzeug'].includes(c)));
      for (const line of lines) {
        if (!line.startsWith('bub:')) continue;
        line.split('\t').forEach((field, i) => {
          if (!spoken.has(columns[i] ?? '') || !field) return;
          for (const piece of fieldText(field).split('\n')) {
            count++;
            // Namen von Vorlagen-Variablen wie „m1“ ersetzt die Engine vor dem Vorlesen
            const speech = mathToSpeech(piece).replace(/\b\p{Ll}+\d\b/gu, '');
            if (/[\d\\{}^_=+·×<>≤≥%€°²³₀-₉−∣√]|\s:\s/.test(speech)) left.push(`${piece} → ${speech}`);
          }
        });
      }
    }
    expect(count).toBeGreaterThan(10000);
    expect(left.slice(0, 20)).toEqual([]);
  });

  it('Indexziffern und Dualzahlen (#1507)', () => {
    expect(mathToSpeech('\\(11001_2\\)')).toBe('eins eins null null eins zur Basis zwei');
    expect(mathToSpeech('\\(100000_2\\)')).toBe('eins null null null null null zur Basis zwei');
    expect(mathToSpeech('\\(x_1\\)')).toBe('x eins');
    expect(mathToSpeech('O₁ + O₂')).toBe('O eins plus O zwei');
    expect(mathToSpeech('x₁ mal y₁ ist gleich x₂ mal y₂')).toBe('x eins mal y eins ist gleich x zwei mal y zwei');
  });
});

describe('Sprech-Bausteine (#1508)', () => {
  it('zerlegt große Zahlen an „tausend“', () => {
    expect(speechBlocks('dreihundertvierzigtausendfünfundachtzig')).toEqual(['dreihundertvierzig', 'tausend', 'fünfundachtzig']);
    expect(speechBlocks('tausendeinhundertzwei')).toEqual(['tausend', 'einhundertzwei']);
  });
  it('lässt Wörter ganz und entfernt Satzzeichen', () => {
    expect(speechBlocks('Tausendstel, plus zwei.')).toEqual(['Tausendstel', 'plus', 'zwei']);
    expect(speechBlocks('')).toEqual([]);
  });
});

describe('Physik-Einheiten im Sprechtext (#1857)', () => {
  it('spricht zusammengesetzte Einheiten', () => {
    expect(mathToSpeech('Das Rad fährt 12 m/s.')).toMatch(/zwölf Meter pro Sekunde/);
    expect(mathToSpeech('Es sind 36 km/h.')).toMatch(/sechsunddreißig Kilometer pro Stunde/);
    expect(mathToSpeech('Die Dichte beträgt 2,7 g/cm³.')).toMatch(/zwei Komma sieben Gramm pro Kubikzentimeter/);
    expect(mathToSpeech('c = 4,2 kJ/(kg·K)')).toMatch(/vier Komma zwei Kilojoule pro Kilogramm und Kelvin/);
    expect(mathToSpeech('Beschleunigung 9,81 m/s²')).toMatch(/neun Komma acht eins Meter pro Quadratsekunde/);
    expect(mathToSpeech('1 m/s')).toMatch(/ein Meter pro Sekunde/);
  });

  it('spricht Einheiten, die es sonst nicht gibt', () => {
    expect(mathToSpeech('Die Spannung ist 230 V.')).toMatch(/zweihundertdreißig Volt/);
    expect(mathToSpeech('Eine Energie von 5 kJ')).toMatch(/fünf Kilojoule/);
    expect(mathToSpeech('Widerstand 100 Ω')).toMatch(/hundert Ohm/);
    expect(mathToSpeech('Frequenz 50 Hz')).toMatch(/fünfzig Hertz/);
    expect(mathToSpeech('Verbrauch 3 kWh')).toMatch(/drei Kilowattstunden/);
  });

  it('lässt bisherige Einheiten und Wörter unverändert', () => {
    expect(mathToSpeech('5 m')).toMatch(/fünf Meter/);
    expect(mathToSpeech('3 Meter pro Sekunde')).not.toMatch(/Quadrat/);
    expect(mathToSpeech('Tom hat 3 Mal gewonnen')).toMatch(/drei Mal/);
  });
});
