# Noten, Rhythmus, Klang (`musik`)

Eigene Notenbilder als SVG mit Ton aus Web Audio, ohne Fremdbibliothek und ohne Klangdateien. Code: `packages/engine/src/music/`, Tests `packages/engine/test/music-theory.test.ts`, `music-figures.test.ts`, `packages/ui/test/music-tools.test.tsx`. Fachlicher Hintergrund: `lehrplan-musik.md`.

## So kommt ein Notenbild in eine Inhaltsdatei

- **Aufgabenvorlage** (Feld „Bild“): `noten(violin; t)`, Wörter, Zahlen und Variablen der Vorlage gemischt, getrennt mit `;`. Eine Variable geht vor einem gleich geschriebenen Wort, darum Variablen nicht `c`, `d`, `e`, `f`, `g`, `a`, `h`, `b`, `dur`, `moll` nennen, wenn im Bild auch das Wort gemeint ist.
- **Feste Frage, Begriff, Paar, Merkkasten** (Feld „Bild“): `<img src="figur-NAME-WERT-WERT.svg">`, jeder Wert mit `-` davor, Wörter wie im Aufruf. `noten(violin; c1; fis1)` → `figur-noten-violin-c1-fis1.svg`; `hoeren(intervall(c1; g1))` → `figur-hoeren-intervall-c1-g1.svg`; `tonart(-3)` → `figur-tonart-m3.svg`; `klaviatur()` → `figur-klaviatur.svg`. In der Anki-Textdatei mit verdoppelten Anführungszeichen: `"<img src=""figur-noten-violin-c1-fis1.svg"">"`.
- **Ton:** Jedes Notenbild mit hörbarem Inhalt bekommt von selbst den Knopf „Anhören“. Verrät der Ton die Lösung (z. B. „Dur oder Moll?“ nach Noten), `stumm(…)` darum legen. Soll es nur Ton geben, `hoeren(…)`.
- Unmögliche Werte machen das Bild ungültig; eine Vorlage würfelt dann neu. In einer festen Frage fehlt das Bild, darum dort besonders genau schreiben.

## Töne

Deutsche Namen, **klein geschrieben, mit Oktavziffer**: `c0` = kleine Oktave, `c1` = eingestrichen (c′, das mittlere C), `c2` = zweigestrichen, `cm1` = große Oktave. Ohne Ziffer: eingestrichen (`fis` = `fis1`). Vorzeichen: `cis dis eis fis gis ais his`, `ces des es fes ges as b`; doppelt `fisis`, `heses`. **`h` ist die weiße Taste, `b` die schwarze darunter.** `B`, `bb`, `f#` gibt es nicht.

Gut lesbar: Violinschlüssel `g0` bis `c3`, Bassschlüssel `cm1` bis `f1`. Zu hohe oder tiefe Töne ergeben kein Bild.

**In Vorlagen rechnet man mit Zahlen** (Lösung, Variablen, Fehler kennen keine Tonwörter):

| Ton | c1 | d1 | e1 | f1 | g1 | a1 | h1 | c2 | h0 | a0 | g0 | c0 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Zahl | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | −1 | −2 | −3 | −7 |

Ein Kreuz zählt 0,1 dazu, ein Be 0,1 ab: fis1 = `3,1`, b1 = `5,9`, es1 = `1,9`, b0 = `-1,1`. In Vorlagen Dezimalkomma oder -punkt, Wertelisten mit `|`: `t: 5,9|6|12,9`.

**Intervalle** haben dieselbe Schreibweise, gemessen von c1: Prime 0, kl. Sekunde 0,9, gr. Sekunde 1, kl. Terz 1,9, gr. Terz 2, reine Quarte 3, überm. Quarte 3,1, verm. Quinte 3,9, reine Quinte 4, kl. Sexte 4,9, gr. Sexte 5, kl. Septime 5,9, gr. Septime 6, Oktave 7.

## Notenwerte

| Wort | Zahl | Pause (Wort, Zahl) |
|---|---|---|
| `ganze` | 1 | `ganzepause`, −1 |
| `halbe` | 2 | `halbepause`, −2 |
| `viertel` | 4 | `viertelpause`, −4 |
| `achtel` | 8 | `achtelpause`, −8 |
| `sechzehntel` | 16 | `sechzehntelpause`, −16 |
| `punktiertehalbe`, `punktierteviertel`, `punktierteachtel` … | 2,5 / 4,5 / 8,5 | `punktierteviertelpause`, −4,5 … |
| `triole` oder `triolenachtel` (immer drei hintereinander) | 12 | – |
| `luecke` (Fragezeichen, füllt den Rest des Takts) | 0 | – |

