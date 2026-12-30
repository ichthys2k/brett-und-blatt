# Was gerade Sache ist – Übergabe für alle Agenten

**Stand: 30.12.2026, mittags.** Diese Seite ist für jeden Agenten (Claude, Codex, Gemini, Cursor u. a.), der ohne Vorwissen ins Repo kommt. Sie sagt, woran gerade gebaut wird, was offen ist und wie gearbeitet wird. Regeln und Technik stehen nicht hier, sondern in [`CLAUDE.md`](../CLAUDE.md).

Wer den Stand wesentlich verändert (neues Hauptvorhaben, Entscheidung, erledigter offener Punkt), ändert diese Seite im selben PR und setzt das Datum neu. Kurz halten: Einzelheiten gehören in die Pläne unter `docs/spiele/`, der Verlauf in die Chronik.

## In fünf Minuten

1. `git fetch`, eigenen Zweig von `origin/main` anlegen. `main` bewegt sich oft mehrmals am Tag.
2. [`CLAUDE.md`](../CLAUDE.md) lesen (Regeln, Werkzeuge, Technik), dann den Plan zu deiner Aufgabe unter [`docs/spiele/`](spiele/README.md).
3. Aufgaben: [GitHub Issues](https://github.com/ichthys2k/brett-und-blatt/issues). Ein klarer Auftrag von Cornelius geht vor, sonst nur `status: Ready`.
4. Nachsehen, ob jemand gleichzeitig an denselben Dateien arbeitet: offene PRs (`gh pr list`), 🔒-Kommentare am Issue, die letzten Einträge in [`docs/chronik/`](chronik/README.md).
5. Nie selbst nach `main`, außer Cornelius sagt „deploy“.

## Wo welche Wahrheit steht

| Frage | Quelle |
|---|---|
| Was darf ich, was nicht? | `CLAUDE.md` |
| Was ist gerade eingeschaltet? | `FREIGABEN` in `apps/server/wrangler.jsonc`, Bedeutung je Schalter in `packages/online/src/features.ts` |
| Was wurde wann gebaut? | `docs/chronik/` (neu) und [`docs/CHRONIK.md`](CHRONIK.md) (älter) |
| Wie funktioniert ein Teil? | `docs/spiele/<name>.md`, Übersicht im [README](spiele/README.md) |
| Was ist zu tun? | GitHub Issues (`status:`-Labels) |

Widersprechen sich Doku und Code, gilt der Code. Korrigiere dann die Doku.

## Laufende Arbeit

**Hauptvorhaben seit dem 28.12.: das Aufbauspiel in der offenen Welt** (Mutschelbach, Issue #2577). Kinder graben und fällen von Hand, bauen daraus eine Fabrik, verlegen Bahnen und handeln mit Fernländern. Cornelius' Ziel ist, mit Freunden und Verwandten gemeinsam in der Open World eine Fabrik zu bauen.

- Entschieden: Die Fabrik kann **überall** in der Welt begonnen werden. Gruppen fallen weg; stattdessen gibt es **einen gemeinsamen Stand je Stadt** ([`stadtwelt.md`](spiele/stadtwelt.md), Schalter `stadtwelt` an) und private Welten mit Freunden ([Text](datenschutz-freundeswelt.md), Schalter `freundeswelt` an).
- Gruppen: abgeschaltet, noch nicht gelöscht. Das Löschen ist beschlossen und endgültig; vorher wird gezählt (`scripts/gruppen-zaehlen.mjs`) und Cornelius die Zahl genannt, ein geänderter Datenschutztext braucht sein Ja. Alleinspiel, Klassen und Klassenstädte bleiben unberührt.
- Pläne: [`fabrik.md`](spiele/fabrik.md), [`graben.md`](spiele/graben.md), [`werkort.md`](spiele/werkort.md), [`bahnplanung.md`](spiele/bahnplanung.md), [`gelaende-vertrag.md`](spiele/gelaende-vertrag.md), [`anliegen.md`](spiele/anliegen.md).

**Daneben** (Stand 30.12.): Leistung auf schwachen Geräten (Kindle, iPad), Quests in der Welt, Vorleser (vorgelesene Texte, Aufnahmen auf Cornelius' Desktop), Greifenreisen und Reitpferde.

**Größe der Warteliste:** viele Issues stehen auf `status: Review` (über 100). Sie warten auf Cornelius' Prüfung und sind keine Arbeitsaufträge.

## Offen bei Cornelius

Nicht selbst entscheiden, sondern fragen, sobald deine Arbeit daran hängt:

- Wird die Fabrik ab dem 3.1. ohne Testlink für alle sichtbar?
- Öffentliche Stadt: Darf fremd Gegrabenes zugeschüttet werden? Gibt es ein Tagesmaß?
- Gemeinsame Stadt: noch nicht mit einer ganzen Klasse oder 30 echten Geräten geprüft.
- Bildraten und Bedienung auf echten Geräten (Kindle, iPad, Controller) sind für viele neue Teile nicht geprüft.

## So wird gearbeitet

Ergänzt die Regeln in `CLAUDE.md` um Cornelius' Arbeitsweise.

- **Selbstständig weiterarbeiten.** Umkehrbares einfach tun und sagen, was getan wurde. Rückfragen nur, wenn die Entscheidung wirklich seine ist, dann als anklickbare Auswahl mit Empfehlung, auf Deutsch.
- **Immer eigens fragen:** Datenschutztexte und -schalter, Änderungen oder Löschen von Spiel- und Lernständen, Bauten der Kinder, alles Unumkehrbare.
- **Freigaben gelten nur für das Genannte.** Ein „deploy“ oder eine Nachtfreigabe aus einer früheren Sitzung gilt nicht für deine.
- **Günstige Modelle** für Routine und mechanische Arbeit, teure nur für Schwieriges.
- **Wenige, fertige PRs.** Je Aufgabe ein Zweig und ein PR; vor dem Hochladen `main` einmischen (kein Rebase, kein Force-Push). Nach `main` wird nacheinander gemergt, nie mehrere Läufe durcheinander. Laufen mehrere Agenten, übernimmt das Mergen nur einer.
- **Auswahl von Bildern, Klängen, Modellen** als eine Seite vorlegen, auf der man ansehen, anhören und wählen kann. Nichts Neues einbauen, bevor er gewählt hat.

## Entscheidungen, die man aus dem Code nicht errät

- Gewöhnliche Klicks in der Oberfläche machen **keinen Ton**.
- In 3D drehen **nie** die Tasten Q und E die Ansicht.
- In allen Welten spielt man den **eigenen Avatar**.
- Alles zwischen Spielenden (Tausch usw.) nur **per Einladung**, unter Freunden oder in privaten Räumen.
- **Gewaltfrei** (Schneebälle statt Waffen). Es darf Gewinner, Verlierer und Ranglisten geben.
- Lernstoff zu NS-Zeit, Shoah und Nahost kommt in **kein Wettspiel um Punkte** (`spielform::ruhig`, [`fach-pakete-bauen.md`](spiele/fach-pakete-bauen.md)).
- Die Zielgruppe sind Kinder ab der Grundschule bis etwa Klasse 7: Bedienung mit wenig Text, aber nicht „babyhaft“.

## Stolpersteine

- `apps/web/test/groupLive.test.ts` und `cityLive.test.ts` werden ohne `GRUPPEN_SERVER` bzw. `STADT_SERVER` **still übersprungen**. Wer an Fabrik, Stadt oder Baukosten ändert, lässt sie gegen den lokalen Server laufen.
- Ein neuer Fabrik-Zug (`FactoryMove`) braucht auch Rechte in `packages/fabrik-gelaende/src/shared/city.ts` und einen Eintrag in `shared/chronicle.ts`; gemeinsames Rechnen geändert heißt `CITY_RULES` erhöhen.
- Braucht ein Code-PR neue Klänge, muss der PR im Klang-Repo zuerst gemergt sein.
- Die offene Welt liegt unter `#/welt/mutschelbach`.
- Veröffentlicht wird nicht beim Merge, sondern zu den Terminen oder per Knopf (siehe `CLAUDE.md`). Ein Lauf dauert 30 bis 45 Minuten.
- Die Action `projekt-abgleich.yml` schlägt am 30.12. wiederholt fehl; verlass dich beim Status auf die Labels, nicht auf das Projekt-Board.
