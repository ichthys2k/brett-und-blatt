# Eine gemeinsame Welt je Stadt

Schritte F4 und F5 im Masterplan (#2577). Entschieden von Cornelius am 29.12.2026: Statt vieler Gruppen gibt es je Stadt einen Stand, an dem alle graben und bauen. **Stand: Der Server rechnet Boden und Fabrik mit, schreibt Protokoll und nimmt zurück (Schalter `stadtwelt`, seit 30.12.2026 an). Die Leitung einer Klasse sieht im Reiter „Leitung“ nach, nimmt zurück und sperrt. Gespielt wird unter `#/welt/mutschelbach?stadtwelt=offen` bzw. `?stadtwelt=<Klassencode>`; solange der Schalter aus ist, steht dort nur ein Hinweis.** Den Datenschutztext (`docs/datenschutz-stadtwelt.md`) und das Einschalten hat er am 30.12.2026 freigegeben.

## Wer darf was

| | Klassenstadt | Öffentliche Stadt (Experiment) | Private Welt mit Freunden |
|---|---|---|---|
| Bauen und graben | alle in der Klasse | alle, überall | alle Eingeladenen |
| Abreißen | alle, alles | nur, wer es gebaut hat | alle, alles |
| Material aus dem Baulager | alle, ein gemeinsamer Topf | nur, was man selbst abgeladen hat | alle, ein gemeinsamer Topf |
| Zurücknehmen | Lehrkraft und Mitleitung | Betreiber | Leitung |
| Bausperre auf Zeit | Lehrkraft und Mitleitung | Betreiber | Leitung |

Das Baulager hat Cornelius am 29.12.2026 für Klasse und öffentliche Stadt so entschieden; für die private Welt ist es wie in der Klasse angenommen. In der öffentlichen Stadt führt das Lager deshalb einen Bestand je Person (`packages/fabrik-gelaende/src/shares.ts`).

Offen (Cornelius): ob fremd Gegrabenes in der öffentlichen Stadt zugeschüttet werden darf, Tagesmaß in der öffentlichen Stadt.

## Der Server rechnet mit

Bei den Gruppen ordnet der Server nur die Handgriffe, ein Gerät rechnet und schickt den Stand. Unter Fremden reicht das nicht: Ein verändertes Gerät könnte einen beliebigen Stand hochladen. Deshalb:

1. Die gemeinsame Reihe (`packages/werkort/src/live/`) bleibt, die Geräte rechnen weiter selbst mit.
2. Der Server rechnet jeden Schlag mit (`CityRoom` in `packages/werkort/src/live/city.ts`, Boden: `packages/graben/src/city.ts`, Fabrik dazu: `packages/fabrik-gelaende/src/cityWorld.ts`) und sichert etwa einmal je Minute sowie, sobald die Letzten gehen. Handgriffe schreibt er auf, bevor er sie verschickt; nach einem Absturz rechnet er sie nach. Geräte vergleichen nur den Fingerabdruck (`cityPrint`: ein Teil für alle, ein Teil je Gerät).
3. Rechte prüfen dieselben Regeln, die auch das Gerät anwendet. Ein verändertes Gerät kann sich damit nur selbst täuschen.

**Gemessen (29.12.2026, Rechner in der Cloud, nicht Cloudflare):** Eine Minute mit 30 Kindern, die alle ohne Pause graben, und der Beispielfabrik nachzuspielen dauert 230 bis 350 ms, laden 15 ms, sichern 10 bis 20 ms. Ohne Testumgebung in Node belegen Programm, Gelände der ganzen Welt und Beispielfabrik zusammen rund 30 MB (gemessen nach dem Aufräumen des Speichers; Spitzen dazwischen nicht gemessen), der Start dauert rund 2 s. Ein Durable Object hat 128 MB. 
**Am lokalen Server (workerd, 29.12.2026, nur Boden):** 30 Geräte mit je vier Handgriffen in der Sekunde, 40 Sekunden lang: Der eigene Handgriff war nach 0,1 s zurück (Median), nie später als 0,21 s, keine Verbindung ging verloren. Der Server brauchte rund 4 % eines Rechenkerns, jedes Gerät empfing rund 18 KB je Sekunde. Das Erzeugen der Welt beim ersten Besuch dauerte rund 2 s und hielt solange auch andere Räume im selben Prozess an; der Speicher des Prozesses wuchs dabei um rund 55 MB. 
**Mit Fabrik (30.12.2026, gleicher Aufbau, Graben und Bahnbau gemischt):** Median 0,11 s, höchstens 0,21 s, rund 4,5 % eines Rechenkerns, 18 KB je Sekunde und Gerät, keine Abbrüche. Laden dauerte 0,8 s, eine Rücknahme 24 ms. Auf Cloudflare ist nichts gemessen.
**Große Fabrik (30.12.2026, gleicher Aufbau):** zehn Bauplätze mit der vollen Probefabrik (348 Häuser, 4.071 Bahnfelder) und weiteren Produktionsketten, Stand 413 KB, 30 Geräte mit je vier Handgriffen in der Sekunde: Median 0,12 s, 95 % unter 0,21 s, höchstens 0,41 s (während der Server sichert), rund 8 % eines Rechenkerns samt Entwicklungsserver, 18 KB je Sekunde und Gerät, keine Abbrüche. Ein Schlag rechnet 1 ms (vorher 2), eine Sicherung rund 25 ms (vorher 60, am 30.12. abends verkürzt); auf den Geräten hält das Sichern das Bild rund 7 statt 30 ms an (am Rechner; iPads sind langsamer und ungemessen), weil `storeWorks` den geladenen Stand nicht mehr jedes Mal neu liest; bei so vielen Handgriffen wird alle 12 s gesichert. Kommen alle 30 auf einmal, sind sie nach 2,0 s bereit (vorher 3,5 s), beim zweiten Mal nach 0,8 s (vorher 2,3 s): Der Server hält die Stadt nach dem Laden 20 s im Speicher (`KEEP_MS`), statt sie für jedes Kind neu aufzubauen. In der privaten Welt läuft dasselbe mit höchstens acht Personen.

## Anschluss

- **Adressen:** `/stadtwelt/offen` und `/stadtwelt/klasse/<Code>`, mit `/runde` als WebSocket; Durable Object `CityWork` (`apps/server/src/stadtwelt.ts`), Client `apps/web/src/lib/cityWork.ts`, Welt `apps/web/src/console/stadtwelt/CityWorld.tsx`. Die Klassenseite verlinkt sie bei eingeschaltetem Schalter („Gemeinsam graben und bauen“).
- **Gewöhnlicher Besuch:** Klassenstadt und öffentliche Stadt zeigen den gemeinsamen Stand zum Ansehen (`useCityView.ts`, `cityScene.tsx`; in der Bühne `gebaut` und `DugLand.tsx`). Der Server gibt über die Aktion `look` den zuletzt gesicherten Stand heraus (`shownEntries`: ohne Beutel, Kürzel und Anteile am Lager), in der Klasse nur Mitgliedern; er rechnet dafür nichts und merkt sich nicht, wer zusieht. Die Seite fragt alle zwei Minuten nach und baut nur neu, wenn sich etwas Sichtbares geändert hat (`looksChanged`). Die Fabrik läuft auf dem Gerät von diesem Stand aus weiter, nur fürs Auge; gesichert wird davon nichts. Zu sehen ist es bis zu etwa drei Minuten später; in VR fehlt die Fabrik wie überall. „Hier mitbauen“ im Weltmenü unter „Mitmachen“ führt hinein.
- **Wer ist wer:** In der Klasse zählt die Mitgliedschaft, öffentlich ein zufälliger Schlüssel des Passes. Im Stand und im Protokoll steht nur ein Kürzel aus acht Zeichen; Namen holt der Server in der Klasse beim Nachsehen, öffentlich merkt er sich den selbst gewählten. Weil sich zu einem so kurzen Kürzel ein passender Schlüssel ausrechnen ließe, vergleicht er immer den ganzen Prüfwert.
- **Ersatznummern:** Geräte bekommen je Verbindung Ersatznummern für alle Personen, auch für die eigene (`Numbers` in `packages/werkort/src/live/numbers.ts`). Übersetzt wird beim Verschicken: geladener Stand, Handgriffe, Online-Liste, Begrüßung, Fingerabdruck. Die Gerätekennung anderer entfällt. In der Ablage (Stand, Reihe, Protokoll) stehen weiter die Kürzel. Die Nummern liegen nur im Arbeitsspeicher; nach einem kurzen Abbruch gelten sie weiter, kennt der Server sie nicht mehr (Feld `view`), lädt das Gerät den Stand neu, und Unterwegsiges kommt danach an. Geräte schicken nie einen Stand zurück und nennen in Handgriffen niemanden.
- **Ordnung:** Das Rechnen hängt nicht vom Wert der Kürzel ab, nur die Ordnung im gespeicherten Text (Beutel, Erbauer, Anteile am Lager). `renamedEntries` ordnet deshalb nach den Ersatznummern neu. Wer im Stand etwas Neues je Person ablegt, trägt es dort und in `WHOSE` ein (`packages/werkort/src/save.ts`).
- **Fassung:** `CITY_RULES` in `packages/fabrik-gelaende/src/stadt.ts` erhöhen, sobald sich am gemeinsamen Rechnen etwas ändert. Geräte mit einer anderen Fassung müssen neu laden. Der Server rechnet mit der neuen Stadt; mit `stadt=alt` endet die Fassung auf `-alt`, und es gibt keine Leitung.
- **Unveränderte Welt:** Der Server kennt keine Änderungen aus dem Welt-Editor. Die Geräte rechnen den Boden deshalb aus der unveränderten Welt (`holeUrWelt`). Unter Editor-Bauten lässt sich dadurch graben, obwohl sie dort stehen.
- **Geräte** bauen ihren Stand mit `citySite` (`packages/fabrik-gelaende/src/cityDevice.ts`); er kann dasselbe wie der Stand einer Gruppe (`SharedSite`).
- **Gesperrte** sehen weiter zu und lesen, bis wann; ihre Handgriffe zählen, bewirken aber nichts.
- **Öffentlich** liegt der Schlüssel je Pass auf dem Gerät (`cityKey` in `apps/web/src/lib/worksiteStore.ts`). Im Weltmenü unter „Einstellungen“ löscht „Beutel und Namen löschen“ die eigenen Angaben am Server, ebenso das Entfernen des Passes; ohne Netz wird es nachgeholt (`minePurge.ts`).
- **Verlassen:** Wer aus der Klasse geht, verschwindet sofort samt Beutel; löst sich die Klasse auf, wird der ganze Stand gelöscht. Ein täglicher Wecker holt nach, was dabei scheiterte.

## Private Welt mit Freunden

- **Zugehörigkeit:** `packages/werkort/src/friends.ts` (rein), gespeichert im selben Durable Object wie der Stand (`freunde:<Kennung>`, Zeile `kreis`). Jede Person weist sich mit einem Schlüssel ihres Passes aus; die Kennung vergibt der Server. Die Mitgliederliste führt eigene Nummern (`memberNumber`), die weder in den Handgriffen noch im Protokoll vorkommen. Nur die Protokollansicht der Leitung nennt die Kürzel, zum Zurücknehmen und Sperren. Fremde bekommen dieselbe Antwort, ob es die Welt gibt oder nicht.
- **Leitung:** Wer die Welt anlegt, leitet sie, kann das weitergeben; geht die Person, übernimmt, wer am längsten dabei ist. Nur die Leitung lädt ein (Link für 24 Stunden, ein neuer ersetzt ihn), nimmt heraus, nimmt zurück, sperrt und entfernt Bauplätze. Wechselt die Leitung oder wird jemand herausgenommen, gilt der alte Link nicht mehr.
- **Grenzen:** höchstens acht Personen. Nach 400 Tagen ohne Besuch oder mit der letzten Person verschwindet die Welt.
- **Sich sehen:** Die Freunde treffen sich in einem privaten Raum der Stadt; seinen Code merkt sich das Durable Object nur im Arbeitsspeicher (`meet`).
- **Seite:** `#/freundeswelten`, verlinkt unter „Meine Leute“, sobald der Schalter an ist. Gespielt wird unter `?stadtwelt=freunde-<Kennung>`.
- **Zurückspulen** durch den Betreiber gibt es hier nicht: Es brächte auch herausgenommene Personen zurück.

## Nur Eigenes (öffentlich)

- Geprüft wird beim Anwenden in `CitySite` (`packages/fabrik-gelaende/src/shared/city.ts`), am Server und auf jedem Gerät gleich.
- Fremdes abreißen, drehen oder umstellen geht nicht. Eine Linie beginnt nur an einem eigenen Lager; ihr Ziel darf fremd sein. Dasselbe gilt für die eigene Bahn (`&bahn=1`, höchstens vier Gleise je Stadt); die Leitung nimmt Gleis und Zug zusammen zurück.
- Ein Großprojekt (`?grossprojekt=1`, `docs/spiele/fabrik.md`) beliefern alle, jede Person mit Eigenem; abbauen kann es nur, wer es eröffnet hat.
- Werkbank und Ofen räumt nur weg oder leert, wer sie gebaut hat.
- Für den Bau zählt nur Material, das man selbst abgeladen hat.
- Wer geht, dessen Kürzel verschwindet; Bauten bleiben stehen, und ändern kann sie dann nur noch die Leitung.
- In der Klasse merkt sich der Stand niemanden, das Protokoll schon.

## Protokoll und Rückgängig

- **Mitschreiben** tut nur der Server; der Stand der Geräte hängt nicht davon ab.
- **Eintrag:** Person, Zeit, Feld (32 × 32 m), geänderte Stellen mit Wert davor und danach. Handgriffe einer Person im selben Feld binnen einer Minute werden ein Eintrag, auch wenn andere anderswo dazwischenkommen; hat jemand inzwischen dieselbe Stelle geändert, beginnt ein neuer. 30 Kinder, die eine Minute graben, ergeben so rund 30 Einträge statt 7.200.
- **Ablage:** Im Speicher steht nur die letzte Minute (`Journal.take`), Älteres liegt zeilenweise in der Datenbank des Raums und wird zusammen mit dem Stand gesichert.
- **Rücknahme** geht als Handgriff `restore` durch die gemeinsame Reihe. Er gilt nur vom Absender `leitung`, den allein der Server setzt.
- **Bleibt außen vor:** Unter einem Bau wird nichts zurückgesetzt. Gefällte Bäume wachsen von selbst nach. Beutel ändern sich nicht: Wer Erde mitgenommen hat, behält sie. Auch an der Fabrik kostet und bringt eine Rücknahme kein Material; zurückgeholte Lager sind leer, ein Ofen mit Inhalt bleibt stehen.
- **Grenzen:** Ebnen und Halden der Fabrik lassen sich nicht zurücknehmen. Je Stadt gibt es höchstens 24 Bauplätze und vier Gleise. Höchstens drei leere Bauplätze sind gleichzeitig offen, und wer schon auf sechs Plätzen eigene Häuser hat, legt keinen neuen an (`mayFound` in `shared/city.ts`; wer einen Platz angelegt hat, wird nicht gemerkt). Die Leitung schafft Platz: Bauplätze entfernt sie (nächster Abschnitt), Gleise gehen mit „Zurücknehmen“ weg.
- **Zurücknehmen** nach Person, Zeitraum und Feldern. Zurück geht nur, was noch so dasteht, wie die Person es hinterlassen hat. Hat danach jemand anders dort gebaut, bleibt dessen Arbeit; die Leitung sieht, wie viele Stellen das sind, bevor sie bestätigt.
- **Gebiet:** Jedes veränderte Feld zählt zu dem bekannten Ort, der ihm am nächsten liegt (`cityAreas` in `packages/fabrik-gelaende/src/stadt.ts`). Die Leitung wählt in der Ansicht einen Ort; Liste, Vorschau und Zurücknehmen meinen dann nur ihn (`place` in der Anfrage).
- Die Rücknahme steht selbst im Protokoll und lässt sich zurücknehmen.
- **Ansicht:** `apps/web/src/console/stadtwelt/CityLead.tsx`, Texte und Aufrufe in `apps/web/src/lib/cityLead.ts`. Als Ort steht dort der bekannte Ort, der dem am meisten geänderten Feld am nächsten liegt (`placeName`). Gesperrte stehen immer in der Liste. Nachsehen legt keine Stadt an.
- **Frist:** 30 Tage, wie an der Baustelle der Stadt, höchstens 20.000 Einträge.
- **Rutschen** zählt zu dem Stich, der es ausgelöst hat.
- **Ganze Stadt zurück:** Dafür gibt es schon das Zurückspulen durch den Betreiber (`apps/server/src/rewind.ts`, bis 30 Tage). Die Baustelle legt zusätzlich eigene Sicherungen an; ob die Stadtwelt sie braucht, zeigt die Größe des Stands.

## Bauplätze entfernen

Entschieden von Cornelius am 30.12.2026: Alle dürfen weiter Plätze anlegen, die Leitung (öffentlich der Betreiber) kann einen samt Bauten wegnehmen.

- **Kein Zug der Reihe:** Züge nennen einen Platz über seine Nummer, und die späteren rücken auf. `withoutPlot` (`packages/fabrik-gelaende/src/save.ts`) ändert deshalb den gesicherten Stand; `CityRoom.edit` sichert vorher alles, legt den neuen Stand ab und schließt die Leitungen. Die Geräte laden von selbst neu (Nachricht `again`, Feld `cut` beim Ankommen).
- **Weg sind** Häuser, Bahnen, Lagerbestand, Linien und Gleise von und zu dem Platz, auch was darauf gerade unterwegs ist. Der Boden wird wieder wie vor dem Anlegen. Zurücknehmen geht nicht; das sagt die Rückfrage.
- **Unterwegsiges** von Geräten, die noch mit dem alten Stand rechnen, verfällt: Es träfe womöglich den falschen Platz.
- **Protokoll:** Einträge zu dem Platz fallen weg, denn auf derselben Kachel bekäme ein neuer dieselbe Kennung.
- Hang und Talplatz gehören zur Stadt und lassen sich nicht entfernen.
- Der Boden der Fabrikplätze (`fabrik-…`) gehört allein der Fabrik (`cityDigPlace`, `WorkPlace.foreign`): Von Hand wird dort nicht gegraben, Geländeaufträge reichen über die Naht hinein, wie beim Spiel allein. Zwei Böden für denselben Platz gingen beim Sichern verloren.

## Melden (öffentlich)

- Im Weltmenü unter „Einstellungen“ steht „Bauwerk hier melden“. Es gilt für alles an dieser Stelle, auch für gegrabene Schrift, und nimmt nichts weg: Das Bauwerk bleibt, bis der Betreiber nachgesehen hat (Entscheidung von Cornelius am 30.12.2026).
- Abgelegt werden nur Feld (32 × 32 m), Zahl und Zeitpunkt der letzten Meldung, **nicht, wer meldet**. Gegen Hochtreiben merkt sich der Server das nur im Arbeitsspeicher: je Person ein Feld einmal und höchstens zehn Felder am Tag. Höchstens 200 Felder, nach 30 Tagen ohne neue Meldung verschwinden sie.
- Auf `#/betreiber` stehen die gemeldeten Stellen mit „Hingehen“ (`&feld=<x>,<z>`), „Wer hat hier gebaut?“ (das Feld samt Nachbarn, 30 Tage) und „Erledigt“. Eine Benachrichtigung gibt es nicht.

## Schritte

- [x] Protokoll und Rücknahme als reine Regeln, mit Zufallsproben
- [x] Speicher und Zeit in Node gemessen
- [x] Boden im Durable Object am lokalen Server gemessen
- [x] Dasselbe mit Fabrik
- [x] Graben schreibt ins Protokoll; Rücknahme als Handgriff in der Reihe
- [x] Werkbank, Ofen und Fabrik schreiben ins Protokoll und lassen sich zurücknehmen
- [x] Server rechnet mit, schreibt mit und sichert selbst; höchstens 16 Millionen Zeichen je Stadt
- [x] Zugang über Klasse und öffentliche Stadt, hinter dem Schalter `stadtwelt`
- [x] Private Welt mit Freunden gebaut, Schalter `freundeswelt` an
- [x] Ja zum Datenschutztext der privaten Welt (`docs/datenschutz-freundeswelt.md`) und zum Einschalten (30.12.2026)
- [x] Öffentliche Stadt: nur Eigenes abreißen, nur eigenes Material
- [x] Bauen und Graben der Stadt in der Oberfläche; Anzeige des eigenen Materials; mit drei Browsern am lokalen Server geprüft
- [ ] Auf echten Geräten prüfen
- [x] Der gewöhnliche Besuch der Klassenstadt und der öffentlichen Stadt zeigt den gemeinsamen Stand
- [x] Bauplätze: Die Leitung kann einen Platz samt Bauten entfernen
- [x] Öffentliche Stadt: Bauwerke melden, Liste für den Betreiber
- [x] Ansicht für die Leitung einer Klasse: wer, wann, wo; Vorschau, Zurücknehmen, Bausperre für einen Tag
- [x] Dieselbe Ansicht für den Betreiber der öffentlichen Stadt auf `#/betreiber`, mit dem Betreiber-Schlüssel
- [x] Auswahl nach Gebiet in der Ansicht: der bekannte Ort, der einem veränderten Feld am nächsten liegt (`cityAreas`)
- [x] Last mit 30 Geräten am lokalen Server (Boden, kleine und große Fabrik)
- [x] Ja zum Datenschutztext (Cornelius, 30.12.2026, für Klassen und öffentliche Stadt)
- [x] Ja zum Einschalten von `stadtwelt` für Klassen und öffentlich (Cornelius, 30.12.2026); der Text steht wortgleich auf der Datenschutzseite
- [x] Gelegte Schrift in der öffentlichen Stadt: erlaubt, mit Melden-Knopf (Cornelius, 30.12.2026)
- [x] Keine neuen Gruppen, alte Links führen zu einer Erklärung (`apps/web/src/console/gruppen/GroupsGone.tsx`)
- [x] Bestehende Gruppen gelöscht (Cornelius, 30.12.2026): Migration `v25` in `apps/server/wrangler.jsonc`

## Geländeaufträge (Paket G6, 31.12.2026)

In Klassenstädten gehören Geländeaufträge seit dem 1.1.2027 dazu (Entscheidung Cornelius); in der öffentlichen Stadt nur unter `?stadtwelt=offen&auftrag=1` (unverlinkt), nicht in Welten mit Freunden.

- Ins Netz geht nur die Form (zwei Ecken, Art, Höhe); Sollpunkte rechnet jedes Gerät und der Server selbst.
- Klassenstadt: Alle dürfen anhalten, umstellen, abbrechen. Öffentlich: nur die Person selbst, höchstens vier offene Aufträge je Person.
- Angelegte und abgebrochene Aufträge stehen im Protokoll. „Zurücknehmen“ bricht sie ab; ein abgebrochener kommt nicht wieder.
- Fertig, verlassen oder vergessen: Die Kennung am Auftrag wird gelöscht; öffentlich fällt ein offener Auftrag beim Vergessen ganz weg.
- Nur im schon erschlossenen Gelände (Grabgebiete). Offenes Land geht in der Stadt erst auf, wenn Protokoll und Rücknahme es kennen.
- **Arbeiter:** Jede Sekunde tun vier Arbeiter je einen Handgriff, am dringendsten Auftrag zuerst und an keinem mehr, als dort eingestellt sind (`labour` in `packages/graben/src/live.ts`), solange jemand in der Stadt ist; auf Bauplätzen der Fabrik nicht. Der Handgriff hängt nur am gemeinsamen Stand, deshalb rechnen Server und Geräte dasselbe und es wird nichts zusätzlich gesichert. Ins Protokoll kommt die Änderung unter der Kennung am Auftrag, so sagt es der Datenschutztext. Sie haben keine Eisenhacke (festes Erz bleibt liegen), tragen nichts ins Lager. Als Figuren stehen sie dort, wo sie zuletzt zugepackt haben (`LiveDigWork.crew`, nur Anzeige, `apps/web/src/console/stadtwelt/CrewFigures.tsx`). Die Auftragsliste sagt in der Stadt, warum es hakt (Kippe, Erde, zu hart) und liest dafür nur (`peekOrderState`): Zwischen den Takten darf ein Gerät nichts am Stand rechnen.

## Baustellen mit Anlieferung (Träger P6, 31.12.2026)

Schalter `stadt-anlieferung`, **in Produktion an seit 1.1.2027**. Er zählt nur in dem Augenblick, in dem eine Stadt oder private Welt neu angelegt wird (`firstCity` in `stadt.ts`, gelesen in `apps/server/src/stadtwelt.ts`); danach steht `anlieferung` im Stand und gilt auch weiter, wenn der Schalter wieder ausgeht. Bestehende Städte, auch die öffentliche, bleiben ohne Baustellen. Die Testliste `FREIGABEN_TEST` schaltet ihn nicht ein. Regeln der Baustellen: [`fabrik.md`](fabrik.md).

- **Klasse und private Welt:** Alle dürfen jede Baustelle vorziehen und abbrechen, geholt wird aus dem gemeinsamen Vorrat. Im Stand steht nicht, wer sie gesetzt hat.
- **Öffentlich:** Vorziehen und abbrechen darf nur, wer gesetzt hat; dafür steht die Kennung an der Baustelle (`owner`). Träger holen nur aus dem Anteil am Baulager und den Lagern dieser Person (`quellenVon` in `baustellen.ts`), Abgebrochenes geht in ihren Anteil zurück. Höchstens zwölf offene Baustellen je Person (`MAX_SITES_EACH`, Startwert), denn sie sperren Felder, ohne schon etwas zu kosten. Träger und Lasttiere gehören niemandem.
- **Wer geht** (öffentlich): Offene Baustellen verschwinden samt Material, fertige Häuser bleiben ohne Kennung.
- **Protokoll:** In Städten mit Anlieferung heißt der Schlüssel eines Hauses nach der Stelle (`stelle:<Werkort>:<Feld>`), sein Wert ist für Baustelle und fertiges Haus derselbe. So nimmt die Leitung ein Haus auch dann zurück, wenn es erst nach dem Setzen fertig wurde, ohne dass der Stand die Person nennt. Hinter `#` steht beim fertigen Haus die Nummer, unter der es zurückkommt; beim Vergleichen zählt sie nicht (`planRevert`).
- **Zurücknehmen:** Eine offene Baustelle wird abgebrochen. Eine abgebrochene kommt in Klasse und privater Welt als neue Baustelle zurück; öffentlich nicht, weil niemand mehr weiß, wer sie beliefert.
- **Unverändert:** Gleise kosten in Städten und privaten Welten ohne den Schalter `stadt-gleisplan` kein Material, und Geländeaufträge arbeitet dort niemand ab.
- **Vor dem Einschalten:** Datenschutztext klären (Kennung an der Baustelle, Verschwinden beim Löschen).

## Gleise planen (Bahn B8, 31.12.2026)

Schalter `stadt-gleisplan`, **in Produktion an seit 1.1.2027**, nur global und auf keiner Testliste. Gilt in Klassenstädten, der öffentlichen Stadt und privaten Welten (Entscheidung „Gilt überall“, 31.12.2026). Anders als bei `stadt-anlieferung` zählt er bei jedem Öffnen, also auch in bestehenden Ständen. Private Welten verhalten sich wie die Klassenstadt: keine Kennung an der Planung, alle dürfen bauen und verwerfen; das Protokoll mit Kennung sieht dort, wer die Welt leitet.

- **Züge:** `railPlan` (planen, mit `instead` eine ersetzen), `railDrop` (verwerfen), `railBuild` (bauen), Regeln in `packages/fabrik-gelaende/src/shared/plannedRails.ts`. Aus: Der Server nimmt sie nicht an, und auch „Zurücknehmen“ legt keine Planung an. An: Er nimmt dafür den alten Zug `rail` nicht mehr an, sonst käme man am Preis vorbei.
- **Stand:** ein neuer, nur bei Bedarf vorhandener Eintrag `gleisplaene` neben `gleise` (`railPlans.ts`), keine neue Speicherfassung. Unlesbares fällt weg, bestelltes Material kommt dann ins Baulager. Eine ältere Fassung des Servers übergeht den Eintrag und verlöre die offenen Planungen beim Sichern.
- **Preis:** Der Server vermisst die Strecke und schreibt den Preis selbst in den Zug (`FactoryCity.stamped`, `CityWorld.stamped` in `packages/werkort`); was ein Gerät einträgt, gilt nicht. Neben den Bauplätzen kommt der Boden aus der Landschaft, die Browser verschieden runden, darum rechnen die Geräte den Preis nur zur Anzeige. Lässt sich die Strecke nicht bauen, lehnen alle ab. Je Person vermisst er höchstens alle fünf Sekunden; die längste Strecke (6 km) braucht am Rechner rund eine Sekunde.
- **Material:** Mit Anlieferung bringen es die Träger ans Lager am Anfang, danach liegt das Gleis. Ohne Anlieferung (alle bestehenden Städte) wird wie beim Hausbau sofort bezahlt. „Abbauen“ gibt es zurück (`Rail.delivered`).
- **Rechte:** Klasse und private Welt: Alle dürfen jede Planung ändern, bauen, verwerfen. Öffentlich nur, wer geplant hat, und die Leitung (über „Zurücknehmen“); geplant wird nur ab einem eigenen Lager, bezahlt aus Beutel, Anteil und eigenen Lagern.
- **Grenzen (Startwerte):** öffentlich zwei offene Planungen je Person (`MAX_PLANS_EACH`), zwölf je Stadt (`MAX_CITY_PLANS`), weiter höchstens vier Gleise, im Bau befindliche zählen mit.
- **Protokoll:** Planung und Gleis stehen unter demselben Schlüssel (`gleis:<Lager>:<Lager>:<Strecke>`). So nimmt die Leitung auch das inzwischen fertige Gleis zurück; das Material kommt dabei ins Lager, und nimmt sie das wieder zurück, geht es wieder ins Gleis, soweit es noch dort liegt. Verantwortlich ist, wer geplant hat: Nur das „Bauen“ einer anderen Person zurückzunehmen ändert nichts. Eine verworfene Planung kommt in Klasse und privater Welt wieder, öffentlich nicht.
- **Wer geht** (öffentlich): Offene Planungen verschwinden samt Kennung.
