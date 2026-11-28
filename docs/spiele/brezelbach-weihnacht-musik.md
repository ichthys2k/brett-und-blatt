# Brezelbach: Weihnachtsmusik – 20 Aufträge für Suno

Für die Playlist „Weihnachtsbäckerei“ ([`brezelbach-weihnacht.md`](brezelbach-weihnacht.md), 4.6). Cornelius erzeugt die Stücke mit Suno (CC BY-SA 4.0 wie die übrigen Stücke), wählt aus und legt sie im Klang-Repo unter `musik/` ab; Claude trägt sie in `packages/ui/src/audio/music.json` ein. **Alles original** (eigene Texte und Melodien, keine fremden Lieder); die Stilangaben sind zum Einfügen in das Feld „Style of Music“ von Suno gedacht, die Texte ins Feld „Lyrics“ (mit Abschnitts-Marken in eckigen Klammern).

**Aufteilung:** 10 christliche Stücke (Weihnachtsgeschichte), 10 weltliche; 14 mit Gesang, 6 instrumental. Die Stücke laufen nur in der Saison (1. Advent bis Dreikönig) auf der Brezelbach-Seite, leise und im Hintergrund; deshalb sind die meisten ruhig, **2 bis 3 Minuten, schleifenfähig** (kein hartes Ende nötig), ohne Schlagzeug-Dröhnen und ohne Schreien.

**Tipps für gute Ergebnisse**
- Stilfeld kurz halten (höchstens etwa 200 Zeichen), englische Stilwörter, Sprache nennen (`German lyrics`, `German vocals`).
- In „Exclude styles“ (Ausschluss): `heavy metal, rap, screaming, autotune, loud drums, EDM` (bei den ruhigen auch `drums`).
- Bei Instrumentalen den Schalter „Instrumental“ einschalten und das Textfeld leer lassen.
- Je Nummer 2 Fassungen erzeugen und eine auswählen; Anfang und Schluss anhören (die Stücke sollen ohne Knall beginnen und enden, wegen der Überblendung der Playlist).
- **Refrains ausschreiben:** Suno wiederholt einen Refrain nur, wenn er an jeder Stelle im Text steht, an der er gesungen werden soll; eine leere Marke `[Refrain]` genügt nicht (Hinweis von Cornelius, 28.11.2026). In den Texten unten ist jeder Refrain darum ausgeschrieben.
- Kennung beim Ablegen: `weihnacht-<nr>-<kurztitel>.mp3`.

---

## Christlich: die Weihnachtsgeschichte

### 1 · Der Stern über dem Stall (Gesang, deutsch)
- **Stil:** `German Christmas folk, fingerpicked acoustic guitar, soft flute, warm male and female duet, gentle, nativity, peaceful, 78 bpm`
- **Ausschluss:** `drums, rap, screaming, autotune`
```
[Intro]
(Gitarre, leise)

[Strophe 1]
Ein Stern geht auf über dunklem Land,
ganz leise, ganz klein, wie ein Funke in der Hand.
Er zeigt den Weg, den keiner kennt,
zu einem Stall, in dem ein Licht schon brennt.

[Refrain]
Stern über dem Stall, leuchte hell und klar,
Gott kommt zu uns, so nah, wie er nie war.
Ein Kind in der Krippe, ein Licht in der Nacht,
Friede den Menschen, der Himmel erwacht.

[Strophe 2]
Die Hirten stehen auf dem Feld bei den Schafen,
da singen die Engel, da ist kein Schlafen.
Fürchtet euch nicht, so hören sie sagen,
euch ist heute ein Retter geboren, tragt es weiter in die Tage.

[Refrain]
Stern über dem Stall, leuchte hell und klar,
Gott kommt zu uns, so nah, wie er nie war.
Ein Kind in der Krippe, ein Licht in der Nacht,
Friede den Menschen, der Himmel erwacht.

[Outro]
(Flöte, leise, ausklingen)
```

### 2 · Herbergssuche (Gesang, deutsch)
- **Stil:** `German folk ballad, slow walking rhythm, fingerpicked guitar, cello, tender, winter night, nativity, 72 bpm`
- **Ausschluss:** `drums, rap, loud, autotune`
```
[Strophe 1]
Maria und Josef gehen durch die Nacht,
der Weg ist weit, der Kaiser hat's befohlen.
Bethlehem liegt dunkel, die Türen sind zu,
kein Zimmer für sie, kein Platz zum Ruhn.

[Refrain]
Klopf, klopf, klopf an die Tür,
ist noch ein Platz für uns hier?
Nein, nein, es tut uns leid,
doch dort der Stall ist nicht weit.

[Strophe 2]
Im Stall ist es still, nur Ochs und Esel wachen,
ein wenig Stroh, ein Dach, und leise Atemzüge.
Da wird in der Nacht ein Kind geboren,
und die Welt bleibt stehen, das Licht ist gekommen.

[Refrain]
Klopf, klopf, klopf an die Tür,
ist noch ein Platz für uns hier?
Nein, nein, es tut uns leid,
doch dort der Stall ist nicht weit.
```

