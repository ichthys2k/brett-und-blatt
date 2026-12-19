# Quests von zu Hause: Auftrag für die Startseite (Q3, #1655)

Stand 19.12.2026. Gegenstelle zu Brett & Blatt Q3 (`docs/spiele/quests.md`, Abschnitt „Q3: Quests von zu Hause“). Dieser Text ist die Spezifikation für das Repo `startseite` (Familienbildschirm, Home Assistant); in der Startseite wurde nichts geändert. Brett & Blatt liefert Server, App und das Referenzskript `scripts/hausauftraege/einloese_code.py`; die Startseite baut Familienrat-Oberfläche und Home-Assistant-Skripte.

Was heute in der Startseite vorhanden ist und woran dieser Auftrag anknüpft (gelesen, nichts verändert):

- `src/lib/briefkasten-karte.js` – Kennung (40 Hex-Zeichen) aus der Rettungskarte; der Briefkasten ist derselbe, den Lob und Backzeit schon nutzen.
- `src/lib/familienrat.js` / `familienrat-ui.js` – `briefkastenAus`, `lobDaten`, Aufruf `ctx.dienst('script', 'backzeit_lob', { kind, text, stempel })`; persönliche Werte `familie.backzeit.lob = true` schalten das Lob frei. Der Familienrat steht hinter der Eltern-PIN.
- `docs/ha-backzeit-pass.yaml` – Paket mit `shell_command.brezelbach_lesen` und `brezelbach_lob`, Sensoren `sensor.brezelbach_kN`, Automation alle 5 Minuten.
- `src/lib/quest.js` und `lib/kinder.js` (`questAus`, `wochenQuestAus`) – **das ist die TaskMate-Familien-Quest (Sterne und Schritte)**, ein anderes System. Die „Quest von zu Hause“ aus diesem Auftrag heißt in der Oberfläche **„Aufgabe von zu Hause“ oder „Quest für den Pass“**, damit beides nicht verwechselt wird. Beide bleiben unabhängig.

## 1. Überblick

Ein Elternteil legt im Familienrat bei einem Kind mit verbundenem Briefkasten eine Quest an. Home Assistant unterschreibt sie mit dem Backzeit-Schlüssel und wirft sie in den Briefkasten des Kindes. Die App holt sie ab, zeigt sie im Quest-Buch als „Von zu Hause“ (🔔) und meldet nur den **Zähler** zurück (Quest-Kennung und Zahl). Die Eltern lesen den Zähler, bestätigen „erledigt“ (unterschrieben), und die App feiert mit einem Lob. Zusätzlich schaltet der Familienrat den Elternschalter „erst Aufgabe, dann spielen“ an und aus.

| Richtung | Endpunkt (`POST <Server>/briefkasten/<Kennung>/…`) | Body | Wer |
|---|---|---|---|
| HA → Briefkasten | `quest` | `{ "angebot": { … } }` | Home Assistant, unterschrieben |
| HA → Briefkasten | `bestaetigen` | `{ "bestaetigt": { "quest", "mac" } }` | Home Assistant, unterschrieben |
| HA → Briefkasten | `einstellung` | `{ "einstellung": { "name", "wert", "zeit", "mac" } }` | Home Assistant, unterschrieben |
| App → Briefkasten | `melden` (mit `"stand": [{ "quest", "n" }]`) | – | die App mit dem Geräte-Schlüssel |
| Briefkasten → HA | `lesen` (Body `{}`) | – | liefert zusätzlich `zaehler` und `erstAufgabe` |

Alle drei neuen Endpunkte und `lesen`/`melden` hängen am vorhandenen Server-Schalter `briefkasten-pass` (in Produktion an); es gibt keinen eigenen Schalter für Q3 (Cornelius, 19.12.2026). Antworten: `{ "ok": true }` (zusätzlich `"again": true`, wenn es die Nachricht schon gab), `400 invalid` (Form oder Unterschrift falsch), `409 full` (zehn Angebote warten schon), `404 aus`. Der Briefkasten braucht keinen verbundenen Pass: Angebote warten, bis ein Gerät abholt.

## 2. Unterschriften

