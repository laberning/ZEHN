// Rekrutierung: Vorname, Codename (würfeln oder selbst tippen), Ausrüstung (Tastatur), Avatar.

import { useState } from 'react';
import { CODENAMES } from '../../content/codenames.ts';
import { ESC_AGAIN } from '../../content/texts/mission.ts';
import { DEFAULT_LAYOUT } from '../../domain/layoutRegistry.ts';
import type { KeyboardId } from '../../domain/keyboard.ts';
import { agentTitle, rollCodename, type Avatar } from '../../domain/profile.ts';
import { rankFor, rankName } from '../../domain/rewards.ts';
import { createRng } from '../../domain/rng.ts';
import { wearable } from '../../domain/wardrobe.ts';
import { useActions, useGame } from '../../ui/app/game.ts';
import { AvatarEditor } from '../../ui/components/AvatarEditor.tsx';
import { EscapeAgain } from '../../ui/components/common.tsx';
import { AvatarPic } from '../../ui/components/Characters.tsx';
import { DressingRoom } from '../../ui/components/DressingRoom.tsx';
import { TurnButtons } from '../../ui/components/TurnButtons.tsx';
import { useGuardedEscape } from '../../ui/hooks/useGuardedEscape.ts';
import { useKey } from '../../ui/hooks/useKey.ts';
import type { Facing } from '../../ui/lpc/compose.ts';

/** Die Ausrüstung zur Wahl: die Tastatur gilt für diesen Agenten dauerhaft */
const EQUIPMENT: readonly { id: KeyboardId; label: string; hint: string }[] = [
  { id: 'standard', label: 'Normale Tastatur', hint: 'QWERTZ-Tastatur mit deutscher Tastenbelegung.' },
  { id: 'corne', label: 'Corne46-Tastatur (experimentell)', hint: `Dafür brauchst du eine Corne mit 46 Tasten und der Belegung ${DEFAULT_LAYOUT.name}.` },
];

export function Create() {
  const firstRank = useGame((s) => rankFor(0, s.rules.rewards.ranks));
  const wardrobe = useGame((s) => s.wardrobe);
  const defaultAvatar = wardrobe.defaultAvatar;
  // Bei der Rekrutierung: nur, was frei ist
  const [allowed] = useState(() => wearable(wardrobe, new Set()));
  const { createProfile, go, seed } = useActions();
  const roll = () => rollCodename(CODENAMES, createRng(seed()));
  const [firstName, setFirstName] = useState('');
  const [codename, setCodename] = useState(roll);
  const [avatar, setAvatar] = useState<Avatar>(() => defaultAvatar('w'));
  // Anfangszustand des Bogens: Was davon abweicht, ginge bei Esc verloren (der gewürfelte Codename allein zählt nicht)
  const [initial] = useState({ codename, avatar });
  const [rolled, setRolled] = useState(false);
  const reroll = () => {
    setCodename(roll());
    setRolled(true);
  };
  const [facing, setFacing] = useState<Facing>('down');
  const [keyboard, setKeyboard] = useState<KeyboardId>('standard');
  const valid = firstName.trim().length > 0 && codename.trim().length > 0;

  // Nur einmal absenden (Doppelklick, zweimal Enter)
  const [sent, setSent] = useState(false);
  const finish = () => {
    if (!valid || sent) return;
    setSent(true);
    void createProfile({ firstName, codename, avatar, keyboard });
  };
  useKey('Enter', valid && !sent ? finish : null);
  const cancel = () => go({ name: 'profiles' });
  const dirty =
    firstName.trim().length > 0 ||
    rolled ||
    codename !== initial.codename ||
    keyboard !== 'standard' ||
    (Object.keys(avatar) as (keyof Avatar)[]).some((k) => avatar[k] !== initial.avatar[k]);
  const escAgain = useGuardedEscape(dirty, cancel);

  return (
    <div className="screen">
      {escAgain && <EscapeAgain text={ESC_AGAIN.create} />}
      <h1>Rekrutierungsbogen</h1>
      <p className="muted">Streng geheim. Nur für zukünftige Agentinnen und Agenten der ZEHN.</p>
      <DressingRoom
        preview={
          <>
            <div className="id-card">
              <div className="id-head">ZEHN · Dienstausweis</div>
              <AvatarPic avatar={avatar} size={160} full walk facing={facing} />
              <TurnButtons facing={facing} onChange={setFacing} />
              <b>{firstName || '…'}</b>
              <span>
                {agentTitle(avatar.gender)} {codename}
              </span>
              <small>Rang: {rankName(firstRank, avatar.gender)}</small>
            </div>
            <button className="primary big" disabled={!valid || sent} onClick={finish}>
              Rekrutierung abschließen ⏎
            </button>
            <button className="quiet" onClick={cancel}>
              Zurück zur Startseite
            </button>
          </>
        }
      >
        <label className="field">
          <span className="field-label">Vorname</span>
          <input value={firstName} maxLength={20} onChange={(e) => setFirstName(e.target.value)} placeholder="Wie heißt du?" autoFocus />
        </label>
        <div className="field">
          <span className="field-label">Codename</span>
          <div className="row">
            <input value={codename} maxLength={24} onChange={(e) => setCodename(e.target.value)} />
            <button onClick={reroll} title="Neuen Codenamen würfeln">
              Würfeln
            </button>
          </div>
        </div>
        <div className="field">
          <span className="field-label">Ausrüstung</span>
          <div className="row">
            {EQUIPMENT.map((e) => (
              <button key={e.id} className={keyboard === e.id ? 'sel' : ''} aria-pressed={keyboard === e.id} onClick={() => setKeyboard(e.id)}>
                {e.label}
              </button>
            ))}
          </div>
          <p className="muted small">{EQUIPMENT.find((e) => e.id === keyboard)?.hint}</p>
        </div>
        <AvatarEditor avatar={avatar} onChange={setAvatar} allowed={allowed} facing={facing} />
        <p className="muted small">Mehr Kleidung, Frisuren und Farben spielst du im Spiel frei.</p>
      </DressingRoom>
    </div>
  );
}