### 3 · Fürchtet euch nicht (Chorgesang, deutsch)
- **Stil:** `Uplifting gospel choir, angels, Gloria, piano, soft strings, glorious but gentle Christmas, German lyrics, 90 bpm`
- **Ausschluss:** `rap, screaming, heavy drums, autotune`
```
[Strophe]
Es war eine Nacht, so still und so klar,
da stand auf dem Feld eine Hirtenschar.
Plötzlich ein Leuchten, hell wie der Tag,
und eine Stimme, die sprach, wie noch keiner sprach:

[Refrain, Chor]
Fürchtet euch nicht, fürchtet euch nicht,
siehe, ich bringe euch Freude und Licht!
Heute ist euch der Retter geboren,
Gloria, Gloria, Ehre sei Gott in der Höh!

[Bridge]
Und der Friede auf Erden bei den Menschen,
die guten Willens sind.

[Refrain, Chor]
Fürchtet euch nicht, fürchtet euch nicht,
siehe, ich bringe euch Freude und Licht!
```

### 4 · Weihrauch, Gold und Myrrhe (Gesang, deutsch)
- **Stil:** `Epiphany carol, oriental scales, oud, frame drum, soft strings, caravan rhythm, mysterious and warm, German vocals, 84 bpm`
- **Ausschluss:** `rap, heavy drums, screaming, autotune`
```
[Strophe 1]
Aus dem Morgenland kommen drei Könige her,
Caspar, Melchior, Balthasar, der Weg ist schwer.
Ein Stern ist ihr Wegweiser, Nacht um Nacht,
bis er über einem kleinen Stall erwacht.

[Refrain]
Gold für den König, Weihrauch fürs Gebet,
Myrrhe für die Zeit, die uns noch bleibt.
Sie knien nieder und sie staunen still,
das Kind in der Krippe ist größer, als man will.

[Strophe 2]
Sie kamen mit Kamelen durch Sand und durch Wind,
und fanden ein Kind in den Armen von Maria, so schlicht und geliebt.
Da legten sie ab, was sie trugen, was glänzt,
und gingen heim auf einem anderen Weg, vom Frieden ergänzt.

[Refrain]
Gold für den König, Weihrauch fürs Gebet,
Myrrhe für die Zeit, die uns noch bleibt.
Sie knien nieder und sie staunen still,
das Kind in der Krippe ist größer, als man will.
```

### 5 · Hirten auf dem Feld (Gesang, deutsch)
- **Stil:** `Pastoral German folk, bouncy 6/8 rhythm, acoustic guitar, tin whistle, hand claps, sheep bells, joyful but gentle, children friendly, 100 bpm`
- **Ausschluss:** `heavy drums, rap, screaming, autotune`
```
[Strophe 1]
Auf dem Feld bei Bethlehem, bim, bam, bim,
hüten die Hirten ihre Schafe im Wind.
Sie zählen die Sterne, sie zählen die Lämmer,
und nichts ist so friedlich wie diese Nacht im Dezember.

[Refrain]
Kommt, ihr Hirten, geht nach Bethlehem,
dort liegt ein Kind, das euch alle kennt.
Im Stroh, im Stall, in der Krippe so klein,
so soll es sein, so soll es sein.

[Strophe 2]
Sie laufen, sie rennen, die Schafe hinterher,
der Engel hat gesprochen, der Weg ist nicht schwer.
Sie finden das Kind und die Mutter dabei,
und erzählen es allen, dass heut Weihnachten sei.

[Refrain]
Kommt, ihr Hirten, geht nach Bethlehem,
dort liegt ein Kind, das euch alle kennt.
Im Stroh, im Stall, in der Krippe so klein,
so soll es sein, so soll es sein.
```

