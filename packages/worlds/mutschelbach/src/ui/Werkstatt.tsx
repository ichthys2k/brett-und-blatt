import {
  BUILDINGS, OVEN_MAX, SMELT, TOOL_POWER, UPGRADES, canPay, lackText, needsText, GRAB_M, heapsNear, openUpgrades, secondsLeft, smelted, upgradeBlocker, upgradeState,
  type Deed, type DigWork, type Spot,
} from '@brett-und-blatt/graben';
import { WARES } from '@brett-und-blatt/fabrik';
import { KnsActionRow, KnsButton, KnsDialog, KnsInfoRow, KnsSection } from '@brett-und-blatt/ui';
import { HEAP_DAYS, type Bag, type Gear, type Station } from '@brett-und-blatt/werkort';
import { useEffect, useState } from 'react';
import type { Anliegen } from './useAnliegen';

const WORK = { axe: 'Bäume fällen', hoe: 'Graben' } as const;
/** So viele Waren legt ein Druck auf den Knopf ab. */
const DROP = 5;

export interface WerkstattProps {
  work: DigWork;
  bag: Bag;
  gear: Gear;
  /** Wo die Figur steht und wohin sie blickt. */
  feet: Spot;
  yaw: number;
  /** `stay`: Das Fenster bleibt danach offen. */
  onMake: (make: (work: DigWork) => Deed | null, stay?: boolean) => void;
  onClose: () => void;
  anliegen?: Anliegen | undefined;
  /** Öffnet das Fenster eines Auftrags. */
  onAnliegen?: ((id: string) => void) | undefined;
}

