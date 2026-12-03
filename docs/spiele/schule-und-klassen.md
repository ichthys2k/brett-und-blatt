# Klassen einer Schule zuordnen (#740)

Stand: 23.11.2026, Konzept mit Entscheidungen von Cornelius; S1 (#741), S2 (#742) und S4 (#744) umgesetzt, Stand in [`docs/CHRONIK.md`](../CHRONIK.md); übrige Schritte in Abschnitt 8.

## 1. Ziel

> Klassen sollen sich zu einer Schule zuordnen lassen (Cornelius, 23.11.2026)

Heute sind Schule und Klasse getrennt: Eine **Schule** ist eine Organisation (`packages/online/src/org.ts`, Durable Object `OrgRoom`, Art `schule`, Rollen für Turniere, Räume und Serien; Oberfläche „Online → Vereine“). Eine **Klasse** (`packages/online/src/classroom.ts`, Durable Object `ClassRoom`) lebt für sich mit ihrer Leitung, ihren Klassenausweisen (#152), dem Klassen-Login (#733), den Klassenkarten (#734) und den Anmeldewünschen (#735). Die Klassenausweise (mit Rettungscode und Passschlüssel jedes Kindes) liegen nur im Pass der Lehrkraft, die sie angelegt hat (Block `klassen`, `lib/classPasses.ts`).

Mit der Zuordnung soll eine Schule ihre Klassen überblicken, Lehrkräfte sollen sich gezielt vertreten können, und Schul-Tablets sollen alle Klassen der Schule auf einmal kennen.

## 2. Entscheidungen (Cornelius, 23.11.2026)

| Frage | Entscheidung |
|---|---|
| Wie kommt eine Klasse zur Schule? | **Klassenleitung beantragt, Schule bestätigt** (Betreiber oder Leitung der Schule). |
| Eigene Rolle? | **Ja, neue Rolle „Lehrkraft“** in der Organisation. |
| Was sieht die Schulleitung? | **Liste der Klassen** (Name, Klassenleitung, Zahl der Kinder), **Mitglieder je Klasse** (Spitzname, Bild), **Stempelwand** der Klassen. **Keine Lernstände.** |
| Vertretung | **Nur benannte Mitleitung:** Die Klassenleitung ernennt einzelne Lehrkräfte zur Mitleitung; nur sie bekommen die Klassenausweise. |
| Wer darf Mitleitung werden? | Bei einer zugeordneten Klasse **nur Lehrkräfte derselben Schule** (Rolle „Lehrkraft“); ohne Schule wie bisher jede Leitung der Klasse. |
| Schul-Tablets | **Schul-QR-Code** richtet ein Gerät für alle Klassen der Schule ein: Klasse wählen → Gesicht → vier Bilder. |
| Lösen | **Nur die Schule** (Betreiber oder Leitung) hebt die Zuordnung auf. |
| Mehrere Schulen | **Nein, genau eine Schule** je Klasse. |

## 3. Rolle „Lehrkraft“

- Neue Rolle `teacher` in `ORG_ROLES` (`packages/online/src/org-roles.ts`), Anzeige „Lehrkraft“, Hilfe „Kann eigene Klassen der Schule zuordnen und als Mitleitung andere Klassen der Schule vertreten.“ Rechte-Bündel: neues Recht `classes` (Klassen zuordnen); Turnier-Rechte bekommt sie nicht automatisch.
- Vergeben vom Betreiber oder (wenn die Schule es erlaubt) von der Leitung der Schule; also in `LEAD_GRANTABLE`.
- Die Rolle gibt es in jeder Organisation, die Oberfläche bietet sie nur bei Art `schule` an.

## 4. Zuordnen, bestätigen, lösen

```
Klassenleitung ── „Schule zuordnen“ (Code der Schule oder „meine Schulen“) ──► Worker
Worker: prüft, dass das Gerät Lehrkraft (oder Betreiber/Leitung) der Schule ist,
        legt in der Klasse `schoolRequest = { org, at }` an und in der Schule einen Eintrag „Klasse möchte dazu“
Schule (Betreiber/Leitung) ── „Bestätigen“ ──► Worker: setzt `ClassState.school = org`, in der Schule `classes[code] = { name, at }`
Schule ── „Lösen“ ──► Worker: entfernt beides; die Klasse bleibt bestehen
```

- **Daten:** `ClassState.school?: string` (Code der Organisation), `ClassState.schoolRequest?: { org: string; at: number }`; in der Organisation `classes?: Record<Klassencode, { name: string; at: number }>` und `classRequests?: …` (höchstens 50 Klassen je Schule, Anträge verfallen nach 30 Tagen).
- **Zwei Objekte, ein Weg:** Klasse und Schule sind getrennte Durable Objects. Der Worker führt jede Änderung in beiden aus (erst Schule, dann Klasse); scheitert der zweite Schritt, macht er den ersten rückgängig. Ein Abgleich beim Öffnen der Schulübersicht räumt Reste auf (Klasse sagt „andere Schule“ → Eintrag fällt aus der Schule).
- **Nur eine Schule:** Eine Klasse mit Schule kann keinen neuen Antrag stellen; erst muss die Schule lösen.
- **Lösen nur durch die Schule** (Betreiber oder Leitung). Wird die Klasse aufgelöst, verschwindet sie auch aus der Schule. Wird die Schule gelöscht, verlieren alle Klassen ihre Zuordnung.

## 5. Was die Schule sieht

- **Klassenübersicht** auf der Seite der Schule (`console/orgs/ConsoleOrg.tsx`, neuer Bereich „Klassen“, sichtbar für Betreiber und Leitung der Schule): Name, Klassenleitungen (Spitznamen), Zahl der Kinder, offene Anträge mit „Bestätigen“/„Ablehnen“, „Lösen“.
- **Klasse ansehen** (nur lesen): Mitglieder mit Spitzname und Bild, die Stempelwand (wie Mitglieder sie sehen, `ClassWall`). Der Worker prüft dafür die Rolle in der Schule (`orgRolesOf`) und `ClassState.school`; die Klasse liefert eine eigene Sicht `schoolView` **ohne** Pakete, Lernstände, fällige Karten, Räume, Anmeldekennungen und Geräte-Kennungen.
- **Datenschutz:** neuer Absatz in `components/LegalTexts.tsx` (Klassen einer Schule: was die Schulleitung sieht, wer zuordnet und löst).

## 6. Mitleitung mit Klassenausweisen

**Stand: umgesetzt (3.12.2026, #743, Paket #1140)** nach den Entscheidungen in 6.9: Logik in `packages/online/src/classroom.ts` (`setLead` mit Schulprüfung, `passRecipients`, `storePasses`, `mayReadPasses`, `dropPasses`, `passesView`), Worker `ClassRoom` (`apps/server/src/index.ts`: Aktionen `passes`, `setPasses`, Prüfung über `orgRolesOf`), Client `apps/web/src/lib/classPassesShare.ts` und `classCrypto.ts` (`PASSES_INFO`), Oberfläche `console/classes/ConsoleClass.tsx`; Tests `packages/online/test/classroom.test.ts` und `apps/web/test/classPassesCrypto.test.ts`.

### 6.1 Ausgangslage

- Die Klassenausweise (`ChildPass`: Spielercode, Rettungscode `syncCode`, Passschlüssel, Geräte-Kennung, Klassen-Login, Pseudonym) liegen nur im Pass-Block `klassen` der Leitung, mit deren Passschlüssel verschlüsselt (`lib/classPasses.ts`, `classPassesCore.ts`). Der Server kennt sie nicht. Eine zweite Leitung sieht heute keinen Ausweis.
- Jede Leitung hat ein ECDH-Schlüsselpaar (P-256): öffentlich in `ClassMember.key` (Aktion `setLeadKey`), privat im Pass-Block `klassenschluessel` (#224). `sealProgress`/`openProgress` in `lib/classCrypto.ts` verschlüsseln einen Inhalt einmal mit AES-GCM und packen den Zufallsschlüssel je Empfänger per Einmal-ECDH + HKDF ein; der Server sieht nur den Datensalat.
- `setLead` (`classroom.ts`) macht jedes Mitglied zur Leitung, wenn eine Leitung es verlangt; eine Schulprüfung gibt es nicht. Die Klasse kennt ihre Schule (`ClassState.school`, #741), die Rollen der Schule kennt nur der Organisations-Worker (`orgRolesOf`, Methode `OrgRoom.rolesOf`).

### 6.2 Grundsatz

Der Server **vermittelt und prüft nur Rechte**; er sieht nie Klartext und nie einen privaten Schlüssel. Die Ausweise einer Klasse liegen in **einem** verschlüsselten Block in der Klasse. Den Inhaltsschlüssel kann jede *aktuelle* Leitung mit Schlüssel öffnen, sonst niemand – auch nicht die Schulleitung, Betreiber der Plattform oder andere Mitglieder.

### 6.3 Ernennen (Prüfung im Worker)

1. Die Leitung der Klasse ernennt wie bisher (`setLead`, Oberfläche „Leitung ernennen“).
2. **Gehört die Klasse zu einer Schule** (`state.school`), fragt der Worker vor dem Eintragen die Rollen des Mitglieds in der Schule ab (`OrgRoom.rolesOf(token)`): erlaubt sind **Lehrkraft, Leitung und Betreiber** der **aktiven** Schule, sonst Fehler „Nur Lehrkräfte der Schule können Mitleitung werden.“ Das Entfernen einer Leitung ist nie geprüft. Das Mitglied bekommt dabei ein Merkmal `viaSchool: true` (in der Klasse gespeichert, nie in der Sicht), damit spätere Prüfungen (6.7) wissen, woher die Rolle kommt.
3. **Gehört die Klasse zu keiner Schule:** wie heute, jede Leitung darf jedes Mitglied ernennen (Entscheidung 23.11.2026). Ausweise teilen funktioniert dort genauso.
4. Die neue Leitung bringt ihren öffentlichen Schlüssel beim ersten Öffnen der Klasse mit (`setLeadKey`, wie heute automatisch). Bis dahin gilt sie als „ohne Schlüssel“ und bekommt noch keine Ausweise; die Oberfläche der Klassenleitung sagt „wartet auf den ersten Besuch von …“.

### 6.4 Der Block (Datenformat und Aktionen)

- **Inhalt:** nur die `ChildPass`-Einträge **dieser Klasse** (nie die anderer Klassen, nie fremde Pässe), als JSON mit Version: `{ v: 1, passes: ChildPass[] }`, gzip, dann dieselbe Hülle wie `sealProgress` (neuer Info-Text `brett-und-blatt/klasse/ausweise` für HKDF, damit der Block nie mit einem Lernstand verwechselt oder untergeschoben werden kann). Größe: 40 Kinder × etwa 400 Zeichen, gepackt weit unter 20 000 Zeichen; Grenze wie beim Lernstand **60 000 Zeichen** (`PROGRESS_MAX_CHARS`).
- **Empfänger:** alle Leitungen **mit Schlüssel**, höchstens `MAX_LEADS` (heute 4; wird für Ausweise auf **6** angehoben, Klassenleitung plus fünf Vertretungen reichen für jede Schule). Wer keinen Schlüssel hat, steht nicht im Block.
- **Speicher:** `ClassState.passes?: { blob: string; v: number; at: number; by: string; leads: string[] }`. `v` zählt hoch, `leads` sind die öffentlichen Kennungen der Empfänger (aus der äußeren Hülle gelesen, nicht vertrauenswürdig vom Client übernommen).
- **`passes` (lesen):** nur Leitungen. Antwort `{ blob, v, at, leads }` oder `null`. Mitglieder und Fremde bekommen `403`; die Sicht (`ClassView`) enthält für Nicht-Leitungen weder den Block noch `passes`-Angaben. Leitungen sehen in der Sicht nur `passes: { v, at, leads, missing }`, wobei `missing` die Leitungen nennt, die (noch) nicht im Block stehen.
- **`setPasses` (schreiben):** nur Leitungen, mit `base` = zuletzt gelesenes `v` (Vergleich und Tausch; sonst `409` und die Oberfläche liest und führt neu zusammen, so gehen bei gleichzeitigem Schreiben keine Ausweise verloren). Der Worker prüft: gültiges Base64url, ≤ 60 000 Zeichen, Hülle `v: 1` mit `to`-Schlüsseln, **jeder Empfänger ist eine aktuelle Leitung mit Schlüssel, und jede aktuelle Leitung mit Schlüssel, die nicht gesperrt ist (6.7), steht drin** – so kann kein Schreiber jemanden still auslassen oder einen Fremden hineinpacken. Rate-Limit wie bei `progress`.
- **Zusammenführen:** Jede Leitung öffnet beim Öffnen der Klasse den Block (`openProgress` mit ihrem privaten Schlüssel und dem neuen Info-Text), führt ihn mit ihrer Liste zusammen (`mergeChildPasses`, jüngeres `at` je Ausweis gewinnt) und legt ihn neu ab, **wenn sich etwas geändert hat** (`sameChildPasses` falsch) **oder wenn sie im Block fehlt/jemand dazukam** (`missing` nicht leer). Auch nach jedem Anlegen oder Ändern eines Ausweises (neue Karte, neues Bild, bestätigte Anmeldung, Pseudonym) legt die schreibende Leitung neu ab. Ein Block, den eine Leitung nicht öffnen kann (falscher Schlüssel, Alter), wird nicht überschrieben, sondern gemeldet („Ausweise der Klasse lassen sich nicht öffnen“) – verhindert, dass ein defekter Client die Ausweise für alle löscht.
- **Danach kann die Mitleitung alles, was die Klassenleitung mit Ausweisen kann:** Karten drucken, neue Bilder, neue Karte, Anmeldewünsche bestätigen (#733–#735). Der Pass-Block `klassen` der Mitleitung nimmt die zusammengeführten Ausweise der Klasse auf (so bleiben sie auch ohne Netz im eigenen Pass, wie bei der Klassenleitung).

### 6.5 Entfernen und Neu-Verschlüsseln

- **Wann:** Leitung wird abgewählt (`setLead(false)`), Mitglied wird entfernt, tritt aus, oder verliert die Rolle in der Schule (6.7).
- **Server (sofort, im selben Schritt):** der gespeicherte Block wird **gelöscht** (`passes` entfällt, `passesStale: true`), damit die Entfernte ihn nie mehr abrufen kann; ihr Schlüssel (`ClassMember.key`) fällt mit dem Mitglied weg. Bis zur Neuablage gibt es für die übrigen Leitungen keinen Block – das ist unkritisch, weil jede Leitung ihre Ausweise zusätzlich im eigenen Pass-Block hat.
- **Client (nächster Besuch der Klasse durch irgendeine Leitung mit Ausweisen):** die Leitung legt den Block **ohne die Entfernte** neu ab (`setPasses` mit `base` 0; `passesStale` fällt weg). Es wird immer mit einem frischen Zufallsschlüssel neu verschlüsselt, nie nur ein Empfänger gestrichen.
- **Was die Entfernte behält:** alles, was sie schon in ihrem Pass hat – Rettungscodes, Passschlüssel, Geräte-Kennungen der Kinder. Das lässt sich technisch nicht zurückholen. Deshalb sagt die Oberfläche **vor dem Entfernen** (Bestätigungsfenster) und danach (Hinweis in der Klasse): „X kannte die Ausweise der Klasse. Wer verhindern will, dass X sich damit anmeldet oder PINs zurücksetzt, stellt neue Karten aus (Leitung → Ausweise → Neue Karten, #734).“ Ohne diesen Schritt ändert sich für die Kinder nichts.
- **Die Klasse verlässt die Schule** (`detachClass`): Mitleitungen bleiben Leitung und behalten den Zugriff; die Schule hatte nie Zugriff auf Ausweise. Das steht im Bestätigungsfenster beim Lösen.

### 6.6 Wer was liest (Zugriffsmatrix)

| | Block `passes` | Schlüssel zum Öffnen | Sicht `passes`-Angaben |
|---|---|---|---|
| Leitung mit Schlüssel (nicht gesperrt) | ja | ja (eigener privater Schlüssel im Pass) | ja |
| Leitung ohne Schlüssel | ja (kann ihn aber nicht öffnen) | nein | ja |
| Mitglied, Fremde | **nein, 403** | nein | nein |
| Schulleitung, Betreiber der Schule | **nein** (nur `schoolView`, #742) | nein | nein |
| Betreiber der Plattform | Datensalat im Speicher, nicht lesbar | nein | – |
| Entfernte Leitung | nein; Kopie im eigenen Pass bleibt (6.5) | nur die alten | nein |

Tests (reine Logik in `packages/online/test/classroom.test.ts`, Verschlüsselung in `apps/web/test`): Nicht-Leitungen lesen und schreiben nichts; Fremde im `to` und fehlende Leitungen werden abgelehnt; `base` veraltet → `409`; Ernennen nur für Lehrkräfte der Schule; Entfernen löscht den Block und verlangt Neuablage; ein entferntes Mitglied kann den neuen Block nicht öffnen (`openProgress` → `null`); die Sicht enthält für Mitglieder nie `passes`.

### 6.7 Verliert die Mitleitung die Rolle in der Schule?

Mitleitungen mit `viaSchool` werden **bei jedem Lesen und Schreiben des Blocks** (nicht bei jedem Aufruf der Klasse) gegen die Schule geprüft (`OrgRoom.rolesOf`, kurz zwischengespeichert wie `roleCache`). Hat jemand die Rolle „Lehrkraft“ (bzw. Leitung/Betreiber) in der Schule verloren oder die Schule ist gesperrt, gilt sie als **gesperrt**: sie bekommt den Block nicht mehr, steht beim nächsten Neuablegen nicht mehr drin, und die Klassenleitung sieht „X ist keine Lehrkraft der Schule mehr – Zugriff auf Ausweise ruht“ mit dem Knopf „Leitung entziehen“. Ihre Leitungs-Rechte sonst (Pakete, Rangliste …) bleiben, bis die Klassenleitung sie entzieht; das schränkt nur das Heikelste ein. Das Prüfergebnis wird nicht gespeichert, es ist immer die aktuelle Antwort der Schule.

### 6.8 Datenschutz und Hinweise

- Neuer Absatz in `components/LegalTexts.tsx` (Klassen): Der Server legt einen verschlüsselten Block mit den Klassenausweisen ab, den nur die Leitungen der Klasse öffnen können; er speichert nur die unlesbaren Daten, den Zeitpunkt und die Kurzkennungen der Empfänger; mit dem Entfernen einer Leitung oder dem Auflösen der Klasse wird er gelöscht. Hinweis, dass entfernte Leitungen schon gelernte Ausweise behalten.
- Hinweis in der Oberfläche bei „Leitung ernennen“ (Schule: „Nur Lehrkräfte dieser Schule.“; Mitleitung bekommt Zugriff auf die Anmeldedaten der Kinder).
- Nicht ins offene Protokoll (`docs/protokoll.md`), nur eingetragene Origins; neue Aktionen im Klassen-Worker (`passes`, `setPasses`).

### 6.9 Entscheidungen (Cornelius, 3.12.2026)

1. **Rollenverlust:** Der Zugriff auf die Ausweise ruht (6.7); die übrigen Leitungsrechte bleiben, bis die Klassenleitung sie entzieht.
2. **Empfänger:** höchstens 6 (Klassenleitung plus fünf).
3. **Klasse ohne Schule:** Ausweise teilen gilt für jede ernannte Leitung.

Cornelius hat die Umsetzung am 3.12.2026 beauftragt („Arbeite die Issues ab“).

## 7. Schul-QR-Code für Klassengeräte

- Auf der Seite der Schule: „Schulgeräte einrichten“ mit Link und QR-Code `#/anmelden/schule/<Code der Schule>`.
- Das Gerät merkt sich die Schule (wie Klassen, `brett-und-blatt:geraet-klassen`, Eintrag mit Art „Schule“) und zeigt beim Anmelden zuerst die Klassen der Schule (öffentliche Aktion `classList` der Organisation: nur Klassenname und Code), dann wie bisher Gesichter und Bilder.
- Wer den Schulcode kennt, sieht die Klassennamen der Schule und damit die Gesichterlisten – so wie heute mit dem Klassencode. Das steht in der Datenschutzerklärung.

## 8. Schritte (Unter-Issues von #740)

| # | Schritt | Wartet auf |
|---|---|---|
| S1 #741 | Rolle „Lehrkraft“; Klasse beantragt, Schule bestätigt oder lehnt ab, nur die Schule löst; Klassenliste der Schule | – |
| S2 #742 | Schule sieht Mitglieder und Stempelwand ihrer Klassen (nur lesen) | S1 |
| S3 #743 | Mitleitung nur aus Lehrkräften der Schule; Klassenausweise verschlüsselt mit allen Leitungen teilen | S1 |
| S4 #744 | Schul-QR-Code: Schulgeräte kennen alle Klassen der Schule | S1 |

## 9. Was jeder Schritt beachten muss

- Logik rein und getestet in `packages/online/` (Klasse und Organisation), Worker nur als Vermittler; Gegenprobe mit zwei Browsern gegen den lokalen Server.
- Neue Aktionen nicht ins offene Protokoll (`docs/protokoll.md`), nur eingetragene Origins.
- Datenschutzerklärung je Schritt; Konsolen-Bausteine, Steuerkreuz und A; Konsolen-Gesamtprobe.
- Keine Lernstände, Pakete oder Anmeldekennungen an die Schule.
