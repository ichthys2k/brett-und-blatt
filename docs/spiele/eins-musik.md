# Eins!: Musik je Kartenseite – 8 Aufträge für Suno

Für die Playlists „Eins! – Helle Seite“ (`eins-hell`) und „Eins! – Dunkle Seite“ (`eins-dunkel`) im Modus **Wenden (Flip)** (#51, Plan [`uno.md`](uno.md)). Beim Wenden blendet die Musik in zwei Sekunden zur anderen Seite über. Cornelius erzeugt die Stücke mit Suno (CC BY-SA 4.0 wie die übrigen Stücke), wählt aus und legt sie im Klang-Repo unter `musik/` ab; Claude trägt sie in `packages/ui/src/audio/music.json` ein. **Alles original**, keine Anlehnung an fremde Titel oder an die Musik bekannter Kartenspiele.

**Grundidee:** Beide Seiten sind **dasselbe Kartenspiel in zwei Stimmungen**. Hell ist ein bunter Spieltisch am Nachmittag, dunkel derselbe Tisch nach Mitternacht, wenn die harten Karten kommen. Damit die Überblendung nicht holpert, liegen beide Seiten im selben Tempo-Bereich (etwa 100 bis 120 bpm), und die dunklen Stücke klingen wie die hellen, nur in Moll, tiefer und dichter.

**Für alle Stücke**
- **Instrumental:** den Schalter „Instrumental“ einschalten, das Textfeld leer lassen. Es ist Spielmusik im Hintergrund; Gesang lenkt beim Rechnen der Karten ab.
- **2 bis 3 Minuten, schleifenfähig:** ohne harten Anfang und ohne Knall am Ende, weil die Playlist überblendet.
- Stilfeld kurz halten (höchstens etwa 200 Zeichen), englische Stilwörter.
- **Ausschluss** („Exclude styles“) für alle: `vocals, singing, choir, rap, heavy metal, screaming, dubstep, horror, casino` (kein Casino-Klang, Jugendschutz wie beim Farbensortierer).
- Je Auftrag 2 Fassungen erzeugen und eine auswählen; Anfang und Schluss anhören.
- Kennung beim Ablegen: `eins-hell-<kurztitel>.mp3` bzw. `eins-dunkel-<kurztitel>.mp3`, klein und mit Bindestrichen. Den Titel für die App bitte dazuschreiben.

Bis die neuen Stücke da sind, lassen sich vorhandene Stücke zusätzlich in diese Playlists legen: im Katalog mit `"also": ["eins-hell"]` am Stück, ohne es aus seiner Playlist zu nehmen.

---

## Helle Seite (`eins-hell`)

Fröhlich, hell und verspielt; ein Familienspiel am Küchentisch, Karten flattern, jemand lacht.

### H1 · Farbenwirbel
- **Stil:** `playful bright pop instrumental, plucky pizzicato strings, marimba, light ukulele, bouncy bass, handclaps, cheerful family game, major key, 116 bpm`
- **Titel:** Farbenwirbel

### H2 · Noch eine Karte
- **Stil:** `light jazzy swing instrumental, brushed drums, walking upright bass, playful clarinet, piano stabs, cozy card table, cheeky, major key, 112 bpm`
- **Titel:** Noch eine Karte

### H3 · Plus zwei, bitte
- **Stil:** `upbeat folk-pop instrumental, whistling melody, acoustic guitar strums, glockenspiel, tambourine, sunny afternoon, mischievous, major key, 108 bpm`
- **Titel:** Plus zwei, bitte

### H4 · Richtungswechsel
- **Stil:** `quirky chiptune-meets-orchestra instrumental, soft 8-bit lead, pizzicato strings, xylophone, light percussion, playful twists, major key, 120 bpm`
- **Titel:** Richtungswechsel

---

## Dunkle Seite (`eins-dunkel`)

Geheimnisvoll, dunkler und treibend; derselbe Tisch nach Mitternacht, Kerzen statt Sonne, die Karten werden gemeiner. Spannend, aber nicht unheimlich – es spielen auch Kinder.

### D1 · Mitternachtsrunde
- **Stil:** `dark playful noir instrumental, pizzicato cello, low clarinet, muted trumpet, ticking percussion, sneaky, minor key, mysterious card game at midnight, 112 bpm`
- **Titel:** Mitternachtsrunde

### D2 · Ziehen bis zur Farbe
- **Stil:** `driving cinematic instrumental, staccato low strings, taiko-light drums, deep piano ostinato, tense but fun, minor key, card game showdown, 118 bpm`
- **Titel:** Ziehen bis zur Farbe

### D3 · Alle aussetzen
- **Stil:** `mischievous dark folk instrumental, minor-key fiddle, accordion, plucked bass, stomping rhythm, candlelit tavern, playful villain, 110 bpm`
- **Titel:** Alle aussetzen

### D4 · Die andere Seite
- **Stil:** `moody synthwave instrumental, warm analog bass, soft arpeggios, muted lead, steady pulse, mysterious, minor key, no harsh sounds, 104 bpm`
- **Titel:** Die andere Seite

---

## Stand (1.12.2026)

- **D4 „Die andere Seite“** ist da (`eins-dunkel-die-andere-seite.mp3`, 3:14, im Klang-Repo seit PR #6) und steht in `eins-dunkel`.
- Als Brücke liegt **„Nachtpartie“** (Denkraum) mit `"also": ["eins-dunkel"]` zusätzlich auf der dunklen Seite, damit dort zwei Stücke abwechseln. Entfernen, sobald weitere dunkle Stücke da sind.
- Die helle Seite hat noch kein Stück und spielt den Kartentisch.
- Die übrigen sieben Aufträge folgen nach dem 26.12.2026 (dann gibt es wieder Suno-Downloads). Hochladen über die Seite „Eins! Musik“ (Claude-Artefakt mit Kopierknöpfen und MP3-Upload je Auftrag).

## Danach

Die gewählten Dateien hier im Chat hochladen oder in `musik/` im Klang-Repo legen, mit Titel. Claude trägt sie mit `"playlist": "eins-hell"` bzw. `"eins-dunkel"` in den Katalog ein. Sobald eine Seite ein Stück hat, wechselt die Musik beim Wenden; hat nur eine Seite Stücke, läuft auf der anderen weiter der Kartentisch.