Alle Unterschriften sind die **ersten 32 Hex-Zeichen von HMAC-SHA256(Schlüssel, `"brett-und-blatt:quest:"` + Zeilen)**, Zeilen getrennt durch `\n` (UTF-8), Schlüssel = derselbe `backzeit.schluessel` (64 Hex-Zeichen) wie bei Gutscheinen und Lob. Die Domäne `brett-und-blatt:quest:` ist eine eigene: Eine Unterschrift eines Gutscheins (`brett-und-blatt:backzeit:`), einer Wertmarke (`…:wertmarke:`) oder eines Lobs (`…:lob:`) gilt nie als Quest-Unterschrift. Jede Nachricht beginnt in der unterschriebenen Zeichenfolge mit ihrer Art und enthält die Briefkasten-Kennung; sie passt also nur in diesen Briefkasten.

| Art | Zeilen (in dieser Reihenfolge) |
|---|---|
| Angebot | `angebot`, Briefkasten-Kennung, Quest-Kennung, Vorlage, Soll, `familie` oder leer, Belohnung, Titel, Text, Von |
| Bestätigung | `bestaetigt`, Briefkasten-Kennung, Quest-Kennung |
| Einstellung | `einstellung`, Briefkasten-Kennung, `erst-aufgabe`, `1` oder `0`, Zeit |

Leere Felder bleiben als leere Zeile stehen. Das Referenz-Python steht in `scripts/hausauftraege/einloese_code.py` (`make_quest_offer`, `make_quest_confirm`, `make_quest_setting`; `--trocken` gibt die unterschriebene Nachricht aus). Das Gegenstück zum Prüfen: `packages/online/src/mailboxQuest.ts`.

### Felder eines Angebots (`angebot`)

| Feld | Regel |
|---|---|
| `id` | Quest-Kennung, 3 bis 24 Zeichen aus `a-z`, `0-9`, `-`; von Home Assistant gewählt (z. B. `tisch-decken-0612`). Gleiche Kennung ist dieselbe Quest. |
| `vorlage` | `bestaetigt` (erledigt, wenn die Eltern es bestätigen; Soll 1) oder eine Vorlage der eigenen Quests: `partien` (1–50), `siege` (1–30), `vielfalt` (2–20), `gemeinsam` (1–30), `antworten` (1–500), `themen` (1–30), `karteikasten` (1–300), `schuerfen` (1–200), `bauen` (1–200), `basteln` (1–50), `sterne` (1–100). Die App zählt dann von selbst. |
| `soll` | ganze Zahl 1 bis 500 (je Vorlage enger, siehe oben) |
| `titel` | 1 bis 40 Zeichen |
| `text` | 0 bis 120 Zeichen |
| `von` | 0 bis 24 Zeichen, freiwilliger Name nach „Von zu Hause (…)“ |
| `belohnung` | leer, `stempel:<Name>` (Name aus der Liste: Goldstern, Kleeblatt, Sonne, Regenbogen, Blume, Herz, Daumen hoch, Eifriger Spieler) oder `backzeit:5`, `backzeit:10`, `backzeit:15` |
| `koop` | `true` für ein gemeinsames Ziel der Familie (siehe 4.) |
| `mac` | Unterschrift, 32 Hex-Zeichen |

Alle Texte müssen **schon in Normalform** ankommen (einfache Leerzeichen, nichts am Rand, keine Zeilenumbrüche oder Steuerzeichen); sonst lehnt der Server ab. Die App prüft zusätzlich dieselben Regeln wie für eigene Quests: keine Adressen, Mailadressen, `<>`, Telefonnummern oder Druckwörter („nur noch“, „verlierst“, „beeil“ …) in Titel, Text und Name; eine unzulässige Quest legt sie nicht an (das Angebot wird trotzdem quittiert, damit es den Briefkasten nicht verstopft). Die Startseite sollte dieselben Grenzen im Formular zeigen. Es gibt keine Belohnung außer Stempel oder Backzeit bis 15 Minuten, nie Zufall, nie Figurenteile.

### Elternschalter (`einstellung`)

`name` ist `erst-aufgabe`, `wert` ist `1` (an) oder `0` (aus), `zeit` sind die **Unix-Sekunden** der Nachricht. Nur eine **neuere** `zeit` überschreibt; eine verspätet eintreffende ältere Nachricht ändert nichts (`again`). Der Server lehnt Zeiten mehr als zwei Tage in der Zukunft ab. Der Zustand bleibt im Briefkasten stehen, bis die Eltern ihn ändern, und jedes Gerät des Passes bekommt ihn beim Abholen.

## 3. Testvektoren

