import { NAMEN_MAX, namenAuswahl } from '../sozial';
import { RadialMenu } from '@brett-und-blatt/hud';
import { KnsButton, KnsDialog } from '@brett-und-blatt/ui';
import { PHRASE_GROUPS, phrasesOfGroup, type PhraseBubbles } from '@brett-und-blatt/welt3d/sozial/phrasen';
import { EMOTES_BASIC, EMOTES_MORE, type EmoteDef } from '@brett-und-blatt/welt3d/sozial/emotes';
import { HELP_CONTACTS, telHref } from '@brett-und-blatt/welt3d/sozial/personen';
import { POINT_MAX, type PointMarks } from '@brett-und-blatt/welt3d/sozial/zeigen';
import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef, type RefObject } from 'react';
import { DoubleSide, Vector3, type Mesh, type MeshBasicMaterial } from 'three';

/*
 * Oberfläche der sozialen Funktionen in Mutschelbach (Lobby-HUD, #2161): Rad „Sagen und Gesten“ mit den festen Schnellsätzen und
 * Emotes, Sprechblasen über den Köpfen, Zeigemarken am Boden und das Hilfefenster mit Anlaufstellen. Nur Katalog und feste Knöpfe,
 * nie Freitext; alles mit Touch, Maus und Controller bedienbar.
 */

export type SozialAnsicht = null | 'main' | { gruppe: string } | 'gesten' | 'mehr';

export interface SozialMenueProps {
  ansicht: SozialAnsicht;
  setAnsicht: (next: SozialAnsicht) => void;
  ruhe: boolean;
  onRuhe: () => void;
  blase: boolean;
  onBlase: () => void;
  onSatz: (id: number) => void;
  onEmote: (id: string) => void;
  onHilfe: () => void;
}

export function SozialMenue({ ansicht, setAnsicht, ruhe, onRuhe, blase, onBlase, onSatz, onEmote, onHilfe }: SozialMenueProps) {
  if (ansicht === null) return null;
  const zu = () => setAnsicht(null);
  if (ansicht === 'main') {
    return (
      <RadialMenu
        title="Sagen und Gesten"
        items={[
          ...PHRASE_GROUPS.map((g) => ({ id: `g:${g.id}`, label: g.label })),
          { id: 'gesten', label: 'Gesten' },
          { id: 'mehr', label: 'Mehr Gesten' },
          { id: 'blase', label: blase ? 'Schutz: an' : 'Schutz: aus', note: blase ? 'Schutzblase: tippen zum Ausschalten' : 'Schutzblase einschalten: Fremde in der Nähe werden durchsichtig' },
          { id: 'ruhe', label: ruhe ? 'Ruhe: an' : 'Ruhe: aus', note: ruhe ? 'Ruhemodus: tippen zum Ausschalten' : 'Ruhemodus einschalten: blendet Sprechblasen und Gesten anderer aus' },
        ]}
        onPick={(id) => {
          if (id === 'gesten' || id === 'mehr') setAnsicht(id);
          else if (id === 'ruhe') {
            onRuhe();
            zu();
          } else if (id === 'blase') {
            onBlase();
            zu();
          } else if (id.startsWith('g:')) setAnsicht({ gruppe: id.slice(2) });
        }}
        onClose={zu}
      />
    );
  }
  if (typeof ansicht === 'object') {
    const gruppe = PHRASE_GROUPS.find((g) => g.id === ansicht.gruppe);
    return (
      <RadialMenu
        title={gruppe ? `Sagen: ${gruppe.label}` : 'Sagen'}
        items={phrasesOfGroup(gruppe?.id ?? 'gruss').map((p) => ({ id: `p:${p.id}`, label: p.text }))}
        onPick={(id) => {
          const n = Number(id.slice(2));
          if (id.startsWith('p:') && Number.isInteger(n)) onSatz(n);
          zu();
        }}
        onClose={() => setAnsicht('main')}
      />
    );
  }
  // Das Streicheln braucht ein Passtier und gehört hier nicht dazu (Mutschelbach zeigt keine Passtiere).
  const liste: readonly EmoteDef[] = (ansicht === 'gesten' ? EMOTES_BASIC : EMOTES_MORE).filter((e) => !e.needsPet);
  return (
    <RadialMenu
      title={ansicht === 'gesten' ? 'Gesten' : 'Mehr Gesten'}
      items={[...liste.map((e) => ({ id: `e:${e.id}`, label: e.label })), ...(ansicht === 'mehr' ? [{ id: 'hilfe', label: 'Hilfe', note: 'Anlaufstellen, wenn dich etwas ärgert' }] : [])]}
      onPick={(id) => {
        if (id === 'hilfe') onHilfe();
        else if (id.startsWith('e:')) onEmote(id.slice(2));
        zu();
      }}
      onClose={() => setAnsicht('main')}
    />
  );
}