### 6 · Wiegenlied für das Kind (Gesang, deutsch)
- **Stil:** `German lullaby, soft female voice, music box, celesta, light strings, very tender, nativity, quiet, 60 bpm`
- **Ausschluss:** `drums, bass, loud, rap, autotune`
```
[Strophe 1]
Schlaf, mein Kindlein, schlaf in Ruh,
Ochs und Esel hören zu.
Draußen funkelt der Stern so klar,
alles still, wie es nie war.

[Strophe 2]
Schlaf, mein Kindlein, träum von Licht,
fürchte dich, du fürchtest nicht.
Die Engel singen leise Lieder,
bis der Morgen kommt und wieder.

[Strophe 3]
Schlaf, mein Kindlein, schlaf in Frieden,
Gott ist bei uns, wir sind nicht müde.
Maria wacht und Josef lacht,
gute Nacht, du Licht der Nacht.
```

### 7 · Ochs und Esel (Kinderlied, deutsch)
- **Stil:** `Cheerful German children's song, simple catchy melody, glockenspiel, ukulele, kids choir, playful, nativity animals, 108 bpm`
- **Ausschluss:** `heavy drums, rap, autotune, screaming`
```
[Refrain]
Ochs und Esel, Ochs und Esel,
steh'n im Stall und wärmen das Kind.
Ochs und Esel, Ochs und Esel,
pusten leise, weil es so kalt ist im Wind.

[Strophe 1]
Der Ochse sagt: Muh, ich mach's dir warm,
der Esel sagt: I-Ah, nimm meinen Arm.
Sie stehen ganz still und sie passen auf,
das kleine Kind schläft ruhig darauf.

[Strophe 2]
Die Schafe kommen, die Hirten auch,
der Stall wird voll von Wärme und Rauch.
Und alle staunen, und keiner spricht,
denn im Stroh liegt das Licht.

[Refrain]
Ochs und Esel, Ochs und Esel,
steh'n im Stall und wärmen das Kind.
Ochs und Esel, Ochs und Esel,
pusten leise, weil es so kalt ist im Wind.
```

### 8 · Die Sternsinger (Kinderchor, deutsch)
- **Stil:** `German children's choir, Epiphany Sternsinger song, bright glockenspiel, guitar, walking rhythm, joyful and warm, hand claps, 104 bpm`
- **Ausschluss:** `heavy drums, rap, autotune, screaming`
```
[Strophe 1]
Wir ziehen durchs Dorf mit dem Stern in der Hand,
drei Könige sind wir aus fernem Land.
Wir klopfen an, wir singen laut,
und segnen jedes Haus, das uns vertraut.

[Refrain]
Christus segne dieses Haus, drei Zeichen malen wir daraus,
C plus M plus B, ein Stern darüber, schau, wie schön!
Friede, Freude, Licht und Glück
bringen wir für ein Jahr zurück.

[Strophe 2]
Wir sammeln Gaben für Kinder in Not,
für Brezeln und Wärme und täglich Brot.
Wer gibt, der schenkt auch sich ein Licht,
und Dreikönig vergisst man nicht.

[Refrain]
Christus segne dieses Haus, drei Zeichen malen wir daraus,
C plus M plus B, ein Stern darüber, schau, wie schön!
Friede, Freude, Licht und Glück
bringen wir für ein Jahr zurück.
```

---

## Christlich: instrumental

### 9 · Glocken von Bethlehem (instrumental)
- **Stil:** `Instrumental, church bells and pipe organ, reverent Christmas, slow, warm reverb, soft choir pads, nativity, 62 bpm`
- **Ausschluss:** `drums, vocals, loud, EDM`

### 10 · Nacht der Hirten (instrumental)
- **Stil:** `Instrumental pastoral Christmas, solo flute, harp, light strings, sheep bells in the distance, quiet night, nativity, loopable, 66 bpm`
- **Ausschluss:** `drums, vocals, loud, EDM`

---

## Weltlich: Weihnachtsbäckerei und Winter

### 11 · Lebkuchenduft (Gesang, deutsch)
- **Stil:** `German Christmas pop, bright piano, sleigh bells, cozy, kid friendly, warm female voice, baking, cheerful, 96 bpm`
- **Ausschluss:** `heavy drums, rap, screaming, autotune`
```
[Strophe 1]
Es duftet nach Zimt, es duftet nach Honig,
der Ofen ist warm und der Teig ist schon fertig.
Wir rollen und stechen, wir backen und lachen,
und draußen, da schneit's, ach, was für Sachen.

[Refrain]
Lebkuchenduft in der ganzen Stube,
Brezeln im Korb und Mehl auf der Nase,
Weihnachtszeit, Weihnachtszeit, kommt, wir sind bereit,
Brezelbach backt für die Winterzeit.

[Strophe 2]
Die Sterne aus Teig sind noch heiß und noch weich,
ein bisschen Zuckerguss, ein bisschen Zauber im Reich.
Wir naschen ein wenig, wir teilen den Rest,
mit allen im Dorf, das ist unser Fest.

[Refrain]
Lebkuchenduft in der ganzen Stube,
Brezeln im Korb und Mehl auf der Nase,
Weihnachtszeit, Weihnachtszeit, kommt, wir sind bereit,
Brezelbach backt für die Winterzeit.
```

