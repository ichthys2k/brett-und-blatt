# Fremde Bestandteile

Brett & Blatt steht unter der AGPL-3.0. Einige Bestandteile stammen von anderen und stehen unter eigenen, damit verträglichen Lizenzen. Ihre Hinweise müssen bei jeder Weitergabe erhalten bleiben.

## chess.js

Schachregeln für das Spiel Schach (`packages/games/chess`). https://github.com/jhlywa/chess.js

```
Copyright (c) 2025, Jeff Hlywa (jhlywa@gmail.com)
All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice,
   this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE
ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE
LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR
CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF
SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS
INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN
CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)
ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE
POSSIBILITY OF SUCH DAMAGE.
```

Die Feldtabellen des Schach-Bots folgen der frei veröffentlichten „Simplified Evaluation Function“ von Tomasz Michniewski (Chess Programming Wiki).

## PVSnesLib und SNESMod (nur im SNES-ROM)

Bibliothek, Startcode und Klangtreiber im ROM von Brett & Blatt 16 (`apps/snes`), beim Bauen aus PVSnesLib 4.7.1 gelinkt. https://github.com/alekmaul/pvsneslib – SNESMod von mukunda, nach WLA DX übertragen von KungFuFurby.

```
Copyright (C) 2012-2026 Alekmaul

This software is provided 'as-is', without any express or implied
warranty.  In no event will the authors be held liable for any
damages arising from the use of this software.

Permission is granted to anyone to use this software for any
purpose, including commercial applications, and to alter it and
redistribute it freely, subject to the following restrictions:

1. The origin of this software must not be misrepresented; you
   must not claim that you wrote the original software. If you use
   this software in a product, an acknowledgment in the product
   documentation would be appreciated but is not required.
2. Altered source versions must be plainly marked as such, and
   must not be misrepresented as being the original software.
3. This notice may not be removed or altered from any source
   distribution.
```

## font8x8 (nur im SNES-ROM)

8×8-Schrift von Daniel Hepper, gemeinfrei (Public Domain). https://github.com/dhepper/font8x8 – die benötigten Zeichen stehen in `apps/snes/werkzeuge/schrift8x8.mjs`.

Snes9x und bsnes dienen nur als Prüfwerkzeuge in der CI und werden nicht weitergegeben.

## uqr