/** Hilfehinweis mit deutschen Anlaufstellen (`docs/jugendschutz.md`); ein Fenster mit Knopf „Fertig“. */
export function HilfeFenster({ onClose }: { onClose: () => void }) {
  return (
    <KnsDialog title="Brauchst du Hilfe?" onClose={onClose} className="bub-game-panel mutschelbach-hilfe" data-mutschelbach-hilfe="" actions={<KnsButton onClick={onClose}>Fertig</KnsButton>}>
      <p>Wenn dich etwas ärgert, ängstigt oder traurig macht: Sprich mit jemandem, dem du vertraust. Du kannst auch anrufen, es ist kostenlos.</p>
      <ul>
        {HELP_CONTACTS.map((c) => (
          <li key={c.phone}>
            <strong>{c.name}:</strong> <a href={telHref(c.phone)}>{c.phone}</a> – {c.text}
          </li>
        ))}
      </ul>
      <p>Über „Leute“ oben rechts kannst du Personen ausblenden, stummschalten und melden.</p>
    </KnsDialog>
  );
}

const NO_HIDDEN: ReadonlySet<string> = new Set();

export interface SprechblasenProps {
  bubbles: PhraseBubbles;
  poseOf: (id: string) => readonly [number, number, number] | null;
  ownId: string | null;
  hiddenRef: RefObject<ReadonlySet<string>>;
  calmRef: RefObject<boolean>;
  overlayRef: RefObject<HTMLDivElement | null>;
  /** Höhe des Namensschilds in Pixeln: fremde Blasen rücken so weit nach oben. */
  liftRef?: RefObject<number>;
}

interface NamenProps {
  /** Kennungen und Namen der anderen im Raum. */
  namesRef: RefObject<ReadonlyMap<string, string>>;
  poseOf: (id: string) => readonly [number, number, number] | null;
  ownPos: { current: readonly [number, number, number] };
  show: boolean;
  partyRef: RefObject<ReadonlySet<string>>;
  overlayRef: RefObject<HTMLDivElement | null>;
}

/** Schiebt die Namensschilder über die Köpfe der anderen (Projektion je Bild, ohne React-Zustand). */
export function NamenSchicht({ namesRef, poseOf, ownPos, show, partyRef, overlayRef }: NamenProps) {
  const camera = useThree((st) => st.camera);
  const size = useThree((st) => st.size);
  const v = useMemo(() => new Vector3(), []);
  useFrame(() => {
    const root = overlayRef.current;
    if (!root) return;
    const andere: { id: string; pos: readonly [number, number, number] }[] = [];
    if (show) {
      for (const id of namesRef.current?.keys() ?? []) {
        const pos = poseOf(id);
        if (pos) andere.push({ id, pos });
      }
    }
    const ids = namenAuswahl(ownPos.current, andere);
    for (let i = 0; i < root.children.length; i += 1) {
      const slot = root.children[i] as HTMLElement;
      const id = ids[i];
      const p = id ? poseOf(id) : null;
      if (p) v.set(p[0], p[1] + 1.9, p[2]).project(camera);
      if (!id || !p || v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) {
        if (slot.style.display !== 'none') slot.style.display = 'none';
        continue;
      }
      const name = namesRef.current?.get(id) ?? '';
      const party = partyRef.current?.has(id) === true;
      const text = party ? `★ ${name}` : name;
      if (slot.textContent !== text) slot.textContent = text;
      slot.style.color = party ? '#ffd35c' : '#fff4d8';
      slot.style.display = '';
      slot.style.transform = `translate(${((v.x * 0.5 + 0.5) * size.width).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * size.height).toFixed(1)}px) translate(-50%, -100%)`;
    }
  });
  return null;
}

/** Behälter der Namensschilder, unter den Sprechblasen, nie anklickbar. */
export function NamenBehaelter({ overlayRef }: { overlayRef: RefObject<HTMLDivElement | null> }) {
  return (
    <div ref={overlayRef} aria-hidden="true" data-namen="" style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none', zIndex: 5 }}>
      {Array.from({ length: NAMEN_MAX }, (_, i) => (
        <div key={i} style={{ position: 'absolute', left: 0, top: 0, display: 'none', maxWidth: '11rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', padding: '0.1rem 0.5rem', borderRadius: '0.6rem', background: 'rgb(30 22 14 / 0.72)', color: '#fff4d8', font: '700 13px/1.35 system-ui', willChange: 'transform' }} />
      ))}
    </div>
  );
}