### 12 · Plätzchen im Ofen (Gesang, deutsch, Swing)
- **Stil:** `Jazzy swing Christmas, upright bass, brushed drums, piano trio, playful, German vocals, bakery, warm, 118 bpm`
- **Ausschluss:** `rap, screaming, autotune, EDM`
```
[Strophe 1]
Plätzchen im Ofen, ein Duft in der Luft,
Mehl auf dem Tisch und ein Zimtstern im Duft.
Wir wiegen und mischen, wir kneten im Takt,
der Teig ist bereit, nun wird er gepackt.

[Refrain]
Dum, di-dum, di-dum, die Plätzchen sind fast gar,
Dum, di-dum, di-dum, ein Weihnachtswunderjahr!
Zucker obendrauf, Sterne, Herzen, Bäume,
backen wir, backen wir, wie in einem Traume.

[Strophe 2]
Der Ofen brummt leise, die Uhr tickt im Raum,
noch fünf Minuten, dann ist es kaum.
Wer wird zuerst naschen? Der Hund oder ich?
Die Plätzchen sind goldgelb, und das freut mich.

[Refrain]
Dum, di-dum, di-dum, die Plätzchen sind fast gar,
Dum, di-dum, di-dum, ein Weihnachtswunderjahr!
Zucker obendrauf, Sterne, Herzen, Bäume,
backen wir, backen wir, wie in einem Traume.
```

### 13 · Die Weihnachtsbäckerei von Brezelbach (Kinderchor, deutsch)
- **Stil:** `German children's choir Christmas song, glockenspiel, simple catchy tune, bakery, cookies, joyful, clap along, 112 bpm`
- **Ausschluss:** `heavy drums, rap, screaming, autotune`
```
[Refrain]
In Brezelbach, in Brezelbach, da backt man Tag und Nacht,
mit Mehl und Salz und Sternenlicht wird jeder Teig gemacht.
Die Gans, der Dachs, der Igel und der Fuchs,
sie rühren, kneten, schlingen, es duftet wie verhext.

[Strophe]
Ein Stern aus Teig, ein Herz aus Honig,
ein Engel aus Zucker, ein Schaf aus Mehl,
wir teilen die Brezeln mit allen im Dorf,
denn Weihnachten schmeckt am besten zu zweit.

[Refrain]
In Brezelbach, in Brezelbach, da backt man Tag und Nacht,
mit Mehl und Salz und Sternenlicht wird jeder Teig gemacht.
Die Gans, der Dachs, der Igel und der Fuchs,
sie rühren, kneten, schlingen, es duftet wie verhext.
```

### 17 · Adventskranz (Gesang, deutsch)
- **Stil:** `German advent song, acoustic guitar, soft piano, warm family feel, slowly building, candle light, gentle, 76 bpm`
- **Ausschluss:** `drums, rap, screaming, autotune`
```
[Strophe 1]
Eine Kerze brennt, noch ist es klein,
das erste Licht im Dunkeln allein.
Am nächsten Sonntag sind es zwei,
und mit jedem Licht kommt Weihnachten dabei.

[Refrain]
Eins, zwei, drei, vier, die Kerzen am Kranz,
das Warten wird kürzer, das Herz wird ganz.
Wir sitzen zusammen, wir singen ein Lied,
bis das Christkind kommt und das Licht uns umzieht.

[Strophe 2]
Draußen fällt Schnee auf den Dorfplatz so leis,
drinnen ist Wärme und Tannengrün weiß.
Die vierte Kerze ist angezündet,
und jeder, der wartet, hat Freude gefunden.

[Refrain]
Eins, zwei, drei, vier, die Kerzen am Kranz,
das Warten wird kürzer, das Herz wird ganz.
Wir sitzen zusammen, wir singen ein Lied,
bis das Christkind kommt und das Licht uns umzieht.
```

