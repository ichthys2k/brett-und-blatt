import { KnsSubTabs } from '@brett-und-blatt/ui';
import { paths } from '../../lib/router';

/** Unterreiter des Lernen-Hubs (#794): Heute ist der Karteikasten (`#/lernen`), die übrigen stehen unter `#/lernstoff/<teil>`. */
export const LEARN_HUB_TABS = [
  { id: 'heute', label: 'Heute', href: paths.learn },
  { id: 'stoffe', label: 'Stoffe', href: paths.learnHub('stoffe') },
  { id: 'bibliothek', label: 'Bibliothek', href: paths.learnHub('bibliothek') },
  { id: 'erstellen', label: 'Erstellen', href: paths.learnHub('erstellen') },
  { id: 'spielen', label: 'Spielen', href: paths.learnHub('spielen') },
  { id: 'rechnen', label: 'Rechnen', href: paths.learnHub('rechnen') },
  { id: 'blaetter', label: 'Blätter', href: paths.learnHub('blaetter') },
  { id: 'klasse', label: 'Klasse', href: paths.learnHub('klasse') },
  { id: 'auswertung', label: 'Auswertung', href: paths.learnHub('auswertung') },
  { id: 'ausgeben', label: 'Ausgeben', href: paths.learnHub('ausgeben') },
] as const;

export function LearnHubTabs({ current }: { current: string }) {
  return <KnsSubTabs tabs={LEARN_HUB_TABS} current={current} label="Lernen" />;
}

