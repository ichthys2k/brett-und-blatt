/*
 * Unregelmäßige englische Verben, eigene Zusammenstellung: Grundform, simple past, past participle, deutsche Bedeutung; Stufe 1 (Klasse 5) bis 4
 * (Klasse 8, selten) wie in `docs/spiele/lehrplan-englisch.md`, Abschnitt 4.7, ergänzt um weitere Verben. Mehrere gültige Formen trennt „/“, zuerst die britische; amerikanische („gotten“) steht dahinter.
 */
export interface EnglishIrregular {
  past: readonly string[];
  participle: readonly string[];
  german: string;
  level: 1 | 2 | 3 | 4;
}

const RAW: Readonly<Record<1 | 2 | 3 | 4, string>> = {
  1: `become|became|become|werden
begin|began|begun|beginnen
be|was/were|been|sein
break|broke|broken|brechen, kaputt machen
bring|brought|brought|bringen
buy|bought|bought|kaufen
can|could|-|können
catch|caught|caught|fangen
come|came|come|kommen
cut|cut|cut|schneiden
do|did|done|tun, machen
draw|drew|drawn|zeichnen
drink|drank|drunk|trinken
drive|drove|driven|fahren
eat|ate|eaten|essen
fall|fell|fallen|fallen
feel|felt|felt|fühlen
find|found|found|finden
fly|flew|flown|fliegen
forget|forgot|forgotten|vergessen
get|got|got/gotten|bekommen, werden
give|gave|given|geben
go|went|gone|gehen
have|had|had|haben
hear|heard|heard|hören
know|knew|known|wissen, kennen
leave|left|left|verlassen, abfahren
lose|lost|lost|verlieren
make|made|made|machen
meet|met|met|treffen
put|put|put|setzen, stellen, legen
read|read|read|lesen
run|ran|run|rennen
say|said|said|sagen
see|saw|seen|sehen
sing|sang|sung|singen
sit|sat|sat|sitzen
sleep|slept|slept|schlafen
speak|spoke|spoken|sprechen
stand|stood|stood|stehen
swim|swam|swum|schwimmen
take|took|taken|nehmen
teach|taught|taught|unterrichten
tell|told|told|erzählen
think|thought|thought|denken
wear|wore|worn|tragen (Kleidung)
write|wrote|written|schreiben`,
  2: `blow|blew|blown|blasen, wehen
build|built|built|bauen
choose|chose|chosen|wählen
feed|fed|fed|füttern
fight|fought|fought|kämpfen
grow|grew|grown|wachsen
hide|hid|hidden|verstecken
hit|hit|hit|schlagen, treffen
hold|held|held|halten
hurt|hurt|hurt|verletzen, wehtun
keep|kept|kept|behalten
learn|learnt/learned|learnt/learned|lernen
mean|meant|meant|bedeuten, meinen
pay|paid|paid|bezahlen
ride|rode|ridden|reiten, fahren
ring|rang|rung|läuten, anrufen
sell|sold|sold|verkaufen
send|sent|sent|schicken
show|showed|shown/showed|zeigen
shut|shut|shut|schließen
spend|spent|spent|ausgeben, verbringen
steal|stole|stolen|stehlen
throw|threw|thrown|werfen
understand|understood|understood|verstehen
wake|woke|woken|aufwachen, wecken
win|won|won|gewinnen`,
  3: `bend|bent|bent|biegen
bite|bit|bitten|beißen
broadcast|broadcast|broadcast|senden (Rundfunk)
burn|burnt/burned|burnt/burned|brennen
cost|cost|cost|kosten
deal|dealt|dealt|handeln, umgehen mit
dig|dug|dug|graben
dream|dreamt/dreamed|dreamt/dreamed|träumen
freeze|froze|frozen|gefrieren
hang|hung|hung|hängen
lay|laid|laid|legen
lead|led|led|führen
lend|lent|lent|verleihen
let|let|let|lassen
lie|lay|lain|liegen
light|lit/lighted|lit/lighted|anzünden
mistake|mistook|mistaken|verwechseln
misunderstand|misunderstood|misunderstood|missverstehen
overcome|overcame|overcome|überwinden
prove|proved|proved/proven|beweisen
rebuild|rebuilt|rebuilt|wieder aufbauen
rewrite|rewrote|rewritten|neu schreiben
set|set|set|setzen, stellen
shake|shook|shaken|schütteln
shine|shone|shone|scheinen
shoot|shot|shot|schießen
smell|smelt/smelled|smelt/smelled|riechen
sow|sowed|sown/sowed|säen
speed|sped/speeded|sped/speeded|rasen
spell|spelt/spelled|spelt/spelled|buchstabieren
spill|spilt/spilled|spilt/spilled|verschütten
spin|spun|spun|drehen, spinnen
spit|spat|spat|spucken
spoil|spoilt/spoiled|spoilt/spoiled|verderben
spring|sprang|sprung|springen
stick|stuck|stuck|kleben
sting|stung|stung|stechen
swear|swore|sworn|schwören, fluchen
sweep|swept|swept|fegen
swing|swung|swung|schwingen
tear|tore|torn|zerreißen
undo|undid|undone|rückgängig machen
wind|wound|wound|wickeln, aufziehen`,
  4: `arise|arose|arisen|entstehen
awake|awoke|awoken|erwachen
bear|bore|borne|ertragen
beat|beat|beaten|schlagen, besiegen
bet|bet|bet|wetten
bind|bound|bound|binden
bleed|bled|bled|bluten
breed|bred|bred|züchten
burst|burst|burst|platzen
cast|cast|cast|werfen, besetzen (Rolle)
cling|clung|clung|sich klammern
creep|crept|crept|kriechen
dwell|dwelt/dwelled|dwelt/dwelled|wohnen, verweilen
flee|fled|fled|fliehen
fling|flung|flung|schleudern
forbid|forbade|forbidden|verbieten
forecast|forecast/forecasted|forecast/forecasted|vorhersagen
foresee|foresaw|foreseen|vorhersehen
forgive|forgave|forgiven|vergeben
grind|ground|ground|mahlen
kneel|knelt/kneeled|knelt/kneeled|knien
lean|leant/leaned|leant/leaned|lehnen
leap|leapt/leaped|leapt/leaped|springen
mow|mowed|mown/mowed|mähen
outgrow|outgrew|outgrown|herauswachsen aus
overtake|overtook|overtaken|überholen
quit|quit|quit|aufhören
rise|rose|risen|aufgehen, steigen
saw|sawed|sawn/sawed|sägen
seek|sought|sought|suchen
sew|sewed|sewn/sewed|nähen
shrink|shrank|shrunk|schrumpfen
sink|sank|sunk|sinken
slide|slid|slid|rutschen
sling|slung|slung|schleudern
split|split|split|teilen, spalten
spread|spread|spread|ausbreiten
stink|stank|stunk|stinken
stride|strode|stridden|schreiten
strike|struck|struck|schlagen, streiken
strive|strove|striven|streben
swell|swelled|swollen/swelled|anschwellen
tread|trod|trodden|treten
undergo|underwent|undergone|durchmachen
undertake|undertook|undertaken|unternehmen
upset|upset|upset|aufregen, verärgern
weave|wove|woven|weben
weep|wept|wept|weinen
withdraw|withdrew|withdrawn|zurückziehen
wring|wrung|wrung|auswringen`,
};

const entries: [string, EnglishIrregular][] = [];
for (const level of [1, 2, 3, 4] as const)
  for (const line of RAW[level].split('\n')) {
    const [word, past, participle, german] = line.trim().split('|') as [string, string, string, string];
    entries.push([word, { past: past.split('/'), participle: participle === '-' ? [] : participle.split('/'), german, level }]);
  }

export const ENGLISH_IRREGULAR: Readonly<Record<string, EnglishIrregular>> = Object.fromEntries(entries);
