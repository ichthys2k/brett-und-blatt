/*
 * Eine Leiste für das ganze Fabrikspiel zu Fuß: Graben, Bauen, Gelände, Gleise, Lager stehen an der Grabstelle und in der Fabrik an
 * derselben Stelle. Wer nicht dort ist, wo ein Knopf wirkt, wird hingebracht.
 */
import type { ReactNode } from 'react';
import { Sticker, type ArtName } from './sticker';

export interface FactoryBarProps {
  /** Wo man steht: an einem Platz der Fabrik, an der Grabstelle oder unterwegs. */
  at: 'factory' | 'dig' | 'away';
  toDig: () => void;
  /** Von unterwegs: hinreisen und den Baumodus, die Gleise bzw. den Weg zum Lager gleich öffnen. */
  toBuild: () => void;
  toRail: () => void;
  toStore: () => void;
  /** „Bauen“ am Platz. */
  build: (() => void) | null;
  /** Vor einem Lager: es öffnen. */
  store: (() => void) | null;
  /** Gibt es in diesem Stand eine Bahn? */
  hasRail: boolean;
  /** „Gelände“: Aufträge zum Abtragen und Aufschütten; `null`: Hier wird nicht geplant. */
  plan: (() => void) | null;
  /** In der Fabrik der eigene Knopf für die Gleise; anderswo bringt „Gleise verlegen“ erst dorthin. */
  rail: ReactNode;
  /** Tastenhinweise hinter „Bauen“ und „Lager“. */
  buildHint: string;
  storeHint: string;
}

export function FactoryBar({ at, toDig, toBuild, toRail, toStore, build, store, plan, hasRail, rail, buildHint, storeHint }: FactoryBarProps) {
  const slot = (art: ArtName, label: string, onPress: (() => void) | null, knopf: string, here = false): ReactNode => (
    <button type="button" className="hfa-werkzeug" data-knopf={knopf} aria-current={here ? 'location' : undefined} disabled={!onPress && !here} onClick={onPress ?? undefined}>
      <Sticker art={art} size={32} />
      {label}
    </button>
  );
  return (
    <nav className="hfa-leiste" aria-label="Fabrikspiel">
      {slot('graben', 'Graben', at === 'dig' ? null : toDig, 'zum-graben', at === 'dig')}
      {slot('bauen', `Bauen${build ? buildHint : ''}`, build ?? toBuild, 'zum-bauen')}
      {plan && slot('ebnen', 'Gelände', plan, 'zum-gelaende')}
      {rail ?? (hasRail && at !== 'factory' && slot('bahn', 'Gleise verlegen', toRail, 'zu-den-gleisen'))}
      {slot('stack-yard', `Lager${store ? storeHint : ''}`, store ?? (at === 'factory' ? null : toStore), 'lager')}
    </nav>
  );
}
