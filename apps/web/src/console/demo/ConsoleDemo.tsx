import { KnsActionRow, KnsInfoRow, KnsLinkRow, KnsPage, KnsSection } from '@brett-und-blatt/ui';
import { useState } from 'react';
import { paths } from '../../lib/router';
import { ConsoleFrame } from '../ConsoleFrame';

/*
 * Demo der 3D-Welt-Funktionen (Wunsch Cornelius, 17.12.2026): eine Seite mit einem Link je Funktion und einer
 * Kurzanleitung, was man dort tut. Erreichbar über `#/demo`, in keinem Menü verlinkt; Werkzeugtext für die Abnahme
 * (wie `#/bausteine`), daher nicht in i18n.ts. Die Schalter `?tiere=1` und `?tag=1` stehen in den Links, „Schalter
 * setzen“ legt sie zusätzlich dauerhaft im Gerät ab (`brett-und-blatt:tiere`, `brett-und-blatt:tag`).
 */

const KLOETZ = `${paths.world('kloetzchenland')}?tiere=1&tag=1`;

function setSwitches(on: boolean): void {
  try {
    for (const key of ['brett-und-blatt:tiere', 'brett-und-blatt:tag']) {
      if (on) localStorage.setItem(key, '1');
      else localStorage.removeItem(key);
    }
  } catch {
    /* Speicher gesperrt: die Links tragen die Schalter ohnehin selbst. */
  }
}

export function ConsoleDemo() {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem('brett-und-blatt:tiere') === '1' && localStorage.getItem('brett-und-blatt:tag') === '1';
    } catch {
      return false;
    }
  });
  return (
    <ConsoleFrame tab={null}>
      <KnsPage title="Demo: 3D-Welt" subtitle="Alle neuen Funktionen zum Ausprobieren, am besten am Handy">
        <KnsSection title="Zuerst" hint="Die Links schalten Tiere und Tageszeit selbst ein. Mit dem Knopf bleiben sie auch ohne ?tiere=1&tag=1 an.">
          <KnsActionRow
            label="Tiere und Tageszeit"
            hint={on ? 'Dauerhaft an in diesem Gerät.' : 'Aus, außer ein Link schaltet sie ein.'}
            action={on ? 'Ausschalten' : 'Einschalten'}
            onAction={() => {
              setSwitches(!on);
              setOn(!on);
            }}
          />
        </KnsSection>

        <KnsSection title="Klötzchenland (allein)" hint="Hier steckt das meiste. Ein Tag dauert 6 Minuten und folgt der Uhr des Geräts, es kann also gerade Nacht sein.">
          <KnsLinkRow label="Dorf, Tiere und Tageszeit" hint="Häuser, Wege, Laternen, Wegweiser, Brunnen und Marktstand rund um den Dorfplatz. Tiere laufen in der Nähe. Oben links steht Morgen, Tag, Abend oder Nacht." href={KLOETZ} />
          <KnsLinkRow label="Dorftische" hint="Zu einem der drei Tische am Tischweg (Tic-Tac-Toe, Vier in einer Reihe, Mühle) laufen, dann erscheint unten die Frage, ob du dort spielen willst." href={KLOETZ} />
          <KnsLinkRow label="Maus fangen (Desktop)" hint="Nur mit Maus: oben der Knopf „Maus fangen“. Blick mit der Maus, links abbauen, rechts setzen, Esc gibt sie frei. Am Handy gibt es den Knopf nicht." href={KLOETZ} />
        </KnsSection>

        <KnsSection title="Mit anderen (zwei Geräte oder Tabs)" hint="Emotes, Begegnungen und die gemeinsame Tageszeit brauchen einen Tisch. Bots gibt es hier nicht: ein zweites Gerät oder ein zweiter Tab genügt.">
          <KnsLinkRow label="Tisch eröffnen" hint="In der Welt oben „Online-Tisch“ antippen, am zweiten Gerät in derselben Welt „Beitreten“ und den Code eingeben." href={KLOETZ} />
          <KnsLinkRow label="Emotes" hint="Am Tisch oben rechts „Emotes“: Winken, Jubeln, Danke, Hilfe, Los bauen. Die andere Figur spielt die Bewegung mit." href={KLOETZ} />
          <KnsLinkRow label="Tageszeit am Tisch" hint="Beide Geräte sehen dieselbe Tageszeit (folgt der Tischleitung)." href={KLOETZ} />
          <KnsLinkRow label="Begegnungen: Abklatschen, Verbeugen" hint="Reaktionsmenü, Gegenüber wählen, Abklatschen oder Verbeugen. Die andere Person bekommt eine Anfrage mit Ja und Nein; nur bei Zustimmung spielen beide die Bewegung." href={KLOETZ} />
        </KnsSection>

        <KnsSection title="Spielfigur" hint="Reaktionsrad und Tänze liegen im Pass.">
          <KnsLinkRow label="Reaktionsrad" hint="Im Pass die Spielfigur öffnen, dann „Reaktionsrad“: acht Plätze antippen, die Figur spielt die Reaktion. „Plätze belegen“ ändert die Belegung." href={paths.pass} />
          <KnsLinkRow label="Tänze im Takt" hint="Erst Musik starten (Seite „Ton“), dann im Reaktionsrad „Tanzen“ wählen: die Figur tanzt im Tempo des laufenden Stücks." href={paths.sound} />
          <KnsLinkRow label="Alle Bewegungen" hint="Prüfstand der Spielfiguren mit jeder Bewegung des Katalogs, auch Abklatschen und Verbeugen." href={paths.figures} />
        </KnsSection>

        <KnsSection title="Weitere Welten">
          <KnsLinkRow label="Sammelfieber" hint="Drei Minuten Mutscheln sammeln auf drei Inseln, miteinander oder in zwei Teams. Allein sammeln Bots mit." href={paths.world('sammelfieber')} />
          <KnsLinkRow label="Mutschelland 3D" hint="Die Insel wächst mit dem Stadtrecht aus dem 2D-Mutschelland: im eigenen Dorf ist nur ein mittiges Quadrat bebaubar, an Tischen die ganze Insel." href={paths.world('brezelbach-3d')} />
          <KnsLinkRow label="Quest-Buch: Zur Welt" hint="Offene Quests mit einem Welt-Ziel haben „Zur Welt ›“ und springen direkt in die passende Welt." href={paths.quests} />
        </KnsSection>

        <KnsSection title="Hinweise">
          <KnsInfoRow label="Stand" value="Entwurfsstand: Fehler bitte als Issue melden." />
        </KnsSection>
      </KnsPage>
    </ConsoleFrame>
  );
}