## Aufrufe

Angaben in eckigen Klammern sind freiwillig; wer eine spätere setzt, muss die davor auch setzen.

| Aufruf | Bedeutung |
|---|---|
| `noten(violin; ton; …)` | 1 bis 12 Viertelnoten nacheinander; Schlüssel `violin` oder `bass` |
| `wert(name)` | ein einzelnes Noten- oder Pausenzeichen |
| `takt(zaehler; nenner; wert; …)` | Rhythmus auf einer Linie, höchstens 24 Werte, Taktstriche und Balken von selbst. Jeder Takt muss **genau aufgehen**, nur der letzte darf mit `luecke` enden. Zähler negativ: Taktangabe versteckt (`takt(-3; 4; …)`); Zähler 0: keine Takte |
| `tonleiter(grundton; art; [schluessel]; [1])` | Arten `dur`, `moll`, `harmonisch`, `melodisch` (auf und ab), `durpentatonik` (= `pentatonik`), `mollpentatonik`, `blues`, `chromatisch`, `ganzton`. `1` am Ende: Bögen an den Halbtonschritten |
| `intervall(ton1; ton2; [nacheinander oder zusammen]; [schluessel])` | zwei Töne; Schlüssel sonst passend gewählt |
| `akkord(grundton; art; [umkehrung]; [schluessel])` | Arten `dur`, `moll`, `vermindert`, `uebermaessig`, `septakkord` (= `sept`), `majorseptakkord`, `mollseptakkord`; Umkehrung 0 (Grundstellung), 1, 2, bei Septakkorden 3 |
| `kadenz(grundton; [dur oder moll]; [ohne, stufen oder funktionen])` | vier Akkorde I–IV–V–I; `stufen` schreibt I IV V I, `funktionen` T S D T (Moll: t s D t) darunter |
| `tonart(n; [schluessel])` | Vorzeichen am Zeilenanfang: 2 = zwei Kreuze, −3 = drei Bes; −7 bis 7. Ohne Ton |
| `klaviatur(ton; …)` | zwei Oktaven ab c1, genannte Tasten orange; ohne Töne unmarkiert |
| `klaviaturnamen(ton; …)` | dasselbe mit Namen auf den weißen Tasten |
| `quintenzirkel([markiert]; [verdeckt])` | markiert −6 bis 6 oder `ohne`; verdeckt `durname`, `mollname` oder `anzahl`: an der markierten Stelle steht „?“ |
| `zeichen(name)` | `pp p mp mf f ff crescendo decrescendo fermate wiederholung staccato legato haltebogen akzent kreuz be aufloesung violinschluessel bassschluessel taktstrich schlussstrich ritardando accelerando` |
| `tempo(zahl)` | „Viertel = 40 bis 208“, der Ton spielt in diesem Tempo |
| `form(teil; …)` | 2 bis 12 Blöcke: `a b c d astrich bstrich` oder `strophe refrain intro bridge outro solo tutti` |
| `satz(art)` | zwei Systeme mit Beispiel: `homofon`, `polyfon`, `melodie` (Melodie mit Begleitung) |
| `naturton(zahl)` | die ersten 2 bis 12 Naturtöne über C, nummeriert |
| `hoeren(figur(…))` | **nur Ton**: Lautsprecher statt Noten, vorgelesen als „Hörbeispiel“ |
| `stumm(figur(…))` | **nur Bild**: kein Abspielknopf |

Bei `noten`, `intervall`, `akkord` … nennt die Bildbeschreibung für Vorlesegeräte nur die Lage („auf der zweiten Linie“), nie den Namen. `hoeren` geht mit allem, was klingt (nicht `tonart`, Pausen, `kreuz`, Schlüssel).

## Format der Lösung (Feld „Format“)

