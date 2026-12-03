# KI-Lernpakete für Klassen

Stand: 3.12.2026, Konzept auf Wunsch von Cornelius (Vorhaben #1051, Schritte #1052–#1057, Ausbau #1143–#1146). **Alle Schritte P1–P6 sind gebaut**; der Ausbau P7–P10 steht in Abschnitt 8 und ist noch nicht begonnen – Einzelheiten in Abschnitt 7 und in `docs/CHRONIK.md`. P4 und P6 wirken erst, wenn das Secret `ANTHROPIC_API_KEY` gesetzt ist (`docs/betreiber.md`); vorher Auftragsverarbeitung und Datenschutzbeauftragten klären. Baut auf den Anki-Lernpaketen (#101), dem Lernen-Hub (#790) und Schule und Klassen (#740) auf.

> Wunsch von Cornelius (sinngemäß): automatisierte, KI-gestützte Erstellung von Anki-Lernpaketen für Schulklassen, mit zeitlicher Sichtbarkeit, Bild-Upload, Kontingenten und einer Paket-Bibliothek.

## 1. Ausgangslage (Abgleich am Code, `main` 900e2d3)

**Was es schon gibt:**

| Baustein | Wo | Bedeutung für dieses Vorhaben |
|---|---|---|
| Anki-Format, Medien, FSRS-Karteikasten | `packages/engine/src/anki/` (L1–L8, #218–#225) | Die KI muss nur Felder eines Notiztyps liefern; Paket, Lernen und Spiele sind fertig. |
| Lern-Notiztypen (Quizfrage, Schätzfrage, Ereignis, Begriff) | `packages/engine/src/anki/gameNotetypes.ts` (#791) | Zielformat der KI-Ausgabe; die Spiele des Lernen-Hubs nehmen sie direkt. |
| KI-Vorlagen zum Kopieren | `apps/web/src/lib/aiPrompt.ts` (`AI_PROMPT`, `AI_LEARN_PROMPTS`) | Heute kopiert die Lehrkraft die Vorlage in eine KI und fügt das Ergebnis über „Tabelle einfügen“ ein. **Im ganzen Code gibt es keinen KI-Aufruf.** |
| Klassenpakete | `ClassPack` in `packages/online/src/classroom.ts` (`id`, `name`, `key`, `at`; höchstens 12), Aktionen `addPack`/`removePack` in `apps/server/src/index.ts` | Kein Zeitfenster; jedes Mitglied sieht alle Pakete. |
| Geteilte Pakete | R2-Bucket `anki-brett-blatt` (EU), Durable Object `PackageShare`, `packages/online/src/package-share.ts` | **Ende-zu-Ende verschlüsselt**: Cloudflare sieht nur Bytes (so steht es auch in `apps/web/src/components/LegalTexts.tsx`). Bei Klassenpaketen kennt der Server den Linkschlüssel. |
| Übernehmen durch Mitglieder | `apps/web/src/lib/classLearning.ts`, `ankiStore.ts` | Die Kopie liegt in der IndexedDB des Geräts (Verknüpfung `classPackLinks`). |
| Lernstand an die Leitung | `classLearning.ts`, `classCrypto.ts` (ECDH, nur mit Einwilligung) | Später nutzbar, um zu sehen, wie ein KI-Paket ankommt. |
| Rolle „Lehrkraft“ an Schulen | `teacher` in `packages/online/src/org-roles.ts` (#741), `OrgRoom` | Ort für Kontingente je Lehrkraft und die Schul-Bibliothek. |
| Bremse für Fehlversuche | Durable Object `AttemptLimiter` | Vorbild für einen Kontingentzähler. |

**Was fehlt:** Zeitfenster an Klassenpaketen, jeder KI-Aufruf, Bereinigung von Bild-Metadaten, ein Katalog für Pakete, jede Art von Kontingent.

## 2. Leitideen

1. **Das Verschlüsselungsversprechen bleibt, solange es geht.** Ein KI-Aufruf über den Server müsste Thema und Bild im Klartext sehen. Deshalb kommt zuerst der Weg **Browser → KI-Anbieter mit dem eigenen Schlüssel der Lehrkraft** (P2); kein Brett-&-Blatt-Server sieht dabei Inhalt oder Schlüssel. Ein Plattform-Schlüssel (P4) folgt erst nach Zustimmung des Datenschutzbeauftragten.
2. **Nichts geht ungeprüft in eine Klasse.** Jede KI-Ausgabe landet zuerst in einer Prüfansicht; die Lehrkraft verantwortet den Inhalt.
3. **Ehrlich bei der Sichtbarkeit.** Der Server kann ein Paket ausblenden, aber keine Kopie auf einem Gerät zurückholen. Die Oberfläche verspricht nichts anderes.
4. **Kontingente hängen an Rollen und Klassen, nicht an Pässen.** Pässe sind anonym und lassen sich beliebig neu anlegen.

## 3. Entscheidungen (Cornelius, 30.11.2026)

- **Nach dem Enddatum** verschwindet ein Paket nur aus der Klassenansicht; übernommene Kopien bleiben auf den Geräten.
- **KI-Weg:** zuerst im Browser mit eigenem Schlüssel der Lehrkraft; Plattform-Schlüssel und Monatsbudget später (P4).
- **Schüler-KI** erst nach P4, Guthaben über die Klasse.
- **Bibliothek** zum Start nur innerhalb der eigenen Schule.

**Nachtrag (Cornelius, 3.12.2026):**
- **Schüler-KI** bleibt, wie gebaut: Die Klassenleitung entscheidet je Klasse, Voreinstellung Aus. Aus dem Plattform-Schlüssel bekommen zunächst nur Lehrkräfte ein festes Guthaben.
- **Monatsbudget** des Plattform-Schlüssels: **10 €** statt 5 € (P10).
- **Bibliothek:** zusätzlich eine **öffentliche Bibliothek**, aber nur mit Freigabe je Paket durch den Betreiber und nur CC BY-SA 4.0 (P8).
- **Ausbau:** gemischte Pakete (P7), öffentliche Bibliothek (P8), Automatik für die eigenen Klassen (P9), kostenlose Modelle von OpenCode Zen mit eigenem Schlüssel (P10).

## 4. Schritte

### P1 Zeitfenster für Klassenpakete (#1052)

- `ClassPack` bekommt optional `from` und `until` (ms seit 1970, Serveruhr). Neue Aktion der Leitung zum Setzen und Löschen; reine Logik in `classroom.ts` mit Tests.
- `classView`: Mitglieder ohne Leitung bekommen nur Pakete im Fenster (samt Schlüssel). Die Leitung sieht alle, gekennzeichnet als „geplant“ oder „abgelaufen“.
- Spiele-Links (`classGameLink`) und Lernstand (`buildProgress`) nehmen nur sichtbare Pakete. Vorhandene Kopien bleiben unangetastet.
- Oberfläche in `console/classes/ClassLearningParts.tsx`: Datum wählen; Mitglieder sehen „sichtbar bis …“.
- Die Grenze von 12 Paketen bleibt vorerst; abgelaufene zählen mit, bis die Leitung sie entfernt.

### P2 KI-Erstellung im Browser mit eigenem Schlüssel (#1053)

- **Ablauf:** Thema, Klassenstufe, Lernart (Quizfragen, Schätzfragen, Ereignisse, Begriffe, Paare) und Anzahl wählen → „Erzeugen“ → Prüfansicht → Paket in der eigenen Sammlung → wie bisher in die Klasse legen.
- **Anbieter-Adapter** als reine Funktionen (Anfrage bauen, Antwort lesen). Die Ausgabe kommt **strukturiert** (JSON nach Schema statt Tab-Zeilen) und wird gegen den Notiztyp geprüft; die Felder entsprechen `AI_LEARN_PROMPTS`.
- **Schlüssel:** nur auf dem Gerät, wahlweise verschlüsselt im Pass-Block (wandert mit dem Pass); Eingeben, Prüfen, Löschen; klarer Hinweis, wohin der Inhalt geht.
- **Fehler** verständlich: kein Guthaben beim Anbieter, falsches Format (eine Wiederholung, dann Abbruch), Netzwerk.
- **Offen:** welcher Anbieter zuerst (muss Aufrufe aus dem Browser erlauben) und welches Modell.

### P3 Foto als Vorlage (#1054, nach P2)

- Kamera oder Datei; das Bild wird im Browser verkleinert (lange Seite etwa 1600 px) und über ein Canvas neu kodiert. Dabei fallen **alle Metadaten** (EXIF, GPS, Gerät) weg; ein Test belegt das.
- Hinweis vor dem Senden: keine Gesichter, keine Namen von Kindern.
- Optional lässt sich das Bild als Medium ins Paket übernehmen.

### P4 Plattform-Schlüssel, Kontingente und Monatsbudget (#1055)

**Voraussetzung:** Zustimmung des FES-Datenschutzbeauftragten und ein Anbieter mit Auftragsverarbeitung (EU, kein Training auf Eingaben). Kostenlose Modelle scheiden aus, weil sie meist mit Eingaben trainieren.

- Worker-Endpunkt als dünner Proxy ohne Speicherung von Inhalt; Schlüssel als Wrangler-Secret.
- Zähler je Lehrkraft (Rolle `teacher` oder `lead` an einer Schule) und Monat nach dem Muster von `AttemptLimiter`; darüber ein **Monatsbudget** für die ganze Plattform. Ist es erreicht, geht nur noch der eigene Schlüssel.
- **Kosten erst messen**, dann Grenzen festlegen: Je Anfrage werden Token und Kosten protokolliert (ohne Inhalt). Grobe Schätzung: ein Paket mit 20–40 Karten kostet wenige Cent, mit Foto etwas mehr.
- Datenschutzerklärung anpassen: Über diesen Weg sieht der Worker Thema und Bild.

### P5 Paket-Bibliothek der Schule (#1056)

- Katalog im `OrgRoom`: Einträge mit Name, Fach, Stufe, Lernart, Anzahl und Linkschlüssel; einstellen dürfen `teacher` und `lead`, sehen nur Mitglieder der Schule mit Rolle.
- Seite in der Schule mit Filter nach Fach und Stufe und dem Knopf „In meine Klasse legen“ (nutzt `addPack`).
- Öffentlich vorerst nicht; eine spätere öffentliche Bibliothek bräuchte Freigabe und Moderation.

### P6 KI-Erstellung für Schüler (#1057, nach P4)

- Die Leitung gibt einen Teil ihres Kontingents an die Klasse (Menge je Mitglied und Woche); der Zähler liegt im `ClassRoom`.
- Für Schüler zunächst nur Themenfeld, kein Foto.
- Die Leitung kann es jederzeit abschalten.

## 5. Risiken

1. **Datenschutz:** Der Weg über den eigenen Schlüssel (P2) schickt Inhalte direkt an einen Anbieter, den die Lehrkraft gewählt hat; die Oberfläche muss das deutlich sagen. P4 und P6 brauchen die Zustimmung des Datenschutzbeauftragten (Kinder unter 16, Bilder aus dem Unterricht).
2. **Fehler der KI:** Karten können sachlich falsch sein. Gegenmittel: Pflicht-Prüfansicht, Feld „Quelle“ der Notiztypen, Lehrkraft verantwortet die Freigabe.
3. **Kosten:** Vor P4 messen; harte Obergrenze über das Monatsbudget.
4. **Umgehung:** Kontingente nie an Pässe binden (siehe Leitidee 4).

## 6. Reihenfolge

P1 und P2 sind unabhängig und sofort umsetzbar. Danach P3, dann P5. P4 erst nach Klärung des Datenschutzes, P6 erst nach P4.

## 7. Umsetzung (30.11.2026)

- **P1 (#1052):** Zeitfenster mit Tag und optionaler Uhrzeit („bis 8:00 am Tag der Arbeit“); `ClassPack.from/until`, Aktion `packWindow`, `lib/classPackWindow.ts`.
- **P2 (#1053):** „✨ Mit KI erzeugen“ im Lernen-Hub, Anthropic (`claude-haiku-5-5`, offizielles SDK), Google (`gemini-3.5-flash-lite`), OpenAI (`gpt-5-nano`), Modell überschreibbar. Schlüssel im Spielerpass, auf Wunsch Ende-zu-Ende verschlüsselt mitgenommen (Pass-Block `ki`). Speichern als **eigenes Anki-Paket** (Standard, für Klassen und Bibliothek) oder als Stapel der eigenen Sammlung.
- **P3 (#1054):** Foto als Vorlage, im Browser gedreht, verkleinert und ohne Metadaten neu kodiert (`lib/ai/aiImage.ts`). Nicht umgesetzt: das Foto als Medium ins Paket.
- **P5 (#1056):** Reiter „📚 Bibliothek“ in der Schule (`console/orgs/SchoolLibrary.tsx`, `lib/schoolLibrary.ts`); `OrgState.library`, `addLibraryPack`/`removeLibraryPack`, Aktionen `libraryAdd`/`libraryRemove`. Sehen und einstellen dürfen Lehrkraft, Leitung und Betreiber einer aktiven Schule; zurückziehen, wer eingestellt hat, oder die Leitung. Höchstens 200 Pakete je Schule.
- **P4 (#1055):** Route `/ki` im Worker (`handleAi`, `apps/server/src/index.ts`): `status` nennt die Wege (Lehrkraft einer Schule über `OrgRoom.aiAllowance`, Schüler über `ClassRoom.aiAllowance`) mit Verbrauch; `generate` baut den Auftrag selbst mit `learnPrompt`/`learnSchema` (jetzt in `packages/engine/src/anki/aiLearnGen.ts`, gemeinsam mit dem Browser), ruft Claude Haiku über das offizielle SDK und verbucht die Kosten. Budget und Grenzen in `packages/online/src/ai-quota.ts` und im Durable Object `AiBudget` (Migration v14): 5,50 $ ≈ 5 € im Monat, 20 Anfragen je Lehrkraft (Variablen `AI_BUDGET_USD_CENTS`, `AI_TEACHER_MONTHLY`). Im Fenster „✨ Mit KI erzeugen“ erscheint der Weg „Brett & Blatt – Schule …“ mit „Noch n von 20“, ohne eigenen Schlüssel als Vorgabe. Fotos nur für Lehrkräfte.
  - **Testbetrieb (1.12.2026):** `AI_ALLOWED_ORGS` beschränkt den Plattform-Schlüssel auf genannte Schul- und Klassencodes (z. B. Cornelius' Testschule), bis Auftragsverarbeitung und Datenschutz für alle geklärt sind.
- **P6 (#1057):** In der Klasse unter „Lernen“ stellt die Leitung „Anfragen je Schüler und Woche“ (Aus, 1–3; `ClassState.aiPerWeek`, `classAiAllowance`). Schüler sehen dann „✨ Karten mit KI erzeugen“ und im Fenster den Weg „Brett & Blatt – Klasse …“, nur mit Thema, ohne Foto. Abweichend vom Konzept zählen Schüleranfragen nicht gegen das Kontingent der Lehrkraft, sondern gegen die eigene Wochengrenze und das gemeinsame Monatsbudget.

## 8. Ausbau (Konzept 3.12.2026, noch nicht gebaut)

> „Die Lernkarten sollen abwechslungsreich den Stoff der Klassenarbeit abfragen und dafür verschiedene Kartenformate benutzen. Alles sollen legitime Anki Pakete sein […]. Am besten gibt es auch eine allgemeine Lernpakete Bibliothek […]. Dafür sollen Gemini und Claude Tokens bzw. kostenlose Modelle verwendet werden von Opencode.“ (Cornelius, 30.11.2026)

**Weg einer Lehrkraft nach dem Ausbau:** Thema, Stufe und KA-Termin eingeben, optional ein Foto → „Gemischt“ erzeugen → Prüfansicht → mit Zeitfenster bis zum KA-Tag in die Klasse → nach der Arbeit auf Wunsch in die Schul- oder öffentliche Bibliothek einreichen.

### P7 Gemischte Pakete (#1143)
- Heute liefert eine Erzeugung genau eine Lernart (`AiLearnKind` in `packages/engine/src/anki/aiLearnGen.ts`); Lückentext fehlt als KI-Lernart.
- Neu: Wahl „Gemischt“ mit Voreinstellung (etwa 40 % Quiz, 20 % Lückentext, 20 % Paare, 10 % Begriffe, 10 % Schätzfragen oder Ereignisse) und Reglern; ein Schema für gemischte Ausgabe, jede Karte geprüft gegen ihren Notiztyp, Dubletten über alle Formate entfernt.
- Stufen 1–5 gestreut. Bei Mathe Zahlenantworten nachrechnen, wo das geht, und Abweichungen in der Prüfansicht markieren.
- Das Ergebnis bleibt ein gewöhnliches Anki-Paket mit mehreren Notiztypen, das in Anki-Desktop läuft.

**Umgesetzt (3.12.2026):**
- Wahl „Gemischt“ (Voreinstellung) mit Anteil je Lernart; `learnJob`, `mixCounts`, `parseLearnAnswer` in `aiLearnGen.ts`, im Schema eine Liste je Format. Browser und Plattform-Weg (`/ki`) nutzen denselben Auftrag.
- Neue KI-Lernart Lückentext (Anki-Notiztyp „Lückentext“).
- Verworfen werden Karten ohne Lücke, Quizfragen mit gleichen Antworten und Dubletten über alle Formate.
- `aiLearnTools.ts`: Rechenfragen nachrechnen (nur wenn die Frage eine reine Rechnung ist), Formatwechsel ohne erfundene Inhalte (zu Paar, Lückentext oder Begriff), Karten als Stapel ablegen.
- Geprüft: `apps/web/test/aiMix.test.ts` (Rundlauf `.apkg`), Import eines Beispielpakets mit der Anki-Bibliothek (5 Formate, 5 Karten), Klickweg im Browser mit nachgestellter KI-Antwort.
- Offen: Der Klickweg lief ohne Content-Security-Policy, weil diese in der gebauten App die Anbieter sperrt (betrifft #1053). Der Plattform-Weg wurde nicht gegen einen laufenden Server geprüft.

### P8 Öffentliche Bibliothek mit Freigabe (#1144)
- Bisher galt: keine öffentliche Liste fremder Pakete (Urheberrecht, Kinderschutz; `anki-recherche.md` Abschnitt 7). Das bleibt Grundsatz; öffentlich wird ein Paket **nur nach Freigabe** durch den Betreiber.
- Einreichen mit Fach, Stufe, Thema, Spitzname als Urheberangabe und der Zusicherung, nur Eigenes unter CC BY-SA 4.0 zu teilen. `isBlockedText` als Vorprüfung, dann Prüfwarteschlange (Freigeben, Ablehnen mit Grund, Zurückziehen).
- Katalog im Lernen-Hub mit Suche, Filtern, Kartenvorschau, `.apkg`-Download, „In meine Sammlung“ und „In meine Klasse legen“.
- Freigegebene Pakete liegen getrennt von den verschlüsselten Klassenpaketen.

### P9 Automatik für die eigenen Klassen (#1145)
- Ein widerrufbarer **Werkzeug-Zugang**, den die Klassenleitung im Pass erzeugt (nur ausgewählte Klassen, nur Pakete einstellen und Zeitfenster setzen).
- Ein CLI-Befehl legt ein fertiges `.apkg` verschlüsselt in die Klasse und setzt das Zeitfenster bis zum KA-Tag.
- Außerhalb des Repos: ein Claude-Code-Skill im Vault nimmt den Stoff aus Stundennotizen und Projektplanung und den Termin aus dem Kalender und erzeugt einen Entwurf (P7). Cornelius prüft, dann lädt der Befehl hoch. Schülerdaten fließen auf diesem Weg nie.

### P10 Kostenlose Modelle und Budget (#1146)
- **Budget umgesetzt (3.12.2026):** `AI_DEFAULT_BUDGET_MICROS` = 11 US-Dollar ≈ 10 € (überschreibbar mit `AI_BUDGET_USD_CENTS`).
- **OpenCode Zen nicht eingebaut.** Prüfung am 3.12.2026:
  - Die Doku (`opencode.ai/docs/zen/`) sagt: „Free-tier chat models require OpenCode; use paid models or Go from other clients.“ Die kostenlosen Modelle dürfen also nicht aus Brett & Blatt heraus genutzt werden.
  - Aufrufe aus dem Browser gehen nicht: Die Vorabanfrage (CORS) an `opencode.ai/inference/openai/v1/chat/completions` antwortet mit 404.
  - Einige Gratis-Modelle dürfen Eingaben speichern und zum Training nutzen.
- Offen für Cornelius: Kostenlose Modelle ließen sich höchstens **in OpenCode selbst** auf dem eigenen Rechner nutzen (Teil der Automatik P9, nur eigener Unterrichtsstoff). In der App bleibt der günstige Weg der eigene Schlüssel bei Google oder Anthropic.

**Umgesetzt (3.12.2026):** Anleitung in [`../lernpaket-werkzeug.md`](../lernpaket-werkzeug.md).
- `ClassState.tools` (höchstens 3), Aktionen `toolAdd`/`toolRemove`; gespeichert wird nur der SHA-256 des Geheimnisses. Reine Logik in `classroom.ts`.
- Route `/werkzeug/klassen/<Code>` (`view`, `addPack`, `packWindow`) und `PUT …/paket/<Kennung>`, ohne `Origin`, mit `Authorization: Bearer`; Fehlversuche zählt `AttemptLimiter`. Nicht Teil des offenen Protokolls.
- `apps/cli/src/lernpaket.mjs`: `verbinden`, `liste`, `bauen`, `hochladen`, `fenster`.
- Geprüft: `apps/web/test/lernpaketWerkzeug.test.ts`, `apps/server/scripts/werkzeug.mjs` gegen den lokalen Server, Anlegen und Widerrufen im Browser.
- Offen: Der Skill im Vault ist nur als Vorlage beschrieben.

**Umgesetzt (3.12.2026, P8):**
- Reine Logik in `packages/online/src/public-library.ts`; Durable Object `PublicLibrary` (Migration v15); Dateien unverschlüsselt in R2 unter `bibliothek/`, höchstens 10 MB, höchstens 300 Pakete, 10 wartende je Schule.
- Einreichen dürfen Lehrkraft, Leitung und Betreiber einer aktiven Schule; Routen `/bibliothek` und `/betreiber/bibliothek` (`handlePublicLibrary`).
- Oberfläche: Lernen → Bibliothek (`ConsolePublicLibrary.tsx`), Prüfwarteschlange unter `#/betreiber` (`OperatorLibrary.tsx`).
- `isBlockedText`: Angaben mit unpassenden Wörtern werden abgelehnt; in den Karten markiert die Vorschau sie, entschieden wird von Hand.
- Geprüft: `apps/web/test/oeffentlicheBibliothek.test.ts`, `apps/server/scripts/bibliothek.mjs` (17 Prüfungen, lokaler Server), Klickweg im Browser.

**Reihenfolge:** P10 (klein) und P7 zuerst, weil sie jede Erzeugung verbessern. Danach P9 für die eigenen Klassen, zuletzt P8 (Moderation und Recht).
