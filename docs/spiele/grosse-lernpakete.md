# Große Lernpakete im Raum (#1177, H8c) – Entwurf

Stand: 3.12.2026. **Entschieden (Cornelius, 3.12.2026): A umsetzen, #1177 danach schließen.** A ist umgesetzt (`learnSampleNote` und Hinweis in `LearnPicker`, `packages/ui/src/packs/LearnPicker.tsx`); B und C werden nicht gebaut, solange keine Klasse an die Grenze stößt.

## 1. Frage

Der Lernstoff eines Klassenspiels (Option `lern`) ist heute auf **200 Einträge und 14 000 Zeichen** begrenzt. Sollen größere Pakete im Raum per Kennung über R2 geteilt werden (`PackageShare`), statt in der Option zu stehen?

## 2. Ist-Zustand am Code

- `encodeLearnOption` (`packages/engine/src/anki/learnItems.ts`) nimmt höchstens `LEARN_ENTRIES_MAX` = 200 Einträge und kürzt, bis der Text unter `LEARN_OPTION_MAX` = 14 000 Zeichen liegt. Es **bleiben die vorderen**; `LearnPicker.choose` mischt vorher (`rng.shuffle`). Ein großes Paket wird also nicht abgelehnt, sondern spielt mit einer **zufälligen Auswahl** von etwa 100–200 Einträgen.
- `learnOptionSpec` (`maxLength`, `validate`) und `decodeLearnOption` prüfen dieselbe Grenze im Browser und auf dem Server; der Raum prüft Optionen rein (`resolveOptions` in `packages/online/src/room.ts`), ohne etwas von außen zu laden.
- Der Stoff steht im **Spielstand** (nie in der Sicht). Der Raum speichert den Stand als Ganzes im Durable Object (`storage.put('room', …)` in `apps/server/src/index.ts`); ein Wert darf dort höchstens 128 KiB haben. Größere Stoffmengen würden also den Spielstand sprengen, nicht nur die Option.
- Online gehen an die Clients nur Name, Lernart und Anzahl (`redactLearnOption`).
- `PackageShare` (R2, bis `PACKAGE_MAX_BYTES` = 52 MiB, verschlüsselt, Schreibgeheimnis, TTL ein Jahr ohne Abruf) ist für Klassenpakete gebaut, nicht für Spielstoff: Der Server liest dort keinen Klartext.

## 3. Befund

Die Grenze ist weniger ein Ärgernis als es klingt:

- Eine Partie braucht wenige Einträge (Schatzleiter eine Leiter, Quiz-Spiele ein Dutzend Fragen). 100–200 zufällig gezogene Einträge reichen für eine Runde.
- Große Pakete lassen sich schon heute teilen, indem die Lehrkraft einen **Unterstapel** wählt (die Auswahl in `LearnPicker` arbeitet je Stapel).
- Was fehlt, ist nur die **Rückmeldung**: Im Auswahlfeld steht „Römer (500 Fragen)“, nach der Wahl „Es spielt: Römer (143)“. Dass es eine Auswahl ist, erklärt nichts.

## 4. Möglichkeiten

| | Idee | Aufwand | Wirkung | Risiko |
|---|---|---|---|---|
| **A** | Nichts am Format ändern; in der Auswahl zeigen „zufällig 143 von 500 Einträgen“ und bei Bedarf „Unterstapel wählen“ | klein (nur `LearnPicker`) | Lehrkraft versteht, was passiert | keines |
| **B** | Stoff beim Anlegen des Raums auf den Server hochladen (R2, Kennung `@<id>` statt Text); der Worker löst die Kennung vor dem Anlegen des Raums auf | groß: neuer Endpunkt mit Ratenbegrenzung und Lebensdauer, Auflösung im Worker, getrennte Grenzen für Browser und Server, Anpassung von `validate`/`redact` in jedem Spiel mit Lernstoff, Gegenprobe mit Server | mehr Einträge je Partie | Spielstand wächst (128-KiB-Grenze des Durable Object), neue Daten auf dem Server, neue Datenschutzfrage (Klartext von Lernstoff liegt in R2) |
| **C** | Grenze moderat anheben (z. B. 40 000 Zeichen / 600 Einträge) ohne R2 | mittel: Konstanten, Nachrichtengrößen und Spielstandgrößen prüfen | etwa dreimal so viele Einträge | Spielstand und WebSocket-Nachrichten wachsen; alte Räume bleiben gültig |

## 5. Empfehlung

**A umsetzen, B nicht bauen.** Der Stoff aus einem großen Paket wird ohnehin zufällig gezogen, die Partien brauchen nur wenige Einträge, und große Pakete lassen sich über Unterstapel teilen. B löst ein Problem, das in der Praxis vermutlich nicht auftritt, und bringt den Spielstand, den Server und den Datenschutz ins Spiel. C wäre ein Zwischenweg, falls eine Klasse an die Grenze stößt.

Ablauf bei Zustimmung:
1. A bauen (`LearnPicker`: Hinweis mit Zahl der verwendeten und vorhandenen Einträge, Hinweis auf Unterstapel).
2. #1177 mit Verweis auf dieses Dokument schließen oder auf `Zurückgestellt` setzen.
3. Falls später eine Klasse an die Grenze stößt: C, danach erst B.

## 6. Fragen an Cornelius

- Reicht die zufällige Auswahl, oder gibt es einen echten Fall (Paket, Klasse), in dem 200 Einträge zu wenig waren?
- Soll A umgesetzt und #1177 danach geschlossen werden?
