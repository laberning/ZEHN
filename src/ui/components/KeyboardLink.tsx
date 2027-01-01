// In der freien Ecke rechts unten im Bild der Keynik-Tastatur (ADR-0010, Prop `corner` von `Keyboard`): „Tastatur verbinden“, „Ebenen live“ mit
// „Trennen“ oder der Hinweis auf eine fremde Firmware.
// Nichts zu sehen, wo es nichts anzubieten gibt (keine Tastatur mit Ebenen, kein WebHID). Der Dialog des Browsers beginnt nur im Klick auf den Knopf.

import { useActions } from '../app/game.ts';
import { useLinkStatus } from '../hooks/useKeyboardState.ts';

export function KeyboardLink() {
  const status = useLinkStatus();
  if (status === 'off') return null;
  return <LinkBox status={status} />;
}

function LinkBox({ status }: { status: 'idle' | 'connecting' | 'live' | 'foreign' }) {
  const { connectKeyboard, disconnectKeyboard } = useActions();
  return (
    <div className="keyboard-link">
      {status === 'live' && (
        <>
          <span className="kb-live" role="status">
            ● Ebenen live
          </span>
          <button type="button" className="quiet" onClick={() => void disconnectKeyboard()}>
            Trennen
          </button>
        </>
      )}
      {status === 'connecting' && <span role="status">Verbinde …</span>}
      {status === 'foreign' && (
        <span role="status">Meldet keine Ebenen</span>
      )}
      {(status === 'idle' || status === 'foreign') && (
        <button type="button" className="quiet" onClick={() => void connectKeyboard()}>
          {status === 'idle' ? 'Tastatur verbinden' : 'Neu verbinden'}
        </button>
      )}
    </div>
  );
}
