# Questsystem (Vorhaben #1648, Stand 17.12.2026)

Ausführliche Recherche, Leitplanken und Begründungen: Claude-Doc „Questsystem: Recherche und Phasenplan“ (https://claude.ai/artifact/4xwr5GHN3KTxp1e2gjoG22). Diese Datei ist die verbindliche Kurzfassung für die Umsetzung; Issues verweisen hierher.

## Entscheidungen von Cornelius (17.12.2026)

- Quests für alles: Spiele, Lernpakete, Welten, Familie, Klasse.
- **Belohnungen:** wo sinnvoll immer eine Auswahl (meist drei), z. B. Kleidung für die Spielfigur. Die Auswahl steht vor Beginn der Quest fest; kein Zufall.
- **Lehrkräfte und Eltern dürfen Quests verbindlich vergeben.** Gekennzeichnet („von der Lehrkraft“, „von zu Hause“), keine Strafen im Spiel.
- **Quest-Buch und Stempelbuch werden ein Buch** (Seiten: Offen, Stempel und Pokale, Geschafft). Die Anzeige liegt in der Konsole, nicht in Brezelbach (Klassen können Brezelbach abschalten).
- **Familienbildschirm** (Home Assistant, Briefkasten) optional verknüpfbar; dazu ein optionaler **Elternschalter „erst Aufgabe, dann spielen“** im Familienrat (Standard aus, nie in Klassen).

## Leitplanken (gelten für jede Quest, geprüft durch `questContractChecks`)

1. Nichts verfällt: keine Serien, kein Verlust, keine sinkenden Stufen. Eine Tagesquest ist ein Angebot für heute; danach ist sie einfach weg.
2. Kein Zufall bei Belohnungen; keine Truhen.
3. Nichts zu kaufen; Belohnungen nur in vorhandenen Währungen (siehe unten).
4. Quest-Buch ist abschaltbar (Pass-Einstellung).
5. Keine allgemeinen Ranglisten unter Kindern. In einer einzelnen Runde darf es Sieger geben; richtige Ranglisten (z. B. Bestzeiten im Speedrun) nur innerhalb von Gruppen und Klassen (Entscheidung Cornelius, 18.12.2026; Umsetzung hinter dem Schalter `speedrun-liste`, siehe `welten-engine.md` 6.1f).
6. Lernquests zählen richtige Antworten und Themen, nicht Minuten oder Tage.
7. Daten je Kind an Lehrkraft oder Familie nur hinter einem Schalter in `FREIGABEN` (`packages/online/src/features.ts`).
8. Texte ohne Druck: kein „nur noch heute“, „du verlierst“, kein Countdown bis zum Verfall.

## Belohnungen: nur vorhandene Währungen

| Art | Quelle heute | Regel |
|---|---|---|
| Backzeit | `packages/brezelbach` (`applyReward`, Tagesration 3 h) | zählt gegen die Tagesration |
| Teile der Spielfigur | `packages/engine/src/player-figure-shop.ts` | Auswahl aus drei Teilen einer Preisstufe |
| Ehrengaben | `NEED` in `packages/engine/src/player-figure.ts`, Zähler `CrestProgress` (`player-crest.ts`) | nur wachsende Zähler |
| Stempel, Pokale | `apps/web/src/lib/stamps.ts`, `pokale.ts` | abgeleitet, nie doppelt gezählt |
| Lob | `apps/web/src/lib/homeNotes.ts` | nur von zu Hause |

## Architektur

- **`packages/quests`** (reine Logik, wie `packages/hof`; kein React, kein DOM): Typen, Reducer, Zusammenführen, Vertragsprüfungen.
- **Ereignisse statt Spielzustand:** Quests lesen nur Ereignisse (`QuestEvent`), nie den Zustand eines Spiels.
- **Fortschritt** je Pass als JSON unter `brett-und-blatt:quests` (in `SCOPED_KEYS`, Pass-Block `quests`); Zähler wachsen nur, Zusammenführen nimmt je Zähler das Maximum.
- **Quellen:** eingebaute Quests (Daten im Paket), Ausrufer (`packages/brezelbach/src/herald.ts`), Klassenaufgaben (`ClassTask`, `packages/online/src/classroom.ts`), Ehrengaben (`figureNeeds()`), später Familie (Briefkasten), Lernstand, Welten.
- Bestehende Systeme zahlen ihre Belohnungen weiter selbst aus (Ausrufer → Festbrezel). Das Quest-Buch zeigt sie nur an, bis Q2 eigene Auszahlungen bringt.

## Datenmodell (Q1)

```ts
type QuestEvent =
  | { kind: 'gameFinished'; at: number; gameId: string; mode: 'solo' | 'bots' | 'hotseat' | 'online' | 'tournament'; outcome: 'win' | 'draw' | 'loss'; rated: boolean; botLevel?: 'easy' | 'medium' | 'hard' }
  | { kind: 'answerCorrect'; at: number; packId?: string; topic?: string }
  | { kind: 'worldEvent'; at: number; worldId: string; name: string; count?: number }
  | { kind: 'familyConfirmed'; at: number; questId: string };

interface QuestGoal {
  id: string;            // eindeutig in der Quest
  text: string;          // „Spiele 3 verschiedene Spiele“
  match: GoalMatch;      // welche Ereignisse zählen
  target: number;        // Soll (>= 1)
  distinct?: 'gameId';   // nur verschiedene zählen
}

type GoalMatch =
  | { kind: 'gameFinished'; gameIds?: string[]; modes?: string[]; outcome?: 'win'; rated?: true; minBotLevel?: 'medium' | 'hard' }
  | { kind: 'answerCorrect'; packId?: string; topic?: string }
  | { kind: 'worldEvent'; worldId?: string; name: string }
  | { kind: 'familyConfirmed' };

interface QuestDef {
  id: string;                         // /^[a-z0-9:-]{1,60}$/
  title: string;
  text: string;
  giver?: string;                     // Auftraggeber, z. B. „Der Ausrufer“
  source: 'builtin' | 'herald' | 'class' | 'family' | 'honor';
  binding?: { by: 'teacher' | 'family'; label: string };   // verbindlich, gekennzeichnet
  goals: QuestGoal[];                 // alle müssen erfüllt sein
  order?: 'any' | 'sequence';
  window?: { from?: number; until?: number }; // nur Angebot, nie Verlust; abgeschlossene bleiben
  requires?: string[];                // Quest-IDs, die vorher fertig sein müssen
  rewards?: QuestReward[];            // eine Belohnung oder eine Auswahl
  rewardChoice?: boolean;             // true: Kind wählt genau eine aus `rewards` (2–3 Stück)
}

type QuestReward =
  | { kind: 'backzeit'; minutes: number }      // 1–60, gegen die Tagesration
  | { kind: 'figurePart'; part: string }       // Teil-ID aus dem Laden
  | { kind: 'stamp'; name: string };           // reine Anzeige

interface QuestState {   // je Pass
  version: 1;
  progress: Record<string, Record<string, { n: number; seen?: string[] }>>; // questId → goalId → Zähler
  done: Record<string, number>;      // questId → Zeitpunkt des Abschlusses (bleibt)
  claimed: Record<string, number>;   // questId → Index der gewählten Belohnung
  hidden?: boolean;                  // Quest-Buch ausgeblendet
}
```

Kein Feld für Serien, Strafen, Verfall von Belohnungen oder Zufall. `questContractChecks(defs)` lehnt ab: leere Ziele, `target < 1`, doppelte IDs, unbekannte `requires`, `rewardChoice` mit weniger als 2 oder mehr als 3 Belohnungen, Backzeit außerhalb 1–60, Drucktexte (Wortliste: „nur noch“, „verlierst“, „verpasst“, „letzte Chance“, „beeil“).

## Stand (17.12.2026)

**Phase Q1 ist umgesetzt** (Issues #1649 bis #1653; Einträge in `docs/CHRONIK.md`):

- Kernpaket `packages/quests` mit Typen, Fortschritt aus Ereignissen, Zusammenführen und `questContractChecks` (Q1.1).
- Stand je Pass unter `brett-und-blatt:quests` in `apps/web/src/lib/questStore.ts`, Pass-Block `quests`, Zählung `gameFinished` aus dem Rekorder (Q1.2).
- Vorhandenes als Quests in `apps/web/src/lib/questSources.ts` und `questCatalog.ts`: Ausrufer, Klassenaufgaben (verbindlich gekennzeichnet), Ehrengaben (Q1.3).
- Quest-Buch `#/questbuch` mit Offen, Stempeln und Pokalen, Geschafft, in `apps/web/src/console/quests/`; abschaltbar auf der Pass-Seite (Q1.4).

- Q2.1 (#1664): zwölf eingebaute Quests in `BUILTIN_QUESTS` (`apps/web/src/lib/questCatalog.ts`), noch ohne Belohnungen; Q2.2/Q2.3 setzen `rewards`/`rewardChoice` dort je Quest.
- Q2.2 (#1665): acht Quests (Erstes Mal, Rubriken) bieten drei Figurenteile zur Wahl; `claimQuestReward` (`packages/quests`), Auszahlung und Nachholen in `apps/web/src/lib/questRewards.ts` (Teil gehört dem Pass über `grantShop` im Brezelbach-Kassenbuch), Auswahl im Quest-Buch unter „Geschafft“. Für Q2.3 (Backzeit): `chooseQuestReward` und `payClaimed` zahlen nur `figurePart` aus; eine Backzeit-Belohnung braucht dort einen eigenen Zweig und eine Buchung, die pro Quest genau einmal gilt (z. B. über `claimed` als Marke).
- Q2.3 (#1666): drei „mit Menschen“-Quests zahlen eine feste Backzeit (10/15/20 Min.) gegen die Tagesration von 3 Stunden (die Regel „Rest bei fast voller, 0 bei voller Ration, gilt als abgeholt“ ersetzt Q2.4, siehe unten). Abholen im Quest-Buch (Seite „Geschafft“); `claimQuestReward` kennt jetzt auch eine feste Einzelbelohnung eingebauter Quests (Index 0). Genau einmal je Quest und Pass: Marke `quest:<id>` im Brezelbach-Kassenbuch (`credited`, FIFO 200) und `QuestState.paid`, die mit dem Pass reist; `payClaimed` bucht nur, wenn beides fehlt. Gäste und abgeschaltetes Brezelbach: keine Buchung, es bleibt gewählt und kommt später. Backzeit aus Quests zählt nicht zum Klassenziel und füllt nicht die Gießkanne (wie Hausaufträge).

- Q2.4 (#1699): Die Backzeit-Belohnung wartet bei voller Tagesration. Sie wird nur **ganz** gebucht (`questBackzeitFits`: Rest der Ration ≥ Minuten, genau passend zählt; kein Zerstückeln, wie bei den Hausauftrags-Gutscheinen `choreFitsToday`). Passt sie heute nicht, bucht `applyQuestBackzeit` nichts, `claimQuest` wählt nichts (`claimed` bleibt leer), setzt kein `paid` und keine Kassenbuch-Marke und liefert `QuestPayout.waiting`; die Belohnung bleibt unter „Belohnung abholen“ mit dem Hinweis „Die Backzeit ist heute schon voll, du kannst sie morgen abholen.“ (`backzeitWaits`, `quests.collectWaits`, Meldung `quests.backzeit.waiting`, ohne Verlustsprache). Nach dem Tageswechsel (neue Ration, jede Belohnung ≤ 20 Min.) ist sie abholbar. `payClaimed` übergeht eine wartende Wahl (etwa von einem anderen Gerät oder einem anderen Pass) und versucht es beim nächsten Öffnen des Quest-Buchs erneut; die Genau-einmal-Marken (`paid`, `quest:<id>`) bleiben unverändert, es wird nie doppelt gebucht. Die Meldungen „teilweise“ und „voll, trotzdem abgeholt“ entfallen.
- Q5.1 (#1668): Klötzchenland meldet `mined`, `placed` und `crafted` über den Rückruf `onGameEvent` (Welt ohne Abhängigkeit zum Quest-Paket); `countWorldEvent` (`questStore.ts`) macht daraus `worldEvent` mit `worldId` für den aktiven Pass, Gäste zählen nicht, nur eigene Aktionen des lokalen Spielers. Drei eingebaute Quests `welt:kloetzchenland:schuerfen|basteln|bauen` ohne Belohnung. Ereignisnamen sind einfach (`mined`, ohne Blocktyp), weil `GoalMatch.worldEvent` nur den Namen vergleicht; feinere Ziele („Schürfe Stein“) bräuchten ein Namensmuster wie `mined:stein` oder ein Detailfeld. Es gibt im Kreislauf noch kein Werkzeug, deshalb „Bastle 1 Rezept“.
- Q5.2 (#1687): „Zur Welt ›“ im Quest-Buch. `questWorldId(def)` (`console/quests/questBook.ts`) leitet die Welt aus dem ersten Ziel mit `worldEvent` und `worldId` ab (keine zweite Pflege), `questWorldHref` liefert `paths.world(id)` nur bei offenen Quests (nicht fertig, nicht gesperrt). Die Zeile in `QuestLists.tsx` wird dann zum Link (wie „Los ›“ bei Klassenaufgaben, Steuerkreuz und A tragen sich über `KnsListItem`); hat eine Quest einen Einstieg (`start`), gilt „Los“. Test: jede `welt:*`-Quest hat eine Welt in `worldInfoById`.
- Q5.3 (#1657): Gipfelhüpfer meldet `goal`, `star` und `checkpoint`, Brezelbach 3D `built` (jeweils nur eigene Aktionen des lokalen Spielers, bei Gipfelhüpfer aus dem Sensor, nicht aus dem Netz) über denselben Rückruf `onGameEvent`; Sammelfieber meldete `delivered` schon, ist aber `draft` und hat keine Quest. Vier neue eingebaute Quests `welt:gipfelhuepfer:ziel|sterne`, `welt:brezelbach-3d:bauen|erstes`; `ziel` und `bauen` bieten als Belohnung drei feste Figurenteile der Stufe schlicht zur Wahl (kein Zufall, `tests/quest-katalog.test.ts` prüft Stufe und Eindeutigkeit), die übrigen ohne Belohnung. Tests: `tests/quest-store.test.ts`.

- Q4.1 (#1667): `answerCorrect` kommt aus dem Lernbericht der Spiele (`GameUi.learning.report`, Zeilen mit `sure: true`) am Partieende, nur bei gewähltem Lernstoff (`lern`), Zuordnung der Plätze in `apps/web/src/lib/questLearning.ts` (Gäste, Bots, Turniere und Zuschauer zählen nicht; am Gerät Plätze mit Pass für ihren Pass, vom freien Namen nur der erste). `distinct: 'topic'` zählt verschiedene Themen; das Thema ist `topicKey(Paketname)` (`packages/quests`), im Stand liegt nur dieser Schlüssel, nie Stoff. Zwei Quests `lernen:richtige-antworten` und `lernen:themen`. Grenze: Der Bericht kommt erst am Partieende, abgebrochene Partien zählen nicht; Spiele ohne Lernstoff-Option (Mathe-Spiele mit eigener Art) melden „sicher“ nicht als Antwort. Vorlagen aus Lernpaketen und Klassenaufgaben mit Lernziel bleiben Q4.2 ff.
- Lern-Quests, Rest (#1656): Der Karteikasten (`components/LearnSession.tsx`) meldet jede Planantwort „gewusst“ (Bewertung 2 bis 4, nicht „Üben“) als `answerCorrect` mit `packId: 'karteikasten'` und dem Themen-Schlüssel des Paketnamens (`countKarteikastenAnswer` in `lib/questLearning.ts`; nur eigener Pass, Gäste nie, kein Stoff). Der Zähler gilt auch für die allgemeinen Antwort-Quests. Neue Quests: `lernen:25-antworten` (requires `lernen:richtige-antworten`), `lernen:5-themen` (requires `lernen:themen`), `lernen:karteikasten` (10 Karten, `packId`), je mit Wahl aus drei Figurenteilen der Stufe schlicht. Gezählt werden richtige Antworten und Themen, nie Minuten oder Tage. **Offen, braucht Cornelius' Freigabe (Datenschutz, `FREIGABEN`):** Klassenaufgaben mit Lernziel und Auswertung je Kind – bewusst nicht gebaut.

**Offen:** Q2 und Q7 sind umgesetzt (siehe unten); Q6 (Koop-Quests und Editor) ist umgesetzt (siehe unten); Q3 (Familienbildschirm, braucht die Seite im Repo startseite) ist noch nicht gebaut. Nicht gebaut und bewusst weggelassen: die Erzeugungshilfe mit KI-Sichtung (Q7).

## Zahlenschloss, Wortschloss und Rätselketten (#1770, 18.12.2026)

Eigener Nachbau der Idee „digitale Schlösser für Escape-Räume“, kein fremder Code.

- **Schloss:** Zahlenschloss (Ziffern) oder Wortschloss (Buchstaben A–Z), 3 bis 6 Rädchen. Jede Stelle des Codes gehört zu einer Aufgabe (Lernaufgabe, Rätsel); die richtige Antwort verrät diese Ziffer bzw. diesen Buchstaben („Dein Zettel“). Der Code ist die Folge der Teile in Aufgaben-Reihenfolge. Bei Vorlagen aus Mathe-Paketen ist der Teil die letzte Ziffer der Lösung.
- **Kette:** 1 bis 5 Schlösser, sie gehen der Reihe nach auf. Reine Logik und Tests in `packages/quests/src/lock.ts`; Oberfläche im Quest-Buch auf der Seite „Rätsel“ (`?seite=raetsel`), Baustein `KnsCodeLock` (`packages/ui/src/konsole`).
- **Keine Strafen:** falsche Antworten und falsche Codes bekommen einen freundlichen Hinweis (`wrongCodeHint`); keine Uhr, keine Fehlversuche-Zähler, nichts wird gesperrt. `chainContractChecks` prüft Ketten wie `questContractChecks` die Quests (inklusive Drucktexten); „Zeit läuft“, „tickt“, „game over“ gelten als Druck.
- **Selbst bauen:** Lehrkräfte und Eltern legen Ketten im Editor an (Titel, „von …“ als Kennzeichnung, Schlösser, Aufgaben, Lösungen, Teile). Die Lösungen bleiben auf dem Gerät (`brett-und-blatt:raetsel`).
- **Teilen ohne Server:** `encodeChain` macht daraus einen Text `1~…`, der im Link steht (`#/questbuch?seite=raetsel&kette=…`) und per `LinkDialog` als QR-Code gezeigt wird. Im Link stehen nur Prüfsummen der Lösungen und Codes (mit der Kette als Salz) und mit der Prüfsumme versiegelte Teile. **Das ist kein echter Schutz:** Wer den Text liest und Antworten durchprobiert, findet sie (kleine Zahlen sofort). Es verhindert nur das Ablesen. Eingaben werden ohne Leerzeichen und Groß-/Kleinschreibung verglichen, Zahlen mit Komma oder Punkt; Brüche sind keine gleichwertige Schreibweise von Dezimalzahlen (dafür im Editor mit `|` mehrere Antworten angeben). Höchstens etwa 1800 Zeichen, damit der QR-Code lesbar bleibt.
- **Eingebaute Escape-Quest:** „Die verschlossene Backstube“ (`raetsel:backstube`, Bäckerin Gans): Hintertür (Zahlenschloss, 3 Aufgaben aus `gs3-01`), Vorratskammer (4 Aufgaben aus `gs3-05`), Ofen (Wortschloss BROT, vier Rätsel). Ereignis `lockOpened` je Schloss; Belohnung: Wahl aus drei Figurenteilen (kein Zufall, nichts zu kaufen). Neutral, nicht klassenabhängig; weitere eingebaute Ketten kommen über `builtinChain` in `apps/web/src/lib/escapeQuests.ts`.
- **Offen:** (1) Truhe oder Tür im 3D-Welt Klötzchenland: bräuchte ein Objekt mit Interaktion in `WorldStage.tsx`, einen Dialog und eine Lösung für Mitspieler im Raum; bewusst nicht gebaut, `KnsCodeLock` ist als Fenster dafür geeignet. (2) Vergebene Ketten (Lehrkraft, Eltern) erscheinen noch nicht als Quests im Quest-Buch „Offen“; sie stehen nur auf der Seite „Rätsel“ (Q6). (3) Auswertung je Kind an die Lehrkraft nur hinter `FREIGABEN`, nicht gebaut. (4) Der Stand einer Kette liegt nur auf dem Gerät, nicht im Pass.

## Rätsel-Truhe und Brezelstand in Klötzchenland (Refs #1770, #1769, 19.12.2026)

Die beiden Orte stehen als feste Plätze im Dorf der 3D-Welt Klötzchenland; Zahlenschloss und Kasse öffnen sich als Fenster **über der Welt**, ohne sie zu verlassen.

- **Rätsel-Truhe** (Holz, Messingschloss, Deckel klappt auf): Block `[9, 10]`, ebenes Ufer südöstlich des Startpunkts (8, 8), Vorderseite zum Start. In Reichweite (2 Blöcke) erscheint im Ereignisband „Rätsel-Truhe: zugeschlossen.“ mit „Rätsel öffnen (T)“; das Fenster zeigt die eingebaute Kette „Die verschlossene Backstube“ (`RiddlePlayer`, `BACKSTUBE_ID`), also dieselben Aufgaben und dieselbe Quest `lockOpened` wie im Quest-Buch. Der Stand kommt aus dem vorhandenen Rätsel-Speicher (`brett-und-blatt:raetsel-lauf`, je Gerät): Sind alle drei Schlösser offen, steht die Truhe offen (Deckel-Animation, Brezel liegt drin). „Brezel nehmen“ legt **eine Brezel** (Gegenstand `brezel`, Zugang im Inventarbuch des Passes, die offene Bühne übernimmt sie sofort über `onBeutelChange`) in den Beutel; gemerkt unter `brett-und-blatt:welt:truhe`. Ein Gast zeichnet nichts auf (#558): ihm bleibt die Brezel in der Truhe, mit Hinweis. Danach steht die Truhe offen und leer; das Rätsel lässt sich weiter ansehen.
- **Brezelstand** (Marktstand mit gestreifter Markise, Theke, Brezeln, Brezelschild): Mitte `[17,5 | 11]`, Vorderseite nach Süden, östlich des Brunnens; die Kundschaft steht davor. „Kasse öffnen (T)“ zeigt `StandPlayer` mit Kundschaft und Kasse (#1769), Ereignis `customerServed` wie im Quest-Buch. Der Voxel-Marktstand aus `VOXEL_VILLAGE_PROPS` entfällt auf dem Seed von Klötzchenland (dort liegt Wasser), deshalb ist dies ein eigener Bau aus Grundkörpern.
- **Bedienung:** Der erste Knopf eines Orts liegt auf der Taste „Tischspiel öffnen“ (`T`, Steuerkreuz rechts, Fingertipp auf den Knopf im Band): `DorfPlace.primaryKey`. Bei offenem Fenster ruht die Welt (`overlayOpen` in `windowOpen` der Bühne: Tasten und Controller-Abfragen aus, Mausfang gelöst, Eingabe ausgesetzt); der Fokus liegt im Fenster (`KnsDialog` mit Fokusfalle), Schließen mit Esc, B am Controller oder dem Knopf.
- **Je Spieler lokal:** kein Netzverkehr, nichts im Weltstand, keine Server-Änderung; im Raum sieht jede Person ihren eigenen Truhenstand. Rückschalter `?orte=0` (oder `0` unter `brett-und-blatt:orte`). Orte erscheinen nur, wenn die Web-App `onPlaceAction` übergibt (Klötzchenland in `ConsoleWorld`); nicht in der Lobby (`variant.lobby`).
- **Namensregel:** Behälter bleiben „Kiste“ (`welten-ausbau.md`); die „Rätsel-Truhe“ trägt ihren Namen auf Cornelius' Wunsch. Sie hat festen Inhalt (eine Brezel), keine Ziehung und keinen Zufall.
- **Dateien:** `packages/worlds/kloetzchenland/src/orte.ts` (Orte, Platzierung, Deckel-Schritt, Schalter), `src/ui/WorldOrte.tsx` (Zeichnung), `src/ui/WorldStage.tsx` (Nähe, `T`, `overlayOpen`), `src/hud.ts` (Gegenstand `brezel`); Web-App `apps/web/src/lib/weltOrte.ts` (Auskunft, Zustand, Brezel nehmen), `console/welten/useWeltOrte.ts`, `WeltOrtFenster.tsx`, `ConsoleWorld.tsx`. Tests: `packages/worlds/kloetzchenland/test/orte.test.ts`, `apps/web/test/weltOrte.test.ts`.
- **VR (19.12.2026):** In einer VR-Sitzung öffnet derselbe Knopf im Ereignisband eine **Ort-Tafel** statt des Fensters (`packages/hud/src/light/tafel.ts` mit `TafelModel`, Layout und `tafelPose`; gezeichnet von `OrtTafel3D` aus `@brett-und-blatt/hud/xr`, ein Zeichenaufruf, zwei Dreiecke). Die Tafel hängt einmal in Richtung des Ortes (liegt er nicht grob im Blickfeld, vor dem Gesicht), dann raumfest, nie kopffest; die Anzeige-Tafel weicht solange. Die Logik bleibt in der Web-App (`lib/ortTafel.ts`, Zustandsmaschinen für Zahlenschloss und Kasse, angebunden in `useWeltOrte.ts`) und benutzt dieselben Speicher und Ereignisse wie das Fenster (`saveRun`/`reportLockOpened`, `serveCustomer`). **Zahlenschloss vollständig:** Aufgabe anzeigen, antworten mit Zahlentasten (oder Buchstabentasten bei Wortaufgaben), Ziffern merken, Rädchen mit Pfeilen drehen, Öffnen. **Kasse vollständig, aber ohne gezeichnete Münzen:** Summe tippen, Wechselgeld aus Münzen und Scheinen als beschriftete Felder legen („Zurück“, „Leeren“, „Herausgeben“). In der Ich-Ansicht bleibt die Tafel in der Welt stehen; die Tischansicht legt sie vor den Körper. Am Bildschirm erscheint das Fenster nicht, solange die VR-Sitzung läuft (`onVrPresentingChange`). Messung `node scripts/welt-vr-messung.mjs kloetzchenland` (Phase „orte“ bedient beide Tafeln mit dem Strahl). **Offen:** eine Kundenfigur vor dem Stand; Kollision (Truhe und Stand sind begehbar, nicht fest); Bedienung der Tafel mit dem Finger statt Strahl.

## Bewohner-Quests (Welten-Ausbau 3.G, 19.12.2026)

Die Aufträge der Bewohner von Klötzchenland (`worldEvent` mit Namen `npc:<bewohner>…`, `packages/worlds/kloetzchenland/src/bewohner.ts`, Quests in `apps/web/src/lib/questCatalog.ts`) belohnen nur mit **vorhandenen Währungen**, **vorher festgelegt** (kein Zufall, keine Wahrscheinlichkeiten, nichts verfällt), gewaltfrei und ohne Druck:

- **Auftrag mit Wahl** („Sand für die Backstube“, „Holz für die Brücke“): `rewardChoice` mit genau drei verschiedenen Arten – **Backzeit** (10 Minuten, gegen die Tagesration, Q2.3/Q2.4), ein **Laden-Teil** (Fellmuster fürs Tier `muster:punkte` bzw. `muster:streifen`, von keiner anderen Quest vergeben) und ein **Stempel** (reine Anzeige im Quest-Buch).
- **Begrüßung** („Guten Tag, Gans/Biber“): Ereignis `npc:<id>` beim Reden, eine feste Belohnung, ein Stempel.
- **Nicht vergeben:** Ehrengaben (wachsen aus Zählern, nicht aus einer Quest), Lob (kommt nur von zu Hause), Funde aus dem Beutel (Entscheidung 10 in `welten-ausbau.md` vorläufig: nein).
- **Vertrag:** `isResidentQuest` und `residentRewardProblem` in `packages/quests/src/contract.ts`; `questContractChecks` prüft zusätzlich „Bewohner-Quests belohnen nur mit festen Auswahlen aus vorhandenen Währungen“ (feste Wahl aus drei verschiedenen Arten oder genau ein Stempel, Backzeit höchstens `RESIDENT_BACKZEIT_MAX` = 15 Minuten, Stempelname 1–40 Zeichen). Tests: `packages/quests/test/quests.test.ts`, `tests/quest-katalog.test.ts`, `tests/quest-belohnung.test.ts` (Wahl bucht Backzeit gegen die Tagesration, bringt das Teil in den Besitz oder zeigt den Stempel; nur eine Wahl).

## Phasen und Issues## Brezelstand: Kassen-Aufgaben und Wechselgeld (#1769, 18.12.2026)

Eigener Nachbau der Idee „Kaufladen mit Wechselgeld“ (Vorbilder Calculation Cafe, Class Grocery, School Coffee Cart; nur die Idee, kein Code, kein Inhalt, keine Dollar-Steuerzeile).

- **Werkzeug `kasse(preis; bezahlt)`:** beide Beträge in **Cent** (ganz, Preis 1 bis 99 999, bezahlt größer und höchstens 100 000). Das Kind gibt das Wechselgeld mit Münzen (1 ct bis 2 €) und Scheinen (5 € bis 50 €) heraus, durch Ergänzen: Die Anzeige nennt, bei welchem Betrag es gerade steht („Du bist bei 3,50 €. Zähle weiter bis 5,00 €.“), nie das Ergebnis. Antwort ist die Summe des Hingelegten als Betrag mit Komma („1,55“), also das Format `geld`. Engine `packages/engine/src/math/cashierTools.ts`, Oberfläche `packages/ui/src/answerTools/kasse/` (Präfix `bub-ks-`, eigene SVG-Zeichnungen, keine echten Münzbilder), Anmeldung nachgeladen in `register.tsx`. Ziele mindestens 44 px, jedes Stück ist eine Schaltfläche (Steuerkreuz und A), Controller-Probe `scripts/werkzeug-probe.mjs` (drei Szenarien).
- **Kundschaft:** `standCustomer(nummer, runde)` (Engine, reine Funktion des Seeds): Stufe 1 bis 5 (ganze Euro, halbe Euro, 10 ct, 5 ct), 1 bis 4 Waren (Brezel, Brot, Apfel, Brötchen, Kuchenstück, Saft, Käsebrot), bezahlt wird mit dem kleinsten Schein über der Summe (ab Stufe 3 manchmal mit dem nächsten).
- **Quest „Führe den Brezelstand einen Tag“** (`stand:brezelstand`, Auftraggeberin Bäckerin Gans, `apps/web/src/lib/questCatalog.ts`): Ziel „Bediene 5 Kundinnen und Kunden“, Ereignis `customerServed` (neu in `packages/quests`, `{ stand: 'brezelstand' }`). Gezählt wird nur, wer richtig bedient wurde (Summe und Wechselgeld stimmen), nie ein Fehlversuch; falsche Antworten bekommen einen freundlichen Hinweis, ohne Uhr und ohne Zähler. Belohnung: feste Backzeit (15 Min.) gegen die Tagesration, abzuholen unter „Geschafft“ (kein Zufall, nichts zu kaufen). Ein „Tag“ sind fünf Kundinnen und Kunden; danach ist Feierabend, einen neuen Tag beginnt das Kind freiwillig.
- **Oberfläche:** Seite „Brezelstand“ im Quest-Buch (`?seite=stand`, `console/quests/StandPlayer.tsx`, Stand je Gerät in `lib/brezelstand.ts` unter `brett-und-blatt:brezelstand`, nicht im Pass); die Quest in „Offen“ führt mit „Zum Brezelstand ›“ dorthin (`questStandHref`). Ablauf je Kundschaft: Einkauf lesen, Summe tippen, Wechselgeld herausgeben.
- **Aufgaben:** sechs Vorlagen mit Werkzeug in den Geld-Paketen (`gs2/10` zwei, `gs3/09` zwei, `gs4/10` zwei; Format `geld`, Fehlerkennungen aus `errors.ts`). Die drei Pakete bekamen dafür die Spalte „Werkzeug“ (leer bei den alten Zeilen, bestehende guids unverändert).
- **Offen:** (1) **Marktstand in Klötzchenland nicht gebaut.** Er bräuchte einen vierten Platz in `VOXEL_TABLE_SITES` (`packages/welt3d/src/voxel/chunks.ts`), den auch die Welt Dorf (Brettgasse, `karte.ts`, `gelaende.ts`) und mehrere Tests teilen, dazu ein Fenster in der Welt (heute öffnet der Interaktionsknopf der Tische nur ein Brettspiel über `onOpenGame`) und eine eigene Zeile im HUD (`hudContractChecks`). Weg: eigener Platz `VOXEL_MARKET_SITES` samt Block, `DorfTisch` mit Feld für ein Fenster statt eines Spiels, `StandPlayer` im Fenster (`KnsDialog`). (2) Kein Marktstand-Fenster für Mitspieler im Raum; der Stand ist ein Ein-Personen-Spiel. (3) Der Stand liegt nur auf dem Gerät, nicht im Pass. (4) Brezelbach (Seite `#/brezelbach`) zeigt den Stand noch nicht.

## Stillarbeits-Tiere (#1771, 18.12.2026)

Eigener Nachbau der Idee „Tiere kommen, solange es leise ist“ (Vorbild Shy Safari; nur die Idee, kein Code, keine Bilder).

- **Seite:** `#/stillarbeit` (Route `stillarbeit`, Reiter Online → Klassen, Link in der Klassenliste und aus der Quest), `apps/web/src/console/stillarbeit/` (`ConsoleStillarbeit.tsx`, `Meadow.tsx` mit eigenen SVG-Tieren Hase, Igel, Vogel, Eule, Schaf, Fuchs, `stillarbeit.css`). Die Lehrkraft startet die Wiese am Beamer („Beamer-Ansicht“ zeigt nur Wiese, Start/Pause und Handknöpfe). Tiere kommen im Takt der Ruhe; bei Lärm ziehen Wolken auf und die Ruhezeit hält an (nichts geht verloren, keine Strafe, keine Rangliste, kein Kind wird einzeln gemessen).
- **Logik, rein und getestet:** `packages/quests/src/calm.ts` (`smoothLevel`, `levelFromRms`, `rmsOf`, `stepCalm`, `sanitizeSettings`, `animalKind`, `animalSpot`; Test `packages/quests/test/calm.test.ts`). Einstellbar: Lautstärkeziel (10–90 von 100, mit Live-Pegel), Dauer bis zum nächsten Tier (10–300 s), kurze Spitzen erlaubt (1–10 s, danach Wolken; nach 1,5 s Ruhe klart es auf). Höchstens 48 Tiere.
- **Mikrofon:** `apps/web/src/lib/stillarbeitMic.ts`: `getUserMedia` (ohne Rauschunterdrückung) in einen `AnalyserNode`, der nicht mit dem Ausgang verbunden ist; je Messung ein RMS. Kein `MediaRecorder`, kein Speichern, kein Senden (`apps/web/test/stillarbeit.test.tsx` prüft den Quelltext darauf). Es geht nur nach ausdrücklichem Tippen an, zeigt „Mikrofon an“ mit Knopf „Mikrofon ausschalten“, endet beim Verlassen der Seite (`pagehide`, Aufräumen) und wenn das Gerät es beendet. Verweigert, kein Gerät oder nicht unterstützt: Hinweis und Handmodus (Knöpfe „Es ist leise“ und „Es ist laut“).
- **Schalter:** `stillarbeit-mikrofon` in `packages/online/src/features.ts` (Standard aus, `docs/betreiber.md`, Prüfliste in `docs/jugendschutz.md`). Aus: kein Mikrofon-Knopf, statt dessen der Hinweis „Noch nicht freigeschaltet“ und der Handmodus. Die Testliste `FREIGABEN_TEST` wirkt über den Klassencode der gewählten Wiese wie bei den anderen Schaltern.
- **Stand:** `apps/web/src/lib/stillarbeit.ts`, je Klasse (oder „Ohne Klasse“) nur die Zahl der Tiere und die Einstellungen unter `brett-und-blatt:stillarbeit` im Browser, nicht im Pass, nicht auf dem Server. „Neue Stunde“ leert die Wiese auf Wunsch.
- **Quest:** Ereignis `animalCame` (`meadow`, neu in `packages/quests`; zählt nur ganze Tiere, nie Lautstärke, Zeit oder Kinder), eingebaute Quest `stille:wiese` „Die Stillarbeits-Wiese“ (10 Tiere; Belohnung: 10 Minuten Backzeit für den Pass, auszahlbar über „abholen“; Gäste zählen nicht und bekommen nichts), „Zur Wiese ›“ im Quest-Buch (`questMeadowHref`).
- **Begleittiere statt Wiesentiere (19.12.2026, Wunsch von Cornelius):** Auf der Wiese laufen die 2D-Begleittiere der Spielfiguren (dieselbe Zeichnung wie am Spieltisch: `figureSvg(spec, { person: false })` aus `packages/ui/src/figure/figureSvg.ts`, Passtier nach `petIdForAvatar`/`withPassPet`), und zwar die der **zuletzt auf diesem Gerät benutzten Pässe**, neueste zuerst (`apps/web/src/lib/stillCompanions.ts`, `recentCompanions`; höchstens 12, reihum, Gäste und Pässe ohne Tierbild zählen nicht, Fell, Muster und Zubehör aus der lokal abgelegten Spielfigur des Passes). Zeitstempel `usedAt` je Pass nur lokal (`PassEntry` in `apps/web/src/lib/passes.ts`, gesetzt bei `touch`, Wechsel und Anlegen); nichts geht an den Server, auf der Wiese stehen keine Namen. Schalter „Begleittiere der Pässe“ in den Einstellungen (`StillState.companions`, Vorgabe an); ohne Pässe mit Tier oder bei „aus“ bleiben die einfachen Wiesentiere. Bewegung nur über CSS auf den Gelenk-Gruppen der Zeichnung (`data-bone`, nur translate/rotate/scale/opacity): Gangart je Grundform (`petGait` in `Meadow.tsx`: hoppeln, watscheln, picken, schweben, huschen, spannen), Wandern über die Wiese, Schwanzwedeln, Blinzeln, Grasen; neues Tier läuft vom Rand herein und landet mit einem Ring; bei Wolken bleiben die Tiere stehen und ducken sich; `prefers-reduced-motion` schaltet alles ab. Gemessen mit 48 Tieren: 60 Bilder/s im Headless-Chromium. **Server-Variante (nicht gebaut):** Die Tiere der Klassenmitglieder (Zeitpunkt der letzten Anmeldung je Kind) bräuchten ein neues Feld je Kind in der Klassensicht (`ClassView.members`, `packages/online/src/classroom.ts`) mit dem Passtier und `lastSeenAt`; das ist Daten je Kind über den Server und gehört hinter einen Schalter aus `features.ts` samt Freigabe und Eintrag in `docs/jugendschutz.md`.
- **Passtiere der Klasse (19.12.2026):** Schalter `stillarbeit-klassentiere` (Standard aus). Mit ihm und einer gewählten Klasse zeigt die Wiese die Begleittiere der zuletzt in der Klasse angemeldeten Kinder (höchstens zwölf, neueste zuerst, keine Namen); der Server speichert je Mitglied nur Tiertext (`<Art>.<Fell>.<Muster>`) und Anmeldezeit und liefert sie nur der Leitung (`apps/web/src/lib/classPresence.ts`, `stillCompanions.ts`, `packages/online/src/classroom.ts` `markSeen`). Ohne Klassentiere: Pässe dieses Geräts, dann einfache Wiesentiere. Einzelheiten und Löschwege: `docs/betreiber.md`, `docs/jugendschutz.md`.
- **Offen:** (1) Keine Verknüpfung mit dem Klassen-Dorf (`classVillageTotals`) oder den Tieren in Klötzchenland (`?tiere=1`); die Wiese ist eine eigene Szene, weil das Dorf nur Summen aus Klassenkarten zeigt. (2) Kein Mitzählen auf den Geräten der Kinder, die Wiese gehört der Lehrkraft. (3) ~~Keine Belohnung~~ seit 19.12.2026 10 Minuten Backzeit (ein einzelner `stamp` wäre nur eine Anzeige ohne Auszahlung gewesen; Fellmuster vergeben schon die Bewohner-Quests). (4) Die Tierzeichnungen sind einfache Vektoren, kein gemaltes Bild nach Stilbibel. (5) Der Datenschutztext der Schule für den Mikrofonzugriff ist zu klären, bevor Cornelius den Schalter einschaltet.

## Q2 komplett und Q7: Vorlagen, Tages- und Festquests (#1654, #1659, 19.12.2026)

**Q2 (#1654) ist abgeschlossen.** Gezählt werden alle eingebauten Quests in `BUILTIN_QUESTS` (`apps/web/src/lib/questCatalog.ts`), also auch Welten-, Bewohner-, Rätsel-, Stand- und Wiesen-Quests: **36** (vorher 33; verlangt waren 20). „Erstes Mal“ und Bot-Stufen (leicht bis schwer, Sieg über schwer), Bündel je Rubrik, mit Menschen, Brezelbach-Bewohner als Auftraggeber (`tests/quest-katalog.test.ts` prüft sie gegen `RESIDENTS`), Auswahl aus drei Figurenteilen (alle Teile der Stufe schlicht sind vergeben) und feste Backzeit gegen die Tagesration (Q2.4, `questBackzeitFits`). Neu in diesem Schritt: `erstes-mal:mittel` (Bot mittel oder schwer), `erstes-mal:bezwinger` (Sieg über schwer, braucht `erstes-mal:schwer`) und `erstes-mal:turnier` (eine Turnierpartie), je mit fester Backzeit (10, 15, 10 Minuten).

**Q7 (#1659): Tages- und Wochenquests aus Vorlagen mit Seed.** Reine Logik in `packages/quests/src/templates.ts` (`QUEST_TEMPLATES`: zehn Tages-, sechs Wochenvorlagen mit je mehreren Soll-Werten; `timedOffers`, `templateQuest`, `templateQuestFromId`, `dayKey`/`weekKey`) und `calendar.ts` (`QUEST_SEASONS`, `seasonQuests`, `seasonsAt`, `nextSeason`, Ostern nach Meeus/Jones/Butcher, erster Advent). Die Auswahl hängt nur von **Pass-Kennung und Datum** ab (`Rng.fromSeed` der Engine, kein `Math.random`; das Paket bekommt die Seed-Funktion als `RngFactory` übergeben und braucht keine Engine-Abhängigkeit).

- **Ohne Verlust:** Es gibt je Tag und Woche eine Quest („Heute“) und, solange die bisherigen geschafft sind, die nächste; nichts ist Pflicht. Es gibt keinen Zähler über Tage und keine Serie, versäumte Tage haben keine Folgen, nichts wird abgezogen (Zähler wachsen nur, Zusammenführen bleibt das Maximum). Die Quest hat ein Fenster (Tag bzw. Woche); wer sie nicht beginnt, dem ist sie einfach weg, **Fertiges bleibt im Buch** (der Katalog baut Fertiges aus der ID und dem Seed wieder auf, `questTimed.ts`).
- **Belohnungen:** Tagesquests ohne, Wochenquests eine feste Backzeit (10 Minuten); Festquests ein fester Stempel. Nie Zufall, nie Wahl, nie Figurenteil; `questContractChecks` prüft das (Fenster vorhanden, höchstens eine feste Belohnung, Backzeit höchstens `TIMED_BACKZEIT_MAX` = 15, keine Teile).
- **Festzeiten als Daten (Quest-Kalender):** Adventszeit (erster Advent bis 24.12.), Winterfest (25.12. bis 6.1.), Osterzeit (Palmsonntag bis Ostermontag), Sommerzeit (1.7. bis 31.8., **keine amtlichen Ferientermine**, die sind je Land verschieden), Erntezeit (Oktober). Eine Festzeit ist Anzeige plus zusätzliche Quests im Zeitraum (Kennung `fest:<festzeit>-<jahr>:<schlüssel>`, Jahr für Jahr neu); danach bleibt Fertiges im Buch. `templateContractChecks(rng)` prüft Vorlagen und Kalender (gültige Kennungen und Zeiträume, Drucktexte, Determinismus über 800 Tage und zwei Pässe, jeden Tag genau eine ausstehende Quest, Wiederaufbau aus der ID).
- **Oberfläche:** Seite „Offen“ des Quest-Buchs zeigt oben „Heute“ und „Zeit der Feste“ (`console/quests/QuestTimed.tsx`, Zeilen wie sonst, Steuerkreuz und A; ohne laufende Festzeit ein ruhiger Hinweis auf die nächste, ohne Zählwerk). Die Quellen (`QuestSource`) bekommen jetzt einen Kontext (`QuestContext`: Pass-Kennung und Fertiges des Passes); `questDefsNow` liefert die Quests des aktiven Passes, `countQuestEvents` reicht den Kontext des jeweiligen Passes weiter (Hot-Seat).
- **Grenzen:** Der Stand reicht je Pass bis 2000 Quests (`sanitizeQuestState`); wer jeden Tag eine oder zwei Quests schafft, erreicht die Grenze nach etwa drei bis fünf Jahren; dann müsste Altes zusammengefasst werden (nicht gebaut). Tagesvorlagen aus Welten setzen voraus, dass das Kind die Welt spielt; sie bleiben freiwillig. Nicht gebaut: die Erzeugungshilfe mit KI-Sichtung. Tests: `packages/quests/test/timed.test.ts`, `tests/quest-zeit.test.ts`.

## Phasen und Issues

Vorhaben #1648 mit Unter-Issues (Q1.1 #1649, Q1.2 #1650, Q1.3 #1651, Q1.4 #1652, Q1.5 #1653, Q2 #1654, Q3 #1655, Q4 #1656, Q5 #1657, Q6 #1658, Q7 #1659). Q1 wird sofort umgesetzt (freigegeben von Cornelius am 17.12.2026), alles danach steht auf `status: Idee`.

- **Q1.1** Kernpaket `packages/quests` (umgesetzt)
- **Q1.2** Quest-Stand im Pass und Ereignisse aus dem Rekorder (umgesetzt)
- **Q1.3** Vorhandenes als Quests: Ausrufer, Klassenaufgaben, Ehrengaben (umgesetzt)
- **Q1.4** Quest-Buch in der Konsole (mit Stempeln und Pokalen) (umgesetzt)
- **Q1.5** Doku und Chronik (umgesetzt mit diesem Stand)
- Q2 Eigene Quests und Belohnungsauswahl (umgesetzt, 36 eingebaute Quests, Auszahlung Backzeit/Teil)
- Q3 Familienbildschirm: Quest von zu Hause, Stand melden, Bestätigen, Elternschalter
- Q4 Lern-Quests (Ereignis `answerCorrect`, Vorlagen aus Lernpaketen, Klassenaufgaben mit Lernziel)
- Q5 Welten-Quests (Ereignisse aus `welt3d`, Klötzchenland, Gipfelhüpfer, Brezelbach 3D)
- Q6 Koop-Quests und Quest-Editor für Lehrkräfte, Eltern und Kinder (umgesetzt, #1658)
- Q7 Vorlagen, Tages- und Festquests (umgesetzt ohne Erzeugungshilfe mit KI-Sichtung)

## Q6: Gemeinsame Quests und Quest-Editor (#1658, 19.12.2026)

Entscheidungen von Cornelius (19.12.2026): Editor und Koop-Zähler kommen zusammen; der Editor geht **ohne Freigabeschalter** live, bleibt aber lokal und privat (Weitergabe nur per Link oder QR an Bekannte).

**Eigene Quests aus Vorlagen** (`packages/quests/src/custom.ts`, Seite „Eigene Quests“ im Quest-Buch, `?seite=eigene`, `console/quests/CustomQuestPage.tsx`, `CustomQuestEditor.tsx`, Hilfen `customDraft.ts`):
- **Vorlagen** (`CUSTOM_TEMPLATES`, elf Stück: Partien, Siege, verschiedene Spiele, gemeinsam, richtige Antworten, Themen, Karteikasten, Klötzchenland abbauen/setzen/basteln, Gipfelhüpfer-Sterne): Ziel und Zieltext sind fest, gewählt werden Soll (je Vorlage mit Grenzen), Titel, optional Beschreibung und ein Name nach „von“. Die Quest bekommt genau ein Ziel (`ziel`).
- **Belohnung aus einer festen Liste:** keine, ein **Stempel** aus acht festen Namen (`CUSTOM_STAMPS`) oder **Backzeit** 5, 10 oder 15 Minuten (`CUSTOM_BACKZEIT_CHOICES`, höchstens `CUSTOM_BACKZEIT_MAX` = 15). Nie Teile der Spielfigur, nie eine Wahl, nie Zufall. **Kinder vergeben nur Stempel.** Auszahlung wie bei eingebauten Quests (`claimQuest`, Backzeit gegen die Tagesration, genau einmal; `source: 'custom'` zählt dafür wie `builtin`).
- **Kennzeichnung:** immer die Rolle („Von der Lehrkraft“, „Von zu Hause“, „Von einem Kind“), dazu freiwillig ein kurzer Name in Klammern. Lehrkraft und Eltern vergeben **verbindlich** (`binding`, 🔔 im Buch), Kinder nicht. Keine Strafen, nichts verfällt, kein Fenster, keine Voraussetzungen.
- **Vorschau** im Editor: dieselbe Zeile wie im Buch (`QuestRow`) mit dem Entwurf. Gespeichert wird nur, was `customProblem` annimmt (Grenzen, Freitextprüfung, Belohnungsregeln, Gruppenregeln).
- **Speichern lokal:** `brett-und-blatt:eigene-quests` (`apps/web/src/lib/questCustom.ts`, höchstens 20, je Gerät, **nicht** im Pass und nicht auf dem Server); der Stand je Pass liegt wie bei allen Quests im Quest-Stand (`eigen:<kennung>`). Eine geschaffte Quest lässt sich nicht löschen (sie bleibt im Buch).
- **Teilen:** `encodeCustomQuest` macht daraus `1q~…` (höchstens 700 Zeichen), Link `#/questbuch?seite=eigene&quest=…`, `LinkDialog` zeigt QR und Link. Das Einlesen (`decodeCustomQuest`) läuft durch dieselbe Prüfung wie das Anlegen: ein gefälschter Text mit verbotener Belohnung oder Adresse im Titel wird nicht gelesen. Auf dem Gerät eines Kindes erscheint zuerst eine **Vorschau mit „Übernehmen“ oder „Verwerfen“**, erst dann steht sie unter „Offen“. Es gibt keine Suche und keine Liste fremder Quests.
- **Freitext (Titel, Beschreibung, Name):** kurz (40/120/24 Zeichen), Normalform ohne Steuerzeichen, abgelehnt werden Adressen, Mailadressen, `<>`, lange Zahlenfolgen (Telefonnummern) und Druckwörter (`freeTextProblem`). **Quests von Kindern mit eigenem Text bleiben auf dem Gerät des Kindes** (`customShareProblem`: teilbar nur mit Titel der Vorlage, ohne Beschreibung und Namen) – es gibt keinen Kanal von Kind zu Kind mit freiem Text.
- **Verträge:** `questContractChecks` prüft jede Definition mit `source: 'custom'` (`customDefProblem`: höchstens eine feste Belohnung, Stempel aus der Liste, Backzeit 5/10/15, Kinder nur Stempel, eine Gruppe nur mit Kennzeichnung, kein Fenster) und die Drucktexte; `customContractChecks(quests)` prüft Gültigkeit, Eindeutigkeit, Kinderregeln und Teilen-und-Einlesen. Tests: `packages/quests/test/custom.test.ts`, `tests/quest-eigene.test.ts`, `apps/web/test/customQuest.test.tsx`.

**Gemeinsame Zähler (Koop):** Eine Quest mit `coop` hat ein Ziel für die ganze Gruppe; angezeigt wird nur die **Summe**, nie ein Beitrag je Kind, keine Namen, keine Rangliste. Beiträge sind reine Zahlen, die nur wachsen (Maximum je Beitragsquelle, `mergeContributions`, Summe `coopSum` begrenzt am Soll).
- **Klasse:** Die Leitung wählt „Ziel für die ganze Klasse“ im Editor und gibt die Quest an ihre Klasse (Fenster „An eine Klasse geben“; nur eine Lehrkraft kann das, Kinder legen keine Klassen-Quests an). Server wie beim Klassenziel von Brezelbach (#857): `packages/online/src/classroom.ts` (`addClassCoop`, `removeClassCoop`, `reportCoop`, `ClassState.coop`, `ClassMember.coop`, `ClassView.coop`), Aktionen `coop`, `coopRemove`, `coopReport` in `apps/server/src/index.ts`. Höchstens fünf gemeinsame Quests je Klasse, Soll bis 500, Text (`spec`) höchstens 700 Zeichen aus `[A-Za-z0-9~_.-]` (die Quest als `1q~…`, die Geräte prüfen sie selbst, der Server liest sie nicht). Jedes Mitglied zählt auf dem eigenen Gerät wie bei jeder Quest und meldet nur seine **eigene Gesamtzahl** (`coopReport`); der Server behält je Mitglied das Maximum (Wiederholen schadet nie), deckelt am Soll, schließt die Leitung aus, lässt Beiträge gehender Mitglieder ohne Zuordnung in der Summe (`left`) und liefert in `ClassView.coop` nur `id`, `spec`, `target`, `sum`, `reachedAt` (`packages/online/test/classroom.test.ts` prüft, dass kein Beitrag je Kind und kein Name in der Sicht steht). Erreicht die Summe das Soll, gilt die Quest bei allen als geschafft (`done` wächst nur). Das Gerät führt die Quest als `koop:<Prüfsumme des Klassencodes>:<Kennung>` (`apps/web/src/lib/questCustom.ts`, `questCoop.ts`; der Klassencode besteht aus Emoji und passt nicht in Quest-Kennungen). Nimmt die Leitung die Quest weg, bleibt sie dort im Buch, wo sie schon geschafft ist. **Kein Schalter in `FREIGABEN`:** Je Kind liegt auf dem Server nur eine anonyme Zahl je Quest (an das Gerät gebunden wie `give` beim Klassenziel), die nie ausgeliefert wird, auch nicht an die Leitung.
- **Familie:** Es gibt keinen Familienweg auf dem Server. Eine Familien-Quest (Eltern wählen „Ziel für die ganze Familie“) zählt die **Pässe auf diesem Gerät** zusammen (`syncFamily`, jeder Pass zählt für sich, die Summe wird angezeigt); beim Erreichen des Solls gilt sie für alle Pässe des Geräts als geschafft. **Es fehlt:** die Summe über mehrere Geräte einer Familie (bräuchte eine Familiengruppe mit Server-Zähler oder den Briefkasten als Träger); bis dahin zählt jedes Gerät für sich.
- **Offen:** (1) ein Spiel als Filter in den Vorlagen („Spielt Schach“); (2) eigene Quests sind je Gerät, nicht je Pass; wer das Gerät teilt, sieht sie in jedem Pass; (3) Vergebene Rätselketten erscheinen weiter nur auf der Seite „Rätsel“; (4) der Familienbildschirm (Q3) kann eigene Quests später abholen, sobald die Seite im Repo startseite steht.
