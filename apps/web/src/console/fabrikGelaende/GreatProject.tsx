/*
 * Großprojekte (#2577, Z5): Schild mit dem, was die Baustelle gerade braucht, und das Fenster zum Beginnen, Beliefern und Abbauen.
 * Gemeinsam für Baumodus und zu Fuß, nur mit `?grossprojekt=1`. Regeln in `projects.ts` und `projectSite.ts`.
 */
import { cityChurchOn } from './cityChurch';
import { WARE, WARES, type WareKey } from '@brett-und-blatt/fabrik';
import type { Hill } from '@brett-und-blatt/fabrik-gelaende/hill';
import { PROJECT_IDS, kindOf, progressOf } from '@brett-und-blatt/fabrik-gelaende/projects';
import { inStock } from '@brett-und-blatt/fabrik-gelaende/projectWork';
import { goodsText } from '@brett-und-blatt/fabrik-gelaende/shared/cost';
import { KnsButton, KnsDialog, askConfirm } from '@brett-und-blatt/ui';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { sound } from '../../lib/sound';
import { num } from '../abbauProbe/measure';
import { Bauplan } from '../grosswerk/Bauplan';
import { START, isFinished, type Build, type Work } from '../grosswerk/plan';
import { planFor } from '../grosswerk/projectWorks';
import { projectsAsked, projectsOn } from './projectSite';
import type { Runner } from './runner';
import { sourceOf } from './Settlement';
import { Sticker, isArt } from './sticker';

const STONE = new Set<number>([WARE.limestone, WARE.ashlar, WARE.gravel]);

/** „Lastenaufzug: Mast · braucht Holz (noch 12)“ */
export function projectLine({ project, site }: Hill): string {
  if (!project) return 'Großprojekt beginnen';
  const { name, sections } = kindOf(project.kind);
  const { section, done, needs, byHand } = progressOf(project, site.delivered);
  if (byHand) return `${name}: ${sections[section]!.name} · alles da, jetzt selbst bauen`;
  if (done) return `${name}: fertig!`;
  return `${name}: ${sections[section]!.name} · braucht ${needs.filter((n) => n.have < n.want).map((n) => `${WARES[n.ware]!.name} (noch ${num(n.want - n.have)})`).join(', ')}`;
}

/** Meldet einen fertigen Abschnitt und wenn die Baustelle ausweicht, während man zusieht. */
export function useProjectNews(hill: Hill | null, tell: (text: string) => void): void {
  const project = projectsOn() ? hill?.project ?? null : null;
  const { section, byHand = false } = project ? progressOf(project, hill!.site.delivered) : { section: 0 };
  const at = project?.place ? `${project.place.x},${project.place.y}` : '';
  const seen = useRef({ project, section, at, byHand });
  const latest = useRef(tell);
  latest.current = tell;
  useEffect(() => {
    const before = seen.current;
    seen.current = { project, section, at, byHand };
    if (!project || before.project !== project) return;
    const { name, sections, perk } = kindOf(project.kind);
    if (section > before.section) {
      sound.play('aufbau-erz');
      latest.current(section === sections.length ? `${name} fertig! ${perk}` : `${sections[section - 1]!.built} Als Nächstes: ${sections[section]!.name}.`);
    } else if (byHand && !before.byHand) {
      latest.current(`${name}: Alles ist da. Jetzt bist du dran: Bau den Abschnitt „${sections[section]!.name}“ selbst, über das Schild der Baustelle.`);
    } else if (at !== before.at) {
      latest.current(at ? `${name}: Die Baustelle macht dir Platz und steht jetzt woanders. Es ging nichts verloren.` : `${name}: Für die Baustelle ist gerade kein Platz. Lass am Hang einen Streifen frei, dann kommt sie wieder.`);
    }
  }, [project, section, at, byHand]);
}

/** Knopf für unterwegs. */
export function ProjectButton({ runner, area, onOpen }: { runner: Runner; area: number; onOpen: () => void }) {
  useSyncExternalStore(runner.subscribe, () => runner.version);
  const hill = runner.works.hills[area] ?? null;
  useProjectNews(hill, () => undefined);
  return hill && projectsOn() && (hill.project || projectsAsked()) ? (
    <button type="button" className="hfa-werkzeug hfa-neu hfa-siedlung" data-knopf="projekt" data-taste="K" onClick={onOpen}>
      <Sticker art="aufzug" size={26} />
      {projectLine(hill)}
    </button>
  ) : null;
}

