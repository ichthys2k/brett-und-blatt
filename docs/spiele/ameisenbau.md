# Ameisenbau

Stand 23.12.2026, Prototyp (#2259, letzte Etappe der Tier-Biome). Spielbar unter `#/welt/ameisenbau` und am Ameisenhügel der Miniaturwelt in Mutschelbach; bewusst nicht in Bibliothek und Startseite (`draft`).

Anlass war Cornelius' Wunsch nach einer Insekten-Miniaturwelt mit „Empires of the Undergrowth“ als Beispiel dafür, was möglich wäre. Übernommen ist nur die allgemeine Idee „Echtzeit-Strategie im Ameisenmaßstab“. Namen, Aussehen, Zahlen und Regeln sind eigene. Es gelten die [Leitplanken der Strategie-Spiele](strategie-spiele.md): nass statt besiegt, nur Teamwerte, jedes Volk sieht nur, was seine Ameisen sehen.

## Ziel und Ablauf

**Ziel:** Welches Volk lagert zuerst 1000 Krümel (kurz: 500) für den Winter ein? Nach 12 (8) Minuten gewinnt der größere Vorrat. Gezählt wird alles Eingelagerte, auch wenn es wieder ausgegeben ist: Ausbauen kostet also nie Punkte.

**Schleife:** Krümel holen → Arbeiterinnen schlüpfen lassen → der Platz wird knapp → Erde graben → aus dem Raum eine Kammer machen → mehr und schneller sammeln. Die Entscheidung ist jedes Mal dieselbe: jetzt ausbauen oder weitersammeln?

## Ameisen

| Ameise | Kosten | Aufgabe |
|---|---|---|
| Arbeiterin | 20 | sammelt, gräbt, richtet Kammern ein; sucht selbst nach Futter, wenn keines bekannt ist |
| Wächterin | 25, braucht eine Wachstube | spritzt Tautropfen; nasse Ameisen laufen heim, trocknen und machen weiter |
| Königin | – | legt die Eier; bleibt im Bau, dort wird niemand nass |

## Vorräte und Futter

Ein Vorrat (Krümel) und Plätze für Ameisen (Start 8, höchstens 38). Krümelhaufen (100) und Beeren (220) liegen draußen und wachsen nach einer Pause zum Teil nach. Die nahen Haufen kennt man von Anfang an, den Rest deckt das Erkunden auf.

## Graben und bauen

Der Bau ist ein Raster aus Erdblöcken. Graben lässt sich jeder Block, an den ein Gang führt; Steine bleiben. Aus dem Block wird ein freier Raum, manchmal liegt ein Samen darin (12 Krümel).

| Kammer | Kosten | Wirkung |
|---|---|---|
| Kinderstube | 40 | 6 Plätze mehr, Eier schlüpfen schneller |
| Vorratskammer | 50 | zusätzliche Abgabestelle, je Ladung 1 Krümel mehr |
| Pilzgarten | 60 | bringt von allein Krümel |
| Wachstube | 50 | erlaubt Wächterinnen |

## Gegner

Ein Bot in drei Stufen mit denselben Regeln und derselben begrenzten Sicht. Leicht sammelt gemütlich und spritzt nie, Mittel baut stetig aus, Schwer nutzt alle Kammern und Wächterinnen. Bot gegen Bot dauert eine Runde bis 1000 je nach Stufe etwa 5 bis 7,5 Minuten.

## Bedienung

| | Wählen | Losschicken | Bauen |
|---|---|---|---|
| Maus | Klick, Rahmen | Rechtsklick | Erde oder Raum anklicken, Knopf (Tasten im Knopf) |
| Finger | antippen, Knopf „Alle Arbeiterinnen“ | Ziel antippen | Erde oder Raum antippen, Knopf |
| Controller | A, X = Umkreis, LB = freie Arbeiterin | A, RT = vorrücken | RB = nächster Bauplatz, Steuerkreuz + A |

Eine Anleitung in fünf Schritten läuft in der ersten Minute mit.

## Umfang des Prototyps

**Drin:** eine Karte (Hindernisse und Funde je Runde anders), zwei Ameisenarten, vier Kammern, drei Bot-Stufen, zwei Rundenlängen, Maus, Finger und Controller, Weg hinein und zurück über den Ameisenhügel.

**Nicht drin:** Online-Runden, Speichern (Runde und Anleitung beginnen jedes Mal neu), VR, eigene Klänge und Musik, Kampagne, andere Insekten.

**Technik:** `packages/worlds/ameisenbau` auf `packages/strategie` (Vertrag `StratGame`, `useMatch`, `StratStage`). Alle Zahlen stehen in `src/data.ts`. Eingabe für Maus, Finger und Controller (`InputLayer`, `PadControls`) liegt jetzt gemeinsam in `packages/strategie/ui`.

## Mögliche nächste Schritte

1. Ausprobieren mit Kindern, danach Tempo und Zahlen nachstellen.
2. Aufträge statt nur Wettlauf, zum Beispiel „Bring die Beere vor dem Regen heim“.
3. Weitere Bewohner: Blattläuse, die Honigtau geben, Käfer als langsame Lastenträger, Regen als Ereignis.
4. Miteinander im selben Volk, danach zwei Völker online (die Technik der anderen Strategie-Spiele kann das schon).
5. Sachwissen: kurze Karten über echte Ameisen (Fach Biologie) im Sammelbuch.

## Offene Fragen an Cornelius

1. **Weiterbauen oder als Zugabe der Miniaturwelt lassen?** Empfehlung: erst mit ein paar Kindern spielen, dann entscheiden.
2. **Wettlauf gegen ein anderes Volk oder lieber gemeinsam gegen den Winter?** Empfehlung: als Nächstes gemeinsame Aufträge ohne Gegner; sie passen besser zu jüngeren Kindern, der Wettlauf bleibt wählbar.
3. **Sollen Wächterinnen bleiben?** Empfehlung: ja, aber auf „Leicht“ weiterhin ohne Spritzen.
4. **Online?** Empfehlung: erst, wenn das Spiel allein Spaß macht; dann zuerst zu zweit im selben Volk.
5. **Biologie-Karten einbauen?** Empfehlung: ja, kurz und freiwillig, nicht als Sperre im Spiel.