Schlüssel (nur Test): `000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f`, Briefkasten `abababababababababababababababab`.

```
Angebot  {"id":"tisch-decken","vorlage":"bestaetigt","soll":1,"titel":"Tisch decken","text":"Deckst du heute den Abendtisch?","von":"Mama","belohnung":"backzeit:10","koop":false}
  mac 5287e11ca5a10077a8f04e104b6a8741
Angebot  {"id":"familie-spielt","vorlage":"partien","soll":5,"titel":"Fünf Runden","text":"","von":"","belohnung":"stempel:Goldstern","koop":true}
  mac ceadc6d99c7520fab20ac3964627c561
Bestätigung  {"quest":"tisch-decken"}
  mac 3d90bfff2c49e206acfbbc96a1913108
Einstellung an   {"name":"erst-aufgabe","wert":1,"zeit":1798000000}
  mac 6e57bdc4f118524e1a3a19e7e01f445f
Einstellung aus  {"name":"erst-aufgabe","wert":0,"zeit":1798000100}
  mac e4c73ef0f12ce1b116eaaa9a0d1f6cc3
```

Die unterschriebene Zeichenfolge des ersten Angebots (jede Zeile bis `\n`, ohne Domäne):

```
angebot
abababababababababababababababab
tisch-decken
bestaetigt
1
<leer>
backzeit:10
Tisch decken
Deckst du heute den Abendtisch?
Mama
```

Dieselben Vektoren prüfen `packages/online/test/mailboxQuest.test.ts` (TypeScript) und das Referenzskript (Python); die Startseite sollte sie in einem eigenen Test (`dev/test-quest-brief.mjs`) gegen ihre Rechnung prüfen. Wenn die Startseite die Unterschrift **ohne Python** in JavaScript rechnen will, ist `hmac`/`sha256` aus `src/lib/briefkasten-karte.js` wiederverwendbar (HMAC-SHA256 ohne Web Crypto).

## 4. Zähler lesen, gemeinsames Ziel der Familie, Bestätigen

**Zähler.** Die App meldet (höchstens alle paar Minuten, nur bei Änderung, nur mit verbundenem Briefkasten) `[{ "quest": "<Kennung>", "n": <Zahl> }]` für bis zu zehn Quests von zu Hause: die Zahl der geschafften Schritte, bei einer geschafften Quest das Soll. Kein Name, keine Antwort, kein Spielstand. `lesen` liefert sie als `zaehler`; `einloese_code.py --lesen --briefkasten <Kennung>` gibt sie in der JSON-Zeile aus:

```json
{"bild": "🦒", "figur": null, "offen": 0, "dorf": null, "zaehler": [{"quest": "familie-spielt", "n": 3}], "erstAufgabe": true}
```

Dafür gehört `zaehler` (und `erstAufgabe`) als Attribut in `sensor.brezelbach_kN`, im Paket `docs/ha-backzeit-pass.yaml` und im Ereignis `brezelbach_pass` (wie `figur` damals).

**Familien-Koop.** Eine Quest mit `koop: true` gilt für die ganze Familie: Der Familienbildschirm **addiert die Zähler dieser Quest über alle Kinder** (jedes Kind hat seinen eigenen Briefkasten, die Quest wird in jeden mit derselben Kennung eingeworfen). Angezeigt wird nur die **Summe**, nie ein Beitrag je Kind, keine Rangliste („Gemeinsam: 7 von 10“). Erreicht die Summe das Soll, bestätigt die Startseite die Quest bei jedem Kind (siehe unten). In der App steht bis dahin der eigene Zähler des Kindes.

**Bestätigen.** Ein Knopf „Erledigt bestätigen“ bei der Quest (Eltern-PIN) ruft ein Skript (z. B. `script.backzeit_quest_bestaetigen { kind, quest }`) auf, das `einloese_code.py --quest-bestaetigen <Quest-Kennung> --briefkasten <Kennung>` ausführt. Die App markiert die Quest als geschafft (Ereignis `familyConfirmed` für genau diese Quest; bei Zähl-Quests gilt sie damit auch als erledigt), zahlt die feste Belohnung zum Abholen aus und zeigt ein **Lob von zu Hause** („Geschafft: <Titel>“, Stempel Stern) – das vorhandene Lob. Wer mehr sagen will, schickt zusätzlich das normale Lob (`script.backzeit_lob`). Bei `koop` die Bestätigung an alle Kinder schicken. Eine Bestätigung nimmt nie etwas zurück: Es gibt kein „nicht geschafft“.

