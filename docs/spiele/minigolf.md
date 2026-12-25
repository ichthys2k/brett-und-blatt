# Minigolf (#2112)

Stand 24.12.2026 · Aufruf `#/minigolf` oder in Mutschelbach vor dem Nordtor · Code `packages/worlds/mutschelbach/src/golf/`, `src/ui/Golf.tsx`, `src/ui/GolfHud.tsx`

Minigolf ist seit dem 24.12.2026 ein begehbarer Park in Mutschelbach. Die frühere flache Fassung (sechs Bahnen, 20.12.; Räume reihum, 21.12.) ist ersetzt; die Adressen `#/minigolf` und `#/minigolf/<Code>` gelten weiter und öffnen den Park am ersten Abschlag.

## So spielt man

- Mit der eigenen Figur an den Abschlag gehen, „Abschlagen“ (E, LT oder antippen). Am Ball geht die Figur von selbst mit; „Aufhören“ lässt den Ball liegen, später geht es dort weiter.
- **Zielen:** Maus ziehen, wischen, rechter Stick oder A/D (Umschalt: schneller). **Schlagen:** Maustaste, Leertaste, Knopf „Schlagen“ oder RT halten, die Kraft pendelt, Loslassen schlägt. R, Z oder B bricht das Aufladen ab. Wer die Maustaste drückt und gleich zieht, schaut sich nur um.
- Punkte zeigen den Weg bis zur zweiten Bande. Nach dem Schlag folgt die Kamera dem Ball.
- Aus oder Wasser: ein Schlag dazu, weiter von der alten Stelle. Nach acht Schlägen ist die Bahn zu Ende. Nach der Bahn führt ein Knopf zur nächsten; man kann auch laufen, zuschauen oder Bahnen in beliebiger Folge spielen.
- Alle spielen gleichzeitig, Bälle stoßen sich nicht. Die Ergebniskarte ordnet nach Namen, ohne Plätze. Gespeichert wird nur die eigene beste Runde auf dem Gerät (`brett-und-blatt:minigolf-park-best`).

## Bahnen

Neun Bahnen aus dem Kenney-Minigolf-Kit, Par 26: Kleiner Buckel, Um die Ecke, Berg und Tal, Windmühle, Hohe Brücke, Burgtor (mit Schieber), Looping, Rutsche (mit Röhren), Sprung über den Teich. Achtzehn waren das Ziel; neun verschiedene sind besser als achtzehn ähnliche. Eine Bahn ist eine Liste von Stücken in `bahnen.ts`. Der Platz im Park ist mit neun Bahnen gut gefüllt, eine zweite Hälfte bräuchte eine weitere freie Fläche.

Nach neuen Modellen: `node scripts/3d/kenney-uebernehmen.mjs minigolf-kit <modell …>`, dann `node scripts/3d/minigolf-netze.mjs` (schreibt `golf/netze.json`, die Dreiecke für Ball und Figur), dann die Tests.

## Physik

`@brett-und-blatt/physik3d/roll` (`packages/physik3d/src/rollLight.ts`): ein Ball auf Dreiecksnetzen mit Höhen, Banden, Loch und bewegten Teilen, 240 feste Schritte je Sekunde. Es rechnet nur mit + − × ÷ und Wurzel, damit jedes Gerät genau denselben Weg bekommt (`Math.sin` weicht zwischen Browsern ab). Darum genügen sechs Zahlen je Schlag im Netz (`schlag.ts`). Hindernisse laufen nach der Uhr des Geräts; der Takt des Schlags fährt mit, darum stimmt das Ergebnis immer, auch wenn zwei Uhren abweichen und die Flügel beim Zuschauen etwas versetzt stehen. Das Modul kennt kein Minigolf und ist auch für rollende Kugeln im Hindernisrennen gedacht.

Effekte (`@brett-und-blatt/welt3d/effekte`): Staub, Funken, Spritzer, Konfetti, Kamerastoß und Vibration, ein Zeichenaufruf für alles; mit reduzierter Bewegung ohne Wackeln.

## Lage und Bauschutz

- Fläche `GOLFPARK` (`golf/sperre.ts`): x −63 bis −6,4, z −106 bis −64,4, freie Wiese westlich der Nordstraße. Am 24.12.2026 stand dort weder Erzeugtes noch Gebautes der gemeinsamen Baustelle.
- Der Park ist nur dazugestellt: Er ändert kein Gelände und keinen gespeicherten Eintrag. `bauSperren()` hält die Fläche mit `ganz: true` frei: keine Teile (auch lose), Gelände, Flächen, Wirkungen, Lebewesen oder Aufträge. Wegnehmen geht immer. Stünde dort beim Veröffentlichen doch schon etwas, bliebe es stehen.
- Gezeichnet wird der Park erst ab 130 m Nähe, in der Brille ab 14 m. In VR kann man herumgehen und zuschauen, nicht spielen.

## Schmuck (seit 25.12.2026)

`golf/deko.ts` beschreibt den mittelalterlichen Festplatz als Daten: Zeile für Zeile Modell, Mitte des Grundrisses, Größe und Drehung, gegliedert nach Rand, Eingang, Festplatz und je Bahn einer Szene. `fest` hält die Figur auf, `ZAEUNE` sind die Riegel am Rand. Am Bildschirm steckt alles in denselben Netzen wie die Bahnen; Flammen und Wimpelketten (`ui/GolfSchmuck.tsx`) kosten zwei Zeichenaufrufe. In der Brille zeigt `dekoFuerBrille` weniger, und nur, solange man im Park steht. Neue Teile dürfen Bahnen, Wege, Abschläge und Schilder nicht berühren (`test/golf.test.ts`, „Schmuck des Parks“). `sichtBloecke` hält Kamera und Ballkamera aus Türmen und Häusern.

Räume, die man im Park anlegt, behalten die Adresse `#/minigolf/<Code>` (`apps/web/src/lib/weltEinstieg.ts`), damit alle am ersten Abschlag ankommen.

## Netz und Schutz

Ereignisse `golf` (Schlag) und `golfkarte` (Schläge je Bahn), nur ganze Zahlen in festen Grenzen, geprüft in `sozial.ts`. In der öffentlichen Stadt zeigt die Karte nur die eigene Party, in privaten Räumen alle; siehe [`docs/jugendschutz.md`](../jugendschutz.md).

## Prüfen

- `corepack pnpm exec vitest run packages/worlds/mutschelbach/test/golf.test.ts packages/physik3d/test/roll.test.ts` – ein Löser locht jede Bahn in höchstens Par ein, zweimal rechnen ergibt denselben Weg, Fläche frei und geschützt.
- Im Browser: `window.__mutschelGolf.schlag(richtung, kraft)` und `.stand()`; VR-Budget mit `node scripts/welt-vr-messung.mjs mutschelbach` (Stelle `minigolf`).

## Offen

- Abnahme auf echten Handys und mit echtem Controller; Schwierigkeit mit Kindern ausprobieren (Looping und Brücke brauchen viel Kraft).
- Bahnen 10 bis 18, Spielen in VR.
