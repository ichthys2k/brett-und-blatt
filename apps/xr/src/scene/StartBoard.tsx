/**
 * Die Tafel am Eingang (in der Brille die Startseite): weiterspielen, neuen Tisch eröffnen, mit
 * Tischcode beitreten oder in die öffentliche Taverne – ohne die VR-Sitzung zu verlassen.
 */
import { ROOM_CODE_LENGTH, ROOM_EMOJIS, parseRoomCode } from '@brett-und-blatt/online';
import { useState } from 'react';
import { codeComplete, codeEmojis, pressBackspace, pressEmoji } from '../code-keys';
import { openIntro } from '../ui-state';
import { TABLE_CENTER } from './Tavern';
import { WOOD_DARK } from './text';
import { Button3D, Sign } from './ui3d';

export interface StartControls {
  name: string;
  avatar: string;
  /** Tischcode für „Weiterspielen“, falls es den Tisch noch gibt. */
  lastRoom: string | null;
  busy: boolean;
  problem: string | null;
  enter: (code: string) => void;
  create: () => void;
  tavern: () => void;
  /** VR-Sitzung beenden; fehlt ohne laufende Sitzung. */
  exit?: (() => void) | null;
}

const WIDTH = 0.72;
const ROW = 0.082;
const HEIGHT = 0.068;
const KEY = 0.092;
export const START_POS: [number, number, number] = [TABLE_CENTER[0], 1.36, TABLE_CENTER[2] - 0.3];

export function StartBoard({ start }: { start: StartControls }) {
  const [typing, setTyping] = useState(false);
  const [code, setCode] = useState('');

  if (typing) {
    const chosen = codeEmojis(code);
    const join = () => {
      const parsed = parseRoomCode(code);
      if (parsed) start.enter(parsed);
    };
    return (
      <group position={START_POS}>
        <Sign lines={['Tischcode wählen', Array.from({ length: ROOM_CODE_LENGTH }, (_, i) => chosen[i] ?? '·').join('  ')]} position={[0, 0, 0]} width={WIDTH} height={0.16} background={WOOD_DARK} overlay />
        {ROOM_EMOJIS.map((emoji, i) => (
          <Button3D key={emoji} label={emoji} pixels={128} position={[((i % 4) - 1.5) * (KEY + 0.012), -0.14 - Math.floor(i / 4) * (KEY + 0.01), 0]} width={KEY} height={KEY} overlay disabled={chosen.length >= ROOM_CODE_LENGTH} onPress={() => setCode((c) => pressEmoji(c, emoji))} />
        ))}
        <Button3D label="◀ Zurück" position={[-0.25, -0.56, 0]} width={0.2} height={HEIGHT} overlay onPress={() => (setTyping(false), setCode(''))} />
        <Button3D label="⌫ Löschen" position={[-0.03, -0.56, 0]} width={0.2} height={HEIGHT} overlay disabled={!chosen.length} onPress={() => setCode((c) => pressBackspace(c))} />
        <Button3D label="Beitreten" position={[0.23, -0.56, 0]} width={0.26} height={HEIGHT} overlay active disabled={!codeComplete(code)} onPress={join} />
      </group>
    );
  }

  const rows: { label: string; press: () => void; active?: boolean; disabled?: boolean }[] = [
    ...(start.lastRoom ? [{ label: `▶ Weiterspielen (Tisch ${start.lastRoom})`, press: () => start.enter(start.lastRoom!), active: true }] : []),
    { label: '➕ Neuen Tisch eröffnen', press: start.create, active: !start.lastRoom, disabled: start.busy },
    { label: '⌨️ Code eingeben', press: () => setTyping(true) },
    { label: '🏰 Öffentliche Taverne', press: start.tavern, disabled: start.busy },
    { label: '❓ Tasten', press: openIntro },
    ...(start.exit ? [{ label: '✕ VR beenden', press: start.exit }] : []),
  ];
  const lines = [`🍺 Willkommen, ${start.avatar} ${start.name}`, start.problem ?? (start.busy ? 'Einen Augenblick …' : 'Wohin möchtest du?')];
  return (
    <group position={START_POS}>
      <Sign lines={lines} position={[0, 0, 0]} width={WIDTH} height={0.16} background={WOOD_DARK} overlay />
      {rows.map((row, i) => (
        <Button3D key={row.label} label={row.label} position={[0, -0.135 - i * ROW, 0]} width={WIDTH - 0.08} height={HEIGHT} overlay active={row.active} disabled={row.disabled} onPress={row.press} />
      ))}
    </group>
  );
}