| Format | Lösung ist | Ausgabe |
|---|---|---|
| `musik:ton` | Tonzahl | `fis`, `b`, `h` (ohne Oktave) |
| `musik:lage` | Tonzahl | `c'`, `C`, `c''` |
| `musik:intervall` | Intervallzahl | `kleine Terz`, `reine Quinte` |
| `musik:intervallzahl` | Intervallzahl | `Terz`, `Quinte` |
| `musik:akkord` | `klang(ton; art)` | `D-Dur`, `a-Moll`; auch für Tonarten |
| `musik:symbol` | `klang(ton; art)` | `D`, `Am`, `G7` |
| `musik:notenwert`, `musik:pause` | Anteil an der Ganzen (`1/4`) | `Viertelnote`, `Viertelpause` |
| `musik:takt` | `taktart(z; n)` | `3/4-Takt` (getippt zählt auch `3/4`) |
| `musik:vorzeichen` | −7 bis 7 | `2 Kreuze`, `1 Be`, `keine Vorzeichen` |
| `musik:funktion` | Stufe 1, 4, 5 | `Tonika`, `Subdominante`, `Dominante` |
| `musik:stufe` | Stufe 1 bis 7 | `I`, `IV` |

Fehlende Falschantworten ergänzt das Format mit Nachbarn derselben Art. Getippte Antworten werden streng geprüft (`fis` ist nicht `f`). `akkord`-Arten als Zahl: 1 Dur, 2 Moll, 3 vermindert, 4 übermäßig, 5 Septakkord, 6 Majorsept, 7 Mollsept; Tonleiter-Arten: 1 Dur, 2 Moll, 3 harmonisch, 4 melodisch, 5 Durpentatonik, 6 Mollpentatonik, 7 Blues, 8 chromatisch, 9 Ganzton.

Im Aufgabentext geht das Format auch: `{taktart(z; 4):musik:takt}`, `{t:musik:ton}`.

## Funktionen für Variablen, Lösung, Bedingungen und Fehler

| Funktion | Ergebnis |
|---|---|
| `tonplus(t; i)`, `tonminus(t; i)` | Ton im Intervall darüber bzw. darunter: `tonplus(2; 1,9)` = 4 |
| `intervallvon(t1; t2)` | Intervall zwischen zwei Tönen |
| `halbtoene(t1; t2)` | Zahl der Halbtonschritte |
| `stammton(t)`, `versatz(t)` | ohne Vorzeichen; −1 Be, 0, 1 Kreuz |
| `versetzt(t; v)` | Stammton mit Vorzeichen v (−1, 0, 1); geht auch mit Intervallen (`versetzt(2; -1)` = kleine Terz) |
| `andererschluessel(t; 1)` | was an dieser Stelle im Bassschlüssel stünde (2: vom Bass- in den Violinschlüssel) |
| `grundton(n; art)` | Grundton der Tonart mit n Vorzeichen (art 1 Dur, 2 Moll) |
| `vorzeichen(t; art)` | Vorzeichenzahl der Tonart |
| `leiterton(t; art; nr)`, `akkordton(t; art; nr)` | der nr-te Ton der Tonleiter bzw. des Akkords |
| `klang(t; art)`, `taktart(z; n)` | Zahl für `musik:akkord`/`musik:symbol` bzw. `musik:takt` |
| `dauer(wert)` | Anteil an der Ganzen: `dauer(4)` = 1/4, `dauer(4,5)` = 3/8 |

**Typische Fehler** (Feld „Fehler“, `kennung = wert`): `schluessel-verwechselt`, `terz-daneben`, `note-daneben`, `h-b-verwechselt`, `vorzeichen-uebersehen`, `kreuz-be-vertauscht`, `gross-klein-vertauscht`, `grundton-nicht-mitgezaehlt`, `dur-moll-vertauscht`, `paralleltonart`, `umkehrung-uebersehen`, `punkt-uebersehen`, `notenwert-daneben`, `halbtoene-statt-stufen`; dazu die allgemeinen wie `zaehlfehler`.

## Vorlagen zum Kopieren

Die Felder heißen wie im Notiztyp „Brett & Blatt: Aufgabenvorlage“; mehrere Zeilen in Variablen oder Fehlern stehen in der Datei als `<br>`. Diese Vorlagen prüft `music-figures.test.ts` Wort für Wort.

### 1. Note im Violinschlüssel

- Vorlage: `Wie heißt diese Note?`
- Variablen: `t: 0..11`
- Lösung: `t`
- Format: `musik:ton`
- Fehler: `schluessel-verwechselt = andererschluessel(t; 1)<br>terz-daneben = t + 2<br>note-daneben = t - 1`
- Bild: `noten(violin; t)`

### 2. Note im Bassschlüssel

- Vorlage: `Wie heißt diese Note?`
- Variablen: `t: -12..0`
- Lösung: `t`
- Format: `musik:ton`
- Fehler: `schluessel-verwechselt = andererschluessel(t; 2)`
- Bild: `noten(bass; t)`

