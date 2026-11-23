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

- **Ernennen:** wie heute „Leitung ernennen“ (`setLead`). Ist die Klasse einer Schule zugeordnet, prüft der Worker vor dem Ernennen, dass das Mitglied in der Schule die Rolle „Lehrkraft“ (oder Betreiber/Leitung) hat. Dafür braucht die Klasse die Geräte-Kennung des Mitglieds – die hat sie; die Prüfung läuft im Worker über `orgRolesOf`.
- **Ausweise teilen:** Jede Leitung hat schon ein Schlüsselpaar (P-256, öffentlich in `ClassMember.key`, privat im Pass-Block `klassenschluessel`, #224). Die Leitung, die Ausweise hat, legt sie in der Klasse als **einen verschlüsselten Block** ab (`sealProgress`-Verfahren aus `lib/classCrypto.ts`: Inhalt mit Zufallsschlüssel, dieser je Leitung per ECDH eingepackt; neue Aktion `passes`, höchstens 60 000 Zeichen, nur Leitungen dürfen schreiben und lesen). Jede Leitung führt den Block beim Öffnen der Klasse mit ihrer Liste zusammen (`mergeChildPasses`) und legt ihn neu ab, wenn sich etwas geändert hat oder eine Leitung dazukam.
- **Danach kann die Mitleitung alles, was die Klassenleitung mit Ausweisen kann:** Karten drucken, neue Bilder, neue Karte, Anmeldewünsche bestätigen (#733–#735).
- **Entfernen einer Mitleitung:** Der Block wird ohne sie neu verschlüsselt. Was sie schon kannte, behält sie (Rettungscodes); wer das ausschließen will, stellt neue Karten aus (#734). Die Oberfläche sagt das beim Entfernen.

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
