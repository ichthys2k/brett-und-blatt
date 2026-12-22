# Werkzeug „Wortformen“: Deklinieren, Konjugieren, Steigern

Für Latein, Französisch, Englisch und Deutsch (#2006). Eine Notiz ist ein Wort mit Beugungsklasse und Stammformen. Das Programm bildet daraus alle Formen und macht von selbst eine Frage je Form („amica: Dativ Plural?“, „nous … (parler; présent)“), auf Wunsch auch umgekehrt („Bestimme die Form amicae“). Man schreibt also **nie Formen oder Falschantworten von Hand**, außer bei Ausnahmen (Abschnitt 6). Die Fragen laufen in allen Lernspielen als Auswahlfrage oder zum Tippen; in Anki entsteht je Wort eine Karte mit der ganzen Tabelle. Code: `packages/engine/src/lang/`.

## 1. Datei `wortformen.txt`

Eine Datei je Thema, neben `fragen.txt` und den anderen: `content/<fach>/kl<n>/<nn>-<thema>/wortformen.txt`. Der Kopf, genau so (Fach, Paket-id, Name und Datum anpassen); zwischen den Spalten steht ein **Tabulator**:

```text
#separator:tab
#html:true
#notetype:Brett & Blatt: Wortformen
#deck:Brett & Blatt::Latein
#columns:guid	Stapel	Wort	Sprache	Paradigma	Stammformen	Bedeutung	Reihen	Feste Formen	Fragen	Erklärung	Stufe	Thema	Tabelle	Tags
#guid column:1
#deck column:2
#tags column:15
#bub paket:{"id":"latein-kl6-04-wortformen","name":"Latein Klasse 6 – a- und o-Deklination (Wortformen)","license":"CC-BY-SA-4.0","hinweis":"Von Claude erstellt (21.12.2026) in eigenen Worten, ohne Schulbuchtexte; vor dem Einsatz fachlich prüfen."}
```

| Spalte | Inhalt |
|---|---|
| guid | `bub:<fach>:kl<n>-<nn>:form-<kennung>`, nie wieder ändern |
| Stapel | `Brett & Blatt::<Fach>::<Thema>` |
| Wort | Grundform, wie sie im Wörterbuch steht: `amica`, `laudare`, `s'appeler`, `go`, `der Mann` |
| Sprache | `la`, `fr`, `en` oder `de` |
| Paradigma | Kennung der Beugungsklasse (Abschnitt 2 bis 5) oder `fest` (Abschnitt 6) |
| Stammformen | was die Klasse verlangt, mit Komma getrennt; bei vielen Klassen leer |
| Bedeutung | deutsche Bedeutung, steht mit in der Frage; bei Deutsch leer |
| Reihen | welche Formen gefragt werden (Abschnitt 7); leer = alle |
| Feste Formen | Ausnahmen (Abschnitt 6), sonst leer |
| Fragen | leer = üblich; sonst eins oder mehrere aus `form; bestimmen; grundform` (Abschnitt 8) |
| Erklärung | ein bis zwei Sätze für die Rückmeldung, gilt für alle Fragen der Notiz |
| Stufe | 1 bis 5 |
| Thema | kurzes Thema |
| Tabelle | **leer lassen**, wird gefüllt (unten) |
| Tags | `fach::<fach> klasse::<n> niveau::e`, dazu `tippen::genau` (Latein, Englisch, Deutsch) oder `tippen::akzente` (Französisch) |

Tabelle füllen, dann ohne `WORTFORMEN_SCHREIBEN` prüfen:

```sh
WORTFORMEN_SCHREIBEN=1 WORTFORMEN_PFAD=latein/kl6/04 corepack pnpm exec vitest run --no-fsModuleCache tests/wortformen-inhalte.test.ts
WORTFORMEN_PFAD=latein/kl6/04 corepack pnpm exec vitest run --no-fsModuleCache tests/wortformen-inhalte.test.ts
```

Der Test meldet jeden Fehler mit guid und Grund, z. B. „capere, capio gehört zu verb-kurz-i, nicht zu verb-kons“. **Danach die gefüllte Tabelle durchlesen**: Sie zeigt genau die Formen, die gefragt werden. Mit `WORTFORMEN_ORDNER=/tmp/<ordner>` prüft der Test auch `wortformen*.txt` außerhalb von `content/`.

## 2. Latein

Ohne Längenzeichen. Stammformen wie im Wörterbuch, fehlende als `-`.

| Paradigma | Stammformen |
|---|---|
| `nomen-a` | `amica, amicae, f` |
| `nomen-o` | `amicus, amici, m`; `puer, pueri, m`; `ager, agri, m`; `templum, templi, n` |
| `nomen-kons` | 3. Deklination, Gen. Pl. -um: `rex, regis, m`; `corpus, corporis, n` |
| `nomen-misch` | Abl. -e, Gen. Pl. -ium: `urbs, urbis, f` |
| `nomen-i` | Abl. -i, Gen. Pl. -ium: `mare, maris, n`; `turris, turris, f` |
| `nomen-u` | `senatus, senatus, m`; auch `domus, domus, f` |
| `nomen-e` | `res, rei, f` |
| `adj-ao` | `magnus, magna, magnum`; `pulcher, pulchra, pulchrum` |
| `adj-pron` | Gen. -ius, Dat. -i: `solus, sola, solum` |
| `adj-3` | `acer, acris, acre`; `fortis, forte`; `felix, felicis` |
| `adj-kons` | Abl. -e, Gen. Pl. -um: `vetus, veteris` |
| `adj-ppa` | Partizip Präsens: `laudans, laudantis` |
| `adj-komparativ` | `fortior, fortius` |
| `verb-a` | `laudare, laudo, laudavi, laudatum` |
| `verb-e` | `monere, moneo, monui, monitum` |
| `verb-kons` | `mittere, mitto, misi, missum` |
| `verb-kurz-i` | „gemischte“ Konjugation: `capere, capio, cepi, captum` |
| `verb-i` | `audire, audio, audivi, auditum` |
| `verb-unreg` | leer bei `esse`, `posse`, `ire`, `velle`, `nolle`, `malle`, `ferre`, `fieri`; Komposita von esse, ire, ferre mit Stammformen: `adesse, adsum, adfui, -`; `transire, transeo, transii, transitum` |
| `pronomen` | leer: `is`, `idem`, `hic`, `ille`, `iste`, `ipse`, `qui`, `quis`, `ego`, `tu`, `nos`, `vos`, `se` |

- Vierte Angabe beim Substantiv: `sg` (nur Singular) oder `pl` (nur Plural).
- Deponentien und Semideponentien mit `-us sum`: `hortari, hortor, hortatus sum`; `gaudere, gaudeo, gavisus sum`. Sie haben kein „Aktiv“; `präsens` genügt.
- Vierte Stammform auf -us/-um; `-`, wenn es kein PPP gibt (dann fehlt das Passiv im Perfekt). Bildet ein Verb **gar kein Passiv**, in „Reihen“ nur Aktiv wählen (Standard).
- Zusammengesetzte Formen stehen im Maskulinum (laudatus sum), die Frage sagt das dazu. laudavere und laudata sum gelten beim Bestimmen, werden aber nicht angezeigt.

```text
bub:latein:kl6-04:form-amica	Brett & Blatt::Latein::a- und o-Deklination	amica	la	nomen-a	amica, amicae, f	Freundin				Genitiv und Dativ Singular sehen aus wie der Nominativ Plural: amicae.	2	a- und o-Deklination		fach::latein klasse::6 niveau::e tippen::genau
bub:latein:kl6-04:form-amicus	Brett & Blatt::Latein::a- und o-Deklination	amicus	la	nomen-o	amicus, amici, m	Freund	nominativ genitiv dativ akkusativ ablativ vokativ			Nur Wörter auf -us haben einen eigenen Vokativ: amice.	2	a- und o-Deklination		fach::latein klasse::6 niveau::e tippen::genau
bub:latein:kl6-04:form-templum	Brett & Blatt::Latein::a- und o-Deklination	templum	la	nomen-o	templum, templi, n	Tempel				Neutra: Nominativ und Akkusativ sind gleich, im Plural auf -a.	2	a- und o-Deklination		fach::latein klasse::6 niveau::e tippen::genau
bub:latein:kl6-04:form-magnus	Brett & Blatt::Latein::a- und o-Deklination	magnus	la	adj-ao	magnus, magna, magnum	groß	m f		bestimmen	Das Adjektiv richtet sich in Kasus, Numerus und Genus nach dem Substantiv.	3	a- und o-Deklination		fach::latein klasse::6 niveau::e
bub:latein:kl6-05:form-laudare	Brett & Blatt::Latein::Präsens	laudare	la	verb-a	laudare, laudo, laudavi, laudatum	loben	präsens; imperativ; präsens infinitiv			a-Konjugation: Das a des Stamms verschwindet nur in laudo.	2	Präsens		fach::latein klasse::6 niveau::e tippen::genau
bub:latein:kl6-05:form-esse	Brett & Blatt::Latein::Präsens	esse	la	verb-unreg		sein	präsens			esse ist unregelmäßig und muss auswendig gelernt werden.	2	Präsens		fach::latein klasse::6 niveau::e tippen::genau
bub:latein:kl9-04:form-capere	Brett & Blatt::Latein::Konjunktiv	capere	la	verb-kurz-i	capere, capio, cepi, captum	fangen	präsens konjunktiv aktiv passiv; imperfekt konjunktiv 3sg			Moduszeichen im Konjunktiv Präsens ist hier -a-.	4	Konjunktiv		fach::latein klasse::9 niveau::e tippen::genau
bub:latein:kl9-04:form-odisse	Brett & Blatt::Latein::Konjunktiv	odisse	la	fest		hassen		1. Person Singular = odi; 2. Person Singular = odisti; 3. Person Singular = odit; 1. Person Plural = odimus; 2. Person Plural = odistis; 3. Person Plural = oderunt / odere		odisse hat nur Perfektformen, die Bedeutung ist Präsens.	4	Konjunktiv		fach::latein klasse::9 niveau::e tippen::genau
```

## 3. Französisch

| Paradigma | Wörter, Stammformen |
|---|---|
| `verbe-er` | leer; Schreibbesonderheiten von selbst: manger, commencer, acheter, appeler, jeter, préférer, payer, nettoyer |
| `verbe-ir` | mit -iss-: finir, choisir |
| `verbe-dormir` | ohne -iss-: partir, sortir, dormir, servir, sentir, mentir |
| `verbe-re` | attendre, vendre, répondre |
| `verbe-irr` | eingebaut, Liste unten |
| `adjectif` | leer; unklares Femininum als feste Form (die Meldung sagt es) |
| `adjectif-inv` | unveränderlich: marron, orange |
| `nom` | nur der Plural: cheval, cadeau, œil |

- Hilfsverb und Angleichung kommen von selbst (arriver, partir, venir … mit être). Reflexive Verben als `se laver`, `s'appeler`.
- Bei être fragt das Programm il und elle, ils und elles getrennt; bei je, tu, nous, vous steht „männlich“ in der Frage.
- Gefragt ist die Verbform ohne Pronomen (`mangeons`, `ai parlé`, `me lave`). Die Lücke zeigt `j’…` oder `je …`.
- Beide erlaubten Schreibweisen gelten: paie/paye, connaît/connait, préférerai/préfèrerai.

Eingebaute unregelmäßige Verben: être, avoir, aller, faire, pouvoir, vouloir, devoir, savoir, valoir, venir, tenir, prendre, mettre, battre, dire, lire, écrire, rire, conduire, construire, traduire, produire, détruire, plaire, suivre, vivre, voir, croire, boire, recevoir, connaître, paraître, naître, mourir, courir, ouvrir, couvrir, offrir, souffrir, cueillir, envoyer, craindre, peindre, éteindre, joindre. Dazu: devenir, revenir, prévenir, parvenir, intervenir, se souvenir, obtenir, contenir, retenir, appartenir, soutenir, maintenir, apprendre, comprendre, surprendre, reprendre, entreprendre, permettre, promettre, remettre, admettre, transmettre, soumettre, combattre, refaire, satisfaire, redire, relire, élire, décrire, inscrire, apercevoir, décevoir, réduire, introduire, séduire, reproduire, accueillir, sourire, revoir, reconnaître, disparaître, apparaître, découvrir, parcourir, poursuivre, survivre, renvoyer, rejoindre.

```text
bub:franzoesisch:kl6-07:form-parler	Brett & Blatt::Französisch::Präsens der Grundverben	parler	fr	verbe-er		sprechen	présent			Endungen: -e, -es, -e, -ons, -ez, -ent.	2	Präsens der Grundverben		fach::franzoesisch klasse::6 niveau::g niveau::m niveau::e tippen::akzente
bub:franzoesisch:kl6-07:form-manger	Brett & Blatt::Französisch::Präsens der Grundverben	manger	fr	verbe-er		essen	présent			Vor -ons bleibt das e: nous mangeons.	2	Präsens der Grundverben		fach::franzoesisch klasse::6 niveau::g niveau::m niveau::e tippen::akzente
bub:franzoesisch:kl6-07:form-etre	Brett & Blatt::Französisch::Präsens der Grundverben	être	fr	verbe-irr		sein	présent			être ist ganz unregelmäßig.	2	Präsens der Grundverben		fach::franzoesisch klasse::6 niveau::g niveau::m niveau::e tippen::akzente
bub:franzoesisch:kl7-07:form-finir-pc	Brett & Blatt::Französisch::Passé composé	finir	fr	verbe-ir		beenden	passé composé; participe passé			avoir + Partizip auf -i, keine Angleichung an das Subjekt.	2	Passé composé		fach::franzoesisch klasse::7 niveau::g niveau::m niveau::e tippen::akzente
bub:franzoesisch:kl7-07:form-aller-pc	Brett & Blatt::Französisch::Passé composé	aller	fr	verbe-irr		gehen	passé composé			Mit être richtet sich das Partizip nach dem Subjekt.	3	Passé composé		fach::franzoesisch klasse::7 niveau::g niveau::m niveau::e tippen::akzente
bub:franzoesisch:kl6-07:form-beau	Brett & Blatt::Französisch::Präsens der Grundverben	beau	fr	adjectif		schön	sg pl; m f vokal			Vor Vokal und stummem h: un bel arbre.	3	Präsens der Grundverben		fach::franzoesisch klasse::6 niveau::m niveau::e tippen::akzente
bub:franzoesisch:kl6-07:form-cheval	Brett & Blatt::Französisch::Präsens der Grundverben	cheval	fr	nom		Pferd				Aus -al wird im Plural meist -aux.	2	Präsens der Grundverben		fach::franzoesisch klasse::6 niveau::g niveau::m niveau::e tippen::akzente
```

## 4. Englisch

| Paradigma | Wörter, Stammformen |
|---|---|
| `verb-irr` | leer; Verb aus der Liste unten |
| `verb-reg` | leer; -s, -ed, -ing mit allen Schreibregeln |
| `adjective` | leer bei ein- und dreisilbigen und solchen auf -y; bei anderen zweisilbigen `er`, `more` oder `er/more` |
| `noun` | leer; Plural mit Ausnahmen (children, knives, potatoes, sheep) |

- Britische Form zuerst, amerikanische gilt auch (travelled/traveled, got/gotten).
- Die Stufen folgen `lehrplan-englisch.md`, Abschnitt 4.7, ergänzt um weitere Verben:

<!-- verben -->
- Stufe 1: become, begin, be, break, bring, buy, can, catch, come, cut, do, draw, drink, drive, eat, fall, feel, find, fly, forget, get, give, go, have, hear, know, leave, lose, make, meet, put, read, run, say, see, sing, sit, sleep, speak, stand, swim, take, teach, tell, think, wear, write
- Stufe 2: blow, build, choose, feed, fight, grow, hide, hit, hold, hurt, keep, learn, mean, pay, ride, ring, sell, send, show, shut, spend, steal, throw, understand, wake, win
- Stufe 3: bend, bite, broadcast, burn, cost, deal, dig, dream, freeze, hang, lay, lead, lend, let, lie, light, mistake, misunderstand, overcome, prove, rebuild, rewrite, set, shake, shine, shoot, smell, sow, speed, spell, spill, spin, spit, spoil, spring, stick, sting, swear, sweep, swing, tear, undo, wind
- Stufe 4: arise, awake, bear, beat, bet, bind, bleed, breed, burst, cast, cling, creep, dwell, flee, fling, forbid, forecast, foresee, forgive, grind, kneel, lean, leap, mow, outgrow, overtake, quit, rise, saw, seek, sew, shrink, sink, slide, sling, split, spread, stink, stride, strike, strive, swell, tread, undergo, undertake, upset, weave, weep, withdraw, wring
<!-- /verben -->

```text
bub:englisch:kl5-02:form-go	Brett & Blatt::Englisch::Irregular verbs 1	go	en	verb-irr		gehen				go – went – gone	1	Irregular verbs 1		fach::englisch klasse::5 niveau::g niveau::m niveau::e tippen::genau
bub:englisch:kl5-02:form-be	Brett & Blatt::Englisch::Irregular verbs 1	be	en	verb-irr		sein	present; s; past			be hat im Präsens drei, im simple past zwei Formen.	1	Irregular verbs 1		fach::englisch klasse::5 niveau::g niveau::m niveau::e tippen::genau
bub:englisch:kl5-02:form-learn	Brett & Blatt::Englisch::Irregular verbs 1	learn	en	verb-irr		lernen	past; participle			Beide Formen sind richtig: learnt (britisch) und learned.	2	Irregular verbs 1		fach::englisch klasse::5 niveau::m niveau::e tippen::genau
bub:englisch:kl5-02:form-stop	Brett & Blatt::Englisch::Irregular verbs 1	stop	en	verb-reg		anhalten				Kurzer Vokal vor einem Konsonanten: Verdopplung vor -ed und -ing.	2	Irregular verbs 1		fach::englisch klasse::5 niveau::g niveau::m niveau::e tippen::genau
bub:englisch:kl6-06:form-happy	Brett & Blatt::Englisch::Quantities and comparison	happy	en	adjective		glücklich				Aus y wird i: happier, happiest.	2	Quantities and comparison		fach::englisch klasse::6 niveau::g niveau::m niveau::e tippen::genau
bub:englisch:kl6-06:form-modern	Brett & Blatt::Englisch::Quantities and comparison	modern	en	adjective	more	modern				Zweisilbige Adjektive ohne -y steigert man meist mit more und most.	2	Quantities and comparison		fach::englisch klasse::6 niveau::g niveau::m niveau::e tippen::genau
bub:englisch:kl6-06:form-child	Brett & Blatt::Englisch::Quantities and comparison	child	en	noun		Kind				Unregelmäßiger Plural ohne -s.	1	Quantities and comparison		fach::englisch klasse::6 niveau::g niveau::m niveau::e tippen::genau
```

## 5. Deutsch

| Paradigma | Wörter, Stammformen |
|---|---|
| `verb-stark` | starke und unregelmäßige Verben aus der Liste unten, auch mit Vorsilbe |
| `verb-schwach` | alle regelmäßigen Verben |
| `nomen` | `der Mann, des Mannes, die Männer`; ohne Plural `-` |

- Trennbare Vorsilbe mit `|`, untrennbare mit `~`, dazu das Hilfsverb: `an|kommen, sein`; `über~setzen, haben`. Bei be-, ent-, er-, ge-, ver-, zer- erkennt das Programm die Vorsilbe selbst.
- Hilfsverb weglassen geht nur bei einfachen Verben; bei Zusammensetzungen starker Verben ist es Pflicht (`verstehen` mit `haben`).
- „sie“ in den Fragen ist die Mehrzahl. Konjunktiv II hat oft zwei gültige Formen (hülfe/hälfe), beide zählen.
- Vorgangspassiv in „Reihen“ mit `passiv`, nur bei Verben, die eins bilden.

Starke Verben: beginnen, beißen, biegen, bieten, binden, bitten, bleiben, braten, brechen, brennen, bringen, denken, essen, fahren, fallen, fangen, finden, fliegen, fließen, fressen, frieren, geben, gehen, gelingen, genießen, gewinnen, gießen, graben, greifen, halten, hängen, heben, heißen, helfen, kennen, klingen, kommen, kriechen, laden, lassen, laufen, leiden, leihen, lesen, liegen, lügen, nehmen, nennen, raten, reißen, reiten, rennen, riechen, rufen, scheinen, schieben, schießen, schlafen, schlagen, schließen, schneiden, schreiben, schweigen, schwimmen, sehen, singen, sinken, sitzen, sprechen, springen, stehen, stehlen, steigen, sterben, streiten, tragen, treffen, treiben, treten, trinken, vergessen, verlieren, wachsen, waschen, werfen, ziehen. Dazu sein, haben, werden, wissen, tun, können, müssen, dürfen, sollen, wollen, mögen.

```text
bub:deutsch:kl5-04:form-gehen	Brett & Blatt::Deutsch::Verben und Fälle	gehen	de	verb-stark			präsens; präteritum; perfekt			Starkes Verb: Der Stammvokal ändert sich (gehen, ging, gegangen).	2	Verben und Fälle		fach::deutsch klasse::5 niveau::g niveau::m niveau::e tippen::genau
bub:deutsch:kl5-04:form-ankommen	Brett & Blatt::Deutsch::Verben und Fälle	ankommen	de	verb-stark	an|kommen, sein		präsens; perfekt			Trennbares Verb: Die Vorsilbe steht am Ende (ich komme an).	2	Verben und Fälle		fach::deutsch klasse::5 niveau::g niveau::m niveau::e tippen::genau
bub:deutsch:kl5-04:form-arbeiten	Brett & Blatt::Deutsch::Verben und Fälle	arbeiten	de	verb-schwach			präsens; präteritum			Nach d und t steht ein e vor der Endung: du arbeitest.	2	Verben und Fälle		fach::deutsch klasse::5 niveau::g niveau::m niveau::e tippen::genau
bub:deutsch:kl5-04:form-mann	Brett & Blatt::Deutsch::Verben und Fälle	der Mann	de	nomen	der Mann, des Mannes, die Männer				form; bestimmen	Den Fall erkennst du am Artikel.	2	Verben und Fälle		fach::deutsch klasse::5 niveau::g niveau::m niveau::e tippen::genau
bub:deutsch:kl5-04:form-geben-k2	Brett & Blatt::Deutsch::Verben und Fälle	geben	de	verb-stark			konjunktiv II			Konjunktiv II kommt vom Präteritum mit Umlaut: gab, gäbe.	4	Verben und Fälle		fach::deutsch klasse::5 niveau::m niveau::e tippen::genau
```

## 6. Ausnahmen: „Feste Formen“ und Paradigma `fest`

**Einzelne Formen ändern:** im Feld „Feste Formen“ `Merkmale = Form`, mehrere gültige mit ` / `, mehrere Zeilen mit `;` (oder `<br>`). Ein Strich streicht die Form.

| Eintrag | Wirkung |
|---|---|
| `nominativ pl = di / dei` | ersetzt den Nominativ Plural von deus, beide Formen gelten |
| `imperativ sg = –` | diese Form wird nicht gefragt |
| `sg f = favorite` | Femininum eines französischen Adjektivs |

**Alles selbst eintragen:** Paradigma `fest`, dann ist die linke Seite die Beschriftung in der Frage. So gehen auch andere Sprachen (Feld Sprache z. B. `es`). „Reihen“ bleibt leer, es braucht mindestens drei verschiedene Formen. Beispiel: die Zeile `odisse` in Abschnitt 2.

## 7. Feld „Reihen“

Merkmale mit Leerzeichen, mehrere Gruppen mit `;`. Nennt eine Gruppe von einer Art mehrere (`präsens imperfekt`), gelten alle; was sie nicht nennt, gilt ganz, außer: Latein und Deutsch nehmen ohne Angabe **Indikativ und Aktiv**, Latein lässt den Vokativ weg, Deutsch nimmt den bestimmten Artikel. Groß- und Kleinschreibung und Akzente sind egal.

| Sprache | Merkmale |
|---|---|
| Latein, Verb | präsens, imperfekt, futur I, perfekt, plusquamperfekt, futur II; indikativ, konjunktiv, imperativ, infinitiv, partizip, gerundium, gerundivum; aktiv, passiv; `1sg` … `3pl`, sg, pl |
| Latein, Nomen | nominativ, genitiv, dativ, akkusativ, ablativ, vokativ; sg, pl; m, f, n |
| Französisch | présent, passé composé, imparfait, plus-que-parfait, futur simple, futur composé, conditionnel présent, conditionnel passé, subjonctif, impératif, participe passé, participe présent; `1sg` … `3pl`; m, f; bei Adjektiven auch `vokal` (bel, nouvel) |
| Englisch | present, s, past, participle, ing; positiv, komparativ, superlativ; sg, pl |
| Deutsch, Verb | präsens, präteritum, perfekt, plusquamperfekt, futur I; indikativ, konjunktiv I, konjunktiv II, imperativ, infinitiv, partizip I, partizip II; aktiv, passiv; `1sg` … `3pl` |
| Deutsch, Nomen | nominativ, genitiv, dativ, akkusativ; sg, pl; bestimmt, unbestimmt |

Beispiele: `präsens; perfekt` · `präsens konjunktiv aktiv passiv` · `perfekt passiv 3sg 3pl` · `imperativ`. **Nur die Formen wählen, die in dieser Klasse dran sind**: Ohne „Reihen“ ergibt ein lateinisches Verb über 250 Fragen.

## 8. Was gefragt wird

- `form` (üblich in allen Sprachen): Bestimmung oder Lücke, Antwort ist die Form. Falschantworten sind typische Fehler (goed, mangons, corporem) und Nachbarformen, nie eine ebenfalls richtige Form.
- `bestimmen` (üblich nur bei Latein): „Bestimme die Form ‚amicae‘.“ Die Lösung nennt alle gültigen Bestimmungen („Genitiv Singular / Dativ Singular / Nominativ Plural“); getippt genügt eine davon.
- `grundform`: „Zu welcher Grundform gehört ‚went‘?“ Falschantworten sind andere Lösungen des Stapels; erst ab etwa fünf Wörtern sinnvoll.

Getippte Formen werden streng geprüft: Akzente zählen immer, mit `tippen::genau` jedes Zeichen. Zum Tippen erscheint ein Textfeld mit Sonderzeichen-Leiste (`zeichen(fr)`: é è ê ë à â ç î ï ô œ ù û ’) und auf Wunsch allen Buchstaben für den Controller. Dieselbe Leiste bekommen französische Fragen, Begriffe und Paare mit `tippen::akzente` oder `tippen::genau`. Die ganze Tabelle zum Ausfüllen (`WordFormTable`) gibt es zum Ausprobieren auf `#/werkzeuge`, noch nicht im Lernen-Hub.

## 9. Grenzen

Nicht vom Programm gebildet, sondern als `fest` oder feste Form einzutragen:

- **Latein:** quisque, quidam, aliquis, uterque; odisse, coepisse, meminisse; griechische Deklination (Aeneas); Steigerung und Adverbien; Supinum; unpersönliches Passiv (itur). Längen fehlen, darum sind Nominativ und Ablativ der a-Deklination gleich geschrieben.
- **Französisch:** passé simple, subjonctif passé, reflexive Verben mit Dativ (elle s'est lavé les mains), Angleichung an ein vorangestelltes Objekt, zusammengesetzte Substantive, Verben außerhalb der Liste.
- **Englisch:** Verlaufsformen und Fragen (dafür Satz oder Lückentext), Modalverben außer can, hang – hanged, Fremdwort-Plurale (thesis, cactus).
- **Deutsch:** Futur II, Zustandspassiv, reflexive Verben, Adjektivbeugung, seltene starke Verben (befehlen, gelten), schwankende Verben (backen, senden).

Meldet der Test „steht nicht in der Liste“, das Paradigma nicht auf ein ähnliches umbiegen, sondern `fest` nehmen.
