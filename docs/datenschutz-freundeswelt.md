# Datenschutz-Beschreibung „Private Welt mit Freunden“ (#2577)

Stand 30.12.2026. **Freigegeben von Cornelius am 30.12.2026, nicht rechtlich geprüft.** Der Schalter `freundeswelt` ist in Produktion an. Ein geänderter Text braucht ein neues Ja. Plan: `docs/spiele/stadtwelt.md`.

Die Sätze zur Ersatznummer sowie zu Baustellen und Gleisplanung hat Cornelius am 1.1.2027 per Karte freigegeben.

## Text für die Datenschutzseite (wortgleich in `LegalTexts.tsx`)

> **Private Welt mit Freunden.** Baust du mit Freunden in einer privaten Welt (bis zu acht Personen, hinein kommt man nur mit einem Einladungslink), speichert der Spieleserver in der EU euren gemeinsamen Stand: den Namen, den du im Spiel gewählt hast, was gegraben und gebaut ist, was im gemeinsamen Lager liegt und was du im Beutel hast. Damit niemand auf Dauer etwas kaputt machen kann, hält der Server außerdem rund 30 Tage lang fest, wer wann an welcher Stelle etwas verändert hat. Sehen können den Stand und die Namen nur die Personen in der Welt, das Protokoll nur die Person, die sie leitet; der Betreiber könnte beides technisch einsehen. Wer leitet, kann damit Änderungen zurücknehmen, jemanden für eine Zeit vom Bauen ausschließen und Personen herausnehmen. Die Geräte der anderen bekommen zu dem, was du baust und im Beutel hast, nur eine Ersatznummer, die bei jedem Gerät anders ist und nach dem Besuch nicht weiter gilt. In der Mitgliederliste steht neben deinem Namen eine andere Nummer, sodass sich beides nicht über die Nummern verbinden lässt. Seid ihr nur wenige, können die anderen trotzdem erraten, was von dir ist. Setzt ihr eine Baustelle oder plant ihr ein Gleis, speichert der Spieleserver sie, bis gebaut ist oder jemand sie abbricht. Daran steht keine Kennung, und alle in der Welt dürfen sie abbrechen oder bauen. Wer etwas gesetzt, geplant, gebaut oder abgebrochen hat und wann, steht wie alles andere rund 30 Tage im Protokoll. Texte, Bilder oder Sprache werden nicht gespeichert. Verlässt du die Welt oder wirst du herausgenommen, werden dein Name und dein Beutel sofort gelöscht, deine Einträge im Protokoll nach rund 30 Tagen; was du gebaut hast, bleibt stehen. Geht die letzte Person oder kommt 400 Tage niemand, wird die ganze Welt gelöscht. In den technischen Sicherungen des Anbieters Cloudflare bleibt Gelöschtes höchstens 30 weitere Tage.

## Was genau gespeichert wird

| Was | Wer sieht es | Wie lange |
|---|---|---|
| Selbst gewählter Name und Nummer in der Mitgliederliste | alle in der Welt | bis zum Verlassen oder Herausnehmen |
| Prüfwert des persönlichen Schlüssels, nicht der Schlüssel selbst | niemand | wie der Name |
| Wer leitet, Reihenfolge des Beitritts (ohne Zeitpunkt) | alle in der Welt | bis sich etwas ändert |
| Boden, Bauwerke, Lager, ohne Personen | alle in der Welt | bis die Welt endet |
| Beutel und Werkzeug je Person | Person selbst (die Geräte der anderen rechnen ihn mit, zeigen ihn aber nicht) | bis zum Verlassen oder Herausnehmen |
| Protokoll: Kürzel, Uhrzeit, Stelle, Wert davor und danach | Leitung der Welt | rund 30 Tage (gelöscht wird einmal am Tag), auch nach dem Verlassen |
| Bausperre: Kürzel und Ende | Leitung und die Person selbst | bis zum Ende der Sperre |
| Prüfwert des Einladungslinks und Ablauf | der Leitung wird das Ablaufdatum gegeben | 24 Stunden gültig, danach ohne Wirkung, bis ein neuer ihn ersetzt |
| Letzter Besuch in der Welt, höchstens einmal am Tag erneuert, ohne Person | niemand | bis die Welt endet |
| Zähler je IP-Adresse beim Anlegen und bei falschen Einladungen | niemand | höchstens 24 Stunden (bestehende Bremse) |

Der persönliche Schlüssel liegt auf dem Gerät und reist verschlüsselt mit dem Spielerpass (Block `freundeswelten`), damit ein zweites Gerät dieselbe Person ist. „Pass überall löschen“ verlässt alle privaten Welten.

**Ehrlich dazu:** Aus dem Protokoll lässt sich ablesen, wann jemand in den letzten 30 Tagen gebaut hat. Anders als in der Klasse sieht das hier ein anderes Kind, nämlich wer die Welt leitet. Gezeigt wird je Person nur, wie viele Stellen, wann zuletzt und bei welchem Ort.

## Entscheidungen von Cornelius

30.12.2026: Wortlaut freigegeben und Einschalten für alle.

Aus früheren Entscheidungen übernommen (28. und 29.12.2026, damals für die Gruppen): Einladungslink reicht, selbst gewählter Name, höchstens acht Personen, 400 Tage ohne Besuch.
