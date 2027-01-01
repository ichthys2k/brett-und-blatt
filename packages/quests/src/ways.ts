// Kurze Lösungswege zu den Quest-Aufgaben, Schlüssel ist der Aufgabentext.
// Sie erscheinen nach drei Fehlversuchen über „Lösung zeigen“.
export const TASK_WAYS: Readonly<Record<string, string>> = {
  "Aus wie vielen Rechtecken besteht das Netz eines Quaders?":
    "Unten, oben, vorne, hinten, links und rechts. Das sind 6 Rechtecke.",
  "Aus wie vielen Quadraten besteht das Netz eines Würfels?":
    "Ein Würfel hat unten, oben, vorne, hinten, links und rechts eine Fläche. Das sind 6 Quadrate.",
  "Ich klebe an jede Kante des Würfels ein Band. Wie viele Kanten hat er?":
    "Unten sind 4 Kanten, oben 4 und dazwischen 4. Zusammen sind das 12 Kanten.",
  "Jede Kante ist 5 cm lang. Wie viele Zentimeter Band brauche ich für alle Kanten?":
    "Der Würfel hat 12 Kanten zu je 5 cm. 12 · 5 = 60. Du brauchst 60 cm Band.",
  "Im Schrägbild zeichnet man Kanten nach hinten schräg und nur halb so lang. Wie viele Zentimeter zeichne ich für die Tiefe von 4 cm?":
    "Halb so lang heißt 4 : 2 = 2. Du zeichnest 2 cm.",
  "Wie zeichne ich eine Kante, die man nicht sieht?":
    "Verdeckte Kanten zeichnet man gestrichelt. So sieht man, dass sie hinten liegen.",
  "Wie viele Flächen hat ein Dreiecksprisma?":
    "Ein Dreieck vorne, eines hinten und 3 Rechtecke. Das sind 5 Flächen.",
  "Für jede Kante brauche ich eine Stange. Wie viele Stangen sind das?":
    "3 Kanten vorne, 3 hinten und 3 dazwischen. 3 · 3 = 9 Stangen.",
  "Wie viele Dreiecke hat der Mantel dieser Sechseckspyramide?":
    "Das Sechseck hat 6 Seiten. Auf jeder steht ein Dreieck, also sind es 6.",
  "Für jede Kante brauche ich einen Balken. Wie viele Balken sind das?":
    "6 Kanten rund um den Boden und 6 zur Spitze. 6 + 6 = 12 Balken.",
  "Aus welchen Teilen besteht das Netz eines Zylinders?":
    "Boden und Deckel sind Kreise. Die runde Wand wird flach zu einem Rechteck.",
  "Die Dose steht auf dem Tisch. Welche Form siehst du genau von oben?":
    "Von oben siehst du den Deckel. Er ist ein Kreis.",
  "Wie viele Würfel passen in die ganze Kiste?":
    "Eine Schicht hat 3 · 4 = 12 Würfel. Zwei Schichten sind 24.",
  "Bisher liegen 17 Würfel darin. Wie viele fehlen noch?":
    "24 minus 17 ist 7. Es fehlen 7 Würfel.",
  "Ein Quader ist auch ein Prisma. Wie viele Ecken hat er?":
    "Das Rechteck unten hat 4 Ecken, das oben auch. Das sind 8 Ecken.",
  "Der Strahl zeigt Viertelmeter: 4 Stücke sind 1 m. Wo liegt \\(\\frac{3}{4}\\) m? Setze den Marker dorthin.":
    "Ein Meter hat hier 4 gleiche Stücke. Die 3 unten am Bruch ist oben: Du nimmst 3 Stücke von 4. Der Marker gehört auf den 3. Strich nach der 0, also auf \\(\\frac{3}{4}\\) m.",
  "\\(\\frac{1}{2}\\) m sind 2 Viertel. Das Rad braucht 3 Viertel. Wie viele Meter fehlen? Antworte als Bruch.":
    "Du hast 2 Viertel und brauchst 3 Viertel. Es fehlt 3 minus 2, also 1 Viertel. Das sind \\(\\frac{1}{4}\\) m.",
  "Stell dir das Brett in 8 gleiche Stücke geteilt vor. Eine Schaufel braucht 3 Stücke. Wie viele ganze Schaufeln passen auf ein Brett?":
    "Eine Schaufel braucht 3 Stücke, zwei brauchen 6 Stücke. Für eine dritte bräuchtest du 9, das Brett hat nur 8. Es passen 2 ganze Schaufeln.",
  "Zwei Schaufeln brauchen 6 von 8 Stücken. Wie viel vom Brett bleibt übrig? Antworte als Bruch eines Meters.":
    "Das Brett hat 8 Stücke, davon sind 6 verbraucht. 8 minus 6 sind 2 Achtel. \\(\\frac{2}{8}\\) m ist dasselbe wie \\(\\frac{1}{4}\\) m.",
  "Aus einem Brett werden 2 Schaufeln. Wie viele Bretter brauchst du für alle 4 Schaufeln?":
    "Ein Brett gibt 2 Schaufeln. Du brauchst 4 Schaufeln, und 4 : 2 = 2. Du brauchst 2 Bretter.",
  "Der Strich am kleinen Rad kommt nach 6, 12, 18 … Zähnen wieder vorbei, der am großen nach 8, 16 … Zähnen. Nach wie vielen Zähnen treffen sie sich zum ersten Mal wieder?":
    "Kleines Rad: 6, 12, 18, 24. Großes Rad: 8, 16, 24. Die erste Zahl in beiden Reihen ist 24.",
  "Die Striche treffen sich nach 24 Zähnen wieder. Wie oft hat sich das kleine Rad mit 6 Zähnen dann gedreht?":
    "Bei jeder Drehung laufen 6 Zähne vorbei. 24 : 6 = 4. Das kleine Rad hat sich 4-mal gedreht.",
  "Es fehlt \\(\\frac{1}{4}\\) m, das sind 2 Achtel. Jeder Schieber bringt 1 Achtel. Wie viele Schieber musst du öffnen?":
    "Ein Schieber bringt 1 Achtel. Für 2 Achtel brauchst du 2 : 1 = 2. Du öffnest 2 Schieber.",
  "Der Strahl zeigt Achtelmeter: 8 Stücke sind 1 m. 4 Stücke Wasser stehen schon im Kanal, jeder der beiden Schieber legt 1 Stück dazu. Wo steht das Wasser dann?":
    "Es stehen schon 4 Stücke im Kanal. Jeder der 2 Schieber legt 1 Stück dazu: 4 + 1 + 1 = 6. Der Marker gehört auf den 6. Strich.",
  "Wie viele Liter Milch sind die Hälfte von \\(\\frac{1}{2}\\) l?":
    "\\(\\frac{1}{2}\\) l sind 2 Viertelliter. Die Hälfte davon ist 1 Viertelliter, also \\(\\frac{1}{4}\\) l.",
  "Der Strahl zeigt Zentimeter: 100 cm sind 1 m. Wo liegt \\(\\frac{3}{4}\\) m? Setze den Marker dorthin.":
    "Ein Viertel von 100 cm sind 25 cm. Drei Viertel sind 3 · 25 = 75 cm. Der Marker gehört auf 75.",
  "Jetzt stehen \\(\\frac{1}{2}\\) m im Kanal. Wie viele Meter fehlen bis \\(\\frac{3}{4}\\) m? Antworte als Bruch.":
    "\\(\\frac{1}{2}\\) ist dasselbe wie \\(\\frac{2}{4}\\). Von \\(\\frac{2}{4}\\) bis \\(\\frac{3}{4}\\) fehlt \\(\\frac{1}{4}\\) m.",
  "Wie viele ganze Schaufeln zu \\(\\frac{3}{8}\\) m kannst du aus einem Brett von 1 m sägen?":
    "Ein Brett hat \\(\\frac{8}{8}\\) m. Zwei Schaufeln brauchen \\(\\frac{6}{8}\\) m, drei bräuchten \\(\\frac{9}{8}\\) m. Das sind zu viel, also passen 2 Schaufeln.",
  "Wie viel bleibt dann von einem Brett übrig? Antworte als Bruch eines Meters.":
    "Zwei Schaufeln brauchen \\(\\frac{3}{8}\\) + \\(\\frac{3}{8}\\) = \\(\\frac{6}{8}\\) m. \\(\\frac{8}{8}\\) minus \\(\\frac{6}{8}\\) sind \\(\\frac{2}{8}\\), also \\(\\frac{1}{4}\\) m.",
  "Wie viele Bretter brauchst du für alle 8 Schaufeln?":
    "Aus einem Brett werden 2 Schaufeln. Für 8 Schaufeln rechnest du 8 : 2 = 4. Du brauchst 4 Bretter.",
  "Nach wie vielen Zähnen treffen sich die beiden Striche zum ersten Mal wieder?":
    "Vielfache von 12: 12, 24, 36. Vielfache von 18: 18, 36. Die erste gemeinsame Zahl ist 36.",
  "Die Striche treffen sich nach 36 Zähnen wieder. Wie oft hat sich das kleine Rad mit 12 Zähnen dann gedreht?":
    "Bei jeder Drehung laufen 12 Zähne vorbei. 36 : 12 = 3. Das kleine Rad hat sich 3-mal gedreht.",
  "Es fehlt \\(\\frac{1}{4}\\) m. Wie viele Schieber musst du öffnen?":
    "\\(\\frac{1}{4}\\) m ist dasselbe wie \\(\\frac{2}{8}\\) m. Jeder Schieber bringt \\(\\frac{1}{8}\\) m. Du öffnest also 2 Schieber.",
  "Beide Schieber sind offen. Rechne \\(\\frac{1}{2}\\) + \\(\\frac{1}{8}\\) + \\(\\frac{1}{8}\\). Wie hoch steht das Wasser in Metern?":
    "\\(\\frac{1}{2}\\) sind \\(\\frac{4}{8}\\). Dann rechnest du \\(\\frac{4}{8}\\) + \\(\\frac{1}{8}\\) + \\(\\frac{1}{8}\\) = \\(\\frac{6}{8}\\). Das sind \\(\\frac{3}{4}\\) m.",
  "Wie viele Liter Milch sind die Hälfte von \\(\\frac{3}{4}\\) l?":
    "\\(\\frac{3}{4}\\) l sind \\(\\frac{6}{8}\\) l. Die Hälfte von 6 Achteln sind 3 Achtel, also \\(\\frac{3}{8}\\) l.",
  "Damit nichts überläuft, ist der Kanal \\(1\\frac{1}{4}\\) m tief. Der Strahl zeigt Zentimeter: 100 cm sind 1 m. Setze den Marker an den Kanalrand.":
    "\\(1\\frac{1}{4}\\) m ist 1 m und noch \\(\\frac{1}{4}\\) m. Das sind 100 cm + 25 cm = 125 cm. Setze den Marker auf 125.",
  "Wie viele ganze Schaufeln zu \\(\\frac{3}{8}\\) m kannst du aus einem Brett von \\(1\\frac{3}{4}\\) m sägen?":
    "\\(1\\frac{3}{4}\\) m sind \\(\\frac{14}{8}\\) m. Eine Schaufel braucht 3 Achtel. 3 passt 4-mal in 14, es bleibt ein Rest. Also 4 Schaufeln.",
  "Wie viel bleibt von einem solchen Brett übrig? Antworte als Bruch eines Meters.":
    "Das Brett hat \\(\\frac{14}{8}\\) m. 4 Schaufeln brauchen 4 · \\(\\frac{3}{8}\\) = \\(\\frac{12}{8}\\) m. Es bleiben \\(\\frac{2}{8}\\), also \\(\\frac{1}{4}\\) m.",
  "Du nimmst so wenige Bretter wie möglich für alle 10 Schaufeln. Wie viele Meter Holz bleiben dann insgesamt übrig?":
    "Ein Brett gibt 4 Schaufeln, also brauchst du 3 Bretter. Das sind \\(\\frac{42}{8}\\) m, alle Schaufeln brauchen \\(\\frac{30}{8}\\) m. Rest: \\(\\frac{12}{8}\\) = \\(\\frac{3}{2}\\) m.",
  "Die Striche treffen sich nach 72 Zähnen wieder. Wie viele Umdrehungen haben beide Räder bis dahin zusammen gemacht?":
    "Das kleinere Rad dreht sich 72 : 18 = 4-mal, das größere 72 : 24 = 3-mal. Zusammen sind das 4 + 3 = 7 Umdrehungen.",
  "Dem Rad fehlt \\(\\frac{1}{4}\\) m. Reicht es genau, wenn beide Schieber offen sind? Tippe auf die richtige Begründung.":
    "\\(\\frac{1}{6}\\) sind \\(\\frac{2}{12}\\). Richtig ist: Ja, denn \\(\\frac{2}{12}\\) + \\(\\frac{1}{12}\\) = \\(\\frac{3}{12}\\), und das ist \\(\\frac{1}{4}\\).",
  "Beide Schieber sind offen. Rechne \\(\\frac{1}{2}\\) + \\(\\frac{1}{6}\\) + \\(\\frac{1}{12}\\). Wie hoch steht das Wasser in Metern?":
    "In Zwölfteln: \\(\\frac{1}{2}\\) = \\(\\frac{6}{12}\\) und \\(\\frac{1}{6}\\) = \\(\\frac{2}{12}\\). Dann \\(\\frac{6}{12}\\) + \\(\\frac{2}{12}\\) + \\(\\frac{1}{12}\\) = \\(\\frac{9}{12}\\). Das sind \\(\\frac{3}{4}\\) m.",
  "Wie viele Liter Milch sind die Hälfte von \\(2\\frac{1}{4}\\) l? Antworte als gemischte Zahl oder als Bruch.":
    "Die Hälfte von 2 l ist 1 l, also \\(\\frac{8}{8}\\) l. Die Hälfte von \\(\\frac{1}{4}\\) l ist \\(\\frac{1}{8}\\) l. Zusammen sind das \\(\\frac{9}{8}\\) l.",
  "Welcher Teig ist am schwersten? Gib sein Gewicht in Kilogramm an.":
    "Schreib 0,50 kg, 0,45 kg und 0,30 kg. 50 Hundertstel sind am meisten. Der schwerste Teig wiegt 0,5 kg.",
  "Die Mandelmutschel kostet 2,30 €. Der Strahl zeigt Cent von 200 bis 300. Setze den Marker auf den Preis.":
    "2 € sind 200 Cent, dazu 30 Cent sind 230 Cent. Geh von 200 drei Zehnerschritte weiter. Der Marker gehört auf 230.",
  "Wie viel kosten die 2 kleinen Mutscheln zu je 1,20 €? Antworte in Euro.":
    "Zweimal 1 € sind 2 €, zweimal 20 Cent sind 40 Cent. Zusammen sind das 2,40 €.",
  "Schreib den Bon: Rechne 2,40 € + 2,30 € + 0,90 €.":
    "Erst 2,40 € + 2,30 € = 4,70 €. Dann 4,70 € + 0,90 € = 5,60 €.",
  "Emmi bezahlt 5,60 € mit ihrem 10-€-Schein. Lege das Wechselgeld hin.":
    "Von 5,60 € bis 6 € sind es 40 Cent. Von 6 € bis 10 € sind es 4 €. Du gibst 4,40 € zurück.",
  "Vom Wechselgeld 4,40 € kauft Emmi noch Saft zu 0,90 €. Wie viele ganze Flaschen bekommt sie?":
    "4 Flaschen kosten 4 · 0,90 € = 3,60 €. 5 Flaschen wären 4,50 €, das ist mehr als 4,40 €. Sie bekommt 4 Flaschen.",
  "Wie viel kostet ein Korb mit 6 kleinen Mutscheln zu je 1,20 €?":
    "1,20 € sind 120 Cent. 120 · 6 = 720 Cent. Der Korb kostet 7,20 €.",
  "Für 6 Mutscheln hat Bäckerin Gans 1,8 kg Teig. Wie viel Kilogramm bekommt jede?":
    "1,8 kg sind 18 Zehntelkilogramm. 18 : 6 = 3 Zehntel. Jede Mutschel bekommt 0,3 kg.",
  "Die Klasse bestellt 3 Körbe zu je 7,20 €. Wie viel kosten sie zusammen?":
    "3 · 7 € = 21 € und 3 · 20 Cent = 60 Cent. Zusammen kosten die Körbe 21,60 €.",
  "In den Korb kommt auch Honig. 3 Gläser kosten zusammen 6,60 €. Was kostet ein Glas?":
    "6,60 € sind 660 Cent. 660 : 3 = 220 Cent. Ein Glas kostet 2,20 €.",
  "Überschlage zuerst: Runde jeden Preis auf ganze Euro und zähle die gerundeten Zahlen zusammen. Wie viele Euro sind das ungefähr?":
    "3,90 € sind rund 4 €, 2,80 € rund 3 € und 1,10 € rund 1 €. 4 + 3 + 1 = 8, also ungefähr 8 €.",
  "Der Bon mit 11,80 € kann nicht stimmen. Rechne genau: 3,90 € + 2,80 € + 1,10 €.":
    "Erst 3,90 € + 2,80 € = 6,70 €. Dann 6,70 € + 1,10 € = 7,80 €.",
  "Der Kunde gibt den 10-€-Schein und muss 7,80 € bezahlen. Lege das Wechselgeld hin.":
    "Von 7,80 € bis 8 € sind es 20 Cent. Von 8 € bis 10 € sind es 2 €. Das Wechselgeld ist 2,20 €.",
  "Wie viel Euro sind 10 % von 2,00 €?":
    "10 % sind ein Zehntel. 2,00 € sind 200 Cent, und 200 : 10 = 20 Cent. Das sind 0,20 €.",
  "Wie viel Euro sind 25 % von 2,00 €?":
    "25 % sind ein Viertel. 200 Cent : 4 = 50 Cent. Das sind 0,50 €.",
  "Die große Mutschel kostet 2,00 €. Heute gibt es sie 25 % günstiger. Was kostet sie jetzt?":
    "25 % von 2,00 € sind ein Viertel, also 0,50 €. 2,00 € minus 0,50 € sind 1,50 €.",
  "Die kleinen Mutscheln gibt es zum halben Preis, also 50 % günstiger. Was kostet eine statt 1,20 €?":
    "50 % sind die Hälfte. Die Hälfte von 120 Cent sind 60 Cent, also 0,60 €.",
  "Die Dreiertüte kostet 3,00 €, eine Mutschel einzeln 1,20 €. Wie viel Euro spart man mit der Tüte gegenüber 3 einzelnen?":
    "3 einzelne Mutscheln kosten 3 · 1,20 € = 3,60 €. Die Tüte kostet 3,00 €. Du sparst 3,60 € minus 3,00 € = 0,60 €.",
  "Die Mandelmutschel kostet 2,45 €. Der Strahl zeigt Cent von 200 bis 300. Setze den Marker auf den Preis.":
    "2,45 € sind 245 Cent. Das liegt genau in der Mitte zwischen 240 und 250. Setze den Marker auf 245.",
  "Wie viel kosten die 2 kleinen Mutscheln zu je 1,80 €? Antworte in Euro.":
    "Zweimal 1 € sind 2 €, zweimal 80 Cent sind 1,60 €. Zusammen sind das 3,60 €.",
  "Schreib den Bon: Rechne 3,60 € + 2,45 € + 0,85 €.":
    "Erst 3,60 € + 2,45 € = 6,05 €. Dann 6,05 € + 0,85 € = 6,90 €.",
  "Emmi bezahlt 6,90 € mit ihrem 10-€-Schein. Lege das Wechselgeld hin.":
    "Von 6,90 € bis 7 € sind es 10 Cent. Von 7 € bis 10 € sind es 3 €. Du gibst 3,10 € zurück.",
  "Vom Wechselgeld 3,10 € kauft Emmi noch Saft zu 0,85 €. Wie viele ganze Flaschen bekommt sie?":
    "3 Flaschen kosten 3 · 0,85 € = 2,55 €. 4 Flaschen wären 3,40 €, das ist mehr als 3,10 €. Sie bekommt 3 Flaschen.",
  "Wie viel kostet ein Korb mit 6 kleinen Mutscheln zu je 1,80 €?":
    "1,80 € sind 180 Cent. 180 · 6 = 1080 Cent. Der Korb kostet 10,80 €.",
  "Für 6 Mutscheln hat Bäckerin Gans 2,4 kg Teig. Wie viel Kilogramm bekommt jede?":
    "2,4 kg sind 24 Zehntelkilogramm. 24 : 6 = 4 Zehntel. Jede Mutschel bekommt 0,4 kg.",
  "Die Klasse bestellt 3 Körbe zu je 10,80 €. Wie viel kosten sie zusammen?":
    "3 · 10 € = 30 € und 3 · 80 Cent = 2,40 €. Zusammen kosten die Körbe 32,40 €.",
  "In den Korb kommt auch Honig. 3 Gläser kosten zusammen 7,50 €. Was kostet ein Glas?":
    "7,50 € sind 750 Cent. 750 : 3 = 250 Cent. Ein Glas kostet 2,50 €.",
  "Der Bon mit 12,90 € kann nicht stimmen. Rechne genau: 4,90 € + 2,95 € + 1,05 €.":
    "Erst 4,90 € + 2,95 € = 7,85 €. Dann 7,85 € + 1,05 € = 8,90 €.",
  "Der Kunde gibt den 10-€-Schein und muss 8,90 € bezahlen. Lege das Wechselgeld hin.":
    "Von 8,90 € bis 9 € sind es 10 Cent. Von 9 € bis 10 € ist es 1 €. Das Wechselgeld ist 1,10 €.",
  "Wie viel Euro sind 10 % von 2,40 €?":
    "10 % sind ein Zehntel. 240 Cent : 10 = 24 Cent. Das sind 0,24 €.",
  "Wie viel Euro sind 25 % von 2,40 €?":
    "25 % sind ein Viertel. 240 Cent : 4 = 60 Cent. Das sind 0,60 €.",
  "Die große Mutschel kostet 2,40 €. Heute gibt es sie 25 % günstiger. Was kostet sie jetzt?":
    "25 % von 2,40 € sind ein Viertel, also 0,60 €. 2,40 € minus 0,60 € sind 1,80 €.",
  "Die kleinen Mutscheln gibt es zum halben Preis, also 50 % günstiger. Was kostet eine statt 1,80 €?":
    "50 % sind die Hälfte. Die Hälfte von 180 Cent sind 90 Cent, also 0,90 €.",
  "Wie viel Euro spart man mit der Dreiertüte gegenüber 3 einzelnen Mutscheln?":
    "3 einzelne Mutscheln kosten 3 · 1,80 € = 5,40 €. Die Tüte kostet 4,50 €. Du sparst 5,40 € minus 4,50 € = 0,90 €.",
  "Wie viel Kilogramm ist der schwerste Klumpen schwerer als der leichteste? Die drei wiegen 0,705 kg, 0,75 kg und 0,57 kg.":
    "Schreib 0,705 kg, 0,750 kg und 0,570 kg. Am schwersten ist 0,750, am leichtesten 0,570. 0,750 minus 0,570 sind 0,18 kg.",
  "Welcher Preis liegt genau in der Mitte zwischen 1,85 € und 2,75 €? Der Strahl zeigt Cent von 100 bis 300. Setze den Marker dorthin.":
    "Von 185 bis 275 Cent sind es 90 Cent. Die Hälfte ist 45 Cent. 185 + 45 = 230, dort gehört der Marker hin.",
  "Wie viel kosten die 3 kleinen Mutscheln zu je 1,85 €? Antworte in Euro.":
    "1,85 € sind 185 Cent. 185 · 3 = 555 Cent. Die 3 Mutscheln kosten 5,55 €.",
  "Schreib den Bon: Rechne 5,55 € + 2,75 € + 0,95 €.":
    "Erst 5,55 € + 2,75 € = 8,30 €. Dann 8,30 € + 0,95 € = 9,25 €.",
  "Emmi bezahlt 9,25 € mit ihrem 10-€-Schein. Lege das Wechselgeld hin.":
    "Von 9,25 € bis 10 € fehlen 75 Cent. Du gibst 0,75 € zurück.",
  "Emmi hat noch 0,75 € und möchte 2 weitere Flaschen Saft zu je 0,95 €. Wie viel Euro fehlen ihr?":
    "2 Flaschen kosten 2 · 0,95 € = 1,90 €. Emmi hat 0,75 €. 1,90 € minus 0,75 € = 1,15 € fehlen ihr.",
  "Wie viel kostet ein Korb mit 6 kleinen Mutscheln zu je 1,85 €?":
    "1,85 € sind 185 Cent. 185 · 6 = 1110 Cent. Der Korb kostet 11,10 €.",
  "Für 6 Mutscheln hat Bäckerin Gans 2,25 kg Teig. Wie viel Kilogramm bekommt jede?":
    "2,25 kg sind 2250 g. 2250 : 6 = 375 g. Jede Mutschel bekommt 0,375 kg.",
  "Die Klasse bestellt 3 Körbe zu je 11,10 € und bezahlt mit 40 €. Wie viel Euro bekommt sie zurück?":
    "3 Körbe kosten 3 · 11,10 € = 33,30 €. 40 € minus 33,30 € sind 6,70 €. So viel bekommt die Klasse zurück.",
  "In den Korb kommt auch Honig. 3 Gläser kosten zusammen 8,25 €. Was kosten 5 Gläser?":
    "Ein Glas kostet 8,25 € : 3 = 2,75 €. 5 Gläser kosten 5 · 2,75 € = 13,75 €.",
  "Überschlage zuerst: Runde jeden Preis auf ganze Euro (2 Käse zu je 4,95 €, Brot 2,85 €, Honig 1,35 €) und zähle zusammen. Wie viele Euro sind das ungefähr?":
    "4,95 € sind rund 5 €, 2,85 € rund 3 € und 1,35 € rund 1 €. 5 + 5 + 3 + 1 = 14, also ungefähr 14 €.",
  "Der Bon mit 18,10 € kann nicht stimmen. Rechne genau: 4,95 € + 4,95 € + 2,85 € + 1,35 €.":
    "4,95 € + 4,95 € = 9,90 €. Dazu 2,85 € sind 12,75 €, dazu 1,35 € sind 14,10 €.",
  "Der Kunde gibt den 20-€-Schein und muss 14,10 € bezahlen. Lege das Wechselgeld hin.":
    "Von 14,10 € bis 15 € sind es 90 Cent. Von 15 € bis 20 € sind es 5 €. Das Wechselgeld ist 5,90 €.",
  "Wie viel Euro sind 20 % von 3,60 €?":
    "10 % von 3,60 € sind 0,36 €. 20 % sind doppelt so viel, also 0,72 €.",
  "Wie viel Euro sind 75 % von 3,60 €?":
    "25 % sind ein Viertel: 3,60 € : 4 = 0,90 €. 75 % sind drei Viertel: 3 · 0,90 € = 2,70 €.",
  "Die große Mutschel kostet 3,60 €. Heute gibt es sie 15 % günstiger. Was kostet sie jetzt?":
    "10 % sind 0,36 €, 5 % sind 0,18 €, zusammen 0,54 €. 3,60 € minus 0,54 € sind 3,06 €.",
  "Die kleinen Mutscheln zu je 1,85 € gibt es heute 50 % günstiger. Emmi nimmt 4 Stück. Was bezahlt sie?":
    "4 Mutscheln kosten 4 · 1,85 € = 7,40 €. 50 % günstiger heißt die Hälfte: 7,40 € : 2 = 3,70 €.",
  "Eine Dreiertüte kostet 4,95 €, eine Mutschel einzeln 1,85 €. Wie viel Euro spart man, wenn man 9 Mutscheln in Tüten statt einzeln kauft?":
    "9 Mutscheln sind 3 Tüten: 3 · 4,95 € = 14,85 €. Einzeln kosten sie 9 · 1,85 € = 16,65 €. Du sparst 1,80 €.",
  "Wann ist die Glocke verschwunden?":
    "Um sechs Uhr abends war die Glocke noch da, um sieben Uhr früh war sie weg. Richtig ist: zwischen gestern sechs Uhr abends und heute sieben Uhr früh.",
  "Welcher Satz sagt nur, was man an der Tür wirklich sehen kann?":
    "Sehen kann man nur die Spuren. Ein Dieb oder der Bach sind vermutet. Richtig ist: Vom Turm führen zwei Radspuren weg.",
  "Welcher Satz von Gans ist nur eine Vermutung?":
    "Die Uhrzeiten hat Gans selbst erlebt. Den Dieb hat sie nicht gesehen, das Wort „bestimmt“ verrät es. Richtig ist: Den hat bestimmt jemand gestohlen.",
  "„Mein Handkarren stand gestern um neun Uhr abends noch vor der Backstube.“ Welcher Teil ist die Zeitangabe (Frage: Wann?)?":
    "Frag: Wann stand der Karren da? Die Antwort ist: gestern um neun Uhr abends.",
  "„Gegen zehn Uhr abends rumpelte ein Karren auf dem Kirchweg an mir vorbei.“ Welcher Teil ist die Ortsangabe (Frage: Wo?)?":
    "Frag: Wo rumpelte der Karren? Die Antwort ist: auf dem Kirchweg.",
  "Was weiß Herr Igel nicht?":
    "Herr Igel sagt, er konnte im Dunkeln nicht erkennen, wer gezogen hat. Er weiß also nicht: wer den Karren gezogen hat.",
  "Was hat Emmi um acht Uhr wirklich gesehen?":
    "Emmi hat nur geschaut und Dunkelheit bemerkt. Dass die Glocke weg war, hat sie sich gedacht. Gesehen hat sie, dass es hinter der Turmluke dunkel war.",
  "Welcher Satz von Mimi zeigt, dass Emmi sich irrt?":
    "Emmi sagt, um acht war die Glocke weg. Mimi sah sie aber noch später. Richtig ist: Um neun Uhr abends hing die Glocke noch.",
  "„Ich hatte mich gerade an sie gekuschelt, als das Sägen anfing.“ Was geschah zuerst?":
    "„Hatte mich gekuschelt“ ist die Vorvergangenheit, das passierte also früher als das Sägen. Zuerst: Mimi kuschelte sich an die Glocke.",
  "Welche Beobachtung passt zu dem, was Herr Igel gesehen hat?":
    "Herr Igel sah auf dem Karren etwas Großes unter einem blauen Tuch. Dazu passt: Drinnen liegt etwas Großes unter einem blauen Tuch.",
  "Was weißt du noch nicht sicher?":
    "Den Karren und die Radspuren hast du gesehen. Unter das Tuch hast du noch nicht geschaut. Unsicher ist also: Unter dem Tuch liegt die Glocke.",
  "Warum wurde die Glocke abgehängt?":
    "Im Zettel steht: „Damit sie beim Fest nicht herunterfällt, nehme ich sie heute Nacht mit.“ Richtig ist: damit sie beim Fest nicht herunterfällt.",
  "Frau Eule will es allen erzählen. In welchem Satz stehen die Kommas richtig?":
    "„Die wir alle gern hören“ ist ein Relativsatz und bekommt davor und danach ein Komma. Richtig ist: Die Glocke, die wir alle gern hören, hängt bald wieder im Turm.",
  "Welche Reihenfolge stimmt?":
    "Um neun hing die Glocke noch, dann wurde gesägt. Um zehn rollte der Karren, um sieben war es leer. Also: Sägen im Turm, dann Karren auf dem Kirchweg, dann leerer Turm am Morgen.",
  "Wer hat die Glocke aus dem Turm geholt?":
    "Mimi sah im Turm einen braunen Rücken und einen breiten, flachen Schwanz. So sieht ein Biber aus. Es war Baumeister Biber.",
  "Welcher Satz ist dafür der beste Beleg?":
    "Nur ein Merkmal zeigt auf genau eine Person: der Biberschwanz. Der beste Beleg ist: Mimi sah im Turm einen breiten, flachen Schwanz.",
  "Was steht noch nicht fest?":
    "Biber sagt „vielleicht“. Das Streichen ist also noch offen. Richtig ist: ob Biber den Balken im Frühling streicht.",
  "Um wie viele Laichballen ist die Zahl im Wiesentümpel von 2024 bis 2026 gesunken?":
    "Im Wiesentümpel waren es 2024 12 Ballen und 2026 nur 4. 12 minus 4 sind 8.",
  "Welcher Satz passt zur Tabelle?":
    "Im Tümpel sinken die Zahlen: 12, 9, 4. In der Bucht bleiben sie ähnlich: 7, 8, 7. Richtig ist: Im Wiesentümpel werden es weniger, in der Schilfbucht bleibt es ungefähr gleich.",
  "Wie viele Weibchen haben 2026 ungefähr im Wiesentümpel abgelaicht?":
    "2026 lagen im Wiesentümpel 4 Ballen. Jedes Weibchen legt einen Ballen im Jahr. Also waren es ungefähr 4 Weibchen.",
  "Welcher Satz ist eine Beobachtung, also etwas, das du wirklich siehst?":
    "Den Schatten kannst du selbst sehen, das andere ist vermutet. Richtig ist: Mittags liegt das Wasser im Schatten.",
  "Was weißt du nach dem Zählen und Umsehen noch nicht?":
    "Die Ballen sind gezählt und die Weiden hast du gesehen. Die Ursache kennst du noch nicht: warum es weniger Laichballen sind.",
  "Wie heißt die Verwandlung von der Kaulquappe zum Frosch?":
    "Aus der Kaulquappe mit Kiemen wird ein Frosch mit Beinen und Lungen. Diese Verwandlung heißt Metamorphose.",
  "Angenommen, der Tümpel trocknet im Mai aus. Wen trifft das am härtesten?":
    "Im Mai sind die Tiere noch Kaulquappen. Sie atmen mit Kiemen und brauchen Wasser. Am härtesten trifft es: die Kaulquappen.",
  "Im Juni kommen die Jungfrösche an Land. Die Wiese ist kurz gemäht. Was fehlt ihnen vor allem?":
    "Jungfrösche brauchen feuchtes, hohes Gras. Ist es kurz, fehlen ihnen: feuchte Verstecke vor Sonne und Feinden.",
  "Gras → ? → Grasfrosch → Graureiher. Was gehört an die Stelle des Fragezeichens?":
    "Gesucht ist ein Tier, das Gras frisst und vom Grasfrosch gefressen wird. Das ist die Heuschrecke.",
  "Was ist wahrscheinlich, wenn es hier viel weniger Frösche gibt?":
    "Reiher und Ringelnatter fressen Frösche. Gibt es weniger Frösche, gilt: Reiher und Ringelnatter finden hier weniger Futter.",
  "Was darf bei den beiden Wannen verschieden sein, damit der Vergleich fair ist?":
    "Bei einem fairen Vergleich ist nur eine Sache verschieden. Richtig ist: nur ob sie in der Sonne oder im Schatten stehen.",
  "Um wie viel Grad ist das Wasser um 14 Uhr in der Sonne wärmer als im Schatten?":
    "Um 14 Uhr hat das Wasser in der Sonne 19 °C und im Schatten 12 °C. 19 minus 12 sind 7 Grad.",
  "Was darf bei den beiden Streifen verschieden sein, damit der Vergleich fair ist?":
    "Du willst nur wissen, ob die Grashöhe etwas ausmacht. Alles andere bleibt gleich. Verschieden sein darf: nur die Höhe des Grases.",
  "Wie viele Jungfrösche wurden an allen drei Abenden zusammen im hohen Gras gesehen?":
    "Nimm die Spalte „hohes Gras“: 6, 5 und 7. 6 + 5 + 7 = 18 Jungfrösche.",
  "Welcher Plan hilft den Fröschen und lässt Platz für die anderen?":
    "Sonne wärmt das Wasser und hohes Gras versteckt die Frösche. Heu und Vögel bleiben. Also: Einen Teil der Weiden auf der Sonnenseite stutzen und am Tümpel einen Streifen Gras länger stehen lassen.",
  "Wann sollte Biber die Weiden stutzen?":
    "In den Weiden brüten Vögel von Frühling bis Sommer. Mai und Juni gehen also nicht. Richtig ist: im Winter, wenn dort keine Vögel brüten.",
  "Wann kann Herr Igel an den Laichballen sehen, ob mehr Jungfrösche groß geworden sind?":
    "Ein Grasfrosch laicht erst mit zwei bis drei Jahren. Die kleinen Frösche müssen erst so alt werden. Richtig ist: erst in zwei bis drei Jahren.",
  "Für die Girlande brauche ich 1 m Seil. Ich habe \\(\\frac{5}{8}\\) m. Wie viele Meter fehlen? Antworte als Bruch.":
    "1 m sind \\(\\frac{8}{8}\\) m. Du hast \\(\\frac{5}{8}\\) m. \\(\\frac{8}{8}\\) minus \\(\\frac{5}{8}\\) = \\(\\frac{3}{8}\\) m fehlen.",
  "Zwei Lampen an der Bühne blinken: die rote alle 4 Sekunden, die blaue alle 10 Sekunden. Gerade blinken beide. Nach wie vielen Sekunden blinken sie wieder zusammen?":
    "Vielfache von 4: 4, 8, 12, 16, 20. Vielfache von 10: 10, 20. Nach 20 Sekunden blinken beide wieder zusammen.",
  "Drei Krüge Saft: 0,65 l, 0,7 l und 0,605 l. Wie viele Liter sind im vollsten Krug?":
    "Schreib 0,650 l, 0,700 l und 0,605 l. 700 ist am größten. Im vollsten Krug sind 0,7 l.",
  "Die Festmutschel kostet 3,20 €. Heute gibt es sie 25 % günstiger. Was kostet sie jetzt in Euro?":
    "25 % sind ein Viertel: 3,20 € : 4 = 0,80 €. 3,20 € minus 0,80 € sind 2,40 €.",
  "Am Morgen liegt Konfetti auf den Stufen. Welcher Satz sagt nur, was man sehen kann?":
    "Sehen kann man nur die Schnipsel, nicht wer sie verstreut hat. Richtig ist: Auf den Stufen liegen bunte Papierschnipsel.",
  "In welchem Satz stehen die Kommas richtig?":
    "„Die über dem Brunnen hängt“ ist ein Relativsatz und bekommt davor und danach ein Komma. Richtig ist: Die Laterne, die über dem Brunnen hängt, leuchtet gelb.",
  "Löwenzahn → Schnecke → Grasfrosch → Ringelnatter. Der Pfeil heißt „wird gefressen von“. Wen frisst der Grasfrosch hier?":
    "Der Pfeil heißt „wird gefressen von“. Die Schnecke wird also vom Grasfrosch gefressen. Er frisst: die Schnecke.",
  "Du willst herausfinden, ob Kresse auf nasser Watte besser keimt als auf trockener. Was darf bei den beiden Schalen verschieden sein?":
    "Bei einem fairen Versuch ist nur eine Sache verschieden, nämlich die, die du prüfst. Richtig ist: nur, ob die Watte nass oder trocken ist.",
  "Zum Fest kommen 8 Gäste an unseren Tisch. Jeder bekommt \\(\\frac{3}{4}\\) einer Mutschel. Wie viele Mutscheln brauche ich?":
    "8 · 3 Viertel sind 24 Viertel. 4 Viertel sind eine Mutschel, und 24 : 4 = 6. Du brauchst 6 Mutscheln.",
  "Die Musik spielt 3 Lieder zu je 5 Minuten, danach wird 30 Minuten getanzt. Wie viele Minuten sind das zusammen?":
    "3 Lieder zu 5 Minuten sind 15 Minuten. Dazu 30 Minuten Tanz: 15 + 30 = 45 Minuten.",
  "Das Pferd legt die Ohren flach nach hinten an. Was sagt es damit?":
    "Angelegte Ohren sind eine Warnung. Das Pferd sagt: Mir passt etwas nicht, halte Abstand.",
  "Von wo gehst du auf ein Pferd zu?":
    "Ein Pferd sieht nicht, was direkt hinter ihm ist, und erschrickt leicht. Richtig ist: Schräg von vorn, so dass es mich sieht.",
  "Im Schritt setzt jeder Huf einzeln auf. Wie viele Schläge hörst du, bis alle vier dran waren?":
    "Jeder der 4 Hufe setzt allein auf. Darum hörst du 4 Schläge.",
  "Im Trab setzen immer zwei Hufe gleichzeitig auf, über Kreuz. Wie viele Schläge hörst du, bis alle vier dran waren?":
    "Immer 2 Hufe setzen zusammen auf. 4 : 2 = 2. Du hörst 2 Schläge.",
  "Im Galopp kommt erst ein Huf, dann zwei gleichzeitig, dann der letzte. Wie viele Schläge sind das?":
    "Erst ein Huf, das ist 1 Schlag. Dann zwei zusammen, das ist der 2. Schlag. Dann der letzte Huf: Zusammen sind es 3.",
  "Was macht ein Pferd und dich mit der Zeit zu Gefährten?":
    "Freundschaft wächst, wenn ihr viel Schönes zusammen erlebt und du dich kümmerst. Richtig ist: Gemeinsam reiten, es putzen und füttern.",
  "Ein Sack wiegt 25 kg. Wie viele solche Säcke wiegen zusammen 0,2 t?":
    "1 t sind 1000 kg, also sind 0,2 t gleich 200 kg. 200 : 25 = 8 Säcke.",
  "Auf dem Karren liegen ein Sack mit 45 kg und ein Sack mit 30 000 g. Wie viele Kilogramm fehlen bis 0,1 t?":
    "30 000 g sind 30 kg. Zusammen liegen 45 + 30 = 75 kg auf dem Karren. 0,1 t sind 100 kg, und 100 minus 75 sind 25 kg.",
  "„Die Katze schleicht leise durch den Garten.“ Welches Wort ist das Verb?":
    "Frag: Was tut die Katze? Sie schleicht. Das Verb ist: schleicht.",
  "„Emmi hat großen Mut.“ Welche Wortart ist „Mut“?":
    "Man kann „der Mut“ sagen, und das Wort ist großgeschrieben. „Mut“ ist ein Nomen.",
  "Wer legt seinen Laich in langen Schnüren ab?":
    "Grasfrösche legen Ballen, Molche kleben einzelne Eier an Pflanzen. Lange Schnüre legt die Erdkröte.",
  "Was schlüpft aus den Eiern?":
    "Aus Froscheiern und Kröteneiern schlüpfen erst Tiere mit Schwanz, die im Wasser leben: Kaulquappen.",
  "Frau Ente rechnet mit ungefähr 2000 Eiern je Ballen. Wie viele Eier sind das bei 5 Ballen ungefähr?":
    "Ein Ballen hat ungefähr 2000 Eier. 5 · 2000 = 10000 Eier.",
  "Welche Richtung liegt dem Nordosten genau gegenüber?":
    "Gegenüber von Nord liegt Süd, gegenüber von Ost liegt West. Gegenüber von Nordosten liegt also: Südwesten.",
  "Du schaust nach Norden. Welche Richtung liegt rechts von dir?":
    "Auf der Karte ist Norden oben und Osten rechts. Schaust du nach Norden, liegt rechts: Osten.",
  "Wie viele Viertelmeter sind zusammen 1 1/2 m?":
    "1 m sind 4 Viertelmeter, \\(\\frac{1}{2}\\) m sind 2 Viertelmeter. 4 + 2 = 6.",
  "Ein Stamm ist 1/2 m lang, ein zweiter 1/4 m. Wie lang sind beide zusammen? (in Metern, als Bruch)":
    "\\(\\frac{1}{2}\\) m sind \\(\\frac{2}{4}\\) m. \\(\\frac{2}{4}\\) + \\(\\frac{1}{4}\\) = \\(\\frac{3}{4}\\) m.",
  "Wie lang sind ein Stamm mit 3/4 m und einer mit 3/8 m zusammen?":
    "\\(\\frac{3}{4}\\) m sind \\(\\frac{6}{8}\\) m. \\(\\frac{6}{8}\\) + \\(\\frac{3}{8}\\) = \\(\\frac{9}{8}\\). Richtig ist: 9/8 m.",
  "Die Stücke waren 60 m, 40 m und 90 m lang. Wie viele Meter sind das zusammen?":
    "Rechne die drei Strecken zusammen: 60 + 40 = 100 und 100 + 90 = 190 Meter.",
  "Für 60 m brauchte das Boot 30 Sekunden. Wie viele Meter schafft es in einer Sekunde?":
    "60 Meter in 30 Sekunden: 60 : 30 = 2. Das Boot schafft 2 Meter in einer Sekunde.",
  "Die drei Stücke dauerten 30, 20 und 45 Sekunden. Wie lange ist das zusammen?":
    "30 + 20 + 45 = 95 Sekunden. 60 Sekunden sind 1 Minute, es bleiben 35 Sekunden. Richtig ist: 1 min 35 s.",
  "Du zählst 30 Schritte zu je 50 cm. Wie viele Meter sind das?":
    "50 cm sind ein halber Meter, also sind 2 Schritte 1 m. 30 : 2 = 15 Meter.",
  "Auf dem Plan ist eine Hecke 4,5 cm lang. Maßstab 1:200. Wie viele Meter ist sie in Wirklichkeit?":
    "Bei 1:200 ist 1 cm auf dem Plan 200 cm, also 2 m. 4,5 · 2 = 9 Meter.",
  "Ein Zaun ist 24 m lang. Wie viele Zentimeter lang zeichnest du ihn bei 1:200?":
    "Bei 1:200 werden 2 m zu 1 cm. 24 : 2 = 12. Du zeichnest 12 cm.",
  "Was heißt „bell“?":
    "„Bell“ ist das englische Wort für Glocke. Richtig ist: Glocke.",
  "Was heißt „bridge“?":
    "„Bridge“ klingt ähnlich wie Brücke und heißt auch so. Richtig ist: Brücke.",
  "Wie heißt „Turm“ auf Englisch? Schreib das Wort.":
    "Turm heißt auf Englisch „tower“. Du schreibst es so: t, o, w, e, r.",
  "In welchen Fluss mündet die Echaz?":
    "Die Echaz fließt bei Kirchentellinsfurt in einen größeren Fluss. Das ist der Neckar.",
  "Welcher Ort kommt flussabwärts direkt nach Reutlingen?":
    "Die Echaz fließt von Lichtenstein über Pfullingen nach Reutlingen. Direkt danach kommt Wannweil.",
  "Der Neckar fließt in Mannheim in einen noch größeren Fluss. In welchen?":
    "Der Neckar endet in Mannheim. Dort fließt er in den Rhein.",
  "Wie viele Zehen sieht man im Abdruck einer Fuchspfote?":
    "Der Fuchs hat an jeder Pfote vorn im Abdruck 2 Zehen in der Mitte und 2 außen. Man sieht also 4 Zehen.",
  "Welches Tier läuft auf Hufen, die in zwei Spitzen geteilt sind?":
    "Fuchs und Dachs haben Pfoten mit Zehen. Zweigeteilte Hufe hat das Reh.",
  "Beim Hoppeln setzt der Feldhase die Hinterpfoten …":
    "Beim Hoppeln schwingt der Hase die großen Hinterpfoten an den Vorderpfoten vorbei. Er setzt sie vor den Vorderpfoten auf.",
  "Wie heißt ein Winkel mit 90°?":
    "Ein Winkel mit genau 90° heißt rechter Winkel. Du findest ihn an jeder Ecke deines Heftes.",
  "Ein Winkel mit 135° ist …":
    "135° ist mehr als 90° und weniger als 180°. So ein Winkel ist stumpf.",
  "Wie viel Grad hat ein gestreckter Winkel, bei dem beide Schenkel eine gerade Linie bilden?":
    "Ein gestreckter Winkel ist so groß wie zwei rechte Winkel. 90 + 90 = 180 Grad.",
  "Möhren wiegen 1,25 kg, Zwiebeln 1,75 kg. Wie viele Kilogramm sind das zusammen?":
    "1,25 kg + 1,75 kg: Die Hundertstel ergeben 100, also 1 kg. Dazu 1 kg und 1 kg. Zusammen sind es 3 kg.",
  "Für das große Fest braucht Bärbel 7,5 kg. Du hast 6,2 kg geerntet. Wie viele Kilogramm fehlen?":
    "Zieh die Ernte vom Bedarf ab: 7,5 minus 6,2 = 1,3. Es fehlen 1,3 kg.",
  "1 kg Gemüse ist 2 € wert. Wie viele Euro sind 6,2 kg wert?":
    "Jedes Kilogramm ist 2 € wert. 6,2 · 2 = 12,4. Das Gemüse ist 12,4 € wert.",
  "2 + 3 · 4 = ?":
    "Punkt vor Strich: Erst 3 · 4 = 12. Dann 2 + 12 = 14.",
  "(10 − 4) : 2 = ?":
    "Zuerst die Klammer: 10 − 4 = 6. Dann 6 : 2 = 3.",
  "Welches ist die kleinste Primzahl?":
    "Eine Primzahl hat genau zwei Teiler. Die 1 hat nur einen. Die 2 hat die Teiler 1 und 2, sie ist die kleinste Primzahl.",
  "Welche Zahl ist eine Primzahl?":
    "39 ist 3 · 13 und 49 ist 7 · 7. Nur 41 hat keine anderen Teiler als 1 und sich selbst. Richtig ist: 41.",
  "3 · x = 24. Wie groß ist x?":
    "Drei x sind zusammen 24. Also ist ein x gleich 24 : 3 = 8.",
  "x + 150 = 400. Wie groß ist x?":
    "Zieh auf beiden Seiten 150 ab. Dann ist x = 400 − 150 = 250.",
  "2 · x + 5 = 17. Wie groß ist x?":
    "Zieh zuerst 5 ab: 2 · x = 12. Teile dann durch 2: x = 6.",
  "Welche Zahl ist größer?":
    "0,4 ist dasselbe wie 0,40. 40 Hundertstel sind mehr als 35 Hundertstel. Größer ist 0,4.",
  "Schreib 3/4 als Kommazahl.":
    "\\(\\frac{1}{4}\\) ist 0,25. \\(\\frac{3}{4}\\) sind dreimal so viel: 3 · 0,25 = 0,75.",
  "Welche Zahl liegt zwischen 0,5 und 0,6?":
    "Gesucht ist eine Zahl zwischen 0,50 und 0,60. 0,45 ist zu klein und 0,65 zu groß. Richtig ist: 0,55.",
  "Wie läuft das Licht von der Lampe zum ersten Spiegel?":
    "Licht macht keine Kurven, solange nichts im Weg ist. Von der Lampe zum Spiegel läuft es geradeaus.",
  "An jedem Spiegel biegt der Strahl ab. Um wie viel Grad?":
    "Von Osten nach Norden oder Süden ist es eine Vierteldrehung. Eine Vierteldrehung sind 90 Grad.",
  "Ein Strahl trifft mit 30° zum Lot auf einen Spiegel. Unter welchem Winkel zum Lot wird er zurückgeworfen? (in Grad)":
    "Einfallswinkel und Ausfallswinkel sind gleich groß. Der Strahl kommt mit 30°, also geht er auch mit 30° zurück.",
  "Ist 111 durch 3 teilbar?":
    "Rechne die Quersumme: 1 + 1 + 1 = 3. 3 ist durch 3 teilbar, also auch 111. Richtig ist: ja.",
  "Welche Zahl ist durch 5 teilbar?":
    "Durch 5 teilbar ist eine Zahl, wenn sie auf 0 oder 5 endet. Nur 520 endet so. Richtig ist: 520.",
  "Eine Zahl ist durch 2 und durch 5 teilbar. Welche Ziffer steht am Ende?":
    "Durch 2 teilbar heißt: Die letzte Ziffer ist gerade. Durch 5 heißt: Sie ist 0 oder 5. Beides passt nur bei 0.",
  "Welches Gas braucht eine Pflanze für die Fotosynthese?":
    "Für die Fotosynthese nimmt die Pflanze ein Gas aus der Luft auf, das wir ausatmen: Kohlenstoffdioxid.",
  "Womit nimmt eine Pflanze Wasser und Mineralstoffe auf?":
    "Die Wurzeln stecken in der Erde und saugen Wasser mit Mineralstoffen auf. Richtig ist: mit den Wurzeln.",
  "Was passiert mit einem Keimling, der im Dunkeln steht?":
    "Ohne Licht streckt sich der Keimling, um Licht zu suchen, und wird nicht grün. Richtig ist: Er wird lang, dünn und blass.",
  "Was steht im Aussagesatz an zweiter Stelle?":
    "Im Aussagesatz steht vorne ein Satzglied und gleich danach das Verb. An zweiter Stelle steht: das gebeugte Verb.",
  "Wie heißt die Probe, bei der man Wörter umstellt, um Satzglieder zu finden?":
    "Du stellst die Wörter um und schaust, was zusammenbleibt. Das heißt Umstellprobe.",
  "Welcher Satz ist eine Frage, auf die man mit Ja oder Nein antwortet?":
    "Bei einer Ja-Nein-Frage steht das Verb ganz vorn. Richtig ist: Läutet die Glocke heute?",
  "What does „go straight on“ mean?":
    "„Go“ heißt geh und „straight on“ heißt geradeaus. Richtig ist: Geh geradeaus.",
  "Wie heißt „links“ auf Englisch?":
    "„Links“ heißt auf Englisch „left“. Das Gegenteil ist „right“, also rechts.",
  "You look north and turn right. Which way do you look now?":
    "Du schaust nach Norden. Rechts davon liegt Osten. Auf Englisch heißt das: east.",
  "Nach Süden werden die Zahlen größer. Du stehst in B2 und gehst zwei Felder nach Süden. Wo bist du?":
    "Süden liegt auf der Karte unten, also wird die Zahl größer. 2 + 2 = 4, der Buchstabe bleibt. Du bist auf B4.",
  "Welche Richtung liegt zwischen Norden und Osten?":
    "Zwischen Norden und Osten liegt die Richtung mit beiden Namen: Nordosten.",
  "In welcher Himmelsrichtung geht die Sonne auf?":
    "Die Sonne geht morgens immer ungefähr dort auf, wo auf der Karte rechts ist: im Osten.",
  "Welchen Stoff hat der Magnet herausgeholt?":
    "Ein Magnet zieht Eisen an, Salz und Sand nicht. Er hat das Eisen herausgeholt.",
  "Warum läuft das Salz mit durch den Filter?":
    "Das Salz hat sich in winzige Teilchen aufgelöst, die durch den Filter passen. Richtig ist: Es ist im Wasser gelöst.",
  "Wie bekommst du das Salz aus dem Salzwasser zurück?":
    "Beim Erhitzen verdunstet das Wasser, das Salz bleibt liegen. Richtig ist: durch Eindampfen.",
  "Which time is „quarter past two“?":
    "„Quarter past“ heißt Viertel nach. Viertel nach zwei ist 2:15.",
  "Which time is „half past ten“?":
    "„Half past“ heißt eine halbe Stunde nach. Eine halbe Stunde nach zehn ist 10:30.",
  "Which time is „quarter to six“?":
    "„Quarter to“ heißt Viertel vor. Eine Viertelstunde vor sechs ist 5:45.",
  "Die Talstation liegt 10 m über dem Marktbrunnen, die Passhöhe 130 m. Wie viele Meter Höhenunterschied sind das?":
    "Zieh die kleinere Höhe von der größeren ab: 130 − 10 = 120 Meter.",
  "Ein Weg hat 12 % Steigung: Auf 100 m waagrecht geht es 12 m hinauf. Wie viele Meter hinauf sind es auf 500 m?":
    "500 m sind 5 mal 100 m. Auf jeden Abschnitt geht es 12 m hinauf. 5 · 12 = 60 Meter.",
  "Welcher Weg ist am steilsten?":
    "Auf 100 m geht es bei den Wegen 10 m, 10 m und 15 m hinauf. Am steilsten ist: 15 m hinauf auf 100 m.",
  "Du schaust nach Süden. Welche Richtung liegt rechts von dir?":
    "Schaust du nach Süden, ist alles umgedreht zur Karte: Osten ist links. Rechts von dir liegt Westen.",
  "In welcher Himmelsrichtung steht die Sonne bei uns mittags?":
    "Die Sonne geht im Osten auf und im Westen unter. Mittags steht sie dazwischen: im Süden.",
  "Welche Richtung liegt zwischen Süden und Westen?":
    "Zwischen Süden und Westen liegt die Richtung mit beiden Namen: Südwesten.",
  "Auf 500 m sind es 20 °C. Je 1000 m höher sind es 6 Grad weniger. Wie warm ist es auf 4000 m?":
    "Von 500 m bis 4000 m sind es 3500 m. Das macht 3,5 · 6 = 21 Grad weniger. 20 − 21 = −1. Richtig ist: −1 °C.",
  "Je 1000 m höher sind es 6 Grad weniger. Um wie viele Grad ist es auf 2500 m kälter als auf 500 m?":
    "Von 500 m bis 2500 m sind es 2000 m, also zweimal 1000 m. 2 · 6 = 12 Grad kälter.",
  "Warum nimmst du auch im Sommer eine Jacke mit auf den Berg?":
    "Je höher du kommst, desto kälter wird die Luft. Richtig ist: Weil es oben meist kälter ist als im Tal.",
  "Welche Reihenfolge stimmt, von unten nach oben?":
    "Unten wachsen große Bäume, darüber niedrige Sträucher, dann Wiesen und oben Schnee. Richtig ist: Wald, Krummholz, Wiesen, Schnee.",
  "Was macht das Murmeltier im Winter?":
    "Im Winter findet das Murmeltier kaum Futter. Es schläft in seinem Bau und zehrt von seinem Fett: Es hält Winterschlaf.",
  "Warum ist das Alpenschneehuhn im Winter fast weiß?":
    "Weiß auf weißem Schnee fällt kaum auf, so ist das Huhn vor Feinden geschützt. Richtig ist: Damit man es im Schnee schlecht sieht.",
  "Was war in der Jurazeit dort, wo heute die Schwäbische Alb ist?":
    "Ammoniten und Seelilien lebten im Wasser. Wo heute die Alb ist, war damals ein Meer.",
  "Welche Jura-Schicht liegt ganz unten, ist also die älteste?":
    "Die unterste Schicht ist zuerst entstanden. Ganz unten liegt der dunkle Jura: der Schwarze Jura.",
  "Warum gibt es in der Alb so viele Höhlen?":
    "Die Alb besteht aus Kalk. Regenwasser dringt ein und höhlt ihn über sehr lange Zeit aus. Richtig ist: Wasser löst den Kalk langsam auf.",
  "You wear gloves on your …":
    "„Gloves“ sind Handschuhe, und die trägst du an den Händen. Richtig ist: hands.",
  "What are „hiking boots“?":
    "„Hiking“ heißt wandern und „boots“ sind Stiefel oder feste Schuhe. Richtig ist: Wanderschuhe.",
  "It is cold on the summit. What do you need?":
    "„Cold“ heißt kalt, also brauchst du etwas Warmes. Richtig ist: a warm jacket.",
};
