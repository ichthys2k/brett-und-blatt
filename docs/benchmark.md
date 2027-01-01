# Benchmark für alle Geräte

Unverlinkte Seite <https://spiele.lipponer.de/#/benchmark>: ein Knopf, dann läuft alles ohne Eingabe (sechs bis acht Minuten) und lädt
die Werte hoch.

## Ablauf

1. Rechenkern der Fabrik (große und wilde Fabrik, Millisekunden je Spielsekunde).
2. Stationen, jede frisch in einem Rahmen geladen, 6 s Einschwingen, 20 s Messung: Spieleliste (rollt), alte und neue Stadt Mutschelbach (Kamera
   dreht sich), beide von oben (Kamera 45 m entfernt, 35 m hoch), Greifenflug aus beiden (zum Mutschelhorn), große Fabrik, 3D-Spieltisch (`#/kulissen`), neue Stadt noch einmal (Wärme). Jede Adresse nennt die Stadt (`stadt=alt` bzw. `stadt=neu`);
   im Ergebnis heißen die Stationen der neuen Stadt `…-neu…`, die ohne „neu“ messen die alte.
3. Hochladen; die Seite zeigt ein vierstelliges Kennzeichen des Laufs.

**Vergleichsmessung** (zweiter Knopf, für langsame Geräte): 3D-Spieltisch und neue Stadt je ganz und mit `&ohne=klein`
(Pixeldichte 0,4), `&ohne=flach` (beleuchtete Stoffe gleichfarbig ohne Licht) und `&ohne=leer` (keine Szene). Wird es nur mit wenig
Bildpunkten schnell, bremst die Füllrate; mit „flach“ die Shader; bleibt auch „leer“ langsam, liegt es nicht an der Szene.

Damit Läufe vergleichbar sind, gilt in den Stationen (`?bench=1|weit|flug`, `packages/welt3d/src/grafik/bench.ts`) die Startstufe des Geräts
ohne Automatik und ohne Grenze der Bildrate. Ein Gerät, das im Spiel auf 30 Bilder begrenzt ist, kann hier mehr zeigen. Gespeicherte
Grafik-Einstellungen bleiben unberührt. Höchstens die Bildwiederholrate des Bildschirms ist messbar (`refresh`).

Nicht enthalten: Drachen- und Greifenflug, Online-Partien, Ton, VR.

Nach jeder 3D-Station lädt die Seite neu und macht von selbst weiter, damit Safari den Speicher freigibt. Lädt sie mitten in
einer Station neu, bekommt diese einen zweiten Versuch, danach zählt sie als nicht gestartet.

Der letzte Lauf bleibt einen Tag auf dem Gerät (`brett-und-blatt:benchmark`). Lädt die Seite mitten im Lauf neu, zeigt sie beim
nächsten Öffnen die gemessenen Stationen samt der, bei der er abbrach, und lädt sie hoch. Während eines Laufs lädt keine neue
Version die Seite neu. Das Ergebnis steht zusätzlich in einem Textfeld zum Markieren und Kopieren.

## Auswerten

```sh
curl -s https://brett-und-blatt.lipponer.workers.dev/benchmark
```

JSON-Liste, neueste zuerst; Format in `packages/online/src/benchmark.ts`. Gespeichert im Durable Object `LobbyRegistry` (Instanz
`benchmark`, keine Migration), höchstens 300 Läufe und 90 Tage; Abgelaufenes wird beim nächsten Lesen oder Schreiben gelöscht.
`hidden: true` heißt, die App war zwischendurch im Hintergrund (Lauf verwerfen). `ok: false` heißt, die Station ist in 90 s nicht
gestartet.

## Datenschutz

Gesendet wird nur beim Start des Tests. Wortlaut im Datenschutztext (Abschnitt „Leistungstest“, `LegalTexts.tsx`):

> Auf der Seite „Benchmark“ kannst du messen, wie gut die App auf deinem Gerät läuft. Nur wenn du den Test dort startest, schickt die App
> am Ende die Messwerte an den Spieleserver: Bildraten, Lade- und Rechenzeiten, Werte der 3D-Grafik, Browser, Gerätemodell, Grafikchip,
> Bildschirmgröße, Zahl der Prozessorkerne, ungefährer Arbeitsspeicher, Version der App, Zeitpunkt und ein zufälliges Kennzeichen des
> Laufs. Dein Name, dein Pass, eine Geräte-Kennung und deine IP-Adresse werden nicht mit gespeichert. Die Liste der Läufe ist offen
> abrufbar; gespeichert werden höchstens 300 Läufe für höchstens 90 Tage.