### 3. Versetzungszeichen

- Vorlage: `Wie heißt diese Note?`
- Variablen: `s: 1..9<br>v: -1|1<br>t = versetzt(s; v)`
- Lösung: `t`
- Format: `musik:ton`
- Fehler: `vorzeichen-uebersehen = s<br>kreuz-be-vertauscht = versetzt(s; -v)`
- Bild: `noten(violin; t)`

### 4. H oder B

- Vorlage: `Wie heißt diese Note?`
- Variablen: `t: 5,9|6|12,9|13`
- Lösung: `t`
- Format: `musik:ton`
- Fehler: `h-b-verwechselt = versetzt(t; -1 - versatz(t))`
- Bild: `noten(violin; t)`

### 5. Intervall

- Vorlage: `Welches Intervall ist das?`
- Variablen: `t: 0..5<br>i: 0,9|1|1,9|2|3|4|4,9|5|5,9|6|7<br>o = tonplus(t; i)`
- Lösung: `i`
- Format: `musik:intervall`
- Bedingungen: `abs(versatz(o)) < 2`
- Fehler: `grundton-nicht-mitgezaehlt = i - 1`
- Bild: `intervall(t; tonplus(t; i))`

### 6. Intervall hören

- Vorlage: `Welches Intervall hörst du?`
- Variablen: `t: 0..4<br>i: 1,9|2|3|4|7`
- Lösung: `i`
- Format: `musik:intervall`
- Fehler: `gross-klein-vertauscht = versetzt(i; -1 - versatz(i))`
- Bild: `hoeren(intervall(t; tonplus(t; i)))`

### 7. Takt füllen

- Vorlage: `Welcher Notenwert fehlt im {taktart(z; 4):musik:takt}?`
- Variablen: `z: 3|4<br>a: 2|4|8<br>b: 4|8|4,5`
- Lösung: `z/4 - dauer(a) - dauer(b)`
- Format: `musik:notenwert`
- Bedingungen: `z/4 - dauer(a) - dauer(b) > 0`
- Fehler: `notenwert-daneben = 2*(z/4 - dauer(a) - dauer(b))`
- Bild: `takt(z; 4; a; b; luecke)`

### 8. Werte addieren

- Vorlage: `Wie viele Viertel dauern diese Noten zusammen?`
- Variablen: `a: 1|2|4<br>b: 2|4<br>c: 4`
- Lösung: `4*(dauer(a) + dauer(b) + dauer(c))`
- Fehler: `zaehlfehler = 4*(dauer(a) + dauer(b) + dauer(c)) + 1`
- Bild: `takt(0; 4; a; b; c)`

### 9. Tonart aus Vorzeichen

- Vorlage: `Welche Durtonart hat diese Vorzeichen?`
- Variablen: `n: -4..4`
- Lösung: `klang(grundton(n; 1); 1)`
- Format: `musik:akkord`
- Fehler: `paralleltonart = klang(grundton(n; 2); 2)<br>vorzeichen = klang(grundton(-n; 1); 1)`
- Bild: `tonart(n)`

### 10. Akkord bestimmen

- Vorlage: `Welcher Dreiklang ist das?`
- Variablen: `n: -3..3<br>k: 1|2`
- Lösung: `klang(grundton(n; 1); k)`
- Format: `musik:akkord`
- Fehler: `dur-moll-vertauscht = klang(grundton(n; 1); 3 - k)`
- Bild: `akkord(grundton(n; 1); k)`

### 11. Dur oder Moll hören

- Vorlage: `Hörst du Dur oder Moll? Grundton ist c.`
- Variablen: `k: 1|2`
- Lösung: `klang(0; k)`
- Format: `musik:akkord`
- Fehler: `dur-moll-vertauscht = klang(0; 3 - k)`
- Bild: `hoeren(akkord(c1; k))`

### 12. Taste antippen

- Vorlage: `Tippe die Taste zu dieser Note an.`
- Variablen: `s: 0..6<br>v: -1|0|1<br>t = versetzt(s; v)`
- Lösung: `t`
- Format: `musik:ton`
- Bild: `noten(violin; t)`
- Werkzeug: `taste(t)`

### 13. Halbtonschritte

- Vorlage: `Wie viele Halbtonschritte liegen zwischen den Tasten?`
- Variablen: `a: 0..3<br>b: 4..7`
- Lösung: `halbtoene(a; b)`
- Fehler: `halbtoene-statt-stufen = b - a`
- Bild: `klaviatur(a; b)`