### 18 · Neujahrsbrezel (Gesang, deutsch)
- **Stil:** `German New Year's party song, acoustic guitar, accordion, light drums, cheerful, folk dance, family friendly, 112 bpm`
- **Ausschluss:** `heavy drums, rap, screaming, autotune, EDM`
```
[Strophe 1]
Zum Jahresende, zu Silvester,
backt man in Brezelbach die Beste.
Eine Brezel, groß wie ein Rad,
für Glück im neuen Jahr, das man gern hat.

[Refrain]
Neujahrsbrezel, Neujahrsbrezel, dreh dich rund,
bring uns Glück in jede Stund'.
Teilt sie auf, ein jeder bekommt ein Stück,
und das neue Jahr bringt Glück.

[Strophe 2]
Um Mitternacht, wenn die Glocken schlagen,
wollen wir einander Gutes sagen.
Die Brezel verbindet, wo sich zwei Arme schlingen,
so sollen sich unsere Wege verbinden.

[Refrain]
Neujahrsbrezel, Neujahrsbrezel, dreh dich rund,
bring uns Glück in jede Stund'.
Teilt sie auf, ein jeder bekommt ein Stück,
und das neue Jahr bringt Glück.
```

### 19 · Mehl auf der Nase (Kinderlied, deutsch)
- **Stil:** `Funny German children's song, ukulele, tuba bass, kazoo, clap along, playful and silly, kids choir, bakery fun, 120 bpm`
- **Ausschluss:** `heavy drums, rap, screaming, autotune, EDM`
```
[Refrain]
Mehl auf der Nase, Mehl auf dem Ohr,
Mehl im Haar, wie kommt das nur?
Mehl auf dem Boden, Mehl auf dem Hund,
wir backen Plätzchen, das ist gesund!

[Strophe 1]
Der Teig ist klebrig, der Teig ist weich,
der Teig klebt am Finger, am Löffel, am Teich.
Wir rollen und lachen, wir stechen und schmieren,
und alle Plätzchen sehen aus wie Tiere.

[Strophe 2]
Ein Stern, der ist schief, ein Herz, das hat Beulen,
doch Schmecken tut's trotzdem, das hören wir heulen.
Wir naschen und teilen und räumen dann auf,
bis morgen, dann geht das Backen wieder los.

[Refrain]
Mehl auf der Nase, Mehl auf dem Ohr,
Mehl im Haar, wie kommt das nur?
Mehl auf dem Boden, Mehl auf dem Hund,
wir backen Plätzchen, das ist gesund!
```

---

## Weltlich: instrumental

### 14 · Schneeflöckchen-Walzer (instrumental)
- **Stil:** `Instrumental waltz in 3/4, celesta, strings, harp, gentle falling snow, winter fairy tale, loopable, 90 bpm`
- **Ausschluss:** `drums, vocals, loud, EDM`

### 15 · Schlittenfahrt nach Brezelbach (instrumental)
- **Stil:** `Light orchestral sleigh ride, sleigh bells, pizzicato strings, woodwinds, cheerful, original melody, bouncy, 128 bpm`
- **Ausschluss:** `vocals, heavy drums, EDM`

### 16 · Kerzenschein (instrumental)
- **Stil:** `Cozy fireplace jazz, solo nylon guitar and soft piano, slow Christmas evening, warm, quiet, intimate, loopable, 68 bpm`
- **Ausschluss:** `drums, vocals, loud, EDM`

### 20 · Der Dorfplatz im Schnee (instrumental)
- **Stil:** `Ambient winter folk instrumental, soft piano, glockenspiel, warm pads, distant church bells, calm snowy village square, slowly evolving, loopable, 58 bpm`
- **Ausschluss:** `drums, vocals, loud, EDM`

---

## Ablauf

1. Cornelius erzeugt je Nummer 1–2 Fassungen in Suno (Stil und Text wie oben, gern abgeändert) und wählt aus.
2. Die gewählten Stücke kommen als MP3 in das Klang-Repo (`musik/`), Kennung `weihnacht-<nr>-<kurztitel>`.
3. Claude trägt sie in die Playlist `weihnachtsbaeckerei` ein (`music.json`); Lautstärke und Abschalten laufen über die gewohnten Einstellungen; die Playlist läuft nur in der Saison und nur auf der Brezelbach-Seite.
4. Je Stück ein Eintrag in `THIRD_PARTY.md` (Suno, Monat, Auswahl durch Cornelius, CC BY-SA 4.0).

**Hinweis zu den Texten:** Die christlichen Texte folgen den Evangelien (Lukas 2, Matthäus 2: Herbergssuche, Stall, Hirten, Engel, Stern, drei Könige mit Gold, Weihrauch und Myrrhe; die Namen Caspar, Melchior und Balthasar sind Überlieferung; der Sternsinger-Segen „C+M+B“ ist ein Brauch). Es sind Entwürfe; Cornelius ändert, was ihm nicht passt, und kürzt, wo Suno zu lange Texte nicht mag.
