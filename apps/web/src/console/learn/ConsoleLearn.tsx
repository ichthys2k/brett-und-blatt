import { KnsBanner, KnsEmpty, KnsGrid, KnsLinkRow, KnsPage, KnsSection, KnsTile } from '@brett-und-blatt/ui';
import { OWN } from '../../lib/collectionSource';
import { paths } from '../../lib/router';
import { dueTotal, useLearnHome, type DueCounts } from '../../lib/useLearnHome';
import { ConsoleFrame } from '../ConsoleFrame';
import { ClassTasksOverview } from './ClassTasksOverview';
import { LearnHubTabs } from './LearnHubTabs';
import { consoleArt } from '../consoleArt';

const dueText = (counts: DueCounts | null) => (counts ? `neu ${counts.new} · lernen ${counts.learning} · fällig ${counts.review}` : '…');

/**
 * Lernen in der Konsole (#649, U12a), Muster „Bibliothek“: oben „Heute fällig“ als Hauptaktion (die Quelle mit den
 * meisten Karten), darunter die Lernquellen als Kacheln mit Abzeichen „n heute“; dazu „Meine Pakete“ und „Notizen
 * bearbeiten“. Daten aus `lib/useLearnHome.ts`.
 */
export function ConsoleLearn() {
  const { own, ownDue, packs } = useLearnHome();
  const sources = [
    { id: OWN, title: 'Meine Notizen', art: consoleArt('lernen-notizen', '📝'), cards: own.cards.length, counts: ownDue?.counts ?? null, streak: ownDue?.streak ?? 0 },
    ...(packs ?? []).map((p) => ({ id: p.id, title: p.name, art: consoleArt('lernen-paket', '📦'), cards: p.cards, counts: p.due as DueCounts | null, streak: 0 })),
  ];
  const best = sources.filter((s) => s.counts && dueTotal(s.counts) > 0).sort((a, b) => dueTotal(b.counts!) - dueTotal(a.counts!))[0];
  return (
    <ConsoleFrame tab="learn">
      <KnsPage title="Lernen" subtitle="Karteikasten mit Wiederholung nach FSRS.">
        <LearnHubTabs current="heute" />
        <ClassTasksOverview />
        {best ? (
          <a className="kns-action kns-action-primary kns-learn-due" href={paths.learning(best.id)} data-kns-autofocus="">
            <span className="kns-action-label">▶ Heute fällig: {dueTotal(best.counts!)} Karten</span>
            <span className="kns-action-sub">
              {best.art} {best.title} · {dueText(best.counts)}
            </span>
          </a>
        ) : (
          packs !== null && <KnsBanner title="🎉 Für heute ist alles geschafft.">Neue Karten kommen nach dem Plan; du kannst trotzdem eine Auswahl üben.</KnsBanner>
        )}
        <KnsSection title="Lernquellen" hint="Der Lernstand bleibt auf deinem Gerät und geht über den Pass auf deine anderen Geräte.">
          <KnsGrid label="Lernquellen">
            {sources.map((s) => (
              <li key={s.id}>
                <KnsTile
                  href={paths.learning(s.id)}
                  art={s.art}
                  title={s.title}
                  meta={`${s.cards} ${s.cards === 1 ? 'Karte' : 'Karten'}${s.streak > 0 ? ` · 🔥 ${s.streak}` : ''}`}
                  badge={s.counts ? `${dueTotal(s.counts)} heute` : undefined}
                  aria-label={`${s.title}: ${s.cards} Karten, ${s.counts ? `${dueTotal(s.counts)} heute` : 'lädt'}`}
                />
              </li>
            ))}
          </KnsGrid>
          {packs?.length === 0 && <KnsEmpty icon="📦" title="Noch kein Anki-Paket importiert." text="Unter „Meine Pakete“ kannst du .apkg-Dateien einlesen." />}
        </KnsSection>
        <KnsSection>
          <KnsLinkRow label="🧩 Lernmodule" hint="Einzelne Übungen, auch als Lernweg in deiner Reihenfolge." href={paths.modules} />
          <KnsLinkRow label="📐 Faltwerkstatt" hint="Netze falten, Schrägbild zeichnen, Würfelgebäude von drei Seiten." href={paths.faltwerkstatt} />
          <KnsLinkRow label="📦 Meine Pakete" hint="Anki-Pakete einlesen, eigene Paare anlegen, teilen." href={paths.library} />
          <KnsLinkRow label="✏️ Notizen und Notiztypen bearbeiten" href={paths.collection(OWN)} />
        </KnsSection>
      </KnsPage>
    </ConsoleFrame>
  );
}