/** Fenster „Werkstatt“: der Ofen, wenn man an ihm steht, dann was man bauen kann, was dafür fehlt, und was man hat. */
export function WerkstattFenster({ work, bag, gear, feet, yaw, onMake, onClose, anliegen, onAnliegen }: WerkstattProps) {
  const lying = heapsNear(work.heaps, feet, GRAB_M).filter((h) => work.mayPick(h));
  const oven = work.near('oven', feet);
  const bench = work.near('bench', feet);
  const buildings = (['bench', 'oven'] as const).filter((kind) => !work.stations.some((s) => s.kind === kind)).map((kind) => BUILDINGS[kind]);
  return (
    <KnsDialog title="Werkstatt" onClose={onClose} actions={<KnsButton onClick={onClose}>Zurück</KnsButton>}>
      <div data-werkstatt="">
        {anliegen?.nah && onAnliegen && (
          <KnsSection title="Hier braucht jemand Hilfe">
            <KnsActionRow label={anliegen.nah.site.job.title} hint={anliegen.nah.site.job.giver} action="Ansehen" variant="primary" onAction={() => onAnliegen(anliegen.nah!.site.job.id)} />
          </KnsSection>
        )}
        {oven && <Ofen work={work} bag={bag} oven={oven} onMake={onMake} />}
        <KnsSection title="Bauen">
          {/* Der Ofen erst nach der Werkbank: eins nach dem anderen. */}
          {buildings.slice(0, 1).map(({ id, name, text, needs }) => {
            const lack = lackText(needs, bag);
            return (
              <KnsActionRow
                key={id} label={name} hint={`${text} ${lack ?? `Kostet ${needsText(needs)}. Steht dann vor dir.`}`}
                action="Aufstellen" variant={lack ? 'secondary' : 'primary'} disabled={lack !== null}
                onAction={() => onMake((w) => w.build(id, feet, yaw))}
              />
            );
          })}
          {openUpgrades(gear).map((u) => {
            const state = upgradeState(u, bag, gear, bench !== null);
            return (
              <KnsActionRow
                key={u.id} label={u.name} hint={`${u.text} ${upgradeBlocker(u, state, bag) ?? `Kostet ${needsText(u.needs)}.`}`}
                action="Bauen" variant={state === 'ready' ? 'primary' : 'secondary'} disabled={state !== 'ready'}
                onAction={() => onMake((w) => w.craft(u, feet))}
              />
            );
          })}
        </KnsSection>
        <KnsSection title="Das hast du">
          {(['axe', 'hoe'] as const).map((tool) => {
            const tier = gear.tools[tool];
            const best = UPGRADES.find((u) => u.tool === tool && u.tier === tier);
            return <KnsInfoRow key={tool} label={WORK[tool]} hint={best ? `${TOOL_POWER[tool][tier] / TOOL_POWER[tool][0]}-mal so schnell wie von Hand` : 'Noch ohne Werkzeug'} value={best?.name ?? 'Hände'} />;
          })}
          {bag.wares.map(([ware, n]) => (
            <KnsActionRow
              key={ware} label={`${WARES[ware]!.name} im Beutel: ${n}`} hint={work.leavesHeaps ? `Bleibt neben dir liegen, ${HEAP_DAYS} Tage lang.` : 'In der öffentlichen Stadt ist es dann weg.'}
              action={`${Math.min(DROP, n)} ${work.leavesHeaps ? 'ablegen' : 'wegwerfen'}`} onAction={() => onMake((w) => w.drop(ware, DROP, feet, yaw), true)}
            />
          ))}
          {lying.map((heap) => (
            <KnsActionRow
              key={`${heap[0]},${heap[1]},${heap[2]}`} label={`${WARES[heap[2]]!.name} am Boden: ${heap[3]}`} hint="So viel in den Beutel passt." action="Aufheben"
              onAction={() => onMake((w) => w.pick(heap, feet), true)}
            />
          ))}
          {[bench, oven].filter((s) => s !== null).map((station) => (
            <KnsActionRow key={station.kind} label={BUILDINGS[station.kind].name} hint="Beim Wegräumen bekommst du alles zurück." action="Wegräumen" onAction={() => onMake((w) => w.clear(station))} />
          ))}
        </KnsSection>
        {anliegen && anliegen.offen.length > 0 && onAnliegen && (
          <KnsSection title={`Die Leute brauchen dich (${anliegen.geschafft} von ${anliegen.geschafft + anliegen.offen.length} geschafft)`}>
            {anliegen.offen.filter(({ job }) => job.id !== anliegen.nah?.site.job.id).map(({ job }) => (
              <KnsActionRow key={job.id} label={job.title} hint={job.giver} action="Ansehen" onAction={() => onAnliegen(job.id)} />
            ))}
          </KnsSection>
        )}
      </div>
    </KnsDialog>
  );
}

function Ofen({ work, bag, oven, onMake }: { work: DigWork; bag: Bag; oven: Station; onMake: WerkstattProps['onMake'] }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => tick((n) => n + 1), 500);
    return () => window.clearInterval(timer);
  }, []);
  const done = smelted(oven, work.now);
  const left = secondsLeft(oven, work.now);
  const full = oven.load >= OVEN_MAX;
  const able = !full && canPay(SMELT.needs, bag);
  return (
    <KnsSection title="Lehmofen">
      {oven.load > 0 && (
        <KnsActionRow
          label={`Fertiges Eisen: ${done}`} hint={left === null ? 'Alles ist geschmolzen.' : `Das nächste ist in ${Math.ceil(left)} Sekunden fertig.`}
          action="Herausnehmen" variant={done > 0 ? 'primary' : 'secondary'} disabled={done === 0}
          onAction={() => onMake((w) => w.unload(oven), true)}
        />
      )}
      <KnsActionRow
        label="Eisen schmelzen" hint={`Je Eisen ${needsText(SMELT.needs)}. ${full ? 'Der Ofen ist voll.' : (lackText(SMELT.needs, bag) ?? 'Es kommt hinein, was der Beutel hergibt.')}`}
        action="Ofen füllen" variant={able && done === 0 ? 'primary' : 'secondary'} disabled={!able}
        onAction={() => onMake((w) => w.stoke(oven), true)}
      />
    </KnsSection>
  );
}