/** Schiebt die Blasen-Elemente über die Köpfe der Sprechenden (Projektion je Bild, ohne React-Zustand). */
export function SprechblasenSchicht({ bubbles, poseOf, ownId, hiddenRef, calmRef, overlayRef, liftRef }: SprechblasenProps) {
  const camera = useThree((st) => st.camera);
  const size = useThree((st) => st.size);
  const v = useMemo(() => new Vector3(), []);
  useFrame(() => {
    const root = overlayRef.current;
    if (!root) return;
    const now = Date.now();
    const mine = ownId ? poseOf(ownId) : null;
    const list =
      bubbles.size === 0
        ? []
        : bubbles.visible(now, {
            pos: (id) => {
              const p = poseOf(id);
              return p ? [p[0], p[2]] : null;
            },
            from: mine ? [mine[0], mine[2]] : [0, 0],
            hidden: hiddenRef.current ?? NO_HIDDEN,
            calm: calmRef.current === true,
            own: ownId,
          });
    for (let i = 0; i < root.children.length; i += 1) {
      const slot = root.children[i] as HTMLElement;
      const b = list[i];
      const p = b ? poseOf(b.memberId) : null;
      if (!b || !p) {
        if (slot.style.display !== 'none') slot.style.display = 'none';
        continue;
      }
      v.set(p[0], p[1] + 2.35, p[2]).project(camera);
      if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) {
        if (slot.style.display !== 'none') slot.style.display = 'none';
        continue;
      }
      if (slot.textContent !== b.text) slot.textContent = b.text;
      slot.style.display = '';
      slot.style.opacity = b.age > 3000 ? String(Math.max(0, (3500 - b.age) / 500)) : '1';
      slot.style.transform = `translate(${((v.x * 0.5 + 0.5) * size.width).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * size.height - (b.memberId === ownId ? 0 : (liftRef?.current ?? 0))).toFixed(1)}px) translate(-50%, -100%)`;
    }
  });
  return null;
}

/** Behälter der Blasen: `BUBBLE_MAX` Plätze, nie anklickbar. */
export function SprechblasenBehaelter({ overlayRef, plaetze }: { overlayRef: RefObject<HTMLDivElement | null>; plaetze: number }) {
  return (
    <div ref={overlayRef} aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none', zIndex: 6 }}>
      {Array.from({ length: plaetze }, (_, i) => (
        <div key={i} style={{ position: 'absolute', left: 0, top: 0, display: 'none', maxWidth: '14rem', padding: '0.3rem 0.65rem', border: '2px solid #1b2631', borderRadius: '0.9rem', background: '#fffdf5', color: '#1b2631', font: '700 15px/1.2 system-ui', textAlign: 'center', boxShadow: '0 2px 6px rgb(0 0 0 / 0.25)', willChange: 'transform' }} />
      ))}
    </div>
  );
}

/** Zeigemarken der Geste „Zeigen“ als Ring am Boden; höchstens `POINT_MAX`, nur Lagen. */
export function ZeigeMarken({ marks }: { marks: PointMarks }) {
  const refs = useRef<(Mesh | null)[]>([]);
  useFrame(() => {
    const list = marks.size === 0 ? [] : marks.visible(Date.now());
    for (let i = 0; i < POINT_MAX; i += 1) {
      const m = refs.current[i];
      if (!m) continue;
      const p = list[i];
      if (!p) {
        if (m.visible) m.visible = false;
        continue;
      }
      m.visible = true;
      m.position.set(p.x, p.y + 0.08, p.z);
      m.scale.setScalar(0.8 + 0.5 * Math.sin(p.age * Math.PI * 3) ** 2);
      (m.material as MeshBasicMaterial).opacity = Math.max(0, 1 - p.age);
    }
  });
  return (
    <>
      {Array.from({ length: POINT_MAX }, (_, i) => (
        <mesh key={i} ref={(el) => { refs.current[i] = el; }} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={4}>
          <ringGeometry args={[0.32, 0.5, 24]} />
          <meshBasicMaterial color="#ffd23f" transparent depthWrite={false} side={DoubleSide} />
        </mesh>
      ))}
    </>
  );
}
