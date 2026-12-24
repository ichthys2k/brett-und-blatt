# Entwurf: Datenschutztext „Mitteilung bei Einladung von Freunden“ (#2383)

Stand 24.12.2026. **Wortlaut von Cornelius am 24.12.2026 freigegeben**, Zustimmung der Eltern ebenfalls entschieden: Einschalten am Gerät reicht, keine Elternfreigabe (rechtlich nicht geprüft). Der Schalter `freunde-mitteilung` ist in Produktion weiter aus; der Text kommt erst in `LegalTexts.tsx`, wenn Cornelius das Einschalten erlaubt.

## Vorschlag für die Datenschutzseite

> **Mitteilung bei Einladungen von Freunden.** Wenn du das an deinem Gerät einschaltest (Standard aus), kann dir dein Gerät auch bei geschlossener App melden: „Jemand aus deinen Freunden lädt dich an einen Tisch ein“. Dafür legt dein Browser ein Push-Abo an (eine Adresse bei seinem Anbieter, z. B. Google, Mozilla, Apple oder Microsoft, und zwei Schlüssel). Der Spieleserver in der EU speichert dieses Abo je Freundschaft unter einer zufällig wirkenden Kennung, die nur dein Gerät und das deines Freundes ableiten können, dazu den Zeitpunkt. Namen, Bild, Tisch oder Spiel speichert er dafür nicht, und die Mitteilung enthält sie nicht. Schaltest du es aus oder entfernst du den Freund, wird das Abo gelöscht; sonst spätestens rund 30 Tage, nachdem du die App zuletzt geöffnet hast. Die Mitteilung läuft über den Push-Dienst deines Browsers, auch außerhalb der EU.

## Was genau gespeichert wird

| Wo | Was | Wie lange |
| --- | --- | --- |
| Server, `FriendBoard`, Schlüssel `klingel:<Kennung>` | bis zu drei Push-Abos (Endpunkt-Adresse, `p256dh`, `auth`), je Abo Zeitpunkt der letzten Meldung; Zeitpunkt der letzten Mitteilung | 30 Tage nach der letzten Meldung des Abos (täglicher Aufräumlauf, also höchstens 31); sofort beim Ausschalten, beim Entfernen des Freundes und wenn der Push-Dienst das Abo als ungültig meldet |
| Server, Bremse (#321) | Zähler je Absender beim Anlegen einer neuen Kennung | wie bei den übrigen Grenzen |
| Gerät, `brett-und-blatt:freunde-mitteilung` | `an` bzw. `abmelden` (Ausschalten noch nicht beim Server angekommen), je Pass | bis zum Ausschalten |
| Push-Dienst des Browsers | verschlüsselte Mitteilung (nur Art und Ziel `#/freunde`) | höchstens 15 Minuten |

## Was der Server trotzdem erkennen kann

- Ein Browser hat nur **eine** Push-Adresse. Liegt sie unter mehreren Kennungen, sieht der Server, dass diese Freundschaften zum selben Gerät gehören (wie viele, nicht mit wem). Nutzt dasselbe Gerät auch Turnier- oder Brett-Hinweise, ist es dieselbe Adresse.
- Beim Einladen ruft das Gerät des Einladenden die Kennung des Freundes auf: Der Server sieht den Zeitpunkt und (flüchtig) die IP-Adresse. Er antwortet immer gleich, ob dort ein Abo liegt oder nicht.

## Offene Fragen an Cornelius

1. ~~Rechtsgrundlage und Eltern~~ Entschieden am 24.12.2026: Einwilligung durch Einschalten am Gerät, keine Elternfreigabe. Rechtlich nicht geprüft.
2. Ist der Satz zu Push-Diensten außerhalb der EU so ausreichend, oder soll er auf den bestehenden Abschnitt zu Hinweisen aufs Gerät verweisen?
3. Passen 30 Tage, oder kürzer (z. B. 14)?