/** `onShow`: schließt das Fenster und zeigt die Baustelle (nur im Baumodus). */
export function ProjectDialog({ runner, area, onClose, onShow }: { runner: Runner; area: number; onClose: () => void; onShow?: () => void }) {
  useSyncExternalStore(runner.subscribe, () => runner.version);
  const hill = runner.works.hills[area]!;
  const { project, site } = hill;
  // Der Nachbau lebt nur in diesem Fenster; gespeichert wird nichts.
  const [open, setOpen] = useState<Work | null>(null);
  const [build, setBuild] = useState<Build>(START);
  const said = runner.message && <p role="alert"><b>{runner.message.text}</b></p>;
  if (!project) {
    return (
      <KnsDialog title="Großprojekt" size="s" onClose={onClose} data-testid="projekt" actions={<KnsButton onClick={onClose}>Später</KnsButton>}>
        {PROJECT_IDS.map((id, i) => {
          const { name, why, sections } = kindOf(id);
          return (
            <div className="hfa-bedarf" key={id}>
              <p><b>{name}.</b> {why}</p>
              {id === 'church' && cityChurchOn() && <p>Die Kirche entsteht auf dem Kirchberg in der Stadt. Hier lieferst du die Waren an.</p>}
              <ul>
                {sections.map((s) => (
                  <li key={s.name}><span className="hfa-bedarf-text"><span><b>{s.name}</b></span><small>{goodsText((Object.entries(s.needs) as [WareKey, number][]).map(([key, n]) => [WARE[key], n]))}</small></span></li>
                ))}
              </ul>
              <p>Du hast alle Zeit der Welt, und du kannst nebenher weiterbauen.</p>
              {said}
              <KnsButton
                variant="primary" data-knopf="projekt-start" data-bub-autofocus={i === 0 ? '' : undefined} disabled={runner.locked !== null}
                onClick={() => runner.startProject(area, id, () => {
                  sound.play('aufbau-graben');
                  onShow?.();
                })}
              >
                Baustelle eröffnen
              </KnsButton>
            </div>
          );
        })}
      </KnsDialog>
    );
  }
  const { name, sections, perk } = kindOf(project.kind);
  const { section, done, needs, byHand } = progressOf(project, site.delivered);
  const stock = inStock(hill, runner.purse);
  // Wartet der Abschnitt, gilt sein Plan; sonst darf man einen gebauten freiwillig noch einmal setzen.
  const plan = planFor(project.kind, byHand ? section + 1 : section);
  if (open) {
    return (
      <KnsDialog title={open.name} size="l" onClose={() => setOpen(null)} data-testid="projekt-bauplan" actions={<KnsButton variant="primary" onClick={() => setOpen(null)}>Zurück</KnsButton>}>
        <Bauplan
          key={open.id} work={open} build={build}
          onBuild={(next) => {
            setBuild(next);
            if (byHand && isFinished(open, next)) runner.placeProjectSection(area, () => sound.play('aufbau-erz'));
          }}
        />
        {said}
      </KnsDialog>
    );
  }
  const drop = async (): Promise<void> => {
    const ok = await askConfirm({
      title: `${name} abbauen?`, text: 'Die Baustelle verschwindet, und was schon verbaut ist, ist weg. Häuser, Bahnen, Lager und die Siedlung bleiben.', action: 'Abbauen', danger: true,
    });
    if (ok) runner.dropProject(area, onClose);
  };
  return (
    <KnsDialog
      title={name} size="s" onClose={onClose} data-testid="projekt"
      actions={(
        <>
          <KnsButton data-knopf="projekt-weg" disabled={runner.locked !== null} onClick={() => void drop()}>Abbauen</KnsButton>
          {onShow && project.place && <KnsButton onClick={onShow}>Zeig sie mir</KnsButton>}
          <KnsButton variant="primary" data-bub-autofocus="" onClick={onClose}>Verstanden</KnsButton>
        </>
      )}
    >
      <div className="hfa-bedarf">
        {/* Ganz oben, wenn es etwas zu bringen gibt: Am Handy läge der Knopf sonst unter dem Fensterrand. */}
        {!done && !byHand && stock.length > 0 && (
          <KnsButton variant="primary" data-knopf="projekt-bringen" disabled={runner.locked !== null} onClick={() => runner.bringToProject(area, () => sound.play('block-setzen'))}>
            Aus dem Vorrat bringen: {goodsText(stock.map(({ ware, n }) => [ware, n]))}
          </KnsButton>
        )}
        <ol aria-label="Abschnitte">
          {sections.map((s, i) => <li key={s.name} aria-current={i === section ? 'step' : undefined} data-fertig={i < section ? '' : undefined}>{s.name}</li>)}
        </ol>
        {byHand && plan && <p><b>Alles ist da!</b> Jetzt bist du dran: Bau den Abschnitt „{sections[section]!.name}“ selbst, dann steht er hier.</p>}
        {plan && (
          <KnsButton variant={byHand ? 'primary' : undefined} data-knopf="projekt-nachbauen" onClick={() => { setBuild(START); setOpen(plan); }}>
            {byHand ? 'Selbst bauen' : 'Noch einmal bauen'}: {plan.name}
          </KnsButton>
        )}
        {done ? <p><b>Geschafft!</b> {perk}</p> : !byHand && (
          <>
            <p><b>{sections[section]!.name}:</b> Das fehlt noch.</p>
            <ul>
              {needs.map(({ ware, have, want }) => {
                const { key, name: ware_ } = WARES[ware]!;
                const full = have >= want;
                return (
                  <li key={ware} data-fertig={full ? '' : undefined}>
                    {isArt(key) && <Sticker art={key} size={36} />}
                    <span className="hfa-bedarf-text">
                      <span><b>{ware_}</b> {full ? '✓ geschafft' : `${num(have)} von ${num(want)}`}</span>
                      <progress max={want} value={have} aria-label={`${ware_}: ${have} von ${want}`} />
                      {!full && <small>kommt aus: {sourceOf(ware)}</small>}
                    </span>
                  </li>
                );
              })}
            </ul>
            {stock.length === 0 && <KnsButton data-knopf="projekt-bringen" disabled>Im Vorrat liegt gerade nichts davon</KnsButton>}
            {needs.some(({ ware, have, want }) => have < want && STONE.has(ware)) && <p>Wenn deine Kalkgrube leer ist: Tippe auf „Fertig“, geh an eine andere Stelle mit Kalk, wähle „Bauplatz hier anlegen“ und bring die Steine mit einer Linie her.</p>}
            <p>Oder führ eine Bahn ins Haus „Ziel“: Alles, was dort ankommt, zählt von selbst. Bleibt etwas übrig, gilt es für später.</p>
          </>
        )}
        {!project.place && <p>Für die Baustelle ist gerade kein Platz. Lass am Hang einen Streifen frei, dann kommt sie wieder.</p>}
      </div>
    </KnsDialog>
  );
}