## 5. Elternschalter „erst Aufgabe, dann spielen“

Entscheidung von Cornelius (19.12.2026): gilt **auch in Klassen**, Standard aus, nur Eltern setzen und heben ihn auf (im Familienrat), ohne Schalter in `FREIGABEN`. Die Startseite braucht dafür:

- Einen Schalter je Kind im Familienrat („Erst die Aufgabe, dann das Spiel“), Standard **aus**, mit dem Hinweistext unten. Er ruft `einloese_code.py --erst-aufgabe 1|0 --briefkasten <Kennung>` auf. Den Zustand liest die Startseite aus `erstAufgabe` (`--lesen`); beim Anzeigen „unbekannt“ nicht als „aus“ deuten, solange kein Briefkasten da ist.
- Aufheben ist derselbe Schalter auf „aus“ (neuere `zeit`). Löst das Kind die Verbindung (oder gibt es den Briefkasten nicht mehr), ist der Schalter in der App automatisch aus.
- Empfohlener Text im Familienrat: „Wenn das an ist, sieht dein Kind beim Start eines Spiels erst einen freundlichen Hinweis auf eine offene Aufgabe von zu Hause. Lernspiele, das Quest-Buch und Lernen bleiben immer offen, und nichts wird gelöscht oder gesperrt, was Fortschritt kostet. Der Schalter wirkt nur, solange eine Aufgabe von zu Hause offen ist.“

Verhalten in der App: Beim Öffnen des Starts eines Spiels (nicht bei Lernspielen, nicht in einer laufenden Partie, nicht in Brezelbach, Welten oder Online-Räumen) erscheint „Erst die Aufgabe, dann das Spiel“ mit Wegen zur Aufgabe (Quest-Buch), zu Lernen und zur Verbindung mit zu Hause. Das ist ein Zwischenhalt, nie eine Strafe.

## 6. Schritte für die Startseite

1. **Referenzskript** `einloese_code.py` (neue Fassung aus Brett & Blatt) nach `/config/brezelbach/` kopieren (HA-Backup, wie bei `--lob`).
2. **Paket** `ha-backzeit-pass.yaml` erweitern: `shell_command.brezelbach_quest` (`--quest-angebot … --titel-b64 … --text-b64 …`, Text immer als Base64, damit Anführungszeichen nichts kaputt machen), `brezelbach_quest_bestaetigen`, `brezelbach_erst_aufgabe`; Skripte `backzeit_quest` { kind, vorlage, soll, titel, text, von, belohnung, koop, kennung }, `backzeit_quest_bestaetigen` { kind, quest }, `backzeit_erst_aufgabe` { kind, an } nach dem Muster von `script.backzeit_lob`; Sensor-Attribute `zaehler` und `erst_aufgabe`.
3. **Familienrat-Oberfläche** (`familienrat-ui.js`, hinter `config.familie.backzeit.quest = true`, wie `lob`): Formular „Aufgabe von zu Hause“ (Titel, Text, Vorlage mit Soll, Belohnung aus der festen Liste, „für die ganze Familie“), Liste der offenen Quests mit Zähler/Summe und „Erledigt bestätigen“, Schalter „Erst die Aufgabe, dann das Spiel“. Prüfung der Eingaben als reine Funktion (`questDaten`, wie `lobDaten`) mit Test.
4. **Kinderseite**: höchstens „Aufgabe von zu Hause: <Titel>“ mit Zähler; keine Rangliste, keine Namen im Gemeinsam-Zähler.
5. **Datenschutz**: Der Text in `docs/datenschutz-quest-familie.md` (Brett & Blatt, Entwurf, von Cornelius freizugeben) gehört in den Elternbereich bzw. die Einrichtungsanleitung; er nennt, was an den Briefkasten geht (nur Quest-Kennung und Zähler) und wie man alles aufhebt.
6. **Tests**: Testvektoren aus Abschnitt 3; `questDaten` (Grenzen wie oben); Summe über Kinder ohne Beiträge je Kind; Schalter an/aus mit wachsender `zeit`.

## 7. Nicht Teil dieses Auftrags

Die Summe über mehrere Geräte einer Klasse bleibt Q6 (Klassen-Server). Das Lesen von Antworten, Namen oder Spielständen ist nicht vorgesehen und wird es nicht geben.
