# `lernpaket`: Pakete vom eigenen Rechner in die Klasse

Stand: 3.12.2026 (#1145, Vorhaben #1051). Für Klassenleitungen, die Lernpakete außerhalb der Web-App vorbereiten, etwa mit einem KI-Werkzeug aus den eigenen Unterrichtsnotizen.

## Einmal einrichten

1. In der Klasse auf **Lernen → 🔧 Werkzeug-Zugang → Neuen Zugang erzeugen**. Der Code wird nur einmal gezeigt.
2. Im Repo (nach `corepack pnpm install`):

```bash
node apps/cli/src/lernpaket.mjs verbinden
```

Der Zugang liegt danach in `~/.config/brett-und-blatt/lernpaket.json` (nur für den eigenen Benutzer lesbar). Er gehört **nie** ins Repo oder in einen synchronisierten Ordner. Geht er verloren, in der Klasse widerrufen.

Der Zugang darf genau: den Namen der Klasse und die Paketliste sehen, Pakete einstellen und das Zeitfenster **seiner eigenen** Pakete ändern. Keine Mitglieder, keine Lernstände, keine Linkschlüssel. Er erlischt, wenn die anlegende Person die Klassenleitung abgibt.

## Karten schreiben

Eine JSON-Datei mit je einer Liste pro Format; nicht benötigte Listen weglassen.

```json
{
  "choice": [{ "frage": "Was ist 3 · 4 + 2?", "richtig": "14", "falsch1": "18", "falsch2": "20", "falsch3": "9", "erklaerung": "Punkt vor Strich", "quelle": "", "stufe": "1" }],
  "cloze": [{ "text": "Der {{c1::Nenner}} steht unter dem Bruchstrich.", "zusatz": "" }],
  "pair": [{ "vorderseite": "1/2", "rueckseite": "0,5" }],
  "term": [{ "begriff": "Kürzen", "erklaerung": "Zähler und Nenner durch dieselbe Zahl teilen", "tabuwoerter": ["teilen"], "hinweise": ["kleiner schreiben"], "auch_richtig": "" }],
  "estimate": [{ "frage": "Wie viele Minuten hat ein Tag?", "zahl": "1440", "einheit": "Minuten", "min": "100", "max": "5000", "erklaerung": "", "quelle": "" }],
  "event": [{ "ereignis": "Mauerfall", "jahr": "1989", "reihe": "", "erklaerung": "", "quelle": "" }]
}
```

Höchstens 40 Karten je Datei. Unbrauchbare und doppelte Karten werden verworfen, Rechenfehler gemeldet.

## Bauen, prüfen, hochladen

```bash
node apps/cli/src/lernpaket.mjs bauen --karten karten.json --name "Brüche KA 3" --aus brueche.apkg
```

Die Ausgabe zeigt jede Karte; die `.apkg` lässt sich auch in Anki ansehen. **Erst nach dem Prüfen:**

```bash
node apps/cli/src/lernpaket.mjs hochladen --datei brueche.apkg --name "Brüche KA 3" --sichtbar-bis 2026-12-11T08:00
```

Ein Tag ohne Uhrzeit zählt als Ende ganz. Noch einmal mit demselben Namen hochgeladen, ersetzt es das Paket. `liste` zeigt die Pakete, `fenster --paket <Kennung>` ändert die Zeiten (ohne Angabe: unbegrenzt).

## Vorlage für einen Claude-Code-Skill im Vault

Außerhalb dieses Repos, z. B. als `~/.claude/skills/lernpaket/SKILL.md`:

```markdown
---
name: lernpaket
description: Erstellt vor einer Klassenarbeit ein Lernpaket aus den Stundennotizen eines Kurses und stellt es nach Prüfung in Brett & Blatt ein. Verwenden bei „Lernpaket“, „Lernkarten zur Klassenarbeit“.
---
1. Kurs und Klassenarbeit klären; Termin aus Kalender bzw. Projektplanung des Kurses.
2. Stoff nur aus Unterrichtsnotizen und Projektplanung lesen. Keine Schülerdaten: Dateien mit Namen, Noten oder Bemerkungen nicht öffnen.
3. karten.json nach docs/lernpaket-werkzeug.md schreiben (gemischt, 20–40 Karten, Stufen gestreut), `bauen` ausführen.
4. Karten und Warnungen zeigen und auf ausdrückliche Zustimmung warten.
5. `hochladen` mit --sichtbar-bis = Beginn der Klassenarbeit.
```