## Feste Fragen zum Kopieren

| Frage | Richtig | Falsch | Bild |
|---|---|---|---|
| Wie heißen diese Noten? | c – e – g | c – d – e / e – g – h / d – f – a | `<img src="figur-noten-violin-c1-e1-g1.svg">` |
| Welche Pause ist das? | halbe Pause | ganze Pause / Viertelpause / Achtelpause | `<img src="figur-wert-halbepause.svg">` |
| Welche Taktart passt? | 3/4-Takt | 2/4-Takt / 4/4-Takt / 6/8-Takt | `<img src="figur-takt-m3-4-halbe-viertel-viertel-viertel-viertel.svg">` |
| Welcher Notenwert fehlt? | Viertelnote | halbe Note / Achtelnote / ganze Note | `<img src="figur-takt-3-4-viertel-viertel-luecke.svg">` |
| Welche Tonleiter hörst du? | Dur | Moll / Pentatonik / Ganztonleiter | `<img src="figur-hoeren-tonleiter-c1-dur.svg">` |
| Welches Intervall hörst du? | reine Quinte | große Terz / Oktave / große Sekunde | `<img src="figur-hoeren-intervall-c1-g1.svg">` |
| Klingt der Akkord nach Dur oder Moll? | Moll | Dur | `<img src="figur-hoeren-akkord-d1-moll.svg">` |
| Welche Umkehrung ist das? | 1. Umkehrung | Grundstellung / 2. Umkehrung / 3. Umkehrung | `<img src="figur-stumm-akkord-c1-dur-1.svg">` |
| Welche Durtonart fehlt? | D-Dur | A-Dur / G-Dur / H-Dur | `<img src="figur-quintenzirkel-2-durname.svg">` |
| Was bedeutet dieses Zeichen? | leiser werden | lauter werden / langsamer werden / kurz spielen | `<img src="figur-zeichen-decrescendo.svg">` |
| Welche Form ist das? | Rondo | Lied mit Strophen / Kanon / Sonate | `<img src="figur-form-a-b-a-c-a.svg">` |
| Wie ist dieses Stück gesetzt? | polyfon | homofon / einstimmig / Melodie mit Begleitung | `<img src="figur-satz-polyfon.svg">` |

## Antwort-Werkzeug „Taste antippen“

Feld „Werkzeug“: `taste(t)` mit der Tonzahl oder einem Ton (`taste(fis1)`). Zeigt eine Oktave c bis c; Tippen wählt und spielt die Taste, noch einmal Tippen oder „Abgeben“ gibt sie ab; Pfeiltasten und Steuerkreuz gehen von Taste zu Taste. Format der Lösung immer `musik:ton`. Die Oktave zählt nicht mit, `fis` und `ges` liegen auf derselben Taste: Es gilt die Schreibweise der Aufgabe.

## Grenzen

- **Hörfragen brauchen einen Bildschirm mit Ton.** Sie zählen als Bildfragen (`needsImage`), Spiele ohne Bild lassen sie weg. Gedruckte Tests zeigen nur den Lautsprecher, Anki-Exporte nur das Bild: Hörfragen nicht in Pakete legen, die gedruckt werden sollen.
- Steht der Ton in der App aus, sagt der Knopf das; es gibt keinen stummen Fehler. Die Lautstärke ist die der Klänge.
- Erzeugte Töne klingen immer gleich (klavierähnlich): **Instrumente, Stimmen, Stile und echte Werke** lassen sich damit nicht abfragen.
- Getippte Oktavstriche werden nicht geprüft (`musik:lage` nur als Auswahl verwenden).
- „3/4-Takt oder 6/8-Takt?“ nie allein aus der Notenmenge fragen: beide sind gleich lang. In der Balkung unterscheiden sie sich.
- Die Bluestonleiter enthält die verminderte Quinte (c es f ges g b c).
- Melodien aus dem Kopf abschreiben ist nur bei gemeinfreien Werken erlaubt; keine Lieder, deren Urheber noch keine 70 Jahre tot sind.
- Das Eingabefeld ist auf Zahlen eingestellt (Ziffernblock, am Handy die Zifferntastatur). Wörter wie „kleine Terz“ lassen sich nur mit einer richtigen Tastatur bequem tippen. Notennamen darum mit `taste(t)` abfragen, alles andere als Auswahl.
