# Neuigkeiten für Spielerinnen und Spieler („Was ist neu?“)

Diese Texte zeigt die App unter **Einstellungen → Über die App → Was ist neu?** (`#/neuigkeiten`). Lesende sind Schülerinnen und Schüler.
**Jede Änderung, die man beim Spielen bemerkt, bekommt im selben PR eine Datei hier.** Was nur Technik ist, nicht.

## Ein Eintrag: `content/neuigkeiten/<JJJJ-MM-TT>-<name>.md`

Datum = Tag, an dem es live geht; Name aus `a–z`, `0–9`, `-`.

```
titel: Drei neue Kurse im Gipfelhüpfer
wichtig: ja
link: #/welt/gipfelhuepfer
auftrag: Hol dir im Mühlental eine Medaille.
technik: Die Landschaft ist aus fertigen 3D-Bausteinen zusammengesetzt, wie bei einem Baukasten.
brauchst: Controller
---
Du hüpfst jetzt über einen See zwischen Hügeln und Schneebergen. Neu sind Mühlental, Kullerturm und Gipfelsturm.
```

- `titel` und der Text sind Pflicht (höchstens 70 bzw. 320 Zeichen).
- `wichtig: ja` für die paar Dinge, die auch Tage später noch erzählt werden.
- `erst: datum`: erst am Tag im Dateinamen sichtbar, für eine Ankündigung, die früher veröffentlicht wird.
- `auftrag` (höchstens 160 Zeichen) braucht immer `link`: der Knopf „Hin da“ springt genau dorthin.
- `technik` (höchstens 200 Zeichen) nur, wenn es wirklich spannend ist; ein Satz ohne Fachwörter.
- `brauchst` nur, wenn man etwas Besonderes braucht (Controller, VR-Brille, eine Klasse, eine zweite Person).

## Eine Woche: `content/neuigkeiten/wochen/<JJJJ>-KW<nn>.md`

Schreibt ein Lauf am Montag für die vergangene Woche. Ohne Datei zeigt die App die wichtigsten Einträge selbst.

```
titel: Die 3D-Welten sind da
link: #/welt/kloetzchenland
auftrag: Bau im Klötzchenland einen kleinen Turm.
---
- **Neue Welten:** Klötzchenland, Gipfelhüpfer und Brezelbach 3D.
- **Deine Figur** hat jetzt ein Tier als Begleiter.
```

Höchstens fünf Punkte, je höchstens 200 Zeichen. `**fett**` ist die einzige Auszeichnung.

## Links

Immer `#/…` innerhalb der App, so genau wie möglich:

- Spiel: `#/neu/<id>` · Welt: `#/welt/<id>` · Lernen: `#/lernstoff/stoffe`, `#/faltwerkstatt`, `#/questbuch` · Gemeinsam: `#/online`, `#/party`
- Mutschelbach mit Sprung an die Stelle: `#/welt/mutschelbach?ziel=<ziel>` mit `golf-1` (Minigolf-Park), `turmplatz`, `schule` (Figurenzauber-Schule bei Betzingen), `ruebenacker` (Königsgarten), `stocherkahn` (Kahnsteg in Tübingen), `feldflur`, `ort-graben` (Mats am Gartentor), `schlittenbahn` und `schlittenrennen` (Fahrt am Mutschelhorn),
  `muehle` (Mühle an der Echaz), `markt` (Markttag), `glocke` (die verschwundene Glocke), `auen` (die Frösche der Echaz-Auen), `fest` (Das Fest auf der Festwiese), die Aufträge `mehlsaecke|wortkisten|froschlaich|stadtpost|holzbiber|faehrdienst|schrittmass|botschaft|echazweg|spuren|winkelbahn|ernte|saeckchen|primfische|paketwaage|zahlensteine|lichtspiegel|schafgatter|blumentoepfe|satzglocken|wegweisung|schatzkarte|trennstation|turmuhr|steinmaennchen|gipfelblick|wetterfrosch|hoehenstufen|versteinert|rucksack`, `reise-markt|brettgasse|abenteuer|gelehrte|kirche` (Stadtviertel),
  `reise-betzingen|pfullingen|metzingen` (Kleinstädte),
  `reise-orschelhagen|oferdingen|sickenhausen|degerschlacht|reicheneck|bronnweiler|glems` (Weiler),
  `reise-echaz-auen|buchenwald|sonnensteine|streuobstwiese|achalm|albpass|savanne|bambusberge|regenwald|wueste` (Länder),
  `reise-schieferberg|kalkberg|steinberg|erzberg` (die vier Berge), `reise-tuebingen`, `reise-entringen|pfaeffingen` (Ammerbuch), `reise-roseck`, `reise-poltringen|reusten|altingen|breitenholz`,
  `reise-tor-hoehlen|tor-miniatur` (Tore).
- Muss man dort noch ein paar Schritte gehen oder etwas öffnen, sagt der Auftrag das.

## Regeln für die Texte

- Du-Form, kurze Sätze, keine Dateinamen, Nummern von Issues oder Fachwörter ohne Erklärung.
- Keine Namen von Personen, Klassen oder Schulen.
- Kein Auftrag, der Kinder in offene Räume mit Fremden schickt.
- Nur Dinge, die man wirklich sehen kann: nichts hinter einem ausgeschalteten Schalter (`FREIGABEN`), nichts Ungelistetes.
- Sicherheit höchstens allgemein („Wir haben die App sicherer gemacht“), nie mit Angriffsweg.
- Was später ersetzt oder entfernt wurde, bekommt keinen Auftrag.

Geprüft von `apps/web/test/news.test.ts`.