QR-Codes für Einladungen in Online-Räume (`apps/web`, `apps/xr`: Lobby-Fenster der VR-App) und für die gedruckten Plattenjahr-Karten (`packages/games/record-year`, #1112). https://github.com/unjs/uqr

```
MIT License

Copyright (c) Project Nayuki
Copyright (c) 2023 Anthony Fu <https://github.com/antfu>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## jsQR

QR-Codes mit der Kamera lesen, wo der Browser keinen eigenen `BarcodeDetector` hat (etwa Chrome am Linux-Desktop oder Firefox), erst bei Bedarf geladen (`apps/web/src/lib/qrScan.ts`, Paket `jsqr` Version 1.4.0). https://github.com/cozmo/jsQR

Copyright 2017 Cosmo Wolfe. Lizenz: **Apache License 2.0**, mit der AGPL-3.0 verträglich. Vollständiger Lizenztext: https://www.apache.org/licenses/LICENSE-2.0 (`LICENSE` im Paket).

## german-wordlist

Wörterbuch für Wortgitter (`packages/games/scrabble/src/dict/dawg.ts`, gebaut mit `packages/games/scrabble/scripts/build-dict.mjs`): „german-wordlist“, die Wortliste des Spiels Tanglet. https://github.com/enz/german-wordlist (Stand Commit `1071d87`, 13.09.2026). Großgeschrieben, ß als SS, nur Wörter aus 2 bis 15 Buchstaben A–Z und ÄÖÜ.

Lizenz: CC0 1.0 Universal (gemeinfrei, keine Bedingungen). https://creativecommons.org/publicdomain/zero/1.0/

## Narrenhof-Porträts (KI-erzeugt)

Gegner-Porträts im Narrenhof (`packages/games/color-sorter/src/ui/portraits/*.webp`): **KI-erzeugt** mit dem Bildgenerator von Canva (Canva AI, „generate image“) nach eigenen Bildbeschreibungen, Oktober 2026. Jede Figur hat ein Grundbild (schmunzelnd) und zwei daraus abgeleitete Fassungen (lachend, Lachkrampf). Die Figuren sind eigene Erfindungen bzw. Gestalten aus gemeinfreien Fabeln und Märchen (Reineke Fuchs, Froschkönig u. a.).

Nach den Nutzungsbedingungen von Canva gehören die Ergebnisse dem Ersteller; sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis gemäß Canva: Die Bilder sind KI-erzeugt.

## Brezelbach blüht (KI-erzeugt)

Die Bilder von Brezelbach (`apps/web/src/assets/brezelbach/*.webp`: Kulisse Backstube, Brezel, Laugenbrezel und 14 Gebäude): **KI-erzeugt** mit einem Gemini-Bildmodell (Google, „gemini-3.1-flash-image“) nach eigenen Bildbeschreibungen und mit drei Marktplatz-Feldern als Stilvorlage, November 2026. Auswahl und Zuschnitt durch Cornelius Lipponer; Werkzeuge in `scripts/grafik/` (Manifest `brezelbach.json`). Die Bilder zeigen Gebäude und Gegenstände ohne Personen; der Drache am Ofen ist eine eigene Erfindung. Dazu die Porträts der Bewohner (`apps/web/src/assets/brezelbach/bewohner/*.webp`: Biber, Dachs, Ofendrache, Eule, Fuchs, Gans, Igel), ebenso KI-erzeugt mit „gemini-3.1-flash-image“, November 2026, freigegeben durch Cornelius Lipponer (Manifest `brezelbach-bewohner.json`); die Figuren sind eigene Erfindungen (Tiere im Märchenstil), keine echten Personen. Dazu vier Jahreszeiten-Kulissen der Backstube (`backstube-fruehling|sommer|herbst|winter.webp`, Manifest `brezelbach-jahreszeiten.json`), ebenso KI-erzeugt mit „gemini-3.1-flash-image“ (eine Variante je Motiv), November 2026, freigegeben durch Cornelius Lipponer; ohne Personen. Dazu vier leere Dorflandschaften (`dorf-fruehling|sommer|herbst|winter.webp`, Manifest `brezelbach-dorf.json`) für das sichtbare Dorf, auf denen die Gebäudebilder stehen, ebenso KI-erzeugt, ohne Personen und Gebäude; dazu vier freigestellte Stadtränder je Stufe des Stadtrechts (`rang-staedtchen|stadt|reichsstadt|residenz.webp`, Manifest `brezelbach-rang.json`), ebenso KI-erzeugt („gemini-3.1-flash-image“, November 2026, freigegeben durch Cornelius Lipponer), ohne Personen; dazu die Weihnachtsoptik (`backstube-weihnacht`, `dorf-weihnacht`, `schneehaube`, `lichterkette`, `brezel-weihnacht`, Manifest `brezelbach-weihnacht.json`), ebenso KI-erzeugt, ohne Personen; dazu acht freigestellte Bilder Weihnachtsgebäck (`gebaeck-*.webp`, Manifest `brezelbach-gebaeck.json`), ebenso KI-erzeugt („gemini-3.1-flash-image“, November 2026, eine Variante je Motiv, die Printe einmal neu erzeugt, weil das erste Bild Buchstaben trug), ohne Personen; dazu acht freigestellte Bilder des Nikolaus von Brezelbach (`nikolaus-1…8.webp`, Manifest `brezelbach-nikolaus.json`, ein alter Bär im Gewand des heiligen Nikolaus, eine Variante je Motiv, die Stufen 1, 4 und 7 einmal neu, weil das erste Bild Dorfkulisse trug), ebenso KI-erzeugt, ohne Menschen; dazu das Bild des Sterns von Bethlehem (`stern-bethlehem.webp`, Manifest `brezelbach-stern.json`, eine Variante), ebenso KI-erzeugt; dazu fünf Szenen der Weihnachtsgeschichte und 13 geschnitzte Krippenfiguren (`szene-*.webp`, `krippe-*.webp`, Manifest `brezelbach-krippe.json`, eine Variante je Motiv, Melchior und der Stern neu erzeugt), ebenso KI-erzeugt; die Figuren sind eigene Bilder von Krippenfiguren nach der Weihnachtsgeschichte, keine echten Personen; dazu 14 verschneite Fassungen der Gebäude (`*-schnee.webp`, Manifest `brezelbach-schnee.json`, nach den Gebäudebildern als Vorlage) und drei Bilder vom Weg der Weihnachtsgeschichte (`weg-*.webp`, Manifest `brezelbach-weg.json`), ebenso KI-erzeugt; dazu zwei Bilder des Stalls im Dorfbild (`stall-leer.webp`, `stall-krippe.webp`, Manifest `brezelbach-stall.json`, eine Variante je Motiv), ebenso KI-erzeugt; dazu 14 freigestellte Ostereier (`ostern-ei-*.webp`, `ostern-suche-*.webp`) und sieben freundliche, lächelnde Fasnachtsmasken aus Holz (`fasching-maske-*.webp`), Manifest `brezelbach-feste1.json` (#959), ebenso KI-erzeugt („gemini-3.1-flash-image“, November 2026, eine Variante je Motiv, Auswahl und Selbstprüfung durch Claude auf Anweisung von Cornelius Lipponer); die Masken sind eigene Erfindungen nach der schwäbisch-alemannischen Fasnacht, ohne Personen; dazu das Porträt von Hinze dem Kater (`bewohner/hinze.webp`, Manifest `brezelbach-hinze.json`), Hinze und ein Kätzchen für das Dorfbild (`hinze-dorf.webp`, `kaetzchen-dorf.webp`) und die acht Angestellten der Kette „Holz für die Öfen“ als Symbole der Entdeckungskarte (`entdeckung-oven-1…8.webp`), Manifest `brezelbach-figuren1.json` (#959), ebenso KI-erzeugt („gemini-3.1-flash-image“, November 2026, je Motiv eine Variante, Hinze im Dorf und die Holzträgerin einmal neu erzeugt, weil das erste Bild Dorfkulisse statt freigestelltem Grund trug; Auswahl und Selbstprüfung durch Claude auf Anweisung von Cornelius Lipponer); die Figuren sind eigene Erfindungen (Tiere im Märchenstil), keine echten Personen. Dazu 12 Maibaum-Schilder (`mai-schild-*`, `mai-gold-*`) und 11 Bilder zum Erntedank (`erntedank-*`: fünf Gaben, fünf Bänder der Erntekrone, Erntetisch), Manifest `brezelbach-feste2.json` (#959, Charge 3), ebenso KI-erzeugt („gemini-3.1-flash-image“, November 2026, je Motiv eine Variante, Auswahl und Selbstprüfung durch Claude auf Anweisung von Cornelius Lipponer); ohne Personen und Schrift. Dazu 15 Pflanzenbilder und drei Stationen des Hofs (`apps/web/src/assets/hof/*.webp`: die fünf Grundpflanzen, zehn Kreuzungen, Mühle, Bienenhaus, Hühnerstall), Manifest `brezelbach-hof.json` (#988, #959), ebenso KI-erzeugt („gemini-3.1-flash-image“, November 2026, je Motiv eine Variante; Auswahl und Selbstprüfung durch Claude auf Anweisung von Cornelius Lipponer); freigestellte Gegenstände ohne Personen. Dazu die sechs Fest-Kulissen (`kulisse-fasching|ostern|mai|sommer|herbst|martin.webp`), das schriftlose Dorfschild (`dorfschild.webp`), der Sauerteig-Topf (`sauerteig-topf.webp`), die vier Gebäudestufen-Abzeichen (`stufe-bronze|silber|gold|krone.webp`) und alle 21 noch fehlenden Entdeckungs-Medaillons (`entdeckung-royal-hand`, `starter-kit`, `starter-kit-2`, `apprentices`, `golden-long`, `click-master`, `slot-1…3`, `meister-bakery`, `long-guild-day`, `guild-league`, `guild-day-plus`, `long-fest`, `guild-cap`, `meister-guilds`, `scriptorium-plus`, `sourdough-jar`, `warm-ovens`, `night-watch`, `meister-village`), Manifest `brezelbach-rest.json` (#1137, #959), ebenso KI-erzeugt („gemini-3.1-flash-image“, Dezember 2026, je Motiv eine Variante; Auswahl und Zuschnitt durch Cornelius Lipponer; Originale im privaten Repo `ichthys2k/brett-und-blatt-grafik`); ohne Personen und Schrift.

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Gemalte Bilder: Turmbau (KI-erzeugt)

Die Bilder von Turmbau (`packages/games/tower-climb/src/ui/bilder/*.webp`, Manifest `turmbau-brett.json`) und sein Wappen (`apps/web/src/wappen/tower-climb.webp`, Manifest `wappen.json`), #1364: **KI-erzeugt** nach eigenen Bildbeschreibungen, Dezember 2026, mit dem Modell „flux-2-klein-4b“ (Black Forest Labs, FLUX.2 [klein] 4B, Apache-2.0), lokal mit ComfyUI auf Cornelius' Rechner. Nach der Lizenz dürfen die Ergebnisse für jeden Zweck genutzt werden; Black Forest Labs beansprucht keine Rechte an ihnen. Auswahl der Varianten durch Claude im Auftrag von Cornelius Lipponer; nahtloses Überblenden der Kanten (Mauer, Wasser) durch Claude. Die Originale in voller Auflösung liegen im privaten Repo `ichthys2k/brett-und-blatt-grafik`. Landschaft, Bauwerke und Texturen ohne Personen und Schrift. Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt); ob an KI-erzeugten Bildern ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Gemalte Spielfelder: Enten-Rallye und Drachentürme (KI-erzeugt)

Die Ebenen der Spielfelder von Enten-Rallye (`packages/games/duck-rally/src/ui/bilder/*.webp`, Manifest `enten-rallye-brett.json`) und Drachentürme (`packages/games/dragon-towers/src/ui/bilder/*.webp`, Manifest `drachentuerme-brett.json`), #786, #1356, #1357: **KI-erzeugt** nach eigenen Bildbeschreibungen, Dezember 2026, je Motiv eine Variante. Das Flusswasser stammt aus dem Bildgenerator von Canva (Canva AI), Uferstreifen, Start-Steg und die acht Gummienten (`ente-*.webp`, Manifest `enten-rallye-enten.json`) aus dem Modell „flux-2-klein-4b“ (Black Forest Labs, FLUX.2 [klein] 4B, Apache-2.0), lokal mit ComfyUI auf Cornelius' Rechner erzeugt, alle übrigen Bilder aus „flux-2-klein-9b“ (FLUX.2 [klein] 9B) über Cloudflare Workers AI. Nach den Lizenzen von Black Forest Labs dürfen die Ergebnisse für jeden Zweck genutzt werden; Black Forest Labs beansprucht keine Rechte an ihnen. Auswahl durch Cornelius Lipponer; Freistellen, Zuschnitt (Eckbeschlag, Uferstreifen, Steg) und das nahtlose Überblenden der Kanten (Flusswasser, Uferstreifen) durch Claude. Die Originale in voller Auflösung liegen im privaten Repo `ichthys2k/brett-und-blatt-grafik`. Gegenstände, Tiere (Gummienten) und Texturen ohne Personen und Schrift.

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Die Schatzleiter (KI-erzeugt)

Die Bilder für Die Schatzleiter (`packages/games/treasure-ladder/src/ui/bilder/sl-*.webp`: Turm mit Leiter, Wirtin als Gastgeberin, Schatztruhe, Joker-Symbole, Sicherheitsstufe, Goldtaler): **KI-erzeugt** mit einem Gemini-Bildmodell (Google, „gemini-3.1-flash-image“) nach eigenen Bildbeschreibungen, Dezember 2026 (#1137, #769; Manifest `schatzleiter.json`, je Motiv eine Variante). Auswahl und Zuschnitt durch Cornelius Lipponer; die Originale in voller Auflösung liegen im privaten Repo `ichthys2k/brett-und-blatt-grafik`. Die Wirtin ist eine frei erfundene Märchenfigur (Dachs), keine echte Person.

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Rollenkarten „Wölfe im Schafspelz“ (KI-erzeugt)

Die Rollenbilder von Wölfe im Schafspelz (`packages/games/wolves-sheep/src/ui/cards/role-*.webp`: neun Rollen, Leithammel und Rückseite): **KI-erzeugt** mit einem Gemini-Bildmodell (Google, „gemini-3.1-flash-image“) nach eigenen Bildbeschreibungen, November 2026. Auswahl und Zuschnitt durch Cornelius Lipponer; Werkzeuge in `scripts/grafik/` (Manifest `rollenkarten.json`). Die Figuren sind eigene Erfindungen (Tiere im Märchenstil), keine echten Personen.

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Jahrmarkt-Symbole im Narrenhof (KI-erzeugt)

Die 70 Medaillon-Bilder für Lieferungen, Privilegien, Kuriositäten, Gefallen, Kunststücke und Übungen im Narrenhof (`packages/games/color-sorter/src/ui/items/*.webp`): **KI-erzeugt** mit einem Gemini-Bildmodell (Google, „gemini-2.5-flash-image“) nach eigenen Bildbeschreibungen, November 2026. Auswahl und Zuschnitt durch Cornelius Lipponer; Werkzeuge und Beschreibungen in `scripts/grafik/` (Manifeste `jahrmarkt.json`, `jahrmarkt-2.json` und `jahrmarkt-3.json`). Es sind Gegenstände und Requisiten ohne Personen.

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Kulissen im Narrenhof (KI-erzeugt)

Die fünf Hintergrundbilder des Narrenhofs (`packages/games/color-sorter/src/ui/kulissen/*.webp`: Jahrmarkt, Thronsaal, Hof, Lieferung, Narrenschule): **KI-erzeugt** mit einem Gemini-Bildmodell (Google, „gemini-2.5-flash-image“) nach eigenen Bildbeschreibungen, November 2026. Auswahl und Zuschnitt durch Cornelius Lipponer; Werkzeuge und Beschreibungen in `scripts/grafik/` (Manifest `kulissen.json`). Die Bilder zeigen leere Räume und Plätze ohne Personen.

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Narren-Porträts (KI-erzeugt)

Die 81 Narren im Narrenhof (`packages/games/color-sorter/src/ui/portraits/fool-*.webp`): **KI-erzeugt** mit einem Gemini-Bildmodell (Google, „gemini-3.1-flash-image“) nach eigenen Bildbeschreibungen und mit zwei Narrenhof-Porträts als Stilvorlage, November 2026. Auswahl und Zuschnitt durch Cornelius Lipponer; Werkzeuge und Beschreibungen in `scripts/grafik/` (Manifest `narren.json`). Die Figuren sind eigene Erfindungen (Hofnarren, Tiere und Märchenwesen), keine echten Personen. Die Gesichter der menschlichen Figuren sind frei erfunden.

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Bildkarten-Porträts (KI-erzeugt)

Bube, Dame und König des französischen Kartenbilds sowie Unter, Ober und König des deutschen Blatts (`packages/ui/src/cards/portraits/*.webp`, 24 Bilder): **KI-erzeugt** mit einem Gemini-Bildmodell (Google, „gemini-3.1-flash-image“) nach eigenen Bildbeschreibungen und mit einem Narrenhof-Porträt als Stilvorlage, November 2026. Auswahl und Zuschnitt durch Cornelius Lipponer; Werkzeuge in `scripts/grafik/`. Die Figuren sind eigene Erfindungen (Tiere in Königsgewändern), keine echten Personen.

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Wappen der Spielkacheln (KI-erzeugt)

Die Wappen auf den Kacheln der Startseite (`apps/web/src/wappen/*.webp`): **KI-erzeugt** mit einem Gemini-Bildmodell (Google, „gemini-3.1-flash-image“) nach eigenen Bildbeschreibungen, November 2026. Auswahl und Zuschnitt durch Cornelius Lipponer; Werkzeuge in `scripts/grafik/`. Sie zeigen allgemeine Sinnbilder (Schachpferd, Würfel, Drache u. a.), keine echten Personen und keine fremden Marken. Die Spiele selbst sind eigene Fassungen.

Die Wappen von Zehn Stufen, Obstglocke, Schatzleiter und Wissensrad (`apps/web/src/wappen/{ten-stages,fruit-bell,treasure-ladder,knowledge-wheel}.webp`, #781, #805): **KI-erzeugt** mit „gemini-3.1-flash-image“ (Google) nach eigenen Bildbeschreibungen, November 2026. Auswahl und Zuschnitt durch Cornelius Lipponer; Einträge `ten-stages`, `fruit-bell`, `treasure-ladder` und `knowledge-wheel` in `scripts/grafik/manifeste/wappen.json`, die Originale in voller Auflösung liegen im privaten Repo `ichthys2k/brett-und-blatt-grafik`. Eigene Sinnbilder (Treppe mit Karte, Glocke mit Obst, Leiter mit Schatztruhe, Wagenrad), keine echten Personen und keine fremden Marken.

Gemalte Bilder für Bot-Porträts und vier neue Spiele (#805; Issues #782, #783, #784, #785, #769): **KI-erzeugt** mit „gemini-3.1-flash-image“ (Google) nach eigenen Bildbeschreibungen, November 2026. Auswahl und Zuschnitt durch Cornelius Lipponer; Manifeste `bots.json` (Leiterwirt, Marktfrau, Rätselfreund, Schatzsucherin, `packages/ui/src/bots/portraits/bot-*.webp`), `obstglocke.json` (`packages/games/fruit-bell/src/ui/bilder/og-*.webp`), `wissensrad-brett.json` (`packages/games/knowledge-wheel/src/ui/bilder/wr-*.webp`), `maulwurfsgaenge-brett.json` (`packages/games/mole-tunnels/src/ui/bilder/mg-*.webp`) und `schatzleiter.json` (`packages/games/treasure-ladder/src/ui/bilder/sl-*.webp`); die Originale in voller Auflösung liegen im privaten Repo `ichthys2k/brett-und-blatt-grafik`. Eigene Motive (Fabeltiere im Uhrwerk-Stil, Früchte, Glocke, Medaillons, Erdgänge, Truhe, Taler), keine echten Personen und keine fremden Marken.

Das Wappen von Maulwurfsgänge (`apps/web/src/wappen/mole-tunnels.webp`, #568): **KI-erzeugt** mit der Bilderzeugung von Canva nach eigener Bildbeschreibung, November 2026. Auswahl aus drei Varianten und Zuschnitt durch Cornelius Lipponer; Eintrag `mole-tunnels` in `scripts/grafik/manifeste/wappen.json`, das Original in voller Auflösung liegt im privaten Repo `ichthys2k/brett-und-blatt-grafik`. Eigene Erfindung (Maulwurf mit Brille, Gängelabyrinth, Rübe), keine echten Personen und keine fremden Marken.

Das Wappen von Klostergarten (`apps/web/src/wappen/monastery-garden.webp`, #1015): **KI-erzeugt** mit der Bilderzeugung von Canva (Canva AI, Dezember 2026) nach eigener Bildbeschreibung, eine Variante; Eintrag `monastery-garden` in `scripts/grafik/manifeste/wappen.json`, das Original in voller Auflösung liegt im privaten Repo `ichthys2k/brett-und-blatt-grafik`. Eigene Erfindung (Keimling im Steinbeet unter einer Sonne), keine echten Personen und keine fremden Marken.

Das Wappen von Button Quiz (`apps/web/src/wappen/button-quiz.webp`): **KI-erzeugt** mit der Bilderzeugung von Canva (Canva AI, Dezember 2026) nach eigener Bildbeschreibung, eine Variante; Eintrag `button-quiz` in `scripts/grafik/manifeste/wappen.json`, das Original in voller Auflösung liegt im privaten Repo `ichthys2k/brett-und-blatt-grafik`. Eigene Erfindung (Hand auf einem roten Buzzer), keine echten Personen und keine fremden Marken.

Das Wappen von Der große Preis (`apps/web/src/wappen/grosser-preis.webp`, #2297): **KI-erzeugt** mit „gemini-3.1-flash-image“ (Google) nach eigener Bildbeschreibung, Dezember 2026, eine Variante; Eintrag `grosser-preis` in `scripts/grafik/manifeste/wappen.json`, das Original in voller Auflösung liegt im privaten Repo `ichthys2k/brett-und-blatt-grafik`. Eigenes Motiv (Pokal mit Münzen vor einer Fliesentafel), keine echten Personen und keine fremden Marken.

## Tischflächen (KI-erzeugt)

Die Tischflächen des Tavernen-Aussehens (`apps/web/src/assets/tische/*.webp`: Eichenholz, Nussholz, grüner Spielfilz): **KI-erzeugt** mit einem Gemini-Bildmodell (Google, „gemini-3.1-flash-image“) nach eigenen Bildbeschreibungen, November 2026. Auswahl und Zuschnitt durch Cornelius Lipponer; Werkzeuge und Beschreibungen in `scripts/grafik/` (Manifest `tische.json`). Sie zeigen schlichte, nahtlos kachelbare Oberflächenstrukturen ohne Gegenstände oder Personen.

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Bot-Porträts (KI-erzeugt)

Die 47 Porträts der Computergegner (`packages/ui/src/bots/portraits/bot-*.webp`): **KI-erzeugt** mit einem Gemini-Bildmodell (Google, „gemini-3.1-flash-lite-image“) nach eigenen Bildbeschreibungen und mit zwei Porträts aus Marktplatz und Narrenhof als Stilvorlage, November 2026 (#311). Auswahl und Zuschnitt durch Cornelius Lipponer; Werkzeuge und Beschreibungen in `scripts/grafik/` (Manifest `bots.json`). Die Figuren sind eigene Erfindungen (Fabeltiere als Uhrwerk-Automaten im barocken Gewand), keine echten Personen.

Das Porträt der Wühlmaus (`packages/ui/src/bots/portraits/bot-wuehlmaus.webp`, Maulwurfsgänge, #567) entstand im November 2026 mit der Bilderzeugung von Canva nach demselben Stil-Kopf; Auswahl aus drei Varianten und Zuschnitt durch Cornelius Lipponer, Eintrag `wuehlmaus` im Manifest `bots.json`, das Original liegt im privaten Repo `ichthys2k/brett-und-blatt-grafik`.

## Figuren des Märchenstammtischs (KI-erzeugt)

Die Porträts von Rübezahl, Rotkäppchen, dem Wolf, Baron Münchhausen, Rumpelstilzchen, Herr Schulz, dem Seehas, Till Eulenspiegel, Frau Holle, dem gestiefelten Kater, Mephisto und Doktor Faust (`packages/ui/src/stammtisch/portraits/mst-*.webp`, Märchenstammtisch, #1069): **KI-erzeugt** mit der Bilderzeugung von Canva (Canva AI, November 2026) nach den Bildbeschreibungen in den Manifesten `scripts/grafik/manifeste/maerchenstammtisch-probe.json` und `maerchenstammtisch-f2.json`, je eine Variante. Auswahl durch Cornelius Lipponer, Zuschnitt auf 3:4; die Originale liegen im privaten Repo `ichthys2k/brett-und-blatt-grafik`. Die Figuren stammen aus gemeinfreien Märchen, Sagen und Lügengeschichten (Grimm, Rübezahl-Sagen, Raspe/Bürger, Sieben Schwaben, Seehas-Sage, Eulenspiegel-Volksbuch, Perrault, Goethes „Faust“) und sind eigenständig gestaltet; keine echten Personen.

Die bewegten Fassungen (`packages/ui/src/stammtisch/bewegt/mst-*.webm|mp4`, bisher Rumpelstilzchen, #1395): **KI-erzeugt** aus den Porträts oben mit dem Modell „Wan 2.2 TI2V 5B“ (Wan-AI/Alibaba, Apache-2.0), Dezember 2026, lokal mit ComfyUI auf Cornelius' Rechner; Auswahl und Kodierung durch Claude. Nach der Apache-2.0-Lizenz dürfen die Ergebnisse für jeden Zweck genutzt werden. Sie stehen wie die Porträts unter CC BY-SA 4.0 (Brett & Blatt).

Die Raum-Hintergründe (`packages/ui/src/stammtisch/rooms/mst-raum-*.webp`, #1069 F6) sind ebenfalls **KI-erzeugt** mit Canva AI (Dezember 2026) nach dem Manifest `scripts/grafik/manifeste/maerchenstammtisch-raeume.json`, Auswahl durch Cornelius Lipponer; Originale im privaten Repo.

Die Bilder der Lieblingsstücke (`packages/ui/src/stammtisch/treasures/mst-stueck-*.webp`, Album-Kapitel „Märchenstammtisch“, #1069 F3) sind ebenfalls **KI-erzeugt** mit der Bilderzeugung von Canva (Canva AI, Dezember 2026) nach dem Manifest `scripts/grafik/manifeste/maerchenstammtisch-stuecke.json`, je eine Variante, Auswahl durch Cornelius Lipponer; Originale im privaten Repo `ichthys2k/brett-und-blatt-grafik`.

## Ersatzbilder ohne Alkohol im Narrenhof (KI-erzeugt)

Der Narrenhof-Mundschenk (`packages/games/color-sorter/src/ui/portraits/fool-cupbearer-1.webp`) und das Medaillon „Festschmaus“ (`packages/games/color-sorter/src/ui/items/tag-stock.webp`) ersetzen am 21.11.2026 zwei ältere Bilder mit Weinglas und Bierkrug (#329): **KI-erzeugt** mit der Bilderzeugung von Canva nach den berichtigten Bildbeschreibungen in `scripts/grafik/manifeste/narren.json` und `jahrmarkt-2.json`. Auswahl aus je drei Varianten und Zuschnitt durch Cornelius Lipponer; die Originale liegen im privaten Repo `ichthys2k/brett-und-blatt-grafik`. Der Mundschenk ist eine frei erfundene Figur, keine echte Person.

Der Geschenkkorb (`packages/games/color-sorter/src/ui/items/tag-giftBasket.webp`, jetzt mit Honigtopf und Brot) und die Tavernenwirtin im Marktplatz (`packages/games/marketplace/src/ui/figures/innkeeper.webp`, jetzt mit Brotlaib) ersetzen am 30.11.2026 zwei ältere Bilder mit Flasche bzw. Krug (#329): **KI-erzeugt** mit der Bilderzeugung von Canva (Canva AI, November 2026) nach den berichtigten Bildbeschreibungen in `scripts/grafik/manifeste/jahrmarkt-2.json` und `marktplatz-figuren.json`. Auswahl durch Cornelius Lipponer; die Originale liegen im privaten Repo `ichthys2k/brett-und-blatt-grafik`.

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Kulissen je Rubrik und Spiel (KI-erzeugt)

Die zwölf Hintergrundbilder je Rubrik und Spiel (`apps/web/src/assets/kulissen/*.webp` und `*@2x.webp`: Strategie, Karten, Familie, Mathe, Hafen, Acker, Bach, Nachtweide, Schreibstube, Sternwarte, Marktplatz, Würfelstube): **KI-erzeugt** mit einem Gemini-Bildmodell (Google, „gemini-3-pro-image“) nach eigenen Bildbeschreibungen, November 2026 (#316). Auswahl und Zuschnitt durch Cornelius Lipponer; Werkzeuge und Beschreibungen in `scripts/grafik/` (Manifest `kulissen-spiele.json`). Die Bilder zeigen leere Räume und Landschaften ohne Personen.

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Gemalte Kartenrücken (KI-erzeugt)

Die sechs gemalten Kartenrücken (`packages/ui/src/cards/backs/bub-ruecken-*.webp`: Tavernenlaterne, Burgsaal, Schreibstube, Schlossgarten, Jahrmarkt, Sternenhimmel): **KI-erzeugt** mit einem Gemini-Bildmodell (Google, „gemini-3-pro-image“) nach eigenen Bildbeschreibungen, November 2026 (#314). Erzeugt wird ein Viertel, der ganze Rücken entsteht durch Spiegeln (punktsymmetrisch). Auswahl und Zusammenbau durch Cornelius Lipponer; Werkzeuge in `scripts/grafik/` (Manifest `kartenruecken.json`). Es sind reine Ornamente ohne Figuren.

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Tischflächen, Ergänzung (KI-erzeugt)

Die Texturen für grünen Spielfilz (dunkel), roten Samtfilz, Schiefer und Marmor (jeweils hell und dunkel) in `apps/web/src/assets/tische/` sind wie die übrigen Tischflächen **KI-erzeugt**, hier mit „gemini-3-pro-image“ (Google), November 2026 (#313; Manifest `tische.json`).

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Siegerehrung und Pass (KI-erzeugt)

Die 12 Bilder für Siegerehrung, Urkunde und Pass-Einband (`apps/web/src/assets/ehrung/*.webp`: Pokale, Lorbeerkranz, Handschlag, Trostkerze, Turnierkelch, Siegel, Treppchen, Urkunde, Einband; Pokalschrank und Stempelkissen sind am 22.11.2026 mit dem Tavernen-Hauptmenü entfallen, #697): **KI-erzeugt** mit „gemini-3-pro-image“ (Google) nach eigenen Bildbeschreibungen, November 2026 (#315). Auswahl und Freistellen durch Cornelius Lipponer; Manifest `ehrung.json`. Es sind Gegenstände und Flächen ohne Personen.

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Grafschaft: Landschaften und Hofaufträge (KI-erzeugt)

Die sechs Landschaften der Plättchen (`packages/games/grafschaft/src/ui/land/*.webp`) und die 20 Vignetten der Hofaufträge (`…/auftraege/bub-grafschaft-q*.webp`): **KI-erzeugt** mit „gemini-3-pro-image“ (Google) nach eigenen Bildbeschreibungen, November 2026 (#318). Auswahl durch Cornelius Lipponer; Manifeste `grafschaft-land.json` und `grafschaft-auftraege.json`. Die Bilder zeigen Landschaften und Gegenstände ohne Personen.

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Marktstände: Waren und Stände (KI-erzeugt)

Die vier Waren (`packages/games/market-stalls/src/ui/waren/*.webp`: Brot, Käse, Äpfel, Fisch) und die vier Stand-Kulissen (`…/staende/stand-*.webp`): **KI-erzeugt** mit „gemini-3-pro-image“ (Google) nach eigenen Bildbeschreibungen, November 2026 (#318). Auswahl durch Cornelius Lipponer; Manifeste `marktstaende-waren.json` und `marktstaende-staende.json`.

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Flüsterwald: Medaillons, Brett und Wappen (KI-erzeugt)

Der Waldboden des Brettes (`packages/games/whisper-wood/src/ui/bilder/waldboden.webp`) sowie Krone, Schlüssel, Laute und Zauberstab (`…/ui/dinge/{crown,key,lute,wand}.webp`): **KI-erzeugt** mit „gemini-3-pro-image“ (Google); die übrigen neun Medaillons (`…/ui/dinge/*.webp`), die drei Bäume, Schloss und Dorf (`…/ui/bilder/{baum-eiche,baum-linde,baum-tanne,schloss,dorf}.webp`, freigestellt) und das Wappen (`apps/web/src/wappen/whisper-wood.webp`): **KI-erzeugt** mit „gemini-3.1-flash-image“ (Google); die Kulisse (`apps/web/src/assets/kulissen/fluesterwald.webp` und `fluesterwald@2x.webp`, Manifest `kulissen-spiele.json`) mit „gemini-3-pro-image“; alle nach eigenen Bildbeschreibungen, November 2026 (#711). Auswahl durch Cornelius Lipponer; Manifeste `fluesterwald-boden.json`, `fluesterwald-teile.json`, `fluesterwald-dinge.json` und Eintrag `whisper-wood` in `wappen.json`, die Originale in voller Auflösung liegen im privaten Repo `ichthys2k/brett-und-blatt-grafik`. Eigene Motive (Alltags- und Märchengegenstände, Bäume, Gebäude), keine echten Personen und keine fremden Marken.

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Rübenacker: Karten und Teile (KI-erzeugt)

Die vier Karten (`packages/games/turnip-patch/src/ui/karten/*.webp`) und die zehn freigestellten Teile (`…/teile/*.webp`: sechs Hasen, Maulwurf, Erdhügel, Rübe, Zaunpfahl): **KI-erzeugt** mit einem Gemini-Bildmodell (Google) nach eigenen Bildbeschreibungen, November 2026 (#318). Auswahl durch Cornelius Lipponer; Manifeste `ruebenacker-karten.json` und `ruebenacker-teile.json`. Die Figuren sind eigene Erfindungen (Tiere im Märchenstil).

Das Spielbrett in Ebenen (`packages/games/turnip-patch/src/ui/brett/*.webp`: Königsgarten mit Rübenhügel, Trittplatte, Lochrand, Drehscheibe, Loch, Deko) und die Karte „Rübe drehen“: **KI-erzeugt** mit dem Bildgenerator von Canva nach eigenen Bildbeschreibungen, November 2026. Auswahl und Zuschnitt durch Cornelius Lipponer; Manifeste `ruebenacker-acker.json`, `ruebenacker-brett.json` und `ruebenacker-karten.json`. Lizenz wie die übrigen Inhalte (CC BY-SA 4.0), soweit Rechte bestehen.

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Avatare der Spielerinnen und Spieler (KI-erzeugt)

Die 76 Tavernengäste (`apps/web/src/assets/avatare/avatar-*.webp`, ein Tier je bisherigem Emoji-Avatar): **KI-erzeugt** mit „gemini-3.1-flash-lite-image“ (Google) nach eigenen Bildbeschreibungen, November 2026 (#312). Auswahl durch Cornelius Lipponer; Manifest `avatare.json`. Die Figuren sind eigene Erfindungen (Tiere in einfacher Reisekleidung), keine echten Personen.

Die bewegten Fassungen (`apps/web/src/assets/avatare/bewegt/avatar-*.webm|mp4`, bisher Fuchs und Hase, #1395): **KI-erzeugt** aus den Standbildern oben mit dem Modell „Wan 2.2 TI2V 5B“ (Wan-AI/Alibaba, Apache-2.0), Dezember 2026, lokal mit ComfyUI auf Cornelius' Rechner; nahtlose Schleife und Kodierung durch Claude (`scripts/grafik/schleife.mjs`). Nach der Apache-2.0-Lizenz dürfen die Ergebnisse für jeden Zweck genutzt werden. Sie stehen wie die Standbilder unter CC BY-SA 4.0 (Brett & Blatt).

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Gemalte Spielfiguren der Brettspiele (KI-erzeugt)

Die Figurensätze (Holz, Metall, Märchen) für Schach, Vierer-Schach, Dame, Mühle, Reversi, Go, Ludo, Vier in einer Reihe, Chinesisches Dame, Tic-Tac-Toe und Schiffe versenken (`packages/games/<spiel>/src/ui/figuren/*.webp`, zusammen 120 Bilder): **KI-erzeugt** mit „gemini-3.1-flash-lite-image“ (Google) nach eigenen Bildbeschreibungen, November 2026 (#325), freigestellt über grünen Grund. Auswahl durch Cornelius Lipponer; Manifeste `figuren-*.json`.

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Bilder der Quartett-Karten (KI-erzeugt)

Die Kartenbilder der Sets Tiere, Weltraum, Bibel und Dinosaurier (`content/quartett/bilder/<set>/bub-quartett-*.webp`, je 32): **KI-erzeugt** mit „gemini-3.1-flash-lite-image“ (Google) nach eigenen Bildbeschreibungen, November 2026 (#319). Auswahl durch Cornelius Lipponer; Manifeste `quartett-*.json`. Sie gehören zu den Inhaltspaketen und lassen sich mit den Karten nach Anki exportieren.

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Drachenspiel-Karten (KI-erzeugt)

Die 234 Kartenbilder des Drachenspiels (`packages/games/drachenspiel/src/ui/karten/bub-ds-*.webp`): **KI-erzeugt** mit „gemini-3.1-flash-lite-image“ (Google) nach eigenen Bildbeschreibungen, November 2026 (#309). Auswahl durch Cornelius Lipponer; Manifest `drachenspiel-karten.json`. Die Figuren sind eigene Erfindungen (Tiere im Märchenstil), keine echten Personen.

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Almendra


Zierschrift für Überschriften im Aussehen „Taverne“ (`apps/web`), über `@fontsource/almendra`. https://github.com/fontsource/font-files

```
Copyright (c) 2011-2012, Ana Sanfelippo (anasanfe@gmail.com), with Reserved Font Name 'Almendra' Almendra-Italic.ttf: Copyright (c) 2011-2012, Ana Sanfelippo (anasanfe@gmail.com), with Reserved Font Name 'Almendra' Almendra-Bold.ttf: Copyright (c) 2011-2012, Ana Sanfelippo (anasanfe@gmail.com), with Reserved Font Name 'Almendra' Almendra-BoldItalic.ttf: Copyright (c) 2011-2012, Ana Sanfelippo (anasanfe@gmail.com), with Reserved Font Name 'Almendra'

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```

## sql.js

SQLite als WebAssembly zum Lesen und Schreiben von Anki-Paketen (`apps/web`, wird erst beim Import oder Export geladen). https://github.com/sql-js/sql.js (SQLite selbst ist gemeinfrei.)

```
MIT License

Copyright (c) 2017 sql.js authors (see AUTHORS)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## fflate

ZIP-Dateien packen und entpacken für Anki-Pakete und die Word-Dateien der Arbeitsblätter (#2247; `apps/web`). https://github.com/101arrowz/fflate

```
MIT License

Copyright (c) 2026 Arjun Barrett

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## KaTeX

Formeln `\(…\)` und `\[…\]` in Anki-Karten setzen (`apps/web`, Version 0.18.11, erst bei Bedarf geladen, Schriften aus dem Paket). https://github.com/KaTeX/KaTeX

```
The MIT License (MIT)

Copyright (c) 2013-2020 Khan Academy and other contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Anthropic TypeScript SDK (@anthropic-ai/sdk)

Aufruf von Claude für „Lernkarten mit KI erzeugen“ (`apps/web/src/lib/ai/aiGenerate.ts`, nur bei Gebrauch nachgeladen). https://github.com/anthropics/anthropic-sdk-typescript – Apache License 2.0, Copyright Anthropic, PBC. Lizenztext: https://www.apache.org/licenses/LICENSE-2.0

## ts-fsrs

Wiederholungsplanung nach FSRS-6 für den Karteikasten (`packages/engine`, Version 5.4.2). https://github.com/open-spaced-repetition/ts-fsrs

```
MIT License

Copyright (c) 2023-present Open Spaced Repetition

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## fzstd

zstd entpacken für Anki-Pakete im neuen Format (`apps/web`). https://github.com/101arrowz/fzstd

```
MIT License

Copyright (c) 2020 Arjun Barrett

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## @bokuweb/zstd-wasm

zstd packen für Anki-Pakete im neuen Format (`apps/web`, wird erst beim Export in diesem Format geladen). https://github.com/bokuweb/zstd-wasm – Lizenz laut Paketangabe MIT (das Paket liefert keine eigene Lizenzdatei mit); enthält die Referenzbibliothek Zstandard von Meta Platforms (BSD-3-Clause, https://github.com/facebook/zstd), als WebAssembly übersetzt.

```
MIT License

Copyright (c) bokuweb

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Wappenhäuser-Champions im Drachenspiel (KI-erzeugt)

Die Porträts der fünf Champions der Wappenhäuser im Drachenspiel (`packages/games/drachenspiel/src/ui/champions/*.webp`: Bär für Haus Eichenhain, Seeotter für die Seefahrergilde, Hahn für die Dorfgemeinschaft Hahnfeld, Wüstenluchs für die Fernländer Karawane, Hirschkäfer für den Schwarm vom Moorbach): **KI-erzeugt** mit einem Bildmodell nach eigenen Bildbeschreibungen, November 2026. Auswahl durch Cornelius Lipponer; Manifest und Prompts in `scripts/grafik/manifeste/drachenspiel-champions.json`. Die Figuren sind eigene Erfindungen (Fabeltiere in heraldischer Turnierrüstung), keine echten Personen.

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Marktplatz-Figuren (KI-erzeugt)

Die fünf Porträts der Nebenfiguren für das Spiel Marktplatz (`packages/games/marketplace/src/ui/figures/*.webp`: Ausrufer, Tavernenwirtin, Abt Esel, König Löwe, Hofnarr): **KI-erzeugt** mit einem Bildmodell nach eigenen Bildbeschreibungen im Narrenhof-Ölstil, November 2026. Auswahl durch Cornelius Lipponer; Werkzeuge und Beschreibungen in `scripts/grafik/` (Manifest `marktplatz-figuren.json`). Die Figuren sind eigene Erfindungen (Fabeltiere im mittelalterlichen Gewand), keine echten Personen.

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Marktplatz-Feldgrafiken (KI-erzeugt)

Die 15 Fachwerkhäuser, Zunftwerkstätten und Ortsgrafiken für das Spiel Marktplatz (`packages/games/marketplace/src/ui/fields/*.webp`: Bäcker, Weber, Imker, Schuster, Schmiede, Steinmetze, Mühle, Brücke, Marktwaage, Taverne, Stadttor, Kerker, Jahrmarkt, Burgwache, Waldweg): **KI-erzeugt** mit einem Bildmodell nach eigenen Bildbeschreibungen im Narrenhof-Ölstil, November 2026. Auswahl durch Cornelius Lipponer; Werkzeuge und Beschreibungen in `scripts/grafik/` (Manifest `marktplatz-felder.json`). Die Bilder zeigen Fachwerk-Architektur und Zunfthäuser im Fabeltier-Königreich Brezelbach.

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Raum-Kulissen (KI-erzeugt)

Die drei zusätzlichen Raumkulissen (`apps/web/src/assets/raeume/*.webp`: Burgsaal, Bibliothek & Schreibstube, Schlossgarten): **KI-erzeugt** mit einem Bildmodell nach eigenen Bildbeschreibungen im Narrenhof-Ölstil, November 2026. Auswahl durch Cornelius Lipponer; Werkzeuge und Beschreibungen in `scripts/grafik/` (Manifest `raeume.json`). Die Bilder zeigen leere Räume und Gärten ohne Personen, Tiere oder Text.

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Spieltische im Drachenspiel (KI-erzeugt)

Die zwölf Spieltische des Drachenspiels (`packages/games/drachenspiel/src/ui/tische/tisch-<haus>-hoch.webp` und `tisch-<haus>-quer.webp` für Arena, Wald, Meer, Bauernhof, Wildnis und Krabbeltiere; die Originale in voller Auflösung und alle Varianten liegen im privaten Repo `ichthys2k/brett-und-blatt-grafik`): **KI-erzeugt** mit „gemini-3.1-flash-image“ (Google) nach eigenen Bildbeschreibungen im Storybook-Fantasy-Stil, November 2026 (#426, #427). Auswahl und Zuschnitt durch Cornelius Lipponer; Manifest und Prompts in `scripts/grafik/manifeste/drachenspiel-tische.json`. Die sechs Querformate wurden am 16.11.2026 für scharfe Darstellung am Desktop in 4K mit „gemini-3-pro-image“ neu gemalt (der bisherige Tisch diente als Vorlage; Manifest `scripts/grafik/manifeste/drachenspiel-tische-4k.json`, Ablage 3840 × 2160). Die Bilder zeigen leere Spieltische mit farbiger Matte und der Ausstattung des jeweiligen Wappenhauses, ohne Personen, Tiere, Figuren, Text oder Interface-Elemente.

Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt). Hinweis: Die Bilder sind KI-erzeugt; ob an ihnen ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.




## ts-json-schema-generator

Nur Werkzeug beim Entwickeln: erzeugt `docs/protokoll.schema.json` aus `packages/online/src/protocol.ts` (`scripts/protokoll-schema.mjs`); nicht in der Web-App oder im Server enthalten. https://github.com/vega/ts-json-schema-generator

```
The MIT License

Copyright (c) 2019, TypeScript JSON Schema Generator

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

## @noble/hashes und @noble/ciphers (nur im Plasma-Widget)

SHA-256, HKDF und AES-GCM für den Pass-Abgleich des KDE-Plasma-Widgets (`apps/plasma`, #1028), weil QML kein Web Crypto kennt. https://github.com/paulmillr/noble-hashes, https://github.com/paulmillr/noble-ciphers

```
The MIT License (MIT)

Copyright (c) 2022 Paul Miller (https://paulmillr.com)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the “Software”), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```


```
The MIT License (MIT)

Copyright (c) 2022 Paul Miller (https://paulmillr.com)
Copyright (c) 2016 Thomas Pornin <pornin@bolet.org>

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the “Software”), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

## three.js, React Three Fiber, @react-three/xr (VR-App, 3D-Schach)

Nur in der VR-App `apps/xr` (#339), nicht in der Web-App oder im Server. Alle unter der MIT-Lizenz; der Lizenztext unten gilt jeweils mit dem genannten Urheberhinweis.

- **three.js** – Copyright © 2010-2024 three.js authors – https://github.com/mrdoob/three.js
- **@react-three/fiber**, **its-fine**, **tunnel-rat** – Copyright (c) 2019–2025 Poimandres – https://github.com/pmndrs/react-three-fiber
- **@react-three/xr**, **@pmndrs/xr**, **@pmndrs/pointer-events**, **@pmndrs/handle** – Copyright 2024 Bela Bohlender – https://github.com/pmndrs/xr
- **zustand**, **suspend-react** – Copyright (c) 2019/2021 Paul Henschel – https://github.com/pmndrs/zustand

Der Quest-Nachbau aus @react-three/xr (IWER mit Font-Awesome-Symbolen) wird nur beim Entwickeln geladen; der Build ersetzt ihn durch ein leeres Modul (`apps/xr/vite.config.ts`). Die Taverne der VR-App besteht aus selbst gebauten einfachen Körpern und gemalten Texturen – **keine fremden 3D-Modelle**. Die 3D-Würfel der Spielhelfer (`packages/dice3d`, #811) nutzen three.js mit selbst gebauten Körpern und gezeichneten Zahlen; die Klötzchen-Spielfigur (`packages/figur3d`, #1587) baut ihre Quader ebenfalls selbst (keine fremden Modelle). Das 3D-Schach der Web-App (`packages/schach3d`, #710) nutzt three.js und React Three Fiber ebenfalls; seine Figuren sind Monster aus „Ultimate Monsters“ von Quaternius unter CC0 1.0 (Herkunft in `packages/schach3d/src/modelle/LIZENZ.md`).

```
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## stockfish (stockfish.js)

Starker Schach-Zusatz-Bot („Stockfish (Großmeister)“) als WebAssembly in einem eigenen Web Worker (`apps/web/src/lib/stockfishBot.ts`, Paket `stockfish` Version 19.0.1, genutzt wird `stockfish-19-lite-single.js` + `.wasm`, erst bei Bedarf geladen). https://github.com/nmrugg/stockfish.js (auf Basis von Stockfish, https://github.com/official-stockfish/Stockfish).

**Lizenz & Verträglichkeit:** Stockfish steht unter der **GNU General Public License Version 3 (GPL-3.0)**. Sowohl GPL-3.0 (Abschnitt 13, *„Remote Network Interaction; Use with the GNU General Public License“*) als auch die Lizenz dieses Projekts (**AGPL-3.0**, ebenfalls Abschnitt 13) erlauben ausdrücklich das Verbinden beider Lizenzen zu einem gemeinsamen Werk: Das Gesamtwerk unterliegt der AGPL-3.0, während für den Stockfish-Bestandteil weiterhin die GPL-3.0 gilt. Vollständiger Lizenztext: https://www.gnu.org/licenses/gpl-3.0.txt (`Copying.txt` im Paket).

Die vier Hauskraft-Medaillons des Drachenspiels (`packages/games/drachenspiel/src/ui/hauskraefte/kraft-<haus>.webp` für Wald, Meer, Wildnis und Krabbeltiere; das Küken des Bauernhofs ist das Kartenbild `karten/bub-ds-token_chick.webp`; die Originale in voller Auflösung und alle Varianten liegen im privaten Repo `ichthys2k/brett-und-blatt-grafik`): **KI-erzeugt** mit „gemini-3.1-flash-image“ (Google) nach eigenen Bildbeschreibungen im Storybook-Fantasy-Stil, November 2026 (#467). Auswahl und Zuschnitt durch Cornelius Lipponer; Manifest und Prompts in `scripts/grafik/manifeste/drachenspiel-hauskraefte.json`. Die Bilder zeigen je ein Symbol ohne Personen, Text oder Rahmen.

## EmulatorJS und Snes9x

Easter Egg „Brett & Blatt 16“ (#596): Das SNES-ROM aus `apps/snes` läuft im Browser mit [EmulatorJS](https://emulatorjs.org) 4.2.3 (GPL-3.0) und dessen Snes9x-Kern (`@emulatorjs/core-snes9x`). Snes9x ist nur für **nicht-kommerzielle** Nutzung freigegeben ([Lizenz](https://ftp.netbsd.org/pub/NetBSD/NetBSD-current/pkgsrc/licenses/snes9x-license)); das passt zu dieser werbefreien, kostenlosen Seite. Beides ist keine pnpm-Abhängigkeit, sondern wird beim Bauen mit festem SHA-512-Prüfwert aus der npm-Registry geladen (`apps/web/snes.ts`) und unter `snes/emulatorjs/` mitgeliefert. Der Emulator wird erst nach dem Auslöser (siebenmal aufs Logo tippen) geladen.

## Rapier (3D-Physik: Web-App und VR-App)

Das gemeinsame Physik-Paket `packages/physik3d` (`apps/web` im 3D-Modus und `apps/xr` ab VR-Taverne T0 #907 / P1 #1455) nutzt die Physik-Engine [Rapier](https://rapier.rs) als WebAssembly über `@dimforge/rapier3d-compat` 0.19.2 (**Apache-2.0**, © Dimforge EURL) und die Anbindung [`@react-three/rapier`](https://github.com/pmndrs/react-three-rapier) 2.2.0 (**MIT**, © Poimandres) mit `three-stdlib` (MIT). In der Web-App wird Rapier erst nachgeladen, wenn der 3D-Modus mit aktiver Physik geöffnet wird; in der VR-App erst bei VR-Sitzung, `?physik=1` oder erstem Umwerfen. Lizenztexte: https://www.apache.org/licenses/LICENSE-2.0 und die `LICENSE`-Dateien der Pakete.

Zum Aufbereiten der Modelle (nur Entwicklungswerkzeug, nicht ausgeliefert): [glTF Transform](https://gltf-transform.dev) 4.5.1 (`@gltf-transform/core`, `@gltf-transform/functions`, **MIT**, © Don McCurdy) und [meshoptimizer](https://github.com/zeux/meshoptimizer) 1.3.0 (**MIT**, © Arseny Kapoulkine); den Decoder liefert three.js selbst mit. Für die lokale 3D-Figuren-Pipeline (#1457, `docs/grafik/lokal-erzeugen-3d.md`) zusätzlich nur lokal am Desktop: [BiRefNet](https://github.com/ZhengPeng7/BiRefNet) (**MIT**, Freistellen), [TRELLIS.2](https://github.com/microsoft/TRELLIS) (**MIT**, © Microsoft, Bild → 3D-Modell) und [Blender](https://www.blender.org) (**GPL-3.0**, Aufbereitung und Drehteller-Kontaktbogen).

## Selbst erzeugte Texturen des 3D-Tischs und der Würfel (CC BY-SA 4.0)

Die Kacheltexturen in `packages/tisch3d/src/texturen/` (Eiche, Ahorn, Nussbaum, Dielen, Filz, Tuch, Stein, Putz, Pflaster) und `packages/dice3d/src/texturen/` (Filz, Leder) sind seit dem 19.12.2026 **KI-erzeugt**: Farbkarten mit „flux-2-klein-base-4b“ (Black Forest Labs, FLUX.2 [klein] 4B Base, Apache-2.0) und dem eigenen Stil-LoRA `bub-stil`, lokal mit ComfyUI auf Cornelius' Rechner; Auswahl der Varianten durch Cornelius Lipponer, nahtloses Überblenden der Kanten sowie Normal-, Rauheits- und Höhenkarten (aus der Helligkeit abgeleitet) durch Claude. Lizenz: **CC BY-SA 4.0** (Brett & Blatt); ob an KI-erzeugten Bildern ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt. Die Rohbilder liegen im privaten Grafik-Repo. Nur `karte-normal.webp` stammt noch aus der früheren Erzeugung mit MaterialCraft (**CC0 1.0**, #1562).

## VR-Modelle (Fremdmodelle CC0, eigene auch CC BY-SA 4.0)

3D-Modelle der VR-Taverne liegen unter `apps/xr/public/modelle/`, Kacheltexturen unter `apps/xr/public/texturen/`; sie stehen mit Titel, Urheber, Quelle und Lizenz in `apps/xr/modelle.json` bzw. `apps/xr/texturen.json`. Die meisten stammen von [Poly Haven](https://polyhaven.com) (alle Inhalte CC0; Dank an die dort genannten Urheber). Die Figuren der Avatare (`figur-*.glb`) und ihre Vorschaubilder (`apps/xr/public/figuren/*.webp`) stammen aus „Mini Characters“ 2.0 von [Kenney](https://kenney.nl/assets/mini-characters) (CC0). Für Fremdmodelle ist nur **CC0 1.0** (https://creativecommons.org/publicdomain/zero/1.0/) zugelassen; selbst erzeugte 3D-Modelle (`quelle: "eigen:…"`) dürfen auch unter **CC BY-SA 4.0** (https://creativecommons.org/licenses/by-sa/4.0/) stehen (Entscheidung 7.12.2026, #1457). Aufgenommen werden sie nur über `node scripts/xr/modell-uebernehmen.mjs`, `tests/xr-modelle.test.ts` prüft die Liste.

<!-- vr-modelle: Einträge schreibt scripts/xr/modell-uebernehmen.mjs -->
- `figur-robot.glb` – Mini Character robot, Kenney (kenney.nl), https://kenney.nl/assets/mini-characters, CC0-1.0
- `figur-worker.glb` – Mini Character worker, Kenney (kenney.nl), https://kenney.nl/assets/mini-characters, CC0-1.0
- `figur-knight.glb` – Mini Character knight, Kenney (kenney.nl), https://kenney.nl/assets/mini-characters, CC0-1.0
- `figur-male-g.glb` – Mini Character male-g, Kenney (kenney.nl), https://kenney.nl/assets/mini-characters, CC0-1.0
- `figur-male-f.glb` – Mini Character male-f, Kenney (kenney.nl), https://kenney.nl/assets/mini-characters, CC0-1.0
- `figur-male-e.glb` – Mini Character male-e, Kenney (kenney.nl), https://kenney.nl/assets/mini-characters, CC0-1.0
- `figur-male-d.glb` – Mini Character male-d, Kenney (kenney.nl), https://kenney.nl/assets/mini-characters, CC0-1.0
- `figur-male-c.glb` – Mini Character male-c, Kenney (kenney.nl), https://kenney.nl/assets/mini-characters, CC0-1.0
- `figur-male-b.glb` – Mini Character male-b, Kenney (kenney.nl), https://kenney.nl/assets/mini-characters, CC0-1.0
- `figur-male-a.glb` – Mini Character male-a, Kenney (kenney.nl), https://kenney.nl/assets/mini-characters, CC0-1.0
- `figur-female-f.glb` – Mini Character female-f, Kenney (kenney.nl), https://kenney.nl/assets/mini-characters, CC0-1.0
- `figur-female-e.glb` – Mini Character female-e, Kenney (kenney.nl), https://kenney.nl/assets/mini-characters, CC0-1.0
- `figur-female-d.glb` – Mini Character female-d, Kenney (kenney.nl), https://kenney.nl/assets/mini-characters, CC0-1.0
- `figur-female-c.glb` – Mini Character female-c, Kenney (kenney.nl), https://kenney.nl/assets/mini-characters, CC0-1.0
- `figur-female-b.glb` – Mini Character female-b, Kenney (kenney.nl), https://kenney.nl/assets/mini-characters, CC0-1.0
- `figur-female-a.glb` – Mini Character female-a, Kenney (kenney.nl), https://kenney.nl/assets/mini-characters, CC0-1.0
- `texturen/deckenbretter-*.webp` – Deckenbretter (KI-Kachel), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, eigen:grafik-roh/texturen-varianten/xr-deckenbretter/v3, CC BY-SA 4.0
- `texturen/balken-*.webp` – Dunkler Balken (KI-Kachel), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, eigen:grafik-roh/texturen-varianten/xr-balken/v3, CC BY-SA 4.0
- `texturen/kaminstein-*.webp` – Kaminstein (KI-Kachel), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, eigen:grafik-roh/texturen-varianten/xr-kaminstein/v4, CC BY-SA 4.0
- `texturen/putz-*.webp` – Taverne-Putz (KI-Kachel), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, eigen:grafik-roh/texturen-varianten/xr-putz/v1, CC BY-SA 4.0
- `texturen/dielen-*.webp` – Dunkle Dielen (KI-Kachel), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, eigen:grafik-roh/texturen-varianten/xr-dielen/v3, CC BY-SA 4.0
- `eimer.glb` – Wooden Bucket 01, James Ray Cock (Poly Haven), https://polyhaven.com/a/wooden_bucket_01, CC0-1.0
- `bilderrahmen.glb` – Hanging Picture Frame 01, James Ray Cock (Poly Haven), https://polyhaven.com/a/hanging_picture_frame_01, CC0-1.0
- `schale.glb` – Wooden Bowl 02, Kuutti Siitonen (Poly Haven), https://polyhaven.com/a/wooden_bowl_02, CC0-1.0
- `teller.glb` – Carved Wooden Plate (mit TextureCraft bemalt), Jan Martens (Poly Haven), bemalt von Brett & Blatt, https://polyhaven.com/a/carved_wooden_plate, CC0-1.0
- `laterne.glb` – Wooden Lantern 01, James Ray Cock (Poly Haven), https://polyhaven.com/a/wooden_lantern_01, CC0-1.0
- `regal.glb` – Wooden Bookshelf Worn, Ulan Cabanilla (Poly Haven), https://polyhaven.com/a/wooden_bookshelf_worn, CC0-1.0
- `sessel.glb` – Arm Chair 01 (mit TextureCraft bemalt), Kirill Sannikov (Poly Haven), bemalt von Brett & Blatt, https://polyhaven.com/a/ArmChair_01, CC0-1.0
- `hocker-holz.glb` – Painted Wooden Stool, Kirill Sannikov (Poly Haven), https://polyhaven.com/a/painted_wooden_stool, CC0-1.0
- `tisch-rund.glb` – Round Wooden Table 02, Ulan Cabanilla (Poly Haven), https://polyhaven.com/a/round_wooden_table_02, CC0-1.0

## Kenney-Baukasten (CC0)

Die 3D-Modelle und Farbtafeln stammen aus den Asset-Paketen von [Kenney](https://kenney.nl) (www.kenney.nl) und stehen unter **CC0 1.0** (https://creativecommons.org/publicdomain/zero/1.0/); eine Namensnennung ist nicht verlangt, wir nennen Kenney trotzdem gern. Paket, Fassung, Quelle (`https://kenney.nl/assets/<kit>`), Lizenz und Abrufdatum stehen je Paket in `packages/kenney3d/src/kits.json`; die Dateien liegen im öffentlichen Repo [ichthys2k/brett-und-blatt-kenney](https://github.com/ichthys2k/brett-und-blatt-kenney) (`kits/<kit>/`, 46 Kits, dort mit `kits.json` und der `License.txt` jedes Pakets) und werden beim Bauen nur für die im Manifest genannten Modelle in die App gelegt; ins Manifest kommen sie nur über `node scripts/3d/kenney-uebernehmen.mjs`, `packages/kenney3d/test/kenney3d.test.ts` prüft die Liste.

- Platformer Kit 4.1, Kenney, https://kenney.nl/assets/platformer-kit, CC0-1.0 (153 Modelle, abgerufen 20.12.2026)
- Mini Characters, Kenney, https://kenney.nl/assets/mini-characters, CC0-1.0 (16 Modelle mit Skelett und Bewegungen, übernommen aus `apps/xr/public/modelle/figur-*.glb`, abgerufen 28.11.2026; als wählbare Figur-Darstellung der Web-App „Kenney“, #1851)

## 3D-Spielfiguren (CC BY-SA 4.0 / CC0)

3D-Spielfiguren für den Web-3D- und VR-Tisch (`packages/tisch3d/src/figures/modelle/`, #1457) werden lokal über die Pipeline `docs/grafik/lokal-erzeugen-3d.md` erzeugt (FLUX.2 [klein] 4B Base Apache-2.0 + Stil-LoRA `bub-stil` → BiRefNet MIT → TRELLIS.2 MIT → Blender → glTF Transform + meshoptimizer) und nur über `node scripts/3d/uebernehmen.mjs` aufgenommen (`packages/tisch3d/src/figures/modelle.json`, geprüft durch `tests/3d-figuren.test.ts`). Vorlagebilder, Rohmodelle und `.blend`-Dateien liegen ausschließlich im privaten Repo `ichthys2k/brett-und-blatt-grafik` (`originale/3d/`). Selbst erzeugte Figuren stehen unter **CC BY-SA 4.0** (Brett & Blatt), Fremdmodelle unter **CC0-1.0**.

<!-- 3d-figuren: Einträge schreibt scripts/3d/uebernehmen.mjs -->
- `wirtsstube/brezel.glb` – Mutschel (Wirtsstube), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `wirtsstube/blumentopf.glb` – Blumentopf (Wirtsstube), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `wirtsstube/mehlsack.glb` – Mehlsack (Wirtsstube), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `wirtsstube/brotzeit.glb` – Brotlaib mit Käse (Wirtsstube), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `wirtsstube/hund.glb` – Schlafender Hund (Wirtsstube), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `wirtsstube/truhe.glb` – Holztruhe (Wirtsstube), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `wirtsstube/kessel.glb` – Kupferkessel (Wirtsstube), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `wirtsstube/regal.glb` – Vorratsregal (Wirtsstube), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `wirtsstube/krug.glb` – Milchkrug (Wirtsstube), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `wirtsstube/katze.glb` – Tavernenkatze (Wirtsstube), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `hoehle/truhe.glb` – Schatztruhe (Drachenhöhle), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `hoehle/kristall.glb` – Kristallgruppe (Drachenhöhle), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `hoehle/felsen.glb` – Felsbrocken (Drachenhöhle), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `hoehle/fackel.glb` – Wandfackel (Drachenhöhle), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `hafen/poller.glb` – Poller mit Tau (Hafen), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `hafen/leuchtturm.glb` – Leuchtturm (Hafen), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `hafen/kisten.glb` – Fischkisten (Hafen), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `hafen/fischerboot.glb` – Fischerboot (Hafen), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `hafen/anker.glb` – Anker (Hafen), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `schreibstube/tintenfass.glb` – Tintenfass mit Feder (Schreibstube), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `schreibstube/sanduhr.glb` – Sanduhr (Schreibstube), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `schreibstube/globus.glb` – Globus (Schreibstube), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `schreibstube/buecherstapel.glb` – Bücherstapel (Schreibstube), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `schreibstube/buecherregal.glb` – Bücherregal (Schreibstube), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `wirtsstube/wanduhr.glb` – Kuckucksuhr (Wirtsstube), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `wirtsstube/tresen.glb` – Schanktresen (Wirtsstube), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `wirtsstube/stuhl.glb` – Wirtshausstuhl (Wirtsstube), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `wirtsstube/leuchter.glb` – Wagenrad-Leuchter (Wirtsstube), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `wirtsstube/kraeuter.glb` – Kräuterbündel (Wirtsstube), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `wirtsstube/kerze.glb` – Kerzenständer (Wirtsstube), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `wirtsstube/kamin.glb` – Kamin mit Feuer (Wirtsstube), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `wirtsstube/bank.glb` – Holzbank (Wirtsstube), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `arena/kisten.glb` – Marktkiste & Mehlsack (Brezelbach), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `arena/busch.glb` – Blütenbusch im Steintopf (Brezelbach), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `arena/baum.glb` – Dorflinde (Brezelbach), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `arena/brunnen.glb` – Marktbrunnen (Brezelbach), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `arena/marktstand.glb` – Marktstand (Brezelbach), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `arena/haus-turm.glb` – Marktplatz-Eckturm, Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `arena/haus-laden.glb` – Fachwerk-Ladenhaus, Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `arena/haus-giebel.glb` – Fachwerk-Giebelhaus, Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `arena/haus-taverne.glb` – Brezelbach-Gasthof (Taverne), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `arena/pfeiler.glb` – Steinpfeiler (Brezelbach), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `arena/rabe.glb` – Brezelbach-Rabe (Maskottchen), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `arena/fass.glb` – Weinfass (Brezelbach), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `arena/laterne.glb` – Tavernen-Laterne (Brezelbach), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `checkers/dame.glb` – Dame-Stein (gekrönt), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, TextureCraft, CC BY-SA 4.0
- `checkers/stein.glb` – Dame-Stein (Holz), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, TextureCraft, CC BY-SA 4.0
- `dice/becher.glb` – Würfelbecher (Leder & Messing), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `dragon-towers/turm.glb` – Drachentürme-Turm, Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `go/stein.glb` – Go-Stein (Linse), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `halma/murmel.glb` – Sternhalma-Figur (Holz), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `ludo/kegel.glb` – Spielfigur Kegel (Nicht ärgern!), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `mill/stein-hell.glb` – Mühle-Stein (Holz, hell), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, TextureCraft, CC BY-SA 4.0
- `mill/stein-dunkel.glb` – Mühle-Stein (Holz, dunkel), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, TextureCraft, CC BY-SA 4.0
- `mole-tunnels/maulwurf.glb` – Maulwurfsgänge-Maulwurf, Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `reversi/stein.glb` – Reversi-Stein (Holz), Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0
- `turnip-patch/hase.glb` – Rübenacker-Hase, Brett & Blatt (Cornelius Lipponer), FLUX.2 klein 4B Base + bub-stil, BiRefNet, TRELLIS.2, Blender, glTF Transform, CC BY-SA 4.0

## Weihnachtsmusik (Brezelbach, Weihnachtsbäckerei)

Alle zwanzig Stücke der Playlist „Weihnachtsbäckerei“ (`weihnacht-01-…` bis `weihnacht-20-…` im privaten Klang-Repo, Ordner `musik/`), von Cornelius Lipponer mit Suno (bezahltes Abo) erstellt und ausgewählt, Lizenz CC BY-SA 4.0: Weihrauch, Gold und Myrrhe; Hirten auf dem Feld; Wiegenlied für das Kind; Ochs und Esel; Schneeflöckchen-Walzer; Schlittenfahrt nach Brezelbach; Kerzenschein (Weihnachtsfassung); Adventskranz; Neujahrsbrezel; Mehl auf der Nase; Der Dorfplatz im Schnee; Glocken von Bethlehem; Nacht der Hirten; Lebkuchenduft; Plätzchen im Ofen; Die Weihnachtsbäckerei von Brezelbach; Der Stern über dem Stall; Herbergssuche; Fürchtet euch nicht; Die Sternsinger. Texte und Melodien sind eigene Erfindungen.

## Gemalte Symbole statt Emoji (KI-erzeugt)

Die Symbole von Fix gefunden! (`packages/games/symbol-match/src/ui/symbole/*.webp`, Manifest `scripts/grafik/manifeste/fix-gefunden.json`), die Symbole des Drachenspiels (`packages/games/drachenspiel/src/ui/symbole/*.webp`, Manifest `scripts/grafik/manifeste/emoji-drachenspiel.json`, #1516), die Symbole des Brezelbach (`packages/brezelbach/src/symbole/*.webp`, Manifest `scripts/grafik/manifeste/emoji-brezelbach.json`, #1515), die Symbole des Narrenhofs (`packages/games/color-sorter/src/ui/symbole/*.webp`, Manifest `scripts/grafik/manifeste/emoji-narrenhof.json`, #1517), der Kater von Schwarzer Peter (`packages/games/black-peter/src/ui/bilder/`, `schwarzer-peter-bilder.json`), die Sonderkarten von Eins! (`packages/games/uno/src/ui/bilder/`, `eins-bilder.json`) Früchte und Flieger von Tiefflug (`packages/games/low-flight/src/ui/bilder/`, `tiefflug-bilder.json`) sowie Wappentiere der Familien und die Feldszenen Dorfbrunnen, Ausrufer, Zehnt, Kloster, Thronsaal und Königszoll im Marktplatz (`packages/games/marketplace/src/ui/familien/`, `fields/special-*.webp`, #1419, `marktplatz-familien.json`, `marktplatz-felder-lokal.json`) die Bilder der Konsolen-Kacheln (`apps/web/src/assets/konsole/`, `konsole-kacheln.json`), die Junior-Tiere von Eins! (`eins-tiere.json`), die Einsätze von Poker (`packages/games/poker/src/ui/bilder/`, `poker-einsaetze.json`) und die Rang-Abzeichen von Präsident (`packages/games/president/src/ui/bilder/`, `praesident-raenge.json`), #306: **KI-erzeugt** nach eigenen Bildbeschreibungen, Dezember 2026, mit dem Modell „flux-2-klein-4b“ (Black Forest Labs, FLUX.2 [klein] 4B, Apache-2.0), lokal mit ComfyUI auf Cornelius' Rechner (`docs/grafik/lokal-erzeugen.md`). Je Motiv drei Varianten, Auswahl durch Cornelius Lipponer; Freistellen und Einpassen durch Claude. Nach der Lizenz dürfen die Ergebnisse für jeden Zweck genutzt werden; Black Forest Labs beansprucht keine Rechte an ihnen. Die Originale in voller Auflösung und alle Varianten liegen im privaten Repo `ichthys2k/brett-und-blatt-grafik`. Gegenstände, Tiere und Symbole ohne Schrift; das Jesuskind in der Krippe ist eine eigene Darstellung, keine echte Person. Sie stehen wie die übrigen Inhalte unter CC BY-SA 4.0 (Brett & Blatt); ob an KI-erzeugten Bildern ein Urheberrecht besteht, ist rechtlich nicht abschließend geklärt.

## Avatar-Rahmen (KI-erzeugt)

Die vier Rahmen um Avatare (`apps/web/src/assets/rahmen/efeu|sterne|laterne|aehren.webp`, #598): **KI-erzeugt** mit dem Bildgenerator von Canva (Canva AI, „generate image“) nach eigenen Bildbeschreibungen, Dezember 2026 (das Gemini-Guthaben war aufgebraucht), eine Variante je Motiv, freigestellt mit `scripts/grafik/uebernehmen.mjs` (Manifest `avatar-rahmen.json`). Auswahl und Zuschnitt durch Cornelius Lipponer; ohne Personen und Schrift. Nach den Nutzungsbedingungen von Canva gehören die Ergebnisse dem Ersteller; sie stehen unter CC BY-SA 4.0 (Brett & Blatt).

## Open Trivia Database (Quizfragen im Kompendium)

Ein Teil der Quizfragen im Fragen-Kompendium (`content/kompendium/*.txt`, erkennbar am Schlagwort `quelle::opentdb` und der Kennung `bub:kompendium:otdb-…`, #1090) stammt aus der **Open Trivia Database** ([opentdb.com](https://opentdb.com)), bereitgestellt von PIXELTAIL GAMES LLC unter der Lizenz **CC BY-SA 4.0** (https://creativecommons.org/licenses/by-sa/4.0/).

Open Trivia Database (opentdb.com), CC BY-SA 4.0, übersetzt und bearbeitet: Die Fragen wurden ausgewählt, ins Deutsche übersetzt, kindgerecht angepasst, um eigene Erklärungen und Faktenbelege ergänzt und stehen weiterhin unter CC BY-SA 4.0.

## Wikimedia Commons (Bildfragen im Kompendium)

Die Bilder zu den Bildfragen des Fragen-Kompendiums (`content/kompendium/bilder/*.webp`, erkennbar am Schlagwort `typ::bild` in `content/kompendium/{orte,natur,kunst}.txt`, #1093) stammen von **Wikimedia Commons** (https://commons.wikimedia.org) und wurden mit `scripts/kompendium/bild-uebernehmen.mjs` als WebP-Vorschau übernommen. Verwendet werden ausschließlich gemeinfreie Werke (Public Domain / CC0) sowie Werke unter CC BY und CC BY-SA.

Die vollständige, maschinenlesbare Liste aller Bilder mit Titel, genauer Quell-URL, Urheberangabe, Lizenz und Lizenz-URL liegt in `content/kompendium/bilder/lizenzen.json`.


## Serlo (Verweise im Lernen-Hub)

Im Lernen-Hub verweist „Erklärt bei Serlo“ zu den mitgelieferten Mathe-Themen auf passende Themen der freien Lernplattform **Serlo** ([de.serlo.org](https://de.serlo.org), Serlo Education e. V.). Die Inhalte von Serlo stehen unter **CC BY-SA 4.0** (https://creativecommons.org/licenses/by-sa/4.0/), ihr Code unter Apache-2.0. Es wird nur verlinkt (`apps/web/src/lib/serloLinks.json`, Themen und Kennungen aus der Serlo-API); Texte oder Aufgaben von Serlo werden dabei nicht übernommen. Eine spätere Übernahme einzelner Inhalte braucht Namensnennung mit Seitenadresse und ihre Lizenz je Eintrag.

## H5P (Import von `.h5p`-Dateien)

Der Import im Dialog „Aus Anki-Text importieren“ liest das offene Dateiformat **H5P** (https://h5p.org, Bibliothek MIT-Lizenz) mit eigenem Code (`packages/engine/src/h5p/`); H5P-Bibliotheken werden nicht eingebunden und nichts aus den Dateien wird ausgeführt. Die Inhalte importierter Dateien behalten ihre Lizenz; Autor und Lizenz aus `h5p.json` landen im Feld „Quelle“ bzw. im Bericht.

## MathLive (Formeleditor)

Der Formeleditor für Terme und Formeln (`packages/ui/src/answerTools/formel/`, #1893) nutzt **MathLive** (https://mathlive.io, `mathlive` 0.111.4) unter der **MIT-Lizenz**. Copyright (c) 2017 - present Arno Gourdol. Der vollständige Lizenztext liegt im npm-Paket (`LICENSE.txt`). Die Bibliothek wird nur bei Bedarf nachgeladen; Schriften sind die des Pakets `katex`.

## mammoth und pdf.js (Dokumente einlesen)

Der Import „Aus einem Dokument“ der Arbeitsblätter (#2247, `apps/web/src/lib/documentImport.ts`) liest Word-Dateien mit **mammoth** 1.13.1 (https://github.com/mwilliamson/mammoth.js, **BSD-2-Clause**, Copyright (c) 2013, Michael Williamson) und PDF-Dateien mit **pdf.js** (`pdfjs-dist` 6.5.438, https://mozilla.github.io/pdf.js/, **Apache License 2.0**, Copyright Mozilla Foundation). Beide sind unverändert eingebunden und werden erst beim ersten Einlesen nachgeladen; die vollständigen Lizenztexte liegen in den npm-Paketen (`LICENSE`). Mit mammoth kommen lop, underscore (MIT), bluebird (MIT), @xmldom/xmldom (MIT), xmlbuilder (MIT), dingbat-to-unicode (BSD-2-Clause) und jszip (siehe unten). Alles läuft im Browser, nichts wird hochgeladen; die Inhalte eingelesener Dateien bleiben Verantwortung der Person, die sie einliest.

## Question Commons (Fragen-Import)

Der Import von Fragenbanken (Kahoot, Blooket, Quizlet, Moodle, QTI, Respondus u. a., #1767; „Meine Pakete“ → „Fragenbank einlesen“) liest die Dateien mit **`@teacherdotdev/question-commons`** Version 0.3.1 (https://questioncommons.com, https://github.com/teacherdotdev/question-commons), erst bei Gebrauch nachgeladen (`apps/web/src/lib/questionImport.ts`, eigener Chunk „fragenimport“); die Umwandlung in Anki-Text ist eigener Code (`packages/engine/src/fragenimport/`). Lizenz: **Apache License 2.0** (Teacher.dev), mit der AGPL-3.0 verträglich; unverändert eingebunden, eine NOTICE-Datei gibt es im Paket nicht. Vollständiger Lizenztext: https://www.apache.org/licenses/LICENSE-2.0 (`LICENSE` im Paket). Abhängigkeiten, die im Chunk landen: **jszip** 3.10.2 (**MIT** oder GPL-3.0-or-later, wir nutzen sie unter der MIT-Lizenz, © Stuart Knightley, David Duponchel, Franz Buchinger, António Afonso) mit seinen Unterpaketen (pako MIT/Zlib, readable-stream MIT, lie MIT, setimmediate MIT). **unpdf** 1.8.1 (MIT, mit pdf.js, Apache-2.0) wird nicht ausgeliefert: Der PDF-Leser (Google-Forms-Ausdrucke) ist abgeschaltet, `unpdf` ist im Build durch einen Platzhalter ersetzt (`apps/web/vite.config.ts`). Alles läuft im Browser, nichts wird hochgeladen. Die Inhalte importierter Dateien bleiben Eigentum und Verantwortung der Person, die sie einliest.

## Klangeffekte (ElevenLabs, privates Repo `brett-und-blatt-klaenge`)

Die Effekte liegen nicht in diesem Repo. Nach der ElevenLabs-Lizenz dürfen sie nicht als Einzeldateien weitergegeben werden. Die Web-App liefert sie aber zum Abspielen als einzelne MP3s unter `https://spiele.lipponer.de/klaenge/…` aus, und der Service Worker legt sie im Zwischenspeicher des Geräts ab (`apps/web/vite.config.ts`, Workbox). Das ist für den Betrieb unvermeidbar und gilt als Nutzung im Produkt, nicht als Weitergabe zum Herunterladen. **Zu prüfen (Cornelius, einmalig):** ob der Lizenztext der genutzten ElevenLabs-Stufe das so deckt; das Ergebnis hier mit Datum eintragen. Offener Eintrag, Audit OPS-10 (#1917).

## Lernstoff weitere Fächer (#2011, #2018)

Die Lernpakete der Fächer Geschichte, Erdkunde, Biologie, Chemie, Englisch, Französisch, Latein, Deutsch und Musik unter `content/<fach>/` sind **eigene Texte** (Fragen, Wörter, Beispielsätze, Wortformen und Erklärungen in eigenen Worten geschrieben, ohne Schulbuch- oder Fremdsätze) unter **CC BY-SA 4.0**; je Paket von einer zweiten KI fachlich gegengelesen, eine Durchsicht durch Lehrkräfte steht aus. An Fremdquellen sind nur die drei unten übernommen: Natural Earth und Wikidata (gemeinfrei) sowie Klimadaten des Deutschen Wetterdienstes (CC BY 4.0); **nicht** übernommen sind Wiktionary-Daten, Tatoeba-Sätze (von Cornelius ausdrücklich abgelehnt), Wikimedia-Commons-Bilder, VexFlow, abcjs oder RDKit.js – Noten, Periodensystem, Schemata und Karten zeichnet eigener Code. Die Lizenzprüfung steht als Vorlage in `docs/spiele/lernen-weitere-faecher-recherche.md`, Abschnitt 4.

## Natural Earth (Karten im Lernstoff)

Grenzen, Flüsse, Gebirge, Meere, Seen und Städte der Karten (`packages/engine/src/geo/data/`, Zonen in `content/erdkunde/bildzonen/`), vereinfacht mit `scripts/karten/erzeugen.mjs`. Natural Earth Version 5.1.2, gemeinfrei (Public Domain), abgerufen am 21.12.2026 aus https://github.com/nvkelso/natural-earth-vector/tree/v5.1.2/geojson; Projektseite https://www.naturalearthdata.com/. Made with Natural Earth. Die Umrisse der deutschen Mittelgebirge sind eigene Angaben.

## Deutscher Wetterdienst (Klimastationen im Lernstoff)

Datenbasis: **Deutscher Wetterdienst**, Climate Data Center (https://opendata.dwd.de/climate_environment/CDC/), Lizenz **CC BY 4.0** (https://creativecommons.org/licenses/by/4.0/, Nutzungsbedingungen https://www.dwd.de/copyright), abgerufen am 22.12.2026. Monatsmittel der Temperatur und des Niederschlags von 39 Stationen in `packages/engine/src/geo/climateStations.ts`, daraus Diagramme und Aufgaben in `content/erdkunde/`:

- 7 deutsche Stationen aus `observations_germany/climate/multi_annual/mean_91-20/` (1991–2020), Jahresmittel 1961–1990 aus `mean_61-90/`.
- 32 Stationen weltweit aus `observations_global/CLIMAT/multi_annual/` (`air_temperature_mean`, `precipitation_total`), 1991–2020; Vardø, Athen und Lima 1961–1990.

**Verändert:** Die Monatswerte sind unverändert übernommen. Selbst berechnet sind Jahresniederschlag (Summe der Monate, auf ganze mm gerundet; bei deutschen Stationen kann er vom Jahreswert des DWD abweichen) und bei den CLIMAT-Stationen das Jahresmittel (auf 0,1 °C gerundet); Höhe und Koordinaten sind gerundet, Namen teils eingedeutscht. Der Quellenhinweis steht in jedem Diagramm.

## Geländemodell Baden-Württemberg (Karten „Uracher Kessel“, „Achalm“ und „Lichtenstein“ in Schneegestöber)

**Datenquelle: LGL, www.lgl-bw.de, dl-de/by-2-0.** Digitales Geländemodell DGM1 des Landesamts für Geoinformation und Landentwicklung Baden-Württemberg, Stand 2017, aus https://opengeodata.lgl-bw.de/; Datenlizenz Deutschland – Namensnennung – Version 2.0 (https://www.govdata.de/dl-de/by-2-0). Dateien `urach-10m.bin`, `achalm-10m.bin` und `lichtenstein-10m.bin` in `packages/worlds/schneegestoeber/data/`.

**Verändert:** auf die Ausschnitte UTM32 Ost 526000–532000, Nord 5368500–5373500 (Uracher Kessel), Ost 516800–519200, Nord 5370000–5372400 (Achalm) und Ost 517600–520800, Nord 5360400–5363400 (Lichtenstein) zugeschnitten, auf ein Raster von 10 m gemittelt und auf 0,1 m gerundet (`scripts/schneegestoeber-gelaende.mjs`); im Spiel sind die Höhen auf 60 % gestaucht. Orte, Gebäude und Wege der Karten sind eigene Setzungen, keine Daten Dritter. Der Quellenhinweis steht auch in der Aufstellung des Spiels.

## Wikidata (Chemische Elemente)

Symbol, deutscher Name, Ordnungszahl, Atommasse und Elektronegativität der 118 Elemente (`packages/engine/src/chem/elements.ts`) sind mit **Wikidata** (https://www.wikidata.org/, **CC0 1.0**) abgeglichen, abgerufen am 21.12.2026. Atommassen sind auf eine Nachkommastelle gerundet; für Na, Mg, Cl, Ag und Pb stehen die genaueren Pauling-Werte. Schalen, Gruppen, Familien, Stofftabelle, Reaktionsgleichungen und alle Zeichnungen (auch Laborgeräte und GHS-Piktogramme) sind eigene Arbeit.
