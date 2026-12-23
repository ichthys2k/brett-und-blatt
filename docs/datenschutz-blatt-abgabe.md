# Datenschutz: Antworten zum digitalen Arbeitsblatt abgeben

**Entwurf, von Cornelius freizugeben.** Stand 23.12.2026 (Issue #2247). Die Funktion ist gebaut, in Produktion aber aus (Schalter `blatt-abgabe`). Dieser Text steht noch nicht auf der Datenschutzseite (`apps/web/src/components/LegalTexts.tsx`); er wird erst mit der Freigabe veröffentlicht.

## Worum es geht

Die Klassenleitung kann ein Arbeitsblatt an ihre Klasse geben. Die Kinder lösen es am Gerät und können ihre Antworten an die Klassenleitung abgeben. Das ist freiwillig: Ohne Einwilligung und ohne den Knopf „Abgeben“ bleiben die Antworten wie bisher nur auf dem Gerät. Es wird nie von selbst gesendet.

## Was die Klassenleitung sieht

Unter dem Namen, den das Kind in der Klasse trägt:

- je Aufgabe die Antwort und ob sie richtig oder noch nicht richtig ist (bei offenen Aufgaben das eigene Urteil des Kindes),
- je Aufgabe, wie viele der Abgaben richtig sind.

Nicht dabei: Zeiten, Versuche, Noten, Punkte, Ranglisten, Notizen auf den Schreibflächen, alles Übrige aus dem Pass.

## Was der Server speichert

- **Die Antworten nur verschlüsselt.** Das Gerät des Kindes verschlüsselt sie für die Schlüssel der Klassenleitung (ECDH P-256, AES-GCM). Der Server kann sie nicht lesen.
- **Lesbar für den Server:** welches Mitglied (zufällige Kennung in der Klasse) zu welchem Blatt abgegeben hat, wann (nur für die Löschfrist, die Leitung bekommt den Zeitpunkt nicht) und wie groß der Block ist.
- **Das Blatt selbst** (Aufgaben samt Lösungen, Titel): liegt verschlüsselt unter `/pakete/…`; den Schlüssel dazu und den Titel merkt sich die Klasse und gibt den Schlüssel nur an Mitglieder. Der Server könnte das Blatt damit lesen, wie bei den Paketen der Klasse. Auf Arbeitsblätter gehören keine Namen oder Daten von Kindern.

## Löschen

Eine Abgabe wird gelöscht, wenn

- das Kind sie zurückzieht,
- das Kind die Klasse verlässt oder entfernt wird,
- die Leitung das Blatt zurücknimmt,
- die Klasse aufgelöst wird,
- spätestens 90 Tage nach der Abgabe.

Ein erneutes Abgeben ersetzt die alte Abgabe. Die Ansicht der Leitung speichert nichts Entschlüsseltes; wer die Antworten abschreibt oder fotografiert, ist dafür selbst verantwortlich.

## Einwilligungstext in der App (beim ersten Abgeben, je Klasse)

> Die Leitung deiner Klasse sieht dann unter deinem Namen in der Klasse, was du bei jeder Aufgabe geantwortet hast und ob es richtig ist. Zeiten, Versuche, Noten und deine Notizen gehen nicht mit. Die Antworten werden auf deinem Gerät verschlüsselt: Der Server kann sie nicht lesen, er merkt sich nur, dass und wann du abgegeben hast. Du kannst die Abgabe zurückziehen; spätestens nach 90 Tagen wird sie gelöscht. Kinder: bitte gemeinsam mit den Eltern lesen.

## Vor dem Einschalten zu klären

- Rechtsgrundlage und Einwilligung der Eltern an der Schule (DSB); die App kann das Alter nicht prüfen.
- Freitext: Antworten können frei Geschriebenes enthalten; nur die Leitung der geschlossenen Klasse liest sie (`docs/jugendschutz.md`).
